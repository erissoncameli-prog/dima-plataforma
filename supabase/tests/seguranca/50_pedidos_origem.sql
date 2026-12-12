-- Testes de fn_acesso_origem_registrar e do disjuntor (rodar.sh aplica stubs + migrações antes). Achado C21.
\set ON_ERROR_STOP 1
do $t$
declare
  ha text := repeat('a', 64); hb text := repeat('b', 64); hc text := repeat('c', 64);
  r jsonb; i int; n int;
begin
  insert into public.usuarios (id, nome_completo, email, perfil) values
    ('00000000-0000-0000-0000-000000000001', 'Admin Um', 'adm1@x.br', 'super_admin'),
    ('00000000-0000-0000-0000-000000000002', 'Admin Dois', 'adm2@x.br', 'super_admin');

  -- 1. regras novas com os padrões
  assert (select pedidos_origem_hora from public.acesso_regras) = 10, '1: limite por origem = 10';
  assert (select disjuntor_hora from public.acesso_regras) = 300, '1: disjuntor = 300';

  -- 2. 10 pedidos da mesma origem passam; o 11º e o 12º não; só a 1ª recusa fica gravada
  for i in 1..10 loop
    r := public.fn_acesso_origem_registrar(ha, 'cf', 'senha');
    assert (r->>'ok')::boolean, '2: pedido ' || i || ' deveria passar: ' || r::text;
  end loop;
  r := public.fn_acesso_origem_registrar(ha, 'cf', 'retorno');
  assert not (r->>'ok')::boolean and r->>'motivo' = 'origem', '2: 11º recusado: ' || r::text;
  r := public.fn_acesso_origem_registrar(ha, 'cf', 'senha');
  assert not (r->>'ok')::boolean, '2: 12º recusado';
  assert (select count(*) from public.acesso_pedidos_origem where origem_hash = ha and not recusado) = 10, '2: 10 aceitos';
  assert (select count(*) from public.acesso_pedidos_origem where origem_hash = ha and recusado) = 1, '2: só 1 recusa gravada';

  -- 3. outra origem não é afetada (o teto deixou de ser geral)
  r := public.fn_acesso_origem_registrar(hb, 'cf', 'senha');
  assert (r->>'ok')::boolean, '3: outra origem passa';

  -- 4. pedidos de mais de 1 hora não contam
  update public.acesso_pedidos_origem set criado_em = now() - interval '61 minutes' where origem_hash = ha;
  r := public.fn_acesso_origem_registrar(ha, 'cf', 'senha');
  assert (r->>'ok')::boolean, '4: depois de 1 hora, a origem volta a pedir';

  -- 5. resumo inválido ⇒ sem origem: só o disjuntor conta; fonte desconhecida vira 'xff'
  for i in 1..15 loop
    r := public.fn_acesso_origem_registrar('não é hash', 'cf', 'senha');
    assert (r->>'ok')::boolean, '5: sem origem passa (só disjuntor): ' || i;
  end loop;
  assert (select count(*) from public.acesso_pedidos_origem where origem_hash is null and fonte = 'nenhuma') = 15, '5: fonte nenhuma';
  r := public.fn_acesso_origem_registrar(hc, 'inventada', 'outra');
  assert (select fonte || '/' || acao from public.acesso_pedidos_origem where origem_hash = hc) = 'xff/senha', '5: normaliza fonte e ação';

  -- 6. retenção: o resumo some depois de 24 horas, a linha fica
  update public.acesso_pedidos_origem set criado_em = now() - interval '25 hours' where origem_hash = hb;
  n := public.fn_acesso_origem_retencao();
  assert n = 1, '6: 1 resumo apagado, veio ' || n;
  assert not exists (select 1 from public.acesso_pedidos_origem where origem_hash = hb), '6: sem resumo velho';

  -- 7. linha com mais de 30 dias é reaproveitada (nada se apaga, a tabela não cresce)
  update public.acesso_pedidos_origem set criado_em = now() - interval '31 days'
   where id in (select id from public.acesso_pedidos_origem where origem_hash is null order by id limit 3);
  n := (select count(*) from public.acesso_pedidos_origem);
  for i in 1..3 loop r := public.fn_acesso_origem_registrar(hb, 'cf', 'senha'); end loop;
  assert (select count(*) from public.acesso_pedidos_origem) = n, '7: reaproveitou, total igual';
  assert not exists (select 1 from public.acesso_pedidos_origem where criado_em < now() - interval '30 days'), '7: nada com mais de 30 dias';
  raise notice 'origem: casos 1-7 ok';
end $t$;

-- 8. disjuntor dos pedidos: avisa os 2 super_admins uma vez por hora, sem silenciar
do $t$
declare r jsonb; i int; n int;
begin
  update public.acesso_regras set disjuntor_hora = 50;
  n := (select count(*) from public.acesso_pedidos_origem where not recusado and criado_em > now() - interval '1 hour');
  for i in 1..(50 - n) loop
    r := public.fn_acesso_origem_registrar(md5(i::text) || md5('x' || i), 'cf', 'senha');
    assert (r->>'ok')::boolean, '8: abaixo do disjuntor passa: ' || i || ' ' || r::text;
  end loop;
  r := public.fn_acesso_origem_registrar(repeat('d', 64), 'cf', 'senha');
  assert not (r->>'ok')::boolean and r->>'motivo' = 'disjuntor', '8: disjuntor: ' || r::text;
  r := public.fn_acesso_origem_registrar(repeat('e', 64), 'cf', 'senha');
  assert (select count(*) from public.acesso_disjuntor_acionamentos) = 1, '8: um acionamento por hora';
  assert (select count(*) from public.notificacoes where titulo = 'Recuperação de senha: disjuntor ligado') = 2, '8: 2 super_admins avisados uma vez';
  assert (select motivo from public.acesso_disjuntor_acionamentos) = 'pedidos', '8: motivo';
  assert not exists (select 1 from public.acesso_pedidos_origem where origem_hash in (repeat('d', 64), repeat('e', 64))), '8: disjuntor não grava linha';
  -- volta ao normal
  update public.acesso_regras set disjuntor_hora = 300;
  update public.acesso_disjuntor_acionamentos set criado_em = now() - interval '2 hours';
  r := public.fn_acesso_origem_registrar(repeat('d', 64), 'cf', 'senha');
  assert (r->>'ok')::boolean, '8: disjuntor maior volta a aceitar';
  raise notice 'origem: disjuntor ok';
