-- ════════════════════════════════════════════════════════════════════════════
-- TDR — Fase 5: ler o documento anexado ao TDR e completar as seções do modelo oficial
-- (pedido do dono, 03/12/2026: "informações em branco no formulário constam no documento carregado").
--
-- Fluxo:
--   1. A tela pede a leitura (fn_tdr_doc_leitura_criar): só no modelo oficial, só quem edita direto ou propõe,
--      TDR com arquivo .docx/.pdf no bucket tdrs-arquivos; uma leitura em andamento por TDR; 12 por pessoa/dia.
--   2. A Edge Function ler-tdr-documento lê o arquivo (texto, sem CPF/CNPJ/e-mail/telefone), pede à IA o texto de
--      cada seção do modelo COM O TRECHO do arquivo de onde tirou, confere o trecho no texto e grava o resultado
--      aqui (service_role). Nada muda no TDR.
--   3. A pessoa revisa na prévia (vêm marcadas só as seções vazias ou com pendência) e aplica
--      (fn_tdr_doc_aplicar_leitura): elaboradora na elaboração ⇒ revisão nova (importacao); os demais ⇒ propostas
--      origem 'arquivo'. O arquivo lido entra em tdr_doc_arquivos (tipo arquivo_tdr) com o SHA-256 que o servidor calculou.
-- Tabela sem policy nem grant para cliente: tudo por RPC. A ligação com tdrs (sai junto com o TDR) está no _sql_editor.sql.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.tdr_doc_leituras (
  id              uuid primary key default gen_random_uuid(),
  tdr_id          uuid not null,   -- chave para tdrs com cascata: 20261214_tdr_07_leitura_documento_sql_editor.sql
  modelo          text not null,
  revisao_base    integer not null,
  arquivo_caminho text not null,
  arquivo_nome    text,
  arquivo_sha256  text,
  situacao        text not null default 'processando'
                  check (situacao in ('processando','pronta','erro','aplicada','descartada')),
  resultado       jsonb,
  erro            text,
  modelo_ia       text,
  tokens_entrada  integer,
  tokens_saida    integer,
  custo_usd       numeric,
  arquivo_id      uuid references public.tdr_doc_arquivos(id),
  revisao_gerada  integer,
  propostas       text[],
  solicitado_por  uuid not null references public.usuarios(id),
  criado_em       timestamptz not null default now(),
  concluido_em    timestamptz,
  aplicada_em     timestamptz
);
create index if not exists tdr_doc_leituras_tdr_idx on public.tdr_doc_leituras (tdr_id, criado_em desc);
create index if not exists tdr_doc_leituras_quem_idx on public.tdr_doc_leituras (solicitado_por, criado_em desc);
alter table public.tdr_doc_leituras enable row level security;
revoke all on public.tdr_doc_leituras from public, anon, authenticated;
grant select, insert, update on public.tdr_doc_leituras to service_role;

-- Caminho do arquivo do TDR dentro do bucket tdrs-arquivos (a URL guardada é só portadora do caminho)
create or replace function public.fn_tdr_doc_caminho_arquivo(p_url text)
returns text language sql immutable set search_path = public as $$
  select nullif(split_part(substring(coalesce(p_url, '') from '/object/(?:public|sign)/tdrs-arquivos/(.+)$'), '?', 1), '')
$$;
revoke execute on function public.fn_tdr_doc_caminho_arquivo(text) from public, anon;
grant execute on function public.fn_tdr_doc_caminho_arquivo(text) to authenticated, service_role;

