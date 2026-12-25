# DIMA · Plataforma de Gestão UNESCO
**Projeto 218BRA2001 · SEMA/AC · Fundo Brasil-ONU**

Este arquivo é lido automaticamente pelo Claude Code a cada sessão. Contém o schema real do banco, padrões de código e convenções do projeto — consulte antes de escrever qualquer SQL ou JS.

---

## Continuidade entre contas e dispositivos (ler primeiro)

Este projeto é trabalhado com **duas contas do Claude** e em **quatro dispositivos** (Windows de casa, computador da
SEMA, Mac e iPhone/sessões na nuvem). Cada computador tem a **sua cópia**; o GitHub tem a oficial. A conversa não passa
de uma sessão para outra: o que vale é o que está no repositório.

**Regras de sincronização — o Claude segue sem o usuário precisar pedir:**
1. **Ao começar a sessão**: o aviso automático `.claude/hooks/sincronia.sh` diz se há novidades no GitHub ou trabalho
   local não enviado. Antes de qualquer outra tarefa: `git pull --rebase` (se houver alterações locais, `git stash` antes
   e `git stash pop` depois) e ler o `PROGRESSO.md`. Se houver commit ou alteração local sem enviar, contar ao usuário.
2. **Ao terminar cada tarefa**: lembrar o usuário de salvar e oferecer commit + push. Trabalho não enviado fica preso
   neste computador e os outros não o veem.
3. **Quando o usuário pedir "salva o progresso"** (ou avisar que os tokens estão acabando): atualizar o `PROGRESSO.md`
   (feito, pela metade, próximo passo, decisões, o que já foi aplicado no banco ou publicado), depois commit e push na `main`.
4. **Nunca encerrar uma sessão com trabalho sem push sem avisar o usuário.**

Regras e decisões permanentes vão para este `CLAUDE.md`. O `PROGRESSO.md` é o diário curto da passagem de bastão.

---

## Autoria e direitos autorais (⚠️ nunca remover)

**Plataforma Inteligente de Gestão de Projetos** · Concepção e Desenvolvimento: **Erisson Cameli Santiago** ·
© 2025–2026, todos os direitos reservados (`LICENSE` proprietária; terceiros em `NOTICE`).
- **Fonte única = `js/autoria.js`** (`DimaAutoria`): nome, papel, contato e anos ficam no **código**, nunca em
  `configuracoes_sistema` (admin não apaga pela tela). Estilo em `css/autoria.css` (prefixo `aut-`, tokens nos dois temas).
- Onde aparece: rodapé do menu lateral (`layout.js` → `rodapeMenu()`, botão "Sobre o sistema"), tela de entrada, app de campo
  (Configurações), página do Pulso, rodapé de **todo** relatório A4 (`FolhaA4` → `DimaAutoria.linha()`), `<meta name="author">`
  em toda página e assinatura no console. Elemento com `data-dima-autoria` (ou `="sobre"`) recebe o crédito sozinho.
- Página nova: `<meta name="author" content="Erisson Cameli Santiago">` e `<script src="../js/autoria.js">` **antes** de
  `logos.js`/`layout.js`. Biblioteca de terceiros nova: entra no `NOTICE` **e** em `TERCEIROS` de `js/autoria.js`.
- **Telefone só na janela "Sobre" e no `LICENSE`** — nunca nos relatórios A4 nem nos rodapés (`linha()` não leva contato).
- `site-publico/` é obra de outro autor: não pôr o crédito nem o cabeçalho de copyright lá. SIGUC-AC é do **mesmo autor**
  (guia e PIN vindos de lá estão na seção 4 do `NOTICE`, não entre os terceiros).

---

## Nome do programa em texto que sai para fora (⚠️ nunca escrever "Projeto DIMA")
- "DIMA" é só o nome interno do repositório e do código (`dima_*`, `@dima-plataforma`). E-mail, tela, relatório, planilha e
  documento gerado falam em **Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá** (pedido do dono, 02/12/2026).
- Edge Functions: **fonte única `supabase/functions/_shared/projeto.ts`** — `PROGRAMA` (nome completo, corpo e rodapé), `PROGRAMA_CURTO`
  ("Programa Resiliência APAs", remetente), `PREFIXO` (assunto `[Resiliência APAs] …`), `PLATAFORMA` ("plataforma de gestão do Programa"),
  `REMETENTE`, `ASSINATURA`. Nunca escrever o nome à mão numa função.
- Sistema = "Plataforma Inteligente de Gestão de Projetos" (autoria) ou, em frase, "plataforma de gestão do Programa".
- Não mudam (quebrariam algo): `UID …@dima-plataforma` do convite de agenda (mudar duplica as reuniões nas agendas), `api: 'DIMA'` da API
  (contrato; mudar = `/v2`). O `receber-email-tarefa` e o `tituloDoAssunto` aceitam o assunto antigo ("Projeto DIMA —") e o novo.

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Frontend | HTML5 + CSS3 + JavaScript puro (sem frameworks) |
| Backend / Banco | Supabase (PostgreSQL + Auth + RLS + Edge Functions) |
| Edge Functions | Deno + TypeScript (`npm:@anthropic-ai/sdk`, `npm:@supabase/supabase-js`) |
| IA | Claude (`claude-sonnet-4-5` ou `claude-sonnet-4-6`) via Anthropic SDK |
| Hospedagem | Vercel (deploy a partir da branch `main`) |
| Project ID Supabase | `wfymnmlinonvdqfucjya` (Projeto-SEMA-UNESCO) |

---

## Fluxo de Deploy

- **Sempre** commitar e fazer `push` direto na `main` — sem branches, sem PRs
- O aviso do GitHub "Bypassed rule violations… Changes must be made through a pull request" é esperado: o push direto
  na `main` está autorizado pelo dono do repositório (09/11/2026). Antes do push, `git fetch` + rebase se a `main` andou.
- Edge Functions: deploy via MCP `deploy_edge_function` com `project_id: wfymnmlinonvdqfucjya`
- Migrações SQL: aplicar via MCP `apply_migration`

---

## Padrões de Código Frontend

### Estrutura de página (OBRIGATÓRIO)
Todo HTML de página usa `<div id="app"></div>` e injeta conteúdo via JS:

```html
<!-- pages/exemplo.html -->
<div id="app"></div>
<script src="../js/config.js"></script>
<script src="../js/layout.js"></script>
<script src="../js/exemplo.js"></script>
```

```javascript
// js/exemplo.js — padrão IIFE
;(async function () {
  const usuario = await carregarUsuario()
  if (!usuario) { window.location.href = '../index.html'; return }

  const html = '<div class="fade-in">... conteúdo ...</div>'

  document.getElementById('app').innerHTML =
    gerarLayout('Título da Página', 'chave-nav') + html + '</div></div></div>'

  carregarLogosSidebar()
})()
```

### Helpers globais disponíveis (definidos em `config.js`)
- `db` — instância do Supabase client
- `appState` — `{ usuario, perfil, idioma }`
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- `toast(msg, tipo)` — tipos: `'success' | 'error' | 'warning' | 'info'`
- `esc(str)` — escapa HTML
- `formatBRL(valor)` — formata número em R$
- `carregarUsuario()` — carrega sessão e preenche `appState`

### Helpers de layout (definidos em `layout.js`)
- `gerarLayout(titulo, navId)` — retorna HTML da sidebar + topbar
- `carregarLogosSidebar()` — carrega logos/avatares após injeção no DOM
- **Sempre** fechar com `+ '</div></div></div>'` após o conteúdo

### Chamar Edge Function
```javascript
const { data: { session } } = await db.auth.getSession()
const res = await fetch(SUPABASE_URL + '/functions/v1/nome-da-funcao', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + (session?.access_token || ''),
    'apikey': SUPABASE_ANON_KEY,
  },
  body: JSON.stringify({ ... }),
})
```

### Navegação (`layout.js` — `navGroups`)
Grupos: `'Projeto'`, `'Execução'`, `'Apoio'`
Cada item: `{ id, icone, href, perfis: [...] }`
IDs usados: `dashboard`, `atividades`, `tdrs`, `remanejamentos`, `contratos`, `fornecedores`, `financeiro`, `patrimonio`, `produtos`, `acervo`, `diagnostico`, `viagens`, `mapa`, `beneficiarios`, `auditoria`, `pulso`, `integracoes`
Tradução do nav em `config.js` → objeto `nav` dentro de cada idioma.

---

## Schema do Banco de Dados

> **REGRA CRÍTICA**: Nunca assuma nomes de colunas. Use os nomes exatos abaixo.

### Enums (tipos PostgreSQL definidos no projeto)

| Enum | Valores |
|------|---------|
| `status_contrato` | `vigente`, `encerrado`, `rescindido` (distrato; terminal, só pela aprovação), `suspenso`, `aguardando_cobertura` (só o sistema põe/tira), `cancelado` (terminal) |
| `status_tdr` | `rascunho`, `revisao_interna`, `ajustes`, `enviado_unesco`, `retorno_unesco`, `aprovado`, `cancelado`, `submetido`, `pendente_correcao`, `em_avaliacao`, `em_revisao_unesco`, `em_licitacao`, `contratado` |
| `status_produto` | `submetido`, `em_revisao`, `aprovado_tecnico`, `aprovado_coordenacao`, `aprovado_diretoria`, `recusado` |
| `situacao_financeiro` | `pago`, `a_pagar`, `cancelado` |
| `fase_atividade` | `A_INICIAR`, `ELABORACAO`, `LICITACAO`, `ELABORADO`, `CONTRATADO`, `CONCLUIDO` |
| `perfil_usuario` | `super_admin`, `coordenacao`, `tecnico`, `financeiro`, `consultor_externo`, `visualizador` |
| `tipo_tdr` | `PF`, `PJ` |
| `tipo_produto` | `relatorio_tecnico`, `produto_fisico`, `evento_capacitacao`, `servico_executado` |
| `nivel_risco` | `muito_alto`, `alto`, `medio`, `baixo` |
| `idioma` | `pt`, `en`, `es` |

### Tabela: `contratos`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `numero` | varchar NOT NULL | número do contrato |
| `tdr_id` | uuid FK → `tdrs.id` | pode ser NULL |
| `fornecedor_id` | uuid FK → `fornecedores.id` | NOT NULL |
| `atividade_id` | uuid FK → `atividades.id` | pode ser NULL |
| `objeto_pt` / `objeto_en` | text | |
| `tipo` | varchar | |
| `valor_total_brl` | numeric | ⚠️ não é `valor_brl` |
| `valor_utilizado_brl` | numeric | |
| `valor_comprometido_brl` | numeric | |
| `saldo_brl` | numeric | |
| `dt_inicio` / `dt_fim` | date | |
| `status` | `status_contrato` | `vigente \| encerrado \| suspenso` |
| `criado_em` / `atualizado_em` | timestamptz | |

### Tabela: `tdrs`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `atividade_id` | uuid FK → `atividades.id` | NOT NULL |
| `numero` | varchar NOT NULL | |
| `tipo` | `tipo_tdr` | `PF \| PJ` |
| `status` | `status_tdr` | fluxo: …→`aprovado`→`em_licitacao`→`contratado` |
| `fornecedor_id` | uuid FK → `fornecedores.id` | |
| `valor_brl` / `valor_usd` | numeric | |
| `modalidade_licitacao` | text | preenchido na fase `em_licitacao` |
| `numero_processo` | text | nº processo licitatório (`em_licitacao`) |
| `dt_licitacao` | date | data de abertura da licitação |
| `dt_contratacao` | date | preenchido na fase `contratado` |
| `arquivo_url` / `arquivo_nome` | text | |
| `criado_em` / `atualizado_em` | timestamptz | |

**Relacionamento TDR ↔ Contrato**: `contratos.tdr_id → tdrs.id` (FK direta)
```sql
-- Contratos vigentes SEM TDR aprovado:
SELECT c.id, c.numero
FROM contratos c
LEFT JOIN tdrs t ON t.id = c.tdr_id
WHERE c.status = 'vigente'
  AND (c.tdr_id IS NULL OR t.status NOT IN ('aprovado','em_licitacao','contratado'))
```
> ⚠️ `aprovado`, `em_licitacao` e `contratado` são todas fases **pós-aprovação**. Ao filtrar "TDR aprovado", considere as três (ver `FASES_POS_APROVACAO` em `tdrs.html`).

### Tabela: `atividades`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `codigo` | varchar NOT NULL | ex: `AT-001` |
| `nome_pt` / `nome_en` / `nome_es` | text | |
| `fase` | `fase_atividade` | |
| `orcamento_usd` | numeric | |
| `resultado_id` | uuid FK → `resultados.id` | |
| `responsavel_id` | uuid FK → `usuarios.id` | |
| `ativo` | boolean | |
| `criado_em` / `atualizado_em` | timestamptz | |
> ⚠️ **NÃO existe** `contratos.atividades` (array). O vínculo é `contratos.atividade_id` (FK uuid).

### Tabela: `execucao_financeira`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `atividade_id` | uuid FK | NOT NULL |
| `contrato_id` | uuid FK → `contratos.id` | pode ser NULL |
| `fornecedor_id` | uuid FK | |
| `descricao` | text | |
| `numero_nf` | text | |
| `valor_brl` | numeric NOT NULL | |
| `valor_usd` | numeric | |
| `situacao` | `situacao_financeiro` | `pago \| a_pagar \| cancelado` |
| `comprovante_url` | text | |
| `dt_vencimento` / `dt_pagamento` | date | |
| `criado_em` / `atualizado_em` | timestamptz | |

### Tabela: `fornecedores`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `codigo_interno` | integer serial | ⚠️ não é `codigo` |
| `nome` | text NOT NULL | ⚠️ não é `nome_razao_social` |
| `tipo` | varchar | `PF` ou `PJ` |
| `cpf_cnpj` | varchar | |
| `ativo` | boolean | |
> ⚠️ **NÃO existe** `status_homologacao` nem `nome_razao_social` nesta tabela.

### Tabela: `contratos_produtos`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `contrato_id` | uuid FK → `contratos.id` | NOT NULL |
| `numero_produto` | integer | |
| `descricao` | text NOT NULL | |
| `valor_brl` | numeric | |
| `situacao` | text | `pendente \| ...` |
| `arquivo_entrega_url` | text | |
| `pct_aprovado` | numeric | |
| `valor_aprovado` | numeric | |
> ⚠️ Tabela de produtos de contrato é `contratos_produtos`, **não** `produtos_entregas`.
> Tabela separada `produtos_entregues` existe mas é diferente (produtos entregues finais).

### Tabela: `viagem_protocolos`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `numero` | varchar | |
| `objetivo` | text NOT NULL | ⚠️ não é `motivo` |
| `destino_principal` | varchar | ⚠️ não é `destino` |
| `dt_saida` / `dt_retorno` | date | ⚠️ não é `data_inicio/data_fim` |
| `situacao` | varchar | `solicitado \| aprovado \| rejeitado \| concluido \| cancelado` |
| `atividade_id` | uuid FK | |
| `criado_em` / `atualizado_em` | timestamptz | |

### Saldo por atividade e liberação de economia (⚠️ ler antes de mexer em saldo)

**`vw_saldo_atividade` é a fonte da verdade do saldo** (dashboard/Visão Geral). Fórmula:
```
saldo_livre_usd = orcamento_usd
                − Σ(tdrs.valor_usd de TDRs não-cancelados)      -- COMPROMETIDO = valor PLANEJADO do TDR
                − Σ(contrato_coberturas.delta_usd)              -- + contrato ACIMA do TDR (rem_08, coluna excedente_contrato_usd)
                + Σ(contrato_encerramentos.valor_liberado_usd)  -- só linhas com status='ativo'
                + Σ(tdr_ajustes_cambiais.variacao_usd)          -- variação cambial dos TDRs fechados, status='ativo' (B2)
```
> ⚠️ Comprometido usa o valor **planejado** do TDR, **não** o valor do contrato — salvo o que o contrato passar do
> TDR, que entra como excedente (`comprometido_usd` = TDRs + excedente). A economia entre planejado e contratado
> fica **reservada por padrão** até ser liberada. Painel e razão (`vw_orcamento_atividade.saldo_usd`) dão o mesmo
> saldo; só divergem por execução direta acima da reserva ou pagamento de contrato sem TDR (conferido em
> `fn_conferir_orcamento`). A view não é auto-atualizável (join lateral) e só tem SELECT.

**`contrato_encerramentos`** — tabela-razão única de liberação de saldo (imutável; estorno = mudança de status, nunca DELETE):
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `contrato_id` | uuid FK → `contratos.id` | NOT NULL |
| `tdr_id` | uuid FK → `tdrs.id` | preenchido só em `economia_contratacao` |
| `atividade_id` | uuid FK | |
| `tipo` | text | `encerramento_contrato \| economia_contratacao` |
| `valor_liberado_brl` / `valor_liberado_usd` | numeric | |
| `motivo` | text NOT NULL | |
| `produtos_afetados` | jsonb NOT NULL | `[]` quando não há produtos |
| `status` | text | `ativo \| revertido` (a view só soma `ativo`) |
| `autorizado_por` / `revertido_por` | uuid FK → `usuarios.id` | |
| `criado_em` / `revertido_em` | timestamptz | |

- **`encerramento_contrato`**: encerra contrato com produtos pendentes, cancela produtos, libera o não-executado. Nasce só pela aprovação do pedido (ver "Aprovação do encerramento").
- **Termo de encerramento** (migração `20261012_encerramento_documento` + `_sql_editor`): PDF em `contrato_encerramento_documentos`
  (só inclusão; termo corrigido = novo anexo; SHA-256 do navegador), arquivo em `contratos-docs/encerramentos/<contrato_id>/…`,
  gravado só por `fn_encerramento_anexar_documento` (super_admin/coordenação; confere o arquivo em `storage.objects`). Todo
  `encerramento_contrato` novo cria a tarefa "Anexar termo de encerramento" (`trg_encerramento_tarefa`, `tarefas.entidade_tipo =
  'contrato_encerramento'`, responsável = quem encerrou, prazo 15 dias, ligada à atividade e ao TDR); anexar o termo conclui a
  tarefa. Tela: quadro "Encerramento" na aba Detalhes e documentos (`blocoEncerramento`) e campo opcional na janela de encerrar.
- **Aprovação do encerramento** (migração `20261013_encerramento_aprovacao`): `encerramento_contrato` **não** nasce mais pelo
  navegador. Quem administra o contrato (super_admin/coordenação/financeiro) faz um **pedido** (`fn_encp_pedir`, tabela
  `contrato_encerramento_pedidos`: produtos a cancelar, valor, justificativa, termo opcional); exige **responsável ativo** na
  atividade (`SEM_RESPONSAVEL`) e alguém além de quem pediu para aprovar. Aprova o **responsável ou substituto** ativo da
  atividade, nunca quem pediu, **com a senha** (Edge Function `assinar-remanejamento`, `acao:'decidir_encerramento'` →
  `fn_encp_decidir`, só service_role; hash `fn_encp_hash` = pedido + contrato + produtos ao vivo). Aprovar efetiva tudo
  (contrato `encerrado`, produtos cancelados, liberação com PTAX, termo do pedido anexado, tarefa do termo para quem pediu);
  devolver exige parecer. Tarefa "Aprovar encerramento" para os aprovadores (`entidade_tipo='contrato_encerramento_pedido'`),
  fechada pelo sistema. Travas: contrato com produto em aberto só vira `encerrado` pela aprovação
  (`trg_contrato_guarda_encerramento`, chave `dima.encerramento='efetivar'`) e `trg_encerramento_so_aprovado` recusa insert
  direto. **Encerramento automático**: contrato `vigente` com utilizado ≥ total, nenhum produto fora de pago/cancelado e nada
  a pagar vira `encerrado` sozinho (`fn_contrato_auto_encerrar`, triggers em `contratos.valor_utilizado_brl` e produto `pago`).
  Tela: quadro "Pedido de encerramento" e botão "Pedir encerramento" na aba Detalhes (`blocoPedidoEncerramento`), janela
  `#modal-encp`; sino leva a `contratos.html?contrato=<id>`.
- **Rescisão por distrato com indenização** (migrações `20261124_contrato_rescisao*`): o pedido de encerramento ganha a
  **forma** (`contrato_encerramento_pedidos.forma` = `concluido | distrato | distrato_sem_indenizacao`). Distrato exige o
  Termo de Distrato em PDF (só super_admin/coordenação anexam ⇒ só eles pedem distrato) e, com indenização, o valor
  (`indenizacao_brl`, 0 < ind ≤ não executado; vem do "Total Termination Indemnity Payable" da calculadora da UNESCO).
  **Liberado = não executado − indenização** (`valor_nao_executado_brl` guarda o bruto); só o líquido vai ao razão.
  Aprovar distrato põe o contrato em **`rescindido`** (enum novo; terminal — `trg_contrato_guarda_encerramento` recusa entrar
  ou sair dele fora de `dima.encerramento='efetivar'`) e cria, por `fn_rescisao_lancar_indenizacao` (sem EXECUTE para cliente),
  o lançamento **a pagar** da indenização em `execucao_financeira` ligado ao contrato (sem `numero_produto`), avisando o
  financeiro no sino. O US$ dela é o **câmbio da UNESCO** gravado no pagamento (fluxo normal do Financeiro).
  `contrato_encerramentos.forma/indenizacao_brl/indenizacao_lancamento_id` (imutáveis). Conferência: `vw_contrato_rescisoes`
  (valor = pago dos produtos + indenização + liberado; `diferenca_brl`) e dois itens em `fn_auditoria_orcamento` (distrato sem
  lançamento/lançamento cancelado; conta que não fecha). `fn_encp_pedir` tem duas assinaturas: a nova (6 parâmetros, sem padrão)
  e a antiga de 4, que é atalho para `concluido`. Tela: escolha da forma na janela `#modal-encerramento`
  (`mudarFormaEnc`/`recalcLiberado`), linhas de indenização no pedido (`linhasValorPedido`) e no quadro do encerramento
  (`blocoIndenizacao`, com a conta do contrato). `rescindido` é rótulo em Contratos, Fornecedores e Relatórios (Or3 mostra a
  indenização). **Regularizado assim**: contrato 4500563116 (liberação de R$ 57.000 estornada; nova de R$ 54.043,57 com a
  cotação original; indenização R$ 2.956,43 a pagar; tarefa "Anexar termo" para o super_admin).
- **`economia_contratacao`**: libera a economia planejado−firmado de um TDR contratado. UI: aba Financeiro do modal em `pages/tdrs.html` → `painelEconomiaTDR`. Usa RPCs (restritas a `super_admin`/`coordenacao`):
  - `fn_liberar_economia_tdr(p_tdr_id uuid, p_justificativa text, p_taxa numeric)` — calcula economia = `tdrs.valor_brl − Σ contratos.valor_total_brl` (contrato cancelado não conta, desde 10/12/2026), grava a liberação e loga em `tdr_acoes`.
  - `fn_estornar_economia_tdr(p_encerramento_id uuid, p_motivo text)` — marca `status='revertido'` (só `tipo='economia_contratacao'`).
- **Contrato cancelado devolve o TDR** (migração `20261219_contrato_cancelado_tdr` + `_sql_editor` do gatilho de remoção; plano em
  `docs/contratos/plano-cancelamento-e-cambio.md`, Parte A; testes `supabase/tests/contratos/10_cancelar_tdr.sql` (produção em transação desfeita)
  e `node tests/contratos-cancelar/conferir.js`): cancelar só vale para contrato **sem lançamento** (com lançamento = pedir encerramento) e devolve
  só o excedente. Quando o TDR `contratado` fica sem nenhum contrato fora de `cancelado` (cancelado, desligado do TDR ou removido),
  `trg_contrato_cancelado_tdr` → `fn_tdr_reabrir_sem_contrato` (sem EXECUTE para cliente) põe o TDR em **`aprovado`** (data de contratação e
  licitação limpas, chave `dima.tdr_fase`), **estorna a economia** `economia_contratacao` ativa do TDR, grava `tdr_acoes` e avisa a equipe e a
  coordenação (sino `tdr_aprovado`). O valor do TDR segue comprometido: daí a coordenação contrata de novo ou pede o cancelamento do TDR, que libera.
  `MODELO_PENDENTE` não trava TDR que **volta** a aprovado (vindo da licitação ou da contratação). Tela: janela `#modal-ctcanc` em Contratos
  (`abrirCancContrato`) explica antes de salvar o que acontece com o TDR e a economia.
- **Variação cambial do TDR** (plano `docs/contratos/plano-cancelamento-e-cambio.md`, Parte B; B1 e B2 no ar em 10/12/2026, migrações
  `20261220_tdr_variacao_cambial` e `20261221_tdr_ajuste_cambial` + `_sql_editor`): variação = (US$ do TDR + excedente) − US$ pago (câmbio
  UNESCO) − US$ liberado. `vw_tdr_variacao_cambial` (sem leitura pelo cliente) → tela por `fn_tdr_variacao_cambial()` (super_admin ou
  `relatorios_orcamento`); relatório **Or5**. **Lançada no saldo** quando o TDR fecha (contratos terminais, nada a pagar, todos com câmbio
  da UNESCO), por `fn_tdr_ajuste_cambial_avaliar` em gatilhos **deferidos**: grava `tdr_ajustes_cambiais` (imutável, um ativo por TDR,
  recálculo = revertido + novo; |var| < US$ 1 não lança) e entra no **débito** (`vw_orcamento_debitos.debito_usd` − variação) e no painel
  (`vw_saldo_atividade.comprometido_usd` = TDRs + excedente − variação; coluna `variacao_cambial_usd` nas duas). Sem câmbio da UNESCO ⇒
  tarefa "Informar câmbio da UNESCO" para o Financeiro. Regularização dos já fechados = `fn_tdr_ajuste_cambial_regularizar(motivo)`
  (super_admin). JS que remonta o saldo (`relatorio-saldo-atividade.js`, firmado da Visão Geral) desconta `variacao_cambial_usd`.
- O relatório A4 `js/relatorio-saldo-atividade.js` espelha a view; é alimentado por `pages/relatorios.html` e `pages/dashboard.html`, que embedam `encerramentos:contrato_encerramentos(...)` na atividade.

### Razão orçamentário e remanejamento (⚠️ ler antes de mexer em orçamento)

Especificação completa: `docs/remanejamento/plano.md`. Fases 0–7 em produção (03/10/2026: razão, PTAX, cadeia, cobertura, estorno, relatórios e auditor);
tela em `pages/remanejamentos.html` + `js/remanejamentos.js` (nav `remanejamentos`, grupo Planejamento, todos os
perfis — signatários podem ter qualquer perfil). Plano completo implementado.
- **Tela**: abas Saldos por resultado (procedência por fonte), Pedidos (fila "aguardando minha análise"),
  Novo pedido (coordenação/super_admin; escolhe as fontes que cedem) e Signatários (super_admin designa).
  A tela não decide nada: assinar = `fetch` à Edge Function com a senha; a fila "minha vez" é só exibição.
  Aba **Como funciona** + botões **"?"** (`js/remanejamentos-ajuda.js`: `REM_AJUDA` verbetes, `remQ('chave')` botão,
  `remGuiaHTML()` guia + perguntas frequentes). Regra mudou no banco ⇒ atualizar o texto do guia junto.
- **Visual da tela**: design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor Claro/Escuro
  no topo) e componentes em `css/remanejamentos.css` (prefixos `rm-`/`rg-`; `badge-*` tematizados lá). Sem `<style>` próprio;
  ícones SVG por `rmIc()`, sem emoji. Números do topo (`remKpis`): remanejável, reservado, déficit, contratos travados; o
  orçamento vigente total fica na linha de total da tabela. Barra comprometido × vigente por atividade (`remBarra`).
  **Déficit abaixo de US$ 1 (`RM_CENTAVOS`) = "diferença de centavos"** em cinza, sem selo vermelho nem contagem no topo
  (o banco segue igual). Abre na aba **Pedidos** quando há pedido aguardando a pessoa. Janelas (pedido, assinatura, ajuda
  "?") com classe **`rm-ov`** (no seletor de escopo de `diagnostico-mesa.css`) e pilha `rmAbrir`/`rmFechar` (Esc fecha a de
  cima, Tab preso, foco volta).

- **Resultado da atividade ≠ 1º número do código** (migração `20261207_atividades_resultado_plano`, pela planilha "Plano de
  orçamento detalhado"; 3 resultados + Componente de Gestão = R4): R1 = 1.1.1–1.4.1; **R2 = 1.5.x, 1.6.1–1.6.3 e 2.1.8**;
  **R3 = 2.1.1–2.1.7**; **R4 = 1.6.4 (auditoria) e 2.1.9 (especialista em gênero)**. Os códigos não mudaram (estão nos nºs de TDR e
  contratos): agrupar por resultado sempre por `atividades.resultado_id`, nunca pelo código. `resultados.orcamento_usd/ano1_usd/ano2_usd`
  = cache da soma das atividades ativas (`trg_atividade_resultado_soma` → `fn_resultado_recalcular`), não editar à mão.
- **`atividades.orcamento_usd` é cache** de Σ `orcamento_fontes` orçamentárias. UPDATE direto é
  recusado para todos, inclusive super_admin (`trg_atividade_guarda_orcamento`, `ORCAMENTO_PROTEGIDO`).
  Só o razão grava (chave `dima.razao_orcamento` + `pg_trigger_depth() > 1`). `orcamento_original_usd`
  = dotação congelada. Nunca reabrir o campo no modal de `atividades.html`.
- **`orcamento_fontes`** (imutável): crédito = linha sem `ajusta_fonte_id` (dotacao_original,
  revisao_orcamentaria, economia_contratacao, encerramento_contrato, remanejamento_recebido);
  ajuste/estorno/cessão aponta para o crédito. Correção = estorno, nunca UPDATE/DELETE. Escrita só por
  função SECURITY DEFINER (sem policy de escrita para o cliente — não criar).
- `contrato_encerramentos` entra no razão por trigger; valores imutáveis, sem DELETE, `revertido` não volta.
  **US$ da liberação = R$ ÷ PTAX do dia**, calculado no banco (`trg_encerramento_ptax`, rem_09) para economia e
  encerramento feitos por usuário; o USD enviado pela tela é ignorado; `cotacao`/`cotacao_data` gravadas.
  `p_taxa` de `fn_liberar_economia_tdr` ficou sem efeito (a tela manda `null`).
- **Débito** (`vw_orcamento_debitos`) = TDRs não cancelados + max(reserva de TDRs `execucao_direta`,
  despesas sem contrato) + pagamentos de contrato sem TDR. Viagens (diárias/passagens) são execução
  direta UNESCO: consomem o TDR guarda-chuva (2.1.7-001/002), não são débito extra.
- **Procedência**: `vw_orcamento_fontes_saldo` aplica PEPS (dotação primeiro, depois por `criado_em`) e
  dá o disponível de cada fonte. Resumo em `vw_orcamento_atividade`. `orcamento_eventos` = extrato de TDR.
- `fn_conferir_orcamento()` (super_admin/coordenação/financeiro): toda linha não `info_*` deve ter `ok`.
- Views de saldo são **somente leitura**: `vw_saldo_atividade` tinha GRANT de escrita e, por ser
  auto-atualizável com dono postgres, deixava qualquer logado alterar atividade ignorando RLS.
- **Cotação oficial = PTAX** em `cotacoes_ptax` (imutável, 1 linha por dia útil desde 02/01/2025),
  gravada só pela Edge Function `cotacao-ptax` (cron `cotacao-ptax-diaria`, dias úteis 17:20/22:20 UTC).
  Consultar com `fn_cotacao_usd(data)`: devolve a PTAX da data ou do último dia útil e a data usada;
  erro `COTACAO_DESATUALIZADA` se a última tiver mais de 7 dias (cron parado).
  ⚠️ **`cotacoes_usd` é outra tabela** (AwesomeAPI, cotação de referência gravada pelo financeiro e lida
  por viagens/dashboard/relatórios) — não serve para converter contrato e não deve ser alterada pelo razão.
- **Pedido de remanejamento** (`remanejamentos` → `remanejamento_itens` (− origem/+ destino, Σ = 0) →
  `remanejamento_alocacoes` (de QUAL fonte sai cada centavo)). Rascunho só por `fn_rem_salvar` (coordenação);
  tudo o mais por `fn_rem_assinar`, que **só tem EXECUTE para service_role** e é chamada pela Edge Function
  `assinar-remanejamento` depois de **reconfirmar a senha de login no servidor** (5 erros/30 min ⇒ bloqueio).
  Nunca dar EXECUTE de `fn_rem_assinar` a `authenticated` nem verificar senha no navegador.
- **Rascunho de outra pessoa** (migração `20261013_rascunho_aviso_titular`): só o titular `coordenacao_solicitante` envia
  o pedido (remanejamento ou cancelamento de TDR). Rascunho criado por outro (ex.: super_admin) avisa o titular no sino quando fica
  completo (`trg_rem_rascunho_aviso`/`trg_tcan_rascunho_aviso`, 1 aviso por versão, tipos `*_analisar`); a tela mostra "aguardando
  envio por <titular>" (`remAvisoEnvio`).
- **Cadeia sequencial por pessoa, sem substituto**: 1 titular `coordenacao_solicitante` → 2 responsável
  (`atividade_responsaveis.papel='responsavel'`, não substituto) de cada origem → 3 `unesco_financeiro` →
  4 `diretor` → 5 `secretario` ⇒ efetiva. Titulares em `rem_cargo_titulares` (vigência + ato; um por cargo,
  uma pessoa por cargo), designados só por `fn_rem_designar_titular` (super_admin). Aprovar avisa SÓ o próximo;
  devolver volta UMA etapa, reabre a assinatura dela e avisa SÓ o anterior; só o solicitante edita (nova
  versão invalida todas as assinaturas). Mesma pessoa não aprova duas etapas (exceto liberar 2 origens).
- Assinatura grava o `fn_rem_hash` (SHA-256 do pedido) que a pessoa viu; documento mudou ⇒ `DOCUMENTO_ALTERADO`.
  Pedido em aprovação **reserva** as fontes (`vw_orcamento_fontes_saldo.reservado_usd/livre_usd`); efetivação
  revalida sob `FOR UPDATE` e lança `remanejamento_cedido` (−) e `remanejamento_recebido` (+, `fonte_origem_id`).
  Assinaturas/etapas/histórico imutáveis; pedido não se apaga (cancelar). `vw_remanejamento_assinaturas` = sem IP.
- **Rascunho nunca apaga**: `fn_rem_salvar` marca o que sai com `remanejamento_itens/alocacoes.ativo = false`
  e reativa o que volta (`on conflict do update`). **Toda leitura de itens/alocações filtra `ativo`** (hash,
  reservas, validação, efetivação, cadeia, conferência, e-mail, tela) — consulta nova sem o filtro soma lixo.
- E-mails: fila `remanejamento_notificacoes`, enviada pela Edge Function (Gmail SMTP) e reenviada pelo cron
  `remanejamento-emails` (15 min). Sino com tipos `remanejamento_*` depende da `rem_03g` (troca o check de
  `notificacoes`, exige DROP CONSTRAINT → SQL Editor); sem ela só o sino fica mudo, o e-mail sai.
- **TDR compromete, contrato deriva do TDR** (fase 5, `rem_05*`): `trg_tdr_saldo` (`fn_trg_verificar_saldo`)
  só deixa TDR nascer/aumentar até o **saldo livre com sinal** `fn_cob_livre()` = créditos − débitos − reservas
  (inclui rascunho, excedente de contrato, execução direta). TDR com contrato ativo não cancela nem muda de atividade.
  TDR `execucao_direta`: a trava conta só o aumento do débito real, max(reserva, realizado) (migração `20261022_tdr_saldo_execucao_direta`).
  **2.1.7** (passagens e diárias, execução direta UNESCO): TDR único **2.1.7-001** (R$ 400 mil / US$ 76.190,48) desde 22/10/2026;
  o 2.1.7-002 (diárias) foi cancelado e somado a ele por decisão do super_admin, fora do fluxo de pedido (registro em `tdr_acoes`).
- **Lançamento de viagem tem TDR** (migração `20261022_viagem_lancamento_tdr`): 1 lançamento por viajante (passagens + diárias);
  `trg_viagem_lanc_tdr_*` (em `viagem_viajantes`, quando ganha `lancamento_id`) grava `execucao_financeira.tdr_id` =
  `fn_viagem_tdr(atividade)` (o TDR de execução direta não cancelado, só se houver exatamente um). Relatório de viagem/execução
  direta lê **`vw_viagens_execucao`** (1 linha por viajante; passagens × diárias em R$ pelos trechos/diárias; US$ = câmbio UNESCO
  ou, sem ele, o estimado do lançamento com `usd_estimado = true`, dividido na proporção do R$). Não reimplementar a divisão no JS.
- **Limite do TDR de execução direta** (migração `20261022_tdr_execucao_direta_limite` + `_sql_editor`): `vw_tdr_execucao_direta`
  (planejado × consumido × resta, US$ = Σ `valor_usd` dos lançamentos não cancelados com o `tdr_id`, mesma medida do razão).
  `trg_ef_limite_tdr_direta` recusa (`TDR_EXECUCAO_DIRETA_ESGOTADO`) lançamento **a pagar** que passe o TDR (novo, ligado ao TDR,
  reativado ou com R$ maior) — na aprovação do protocolo o erro desfaz tudo; pagar/corrigir pago nunca é recusado.
  `trg_ef_aviso_tdr_direta` avisa no sino (`tdr_execucao_direta_alerta`, 1 vez por faixa e valor do TDR) ao cruzar 80% e 95%:
  super_admin, coordenação, financeiro e responsáveis/substitutos da atividade. Tela de Viagens: quadro `#tdr-direta`
  (`renderTdrDireta`), "Disponível no TDR" no protocolo e na janela de aprovar; `_syncFinanceiroSPDs` devolve o erro do banco.
- **Excedente de contrato** = Σ contratos do TDR (R$, não cancelados) − `tdrs.valor_brl`; sem TDR, o contrato inteiro.
  Vira USD pela PTAX do dia (`fn_cotacao_usd`), congelado em `contrato_coberturas` (razão imutável; Σ `delta_usd`
  entra em `vw_orcamento_debitos.contratos_excedente_usd`). Escrita só pelos triggers de `contratos`/`tdrs`.
- **Trava**: excedente que não cabe no livre ⇒ `contratos.status = 'aguardando_cobertura'` (guarda o anterior em
  `status_antes_cobertura`). Travado recusa produto (`contratos_produtos`), lançamento (`execucao_financeira`),
  PDF assinado e qualquer status além de cancelar; reduzir valor pode. Libera sozinho (`fn_cob_reavaliar`, em ordem
  de chegada) a cada crédito no razão, redução/cancelamento de contrato, TDR reduzido ou reserva liberada. Negativo
  antigo não é regularizado: `piso_usd` = livre antes do 1º contrato da fila. Liberado ⇒ pedido de cobertura aberto
  é cancelado sozinho. Pedido `tipo='cobertura_contrato'` (`fn_rem_salvar` com `contrato_id`) tem destino = atividade
  do contrato. Nunca mudar `status` para/de `aguardando_cobertura` por fora (só com `dima.cobertura='liberar'`).
  **Aviso** (rem_11): travar/liberar avisa coordenação + responsáveis da atividade + quem cadastrou, por sino
  (`contrato_travado`/`contrato_liberado`, check trocado na rem_11b) e e-mail (fila `cobertura_notificacoes`,
  drenada pela `assinar-remanejamento` v3 no `drenar`, no fim de cada assinatura e pela tela de Contratos ao travar).
- **Estorno de remanejamento** (`rem_06`): pedido novo com `remanejamentos.estorno_de` → original (o `tipo` segue
  `livre`; mudar o check exigiria DROP). Nasce só por `fn_rem_criar_estorno(p_rem, p_justificativa)` (coordenação,
  idempotente) como espelho: itens invertidos, alocações = as fontes `remanejamento_recebido` do original, inteiras.
  Itens não se editam (só justificativa). Mesma cadeia (`fn_rem_assinar` sem mudança; liberação = responsáveis de
  quem devolve). `fn_rem_validar_estorno` exige original `efetivado`, recebidos sem ajuste posterior e livres
  (destino que gastou/repassou não estorna). Efetivar (`fn_rem_efetivar_estorno`) espelha cada lançamento com
  `orcamento_fontes.estorno_de` (cedido volta à MESMA fonte de origem) e marca o original `estornado`. Estorno de
  estorno não existe: desfazer = remanejamento novo.
- **Relatórios (fase 7, `rem_07`)**: `js/relatorio-remanejamento.js` — `relAbrirPedidoA4` (itens, procedência,
  cadeia com nome/cargo/data/SHA-256, histórico) pelo botão "Relatório A4" do pedido; `relAbrirExtratoA4(atividade)`
  ("Extrato (A4)" nas fontes da atividade) desenha `fn_orcamento_extrato(uuid)` (jsonb: créditos com procedência,
  débitos de hoje, fontes PEPS, remanejamentos, eventos de TDR; campo `fecha` = Σ créditos − Σ débitos = saldo do
  razão). O relatório A4 de saldo mostra "original · ±remanejado" quando `orcamento_original_usd` ≠ vigente.
- **Auditor** (`auditor-ia` v19): agente de orçamento lê `fn_auditoria_orcamento()` (service_role) — falha de
  `fn_conferir_orcamento`/`vw_rem_conferencia` (crítico, a IA não rebaixa), contrato travado, pedido parado,
  cargo sem titular, PTAX parada, e-mail sem envio, déficit (info), TDR sem USD. Grava como domínio `financeiro`
  com título "Orçamento: …" (o check de `auditoria_registros.dominio` não tem `orcamento`). Regra nova de
  auditoria do orçamento entra na função SQL, não no TypeScript.
- **Painel × razão** (`rem_08`): `vw_saldo_atividade` desconta o excedente de contrato como o razão. O painel da
  Visão Geral conta o excedente como **firmado**; `js/relatorio-saldo-atividade.js` recebe `excedente_contrato_usd`
  por atividade (dashboard e `relatorios.html` leem da view) e mostra a linha "Contrato acima do valor do TDR".
  **Guia Saldo da Visão Geral (10/12/2026)**: `renderSaldo`/`resMap` em `js/dashboard.js` usam o comprometido **líquido**
  (`comprometido_usd − liberado_usd`) e tiram o liberado do "Firmado" — antes o gráfico mostrava livre = orçamento − comprometido e
  ignorava rescisão/encerramento/economia (1.2.1 aparecia com US$ 3.964,78 livres em vez de US$ 17.898,45). Conta nova de saldo na
  tela: sempre igual ao `saldo_livre_usd` da view.
- **Cancelamento de TDR** (migração `20261012_tdr_cancelamento` + `_sql_editor`): TDR **só** vira `cancelado` pela
  efetivação de um pedido `tdr_cancelamentos` (chave `dima.tdr_cancelamento='efetivar'`, trigger `trg_tdr_guarda_cancelamento`);
  vale para **todas as fases**, inclusive por `fn_registrar_acao_tdr('cancelado')`. Cancelado **não volta**. Pedido = motivo
  (`licitacao_deserta|licitacao_fracassada|sem_necessidade|substituido|outro`) + justificativa (≥ 30) + **nota técnica PDF** em
  `tdrs-arquivos/cancelamentos/…` com `nota_sha256` (calculado no navegador; a validação confere que o arquivo existe em
  `storage.objects`). Rascunho só por `fn_tcan_salvar` (coordenação, 1 pedido vivo por TDR); envio e assinaturas por
  `fn_tcan_assinar` (**só service_role**, Edge Function `assinar-remanejamento` ação `assinar_cancelamento`, mesma senha e
  bloqueio). Cadeia curta: 1 `coordenacao_solicitante` → 2 responsável da atividade do TDR (**exceto** titulares da coordenação
  e da UNESCO — senão a segregação travaria a etapa 3) → 3 `unesco_financeiro` ⇒ efetiva. Em aprovação o TDR fica congelado
  (fase/valor/atividade) e não recebe contrato (`trg_contrato_tdr_cancelamento`); o valor continua comprometido até a última
  assinatura. Hash `fn_tcan_hash` = pedido + nota + TDR ao vivo. Efetivar grava `tdr_acoes` 'cancelado' e, se o TDR estava
  em licitação, a tentativa final em `tdr_licitacoes`. O valor liberado sai pelo mecanismo que já existia (débito do TDR some,
  evento `tdr_cancelado`, `fn_cob_reavaliar`). **Licitação sem êxito relançada** não tem cadeia: `fn_tdr_licitacao_sem_exito`
  grava a rodada em `tdr_licitacoes` (imutável) e devolve o TDR a `aprovado` com os dados de licitação limpos. Tela: botões
  "Pedir cancelamento"/"Licitação sem êxito" no modal do TDR (`pages/tdrs.html`); assinatura na **fila única** de
  `remanejamentos.html` (`canAbrir`, `?can=<id>`); relatório `relAbrirCancelamentoA4`. Sino `tdr_cancelamento_*` e a policy que
  impede remover a nota dependem do `_sql_editor.sql`. Testes: `supabase/tests/remanejamento/20_cancelamento_tdr.sql`.
- `apply_migration` com `DELETE`/`DROP`/`TRUNCATE` no texto (até dentro de corpo de função) fica esperando uma
  confirmação que não chega à sessão e expira. Preferir desenho sem apagar (flag `ativo`, `create or replace`,
  policy condicional); o que exigir DROP vai num `*_sql_editor.sql` para colar no SQL Editor.
- Testes locais: `supabase/tests/remanejamento/rodar.sh`.
- Migração com `DROP` trava o `apply_migration` (pede confirmação). Use `create or replace trigger`
  e policy condicional (`if not exists … pg_policies`).

### Acervo Digital — biblioteca virtual (⚠️ ler antes de mexer em produtos/arquivos)

`pages/acervo.html` + `js/acervo.js` são a **guia de consulta** do acervo: catálogo
visual (estante/grade), busca sem acento, filtros facetados e visualizador embutido.
É camada **somente leitura** — toda escrita continua em `pages/produtos.html`.

Fonte de dados: duas views com `security_invoker = true`
(migração `20260816_acervo_biblioteca.sql`). **Não criar tabela de acervo** — o
catálogo é derivado, nunca copiado.

| View | Grão | Observação |
|------|------|-----------|
| `vw_acervo_entrega_ref` | 1 linha por produto | a entrega que **vale** hoje |
| `vw_acervo_obras` | 1 linha por `contratos_produtos` | inclui produtos sem arquivo (`total_midias = 0`) |
| `vw_acervo_midias` | 1 linha por **arquivo** | UNION de 5 origens (ver abaixo) |

#### Edição de referência (⚠️ nunca reimplementar no frontend)

Produto devolvido e reentregue tem **duas versões do mesmo arquivo**. A regra de
qual vale mora na view, para que biblioteca, relatórios e auditoria não divirjam:

- **Entrega de referência** (`vw_acervo_entrega_ref`) = a entrega `aprovada` de
  maior `numero_entrega`; se nenhuma foi aprovada, a última submetida.
- `vw_acervo_midias.versao_status` ∈ `vigente | superada | instrucao`
  - `vigente` — arquivos da entrega de referência; é "o produto"
  - `superada` — versões anteriores; só no histórico recolhido da ficha
  - `instrucao` — Nota Técnica, Comprovante de Pagamento, Contrato/Aditivo:
    artefato administrativo, nunca o entregável
- `vw_acervo_obras.situacao_acervo` ∈ `aprovado | em_correcao | em_avaliacao | sem_entrega`

> ⚠️ **Nota Fiscal e Declaração/Atestado são `produto`, não `instrucao`** — em
> contrato de fornecimento (coffee-break, bens) não existe relatório técnico e a
> NF é a própria evidência da entrega. Mudar isso zera o acervo desses contratos.

> ⚠️ Prateleiras e ícone da capa usam `rotulos_vigentes`/`tipos_midia` (só a
> edição vigente). O filtro por categoria usa `rotulos_midia` (todos os rótulos,
> menos "Nota Técnica"). Contagem do card = `total_vigentes`.

**Fora da tela do acervo** (09/10/2026): a **Nota Técnica** (`origem = 'nota_tecnica'`) não é
carregada (`.neq('origem','nota_tecnica')`, rótulo tirado de `_rotulos`) — consulta só em Produtos;
e o **valor do produto** não é exibido. As views seguem com esses dados (outros usos).

#### Visual da tela (10/10/2026)
- Design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor Claro/Escuro no topo) e
  componentes em `css/acervo.css` (prefixo `acv-`). Sem `<style>` próprio; ícones de interface por `acvIc()`, sem emoji.
  As **capas** (degradê `PALETAS` ou 1ª página do PDF) são arte e não mudam com o tema; o **visualizador** é sempre escuro.
  Faixa de situação do pôster = classe `.e-<situacao_acervo>` (CSS), nunca cor no JS.
- Topo = 4 números (`kpisHtml`): produtos no acervo, arquivos vigentes, no portal público (`valida`) e **aprovados sem
  arquivo** (lacuna; clicar liga `filtro.lacuna`, que mostra só esses — nunca esconder a lacuna). Não há mais o destaque
  "Entrada mais recente": a prateleira "Adicionados recentemente" começa por ela.
- Liberar no portal = janela própria `#modal-pub` (`confirmarPub()`, com o lembrete de CPF/dados bancários), no lugar do
  `confirm()`. O filtro "Portal público" segue visível para todos (só leitura); marcar continua só super_admin.
- Janelas (ficha, confirmação, visualizador): classe **`ac-ov`** (no seletor de escopo de `diagnostico-mesa.css`) e pilha
  `acAbrir`/`acFechar` (Esc fecha a de cima, Tab preso, foco volta ao cartão). Arquivo da ficha abre com Enter.
- Esteira de capas: `.acv-trilho-wrap` é grid `minmax(0,1fr)` — sem isso a faixa rolável alarga a página no celular.

#### Portal público — marcação por arquivo (migração `20261009_acervo_publicacao.sql`)

O portal público do acervo é a **Galeria de Produtos** do site público (`site-publico/produtos.html`,
migração `20261106_publico_galeria_produtos`): mostra **só** produtos com arquivo marcado e `valida`
(`fn_publico_galeria_produtos`: título, objeto do contrato, resultado, atividade, autoria, data da
aprovação; nunca valor, contrato, nota técnica nem nome do arquivo) e a capa pela Edge Function
`publico-capa`. Tratamento no ROPA: TRAT-005. A marcação está na ficha da obra.
**Visualizar produto** (migração `20261109_publico_galeria_visualizar`, pedido da homologação do P3): o cartão traz
"Visualizar produto" para cada PDF `valida` (`arquivos: [{m, rotulo}]` na galeria); o PDF sai do bucket privado pela Edge
Function `publico-produto` (caminho por `fn_publico_arquivo_caminho`, só service_role; nome do arquivo nunca sai) e é desenhado
página a página pelo pdf.js **local** (`site-publico/vendor/pdfjs-dist-4.7.76/`, salvo como `.js` — o nginx entrega `.mjs` como
octet-stream), sem botão de download. Liberar um PDF no Acervo = o documento inteiro fica legível no site.
- **Só super_admin ativo** marca/desmarca, arquivo a arquivo, pela RPC
  `fn_acervo_definir_publico(p_midia_id text, p_publico boolean)` (SECURITY DEFINER).
  Tabela `acervo_publicacoes` (1 linha por `midia_id`, `publico`, quem/quando marcou e
  desmarcou; `fn_trg_audit`) **sem policy nem grant de escrita** — não criar.
  Desmarcar = `publico = false`, a linha fica.
- Só entra arquivo **vigente** de classe `produto` de produto **aprovado** — Nota Técnica,
  comprovante, contrato e versão devolvida são recusados no banco.
- `vw_acervo_publicacoes.valida` = marcado **e** ainda vigente/aprovado. Produto reentregue ⇒
  a marcação antiga perde efeito sozinha (a ficha mostra "Público (sem efeito)"). **A futura
  página pública lê só `where valida`**, por `fn_publico_*` ou Edge Function (nunca GRANT ao
  `anon`; arquivos em bucket privado ⇒ URL assinada curta, sem copiar para bucket público).
- Autoria (nome do consultor/fornecedor) **será exibida** no portal; valor e Nota Técnica não.
  Ao criar o portal, registrar o tratamento em `lgpd_tratamentos` (ROPA).

#### Linha do Tempo do site público (migração `20261106_publico_linha_tempo.sql`)
- Só **produto aprovado** com texto **publicado** pelo responsável/substituto da atividade (ou super_admin) — regra
  `fn_pode_avaliar_contrato`, nunca o fornecedor. Texto em `linha_tempo_eventos` (1 por produto; sem policy de escrita),
  gravado só por `fn_linha_tempo_salvar(obra, titulo, texto, publicar)`, que recusa nome do fornecedor e CPF/CNPJ.
  Tela: seção "Linha do Tempo do site público" na ficha do Acervo (`carregarLinhaTempo`). Data do evento = aprovação
  (`entrega_ref_data`); marco inicial = `configuracoes_sistema.projeto_data_acordo` (Dados do sistema).
  Site lê `fn_publico_linha_tempo()`; produto que deixa de estar aprovado sai sozinho.

Existe caso real de produto **aprovado com `total_vigentes = 0`** (a entrega
aprovada não teve arquivo anexado). A ficha sinaliza a lacuna em vez de escondê-la
— não "consertar" promovendo a versão devolvida a vigente.

#### Capa a partir da 1ª página do PDF

`js/acervo-capas.js` renderiza a página 1 com **pdf.js** e guarda a miniatura
(~400px, JPEG, ~8 KB) para todos. Geração híbrida: o primeiro usuário que rolar
o pôster até a tela gera; os demais só baixam. Não há renderização no servidor
(Deno não tem canvas) nem job de backfill — o acervo se completa navegando.

- **Quem grava capa** (migração `20261106_acervo_capas_gravacao` + `_sql_editor` do bucket): só quem enxerga o produto
  (`vw_acervo_obras`, RLS de contratos), só a capa da edição vigente (`capa_midia_id`) e só no caminho de `caminhoCapa()`
  (`fn_acervo_capa_pode_gravar`/`fn_acervo_capa_objeto_pode_gravar`); capa de arquivo liberado no portal só o super_admin troca.
  Mudou o caminho no JS ⇒ mudar nas duas funções e em `fn_publico_capa_caminho`.
- Bucket **`acervo-capas` é privado**. A página 1 de produto de consultor PF
  traz nome e às vezes CPF; miniatura em bucket aberto desfaria a migração
  `20260727_lgpd_c1_01`. Exibição sempre via `urlAssinada()`.
- Tabela `acervo_capas` (PK `midia_id`): `status='falha'` marca PDF ilegível
  para **não** ser retentado a cada visita.
- A view entrega `capa_midia_id` (o que renderizar, só PDF **vigente**) e
  `capa_url` (se já foi feito) — o frontend não precisa de consulta extra.
- Fallback é o pôster degradê determinístico; nada quebra se o pdf.js ou o CDN
  não carregarem.
- Com capa, título/número/ícone sobrepostos são ocultados (`.com-capa`) — a
  página já traz o título; o do card fica no rodapé.

As 5 origens de arquivo unificadas por `vw_acervo_midias`:
`entrega_documentos` · `contratos_produtos_entregas.arquivo_url` ·
`.nota_tecnica_url` · `unnest(.fotos_urls)` · `contratos_produtos.arquivo_entrega_url` (legado).
Ao criar nova origem de arquivo de produto, **acrescentar um `UNION ALL` na view**,
senão o arquivo não entra no acervo.

- Visibilidade **não** tem policy própria: a view faz `join contratos`, então
  `contratos_select` decide quem vê o quê (perfis + responsável pela atividade).
  Nunca trocar por `security_definer` — vazaria contrato de outra atividade.
- Classificação de mídia vem de `fn_acervo_tipo_midia(nome, url)` →
  `documento | planilha | apresentacao | imagem | video | audio | pacote | outro`.
  Novas extensões entram nessa função, não no JS.
- Busca/filtro/ordenação são **em memória** (o acervo cabe em 2 consultas). Acima de
  ~5k obras, mover para o servidor.
- Buckets privados: o visualizador assina com `urlAssinada()` antes de popular
  `iframe`/`video`/`img`. Nunca atribuir `arquivo_url` direto.

### Patrimônio — bens, valor e depreciação (⚠️ ler antes de mexer em `pat_*`)

Plano e fases em `docs/patrimonio/plano.md` (Fase 1 em produção 15/11/2026: migração `20261115_pat_01_cadastro`;
testes `supabase/tests/patrimonio/rodar.sh`). Tela `pages/patrimonio.html` + `js/patrimonio.js` + `css/patrimonio.css`
(nav `patrimonio`, grupo Execução; mesa `body.dgm`, prefixo `pt-`, janelas `pt-ov`, ícones `ptIc()`, ações por `data-acao`).
- **Ficha + razão**: `pat_bens` (ficha) e `pat_eventos` (imutável; correção = evento `estorno`, só do último evento vivo do
  bem). Situação, condição, local, responsável, `ultimo_inventario_em`, `dt_baixa` **e os campos de valor** (valor, datas,
  categoria, vida útil, residual, quantidade, titularidade) são cache: só as `fn_pat_*` gravam (chave `dima.pat_evento`,
  `trg_pat_guarda_bem`); bem nasce só por `fn_pat_incorporar`. Número `PAT-000123` por sequência, nunca reaproveitado.
  Nada se apaga: anular cadastro = estorno da incorporação (`situacao='anulado'`); arquivo sai com `ativo=false`.
- **Patrimônio não mexe no saldo** (`vw_saldo_atividade`/`orcamento_fontes`). Custo de manutenção pago = lançamento normal.
- **Depreciação calculada, nunca gravada**: `fn_pat_depreciacao(valor, residual_pct, vida_meses, inicio_uso, data, fim)` —
  linear, começa no mês seguinte ao início de uso, só mês completo, para no residual e no mês da baixa; a última cota
  fecha o centavo. `vw_pat_bens` traz `valor_contabil_brl` etc. Nunca recalcular no JS (a curva da ficha só liga os pontos).
  Vida útil/residual são copiados da categoria na entrada (`pat_categorias`, referência STN 02.03.30, a conferir com a contabilidade).
- **US$** = câmbio da UNESCO no pagamento do produto (`fn_pat_cotacao_bem`, como o razão) ou, sem pagamento, a PTAX da aquisição.
- **Entrada pelo contrato**: produto de contrato `tipo='Equipamentos'` em `aprovado|entrega_parcial|pago` ⇒ tarefa
  "Incorporar bens ao patrimônio" (`entidade_tipo='pat_incorporacao'`, `trg_pat_produto_tarefa`, para `fn_pat_gestor_padrao()`:
  acesso `patrimonio_gestor` → titular `coordenacao_solicitante` → coordenação). Σ bens ≤ valor do produto (`PAT_VALOR_EXCEDE`);
  igual (ou diferença justificada) conclui a tarefa. Uma NF por incorporação (`pat_incorporacoes`, id gerado no navegador =
  idempotência e pasta da NF). Fornecedor do contrato não incorpora. Cessão/doação: só coordenação, com origem descrita.
- **Acesso**: ver catálogo = `fn_pat_pode_ver` (todo perfil ativo menos consultor externo, ou acesso extra); ver valores/NF =
  `fn_pat_pode_ver_valor` (gerir, financeiro, acesso `patrimonio`); gerir = super_admin/coordenação ou acesso `patrimonio_gestor`;
  corrigir valor, estornar e categorias = só super_admin/coordenação (`fn_pat_pode_coordenar`). Tabelas sem policy de escrita.
  O acesso `patrimonio_gestor` é também a **designação** de quem recebe as tarefas (concedível até à coordenação; gestor em
  15/11/2026: Italo do O Ferreira).
- **Número do projeto**: o projeto tem dois números (**218BRA2001** e **218BRA2002**), conforme a linha de financiamento — NF com
  218BRA2002 não é erro. Não escrever número de projeto fixo em etiqueta nem em regra.
- **Etiquetas/placas**: QR de `patrimonio.html?bem=PAT-…` (sem valor, nome de pessoa nem nº de projeto; modelos na Fase 6 abaixo); bem com `origem='compra_projeto'` traz "Adquirido com recurso do projeto" e, no rodapé, a logo do projeto (`DimaLogos.agora().projeto`, versão clara) ao lado dos textos — sem logo, o `projeto_nome` escrito (`FolhaA4.projeto()`); etiqueta pequena só a frase; cessão/doação nada. É a
  **única impressão fora do molde FolhaA4** (folha adesiva não leva cabeçalho/rodapé). Relatórios do patrimônio (Fase 5) usam FolhaA4.
- **Guarda (Fase 2, migração `20261116_pat_02_guarda`, testes `30_guarda.sql`)**: `pat_termos` (TR-AAAA-NNNN; `responsabilidade` |
  `emprestimo` com `devolver_ate` ≤ 1 ano) + `pat_termo_itens` (só inclusão). Gestor cria (`fn_pat_termo_criar`) ⇒ tarefa "Aceitar termo"
  (`entidade_tipo='pat_termo'`) para a pessoa indicada; **só ela aceita/recusa, com a senha**, pela Edge Function **`patrimonio-termo`**
  (mesmo bloqueio `fn_rem_senha_bloqueada_ate`) → `fn_pat_termo_decidir` (só service_role; hash `fn_pat_termo_hash` = termo + bens ao
  vivo, mudou ⇒ `DOCUMENTO_ALTERADO`). Só o aceite muda responsável/local (eventos `distribuicao`/`transferencia_interna`/`emprestimo`;
  sem início de uso ⇒ começa no aceite). Recusa ⇒ tarefa para o gestor. Empréstimo aceito ⇒ tarefa "Devolver" com o prazo
  (`pat_termo_devolucao`); `fn_pat_devolver` (gestor confere condição e local) conclui. Bem em termo pendente não se movimenta
  (`fn_pat_bem_em_termo`). Sem termo: `fn_pat_mudar_local` (só local) e `fn_pat_manutencao_saida/_retorno` (volta à situação anterior;
  custo só registro). Movimento não se estorna: corrige-se com outro movimento. Quem guarda vê o próprio bem (policy
  `pat_bens_responsavel`, aba "Meus bens", inclusive consultor externo); termo legível pelo indicado (`fn_pat_termo_detalhe`).
  Termo impresso pela FolhaA4 (`imprimirTermo`, selo `data-tema="patrimonio"`).
- **Devolução assinada e termo sem papel (Fase 8, migração `20261208_pat_08_devolucao_assinada` + `_ropa` + `_sql_editor` do sino,
  testes `90_devolucao_assinada.sql`)**: devolução só com a **senha de quem recebe de volta** (gestor/coordenação com o módulo/super_admin,
  `fn_pat_pode_gerir_u`) pela Edge Function `patrimonio-termo` `acao:'assinar_devolucao'` → `fn_pat_devolucao_assinar` (só service_role);
  `fn_pat_devolver` não é mais executável pela tela. Nasce um **termo de devolução** `pat_devolucoes` (TD-AAAA-NNNN, um por pessoa que
  devolve) + `pat_devolucao_itens` (cópias de número/descrição/série/condição; só inclusão; hash reconferível, `integro`); IP/navegador fora
  do GRANT da tela. **Quem devolve não assina a própria devolução** (`PAT_SEGREGACAO`); bem que mudou de mãos ⇒ `DOCUMENTO_ALTERADO`.
  A devolução encerra o termo de empréstimo **e o de uso contínuo** (`devolvido_em`) quando nenhum bem dele fica com a pessoa; quem
  devolveu é avisado no sino (`patrimonio_devolucao` depois do `_sql_editor`; antes, `tarefa_concluida`). Termo e TD mostram o quadro
  **Assinaturas** (`assinaturasTermo`/`assinaturasDev` → `htmlAssinaturas` na tela, `a4Assinaturas` no A4; código de verificação = começo do
  SHA-256) — **nunca** voltar com linhas para assinar à mão no A4. Leitura `fn_pat_devolucao_detalhe`/`fn_pat_devolucoes`; `?devolucao=<id>`.
- **Ocorrências e baixa (Fase 3, migração `20261117_pat_03_ocorrencias` + `_ropa`, testes `40_ocorrencias.sql`)**: `pat_ocorrencias`
  (OC-AAAA-NNNN; avaria/defeito/mau_uso/extravio/furto/roubo/sinistro; furto/roubo exige `bo_numero`) registrada pelo gestor ou por
  quem guarda (`fn_pat_ocorrencia_registrar`); extravio/furto/roubo ⇒ bem `extraviado`; tarefa "Tratar ocorrência" (`pat_ocorrencia`) para
  o gestor; `fn_pat_ocorrencia_apurar`/`_concluir` (desfechos localizado | reparado | ressarcido | indenizado | arquivada; "baixa" só pela
  baixa aprovada; extraviado só sai como localizado ou baixa). `pat_baixas` (BX-AAAA-NNNN; 1 aguardando por bem; só bem em estoque ou
  extraviado; furto_roubo/extravio_nao_localizado/sinistro_perda_total exigem a ocorrência; doação/alienação exigem destino) pedida por
  `fn_pat_baixa_pedir` ⇒ tarefa para `fn_pat_baixa_aprovador` (titular coordenação → super_admin → coordenação, nunca quem pediu);
  decidida **com senha** pela Edge Function `patrimonio-termo` `acao:'decidir_baixa'` → `fn_pat_baixa_decidir` (só service_role; super_admin/
  coordenação ≠ quem pediu, `PAT_SEGREGACAO`; hash `fn_pat_baixa_hash` = pedido + bem + documentos). Aprovada ⇒ `baixado`, `dt_baixa`
  (depreciação para), ocorrência ligada concluída. Arquivos de ocorrência/baixa: `pat_documentos.ocorrencia_id/baixa_id` por
  `fn_pat_anexar_vinculo`; quem guarda o bem também envia para `bens/<bem_id>/` (`fn_pat_doc_pode_enviar`, policy de storage).
  Tela: aba "Ocorrências e baixas", "Comunicar ocorrência" em Meus bens, janela da ocorrência/baixa (reusa `#pt-termo`).
- **Inventário (Fase 4, migração `20261118_pat_04_inventario` + `_ropa`, testes `50_inventario.sql`)**: `pat_inventarios` (INV-AAAA-NNNN;
  locais `uuid[]`, vazio = todos) aberto pelo gestor (`fn_pat_inv_abrir`) com **comissão de 2+** (`pat_inventario_comissao`, 1ª = presidente,
  tarefa `entidade_tipo='pat_inventario'` para cada um); a lista **esperada** é congelada na abertura (`pat_inventario_itens`, snapshot de local,
  responsável, situação e condição; um bem não fica em dois inventários abertos). **Só a comissão confere** (`fn_pat_inv_conferir`: `bem_id` ou
  `numero`/endereço do QR, local, condição, método qr|busca|lista; achado fora da lista = `nao_esperado`; `fn_pat_inv_desfazer`). Presidente ou
  gestor envia (`fn_pat_inv_enviar` grava o hash `fn_pat_inv_hash` = campanha + comissão + resultados); cada membro assina **com senha** pela
  Edge Function `patrimonio-termo` `acao:'assinar_inventario'` → `fn_pat_inv_assinar` (só service_role; `pat_inventario_assinaturas` só inclusão;
  reabrir = `fn_pat_inv_reabrir`, hash novo, assinaturas antigas perdem efeito). A última assinatura efetiva: evento `inventario` (local e
  condição achados, `ultimo_inventario_em`), **ocorrência de extravio** para esperado não localizado (emprestado/manutenção/extraviado =
  ausente por registro) e uma tarefa "Regularizar divergências" para o gestor. Tela: aba **Inventários** (`renderInventarios`) e janela
  `#pt-inv` (QR por `BarcodeDetector` ou **jsQR 1.4.0** vendorizado em `js/vendor/jsqr-1.4.0.js`, carregado no 1º uso; câmera fecha com a janela);
  `patrimonio.html?inventario=<id>` abre direto. Leitura por `fn_pat_inv_lista`/`fn_pat_inv_detalhe` (catálogo ou membro da comissão).
- **Relatórios e auditor (Fase 5, migração `20261119_pat_05_relatorios_auditor`, testes `60_relatorios_auditor.sql`)**: grupo **Patrimônio**
  na aba Relatórios (tema `patrimonio`, token `--re-pat`, permissão `relatorios_patrimonio`; financeiro, gestor patrimonial e acesso
  `patrimonio` veem por padrão): Pt1 inventário geral, Pt2 bens por pessoa, Pt3 mapa de depreciação numa data, Pt4 movimentações, Pt5
  ocorrências, Pt6 relatório de inventário, Pt7 ficha do bem, Pt8 baixas. O corpo vem de **`js/patrimonio-relatorios.js`** (`PatRel.pt1…pt8`,
  `PatRel.inventario`, usado também pelo botão "Relatório (A4)" do inventário). Posição numa data = `fn_pat_posicao(data)` (mesma conta de
  `fn_pat_depreciacao`, valores só para quem vê valor). Auditor: `fn_auditoria_patrimonio()` (service_role) chamada pelo agente de patrimônio do
  `auditor-ia` (v23), grava como `qualidade_dados` com título "Patrimônio: …"; a tela da Auditoria mostra o domínio virtual "Patrimônio" (`domDe`).
  Regra nova de auditoria do patrimônio entra na função SQL.
- **Fotos (Fase 6, migração `20261120_pat_06_fotos`, testes `70_fotos.sql`)**: 3 posições por bem em `pat_documentos.slot`
  (`frente` = capa, **obrigatória na entrada**; `placa`; `detalhe`), uma viva por posição (`pat_docs_foto_slot_uk`). Entrada: `fn_pat_incorporar`
  exige `item.fotos` com a de frente (`PAT_FOTO_OBRIGATORIA`), arquivos antes em `incorporacoes/<id>/fotos/`. Depois: `fn_pat_foto_definir`
  (troca = antiga `ativo=false` "Substituída", fica no histórico), permitido por `fn_pat_pode_fotografar` = gestor, quem guarda ou comissão de
  inventário aberto com o bem (também na policy de storage via `fn_pat_doc_pode_enviar`); `fn_pat_anexar` com tipo `foto` cai na 1ª posição livre;
  `fn_pat_remover_anexo` recusa tirar a de frente. Ocorrência: até 3 fotos no registro (`p.fotos` de `fn_pat_ocorrencia_registrar`, `ocorrencia_id`).
  `vw_pat_bens.foto_url` = frente; `n_fotos` = fotos do quadro. A tela refaz toda foto (`reduzirImagem`: ≤ 1600 px JPEG, tira EXIF/GPS);
  quadro = `fotoSlot()`; no inventário, conferido sem as 3 fotos ⇒ oferece fotografar (`renderFotoInv`, a leitura do QR pausa).
- **Placas** (`formEtiquetas`/`abrirEtiquetas`, modelos em `ETQ`, preferência no aparelho `pat_etiqueta`): padrão **placa 6 × 8 cm em pé**,
  9 por A4 adesiva inteira com marcas de corte; placa 8 × 6 deitada (8/folha); pré-cortada 99,1 × 67,7 (8/folha, L7165) com a placa 8 × 6 no
  centro; pequena 63,5 × 38,1 (21/folha, L7160); "Outra folha" por medidas. Folha de teste (só contornos) e contorno opcional. Posições em mm
  absolutos na folha; imprimir a 100%. Logos do topo vêm de `DimaLogos` (versão clara).
- **Uma ficha por unidade e leitura da NF (Fase 7, migração `20261121_pat_07_nf_unidades`, testes `80_nf_unidades.sql` e
  `node tests/patrimonio-nf/conferir.js`)**: **não existe lote** — toda unidade vira ficha com número e placa próprios; categorias todas
  `individual` e `fn_pat_salvar_categoria` recusa `lote` (o check da coluna ficou). `fn_pat_incorporar` reserva o bloco de números com
  `pg_advisory_xact_lock` (PAT-… em sequência dentro da mesma entrada) e grava `pat_incorporacoes.nf_chave` (44 dígitos, **única** —
  `PAT_NF_REPETIDA`), `leitura_origem` (`xml|pdf|manual`), `leitura_itens` e `leitura_alterada`. `fn_pat_nf_conferir(produto, cnpj, chave)`
  (gerir) diz se o emitente é o fornecedor do contrato e se a chave já foi usada, **sem devolver o CNPJ**. Leitura **sem IA, no navegador**:
  `js/patrimonio-nf.js` (`PatNF.lerArquivo`): XML por tags; PDF (DANFE) pelo pdf.js 4.7.76 (mesmo CDN do acervo), linhas remontadas pela
  altura e tabela lida pela ordem fixa das colunas (desconto opcional, descrição em 2 linhas, várias folhas); PDF sem texto ⇒ aviso para
  preencher à mão. Sugestões: consumo = palavra (cabo, plugue, pilha…) **ou** unitário < R$ 100; categoria pela descrição, NCM só de apoio.
  Tela: "Ler a nota fiscal" na incorporação (`lerNotaFiscal`/`htmlLeitura`/`usarLeitura`). Placas: cada bem pode sair na etiqueta
  pequena (`bemPequeno` sugere), numa folha à parte.
- ROPA: TRAT-006 (tabelas das fases 1–4). Próxima fase: encerramento do projeto (inventário de encerramento + Termo de Transferência/Doação, Pt9).

### Diagnóstico Socioambiental — app de campo (⚠️ ler antes de mexer em `diag_*`)

Plano completo em `docs/diagnostico/plano.md`; inventário do questionário em
`docs/diagnostico/instrumento-v1.md`; RIPD (rascunho) em `docs/diagnostico/ripd-rascunho.md`.

- **O questionário é dado**, não código: `diag_questionarios.estrutura` (jsonb
  versionado). Versão `publicado` é **imutável** (trigger); correção = nova versão.
  Hash SHA-256 gerado prova qual versão foi aplicada.
- **Interpretador em dois lugares, idênticos**: SQL (`fn_diag_aplicaveis`,
  `fn_diag_normalizar_respostas`, `fn_diag_calcular_alertas`, `fn_diag_derivar`)
  e JS (`js/diag-regras.js`). Operador de salto novo ou regra nova entra nos
  DOIS e passa em `supabase/tests/diagnostico/rodar.sh` (teste cruzado).
- Valores especiais em `respostas`: `"_nr"` = Não respondeu; chave ausente = não
  se aplica ou em branco; `<chave>_outro` = especifique.
- **Escrita só pela RPC** `diag_enviar_ficha` (SECURITY DEFINER, idempotente por
  `uuid_cliente`, ficha+moradores+identificação+fotos numa transação) e
  `diag_mudar_status` (coordenação). As tabelas `diag_*` não têm policy de
  escrita para o cliente — não criar.
- **Identificação separada**: nome do entrevistado, GPS e nomes dos moradores
  ficam em `diag_fichas_identificacao` / `diag_moradores_identificacao`, que o
  consultor externo NÃO lê. Fotos (`diag_fotos`, bucket privado
  `diagnostico-fotos`, caminho `<uuid_cliente da ficha>/<uuid_foto>.jpg`) seguem
  a mesma regra. Nunca mover esses campos para `diag_fichas`.
- **Foto de campo** (`js/diag-foto.js`): carimbo visível **com as logos do Governo, da SEMA e do projeto** em branco translúcido (`emBranco`: o tom vira opacidade; única exceção à regra de não
  recolorir logo, pedido do dono; 22/12/2026; topo + projeto de Dados do
  sistema na versão de fundo escuro, lidas com `?carimbo=1` por causa do CORS no cache; reserva `pwa/logos/`; só fotos novas, a antiga não é refeita) + EXIF (GPS, data/hora
  -05:00, Artist), 1280 px, JPEG ≤ 350 KB, bucket ≤ 1 MB. **Guardar como bytes
  (ArrayBuffer), nunca Blob** — Blob no IndexedDB volta vazio no iPhone (fotos
  chegaram com 0 byte). `diag_fotos.lat/lon/gps_precisao_m/gps_origem` e
  `diag_fichas.fotos_registradas` (mesa: "registrou N; chegaram X").
- **Acesso** (regra única em `fn_diag_pode_aplicar/gerir/consultar/ver_numeros`; migração `20261123_diag_27_entrevistador`):
  **entrevistador = acesso `diagnostico_entrevistador`** (QUALQUER perfil, com prazo; **só o super_admin concede** —
  `trg_uperm_entrevistador`) aplica e vê só as próprias; é a lista de designação (`diag_campo_entrevistadores`) e não dá a mesa.
  `diagnostico` = **ver os dados**, nunca entrevistar: coordenação/super_admin gerem pelo perfil; técnico com ele vê números;
  consultor externo com ele lê fichas sem identificação; visualizador vê números (`fn_diag_agregados`, supressão < 5); financeiro sem acesso.
  Coordenação pode ser entrevistadora, mas **quem fez a entrevista não valida, devolve nem descarta a própria ficha** (`diag:segregacao`).
- **Indicadores** saem de `vw_diag_indicadores` (contagens aditivas) → nunca
  recalcular no cliente. Denominador exclui `_nr` e perguntas puladas.
- **Retenção**: identificação e fotos apagadas 2 anos após a validação por
  `fn_diag_aplicar_retencao` (cron `diag-retencao-diaria`), prazo lido de
  `lgpd_tratamentos` (TRAT-001). Arquivo de foto removido entra em
  `diag_expurgo_arquivos`, drenada pela Edge Function `diag-expurgo` (cron diário).
- **ROPA vivo** em `lgpd_tratamentos`: tabela nova com dado pessoal = linha nova
  lá na mesma entrega. Tela só leitura em `pages/ropa.html` (Configurações ›
  Privacidade; super_admin/coordenação) — `tabelas` é conferida contra o schema
  por `fn_lgpd_conferir_tabelas()`; nome errado vira pendência na tela.
  Correção do registro é por migration, nunca pela tela (retenção lê dali).
- **Modo treino** (`diag_fichas.treino`, código `TRE-`): aceita questionário
  em rascunho, fica fora de `vw_diag_respostas`/sugestões, apagado por
  `diag_apagar_treino()` (gerir). Permissão `fn_diag_pode_treinar()` =
  super_admin, quem tem `diagnostico_entrevistador` + `diagnostico_treino`, ou **coordenação
  com `diagnostico_treino`** (só treino, se não for também entrevistadora). Nova view ou
  agregado sobre `diag_fichas` **deve** filtrar `not treino`.
- **Sublocalidades** (`diag_localidades`, filha de `diag_comunidades`; sem
  DELETE, desativar): `diag_fichas.localidade_id`/`localidade_nova` opcionais,
  validados em `diag_enviar_ficha`. Fora de indicadores (risco de
  reidentificação) até existir recorte com supressão.
- **Questionário vigente = v7 = FINAL da equipe técnica** (migração `20261008_diag_19_v7_final`; **publicada em
  09/10/2026** pela `20261009_diag_20_publica_v7`, que arquivou a v5 e a v6 — v7 agora é imutável): seção 0 + P1–P91 em 13 blocos (EBIA 8 itens, juventude), observação final.
  Número exibido pode ser texto: `rotulo` ("0.6", "32.1", "42 (a)"); `n` segue inteiro — exibir com
  `DiagRegras.numero(p)` / `p.rotulo || p.n`. `max_marcar` (múltipla "até 3") é regra do interpretador (SQL + JS).
  Lista de moradores (P7) **sem nome**; o app desenha a grade idade × sexo; P8 = derivada `maior_nivel`
  (`coluna: escolaridade`; cada opção da coluna tem `nivel` = opção da P8; derivada sem valor sai das respostas;
  SQL em `fn_diag_maior_nivel`). Alertas da lista usam o `n` da tabela na estrutura (não mais P9 fixo).
  Nome do entrevistado fora do formulário (0.7 = só GPS). Botão "O que é uma APA?" nas P51/53/55
  (`estrutura.leituras.apa`, publicado junto — mudar o texto = nova versão).
- **Histórico até a v6**: v5 (escolaridade da P9 em lista fechada desde a
  v2, com doutorado na v3; na v4 aviso novo em parágrafos, P55 `participa_org_tipos`
  (múltipla, **sensível**) e P56 = `participa_org_quais` (mesma chave, pede o nome);
  demais +1; na v5 o aviso ganha a gravação de áudio e `estrutura.audio_max_s = 180`;
  v1–v6 arquivadas). v6 (migração `20260929_diag_18_v6_apa`, nunca publicada): bloco 7
  "A APA e a situação da terra" (P46–P53, demais +8, 90 perguntas). Textos para
  **ler ao entrevistado** ficam em `estrutura.leituras` (ex.: `apa`) e aparecem como
  botão na pergunta com `"leitura": "<id>"` (`js/diag-form.js`, `#ov-leitura`); são
  só exibição, fora do interpretador. Coluna `unica` da P9 é
  validada por `fn_diag_validar_moradores` contra as opções da versão da ficha.
- **Autorização das fotos** é separada da participação: `diag_fichas.fotos_autorizadas`
  (pergunta na tela do aviso, app 1.9.0; NULL = ficha anterior ou recusa).
  `false` ⇒ app sem câmera e `diag_enviar_ficha` recusa qualquer foto
  (`diag:fotos_nao_autorizadas`). Sai na exportação e na ficha da mesa.
- **Áudio das respostas abertas** (`js/diag-audio.js`, app 2.0.0): só `texto_longo`, só com
  `diag_fichas.audio_autorizado = true` (pergunta separada no aviso), 1 gravação por
  pergunta, ≤ 3 min, guardado como **bytes**. Tabela `diag_audios` + bucket privado
  `diagnostico-audios` = **identificação** (consultor não ouve, nunca sai na exportação,
  apagado com a retenção pelo trigger `trg_diag_audios_retencao`, arquivo via
  `diag_expurgo_arquivos`). A **transcrição é a resposta de texto**: pergunta com áudio e
  sem texto vira alerta `audio_sem_transcricao` (não `pendente`), e `validada` é
  recusada pelo trigger `trg_diag_valida_audios`. Mesa transcreve por
  `diag_transcrever_audio()` (gerir; registra quem/quando). Escrita de áudio só por
  `diag_enviar_ficha` (`p_ficha.audios`). **Transcrição assistida por IA LOCAL**
  (`js/diagnostico-transcricao-ia.js`): Whisper via transformers.js num Web Worker, no
  navegador da mesa — a voz **nunca** vai para serviço de nuvem (frase do aviso). A IA só
  preenche rascunho; `diag_transcrever_audio(p_origem='ia_local', p_modelo)` registra
  `diag_audios.transcricao_origem/_modelo`. Desligar: `ATIVA = false` no módulo.
- **Exportação** só por `diag_exportar()` (registra em `diag_exportacoes` na
  mesma transação). Padrão sem nome/GPS/nomes; identificada só gerir;
  consultor sem texto aberto nem `_outro`. Planilha com ExcelJS
  (`js/vendor/`), nunca SheetJS. Nova coluna com dado pessoal/sensível em
  `diag_fichas` ⇒ decidir em `diag_exportar` se sai e para quem.
- **Indicadores na mesa** (`js/diagnostico-indicadores.js`) e **Meu painel**
  do app (`diag_meu_painel()`, só `auth.uid()`) só desenham o que o banco
  devolve. O painel do app nunca conta ficha de outro entrevistador.
- **Expurgo**: Edge Function `diag-expurgo` + cron `diag-expurgo-diario`
  drenam `diag_expurgo_arquivos` (buckets `diagnostico-fotos` e `diagnostico-audios`).
- **Guia de treinamento** do app: motor do SIGUC (`js/guia-app.js`/`css/guia-app.css`,
  cópia sem alteração) + conteúdo em `js/diag-guia.js`. Progresso só no aparelho,
  sem registro no banco. Texto mudou ⇒ incrementar `versao` do guia.
- **Sair = só este aparelho** (22/12/2026): todo `signOut` leva `{ scope: 'local' }` — o padrão do Supabase é global e o Sair da mesa derrubava o app do
  celular em silêncio (mapa vazio). O PIN abre sem sessão: `App.semSessao` mostra "Entre de novo para atualizar" no início e no mapa. Entrada grava
  `dima_ultima_atividade` ao logar (sem isso o 1º login depois de 30 min parado caía e era preciso entrar duas vezes).
- PIN do app = **baralho do SIGUC** (`js/pin-baralho.js`/`css/pin-baralho.css`,
  cópia sem alteração — não editar aqui, copiar de novo do SIGUC). Logos do
  app em `pwa/logos/` (no `SHELL` do service worker).
- Configurações do app no padrão SIGUC (atualização via service worker,
  instalar aqui/QR para `pages/instalar-diagnostico.html`, privacidade).
  QR com `js/qrcode-generator.js` (MIT, cópia do SIGUC), gerado offline.
- Mesa: `pages/diagnostico.html` + `js/diagnostico.js` (nav `diagnostico`): Indicadores (todos),
  exportação na aba Validação, Visão geral
  (contagens, apagar treino), aba **Validação** (`js/diagnostico-validacao.js`: lista,
  ficha aberta, validar/devolver/descartar/reabrir **só pela RPC `diag_mudar_status`**,
  apagar foto; consultor externo vê a aba "Fichas" só leitura, sem identificação) e
  aba Admin (comunidades e sublocalidades).
- **Questionário em PDF** (documentação do instrumento): botão "PDF" na tabela "Versões do questionário" da Visão geral da
  mesa (só quem gere) → `dgQuestionarioPdf(codigo, versao)` em `js/diagnostico-questionario-pdf.js`, na Folha A4 padrão
  (`FolhaA4.janela/escrever`). Desenha `diag_questionarios.estrutura` da versão (nada fixo no JS): seção 0 + blocos,
  ○ única / ☐ múltipla, "até N", saltos em texto (`mostrar_se`), orientações, lembretes, leituras, grade da P7 com os
  códigos, hash SHA-256 na 1ª página; APAs de `diag_comunidades` (repetidas por maiúscula/acento saem uma vez). Folha em
  branco, sem ficha. Tipo de pergunta ou operador de salto novo ⇒ ensinar o PDF também.
- **Visual do app de campo** (2.1.0): design system em tokens no topo de
  `css/diagnostico-app.css` (cores, escala 4/8, raios, tipografia, movimento) —
  valor novo entra como token, nunca solto. Tema **claro/escuro** escolhido pela
  pessoa na 1ª abertura (`#ov-tema`) e em Configurações, guardado só no aparelho
  (`localStorage diag_tema`, `js/diag-tema.js`) e aplicado no `<head>` antes de
  pintar. Ícones: sprite SVG no HTML via `ic(nome)` — sem emoji. Login e PIN ficam
  no verde da marca nos dois temas. O motor do guia (SIGUC) não é editado: o escuro
  dele é sobrescrito em `diagnostico-app.css`.
- **Visual da mesa** (29/09): mesmo design system em `css/diagnostico-mesa.css`,
  escopado em `body.dgm` (só `pages/diagnostico.html`; menu lateral e demais páginas
  não mudam). Redefine no escopo os nomes do `global.css` (`--branco`, `--cinza-*`,
  `--borda`…), então `.card/.btn`/inputs seguem o tema. Tema = mesmo `diag_tema` do
  app (seletor no topo + pergunta no 1º acesso, `dgmTema()` em `js/diagnostico.js`).
  Janela nova da mesa fora do `.main-content` (anexada ao `body`) precisa entrar no
  seletor de escopo dos tokens, senão fica sem cor.
- App de campo: `pages/diagnostico-app.html` (exceção ao padrão `#app` +
  `gerarLayout`; não chama `carregarUsuario()`), service worker na raiz
  `diagnostico-sw.js` — **incrementar `VERSAO`** ao mudar qualquer arquivo do shell.

### Diagnóstico — setores de campo, designação e dispersão (⚠️ ler antes de mexer em área/GPS do app)
Plano e decisões em `docs/diagnostico/plano-regioes-campo.md` (migrações `20261122_diag_21`…`_25`, `20261123_diag_26` + `20261122_diag_sino_area_sql_editor.sql` (sino)).
- **Setor** = polígono de uma APA (`diag_setores`, filho de `diag_comunidades`), carregado SÓ por `scripts/diag_setores.py`
  (shapefile → SQL com `fn_diag_setor_carregar`; trava de datum, validade, sobreposição e área × `AREA_HA`). Nunca editar o desenho à mão.
  APA São Francisco: SF1–SF5, meta 20 cada; APA Lago do Amapá: LA1–LA4 (20/40/25/15) — 100 entrevistas cada.
  Sobra de digitalização na divisa < 0,5 ha é tolerada pelo script (fica listada na migração).
- **Meta do setor = painel**: a do shapefile é ponto de partida; `diag_setor_meta` (motivo obrigatório, `meta_ajustada_*`,
  audit) e a recarga do shape não desfaz o ajuste (diag_24). Uma pessoa pode ter vários setores (uma designação ativa por
  setor × pessoa); a janela da mesa designa vários de uma vez.
- **Designação** (`diag_designacoes`): entrevistador × setor × meta (números 1 … meta). `tipo='autorizacao'` = exceção fora da área,
  com prazo e justificativa, criada só pela aprovação do pedido (`diag_area_pedir` no app → `diag_area_decidir` na mesa).
- **O servidor classifica, não recusa**: `fn_diag_campo_registrar` (chamada dentro de `diag_enviar_ficha`, que devolve `campo`) grava
  `diag_fichas_campo` (situação dentro|borda|impreciso|sem_gps|fora|sem_designacao, número, quadrícula, concentração) e a posição de início
  e fim em `diag_fichas_campo_gps` (identificação; retenção zera). A trava fica no app (não começa fora da área) e na validação
  (`diag:justificar_campo`). Recusa não gasta número nem quadrícula. `diag_fichas_campo` é tabela À PARTE: o consultor lê `diag_fichas`.
- **Regra geométrica em dois lugares** (sem PostGIS): `fn_diag_geo_*`/`fn_diag_area_*` e `js/diag-area.js`; mudou num ⇒ muda no outro
  e passa em `supabase/tests/diagnostico/area_cruzada.js` (5 setores reais). Testes do fluxo: `30_campo.sql`; navegador: `app_fluxo.js`
  (seção área designada) e `mesa_validacao.js` (Equipe de campo).
- **Comunidade "Outra" não fura a área** (22/12/2026, app 2.5.4; caso V42E-01/02): ficha com `comunidade_nova` não passa pela regra de campo e some do
  mapa e da meta. `DiagCampo.apaDaOutra` barra o começo quando o ponto cai num setor ou o nome digitado é o de uma APA com setores (treino livre) e
  oferece "Usar <APA>". Ligar ficha antiga à APA = `comunidade_id` + `fn_diag_campo_registrar` com o ponto da 0.7 como início (modelo: `20261222_diag_28`).
- **Trajeto não sai do aparelho**: `js/diag-campo.js` usa `watchPosition` só com o app aberto e à vista (alerta e vibração ao sair);
  ao servidor vão início/fim da ficha e o ponto do pedido (4 casas). Pacote offline do app = `diag_campo_pacote` (cache `campo_pacote`).
- **Mapa das casas** (migração `20261123_diag_26_mapa_casas`; muda a regra antiga "mesa só vê quadrícula"): ponto = posição do INÍCIO
  da entrevista (já gravada). App: tela "Mapa da minha área" (`js/diag-mapa.js` — mapa leve próprio, SVG sem internet + satélite Google
  com sinal) com você, os setores e as casas dos setores em que a pessoa está designada (`fn_diag_campo_casas` no pacote): das dos
  colegas só ponto, data e recusa, nunca número/código/nome. **Quem gere** (`fn_diag_pode_gerir`) recebe
  todas as casas no app, mesmo sem designação (`20261222_diag_29`; antes o mapa vinha vazio). **Tocar no ponto abre o resumo com fotos** (app 2.6.0; **recusa = ponto vermelho com × branco**, contorno = de quem é,
  `20261222_diag_30`: `ficha_id` só para quem gere; `abrirCasa` em `js/diag-app.js`): quem gere = todas; entrevistador = só as próprias já enviadas. Lido na
  hora (precisa de internet e sessão), nunca guardado no aparelho e apagado da tela ao fechar. Conteúdo do resumo = peça única `js/diag-resumo.js`
  (`DiagResumo`), da mesa e do app: pergunta nova no resumo entra lá. Aviso "possível casa já visitada" a < 30 m (só aviso). Mesa: modo
  **Casas** (padrão, cor por entrevistador, abre a ficha; `fn_diag_campo_casas_mesa` em `diag_campo_painel`, só gerir) e **Quadrículas**.
  **Clicar no ponto abre o balão** (22/12/2026, `dgcTocarCasa`/`dgcBalao*` em `js/diagnostico-campo.js`): entrevistado, moradores, avisos, áudios sem
  transcrição, **fotos** (URL assinada, ampliam em `#dgc-foto-ov`), respostas de `PERGUNTAS` (`js/diag-resumo.js`) e "Abrir ficha completa". Lê as tabelas da Validação com a sessão
  de quem gere (sem função nova no banco). Ao lado do ponto (o mapa anda se não couber); mapa < 400 px = abaixo dele. `DiagMapa`: `posicao`, `mover`, `aoDesenhar`, `focavel`.
  Satélite = **Google** até o nível 21 (`FONTES` em `js/diag-mapa.js`); 3 quadros seguidos com erro ⇒ reserva **Esri**, só até o 17 e ampliada (18+ ela devolve
  quadro cinza com resposta 200 nas APAs).
  Consultor externo nunca vê ponto; treino fora; o ponto some com a retenção. As duas funções sem EXECUTE para cliente.

### Pulso da Equipe — questionário de engajamento por QR (⚠️ ler antes de mexer em `pulso_*`)

Migrações `20261006_pulso_equipe*.sql` (a `_c_perguntas` torna as perguntas personalizáveis); testes locais
`supabase/tests/pulso/rodar.sh` (v1 → migração c → testes das perguntas, inclusive a cópia do legado).
- **Quem faz o quê**: qualquer usuário ativo cria ciclo (`fn_pulso_criar_ciclo`, nav `pulso` para todos os perfis).
  Vê o resultado o **criador** (e os coeditores); super_admin/coordenação veem todos (só leitura). **Perguntas: só o criador edita**
  (`fn_pulso_salvar_perguntas`) e só **até a 1ª resposta** (`pulso:perguntas_travadas`). Encerrar/reabrir: criador
  ou super_admin (só status). Regras em `fn_pulso_pode_ver` / `fn_pulso_dono`.
  **Configuração do ciclo** (título, aceitar convidados, limite de convidados, prazo) segue a mesma trava das perguntas
  (migração `20261222_pulso_editar_ciclo`, testes em `supabase/tests/pulso/40_testes_editar_ciclo.sql`): só o criador, só até a
  1ª resposta (`pulso:ciclo_travado`), por `fn_pulso_alterar`; depois só status. Tela: botão "Editar ciclo" (`editarCiclo`/`salvarCiclo`).
  **Coeditores** (migração `20261223_pulso_coeditores` + `_sql_editor` do sino `pulso_coeditor` e do ROPA; testes
  `supabase/tests/pulso/50_testes_coeditores.sql`): o criador (ou super_admin) escolhe até 5 usuários ativos em `pulso_ciclo_editores`
  (sem policy nem grant; tirar = `ativo=false` + quem/quando), só por `fn_pulso_editores_salvar(ciclo, uuid[])`; lista em `fn_pulso_editores`.
  `fn_pulso_dono`/`fn_pulso_pode_ver` contam o coeditor, então ele faz tudo o que o criador faz (com as mesmas travas), menos gerir coeditores
  (`fn_pulso_pode_gerir_editores`). `fn_pulso_ciclos` traz `criador`, `coeditor`, `n_editores`. Novo coeditor é avisado no sino
  (`tarefa_observador` até colar o `_sql_editor`). Tela: botão "Quem pode editar"/"Coeditores" (`PU.editores`), selo `.pu-st.co`, `pulso.html?ciclo=<id>`.
- **Perguntas são dado do ciclo**: `pulso_ciclos.perguntas` (jsonb), padrão = `fn_pulso_perguntas_padrao()` (as 7
  originais, chaves q1…q6 + `texto`). Novo ciclo pode copiar as perguntas de outro que a pessoa enxerga
  (`p_copiar_de`) — mesma `chave` = mesma pergunta (série). Tipos: `escala` (1–5; `indice`, `invertida`), `nps` (0–10),
  `escolha` (única, 2–10 opções; grava o **índice** da opção) e `texto`; `obrigatoria`. Número livre (teto 40).
  Validação só no banco (`fn_pulso_validar_perguntas`). `js/pulso-perguntas.js` tem só rótulos e o alerta do editor.
- **Escolha única** que pede dado de perfil (idade, cargo, tempo, gênero…) pode reidentificar: o editor alerta
  (`pulsoRisco`), não bloqueia. Escolha e texto não são recortados por perfil.
- **Gestão**: `pages/pulso.html` + `js/pulso.js`: ciclos "Meus" e "Outros (acompanhamento)", editor de perguntas
  (tipo, tema, texto, opções, ordem, obrigatória/índice/invertida, restaurar padrão), QR em tela cheia com contador,
  resultado por tipo, expectativa (`pulso_espelho_v2`, só escalas), comentário → "Criar tarefa"
  (`tarefas.html?nova=1&titulo=&desc=`).
- **QR projetado (Pulso e Presença, 17/12/2026)**: peça comum `js/qr-projecao.js` (`QrProjecao.abrir(el)`/`fechar()`) + `css/qr-projecao.css`
  (prefixo `qrp-`; a janela ganha a classe `qrp` e o conteúdo fica em `.qrp-meio`). Cabeçalho = logos do topo à esquerda e a do projeto à
  direita (versão de fundo escuro); rodapé = parceiros numa faixa clara única (`DimaLogos.escalaParceiro`, a mesma da tela de entrada).
  O QR fica do maior tamanho que cabe entre os dois (`--qrp-qr`, `ajustarQR`). **Cubos 3D dos ODS e metas KM do projeto** (os que têm
  indicador: `matriz_itens.ods/metas_km`) flutuam devagar nas laterais, girando, em ordem aleatória (troca um a cada 18 s); antes de cada
  trecho o caminho é medido contra título, QR, contador, logos e botões — **nunca passam por cima**. Reduzir movimento = parados; ≤ 760 px = sem cubos.
  Texto novo dentro do QR vai em `.qrp-meio` (entra sozinho na medição).
- **Resposta**: `pages/pulso-responder.html?c=<token>` — **pública** (exceção ao padrão `#app`, sem `carregarUsuario()`),
  desenha as perguntas que `fn_publico_pulso_ciclo` devolve. Com sessão ⇒ perfil do cadastro; sem ⇒ entra (login na
  página, sai sozinho ao enviar) ou **convidado**. Grupo de perfil decidido no banco (`fn_pulso_grupo_atual`).
- **Anonimato**: respostas em `pulso_respostas_v2` (`respostas` jsonb `{chave: valor}`) **sem usuário nem hora** — não
  acrescentar coluna identificadora. Quem respondeu fica em `pulso_participacoes`, só para barrar duplicidade.
  `pulso_respostas`/`pulso_espelho` (colunas fixas) são **legado**: copiadas para as v2 com o mesmo id, não escrever.
  **Nenhuma tabela `pulso_*` tem policy nem grant** — tudo por RPC SECURITY DEFINER; anon só executa
  `fn_publico_pulso_ciclo`/`fn_publico_pulso_responder`.
- **Supressão**: `fn_pulso_resultado` não devolve nada com < 5 respostas; grupo < 5 vai para "demais" (se somar 5);
  textos por pergunta, embaralhados e sem perfil. `fn_pulso_metricas`: comprometimento = média ajustada (invertida =
  6 − média) das escalas com `indice` em 0–100; sintonia = 100 − dp médio ÷ 2 × 100; eNPS = 1ª pergunta `nps`
  (índice ausente ⇒ `null`, a tela esconde o cartão). Nunca recalcular no cliente.
- **Painel** (aba inicial de `pages/pulso.html`): indicadores, avisos (aberto sem resposta, faltam N para o resultado,
  fecha em < 24h, aberto há > 15 dias), tabela filtrável/ordenável (situação, meus/todos, busca) com ações por linha
  (QR, exportar, encerrar/reabrir, abrir) e evolução Comprometimento × Sintonia (SVG). Dados de `fn_pulso_ciclos`
  (inclui `ultima_resposta` = só o dia, e `n_exportacoes`). Aba **Ciclo** = detalhe.
- **Exportação** (`js/pulso-exportar.js`, migração `_d_exportacao`): **só agregados** via `fn_pulso_exportar(ciclo, formato)`
  (`xlsx` | `a4` | `pptx`; recusa com < 5 respostas, `pulso:exportacao_suprimida`) e `fn_pulso_exportar_lista()`
  (planilha dos ciclos visíveis). Cada chamada grava em `pulso_exportacoes` (quem, ciclo, formato, quando) na mesma
  transação. **Nunca exportar resposta individual.** Planilha = ExcelJS; A4 = janela + imprimir; PowerPoint =
  PptxGenJS 3.12.0 vendorizado (`js/vendor/pptxgenjs-3.12.0.bundle.js`, MIT), gráficos nativos editáveis. Bibliotecas
  carregadas só no clique (`puxLib`). Leitura/quadrante compartilhados em `pulsoLeitura()` (`js/pulso-perguntas.js`).
- ROPA: `TRAT-002`. ⚠️ O UPDATE do TRAT-002 da migração c está em `20261006_pulso_equipe_c_ropa_sql_editor.sql`
  (o `apply_migration` expira nele) — colar no SQL Editor; idem `20261006_pulso_equipe_d_ropa_sql_editor.sql` (inclui `pulso_exportacoes`).
- **Visual**: o painel usa o design system da mesa do Diagnóstico (`body.dgm` + `css/diagnostico-mesa.css`, tema
  `diag_tema` com seletor Claro/Escuro no topo) e componentes em `css/pulso.css` (cor nova = token no topo do arquivo;
  escala divergente `--pu-d1..5` validada para daltonismo nos dois temas). Ícones SVG por `pIc()`/`prIc()`, sem emoji.
  A página do QR segue `prefers-color-scheme`. ⚠️ Em comentário CSS não escrever `--x-*/` — o `*/` fecha o comentário
  e engole a regra seguinte (os tokens do tema claro sumiram por isso).

### Desempenho das páginas (07/12/2026 — ⚠️ ler antes de pôr script, biblioteca ou consulta nova numa página)
- **Carimbo de versão**: toda página referencia `.js`/`.css` locais com `?v=<hash do conteúdo>` (`node scripts/carimbar-versao.js`).
  O `vercel.json` manda o navegador guardar por 1 ano todo `/js` e `/css` com `?v=` (e `js/vendor/`, cujo nome já tem a versão);
  sem `?v=` segue o padrão da Vercel (pergunta ao servidor a cada página). **Mudou um .js/.css ⇒ rodar o script antes do commit**
  (o hook `.claude/hooks/carimbo.sh` barra o `git commit` com carimbo desatualizado). Arquivo novo na página: escrever só
  `<script src="../js/x.js">` e rodar o script; nunca editar o `?v=` à mão. Ficam de fora: `js/vendor/` (**arquivo de vendor nunca
  muda no lugar — versão nova = nome novo**), `pages/diagnostico-app.html` (versão pelo service worker) e `site-publico/`.
  `data/` (GeoJSON) = 1 h + revalida em segundo plano por 1 dia; `assets/` = 1 dia + 7 dias.
- **Supabase** = cópia fixa `js/vendor/supabase-js-2.120.0.js` (antes jsDelivr `@2`, versão flutuante). Atualizar = arquivo novo com a
  versão no nome + trocar nas páginas + `SHELL` do `diagnostico-sw.js` (VERSAO + 1) + `NOTICE`. Os testes interceptam `/js/vendor/supabase-js`.
- **Biblioteca grande usada só num botão** (planilha, PDF, .zip, shapefile): `await dimaLib('xlsx'|'jspdf'|'jszip'|'shp')` no clique
  (`DIMA_LIBS` em `js/config.js`), nunca `<script>` no `<head>`. Manual (`ajuda.js`) e guias (`guia-app.js`, `guias-plataforma.js`)
  entram com `defer` (menos em `ajuda.html` e no app de campo, que os usam ao abrir). O leitor de Word (mammoth) saiu de TDRs: não era usado.
- **Consultas**: o que não depende de outra resposta vai no mesmo `Promise.all` (cada `await` em sequência = uma ida e volta a mais).
  Não esperar o que a tela não precisa: registro de último acesso, serviço de fora (cotação do Financeiro em `buscarCotacaoHoje`) e
  e-mail/gravação automáticos (transição de Viagens em `verificarAutoTransicao`) rodam em segundo plano. Janela do TDR (`abrirTDR`)
  pede tudo de uma vez. `configuracoes_sistema` é lida uma vez por página (`DimaLogos.carregar` traz logos e `projeto_codigo`).
  `iniciarSino()` roda uma vez só por página (outras telas podem chamar; o 2º é ignorado). Função global com nome de outra (ex.:
  `carregarNotificacoes` em Viagens) substitui a do `layout.js` — usar nome próprio.
- **Código da página fica em `js/<página>.js`** (07/12/2026, etapa 2): o script grande que estava dentro de mapa, relatórios, viagens,
  Visão Geral (`js/dashboard.js`), TDRs, contratos, financeiro, fornecedores, atividades, matriz, configurações e repositório saiu para
  `js/<nome da página>.js` (o 2º script do mapa = `js/mapa-uc.js`), no mesmo ponto da página (a ordem não mudou). Assim o navegador guarda o
  código entre visitas. Onde este arquivo diz "função X em `pages/<p>.html`", ela está em `js/<p>.js`. Código novo de página vai no `.js`,
  nunca num `<script>` grande dentro do HTML (só o pequeno do tema no `<head>`).
- **Visão Geral desenha só a guia aberta**: `VG_RENDER` + `vgGarantir(guia)` (no `mudarAba`); Alertas e Cobertura saem logo (o número está
  na guia). Dado mudou ⇒ `vgRedesenhar(guia)`, nunca chamar `render<Guia>()` de uma guia que pode não ter sido aberta. A exportação desenha
  as que faltam (`VGExp.pronto` → `vgGarantirTodas`). Voltar a Minhas tarefas só relê se passou 1 minuto (`vgTarefasSeVelha`).
- **Tarefas**: `render()` troca só o painel `.tk` (o menu e a barra de cima são montados uma vez, no início, antes dos dados).
- **Janela do protocolo de Viagens** (`abrirDetalhe`): o que só depende do id sai num `Promise.all` (eram 8 consultas em fila).
- **Deploy**: `.vercelignore` tira do site a fonte do CNUC (`data/shp_cnuc*`, 113 MB), os scripts `data/*.py`, `tests/`, `scripts/`,
  `supabase/` e `docs/`. GeoJSON de `data/` com 5 casas decimais (≈ 1 m): `uc_acre`, `ti_acre` e `uc_zonas_acre` foram arredondados
  (recopiar do SIGUC = arredondar de novo).
- **Banco (medido em 07/12/2026)**: as consultas levam 1–15 ms com a conexão já usada e 100–700 ms na 1ª vez de cada conexão (catálogo
  frio; as conexões do PostgREST fecham quando ficam paradas). Menos pedidos por página vale mais que índice. Vínculos do menu
  (`fn_meus_vinculos`) ficam na aba por 10 min (`sessionStorage dima_vinculos`; só decidem o menu, os dados seguem o RLS).
  Resumo do site público: `fn_publico_resumo_home` guarda 10 min em `publico_cache` (sem policy nem grant; cálculo em
  `fn_publico_resumo_home_calc`, sem EXECUTE para cliente) — número novo no resumo = mudar o `_calc`. Patrimônio: permissões por
  `fn_pat_permissoes()` (as 4 `fn_pat_pode_*` juntas).
- **Medir**: `LIBS=<pasta node_modules com chart.js, xlsx, jspdf, leaflet…> node tests/desempenho/medir.js` (banco falso com 100 ms por
  consulta: consultas, etapas em sequência, ms até a tela, KB); `RAIZ=<worktree de outro commit>` mede a versão antiga para comparar.
  `tests/visao-geral/conferir.js` aceita `CHARTJS=<chart.umd.js local>` (sem internet).

### Mini gráficos nos números do topo (28/11/2026 — 15 telas)
- Telas: TDRs, Contratos, Financeiro, Produtos, Viagens, Atividades, Fornecedores, Matriz, Remanejamento, Acervo, Patrimônio,
  Auditoria, Pulso (painel), Integrações (só "Chamadas em 30 dias") e Repositório. **Sem gráfico de propósito**: Usuários (já tem a
  faixa por perfil), ROPA (registro legal), Presença e Diagnóstico (já têm gráficos logo abaixo dos números).
- **Caixa "Gráficos nos números do topo"** no menu do usuário (`js/layout.js`, `dimaGraficosNumeros`): liga/desliga em todas as telas,
  preferência só do aparelho (`localStorage dima_kpi_graficos`, `'0'` = desligado, padrão ligado). Desligado, `KpiG.bloco` devolve '' e
  cada tela volta ao quadro simples (as barras antigas reaparecem); `kg-in`/`kg-esq` sem `kg-tem` são `display: contents`. Toda tela
  com gráfico registra o redesenho com `KpiG.redesenho(fn)` — trocar a caixa redesenha na hora, sem recarregar. Tela nova: registrar.
- **Botão "Gráficos" na própria tela** (interruptor pequeno, à direita, logo acima dos números): mesma preferência da caixa do menu,
  os dois sempre iguais. Posto sozinho por `js/kpi-graficos.js` (observador acha as linhas da lista `LINHAS` — `.td-kpis`, `#rm-kpis`, … — e
  põe `.kg-ctl` antes; linha escondida = botão escondido). Linha de números nova: acrescentar o seletor em `LINHAS`.
- Cada quadro de número ganha, ao lado, um gráfico pequeno + uma **frase de leitura** (o que decidir). Peça única
  `js/kpi-graficos.js` (`KpiG.barras/colunas/faixa/anel/bala/dispersao/bloco`, `KpiG.brl`, `KpiG.diasDesde`) + `css/kpi-graficos.css`
  (prefixo `kg-`, carregar **depois** do CSS da página). SVG próprio, sem biblioteca; cor só `var(--token)`; o SVG é `aria-hidden` e a
  frase é texto do botão. Quadro: classe `kg-tem` + `<span class="kg-in"><span class="kg-esq">…</span>${KpiG.bloco(...)}</span>`;
  quadro estreito (≤ 205 px, container query) põe o gráfico embaixo. Quadro já desenhado: `KpiG.aplicar(container, graficos, chave)`
  embrulha o conteúdo e encaixa o gráfico. Funções por tela: `tdGraficos`, `ctGraficos`, `fiGraficos`, `prGraficos` (a consulta dos números
  de Produtos traz valor, vencimento e entregas), `viGraficos`, `atGraficos` (saldo só da `vw_saldo_atividade`), `foGraficos`, `mzGraficos`
  ("confirmar sobe" conta só indicador com contribuição pendente, igual ao número), `remGraficos`, `acvGraficos` (`acvAplicarGraficos`
  também no `redesenhar` do Acervo), `graficos` em `js/patrimonio.js` (valores da `vw_pat_bens`), `auGraficos`, `graficosPainel` (Pulso;
  índices de `fn_pulso_ciclos`), `inGraficos`, `rpGraficos`.
- O gráfico mostra **o que está dentro do número ou como ele se relaciona com outro** (fase, idade, prazo, concentração, planejado ×
  contratado, % pago × % do prazo), nunca repete o número. Só dado já carregado; saldo oficial continua na `vw_saldo_atividade`.
- Acertos junto: TDR "Em andamento" = submetido/correção/avaliação/revisão UNESCO (licitação conta em Aprovados; quadro e filtro usam
  `TD_GRUPO_ANDAMENTO`); "Atrasados" não conta cancelado (`tdAtrasado`); em Contratos os cliques "Contratado" e "Pago" filtram só vigentes.
- Conferir: `PW_CANAL=msedge node tests/kpi-graficos/conferir.js` (banco falso; computador/notebook/celular × claro/escuro; imagens em
  `tests/kpi-graficos/saida/`; `SO=produtos,matriz` roda só essas; confere também a caixa desligar/religar). Quadro sem gráfico de
  propósito entra em `SEM_GRAFICO` do teste.

### Sem faixa lateral nem caixa colorida (⚠️ vale para toda tela e relatório)
- **Nunca** faixa colorida na borda esquerda (`border-left: 2–4px solid <cor>`, `box-shadow: inset 3px 0 0`) em cartão, aviso, nota
  ou linha, nem **caixa de fundo tingido** na mesma cor do texto (`background: var(--erro-bg)` + texto vermelho etc.) — pedido do dono
  (28/11/2026: "cara de IA"). Estado/alerta = **texto colorido** (com ícone ou selo) dentro de cartão neutro (`--sup-2` + borda `--lin`;
  fora da mesa `--cinza-50` + `--borda`); nota/citação = texto secundário. Selos pequenos (`badge`, `pill`, `selo`) continuam tingidos.
  Ficam: separador de 1 px entre botões/painéis e a linha vertical das linhas do tempo. `css/guia-app.css` (SIGUC) não se edita:
  a nota do guia é neutralizada em `css/guias-plataforma.css` e `css/diagnostico-app.css`. `site-publico/` (outro autor) não foi mexido.

### TDRs — visual da lista e dos modais
- `pages/tdrs.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo via `seletorTema()`) e componentes em `css/tdrs.css` (prefixo `td-`; cor de cada fase = token
  `--td-*` no topo do arquivo, igual no indicador, no selo e na barra). Ícones SVG por `tdIc()` (e `<i data-ic>` no HTML
  fixo), sem emoji. A página não tem mais `<style>` próprio: estilo novo vai em `css/tdrs.css`, nunca cor solta no JS.
- Modais: classe **`td-ov`** (escopo do tema, está no seletor de `diagnostico-mesa.css`) + `role="dialog"`/`aria-modal`.
  Modal novo sem `td-ov` fica sem cor no `.btn-primary`. Foco, Esc (fecha só o de cima) e Tab presos no modal vêm de um
  observador da classe `.aberto` (`tdModalAbriu`/`tdModalFechou`) — não precisa código por modal.
- Texto do usuário (objeto, comentário, diff de versão, análise do agente, nome de anexo) sempre por `esc()`.
- **Valor obrigatório** (migração `20261020_tdr_valor_obrigatorio`, `trg_tdr_exige_valor`): TDR não nasce sem `valor_brl`/`valor_usd` > 0,
  não apaga o valor e, sem valor, não muda de fase (só para `cancelado`) — `TDR_SEM_VALOR`. Na tela, "Valor R$" é obrigatório no novo TDR.
- Cartão do TDR = `cardTDR(t)`; diferença negativa TDR × contratos aparece como "Contrato acima do TDR" (mesmo termo do razão).
  **Redesenho 29/11/2026**: linha do tempo `.td-tl` com a **data em que entrou em cada fase** (`tdFasesDatas(t)`: última troca em
  `tdr_acoes.status_novo`, embutida na lista como `fases_reg:tdr_acoes(status_novo,criado_em)`, com "N×" se entrou mais de uma vez;
  sem registro: rascunho = `criado_em`, licitação = `dt_licitacao`, contratado = `dt_contratacao`; correção sem registro num TDR que tem
  registros = "não houve"); "há N dias" na fase atual e dias do rascunho ao contrato. Valores numa faixa sem caixas (`.td-din`, acima do
  TDR em texto âmbar). Contrato em uma linha (`.td-ctr`: número/fornecedor · barra de 4 px + % utilizado · situação + total; legenda
  embaixo). Celular: linha do tempo rola de lado e abre na fase atual. Conferir: `NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge
  node tests/tdr-cartao/conferir.js` (banco falso; imagens em `tests/tdr-cartao/saida/`).
- **TDR cancelado** no cartão: cartão neutro, selo `.td-selo-fase` vermelho sólido com X e texto em vermelho (`--td-canc`), sem opacidade;
  no lugar da barra de fases, data/motivo/pedido do cancelamento `efetivado` (`cancFeitos`, carregado junto com `cancVivos`); valor R$/US$
  riscado (`.td-riscado`) + "Valor liberado — não compromete mais o saldo da atividade".

### TDR — fases, devolução e rastro (⚠️ ler antes de mexer na fase do TDR)
Plano completo da construção do documento em `docs/tdr/plano-construcao.md` (abordagem A: editor por seções + revisões,
propostas e comentários imutáveis no banco + ida e volta do .docx; protótipo publicado como artifact "Construção do TDR").
**Fase 0 no ar (29/11/2026)**, migração `20261129_tdr_00_fluxo_fases` (+ `_sql_editor`), testes `supabase/tests/tdr/10_fluxo_fases.sql`
(rodados em produção dentro de transação desfeita):
- **`tdrs.status` só muda por função** (`trg_tdr_guarda_fase`, chave `dima.tdr_fase='rpc'`; as chaves `dima.licitacao` e
  `dima.tdr_cancelamento` continuam valendo). UPDATE direto da fase dá `TDR_FASE`. Nunca voltar a gravar a fase pela tela.
- **Mudar de fase = Edge Function `tdr-fase`** (senha conferida no servidor, mesmo bloqueio `fn_rem_senha_bloqueada_ate`) →
  `fn_tdr_mudar_fase(usuario, tdr, para, motivo, hash, dt)` (só service_role). Matriz: rascunho/correção → submetido (quem edita);
  submetido → em_avaliacao (coordenação, "sem o agente"); submetido/em_avaliacao/em_revisao_unesco → pendente_correcao (coordenação,
  **motivo ≥ 20**, `TDR_MOTIVO`; da UNESCO grava `retorno_unesco`); em_avaliacao → em_revisao_unesco; em_revisao_unesco → aprovado;
  em_licitacao → contratado (data + contrato não cancelado ligado, `TDR_SEM_CONTRATO`). Hash `fn_tdr_hash` (o que a pessoa viu;
  mudou ⇒ `DOCUMENTO_ALTERADO`). Nomes antigos (`ajustes`, `enviado_unesco`, `retorno_unesco`, `revisao_interna`) contam como os atuais.
- Análise do agente: `analisar-tdr` chama `fn_tdr_fase_agente` (só service_role; reprovado → pendente_correcao, senão em_avaliacao;
  `tdr_acoes` em nome de quem submeteu, porque o agente não tem conta). Se a análise falha, o TDR **fica em submetido** (botões
  "Analisar de novo" e, para a coordenação, "Abrir avaliação sem o agente" / "Devolver").
- `fn_registrar_acao_tdr` **não muda mais a fase** (recusa ação de fase); só registra ação que não é de fase.
- **Quem edita** = `fn_tdr_pode_editar` (policy `tdrs_update`): coordenação/super_admin com o módulo; técnico que é criador,
  elaborador, responsável do TDR ou responsável/substituto da atividade, só em rascunho e pendente_correcao. Quem vê = `fn_tdr_pode_ver`
  (= `tdrs_select`). A tela pergunta `fn_tdr_pode_editar` para mostrar os botões (`tdrPodeEditar`).
- **Avisos**: `fn_tdr_avisar` → equipe do TDR (`fn_tdr_equipe`: criador, elaborador, responsável, responsável/substituto da atividade,
  `tdr_responsaveis`) + coordenação na submissão; link `tdrs.html?tdr=<id>`.
- **Rastro**: troca do arquivo do TDR gera `tdr_acoes` 'editado' com o caminho antigo (`trg_tdr_arquivo_rastro`; o arquivo nunca é
  enviado por cima — `upsert: false`); anexo sai com `ativo=false` + motivo por `fn_tdr_anexo_remover` (a tela filtra `ativo`);
  `tdr_versoes` lida só por quem vê o TDR, autor = login (`trg_tdr_versao_autor`), sem contratos/fornecedores/atividade no retrato.
- `corrigir-tdr` só na elaboração/correção, para quem edita, gravando com a sessão da pessoa; `importar-arquivo-drive` grava o TDR com
  a sessão da pessoa. Editor antigo `pages/revisar-tdr.html` desligado (redireciona para `tdrs.html?tdr=`).
- TDR 1.5.2-002 ficou em `enviado_unesco` (sem valor: `trg_tdr_exige_valor` impediu a correção do nome); a função já o trata como em revisão.

**Fase 1 no ar (29/11/2026) — documento do TDR**, migração `20261129_tdr_01_documento` (+ `_01b` e `_sql_editor`), testes
`supabase/tests/tdr/20_documento.sql` (19 passos, produção em transação desfeita), tela `js/tdr-documento.js` (aba **Documento**):
- Tabelas `tdr_doc_revisoes` (numeradas, `conteudo` = `{secoes:[{codigo,titulo,texto}]}`, SHA-256), `tdr_doc_propostas` (troca do texto de
  UMA seção, antes/depois, P-001… por TDR), `tdr_doc_comentarios` (por seção, resposta em um nível, resolver), `tdr_doc_arquivos`, `tdr_doc_eventos`
  (trilha; `clock_timestamp()`). Leitura = `fn_tdr_pode_ver`; **nenhuma escrita pelo cliente** (sem grant/policy); revisões, eventos e arquivos não
  se alteram; proposta e comentário só mudam de situação com a chave `dima.tdr_doc='rpc'`. Exclusão só em cascata do `apagar_tdr` (`_sql_editor`).
- **Os campos de texto de `tdrs` (objeto, escopo, formação, experiência, área, equipe, atestados) são cache da revisão vigente**
  (`trg_tdr_doc_guarda_campos`, `TDR_DOC`): só `fn_tdr_doc_nova_revisao` grava. TDR novo nasce com a revisão 1 (`trg_tdr_doc_inicial`); os 24 em
  construção ganharam a revisão 1 na carga; os encerrados não têm documento (aba mostra aviso).
- Seções = `tdr_doc_secoes_modelo` (por enquanto os campos antigos via `campo_legado`; o modelo oficial PF/PJ entra como seções novas).
- Regras em `fn_tdr_doc_pode_u` (`fn_tdr_doc_pode` para a tela): **editar direto** = a elaboradora (`elaborador_id`, senão `criado_por`) na
  elaboração/correção ⇒ revisão nova; **propor** = quem edita, a equipe e a coordenação (elaboração) / equipe e coordenação (avaliação);
  **decidir** = elaboradora, responsável/substituto da atividade ou coordenação (elaboração), só coordenação depois; **nunca quem propôs**.
  Proposta sobre texto que mudou vira `superada`. `fn_tdr_mudar_fase` recusa enviar à UNESCO/aprovar com proposta pendente
  (`PROPOSTAS_PENDENTES`) e grava o marco (evento `fase` com revisão e hash).
- RPCs da tela: `fn_tdr_doc_salvar(tdr, textos{codigo|campo: texto}, justificativa≥10, base)` (base velha ⇒ `DOCUMENTO_ALTERADO`), `fn_tdr_doc_decidir`
  (recusa com motivo ≥ 10), `fn_tdr_doc_retirar`, `fn_tdr_doc_comentar`, `fn_tdr_doc_resolver`, `fn_tdr_doc_arquivo` (confere o objeto no
  storage e o SHA-256 calculado no navegador), `fn_tdr_doc_historico` (tudo da aba). O agente só propõe: `corrigir-tdr` →
  `fn_tdr_doc_propor_agente` (service_role, origem `agente_ia`, autor = quem acionou); a revisão guiada grava por `fn_tdr_doc_salvar`.
- Avisos no sino `tdr_proposta`, `tdr_proposta_decidida`, `tdr_comentario` (sem o `_sql_editor` o sino fica mudo; nada mais para).
  `tdr_versoes` ficou como histórico antigo (só TDR sem documento ainda grava lá). ROPA TRAT-012.

**Fase 2a no ar (29/11/2026) — modelos oficiais**, migração `20261129_tdr_02_modelos`, testes `supabase/tests/tdr/30_modelos.sql` (16 passos,
produção em transação desfeita). Catálogo e regras em `docs/tdr/modelos.md`:
- `tdr_doc_modelos` (`provisorio` = campos antigos; `pf_ci_produto` = edital de consultor individual, TR no Anexo I; `pj_bens` = convite de
  licitação, TR no Anexo VI; PJ serviços a enviar). Modelo **publicado é imutável** (`trg_tdr_doc_modelo_imutavel`): mudar seção = versão nova.
- `tdr_doc_secoes_modelo` ganhou `modelo`, `numero` (texto exibido), `nivel`, `parte`, `tipo` (`titulo|texto|campos|tabela_*|marcacoes|fixo|auto`),
  `esquema`, `texto_padrao`, `dados_padrao`, `campo_cache` (campo de `tdrs` que a seção alimenta; `campo_legado` ficou só no provisório,
  porque é único) e `sobra` (seção que recebe o texto sem destino). Códigos com prefixo do modelo (`pf1.*`, `pj1.*`).
- `tdrs.doc_modelo` só muda por função (`trg_tdr_guarda_modelo`, chave `dima.tdr_doc`). TDR PF novo nasce em `pf_ci_produto`; PJ nasce no
  provisório. Os 24 de 29/11 ficaram no provisório até alguém passar.
- Revisão no modelo oficial: `{modelo, secoes:[{codigo,titulo,texto}|{codigo,titulo,dados}]}` (fixo/auto/título não entram). `fn_tdr_doc_nova_revisao`
  atualiza o cache por `coalesce(campo_cache, campo_legado)` do modelo do TDR; `fn_tdr_doc_registrar` só aceita seção `texto` do modelo do TDR
  (quadro/tabela ⇒ erro "quadro ou tabela" até a Fase 2b); `fn_tdr_doc_com_texto` preserva as outras chaves do conteúdo.
- **Passar para o modelo** = `fn_tdr_doc_migrar(tdr, modelo, justificativa≥10, base)`: quem edita o TDR ou coordenação, só na elaboração/avaliação,
  sem proposta pendente; revisão nova `importacao` com o texto levado pelo `campo_cache` (PF: área de atuação → quadro); o resto vai para a seção
  `sobra` com "[Trazido do modelo antigo — revisar]". Destino mostrado na tela = `DESTINO` em `js/tdr-documento.js` (mudou no SQL ⇒ muda lá).
- **Conferência** = `fn_tdr_doc_conferir(tdr)` (lista de `{secao, numero, titulo, msg}`): obrigatórias, campos obrigatórios dos quadros, PF (produtos:
  soma = valor do TDR, prazos crescentes e ≤ duração, títulos distintos; critérios = 100; demais etapas ≤ 30%), PJ (lotes com itens completos,
  entrega para todo lote, parcelas especiais = 100%). Na 2a só avisava; desde a 2b trava o envio (ver abaixo). Regra nova entra na função.
- Tela: aba Documento mostra o modelo, as pendências, "Passar para o modelo oficial" (prévia + justificativa) e, no oficial, as seções na ordem do
  modelo com partes (quadro, edital, Anexo I/VI, textos oficiais), quadros e tabelas **só leitura** e textos fixos recolhidos. A aba de campos
  rotula cada campo com o número da seção (`rotuloDoc`) e esconde campo sem seção no modelo.

**Fase 2b no ar (29/11/2026) — editores de quadros e tabelas**, migrações `20261129_tdr_03_quadros` + `_03b_numero_inteiro`, testes
`supabase/tests/tdr/40_quadros.sql` (15 passos, produção em transação desfeita):
- Quadro/tabela/marcações gravam só por `fn_tdr_doc_salvar_dados(tdr, secao, dados, justificativa≥10, base)`: elaboradora na elaboração = revisão
  nova direta; os demais = proposta (mesma regra do texto). O banco normaliza pelo esquema (`fn_tdr_doc_norm_dados`/`_norm_linha`/`_norm_valor`):
  só chaves do esquema, número é número (inteiro fica inteiro), lista fechada só aceita as opções, lista de textos vira array, parcelas viram
  números, limites (60 linhas, 30 lotes). Tipo de coluna novo ⇒ ensinar `fn_tdr_doc_norm_valor` e `campoEd` (`js/tdr-documento.js`).
- Proposta de dados: `tdr_doc_propostas.dados_antes/dados_depois` (jsonb) + `antes/depois` em texto "chave: valor" (`fn_tdr_doc_dados_texto`) para a
  diferença; `fn_tdr_doc_decidir` aplica texto ou dados e marca `superada` se a seção mudou. Ler dados de uma seção: `fn_tdr_doc_dados(conteudo, secao)`.
- Campo de quadro com `campo_cache` (área de atuação do PF) atualiza `tdrs` em `fn_tdr_doc_nova_revisao`.
- **Trava**: `trg_tdr_doc_pendencias` recusa (`MODELO_PENDENTE`) levar TDR do modelo oficial a submetido, em revisão UNESCO ou aprovado com
  pendência de `fn_tdr_doc_conferir`. TDR no provisório não é afetado. `tdrErroTexto` tira qualquer código do começo da mensagem.
- Tela: "Editar"/"Propor alteração" em cada quadro; editor por esquema (`D.ed`, caminho `data-p`, `edOp` mais/tirar/subir/descer), soma ao vivo de
  produtos e pontos, nome do lote sugerido no cronograma; proposta de dados mostra "Ver o quadro antes e depois".
- **Seções de texto do modelo oficial** também têm "Editar"/"Propor alteração" na aba Documento (`editarTexto`/`salvarTexto` →
  `fn_tdr_doc_salvar` com `{<codigo da seção>: texto}`); a aba de campos só tem as seções antigas (com `campo_cache`). Faltava (03/12/2026).

**Fase 2c no ar (29/11/2026) — modelo PJ de serviços**, migração `20261129_tdr_04_pj_servicos`, testes `supabase/tests/tdr/50_pj_servicos.sql` (9 passos):
- `pj_servicos` (prefixo `pj2.`, 31 seções) = Solicitação de Proposta (RFP) da UNESCO, TR no **Anexo III** (referência: Edital UNES 2604/2026, ATER).
  Quadro `pj2.dados` (parte `rfp`): método, **pontuação técnica máxima** (total da tabela 7.3), pontuação financeira, nota mínima, vigência,
  validade, operação conjunta. Produtos com **parcela (%)** (coluna `pct`, tipo `percentual`), equipe mínima e habilitação técnica em tabela.
  O que é próprio do serviço (3.1, equipe, linhas da equipe na pontuação) fica para cada TDR; anexos I, II, IV, VI, VII só com descrição.
- TDR PJ no provisório escolhe entre `pj_bens` e `pj_servicos` na passagem.
- Conferência PJ serviços: parcelas = 100%, prazos crescentes e ≤ vigência, produto com atividades, títulos distintos, equipe completa, matriz de riscos
  não vazia, Σ pontos da 7.3 = pontuação técnica do quadro. Em PF e PJ serviços: faixa com mais pontos que o item.
- `tabela_entregas`/`tabela_riscos` = **tabela genérica** (tela e normalização pelas colunas do esquema); seção nova de tabela simples usa uma delas
  (o check de `tipo` não muda sem DROP). Tela: `TR_ANEXO` (título do TR por modelo), `temPct`/`metaPontos`/`textoSoma`, `DESTINO.pj_servicos`.

**Fase 3 no ar (29/11/2026) — ida e volta do Word**, migrações `20261129_tdr_05_word` + `_05b_download`, testes `supabase/tests/tdr/60_word.sql` (6 passos),
módulo **`js/tdr-docx.js`** (`TdrDocx.gerar/ler`, JSZip 3.10.1 carregado no 1º uso; o .docx nunca passa por servidor de terceiros):
- **Baixar Word** (todos que veem): revisão vigente na ordem do modelo; cada seção editável num **controle de conteúdo** do Word com etiqueta
  `dima:<código>` (texto = parágrafos; quadro/tabela = tabela montada pelo esquema; lotes = "Lote: nome" + tabela; marcações = Sim/Não + "Rótulo: valor";
  faixas = "pts | % | rótulo"). Fixos/automáticos fora dos controles (não voltam). Propriedades `dima_tdr_id`, `dima_revisao`, `dima_sha256`, `dima_modelo`,
  `dima_numero`. Download registrado por `fn_tdr_doc_arquivo('download', 'gerado:<nome>')` — o arquivo baixado não é guardado.
- **Enviar Word editado** (quem edita ou propõe) e **Registrar retorno da UNESCO** (coordenação, TDR em revisão UNESCO): o navegador lê por etiqueta,
  aceita as marcas de revisão (w:ins entra, w:del sai), pega autores das marcas e comentários do Word (presos à seção onde começam), compara com a
  **revisão de origem** e com a vigente (mudou nos dois ⇒ conflito, só entra se marcado) e mostra a prévia; nada grava antes de confirmar. Gravar =
  upload em `tdrs-arquivos/tdr-<id>/doc/<uuid>.docx` (`upsert:false`) + `fn_tdr_doc_importar(...)` numa transação: arquivo conferido no storage com
  SHA-256, texto por `fn_tdr_doc_registrar`, quadros normalizados, comentários `[Comentário no Word — autor]`. Elaboradora na elaboração ⇒ revisão nova
  direta (`importacao`); demais ⇒ propostas origem `arquivo`; UNESCO ⇒ origem `unesco`, que **quem trouxe o arquivo pode decidir** (o texto é da
  UNESCO; `fn_tdr_doc_decidir`/`historico` tratam `origem='unesco'` sem a regra de autor). Arquivo sem as caixas da plataforma é recusado na tela.
- Mudou o desenho de uma tabela no Word ⇒ mudar o gerador e o leitor juntos (`dadosWord` × `lerDados`, mesmo arquivo).
- `_05b` corrigiu a Fase 1: `fn_tdr_doc_arquivo` com tipo `download` quebrava ("record o is not assigned yet") e o download nunca era registrado.

**Fase 4 no ar (29/11/2026) — relatório, IA e auditor**, migração `20261129_tdr_06_auditor`:
- **Histórico (A4)** na aba Documento (`TdrDoc.relatorioA4`, FolhaA4 paisagem, selo TDR): documento (modelo, revisão vigente, SHA-256), revisões, propostas
  (autor, origem, decisão, texto anterior e proposto), comentários, arquivos (SHA-256/ETag) e a trilha de eventos — só o que a aba já leu do banco.
  `pages/tdrs.html` passou a carregar `js/folha-a4.js`.
- **IA lê a revisão**: `analisar-tdr` (v27) e `sugerir-correcoes-tdr` (v17) montam o conteúdo de `tdr_doc_revisoes` (`textoDaRevisao`: seções na ordem
  do modelo, quadros/tabelas em "chave: valor"), passando por `redigirDadosPessoais`; sem documento, caem no .docx como antes.
- **Auditor**: `fn_auditoria_tdr_documento()` (só service_role), agente 10 do `auditor-ia` (v25), domínio `tdr_contrato`, título "TDR (documento): …":
  na UNESCO sem marco do envio (alto); TDRs na UNESCO enviados antes da ferramenta (info, uma linha); arquivo sem SHA-256 (médio); proposta pendente
  > 15 dias (médio); comentário aberto > 30 dias (baixo); depois de submetido com pendência no modelo (médio); em elaboração ainda no provisório (info,
  uma linha). Regra nova do documento do TDR entra na função SQL.
- Deploy das Edge Functions pelo MCP: o `_shared/autorizacao.ts` vai **embutido** no `index.ts` (como as versões publicadas); o repositório guarda a
  versão com `import`. Antes de publicar, conferir que a versão do repositório é a publicada (data do último commit × `updated_at`).

**Fase 5 no ar (03/12/2026) — ler o documento anexado e completar as seções** (pedido do dono: "o que está em branco no formulário consta no
documento carregado"), migração `20261214_tdr_07_leitura_documento` (+ `_sql_editor`: chave de `tdr_doc_leituras` para `tdrs` com cascata),
testes `supabase/tests/tdr/70_leitura.sql` (10 passos, produção em transação desfeita), Edge Function **`ler-tdr-documento`**:
- Só no **modelo oficial** e só quem edita direto ou propõe (`fn_tdr_doc_pode_u` direta/propor); arquivo do TDR `.docx`/`.pdf` em `tdrs-arquivos`
  (link do Drive não). `fn_tdr_doc_leitura_criar(tdr)` abre a leitura (uma em andamento por TDR, 12 por pessoa/dia) → a tela chama a Edge
  Function com `leitura_id` (só quem pediu, até 10 min) → segundo plano (202) → a tela acompanha por `fn_tdr_doc_leitura(id)` (só quem pediu).
- A função lê o arquivo (Word com as **tabelas em linhas "célula | célula"**, texto apagado nas marcas de revisão fora; PDF até 60 páginas;
  PDF digitalizado recusado), tira CPF/CNPJ/e-mail/telefone, manda à IA (`claude-opus-5-5`, structured output) as seções do modelo com a
  situação de cada uma (VAZIA / COM PENDÊNCIA / já preenchida, de `fn_tdr_doc_leitura_contexto`, só service_role) e o formato de cada quadro.
  A IA devolve o texto **copiado** do documento + o **trecho** de onde tirou; o trecho é conferido no texto (exato, outra parte, aproximado
  ≥ 80% das janelas de 6 palavras) e mede-se quanto do texto proposto está no documento (`cobertura`); `conferido` = trecho achado ou
  cobertura ≥ 60%. Quadro/tabela passa por `fn_tdr_doc_norm_dados` (o que não passa vira `erro_dados`). Resultado em `tdr_doc_leituras`
  (sem policy nem grant; SHA-256 do arquivo calculado no servidor, tokens e custo por `fn_ia_preco`). Nada muda no TDR.
- **Prévia** (`desenharLeitura` em `js/tdr-documento.js`): vêm marcadas só as seções **vazias ou com pendência** cujo trecho foi conferido;
  quadro de campos só **completa os campos vazios**; tabela/lotes que já têm linhas são trocados só se a pessoa marcar; texto editável antes de
  gravar; soma dos produtos × valor do TDR e prazos fora de ordem aparecem como aviso. Aplicar = `fn_tdr_doc_aplicar_leitura(leitura, textos,
  dados, justificativa≥10, base)`: só seções que vieram da leitura, base velha ⇒ `DOCUMENTO_ALTERADO`; arquivo registrado em `tdr_doc_arquivos`
  (tipo `arquivo_tdr`); elaboradora na elaboração ⇒ revisão nova `importacao`; os demais ⇒ propostas origem `arquivo`. Descartar =
  `fn_tdr_doc_leitura_descartar`.
- "Passar para o modelo oficial" tem a caixa **"Em seguida, ler o documento anexado"** (marcada quando há anexo legível): migra e já abre a leitura.
- ROPA TRAT-012 ganhou `tdr_doc_leituras` e a Anthropic como operadora (texto sem CPF/CNPJ/e-mail/telefone).
- Mudou o formato de um quadro (esquema)? A descrição para a IA sai do esquema sozinha (`formatoSecao`); tipo de coluna novo ⇒ ensinar `formatoValor`.

### Licitação do TDR em rodadas (⚠️ ler antes de mexer em licitação)
- Migração `20261013_licitacao_rodadas` (+ `_b_acoes`). Cada envio é uma rodada em `tdr_licitacao_rodadas` (modalidade, processo,
  abertura, `edital_url`, fundamento/justificativa, `prazo_em` + `prazo_original`, `situacao` aberta | com_propostas | deserta |
  fracassada | sem_proposta | cancelada, `n_propostas`, `medida` relancada | cancelamento | contratado). Prorrogações em
  `tdr_licitacao_prorrogacoes` (só inclusão); lista curta e quem propôs em `tdr_licitacao_empresas` (contato = dado pessoal, TRAT-003,
  `fn_trg_audit`; sair da lista = `ativo=false`). **Nunca gravar valor de proposta.** Leitura = quem vê o TDR; escrita só pelas RPCs
  `fn_lic_enviar/editar/prorrogar/resultado/relancar`, permitidas a super_admin/coordenação ou responsável/substituto da atividade (`fn_lic_pode`).
- **Modalidades da UNESCO** (migração `20261209_licitacao_unesco`, aplicada 02/12 por outra sessão; tela só no deploy de 02/12): só aceita
  Contratação direta (≤ US$ 5 mil), RFQ (< 50 mil), RFP (< 150 mil, prazo ≥ 30 dias), Concorrência internacional (≥ 150 mil, ≥ 45 dias,
  jornal/UNDB/UNGM em `publicacoes`), Seleção de consultor individual (só PF) e Contratação direta por fonte única (= inexigibilidade);
  nomes antigos só valem em rodada antiga. `fn_lic_orientacao(tdr)` dá a faixa pelo US$ do TDR, a sugerida e o aviso de fracionamento;
  PJ abaixo da faixa exige `justificativa_faixa` ≥ 30; RFP/internacional com < 3 propostas exige observação ≥ 20.
  Regras em `fn_lic_classe`/`fn_lic_validar`/`fn_lic_prazo_minimo` (banco) e `LIC_REGRA`/`LIC_UNESCO` (tela, `js/tdr-licitacao.js`). Mudou num ⇒ muda no outro.
- **Link do edital é opcional e a licitação já encerrada pode ser lançada** (migração `20261210_lic_retroativo_edital_opcional`, pedido do dono
  02/12): links (edital, UNDB, UNGM) só têm o formato conferido; abertura e prazo podem estar no passado, só a abertura não passa do
  encerramento (`fn_lic_abertura_ok`); prorrogação também pode ser no passado (depois do prazo atual). Prazo já vencido (ou "Contratação já
  encerrada" marcada, sem prazo) ⇒ `tdr_licitacao_rodadas.retroativo = true`: sem prazo mínimo, sem aviso no sino/e-mail do edital, sem tarefa
  de contatar as empresas e sem tarefa de resultado sem prazo; a tela abre o registro do resultado em seguida. Selo "Registro de licitação já
  encerrada". Testes: `supabase/tests/licitacao/10_retroativo.sql` (produção em transação desfeita) e `node tests/tdr-licitacao/conferir.js`.
- **Corrigir registro e anular rodada** (migração `20261211_lic_correcao_anulacao`, pedido do dono 02/12: só super_admin, com senha):
  Edge Function `tdr-fase` (v2) `acao:'corrigir_licitacao'` → `fn_lic_corrigir(usuario, rodada, p, motivo≥20, hash)` e `acao:'anular_licitacao'` →
  `fn_lic_anular` (só service_role; senha e bloqueio iguais aos da fase; hash `fn_lic_hash` = `fn_lic_estado` da rodada + anulada/medida/correções,
  mudou ⇒ `DOCUMENTO_ALTERADO`). **Corrigir** vale para qualquer rodada não anulada (também encerrada): modalidade, processo, abertura, links,
  publicações, fundamento/justificativas, **prazo sem virar prorrogação**, lista curta e, havendo resultado, situação, nº de propostas, quem propôs
  e observação; as regras da UNESCO seguem (faixa só se a modalidade muda; prazo mínimo só se o novo prazo é futuro, mudou e a rodada não é
  retroativa; RFP/internacional < 3 propostas pede observação). Limites: rodada relançada/cancelada por falta de êxito não vira "com propostas";
  TDR contratado mantém a última rodada "com propostas". Sem mudança ⇒ recusa. Não avisa ninguém (chave `dima.lic_correcao='1'` cala o aviso do
  link); ajusta as tarefas (resultado com prazo adiado para o futuro, medida ao virar/deixar de ser sem êxito) e espelha no TDR a rodada vigente.
  Cada correção = linha em `tdr_licitacao_correcoes` (`campos` = {campo: {antes, depois}}, só inclusão, lida por quem vê o TDR, TRAT-003) +
  `tdr_acoes`; `tdr_licitacao_rodadas.n_correcoes/corrigida_em/por`. **Anular** (lançada por engano): só a última rodada não anulada de TDR
  `em_licitacao`, sem medida, sem contrato não cancelado e sem pedido de cancelamento vivo ⇒ `situacao='cancelada'` + `anulada` (+ `anulada_em/por/
  motivo`), tarefas canceladas, TDR volta a `aprovado` com os campos de licitação limpos; o número não é reaproveitado. Rodada anulada sai de
  `fn_editais_licitacao`, do T5 e do A5, e não se corrige. Tela: botões "Corrigir registro"/"Anular rodada" (`licBotoesSuper`) no quadro e nas
  rodadas anteriores; correção = `#modal-licitacao` no modo `corrigir` (`licAbrirCorrigir`/`licSalvarCorrecao`, só manda o que mudou), anular =
  `#modal-lic-anular`; histórico em `licCorrHist`. Testes: `supabase/tests/licitacao/20_correcao_anulacao.sql` (11 casos, produção em transação
  desfeita) e `node tests/tdr-licitacao/correcao.js`.
- `tdrs.status → em_licitacao` só por `fn_lic_enviar` (`trg_tdr_guarda_licitacao`, chave `dima.licitacao='rpc'`). Os campos
  `modalidade_licitacao/numero_processo/dt_licitacao` espelham a rodada vigente. TDR contratado/cancelado fecha a rodada e as tarefas
  (`trg_tdr_licitacao_fase`). Relançar grava também em `tdr_licitacoes` (histórico usado pela cadeia de cancelamento).
- Tarefas (`entidade_tipo='tdr_licitacao_rodada'`): "Registrar resultado" no vencimento do prazo (cron `licitacao-prazos`, `fn_lic_rotina`,
  de hora em hora; aviso no sino 2 dias antes) ou no envio quando não há prazo (15 dias); "Definir medida" ao registrar deserta/fracassada/
  sem proposta. O sistema conclui/cancela as tarefas (`fn_lic_fechar_tarefa`). `tdr_acoes.acao` só aceita a lista fechada do check —
  eventos da licitação usam `'em_licitacao'` com o comentário (mudar o check exige DROP no SQL Editor).
- Tela: quadro "Nª rodada" no modal do TDR (`licBloco`), selo no cartão (`licSelo`), janelas `#modal-licitacao` (enviar/editar),
  `#modal-lic-prorr`, `#modal-lic-res`, `#modal-lic-rel`. Relatório T5 "Licitações e contratações diretas" (grupos TDRs e Orçamento).
  `tdrs.html?tdr=<id>` abre o TDR (link do sino). `fn_tdr_licitacao_sem_exito` (fluxo antigo) não é mais usada pela tela.
- **Editais publicados e aviso** (migração `20261123_lic_editais_aviso` + `_sql_editor` do sino; só daqui para frente, nada retroativo):
  rodada nova (`trg_lic_rodada_aviso`) ou link do edital novo/trocado em rodada aberta avisa no sino (`fn_lic_avisar_edital`, tipo
  `licitacao_edital` — `tarefa_prazo` até colar o `_sql_editor`) responsável + substituto ativos da atividade, coordenação e super_admin
  (`fn_lic_destinatarios`), menos quem fez; o e-mail sai pela `enviar-email-tarefa` `{evento:'edital', rodada_id}` (só se o banco avisou há
  < 15 min; marca `email_edital_em`/`email_contato_em`), chamada pela tela depois de `fn_lic_enviar`/`fn_lic_editar` e do botão Notificar
  (`fn_lic_notificar_edital`, quem `fn_lic_pode`). Empresa da lista curta (ativa, convidada, rodada aberta) ⇒ `trg_lic_empresa_contato` cria
  uma vez a tarefa "Contatar as empresas da lista curta — TDR X" (`tdr_licitacao_rodadas.tarefa_contato_id`, responsáveis = responsável e
  substituto, prazo = prazo − 2 dias) e **uma subtarefa por empresa** com nome e contato; rodada que sai de `aberta` fecha a tarefa (concluída
  se todas as subtarefas feitas, senão cancelada). Painel **"Editais publicados"** em Minhas tarefas da Visão Geral (`renderEditais`, um abaixo do outro, mais novo primeiro por `criado_em`; linha compacta com o nº do edital (`numero_processo`) e "Abrir edital" em destaque e "Mostrar mais" para o detalhe,
  `#vg-editais`, filtros Abertos/30 dias/Todos) lê `fn_editais_licitacao()` — aberta a todo usuário ativo, sem contato das empresas
  (só a contagem); objeto do TDR em destaque, abertura, encerramento (prorrogação), "Abrir edital" só http/https.

### Atividades — visual da lista e das janelas
- `pages/atividades.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/atividades.css` (prefixo `at-`; cores de fase, resultado e dinheiro = tokens
  `--at-*`). Sem `<style>` próprio; ícones SVG por `atIc()`, sem emoji. Exceção: cores oficiais dos ODS (identidade ONU) no JS.
- Coluna **Execução** = pago em destaque + barra (pago + comprometido; acima do orçamento em vermelho) + livre.
- **ODS e metas Kunming-Montreal** na linha (abaixo do nome) e nos filtros "ODS"/"Meta KM" = **união** da marcação direta
  (`atividades.ods`/`metas_km`) com os indicadores da Matriz ligados (`atividade_matriz` → `matriz_itens.ods`/`metas_km`);
  `vinculosOdsKm(a)`, tooltip diz a origem; nomes de `ods_refs`/`metas_km_refs`. Na janela, os que vêm dos indicadores marcados
  ficam travados (`atualizarHerdados`, cadeado) e o salvar grava **só a marcação manual** (`getManual`) — derivado nunca é copiado.
- **Fase muda só pela janela de edição** (não há mais select na lista). Orçamento vigente fica com cadeado (só o razão grava).
- Janelas: classe **`at-ov`** (no seletor de escopo de `diagnostico-mesa.css`) + `role="dialog"`; foco, Esc e Tab presos por
  `atModalAbriu`/`atModalFechou`. No celular a tabela vira cartões (CSS, `max-width: 760px`).

### Contratos — visual da lista, do detalhe e das janelas
- `pages/contratos.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/contratos.css` (prefixo `ct-`; as classes antigas da página — `tbl`, `pdf-card`,
  `prod-card`, `ent-*` — são tematizadas lá). Sem `<style>` próprio; ícones SVG por `ctIc()`, sem emoji.
- **Valor utilizado é só leitura** na janela (vem dos lançamentos do Financeiro); `salvar()` não envia o campo, contrato novo
  nasce com 0. Coluna **Valor e execução** = mesma barra de Atividades (pago em verde + comprometido = pago + a pagar).
- Faixa **"aguardando cobertura"** no topo (contratos travados) com "Mostrar" (filtro `travado`) e "Pedir cobertura"
  (`remanejamentos.html?cobertura=<id>` quando é só um). Os números do topo filtram a lista ao clicar.
- Documentos abrem por `data-arquivo` (link assinado; bucket `contratos-docs` é privado). Janelas: classe **`ct-ov`** (no seletor
  de escopo de `diagnostico-mesa.css`), `ctAbrir`/`ctFechar` (foco, Esc, Tab).

### Financeiro — visual da lista, das abas e das janelas
- `pages/financeiro.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/financeiro.css` (prefixo `fi-`; dinheiro e resultados = tokens `--fi-*`). Sem
  `<style>` próprio; ícones SVG por `fiIc()`, sem emoji. Texto do usuário sempre por `esc()`.
- **US$ de lançamento = `usdLanc(l)`**: pago = câmbio UNESCO gravado no pagamento (`valor_usd_unesco`, travado); a pagar =
  estimado pela cotação de hoje (`cotacoes_usd`). Cartão "Em US$", abas Por atividade/Por resultado (em US$ contra
  `orcamento_usd`) e CSV usam o mesmo cálculo. Essas abas mostram só lançamentos — o saldo oficial é a `vw_saldo_atividade`.
- **Data de pagamento é só leitura** em "Editar lançamento" (`salvarLanc()` não envia `dt_pagamento`); só a janela
  "Efetivar pagamento" grava o pagamento, depois da senha (super_admin/financeiro). O botão "Pagar" só aparece para esses perfis.
- Comprovante e documentos da entrega abrem por `data-arquivo` (bucket `financeiro-docs` é privado). Janelas: classe **`fi-ov`**
  (no seletor de escopo de `diagnostico-mesa.css`), `fiAbrir`/`fiFechar` (foco, Esc fecha a de cima, Tab).

### Fornecedores — visual da lista, do detalhe e do cadastro
- `pages/fornecedores.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/fornecedores.css` (prefixo `fo-`; dinheiro = tokens `--fo-*`). Sem `<style>`
  próprio; ícones SVG por `foIc()`, sem emoji. Texto do usuário sempre por `esc()`.
- Lista = tabela com **Contratos** (vigentes de total, sem cancelados) e **Pago** (Σ `execucao_financeira` pagos), carregados
  junto com os fornecedores. "Com contrato vigente" conta contrato `vigente` ou `aguardando_cobertura` (segue valendo); o
  arquivo anexado ao cadastro (`fornecedores.contrato_url`, bucket `tdrs-arquivos`) é só o selo "Documento".
- Aba Financeiro do detalhe: totais somam **todos** os lançamentos; a tabela mostra os 10 mais recentes.
- Editar não envia `ativo` nem `criado_por` (só no cadastro novo) — desativar/reativar só pelos botões da janela.
- Janela: classe **`fo-ov`** (no seletor de escopo de `diagnostico-mesa.css`), `foAbrir`/`fecharModal` (foco, Esc, Tab).

### Produtos Entregues — visual, fila e restrição de visualização
- `pages/produtos.html` + `js/produtos.js` usam o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`,
  seletor Claro/Escuro no topo) e componentes em `css/produtos.css` (prefixo `pr-`; as classes antigas da janela de avaliação —
  `eval-*`, `decisao-*`, `album-*`, `fotos-*`, `despacho-box` — são tematizadas lá). Sem `<style>` próprio; ícones SVG por `prIc()`,
  sem emoji; cor no JS só por token (`var(--ok)`, `var(--erro-bg)`…), nunca hex.
- **Restrição**: só aparecem produtos dos contratos das atividades de `get_minhas_atividades()` (super_admin/coordenação = todas;
  demais = responsável ou substituto). Toda consulta de `contratos_produtos` da tela filtra por `idsVisiveis()` e `abrirModal`
  recusa contrato fora da lista (`contratoVisivel`).
- **RLS** (migração `20261009_produtos_rls_leitura`): `contratos_produtos`, `contratos_produtos_entregas` e `entrega_documentos`
  só são legíveis por quem vê o contrato — as policies (`cp_readonly`, `cp_registrar_entrega`, `cpe_all`, `ed_sel`, `ed_ins`) usam
  `exists (select … from contratos …)`, que herda `contratos_select` (super_admin/coordenação/financeiro, `tem_permissao('contratos')`
  ou responsável ativo da atividade). Nova policy nessas tabelas: mesma forma, `TO authenticated`, nunca `auth.uid() is not null`.
- **Escrita** (migração `20261009_produtos_escrita_responsavel`): registrar entrega, anexar documento de entrega e aprovar/devolver
  só **responsável/substituto da atividade ou super_admin** — `fn_pode_avaliar_contrato(contrato_id)`. Coordenação/financeiro
  leem (policy `cpe_select`) mas `cpe_all`, `ed_ins` e `cp_registrar_entrega` exigem a função; o trigger `trg_cp_guarda_situacao`
  recusa (`PRODUTO_SO_RESPONSAVEL`) levar `contratos_produtos.situacao` a `em_analise/aprovado/entrega_parcial/devolvido` por outro
  usuário (vale para o editor de produtos de Contratos). Triggers aninhados (pagamento, avaliação) e service_role passam.
  Na tela: Produtos abre em leitura para quem não pode avaliar; o editor de Contratos só oferece Pendente/Cancelado.
- **Fornecedor registra, nunca avalia** (migração `20261026_produto_entrega_fornecedor` + `_sql_editor`): vínculo usuário ↔ fornecedor
  (PF e PJ, vários por fornecedor) em `fornecedor_usuarios`, gravado só por super_admin via `fn_fornecedor_vincular_usuario`
  (desvincular = `ativo=false`; tela em Fornecedores › Dados cadastrais › Acesso à plataforma). `fn_pode_avaliar_contrato` =
  super_admin ou responsável/substituto **ativo**, e **nunca** o fornecedor do contrato (`fn_eh_fornecedor_do_contrato`, vale até
  para super_admin). `fn_pode_registrar_entrega` = quem avalia **ou** o fornecedor. O fornecedor abre a própria entrega (`cpe_fornecedor`:
  `criado_por = ele`, pendente → em_analise), anexa documento só enquanto pendente (`ed_ins`), grava pontos do mapa da própria entrega;
  aprovar/devolver é barrado também por `trg_entrega_guarda_avaliacao` (`PRODUTO_FORNECEDOR_NAO_AVALIA`); `trg_cp_guarda_fornecedor`
  recusa (`PRODUTO_DO_PROPRIO_FORNECEDOR`) criar produto ou mudar valor/descrição/vencimento/situação do próprio contrato, mesmo com
  perfil coordenação. `conferir-nota-tecnica` não aceita nota assinada pelo fornecedor. Ele vê os próprios contratos
  (`contratos_select` + `fn_eh_fornecedor_vinculado`) e as atividades deles (`get_minhas_atividades`). Tela pergunta
  `fn_produto_permissoes(contrato)` → `{registrar, avaliar, fornecedor}`. Aviso `produto_para_avaliar` (link `produtos.html?entrega=`)
  diz "pelo fornecedor" e não avisa o próprio fornecedor.
- **Nota técnica obrigatória e conferida** (migração `20261014_nota_tecnica_conferencia`): aprovar entrega (total ou
  parcial; devolução fora) exige nota técnica (ou parecer) em PDF do SEI **conferida** pela Edge Function `conferir-nota-tecnica`
  (unpdf, sem IA, sem custo; o texto não sai do servidor). Regras, todas bloqueiam: PDF, texto legível, título "Nota Técnica"/"Parecer",
  assinatura eletrônica SEI, código verificador + CRC, nº do contrato, nota não usada em outro produto (SHA-256 ou código verificador),
  produto citado, fornecedor citado, assinada há ≤ 60 dias, signatário = responsável/substituto da atividade ou quem aprova. Resultado em
  `nota_tecnica_conferencias` (só leitura para quem vê a entrega; escrita só service_role; `origem='calibracao'` = notas antigas lidas
  em lote). `trg_entrega_exige_nota` recusa `situacao='aprovada'` sem a última conferência `tela` aprovada (≤ 2 dias) do MESMO arquivo
  (`NOTA_TECNICA_OBRIGATORIA`/`NOTA_TECNICA_NAO_CONFERIDA`; escape só `dima.nota_tecnica='dispensar'`). Tela: quadro `#pr-nt` no despacho,
  `selNotaTecnica` envia a `entregas-docs/produtos/<produto_id>/…` e chama a função; `ntConf` guarda o resultado. Regra nova = na função.
  **Nota aprovada fica fixa** (`_b_unica`): a função recusa outra nota enquanto a última conferência da entrega for aprovada (≤ 2 dias,
  entrega `em_analise`), salvo super_admin; a trava exige que a nota gravada seja a da ÚLTIMA conferência `tela` da entrega. Tela: `ntTravar()`.
  **Retirar antes de aprovar** (`20261105_nota_tecnica_retirar`): quem anexou a nota (`conferido_por`) ou super_admin retira a nota
  conferida enquanto a entrega está `em_analise` — ação `retirar` da função (motivo ≥ 10). Nada é apagado: a conferência ganha
  `retirada_em/por/motivo` (só service_role grava), deixa de travar a troca, não conta como nota repetida e o trigger recusa aprovar
  com ela (`NOTA_TECNICA_RETIRADA`). Tela: botão "Retirar nota" (`ntRetirarAbrir`, janela `#modal-nt-retirar`), histórico em `#nt-hist`;
  ao reabrir a entrega em análise, `ntCarregarEstado` mostra a última conferência aprovada da tela (a que trava), não só a gravada na entrega.
  **Nota repetida** (10/12/2026, caso 4500572185 P3; regra em `conferir-nota-tecnica/repetida.ts`, testes `node tests/nota-tecnica/repetida.js` e
  `tela.js`): nota anexada em entrega **devolvida do mesmo produto** não conta como usada; conta em outro produto e em entrega do mesmo produto
  aprovada/em conferência/em avaliação. A **versão** (SHA-256 ou CRC) da nota que a conferência da coordenação devolveu (`despacho_anterior`) não
  serve para outra entrega; corrigida e assinada de novo no SEI (mesmo nº, outro CRC) passa. Devolução pela conferência também solta a trava da nota
  na própria entrega. Tela: o quadro "Devolvido pela conferência" tem dois caminhos (`prDevSoNota` = só a nota, mesma entrega; `prUsarDevConf` =
  devolver ao fornecedor); ao abrir vale a **última** conferência da tela, não a nota gravada na entrega; devolver com nota já conferida pede
  confirmação (`#modal-nt-devolver`).
  **Guia, modelo e senha** (`_c_senha`): marcar aprovar abre `#modal-nt-guia` (`ntGuiaAbrir`: requisitos + modelo da função, ação `modelo`,
  `modelo.ts` = padrão das 8 seções das notas aprovadas; `o` = obrigatório em amarelo, `c` = a completar; copiar texto ou baixar .docx gerado
  no servidor com `npm:docx`). Checklist da conferência em `ntRender`. Aprovar (total/parcial) pede a **senha de login** (`#modal-nt-senha`,
  `ntPedirSenha` → ação `confirmar_aprovacao`, mesmo bloqueio `fn_rem_senha_bloqueada_ate`), que grava em `entrega_aprovacao_senhas`
  (sem policy/grant) uma confirmação de uso único (10 min, pessoa + entrega + decisão); `trg_entrega_exige_nota` consome ou recusa
  (`SENHA_NAO_CONFIRMADA`). Nunca conferir a senha no navegador.
- **E-mails do produto** (migração `20261109_produto_notif_log_detalhes`): a Edge Function `enviar-email-produto` manda **um
  e-mail por vez** (uma conexão SMTP, até 3 tentativas em erro temporário — antes saíam todos juntos e uma recusa do Gmail
  deixou a UNESCO sem o Produto 2 do contrato 4500571659) e **ela grava** `produto_notif_log` (service_role) com `detalhes` =
  `[{tipo: responsavel|fornecedor|unesco, para, ok, erro, tentativas}]` (e-mail do fornecedor **não** vai em `para`; o log é
  legível por todo logado). A tela só insere o log se a função não devolveu `log_id`. Falha parcial avisa quem ficou sem o
  e-mail. Histórico de e-mails mostra cada destinatário e o botão **"Reenviar à UNESCO"** (`reenviarUnesco`, janela
  `#modal-reenvio-unesco`; corpo `reenviar_unesco:true`, evento do log `reenvio_unesco`) para quem avalia o contrato ou a
  coordenação — a função confere no banco (`fn_pode_avaliar_contrato`/`fn_perfil_atual`). **Só reenvia para quem não
  recebeu**: `unescoRecebeu()` (igual na função e em `js/produtos.js`) lê os logs da entrega — log com `detalhes` conta cada
  caixa UNESCO `ok`; log antigo sem `detalhes` conta todas só se a aprovação não teve falha. Todas receberam ⇒ botão
  desativado ("UNESCO já recebeu") e a função recusa (409, `ja_recebido`, sem linha no histórico); uma recebeu ⇒ vai só à outra.
- **Conferência da coordenação antes do pagamento** (migração `20261130_produto_conferencia` + `_sql_editor`, testes
  `supabase/tests/produtos/10_conferencia.sql` (12 passos, produção em transação desfeita) e `tests/produtos-conferencia/conferir.js`):
  a avaliação técnica (nota técnica + senha, como antes) leva a entrega a **`em_conferencia`** (situação nova da entrega e do produto),
  **não** mais a `aprovada`. Duas conferências independentes, em qualquer ordem: **Matriz** (confirmar/ajustar/rejeitar/incluir vínculo
  de `produto_matriz_contribuicao`, ou "não contribui" com justificativa) e **gênero** (marcador 0–3 + justificativa + pessoas por sexo;
  havendo indicador de unidade `pessoas` ligado, a soma tem de bater com o valor dele — `fn_conf_valores_pessoas`). As duas concluídas
  ⇒ `fn_conf_concluir` põe a entrega em `aprovada` (chave `dima.conferencia='concluir'`) ⇒ `trg_gerar_lancamento_entrega` cria o a pagar
  de sempre e a tela manda o e-mail de aprovação (UNESCO). **`aprovada` só nasce assim** (`trg_entrega_conf_guarda`, `CONFERENCIA_OBRIGATORIA`);
  produto `aprovado/entrega_parcial/em_conferencia` só pelo sistema (`trg_cp_guarda_situacao`, `PRODUTO_SITUACAO_SISTEMA`); durante a
  conferência a decisão técnica não muda. Quem confere = `produto_conferentes` (parte matriz|genero, titular/reserva; designa só super_admin
  por `fn_conf_designar`, em "Quem confere" (Produtos) ou na aba Acessos do usuário (quadro "Conferência dos produtos", `renderConferencia`/`_persistirConferencia` em `js/usuarios.js`); 28/11/2026: Luciana = Matriz, Larisse = gênero; 29/11/2026: Erisson e Marilene Brazil = reserva nas duas), **nunca quem fez a avaliação técnica** (`despachado_por`) nem o
  fornecedor (`fn_conf_bloqueio`). Tarefas `entidade_tipo='entrega_conferencia'` (titular livre → reserva → super_admins), fechadas pelo
  sistema. `fn_conf_devolver` (motivo ≥ 20) volta a entrega a `em_analise` e avisa quem avaliou; a devolução guarda a cópia do despacho
  que ficou sem efeito (`entrega_conferencias.despacho_anterior`, imutável; migração `20261217_conf_devolucao_visivel`, testes
  `supabase/tests/produtos/70_conferencia_devolucao.sql` e `node tests/produtos-conferencia/devolucao.js`). Quem avalia lê o motivo por
  `fn_conf_devolucoes(entregas[])` (quem vê o contrato ou confere; nunca o fornecedor): quadro "Devolvido pela conferência" na avaliação
  (`htmlDevConf`, botão "Usar no despacho de devolução" = `prUsarDevConf`) e, no histórico, a aprovação "sem efeito" + a devolução
  (`despSemEfeito`, `devConfPendente` em `js/produtos.js`). Caso que motivou: Produto 6 do contrato 4500558371 (04/12/2026). Matriz mudou o nº de pessoas ⇒ gênero
  reabre. Registro em `entrega_conferencias` (só inclusão; refazer = linha nova, a anterior `ativo=false`; sem leitura direta — `fn_conf_fila`,
  `fn_conf_detalhe`, `fn_conf_resumo`). Entregas aprovadas antes: **conferência retroativa** (mesma função; não muda situação nem pagamento),
  fila "Completar histórico" (busca sem acento + listas de fornecedor, atividade e contrato montadas da própria fila + chips Falta Matriz/Falta gênero/Só o que eu posso conferir; filtro só na tela, sobre o que `fn_conf_fila('historico')` devolve, e vale até fechar a janela — `hf`/`hfDesenhar`; `?parte=matriz` da Auditoria liga o chip). Contrato com produto em conferência não encerra. Tela: `js/produtos-conferencia.js` (`ConfProd`, carregado
  **antes** de `js/produtos.js`), janelas `#modal-conf`, `#modal-conf-hist`, `#modal-conf-quem`; token `--pr-conf`. Situação nova em outra tela ⇒ rótulo "Em conferência".
  **Sugestão por IA** (Edge Function `sugerir-conferencia`, `claude-opus-5-5`, structured output + `fallbacks: 'default'`; ROPA TRAT-013):
  só quem pode conferir a parte pede (`fn_conf_detalhe` com o cliente da pessoa); lê relatório, documentos e nota técnica (PDF por unpdf,
  .docx, .xlsx, texto; até 60 mil caracteres por arquivo, 160 mil no total — o que não leu ou cortou volta em `nao_lidos`/`lidos.cortado`
  e a tela mostra), tira CPF/CNPJ/e-mail/telefone, e devolve indicadores (só ids da Matriz, com trecho e arquivo) ou marcador + pessoas por
  sexo. **Nunca deduz sexo pelo nome** (só contagem escrita ou coluna de sexo). A IA não grava nada: "Usar a sugestão" preenche os campos,
  a conferente revisa; a conclusão guarda `ia_sugestao` (sem o texto dos arquivos) e `ia_uso` (`aceita`|`alterada`|`descartada`|`sem_ia`).
  **Relatórios** (migração `_c_relatorios_auditor`, testes `supabase/tests/produtos/20_relatorios_auditor.sql` e semente
  `tests/relatorios/sementes/conferencia.js`): **G1** Gênero nos produtos (marcador, distribuição, pessoas por sexo), **G2** Pessoas por sexo
  nos indicadores da Matriz (a contagem de um produto só entra no indicador quando soma o mesmo número; o resto = "sem desagregação"),
  **G3** Conferência da coordenação (em conferência, por pessoa, uso da IA, aprovadas sem as duas). Dados só de `fn_rel_conferencias(ini, fim)`
  (conferentes, super_admin/coordenação, `relatorios_produtos` ou `relatorios_matriz`). **Auditor** (agente 11 do `auditor-ia` v26):
  `fn_auditoria_conferencia()` (só service_role), domínio `produtos`, título "Conferência: …" — aprovado sem conferência (crítico), parado
  > 7/15 dias (médio/alto), parte sem ninguém designado (alto), sem reserva (baixo), gênero a rever, soma por sexo ≠ indicador (médio),
  aprovadas antigas sem as duas (info, uma linha). Regra nova da conferência entra na função SQL.
  **Cor ou raça** (migração `20261205_conferencia_raca` + `_ropa`, testes `supabase/tests/produtos/40_conferencia_raca.sql`, 10 passos em produção
  desfeitos): a conferência de gênero guarda também pessoas por cor ou raça (IBGE: `pessoas_branca/_preta/_parda/_amarela/_indigena/_raca_nao_informado`,
  só totais; `fn_conf_total_raca`). **Obrigatória** quando a entrega alimenta indicador de pessoas ligado ao **ODS 18** (`fn_conf_valores_pessoas_raca`);
  nos demais, opcional. A soma bate com o indicador **e** com a soma por sexo (mesmas pessoas). A Matriz mudar o número reabre o gênero também
  pela raça. A IA só preenche se a contagem está escrita ou há coluna de cor/raça (autodeclaração) — **nunca deduz pelo nome, foto ou aparência**
  (`sugerir-conferencia` v2). G2 = "Pessoas por sexo e cor ou raça nos indicadores"; auditor: "falta a contagem por cor ou raça (ODS 18)".
  Indicador novo de pessoas com ODS 18 já entra na regra sozinho. TRAT-013 passou a `dado_sensivel = true` (art. 11, II, b).
- **Leitura da entrega contra o contrato e o TDR** (migrações `20261201_produto_aderencia` + `_b_ropa` + `_c_calibracao` + `_d_triagem` + `_e_auditor` + `_f_fila` + `_g_fila_leitura`; Edge Function
  **`aderencia-produto`**; ROPA TRAT-014; testes `supabase/tests/produtos/30_aderencia.sql`, `node tests/produtos-aderencia/impressao.js` e
  `tests/produtos-aderencia/conferir.js`). Três camadas, todas só **recomendam** (quem avalia decide):
  - **Ficha do produto** (`produto_fichas`, versões só de inclusão; 1 `confirmada` por produto): título, itens `{id,texto,tipo,obrigatorio,fonte:{doc,pagina,trecho,conferido}}`,
    formatos, `exige_assinatura`, anexos (planilha|mapa|fotos|lista_presenca|outro), palavras-chave, prazo. A IA propõe (`acao:'ficha'`: lê o arquivo do TDR + o PDF do
    contrato, uma chamada para todos os produtos do contrato, trecho de cada item conferido no texto) ou sai do quadro de produtos do TDR no modelo oficial
    (`pf1.produtos`/`pj2.produtos`, sem IA). Grava como `proposta` (`fn_ficha_registrar_ia`, service_role); **só vale confirmada** por `fn_ficha_salvar`
    (quem avalia o contrato ou coordenação com o módulo, nunca o fornecedor; mudar a confirmada pede motivo ≥ 10; base desatualizada ⇒ `DOCUMENTO_ALTERADO`).
    Normalização única `fn_ficha_normalizar`. Permissões em `fn_aderencia_permissoes(contrato)` (ver_ficha, editar_ficha, ver_parecer, gerar_parecer,
    refazer_parecer, avaliar, fornecedor) — a Edge Function pergunta com o cliente da pessoa.
  - **Triagem no envio** (navegador, sem IA): `js/produtos-aderencia.js` (`Aderencia`, carregado depois de `js/impressao-texto.js` e antes de `produtos.js`) lê cada
    PDF (pdf.js 4.7.76) ou .docx (JSZip) ao anexar e avisa: protocolo de e-mail, cita outro produto, sem número/título do produto, escaneado, poucas páginas,
    sem assinatura (dicionário /Sig ou texto de assinatura eletrônica), formato e anexos da ficha, igual/parecido a arquivo já entregue (`fn_triagem_comparar`).
    Níveis bloqueio | forte | aviso | info: **bloqueio** só arquivo vazio, ilegível ou idêntico a outro produto/entrega aceita; forte/aviso pedem justificativa ≥ 20.
    `fn_triagem_registrar` grava `entrega_triagens` + `entrega_impressoes` (origem navegador) e recusa de novo arquivo repetido (`TRIAGEM_ARQUIVO_REPETIDO`).
    `trg_entrega_exige_triagem`: entrega nova só vai a `em_analise` com triagem (`TRIAGEM_OBRIGATORIA`; sistema/service_role passam).
  - **Impressão digital** = SHA-256 + MinHash (128 × int4, trechos de 5 palavras, texto sem acento e números como 0) em `js/impressao-texto.js` **e cópia gerada**
    em `supabase/functions/_shared/impressao.ts` — mudou um, gera o outro e roda `tests/produtos-aderencia/impressao.js`. Parecença = `fn_minhash_sim`.
    **Edge Function tem 2 s de CPU por chamada** ("CPU Time exceeded" mata a chamada sem aviso): o PDF é lido página a página só até
    **60 páginas** (`MAX_PAGINAS`, igual no navegador), MinHash nas primeiras **40 mil palavras**, leitura visual só de PDF escaneado ≤ 8 MB, e a fila
    do teste processa **um item por chamada**. Não voltar a ler o PDF inteiro nem processar vários arquivos/itens grandes numa chamada.
    **E 150 s para responder**: "Montar com a IA" e "Ler a entrega" viram **tarefa** em `aderencia_calibracao_fila` (`calibracao=false`,
    `solicitado_por`), processada em segundo plano (`EdgeRuntime.waitUntil`); a função devolve `tarefa_id` (202) e a tela acompanha por
    `fn_aderencia_tarefa(id)` (só quem pediu) até 6 min. A IA responde em **streaming**; PDF escaneado vai à IA por **link assinado de 15 min**
    (`source.type=url`, sem converter o arquivo na função); TDR e contrato são lidos sem impressão digital.
  - **Parecer de aderência** (`acao:'parecer'`, pedido em segundo plano logo após o envio e por "Ler a entrega agora"/"Ler de novo"): lê os arquivos da entrega
    (texto por página; PDF escaneado vai como documento para leitura visual), grava as impressões do **servidor**, soma conferências sem IA (repetido/parecido
    `fn_impressao_repetidos`, outro produto, protocolo, assinatura, formato, anexos, prazo) e pede à IA o veredito de cada item da ficha confirmada
    (atende | parcial | nao_atende | nao_encontrado | humano) + objeto (dentro | fora | duvida) com trecho, arquivo e página. **O trecho é conferido** no texto
    (exato, outra página, aproximado ≥ 80% das janelas de 6 palavras); atende/parcial sem trecho achado vira `humano`. Grava `entrega_pareceres`
    (`fn_parecer_registrar`, só inclusão, 1 ativo; custo por `fn_ia_preco`). Sem ficha confirmada ⇒ `SEM_FICHA` (não chama a IA).
    **Avisos do envio = foto do dia do envio** (`entrega_triagens`, não mudam): a tela mostra "Avisos no envio de <data>" e marca o
    "sem ficha" como resolvido quando já há ficha confirmada (`avisosEnvio`). **Confirmar a ficha pede a leitura** das entregas do produto
    `em_analise` ainda sem parecer (`lerPendentes`, só onde `gerar_parecer`; caso 4500571726 P2, 08/12/2026).
    Tela: quadro "Leitura da entrega" na avaliação e no histórico (`fn_parecer_entrega`; **fornecedor não vê**), concordância por item
    (`fn_parecer_avaliar`, discordar exige nota ≥ 10; `entrega_parecer_avaliacoes`) e "Usar no despacho de devolução".
    **Histórico do produto**: cada entrega traz a leitura (recolhida, só leitura, com a concordância de quem avaliou) e os avisos do envio
    com a justificativa (`Aderencia.historico` preenche `[data-ad-hist]` de `renderLinhaTempo`); o despacho aparece inteiro (`.pr-hist-desp`).
    "Usar no despacho" começa pela conclusão do objeto quando é fora/dúvida.
  - **Teste com o histórico**: fila `aderencia_calibracao_fila` (só o SQL Editor preenche: tipos impressoes | ficha | parecer) processada pela
    `aderencia-produto` `{acao:'calibrar'}` chamada pelo banco com a chave pública (como os "drenar"); fichas `origem='calibracao'` (propostas que o responsável
    pode confirmar) e pareceres `calibracao=true`. Auditor: `fn_auditoria_aderencia()` (agente 12 do `auditor-ia`, domínio produtos, título "Aderência: …").
    Regra nova da leitura entra na função SQL ou na Edge Function, nunca só na tela.
  - **Leitura sozinha e reentrega** (migrações `20261226_aderencia_reentrega` + `_b_cron`, pedido do dono 15/12/2026 pelo 4500571726 P2; testes
    `supabase/tests/produtos/80_aderencia_reentrega.sql`, produção em transação desfeita): **a leitura não depende mais de alguém abrir a tela**.
    Cron `aderencia-leituras` (cada minuto, só com pendência) roda `fn_aderencia_rotina()`, que põe na mesma fila (`calibracao=false`,
    `opcoes {auto, chave}`) toda entrega `em_analise` com ficha confirmada ou contribuição à Matriz, arquivos há > 90 s e **sem parecer em dia**;
    até 3 tentativas por chave, 10 min de espera depois de erro; item preso em `processando` > 5 min vira erro. **Parecer em dia** =
    `fn_parecer_em_dia`: `entrega_pareceres.arquivos_chave` = `fn_entrega_arquivos_chave(entrega)` (md5 dos endereços dos arquivos); arquivo
    trocado ⇒ a leitura fica "desatualizada" na tela e a rotina lê de novo (o parecer antigo fica no histórico). Pedido da tela assume o item da
    fila (não lê duas vezes). **Reentrega** (entrega anterior do mesmo produto devolvida): a IA confere cada ponto do despacho de devolução
    (`devolucao.pontos`: corrigido | parcial | nao_corrigido | humano) e cada afirmação da justificativa do fornecedor (`devolucao.justificativa`:
    sim | em_parte | nao | nao_verificavel), com trecho conferido (sem trecho achado: corrigido/parcial ⇒ humano, sim/em_parte ⇒ nao_verificavel),
    e mede o que mudou em relação à versão devolvida (`devolucao.mudancas`, `paginas_assinatura` = MinHash por página). Tela: "Pontos da
    devolução" (`htmlDevolucao`), aviso "na fila/lendo" com atualização a cada 15 s (`leitura_fila` de `fn_parecer_entrega`) e botão **"Usar
    como ressalvas da aprovação"** (`usarComoRessalvas`). **Fornecedor nunca vê** (mesma regra do parecer). Auditor: "Aderência: entrega em
    avaliação sem parecer" = médio depois de 1 h.
- **Contribuição à Matriz pela atividade do contrato** (migração `20261206_matriz_entrega_atividade`, pedido do dono 29/11/2026; testes
  `supabase/tests/produtos/50_matriz_atividade.sql` (10 passos, produção em transação desfeita) e `tests/produtos-conferencia/conferir.js`):
  a lista de indicadores do registro da entrega, do editor do super_admin e da conferência da coordenação = **`fn_matriz_indicadores_contrato(contrato)`**
  (os ligados à atividade em `atividade_matriz` primeiro, com meta, confirmado, aguardando e `falta`; fonte única, também para as Edge Functions).
  Tela: **`js/produtos-matriz.js`** (`MatrizEnt`, carregado antes de `produtos-conferencia.js`; CSS `pr-mz-`). Indicador fora da atividade aparece
  só em "Outro indicador, fora da atividade…" e **exige justificativa ≥ 20**: `produto_matriz_contribuicao.fora_atividade/justificativa_fora`,
  calculado e conferido por `trg_pmc_atividade` (`MATRIZ_FORA_ATIVIDADE`, vale para insert direto, `fn_conf_concluir` — item novo leva
  `justificativa_fora` — e editor). Avisos do valor no registro (não bloqueiam): passa do que falta para a meta ("chega a N% da meta"), porcentagem
  > 100, indicador de pessoas sem lista de presença entre os arquivos (com ODS 18: sexo e cor ou raça). Valor zero/vazio e fora sem justificativa
  bloqueiam. **Leitura da entrega** (`aderencia-produto`): confere cada número declarado nos arquivos (`entrega_pareceres.matriz`: `comprova |
  outro_valor | nao_encontrado | humano`, trecho conferido; sem trecho achado = `humano`) e sugere até 3 indicadores da atividade não declarados;
  **roda também sem ficha confirmada** quando a entrega tem contribuição declarada (`fn_parecer_entrega.tem_matriz`). A conferente da Matriz lê esse
  bloco por `fn_parecer_matriz(entrega)` (mesmo sem ver o parecer inteiro). `sugerir-conferencia` lista os indicadores da atividade primeiro.
  Auditor: "Conferência: indicador da Matriz fora da atividade do contrato" (baixo com justificativa, médio sem). Ligar indicador novo à
  atividade = em Atividades (`atividade_matriz`), nunca aqui.
- A **Matriz** é aberta a todos e não lê a entrega direto: `vw_matriz_progresso` testa "entrega aprovada" por `fn_entrega_aprovada()`
  (SECURITY DEFINER) e Matriz/Visão Geral leem a contribuição por `vw_matriz_contribuicoes` (dono postgres, só SELECT; expõe só
  nº, data, situação e tipo da entrega). Nunca embutir `contratos_produtos_entregas(...)` em consulta de tela aberta a todos.
- Abre com a **fila "precisa de ação"** (em avaliação + devolvidos); os números do topo e os filtros trocam a lista. Aprovado e
  pago abrem em leitura (histórico). Título da página = "Produtos Entregues" (igual ao menu).
- Fotos das entregas ficam em `entregas-docs` (privado): `<img data-arquivo-src>` + `assinarImagens()`, ampliação por `urlAssinada()`.
- Janelas: classe **`pr-ov`** (no seletor de escopo de `diagnostico-mesa.css`); abrir/fechar só por `prAbrir`/`prFechar` (pilha:
  Esc fecha a de cima, Tab preso, foco volta).

### Matriz de Resultados — visual, situação e referências
- `pages/matriz.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/matriz.css` (prefixo `mz-`; situação e resultados = tokens `--mz-*`). Sem
  `<style>` próprio; ícones SVG por `mzIc()`, sem emoji. Exceção: cores oficiais dos ODS (`ods_refs.cor`/`ODS_COR`) e imagens
  `assets/sdg/`. Texto do usuário (indicador, meta, meios de verificação, observação) sempre por `esc()`.
- **Situação do indicador** (`sitItem`): Atingida (confirmado ≥ meta), Em andamento (algo confirmado ou pendente), Sem registro,
  Qualitativa (sem `meta_numerica`). Não há "em risco" — não existe prazo por indicador; vermelho só quando houver prazo.
- Progresso médio = média do % confirmado com **teto de 100%** por indicador. "Aguardando confirmação" = nº de contribuições
  `pendente` de entrega aprovada (`vw_matriz_contribuicoes`), nunca soma de unidades diferentes.
- Código exibido = `produto_codigo·posição` (pela `ordem` dentro do produto). Nome do grupo de produto = título mais comum do
  produto; indicador com outro `produto_titulo` mostra o dele na linha (o dado **não** é corrigido pela tela).
- **ODS 18 — Igualdade Étnico-Racial** (objetivo voluntário do Brasil) está em `ods_refs` (migração `20261012_ods_18_igualdade_etnico_racial`),
  cor **`#7B3110`** (fundo do ícone oficial; igual em `ods_refs.cor`, `ODS_COR` da Matriz e `ODS` de `atividades.html`) e ícone em
  português `assets/sdg/sdg-18.jpg` (migração `_b_cor`). ODS sem imagem cai em `odsImgFalhou` (número + nome). Listas fixas de ODS
  (Atividades, filtro de Relatórios) vão até 18.
- **Vínculos ODS/KM dos indicadores** revistos linha a linha com o dono em 29/11/2026 (migrações `20261205_matriz_ods_km_revisao`, `_matriz_ods18`;
  ligações atividade → indicador em `20261205_atividade_matriz_revisao`). **ODS 18** só onde o indicador mede raça: Plano de adaptação (ordem 230,
  TDR 2.1.8 exige abordagem inter-racial), Diversidade de participantes (90) e Capacitações inclusivas (140) — esses dois **com a condição de a
  contagem trazer cor/raça** (a lista de presença já registra `cor_raca`). Vínculo novo: só com o elo explicado (meta do ODS/KM que o indicador mede).
- **Ícone do ODS pelo idioma**: `odsImgSrc(n)` (`js/config.js`) — português = `assets/sdg/pt/sdg-N.jpg` (1 a 18); inglês e espanhol =
  `assets/sdg/sdg-N.jpg` (ONU, em inglês; o 18 só existe em português). Usado na Matriz e no Mapa; nunca escrever o caminho fixo.
- **Ladrilho da meta KM** (30/11/2026): desenho **próprio** no formato quadrado dos ODS (número, título curto, desenho, "META KM"),
  `assets/km/pt/km-N.svg` (1 a 23) por `kmImgSrc(n)` (`js/config.js`; só em português, os três idiomas usam a mesma pasta). Cor = grupo
  oficial do Marco Global: 1–8 `#0E6E6B` (reduzir as ameaças), 9–13 `#2F7D32` (atender às pessoas), 14–23 `#2B5C8A` (ferramentas) —
  `OdsKm.kmCor(n)`. Os SVG são gerados por `node scripts/gerar-icones-km.js` (título e desenho de cada meta lá; "|" = onde a palavra pode
  levar hífen): mudou um, gerar de novo, nunca editar o SVG à mão. Os ícones oficiais da CBD (Branding Toolkit) **não** foram usados (pacote
  só em inglês e uso restrito à divulgação do Marco, sem modificar); trocar = substituir os arquivos, o código fica igual.
- **ODS e meta KM em destaque** (30/11/2026, `js/ods-km-destaque.js` + `css/ods-km-destaque.css`, prefixo `ok-`, janela `.ok-ov` no seletor de escopo
  de `diagnostico-mesa.css`): `OdsKm.destacar({tipo:'o'|'k', n, cor, rotulo, titulo, texto, numeros, lista:[{cod,tx,fn}], mais, acoes, origem, de})`
  — o ladrilho cresce do ponto clicado (`de`, senão `origem`) até o centro e vira um **cubo 3D em CSS puro** (ícone nas 4 faces, sem espelhar)
  que gira devagar (18 s por volta; mouse em cima ou clique pausa), com a janela flutuante ao lado (no celular, embaixo). Esc, clicar fora ou o
  X fecham, o cubo volta ao lugar e o foco ao ladrilho; Tab preso. "Reduzir movimento" no aparelho = cubo parado, sem zoom nem giro.
  `OdsKm.chip(tipo, n, cor, titulo, botao)` = ladrilho de 22 px para listas. Usado na Matriz (cartões das abas ODS e Kunming-Montreal e
  `matriz.html?ods=N|km=N`; a lista da janela abre o indicador) e na guia Ligações ODS e KM da Visão Geral. A antiga janela `#modal-ref` saiu.
  Texto do ODS = `ods_refs.descricao/_en/_es` (objetivo da Agenda 2030, migração `20261012_ods_c_objetivo`; 18 em EN/ES = tradução não oficial),
  por `odsDescricao(o)`. Meta KM usa `metas_km_refs.resumo` (resumo do sistema, não o texto oficial).
- Nomes dos resultados vêm da tabela `resultados` (`codigo = 'R' || matriz_itens.resultado`, `nome_pt/en/es`), não de texto fixo.
- Abas ODS e Kunming-Montreal destacam o que **tem indicador** no cadastro (contado de `matriz_itens.ods/metas_km`), não a
  marcação `no_projeto` das tabelas de referência.
- Janelas: classe **`mz-ov`** (no seletor de escopo de `diagnostico-mesa.css`); `mzAbrir`/`mzFechar` (pilha: Esc fecha a de cima,
  Tab preso, foco volta).

### Viagens e Diárias + Beneficiários — visual, filtros e privacidade da lista
- `pages/viagens.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/viagens.css` (prefixo `vi-`; as classes antigas — `sit-badge`, `item-badge`,
  `form-secao`, `viajante-form-*`, `trecho-row`, `embarque-*`, `upload-mini` — são tematizadas lá). Sem `<style>` próprio.
  Ícones: sprite SVG no topo do `<body>` (`<symbol id="vi-…">`) usado por `viIc(nome)`; sem emoji na tela. **O texto do e-mail
  à UNESCO** (`abrirModalEmail`) é conteúdo enviado e fica como está. Cor no JS só por token (`var(--erro-bg)` etc.).
- Situação do protocolo = token `--vi-*` (selo `sb-*`, borda do cartão `pc-*`, número do topo, etapas). A lista **abre em
  "Em andamento"** (`filtroSit='_and'` = rascunho, solicitado, aprovado, em prestação; grupos em `SIT_GRUPOS`); os números do
  topo filtram por situação. Prazo da prestação = retorno + 5 dias (`prazoPrestacao`), usado no cartão, no topo e no aviso.
- Janela do protocolo: etapas `viEtapas(p)` (solicitado → aprovado → UNESCO avisada → prestação → realizado) acima do histórico.
- **Lista de beneficiários**: CPF sempre mascarado (`mascaraCPF`, 2 últimos dígitos) e **sem dado bancário**; passaporte como
  "válido até" / "vence em N dias" (`selePassaporte`). CPF completo e dados bancários só na janela de edição.
- Janelas: classe **`vi-ov`** (no seletor de escopo de `diagnostico-mesa.css`); a classe `.aberto` é observada (`viObs`): pilha,
  Esc fecha a de cima (`VI_FECHAR` para as que têm função própria), Tab preso, foco volta.
- **E-mail de conclusão à UNESCO** (`notificar-unesco-conclusao`, botões "Notificar UNESCO — conclusão"/"Reenviar"): anexos baixados por
  `storage.download()` (service_role; `viagens-arquivos` é privado — o `fetch` na URL pública deixou o VGM-2026-024 sem anexos); só o que
  não couber ganha link assinado de 7 dias. Só super_admin/coordenação ativos enviam (`enviado_por` vem do token). Sem envio em dobro:
  a tela desativa o botão (`_enviandoConclusao`) e o banco reserva o protocolo (`fn_viagem_conclusao_reservar`/`_liberar`, coluna
  `viagem_protocolos.conclusao_envio_trava_ate`, só service_role; migração `20261104_viagem_conclusao_trava_envio`): outro envio em
  andamento ou há menos de 2 min é recusado (409).
- **Aprovação do protocolo** (migração `20261016_viagem_aprovacao_segregada`): `solicitado` → aprovar/devolver/rejeitar **só
  super_admin**; `aprovado` → **devolver** por super_admin ou financeiro (cancela os lançamentos a pagar, itens voltam a
  `solicitado`, protocolo a `rascunho`; recusa se já houver pago). **Nunca decide quem está no protocolo**: criador, e-mail do
  solicitante ou viajante (e-mail do viajante/beneficiário ou nome completo) — `fn_viagem_participa`/`fn_viagem_regra`. Coordenação
  não decide (segue com SPDs, UNESCO e realizado). Decisão **com senha**: Edge Function `assinar-remanejamento`,
  `acao:'decidir_viagem'` → `fn_viagem_decidir` (só service_role; hash `fn_viagem_hash` = protocolo + viajantes + trechos + diárias,
  mudou ⇒ `DOCUMENTO_ALTERADO`); registro em `viagem_decisoes` (só inclusão). Travas: `trg_viagem_guarda_decisao` (saída de
  `solicitado`, volta de `aprovado`, `aprovado_por/_em`) e `trg_viagem_viaj_guarda` (`sit_passagem/sit_diaria = 'aprovado'` gera o
  lançamento) só passam com `dima.viagem='decidir'`. A tela pergunta `fn_viagem_pode_decidir` só para mostrar os botões.
  **Auditor**: `fn_auditoria_viagens()` (service_role, chamada pelo agente de viagens do `auditor-ia` v21) lista aprovação por quem
  está no protocolo — antes da trava (16/10/2026 18:55 UTC) = `info` (histórico, 13 protocolos); depois, ou aprovado sem linha
  `aprovar` em `viagem_decisoes` = `critico`. Título "Viagem: aprovação…": a IA não muda a severidade.
- **Viagem não realizada e devoluções** (migração `20261120_viagem_devolucoes`; caso VGM-2026-021): na prestação, cada viajante
  com item **pago** pode ter desfecho `nao_realizada` (devolve diárias + pede o reembolso da passagem) ou `parcial` (devolve só as
  diárias não usadas) — `viagem_viajantes.desfecho` (NULL = realizada), só por `fn_viagem_registrar_desfecho` (viajante, quem pediu
  ou super_admin/coordenação; justificativa ≥ 20). Cada componente vira uma linha em `viagem_devolucoes` (DEV-AAAA-NNNN; nada se
  apaga, erro = `fn_viagem_devolucao_cancelar`, coordenação): diária `aguardando_devolucao` → `devolvido` (viajante anexa o
  comprovante do depósito na conta da UNESCO em `viagens-arquivos/devolucoes/<protocolo>/…` com SHA-256, `fn_viagem_devolucao_informar`,
  prazo 5 dias) → `confirmado`; passagem `aguardando_unesco` → `confirmado` (reembolso em dinheiro | crédito com a companhia | sem
  reembolso; **custo de cancelamento = bilhete − reembolso/crédito**, documento da UNESCO/agência obrigatório). **Confirma o
  financeiro (ou super_admin) fora do protocolo, com senha**: Edge Function `assinar-remanejamento` `acao:'confirmar_devolucao_viagem'`
  → `fn_viagem_devolucao_confirmar` (só service_role; hash `fn_viagem_devolucao_hash`). O que volta em dinheiro vira **lançamento de
  devolução** em `execucao_financeira` (valor **negativo**, pago, mesmo TDR/atividade, `estorno_de` = lançamento original; só nasce e
  nunca se altera fora da função — `trg_ef_guarda_estorno`); assim o TDR de execução direta, o razão e os relatórios devolvem o valor
  sozinhos. US$ = câmbio informado pela UNESCO, senão o do pagamento original. Crédito com a companhia **não** volta ao TDR. Tarefas
  (`entidade_tipo='viagem_devolucao'`): "Devolver diárias" (viajante), "Confirmar devolução de diárias"/"Confirmar reembolso da
  passagem" (financeiro), fechadas pelo sistema. Todos os viajantes não foram e nada pendente ⇒ protocolo **`nao_realizado`**
  (terminal; só pela função, `dima.viagem='devolucao'`); com devolução pendente o protocolo não vira `realizado`. Tela: quadro por
  viajante no detalhe (`renderDevolucoesViajante`), janelas `#modal-desfecho`, `#modal-dev-informar`, `#modal-dev-confirmar`,
  `#modal-dev-cancelar`; com devolução registrada não há Cancelar/Excluir do protocolo (cancelar marcaria pagos como cancelados).
- **Devolução vai à UNESCO antes de confirmar** (migração `20261226_viagem_devolucao_unesco`, pedido do dono 14/12/2026 pelo VGM-2026-021;
  testes `supabase/tests/viagens/20_devolucao_unesco.sql` (12 passos, produção em transação desfeita) e `node tests/viagens-devolucao-unesco/conferir.js`):
  **o comprovante das diárias vai SOZINHO** (migração `20261227_viagem_devolucao_unesco_auto`, pedido do dono 14/12/2026; testes
  `supabase/tests/viagens/21_devolucao_unesco_auto.sql`): gravou o comprovante (`fn_viagem_devolucao_informar`) ⇒ pendente em
  `fn_viagem_dev_unesco_auto_pendentes`; a tela chama `notificar-unesco-conclusao` `{acao:'drenar_devolucoes'}` (`devDrenarUnesco`) e o cron
  `viagem-devolucao-emails` (a cada minuto, só com pendência) é a reserva; envio sem pessoa (`fn_viagem_dev_unesco_reservar_auto`,
  `unesco_enviado_auto`, `unesco_enviado_por` NULL, histórico `devolucao_unesco_auto`); até 5 tentativas (`unesco_auto_tentativas/_erro`,
  `fn_viagem_dev_unesco_auto_falhou`; na 5ª avisa o financeiro na tarefa) e daí o botão **"Enviar à UNESCO"** vale; comprovante trocado sai de novo
  sozinho. Botão "Enviar/Reenviar à UNESCO" na diária só para reenviar ou quando o automático falhou. **Passagem** continua por botão
  **"Pedir reembolso à UNESCO"** — financeiro, coordenação ou super_admin com o módulo Viagens, **fora do
  protocolo** (`fn_viagem_dev_unesco_bloqueio`; tela pergunta `fn_viagem_devolucao_pode_enviar_unesco`). E-mail pela Edge Function
  `notificar-unesco-conclusao` `{acao:'devolucao', devolucao_id}` (v23): diária = comprovante anexado + pedido de confirmação do crédito e do
  câmbio; passagem = bilhete(s) ativos do viajante + pedido de reembolso/crédito à agência. Reserva/trava `fn_viagem_dev_unesco_reservar` e
  registro `fn_viagem_dev_unesco_registrar` (só service_role): `viagem_devolucoes.unesco_enviado_em/_por/unesco_envios`, linha `devolucao_unesco`
  no `viagem_notif_log` e comentário na tarefa do financeiro. **Confirmar exige o envio** (`trg_viagem_dev_exige_unesco`, `DEVOLUCAO_SEM_UNESCO`;
  `fn_viagem_devolucao_pode_confirmar` devolve `falta_unesco`). Comprovante (ou valor/data) trocado depois do envio anula o envio (precisa
  reenviar). Sem situação nova no check de `status` (o "enviado" é a coluna). Tela: rótulo `devRotulo`, janela `#modal-dev-unesco`
  (`abrirDevUnesco`/`confirmarDevUnesco`). **Conclusão**: "Notificar UNESCO — conclusão" vale também para **`nao_realizado`**; a função recusa
  outra situação e o e-mail lista as devoluções confirmadas (valores, reembolso/crédito/custo) e anexa comprovantes e documentos da UNESCO/agência.
- **Reembolso da passagem não segura o protocolo** (migração `20261228_viagem_encerrar_sem_passagem`, pedido do dono 15/12/2026 pelo VGM-2026-021:
  "as despesas com as passagens ficam a cargo da UNESCO resolver e depois nos passar"; testes `supabase/tests/viagens/22_encerrar_sem_passagem.sql`):
  todos os viajantes `nao_realizada` + nenhuma diária pendente (`aguardando_devolucao`/`devolvido`) ⇒ `nao_realizado` por
  `fn_viagem_encerrar_nao_realizado(protocolo, usuario)` (só service_role; chamada pela confirmação; comenta na tarefa da passagem que o protocolo
  fechou). A passagem segue `aguardando_unesco` depois do encerramento e o financeiro confirma quando a UNESCO informar (lançamento de devolução
  entra no TDR do mesmo jeito). Pedir o reembolso pelo botão é **opcional**: `trg_viagem_dev_exige_unesco` e `falta_unesco` valem só para diária.
  `realizado` também só é barrado por diária pendente. Tela: `devPendentes` conta só diárias, chip "N passagens: reembolso com a UNESCO"
  (`devPassagensUnesco`), rótulo "Reembolso com a UNESCO — aguarda o resultado". E-mail de conclusão (v25) lista as passagens que aguardam o resultado.
- **Prestação de contas por VIAJANTE e bloqueio** (migração `20261204_viagem_prestacao_viajante`, pedido do dono 29/11/2026; testes
  `supabase/tests/viagens/10_prestacao_viajante.sql` (produção em transação desfeita) e `node tests/viagens-prestacao/conferir.js`): cada
  viajante fica **em dia sozinho**, sem esperar os colegas do protocolo. Regra única em `fn_viagem_prestacao_falta(viajante)` →
  `vw_viagem_prestacao_viajante` (security_invoker; `situacao` = em_dia | pendente | encerrada | nao_se_aplica, `falta`, `dias_atraso`):
  viajou (ou em parte) ⇒ relatório + **cartões de embarque obrigatórios se houve passagem comprada** (`tem_passagem` e `sit_passagem='aprovado'`);
  não viajou ou viajou em parte ⇒ comprovante de devolução das diárias **enviado** (`devolvido` basta; a confirmação do financeiro e o
  reembolso da passagem não prendem o viajante). Protocolo `realizado`/`nao_realizado` = encerrada. **Bloqueio** (`fn_viagem_bloqueio_calc`,
  só interno): prazo = retorno + 5; bloqueia com **um** protocolo pendente a **mais de 15 dias** de atraso depois do prazo, ou com **2**
  protocolos em aberto (aprovado/em prestação), mesmo no prazo — não entra no terceiro. Pessoa = CPF (só dígitos) **ou** e-mail **ou**
  `beneficiario_id`. Travas: `trg_viagem_viaj_prestacao` (incluir/alterar viajante em rascunho/solicitado) e `trg_viagem_prestacao`
  (rascunho→solicitado, solicitado→aprovado; e `realizado` recusado sem relatório/cartões de quem viajou, `VIAGEM_PRESTACAO_INCOMPLETA`);
  erro `VIAGEM_PRESTACAO_PENDENTE` (texto de `fn_viagem_bloqueio_msg`). Tela: `fn_viagem_bloqueio_pessoa` (ao escolher o beneficiário e antes
  de gravar), `fn_viagem_bloqueio_beneficiarios` (coluna Prestação), `prestSelo`/`prestResumo`/`prestFaltaDocs` (selo por viajante, "N de M
  em dia" no cartão); a janela de prestação envia só quem anexou e o viajante vê só o dele (`devSouViajante`). O e-mail diário
  (`cron-prestacao`) lê a mesma view: aviso ao vencer o prazo, aviso de bloqueio depois de 15 dias; quem só deve a devolução recebe o aviso
  da devolução. `prestacao-publica` (link sem login) recusa sem cartões quando houve passagem comprada (`exige_cartoes`). Mudou o número
  (5/15/2)? Mudar em `fn_viagem_bloqueio_calc`, `PREST_ATRASO_MAX` (tela) e `ATRASO_MAX` (cron).
- **Trocar/remover relatório e cartões de embarque antes de validar** (migração `20261216_viagem_prestacao_troca`, pedido do dono 07/12/2026;
  testes `supabase/tests/viagens/rodar_troca.sh` (Postgres local, 27 passos) e `node tests/viagens-prestacao/conferir.js`): só com o protocolo
  `aprovado`/`em_prestacao`; depois de "Confirmar realizado" (ou não realizado/cancelado/rejeitado) relatório e cartões não mudam por caminho nenhum
  (`VIAGEM_PRESTACAO_VALIDADA`). Trocar relatório, trocar cartão ou **remover** cartão = `fn_viagem_prestacao_trocar(viajante, tipo, acao, indice, url,
  nome, motivo≥10)` (arquivo novo na pasta `viagens/<protocolo>/viajante-<id>/`, conferido em `storage.objects`; relatório só PDF e nunca sai).
  Quem: o próprio viajante, quem criou o protocolo, super_admin/coordenação/**financeiro** com o módulo Viagens (`fn_viagem_prest_pode_trocar`; a
  tela pergunta `fn_viagem_prest_trocaveis`). Nada se apaga: o arquivo antigo fica no bucket e o gatilho `trg_viagem_prest_arquivos` grava cada
  troca/remoção em `viagem_prestacao_trocas` (só inclusão; lida por quem vê o protocolo) e **recusa** usuário logado que tente substituir/tirar arquivo
  por UPDATE direto (`VIAGEM_PRESTACAO_TROCA`). Acrescentar segue pelo envio da prestação. O link público (service_role) ainda reenvia o relatório
  enquanto vale, registrado com origem `link_publico`. Tela: botões no quadro "Prestação de contas" do viajante e na janela de prestação
  (`prestJaRelatorioHtml`/`prestJaCartoesHtml`, o antigo "Substituir relatório" saiu), janela `#modal-prest-troca` (`prestTrocaAbrir`/`prestTrocaConfirmar`),
  histórico "Trocas e remoções" (`prestTrocasHtml`). Remover o único cartão obrigatório volta o viajante a pendente (a tela avisa). **Acrescentar cartão** (07/12): botão no quadro do
  viajante (`prestBotaoAcrescentar` → janela `#modal-prest-troca` no modo `acrescentar`, sem motivo) grava **na hora** por `prestAcrescentarCartao`
  (envia o arquivo, relê os cartões e faz UPDATE só acrescentando — o gatilho deixa passar; até 6). Na janela de prestação, cartão escolhido e não
  enviado mostra "ainda não gravado" e fechar pede confirmação (caso VGM-2026-030: removeu o errado, escolheu o novo e não clicou em Enviar).
- **Antecedência** (migração `20261124_viagem_antecedencia`, `trg_viagem_antecedencia`): em rascunho/solicitado, `dt_saida` ≥ data do
  protocolo (`criado_em`, hora do Acre) + 5 dias (`VIAGEM_ANTECEDENCIA`), retorno ≥ saída e enviar exige a saída; conferido ao criar, ao
  mudar as datas e ao enviar (protocolos antigos não são revistos). Tela: `viSaidaMinima`/`viErroDatas` (mesma conta) e `min` no calendário.
- **Fonte da viagem por linha** (migração `20261120_viagem_fonte`): cada atividade reserva o valor de viagens num TDR
  `execucao_direta` (só super_admin cria/marca e ele **já nasce `aprovado`**, sem o fluxo de revisão — `trg_tdr_guarda_direta` +
  registro em `tdr_acoes` por `trg_tdr_direta_registro`, migração `20261121_tdr_reserva_viagem_direta`; checkbox "Reserva para
  passagens e diárias" no novo TDR), que passa pela trava de saldo livre de sempre (linha comprometida não consegue reservar). O protocolo escolhe a
  fonte em duas etapas — linha (`#f-linha`) e TDR de reserva dela (`#f-fonte`), só `execucao_direta` aprovado; `#f-fonte-saldo` mostra o que resta × a viagem e o envio é recusado na tela se passar (`excessoFonte`); na aprovação o banco recusa de novo (`trg_ef_limite_tdr_direta`) — gravada em `viagem_protocolos.tdr_id`; `trg_viagem_fonte` confere, põe a atividade do TDR
  e trava a troca fora de rascunho/solicitado. **Quem pede em cada linha** (migração `20261121_viagem_fonte_responsavel`): super_admin em qualquer uma; a 2.1.7 é aberta a todos;
  nas demais só o responsável ou substituto ativo da atividade (`fn_viagem_pode_usar_fonte`, conferido no trigger com `auth.uid()` = quem preenche;
  coordenação não tem passe livre). A tela lista só `fn_viagem_fontes_permitidas()` e a janela de aprovar mostra se quem pediu podia usar a linha. O lançamento do viajante vai para o TDR do protocolo; a fonte entra no
  `fn_viagem_hash`. Protocolo já aprovado sem nada pago: `fn_viagem_trocar_fonte` (super_admin, motivo ≥ 20, move os a pagar).
- **Comprovantes da emissão** (migração `20261120_viagem_comprovantes`): protocolo **aprovado** (a aprovação já manda à UNESCO
  "Providenciar passagens e diárias") ⇒ `trg_viagem_comp_unesco` cria "Anexar bilhetes" (5 dias) e "Anexar comprovante de pagamento
  das diárias" (até a saída) para **todos os financeiro** ativos fora do protocolo (`fn_viagem_dev_confirmadores`; ids em
  `viagem_protocolos.tarefa_bilhetes_id/tarefa_diarias_id`, `entidade_tipo='viagem_comprovante'`). `viagem_comprovantes` (só inclusão;
  trocar = linha nova, a antiga `ativo=false`/`substituido_por`): `bilhete` (agência, O.S., localizador, nº, emissão, tarifa, taxas,
  total) ou `diaria` (data e valor pago); arquivo em `viagens-arquivos/comprovantes/<protocolo>/…` com SHA-256. Grava só
  `fn_viagem_comprovante_salvar` (financeiro/coordenação/super_admin fora do protocolo, `fn_viagem_comp_pode`). **Bilhete ⇒ Σ dos
  bilhetes ativos = valor real das passagens** (trechos na proporção) e o lançamento **a pagar** acompanha; pago não muda.
  Comprovante de diárias só registra (pagar continua em Financeiro com senha). Tarefa fecha sozinha quando todos os viajantes com o
  item têm comprovante; o viajante é avisado no sino. Tela: quadro "Comprovantes da emissão" por viajante (`renderComprovantesViajante`),
  janela `#modal-comp`; o roteiro em PDF é lido no navegador por **`js/viagem-bilhete.js`** (`ViagemBilhete.ler`, pdf.js 4.7.76, formato
  Flytour; confere o nome do passageiro). O e-mail de conclusão à UNESCO (`notificar-unesco-conclusao` v20) anexa bilhetes e
  comprovantes. `viagem_protocolos.notificado_unesco_em` só passou a existir aqui (a tela gravava numa coluna que não havia).

### Relatórios — visual, catálogo e folha A4
- `pages/relatorios.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/relatorios.css` (prefixo `re-`; cor de cada tema do catálogo = token `--re-*`).
  Sem `<style>` próprio; ícones SVG por `reIc()` (um por tema em `TEMAS[].ic`), sem emoji. Texto do banco sempre por `esc()`.
- Duas colunas: catálogo (busca sem acento + chips de tema + lista agrupada) e o relatório escolhido (filtros, Gerar, Exportar).
  Quem vê cada tema continua em `getAbasPermitidas()` (permissões `relatorios_*`).
- **A folha (`.doc-wrap`) é papel: branca nos dois temas** — redefine os nomes do `global.css` com os valores claros no próprio
  escopo, porque é o que vai para PDF/impressão. Cor do selo do tema na folha por `data-tema` (CSS), nunca hex no JS.
- Janela de exportação: classe **`re-ov`** (no seletor de escopo de `diagnostico-mesa.css`); Esc fecha, Tab preso, foco volta.
- **Folha A4 = `wrapDoc()` → `FolhaA4.html()`** (padrão único, ver "Relatórios A4 — PADRÃO ÚNICO"; todos os 39): `.doc-wrap` com a largura exata do A4 (210 mm / 297 mm em `.doc-paisagem`, padding
  10 mm = margem da impressão) com cabeçalho (logos do topo à esquerda, logo do projeto à direita, título + selo + "Gerado em"),
  identificação do projeto (de Dados do sistema), corpo e rodapé (parceiros centralizados + "Impresso por"). Logos por `DimaLogos`.
- **PDF = motor de impressão do navegador** (`exportPrint` → `prepararImpressao`: `FolhaA4.paginar` divide a folha da prévia em
  páginas A4 dentro de `#print-area`, cada uma com cabeçalho, rodapé e "Página X de Y"; `@page` com margem 0). Texto pesquisável. **Nada de html2pdf/html2canvas** (fotografava a página e cortava linhas na quebra) e nada
  sai do navegador. Nome sugerido do PDF = `document.title` durante a impressão.
- **Largura**: a janela de exportação abre na orientação do relatório (`paisagem:true` em `RELATORIOS` para 9+ colunas) e a prévia
  tem o tamanho do A4; `expAjustar()` mede (`docExcede`) e, se algo passar, liga `.doc-fit` (letra menor) e depois `.doc-fit-max`
  (quebra em qualquer ponto) e avisa. Texto quebra só entre palavras (`overflow-wrap: break-word`) — **nunca** `anywhere`/
  `word-break: break-word` no caso geral: encolhe a coluna de texto à largura de uma letra.
- **Matriz (M1/M2/M4)** usam `matrizBase()`: progresso por `vw_matriz_progresso.id` (= `matriz_itens.id`, não existe
  `matriz_item_id` na view), código `produto·posição` e a mesma situação da Matriz (Atingida, Em andamento, Sem registro,
  Qualitativa). M4 = "Indicadores abaixo da meta" (todos com meta não atingida, do mais distante), sem vermelho.
- **Grupo "Orçamento e remanejamento"** (tema `orcamento`, cor `--re-orc`, permissão `relatorios_orcamento`; financeiro tem por padrão):
  Or1 Remanejamentos (`remanejamentos` + itens **ativos**), Or2 Cancelamentos de TDR (`tdr_cancelamentos`), Or3 Liberações de saldo
  (`contrato_encerramentos` + termo anexado), Or4 Extrato da atividade (`fn_orcamento_extrato`, atividade obrigatória). Só leitura;
  os A4 de cada pedido continuam na tela Remanejamento.
- `resultados.codigo` já é `'R1'`…`'R4'`: exibir como está e filtrar por `resNum(codigo) === filtro` (o filtro manda o número).
- **Filtros (revisão 11/10/2026)**: filtro de atividade/fornecedor sobre produto compara `contrato.atividade_id`/`contrato.fornecedor_id`
  — o embed precisa trazer essas colunas (P2/P1/F2 zeravam porque comparavam `atividade.id` sem pedir o id). Opções de cada `<select>`
  = valores reais do enum/coluna (tipo de TDR é PF/PJ; situação de produto ≠ situação financeira; viagem tem realizado/em_prestacao).
  Filtro declarado em `RELATORIOS[].filtros` **tem** de ser lido pela função, senão tirar da lista. Data fim sobre timestamptz
  usa `+'T23:59:59'`. "Remover duplicados" de embed só por `id` — nunca por valor (F1/F5/V2 descartavam contratos de mesmo valor).
  Lista de fornecedores = `fn_fornecedores_diretorio()` com inativos marcados "(inativo)". T3 = TDR `aprovado`/`em_licitacao` sem contrato.
- **Saldo e execução por atividade** (F1, F5, A1 — 22/10/2026) leem `vw_saldo_atividade` por `saldoPorAtividade()` (US$, mesmo
  saldo da Visão Geral; inclui a execução direta das viagens). Nunca voltar a somar `contratos.valor_*` para saldo de atividade.
- **Execução direta (viagens pagas pela UNESCO)** nos relatórios: F2/F6 incluem lançamentos `a_pagar` sem contrato; F3 traz
  atividade e TDR do próprio lançamento e US$ = `valor_usd_unesco` ou estimado com "≈"; T3 exclui TDR `execucao_direta`;
  V2/V3 mostram "Pagamentos sem contrato"; A4/Visão Geral mostram o consumo do TDR de execução direta (3º parâmetro `direta` de
  `gerarRelatorioSaldoAtividadeHTML`, de `vw_tdr_execucao_direta`); **Vi5** "Execução direta: passagens e diárias" (consumo do
  TDR + passagens × diárias + gasto por protocolo, de `vw_viagens_execucao`).
- **A5 "Ficha completa da atividade"** (`relA5`): uma ficha por atividade (responsável/substituto, valores, TDRs com situação e rodada,
  contratos de cada TDR e sem TDR com pago/saldo, indicadores da Matriz, tarefas da atividade ou de seus TDRs). Filtros de marcar:
  lista de atividades (`#fil-a5-atividades`, nenhuma = todas) e blocos "O que mostrar" (`A5_BLOCOS`). US$ da atividade = `vw_saldo_atividade`;
  R$ de TDR/contrato/pago = cadastro e `execucao_financeira`; "≈ R$" = PTAX (`fn_cotacao_usd`). Matriz é por **atividade** (`atividade_matriz`),
  não por TDR. Excel/CSV do A5 saem dos dados planos (`_a5`, `a5Exportar`): uma aba por bloco, números como número.
  **Produtos dos contratos** e **Total por fornecedor** (blocos `produtos`/`fornecedores`, filtro `#fil-a5-prod`): pago / a pagar pela
  **situação do produto** (`a5ProdEstado`: `pago`; `aprovado`/`entrega_parcial` = a pagar; valor = `valor_aprovado` se houver, senão
  `valor_brl`); "Pago em" = `dt_pagamento` do lançamento pago do mesmo contrato + `numero_produto` (produto antigo sem esse vínculo =
  "sem lançamento ligado"). Fornecedor = contratos não cancelados, por atividade e consolidado no quadro-resumo; saldo = contratado − pago.
- **P6 "Produtos enviados para pagamento"** (`relP6`, grupos Produtos e Financeiro; 15/12/2026): lançamento `a_pagar` de contrato ligado ao
  produto pela entrega que o gerou (`contratos_produtos_entregas.lancamento_id`; antigo sem vínculo = contrato + `numero_produto`, como
  `fn_pat_lancamento_do_produto`). Entregas `em_conferencia` (valor previsto, ainda sem lançamento) só pelo filtro Situação (padrão = só a pagar). Agrupa por fornecedor, atividade ou os dois;
  "Desde" = criação do lançamento ou início da conferência; US$ ≈ última `cotacoes_usd`; selo "E-mail à UNESCO" pela regra de `unescoRecebeu()`
  (`P6_UNESCO` = cópia de `NOTIF_UNESCO`). Opcionais: histórico (entregas, devoluções da conferência por `fn_conf_devolucoes`, avaliação, envio ao
  Financeiro) e e-mails (`produto_notif_log` por destinatário), uma linha por evento fora do grupo do produto (passam de página). Lançamento de
  contrato sem produto (indenização) fica fora, com aviso. Planilha/CSV pelos dados planos `_p6` (`exportarAbas`, também usada pelo A5).
  Abre com o **Resumo** (contagem a pagar + tabela fornecedor · contrato e produto · vencimento · valor, na ordem dos grupos);
  "Só o resumo" esconde o detalhe. Semente `tests/relatorios/sementes/pagamentos.js` (`P6_AGR`, `P6_SIT`, `P6_SIMPLES`, `P6_RES`).
- **T4 "TDRs contratados com saldo"**: saldo = `tdrs.valor_brl` − Σ contratos não cancelados do TDR; "já liberado" = Σ `contrato_encerramentos`
  `economia_contratacao` `ativo` do TDR; "falta liberar" = saldo − liberado (botão Liberar economia do TDR). Negativo = seção "Contrato acima
  do valor do TDR". Aparece em vários grupos pelo campo opcional **`temas:[...]`** de `RELATORIOS` (`temasRel(r)`; visível se a pessoa tem
  qualquer um; em "Todos" só no grupo principal `tema`, que também dá o selo da folha).

### Auditoria IA — visual, faixa da execução e tratamento dos achados
- `pages/auditoria.html` + `js/auditoria.js` usam o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema
  `diag_tema`, seletor Claro/Escuro no topo) e componentes em `css/auditoria.css` (prefixo `au-`; severidade = classe
  `.s-<severidade>` com token `--au-*`). Sem `<style>` próprio; ícones SVG por `auIc()`, sem emoji (nem nas mensagens que a
  tela gera no assistente). Texto do assistente: `esc()` antes de aplicar `**negrito**` e quebras.
- **Faixa da execução** (`renderFaixa`): data da última auditoria e "há N dias"; acima de `DIAS_VELHA` (7) fica âmbar e
  lembra que **não há rotina automática** (a auditoria só roda pelo botão ou `/auditar`). Execução antiga do histórico mostra
  "não é a mais recente" + "Ver a mais recente".
- Lista abre em **Abertos** (aberto + em_análise), crítico → baixo; os **informativos** ficam num grupo recolhido no fim.
- **Contexto do achado** (migração `20261129_auditoria_contexto`): `fn_auditoria_contexto(execucao)` (super_admin/coordenação) dá, pelo
  registro apontado (`referencia_tabela/referencia_id`), contrato (número e objeto), fornecedor, produto (número e descrição **completa**),
  entrega, atividade e TDR. Na lista: linha "Contrato · Fornecedor" (`ctxLinha`); aberto: quadro com tudo e links (`ctxBloco`). Desde o
  `auditor-ia` v28 (29/11/2026) as descrições levam o texto inteiro (objeto, produto, objetivo, indicador): não voltar a cortar com "...".
- **Achado "sem mapeamento na Matriz" → conferência** (migração `20261129_auditoria_conferencia_matriz`; `auditor-ia` v29):
  `fn_auditoria_conf_matriz(execucao)` diz, por achado, a entrega, se quem vê pode conferir (`fn_conf_bloqueio`), quem confere e se já
  conferiu. Quem pode vê o botão **"Conferir na Matriz"** (`produtos.html?conferencia=<entrega>&parte=matriz` abre `ConfProd.abrir`) e a
  barra "Conferir em sequência" (`?conferencia=historico&parte=matriz` = fila "Completar histórico" só com a Matriz pendente, `histSo`);
  os demais leem quem confere e usam "Propor tarefa". Concluir a conferência da Matriz resolve o achado (`trg_conferencia_resolve_achado`,
  com "contribui com N indicadores" ou "não contribui — justificativa"), e o auditor não aponta mais entrega com a Matriz conferida.
- **Botão por tipo de achado** (`AU_ACOES` em `js/auditoria.js`: título + tabela da referência → módulo, rótulo, endereço): só leva à
  tela, que decide com as travas de sempre; aparece só com o módulo liberado (`acessoLiberado`). Entradas pela URL: `financeiro.html?lancamento=`,
  `viagens.html?protocolo=`, `matriz.html?indicador=`, `atividades.html?atividade=`, `remanejamentos.html?destino=<atividade>` (pedido novo com
  a atividade como destino, só coordenação), `patrimonio.html?incorporar=<produto>`, `produtos.html?conferencia=quem|historico`, `tdrs.html?tdr=`.
  Tipo novo de achado ⇒ uma linha em `AU_ACOES`.
- **Achados que não voltaram se fecham** (migração `20261129_auditoria_fechar_ciente`; `auditor-ia` v30): cada agente roda com cliente próprio
  que anota consulta com erro, as consultas não têm mais limite curto (`LIMITE_CONSULTA` = 1000, o teto do PostgREST) e a execução grava
  `auditoria_execucoes.agentes_falhos`. No fim, `fn_auditoria_fechar_ausentes` (só service_role) fecha os abertos das execuções anteriores:
  não voltou = `resolvido` ("Não apareceu na auditoria de …"); voltou = `ignorado` ("Repetido na auditoria de …", a cópia nova segue aberta).
  Nunca fecha achado de agente que falhou (`fn_auditoria_agente` = prefixo do título ou domínio, mesmos nomes do auditor), nem o preso a tarefa
  aberta ou proposta pendente (`fn_auditoria_em_tratamento`); execução sem `agentes_falhos` (anterior à v30) não fecha nada. Agente novo no
  auditor ⇒ nome em `rodar('<agente>', …)` e, se tiver prefixo próprio no título, em `fn_auditoria_agente`.
- **Ciente em lote** (informativos): botão "Marcar como ciente…" no grupo dos informativos (`abrirCiente`, janela `#au-modal` com `#au-modal-extra`)
  → `fn_auditoria_marcar_ciente(ids, motivo ≥ 10)` (super_admin/coordenação; só `info` aberto e fora de tratamento) = `ignorado` + `ciente`.
  A mesma linha (título e registro iguais) da próxima auditoria nasce ciente (`trg_auditoria_herda_ciente`); texto mudou ⇒ volta a aparecer.
- **Orçamento** é domínio virtual da tela (`domDe`): achado `financeiro` com título "Orçamento: …" (o check de
  `auditoria_registros.dominio` não tem `orcamento`) — filtro e barra próprios, banco igual.
- **Resolver e ignorar exigem texto** (mesma janela `#au-modal`): grava `status`, `resolvido_por`, `resolvido_em` e
  `comentario_resolucao` (no ignorado, é o motivo). Nunca ignorar sem motivo.
- **Assistente** (`chat-auditor` v5, 27/11/2026): `exigirPerfil(['super_admin','coordenacao'])` e **toda ferramenta usa
  `clienteDoUsuario(req)`** (RLS) — nunca service_role nas ferramentas. Ferramentas (`betaTool` do tool runner, SDK `@1.14.0`
  fixado) só leem; saldo só de `vw_saldo_atividade`/`fn_orcamento_extrato`. Nenhuma lê CPF/CNPJ, banco, e-mail ou nome de
  viajante, e toda saída passa por `_shared/redigir.ts`. Ferramenta nova = mesma regra + rótulo em `ROTULO_FERRAMENTA`
  (a tela mostra "Consultou: …"). Modelo `claude-sonnet-5-5`, effort `medium`, fallback de recusa `default`, até 8 rodadas,
  histórico de 30 mensagens.
- **Conversas gravadas** (v6, migração `20261128_ia_conversas`, ROPA TRAT-009): `ia_conversas` + `ia_mensagens` (pergunta
  e resposta, `ferramentas`, tokens), **escrita só pela Edge Function** (sem policy nem grant de escrita — não criar),
  leitura só da própria pessoa. O histórico enviado à IA vem **do banco** (`conversa_id`), nunca da tela. Limite por pessoa
  `LIMITE_HORA` 30 / `LIMITE_DIA` 150 (429). Pergunta digitada passa por `redigirDadosPessoais` antes de gravar. Retenção:
  `fn_ia_aplicar_retencao` (cron `ia-retencao`) troca o texto por "[apagado pela retenção]" depois do prazo do TRAT-009
  (1 ano) — UPDATE, nunca apagar linha. Tela: seletor de conversas + "Nova conversa"; retoma a última se tiver < 12 h.
  Ferramenta nova ⇒ rótulo também em `CHAT_FERRAMENTAS` (`js/auditoria.js`).
- **Tarefas e pessoas** (v7): ferramentas `tarefas` (por pessoa/papel, abertas/atrasadas, dias de atraso, subtarefas
  pendentes; RLS de `tarefas` esconde as restritas) e `pessoas` (perfil e atividades; sem e-mail/telefone). Nome é achado
  por busca aproximada (`casaNome`: palavra igual, começo ou até 2 letras trocadas) — "Elienton" acha "Elielton".
- **Quadro de consumo** (migração `20261128_ia_consumo`): cartão "Consumo do assistente" na lateral da Auditoria, de
  `fn_ia_consumo(inicio, fim)` (super_admin vê todas as pessoas; os demais, só o próprio; nunca o texto). Custo **estimado**
  por `fn_ia_preco(modelo)` com tokens de entrada, saída, leitura e escrita de cache — preço mudou ⇒ mudar `fn_ia_preco`.
  A cobrança real é a do Console da Anthropic (conta dona da `ANTHROPIC_API_KEY`).
- **Painel do assistente** (v8, 28/11/2026): código em **`js/auditoria-assistente.js`** (carregado depois de `auditoria.js`;
  estilos `ach-*` em `css/auditoria.css`). Gaveta à direita que **expande** (`expandirChat`, preferência no aparelho
  `au_chat_expandido`) com a lista de conversas por dia à esquerda e o uso do mês; boas-vindas com saudação e 4 cartões;
  pergunta em pílula, resposta sem balão. Resposta em **streaming**: corpo `stream: true` ⇒ SSE `conversa`, `ferramenta`
  (a tela mostra "Consultando …" e descarta o texto anterior, que era preâmbulo), `texto`, `fim` (resposta oficial gravada,
  `mensagem_id`, `custo_usd`) ou `erro`; sem `stream` a função ainda responde JSON. Texto do modelo só por **`mdSeguro`**
  (escapa tudo; negrito, código, listas, tabelas) e link só dos 4 formatos de `CHAT_LINK_OK`
  (`tarefas|contratos|tdrs|remanejamentos.html?…=<uuid>`), que as ferramentas devolvem no campo `link`. Custo por resposta
  gravado pelo banco (`trg_ia_mensagem_custo` → `ia_mensagens.custo_usd`); avaliação útil/não útil por `fn_ia_avaliar`
  (só a dona da conversa; migração `20261128_ia_avaliacao`).
- **Auditoria → Tarefas** (Fase 1, migração `20261128_ia_propostas_tarefa`; `chat-auditor` v9): **o assistente só PROPÕE.**
  Ferramenta `propor_tarefas` grava rascunho em `ia_propostas_tarefa` (sem policy de escrita; lê só quem pediu ou super_admin)
  com atividade, TDR, responsável e substituto vindos de **`fn_ia_vinculo_achado`** (entrega/produto/contrato → contrato;
  lançamento e viagem → os próprios `atividade_id`/`tdr_id`; indicador da Matriz → atividade só se houver uma; TDR só se for
  da mesma atividade e não cancelado). Agrupa por atividade + responsável + TDR + tipo de problema, uma subtarefa por achado;
  pula achado com tarefa aberta (`fn_auditoria_tarefa_aberta` pela **`auditoria_registros.chave`** = tabela:registro:título
  sem números) ou com proposta pendente. **A tarefa só nasce por `fn_ia_proposta_aprovar`**, com a sessão de quem pediu
  (ou super_admin; recusa sem sessão e `service_role`, então a IA não aprova): `fn_criar_tarefa` (criador = quem aprovou,
  tipo `auditoria`, `atividade_id`, `entidade_tipo='auditoria_proposta'`) + `tarefa_tdrs` + `tarefa_checklist` +
  `auditoria_tarefa_vinculos`; achados viram `em_analise`; o que a pessoa mudou fica em `alteracoes`. Fluxo por
  `trg_auditoria_tarefa_fluxo`: tarefa concluída ⇒ achados `resolvido` ("Tratado na tarefa TR-…"); cancelada ⇒ `aberto`;
  reaberta ⇒ `em_analise`. Tela: cartão no chat (`desenharPropostas`/`acaoProposta`): título, responsável (da atividade ou
  outra pessoa), prazo, prioridade, TDR da atividade, descrição, achados marcáveis; "Aprovar e criar" chama o e-mail
  `enviar-email-tarefa` (`atribuicao`). Prazo sugerido: crítico 3, alto 7, médio 15, baixo 30 **dias úteis** (seg–sex, sem feriado).
  **Fase 2** (migração `20261129_ia_propostas_fase2`; `chat-auditor` v10): a regra de propor mora **só no banco** —
  `fn_ia_propor_tarefas(registros, agrupar, titulo, justificativa, conversa)` (super_admin/coordenação, sessão da pessoa; até 80
  achados e 15 propostas; prazo por `fn_ia_somar_dias_uteis`; texto por `fn_ia_redigir`, a mesma redação de `_shared/redigir.ts`),
  chamada pela ferramenta do assistente e pelo botão **"Propor tarefa"** do achado (`proporTarefa`, um achado = uma proposta, janela
  `#au-prop`). Regra nova de propor entra na função SQL. `fn_auditoria_tratamento(execucao)` dá a situação de cada achado
  (`em_tratamento` | `voltou` = a tarefa da mesma chave foi concluída e o achado reapareceu | `tratado` | `proposta`), mostrada na
  linha `.au-trat` do cabeçalho (`tratLinha`) com "Abrir TR-…"/"Ver proposta"; lateral "Propostas aguardando o ok"
  (`carregarPropostasPendentes`; roda antes de `auditoria-assistente.js` carregar — não usar as constantes de lá nela).
  `trg_auditoria_herda_tarefa`: achado novo cuja chave tem tarefa aberta já nasce ligado a ela e `em_analise`.
  **Fase 3** (migração `20261129_ia_acompanhamento`; `chat-auditor` v11): `fn_auditoria_acompanhamento()` (super_admin/coordenação;
  só tarefas que a pessoa vê, `fn_pode_ver_tarefa`) = tarefas ligadas a achados (abertas + concluídas há ≤ 30 dias) com dias de atraso,
  **dias sem movimento** (último histórico ou comentário; "parada" = aberta, no prazo, ≥ 7 dias), achados abertos; achados que voltaram
  na última auditoria; propostas pendentes há > 3 dias. Lida pela ferramenta `acompanhar_tratamento` e pelo quadro "Acompanhamento das
  tarefas" da lateral (`carregarAcompanhamento`). **Cobrar** = comentário na tarefa escrito e enviado pela pessoa (`abrirCobranca` /
  `enviarCobranca` → `fn_comentar_tarefa` + e-mail `comentario`; texto sugerido, editável); o assistente só redige, nunca envia.
- Janela com classe **`au-ov`** (no seletor de escopo de `diagnostico-mesa.css`): Esc fecha, Tab preso, foco volta. O painel
  do assistente (`.au-chat`, também `au-ov`) não bloqueia a página; Esc fecha. "Perguntar ao assistente" no achado preenche a
  pergunta com título e referência.

### Repositório de Referências — matérias, veículos e links seguros
- `pages/repositorio.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e componentes em `css/repositorio.css` (prefixo `rp-`; cor da inicial do veículo = token `--rp-v0..5`
  por hash do nome). Sem `<style>` próprio; ícones SVG por `rpIc()`, sem emoji. Texto do usuário sempre por `esc()`.
- **Uma ficha por matéria** (`agrupar`/`chaveMateria`): links com o mesmo começo de título (60 caracteres, sem acento,
  maiúscula e pontuação) se juntam; os veículos viram botões que abrem cada link. O banco segue com **um registro por link**
  (`repositorio_links`) — o agrupamento é só da tela. Detalhe da matéria lista os veículos com "Abrir" e, para super_admin,
  "Desativar" (confirmação em janela própria; desativar = `ativo=false`, nunca DELETE).
- **Só http/https** (`urlSegura`): endereço fora disso não salva, não vira link e a imagem de capa não carrega.
- **Sem ícone do Google**: a inicial do veículo é desenhada na página (`avatar`). Não voltar a usar `google.com/s2/favicons`
  — cada visita revelava ao Google os sites do repositório. A capa (`imagem_url`, do site) só aparece no detalhe.
- Ao colar o link: avisa se ele já existe (bloqueia salvar) e se a matéria já está no repositório por outro veículo (só aviso).
- Janelas: classe **`rp-ov`** (no seletor de escopo de `diagnostico-mesa.css`), pilha `rpAbrir`/`rpFechar` (Esc, Tab, foco).

### Mapa Interativo — moldura no tema, mapa sempre claro, tela cheia
- Nome na plataforma = **"Mapa Interativo"** (menu, título, cabeçalho; nav `mapa` segue o mesmo id). A página pública
  `publico.html` continua dizendo "Mapa de Entregas" (fora do escopo).
- `pages/mapa.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo) e os estilos da página em `css/mapa.css` (o `<style>` saiu da página; as cores fixas viraram os nomes
  do `global.css`, que a mesa tematiza). **Só a moldura muda com o tema** (topo, abas de camadas e painéis, painel lateral,
  janelas). **Ficam claros nos dois temas**: o mapa (`#mapa`/`.leaflet-container`: pontos, popups, etiquetas, mapa base,
  minimapa, rosa dos ventos) e o Relatório Ambiental (`#modal-relatorio > div`), que redeclaram os valores claros em `css/mapa.css`.
- Cor nova em estilo inline da moldura = token (`var(--branco)`, `var(--cinza-*)`, `var(--erro)`…), nunca hex; **branco de texto
  sobre fundo colorido fica `#fff`**. Cor de camada/marcador do Leaflet (atributo SVG) **não** aceita `var()` — fica hex.
  Os relatórios que abrem em janela própria (Relatório CAR e o de impressão) são documentos à parte, com `<style>` próprio.
- Ícones da moldura por `mpIc()` (SVG, sem emoji). Os ícones dos **tipos de entrega** (catálogo de emoji do cadastro) e os do
  Relatório Ambiental ficam como estão.
- `.btn-outline` e `.btn-close` não existem no `global.css`: o estilo deles está em `css/mapa.css`.
- Janelas (`.modal-overlay`, abertas por `style.display`): `mpVigiarJanelas()` observa o `style` e mantém a pilha — Esc
  clica o `.btn-close` da janela de cima, Tab preso, foco volta.
- **Tela cheia** (`alternarTelaCheia()`, botão `#btn-tela-cheia`): Fullscreen API no `documentElement` + `body.mapa-cheio`, que
  fixa `.mapa-wrapper` (z-index 150) sobre a sidebar (100) e o topo (50); a animação de entrada do `.page-body` é anulada
  (o `transform` viraria bloco de contenção do `fixed`). Tudo o que abre por cima continua acima: painéis das camadas (dentro do
  wrapper), painel CAR 600, menus 1000, ajuda 1200, janelas/toast 9999, foto/vídeo 99999. Trilho, gaveta, busca e status moram
  dentro do wrapper e vêm junto. Esc fecha primeiro a janela aberta; sem janela, sai da
  tela cheia. Camada nova que abre por cima do mapa precisa de z-index acima de 150.
- **Migração do Mapa das UCs do SIGUC** (inventário, decisões e etapas em `docs/mapa/inventario-siguc.md`; alertas/focos
  serão LIDOS do SIGUC por API, sem coleta própria; sem área desenhada, brigadas, ocorrências e estações). **Etapa 1 (28/11/2026)**:
  módulos do SIGUC adaptados (seção 4 do `NOTICE`): `js/mapa-medicao.js` (`medMontar`: coordenada graus+UTM, distância, área;
  `_medindo()` faz os cliques do mapa ignorarem CAR/camadas), `js/mapa-gps.js` (`gpsMontar`, nada é gravado), `js/mapa-kml.js`
  (KML/KMZ na "Nova camada"; vendor `togeojson-7.1.2`), `js/mapa-camadas-config.js` (`ccf*`: janela configurável e cor por atributo
  em `apa_demarcacoes.style_config.popup/colorirPor`, editor na engrenagem da camada) e `js/mapa-cartografia.js` (`CART`: escala,
  legenda única montada por `_atualizarLegendaMapa()` a cada `layeradd/layerremove`, rótulo da imagem). Camada nova ⇒ registrar no
  catálogo (ver "WebGIS" abaixo). **Rios do IBGE** = `CCAR:BC100_AC_2023_*` (o `CCAR:BC250_*` do SIGUC não existe mais) e **NASA GIBS** exige
  `GoogleMapsCompatible_Level{N}` por produto (`GIBS_CAMADAS`) — o endereço sem nível responde 400.
  **Etapa 2 (28/11/2026)**: `js/mapa-camadas.js` = fonte única dos endereços de imagem (PRODES, MapBiomas, Wayback, Google,
  Sentinel-2, Planet; nunca remontar URL na página) e `js/mapa-comparar.js` (`cmpMontar`: cortina com duas fontes e datas).
  **MapBiomas** vem da API da plataforma (`prd.plataforma.mapbiomas.org/api/v1`, cabeçalho `tenant-id: mapbiomas`, mesma do plugin
  oficial do QGIS): subtema anual de cobertura escolhido por regra (anos em `asset.years`), legenda e cores da API, e por ano um
  endereço de tiles do **Earth Engine** (temporário, só na sessão). O bucket `mapbiomas-public` fechou (403 em tudo, inclusive a
  Coleção 8 que o DIMA usava e o COG do SIGUC). **Wayback** (lista e "foto nova nesta área") também é direto do navegador.
  **Sentinel-2 e Planet** passam por **`/api/sentinel` e `/api/planet`** (funções da Vercel, vindas do SIGUC) com a trava
  `api/_origem.js` (só páginas da plataforma; domínio novo ⇒ `DIMA_ORIGENS` ou variável `DIMA_ORIGENS_EXTRA`). Variáveis na
  Vercel do DIMA: `CDSE_CLIENT_ID`/`CDSE_CLIENT_SECRET` (conta própria do Copernicus — a cota de 10 mil pedidos/mês é por conta) e
  `PLANET_API_KEY` (só com assinatura; o NICFI gratuito acabou em 01/2025). Sem elas a tela mostra o motivo, nunca quebra.
  O plano Hobby da Vercel limita a 12 funções por deploy: hoje são 2 (`_origem.js` não conta).
  **Etapa 3 (28/11/2026)**: abas **Assentamentos** (`js/mapa-assentamentos.js`, `pa*`, 110 projetos do INCRA, as duas áreas
  sempre), **Meio Físico** (`js/mapa-meio-fisico.js`, `mf*`) e **ZEE** (`js/mapa-zee.js`, `zee*`; Fase II e III nunca juntas) —
  os dois últimos copiados do SIGUC sem mudar a regra e montados na abertura da aba (`toggleLayerBar`); **zonas de manejo**
  dentro da aba de UCs (`js/mapa-zonas.js`, `ZONA_META` = tabela do SIGUC). Dados em `data/` (assentamentos, `uc_zonas_acre`,
  `meio_fisico/`, `zee/`, `uc_detalhes.json`, `acre_estado.geojson`) vêm dos scripts do SIGUC: atualizar = copiar de lá de novo.
  **`data/uc_detalhes.json` é público**: a cópia do DIMA vai **sem telefone e sem e-mail pessoal** dos gestores (só e-mail
  institucional; repetir a limpeza ao copiar). O limite do Acre lê o arquivo do site e só usa a API do IBGE de reserva.
  `ccfPopupHTML` (janela de uma camada só) existe para meio físico e ZEE. "Minha localização" usa cache próprio de UCs
  (`_ucGeoGps`): gravar em `_ucGeojson` fazia a aba de UCs pular a montagem do painel.
  **Etapa 4 (28/11/2026)**: CAR por **UC, município ou assentamento** (`js/mapa-car-carga.js`, `car*`): WFS do SICAR lido direto do
  navegador (responde com CORS; recusa o navegador "sem tela" dos testes, que usam um SICAR falso); UC/assentamento = retângulo +
  `turf.booleanIntersects` (toca o limite), município = `cod_municipio_ibge` do cadastro; "Incluir o entorno" = retângulo inteiro;
  marcados de outra área buscados por `cod_imovel IN (…)`. Cache próprio de UCs (`_carUcGeo`, mesma armadilha do GPS). "Analisar e
  marcar os visíveis" (3 por vez, cancelável, janelas `car-ov`). **Relatório do CAR** (`js/mapa-car-relatorio.js`, `carRelatorioAbrir`):
  FolhaA4 com mapa desenhado por **`js/mapa-carta.js`** (`Carta.mapa`: satélite Esri montado num canvas a partir dos tiles, até o nível
  17, + SVG com grade UTM SIRGAS, escala gráfica e numérica, norte e localização no Acre; camadas recortadas na moldura) — a captura
  com html2canvas saiu. ZEE Fase III no imóvel por `js/mapa-zee-imovel.js` (`zim*`, cópia do SIGUC). Titular só se a pessoa marcar.
  `FolhaA4.ajustar` não mede o desenho dentro de `<svg>` (só a caixa dele).
  **Etapa 5 (28/11/2026) — dados LIDOS DO SIGUC** (decisão E-1; o DIMA não coleta): API `api-dados-ambientais` do SIGUC (migration 369
  de lá; chave por cliente guardada só como SHA-256) ← Edge Function **`siguc-dados`** do DIMA (JWT; só usuário com o módulo Mapa,
  `fn_usuario_modulo`; repassa só as rotas da lista; cache de 60 s) ← tela por `monApi(rota, {params, corpo})`. A chave do DIMA nasceu
  no banco do DIMA (`integracao_chaves.siguc_api`, migração `20261128_mapa_etapa5_siguc`, sem policy nem grant) e nunca apareceu em
  claro: o SIGUC recebeu só o SHA-256. Trocar = nova aleatória aqui + hash novo em `api_externa_clientes` do SIGUC. Aba
  **Monitoramento** (`js/mapa-monitoramento.js`, `mon*`): alertas DETER e focos (FIRMS/BDQueimadas), filtros, resumo, atualização a cada
  5 min, última coleta de cada fonte, análise do alerta (PRODES pelo `prodes-proxy`, focos por ano, enquadramento orientativo);
  `_monAlertasVisiveis`/`_monFocosVisiveis` = única definição do que está no mapa. **Linha do tempo** (`js/mapa-linha-tempo.js`, `tl*`;
  `tlDescreverAno` = cópia do SIGUC): anos 2001→hoje (imagem NASA de agosto ou MapBiomas, PRODES do ano, focos de `vw_focos_linha_tempo`
  do SIGUC = temporada de fogo 1º/jul–4/nov) e dias (7–30). **Relatório do CAR** ganhou o Código Florestal (`_crFlorestal`): até 2007 ×
  2008+, ASV ligada ao imóvel (as ASV do SIGUC só têm ponto: vale o código do CAR ou o ponto dentro), RL 80% / art. 67, focos por ano,
  embargos (sobreposição ou código do CAR). Porcentagens sobre a **área do polígono** (onde o PRODES é medido). Botão de texto com
  `.btn-close` nas janelas `car-ov` leva também `car-btn-txt` (o `.btn-close` do mapa é um quadrado de 30 px).
  **Etapa 6 (29/11/2026)**: barra de abas numa faixa (saiu na moldura WebGIS, etapa B). **Imprimir o mapa** (`js/mapa-imprimir.js`, botão "Imprimir mapa"): FolhaA4 deitada ou em pé com o
  enquadramento da tela desenhado por `Carta.mapa` — fundo = o mapa de fundo da tela (`googleLayer`), camadas de imagem ligadas montadas
  dos tiles (`_miFonteTiles` troca `_tileZoom` por um instante; cada camada num canvas próprio, a que não liberar CORS sai e é avisada),
  vetores e pontos com o estilo da tela (`_miColetar`, até 8.000) e a legenda da tela (`CART.itensLegenda`). `Carta` ganhou `imagens`
  (quadros de tiles), `tipo:'ponto'` e `quadroTiles`. **Preferências na conta** (`js/mapa-preferencias.js`, tabela `mapa_preferencias`,
  migração `20261129_mapa_etapa6_preferencias`, cada pessoa só a sua): as chaves de `MPF_CHAVES` (inclui `dima_mapa_base` e
  `dima_mapa_pino`) vão para a conta a cada 30 s/ao sair e voltam ANTES de o mapa montar (`mapaPrefCarregar` no início da página; falhou a
  leitura ⇒ não grava nessa visita). Chave nova de preferência ⇒ entrar em `MPF_CHAVES`. Tecla F = tela cheia (`js/mapa-imersivo.js`; a gaveta
  de vidro e o alfinete saíram na etapa B).
- **WebGIS — etapa A (28/11/2026)**: plano em `docs/mapa/plano-webgis.md` (etapas A–E). **Catálogo único de camadas**:
  `js/mapa-catalogo.js` (`MapaCatalogo`: `lista`, `ligar`, `opacidade`, `legenda`, `feicoes`, `enquadrar`, evento `mapa:catalogo`)
  e `js/mapa-catalogo-camadas.js` (`mapaCatalogoRegistrar`, chamado em `iniciarMapa`), que registra cada tema lendo o estado
  dele e chamando a função do próprio painel (marca a caixa junto). O estado continua no tema; o catálogo não guarda nada.
  A legenda da tela (e da impressão) = `MapaCatalogo.legenda()`, na ordem de registro. **Camada nova ⇒ registrar lá**, senão fica
  fora da legenda e do futuro painel de camadas ativas; camadas enviadas entram pela família `enviadas`. Escape de texto no mapa
  = `esc()` global (as 12 cópias saíram). Modelo/leitura da planilha de importação = ExcelJS vendorizado (`_impCarregarExcel`);
  o SheetJS saiu da página. `renderPagina()` é montada por partes `_mpHtml*` (uma por região da tela).
- **WebGIS — etapa B (28/11/2026): moldura nova** (`js/mapa-moldura.js` + `css/mapa-moldura.css`, prefixo `wg-`). O mapa ocupa a área toda
  abaixo da barra de cima (`.page-body` sem padding nem rolagem; o menu da plataforma entra recolhido por script logo depois do
  `layout.js`). Por cima: **trilho** `.wg-trilho` (`data-wg` = `catalogo | ativas | tema:mon | projeto | ferramentas`), **gaveta**
  `#wg-gaveta` com as vistas (`wgAbrir(vista)`, `wgAbrirTema(id)`), busca + ações no alto (`.wg-topo`) e **barra de status** (`#wg-status`:
  graus, UTM, escala que se digita, data da imagem copiada de `#cart-img-ctrl`). **Catálogo** = os painéis antigos dentro da gaveta:
  `#mapa-layerbar` com `.mlb-tab` em grupos (`.wg-cat-grupo`) e `.mlb-dropdown` por tema; abrir um tema esconde a lista
  (`.mlb-com-painel`, `wgTemaMudou` chamado por `toggleLayerBar`/`fecharLayerBar`) e o `.mlb-close` vira "Catálogo" (voltar). Tema novo =
  `.mlb-tab` + `.mlb-dropdown` como os outros. **Camadas ativas** = cartões do catálogo único (olho, opacidade, legenda, enquadrar, configurar
  por `WG_TEMA`, subir/descer/arrastar); ordem da pessoa em `dima_mapa_ordem` aplicada por `wgAplicarOrdem` (imagens: z do tile; desenhos: z
  do painel do Leaflet, os do painel comum por `bringToFront`; pontos sempre por cima). **Busca** (`_wgIndice` dos GeoJSON de `data/` +
  pontos; `wgLerCoordenada` graus/UTM 18S–19S; código do CAR por `carBuscarPorCodigos`): só dados da plataforma, nada a serviço externo.
  Controles do Leaflet, card das UCs, linha do tempo e comparar andam com `--wg-esq`/`--wg-status`. Celular (≤ 768 px): trilho embaixo,
  gaveta como folha de baixo, status e ações escondidos (ficam em Ferramentas). Saíram: barra de abas (`js/mapa-barra.js`), cabeçalho
  com botões, painel lateral fixo, botão de filtros do celular e o minimapa. Testes: `tests/mapa/conferir.js` (81).
- **WebGIS — etapa C (28/11/2026): dados** (`js/mapa-dados.js` `wd*`, `js/mapa-vista.js` `wv*`). **Detalhes** (`#wg-detalhes`, só no computador):
  `L.Popup.prototype.openOn` é interceptado — toda janela de camada (bindPopup, janela das camadas enviadas, ZEE) vira item do painel
  "Neste ponto" em vez de balão (`popup.options.wgBalao` força o balão); `preclick` abre uma sessão, e o clique junta as outras áreas no
  ponto (polígonos das camadas do catálogo) e o GetFeatureInfo das camadas WMS ligadas (PRODES, IBGE: JSON com CORS). O CAR segue no
  `#car-det-panel` (abrir o CAR fecha os detalhes). Janela nova de camada: continue com `bindPopup`/`openOn`; o painel pega sozinho.
  **Tabela de atributos** (`#wg-tabela`, Tabulator 6.3.1 do jsDelivr, carregado no 1º uso; NOTICE): linhas = folhas da camada
  (`wdFolhas(defId)`), área calculada em ha, procura sem acento, "só o que está na tela", seleção por retângulo, "dentro de" uma área
  (`wdTabelaAbrir(id, {area})`); seleção amarela no painel `wgDestaque`. **Exportar** (`wdExportar`: CSV com `;`+BOM+centro, GeoJSON,
  KML) só o que a pessoa vê, sem os campos `_*`. **Link da vista** `#v=lat,lng,z&b=fundo&l=id~op,…&car=modo~chave` (`wvLink`/`wvAplicar`,
  lido ao abrir e tirado do endereço) — só ids e coordenadas. **Vistas salvas** em `dima_mapa_vistas` (MPF_CHAVES). Testes: 89.
- **WebGIS — etapa D (28/11/2026): desenho e análise.** `js/mapa-desenho.js` (`wds*`): Leaflet-Geoman Free 2.17.0 (jsDelivr, 1º uso; NOTICE),
  ligado no mapa já criado por `L.PM.reInitLayer`; encaixe em 15 px; barra `#wds-barra` com Concluir/Cancelar (Esc). "Editar no mapa" (aba
  Vértices) devolve os vértices à janela (`wdsReaproveitarVertices` mantém ponto especial/foto de quem não mudou de lugar); salvar segue
  pela senha + `fn_mapa_geometria_salvar`. "Desenhar área/trilha" (Projeto, editor) abre a janela com `_geoEditando.novo`; salvar pede a
  senha e grava por `fn_mapa_geometria_criar` (migração `20261129_mapa_geometria_criar`: editor, confirmação de senha `criar` consumida,
  nome único por tipo com trava, vídeo e fotos na mesma transação, registro `criar` em `mapa_pontos_log`; testes
  `supabase/tests/mapa/10_geometria_criar.sql`, em transação desfeita). Sem a função no banco, a tela cai na inclusão direta. `js/mapa-analise.js` (`wan*`, vista `analise`): área desenhada, de arquivo
  (KML/KMZ/GeoJSON/shp .zip) ou de uma feição ("Analisar esta área" nos detalhes), faixa opcional (`turf.buffer`), cruzamento com UC, TI,
  assentamentos, municípios (arquivos de `data/`), ZEE II (`_zeeCarregar`) e III (`zim*`), PRODES (`_fetchProdesCAR`), SIGUC (`_crSiguc`,
  `/v1/alertas` 90 d, `/v1/focos` 7 d) e CAR (`carBuscarSICAR` por BBOX, até 3.000 km²). Nada é gravado (decisão do dono: entra, mas sem
  guardar projeto como no SIGUC). Relatório A4 `wanRelatorio` (FolhaA4 + Carta.mapa).
- **Relevo em 3D (etapa E, 29/11/2026)**: `js/mapa-3d.js` (`w3d*`, botão `#btn-3d` e Ferramentas). Janela `#w3d` sobre a área do mapa (o 2D
  fica intacto por baixo) com MapLibre GL JS 5.6.0 (versão de script comum, jsDelivr, 1º uso; NOTICE), terreno Terrain Tiles (terrarium,
  AWS Open Data, aberto, CORS liberado), imagem Esri e sombreamento; exagero 1×–6× (o Acre é plano); altitude no cursor =
  `queryTerrainElevation ÷ exagero`. Camadas desenhadas ligadas vão com a cor da 1ª linha da legenda (Acre e municípios só contorno).
  O CSS da MapLibre põe `.maplibregl-map` relativo: a regra `#w3d .maplibregl-map` absoluta mantém o tamanho. Zoom MapLibre = Leaflet − 1.
  Imagem Esri com `maxzoom: 17`: acima disso a Esri devolve quadros cinza ("Map data not yet available") na maior parte do Acre.
- **Senha do mapa no servidor** (migração `20261128_mapa_etapa1_a` + `_b_sql_editor`): `_confirmarComSenha(desc, cb, acao)` chama a
  Edge Function **`mapa-confirmar`** (bloqueio `fn_rem_senha_bloqueada_ate`), que emite confirmação de uso único (5 min,
  `mapa_confirmacoes`); a gravação é por RPC que a consome e grava `mapa_pontos_log` pelo banco (`fn_mapa_log`):
  `fn_mapa_ponto_salvar`, `fn_mapa_ponto_excluir`, `fn_mapa_geometria_salvar` (polígono/trilha numa transação, mantém
  `produto_id/entrega_id`, vídeo e fotos) e `fn_mapa_geometria_excluir`. **Nunca** voltar a `signInWithPassword` na tela.
  As três últimas estão no `_b_sql_editor.sql` (têm DELETE): enquanto não forem coladas, a tela cai no caminho antigo (`_semFuncao`).
- **CAR**: o nome do titular só por **`fn_car_dados_imovel(cod)`** (módulo Mapa; cada consulta em `mapa_dados_pessoais_acessos`);
  `car_dados_locais` só o super_admin lê direto. ROPA TRAT-010.
- **CAR analisado pelo projeto** (migrações `20261202_car_analises` + `_b_carga_matriz`, testes `supabase/tests/mapa/20_car_analises.sql`):
  `car_analises` = imóvel (código completo do CAR) × **entrega** de produto × `tipo` (`analise` | `priorizacao` | `levantamento` |
  `acompanhamento` | `restauracao`); `resultado` (`rat` | `notificacao` | `cancelamento` | `analisado`) só na análise. Sem nome/CPF,
  sem policy nem grant: grava `fn_car_analises_registrar(entrega, itens)` (coordenação com Produtos ou quem avalia o contrato; idempotente),
  sai por `fn_car_analises_desativar` (motivo; nada se altera — `trg_car_analises_imutavel`); lê `fn_car_analises_mapa(cod?)` (módulo Mapa).
  **Matriz**: o indicador "Número de imóveis com CAR analisados" conta **imóveis únicos** de `vw_car_analises_contagem` (cada um soma
  uma vez, na entrega aprovada primeiro; `contado_em` diz qual); `fn_car_analises_resumo_entrega(entrega)` dá `novos`/`ja_contados` —
  o valor da contribuição da entrega é `novos`. Acerto de 28/11/2026 (pedido do super_admin, registrado em `entrega_conferencias`):
  os 587 (4500554235 P4) e 138 (4500554243 P4) eram estudos de sobreposição CAR × CAR e viraram "não contribui"; 7 entregas de análise
  somam 601 (meta 500). Carga inicial: 853 registros lidos dos 61 relatórios da 1.5.5 (códigos de 4500571663/705 e 659 P2 estão só nas
  planilhas dos consultores — faltam). Tela: `js/mapa-car-projeto.js` (prefixo `cpj`, CSS `cpj-` em `css/mapa.css`): bloco no painel
  CAR do catálogo, camada `car:projeto` (desenho do SICAR por `carBuscarPorCodigos`, cor = situação mais recente) e aba **Projeto** no
  painel de qualquer imóvel do CAR (produtos, "soma na Matriz"/"já contado", link `acervo.html?obra=<produto>`).
- **Indicador do CAR calculado pela lista** (migração `20261218_car_matriz_calculada` + `_b_conf_detalhe`, pedido do dono 07/12/2026, opção C;
  testes `supabase/tests/mapa/30_car_matriz_calculada.sql` (14 passos, produção em transação desfeita) e `node tests/produtos-car/conferir.js`):
  `matriz_itens.calculo = 'car_imoveis_unicos'` marca o indicador. **Ninguém digita nem confirma o valor**: `fn_car_matriz_sincronizar()` (sem
  EXECUTE para cliente; chave `dima.car_matriz='sync'`) grava a contribuição de cada entrega a partir da lista — aprovada = imóveis contados ali
  (`confirmado`), em avaliação/conferência = imóveis ainda não contados em lugar nenhum (`pendente`, previsão), sem lista/devolvida = `cancelado`.
  Roda sozinha por gatilho a cada mudança em `car_analises`, `car_equivalencias` e na situação da entrega. `trg_pmc_calculado` recusa qualquer
  outra escrita (`MATRIZ_CALCULADO`); `fn_conf_concluir` ignora o item calculado e recusa "não contribui" quando a lista soma. Entrega **sem lista
  não soma** (caso que motivou: 5 CARs digitados na conferência do 4500571659 P3 em 07/12 — viraram `cancelado`; a Matriz voltou a 601 até a lista entrar).
  **Mesmo terreno, códigos diferentes**: `car_equivalencias` (par `cod_a < cod_b`, `mesmo_imovel | distintos`, % de sobreposição, motivo; decisão
  imutável, rever = nova linha) por `fn_car_equivalencia_decidir` (coordenação com Produtos ou conferente da Matriz); `vw_car_canonico` junta os
  códigos ligados e `vw_car_analises_contagem` conta pelo código canônico (coluna `canonico`). `car_imoveis_contorno` guarda só o retângulo e a área
  de cada código (vindos do SICAR pela tela, `fn_car_contornos_gravar`) para achar vizinhos sem buscar tudo de novo. Quem registra/retira
  (`fn_car_pode`): em avaliação, quem avalia o contrato ou a coordenação; depois (em conferência/aprovada), só a coordenação, com motivo ≥ 10
  (`fn_car_analises_registrar(entrega, itens, motivo)`; a de 2 argumentos segue como atalho); nunca o fornecedor. Leitura da tela =
  `fn_car_entrega_imoveis(entrega)` (estado de cada imóvel: soma aqui | soma ao aprovar | já contado em <contrato/produto> | outro trabalho; o
  fornecedor não vê de quem) e `fn_car_imoveis_vizinhos(entrega)`. Tela: **`js/produtos-car.js`** (`CarEnt`, CSS `pr-car-` em `css/produtos.css`):
  quadro "Imóveis do CAR analisados" na avaliação e no histórico do produto e dentro da conferência da Matriz (linha do indicador só leitura);
  registrar colando texto ou lendo PDF/Word/planilha/texto no navegador (`CarEnt.extrair`: normaliza hífen tipográfico do Word, minúsculas,
  hífen de quebra/espaço invisível, código partido em linhas — até logo depois de "AC-1200179-" — e formato com pontos; o PDF é lido também
  por coluna, `textoDosItens`, para juntar a célula de tabela gravada intercalada; testes `node tests/produtos-car/extrair.js`). **Lista vazia
  ⇒ o painel lê sozinho os arquivos da entrega** (`varrer`, uma vez por visita) e mostra "N códigos encontrados" + "Conferir e registrar"
  (janela já preenchida; nada grava sem confirmar; depois da avaliação o motivo já vem escrito quando os códigos são dos arquivos da entrega, editável, com contador das 10 letras) ou por que não achou (arquivo digitalizado, código incompleto, arquivo que não abriu); "Conferir sobreposição no SICAR" (WFS aberto, turf por `dimaLib('turf')`; par ≥ 30% do menor = decidir, ≥ 80% = "provável mesmo
  imóvel"). `MatrizEnt` não oferece o indicador calculado no registro da entrega. Outro indicador calculado no futuro = valor novo no check de
  `matriz_itens.calculo` + sincronizador próprio.
- **Painel do imóvel do CAR** (`#car-det-panel`, 28/11/2026): estilo da mesa — classe `car-ov` (tokens do tema), CSS `cd-` em
  `css/mapa.css` (cabeçalho claro com `#car-det-titulo`, abas só texto, números `cd-num` com filete, listas `cd-ln`, selo `cd-selo`,
  notas `cd-nota`, sem emoji e sem caixa colorida). Abas: Dados, Diagnóstico, PRODES, Projeto, Estilo, Marcados (a faixa rola até a
  ativa). **O titular não é buscado ao abrir**: só pelo botão "Ver titular e documento" (`carVerDadosCadastrais`), porque
  `fn_car_dados_imovel` registra cada consulta. Aba nova = botão em `.car-det-tabs` + ramo em `_renderCarDetBody`, nas mesmas classes.
- **Dado pessoal em camada enviada**: gatilho `trg_apa_demarcacoes_extrair_pessoais` tira CPF/CNPJ/ocupante/proprietário/titular/
  telefone/e-mail (pelo nome do campo, `fn_mapa_campo_pessoal`) para `apa_demarcacoes_dados_pessoais` (sem policy) e deixa
  `_dima_pid` na feição; leitura por `fn_mapa_camada_dados_pessoais` (super_admin/coordenação com o módulo, CPF mascarado,
  acesso registrado). ROPA TRAT-011. Teste: `NODE_PATH=<siguc-ac>/node_modules node tests/mapa/conferir.js` (banco falso).
- Editor do mapa = `super_admin` ou `coordenacao` (`_ehEditor`; antes procurava `'coordenador'`, que não existe, e a
  coordenação não via "Adicionar ponto"/"Importar"). No banco (migração `20261010_seg_senha_e_mapa`), gravar/alterar/apagar
  em `produto_pontos_mapa` exige `fn_mapa_pode_editar(entrega_id)`: super_admin/coordenação ativos, ou — para ponto ligado a
  uma entrega — quem pode avaliar o contrato dela (`fn_pode_avaliar_contrato`, caminho da tela de Produtos). Policies `TO authenticated`.

### Usuários, Dados do sistema, Armazenamento e ROPA — visual e regras da administração
- `pages/usuarios.html` + `js/usuarios.js`, `pages/configuracoes.html`, `pages/banco-dados.html` e `pages/ropa.html` + `js/ropa.js` usam
  o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor Claro/Escuro no topo) e um CSS comum,
  `css/administracao.css` (prefixo `ad-`; perfis, avatar, força da senha e medidores = tokens `--ad-*`). Utilitários comuns em
  `js/administracao.js`: `adIc()` (SVG, sem emoji), `adSeletorTema()`, `adAbrir`/`adFechar` (pilha: Esc fecha a de cima, Tab
  preso, foco volta; `AD_FECHAR[id]` para fechar com confirmação) e **`adConfirmar({titulo,texto,ok,perigo})`** (Promise) no lugar
  do `confirm()`. Janelas: classe **`ad-ov`** (no seletor de escopo de `diagnostico-mesa.css`). Sem `<style>` próprio.
- **Usuários** (super_admin): números do topo (ativos, mistura por perfil, "devem trocar a senha", "pedidos de nova senha", "acessos em
  revisão", "suspensos por inatividade" e "pedidos de acesso" — ver "Acessos por módulo liberado"), coluna **Acessos** (nº de módulos, em revisão, extras),
  lista abre em **Ativos**; no celular vira cartões. Janela em abas Dados · Acessos · Senha · Histórico (abre em Senha se há pedido).
  - **Acessos gravam só o que mudou** (`permIni` × `estadoPerms()`): concessão nova = upsert; mudou a data = update de
    `valido_ate`; desmarcou = revoga. Nunca regravar todos (perdia `concedido_em` e marcava revogação de módulo nunca dado).
  - Tudo é validado **antes** de gravar (nome, senha ≥ 8). Ninguém muda o próprio perfil nem desativa o próprio acesso (tela).
  - Senha temporária: campo oculto com mostrar/copiar/gerar (`crypto.getRandomValues`); **nunca exibir a senha em toast**.
  - Fechar com alteração pede confirmação (`houveMudanca`). Quem não é super_admin vê **Meu perfil** (dados, idioma, senha, pedido).
- **`fn_resetar_senha_usuario` / `fn_criar_usuario`** (migração `20261010_seg_senha_e_mapa`): só super_admin **ativo**
  (`if not exists (… perfil = 'super_admin' and ativo)`) — a checagem antiga `v_perfil <> 'super_admin'` deixava passar
  quem não estava logado (NULL). EXECUTE só para `authenticated` (revogado de `public`/`anon`). Em função SECURITY DEFINER,
  **nunca** checar perfil com `<>`/`!=` sobre variável que pode ser NULL: use `not exists (...)` ou `is distinct from`.
- **Acessos valendo no banco** (migração `20261010_seg_usuarios_acessos`):
  - `fn_perfil_atual()` e `tem_permissao()` só respondem para usuário **ativo** — conta desativada perde o acesso de todas as
    policies que usam o perfil. Desativar também **bane o login** no Auth (`trg_usuario_ban` → `auth.users.banned_until`);
    reativar desbane. Policy nova por perfil: usar `fn_perfil_atual()` (ou checar `ativo`), nunca `usuarios.perfil` sem `ativo`.
  - Acesso extra que **abre dados no banco**: `contratos` (leitura, `contratos_select`), `viagens` (`viagem_prot_select_extra`),
    `financeiro` (leitura de `execucao_financeira`, `ef_select_extra`), `diagnostico`/`diagnostico_treino` (`fn_diag_*`). Os demais
    extras só mostram a guia no menu; os dados seguem o perfil (a tela diz isso em cada módulo, `MODULOS_LISTA[].dados`).
  - "Deve trocar a senha": ao definir senha temporária (criação ou reset por outra pessoa) o hash fica em
    `usuario_senha_temporaria` (sem policy/grant); a própria pessoa só desmarca a flag se a senha mudou (`SENHA_NAO_TROCADA`).
  - `usuarios.email` só muda por super_admin (`fn_protege_campos_usuario`, que agora roda em INSERT e UPDATE). **Corrigir e-mail** =
    campo E-mail na aba Dados de Usuários → `fn_usuario_alterar_email(usuario, email)` (migração `20261229_usuario_alterar_email`,
    super_admin ativo; muda numa transação `auth.users.email`, `auth.identities` do provedor e-mail e `usuarios.email`; recusa e-mail de outra
    conta, `EMAIL_EM_USO`; testes `supabase/tests/usuarios/rodar.sh`). Nunca mudar só `usuarios.email`: o login continuaria no antigo.
  - `usuario_permissoes` tem `fn_trg_audit` (trilha no `audit_log`).
- **Dados do sistema** (`configuracoes.html`, super_admin): editor (Identidade · Fotos e vídeos · Logos) + **prévia da tela de
  entrada**, que é cópia do `index.html` e fica igual nos dois temas (cores fixas do `#preview-frame` em `css/administracao.css`).
  Remover foto/logo pede confirmação; "Alterações não salvas" + aviso ao sair (`marcarSujo`/`beforeunload`). Cor só
  `#RRGGBB` (`corValida`); legenda, nome de arquivo e URLs passam por `esc()`. Arquivos removidos seguem no bucket público
  `plataforma-assets` (limpeza exigiria apagar — fica para depois).
- **Armazenamento** (`banco-dados.html`, super_admin ativo): só leitura de `get_monitoramento_banco()`; medidores com faixa (âmbar ≥ 80%,
  vermelho ≥ 95%), pastas por tamanho (todas de `storage.buckets`, vazias com 0, limite por arquivo e se é pública), 15 maiores
  tabelas com "Mostrar todas". Plano em `planoAtual` = **`'pro'`** (8 GB de banco, 100 GB de arquivos = cota incluída; excedente é
  cobrado, não bloqueia). Na função, agrupar numa subconsulta: `jsonb_agg(... count(*) ...)` com `GROUP BY` dá "aggregate function
  calls cannot be nested" (a lista vinha vazia porque o EXCEPTION engolia o erro).
- **ROPA**: a ficha de cada tratamento (`.ad-trat`) é **papel: branca nos dois temas e na impressão**; na impressão do tema escuro
  o resto volta aos valores claros. Regras de leitura/conferência seguem as de "ROPA vivo" (Diagnóstico).

### Acessos por módulo liberado e entrada suspensa por inatividade (⚠️ ler antes de mexer em acesso, menu ou RLS por perfil)
Plano em `docs/usuarios/plano-acessos.md` (migrações `20261126_acessos_a/_b/_c` + `_sino_sql_editor`; testes `node tests/acessos/telas.js`).
- **Perfil = teto, liberação = chave.** Todo módulo precisa de linha ativa em `usuario_permissoes`; conta nova nasce **sem módulos**
  ("Aplicar o padrão do perfil" marca o teto). Núcleo sempre aberto: Visão Geral, Tarefas, Manual, Meu perfil. super_admin tem tudo,
  nunca é suspenso, e o banco exige **2 super_admins ativos** (`MINIMO_SUPER_ADMIN`). Catálogo `acesso_modulos` = `MODULOS_LISTA`.
- **Tela**: `acessoLiberado(navId)` (`js/config.js`, com `ACESSO_NUCLEO`/`ACESSO_NAV`/`ACESSO_VINCULO`) decide o menu e a trava de
  página (`gerarLayout` → `pages/sem-acesso.html?m=`, onde a pessoa pede o módulo). Página nova = id do nav = módulo; se for outro,
  entra em `ACESSO_NAV`. **Nunca** voltar a decidir menu/página só por `item.perfis`.
- **Banco**: trecho de PERFIL das policies de contratos, execucao_financeira, fornecedores(+bancários), viagens, beneficiários(+bancários)
  e `fn_pat_pode_*`/`fn_diag_pode_gerir` exige `fn_modulo_liberado()`/`tem_permissao()`; trecho de VÍNCULO não muda. Dentro do teto a
  liberação dá o que o perfil dava (técnico com Viagens vê só os próprios); fora dele, o extra segue como era. Policy nova por perfil
  num módulo liberável: `perfil in (...) and fn_modulo_liberado('<modulo>')`.
- **Revisão (26/11)**: responsáveis = permanente; entrevistadores do Diagnóstico = confirmados; resto `em_revisao` (cai em 15 dias).
- **Inatividade**: 15 dias sem mesa/app/login ⇒ `bloqueado_inatividade_em` + ban no Auth (`fn_acesso_rotina`, cron `acesso-rotina`;
  aviso no 12º dia). App de campo registra acesso por `fn_registrar_acesso('app')` na sincronização. Liberar = `fn_acesso_liberar_inatividade`
  (3 dias para entrar); pedido sem login = `fn_publico_pedir_liberacao` (resposta sempre igual). Colunas só pelas funções (`dima.acesso='rpc'`).
- Avisos: sino `acesso_*` (só com o `_sql_editor`), e-mail pela fila `acesso_notificacoes` → Edge Function `acesso-emails`. Auditor:
  `fn_auditoria_acessos()` ("Acessos: …", domínio virtual na tela). ROPA TRAT-007.
- **Responsável de atividade e titular de cargo** ganham na hora, sem prazo, os módulos do perfil (gatilhos em
  `atividade_responsaveis`/`rem_cargo_titulares`) e **nunca são suspensos por inatividade** (o Auditor aponta).
- **Fase 2** (`20261127_acessos_d`): ação/gravação por perfil exige o módulo no trecho do perfil (RPC chamada pela Edge
  Function usa `fn_usuario_modulo(uid, m)`); Viagens filhas seguem `fn_viagem_pode`. Vínculo também abre Contratos,
  Viagens, Patrimônio e Pulso (`ACESSO_VINCULO`). Função nova que confere perfil num módulo liberável: mesmo padrão.
- **Voltar a entrar e nova senha** (`20261127_acessos_e`): ver "Tela de entrada › Esqueceu a senha?". Conta desativada só volta pela
  aprovação do super_admin e com os módulos em revisão; nova senha só pelo link de 24 h para a própria pessoa, sem repetir senha usada.

### Relatórios A4 — PADRÃO ÚNICO (⚠️ todo relatório novo, em qualquer tela, segue isto)
- **Um molde só**: `js/folha-a4.js` (`FolhaA4`) + `css/folha-a4.css`. Usam: os 39 da aba Relatórios (`wrapDoc`), os dois A4 da
  Visão Geral (`abrirRelatorioA4Saldo`, `imprimirPainelSaldo`), os do Remanejamento (`relAbrirPedidoA4`, `relAbrirExtratoA4`) e os
  do Mapa (relatório CAR `carRelatorioAbrir` em `js/mapa-car-relatorio.js`, Relatório Analítico Ambiental `exportarRelPDF`). **Nunca** montar cabeçalho,
  rodapé, logos ou `@page` à mão, nem `<style>` de folha própria.
- **Cabeçalho** (em toda página): logos do **topo** (Acre, SEMA) à esquerda, logo do **projeto** (Resiliência, versão de fundo claro)
  à direita, título + selo do tema + "Gerado em". **Rodapé** (em toda página): logos dos **parceiros** centralizadas + "Impresso por" +
  "Página X de Y". 1ª página traz a identificação do projeto (`projeto_codigo`/`projeto_nome`/`projeto_localizacao` de
  `configuracoes_sistema`, lidos por `FolhaA4.pronto` — nunca escrever número do projeto fixo). Logos sempre de Dados do sistema.
- **Paginação é nossa** (`FolhaA4.paginar(folha, destino)`): monta páginas `.fa4-pag` de altura fixa (296/209 mm), porque o Safari do
  iPhone/iPad **não repete thead/tfoot nem desenha `@page` margin boxes** (cabeçalho só na 1ª, rodapé só na última, sem número).
  Parte tabela por linha repetindo o `thead`, leva título de seção (`.rep-secao-titulo`, h1–h6) para a página seguinte, respeita
  `break-before: page` (ex.: ficha do CAR) e reduz (`zoom`) bloco que não cabe numa página inteira. Não voltar a depender de
  `thead`/`tfoot` da folha nem de `@bottom-center`. Paisagem no iPhone: a pessoa escolhe também nas opções de impressão (a barra avisa).
- **Saída = motor de impressão do navegador** ("Imprimir ou salvar em PDF"): texto pesquisável, linha, número e cartão sem corte. **Proibido** html2pdf/html2canvas (PDF vira imagem e corta linha na quebra) e **proibido** mandar o
  relatório para servidor de PDF (Browserless/`gerar-pdf-relatorio`): o conteúdo tem nome, CPF/CNPJ e dado de propriedade.
- **Relatório em outra aba**: `const w = FolhaA4.janela()` **antes de qualquer await** (senão o pop-up é bloqueado) e, com os dados,
  `FolhaA4.escrever(w, { titulo, selo, tema, periodo, corpo, paisagem, css, nomeArquivo })`. A aba mostra as páginas já paginadas,
  tem barra Retrato/Paisagem (repagina) e imprime sozinha quando imagens e fontes carregam. `janela()` fecha o documento provisório — sem isso a folha fica "carregando".
- **Relatório na própria página** (como a aba Relatórios): `await FolhaA4.pronto`, `FolhaA4.html({...})` e, ao imprimir,
  `FolhaA4.paginar(folha, #print-area)` (visível fora da tela enquanto mede) + `FolhaA4.paginaCss()`.
- **Corpo**: usar as classes da folha (`rep-tbl`, `rep-stats`/`rep-stat`, `rep-secao`/`rep-secao-titulo`, `rep-barra`, `rep-badge`
  `rb-*`, `mono`). Estilo próprio vai em `css` e é **escopado em `.doc-body`** pela `FolhaA4.escopo` (só regras simples, sem
  `@media`/`@page`; nada de `body`/`*`/`h1` de página). Texto do banco sempre escapado.
- **Colunas** (11/10/2026): número, data, código e selo **não quebram** e ocupam só o próprio conteúdo — automático para `td.mono`
  e célula que só tem um `.rep-badge`; `.c-min` marca outras. O texto corrido fica com a largura que sobra. No modo `.doc-fit-max`
  o número só quebra no espaço ("R$ | 10.059,74"), nunca no meio. **Texto longo** (objetivo de viagem, objeto de TDR) vai numa
  linha própria abaixo do registro: `<tbody class="rep-grupo"><tr class="rep-mae">…</tr>${linhaDet(N,'Objeto',txt)}</tbody>`
  (helper `linhaDet` em `relatorios.html`; o grupo não se separa entre páginas). Usado em Vi1, Vi2, Vi4, T1, T2, T3. Nunca cortar
  o texto com "…" — o relatório é prestação de contas.
- **Largura**: a folha tem o tamanho do A4 (210/297 mm) e `table-layout: fixed`; `FolhaA4.ajustar` liga `.doc-fit`/`.doc-fit-max` se
  algo passar e a tela avisa. Tabela com 9+ colunas abre em paisagem. Texto quebra entre palavras (`overflow-wrap: break-word`).
- Conferir relatório novo: gerar em retrato e paisagem e imprimir em PDF — nada pode passar da folha nem cortar linha, e toda
  página traz cabeçalho, rodapé e "Página X de Y". **Automático**: `node tests/relatorios/rodar.js --semente sementes/<grupo>.js
  --ids F1,F2` (banco falso em memória, `tests/relatorios/banco-falso.js`; sementes por grupo com dados que forçam a folha) mede, em
  retrato e paisagem, o que passa da largura útil, letra reduzida, células espremidas, cada página (cabeçalho, rodapé, numeração,
  corte, página vazia, orientação) e o PDF real (tamanho e orientação). Relatório novo ⇒ acrescentar dados na semente do grupo e rodar.
  Rodada de 28/11/2026: os 55 sem nada fora da folha nas duas orientações. O banco falso ignora `.or/.not` (não confere filtro).
- **Visual da folha (opção A, 28/11/2026, `css/folha-a4.css`)**: números do topo (`.rep-stat`) sem cartão — sem fundo, borda nem
  canto, só um filete escuro em cima; valor em DM Sans com algarismos tabulares (nunca fonte mono no número do topo) e que só quebra
  no espaço. Cabeçalho de tabela sem fundo e sem caixa alta, uma linha escura embaixo; zebrado cinza neutro `#F5F6F7`; sem `:hover`
  na folha. O verde fica na identidade (cabeçalho, rodapé, títulos de seção). Não voltar ao verde-menta.
- **Nunca `overflow-wrap: anywhere` em td/th** (nem no doc-fit-max): zera a largura mínima da coluna de texto, que encolhe até uma
  letra (C1 em retrato chegou a 63 páginas; títulos "FORNECEDO R"). Só link e `.rep-quebra` (URL, valor sem espaço) quebram em
  qualquer ponto. Se nem a letra mínima cabe, `FolhaA4.ajustar` reduz a tabela inteira por `zoom` até a largura útil
  (`data-fa4-zoom`) e a tela avisa — nada sai cortado na margem.
- **Nunca texto livre em `td.mono` nem numa célula com um selo sozinho** (as duas não quebram): número em `<span class="mono">`, o
  resto como texto ou em `linhaDet`. Lista ou nome longo dentro de `.rep-badge` estourou o A4 em 977 px. E-mail/observação pequena
  = `class="rep-sm"` (acompanha a redução da folha), nunca `style="font-size:…"`.
- **Rótulos únicos** em `pages/relatorios.html`: situação de contrato `seloCont(s)` (`SIT_CONT/COR_CONT`, os 6 valores do enum),
  de produto `seloProd(s)`, tipo de contrato `tipoCont(t)`, `rotuloCodigo(v)` para código sem rótulo. Nunca o código cru no selo.

### Logos institucionais — fonte única, versão por fundo (⚠️ ler antes de pôr logo em tela, relatório ou e-mail)
- **Fonte única** = `configuracoes_sistema` (Dados do sistema › Logos): `logos_topo` (Zona A), `logo_projeto` (Zona B),
  `logos_parceiros` (Zona C). Cada logo: `{url, url_escuro, alt, tamanho, ordem}` — **`url` = versão para fundo claro**
  (papel, faixa branca do e-mail, tema claro), **`url_escuro` = versão para fundo escuro** (menu verde, tela de entrada,
  cabeçalho do e-mail), opcional. Caminho `/assets/...` vale (cópia do repositório); upload novo vai para `plataforma-assets/logos/`.
- **Nunca** pôr `<img src="../assets/logo-*.png">` nem caminho de logo fixo: telas usam **`js/logos.js`** (`DimaLogos`:
  `carregar(db)`, `agora()` síncrono do último lido, `img(l, 'claro'|'escuro', {altura, classe})`, `lista`, `pintar` para
  `[data-dima-logos]`, `url()`); Edge Functions usam **`supabase/functions/_shared/logos-email.ts`** (`logosEmail(admin)` →
  `{cabecalho, faixa}`). Regra mudou num ⇒ muda no outro.
- **Sem a versão do fundo** a logo vai sobre uma **placa** (clara no fundo escuro, verde no claro). **Nunca pintar logo por
  filtro CSS** (`brightness(0) invert(1)`): apaga as cores das logos coloridas (ONU, Fundo, Consórcio).
- Onde cada grupo vai: topo das telas/app/Pulso/instalação = topo (escuro); tela de entrada = os três (escuro); portal público =
  topo no cabeçalho (escuro), topo + parceiros no rodapé (claro); QR projetado do Pulso e da Presença = topo + projeto em cima (escuro), parceiros numa faixa clara embaixo; todo relatório A4 (FolhaA4, ver "Relatórios A4 — PADRÃO ÚNICO") = topo à esquerda + projeto à
  direita no cabeçalho, parceiros centralizados no rodapé (claro), marca-d'água = projeto; e-mails = projeto no cabeçalho + parceiros na faixa.
- `js/logos.js` não depende do `config.js` (entrada e portal têm cliente próprio) e entra **antes do `layout.js`** em toda
  página. O app do Diagnóstico usa `DimaLogos.usarReserva()` com as cópias de `pwa/logos/` (1º uso sem rede) e o service
  worker guarda as imagens de `plataforma-assets/logos/` no cache `dima-diag-logos` (fora da troca de `VERSAO`).
- Editor: cada logo mostra as duas versões sobre os fundos reais (`#FFFFFF` e `#1F4E2C`) e mede o contraste
  (`DimaLogos.contraste`, ≥ 2:1 em metade dos pixels) — só avisa. Logo nova nasce pela versão de fundo claro.

### Tela de entrada (index.html) — visual, celular e "Esqueceu a senha?"
- `index.html` + `css/entrada.css` (prefixo `en-`, tokens no topo nos dois temas) + `js/entrada.js`. Sem `<style>` próprio; ícones
  em sprite SVG (`ic-*` — id de ícone nunca igual a id de elemento), sem emoji (idioma = "PT · EN · ES", sem bandeira).
- **Tema** = o mesmo `diag_tema` das outras telas (seletor Claro/Escuro no topo); sem escolha, segue o aparelho. Aplicado por
  script no `<head>`. A **vitrine** (foto + véu + logos + projeto) é arte: escura nos dois temas; só o lado do formulário muda.
- **Celular**: formulário primeiro (faixa curta da foto em cima, botão Entrar visível sem rolar a partir de 360×640); campo com
  16 px (o iPhone não amplia), toque ≥ 32–44 px, `dvh` e `env(safe-area-inset-*)`; teclado aberto (`body.en-teclado`) encolhe a
  foto; deitado = duas colunas. No celular a faixa da foto ocupa 40% da tela (34% até 700 px de altura; some com o teclado) e mostra só as logos (Acre/SEMA à esquerda e o Resiliência à direita, na mesma linha); o nome do
  projeto aparece só se não houver logo do projeto (`:has`).
- **Logos**: topo (Acre, SEMA) 36–51 px e Resiliência 104–168 px no computador (92 px no celular). **Parceiros** ficam no rodapé,
  abaixo de "Projeto …", em uma ou duas linhas (base 24 px; tamanho de cada um em `ESCALA_PARC`, js/entrada.js: ONU e UNESCO 1,5x, Fundo 2,25x, "grande"/Consórcio 2,5x), no fundo do tema: claro = versão de fundo claro direto; escuro = versão escura se **todos**
  tiverem `url_escuro`, senão uma faixa clara única (`.en-parc-faixa`) — nunca uma placa branca por logo.
- **Fotos** só de Dados do sistema (`fotos`, `legenda`), guardadas no aparelho (`dima_entrada_v1`) — nada de foto fixa no HTML.
  Carregadas aos poucos (atual + próxima); 4G/3G no celular ou economia de dados = só a 1ª, sem troca; `prefers-reduced-motion`
  = parada; botão pausar/continuar. Setas trocam a foto só fora de campo. `cor_primaria` = fundo da vitrine sem foto; o botão
  Entrar é dourado (`--en-pri`, texto escuro) nos dois temas; o cartão traz o nome "Plataforma Inteligente de Gestão de Projetos", sem ícone. Cartão compacto: painel público é link de texto (`.en-pub`, sem "ou"); no celular o subtítulo some.
- Formulário de verdade (`<form>`, rótulos ligados, `autocomplete`), mostrar senha, aviso de Caps Lock, erro com `role="alert"`,
  todos os textos em PT/EN/ES (`TX`). Lógica de entrar igual: conta desativada sai, `deve_trocar_senha` → trocar-senha, `dima_redirect`.
- **Esqueceu a senha?** e **Pedir para voltar a entrar** → Edge Function **`conta-acesso`** (migração `20261127_acessos_e_retorno_senha`;
  pedido 21/11/2026). Resposta **sempre igual** e na hora (e-mail em segundo plano): não revela se o e-mail existe nem a situação da conta.
  - Conta ativa ⇒ e-mail com **link de uso único, 24 h** (`acesso_links`, só o SHA-256; pedido novo anula o anterior; 3/h por pessoa;
    limite por origem e disjuntor geral, ver "Limite de tentativas de senha e captcha") para **a própria pessoa criar a senha** em `pages/nova-senha.html` (`js/nova-senha.js`; `no-referrer`, o código sai da
    barra; abrir não usa o link, só o botão). **A senha nunca vai por e-mail.** Regras: 8+, número, maiúscula, minúscula e **não repetir
    senha já usada** (`usuario_senhas_historico`, preenchida por gatilho em `auth.users`; `fn_senha_ja_usada` compara as 12 últimas + a
    atual; os hashes são normalizados para `$2a$` antes do `crypt` — o pgcrypto só calcula bcrypt com `$2a$`, com `$2b$` devolve outra
    coisa e nunca bate; a 1ª versão fazia o contrário e foi corrigida em `20261127_acessos_e_b_senha_comparacao`; teste de regressão em
    `supabase/tests/seguranca/30_senha_ja_usada.sql`). Gravou ⇒ outras sessões encerradas, `deve_trocar_senha` = false, pedidos de senha
    fechados e e-mail "senha alterada".
  - Conta suspensa ⇒ o pedido vira "voltar a entrar"; conta desativada ⇒ nada sai (`acesso_links.finalidade='negado'`, Auditor).
  - "Pedir para voltar a entrar" (motivo ≥ 10) ⇒ e-mail para **confirmar o pedido**; só depois (`fn_retorno_confirmar`) vira
    `usuario_pedidos_acesso` tipo `liberacao` e avisa o super_admin. **Só o super_admin aprova** (`fn_acesso_decidir`): suspensa = libera;
    desativada = **reativa** (os módulos voltam **em revisão** 15 dias, `trg_usuario_reativado`, também pelo botão Reativar de Usuários).
    O e-mail "liberado/reativado" leva um link para criar senha nova (`fn_senha_link_emitir`, gerado no envio pela `acesso-emails`).
  - Trocar a própria senha (Meu perfil e `trocar-senha.html`) também passa pela `conta-acesso` (`trocar_senha`: senha atual conferida no
    servidor, exceto no 1º acesso com senha temporária; mesmo bloqueio por tentativas `fn_rem_senha_bloqueada_ate`). Nunca voltar a usar
    `db.auth.updateUser({password})` na tela. A senha temporária do super_admin (aba Senha em Usuários) continua para quem não tem e-mail.
  - `fn_publico_pedir_nova_senha`/`fn_publico_pedir_liberacao` (fluxo antigo) ficaram no banco para página velha em cache; a tela não usa.
- A prévia em Dados do sistema (`#preview-frame`) é cópia simplificada: mudou a entrada ⇒ ajustar a prévia.

### Manual do sistema (Ajuda) e Trocar senha
- `pages/ajuda.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor Claro/Escuro)
  e `css/ajuda.css` (prefixo `aj-`); ícones por `adIc()` (`js/administracao.js`). Guias numa coluna agrupada como o menu
  (Projeto, Planejamento, Execução, Apoio, Referência), seções que abrem/fecham, "Ir para" o módulo, busca em todo o manual.
  Abre na guia de `?guia=<navId>` (o "Ver manual completo" do painel "?" já manda a guia da página) ou na última vista.
- **Conteúdo único em `AJUDA` (`js/ajuda.js`)**, o mesmo do painel "?" de cada página (chave = id do nav). As guias de 10/10/2026
  (tarefas, matriz, remanejamentos, acervo, diagnostico, relatorios, mapa, repositorio, pulso) estão só em português — em EN/ES
  cai no `.pt`. Itens são **texto puro**: a tela escapa tudo e o destaque da busca usa `ajudaMarcar(texto, termo)` (sem acento,
  só marca texto). Regra mudou no banco ⇒ atualizar o texto da guia junto (como o "Como funciona" do Remanejamento).
- `pages/trocar-senha.html` (primeiro acesso; fora do layout): `css/trocar-senha.css` (tokens `--ts-*`), faixa verde da marca
  nos dois temas, cartão no `diag_tema` ou no tema do aparelho; ícones em sprite SVG. 4 regras (8+, número, maiúscula,
  minúscula). **Nunca escrever a senha temporária na página nem no código** (a página é pública).

### Aprender a usar — guias passo a passo (⚠️ tela mudou ⇒ conferir o guia dela)
- Motor = SIGUC (`js/guia-app.js` + `css/guia-app.css`, **sem alteração**, igual ao app de campo); conteúdo e ligação em
  **`js/guias-plataforma.js`** (`DimaGuias`), ajustes visuais em `css/guias-plataforma.css` (prefixo `dg-`, tokens nos dois temas,
  painel com z-index acima das janelas). Os dois scripts entram logo **depois do `layout.js`** em toda página com layout.
- Entradas: botão **Aprender** na barra de cima (`#topbar-aprender`, some em ≤ 480 px), **Aprender a usar** no menu lateral
  (`.dg-menu-aprender`) e no menu do usuário, botão no Manual. Todas abrem a central `DimaGuias.abrirCentral()`: guias desta tela
  primeiro; guia de outra tela abre lá por `?guia=<slug>`. Convite de 1º acesso = `guiaConvite` do motor (passeio).
- Guia = **tarefa**, com `pagina` (id do nav ou `'*'`), `perfis` opcionais, `versao`, `passos` (`alvo` destaca o elemento real;
  sem ele vira texto; `soTour` pula). `tela` = `abrir:<função>` / `fechar:<id>` / `clique:<seletor>` / `menu:abrir|fechar`
  — **nunca salvar nada**; o que o guia abriu fecha quando ele fecha. Progresso só no aparelho (`siguc_guia_plataforma`), sem banco.
- Fase 1 (31/10/2026): passeio, Minhas tarefas, Avaliar entrega, Cadastrar TDR, Efetivar pagamento, Relatório em PDF.
  Fase 2 (31/10/2026): Ler a Visão Geral, Acompanhar as atividades, Contratos, Remanejamento (analisar e assinar), Pedir uma viagem.
  Fase 3 (31/10/2026): Fornecedores, Matriz, Acervo, Mapa, Diagnóstico (validar fichas), Pulso, Usuários — 18 guias ao todo.
  `clique:` também recalcula o destaque depois (aba que desenha o conteúdo ao carregar). Seletor de atributo (`[onclick*="x"]`)
  é ignorado pelo teste, que confere só id e classe.
  `abrir:` aceita função assíncrona (o guia espera a janela abrir, registra para fechar no fim e recalcula o destaque).
  Id montado no JS (ex.: `'aba-'+nome`) o teste não enxerga: preferir classe/atributo literal (`.vg-tab[data-aba="x"]`).
- **Como escrever** (revisão 31/10/2026: os 18 guias estão na versão 2): frase curta, **uma ação por passo**, começando pelo verbo ("Clique em…", "Escolha…"); nome do botão **igual ao da tela**
  e em negrito; sempre "clique" (o celular é citado à parte); sigla só explicada ("TDR é o pedido de uma contratação"); dizer o que
  acontece depois; em passo que abre formulário, tranquilizar ("aqui nada é salvo"). Evitar termo técnico do razão (comprometido,
  PEPS, fonte, cadeia) — dizer "dinheiro separado", "quem assina".
- Texto mudou ⇒ `versao + 1`. Tela mudou ⇒ `node tests/guias/conferir-alvos.js` (confere cada id/classe dos alvos no código).

### Visão Geral (dashboard) — visual das abas e dos gráficos
- `pages/dashboard.html` usa o design system da mesa (`body.dgm` + `css/diagnostico-mesa.css`, tema `diag_tema`, seletor
  Claro/Escuro no topo via `seletorTema()`) e componentes em `css/visao-geral.css` (prefixo `vg-`). A página não tem
  `<style>` próprio: estilo novo vai no CSS, nunca cor solta no JS. Ícones SVG por `vgIc()`, sem emoji.
- **Cores dos gráficos = tokens** `--vg-*` no topo de `css/visao-geral.css`. No Chart.js o dataset guarda o token em
  `_bg`/`_bd`/`_pt` e `mkChart()` resolve por `vgCor()`; trocar o tema redesenha tudo (`vgRetemar`, observa `data-tema` e `data-graf-paleta`).
  Dinheiro em uma rampa só: livre → comprometido (TDR) → a pagar → pago. Fases do TDR = mesmas cores de `css/tdrs.css`
  (`TDR_FASES`; nomes antigos normalizados por `tdrFase()`). Situação do saldo = `SAL_ST` (selo com ícone e rótulo).
- Sem pizza, rosca, radar, área polar, bolhas nem eixo duplo. Gráfico novo entra por `vgCardGraf()` (Chart.js) ou `vgCardSvg()` (desenhado
  na página, SVG/HTML), os dois com "Ver como tabela" e a **frase de leitura** (`opts.leit` → `.vg-leit`: o que decidir, texto colorido, nunca caixa).
  Plugins `vgRef` (linha de 100% + zona de risco), `vgFim` (total no fim da barra), `vgHoje` (linha "hoje"), `vgFuturo` (fundo dos meses a vencer).
- **Gráficos próprios (29/11/2026, Solução 3 "painel de perguntas")**: `vgCardSvg(id,…)` + `VG_TAB[id]` (tabela) + `VG_CLICK[id]` (detalhe: elementos com
  `data-vg-c=id data-i=n`, `vgClicavel()`; Enter/Espaço também) + `VG_RESIZE[id]` (SVG desenhado na largura do cartão; refeito ao trocar de guia e ao
  redimensionar). Peças `vgT`/`vgLn`/`vgTabHtml`, cor só `var(--token)`. Financiadores: **Ritmo de execução** (`vgRitmo`/`vgRitmoGraf`: pago acumulado por
  `dt_pagamento` em US$ × reta de `projeto_data_acordo` a `projeto_data_fim` (Dados do sistema, migração `20261203_projeto_data_fim`); projeção = média dos
  últimos 6 meses; sem as duas datas, só o acumulado) + número "Ritmo" (`vgKpiRitmo`: atrás se pago < prazo − 10 pontos) + **grade** de atividades por fase.
  Operacional: **Esteira de TDRs** (dias na fase = `vgDiasNaFase`: última entrada em `tdr_acoes`, embutida como `fases_reg`; sem registro = criação/licitação/
  contratação/`atualizado_em`; gargalo = fase do fluxo, menos rascunho, com maior média > 30 dias), tabela **TDRs por responsável** (parados > 30 dias antes do
  contrato) e **Atividades e seus TDRs** (etiqueta na cor da fase do TDR mais avançado, contorno vermelho = sem TDR). Resultados: **Dinheiro × metas**
  (`vgDinMetasDesenhar`: % pago × média do % confirmado das metas com meta numérica) e indicadores em lista recolhível. Execução: mensal com **meses a
  vencer** e frase dos próximos 90 dias, número "Vencem em 30 dias", **mapa de fornecedores** (`vgFornDesenhar`). Saldo: **Régua de consumo**
  (`vgReguaDesenhar`, faixas 75/95/100) e filtro por situação no saldo por atividade (`vgSaldoFiltrar`). Saíram por repetir outra guia: rosca do orçamento,
  TDRs por fase, Projeto em US$, Acumulado, halteres e situação do saldo em Alertas. Conferir: `NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node
  tests/visao-geral/conferir.js` (banco falso; o Chart.js vem do cdnjs).
- **Guia Ligações ODS e KM** (29/11/2026, aba própria `ligacoes` depois de Resultados; `renderLigacoes`: 4 números — atividades ligadas, indicadores com
  atividade, ODS e metas KM alcançados por alguma atividade — e o cartão `vg-teia`; código `teia*` em `pages/dashboard.html`, CSS `vg-teia-*`,
  ladrilhos `OdsKm.chip`): atividade → indicador da Matriz (`atividade_matriz`) → ODS e metas Kunming-Montreal (`matriz_itens.ods/metas_km`; nomes e cor de
  `ods_refs`/`metas_km_refs`, carregados em `D.odsRefs`/`D.kmRefs`). Dois modos (botões Teia/Lista, `localStorage vg_teia_modo`; sem escolha, tela < 760 px =
  Lista): **Teia** = colunas em SVG (atividades | indicadores na cor do resultado | ODS com o ícone oficial e metas KM com o ladrilho, `teiaLadrilho`; linhas das metas em
  `--vg-km`), clicar num nó apaga o resto e acende o caminho (`teiaCaminho`, Esc ou "Limpar" desfaz); clicar num ODS ou meta (ou no ladrilho da
  Lista, `data-okd`) também abre o **destaque em cubo** (`teiaDestacar`: o que significa, indicadores e atividades ligados, "Ver o caminho na teia",
  "Abrir na Matriz"; ao fechar o caminho fica aceso); **Lista** = organograma que se abre, por atividade, por ODS ou por meta KM. Ponto vazado = sem
  ligação; indicador sem atividade em texto âmbar e na frase de leitura. Código do indicador = `produto_codigo·posição` (como na Matriz). Só leitura: ligar
  continua na guia Cobertura (que redesenha a guia) e ODS/KM na Matriz. "Ver como tabela" = uma linha por atividade × indicador (o exportador usa).
- **Paletas dos gráficos** (seletor "Cores dos gráficos" no topo, `VG_PALETAS`, `localStorage dima_graf_paleta`, `html[data-graf-paleta]`): Institucional (sem
  atributo), Daltonismo (Okabe-Ito), Paul Tol, Terra e Tons de cinza, cada uma com bloco claro e escuro em `css/visao-geral.css`. Trocam só a rampa do
  dinheiro, `--vg-r*` e `--vg-a-*`; situação do saldo, alertas, erro e as fases do TDR (iguais às da tela de TDRs) não mudam. Resultados: tom escuro no claro
  (texto branco do `.vg-res`) e claro no escuro. Paleta nova = 2 blocos no CSS + item em `VG_PALETAS`.
- Popup de detalhe (`#chart-popup`, classe `.vg-ov` no seletor de escopo da mesa): clique no gráfico (`addPopupToChart`)
  ou num trecho de barra de composição (`vgCompBar(..., 'nome')` + `VG_SEG.nome = idx => {title,html,color}`).
- Guias com contador (`vgContador`): Minhas tarefas, Alertas, Cobertura. Os números gerais ficam só em Financiadores.
- **Minhas tarefas — fontes** (migração `20261212_visao_geral_minhas_pendencias`, testes `supabase/tests/produtos/60_visao_geral_pendencias.sql`
  e `node tests/visao-geral/minhas-tarefas.js`): Avaliações = `get_minhas_tarefas()` (entregas `em_analise` que a pessoa pode avaliar,
  `fn_pode_avaliar_contrato`; coordenação sem vínculo não vê); Conferências pendentes = `fn_conf_fila('atual')` filtrada na tela (parte não
  feita e sem `bloqueio`; só aparece com algo); Vencimentos = `get_produtos_vencendo(30)` (prazo até +30 dias ou vencido há até 90; super_admin/
  coordenação ou responsável/substituto; dias = `data − current_date`, **nunca** `extract(day from data − data)`, que dá erro); Devolvidos =
  `get_minhas_entregas_devolvidas()`. Coluna varchar em `RETURNS TABLE(… text)` precisa de `::text` (`atividades.codigo` é varchar(20)).
  Função que falha mostra "Não foi possível carregar" (`vgErroCarga`) — **nunca** trocar erro por lista vazia ("Nenhum…" escondeu as três
  funções quebradas até 03/12/2026).
- **Abre em Minhas tarefas** para todos (desenhada já no início, sem esperar `loadData`). Editais abertos: botão `#vg-saud-ed` na faixa
  de saudação (leva ao painel, filtro Abertos) e selo `.vg-cnt-ed` na guia (amarelo se algum encerra em ≤ 2 dias), por `vgEdIndicar()`.
- **Dólar oficial** (28/11/2026, guia Execução financeira, `vgDolar()`; cartão compacto em meia largura, ao lado de "Contratos em R$"): lê as 6 últimas linhas de `cotacoes_ptax` (PTAX de fechamento do BCB,
  gravada pela `cotacao-ptax`) e mostra os 5 dias úteis: cotação do último dia, variação no dia e no período, mínima/máxima/amplitude, linha da venda
  (`#ch-dolar`) e barras da variação diária (`#ch-dolar-var`, mesmo eixo de dias: largura do eixo fixa e `autoPadding` desligado). Alta/queda em
  azul/cinza (`--vg-dolar`/`--vg-dolar-baixa`) — direção, nunca vermelho/verde. Mais de 3 dias úteis sem cotação ⇒ aviso de atualização parada.
  Nunca usar `cotacoes_usd` (AwesomeAPI) aqui. "Ver como tabela" lê `_tabela/_fmt/_rotulo/_nomes` de `chart.config._config` (Chart.js 4).
- **Exportar** (botão no topo, `js/visao-geral-exportar.js`, `VGExportar.abrir()`): PDF (FolhaA4, paisagem), Excel (ExcelJS: Resumo + uma
  aba por guia, imagem do gráfico + dados em número), PowerPoint (PptxGenJS, gráficos **nativos**; os SVG desenhados na página vão como
  imagem com a tabela de `VGExp.tabela(id)`; cartão com `data-vg-tab` sem SVG vira tabela) ou HTML (arquivo único, sem internet). A pessoa desmarca guias; Minhas tarefas e Cobertura nunca entram (`VGExp.abas()`).
  Lê o que a tela desenhou (`#pane-<guia>`: `.vg-kpi`, `.vg-card` com canvas/`.vg-comp`/`.vg-tbl`/`.vg-item`…) e os gráficos pela ponte
  `window.VGExp` (fim do script de `dashboard.html`); cada gráfico é redesenhado fora da tela no **tema claro** (`comTemaClaro`) e a cor do
  PowerPoint vem do token (`_bg`/`_bd`), não da cor pintada na tela. Componente novo numa guia ⇒ ensinar `lerGuia()` a ler, senão fica fora.

### Menu lateral de vidro (24/11/2026) — `css/sidebar.css` + `js/layout.js`
- Verde da marca com desfoque só em `html.sb-vidro` (aparelho com ≤ 4 núcleos/4 GB, economia de dados ou menos transparência = verde sólido).
- Item ativo = aba na cor do fundo da página (`--sb-aba`; `body.dgm` usa `--bg`, escuro `#0B120E`), colada na borda direita.
- **Cor do menu** (28/11/2026): tokens `--sb-*` em `css/sidebar.css`, um bloco por cor em `html[data-menu-cor]`: `petroleo` (padrão, sem atributo), `verde`, `floresta`,
  `grafite`, `musgo`, `claro`. A pessoa escolhe em "Cor do menu lateral" no menu do usuário (`DIMA_MENU_CORES`/`dimaMenuCor()` em `js/layout.js`, `localStorage dima_menu_cor`,
  aplicada antes do 1º desenho). Cor nova = bloco de tokens + item em `DIMA_MENU_CORES`; nunca cor solta no `.sidebar`. No `claro` o ativo vira pílula verde e as logos do topo
  usam a versão de fundo claro. O fundo de cada cor fica no html (`--menu-bg`, `--menu-bg-2`, `--menu-tx`, `--menu-linha`): a **faixa de saudação da Visão Geral**
  (`.vg-saud`, vidro translúcido com desfoque) lê dali e acompanha a cor do menu. Foto do usuário no topo = `.tb-avatar` (54 px, 44 no celular; arquivo original, sem
  fundo dourado por trás da foto).
- **Cor de destaque = cor do menu** (28/11/2026): `--acao-900/700/600/400/100/50` no html (`css/sidebar.css`, um bloco claro e um escuro por cor; no escuro o
  botão é um tom mais claro; menu Claro = verde da marca). `--pri-*` da mesa (`css/diagnostico-mesa.css`), `--brand` das Tarefas, `.btn-primary` do `global.css`,
  Aprender, interruptor Gráficos, carregadores e aba ativa do menu leem dali — botões, abas, links, seleção e foco de todas as telas internas seguem a cor
  escolhida. Contraste conferido (texto branco no botão ≥ 5,4:1; link no fundo ≥ 4,9:1). **Não seguem** (cor com significado): perigo/erro, ok/concluído, cores
  de dados (pago, fases do TDR, resultados, temas dos relatórios, perfis), o mapa, a folha A4, a tela de entrada, o app de campo e as páginas públicas.
  Cor nova em tela = `var(--pri-*)` (mesa) ou `var(--acao-*)`; nunca verde fixo para destaque. **Todo login começa com o menu recolhido** (`irDestino` em `js/entrada.js` grava `dima_menu_trilho='1'`); depois vale a escolha da pessoa.
- **Barra de cima no celular** (28/11/2026): `.main-content` tem `min-width: 0` (`global.css`) — sem isso a coluna crescia com o conteúdo mais
  largo e a página toda passava da tela (TDRs: 470 px num celular de 390). Até 600 px (`css/sidebar.css`): título com "…", tema e Exportar só com o
  ícone, sem a marca ao lado do título e sem "Sair" na barra (fica no menu da foto); o grupo da direita é `.topbar-dir` (`js/layout.js`). Conferido nas
  24 telas em 360 e 1280 px: nada rola para o lado.
- **Trilho** (`html.sb-trilho`, 72 px, botão `#sb-recolher`, `alternarMenuTrilho()`): escolha em `localStorage dima_menu_trilho`, aplicada
  no carregamento do `layout.js` antes do menu existir; `html.sb-sem-anim` desliga animação até o menu entrar. Item do menu leva `title`.
- **Troca de tela**: `@view-transition` em `global.css` (menu `dima-menu` parado, aba `dima-aba` desliza). Para isso o menu da tela anterior
  é guardado em `sessionStorage dima_menu_previa` (com o id do usuário da sessão) e desenhado como `#sidebar-previa` no 1º quadro;
  `carregarLogosSidebar()` o remove. Sem View Transitions, a aba desliza na própria página (`_dimaDeslizarAba`) nos 160 ms de saída.
  `sair()`/`trocarIdioma()` limpam a prévia.

### Painel de Tarefas — subtarefas, comentários e anexos
- `tarefa_checklist` (subtarefa): `responsavel_usuario_id` **ou** `responsavel_fornecedor_id` (check impede os dois), `dt_prazo`.
  Trigger `trg_checklist_responsavel` inclui o usuário responsável como **observador** da tarefa + sino (`tarefa_subtarefa`). Ao atribuir pelo painel, chamar `enviar-email-tarefa` com `evento:'subtarefa'` e `checklist_id`.
- Fornecedor responsável recebe e-mail com os anexos da subtarefa e `Reply-To: fundobrasilonuacre+<checklist_id>@gmail.com`; `receber-email-tarefa` aceita o token de tarefa **ou** de subtarefa e grava a resposta via `fn_comentar_tarefa_fornecedor` (service_role).
- `tarefa_comentarios.autor_id` pode ser NULL quando `autor_fornecedor_id` está preenchido; `checklist_id` indica a subtarefa de origem.
- `tarefa_anexos.comentario_id` / `checklist_id` ligam o arquivo ao comentário (e-mail ou painel) e/ou à subtarefa — **sempre** preencher ao gravar anexo que chega junto com um comentário.
- Observador é avisado no sino (`tarefa_observador`) e por e-mail ao ser incluído; `enviar-email-tarefa` aceita `destinatarios` (uuid[]) para avisar só os novos.
- **Tarefa restrita** (`tarefas.restrita`): visível só para criador, participantes e `super_admin` — coordenação e responsáveis da atividade **não** veem. Regra única em `fn_pode_ver_tarefa`/`fn_tarefa_pode_editar` + policy `tarefas_select`; qualquer novo acesso a tarefa deve passar por elas. Só o criador (ou super_admin) muda a marcação (trigger `trg_tarefa_guarda_restrita`, registra `restricao` no histórico); usar `fn_definir_restricao_tarefa`.
- **Tarefas vinculadas fora do painel** (`js/tarefas-vinculadas.js` `TarefasVinc` + `css/tarefas-vinculadas.css`, prefixo `tv-`):
  botão "N tarefas" no cartão do TDR (janela `#modal-tarefas-tdr` + aba Tarefas do modal) e na linha da atividade (painel
  `painel-tk-<id>`). Conta **só as que falta fazer** (a_fazer, em_andamento, em_revisao, bloqueada); 0 também aparece. TDR =
  `tarefa_tdrs`; atividade = `tarefas.atividade_id`. Visibilidade = RLS de `tarefas` (restrita alheia não conta). Atalho
  "Nova tarefa" = `tarefas.html?nova=1&atividade=<id>&tdr=<id>` (já vem vinculada).
- **TDRs da tarefa** (N:N): tabela `tarefa_tdrs(tarefa_id, tdr_id)`. O TDR precisa ser da atividade da tarefa (trigger `trg_tarefa_tdr_coerente`, SECURITY INVOKER — só vincula TDR que o usuário enxerga); trocar a atividade remove os vínculos de outra atividade. Quem vê a tarefa mas não o TDR recebe `tdr: null` no embed → exibir "TDR vinculado (acesso restrito)". `tarefas.entidade_tipo/entidade_id` segue livre para outro uso.
- **Tipos de tarefa**: catálogo `tarefa_tipos(codigo PK, nome, icone, cor, ordem, ativo, campos jsonb)`, editável por `super_admin`/`coordenacao` (sem DELETE — desativar). `tarefas.tipo` (obrigatório, padrão `outras`) + `tarefas.dados_tipo` (jsonb com os campos próprios). `campos` descreve o formulário (`chave, rotulo, tipo: text|textarea|url|date|datetime|select|boolean, obrigatorio, define_prazo, opcoes, dica`); o trigger `trg_tarefa_valida_tipo` recusa campo obrigatório vazio. Datas/horas de reunião são hora local do Acre (`YYYY-MM-DDTHH:mm`, UTC-5 fixo).
- **Convite de agenda** (tipo `reuniao`): `enviar-email-tarefa` anexa `.ics` com `UID=<tarefa_id>@dima-plataforma` e `SEQUENCE=tarefas.ics_sequencia` (incrementada pelo trigger quando dados/título mudam ou a reunião é cancelada). Eventos: `atribuicao` (convite), `reuniao_atualizada`, `cancelada` (METHOD:CANCEL).
- **Convidados sem cadastro e lembretes da reunião** (migração `20261208_reuniao_convidados_lembretes`, pedido do dono 02/12/2026):
  `tarefa_convidados_sem_cadastro` (e-mail, nome, `fornecedor_id`, `email_do_cadastro`, `ativo`, situação do convite; sem policy nem
  grant, `fn_trg_audit`). Lista lida por `fn_tarefa_convidados_lista` (quem vê a tarefa; e-mail do cadastro do fornecedor **não** sai)
  e gravada só por `fn_tarefa_convidados_salvar(tarefa, lista)` (quem edita a tarefa; só reunião não cancelada/concluída; até 30;
  e-mail de usuário ativo é recusado — `tarefa:convidado_tem_conta`, a pessoa entra como participante; fornecedor sem e-mail digitado usa
  o do cadastro; histórico `convidado_incluido`/`convidado_removido`). **Nunca recebem acesso**: e-mail sem link do painel, "Responder"
  vai para quem criou a reunião, o `.ics` de cada um lista só o organizador e a própria pessoa. Envio só pela fila `tarefa_email_fila`
  (eventos `externo_convite|externo_atualizar|externo_cancelar` com os ids dos convidados, `lembrete_24h|lembrete_1h`), que o
  `enviar-email-tarefa` recusa vindos da tela. `trg_tarefa_convidados_reuniao` põe atualização/cancelamento na fila quando título, dados
  ou situação mudam. **Lembretes** para todos (criador, participantes e convidados): `fn_tarefa_email_rotina()` (cron `tarefas-emails`,
  cada minuto) — 24 h antes (até 3 h antes) e 1 h antes (até 10 min), só se a reunião foi criada antes disso; `tarefa_reuniao_lembretes`
  impede repetir (mudou a hora ⇒ lembra de novo). Presença: `fn_presenca_convidados` inclui os convidados; link pessoal deles pela fila
  `presenca_notificacoes_ext`/`presenca_convites_ext` (`fn_presenca_convite_ext_emitir`). Tela: `js/tarefas-convidados.js` (`TkConv`,
  carregado antes de `tarefas.js`; CSS `cv-` em `css/tarefas.css`). ROPA TRAT-008.
- **Edição auditada**: o modal abre em modo leitura; campos e subtarefas só liberam com "Editar tarefa". O registro é do **banco**, não da tela: trigger `trg_tarefa_registra_edicao` grava em `tarefa_historico` (tipo `edicao`, ou `prazo` se só o prazo mudou) cada campo alterado com antes/depois em `detalhes` (jsonb) — vale até para UPDATE direto. `fn_editar_tarefa` recebe `p_motivo` (vai para `tarefa_historico.motivo`; **obrigatório se o prazo mudar**), `p_mudar_prazo/p_dt_prazo` e `p_versao` (= `atualizado_em` lido; recusa salvar se alguém alterou no meio tempo). Subtarefas (`trg_tarefa_checklist_historico`), remoção de participante e anexos avulsos também são registrados. Mover status no quadro segue livre (já registrado), exceto as transições de conclusão (ver abaixo).
- **Conclusão com aprovação** (migração `20260928_tarefa_conclusao_aprovada`): quem conclui, aprova e reabre é o **criador** (`fn_tarefa_aprovador`; super_admin só se o criador estiver inativo ou não validar em 10 dias úteis). Responsável usa "Enviar para revisão" (`em_revisao`); o criador aprova (→ `concluida`) ou devolve (motivo obrigatório). Tarefa pessoal (criador é o único responsável) conclui direto. Enviar e concluir exigem **todas as subtarefas concluídas** e nota (entrega/conclusão); reabrir e devolver exigem motivo. Tudo por `fn_mudar_status_tarefa(p_tarefa_id, p_status, p_nota)`, que grava a nota como comentário e **devolve o `comentario_id`** para ligar os anexos da entrega. **UPDATE direto de `tarefas.status` é recusado** (trigger `trg_tarefa_guarda_status`); nunca mudar status por outro caminho. Histórico: `envio_revisao`, `aprovacao`, `conclusao`, `devolucao`, `reabertura`. Sino: `tarefa_revisao`, `tarefa_devolvida`, `tarefa_reaberta`; e-mail com os eventos `revisao`, `devolvida`, `reaberta`, `concluida`. No quadro, arrastar para Em revisão/Concluída ou tirar de Concluída abre a mesma conferência (`abrirConferencia`).
- **Só é cobrado quem precisa agir** (migração `20261230_tarefa_cobranca_de_quem_age`, pedido do dono 25/12/2026; testes `supabase/tests/tarefas/rodar.sh`,
  `ESBUILD=<node_modules> node tests/tarefas-emails/conferir.js` e `node tests/tarefas-emails/painel.js`): o resumo diário (`cron-tarefas`) lê **só**
  `fn_tarefa_digest(dia)` (service_role) — regra nova de cobrança entra nela, nunca na Edge Function. Vazio em fim de semana e feriado nacional
  (`fn_dia_util`; `fn_dias_uteis_desde`). A fazer/em andamento = responsáveis (quem comentou fica 3 dias úteis sem cobrança, salvo se quem criou falou
  depois); **em revisão = só quem criou, a cada 3 dias úteis**; bloqueada = quem criou, às segundas; subtarefa = só o responsável por ela.
  **10 dias úteis sem validar** (`fn_tarefa_validacao_vencida`) ⇒ super_admin também aprova ou devolve (`fn_tarefa_aprovador`) e entra no resumo.
  **Resposta por e-mail age** (`fn_tarefa_resposta_email`, chamada pela `receber-email-tarefa` depois dos anexos): do responsável ⇒ tarefa vai a `em_revisao`;
  do responsável pela subtarefa ⇒ subtarefa concluída. Fica só como comentário: quem criou, observador, fornecedor, reunião, tarefa com subtarefa
  pendente e tarefa que o sistema fecha (`fn_tarefa_do_sistema` = `entidade_tipo` preenchido, menos `auditoria_proposta`). Resposta automática é ignorada.
  Todo e-mail de tarefa abre com "Sua ação: …" ou "Nenhuma ação sua: …" (`acaoDe` em `enviar-email-tarefa`); evento novo ⇒ ensinar `acaoDe`. A fila
  `tarefa_email_fila` ganhou `dados` (comentario_id, checklist_id, autor_id…). Tela: em revisão não conta como atrasada (`estaAtrasada`); de quem é a vez = `tagValidacao`, de `fn_tarefas_em_validacao()`.
- **Visual do painel**: estilos em `css/tarefas.css` (tokens e componentes no escopo `:is(.tk,.tk-overlay)` — não vazam para o resto do app). **Tema claro/escuro** (10/10/2026): mesmo `diag_tema` das demais guias (script no `<head>`, `js/diag-tema.js`, seletor `.tk-tema` no topo recolocado a cada `render()`); tokens escuros em `html[data-tema="escuro"] :is(.tk,.tk-overlay)` e topo/fundo tingidos por `body.tk-pg`. **Não usa `body.dgm`** (as regras da mesa para `.btn`/inputs sobrescreveriam as do painel). Cor nova = token nos dois blocos; botão sólido com texto branco usa `--sol-*` (no escuro, `--st-*` é claro demais para texto branco). A tabela anula a listra/hover do `global.css`. Ícones são SVG do sprite em `pages/tarefas.html` via `ic(nome)` em `js/tarefas.js`; **não usar emoji** na tela. O ícone do tipo vem de `TIPO_IC[codigo]` (fallback `tag`); `tarefa_tipos.icone` (emoji) continua só nos e-mails.
- **Quadro e janelas**: o quadro (5 colunas de 248 px) rola **dentro** de `.board`; `.main-content`/`.page-body`/`.tk`/`.tk-view`
  têm `min-width: 0` em `css/tarefas.css` (sem isso o flex cresce e a página toda passa da tela). Janelas `#tk-overlay` (tarefa,
  tipos) e `#tk-dlg` (conferência): um `keydown` no documento faz Esc fechar a de cima (conferência antes da tarefa; `fecharModal()`
  pede confirmação se houver edição), prende o Tab e devolve o foco (`tkGuardarOrigem`/`tkDevolverFoco`). Seletores internos
  (atividade, pessoas) tratam o próprio Esc com `stopPropagation`.
- **E-mail sem duplicar, fornecedor e avisos** (migrações `20261125_tarefas_email_subtarefa_avisos` + `_b_prazo` + `_c_varredura`):
  o Pub/Sub dispara várias execuções da `receber-email-tarefa` ao mesmo tempo (TR-051: cada "Ciente" virou até 4 comentários);
  cada mensagem é **reservada** em `tarefa_email_recebidos` (PK = id do Gmail) antes de comentar — nunca comentar sem reservar.
  O fornecedor da **tarefa** (`tarefas.fornecedor_id`) responde pelo Reply-To com o código da tarefa (antes o e-mail saía sem ele e a
  resposta se perdia); e-mail antigo sem código casa pelo assunto "pendência: <título>". Varredura das respostas antigas = linha em
  `tarefa_email_varreduras` (`simular`), executada na próxima chamada da função (resultado na própria linha).
  **Quem é avisado de comentário = `fn_tarefa_alvo_comentario`** (sino e e-mail): criador + responsáveis com a tarefa aberta (não em
  revisão/concluída) + responsável de subtarefa pendente. **Observador só recebe início, envio para revisão e conclusão** (nada de
  comentário nem prazo); e-mail e painel dizem "Você é observador(a): só acompanha, não precisa fazer nada".
- **Responsável (usuário) de subtarefa** entra como observador, mas age na própria subtarefa sem editar a tarefa: `fn_subtarefa_concluir`,
  `fn_comentar_subtarefa` (comentário com `checklist_id`) e policy `anexo_insert_subtarefa`; no painel, "Responder ou anexar"/"Concluir"
  na subtarefa (`subMinha`, `faixaPapel`) e selo "Sua subtarefa". O e-mail da subtarefa responde para o código **da subtarefa**.
- **Tarefa criada pelo sistema também manda e-mail** (migração `20261128_tarefa_email_fila`; caso TR-084): tarefa que nasce
  dentro do banco (sem tela para chamar `enviar-email-tarefa`) entra em `tarefa_email_fila` por `fn_tarefa_email_enfileirar(tarefa,
  evento, destinatarios)`; o cron `tarefas-emails` (a cada minuto, só com pendência) chama `enviar-email-tarefa {acao:'drenar'}`, que
  envia e marca `enviado_em` (até 5 tentativas; `erro`/`resultado` na linha). Já usam: tarefas de devolução de viagem
  (`fn_viagem_dev_criar_tarefa`). Função nova do banco que cria tarefa para alguém = chamar `fn_tarefa_email_enfileirar`, senão sai só o sino.
- **Comunicados** (migrações `20261213_tarefa_comunicados` + `_b_chave` + `_sql_editor`; testes `supabase/tests/tarefas/10_comunicados.sql`
  (10 passos, produção em transação desfeita), `node tests/tarefas-comunicados/conferir.js` e `tests/visao-geral/minhas-tarefas.js`; pedido do dono 03/12/2026):
  tarefa de tipo `comunicado` (não é tarefa: sem status, prazo, responsável, comentário nem subtarefa — `fn_comunicado_sem_filhos`, `comunicado:nao_aceita`).
  **Só super_admin e coordenação enviam** (`fn_comunicado_pode_enviar`); edita só quem criou (ou super_admin) e só em rascunho/agendado.
  Tabelas `tarefa_comunicados` (situação rascunho|agendado|enviado|cancelado, `enviar_em`, `retifica_id`, lembretes) e
  `tarefa_comunicado_destinatarios` (usuario|consultor|fornecedor, `ativo`, fila do e-mail, `lido_em`, **`ciente_em` + `ciente_origem`
  plataforma|link**), sem grant: tudo por RPC (`fn_comunicado_salvar/enviar/voltar_rascunho/cancelar/lembrar/marcar_lido/ciente/lista/detalhe`);
  `tarefas` do tipo só muda com a chave `dima.comunicado='rpc'` (`trg_tarefa_comunicado_guarda`). **Destinatário padrão = usuários da plataforma**
  (consultor externo e fornecedor só se marcados; fornecedor recebe no e-mail do cadastro). Anexos ≤ 15 MB no total, só enquanto editável.
  Envio agora ou **agendado** (até 90 dias; `fn_comunicado_rotina` publica na hora, rodada pelo cron `tarefas-emails` via `fn_tarefa_email_pendentes`).
  **Todo comunicado pede ciência**: na plataforma ("Estou ciente") ou pelo **link pessoal do e-mail** (`pages/comunicado.html?c=<token>`, pública;
  token = id do destinatário + HMAC com `integracao_chaves.comunicado_link`; `fn_publico_comunicado`/`fn_publico_comunicado_ciente` para o anon).
  Quem enviou vê lidos/cientes/faltam/e-mail com falha, exporta CSV, **lembra quem falta** (1 por hora) e **retifica** (comunicado novo ligado ao
  original; enviado não muda). E-mails: um por destinatário com os anexos, pela fila (`fn_comunicado_email_reservar/_marcar`, só service_role) no
  `{acao:'drenar'}` da `enviar-email-tarefa`; da tela só sai `comunicado_teste` (só para quem pediu). Tela: aba **Comunicados** do painel
  (`js/tarefas-comunicados.js` `Comunicados`, CSS `cm-` em `css/tarefas.css`; `tarefas.html?comunicado=<id>`/`?aba=comunicados`); comunicados
  ficam fora do quadro/lista de tarefas; Visão Geral › Minhas tarefas mostra "Comunicados aguardando sua ciência". O sino tipo `comunicado` e a trava
  de remoção de anexo dependem do `_sql_editor` (sem ele o sino sai como `tarefa_atribuida`). ROPA TRAT-015.
- Bucket `tarefas-anexos`: caminho **sempre** `<tarefa_id>/<arquivo>` — as policies de storage leem a 1ª pasta (`fn_tarefa_id_do_path`) e aplicam o acesso da tarefa (ver/anexar: `fn_pode_ver_tarefa`; apagar: `fn_tarefa_pode_editar`). Arquivo fora desse padrão fica inacessível ao cliente.

### Lista de presença das reuniões (⚠️ ler antes de mexer em `presenca_*`)
- Migrações `20261128_presenca_reunioes` (+ `_b_validacao`: campo vazio cai na mensagem certa — `coalesce` no `not in`;
  `_c_convite_idade`: `convidado_inicial` e `faixa_etaria`; `_d_marcar_convidados`: acerto das 3 assinaturas da TR-090); Edge Function `presenca-emails`; tela `js/presenca.js` + `css/presenca.css` (prefixo `pp-`,
  tokens do painel de tarefas) dentro de `pages/tarefas.html`; página pública `pages/presenca.html` + `js/presenca-assinar.js` +
  `css/presenca-assinar.css`. ROPA **TRAT-008**.
- **Uma lista por tarefa `reuniao`** (`presenca_listas`, criada/acertada pelo gatilho `trg_presenca_tarefa` → `fn_presenca_sincronizar`):
  abre 15 min antes do início, fecha 2 h depois do término (sem término = início + 2 h); hora de `dados_tipo` = Acre, UTC-5 fixo
  (`fn_presenca_hora`). Reunião cancelada ⇒ lista encerrada; remarcada para o futuro ⇒ o e-mail volta a valer. Gerir reabre por 2 h
  (`fn_presenca_reabrir`) ou encerra (`fn_presenca_encerrar`). Aberta = `fn_presenca_aberta`.
- **E-mail dos 10 minutos**: cron `presenca-emails` (a cada minuto; o comando é o do `remanejamento-emails` com
  `where public.fn_presenca_rotina() > 0`) → `fn_presenca_rotina` põe em `presenca_notificacoes` um e-mail por convidado
  (`fn_presenca_convidados` = criador + participantes ativos com e-mail), só reuniões iniciadas há 10 min–6 h. A Edge Function gera o
  **link pessoal** (`?c=`; só o SHA-256 em `presenca_convites`, por `fn_presenca_convite_emitir`, service_role) e não manda a quem já assinou.
- **QR** (`?l=<presenca_listas.token>`): tela cheia com contador (`fn_presenca_contagem`), botão "Projetar QR da presença" na ficha.
  Logos e cubos dos ODS/KM pela peça comum `js/qr-projecao.js` (ver Pulso da Equipe).
  O token só sai para quem gere. Página pública lê `fn_publico_presenca_lista` e grava por `fn_publico_presenca_assinar` (anon).
- **Uma assinatura por pessoa**: índices únicos `(lista_id, lower(email))` e `(lista_id, usuario_id)`. Usuário (link pessoal ou logado)
  assina com o e-mail do cadastro; e-mail digitado de usuário ativo conta como dele. Convidado = e-mail autodeclarado (sem código).
- **"Convidado externo"** (rótulo pedido pelo usuário; antes "Não convidado(a)") = participou sem estar no convite inicial:
  `presenca_assinaturas.convidado_inicial = false`, gravado **na assinatura** (estava em `fn_presenca_convidados` naquela hora?) —
  não recalcular depois. Assina normalmente; tela, PDF A4 (coluna Convite), Excel/CSV e painel (`sem_convite`) mostram. Quem não tem
  conta na plataforma é **"Sem cadastro"** (não usar "externo" para isso). **Faixa etária** (`faixa_etaria`): ate_17 · 18_24 · 25_29 ·
  30_39 · 40_49 · 50_59 · 60_mais · prefere_nao_responder — obrigatória (`presenca:idade_obrigatoria`), mesma regra de sexo/raça;
  assinaturas antigas sem faixa aparecem como `sem_registro` nos totais.
- **Relatório A4** (`pdfA4` em `js/presenca.js`, migração `_e_relatorio`): **sempre paisagem**; uma seção por reunião (nova página a
  cada uma) com identificação, números, participantes com **todos os campos** e **resumo por sexo/gênero e faixa de idade**
  (`fn_presenca_exportar` → `resumos`); exportação de várias reuniões abre com o resumo geral do período.
- **Campos**: nome, e-mail, telefone (opcional, 10–13 dígitos), `sexo_genero` e `cor_raca` (mesmas opções do Diagnóstico, com
  "prefere_nao_responder"; raça = dado **sensível**). **Uso de imagem**: escolha explícita (nenhuma marcada), grava `termo_id` +
  `termo_sha256` do termo lido (`presenca_termos_imagem`, versões imutáveis, uma `vigente`; novo texto só por
  `fn_presenca_termo_publicar`, super_admin). Termo mudou no meio ⇒ `presenca:termo_mudou`. Retirada = `fn_presenca_revogar_imagem`
  (motivo ≥ 10; `imagem_revogada_*`, trilha no `audit_log`). Efetivo: `sim | nao | retirada`.
- **Quem vê o quê**: nome/presença = `fn_pode_ver_tarefa`; gerir (QR, reabrir, encerrar, exportar, retirar imagem) =
  `fn_presenca_pode_gerir` (criador, responsáveis da reunião, coordenação, super_admin); telefone = quem gere; sexo/raça por pessoa =
  `fn_presenca_ve_sensivel` (coordenação/super_admin), os demais só totais — em **todos** os formatos (PDF A4 inclusive, desde a parte E:
  o A4 de quem não vê sai sem as 3 colunas, mas com o resumo). `fn_presenca_exportar` registra em `presenca_exportacoes`. Tabelas sem
  policy nem grant: tudo por RPC.
- Gerenciador = aba **Presenças** do painel (`?aba=presencas`): `fn_presenca_painel` (reuniões + indicadores) e `fn_presenca_detalhe`.

### API de dados para outras plataformas (⚠️ ler antes de expor dado para fora)
- Migração `20261031_api_dados` + Edge Function `api-dados` (`verify_jwt` **false**; autentica pela chave própria). Documentação
  para quem consome: `docs/api/README.md`. **Somente leitura e só números agregados** (conteúdo numérico da ficha A5): sem nome de
  pessoa, fornecedor, CPF/CNPJ, dado bancário nem texto livre; tarefas restritas fora das contagens.
- Rotas `GET /functions/v1/api-dados/v1/{resumo|atividades|matriz}`, `?formato=json|csv` (`&sep=;`). A função **não calcula nada**:
  devolve `fn_api_resumo/fn_api_atividades/fn_api_matriz` (saldo de `vw_saldo_atividade`, progresso de `vw_matriz_progresso`).
  Campo novo entra na função SQL; mudar/remover campo existente = `/v2`.
- Chave `dima_…` guardada só como SHA-256 em `api_clientes` (escopos, `origens` do CORS, `limite_minuto`, `expira_em`; revogar =
  `ativo=false`). Trilha em `api_acessos`. As duas tabelas sem policy nem grant. `fn_api_cliente`/`fn_api_registrar` e as de dados:
  EXECUTE só service_role. Administrar (`fn_api_criar_cliente`, `fn_api_revogar_cliente`, `fn_api_clientes`) = `fn_api_pode_administrar()`
  (super_admin ativo ou SQL Editor). Nunca dar a `service_role` nem a `anon` a outra plataforma — sempre uma chave da API.
- **Pedido por e-mail** (migração `20261101_api_pedidos_email` + `_sql_editor` do sino; testes `supabase/tests/api/rodar.sh`):
  quem quer chave escreve para `fundobrasilonuacre+api@gmail.com`; `receber-email-tarefa` desvia o `+api` antes da lógica de tarefas
  e grava em `api_pedidos` por `fn_api_pedido_registrar` (service_role; idempotente pelo id do Gmail; 3 por remetente/24 h, 20/hora;
  resposta automática/lista/devolução ignoradas). Remetente **autenticado** = DMARC pass ou DKIM pass do domínio do From; só ele
  recebe o "recebido" (não responder a endereço forjado). **Só super_admin decide, com senha**: tela Configurações › Integrações (API)
  (`pages/integracoes.html` + `js/integracoes.js`, nav `integracoes`) → `assinar-remanejamento` `acao:'decidir_api'` (aprovar | recusar
  com parecer ≥ 10 | reenviar) → `fn_api_pedido_decidir` (hash `fn_api_pedido_hash`). Aprovar cria o cliente **sem chave**
  (`chave_hash` NULL = aguardando retirada); validade padrão 1 ano, máx. 2.
- **A chave nunca vai por e-mail**: o e-mail de aprovação leva um link de retirada (`pages/api-retirar.html?t=`, pública, 72 h, uso
  único). O token é gerado na hora do envio (`fn_api_emitir_retirada`, só o hash fica) e a chave só nasce no clique "Mostrar minha
  chave" (`fn_publico_api_retirar`, executável pelo `anon`) — abrir a página não consome o link (leitores de e-mail abrem links).
  E-mails em `_shared/api-pedidos-email.ts` (fila `api_pedido_notificacoes`: recebido, aprovado, recusado, vencendo), drenada na
  decisão, no recebimento e pelo cron `remanejamento-emails` (`drenar`). `fn_api_rotina` (cron `api-rotina`, diário) marca link
  vencido como `expirado` e avisa 15 dias antes de a chave vencer. Dado pessoal do solicitante = TRAT-004.
- Página pública com token na URL: `<meta name="referrer" content="no-referrer">` e o token sai da barra (`history.replaceState`).
- **Divulgação pública**: só no site público — seção `#dados-abertos` de `site-publico/index.html` (a pedido do super_admin,
  01/11/2026; textos `inicio.api_*` em PT/EN/ES; sem crédito de autoria lá): o que a API entrega, 4 passos, botão `mailto:`
  com o modelo e "Ver o modelo" + copiar. O painel `pages/publico.html` **não** tem mais a aba de API (retirada a pedido); ficou
  só a regra que esconde o botão "Filtros" do mapa fora da aba do mapa. Modelo do e-mail igual em `site-publico/index.html`,
  `IN_MODELO` de `js/integracoes.js` e `docs/api/README.md` — mudou num, muda nos três.

### Tabela: `produto_matriz_contribuicao`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `produto_id` | uuid FK | NOT NULL |
| `matriz_item_id` | uuid FK → `matriz_itens.id` | NOT NULL |
| `valor` | numeric NOT NULL | |
| `status` | text | `pendente \| confirmado \| ...` |
| `confirmado_por` | uuid FK | |

### Tabela: `matriz_itens`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK | |
| `produto_codigo` | text | |
| `produto_titulo` | text | |
| `indicador` | text | |
| `meta_numerica` | numeric | |
| `ativo` | boolean | |

### Tabela: `usuarios`
| Coluna | Tipo | Obs |
|--------|------|-----|
| `id` | uuid PK (= auth.uid()) | |
| `nome_completo` | text NOT NULL | |
| `email` | text NOT NULL | |
| `perfil` | `perfil_usuario` | |
| `ativo` | boolean | |

### Tabelas de Auditoria IA
```
auditoria_execucoes   — registro de cada rodada do auditor
auditoria_registros   — achados individuais (vinculados a execucao_id)
```
- `auditoria_registros.dominio`: `tdr_contrato | financeiro | produtos | viagens | matriz | qualidade_dados`
- `auditoria_registros.severidade`: `critico | alto | medio | baixo | info`
- `auditoria_registros.status`: `aberto | em_analise | resolvido | ignorado`

---

## Edge Functions Ativas

| Slug | Propósito | `verify_jwt` |
|------|-----------|-------------|
| `auditor-ia` | Auditoria automática (v30: fecha os achados antigos que não voltaram) em 6 domínios + agentes de orçamento (`fn_auditoria_orcamento`), patrimônio (`fn_auditoria_patrimonio`), acessos (`fn_auditoria_acessos`), documento do TDR (`fn_auditoria_tdr_documento`) e conferência dos produtos (`fn_auditoria_conferencia`) e leitura da entrega (`fn_auditoria_aderencia`) + supervisor Claude | ✅ |
| `chat-auditor` | Assistente da Auditoria (v6): conversa gravada em `ia_conversas`/`ia_mensagens` e limite por pessoa; só super_admin/coordenação; Claude com ferramentas **somente leitura** pelo cliente do usuário (RLS) — achados, saldo, extrato, contrato, TDR, execução direta, remanejamentos, produtos, viagens | ✅ |
| `analisar-tdr` | Análise IA de TDR submetido, lendo o texto da revisão vigente do documento (sem documento, o .docx); a fase sai de `fn_tdr_fase_agente` | ❌ |
| `corrigir-tdr` | Pede correções à IA e grava como **propostas pendentes** no documento do TDR (`fn_tdr_doc_propor_agente`); nunca altera o TDR | ❌ |
| `sugerir-correcoes-tdr` | Sugestões de melhoria de TDR | ❌ |
| `ler-tdr-documento` | Lê o documento anexado ao TDR (Word/PDF, sem CPF/CNPJ/e-mail/telefone) e propõe, com o trecho conferido, o texto das seções do modelo oficial; grava só em `tdr_doc_leituras` (a pessoa aplica por `fn_tdr_doc_aplicar_leitura`); só quem pediu a leitura | ✅ |
| `aderencia-produto` | Leitura da entrega contra o contrato e o TDR: `ficha` (IA propõe o que cada produto deve conter, do TDR + contrato), `parecer` (compara os arquivos da entrega com a ficha confirmada, trecho conferido no arquivo; só recomenda), `impressoes` (SHA-256 + MinHash) e `calibrar` (fila do teste com o histórico); permissões de `fn_aderencia_permissoes` | ✅ |
| `sugerir-conferencia` | Conferência da coordenação dos produtos: lê os arquivos da entrega (sem CPF/CNPJ/e-mail/telefone) e sugere indicadores da Matriz ou marcador de gênero + pessoas por sexo; só sugere, nada grava; só quem pode conferir a parte | ✅ |
| `traduzir-contrato` | Tradução de contrato PT→EN | ❌ |
| `enviar-email-tarefa` | E-mails do Painel de Tarefas (atribuição, prazo, comentário, subtarefa, revisão, reunião .ics, edital) chamados pela tela; `{acao:'drenar'}` (cron `tarefas-emails`) envia a fila `tarefa_email_fila` das tarefas criadas pelo sistema e os **comunicados** (um e-mail por destinatário, anexos e link de ciência); `comunicado_teste` manda só a quem pediu | ✅ |
| `enviar-email-viagem` | Notificação de viagem aprovada | ✅ |
| `enviar-email-produto` | Notificação de produto (entregue, aprovado, devolvido, pago) e envio à UNESCO com anexos; um envio por vez com nova tentativa; grava `produto_notif_log` com `detalhes` por destinatário; `reenviar_unesco:true` reenvia só à UNESCO | ✅ |
| `notificar-unesco-conclusao` | E-mail à UNESCO: conclusão do protocolo (realizado ou não realizado, com as devoluções) e, com `acao:'devolucao'`, o comprovante de devolução das diárias ou o pedido de reembolso da passagem (regra e trava no banco, `fn_viagem_dev_unesco_*`); `acao:'drenar_devolucoes'` (tela do viajante e cron `viagem-devolucao-emails`) envia sozinho os comprovantes de diárias pendentes | ✅ |
| `prestacao-publica` | Prestação de contas pública (sem auth) | ❌ |
| `dynamic-endpoint` | Endpoint genérico com roteamento | ✅ |
| `cron-prestacao` | Cron de prestação de contas | ✅ |
| `fetch-link-metadata` | Metadados de links externos | ✅ |
| `diag-expurgo` | Diagnóstico: remove do Storage as fotos e áudios da fila `diag_expurgo_arquivos` (cron diário) | ✅ |
| `cotacao-ptax` | Grava a PTAX de fechamento do BCB em `cotacoes_ptax` (cron em dias úteis; corpo `{inicio,fim}` para histórico) | ✅ |
| `conferir-nota-tecnica` | Lê o PDF da nota técnica da entrega (unpdf, sem IA) e confere as regras de aprovação (`nota_tecnica_conferencias`); gera o modelo da nota (.docx); reconfirma a senha de quem aprova (`entrega_aprovacao_senhas`) | ✅ |
| `assinar-remanejamento` | Reconfirma a senha e assina a cadeia de remanejamento (`fn_rem_assinar`), a do cancelamento de TDR (`acao:'assinar_cancelamento'` → `fn_tcan_assinar`) e a decisão do pedido de encerramento de contrato (`acao:'decidir_encerramento'` → `fn_encp_decidir`) e a decisão do protocolo de viagem (`acao:'decidir_viagem'` → `fn_viagem_decidir`) e a do pedido de acesso à API (`acao:'decidir_api'` → `fn_api_pedido_decidir`, só super_admin) e a confirmação da devolução de viagem não realizada (`acao:'confirmar_devolucao_viagem'` → `fn_viagem_devolucao_confirmar`, financeiro); envia/reenvia os e-mails das cadeias e os avisos de contrato travado/liberado (`{acao:'drenar'}` pelo cron) | ✅ |
| `publico-capa` | Capa (JPEG do bucket privado `acervo-capas`) de produto marcado como público no Acervo, para a Galeria do site público; só entrega o que `fn_publico_capa_caminho` libera (service_role), 404 no resto. O site chama com a chave anon no cabeçalho (`fetch` → blob) | ✅ |
| `publico-produto` | Documento (PDF do bucket privado de entregas) de produto marcado como público no Acervo, para o visualizador da Galeria do site público; só entrega o que `fn_publico_arquivo_caminho` libera (service_role), 404 no resto; `Content-Disposition` com nome genérico. Chamada com a chave anon no cabeçalho | ✅ |
| `tdr-fase` | Reconfirma a senha e muda a fase do TDR (`fn_tdr_mudar_fase`, só service_role): submeter, abrir avaliação, devolver (motivo ≥ 20), enviar à UNESCO, aprovar, registrar contratação; e corrige/anula rodada de licitação (`acao:'corrigir_licitacao'`/`'anular_licitacao'`, só super_admin); mesmo bloqueio por tentativas do remanejamento | ✅ |
| `patrimonio-termo` | Reconfirma a senha e aceita/recusa o termo de responsabilidade ou empréstimo do Patrimônio (`fn_pat_termo_decidir`) e aprova/devolve o pedido de baixa (`acao:'decidir_baixa'` → `fn_pat_baixa_decidir`) e assina o inventário pela comissão (`acao:'assinar_inventario'` → `fn_pat_inv_assinar`) e a devolução de bens por quem recebe de volta (`acao:'assinar_devolucao'` → `fn_pat_devolucao_assinar`), todos só service_role; mesmo bloqueio por tentativas do remanejamento | ✅ |
| `acesso-emails` | Envia a fila `acesso_notificacoes` (aviso de inatividade, entrada suspensa, entrada liberada, resumo dos suspensos para o super_admin); cron `acesso-emails` (15 min) | ✅ |
| `conta-acesso` | Sem login: pedido de nova senha (link de 24 h por e-mail) e de voltar a entrar (confirmação por e-mail); página do link (`info`, `definir_senha` sem repetir senha usada, `confirmar_retorno`); logado: `trocar_senha`. Resposta igual para todos nos pedidos sem login, com limite por origem (`fn_acesso_origem_registrar`, resumo HMAC do IP) | ✅ |
| `presenca-emails` | Lista de presença: roda `fn_presenca_rotina` e envia a fila `presenca_notificacoes` (link pessoal de cada convidado, 10 min depois do início da reunião); cron `presenca-emails` (a cada minuto, só com pendência) | ✅ |
| `senha-confirmar` | Confere a senha da pessoa logada no banco (`fn_senha_tentativa`, bloqueio de 5 erros/30 min) para as telas que pedem a senha antes de agir (pagamento, cancelar viagem, Atividades, TDRs); não abre sessão nova | ✅ |
| `mapa-confirmar` | Mapa Interativo: reconfirma a senha (bloqueio por tentativas do remanejamento) e emite a confirmação de uso único (`fn_mapa_confirmacao_emitir`) que as gravações do mapa consomem | ✅ |
| `siguc-dados` | Mapa Interativo: ponte de leitura para a API de dados ambientais do SIGUC (alertas DETER, focos, séries anuais, embargos, ASV); só usuário com o módulo Mapa; a chave fica em `integracao_chaves` | ✅ |
| `prodes-proxy` | PRODES (TerraBrasilis) no retângulo do imóvel CAR: devolve `{anual, historico}` do WFS geral `prodes-amazon-nb:*` (o endereço `prodes-amazonia-nb` responde 404); só usuário logado | ✅ |
| `api-dados` | API somente leitura de números agregados para painel HTML/BI (`/v1/resumo`, `/v1/atividades`, `/v1/matriz`, JSON ou CSV); autentica pela chave `dima_…` de `api_clientes` | ❌ |

---

## RLS — Perfis e Permissões

| Módulo | Permissão mínima |
|--------|-----------------|
| Auditoria IA | `super_admin`, `coordenacao` |
| Contratos (editar) | `super_admin`, `coordenacao` |
| TDRs (aprovar) | `super_admin`, `coordenacao` |
| Financeiro (editar) | `super_admin`, `coordenacao`, `financeiro` |
| Visualização geral | todos os perfis ativos |

---

## Privacidade e LGPD (⚠️ ler antes de mexer em RLS, grants ou dado pessoal)

### Superfície anônima — allowlist fechada

O papel `anon` usa a chave embarcada em `js/config.js`, que é **pública**. Desde
`20260727_lgpd_c0_01`, o `anon` tem acesso a **exatamente 3 tabelas**, somente
leitura, nenhuma com dado pessoal:

| Tabela | Por quê |
|--------|---------|
| `configuracoes_sistema` | branding do projeto (`publico.html`, `index.html`) |
| `geometria_fotos` | fotos das geometrias do mapa público |
| `trilha_metadata` | vídeos de trilhas do mapa público |

**Regras invioláveis:**
- **Nunca** conceder `GRANT` ao `anon` para expor dado no portal público. Use uma
  função `SECURITY DEFINER` (padrão `fn_publico_*`) que devolve só o necessário.
- `ALTER DEFAULT PRIVILEGES` já revoga tudo do `anon` — tabelas novas nascem
  fechadas. Não desfazer.
- Policy `TO public` inclui o `anon`. Ao criar policy para usuário logado,
  escrever sempre `TO authenticated`.

### Funções que o `anon` executa — também allowlist (migração `20261011_seg_funcoes_publicas`)

Função nova nasce com EXECUTE para `PUBLIC` (o `ALTER DEFAULT PRIVILEGES` só fecha tabelas) — e a chave pública chama
qualquer função por `/rest/v1/rpc`. Por isso:
- Toda função SECURITY DEFINER nova: `revoke execute on function … from public, anon;` + `grant … to authenticated`.
- `anon` só executa as `fn_publico_*` e as funções-predicado que respondem sobre quem chama (`fn_perfil_atual`,
  `tem_permissao`, `fn_pode_ver_tarefa`, `fn_tarefa_pode_*`). Conferir com o painel de segurança
  (`anon_security_definer_function_executable`) depois de cada migração.
- **NULL não barra**: `if perfil <> 'x'`, `if not (a = uid or b = uid)` com campo vazio dão NULL e o `if` deixa passar.
  Use `not exists (…)`, `is distinct from` ou `coalesce(…, false)`. Foi assim que `apagar_tdr` (sem login) e
  `fn_registrar_acao_tdr` (técnico sem vínculo) ficaram abertos.
- `fn_registrar_acao_tdr` usa sempre `auth.uid()` (o `p_usuario_id` é ignorado), exige ver o TDR e só muda a fase com a
  regra de `tdrs_update`; `tdr_acoes` só aceita linha em nome de quem grava. `fn_audit_log` e `fn_verificar_senha` não
  são executáveis por cliente nenhum.

### Limite de tentativas de senha e captcha (12/12/2026 — ⚠️ ler antes de mexer em login ou em confirmação por senha)
- **Confirmação por senha dentro da plataforma** (assinaturas, fase do TDR, Patrimônio, Mapa, nota técnica, trocar senha, pagamento,
  cancelar viagem, Atividades, TDRs) = conferida **no banco** por `fn_senha_tentativa(usuario, senha, origem)` (migração
  `20261224_seg_senha_tentativa`, só service_role): trava por pessoa (`pg_advisory_xact_lock`), compara com o bcrypt de `auth.users`
  (o pgcrypto só calcula com o prefixo `$2a$` — `$2b$` cai em outro algoritmo) e grava em `rem_tentativas_senha` (`origem`). Bloqueio igual
  ao de sempre: 5 erros em 30 min ⇒ 30 min. Edge Functions usam `_shared/senha.ts` (`conferirSenhaComBloqueio`; sem a migração, cai no
  caminho antigo de login no Auth); telas usam **`dimaConfirmarSenha(senha, origem)`** (`js/config.js` → Edge Function `senha-confirmar`).
  **Nunca** `signInWithPassword` para conferir senha numa tela nem `grant_type=password` numa Edge Function nova. Testes:
  `supabase/tests/seguranca/rodar.sh` (inclui 20 tentativas simultâneas ⇒ 5 gravadas) e `node tests/senha-confirmar/conferir.js`.
- **Login** (entrada, app de campo, Pulso) vai direto do navegador ao Supabase Auth: o plano Pro **não** permite limite por conta ali
  (o gancho de verificação de senha é só Team/Enterprise). A proteção é o limite **por IP** do Supabase (Authentication › Rate Limits) +
  **captcha Cloudflare Turnstile** (gratuito): `js/captcha.js` (`DimaCaptcha.montar/token`), **desligado enquanto `SITEKEY` estiver vazio**
  (nada é carregado da Cloudflare). Ordem para ligar: preencher `SITEKEY` + carimbo + `VERSAO` do `diagnostico-sw.js` ⇒ deploy ⇒ só então
  ligar o captcha no Supabase com a chave secreta. Para desligar, o inverso. Login novo em qualquer tela = pedir `DimaCaptcha.token()` e
  mandar `options.captchaToken`, senão para de funcionar quando o captcha estiver ligado. Teste: `node tests/captcha/conferir.js`.
- **Pedidos sem login de nova senha / voltar a entrar = limite por ORIGEM** (achado C21, migração `20261225_seg_pedidos_por_origem` +
  `_ropa_sql_editor`): o teto geral de 100 links/hora (que deixava qualquer um travar a recuperação de senha de todos) saiu. A `conta-acesso`
  chama `fn_acesso_origem_registrar(resumo, fonte, ação)` (só service_role, trava por origem) **antes** de `fn_senha_pedir`/`fn_retorno_pedir`;
  recusado ⇒ a **mesma** resposta de sempre, sem e-mail. Origem = **`cf-connecting-ip`** (a Cloudflare grava, o cliente não forja); o
  `x-forwarded-for` do Supabase guarda em 1º o valor que o cliente mandou (forjável) e só é usado sem o da Cloudflare (`fonte='xff'`, o Auditor
  avisa). IPv6 conta o /64. **O IP nunca vai ao banco**: só o HMAC-SHA-256 (`_shared/origem.ts`, chave = segredo do servidor; SHA-256 puro de IPv4
  se desfaz testando os 4 bilhões de endereços) em `acesso_pedidos_origem` (sem policy nem grant; resumo vira NULL em 24 h por
  `fn_acesso_origem_retencao`, cron `acesso-origem-retencao` de hora em hora; linha com mais de 30 dias é reaproveitada, nada se apaga; ROPA
  TRAT-007). Limites em `acesso_regras`: `pedidos_origem_hora` (10) e **disjuntor** `disjuntor_hora` (300/h nos pedidos aceitos e nos links
  emitidos), que avisa os super_admins no sino (uma vez por hora, `acesso_disjuntor_acionamentos`) e o Auditor (`fn_auditoria_acessos`: disjuntor =
  alto, origem acima do limite = médio, origem sem `cf-connecting-ip` = info). O limite de 3 por conta/hora continua. Testes: `supabase/tests/seguranca/rodar.sh`
  (30 pedidos simultâneos da mesma origem ⇒ 10 aceitos) e `node tests/conta-acesso-origem/conferir.js`. Outra rota pública com e-mail ou custo:
  mesmo padrão (`_shared/origem.ts` + função de registro), nunca teto geral que silencia.
- **IP de quem assina/aprova** (`p_ip` de `assinar-remanejamento`, `patrimonio-termo`, `entrega_aprovacao_senhas` da `conferir-nota-tecnica`) = **`ipDoPedido(req.headers)`** de `_shared/origem.ts`: `cf-connecting-ip` validado, IP **completo** (o /64 de `origemDoPedido` é só para limite); sem ele, o 1º do `x-forwarded-for` como antes; não sendo IP, grava NULL. Nunca ler `x-forwarded-for` direto numa Edge Function. Teste: `node tests/conta-acesso-origem/conferir.js`.

### Responsáveis da atividade e avisos do sino (migração `20261026_seg_responsaveis_avisos` + `_sql_editor`)
- `atividade_responsaveis`: incluir/alterar só super_admin/coordenação ativos (`fn_perfil_atual()`); remoção física só
  super_admin (a tela remove com `ativo=false`). Antes qualquer logado se fazia responsável e ganhava avaliar produto e
  assinar a etapa 2 do remanejamento.
- `notificacoes`: o cliente só grava/altera aviso **para si** (`usuario_id = auth.uid()`, `TO authenticated`). Aviso para
  outra pessoa nasce no banco: trigger/função SECURITY DEFINER (com `revoke execute … from public, anon, authenticated` se
  for de trigger) ou RPC que monta o texto e confere a situação, como `fn_viagem_avisar(protocolo, 'prestacao'|'realizado')`.
  Nunca `db.from('notificacoes').insert` para outro usuário na tela; Edge Function com service_role pode.

### Policies permissivas somam-se por OR

Uma policy `USING (true)` **anula** todas as outras policies restritivas da mesma
tabela e comando. Foi assim que `usuarios_update` permitiu que qualquer
autenticado se promovesse a `super_admin`. Ao adicionar policy, verificar se já
não existe uma sem predicado:

```sql
select tablename, policyname, cmd, roles::text, qual
from pg_policies where schemaname='public' and qual = 'true';
```

`public.usuarios` ainda tem `usuarios_select USING (true)` — mantida
deliberadamente porque 6 pontos do frontend fazem `select('*')` para montar
listas de responsáveis. Substituir por view de diretório está previsto (Camada 1).

### Dado pessoal por tabela

| Tabela | Dado pessoal | Cuidado |
|--------|--------------|---------|
| `beneficiarios` | nome, CPF, nascimento, passaporte | identidade lê quem opera Viagens (`super_admin/coordenacao/financeiro/tecnico`); escrita só `super_admin/coordenacao` |
| `beneficiario_dados_bancarios` | **dados bancários** (banco/agência/conta/PIX/IBAN) | tabela separada 1:1 com `beneficiarios.id`. Leitura e escrita só `super_admin/coordenacao` — ver abaixo |
| `fornecedores` | CPF/CNPJ, endereço, e-mail, telefone | PF é dado pessoal. Linha legível só por super_admin/coordenação/financeiro, acesso extra `fornecedores`/`financeiro`/`contratos`/`relatorios_fornecedores`, ou quem enxerga contrato, TDR, lançamento, tarefa ou subtarefa ligados a ele (`forn_select_all`, migração `20261010_seg_fornecedores_leitura`). Lista de escolha para todos = `fn_fornecedores_diretorio()` (id, nome, tipo, ativo, `tem_email`) — nunca `from('fornecedores')` em tela aberta a todos |
| `fornecedor_dados_bancarios` | **dados bancários** (banco/agência/conta/tipo/PIX) | 1:1 com `fornecedores.id`; leitura e escrita só `super_admin/coordenacao/financeiro`; auditoria redigida. As colunas antigas de `fornecedores` ficam vazias e o trigger `trg_fornecedor_sem_banco` recusa gravar nelas |
| `viagem_viajantes` | CPF, e-mail, cartões de embarque | `viaj_sel` (`auth.uid() is not null`) anula a policy restritiva |
| `car_dados_locais` | nome de proprietário rural (53.594 linhas) | CPF **removido** — ver abaixo |
| `usuarios` | e-mail, telefone | `perfil`/`ativo` protegidos por trigger |
| `audit_log` | IP, user-agent, snapshots jsonb | **ativo** desde `20260727_lgpd_c2_02` — ver "Trilha de auditoria" |

### `car_dados_locais.cpf_cnpj` foi removida

A coluna não existe mais. Use **`cpf_cnpj_mascara`** (text), que guarda só os 2
últimos dígitos (`***.***.***-89`) de forma irreversível. Copropriedades trazem
vários documentos separados por vírgula. Em qualquer reimportação do SICAR,
passar o valor por `fn_mascara_doc(text)` antes de gravar — **nunca** persistir
CPF do CAR em texto puro.

Não há mascaramento no cliente: `_mascaraCpfCnpj()` foi removida de `mapa.html`.
Exiba `cpf_cnpj_mascara` diretamente.

### Dados bancários de beneficiários — tabela separada

`beneficiario_dados_bancarios` guarda banco/agência/conta/tipo_conta/PIX/IBAN,
1:1 com `beneficiarios.id`. RLS é *row-level*, não *column-level* — por isso o
dado financeiro saiu de `beneficiarios` para uma tabela própria, restrita a
`super_admin`/`coordenacao`. **Nunca** devolver esses campos numa consulta que
misture perfis (ex.: `select('*')` em `beneficiarios` sem o join condicional).
Em `pages/viagens.html`, `carregarBenef()` faz o join manualmente e mescla —
os campos só populam se a policy permitir a leitura. `salvarBenef()` grava com
`upsert(..., {onConflict:'beneficiario_id'})`.

### Trilha de auditoria (`audit_log`)

Ativa desde `20260727_lgpd_c2_02` via trigger genérica `fn_trg_audit()`, ligada
em `usuarios`, `beneficiarios`, `fornecedores`, `viagem_viajantes` e
`beneficiario_dados_bancarios` — e, pelo razão orçamentário, em `atividades` (rem_00),
`contratos` e `rem_cargo_titulares` (rem_10). Só grava o que mudou (ignora `UPDATE` sem
alteração real), e ignora `atualizado_em`, `ultimo_acesso_em` e `ultimo_acesso_app_em` como campos de
diferença (migração `20261215_disk_io_acesso_auditoria`: UPDATE que só mexe no último acesso não grava linha). Leitura
restrita a `super_admin`/`coordenacao` (policy `audit_select_admin`); não há
`UPDATE`/`DELETE` — a trilha é imutável por ausência de policy, não por RULE.

**Último acesso = no máximo uma gravação por hora** (Disk IO, 06/12/2026: 9.410 UPDATEs em `usuarios` para 40 pessoas):
`carregarUsuario()` (`js/config.js`) só grava `ultimo_acesso_em` se estiver vazio ou com mais de 1 hora; `fn_registrar_acesso('app')`
idem com `ultimo_acesso_app_em`. A inatividade de 15 dias (`fn_acesso_rotina`) não precisa de mais precisão. Nunca voltar a gravar
o último acesso a cada página. Rotina do cron que chama Edge Function por `net.http_post` leva `timeout_milliseconds := 60000`
(o padrão de 5 s registra erro falso de timeout enquanto o SMTP envia); rotina nova, idem.

`beneficiario_dados_bancarios` audita em modo **redigido** — a trigger recebe o
argumento `'redigir'` e grava `[redigido]` no lugar de cada valor (via
`fn_redigir_jsonb`). Sabe-se *que* o PIX mudou e *quem* mudou, nunca o valor
antigo nem o novo. Ao adicionar auditoria em nova tabela com dado financeiro,
usar o mesmo padrão — nunca logar valor bancário em claro.

### Redação de CPF antes do envio à Anthropic

`analisar-tdr` e `sugerir-correcoes-tdr` leem o `.docx` do TDR e mandam o texto
extraído para o Claude. TDRs de PF costumam trazer o CPF do consultor no corpo
do arquivo. Ambas as functions passam `conteudoDoc` por `redigirDadosPessoais()`
(regex de CPF/CNPJ, formatado e não formatado) antes de montar o prompt — o
dado nunca chega à Anthropic. `corrigir-tdr` não lê o documento, não precisa do
filtro. Ao criar uma nova function que leia `arquivo_url` de TDR, replicar o
mesmo helper antes de montar qualquer prompt.

### Base legal do projeto

SEMA/AC é a **controladora**; a plataforma trata dado pessoal com fundamento no
art. 7º, III (execução de políticas públicas) e art. 7º, V (execução de contrato,
para fornecedores e consultores PF) — **não em consentimento**. Não construir
fluxo que dependa de consentimento revogável para dado necessário à prestação de
contas do projeto.

### Storage — buckets privados e URLs assinadas

| Bucket | Visibilidade | Conteúdo |
|--------|--------------|----------|
| `tdrs-arquivos` | 🔒 privado | TDRs (dados de consultores PF) |
| `contratos-docs` | 🔒 privado | contratos (`contratos/<id>/`) e termos de encerramento (`encerramentos/<id>/`). Ler = quem vê o contrato; enviar/trocar = super_admin/coordenação/financeiro (encerramentos: super_admin/coordenação); remover = super_admin; termo nunca troca nem sai (`20261012_contratos_docs_storage` + `_sql_editor`, `fn_contrato_id_do_path`) |
| `financeiro-docs` | 🔒 privado | NFs, comprovantes bancários |
| `entregas-docs` | 🔒 privado | documentos de entrega (`produtos/<produto_id>/…`). Ler = quem vê o produto; enviar/trocar = quem registra entrega (`fn_entregas_docs_pode_enviar`) ou coordenação/financeiro (`20261026_produto_entrega_fornecedor_sql_editor`) |
| `viagens-arquivos` | 🔒 privado | cartões de embarque (nome, CPF, itinerário) |
| `produtos-evidencias` | 🔒 privado | evidências de produtos |
| `plataforma-assets` | 🌐 público | logos institucionais (usados em e-mails) |
| `pontos-mapa` | 🌐 público | fotos exibidas em `publico.html` |
| `avatares` | 🌐 público | foto de perfil (caminho por uuid) |
| `diagnostico-fotos` | 🔒 privado | fotos de moradia/entorno do Diagnóstico (identificação — consultor não vê) |
| `diagnostico-audios` | 🔒 privado | gravações de voz das respostas abertas do Diagnóstico (identificação — consultor não ouve) |
| `tarefas-anexos` | 🔒 privado | anexos do Painel de Tarefas (caminho `<tarefa_id>/<arquivo>`) |
| `patrimonio-docs` | 🔒 privado | NF da incorporação (`incorporacoes/<id>/`) e fotos/laudos do bem (`bens/<bem_id>/`). Ler = `fn_pat_pode_ver`; enviar = `fn_pat_pode_gerir`; sem troca nem remoção pelo cliente |

**As tabelas continuam guardando a URL no formato `/object/public/<bucket>/<path>`.**
Isso é intencional: a string é apenas **portadora do caminho**, não um link
acessível. Não migrar esses valores. `getPublicUrl()` no upload segue correto.

**Toda leitura precisa ser assinada.** Helpers globais em `js/config.js`:

| Helper | Uso |
|--------|-----|
| `<a href="#" data-arquivo="${esc(url)}">` | link/botão — delegação global, funciona com HTML injetado |
| `<img data-arquivo-src="${esc(url)}">` | imagem — chamar `assinarImagens(container)` após injetar |
| `await abrirDoc(url)` | abrir em nova aba via JS |
| `await urlAssinada(url)` | obter a URL assinada (ex.: antes de `fetch`) |

- ⚠️ **Nunca** usar `href="${url}"` direto nem `window.open(url)` para bucket
  privado — retorna 400. Use os helpers.
- `abrirDoc()` abre a janela **antes** do `await` de propósito: abrir depois de
  um `await` é bloqueado como popup.
- Bucket privado novo **entra em `BUCKETS_PRIVADOS`** (`js/config.js`), senão o link abre sem assinatura e o Supabase responde "Bucket not found".
- Não criar novo signer ad-hoc: as 8 implementações duplicadas que existiam
  foram consolidadas nesses helpers.

**Nas Edge Functions**, baixar com `supabase.storage.from(b).download(p)` usando
o client **service_role** — `fetch()` na URL pública retorna 400. Já aplicado em
`analisar-tdr`, `sugerir-correcoes-tdr` e `enviar-email-produto`. O fluxo sem
login de `prestacao-publica` usa `createSignedUploadUrl` e não foi afetado.

### Pendências conhecidas (Camadas 3–4, ainda não implementadas)

Dados bancários de `beneficiarios` sem criptografia em repouso (estão
segregados e com RLS restrita, mas em texto puro). Sem redação de CPF nos
demais campos de texto livre do TDR (`objeto_pt`, `escopo_pt` etc. — hoje só o
conteúdo extraído do `.docx` é redigido). Nenhum documento produzido — Política
de Privacidade, Termos de Uso, ROPA, RIPD e designação do Encarregado. Sem
tratamento formal de transferência internacional (art. 33) para os operadores
Supabase/Anthropic/Vercel/Google.

---

## Armadilhas Conhecidas (erros passados)

1. `contratos.atividades` **não existe** — use `contratos.atividade_id` (uuid FK)
2. `contratos.valor_brl` **não existe** — use `contratos.valor_total_brl`
3. `fornecedores.nome_razao_social` **não existe** — use `fornecedores.nome`
4. `fornecedores.codigo` **não existe** — use `fornecedores.codigo_interno`
5. `fornecedores.status_homologacao` **não existe**
6. `viagem_protocolos.destino` **não existe** — use `destino_principal`
7. `viagem_protocolos.data_fim` / `data_inicio` **não existem** — use `dt_retorno` / `dt_saida`
8. `viagem_protocolos.motivo` **não existe** — use `objetivo`
9. `produtos_entregas` **não existe** — use `contratos_produtos`
10. TDR único status aprovado = `'aprovado'` (não `'aprovado_coordenacao'` nem `'aprovado_diretoria'`)
11. Modal HTML deve ficar **fora do `#app`** para evitar z-index conflito com sidebar
12. Sempre fechar `gerarLayout()` com `+ '</div></div></div>'`
13. `tdr_acoes` tem RULE `tdr_acoes_no_delete` (log de auditoria imutável, `ON DELETE DO INSTEAD NOTHING`). Um `DELETE FROM tdrs` direto falha com "referential integrity query... gave unexpected result" por causa disso. Exclusão de TDR **deve** usar a função RPC `apagar_tdr(p_tdr_id uuid)` (restrita a `super_admin`), que desabilita a regra internamente, apaga registros filhos e reabilita a regra — nunca apagar `tdrs`/`tdr_acoes` manualmente via client.
14. **Liberação de saldo/economia**: NÃO criar tabela nova. `contrato_encerramentos` + `vw_saldo_atividade` já são o mecanismo único (ver seção "Saldo por atividade e liberação de economia"). Comprometido = valor **planejado** do TDR (+ excedente de contrato acima do TDR), não o do contrato; economia é liberada via `fn_liberar_economia_tdr` (tipo `economia_contratacao`). Qualquer novo cálculo de saldo deve espelhar `vw_saldo_atividade`, senão dashboard e relatório divergem.
15. `car_dados_locais.cpf_cnpj` **não existe mais** — use `cpf_cnpj_mascara` (ver seção "Privacidade e LGPD")
16. `_mascaraCpfCnpj()` **não existe mais** em `mapa.html` — o dado já vem mascarado do banco
17. **Nunca** conceder `GRANT` ao papel `anon`. Para expor dado no portal público, criar função `SECURITY DEFINER` no padrão `fn_publico_*`
18. Policy com `USING (true)` **anula** as policies restritivas da mesma tabela/comando (somam-se por OR). Ao criar policy para usuário logado, usar sempre `TO authenticated`, nunca `TO public` — `public` inclui o `anon`
19. Buckets de documentos são **privados** — `href="${url}"` e `window.open(url)` retornam 400. Use `data-arquivo` / `abrirDoc()` / `urlAssinada()` (ver seção "Storage")
20. Em Edge Function, ler arquivo com `storage.download()` via service_role — `fetch()` na URL pública falha
21. `beneficiarios.banco/agencia/conta/tipo_conta/pix/iban` **não existem mais** — use `beneficiario_dados_bancarios` (FK `beneficiario_id`), acesso restrito a `super_admin`/`coordenacao`
22. Ao ler `beneficiarios` para exibir em tela, lembrar que a policy de SELECT mudou de "qualquer autenticado" para `super_admin/coordenacao/financeiro/tecnico` — perfis fora dessa lista recebem lista vazia, não erro
23. `atividades.orcamento_usd` **não se altera direto** (nem por super_admin) — é cache do razão `orcamento_fontes`. Ver "Razão orçamentário e remanejamento"
24. Nenhuma view de saldo pode ter GRANT de escrita: view simples com dono postgres é auto-atualizável e ignora RLS
25. `cotacoes_usd` (AwesomeAPI, colunas `cotacao`/`data_ref`) **≠** `cotacoes_ptax` (PTAX oficial, `ptax_venda`/`data`). Antes de criar tabela, conferir se o nome já existe — `create table if not exists` pula em silêncio e os GRANT/trigger seguintes caem na tabela antiga
26. Assinatura de remanejamento **só** pela Edge Function `assinar-remanejamento` (senha reconfirmada no servidor). `fn_rem_assinar` é service_role-only — não expor a `authenticated`
27. Saldo livre de atividade para decidir trava = `fn_cob_livre()` (com sinal). `vw_orcamento_atividade.remanejavel_usd` é Σ de fontes livres e **nunca fica negativo** — não serve para comparar déficit
28. `fornecedores.banco/agencia/conta/tipo_conta/pix` **estão sempre vazias** — use `fornecedor_dados_bancarios` (FK `fornecedor_id`); `pages/fornecedores.html` mescla na leitura e grava com `upsert(..., {onConflict:'fornecedor_id'})`
29. Conta desativada não lê nada por perfil (`fn_perfil_atual()` devolve NULL) e não entra (banida no Auth). Não reativar por UPDATE de `auth.users`: mudar `usuarios.ativo` já desbane
30. Lista de fornecedores para escolher (tela aberta a todos) = `db.rpc('fn_fornecedores_diretorio')`; `from('fornecedores')` só devolve os fornecedores que a pessoa já enxerga por contrato/TDR/lançamento/tarefa
31. Função SECURITY DEFINER nova sem `revoke … from public, anon` fica aberta à chave pública; teste de permissão com `<>`/`not (… or …)` sobre valor que pode ser NULL deixa passar — ver "Funções que o `anon` executa"
32. Usuário que é fornecedor de um contrato (`fornecedor_usuarios`) **não** avalia nem edita produto desse contrato, mesmo sendo coordenação ou super_admin — use `fn_pode_avaliar_contrato`/`fn_pode_registrar_entrega`, nunca checar só perfil ou responsável

---

## Variáveis de Ambiente (Edge Functions)

```
SUPABASE_URL                — injetado automaticamente
SUPABASE_ANON_KEY           — injetado automaticamente
SUPABASE_SERVICE_ROLE_KEY   — injetado automaticamente
ANTHROPIC_API_KEY           — configurado nos secrets do projeto
```
