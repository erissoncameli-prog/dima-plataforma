# Progresso — DIMA (Plataforma de Gestão de Projetos)

> Diário de passagem de bastão entre contas do Claude e dispositivos. **Leia ao começar, atualize ao parar.**
> Curto: o mais recente em cima. Regras permanentes ficam no `CLAUDE.md`.

## Estado atual — 30/12/2026

- **Plataforma e site público mudaram para `https://fundobrasilonu.ac.gov.br` (pedido do dono).** O endereço antigo (`fundobrasilonu-plataforma.vercel.app`)
  redireciona tudo para lá, mesmo caminho e parâmetros (`vercel.json`, 1ª regra, só para esse host; 307 = temporário). **Não apagar o projeto antigo na
  Vercel** (o nome ficaria livre para outra pessoa). **Falta**: trocar 307 por permanente quando o novo estiver estável; tirar do ar a cópia do GitHub
  Pages (Settings › Pages › Unpublish site); entrevistadores sincronizarem no app antigo e instalarem o app pelo endereço novo; conferir se as Edge
  Functions do banco novo já usam o endereço novo nos links dos e-mails (neste repositório ainda está o antigo).

## Estado atual — 25/12/2026

- **Tarefas: só é cobrado quem precisa agir (pedido do dono) — NO AR.** Quem entregou não recebe mais o resumo diário; a cobrança vai a quem criou, a cada
  3 dias úteis, e o super_admin pode concluir depois de 10. Responder ao e-mail envia a tarefa para validação (ou conclui a subtarefa). Migração
  `20261230_tarefa_cobranca_de_quem_age` aplicada; `enviar-email-tarefa` v24, `cron-tarefas` v14, `receber-email-tarefa` v17. Primeiro resumo novo: segunda,
  28/12. **Falta**: conferir uma resposta de e-mail de verdade (testado só com banco falso e Postgres local).

## Estado atual — 22/12/2026

- **Mapa do app ainda vazio para o dono — causa: sessão encerrada.** O Sair do computador derrubava também o celular e o app abria pelo PIN sem avisar.
  Agora sair vale só para o aparelho, o app avisa e oferece Entrar (app **2.6.2**, service worker 51); corrigido também o login que pedia a senha duas vezes.
  **Falta**: o dono entrar uma vez com e-mail e senha no app.
- **Recusa em vermelho no mapa (pedido do dono)**, no app e na mesa: ponto vermelho com × branco. App **2.6.1**, service worker 50.
- **Resumo da entrevista com fotos no mapa do app (pedido do dono)**: app **2.6.0**, service worker 49, migração `20261222_diag_30_resumo_no_app` aplicada.
  Quem gere abre qualquer ponto; entrevistador, só as próprias. Precisa de internet; nada fica no aparelho. Falta conferir num celular de verdade.
- **Mapa do app de campo vazio para quem gere — corrigido** (migração `20261222_diag_29_mapa_app_gestor`, aplicada): super_admin/coordenação veem
  todas as casas no app sem precisar de designação. Só banco; aparece depois de Sincronizar.
- **Logos no carimbo das fotos de campo (pedido do dono)**: Governo do Acre, SEMA e projeto na faixa do pé da foto, em branco translúcido. App **2.5.7**, service worker 48.
  O carimbo é gravado ao tirar a foto; com sinal fraco, 2 s e usa a cópia da logo do app.
  Vale para fotos novas; as já enviadas seguem com o carimbo antigo (está gravado na imagem).
- **Mapa do Diagnóstico cinza ao dar zoom — corrigido** (mesa e app de campo): satélite agora do Google, com foto até o nível 21 (pedido do dono: aproximar mais); reserva Esri até o 17. Service worker 45.
- **Diagnóstico: balão no ponto do mapa da Equipe de campo (pedido do dono).** Clicar no ponto mostra resumo da entrevista e fotos (ampliam), com
  "Abrir ficha completa". Só tela (`js/diagnostico-campo.js`, `js/diag-mapa.js`; service worker 43), sem mudança no banco. **Teste da mesa corrigido**
  (faltava liberar o módulo Diagnóstico à coordenadora de teste, e a parte do ROPA usava classes antigas): passa inteiro, claro e escuro.
  `rodar_app.sh` ganhou `SO_APP=1` e portas por variável, para rodar app e mesa em paralelo.
- **Diagnóstico: 5 entrevistas de 21/12 e só 3 no mapa (pedido do dono) — RESOLVIDO.** As fichas V42E-01 e 02 foram feitas antes da designação,
  com a comunidade "Outra", e ficaram sem setor. Migração `20261222_diag_28_vincula_fichas_apa` **aplicada** (ensaio desfeito antes): SF2, nº 4 e 5,
  mapa com 5 casas. App **2.5.4** (service worker 42): "Outra" dentro de uma APA com setores não começa e oferece a APA da lista.
  `tests/diagnostico/rodar_app.sh`: app de campo passou inteiro (a simulação do Supabase apontava para o CDN antigo, corrigida). **Falta**:
  recusar o pedido de
  autorização pendente da Shirley; conferir no aparelho dela a ficha 03, que nunca chegou.

## Estado atual — 21/12/2026

- **Leitura da entrega sozinha e conferência da reentrega (15/12, pedido do dono pelo Produto 2 do Italo, 4500571726) — NO AR.** A IA lê
  toda entrega em avaliação sem ninguém abrir a tela (cron `aderencia-leituras`, cada minuto) e lê de novo quando o arquivo muda; numa
  reentrega confere cada ponto do despacho de devolução e a justificativa do consultor. Consultor/fornecedor não vê. Migrações aplicadas
  (a 1ª no banco como `20261219_aderencia_reentrega`, no repositório `20261226_…`; `_b_cron` com o mesmo nome), `aderencia-produto` **v7**,
  teste 80 ok (transação desfeita). Caso real: Produto 2 entrega 2 lido em 15/12 (US$ 0,21): ponto 4 (ofícios/despachos) não corrigido,
  os outros 4 parciais. Leram sozinhas também 4500571658 P4 (entregas 1 e 2), 4500563113 P5, 4500571699 P4 e 4500577589 P1.
  Nota técnica e despacho de aprovação com ressalvas do P2 foram gerados como .docx para o dono (não gravados no sistema).

## Estado atual — 16/12/2026

- **Campo E-mail na tela de Usuários (16/12, pedido do dono depois de corrigir o e-mail da Silvia pelo SQL Editor).** Aba Dados ganhou
  "E-mail" (super_admin); salvar pede confirmação e chama `fn_usuario_alterar_email`, que troca login (`auth.users` + `auth.identities`) e
  cadastro juntos. Migração `20261229_usuario_alterar_email` **aplicada** pelo dono no SQL Editor (17/12; o MCP do Supabase estava fora do ar). Testes locais `supabase/tests/usuarios/rodar.sh` (8 casos) passaram.
  Silvia: e-mail já corrigido à mão para silviauszacki@gmail.com (16/12).

## Estado atual — 15/12/2026

- **VGM-2026-021 encerrado como "Não realizado"; reembolso da passagem não segura mais o protocolo (15/12, pedido do dono) — NO AR.**
  Regra nova: com as diárias devolvidas e confirmadas, o protocolo fecha; a passagem fica a cargo da UNESCO e segue aberta para o financeiro
  confirmar quando a UNESCO informar (pedir pelo botão ficou opcional). Migração `20261228_viagem_encerrar_sem_passagem` **aplicada** (ensaio
  em produção desfeito antes, 5 testes ok); a própria migração fechou o VGM-2026-021 em nome da Marcela (que confirmou a última diária) e
  comentou nas tarefas TR-074/TR-085. `notificar-unesco-conclusao` **v25** (o e-mail de conclusão lista as passagens que aguardam o resultado).
  **Falta**: a coordenação clicar em "Notificar UNESCO — conclusão" no VGM-2026-021; depois, quando a UNESCO informar, a Marcela confirma
  DEV-2026-0006 e 0008 (TR-074/TR-085; prazos 20/12 e 27/12 vão vencer antes — ajustar se precisar).

## Estado atual — 14/12/2026

- **Comprovante de devolução das diárias vai à UNESCO sozinho (14/12, 2º pedido do dono) — NO AR.** Ao o beneficiário salvar o
  comprovante, a plataforma manda o e-mail à UNESCO com o comprovante (sem esperar o financeiro); a rotina `viagem-devolucao-emails` (cada
  minuto) é a reserva; 5 falhas ⇒ aviso na tarefa do financeiro e o botão "Enviar à UNESCO" volta. Passagem segue por botão ("Pedir reembolso").
  Migração `20261227_viagem_devolucao_unesco_auto` **aplicada** (8 testes em produção, transação desfeita), `notificar-unesco-conclusao` **v24**.
  DEV-2026-0005 e 0007 (VGM-2026-021), que esperavam o envio, saíram pela rotina logo depois da migração.
- **Devolução de viagem vai à UNESCO antes da confirmação (14/12, pedido do dono pelo VGM-2026-021) — NO AR.** Antes, o comprovante
  de devolução das diárias nunca saía para a UNESCO, o financeiro "conferia o crédito com a UNESCO" por fora e o protocolo "Não realizado"
  não tinha botão de e-mail de conclusão. Agora: botão **"Enviar à UNESCO"** (diária) / **"Pedir reembolso à UNESCO"** (passagem), para
  financeiro/coordenação/super_admin fora do protocolo; só depois do envio aparece **"Confirmar"**; "Notificar UNESCO — conclusão" também em
  "Não realizado", com o resumo das devoluções e os comprovantes. Migração `20261226_viagem_devolucao_unesco` **aplicada** (12 testes em
  produção em transação desfeita antes de aplicar); `notificar-unesco-conclusao` **v23 publicada**; tela, Manual e `CLAUDE.md` atualizados;
  `node tests/viagens-devolucao-unesco/conferir.js` e `tests/viagens-prestacao/conferir.js` passaram. **VGM-2026-021 hoje**: DEV-0005 e
  DEV-0007 (diárias, comprovante recebido) e DEV-0006 e DEV-0008 (passagens) esperam o "Enviar à UNESCO"/"Pedir reembolso" do financeiro;
  depois, a resposta da UNESCO e o "Confirmar" com senha. Até o deploy da tela na Vercel, o botão "Confirmar" dessas devoluções some (o banco
  já exige o envio).

## Estado atual — 12/12/2026

- **IP das assinaturas pelo cabeçalho da Cloudflare (12/12, desdobramento do C21).** `assinar-remanejamento`, `patrimonio-termo` e
  `conferir-nota-tecnica` gravavam como IP de quem assinou/aprovou o 1º do `x-forwarded-for`, que o cliente forja. Agora usam
  `ipDoPedido` (novo em `_shared/origem.ts`: `cf-connecting-ip` validado, IP completo, sem cortar o IPv6 no /64; sem ele, o 1º do
  `x-forwarded-for`). Sem mudança no banco (colunas `text`). `node tests/conta-acesso-origem/conferir.js` passou. **Publicadas em
  12/12 pelo MCP**: `assinar-remanejamento` v12, `patrimonio-termo` v5 e `conferir-nota-tecnica` v11, com `_shared/origem.ts` e `_shared/senha.ts`
  (a conferência de senha no banco do item abaixo foi junto). Antes, a versão no ar foi conferida contra o repositório (a `assinar-remanejamento`
  byte a byte, antes e depois; as outras duas lidas).
