-- 20261128_mapa_etapa1_b_sql_editor.sql — COLAR NO SQL EDITOR do Supabase (projeto wfymnmlinonvdqfucjya)
--
-- Parte B da etapa 1 do mapa (a parte A é 20261128_mapa_etapa1_a.sql, já aplicada).
-- Vai pelo SQL Editor porque tem DELETE no corpo das funções (o apply_migration fica
-- esperando uma confirmação que não chega à sessão).
--
-- J2/J3  Salvar polígono ou trilha numa transação só. Antes a tela apagava o grupo e
--        depois recriava: se a 2ª etapa falhasse, o desenho sumia. Também perdia o
--        vínculo com produto/entrega (produto_id/entrega_id) e deixava vídeo e fotos
--        órfãos ao excluir. Excluir ponto/polígono/trilha passa pela confirmação de
--        senha do servidor e o registro é gravado pelo banco.
-- J4     trilha_metadata e geometria_fotos aceitavam gravação de qualquer pessoa
--        logada; agora só pelas funções (e editor do mapa, para manutenção).
--        mapa_pontos_log deixa de aceitar linha gravada pela tela.
-- G5     O gatilho das camadas passa a remover os dados pessoais de feição que saiu do arquivo.
--
-- Enquanto esta parte não for colada, a tela usa o caminho antigo para polígono/trilha
-- e exclusões (cai nele quando a função não existe).

