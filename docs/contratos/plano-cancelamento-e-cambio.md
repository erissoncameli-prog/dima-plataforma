# Contrato cancelado, TDR preso e variação cambial — plano

Pedido do dono em 10/12/2026, a partir do contrato 4500573518 (Jaksilande Araújo de Lima, TDR 1.2.1-004, rescindido por
distrato em 03/12/2026): "o TDR não está comprometendo valor da atividade?" e "ao cancelar o contrato, o valor deve ser liberado
automaticamente?". **Parte A implementada em 10/12/2026** (migração `20261219_contrato_cancelado_tdr`; decisão 1 aprovada pelo dono). Decisões 2–4 tomadas pelo dono em 10/12/2026 (seção 4). **Parte B1 implementada em 10/12/2026** (migração `20261220_tdr_variacao_cambial`, relatório Or5, dois itens no auditor). **Parte B2 no ar em 10/12/2026** (migração `20261221_tdr_ajuste_cambial` + `_sql_editor`): regra automática; a regularização dos 9 já fechados é um passo à parte, do super_admin.

---

## 1. Diagnóstico (dados de produção em 10/12/2026)

### 1.1 O caso da Jaksilande

| | R$ | US$ |
|---|---|---|
| TDR 1.2.1-004 (planejado, comprometido no razão) | 97.000,00 | 19.025,20 (≈ R$ 5,10) |
| Produto 1 aprovado, **a pagar** | 16.000,00 | ≈ 2.845 (estimado) |
| Indenização do distrato, **a pagar** | 4.004,59 | — (câmbio UNESCO no pagamento) |
| Liberado (81.000 não executado − 4.004,59) | 76.995,41 | 13.733,24 (PTAX 03/12 = 5,6065) |
| **Ainda preso pelo TDR** (19.025,20 − 13.733,24) | | **5.291,96** |
| O que de fato falta pagar (20.004,59) | | ≈ 3.570 |

O mecanismo funcionou como desenhado (TDR segue `contratado` e comprometido por inteiro; a liberação entra como crédito à parte;
painel e razão dão o mesmo saldo livre da 1.2.1, US$ 17.898,45). A sobra de **≈ US$ 1.700** presa é **variação cambial**: o
TDR foi convertido a ≈ 5,10 e a liberação a 5,61 — o mesmo real virou menos dólar na volta, e nada solta essa diferença no fim.

### 1.2 O mesmo cálculo em todos os TDRs com contrato terminado

Variação = (US$ do TDR + excedente de contrato) − US$ pago (câmbio UNESCO; sem ele, o estimado do lançamento) − US$ liberado.
Positivo = sobra presa no razão; **negativo = o projeto gastou mais dólar do que o razão registra**.

| TDR | Situação do contrato | A pagar | Variação US$ |
|---|---|---|---|
| 1.1.1-001 | encerrado | 0 | −890,81 |
| 1.5.5-001 | encerrado | 0 | −735,38 |
| 1.5.5-002 | encerrado | 0 | −520,07 |
| 1.5.5-003 | encerrado | 0 | −799,75 |
| 1.5.5-005 | encerrado | 0 | −825,53 |
| 2.1.4-006 | encerrado | 0 | −50,73 |
| 2.1.5-002 | encerrado | 0 | +196,73 |
| 2.1.9-001 | encerrado | 0 | −1.237,64 |
| 2.1.9-002 | encerrado | 0 | −217,80 |
| **Subtotal (já fechados)** | | | **−5.080,98** |
| 2.1.4-001 | rescindido | 1 (indenização) | −816,91 (≈ −1.350 depois de pagar) |
| 1.2.1-004 | rescindido | 2 | +5.291,96 (≈ +1.720 depois de pagar) |
| 2.1.9-005 | rescindido | 2 | +5.532,01 (≈ +1.720 depois de pagar) |