- **Recuperação de senha: limite por origem no lugar do teto geral (12/12, achado C21 da auditoria de 08/12) — NO AR.**
  Migração `20261225_seg_pedidos_por_origem` **aplicada** (tabela `acesso_pedidos_origem` só com o resumo HMAC do IP, 10 pedidos por
  origem/hora, disjuntor de 300/hora que avisa o super_admin no sino e o Auditor; teto silencioso de 100 saiu de `fn_senha_pedir`/
  `fn_retorno_pedir`; 3 por conta continua; retenção 24 h + cron `acesso-origem-retencao`). Teste em produção em bloco desfeito: 10 aceitos e
  o 11º recusado, outra origem passa. **`conta-acesso` v4 publicada** (com `_shared/origem.ts` e `_shared/senha.ts`; a v3 no ar ainda era
  de 02/12, sem a conferência de senha no banco). Chamada real pelo banco (e-mail inexistente): resposta `{"ok":true}` e linha com
  `fonte='cf'` — o `cf-connecting-ip` chega à Edge Function. ROPA TRAT-007 atualizado pelo `execute_sql` (o `_ropa_sql_editor.sql` fica
  como registro; não precisa colar). Uso real: 5 links de acesso em 30 dias, longe do disjuntor.
- **"Não repetir senha já usada" conferido (12/12).** Suspeita: `fn_senha_ja_usada` trocava `$2a$` por `$2b$` antes do `crypt`, e o pgcrypto
  só calcula bcrypt com `$2a$`. Conferido em produção: com `$2b$` a comparação falha. **A versão no ar já estava certa** (migração
  `20261127_acessos_e_b_senha_comparacao`, que normaliza para `$2a$`); conferida em produção em transação desfeita (repetida = sim, gravada
  como `$2b$` = sim, nova = não). Nada aplicado agora. Novo teste de regressão `supabase/tests/seguranca/30_senha_ja_usada.sql` (em
  `rodar.sh`): passa com a versão atual e falha com a antiga.
- **Limite de tentativas de senha (12/12, pedido do dono; sem indício de ataque, prevenção).** **Migração aplicada e Edge Functions
  publicadas em 12/12**; falta só o captcha (passos 3–5 abaixo). Feito: migração `20261224_seg_senha_tentativa`
  (`fn_senha_tentativa`: senha conferida no banco com trava por pessoa — 20 tentativas simultâneas ⇒ 5 gravadas), `_shared/senha.ts` nas
  6 Edge Functions que pediam senha (assinar-remanejamento, tdr-fase, patrimonio-termo, mapa-confirmar, conferir-nota-tecnica,
  conta-acesso), Edge Function nova `senha-confirmar` + `dimaConfirmarSenha` para Financeiro (pagamento), Viagens (cancelar),
  Atividades e TDRs (antes conferiam a senha no navegador, sem bloqueio), captcha Turnstile pronto e **desligado** (`js/captcha.js`,
  `SITEKEY` vazio) na entrada, app de campo (VERSAO 40) e Pulso. As telas funcionam antes da publicação (404 ⇒ caminho antigo).
  Testes: `supabase/tests/seguranca/rodar.sh`, `node tests/senha-confirmar/conferir.js`, `node tests/captcha/conferir.js`.
  **Migração `20261224_seg_senha_tentativa` aplicada em 12/12** (conferida em produção em transação desfeita: senha certa passa, o 5º erro
  bloqueia, bloqueado recusa até a certa, `origem` gravada; só service_role executa). Enquanto as Edge Functions não forem publicadas, elas
  seguem no caminho antigo, que agora também espera a trava por pessoa.
  **Edge Functions publicadas em 12/12** (conferidas contra o repositório): `senha-confirmar` v1, `conta-acesso` v4,
  `patrimonio-termo` v5, `assinar-remanejamento` v12, `mapa-confirmar` v2, `tdr-fase` v3, `conferir-nota-tecnica` v11 (republicada da mesma versão do repositório por outra sessão ao mesmo tempo) — todas com
  `_shared/senha.ts` (e `ipDoPedido` de `_shared/origem.ts` nas três que gravam o IP da assinatura).
  **Falta, nesta ordem**: (3) dono: criar o widget Turnstile
  gratuito na Cloudflare e passar a chave do SITE (pública) → preencher `SITEKEY`, carimbo, VERSAO + 1, deploy; (4) só depois,
  ligar o captcha no Supabase com a chave secreta; (5) painel do Supabase: conferir Rate Limits (sign-in por IP) e ligar a proteção
  contra senhas vazadas. ROPA (TRAT-007: Cloudflare como operadora, recebe o IP) quando o captcha for ligado.

## Estado atual — 10/12/2026

- **Nota técnica recusada como "já usada" na 2ª entrega do mesmo produto (10/12, relato do dono: 4500572185 P3, Maria Lucia Hall de Souza).**
  A conferência devolveu por erro na Nota 94; Claudio anexou a 102 corrigida na 1ª entrega, devolveu ao fornecedor em vez de aprovar e a 102 ficou
  presa lá. Corrigido na `conferir-nota-tecnica` (`repetida.ts`, sem migração) e na tela de Produtos (dois caminhos na devolução da conferência,
  última nota conferida ao reabrir, confirmação ao devolver com nota conferida). Testes novos em `tests/nota-tecnica/`. **Falta (pessoas)**: Claudio
  anexar a Nota 102 mais recente (CRC DC74122E) na 2ª entrega e aprovar; depois, refazer as conferências de Matriz e gênero.
  Função publicada (v9) e conferida. De quebra, `scripts/carimbar-versao.js` passou a ignorar CRLF (no Windows recarimbava todas as páginas).
- **Contrato cancelado devolve o TDR (10/12, pedido do dono a partir do 4500573518, Jaksilande, TDR 1.2.1-004).** Análise e plano em
  `docs/contratos/plano-cancelamento-e-cambio.md`. O caso da Jaksilande está certo (distrato liberou R$ 76.995,41 = US$ 13.733,24; o TDR segue
  comprometendo US$ 19.025,20, sobra presa ≈ US$ 1.700 por câmbio). **Parte A feita**: migração `20261219_contrato_cancelado_tdr` **aplicada**
  (5/5 casos em produção em transação desfeita) — TDR sem contrato válido volta a Aprovado e a economia dele é estornada; economia não conta
  contrato cancelado; janela de aviso em Contratos (`tests/contratos-cancelar/conferir.js` passou). O `_sql_editor` (gatilho para
  contrato removido) foi colado pelo dono e conferido no banco em 10/12. Achado da análise: nos 9 TDRs já fechados o projeto pagou US$ 5.080,98 a mais do que o razão registra; TDR 2.1.9-005 está
  `em_licitacao` com contrato rescindido — **corrigido em 10/12**: contratação registrada (21/10/2026, data de início do contrato 4500575461) pela
  função oficial da fase, em nome do dono e com o motivo; a rodada 1 (dispensa) fechou como "com propostas". O saldo não mudou.
- **Variação cambial — B1 feita (10/12).** Dono decidiu a Parte B pela recomendação: dois sentidos, retroativo e automático quando o TDR
  fecha (sem câmbio da UNESCO, não lança e vira tarefa do financeiro). Migração `20261220_tdr_variacao_cambial` **aplicada** (só leitura:
  `vw_tdr_variacao_cambial` + `fn_tdr_variacao_cambial()`, números iguais aos da análise; 2 itens novos em `fn_auditoria_orcamento`), relatório
  **Or5** em Relatórios › Orçamento (`tests/relatorios/rodar.js --semente sementes/orc-pat.js --ids Or5` sem nada fora da folha em paisagem),
  botões na Auditoria. Os 5 pagamentos sem câmbio da UNESCO (4500544253 ×2, 4500544255 ×2, 4500554319) receberam a **PTAX de venda do dia do
  pagamento** por decisão do dono (comprovante não localizado; migração `20261220_cambio_unesco_ptax_5_pagamentos` aplicada, observação no
  lançamento). Variação dos 9 TDRs fechados passou a −US$ 4.361,37.
- **Variação cambial — B2 no ar (10/12).** Migração `20261221_tdr_ajuste_cambial` **aplicada** (tabela `tdr_ajustes_cambiais`, ajuste no débito
  do razão e no painel, regra automática por gatilhos deferidos, tarefa "Informar câmbio da UNESCO", sino, regularização, extrato e auditor).
  Teste em produção desfeito (`supabase/tests/contratos/20_ajuste_cambial.sql`): 9 TDRs lançados, razão = painel, extrato fecha, conferência sem falha.
  Telas: Or5 (no saldo × fora), A4 de saldo, Visão Geral, extrato, guia do Remanejamento e Manual. O `20261221_tdr_ajuste_cambial_sql_editor.sql` foi colado pelo dono e conferido
  (sino com tipo `tdr_ajuste_cambial`; 7 gatilhos `trg_ajcambio_*` ativos). A regularização dos 9 TDRs já fechados
  **foi lançada em 10/12** com o ok do dono (pelo SQL Editor; −US$ 4.361,37: 1.1.1 −569,72, 1.5.5 −2.803,30, 2.1.4 −50,73, 2.1.5 +196,73,
  2.1.9 −1.134,35). Conferido: razão = painel, extrato fecha, `fn_conferir_orcamento` sem falha, auditor sem item de variação, 13 avisos no sino.
- **Visão Geral › Saldo descontava errado (10/12, pergunta do dono sobre a rescisão da Jaksilande).** O gráfico "Saldo de orçamento por
  atividade" (e topo, composição, régua, detalhe, Excel, impressão e "Execução por resultado") fazia livre = orçamento − comprometido, sem o
  liberado; a 1.2.1 aparecia com US$ 3.964,78 e 97,8% em vez de US$ 17.898,45 e 90,2%. Corrigido só na tela (`js/dashboard.js`); o banco já
  estava certo. `tests/visao-geral/conferir.js` passou (Chart.js local por `CHARTJS=`, o cdnjs é bloqueado na nuvem).
- **Fim da sessão de 10/12 — nada pela metade.** Partes A, B1 e B2 do plano de cancelamento e câmbio concluídas, aplicadas no banco e
  enviadas (`main` e `claude/gifted-rubin-rf3jeg`). Não há `_sql_editor` pendente. A observar: o TDR 2.1.9-005 tem 2 lançamentos a pagar
  (Produto 1, R$ 16.000, e a indenização do distrato, R$ 4.350,45); quando forem pagos com o câmbio da UNESCO, a variação dele entra
  sozinha no saldo da 2.1.9 (prevista ≈ +US$ 1.921,85). Pendência antiga continua: registrar os 15 imóveis do CAR do 4500571706 P3 (abaixo, 09/12).

## 09/12/2026

