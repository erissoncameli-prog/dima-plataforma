-- Testes das funções da Visão Geral › Minhas tarefas (migração 20261212_visao_geral_minhas_pendencias).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception 'TESTES_OK…', que desfaz tudo.
do $t$
declare
  v_ct uuid; v_at uuid; v_resp uuid; v_tec uuid; v_coord uuid; v_forn uuid;
  v_p1 uuid; v_p2 uuid; v_p3 uuid; v_p4 uuid; v_e1 uuid; n int; d int; v_log text := '';
begin
  -- contrato vigente com responsável ativo na atividade
  select c.id, c.atividade_id, ar.usuario_id into v_ct, v_at, v_resp
    from contratos c
    join atividade_responsaveis ar on ar.atividade_id = c.atividade_id and ar.ativo and ar.papel = 'responsavel'
    join usuarios u on u.id = ar.usuario_id and u.ativo and u.perfil not in ('super_admin','coordenacao')
   where c.status = 'vigente'
     and not exists (select 1 from fornecedor_usuarios fu where fu.fornecedor_id = c.fornecedor_id and fu.usuario_id = ar.usuario_id and fu.ativo)
   order by c.criado_em desc limit 1;
  -- técnico ativo sem vínculo com a atividade
  select u.id into v_tec from usuarios u where u.ativo and u.perfil = 'tecnico'
     and not exists (select 1 from atividade_responsaveis ar where ar.atividade_id = v_at and ar.usuario_id = u.id and ar.ativo)
   limit 1;
  select u.id into v_coord from usuarios u where u.ativo and u.perfil = 'coordenacao'
     and not exists (select 1 from atividade_responsaveis ar where ar.atividade_id = v_at and ar.usuario_id = u.id and ar.ativo)
   limit 1;
  if v_ct is null or v_tec is null or v_coord is null then raise exception 'FALHOU 0: sem dados para o teste'; end if;

  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao, dt_vencimento)
    values (v_ct, 981, 'TESTE vence em 5 dias', 1000, 'pendente', current_date + 5) returning id into v_p1;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao, dt_vencimento)
    values (v_ct, 982, 'TESTE vencido há 10 dias', 1000, 'pendente', current_date - 10) returning id into v_p2;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao, dt_vencimento)
    values (v_ct, 983, 'TESTE vencido há 120 dias', 1000, 'pendente', current_date - 120) returning id into v_p3;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao, dt_vencimento)
    values (v_ct, 984, 'TESTE em avaliação', 1000, 'pendente', current_date + 60) returning id into v_p4;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p4, v_ct, 1, 100, 1000, 'em_analise', v_resp,
            'https://x/storage/v1/object/public/entregas-docs/produtos/teste/vg.pdf', current_date) returning id into v_e1;
  v_log := v_log || '0 ok; ';

  -- 1. responsável: vê os vencimentos de 5 e -10 dias, não o de -120; dias certos
  perform set_config('request.jwt.claims', json_build_object('sub', v_resp, 'role', 'authenticated')::text, true);
  select count(*) into n from get_produtos_vencendo(30) where produto_id in (v_p1, v_p2);
  if n <> 2 then raise exception 'FALHOU 1a: responsável viu % de 2 vencimentos', n; end if;
  select dias_restantes into d from get_produtos_vencendo(30) where produto_id = v_p1;
  if d <> 5 then raise exception 'FALHOU 1b: dias_restantes = % (esperado 5)', d; end if;
  select dias_restantes into d from get_produtos_vencendo(30) where produto_id = v_p2;
  if d <> -10 then raise exception 'FALHOU 1c: dias_restantes = % (esperado -10)', d; end if;
  if exists (select 1 from get_produtos_vencendo(30) where produto_id in (v_p3, v_p4)) then
    raise exception 'FALHOU 1d: mostrou vencido há 120 dias ou prazo fora da janela'; end if;
  v_log := v_log || '1 ok; ';

  -- 2. responsável: vê a entrega em avaliação; a devolvida roda sem erro
  select count(*) into n from get_minhas_tarefas() where entrega_id = v_e1;
  if n <> 1 then raise exception 'FALHOU 2a: responsável não viu a entrega em avaliação'; end if;
  perform count(*) from get_minhas_entregas_devolvidas();
  v_log := v_log || '2 ok; ';

  -- 3. técnico sem vínculo: nada
  perform set_config('request.jwt.claims', json_build_object('sub', v_tec, 'role', 'authenticated')::text, true);
  if exists (select 1 from get_produtos_vencendo(30) where produto_id in (v_p1, v_p2)) then raise exception 'FALHOU 3a: técnico viu vencimento'; end if;
  if exists (select 1 from get_minhas_tarefas() where entrega_id = v_e1) then raise exception 'FALHOU 3b: técnico viu avaliação'; end if;
  v_log := v_log || '3 ok; ';

  -- 4. coordenação sem vínculo: vê os vencimentos, não a avaliação (não avalia)
  perform set_config('request.jwt.claims', json_build_object('sub', v_coord, 'role', 'authenticated')::text, true);
  select count(*) into n from get_produtos_vencendo(30) where produto_id in (v_p1, v_p2);
  if n <> 2 then raise exception 'FALHOU 4a: coordenação viu % de 2 vencimentos', n; end if;
  if exists (select 1 from get_minhas_tarefas() where entrega_id = v_e1) then raise exception 'FALHOU 4b: coordenação viu avaliação'; end if;
  v_log := v_log || '4 ok; ';

  -- 5. sem login: nada
  perform set_config('request.jwt.claims', '', true);
  select count(*) into n from get_produtos_vencendo(30);
  if n <> 0 then raise exception 'FALHOU 5a: sem login viu % vencimentos', n; end if;
  select count(*) into n from get_minhas_tarefas();
  if n <> 0 then raise exception 'FALHOU 5b: sem login viu % avaliações', n; end if;
  v_log := v_log || '5 ok; ';

  raise exception 'TESTES_OK %', v_log;
end $t$;
