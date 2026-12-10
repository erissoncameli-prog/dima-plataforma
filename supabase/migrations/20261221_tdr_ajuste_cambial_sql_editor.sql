-- Colar no SQL Editor (tem DROP/DELETE, que travam o apply_migration). Complemento da 20261221_tdr_ajuste_cambial.
-- 1) Sino com tipo próprio "tdr_ajuste_cambial" (sem isto o aviso sai como "tdr_aprovado").
-- 2) Avaliar a variação também quando um contrato ou um lançamento é removido.

alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check check (tipo::text = any (array[
  'tdr_para_revisar','tdr_devolvido','tdr_aprovado','tdr_enviado_unesco','produto_para_avaliar','produto_aprovado',
  'produto_devolvido','produto_aguarda_pagamento','atividade_sem_responsavel','substituto_designado','desempate_necessario',
  'viagem_solicitada','viagem_aprovada','viagem_rejeitada','viagem_prestacao','reset_senha_solicitado','reset_senha_atendido',
  'tarefa_atribuida','tarefa_prazo','tarefa_concluida','tarefa_comentario','tarefa_observador','tarefa_subtarefa',
  'tarefa_revisao','tarefa_devolvida','tarefa_reaberta','remanejamento_analisar','remanejamento_devolvido',
  'remanejamento_recusado','remanejamento_efetivado','remanejamento_cancelado','contrato_travado','contrato_liberado',
  'tdr_cancelamento_analisar','tdr_cancelamento_devolvido','tdr_cancelamento_recusado','tdr_cancelamento_efetivado',
  'tdr_cancelamento_cancelado','tdr_execucao_direta_alerta','api_pedido','diag_area_pedido','acesso_pedido',
  'acesso_decidido','acesso_alterado','acesso_vencendo','acesso_bloqueio','acesso_revisao','licitacao_edital',
  'tdr_proposta','tdr_proposta_decidida','tdr_comentario','patrimonio_devolucao','comunicado',
  'tdr_ajuste_cambial']::text[]));

-- A função do gatilho já trata remoção (usa o OLD).
create or replace function public.fn_trg_ajuste_cambial_rem()
returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if tg_table_name = 'contratos' then
    t := old.tdr_id;
  else
    select c.tdr_id into t from public.contratos c where c.id = old.contrato_id;
  end if;
  if t is not null then
    begin
      perform public.fn_tdr_ajuste_cambial_avaliar(t);
    exception when others then
      raise warning 'Variação cambial do TDR % não avaliada: %', t, sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke execute on function public.fn_trg_ajuste_cambial_rem() from public, anon, authenticated;

create constraint trigger trg_ajcambio_contratos_rem
  after delete on public.contratos
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial_rem();

create constraint trigger trg_ajcambio_ef_rem
  after delete on public.execucao_financeira
  deferrable initially deferred for each row execute function public.fn_trg_ajuste_cambial_rem();
