-- 02/12/2026 · Reuniões do Painel de Tarefas: CONVIDADOS SEM CADASTRO e LEMBRETES (pedido do dono).
--
-- 1) Convidados sem cadastro (tarefa_convidados_sem_cadastro): e-mail (e nome) de quem não tem conta na plataforma,
--    só em tarefa do tipo reunião. Recebem por e-mail o convite (.ics), a atualização, o cancelamento, os lembretes
--    e o link pessoal da lista de presença — nunca um link do painel nem uma conta. "Responder" vai para quem
--    criou a reunião. Fornecedor entra aqui também (fornecedor_id = a observação "Fornecedor: …"); sem e-mail
--    digitado, usa o do cadastro dele (email_do_cadastro = true, e o e-mail não é mostrado na tela).
--    E-mail de usuário ativo é recusado: essa pessoa entra como participante.
--    Grava só fn_tarefa_convidados_salvar (quem edita a tarefa); tabela sem policy nem grant. Incluir/retirar
--    vai para o histórico da tarefa. Convite e cancelamento entram na fila tarefa_email_fila (cron tarefas-emails),
--    com os ids dos convidados em "destinatarios" (eventos externo_*). Reunião alterada ou cancelada ⇒ gatilho.
-- 2) Lembretes: 24 h e 1 h antes do início, para criador, responsáveis, observadores e convidados sem cadastro
--    (tarefa_reuniao_lembretes, um por reunião × tipo × horário; remarcar = lembrete novo). Rotina
--    fn_tarefa_email_rotina, chamada pelo cron tarefas-emails a cada minuto.
-- 3) Lista de presença: fn_presenca_convidados passa a trazer os convidados sem cadastro (uid nulo); eles recebem
--    link pessoal (presenca_notificacoes_ext / presenca_convites_ext) e assinam como "no convite inicial".
-- Sem palavra de comando de apagar no texto (o apply_migration espera confirmação nela).

-- ── 1. Convidados sem cadastro ───────────────────────────────────────────
create table if not exists public.tarefa_convidados_sem_cadastro (
  id                 uuid primary key default gen_random_uuid(),
  tarefa_id          uuid not null references public.tarefas(id),
  email              text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 160),
  nome               text check (nome is null or length(nome) <= 160),
  fornecedor_id      uuid references public.fornecedores(id),
  email_do_cadastro  boolean not null default false,
  ativo              boolean not null default true,
  incluido_por       uuid references public.usuarios(id),
  incluido_em        timestamptz not null default now(),
  removido_por       uuid references public.usuarios(id),
  removido_em        timestamptz,
  convite_enviado_em timestamptz,
  convite_erro       text
);
create unique index if not exists tarefa_conv_sc_uk on public.tarefa_convidados_sem_cadastro (tarefa_id, lower(email)) where ativo;
create index if not exists idx_tarefa_conv_sc on public.tarefa_convidados_sem_cadastro (tarefa_id) where ativo;
alter table public.tarefa_convidados_sem_cadastro enable row level security;
revoke all on public.tarefa_convidados_sem_cadastro from public, anon, authenticated;
grant select, insert, update on public.tarefa_convidados_sem_cadastro to service_role;
create or replace trigger trg_audit_tarefa_conv_sc after insert or update on public.tarefa_convidados_sem_cadastro
  for each row execute function public.fn_trg_audit();
comment on table public.tarefa_convidados_sem_cadastro is
  'Convidados de reunião sem conta na plataforma (só e-mail). Grava fn_tarefa_convidados_salvar. Nunca dá acesso à plataforma.';

-- rótulo usado no histórico (o e-mail do cadastro do fornecedor não aparece)
create or replace function public.fn_tarefa_convidado_rotulo(c public.tarefa_convidados_sem_cadastro)
returns text language sql stable security definer set search_path = public as $$
  select case
    when c.email_do_cadastro then coalesce(c.nome || ' · ', '') || 'Fornecedor ' || coalesce((select nome from public.fornecedores where id = c.fornecedor_id), '') || ' (e-mail do cadastro)'
    else coalesce(c.nome || ' <' || c.email || '>', c.email)
      || coalesce(' · Fornecedor ' || (select nome from public.fornecedores where id = c.fornecedor_id), '')
  end;
$$;
revoke execute on function public.fn_tarefa_convidado_rotulo(public.tarefa_convidados_sem_cadastro) from public, anon, authenticated;

-- fim da reunião (hora do Acre): depois dele não se manda convite nem cancelamento
create or replace function public.fn_tarefa_reuniao_fim(p_dados jsonb)
returns timestamptz language sql immutable set search_path = public as $$
  select coalesce(public.fn_presenca_hora(p_dados->>'fim'), public.fn_presenca_hora(p_dados->>'inicio') + interval '2 hours');
$$;

-- lista para a tela (quem vê a tarefa)
create or replace function public.fn_tarefa_convidados_lista(p_tarefa uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.fn_pode_ver_tarefa(p_tarefa) then raise exception 'tarefa:sem_acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'nome', c.nome,
      'email', case when c.email_do_cadastro then null else c.email end,
      'email_do_cadastro', c.email_do_cadastro,
      'fornecedor_id', c.fornecedor_id, 'fornecedor', f.nome,
      'convite_enviado_em', c.convite_enviado_em, 'convite_erro', c.convite_erro, 'incluido_em', c.incluido_em)
      order by c.incluido_em)
    from public.tarefa_convidados_sem_cadastro c left join public.fornecedores f on f.id = c.fornecedor_id
    where c.tarefa_id = p_tarefa and c.ativo), '[]'::jsonb);
