-- TDR · Fase 2b (docs/tdr/modelos.md, 29/11/2026): edição dos quadros e tabelas do modelo oficial + trava das pendências
--
--   1. Quadro, tabela e marcações se editam por fn_tdr_doc_salvar_dados(tdr, secao, dados, justificativa, base): o banco
--      normaliza os dados pelo esquema da seção (fn_tdr_doc_norm_dados: só as chaves do esquema, número é número, lista
--      fechada só aceita as opções, limites de tamanho). Mesma regra do texto: a elaboradora na elaboração grava direto
--      (revisão nova); os demais propõem e alguém decide (fn_tdr_doc_decidir, agora também para dados).
--   2. Proposta de dados guarda dados_antes/dados_depois (jsonb) e, em antes/depois, o texto "chave: valor" para a diferença.
--   3. O cache em tdrs também vale para campo de quadro com campo_cache (área de atuação do PF → area_atuacao_pt).
--   4. Trava: TDR no modelo oficial com pendência (fn_tdr_doc_conferir) não é submetido, não vai à UNESCO nem é aprovado
--      (trg_tdr_doc_pendencias, MODELO_PENDENTE).

alter table public.tdr_doc_propostas add column if not exists dados_antes jsonb;
alter table public.tdr_doc_propostas add column if not exists dados_depois jsonb;

