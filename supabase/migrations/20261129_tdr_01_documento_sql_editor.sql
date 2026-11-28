-- Colar no SQL Editor do Supabase depois de 20261129_tdr_01_documento.sql
-- (o apply_migration fica esperando confirmação com DROP/DELETE no texto).

-- 1. Avisos do documento do TDR no sino (sem isto só o sino fica mudo; nada mais para)
alter table public.notificacoes drop constraint notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check check (((tipo)::text = any (array[
  'tdr_para_revisar','tdr_devolvido','tdr_aprovado','tdr_enviado_unesco','produto_para_avaliar','produto_aprovado',
  'produto_devolvido','produto_aguarda_pagamento','atividade_sem_responsavel','substituto_designado','desempate_necessario',
  'viagem_solicitada','viagem_aprovada','viagem_rejeitada','viagem_prestacao','reset_senha_solicitado','reset_senha_atendido',
  'tarefa_atribuida','tarefa_prazo','tarefa_concluida','tarefa_comentario','tarefa_observador','tarefa_subtarefa',
  'tarefa_revisao','tarefa_devolvida','tarefa_reaberta','remanejamento_analisar','remanejamento_devolvido',
  'remanejamento_recusado','remanejamento_efetivado','remanejamento_cancelado','contrato_travado','contrato_liberado',
  'tdr_cancelamento_analisar','tdr_cancelamento_devolvido','tdr_cancelamento_recusado','tdr_cancelamento_efetivado',
  'tdr_cancelamento_cancelado','tdr_execucao_direta_alerta','api_pedido','diag_area_pedido','acesso_pedido',
  'acesso_decidido','acesso_alterado','acesso_vencendo','acesso_bloqueio','acesso_revisao','licitacao_edital',
  'tdr_proposta','tdr_proposta_decidida','tdr_comentario'
]::text[])));

-- 2. apagar_tdr (super_admin) continua funcionando: o documento sai junto com o TDR
alter table public.tdr_doc_revisoes    drop constraint tdr_doc_revisoes_tdr_id_fkey,
  add constraint tdr_doc_revisoes_tdr_id_fkey    foreign key (tdr_id) references public.tdrs(id) on delete cascade;
alter table public.tdr_doc_arquivos    drop constraint tdr_doc_arquivos_tdr_id_fkey,
  add constraint tdr_doc_arquivos_tdr_id_fkey    foreign key (tdr_id) references public.tdrs(id) on delete cascade;
alter table public.tdr_doc_propostas   drop constraint tdr_doc_propostas_tdr_id_fkey,
  add constraint tdr_doc_propostas_tdr_id_fkey   foreign key (tdr_id) references public.tdrs(id) on delete cascade;
alter table public.tdr_doc_comentarios drop constraint tdr_doc_comentarios_tdr_id_fkey,
  add constraint tdr_doc_comentarios_tdr_id_fkey foreign key (tdr_id) references public.tdrs(id) on delete cascade;
alter table public.tdr_doc_eventos     drop constraint tdr_doc_eventos_tdr_id_fkey,
  add constraint tdr_doc_eventos_tdr_id_fkey     foreign key (tdr_id) references public.tdrs(id) on delete cascade;

-- 3. Nenhum registro do documento se apaga direto (só junto com o TDR, pela cascata acima)
create or replace function public.fn_trg_tdr_doc_sem_exclusao()
returns trigger language plpgsql as $$
begin
  if pg_trigger_depth() > 1 then return old; end if;   -- cascata da exclusão do TDR (apagar_tdr)
  raise exception 'TDR_DOC: registro do documento do TDR não se apaga (%).', tg_table_name using errcode = 'P0001';
end $$;
revoke execute on function public.fn_trg_tdr_doc_sem_exclusao() from public, anon, authenticated;
create or replace trigger trg_tdr_doc_revisoes_sem_exclusao    before delete on public.tdr_doc_revisoes    for each row execute function public.fn_trg_tdr_doc_sem_exclusao();
create or replace trigger trg_tdr_doc_arquivos_sem_exclusao    before delete on public.tdr_doc_arquivos    for each row execute function public.fn_trg_tdr_doc_sem_exclusao();
create or replace trigger trg_tdr_doc_propostas_sem_exclusao   before delete on public.tdr_doc_propostas   for each row execute function public.fn_trg_tdr_doc_sem_exclusao();
create or replace trigger trg_tdr_doc_comentarios_sem_exclusao before delete on public.tdr_doc_comentarios for each row execute function public.fn_trg_tdr_doc_sem_exclusao();
create or replace trigger trg_tdr_doc_eventos_sem_exclusao     before delete on public.tdr_doc_eventos     for each row execute function public.fn_trg_tdr_doc_sem_exclusao();
