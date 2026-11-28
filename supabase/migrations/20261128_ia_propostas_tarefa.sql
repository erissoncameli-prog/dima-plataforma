-- ═══════════════════════════════════════════════════════════════════
-- DIMA · Auditoria → Tarefas (Fase 1): o assistente PROPÕE, a pessoa APROVA
--
-- 1. auditoria_registros.chave: identifica o "mesmo problema" entre execuções
--    (tabela + registro + título sem números, que mudam: "há 21 dias").
-- 2. fn_ia_vinculo_achado: atividade, TDR, responsável e substituto de um achado,
--    pelo registro que ele aponta (a IA nunca escolhe pessoa nem vínculo).
-- 3. ia_propostas_tarefa: rascunho gravado pela Edge Function chat-auditor.
--    Sem policy nem grant de escrita para o cliente — não criar.
-- 4. fn_ia_proposta_aprovar: ÚNICO caminho que cria a tarefa de um achado. Exige
--    a sessão de quem pediu a proposta (ou super_admin); a Edge Function roda
--    como service_role, sem auth.uid(), e é recusada — a IA não aprova.
--    Cria pela fn_criar_tarefa (criador = quem aprovou), vinculada à atividade e
--    ao TDR, com uma subtarefa por achado; achados viram "em_analise".
-- 5. trg_auditoria_tarefa_fluxo: tarefa concluída ⇒ achados "resolvido";
--    cancelada ⇒ voltam a "aberto"; reaberta ⇒ voltam a "em_analise".
-- ═══════════════════════════════════════════════════════════════════

-- ── 1. Chave estável do achado ─────────────────────────────────────────
alter table public.auditoria_registros add column if not exists chave text
  generated always as (
    coalesce(referencia_tabela, '') || ':' || coalesce(referencia_id::text, '') || ':' ||
    regexp_replace(lower(titulo), '[0-9]+([.,][0-9]+)*', '#', 'g')
  ) stored;
create index if not exists auditoria_registros_chave_idx on public.auditoria_registros (chave);

-- Tipo de tarefa próprio (catálogo editável; sem campos extras)
insert into public.tarefa_tipos (codigo, nome, icone, cor, ordem, ativo, campos)
values ('auditoria', 'Correção de auditoria', '🔎', '#B91C1C', 35, true, '[]'::jsonb)
on conflict (codigo) do nothing;

-- ── 3. Propostas e vínculos ────────────────────────────────────────────
create table if not exists public.ia_propostas_tarefa (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references public.usuarios(id),          -- quem pediu: só ela (ou super_admin) decide
  conversa_id     uuid references public.ia_conversas(id),
  mensagem_id     uuid references public.ia_mensagens(id),
  execucao_id     uuid references public.auditoria_execucoes(id),
  status          text not null default 'pendente' check (status in ('pendente', 'aprovada', 'descartada')),
  titulo          text not null check (btrim(titulo) <> ''),
  descricao       text,
  prioridade      public.prioridade_tarefa not null default 'media',
  dt_prazo        date,
  atividade_id    uuid references public.atividades(id),
  tdr_id          uuid references public.tdrs(id),
  responsavel_id  uuid references public.usuarios(id),
  observadores    uuid[] not null default '{}',
  subtarefas      jsonb not null default '[]'::jsonb,                     -- [{registro_id, descricao, dt_prazo}]
  justificativa   text,
  sugestao        jsonb not null,                                          -- o que a IA sugeriu (não muda)
  alteracoes      jsonb,                                                   -- o que a pessoa mudou ao aprovar
  decidido_por    uuid references public.usuarios(id),
  decidido_em     timestamptz,
  motivo_descarte text,
  tarefa_id       uuid references public.tarefas(id),
  criado_em       timestamptz not null default now()
);
comment on table public.ia_propostas_tarefa is
  'Propostas de tarefa feitas pelo assistente a partir de achados da auditoria. Escrita só pela Edge Function '
  'chat-auditor (rascunho) e por fn_ia_proposta_aprovar/_descartar (decisão da pessoa). Sem policy de escrita.';
create index if not exists ia_propostas_usuario_idx on public.ia_propostas_tarefa (usuario_id, status, criado_em desc);
create index if not exists ia_propostas_conversa_idx on public.ia_propostas_tarefa (conversa_id);

