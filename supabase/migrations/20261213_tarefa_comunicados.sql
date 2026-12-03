-- Comunicados no Painel de Tarefas (pedido do dono, 03/12/2026).
--
-- Comunicado = tipo de tarefa 'comunicado' que não é trabalho a cumprir: não tem prazo, responsável nem aprovação,
-- não entra no Quadro/Lista/contagens e é tratado numa aba própria ("Comunicados").
--   • Quem envia: super_admin e coordenação ativos (fn_comunicado_pode_enviar). Edita o rascunho/agendado quem criou
--     ou um super_admin (fn_comunicado_pode_editar).
--   • Destinatários (tarefa_comunicado_destinatarios): por padrão a tela marca os usuários ativos que não são
--     consultores externos; consultores e fornecedores (pelo e-mail do cadastro) só quando escolhidos.
--   • Envio agora ou agendado (tarefa_comunicados.enviar_em). O agendado sai pela rotina chamada a cada minuto pelo
--     cron tarefas-emails (fn_tarefa_email_pendentes conta o que venceu).
--   • Enviado ⇒ texto, anexos e destinatários travados (correção = retificação, comunicado novo com retifica_id).
--   • Todo comunicado exige ciência: na plataforma (fn_comunicado_ciente) ou pelo link pessoal do e-mail
--     (pages/comunicado.html?c=<token>, fn_publico_comunicado_ciente). O token = id do destinatário + HMAC com a
--     chave integracao_chaves.comunicado_link (o link não muda entre lembretes; nada em claro no banco).
--   • E-mail: um por pessoa, pela Edge Function enviar-email-tarefa {acao:'drenar'} (fn_comunicado_email_reservar /
--     fn_comunicado_email_marcar, só service_role). Anexos até 15 MB no total vão no e-mail.
--   • Tabelas sem policy nem grant: tudo por função. Bloqueio de remoção de anexo do comunicado enviado e o tipo
--     'comunicado' do sino ficam em 20261213_tarefa_comunicados_sql_editor.sql.

-- ── 1. Tipo e chave do link ────────────────────────────────────────────────────────────────────────────────────
insert into public.tarefa_tipos (codigo, nome, icone, cor, ordem, campos)
values ('comunicado', 'Comunicado', '📢', '#0F766E', 5, '[]'::jsonb)
on conflict (codigo) do nothing;

insert into public.integracao_chaves (nome, chave, observacao)
select 'comunicado_link', encode(extensions.gen_random_bytes(32), 'hex'),
       'Assina o link de ciência dos comunicados (HMAC-SHA256). Trocar a chave invalida os links já enviados.'
where not exists (select 1 from public.integracao_chaves where nome = 'comunicado_link');

-- 'outras' e 'comunicado' não se desativam; o código não muda
create or replace function public.fn_tarefa_tipo_guarda() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.codigo <> old.codigo then raise exception 'o código do tipo não pode mudar'; end if;
  if old.codigo = 'outras' and not new.ativo then raise exception 'o tipo "Outras" é o padrão e não pode ser desativado'; end if;
  if old.codigo = 'comunicado' and not new.ativo then raise exception 'o tipo "Comunicado" não pode ser desativado'; end if;
  if old.codigo = 'comunicado' and new.campos is distinct from old.campos then raise exception 'o tipo "Comunicado" não tem campos próprios'; end if;
  new.atualizado_em := now();
  return new;
end $$;

-- ── 2. Tabelas ─────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.tarefa_comunicados (
  tarefa_id          uuid primary key references public.tarefas(id),
  situacao           text not null default 'rascunho' check (situacao in ('rascunho', 'agendado', 'enviado', 'cancelado')),
  enviar_em          timestamptz,
  enviado_em         timestamptz,
  enviado_por        uuid references public.usuarios(id),
  retifica_id        uuid references public.tarefas(id),
  cancelado_em       timestamptz,
  cancelado_por      uuid references public.usuarios(id),
  cancelado_motivo   text,
  lembretes          int not null default 0,
  ultimo_lembrete_em timestamptz,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
create index if not exists tarefa_comunicados_agendado_idx on public.tarefa_comunicados (enviar_em) where situacao = 'agendado';

create table if not exists public.tarefa_comunicado_destinatarios (
  id                  uuid primary key default gen_random_uuid(),
  tarefa_id           uuid not null references public.tarefas(id),
  tipo                text not null check (tipo in ('usuario', 'consultor', 'fornecedor')),
  usuario_id          uuid references public.usuarios(id),
  fornecedor_id       uuid references public.fornecedores(id),
  nome                text not null,
  email               text,
  ativo               boolean not null default true,
  email_pendente      boolean not null default false,
  email_evento        text check (email_evento in ('comunicado', 'lembrete')),
  email_tentativas    int not null default 0,
  email_reservado_ate timestamptz,
  email_enviado_em    timestamptz,
  email_envios        int not null default 0,
  email_erro          text,
  lido_em             timestamptz,
  ciente_em           timestamptz,
  ciente_origem       text check (ciente_origem in ('plataforma', 'link')),
  criado_em           timestamptz not null default now(),
  check ((usuario_id is null) <> (fornecedor_id is null))
);
create unique index if not exists tcd_usuario_uk on public.tarefa_comunicado_destinatarios (tarefa_id, usuario_id) where usuario_id is not null;
create unique index if not exists tcd_fornecedor_uk on public.tarefa_comunicado_destinatarios (tarefa_id, fornecedor_id) where fornecedor_id is not null;
create index if not exists tcd_usuario_idx on public.tarefa_comunicado_destinatarios (usuario_id) where ativo;
create index if not exists tcd_fila_idx on public.tarefa_comunicado_destinatarios (criado_em) where email_pendente;

alter table public.tarefa_comunicados enable row level security;
alter table public.tarefa_comunicado_destinatarios enable row level security;
revoke all on public.tarefa_comunicados from public, anon, authenticated;
revoke all on public.tarefa_comunicado_destinatarios from public, anon, authenticated;
grant select, insert, update on public.tarefa_comunicados to service_role;
grant select, insert, update on public.tarefa_comunicado_destinatarios to service_role;
comment on table public.tarefa_comunicados is
  'Comunicados do Painel de Tarefas (1:1 com tarefas tipo comunicado): rascunho → agendado → enviado (ou cancelado). Escrita só pelas fn_comunicado_*.';
comment on table public.tarefa_comunicado_destinatarios is
  'Quem recebe cada comunicado, situação do e-mail, leitura e ciência (plataforma ou link do e-mail). Sem policy nem grant: leitura por fn_comunicado_detalhe/lista.';

-- ── 3. Permissões ──────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_pode_enviar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_perfil_atual() in ('super_admin', 'coordenacao'), false)
$$;

