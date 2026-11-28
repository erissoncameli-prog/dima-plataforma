# TDR — construção do documento na plataforma, com rastro de cada alteração · especificação

Status: **Fases 0 a 4 em produção (29/11/2026)** — plano concluído. Pendências: textos integrais dos anexos fixos (modelos em Word) e teste com login. Abordagem A aprovada em 28/11/2026.
Este documento é o contrato das migrações `2026xxxx_tdr_doc_*`.

Decisões do dono (28/11/2026):
- **D1 — Abordagem A** (seções + Postgres). Descartadas: SuperDoc (AGPL ou US$ 6 mil/ano), ONLYOFFICE/Collabora
  (servidor próprio, histórico só por salvamento).
- **D2 — Quem decide as propostas**: na elaboração, o elaborador do TDR ou o responsável/substituto da atividade, além da
  coordenação; da revisão interna em diante, só a coordenação (e super_admin). **Ninguém decide a própria proposta.**
- **D3 — Seções**: montadas a partir de um **TDR modelo real** que o dono vai enviar (pendente — trava a Fase 2).
- **D4 — Alcance**: entram os **24 TDRs em construção** (revisão 1 = texto e arquivo atuais, com hash). Os 53
  aprovados/contratados/cancelados ficam como estão, só leitura.
- **D5 — Sem edição em tempo real**: cada pessoa propõe quando quiser; a tela avisa se outra pessoa mexeu na mesma seção.
  Nenhum servidor extra (Yjs) agora.
- **D6–D9 (29/11/2026)** — modelos oficiais PF (edital inteiro) e PJ bens (TR + dados da licitação), PJ serviços a enviar e
  **editor por seções sem biblioteca extra** (substitui o ProseMirror do §5). Catálogo completo em `docs/tdr/modelos.md`.

---

## 0. Diagnóstico de partida (código e banco em 28/11/2026)

Banco: 77 TDRs — rascunho 10, em_avaliacao 3, em_revisao_unesco 3, **enviado_unesco 8** (status legado), aprovado 6,
em_licitacao 4, contratado 38, cancelado 3.

| Achado | Onde | Consequência |
|---|---|---|
| A tela grava `em_revisao_unesco`/`pendente_correcao` e logo depois `fn_registrar_acao_tdr` regrava `enviado_unesco`/`ajustes` | `pages/tdrs.html` `avancarFase`/`executarDevolucao`; `20261011_seg_funcoes_publicas.sql` l.59-77 | 8 TDRs com status legado; a tela disfarça com `TD_STATUS_NORM` |
| Editor antigo grava `revisao_interna`, que a tela nova mostra como "submetido" (sem botão) | `pages/revisar-tdr.html` | TDR enviado por ali trava |
| `tdrs_update` só deixa o técnico editar em `rascunho`/`ajustes`; a IA devolve para `pendente_correcao` | `20261127_acessos_d_vinculos_fase2.sql` l.286 | técnico não corrige o que a IA devolveu; responsável da atividade que não criou o TDR nunca edita |
| Devolução: motivo só obrigatório na tela; `motivo_recusa` sobrescrito a cada devolução; RPC chamada com `catch(_){}` | `executarDevolucao` | histórico de devoluções incompleto |
| Aviso da fase vai para `tdr_responsaveis` — **0 linhas ativas**, nenhuma tela grava | `fn_registrar_acao_tdr` l.83-115 | ninguém recebe aviso de envio/devolução |
| "Senha" da fase conferida só no navegador (`signInWithPassword`) | `pedirSenhaTDR` | nenhum registro no servidor |
| Trocar o arquivo sobrescreve `arquivo_url` sem versão, autor nem hash; o editor antigo grava sempre `documento-principal.docx` com `upsert` | `uploadArquivoTDR`, `uploadDocxDrive` | **arquivo anterior perdido ou órfão, sem rastro** |
| `tdr_versoes`: 87 linhas, **todas sem `usuario_id`** (só `autor_nome` texto); `campos_alterados` ora objeto, ora array; leitura `using (true)` | `_executarSalvar`, `corrigir-tdr`, `revisor-tdr.html` | versão sem autor confiável; qualquer logado lê a linha inteira de qualquer TDR |
| `tdr_versoes_editor`: 0 linhas; `tdr_comentarios`: 1 linha, colunas `campo/comentario` (o editor antigo grava `texto/trecho/range_*`, que não existem) | `revisar-tdr.html` | editor antigo nunca funcionou de verdade — pode sair |
| `corrigir-tdr` reescreve campos em qualquer fase para qualquer pessoa que veja o TDR (service_role, CORS `*`) | `supabase/functions/corrigir-tdr` | IA (e quem a aciona) altera o TDR sem decisão |
| Editor antigo chama `api.anthropic.com` do navegador, sem mascarar CPF; XSS em comentários e nomes | `revisar-tdr.html` | risco de segurança/LGPD |
| `analisar-tdr` grava `tdr_acoes.acao='analise_agente'`, fora do check | `analisar-tdr` l.315 | falha calada |
| Anexo excluído é apagado de vez (linha + objeto) | `removerAnexo` | sem rastro |
| Tabelas-base do TDR foram criadas fora das migrações (sem DDL no repositório) | — | toda mudança nelas entra por migração nova, conferindo o banco antes |