- **CAR na conferência da Matriz (09/12, relato do dono no 4500571706 P3, Israel Costa de Sousa).** Os 15 códigos achados não foram
  gravados porque o motivo "conferido" tem 9 letras (o banco pede 10) e o botão desativado tinha a mesma cara do ativo, sem dizer o que
  faltava. Corrigido só na tela (sem migração): botão desativado aparece apagado, contador e aviso do motivo, e o motivo **já vem escrito**
  quando os códigos são dos arquivos da entrega. A conferência dizia "a atividade 1.5.5 não está ligada a nenhum indicador" — está ligada ao
  2.1 (CAR, calculado); agora diz isso. Testes `tests/produtos-car/conferir.js` e `tests/produtos-conferencia/conferir.js` com os casos novos.
  **Falta**: registrar os 15 imóveis do P3 (os 7 conferidos não estão em outra entrega) e concluir as duas conferências (Matriz 601 → 616 na aprovação).

## 08/12/2026

- **Auditoria de segurança completa (08/12, pedido do dono; só leitura do código, nada rodado em produção).** Relatório em
  `docs/seguranca/auditoria-2026-12-08/` (`REPORT.md` = resumo e correção de cada um; `FINDINGS-DETAIL.md`; `NEEDS-VALIDATION.md`;
  `findings.json`), código do commit 93f9916. 29 confirmados (5 altos, 12 médios, 12 baixos), 18 a validar, 1 descartado. Passagem
  parcial: ficaram sem revisar a entrega depois de aprovada, a escrita direta em Financeiro/Contratos e o Patrimônio fora dos fluxos com
  senha. **Nada foi corrigido ainda.** **Falta**, em ordem: C05 (buckets `financeiro-docs`/`viagens-arquivos`/`produtos-evidencias`
  abertos a qualquer logado — `*_sql_editor.sql` com DROP POLICY), C01 (crédito no razão por insert direto em `contrato_encerramentos`),
  C02/C03/C04/C10 (XSS: `abrirDoc` sem checar `javascript:`, `esc()` em `onclick`, Produtos sem `esc`), depois os médios; conferir no painel
  os itens de `NEEDS-VALIDATION.md` (V06 policies do `tdrs-arquivos`, V07 `gerar-pdf-relatorio`, V13–V15 conta/senha).

## 07/12/2026

- **CAR: o quadro lê sozinho a lista nos arquivos da entrega (07/12, relato do dono: "o produto tem a lista de CAR analisado, mas a análise
  não está identificando").** Antes o quadro só mostrava a lista já registrada; ler o arquivo exigia "Registrar imóveis → Ler os arquivos desta
  entrega", e a leitura falhava em formatos comuns de relatório (hífen do Word, código quebrado na linha da tabela logo após "AC-1200179-",
  célula de tabela intercalada no PDF). Agora, com a lista vazia, o painel procura os códigos sozinho e oferece "Conferir e registrar" (ou diz
  por que não achou). Entregas aprovadas sem lista: 4500571659 P3 (PDF de 45 páginas com texto), e 4500554235 P4 / 4500554243 P4 (estudos de
  sobreposição, "não contribui" em 28/11). **Falta**: a coordenação abrir a 4500571659 P3 e conferir/registrar (pede motivo, já aprovada).
  Atenção: a sugestão da IA na conferência cita os imóveis pelo final do código (31F6, D3F2…) — se o PDF só traz o final, o quadro avisa
  "código incompleto" e é preciso a planilha com os códigos completos.
