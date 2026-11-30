// Gera os 23 ladrilhos das metas Kunming-Montreal (assets/km/pt/km-N.svg).
// Desenho próprio da plataforma, no mesmo formato quadrado dos ícones dos ODS:
// número grande, título curto em caixa alta, desenho e a marca "META KM".
// Cor = grupo oficial do Marco Global: 1–8 reduzir as ameaças, 9–13 atender às
// pessoas, 14–23 ferramentas e soluções (mesmas cores de OdsKm.kmCor em js/ods-km-destaque.js).
// Uso: node scripts/gerar-icones-km.js   (mudou um título ou desenho ⇒ rodar de novo)
const fs = require('fs')
const path = require('path')

const G = {
  globo: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/>',
  arvore: '<path d="M12 3l6 8h-3.5l4 6h-13l4-6H6z"/><path d="M12 17v4"/>',
  escudo: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
  folha: '<path d="M5 19c9 0 14-6 14-14C10 5 5 10 5 19z"/><path d="M5 19l8-8"/>',
  peixe: '<path d="M3 12c3-4 8-5 12-2l4-3v10l-4-3c-4 3-9 2-12-2z"/><circle cx="8" cy="11.5" r=".6"/>',
  inseto: '<ellipse cx="12" cy="13" rx="4" ry="6"/><path d="M12 7V4M9 4l3 3 3-3M8 11H4M8 15H4M16 11h4M16 15h4M12 9v10"/>',
  gota: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  pessoas: '<circle cx="9" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.4"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M14.5 14c3 0 6 2 6 5"/>',
  trigo: '<path d="M12 21V8M12 8c-3 0-4-3-4-5 2 0 4 2 4 5zM12 8c3 0 4-3 4-5-2 0-4 2-4 5zM12 13c-3 0-4-3-4-5 2 0 4 2 4 5zM12 13c3 0 4-3 4-5-2 0-4 2-4 5z"/>',
  moeda: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M14.5 9.5h-3.5a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9.5"/>',
  livro: '<path d="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z"/>',
  cidade: '<path d="M4 20V10l5-3v13M9 20V4h6v16M15 20v-9h5v9M3 20h18"/>',
  dna: '<path d="M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9M9 7h6M9 17h6"/>',
  balanca: '<path d="M12 4v16M6 7h12M6 7l-3 6h6zM18 7l-3 6h6zM8 20h8"/>',
  ciclo: '<path d="M20 12a8 8 0 0 1-14 5M4 12a8 8 0 0 1 14-5"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  grafico: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
  sacola: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  mapa: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  maos: '<path d="M3 14l4-1 5 3 4-1M7 13l3-3h4l5 4M3 18h4l5 2 8-4"/>',
  igual: '<circle cx="9" cy="8" r="3"/><circle cx="15" cy="8" r="3"/><path d="M5 14h14M5 18h14"/>'
}

// número → [título curto, desenho]
const METAS = [null,
  ['Planejar todas as áreas', 'mapa'],
  ['Restaurar 30% dos ecossis|temas', 'arvore'],
  ['Conservar 30% das terras e águas', 'escudo'],
  ['Deter a extinção de espécies', 'inseto'],
  ['Uso susten|tável de espécies silves|tres', 'peixe'],
  ['Reduzir espécies invasoras', 'folha'],
  ['Reduzir a poluição', 'gota'],
  ['Clima e biodi|ver|sidade', 'sol'],
  ['Benefícios às pessoas', 'pessoas'],
  ['Produção susten|tável', 'trigo'],
  ['Contri|bui|ções da natureza', 'ciclo'],
  ['Áreas verdes e azuis nas cidades', 'cidade'],
  ['Repartir bene|fícios gené|ticos', 'dna'],
  ['Biodi|ver|sidade nas decisões', 'balanca'],
  ['Empresas divulgam impactos', 'grafico'],
  ['Consumo susten|tável', 'sacola'],
  ['Biosse|gu|rança', 'escudo'],
  ['Cortar incentivos danosos', 'moeda'],
  ['Mobilizar recursos', 'moeda'],
  ['Capaci|tação e coope|ração', 'maos'],
  ['Conhe|ci|mento e infor|mação', 'livro'],
  ['Povos indí|genas e comuni|dades', 'pessoas'],
  ['Igualdade de gênero', 'igual']
]

