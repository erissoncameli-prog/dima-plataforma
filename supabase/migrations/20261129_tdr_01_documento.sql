-- TDR · Fase 1 do plano de construção do documento (docs/tdr/plano-construcao.md, 29/11/2026)
--
-- O texto do TDR passa a ter revisões numeradas e imutáveis (com SHA-256), propostas de alteração com
-- autor/data/hora/decisão, comentários com respostas, registro de arquivos e uma trilha única de eventos.
-- Os campos de texto de tdrs (objeto_pt, escopo_pt, …) viram CACHE da revisão vigente: só as funções
-- gravam (trg_tdr_doc_guarda_campos). Tudo é gravado por função SECURITY DEFINER com auth.uid() e a hora
-- do servidor; as tabelas não têm policy nem grant de escrita para o cliente.
--
-- Seções: até chegarem os modelos oficiais de PF e PJ, o catálogo usa os campos que o TDR já tinha
-- (tdr_doc_secoes_modelo.campo_legado). Seção nova do modelo entra no catálogo sem campo_legado.
-- Proposta = troca do texto de UMA seção (antes → depois). A Fase 2 (editor) refina por trecho.
--
-- Quem faz o quê (fn_tdr_doc_pode): ver = quem vê o TDR; comentar = quem vê (menos visualizador) até a
-- aprovação; editar direto = a elaboradora (elaborador_id, senão criado_por) na elaboração/correção;
-- propor = quem edita o TDR, a equipe e a coordenação na elaboração, a equipe e a coordenação na avaliação;
-- decidir = na elaboração a elaboradora, o responsável/substituto da atividade ou a coordenação; da
-- avaliação em diante só a coordenação; NUNCA quem propôs (nem quem acionou o agente).
-- Enviar à UNESCO e aprovar com proposta pendente é recusado (PROPOSTAS_PENDENTES).
--
-- O _sql_editor.sql complementa: tipos de aviso novos no sino, exclusão em cascata ao apagar um TDR
-- (apagar_tdr) e trava contra exclusão direta dos registros.

-- ── 1. catálogo de seções ───────────────────────────────────────────────
create table if not exists public.tdr_doc_secoes_modelo (
  codigo        text primary key,
  titulo        text not null,
  orientacao    text,
  ordem         integer not null,
  obrigatoria   boolean not null default true,
  tipo_tdr      text not null default 'ambos' check (tipo_tdr in ('PF','PJ','ambos')),
  campo_legado  text unique,
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now()
);
insert into public.tdr_doc_secoes_modelo (codigo, titulo, orientacao, ordem, obrigatoria, tipo_tdr, campo_legado) values
  ('objeto',       'Objeto',                          'O que será contratado, em uma ou duas frases.',                     10, true,  'ambos', 'objeto_pt'),
  ('escopo',       'Escopo e atividades',             'O que o contratado vai fazer, como e onde.',                        20, true,  'ambos', 'escopo_pt'),
  ('formacao',     'Formação mínima',                 'Formação exigida do consultor.',                                    30, true,  'PF',    'formacao_minima_pt'),
  ('experiencia',  'Experiência exigida',             'Tempo e tipo de experiência exigidos.',                             40, true,  'ambos', 'experiencia_requerida_pt'),
  ('area_atuacao', 'Área de atuação',                 'Área de conhecimento ou de atuação do consultor.',                  50, false, 'PF',    'area_atuacao_pt'),
  ('equipe',       'Equipe técnica mínima',           'Funções, formação e experiência da equipe da empresa.',             60, true,  'PJ',    'equipe_minima_pt'),
  ('atestados',    'Atestados de capacidade técnica', 'Atestados que a empresa deve apresentar.',                          70, true,  'PJ',    'atestados_pt')
on conflict (codigo) do nothing;

-- ── 2. tabelas do documento ─────────────────────────────────────────────
create table if not exists public.tdr_doc_revisoes (
  id            uuid primary key default gen_random_uuid(),
  tdr_id        uuid not null references public.tdrs(id),
  numero        integer not null,
  conteudo      jsonb not null,               -- {"secoes":[{"codigo","titulo","texto"}]}
  sha256        text not null,
  origem        text not null check (origem in ('inicial','proposta','edicao_direta','importacao','unesco')),
  proposta_ids  uuid[] not null default '{}',
  fase          text not null,
  resumo        text,
  criado_por    uuid references public.usuarios(id),
  criado_em     timestamptz not null default now(),
  unique (tdr_id, numero)
);

create table if not exists public.tdr_doc_arquivos (
  id            uuid primary key default gen_random_uuid(),
  tdr_id        uuid not null references public.tdrs(id),
  tipo          text not null check (tipo in ('legado','arquivo_tdr','download','upload','unesco','gerado_envio')),
  revisao       integer,
  caminho       text not null,
  nome          text,
  sha256        text,
  etag          text,
  tamanho       bigint,
  observacao    text,
  criado_por    uuid references public.usuarios(id),
  criado_em     timestamptz not null default now()
);

create table if not exists public.tdr_doc_propostas (
  id               uuid primary key default gen_random_uuid(),
  tdr_id           uuid not null references public.tdrs(id),
  codigo           text not null,
  revisao_base     integer not null,
  secao            text not null references public.tdr_doc_secoes_modelo(codigo),
  antes            text not null default '',
  depois           text not null default '',
  justificativa    text not null,
  origem           text not null check (origem in ('plataforma','edicao_direta','arquivo','unesco','agente_ia')),
  autor_id         uuid not null references public.usuarios(id),
  autor_externo    text,
  arquivo_id       uuid references public.tdr_doc_arquivos(id),
  status           text not null default 'pendente' check (status in ('pendente','aceita','recusada','retirada','superada')),
  decidido_por     uuid references public.usuarios(id),
  decidido_em      timestamptz,
  motivo_decisao   text,
  revisao_gerada   integer,
  criado_em        timestamptz not null default now(),
  unique (tdr_id, codigo)
);
create index if not exists tdr_doc_propostas_tdr on public.tdr_doc_propostas (tdr_id, status);

create table if not exists public.tdr_doc_comentarios (
  id             uuid primary key default gen_random_uuid(),
  tdr_id         uuid not null references public.tdrs(id),
  secao          text references public.tdr_doc_secoes_modelo(codigo),
  proposta_id    uuid references public.tdr_doc_propostas(id),
  pai_id         uuid references public.tdr_doc_comentarios(id),
  revisao        integer,
  trecho         text,
  texto          text not null,
  autor_id       uuid not null references public.usuarios(id),
  criado_em      timestamptz not null default now(),
  resolvido_por  uuid references public.usuarios(id),
  resolvido_em   timestamptz
);
create index if not exists tdr_doc_comentarios_tdr on public.tdr_doc_comentarios (tdr_id);

create table if not exists public.tdr_doc_eventos (
  id             uuid primary key default gen_random_uuid(),
  tdr_id         uuid not null references public.tdrs(id),
  tipo           text not null check (tipo in ('revisao','proposta','aceita','recusada','superada','retirada','direta',
                                               'comentario','resposta','resolvido','arquivo','fase')),
  usuario_id     uuid references public.usuarios(id),   -- NULL só na carga inicial (sistema)
  proposta_id    uuid references public.tdr_doc_propostas(id),
  revisao        integer,
  comentario_id  uuid references public.tdr_doc_comentarios(id),
  arquivo_id     uuid references public.tdr_doc_arquivos(id),
  detalhes       jsonb not null default '{}'::jsonb,
  criado_em      timestamptz not null default clock_timestamp()   -- hora do servidor; ordena eventos da mesma transação
);
create index if not exists tdr_doc_eventos_tdr on public.tdr_doc_eventos (tdr_id, criado_em);

