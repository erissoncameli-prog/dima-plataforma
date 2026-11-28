-- TDR · Fase 3 (docs/tdr/plano-construcao.md §4, 29/11/2026): ida e volta do Word
--
--   · Baixar: o navegador gera o .docx da revisão vigente (js/tdr-docx.js), cada seção editável dentro de um controle de
--     conteúdo do Word com a etiqueta "dima:<código>", e propriedades dima_tdr_id / dima_revisao / dima_sha256 / dima_modelo.
--     O download é registrado por fn_tdr_doc_arquivo(tipo 'download'); o arquivo baixado não é guardado.
--   · Subir: o navegador lê o .docx, separa por etiqueta, compara com a revisão de origem e mostra a prévia; ao confirmar envia
--     o arquivo para tdrs-arquivos/tdr-<id>/doc/<uuid>.docx e chama fn_tdr_doc_importar, que numa transação registra o
--     arquivo (conferido no armazenamento, SHA-256 do navegador), grava as alterações e os comentários do Word.
--     Elaboradora na elaboração ⇒ revisão nova direta (origem 'importacao'); os demais ⇒ propostas (origem 'arquivo').
--     Retorno da UNESCO (fase em revisão UNESCO, coordenação) ⇒ propostas origem 'unesco'; quem trouxe o arquivo pode
--     decidir, porque o texto é da UNESCO (fn_tdr_doc_decidir e fn_tdr_doc_historico ajustados).
--   · Autores das marcas de revisão do Word vão em autor_externo; comentário do Word vira comentário da seção.