**Achado principal:** nos contratos pagos quando o dólar estava perto de R$ 5,00, o projeto consumiu mais dólar do que o TDR
reservou, e o razão não cobra essa diferença (pagamento de contrato com TDR não entra em `vw_orcamento_debitos`). Somando tudo,
depois de pagos os pendentes, o razão está **otimista em ≈ US$ 3.000**. Liberar só a variação positiva (o caso da Jaksilande)
aumentaria esse buraco. Por isso a parte B abaixo começa por **mostrar** e só depois **lançar**, e lança nos dois sentidos.

Cinco lançamentos pagos não têm o câmbio da UNESCO gravado (1.1.1-001 ×2, 1.5.5-003, 2.1.9-001 ×2 — usam o estimado); a conta
desses fica aproximada até o Financeiro registrar o câmbio.

### 1.3 Cancelar contrato hoje

- Contrato com qualquer lançamento financeiro **não pode** ser cancelado (`CONTRATO_COM_PAGAMENTO`): o caminho é o pedido de
  encerramento/distrato, que libera o não executado. Cancelar é para contrato que **nunca rodou** (assinado por engano, fornecedor
  desistiu antes de começar).
- Cancelar devolve só o **excedente** (parte do contrato acima do TDR, `contrato_coberturas`). O valor do TDR continua comprometido.
- **Nenhum gatilho de `contratos` mexe no TDR**: ele fica `contratado`.
- **E fica preso para sempre**: `fn_tcan_salvar`/`fn_tcan_validar` recusam cancelar TDR `contratado` (`TDR_COM_CONTRATO`), e
  `fn_tdr_mudar_fase` não tem caminho de volta a partir de `contratado`. Hoje não há nenhum caso (nenhum contrato cancelado ligado
  a TDR), mas o primeiro que acontecer trava o dinheiro da atividade.
- Se o TDR teve **economia liberada** (`economia_contratacao`, planejado − contratado) e o contrato for cancelado, a economia
  continua ativa: se o TDR voltar a poder contratar pelo valor cheio, a mesma economia seria gasta duas vezes.

---

## 2. Parte A — contrato cancelado devolve o TDR (prioridade: alta, risco baixo)

**Regra:** quando um contrato vai para `cancelado` e o TDR dele fica **sem nenhum contrato fora de `cancelado`**:

1. O TDR volta de `contratado` (ou `em_licitacao`) para **`aprovado`**, com `dt_contratacao`, modalidade, processo e data da
   licitação limpos — o mesmo que `fn_lic_anular` já faz (chave `dima.tdr_fase='rpc'` para passar por `trg_tdr_guarda_fase`).
   Rodadas de licitação ficam como estão (histórico); a próxima rodada é uma nova.
2. **Economia do TDR estornada sozinha**: toda `contrato_encerramentos` `economia_contratacao` ativa do TDR vira `revertido`
   ("contrato X cancelado"), porque a base do cálculo (planejado − contratado) deixou de existir.
3. Registro em `tdr_acoes` (`editado`, com o texto "Contrato X cancelado — TDR voltou a Aprovado"; o check da ação não muda) e
   aviso no sino à equipe do TDR (`fn_tdr_avisar`) e à coordenação: "o TDR voltou a Aprovado: contrate de novo ou peça o
   cancelamento do TDR para liberar o valor".
4. O TDR **não** é cancelado sozinho: cancelar exige a cadeia com nota técnica (coordenação → responsável → UNESCO), e o TDR
   pode ser relançado. A partir de `aprovado`, o pedido de cancelamento já funciona e libera o valor pelo caminho existente.

**Onde:** novo gatilho `AFTER UPDATE OF status ON contratos` (`trg_contrato_cancelado_tdr`, SECURITY DEFINER, sem EXECUTE para
cliente). Também precisa liberar a trava de `fn_tcan_validar`/`fn_tcan_salvar`, que hoje olha `t.status = 'contratado'` — passa a
bastar "nenhum contrato fora de cancelado" (com o gatilho, as duas coisas andam juntas, mas a regra fica coerente).

