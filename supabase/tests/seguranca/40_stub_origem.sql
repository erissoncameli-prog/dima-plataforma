-- Stub mínimo para testar a migração 20261225_seg_pedidos_por_origem num Postgres LOCAL (não aplicar em produção).
-- Roda depois de 00_stub.sql (papéis, pgcrypto, auth.users) e de 30_senha_ja_usada.sql.
create schema cron;
create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text);
create function cron.schedule(p_nome text, p_quando text, p_cmd text) returns bigint language sql as
  $$ insert into cron.job (jobname, schedule, command) values (p_nome, p_quando, p_cmd) returning jobid $$;

create type public.idioma as enum ('pt','en','es');
create table public.usuarios (id uuid primary key, nome_completo text, email text, perfil text, ativo boolean default true,
  bloqueado_inatividade_em timestamptz, idioma_pref public.idioma);
create table public.notificacoes (id bigserial primary key, usuario_id uuid, tipo text, titulo text, mensagem text, link text,
  lida boolean, criado_em timestamptz);
create table public.usuario_pedidos_acesso (id uuid primary key default gen_random_uuid(), usuario_id uuid, tipo text, status text,
  modulo text, criado_em timestamptz default now());
create table public.acesso_notificacoes (id bigserial primary key, enviado_em timestamptz, tentativas int default 0, erro text);

-- como em 20261126_acessos_a_estrutura
create table public.acesso_regras (id boolean primary key default true check (id), dias_carencia int not null default 3);
insert into public.acesso_regras (id) values (true);
create function public.fn_acesso_avisar(p_usuario uuid, p_tipo text, p_titulo text, p_msg text, p_link text)
returns void language sql security definer set search_path to 'public' as
  $$ insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link, lida, criado_em) values (p_usuario, p_tipo, p_titulo, p_msg, p_link, false, now()) $$;
create function public.fn_acesso_avisar_admins(p_tipo text, p_titulo text, p_msg text, p_link text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in select id from public.usuarios where perfil = 'super_admin' and ativo loop
    perform public.fn_acesso_avisar(r.id, p_tipo, p_titulo, p_msg, p_link);
  end loop;
end $$;

-- como em 20261127_acessos_e_retorno_senha (tabela) e o fim de fn_auditoria_acessos (âncora da troca)
create table public.acesso_links (
  id uuid primary key default gen_random_uuid(), usuario_id uuid not null references public.usuarios(id),
  finalidade text not null check (finalidade in ('senha','retorno','negado')), token_hash text unique,
  dados jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(),
  expira_em timestamptz, usado_em timestamptz, cancelado_em timestamptz);
create function public.fn_auditoria_acessos()
returns table(severidade text, titulo text, descricao text, recomendacao text,
              referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path to 'public' as $function$
  select 'critico', 'Acessos: menos de 2 super_admins ativos', 'x', 'x', 'usuarios', null::uuid, 'Super Admin'
    from usuarios where perfil = 'super_admin' and ativo
  having count(*) < 2
  union all
  select 'baixo', 'Acessos: e-mail não enviado',
         count(*) || ' aviso(s)', 'Confira', 'acesso_notificacoes', null::uuid, 'Fila de e-mail de acesso'
    from acesso_notificacoes where enviado_em is null and tentativas >= 5
  having count(*) > 0
$function$;