create table if not exists public.auditoria_tarefa_vinculos (
  id            uuid primary key default gen_random_uuid(),
  registro_id   uuid not null references public.auditoria_registros(id),
  chave         text not null,
  tarefa_id     uuid not null references public.tarefas(id),
  checklist_id  uuid references public.tarefa_checklist(id),
  proposta_id   uuid references public.ia_propostas_tarefa(id),
  criado_por    uuid references public.usuarios(id),
  criado_em     timestamptz not null default now(),
  unique (registro_id, tarefa_id)
);
comment on table public.auditoria_tarefa_vinculos is
  'Qual tarefa (e subtarefa) trata cada achado da auditoria. Gravada só por fn_ia_proposta_aprovar.';
create index if not exists auditoria_vinculos_chave_idx on public.auditoria_tarefa_vinculos (chave);
create index if not exists auditoria_vinculos_tarefa_idx on public.auditoria_tarefa_vinculos (tarefa_id);

alter table public.ia_propostas_tarefa enable row level security;
alter table public.auditoria_tarefa_vinculos enable row level security;
revoke all on public.ia_propostas_tarefa, public.auditoria_tarefa_vinculos from public, anon, authenticated;
grant select on public.ia_propostas_tarefa, public.auditoria_tarefa_vinculos to authenticated;
grant all on public.ia_propostas_tarefa, public.auditoria_tarefa_vinculos to service_role;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'ia_propostas_tarefa'
                 and policyname = 'ia_propostas_select') then
    create policy ia_propostas_select on public.ia_propostas_tarefa for select to authenticated
      using (usuario_id = auth.uid() or coalesce(public.fn_perfil_atual() = 'super_admin', false));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'auditoria_tarefa_vinculos'
                 and policyname = 'auditoria_vinculos_select') then
    create policy auditoria_vinculos_select on public.auditoria_tarefa_vinculos for select to authenticated
      using (coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false));
  end if;
end $$;

-- Tarefa ainda aberta que já trata o mesmo problema (pela chave)
create or replace function public.fn_auditoria_tarefa_aberta(p_chave text)
returns table (tarefa_id uuid, codigo text)
language sql stable security definer set search_path = public
as $$
  select t.id, t.codigo
    from public.auditoria_tarefa_vinculos v
    join public.tarefas t on t.id = v.tarefa_id
   where v.chave = p_chave and t.ativo and t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada')
   order by t.criado_em desc
   limit 1
$$;
revoke execute on function public.fn_auditoria_tarefa_aberta(text) from public, anon;
grant execute on function public.fn_auditoria_tarefa_aberta(text) to authenticated, service_role;

-- ── 2. Atividade, TDR e responsáveis de um achado ──────────────────────
create or replace function public.fn_ia_vinculo_achado(p_registro uuid)
returns table (
  registro_id uuid, chave text, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text,
  responsavel_id uuid, substituto_id uuid, tarefa_aberta_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid
)
language plpgsql stable security definer set search_path = public
as $$
#variable_conflict use_column
declare
  r       record;
  v_at    uuid;
  v_tdr   uuid;