**Tela:** ao escolher "Cancelado" no contrato, a janela avisa antes de salvar: "O TDR X volta a Aprovado; a economia de R$ Y liberada
dele será estornada." Cartão do TDR mostra o contrato cancelado e o selo "Aprovado".

**Testes:** `supabase/tests/contratos/10_cancelar_tdr.sql` (produção em transação desfeita): TDR com 1 contrato cancelado volta a
aprovado; com 2 contratos, cancelar 1 não mexe; economia estornada; contrato com lançamento continua recusado; saldo livre da
atividade antes/depois; pedido de cancelamento do TDR aceito depois.

---

## 3. Parte B — variação cambial do TDR terminado

### B1. Mostrar (sem mudar saldo)

- View **`vw_tdr_variacao_cambial`** (security_invoker): por TDR não cancelado, não `execucao_direta`, com contrato: compromisso US$
  (TDR + excedente), pago US$ (câmbio UNESCO; estimado marcado `usd_estimado = true`), liberado US$, a pagar (R$ e nº),
  `variacao_usd` e `situacao` = `em_execucao` (algum contrato vigente/suspenso/travado) | `aguardando_pagamento` (terminado, com
  a pagar) | `fechado` (terminado, nada a pagar) | `ajustado` (já lançado, B2).
- Relatório novo no grupo Orçamento (**Or5 "Variação cambial dos TDRs"**, FolhaA4) e linha no relatório A4 de saldo da atividade.
- Auditor: `fn_auditoria_orcamento` ganha "Orçamento: variação cambial não lançada" (info por TDR fechado; médio se a soma da
  atividade passar do saldo livre) e "Orçamento: pagamento sem câmbio da UNESCO" (já ajuda a limpar os 5 lançamentos).

### B2. Lançar (muda o saldo — precisa da decisão do dono, item 4)

- Quando o TDR fica `fechado` (último contrato terminal **e** nenhum lançamento a pagar), o banco grava **um** ajuste por TDR:
  - variação **positiva** ⇒ crédito na atividade (`contrato_encerramentos.tipo = 'ajuste_cambial'` → `orcamento_fontes` crédito);
  - variação **negativa** ⇒ débito na atividade (`orcamento_fontes` ajuste negativo do mesmo tipo, ou coluna nova em
    `vw_orcamento_debitos` lendo a tabela de ajustes — a decidir na implementação, o que exigir menos DROP).
  - Imutável; correção = estorno (como o resto do razão). Pagamento corrigido depois ⇒ ajuste complementar.
- `vw_saldo_atividade`, `vw_orcamento_atividade`, `fn_conferir_orcamento` e `fn_orcamento_extrato` passam a contar o ajuste (as
  duas fontes de saldo continuam iguais). `fn_cob_reavaliar` roda depois (crédito pode liberar contrato travado; débito pode deixar
  a atividade em déficit — **não trava nada já contratado**, só aparece como déficit e no auditor).
- Limite de ruído: ignorar |variação| < US$ 1 (mesma regra de "diferença de centavos" do Remanejamento).
- Os checks de `contrato_encerramentos.tipo` e `orcamento_fontes.tipo` exigem DROP CONSTRAINT ⇒ parte em `*_sql_editor.sql`.
- Texto do guia do Remanejamento ("Como funciona") e do Manual atualizados junto.

---

## 4. Decisões para o dono

1. **Parte A**: TDR volta a `aprovado` sozinho e a economia é estornada sozinha — ok? (Alternativa: só avisar e deixar a
   coordenação decidir; o risco é a economia ficar ativa e ser gasta duas vezes.)
2. **Parte B2, sentido**: lançar a variação **nos dois sentidos** (recomendado — o razão passa a refletir o dólar real gasto) ou só a
   positiva (mais simples, mas deixa o razão otimista em ≈ US$ 3.000 e piora com o tempo)?