Bibliotecas já presentes: mammoth 1.6.0, Quill 2.0.2 (só no editor antigo), jsPDF, JSZip 3.10.1, pdf.js 4.7.76;
no servidor `npm:docx@8.5.0`, `npm:jszip`. Não há biblioteca de diff nem de controle de alterações do Word.

---

## 1. Princípios (os mesmos do razão orçamentário)

1. **O texto vigente é cache; o rastro é a fonte.** O documento é uma sequência de **revisões imutáveis**, cada uma nascida
   de uma decisão registrada (proposta aceita, importação, marco). `tdrs.objeto_pt` etc. passam a ser cache da revisão atual,
   gravado só pelas funções (relatórios, IA e telas atuais continuam funcionando).
2. **Nada se apaga, nada se sobrescreve.** Proposta recusada fica; comentário errado se corrige com outro; arquivo novo é
   objeto novo no bucket (nunca `upsert`); anexo sai com `ativo = false`.
3. **O banco diz quem e quando.** Usuário = `auth.uid()`, hora = `now()` do servidor, gravação só por RPC SECURITY DEFINER.
   As tabelas novas **não têm policy nem grant de escrita** para o cliente.
4. **Ninguém decide a própria proposta** (D2). A edição direta do elaborador no rascunho também gera registro (§3.3).
5. **A IA propõe, não grava.** Sugestão do agente vira proposta pendente "Agente IA", acionada por alguém identificado.
6. **Dado pessoal não sai.** Texto enviado à Anthropic passa por `redigirDadosPessoais()`; o .docx é lido e gerado **no
   navegador** (nada vai a serviço de conversão na nuvem).

---

## 2. Modelo de dados (migração `tdr_doc_01_rastro`)

Sem `fn_trg_audit` (as tabelas são só inclusão; a própria tabela é a trilha). RLS de leitura = **quem vê o TDR** (`exists (select 1
from tdrs …)`, herdando `tdrs_select`), `TO authenticated`.

### 2.1 `tdr_doc_secoes_modelo` (catálogo)
`codigo` PK, `titulo`, `orientacao` (texto de ajuda ao elaborador), `ordem`, `obrigatoria`, `tipo_tdr` (PF|PJ|ambos),
`campo_legado` (ex.: `objeto_pt` — liga a seção ao campo cache de `tdrs`), `ativo`. Editável por coordenação/super_admin via
RPC; sem DELETE (desativar). **Conteúdo vem do TDR modelo (D3).**

### 2.2 `tdr_doc_revisoes` (imutável)
`id`, `tdr_id`, `numero` (unique por TDR, sequencial sem buraco), `conteudo` jsonb
`{secoes:[{codigo, titulo, doc /* JSON do ProseMirror */, texto /* texto puro, para busca/diff/IA */}]}`, `sha256` (do
`conteudo` canônico), `origem` (`inicial | proposta | edicao_direta | importacao | unesco | marco`), `proposta_id`,
`arquivo_id`, `fase` (status do TDR na hora), `marco` (`envio_revisao | envio_unesco | retorno_unesco | aprovacao` ou NULL),
`criado_por`, `criado_em`. `tdrs.doc_revisao_id` (cache, só as funções gravam) aponta para a vigente.