create or replace function public.fn_comunicado_pode_editar(p_tarefa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.fn_comunicado_pode_enviar() and exists (
    select 1 from public.tarefa_comunicados c join public.tarefas t on t.id = c.tarefa_id
     where c.tarefa_id = p_tarefa and c.situacao in ('rascunho', 'agendado')
       and (t.criado_por = auth.uid() or public.fn_perfil_atual() = 'super_admin')), false)
$$;

-- quem vê a tarefa: + destinatário ativo de comunicado já enviado (dá acesso aos anexos no bucket)
create or replace function public.fn_pode_ver_tarefa(p_id uuid)
returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (
    select 1 from tarefas t
    where t.id = p_id
      and (
        t.criado_por = auth.uid()
        or fn_perfil_atual() = 'super_admin'
        or exists (select 1 from tarefa_participantes tp
                   where tp.tarefa_id = t.id and tp.usuario_id = auth.uid())
        or (not t.restrita and (
              fn_perfil_atual() = 'coordenacao'
              or (t.atividade_id is not null and exists (
                    select 1 from atividade_responsaveis ar
                    where ar.atividade_id = t.atividade_id
                      and ar.usuario_id = auth.uid() and ar.ativo = true))))
        or (t.tipo = 'comunicado' and exists (
              select 1 from tarefa_comunicado_destinatarios d
                join tarefa_comunicados c on c.tarefa_id = d.tarefa_id
               where d.tarefa_id = t.id and d.usuario_id = auth.uid() and d.ativo and c.situacao = 'enviado'))
      )
  );
$function$;

-- ── 4. Travas ──────────────────────────────────────────────────────────────────────────────────────────────────
-- A linha de tarefas do comunicado só nasce e muda pelas fn_comunicado_* (chave dima.comunicado='rpc').
create or replace function public.fn_tarefa_comunicado_guarda() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_setting('dima.comunicado', true) = 'rpc' then return new; end if;
  if tg_op = 'INSERT' then
    if new.tipo = 'comunicado' then raise exception 'comunicado:so_pela_tela'; end if;
    return new;
  end if;
  if (old.tipo = 'comunicado' or new.tipo = 'comunicado') and (
       new.tipo is distinct from old.tipo or new.titulo is distinct from old.titulo
       or new.descricao is distinct from old.descricao or new.status is distinct from old.status
       or new.ativo is distinct from old.ativo or new.restrita is distinct from old.restrita
       or new.dt_prazo is distinct from old.dt_prazo or new.dt_inicio is distinct from old.dt_inicio
       or new.atividade_id is distinct from old.atividade_id or new.fornecedor_id is distinct from old.fornecedor_id
       or new.dados_tipo is distinct from old.dados_tipo or new.prioridade is distinct from old.prioridade) then
    raise exception 'comunicado:so_pela_tela';
  end if;
  return new;
end $$;
revoke execute on function public.fn_tarefa_comunicado_guarda() from public, anon, authenticated;
create or replace trigger trg_tarefa_comunicado_guarda before insert or update on public.tarefas
  for each row execute function public.fn_tarefa_comunicado_guarda();

-- comunicado não tem comentário, participante, subtarefa nem TDR
create or replace function public.fn_comunicado_sem_filhos() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from tarefas where id = new.tarefa_id and tipo = 'comunicado') then
    raise exception 'comunicado:nao_aceita';
  end if;
  return new;
end $$;
revoke execute on function public.fn_comunicado_sem_filhos() from public, anon, authenticated;
create or replace trigger trg_comunicado_sem_comentario before insert on public.tarefa_comentarios
  for each row execute function public.fn_comunicado_sem_filhos();
create or replace trigger trg_comunicado_sem_participante before insert on public.tarefa_participantes
  for each row execute function public.fn_comunicado_sem_filhos();
create or replace trigger trg_comunicado_sem_subtarefa before insert on public.tarefa_checklist
  for each row execute function public.fn_comunicado_sem_filhos();
create or replace trigger trg_comunicado_sem_tdr before insert on public.tarefa_tdrs
  for each row execute function public.fn_comunicado_sem_filhos();

