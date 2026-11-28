-- Testes da migração 20261129_tdr_03_quadros.sql (Fase 2b), rodados no banco de produção dentro de um bloco DO que termina
-- com raise exception (tudo desfeito). TDRs e usuários reais de 29/11/2026:
--   E  = e802… TDR 1.5.2-001 (PF, rascunho; elaboradora = ac688e9a; responsável da atividade = 9cf02fdc, técnico)
--   PJ = 25e3… TDR 1.2.1-010 (PJ, rascunho; elaboradora = ac688e9a);  0768a5c5 = coordenação
-- Resultado de 29/11/2026: 15 de 15 (passos 11 e 12 refeitos depois de acertar o teste: set_config dentro de bloco com
-- exceção é desfeito; coordenação propõe, só a elaboradora grava direto).
do $teste$
declare r jsonb; c jsonb; v jsonb; E constant uuid := 'e802640a-75d0-4d92-8849-2f8c45ed9dd1'; PJ constant uuid := '25e3e565-fbfe-488e-a269-8fdf9d7476ca';
begin
create table public.zz_t (passo int, ok boolean, detalhe text);
grant all on public.zz_t to authenticated;
perform set_config('role', 'authenticated', true);
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
perform fn_tdr_doc_migrar(E, 'pf_ci_produto', 'Adequação ao modelo oficial da UNESCO.', null);

-- 1. elaboradora grava o quadro direto; chave estranha some; número inteiro; área vai para o cadastro
begin
  r := fn_tdr_doc_salvar_dados(E, 'pf1.quadro', '{"area_atuacao":"Comunicação","local":"Rio Branco/AC","duracao_dias":"180","vagas":1,"nivel":"Nível 3 - Superior","modalidade":"Produto","modalidade_trabalho":"Remoto","entrevista":"sim","x":"lixo"}', 'Preenchimento do quadro de dados.', null);
  v := fn_tdr_doc_dados((select conteudo from tdr_doc_revisoes where tdr_id=E order by numero desc limit 1), 'pf1.quadro');
  insert into zz_t values (1, (r->>'direta')::boolean and not (v ? 'x') and v->>'duracao_dias' = '180' and (v->'entrevista')::text = 'true'
     and (select area_atuacao_pt from tdrs where id=E) = 'Comunicação', r::text || ' ' || v::text);
exception when others then insert into zz_t values (1, false, sqlerrm); end;
-- 2/3. opção fora da lista e número inválido
begin perform fn_tdr_doc_salvar_dados(E, 'pf1.quadro', '{"nivel":"Nível 9"}', 'Teste de opção inválida.', null); insert into zz_t values (2,false,'passou');
exception when others then insert into zz_t values (2, sqlerrm like '%não é uma opção%', sqlerrm); end;
begin perform fn_tdr_doc_salvar_dados(E, 'pf1.produtos', '{"linhas":[{"titulo":"P1","valor_brl":"abc"}]}', 'Teste de número inválido.', null); insert into zz_t values (3,false,'passou');
exception when others then insert into zz_t values (3, sqlerrm like '%precisa ser um número%', sqlerrm); end;
-- 4. técnico propõe os produtos (atividades em texto viram lista)
perform set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
begin
  r := fn_tdr_doc_salvar_dados(E, 'pf1.produtos', '{"intro":"Produtos da consultoria.","linhas":[{"titulo":"Plano de trabalho","atividades":"Reunião inicial\nCronograma","prazo_dias":30,"valor_brl":"100000"},{"titulo":"Relatório final","atividades":["Consolidação"],"prazo_dias":120,"valor_brl":200000}]}', 'Proposta dos produtos e valores.', null);
  insert into zz_t values (4, (r->>'direta')::boolean = false and exists (select 1 from tdr_doc_propostas where tdr_id=E and status='pendente' and dados_depois is not null and jsonb_array_length(dados_depois->'linhas'->0->'atividades')=2), r::text);
exception when others then insert into zz_t values (4, false, sqlerrm); end;
-- 5. coordenação aceita: revisão nova; conferência acusa soma diferente do valor
perform set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
begin
  r := fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id=E and status='pendente'), 'aceitar', null);
  c := fn_tdr_doc_conferir(E);
  insert into zz_t values (5, r->>'status'='aceita' and c::text like '%soma dos produtos%', r::text || ' ' || left(c::text, 300));
exception when others then insert into zz_t values (5, false, sqlerrm); end;
-- 6. elaboradora acerta a soma: some a pendência de produtos
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
begin
  r := fn_tdr_doc_salvar_dados(E, 'pf1.produtos', '{"linhas":[{"titulo":"Plano de trabalho","atividades":["Reunião"],"prazo_dias":30,"valor_brl":149547},{"titulo":"Relatório final","atividades":["Consolidação"],"prazo_dias":120,"valor_brl":200000}],"intro":"Produtos."}', 'Ajuste dos valores ao valor do TDR.', null);
  c := fn_tdr_doc_conferir(E);
  insert into zz_t values (6, c::text not like '%pf1.produtos%', left(c::text, 400));
