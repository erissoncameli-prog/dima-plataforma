-- Quem é cobrado, resposta por e-mail e validação vencida.
create function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FALHOU: %', m; end if; raise notice 'ok  %', m; end $$;
create function pg_temp.u(n text) returns uuid language sql as $$ select id from usuarios where nome_completo = n $$;
create function pg_temp.t(p_cod text, p_status status_tarefa, p_prazo date, p_resp text[], p_ent text default null, p_tipo text default 'outras') returns uuid language plpgsql as $$
declare v uuid; begin
  insert into tarefas (codigo, titulo, status, criado_por, dt_prazo, entidade_tipo, tipo) values (p_cod, 'T '||p_cod, p_status, pg_temp.u('Criadora'), p_prazo, p_ent, p_tipo) returning id into v;
  insert into tarefa_participantes select v, pg_temp.u(x), 'responsavel' from unnest(p_resp) x; return v; end $$;
-- resumo de um dia: "grupo:codigo" da pessoa
create function pg_temp.d(p_dia date, p_quem text) returns text language sql as $$
  select coalesce(string_agg(grupo||':'||codigo, ',' order by grupo, codigo), '') from fn_tarefa_digest(p_dia) where nome = p_quem $$;
create function pg_temp.mail(p_t uuid, p_autor text, p_corpo text, p_chk uuid default null) returns text language plpgsql as $$
declare c uuid; begin insert into tarefa_comentarios (tarefa_id, autor_id, corpo, origem, checklist_id) values (p_t, pg_temp.u(p_autor), p_corpo, 'email', p_chk) returning id into c;
  return fn_tarefa_resposta_email(c); end $$;
insert into usuarios (nome_completo, email, perfil) values ('Criadora','c@x','coordenacao'),('Resp','r@x','tecnico'),('Resp2','r2@x','tecnico'),('Super','s@x','super_admin'),('Sub','u@x','tecnico');

