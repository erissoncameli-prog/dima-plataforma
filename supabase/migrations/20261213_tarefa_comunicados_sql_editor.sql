-- Comunicados (20261213_tarefa_comunicados): partes que precisam de DROP/DELETE e por isso vão pelo SQL Editor.
-- Colar inteiro no SQL Editor do Supabase. Pode rodar mais de uma vez.
--
-- 1. Sino: tipo 'comunicado' (sem isto o aviso sai como 'tarefa_atribuida' — funciona, só o ícone/rótulo é genérico).
-- 2. Anexo de comunicado já enviado não sai (o comunicado enviado é a prova do que foi dito).

alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check check (tipo::text = any (array[
  'tdr_para_revisar','tdr_devolvido','tdr_aprovado','tdr_enviado_unesco','produto_para_avaliar','produto_aprovado','produto_devolvido',
  'produto_aguarda_pagamento','atividade_sem_responsavel','substituto_designado','desempate_necessario','viagem_solicitada','viagem_aprovada',
  'viagem_rejeitada','viagem_prestacao','reset_senha_solicitado','reset_senha_atendido','tarefa_atribuida','tarefa_prazo','tarefa_concluida',
  'tarefa_comentario','tarefa_observador','tarefa_subtarefa','tarefa_revisao','tarefa_devolvida','tarefa_reaberta','remanejamento_analisar',
  'remanejamento_devolvido','remanejamento_recusado','remanejamento_efetivado','remanejamento_cancelado','contrato_travado','contrato_liberado',
  'tdr_cancelamento_analisar','tdr_cancelamento_devolvido','tdr_cancelamento_recusado','tdr_cancelamento_efetivado','tdr_cancelamento_cancelado',
  'tdr_execucao_direta_alerta','api_pedido','diag_area_pedido','acesso_pedido','acesso_decidido','acesso_alterado','acesso_vencendo',
  'acesso_bloqueio','acesso_revisao','licitacao_edital','tdr_proposta','tdr_proposta_decidida','tdr_comentario','patrimonio_devolucao',
  'comunicado'
]::text[]));

create or replace function public.fn_comunicado_anexo_remocao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from tarefas where id = old.tarefa_id and tipo = 'comunicado')
     and not public.fn_comunicado_pode_editar(old.tarefa_id) then
    raise exception 'comunicado:anexo_travado';
  end if;
  return old;
end $$;
revoke execute on function public.fn_comunicado_anexo_remocao() from public, anon, authenticated;
create or replace trigger trg_comunicado_anexo_remocao before delete on public.tarefa_anexos
  for each row execute function public.fn_comunicado_anexo_remocao();