-- texto "chave: valor" de um jsonb (para a diferença palavra a palavra e o histórico)
create or replace function public.fn_tdr_doc_dados_texto(p jsonb, p_pref text default '')
returns text language plpgsql immutable as $$
declare r text := ''; k text; v jsonb; i integer;
begin
  if p is null or jsonb_typeof(p) = 'null' then return ''; end if;
  if jsonb_typeof(p) = 'object' then
    for k, v in select key, value from jsonb_each(p) order by key loop
      r := r || public.fn_tdr_doc_dados_texto(v, case when p_pref = '' then k else p_pref || '.' || k end);
    end loop;
  elsif jsonb_typeof(p) = 'array' then
    for i in 0 .. jsonb_array_length(p) - 1 loop
      r := r || public.fn_tdr_doc_dados_texto(p -> i, p_pref || '[' || (i + 1) || ']');
    end loop;
  else
    r := p_pref || ': ' || (p #>> '{}') || E'\n';
  end if;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_dados_texto(jsonb, text) from public, anon;

-- dados de uma seção na revisão (sem a seção: o padrão do modelo)
create or replace function public.fn_tdr_doc_dados(p_conteudo jsonb, p_secao text)
returns jsonb language sql stable set search_path = public as $$
  select coalesce((select s->'dados' from jsonb_array_elements(coalesce(p_conteudo->'secoes', '[]'::jsonb)) s where s->>'codigo' = p_secao limit 1),
                  (select dados_padrao from public.tdr_doc_secoes_modelo where codigo = p_secao), '{}'::jsonb)
$$;
revoke execute on function public.fn_tdr_doc_dados(jsonb, text) from public, anon;

create or replace function public.fn_tdr_doc_com_dados(p_conteudo jsonb, p_secao text, p_dados jsonb)
returns jsonb language plpgsql stable set search_path = public as $$
declare v_novo jsonb := '[]'::jsonb; s jsonb; v_achou boolean := false;
begin
  for s in select * from jsonb_array_elements(coalesce(p_conteudo->'secoes', '[]'::jsonb)) loop
    if s->>'codigo' = p_secao then s := (s - 'texto') || jsonb_build_object('dados', p_dados); v_achou := true; end if;
    v_novo := v_novo || jsonb_build_array(s);
  end loop;
  if not v_achou then
    v_novo := v_novo || jsonb_build_array(jsonb_build_object('codigo', p_secao,
      'titulo', (select titulo from public.tdr_doc_secoes_modelo where codigo = p_secao), 'dados', p_dados));
  end if;
  return coalesce(p_conteudo, '{}'::jsonb) || jsonb_build_object('secoes', (select jsonb_agg(x order by coalesce(m.ordem, 9999))
                                         from jsonb_array_elements(v_novo) x
                                         left join public.tdr_doc_secoes_modelo m on m.codigo = x->>'codigo'));
end $$;
revoke execute on function public.fn_tdr_doc_com_dados(jsonb, text, jsonb) from public, anon;

-- um valor pelo tipo da coluna/campo do esquema
create or replace function public.fn_tdr_doc_norm_valor(c jsonb, v jsonb)
returns jsonb language plpgsql immutable as $$
declare t text := coalesce(c->>'tipo', 'texto'); rot text := coalesce(c->>'rotulo', c->>'chave'); s text; n numeric; r jsonb := '[]'::jsonb; x jsonb;
begin
  if v is null or jsonb_typeof(v) = 'null' then return null; end if;
  if t = 'auto' then return null; end if;
  if t = 'simnao' then
    if jsonb_typeof(v) = 'boolean' then return v; end if;
    s := lower(v #>> '{}');
    return case when s in ('true','sim','s','1') then 'true'::jsonb when s in ('false','não','nao','n','0') then 'false'::jsonb else null end;
  end if;
  if t in ('numero','dinheiro','percentual_na') then
    s := btrim(replace(v #>> '{}', ',', '.'));
    if s = '' then return null; end if;
    begin n := s::numeric; exception when others then
      raise exception 'TDR_DOC: "%" precisa ser um número.', rot; end;
    if n < 0 then raise exception 'TDR_DOC: "%" não pode ser negativo.', rot; end if;
    if t = 'percentual_na' and n > 100 then raise exception 'TDR_DOC: "%" vai de 0 a 100.', rot; end if;
    return to_jsonb(case when n = trunc(n) then trunc(n) else round(n, 2) end);
  end if;
  if t = 'lista' and c ? 'opcoes' then
    s := nullif(btrim(v #>> '{}'), '');
    if s is null then return null; end if;
    if not (c->'opcoes') ? s then raise exception 'TDR_DOC: "%" não é uma opção de "%".', s, rot; end if;
    return to_jsonb(s);
  end if;
  if t = 'lista' then  -- lista de textos (ex.: atividades do produto)
    for x in select * from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v
                                                     else to_jsonb(regexp_split_to_array(v #>> '{}', E'\n')) end) loop
      s := nullif(btrim(x #>> '{}'), '');
      if s is not null then r := r || to_jsonb(left(s, 2000)); end if;
    end loop;
    return r;
  end if;
  if t = 'lista_percentual' then
    for x in select * from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v
                                                     else to_jsonb(regexp_split_to_array(v #>> '{}', '[;+ ]+')) end) loop
      s := nullif(btrim(replace(x #>> '{}', ',', '.')), '');
      if s is not null then
        begin n := s::numeric; exception when others then raise exception 'TDR_DOC: "%" precisa ter só números.', rot; end;
        if n <= 0 or n > 100 then raise exception 'TDR_DOC: cada parcela de "%" vai de 0 a 100.', rot; end if;
        r := r || to_jsonb(case when n = trunc(n) then trunc(n) else round(n, 2) end);
      end if;
    end loop;
    return r;
  end if;
  if t = 'faixas' then
    if jsonb_typeof(v) <> 'array' then return '[]'::jsonb; end if;
    for x in select * from jsonb_array_elements(v) loop
      if coalesce(btrim(x->>'rotulo'), '') = '' and x->'pontos' is null then continue; end if;
      r := r || jsonb_build_array(jsonb_build_object(
        'pct', public.fn_tdr_doc_norm_valor('{"tipo":"percentual_na","rotulo":"% da faixa"}', x->'pct'),
        'pontos', public.fn_tdr_doc_norm_valor('{"tipo":"numero","rotulo":"pontos da faixa"}', x->'pontos'),
        'rotulo', left(btrim(coalesce(x->>'rotulo', '')), 500)));
    end loop;
    return r;
  end if;
  s := nullif(btrim(v #>> '{}'), '');
  return case when s is null then null else to_jsonb(left(s, 4000)) end;
end $$;
revoke execute on function public.fn_tdr_doc_norm_valor(jsonb, jsonb) from public, anon;

-- linha de tabela: só as colunas do esquema (+ extras permitidas)
create or replace function public.fn_tdr_doc_norm_linha(p_cols jsonb, p_linha jsonb, p_extra jsonb default '[]'::jsonb)
returns jsonb language plpgsql immutable as $$
declare r jsonb := '{}'::jsonb; c jsonb; v jsonb;
begin
  for c in select * from jsonb_array_elements(coalesce(p_cols, '[]'::jsonb) || coalesce(p_extra, '[]'::jsonb)) loop
    v := public.fn_tdr_doc_norm_valor(c, p_linha -> (c->>'chave'));
    if v is not null then r := r || jsonb_build_object(c->>'chave', v); end if;
  end loop;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_norm_linha(jsonb, jsonb, jsonb) from public, anon;

-- dados de uma seção normalizados pelo esquema dela (o que a tela mandar a mais é descartado)
create or replace function public.fn_tdr_doc_norm_dados(p_secao text, p_dados jsonb)
returns jsonb language plpgsql stable set search_path = public as $$
declare m public.tdr_doc_secoes_modelo%rowtype; d jsonb := coalesce(p_dados, '{}'::jsonb); r jsonb := '{}'::jsonb;
        x jsonb; it jsonb; lin jsonb; itens jsonb; v jsonb; cols jsonb;
begin
  select * into m from public.tdr_doc_secoes_modelo where codigo = p_secao;
  if m.codigo is null then raise exception 'TDR_DOC: seção inexistente.'; end if;
  if jsonb_typeof(d) <> 'object' then raise exception 'TDR_DOC: dados inválidos.'; end if;
  cols := m.esquema->'colunas';
  case m.tipo
  when 'campos' then
    for x in select * from jsonb_array_elements(coalesce(m.esquema->'campos', '[]'::jsonb)) loop
      if x->>'tipo' = 'auto' then continue; end if;
      v := public.fn_tdr_doc_norm_valor(x, d -> (x->>'chave'));
      r := r || jsonb_build_object(x->>'chave', coalesce(v, 'null'::jsonb));
    end loop;
  when 'tabela_produtos', 'tabela_criterios', 'tabela_entregas', 'tabela_riscos' then
    lin := '[]'::jsonb;
    if jsonb_array_length(coalesce(d->'linhas', '[]'::jsonb)) > 60 then raise exception 'TDR_DOC: no máximo 60 linhas.'; end if;
    for x in select * from jsonb_array_elements(coalesce(d->'linhas', '[]'::jsonb)) loop
      v := public.fn_tdr_doc_norm_linha(cols, x,
             case when m.tipo = 'tabela_criterios'
                  then '[{"chave":"tipo","rotulo":"Tipo","tipo":"lista","opcoes":["obrigatorio","desejavel"]}]'::jsonb else '[]'::jsonb end);
      if v <> '{}'::jsonb then lin := lin || jsonb_build_array(v); end if;
    end loop;
    r := jsonb_build_object('linhas', lin);
    if d ? 'intro' or m.dados_padrao ? 'intro' then r := r || jsonb_build_object('intro', coalesce(left(btrim(d->>'intro'), 4000), '')); end if;
    if d ? 'observacoes' or m.dados_padrao ? 'observacoes' then
      r := r || jsonb_build_object('observacoes', coalesce(left(btrim(d->>'observacoes'), 4000), ''));
    end if;
  when 'tabela_lotes' then
    lin := '[]'::jsonb;
    if jsonb_array_length(coalesce(d->'lotes', '[]'::jsonb)) > 30 then raise exception 'TDR_DOC: no máximo 30 lotes.'; end if;
    for x in select * from jsonb_array_elements(coalesce(d->'lotes', '[]'::jsonb)) loop
      itens := '[]'::jsonb;
      for it in select * from jsonb_array_elements(coalesce(x->'itens', '[]'::jsonb)) loop
        v := public.fn_tdr_doc_norm_linha(cols, it);
        if v <> '{}'::jsonb then itens := itens || jsonb_build_array(v); end if;
      end loop;
      if coalesce(btrim(x->>'nome'), '') = '' and jsonb_array_length(itens) = 0 then continue; end if;
      if coalesce(btrim(x->>'nome'), '') = '' then raise exception 'TDR_DOC: todo lote precisa de nome.'; end if;
      lin := lin || jsonb_build_array(jsonb_build_object('nome', left(btrim(x->>'nome'), 300), 'itens', itens));
    end loop;
    r := jsonb_build_object('lotes', lin);
  when 'marcacoes' then
    for x in select * from jsonb_array_elements(coalesce(m.esquema->'itens', '[]'::jsonb)) loop
      v := public.fn_tdr_doc_norm_linha(coalesce(x->'parametros', '[]'::jsonb), d -> (x->>'chave'));
      r := r || jsonb_build_object(x->>'chave',
             v || jsonb_build_object('aplicavel', coalesce(public.fn_tdr_doc_norm_valor('{"tipo":"simnao"}', d -> (x->>'chave') -> 'aplicavel'), 'false'::jsonb)));
    end loop;
  else
    raise exception 'TDR_DOC: a seção "%" não é um quadro nem uma tabela.', m.titulo;
  end case;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_norm_dados(text, jsonb) from public, anon;

-- ── salvar quadro/tabela: elaboradora grava direto; os demais propõem ──
create or replace function public.fn_tdr_doc_salvar_dados(p_tdr uuid, p_secao text, p_dados jsonb, p_justificativa text, p_base integer default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype; m public.tdr_doc_secoes_modelo%rowtype;
        v_direta boolean; v_propor boolean; v_norm jsonb; v_antes jsonb; v_seq integer; v_id uuid; v_cod text; v_rev integer;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if not found or not public.fn_tdr_pode_ver(p_tdr) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  perform public.fn_tdr_doc_garantir(p_tdr, v_uid);
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;
  if p_base is not null and p_base <> v_cur.numero then
    raise exception 'DOCUMENTO_ALTERADO: o documento mudou (agora está na revisão %) depois que você abriu (revisão %). Feche e abra o TDR de novo.',
      v_cur.numero, p_base;
  end if;
  select * into m from public.tdr_doc_secoes_modelo where codigo = p_secao and ativo and modelo = coalesce(t.doc_modelo, 'provisorio');
  if m.codigo is null then raise exception 'TDR_DOC: a seção não existe no modelo deste TDR.'; end if;
  if m.tipo in ('texto','titulo','fixo','auto') then raise exception 'TDR_DOC: a seção "%" não é um quadro nem uma tabela.', m.titulo; end if;
  if length(btrim(coalesce(p_justificativa, ''))) < 10 then
    raise exception 'TDR_DOC: escreva o que mudou e por quê (pelo menos 10 caracteres).';
  end if;
  v_direta := public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null);
  v_propor := public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid, null);
  if not v_direta and not v_propor then raise exception 'TDR_DOC: você não pode alterar este TDR nesta fase.'; end if;

  v_norm := public.fn_tdr_doc_norm_dados(p_secao, p_dados);
  v_antes := public.fn_tdr_doc_dados(v_cur.conteudo, p_secao);
  if v_norm = v_antes then return jsonb_build_object('ok', true, 'nada', true, 'revisao', v_cur.numero); end if;

  perform set_config('dima.tdr_doc', 'rpc', true);
  select count(*) + 1 into v_seq from public.tdr_doc_propostas where tdr_id = p_tdr;
  v_cod := 'P-' || lpad(v_seq::text, 3, '0');
  insert into public.tdr_doc_propostas (tdr_id, codigo, revisao_base, secao, antes, depois, justificativa, origem, autor_id,
                                        dados_antes, dados_depois)
  values (p_tdr, v_cod, v_cur.numero, p_secao, public.fn_tdr_doc_dados_texto(v_antes), public.fn_tdr_doc_dados_texto(v_norm),
          btrim(p_justificativa), case when v_direta then 'edicao_direta' else 'plataforma' end, v_uid, v_antes, v_norm)
  returning id into v_id;

  if v_direta then
    v_rev := public.fn_tdr_doc_nova_revisao(p_tdr, public.fn_tdr_doc_com_dados(v_cur.conteudo, p_secao, v_norm), 'edicao_direta',
                                            array[v_id], v_uid, 'Edição direta (' || v_cod || ' · ' || coalesce(m.numero || ' ', '') || m.titulo || ')');
    update public.tdr_doc_propostas set status = 'aceita', decidido_por = v_uid, decidido_em = now(),
           motivo_decisao = 'Edição direta da elaboradora.', revisao_gerada = v_rev where id = v_id;
    perform public.fn_tdr_doc_evento(p_tdr, 'direta', v_uid, v_id, v_rev, null, null,
                                     jsonb_build_object('propostas', jsonb_build_array(v_cod), 'justificativa', btrim(p_justificativa)));
  else
    perform public.fn_tdr_doc_evento(p_tdr, 'proposta', v_uid, v_id, v_cur.numero, null, null,
                                     jsonb_build_object('codigo', v_cod, 'secao', p_secao, 'origem', 'plataforma'));
    perform public.fn_tdr_doc_avisar(p_tdr, 'tdr_proposta', 'TDR ' || t.numero || ': proposta de alteração em ' || m.titulo,
                                     btrim(p_justificativa), public.fn_tdr_doc_decisores(p_tdr), v_uid);
  end if;
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'direta', v_direta, 'revisao', coalesce(v_rev, v_cur.numero), 'propostas', jsonb_build_array(v_cod));
end $$;
revoke execute on function public.fn_tdr_doc_salvar_dados(uuid, text, jsonb, text, integer) from public, anon;
grant execute on function public.fn_tdr_doc_salvar_dados(uuid, text, jsonb, text, integer) to authenticated;

-- ── decidir: texto ou dados ──
create or replace function public.fn_tdr_doc_decidir(p_proposta uuid, p_decisao text, p_motivo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); p public.tdr_doc_propostas%rowtype; t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype;
        v_rev integer; v_mot text := nullif(btrim(coalesce(p_motivo, '')), ''); v_mudou boolean;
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
  v_mudou := case when p.dados_depois is not null
                  then public.fn_tdr_doc_dados(v_cur.conteudo, p.secao) is distinct from p.dados_antes
                  else coalesce(public.fn_tdr_doc_texto(v_cur.conteudo, p.secao), '') is distinct from p.antes end;
  if v_mudou then
    update public.tdr_doc_propostas set status = 'superada', decidido_por = v_uid, decidido_em = now(),
           motivo_decisao = 'A seção mudou depois da proposta (feita sobre a revisão ' || p.revisao_base
                            || '; a vigente é a ' || v_cur.numero || '). Refaça a proposta sobre o texto atual.'
     where id = p.id;
    perform public.fn_tdr_doc_evento(p.tdr_id, 'superada', v_uid, p.id, v_cur.numero, null, null, jsonb_build_object('codigo', p.codigo));
    perform public.fn_tdr_doc_avisar(p.tdr_id, 'tdr_proposta_decidida', 'TDR ' || t.numero || ': ' || p.codigo || ' ficou desatualizada',
                                     'A seção mudou antes da decisão. Refaça a proposta sobre a versão atual.', array[p.autor_id], v_uid);
    perform set_config('dima.tdr_doc', '', true);
    return jsonb_build_object('ok', true, 'status', 'superada');
  end if;

  v_rev := public.fn_tdr_doc_nova_revisao(p.tdr_id,
             case when p.dados_depois is not null then public.fn_tdr_doc_com_dados(v_cur.conteudo, p.secao, p.dados_depois)
                  else public.fn_tdr_doc_com_texto(v_cur.conteudo, p.secao, p.depois) end,
             case when p.origem = 'unesco' then 'unesco' else 'proposta' end, array[p.id], v_uid, p.codigo || ' aceita');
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

-- ── cache: seções de texto e campos de quadro com campo_cache ──
create or replace function public.fn_tdr_doc_nova_revisao(p_tdr uuid, p_conteudo jsonb, p_origem text, p_props uuid[],
                                                          p_uid uuid, p_resumo text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer; m record; f jsonb; v_txt text; v_fase text; v_mod text; v_chave text := coalesce(current_setting('dima.tdr_doc', true), '');
begin
  select coalesce(max(numero), 0) + 1 into v_n from public.tdr_doc_revisoes where tdr_id = p_tdr;
  select status::text, coalesce(doc_modelo, 'provisorio') into v_fase, v_mod from public.tdrs where id = p_tdr;
  insert into public.tdr_doc_revisoes (tdr_id, numero, conteudo, sha256, origem, proposta_ids, fase, resumo, criado_por)
  values (p_tdr, v_n, p_conteudo, public.fn_tdr_doc_sha(p_conteudo), p_origem, coalesce(p_props, '{}'), v_fase, p_resumo, p_uid);
  perform set_config('dima.tdr_doc', 'rpc', true);
  for m in select codigo, coalesce(campo_cache, campo_legado) as campo from public.tdr_doc_secoes_modelo
            where modelo = v_mod and coalesce(campo_cache, campo_legado) is not null and tipo = 'texto' loop
    v_txt := public.fn_tdr_doc_texto(p_conteudo, m.codigo);
    if v_txt is not null then
      execute format('update public.tdrs set %I = $1, atualizado_em = now() where id = $2 and %I is distinct from $1',
                     m.campo, m.campo) using nullif(v_txt, ''), p_tdr;
    end if;
  end loop;
  for m in select codigo, esquema from public.tdr_doc_secoes_modelo where modelo = v_mod and tipo = 'campos' loop
    for f in select * from jsonb_array_elements(coalesce(m.esquema->'campos', '[]'::jsonb)) where value ? 'campo_cache' loop
      if exists (select 1 from jsonb_array_elements(coalesce(p_conteudo->'secoes', '[]'::jsonb)) s where s->>'codigo' = m.codigo) then
        v_txt := public.fn_tdr_doc_dados(p_conteudo, m.codigo) ->> (f->>'chave');
        execute format('update public.tdrs set %I = $1, atualizado_em = now() where id = $2 and %I is distinct from $1',
                       f->>'campo_cache', f->>'campo_cache') using nullif(btrim(coalesce(v_txt, '')), ''), p_tdr;
      end if;
    end loop;
  end loop;
  perform set_config('dima.tdr_doc', v_chave, true);
  perform public.fn_tdr_doc_evento(p_tdr, 'revisao', p_uid, null, v_n, null, null,
                                   jsonb_build_object('origem', p_origem, 'sha256', public.fn_tdr_doc_sha(p_conteudo), 'resumo', p_resumo));
  return v_n;
end $$;
revoke execute on function public.fn_tdr_doc_nova_revisao(uuid, jsonb, text, uuid[], uuid, text) from public, anon, authenticated;

-- ── trava: pendência do modelo impede submeter, enviar à UNESCO e aprovar ──
create or replace function public.fn_trg_tdr_doc_pendencias()
returns trigger language plpgsql security definer set search_path = public as $$
declare c jsonb; v_n integer;
begin
  if new.status::text in ('submetido','em_revisao_unesco','aprovado') and new.status is distinct from old.status
     and coalesce(new.doc_modelo, 'provisorio') <> 'provisorio' then
    c := public.fn_tdr_doc_conferir(new.id);
    v_n := coalesce(jsonb_array_length(c), 0);
    if v_n > 0 then
      raise exception 'MODELO_PENDENTE: o TDR tem % pendência(s) no modelo oficial — %. Resolva na aba Documento.',
        v_n, (select string_agg(coalesce(x->>'numero' || ' ', '') || coalesce(x->>'titulo', '') || ': ' || (x->>'msg'), '; ')
                from (select x from jsonb_array_elements(c) x limit 3) q)
        || case when v_n > 3 then ' (e mais ' || (v_n - 3) || ')' else '' end
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_tdr_doc_pendencias() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_pendencias before update of status on public.tdrs
  for each row execute function public.fn_trg_tdr_doc_pendencias();

-- leitura para a tela: proposta de dados traz antes/depois em jsonb
create or replace function public.fn_tdr_doc_historico(p_tdr uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r jsonb; v_mod text; t public.tdrs%rowtype;
begin
  if not public.fn_tdr_pode_ver(p_tdr) then return null; end if;
  select * into t from public.tdrs where id = p_tdr;
  v_mod := coalesce(t.doc_modelo, 'provisorio');
  select jsonb_build_object(
    'tem_documento', exists (select 1 from public.tdr_doc_revisoes where tdr_id = p_tdr),
    'modelo_info', (select jsonb_build_object('codigo', codigo, 'nome', nome, 'versao', versao, 'tipo_tdr', tipo_tdr, 'oficial', codigo <> 'provisorio')
                      from public.tdr_doc_modelos where codigo = v_mod),
    'modelos_destino', case when v_mod = 'provisorio' then coalesce((
                         select jsonb_agg(jsonb_build_object('codigo', codigo, 'nome', nome, 'versao', versao, 'modalidade', modalidade,
                                                             'descricao', descricao) order by codigo)
                           from public.tdr_doc_modelos
                          where situacao = 'publicado' and codigo <> 'provisorio' and tipo_tdr in (t.tipo::text, 'ambos')), '[]') else '[]' end,
    'modelo', coalesce((select jsonb_agg(jsonb_build_object('codigo', codigo, 'titulo', titulo, 'orientacao', orientacao, 'numero', numero,
                                                            'nivel', nivel, 'parte', parte, 'tipo', tipo, 'obrigatoria', obrigatoria,
                                                            'esquema', esquema, 'campo', coalesce(campo_cache, campo_legado),
                                                            'texto_padrao', case when tipo = 'fixo' then texto_padrao end,
                                                            'tipo_tdr', tipo_tdr) order by ordem)
                          from public.tdr_doc_secoes_modelo where ativo and modelo = v_mod), '[]'),
    'conferencia', public.fn_tdr_doc_conferir(p_tdr),
    'tdr', jsonb_build_object('numero', t.numero, 'tipo', t.tipo, 'valor_brl', t.valor_brl),
    'revisoes', coalesce((select jsonb_agg(jsonb_build_object('numero', v.numero, 'conteudo', v.conteudo, 'sha256', v.sha256,
                                    'origem', v.origem, 'resumo', v.resumo, 'fase', v.fase, 'criado_em', v.criado_em,
                                    'autor', u.nome_completo) order by v.numero desc)
                            from public.tdr_doc_revisoes v left join public.usuarios u on u.id = v.criado_por
                           where v.tdr_id = p_tdr), '[]'),
    'propostas', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'codigo', p.codigo, 'secao', p.secao,
                                    'antes', p.antes, 'depois', p.depois, 'dados_antes', p.dados_antes, 'dados_depois', p.dados_depois, 'justificativa', p.justificativa, 'origem', p.origem,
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
    'pode', jsonb_build_object('direta',   public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null),
                               'propor',   public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid, null),
                               'comentar', public.fn_tdr_doc_pode_u(p_tdr, 'comentar', v_uid, null),
                               'decidir',  public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, null),
                               'arquivo',  public.fn_tdr_doc_pode_u(p_tdr, 'arquivo', v_uid, null),
                               'migrar',   v_mod = 'provisorio' and public.fn_tdr_doc_grupo(t.status::text) in ('elab','aval')
                                           and (public.fn_tdr_pode_editar(p_tdr)
                                                or exists (select 1 from public.usuarios x where x.id = v_uid and x.ativo
                                                             and x.perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(x.id, 'tdrs'))))
  ) into r;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_historico(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_historico(uuid) to authenticated;
