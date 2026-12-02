-- Colar no SQL Editor do Supabase depois de 20261208_pat_08_devolucao_assinada.sql
-- (o apply_migration fica esperando confirmação quando há DROP no texto).
-- Aviso do termo de devolução no sino com tipo próprio. Sem isto o aviso sai como 'tarefa_concluida'; nada mais para.
-- Acrescenta 'patrimonio_devolucao' à lista que estiver valendo (não reescreve a lista à mão).
do $$
declare d text;
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'notificacoes_tipo_check';
  if d is null or d like '%patrimonio_devolucao%' then return; end if;
  -- insere antes do último "]" da lista (serve para ARRAY[...]::text[] e para ARRAY[...] com ::text em cada item)
  d := regexp_replace(d, '\]([^\]]*)$', ', ''patrimonio_devolucao''::text]\1');
  if d not like '%patrimonio_devolucao%' or d not like '%tdr_comentario%' then raise exception 'formato inesperado da regra: %', d; end if;
  execute 'alter table public.notificacoes drop constraint notificacoes_tipo_check';
  execute 'alter table public.notificacoes add constraint notificacoes_tipo_check ' || d;
end $$;
