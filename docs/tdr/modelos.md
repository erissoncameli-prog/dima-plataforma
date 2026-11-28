# TDR — modelos oficiais PF e PJ · catálogo de seções (contrato da Fase 2)

Status: **Fases 2a, 2b e 2c em produção (29/11/2026)**: três modelos oficiais (PF, PJ bens, PJ serviços), conferência, passagem, editores e trava das pendências (migrações `20261129_tdr_02_modelos`, `_03_quadros`, `_04_pj_servicos`). O catálogo do PJ serviços está na migração `_04`.
Complementa `docs/tdr/plano-construcao.md` (abordagem A; Fases 0 e 1 em produção).

Fontes:
- **PF** — `TR_1.2.1-009_Uso_Publico_Producao_Comunicacao_218BRA2001.docx`: "Edital de Contratação de Consultor Individual"
  (modalidade Produto) com o Termo de Referência no Anexo I.
- **PJ (bens)** — `UNES 2643-2026 Edital.pdf` (55 páginas): "Convite para Licitação — Bens e serviços afins" da UNESCO, com o
  Termo de Referência no Anexo VI.

Decisões do dono (29/11/2026):
- **D6 — PF = edital inteiro**: quadro de dados + texto padrão do edital (fixo, do modelo) + Anexo I (TR), que a equipe escreve.
- **D7 — PJ = TR + dados da licitação**: Anexo VI (TR) + campos do Anexo II + marcações do Anexo VIII; a tabela de preços
  (Anexo IV) sai dos itens dos lotes; os anexos padrão I, III, V e VII vêm fixos do modelo.
- **D8 — PJ de serviços tem modelo próprio**, que o dono vai enviar. Até lá, TDR PJ de serviços fica no modelo provisório
  (campos antigos) e só TDR de compra de bens usa o modelo PJ bens.
- **D9 — Editor por seções, sem biblioteca extra**: texto com parágrafos, listas e negrito; tabelas como formulários com
  conferência automática; proposta mostra antes e depois marcados. **Substitui o ProseMirror** previsto no §5 do plano.

---

## 1. Tipos de seção

| Tipo | O que é | Como se edita | Como a proposta aparece |
|---|---|---|---|
| `texto` | parágrafos, listas com marcador, negrito | caixa de texto com marcação simples (`-` lista, `**negrito**`) | diferença palavra a palavra |
| `campos` | quadro de dados (rótulo → valor) | formulário (texto, número, data, lista, sim/não) | campo a campo, antes → depois |
| `tabela_*` | tabela com colunas fixas do modelo | formulário de linhas (incluir, mover, retirar) | linha incluída, retirada ou célula alterada |
| `marcacoes` | itens "aplicável / não aplicável" com parâmetros | caixa de marcar + número | item a item |
| `fixo` | texto oficial da UNESCO, igual em todo TDR | não se edita (só se lê) | — |

