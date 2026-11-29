# Prompt — vídeo publicitário v2 (com as funcionalidades novas)

Copie tudo abaixo da linha para uma nova sessão do Claude Code no repositório `erissoncameli-prog/dima-plataforma`.

---

Atue como equipe de marketing, roteiro, motion design e edição. Quero a **versão 2 do vídeo publicitário** da Plataforma
Inteligente de Gestão de Projetos, incluindo as funcionalidades que entraram no sistema depois da v1, **no mesmo estilo** da v1.
Antes de renderizar, me mostre o roteiro (texto da narração por cena, com a duração estimada) e espere eu aprovar.

## 1. Ponto de partida (o que já existe — leia antes de tudo)

- O pipeline da v1 está na branch **`claude/youthful-einstein-b2e8kb`**, pasta **`video/`** (não está na `main`). Leia
  `video/README.md`: captura das telas reais com banco em memória e dados fictícios (`video/captura/`), narração com Kokoro-82M
  conferida pelo Whisper (`video/audio/locucao.py`), trilha e efeitos sintetizados e mixagem a −14 LUFS (`video/audio/trilha.py`),
  motion design em GSAP renderizado quadro a quadro (`video/cenas/`, `video/render.js`), corte de 30 s (`roteiro-30s.json`),
  versão vertical (`?formato=vertical`), conferência de fluidez (`video/conferir.js`, `video/audio/tremor.py`).
- Crie uma branch de trabalho a partir da `main` atual e traga a pasta `video/` da branch acima (merge ou checkout da pasta).
  As telas têm de ser as da `main` de hoje (menu de vidro, números com mini gráficos, Visão Geral nova).
- **Não leve `video/` para a `main`**: a Vercel publica a raiz do repositório. Se esta máquina tiver o gancho global que faz commit +
  push na `main` a cada arquivo salvo (ver `PROGRESSO.md`, 28/11), desligue-o antes ou trabalhe numa sessão na nuvem.
- Leia o `CLAUDE.md` e o `PROGRESSO.md` atuais. Toda afirmação da narração tem de bater com eles. Não anuncie o que ainda depende
  de algo externo (Sentinel-2 e Planet aguardam credenciais).
- Arquivos que não estão no git e precisam ser refeitos: `video/build/` (telas, vozes, mix), `video/node_modules`, `video/.venv` e os
  modelos de voz (`video/baixar_modelos.sh`; hosts `huggingface.co` e `us.aws.cdn.hf.co`; mapas em `server.arcgisonline.com`).
  Se algum host estiver bloqueado, peça a liberação no ambiente em vez de contornar.

## 2. Abertura nova: uma pergunta que pegue quem sofre com planilhas

Antes do "Cada real investido…", abrir com uma pergunta na voz do Alex, com tipografia cinética sobre um "caos de planilhas"
(janelas e abas que se empilham: `orcamento_final_v3.xlsx`, `contratos_ATUALIZADO(2).xlsx`, `produtos_FINAL_revisado.xlsx`, assunto
"RE: RE: ENC: planilha atualizada", células com `#REF!`, dois totais que não batem). Na resposta, o caos se desfaz no brilho verde e
entra a marca. Sugestões (escolha uma ou proponha melhor, até 7 s de fala):
1. "Quantas planilhas você precisa abrir para saber quanto ainda resta no seu projeto?" (recomendada)
2. "Se alguém pedisse agora o saldo do seu projeto, você responderia sem abrir uma planilha?"
3. "Qual é a versão certa: a final, a final dois ou a atualizada?"
Depois: "Cada real investido. Cada entrega. Cada resultado. Em um só lugar."

## 3. Novidades a incluir (confira os detalhes no CLAUDE.md antes de escrever)

**3.1 Avaliação da entrega de produtos — DESTAQUE (a cena mais longa, ~25–30 s).** Mensagem central: *nenhuma entrega avança
sem corresponder ao que foi contratado.* Mostrar o caminho como uma esteira com travas:
1. **Ficha do produto**: o que precisa ser entregue (itens, formato, assinatura, anexos), proposta pela IA a partir do TDR e do
   contrato, com o trecho de origem; só vale depois que o responsável confirma.