3. **Parte B2, retroativo**: aplicar aos 9 TDRs já fechados (−US$ 5.080,98 de uma vez, espalhados por 1.1.1, 1.5.5, 2.1.4, 2.1.5 e
   2.1.9) ou só daqui para frente? Recomendo mostrar primeiro (B1), conferir o impacto por atividade e decidir com o relatório na mão.
4. **Automático ou com aprovação?** O lançamento pode nascer sozinho quando o TDR fecha (como a liberação PTAX) ou virar um botão
   "Lançar variação cambial" da coordenação, com justificativa. Recomendo automático para positivo e negativo pequeno, e pedido
   com aprovação acima de um valor (ex.: US$ 2.000).

**Respostas do dono (10/12/2026), todas pela recomendação:**

1. Sim (Parte A feita).
2. **Dois sentidos.**
3. **Retroativo** aos TDRs já fechados, numa regularização única do super_admin com motivo, **depois** de o Financeiro registrar o
   câmbio da UNESCO nos 5 pagamentos que estão sem ele. Impacto conferido em 10/12 (nenhuma atividade fica negativa):

   | Atividade | Variação US$ | Livre hoje | Livre depois |
   |---|---|---|---|
   | 1.1.1 | −569,72 | 25.891,59 | 25.321,87 |
   | 1.5.5 | −2.803,30 | 40.577,93 | 37.774,63 |
   | 2.1.4 | −50,73 | 29.168,65 | 29.117,92 |
   | 2.1.5 | +196,73 | 1.327,47 | 1.524,20 |
   | 2.1.9 | −1.134,35 | 20.230,14 | 19.095,79 |
   | **Total** | **−4.361,37** | | |

   Números já com o câmbio dos 5 pagamentos que estavam sem ele: o comprovante da UNESCO não foi localizado e o dono mandou usar a
   PTAX de venda do dia do pagamento (migração `20261220_cambio_unesco_ptax_5_pagamentos`, observação gravada em cada lançamento).

4. **Automático, com trava em vez de aprovação**: quando o TDR fica `fechado`, o banco confere se todos os pagamentos têm o câmbio
   da UNESCO; se têm, lança e avisa no sino a coordenação, o responsável da atividade e o financeiro; se falta, não lança e cria a
   tarefa "Informar câmbio da UNESCO" para o financeiro (preenchido o câmbio, lança). |variação| < US$ 1 é ignorada. Sem
   aprovação por valor.

**Ordem:** A (feito) → B1 (feito) → 5 câmbios (feito, PTAX do dia) → B2 (regra automática + regularização dos já fechados).

### B1 como ficou (10/12/2026)
- `vw_tdr_variacao_cambial` **não é legível pelo cliente** (lê lançamentos e contratos: quem não vê o Financeiro veria "pago = 0" e
  uma variação errada); a tela lê `fn_tdr_variacao_cambial()` (super_admin ou `relatorios_orcamento`). Só TDR não cancelado, fora
  de execução direta, com pelo menos um contrato não cancelado. `variacao_usd` = null em execução; `variacao_prevista_usd` desconta
  o a pagar pelo US$ estimado (sem ele, a PTAX mais recente). PTAX lida direto de `cotacoes_ptax` (sem `fn_cotacao_usd`, que dá
  erro com cotação parada e derrubaria a view).
- Relatório **Or5 "Variação cambial dos TDRs"** (grupo Orçamento, paisagem; filtros situação e atividade): números, efeito no saldo
  livre por atividade (só fechados), tabela por TDR com contratos e observações. `relatorios.html?rel=Or5` abre direto.
- Auditor (`fn_auditoria_orcamento`): "Orçamento: variação cambial do TDR X fora do saldo" (info; médio se as negativas da atividade
  deixariam o livre negativo) e "Orçamento: pagamento sem câmbio da UNESCO no contrato X" (baixo, um por lançamento). Na Auditoria,
  botões "Ver relatório Or5" e "Abrir lançamento".
