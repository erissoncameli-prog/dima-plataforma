-- Stub mínimo para testar a migração 20261224_seg_senha_tentativa num Postgres LOCAL (não aplicar em produção).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema extensions;
create extension pgcrypto schema extensions;
create schema auth;
create table auth.users (id uuid primary key, email text, encrypted_password text, banned_until timestamptz);
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- como em 20261003_rem_03_cadeia_aprovacao
create table public.rem_tentativas_senha (
  id bigserial primary key, usuario_id uuid not null, sucesso boolean not null,
  criado_em timestamptz not null default now());
create function public.fn_rem_senha_bloqueada_ate(p_usuario_id uuid)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  with ult_ok as (
    select coalesce(max(criado_em), '-infinity'::timestamptz) as t
      from public.rem_tentativas_senha where usuario_id = p_usuario_id and sucesso
  ), falhas as (
    select criado_em from public.rem_tentativas_senha, ult_ok
     where usuario_id = p_usuario_id and not sucesso
       and criado_em > ult_ok.t and criado_em > now() - interval '30 minutes'
  )
  select case when (select count(*) from falhas) >= 5
              then (select max(criado_em) from falhas) + interval '30 minutes' end
$$;
create function public.fn_rem_registrar_tentativa(p_usuario_id uuid, p_sucesso boolean)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.rem_tentativas_senha (usuario_id, sucesso) values (p_usuario_id, p_sucesso)
$$;

-- como em 20261127_acessos_e_retorno_senha (só a tabela; a função vem de 20261127_acessos_e_b_senha_comparacao)
create table public.usuario_senhas_historico (
  id bigserial primary key, usuario_id uuid not null, hash text not null,
  criado_em timestamptz not null default now());