Numeração (1, 1.1, 1.5.1…) é do modelo: a equipe não digita número. Cada seção traz a **orientação** do modelo (ex.: "Produtos
não podem ter a redação idêntica") e, quando o modelo tem, um **texto padrão** que já vem preenchido e pode ser editado.

---

## 2. Modelo PF — Edital de Consultor Individual (produto) · `pf_ci_produto`

### 2.1 Quadro de dados (não vai para o edital publicado)
| Campo | Tipo | Observação |
|---|---|---|
| Área de atuação (Position) | texto | |
| Referência da consultoria (Job title) | automático | "218BRA2001 - Edital ___/2026" (número do projeto vem de Dados do sistema) |
| Modalidade de contrato | lista | Produto (padrão) · Atividades |
| Número de vagas | número | padrão 1 |
| Nível | lista | Nível 1 … Nível 4 (texto do modelo: "Nível 3 - Superior") |
| Local(is) de execução | texto | |
| Modalidade de trabalho | lista | Presencial · Híbrido · Remoto |
| Duração do contrato em dias | número | "N dias, a partir da assinatura do contrato" |
| Prazo para inscrição | texto | ou "Não haverá publicação do edital" |
| A seleção prevê entrevista? | sim/não | coerente com o item 7 |
| A seleção prevê avaliação escrita/teste? | sim/não | coerente com o item 7 |
| Comentários gerais (Roster) | texto | |
| Valor da contratação | automático | valor do TDR (R$) |

### 2.2 Edital (fixo)
Valores fundamentais da UNESCO, Processo de inscrição, Processo de seleção, Informações adicionais, "Compõe este Edital o
Anexo I – Termo de Referência". Texto oficial guardado com o modelo; data e local ("Brasília – DF, ___ de ___ de 2026") na geração.

### 2.3 Anexo I — Termo de Referência
| Nº | Seção | Tipo | Obrig. | Campo antigo | Regras / texto padrão |
|---|---|---|---|---|---|
| 1 | Finalidade da consultoria | título | | | |
| 1.1 | Objeto / área de atuação | texto | sim | `objeto_pt` | uma ou duas frases |
| 1.2 | Contexto da consultoria | texto | sim | | |
| 1.3 | Motivos e relevância | texto | sim | | |
| 1.4 | Necessidade da consultoria | texto | sim | `escopo_pt` | |
| 1.5 | Insumos para a realização da consultoria | texto | sim | | subitens 1.5.1 a 1.5.4 + "Serão de responsabilidade do(a) consultor(a)" (lista padrão do modelo) |
| 1.6 | Interdependências e trabalho em equipe | texto | sim | | |
| 1.7 | Acompanhamento e monitoramento do contrato | texto | sim | | inclui a lista de indicadores de desempenho (8 do modelo como padrão) |
| 1.8 | Outras previsões | texto | não | | padrão do modelo |
| 2 | Produtos, atividades e cronograma de entregas | `tabela_produtos` | sim | | colunas: nº, produto (título), atividades (lista), prazo em dias a partir da assinatura, valor R$; linha de total; texto de abertura padrão (editável) |
| 3 | Local de trabalho | texto | sim | | |
| 4 | Competências do consultor | fixo | | | Competency Framework da UNESCO (4.1 a 4.7) |
| 5 | Requisitos mínimos de qualificação | título | | | |
| 5.1 | Critérios obrigatórios | `campos` | sim | | Formação acadêmica (`formacao_minima_pt`), Experiência profissional (`experiencia_requerida_pt`), Habilidades e competências, Idiomas ("Não aplicável" padrão) |
| 5.2 | Critérios desejáveis | lista | não | | 5.2.1, 5.2.2… (texto padrão de abertura) |
| 6 | Tabela de critérios pontuáveis | `tabela_criterios` | sim | | colunas: nº, descrição geral (Qualificação / Experiência), item, descritivo, faixas (% → pontos), pontos totais; texto padrão do corte de 70% |
| 7 | Demais etapas do processo de seleção | `campos` | sim | | Entrevista, Teste escrito, Apresentação de protótipo, Outros — cada um "Não aplicável" ou % dos pontos |
| 8 | Critérios de desempate | lista | sim | | a), b)… |
| 9 | Conclusão do processo seletivo | fixo | | | |
| 10 | Anexos ao TOR | texto | não | | padrão "Não aplicável" |

### 2.4 Conferência automática (PF)
- Σ valores dos produtos = valor do TDR; pelo menos 1 produto; prazos crescentes e ≤ duração do contrato (quadro).
- Nenhum produto com título igual a outro (regra escrita no modelo).
- Tabela de critérios: total = 100; cada critério obrigatório (5.1) e cada desejável (5.2) tem linha; a menor faixa de
  critério obrigatório vale 70% (corte do modelo).
- Item 7: soma das etapas ≤ 30% (título do item no modelo); entrevista/teste do quadro = itens do item 7.
- Seções obrigatórias não vazias.

