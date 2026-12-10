-- Regularização (10/12/2026, decisão do super_admin): 5 pagamentos de contrato estavam sem o câmbio da UNESCO, e o
-- comprovante não foi localizado. Usa-se a PTAX de venda do dia do pagamento (cotacoes_ptax) como câmbio da UNESCO,
-- para que a variação cambial do TDR (Parte B do plano docs/contratos/plano-cancelamento-e-cambio.md) possa ser lançada.
-- valor_usd fica como estava (congelado por trg_congelar_cotacao); só cotacao_unesco e valor_usd_unesco são gravados,
-- e a observação do lançamento registra a origem do número.
with alvo as (
  select ef.id, ef.valor_brl, ef.valor_usd, ef.observacoes, p.ptax_venda, p.data_cotacao
    from public.execucao_financeira ef
    cross join lateral public.fn_cotacao_usd(ef.dt_pagamento) p
   where ef.id in ('ed9c710a-6fe0-44e2-8651-ca50a2d5002c', '90bad423-5bd5-4850-908f-59dc90ac3ed5',
                   'fa778ea7-f68c-4222-8f6d-912af8fd6dbe', '5d0959b0-e198-4147-9562-f91d0aa609a4',
                   'b6d44c88-5c11-4247-a0df-a3047d8d9f39')
     and ef.situacao = 'pago'
     and ef.valor_usd_unesco is null
)
update public.execucao_financeira ef
   set cotacao_unesco   = a.ptax_venda,
       valor_usd_unesco = round(a.valor_brl / a.ptax_venda, 2),
       observacoes      = coalesce(nullif(a.observacoes, '') || E'\n\n', '')
                          || '[10/12/2026] Câmbio da UNESCO não localizado: registrada a PTAX de venda de '
                          || to_char(a.data_cotacao, 'DD/MM/YYYY') || ' (R$ ' || replace(a.ptax_venda::text, '.', ',')
                          || ') por decisão do super_admin. US$ estimado anterior: ' || coalesce(a.valor_usd::text, '—') || '.'
  from alvo a
 where ef.id = a.id;
