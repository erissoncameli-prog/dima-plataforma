-- Colar no SQL Editor DEPOIS de 20261219_contrato_cancelado_tdr.sql (o apply_migration espera uma confirmação que não chega
-- quando o texto tem a palavra da operação de remoção).
-- Contrato removido da tabela (só super_admin/coordenação/financeiro com o módulo) também devolve o TDR a "aprovado"
-- se ele ficou sem contrato válido — mesma função do cancelamento.
create or replace trigger trg_contrato_cancelado_tdr_rem
  after delete on public.contratos
  for each row execute function public.fn_trg_contrato_cancelado_tdr();
