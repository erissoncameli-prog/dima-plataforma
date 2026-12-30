-- Religar as rotinas do cron depois da virada (ou se a virada for adiada).
-- Reativa exatamente as 18 que estavam ativas em 30/12/2026 09:31 (Acre):
-- nenhuma foi apagada, só desativada.
select jobname, cron.alter_job(jobid, active := true)
from cron.job
where jobname in (
  'acesso-emails','acesso-origem-retencao','acesso-rotina','aderencia-leituras',
  'api-rotina','cotacao-ptax-diaria','cron-historico-limpeza','cron-prestacao-diario',
  'cron-tarefas-digest','diag-expurgo-diario','diag-retencao-diaria','gmail-watch-diario',
  'ia-retencao','licitacao-prazos','presenca-emails','remanejamento-emails',
  'tarefas-emails','viagem-devolucao-emails'
);
-- Conferir depois:
-- select count(*) filter (where active) as ativas, count(*) as total from cron.job;
