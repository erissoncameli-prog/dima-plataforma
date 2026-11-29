-- Atividades × Matriz: as 7 ligações que saem na revisão de 29/11/2026 (par de 20261205_atividade_matriz_revisao.sql).
--   1.1.3 × #14 (ordem 130) — tendas não fortalecem a organização; #14 é da 1.4.1
--   1.4.1 × #31 (300) e #32 (310) — campanha de gênero é a 2.1.3; % de mulheres é do Produto 3
--   1.5.1 × #26 (250) — diagnóstico de nascentes não restaura cobertura florestal
--   2.1.1 × #31 (300) — capacitação não é a campanha
--   2.1.9 × #29 (280) e #31 (300) — a consultora de gênero não capacita as 100 pessoas nem faz a campanha
-- Aplicado em produção pelo execute_sql em 29/11/2026; guardado aqui para o registro (roda de novo sem efeito).

delete from public.atividade_matriz am
 using public.atividades a, public.matriz_itens m
 where am.atividade_id = a.id and am.matriz_item_id = m.id
   and (a.codigo, m.ordem) in (('1.1.3',130), ('1.4.1',300), ('1.4.1',310), ('1.5.1',250),
                               ('2.1.1',300), ('2.1.9',280), ('2.1.9',300));