-- anexo do comunicado: só no rascunho/agendado, por quem edita, sem passar de 15 MB no total
create or replace function public.fn_comunicado_anexo_guarda() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_soma bigint;
begin
  if not exists (select 1 from tarefas where id = new.tarefa_id and tipo = 'comunicado') then return new; end if;
  if not public.fn_comunicado_pode_editar(new.tarefa_id) then raise exception 'comunicado:anexo_travado'; end if;
  if new.comentario_id is not null or new.checklist_id is not null then raise exception 'comunicado:nao_aceita'; end if;
  if new.tamanho is null or new.tamanho <= 0 then raise exception 'comunicado:anexo_sem_tamanho'; end if;
  select coalesce(sum(tamanho), 0) into v_soma from tarefa_anexos where tarefa_id = new.tarefa_id;
  if v_soma + new.tamanho > 15 * 1024 * 1024 then raise exception 'comunicado:anexos_grandes'; end if;
  return new;
end $$;
revoke execute on function public.fn_comunicado_anexo_guarda() from public, anon, authenticated;
create or replace trigger trg_comunicado_anexo_guarda before insert on public.tarefa_anexos
  for each row execute function public.fn_comunicado_anexo_guarda();

-- ── 5. Link de ciência ─────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_token(p_dest uuid) returns text
language sql stable security definer set search_path = public, extensions as $$
  select replace(p_dest::text, '-', '') ||
         left(encode(extensions.hmac(p_dest::text, (select chave from public.integracao_chaves where nome = 'comunicado_link'), 'sha256'), 'hex'), 32)
$$;
revoke execute on function public.fn_comunicado_token(uuid) from public, anon, authenticated;

