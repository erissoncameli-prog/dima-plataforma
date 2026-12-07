-- Stub mínimo para testar 20261216_viagem_prestacao_troca.sql num Postgres LOCAL (não aplicar em produção).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claim.role', true), '') $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to authenticated, service_role;

create schema storage;
create table storage.objects (bucket_id text, name text);
grant usage on schema storage to authenticated, service_role;

create type public.perfil_usuario as enum ('super_admin','coordenacao','tecnico','financeiro','consultor_externo','visualizador');
create table public.usuarios (id uuid primary key, nome_completo text, email text, perfil public.perfil_usuario, ativo boolean default true);
create table public.usuario_permissoes (usuario_id uuid, modulo text, ativo boolean default true);
create function public.fn_usuario_modulo(p_uid uuid, p_modulo text) returns boolean language sql stable as $$
  select exists (select 1 from public.usuarios u where u.id = p_uid and u.ativo
    and (u.perfil = 'super_admin' or exists (select 1 from public.usuario_permissoes p
         where p.usuario_id = u.id and p.modulo = p_modulo and p.ativo))) $$;
create function public.fn_viagem_pode(p_protocolo uuid, p_acao text) returns boolean language sql stable as $$ select true $$;

create table public.viagem_protocolos (id uuid primary key, numero text, situacao varchar, criado_por uuid);
create table public.viagem_viajantes (
  id uuid primary key, protocolo_id uuid, nome text, email text,
  relatorio_url text, relatorio_nome text, relatorio_data timestamptz,
  cartoes_embarque_urls text[], atualizado_em timestamptz);
create function public.fn_viagem_dev_usuario_viajante(p_viajante uuid) returns uuid language sql stable as $$
  select u.id from public.viagem_viajantes v join public.usuarios u on u.ativo and lower(u.email) = lower(v.email)
   where v.id = p_viajante limit 1 $$;