create or replace function public.fn_tdr_doc_importar(p_tdr uuid, p_tipo text, p_caminho text, p_nome text, p_sha256 text,
                                                      p_tamanho bigint, p_base integer, p_textos jsonb, p_dados jsonb,
                                                      p_comentarios jsonb, p_autores text, p_justificativa text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tdrs%rowtype; v_cur public.tdr_doc_revisoes%rowtype; o record; v_arq uuid;
        v_direta boolean := false; v_origem text; v_ids uuid[] := '{}'; v_id uuid; k text; v jsonb; m public.tdr_doc_secoes_modelo%rowtype;
        v_norm jsonb; v_antes jsonb; v_seq integer; v_cont jsonb; v_rev integer; p record; v_cods text[]; c jsonb; v_ncom integer := 0;
        v_just text := btrim(coalesce(p_justificativa, '')); v_aut text := nullif(left(btrim(coalesce(p_autores, '')), 300), '');
        v_secao text;
begin
  if v_uid is null then raise exception 'TDR_DOC: sessão inválida.'; end if;
  if p_tipo not in ('upload','unesco') then raise exception 'TDR_DOC: tipo de envio inválido.'; end if;
  select * into t from public.tdrs where id = p_tdr for update;
  if not found or not public.fn_tdr_pode_ver(p_tdr) then raise exception 'TDR_DOC: sem acesso a este TDR.'; end if;
  if p_tipo = 'unesco' then
    if not public.fn_tdr_doc_pode_u(p_tdr, 'unesco', v_uid, null) then
      raise exception 'TDR_DOC: o retorno da UNESCO é registrado pela coordenação, com o TDR em revisão na UNESCO.';
    end if;
    v_origem := 'unesco';
  else
    v_direta := public.fn_tdr_doc_pode_u(p_tdr, 'direta', v_uid, null);
    if not v_direta and not public.fn_tdr_doc_pode_u(p_tdr, 'propor', v_uid, null) then
      raise exception 'TDR_DOC: você não pode alterar o texto deste TDR nesta fase.';
    end if;
    v_origem := 'arquivo';
  end if;
  if length(v_just) < 10 then raise exception 'TDR_DOC: escreva de onde vem o arquivo e o que mudou (pelo menos 10 caracteres).'; end if;
  if coalesce(p_caminho, '') not like 'tdr-' || p_tdr || '/doc/%' then raise exception 'TDR_DOC: caminho do arquivo inválido.'; end if;
  if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'TDR_DOC: SHA-256 do arquivo ausente ou inválido.'; end if;
  select (metadata->>'eTag') as etag, (metadata->>'size')::bigint as tam into o
    from storage.objects where bucket_id = 'tdrs-arquivos' and name = p_caminho;
  if not found then raise exception 'TDR_DOC: o arquivo não está no armazenamento do TDR.'; end if;

  perform public.fn_tdr_doc_garantir(p_tdr, v_uid);
  perform pg_advisory_xact_lock(hashtext('tdr_doc:' || p_tdr));
  select * into v_cur from public.tdr_doc_revisoes where tdr_id = p_tdr order by numero desc limit 1;

  perform set_config('dima.tdr_doc', 'rpc', true);
  insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, sha256, etag, tamanho, observacao, criado_por)
  values (p_tdr, p_tipo, coalesce(p_base, v_cur.numero), p_caminho, left(p_nome, 300), p_sha256, o.etag, coalesce(o.tam, p_tamanho),
          left('Word enviado (feito sobre a revisão ' || coalesce(p_base::text, '?') || '). ' || v_just, 500), v_uid)
  returning id into v_arq;

  -- texto: mesma regra das propostas de texto (só seção de texto do modelo; igual ao vigente = ignorado)
  if p_textos is not null and jsonb_typeof(p_textos) = 'object' and p_textos <> '{}'::jsonb then
    v_ids := public.fn_tdr_doc_registrar(p_tdr, v_uid, p_textos, v_just, case when v_direta then 'edicao_direta' else v_origem end, v_arq, v_aut);
  end if;
  -- quadros e tabelas: normalizados pelo esquema; igual ao vigente = ignorado
  if p_dados is not null and jsonb_typeof(p_dados) = 'object' then
    for k, v in select key, value from jsonb_each(p_dados) loop
      select * into m from public.tdr_doc_secoes_modelo where codigo = k and ativo and modelo = coalesce(t.doc_modelo, 'provisorio');
      if m.codigo is null or m.tipo in ('texto','titulo','fixo','auto') then continue; end if;
      v_norm := public.fn_tdr_doc_norm_dados(k, v);
      v_antes := public.fn_tdr_doc_dados(v_cur.conteudo, k);
      if v_norm = v_antes then continue; end if;
      select count(*) + 1 into v_seq from public.tdr_doc_propostas where tdr_id = p_tdr;
      insert into public.tdr_doc_propostas (tdr_id, codigo, revisao_base, secao, antes, depois, justificativa, origem, autor_id,
                                            autor_externo, arquivo_id, dados_antes, dados_depois)
      values (p_tdr, 'P-' || lpad(v_seq::text, 3, '0'), v_cur.numero, k, public.fn_tdr_doc_dados_texto(v_antes), public.fn_tdr_doc_dados_texto(v_norm),
              v_just, case when v_direta then 'edicao_direta' else v_origem end, v_uid, v_aut, v_arq, v_antes, v_norm)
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
      v_rev := public.fn_tdr_doc_nova_revisao(p_tdr, v_cont, 'importacao', v_ids, v_uid,
                                              'Word enviado pela elaboradora (' || array_to_string(v_cods, ', ') || ')');
      update public.tdr_doc_propostas set status = 'aceita', decidido_por = v_uid, decidido_em = now(),
             motivo_decisao = 'Edição direta da elaboradora (arquivo Word).', revisao_gerada = v_rev
       where id = any(v_ids);
      perform public.fn_tdr_doc_evento(p_tdr, 'direta', v_uid, v_ids[1], v_rev, null, v_arq,
                                       jsonb_build_object('propostas', v_cods, 'justificativa', v_just, 'arquivo', true));
    else
      for p in select * from public.tdr_doc_propostas where id = any(v_ids) loop
        perform public.fn_tdr_doc_evento(p_tdr, 'proposta', v_uid, p.id, p.revisao_base, null, v_arq,
                                         jsonb_build_object('codigo', p.codigo, 'secao', p.secao, 'origem', p.origem));
      end loop;
      perform public.fn_tdr_doc_avisar(p_tdr, 'tdr_proposta', 'TDR ' || t.numero || ': ' || array_length(v_ids, 1)
                                       || ' alteração(ões) vinda(s) de arquivo Word' || case when v_origem = 'unesco' then ' (retorno da UNESCO)' else '' end,
                                       v_just, public.fn_tdr_doc_decisores(p_tdr), v_uid);
    end if;
  end if;

  -- comentários do Word: viram comentários da seção (ou do documento todo), com o autor do Word no texto
  if p_comentarios is not null and jsonb_typeof(p_comentarios) = 'array' then
    if jsonb_array_length(p_comentarios) > 200 then raise exception 'TDR_DOC: no máximo 200 comentários por arquivo.'; end if;
    for c in select * from jsonb_array_elements(p_comentarios) loop
      if coalesce(btrim(c->>'texto'), '') = '' then continue; end if;
      v_secao := nullif(c->>'secao', '');
      if v_secao is not null and not exists (select 1 from public.tdr_doc_secoes_modelo where codigo = v_secao and modelo = coalesce(t.doc_modelo, 'provisorio')) then
        v_secao := null;
      end if;
      insert into public.tdr_doc_comentarios (tdr_id, secao, revisao, trecho, texto, autor_id)
      values (p_tdr, v_secao, v_cur.numero, nullif(left(btrim(coalesce(c->>'trecho', '')), 500), ''),
              left('[Comentário no Word' || coalesce(' — ' || nullif(btrim(c->>'autor'), ''), '') || '] ' || btrim(c->>'texto'), 4000), v_uid)
      returning id into v_id;
      perform public.fn_tdr_doc_evento(p_tdr, 'comentario', v_uid, null, v_cur.numero, v_id, v_arq,
                                       jsonb_build_object('secao', v_secao, 'arquivo', true));
      v_ncom := v_ncom + 1;
    end loop;
  end if;

  perform public.fn_tdr_doc_evento(p_tdr, 'arquivo', v_uid, null, coalesce(v_rev, v_cur.numero), null, v_arq,
                                   jsonb_build_object('tipo', p_tipo, 'base', p_base, 'propostas', coalesce(to_jsonb(v_cods), '[]'::jsonb),
                                                      'comentarios', v_ncom, 'autores', v_aut));
  perform set_config('dima.tdr_doc', '', true);
  return jsonb_build_object('ok', true, 'direta', v_direta, 'revisao', coalesce(v_rev, v_cur.numero), 'arquivo_id', v_arq,
                            'propostas', coalesce(to_jsonb(v_cods), '[]'::jsonb), 'comentarios', v_ncom);
