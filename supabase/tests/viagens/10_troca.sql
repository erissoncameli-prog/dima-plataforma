-- Testes de 20261216_viagem_prestacao_troca.sql (local). Cada passo grava ok/detalhe.
create table zz (passo int, ok boolean, detalhe text);
grant all on zz to authenticated, service_role;

-- pessoas: 1 criador (técnico), 2 viajante, 3 financeiro com Viagens, 4 financeiro sem, 5 técnico de fora, 6 coordenação com Viagens
insert into usuarios values
 ('00000000-0000-0000-0000-000000000001','Criador','criador@x','tecnico',true),
 ('00000000-0000-0000-0000-000000000002','Viajante','viaj@x','tecnico',true),
 ('00000000-0000-0000-0000-000000000003','Fin','fin@x','financeiro',true),
 ('00000000-0000-0000-0000-000000000004','Fin2','fin2@x','financeiro',true),
 ('00000000-0000-0000-0000-000000000005','Fora','fora@x','tecnico',true),
 ('00000000-0000-0000-0000-000000000006','Coord','coord@x','coordenacao',true);
insert into usuario_permissoes values ('00000000-0000-0000-0000-000000000003','viagens',true),('00000000-0000-0000-0000-000000000006','viagens',true);

insert into viagem_protocolos values
 ('aaaaaaaa-0000-0000-0000-000000000001','VGM-1','em_prestacao','00000000-0000-0000-0000-000000000001'),
 ('aaaaaaaa-0000-0000-0000-000000000002','VGM-2','realizado','00000000-0000-0000-0000-000000000001');
insert into viagem_viajantes (id, protocolo_id, nome, email, relatorio_url, relatorio_nome, cartoes_embarque_urls) values
 ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','Viajante','viaj@x',
  'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/relatorio-1.pdf','errado.pdf',
  array['https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/embarque-1.png',
        'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/embarque-2.png',
        'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/embarque-3.pdf']),
 ('bbbbbbbb-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000002','Viajante','viaj@x',
  'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000002/viajante-bbbbbbbb-0000-0000-0000-000000000002/relatorio-1.pdf','ok.pdf',
  array['https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000002/viajante-bbbbbbbb-0000-0000-0000-000000000002/embarque-1.png']);
insert into storage.objects values
 ('viagens-arquivos','viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/relatorio-2.pdf'),
 ('viagens-arquivos','viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/embarque-9.jpg'),
 ('viagens-arquivos','viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/embarque-10.png'),
 ('viagens-arquivos','viagens/aaaaaaaa-0000-0000-0000-000000000002/viajante-bbbbbbbb-0000-0000-0000-000000000002/relatorio-2.pdf'),
 ('viagens-arquivos','outra/relatorio.pdf');

create function zz_tenta(p int, p_sql text, p_espera text) returns void language plpgsql as $$
begin
  execute p_sql;
  insert into zz values (p, p_espera is null, 'passou');
exception when others then
  insert into zz values (p, p_espera is not null and sqlerrm like p_espera || '%', sqlerrm);
end $$;
grant execute on function zz_tenta(int, text, text) to authenticated, service_role;

create function zz_base() returns text language sql immutable as $$ select 'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/' $$;
create function zz_v1() returns uuid language sql immutable as $$ select 'bbbbbbbb-0000-0000-0000-000000000001'::uuid $$;
grant execute on function zz_base() to authenticated, service_role;
grant execute on function zz_v1() to authenticated, service_role;