-- ── Excluir ponto ──────────────────────────────────────────────────────
create or replace function public.fn_mapa_ponto_excluir(p_conf uuid, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_ant public.produto_pontos_mapa;
begin
  if auth.uid() is null then raise exception 'Sem sessão válida.' using errcode = '42501'; end if;
  select * into v_ant from public.produto_pontos_mapa where id = p_id and geometry_type = 'ponto' for update;
  if not found then raise exception 'MAPA_PONTO_NAO_ENCONTRADO'; end if;
  if not coalesce(public.fn_mapa_pode_editar(v_ant.entrega_id), false) then
    raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
  end if;
  perform public.fn_mapa_usar_confirmacao(p_conf, 'excluir');
  delete from public.produto_pontos_mapa where id = p_id;
  perform public.fn_mapa_log('excluir', to_jsonb(v_ant), null);
end $$;
revoke all on function public.fn_mapa_ponto_excluir(uuid, uuid) from public, anon;
grant execute on function public.fn_mapa_ponto_excluir(uuid, uuid) to authenticated;

-- ── Salvar polígono ou trilha (tudo ou nada) ───────────────────────────
-- p_dados: nome_local, apa, tipo_atividade, responsavel, data_implantacao, observacao
-- p_vertices: [{lat, lng, ponto_especial?, observacao?, foto_url?, video_url?}] (na ordem)
-- p_video: vídeo da trilha (só trilha) · p_fotos: [url, …] na ordem (URLs já enviadas ao bucket)
create or replace function public.fn_mapa_geometria_salvar(p_conf uuid, p_grupo text, p_tipo text,
  p_dados jsonb, p_vertices jsonb, p_video text, p_fotos jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_nome  text := btrim(coalesce(p_dados->>'nome_local', ''));
  v_apa   text := btrim(coalesce(p_dados->>'apa', ''));
  v_obs   text := nullif(btrim(p_dados->>'observacao'), '');
  v_n     int  := coalesce(jsonb_array_length(case when jsonb_typeof(p_vertices) = 'array' then p_vertices end), 0);
  v_p0    public.produto_pontos_mapa;
  v_antes jsonb;
  v_vert  jsonb;
  v_i     int := 0;
  v_lat   double precision;
  v_lng   double precision;
  v_url   text;
begin
  if auth.uid() is null then raise exception 'Sem sessão válida.' using errcode = '42501'; end if;
  if p_tipo not in ('poligono','trilha') then raise exception 'MAPA_TIPO_INVALIDO'; end if;
  if v_nome = '' or v_apa = '' then raise exception 'MAPA_DADOS_INCOMPLETOS'; end if;
  if v_n < (case when p_tipo = 'poligono' then 3 else 2 end) then raise exception 'MAPA_VERTICES_INSUFICIENTES'; end if;

  -- o grupo de hoje (trava as linhas) e a permissão sobre CADA vértice
  perform 1 from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo for update;
  if not found then raise exception 'MAPA_GEOMETRIA_NAO_ENCONTRADA'; end if;
  if exists (select 1 from public.produto_pontos_mapa
              where geometry_group = p_grupo and geometry_type = p_tipo
                and not coalesce(public.fn_mapa_pode_editar(entrega_id), false)) then
    raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
  end if;
  if v_nome <> p_grupo and exists (select 1 from public.produto_pontos_mapa
                                     where geometry_group = v_nome and geometry_type = p_tipo) then
    raise exception 'MAPA_NOME_EM_USO' using hint = 'Já existe outro desenho com este nome.';
  end if;
  perform public.fn_mapa_usar_confirmacao(p_conf, 'editar');

  select * into v_p0 from public.produto_pontos_mapa
   where geometry_group = p_grupo and geometry_type = p_tipo order by geometry_order nulls last, criado_em limit 1;
  select jsonb_build_object('geometry_type', p_tipo, 'geometry_group', p_grupo, 'nome_local', v_p0.nome_local,
           'apa', v_p0.apa, 'tipo_atividade', v_p0.tipo_atividade, 'responsavel', v_p0.responsavel,
           'data_implantacao', v_p0.data_implantacao, 'observacao', v_p0.observacao,
           'vertices', jsonb_agg(jsonb_build_object('lat', lat, 'lng', lng) order by geometry_order))
    into v_antes from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo;

  delete from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo;

  for v_vert in select value from jsonb_array_elements(p_vertices) loop
    begin
      v_lat := (v_vert->>'lat')::double precision; v_lng := (v_vert->>'lng')::double precision;
    exception when others then raise exception 'MAPA_COORDENADA_INVALIDA';
    end;
    if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      raise exception 'MAPA_COORDENADA_INVALIDA';
    end if;
    insert into public.produto_pontos_mapa (nome_local, apa, tipo_atividade, responsavel, data_implantacao,
      observacao, lat, lng, geometry_type, geometry_group, geometry_order, status, criado_por,
      produto_id, entrega_id, ponto_especial, foto_url, video_url)
    values (v_nome, v_apa, nullif(btrim(p_dados->>'tipo_atividade'), ''), nullif(btrim(p_dados->>'responsavel'), ''),
      nullif(p_dados->>'data_implantacao', '')::date,
      case when p_tipo = 'trilha' and nullif(v_vert->>'ponto_especial', '') is not null
           then coalesce(nullif(btrim(v_vert->>'observacao'), ''), v_obs) else v_obs end,
      v_lat, v_lng, p_tipo, v_nome, v_i, 'ativo', coalesce(v_p0.criado_por, auth.uid()),
      v_p0.produto_id, v_p0.entrega_id,
      case when p_tipo = 'trilha' then nullif(v_vert->>'ponto_especial', '') end,
      nullif(v_vert->>'foto_url', ''), nullif(v_vert->>'video_url', ''));
    v_i := v_i + 1;
  end loop;

  -- vídeo da trilha (renomeou ⇒ sai o registro do nome antigo)
  if p_tipo = 'trilha' then
    insert into public.trilha_metadata (geometry_group, video_url, updated_at)
    values (v_nome, nullif(btrim(p_video), ''), now())
    on conflict (geometry_group) do update set video_url = excluded.video_url, updated_at = now();
    if v_nome <> p_grupo then delete from public.trilha_metadata where geometry_group = p_grupo; end if;
  end if;

  -- fotos do desenho: a lista enviada substitui a anterior
  delete from public.geometria_fotos where geometry_type = p_tipo and geometry_group in (p_grupo, v_nome);
  v_i := 0;
  if jsonb_typeof(p_fotos) = 'array' then
    for v_url in select value #>> '{}' from jsonb_array_elements(p_fotos) loop
      if v_url ~ '^https://' then
        insert into public.geometria_fotos (geometry_group, geometry_type, foto_url, ordem) values (v_nome, p_tipo, v_url, v_i);
        v_i := v_i + 1;
      end if;
    end loop;
  end if;

  perform public.fn_mapa_log('editar', v_antes, jsonb_build_object('geometry_type', p_tipo, 'geometry_group', v_nome,
    'nome_local', v_nome, 'apa', v_apa, 'tipo_atividade', nullif(btrim(p_dados->>'tipo_atividade'), ''),
    'responsavel', nullif(btrim(p_dados->>'responsavel'), ''), 'data_implantacao', nullif(p_dados->>'data_implantacao', ''),
    'observacao', v_obs, 'vertices', (select jsonb_agg(jsonb_build_object('lat', x.v->'lat', 'lng', x.v->'lng')) from jsonb_array_elements(p_vertices) as x(v))));
end $$;
revoke all on function public.fn_mapa_geometria_salvar(uuid, text, text, jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function public.fn_mapa_geometria_salvar(uuid, text, text, jsonb, jsonb, text, jsonb) to authenticated;

-- ── Excluir polígono ou trilha (com vídeo e fotos) ─────────────────────
create or replace function public.fn_mapa_geometria_excluir(p_conf uuid, p_grupo text, p_tipo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_antes jsonb;
begin
  if auth.uid() is null then raise exception 'Sem sessão válida.' using errcode = '42501'; end if;
  perform 1 from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo for update;
  if not found then raise exception 'MAPA_GEOMETRIA_NAO_ENCONTRADA'; end if;
  if exists (select 1 from public.produto_pontos_mapa
              where geometry_group = p_grupo and geometry_type = p_tipo
                and not coalesce(public.fn_mapa_pode_editar(entrega_id), false)) then
    raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
  end if;
  perform public.fn_mapa_usar_confirmacao(p_conf, 'excluir');
  select jsonb_build_object('geometry_type', p_tipo, 'geometry_group', p_grupo,
           'nome_local', min(nome_local), 'apa', min(apa), 'tipo_atividade', min(tipo_atividade),
           'vertices', jsonb_agg(jsonb_build_object('lat', lat, 'lng', lng) order by geometry_order))
    into v_antes from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo;
  delete from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = p_tipo;
  delete from public.geometria_fotos where geometry_group = p_grupo and geometry_type = p_tipo;
  if p_tipo = 'trilha'
     and not exists (select 1 from public.produto_pontos_mapa where geometry_group = p_grupo and geometry_type = 'trilha') then
    delete from public.trilha_metadata where geometry_group = p_grupo;
  end if;
  perform public.fn_mapa_log('excluir', v_antes, null);
end $$;
revoke all on function public.fn_mapa_geometria_excluir(uuid, text, text) from public, anon;
grant execute on function public.fn_mapa_geometria_excluir(uuid, text, text) to authenticated;

-- ── J4. Gravação direta fechada ────────────────────────────────────────
alter policy trilha_metadata_insert on public.trilha_metadata to authenticated with check (public.fn_mapa_pode_editar(null));
alter policy trilha_metadata_update on public.trilha_metadata to authenticated using (public.fn_mapa_pode_editar(null));
alter policy trilha_metadata_delete on public.trilha_metadata to authenticated using (public.fn_mapa_pode_editar(null));
alter policy geometria_fotos_insert on public.geometria_fotos to authenticated with check (public.fn_mapa_pode_editar(null));
alter policy geometria_fotos_delete on public.geometria_fotos to authenticated using (public.fn_mapa_pode_editar(null));
-- o registro do mapa só nasce pelas funções (fn_mapa_log)
alter policy auth_insert_mapa_log on public.mapa_pontos_log to authenticated with check (false);
alter policy super_admin_select_mapa_log on public.mapa_pontos_log to authenticated
  using (public.fn_perfil_atual() = 'super_admin');

-- ── G5. Feição que saiu do arquivo leva junto o dado pessoal ───────────
create or replace function public.fn_trg_apa_demarcacoes_extrair_pessoais()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_feats jsonb := '[]'::jsonb;
  f       jsonb;
  v_props jsonb;
  v_pess  jsonb;
  v_pid   uuid;
  v_pids  uuid[] := '{}';
  k       text;
begin
  if new.geojson is null or jsonb_typeof(new.geojson->'features') is distinct from 'array' then
    return new;
  end if;
  for f in select value from jsonb_array_elements(new.geojson->'features') loop
    v_props := coalesce(f->'properties', '{}'::jsonb);
    v_pess := '{}'::jsonb;
    if jsonb_typeof(v_props) = 'object' then
      for k in select jsonb_object_keys(v_props) loop
        if public.fn_mapa_campo_pessoal(k) then
          if coalesce(v_props->>k, '') <> '' then v_pess := v_pess || jsonb_build_object(k, v_props->k); end if;
          v_props := v_props - k;
        end if;
      end loop;
    end if;
    if v_pess <> '{}'::jsonb then
      v_pid := coalesce(nullif(v_props->>'_dima_pid', '')::uuid, gen_random_uuid());
      insert into public.apa_demarcacoes_dados_pessoais (camada_id, pid, dados)
      values (new.id, v_pid, v_pess)
      on conflict (camada_id, pid) do update set dados = apa_demarcacoes_dados_pessoais.dados || excluded.dados;
      v_props := v_props || jsonb_build_object('_dima_pid', v_pid::text);
    end if;
    if v_props ? '_dima_pid' then v_pids := v_pids || (v_props->>'_dima_pid')::uuid; end if;
    v_feats := v_feats || jsonb_build_array(jsonb_set(f, '{properties}', v_props, true));
  end loop;
  new.geojson := jsonb_set(new.geojson, '{features}', v_feats);
  if tg_op = 'UPDATE' then
    delete from public.apa_demarcacoes_dados_pessoais d where d.camada_id = new.id and not (d.pid = any (v_pids));
  end if;
  return new;
end $$;
revoke all on function public.fn_trg_apa_demarcacoes_extrair_pessoais() from public, anon, authenticated;
