# Vídeo publicitário — Plataforma Inteligente de Gestão de Projetos

**Versão 2** (29/11/2026): vídeo de ~2:15 em dois formatos — **horizontal** 1920×1080 (YouTube, site, apresentações) e **vertical** 1080×1920
(Reels, TikTok, Shorts, Status), 30 fps, áudio −14 LUFS — com as principais funções da plataforma: telas **reais** do sistema
(com **dados fictícios** de demonstração), locução neural em pt-BR, legenda sincronizada palavra a palavra, trilha e
efeitos originais e motion design em 3D. Tudo é gerado por código, sem material de terceiros com direitos.

Concepção e Desenvolvimento da plataforma: Erisson Cameli Santiago · © 2025–2026.

## Roteiro v2 (15 cenas, ~2:15)

Pergunta sobre o caos de planilhas (Alex) → gancho "Cada real investido… Em um só lugar." → marca (ícone novo) → Visão Geral
(painel de perguntas) → documento do TDR → Contratos e remanejamento → **Produtos: a esteira de travas** (ficha do produto,
triagem no envio, leitura item a item, nota técnica e senha, conferência da coordenação → a pagar) → **Tarefas: o e-mail vira
comentário** (subtarefa do fornecedor, convite .ics, presença por QR) → Matriz + Mapa WebGIS (3D, monitoramento, CAR) → campo e
patrimônio → Auditoria IA que propõe a tarefa → Relatórios A4 → painel público e API de dados abertos → Segurança e LGPD → fecho.
Texto da locução em `roteiro.json` (a v1 ficou em `roteiro-v1.json` e `roteiro-30s-v1.json`, para consulta).

Corte de 30 s v2 (`roteiro-30s.json`, vertical): pergunta → produtos (as travas) → tarefas por e-mail → painel público e API → fecho.

Telas novas: dados fictícios em `captura/v2.js` (carregado depois de `extras.js`); respostas fictícias de Edge Functions em
`D.FUNCOES` (`'nome/rota' → JSON`, servidas pela captura no lugar de `supabase.co/functions/v1/...`). A legenda mostra uma frase por
vez (corta em ponto, dois-pontos ou vírgula, até 14 palavras). Desenho procedural que depende só do tempo (texto digitado, luz nos
fios) vai em `PROC` (`cenas.js`), nunca em `onUpdate`.

## Voz (v2: ElevenLabs)

Narração com vozes brasileiras da biblioteca da ElevenLabs, modelo `eleven_multilingual_v2`: **Elvis** (locutor: pergunta,
gancho, segurança e fecho) e **Carla** (locutora: o resto). As vozes precisam estar adicionadas à conta (botão ⊕ na biblioteca);
os `voice_id` ficam em `VOZ_ELEVEN` de `audio/locucao.py`. A conta precisa de plano pago para uso comercial (Starter ou acima).

- **Chave:** nunca no código nem no git. Na nuvem, fica nos segredos do ambiente para `api.elevenlabs.io` (o proxy põe o
  cabeçalho `xi-api-key`); no computador, em `ELEVENLABS_API_KEY` (o `.env` da raiz, criado pelo `elevenlabs onboard`, está no
  `.gitignore`).
- **Texto longo vai frase a frase** (blocos de até 180 caracteres, com `previous_text`/`next_text` para manter a entonação):
  numa chamada só, a fala de Produtos pulou um trecho. O Whisper confere cada cena como antes.
- **Cache:** cada bloco fica em `build/voz-eleven/<hash>.mp3` (+ `.txt`); rodar de novo só gasta crédito no que mudou.
  O vídeo completo + o corte de 30 s gastam ~2.300 caracteres por gravação nova.
- Velocidade pela própria ElevenLabs (`VELOC_ELEVEN`: Elvis 1,06, Carla 1,1), nunca acelerando o áudio depois.

## Como regenerar