-- leitura = quem vê o TDR; nenhuma escrita pelo cliente
alter table public.tdr_doc_secoes_modelo enable row level security;
alter table public.tdr_doc_revisoes      enable row level security;
alter table public.tdr_doc_arquivos      enable row level security;
alter table public.tdr_doc_propostas     enable row level security;
alter table public.tdr_doc_comentarios   enable row level security;
alter table public.tdr_doc_eventos       enable row level security;
revoke all on table public.tdr_doc_secoes_modelo, public.tdr_doc_revisoes, public.tdr_doc_arquivos,
                    public.tdr_doc_propostas, public.tdr_doc_comentarios, public.tdr_doc_eventos from anon, authenticated;
grant select on table public.tdr_doc_secoes_modelo, public.tdr_doc_revisoes, public.tdr_doc_arquivos,
                      public.tdr_doc_propostas, public.tdr_doc_comentarios, public.tdr_doc_eventos to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_secoes_modelo' and policyname = 'tdr_doc_modelo_ler') then
    create policy tdr_doc_modelo_ler on public.tdr_doc_secoes_modelo for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_revisoes' and policyname = 'tdr_doc_revisoes_ler') then
    create policy tdr_doc_revisoes_ler on public.tdr_doc_revisoes for select to authenticated using (public.fn_tdr_pode_ver(tdr_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_arquivos' and policyname = 'tdr_doc_arquivos_ler') then
    create policy tdr_doc_arquivos_ler on public.tdr_doc_arquivos for select to authenticated using (public.fn_tdr_pode_ver(tdr_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_propostas' and policyname = 'tdr_doc_propostas_ler') then
    create policy tdr_doc_propostas_ler on public.tdr_doc_propostas for select to authenticated using (public.fn_tdr_pode_ver(tdr_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_comentarios' and policyname = 'tdr_doc_comentarios_ler') then
    create policy tdr_doc_comentarios_ler on public.tdr_doc_comentarios for select to authenticated using (public.fn_tdr_pode_ver(tdr_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'tdr_doc_eventos' and policyname = 'tdr_doc_eventos_ler') then
    create policy tdr_doc_eventos_ler on public.tdr_doc_eventos for select to authenticated using (public.fn_tdr_pode_ver(tdr_id));
  end if;
end $$;

-- registros que não mudam nunca; proposta e comentário só mudam situação, pela função
create or replace function public.fn_trg_tdr_doc_somente_inclusao()
returns trigger language plpgsql as $$
begin
  raise exception 'TDR_DOC: registro do documento do TDR não se altera (%).', tg_table_name using errcode = 'P0001';
end $$;
create or replace function public.fn_trg_tdr_doc_guarda_rpc()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('dima.tdr_doc', true), '') <> 'rpc' then
    raise exception 'TDR_DOC: % só muda pelas funções do documento do TDR.', tg_table_name using errcode = 'P0001';
  end if;
  -- campos fixos comparados pelo jsonb da linha (a mesma função serve às duas tabelas)
  if tg_table_name = 'tdr_doc_propostas' then
    if (to_jsonb(new) - array['status','decidido_por','decidido_em','motivo_decisao','revisao_gerada'])
       is distinct from (to_jsonb(old) - array['status','decidido_por','decidido_em','motivo_decisao','revisao_gerada']) then
      raise exception 'TDR_DOC: o texto, a seção e o autor da proposta não mudam.' using errcode = 'P0001';
    end if;
  else
    if (to_jsonb(new) - array['resolvido_por','resolvido_em']) is distinct from (to_jsonb(old) - array['resolvido_por','resolvido_em']) then
      raise exception 'TDR_DOC: comentário não se edita (responda para corrigir).' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_doc_somente_inclusao() from public, anon, authenticated;
revoke execute on function public.fn_trg_tdr_doc_guarda_rpc() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_revisoes_imutavel before update on public.tdr_doc_revisoes
  for each row execute function public.fn_trg_tdr_doc_somente_inclusao();
create or replace trigger trg_tdr_doc_eventos_imutavel before update on public.tdr_doc_eventos
  for each row execute function public.fn_trg_tdr_doc_somente_inclusao();
create or replace trigger trg_tdr_doc_arquivos_imutavel before update on public.tdr_doc_arquivos
  for each row execute function public.fn_trg_tdr_doc_somente_inclusao();
create or replace trigger trg_tdr_doc_propostas_rpc before update on public.tdr_doc_propostas
  for each row execute function public.fn_trg_tdr_doc_guarda_rpc();
create or replace trigger trg_tdr_doc_comentarios_rpc before update on public.tdr_doc_comentarios
  for each row execute function public.fn_trg_tdr_doc_guarda_rpc();

-- ── 3. auxiliares ───────────────────────────────────────────────────────
create or replace function public.fn_tdr_doc_grupo(p_status text)
returns text language sql immutable as $$
  select case when p_status in ('rascunho','pendente_correcao','ajustes') then 'elab'
              when p_status in ('submetido','em_avaliacao','revisao_interna') then 'aval'
              when p_status in ('em_revisao_unesco','enviado_unesco','retorno_unesco') then 'unesco'
              else 'fim' end
$$;

create or replace function public.fn_tdr_doc_texto(p_conteudo jsonb, p_secao text)
returns text language sql immutable as $$
  select s->>'texto' from jsonb_array_elements(coalesce(p_conteudo->'secoes', '[]'::jsonb)) s where s->>'codigo' = p_secao limit 1
$$;

create or replace function public.fn_tdr_doc_com_texto(p_conteudo jsonb, p_secao text, p_texto text)
returns jsonb language plpgsql stable set search_path = public as $$
declare v_secoes jsonb := coalesce(p_conteudo->'secoes', '[]'::jsonb); v_achou boolean := false; v_novo jsonb := '[]'::jsonb; s jsonb;
begin
  for s in select * from jsonb_array_elements(v_secoes) loop
    if s->>'codigo' = p_secao then s := jsonb_set(s, '{texto}', to_jsonb(coalesce(p_texto, ''))); v_achou := true; end if;
    v_novo := v_novo || jsonb_build_array(s);
  end loop;
  if not v_achou then
    v_novo := v_novo || jsonb_build_array(jsonb_build_object('codigo', p_secao,
      'titulo', (select titulo from public.tdr_doc_secoes_modelo where codigo = p_secao), 'texto', coalesce(p_texto, '')));
  end if;
  return jsonb_build_object('secoes', (select jsonb_agg(x order by coalesce(m.ordem, 9999))
                                         from jsonb_array_elements(v_novo) x
                                         left join public.tdr_doc_secoes_modelo m on m.codigo = x->>'codigo'));
end $$;

create or replace function public.fn_tdr_doc_sha(p_conteudo jsonb)
returns text language sql immutable as $$
  select encode(extensions.digest(convert_to(p_conteudo::text, 'UTF8'), 'sha256'), 'hex')
$$;

create or replace function public.fn_tdr_doc_evento(p_tdr uuid, p_tipo text, p_uid uuid, p_proposta uuid default null,
                                                    p_revisao integer default null, p_comentario uuid default null,
                                                    p_arquivo uuid default null, p_detalhes jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.tdr_doc_eventos (tdr_id, tipo, usuario_id, proposta_id, revisao, comentario_id, arquivo_id, detalhes)
  values (p_tdr, p_tipo, p_uid, p_proposta, p_revisao, p_comentario, p_arquivo, coalesce(p_detalhes, '{}'::jsonb))
$$;

-- aviso no sino; tipo novo sem o _sql_editor colado ⇒ só o sino fica mudo
create or replace function public.fn_tdr_doc_avisar(p_tdr uuid, p_tipo text, p_titulo text, p_mensagem text,
                                                    p_destinos uuid[], p_ator uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer := 0; u uuid;
begin
  for u in select distinct d from unnest(coalesce(p_destinos, '{}'::uuid[])) d
            join public.usuarios x on x.id = d and x.ativo where d is distinct from p_ator loop
    begin
      insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link, entidade_tipo, entidade_id)
      values (u, p_tipo, p_titulo, left(p_mensagem, 500), '/pages/tdrs.html?tdr=' || p_tdr || '&aba=documento', 'tdr', p_tdr);
      v_n := v_n + 1;
    exception when check_violation then
      return v_n;
    end;
  end loop;
  return v_n;
end $$;

-- ── 4. quem pode ────────────────────────────────────────────────────────
create or replace function public.fn_tdr_doc_pode_u(p_tdr uuid, p_acao text, p_uid uuid, p_autor uuid default null)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare t public.tdrs%rowtype; v_perfil public.perfil_usuario; v_g text; v_coord boolean; v_elab uuid; v_resp boolean; v_equipe boolean;
begin
  if p_uid is null then return false; end if;
  select perfil into v_perfil from public.usuarios where id = p_uid and ativo;
  if v_perfil is null then return false; end if;
  select * into t from public.tdrs where id = p_tdr;
  if not found or not public.fn_tdr_pode_ver(p_tdr, p_uid) then return false; end if;
  v_g := public.fn_tdr_doc_grupo(t.status::text);
  v_coord := v_perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(p_uid, 'tdrs');
  v_elab := coalesce(t.elaborador_id, t.criado_por);
  v_resp := exists (select 1 from public.atividades a where a.id = t.atividade_id and (a.responsavel_id = p_uid or a.substituto_id = p_uid))
         or exists (select 1 from public.atividade_responsaveis ar where ar.atividade_id = t.atividade_id and ar.usuario_id = p_uid
                       and ar.ativo and ar.papel in ('responsavel','substituto'));
  v_equipe := exists (select 1 from public.fn_tdr_equipe(p_tdr) e where e = p_uid);
  return case p_acao
    when 'ver'      then true
    when 'comentar' then v_g <> 'fim' and v_perfil <> 'visualizador'
    when 'direta'   then v_g = 'elab' and public.fn_tdr_pode_editar(p_tdr, p_uid) and (v_elab = p_uid or v_elab is null)
    when 'propor'   then v_perfil <> 'visualizador'
                         and ((v_g = 'elab' and (public.fn_tdr_pode_editar(p_tdr, p_uid) or v_equipe or v_coord))
                              or (v_g = 'aval' and (v_coord or v_equipe)))
    when 'decidir'  then p_autor is distinct from p_uid
                         and ((v_g = 'elab' and (v_elab = p_uid or v_resp or v_coord)) or (v_g in ('aval','unesco') and v_coord))
    when 'arquivo'  then v_coord or public.fn_tdr_pode_editar(p_tdr, p_uid)
    when 'unesco'   then v_g = 'unesco' and v_coord
    else false end;
end $$;

create or replace function public.fn_tdr_doc_pode(p_tdr uuid, p_acao text, p_autor uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select public.fn_tdr_doc_pode_u(p_tdr, p_acao, auth.uid(), p_autor)
$$;

-- quem decide as propostas agora (para o aviso)
create or replace function public.fn_tdr_doc_decisores(p_tdr uuid)
returns uuid[] language sql stable security definer set search_path = public as $$
  select array(
    select x from (
      select coalesce(t.elaborador_id, t.criado_por) as x from public.tdrs t
       where t.id = p_tdr and public.fn_tdr_doc_grupo(t.status::text) = 'elab'
      union select a.responsavel_id from public.tdrs t join public.atividades a on a.id = t.atividade_id
       where t.id = p_tdr and public.fn_tdr_doc_grupo(t.status::text) = 'elab'
      union select a.substituto_id from public.tdrs t join public.atividades a on a.id = t.atividade_id
       where t.id = p_tdr and public.fn_tdr_doc_grupo(t.status::text) = 'elab'
      union select ar.usuario_id from public.tdrs t join public.atividade_responsaveis ar on ar.atividade_id = t.atividade_id
       where t.id = p_tdr and ar.ativo and ar.papel in ('responsavel','substituto') and public.fn_tdr_doc_grupo(t.status::text) = 'elab'
      union select u.id from public.usuarios u, public.tdrs t
       where t.id = p_tdr and public.fn_tdr_doc_grupo(t.status::text) in ('aval','unesco')
         and u.ativo and u.perfil = 'coordenacao' and public.fn_usuario_modulo(u.id, 'tdrs')
    ) d where x is not null)
$$;

-- ── 5. revisão 1 e novas revisões ───────────────────────────────────────
create or replace function public.fn_tdr_doc_garantir(p_tdr uuid, p_uid uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; t public.tdrs%rowtype; v_cont jsonb; v_cam text; o record; v_arq uuid;
begin
  select numero into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if v_n is not null then return v_n; end if;
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select numero into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if v_n is not null then return v_n; end if;

  select * into t from public.tdrs where id = p_tdr;
  if not found then raise exception 'TDR_DOC: TDR não encontrado.'; end if;
  v_cont := jsonb_build_object('secoes', coalesce((
    select jsonb_agg(jsonb_build_object('codigo', m.codigo, 'titulo', m.titulo,
                                        'texto', coalesce(to_jsonb(t)->>m.campo_legado, '')) order by m.ordem)
      from public.tdr_doc_secoes_modelo m
     where m.ativo and (m.tipo_tdr in (t.tipo::text, 'ambos') or coalesce(to_jsonb(t)->>m.campo_legado, '') <> '')), '[]'::jsonb));

  insert into public.tdr_doc_revisoes (tdr_id, numero, conteudo, sha256, origem, fase, resumo, criado_por)
  values (p_tdr, 1, v_cont, public.fn_tdr_doc_sha(v_cont), 'inicial', t.status::text,
          'Texto que o TDR já tinha (campos do cadastro).', p_uid);
  perform public.fn_tdr_doc_evento(p_tdr, 'revisao', p_uid, null, 1, null, null,
                                   jsonb_build_object('origem', 'inicial', 'sha256', public.fn_tdr_doc_sha(v_cont)));

  if t.arquivo_url is not null then
    v_cam := substring(t.arquivo_url from '/object/(?:public|sign)/tdrs-arquivos/([^?]+)');
    if v_cam is not null then
      select (metadata->>'eTag') as etag, (metadata->>'size')::bigint as tam into o
        from storage.objects where bucket_id = 'tdrs-arquivos' and name = v_cam;
      insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, etag, tamanho, observacao, criado_por)
      values (p_tdr, 'legado', 1, v_cam, t.arquivo_nome, o.etag, o.tam,
              'Arquivo que o TDR já tinha. SHA-256 não calculado na carga (o arquivo não é lido pelo banco).', p_uid)
      returning id into v_arq;
    else
      insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, observacao, criado_por)
      values (p_tdr, 'legado', 1, t.arquivo_url, t.arquivo_nome, 'Link externo (Google Drive ou outro).', p_uid)
      returning id into v_arq;
    end if;
    perform public.fn_tdr_doc_evento(p_tdr, 'arquivo', p_uid, null, 1, null, v_arq, jsonb_build_object('tipo', 'legado'));
  end if;
  return 1;
end $$;

create or replace function public.fn_tdr_doc_nova_revisao(p_tdr uuid, p_conteudo jsonb, p_origem text, p_props uuid[],
                                                          p_uid uuid, p_resumo text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; m record; v_txt text; v_fase text; v_chave text := coalesce(current_setting('dima.tdr_doc', true), '');
begin
  select coalesce(max(numero), 0) + 1 into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr;
  select status::text into v_fase from public.tdrs where id = p_tdr;
  insert into public.tdr_doc_revisoes (tdr_id, numero, conteudo, sha256, origem, proposta_ids, fase, resumo, criado_por)
  values (p_tdr, v_n, p_conteudo, public.fn_tdr_doc_sha(p_conteudo), p_origem, coalesce(p_props, '{}'), v_fase, p_resumo, p_uid);

  -- os campos do cadastro acompanham a revisão vigente (cache)
  perform set_config('dima.tdr_doc', 'rpc', true);
  for m in select codigo, campo_legado from public.tdr_doc_secoes_modelo where campo_legado is not null loop
    v_txt := public.fn_tdr_doc_texto(p_conteudo, m.codigo);
    if v_txt is not null then
      execute format('update public.tdrs set %I = $1, atualizado_em = now() where id = $2 and %I is distinct from $1',
                     m.campo_legado, m.campo_legado) using nullif(v_txt, ''), p_tdr;
    end if;
  end loop;
  perform set_config('dima.tdr_doc', v_chave, true);   -- quem chamou ainda grava a proposta

  perform public.fn_tdr_doc_evento(p_tdr, 'revisao', p_uid, null, v_n, null, null,
                                   jsonb_build_object('origem', p_origem, 'sha256', public.fn_tdr_doc_sha(p_conteudo), 'resumo', p_resumo));
  return v_n;
end $$;

-- o texto do cadastro só muda pela revisão (TDR que já tem documento)
create or replace function public.fn_trg_tdr_doc_guarda_campos()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('dima.tdr_doc', true), '') <> 'rpc'
     and (new.objeto_pt is distinct from old.objeto_pt or new.escopo_pt is distinct from old.escopo_pt
          or new.formacao_minima_pt is distinct from old.formacao_minima_pt
          or new.experiencia_requerida_pt is distinct from old.experiencia_requerida_pt
          or new.area_atuacao_pt is distinct from old.area_atuacao_pt or new.equipe_minima_pt is distinct from old.equipe_minima_pt
          or new.atestados_pt is distinct from old.atestados_pt)
     and exists (select 1 from public.tdr_doc_revisoes r where r.tdr_id = old.id) then
    raise exception 'TDR_DOC: o texto do TDR % muda pelo botão de salvar ou de propor alteração, que grava a revisão com autor, data e hora.',
      old.numero using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_doc_guarda_campos() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_guarda_campos
  before update of objeto_pt, escopo_pt, formacao_minima_pt, experiencia_requerida_pt, area_atuacao_pt, equipe_minima_pt, atestados_pt
  on public.tdrs for each row execute function public.fn_trg_tdr_doc_guarda_campos();

-- TDR novo já nasce com a revisão 1
create or replace function public.fn_trg_tdr_doc_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.fn_tdr_doc_garantir(new.id, auth.uid());
  return null;
end $$;
revoke execute on function public.fn_trg_tdr_doc_inicial() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_inicial after insert on public.tdrs
  for each row execute function public.fn_trg_tdr_doc_inicial();

-- ── 6. propostas ────────────────────────────────────────────────────────
-- grava uma proposta pendente por seção alterada; chaves = código da seção ou nome do campo antigo
create or replace function public.fn_tdr_doc_registrar(p_tdr uuid, p_uid uuid, p_textos jsonb, p_just text, p_origem text,
                                                       p_arquivo uuid default null, p_externo text default null)
returns uuid[] language plpgsql security definer set search_path = public as $$
declare v_cur public.tdr_doc_revisoes%rowtype; k text; v text; v_sec text; v_antes text; v_seq integer; v_id uuid; v_ids uuid[] := '{}';
begin
  if p_textos is null or jsonb_typeof(p_textos) <> 'object' then raise exception 'TDR_DOC: nenhum texto enviado.'; end if;
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  for k, v in select key, value #>> '{}' from jsonb_each(p_textos) loop
    select codigo into v_sec from public.tdr_doc_secoes_modelo where ativo and (codigo = k or campo_legado = k);
    if v_sec is null then raise exception 'TDR_DOC: seção "%" não existe no modelo do TDR.', k; end if;
    v_antes := coalesce(public.fn_tdr_doc_texto(v_cur.conteudo, v_sec), '');
    v := btrim(coalesce(v, ''));
    if v is distinct from btrim(v_antes) then
      select count(*) + 1 into v_seq from public.tdr_doc_propostas where tdr_id = p_tdr;
      insert into public.tdr_doc_propostas (tdr_id, codigo, revisao_base, secao, antes, depois, justificativa, origem, autor_id,
                                            autor_externo, arquivo_id)
      values (p_tdr, 'P-' || lpad(v_seq::text, 3, '0'), v_cur.numero, v_sec, v_antes, v, btrim(p_just), p_origem, p_uid,
              p_externo, p_arquivo)
      returning id into v_id;
      v_ids := v_ids || v_id;
    end if;
  end loop;
  return v_ids;
end $$;
revoke execute on function public.fn_tdr_doc_registrar(uuid, uuid, jsonb, text, text, uuid, text) from public, anon, authenticated;

-- Salvar o texto: a elaboradora (na elaboração) grava direto = revisão nova; os demais propõem
create or replace function public.fn_tdr_doc_salvar(p_tdr uuid, p_textos jsonb, p_justificativa text, p_base integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_cur integer; v_direta boolean; v_propor boolean; v_ids uuid[]; v_cont jsonb; v_rev integer;
        p record; v_cods text[]; t public.tdrs%rowtype;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if not found or not public.fn_tdr_pode_ver(p_tdr) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  v_cur := public.fn_tdr_doc_garantir(p_tdr, v_uid);
  if p_base is not null and p_base <> v_cur then
    raise exception 'DOCUMENTO_ALTERADO: o texto do TDR mudou (agora está na revisão %) depois que você abriu (revisão %). Feche e abra o TDR de novo.',
      v_cur, p_base;
  end if;
  if length(btrim(coalesce(p_justificativa, ''))) < 10 then
    raise exception 'TDR_DOC: escreva o que mudou e por quê (pelo menos 10 caracteres).';
  end if;
  v_direta := public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid);
  v_propor := public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid);
  if not v_direta and not v_propor then
    raise exception 'TDR_DOC: você não pode alterar o texto deste TDR nesta fase.';
  end if;

  perform set_config('dima.tdr_doc', 'rpc', true);
  v_ids := public.fn_tdr_doc_registrar(p_tdr, v_uid, p_textos, p_justificativa,
                                       case when v_direta then 'edicao_direta' else 'plataforma' end);
  if coalesce(array_length(v_ids, 1), 0) = 0 then
    perform set_config('dima.tdr_doc', '', true);
    return jsonb_build_object('ok', true, 'nada', true, 'revisao', v_cur);
  end if;
  select array_agg(codigo order by codigo) into v_cods from public.tdr_doc_propostas where id = any(v_ids);

  if v_direta then
    select conteudo into v_cont from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
    for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
      v_cont := public.fn_tdr_doc_com_texto(v_cont, p.secao, p.depois);
    end loop;
    v_rev := public.fn_tdr_doc_nova_revisao(p_tdr, v_cont, 'edicao_direta', v_ids, v_uid,
                                            'Edição direta (' || array_to_string(v_cods, ', ') || ')');
    update public.tdr_doc_propostas set status = 'aceita', decidido_por = v_uid, decidido_em = now(),
           motivo_decisao = 'Edição direta da elaboradora.', revisao_gerada = v_rev
     where id = any(v_ids);
    perform public.fn_tdr_doc_evento(p_tdr, 'direta', v_uid, v_ids[1], v_rev, null, null,
                                     jsonb_build_object('propostas', v_cods, 'justificativa', btrim(p_justificativa)));
  else
    for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
      perform public.fn_tdr_doc_evento(p_tdr, 'proposta', v_uid, p.id, p.revisao_base, null, null,
                                       jsonb_build_object('codigo', p.codigo, 'secao', p.secao, 'origem', p.origem));
    end loop;
    perform public.fn_tdr_doc_avisar(p_tdr, 'tdr_proposta', 'TDR ' || t.numero || ': ' || array_length(v_ids, 1)
                                     || ' proposta(s) de alteração para decidir', btrim(p_justificativa),
                                     public.fn_tdr_doc_decisores(p_tdr), v_uid);
  end if;
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'direta', v_direta, 'revisao', coalesce(v_rev, v_cur), 'propostas', v_cods);
end $$;
revoke execute on function public.fn_tdr_doc_salvar(uuid, jsonb, text, integer) from public, anon;
grant execute on function public.fn_tdr_doc_salvar(uuid, jsonb, text, integer) to authenticated;

-- O Agente IA só propõe (corrigir-tdr, service_role): autor = quem acionou; nunca grava direto
create or replace function public.fn_tdr_doc_propor_agente(p_usuario uuid, p_tdr uuid, p_textos jsonb, p_justificativa text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ids uuid[]; v_cods text[]; p record; t public.tdrs%rowtype;
begin
  select * into t from public.tdrs where id = p_tdr for update;
  if not found then raise exception 'TDR_DOC: TDR não encontrado.'; end if;
  perform public.fn_tdr_doc_garantir(p_tdr, p_usuario);
  if not (public.fn_tdr_doc_pode_u(p_tdr, 'propor', p_usuario) or public.fn_tdr_doc_pode_u(p_tdr, 'direta', p_usuario)) then
    raise exception 'TDR_DOC: você não pode propor alteração neste TDR nesta fase.';
  end if;
  perform set_config('dima.tdr_doc', 'rpc', true);
  v_ids := public.fn_tdr_doc_registrar(p_tdr, p_usuario, p_textos,
                                       coalesce(nullif(btrim(p_justificativa), ''), 'Sugestão do Agente IA.'), 'agente_ia');
  for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
    perform public.fn_tdr_doc_evento(p_tdr, 'proposta', p_usuario, p.id, p.revisao_base, null, null,
                                     jsonb_build_object('codigo', p.codigo, 'secao', p.secao, 'origem', 'agente_ia'));
  end loop;
  select array_agg(codigo order by codigo) into v_cods from public.tdr_doc_propostas where id = any(v_ids);
  if coalesce(array_length(v_ids, 1), 0) > 0 then
    perform public.fn_tdr_doc_avisar(p_tdr, 'tdr_proposta', 'TDR ' || t.numero || ': o Agente IA propôs ' || array_length(v_ids, 1)
                                     || ' alteração(ões)', coalesce(p_justificativa, ''), public.fn_tdr_doc_decisores(p_tdr), p_usuario);
  end if;
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'propostas', coalesce(v_cods, '{}'::text[]));
end $$;
revoke execute on function public.fn_tdr_doc_propor_agente(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.fn_tdr_doc_propor_agente(uuid, uuid, jsonb, text) to service_role;

create or replace function public.fn_tdr_doc_decidir(p_proposta uuid, p_decisao text, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); p public.tdr_doc_propostas%rowtype; t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype;
        v_rev integer; v_mot text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into p from public.tdr_doc_propostas where id = p_proposta for update;
  if not found then raise exception 'TDR_DOC: proposta não encontrada.'; end if;
  select * into t from public.tdrs where id = p.tdr_id for update;
  if p.status <> 'pendente' then raise exception 'TDR_DOC: a proposta % já foi decidida.', p.codigo; end if;
  if p_decisao not in ('aceitar','recusar') then raise exception 'TDR_DOC: decisão inválida.'; end if;
  if p.autor_id = v_uid then raise exception 'TDR_DOC: quem propôs não decide a própria proposta.'; end if;
  if not public.fn_tdr_doc_pode_u(p.tdr_id, 'decidir', v_uid, p.autor_id) then
    raise exception 'TDR_DOC: nesta fase você não decide as propostas deste TDR.';
  end if;
  perform set_config('dima.tdr_doc', 'rpc', true);

  if p_decisao = 'recusar' then
    if length(coalesce(v_mot, '')) < 10 then raise exception 'TDR_DOC: escreva o motivo da recusa (pelo menos 10 caracteres).'; end if;
    update public.tdr_doc_propostas set status = 'recusada', decidido_por = v_uid, decidido_em = now(), motivo_decisao = v_mot
     where id = p.id;
    perform public.fn_tdr_doc_evento(p.tdr_id, 'recusada', v_uid, p.id, null, null, null, jsonb_build_object('codigo', p.codigo, 'motivo', v_mot));
    perform public.fn_tdr_doc_avisar(p.tdr_id, 'tdr_proposta_decidida', 'TDR ' || t.numero || ': ' || p.codigo || ' recusada',
                                     v_mot, array[p.autor_id], v_uid);
    perform set_config('dima.tdr_doc', '', true);
    return jsonb_build_object('ok', true, 'status', 'recusada');
  end if;

  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p.tdr_id order by numero desc limit 1;
  if coalesce(public.fn_tdr_doc_texto(v_cur.conteudo, p.secao), '') is distinct from p.antes then
    update public.tdr_doc_propostas set status = 'superada', decidido_por = v_uid, decidido_em = now(),
           motivo_decisao = 'O texto da seção mudou depois da proposta (feita sobre a revisão ' || p.revisao_base
                            || '; a vigente é a ' || v_cur.numero || '). Refaça a proposta sobre o texto atual.'
     where id = p.id;
    perform public.fn_tdr_doc_evento(p.tdr_id, 'superada', v_uid, p.id, v_cur.numero, null, null, jsonb_build_object('codigo', p.codigo));
    perform public.fn_tdr_doc_avisar(p.tdr_id, 'tdr_proposta_decidida', 'TDR ' || t.numero || ': ' || p.codigo || ' ficou desatualizada',
                                     'O texto mudou antes da decisão. Refaça a proposta sobre o texto atual.', array[p.autor_id], v_uid);
    perform set_config('dima.tdr_doc', '', true);
    return jsonb_build_object('ok', true, 'status', 'superada');
  end if;

  v_rev := public.fn_tdr_doc_nova_revisao(p.tdr_id, public.fn_tdr_doc_com_texto(v_cur.conteudo, p.secao, p.depois),
                                          case when p.origem = 'unesco' then 'unesco' else 'proposta' end,
                                          array[p.id], v_uid, p.codigo || ' aceita');
  update public.tdr_doc_propostas set status = 'aceita', decidido_por = v_uid, decidido_em = now(), motivo_decisao = v_mot,
         revisao_gerada = v_rev
   where id = p.id;
  perform public.fn_tdr_doc_evento(p.tdr_id, 'aceita', v_uid, p.id, v_rev, null, null, jsonb_build_object('codigo', p.codigo, 'motivo', v_mot));
  perform public.fn_tdr_doc_avisar(p.tdr_id, 'tdr_proposta_decidida', 'TDR ' || t.numero || ': ' || p.codigo || ' aceita',
                                   'Gerou a revisão ' || v_rev || '.', array[p.autor_id], v_uid);
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'status', 'aceita', 'revisao', v_rev);
end $$;
revoke execute on function public.fn_tdr_doc_decidir(uuid, text, text) from public, anon;
grant execute on function public.fn_tdr_doc_decidir(uuid, text, text) to authenticated;

create or replace function public.fn_tdr_doc_retirar(p_proposta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); p public.tdr_doc_propostas%rowtype;
begin
  select * into p from public.tdr_doc_propostas where id = p_proposta for update;
  if not found or p.autor_id is distinct from v_uid then raise exception 'TDR_DOC: só quem propôs retira a proposta.'; end if;
  if p.status <> 'pendente' then raise exception 'TDR_DOC: a proposta % já foi decidida.', p.codigo; end if;
  perform set_config('dima.tdr_doc', 'rpc', true);
  update public.tdr_doc_propostas set status = 'retirada', decidido_por = v_uid, decidido_em = now(),
         motivo_decisao = 'Retirada por quem propôs.' where id = p.id;
  perform public.fn_tdr_doc_evento(p.tdr_id, 'retirada', v_uid, p.id, null, null, null, jsonb_build_object('codigo', p.codigo));
  perform set_config('dima.tdr_doc', '', true);
end $$;
revoke execute on function public.fn_tdr_doc_retirar(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_retirar(uuid) to authenticated;

-- ── 7. comentários ──────────────────────────────────────────────────────
create or replace function public.fn_tdr_doc_comentar(p_tdr uuid, p_secao text, p_texto text, p_trecho text default null,
                                                      p_pai uuid default null, p_proposta uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_pai public.tdr_doc_comentarios%rowtype; v_id uuid; v_rev integer; v_sec text := nullif(p_secao, '');
        t public.tdrs%rowtype; v_dest uuid[];
begin
  if not public.fn_tdr_doc_pode_u(p_tdr, 'comentar', v_uid) then raise exception 'TDR_DOC: você não pode comentar este TDR agora.'; end if;
  if length(btrim(coalesce(p_texto, ''))) < 2 or length(p_texto) > 4000 then raise exception 'TDR_DOC: escreva o comentário (até 4.000 caracteres).'; end if;
  select * into t from public.tdrs where id = p_tdr;
  v_rev := public.fn_tdr_doc_garantir(p_tdr, v_uid);
  if p_pai is not null then
    select * into v_pai from public.tdr_doc_comentarios where id = p_pai;
    if v_pai.id is null or v_pai.tdr_id <> p_tdr or v_pai.pai_id is not null then raise exception 'TDR_DOC: comentário de origem inválido.'; end if;
    v_sec := v_pai.secao;
  end if;
  if v_sec is not null and not exists (select 1 from public.tdr_doc_secoes_modelo where codigo = v_sec) then
    raise exception 'TDR_DOC: seção "%" não existe.', v_sec;
  end if;
  if p_proposta is not null and not exists (select 1 from public.tdr_doc_propostas where id = p_proposta and tdr_id = p_tdr) then
    raise exception 'TDR_DOC: proposta inválida.';
  end if;
  insert into public.tdr_doc_comentarios (tdr_id, secao, proposta_id, pai_id, revisao, trecho, texto, autor_id)
  values (p_tdr, v_sec, coalesce(p_proposta, v_pai.proposta_id), p_pai, v_rev, nullif(left(btrim(coalesce(p_trecho, '')), 500), ''),
          btrim(p_texto), v_uid)
  returning id into v_id;
  perform public.fn_tdr_doc_evento(p_tdr, case when p_pai is null then 'comentario' else 'resposta' end, v_uid, p_proposta, v_rev, v_id,
                                   null, jsonb_build_object('secao', v_sec));
  v_dest := case when p_pai is not null then array[v_pai.autor_id]
                 else array[coalesce(t.elaborador_id, t.criado_por),
                            (select autor_id from public.tdr_doc_propostas where id = p_proposta)] end;
  perform public.fn_tdr_doc_avisar(p_tdr, 'tdr_comentario', 'TDR ' || t.numero || ': '
                                   || case when p_pai is null then 'novo comentário' else 'resposta ao seu comentário' end,
                                   btrim(p_texto), v_dest, v_uid);
  return v_id;
end $$;
revoke execute on function public.fn_tdr_doc_comentar(uuid, text, text, text, uuid, uuid) from public, anon;
grant execute on function public.fn_tdr_doc_comentar(uuid, text, text, text, uuid, uuid) to authenticated;

create or replace function public.fn_tdr_doc_resolver(p_comentario uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c public.tdr_doc_comentarios%rowtype; t public.tdrs%rowtype; v_perfil public.perfil_usuario;
begin
  select * into c from public.tdr_doc_comentarios where id = p_comentario for update;
  if c.id is null or c.pai_id is not null then raise exception 'TDR_DOC: comentário não encontrado.'; end if;
  if c.resolvido_em is not null then raise exception 'TDR_DOC: o comentário já foi resolvido.'; end if;
  select * into t from public.tdrs where id = c.tdr_id;
  select perfil into v_perfil from public.usuarios where id = v_uid and ativo;
  if not (c.autor_id = v_uid or coalesce(t.elaborador_id, t.criado_por) = v_uid
          or (v_perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(v_uid, 'tdrs'))) then
    raise exception 'TDR_DOC: quem resolve é quem comentou, a elaboradora ou a coordenação.';
  end if;
  perform set_config('dima.tdr_doc', 'rpc', true);
  update public.tdr_doc_comentarios set resolvido_por = v_uid, resolvido_em = now() where id = c.id;
  perform public.fn_tdr_doc_evento(c.tdr_id, 'resolvido', v_uid, c.proposta_id, null, c.id, null, '{}'::jsonb);
  perform set_config('dima.tdr_doc', '', true);
end $$;
revoke execute on function public.fn_tdr_doc_resolver(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_resolver(uuid) to authenticated;

-- ── 8. arquivos ─────────────────────────────────────────────────────────
create or replace function public.fn_tdr_doc_arquivo(p_tdr uuid, p_tipo text, p_caminho text, p_nome text, p_sha256 text,
                                                     p_tamanho bigint, p_obs text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_rev integer; v_id uuid; o record;
begin
  if p_tipo not in ('arquivo_tdr','download','upload','unesco') then raise exception 'TDR_DOC: tipo de arquivo inválido.'; end if;
  if not public.fn_tdr_doc_pode_u(p_tdr, case p_tipo when 'download' then 'ver' when 'unesco' then 'unesco' else 'arquivo' end, v_uid) then
    raise exception 'TDR_DOC: você não pode registrar este arquivo no TDR.';
  end if;
  if p_tipo <> 'download' then
    if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'TDR_DOC: SHA-256 do arquivo ausente ou inválido.'; end if;
    select (metadata->>'eTag') as etag, (metadata->>'size')::bigint as tam into o
      from storage.objects where bucket_id = 'tdrs-arquivos' and name = p_caminho;
    if not found then raise exception 'TDR_DOC: o arquivo não está no armazenamento do TDR.'; end if;
  end if;
  v_rev := public.fn_tdr_doc_garantir(p_tdr, v_uid);
  insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, sha256, etag, tamanho, observacao, criado_por)
  values (p_tdr, p_tipo, v_rev, p_caminho, left(p_nome, 300), p_sha256, o.etag, coalesce(o.tam, p_tamanho),
          nullif(left(btrim(coalesce(p_obs, '')), 500), ''), v_uid)
  returning id into v_id;
  perform public.fn_tdr_doc_evento(p_tdr, 'arquivo', v_uid, null, v_rev, null, v_id, jsonb_build_object('tipo', p_tipo));
  return v_id;
end $$;
revoke execute on function public.fn_tdr_doc_arquivo(uuid, text, text, text, text, bigint, text) from public, anon;
grant execute on function public.fn_tdr_doc_arquivo(uuid, text, text, text, text, bigint, text) to authenticated;

-- ── 9. leitura para a tela ──────────────────────────────────────────────
create or replace function public.fn_tdr_doc_historico(p_tdr uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r jsonb;
begin
  if not public.fn_tdr_pode_ver(p_tdr) then return null; end if;
  select jsonb_build_object(
    'tem_documento', exists (select 1 from public.tdr_doc_revisoes where tdr_id = p_tdr),
    'modelo', coalesce((select jsonb_agg(jsonb_build_object('codigo', codigo, 'titulo', titulo, 'orientacao', orientacao,
                                                            'tipo_tdr', tipo_tdr, 'campo', campo_legado) order by ordem)
                          from public.tdr_doc_secoes_modelo where ativo), '[]'),
    'revisoes', coalesce((select jsonb_agg(jsonb_build_object('numero', v.numero, 'conteudo', v.conteudo, 'sha256', v.sha256,
                                    'origem', v.origem, 'resumo', v.resumo, 'fase', v.fase, 'criado_em', v.criado_em,
                                    'autor', u.nome_completo) order by v.numero desc)
                            from public.tdr_doc_revisoes v left join public.usuarios u on u.id = v.criado_por
                           where v.tdr_id = p_tdr), '[]'),
    'propostas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'codigo', p.codigo, 'secao', p.secao,
                                    'antes', p.antes, 'depois', p.depois, 'justificativa', p.justificativa, 'origem', p.origem,
                                    'status', p.status, 'revisao_base', p.revisao_base, 'revisao_gerada', p.revisao_gerada,
                                    'criado_em', p.criado_em, 'autor_id', p.autor_id, 'autor', ua.nome_completo, 'autor_externo', p.autor_externo,
                                    'decidido_em', p.decidido_em, 'decisor', ud.nome_completo, 'motivo_decisao', p.motivo_decisao,
                                    'pode_decidir', p.status = 'pendente' and public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, p.autor_id),
                                    'pode_retirar', p.status = 'pendente' and p.autor_id = v_uid) order by p.criado_em desc)
                             from public.tdr_doc_propostas p
                             left join public.usuarios ua on ua.id = p.autor_id
                             left join public.usuarios ud on ud.id = p.decidido_por
                            where p.tdr_id = p_tdr), '[]'),
    'comentarios', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'secao', c.secao, 'proposta_id', c.proposta_id,
                                    'pai_id', c.pai_id, 'trecho', c.trecho, 'texto', c.texto, 'criado_em', c.criado_em,
                                    'autor', ua.nome_completo, 'resolvido_em', c.resolvido_em, 'resolvido_por', ur.nome_completo,
                                    'pode_resolver', c.pai_id is null and c.resolvido_em is null
                                       and (c.autor_id = v_uid or coalesce(t.elaborador_id, t.criado_por) = v_uid
                                            or exists (select 1 from public.usuarios x where x.id = v_uid and x.ativo
                                                         and x.perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(x.id, 'tdrs'))))
                                    order by c.criado_em)
                               from public.tdr_doc_comentarios c
                               join public.tdrs t on t.id = c.tdr_id
                               left join public.usuarios ua on ua.id = c.autor_id
                               left join public.usuarios ur on ur.id = c.resolvido_por
                              where c.tdr_id = p_tdr), '[]'),
    'arquivos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'revisao', a.revisao, 'caminho', a.caminho,
                                    'nome', a.nome, 'sha256', a.sha256, 'etag', a.etag, 'tamanho', a.tamanho, 'observacao', a.observacao,
                                    'criado_em', a.criado_em, 'autor', u.nome_completo) order by a.criado_em desc)
                            from public.tdr_doc_arquivos a left join public.usuarios u on u.id = a.criado_por
                           where a.tdr_id = p_tdr), '[]'),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'criado_em', e.criado_em, 'usuario', u.nome_completo,
                                    'revisao', e.revisao, 'proposta', p.codigo, 'detalhes', e.detalhes) order by e.criado_em desc, e.id)
                           from public.tdr_doc_eventos e
                           left join public.usuarios u on u.id = e.usuario_id
                           left join public.tdr_doc_propostas p on p.id = e.proposta_id
                          where e.tdr_id = p_tdr), '[]'),
    'pode', jsonb_build_object('direta',   public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid),
                               'propor',   public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid),
                               'comentar', public.fn_tdr_doc_pode_u(p_tdr, 'comentar', v_uid),
                               'decidir',  public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, null),
                               'arquivo',  public.fn_tdr_doc_pode_u(p_tdr, 'arquivo', v_uid))
  ) into r;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_historico(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_historico(uuid) to authenticated;
revoke execute on function public.fn_tdr_doc_pode(uuid, text, uuid) from public, anon;
grant execute on function public.fn_tdr_doc_pode(uuid, text, uuid) to authenticated;

-- auxiliares internos: só o banco
revoke execute on function public.fn_tdr_doc_pode_u(uuid, text, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_decisores(uuid) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_garantir(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_nova_revisao(uuid, jsonb, text, uuid[], uuid, text) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_evento(uuid, text, uuid, uuid, integer, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_avisar(uuid, text, text, text, uuid[], uuid) from public, anon, authenticated;
revoke execute on function public.fn_tdr_doc_com_texto(jsonb, text, text) from public, anon;
revoke execute on function public.fn_tdr_doc_texto(jsonb, text) from public, anon;
revoke execute on function public.fn_tdr_doc_sha(jsonb) from public, anon;
revoke execute on function public.fn_tdr_doc_grupo(text) from public, anon;

-- ── 10. a mudança de fase marca a revisão e barra proposta pendente ─────
create or replace function public.fn_tdr_mudar_fase(p_usuario uuid, p_tdr uuid, p_para text, p_motivo text,
                                                    p_hash text, p_dt date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t public.tdrs%rowtype;
  v_perfil public.perfil_usuario;
  v_coord boolean;
  v_de text;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
  v_acao text; v_tipo text; v_titulo text; v_coord_aviso boolean := false;
  v_acao_id uuid; v_avisados integer := 0; v_pend integer; v_rev public.tdr_doc_revisoes%rowtype;
begin
  if p_usuario is null then raise exception 'TDR_FASE: sessão inválida.'; end if;
  select perfil into v_perfil from public.usuarios where id = p_usuario and ativo;
  if v_perfil is null then raise exception 'TDR_FASE: usuário sem acesso.'; end if;

  select * into t from public.tdrs where id = p_tdr for update;
  if not found then raise exception 'TDR_FASE: TDR não encontrado.'; end if;
  if not public.fn_tdr_pode_ver(p_tdr, p_usuario) then raise exception 'TDR_FASE: sem acesso a este TDR.'; end if;
  if p_hash is distinct from public.fn_tdr_hash(p_tdr) then
    raise exception 'DOCUMENTO_ALTERADO: o TDR % mudou depois que você abriu. Feche e abra de novo para conferir.', t.numero;
  end if;

  v_de := case t.status::text when 'ajustes' then 'pendente_correcao' when 'enviado_unesco' then 'em_revisao_unesco'
                              when 'retorno_unesco' then 'em_revisao_unesco' when 'revisao_interna' then 'em_avaliacao'
                              else t.status::text end;
  v_coord := v_perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(p_usuario, 'tdrs');

  if v_de in ('rascunho','pendente_correcao') and p_para = 'submetido' then
    if not public.fn_tdr_pode_editar(p_tdr, p_usuario) then
      raise exception 'TDR_FASE: só quem elabora o TDR (ou a coordenação) pode submeter.';
    end if;
    v_acao := 'enviado_revisao'; v_tipo := 'tdr_para_revisar'; v_coord_aviso := true;
    v_titulo := 'TDR ' || t.numero || ' submetido para avaliação';
  elsif v_de = 'submetido' and p_para = 'em_avaliacao' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação abre a avaliação sem a análise do agente.'; end if;
    v_acao := 'aprovado_revisao';
    v_motivo := coalesce(v_motivo, 'Avaliação interna aberta pela coordenação, sem a análise do agente.');
  elsif v_de in ('submetido','em_avaliacao','em_revisao_unesco') and p_para = 'pendente_correcao' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação devolve o TDR para correção.'; end if;
    if length(coalesce(v_motivo, '')) < 20 then
      raise exception 'TDR_MOTIVO: escreva o motivo da devolução (pelo menos 20 caracteres).';
    end if;
    v_acao := case when v_de = 'em_revisao_unesco' then 'retorno_unesco' else 'devolvido_ajuste' end;
    v_tipo := 'tdr_devolvido';
    v_titulo := 'TDR ' || t.numero || case when v_de = 'em_revisao_unesco' then ' voltou da UNESCO para correção'
                                           else ' devolvido para correção' end;
  elsif v_de = 'em_avaliacao' and p_para = 'em_revisao_unesco' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação envia o TDR à UNESCO.'; end if;
    v_acao := 'enviado_unesco'; v_tipo := 'tdr_enviado_unesco';
    v_titulo := 'TDR ' || t.numero || ' enviado à UNESCO';
  elsif v_de = 'em_revisao_unesco' and p_para = 'aprovado' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação registra a aprovação do TDR.'; end if;
    v_acao := 'aprovado_final'; v_tipo := 'tdr_aprovado';
    v_titulo := 'TDR ' || t.numero || ' aprovado';
  elsif v_de = 'em_licitacao' and p_para = 'contratado' then
    if not v_coord then raise exception 'TDR_FASE: só a coordenação registra a contratação.'; end if;
    if p_dt is null then raise exception 'TDR_FASE: informe a data da contratação.'; end if;
    if not exists (select 1 from public.contratos c where c.tdr_id = p_tdr and c.status::text <> 'cancelado') then
      raise exception 'TDR_SEM_CONTRATO: vincule o contrato a este TDR antes de registrar a contratação.';
    end if;
    v_acao := 'contratado';
  else
    raise exception 'TDR_FASE: o TDR % não pode passar de "%" para "%".', t.numero,
      public.fn_tdr_fase_rotulo(v_de), public.fn_tdr_fase_rotulo(p_para);
  end if;

  -- documento: o texto enviado à UNESCO e o aprovado não têm proposta em aberto
  if p_para in ('em_revisao_unesco','aprovado') then
    select count(*) into v_pend from public.tdr_doc_propostas where tdr_id = p_tdr and status = 'pendente';
    if v_pend > 0 then
      raise exception 'PROPOSTAS_PENDENTES: decida as % proposta(s) de alteração pendentes do TDR % antes de %.', v_pend, t.numero,
        case when p_para = 'aprovado' then 'aprovar' else 'enviar à UNESCO' end;
    end if;
  end if;
  perform public.fn_tdr_doc_garantir(p_tdr, p_usuario);

  perform set_config('dima.tdr_fase', 'rpc', true);
  update public.tdrs set
    status            = p_para::public.status_tdr,
    motivo_recusa     = case when p_para = 'pendente_correcao' then v_motivo else motivo_recusa end,
    dt_envio_unesco   = case when p_para = 'em_revisao_unesco' then current_date else dt_envio_unesco end,
    dt_retorno_unesco = case when v_de = 'em_revisao_unesco' then current_date else dt_retorno_unesco end,
    dt_contratacao    = case when p_para = 'contratado' then p_dt else dt_contratacao end,
    atualizado_em     = now()
   where id = p_tdr;
  perform set_config('dima.tdr_fase', '', true);

  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (p_tdr, p_usuario, v_acao, t.status::text, p_para, v_motivo)
  returning id into v_acao_id;

  -- marco no documento: a revisão vigente e o hash no momento da mudança de fase
  select * into v_rev from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  perform public.fn_tdr_doc_evento(p_tdr, 'fase', p_usuario, null, v_rev.numero, null, null,
    jsonb_build_object('de', t.status::text, 'para', p_para, 'motivo', v_motivo, 'sha256', v_rev.sha256,
                       'marco', p_para in ('submetido','em_revisao_unesco','aprovado')));

  if v_tipo is not null then
    v_avisados := public.fn_tdr_avisar(p_tdr, v_tipo, v_titulo,
      coalesce(v_motivo, 'Fase: ' || public.fn_tdr_fase_rotulo(p_para)), p_usuario, v_coord_aviso);
  end if;

  return jsonb_build_object('ok', true, 'status', p_para, 'acao_id', v_acao_id, 'avisados', v_avisados,
                            'hash', public.fn_tdr_hash(p_tdr));
end $$;
revoke execute on function public.fn_tdr_mudar_fase(uuid, uuid, text, text, text, date) from public, anon, authenticated;
grant execute on function public.fn_tdr_mudar_fase(uuid, uuid, text, text, text, date) to service_role;

-- análise do agente também fica na trilha do documento
create or replace function public.fn_tdr_fase_agente(p_usuario uuid, p_tdr uuid, p_resultado text, p_resumo text)
returns text language plpgsql security definer set search_path = public as $$
declare
  t public.tdrs%rowtype;
  v_para text := case when p_resultado = 'reprovado' then 'pendente_correcao' else 'em_avaliacao' end;
  v_resumo text := left(coalesce(nullif(btrim(p_resumo), ''), 'sem resumo'), 900);
  v_rev public.tdr_doc_revisoes%rowtype;
begin
  if p_usuario is null or not public.fn_tdr_pode_ver(p_tdr, p_usuario) then
    raise exception 'TDR_FASE: sem acesso a este TDR.';
  end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if t.status is distinct from 'submetido' then
    raise exception 'TDR_FASE: o TDR % não está aguardando a análise (fase atual: %).', t.numero,
      public.fn_tdr_fase_rotulo(t.status::text);
  end if;
  perform public.fn_tdr_doc_garantir(p_tdr, p_usuario);

  perform set_config('dima.tdr_fase', 'rpc', true);
  update public.tdrs set status = v_para::public.status_tdr,
         motivo_recusa = case when v_para = 'pendente_correcao' then 'Análise do agente IA: ' || v_resumo else motivo_recusa end,
         atualizado_em = now()
   where id = p_tdr;
  perform set_config('dima.tdr_fase', '', true);

  insert into public.tdr_acoes (tdr_id, usuario_id, acao, status_anterior, status_novo, comentario)
  values (p_tdr, p_usuario, case when v_para = 'pendente_correcao' then 'devolvido_ajuste' else 'aprovado_revisao' end,
          'submetido', v_para, 'Análise do agente IA (' || coalesce(p_resultado, '?') || '): ' || v_resumo);

  select * into v_rev from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  perform public.fn_tdr_doc_evento(p_tdr, 'fase', p_usuario, null, v_rev.numero, null, null,
    jsonb_build_object('de', 'submetido', 'para', v_para, 'motivo', 'Análise do agente IA (' || coalesce(p_resultado, '?') || '): ' || v_resumo,
                       'sha256', v_rev.sha256, 'agente', true, 'marco', false));

  if v_para = 'pendente_correcao' then
    perform public.fn_tdr_avisar(p_tdr, 'tdr_devolvido', 'TDR ' || t.numero || ' precisa de correção (análise do agente)',
                                 v_resumo, p_usuario, false);
  end if;
  return v_para;
end $$;
revoke execute on function public.fn_tdr_fase_agente(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.fn_tdr_fase_agente(uuid, uuid, text, text) to service_role;

-- ── 11. carga: TDRs em construção ganham a revisão 1 ────────────────────
do $$
declare r record;
begin
  for r in select id from public.tdrs
            where status::text in ('rascunho','submetido','pendente_correcao','em_avaliacao','em_revisao_unesco',
                                   'enviado_unesco','ajustes','revisao_interna','retorno_unesco') loop
    perform public.fn_tdr_doc_garantir(r.id, null);
  end loop;
end $$;

-- ── 12. ROPA ────────────────────────────────────────────────────────────
insert into public.lgpd_tratamentos (codigo, nome, modulo, controlador, finalidade, base_legal, base_legal_detalhe,
  categorias_titulares, categorias_dados, dado_sensivel, dado_de_menor, compartilhamento, operadores, transferencia_internacional,
  retencao_criterio, medidas_seguranca, tabelas, ativo)
select 'TRAT-012', 'Construção colaborativa do TDR (autoria das alterações e comentários)', 'tdrs', 'SEMA/AC',
  'Registrar quem propôs, decidiu, comentou e enviou arquivos em cada TDR, com data e hora, para a rastreabilidade da elaboração '
  || 'dos Termos de Referência e a prestação de contas do projeto.',
  'art7_iii_politica_publica',
  'Art. 7º, III (execução de políticas públicas — gestão das contratações do Projeto 218BRA2001). Não usa consentimento.',
  array['servidores e colaboradores do projeto que elaboram, revisam ou aprovam TDRs'],
  array['identificação do usuário (por id)','data e hora das ações','texto das propostas e dos comentários','arquivos do TDR (caminho e hash)'],
  false, false, 'Nenhum. Uso interno de quem vê o TDR.', 'Supabase (banco e armazenamento); Vercel (hospedagem)',
  'Supabase/Vercel (art. 33) — pendência geral do DIMA',
  'Guardado com o processo de contratação até o encerramento do projeto e a prestação de contas; revisar prazo com o Encarregado.',
  'Leitura só por quem vê o TDR (fn_tdr_pode_ver); escrita só por funções do banco com o usuário do login e a hora do servidor; '
  || 'revisões, eventos e arquivos não se alteram; proposta e comentário só mudam de situação; nada se apaga pelo cliente.',
  array['tdr_doc_revisoes','tdr_doc_propostas','tdr_doc_comentarios','tdr_doc_arquivos','tdr_doc_eventos'], true
where not exists (select 1 from public.lgpd_tratamentos where codigo = 'TRAT-012');