end $t$;

-- 9. fn_senha_pedir / fn_retorno_pedir: o teto antigo de 100 sumiu; 3 por conta continua; disjuntor de links avisa
do $t$
declare r jsonb; i int; u uuid := '00000000-0000-0000-0000-0000000000a1'; s uuid := '00000000-0000-0000-0000-0000000000a2';
  outro uuid := '00000000-0000-0000-0000-0000000000a3';
begin
  insert into public.usuarios (id, nome_completo, email, perfil, ativo, bloqueado_inatividade_em) values
    (u, 'Pessoa Ativa', 'ativa@x.br', 'tecnico', true, null),
    (s, 'Pessoa Suspensa', 'suspensa@x.br', 'tecnico', true, now() - interval '20 days'),
    (outro, 'Outra', 'outra@x.br', 'tecnico', true, null);
  -- 150 links na última hora (de outras contas): antes, travava tudo a partir de 100
  insert into public.acesso_links (usuario_id, finalidade, dados) select outro, 'negado', '{}' from generate_series(1, 150);
  r := public.fn_senha_pedir('Ativa@X.br', repeat('1', 64));
  assert r->>'enviar' = 'senha', '9: com 150 links na hora, a pessoa ainda recebe: ' || r::text;
  r := public.fn_retorno_pedir('suspensa@x.br', 'preciso voltar', repeat('2', 64));
  assert r->>'enviar' = 'retorno', '9: retorno também: ' || r::text;
  -- 3 por conta/hora continua
  r := public.fn_senha_pedir('ativa@x.br', repeat('3', 64));
  r := public.fn_senha_pedir('ativa@x.br', repeat('4', 64));
  assert r->>'enviar' = 'senha', '9: 3º da conta passa';
  r := public.fn_senha_pedir('ativa@x.br', repeat('5', 64));
  assert r = '{}'::jsonb, '9: 4º da conta recusado';
  -- disjuntor de links: 300 na hora ⇒ recusa e avisa (uma vez)
  delete from public.acesso_disjuntor_acionamentos;  -- (só no teste local)
  delete from public.notificacoes;
  insert into public.acesso_links (usuario_id, finalidade, dados) select outro, 'negado', '{}' from generate_series(1, 150);
  r := public.fn_retorno_pedir('suspensa@x.br', 'outra vez', repeat('6', 64));
  assert r = '{}'::jsonb, '9: disjuntor de links recusa';
  r := public.fn_senha_pedir('ativa@x.br', repeat('7', 64));
  assert (select count(*) from public.acesso_disjuntor_acionamentos where motivo = 'links') = 1, '9: acionamento de links';
  assert (select count(*) from public.notificacoes) = 2, '9: avisou os 2 super_admins uma vez';
  raise notice 'senha_pedir/retorno_pedir ok';
end $t$;

-- 10. Auditor: disjuntor, origem acima do limite e origem sem cf-connecting-ip
do $t$
declare n int;
begin
  select count(*) into n from public.fn_auditoria_acessos() a
   where a.titulo in ('Acessos: recuperação de senha travada pelo disjuntor',
                      'Acessos: pedidos de nova senha acima do limite por origem',
                      'Acessos: origem dos pedidos de senha sem o cabeçalho da Cloudflare');
  assert n = 3, '10: 3 itens do auditor, vieram ' || n;
  assert exists (select 1 from public.fn_auditoria_acessos() a where a.titulo = 'Acessos: recuperação de senha travada pelo disjuntor' and a.severidade = 'alto'), '10: alto';
  raise notice 'auditor ok';
end $t$;

-- 11. permissões: ninguém além do service_role; tabelas fechadas
do $t$
begin
  assert not has_function_privilege('anon', 'public.fn_acesso_origem_registrar(text,text,text)', 'execute'), '11: anon';
  assert not has_function_privilege('authenticated', 'public.fn_acesso_origem_registrar(text,text,text)', 'execute'), '11: authenticated';
  assert has_function_privilege('service_role', 'public.fn_acesso_origem_registrar(text,text,text)', 'execute'), '11: service_role';
  assert not has_function_privilege('authenticated', 'public.fn_acesso_origem_retencao()', 'execute'), '11: retencao';
  assert not has_function_privilege('authenticated', 'public.fn_acesso_origem_gravar(text,text,text,boolean)', 'execute'), '11: gravar';
  assert not has_function_privilege('authenticated', 'public.fn_acesso_disjuntor_acionar(text,int,int)', 'execute'), '11: acionar';
  assert not has_function_privilege('anon', 'public.fn_acesso_disjuntor_acionar(text,int,int)', 'execute'), '11: acionar anon';
  assert not has_table_privilege('authenticated', 'public.acesso_pedidos_origem', 'select'), '11: tabela';
  assert not has_table_privilege('anon', 'public.acesso_disjuntor_acionamentos', 'select'), '11: tabela disjuntor';
  assert (select count(*) from cron.job where jobname = 'acesso-origem-retencao') = 1, '11: cron';
  raise notice 'permissões ok';
end $t$;
