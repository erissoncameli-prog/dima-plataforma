-- Pulso: coeditores do ciclo — COLAR NO SQL EDITOR (tem DROP, que trava o apply_migration).
-- Complemento da 20261223_pulso_coeditores. Sem isto: o aviso sai como 'tarefa_observador' e o ROPA
-- (TRAT-002) não lista a tabela nova (a tela do ROPA mostra a pendência).

-- 1) Sino com tipo próprio 'pulso_coeditor' (lista = a da 20261221_tdr_ajuste_cambial_sql_editor + o tipo novo)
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
  'tdr_ajuste_cambial','pulso_coeditor']::text[]));

-- 2) ROPA TRAT-002
update public.lgpd_tratamentos set
  tabelas = case when 'pulso_ciclo_editores' = any(tabelas) then tabelas else tabelas || 'pulso_ciclo_editores'::text end,
  categorias_dados = case when 'coeditores do ciclo (usuário, quem incluiu ou tirou e quando)' = any(categorias_dados) then categorias_dados
                          else categorias_dados || 'coeditores do ciclo (usuário, quem incluiu ou tirou e quando)'::text end,
  medidas_seguranca = replace(medidas_seguranca, 'resultado visível só para quem criou o ciclo e para a coordenação',
                              'resultado visível só para quem criou o ciclo, para os coeditores que ele indicou (até 5) e para a coordenação')
where codigo = 'TRAT-002';
