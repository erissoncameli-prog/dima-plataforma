-- Matriz de Resultados: ODS 18 (Igualdade Étnico-Racial) em 3 indicadores (29/11/2026, decisão do super_admin)
--   #24 Plano de adaptação (ordem 230): o TDR 2.1.8-001 exige abordagem interseccional, inter-racial e intergeracional.
--   #10 Diversidade de participantes (ordem 90) e #15 Capacitações inclusivas (ordem 140): entram com a condição de a
--       contagem trazer cor/raça (a lista de presença já registra; a conferência das entregas deve informar).
-- Idempotente: só acrescenta '18' onde ainda não há.

update public.matriz_itens
   set ods = array_append(coalesce(ods, '{}'::text[]), '18'), atualizado_em = now()
 where ativo and ordem in (90, 140, 230)
   and not ('18' = any(coalesce(ods, '{}'::text[])));