2. **Triagem no envio** (no navegador, sem IA): bloqueia arquivo vazio, ilegível ou repetido; produto errado, sem assinatura,
   escaneado ou faltando anexo pedem justificativa. Entrega sem triagem não entra em análise.
3. **Leitura da entrega pela IA** (parecer de aderência): item a item da ficha, com o trecho e a página que comprovam; trecho que
   não é achado no arquivo não conta. Só recomenda: quem avalia concorda ou discorda e pode usar o parecer no despacho de devolução.
   O fornecedor não vê o parecer.
4. **Nota técnica do SEI conferida** (9 regras) e **senha** de quem aprova.
5. **Conferência da coordenação** antes do pagamento: Matriz de Resultados e gênero (marcador + pessoas por sexo), por duas pessoas
   diferentes de quem avaliou, com sugestão por IA que nunca deduz sexo pelo nome. Só aí a entrega é aprovada, nasce o "a pagar" e
   sai o e-mail à UNESCO.
   Regras para dizer em tela: fornecedor registra e nunca avalia; contrato com produto em conferência não encerra.

**3.2 Painel de Tarefas e o e-mail — DESTAQUE (~15–20 s).**
- Quem recebe tarefa ou subtarefa é avisado por e-mail; **responder o e-mail vira comentário na tarefa, com os anexos**.
- Subtarefa de **fornecedor**: ele recebe o e-mail com os anexos e responde da própria caixa de entrada; a resposta cai na
  subtarefa certa.
- Sem duplicar: cada e-mail recebido entra uma vez só.
- Quem é avisado de quê: responsáveis recebem os comentários; o **observador** só recebe início, revisão e conclusão.
- **Tarefas criadas pelo próprio sistema também chegam por e-mail** (fila conferida a cada minuto).
- Conclusão com aprovação de quem criou; revisão, devolução e reabertura avisam por sino e e-mail.
- **Reuniões**: convite de agenda (.ics) que se atualiza ou cancela sozinho e **lista de presença**: QR Code projetado e link pessoal
  por e-mail 10 min após o início, termo de uso de imagem, relatório A4 com resumo por sexo e faixa de idade.

**3.3 Demais novidades (uma frase ou um plano cada):**
- **TDR construído na plataforma**: modelo oficial (PF, PJ bens, PJ serviços), revisões, propostas e comentários com rastro, ida e
  volta pelo Word, histórico em A4; mudança de fase só com senha e devolução com motivo.
- **Auditoria IA → Tarefas**: o assistente aponta o risco, conversa e **propõe a tarefa**, que só nasce quando uma pessoa aprova;
  a tarefa concluída resolve o achado.
- **Mapa virou WebGIS**: relevo em 3D, alertas de desmatamento (DETER) e focos, MapBiomas por ano, comparar imagens, CAR por UC,
  município e assentamento, desenhar e **analisar área** com relatório A4, imóveis com CAR analisados pelo projeto.
- **Visão Geral "painel de perguntas"**: cada gráfico responde uma pergunta (ritmo de execução, esteira de TDRs, vencimentos em
  30 dias), dólar oficial (PTAX) e paletas de cor acessíveis. **Números do topo com mini gráfico e frase de leitura** em 15 telas.
- Identidade nova: **ícone da marca da plataforma** (`assets/marca/icone.svg`), menu de vidro (cor Petróleo, 6 cores à escolha).
- Relatórios A4: os 55 conferidos e padronizados.

**3.4 Painel público dedicado e API de dados abertos — cena própria (~10–12 s), antes de Segurança/LGPD.**
Mensagem: *a plataforma pode ser ligada a um painel público dedicado e a outras plataformas pela API, sem expor dado pessoal.*
- **Painel público dedicado** (site do projeto, `site-publico/`): página inicial com os números do projeto, mapa, resultados,
  transparência financeira agregada, **Linha do Tempo** (só produtos aprovados com texto publicado pelo responsável) e **Galeria de
  Produtos** (só arquivos aprovados e liberados um a um no Acervo, lidos no próprio site, sem download). O site lê apenas funções
  públicas próprias, nunca as tabelas: nada de nome, CPF, valor de contrato ou nota técnica.