- **CAR na Matriz sem contagem repetida (07/12, pedido do dono: "não sabemos se os CAR analisados estão sendo repetidos por produtos de
  outros consultores").** Decisões do dono: lista registrada **dentro de Produtos**; indicador **calculado pela lista, nunca digitado** (opção C);
  conferência de **sobreposição pelo SICAR** já nesta fase. Migração `20261218_car_matriz_calculada` + `_b_conf_detalhe` **aplicadas** (14/14
  passos em produção em transação desfeita). Efeito imediato: os 5 CARs lançados à mão na conferência do **4500571659 P3** viraram `cancelado`
  (não havia lista) — a Matriz voltou a **601**. Tela: quadro "Imóveis do CAR analisados" em Produtos (avaliação, histórico e conferência da
  Matriz), registrar/retirar, ler os arquivos da entrega, sobreposição no SICAR e "mesmo imóvel". Testes `tests/produtos-car/conferir.js` e
  `tests/produtos-conferencia/conferir.js` passaram. **Falta**: a coordenação registrar a lista do 4500571659 P3 (e das entregas 663/705 e
  659 P2, cujos códigos estão só nas planilhas dos consultores) e rodar "Conferir sobreposição" uma vez para guardar os contornos.

- **Produtos: devolução da conferência visível para quem avalia (07/12, relato do dono no Produto 6 da Annanda, contrato 4500558371).**
  A conferência de gênero (Larisse, 04/12) devolveu à avaliação técnica; o Cláudio abriu o produto sem ver o motivo (o quadro da
  conferência só aparecia em "Em conferência/Aprovado") e com o DESP-2026-001 "APROVADO" ainda na tela. A volta ao Cláudio é a regra
  (só o responsável fala com o fornecedor) — mantida. Feito: quadro "Devolvido pela conferência" na avaliação com o motivo inteiro e
  "Usar no despacho de devolução"; histórico com a aprovação "sem efeito" + a devolução; a devolução guarda a cópia do despacho anterior
  (`entrega_conferencias.despacho_anterior`, imutável; o do Produto 6 foi gravado pela carga); `fn_conf_devolucoes` para quem vê o
  contrato ou confere (nunca o fornecedor); aviso do sino diz o que decidir. Migração `20261217_conf_devolucao_visivel` **aplicada**
  (testes `supabase/tests/produtos/70_conferencia_devolucao.sql`, 11/11 em produção em transação desfeita) e tela na `main` (dd44dba;
  testes `tests/produtos-conferencia/devolucao.js` e `conferir.js` passaram). **Falta**: o Cláudio decidir o Produto 6 (devolver à
  Annanda com o texto da Larisse, revisando a 1ª frase, que fala com ele, ou aprovar de novo); conferir o quadro no site depois do deploy.

- **Viagens: "Acrescentar cartão" grava na hora (07/12, relato do dono no VGM-2026-030).** O dono removeu o cartão errado (era o
  relatório anexado como cartão) e o novo "não funcionava": pelos registros do banco, o arquivo foi escolhido na janela de prestação mas o
  "Enviar prestação de contas" nunca foi clicado (trocar/remover gravam na hora, acrescentar não gravava). Agora há "Acrescentar cartão" no
  quadro do viajante, que grava na hora; na janela de prestação, cartão escolhido mostra "ainda não gravado" e fechar pede confirmação.
  Sem migração. Teste `tests/viagens-prestacao/conferir.js` passou. **Falta**: anexar o cartão certo da Renata no VGM-2026-030 pelo botão novo.

- **Páginas mais rápidas — etapa 3, banco (07/12, "seguir com os próximos passos").** Medido em produção (`pg_stat_statements`):
  tabelas pequenas (a maior de uso diário ~2 mil linhas), 152 MB todo em memória, nada falta de índice. A demora é a **1ª consulta em
  cada conexão** (catálogo frio): `fn_meus_vinculos` 2 ms quente × 409 ms de média; resumo do site público 100 ms × 716 ms. Feito:
  vínculos do menu guardados na aba por 10 min (`config.js`, renovados em segundo plano depois de 2 min; ida a "Sem acesso" limpa);
  `fn_publico_resumo_home` guarda o resultado 10 min em `publico_cache` (cálculo intacto em `fn_publico_resumo_home_calc`, sem grant;
  1ª chamada fria 613 → 1 ms; chamada só de leitura também responde); Patrimônio com uma chamada de permissões (`fn_pat_permissoes`,
  conferida igual às 4). Migrações `20261216_publico_resumo_home_cache` e `20261216_pat_permissoes` **aplicadas**. Testes: acessos (41),
  patrimonio-devolucao, medir. Não feito, de propósito: histórico sob demanda e índices (volume pequeno não pede); Relatórios e
  Produtos já pedem tudo em paralelo; recarga parcial em Viagens/Patrimônio (ganho pequeno: cada recarga já é uma etapa só).
  Enviada à `main` (930b163, junto com a troca de arquivos de Viagens de outra sessão). Com isso o plano de desempenho
  está fechado. **Falta**: conferir no site depois do deploy — números da página inicial do site público (2ª visita quase
  imediata) e Patrimônio abrindo para gestor e para quem só tem "Meus bens".

- **Viagens: trocar relatório e cartões de embarque antes de validar (07/12, pedido do dono).** Botões "Trocar" (relatório) e
  "Trocar"/"Remover" (cada cartão) no quadro do viajante e na janela de prestação, só com o protocolo aprovado/em prestação; motivo
  obrigatório; arquivo antigo fica no histórico ("Trocas e remoções"). Podem: o viajante, quem criou o protocolo, coordenação, super_admin e
  financeiro (com Viagens). Depois de "Confirmar realizado" nada muda. Também: Esc numa janela por cima não fecha mais o protocolo junto.
  Migração `20261216_viagem_prestacao_troca` (testada em Postgres local: `supabase/tests/viagens/rodar_troca.sh`, 27/27) e teste de tela
  `tests/viagens-prestacao/conferir.js` (4 telas × claro/escuro) passaram. Migração **aplicada pelo dono** no SQL Editor (07/12) e tela
  enviada à `main`. **Falta**: conferir no site uma troca real (protocolo em prestação) e o histórico "Trocas e remoções".

- **Páginas mais rápidas — etapa 2 (07/12, "seguir com os próximos passos").** Só tela e deploy, nada no banco.
  Visão Geral desenha só a guia aberta (`VG_RENDER`/`vgGarantir`; Alertas e Cobertura logo, pelo número na guia; a exportação desenha as que
  faltam) e Minhas tarefas não relê ao voltar antes de 1 min; Tarefas troca só o painel (menu montado uma vez, antes dos dados); janela do
  protocolo de Viagens em 2 etapas (eram 8 consultas em fila); código das 12 páginas grandes saiu para `js/<página>.js` (mapa 369 KB,
  relatórios 356 KB…: o navegador guarda e não recompila a cada visita); `.vercelignore` (113 MB do CNUC e pastas internas fora do site);
  `uc_acre`/`ti_acre`/`uc_zonas_acre` com 5 casas (gzip 0,76→0,28 / 0,64→0,40 / 0,21→0,17 MB). Medição (banco falso): Visão Geral 495→383 ms;
  demais iguais na 1ª visita. Testes passaram: visao-geral (ajustado: guias sob demanda; aceita `CHARTJS=` local), minhas-tarefas,
  kpi-graficos (15 telas), relatórios F/C/A, tdr-cartao, tdr-licitacao (2), viagens-prestacao, acessos, comunicados, guias.
  **Falta (precisa do banco, o Supabase MCP não conectou nesta sessão)**: contar linhas para decidir histórico sob demanda (viagens
  concluídas, lançamentos pagos antigos), índices e políticas com função por linha, contagem de Produtos por RPC, Patrimônio com uma RPC de
  permissões; recarga parcial depois de ação em Viagens/Patrimônio.

- **Páginas mais rápidas — Fase 1 + Fase 2 (itens 1 e 2) (07/12, pedido do dono).** Só tela e `vercel.json`, nada no banco.
  Cache com carimbo de versão (`scripts/carimbar-versao.js` + hook `.claude/hooks/carimbo.sh` que barra commit com carimbo
  desatualizado); Supabase em cópia fixa `js/vendor/supabase-js-2.120.0.js`; planilha/PDF/zip/shapefile só no clique (`dimaLib`);
  mammoth (643 KB, sem uso) saiu de TDRs; Manual e guias com `defer`; `preconnect` das fontes; uma leitura de `configuracoes_sistema`;
  último acesso sem esperar; sino uma vez só (em Viagens estava quebrado: a página tinha função com o mesmo nome). Cotação do
  Financeiro e transição de Viagens em segundo plano; consultas em paralelo em Produtos (8→4 etapas), Contratos, Atividades,
  Remanejamento e na janela do TDR. Medição com banco falso (`tests/desempenho/medir.js`, 100 ms por consulta), antes → depois:
  Financeiro 1258→263 ms, Produtos 950→469, Contratos 576→355, TDRs 407→268, Visão Geral 550→405; Visão Geral baixa 1,8 MB→0,96 MB,
  Produtos 2,0→1,2 MB, TDRs 1,8→0,8 MB (sem compressão). Testes de tela passaram (produtos-conferencia, visao-geral/minhas-tarefas,
  viagens-prestacao, tdr-licitacao, tdr-cartao, acessos, comunicados, guias). `tests/mapa/conferir.js` falha igual antes e depois
  (depende de serviços da internet). **Falta**: conferir no site depois do deploy (Rede do navegador: arquivos `?v=` com
  `max-age=31536000`); próximos passos do plano: Visão Geral carregar por guia, recarregar só o que mudou após ação (Viagens,
  Patrimônio, Tarefas), listas grandes com menos colunas/histórico sob demanda, scripts das páginas em arquivo próprio, índices e RLS no banco.

- **Disk IO do banco (06/12, aviso do Supabase).** O gasto era gravação: o último acesso em `usuarios` a cada página + uma linha em
  `audit_log` por gravação. Agora o último acesso grava no máximo 1×/hora (tela e app de campo) e a trilha ignora esses campos;
  as 9 rotinas do cron com `net.http_post` ganharam timeout de 60 s (fim do "Timeout of 5000 ms" falso). Migração
  `20261215_disk_io_acesso_auditoria` **aplicada** e conferida (teste em transação desfeita: só último acesso = 0 linha na trilha;
  telefone = 1). **Falta**: colar (opcional) `20261215_disk_io_sql_editor.sql` (limpeza diária do histórico do cron, 14 dias); amanhã
  conferir `net._http_response` sem timeout e o gráfico Reports › Database › Disk IO antes de pensar em aumentar o compute.
- **Login da Mikaela (04/12).** Erro 500 "Database error querying schema" = campos de texto do Auth em NULL na conta criada por SQL;
  corrigido colando `20261215_auth_campos_nulos_sql_editor.sql`. A tela de entrada agora mostra o motivo real da falha (rede × código do servidor).

- **TDR — ler o documento anexado e completar as seções (03/12, pedido do dono).** Botão **"Ler o documento anexado"** na aba Documento
  (modelo oficial, quem edita ou propõe): a IA acha no Word/PDF anexado o texto de cada seção, com o trecho de onde tirou, conferido no
  arquivo; a prévia marca só as vazias ou com pendência, quadro de campos só completa campos vazios, texto editável antes de gravar. Também
  na passagem para o modelo oficial (caixa "Em seguida, ler o documento anexado"). Migração `20261214_tdr_07_leitura_documento` **aplicada**
  (teste em produção, transação desfeita, 10 de 10 no 1.3.2-002); Edge Function **`ler-tdr-documento` v1 publicada** (recusa sem login: 401);
  tela conferida com dados de teste em Node. **Falta**: colar `20261214_tdr_07_leitura_documento_sql_editor.sql` no SQL Editor (chave com
  cascata para `tdrs`; sem ela tudo funciona, só a leitura de TDR apagado fica órfã) e **testar a leitura de verdade com login** no 1.3.2-002
  (a IA real ainda não rodou: precisa da sessão de uma pessoa).

- **TDR — editar seção de texto do modelo oficial (03/12).** No modelo oficial só os quadros tinham botão de editar; as seções de texto
  (1.2, 1.3, 1.6, 3…) mostravam só "Comentar" (pego no teste do 1.3.2-002). Agora cada seção de texto tem "Editar"/"Propor alteração" na aba
  Documento (`editarTexto`/`salvarTexto` → `fn_tdr_doc_salvar`, que já aceitava o código da seção). Só tela; banco testado em transação
  desfeita (revisão nova, pendência some). **Falta conferir na plataforma** com login.

- **Comunicados no Painel de Tarefas (03/12, pedido do dono).** Aba **Comunicados**: super_admin e coordenação escrevem mensagem + anexos
  (até 15 MB) para todos os usuários da plataforma de uma vez (consultores externos e fornecedores só se marcados), enviam agora ou
  **agendam**; **todo comunicado pede ciência** (botão na plataforma ou link pessoal no e-mail, `pages/comunicado.html`) e quem enviou vê
  quem leu e quem deu ciência, lembra quem falta, exporta CSV e retifica. Visão Geral › Minhas tarefas mostra os que aguardam a sua ciência.
  Migrações `20261213_tarefa_comunicados` + `_b_chave` **aplicadas** (teste em produção, transação desfeita, 10 passos ok); `enviar-email-tarefa`
  **v23 publicada** (o `drenar` respondeu ok). `_sql_editor` **colado e conferido** (sino tipo `comunicado` + trava de remover
  anexo de comunicado enviado). **Falta ver na plataforma de verdade**: mandar um comunicado de teste.

- **Visão Geral › Minhas tarefas vazia (03/12).** "Avaliações pendentes", "Vencimentos próximos" e "Produtos devolvidos" não mostravam nada
  porque as três funções davam erro em toda chamada (varchar × text; `extract(day from data − data)` da migração de 30/11) e a tela trocava
  o erro por "Nenhum…". Migração `20261212_visao_geral_minhas_pendencias` **aplicada** (testes em produção, transação desfeita, 6 passos ok);
  para o super_admin agora: 1 avaliação e 37 vencimentos (11 vencidos). Tela: erro aparece no quadro (`vgErroCarga`), quadro novo
  **Conferências pendentes** (`fn_conf_fila`), vencidos só até 90 dias. Teste `node tests/visao-geral/minhas-tarefas.js` ok.

- **Licitação: corrigir registro e anular rodada (02/12, pedido do dono: só super_admin, com senha, anular para engano).** Migração
  `20261211_lic_correcao_anulacao` **aplicada** (antes: 11 casos em produção numa transação desfeita, tudo certo); Edge Function `tdr-fase`
  **v2** publicada (ações `corrigir_licitacao`/`anular_licitacao`). Tela em `js/tdr-licitacao.js` (botões no quadro da licitação e nas rodadas
  anteriores; histórico antes/depois), relatórios T5/A5 sem rodada anulada, guia do Manual atualizado. Teste de tela
  `tests/tdr-licitacao/correcao.js` (18 conferências) e o antigo `conferir.js` passaram. Ainda não usado com licitação real.

- **Reunião: convidados sem cadastro e lembretes (02/12, pedido do dono).** Na tarefa de reunião, campo "Convidados sem cadastro"
  (e-mail; fornecedor com a observação "Fornecedor: X"). Recebem convite, atualização, cancelamento, lembretes (24 h e 1 h, também para a
  equipe) e o link da presença; nunca acessam a plataforma; "Responder" vai para quem criou. Migração `20261208_reuniao_convidados_lembretes`
  **aplicada**; `enviar-email-tarefa` (v22) e `presenca-emails` (v3) **publicadas**. Testado no banco em transação desfeita (gravar, recusa de
  e-mail de usuário, limite 30, e-mail inválido, histórico, fila de convite/atualização/retirada/cancelamento, presença, lembretes sem
  repetir) e o campo da tela num teste de navegador isolado. **Falta ver no painel de verdade** (criar uma reunião com um convidado seu).

- **Licitação: link do edital opcional e licitação já encerrada (02/12, pedido do dono).** Outra sessão (outra conta) aplicou no banco a
  `20261209_licitacao_unesco` (modalidades da UNESCO) **sem publicar a tela**: desde então a tela oferecia as modalidades antigas e o banco
  recusava todo envio. Esta sessão reconstituiu a migração no repositório, atualizou a tela para as modalidades da UNESCO e aplicou a
  `20261210_lic_retroativo_edital_opcional` (links opcionais, datas no passado, rodada `retroativo` sem aviso nem tarefa de contato).
  Testes: SQL em produção (transação desfeita, 7 casos) e `tests/tdr-licitacao/conferir.js` (tela, banco falso) — tudo certo.

- **Patrimônio: devolução assinada com senha e termo sem papel (02/12, pedido do dono, proposta aprovada).** Na entrega (uso contínuo
  ou empréstimo) quem recebe já aceitava com a senha; agora o termo mostra o quadro **Assinaturas** (entregou pelo login · recebeu com
  senha + código de verificação · recebeu de volta) na tela e no A4, sem linhas para assinar à mão. A devolução passou a exigir a
  **senha de quem recebe de volta** (gestor/coordenação; quem devolve não assina a própria) e gera o **termo de devolução TD-AAAA-NNNN**;
  encerra também o termo de uso contínuo; quem devolveu é avisado e vê o comprovante em Meus bens. Ramo `claude/patrimonio-assinatura-senha-0dde5b`.
  **Aplicado em 02/12**: migrações `20261208_pat_08_devolucao_assinada` e `_ropa`; Edge Function `patrimonio-termo` **v4** (respondeu
  ao teste); tipo `patrimonio_devolucao` no sino (o `_sql_editor` corrigido rodou pelo conector). Teste em produção numa transação
  desfeita: recusa sem permissão, segregação, bem que mudou de mãos, devolução assinada (bem no estoque, hash, evento, aviso), imutável,
  leitura sem IP, termo com quem emitiu, auditor (1 devolução antiga = info) e permissões — tudo certo; contador TD voltou ao 1.
  Tela: `tests/patrimonio-devolucao/telas.js` passou. Ainda não usado com bem real (hoje ninguém está com bem sob guarda).

- **"DIMA" fora dos e-mails, telas e documentos (02/12, pedido do dono).** Nome oficial = o de Dados do sistema: "Programa de
  Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá" (curto "Programa Resiliência APAs", assunto
  "[Resiliência APAs]"). Fonte única nas funções: `supabase/functions/_shared/projeto.ts` (regra no `CLAUDE.md`). Ramo
  `claude/gifted-dirac-6w17p5`. Migração `20261202_nome_programa` **aplicada** (texto alternativo da logo).
  **Publicado em 02/12** (conector, um por um): presenca-emails, cron-tarefas, enviar-email-tarefa (conferido letra por letra),
  cron-prestacao, prestacao-publica, notificar-unesco-conclusao (também tirou "Plataforma FundoBrasilONU"), enviar-email-viagem,
  enviar-email-produto, acesso-emails, conta-acesso, assinar-remanejamento, receber-email-tarefa — todas responderam ao teste vazio.
  Telas já na `main`. Depois, também publicadas: conferir-nota-tecnica (v8, autor do .docx do modelo), auditor-ia (v31) e
  chat-auditor (v23) — texto do auditor e do assistente; as duas recusam chamada sem sessão (401), como antes.

