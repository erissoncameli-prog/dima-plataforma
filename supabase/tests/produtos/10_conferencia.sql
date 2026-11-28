-- Testes da conferência da coordenação (migração 20261130_produto_conferencia).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception
-- 'TESTES_OK…', que desfaz tudo. Mandar junto (mesma chamada) com o _sql_editor e a migração
-- se ainda não estiverem aplicados.
do $t$
declare
  v_eri uuid; v_luc uuid; v_lar uuid; v_leo uuid; v_ct uuid; v_pess uuid; v_outro uuid;
  v_p1 uuid; v_e1 uuid; v_c1 uuid; v_p2 uuid; v_e2 uuid; r jsonb; e record; v_log text := '';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select id into v_luc from usuarios where nome_completo = 'Luciana Cristina Rôla de Souza';
  select id into v_lar from usuarios where nome_completo = 'Larisse Cristine Sá Costa Cruz';
  select id into v_leo from usuarios where nome_completo = 'Leonardo das Neves Carvalho';
  select c.id into v_ct from contratos c where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  select id into v_pess from matriz_itens where ativo and unidade = 'pessoas' order by ordem limit 1;
  select id into v_outro from matriz_itens where ativo and coalesce(unidade,'') <> 'pessoas' order by ordem limit 1;

  -- preparação (sem login)
  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 991, 'TESTE conferência 1', 1000, 'pendente') returning id into v_p1;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p1, v_ct, 1, 100, 1000, 'em_analise', v_eri, 'https://x/storage/v1/object/public/entregas-docs/produtos/teste/nt.pdf', current_date)
    returning id into v_e1;
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, status, criado_por)
    values (v_e1, v_pess, 38, 'pessoas', 'pendente', v_eri) returning id into v_c1;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 992, 'TESTE conferência 2', 500, 'pendente') returning id into v_p2;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p2, v_ct, 1, 100, 500, 'em_analise', v_eri, 'https://x/storage/v1/object/public/entregas-docs/produtos/teste/nt2.pdf', current_date)
    returning id into v_e2;

  -- 1. avaliação técnica não leva direto a 'aprovada'
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  begin
    update contratos_produtos_entregas set situacao = 'aprovada', tipo_decisao = 'aprovacao_total' where id = v_e1;
    raise exception 'FALHOU 1: aprovou direto';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_OBRIGATORIA%' then raise exception 'FALHOU 1: %', sqlerrm; end if;
  end;
  v_log := v_log || '1 ok; ';

  -- 2. avaliação técnica → em_conferencia, abre as duas tarefas, produto em_conferencia
  update contratos_produtos_entregas set situacao = 'em_conferencia', tipo_decisao = 'aprovacao_total',
         despachado_por = v_eri, despachado_em = now(), despacho_numero = 'DESP-TESTE' where id = v_e1;
  select * into e from contratos_produtos_entregas where id = v_e1;
  if e.conf_tarefa_matriz is null or e.conf_tarefa_genero is null then raise exception 'FALHOU 2: tarefas não abertas'; end if;
  if not exists (select 1 from tarefa_participantes where tarefa_id = e.conf_tarefa_matriz and usuario_id = v_luc) then
    raise exception 'FALHOU 2: tarefa da Matriz não foi para a Luciana'; end if;
  if not exists (select 1 from tarefa_participantes where tarefa_id = e.conf_tarefa_genero and usuario_id = v_lar) then
    raise exception 'FALHOU 2: tarefa de gênero não foi para a Larisse'; end if;
  if (select situacao from contratos_produtos where id = v_p1) <> 'em_conferencia' then raise exception 'FALHOU 2: produto não ficou em conferência'; end if;
  if e.lancamento_id is not null then raise exception 'FALHOU 2: lançamento nasceu antes da conferência'; end if;
  v_log := v_log || '2 ok; ';

  -- 3. produto não vai a 'aprovado' pela tela
  begin
    update contratos_produtos set situacao = 'aprovado' where id = v_p1;
    raise exception 'FALHOU 3: produto aprovado direto';
  exception when others then
    if sqlerrm not like 'PRODUTO_SITUACAO_SISTEMA%' then raise exception 'FALHOU 3: %', sqlerrm; end if;
  end;
  -- decisão técnica não muda durante a conferência
  begin
    update contratos_produtos_entregas set pct_entregue = 50 where id = v_e1;
    raise exception 'FALHOU 3b: mudou a decisão';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_PENDENTE%' then raise exception 'FALHOU 3b: %', sqlerrm; end if;
  end;
  v_log := v_log || '3 ok; ';

  -- 4. quem não é designada (ou avaliou) não confere
  begin
    perform fn_conf_concluir(v_e1, 'matriz', jsonb_build_object('itens', jsonb_build_array(jsonb_build_object('contrib_id', v_c1, 'valor', 38, 'status', 'confirmado'))));
    raise exception 'FALHOU 4: Erisson conferiu';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_SEM_PERMISSAO%' then raise exception 'FALHOU 4: %', sqlerrm; end if;
  end;
  v_log := v_log || '4 ok; ';

  -- 5. gênero: soma tem de bater com o indicador de pessoas (38)
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  begin
    perform fn_conf_concluir(v_e1, 'genero', '{"marcador":2,"justificativa":"Oficina com vagas para mulheres","pessoas":{"mulheres":20,"homens":16}}');
    raise exception 'FALHOU 5: aceitou soma errada';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_GENERO: a soma%' then raise exception 'FALHOU 5: %', sqlerrm; end if;
  end;
  begin
    perform fn_conf_concluir(v_e1, 'genero', '{"marcador":2,"justificativa":"curta"}');
    raise exception 'FALHOU 5b: aceitou sem justificativa';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_GENERO%' then raise exception 'FALHOU 5b: %', sqlerrm; end if;
  end;
  r := fn_conf_concluir(v_e1, 'genero', '{"marcador":2,"justificativa":"Oficina com vagas para mulheres","pessoas":{"mulheres":22,"homens":16},"ia_uso":"sem_ia"}');
  if (r->>'aprovada')::boolean then raise exception 'FALHOU 5c: aprovou só com gênero'; end if;
  if (select status from tarefas where id = e.conf_tarefa_genero) <> 'concluida' then raise exception 'FALHOU 5c: tarefa de gênero não fechou'; end if;
  v_log := v_log || '5 ok; ';

  -- 6. Matriz: não conclui com indicador pendente; ajusta 38 → 40 e reabre o gênero
  perform set_config('request.jwt.claims', json_build_object('sub', v_luc, 'role', 'authenticated')::text, true);
  begin
    perform fn_conf_concluir(v_e1, 'matriz', '{"itens":[]}');
    raise exception 'FALHOU 6: concluiu com pendente';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_MATRIZ: ainda há%' then raise exception 'FALHOU 6: %', sqlerrm; end if;
  end;
  r := fn_conf_concluir(v_e1, 'matriz', jsonb_build_object('itens', jsonb_build_array(
         jsonb_build_object('contrib_id', v_c1, 'valor', 40, 'status', 'confirmado'),
         jsonb_build_object('matriz_item_id', v_outro, 'valor', 1, 'status', 'confirmado'))));
  if (r->>'aprovada')::boolean then raise exception 'FALHOU 6b: aprovou com gênero desatualizado'; end if;
  if exists (select 1 from entrega_conferencias where entrega_id = v_e1 and parte = 'genero' and ativo) then
    raise exception 'FALHOU 6b: gênero não foi reaberto'; end if;
  select * into e from contratos_produtos_entregas where id = v_e1;
  if (select status from tarefas where id = e.conf_tarefa_genero) <> 'a_fazer' then raise exception 'FALHOU 6b: nova tarefa de gênero não abriu'; end if;
  if (select count(*) from produto_matriz_contribuicao where produto_id = v_e1 and status = 'confirmado') <> 2 then
    raise exception 'FALHOU 6b: indicadores não confirmados'; end if;
  v_log := v_log || '6 ok; ';

  -- 7. gênero de novo (40) ⇒ aprovada, lançamento a pagar, produto aprovado
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  r := fn_conf_concluir(v_e1, 'genero', '{"marcador":2,"justificativa":"Oficina com vagas para mulheres","pessoas":{"mulheres":24,"homens":16}}');
  if not (r->>'aprovada')::boolean then raise exception 'FALHOU 7: não aprovou: %', r; end if;
  select * into e from contratos_produtos_entregas where id = v_e1;
  if e.situacao <> 'aprovada' or e.lancamento_id is null then raise exception 'FALHOU 7: sem lançamento'; end if;
  if (select situacao from execucao_financeira where id = e.lancamento_id) <> 'a_pagar' then raise exception 'FALHOU 7: lançamento não está a pagar'; end if;
  if (select situacao from contratos_produtos where id = v_p1) <> 'aprovado' then raise exception 'FALHOU 7: produto não aprovado'; end if;
  if (select status from tarefas where id = e.conf_tarefa_matriz) <> 'concluida' then raise exception 'FALHOU 7: tarefa da Matriz aberta'; end if;
  v_log := v_log || '7 ok; ';

  -- 8. retroativa: refaz gênero de entrega aprovada sem mexer na situação
  r := fn_conf_concluir(v_e1, 'genero', '{"marcador":3,"justificativa":"Revisão: foco principal em mulheres","pessoas":{"mulheres":24,"homens":16}}');
  if not (r->>'retroativa')::boolean then raise exception 'FALHOU 8: não marcou retroativa'; end if;
  if (select count(*) from entrega_conferencias where entrega_id = v_e1 and parte = 'genero' and ativo) <> 1 then raise exception 'FALHOU 8: mais de uma ativa'; end if;
  v_log := v_log || '8 ok; ';

  -- 9. devolver à avaliação técnica
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  update contratos_produtos_entregas set situacao = 'em_conferencia', tipo_decisao = 'aprovacao_total',
         despachado_por = v_eri, despachado_em = now(), despacho_numero = 'DESP-TESTE2' where id = v_e2;
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  begin
    perform fn_conf_devolver(v_e2, 'genero', 'curto');
    raise exception 'FALHOU 9: aceitou motivo curto';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_MOTIVO%' then raise exception 'FALHOU 9: %', sqlerrm; end if;
  end;
  select * into e from contratos_produtos_entregas where id = v_e2;
  perform fn_conf_devolver(v_e2, 'genero', 'O relatório não traz a lista de presença das oficinas.');
  if (select situacao from contratos_produtos_entregas where id = v_e2) <> 'em_analise' then raise exception 'FALHOU 9: não voltou'; end if;
  if (select situacao from contratos_produtos where id = v_p2) <> 'em_analise' then raise exception 'FALHOU 9: produto não voltou'; end if;
  if (select status from tarefas where id = e.conf_tarefa_matriz) <> 'cancelada' then raise exception 'FALHOU 9: tarefa não cancelada'; end if;
  if not exists (select 1 from notificacoes where entidade_id = v_e2 and usuario_id = v_eri and titulo like 'Conferência devolveu%') then
    raise exception 'FALHOU 9: sem aviso a quem avaliou'; end if;
  v_log := v_log || '9 ok; ';

  -- 10. registro imutável
  begin
    update entrega_conferencias set justificativa = 'x' where entrega_id = v_e1;
    raise exception 'FALHOU 10: alterou registro';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_IMUTAVEL%' then raise exception 'FALHOU 10: %', sqlerrm; end if;
  end;
  v_log := v_log || '10 ok; ';

  -- 11. designação: só super_admin; titular novo empurra o antigo para reserva
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  begin
    perform fn_conf_designar('genero', v_leo, 'reserva', true);
    raise exception 'FALHOU 11: coordenação designou';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_SEM_PERMISSAO%' then raise exception 'FALHOU 11: %', sqlerrm; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  perform fn_conf_designar('genero', v_leo, 'titular', true);
  if not exists (select 1 from produto_conferentes where parte = 'genero' and usuario_id = v_lar and papel = 'reserva' and ativo) then
    raise exception 'FALHOU 11: titular antiga não virou reserva'; end if;
  v_log := v_log || '11 ok; ';

  -- 12. fila e detalhe respondem
  r := fn_conf_fila('historico');
  if jsonb_array_length(r) < 1 then raise exception 'FALHOU 12: histórico vazio'; end if;
  r := fn_conf_detalhe(v_e1);
  if jsonb_array_length(r->'conferencias') < 3 then raise exception 'FALHOU 12: detalhe sem conferências'; end if;
  v_log := v_log || '12 ok';

  raise exception 'TESTES_OK: %', v_log;
end $t$;