-- como o próprio viajante
set role authenticated;
set request.jwt.claim.role = 'authenticated';
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
-- 1. motivo curto
select zz_tenta(1, $q$select fn_viagem_prestacao_trocar(zz_v1(),'relatorio','trocar',null,zz_base()||'relatorio-2.pdf','certo.pdf','curto')$q$, 'VIAGEM_PRESTACAO_TROCA: escreva o motivo');
-- 2. arquivo fora da pasta do viajante
select zz_tenta(2, $q$select fn_viagem_prestacao_trocar(zz_v1(),'relatorio','trocar',null,'https://s/object/public/viagens-arquivos/outra/relatorio.pdf','x.pdf','anexei o relatório errado')$q$, 'VIAGEM_PRESTACAO_TROCA: o arquivo novo não está na pasta');
-- 3. arquivo que não está no armazenamento
select zz_tenta(3, $q$select fn_viagem_prestacao_trocar(zz_v1(),'relatorio','trocar',null,zz_base()||'relatorio-7.pdf','x.pdf','anexei o relatório errado')$q$, 'VIAGEM_PRESTACAO_TROCA: o arquivo novo não foi encontrado');
-- 4. relatório não se remove
select zz_tenta(4, $q$select fn_viagem_prestacao_trocar(zz_v1(),'relatorio','remover',null,null,null,'anexei o relatório errado')$q$, 'VIAGEM_PRESTACAO_TROCA: o relatório de viagem não pode ser retirado');
-- 5. troca do relatório pelo viajante: passa e registra
select zz_tenta(5, $q$select fn_viagem_prestacao_trocar(zz_v1(),'relatorio','trocar',null,zz_base()||'relatorio-2.pdf','certo.pdf','anexei o relatório de outra missão')$q$, null);
-- 6. troca do cartão 2 por outro
select zz_tenta(6, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','trocar',2,zz_base()||'embarque-9.jpg',null,'cartão da ida no lugar da volta')$q$, null);
-- 7. remover o cartão 1
select zz_tenta(7, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','remover',1,null,null,'cartão duplicado, mesma foto')$q$, null);
-- 8. índice fora da lista
select zz_tenta(8, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','remover',5,null,null,'cartão duplicado, mesma foto')$q$, 'VIAGEM_PRESTACAO_TROCA: cartão de embarque não encontrado');
-- 9. update direto substituindo o relatório é recusado
select zz_tenta(9, $q$update viagem_viajantes set relatorio_url = 'https://s/x/viagens-arquivos/y.pdf' where id = zz_v1()$q$, 'VIAGEM_PRESTACAO_TROCA: para trocar ou remover');
-- 10. update direto tirando um cartão é recusado
select zz_tenta(10, $q$update viagem_viajantes set cartoes_embarque_urls = cartoes_embarque_urls[1:1] where id = zz_v1()$q$, 'VIAGEM_PRESTACAO_TROCA: para trocar ou remover');
-- 11. update direto acrescentando cartão (envio da prestação) continua valendo, sem histórico
select zz_tenta(11, $q$update viagem_viajantes set cartoes_embarque_urls = cartoes_embarque_urls || (zz_base()||'embarque-10.png') where id = zz_v1()$q$, null);
-- 12. relatório para nulo é recusado
select zz_tenta(12, $q$update viagem_viajantes set relatorio_url = null where id = zz_v1()$q$, 'VIAGEM_PRESTACAO_TROCA: o relatório de viagem não pode ser retirado');
-- 13. protocolo realizado: a função recusa
select zz_tenta(13, $q$select fn_viagem_prestacao_trocar('bbbbbbbb-0000-0000-0000-000000000002','relatorio','trocar',null,'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000002/viajante-bbbbbbbb-0000-0000-0000-000000000002/relatorio-2.pdf','x.pdf','anexei o relatório errado')$q$, 'VIAGEM_PRESTACAO_VALIDADA');
-- 14. protocolo realizado: nem acrescentar cartão por fora
select zz_tenta(14, $q$update viagem_viajantes set cartoes_embarque_urls = cartoes_embarque_urls || 'novo'::text where id = 'bbbbbbbb-0000-0000-0000-000000000002'$q$, 'VIAGEM_PRESTACAO_VALIDADA');
-- 15. viajante vê o próprio viajante como trocável
insert into zz select 15, fn_viagem_prest_trocaveis('aaaaaaaa-0000-0000-0000-000000000001') = array['bbbbbbbb-0000-0000-0000-000000000001'::uuid], fn_viagem_prest_trocaveis('aaaaaaaa-0000-0000-0000-000000000001')::text;

-- técnico de fora
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
select zz_tenta(16, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','remover',1,null,null,'cartão duplicado, mesma foto')$q$, 'SEM_PERMISSAO');
insert into zz select 17, cardinality(fn_viagem_prest_trocaveis('aaaaaaaa-0000-0000-0000-000000000001')) = 0, 'fora não vê';
-- financeiro sem o módulo Viagens
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
select zz_tenta(18, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','remover',1,null,null,'cartão duplicado, mesma foto')$q$, 'SEM_PERMISSAO');
-- financeiro com o módulo
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
select zz_tenta(19, $q$select fn_viagem_prestacao_trocar(zz_v1(),'cartao','remover',1,null,null,'cartão duplicado, mesma foto')$q$, null);
-- criador do protocolo
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into zz select 20, cardinality(fn_viagem_prest_trocaveis('aaaaaaaa-0000-0000-0000-000000000001')) = 1, 'criador vê';

-- link público (service_role) reenviando o relatório: passa e fica no histórico
reset role;
set role service_role;
set request.jwt.claim.role = 'service_role';
set request.jwt.claim.sub = '';
select zz_tenta(21, $q$update viagem_viajantes set relatorio_url = 'https://s/object/public/viagens-arquivos/viagens/aaaaaaaa-0000-0000-0000-000000000001/viajante-bbbbbbbb-0000-0000-0000-000000000001/relatorio-3.pdf', relatorio_nome='pub.pdf' where id = zz_v1()$q$, null);
reset role;

-- conferências do histórico e do estado final
insert into zz select 22, count(*) = 1, string_agg(acao||':'||coalesce(nome_anterior,'')||'>'||coalesce(nome_novo,''), ',')
  from viagem_prestacao_trocas where tipo = 'relatorio' and origem = 'plataforma' and feito_por = '00000000-0000-0000-0000-000000000002';
insert into zz select 23, count(*) = 1, string_agg(arquivo_anterior||' > '||arquivo_novo, ',')
  from viagem_prestacao_trocas where tipo = 'cartao' and acao = 'trocar' and arquivo_anterior like '%embarque-2.png' and arquivo_novo like '%embarque-9.jpg';
insert into zz select 24, count(*) = 2, string_agg(arquivo_anterior||' por '||feito_por, ',')
  from viagem_prestacao_trocas where tipo = 'cartao' and acao = 'remover';
insert into zz select 25, count(*) = 1 and bool_and(feito_por is null), string_agg(motivo, ',')
  from viagem_prestacao_trocas where origem = 'link_publico';
insert into zz select 26, cartoes_embarque_urls[1] like '%embarque-3.pdf' and cartoes_embarque_urls[2] like '%embarque-10.png' and cardinality(cartoes_embarque_urls) = 2,
  array_to_string(cartoes_embarque_urls, ' | ') from viagem_viajantes where id = 'bbbbbbbb-0000-0000-0000-000000000001';
-- 27. a tela não grava no histórico
set role authenticated;
set request.jwt.claim.role = 'authenticated';
select zz_tenta(27, $q$insert into viagem_prestacao_trocas (protocolo_id, viajante_id, tipo, acao, arquivo_anterior, motivo) values (gen_random_uuid(), gen_random_uuid(), 'cartao', 'remover', 'x', 'yyyyyyyyyyy')$q$, 'permission denied');
reset role;

select passo, ok, left(detalhe, 160) as detalhe from zz order by passo;
select case when bool_and(ok) and count(*) = 27 then 'TODOS OS TESTES PASSARAM' else 'FALHOU' end from zz;
