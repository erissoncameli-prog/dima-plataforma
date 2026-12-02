-- ════════════════════════════════════════════════════════════════════════
-- Licitação do TDR: link do edital opcional e registro de licitação já encerrada
-- (pedido do dono, 02/12/2026: lançar editais que já se encerraram só para registro)
--
-- 1. Link do edital/divulgação OPCIONAL em todas as modalidades (antes: obrigatório em pregão,
--    concorrência, RFQ, RFP, concorrência internacional e consultor individual). Na concorrência
--    internacional, jornal, UNDB e UNGM também ficam opcionais. Link preenchido continua tendo
--    de começar com http:// ou https://. A tela lembra o que o guia da UNESCO pede, sem barrar.
-- 2. Prazo para propostas (encerramento) pode ser no PASSADO — ao enviar, ao informar o prazo
--    depois e ao prorrogar (a prorrogação continua tendo de ser depois do prazo atual).
--    Regra nova: a data de abertura não pode ser depois do encerramento.
-- 3. tdr_licitacao_rodadas.retroativo = rodada lançada com o prazo já vencido (ou marcada como
--    já encerrada, nas modalidades sem prazo). Rodada retroativa:
--      · não avisa "edital publicado" no sino nem por e-mail (trg_lic_rodada_aviso);
--      · não cria a tarefa "Contatar as empresas da lista curta" (fn_lic_contato_tarefa);
--      · não confere o prazo mínimo de RFP (30 dias) e concorrência internacional (45 dias);
--      · sem prazo, não cria a tarefa "registrar resultado" (a tela abre o resultado em seguida).
--    O resultado se registra na hora (o prazo já passou). A justificativa da faixa de valor
--    continua obrigatória (é registro do que aconteceu).
-- Só create or replace e coluna nova.
-- ════════════════════════════════════════════════════════════════════════

alter table public.tdr_licitacao_rodadas add column if not exists retroativo boolean not null default false;
comment on column public.tdr_licitacao_rodadas.retroativo is
  'Rodada lançada depois de encerrada (prazo já vencido no registro): sem aviso do edital nem tarefa de contato.';

-- ── validação: links opcionais ───────────────────────────────────────────
create or replace function public.fn_lic_validar(p_modalidade text, p jsonb, p_n_empresas integer, p_exige_prazo boolean)
returns void language plpgsql immutable set search_path to 'public' as $$
declare v_cl text := fn_lic_classe(p_modalidade); v_pub jsonb := coalesce(p->'publicacoes', '{}'::jsonb);
begin
  if coalesce(btrim(p_modalidade), '') = '' then raise exception 'LICITACAO: escolha a modalidade.'; end if;
  if nullif(btrim(p->>'edital_url'), '') is not null and (p->>'edital_url') !~* '^https?://' then
    raise exception 'LICITACAO: o link do edital deve começar com http:// ou https://.';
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
    if nullif(btrim(v_pub->>'undb'), '') is not null and (v_pub->>'undb') !~* '^https?://' then
      raise exception 'LICITACAO: o link do UNDB deve começar com http:// ou https://.';
    end if;
    if nullif(btrim(v_pub->>'ungm'), '') is not null and (v_pub->>'ungm') !~* '^https?://' then
      raise exception 'LICITACAO: o link do UNGM deve começar com http:// ou https://.';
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