begin
  -- Só quem vê a Auditoria (chamada com a sessão da pessoa)
  if not coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false) then
    raise exception 'ia:sem_acesso' using errcode = '42501';
  end if;
  select a.id, a.chave, a.referencia_tabela, a.referencia_id into r from public.auditoria_registros a where a.id = p_registro;
  if not found then return; end if;

  case r.referencia_tabela
    when 'contratos_produtos_entregas' then
      select c.atividade_id, c.tdr_id into v_at, v_tdr
        from public.contratos_produtos_entregas e join public.contratos c on c.id = e.contrato_id where e.id = r.referencia_id;
    when 'contratos_produtos' then
      select c.atividade_id, c.tdr_id into v_at, v_tdr
        from public.contratos_produtos p join public.contratos c on c.id = p.contrato_id where p.id = r.referencia_id;
    when 'contratos' then
      select c.atividade_id, c.tdr_id into v_at, v_tdr from public.contratos c where c.id = r.referencia_id;
    when 'tdrs' then
      select t.atividade_id, t.id into v_at, v_tdr from public.tdrs t where t.id = r.referencia_id;
    when 'atividades' then
      v_at := r.referencia_id;
    when 'execucao_financeira' then
      select coalesce(ef.atividade_id, c.atividade_id), coalesce(ef.tdr_id, c.tdr_id) into v_at, v_tdr
        from public.execucao_financeira ef left join public.contratos c on c.id = ef.contrato_id where ef.id = r.referencia_id;
    when 'viagem_protocolos' then
      select v.atividade_id, v.tdr_id into v_at, v_tdr from public.viagem_protocolos v where v.id = r.referencia_id;
    when 'produto_matriz_contribuicao' then
      select c.atividade_id, c.tdr_id into v_at, v_tdr
        from public.produto_matriz_contribuicao pmc
        join public.contratos_produtos_entregas e on e.id = pmc.produto_id
        join public.contratos c on c.id = e.contrato_id where pmc.id = r.referencia_id;
    when 'matriz_itens' then
      -- indicador ligado a uma única atividade
      select (array_agg(am.atividade_id))[1] into v_at from public.atividade_matriz am
       where am.matriz_item_id = r.referencia_id having count(*) = 1;
    else
      null;
  end case;

  -- TDR só se for da mesma atividade e não cancelado (regra de tarefa_tdrs)
  if v_tdr is not null then
    if v_at is null then select t.atividade_id into v_at from public.tdrs t where t.id = v_tdr; end if;
    if not exists (select 1 from public.tdrs t where t.id = v_tdr and t.atividade_id = v_at and t.status <> 'cancelado') then
      v_tdr := null;
    end if;
  end if;

  return query
  select r.id, r.chave, v_at, a.codigo::text, v_tdr, t.numero::text,
         (select ar.usuario_id from public.atividade_responsaveis ar join public.usuarios u on u.id = ar.usuario_id and u.ativo
           where ar.atividade_id = v_at and ar.ativo and ar.papel = 'responsavel' order by ar.dt_inicio desc nulls last limit 1),
         (select ar.usuario_id from public.atividade_responsaveis ar join public.usuarios u on u.id = ar.usuario_id and u.ativo
           where ar.atividade_id = v_at and ar.ativo and ar.papel = 'substituto' order by ar.dt_inicio desc nulls last limit 1),
         ta.tarefa_id, ta.codigo,
         (select p.id from public.ia_propostas_tarefa p
           where p.status = 'pendente' and p.subtarefas @> jsonb_build_array(jsonb_build_object('registro_id', r.id::text)) limit 1)
    from (select 1) x
    left join public.atividades a on a.id = v_at
    left join public.tdrs t on t.id = v_tdr
    left join lateral public.fn_auditoria_tarefa_aberta(r.chave) ta on true;
end $$;
revoke execute on function public.fn_ia_vinculo_achado(uuid) from public, anon;
grant execute on function public.fn_ia_vinculo_achado(uuid) to authenticated, service_role;

