# Relatório de Gestão 2026 — proposta (execução do projeto + dados do SIGUC)

Proposta de 30/11/2026. Serve de base para encaixar no modelo (template) da diretoria depois:
a **estrutura de seções** abaixo é o que muda de lugar; a **fonte de cada número** não muda.

---

## 1. O que já existe e pode ser reaproveitado

### No DIMA (execução do projeto)
| Tema | Fonte única (não recalcular) | Relatório que já existe |
|------|------------------------------|-------------------------|
| Orçamento, comprometido, pago, saldo | `vw_saldo_atividade` (US$), `vw_orcamento_atividade` | F1, F5, A1, A4 |
| Números agregados prontos | `fn_api_resumo`, `fn_api_atividades`, `fn_api_matriz` (API de dados) | — |
| Ritmo de execução (pago × prazo) | `execucao_financeira.dt_pagamento` + `projeto_data_acordo/fim` | Visão Geral › Financiadores |
| Remanejamentos, cancelamentos, liberações | `remanejamentos`, `tdr_cancelamentos`, `contrato_encerramentos` | Or1–Or4 |
| TDRs e licitações | `tdrs`, `tdr_licitacao_rodadas` | T1–T5 |
| Contratos e produtos entregues | `contratos`, `contratos_produtos`, conferência | C1–C5, P1–P5, G3 |
| Matriz de resultados, ODS, metas KM | `vw_matriz_progresso`, `atividade_matriz` | M1, M2, M4 |
| Gênero e cor ou raça | `fn_rel_conferencias`, presença (`fn_presenca_exportar` › resumos) | G1, G2 |
| CAR analisados pelo projeto | `vw_car_analises_contagem` | — (Mapa) |
| Viagens / execução direta | `vw_viagens_execucao`, `vw_tdr_execucao_direta` | Vi1–Vi5 |
| Patrimônio | `fn_pat_posicao(data)` | Pt1–Pt8 |
| Diagnóstico socioambiental | `vw_diag_indicadores` / `fn_diag_agregados` (supressão < 5) | mesa do Diagnóstico |

### Do SIGUC (pela Edge Function `siguc-dados`, só leitura)
| Rota | O que dá | Serve para o anual? |
|------|----------|---------------------|
| `/v1/resumo-anual` | focos por ano e área PRODES por ano (Acre) | **Sim** — série 2001→2026 |
| `/v1/focos-ano?ano=` | série diária da temporada de fogo (1º/jul–4/nov) | **Sim** — curva 2026 × anos anteriores |
| `/v1/alertas?dias=` | alertas DETER (até 90 dias) | Só o último trimestre |
| `/v1/focos?dias=` | focos FIRMS/BDQueimadas (até 30 dias) | Só o último mês |
| `/v1/focos-poligono` (POST) | focos dentro de uma área | Sim, por APA/UC (uma chamada por área) |
| `/v1/embargos`, `/v1/asv` | embargos IBAMA/IMAC e ASV num retângulo | Parcial (sem filtro por ano) |
| `/v1/coletas` | última coleta de cada fonte | Sim — nota de qualidade do dado |

**Lacuna:** não há rota que dê o **acumulado do ano** de DETER, embargos e ASV, nem recorte **por UC/APA**.
As rotas de hoje foram feitas para o mapa (janela curta, pontos individuais).

---

## 2. Proposta de estrutura do relatório

Seções numeradas para facilitar o encaixe no template. Cada uma diz de onde vem o dado.

**1. Apresentação** — texto livre (diretoria). Identificação do projeto de `configuracoes_sistema`
(nunca número fixo: o projeto tem 218BRA2001 e 218BRA2002).

**2. Resumo executivo (1 página)** — 6 a 8 números com uma frase de leitura cada:
orçamento vigente, pago no ano, % pago × % do prazo, contratos vigentes, produtos aprovados em 2026,
% médio das metas da Matriz, CAR analisados (imóveis únicos), focos de calor no Acre em 2026 × média.

**3. Execução física e financeira** (DIMA)
- 3.1 Orçamento por resultado (R1–R4 por `atividades.resultado_id`, nunca pelo código).
- 3.2 Pago no ano por mês + ritmo de execução (mesma conta da Visão Geral).
- 3.3 Movimentações do orçamento em 2026: remanejamentos efetivados, TDRs cancelados, economias e encerramentos liberados.
- 3.4 Contratações: TDRs por fase, licitações (desertas/fracassadas), contratos firmados e encerrados no ano.

**4. Resultados e entregas** (DIMA)
- 4.1 Produtos aprovados em 2026 por resultado e atividade (com a conferência da coordenação).
- 4.2 Matriz: indicadores atingidos / em andamento / sem registro; contribuição do ano.
- 4.3 Alinhamento ODS e metas Kunming-Montreal (contagem de indicadores ligados).
- 4.4 Público alcançado: pessoas por sexo e cor ou raça (G2 + listas de presença), só totais.
- 4.5 Destaques de entregas (texto da Linha do Tempo pública, `linha_tempo_eventos`).

**5. Contexto territorial e ambiental — Acre 2026** (SIGUC)
- 5.1 Desmatamento: PRODES 2026 × série histórica (área em ha, variação sobre 2025 e sobre a média de 5 anos).
- 5.2 Alertas DETER no ano: total, área, por mês, dentro × fora de UC, UCs mais atingidas. *(precisa da rota nova)*
- 5.3 Focos de calor: total do ano, curva da temporada 2026 × anos anteriores, por mês, dentro × fora de UC.
- 5.4 Nas áreas de atuação do projeto (APA São Francisco, APA Lago do Amapá e demais UCs): focos e alertas
  dentro de cada uma (`/v1/focos-poligono` hoje; rota nova depois).
