-- Testes da contagem por cor ou raça na conferência de gênero (migração 20261205_conferencia_raca).
-- Rodar em produção SEMPRE dentro de transação desfeita: o bloco termina com raise exception 'TESTES_OK…', que desfaz tudo.
do $t$
declare
  v_eri uuid; v_luc uuid; v_lar uuid; v_ct uuid; v_i18 uuid; v_ip uuid;
  v_p1 uuid; v_e1 uuid; v_c1 uuid; v_p2 uuid; v_e2 uuid; v_c2 uuid; r jsonb; k record; v_log text := ''; n int;
  v_raca20 jsonb := '{"branca":3,"preta":5,"parda":10,"amarela":0,"indigena":1,"nao_informado":1}';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select id into v_luc from usuarios where nome_completo = 'Luciana Cristina Rôla de Souza';
  select id into v_lar from usuarios where nome_completo = 'Larisse Cristine Sá Costa Cruz';
  select c.id into v_ct from contratos c where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  select id into v_i18 from matriz_itens where ativo and ordem = 90;    -- Diversidade de participantes (pessoas, ODS 18)
  select id into v_ip from matriz_itens where ativo and ordem = 20;     -- Produtores capacitados (pessoas, sem ODS 18)

  -- 0. o indicador de capacitações inclusivas passou a ser contado em pessoas e os 3 têm o ODS 18
  if (select unidade from matriz_itens where ativo and ordem = 140) <> 'pessoas' then raise exception 'FALHOU 0: unidade do 140'; end if;
  if (select count(*) from matriz_itens where ativo and '18' = any(ods)) <> 3 then raise exception 'FALHOU 0: ODS 18 em 3 indicadores'; end if;
  v_log := v_log || '0 ok; ';

  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 981, 'TESTE raça 1', 1000, 'pendente') returning id into v_p1;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p1, v_ct, 1, 100, 1000, 'em_analise', v_eri, 'https://x/storage/v1/object/public/entregas-docs/produtos/teste/r1.pdf', current_date)
    returning id into v_e1;
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, status, criado_por, justificativa_fora)
    values (v_e1, v_i18, 20, 'pessoas', 'pendente', v_eri, 'Teste: indicador pode estar fora da atividade do contrato.') returning id into v_c1;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao)
    values (v_ct, 982, 'TESTE raça 2', 500, 'pendente') returning id into v_p2;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao,
                                           criado_por, nota_tecnica_url, dt_entrega)
    values (v_p2, v_ct, 1, 100, 500, 'em_analise', v_eri, 'https://x/storage/v1/object/public/entregas-docs/produtos/teste/r2.pdf', current_date)
    returning id into v_e2;
  insert into produto_matriz_contribuicao (produto_id, matriz_item_id, valor, unidade, status, criado_por, justificativa_fora)
    values (v_e2, v_ip, 10, 'pessoas', 'pendente', v_eri, 'Teste: indicador pode estar fora da atividade do contrato.') returning id into v_c2;

  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  update contratos_produtos_entregas set situacao = 'em_conferencia', tipo_decisao = 'aprovacao_total',
         despachado_por = v_eri, despachado_em = now(), despacho_numero = 'DESP-TESTE' where id in (v_e1, v_e2);

  -- a Larisse confere gênero
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);

  -- 1. indicador ligado ao ODS 18: sem cor/raça é recusado
  begin
    perform fn_conf_concluir(v_e1, 'genero', jsonb_build_object('marcador', 2, 'justificativa', 'Oficina com recorte de gênero.',
      'pessoas', jsonb_build_object('mulheres', 12, 'homens', 8)));
    raise exception 'FALHOU 1: aceitou sem cor/raça';
  exception when others then
    if sqlerrm not like '%ODS 18%' then raise exception 'FALHOU 1: %', sqlerrm; end if;
  end;
  v_log := v_log || '1 ok; ';

  -- 2. soma por cor/raça diferente do indicador é recusada
  begin
    perform fn_conf_concluir(v_e1, 'genero', jsonb_build_object('marcador', 2, 'justificativa', 'Oficina com recorte de gênero.',
      'pessoas', jsonb_build_object('mulheres', 12, 'homens', 8), 'raca', jsonb_build_object('parda', 18)));
    raise exception 'FALHOU 2: aceitou soma errada';
  exception when others then
    if sqlerrm not like '%soma por cor ou raça (18) não bate%' then raise exception 'FALHOU 2: %', sqlerrm; end if;
  end;
  v_log := v_log || '2 ok; ';

  -- 3. certo: grava os 6 totais
  r := fn_conf_concluir(v_e1, 'genero', jsonb_build_object('marcador', 2, 'justificativa', 'Oficina com recorte de gênero.',
      'pessoas', jsonb_build_object('mulheres', 12, 'homens', 8), 'raca', v_raca20));
  select * into k from entrega_conferencias where id = (r->>'conferencia_id')::uuid;
  if (k.pessoas_branca, k.pessoas_preta, k.pessoas_parda, k.pessoas_amarela, k.pessoas_indigena, k.pessoas_raca_nao_informado)
     is distinct from (3, 5, 10, 0, 1, 1) then raise exception 'FALHOU 3: totais gravados errados'; end if;
  if (select fn_conf_total_raca(x) from entrega_conferencias x where x.id = k.id) <> 20 then raise exception 'FALHOU 3: total por raça'; end if;
  v_log := v_log || '3 ok; ';

  -- 4. registro imutável também nas colunas novas
  begin
    perform set_config('dima.conferencia', 'rpc', true);
    update entrega_conferencias set pessoas_preta = 6 where id = k.id;
    raise exception 'FALHOU 4: alterou a contagem';
  exception when others then
    if sqlerrm not like 'CONFERENCIA_IMUTAVEL%' then raise exception 'FALHOU 4: %', sqlerrm; end if;
  end;
  perform set_config('dima.conferencia', '', true);
  v_log := v_log || '4 ok; ';

  -- 5. indicador sem ODS 18: cor/raça é opcional, mas se vier tem de somar o mesmo que o sexo
  begin
    perform fn_conf_concluir(v_e2, 'genero', jsonb_build_object('marcador', 1, 'justificativa', 'Capacitação de produtores.',
      'pessoas', jsonb_build_object('mulheres', 4, 'homens', 6), 'raca', jsonb_build_object('parda', 9)));
    raise exception 'FALHOU 5: aceitou raça diferente do sexo';
  exception when others then
    if sqlerrm not like '%diferente da soma por sexo%' then raise exception 'FALHOU 5: %', sqlerrm; end if;
  end;
  r := fn_conf_concluir(v_e2, 'genero', jsonb_build_object('marcador', 1, 'justificativa', 'Capacitação de produtores.',
      'pessoas', jsonb_build_object('mulheres', 4, 'homens', 6)));
  if r->>'conferencia_id' is null then raise exception 'FALHOU 5b: não gravou sem raça'; end if;
  if (select fn_conf_total_raca(x) from entrega_conferencias x where x.id = (r->>'conferencia_id')::uuid) is not null then
    raise exception 'FALHOU 5b: total por raça deveria ser vazio'; end if;
  v_log := v_log || '5 ok; ';

  -- 6. a Matriz muda o número de pessoas (20 → 25): a conferência de gênero da entrega 1 volta a ficar pendente
  perform set_config('request.jwt.claims', json_build_object('sub', v_luc, 'role', 'authenticated')::text, true);
  perform fn_conf_concluir(v_e1, 'matriz', jsonb_build_object('itens', jsonb_build_array(
    jsonb_build_object('contrib_id', v_c1, 'valor', 25, 'status', 'confirmado'))));
  if exists (select 1 from entrega_conferencias where id = k.id and ativo) then raise exception 'FALHOU 6: gênero não reabriu'; end if;
  if (select motivo_inativa from entrega_conferencias where id = k.id) not like '%cor ou raça%' then raise exception 'FALHOU 6: motivo'; end if;
  if (select situacao from contratos_produtos_entregas where id = v_e1) <> 'em_conferencia' then raise exception 'FALHOU 6: aprovou sem gênero'; end if;
  v_log := v_log || '6 ok; ';

  -- 7. o detalhe mostra o número que a raça precisa somar e a conferência antiga com a raça
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  r := fn_conf_detalhe(v_e1);
  if r->'valores_pessoas_raca' <> '[25]'::jsonb then raise exception 'FALHOU 7: valores_pessoas_raca %', r->'valores_pessoas_raca'; end if;
  if not exists (select 1 from jsonb_array_elements(r->'conferencias') c where c->'raca'->>'parda' = '10') then
    raise exception 'FALHOU 7: raça no histórico'; end if;
  v_log := v_log || '7 ok; ';

  -- 8. refazer com 25 conclui as duas e aprova
  r := fn_conf_concluir(v_e1, 'genero', jsonb_build_object('marcador', 2, 'justificativa', 'Oficina com recorte de gênero.',
      'pessoas', jsonb_build_object('mulheres', 15, 'homens', 10),
      'raca', jsonb_build_object('branca', 4, 'preta', 6, 'parda', 13, 'indigena', 1, 'nao_informado', 1)));
  if not (r->>'aprovada')::boolean then raise exception 'FALHOU 8: não aprovou'; end if;
  v_log := v_log || '8 ok; ';

  -- 9. auditor e relatório rodam
  perform set_config('request.jwt.claims', '', true);
  select count(*) into n from fn_auditoria_conferencia();
  perform set_config('request.jwt.claims', json_build_object('sub', v_lar, 'role', 'authenticated')::text, true);
  r := fn_rel_conferencias(null, null);
  if not exists (select 1 from jsonb_array_elements(r) x where x->>'entrega_id' = v_e1::text and x->'genero'->'raca'->>'parda' = '13') then
    raise exception 'FALHOU 9: relatório sem a raça'; end if;
  v_log := v_log || '9 ok (' || n || ' achados no auditor); ';

  raise exception 'TESTES_OK: %', v_log;
end $t$;