### 2.3 `tdr_doc_propostas`
`id`, `codigo` (`P-001`… por TDR), `tdr_id`, `revisao_base_id`, `secao_codigo`, `tipo` (`alteracao | inclusao_secao |
exclusao_secao`), `antes` / `depois` (jsonb do ProseMirror da seção) + `antes_texto` / `depois_texto`, `justificativa`,
`origem` (`plataforma | arquivo | unesco | agente_ia | edicao_direta`), `arquivo_id`, `autor_id` (quem propôs; no agente,
quem acionou), `autor_externo` (nome que o Word gravou na marca, se diferente — só informativo), `criado_em`,
`status` (`pendente | aceita | recusada | retirada | superada`), `decidido_por`, `decidido_em`, `motivo_decisao`,
`revisao_gerada_id`.

- Mudança de status só por RPC; transição registrada em `tdr_doc_eventos`.
- **Proposta desatualizada**: se a seção mudou desde `revisao_base_id`, aceitar é recusado (`PROPOSTA_DESATUALIZADA`) e a
  proposta vira `superada`; a tela oferece "refazer sobre a versão atual" (nova proposta, ligada à antiga).

### 2.4 `tdr_doc_comentarios`
`id`, `tdr_id`, `revisao_id`, `secao_codigo`, `ancora` jsonb `{exato, prefixo, sufixo}` (seletor por citação do texto, padrão
W3C TextQuoteSelector — resiste a edições; se o trecho sumir, o comentário aparece como "trecho alterado"), `proposta_id`
(comentário sobre uma proposta), `pai_id` (resposta em conversa), `texto`, `autor_id`, `criado_em`, `resolvido_por`,
`resolvido_em`. Sem edição nem exclusão.

### 2.5 `tdr_doc_arquivos`
`id`, `tdr_id`, `tipo` (`legado | download | upload | unesco | gerado_envio`), `revisao_id` (de qual revisão saiu / sobre qual
foi comparado), `caminho` (`tdrs-arquivos/tdr-<id>/doc/<uuid>.docx`, nunca reaproveitado), `nome`, `sha256` (calculado no
navegador e conferido em `storage.objects`), `tamanho`, `criado_por`, `criado_em`, `observacao`. Policy de storage: o
caminho `tdr-*/doc/%` não aceita UPDATE nem DELETE do cliente (arquivo `_sql_editor`).

### 2.6 `tdr_doc_eventos` (trilha única, só inclusão)
`id`, `tdr_id`, `tipo` (`proposta_criada | proposta_aceita | proposta_recusada | proposta_retirada | proposta_superada |
comentario | comentario_resolvido | revisao | download | upload | importacao | marco | secao_bloqueio`), `usuario_id`,
`criado_em`, refs (`proposta_id`, `revisao_id`, `comentario_id`, `arquivo_id`), `detalhes` jsonb.
É dela que sai o **Histórico do documento** (tela e relatório A4).

### 2.7 `tdr_responsaveis` (já existe, vazia) vira a **equipe do TDR**
Papéis `elaborador | colaborador | revisor`. Define quem propõe além dos perfis (§3.1) e quem recebe os avisos. Gravada só
por coordenação/super_admin e pelo elaborador (incluir colaborador), via RPC.

---

## 3. Regras

### 3.1 Quem faz o quê, por fase

| Fase | Comentar | Propor | Edição direta | Decidir propostas |
|---|---|---|---|---|
| `rascunho`, `pendente_correcao` (elaboração) | quem vê o TDR com o módulo `tdrs` (exceto visualizador) | elaborador, equipe do TDR, responsável/substituto da atividade, coordenação, super_admin | **só o elaborador** (§3.3) | elaborador **ou** responsável/substituto **ou** coordenação/super_admin — nunca o autor |
| `submetido`, `em_avaliacao` (revisão interna) | idem | equipe, responsáveis, coordenação | ninguém | coordenação/super_admin, nunca o autor |
| `em_revisao_unesco` | idem | só pela **importação do retorno da UNESCO** (origem `unesco`) | ninguém | coordenação/super_admin |
| `aprovado` em diante, `cancelado` | só leitura | — | — | — |

