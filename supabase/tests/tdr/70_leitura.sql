-- TDR Fase 5 — leitura do documento anexado (migração 20261214_tdr_07_leitura_documento).
-- Roda em produção dentro de uma transação que termina em erro de propósito ("RESULTADO …"): nada fica gravado.
-- Usa o primeiro TDR do modelo oficial com documento .docx/.pdf anexado e um super_admin ativo.
do $$
declare v_adm uuid; v_out uuid; v_tdr uuid; r jsonb; v_lei uuid; v_ctx jsonb; v_cod_txt text; v_cod_tab text; v_rev integer;
        v_log text := ''; v_ok integer := 0;
begin
  select id into v_adm from public.usuarios where perfil = 'super_admin' and ativo order by criado_em limit 1;
  select id into v_out from public.usuarios where perfil = 'visualizador' and ativo limit 1;
  select t.id into v_tdr from public.tdrs t
   where coalesce(t.doc_modelo, 'provisorio') = 'pf_ci_produto' and public.fn_tdr_doc_caminho_arquivo(t.arquivo_url) ~* '\.(docx|pdf)$'
     and exists (select 1 from storage.objects o where o.bucket_id = 'tdrs-arquivos' and o.name = public.fn_tdr_doc_caminho_arquivo(t.arquivo_url))
     and t.status::text in ('rascunho','pendente_correcao','ajustes')
   order by t.numero limit 1;
  if v_tdr is null then raise exception 'RESULTADO: sem TDR para testar'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);

  -- 1. pedir a leitura
  r := public.fn_tdr_doc_leitura_criar(v_tdr);
  v_lei := (r->>'id')::uuid; v_rev := (r->>'revisao')::int;
  v_log := v_log || '1 criar ok; '; v_ok := v_ok + 1;

  -- 2. segunda leitura em andamento é recusada
  begin perform public.fn_tdr_doc_leitura_criar(v_tdr); v_log := v_log || '2 FALHOU (aceitou 2 leituras); ';
  exception when others then v_log := v_log || '2 ok; '; v_ok := v_ok + 1; end;

  -- 3. contexto para a Edge Function
  v_ctx := public.fn_tdr_doc_leitura_contexto(v_lei);
  if jsonb_array_length(v_ctx->'secoes') >= 10 and v_ctx->'tdr'->>'id' = v_tdr::text then v_log := v_log || '3 ok (' || jsonb_array_length(v_ctx->'secoes') || ' seções, ' || jsonb_array_length(v_ctx->'pendencias') || ' pendências); '; v_ok := v_ok + 1;
  else v_log := v_log || '3 FALHOU; '; end if;

  -- 4. aplicar antes de pronta é recusado
  begin perform public.fn_tdr_doc_aplicar_leitura(v_lei, '{"pf1.local":"x"}', null, 'teste de aplicação', v_rev); v_log := v_log || '4 FALHOU; ';
  exception when others then v_log := v_log || '4 ok; '; v_ok := v_ok + 1; end;

  -- simula a Edge Function
  v_cod_txt := 'pf1.local'; v_cod_tab := 'pf1.produtos';
  update public.tdr_doc_leituras set situacao = 'pronta', arquivo_sha256 = repeat('a', 64),
         resultado = jsonb_build_object('secoes', jsonb_build_array(
            jsonb_build_object('codigo', v_cod_txt, 'tipo', 'texto', 'texto', 'Rio Branco/AC, com deslocamentos às APAs (teste).'),
            jsonb_build_object('codigo', v_cod_tab, 'tipo', 'tabela_produtos', 'dados', '{"linhas":[]}'::jsonb)))
   where id = v_lei;

  -- 5. outra pessoa não vê a leitura
  if v_out is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_out, 'role', 'authenticated')::text, true);
    begin perform public.fn_tdr_doc_leitura(v_lei); v_log := v_log || '5 FALHOU; ';
    exception when others then v_log := v_log || '5 ok; '; v_ok := v_ok + 1; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  else v_log := v_log || '5 pulado; '; v_ok := v_ok + 1; end if;

  -- 6. seção que não veio da leitura é recusada
  begin perform public.fn_tdr_doc_aplicar_leitura(v_lei, '{"pf1.contexto":"x x x"}', null, 'teste de aplicação', v_rev); v_log := v_log || '6 FALHOU; ';
  exception when others then v_log := v_log || '6 ok; '; v_ok := v_ok + 1; end;

  -- 7. base desatualizada é recusada
  begin perform public.fn_tdr_doc_aplicar_leitura(v_lei, jsonb_build_object(v_cod_txt, 'y'), null, 'teste de aplicação', v_rev - 1); v_log := v_log || '7 FALHOU; ';
  exception when others then v_log := v_log || '7 ok; '; v_ok := v_ok + 1; end;

  -- 8. aplicar texto + tabela
  r := public.fn_tdr_doc_aplicar_leitura(v_lei, jsonb_build_object(v_cod_txt, 'Rio Branco/AC, com deslocamentos às APAs (teste).'),
         jsonb_build_object(v_cod_tab, '{"linhas":[{"titulo":"Plano de trabalho","atividades":["Reunião inicial"],"prazo_dias":"30","valor_brl":"1000,50"}]}'::jsonb),
         'Completado a partir do documento anexado (teste).', v_rev);
  if (r->>'ok')::boolean and jsonb_array_length(r->'propostas') = 2 then v_log := v_log || '8 ok (' || r::text || '); '; v_ok := v_ok + 1;
  else v_log := v_log || '8 FALHOU ' || r::text || '; '; end if;

  -- 9. registro: arquivo arquivo_tdr, leitura aplicada, valor normalizado
  if exists (select 1 from public.tdr_doc_arquivos a join public.tdr_doc_leituras l on l.arquivo_id = a.id where l.id = v_lei and a.tipo = 'arquivo_tdr' and l.situacao = 'aplicada')
     and exists (select 1 from public.tdr_doc_propostas p where p.tdr_id = v_tdr and p.secao = v_cod_tab and (p.dados_depois->'linhas'->0->>'valor_brl')::numeric = 1000.5)
  then v_log := v_log || '9 ok; '; v_ok := v_ok + 1; else v_log := v_log || '9 FALHOU; '; end if;

  -- 10. aplicar de novo é recusado
  begin perform public.fn_tdr_doc_aplicar_leitura(v_lei, jsonb_build_object(v_cod_txt, 'z'), null, 'teste de aplicação', null); v_log := v_log || '10 FALHOU; ';
  exception when others then v_log := v_log || '10 ok; '; v_ok := v_ok + 1; end;

  raise exception 'RESULTADO % de 10: %', v_ok, v_log;
end $$;