-- ── 4. Aprovar (cria a tarefa) e descartar ─────────────────────────────
-- p_ajustes: {titulo, descricao, prioridade, dt_prazo, responsavel_id, tdr_id (""=sem TDR), incluir: [registro_id...]}
create or replace function public.fn_ia_proposta_aprovar(p_proposta uuid, p_ajustes jsonb default '{}'::jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_perfil  text := public.fn_perfil_atual();
  p         public.ia_propostas_tarefa%rowtype;
  aj        jsonb := coalesce(p_ajustes, '{}'::jsonb);
  v_titulo  text;
  v_desc    text;
  v_prio    public.prioridade_tarefa;
  v_prazo   date;
  v_resp    uuid;
  v_tdr     uuid;
  v_subs    jsonb;
  v_obs     uuid[];
  v_tarefa  uuid;
  v_chk     uuid;
  v_codigo  text;
  v_aberta  text;
  s         record;
begin
  -- A IA (service_role, sem sessão) nunca passa daqui
  if v_uid is null then raise exception 'ia:sem_sessao' using errcode = '42501'; end if;
  if not coalesce(v_perfil in ('super_admin', 'coordenacao'), false) then
    raise exception 'ia:sem_acesso' using errcode = '42501';
  end if;

  select * into p from public.ia_propostas_tarefa where id = p_proposta for update;
  if not found then raise exception 'ia:proposta_nao_encontrada' using errcode = 'P0002'; end if;
  if p.status <> 'pendente' then raise exception 'ia:proposta_ja_decidida' using errcode = '22023'; end if;
  if p.usuario_id is distinct from v_uid and v_perfil is distinct from 'super_admin' then
    raise exception 'ia:proposta_de_outra_pessoa' using errcode = '42501';
  end if;

  v_titulo := coalesce(nullif(btrim(aj->>'titulo'), ''), p.titulo);
  v_desc   := case when aj ? 'descricao' then nullif(btrim(aj->>'descricao'), '') else p.descricao end;
  v_prio   := coalesce(nullif(aj->>'prioridade', '')::public.prioridade_tarefa, p.prioridade);
  v_prazo  := case when aj ? 'dt_prazo' then nullif(aj->>'dt_prazo', '')::date else p.dt_prazo end;
  v_resp   := coalesce(nullif(aj->>'responsavel_id', '')::uuid, p.responsavel_id);
  v_tdr    := case when aj ? 'tdr_id' then nullif(aj->>'tdr_id', '')::uuid else p.tdr_id end;

  if v_resp is null then raise exception 'ia:sem_responsavel' using errcode = '22023'; end if;
  if not exists (select 1 from public.usuarios u where u.id = v_resp and u.ativo) then
    raise exception 'ia:responsavel_inativo' using errcode = '22023';
  end if;
  if v_prazo is not null and v_prazo < (now() at time zone 'America/Rio_Branco')::date then
    raise exception 'ia:prazo_no_passado' using errcode = '22023';
  end if;
  if v_tdr is not null and p.atividade_id is not null
     and not exists (select 1 from public.tdrs t where t.id = v_tdr and t.atividade_id = p.atividade_id and t.status <> 'cancelado') then
    raise exception 'ia:tdr_de_outra_atividade' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(x.s order by x.n), '[]'::jsonb) into v_subs
    from jsonb_array_elements(p.subtarefas) with ordinality as x(s, n)
   where not (aj ? 'incluir') or (x.s->>'registro_id') in (select jsonb_array_elements_text(aj->'incluir'));
  if jsonb_array_length(p.subtarefas) > 0 and jsonb_array_length(v_subs) = 0 then
    raise exception 'ia:nenhum_achado_marcado' using errcode = '22023';
  end if;

  -- Nenhum achado pode estar em outra tarefa aberta (evita tarefa dobrada)
  for s in select (e->>'registro_id')::uuid as rid from jsonb_array_elements(v_subs) e loop
    v_aberta := null;
    select ta.codigo into v_aberta from public.auditoria_registros r, lateral public.fn_auditoria_tarefa_aberta(r.chave) ta where r.id = s.rid;
    if v_aberta is not null then
      raise exception 'ia:achado_ja_em_tarefa %', v_aberta using errcode = '22023';
    end if;
  end loop;

  v_obs := array(select distinct o from unnest(p.observadores) o where o is distinct from v_resp and o is distinct from v_uid);

  -- Mesma função da tela de Tarefas: criador = quem aprovou (é quem aprova a entrega no fim)
  v_tarefa := public.fn_criar_tarefa(
    p_titulo := v_titulo, p_descricao := v_desc, p_prioridade := v_prio, p_dt_prazo := v_prazo,
    p_entidade_tipo := 'auditoria_proposta', p_entidade_id := p.id, p_atividade_id := p.atividade_id,
    p_responsaveis := array[v_resp], p_observadores := v_obs, p_tipo := 'auditoria');

  if v_tdr is not null then
    insert into public.tarefa_tdrs (tarefa_id, tdr_id, criado_por) values (v_tarefa, v_tdr, v_uid);
  end if;

  for s in select e as sub, n from jsonb_array_elements(v_subs) with ordinality as x(e, n) loop
    insert into public.tarefa_checklist (tarefa_id, descricao, ordem, criado_por, dt_prazo)
    values (v_tarefa, left(coalesce(nullif(btrim(s.sub->>'descricao'), ''), 'Achado da auditoria'), 500), s.n, v_uid,
            coalesce(nullif(s.sub->>'dt_prazo', '')::date, v_prazo))
    returning id into v_chk;

    insert into public.auditoria_tarefa_vinculos (registro_id, chave, tarefa_id, checklist_id, proposta_id, criado_por)
    select r.id, r.chave, v_tarefa, v_chk, p.id, v_uid from public.auditoria_registros r where r.id = (s.sub->>'registro_id')::uuid
    on conflict (registro_id, tarefa_id) do nothing;

    update public.auditoria_registros set status = 'em_analise'
     where id = (s.sub->>'registro_id')::uuid and status = 'aberto';
  end loop;

  select codigo into v_codigo from public.tarefas where id = v_tarefa;

  update public.ia_propostas_tarefa
     set status = 'aprovada', decidido_por = v_uid, decidido_em = now(), tarefa_id = v_tarefa,
         alteracoes = jsonb_strip_nulls(jsonb_build_object(
           'titulo', case when v_titulo is distinct from p.titulo then v_titulo end,
           'descricao', case when v_desc is distinct from p.descricao then v_desc end,
           'prioridade', case when v_prio is distinct from p.prioridade then v_prio::text end,
           'dt_prazo', case when v_prazo is distinct from p.dt_prazo then v_prazo::text end,
           'responsavel_id', case when v_resp is distinct from p.responsavel_id then v_resp::text end,
           'tdr_id', case when v_tdr is distinct from p.tdr_id then coalesce(v_tdr::text, 'removido') end,
           'achados_fora', case when jsonb_array_length(v_subs) < jsonb_array_length(p.subtarefas)
                                then jsonb_array_length(p.subtarefas) - jsonb_array_length(v_subs) end))
   where id = p.id;

  return jsonb_build_object('tarefa_id', v_tarefa, 'codigo', v_codigo, 'subtarefas', jsonb_array_length(v_subs));
