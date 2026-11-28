-- Testes da migração 20261129_tdr_01_documento.sql, rodados no banco de produção DENTRO de uma transação
-- desfeita (begin; <este arquivo>; raise com o resultado ⇒ rollback). Usa TDRs e usuários reais de 29/11/2026:
--   e802… = TDR 1.5.2-001 (rascunho; elaborador = ac688e9a, super_admin; responsável da atividade = 9cf02fdc, técnico)
--   ac6b… = TDR 2.1.6-001 (em avaliação);  0768a5c5 = coordenação
create table public.zz_teste_doc (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_doc to authenticated;

-- 1. carga: 24 TDRs em construção com a revisão 1
insert into zz_teste_doc select 1, count(distinct tdr_id) = 24, 'TDRs com documento: ' || count(distinct tdr_id) from tdr_doc_revisoes;

-- 2. técnico responsável (não é a elaboradora) propõe
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ declare r jsonb; begin
  r := fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"objeto_pt":"Objeto proposto pelo responsável."}', 'Ajuste de redação do objeto.', 1);
  insert into zz_teste_doc values (2, (r->>'direta')::boolean = false and r->'propostas'->>0 = 'P-001', r::text);
exception when others then insert into zz_teste_doc values (2, false, sqlerrm); end $$;
-- 3. quem propôs não decide
do $$ begin
  perform fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and codigo = 'P-001'), 'aceitar', null);
  insert into zz_teste_doc values (3, false, 'passou');
exception when others then insert into zz_teste_doc values (3, sqlerrm like '%própria proposta%', sqlerrm); end $$;
-- 4. UPDATE direto do texto é recusado (mesmo para quem edita)
do $$ begin
  update tdrs set objeto_pt = 'x' where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_doc values (4, false, 'passou');
exception when others then insert into zz_teste_doc values (4, sqlerrm like 'TDR_DOC%', sqlerrm); end $$;

-- 5. coordenação aceita: revisão 2 e o campo do cadastro acompanha
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ declare r jsonb; v text; begin
  r := fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and codigo = 'P-001'), 'aceitar', null);
  select objeto_pt into v from tdrs where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_doc values (5, r->>'status' = 'aceita' and (r->>'revisao')::int = 2 and v = 'Objeto proposto pelo responsável.', r::text || ' / ' || v);
exception when others then insert into zz_teste_doc values (5, false, sqlerrm); end $$;

-- 6. a elaboradora edita direto: revisão nova sem decisão
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ declare r jsonb; begin
  r := fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"escopo":"Escopo escrito pela elaboradora."}', 'Escopo detalhado conforme reunião.', 2);
  insert into zz_teste_doc values (6, (r->>'direta')::boolean and (r->>'revisao')::int = 3, r::text);
exception when others then insert into zz_teste_doc values (6, false, sqlerrm); end $$;
-- 7. base antiga = documento alterado
do $$ begin
  perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"escopo":"outro"}', 'Tentativa sobre base velha.', 1);
  insert into zz_teste_doc values (7, false, 'passou');
exception when others then insert into zz_teste_doc values (7, sqlerrm like 'DOCUMENTO_ALTERADO%', sqlerrm); end $$;

-- 8. proposta desatualizada: técnico propõe no escopo; a elaboradora muda o escopo antes da decisão
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ begin perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"escopo":"Escopo do técnico."}', 'Proposta do técnico no escopo.', 3);
exception when others then insert into zz_teste_doc values (8, false, 'proposta: ' || sqlerrm); end $$;
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ declare r jsonb; begin
  perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"escopo":"Escopo mudado de novo pela elaboradora."}', 'Mudança antes da decisão.', 3);
  r := fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and codigo = 'P-003'), 'aceitar', null);
  insert into zz_teste_doc values (8, r->>'status' = 'superada', r::text);
exception when others then insert into zz_teste_doc values (8, false, sqlerrm); end $$;

-- 9. recusar exige motivo; 10. retirar a própria
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ begin perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"experiencia":"Cinco anos de experiência."}', 'Experiência mínima maior.', null);
  perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"formacao":"Graduação em áreas afins."}', 'Formação mais aberta.', null);
exception when others then insert into zz_teste_doc values (9, false, 'propostas: ' || sqlerrm); end $$;
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ declare v_id uuid := (select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and secao = 'experiencia' and status = 'pendente');
begin
  begin perform fn_tdr_doc_decidir(v_id, 'recusar', 'curto'); insert into zz_teste_doc values (9, false, 'recusa sem motivo passou');
  exception when others then
    perform fn_tdr_doc_decidir(v_id, 'recusar', 'Cinco anos restringe demais a concorrência.');
    insert into zz_teste_doc select 9, status = 'recusada', status || ' / ' || motivo_decisao from tdr_doc_propostas where id = v_id;
  end;
end $$;
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ declare v_id uuid := (select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and secao = 'formacao' and status = 'pendente');
begin perform fn_tdr_doc_retirar(v_id);
  insert into zz_teste_doc select 10, status = 'retirada', status from tdr_doc_propostas where id = v_id;
