-- ════════════════════════════════════════════════════════════════════════════
-- Produtos Entregues — leitura da entrega contra o contrato e o TDR (28/11/2026)
--
-- Camada 1 · Ficha do produto: o que cada produto deve conter (itens, formato, assinatura,
--            anexos), proposta pela IA a partir do TDR + contrato (ou do quadro de produtos do
--            TDR no modelo oficial) e CONFIRMADA por quem avalia o contrato. Versões só de inclusão.
-- Camada 2 · Triagem no envio: o navegador lê os arquivos antes de enviar e avisa (produto
--            errado, protocolo de e-mail, sem assinatura, escaneado, anexo faltando, repetido).
--            Só arquivo repetido de outro produto/entrega aceita é recusado; o resto pede justificativa.
--            Impressão de cada arquivo (SHA-256 + MinHash) fica em entrega_impressoes.
-- Camada 3 · Parecer de aderência: a Edge Function aderencia-produto compara a entrega com a
--            ficha (item a item, com trecho e página conferidos no texto). Só recomenda: quem
--            avalia marca se concorda; nada aprova nem devolve sozinho.
-- Camada 4 · Teste com o histórico (calibracao = true) e regras do Auditor (fn_auditoria_aderencia).
--
-- Nenhuma tabela tem policy nem grant de escrita: tudo por função SECURITY DEFINER.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Tabelas ──────────────────────────────────────────────────────────────────
create table if not exists public.produto_fichas (
  id                 uuid primary key default gen_random_uuid(),
  produto_id         uuid not null references public.contratos_produtos(id),
  contrato_id        uuid not null references public.contratos(id),
  versao             integer not null,
  situacao           text not null check (situacao in ('proposta', 'confirmada', 'substituida', 'descartada')),
  origem             text not null check (origem in ('ia', 'modelo_tdr', 'manual', 'calibracao')),
  base_id            uuid references public.produto_fichas(id),
  titulo             text not null,
  objetivo           text,
  itens              jsonb not null default '[]'::jsonb,
  formatos           text[] not null default array['pdf'],
  exige_assinatura   boolean not null default true,
  anexos             jsonb not null default '[]'::jsonb,
  palavras_chave     text[] not null default array[]::text[],
  prazo_texto        text,
  fontes             jsonb not null default '[]'::jsonb,
  justificativa      text,
  ia_modelo          text,
  ia_tokens_entrada  integer,
  ia_tokens_saida    integer,
  ia_custo_usd       numeric(10, 4),
  criado_por         uuid references public.usuarios(id),
  criado_em          timestamptz not null default now(),
  confirmado_por     uuid references public.usuarios(id),
  confirmado_em      timestamptz,
  fechado_em         timestamptz,
  unique (produto_id, versao)
);
create index if not exists produto_fichas_produto_idx on public.produto_fichas (produto_id, situacao);
create unique index if not exists produto_fichas_uma_confirmada on public.produto_fichas (produto_id) where situacao = 'confirmada';

create table if not exists public.entrega_triagens (
  id             uuid primary key default gen_random_uuid(),
  entrega_id     uuid not null,   -- sem FK: a tela desfaz a entrega se o envio falhar no meio
  produto_id     uuid not null references public.contratos_produtos(id),
  ficha_id       uuid references public.produto_fichas(id),
  avisos         jsonb not null default '[]'::jsonb,
  n_fortes       integer not null default 0,
  n_avisos       integer not null default 0,
  justificativa  text,
  criado_por     uuid references public.usuarios(id),
  criado_em      timestamptz not null default now()
);
create index if not exists entrega_triagens_entrega_idx on public.entrega_triagens (entrega_id);

create table if not exists public.entrega_impressoes (
  id            uuid primary key default gen_random_uuid(),
  entrega_id    uuid not null,   -- sem FK (mesmo motivo da triagem)
  documento_id  uuid,
  arquivo_url   text not null,
  arquivo_nome  text,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  minhash       integer[] check (minhash is null or cardinality(minhash) = 128),
  paginas       integer,
  caracteres    integer,
  escaneado     boolean,
  assinado      boolean,
  origem        text not null check (origem in ('navegador', 'servidor')),
  criado_em     timestamptz not null default now(),
  unique (arquivo_url, origem)
);
create index if not exists entrega_impressoes_sha_idx on public.entrega_impressoes (sha256);
create index if not exists entrega_impressoes_entrega_idx on public.entrega_impressoes (entrega_id);

create table if not exists public.entrega_pareceres (
  id              uuid primary key default gen_random_uuid(),
  entrega_id      uuid not null references public.contratos_produtos_entregas(id),
  ficha_id        uuid references public.produto_fichas(id),
  situacao        text not null check (situacao in ('concluido', 'erro')),
  calibracao      boolean not null default false,
  ativo           boolean not null default true,
  itens           jsonb not null default '[]'::jsonb,
  objeto          jsonb,
  identificacao   jsonb,
  resumo          text,
  pontos_atencao  jsonb not null default '[]'::jsonb,
  verificacoes    jsonb not null default '[]'::jsonb,
  lidos           jsonb not null default '[]'::jsonb,
  nao_lidos       jsonb not null default '[]'::jsonb,
  erro            text,
  modelo          text,
  tokens_entrada  integer,
  tokens_saida    integer,
  custo_usd       numeric(10, 4),
  solicitado_por  uuid references public.usuarios(id),
  criado_em       timestamptz not null default now(),
  inativado_em    timestamptz
);
create index if not exists entrega_pareceres_entrega_idx on public.entrega_pareceres (entrega_id, ativo);
create unique index if not exists entrega_pareceres_um_ativo on public.entrega_pareceres (entrega_id, calibracao) where ativo;

create table if not exists public.entrega_parecer_avaliacoes (
  id            uuid primary key default gen_random_uuid(),
  parecer_id    uuid not null references public.entrega_pareceres(id),
  item_id       text not null,
  concorda      boolean not null,
  nota          text,
  avaliado_por  uuid not null references public.usuarios(id),
  criado_em     timestamptz not null default clock_timestamp()
);
create index if not exists entrega_parecer_av_idx on public.entrega_parecer_avaliacoes (parecer_id, item_id, criado_em desc);

alter table public.produto_fichas enable row level security;
alter table public.entrega_triagens enable row level security;
alter table public.entrega_impressoes enable row level security;
alter table public.entrega_pareceres enable row level security;
alter table public.entrega_parecer_avaliacoes enable row level security;
revoke all on public.produto_fichas, public.entrega_triagens, public.entrega_impressoes,
  public.entrega_pareceres, public.entrega_parecer_avaliacoes from public, anon, authenticated;

