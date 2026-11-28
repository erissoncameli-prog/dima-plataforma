-- Testes da migração 20261129_tdr_02_modelos.sql (Fase 2a), rodados no banco de produção DENTRO de uma transação
-- desfeita (begin; <este arquivo>; raise com o resultado ⇒ rollback). TDRs e usuários reais de 29/11/2026:
--   e802… = TDR 1.5.2-001 (PF, rascunho; elaboradora = ac688e9a, super_admin; responsável da atividade = 9cf02fdc, técnico)
--   25e3… = TDR 1.2.1-010 (PJ, rascunho);  0768a5c5 = coordenação
create table public.zz_teste_mod (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_mod to authenticated;

-- 1. catálogo: dois modelos publicados, seções do PF e do PJ
insert into zz_teste_mod select 1,
  (select count(*) from tdr_doc_modelos where situacao = 'publicado') = 2
  and (select count(*) from tdr_doc_secoes_modelo where modelo = 'pf_ci_produto') = 25
  and (select count(*) from tdr_doc_secoes_modelo where modelo = 'pj_bens') = 23
  and (select count(*) from tdrs where doc_modelo = 'provisorio') = 24,
  'pf=' || (select count(*) from tdr_doc_secoes_modelo where modelo = 'pf_ci_produto')
  || ' pj=' || (select count(*) from tdr_doc_secoes_modelo where modelo = 'pj_bens')
  || ' provisorio=' || (select count(*) from tdrs where doc_modelo = 'provisorio');

-- 2. modelo publicado não muda
do $$ begin
  update tdr_doc_secoes_modelo set titulo = 'x' where codigo = 'pf1.objeto';
  insert into zz_teste_mod values (2, false, 'passou');
exception when others then insert into zz_teste_mod values (2, sqlerrm like 'TDR_MODELO%', sqlerrm); end $$;

-- 3. o modelo do TDR não muda por UPDATE
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ begin
  update tdrs set doc_modelo = 'pf_ci_produto' where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_mod values (3, false, 'passou');
exception when others then insert into zz_teste_mod values (3, sqlerrm like 'TDR_MODELO%', sqlerrm); end $$;

-- 4. proposta pendente impede a passagem
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ begin perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"objeto_pt":"Objeto proposto pelo técnico."}', 'Proposta antes da passagem.', null);
exception when others then insert into zz_teste_mod values (4, false, 'proposta: ' || sqlerrm); end $$;
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ begin
  perform fn_tdr_doc_migrar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pf_ci_produto', 'Passar para o modelo oficial do edital.', null);
  insert into zz_teste_mod values (4, false, 'passou');
