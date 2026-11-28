-- Conferência da coordenação — parte que precisa do SQL Editor (troca de CHECK exige DROP CONSTRAINT,
-- e o apply_migration fica esperando confirmação quando o texto tem DROP).
-- Colar ANTES de aplicar 20261130_produto_conferencia.sql.
-- Acrescenta a situação 'em_conferencia' à entrega e ao produto.

alter table public.contratos_produtos_entregas drop constraint if exists contratos_produtos_entregas_situacao_check;
alter table public.contratos_produtos_entregas add constraint contratos_produtos_entregas_situacao_check
  check (situacao = any (array['pendente','em_analise','em_conferencia','aprovada','devolvida','rejeitada','cancelada']));

alter table public.contratos_produtos drop constraint if exists contratos_produtos_situacao_check;
alter table public.contratos_produtos add constraint contratos_produtos_situacao_check
  check (situacao = any (array['pendente','em_analise','em_conferencia','aprovado','entrega_parcial','pago','cancelado','devolvido']));
