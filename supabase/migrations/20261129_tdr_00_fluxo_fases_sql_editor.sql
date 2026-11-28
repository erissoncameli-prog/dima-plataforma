-- Colar no SQL Editor do Supabase (o apply_migration fica esperando confirmação com estas palavras).
-- Complemento de 20261129_tdr_00_fluxo_fases.sql: nada do TDR se apaga pelo cliente.
--   · anexo sai com ativo = false (fn_tdr_anexo_remover), nunca some da tabela;
--   · versão do TDR não se apaga (era permitido a quem criou o TDR);
--   · ação do TDR já não se apagava (RULE tdr_acoes_no_delete) — a policy fica coerente.
alter policy tdr_anexos_delete  on public.tdr_anexos  using (false);
alter policy tdr_versoes_delete on public.tdr_versoes using (false);
alter policy tdr_acoes_delete   on public.tdr_acoes   using (false);
