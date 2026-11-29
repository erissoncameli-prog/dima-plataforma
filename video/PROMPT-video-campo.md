# Prompt — vídeo "Um dia de campo" (Diagnóstico Socioambiental)

Copie tudo abaixo da linha para uma nova sessão do Claude Code **rodando no Mac** (Apple Silicon), na pasta do repositório
`erissoncameli-prog/dima-plataforma`.

---

Atue como equipe de marketing, roteiro, direção de fotografia, motion design e edição. Quero um vídeo **realista** de duas pessoas
em campo usando o aplicativo do **Diagnóstico Socioambiental**, feito **só com ferramentas de código aberto**, rodando **neste Mac**
(GPU da Apple, MPS). Mantenha o padrão da equipe dos outros vídeos da plataforma.

**Antes de instalar qualquer coisa**, me mostre: chip e memória deste Mac, os modelos escolhidos (nome, licença, tamanho em disco),
o tempo estimado por cena e o espaço livre necessário. Espere eu aprovar. Depois do primeiro teste (uma cena de 5 s), me mostre o
resultado e espere aprovar antes de gerar o resto.

## 1. Ponto de partida
- O pipeline dos vídeos anteriores está na branch `claude/youthful-einstein-b2e8kb`, pasta `video/` (não está na `main`). Leia
  `video/README.md`: vozes Kokoro-82M conferidas pelo Whisper (`video/audio/locucao.py`), trilha e efeitos sintetizados e mixagem a
  −14 LUFS (`video/audio/trilha.py`), cartão final e legendas em GSAP (`video/cenas/`, `video/render.js`), conferência de fluidez
  (`video/conferir.js`, `video/audio/tremor.py`). Crie uma branch de trabalho e traga essa pasta; **não leve `video/` para a `main`**
  (a Vercel publica a raiz). Se houver o gancho global que faz commit + push na `main` a cada arquivo salvo (ver `PROGRESSO.md`,
  28/11), desligue-o antes.
- Leia no `CLAUDE.md` as seções do Diagnóstico ("app de campo" e "setores de campo"). Toda fala tem de bater com elas.

## 2. Ferramentas abertas (escolha conforme a memória do Mac; diga qual e por quê)
- **Vídeo**: Wan 2.2 TI2V-5B ou Wan 2.1 (Alibaba, Apache-2.0) pelo `diffusers` com `torch` em MPS — de preferência imagem-para-vídeo
  a partir do quadro-chave de cada cena; alternativa mais leve: LTX-Video (Lightricks). Com 16 GB, use a menor e resolução 480p/720p
  e aumente depois (Real-ESRGAN, BSD-3); com 32 GB+, Wan 2.2 em 720p.
- **Quadros-chave e personagens**: FLUX.1-schnell (Apache-2.0) via `diffusers`/`mflux` (MLX) — gere uma "folha de personagem" de
  cada pessoa e use a mesma descrição em todas as cenas para elas saírem iguais.
- **Plano B por cena** (se o vídeo não convencer): quadro-chave + câmera 2.5D com Depth Anything V2 (Apache-2.0) e paralaxe.
- **Tela do celular**: gerar o celular com **tela verde lisa**; trocar pela gravação real do app com **OpenCV** (chroma key + 4 cantos
  por quadro + homografia), deixando o dedo por cima da tela.
- Áudio, legendas e cartão final: o pipeline da pasta `video/` (Kokoro, Whisper, FFmpeg, GSAP/Playwright).

## 3. Telas reais do app (dados fictícios)
- O teste ponta a ponta `tests/diagnostico/app_fluxo.js` (chamado por `tests/diagnostico/rodar_app.sh`) abre o app de verdade
  (`pages/diagnostico-app.html`, 390×844) contra um **Postgres local** com as migrações reais e, com `SHOTS=<pasta>`, já salva as
  telas: PIN, início, aviso, autorizações, bloco 1 (moradores), água, gravação de áudio, foto. No Mac, ajuste o `rodar_app.sh`
  (Postgres 16 do Homebrew: `PG_BIN`, sem `su postgres`).
- Para a cena do celular, grave **vídeo** do fluxo (Playwright `recordVideo`, escala 3) em vez de fotos soltas: PIN → aviso →
  "autoriza fotos: sim" → "autoriza áudio: sim" → 1ª pergunta → grade de moradores (idade × sexo, sem nome) → próxima pergunta mudando
  pela resposta. Tema claro. Troque os dados de teste por fictícios plausíveis do Acre (nada de "Maria da Silva", "Técnica de Campo").