---

## 3. Modelo PJ — Convite para licitação de bens · `pj_bens`

### 3.1 Dados da licitação (Anexo II)
| Campo | Tipo | Observação |
|---|---|---|
| Prazo para apresentação | data e hora | vem da rodada de licitação quando houver (`tdr_licitacao_rodadas.prazo_em`) |
| Termos de entrega | texto | "Conforme item 4 do TR"; Incoterm padrão DAP |
| Modalidade de transporte | texto | padrão do modelo (terrestre; aéreo quando necessário) |
| Mercadorias destinadas a | texto | padrão: as duas APAs |
| Validade da proposta (dias) | número | padrão 180; igual ao item 9 do TR |
| Ofertas parciais | sim/não | padrão "não permitidas" |
| Idioma da proposta | lista | Português |

Página de rosto, abertura das propostas e lista de documentos: fixas, com o objeto (item 1) e o número do processo.

### 3.2 Anexo VI — Termo de Referência
| Nº | Seção | Tipo | Obrig. | Campo antigo | Regras / texto padrão |
|---|---|---|---|---|---|
| 1 | Objeto | texto | sim | `objeto_pt` | |
| 2 | Justificativa | texto | sim | | |
| 3 | Escopo | texto + `tabela_lotes` | sim | `escopo_pt` | texto de abertura + um quadro por lote: item, descrição do produto, característica, quantidade, unidade |
| 3.1 | Responsabilidades da contratada | lista | sim | | padrão do modelo (6 itens) |
| 3.2 | Responsabilidades da UNESCO e da SEMA/AC | lista | sim | | padrão do modelo (5 itens) |
| 4 | Cronograma de entrega e pagamentos | `tabela_entregas` | sim | | por lote: atividade principal, prazo em dias corridos após a assinatura, endereço de entrega; observações (Incoterm, transporte, pagamento) |
| 5 | Riscos e estratégias de mitigação e continuidade | texto + `tabela_riscos` | sim | | matriz: risco, impacto (alto/médio/baixo), probabilidade, controles, ações de mitigação, responsável; 4 riscos do modelo como padrão |
| 5.2 | Monitoria do contrato | texto | sim | | padrão do modelo |
| 6 | Critérios de avaliação (habilitação) | `campos` | sim | | método (menor preço por lote · menor preço global), operação conjunta (não permitida, padrão) |
| 6.1 | Documentação de habilitação | fixo | | | quadro oficial (empresas brasileiras e estrangeiras), índice de liquidez ≥ 1 |
| 7 | Proposta financeira | texto | sim | | padrão do modelo |
| 8 | Pagamento dos produtos/serviços | texto | sim | | padrão do modelo; prazo em dias úteis; NF em nome da UNESCO com o número do projeto (de Dados do sistema — 218BRA2001 ou 218BRA2002, conforme a linha) |
| 9 | Validade da proposta | automático | | | igual ao Anexo II |

### 3.3 Anexo IV — Tabela de preços (gerada)
Sai dos lotes do item 3: item, descrição, característica, quantidade, unidade, valor unitário e total em branco para o licitante.

### 3.4 Anexo VIII — Condições contratuais especiais (`marcacoes`)
| Item | Parâmetros |
|---|---|
| Cauções/garantia | aplicável?; prazo (12 meses padrão) |
| Indenização por danos (atraso) | aplicável?; % por dia (0,35 padrão); teto (10% padrão) |
| Garantia de execução | aplicável?; % do contrato (10 padrão) |
| Contrato de serviço afim (instalação, treinamento) | aplicável? |
| Condições especiais de pagamento | aplicável?; parcelas em % (soma 100) |

### 3.5 Fixos do modelo
Anexo I (Instruções para Licitantes), Anexo III (Formulário de Apresentação da Proposta), Anexo V (Informações do Licitante) e
Anexo VII (Condições Gerais do Contrato). Texto oficial guardado com o modelo, nunca editado no TDR.

