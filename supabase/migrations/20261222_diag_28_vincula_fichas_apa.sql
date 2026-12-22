-- ════════════════════════════════════════════════════════════════════════
-- Diagnóstico Socioambiental · 28 — liga à APA duas fichas feitas como "Outra"
--
-- 21/12/2026: as fichas V42E-01 e V42E-02 foram feitas antes de a entrevistadora
-- ter designação, com a comunidade "Outra" (texto "APA São Francisco - SETOR 2").
-- Sem comunidade_id a regra de campo não roda: ficavam fora do mapa das casas e
-- da contagem do setor. Correção pedida pelo super_admin em 22/12/2026.
--   · posição de início = o ponto da casa já gravado na ficha (pergunta 0.7);
--     não há posição de fim (o app só a grava com área designada);
--   · quem classifica, numera e põe na quadrícula é fn_diag_campo_registrar;
--   · só age em ficha ainda sem comunidade (rodar de novo não muda nada).
-- ════════════════════════════════════════════════════════════════════════
do $$
declare r record; v jsonb; v_com uuid; v_desig uuid;
begin
  for r in
    select f.id, f.codigo, f.entrevistador_id, i.lat, i.lon, i.gps_precisao_m, i.gps_em
      from diag_fichas f join diag_fichas_identificacao i on i.ficha_id = f.id
     where f.codigo in ('DSA-RBR-261221-V42E-01', 'DSA-RBR-261221-V42E-02')
       and f.comunidade_id is null and not f.treino and i.lat is not null
     order by f.codigo
  loop
    select s.comunidade_id, d.id into v_com, v_desig
      from diag_designacoes d join diag_setores s on s.id = d.setor_id
     where s.codigo = 'SF2' and s.ativo and d.ativo and d.tipo = 'designacao' and d.entrevistador_id = r.entrevistador_id;
    if v_desig is null then raise exception 'diag28: sem designação ativa no SF2 para %', r.codigo; end if;

    update diag_fichas
       set comunidade_id = v_com, comunidade_nova = null,
           alertas = (select coalesce(jsonb_agg(a), '[]') from jsonb_array_elements(alertas) a where a->>'tipo' <> 'comunidade_nova')
     where id = r.id;

    v := fn_diag_campo_registrar(r.id, jsonb_build_object(
           'designacao_id', v_desig, 'gps_ini_lat', r.lat, 'gps_ini_lon', r.lon,
           'gps_ini_precisao_m', r.gps_precisao_m, 'gps_ini_em', r.gps_em,
           'justificativa_campo', 'Correção da coordenação em 22/12/2026: ficha feita como "Outra" antes da designação; posição de início = ponto da casa gravado na ficha.'), false);
    if v->>'situacao' is distinct from 'dentro' then raise exception 'diag28: % ficou %', r.codigo, v; end if;
  end loop;
end $$;
