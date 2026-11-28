-- Testes da migração 20261129_tdr_00_fluxo_fases.sql, rodados no banco de produção DENTRO de uma transação
-- desfeita (begin; <migração>; <este arquivo>; rollback;). Usa TDRs e usuários reais de 29/11/2026;
-- ao reaproveitar, troque os ids. Cada passo grava ok/detalhe em zz_teste_tdr (some com o rollback).
create table public.zz_teste_tdr (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_tdr to authenticated;

-- 1. normalização: só o TDR sem valor (1.5.2-002) fica em enviado_unesco
insert into zz_teste_tdr select 1, count(*) = 1, 'enviado_unesco restantes: ' || count(*) from tdrs where status = 'enviado_unesco';

-- 2. coordenação não muda a fase por UPDATE direto
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ begin
  update tdrs set status = 'submetido' where id = '25e3e565-fbfe-488e-a269-8fdf9d7476ca';
  insert into zz_teste_tdr values (2, false, 'update direto passou');
exception when others then insert into zz_teste_tdr values (2, sqlerrm like 'TDR_FASE%', sqlerrm); end $$;

-- 3. técnico responsável da atividade edita o rascunho (antes só o criador)
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ declare n int; begin
  update tdrs set observacao = coalesce(observacao, '') || ' ' where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  get diagnostics n = row_count; insert into zz_teste_tdr values (3, n = 1, 'técnico responsável editou: ' || n);
exception when others then insert into zz_teste_tdr values (3, false, sqlerrm); end $$;
-- 31. técnico sem vínculo não edita
do $$ declare n int; begin
  update tdrs set observacao = 'x' where id = '25e3e565-fbfe-488e-a269-8fdf9d7476ca';
  get diagnostics n = row_count; insert into zz_teste_tdr values (31, n = 0, 'técnico sem vínculo, linhas: ' || n);
exception when others then insert into zz_teste_tdr values (31, true, sqlerrm); end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- 4. técnico responsável submete
do $$ declare r jsonb; begin
  r := fn_tdr_mudar_fase('9cf02fdc-b99d-435e-8605-e8a562531b58', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'submetido', null,
                         fn_tdr_hash('e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  insert into zz_teste_tdr values (4, r->>'status' = 'submetido', r::text);
exception when others then insert into zz_teste_tdr values (4, false, sqlerrm); end $$;
-- 5. técnico não abre a avaliação
do $$ begin
  perform fn_tdr_mudar_fase('9cf02fdc-b99d-435e-8605-e8a562531b58', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'em_avaliacao', null,
                            fn_tdr_hash('e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  insert into zz_teste_tdr values (5, false, 'passou');
exception when others then insert into zz_teste_tdr values (5, sqlerrm like 'TDR_FASE%', sqlerrm); end $$;
-- 6. agente: alerta → em_avaliacao
do $$ declare v text; begin
  v := fn_tdr_fase_agente('9cf02fdc-b99d-435e-8605-e8a562531b58', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'alerta', 'Resumo de teste');
  insert into zz_teste_tdr values (6, v = 'em_avaliacao', v);
exception when others then insert into zz_teste_tdr values (6, false, sqlerrm); end $$;
-- 7. devolução com motivo curto é recusada
do $$ begin
  perform fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pendente_correcao', 'curto',
                            fn_tdr_hash('e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  insert into zz_teste_tdr values (7, false, 'passou');
exception when others then insert into zz_teste_tdr values (7, sqlerrm like 'TDR_MOTIVO%', sqlerrm); end $$;
-- 8. devolução com motivo
do $$ declare r jsonb; begin
  r := fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pendente_correcao',
                         'Falta detalhar os produtos e o cronograma.', fn_tdr_hash('e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  insert into zz_teste_tdr values (8, r->>'status' = 'pendente_correcao', r::text);
exception when others then insert into zz_teste_tdr values (8, false, sqlerrm); end $$;

-- 9. técnico edita em correção (antes era bloqueado)
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ declare n int; begin
  update tdrs set observacao = 'corrigido' where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  get diagnostics n = row_count; insert into zz_teste_tdr values (9, n = 1, 'técnico em correção: ' || n);
exception when others then insert into zz_teste_tdr values (9, false, sqlerrm); end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- 10. hash diferente = documento alterado
do $$ begin
  perform fn_tdr_mudar_fase('9cf02fdc-b99d-435e-8605-e8a562531b58', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'submetido', null, 'xxx');
  insert into zz_teste_tdr values (10, false, 'passou');
exception when others then insert into zz_teste_tdr values (10, sqlerrm like 'DOCUMENTO_ALTERADO%', sqlerrm); end $$;
-- 11. coordenação envia à UNESCO e aprova
do $$ declare r jsonb; begin
  r := fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58', 'em_revisao_unesco', null,
                         fn_tdr_hash('ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58'));
  r := fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58', 'aprovado', null,
                         fn_tdr_hash('ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58'));
  insert into zz_teste_tdr values (11, r->>'status' = 'aprovado', r::text);
exception when others then insert into zz_teste_tdr values (11, false, sqlerrm); end $$;
-- 12. contratado sem contrato é recusado
do $$ begin
  perform fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'b45d32b5-4744-40e6-81d7-c5aa1c82ede9', 'contratado', null,
                            fn_tdr_hash('b45d32b5-4744-40e6-81d7-c5aa1c82ede9'), current_date);
  insert into zz_teste_tdr values (12, false, 'passou');
exception when others then insert into zz_teste_tdr values (12, sqlerrm like 'TDR_SEM_CONTRATO%', sqlerrm); end $$;
-- 13. contratado com contrato
do $$ declare r jsonb; begin
  r := fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', '9813a618-f72e-4e12-a415-efc1a0ad39bb', 'contratado', null,
                         fn_tdr_hash('9813a618-f72e-4e12-a415-efc1a0ad39bb'), current_date);
  insert into zz_teste_tdr values (13, r->>'status' = 'contratado', r::text);
exception when others then insert into zz_teste_tdr values (13, false, sqlerrm); end $$;
-- 14. nome antigo enviado_unesco conta como em revisão; sem valor continua barrado
do $$ begin
  perform fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', '5610998f-7249-4546-a589-0c905a8fdcd6', 'aprovado', null,
                            fn_tdr_hash('5610998f-7249-4546-a589-0c905a8fdcd6'));
  insert into zz_teste_tdr values (14, false, 'passou');
exception when others then insert into zz_teste_tdr values (14, sqlerrm like 'TDR_SEM_VALOR%', sqlerrm); end $$;
-- 15/16. avisos e ações registrados
insert into zz_teste_tdr select 15, count(*) > 0, 'avisos: ' || count(*) || ' ' || string_agg(distinct tipo, ',')
  from notificacoes where entidade_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and criado_em >= now();
insert into zz_teste_tdr select 16, count(*) = 3, 'ações: ' || string_agg(acao, ',' order by criado_em)
  from tdr_acoes where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and criado_em >= now();

-- 17-20. como coordenação
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ begin
  perform fn_registrar_acao_tdr('e802640a-75d0-4d92-8849-2f8c45ed9dd1', null, 'enviado_unesco');
  insert into zz_teste_tdr values (17, false, 'passou');
exception when others then insert into zz_teste_tdr values (17, sqlerrm like 'TDR_FASE%', sqlerrm); end $$;
do $$ begin
  perform fn_tdr_anexo_remover('089ac7e2-40d4-436d-a6ce-f565dd5e37ec', 'teste de retirada');
  insert into zz_teste_tdr select 18, not ativo and removido_por is not null, 'anexo ativo=' || ativo from tdr_anexos where id = '089ac7e2-40d4-436d-a6ce-f565dd5e37ec';
exception when others then insert into zz_teste_tdr values (18, false, sqlerrm); end $$;
do $$ declare v record; begin
  insert into tdr_versoes (tdr_id, numero_versao, fase, snapshot_dados, comentario)
  values ('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 999, 'pendente_correcao', '{"objeto_pt":"x","contratos":[1],"atividades":{}}', 'teste')
  returning usuario_id, snapshot_dados, autor_nome into v;
  insert into zz_teste_tdr values (19, v.usuario_id = '0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9' and not (v.snapshot_dados ? 'contratos'),
                                   v.snapshot_dados::text || ' / ' || coalesce(v.autor_nome, '?'));
exception when others then insert into zz_teste_tdr values (19, false, sqlerrm); end $$;
do $$ begin
  update tdrs set arquivo_url = 'https://x/teste.docx', arquivo_nome = 'teste.docx' where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_tdr select 20, count(*) = 1, 'rastro do arquivo: ' || count(*) from tdr_acoes
   where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and comentario like 'Arquivo do TDR%' and criado_em >= now();
exception when others then insert into zz_teste_tdr values (20, false, sqlerrm); end $$;
reset role;

-- 21. quem executa o quê
insert into zz_teste_tdr values (21,
  not has_function_privilege('anon', 'public.fn_tdr_mudar_fase(uuid,uuid,text,text,text,date)', 'execute')
  and not has_function_privilege('authenticated', 'public.fn_tdr_mudar_fase(uuid,uuid,text,text,text,date)', 'execute')
  and not has_function_privilege('authenticated', 'public.fn_tdr_fase_agente(uuid,uuid,text,text)', 'execute')
  and has_function_privilege('authenticated', 'public.fn_tdr_hash(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fn_tdr_hash(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fn_tdr_pode_editar(uuid,uuid)', 'execute'), 'privilégios');

select * from zz_teste_tdr order by passo;