### 3.6 Conferência automática (PJ)
- Pelo menos 1 lote; cada lote com pelo menos 1 item; quantidade > 0 e unidade em todo item.
- Cada lote do item 3 aparece no cronograma (item 4) com prazo e endereço.
- Validade da proposta igual no Anexo II e no item 9; parcelas do Anexo VIII somam 100% quando aplicáveis.
- Seções obrigatórias não vazias.

---

## 4. Como entra no sistema (Fase 2)

**Banco**
- `tdr_doc_modelos` (código, nome, tipo PF/PJ, versão, `situacao` rascunho/publicado/arquivado, arquivo original com SHA-256).
  **Modelo publicado é imutável**; mudança = versão nova (como o questionário do Diagnóstico).
- `tdr_doc_secoes_modelo` ganha `modelo`, `numero` exibido, `tipo`, `esquema` (campos/colunas, listas de opções),
  `texto_padrao`, `regras`. O catálogo provisório atual (campos antigos) vira o modelo `provisorio`.
- `tdrs.doc_modelo` (qual modelo o TDR usa). Revisão: `conteudo.secoes[]` passa a ter `texto` **ou** `dados` (jsonb do formulário).
- Proposta de tabela/campos guarda antes/depois em `dados`; a decisão e a revisão nova seguem iguais às da Fase 1.
- `fn_tdr_doc_conferir(tdr)` devolve as pendências da conferência (§2.4/§3.6). **Submeter com pendência é recusado**
  (`TDR_MODELO_INCOMPLETO`), e a aba Documento mostra a lista antes.
- Os campos antigos de `tdrs` continuam como cache das seções que os têm (objeto, necessidade/escopo, formação, experiência),
  para a análise do agente, os relatórios e a lista.

**Migração dos TDRs em construção**
- Botão **"Passar para o modelo oficial"** no TDR (quem edita ou a coordenação): escolhe PF, PJ bens (ou, quando chegar, PJ
  serviços), mostra a prévia do que vai para onde (objeto → 1.1; escopo → 1.4 no PF ou 3 no PJ; formação e experiência → 5.1)
  e grava uma revisão nova (`origem='modelo'`), sem perder nada: texto antigo que não couber vai para a seção mais próxima,
  marcado para revisão. TDR novo já nasce no modelo do seu tipo.

**Tela (aba Documento)**
- Índice com a numeração do modelo; seção aberta com o editor do seu tipo; painel de propostas e comentários (como hoje).
- Conferência no topo ("faltam 3 itens"), com link para cada pendência.

**Ligações que o modelo abre (depois da Fase 2)**
- Produtos do PF (item 2) viram os produtos do contrato (`contratos_produtos`) ao registrar a contratação.
- Lotes do PJ alimentam a tabela de preços e, para equipamentos, a incorporação ao Patrimônio.
- Prazo do Anexo II acompanha a rodada de licitação.

---

## 5. Entrega em partes

| Parte | Conteúdo |
|---|---|
| **2a** | Modelos e catálogo no banco (PF e PJ bens, com textos fixos e padrão), conferência, migração por TDR; a aba Documento passa a mostrar as seções oficiais numeradas (leitura) |
| **2b** | Editor por seções: texto e as tabelas (produtos, critérios, lotes, entregas, riscos) e marcações como formulários; propostas por seção com diferença de texto e de tabela |
| **2c** | Modelo PJ serviços, quando chegar |

Fase 3 (.docx) gera o arquivo a partir do modelo original. Para isso o **modelo PJ precisa vir em Word (.docx)** — o enviado é PDF.

## 6. Pendências
- Modelo PJ de serviços (D8).
- Convite PJ de bens em .docx (para a Fase 3).
- Conferir com a coordenação os textos padrão que vêm preenchidos (responsabilidades, riscos, indicadores) e se o corte de
  70% e o limite de 30% das demais etapas valem para todos os TDRs PF.
