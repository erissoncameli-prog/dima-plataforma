-- Colar no SQL Editor (tem DELETE: o apply_migration pararia pedindo confirmação). Opcional.
-- Limpeza diária do histórico do cron: guarda 14 dias de cron.job_run_details (eram 32.660 linhas, 29 MB em 06/12/2026).
-- Roda às 07:41 UTC (minuto quebrado). Rodar de novo só atualiza a rotina com o mesmo nome.
select cron.schedule(
  'cron-historico-limpeza',
  '41 7 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$
);

-- Conferir:
-- select jobname, schedule, command from cron.job where jobname = 'cron-historico-limpeza';