## 4. Roteiro e falas (~70 s; vertical 9:16, e horizontal 16:9 se der tempo)
Pessoas fictícias: **Luana** (técnica, ~30 anos, colete verde **sem logotipo**, crachá genérico), **Davi** (colega, ~35, boné, mochila)
e **dona Rosa** (~60, casa de madeira à beira de um igarapé; só reage, sem fala). Vozes Kokoro: Alex = narrador (pm_alex), Luana =
Dora (pf_dora), Davi = pm_santa. Diálogos em planos de lado, de costas ou de longe (sem boca em sincronia).

1. **Abertura (0–6 s)** — aérea ao amanhecer: ramal de terra entre floresta e pasto, neblina. Letreiro "APA Lago do Amapá · Rio Branco,
   Acre". Alex: "Seis da manhã. O sinal de internet ficou na cidade."
2. **Chegada (6–12 s)** — Luana e Davi descem de uma moto e seguem a pé, de costas; ela olha o celular. Luana: "Nenhum sinal por
   aqui." Davi: "Tranquilo. O aplicativo funciona sem internet."
3. **A casa (12–18 s)** — varanda de madeira; dona Rosa recebe (plano lateral, de longe). Luana: "Bom dia, dona Rosa! Somos do
   diagnóstico das APAs. Posso explicar como funciona?"
4. **O celular — cena principal (18–32 s)** — close das mãos de Luana; na tela, o app real (PIN → aviso → autorização das fotos → do
   áudio); o dedo toca. Dora (narração): "Primeiro, o aviso. Participar é uma escolha — e foto ou gravação, só com autorização."
   Em seguida, a 1ª pergunta e a grade dos moradores.
5. **Entrevista (32–40 s)** — por cima do ombro, na varanda; insert da tela pulando para a próxima pergunta. Davi: "Viu? A próxima
   pergunta já muda conforme a resposta."
6. **A foto (40–46 s)** — Davi fotografa a cacimba; a tela mostra o carimbo de data, hora e GPS. Dora: "Foto com data, hora e
   localização."
7. **A voz (46–52 s)** — celular sobre a mesa gravando (onda de áudio). Dora: "A resposta longa é gravada e transcrita depois, no
   computador da equipe — sem ir para a nuvem."
8. **O sinal volta (52–59 s)** — na moto, sob uma árvore; barrinhas de sinal; "Fichas enviadas". Luana: "Voltou o sinal. Enviou tudo."
   Davi: "E o nome e o GPS vão separados das respostas."
9. **A mesa (59–65 s)** — monitor com a mesa de validação real (`pages/diagnostico.html`, dados fictícios) e os indicadores. Dora:
   "Na mesa, a coordenação valida — e os indicadores saem prontos."
10. **Fecho (65–72 s)** — cartão padrão: "Diagnóstico Socioambiental · Plataforma Inteligente de Gestão de Projetos", logos e crédito
    "Concepção e Desenvolvimento: Erisson Cameli Santiago". Alex: "Do campo ao resultado. Sem papel, sem planilha."

## 5. Direção de arte (para parecer real)
- Luz natural da Amazônia de manhã, umidade, verde saturado mas não artificial; câmera na mão leve; lente 35–50 mm; profundidade de
  campo rasa nos closes; grão fino. Pessoas brasileiras do Acre, roupas simples de campo, sem estereótipo; nada de logotipo inventado
  (colete e moto sem marcas). Casa e igarapé genéricos (não reproduzir lugar ou pessoa real).
- Mesmas pessoas em todas as cenas (folha de personagem + mesma semente/descrição); descarte take com mão, dedo ou rosto deformado.

## 6. Padrão e qualidade (obrigatório)
- Legenda palavra a palavra, cartão final e trilha no estilo dos outros vídeos; voz ≥ 10 dB acima da música; −14 LUFS; toda fala
  transcrita pelo Whisper igual ao texto.
- Aviso no rodapé do fecho: **"Cenas dramatizadas geradas por IA · telas reais com dados fictícios"**.
- Nenhum nome, CPF, contrato ou comunidade real nas telas; nada de logotipo de parceiro fora do cartão final.
- Conferir fluidez (`tremor.py`) nos planos com movimento lento e ver uma folha de quadros-chave antes de entregar.
- Entregar MP4 vertical (e horizontal, se feito), legendas .srt e capa; documentar o processo em `video/campo/README.md`
  (modelos, versões, sementes, comandos); commit na branch de trabalho (não na `main`).
