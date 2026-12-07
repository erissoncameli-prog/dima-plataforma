-- Testes da migração 20261218_car_matriz_calculada.sql. Rodar no banco DENTRO de uma transação desfeita:
--   begin; <migração>; <este arquivo>; select * from zz_teste_carm order by passo; rollback;
-- Usa entregas reais aprovadas: 4500554190 P4 (Paulo), 4500554319 P4 (Ana), 4500571706 P2 (Israel) e
-- 4500571659 P3 (o lançamento de 5 CARs sem lista, 07/12/2026). Escolhe sozinho um super_admin ativo.
create table public.zz_teste_carm (passo int, ok boolean, detalhe text);
grant all on public.zz_teste_carm to authenticated;
create table public.zz_teste_carm_ids as
  select (select id from usuarios where ativo and perfil = 'super_admin' order by nome_completo limit 1) as adm,
         (select id from usuarios u where ativo and perfil = 'visualizador'
             and not exists (select 1 from atividade_responsaveis ar where ar.usuario_id = u.id and ar.ativo)
             and not exists (select 1 from produto_conferentes c where c.usuario_id = u.id and c.ativo)
           order by nome_completo limit 1) as vis,
         '4467cf76-faba-4d7c-a19d-34020e23787d'::uuid as e_paulo,
         '37743619-ad13-4189-951d-2156ce57ee9f'::uuid as e_ana,
         '6e6be8e3-00b9-46e5-ab72-c4a1318bbaf0'::uuid as e_israel,
         '09ac6e94-87c8-40fd-92ec-cf5837533235'::uuid as e_659,
         (select id from matriz_itens where calculo = 'car_imoveis_unicos') as item,
         (select id from contratos_produtos_entregas where situacao = 'em_analise' order by criado_em limit 1) as e_aval;
grant all on public.zz_teste_carm_ids to authenticated;

create or replace function pg_temp.total() returns numeric language sql security definer as $$
  select realizado_confirmado from vw_matriz_progresso where id = (select item from zz_teste_carm_ids) $$;
create or replace function pg_temp.contrib(p uuid) returns text language sql security definer as $$
  select coalesce((select status || ':' || valor from produto_matriz_contribuicao
                    where produto_id = p and matriz_item_id = (select item from zz_teste_carm_ids) and status <> 'rejeitado'
                    order by (status in ('confirmado','pendente')) desc, criado_em desc limit 1), 'nenhuma') $$;

-- 1. indicador marcado como calculado
insert into zz_teste_carm select 1, (select item from zz_teste_carm_ids) is not null, 'indicador CAR com calculo = car_imoveis_unicos';
-- 2. total da Matriz = imóveis únicos contados; o lançamento sem lista deixou de contar
insert into zz_teste_carm select 2,
  pg_temp.total() = (select count(*) from vw_car_analises_contagem where contado)
  and pg_temp.contrib((select e_659 from zz_teste_carm_ids)) like 'cancelado:%',
  'total ' || pg_temp.total() || ' = únicos ' || (select count(*) from vw_car_analises_contagem where contado)
  || '; 4500571659 P3 = ' || pg_temp.contrib((select e_659 from zz_teste_carm_ids));
-- 3. ninguém digita o valor do indicador calculado (nem o dono do banco sem a chave)
do $$ begin
  begin
    update produto_matriz_contribuicao set valor = valor + 1
     where matriz_item_id = (select item from zz_teste_carm_ids) and status = 'confirmado';
    insert into zz_teste_carm values (3, false, 'alterou o valor calculado');
  exception when others then insert into zz_teste_carm values (3, sqlerrm like 'MATRIZ_CALCULADO%', sqlerrm); end;
end $$;
-- 4. anon não executa; cliente não lê as tabelas novas
insert into zz_teste_carm select 4,
  not has_function_privilege('anon', 'public.fn_car_entrega_imoveis(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.fn_car_equivalencia_decidir(text,text,text,text,numeric,numeric,numeric)', 'execute')
  and not has_function_privilege('authenticated', 'public.fn_car_matriz_sincronizar()', 'execute')
  and not has_table_privilege('authenticated', 'public.car_equivalencias', 'select')
  and not has_table_privilege('authenticated', 'public.car_imoveis_contorno', 'select'),
  'anon sem EXECUTE; cliente sem leitura direta';

alter table public.zz_teste_carm_ids add column t0 numeric;
update public.zz_teste_carm_ids set t0 = pg_temp.total();

set local role authenticated;
do $$ declare a uuid; begin select adm into a from zz_teste_carm_ids; perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true); end $$;

-- 5. entrega aprovada: incluir sem motivo é recusado
do $$ begin
  begin perform fn_car_analises_registrar((select e_israel from zz_teste_carm_ids),
          '[{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01","resultado":"rat"}]', null);
        insert into zz_teste_carm values (5, false, 'incluiu sem motivo');
  exception when others then insert into zz_teste_carm values (5, sqlerrm like 'CAR_ANALISE: a entrega já passou%', sqlerrm); end;