- **API de dados abertos** (`api-dados`, ver `docs/api/README.md`): somente leitura e **só números agregados** (resumo, atividades e
  Matriz de Resultados), em JSON ou CSV, para painéis de BI e outras plataformas. A chave é pedida por e-mail, aprovada com senha
  pelo super admin e **nunca vai por e-mail** (link de retirada de uso único); tem validade e pode ser revogada; cada acesso fica
  registrado.
- Visual sugerido: a plataforma no centro, com uma linha de luz levando os dados ao site público (home e Galeria) e a um painel
  externo; um trecho animado de `GET /v1/resumo` → JSON com números (fictícios) digitando na tela.
- Narração sugerida (Dora, ajuste ao tempo): "E a transparência vai além da plataforma: ela alimenta um painel público dedicado e
  entrega dados abertos por API — só números, nunca dado pessoal."
- **Autoria**: o site público é obra de outro autor. Mostre as telas dele sem crédito de autoria sobre elas; o crédito da plataforma
  continua só no fecho.

## 4. Roteiro e duração

- Horizontal 1920×1080 e vertical 1080×1920 completos, alvo **2:00 a 2:20**. Para caber, condense cenas da v1 (ex.: juntar Matriz e
  Mapa; encurtar Remanejamento, Patrimônio e Relatórios); não corte Segurança/LGPD nem o fecho com logos e crédito.
- **Corte de 30 s vertical** novo: pergunta → produtos (as travas) → tarefas por e-mail → painel público e API (uma frase) → fecho.
- Mesmas vozes (Dora narra; Alex faz a pergunta, o gancho, a segurança e o fecho), mesmo tratamento de voz, legenda palavra a palavra.

## 5. Telas novas a capturar (dados fictícios)

Produtos: janela da ficha do produto, avisos da triagem ao anexar, quadro "Leitura da entrega" com itens e trechos, janela da
conferência da coordenação. Tarefas: tarefa com comentário vindo de e-mail e anexo, subtarefa de fornecedor, aba Presenças, QR em
tela cheia e `pages/presenca.html` (celular). TDR: aba Documento com revisões e propostas. Auditoria: cartão de proposta de tarefa no
chat. Mapa: 3D, Monitoramento, Analisar área. Visão Geral nova e um ou dois números do topo com mini gráfico. Site público:
`site-publico/index.html` (inclui a seção "Dados abertos"), `produtos.html` (Galeria) e `linha-do-tempo.html` — o `capturar.js` já troca
o supabase-js da pasta `vendor` pelo banco em memória (RPCs `fn_publico_*`). Integrações (API) em `pages/integracoes.html`. Além disso, recapture as
telas da v1 (o visual mudou).

O banco em memória (`video/captura/stub.js`) registra cada tabela/RPC sem dado ("faltou: …"): acrescente dados fictícios em
`captura/dados.js`/`extras.js` até não faltar nada e olhe cada captura. **Nunca use nome real** (as conferentes reais do projeto,
por exemplo, não podem aparecer; invente pessoas), nem CPF, e-mail ou contrato reais.

## 6. Qualidade (obrigatório, como na v1)

- Narração conferida pelo Whisper (toda fala transcrita igual ao texto); voz ≥ 10 dB acima da música; −14 LUFS.
- `node video/conferir.js` (e com `vertical`) sem instantes diferentes; `video/audio/tremor.py` nos trechos com movimento lento
  (variação < 0,5 px). Render sempre por `render.js` (blocos contínuos). Nada de tween que dependa da ordem dos quadros.
- Ver uma folha de quadros-chave de cada vídeo antes de entregar. Crédito "Concepção e Desenvolvimento: Erisson Cameli Santiago" no
  fecho; aviso "telas reais com dados fictícios"; nada do site público com crédito de autoria.
- Entregar: os 3 MP4, legendas .srt, capas; atualizar `video/README.md`; commit na branch de trabalho (não na `main`).
