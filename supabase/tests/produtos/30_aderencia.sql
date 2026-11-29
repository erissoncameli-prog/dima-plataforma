-- Testes da leitura da entrega contra o contrato e o TDR (migração 20261201_produto_aderencia + _d_triagem).
-- Rodar em transação desfeita: termina com raise exception 'TESTES_OK…'.
do $t$
declare
  v_eri uuid; v_ct uuid; v_ct2 uuid; v_p1 uuid; v_p2 uuid; v_e1 uuid; v_e2 uuid; v_e3 uuid; v_f1 uuid; v_f2 uuid; v_par uuid;
  v_perm jsonb; r jsonb; v_t text; v_log text := ''; v_sha text := repeat('ab', 32); v_mh int[] := array(select g from generate_series(1, 128) g);
  ficha jsonb := '{"titulo":"Relatório da oficina","itens":[{"texto":"Apresenta o roteiro de visitação","tipo":"conteudo"},{"texto":"Inclui o mapa da área","tipo":"anexo","obrigatorio":false},{"texto":"x"}],"formatos":["pdf","exe"],"anexos":[{"tipo":"planilha","descricao":"pontos"}],"palavras_chave":["turismo","ab"]}';
begin
  select id into v_eri from usuarios where nome_completo = 'Erisson Cameli Santiago';
  select c.id into v_ct from contratos c where c.status = 'vigente' and c.atividade_id is not null order by c.criado_em desc limit 1;
  select c.id into v_ct2 from contratos c where c.status = 'vigente' and c.atividade_id is not null and c.id <> v_ct order by c.criado_em desc limit 1;
  perform set_config('dima.nota_tecnica', 'dispensar', true);
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao) values (v_ct, 991, 'TESTE aderência A', 1000, 'pendente') returning id into v_p1;
  insert into contratos_produtos (contrato_id, numero_produto, descricao, valor_brl, situacao) values (v_ct2, 992, 'TESTE aderência B', 1000, 'pendente') returning id into v_p2;

  -- 1. sem login: nada
  perform set_config('request.jwt.claims', '', true);
  begin perform fn_ficha_salvar(v_p1, ficha, true, null, null); raise exception 'FALHOU: salvou sem login';
  exception when others then if sqlerrm not like 'FICHA_SEM_PERMISSAO%' then raise; end if; end;
  v_log := v_log || 'sem login ok; ';

  -- 2. super_admin: permissões, normalização e confirmação
  perform set_config('request.jwt.claims', json_build_object('sub', v_eri, 'role', 'authenticated')::text, true);
  v_perm := fn_aderencia_permissoes(v_ct);
  if not (v_perm->>'editar_ficha')::boolean or not (v_perm->>'ver_parecer')::boolean or (v_perm->>'fornecedor')::boolean then raise exception 'FALHOU permissoes: %', v_perm; end if;
  begin perform fn_ficha_salvar(v_p1, '{"titulo":"Teste","itens":[]}', true, null, null); raise exception 'FALHOU: ficha sem item';
  exception when others then if sqlerrm not like 'FICHA_INVALIDA%' then raise; end if; end;
  v_f1 := fn_ficha_salvar(v_p1, ficha, true, null, null);
  r := fn_ficha_produto(v_p1);
  if jsonb_array_length(r->'vigente'->'itens') <> 2 or r->'vigente'->'itens'->1->>'id' <> 'i2' or (r->'vigente'->'itens'->1->>'obrigatorio')::boolean
     or r->'vigente'->'formatos' <> '["pdf"]'::jsonb or r->'vigente'->'palavras_chave' <> '["turismo"]'::jsonb then raise exception 'FALHOU normalizacao: %', r->'vigente'; end if;
  v_log := v_log || 'ficha v1 ok; ';
  begin perform fn_ficha_salvar(v_p1, ficha, true, 'muda', v_f1); raise exception 'FALHOU: mudou sem motivo';
  exception when others then if sqlerrm not like 'FICHA_JUSTIFICAR%' then raise; end if; end;
  begin perform fn_ficha_salvar(v_p1, ficha, true, 'motivo suficiente', null); raise exception 'FALHOU: sem base';
  exception when others then if sqlerrm not like 'DOCUMENTO_ALTERADO%' then raise; end if; end;
  v_f2 := fn_ficha_salvar(v_p1, ficha || '{"exige_assinatura":false}', true, 'Assinatura vai pelo SEI.', v_f1);
  if (select situacao from produto_fichas where id = v_f1) <> 'substituida' or (select situacao from produto_fichas where id = v_f2) <> 'confirmada'
     or (select versao from produto_fichas where id = v_f2) <> 2 then raise exception 'FALHOU versao 2'; end if;
  begin update produto_fichas set titulo = 'x' where id = v_f2; raise exception 'FALHOU: alterou ficha';
  exception when others then if sqlerrm not like 'ADERENCIA_IMUTAVEL%' then raise; end if; end;
  v_log := v_log || 'versao/imutavel ok; ';

  -- 3. triagem
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega)
    values (v_p1, v_ct, 1, 100, 1000, 'pendente', v_eri, current_date) returning id into v_e1;
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por) values (v_e1, 'Relatório Técnico', 'teste://a/rel.pdf', 'rel.pdf', v_eri);
  begin perform fn_triagem_registrar(v_e1, '[{"nivel":"aviso","codigo":"sem_assinatura","msg":"x"}]', 'curta', '[]', v_f2); raise exception 'FALHOU: aviso sem justificativa';
  exception when others then if sqlerrm not like 'TRIAGEM_JUSTIFICAR%' then raise; end if; end;
  begin perform fn_triagem_registrar(v_e1, '[{"nivel":"bloqueio","codigo":"vazio","msg":"x"}]', 'justificativa bem comprida aqui', '[]', v_f2); raise exception 'FALHOU: bloqueio passou';
  exception when others then if sqlerrm not like 'TRIAGEM_BLOQUEIO%' then raise; end if; end;
  begin perform fn_triagem_registrar(v_e1, '[]', null, jsonb_build_array(jsonb_build_object('arquivo_url', 'teste://outro.pdf', 'sha256', v_sha)), v_f2); raise exception 'FALHOU: arquivo de fora';
  exception when others then if sqlerrm not like 'TRIAGEM: arquivo%' then raise; end if; end;
  perform fn_triagem_registrar(v_e1, '[{"nivel":"aviso","codigo":"sem_assinatura","msg":"x"}]', 'A assinatura vai no processo SEI.',
    jsonb_build_array(jsonb_build_object('arquivo_url', 'teste://a/rel.pdf', 'sha256', v_sha, 'minhash', to_jsonb(v_mh), 'paginas', 12, 'assinado', false)), v_f2);
  update contratos_produtos_entregas set situacao = 'em_analise' where id = v_e1;
  -- outro produto com o mesmo arquivo: recusado na triagem; comparar avisa
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, dt_entrega)
    values (v_p2, v_ct2, 1, 100, 1000, 'pendente', v_eri, current_date) returning id into v_e2;
  insert into entrega_documentos (entrega_id, tipo_documento, arquivo_url, arquivo_nome, inserido_por) values (v_e2, 'Relatório Técnico', 'teste://b/rel.pdf', 'rel.pdf', v_eri);
  r := fn_triagem_comparar(v_p2, jsonb_build_array(jsonb_build_object('chave', 'a', 'sha256', v_sha, 'minhash', to_jsonb(v_mh))));
  if jsonb_array_length(r->0->'identicos') <> 1 or (r->0->'identicos'->0->>'mesmo_produto')::boolean then raise exception 'FALHOU comparar: %', r; end if;
  begin perform fn_triagem_registrar(v_e2, '[]', null, jsonb_build_array(jsonb_build_object('arquivo_url', 'teste://b/rel.pdf', 'sha256', v_sha)), null); raise exception 'FALHOU: repetido passou';
  exception when others then if sqlerrm not like 'TRIAGEM_ARQUIVO_REPETIDO%' then raise; end if; end;
  -- sem triagem não vai para análise (a partir da data da _d; aqui a data é antecipada só dentro do teste, que é desfeito)
  execute replace(pg_get_functiondef('public.fn_trg_entrega_exige_triagem'::regproc), '2026-11-29 05:00:00+00', '2000-01-01 00:00:00+00');
  begin update contratos_produtos_entregas set situacao = 'em_analise' where id = v_e2; raise exception 'FALHOU: foi para analise sem triagem';
  exception when others then if sqlerrm not like 'TRIAGEM_OBRIGATORIA%' then raise; end if; end;
  v_log := v_log || 'triagem ok; ';

  -- 4. parecer (gravado como a Edge Function grava) e concordância
  v_par := fn_parecer_registrar(v_e1, v_f2, jsonb_build_object('situacao', 'concluido', 'modelo', 'claude-opus-5-5', 'tokens_entrada', 50000, 'tokens_saida', 3000,
    'itens', jsonb_build_array(jsonb_build_object('item_id', 'i1', 'veredito', 'nao_encontrado', 'obrigatorio', true, 'texto', 'Apresenta o roteiro'),
                               jsonb_build_object('item_id', 'i2', 'veredito', 'atende', 'obrigatorio', false, 'texto', 'Mapa', 'trecho', 'mapa', 'trecho_conferido', 'exato')),
    'objeto', jsonb_build_object('veredito', 'dentro')), false, v_eri);
  if (select custo_usd from entrega_pareceres where id = v_par) <> 0.26 then raise exception 'FALHOU custo: %', (select custo_usd from entrega_pareceres where id = v_par); end if;
  r := fn_parecer_entrega(v_e1);
  if r->'parecer'->>'id' <> v_par::text or (r->'triagem'->>'n_avisos')::int <> 1 then raise exception 'FALHOU parecer_entrega: %', r; end if;
  begin perform fn_parecer_avaliar(v_par, 'i1', false, 'curta'); raise exception 'FALHOU: discordou sem nota';
  exception when others then if sqlerrm not like 'PARECER_NOTA%' then raise; end if; end;
  perform fn_parecer_avaliar(v_par, 'i2', true, null);
  v_log := v_log || 'parecer ok; ';

  -- 5. auditor: aprovado com item apontado sem discordância; arquivo idêntico em produtos diferentes (servidor)
  perform set_config('dima.aderencia', 'rpc', true);
  perform set_config('request.jwt.claims', '', true);
  insert into contratos_produtos_entregas (produto_id, contrato_id, numero_entrega, pct_entregue, valor_entregue, situacao, criado_por, nota_tecnica_url, dt_entrega, despachado_por)
    values (v_p2, v_ct2, 2, 10, 100, 'aprovada', v_eri, 'x/nt.pdf', current_date, v_eri) returning id into v_e3;
  perform fn_parecer_registrar(v_e3, null, jsonb_build_object('situacao', 'concluido', 'itens', jsonb_build_array(jsonb_build_object('item_id', 'i1', 'veredito', 'nao_atende', 'obrigatorio', true))), false, v_eri);
  perform fn_impressao_registrar_servidor(v_e1, jsonb_build_array(jsonb_build_object('arquivo_url', 'teste://a/rel.pdf', 'arquivo_nome', 'rel.pdf', 'sha256', v_sha)));
  perform fn_impressao_registrar_servidor(v_e3, jsonb_build_array(jsonb_build_object('arquivo_url', 'teste://c/rel.pdf', 'arquivo_nome', 'rel.pdf', 'sha256', v_sha)));
  select string_agg(titulo || ' [' || severidade || ']', ' | ') into v_t from fn_auditoria_aderencia() where referencia_id in (v_e1, v_e3);
  if v_t not like '%aprovado com item apontado%[medio]%' then raise exception 'FALHOU auditor item: %', v_t; end if;
  if v_t not like '%arquivo idêntico%[alto]%' then raise exception 'FALHOU auditor repetido: %', v_t; end if;
  r := fn_impressao_repetidos(v_e1);
  if not exists (select 1 from jsonb_array_elements(r) x where (x->>'identico')::boolean) then raise exception 'FALHOU repetidos: %', r; end if;
  v_log := v_log || 'auditor ok';
  raise exception 'TESTES_OK: %', v_log;
end $t$;
