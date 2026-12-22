-- Diagnóstico · diag_30 — resumo da entrevista com fotos no mapa do app (22/12/2026)
-- Quem gere passa a receber também o id da ficha de cada casa, para o app abrir o resumo ao tocar no ponto.
-- O resumo é lido na hora, com a sessão da pessoa (RLS das tabelas diag_*): quem gere vê todas; o entrevistador,
-- só as próprias; do colega ele segue vendo só ponto, data e recusa. Nada é guardado no aparelho.
create or replace function public.fn_diag_campo_casas(p_uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'setor_id', fc.setor_id,
      'lat', case when g.ini_lat is not null then g.ini_lat else g.fim_lat end,
      'lon', case when g.ini_lat is not null then g.ini_lon else g.fim_lon end,
      'data', f.dt_entrevista,
      'recusa', not f.aceitou_participar,
      'propria', f.entrevistador_id = p_uid,
      'numero', case when f.entrevistador_id = p_uid and f.aceitou_participar then fc.numero_designado end,
      'uuid_cliente', case when f.entrevistador_id = p_uid then f.uuid_cliente end)
      || case when p_uid = auth.uid() and fn_diag_pode_gerir() then jsonb_build_object('ficha_id', f.id) else '{}'::jsonb end
      order by f.dt_entrevista, f.finalizada_em), '[]'::jsonb)
  from diag_fichas_campo fc
  join diag_fichas f on f.id = fc.ficha_id
  join diag_fichas_campo_gps g on g.ficha_id = f.id
  where not f.treino and f.status <> 'descartada'
    and coalesce(g.ini_lat, g.fim_lat) is not null
    and ((p_uid = auth.uid() and fn_diag_pode_gerir())
         or fc.setor_id in (select d.setor_id from diag_designacoes d
                             where d.entrevistador_id = p_uid and d.ativo
                               and (d.dt_fim is null or d.dt_fim >= current_date - 15)))
$$;
revoke execute on function public.fn_diag_campo_casas(uuid) from public, anon, authenticated;

update public.lgpd_tratamentos
   set medidas_seguranca = replace(medidas_seguranca,
         'na mesa e no app;',
         'na mesa e no app; ao tocar no ponto, a coordenação (todas) e o entrevistador (só as próprias) abrem no app o resumo com fotos, lido na hora e não guardado no aparelho;')
 where codigo = 'TRAT-001'
   and medidas_seguranca like '%na mesa e no app;%' and medidas_seguranca not like '%não guardado no aparelho;%';
