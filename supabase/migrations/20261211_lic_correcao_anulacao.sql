-- Licitação: correção do registro e anulação de rodada lançada por engano (pedido do dono, 02/12/2026).
-- Decisões: só o super_admin corrige ou anula, sempre com a senha conferida no servidor (Edge Function
-- tdr-fase, ações corrigir_licitacao / anular_licitacao); motivo ≥ 20; nada se apaga — cada correção fica em
-- tdr_licitacao_correcoes (antes/depois de cada campo) e no histórico do TDR; correção não avisa ninguém.
--
-- Corrige: modalidade, nº do processo, abertura, link do edital, publicações, fundamento, justificativas,
-- prazo das propostas (sem virar prorrogação), lista curta e, depois do resultado, situação, nº de propostas,
-- quem propôs e a observação. As regras da UNESCO continuam valendo. Limites: rodada relançada/cancelada por
-- falta de êxito não vira "com propostas"; TDR contratado mantém a última rodada "com propostas".
-- Anular: só a última rodada, TDR em licitação, sem contrato ligado nem pedido de cancelamento; a rodada fica
-- 'cancelada' + anulada, as tarefas dela são canceladas e o TDR volta a 'aprovado'. O número da rodada anulada
-- não é reaproveitado (unique tdr_id+rodada).

-- ── 1. colunas e tabela de correções ─────────────────────────────────────
alter table public.tdr_licitacao_rodadas
  add column if not exists anulada        boolean not null default false,
  add column if not exists anulada_em     timestamptz,
  add column if not exists anulada_por    uuid references public.usuarios(id),
  add column if not exists anulada_motivo text,
  add column if not exists corrigida_em   timestamptz,
  add column if not exists corrigida_por  uuid references public.usuarios(id),
  add column if not exists n_correcoes    integer not null default 0;

create table if not exists public.tdr_licitacao_correcoes (
  id          uuid primary key default gen_random_uuid(),
  rodada_id   uuid not null references public.tdr_licitacao_rodadas(id),
  tdr_id      uuid not null references public.tdrs(id),
  tipo        text not null check (tipo in ('correcao','anulacao')),
  campos      jsonb not null default '{}'::jsonb,     -- {campo: {antes, depois}}
  motivo      text not null check (length(btrim(motivo)) >= 20),
  hash_visto  text,
  usuario_id  uuid not null references public.usuarios(id),
  criado_em   timestamptz not null default now()
);
create index if not exists idx_lic_correcoes_rodada on public.tdr_licitacao_correcoes(rodada_id, criado_em);
alter table public.tdr_licitacao_correcoes enable row level security;
revoke all on public.tdr_licitacao_correcoes from public, anon, authenticated;
grant select on public.tdr_licitacao_correcoes to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tdr_licitacao_correcoes'
                   and policyname = 'lic_correcoes_select') then
    create policy lic_correcoes_select on public.tdr_licitacao_correcoes for select to authenticated
      using (public.fn_tdr_pode_ver(tdr_id));
  end if;
end $$;

-- a lista curta (contato) entra nas correções: mesmo tratamento do TRAT-003
update public.lgpd_tratamentos
   set tabelas = array(select distinct x from unnest(tabelas || array['tdr_licitacao_correcoes']) x order by 1),
       atualizado_em = now()
 where codigo = 'TRAT-003' and not ('tdr_licitacao_correcoes' = any(tabelas));

-- ── 2. retrato e hash da rodada (o que a pessoa viu) ─────────────────────
create or replace function public.fn_lic_estado(p_rodada uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'modalidade', r.modalidade, 'numero_processo', r.numero_processo, 'dt_abertura', r.dt_abertura,
    'edital_url', r.edital_url, 'publicacoes', r.publicacoes, 'fundamento', r.fundamento,
    'fundamento_tipo', r.fundamento_tipo, 'justificativa', r.justificativa, 'justificativa_faixa', r.justificativa_faixa,
    'prazo_em', r.prazo_em, 'situacao', r.situacao, 'n_propostas', r.n_propostas, 'resultado_obs', r.resultado_obs,
    'empresas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'empresa', e.empresa, 'contato', e.contato,
                  'telefone', e.telefone, 'email', e.email, 'convidada', e.convidada, 'proposta', e.apresentou_proposta)
                  order by e.criado_em, e.id)
                from tdr_licitacao_empresas e where e.rodada_id = r.id and e.ativo), '[]'::jsonb))
  from tdr_licitacao_rodadas r where r.id = p_rodada
