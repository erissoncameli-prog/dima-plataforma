-- ════════════════════════════════════════════════════════════════════════
-- Licitação do TDR pelas modalidades da UNESCO (Guia de Execução UBO 1.5.1)
--
-- APLICADA EM PRODUÇÃO em 02/12/2026 por outra sessão (migrações 20261209_licitacao_unesco
-- e 20261209_licitacao_unesco_b_formato), que não chegou a enviar o arquivo ao GitHub.
-- Este arquivo foi reconstituído em 02/12/2026 a partir de supabase_migrations.schema_migrations
-- e já traz a forma final (valor em US$ no formato brasileiro da _b).
-- As regras de link obrigatório e de prazo futuro daqui foram afrouxadas depois por
-- 20261210_lic_retroativo_edital_opcional.sql.
--
-- Modalidades novas (só elas abrem rodada nova; as antigas seguem válidas nas rodadas já gravadas):
--   Contratação direta (até US$ 5 mil) · RFQ (até US$ 50 mil) · RFP (até US$ 150 mil) ·
--   Concorrência internacional (acima) · Seleção de consultor individual (TDR PF) ·
--   Contratação direta por fonte única (classe 'inexigibilidade').
-- Faixa pelo valor do TDR (fn_lic_faixa); TDR PJ com modalidade mais simples que a da faixa exige
-- justificativa_faixa (≥ 30). RFP: prazo ≥ 30 dias da abertura; internacional ≥ 45 e publicação em
-- jornal, UNDB e UNGM (publicacoes). RFP/internacional com < 3 propostas pede explicação no resultado.
-- ════════════════════════════════════════════════════════════════════════

alter table public.tdr_licitacao_rodadas add column if not exists faixa_sugerida      text;
alter table public.tdr_licitacao_rodadas add column if not exists justificativa_faixa text;
alter table public.tdr_licitacao_rodadas add column if not exists publicacoes         jsonb;
comment on column public.tdr_licitacao_rodadas.faixa_sugerida is 'Modalidade da UNESCO indicada pelo valor do TDR (US$) quando a rodada foi aberta.';
comment on column public.tdr_licitacao_rodadas.justificativa_faixa is 'Por que se usou modalidade mais simples que a da faixa de valor (TDR PJ).';
comment on column public.tdr_licitacao_rodadas.publicacoes is 'Concorrência internacional: {jornal, undb, ungm} — onde o edital foi publicado.';

create or replace function public.fn_lic_classe(p_modalidade text)
returns text language sql immutable set search_path to 'public' as $$
  select case p_modalidade
    when 'Contratação direta'                  then 'direta'
    when 'RFQ (Solicitação de Cotação)'        then 'rfq'
    when 'RFP (Solicitação de Proposta)'       then 'rfp'
    when 'Concorrência internacional'          then 'internacional'
    when 'Seleção de consultor individual'     then 'consultor'
    when 'Contratação direta por fonte única'  then 'inexigibilidade'
    when 'Pregão Eletrônico'      then 'aberta'
    when 'Concorrência'           then 'aberta'
    when 'Carta-Convite'          then 'convite'
    when 'Cotação/Shopping (ONU)' then 'cotacao'
    when 'Dispensa de Licitação'  then 'dispensa'
    when 'Inexigibilidade'        then 'inexigibilidade'
    else 'outra' end
$$;

create or replace function public.fn_lic_nome(p_classe text)
returns text language sql immutable set search_path to 'public' as $$
  select case p_classe
    when 'direta' then 'Contratação direta'
    when 'rfq' then 'RFQ (Solicitação de Cotação)'
    when 'rfp' then 'RFP (Solicitação de Proposta)'
    when 'internacional' then 'Concorrência internacional'
    when 'consultor' then 'Seleção de consultor individual'
    when 'inexigibilidade' then 'Contratação direta por fonte única' end
$$;