## Estado anterior — 29/11/2026

- **Orçamento nos 4 resultados (29/11, aprovado pelo dono).** R3 e R4 estavam sem orçamento porque as atividades foram
  ligadas ao resultado pelo 1º número do código, deslocado em relação à planilha "Plano de orçamento detalhado".
  Migração `20261207_atividades_resultado_plano` **aplicada** (ensaio antes em transação desfeita): 18 atividades trocaram de
  resultado, códigos/orçamento/saldo/TDR/contrato iguais. Agora: R1 US$ 650.506,72 (8) · R2 1.211.939,63 (10) · R3 408.838,72 (7) ·
  R4 111.011,68 (2); total 2.382.296,75 igual. `resultados.orcamento_usd` virou soma automática. **Não conferido nas telas no navegador.**
  **Diferença planilha × sistema é corte, não erro** (dono, 29/11): o sistema soma US$ 2,38 mi e a planilha US$ 3,0 mi; o que está
  na planilha e não no sistema (veículo, combate a incêndio, drones, parte dos valores) foi cortado. Não levantar de novo.
  Indicador "CAR analisados" da Matriz **movido para o R2** (Produto 2.1, código na tela 2.1·3; migração `20261207_matriz_car_r2`
  **aplicada**), igual à atividade 1.5.5; progresso mantido (601/500). Os indicadores do Produto 1.1 voltaram a começar em 1.1·1.

