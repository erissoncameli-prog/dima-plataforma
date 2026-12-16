-- Testes de fn_usuario_alterar_email (rodar depois de 00_stub.sql e da migração).
\set silvia '00000000-0000-0000-0000-000000000003'

-- função não é executável pelo anon
do $$ begin
  if has_function_privilege('anon', 'public.fn_usuario_alterar_email(uuid,text)', 'execute') then
    raise exception 'FALHOU: anon executa a função'; end if;
  if not has_function_privilege('authenticated', 'public.fn_usuario_alterar_email(uuid,text)', 'execute') then
    raise exception 'FALHOU: authenticated não executa a função'; end if;
end $$;

create function pg_temp.espera_erro(p_quem text, p_uid uuid, p_email text, p_codigo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_quem, ''), false);
  begin
    perform public.fn_usuario_alterar_email(p_uid, p_email);
  exception when others then
    if sqlerrm like p_codigo || '%' then return; end if;
    raise exception 'FALHOU: esperava % e veio %', p_codigo, sqlerrm;
  end;
  raise exception 'FALHOU: esperava % e passou', p_codigo;
end $$;

-- 1. sem login, coordenação e super_admin inativo: recusados
select pg_temp.espera_erro(null, :'silvia', 'silviauszacki@gmail.com', 'EMAIL_SO_SUPER_ADMIN');
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000002', :'silvia', 'silviauszacki@gmail.com', 'EMAIL_SO_SUPER_ADMIN');
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000005', :'silvia', 'silviauszacki@gmail.com', 'EMAIL_SO_SUPER_ADMIN');
-- 2. e-mail inválido, vazio e já usado por outra conta (maiúsculas não enganam)
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000001', :'silvia', 'sem-arroba', 'EMAIL_INVALIDO');
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000001', :'silvia', '', 'EMAIL_INVALIDO');
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000001', :'silvia', ' Outra@Gmail.com ', 'EMAIL_EM_USO');
-- 3. usuário inexistente
select pg_temp.espera_erro('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000f', 'a@b.com', 'USUARIO_NAO_ENCONTRADO');

-- nada mudou até aqui
do $$ begin
  if (select email from auth.users where id = '00000000-0000-0000-0000-000000000003') <> 'silvia.errado@gmail.com' then
    raise exception 'FALHOU: auth.users mudou numa recusa'; end if;
end $$;

-- 4. super_admin troca: login, identidade e cadastro mudam juntos (normalizado)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
do $$
declare r jsonb;
begin
  r := public.fn_usuario_alterar_email('00000000-0000-0000-0000-000000000003', '  SilviaUszacki@Gmail.com ');
  if not (r->>'alterado')::boolean then raise exception 'FALHOU: não alterou'; end if;
  if (select email from auth.users where id = '00000000-0000-0000-0000-000000000003') <> 'silviauszacki@gmail.com' then
    raise exception 'FALHOU: auth.users'; end if;
  if (select identity_data->>'email' from auth.identities where user_id = '00000000-0000-0000-0000-000000000003') <> 'silviauszacki@gmail.com' then
    raise exception 'FALHOU: auth.identities'; end if;
  if (select identity_data->>'sub' from auth.identities where user_id = '00000000-0000-0000-0000-000000000003') is null then
    raise exception 'FALHOU: identidade perdeu outros campos'; end if;
  if (select email from public.usuarios where id = '00000000-0000-0000-0000-000000000003') <> 'silviauszacki@gmail.com' then
    raise exception 'FALHOU: usuarios'; end if;
  -- 5. repetir o mesmo e-mail não altera nada
  r := public.fn_usuario_alterar_email('00000000-0000-0000-0000-000000000003', 'silviauszacki@gmail.com');
  if (r->>'alterado')::boolean then raise exception 'FALHOU: alterou sem mudança'; end if;
end $$;

\echo 'OK: 10_alterar_email (8 casos)'
