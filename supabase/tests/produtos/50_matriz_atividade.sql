-- Testes da contribuição à Matriz pela atividade do contrato (migração 20261206_matriz_entrega_atividade).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception 'TESTES_OK…', que desfaz tudo.
do $t$
declare
  v_eri uuid; v_luc uuid; v_ct uuid; v_at uuid; v_in uuid; v_out uuid; v_out2 uuid;
  v_p1 uuid; v_e1 uuid; v_cin uuid; v_cout uuid; r jsonb; k record; v_log text := ''; n int; v_par uuid;
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select id into v_luc from usuarios where nome_completo = 'Luciana Cristina Rôla de Souza';
  -- contrato vigente cuja atividade tem indicador ligado
  select c.id, c.atividade_id into v_ct, v_at from contratos c
   where c.status = 'vigente' and exists (select 1 from atividade_matriz am where am.atividade_id = c.atividade_id)
   order by c.criado_em desc limit 1;
  select am.matriz_item_id into v_in from atividade_matriz am join matriz_itens i on i.id = am.matriz_item_id and i.ativo
   where am.atividade_id = v_at order by i.ordem limit 1;
  select i.id into v_out from matriz_itens i where i.ativo
     and not exists (select 1 from atividade_matriz am where am.atividade_id = v_at and am.matriz_item_id = i.id) order by i.ordem limit 1;
  select i.id into v_out2 from matriz_itens i where i.ativo and i.id <> v_out
     and not exists (select 1 from atividade_matriz am where am.atividade_id = v_at and am.matriz_item_id = i.id) order by i.ordem desc limit 1;
  if v_ct is null or v_in is null or v_out is null or v_out2 is null then raise exception 'FALHOU 0: sem dados para o teste'; end if;

  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 983, 'TESTE Matriz por atividade', 1000, 'pendente') returning id into v_p1;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p1, v_ct, 1, 100, 1000, 'em_analise', v_eri, 'https://x/storage/v1/object/public/entregas-docs/produtos/teste/m1.pdf', current_date)
    returning id into v_e1;
  v_log := v_log || '0 ok; ';

  -- 1. indicador da atividade: entra sem justificativa, marca falsa
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, status, criado_por, justificativa_fora)
    values (v_e1, v_in, 10, 'x', 'pendente', v_eri, 'qualquer texto que deve sumir') returning id into v_cin;
  select * into k from produto_matriz_contribuicao where id = v_cin;
  if k.fora_atividade or k.justificativa_fora is not null then raise exception 'FALHOU 1: marcou fora ou guardou justificativa'; end if;
  v_log := v_log || '1 ok; ';

  -- 2. fora da atividade sem justificativa: recusado
  begin
    insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, status, criado_por) values (v_e1, v_out, 5, 'pendente', v_eri);
    raise exception 'FALHOU 2: aceitou fora sem justificativa';
  exception when others then
    if sqlerrm not like 'MATRIZ_FORA_ATIVIDADE%' then raise exception 'FALHOU 2: %', sqlerrm; end if;
  end;
  v_log := v_log || '2 ok; ';

  -- 3. justificativa curta: recusado
  begin
    insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, status, criado_por, justificativa_fora)
      values (v_e1, v_out, 5, 'pendente', v_eri, 'curta demais');
    raise exception 'FALHOU 3: aceitou justificativa curta';
  exception when others then
    if sqlerrm not like 'MATRIZ_FORA_ATIVIDADE%' then raise exception 'FALHOU 3: %', sqlerrm; end if;
  end;
  v_log := v_log || '3 ok; ';

  -- 4. com justificativa: entra marcado
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, status, criado_por, justificativa_fora)
    values (v_e1, v_out, 5, 'pendente', v_eri, '  O relatório traz o mapeamento das nascentes da APA.  ') returning id into v_cout;
  select * into k from produto_matriz_contribuicao where id = v_cout;
  if not k.fora_atividade or k.justificativa_fora <> 'O relatório traz o mapeamento das nascentes da APA.' then raise exception 'FALHOU 4: marca ou texto'; end if;
  v_log := v_log || '4 ok; ';

  -- 5. trocar o indicador para fora da atividade sem justificativa: recusado
  begin
    update produto_matriz_contribuicao set matriz_item_id = v_out2 where id = v_cin;
    raise exception 'FALHOU 5: trocou para fora sem justificativa';
  exception when others then
    if sqlerrm not like 'MATRIZ_FORA_ATIVIDADE%' then raise exception 'FALHOU 5: %', sqlerrm; end if;
  end;
  v_log := v_log || '5 ok; ';

  -- 6. lista para o contrato: sem login é recusada; logado, atividade certa, os da atividade primeiro, falta calculada
  begin
    perform fn_matriz_indicadores_contrato(v_ct);
    raise exception 'FALHOU 6: sem login devolveu a lista';
  exception when others then
    if sqlerrm not like 'MATRIZ: sem acesso%' then raise exception 'FALHOU 6: %', sqlerrm; end if;
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  r := fn_matriz_indicadores_contrato(v_ct);
  if (r->'atividade'->>'id')::uuid is distinct from v_at then raise exception 'FALHOU 6: atividade'; end if;
  if jsonb_array_length(r->'indicadores') <> (select count(*) from matriz_itens where ativo) then raise exception 'FALHOU 6: total de indicadores'; end if;
  if not (r->'indicadores'->0->>'da_atividade')::boolean then raise exception 'FALHOU 6: os da atividade não vêm primeiro'; end if;
  select count(*) into n from jsonb_array_elements(r->'indicadores') x where (x->>'da_atividade')::boolean;
  if n <> (select count(*) from atividade_matriz am join matriz_itens i on i.id = am.matriz_item_id and i.ativo where am.atividade_id = v_at) then
    raise exception 'FALHOU 6: contagem da atividade (%)', n; end if;
  if exists (select 1 from jsonb_array_elements(r->'indicadores') x
              where x->>'meta' is not null and (x->>'falta')::numeric <> greatest((x->>'meta')::numeric - (x->>'confirmado')::numeric - (x->>'pendente')::numeric, 0)) then
    raise exception 'FALHOU 6: falta calculada errada'; end if;
  if has_function_privilege('anon', 'public.fn_matriz_indicadores_contrato(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.fn_trg_pmc_atividade()', 'execute')
     or has_function_privilege('anon', 'public.fn_parecer_matriz(uuid)', 'execute') then raise exception 'FALHOU 6: permissão aberta'; end if;
  v_log := v_log || '6 ok; ';

  -- 7. auditor aponta o vínculo fora da atividade (baixo, com a justificativa)
  select count(*) into n from fn_auditoria_conferencia() a
   where a.titulo = 'Conferência: indicador da Matriz fora da atividade do contrato' and a.referencia_id = v_e1 and a.severidade = 'baixo'
     and a.descricao like '%nascentes da APA%';
  if n <> 1 then raise exception 'FALHOU 7: auditor (%)', n; end if;
  v_log := v_log || '7 ok; ';

  -- 8. conferência da coordenação: incluir indicador fora da atividade exige a justificativa e a grava
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  update contratos_produtos_entregas set situacao = 'em_conferencia', tipo_decisao = 'aprovacao_total',
         despachado_por = v_eri, despachado_em = now(), despacho_numero = 'DESP-TESTE' where id = v_e1;
  perform set_config('request.jwt.claims', json_build_object('sub', v_luc, 'role', 'authenticated')::text, true);
  begin
    perform fn_conf_concluir(v_e1, 'matriz', jsonb_build_object('itens', jsonb_build_array(
      jsonb_build_object('contrib_id', v_cin, 'status', 'confirmado', 'valor', 10),
      jsonb_build_object('contrib_id', v_cout, 'status', 'confirmado', 'valor', 5),
      jsonb_build_object('matriz_item_id', v_out2, 'status', 'confirmado', 'valor', 3))));
    raise exception 'FALHOU 8: incluiu fora sem justificativa';
  exception when others then
    if sqlerrm not like 'MATRIZ_FORA_ATIVIDADE%' then raise exception 'FALHOU 8: %', sqlerrm; end if;
  end;
  r := fn_conf_concluir(v_e1, 'matriz', jsonb_build_object('itens', jsonb_build_array(
      jsonb_build_object('contrib_id', v_cin, 'status', 'confirmado', 'valor', 10),
      jsonb_build_object('contrib_id', v_cout, 'status', 'rejeitado', 'valor', 5),
      jsonb_build_object('matriz_item_id', v_out2, 'status', 'confirmado', 'valor', 3,
                         'justificativa_fora', 'A oficina também tratou do tema deste indicador.'))));
  if not exists (select 1 from produto_matriz_contribuicao where produto_id = v_e1 and matriz_item_id = v_out2 and status = 'confirmado'
                   and fora_atividade and justificativa_fora = 'A oficina também tratou do tema deste indicador.') then
    raise exception 'FALHOU 8: incluído sem marca ou justificativa'; end if;
  if not exists (select 1 from entrega_conferencias c, jsonb_array_elements(c.itens) x where c.id = (r->>'conferencia_id')::uuid
                   and x->>'justificativa_fora' = 'A oficina também tratou do tema deste indicador.') then
    raise exception 'FALHOU 8: justificativa fora do registro da conferência'; end if;
  v_log := v_log || '8 ok; ';

  -- 9. leitura da entrega: o bloco da Matriz é gravado e lido por quem avalia e por quem confere
  perform set_config('request.jwt.claims', '', true);
  v_par := fn_parecer_registrar(v_e1, null, jsonb_build_object('situacao', 'concluido', 'itens', '[]'::jsonb,
    'matriz', jsonb_build_object('contribuicoes', jsonb_build_array(jsonb_build_object('contrib_id', v_cin, 'veredito', 'outro_valor',
       'valor_declarado', 10, 'valor_comprovado', 8)), 'sugeridos', '[]'::jsonb)), false, v_eri);
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  r := fn_parecer_entrega(v_e1);
  if (r->'parecer'->'matriz'->'contribuicoes'->0->>'valor_comprovado')::numeric <> 8 or not (r->>'tem_matriz')::boolean then
    raise exception 'FALHOU 9: parecer sem a Matriz'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_luc, 'role', 'authenticated')::text, true);
  r := fn_parecer_matriz(v_e1);
  if r is null or r->'matriz'->'contribuicoes'->0->>'veredito' <> 'outro_valor' then raise exception 'FALHOU 9: conferente não lê a Matriz da leitura'; end if;
  v_log := v_log || '9 ok';

  raise exception 'TESTES_OK: %', v_log;
end $t$;