- **Conferência de gênero: pessoas por cor ou raça (29/11, opção A aprovada pelo dono).** A conferência de gênero guarda também
  pessoas por cor ou raça (IBGE). **Obrigatória** quando a entrega alimenta indicador de pessoas ligado ao ODS 18 (#10 Diversidade de
  participantes e #15 Capacitações inclusivas, que passou de "membros" para "pessoas"); opcional nos demais. A soma bate com o indicador
  e com a soma por sexo; a Matriz mudar o número reabre o gênero. A IA (`sugerir-conferencia` **v2 publicada**) só preenche contagem
  escrita ou coluna de cor/raça, nunca deduz. G2 ganhou a tabela por cor ou raça; auditor aponta "falta a contagem por cor ou raça (ODS 18)".
  Migrações `20261205_conferencia_raca` + `_ropa` **aplicadas** (TRAT-013 = dado sensível). Testes: banco (10 passos, produção em
  transação desfeita), tela (`tests/produtos-conferencia`) e G2 (folha) passaram. **Não testado com entrega real** (nenhuma entrega
  contribuiu ainda para #10/#15). Sugestão ao dono: pedir nos próximos TDRs/planos (1.3.1, 1.4.1, 2.1.9) participantes por sexo e cor/raça.

- **ODS 18 em 3 indicadores (29/11).** Migração `20261205_matriz_ods18` **aplicada**: Plano de adaptação (ordem 230), Diversidade de
  participantes (90) e Capacitações inclusivas (140) — os dois últimos com a condição de a contagem trazer cor/raça.

- **Visão Geral: guia "Ligações ODS e KM" (29/11).** Aba própria depois de Resultados: 4 números + teia (atividade → indicador → ODS e
  metas KM; clicar acende o caminho) ou lista em organograma (por atividade, ODS ou meta KM). Só leitura. Conferido com dados falsos
  (`tests/visao-geral/conferir.js`); **não conferido com os dados reais** no navegador.

- **Matriz × ODS/Kunming-Montreal e Atividades × Matriz revisadas com o dono (29/11), só dados, sem mudança de tela.**
  (A) Os 32 indicadores tiveram ODS e metas KM revistos linha a linha, cada vínculo com a meta que faz a ligação: KM 21/22/23 estavam
  trocadas (educação ≠ gênero ≠ participação), ODS 15 passou de 1 para 8 indicadores, KM 8 entrou no Resultado 2, saíram vínculos sem
  elo. Migração `20261205_matriz_ods_km_revisao` **aplicada** (30 alterados, 2 iguais; valores antigos no comentário).
  (B) Ligações atividade → indicador revistas pelo objeto dos TDRs: 41 incluídas (1.3.1 educação ambiental não tinha nenhuma) e 7
  retiradas. Migração `20261205_atividade_matriz_revisao` **aplicada**; as remoções (`_sql_editor`) **já aplicadas** pelo execute_sql.
  Atividades de apoio sem indicador: 1.6.4, 2.1.5, 2.1.7. **Pendente (depende do dono):** indicador #7 Infraestruturas sociais
  (ordem 60) e #25 Estação meteorológica (ordem 240) sem atividade; descrição da meta do #28 Qualidade da água (ordem 270) é cópia da
  do #26 ("% de hectares…") — esperar o texto certo antes de corrigir.

- **Conferência dos produtos pela ficha do usuário (29/11).** Erisson e Marilene Brazil designados como **reserva** na Matriz e em gênero
  (gravado no banco). Usuários › aba Acessos ganhou o quadro "Conferência dos produtos" (não confere / reserva / titular por parte),
  que grava por `fn_conf_designar` como o "Quem confere" de Produtos. Conferido no navegador com dados falsos.

- **Auditoria: ação por tipo de achado, fechamento automático e ciente (29/11).** (A) Cada tipo de achado tem um botão que leva à tela
  onde se resolve (lançamento, protocolo de viagem, indicador, atividade, remanejamento com a atividade de destino, incorporação de bens,
  quem confere, TDR); as telas passaram a aceitar esses endereços. (B) `auditor-ia` v30 **publicado** + migração
  `20261129_auditoria_fechar_ciente` **aplicada**: ao fim de cada auditoria os achados das execuções anteriores que não voltaram viram
  "resolvido" e os repetidos "ignorado" (salvo agente com erro, tarefa aberta ou proposta pendente). Teste em transação desfeita: os abertos
  antigos cairiam de 1.448 para 96. **Só vale a partir da próxima auditoria** (a de hoje foi com a v29, sem o registro dos agentes).
  **Primeira auditoria na v30 (29/11, 22:50):** nenhum agente falhou; 816 achados antigos resolvidos, 734 repetidos fechados; ficaram
  abertos só 6 antigos presos a propostas pendentes. A nova tem 152 achados (88 "aprovado sem mapeamento na Matriz": antes o limite de
  50 escondia metade).
  (C) "Marcar como ciente…" nos informativos, herdado pela próxima auditoria. Tela conferida no navegador com dados falsos; as telas de
  destino só pela sintaxe.

- **Auditoria → conferência da Matriz (29/11).** Nos 45 achados "aprovado sem mapeamento na Matriz", quem confere (Luciana) vê o botão
  "Conferir na Matriz" (abre a conferência em Produtos Entregues) e "Conferir em sequência" (fila só com a Matriz pendente); os demais veem
  quem confere. Concluir a conferência resolve o achado sozinho; "não contribui" também conta e o auditor (v29) não o aponta de novo.
  Migração `20261129_auditoria_conferencia_matriz` **aplicada** (testada em transação desfeita). A abertura pela tela de Produtos não foi
  conferida no navegador (só a sintaxe); a Auditoria foi, com dados falsos.

- **Auditoria: contrato, fornecedor e produto completos em cada achado (29/11).** Linha "Contrato · Fornecedor" na lista e, ao abrir,
  quadro com produto (descrição inteira), contrato (objeto), fornecedor, atividade e TDR, com links (`fn_auditoria_contexto`, migração
  `20261129_auditoria_contexto` **aplicada**). O `auditor-ia` (v28) também deixou de cortar o texto das descrições com "..." (vale da próxima auditoria em diante).
- **Teste de modelos na leitura da entrega (29/11).** Maior entrega (32 páginas): Opus US$ 0,18 achou a divergência Tabela 1 × Anexo I;
  Sonnet 5.5 US$ 0,08 e Haiku 5.5 US$ 0,006 não acharam. Decisão: manter o Opus na leitura da entrega. Função de teste desligada.

- **Auditoria → Tarefas, Fase 3 (29/11).** Quadro "Acompanhamento das tarefas" na lateral da Auditoria: em tratamento, atrasadas,
  paradas (7+ dias sem movimento), voltaram; lista do que pede ação com botão **Cobrar** (abre um comentário sugerido para a tarefa,
  a pessoa revisa e envia; o responsável recebe sino e e-mail). Assistente (`chat-auditor` v11, deploy 22) com a ferramenta
  `acompanhar_tratamento` e o cartão "Como está o tratamento dos achados?" (no lugar de "Remanejamentos em aprovação").
  Migração `20261129_ia_acompanhamento` **aplicada** (testada em transação desfeita); tela conferida com dados falsos.

- **Auditoria → Tarefas, Fase 2 (29/11).** Botão "Propor tarefa" em cada achado (abre o cartão numa janela; nada é criado sem o ok),
  quadro "Propostas aguardando o ok" na lateral, linha "Em tratamento na TR-… · responsável · prazo" / "Voltou a aparecer depois da
  TR-…" / "Proposta aguardando o ok" em cada achado; achado repetido numa auditoria nova já nasce ligado à tarefa aberta. Prazo em
  dias úteis. A regra de propor saiu do TypeScript para `fn_ia_propor_tarefas` (mesma para o assistente e o botão).
  Migração `20261129_ia_propostas_fase2` **aplicada** e testada em produção (transação desfeita); `chat-auditor` v10 no ar
  (deploy 21); tela conferida com dados falsos (claro e escuro). **Próximo:** Fase 3 (o assistente acompanha o tratamento: cobra
  prazo vencido, avisa achado que voltou).

- **Assistente da Auditoria (27–28/11).** `chat-auditor` v9 no ar (deploy 20): só super_admin/coordenação (antes a chave
  pública abria contratos com CPF/CNPJ); ferramentas só de leitura pelo login da pessoa (achados, saldo, extrato, contratos, TDRs,
  execução direta, remanejamentos, produtos, viagens, tarefas, pessoas com nome aproximado); conversas gravadas (`ia_conversas`/
  `ia_mensagens`, retenção 1 ano, TRAT-009), limite 30/h e 150/dia, quadro "Consumo do assistente" (custo estimado), painel novo
  estilo Gemini com streaming, tabelas, links e avaliação (`js/auditoria-assistente.js`). **Auditoria → Tarefas, Fase 1:** o
  assistente só PROPÕE (cartão no chat); a tarefa nasce só por `fn_ia_proposta_aprovar` com a sessão de quem pediu, ligada à
  atividade e ao TDR, uma subtarefa por achado; concluir a tarefa resolve os achados. Migrações `20261128_ia_*` **aplicadas**;
  testado em produção pelo dono (28/11). Os testes consumiram TR-092 e TR-093. Fase 2 feita em 29/11 (acima).

- **Viagens: prestação de contas por viajante e bloqueio no banco (29/11).** Num protocolo com vários viajantes, cada um fica em
  dia sozinho (relatório + cartões de embarque se houve passagem comprada; comprovante de devolução das diárias enviado, se não
  viajou). Bloqueia novas viagens com 1 protocolo a mais de 15 dias de atraso depois do prazo (retorno + 5) ou com 2 protocolos em
  aberto. Migração `20261204_viagem_prestacao_viajante` testada em produção dentro de transação desfeita (10 passos ok; VGM-2026-021:
  quem devolveu fica livre, o colega segue pendente). Tela de Viagens, `cron-prestacao` e `prestacao-publica` (função e página)
  alterados; `tests/viagens-prestacao/conferir.js` 26 ok. **No ar:** migração **aplicada**, `cron-prestacao` v17 e
  `prestacao-publica` v16 publicadas. O e-mail diário (08:00 UTC) avisa os atrasados atuais (VGM-025 bloqueado; 030, 027 e o
  viajante do 021 que não devolveu, aviso de prazo vencido). **Falta:** olhar a tela com login real depois do deploy da Vercel.

- **Visão Geral: gráficos revistos e paletas de cor (29/11).** Proposta com 3 caminhos e prévia navegável aprovadas pelo dono (Solução 3,
  "painel de perguntas", desenho próprio em SVG; artifacts "Gráficos da Visão Geral" e "Prévia da Visão Geral"). Saíram 6 gráficos que repetiam
  outra guia (rosca do orçamento, TDRs por fase, Projeto em US$, Acumulado, halteres, situação do saldo em Alertas); entraram Ritmo de execução,
  grade de atividades, Esteira de TDRs (dias na fase e gargalo), TDRs por responsável em tabela (parados > 30 dias), Atividades e seus TDRs em
  etiquetas, Dinheiro × metas, mapa de fornecedores, meses a vencer no mensal, "Vencem em 30 dias" e Régua de consumo (no lugar das bolhas). Cada
  gráfico tem uma frase de leitura. Seletor "Cores dos gráficos" com 5 paletas (Institucional, Okabe-Ito, Paul Tol, Terra, cinza), claro e escuro.
  Migração `20261203_projeto_data_fim` **aplicada** (coluna em Dados do sistema). Teste `tests/visao-geral/conferir.js` ok (6 guias × computador/
  celular × claro/escuro, 5 paletas, cliques). **Falta:** preencher em Dados do sistema a data do acordo (hoje vazia em produção) e a data prevista
  de encerramento — sem elas o Ritmo mostra só o pago acumulado; olhar com login real depois do deploy; exportar (PDF/Excel/PowerPoint) com dados reais.

- **Painel do imóvel do CAR no estilo da mesa (28/11, noite).** Maquete aprovada pelo dono; aplicada às seis abas: cabeçalho claro com
  o nome/tipo do imóvel, abas só texto, números sem caixa colorida (filete em cima), listas rótulo × valor, notas cinza, ícones SVG,
  tema claro/escuro e celular em tela cheia. O nome do titular agora só aparece no botão "Ver titular e documento" (antes era buscado
  — e registrado — a cada imóvel aberto). `tests/mapa/conferir.js`: 106 ok (fotos de cada aba em `tests/mapa/saida/car-painel-*.png`).
  **Falta:** olhar com login real depois do deploy.

- **CAR analisado pelo projeto + acerto da Matriz (28/11, noite).** Lidos os 61 relatórios aprovados da atividade 1.5.5: 601 imóveis
  únicos com análise individual do CAR (RAT/notificação), todos com código. Tabela `car_analises` (853 registros, imóvel × entrega),
  migrações `20261202_car_analises` e `_b_carga_matriz` **aplicadas** (teste `supabase/tests/mapa/20_car_analises.sql`, 10 passos em
  produção, transação desfeita). **Matriz** "Imóveis com CAR analisados": 725 → **601/500**, a pedido do dono e registrado no nome dele
  (587 e 138 eram estudos de sobreposição CAR × CAR → "não contribui"). **Mapa**: camada "Imóveis trabalhados pelo projeto" no painel
  CAR (cor por situação) e aba "Projeto" no painel do imóvel (`js/mapa-car-projeto.js`); `tests/mapa/conferir.js` 100 ok; conferido com
  os dados reais (696 imóveis desenhados, nenhum sem geometria no SICAR). Manual atualizado.
  **Falta:** tela para registrar os códigos de um produto novo de CAR (em Produtos/conferência; a função já existe); pedir aos
  consultores as planilhas de 4500571663/705 P2 e 659 P2 (códigos incompletos no PDF) e os GeoPackage (uso do solo 2008, APP,
  fogo, áreas candidatas) para virar camadas; olhar a camada com login depois do deploy.

- **Mapa (29/11, depois):** migração `20261129_mapa_geometria_criar` **aplicada** no Supabase (teste de 9 passos em transação desfeita:
  todos ok; nada ficou no banco). 3D cinza corrigido: a imagem Esri fica no nível 17 (acima disso a Esri devolve quadros cinza).
- **Produtos — leitura da entrega contra o contrato e o TDR (29/11):** (1) **ficha do produto** (o que deve conter: itens, formato,
  assinatura, anexos) que a IA propõe do TDR + contrato e o responsável confirma; (2) **triagem no envio**, no navegador (produto errado,
  protocolo de e-mail, sem assinatura, escaneado, parecido/igual a outro produto, anexo da ficha faltando; bloqueia só vazio/ilegível/repetido,
  o resto pede justificativa); (3) **parecer de aderência** da IA item a item com trecho conferido no arquivo, concordância de quem avalia e
  "Usar no despacho de devolução" (fornecedor não vê). Migrações `20261201_produto_aderencia` (+ `_b_ropa` TRAT-014, `_c_calibracao`,
  `_d_triagem` — exige triagem nas entregas criadas a partir de 29/11 05:00 UTC, `_e_auditor`), Edge Function `aderencia-produto` v2,
  `auditor-ia` v27 (agente 12). Testes: banco (transação desfeita, `supabase/tests/produtos/30_aderencia.sql`), impressão navegador × servidor
  (`tests/produtos-aderencia/impressao.js`) e telas com banco falso (`tests/produtos-aderencia/conferir.js`). Pesquisa no GitHub: não há
  verificador pronto; ideias de CheckEval/ARCCS (lista sim/não, 4 vereditos) e langextract (trecho conferido); docling/marker descartados (Python).
  **Teste com o histórico (29/11, amostra de 3 contratos, 16 entregas):** impressão digital das 106 entregas; 17 fichas propostas (todas com
  os trechos achados no TDR/contrato); 11 pareceres + 1 entrega sem arquivo legível. As 4 devolvidas lidas foram apontadas (sem documento
  técnico; arquivo do Produto 1 no Produto 3 = objeto "fora" + idêntico; sem assinatura e formato; plano sem matriz de responsabilidades e
  comunicação). As 8 aprovadas deram "corresponde ao produto"; 5 delas com algum item "não atende/não encontrado" (a IA é exigente: cabe a
  quem avalia discordar). Custo: US$ 0,94 (fichas) + US$ 1,51 (pareceres). Corrigidos no caminho: limite de 2 s de CPU e de 150 s da
  Edge Function (leitura até 60 páginas, tarefa em segundo plano, streaming, PDF escaneado por link) e falso alarme de arquivo repetido
  com entrega devolvida. **O saldo da conta da Anthropic acabou** no meio (4 pareceres com "credit balance is too low") — afeta toda IA
  da plataforma. Depois de recarregar: `update aderencia_calibracao_fila set situacao='pendente' where resultado->>'erro' like '%credit%';`
  e chamar `aderencia-produto {acao:calibrar}` uma vez por item.
  **Falta:** (1) recarregar o crédito da Anthropic; (2) teste com login real (montar ficha, registrar entrega, ver o parecer); (3) responsáveis
  confirmarem as fichas (as 17 do teste já aparecem como "Ficha a revisar"; 100 produtos a entregar em 27 contratos sem ficha).
- **Mapa: relevo em 3D (29/11).** Botão "3D" abre o enquadramento numa visão 3D à parte (MapLibre GL 5.6.0, terreno Terrain Tiles da AWS,
  imagem Esri, sombreamento, exagero 1×–6×, altitude no cursor, camadas ligadas por cima, "Voltar ao mapa" no mesmo lugar). Conferido na
  Serra do Divisor. Manual atualizado. **Falta:** olhar com login real.
- **Mapa → WebGIS, etapa D (28/11): desenho e análise.** "Editar no mapa" das áreas/trilhas (Geoman, com encaixe), "Desenhar área/trilha"
  nova (coordenação, salvar com senha) e **Analisar área** (desenho, arquivo ou feição + faixa; UC, TI, PA, municípios, ZEE II/III, PRODES,
  alertas, focos, embargos, ASV, CAR; relatório A4; nada guardado — dono aprovou em 28/11). Guia v5 e Manual. Plano A–D concluído.
  **Falta:** testar com login real (salvar desenho novo, análise com SIGUC/SICAR de verdade); etapa E só se houver lentidão.
  **Aplicada em 29/11:** `supabase/migrations/20261129_mapa_geometria_criar.sql` (função `fn_mapa_geometria_criar`, registra a
  criação de desenho no histórico; a tela já chama e, sem ela, usa a inclusão direta) e rodar `supabase/tests/mapa/10_geometria_criar.sql`
  em transação desfeita (`begin; <migração>; <teste>; select * from zz_teste_mapa order by passo; rollback;`).
- **Mapa → WebGIS, etapa C (28/11): dados.** Painel "Neste ponto" à direita (todas as camadas no ponto clicado, com PRODES/IBGE pelo
  servidor), tabela de atributos (Tabulator), seleção por retângulo e dentro de uma área, exportar CSV/GeoJSON/KML, "Copiar link" da
  vista e vistas salvas. Guia "Mapa" v4 e Manual atualizados. `tests/mapa/conferir.js`: 89 ok. Nada no banco.
  **Falta:** olhar com login real; etapa D (desenhar/editar no mapa com Geoman, Analisar área — depende da decisão F-1, entorno).
- **Mapa → WebGIS, etapa B (28/11): tela nova.** Mapa na área toda, trilho (Catálogo, Camadas ativas, Alertas, Projeto, Ferramentas),
  gaveta, busca (UC/TI/assentamento/município/ponto/CAR/coordenada, só dados da plataforma), barra de status (graus, UTM, escala) e
  celular com folha de baixo; menu da plataforma recolhido no mapa. Saíram a barra de abas, o painel fixo e o minimapa. Guia "Mapa" do
  Aprender (v3) e Manual atualizados. `tests/mapa/conferir.js`: 81 ok. Nada no banco. Dono aceitou as 5 recomendações do plano.
  **Falta:** olhar com login real; etapa C (painel de detalhes único, tabela de atributos, seleção, exportar, link da vista).
  **Pendente do dono:** Analisar área (etapa D) × decisão F-1.
- **Mapa → WebGIS, etapa A (28/11):** plano em `docs/mapa/plano-webgis.md` (proposta com maquete no artifact "WebGIS do DIMA").
  Feito, sem mudança visível: catálogo único de camadas (`js/mapa-catalogo.js` + `js/mapa-catalogo-camadas.js`, a legenda já vem
  dele), `esc()` no lugar das 12 cópias, Turf/Chart.js com versão fixa, importação .xlsx em ExcelJS (SheetJS saiu), `renderPagina`
  em 11 partes. Corrigido: opacidade e legenda do PRODES até 2007. `tests/mapa/conferir.js`: 74 ok. Nada no banco.
  **Próximo:** etapa B (nova tela). **Falta o dono responder** as 5 decisões do fim do plano (inclui Analisar área × decisão F-1).
- **Produtos — conferência da coordenação antes do pagamento (28/11):** aprovar a entrega leva a "Em conferência"; Luciana confere a
  Matriz e Larisse o gênero (marcador 0–3 + pessoas por sexo), nunca quem aprovou; as duas concluídas ⇒ lançamento a pagar + e-mail à
  UNESCO. Devolver à avaliação técnica, "Completar histórico" (97 aprovadas antes, conferência retroativa) e "Quem confere" (super_admin).
  Migração `20261130_produto_conferencia` (+ `_sql_editor`) com 12 testes no banco (transação desfeita) e tela conferida com banco falso
  (`tests/produtos-conferencia/conferir.js`). Protótipo aprovado: artifact "Conferência do produto".
  **Sugestão por IA no ar (28/11):** Edge Function `sugerir-conferencia` v1 (Claude Opus 5.5) lê os arquivos da entrega e sugere
  indicadores/valores ou marcador + pessoas por sexo (nunca pelo nome); "Usar a sugestão" preenche, a conferente decide; ROPA TRAT-013.
  Testada só com resposta simulada e recusa sem login (401).
  **Relatórios e Auditor no ar (28/11):** G1 Gênero nos produtos, G2 Pessoas por sexo nos indicadores (grupo Matriz), G3 Conferência da
  coordenação (`fn_rel_conferencias`); `auditor-ia` v26 com o agente 11 (`fn_auditoria_conferencia`). Hoje o Auditor acha 3: sem reserva
  para Matriz e para gênero (baixo) e 97 aprovadas sem as duas conferências (info). Testes no banco (transação desfeita) e folha A4 em retrato
  e paisagem (`tests/relatorios/rodar.js --semente sementes/conferencia.js --ids G1,G2,G3`; nesta máquina o `python3` não existe — subir um
  servidor de arquivos em Node e passar `--porta`). **Falta:** (1) teste com login real (aprovar um produto, Luciana e Larisse conferirem e
  pedirem a sugestão; olhar os logs da `sugerir-conferencia` na primeira chamada; rodar a auditoria); (2) escolher as reservas em
  "Quem confere"; (3) recorte de jovens nos indicadores que pedem (decisão do dono); (4) PDF escaneado não é lido pela IA (só texto).

- **TDRs — cartão redesenhado (29/11):** linha do tempo com a data de cada fase (de `tdr_acoes`), valores numa faixa sem caixas e
  contrato em uma linha compacta com barra fina. Só tela (`pages/tdrs.html`, `css/tdrs.css`), nada no banco. Conferido com banco falso
  (`tests/tdr-cartao/conferir.js`, computador/celular × claro/escuro). **Falta:** olhar com dados reais (TDRs antigos sem registro de fase
  mostram "—").
- **Mapa — etapa 6 (29/11): migração do Mapa das UCs concluída.** Abas numa faixa com setas, **Imprimir mapa** (folha A4 com o fundo, as
  camadas e a legenda da tela), **preferências do mapa na conta** (migração `20261129_mapa_etapa6_preferencias` aplicada) e tela cheia
  com gaveta, alfinete e tecla F. `tests/mapa/conferir.js`: 66 ok. **Falta:** testar com login real (salvar ponto, PRODES e titular no
  relatório do CAR, Monitoramento com dados do SIGUC, imprimir, preferências em dois aparelhos). Ficaram para depois: aparência das UCs/TIs/
  municípios (C3, C4, C5, C8). Dependem do dono: Sentinel-2 (Copernicus) e Planet (assinatura).
- **Mapa — etapa 5 (dados do SIGUC) (28/11, noite):** API somente leitura no SIGUC (`api-dados-ambientais`, migration 369, já
  aplicada e publicada) e ponte `siguc-dados` no DIMA (publicada; chave criada no banco do DIMA). Aba **Monitoramento** (alertas DETER,
  focos, filtros, resumo, atualização a cada 5 min, análise do alerta), **linha do tempo** e Código Florestal + embargos no relatório do
  CAR. `tests/mapa/conferir.js`: 58 ok. **Falta:** testar com login real. Próximas (etapa 6): impressão e conta (F3, A9, A1, A8).
- **SIGUC — DETER consertado (28/11, noite; migration 370 de lá):** o agendamento mandava "<SERVICE_ROLE_KEY>" no lugar da chave
  (nunca rodou sozinho), a busca pegava 200 alertas quaisquer (antigos) e a data do evento caía na data da coleta. Corrigido e
  publicado; entraram 242 alertas reais (14/10 a 17/11). O deploy automático do SIGUC falhava desde 27/10 (faltava `--yes`): corrigido.
  Data e tipo dos DETER antigos corrigidos com autorização do dono (2.253 registros). O DIMA vê 178 alertas reais em 30 dias.
  Padrão do DIMA para alertas: 30 dias (o INPE publica com ~10 dias de atraso; mais recente hoje: 17/11).
- **Mapa — etapa 4 (CAR) (28/11, noite):** CAR por UC, município ou assentamento (com "incluir o entorno"), "Ver CARs deste
  assentamento", analisar e marcar todos os visíveis, ZEE no imóvel e **relatório do CAR refeito** na folha A4 com mapas de verdade
  (satélite, grade UTM, escala, localização). `tests/mapa/conferir.js`: 43 ok. **Falta:** testar com login real (PRODES no relatório,
  titular); etapa 5 (API do SIGUC: alertas, focos, Código Florestal, embargos). **Sentinel-2 adiado**: o cadastro no Copernicus travou
  no captcha; retomar quando der (criar conta, cliente OAuth, `CDSE_CLIENT_ID`/`CDSE_CLIENT_SECRET` na Vercel).
- **Mapa Interativo — migração do Mapa das UCs do SIGUC (28/11, noite).** Inventário validado pelo dono em
  `docs/mapa/inventario-siguc.md` (alertas/focos lidos do SIGUC por API; sem área desenhada, brigadas, ocorrências e estações).
  **Etapa 1 no ar**: medir, minha localização, escala, legenda única, rótulo da imagem, rios do IBGE (BC100 Acre), imagem do
  dia da NASA, KML/KMZ, janela configurável e cor por atributo das camadas, dado pessoal das camadas separado no banco.
  Corrigido junto: PRODES do CAR (estava sempre vazio; `prodes-proxy` v13), senha do mapa conferida no servidor (Edge Function
  `mapa-confirmar` v1), titular do CAR só por função com registro. Migração `20261128_mapa_etapa1_a` aplicada; ROPA TRAT-010/011.
  **Falta:** (1) ~~colar o _b_sql_editor~~ aplicado (conferido 29/11); (2) testar com login real: salvar ponto com senha, abrir
  PRODES de um imóvel CAR; (3) renovar a credencial do Copernicus (Sentinel-2) no painel do Copernicus — no SIGUC dá 401;
  (4) ~~etapa 2~~ feita (abaixo). Defeitos do SIGUC achados (NASA, IBGE, MapBiomas, servidores abertos) estão no inventário.
- **Mapa — etapa 2 (28/11, noite), na main:** MapBiomas de qualquer ano pela API da plataforma MapBiomas (o bucket público fechou
  e o MapBiomas do DIMA e do SIGUC estavam em branco), Esri Wayback e **comparar imagens** (cortina). Servidores `/api/sentinel` e
  `/api/planet` na Vercel (primeiras funções da Vercel do DIMA), com trava de origem. **Falta:** criar a conta do DIMA no Copernicus
  e pôr `CDSE_CLIENT_ID`/`CDSE_CLIENT_SECRET` na Vercel do DIMA; conferir em produção que a Vercel publicou as funções
  (`/api/sentinel?bbox=…` deve responder "sem-credenciais" até lá). Conferido em produção: publicado.
- **Mapa — etapa 3 (28/11, noite), na main:** abas Assentamentos (INCRA), Meio Físico e ZEE; zonas de manejo na aba de UCs;
  janela da UC com gestão e plano de manejo (contato pessoal tirado do arquivo público); resumo das TIs; limite do Acre local.
  Corrigido: a aba de UCs deixava de montar o painel depois de usar "Minha localização". ~33 MB de dados novos em `data/`.
  **Falta:** aparência das UCs/TIs (colorir por tipo, bloco Aparência, rosca, municípios) — de baixo valor, ficou para depois;
  próxima é a etapa 4 (CAR: por município e assentamento, Código Florestal, embargos, relatório com mapas reais).
- **TDR — Fase 4 (relatório, IA e auditor) NO AR (29/11/2026) — plano do TDR concluído.** Migração `20261129_tdr_06_auditor`;
  Edge Functions `analisar-tdr` v27 e `sugerir-correcoes-tdr` v17 (leem o texto da revisão do documento) e `auditor-ia` v25 (agente
  "TDR (documento)": UNESCO sem marco, arquivo sem SHA-256, proposta > 15 dias, comentário > 30 dias, pendência depois de submetido,
  TDRs ainda no provisório). Botão "Histórico (A4)" na aba Documento. Hoje o auditor acha só 2 registros informativos (11 TDRs na
  UNESCO de antes da ferramenta; 10 em elaboração no provisório). As três funções sobem (401 sem login). **Falta:** teste com login
  (rodar a auditoria, analisar um TDR submetido no modelo oficial, gerar o Histórico A4 e imprimir); textos integrais dos anexos fixos.
- **TDR — Fase 3 (ida e volta do Word) NO AR (29/11/2026).** Migrações `20261129_tdr_05_word` + `_05b_download` aplicadas; módulo
  `js/tdr-docx.js`. Aba Documento: "Baixar Word" (seções em caixas do Word com etiqueta), "Enviar Word editado" e "Registrar retorno da
  UNESCO" (lê as caixas, aceita as marcas de revisão, traz comentários, prévia com conflitos, grava arquivo + propostas/revisão numa
  transação). Corrigido junto: o registro de download da Fase 1 nunca funcionava. 6 testes no banco passaram; ida e volta conferida no
  navegador (arquivo válido, sem mudança = nada; com marcas, linha nova e comentário = lido certo). **Falta:** (1) abrir o Word gerado
  no Microsoft Word de verdade, editar e enviar com login (não há Word nesta máquina de testes — conferido só com JSZip e mammoth);
  (2) Fase 4 (relatório A4 do histórico, IA lendo a revisão, regras do auditor); (3) textos integrais dos anexos fixos quando chegarem
  os modelos em Word.
- **TDR — Fase 2c (modelo PJ de serviços) NO AR (29/11/2026).** O dono enviou a RFP de serviços (Edital UNES 2604/2026, ATER).
  Migração `20261129_tdr_04_pj_servicos` aplicada: modelo `pj_servicos` (TR no Anexo III), quadro "Dados da solicitação de proposta",
  produtos por parcela (%), equipe mínima, habilitação técnica, pontuação técnica com total do quadro (700 no modelo), matriz de riscos
  padrão (11 riscos genéricos; o de comercialização, próprio do ATER, ficou de fora). 9 testes no banco passaram. TDR PJ escolhe entre
  bens e serviços na passagem. **Falta:** (1) teste com login; (2) conferir com a coordenação os textos padrão que generalizei (3.1 a)–g),
  3.2 "experiência na área do objeto", 6.1 sem o parágrafo de extensão rural); (3) Fase 3 (.docx) — precisa dos modelos em Word.