-- Registros só de inclusão: a única mudança permitida é fechar versão/parecer, pelas funções (chave dima.aderencia)
create or replace function public.fn_trg_aderencia_imutavel()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('dima.aderencia', true), '') <> 'rpc' then
    raise exception 'ADERENCIA_IMUTAVEL: registro só de inclusão; use as funções da ficha e do parecer.';
  end if;
  if tg_table_name = 'produto_fichas' then
    if (to_jsonb(new) - array['situacao', 'fechado_em']) is distinct from (to_jsonb(old) - array['situacao', 'fechado_em']) then
      raise exception 'ADERENCIA_IMUTAVEL: a ficha não muda; correção = versão nova.';
    end if;
  elsif tg_table_name = 'entrega_pareceres' then
    if (to_jsonb(new) - array['ativo', 'inativado_em']) is distinct from (to_jsonb(old) - array['ativo', 'inativado_em']) then
      raise exception 'ADERENCIA_IMUTAVEL: o parecer não muda; refazer = parecer novo.';
    end if;
  else
    raise exception 'ADERENCIA_IMUTAVEL: registro só de inclusão.';
  end if;
  return new;
end $$;
create or replace trigger trg_produto_fichas_imutavel before update on public.produto_fichas
  for each row execute function public.fn_trg_aderencia_imutavel();
create or replace trigger trg_entrega_pareceres_imutavel before update on public.entrega_pareceres
  for each row execute function public.fn_trg_aderencia_imutavel();
create or replace trigger trg_entrega_triagens_imutavel before update on public.entrega_triagens
  for each row execute function public.fn_trg_aderencia_imutavel();
create or replace trigger trg_entrega_impressoes_imutavel before update on public.entrega_impressoes
  for each row execute function public.fn_trg_aderencia_imutavel();
create or replace trigger trg_entrega_parecer_av_imutavel before update on public.entrega_parecer_avaliacoes
  for each row execute function public.fn_trg_aderencia_imutavel();
revoke execute on function public.fn_trg_aderencia_imutavel() from public, anon, authenticated;

