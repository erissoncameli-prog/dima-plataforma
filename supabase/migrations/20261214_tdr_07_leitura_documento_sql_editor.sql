-- Colar no SQL Editor do Supabase (o apply_migration fica esperando confirmação com remoção em cascata no texto).
-- Liga as leituras do documento ao TDR: apagar o TDR (apagar_tdr) apaga as leituras dele.
-- Antes de colar, apagar_tdr já funciona (a coluna não tem chave); depois, leitura de TDR inexistente não existe mais.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tdr_doc_leituras_tdr_fk') then
    alter table public.tdr_doc_leituras
      add constraint tdr_doc_leituras_tdr_fk foreign key (tdr_id) references public.tdrs(id) on delete cascade;
  end if;
end $$;