- **TDR — Fase 2b (editores de quadros e tabelas) NO AR (29/11/2026).** Migrações `20261129_tdr_03_quadros` + `_03b_numero_inteiro`
  aplicadas. Cada quadro/tabela do modelo oficial tem "Editar" (elaboradora: revisão nova) ou "Propor alteração" (demais: vai para
  decisão); o banco valida e limpa os dados pelo esquema; proposta de quadro mostra antes e depois. **Trava**: TDR no modelo oficial
  com pendência não é submetido, não vai à UNESCO nem é aprovado (`MODELO_PENDENTE`). 15 testes no banco (transação desfeita)
  passaram; editores conferidos com dados simulados (produtos, critérios com faixas, lotes, marcações; computador e celular).
  **Falta:** (1) teste com login: passar um TDR para o modelo, preencher quadro e produtos, propor como técnico, aceitar como
  coordenação, tentar submeter com pendência; (2) Fase 2c (modelo PJ serviços, aguarda o dono); (3) Fase 3 (.docx de ida e volta).
- **TDR — Fase 2a (modelos oficiais) NO AR (29/11/2026).** Migração `20261129_tdr_02_modelos` aplicada: modelos PF (edital de
  consultor individual) e PJ bens (convite de licitação) no banco, publicados e imutáveis; TDR PF novo nasce no modelo oficial;
  "Passar para o modelo oficial" na aba Documento (`fn_tdr_doc_migrar`, revisão nova, nada se perde); "Pendências do modelo"
  (`fn_tdr_doc_conferir`, só avisa); seções numeradas, quadros e tabelas só leitura. 16 testes no banco (transação desfeita)
  passaram; tela conferida com dados simulados (claro/escuro, celular). Os 24 TDRs seguem no modelo provisório até alguém passar.
  **Falta:** (1) testar na tela com login: passar um TDR PF e um PJ para o modelo e ver as pendências; (2) **Fase 2b** — editores
  dos quadros e tabelas (produtos, critérios, lotes, entregas, riscos, Anexo VIII) e trava das pendências no submeter;
  (3) Fase 2c — modelo PJ de serviços. **Falta do dono:** modelo PJ de serviços, convite PJ em .docx (textos integrais dos
  anexos fixos, Fase 3) e conferir com a coordenação os textos padrão (1.5, 1.7, 3.1, 3.2, 5.2, 8 e a matriz de riscos).
