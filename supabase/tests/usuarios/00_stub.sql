-- Stub mínimo para testar 20261229_usuario_alterar_email num Postgres LOCAL (não aplicar em produção).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema extensions;
create schema auth;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, updated_at timestamptz);
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid, provider text,
  identity_data jsonb, updated_at timestamptz);
-- auth.uid() lido de uma configuração, como no Supabase
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create type public.perfil_usuario as enum ('super_admin','coordenacao','tecnico','financeiro','consultor_externo','visualizador');
create table public.usuarios (id uuid primary key, nome_completo text, email text not null,
  perfil public.perfil_usuario, ativo boolean default true, atualizado_em timestamptz);
grant usage on schema public, auth to authenticated;
grant select on public.usuarios to authenticated;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'chefe@x.gov.br', now()),
  ('00000000-0000-0000-0000-000000000002', 'coord@x.gov.br', now()),
  ('00000000-0000-0000-0000-000000000003', 'silvia.errado@gmail.com', now()),
  ('00000000-0000-0000-0000-000000000004', 'outra@gmail.com', now()),
  ('00000000-0000-0000-0000-000000000005', 'ex@x.gov.br', now());
insert into auth.identities (user_id, provider, identity_data) values
  ('00000000-0000-0000-0000-000000000003', 'email', '{"email":"silvia.errado@gmail.com","sub":"00000000-0000-0000-0000-000000000003"}');
insert into public.usuarios (id, nome_completo, email, perfil, ativo) values
  ('00000000-0000-0000-0000-000000000001', 'Chefe',  'chefe@x.gov.br', 'super_admin', true),
  ('00000000-0000-0000-0000-000000000002', 'Coord',  'coord@x.gov.br', 'coordenacao', true),
  ('00000000-0000-0000-0000-000000000003', 'Silvia', 'silvia.errado@gmail.com', 'tecnico', true),
  ('00000000-0000-0000-0000-000000000004', 'Outra',  'outra@gmail.com', 'tecnico', true),
  ('00000000-0000-0000-0000-000000000005', 'Ex-admin', 'ex@x.gov.br', 'super_admin', false);