```bash
cd video
python3 -m venv .venv && .venv/bin/pip install kokoro-onnx soundfile numpy scipy faster-whisper pillow
npm install                              # chart.js, leaflet, turf, gsap, maplibre-gl (versões fixas em package.json)
./baixar_modelos.sh /caminho/modelos     # Kokoro-82M (ONNX) + vozes pf_dora/pm_alex (Hugging Face)

node captura/capturar.js                  # 1. telas reais com o banco em memória → build/telas/*.png
HF_HUB_DISABLE_XET=1 .venv/bin/python audio/locucao.py elevenlabs          # 2. locução (ElevenLabs) + tempo de cada palavra (Whisper)
#    (v1: audio/locucao.py /caminho/modelos usa o Kokoro-82M offline)
.venv/bin/python audio/trilha.py          # 3. linha do tempo, trilha, efeitos e mixagem → build/mix.wav
node render.js previa 14 40 99            # (opcional) quadros soltos para conferir
node render.js video                      # 4. quadros + MP4 → saida/plataforma-gestao-projetos.mp4
node render.js video vertical             #    versão 1080×1920 → saida/plataforma-gestao-projetos-vertical.mp4
.venv/bin/python audio/legendas.py        # 5. saida/legendas.srt
```

### Corte de 30 segundos (Status do WhatsApp e anúncios)

Narração própria, mais curta (`roteiro-30s.json`): pergunta → produtos → tarefas → painel público e API → fecho com a
frase e as logos juntos (na v1: gancho → Visão Geral → Remanejamento → Mapa → Auditoria IA → fecho). Usa as mesmas telas e o mesmo código das cenas; só a montagem muda.

```bash
HF_HUB_DISABLE_XET=1 .venv/bin/python audio/locucao.py elevenlabs roteiro-30s.json build/corte30
.venv/bin/python audio/trilha.py build/corte30 2.3 compacto     # 2,3 s de fecho após a voz; abertura, pausas, música e efeitos menores
node render.js video vertical corte30                         # → saida/plataforma-gestao-projetos-30s-vertical.mp4
.venv/bin/python audio/legendas.py build/corte30 -30s          # → saida/legendas-30s.srt
```

### Corte de 30 segundos no estilo "trailer ao pôr do sol" (trend das redes)

Montagem por batida (100 BPM): pôr do sol amazônico com buritis e açaís + frase de abertura → painéis em quadrinho das
telas → quatro cartões de apresentação (Visão Geral, Remanejamento, Mapa, Auditoria IA) → fecho com a marca, a frase, as
logos e o crédito. Trilha synthwave original (`audio/trilha_trend.py`), cenas em `cenas/trend.html`/`trend.js`/`trend.css`,
fontes livres (Anton, Yellowtail). Usa as falas do Alex já geradas para o corte de 30 s. Inspirado na estética da trend,
sem nada do jogo que a originou (nome, logotipo, fonte, música, personagens ou cenários).

```bash
.venv/bin/python audio/trilha_trend.py        # → build/trend/linha.json e mix.wav (precisa de build/corte30/)
node render.js video trend                     # → saida/plataforma-gestao-projetos-30s-trailer-vertical.mp4
```

Uma cena só aparece se estiver no roteiro; a numeração dos módulos (01, 02…) segue a ordem da montagem. Para outro corte,
crie outro `roteiro-*.json` com ids de cenas existentes e mantenha no texto as palavras que a animação usa para sincronizar
(ex.: "pago", "comprometido", "livre" na Visão Geral; "cadeia", "senha", "impressão" no Remanejamento).

Mudou o texto? Edite `roteiro.json` e rode do passo 2 em diante: a animação, a legenda e os efeitos seguem os tempos da
nova locução (`build/linha.json`). Cada cena começa num tempo do compasso (120 BPM), então os cortes caem na batida.

## Apresentação em PowerPoint