- 5.5 Instrumentos de comando e controle: embargos e ASV emitidos no ano. *(precisa da rota nova)*
- 5.6 Nota sobre os dados: fontes (INPE/TerraBrasilis, NASA FIRMS, BDQueimadas, IBAMA/IMAC, SINAFLOR),
  data da última coleta (`/v1/coletas`) e o caráter preliminar do PRODES do ano.

> ⚠ Redação: os números do SIGUC são **contexto**, não resultado do projeto. Não pôr no mesmo quadro que as
> metas da Matriz nem sugerir causa ("o projeto reduziu o desmatamento") sem estudo que sustente.

**6. Ações do projeto no território** (DIMA, ponte entre 4 e 5)
- CAR analisados (imóveis únicos, por situação: RAT, notificação, cancelamento).
- Diagnóstico socioambiental: entrevistas por APA/setor, indicadores agregados (supressão < 5).
- Capacitações e reuniões (listas de presença: nº de eventos, pessoas, recortes).

**7. Gestão e governança** — auditoria IA (achados abertos × resolvidos no ano), patrimônio (bens, valor
contábil em 31/12), equipe (Pulso, só agregados), prestação de contas de viagens.

**8. Desafios, riscos e próximos passos** — texto livre, com apoio de M4 (indicadores abaixo da meta),
T3 (aprovados sem contrato) e déficits de orçamento.

**Anexos** — tabelas completas (A5 por atividade, F5, M1) e a lista de fontes.

---

## 3. Como implementar

### Etapa 1 — SIGUC: uma rota de resumo por período (no repositório do SIGUC)
`GET /v1/resumo-periodo?ini=2026-01-01&fim=2026-12-31` devolvendo só **agregados**:
```json
{
  "periodo": {"ini": "...", "fim": "..."},
  "deter":    {"total": 0, "area_ha": 0, "por_mes": [...], "por_classe": [...], "dentro_uc": {...}, "por_uc": [...]},
  "focos":    {"total": 0, "por_mes": [...], "por_fonte": [...], "dentro_uc": {...}, "por_uc": [...]},
  "embargos": {"total": 0, "area_ha": 0, "por_orgao": [...]},
  "asv":      {"total": 0, "area_ha": 0},
  "prodes":   {"ano": 2026, "area_ha": 0, "preliminar": true},
  "coletas":  {...}
}
```
Calculado no banco do SIGUC (que já tem PostGIS e o limite das UCs), com a mesma chave de API do DIMA.
Sem ponto individual, sem nome de autuado: o relatório não precisa disso.

### Etapa 2 — DIMA: liberar a rota para relatórios
- Acrescentar `/v1/resumo-periodo` em `ROTAS` de `supabase/functions/siguc-dados/index.ts`.
- Hoje a função só aceita quem tem o módulo **Mapa**. Para o relatório: aceitar também o módulo
  **Relatórios** (`fn_usuario_modulo(uid, 'relatorios')`) **só** nas rotas de resumo
  (`resumo-anual`, `focos-ano`, `resumo-periodo`, `coletas`).

### Etapa 3 — DIMA: função de dados do relatório
`fn_rel_gestao(p_ini date, p_fim date)` (SECURITY DEFINER, super_admin/coordenação ou `relatorios_gestao`)
devolvendo um jsonb com as seções 2, 3, 4, 6 e 7 — lendo **só** as fontes da tabela 1 (sem conta nova de
saldo). Testes em `supabase/tests/relatorios/gestao.sql`.

### Etapa 4 — DIMA: fotografia (congelar o relatório)
Dados do SIGUC e do DIMA mudam depois da data. Para o relatório entregue à diretoria ser reproduzível:
tabela `relatorio_gestao_edicoes` (ano, data de corte, jsonb DIMA, jsonb SIGUC, textos livres, SHA-256,
quem gerou), só inclusão. Gerar = nova edição; a tela abre a edição escolhida, não recalcula.
Os textos livres (apresentação, destaques, desafios) ficam por seção e por edição.

### Etapa 5 — Tela e saída
- Novo grupo **Gestão** na aba Relatórios (permissão `relatorios_gestao`), relatório **RG1 "Relatório de Gestão"**
  com filtros ano / data de corte / seções a incluir. Folha pelo padrão único **FolhaA4** (`wrapDoc`).
- Gráficos como SVG próprio (como a Visão Geral), cor só por token — imprimem bem e não viram imagem.
- **Exportar para Word** (para colar no template): cada seção num controle de conteúdo `dima:rg.<seção>`,
  como já é feito no TDR (`js/tdr-docx.js`). Assim, quando o template chegar, basta mapear as etiquetas.

### Ordem sugerida
1. Etapa 3 + 5 só com DIMA (já dá o relatório de execução).
2. Seção 5 com o que a API já dá (`resumo-anual`, `focos-ano`, `focos-poligono` por APA, `coletas`).
3. Rota nova no SIGUC (etapas 1–2) para DETER, embargos e ASV do ano e recorte por UC.
4. Fotografia (etapa 4) antes de fechar a edição de 31/12/2026.

---

## 4. Decisões para o dono

1. **Período**: ano civil (jan–dez/2026) ou ano do projeto (a partir de `projeto_data_acordo`)? PRODES usa ago–jul.
2. **Recorte territorial do SIGUC**: Acre inteiro, só as APAs do projeto, ou os dois (proposta: os dois).
3. **Quem gera e quem vê**: só super_admin/coordenação, ou também diretoria com perfil visualizador?
4. **Template**: Word (.docx) da diretoria? Se sim, mandar o arquivo e a exportação já nasce com as etiquetas dele.
5. **Edição congelada**: precisa de assinatura (com senha, como as outras cadeias) para ser "oficial"?