do $$
declare r text; t uuid; k uuid; k2 uuid; f uuid; n int; dia date := date '2026-11-04'; hoje date := (now() at time zone 'America/Rio_Branco')::date;
begin
  -- calendário
  perform pg_temp.ok(not fn_dia_util('2026-12-25') and not fn_dia_util('2026-12-26') and fn_dia_util('2026-12-28'), 'feriado e fim de semana não são dia útil');
  perform pg_temp.ok(not fn_dia_util('2026-04-03') and not fn_dia_util('2027-03-26') and fn_dia_util('2026-04-02'), 'Sexta-feira Santa calculada');
  perform pg_temp.ok(fn_dias_uteis_desde('2026-12-18','2026-12-28') = 5, 'dias úteis pulam o Natal');

  -- a fazer → responsável; em revisão → ninguém além de quem criou
  t := pg_temp.t('A', 'a_fazer', dia - 5, array['Resp','Resp2']);
  perform pg_temp.ok(pg_temp.d(dia,'Resp') = 'fazer:A' and pg_temp.d(dia,'Criadora') = '', 'a fazer: cobra o responsável, não quem criou');
  perform pg_temp.ok(pg_temp.d('2026-11-07','Resp') = '' and pg_temp.d('2026-11-02','Resp') = '', 'sábado e feriado: ninguém recebe');
  update tarefas set status = 'em_revisao' where id = t;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para, criado_em) values (t, pg_temp.u('Resp'), 'envio_revisao', 'em_revisao', '2026-11-04 15:00-05');
  perform pg_temp.ok(not exists (select 1 from generate_series(date '2026-11-04', '2026-12-31', '1 day') g, fn_tarefa_digest(g::date) x where x.nome in ('Resp','Resp2')), 'em revisão: responsável nunca é cobrado');
  perform pg_temp.ok((select array_agg(g::date order by g) from generate_series(date '2026-11-04', '2026-11-26', '1 day') g where pg_temp.d(g::date,'Criadora') <> '')
    = array[date '2026-11-09','2026-11-12','2026-11-17','2026-11-18','2026-11-24'], 'quem criou: lembrete a cada 3 dias úteis');
  perform pg_temp.ok(pg_temp.d('2026-11-17','Super') = '' and pg_temp.d('2026-11-18','Super') = 'validar:A', 'super_admin entra no 10º dia útil');
  update usuarios set ativo = false where nome_completo = 'Criadora';
  perform pg_temp.ok(pg_temp.d('2026-11-09','Super') = 'validar:A' and pg_temp.d('2026-11-09','Criadora') = '', 'quem criou saiu: super_admin valida desde o início');
  update usuarios set ativo = true where nome_completo = 'Criadora';
  update tarefas set ativo = false;

  -- aprovador: super_admin só depois de 10 dias úteis
  t := pg_temp.t('B', 'em_revisao', hoje, array['Resp']);
  insert into tarefa_historico (tarefa_id, tipo, para, criado_em) values (t, 'envio_revisao', 'em_revisao', now() - interval '5 days');
  perform set_config('t.uid', pg_temp.u('Super')::text, true);
  perform pg_temp.ok(not fn_tarefa_aprovador(t), 'super_admin não valida antes do prazo');
  update tarefa_historico set criado_em = now() - interval '25 days' where tarefa_id = t;
  perform pg_temp.ok(fn_tarefa_aprovador(t) and (select posso_validar and dias_uteis >= 10 from fn_tarefas_em_validacao()), 'super_admin valida depois de 10 dias úteis');
  perform set_config('t.uid', pg_temp.u('Resp')::text, true);
  perform pg_temp.ok(not fn_tarefa_aprovador(t), 'responsável não valida a própria entrega');
  update tarefas set status = 'em_andamento' where id = t;
  perform set_config('t.uid', pg_temp.u('Super')::text, true);
  perform pg_temp.ok(not fn_tarefa_aprovador(t), 'devolvida: super_admin perde a vez');
  perform set_config('t.uid', '', true);
  update tarefas set ativo = false;

  -- resposta por e-mail entrega
  t := pg_temp.t('C', 'a_fazer', hoje, array['Resp','Resp2']);
  r := pg_temp.mail(t,'Resp','Segue pronto'); perform pg_temp.ok(r = 'entregue' and (select status from tarefas where id=t) = 'em_revisao', 'resposta do responsável entrega a tarefa');
  perform pg_temp.ok((select count(*)=1 and min(evento)='revisao' and min(dados->>'autor_id')=pg_temp.u('Resp')::text from tarefa_email_fila where tarefa_id=t), 'um e-mail de validação na fila, sem comentário repetido');
  perform pg_temp.ok((select corpo from tarefa_comentarios where tarefa_id=t) = 'Entrega para revisão: Segue pronto', 'nota da entrega gravada');
  perform pg_temp.ok((select fn_tarefa_resposta_email(id) from tarefa_comentarios where tarefa_id=t) = 'repetida', 'a mesma resposta não age duas vezes');
  r := pg_temp.mail(t,'Resp','Obrigado'); perform pg_temp.ok(r = 'comentario' and (select destinatarios from tarefa_email_fila where tarefa_id=t and evento='comentario') = array[pg_temp.u('Criadora')], 'depois de entregue vira só comentário, para quem criou');
  t := pg_temp.t('D', 'a_fazer', hoje, array['Resp','Criadora']);
  r := pg_temp.mail(t,'Criadora','E aí?'); perform pg_temp.ok(r = 'comentario' and (select status from tarefas where id=t) = 'a_fazer', 'resposta de quem criou não entrega');
  t := pg_temp.t('E', 'a_fazer', hoje, array['Resp'], 'tdr_licitacao_rodada');
  r := pg_temp.mail(t,'Resp','Feito'); perform pg_temp.ok(r = 'pelo_sistema' and (select status from tarefas where id=t) = 'a_fazer', 'tarefa fechada pelo sistema não é entregue por e-mail');
  t := pg_temp.t('F', 'a_fazer', hoje, array['Resp'], null, 'reuniao');
  r := pg_temp.mail(t,'Resp','Confirmo'); perform pg_temp.ok(r = 'comentario' and (select status from tarefas where id=t) = 'a_fazer', 'resposta a convite de reunião não entrega');
  update tarefas set ativo = false;

  -- subtarefas
  t := pg_temp.t('G', 'a_fazer', null, array['Resp']);
  insert into tarefa_checklist (tarefa_id, descricao, responsavel_usuario_id, dt_prazo) values (t, 'S1', pg_temp.u('Sub'), dia) returning id into k;
  insert into tarefa_checklist (tarefa_id, descricao, responsavel_usuario_id, dt_prazo) values (t, 'S2', pg_temp.u('Sub'), dia) returning id into k2;
  perform pg_temp.ok(pg_temp.d(dia,'Sub') = 'subtarefa:G,subtarefa:G' and pg_temp.d(dia,'Resp') = '', 'subtarefa cobra só o responsável por ela');
  r := pg_temp.mail(t,'Resp','Pronto'); perform pg_temp.ok(r = 'falta_subtarefa' and (select status from tarefas where id=t) = 'a_fazer', 'com subtarefa pendente a resposta não entrega');
  r := pg_temp.mail(t,'Sub','Feito', k); perform pg_temp.ok(r = 'subtarefa_concluida' and (select concluida from tarefa_checklist where id=k), 'resposta do responsável conclui a subtarefa');
  perform pg_temp.ok((select dados->>'pendentes' from tarefa_email_fila where tarefa_id=t and evento='subtarefa_concluida') = '1', 'responsável da tarefa é avisado');
  update tarefa_comentarios set criado_em = '2026-11-01' where tarefa_id = t;
  insert into tarefa_comentarios (tarefa_id, autor_id, corpo, checklist_id, criado_em) values (t, pg_temp.u('Sub'), 'respondi no painel', k2, '2026-11-03 10:00-05');
  perform pg_temp.ok(pg_temp.d(dia,'Sub') = '' and pg_temp.d('2026-11-06','Resp') = 'conferir:G' and pg_temp.d('2026-11-09','Sub') = 'subtarefa:G', 'respondida sem concluir: pausa de 3 dias úteis e o responsável confere');
  perform set_config('t.uid', pg_temp.u('Sub')::text, true);
  perform fn_subtarefa_concluir(k2, true);
  perform set_config('t.uid', '', true);
  perform pg_temp.ok((select count(*) from tarefa_email_fila where tarefa_id=t and evento='subtarefa_concluida' and dados->>'pendentes' = '0') = 1, 'última subtarefa: "pronta para enviar"');
  insert into fornecedores (nome) values ('Forn') returning id into f;
  insert into tarefa_checklist (tarefa_id, descricao, responsavel_fornecedor_id, dt_prazo) values (t, 'S3', f, dia) returning id into k;
  insert into tarefa_comentarios (tarefa_id, autor_fornecedor_id, corpo, origem, checklist_id) values (t, f, 'vai amanhã', 'email', k) returning id into k2;
  r := fn_tarefa_resposta_email(k2); perform pg_temp.ok(r = 'comentario' and not (select concluida from tarefa_checklist where id=k), 'resposta de fornecedor não conclui a subtarefa');
  update tarefas set ativo = false;

  -- respondeu no painel sem entregar: pausa; quem criou falou depois: volta a cobrar
  t := pg_temp.t('H', 'em_andamento', dia - 3, array['Resp','Resp2']);
  insert into tarefa_comentarios (tarefa_id, autor_id, corpo, criado_em) values (t, pg_temp.u('Resp'), 'andando', '2026-11-03 10:00-05');
  perform pg_temp.ok(pg_temp.d(dia,'Resp') = '' and pg_temp.d(dia,'Resp2') = 'fazer:H' and pg_temp.d('2026-11-09','Resp') = 'fazer:H', 'quem comentou fica 3 dias úteis sem cobrança; o outro não');
  insert into tarefa_comentarios (tarefa_id, autor_id, corpo, criado_em) values (t, pg_temp.u('Criadora'), 'e então?', '2026-11-03 12:00-05');
  perform pg_temp.ok(pg_temp.d(dia,'Resp') = 'fazer:H', 'quem criou respondeu: a vez volta ao responsável');
  update tarefas set status = 'bloqueada' where id = t;
  perform pg_temp.ok(pg_temp.d(dia,'Resp') = '' and pg_temp.d('2026-11-09','Criadora') = 'bloqueada:H' and pg_temp.d('2026-11-10','Criadora') = '', 'bloqueada: só quem criou, às segundas');
end $$;
select pg_temp.ok(not has_function_privilege('authenticated','fn_tarefa_digest(date)','execute') and not has_function_privilege('authenticated','fn_tarefa_resposta_email(uuid)','execute')
  and not has_function_privilege('anon','fn_tarefas_em_validacao()','execute') and has_function_privilege('service_role','fn_tarefa_digest(date)','execute'), 'permissões');