const cor = n => n <= 8 ? '#0E6E6B' : n <= 13 ? '#2F7D32' : '#2B5C8A'
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// largura das letras de Arial/Helvetica em negrito (milésimos do tamanho da letra)
const LARG = { A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833, N: 722,
  O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611, ' ': 278, '%': 889 }
const semAcento = c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const medir = (t, fs) => [...t].reduce((s, c) => s + (LARG[semAcento(c)] || (/\d/.test(c) ? 556 : 667)), 0) * fs / 1000

// quebra o título nas linhas da coluna, com a maior letra que couber (até 4 linhas; 5 só se precisar).
// "|" no título marca onde uma palavra longa pode ser partida com hífen.
const HIFEN = 333
function quebrar(titulo, largura) {
  const pedacos = []
  titulo.toUpperCase().split(/\s+/).forEach(p => p.split('|').forEach((t, k) => pedacos.push({ t, junto: k > 0 })))
  for (const max of [4, 5]) {
    for (let fs = 18; fs >= 10; fs -= .5) {
      if (pedacos.some(p => medir(p.t, fs) + HIFEN * fs / 1000 > largura)) continue
      const linhas = []
      let l = ''
      pedacos.forEach((p, k) => {
        const prox = pedacos[k + 1], hif = prox && prox.junto ? HIFEN * fs / 1000 : 0
        const cand = l ? l + (p.junto ? '' : ' ') + p.t : p.t
        if (!l || medir(cand, fs) + hif <= largura) l = cand
        else { linhas.push(l + (p.junto ? '-' : '')); l = p.t }
      })
      if (l) linhas.push(l)
      if (linhas.length <= max) return { fs, linhas }
    }
  }
  return { fs: 10, linhas: [titulo.toUpperCase().replace(/\|/g, '')] }
}

const destino = path.join(__dirname, '..', 'assets', 'km', 'pt')
fs.mkdirSync(destino, { recursive: true })
for (let n = 1; n <= 23; n++) {
  const [tituloQ, des] = METAS[n]
  const titulo = tituloQ.replace(/\|/g, '')
  const fsNum = n < 10 ? 76 : 64
  const x = Math.round(10 + medir(String(n), fsNum) - (String(n).length - 1) * 3 + 8)
  const { fs: f, linhas } = quebrar(tituloQ, 200 - 12 - x)
  const texto = linhas.map((l, k) => `<tspan x="${x}" y="${(16 + f + k * f * 1.1).toFixed(1)}">${esc(l)}</tspan>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200" role="img" aria-labelledby="t">
<title id="t">Meta ${n} do Marco Global da Biodiversidade Kunming-Montreal: ${esc(titulo)}</title>
<rect width="200" height="200" fill="${cor(n)}"/>
<g fill="#FFFFFF" font-family="Arial, Helvetica, 'Liberation Sans', sans-serif" font-weight="700">
<text x="10" y="72" font-size="${fsNum}" letter-spacing="-3">${n}</text>
<text font-size="${f}">${texto}</text>
<text x="12" y="182" font-size="13" letter-spacing="1.5" opacity=".9">META KM</text>
</g>
<g transform="translate(108 96) scale(3.4)" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${G[des]}</g>
<rect y="193" width="200" height="7" fill="#FFFFFF" opacity=".35"/>
</svg>
`
  fs.writeFileSync(path.join(destino, `km-${n}.svg`), svg)
}
console.log('23 ladrilhos gravados em', destino)