end $$;
revoke execute on function public.fn_tdr_doc_importar(uuid, text, text, text, text, bigint, integer, jsonb, jsonb, jsonb, text, text) from public, anon;
grant execute on function public.fn_tdr_doc_importar(uuid, text, text, text, text, bigint, integer, jsonb, jsonb, jsonb, text, text) to authenticated;

-- decidir: retorno da UNESCO pode ser decidido por quem trouxe o arquivo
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
  -- retorno da UNESCO: quem trouxe o arquivo só carregou o texto da UNESCO e pode decidir (fica registrado quem enviou)
  if p.autor_id = v_uid and p.origem <> 'unesco' then raise exception 'TDR_DOC: quem propôs não decide a própria proposta.'; end if;
  if not public.fn_tdr_doc_pode_u(p.tdr_id, 'decidir', v_uid, case when p.origem = 'unesco' then null else p.autor_id end) then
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

-- leitura: pode_decidir com a mesma regra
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
                                    'pode_decidir', p.status = 'pendente' and public.fn_tdr_doc_pode_u(p_tdr, 'decidir', v_uid, case when p.origem = 'unesco' then null else p.autor_id end),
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
                               'unesco',   public.fn_tdr_doc_pode_u(p_tdr, 'unesco', v_uid, null),
                               'migrar',   v_mod = 'provisorio' and public.fn_tdr_doc_grupo(t.status::text) in ('elab','aval')
                                           and (public.fn_tdr_pode_editar(p_tdr)
                                                or exists (select 1 from public.usuarios x where x.id = v_uid and x.ativo
                                                             and x.perfil in ('super_admin','coordenacao') and public.fn_usuario_modulo(x.id, 'tdrs'))))
  ) into r;
  return r;
end $$;
revoke execute on function public.fn_tdr_doc_historico(uuid) from public, anon;
grant execute on function public.fn_tdr_doc_historico(uuid) to authenticated;
