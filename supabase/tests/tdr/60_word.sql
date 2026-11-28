-- Testes das migrações 20261129_tdr_05_word.sql e _05b_download.sql (Fase 3), rodados no banco de produção dentro de um bloco
-- DO que termina com raise exception (tudo desfeito; os objetos de armazenamento inseridos aqui somem junto).
--   E = e802… TDR 1.5.2-001 (PF, rascunho; elaboradora ac688e9a; técnico responsável 9cf02fdc)
--   U = 530b… TDR 1.6.2-001 (PF, em revisão UNESCO, modelo provisório);  0768a5c5 = coordenação
-- Resultado de 29/11/2026: 6 de 6 (o 6 achou o erro do download da Fase 1, corrigido na _05b).
do $teste$
declare r jsonb; E constant uuid := 'e802640a-75d0-4d92-8849-2f8c45ed9dd1'; U constant uuid := '530b8502-e206-4d82-b985-65e6a3e0d12b'; sha text := repeat('a',64); v jsonb;
begin
create table public.zz_t (passo int, ok boolean, detalhe text);
grant all on public.zz_t to authenticated;
insert into storage.objects (bucket_id, name, metadata) values
 ('tdrs-arquivos', 'tdr-'||E||'/doc/t1.docx', '{"eTag":"\"e1\"","size":100}'),
 ('tdrs-arquivos', 'tdr-'||E||'/doc/t2.docx', '{"eTag":"\"e2\"","size":100}'),
 ('tdrs-arquivos', 'tdr-'||U||'/doc/u1.docx', '{"eTag":"\"u1\"","size":100}');
perform set_config('role', 'authenticated', true);
perform set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
perform fn_tdr_doc_migrar(E, 'pf_ci_produto', 'Adequação ao modelo oficial da UNESCO.', null);
-- 1. elaboradora: Word vira revisão direta (texto + quadro) e comentários (seção inexistente ⇒ documento todo)
begin
  r := fn_tdr_doc_importar(E, 'upload', 'tdr-'||E||'/doc/t1.docx', 'TDR.docx', sha, 100, 2,
        '{"pf1.contexto":"Contexto escrito no Word."}', '{"pf1.quadro":{"area_atuacao":"Comunicação","local":"Rio Branco","duracao_dias":"180"}}',
        '[{"secao":"pf1.objeto","autor":"Fulana","texto":"Revisar o objeto."},{"secao":"inexistente","autor":"","texto":"Geral."}]', 'Fulana', 'Revisão feita no Word pela elaboradora.');
  v := (select conteudo from tdr_doc_revisoes where tdr_id=E order by numero desc limit 1);
  insert into zz_t values (1, (r->>'direta')::boolean and jsonb_array_length(r->'propostas')=2 and (r->>'comentarios')::int=2
     and fn_tdr_doc_texto(v,'pf1.contexto')='Contexto escrito no Word.' and (select area_atuacao_pt from tdrs where id=E)='Comunicação'
     and exists(select 1 from tdr_doc_comentarios where tdr_id=E and secao is null and texto like '[Comentário no Word] Geral.')
     and exists(select 1 from tdr_doc_arquivos where id=(r->>'arquivo_id')::uuid and tipo='upload' and etag='"e1"'), r::text);
exception when others then insert into zz_t values (1, false, sqlerrm); end;
-- 2. técnico: vira proposta origem 'arquivo' com o autor do Word
perform set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
begin
  r := fn_tdr_doc_importar(E, 'upload', 'tdr-'||E||'/doc/t2.docx', 'TDR-tec.docx', sha, 100, null,
        '{"pf1.motivos":"Motivos vindos do Word."}', '{}', '[]', 'Beltrano', 'Sugestões do técnico feitas no Word.');
  insert into zz_t values (2, not (r->>'direta')::boolean and exists(select 1 from tdr_doc_propostas where tdr_id=E and status='pendente' and origem='arquivo' and autor_externo='Beltrano' and arquivo_id is not null), r::text);
exception when others then insert into zz_t values (2, false, sqlerrm); end;
-- 3. caminho fora da pasta do TDR
begin perform fn_tdr_doc_importar(E, 'upload', 'outro/x.docx', 'x.docx', sha, 1, null, '{}', '{}', '[]', null, 'Tentativa de caminho errado.'); insert into zz_t values (3,false,'passou');
exception when others then insert into zz_t values (3, sqlerrm like '%caminho%', sqlerrm); end;
-- 4. técnico não registra retorno da UNESCO
begin perform fn_tdr_doc_importar(U, 'unesco', 'tdr-'||U||'/doc/u1.docx', 'u.docx', sha, 1, null, '{"objeto":"x"}', '{}', '[]', null, 'Tentativa de retorno UNESCO.'); insert into zz_t values (4,false,'passou');
exception when others then insert into zz_t values (4, sqlerrm like '%coordenação%' or sqlerrm like '%sem acesso%', sqlerrm); end;
-- 5. coordenação registra o retorno da UNESCO e pode decidir (o texto é da UNESCO)
perform set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
begin
  r := fn_tdr_doc_importar(U, 'unesco', 'tdr-'||U||'/doc/u1.docx', 'Retorno UNESCO.docx', sha, 100, null,
        '{"objeto":"Objeto ajustado pela UNESCO."}', '{}', '[{"secao":"objeto","autor":"UNESCO Brasília","texto":"Ajustar a redação."}]', 'UNESCO Brasília', 'Retorno da UNESCO por e-mail em 29/11.');
  v := fn_tdr_doc_historico(U);
  r := r || jsonb_build_object('dec', fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id=U and status='pendente' and origem='unesco'), 'aceitar', null));
  insert into zz_t values (5, r->'dec'->>'status'='aceita' and v @? '$.propostas[*] ? (@.origem == "unesco" && @.pode_decidir == true)', r::text);
exception when others then insert into zz_t values (5, false, sqlerrm); end;
-- 6. download registrado por quem vê
perform set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
begin
  perform fn_tdr_doc_arquivo(E, 'download', 'gerado:TDR-1.5.2-001-rev3.docx', 'TDR-1.5.2-001-rev3.docx', sha, 1000, 'Gerado na plataforma (não guardado).');
  insert into zz_t values (6, exists(select 1 from tdr_doc_arquivos where tdr_id=E and tipo='download'), 'ok');
exception when others then insert into zz_t values (6, false, sqlerrm); end;
raise exception 'RESULTADO %', (select json_agg(json_build_object('p',passo,'ok',ok,'d',left(detalhe,300)) order by passo) from zz_t);
end $teste$;
