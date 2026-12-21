-- Testes da leitura automática e da reentrega (migração 20261226_aderencia_reentrega).
-- Rodar em transação desfeita: termina com raise exception 'TESTES_OK…'.
-- now() é o mesmo durante a transação: as datas "antigas" são gravadas à mão.
do $t$
declare
  v_eri uuid; v_ct uuid; v_p1 uuid; v_p2 uuid; v_e1 uuid; v_e2 uuid; v_e3 uuid; v_e4 uuid; v_f uuid; v_par uuid; v_par2 uuid;
  v_ch text; v_ch2 text; v_item uuid; v_n int; r jsonb; v_t text; v_log text := '';
  ficha jsonb := '{"titulo":"Relatório do ciclo","itens":[{"texto":"Apresenta as notas técnicas","tipo":"conteudo"},{"texto":"Traz as memórias de reunião","tipo":"conteudo"}],"formatos":["pdf"]}';
  v_antigo timestamptz := now() - interval '10 minutes';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select c.id into v_ct from contratos c where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao) values (v_ct, 993, 'TESTE reentrega A', 1000, 'pendente') returning id into v_p1;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao) values (v_ct, 994, 'TESTE reentrega sem ficha', 1000, 'pendente') returning id into v_p2;
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  v_f := fn_ficha_salvar(v_p1, ficha, true, null, null);

  -- entrega 1 devolvida, com despacho
  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega,
      tipo_decisao, despacho_numero, despacho_texto, despachado_em, criado_em)
    values (v_p1, v_ct, 1, 100, 1000, 'devolvida', v_eri, current_date, 'devolucao', 'DESP-TESTE',
      'Devolvo para ajustes. 1) Apresentar as notas técnicas. 2) Trazer as memórias de reunião.', now() - interval '1 day', now() - interval '2 days')
    returning id into v_e1;

  -- entrega 2 (reentrega) em avaliação, arquivo gravado há 10 min
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega, criado_em)
    values (v_p1, v_ct, 2, 100, 1000, 'pendente', v_eri, current_date, v_antigo) returning id into v_e2;
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por, inserido_em)
    values (v_e2, 'Relatório Técnico', 'teste://r/rel2.pdf', 'rel2.pdf', v_eri, v_antigo);
  perform fn_triagem_registrar(v_e2, '[]', 'As notas estão no processo SEI.', '[]', v_f);
  update contratos_produtos_entregas set situacao = 'em_analise' where id = v_e2;

  -- 1. chave dos arquivos
  v_ch := fn_entrega_arquivos_chave(v_e2);
  if v_ch is distinct from md5('teste://r/rel2.pdf') then raise exception 'FALHOU chave: %', v_ch; end if;
  if fn_entrega_arquivos_chave(gen_random_uuid()) is not null then raise exception 'FALHOU chave sem arquivo'; end if;
  v_log := v_log || 'chave ok; ';

  -- 2. rotina põe na fila (uma vez só), com a chave; entrega com arquivo recém-gravado espera; produto sem ficha não entra
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega, criado_em)
    values (v_p1, v_ct, 3, 100, 1000, 'pendente', v_eri, current_date, v_antigo) returning id into v_e3;
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por) values (v_e3, 'Relatório Técnico', 'teste://r/rel3.pdf', 'rel3.pdf', v_eri);
  perform fn_triagem_registrar(v_e3, '[]', null, '[]', v_f);
  update contratos_produtos_entregas set situacao = 'em_analise' where id = v_e3;
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega, criado_em)
    values (v_p2, v_ct, 1, 100, 1000, 'pendente', v_eri, current_date, v_antigo) returning id into v_e4;
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por, inserido_em) values (v_e4, 'Relatório Técnico', 'teste://r/rel4.pdf', 'rel4.pdf', v_eri, v_antigo);
  perform fn_triagem_registrar(v_e4, '[]', null, '[]', null);
  update contratos_produtos_entregas set situacao = 'em_analise' where id = v_e4;
  perform set_config('request.jwt.claims', '', true);
  v_n := fn_aderencia_rotina();
  if v_n < 1 or v_n > 3 then raise exception 'FALHOU rotina devolveu %', v_n; end if;
  perform fn_aderencia_rotina();
  select count(*), max(id::text)::uuid into v_n, v_item from aderencia_calibracao_fila where alvo_id = v_e2 and tipo = 'parecer' and not calibracao;
  if v_n <> 1 then raise exception 'FALHOU fila e2: % itens', v_n; end if;
  if (select opcoes->>'chave' from aderencia_calibracao_fila where id = v_item) is distinct from v_ch
     or (select (opcoes->>'auto')::boolean from aderencia_calibracao_fila where id = v_item) is not true
     or (select solicitado_por from aderencia_calibracao_fila where id = v_item) is not null then raise exception 'FALHOU item automático'; end if;
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e3) then raise exception 'FALHOU: leu arquivo recém-gravado'; end if;
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e4) then raise exception 'FALHOU: entrou sem ficha'; end if;
  v_log := v_log || 'rotina ok; ';

  -- 3. tela: leitura na fila aparece; quem pode pedir leitura acompanha a automática
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  r := fn_parecer_entrega(v_e2);
  if r->'leitura_fila'->>'id' is distinct from v_item::text or (r->'leitura_fila'->>'auto')::boolean is not true then raise exception 'FALHOU leitura_fila: %', r->'leitura_fila'; end if;
  if fn_aderencia_tarefa(v_item)->>'situacao' <> 'pendente' then raise exception 'FALHOU acompanhar automática'; end if;
  perform set_config('request.jwt.claims', '', true);
  if fn_aderencia_tarefa(v_item) is not null then raise exception 'FALHOU: sem login acompanhou'; end if;
  v_log := v_log || 'tela fila ok; ';

  -- 4. fila não pega pedido de entrega que já está sendo lida
  insert into aderencia_calibracao_fila (tipo, alvo_id, calibracao, situacao, iniciado_em) values ('parecer', v_e2, false, 'processando', now());
  select f.alvo_id into v_t from fn_aderencia_fila_pegar() f;
  if v_t = v_e2::text then raise exception 'FALHOU: pegou entrega já em leitura'; end if;
  update aderencia_calibracao_fila set situacao = 'feito', processado_em = now() where alvo_id = v_e2 and situacao = 'processando';
  -- travado há mais de 5 min vira erro na rotina
  insert into aderencia_calibracao_fila (tipo, alvo_id, calibracao, situacao, iniciado_em) values ('parecer', v_e4, false, 'processando', now() - interval '6 minutes');
  perform fn_aderencia_rotina();
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e4 and situacao = 'processando') then raise exception 'FALHOU travado'; end if;
  v_log := v_log || 'sem duplicar ok; ';

  -- 5. leitura gravada com a chave e a devolução ⇒ em dia; rotina não pede outra
  update aderencia_calibracao_fila set situacao = 'feito', processado_em = now() where id = v_item;
  v_par := fn_parecer_registrar(v_e2, v_f, jsonb_build_object('situacao', 'concluido', 'arquivos_chave', v_ch,
    'lidos', jsonb_build_array(jsonb_build_object('nome', 'rel2.pdf', 'sha256', repeat('ab', 32))),
    'devolucao', jsonb_build_object('entrega_anterior', 1, 'despacho_numero', 'DESP-TESTE', 'pontos', jsonb_build_array(
       jsonb_build_object('ponto', 'Apresentar as notas técnicas', 'situacao', 'parcial'),
       jsonb_build_object('ponto', 'Trazer as memórias de reunião', 'situacao', 'nao_corrigido')), 'justificativa', '[]'::jsonb, 'mudancas', '{"comparado":false}'::jsonb),
    'paginas_assinatura', jsonb_build_array(jsonb_build_object('arquivo', 'rel2.pdf', 'paginas', jsonb_build_array(to_jsonb(array(select g from generate_series(1, 32) g))))),
    'itens', '[]'::jsonb), false, null);
  if not fn_parecer_em_dia(v_par) then raise exception 'FALHOU em dia'; end if;
  perform fn_aderencia_rotina();
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e2 and situacao = 'pendente') then raise exception 'FALHOU: pediu leitura em dia'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  r := fn_parecer_entrega(v_e2);
  if (r->'parecer'->>'em_dia')::boolean is not true or jsonb_array_length(r->'parecer'->'devolucao'->'pontos') <> 2 or r->'leitura_fila' <> 'null'::jsonb
    then raise exception 'FALHOU parecer na tela: %', r->'parecer'; end if;
  perform set_config('request.jwt.claims', '', true);
  v_log := v_log || 'em dia ok; ';

  -- 6. arquivo novo ⇒ leitura desatualizada ⇒ rotina pede outra com a chave nova
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por, inserido_em) values (v_e2, 'Anexo', 'teste://r/anexo.pdf', 'anexo.pdf', v_eri, now() - interval '5 minutes');
  v_ch2 := fn_entrega_arquivos_chave(v_e2);
  if v_ch2 = v_ch or fn_parecer_em_dia(v_par) then raise exception 'FALHOU desatualizada'; end if;
  perform fn_aderencia_rotina();
  if not exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e2 and situacao = 'pendente' and opcoes->>'chave' = v_ch2) then raise exception 'FALHOU: não pediu leitura nova'; end if;
  v_log := v_log || 'desatualizada ok; ';

  -- 7. no máximo 3 tentativas automáticas para os mesmos arquivos; erro recente espera 10 min
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now() - interval '20 minutes' where alvo_id = v_e2 and situacao = 'pendente';
  insert into aderencia_calibracao_fila (tipo, alvo_id, calibracao, situacao, processado_em, opcoes)
    values ('parecer', v_e2, false, 'erro', now(), jsonb_build_object('auto', true, 'chave', v_ch2));
  perform fn_aderencia_rotina();
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e2 and situacao = 'pendente') then raise exception 'FALHOU: não esperou depois do erro'; end if;
  update aderencia_calibracao_fila set processado_em = now() - interval '20 minutes' where alvo_id = v_e2 and situacao = 'erro';
  perform fn_aderencia_rotina();
  if not exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e2 and situacao = 'pendente') then raise exception 'FALHOU: não tentou a 3a vez'; end if;
  update aderencia_calibracao_fila set situacao = 'erro', processado_em = now() - interval '20 minutes' where alvo_id = v_e2 and situacao = 'pendente';
  perform fn_aderencia_rotina();
  if exists (select 1 from aderencia_calibracao_fila where alvo_id = v_e2 and situacao = 'pendente') then raise exception 'FALHOU: passou de 3 tentativas'; end if;
  v_log := v_log || 'tentativas ok; ';

  -- 8. leitura antiga, sem chave: em dia pelos nomes dos arquivos
  v_par2 := fn_parecer_registrar(v_e2, v_f, jsonb_build_object('situacao', 'concluido',
    'lidos', jsonb_build_array(jsonb_build_object('nome', 'rel2.pdf')), 'nao_lidos', jsonb_build_array(jsonb_build_object('nome', 'anexo.pdf', 'motivo', 'x'))), false, null);
  if not fn_parecer_em_dia(v_par2) then raise exception 'FALHOU antiga em dia'; end if;
  v_par2 := fn_parecer_registrar(v_e2, v_f, jsonb_build_object('situacao', 'concluido', 'lidos', jsonb_build_array(jsonb_build_object('nome', 'rel2.pdf'))), false, null);
  if fn_parecer_em_dia(v_par2) then raise exception 'FALHOU antiga desatualizada'; end if;
  v_log := v_log || 'leitura antiga ok; ';

  -- 9. auditor: em avaliação há mais de 1 hora sem leitura em dia; arquivo recém-gravado não entra
  update contratos_produtos_entregas set criado_em = now() - interval '3 hours' where id = v_e2;
  update entrega_documentos set inserido_em = now() - interval '2 hours' where entrega_id = v_e2;
  select string_agg(titulo || ' [' || severidade || '] ' || descricao, ' | ') into v_t from fn_auditoria_aderencia() where referencia_id in (v_e2, v_e3);
  if v_t is null or v_t not like '%sem parecer [medio]%mudaram%' then raise exception 'FALHOU auditor: %', v_t; end if;
  if exists (select 1 from fn_auditoria_aderencia() where referencia_id = v_e3 and titulo like '%sem parecer%') then raise exception 'FALHOU auditor: entrega recente'; end if;
  v_log := v_log || 'auditor ok';
  raise exception 'TESTES_OK: %', v_log;
end $t$;