end $$;
revoke execute on function public.fn_tarefa_convidados_lista(uuid) from public, anon;
grant execute on function public.fn_tarefa_convidados_lista(uuid) to authenticated;

-- grava a lista inteira: itens com "id" ficam (nome pode mudar); sem "id" entram; os ativos ausentes saem.
-- Item novo: {email, nome, fornecedor_id} — com fornecedor e sem e-mail, usa o e-mail do cadastro dele.
create or replace function public.fn_tarefa_convidados_salvar(p_tarefa uuid, p_lista jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.tarefas; v_uid uuid := auth.uid(); it jsonb; c public.tarefa_convidados_sem_cadastro; f public.fornecedores;
  v_email text; v_nome text; v_forn uuid; v_cad boolean; v_id uuid;
  v_manter uuid[] := '{}'; v_novos uuid[] := '{}'; v_saem uuid[] := '{}'; v_total int; v_envia boolean;
begin
  if v_uid is null or public.fn_perfil_atual() is null then raise exception 'tarefa:sem_acesso'; end if;
  select * into t from public.tarefas where id = p_tarefa for update;
  if not found or not public.fn_tarefa_pode_editar(p_tarefa) then raise exception 'tarefa:sem_acesso'; end if;
  if t.tipo is distinct from 'reuniao' then raise exception 'tarefa:convidados_so_reuniao'; end if;
  if not t.ativo or t.status in ('cancelada', 'concluida') then raise exception 'tarefa:reuniao_encerrada'; end if;
  p_lista := coalesce(p_lista, '[]'::jsonb);
  if jsonb_typeof(p_lista) <> 'array' then raise exception 'tarefa:lista_invalida'; end if;
  if jsonb_array_length(p_lista) > 30 then raise exception 'tarefa:convidados_limite'; end if;

  -- ficam (e o nome pode mudar)
  for it in select * from jsonb_array_elements(p_lista) loop
    if nullif(it->>'id', '') is null then continue; end if;
    v_id := (it->>'id')::uuid;
    select * into c from public.tarefa_convidados_sem_cadastro where id = v_id and tarefa_id = p_tarefa and ativo;
    if not found then continue; end if;
    v_manter := v_manter || v_id;
    v_nome := left(nullif(btrim(regexp_replace(coalesce(it->>'nome', ''), '\s+', ' ', 'g')), ''), 160);
    if v_nome is distinct from c.nome then
      update public.tarefa_convidados_sem_cadastro set nome = v_nome where id = v_id;
    end if;
  end loop;

  -- saem
  for c in select * from public.tarefa_convidados_sem_cadastro
           where tarefa_id = p_tarefa and ativo and not (id = any (v_manter)) loop
    update public.tarefa_convidados_sem_cadastro set ativo = false, removido_por = v_uid, removido_em = now() where id = c.id;
    insert into public.tarefa_historico (tarefa_id, autor_id, tipo, de)
    values (p_tarefa, v_uid, 'convidado_removido', public.fn_tarefa_convidado_rotulo(c));
    v_saem := v_saem || c.id;
  end loop;

  -- entram
  for it in select * from jsonb_array_elements(p_lista) loop
    if nullif(it->>'id', '') is not null then continue; end if;
    v_forn := nullif(it->>'fornecedor_id', '')::uuid;
    v_email := lower(btrim(coalesce(it->>'email', '')));
    v_nome := left(nullif(btrim(regexp_replace(coalesce(it->>'nome', ''), '\s+', ' ', 'g')), ''), 160);
    v_cad := false;
    if v_forn is not null then
      select * into f from public.fornecedores where id = v_forn and coalesce(ativo, true);
      if not found then raise exception 'tarefa:fornecedor_invalido'; end if;
      if v_email = '' then
        v_email := lower(substring(coalesce(f.email, '') from '[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+'));
        if v_email is null then raise exception 'tarefa:fornecedor_sem_email: %', f.nome; end if;
        v_cad := true;
      end if;
    end if;
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160 then
      raise exception 'tarefa:convidado_email_invalido: %', v_email;
    end if;
    if exists (select 1 from public.usuarios where lower(email) = v_email and ativo) then
      if v_cad then raise exception 'tarefa:convidado_tem_conta: e-mail do cadastro de %', f.nome; end if;
      raise exception 'tarefa:convidado_tem_conta: %', v_email;
    end if;
    if exists (select 1 from public.tarefa_convidados_sem_cadastro where tarefa_id = p_tarefa and ativo and lower(email) = v_email) then
      continue;  -- já convidado
    end if;
    insert into public.tarefa_convidados_sem_cadastro (tarefa_id, email, nome, fornecedor_id, email_do_cadastro, incluido_por)
    values (p_tarefa, v_email, v_nome, v_forn, v_cad, v_uid) returning * into c;
    insert into public.tarefa_historico (tarefa_id, autor_id, tipo, para)
    values (p_tarefa, v_uid, 'convidado_incluido', public.fn_tarefa_convidado_rotulo(c));
    v_novos := v_novos || c.id;
  end loop;

  select count(*) into v_total from public.tarefa_convidados_sem_cadastro where tarefa_id = p_tarefa and ativo;
  if v_total > 30 then raise exception 'tarefa:convidados_limite'; end if;

  -- convite / cancelamento só para reunião que ainda não terminou
  v_envia := coalesce(public.fn_tarefa_reuniao_fim(t.dados_tipo) > now(), false);
  if v_envia and cardinality(v_novos) > 0 then perform public.fn_tarefa_email_enfileirar(p_tarefa, 'externo_convite', v_novos); end if;
  if v_envia and cardinality(v_saem) > 0 then perform public.fn_tarefa_email_enfileirar(p_tarefa, 'externo_cancelar', v_saem); end if;
  return jsonb_build_object('incluidos', cardinality(v_novos), 'retirados', cardinality(v_saem), 'total', v_total, 'envia', v_envia);
end $$;
revoke execute on function public.fn_tarefa_convidados_salvar(uuid, jsonb) from public, anon;
grant execute on function public.fn_tarefa_convidados_salvar(uuid, jsonb) to authenticated;

-- reunião alterada / cancelada / reaberta ⇒ fila para os convidados sem cadastro
create or replace function public.fn_trg_tarefa_convidados_reuniao()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ids uuid[];
begin
  if old.tipo is distinct from 'reuniao' then return null; end if;
  select array_agg(id) into v_ids from public.tarefa_convidados_sem_cadastro where tarefa_id = new.id and ativo;
  if v_ids is null then return null; end if;
  if (new.status = 'cancelada' and old.status is distinct from 'cancelada') or (old.ativo and not new.ativo)
     or new.tipo is distinct from 'reuniao' then
    if coalesce(public.fn_tarefa_reuniao_fim(old.dados_tipo) > now(), false) then
      perform public.fn_tarefa_email_enfileirar(new.id, 'externo_cancelar', v_ids);
    end if;
  elsif old.status = 'cancelada' and new.status <> 'cancelada' and new.ativo then
    if coalesce(public.fn_tarefa_reuniao_fim(new.dados_tipo) > now(), false) then
      perform public.fn_tarefa_email_enfileirar(new.id, 'externo_convite', v_ids);
    end if;
  elsif new.ativo and new.status <> 'cancelada'
        and (new.titulo is distinct from old.titulo or new.dados_tipo is distinct from old.dados_tipo) then
    if coalesce(public.fn_tarefa_reuniao_fim(new.dados_tipo) > now(), false) then
      perform public.fn_tarefa_email_enfileirar(new.id, 'externo_atualizar', v_ids);
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.fn_trg_tarefa_convidados_reuniao() from public, anon, authenticated;
create or replace trigger trg_tarefa_convidados_reuniao
  after update of tipo, titulo, dados_tipo, status, ativo on public.tarefas
  for each row execute function public.fn_trg_tarefa_convidados_reuniao();

-- ── 2. Lembretes (24 h e 1 h antes) ──────────────────────────────────────
create table if not exists public.tarefa_reuniao_lembretes (
  tarefa_id uuid not null references public.tarefas(id),
  tipo      text not null check (tipo in ('24h', '1h')),
  inicio    timestamptz not null,
  criado_em timestamptz not null default now(),
  primary key (tarefa_id, tipo, inicio)
);
alter table public.tarefa_reuniao_lembretes enable row level security;
revoke all on public.tarefa_reuniao_lembretes from public, anon, authenticated;

-- põe os lembretes que venceram na fila e devolve quantos e-mails de tarefa estão pendentes (cron tarefas-emails).
-- 24 h: entre 24 h e 3 h antes; 1 h: entre 60 e 10 min antes. Reunião criada depois do momento do lembrete não o recebe
-- (o convite acabou de sair).
create or replace function public.fn_tarefa_email_rotina()
returns int language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select t.id, t.criado_em, public.fn_presenca_hora(t.dados_tipo->>'inicio') as ini
    from public.tarefas t
    where t.tipo = 'reuniao' and t.ativo and t.status not in ('cancelada', 'concluida')
      and public.fn_presenca_hora(t.dados_tipo->>'inicio') between now() and now() + interval '25 hours'
  loop
    if now() >= r.ini - interval '24 hours' and now() < r.ini - interval '3 hours' and r.criado_em < r.ini - interval '24 hours' then
      insert into public.tarefa_reuniao_lembretes (tarefa_id, tipo, inicio) values (r.id, '24h', r.ini) on conflict do nothing;
      if found then perform public.fn_tarefa_email_enfileirar(r.id, 'lembrete_24h', null); end if;
    end if;
    if now() >= r.ini - interval '60 minutes' and now() < r.ini - interval '10 minutes' and r.criado_em < r.ini - interval '60 minutes' then
      insert into public.tarefa_reuniao_lembretes (tarefa_id, tipo, inicio) values (r.id, '1h', r.ini) on conflict do nothing;
      if found then perform public.fn_tarefa_email_enfileirar(r.id, 'lembrete_1h', null); end if;
    end if;
  end loop;
  return public.fn_tarefa_email_pendentes();
end $$;
revoke execute on function public.fn_tarefa_email_rotina() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'tarefas-emails') then
    perform cron.unschedule('tarefas-emails');
  end if;
  perform cron.schedule('tarefas-emails', '* * * * *', $c$
  select net.http_post(
    url := 'https://wfymnmlinonvdqfucjya.supabase.co/functions/v1/enviar-email-tarefa',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8'
    ),
    body := '{"acao":"drenar"}'::jsonb
  ) where public.fn_tarefa_email_rotina() > 0$c$);
