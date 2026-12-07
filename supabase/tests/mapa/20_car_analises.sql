-- Testes da migração 20261202_car_analises.sql (+ o bloco de acerto da Matriz da _b). Rodar no banco DENTRO de
-- uma transação desfeita, ANTES da carga real (em produção a tabela já tem os 853 registros; o passo 2 e o 3
-- então conferem só o que esta tabela acrescenta):
--   begin; <migração>; <este arquivo>; select * from zz_teste_car order by passo; rollback;
-- Usa entregas reais (aprovadas) do contrato 4500554190 P4 e 4500554319 P4 (mesmo dia; a do 4190 foi criada antes)
-- e do 4500571706 P2, e escolhe sozinho um super_admin ativo.
create table public.zz_teste_car (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_car to authenticated;
create table public.zz_teste_car_ids as
  select (select id from usuarios where ativo and perfil = 'super_admin' order by nome_completo limit 1) as adm,
         '4467cf76-faba-4d7c-a19d-34020e23787d'::uuid as e_paulo,
         '37743619-ad13-4189-951d-2156ce57ee9f'::uuid as e_ana,
         '6e6be8e3-00b9-46e5-ab72-c4a1318bbaf0'::uuid as e_israel;
grant all on public.zz_teste_car_ids to authenticated;

-- imóveis de teste: X analisado por Paulo e por Ana (conta para Paulo), Y só por Ana, Z por Israel, W só priorizado
insert into car_analises (cod_imovel, entrega_id, tipo, resultado, documento)
select v.cod, v.e, v.tipo, v.res, v.doc from zz_teste_car_ids i, lateral (values
  ('AC-1200401-0000000000000000000000000000000A', i.e_paulo,  'analise', 'notificacao', 'N1'),
  ('AC-1200401-0000000000000000000000000000000A', i.e_ana,    'analise', 'analisado',   null),
  ('AC-1200401-0000000000000000000000000000000B', i.e_ana,    'analise', 'analisado',   null),
  ('AC-1200401-0000000000000000000000000000000C', i.e_israel, 'analise', 'rat',         'RAT 01/2026'),
  ('AC-1200401-0000000000000000000000000000000D', i.e_ana,    'priorizacao', null,      null)) as v(cod, e, tipo, res, doc);

-- 1. anon não executa as funções
insert into zz_teste_car select 1, not has_function_privilege('anon', 'public.fn_car_analises_mapa(text)', 'execute')
  and not has_function_privilege('anon', 'public.fn_car_analises_registrar(uuid, jsonb)', 'execute'), 'anon sem EXECUTE';
-- 2. imóvel analisado em duas entregas conta uma vez, para a aprovada primeiro
insert into zz_teste_car select 2,
  (select contado from vw_car_analises_contagem c join car_analises a on a.id = c.id
    where a.cod_imovel like '%000A' and a.entrega_id = (select e_paulo from zz_teste_car_ids))
  and not (select contado from vw_car_analises_contagem c join car_analises a on a.id = c.id
    where a.cod_imovel like '%000A' and a.entrega_id = (select e_ana from zz_teste_car_ids)),
  'mesmo imóvel em dois produtos: soma só no primeiro';
-- 3. priorização não conta
insert into zz_teste_car select 3, not exists (select 1 from vw_car_analises_contagem c join car_analises a on a.id = c.id where a.cod_imovel like '%000D'),
  'priorização fora da contagem';
-- 4. imutável
do $$ begin
  begin update car_analises set documento = 'x' where cod_imovel like '%000D';
        insert into zz_teste_car values (4, false, 'alterou');
  exception when others then insert into zz_teste_car values (4, sqlerrm like 'CAR_ANALISE_IMUTAVEL%', sqlerrm); end;
end $$;
-- 5. sem login não lê nem registra
do $$ begin
  begin perform * from fn_car_analises_mapa(); insert into zz_teste_car values (5, false, 'leu sem login');
  exception when others then insert into zz_teste_car values (5, sqlerrm like 'CAR_ANALISE_SEM_ACESSO%', sqlerrm); end;
end $$;

-- id do imóvel B guardado antes de trocar de papel (a tabela não tem leitura direta para o cliente)
alter table public.zz_teste_car_ids add column id_b uuid;
update public.zz_teste_car_ids set id_b = (select id from car_analises where cod_imovel like '%000B');
insert into zz_teste_car select 10, not has_table_privilege('authenticated', 'public.car_analises', 'select'), 'cliente não lê a tabela direto';

set local role authenticated;
do $$ declare a uuid; begin select adm into a from zz_teste_car_ids; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); end $$;

-- 6. super_admin lê; o imóvel A diz em que produto conta
insert into zz_teste_car select 6, (select contado_em_contrato from fn_car_analises_mapa('ac-1200401-0000000000000000000000000000000a')
                                     where contrato_numero = '4500554319') = '4500554190', 'contado_em aponta o produto que soma';
-- 7. registrar ignora o que já existe e normaliza o código (entrega aprovada: exige motivo desde 20261218)
insert into zz_teste_car select 7, (r->>'registrados') = '1' and (r->>'ja_existiam') = '1', r::text
  from (select fn_car_analises_registrar((select e_israel from zz_teste_car_ids),
          '[{"cod_imovel":"ac-1200401-0000000000000000000000000000000e","resultado":"rat"},{"cod_imovel":"AC-1200401-0000000000000000000000000000000C","resultado":"rat"}]',
          'Teste: entrega já aprovada, a lista muda com motivo') r) x;
-- 8. código inválido é recusado
do $$ begin
  begin perform fn_car_analises_registrar((select e_israel from zz_teste_car_ids), '[{"cod_imovel":"AC-123"}]', 'Teste de código inválido');
        insert into zz_teste_car values (8, false, 'aceitou código inválido');
  exception when others then insert into zz_teste_car values (8, sqlerrm like 'CAR_ANALISE: código%', sqlerrm); end;
end $$;
-- 9. desativar exige motivo e tira da contagem
do $$ declare v uuid; begin
  select id_b into v from zz_teste_car_ids;
  begin perform fn_car_analises_desativar(v, 'curto'); insert into zz_teste_car values (9, false, 'aceitou motivo curto');
  exception when others then perform fn_car_analises_desativar(v, 'Código lançado por engano no relatório'); end;
end $$;
reset role;
insert into zz_teste_car select 9, not exists (select 1 from vw_car_analises_contagem c join zz_teste_car_ids i on c.id = i.id_b),
  'motivo curto recusado; desativado sai da contagem';