exception when others then insert into zz_teste_doc values (10, false, sqlerrm); end $$;

-- 11. comentário, resposta e resolução
do $$ declare c uuid; begin
  c := fn_tdr_doc_comentar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'objeto', 'O objeto ficou genérico.', 'Objeto proposto', null, null);
  perform set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
  perform fn_tdr_doc_comentar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', null, 'Concordo, detalhar o público.', null, c, null);
  perform set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
  perform fn_tdr_doc_resolver(c);
  insert into zz_teste_doc select 11, count(*) = 2 and bool_or(resolvido_em is not null), 'comentários: ' || count(*)
    from tdr_doc_comentarios where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
exception when others then insert into zz_teste_doc values (11, false, sqlerrm); end $$;

-- 12. histórico para a tela
do $$ declare h jsonb; begin
  h := fn_tdr_doc_historico('e802640a-75d0-4d92-8849-2f8c45ed9dd1');
  insert into zz_teste_doc values (12, jsonb_array_length(h->'revisoes') = 4 and jsonb_array_length(h->'propostas') = 6
    and (h->'pode'->>'propor')::boolean and not (h->'pode'->>'direta')::boolean,
    'revisões ' || jsonb_array_length(h->'revisoes') || ', propostas ' || jsonb_array_length(h->'propostas')
    || ', eventos ' || jsonb_array_length(h->'eventos') || ', pode ' || (h->'pode')::text);
exception when others then insert into zz_teste_doc values (12, false, sqlerrm); end $$;
-- 13. cliente não grava direto nas tabelas
do $$ begin
  insert into tdr_doc_comentarios (tdr_id, texto, autor_id) values ('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'x', '9cf02fdc-b99d-435e-8605-e8a562531b58');
  insert into zz_teste_doc values (13, false, 'insert direto passou');
exception when others then insert into zz_teste_doc values (13, sqlerrm like '%permission denied%', sqlerrm); end $$;

-- 14. em avaliação: coordenação propõe e o envio à UNESCO é barrado com proposta pendente
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ declare r jsonb; begin
  r := fn_tdr_doc_salvar('ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58', '{"objeto":"Objeto ajustado na avaliação."}', 'Ajuste pedido na avaliação interna.', null);
  insert into zz_teste_doc values (14, (r->>'direta')::boolean = false and jsonb_array_length(r->'propostas') = 1, r::text);
exception when others then insert into zz_teste_doc values (14, false, sqlerrm); end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$ begin
  perform fn_tdr_mudar_fase('0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9', 'ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58', 'em_revisao_unesco', null,
                            fn_tdr_hash('ac6b2d6d-0e7f-4c45-aa14-79c9eb0e8e58'));
  insert into zz_teste_doc values (15, false, 'passou');
exception when others then insert into zz_teste_doc values (15, sqlerrm like 'PROPOSTAS_PENDENTES%', sqlerrm); end $$;
-- 16. agente só propõe (origem agente_ia, autor = quem acionou)
do $$ declare r jsonb; begin
  r := fn_tdr_doc_propor_agente('9cf02fdc-b99d-435e-8605-e8a562531b58', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1',
                                '{"area_atuacao_pt":"Socioeconomia e cadeias produtivas."}', 'Critério de área ausente.');
  insert into zz_teste_doc select 16, origem = 'agente_ia' and status = 'pendente', r::text from tdr_doc_propostas
   where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and codigo = r->'propostas'->>0;
exception when others then insert into zz_teste_doc values (16, false, sqlerrm); end $$;
-- 17. marco de fase na trilha (submeter o 1.5.2-001: a elaboradora é super_admin)
do $$ declare r jsonb; begin
  r := fn_tdr_mudar_fase('ac688e9a-369e-4ec9-8c6f-2dd35348ed79', 'e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'submetido', null,
                         fn_tdr_hash('e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  insert into zz_teste_doc select 17, count(*) = 1, 'marcos: ' || count(*) from tdr_doc_eventos
   where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and tipo = 'fase' and (detalhes->>'marco')::boolean;
exception when others then insert into zz_teste_doc values (17, false, sqlerrm); end $$;
-- 18. revisão não se altera; 19. quem executa o quê
do $$ begin
  update tdr_doc_revisoes set resumo = 'x' where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_doc values (18, false, 'passou');
exception when others then insert into zz_teste_doc values (18, sqlerrm like 'TDR_DOC%', sqlerrm); end $$;
insert into zz_teste_doc values (19,
  not has_function_privilege('authenticated', 'public.fn_tdr_doc_propor_agente(uuid,uuid,jsonb,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.fn_tdr_doc_garantir(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fn_tdr_doc_salvar(uuid,jsonb,text,integer)', 'execute')
  and has_function_privilege('authenticated', 'public.fn_tdr_doc_salvar(uuid,jsonb,text,integer)', 'execute')
  and not has_table_privilege('authenticated', 'public.tdr_doc_propostas', 'insert')
  and not has_table_privilege('anon', 'public.tdr_doc_revisoes', 'select'), 'privilégios');
