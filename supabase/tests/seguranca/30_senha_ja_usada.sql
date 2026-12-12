-- Testes de fn_senha_ja_usada (regra "não repetir senha já usada" da conta-acesso).
-- Regressão: a 1ª versão (20261127_acessos_e_retorno_senha) trocava $2a$ por $2b$ antes do crypt; o pgcrypto
-- só calcula bcrypt com $2a$ (com $2b$ devolve outra coisa), então nunca achava repetição. Conferido em
-- produção em 12/12/2026: crypt com $2a$ = true, com $2b$ = false. A versão de 20261127_acessos_e_b normaliza
-- para $2a$ e é a que vale.
-- rodar.sh aplica o stub, a tabela do histórico (abaixo) e a migração _e_b antes deste arquivo.
\set ON_ERROR_STOP 1
do $t$
declare
  u uuid := '00000000-0000-0000-0000-0000000000e1';
  v uuid := '00000000-0000-0000-0000-0000000000e2';
  i int;
begin
  -- o pgcrypto daqui é o mesmo comportamento de produção
  assert (select extensions.crypt('x', h) = h from (select extensions.crypt('x', extensions.gen_salt('bf', 4)) h) s),
    '0: crypt com $2a$ deveria conferir';
  assert not (select extensions.crypt('x', replace(h, '$2a$', '$2b$')) = replace(h, '$2a$', '$2b$')
                from (select extensions.crypt('x', extensions.gen_salt('bf', 4)) h) s),
    '0: com $2b$ o pgcrypto não calcula bcrypt (se passar a calcular, a normalização segue certa)';

  -- histórico: 13 senhas, a mais antiga (Antiga01) fica fora das 12 últimas
  for i in 1..13 loop
    insert into public.usuario_senhas_historico (usuario_id, hash, criado_em)
    values (u, extensions.crypt('Antiga' || lpad(i::text, 2, '0'), extensions.gen_salt('bf', 4)),
            now() - make_interval(days => 100 - i));
  end loop;
  -- uma gravada com prefixo $2b$ (mesmo algoritmo, outro rótulo) também tem de ser achada
  update public.usuario_senhas_historico set hash = regexp_replace(hash, '^\$2a\$', '$2b$')
   where usuario_id = u and hash = (select hash from public.usuario_senhas_historico
                                     where usuario_id = u order by criado_em desc limit 1 offset 3);
  -- senha atual no Auth ($2a$), fora do histórico
  insert into auth.users (id, email, encrypted_password)
  values (u, 'u@x', extensions.crypt('Atual123', extensions.gen_salt('bf', 4))),
         (v, 'v@x', '$argon2id$v=19$m=65536,t=3,p=4$abc$def');

  -- 1. senha atual ⇒ true
  assert public.fn_senha_ja_usada(u, 'Atual123'), '1: senha atual deveria contar como usada';
  -- 2. uma das 12 últimas ⇒ true (a mais recente, uma do meio e a 12ª)
  assert public.fn_senha_ja_usada(u, 'Antiga13'), '2: a mais recente do histórico';
  assert public.fn_senha_ja_usada(u, 'Antiga07'), '2: uma do meio do histórico';
  assert public.fn_senha_ja_usada(u, 'Antiga02'), '2: a 12ª mais recente';
  -- 3. gravada como $2b$ ⇒ true (é a Antiga10, 4ª mais recente)
  assert public.fn_senha_ja_usada(u, 'Antiga10'), '3: hash $2b$ do histórico';
  -- 4. senha nova ⇒ false
  assert not public.fn_senha_ja_usada(u, 'Nova12345'), '4: senha nova não é repetida';
  -- 5. a 13ª (fora das 12 últimas) ⇒ false
  assert not public.fn_senha_ja_usada(u, 'Antiga01'), '5: fora das 12 últimas não conta';
  -- 6. diferença de maiúscula ⇒ false
  assert not public.fn_senha_ja_usada(u, 'atual123'), '6: maiúscula importa';
  -- 7. pessoa sem histórico e com hash que não é bcrypt ⇒ false, sem erro
  assert not public.fn_senha_ja_usada(v, 'Atual123'), '7: sem bcrypt';
  assert not coalesce(public.fn_senha_ja_usada(null, 'Atual123'), false), '7: pessoa nula';

  -- 8. cliente nenhum executa
  assert not has_function_privilege('anon', 'public.fn_senha_ja_usada(uuid,text)', 'execute'), '8: anon';
  assert not has_function_privilege('authenticated', 'public.fn_senha_ja_usada(uuid,text)', 'execute'), '8: authenticated';

  raise notice 'fn_senha_ja_usada: 8 casos ok';
end $t$;