$$;

create or replace function public.fn_lic_hash(p_rodada uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select encode(extensions.digest(convert_to((public.fn_lic_estado(r.id) || jsonb_build_object(
           'id', r.id, 'anulada', r.anulada, 'medida', r.medida, 'n_correcoes', r.n_correcoes))::text, 'UTF8'), 'sha256'), 'hex')
    from public.tdr_licitacao_rodadas r
   where r.id = p_rodada and (auth.uid() is null or public.fn_tdr_pode_ver(r.tdr_id))
$$;

create or replace function public.fn_lic_rotulo_campo(p text)
returns text language sql immutable as $$
  select case p when 'modalidade' then 'modalidade' when 'numero_processo' then 'nº do processo'
    when 'dt_abertura' then 'abertura' when 'edital_url' then 'link do edital' when 'publicacoes' then 'publicações'
    when 'fundamento' then 'fundamento' when 'fundamento_tipo' then 'tipo de fundamento'
    when 'justificativa' then 'justificativa' when 'justificativa_faixa' then 'justificativa da faixa de valor'
    when 'prazo_em' then 'prazo das propostas' when 'situacao' then 'resultado' when 'n_propostas' then 'nº de propostas'
    when 'resultado_obs' then 'observação do resultado' when 'empresas' then 'empresas' else p end
$$;

-- ── 3. corrigir o registro ───────────────────────────────────────────────
create or replace function public.fn_lic_corrigir(p_usuario uuid, p_rodada uuid, p jsonb, p_motivo text, p_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  r tdr_licitacao_rodadas%rowtype; t tdrs%rowtype;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_mod text; v_cl text; v_req text; v_just text;
  v_abert date; v_prazo timestamptz; v_pub jsonb;
  v_sit text; v_np integer; v_prop uuid[]; v_ids uuid[]; v_n integer; v_nprop integer;
  v_res_mudou boolean; v_antes jsonb; v_depois jsonb; v_campos jsonb := '{}'::jsonb; k text;
  v_ultima boolean;
begin
  if not exists (select 1 from usuarios where id = p_usuario and ativo and perfil = 'super_admin') then
    raise exception 'LICITACAO: só o super_admin corrige o registro da licitação.';
  end if;
  if length(v_motivo) < 20 then raise exception 'LICITACAO: escreva o motivo da correção (mínimo 20 caracteres).'; end if;
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if r.anulada then raise exception 'LICITACAO: rodada anulada não se corrige.'; end if;
  if p_hash is distinct from fn_lic_hash(r.id) then
    raise exception 'DOCUMENTO_ALTERADO: a licitação mudou depois que você abriu. Feche e abra de novo para conferir.';
  end if;
  select * into t from tdrs where id = r.tdr_id for update;
  v_antes := fn_lic_estado(r.id);
  p := coalesce(p, '{}'::jsonb);

  -- modalidade
  v_mod := coalesce(nullif(btrim(p->>'modalidade'), ''), r.modalidade);
  v_cl := fn_lic_classe(v_mod);
  if v_mod is distinct from r.modalidade then
    if not (v_mod = any(fn_lic_nomes_unesco())) then
      raise exception 'LICITACAO: escolha uma das modalidades da UNESCO.';
    end if;
    if v_cl = 'consultor' and t.tipo is distinct from 'PF' then
      raise exception 'LICITACAO: a seleção de consultor individual é para TDR de pessoa física (o TDR % é PJ).', t.numero;
    end if;
  end if;
  v_just := case when p ? 'justificativa_faixa' then nullif(btrim(p->>'justificativa_faixa'), '') else r.justificativa_faixa end;
  if v_mod is distinct from r.modalidade and t.tipo is distinct from 'PF' then
    v_req := fn_lic_faixa(t.valor_usd);
    if fn_lic_nivel(v_cl) is not null and v_req is not null and fn_lic_nivel(v_cl) < fn_lic_nivel(v_req)
       and length(coalesce(v_just, '')) < 30 then
      raise exception 'LICITACAO: pelo valor do TDR (US$ %) a UNESCO pede %. Para usar % escreva a justificativa (mínimo 30 caracteres).',
        translate(to_char(t.valor_usd, 'FM999,999,990.00'), ',.', '.,'), fn_lic_nome(v_req), v_mod;
    end if;
  end if;

  -- datas
  v_abert := case when p ? 'dt_abertura' then nullif(p->>'dt_abertura', '')::date else r.dt_abertura end;
  v_prazo := case when v_cl = 'inexigibilidade' then null
                  when p ? 'prazo_em' then nullif(p->>'prazo_em', '')::timestamptz else r.prazo_em end;
  perform fn_lic_abertura_ok(v_abert, v_prazo);
  if v_prazo is not null and v_prazo is distinct from r.prazo_em and v_prazo > now() and not r.retroativo then
    perform fn_lic_prazo_minimo(v_cl, v_abert, v_prazo);
  end if;
  v_pub := case when v_cl <> 'internacional' then null
                when p ? 'publicacoes' then fn_lic_publicacoes(p->'publicacoes') else r.publicacoes end;

  -- lista curta (convidadas; as que propuseram sem convite ficam se continuarem na lista)
  if p ? 'empresas' then
    perform fn_lic_gravar_empresas(r.id, p->'empresas', p_usuario);
    v_ids := array(select (x->>'id')::uuid from jsonb_array_elements(p->'empresas') x where nullif(x->>'id', '') is not null);
    update tdr_licitacao_empresas set ativo = false, atualizado_em = now()
     where rodada_id = r.id and ativo and not convidada and not (id = any(v_ids));
  end if;
  select count(*) into v_n from tdr_licitacao_empresas where rodada_id = r.id and ativo and convidada;

  perform fn_lic_validar(v_mod, jsonb_build_object(
      'edital_url', case when p ? 'edital_url' then p->>'edital_url' else r.edital_url end,
      'fundamento', case when p ? 'fundamento' then p->>'fundamento' else r.fundamento end,
      'fundamento_tipo', case when p ? 'fundamento_tipo' then p->>'fundamento_tipo' else r.fundamento_tipo end,
      'justificativa', case when p ? 'justificativa' then p->>'justificativa' else r.justificativa end,
      'publicacoes', coalesce(v_pub, '{}'::jsonb)), v_n, false);

  -- resultado
  v_sit := r.situacao; v_np := r.n_propostas;
  if r.situacao in ('aberta','cancelada') then
    if (p ? 'situacao' and p->>'situacao' is distinct from r.situacao) or p ? 'n_propostas' or p ? 'propuseram' then
      raise exception 'LICITACAO: esta rodada não tem resultado para corrigir (use "Registrar resultado").';
    end if;
  else
    v_sit := coalesce(nullif(p->>'situacao', ''), r.situacao);
    v_np := case when p ? 'n_propostas' then nullif(p->>'n_propostas', '')::integer else r.n_propostas end;
    v_prop := case when p ? 'propuseram' then array(select x::uuid from jsonb_array_elements_text(p->'propuseram') x)
                   else array(select id from tdr_licitacao_empresas where rodada_id = r.id and ativo and apresentou_proposta) end;
    v_res_mudou := v_sit is distinct from r.situacao or v_np is distinct from r.n_propostas or v_mod is distinct from r.modalidade;
    if v_sit is distinct from r.situacao then
      if v_sit = 'com_propostas' and r.medida in ('relancada','cancelamento') then
        raise exception 'LICITACAO: esta rodada já foi % por falta de êxito — o resultado não pode virar "com propostas".',
          case r.medida when 'relancada' then 'relançada' else 'levada ao cancelamento' end;
      end if;
      v_ultima := not exists (select 1 from tdr_licitacao_rodadas x where x.tdr_id = r.tdr_id and x.rodada > r.rodada and not x.anulada);
      if r.situacao = 'com_propostas' and v_ultima and t.status = 'contratado' then
        raise exception 'LICITACAO: o TDR % já está contratado — a última rodada fica "com propostas".', t.numero;
      end if;
    end if;
    if v_cl = 'inexigibilidade' and v_sit not in ('com_propostas','sem_proposta') then
      raise exception 'LICITACAO: na contratação por fonte única o resultado é "proposta recebida" ou "sem proposta".';
    end if;
    if v_cl <> 'inexigibilidade' and v_sit not in ('com_propostas','deserta','fracassada') then
      raise exception 'LICITACAO: resultado inválido.';
    end if;
    if exists (select 1 from unnest(v_prop) x where not exists
                (select 1 from tdr_licitacao_empresas m where m.id = x and m.rodada_id = r.id and m.ativo)) then
      raise exception 'LICITACAO: empresa marcada que não está na lista desta rodada.';
    end if;
    v_nprop := coalesce(array_length(v_prop, 1), 0);
    if v_sit in ('deserta','sem_proposta') then
      if v_nprop > 0 then raise exception 'LICITACAO: sem propostas não há empresas a marcar.'; end if;
      v_np := 0;
    else
      if v_cl = 'inexigibilidade' then v_np := 1; end if;
      if coalesce(v_np, 0) < 1 then raise exception 'LICITACAO: informe quantas propostas foram recebidas.'; end if;
      if v_nprop > v_np then raise exception 'LICITACAO: há mais empresas marcadas (%) do que propostas (%).', v_nprop, v_np; end if;
      if v_nprop = 0 then raise exception 'LICITACAO: marque ao menos uma empresa que apresentou proposta.'; end if;
    end if;
    if v_res_mudou then
      if v_sit in ('deserta','fracassada','sem_proposta')
         and length(btrim(coalesce(case when p ? 'resultado_obs' then p->>'resultado_obs' else r.resultado_obs end, ''))) < 10 then
        raise exception 'LICITACAO: descreva o que aconteceu na rodada (mínimo 10 caracteres).';
      end if;
      if v_sit = 'com_propostas' and v_cl in ('rfp','internacional') and v_np < 3
         and length(btrim(coalesce(case when p ? 'resultado_obs' then p->>'resultado_obs' else r.resultado_obs end, ''))) < 20 then
        raise exception 'LICITACAO: a UNESCO exige no mínimo 3 propostas válidas na %. Com % proposta(s), explique por que a rodada segue (mínimo 20 caracteres) ou registre como fracassada.',
          v_mod, v_np;
      end if;
    end if;
    update tdr_licitacao_empresas set apresentou_proposta = (id = any(v_prop)), atualizado_em = now()
     where rodada_id = r.id and ativo and apresentou_proposta is distinct from (id = any(v_prop));
  end if;

  -- grava (sem aviso: a chave faz o gatilho de aviso do edital ficar quieto)
  perform set_config('dima.lic_correcao', '1', true);
  update tdr_licitacao_rodadas set
    modalidade      = v_mod,
    numero_processo = case when p ? 'numero_processo' then nullif(btrim(p->>'numero_processo'), '') else numero_processo end,
    dt_abertura     = v_abert,
    edital_url      = case when v_cl = 'inexigibilidade' then null when p ? 'edital_url' then nullif(btrim(p->>'edital_url'), '') else edital_url end,
    fundamento      = case when p ? 'fundamento' then nullif(btrim(p->>'fundamento'), '') else fundamento end,
    fundamento_tipo = case when v_cl <> 'inexigibilidade' then null when p ? 'fundamento_tipo' then nullif(p->>'fundamento_tipo', '') else fundamento_tipo end,
    justificativa   = case when p ? 'justificativa' then nullif(btrim(p->>'justificativa'), '') else justificativa end,
    justificativa_faixa = v_just,
    publicacoes     = v_pub,
    prazo_em        = v_prazo,
    prazo_original  = case when v_prazo is distinct from r.prazo_em
                            and not exists (select 1 from tdr_licitacao_prorrogacoes where rodada_id = r.id)
                           then v_prazo else prazo_original end,
    aviso_2d_em     = case when v_prazo is distinct from r.prazo_em then null else aviso_2d_em end,
    situacao        = v_sit,
    n_propostas     = v_np,
    resultado_obs   = case when p ? 'resultado_obs' then nullif(btrim(p->>'resultado_obs'), '') else resultado_obs end
  where id = r.id;

  v_depois := fn_lic_estado(r.id);
  for k in select jsonb_object_keys(v_antes) loop
    if v_antes->k is distinct from v_depois->k then
      v_campos := v_campos || jsonb_build_object(k, jsonb_build_object('antes', v_antes->k, 'depois', v_depois->k));
    end if;
  end loop;
  if v_campos = '{}'::jsonb then
    perform set_config('dima.lic_correcao', '', true);
    raise exception 'LICITACAO: nada mudou — confira os campos antes de salvar a correção.';
  end if;
  update tdr_licitacao_rodadas set corrigida_em = now(), corrigida_por = p_usuario, n_correcoes = n_correcoes + 1 where id = r.id;
  perform set_config('dima.lic_correcao', '', true);

  -- tarefas que dependem do que mudou
  if r.situacao = 'aberta' and v_prazo is distinct from r.prazo_em and v_prazo is not null and v_prazo > now()
     and r.tarefa_resultado_id is not null then
    perform fn_lic_fechar_tarefa(r.tarefa_resultado_id, 'cancelada', p_usuario,
      'Prazo corrigido para ' || to_char(v_prazo at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI') || ': ' || v_motivo);
    update tdr_licitacao_rodadas set tarefa_resultado_id = null where id = r.id;
  end if;
  if v_sit is distinct from r.situacao then
    if v_sit = 'com_propostas' then
      perform fn_lic_fechar_tarefa(r.tarefa_medida_id, 'cancelada', p_usuario, 'Resultado corrigido para "com propostas": ' || v_motivo);
    elsif r.situacao = 'com_propostas' and r.medida is null and t.status = 'em_licitacao' then
      perform fn_lic_criar_tarefa(r.id, 'medida', current_date + 10);
    end if;
  end if;

  -- espelho no TDR (só a rodada vigente)
  if t.status in ('em_licitacao','contratado')
     and not exists (select 1 from tdr_licitacao_rodadas x where x.tdr_id = r.tdr_id and x.rodada > r.rodada and not x.anulada) then
    perform set_config('dima.licitacao', 'rpc', true);
    update tdrs set modalidade_licitacao = v_mod,
           numero_processo = (select numero_processo from tdr_licitacao_rodadas where id = r.id),
           dt_licitacao = v_abert, atualizado_em = now()
     where id = t.id;
    perform set_config('dima.licitacao', '', true);
  end if;

  insert into tdr_licitacao_correcoes (rodada_id, tdr_id, tipo, campos, motivo, hash_visto, usuario_id)
  values (r.id, r.tdr_id, 'correcao', v_campos, v_motivo, p_hash, p_usuario);
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (r.tdr_id, p_usuario, 'em_licitacao', t.status::text, t.status::text,
          'Correção do registro da ' || r.rodada || 'ª rodada ('
          || (select string_agg(fn_lic_rotulo_campo(x), ', ') from jsonb_object_keys(v_campos) x) || '): ' || v_motivo);
  return jsonb_build_object('rodada_id', r.id, 'campos', (select jsonb_agg(x) from jsonb_object_keys(v_campos) x));
end $$;

-- ── 4. anular rodada lançada por engano ──────────────────────────────────
create or replace function public.fn_lic_anular(p_usuario uuid, p_rodada uuid, p_motivo text, p_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r tdr_licitacao_rodadas%rowtype; t tdrs%rowtype; v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if not exists (select 1 from usuarios where id = p_usuario and ativo and perfil = 'super_admin') then
    raise exception 'LICITACAO: só o super_admin anula uma rodada.';
  end if;
  if length(v_motivo) < 20 then raise exception 'LICITACAO: explique por que a rodada foi lançada por engano (mínimo 20 caracteres).'; end if;
  select * into r from tdr_licitacao_rodadas where id = p_rodada for update;
  if r.id is null then raise exception 'LICITACAO: rodada não encontrada.'; end if;
  if r.anulada then raise exception 'LICITACAO: esta rodada já foi anulada.'; end if;
  if p_hash is distinct from fn_lic_hash(r.id) then
    raise exception 'DOCUMENTO_ALTERADO: a licitação mudou depois que você abriu. Feche e abra de novo para conferir.';
  end if;
  select * into t from tdrs where id = r.tdr_id for update;
  if exists (select 1 from tdr_licitacao_rodadas x where x.tdr_id = r.tdr_id and x.rodada > r.rodada and not x.anulada) then
    raise exception 'LICITACAO: só a última rodada do TDR pode ser anulada.';
  end if;
  if t.status <> 'em_licitacao' then
    raise exception 'LICITACAO: só se anula rodada de TDR em licitação (o TDR % está %).', t.numero, t.status;
  end if;
  if r.medida is not null then raise exception 'LICITACAO: esta rodada já tem medida registrada — não se anula.'; end if;
  if exists (select 1 from contratos c where c.tdr_id = t.id and c.status <> 'cancelado') then
    raise exception 'LICITACAO: o TDR % tem contrato ligado — a rodada não pode ser anulada.', t.numero;
  end if;
  if exists (select 1 from tdr_cancelamentos where tdr_id = t.id and status in ('rascunho','em_aprovacao')) then
    raise exception 'LICITACAO: o TDR % tem pedido de cancelamento em andamento.', t.numero;
  end if;

  perform set_config('dima.lic_correcao', '1', true);
  update tdr_licitacao_rodadas set situacao = 'cancelada', anulada = true, anulada_em = now(), anulada_por = p_usuario,
         anulada_motivo = v_motivo, resultado_em = coalesce(resultado_em, now())
   where id = r.id;
  perform set_config('dima.lic_correcao', '', true);
  perform fn_lic_fechar_tarefa(r.tarefa_resultado_id, 'cancelada', p_usuario, 'Licitação anulada (lançada por engano): ' || v_motivo);
  perform fn_lic_fechar_tarefa(r.tarefa_medida_id, 'cancelada', p_usuario, 'Licitação anulada (lançada por engano): ' || v_motivo);
  perform fn_lic_fechar_tarefa(r.tarefa_contato_id, 'cancelada', p_usuario, 'Licitação anulada (lançada por engano): ' || v_motivo);

  perform set_config('dima.licitacao', 'rpc', true);
  update tdrs set status = 'aprovado', modalidade_licitacao = null, numero_processo = null, dt_licitacao = null, atualizado_em = now()
   where id = t.id;
  perform set_config('dima.licitacao', '', true);

  insert into tdr_licitacao_correcoes (rodada_id, tdr_id, tipo, campos, motivo, hash_visto, usuario_id)
  values (r.id, r.tdr_id, 'anulacao', jsonb_build_object('anulada', jsonb_build_object('antes', fn_lic_estado(r.id) || jsonb_build_object('situacao', r.situacao), 'depois', null)),
          v_motivo, p_hash, p_usuario);
  insert into tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (t.id, p_usuario, 'em_licitacao', 'em_licitacao', 'aprovado',
          r.rodada || 'ª rodada (' || r.modalidade || ') anulada — lançada por engano: ' || v_motivo);
  return jsonb_build_object('rodada_id', r.id, 'tdr_status', 'aprovado');
end $$;

-- ── 5. aviso do edital: quieto durante correção/anulação ─────────────────
create or replace function public.fn_trg_lic_rodada_aviso()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_falta boolean; v_quieto boolean := coalesce(current_setting('dima.lic_correcao', true), '') = '1';
begin
  if tg_op = 'INSERT' then
    if not new.retroativo then perform fn_lic_avisar_edital(new.id, 'aberta'); end if;
    return null;
  end if;
  if new.edital_url is not null and new.edital_url is distinct from old.edital_url and new.situacao = 'aberta'
     and not new.retroativo and not v_quieto then
    perform fn_lic_avisar_edital(new.id, 'link');
  end if;
  if old.situacao = 'aberta' and new.situacao <> 'aberta' and new.tarefa_contato_id is not null and not new.anulada then
    select exists (select 1 from tarefa_checklist where tarefa_id = new.tarefa_contato_id and not concluida) into v_falta;
    perform fn_lic_fechar_tarefa(new.tarefa_contato_id, case when v_falta then 'cancelada' else 'concluida' end, auth.uid(),
      'Rodada encerrada (' || replace(new.situacao, '_', ' ') || '): tarefa de contato encerrada pelo sistema'
      || case when v_falta then ' — havia empresas sem contato registrado.' else '.' end);
  end if;
  return null;
end $$;

-- ── 6. painel "Editais publicados": rodada anulada sai ──────────────────
create or replace function public.fn_editais_licitacao()
 returns table(rodada_id uuid, tdr_id uuid, tdr_numero text, objeto text, atividade_codigo text, rodada integer, modalidade text,
   numero_processo text, dt_abertura date, prazo_em timestamptz, prazo_original timestamptz, edital_url text, situacao text,
   resultado_em timestamptz, criado_em timestamptz, n_empresas integer, tarefa_contato_id uuid, tarefa_status text,
   subtarefas integer, subtarefas_feitas integer, notificado_em timestamptz, pode_operar boolean)
 language sql stable security definer set search_path to 'public' as $$
  select r.id, r.tdr_id, t.numero::text, t.objeto_pt, a.codigo::text, r.rodada, r.modalidade, r.numero_processo, r.dt_abertura,
         r.prazo_em, r.prazo_original, r.edital_url, r.situacao, r.resultado_em, r.criado_em,
         (select count(*)::int from tdr_licitacao_empresas e where e.rodada_id = r.id and e.ativo and e.convidada),
         r.tarefa_contato_id, tk.status::text,
         (select count(*)::int from tarefa_checklist c where c.tarefa_id = r.tarefa_contato_id),
         (select count(*)::int from tarefa_checklist c where c.tarefa_id = r.tarefa_contato_id and c.concluida),
         r.notificado_em, coalesce(fn_lic_pode(r.tdr_id), false)
    from tdr_licitacao_rodadas r
    join tdrs t on t.id = r.tdr_id
    left join atividades a on a.id = t.atividade_id
    left join tarefas tk on tk.id = r.tarefa_contato_id
   where exists (select 1 from usuarios u where u.id = auth.uid() and u.ativo)
     and not r.anulada
   order by (r.situacao = 'aberta') desc, r.prazo_em nulls last, r.criado_em desc
$$;

-- ── 7. permissões ────────────────────────────────────────────────────────
revoke all on function public.fn_lic_estado(uuid) from public, anon, authenticated;
revoke all on function public.fn_lic_hash(uuid) from public, anon;
grant execute on function public.fn_lic_hash(uuid) to authenticated;
revoke all on function public.fn_lic_rotulo_campo(text) from public, anon;
revoke all on function public.fn_lic_corrigir(uuid, uuid, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.fn_lic_anular(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_lic_corrigir(uuid, uuid, jsonb, text, text) to service_role;
grant execute on function public.fn_lic_anular(uuid, uuid, text, text) to service_role;
revoke all on function public.fn_trg_lic_rodada_aviso() from public, anon, authenticated;
revoke all on function public.fn_editais_licitacao() from public, anon;
grant execute on function public.fn_editais_licitacao() to authenticated;

notify pgrst, 'reload schema';