create or replace function public.fn_lic_nomes_unesco()
returns text[] language sql immutable set search_path to 'public' as $$
  select array['Contratação direta','RFQ (Solicitação de Cotação)','RFP (Solicitação de Proposta)',
               'Concorrência internacional','Seleção de consultor individual','Contratação direta por fonte única']
$$;

create or replace function public.fn_lic_nivel(p_classe text)
returns integer language sql immutable set search_path to 'public' as $$
  select case p_classe when 'direta' then 1 when 'rfq' then 2 when 'rfp' then 3 when 'internacional' then 4 end
$$;

create or replace function public.fn_lic_faixa(p_valor_usd numeric)
returns text language sql immutable set search_path to 'public' as $$
  select case when p_valor_usd is null or p_valor_usd <= 0 then null
              when p_valor_usd <= 5000      then 'direta'
              when p_valor_usd <  50000     then 'rfq'
              when p_valor_usd <  150000    then 'rfp'
              else 'internacional' end
$$;

create or replace function public.fn_lic_prazo_minimo(p_classe text, p_abertura date, p_prazo timestamptz)
returns void language plpgsql stable set search_path to 'public' as $$
declare
  v_min integer := case p_classe when 'rfp' then 30 when 'internacional' then 45 end;
  v_base date := coalesce(p_abertura, (now() at time zone 'America/Rio_Branco')::date);
begin
  if v_min is null or p_prazo is null then return; end if;
  if (p_prazo at time zone 'America/Rio_Branco')::date - v_base < v_min then
    raise exception 'LICITACAO: na % o prazo para propostas é de no mínimo % dias corridos a partir da abertura (%): informe % ou depois.',
      fn_lic_nome(p_classe), v_min, to_char(v_base, 'DD/MM/YYYY'), to_char(v_base + v_min, 'DD/MM/YYYY');
  end if;
end $$;

create or replace function public.fn_lic_orientacao(p_tdr uuid)
returns jsonb language plpgsql stable security invoker set search_path to 'public' as $$
declare t tdrs%rowtype; v_sug text; v_frac jsonb;
begin
  select * into t from tdrs where id = p_tdr;
  if t.id is null then return null; end if;
  v_sug := case when t.tipo = 'PF' then 'consultor' else fn_lic_faixa(t.valor_usd) end;
  select jsonb_build_object('outros_usd', coalesce(sum(x.valor_usd), 0),
                            'tdrs', coalesce(jsonb_agg(x.numero order by x.numero), '[]'::jsonb))
    into v_frac
    from tdrs x
   where x.atividade_id = t.atividade_id and x.id <> t.id and x.status <> 'cancelado'
     and exists (select 1 from tdr_licitacao_rodadas r where r.tdr_id = x.id
                  and fn_lic_classe(r.modalidade) in ('direta','dispensa') and r.criado_em > now() - interval '365 days');
  return jsonb_build_object('tipo', t.tipo, 'valor_usd', t.valor_usd,
    'faixa', fn_lic_faixa(t.valor_usd), 'faixa_nome', fn_lic_nome(fn_lic_faixa(t.valor_usd)),
    'sugerida', fn_lic_nome(v_sug), 'confere_faixa', t.tipo is distinct from 'PF',
    'fracionamento', v_frac);
end $$;

