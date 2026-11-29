-- Liga a exigência da triagem (leitura dos arquivos no envio) para as entregas criadas a partir de agora.
-- Aplicada depois de a tela nova (js/produtos-aderencia.js) estar publicada na Vercel; entregas anteriores não são revistas.
create or replace function public.fn_trg_entrega_exige_triagem()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.situacao = 'em_analise' and old.situacao = 'pendente' and new.criado_em >= timestamptz '2026-11-29 05:00:00+00'
     and not exists (select 1 from entrega_triagens t where t.entrega_id = new.id) then
    raise exception 'TRIAGEM_OBRIGATORIA: a entrega precisa passar pela leitura dos arquivos antes de ir para avaliação. Atualize a página e registre de novo.';
  end if;
  return new;
end $$;
revoke execute on function public.fn_trg_entrega_exige_triagem() from public, anon, authenticated;