end $$;

-- ── 3. Lista de presença com os convidados sem cadastro ──────────────────
create or replace function public.fn_presenca_convidados(p_tarefa uuid)
returns table(uid uuid, nome text, email text) language sql stable security definer set search_path = public as $$
  select u.id, u.nome_completo, u.email from public.usuarios u
  where u.ativo and coalesce(btrim(u.email), '') <> '' and u.id in (
    select criado_por from public.tarefas where id = p_tarefa
    union select usuario_id from public.tarefa_participantes where tarefa_id = p_tarefa)
  union all
  select null::uuid, coalesce(c.nome, (select f.nome from public.fornecedores f where f.id = c.fornecedor_id), c.email), c.email
  from public.tarefa_convidados_sem_cadastro c where c.tarefa_id = p_tarefa and c.ativo;
$$;
revoke execute on function public.fn_presenca_convidados(uuid) from public, anon, authenticated;

-- a assinatura é do convidado: o mesmo usuário ou, sem cadastro, o mesmo e-mail
create or replace function public.fn_presenca_eh_convidado(p_tarefa uuid, p_uid uuid, p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fn_presenca_convidados(p_tarefa) x
                 where (p_uid is not null and x.uid = p_uid) or (x.uid is null and lower(x.email) = lower(p_email)));
