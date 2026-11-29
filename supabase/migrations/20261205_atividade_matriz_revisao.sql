-- Atividades × Matriz de Resultados: revisão das ligações (29/11/2026)
-- Revisada com o super_admin a partir do nome de cada atividade e do objeto dos TDRs.
-- Esta migração só INCLUI ligações (idempotente). As 7 ligações que saem estão em
-- 20261205_atividade_matriz_revisao_sql_editor.sql (DELETE: apply_migration não aceita).
-- Indicadores pela `ordem` em matriz_itens (#n da revisão = ordem / 10 + 1).
-- Atividades de apoio sem indicador: 1.6.4, 2.1.5, 2.1.7. Sem atividade: #7 (ordem 60) e #25 (ordem 240).

with alvo(codigo, ordem) as (values
  ('1.1.1', 10), ('1.1.1', 20), ('1.1.1', 30), ('1.1.1', 120),
  ('1.1.2', 20), ('1.1.2', 30), ('1.1.2', 160),
  ('1.1.3', 150), ('1.1.3', 170),
  ('1.1.4', 40), ('1.1.4', 260),
  ('1.2.1', 70), ('1.2.1', 270), ('1.2.1', 290),
  ('1.3.1', 80), ('1.3.1', 90), ('1.3.1', 100), ('1.3.1', 110),
  ('1.3.2', 70),
  ('1.4.1', 130), ('1.4.1', 140), ('1.4.1', 180),
  ('1.5.1', 190),
  ('1.5.2', 190),
  ('1.5.3', 200), ('1.5.3', 250),
  ('1.5.4', 200), ('1.5.4', 250),
  ('1.5.5', 0),
  ('1.5.6', 200), ('1.5.6', 250),
  ('1.6.1', 200), ('1.6.1', 250),
  ('1.6.2', 220), ('1.6.2', 270),
  ('1.6.3', 220), ('1.6.3', 270),
  ('2.1.1', 280), ('2.1.1', 310),
  ('2.1.2', 290),
  ('2.1.3', 300),
  ('2.1.4', 290),
  ('2.1.6', 50), ('2.1.6', 310),
  ('2.1.8', 210), ('2.1.8', 230),
  ('2.1.9', 90), ('2.1.9', 310)
)
insert into public.atividade_matriz (atividade_id, matriz_item_id)
select a.id, m.id
  from alvo x
  join public.atividades a on a.codigo = x.codigo and a.ativo
  join public.matriz_itens m on m.ordem = x.ordem and m.ativo
on conflict (atividade_id, matriz_item_id) do nothing;