end $$;
revoke execute on function public.fn_ia_proposta_aprovar(uuid, jsonb) from public, anon, service_role;
grant execute on function public.fn_ia_proposta_aprovar(uuid, jsonb) to authenticated;

create or replace function public.fn_ia_proposta_descartar(p_proposta uuid, p_motivo text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_perfil text := public.fn_perfil_atual();
  p public.ia_propostas_tarefa%rowtype;
begin
  if v_uid is null then raise exception 'ia:sem_sessao' using errcode = '42501'; end if;
  select * into p from public.ia_propostas_tarefa where id = p_proposta for update;
  if not found then raise exception 'ia:proposta_nao_encontrada' using errcode = 'P0002'; end if;
  if p.status <> 'pendente' then raise exception 'ia:proposta_ja_decidida' using errcode = '22023'; end if;
  if p.usuario_id is distinct from v_uid and v_perfil is distinct from 'super_admin' then
    raise exception 'ia:proposta_de_outra_pessoa' using errcode = '42501';
  end if;
  update public.ia_propostas_tarefa
     set status = 'descartada', decidido_por = v_uid, decidido_em = now(), motivo_descarte = nullif(btrim(p_motivo), '')
   where id = p.id;
end $$;
revoke execute on function public.fn_ia_proposta_descartar(uuid, text) from public, anon, service_role;
grant execute on function public.fn_ia_proposta_descartar(uuid, text) to authenticated;

-- ── 5. Fluxo: a tarefa anda, o achado acompanha ────────────────────────
create or replace function public.fn_auditoria_tarefa_fluxo()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_marca text := 'Tratado na tarefa ' || new.codigo;
begin
  if new.status is not distinct from old.status then return new; end if;
  if not exists (select 1 from public.auditoria_tarefa_vinculos v where v.tarefa_id = new.id) then return new; end if;

  if new.status = 'concluida' then
    update public.auditoria_registros r
       set status = 'resolvido', resolvido_por = coalesce(auth.uid(), new.criado_por), resolvido_em = now(),
           comentario_resolucao = v_marca || ' (concluída em '
             || to_char(now() at time zone 'America/Rio_Branco', 'DD/MM/YYYY') || ').'
     where r.id in (select v.registro_id from public.auditoria_tarefa_vinculos v where v.tarefa_id = new.id)
       and r.status in ('aberto', 'em_analise');
  elsif new.status = 'cancelada' then
    update public.auditoria_registros r set status = 'aberto'
     where r.id in (select v.registro_id from public.auditoria_tarefa_vinculos v where v.tarefa_id = new.id)
       and r.status = 'em_analise';
  elsif old.status = 'concluida' then
    -- reaberta: o que esta tarefa tinha resolvido volta a "em análise"
    update public.auditoria_registros r
       set status = 'em_analise', resolvido_por = null, resolvido_em = null, comentario_resolucao = null
     where r.id in (select v.registro_id from public.auditoria_tarefa_vinculos v where v.tarefa_id = new.id)
       and r.status = 'resolvido' and r.comentario_resolucao like v_marca || ' %';
  end if;
  return new;
end $$;
revoke execute on function public.fn_auditoria_tarefa_fluxo() from public, anon, authenticated;

create or replace trigger trg_auditoria_tarefa_fluxo
  after update of status on public.tarefas
  for each row execute function public.fn_auditoria_tarefa_fluxo();

-- ROPA: a proposta guarda quem pediu e o responsável sugerido
update public.lgpd_tratamentos
   set tabelas = (select array_agg(distinct t) from unnest(tabelas || array['ia_propostas_tarefa']) t),
       atualizado_em = now()
 where codigo = 'TRAT-009' and not ('ia_propostas_tarefa' = any (tabelas));