$$;
revoke execute on function public.fn_presenca_eh_convidado(uuid, uuid, text) from public, anon, authenticated;

create table if not exists public.presenca_notificacoes_ext (
  id           uuid primary key default gen_random_uuid(),
  lista_id     uuid not null references public.presenca_listas(id),
  convidado_id uuid not null references public.tarefa_convidados_sem_cadastro(id),
  para_email   text not null,
  tentativas   int  not null default 0,
  erro         text,
  enviado_em   timestamptz,
  criado_em    timestamptz not null default now(),
  unique (lista_id, convidado_id)
);
create index if not exists idx_presenca_notif_ext_pend on public.presenca_notificacoes_ext (criado_em) where enviado_em is null;
alter table public.presenca_notificacoes_ext enable row level security;
revoke all on public.presenca_notificacoes_ext from public, anon, authenticated;
grant select, insert, update on public.presenca_notificacoes_ext to service_role;

create table if not exists public.presenca_convites_ext (
  id           uuid primary key default gen_random_uuid(),
  lista_id     uuid not null references public.presenca_listas(id),
  convidado_id uuid not null references public.tarefa_convidados_sem_cadastro(id),
  token_hash   text not null unique,
  criado_em    timestamptz not null default now(),
  usado_em     timestamptz
);
alter table public.presenca_convites_ext enable row level security;
revoke all on public.presenca_convites_ext from public, anon, authenticated;

create or replace function public.fn_presenca_rotina()
returns integer language plpgsql security definer set search_path = public as $$
declare l record; v_pend int;
begin
  for l in
    select pl.id, pl.tarefa_id from public.presenca_listas pl join public.tarefas t on t.id = pl.tarefa_id
    where pl.email_enfileirado_em is null and pl.encerrada_em is null and t.ativo and t.status <> 'cancelada'
      and pl.inicio_reuniao + interval '10 minutes' <= now() and pl.inicio_reuniao > now() - interval '6 hours'
    for update of pl skip locked
  loop
    insert into public.presenca_notificacoes (lista_id, usuario_id, para_email)
    select l.id, x.uid, x.email from public.fn_presenca_convidados(l.tarefa_id) x where x.uid is not null
    on conflict (lista_id, usuario_id) do nothing;
    insert into public.presenca_notificacoes_ext (lista_id, convidado_id, para_email)
    select l.id, c.id, c.email from public.tarefa_convidados_sem_cadastro c where c.tarefa_id = l.tarefa_id and c.ativo
    on conflict (lista_id, convidado_id) do nothing;
    update public.presenca_listas set email_enfileirado_em = now() where id = l.id;
  end loop;
  select (select count(*) from public.presenca_notificacoes where enviado_em is null and tentativas < 5)
       + (select count(*) from public.presenca_notificacoes_ext where enviado_em is null and tentativas < 5) into v_pend;
  return v_pend;
end $$;
revoke execute on function public.fn_presenca_rotina() from public, anon, authenticated;

