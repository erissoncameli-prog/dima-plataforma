-- Visão Geral · Ritmo de execução (29/11/2026)
-- Data prevista de encerramento do projeto, em Dados do sistema. Com ela e com a data de
-- assinatura do acordo (projeto_data_acordo), a Visão Geral desenha o ritmo planejado
-- (linha reta do início ao fim) contra o pago acumulado e o número "Ritmo" (pago × prazo).
-- Sem as duas datas, a tela mostra só o pago acumulado e pede para preenchê-las.
alter table public.configuracoes_sistema add column if not exists projeto_data_fim date;
comment on column public.configuracoes_sistema.projeto_data_fim is
  'Data prevista de encerramento do projeto (Dados do sistema). Usada no ritmo de execução da Visão Geral.';