-- ── Permissões ───────────────────────────────────────────────────────────────
-- editar ficha = quem avalia o contrato (responsável/substituto ou super_admin) ou a coordenação com o módulo;
-- nunca o fornecedor do contrato. ver parecer = quem avalia, coordenação, financeiro; nunca o fornecedor.
-- gerar parecer = quem registra (o fornecedor pede logo após enviar, mas não vê) ou quem avalia.
create or replace function public.fn_aderencia_permissoes(p_contrato uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_forn boolean := coalesce(public.fn_eh_fornecedor_do_contrato(p_contrato), false);
  v_aval boolean := coalesce(public.fn_pode_avaliar_contrato(p_contrato), false);
  v_reg  boolean := coalesce(public.fn_pode_registrar_entrega(p_contrato), false);
  v_perf text := coalesce(public.fn_perfil_atual()::text, '');
  v_coord boolean;
  v_leitor boolean;
begin
  v_coord := v_perf in ('super_admin', 'coordenacao') and coalesce(public.fn_modulo_liberado('produtos'), false);
  v_leitor := v_coord or (v_perf = 'financeiro' and coalesce(public.fn_modulo_liberado('produtos'), false))
              or coalesce(public.tem_permissao('contratos'), false);
  return jsonb_build_object(
    'ver_ficha',    v_aval or v_reg or v_leitor,
    'editar_ficha', (v_aval or v_coord) and not v_forn,
    'ver_parecer',  (v_aval or v_leitor) and not v_forn,
    'gerar_parecer', v_reg or v_aval or v_coord,
    'refazer_parecer', (v_aval or v_coord) and not v_forn,
    'avaliar',      v_aval and not v_forn,
    'fornecedor',   v_forn);
end $$;
revoke execute on function public.fn_aderencia_permissoes(uuid) from public, anon;
grant execute on function public.fn_aderencia_permissoes(uuid) to authenticated;

-- ── Ficha: normalização (mesma para a tela e para a IA) ─────────────────────
create or replace function public.fn_ficha_normalizar(p jsonb)
returns jsonb language plpgsql immutable as $$
declare
  v_itens jsonb := '[]'::jsonb; v_anexos jsonb := '[]'::jsonb; it jsonb; n integer := 0;
  v_tipo text; v_tit text; v_form text[]; v_pal text[];
begin
  v_tit := btrim(coalesce(p->>'titulo', ''));
  if length(v_tit) < 3 then raise exception 'FICHA_INVALIDA: informe o título do produto.'; end if;
  for it in select * from jsonb_array_elements(coalesce(p->'itens', '[]'::jsonb)) loop
    if length(btrim(coalesce(it->>'texto', ''))) < 5 then continue; end if;
    n := n + 1;
    v_tipo := coalesce(it->>'tipo', 'conteudo');
    if v_tipo not in ('conteudo', 'formato', 'anexo', 'assinatura', 'objeto', 'prazo', 'outro') then v_tipo := 'outro'; end if;
    v_itens := v_itens || jsonb_build_array(jsonb_build_object(
      'id', 'i' || n,
      'texto', left(btrim(it->>'texto'), 600),
      'tipo', v_tipo,
      'obrigatorio', coalesce((it->>'obrigatorio')::boolean, true),
      'fonte', case when jsonb_typeof(it->'fonte') = 'object' then jsonb_build_object(
          'doc', case when it->'fonte'->>'doc' in ('tdr', 'contrato') then it->'fonte'->>'doc' else null end,
          'pagina', case when (it->'fonte'->>'pagina') ~ '^\d{1,4}$' then (it->'fonte'->>'pagina')::int else null end,
          'trecho', left(coalesce(it->'fonte'->>'trecho', ''), 400),
          'conferido', coalesce((it->'fonte'->>'conferido')::boolean, false))
        else null end));
  end loop;
  if n = 0 then raise exception 'FICHA_INVALIDA: a ficha precisa de pelo menos um item do que o produto deve conter.'; end if;
  if n > 40 then raise exception 'FICHA_INVALIDA: no máximo 40 itens por ficha.'; end if;
  for it in select * from jsonb_array_elements(coalesce(p->'anexos', '[]'::jsonb)) loop
    v_tipo := coalesce(it->>'tipo', 'outro');
    if v_tipo not in ('planilha', 'mapa', 'fotos', 'lista_presenca', 'outro') then v_tipo := 'outro'; end if;
    v_anexos := v_anexos || jsonb_build_array(jsonb_build_object('tipo', v_tipo, 'descricao', left(btrim(coalesce(it->>'descricao', '')), 300)));
  end loop;
  select coalesce(array_agg(distinct f), array['pdf']) into v_form
    from jsonb_array_elements_text(coalesce(p->'formatos', '["pdf"]'::jsonb)) f
   where f in ('pdf', 'docx', 'xlsx', 'csv', 'kml', 'kmz', 'shp', 'zip', 'jpg', 'png');
  select coalesce(array_agg(distinct left(btrim(k), 80)), array[]::text[]) into v_pal
    from jsonb_array_elements_text(coalesce(p->'palavras_chave', '[]'::jsonb)) k where length(btrim(k)) >= 3;
  return jsonb_build_object(
    'titulo', left(v_tit, 300),
    'objetivo', nullif(left(btrim(coalesce(p->>'objetivo', '')), 1500), ''),
    'itens', v_itens,
    'formatos', to_jsonb(v_form),
    'exige_assinatura', coalesce((p->>'exige_assinatura')::boolean, true),
    'anexos', v_anexos,
    'palavras_chave', to_jsonb(v_pal[1:15]),
    'prazo_texto', nullif(left(btrim(coalesce(p->>'prazo_texto', '')), 300), ''));
end $$;
revoke execute on function public.fn_ficha_normalizar(jsonb) from public, anon;
grant execute on function public.fn_ficha_normalizar(jsonb) to authenticated, service_role;

create or replace function public.fn_ficha_json(f public.produto_fichas)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when f.id is null then null else jsonb_build_object(
    'id', f.id, 'versao', f.versao, 'situacao', f.situacao, 'origem', f.origem, 'base_id', f.base_id,
    'titulo', f.titulo, 'objetivo', f.objetivo, 'itens', f.itens, 'formatos', to_jsonb(f.formatos),
    'exige_assinatura', f.exige_assinatura, 'anexos', f.anexos, 'palavras_chave', to_jsonb(f.palavras_chave),
    'prazo_texto', f.prazo_texto, 'fontes', f.fontes, 'justificativa', f.justificativa, 'ia_modelo', f.ia_modelo,
    'criado_em', f.criado_em, 'criado_por', (select nome_completo from usuarios where id = f.criado_por),
    'confirmado_em', f.confirmado_em, 'confirmado_por', (select nome_completo from usuarios where id = f.confirmado_por)) end
$$;
revoke execute on function public.fn_ficha_json(public.produto_fichas) from public, anon, authenticated;

-- Ficha de um produto para a tela: vigente (confirmada), proposta aberta (só para quem edita) e histórico
create or replace function public.fn_ficha_produto(p_produto uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p record; v_perm jsonb; v_vig public.produto_fichas; v_prop public.produto_fichas;
begin
  select cp.id, cp.numero_produto, cp.descricao, cp.valor_brl, cp.dt_vencimento, cp.contrato_id,
         c.numero as contrato_numero, c.objeto_pt, c.tdr_id, t.numero as tdr_numero
    into v_p
    from contratos_produtos cp join contratos c on c.id = cp.contrato_id left join tdrs t on t.id = c.tdr_id
   where cp.id = p_produto;
  if v_p.id is null then raise exception 'FICHA: produto não encontrado.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_p.contrato_id);
  if not coalesce((v_perm->>'ver_ficha')::boolean, false) then raise exception 'FICHA: sem acesso a este produto.'; end if;
  select * into v_vig from produto_fichas where produto_id = p_produto and situacao = 'confirmada';
  if (v_perm->>'editar_ficha')::boolean then
    select * into v_prop from produto_fichas where produto_id = p_produto and situacao = 'proposta' order by versao desc limit 1;
  end if;
  return jsonb_build_object(
    'produto', jsonb_build_object('id', v_p.id, 'numero', v_p.numero_produto, 'descricao', v_p.descricao,
       'valor_brl', v_p.valor_brl, 'dt_vencimento', v_p.dt_vencimento, 'contrato_id', v_p.contrato_id,
       'contrato_numero', v_p.contrato_numero, 'objeto', v_p.objeto_pt, 'tdr_numero', v_p.tdr_numero),
    'permissoes', v_perm,
    'vigente', public.fn_ficha_json(v_vig),
    'proposta', public.fn_ficha_json(v_prop),
    'historico', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'versao', f.versao, 'situacao', f.situacao,
        'origem', f.origem, 'criado_em', f.criado_em, 'justificativa', f.justificativa,
        'por', (select nome_completo from usuarios where id = coalesce(f.confirmado_por, f.criado_por))) order by f.versao desc)
      from produto_fichas f where f.produto_id = p_produto
        and ((v_perm->>'editar_ficha')::boolean or f.situacao in ('confirmada', 'substituida'))), '[]'::jsonb));
end $$;
revoke execute on function public.fn_ficha_produto(uuid) from public, anon;
grant execute on function public.fn_ficha_produto(uuid) to authenticated;