-- link pessoal do convidado sem cadastro (presenca-emails)
create or replace function public.fn_presenca_convite_ext_emitir(p_notificacao uuid, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n public.presenca_notificacoes_ext; t public.tarefas; c public.tarefa_convidados_sem_cadastro; l public.presenca_listas;
begin
  select * into n from public.presenca_notificacoes_ext where id = p_notificacao;
  if not found then return null; end if;
  select * into c from public.tarefa_convidados_sem_cadastro where id = n.convidado_id;
  if not c.ativo then return null; end if;
  select * into l from public.presenca_listas where id = n.lista_id;
  select * into t from public.tarefas where id = l.tarefa_id;
  insert into public.presenca_convites_ext (lista_id, convidado_id, token_hash) values (n.lista_id, n.convidado_id, p_token_hash);
  return jsonb_build_object('nome', c.nome, 'fornecedor', (select nome from public.fornecedores where id = c.fornecedor_id),
    'titulo', t.titulo, 'codigo', t.codigo, 'inicio', t.dados_tipo->>'inicio',
    'formato', t.dados_tipo->>'formato', 'local', t.dados_tipo->>'local', 'fecha_em', l.fecha_em,
    'organizador_email', (select email from public.usuarios where id = t.criado_por and ativo),
    'ja_assinou', exists (select 1 from public.presenca_assinaturas a where a.lista_id = l.id and lower(a.email) = lower(c.email)));
end $$;
revoke execute on function public.fn_presenca_convite_ext_emitir(uuid, text) from public, anon, authenticated;

create or replace function public.fn_publico_presenca_lista(p_lista_token text default null, p_convite text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  l public.presenca_listas; t public.tarefas; c public.presenca_convites; ce public.presenca_convites_ext;
  g public.tarefa_convidados_sem_cadastro; tm public.presenca_termos_imagem;
  u public.usuarios; v_uid uuid; v_ext boolean := false; v_ja boolean := false; v_ant public.presenca_assinaturas;
begin
  if nullif(p_convite, '') is not null then
    select * into c from public.presenca_convites where token_hash = public.fn_presenca_hash(p_convite);
    if found then
      select * into l from public.presenca_listas where id = c.lista_id;
      v_uid := c.usuario_id;
    else
      select * into ce from public.presenca_convites_ext where token_hash = public.fn_presenca_hash(p_convite);
      if not found then return jsonb_build_object('encontrado', false); end if;
      select * into l from public.presenca_listas where id = ce.lista_id;
      select * into g from public.tarefa_convidados_sem_cadastro where id = ce.convidado_id;
      v_ext := true;
    end if;
  elsif nullif(p_lista_token, '') is not null then
    select * into l from public.presenca_listas where token = p_lista_token;
    if not found then return jsonb_build_object('encontrado', false); end if;
    if auth.uid() is not null and public.fn_perfil_atual() is not null then v_uid := auth.uid(); end if;
  else
    return jsonb_build_object('encontrado', false);
  end if;
  select * into t from public.tarefas where id = l.tarefa_id;
  select * into tm from public.presenca_termos_imagem where vigente;
  if v_uid is not null then
    select * into u from public.usuarios where id = v_uid;
    v_ja := exists (select 1 from public.presenca_assinaturas where lista_id = l.id and usuario_id = v_uid);
    select * into v_ant from public.presenca_assinaturas where usuario_id = v_uid order by assinado_em desc limit 1;
  elsif v_ext then
    v_ja := exists (select 1 from public.presenca_assinaturas where lista_id = l.id and lower(email) = lower(g.email));
    select * into v_ant from public.presenca_assinaturas where usuario_id is null and lower(email) = lower(g.email)
      order by assinado_em desc limit 1;
  end if;
  return jsonb_build_object(
    'encontrado', true, 'titulo', t.titulo, 'codigo', t.codigo,
    'inicio', t.dados_tipo->>'inicio', 'fim', t.dados_tipo->>'fim', 'formato', t.dados_tipo->>'formato', 'local', t.dados_tipo->>'local',
    'aberta', public.fn_presenca_aberta(l), 'abre_em', l.abre_em,
    'fecha_em', case when coalesce(l.reaberta_ate > l.fecha_em, false) then l.reaberta_ate else l.fecha_em end,
    'encerrada', l.encerrada_em is not null, 'pessoal', v_uid is not null or v_ext, 'ja_assinou', v_ja,
    'pre', case
      when v_uid is not null then jsonb_build_object(
        'nome', u.nome_completo, 'email', u.email, 'telefone', coalesce(v_ant.telefone, u.telefone),
        'sexo_genero', v_ant.sexo_genero, 'sexo_genero_outro', v_ant.sexo_genero_outro, 'cor_raca', v_ant.cor_raca,
        'faixa_etaria', v_ant.faixa_etaria)
      when v_ext then jsonb_build_object(
        'nome', coalesce(g.nome, v_ant.nome), 'email', g.email, 'telefone', v_ant.telefone,
        'sexo_genero', v_ant.sexo_genero, 'sexo_genero_outro', v_ant.sexo_genero_outro, 'cor_raca', v_ant.cor_raca,
        'faixa_etaria', v_ant.faixa_etaria)
      end,
    'termo', jsonb_build_object('id', tm.id, 'versao', tm.versao, 'texto', tm.texto, 'sha256', tm.sha256));
end $$;
revoke execute on function public.fn_publico_presenca_lista(text, text) from public;
grant execute on function public.fn_publico_presenca_lista(text, text) to anon, authenticated;

create or replace function public.fn_publico_presenca_assinar(p_lista_token text, p_convite text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l public.presenca_listas; c public.presenca_convites; ce public.presenca_convites_ext; g public.tarefa_convidados_sem_cadastro;
  tm public.presenca_termos_imagem; u public.usuarios;
  v_uid uuid; v_ext boolean := false; v_origem text; v_email text; v_nome text; v_tel text; v_img boolean; v_n int; v_conv boolean;
begin
  if nullif(p_convite, '') is not null then
    select * into c from public.presenca_convites where token_hash = public.fn_presenca_hash(p_convite) for update;
    if found then
      select * into l from public.presenca_listas where id = c.lista_id for update;
      v_uid := c.usuario_id;
    else
      select * into ce from public.presenca_convites_ext where token_hash = public.fn_presenca_hash(p_convite) for update;
      if not found then raise exception 'presenca:link_invalido'; end if;
      select * into l from public.presenca_listas where id = ce.lista_id for update;
      select * into g from public.tarefa_convidados_sem_cadastro where id = ce.convidado_id;
      v_ext := true;
    end if;
    v_origem := 'convite';
  else
    select * into l from public.presenca_listas where token = coalesce(p_lista_token, '') for update;
    if not found then raise exception 'presenca:lista_inexistente'; end if;
    v_origem := 'qr';
    if auth.uid() is not null and public.fn_perfil_atual() is not null then v_uid := auth.uid(); end if;
  end if;
  if not public.fn_presenca_aberta(l) then raise exception 'presenca:lista_fechada'; end if;
  select * into tm from public.presenca_termos_imagem where vigente;
  if tm.id is null or (p_dados->>'termo_id') is distinct from tm.id::text then raise exception 'presenca:termo_mudou'; end if;
  if coalesce(p_dados->>'imagem_autoriza', '') not in ('true', 'false') then raise exception 'presenca:imagem_obrigatoria'; end if;
  v_img := (p_dados->>'imagem_autoriza')::boolean;
  v_nome := btrim(regexp_replace(coalesce(p_dados->>'nome', ''), '\s+', ' ', 'g'));
  v_email := lower(btrim(coalesce(p_dados->>'email', '')));
  v_tel := nullif(regexp_replace(coalesce(p_dados->>'telefone', ''), '\D', '', 'g'), '');
  if length(v_nome) < 3 then raise exception 'presenca:nome_invalido'; end if;
  if v_tel is not null and length(v_tel) not between 10 and 13 then raise exception 'presenca:telefone_invalido'; end if;
  if v_uid is not null then
    select * into u from public.usuarios where id = v_uid;
    v_email := lower(u.email);
  else
    if v_ext then v_email := lower(g.email); end if;   -- link pessoal: o e-mail é o do convite
    if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'presenca:email_invalido'; end if;
    select id into v_uid from public.usuarios where lower(email) = v_email and ativo limit 1;
  end if;
  if coalesce(p_dados->>'sexo_genero', '') not in ('mulher','homem','outro','prefere_nao_responder') then raise exception 'presenca:sexo_obrigatorio'; end if;
  if coalesce(p_dados->>'cor_raca', '') not in ('branca','preta','parda','amarela','indigena','prefere_nao_responder') then raise exception 'presenca:raca_obrigatoria'; end if;
  if coalesce(p_dados->>'faixa_etaria', '') not in ('ate_17','18_24','25_29','30_39','40_49','50_59','60_mais','prefere_nao_responder') then
    raise exception 'presenca:idade_obrigatoria';
  end if;
  v_conv := public.fn_presenca_eh_convidado(l.tarefa_id, v_uid, v_email);
  select count(*) into v_n from public.presenca_assinaturas where lista_id = l.id;
  if v_n >= 1000 then raise exception 'presenca:lista_cheia'; end if;
  begin
    insert into public.presenca_assinaturas (lista_id, usuario_id, nome, email, telefone, sexo_genero, sexo_genero_outro,
      cor_raca, faixa_etaria, convidado_inicial, origem, imagem_autoriza, termo_id, termo_sha256)
    values (l.id, v_uid, v_nome, v_email, v_tel, p_dados->>'sexo_genero',
      case when p_dados->>'sexo_genero' = 'outro' then left(nullif(btrim(p_dados->>'sexo_genero_outro'), ''), 60) end,
      p_dados->>'cor_raca', p_dados->>'faixa_etaria', v_conv, v_origem, v_img, tm.id, tm.sha256);
  exception when unique_violation then
    raise exception 'presenca:ja_assinou';
  end;
  if c.id is not null then update public.presenca_convites set usado_em = now() where id = c.id; end if;
  if ce.id is not null then update public.presenca_convites_ext set usado_em = now() where id = ce.id; end if;
  return jsonb_build_object('ok', true, 'nome', v_nome, 'convidado', v_conv);
end $$;
revoke execute on function public.fn_publico_presenca_assinar(text, text, jsonb) from public;
grant execute on function public.fn_publico_presenca_assinar(text, text, jsonb) to anon, authenticated;

-- "convidados que assinaram": usuário pelo id; sem cadastro pelo e-mail
create or replace function public.fn_presenca_da_tarefa(p_tarefa uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l public.presenca_listas; v_conv int; v_assin int; v_conv_assin int;
begin
  if not public.fn_pode_ver_tarefa(p_tarefa) then raise exception 'presenca:sem_acesso'; end if;
  select * into l from public.presenca_listas where tarefa_id = p_tarefa;
  if not found then return null; end if;
  select count(*) into v_assin from public.presenca_assinaturas where lista_id = l.id;
  select count(*), count(*) filter (where exists (select 1 from public.presenca_assinaturas a where a.lista_id = l.id
           and (a.usuario_id = x.uid or (x.uid is null and lower(a.email) = lower(x.email)))))
    into v_conv, v_conv_assin from public.fn_presenca_convidados(p_tarefa) x;
  return jsonb_build_object('id', l.id, 'aberta', public.fn_presenca_aberta(l), 'abre_em', l.abre_em,
    'fecha_em', greatest(l.fecha_em, coalesce(l.reaberta_ate, l.fecha_em)), 'encerrada_em', l.encerrada_em,
    'email_enviado_em', l.email_enfileirado_em, 'assinaturas', v_assin, 'convidados', v_conv,
    'convidados_assinaram', v_conv_assin, 'pode_gerir', public.fn_presenca_pode_gerir(l.id),
    'token', case when public.fn_presenca_pode_gerir(l.id) then l.token end);
end $$;

create or replace function public.fn_presenca_detalhe(p_lista uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare l public.presenca_listas; t public.tarefas; v_gerir boolean; v_sens boolean;
begin
  select * into l from public.presenca_listas where id = p_lista;
  if not found or not public.fn_pode_ver_tarefa(l.tarefa_id) then raise exception 'presenca:sem_acesso'; end if;
  select * into t from public.tarefas where id = l.tarefa_id;
  v_gerir := public.fn_presenca_pode_gerir(p_lista); v_sens := public.fn_presenca_ve_sensivel();
  return jsonb_build_object(
    'lista', jsonb_build_object('id', l.id, 'aberta', public.fn_presenca_aberta(l), 'abre_em', l.abre_em,
      'fecha_em', greatest(l.fecha_em, coalesce(l.reaberta_ate, l.fecha_em)), 'encerrada_em', l.encerrada_em,
      'email_enviado_em', l.email_enfileirado_em, 'token', case when v_gerir then l.token end),
    'tarefa', jsonb_build_object('id', t.id, 'codigo', t.codigo, 'titulo', t.titulo, 'dados', t.dados_tipo,
      'atividade', (select jsonb_build_object('codigo', a.codigo, 'nome', a.nome_pt) from public.atividades a where a.id = t.atividade_id),
      'organizador', (select nome_completo from public.usuarios where id = t.criado_por)),
    'pode_gerir', v_gerir, 've_sensivel', v_sens,
    'assinaturas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'email', a.email, 'interno', a.usuario_id is not null, 'origem', a.origem,
        'convidado', a.convidado_inicial, 'assinado_em', a.assinado_em,
        'telefone', case when v_gerir then a.telefone end,
        'sexo_genero', case when v_sens then a.sexo_genero end,
        'sexo_genero_outro', case when v_sens then a.sexo_genero_outro end,
        'cor_raca', case when v_sens then a.cor_raca end,
        'faixa_etaria', case when v_sens then a.faixa_etaria end,
        'imagem', case when not a.imagem_autoriza then 'nao' when a.imagem_revogada_em is not null then 'retirada' else 'sim' end,
        'imagem_revogada_em', a.imagem_revogada_em, 'termo_versao', tm.versao) order by a.assinado_em)
      from public.presenca_assinaturas a join public.presenca_termos_imagem tm on tm.id = a.termo_id
      where a.lista_id = l.id), '[]'::jsonb),
    'convidados', coalesce((select jsonb_agg(jsonb_build_object('nome', x.nome, 'sem_cadastro', x.uid is null,
        'assinou', exists (select 1 from public.presenca_assinaturas a where a.lista_id = l.id
                           and (a.usuario_id = x.uid or (x.uid is null and lower(a.email) = lower(x.email))))) order by x.nome)
      from public.fn_presenca_convidados(t.id) x), '[]'::jsonb),
    'totais', (select jsonb_build_object(
        'sexo', coalesce((select jsonb_object_agg(k, n) from (select sexo_genero k, count(*) n from public.presenca_assinaturas where lista_id = l.id group by 1) s), '{}'::jsonb),
        'raca', coalesce((select jsonb_object_agg(k, n) from (select cor_raca k, count(*) n from public.presenca_assinaturas where lista_id = l.id group by 1) s), '{}'::jsonb),
        'faixa', coalesce((select jsonb_object_agg(k, n) from (select coalesce(faixa_etaria, 'sem_registro') k, count(*) n from public.presenca_assinaturas where lista_id = l.id group by 1) s), '{}'::jsonb))));
end $$;

create or replace function public.fn_presenca_painel(p_inicio date default null, p_fim date default null,
  p_atividade uuid default null, p_formato text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if public.fn_perfil_atual() is null then raise exception 'presenca:sem_acesso'; end if;
  with ls as (
    select l.*, t.codigo, t.titulo, t.status as t_status, t.dados_tipo, t.atividade_id,
           (select count(*) from public.fn_presenca_convidados(t.id)) as n_conv
    from public.presenca_listas l join public.tarefas t on t.id = l.tarefa_id
    where t.ativo and public.fn_pode_ver_tarefa(t.id)
      and (p_inicio is null or l.inicio_reuniao >= (p_inicio::text || ' 00:00-05')::timestamptz)
      and (p_fim is null or l.inicio_reuniao < ((p_fim + 1)::text || ' 00:00-05')::timestamptz)
      and (p_atividade is null or t.atividade_id = p_atividade)
      and (p_formato is null or t.dados_tipo->>'formato' = p_formato)
  ), ass as (
    select a.*, ls.n_conv, public.fn_presenca_eh_convidado(ls.tarefa_id, a.usuario_id, a.email) as e_conv
    from public.presenca_assinaturas a join ls on ls.id = a.lista_id
  )
  select jsonb_build_object(
    'reunioes', coalesce((select jsonb_agg(jsonb_build_object(
        'id', ls.id, 'tarefa_id', ls.tarefa_id, 'codigo', ls.codigo, 'titulo', ls.titulo, 'inicio', ls.inicio_reuniao,
        'formato', ls.dados_tipo->>'formato', 'cancelada', ls.t_status = 'cancelada',
        'atividade', (select codigo from public.atividades where id = ls.atividade_id),
        'aberta', public.fn_presenca_aberta((select pl from public.presenca_listas pl where pl.id = ls.id)), 'convidados', ls.n_conv,
        'assinaturas', (select count(*) from ass where ass.lista_id = ls.id),
        'convidados_assinaram', (select count(*) from ass where ass.lista_id = ls.id and ass.e_conv),
        'sem_convite', (select count(*) from ass where ass.lista_id = ls.id and not ass.convidado_inicial),
        'sem_imagem', (select count(*) from ass where ass.lista_id = ls.id and (not ass.imagem_autoriza or ass.imagem_revogada_em is not null)),
        'pode_gerir', public.fn_presenca_pode_gerir(ls.id)
      ) order by ls.inicio_reuniao desc) from ls), '[]'::jsonb),
    'indicadores', jsonb_build_object(
      'reunioes_realizadas', (select count(*) from ls where ls.t_status <> 'cancelada' and ls.inicio_reuniao <= now()),
      'presencas', (select count(*) from ass),
      'pessoas', (select count(distinct coalesce(usuario_id::text, email)) from ass),
      'internos', (select count(*) from ass where usuario_id is not null),
      'externos', (select count(*) from ass where usuario_id is null),
      'sem_convite', (select count(*) from ass where not convidado_inicial),
      'convidados', (select coalesce(sum(n_conv), 0) from ls where ls.t_status <> 'cancelada' and ls.inicio_reuniao <= now()),
      'convidados_assinaram', (select count(*) from ass where e_conv),
      'sem_imagem', (select count(*) from ass where not imagem_autoriza or imagem_revogada_em is not null),
      'sexo', coalesce((select jsonb_object_agg(k, n) from (select sexo_genero k, count(*) n from ass group by 1) s), '{}'::jsonb),
      'raca', coalesce((select jsonb_object_agg(k, n) from (select cor_raca k, count(*) n from ass group by 1) s), '{}'::jsonb),
      'faixa', coalesce((select jsonb_object_agg(k, n) from (select coalesce(faixa_etaria, 'sem_registro') k, count(*) n from ass group by 1) s), '{}'::jsonb),
      'formato', coalesce((select jsonb_object_agg(k, n) from (select coalesce(dados_tipo->>'formato', '—') k, count(*) n from ls group by 1) s), '{}'::jsonb)))
  into v;
  return v;
end $$;

-- ── 4. ROPA (TRAT-008: lista de presença e convites das reuniões) ────────
update public.lgpd_tratamentos set
  tabelas = (select array_agg(distinct x) from unnest(tabelas || array['tarefa_convidados_sem_cadastro', 'presenca_notificacoes_ext', 'presenca_convites_ext']) x),
  categorias_dados = (select array_agg(distinct x) from unnest(categorias_dados || array['e-mail e nome de convidados sem cadastro (e fornecedor que representam)']) x),
  categorias_titulares = (select array_agg(distinct x) from unnest(categorias_titulares || array['convidados de reunião sem conta na plataforma (inclusive representantes de fornecedores)']) x),
  finalidade = 'Convidar para as reuniões do projeto (convite de agenda, atualização, cancelamento e lembretes por e-mail, inclusive a quem não tem conta na plataforma), registrar a presença (prestação de contas aos financiadores), contar reuniões e participantes, produzir indicadores de gênero e raça exigidos pelos financiadores e registrar quem autorizou o uso da própria imagem.',
  operadores = 'Supabase (banco e funções); Google (Gmail: envio de convites, lembretes e do link da lista); Vercel (hospedagem)',
  medidas_seguranca = 'Escrita só por funções do banco; tabelas sem policy nem grant; link pessoal guardado só como SHA-256; e-mail único por lista; convidado sem cadastro nunca recebe link do painel nem conta, e o convite dele não mostra os e-mails dos outros convidados; e-mail de fornecedor vindo do cadastro não aparece na tela; exportações registradas (presenca_exportacoes); trilha de alterações no audit_log.',
  atualizado_em = now()
where codigo = 'TRAT-008';