create or replace function public.fn_lic_validar(p_modalidade text, p jsonb, p_n_empresas integer, p_exige_prazo boolean)
returns void language plpgsql immutable set search_path to 'public' as $$
declare v_cl text := fn_lic_classe(p_modalidade); v_pub jsonb := coalesce(p->'publicacoes', '{}'::jsonb);
begin
  if coalesce(btrim(p_modalidade), '') = '' then raise exception 'LICITACAO: escolha a modalidade.'; end if;
  if nullif(p->>'edital_url', '') is not null and (p->>'edital_url') !~* '^https?://' then
    raise exception 'LICITACAO: o link do edital deve começar com http:// ou https://.';
  end if;
  if v_cl = 'rfq' and nullif(p->>'edital_url', '') is null then
    raise exception 'LICITACAO: na RFQ informe o link da divulgação na internet (o guia da UNESCO exige).';
  end if;
  if v_cl in ('aberta','rfp','internacional','consultor') and nullif(p->>'edital_url', '') is null then
    raise exception 'LICITACAO: informe o link da publicação do edital.';
  end if;
  if p_exige_prazo and v_cl in ('aberta','convite','cotacao','outra','rfq','rfp','internacional','consultor')
     and nullif(p->>'prazo_em', '') is null then
    raise exception 'LICITACAO: informe até quando as propostas são recebidas.';
  end if;
  if v_cl in ('convite','cotacao','dispensa','direta','rfq') and p_n_empresas < 1 then
    raise exception 'LICITACAO: informe ao menos uma empresa consultada.';
  end if;
  if v_cl = 'dispensa' and length(btrim(coalesce(p->>'fundamento', ''))) < 5 then
    raise exception 'LICITACAO: informe o fundamento legal da dispensa.';
  end if;
  if v_cl = 'internacional' then
    if length(btrim(coalesce(v_pub->>'jornal', ''))) < 5 then
      raise exception 'LICITACAO: informe o jornal de grande circulação nacional e a data da publicação.';
    end if;
    if coalesce(v_pub->>'undb', '') !~* '^https?://' then
      raise exception 'LICITACAO: informe o link da publicação no UNDB (United Nations Development Business).';
    end if;
    if coalesce(v_pub->>'ungm', '') !~* '^https?://' then
      raise exception 'LICITACAO: informe o link da publicação no UNGM (United Nations Global Marketplace).';
    end if;
  end if;
  if v_cl = 'inexigibilidade' then
    if coalesce(p->>'fundamento_tipo', '') not in ('exclusivo','notoria','outro') then
      raise exception 'LICITACAO: escolha o fundamento da contratação por fonte única.';
    end if;
    if p->>'fundamento_tipo' = 'outro' and length(btrim(coalesce(p->>'fundamento', ''))) < 5 then
      raise exception 'LICITACAO: descreva o fundamento da contratação por fonte única.';
    end if;
    if length(btrim(coalesce(p->>'justificativa', ''))) < 30 then
      raise exception 'LICITACAO: escreva por que só esta empresa pode executar o objeto (mínimo 30 caracteres).';
    end if;
    if p_n_empresas <> 1 then
      raise exception 'LICITACAO: na contratação por fonte única informe exatamente uma empresa.';
    end if;
  end if;
end $$;

