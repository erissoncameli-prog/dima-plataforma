-- Corrige fn_tdr_doc_arquivo (Fase 1): no tipo 'download' o registro "o" não era preenchido e o insert lia o.etag
-- ("record o is not assigned yet") — o download nunca chegava a ser registrado. Agora etag/tamanho são variáveis simples.
create or replace function public.fn_tdr_doc_arquivo(p_tdr uuid, p_tipo text, p_caminho text, p_nome text, p_sha256 text,
                                                     p_tamanho bigint, p_obs text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_rev integer; v_id uuid; v_etag text; v_tam bigint;
begin
  if p_tipo not in ('arquivo_tdr','download','upload','unesco') then raise exception 'TDR_DOC: tipo de arquivo inválido.'; end if;
  if not public.fn_tdr_doc_pode_u(p_tdr, case p_tipo when 'download' then 'ver' when 'unesco' then 'unesco' else 'arquivo' end, v_uid) then
    raise exception 'TDR_DOC: você não pode registrar este arquivo no TDR.';
  end if;
  if p_tipo <> 'download' then
    if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then raise exception 'TDR_DOC: SHA-256 do arquivo ausente ou inválido.'; end if;
    select (metadata->>'eTag'), (metadata->>'size')::bigint into v_etag, v_tam
      from storage.objects where bucket_id = 'tdrs-arquivos' and name = p_caminho;
    if not found then raise exception 'TDR_DOC: o arquivo não está no armazenamento do TDR.'; end if;
  end if;
  v_rev := public.fn_tdr_doc_garantir(p_tdr, v_uid);
  insert into public.tdr_doc_arquivos (tdr_id, tipo, revisao, caminho, nome, sha256, etag, tamanho, observacao, criado_por)
  values (p_tdr, p_tipo, v_rev, p_caminho, left(p_nome, 300), p_sha256, v_etag, coalesce(v_tam, p_tamanho),
          nullif(left(btrim(coalesce(p_obs, '')), 500), ''), v_uid)
  returning id into v_id;
  perform public.fn_tdr_doc_evento(p_tdr, 'arquivo', v_uid, null, v_rev, null, v_id, jsonb_build_object('tipo', p_tipo));
  return v_id;
end $$;
revoke execute on function public.fn_tdr_doc_arquivo(uuid, text, text, text, text, bigint, text) from public, anon;
grant execute on function public.fn_tdr_doc_arquivo(uuid, text, text, text, text, bigint, text) to authenticated;