Elaborador = `tdrs.elaborador_id`, senão `criado_por`. As regras ficam numa função única (`fn_tdr_doc_pode(tdr, acao)`),
usada pelas RPCs e perguntada pela tela só para mostrar botões.

### 3.2 Marcos e fases
- **Submeter** grava revisão-marco `envio_revisao` (hash). **Enviar à UNESCO** grava `envio_unesco` e congela o texto; o .docx
  gerado nessa hora entra em `tdr_doc_arquivos` (`gerado_envio`) e passa a ser o `arquivo_url` do TDR.
- **Retorno da UNESCO** = upload do arquivo devolvido, comparado com a revisão `envio_unesco` (§4.2); as diferenças viram
  propostas `unesco`. Devolver para correção leva o TDR a `pendente_correcao` com essas propostas pendentes.
- Mudar de fase com proposta pendente: avisa; `envio_unesco` e `aprovado` são recusados com proposta pendente
  (`PROPOSTAS_PENDENTES`) — decide tudo antes.

### 3.3 Edição direta do elaborador
Na elaboração, o elaborador escreve direto (sem pedir aceite a si mesmo). Cada salvamento gera revisão `edicao_direta` com a
diferença por seção registrada como proposta já `aceita` (`decidido_por = autor`, motivo "edição direta do elaborador") —
mesma trilha, mesmo relatório.

### 3.4 Avisos
Sino e e-mail (fila no banco, padrão `tarefa_email_fila`): proposta nova → quem decide; decisão → autor; comentário/resposta →
autor do comentário-pai e da proposta; marco → equipe do TDR + responsáveis da atividade. Link `tdrs.html?tdr=<id>&doc=1`.

---

## 4. Ida e volta do .docx (Fase 3)

### 4.1 Baixar
Gerado **no navegador** com `docx` (dolanmiu, MIT): revisão vigente no layout do TDR modelo + propostas pendentes como
**marcas de alteração do Word** (`w:ins`/`w:del`, autor e data) + comentários. Propriedades do documento gravam
`dima_tdr_id`, `dima_revisao`, `dima_sha256`. Cada download vira linha em `tdr_doc_arquivos` (`download`) e evento.

### 4.2 Subir de volta
1. Navegador lê o .docx: propriedades → revisão de origem (sem elas, a pessoa escolhe; retorno da UNESCO usa o marco
   `envio_unesco`). Títulos das seções do modelo → separação por seção.
2. Compara cada seção com a revisão de origem (diferença por palavra, jsdiff) e lê as marcas de alteração que o Word trouxer.
3. Mostra a prévia ("7 alterações em 3 seções; 1 seção nova não reconhecida") — nada é gravado até confirmar.
4. RPC `fn_tdr_doc_importar` grava o arquivo (`upload`/`unesco`, hash), as propostas (origem `arquivo`/`unesco`, autor = quem
   subiu, `autor_externo` = autor da marca do Word) e o evento, numa transação.
- Formatação livre fora do modelo (cores, tabelas complexas) não é preservada: vira texto, e a prévia avisa.
- **Prova de conceito antes da Fase 3**: Docxodus (MIT, WASM, lê/compara .docx com marcas) × leitor próprio com JSZip
  (já no projeto). Escolher pelo resultado com 5 TDRs reais.

---

## 5. Editor (Fase 2)

> **Substituído em 29/11/2026 (D9)**: o editor da Fase 2 é por seções, com formulários para as tabelas e sem ProseMirror —
> ver `docs/tdr/modelos.md` §1 e §4. O texto abaixo fica como registro da proposta original.

- ProseMirror (núcleo MIT) + `prosemirror-suggest-changes` (MIT, Handle with Care) + `prosemirror-tables` (tabelas simples) +
  `prosemirror-history`. **Empacotados uma vez** num arquivo `js/vendor/tdr-editor-<versão>.js` (licenças no `NOTICE` e em
  `TERCEIROS` de `js/autoria.js`); o deploy continua sem build.