-- abertura não pode ser depois do encerramento
create or replace function public.fn_lic_abertura_ok(p_abertura date, p_prazo timestamptz)
returns void language plpgsql immutable set search_path to 'public' as $$
begin
  if p_abertura is not null and p_prazo is not null and p_abertura > (p_prazo at time zone 'America/Rio_Branco')::date then
    raise exception 'LICITACAO: a data de abertura (%) é depois do encerramento das propostas (%).',
      to_char(p_abertura, 'DD/MM/YYYY'), to_char(p_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY');
  end if;
end $$;

-- publicações da concorrência internacional: só o que foi preenchido
create or replace function public.fn_lic_publicacoes(p jsonb)
returns jsonb language sql immutable set search_path to 'public' as $$
  select nullif(jsonb_strip_nulls(jsonb_build_object(
           'jornal', nullif(btrim(p->>'jornal'), ''),
           'undb',   nullif(btrim(p->>'undb'), ''),
           'ungm',   nullif(btrim(p->>'ungm'), ''))), '{}'::jsonb)
$$;

-- ── 1. enviar (aprovado → em_licitacao) ──────────────────────────────────
create or replace function public.fn_lic_enviar(p_tdr uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid(); t tdrs%rowtype; v_mod text := btrim(coalesce(p->>'modalidade', ''));
  v_cl text; v_prazo timestamptz; v_rod integer; v_id uuid; v_n integer; v_tar uuid;
  v_req text; v_just text; v_sug text; v_abert date; v_retro boolean;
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
  v_abert := nullif(p->>'dt_abertura', '')::date;
  perform fn_lic_abertura_ok(v_abert, v_prazo);
  -- retroativa: prazo já vencido, ou marcada como já encerrada quando não há prazo
  v_retro := (v_prazo is not null and v_prazo <= now())
          or (v_prazo is null and coalesce(p->>'retroativo', '') in ('true','1'));
  if not v_retro then
    perform fn_lic_prazo_minimo(v_cl, v_abert, v_prazo);
  end if;

  select coalesce(max(rodada), 0) + 1 into v_rod from tdr_licitacao_rodadas where tdr_id = t.id;
  v_rod := greatest(v_rod, coalesce((select max(rodada) + 1 from tdr_licitacoes where tdr_id = t.id), 1));
  insert into tdr_licitacao_rodadas (tdr_id, rodada, modalidade, fundamento_tipo, fundamento, justificativa, numero_processo,
         dt_abertura, edital_url, prazo_original, prazo_em, aberta_por, faixa_sugerida, justificativa_faixa, publicacoes, retroativo)
  values (t.id, v_rod, v_mod,
          case when v_cl = 'inexigibilidade' then p->>'fundamento_tipo' end,
          case when v_cl = 'inexigibilidade' then nullif(btrim(p->>'fundamento'), '') end,
          case when v_cl = 'inexigibilidade' then nullif(btrim(p->>'justificativa'), '') end,
          nullif(btrim(p->>'numero_processo'), ''), v_abert,
          case when v_cl = 'inexigibilidade' then null else nullif(btrim(p->>'edital_url'), '') end,
          v_prazo, v_prazo, v_uid, v_sug, v_just,
          case when v_cl = 'internacional' then fn_lic_publicacoes(p->'publicacoes') end,
          v_retro)
  returning id into v_id;
  perform fn_lic_gravar_empresas(v_id, p->'empresas', v_uid);

  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set status = 'em_licitacao', modalidade_licitacao = v_mod,
         numero_processo = nullif(btrim(p->>'numero_processo'), ''), dt_licitacao = v_abert,
         atualizado_em = now()
   where id = t.id;
  perform set_config('dima.licitacao', '', true);
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (t.id, v_uid, 'em_licitacao', 'aprovado', 'em_licitacao',
          v_rod || 'ª rodada · ' || v_mod || coalesce(' · processo ' || nullif(btrim(p->>'numero_processo'), ''), '')
          || coalesce(' · propostas até ' || to_char(v_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI'), '')
          || ' · ' || v_n || ' empresa(s) na lista curta'
          || coalesce(' · abaixo da faixa de valor (a UNESCO pede ' || fn_lic_nome(v_req) || '): ' || v_just, '')
          || case when v_retro then ' · registro de licitação já encerrada' else '' end);

  -- sem prazo (fonte única, direta/dispensa sem prazo): a tarefa do resultado nasce agora — salvo retroativa
  if v_prazo is null and not v_retro then
    v_tar := fn_lic_criar_tarefa(v_id, 'resultado', current_date + 15);
  end if;
  return jsonb_build_object('rodada_id', v_id, 'rodada', v_rod, 'tarefa_id', v_tar, 'retroativo', v_retro);
end $$;

-- ── 2. editar a rodada aberta ────────────────────────────────────────────
create or replace function public.fn_lic_editar(p_rodada uuid, p jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  r tdr_licitacao_rodadas%rowtype; v_cl text; v_uid uuid := auth.uid(); v_n integer; v_prazo timestamptz; v_pub jsonb;
  v_abert date; v_prazo_fim timestamptz;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if not fn_lic_pode(r.tdr_id) then raise exception 'LICITACAO: sem permissão para esta licitação.'; end if;
  if r.situacao <> 'aberta' then raise exception 'LICITACAO: a rodada já tem resultado — não se altera.'; end if;
  v_cl := fn_lic_classe(r.modalidade);
  v_n := case when p ? 'empresas' then jsonb_array_length(coalesce(p->'empresas', '[]'::jsonb))
              else (select count(*) from tdr_licitacao_empresas where rodada_id = r.id and convidada and ativo) end;
  v_pub := case when v_cl = 'internacional' and p ? 'publicacoes' then fn_lic_publicacoes(p->'publicacoes')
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
  v_abert := case when p ? 'dt_abertura' then nullif(p->>'dt_abertura', '')::date else r.dt_abertura end;
  v_prazo_fim := coalesce(r.prazo_em, case when v_cl <> 'inexigibilidade' then v_prazo end);
  perform fn_lic_abertura_ok(v_abert, v_prazo_fim);
  if v_prazo is not null and r.prazo_em is null and v_prazo > now() and not r.retroativo then
    perform fn_lic_prazo_minimo(v_cl, v_abert, v_prazo);
  end if;
  update tdr_licitacao_rodadas set
    numero_processo = case when p ? 'numero_processo' then nullif(btrim(p->>'numero_processo'), '') else numero_processo end,
    dt_abertura     = v_abert,
    edital_url      = case when v_cl = 'inexigibilidade' then null when p ? 'edital_url' then nullif(btrim(p->>'edital_url'), '') else edital_url end,
    fundamento      = case when p ? 'fundamento' and v_cl in ('dispensa','inexigibilidade') then nullif(btrim(p->>'fundamento'), '') else fundamento end,
    fundamento_tipo = case when p ? 'fundamento_tipo' and v_cl = 'inexigibilidade' then p->>'fundamento_tipo' else fundamento_tipo end,
    justificativa   = case when p ? 'justificativa' and v_cl = 'inexigibilidade' then nullif(btrim(p->>'justificativa'), '') else justificativa end,
    publicacoes     = v_pub,
    prazo_em        = case when r.prazo_em is null and v_cl <> 'inexigibilidade' then coalesce(v_prazo, prazo_em) else prazo_em end,
    prazo_original  = case when r.prazo_em is null and v_cl <> 'inexigibilidade' then coalesce(v_prazo, prazo_original) else prazo_original end,
    retroativo      = retroativo or (r.prazo_em is null and v_prazo is not null and v_prazo <= now())
  where id = r.id;
  if p ? 'empresas' then perform fn_lic_gravar_empresas(r.id, p->'empresas', v_uid); end if;
  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set numero_processo = (select numero_processo from tdr_licitacao_rodadas where id = r.id),
         dt_licitacao = (select dt_abertura from tdr_licitacao_rodadas where id = r.id), atualizado_em = now()
   where id = r.tdr_id;
  perform set_config('dima.licitacao', '', true);
end $$;

-- ── 3. prorrogar: aceita data passada (prorrogação que já aconteceu) ──────
create or replace function public.fn_lic_prorrogar(p_rodada uuid, p_prazo timestamptz, p_motivo text, p_aviso_url text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r tdr_licitacao_rodadas%rowtype; v_uid uuid := auth.uid(); t tdrs%rowtype;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if not fn_lic_pode(r.tdr_id) then raise exception 'LICITACAO: sem permissão para esta licitação.'; end if;
  if r.situacao <> 'aberta' then raise exception 'LICITACAO: a rodada já tem resultado — não se prorroga.'; end if;
  if fn_lic_classe(r.modalidade) = 'inexigibilidade' then raise exception 'LICITACAO: contratação por fonte única não tem prazo de propostas.'; end if;
  if p_prazo is null then raise exception 'LICITACAO: informe o novo prazo.'; end if;
  if r.prazo_em is not null and p_prazo <= r.prazo_em then
    raise exception 'LICITACAO: o novo prazo precisa ser depois do prazo atual.';
  end if;
  perform fn_lic_abertura_ok(r.dt_abertura, p_prazo);
  if length(btrim(coalesce(p_motivo, ''))) < 10 then raise exception 'LICITACAO: informe o motivo da prorrogação (mínimo 10 caracteres).'; end if;
  if nullif(btrim(p_aviso_url), '') is not null and p_aviso_url !~* '^https?://' then
    raise exception 'LICITACAO: o link do aviso deve começar com http:// ou https://.';
  end if;
  insert into tdr_licitacao_prorrogacoes (rodada_id, prazo_anterior, prazo_novo, motivo, aviso_url, registrado_por)
  values (r.id, r.prazo_em, p_prazo, btrim(p_motivo), nullif(btrim(p_aviso_url), ''), v_uid);
  -- prazo vencido já tinha gerado a tarefa do resultado: sai de cena até o novo vencimento
  -- (prorrogação para data que também já passou: a rotina cria de novo na próxima hora)
  if r.tarefa_resultado_id is not null and r.prazo_em is not null and p_prazo > now() then
    perform fn_lic_fechar_tarefa(r.tarefa_resultado_id, 'cancelada', v_uid,
      'Prazo prorrogado para ' || to_char(p_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || ': ' || btrim(p_motivo));
  end if;
  update tdr_licitacao_rodadas set prazo_em = p_prazo, prazo_original = coalesce(prazo_original, p_prazo), aviso_2d_em = null,
         tarefa_resultado_id = case when r.prazo_em is not null and p_prazo > now() then null else tarefa_resultado_id end
   where id = r.id;
  select * into t from tdrs where id = r.tdr_id;
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (r.tdr_id, v_uid, 'em_licitacao', t.status::text, t.status::text,
          'Prazo da ' || r.rodada || 'ª rodada ' || coalesce('de ' || to_char(r.prazo_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || ' ', '')
          || 'para ' || to_char(p_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || ': ' || btrim(p_motivo)
          || case when p_prazo <= now() then ' (registro de prorrogação já ocorrida)' else '' end);
end $$;

-- ── 4. tarefa de contato: não nasce em rodada retroativa ─────────────────
create or replace function public.fn_lic_contato_tarefa(p_rodada uuid)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  r tdr_licitacao_rodadas%rowtype; t tdrs%rowtype; v_pessoas uuid[]; v_criador uuid; v_id uuid; v_tit text; v_desc text; v_prazo date;
begin
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null or r.situacao <> 'aberta' or r.retroativo then return null; end if;
  if r.tarefa_contato_id is not null then return r.tarefa_contato_id; end if;
  select * into t from tdrs where id = r.tdr_id;
  v_pessoas := fn_lic_resp_atividade(r.id);
  v_criador := coalesce(
    (select id from usuarios where id = auth.uid() and ativo),
    (select id from usuarios where id = r.aberta_por and ativo),
    (select x.usuario_id from rem_cargo_titulares x join usuarios u on u.id = x.usuario_id and u.ativo
      where x.cargo = 'coordenacao_solicitante' and x.vigencia_fim is null limit 1),
    v_pessoas[1]);
  if v_criador is null then return null; end if;
  if coalesce(array_length(v_pessoas, 1), 0) = 0 then
    v_pessoas := array[coalesce((select id from usuarios where id = r.aberta_por and ativo), v_criador)];
  end if;
  v_prazo := case when r.prazo_em is not null
                  then greatest(current_date, (r.prazo_em at time zone 'America/Rio_Branco')::date - 2)
                  else current_date + 5 end;
  v_tit := 'Contatar as empresas da lista curta — TDR ' || t.numero;
  v_desc := 'Objeto: ' || coalesce(nullif(btrim(t.objeto_pt), ''), '—')
    || E'\n' || r.rodada || 'ª rodada · ' || r.modalidade || coalesce(' · processo ' || nullif(btrim(r.numero_processo), ''), '')
    || E'\nEdital: ' || coalesce(r.edital_url, 'link não informado')
    || coalesce(E'\nPropostas até ' || to_char(r.prazo_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI'), '')
    || E'\n\nHá uma subtarefa por empresa da lista curta, com o contato informado no TDR. Ao falar com a empresa, '
    || 'marque a subtarefa e registre o contato como comentário (data, meio e retorno). '
    || 'A tarefa é encerrada sozinha quando o resultado da licitação for registrado.';
  insert into tarefas (titulo, descricao, prioridade, dt_inicio, dt_prazo, entidade_tipo, entidade_id, atividade_id, criado_por, tipo)
  values (v_tit, v_desc, 'alta', current_date, v_prazo, 'tdr_licitacao_rodada', r.id, t.atividade_id, v_criador, 'outras')
  returning id into v_id;
  insert into tarefa_participantes (tarefa_id, usuario_id, papel)
    select v_id, x, 'responsavel' from unnest(v_pessoas) x
    on conflict (tarefa_id, usuario_id) do nothing;
  insert into tarefa_tdrs (tarefa_id, tdr_id) values (v_id, t.id) on conflict do nothing;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (v_id, v_criador, 'criacao', 'Criada pelo sistema na licitação do TDR ' || t.numero);
  perform fn_tarefa_notificar(v_pessoas, 'tarefa_atribuida', v_tit, 'Lista curta da licitação', v_id, auth.uid());
  update tdr_licitacao_rodadas set tarefa_contato_id = v_id where id = r.id;
  return v_id;
end $$;

-- ── 5. aviso do edital: não sai em rodada retroativa ─────────────────────
create or replace function public.fn_trg_lic_rodada_aviso()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_falta boolean;
begin
  if tg_op = 'INSERT' then
    if not new.retroativo then perform fn_lic_avisar_edital(new.id, 'aberta'); end if;
    return null;
  end if;
  if new.edital_url is not null and new.edital_url is distinct from old.edital_url and new.situacao = 'aberta'
     and not new.retroativo then
    perform fn_lic_avisar_edital(new.id, 'link');
  end if;
  if old.situacao = 'aberta' and new.situacao <> 'aberta' and new.tarefa_contato_id is not null then
    select exists (select 1 from tarefa_checklist where tarefa_id = new.tarefa_contato_id and not concluida) into v_falta;
    perform fn_lic_fechar_tarefa(new.tarefa_contato_id, case when v_falta then 'cancelada' else 'concluida' end, auth.uid(),
      'Rodada encerrada (' || replace(new.situacao, '_', ' ') || '): tarefa de contato encerrada pelo sistema'
      || case when v_falta then ' — havia empresas sem contato registrado.' else '.' end);
  end if;
  return null;
end $$;

-- ── permissões ───────────────────────────────────────────────────────────
revoke all on function public.fn_lic_validar(text, jsonb, integer, boolean) from public, anon;
revoke all on function public.fn_lic_abertura_ok(date, timestamptz) from public, anon, authenticated;
revoke all on function public.fn_lic_publicacoes(jsonb) from public, anon, authenticated;
revoke all on function public.fn_lic_enviar(uuid, jsonb) from public, anon;
grant execute on function public.fn_lic_enviar(uuid, jsonb) to authenticated;
revoke all on function public.fn_lic_editar(uuid, jsonb) from public, anon;
grant execute on function public.fn_lic_editar(uuid, jsonb) to authenticated;
revoke all on function public.fn_lic_prorrogar(uuid, timestamptz, text, text) from public, anon;
grant execute on function public.fn_lic_prorrogar(uuid, timestamptz, text, text) to authenticated;
revoke all on function public.fn_lic_contato_tarefa(uuid) from public, anon, authenticated;
revoke all on function public.fn_trg_lic_rodada_aviso() from public, anon, authenticated;

notify pgrst, 'reload schema';