- A linha no relatório A4 de saldo da atividade ficou para a B2 (quando o ajuste existir, a linha mostra o lançado).

### B2 como ficou (10/12/2026)
- Tabela **`tdr_ajustes_cambiais`** (sem policy nem grant; imutável: só vira `revertido` e, num recálculo, ganha `substituido_por`;
  um ativo por TDR). Não usa `contrato_encerramentos` nem `orcamento_fontes` (os checks pediriam DROP e o encerramento tem gatilhos
  de PTAX e aprovação que não servem aqui).
- O ajuste entra **no débito** do razão: `vw_orcamento_debitos.debito_usd` = … − variação (coluna `variacao_cambial_usd`). Daí chega
  às fontes (PEPS), `fn_cob_livre`, trava de TDR, `fn_rem_validar` e extrato (linha `variacao_cambial`). O painel faz a mesma conta:
  `vw_saldo_atividade.comprometido_usd` = TDRs + excedente − variação; `saldo_livre_usd` = … + variação (coluna `variacao_cambial_usd`).
  Razão e painel continuam iguais (`fn_conferir_orcamento` sem falha; extrato fecha).
- Regra única `fn_tdr_ajuste_cambial_avaliar(tdr)` (sem EXECUTE para cliente), chamada por gatilhos **deferidos** (rodam no fim da
  transação, depois de todo o encerramento) em contratos, lançamentos, liberações, coberturas e TDRs: fechado e com todos os câmbios
  ⇒ lança (|variação| ≥ US$ 1) ou recalcula (revertido + novo); fechado sem câmbio da UNESCO ⇒ não lança e abre a tarefa
  "Informar câmbio da UNESCO" para o Financeiro (`entidade_tipo='tdr_ajuste_cambial'`), concluída sozinha quando o câmbio chega;
  deixou de estar fechado ⇒ reverte. Aviso no sino (coordenação, responsáveis da atividade, Financeiro; link Or5), depois
  `fn_cob_reavaliar`. Erro na regra não desfaz a ação de quem trabalhou: vira aviso e o auditor aponta o TDR "fora do saldo".
- Regularização: `fn_tdr_ajuste_cambial_regularizar(motivo)` (super_admin ou SQL Editor; motivo ≥ 20) lança os fechados sem ajuste,
  com um aviso só no sino. Testada em transação desfeita: 9 TDRs, −US$ 4.361,37. **Executada em 10/12/2026** com o ok do dono: 9 TDRs, −US$ 4.361,37.
- `_sql_editor`: tipo de sino `tdr_ajuste_cambial` (antes dele, o aviso sai como `tdr_aprovado`) e gatilhos de remoção de contrato e
  lançamento.
- Telas: Or5 mostra "Fechado · no saldo" / "fora do saldo", "Já no saldo" por atividade e a data do lançamento; A4 de saldo da
  atividade, Visão Geral e extrato mostram a linha da variação. Guia do Remanejamento e Manual atualizados.
  Testes: `supabase/tests/contratos/20_ajuste_cambial.sql`.

---

## 5. Fora do escopo, visto na análise

- **TDR 2.1.9-005** está `em_licitacao` com o contrato 4500575461 já **rescindido** — o TDR nunca passou a `contratado`
  (o contrato entrou durante a licitação). O razão está certo (o TDR está comprometido e a liberação entrou), mas a fase está
  errada e a rodada de licitação deve estar aberta. Corrigir à parte (registrar a contratação ou corrigir a rodada). **Corrigido em 10/12/2026** a pedido do dono: contratação registrada por `fn_tdr_mudar_fase` (data 21/10/2026, início do contrato; motivo no `tdr_acoes`); a rodada 1 fechou como "com propostas".
- Indenização do distrato fica sem US$ até o pagamento; o "a pagar em US$" do painel não a conta nesse intervalo. Pode usar a PTAX
  do dia como estimativa (`usd_estimado`), igual aos demais lançamentos a pagar.
