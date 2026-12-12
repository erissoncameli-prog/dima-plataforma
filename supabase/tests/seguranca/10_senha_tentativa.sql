-- Testes de fn_senha_tentativa (rodar.sh aplica stub + migração antes).
\set ON_ERROR_STOP 1
do $t$
declare
  a uuid := '00000000-0000-0000-0000-00000000000a';
  b uuid := '00000000-0000-0000-0000-00000000000b';
  c uuid := '00000000-0000-0000-0000-00000000000c';
  d uuid := '00000000-0000-0000-0000-00000000000d';
  r jsonb; i int;
begin
  -- o Auth grava bcrypt com prefixo $2a$
  insert into auth.users values
    (a, 'a@x', replace(extensions.crypt('Certa123', extensions.gen_salt('bf', 6)), '$2a$', '$2a$'), null),
    (b, 'b@x', extensions.crypt('Certa123', extensions.gen_salt('bf', 6)), now() + interval '1 day'),
    (c, 'c@x', '$argon2id$v=19$m=65536,t=3,p=4$abc$def', null);

  -- 1. senha certa
  r := public.fn_senha_tentativa(a, 'Certa123', 'teste');
  assert (r->>'ok')::boolean, '1: senha certa deveria passar: ' || r::text;
  assert (select origem from public.rem_tentativas_senha order by id desc limit 1) = 'teste', '1: origem gravada';
  -- tudo aqui roda numa transação só (now() igual): o acerto fica 1 min antes, como seria na vida real
  update public.rem_tentativas_senha set criado_em = criado_em - interval '1 minute' where sucesso;

  -- 2. senha errada x4: não bloqueia ainda
  for i in 1..4 loop
    r := public.fn_senha_tentativa(a, 'Errada' || i, 'teste');
    assert not (r->>'ok')::boolean, '2: errada';
    assert r->>'bloqueado_ate' is null, '2: ainda não bloqueia na tentativa ' || i;
  end loop;

  -- 3. 5º erro: já devolve até quando
  r := public.fn_senha_tentativa(a, 'Errada5', 'teste');
  assert not (r->>'ok')::boolean and r->>'bloqueado_ate' is not null, '3: 5º erro bloqueia: ' || r::text;

  -- 4. bloqueado: nem a senha certa passa, e a tentativa não é gravada
  i := (select count(*) from public.rem_tentativas_senha where usuario_id = a);
  r := public.fn_senha_tentativa(a, 'Certa123', 'teste');
  assert not (r->>'ok')::boolean and r->>'bloqueado_ate' is not null, '4: bloqueado recusa a certa';
  assert (select count(*) from public.rem_tentativas_senha where usuario_id = a) = i, '4: não grava no bloqueio';

  -- 5. conta banida não confirma (e não grava)
  r := public.fn_senha_tentativa(b, 'Certa123', 'teste');
  assert not (r->>'ok')::boolean and (r->>'banido')::boolean, '5: banida';
  assert not exists (select 1 from public.rem_tentativas_senha where usuario_id = b), '5: nada gravado';

  -- 6. hash que não é bcrypt: ok nulo, formato desconhecido, nada gravado
  r := public.fn_senha_tentativa(c, 'qualquer', 'teste');
  assert r->'ok' = 'null'::jsonb and r->>'formato' = 'desconhecido', '6: formato: ' || r::text;
  assert not exists (select 1 from public.rem_tentativas_senha where usuario_id = c), '6: nada gravado';

  -- 7. pessoa inexistente e nula
  r := public.fn_senha_tentativa(d, 'x', null);
  assert not (r->>'ok')::boolean, '7: inexistente';
  r := public.fn_senha_tentativa(null, 'x', null);
  assert not (r->>'ok')::boolean, '7: nula';

  -- 8. senha nula não passa nem quebra
  r := public.fn_senha_tentativa(c, null, null);
  update auth.users set banned_until = null where id = b;
  r := public.fn_senha_tentativa(b, null, null);
  assert not (r->>'ok')::boolean, '8: senha nula';

  -- 9. acerto zera a contagem (b: 1 erro acima, depois a certa, depois 4 erros = sem bloqueio)
  update public.rem_tentativas_senha set criado_em = criado_em - interval '2 minutes' where usuario_id = b;
  r := public.fn_senha_tentativa(b, 'Certa123', null);
  assert (r->>'ok')::boolean, '9: certa';
  update public.rem_tentativas_senha set criado_em = criado_em - interval '1 minute' where usuario_id = b and sucesso;
  for i in 1..4 loop r := public.fn_senha_tentativa(b, 'x', null); end loop;
  assert r->>'bloqueado_ate' is null, '9: acerto zerou a contagem';

  -- 10. prefixo $2y$/$2b$ também confere
  update auth.users set encrypted_password = regexp_replace(extensions.crypt('Outra456', extensions.gen_salt('bf', 6)), '^\$2a\$', '$2b$'), banned_until = null where id = c;
  r := public.fn_senha_tentativa(c, 'Outra456', null);
  assert (r->>'ok')::boolean, '10: $2y$';
  raise notice 'senha_tentativa: 10 casos ok';
end $t$;

-- 11. permissões: ninguém além do service_role executa
do $t$
begin
  assert not has_function_privilege('anon', 'public.fn_senha_tentativa(uuid,text,text)', 'execute'), '11: anon';
  assert not has_function_privilege('authenticated', 'public.fn_senha_tentativa(uuid,text,text)', 'execute'), '11: authenticated';
  assert has_function_privilege('service_role', 'public.fn_senha_tentativa(uuid,text,text)', 'execute'), '11: service_role';
  assert not has_function_privilege('authenticated', 'public.fn_rem_registrar_tentativa(uuid,boolean)', 'execute'), '11: registrar';
  raise notice 'permissões ok';
end $t$;