create or replace function public.fn_comunicado_dest_do_token(p_token text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  v := (substr(p_token, 1, 8) || '-' || substr(p_token, 9, 4) || '-' || substr(p_token, 13, 4) || '-' ||
        substr(p_token, 17, 4) || '-' || substr(p_token, 21, 12))::uuid;
  if public.fn_comunicado_token(v) is distinct from p_token then return null; end if;
  return v;
end $$;
revoke execute on function public.fn_comunicado_dest_do_token(text) from public, anon, authenticated;

-- ── 6. Rascunho ────────────────────────────────────────────────────────────────────────────────────────────────
-- p_usuarios: usuários (inclui consultores externos); p_fornecedores: fornecedores (e-mail do cadastro).
-- Fornecedor com o mesmo e-mail de um usuário escolhido não é repetido.
create or replace function public.fn_comunicado_salvar(p_tarefa uuid, p_titulo text, p_mensagem text,
                                                       p_usuarios uuid[] default '{}', p_fornecedores uuid[] default '{}',
                                                       p_retifica uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; u record; f record; v_emails text[]; v_email text;
begin
  if v_uid is null or not public.fn_comunicado_pode_enviar() then raise exception 'comunicado:sem_permissao'; end if;
  p_titulo := btrim(coalesce(p_titulo, ''));
  p_mensagem := nullif(btrim(coalesce(p_mensagem, '')), '');
  if length(p_titulo) < 3 then raise exception 'comunicado:titulo_curto'; end if;
  if length(p_titulo) > 200 then raise exception 'comunicado:titulo_longo'; end if;
  if length(coalesce(p_mensagem, '')) > 20000 then raise exception 'comunicado:mensagem_longa'; end if;
  if coalesce(cardinality(p_usuarios), 0) + coalesce(cardinality(p_fornecedores), 0) > 500 then
    raise exception 'comunicado:destinatarios_demais';
  end if;
  perform set_config('dima.comunicado', 'rpc', true);

  if p_tarefa is null then
    if p_retifica is not null and not exists (select 1 from tarefa_comunicados where tarefa_id = p_retifica and situacao = 'enviado') then
      raise exception 'comunicado:retifica_invalido';
    end if;
    insert into tarefas (titulo, descricao, criado_por, tipo, dados_tipo, prioridade)
    values (p_titulo, p_mensagem, v_uid, 'comunicado', '{}'::jsonb, 'media') returning id into v_id;
    insert into tarefa_comunicados (tarefa_id, retifica_id) values (v_id, p_retifica);
    insert into tarefa_historico (tarefa_id, autor_id, tipo, para) values (v_id, v_uid, 'criacao', p_titulo);
  else
    v_id := p_tarefa;
    if not public.fn_comunicado_pode_editar(v_id) then raise exception 'comunicado:nao_editavel'; end if;
    update tarefas set titulo = p_titulo, descricao = p_mensagem
     where id = v_id and (titulo is distinct from p_titulo or descricao is distinct from p_mensagem);
    update tarefa_comunicados set atualizado_em = now() where tarefa_id = v_id;
  end if;

  -- quem saiu da lista fica inativo (nada se apaga)
  update tarefa_comunicado_destinatarios d set ativo = false
   where d.tarefa_id = v_id and d.ativo
     and not coalesce(d.usuario_id = any(coalesce(p_usuarios, '{}')), false)
     and not coalesce(d.fornecedor_id = any(coalesce(p_fornecedores, '{}')), false);

  for u in select x.id, x.nome_completo, x.email, x.perfil::text as perfil from usuarios x
            where x.id = any(coalesce(p_usuarios, '{}')) and x.ativo loop
    insert into tarefa_comunicado_destinatarios (tarefa_id, tipo, usuario_id, nome, email)
    values (v_id, case when u.perfil = 'consultor_externo' then 'consultor' else 'usuario' end, u.id, u.nome_completo, nullif(btrim(u.email), ''))
    on conflict (tarefa_id, usuario_id) where usuario_id is not null
    do update set ativo = true, nome = excluded.nome, email = excluded.email, tipo = excluded.tipo;
  end loop;

  select array_agg(lower(btrim(email))) into v_emails from tarefa_comunicado_destinatarios
   where tarefa_id = v_id and ativo and usuario_id is not null and email is not null;

  for f in select x.id, x.nome, x.email from fornecedores x where x.id = any(coalesce(p_fornecedores, '{}')) and x.ativo loop
    v_email := nullif(btrim(replace(coalesce(f.email, ''), ';', ',')), '');
    if v_email is null then raise exception 'comunicado:fornecedor_sem_email:%', f.nome; end if;
    if lower(v_email) = any(coalesce(v_emails, '{}')) then
      update tarefa_comunicado_destinatarios set ativo = false where tarefa_id = v_id and fornecedor_id = f.id;
      continue;
    end if;
    insert into tarefa_comunicado_destinatarios (tarefa_id, tipo, fornecedor_id, nome, email)
    values (v_id, 'fornecedor', f.id, f.nome, v_email)
    on conflict (tarefa_id, fornecedor_id) where fornecedor_id is not null
    do update set ativo = true, nome = excluded.nome, email = excluded.email;
  end loop;
  return v_id;
end $$;

-- ── 7. Publicar (agora ou pela rotina do agendamento) ──────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_publicar(p_tarefa uuid, p_por uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int; v_tipo text; v_titulo text; v_msg text; v_cod text;
begin
  update tarefa_comunicados set situacao = 'enviado', enviado_em = now(), enviar_em = coalesce(enviar_em, now()),
         enviado_por = coalesce(p_por, enviado_por), atualizado_em = now()
   where tarefa_id = p_tarefa and situacao in ('rascunho', 'agendado');
  if not found then return 0; end if;
  -- dados do usuário no momento do envio; quem foi desativado sai
  update tarefa_comunicado_destinatarios d set ativo = false
    from usuarios u where d.usuario_id = u.id and d.tarefa_id = p_tarefa and d.ativo and not u.ativo;
  update tarefa_comunicado_destinatarios d set nome = u.nome_completo, email = nullif(btrim(u.email), '')
    from usuarios u where d.usuario_id = u.id and d.tarefa_id = p_tarefa and d.ativo;
  update tarefa_comunicado_destinatarios
     set email_pendente = email is not null, email_evento = 'comunicado', email_tentativas = 0, email_reservado_ate = null,
         email_erro = case when email is null then 'sem e-mail' end
   where tarefa_id = p_tarefa and ativo;
  select count(*) into v_n from tarefa_comunicado_destinatarios where tarefa_id = p_tarefa and ativo;

  select titulo, coalesce(descricao, ''), coalesce(codigo, '') into v_titulo, v_msg, v_cod from tarefas where id = p_tarefa;
  v_tipo := case when exists (select 1 from pg_constraint where conname = 'notificacoes_tipo_check'
                                and pg_get_constraintdef(oid) like '%''comunicado''%') then 'comunicado' else 'tarefa_atribuida' end;
  insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
  select d.usuario_id, v_tipo, 'Comunicado: ' || v_titulo, left('Confirme a ciência. ' || v_msg, 300), false,
         'tarefas.html?comunicado=' || p_tarefa, 'comunicado', p_tarefa
    from tarefa_comunicado_destinatarios d where d.tarefa_id = p_tarefa and d.ativo and d.usuario_id is not null;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para) values (p_tarefa, p_por, 'comunicado_enviado', v_n || ' destinatário(s)');
  return v_n;
end $$;
revoke execute on function public.fn_comunicado_publicar(uuid, uuid) from public, anon, authenticated;

create or replace function public.fn_comunicado_rotina() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select c.tarefa_id, c.enviado_por from tarefa_comunicados c
            where c.situacao = 'agendado' and c.enviar_em <= now() for update skip locked loop
    perform public.fn_comunicado_publicar(r.tarefa_id, r.enviado_por);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.fn_comunicado_rotina() from public, anon, authenticated;

-- enviar agora (p_enviar_em vazio ou até 2 min à frente) ou agendar (até 90 dias)
create or replace function public.fn_comunicado_enviar(p_tarefa uuid, p_enviar_em timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_t tarefas; v_n int; v_soma bigint;
begin
  if not public.fn_comunicado_pode_editar(p_tarefa) then raise exception 'comunicado:nao_editavel'; end if;
  select * into v_t from tarefas where id = p_tarefa;
  if length(coalesce(v_t.descricao, '')) < 10 then raise exception 'comunicado:mensagem_curta'; end if;
  select count(*) into v_n from tarefa_comunicado_destinatarios where tarefa_id = p_tarefa and ativo;
  if v_n = 0 then raise exception 'comunicado:sem_destinatarios'; end if;
  select coalesce(sum(tamanho), 0) into v_soma from tarefa_anexos where tarefa_id = p_tarefa;
  if v_soma > 15 * 1024 * 1024 then raise exception 'comunicado:anexos_grandes'; end if;
  perform set_config('dima.comunicado', 'rpc', true);

  if p_enviar_em is not null and p_enviar_em > now() + interval '2 minutes' then
    if p_enviar_em > now() + interval '90 days' then raise exception 'comunicado:agendamento_longe'; end if;
    update tarefa_comunicados set situacao = 'agendado', enviar_em = p_enviar_em, enviado_por = v_uid, atualizado_em = now()
     where tarefa_id = p_tarefa;
    insert into tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (p_tarefa, v_uid, 'comunicado_agendado', to_char(p_enviar_em at time zone 'America/Rio_Branco', 'DD/MM/YYYY HH24:MI'));
    return jsonb_build_object('situacao', 'agendado', 'enviar_em', p_enviar_em, 'destinatarios', v_n);
  end if;
  update tarefa_comunicados set enviar_em = null where tarefa_id = p_tarefa;
  v_n := public.fn_comunicado_publicar(p_tarefa, v_uid);
  return jsonb_build_object('situacao', 'enviado', 'destinatarios', v_n);
end $$;

create or replace function public.fn_comunicado_voltar_rascunho(p_tarefa uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fn_comunicado_pode_editar(p_tarefa) then raise exception 'comunicado:nao_editavel'; end if;
  update tarefa_comunicados set situacao = 'rascunho', enviar_em = null, atualizado_em = now()
   where tarefa_id = p_tarefa and situacao = 'agendado';
  if not found then raise exception 'comunicado:nao_agendado'; end if;
  insert into tarefa_historico (tarefa_id, autor_id, tipo) values (p_tarefa, auth.uid(), 'comunicado_desagendado');
end $$;

create or replace function public.fn_comunicado_cancelar(p_tarefa uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.fn_comunicado_pode_editar(p_tarefa) then raise exception 'comunicado:nao_editavel'; end if;
  if length(btrim(coalesce(p_motivo, ''))) < 10 then raise exception 'comunicado:motivo_curto'; end if;
  update tarefa_comunicados set situacao = 'cancelado', enviar_em = null, cancelado_em = now(), cancelado_por = auth.uid(),
         cancelado_motivo = btrim(p_motivo), atualizado_em = now()
   where tarefa_id = p_tarefa;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, motivo) values (p_tarefa, auth.uid(), 'comunicado_cancelado', btrim(p_motivo));
end $$;

-- lembrete para quem ainda não deu ciência (e-mail de novo + sino); no máximo um por hora
create or replace function public.fn_comunicado_lembrar(p_tarefa uuid) returns int
language plpgsql security definer set search_path = public as $$
declare v_c tarefa_comunicados; v_n int; v_tipo text; v_titulo text;
begin
  if not public.fn_comunicado_pode_enviar() then raise exception 'comunicado:sem_permissao'; end if;
  select * into v_c from tarefa_comunicados where tarefa_id = p_tarefa for update;
  if not found or v_c.situacao <> 'enviado' then raise exception 'comunicado:nao_enviado'; end if;
  if v_c.ultimo_lembrete_em > now() - interval '1 hour' then raise exception 'comunicado:lembrete_recente'; end if;
  update tarefa_comunicado_destinatarios
     set email_pendente = email is not null, email_evento = 'lembrete', email_tentativas = 0, email_reservado_ate = null,
         email_erro = case when email is null then 'sem e-mail' end
   where tarefa_id = p_tarefa and ativo and ciente_em is null;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'comunicado:todos_cientes'; end if;
  update tarefa_comunicados set lembretes = lembretes + 1, ultimo_lembrete_em = now(), atualizado_em = now() where tarefa_id = p_tarefa;
  select titulo into v_titulo from tarefas where id = p_tarefa;
  v_tipo := case when exists (select 1 from pg_constraint where conname = 'notificacoes_tipo_check'
                                and pg_get_constraintdef(oid) like '%''comunicado''%') then 'comunicado' else 'tarefa_atribuida' end;
  insert into notificacoes (usuario_id, tipo, titulo, mensagem, lida, link, entidade_tipo, entidade_id)
  select d.usuario_id, v_tipo, 'Lembrete: confirme a ciência — ' || v_titulo, 'Abra o comunicado e clique em "Estou ciente".', false,
         'tarefas.html?comunicado=' || p_tarefa, 'comunicado', p_tarefa
    from tarefa_comunicado_destinatarios d where d.tarefa_id = p_tarefa and d.ativo and d.ciente_em is null and d.usuario_id is not null;
  insert into tarefa_historico (tarefa_id, autor_id, tipo, para) values (p_tarefa, auth.uid(), 'comunicado_lembrete', v_n || ' destinatário(s)');
  return v_n;
end $$;

-- ── 8. Leitura e ciência na plataforma ─────────────────────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_marcar_lido(p_tarefa uuid) returns void
language sql security definer set search_path = public as $$
  update tarefa_comunicado_destinatarios d set lido_em = now()
    from tarefa_comunicados c
   where c.tarefa_id = d.tarefa_id and c.situacao = 'enviado'
     and d.tarefa_id = p_tarefa and d.usuario_id = auth.uid() and d.ativo and d.lido_em is null
$$;

create or replace function public.fn_comunicado_ciente(p_tarefa uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if auth.uid() is null then raise exception 'comunicado:sem_permissao'; end if;
  update tarefa_comunicado_destinatarios d
     set ciente_em = coalesce(d.ciente_em, now()), ciente_origem = coalesce(d.ciente_origem, 'plataforma'),
         lido_em = coalesce(d.lido_em, now()),
         email_pendente = case when d.email_evento = 'lembrete' then false else d.email_pendente end  -- já ciente: lembrete na fila não sai
    from tarefa_comunicados c
   where c.tarefa_id = d.tarefa_id and c.situacao = 'enviado'
     and d.tarefa_id = p_tarefa and d.usuario_id = auth.uid() and d.ativo
  returning d.ciente_em into v;
  if v is null then raise exception 'comunicado:nao_destinatario'; end if;
  return v;
end $$;

-- ── 9. Listas e detalhe ────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_gestor boolean; v_rec jsonb; v_ger jsonb;
begin
  if v_uid is null then return null; end if;
  v_gestor := public.fn_comunicado_pode_enviar();
  select coalesce(jsonb_agg(x order by x->>'enviado_em' desc), '[]'::jsonb) into v_rec from (
    select jsonb_build_object('id', t.id, 'codigo', t.codigo, 'titulo', t.titulo, 'enviado_em', c.enviado_em,
             'remetente', r.nome_completo, 'lido_em', d.lido_em, 'ciente_em', d.ciente_em,
             'n_anexos', (select count(*) from tarefa_anexos a where a.tarefa_id = t.id),
             'retifica', (select codigo from tarefas o where o.id = c.retifica_id),
             'retificado', exists (select 1 from tarefa_comunicados z where z.retifica_id = t.id and z.situacao = 'enviado')) x
      from tarefa_comunicado_destinatarios d
      join tarefa_comunicados c on c.tarefa_id = d.tarefa_id and c.situacao = 'enviado'
      join tarefas t on t.id = d.tarefa_id
      left join usuarios r on r.id = coalesce(c.enviado_por, t.criado_por)
     where d.usuario_id = v_uid and d.ativo) s;
  if v_gestor then
    select coalesce(jsonb_agg(x order by coalesce(x->>'enviado_em', x->>'enviar_em', x->>'criado_em') desc), '[]'::jsonb) into v_ger from (
      select jsonb_build_object('id', t.id, 'codigo', t.codigo, 'titulo', t.titulo, 'situacao', c.situacao,
               'enviar_em', c.enviar_em, 'enviado_em', c.enviado_em, 'criado_em', c.criado_em,
               'autor', a.nome_completo, 'meu', t.criado_por = v_uid,
               'pode_editar', public.fn_comunicado_pode_editar(t.id),
               'retifica', (select codigo from tarefas o where o.id = c.retifica_id),
               'total', count(d.id), 'lidos', count(d.lido_em), 'cientes', count(d.ciente_em),
               'fila', count(*) filter (where d.email_pendente),
               'falhas', count(*) filter (where d.email_erro is not null and not d.email_pendente),
               'lembretes', c.lembretes) x
        from tarefa_comunicados c
        join tarefas t on t.id = c.tarefa_id
        left join usuarios a on a.id = t.criado_por
        left join tarefa_comunicado_destinatarios d on d.tarefa_id = c.tarefa_id and d.ativo
       group by t.id, c.tarefa_id, a.nome_completo) s;
  end if;
  return jsonb_build_object('pode_enviar', v_gestor, 'recebidos', v_rec, 'gerir', coalesce(v_ger, '[]'::jsonb),
    'pendentes', (select count(*) from jsonb_array_elements(v_rec) e where e->>'ciente_em' is null));
end $$;

create or replace function public.fn_comunicado_detalhe(p_tarefa uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_gestor boolean; v_t tarefas; v_c tarefa_comunicados; v_eu tarefa_comunicado_destinatarios; v jsonb;
begin
  if v_uid is null then raise exception 'comunicado:sem_acesso'; end if;
  select * into v_c from tarefa_comunicados where tarefa_id = p_tarefa;
  if not found then raise exception 'comunicado:sem_acesso'; end if;
  select * into v_t from tarefas where id = p_tarefa;
  v_gestor := public.fn_comunicado_pode_enviar();
  if v_c.situacao = 'enviado' then
    select * into v_eu from tarefa_comunicado_destinatarios where tarefa_id = p_tarefa and usuario_id = v_uid and ativo;
  end if;
  if not v_gestor and v_eu.id is null then raise exception 'comunicado:sem_acesso'; end if;
  v := jsonb_build_object(
    'id', v_t.id, 'codigo', v_t.codigo, 'titulo', v_t.titulo, 'mensagem', v_t.descricao,
    'situacao', v_c.situacao, 'enviar_em', v_c.enviar_em, 'enviado_em', v_c.enviado_em, 'criado_em', v_c.criado_em,
    'autor', (select nome_completo from usuarios where id = v_t.criado_por),
    'remetente', (select nome_completo from usuarios where id = coalesce(v_c.enviado_por, v_t.criado_por)),
    'retifica', (select jsonb_build_object('id', o.id, 'codigo', o.codigo, 'titulo', o.titulo) from tarefas o where o.id = v_c.retifica_id),
    'retificacoes', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'codigo', o.codigo, 'titulo', o.titulo, 'enviado_em', z.enviado_em)
                       order by z.enviado_em), '[]'::jsonb)
                       from tarefa_comunicados z join tarefas o on o.id = z.tarefa_id where z.retifica_id = p_tarefa and z.situacao = 'enviado'),
    'anexos', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.arquivo_nome, 'url', a.arquivo_url,
                       'tamanho', a.tamanho, 'mime', a.mime) order by a.criado_em), '[]'::jsonb)
                 from tarefa_anexos a where a.tarefa_id = p_tarefa),
    'eu', case when v_eu.id is null then null else jsonb_build_object('lido_em', v_eu.lido_em, 'ciente_em', v_eu.ciente_em) end,
    'gestor', v_gestor, 'pode_editar', public.fn_comunicado_pode_editar(p_tarefa),
    'lembretes', v_c.lembretes, 'ultimo_lembrete_em', v_c.ultimo_lembrete_em,
    'cancelado_em', v_c.cancelado_em, 'cancelado_motivo', v_c.cancelado_motivo);
  if v_gestor then
    v := v || jsonb_build_object(
      'destinatarios', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'tipo', d.tipo, 'usuario_id', d.usuario_id,
                 'fornecedor_id', d.fornecedor_id, 'nome', d.nome, 'email', d.email, 'lido_em', d.lido_em, 'ciente_em', d.ciente_em,
                 'ciente_origem', d.ciente_origem, 'email_enviado_em', d.email_enviado_em, 'email_envios', d.email_envios,
                 'email_erro', case when d.email_pendente then null else d.email_erro end, 'email_pendente', d.email_pendente)
                 order by d.ciente_em nulls first, d.nome), '[]'::jsonb)
           from tarefa_comunicado_destinatarios d where d.tarefa_id = p_tarefa and d.ativo));
  end if;
  return v;
