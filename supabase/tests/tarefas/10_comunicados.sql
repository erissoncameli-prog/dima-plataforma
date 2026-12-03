-- Testes dos comunicados (migração 20261213_tarefa_comunicados).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception 'TESTES_OK…', que desfaz tudo.
do $t$
declare
  v_sa uuid; v_co uuid; v_co2 uuid; v_tec uuid; v_con uuid; v_forn uuid; v_id uuid; v_id2 uuid; v_dest_f uuid; v_tok text;
  n int; j jsonb; ok boolean; v_log text := '';
begin
  select id into v_sa from usuarios where ativo and perfil = 'super_admin' and email is not null limit 1;
  select id into v_co from usuarios where ativo and perfil = 'coordenacao' and email is not null order by criado_em limit 1;
  select id into v_co2 from usuarios where ativo and perfil = 'coordenacao' and id <> v_co limit 1;
  select id into v_tec from usuarios where ativo and perfil = 'tecnico' and email is not null limit 1;
  select id into v_con from usuarios where ativo and perfil = 'consultor_externo' and email is not null limit 1;
  select id into v_forn from fornecedores where ativo and coalesce(btrim(email), '') <> ''
     and lower(btrim(email)) not in (select lower(email) from usuarios where email is not null) limit 1;
  if v_sa is null or v_co is null or v_co2 is null or v_tec is null or v_con is null or v_forn is null then
    raise exception 'FALHOU 0: sem dados para o teste'; end if;

  -- 1. técnico não envia comunicado
  perform set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  begin perform fn_comunicado_salvar(null, 'Teste', 'Mensagem de teste', array[v_tec], '{}');
        raise exception 'FALHOU 1: técnico salvou';
  exception when others then if sqlerrm not like 'comunicado:sem_permissao%' then raise; end if; end;
  -- tarefa tipo comunicado não nasce por fora
  begin insert into tarefas (titulo, criado_por, tipo) values ('x', v_tec, 'comunicado'); raise exception 'FALHOU 1b: insert direto';
  exception when others then if sqlerrm not like 'comunicado:so_pela_tela%' then raise; end if; end;
  v_log := v_log || '1 ok; ';

  -- 2. coordenação salva rascunho com usuários, consultor e fornecedor
  perform set_config('request.jwt.claims', json_build_object('sub', v_co, 'role', 'authenticated')::text, true);
  v_id := fn_comunicado_salvar(null, 'TESTE comunicado', 'curta', array[v_tec, v_con, v_co], array[v_forn]);
  select count(*) into n from tarefa_comunicado_destinatarios where tarefa_id = v_id and ativo;
  if n <> 4 then raise exception 'FALHOU 2a: % destinatários (esperado 4)', n; end if;
  if (select tipo from tarefa_comunicado_destinatarios where tarefa_id = v_id and usuario_id = v_con) <> 'consultor' then raise exception 'FALHOU 2b: consultor'; end if;
  if not fn_comunicado_pode_editar(v_id) then raise exception 'FALHOU 2c: autora não edita'; end if;
  -- tira o consultor e devolve: nada se apaga
  perform fn_comunicado_salvar(v_id, 'TESTE comunicado', 'curta', array[v_tec, v_co], array[v_forn]);
  select count(*) into n from tarefa_comunicado_destinatarios where tarefa_id = v_id;
  if n <> 4 then raise exception 'FALHOU 2d: linha sumiu (%)', n; end if;
  perform fn_comunicado_salvar(v_id, 'TESTE comunicado', 'curta', array[v_tec, v_con, v_co], array[v_forn]);
  begin perform fn_comunicado_enviar(v_id, null); raise exception 'FALHOU 2e: enviou mensagem curta';
  exception when others then if sqlerrm not like 'comunicado:mensagem_curta%' then raise; end if; end;
  perform fn_comunicado_salvar(v_id, 'TESTE comunicado', 'Mensagem do comunicado de teste.', array[v_tec, v_con, v_co], array[v_forn]);
  v_log := v_log || '2 ok; ';

  -- 3. outra coordenação vê na gestão mas não edita; técnico não vê o rascunho
  perform set_config('request.jwt.claims', json_build_object('sub', v_co2, 'role', 'authenticated')::text, true);
  if fn_comunicado_pode_editar(v_id) then raise exception 'FALHOU 3a: outra coordenação edita'; end if;
  if not exists (select 1 from jsonb_array_elements(fn_comunicado_lista()->'gerir') e where (e->>'id')::uuid = v_id) then raise exception 'FALHOU 3b: gestão não vê'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  if fn_pode_ver_tarefa(v_id) then raise exception 'FALHOU 3c: técnico vê rascunho'; end if;
  begin perform fn_comunicado_detalhe(v_id); raise exception 'FALHOU 3d: técnico abriu rascunho';
  exception when others then if sqlerrm not like 'comunicado:sem_acesso%' then raise; end if; end;
  v_log := v_log || '3 ok; ';

  -- 4. agendar, voltar ao rascunho, enviar agora
  perform set_config('request.jwt.claims', json_build_object('sub', v_co, 'role', 'authenticated')::text, true);
  j := fn_comunicado_enviar(v_id, now() + interval '1 day');
  if j->>'situacao' <> 'agendado' then raise exception 'FALHOU 4a: %', j; end if;
  perform fn_comunicado_voltar_rascunho(v_id);
  j := fn_comunicado_enviar(v_id, null);
  if j->>'situacao' <> 'enviado' or (j->>'destinatarios')::int <> 4 then raise exception 'FALHOU 4b: %', j; end if;
  select count(*) into n from tarefa_comunicado_destinatarios where tarefa_id = v_id and email_pendente;
  if n <> 4 then raise exception 'FALHOU 4c: % na fila', n; end if;
  select count(*) into n from notificacoes where entidade_id = v_id;
  if n <> 3 then raise exception 'FALHOU 4d: % avisos no sino (esperado 3)', n; end if;
  if fn_tarefa_email_pendentes() < 4 then raise exception 'FALHOU 4e: cron não vê a fila'; end if;
  v_log := v_log || '4 ok; ';

  -- 5. enviado não muda
  begin perform fn_comunicado_salvar(v_id, 'Outro título', 'Mensagem do comunicado de teste.', array[v_tec], '{}'); raise exception 'FALHOU 5a: editou enviado';
  exception when others then if sqlerrm not like 'comunicado:nao_editavel%' then raise; end if; end;
  begin update tarefas set titulo = 'mudou' where id = v_id; raise exception 'FALHOU 5b: update direto';
  exception when others then if sqlerrm not like 'comunicado:so_pela_tela%' then raise; end if; end;
  begin insert into tarefa_comentarios (tarefa_id, autor_id, corpo) values (v_id, v_co, 'oi'); raise exception 'FALHOU 5c: comentou';
  exception when others then if sqlerrm not like 'comunicado:nao_aceita%' then raise; end if; end;
  begin insert into tarefa_anexos (tarefa_id, arquivo_url, arquivo_nome, tamanho, enviado_por)
        values (v_id, 'x/tarefas-anexos/' || v_id || '/a.pdf', 'a.pdf', 10, v_co); raise exception 'FALHOU 5d: anexou depois de enviar';
  exception when others then if sqlerrm not like 'comunicado:anexo_travado%' then raise; end if; end;
  v_log := v_log || '5 ok; ';

  -- 6. técnico recebe, abre, dá ciência
  perform set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  if not fn_pode_ver_tarefa(v_id) then raise exception 'FALHOU 6a: destinatário não vê'; end if;
  j := fn_comunicado_detalhe(v_id);
  if j->'eu' is null or j ? 'destinatarios' then raise exception 'FALHOU 6b: detalhe %', j; end if;
  if (fn_comunicado_lista()->>'pendentes')::int < 1 then raise exception 'FALHOU 6c: pendente não conta'; end if;
  perform fn_comunicado_marcar_lido(v_id);
  perform fn_comunicado_ciente(v_id);
  if (select ciente_origem from tarefa_comunicado_destinatarios where tarefa_id = v_id and usuario_id = v_tec) <> 'plataforma' then raise exception 'FALHOU 6d'; end if;
  begin perform fn_comunicado_lembrar(v_id); raise exception 'FALHOU 6e: técnico lembrou';
  exception when others then if sqlerrm not like 'comunicado:sem_permissao%' then raise; end if; end;
  v_log := v_log || '6 ok; ';

  -- 7. fila de e-mail e link do fornecedor (sem login)
  perform set_config('request.jwt.claims', '', true);
  select count(*) into n from fn_comunicado_email_reservar(50) r where r.tarefa_id = v_id;
  if n <> 4 then raise exception 'FALHOU 7a: reservou %', n; end if;
  select r.dest_id, r.token into v_dest_f, v_tok from tarefa_comunicado_destinatarios d
    cross join lateral (select d.id as dest_id, fn_comunicado_token(d.id) as token) r
   where d.tarefa_id = v_id and d.fornecedor_id = v_forn;
  perform fn_comunicado_email_marcar(d.id, true, null) from tarefa_comunicado_destinatarios d where d.tarefa_id = v_id;
  j := fn_publico_comunicado(v_tok);
  if j ? 'erro' or j->>'titulo' <> 'TESTE comunicado' then raise exception 'FALHOU 7b: %', j; end if;
  if fn_publico_comunicado(left(v_tok, 63) || case when right(v_tok, 1) = '0' then '1' else '0' end) ->> 'erro' <> 'link_invalido' then raise exception 'FALHOU 7c: token adulterado'; end if;
  j := fn_publico_comunicado_ciente(v_tok);
  if j ? 'erro' then raise exception 'FALHOU 7d: %', j; end if;
  if (select ciente_origem from tarefa_comunicado_destinatarios where id = v_dest_f) <> 'link' then raise exception 'FALHOU 7e'; end if;
  v_log := v_log || '7 ok; ';

  -- 8. lembrete só para quem falta (consultor e coordenação), um por hora
  perform set_config('request.jwt.claims', json_build_object('sub', v_co2, 'role', 'authenticated')::text, true);
  n := fn_comunicado_lembrar(v_id);
  if n <> 2 then raise exception 'FALHOU 8a: lembrete para %', n; end if;
  begin perform fn_comunicado_lembrar(v_id); raise exception 'FALHOU 8b: segundo lembrete';
  exception when others then if sqlerrm not like 'comunicado:lembrete_recente%' then raise; end if; end;
  j := fn_comunicado_detalhe(v_id);
  if jsonb_array_length(j->'destinatarios') <> 4 then raise exception 'FALHOU 8c: detalhe gestor'; end if;
  v_log := v_log || '8 ok; ';

  -- 9. agendado vence e a rotina publica
  perform set_config('request.jwt.claims', json_build_object('sub', v_sa, 'role', 'authenticated')::text, true);
  v_id2 := fn_comunicado_salvar(null, 'TESTE agendado', 'Mensagem agendada de teste.', array[v_tec], '{}', v_id);
  perform fn_comunicado_enviar(v_id2, now() + interval '3 hours');
  update tarefa_comunicados set enviar_em = now() - interval '1 minute' where tarefa_id = v_id2;
  perform set_config('request.jwt.claims', '', true);
  perform fn_comunicado_rotina();
  if (select situacao from tarefa_comunicados where tarefa_id = v_id2) <> 'enviado' then raise exception 'FALHOU 9a: rotina não publicou'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  if jsonb_array_length(fn_comunicado_detalhe(v_id)->'retificacoes') <> 1 then raise exception 'FALHOU 9b: retificação'; end if;
  v_log := v_log || '9 ok; ';

  -- 10. sem login não lê nada
  perform set_config('request.jwt.claims', '', true);
  if fn_comunicado_lista() is not null then raise exception 'FALHOU 10a'; end if;
  if fn_comunicado_pode_enviar() then raise exception 'FALHOU 10b'; end if;
  v_log := v_log || '10 ok; ';

  raise exception 'TESTES_OK %', v_log;
end $t$;