-- 1. Pedir a leitura ------------------------------------------------------------------------------
create or replace function public.fn_tdr_doc_leitura_criar(p_tdr uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tdrs%rowtype; v_cam text; v_ext text; v_cur public.tdr_doc_revisoes%rowtype;
        v_id uuid; v_n integer;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into t from public.tdrs where id = p_tdr;
  if not found or not public.fn_tdr_pode_ver(p_tdr) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  if coalesce(t.doc_modelo, 'provisorio') = 'provisorio' then
    raise exception 'TDR_LEITURA: passe o TDR para o modelo oficial antes de ler o documento anexado.';
  end if;
  if not (public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null) or public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid, null)) then
    raise exception 'TDR_LEITURA: você não pode alterar o texto deste TDR nesta fase.';
  end if;
  v_cam := public.fn_tdr_doc_caminho_arquivo(t.arquivo_url);
  if v_cam is null then raise exception 'TDR_LEITURA: este TDR não tem documento anexado.'; end if;
  v_ext := lower(regexp_replace(v_cam, '^.*\.', ''));
  if v_ext not in ('docx','pdf') then
    raise exception 'TDR_LEITURA: só é possível ler documento em Word (.docx) ou PDF. O anexo é .%.', v_ext;
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'tdrs-arquivos' and name = v_cam) then
    raise exception 'TDR_LEITURA: o documento anexado não está no armazenamento do TDR.';
  end if;
  perform pg_advisory_xact_lock(hashtext('tdr_leitura:' || p_tdr));
  if exists (select 1 from public.tdr_doc_leituras where tdr_id = p_tdr and situacao = 'processando'
              and criado_em > now() - interval '10 minutes') then
    raise exception 'TDR_LEITURA: já há uma leitura deste documento em andamento. Aguarde terminar.';
  end if;
  select count(*) into v_n from public.tdr_doc_leituras where solicitado_por = v_uid and criado_em > now() - interval '1 day';
  if v_n >= 12 then raise exception 'TDR_LEITURA: limite de 12 leituras por dia atingido. Tente amanhã.'; end if;

  perform public.fn_tdr_doc_garantir(p_tdr, v_uid);
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  -- leitura velha que ficou presa vira erro
  update public.tdr_doc_leituras set situacao = 'erro', erro = 'A leitura não terminou.', concluido_em = now()
   where tdr_id = p_tdr and situacao = 'processando';
  insert into public.tdr_doc_leituras (tdr_id, modelo, revisao_base, arquivo_caminho, arquivo_nome, solicitado_por)
  values (p_tdr, t.doc_modelo, v_cur.numero, v_cam, left(coalesce(t.arquivo_nome, regexp_replace(v_cam, '^.*/', '')), 300), v_uid)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'modelo', t.doc_modelo, 'revisao', v_cur.numero);
