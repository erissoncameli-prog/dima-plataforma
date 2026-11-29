-- Matriz de Resultados: revisão dos vínculos com os ODS e as metas Kunming-Montreal (29/11/2026)
-- Revisada linha a linha com o super_admin. Cada vínculo tem a meta que faz a ligação
-- (ex.: ODS 15.1/15.2 e KM 1 no CAR). Pontos centrais:
--   * KM 21 (conhecimento/educação), 22 (participação) e 23 (gênero) estavam trocadas;
--   * ODS 15 passou de 1 para 8 indicadores; KM 8 (clima e resiliência) entrou no Resultado 2;
--   * saíram vínculos sem elo (ex.: ODS 11/12 e KM 11 no CAR; KM 10 no turismo; KM 4 no plano de adaptação;
--     KM 2 na estação meteorológica; ODS 13 nas trilhas, na campanha e no % de mulheres).
-- Os valores anteriores ficam no comentário de cada linha. Atividades herdam pela atividade_matriz.

with novo(ordem, produto_codigo, ods, km) as (values
  (  0, '1.1', array['13','15'],            array['1','2','3']),       -- antes ODS 11,12,13 · KM 2,3,11
  ( 10, '1.1', array['2','12','15'],        array['7','10']),          -- antes ODS 2,12 · KM 10
  ( 20, '1.1', array['2','4','5','12'],     array['10','22','23']),    -- antes ODS 2,4,12 · KM 22
  ( 30, '1.1', array['2','8','12'],         array['9','10']),          -- antes ODS 12 · KM 10
  ( 40, '1.1', array['8','11','12'],        array['9']),               -- antes ODS 11 · KM 10
  ( 50, '1.1', array['4','5','8','11'],     array['22','23']),         -- antes ODS 4,11 · KM 23
  ( 60, '1.1', array['11'],                 array[]::text[]),          -- antes ODS 11 · KM 23
  ( 70, '1.2', array['11','15','16'],       array['3','21']),          -- antes ODS 11 · KM —
  ( 80, '1.3', array['4','12'],             array['21']),              -- antes ODS 4,12 · KM 23
  ( 90, '1.3', array['4','5','10'],         array['22','23']),         -- antes ODS 4,5 · KM 23
  (100, '1.3', array['4','12'],             array['21']),              -- antes ODS 4 · KM 23
  (110, '1.3', array['4'],                  array['21']),              -- sem mudança
  (120, '1.3', array['2','12'],             array['10']),              -- sem mudança
  (130, '1.4', array['8','16','17'],        array['22']),              -- antes ODS 8 · KM 23
  (140, '1.4', array['4','5','8','10'],     array['21','22','23']),    -- antes ODS 4,8 · KM 21
  (150, '1.4', array['2','8','17'],         array['9','10']),          -- antes ODS 8 · KM 21
  (160, '1.4', array['8','12'],             array['9','10']),          -- antes ODS 8 · KM 10
  (170, '1.4', array['8','11','12'],        array['16']),              -- antes ODS 8,11 · KM 21
  (180, '1.4', array['8','17'],             array['21','22']),         -- antes ODS 8 · KM 21
  (190, '2.1', array['6','13','15'],        array['2','11']),          -- antes ODS 13 · KM —
  (200, '2.1', array['6','13','15'],        array['2','8','11']),      -- antes ODS 13 · KM —
  (210, '2.2', array['6','11','13'],        array['1','8','11']),      -- antes ODS 13 · KM —
  (220, '2.2', array['3','6'],              array['7','11']),          -- antes ODS 6 · KM 11
  (230, '2.3', array['1','6','11','13'],    array['8']),               -- antes ODS 6,13 · KM 2,4
  (240, '2.3', array['6','13'],             array['8','21']),          -- antes ODS 6,13 · KM 2
  (250, '2.3', array['13','15'],            array['2','8','11']),      -- antes ODS 13 · KM 2
  (260, '2.3', array['8','15'],             array['4','9','21']),      -- antes ODS 13,15 · KM 4
  (270, '2.3', array['3','6'],              array['7','11']),          -- antes ODS 6 · KM 11
  (280, '3.1', array['4','5','13'],         array['22','23']),         -- antes ODS 5,13 · KM 22
  (290, '3.2', array['4','5','12','13'],    array['21']),              -- antes ODS 5,13 · KM 22
  (300, '3.3', array['5'],                  array['22','23']),         -- antes ODS 5,13 · KM 22
  (310, '3.x', array['4','5'],              array['22','23'])          -- antes ODS 5,13 · KM 22
)
update public.matriz_itens m
   set ods = n.ods, metas_km = n.km, atualizado_em = now()
  from novo n
 where m.ativo and m.ordem = n.ordem and m.produto_codigo = n.produto_codigo
   and (m.ods is distinct from n.ods or m.metas_km is distinct from n.km);
