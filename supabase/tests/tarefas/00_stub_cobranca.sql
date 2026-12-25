-- Mínimo do banco para testar 20261230_tarefa_cobranca_de_quem_age (corpos copiados de produção em 25/12/2026).
create role anon; create role authenticated; create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
create type status_tarefa as enum ('a_fazer','em_andamento','em_revisao','bloqueada','concluida','cancelada');
create table usuarios (id uuid primary key default gen_random_uuid(), nome_completo text, email text, perfil text, ativo boolean default true);
create table fornecedores (id uuid primary key default gen_random_uuid(), nome text);
create table tarefas (id uuid primary key default gen_random_uuid(), codigo text, titulo text, descricao text, status status_tarefa not null default 'a_fazer',
  criado_por uuid not null, dt_prazo date, dt_conclusao timestamptz, entidade_tipo varchar, ativo boolean not null default true, tipo text not null default 'outras', fornecedor_id uuid);
create table tarefa_participantes (tarefa_id uuid, usuario_id uuid, papel text);
create table tarefa_checklist (id uuid primary key default gen_random_uuid(), tarefa_id uuid, descricao text, concluida boolean not null default false,
  concluida_por uuid, concluida_em timestamptz, responsavel_usuario_id uuid, responsavel_fornecedor_id uuid, dt_prazo date);
create table tarefa_comentarios (id uuid primary key default gen_random_uuid(), tarefa_id uuid, autor_id uuid, autor_fornecedor_id uuid, corpo text,
  origem text not null default 'painel', checklist_id uuid, criado_em timestamptz default clock_timestamp());
create table tarefa_historico (id uuid primary key default gen_random_uuid(), tarefa_id uuid, autor_id uuid, tipo text, de text, para text, motivo text, criado_em timestamptz default clock_timestamp());
create table tarefa_email_fila (id uuid primary key default gen_random_uuid(), tarefa_id uuid, evento text, destinatarios uuid[], criado_em timestamptz default clock_timestamp());
create table avisos (usuario_id uuid, tipo text, titulo text);
create function fn_perfil_atual() returns text language sql stable as $$ select perfil from usuarios where id = auth.uid() and ativo $$;
create function fn_tarefa_pode_editar(p_id uuid) returns boolean language sql stable as $$
  select exists (select 1 from tarefas t where t.id = p_id and (t.criado_por = auth.uid() or fn_perfil_atual() = 'super_admin'
    or exists (select 1 from tarefa_participantes p where p.tarefa_id = t.id and p.usuario_id = auth.uid() and p.papel = 'responsavel'))) $$;
create function fn_pode_ver_tarefa(p_id uuid) returns boolean language sql stable as $$ select fn_tarefa_pode_editar(p_id) $$;
create function fn_tarefa_notificar(p_usuarios uuid[], p_tipo text, p_titulo text, p_msg text, p_tarefa_id uuid, p_excluir uuid) returns void language sql as $$
  insert into avisos select u, p_tipo, p_titulo from unnest(p_usuarios) u where u is not null and u is distinct from p_excluir $$;
create function fn_tarefa_alvo_comentario(p_tarefa_id uuid, p_checklist_id uuid default null) returns uuid[] language sql stable as $$
  select coalesce(array_agg(distinct uid) filter (where uid is not null), '{}'::uuid[]) from (
    select t.criado_por uid from tarefas t where t.id = p_tarefa_id
    union select tp.usuario_id from tarefa_participantes tp join tarefas t on t.id = tp.tarefa_id
     where tp.tarefa_id = p_tarefa_id and tp.papel = 'responsavel' and t.status in ('a_fazer', 'em_andamento', 'bloqueada')
    union select k.responsavel_usuario_id from tarefa_checklist k where k.tarefa_id = p_tarefa_id and (not k.concluida or k.id = p_checklist_id)) s $$;