- **TDR — Fase 1 (documento com revisões, propostas e comentários) NO AR (29/11/2026).** Migrações `20261129_tdr_01_documento` + `_01b`
  aplicadas, `corrigir-tdr` v15 (IA só propõe), aba **Documento** em `pages/tdrs.html` (`js/tdr-documento.js`), revisão guiada gravando pelo
  documento. 24 TDRs em construção com a revisão 1. 19 testes no banco (transação desfeita) passaram. **Falta:** (1) ~~colar o _sql_editor~~ aplicado (conferido 29/11); (2) testar na tela: técnico
  propõe, coordenação aceita/recusa, elaboradora salva direto, comentar/responder/resolver, comparar revisões; (3) TDR modelo PF/PJ (Fase 2: editor
  por seções com as seções oficiais) e Fase 3 (.docx).
- **TDR — Fase 0 (fluxo de fases) NO AR (29/11/2026).** Migração `20261129_tdr_00_fluxo_fases` aplicada, Edge Function nova
  `tdr-fase` (v1) e `analisar-tdr` (v26), `corrigir-tdr` (v14), `importar-arquivo-drive` (v14) publicadas, tela `pages/tdrs.html`.
  Regras no CLAUDE.md ("TDR — fases, devolução e rastro"). 22 testes no banco (transação desfeita) passaram. 7 dos 8 TDRs em
  `enviado_unesco` corrigidos para `em_revisao_unesco` (o 1.5.2-002 não tem valor e ficou). **Falta:** (1) ~~colar o _sql_editor~~ aplicado (conferido 29/11); (2) teste real na tela:
  submeter, devolver com motivo, enviar à UNESCO, aprovar, contratar, retirar anexo — não deu para entrar na plataforma pelo navegador
  da sessão; (3) Fase 1 do plano (revisões e propostas no banco) e o TDR modelo PF/PJ que o dono vai enviar (trava a Fase 2).
- **TDR — construção do documento com rastro:** especificação em `docs/tdr/plano-construcao.md`; protótipo (PF e PJ) publicado como
  artifact "Construção do TDR". Decisões D1–D5 do dono.

- **Mini gráficos nos números do topo (28/11, noite), na main:** fases 1–3 em 15 telas, cada quadro com gráfico + frase de leitura
  (`js/kpi-graficos.js`; regras no CLAUDE.md). Desligar tudo: botão **"Gráficos"** acima dos números de cada tela ou a caixa
  "Gráficos nos números do topo" no menu do usuário (os dois sincronizados).
  Conferido com banco falso (`tests/kpi-graficos/conferir.js`, Edge): 15 telas × 3 larguras × 2 temas + a caixa. Ficaram sem gráfico
  de propósito: Usuários, ROPA, Presença e Diagnóstico. **Falta:** conferir com dados reais. Mudança de contagem: TDR em licitação saiu
  de "Em andamento"; "Atrasados" não conta cancelado. Corrigido junto: a Auditoria parava se o banco respondesse antes de
  `js/auditoria-assistente.js` carregar (`setChatExecucao` ainda não existia); agora a execução fica em `window._auChatPendente`.

- **Lista de presença — relatório (28/11, fim da tarde), no ar:** PDF A4 **sempre em paisagem**, uma página por reunião, todos os
  campos (sexo, raça e idade para coordenação/super_admin) e **resumo por sexo e faixa de idade** de cada reunião (+ resumo geral
  quando exporta várias). Rótulo **"Convidado externo"** no lugar de "Não convidado(a)"; quem não tem conta = **"Sem cadastro"**.
  Migração `_e_relatorio` (`fn_presenca_exportar` devolve `resumos`). Conferido no navegador com dados simulados.
- **Lista de presença — ajustes de 28/11 (tarde), no ar:** marca **"Não convidado(a)"** (gravada na assinatura, `convidado_inicial`)
  e **faixa de idade** obrigatória (até 17 · 18–24 · 25–29 · 30–39 · 40–49 · 50–59 · 60+ · prefere não responder). Migrações
  `_c_convite_idade` e `_d_marcar_convidados` (as 3 assinaturas reais da TR-090: 2 convidadas, 1 não). Testado no banco
  (transação desfeita) e no navegador com dados simulados (página, gerenciador, CSV/Excel). As 3 assinaturas da TR-090
  ficam "Sem registro" na faixa de idade (foram feitas antes do campo).
- **Lista de presença das reuniões: NO AR (28/11/2026).** Migrações `20261128_presenca_reunioes` + `_b_validacao` aplicadas,
  Edge Function `presenca-emails` v1 publicada, cron `presenca-emails` ativo (a cada minuto, só chama a função com pendência).
  Testado no banco em transação desfeita: lista nasce com a reunião, rotina dos 10 min, QR, link pessoal, e-mail repetido
  barrado, campos vazios barrados, gestão, painel, exportação (PDF sem raça), retirada de imagem, encerrar/reabrir, técnico
  sem permissão, reunião desativada fecha a lista. Painel de segurança: `anon` só executa as 2 funções públicas (esperado).
- **Falta:**
  1. Teste real com o usuário: reunião começando em ~5 min com 2 convidados → quadro na ficha, QR no celular (convidado sem
     conta), e-mail dos 10 min chega (conferir `presenca_notificacoes.enviado_em/erro`), assinar pelo link, exportar.
  2. Revisar com a coordenação o texto do termo de uso de imagem (versão 1). Texto novo = nova versão por
     `fn_presenca_termo_publicar` (super_admin). Ainda não há tela para editar o termo.
- **Conector do Supabase**: `.mcp.json` do projeto + conector oficial aprovado pela organização no Claude (28/11/2026).
- **Relatórios A4 (aba Relatórios) — concluído e na `main`.** Conferência dos 55 relatórios + visual novo (opção A) +
  correções de largura, orientação e dado. Falta só conferir em produção, com dados reais: P4 e L4 (antes sempre vazios),
  L1 (comentário de cada ação) e a taxa de aprovação do P3 (agora só produtos avaliados). Nada no banco foi alterado.
- **Pendências conhecidas**: plano do Remanejamento em `docs/remanejamento/pendencias.md` (Blocos A em diante).

## Histórico

### 28/11/2026
- Relatórios A4: equipamento de conferência `tests/relatorios/` (banco falso + `rodar.js`, sementes por grupo; mede largura,
  letra reduzida, páginas, PDF e orientação — ver CLAUDE.md, "Relatórios A4 — PADRÃO ÚNICO"). 5 agentes auditaram os 55 e 4
  corrigiram. Mudanças: `css/folha-a4.css` opção A (números sem cartão verde-menta, cabeçalho sem caixa alta, zebrado cinza) e
  fim do `overflow-wrap:anywhere`; `FolhaA4.ajustar` reduz por zoom a tabela que não cabe; rótulos `seloCont`/`seloProd`/
  `tipoCont`; `fmtPct1` com vírgula (diagnostico-sw VERSAO 36); orientação padrão F5/F6/C4 paisagem, T2/Vi4 retrato; dados
  corrigidos em P3, P4, L4, L1, V1, V2, U4, A1, A3, Vi1–Vi3, M2, L5; A4 (também na Visão Geral) cabe na folha. Rodada final:
  0 erro, 0 conteúdo fora da folha, 0 página com problema, PDF sempre na orientação certa. Resumo publicado (artifact
  "Conferência dos Relatórios A4"). O banco falso ignora `.or/.not`: filtros não foram conferidos por ele.
- Lista de presença das reuniões: migração `20261128_presenca_reunioes` (listas, assinaturas, termo de imagem versionado,
  convites pessoais, fila de e-mail, painel, exportação, ROPA TRAT-008), Edge Function `presenca-emails`, página pública
  `pages/presenca.html`, quadro na ficha + QR em tela cheia + aba Presenças (`js/presenca.js`). Testado no navegador com dados
  simulados (página pública em todos os estados, gerenciador, janela da lista, QR, CSV/Excel, celular). SQL testado e aplicado no mesmo dia (ver Estado atual).
- Atenção: há um gancho global do Claude (`~/.claude/settings.json`, PostToolUse) que faz commit + push na `main` a cada
  arquivo salvo — tudo que é editado vai para a produção na hora.

### 27/11/2026
- Criado este arquivo e a seção "Continuidade entre contas e dispositivos" no `CLAUDE.md`.
