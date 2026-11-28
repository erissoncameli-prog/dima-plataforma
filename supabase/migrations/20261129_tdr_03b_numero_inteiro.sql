-- número inteiro fica inteiro (180, não 180.00): fn_tdr_doc_norm_valor da 20261129_tdr_03_quadros (o texto de lá já está corrigido)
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