end $$;
-- 6. com motivo: imóvel novo soma 1 na entrega e na Matriz, sozinho
select fn_car_analises_registrar((select e_israel from zz_teste_carm_ids),
  '[{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01","resultado":"rat"}]', 'Imóvel faltava na lista do relatório (teste)');
insert into zz_teste_carm select 6, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 1
  and pg_temp.contrib((select e_israel from zz_teste_carm_ids)) = 'confirmado:16',
  'total ' || pg_temp.total() || '; Israel ' || pg_temp.contrib((select e_israel from zz_teste_carm_ids));
-- 7. o mesmo imóvel numa entrega aprovada depois não soma de novo
select fn_car_analises_registrar((select e_659 from zz_teste_carm_ids),
  '[{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01","resultado":"analisado"}]', 'Teste: mesmo imóvel em outro produto');
insert into zz_teste_carm select 7, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 1
  and (select x->>'estado' from jsonb_array_elements(fn_car_entrega_imoveis((select e_659 from zz_teste_carm_ids))->'imoveis') x
        where x->>'cod' like '%FF01') = 'ja_contado'
  and (select x->'contado_em'->>'contrato' from jsonb_array_elements(fn_car_entrega_imoveis((select e_659 from zz_teste_carm_ids))->'imoveis') x
        where x->>'cod' like '%FF01') = '4500571706',
  'total ' || pg_temp.total() || '; aparece "já contado em 4500571706"';
-- 8. dois códigos do mesmo terreno: "mesmo imóvel" conta 1; "imóveis diferentes" conta 2
select fn_car_analises_registrar((select e_659 from zz_teste_carm_ids),
  '[{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF02"}]', 'Teste: cadastro sobreposto ao FF01');
insert into zz_teste_carm select 8, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 2, 'antes da decisão: ' || pg_temp.total();
select fn_car_equivalencia_decidir('AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF02', 'AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01',
  'mesmo_imovel', 'Desenhos 96% sobrepostos (teste)', 96, 10, 10.4);
insert into zz_teste_carm select 9, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 1
  and pg_temp.contrib((select e_659 from zz_teste_carm_ids)) like 'cancelado:%',
  'mesmo imóvel: total ' || pg_temp.total() || '; P3 ' || pg_temp.contrib((select e_659 from zz_teste_carm_ids));
select fn_car_equivalencia_decidir('AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01', 'AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF02',
  'distintos', 'Revisto: são lotes vizinhos (teste)');
insert into zz_teste_carm select 10, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 2
  and pg_temp.contrib((select e_659 from zz_teste_carm_ids)) = 'confirmado:1',
  'distintos: total ' || pg_temp.total() || '; P3 ' || pg_temp.contrib((select e_659 from zz_teste_carm_ids));
-- 11. retirar exige motivo e devolve a conta
do $$ declare v uuid; begin
  select (x->>'id')::uuid into v from jsonb_array_elements(fn_car_entrega_imoveis((select e_659 from zz_teste_carm_ids))->'imoveis') x
   where x->>'cod' like '%FF02';
  perform fn_car_analises_desativar(v, 'Lançado por engano no teste');
end $$;
insert into zz_teste_carm select 11, pg_temp.total() = (select t0 from zz_teste_carm_ids) + 1, 'depois de retirar: ' || pg_temp.total();
-- 12. entrega em avaliação: previsão pendente (só se houver alguma em avaliação)
do $$ declare v uuid; begin
  select e_aval into v from zz_teste_carm_ids;
  if v is null then insert into zz_teste_carm values (12, null, 'nenhuma entrega em avaliação: passo pulado'); return; end if;
  perform fn_car_analises_registrar(v, '[{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF03"},{"cod_imovel":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01"}]', null);
  insert into zz_teste_carm select 12, pg_temp.contrib(v) = 'pendente:1' and pg_temp.total() = (select t0 from zz_teste_carm_ids) + 1,
    'em avaliação: ' || pg_temp.contrib(v) || ' (1 novo, 1 já contado); total ' || pg_temp.total();
end $$;
-- 13. contorno: retângulo fora do Brasil é ignorado
insert into zz_teste_carm select 13, fn_car_contornos_gravar(
  '[{"cod":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01","encontrado":true,"bbox":[-68.1,-10.1,-68.0,-10.0],"area_ha":10},
    {"cod":"AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF02","encontrado":true,"bbox":[10,10,11,11]}]') = 1, 'só o contorno válido gravou';

-- 14. quem não avalia nem coordena não registra nem decide
do $$ declare v uuid; begin
  select vis into v from zz_teste_carm_ids;
  if v is null then insert into zz_teste_carm values (14, null, 'sem usuário visualizador: passo pulado'); return; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, true);
  begin perform fn_car_equivalencia_decidir('AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF01', 'AC-1200401-FFFFFFFFFFFFFFFFFFFFFFFFFFFFFF02', 'distintos', 'tentativa sem permissão');
        insert into zz_teste_carm values (14, false, 'visualizador decidiu');
  exception when others then insert into zz_teste_carm values (14, sqlerrm like 'CAR_EQUIVALENCIA_SEM_PERMISSAO%', sqlerrm); end;
end $$;
reset role;