exception when others then insert into zz_t values (6, false, sqlerrm); end;
-- 7. proposta de dados fica desatualizada se a seção muda antes da decisão
perform set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
begin perform fn_tdr_doc_salvar_dados(E, 'pf1.etapas', '{"entrevista":20}', 'Entrevista vale 20% dos pontos.', null);
exception when others then insert into zz_t values (7, false, 'proposta: ' || sqlerrm); end;
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
begin
  perform fn_tdr_doc_salvar_dados(E, 'pf1.etapas', '{"entrevista":10}', 'Entrevista vale 10% dos pontos.', null);
  perform set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
  r := fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id=E and status='pendente'), 'aceitar', null);
  insert into zz_t values (7, r->>'status'='superada', r::text);
exception when others then insert into zz_t values (7, false, sqlerrm); end;
-- 8. demais etapas acima de 30% aparecem na conferência
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
begin
  perform fn_tdr_doc_salvar_dados(E, 'pf1.etapas', '{"entrevista":20,"teste":"15"}', 'Etapas da seleção somando 35%.', null);
  c := fn_tdr_doc_conferir(E);
  insert into zz_t values (8, c::text like '%somam 35%', left(c::text, 300));
exception when others then insert into zz_t values (8, false, sqlerrm); end;
-- 9. seção de texto pela função de dados é recusada
begin perform fn_tdr_doc_salvar_dados(E, 'pf1.objeto', '{}', 'Tentativa em seção de texto.', null); insert into zz_t values (9,false,'passou');
exception when others then insert into zz_t values (9, sqlerrm like '%não é um quadro%', sqlerrm); end;
-- 10. trava: submeter com pendência
perform set_config('role', 'postgres', true);
begin
  perform set_config('dima.tdr_fase', 'rpc', true);
  update tdrs set status = 'submetido' where id = E;
  insert into zz_t values (10, false, 'passou');
exception when others then insert into zz_t values (10, sqlerrm like 'MODELO_PENDENTE%', sqlerrm); end;
-- 11. TDR no provisório não é travado
begin
  perform set_config('dima.tdr_fase', 'rpc', true);
  update tdrs set status = 'submetido' where id = '17994903-4539-4cf2-8e93-ac839e895fb5';
  insert into zz_t values (11, true, 'provisório submeteu');
exception when others then insert into zz_t values (11, sqlerrm not like 'MODELO_PENDENTE%', 'outro erro: ' || sqlerrm); end;
-- 12/13. PJ: marcações com parcelas, lotes e entregas (coordenação passa, a elaboradora grava)
perform set_config('role', 'authenticated', true);
perform set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
perform fn_tdr_doc_migrar(PJ, 'pj_bens', 'Passar para o convite de licitação.', null);
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj1.anexo8', '{"garantia":{"aplicavel":true,"meses":"12"},"pagamento_especial":{"aplicavel":true,"parcelas":"30; 70"},"lixo":1}', 'Condições especiais do contrato.', null);
  perform fn_tdr_doc_salvar_dados(PJ, 'pj1.lotes', '{"lotes":[{"nome":"Lote 1","itens":[{"descricao":"GPS","qtd":10,"unidade":"un"},{"descricao":""}]}]}', 'Itens do lote 1.', null);
  c := fn_tdr_doc_conferir(PJ);
  v := fn_tdr_doc_dados((select conteudo from tdr_doc_revisoes where tdr_id=PJ order by numero desc limit 1), 'pj1.anexo8');
  insert into zz_t values (12, (v->'pagamento_especial'->'parcelas')::text = '[30, 70]' and not (v ? 'lixo') and (v->'indenizacao'->>'aplicavel') = 'false'
     and c::text not like '%Nenhum lote%' and c::text like '%prazo e endereço%' and c::text not like '%parcelas%', v::text || ' | ' || left(c::text, 300));
exception when others then insert into zz_t values (12, false, sqlerrm); end;
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj1.entregas', '{"linhas":[{"lote":"Lote 1","atividade":"1.2.1","prazo_dias":60,"endereco":"SEMA"}],"observacoes":"DAP"}', 'Prazo de entrega do lote 1.', null);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (13, c::text not like '%prazo e endereço%' and c::text not like '%lote%', left(c::text, 300));
exception when others then insert into zz_t values (13, false, sqlerrm); end;
-- 14. leitura traz antes/depois em jsonb
begin
  v := fn_tdr_doc_historico(PJ);
  insert into zz_t values (14, v @? '$.propostas[*] ? (@.dados_depois != null)', 'ok');
exception when others then insert into zz_t values (14, false, sqlerrm); end;
-- 15. privilégios
perform set_config('role', 'postgres', true);
insert into zz_t values (15, has_function_privilege('authenticated','public.fn_tdr_doc_salvar_dados(uuid,text,jsonb,text,integer)','execute')
  and not has_function_privilege('anon','public.fn_tdr_doc_salvar_dados(uuid,text,jsonb,text,integer)','execute')
  and not has_function_privilege('anon','public.fn_tdr_doc_norm_dados(text,jsonb)','execute'), 'privilégios');
raise exception 'RESULTADO %', (select json_agg(json_build_object('p',passo,'ok',ok,'d',left(detalhe,350)) order by passo) from zz_t);
end $teste$;
