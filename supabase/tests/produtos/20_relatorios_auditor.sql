-- Testes de fn_auditoria_conferencia e fn_rel_conferencias (migração 20261130_produto_conferencia_c_relatorios_auditor).
-- Rodar em transação desfeita: termina com raise exception 'TESTES_OK…'.
do $t$
declare v_eri uuid; v_lar uuid; v_ct uuid; v_pess uuid; v_p uuid; v_e1 uuid; v_e2 uuid; v_e3 uuid; r jsonb; v_t text; v_log text := '';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select id into v_lar from usuarios where nome_completo = 'Larisse Cristine Sá Costa Cruz';
  select c.id into v_ct from contratos c where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  select id into v_pess from matriz_itens where ativo and unidade = 'pessoas' order by ordem limit 1;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao) values (v_ct, 993, 'TESTE auditor', 1000, 'pendente') returning id into v_p;
  -- parada há 20 dias
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, nota_tecnica_url, dt_entrega, despachado_por, conferencia_iniciada_em)
    values (v_p, v_ct, 1, 50, 500, 'em_conferencia', v_eri, 'x/nt.pdf', current_date, v_eri, now() - interval '20 days') returning id into v_e1;
  -- aprovada por fora (sem conferência)
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, nota_tecnica_url, dt_entrega, despachado_por, conferencia_iniciada_em)
    values (v_p, v_ct, 2, 10, 100, 'aprovada', v_eri, 'x/nt2.pdf', current_date, v_eri, now() - interval '2 days') returning id into v_e2;
  -- aprovada com gênero 20 e Matriz 38 (soma não bate)
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, nota_tecnica_url, dt_entrega, despachado_por)
    values (v_p, v_ct, 3, 10, 100, 'aprovada', v_eri, 'x/nt3.pdf', current_date, v_eri) returning id into v_e3;
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, status, criado_por) values (v_e3, v_pess, 38, 'pessoas', 'confirmado', v_eri);
  perform set_config('dima.conferencia', 'rpc', true);
  insert into entrega_conferencias (entrega_id, parte, decisao, conferido_por, marcador_genero, pessoas_mulheres, pessoas_homens, pessoas_outro, pessoas_nao_informado, justificativa)
    values (v_e3, 'genero', 'concluida', v_lar, 2, 12, 8, 0, 0, 'teste de soma');
  select string_agg(titulo || ' [' || severidade || ']', ' | ') into v_t from fn_auditoria_conferencia() where referencia_id in (v_e1, v_e2, v_e3);
  if v_t not like '%aprovado sem a conferência%[critico]%' then raise exception 'FALHOU critico: %', v_t; end if;
  if v_t not like '%parado na conferência%[alto]%' then raise exception 'FALHOU parado: %', v_t; end if;
  if v_t not like '%soma por sexo diferente%[medio]%' then raise exception 'FALHOU soma: %', v_t; end if;
  v_log := 'auditor ok; ';
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  r := fn_rel_conferencias(null, null);
  if not exists (select 1 from jsonb_array_elements(r) x where x->>'entrega_id' = v_e3::text and (x->'genero'->>'mulheres')::int = 12
                 and jsonb_array_length(x->'indicadores') = 1) then raise exception 'FALHOU relatorio'; end if;
  v_log := v_log || 'relatorio ok (' || jsonb_array_length(r) || ' linhas)';
  raise exception 'TESTES_OK: %', v_log;
end $t$;