34 slides no visual do vídeo (fundo escuro, verde da marca), com todos os módulos, aprofundando aprovação de produtos,
gestão de contratos, site público, Repositório, níveis de acesso e ajuda. Telas reais com dados fictícios; notas do
apresentador com a narração do vídeo. Transição Morph (PowerPoint 2019/365; esmaecer nas versões antigas), "empurrar" nas
divisórias de seção e animações de entrada automáticas em cada objeto.

```bash
node captura/capturar.js                        # telas (inclui as extras da apresentação)
.venv/bin/python apresentacao/imagens.py         # molduras, celular, placa com QR, fundos → build/ppt/img/
node apresentacao/capa.js                        # capa: a "parede de telas" do vídeo, sem textos
NODE_PATH=node_modules node apresentacao/montar.js            # → build/ppt/plataforma-gestao-projetos-base.pptx
python3 apresentacao/animar.py build/ppt/plataforma-gestao-projetos-base.pptx saida/plataforma-gestao-projetos-apresentacao.pptx
```

Nome de objeto `A<ordem><efeito><atraso>_…` (efeito F, S, Z ou L) define como e quando cada objeto entra (ver `animar.py`).

## Peças

| Arquivo | O que faz |
|---|---|
| `captura/stub.js` | Substitui o supabase-js por um banco em memória (filtros, embeds `tabela(colunas)`, RPCs). Nada toca o Supabase real. |
| `captura/dados.js`, `captura/extras.js` | Dados **fictícios** (pessoas, fornecedores, contratos, valores). Nenhum dado real do projeto. |
| `captura/capturar.js`, `captura/telas.js` | Abre cada página no Chromium (Playwright), serve as bibliotecas dos CDNs a partir do npm, fixa o relógio e captura em 2x. |
| `audio/locucao.py` | Kokoro-82M (voz Dora e Alex) + Whisper para conferir a pronúncia e medir cada palavra. |
| `audio/trilha.py` | Linha do tempo, trilha (vi–IV–I–V, 120 BPM) e efeitos sintetizados em NumPy; voz tratada no ffmpeg; ducking; loudnorm −14 LUFS. |
| `cenas/` | Página com a linha do tempo GSAP pausada; `window.__render(t)` desenha qualquer instante. `?formato=vertical` troca o palco para 1080×1920 (mesma linha do tempo, mesmo áudio; posições em `G(horizontal, vertical)` e estilos em `html.v` no fim de `cenas.css`). |
| `render.js` | Renderiza quadro a quadro em 4 processos e codifica H.264/AAC. |

## Ferramentas (código aberto) e licenças

Playwright (Apache-2.0) · GSAP 3.12.5 (licença "Standard No Charge" da GreenSock/Webflow) · Kokoro-82M (Apache-2.0) e
kokoro-onnx (MIT) · faster-whisper (MIT) e modelo Whisper small (MIT) · FFmpeg (LGPL/GPL) · NumPy/SciPy (BSD) ·
Chart.js e Leaflet (MIT, já usados pela plataforma). Essas ferramentas são só de produção do vídeo; **não** entram na
plataforma (por isso não estão no `NOTICE`).

## Formato vertical

Mesma locução, legenda, trilha e as 15 cenas; muda só a composição: título e itens no alto, a tela da plataforma no meio
(janela 960×740, a captura cobre a janela e a câmera aproxima o trecho citado) e a legenda abaixo. Tudo o que importa
fica na área segura dos aplicativos (y 230–1600, x 60–960): o topo e o rodapé são cobertos pelos botões e pelo texto do post.

## Cuidados

- As logos dos parceiros (UNESCO, ONU Brasil, Fundo Brasil-ONU, Consórcio) aparecem no fecho como na própria plataforma;
  antes de veicular fora do projeto, confirmar com as assessorias de comunicação o uso das marcas.
- As telas trazem o aviso "Telas reais da plataforma com dados fictícios de demonstração".
- `build/` e `saida/` ficam fora do git (arquivos grandes e regeneráveis).
