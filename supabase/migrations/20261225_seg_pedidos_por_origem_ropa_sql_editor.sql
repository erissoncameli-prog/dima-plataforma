-- 12/12/2026 · ROPA TRAT-007 (JÁ APLICADO em 12/12/2026 pelo execute_sql; fica como registro): origem dos pedidos de nova senha / voltar a entrar (achado C21, migração
-- 20261225_seg_pedidos_por_origem). Para reaplicar: SQL Editor (UPDATE em lgpd_tratamentos faz o apply_migration expirar).
-- A tabela guarda só o resumo HMAC-SHA-256 do IP (nunca o IP), apagado em 24 horas; a linha sem o resumo
-- (data, ação, recusado) é reaproveitada depois de 30 dias.
update public.lgpd_tratamentos
   set tabelas = (select array(select distinct unnest(coalesce(tabelas, '{}') || array['acesso_pedidos_origem']))),
       categorias_dados = (select array(select distinct unnest(coalesce(categorias_dados, '{}')
         || array['origem dos pedidos de nova senha (resumo criptográfico do endereço IP, nunca o IP; apagado em 24 horas)']))),
       atualizado_em = now()
 where codigo = 'TRAT-007';
