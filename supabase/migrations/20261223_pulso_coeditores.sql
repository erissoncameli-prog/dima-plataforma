-- Pulso da Equipe: coeditores do ciclo (pedido do dono, 10/12/2026).
-- Quem criou o ciclo (ou o super_admin) indica até 5 pessoas ativas da plataforma que passam a
-- poder o mesmo que o criador, com as mesmas travas: editar ciclo e perguntas até a 1ª resposta,
-- projetar o QR, encerrar/reabrir, ver o resultado (com a supressão de sempre) e exportar.
-- Só o criador (ou o super_admin) inclui ou tira coeditores. Nada se apaga: tirar = ativo=false,
-- com quem e quando; incluir de novo = linha nova. Sem policy nem grant: tudo por RPC.
-- O tipo de aviso 'pulso_coeditor' e o ROPA (TRAT-002) estão no _sql_editor; sem ele o aviso sai
-- como 'tarefa_observador'.

create table if not exists public.pulso_ciclo_editores (
  id            uuid primary key default gen_random_uuid(),
  ciclo_id      uuid not null references public.pulso_ciclos(id),
  usuario_id    uuid not null references public.usuarios(id),
  ativo         boolean not null default true,
  incluido_por  uuid references public.usuarios(id),
  incluido_em   timestamptz not null default now(),
  removido_por  uuid references public.usuarios(id),
  removido_em   timestamptz
);
create unique index if not exists uq_pulso_editor_ativo
  on public.pulso_ciclo_editores (ciclo_id, usuario_id) where ativo;
create index if not exists ix_pulso_editor_usuario
  on public.pulso_ciclo_editores (usuario_id) where ativo;
alter table public.pulso_ciclo_editores enable row level security;
revoke all on public.pulso_ciclo_editores from anon, authenticated, public;
comment on table public.pulso_ciclo_editores is
  'Pulso: coeditores do ciclo. Escrita só por fn_pulso_editores_salvar; leitura por fn_pulso_editores.';

-- ── Regras de acesso ────────────────────────────────────────────────────
create or replace function public.fn_pulso_coeditor(c public.pulso_ciclos) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_pulso_usuario_ativo() and exists (
    select 1 from public.pulso_ciclo_editores e
     where e.ciclo_id = c.id and e.usuario_id = auth.uid() and e.ativo), false)
$$;
revoke execute on function public.fn_pulso_coeditor(public.pulso_ciclos) from public, anon, authenticated;

-- criador ou coeditor: edita (com as travas de cada função), encerra/reabre, vê o resultado
create or replace function public.fn_pulso_dono(c public.pulso_ciclos) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_pulso_usuario_ativo()
    and (c.criado_por = auth.uid() or public.fn_pulso_coeditor(c)), false)
$$;
revoke execute on function public.fn_pulso_dono(public.pulso_ciclos) from public, anon, authenticated;

create or replace function public.fn_pulso_pode_ver(c public.pulso_ciclos) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_pulso_usuario_ativo()
    and (c.criado_por = auth.uid() or public.fn_pulso_coeditor(c) or public.fn_pulso_gestor()), false)
$$;
revoke execute on function public.fn_pulso_pode_ver(public.pulso_ciclos) from public, anon, authenticated;

-- quem inclui/tira coeditores: o criador ou o super_admin
create or replace function public.fn_pulso_pode_gerir_editores(c public.pulso_ciclos) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_pulso_usuario_ativo() and (c.criado_por = auth.uid()
    or exists (select 1 from public.usuarios u where u.id = auth.uid() and u.ativo and u.perfil = 'super_admin')), false)
$$;
revoke execute on function public.fn_pulso_pode_gerir_editores(public.pulso_ciclos) from public, anon, authenticated;