-- Situação das fichas de todos os produtos de um contrato
create or replace function public.fn_ficha_contrato(p_contrato uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_perm jsonb;
begin
  v_perm := public.fn_aderencia_permissoes(p_contrato);
  if not coalesce((v_perm->>'ver_ficha')::boolean, false) then raise exception 'FICHA: sem acesso a este contrato.'; end if;
  return jsonb_build_object('permissoes', v_perm, 'produtos', coalesce((
    select jsonb_agg(jsonb_build_object('id', cp.id, 'numero', cp.numero_produto, 'descricao', cp.descricao, 'situacao', cp.situacao,
      'ficha', (select jsonb_build_object('versao', f.versao, 'situacao', f.situacao, 'origem', f.origem) from produto_fichas f
                 where f.produto_id = cp.id and f.situacao = 'confirmada'),
      'proposta', case when (v_perm->>'editar_ficha')::boolean then (select jsonb_build_object('versao', f.versao, 'origem', f.origem, 'criado_em', f.criado_em)
                 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'proposta' order by f.versao desc limit 1) end)
      order by cp.numero_produto)
    from contratos_produtos cp where cp.contrato_id = p_contrato), '[]'::jsonb));
end $$;
revoke execute on function public.fn_ficha_contrato(uuid) from public, anon;
grant execute on function public.fn_ficha_contrato(uuid) to authenticated;

-- Salvar a ficha pela tela: rascunho (proposta manual) ou confirmação (vira a vigente)
create or replace function public.fn_ficha_salvar(p_produto uuid, p_dados jsonb, p_confirmar boolean, p_justificativa text, p_base uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_ct uuid; v_perm jsonb; v_n jsonb; v_vig uuid; v_ver integer; v_id uuid; v_uid uuid := auth.uid(); v_base public.produto_fichas;
begin
  select contrato_id into v_ct from contratos_produtos where id = p_produto;
  if v_ct is null then raise exception 'FICHA: produto não encontrado.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_ct);
  if v_uid is null or not coalesce((v_perm->>'editar_ficha')::boolean, false) then
    raise exception 'FICHA_SEM_PERMISSAO: só o responsável ou substituto da atividade, ou a coordenação, monta a ficha (nunca o fornecedor).';
  end if;
  perform 1 from contratos_produtos where id = p_produto for update;
  select id into v_vig from produto_fichas where produto_id = p_produto and situacao = 'confirmada';
  -- a base (o que a pessoa abriu) tem de ser a vigente ou a proposta aberta mais nova; senão alguém mudou no meio
  if p_base is not null then
    select * into v_base from produto_fichas where id = p_base and produto_id = p_produto;
    if v_base.id is null then raise exception 'FICHA: versão de base não encontrada.'; end if;
    if v_base.situacao not in ('confirmada', 'proposta')
       or (v_base.situacao = 'proposta' and exists (select 1 from produto_fichas g where g.produto_id = p_produto and g.situacao = 'proposta' and g.versao > v_base.versao)) then
      raise exception 'DOCUMENTO_ALTERADO: a ficha mudou enquanto você editava. Abra de novo.';
    end if;
  elsif v_vig is not null then
    raise exception 'DOCUMENTO_ALTERADO: este produto já tem ficha confirmada. Abra de novo.';
  end if;
  if v_vig is not null and p_confirmar and length(btrim(coalesce(p_justificativa, ''))) < 10 then
    raise exception 'FICHA_JUSTIFICAR: a ficha já estava confirmada; diga em pelo menos 10 caracteres por que muda.';
  end if;
  v_n := public.fn_ficha_normalizar(p_dados);
  select coalesce(max(versao), 0) + 1 into v_ver from produto_fichas where produto_id = p_produto;
  perform set_config('dima.aderencia', 'rpc', true);
  if p_confirmar then
    update produto_fichas set situacao = 'substituida', fechado_em = now() where produto_id = p_produto and situacao = 'confirmada';
  end if;
  update produto_fichas set situacao = 'descartada', fechado_em = now() where produto_id = p_produto and situacao = 'proposta';
  insert into produto_fichas (produto_id, contrato_id, versao, situacao, origem, base_id, titulo, objetivo, itens, formatos,
      exige_assinatura, anexos, palavras_chave, prazo_texto, fontes, justificativa, criado_por, confirmado_por, confirmado_em)
  values (p_produto, v_ct, v_ver, case when p_confirmar then 'confirmada' else 'proposta' end, 'manual', p_base,
      v_n->>'titulo', v_n->>'objetivo', v_n->'itens', array(select jsonb_array_elements_text(v_n->'formatos')),
      (v_n->>'exige_assinatura')::boolean, v_n->'anexos', array(select jsonb_array_elements_text(v_n->'palavras_chave')),
      v_n->>'prazo_texto', coalesce(v_base.fontes, '[]'::jsonb), nullif(btrim(coalesce(p_justificativa, '')), ''),
      v_uid, case when p_confirmar then v_uid end, case when p_confirmar then now() end)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_ficha_salvar(uuid, jsonb, boolean, text, uuid) from public, anon;
grant execute on function public.fn_ficha_salvar(uuid, jsonb, boolean, text, uuid) to authenticated;

-- Proposta gravada pela Edge Function (IA, quadro do TDR ou teste com o histórico)
create or replace function public.fn_ficha_registrar_ia(p_produto uuid, p_dados jsonb, p_origem text, p_fontes jsonb,
    p_modelo text, p_tokens_entrada integer, p_tokens_saida integer, p_custo numeric, p_usuario uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_ct uuid; v_n jsonb; v_ver integer; v_id uuid;
begin
  if p_origem not in ('ia', 'modelo_tdr', 'calibracao') then raise exception 'FICHA: origem inválida.'; end if;
  select contrato_id into v_ct from contratos_produtos where id = p_produto;
  if v_ct is null then raise exception 'FICHA: produto não encontrado.'; end if;
  perform 1 from contratos_produtos where id = p_produto for update;
  v_n := public.fn_ficha_normalizar(p_dados);
  select coalesce(max(versao), 0) + 1 into v_ver from produto_fichas where produto_id = p_produto;
  perform set_config('dima.aderencia', 'rpc', true);
  update produto_fichas set situacao = 'descartada', fechado_em = now()
   where produto_id = p_produto and situacao = 'proposta' and (origem = p_origem or (p_origem <> 'calibracao' and origem <> 'calibracao'));
  insert into produto_fichas (produto_id, contrato_id, versao, situacao, origem, titulo, objetivo, itens, formatos, exige_assinatura,
      anexos, palavras_chave, prazo_texto, fontes, ia_modelo, ia_tokens_entrada, ia_tokens_saida, ia_custo_usd, criado_por)
  values (p_produto, v_ct, v_ver, 'proposta', p_origem, v_n->>'titulo', v_n->>'objetivo', v_n->'itens',
      array(select jsonb_array_elements_text(v_n->'formatos')), (v_n->>'exige_assinatura')::boolean, v_n->'anexos',
      array(select jsonb_array_elements_text(v_n->'palavras_chave')), v_n->>'prazo_texto', coalesce(p_fontes, '[]'::jsonb),
      p_modelo, p_tokens_entrada, p_tokens_saida, p_custo, p_usuario)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_ficha_registrar_ia(uuid, jsonb, text, jsonb, text, integer, integer, numeric, uuid) from public, anon, authenticated;
grant execute on function public.fn_ficha_registrar_ia(uuid, jsonb, text, jsonb, text, integer, integer, numeric, uuid) to service_role;

-- ── Triagem no envio ─────────────────────────────────────────────────────────
create or replace function public.fn_minhash_sim(a integer[], b integer[])
returns numeric language sql immutable as $$
  select case when a is null or b is null or cardinality(a) <> 128 or cardinality(b) <> 128 then null
    else round((select count(*) from unnest(a, b) as t(x, y) where x = y)::numeric / 128, 3) end
$$;
revoke execute on function public.fn_minhash_sim(integer[], integer[]) from public, anon;
grant execute on function public.fn_minhash_sim(integer[], integer[]) to authenticated, service_role;

-- Antes de enviar: o arquivo é igual ou parecido com algum já entregue? Devolve rótulos só do que a pessoa pode saber.
create or replace function public.fn_triagem_comparar(p_produto uuid, p_arquivos jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ct record; v_forn boolean; a jsonb; v_out jsonb := '[]'::jsonb; v_ident jsonb; v_sem jsonb; v_mh integer[];
begin
  select cp.id, cp.contrato_id, c.fornecedor_id into v_ct from contratos_produtos cp join contratos c on c.id = cp.contrato_id where cp.id = p_produto;
  if v_ct.id is null then raise exception 'TRIAGEM: produto não encontrado.'; end if;
  if not coalesce(public.fn_pode_registrar_entrega(v_ct.contrato_id), false) then raise exception 'TRIAGEM: sem permissão para registrar entrega neste contrato.'; end if;
  v_forn := coalesce(public.fn_eh_fornecedor_do_contrato(v_ct.contrato_id), false);
  for a in select * from jsonb_array_elements(coalesce(p_arquivos, '[]'::jsonb)) loop
    v_mh := case when jsonb_typeof(a->'minhash') = 'array' then array(select (x)::int from jsonb_array_elements_text(a->'minhash') x) end;
    with achados as (
      select distinct on (i.arquivo_url) e.id as entrega_id, e.numero_entrega, e.situacao, cp.id as produto_id, cp.numero_produto,
             c.numero as contrato_numero, c.fornecedor_id, i.sha256, i.minhash
        from entrega_impressoes i
        join contratos_produtos_entregas e on e.id = i.entrega_id
        join contratos_produtos cp on cp.id = e.produto_id
        join contratos c on c.id = cp.contrato_id
       order by i.arquivo_url, i.origem desc
    ), rot as (
      select x.*, (x.produto_id = p_produto) as mesmo_produto,
             case when x.fornecedor_id = v_ct.fornecedor_id or not v_forn
                  then 'Produto ' || x.numero_produto || ' · contrato ' || x.contrato_numero || ' · entrega ' || x.numero_entrega
                  else 'um produto de outro contrato' end as rotulo
        from achados x
    )
    select
      coalesce((select jsonb_agg(jsonb_build_object('rotulo', r.rotulo, 'situacao', r.situacao, 'mesmo_produto', r.mesmo_produto,
                  'devolvida', r.situacao = 'devolvida'))
                  from rot r where r.sha256 = a->>'sha256'), '[]'::jsonb),
      coalesce((select jsonb_agg(s) from (select jsonb_build_object('rotulo', r.rotulo, 'situacao', r.situacao, 'mesmo_produto', r.mesmo_produto,
                  'similaridade', public.fn_minhash_sim(r.minhash, v_mh)) s
                  from rot r where v_mh is not null and r.sha256 <> coalesce(a->>'sha256', '')
                    and public.fn_minhash_sim(r.minhash, v_mh) >= 0.5
                  order by public.fn_minhash_sim(r.minhash, v_mh) desc limit 3) z), '[]'::jsonb)
      into v_ident, v_sem;
    v_out := v_out || jsonb_build_array(jsonb_build_object('chave', a->>'chave', 'identicos', v_ident, 'semelhantes', v_sem));
  end loop;
  return v_out;
end $$;
revoke execute on function public.fn_triagem_comparar(uuid, jsonb) from public, anon;
grant execute on function public.fn_triagem_comparar(uuid, jsonb) to authenticated;

-- Registro da triagem (depois dos documentos gravados, antes de a entrega ir para análise).
-- Confere de novo no banco o que recusa: arquivo idêntico a outro produto ou a entrega já aceita.
create or replace function public.fn_triagem_registrar(p_entrega uuid, p_avisos jsonb, p_justificativa text, p_impressoes jsonb, p_ficha uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_e record; v_id uuid; v_fortes integer; v_avisos integer; a jsonb; v_doc record; v_rep record; v_uid uuid := auth.uid();
begin
  select e.id, e.produto_id, e.contrato_id, e.situacao into v_e from contratos_produtos_entregas e where e.id = p_entrega;
  if v_e.id is null then raise exception 'TRIAGEM: entrega não encontrada.'; end if;
  if v_uid is null or not coalesce(public.fn_pode_registrar_entrega(v_e.contrato_id), false) then raise exception 'TRIAGEM: sem permissão.'; end if;
  if v_e.situacao <> 'pendente' then raise exception 'TRIAGEM: a triagem é registrada antes de a entrega ir para análise.'; end if;
  if jsonb_typeof(coalesce(p_avisos, '[]'::jsonb)) <> 'array' then raise exception 'TRIAGEM: avisos inválidos.'; end if;
  if p_ficha is not null and not exists (select 1 from produto_fichas where id = p_ficha and produto_id = v_e.produto_id) then p_ficha := null; end if;
  select count(*) filter (where x->>'nivel' = 'forte'), count(*) filter (where x->>'nivel' in ('forte', 'aviso'))
    into v_fortes, v_avisos from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) x;
  if exists (select 1 from jsonb_array_elements(coalesce(p_avisos, '[]'::jsonb)) x where x->>'nivel' = 'bloqueio') then
    raise exception 'TRIAGEM_BLOQUEIO: há arquivo que não pode ser enviado (vazio, ilegível ou repetido).';
  end if;
  if v_avisos > 0 and length(btrim(coalesce(p_justificativa, ''))) < 20 then
    raise exception 'TRIAGEM_JUSTIFICAR: a leitura dos arquivos trouxe avisos; explique em pelo menos 20 caracteres por que enviar assim.';
  end if;
  perform set_config('dima.aderencia', 'rpc', true);
  for a in select * from jsonb_array_elements(coalesce(p_impressoes, '[]'::jsonb)) loop
    select d.id, d.arquivo_url, d.arquivo_nome into v_doc from entrega_documentos d where d.entrega_id = p_entrega and d.arquivo_url = a->>'arquivo_url';
    if v_doc.id is null then raise exception 'TRIAGEM: arquivo % não pertence a esta entrega.', a->>'arquivo_url'; end if;
    if coalesce(a->>'sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'TRIAGEM: impressão do arquivo inválida.'; end if;
    -- arquivo idêntico a outro produto, ou a uma entrega deste produto que não foi devolvida
    select cp.numero_produto, e.numero_entrega, e.situacao, (e.produto_id = v_e.produto_id) as mesmo into v_rep
      from entrega_impressoes i join contratos_produtos_entregas e on e.id = i.entrega_id join contratos_produtos cp on cp.id = e.produto_id
     where i.sha256 = a->>'sha256' and i.entrega_id <> p_entrega
       and (e.produto_id <> v_e.produto_id or e.situacao <> 'devolvida')
     limit 1;
    if v_rep.numero_produto is not null then
      raise exception 'TRIAGEM_ARQUIVO_REPETIDO: o arquivo "%" é idêntico ao já entregue no Produto % (entrega %).', v_doc.arquivo_nome, v_rep.numero_produto, v_rep.numero_entrega;
    end if;
    insert into entrega_impressoes (entrega_id, documento_id, arquivo_url, arquivo_nome, sha256, minhash, paginas, caracteres, escaneado, assinado, origem)
    values (p_entrega, v_doc.id, v_doc.arquivo_url, v_doc.arquivo_nome, a->>'sha256',
      case when jsonb_typeof(a->'minhash') = 'array' and jsonb_array_length(a->'minhash') = 128
           then array(select (x)::int from jsonb_array_elements_text(a->'minhash') x) end,
      nullif(a->>'paginas', '')::int, nullif(a->>'caracteres', '')::int, (a->>'escaneado')::boolean, (a->>'assinado')::boolean, 'navegador')
    on conflict (arquivo_url, origem) do nothing;
  end loop;
  insert into entrega_triagens (entrega_id, produto_id, ficha_id, avisos, n_fortes, n_avisos, justificativa, criado_por)
  values (p_entrega, v_e.produto_id, p_ficha, coalesce(p_avisos, '[]'::jsonb), v_fortes, v_avisos, nullif(btrim(coalesce(p_justificativa, '')), ''), v_uid)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_triagem_registrar(uuid, jsonb, text, jsonb, uuid) from public, anon;
grant execute on function public.fn_triagem_registrar(uuid, jsonb, text, jsonb, uuid) to authenticated;

-- Entrega nova só vai para análise com a triagem registrada (a partir desta migração; o sistema passa)
create or replace function public.fn_trg_entrega_exige_triagem()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.situacao = 'em_analise' and old.situacao = 'pendente' and new.criado_em >= timestamptz '2099-01-01 00:00:00+00'  -- data real na migração _b (junto com a tela)
     and not exists (select 1 from entrega_triagens t where t.entrega_id = new.id) then
    raise exception 'TRIAGEM_OBRIGATORIA: a entrega precisa passar pela leitura dos arquivos antes de ir para avaliação. Atualize a página e registre de novo.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_entrega_exige_triagem() from public, anon, authenticated;
create or replace trigger trg_entrega_exige_triagem before update on public.contratos_produtos_entregas
  for each row execute function public.fn_trg_entrega_exige_triagem();

-- ── Parecer de aderência ─────────────────────────────────────────────────────
-- Impressões calculadas no servidor (a partir do arquivo guardado; as do navegador podem não ser confiáveis)
create or replace function public.fn_impressao_registrar_servidor(p_entrega uuid, p_lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare a jsonb; n integer := 0;
begin
  perform set_config('dima.aderencia', 'rpc', true);
  for a in select * from jsonb_array_elements(coalesce(p_lista, '[]'::jsonb)) loop
    if coalesce(a->>'sha256', '') !~ '^[0-9a-f]{64}$' then continue; end if;
    insert into entrega_impressoes (entrega_id, documento_id, arquivo_url, arquivo_nome, sha256, minhash, paginas, caracteres, escaneado, assinado, origem)
    values (p_entrega, (select d.id from entrega_documentos d where d.entrega_id = p_entrega and d.arquivo_url = a->>'arquivo_url' limit 1),
      a->>'arquivo_url', a->>'arquivo_nome', a->>'sha256',
      case when jsonb_typeof(a->'minhash') = 'array' and jsonb_array_length(a->'minhash') = 128
           then array(select (x)::int from jsonb_array_elements_text(a->'minhash') x) end,
      nullif(a->>'paginas', '')::int, nullif(a->>'caracteres', '')::int, (a->>'escaneado')::boolean, (a->>'assinado')::boolean, 'servidor')
    on conflict (arquivo_url, origem) do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.fn_impressao_registrar_servidor(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fn_impressao_registrar_servidor(uuid, jsonb) to service_role;

-- Repetidos/parecidos de uma entrega, pelas impressões do servidor (usado pela Edge Function e pelo parecer)
create or replace function public.fn_impressao_repetidos(p_entrega uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(z order by (z->>'similaridade')::numeric desc), '[]'::jsonb) from (
    select distinct on (i.arquivo_url, e2.id) jsonb_build_object(
      'arquivo', i.arquivo_nome,
      'produto', cp2.numero_produto, 'contrato', c2.numero, 'entrega', e2.numero_entrega, 'situacao', e2.situacao,
      'mesmo_produto', e2.produto_id = e.produto_id,
      'identico', j.sha256 = i.sha256,
      'similaridade', case when j.sha256 = i.sha256 then 1 else public.fn_minhash_sim(i.minhash, j.minhash) end) z
    from contratos_produtos_entregas e
    join entrega_impressoes i on i.entrega_id = e.id and i.origem = 'servidor'
    join entrega_impressoes j on j.entrega_id <> e.id and (j.sha256 = i.sha256 or public.fn_minhash_sim(i.minhash, j.minhash) >= 0.85)
    join contratos_produtos_entregas e2 on e2.id = j.entrega_id
    join contratos_produtos cp2 on cp2.id = e2.produto_id
    join contratos c2 on c2.id = cp2.contrato_id
    where e.id = p_entrega
    order by i.arquivo_url, e2.id, j.origem desc) x
$$;
revoke execute on function public.fn_impressao_repetidos(uuid) from public, anon, authenticated;
grant execute on function public.fn_impressao_repetidos(uuid) to service_role;

create or replace function public.fn_parecer_registrar(p_entrega uuid, p_ficha uuid, p_dados jsonb, p_calibracao boolean, p_usuario uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_custo numeric; pr record;
begin
  if not exists (select 1 from contratos_produtos_entregas where id = p_entrega) then raise exception 'PARECER: entrega não encontrada.'; end if;
  select * into pr from public.fn_ia_preco(coalesce(p_dados->>'modelo', ''));
  v_custo := round((coalesce((p_dados->>'tokens_entrada')::numeric, 0) * pr.entrada + coalesce((p_dados->>'tokens_saida')::numeric, 0) * pr.saida) / 1000000, 4);
  perform set_config('dima.aderencia', 'rpc', true);
  update entrega_pareceres set ativo = false, inativado_em = now() where entrega_id = p_entrega and ativo and calibracao = coalesce(p_calibracao, false);
  insert into entrega_pareceres (entrega_id, ficha_id, situacao, calibracao, itens, objeto, identificacao, resumo, pontos_atencao,
      verificacoes, lidos, nao_lidos, erro, modelo, tokens_entrada, tokens_saida, custo_usd, solicitado_por)
  values (p_entrega, p_ficha, coalesce(p_dados->>'situacao', 'concluido'), coalesce(p_calibracao, false),
      coalesce(p_dados->'itens', '[]'::jsonb), p_dados->'objeto', p_dados->'identificacao', p_dados->>'resumo',
      coalesce(p_dados->'pontos_atencao', '[]'::jsonb), coalesce(p_dados->'verificacoes', '[]'::jsonb),
      coalesce(p_dados->'lidos', '[]'::jsonb), coalesce(p_dados->'nao_lidos', '[]'::jsonb), p_dados->>'erro',
      p_dados->>'modelo', (p_dados->>'tokens_entrada')::int, (p_dados->>'tokens_saida')::int,
      case when p_dados->>'modelo' is not null then v_custo end, p_usuario)
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.fn_parecer_registrar(uuid, uuid, jsonb, boolean, uuid) from public, anon, authenticated;
grant execute on function public.fn_parecer_registrar(uuid, uuid, jsonb, boolean, uuid) to service_role;

-- Parecer da entrega para a tela de avaliação (quem avalia, coordenação, financeiro; nunca o fornecedor)
create or replace function public.fn_parecer_entrega(p_entrega uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_e record; v_perm jsonb; v_par public.entrega_pareceres; v_f public.produto_fichas;
begin
  select e.id, e.contrato_id, e.produto_id, e.situacao into v_e from contratos_produtos_entregas e where e.id = p_entrega;
  if v_e.id is null then raise exception 'PARECER: entrega não encontrada.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_e.contrato_id);
  if not coalesce((v_perm->>'ver_parecer')::boolean, false) then raise exception 'PARECER: sem acesso ao parecer desta entrega.'; end if;
  select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and not calibracao;
  if v_par.id is null then select * into v_par from entrega_pareceres where entrega_id = p_entrega and ativo and calibracao; end if;
  if v_par.ficha_id is not null then select * into v_f from produto_fichas where id = v_par.ficha_id; end if;
  return jsonb_build_object(
    'permissoes', v_perm,
    'entrega', jsonb_build_object('id', v_e.id, 'situacao', v_e.situacao),
    'ficha_vigente', (select jsonb_build_object('id', f.id, 'versao', f.versao) from produto_fichas f where f.produto_id = v_e.produto_id and f.situacao = 'confirmada'),
    'parecer', case when v_par.id is null then null else jsonb_build_object(
      'id', v_par.id, 'situacao', v_par.situacao, 'calibracao', v_par.calibracao, 'itens', v_par.itens, 'objeto', v_par.objeto,
      'identificacao', v_par.identificacao, 'resumo', v_par.resumo, 'pontos_atencao', v_par.pontos_atencao,
      'verificacoes', v_par.verificacoes, 'lidos', v_par.lidos, 'nao_lidos', v_par.nao_lidos, 'erro', v_par.erro,
      'modelo', v_par.modelo, 'custo_usd', v_par.custo_usd, 'criado_em', v_par.criado_em,
      'solicitado_por', (select nome_completo from usuarios where id = v_par.solicitado_por),
      'ficha', case when v_f.id is null then null else jsonb_build_object('id', v_f.id, 'versao', v_f.versao, 'situacao', v_f.situacao, 'titulo', v_f.titulo) end) end,
    'avaliacoes', coalesce((select jsonb_agg(jsonb_build_object('item_id', a.item_id, 'concorda', a.concorda, 'nota', a.nota,
         'por', (select nome_completo from usuarios where id = a.avaliado_por), 'em', a.criado_em))
       from (select distinct on (item_id) * from entrega_parecer_avaliacoes where parecer_id = v_par.id order by item_id, criado_em desc) a), '[]'::jsonb),
    'triagem', (select jsonb_build_object('avisos', t.avisos, 'justificativa', t.justificativa, 'n_fortes', t.n_fortes, 'n_avisos', t.n_avisos,
         'por', (select nome_completo from usuarios where id = t.criado_por), 'em', t.criado_em)
       from entrega_triagens t where t.entrega_id = p_entrega order by t.criado_em desc limit 1));
end $$;
revoke execute on function public.fn_parecer_entrega(uuid) from public, anon;
grant execute on function public.fn_parecer_entrega(uuid) to authenticated;

-- Quem avalia diz se concorda com cada item do parecer (discordar pede nota)
create or replace function public.fn_parecer_avaliar(p_parecer uuid, p_item text, p_concorda boolean, p_nota text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ct uuid; v_itens jsonb; v_perm jsonb;
begin
  select e.contrato_id, p.itens into v_ct, v_itens from entrega_pareceres p join contratos_produtos_entregas e on e.id = p.entrega_id
   where p.id = p_parecer and p.ativo;
  if v_ct is null then raise exception 'PARECER: parecer não encontrado ou substituído.'; end if;
  v_perm := public.fn_aderencia_permissoes(v_ct);
  if auth.uid() is null or not (coalesce((v_perm->>'avaliar')::boolean, false) or coalesce((v_perm->>'refazer_parecer')::boolean, false)) then
    raise exception 'PARECER: só quem avalia a entrega marca a concordância.';
  end if;
  if p_item <> 'objeto' and not exists (select 1 from jsonb_array_elements(v_itens) x where x->>'item_id' = p_item) then
    raise exception 'PARECER: item inexistente.';
  end if;
  if p_concorda is null then raise exception 'PARECER: diga se concorda.'; end if;
  if not p_concorda and length(btrim(coalesce(p_nota, ''))) < 10 then
    raise exception 'PARECER_NOTA: para discordar, explique em pelo menos 10 caracteres.';
  end if;
  insert into entrega_parecer_avaliacoes (parecer_id, item_id, concorda, nota, avaliado_por)
  values (p_parecer, p_item, p_concorda, nullif(btrim(coalesce(p_nota, '')), ''), auth.uid());
end $$;
revoke execute on function public.fn_parecer_avaliar(uuid, text, boolean, text) from public, anon;
grant execute on function public.fn_parecer_avaliar(uuid, text, boolean, text) to authenticated;

-- ── Auditor ──────────────────────────────────────────────────────────────────
create or replace function public.fn_auditoria_aderencia()
returns table (severidade text, titulo text, descricao text, recomendacao text, referencia_tabela text, referencia_id uuid, referencia_label text)
language sql stable security definer set search_path = public as $$
  -- 1. arquivo idêntico em produtos diferentes (impressões do servidor)
  select 'alto', 'Aderência: arquivo idêntico em produtos diferentes',
    format('O arquivo "%s" do Produto %s (contrato %s, entrega %s) é idêntico ao do Produto %s (entrega %s).',
      i.arquivo_nome, cp.numero_produto, c.numero, e.numero_entrega, cp2.numero_produto, e2.numero_entrega),
    'Conferir se o mesmo relatório foi entregue duas vezes; se sim, devolver a entrega mais nova.',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from entrega_impressoes i
  join entrega_impressoes j on j.sha256 = i.sha256 and j.entrega_id <> i.entrega_id
  join contratos_produtos_entregas e on e.id = i.entrega_id
  join contratos_produtos_entregas e2 on e2.id = j.entrega_id
  join contratos_produtos cp on cp.id = e.produto_id
  join contratos_produtos cp2 on cp2.id = e2.produto_id
  join contratos c on c.id = cp.contrato_id
  where i.origem = 'servidor' and j.origem = 'servidor' and e.produto_id <> e2.produto_id
    and e.situacao not in ('devolvida', 'pendente') and e2.situacao not in ('devolvida', 'pendente')
    and (e.criado_em, e.id) > (e2.criado_em, e2.id)
  union all
  -- 2. aprovado com item obrigatório que o parecer apontou e ninguém discordou
  select 'medio', 'Aderência: aprovado com item apontado pelo parecer',
    format('A entrega %s do Produto %s (contrato %s) foi aprovada com %s item(ns) obrigatório(s) que o parecer apontou como não atendido(s) ou não encontrado(s), sem nota de discordância de quem avaliou.',
      e.numero_entrega, cp.numero_produto, c.numero, x.n),
    'Quem avaliou registra, no parecer, por que o item está atendido (ou a entrega é revista).',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from contratos_produtos_entregas e
  join entrega_pareceres p on p.entrega_id = e.id and p.ativo and not p.calibracao and p.situacao = 'concluido'
  join contratos_produtos cp on cp.id = e.produto_id
  join contratos c on c.id = cp.contrato_id
  cross join lateral (
    select count(*) n from jsonb_array_elements(p.itens) it
     where it->>'veredito' in ('nao_atende', 'nao_encontrado') and coalesce((it->>'obrigatorio')::boolean, true)
       and not exists (select 1 from entrega_parecer_avaliacoes a where a.parecer_id = p.id and a.item_id = it->>'item_id' and not a.concorda)) x
  where e.situacao in ('em_conferencia', 'aprovada') and x.n > 0
  union all
  -- 3. contrato com produto a entregar sem ficha confirmada (uma linha por contrato)
  select 'baixo', 'Aderência: produtos sem ficha confirmada',
    format('O contrato %s tem %s produto(s) ainda a entregar ou em avaliação sem ficha confirmada (o que o produto deve conter); a leitura da entrega fica só com as conferências gerais.', c.numero, count(*)),
    'O responsável pela atividade monta e confirma as fichas na janela do produto (Montar com a IA).',
    'contratos', c.id, 'Contrato ' || c.numero
  from contratos c join contratos_produtos cp on cp.contrato_id = c.id
  where c.status = 'vigente' and cp.situacao in ('pendente', 'em_analise', 'devolvido', 'entrega_parcial')
    and not exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
  group by c.id, c.numero
  union all
  -- 4. avisos fortes da triagem ignorados com frequência (90 dias)
  select 'baixo', 'Aderência: avisos da triagem ignorados com frequência',
    format('%s enviou %s entregas nos últimos 90 dias apesar de avisos fortes da leitura dos arquivos (ex.: arquivo que não parece ser o produto).', u.nome_completo, count(*)),
    'Conversar com quem registra as entregas; conferir as justificativas na janela do produto.',
    'usuarios', u.id, u.nome_completo
  from entrega_triagens t join usuarios u on u.id = t.criado_por
  join contratos_produtos_entregas e on e.id = t.entrega_id
  where t.n_fortes > 0 and t.criado_em > now() - interval '90 days'
  group by u.id, u.nome_completo having count(*) >= 3
  union all
  -- 5. entrega em análise sem parecer (com ficha confirmada) há mais de 2 dias
  select 'baixo', 'Aderência: entrega em avaliação sem parecer',
    format('A entrega %s do Produto %s (contrato %s) está em avaliação há %s dias, com ficha confirmada, mas sem parecer de aderência (a leitura pode ter falhado).',
      e.numero_entrega, cp.numero_produto, c.numero, (current_date - e.criado_em::date)),
    'Abrir a entrega e pedir o parecer de novo.',
    'contratos_produtos_entregas', e.id, 'Contrato ' || c.numero || ' · Produto ' || cp.numero_produto
  from contratos_produtos_entregas e join contratos_produtos cp on cp.id = e.produto_id join contratos c on c.id = cp.contrato_id
  where e.situacao = 'em_analise' and e.criado_em < now() - interval '2 days'
    and exists (select 1 from produto_fichas f where f.produto_id = cp.id and f.situacao = 'confirmada')
    and not exists (select 1 from entrega_pareceres p where p.entrega_id = e.id and p.ativo and not p.calibracao and p.situacao = 'concluido')
  union all
  -- 6. propostas da IA esperando confirmação há mais de 15 dias (uma linha)
  select 'info', 'Aderência: fichas propostas aguardando confirmação',
    format('%s ficha(s) proposta(s) pela IA aguardam confirmação há mais de 15 dias.', count(*)),
    'O responsável pela atividade revisa e confirma (ou corrige) cada ficha.',
    'produto_fichas', null::uuid, 'Fichas dos produtos'
  from produto_fichas f
  where f.situacao = 'proposta' and f.origem in ('ia', 'modelo_tdr') and f.criado_em < now() - interval '15 days'
    and not exists (select 1 from produto_fichas g where g.produto_id = f.produto_id and g.situacao = 'confirmada')
  having count(*) > 0
$$;
revoke execute on function public.fn_auditoria_aderencia() from public, anon, authenticated;
grant execute on function public.fn_auditoria_aderencia() to service_role;