- Tela: aba **Documento** no modal do TDR (`pages/tdrs.html`) — índice das seções à esquerda, seção aberta no centro, painel
  à direita com propostas e comentários da seção. Modo "Propor alteração" (marcas coloridas por autor) e modo "Ver vigente".
  Comparar duas revisões quaisquer (por seção, palavra a palavra). Visual da mesa (`body.dgm`, `css/tdrs.css`, prefixo `td-`,
  ícones `tdIc()`), janelas `td-ov`.
- Aviso de concorrência (D5): ao abrir uma seção, a tela marca "fulano está nesta seção" (evento `secao_bloqueio` com validade
  de 10 min, só aviso) e, ao salvar, a RPC recusa se a revisão base mudou (`DOCUMENTO_ALTERADO`) e mostra o que mudou.
- Sai `pages/revisar-tdr.html` (editor Quill, nunca usado: 0 versões) e `revisor-tdr.html` vira proponente (as sugestões da IA
  entram como propostas `agente_ia`).

---

## 6. Fases de entrega

| Fase | Conteúdo | Depende de |
|---|---|---|
| **0 — Saneamento do fluxo** | Fase muda só por RPC `fn_tdr_mudar_fase` (trigger de guarda, matriz de transições, senha conferida no servidor pela Edge Function `assinar-remanejamento` ação nova); devolução com motivo ≥ 20 no banco e histórico; ações novas no check de `tdr_acoes` (`submetido`, `em_avaliacao`, `em_revisao_unesco`, `pendente_correcao`, `analise_agente` — `_sql_editor`); corrigir os 8 `enviado_unesco` → `em_revisao_unesco` (registro em `tdr_acoes`); técnico elaborador e responsável da atividade editam em `pendente_correcao`; avisos para elaborador/criador/responsáveis com link `?tdr=`; arquivo nunca sobrescrito; anexo com `ativo=false`; `corrigir-tdr` limitado (fase de elaboração + quem pode editar) até virar proponente; `tdr_versoes` legível só por quem vê o TDR; editor antigo desligado (redireciona) | — |
| **1 — Rastro e revisões** | Tabelas do §2, RPCs, `fn_tdr_doc_pode`, carga dos 24 TDRs em construção (revisão 1 = campos atuais + arquivo atual com hash, origem `inicial`); campos de `tdrs` passam a cache; aba "Histórico do documento" só leitura | Fase 0 |
| **2 — Editor por seções** | Catálogo de seções do TDR modelo, editor com propostas e comentários, decisão, comparação de revisões, avisos | Fase 1 + **TDR modelo (D3)** |
| **3 — .docx** | Prova de conceito (Docxodus × JSZip), baixar com marcas, subir com comparação e prévia, retorno da UNESCO | Fase 2 |
| **4 — Relatório e IA** | Relatório A4 "Histórico do documento" (FolhaA4: revisões, propostas com autor/data/decisão, comentários, arquivos com hash); `analisar-tdr` lê o texto da revisão (não mais só o .docx); `corrigir-tdr`/`sugerir-correcoes-tdr` gravam propostas `agente_ia`; regra do auditor (`fn_auditoria_*`: TDR na UNESCO sem marco, arquivo sem hash, proposta parada > 15 dias) | Fase 3 |

Testes: `supabase/tests/tdr/rodar.sh` (RPCs, permissões por fase, segregação, imutabilidade, proposta desatualizada) e teste de
navegador com banco falso para editor e importação. Guia "Construir um TDR" em `js/guias-plataforma.js` e texto do Manual
(`js/ajuda.js`) na Fase 2.

---

## 7. Pendências e riscos

- **TDR modelo (D3)** — sem ele não há catálogo de seções nem layout do .docx gerado.
- `prosemirror-suggest-changes` é pequeno (63 ★); se falhar, as marcas de sugestão podem ser feitas sobre o `prosemirror-changeset`
  (diferença entre a seção vigente e a editada), que é o mesmo dado gravado na proposta.
- ProseMirror migrou do GitHub para code.haverbeke.berlin (segue mantido); fixar versões no pacote vendorizado.
- Ida e volta do .docx perde formatação fora do modelo — aceitável porque o TDR segue um modelo; a prévia sempre avisa.
- ROPA: as tabelas novas guardam nome de servidores (autor/decisor) — avaliar linha nova em `lgpd_tratamentos` na Fase 1.
