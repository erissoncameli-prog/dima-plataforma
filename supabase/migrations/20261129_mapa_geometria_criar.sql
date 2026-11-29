-- Mapa Interativo (WebGIS, etapa D): criar área ou trilha desenhada no mapa pela função do banco.
-- Até aqui o desenho novo era gravado por INSERT direto da tela (como a importação .xlsx) e não
-- ficava registrado em mapa_pontos_log (o cliente não grava mais lá desde a etapa 1). Agora:
--   • quem pode: super_admin/coordenação ativos (fn_mapa_pode_editar(null), a mesma regra do ponto novo);
--   • a senha é conferida no servidor (Edge Function mapa-confirmar) e a confirmação de uso único,
--     ação 'criar', é consumida aqui (fn_mapa_usar_confirmacao);
--   • vértices, vídeo da trilha e fotos numa transação; nome único por tipo (trava pelo nome);
--   • registro 'criar' em mapa_pontos_log pelo banco (fn_mapa_log, quem = auth.uid()).
-- Sem DELETE/DROP: aplica pelo apply_migration. A tela cai no caminho antigo se a função não existir.

create or replace function public.fn_mapa_geometria_criar(p_conf uuid, p_tipo text, p_dados jsonb,
  p_vertices jsonb, p_video text, p_fotos jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_nome text := btrim(coalesce(p_dados->>'nome_local', ''));
  v_apa  text := btrim(coalesce(p_dados->>'apa', ''));
  v_obs  text := nullif(btrim(p_dados->>'observacao'), '');
  v_tipo_ativ text := nullif(btrim(p_dados->>'tipo_atividade'), '');
  v_resp text := nullif(btrim(p_dados->>'responsavel'), '');
  v_data date;
  v_n    int  := coalesce(jsonb_array_length(case when jsonb_typeof(p_vertices) = 'array' then p_vertices end), 0);
  v_vert jsonb;
  v_i    int := 0;
  v_lat  double precision;
  v_lng  double precision;
  v_url  text;
begin
  if auth.uid() is null then raise exception 'Sem sessão válida.' using errcode = '42501'; end if;
  if p_tipo is null or p_tipo not in ('poligono','trilha') then raise exception 'MAPA_TIPO_INVALIDO'; end if;
  if v_nome = '' or v_apa = '' then raise exception 'MAPA_DADOS_INCOMPLETOS'; end if;
  if v_n < (case when p_tipo = 'poligono' then 3 else 2 end) then raise exception 'MAPA_VERTICES_INSUFICIENTES'; end if;
  if v_n > 5000 then raise exception 'MAPA_VERTICES_DEMAIS'; end if;
  if not coalesce(public.fn_mapa_pode_editar(null), false) then
    raise exception 'MAPA_SEM_PERMISSAO' using errcode = '42501';
  end if;
  begin
    v_data := nullif(p_dados->>'data_implantacao', '')::date;
  exception when others then raise exception 'MAPA_DATA_INVALIDA';
  end;

  -- dois desenhos com o mesmo nome ao mesmo tempo: o segundo espera e cai no "nome em uso"
  perform pg_advisory_xact_lock(hashtext('mapa_geometria:' || p_tipo || ':' || lower(v_nome)));
  if exists (select 1 from public.produto_pontos_mapa where geometry_group = v_nome and geometry_type = p_tipo) then
    raise exception 'MAPA_NOME_EM_USO' using hint = 'Já existe outro desenho com este nome.';
  end if;
  perform public.fn_mapa_usar_confirmacao(p_conf, 'criar');

  for v_vert in select value from jsonb_array_elements(p_vertices) loop
    begin
      v_lat := (v_vert->>'lat')::double precision; v_lng := (v_vert->>'lng')::double precision;
    exception when others then raise exception 'MAPA_COORDENADA_INVALIDA';
    end;
    if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      raise exception 'MAPA_COORDENADA_INVALIDA';
    end if;
    insert into public.produto_pontos_mapa (nome_local, apa, tipo_atividade, responsavel, data_implantacao,
      observacao, lat, lng, geometry_type, geometry_group, geometry_order, status, criado_por, ponto_especial)
    values (v_nome, v_apa, v_tipo_ativ, v_resp, v_data, v_obs, v_lat, v_lng, p_tipo, v_nome, v_i, 'ativo', auth.uid(),
      case when p_tipo = 'trilha' then nullif(v_vert->>'ponto_especial', '') end);
    v_i := v_i + 1;
  end loop;

  if p_tipo = 'trilha' then
    insert into public.trilha_metadata (geometry_group, video_url, updated_at)
    values (v_nome, nullif(btrim(p_video), ''), now())
    on conflict (geometry_group) do update set video_url = excluded.video_url, updated_at = now();
  end if;

  v_i := 0;
  if jsonb_typeof(p_fotos) = 'array' then
    for v_url in select value #>> '{}' from jsonb_array_elements(p_fotos) loop
      if v_url ~ '^https://' then
        insert into public.geometria_fotos (geometry_group, geometry_type, foto_url, ordem) values (v_nome, p_tipo, v_url, v_i);
        v_i := v_i + 1;
      end if;
    end loop;
  end if;

  perform public.fn_mapa_log('criar', null, jsonb_build_object('geometry_type', p_tipo, 'geometry_group', v_nome,
    'nome_local', v_nome, 'apa', v_apa, 'tipo_atividade', v_tipo_ativ, 'responsavel', v_resp,
    'data_implantacao', v_data, 'observacao', v_obs,
    'vertices', (select jsonb_agg(jsonb_build_object('lat', x.v->'lat', 'lng', x.v->'lng')) from jsonb_array_elements(p_vertices) as x(v))));
end $$;
revoke all on function public.fn_mapa_geometria_criar(uuid, text, jsonb, jsonb, text, jsonb) from public, anon;
grant execute on function public.fn_mapa_geometria_criar(uuid, text, jsonb, jsonb, text, jsonb) to authenticated;
