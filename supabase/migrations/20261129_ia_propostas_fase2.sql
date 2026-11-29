-- ═══════════════════════════════════════════════════════════════════
-- DIMA · Auditoria → Tarefas (Fase 2)
--
-- 1. fn_ia_propor_tarefas: a regra de PROPOR mora no banco (uma só) — usada pelo
--    botão "Propor tarefa" da lista de achados e pela ferramenta propor_tarefas do
--    assistente. Grava rascunho em ia_propostas_tarefa em nome de quem chama.
--    Prazo sugerido em DIAS ÚTEIS (seg–sex; sem tabela de feriados).
-- 2. fn_auditoria_tratamento: para cada achado de uma execução, a tarefa que o trata
--    (em tratamento), a que já o tratou (e se ele voltou a aparecer) e a proposta pendente.
-- 3. trg_auditoria_herda_tarefa: achado novo de uma auditoria que repete o problema de
--    uma tarefa ainda aberta entra ligado a ela e "em análise" (não gera nova proposta;
--    ao concluir a tarefa, ele também fica resolvido).
-- ═══════════════════════════════════════════════════════════════════

-- Soma dias úteis (segunda a sexta)
create or replace function public.fn_ia_somar_dias_uteis(p_data date, p_dias integer)
returns date
language plpgsql immutable
as $$
declare
  d date := p_data;
  n integer := 0;
begin
  while n < greatest(coalesce(p_dias, 0), 0) loop
    d := d + 1;
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return d;
end $$;
revoke execute on function public.fn_ia_somar_dias_uteis(date, integer) from public, anon;
grant execute on function public.fn_ia_somar_dias_uteis(date, integer) to authenticated, service_role;

-- Mesma redação de _shared/redigir.ts (CPF/CNPJ com 2 últimos dígitos; e-mail oculto)
create or replace function public.fn_ia_redigir(p_texto text)
returns text
language sql immutable
as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p_texto, ''),
    '\m\d{3}\.\d{3}\.\d{3}-(\d{2})\M', '***.***.***-\1', 'g'),
    '\m\d{2}\.\d{3}\.\d{3}/\d{4}-(\d{2})\M', '**.***.***/****-\1', 'g'),
    '\m\d{9}(\d{2})\M', '***.***.***-\1', 'g'),
    '\m\d{12}(\d{2})\M', '**.***.***/****-\1', 'g'),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[e-mail]', 'g')
$$;
revoke execute on function public.fn_ia_redigir(text) from public, anon;
grant execute on function public.fn_ia_redigir(text) to authenticated, service_role;