exception when others then insert into zz_teste_mod values (4, sqlerrm like 'PROPOSTAS_PENDENTES%', sqlerrm); end $$;
-- a elaboradora recusa a proposta (motivo) para liberar
do $$ begin
  perform fn_tdr_doc_decidir((select id from tdr_doc_propostas where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' and status = 'pendente'),
                             'recusar', 'O objeto atual já está aprovado pela equipe.');
exception when others then insert into zz_teste_mod values (4, false, 'recusa: ' || sqlerrm); end $$;

-- 5. modelo de outro tipo é recusado
do $$ begin
  perform fn_tdr_doc_migrar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pj_bens', 'Tentativa com o modelo errado.', null);
  insert into zz_teste_mod values (5, false, 'passou');
exception when others then insert into zz_teste_mod values (5, sqlerrm like 'TDR_MODELO%', sqlerrm); end $$;

-- 6. técnico (responsável da atividade, não edita direto) também não passa sem poder editar o TDR? (só registra)
-- 7. a elaboradora passa: revisão nova, texto do objeto/escopo levado, cadastro igual, modelo trocado
do $$ declare r jsonb; v_obj text; v_cont jsonb; v_antes text;
begin
  select objeto_pt into v_antes from tdrs where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  r := fn_tdr_doc_migrar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pf_ci_produto', 'Passar para o modelo oficial do edital.',
                         (select max(numero) from tdr_doc_revisoes where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1'));
  select conteudo into v_cont from tdr_doc_revisoes where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' order by numero desc limit 1;
  select objeto_pt into v_obj from tdrs where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1';
  insert into zz_teste_mod values (7,
    (r->>'ok')::boolean and (select doc_modelo from tdrs where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1') = 'pf_ci_produto'
    and v_cont->>'modelo' = 'pf_ci_produto'
    and fn_tdr_doc_texto(v_cont, 'pf1.objeto') = coalesce(v_antes, '') and v_obj is not distinct from v_antes
    and (select origem from tdr_doc_revisoes where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' order by numero desc limit 1) = 'importacao'
    and fn_tdr_doc_texto(v_cont, 'pf1.acompanhamento') like 'O acompanhamento será realizado%'
    and v_cont @? '$.secoes[*] ? (@.codigo == "pf1.criterios").dados.linhas[3]',
    r::text);
exception when others then insert into zz_teste_mod values (7, false, sqlerrm); end $$;

-- 8. passar de novo é recusado
do $$ begin
  perform fn_tdr_doc_migrar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', 'pf_ci_produto', 'Passar para o modelo oficial do edital.', null);
  insert into zz_teste_mod values (8, false, 'passou');
exception when others then insert into zz_teste_mod values (8, sqlerrm like 'TDR_MODELO%', sqlerrm); end $$;

-- 9. conferência do PF: sem produtos, quadro sem local; critérios padrão somam 100 (não aparece)
do $$ declare c jsonb := fn_tdr_doc_conferir('e802640a-75d0-4d92-8849-2f8c45ed9dd1');
begin
  insert into zz_teste_mod values (9,
    c::text like '%Nenhum produto cadastrado%' and c::text like '%Local(is) de execução%' and c::text not like '%critérios soma%',
    c::text);
end $$;

-- 10. edição direta pelo nome antigo do campo vai para a seção nova; quadro e dados ficam
do $$ declare r jsonb; v_cont jsonb;
begin
  r := fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"escopo_pt":"Necessidade descrita no modelo oficial."}',
                         'Texto da necessidade da consultoria.', null);
  select conteudo into v_cont from tdr_doc_revisoes where tdr_id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1' order by numero desc limit 1;
  insert into zz_teste_mod values (10, (r->>'direta')::boolean
    and fn_tdr_doc_texto(v_cont, 'pf1.necessidade') = 'Necessidade descrita no modelo oficial.'
    and (select escopo_pt from tdrs where id = 'e802640a-75d0-4d92-8849-2f8c45ed9dd1') = 'Necessidade descrita no modelo oficial.'
    and v_cont->>'modelo' = 'pf_ci_produto'
    and v_cont @? '$.secoes[*] ? (@.codigo == "pf1.quadro").dados.modalidade',
    r::text);
exception when others then insert into zz_teste_mod values (10, false, sqlerrm); end $$;

-- 11. quadro não aceita proposta de texto (é formulário, Fase 2b)
do $$ begin
  perform fn_tdr_doc_salvar('e802640a-75d0-4d92-8849-2f8c45ed9dd1', '{"pf1.quadro":"x"}', 'Tentativa no quadro.', null);
  insert into zz_teste_mod values (11, false, 'passou');
exception when others then insert into zz_teste_mod values (11, sqlerrm like '%quadro ou tabela%', sqlerrm); end $$;

-- 12. leitura para a tela
do $$ declare h jsonb := fn_tdr_doc_historico('e802640a-75d0-4d92-8849-2f8c45ed9dd1');
begin
  insert into zz_teste_mod values (12,
    (h->'modelo_info'->>'oficial')::boolean and jsonb_array_length(h->'modelo') = 25 and jsonb_array_length(h->'modelos_destino') = 0
    and (h->'pode'->>'migrar')::boolean = false and jsonb_typeof(h->'conferencia') = 'array'
    and h @? '$.modelo[*] ? (@.codigo == "pf1.edital" && @.texto_padrao != null)',
    (h->'modelo_info')::text || ' pode=' || (h->'pode')::text);
end $$;

-- 13. técnico sem vínculo com o TDR PJ não passa; a coordenação passa e o que não tem lugar vai para o escopo
select set_config('request.jwt.claims', '{"sub":"9cf02fdc-b99d-435e-8605-e8a562531b58","role":"authenticated"}', true);
do $$ begin
  perform fn_tdr_doc_migrar('25e3e565-fbfe-488e-a269-8fdf9d7476ca', 'pj_bens', 'Passar para o convite de licitação.', null);
  insert into zz_teste_mod values (13, false, 'técnico passou');
exception when others then insert into zz_teste_mod values (13, true, 'técnico: ' || sqlerrm); end $$;
select set_config('request.jwt.claims', '{"sub":"0768a5c5-b0a5-4dbe-a6a0-97cbbabfd5f9","role":"authenticated"}', true);
do $$ declare r jsonb; c jsonb; v_cont jsonb; v_sobra boolean;
begin
  select exists (select 1 from jsonb_array_elements(conteudo->'secoes') s
                  where s->>'codigo' not in ('objeto','escopo') and coalesce(btrim(s->>'texto'), '') <> '') into v_sobra
    from tdr_doc_revisoes where tdr_id = '25e3e565-fbfe-488e-a269-8fdf9d7476ca' order by numero desc limit 1;
  r := fn_tdr_doc_migrar('25e3e565-fbfe-488e-a269-8fdf9d7476ca', 'pj_bens', 'Passar para o convite de licitação.', null);
  c := fn_tdr_doc_conferir('25e3e565-fbfe-488e-a269-8fdf9d7476ca');
  select conteudo into v_cont from tdr_doc_revisoes where tdr_id = '25e3e565-fbfe-488e-a269-8fdf9d7476ca' order by numero desc limit 1;
  insert into zz_teste_mod values (13 + 1,
    (r->>'sobra')::boolean = v_sobra and c::text like '%Nenhum lote cadastrado%'
    and (not v_sobra or fn_tdr_doc_texto(v_cont, 'pj1.escopo') like '%[Trazido do modelo antigo — revisar]%')
    and v_cont @? '$.secoes[*] ? (@.codigo == "pj1.riscos").dados.linhas[3]',
    r::text || ' sobra=' || v_sobra || ' conf=' || c::text);
exception when others then insert into zz_teste_mod values (14, false, sqlerrm); end $$;

-- 15. TDR PF novo nasce no modelo oficial
select set_config('request.jwt.claims', '{"sub":"ac688e9a-369e-4ec9-8c6f-2dd35348ed79","role":"authenticated"}', true);
do $$ declare v_id uuid; v_cont jsonb;
begin
  insert into tdrs (atividade_id, numero, tipo, status, valor_brl, valor_usd, objeto_pt, criado_por, elaborador_id)
  values ('45d8da44-29b5-417c-b067-5a360e1b81e5', 'ZZ-TESTE-PF', 'PF', 'rascunho', 0.05, 0.01, 'Objeto do teste.',
          'ac688e9a-369e-4ec9-8c6f-2dd35348ed79', 'ac688e9a-369e-4ec9-8c6f-2dd35348ed79')
  returning id into v_id;
  select conteudo into v_cont from tdr_doc_revisoes where tdr_id = v_id and numero = 1;
  insert into zz_teste_mod values (15,
    (select doc_modelo from tdrs where id = v_id) = 'pf_ci_produto' and v_cont->>'modelo' = 'pf_ci_produto'
    and fn_tdr_doc_texto(v_cont, 'pf1.objeto') = 'Objeto do teste.',
    coalesce(v_cont::text, 'sem revisão'));
exception when others then insert into zz_teste_mod values (15, false, sqlerrm); end $$;

-- 16. privilégios
reset role;
insert into zz_teste_mod values (16,
  has_function_privilege('authenticated', 'public.fn_tdr_doc_migrar(uuid,text,text,integer)', 'execute')
  and not has_function_privilege('anon', 'public.fn_tdr_doc_migrar(uuid,text,text,integer)', 'execute')
  and not has_function_privilege('anon', 'public.fn_tdr_doc_conferir(uuid)', 'execute')
  and not has_table_privilege('authenticated', 'public.tdr_doc_modelos', 'insert')
  and not has_table_privilege('anon', 'public.tdr_doc_modelos', 'select'), 'privilégios');
