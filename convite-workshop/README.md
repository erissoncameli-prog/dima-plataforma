# Cards do convite do workshop "Mesmo Mapa, Mesmo Rumo"

Direção escolhida: **A · Mesa de controle** (o render faz só ela; `todas` gera B e C para comparar).

Série de 5 peças (convite, programação, sintonia/Pulso, mutirão de pendências, lembrete) em 3 direções visuais
(A · Mesa de controle, B · Território, C · Editorial claro) e 2 formatos (feed 1080×1350, stories 1080×1920).
Fora da plataforma: não vai para a `main` (a Vercel publica a raiz).

- Dados (título, data, local, horário, programação, roteiro detalhado, QR): `workshop.json`. Mudou ⇒ rodar de novo.
- Programação em A4 para imprimir/e-mail: `programacao-a4.html` → `saida/programacao-workshop-a4.pdf` (`node convite-workshop/render.js a4`).
- Página do card: `card.html` + `card.js` + `card.css` (`?tipo=&tema=a|b|c&fmt=feed|story`).
- QR estilizado: qr-code-styling 1.9.2 (MIT); ícones: lucide-static 0.468.0 (ISC); contorno do Acre: `data/acre_estado.geojson`.
- Fotos de fundo do tema B: `assets/foto7.jpeg` (rio), `foto9` (sintonia), `foto8` (pendências).

```bash
cd convite-workshop/ferramentas && npm install && cd ../..
node convite-workshop/render.js            # todos → convite-workshop/saida/*.png
node convite-workshop/render.js convite b  # só os que casam com os filtros
```

O render avisa (⚠) se algum texto passar da borda ou encostar no rodapé.