-- ── 1. Propor tarefas (rascunho; quem cria é fn_ia_proposta_aprovar) ─────
create or replace function public.fn_ia_propor_tarefas(
  p_registros uuid[],
  p_agrupar text default 'responsavel',
  p_titulo text default null,
  p_justificativa text default null,
  p_conversa uuid default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_hoje      date := (now() at time zone 'America/Rio_Branco')::date;
  v_conversa  uuid := p_conversa;
  v_ngrupos   integer;
  v_ignorados jsonb;
  v_base      jsonb;
  v_props     jsonb := '[]'::jsonb;
  g           record;
  v_sev       text;
  v_dias      integer;
  v_prazo     date;
  v_titulo    text;
  v_desc      text;
  v_subs      jsonb;
  v_linha     jsonb;
  v_id        uuid;
begin
  if v_uid is null then raise exception 'ia:sem_sessao' using errcode = '42501'; end if;
  if not coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false) then
    raise exception 'ia:sem_acesso' using errcode = '42501';
  end if;
  if coalesce(array_length(p_registros, 1), 0) = 0 then
    return jsonb_build_object('propostas', '[]'::jsonb, 'ignorados', '[]'::jsonb, 'aviso', 'Nenhum achado informado.');
  end if;
  if array_length(p_registros, 1) > 80 then raise exception 'ia:achados_demais' using errcode = '22023'; end if;
  if v_conversa is not null and not exists (select 1 from public.ia_conversas c where c.id = v_conversa and c.usuario_id = v_uid) then
    v_conversa := null;
  end if;

  -- Achados abertos pedidos, com o vínculo de cada um (lista em memória: sem tabela temporária)
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_base from (
    select a.id, a.titulo, a.severidade, a.referencia_label, a.recomendacao, a.execucao_id,
           v.atividade_id, v.atividade_codigo, v.tdr_id, v.tdr_numero, v.responsavel_id, v.substituto_id,
           v.tarefa_aberta_codigo, v.proposta_pendente_id,
           case when p_agrupar = 'achado' then a.id::text
                else concat_ws('|', coalesce(v.atividade_id::text, '-'), coalesce(v.responsavel_id::text, '-'),
                               coalesce(v.tdr_id::text, '-'),
                               regexp_replace(lower(a.titulo), '[0-9]+([.,][0-9]+)*', '#', 'g')) end as grupo
      from public.auditoria_registros a
      cross join lateral public.fn_ia_vinculo_achado(a.id) v
     where a.id = any(p_registros) and a.status in ('aberto', 'em_analise')
  ) x;

  -- O que fica de fora, e por quê
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_ignorados from (
    select jsonb_build_object('achado', b.titulo, 'motivo', 'já em tratamento na ' || b.tarefa_aberta_codigo) x
      from jsonb_to_recordset(v_base) as b(id uuid, titulo text, severidade text, referencia_label text, recomendacao text, execucao_id uuid, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text, responsavel_id uuid, substituto_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid, grupo text) where b.tarefa_aberta_codigo is not null
    union all
    select jsonb_build_object('achado', b.titulo, 'motivo', 'já há proposta aguardando aprovação')
      from jsonb_to_recordset(v_base) as b(id uuid, titulo text, severidade text, referencia_label text, recomendacao text, execucao_id uuid, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text, responsavel_id uuid, substituto_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid, grupo text) where b.tarefa_aberta_codigo is null and b.proposta_pendente_id is not null
    union all
    select jsonb_build_object('achado', coalesce(a.titulo, 'achado não encontrado'), 'motivo', 'não está aberto')
      from unnest(p_registros) r(id) left join public.auditoria_registros a on a.id = r.id
     where not exists (select 1 from jsonb_to_recordset(v_base) as b(id uuid, titulo text, severidade text, referencia_label text, recomendacao text, execucao_id uuid, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text, responsavel_id uuid, substituto_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid, grupo text) where b.id = r.id)
  ) t;

  select count(distinct grupo) into v_ngrupos from jsonb_to_recordset(v_base) as b(id uuid, titulo text, severidade text, referencia_label text, recomendacao text, execucao_id uuid, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text, responsavel_id uuid, substituto_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid, grupo text)
   where tarefa_aberta_codigo is null and proposta_pendente_id is null;
  if v_ngrupos = 0 then
    return jsonb_build_object('propostas', '[]'::jsonb, 'ignorados', v_ignorados, 'aviso', 'Nenhum achado precisa de proposta nova.');
  end if;
  if v_ngrupos > 15 then
    return jsonb_build_object('propostas', '[]'::jsonb, 'ignorados', v_ignorados,
      'aviso', 'Sairiam ' || v_ngrupos || ' propostas. Escolha menos achados (no máximo 15 propostas por vez).');
  end if;

  for g in
    select b.grupo,
           (array_agg(b.atividade_id))[1] atividade_id, (array_agg(b.atividade_codigo))[1] atividade_codigo,
           (array_agg(b.tdr_id))[1] tdr_id, (array_agg(b.tdr_numero))[1] tdr_numero,
           (array_agg(b.responsavel_id))[1] responsavel_id, (array_agg(b.substituto_id))[1] substituto_id,
           (array_agg(b.execucao_id))[1] execucao_id,
           jsonb_agg(jsonb_build_object('id', b.id, 'titulo', b.titulo, 'severidade', b.severidade,
                     'ref', b.referencia_label, 'rec', b.recomendacao)
                     order by array_position(array['critico','alto','medio','baixo','info'], b.severidade), b.titulo) regs
      from jsonb_to_recordset(v_base) as b(id uuid, titulo text, severidade text, referencia_label text, recomendacao text, execucao_id uuid, atividade_id uuid, atividade_codigo text, tdr_id uuid, tdr_numero text, responsavel_id uuid, substituto_id uuid, tarefa_aberta_codigo text, proposta_pendente_id uuid, grupo text)
     where b.tarefa_aberta_codigo is null and b.proposta_pendente_id is null
     group by b.grupo
  loop
    v_sev := g.regs->0->>'severidade';
    v_dias := case v_sev when 'critico' then 3 when 'alto' then 7 when 'medio' then 15 else 30 end;
    v_prazo := public.fn_ia_somar_dias_uteis(v_hoje, v_dias);
    v_titulo := case when v_ngrupos = 1 and nullif(btrim(p_titulo), '') is not null then left(btrim(p_titulo), 200)
                     else left('Auditoria: ' || (g.regs->0->>'titulo')
                               || case when jsonb_array_length(g.regs) > 1 then ' (e mais ' || (jsonb_array_length(g.regs) - 1) || ')' else '' end
                               || case when g.atividade_codigo is not null then ' — atividade ' || g.atividade_codigo else '' end, 200) end;
    v_desc := left(public.fn_ia_redigir(concat_ws(E'\n',
      nullif(btrim(p_justificativa), ''),
      'Achados da auditoria tratados nesta tarefa:',
      (select string_agg('- [' || (r->>'severidade') || '] ' || (r->>'titulo')
                         || coalesce(' — ' || nullif(r->>'ref', ''), ''), E'\n') from jsonb_array_elements(g.regs) r),
      case when nullif(g.regs->0->>'rec', '') is not null then E'\nRecomendação: ' || (g.regs->0->>'rec') end,
      E'\nAo concluir esta tarefa, os achados ficam como resolvidos na Auditoria.')), 4000);
    select jsonb_agg(jsonb_build_object('registro_id', r->>'id',
             'descricao', left(public.fn_ia_redigir((r->>'titulo') || coalesce(' — ' || nullif(r->>'ref', ''), '')), 500)))
      into v_subs from jsonb_array_elements(g.regs) r;

    v_linha := jsonb_build_object(
      'titulo', v_titulo, 'descricao', v_desc,
      'prioridade', case v_sev when 'critico' then 'urgente' when 'alto' then 'alta' when 'medio' then 'media' else 'baixa' end,
      'dt_prazo', v_prazo, 'atividade_id', g.atividade_id, 'tdr_id', g.tdr_id, 'responsavel_id', g.responsavel_id,
      'observadores', case when g.substituto_id is not null and g.substituto_id is distinct from g.responsavel_id
                           then jsonb_build_array(g.substituto_id) else '[]'::jsonb end,
      'subtarefas', v_subs, 'justificativa', left(nullif(btrim(p_justificativa), ''), 1000));

    insert into public.ia_propostas_tarefa (usuario_id, conversa_id, execucao_id, status, titulo, descricao, prioridade, dt_prazo,
      atividade_id, tdr_id, responsavel_id, observadores, subtarefas, justificativa, sugestao)
    values (v_uid, v_conversa, g.execucao_id, 'pendente', v_titulo, v_desc, (v_linha->>'prioridade')::public.prioridade_tarefa,
      v_prazo, g.atividade_id, g.tdr_id, g.responsavel_id,
      case when g.substituto_id is not null and g.substituto_id is distinct from g.responsavel_id then array[g.substituto_id] else '{}'::uuid[] end,
      v_subs, v_linha->>'justificativa', v_linha)
    returning id into v_id;

    v_props := v_props || jsonb_build_object(
      'id', v_id, 'titulo', v_titulo, 'atividade', g.atividade_codigo, 'tdr', g.tdr_numero,
      'responsavel', coalesce((select u.nome_completo from public.usuarios u where u.id = g.responsavel_id),
                              'sem responsável na atividade (escolher no cartão)'),
      'substituto', (select u.nome_completo from public.usuarios u where u.id = g.substituto_id),
      'achados', jsonb_array_length(g.regs), 'prioridade', v_linha->>'prioridade', 'prazo', v_prazo);
  end loop;

  return jsonb_build_object('propostas', v_props, 'ignorados', v_ignorados,
    'aviso', 'Nada foi criado: as propostas aguardam a revisão e o ok da pessoa.');