end $$;
revoke execute on function public.fn_tdr_doc_leitura_criar(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_leitura_criar(uuid) to authenticated;

-- 2. O que a Edge Function precisa (só service_role): TDR, seções do modelo e texto vigente de cada uma
create or replace function public.fn_tdr_doc_leitura_contexto(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.tdr_doc_leituras%rowtype; t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype; v_conf jsonb;
begin
  select * into l from public.tdr_doc_leituras where id = p_id;
  if not found then return null; end if;
  select * into t from public.tdrs where id = l.tdr_id;
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = l.tdr_id order by numero desc limit 1;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_conf from jsonb_array_elements(coalesce(public.fn_tdr_doc_conferir(l.tdr_id), '[]'::jsonb)) x;
  return jsonb_build_object(
    'leitura', to_jsonb(l) - 'resultado',
    'tdr', jsonb_build_object('id', t.id, 'numero', t.numero, 'tipo', t.tipo, 'valor_brl', t.valor_brl, 'valor_usd', t.valor_usd),
    'revisao', v_cur.numero,
    'pendencias', v_conf,
    'secoes', (select coalesce(jsonb_agg(jsonb_build_object(
                  'codigo', m.codigo, 'numero', m.numero, 'titulo', m.titulo, 'tipo', m.tipo, 'orientacao', m.orientacao,
                  'obrigatoria', m.obrigatoria, 'esquema', m.esquema,
                  'texto', (select s->>'texto' from jsonb_array_elements(v_cur.conteudo->'secoes') s where s->>'codigo' = m.codigo limit 1),
                  'dados', public.fn_tdr_doc_dados(v_cur.conteudo, m.codigo)) order by m.ordem), '[]'::jsonb)
               from public.tdr_doc_secoes_modelo m
              where m.modelo = l.modelo and m.ativo and m.tipo not in ('titulo','fixo','auto')));
end $$;
revoke execute on function public.fn_tdr_doc_leitura_contexto(uuid) from public, anon, authenticated;
grant execute on function public.fn_tdr_doc_leitura_contexto(uuid) to service_role;

-- 3. Acompanhar a leitura (só quem pediu) -----------------------------------------------------------
create or replace function public.fn_tdr_doc_leitura(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.tdr_doc_leituras%rowtype;
begin
  select * into l from public.tdr_doc_leituras where id = p_id;
  if not found or l.solicitado_por is distinct from auth.uid() or not public.fn_tdr_pode_ver(l.tdr_id) then
    raise exception 'TDR_LEITURA: leitura não encontrada.';
  end if;
  return jsonb_build_object('id', l.id, 'tdr_id', l.tdr_id, 'modelo', l.modelo, 'revisao_base', l.revisao_base,
    'arquivo_nome', l.arquivo_nome, 'arquivo_sha256', l.arquivo_sha256, 'situacao', l.situacao,
    'resultado', l.resultado, 'erro', l.erro, 'criado_em', l.criado_em, 'concluido_em', l.concluido_em,
    'revisao_gerada', l.revisao_gerada, 'propostas', l.propostas);
end $$;
revoke execute on function public.fn_tdr_doc_leitura(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_leitura(uuid) to authenticated;

-- Descartar a prévia sem aplicar (só quem pediu)
create or replace function public.fn_tdr_doc_leitura_descartar(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.tdr_doc_leituras set situacao = 'descartada', concluido_em = coalesce(concluido_em, now())
   where id = p_id and solicitado_por = auth.uid() and situacao in ('pronta','processando','erro');
  return jsonb_build_object('ok', found);
end $$;
revoke execute on function public.fn_tdr_doc_leitura_descartar(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_leitura_descartar(uuid) to authenticated;

-- 4. Aplicar o que a pessoa conferiu ----------------------------------------------------------------
-- p_textos {codigo: texto} e p_dados {codigo: dados} — só seções que a leitura trouxe; o banco normaliza os quadros.
create or replace function public.fn_tdr_doc_aplicar_leitura(p_leitura uuid, p_textos jsonb, p_dados jsonb,
                                                             p_justificativa text, p_base integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l public.tdr_doc_leituras%rowtype; t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype;
        o record; v_arq uuid; v_direta boolean; v_ids uuid[] := '{}'; v_id uuid; k text; v jsonb;
        m public.tdr_doc_secoes_modelo%rowtype; v_norm jsonb; v_antes jsonb; v_seq integer; v_cont jsonb; v_rev integer;
        p record; v_cods text[]; v_lidas text[]; v_just text := btrim(coalesce(p_justificativa, '')); v_txt jsonb := '{}'::jsonb;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into l from public.tdr_doc_leituras where id = p_leitura for update;
  if not found or l.solicitado_por is distinct from v_uid then raise exception 'TDR_LEITURA: leitura não encontrada.'; end if;
  if l.situacao <> 'pronta' then raise exception 'TDR_LEITURA: esta leitura não está pronta para aplicar (situação: %).', l.situacao; end if;
  select * into t from public.tdrs where id = l.tdr_id for update;
  if not found or not public.fn_tdr_pode_ver(l.tdr_id) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  if coalesce(t.doc_modelo, 'provisorio') <> l.modelo then
    raise exception 'TDR_LEITURA: o modelo do TDR mudou depois da leitura. Leia o documento de novo.';
  end if;
  v_direta := public.fn_tdr_doc_pode_u(l.tdr_id, 'direta', v_uid, null);
  if not v_direta and not public.fn_tdr_doc_pode_u(l.tdr_id, 'propor', v_uid, null) then
    raise exception 'TDR_DOC: você não pode alterar o texto deste TDR nesta fase.';
  end if;
  if length(v_just) < 10 then raise exception 'TDR_DOC: escreva o que foi completado e por quê (pelo menos 10 caracteres).'; end if;
  if coalesce(l.arquivo_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'TDR_LEITURA: a leitura não registrou o SHA-256 do arquivo.'; end if;

  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || l.tdr_id));
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = l.tdr_id order by numero desc limit 1;
  if p_base is not null and p_base <> v_cur.numero then
    raise exception 'DOCUMENTO_ALTERADO: o texto do TDR mudou (revisão %) depois que você abriu (revisão %).', v_cur.numero, p_base;
  end if;
  select array_agg(s->>'codigo') into v_lidas from jsonb_array_elements(coalesce(l.resultado->'secoes', '[]'::jsonb)) s;
  v_lidas := coalesce(v_lidas, '{}');

  -- só seções que a leitura trouxe
  if p_textos is not null and jsonb_typeof(p_textos) = 'object' then
    for k, v in select key, value from jsonb_each(p_textos) loop
      if not (k = any(v_lidas)) then raise exception 'TDR_LEITURA: a seção % não veio da leitura.', k; end if;
      if jsonb_typeof(v) <> 'string' or btrim(v #>> '{}') = '' then continue; end if;
      v_txt := v_txt || jsonb_build_object(k, left(v #>> '{}', 60000));
    end loop;
  end if;
  if p_dados is not null and jsonb_typeof(p_dados) = 'object' then
    for k in select key from jsonb_each(p_dados) loop
      if not (k = any(v_lidas)) then raise exception 'TDR_LEITURA: a seção % não veio da leitura.', k; end if;
    end loop;
  end if;
  if v_txt = '{}'::jsonb and (p_dados is null or p_dados = '{}'::jsonb) then
    raise exception 'TDR_LEITURA: marque pelo menos uma seção para aplicar.';
  end if;

  select (metadata->>'eTag') as etag, (metadata->>'size')::bigint as tam into o
    from storage.objects where bucket_id = 'tdrs-arquivos' and name = l.arquivo_caminho;
  if not found then raise exception 'TDR_LEITURA: o documento lido não está mais no armazenamento do TDR.'; end if;

  perform set_config('dima.tdr_doc', 'rpc', true);
  insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, sha256, etag, tamanho, observacao, criado_por)
  values (l.tdr_id, 'arquivo_tdr', v_cur.numero, l.arquivo_caminho, left(l.arquivo_nome, 300), l.arquivo_sha256, o.etag, o.tam,
          left('Documento anexado ao TDR lido para completar as seções. ' || v_just, 500), v_uid)
  returning id into v_arq;

  if v_txt <> '{}'::jsonb then
    v_ids := public.fn_tdr_doc_registrar(l.tdr_id, v_uid, v_txt, v_just, case when v_direta then 'edicao_direta' else 'arquivo' end, v_arq, null);
  end if;
  if p_dados is not null and jsonb_typeof(p_dados) = 'object' then
    for k, v in select key, value from jsonb_each(p_dados) loop
      select * into m from public.tdr_doc_secoes_modelo where codigo = k and ativo and modelo = l.modelo;
      if m.codigo is null or m.tipo in ('texto','titulo','fixo','auto') then continue; end if;
      v_norm := public.fn_tdr_doc_norm_dados(k, v);
      v_antes := public.fn_tdr_doc_dados(v_cur.conteudo, k);
      if v_norm is not distinct from v_antes then continue; end if;
      select count(*) + 1 into v_seq from public.tdr_doc_propostas where tdr_id = l.tdr_id;
      insert into public.tdr_doc_propostas (tdr_id, codigo, revisao_base, secao, antes, depois, justificativa, origem, autor_id,
                                            arquivo_id, dados_antes, dados_depois)
      values (l.tdr_id, 'P-' || lpad(v_seq::text, 3, '0'), v_cur.numero, k, public.fn_tdr_doc_dados_texto(v_antes),
              public.fn_tdr_doc_dados_texto(v_norm), v_just, case when v_direta then 'edicao_direta' else 'arquivo' end,
              v_uid, v_arq, v_antes, v_norm)
      returning id into v_id;
      v_ids := v_ids || v_id;
    end loop;
  end if;
  select array_agg(codigo order by codigo) into v_cods from public.tdr_doc_propostas where id = any(v_ids);

  if coalesce(array_length(v_ids, 1), 0) > 0 then
    if v_direta then
      v_cont := v_cur.conteudo;
      for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
        v_cont := case when p.dados_depois is not null then public.fn_tdr_doc_com_dados(v_cont, p.secao, p.dados_depois)
                       else public.fn_tdr_doc_com_texto(v_cont, p.secao, p.depois) end;
      end loop;
      v_rev := public.fn_tdr_doc_nova_revisao(l.tdr_id, v_cont, 'importacao', v_ids, v_uid,
                                              'Completado a partir do documento anexado (' || array_to_string(v_cods, ', ') || ')');
      update public.tdr_doc_propostas set status = 'aceita', decidido_por = v_uid, decidido_em = now(),
             motivo_decisao = 'Edição direta da elaboradora (leitura do documento anexado).', revisao_gerada = v_rev
       where id = any(v_ids);
      perform public.fn_tdr_doc_evento(l.tdr_id, 'direta', v_uid, v_ids[1], v_rev, null, v_arq,
                                       jsonb_build_object('propostas', v_cods, 'justificativa', v_just, 'leitura', l.id));
    else
      for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
        perform public.fn_tdr_doc_evento(l.tdr_id, 'proposta', v_uid, p.id, p.revisao_base, null, v_arq,
                                         jsonb_build_object('codigo', p.codigo, 'secao', p.secao, 'origem', p.origem, 'leitura', l.id));
      end loop;
      perform public.fn_tdr_doc_avisar(l.tdr_id, 'tdr_proposta', 'TDR ' || t.numero || ': ' || array_length(v_ids, 1)
                                       || ' alteração(ões) tirada(s) do documento anexado', v_just, public.fn_tdr_doc_decisores(l.tdr_id), v_uid);
    end if;
  end if;

  perform public.fn_tdr_doc_evento(l.tdr_id, 'arquivo', v_uid, null, coalesce(v_rev, v_cur.numero), null, v_arq,
                                   jsonb_build_object('tipo', 'leitura', 'leitura', l.id, 'propostas', coalesce(to_jsonb(v_cods), '[]'::jsonb)));
  perform set_config('dima.tdr_doc', '', true);
  update public.tdr_doc_leituras set situacao = 'aplicada', aplicada_em = now(), arquivo_id = v_arq, revisao_gerada = v_rev,
         propostas = coalesce(v_cods, '{}') where id = l.id;
  return jsonb_build_object('ok', true, 'direta', v_direta, 'revisao', coalesce(v_rev, v_cur.numero),
                            'propostas', coalesce(to_jsonb(v_cods), '[]'::jsonb), 'nada', coalesce(array_length(v_ids, 1), 0) = 0);
end $$;
revoke execute on function public.fn_tdr_doc_aplicar_leitura(uuid, jsonb, jsonb, text, integer) from public, anon;
grant execute on function public.fn_tdr_doc_aplicar_leitura(uuid, jsonb, jsonb, text, integer) to authenticated;

-- ROPA: o texto do documento (sem CPF/CNPJ/e-mail/telefone) vai à Anthropic para a leitura
update public.lgpd_tratamentos
   set tabelas = case when 'tdr_doc_leituras' = any(tabelas) then tabelas else array_append(tabelas, 'tdr_doc_leituras') end,
       operadores = case when operadores ilike '%Anthropic%' then operadores
                         else operadores || '; Anthropic (leitura do documento anexado ao TDR, texto sem CPF/CNPJ/e-mail/telefone)' end,
       atualizado_em = now()
 where codigo = 'TRAT-012';
