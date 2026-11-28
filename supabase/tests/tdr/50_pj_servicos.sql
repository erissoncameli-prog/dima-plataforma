-- Testes da migração 20261129_tdr_04_pj_servicos.sql (Fase 2c), rodados no banco de produção dentro de um bloco DO que
-- termina com raise exception (tudo desfeito). PJ = 25e3… TDR 1.2.1-010 (PJ, rascunho; elaboradora ac688e9a); E = e802… (PF).
-- Resultado de 29/11/2026: 9 de 9.
do $teste$
declare r jsonb; c jsonb; v jsonb; h jsonb; PJ constant uuid := '25e3e565-fbfe-488e-a269-8fdf9d7476ca'; E constant uuid := 'e802640a-75d0-4d92-8849-2f8c45ed9dd1'; v_obj text;
begin
create table public.zz_t (passo int, ok boolean, detalhe text);
grant all on public.zz_t to authenticated;
-- 1. modelo publicado com 31 seções
insert into zz_t select 1, (select situacao from tdr_doc_modelos where codigo='pj_servicos')='publicado'
  and (select count(*) from tdr_doc_secoes_modelo where modelo='pj_servicos')=31, (select count(*)::text from tdr_doc_secoes_modelo where modelo='pj_servicos');
perform set_config('role', 'authenticated', true);
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
-- 2. TDR PJ no provisório oferece os dois modelos PJ
begin
  h := fn_tdr_doc_historico(PJ);
  insert into zz_t values (2, jsonb_array_length(h->'modelos_destino')=2, (h->'modelos_destino')::text);
exception when others then insert into zz_t values (2, false, sqlerrm); end;
-- 3. passagem: objeto levado, matriz de riscos padrão (11), pendências esperadas
begin
  select objeto_pt into v_obj from tdrs where id=PJ;
  r := fn_tdr_doc_migrar(PJ, 'pj_servicos', 'Passar para a solicitação de proposta de serviços.', null);
  v := (select conteudo from tdr_doc_revisoes where tdr_id=PJ order by numero desc limit 1);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (3, fn_tdr_doc_texto(v,'pj2.objeto') = coalesce(v_obj,'') and c::text like '%Justificativa%' and c::text like '%Pontuação técnica máxima%'
     and c::text like '%Nenhum produto%' and c::text like '%Nenhum profissional%' and c::text not like '%matriz de riscos está vazia%'
     and jsonb_array_length(fn_tdr_doc_dados(v,'pj2.riscos')->'linhas')=11, r::text || ' | ' || left(c::text,500));
exception when others then insert into zz_t values (3, false, sqlerrm); end;
-- 4. pontuação técnica 700 × tabela padrão (350)
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj2.dados', '{"metodo":"Técnica e preço com média ponderada","pontuacao_tecnica":700,"pontuacao_financeira":300,"nota_minima_pct":70,"vigencia_dias":365,"validade_dias":180,"operacao_conjunta":true}', 'Dados da solicitação de proposta.', null);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (4, c::text like '%soma 350 pontos%700%', left(c::text,400));
exception when others then insert into zz_t values (4, false, sqlerrm); end;
-- 5. prazo além da vigência
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj2.produtos', '{"intro":"Cronograma.","linhas":[{"titulo":"Plano de trabalho","atividades":"Reunião\nPlano","prazo_dias":30,"pct":40},{"titulo":"Relatório final","atividades":["Consolidação"],"prazo_dias":400,"pct":"60"}]}', 'Produtos e parcelas.', null);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (5, c::text like '%maior que a vigência%' and c::text not like '%parcelas dos produtos somam%', left(c::text,500));
exception when others then insert into zz_t values (5, false, sqlerrm); end;
-- 6. parcelas somando 90%; equipe preenchida
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj2.produtos', '{"intro":"Cronograma.","linhas":[{"titulo":"Plano de trabalho","atividades":"Reunião","prazo_dias":30,"pct":40},{"titulo":"Relatório final","atividades":["Consolidação"],"prazo_dias":365,"pct":50}]}', 'Ajuste de prazos.', null);
  perform fn_tdr_doc_salvar_dados(PJ, 'pj2.equipe', '{"linhas":[{"quantidade":1,"profissional":"Coordenador(a) técnico","responsabilidades":"Coordenar a equipe e o plano de trabalho."}]}', 'Equipe mínima.', null);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (6, c::text like '%somam 90%' and c::text not like '%vigência%' and c::text not like '%Equipe mínima%', left(c::text,500));
exception when others then insert into zz_t values (6, false, sqlerrm); end;
-- 7. parcela acima de 100% é recusada
begin perform fn_tdr_doc_salvar_dados(PJ, 'pj2.produtos', '{"linhas":[{"titulo":"X","pct":120}]}', 'Percentual inválido.', null); insert into zz_t values (7,false,'passou');
exception when others then insert into zz_t values (7, sqlerrm like '%vai de 0 a 100%', sqlerrm); end;
-- 8. faixa com mais pontos que o item
begin
  perform fn_tdr_doc_salvar_dados(PJ, 'pj2.criterios', '{"linhas":[{"grupo":"G","item":"1","descritivo":"x","faixas":[{"pct":100,"pontos":50,"rotulo":"a"}],"pontos":40}]}', 'Faixa acima do item.', null);
  c := fn_tdr_doc_conferir(PJ);
  insert into zz_t values (8, c::text like '%faixa com mais pontos%', left(c::text,300));
exception when others then insert into zz_t values (8, false, sqlerrm); end;
-- 9. PF segue igual (tabela padrão não acusa faixa)
begin
  perform fn_tdr_doc_migrar(E, 'pf_ci_produto', 'Adequação ao modelo oficial da UNESCO.', null);
  c := fn_tdr_doc_conferir(E);
  insert into zz_t values (9, c::text not like '%faixa com mais pontos%' and c::text like '%Nenhum produto%', 'PF ok');
exception when others then insert into zz_t values (9, false, sqlerrm); end;
raise exception 'RESULTADO %', (select json_agg(json_build_object('p',passo,'ok',ok,'d',left(detalhe,300)) order by passo) from zz_t);
end $teste$;