end $$;
revoke execute on function public.fn_ia_propor_tarefas(uuid[], text, text, text, uuid) from public, anon;
grant execute on function public.fn_ia_propor_tarefas(uuid[], text, text, text, uuid) to authenticated;

-- ── 2. Tratamento de cada achado de uma execução ───────────────────────
create or replace function public.fn_auditoria_tratamento(p_execucao uuid)
returns table (
  registro_id uuid, situacao text, tarefa_id uuid, tarefa_codigo text, tarefa_status text,
  tarefa_prazo date, tarefa_concluida_em timestamptz, responsavel text, proposta_id uuid
)
language sql stable security definer set search_path = public
as $$
  with regs as (
    select a.id, a.chave, a.status from public.auditoria_registros a
     where a.execucao_id = p_execucao and coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false)
  ),
  ultima as (
    select distinct on (r.id) r.id rid, t.id, t.codigo, t.status::text status, t.dt_prazo, t.dt_conclusao
      from regs r
      join public.auditoria_tarefa_vinculos v on v.chave = r.chave
      join public.tarefas t on t.id = v.tarefa_id and t.ativo
     order by r.id,
              (t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada')) desc,
              t.criado_em desc
  )
  select r.id,
         case when u.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada') then 'em_tratamento'
              when u.status = 'concluida' and r.status in ('aberto', 'em_analise')
                   and not exists (select 1 from public.auditoria_tarefa_vinculos v2 where v2.registro_id = r.id and v2.tarefa_id = u.id)
                then 'voltou'
              when u.status = 'concluida' then 'tratado'
              when p.id is not null then 'proposta'
              else null end,
         u.id, u.codigo, u.status, u.dt_prazo, u.dt_conclusao,
         (select us.nome_completo from public.tarefa_participantes tp join public.usuarios us on us.id = tp.usuario_id
           where tp.tarefa_id = u.id and tp.papel = 'responsavel' order by tp.criado_em limit 1),
         p.id
    from regs r
    left join ultima u on u.rid = r.id
    left join lateral (select pp.id from public.ia_propostas_tarefa pp
                        where pp.status = 'pendente'
                          and pp.subtarefas @> jsonb_build_array(jsonb_build_object('registro_id', r.id::text))
                        limit 1) p on true
$$;
revoke execute on function public.fn_auditoria_tratamento(uuid) from public, anon;
grant execute on function public.fn_auditoria_tratamento(uuid) to authenticated;

-- ── 3. Achado repetido herda a tarefa ainda aberta ─────────────────────
create or replace function public.fn_auditoria_herda_tarefa()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_tarefa uuid;
  v_chk    uuid;
  v_prop   uuid;
begin
  select v.tarefa_id, v.checklist_id, v.proposta_id into v_tarefa, v_chk, v_prop
    from public.auditoria_tarefa_vinculos v
    join public.tarefas t on t.id = v.tarefa_id and t.ativo
   where v.chave = new.chave and t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada')
   order by v.criado_em desc limit 1;
  if v_tarefa is null then return null; end if;

  insert into public.auditoria_tarefa_vinculos (registro_id, chave, tarefa_id, checklist_id, proposta_id, criado_por)
  values (new.id, new.chave, v_tarefa, v_chk, v_prop, null)
  on conflict (registro_id, tarefa_id) do nothing;
  update public.auditoria_registros set status = 'em_analise' where id = new.id and status = 'aberto';
  return null;
end $$;
revoke execute on function public.fn_auditoria_herda_tarefa() from public, anon, authenticated;

create or replace trigger trg_auditoria_herda_tarefa
  after insert on public.auditoria_registros
  for each row execute function public.fn_auditoria_herda_tarefa();