-- ── Leitura ─────────────────────────────────────────────────────────────
create or replace function public.fn_pulso_editores(p_ciclo uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.pulso_ciclos;
begin
  select * into c from public.pulso_ciclos where id = p_ciclo;
  if not found then raise exception 'pulso:ciclo_inexistente'; end if;
  if not public.fn_pulso_pode_ver(c) then raise exception 'pulso:sem_permissao'; end if;
  return jsonb_build_object(
    'pode_gerir', public.fn_pulso_pode_gerir_editores(c),
    'criador', jsonb_build_object('id', c.criado_por,
                 'nome', (select u.nome_completo from public.usuarios u where u.id = c.criado_por)),
    'maximo', 5,
    'editores', coalesce((
      select jsonb_agg(jsonb_build_object(
               'usuario_id', e.usuario_id, 'nome', u.nome_completo, 'usuario_ativo', u.ativo,
               'incluido_em', e.incluido_em,
               'incluido_por', (select p.nome_completo from public.usuarios p where p.id = e.incluido_por))
             order by u.nome_completo)
        from public.pulso_ciclo_editores e join public.usuarios u on u.id = e.usuario_id
       where e.ciclo_id = p_ciclo and e.ativo), '[]'::jsonb));
end $$;
revoke execute on function public.fn_pulso_editores(uuid) from public, anon;
grant execute on function public.fn_pulso_editores(uuid) to authenticated;

-- ── Escrita: a lista final de coeditores ────────────────────────────────
create or replace function public.fn_pulso_editores_salvar(p_ciclo uuid, p_usuarios uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c       public.pulso_ciclos;
  v_lista uuid[] := array(select distinct x from unnest(coalesce(p_usuarios, '{}'::uuid[])) x where x is not null);
  v_tipo  text;
  v_novos uuid[];
begin
  select * into c from public.pulso_ciclos where id = p_ciclo for update;
  if not found then raise exception 'pulso:ciclo_inexistente'; end if;
  if not public.fn_pulso_pode_gerir_editores(c) then raise exception 'pulso:sem_permissao'; end if;
  if cardinality(v_lista) > 5 then raise exception 'pulso:editores_limite'; end if;
  if c.criado_por = any(v_lista) then raise exception 'pulso:editor_criador'; end if;
  if exists (select 1 from unnest(v_lista) x
              where not exists (select 1 from public.usuarios u where u.id = x and u.ativo)) then
    raise exception 'pulso:editor_inativo';
  end if;

  -- tira quem saiu da lista (a linha fica, com quem e quando)
  update public.pulso_ciclo_editores
     set ativo = false, removido_por = auth.uid(), removido_em = now()
   where ciclo_id = p_ciclo and ativo and not (usuario_id = any(v_lista));

  -- inclui quem é novo
  v_novos := array(select x from unnest(v_lista) x
                    where not exists (select 1 from public.pulso_ciclo_editores e
                                       where e.ciclo_id = p_ciclo and e.usuario_id = x and e.ativo));
  insert into public.pulso_ciclo_editores (ciclo_id, usuario_id, incluido_por)
  select p_ciclo, x, auth.uid() from unnest(v_novos) x;

  -- aviso no sino para quem entrou (menos quem fez)
  if cardinality(v_novos) > 0 and to_regclass('public.notificacoes') is not null then
    v_tipo := case when exists (select 1 from pg_constraint where conname = 'notificacoes_tipo_check'
                                  and pg_get_constraintdef(oid) like '%''pulso_coeditor''%')
                   then 'pulso_coeditor' else 'tarefa_observador' end;
    insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
    select x, v_tipo, 'Pulso: você é coeditor(a) de "' || left(c.titulo, 80) || '"',
           (select u.nome_completo from public.usuarios u where u.id = auth.uid())
             || ' deu a você acesso para editar este ciclo do Pulso da Equipe.',
           false, 'pulso.html?ciclo=' || c.id, 'pulso_ciclo', c.id
      from unnest(v_novos) x where x is distinct from auth.uid();
  end if;

  return public.fn_pulso_editores(p_ciclo);
end $$;
revoke execute on function public.fn_pulso_editores_salvar(uuid, uuid[]) from public, anon;
grant execute on function public.fn_pulso_editores_salvar(uuid, uuid[]) to authenticated;

-- ── Lista de ciclos: "meu" passa a incluir o coeditor ───────────────────
create or replace function public.fn_pulso_ciclos()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.fn_pulso_usuario_ativo() then raise exception 'pulso:sem_permissao'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'criado_em' desc) from (
      select jsonb_build_object(
        'id', c.id, 'titulo', c.titulo, 'token', c.token, 'status', c.status,
        'aberto', public.fn_pulso_aberto(c),
        'aceita_convidados', c.aceita_convidados, 'limite_convidados', c.limite_convidados,
        'fecha_em', c.fecha_em, 'criado_em', c.criado_em,
        'meu', public.fn_pulso_dono(c),
        'criador', c.criado_por = auth.uid(),
        'coeditor', c.criado_por is distinct from auth.uid() and public.fn_pulso_coeditor(c),
        'n_editores', (select count(*) from public.pulso_ciclo_editores e where e.ciclo_id = c.id and e.ativo),
        'autor', (select u.nome_completo from public.usuarios u where u.id = c.criado_por),
        'n_perguntas', jsonb_array_length(c.perguntas),
        'n_respostas', p.n, 'n_cadastrados', p.cad, 'n_convidados', p.conv,
        'ultima_resposta', (select max(dia) from public.pulso_respostas_v2 where ciclo_id = c.id),
        'n_exportacoes', (select count(*) from public.pulso_exportacoes where ciclo_id = c.id),
        'indices', case when p.n >= 5 then (
            select jsonb_build_object('comprometimento', mt->'comprometimento', 'sintonia', mt->'sintonia', 'enps', mt->'enps')
            from public.fn_pulso_metricas(c.id, null) mt) end
      ) x
      from public.pulso_ciclos c
      cross join lateral (
        select count(*) n, count(usuario_id) cad, count(*) - count(usuario_id) conv
        from public.pulso_participacoes where ciclo_id = c.id) p
      where public.fn_pulso_pode_ver(c)
    ) s), '[]'::jsonb);
end $$;
revoke execute on function public.fn_pulso_ciclos() from public, anon;
grant execute on function public.fn_pulso_ciclos() to authenticated;
