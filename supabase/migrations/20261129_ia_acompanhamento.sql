-- Auditoria → Tarefas, Fase 3 (29/11/2026): acompanhamento do tratamento.
-- Uma leitura só (fn_auditoria_acompanhamento) para a tela e para o assistente:
-- tarefas nascidas da Auditoria (atrasadas, paradas, concluídas há pouco), achados que
-- voltaram a aparecer e propostas esperando o ok há dias. Só lê; cobrar o responsável
-- é um comentário na tarefa, feito pela pessoa na tela (fn_comentar_tarefa).

create or replace function public.fn_auditoria_acompanhamento()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_hoje    date := (now() at time zone 'America/Rio_Branco')::date;
  v_exec    uuid;
  v_tarefas jsonb;
  v_voltou  jsonb;
  v_props   jsonb;
begin
  if not coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false) then
    raise exception 'ia:sem_acesso' using errcode = '42501';
  end if;

  -- Tarefas com achado ligado: abertas e as concluídas/canceladas nos últimos 30 dias
  select coalesce(jsonb_agg(x order by x->>'ordem'), '[]'::jsonb) into v_tarefas from (
    select jsonb_build_object(
      'tarefa_id', t.id, 'codigo', t.codigo, 'titulo', t.titulo, 'status', t.status::text,
      'prioridade', t.prioridade::text, 'prazo', t.dt_prazo, 'concluida_em', t.dt_conclusao,
      'aberta', t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada'),
      'dias_atraso', case when t.status in ('a_fazer', 'em_andamento', 'bloqueada') and t.dt_prazo < v_hoje
                          then v_hoje - t.dt_prazo else 0 end,
      'dias_sem_movimento', v_hoje - (coalesce(mov.ult, t.criado_em) at time zone 'America/Rio_Branco')::date,
      'ultimo_movimento', coalesce(mov.ult, t.criado_em),
      'atividade', a.codigo,
      'responsavel', (select u.nome_completo from public.tarefa_participantes tp join public.usuarios u on u.id = tp.usuario_id
                       where tp.tarefa_id = t.id and tp.papel = 'responsavel' order by tp.criado_em limit 1),
      'achados', vv.n, 'achados_abertos', vv.abertos,
      'subtarefas_pendentes', (select count(*) from public.tarefa_checklist c where c.tarefa_id = t.id and not c.concluida),
      'ordem', case when t.status in ('a_fazer', 'em_andamento', 'bloqueada') and t.dt_prazo < v_hoje then '0'
                    when t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada') then '1' else '2' end
               || coalesce(to_char(t.dt_prazo, 'YYYYMMDD'), '99999999')) x
      from (select v.tarefa_id, count(distinct v.registro_id) n,
                   count(distinct v.registro_id) filter (where r.status in ('aberto', 'em_analise')) abertos
              from public.auditoria_tarefa_vinculos v
              join public.auditoria_registros r on r.id = v.registro_id
             group by v.tarefa_id) vv
      join public.tarefas t on t.id = vv.tarefa_id and t.ativo
      left join public.atividades a on a.id = t.atividade_id
      left join lateral (select greatest(
                  (select max(h.criado_em) from public.tarefa_historico h where h.tarefa_id = t.id),
                  (select max(c.criado_em) from public.tarefa_comentarios c where c.tarefa_id = t.id)) ult) mov on true
     where public.fn_pode_ver_tarefa(t.id)
       and (t.status in ('a_fazer', 'em_andamento', 'em_revisao', 'bloqueada')
            or coalesce(t.dt_conclusao, t.atualizado_em) > now() - interval '30 days')
  ) s;

  -- Achados que voltaram a aparecer na última auditoria concluída
  select e.id into v_exec from public.auditoria_execucoes e
   where e.status = 'concluido' order by e.concluido_em desc nulls last limit 1;
  select coalesce(jsonb_agg(jsonb_build_object(
           'registro_id', tr.registro_id, 'titulo', r.titulo, 'severidade', r.severidade,
           'referencia', r.referencia_label, 'tarefa_id', tr.tarefa_id, 'codigo', tr.tarefa_codigo,
           'concluida_em', tr.tarefa_concluida_em)
           order by array_position(array['critico','alto','medio','baixo','info'], r.severidade)), '[]'::jsonb)
    into v_voltou
    from public.fn_auditoria_tratamento(v_exec) tr
    join public.auditoria_registros r on r.id = tr.registro_id
   where v_exec is not null and tr.situacao = 'voltou';

  -- Propostas pendentes há mais de 3 dias (as que a pessoa enxerga: dela ou, super_admin, todas)
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'titulo', p.titulo, 'dias', v_hoje - (p.criado_em at time zone 'America/Rio_Branco')::date,
           'pedida_por', u.nome_completo) order by p.criado_em), '[]'::jsonb)
    into v_props
    from public.ia_propostas_tarefa p
    left join public.usuarios u on u.id = p.usuario_id
   where p.status = 'pendente' and p.criado_em < now() - interval '3 days'
     and (p.usuario_id = auth.uid() or public.fn_perfil_atual() = 'super_admin');

  return jsonb_build_object(
    'hoje', v_hoje,
    'resumo', jsonb_build_object(
      'em_tratamento', (select count(*) from jsonb_array_elements(v_tarefas) e where (e->>'aberta')::boolean),
      'atrasadas', (select count(*) from jsonb_array_elements(v_tarefas) e where (e->>'dias_atraso')::int > 0),
      'paradas', (select count(*) from jsonb_array_elements(v_tarefas) e
                   where (e->>'aberta')::boolean and (e->>'dias_atraso')::int = 0 and (e->>'dias_sem_movimento')::int >= 7),
      'em_revisao', (select count(*) from jsonb_array_elements(v_tarefas) e where e->>'status' = 'em_revisao'),
      'concluidas_30d', (select count(*) from jsonb_array_elements(v_tarefas) e where e->>'status' = 'concluida'),
      'voltaram', jsonb_array_length(v_voltou),
      'propostas_paradas', jsonb_array_length(v_props)),
    'tarefas', (select coalesce(jsonb_agg(e - 'ordem'), '[]'::jsonb) from jsonb_array_elements(v_tarefas) e),
    'voltaram', v_voltou,
    'propostas_paradas', v_props);
end $$;
revoke execute on function public.fn_auditoria_acompanhamento() from public, anon;
grant execute on function public.fn_auditoria_acompanhamento() to authenticated;
