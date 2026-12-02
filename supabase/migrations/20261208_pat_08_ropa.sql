-- PATRIMÔNIO · ROPA: acrescenta o termo de devolução assinado (fase 8) ao TRAT-006 (aplicado à parte do apply_migration).
-- pat_devolucoes guarda quem devolveu, quem recebeu, IP e navegador de quem assinou com a senha.
update public.lgpd_tratamentos
   set tabelas = (select array_agg(distinct x order by x) from unnest(tabelas || array['pat_devolucoes','pat_devolucao_itens']) x)
 where codigo = 'TRAT-006';
