-- =============================================================================
-- Matriz: indicador "Número de imóveis com CAR analisados" vai para o R2
-- (pedido do dono, 29/11/2026)
--
-- A atividade dele (1.5.5 = 2.1.5 do Plano de orçamento detalhado) é do R2,
-- Produto 2.1 "Mitigação da vulnerabilidade". O indicador estava no R1,
-- Produto 1.1, ordem 0 (antes de todos), com o próprio nome como título do produto.
-- Valores antigos: resultado 1, produto_codigo '1.1',
--   produto_titulo 'Número de imóveis com CAR analisados', ordem 0.
-- As contribuições ligam pelo id (produto_matriz_contribuicao.matriz_item_id) e
-- não mudam. Efeito na tela: o código exibido passa a 2.1·3 e os demais
-- indicadores do Produto 1.1 voltam a começar em 1.1·1.
-- matriz_itens não tem trilha no audit_log: o registro é este arquivo.
-- =============================================================================
do $$
declare v_n int;
begin
  update public.matriz_itens
     set resultado      = 2,
         produto_codigo = '2.1',
         produto_titulo = 'Mitigação da Vulnerabilidade das APAs',
         ordem          = 205,      -- depois de 190 (nascentes) e 200 (APPs), antes do Produto 2.2 (210)
         atualizado_em  = now()
   where id = 'c707e496-d000-4f6a-8321-d231acd6afc1'
     and indicador = 'Número de imóveis com CAR analisados'
     and resultado = 1;
  get diagnostics v_n = row_count;
  if v_n <> 1 then
    raise exception 'Indicador do CAR não encontrado no R1 (alterados: %)', v_n;
  end if;
end $$;