create or replace function public.fn_lic_enviar(p_tdr uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid(); t tdrs%rowtype; v_mod text := btrim(coalesce(p->>'modalidade', ''));
  v_cl text; v_prazo timestamptz; v_rod integer; v_id uuid; v_n integer; v_tar uuid;
  v_req text; v_just text; v_sug text;
begin
  if not fn_lic_pode(p_tdr) then
    raise exception 'LICITACAO: só coordenação, super_admin ou o responsável/substituto da atividade operam a licitação.';
  end if;
  select * into t from tdrs where id = p_tdr for update;
  if t.id is null then raise exception 'LICITACAO: TDR não encontrado.'; end if;
  if t.status <> 'aprovado' then
    raise exception 'LICITACAO: só TDR aprovado vai para licitação (o TDR % está %).', t.numero, t.status;
  end if;
  if exists (select 1 from tdr_cancelamentos where tdr_id = t.id and status in ('rascunho','em_aprovacao')) then
    raise exception 'LICITACAO: o TDR % tem pedido de cancelamento em andamento.', t.numero;
  end if;
  if not (v_mod = any(fn_lic_nomes_unesco())) then
    raise exception 'LICITACAO: escolha uma das modalidades da UNESCO (contratação direta, RFQ, RFP, concorrência internacional, consultor individual ou fonte única).';
  end if;
  v_cl := fn_lic_classe(v_mod);
  if v_cl = 'consultor' and t.tipo is distinct from 'PF' then
    raise exception 'LICITACAO: a seleção de consultor individual é para TDR de pessoa física (o TDR % é PJ).', t.numero;
  end if;

  v_req := fn_lic_faixa(t.valor_usd);
  v_sug := case when t.tipo = 'PF' then fn_lic_nome('consultor') else fn_lic_nome(v_req) end;
  if t.tipo is distinct from 'PF' and fn_lic_nivel(v_cl) is not null and v_req is not null
     and fn_lic_nivel(v_cl) < fn_lic_nivel(v_req) then
    v_just := nullif(btrim(coalesce(p->>'justificativa_faixa', '')), '');
    if length(coalesce(v_just, '')) < 30 then
      raise exception 'LICITACAO: pelo valor do TDR (US$ %) a UNESCO pede %. Para usar % escreva a justificativa (mínimo 30 caracteres).',
        translate(to_char(t.valor_usd, 'FM999,999,990.00'), ',.', '.,'), fn_lic_nome(v_req), v_mod;
    end if;
  end if;

  v_n := jsonb_array_length(coalesce(p->'empresas', '[]'::jsonb));
  perform fn_lic_validar(v_mod, p, v_n, true);
  v_prazo := case when v_cl = 'inexigibilidade' then null else nullif(p->>'prazo_em', '')::timestamptz end;
  if v_prazo is not null and v_prazo <= now() then
    raise exception 'LICITACAO: o prazo para propostas precisa ser uma data futura.';
  end if;
  perform fn_lic_prazo_minimo(v_cl, nullif(p->>'dt_abertura', '')::date, v_prazo);

  select coalesce(max(rodada), 0) + 1 into v_rod from tdr_licitacao_rodadas where tdr_id = t.id;
  v_rod := greatest(v_rod, coalesce((select max(rodada) + 1 from tdr_licitacoes where tdr_id = t.id), 1));
  insert into tdr_licitacao_rodadas (tdr_id, rodada, modalidade, fundamento_tipo, fundamento, justificativa, numero_processo,
         dt_abertura, edital_url, prazo_original, prazo_em, aberta_por, faixa_sugerida, justificativa_faixa, publicacoes)
  values (t.id, v_rod, v_mod,
          case when v_cl = 'inexigibilidade' then p->>'fundamento_tipo' end,
          case when v_cl = 'inexigibilidade' then nullif(btrim(p->>'fundamento'), '') end,
          case when v_cl = 'inexigibilidade' then nullif(btrim(p->>'justificativa'), '') end,
          nullif(btrim(p->>'numero_processo'), ''), nullif(p->>'dt_abertura', '')::date,
          case when v_cl = 'inexigibilidade' then null else nullif(btrim(p->>'edital_url'), '') end,
          v_prazo, v_prazo, v_uid, v_sug, v_just,
          case when v_cl = 'internacional' then jsonb_build_object('jornal', btrim(p->'publicacoes'->>'jornal'),
               'undb', btrim(p->'publicacoes'->>'undb'), 'ungm', btrim(p->'publicacoes'->>'ungm')) end)
  returning id into v_id;
  perform fn_lic_gravar_empresas(v_id, p->'empresas', v_uid);

  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set status = 'em_licitacao', modalidade_licitacao = v_mod,
         numero_processo = nullif(btrim(p->>'numero_processo'), ''), dt_licitacao = nullif(p->>'dt_abertura', '')::date,
         atualizado_em = now()
   where id = t.id;
  perform set_config('dima.licitacao', '', true);
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (t.id, v_uid, 'em_licitacao', 'aprovado', 'em_licitacao',
          v_rod || 'ª rodada · ' || v_mod || coalesce(' · processo ' || nullif(btrim(p->>'numero_processo'), ''), '')
          || coalesce(' · propostas até ' || to_char(v_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI'), '')
          || ' · ' || v_n || ' empresa(s) na lista curta'
          || coalesce(' · abaixo da faixa de valor (a UNESCO pede ' || fn_lic_nome(v_req) || '): ' || v_just, ''));

  if v_prazo is null then
    v_tar := fn_lic_criar_tarefa(v_id, 'resultado', current_date + 15);
  end if;
  return jsonb_build_object('rodada_id', v_id, 'rodada', v_rod, 'tarefa_id', v_tar);
end $$;

create or replace function public.fn_lic_editar(p_rodada uuid, p jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r tdr_licitacao_rodadas%rowtype; v_cl text; v_uid uuid := auth.uid(); v_n integer; v_prazo timestamptz; v_pub jsonb;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if not fn_lic_pode(r.tdr_id) then raise exception 'LICITACAO: sem permissão para esta licitação.'; end if;
  if r.situacao <> 'aberta' then raise exception 'LICITACAO: a rodada já tem resultado — não se altera.'; end if;
  v_cl := fn_lic_classe(r.modalidade);
  v_n := case when p ? 'empresas' then jsonb_array_length(coalesce(p->'empresas', '[]'::jsonb))
              else (select count(*) from tdr_licitacao_empresas where rodada_id = r.id and convidada and ativo) end;
  v_pub := case when v_cl = 'internacional' and p ? 'publicacoes'
                then jsonb_build_object('jornal', btrim(p->'publicacoes'->>'jornal'), 'undb', btrim(p->'publicacoes'->>'undb'),
                                        'ungm', btrim(p->'publicacoes'->>'ungm'))
                else r.publicacoes end;
  perform fn_lic_validar(r.modalidade, p || jsonb_build_object(
      'edital_url', coalesce(nullif(p->>'edital_url', ''), r.edital_url),
      'fundamento', coalesce(p->>'fundamento', r.fundamento),
      'fundamento_tipo', coalesce(p->>'fundamento_tipo', r.fundamento_tipo),
      'justificativa', coalesce(p->>'justificativa', r.justificativa),
      'publicacoes', coalesce(v_pub, '{}'::jsonb)), v_n, false);
  v_prazo := nullif(p->>'prazo_em', '')::timestamptz;
  if v_prazo is not null and r.prazo_em is not null and v_prazo is distinct from r.prazo_em then
    raise exception 'LICITACAO: para mudar o prazo use "Prorrogar prazo" (fica no histórico).';
  end if;
  if v_prazo is not null and r.prazo_em is null then
    if v_prazo <= now() then raise exception 'LICITACAO: o prazo para propostas precisa ser uma data futura.'; end if;
    perform fn_lic_prazo_minimo(v_cl, case when p ? 'dt_abertura' then nullif(p->>'dt_abertura', '')::date else r.dt_abertura end, v_prazo);
  end if;
  update tdr_licitacao_rodadas set
    numero_processo = case when p ? 'numero_processo' then nullif(btrim(p->>'numero_processo'), '') else numero_processo end,
    dt_abertura     = case when p ? 'dt_abertura' then nullif(p->>'dt_abertura', '')::date else dt_abertura end,
    edital_url      = case when v_cl = 'inexigibilidade' then null when p ? 'edital_url' then nullif(btrim(p->>'edital_url'), '') else edital_url end,
    fundamento      = case when p ? 'fundamento' and v_cl in ('dispensa','inexigibilidade') then nullif(btrim(p->>'fundamento'), '') else fundamento end,
    fundamento_tipo = case when p ? 'fundamento_tipo' and v_cl = 'inexigibilidade' then p->>'fundamento_tipo' else fundamento_tipo end,
    justificativa   = case when p ? 'justificativa' and v_cl = 'inexigibilidade' then nullif(btrim(p->>'justificativa'), '') else justificativa end,
    publicacoes     = v_pub,
    prazo_em        = case when r.prazo_em is null and v_cl <> 'inexigibilidade' then coalesce(v_prazo, prazo_em) else prazo_em end,
    prazo_original  = case when r.prazo_em is null and v_cl <> 'inexigibilidade' then coalesce(v_prazo, prazo_original) else prazo_original end
  where id = r.id;
  if p ? 'empresas' then perform fn_lic_gravar_empresas(r.id, p->'empresas', v_uid); end if;
  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set numero_processo = (select numero_processo from tdr_licitacao_rodadas where id = r.id),
         dt_licitacao = (select dt_abertura from tdr_licitacao_rodadas where id = r.id), atualizado_em = now()
   where id = r.tdr_id;
  perform set_config('dima.licitacao', '', true);
end $$;

create or replace function public.fn_lic_criar_tarefa(p_rodada uuid, p_tipo text, p_prazo date)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  r tdr_licitacao_rodadas%rowtype; t tdrs%rowtype;
  v_cl text; v_criador uuid; v_pessoas uuid[]; v_id uuid; v_tit text; v_desc text; v_res text;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada;
  select * into t from tdrs where id = r.tdr_id;
  v_cl := fn_lic_classe(r.modalidade);
  v_pessoas := fn_lic_pessoas(r.id);
  v_criador := coalesce(
    (select id from usuarios where id = auth.uid() and ativo),
    (select id from usuarios where id = r.aberta_por and ativo),
    (select x.usuario_id from rem_cargo_titulares x join usuarios u on u.id = x.usuario_id and u.ativo
      where x.cargo = 'coordenacao_solicitante' and x.vigencia_fim is null limit 1),
    v_pessoas[1]);
  if v_criador is null then return null; end if;
  if coalesce(array_length(v_pessoas, 1), 0) = 0 then v_pessoas := array[v_criador]; end if;

  if p_tipo = 'resultado' then
    v_tit := case when v_cl in ('dispensa','inexigibilidade','direta')
                  then 'Registrar resultado da contratação direta do TDR ' || t.numero
                  else 'Registrar resultado da licitação do TDR ' || t.numero end;
    v_desc := r.rodada || 'ª rodada · ' || r.modalidade || coalesce(' · processo ' || r.numero_processo, '')
      || case when r.prazo_em is not null
              then '. O prazo para propostas encerrou em ' || to_char(r.prazo_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || '.'
              else '.' end
      || E'\n\nAbra o TDR ' || t.numero || ' e use "Registrar resultado": informe se houve propostas, quantas e de quais empresas (sem valores). '
      || 'A tarefa é concluída sozinha quando o resultado for registrado.';
  else
    v_res := case r.situacao when 'deserta' then case when v_cl in ('dispensa','cotacao','direta','rfq') then 'sem cotações' else 'deserta' end
                             when 'fracassada' then 'fracassada' else 'sem proposta' end;
    v_tit := 'Licitação ' || v_res || ': definir medida para o TDR ' || t.numero;
    v_desc := r.rodada || 'ª rodada · ' || r.modalidade || ' terminou ' || v_res || '.'
      || coalesce(' ' || r.resultado_obs, '')
      || E'\n\nNo TDR ' || t.numero || ', escolha a medida: "Relançar" (abre a próxima rodada; dá para trocar a modalidade e ampliar a lista curta) '
      || 'ou "Pedir cancelamento" (nota técnica e assinaturas). A tarefa é concluída sozinha quando a medida for registrada.';
  end if;

  insert into tarefas (titulo, descricao, prioridade, dt_inicio, dt_prazo, entidade_tipo, entidade_id, atividade_id, criado_por, tipo)
  values (v_tit, v_desc, 'alta', current_date, p_prazo, 'tdr_licitacao_rodada', r.id, t.atividade_id, v_criador, 'outras')
  returning id into v_id;
  insert into tarefa_participantes (tarefa_id, usuario_id, papel)
    select v_id, x, 'responsavel' from unnest(v_pessoas) x
    on conflict (tarefa_id, usuario_id) do nothing;
  insert into tarefa_tdrs (tarefa_id, tdr_id) values (v_id, t.id) on conflict do nothing;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (v_id, v_criador, 'criacao', 'Criada pelo sistema na licitação do TDR ' || t.numero);
  perform fn_tarefa_notificar(v_pessoas, 'tarefa_atribuida', v_tit, r.modalidade, v_id, auth.uid());
  if p_tipo = 'resultado' then
    update tdr_licitacao_rodadas set tarefa_resultado_id = v_id where id = r.id;
  else
    update tdr_licitacao_rodadas set tarefa_medida_id = v_id where id = r.id;
  end if;
  return v_id;
end $$;

create or replace function public.fn_lic_resultado(p_rodada uuid, p_situacao text, p_n integer,
                                                   p_empresas uuid[], p_novas jsonb, p_obs text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  r tdr_licitacao_rodadas%rowtype; v_uid uuid := auth.uid(); v_cl text; v_qtd integer; e jsonb; v_tar uuid; t tdrs%rowtype;
  v_rot text;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if not fn_lic_pode(r.tdr_id) then raise exception 'LICITACAO: sem permissão para esta licitação.'; end if;
  if r.situacao <> 'aberta' then raise exception 'LICITACAO: o resultado desta rodada já foi registrado.'; end if;
  v_cl := fn_lic_classe(r.modalidade);
  if r.prazo_em is not null and r.prazo_em > now() then
    raise exception 'LICITACAO: o prazo para propostas vai até % — registre o resultado depois do encerramento (ou prorrogue).',
      to_char(r.prazo_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI');
  end if;
  if v_cl = 'inexigibilidade' and p_situacao not in ('com_propostas','sem_proposta') then
    raise exception 'LICITACAO: na contratação por fonte única o resultado é "proposta recebida" ou "sem proposta".';
  end if;
  if v_cl <> 'inexigibilidade' and p_situacao not in ('com_propostas','deserta','fracassada') then
    raise exception 'LICITACAO: resultado inválido.';
  end if;
  p_empresas := coalesce(p_empresas, '{}'); p_novas := coalesce(p_novas, '[]'::jsonb);
  v_qtd := coalesce(array_length(p_empresas, 1), 0) + jsonb_array_length(p_novas);
  if p_situacao in ('deserta','sem_proposta') then
    if v_qtd > 0 then raise exception 'LICITACAO: sem propostas não há empresas a marcar.'; end if;
    p_n := 0;
  else
    if v_cl = 'inexigibilidade' then p_n := 1; end if;
    if coalesce(p_n, 0) < 1 then raise exception 'LICITACAO: informe quantas propostas foram recebidas.'; end if;
    if v_qtd > p_n then raise exception 'LICITACAO: há mais empresas marcadas (%) do que propostas (%).', v_qtd, p_n; end if;
    if v_qtd = 0 then raise exception 'LICITACAO: marque ao menos uma empresa que apresentou proposta.'; end if;
  end if;
  if exists (select 1 from unnest(p_empresas) x where not exists
              (select 1 from tdr_licitacao_empresas m where m.id = x and m.rodada_id = r.id and m.ativo)) then
    raise exception 'LICITACAO: empresa marcada que não é desta rodada. Recarregue a tela.';
  end if;
  if p_situacao in ('deserta','fracassada','sem_proposta') and length(btrim(coalesce(p_obs, ''))) < 10 then
    raise exception 'LICITACAO: descreva o que aconteceu (mínimo 10 caracteres) — ajuda a decidir a medida.';
  end if;
  if p_situacao = 'com_propostas' and v_cl in ('rfp','internacional') and p_n < 3
     and length(btrim(coalesce(p_obs, ''))) < 20 then
    raise exception 'LICITACAO: a UNESCO exige no mínimo 3 propostas válidas na %. Com % proposta(s), explique por que a rodada segue (mínimo 20 caracteres) ou registre como fracassada.',
      r.modalidade, p_n;
  end if;

  update tdr_licitacao_empresas set apresentou_proposta = (id = any(p_empresas)), atualizado_em = now()
   where rodada_id = r.id and ativo;
  for e in select * from jsonb_array_elements(p_novas) loop
    if length(btrim(coalesce(e->>'empresa', ''))) < 2 then raise exception 'LICITACAO: informe o nome da empresa.'; end if;
    insert into tdr_licitacao_empresas (rodada_id, fornecedor_id, empresa, contato, telefone, email, convidada, apresentou_proposta, criado_por)
    values (r.id, nullif(e->>'fornecedor_id', '')::uuid, btrim(e->>'empresa'), nullif(btrim(e->>'contato'), ''),
            nullif(btrim(e->>'telefone'), ''), nullif(lower(btrim(e->>'email')), ''), false, true, v_uid);
  end loop;

  update tdr_licitacao_rodadas set situacao = p_situacao, n_propostas = p_n, resultado_obs = nullif(btrim(p_obs), ''),
         resultado_em = now(), resultado_por = v_uid
   where id = r.id;
  perform fn_lic_fechar_tarefa(r.tarefa_resultado_id, 'concluida', v_uid, 'Resultado registrado no TDR.');
  select * into r from tdr_licitacao_rodadas where id = r.id;
  if p_situacao <> 'com_propostas' then
    v_tar := fn_lic_criar_tarefa(r.id, 'medida', current_date + 10);
  end if;
  select * into t from tdrs where id = r.tdr_id;
  v_rot := case p_situacao when 'com_propostas' then p_n || ' proposta(s)'
                           when 'deserta' then case when v_cl in ('dispensa','cotacao','direta','rfq') then 'sem cotações' else 'deserta' end
                           when 'fracassada' then 'fracassada (' || p_n || ' proposta(s) desclassificada(s))'
                           else 'sem proposta' end;
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (r.tdr_id, v_uid, 'em_licitacao', t.status::text, t.status::text,
          'Resultado da ' || r.rodada || 'ª rodada: ' || v_rot || coalesce(' — ' || nullif(btrim(p_obs), ''), ''));
  return jsonb_build_object('situacao', p_situacao, 'tarefa_medida_id', v_tar);
end $$;

revoke all on function public.fn_lic_nome(text) from public, anon;
revoke all on function public.fn_lic_nomes_unesco() from public, anon;
revoke all on function public.fn_lic_nivel(text) from public, anon;
revoke all on function public.fn_lic_faixa(numeric) from public, anon;
revoke all on function public.fn_lic_prazo_minimo(text, date, timestamptz) from public, anon;
revoke all on function public.fn_lic_orientacao(uuid) from public, anon;
grant execute on function public.fn_lic_orientacao(uuid) to authenticated;
grant execute on function public.fn_lic_faixa(numeric) to authenticated;
revoke all on function public.fn_lic_validar(text, jsonb, integer, boolean) from public, anon;
revoke all on function public.fn_lic_classe(text) from public, anon;
revoke all on function public.fn_lic_criar_tarefa(uuid, text, date) from public, anon, authenticated;
revoke all on function public.fn_lic_enviar(uuid, jsonb) from public, anon;
grant execute on function public.fn_lic_enviar(uuid, jsonb) to authenticated;
revoke all on function public.fn_lic_editar(uuid, jsonb) from public, anon;
grant execute on function public.fn_lic_editar(uuid, jsonb) to authenticated;
revoke all on function public.fn_lic_resultado(uuid, text, integer, uuid[], jsonb, text) from public, anon;
grant execute on function public.fn_lic_resultado(uuid, text, integer, uuid[], jsonb, text) to authenticated;

notify pgrst, 'reload schema';