end $$;

-- ── 10. Página pública do link (sem login) ─────────────────────────────────────────────────────────────────────
create or replace function public.fn_publico_comunicado(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dest uuid := public.fn_comunicado_dest_do_token(p_token); d tarefa_comunicado_destinatarios; c tarefa_comunicados; t tarefas;
begin
  if v_dest is null then return jsonb_build_object('erro', 'link_invalido'); end if;
  select * into d from tarefa_comunicado_destinatarios where id = v_dest;
  select * into c from tarefa_comunicados where tarefa_id = d.tarefa_id;
  if not found or c.situacao <> 'enviado' or not d.ativo then return jsonb_build_object('erro', 'indisponivel'); end if;
  select * into t from tarefas where id = d.tarefa_id;
  update tarefa_comunicado_destinatarios set lido_em = now() where id = v_dest and lido_em is null;
  return jsonb_build_object(
    'codigo', t.codigo, 'titulo', t.titulo, 'mensagem', t.descricao, 'enviado_em', c.enviado_em,
    'remetente', (select nome_completo from usuarios where id = coalesce(c.enviado_por, t.criado_por)),
    'destinatario', split_part(btrim(d.nome), ' ', 1),
    'anexos', (select coalesce(jsonb_agg(a.arquivo_nome order by a.criado_em), '[]'::jsonb) from tarefa_anexos a where a.tarefa_id = t.id),
    'ciente_em', d.ciente_em,
    'retificado', (select o.codigo from tarefa_comunicados z join tarefas o on o.id = z.tarefa_id
                    where z.retifica_id = t.id and z.situacao = 'enviado' order by z.enviado_em desc limit 1));
end $$;

create or replace function public.fn_publico_comunicado_ciente(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dest uuid := public.fn_comunicado_dest_do_token(p_token); v timestamptz;
begin
  if v_dest is null then return jsonb_build_object('erro', 'link_invalido'); end if;
  update tarefa_comunicado_destinatarios d
     set ciente_em = coalesce(d.ciente_em, now()), ciente_origem = coalesce(d.ciente_origem, 'link'), lido_em = coalesce(d.lido_em, now()),
         email_pendente = case when d.email_evento = 'lembrete' then false else d.email_pendente end
    from tarefa_comunicados c
   where c.tarefa_id = d.tarefa_id and c.situacao = 'enviado' and d.id = v_dest and d.ativo
  returning d.ciente_em into v;
  if v is null then return jsonb_build_object('erro', 'indisponivel'); end if;
  return jsonb_build_object('ciente_em', v);
end $$;

-- ── 11. Fila de e-mail ─────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.fn_comunicado_email_reservar(p_lim int default 15)
returns table(dest_id uuid, tarefa_id uuid, nome text, email text, tipo text, evento text, token text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  perform public.fn_comunicado_rotina();
  return query
  with r as (
    update tarefa_comunicado_destinatarios d
       set email_reservado_ate = now() + interval '5 minutes', email_tentativas = d.email_tentativas + 1
     where d.id in (select x.id from tarefa_comunicado_destinatarios x
                      join tarefa_comunicados c on c.tarefa_id = x.tarefa_id and c.situacao = 'enviado'
                     where x.email_pendente and x.ativo and x.email_tentativas < 5
                       and (x.email_reservado_ate is null or x.email_reservado_ate < now())
                     order by x.tarefa_id, x.criado_em limit greatest(coalesce(p_lim, 15), 1)
                     for update of x skip locked)
    returning d.id, d.tarefa_id, d.nome, d.email, d.tipo, d.email_evento)
  select r.id, r.tarefa_id, r.nome, r.email, r.tipo, coalesce(r.email_evento, 'comunicado'), public.fn_comunicado_token(r.id) from r;
end $$;
revoke execute on function public.fn_comunicado_email_reservar(int) from public, anon, authenticated;
grant execute on function public.fn_comunicado_email_reservar(int) to service_role;

create or replace function public.fn_comunicado_email_marcar(p_dest uuid, p_ok boolean, p_erro text default null) returns void
language sql security definer set search_path = public as $$
  update tarefa_comunicado_destinatarios
     set email_reservado_ate = null,
         email_pendente = case when p_ok then false else email_tentativas < 5 end,
         email_enviado_em = case when p_ok then now() else email_enviado_em end,
         email_envios = email_envios + case when p_ok then 1 else 0 end,
         email_erro = case when p_ok then null else left(coalesce(p_erro, 'falha no envio'), 300) end
   where id = p_dest
$$;
revoke execute on function public.fn_comunicado_email_marcar(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.fn_comunicado_email_marcar(uuid, boolean, text) to service_role;

-- o cron tarefas-emails só chama a Edge Function com pendência: conta também os comunicados
create or replace function public.fn_tarefa_email_pendentes()
returns int language sql stable security definer set search_path to 'public' as $$
  select (select count(*)::int from public.tarefa_email_fila
           where enviado_em is null and tentativas < 5 and (reservado_ate is null or reservado_ate < now()))
       + (select count(*)::int from public.tarefa_comunicados where situacao = 'agendado' and enviar_em <= now())
       + (select count(*)::int from public.tarefa_comunicado_destinatarios d
            join public.tarefa_comunicados c on c.tarefa_id = d.tarefa_id and c.situacao = 'enviado'
           where d.email_pendente and d.ativo and d.email_tentativas < 5
             and (d.email_reservado_ate is null or d.email_reservado_ate < now()))
$$;
revoke all on function public.fn_tarefa_email_pendentes() from public, anon, authenticated;

-- ── 12. Grants ─────────────────────────────────────────────────────────────────────────────────────────────────
revoke execute on function public.fn_comunicado_pode_enviar() from public, anon;
revoke execute on function public.fn_comunicado_pode_editar(uuid) from public, anon;
revoke execute on function public.fn_comunicado_salvar(uuid, text, text, uuid[], uuid[], uuid) from public, anon;
revoke execute on function public.fn_comunicado_enviar(uuid, timestamptz) from public, anon;
revoke execute on function public.fn_comunicado_voltar_rascunho(uuid) from public, anon;
revoke execute on function public.fn_comunicado_cancelar(uuid, text) from public, anon;
revoke execute on function public.fn_comunicado_lembrar(uuid) from public, anon;
revoke execute on function public.fn_comunicado_marcar_lido(uuid) from public, anon;
revoke execute on function public.fn_comunicado_ciente(uuid) from public, anon;
revoke execute on function public.fn_comunicado_lista() from public, anon;
revoke execute on function public.fn_comunicado_detalhe(uuid) from public, anon;
grant execute on function public.fn_comunicado_pode_enviar() to authenticated;
grant execute on function public.fn_comunicado_pode_editar(uuid) to authenticated;
grant execute on function public.fn_comunicado_salvar(uuid, text, text, uuid[], uuid[], uuid) to authenticated;
grant execute on function public.fn_comunicado_enviar(uuid, timestamptz) to authenticated;
grant execute on function public.fn_comunicado_voltar_rascunho(uuid) to authenticated;
grant execute on function public.fn_comunicado_cancelar(uuid, text) to authenticated;
grant execute on function public.fn_comunicado_lembrar(uuid) to authenticated;
grant execute on function public.fn_comunicado_marcar_lido(uuid) to authenticated;
grant execute on function public.fn_comunicado_ciente(uuid) to authenticated;
grant execute on function public.fn_comunicado_lista() to authenticated;
grant execute on function public.fn_comunicado_detalhe(uuid) to authenticated;
revoke execute on function public.fn_publico_comunicado(text) from public;
revoke execute on function public.fn_publico_comunicado_ciente(text) from public;
grant execute on function public.fn_publico_comunicado(text) to anon, authenticated;
grant execute on function public.fn_publico_comunicado_ciente(text) to anon, authenticated;

-- ── 13. ROPA ───────────────────────────────────────────────────────────────────────────────────────────────────
insert into public.lgpd_tratamentos (codigo, nome, modulo, finalidade, controlador, operadores, base_legal, base_legal_detalhe,
  categorias_titulares, categorias_dados, dado_sensivel, dado_de_menor, tabelas, compartilhamento, transferencia_internacional,
  retencao_prazo, retencao_criterio, medidas_seguranca, ativo)
select 'TRAT-015',
  'Comunicados da equipe (envio, leitura e ciência)',
  'tarefas',
  'Enviar comunicados gerais da gestão do Programa a usuários, consultores e fornecedores, com anexos, e registrar quem recebeu, leu e confirmou a ciência.',
  'SEMA/AC',
  'Supabase (banco, armazenamento e funções); Google (Gmail, envio dos e-mails); Vercel (hospedagem)',
  'art7_iii_politica_publica',
  'Art. 7º, III (execução de políticas públicas — comunicação da gestão do Projeto com a equipe) e art. 7º, V (execução de contrato, para fornecedores e consultores). Não usa consentimento.',
  array['servidores e colaboradores com acesso à plataforma', 'consultores externos', 'fornecedores (contato do cadastro)'],
  array['nome e e-mail do destinatário', 'data e hora do envio do e-mail, da leitura e da ciência', 'origem da ciência (plataforma ou link do e-mail)', 'quem enviou o comunicado'],
  false, false,
  array['tarefa_comunicados', 'tarefa_comunicado_destinatarios'],
  'Quem recebe vê só a própria situação; a lista completa de leitura e ciência só super_admin e coordenação. Link de ciência pessoal (assinado com HMAC), sem login.',
  'Supabase/Vercel/Google (art. 33) — pendência geral do DIMA',
  null,
  'Guardado com os registros de gestão do Projeto até o encerramento e a prestação de contas; revisar prazo com o Encarregado.',
  'Escrita só por funções do banco (sem policy nem grant); comunicado enviado não muda (correção por retificação); link de ciência sem dado pessoal no endereço.',
  true
where not exists (select 1 from public.lgpd_tratamentos where codigo = 'TRAT-015');
