-- Diagnóstico · diag_29 — mapa do app para quem gere (22/12/2026)
-- O mapa do app só trazia as casas dos setores em que a pessoa está designada; super_admin/coordenação
-- (fn_diag_pode_gerir) sem designação viam o mapa vazio, embora já vejam todos os pontos na mesa.
-- Agora quem gere recebe todas as casas também no app. Dos outros continuam só ponto, data e recusa
-- (sem número, nome nem código). Entrevistador e consultor externo: regra igual à de antes.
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
         'a coordenação vê os pontos de todas as entrevistas da APA;',
         'a coordenação vê os pontos de todas as entrevistas da APA, na mesa e no app;')
 where codigo = 'TRAT-001'
   and medidas_seguranca like '%a coordenação vê os pontos de todas as entrevistas da APA;%';
