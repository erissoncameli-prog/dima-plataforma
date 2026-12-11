#!/usr/bin/env node
// Carimbo de versão nos .js/.css das páginas: <script src="../js/x.js?v=<hash>">.
// O hash é o SHA-256 (10 primeiros caracteres) do conteúdo do arquivo: mudou o arquivo, muda o endereço.
// Com isso o navegador guarda os arquivos carimbados por 1 ano (vercel.json, regra "has query v")
// e não precisa mais perguntar ao servidor a cada página; versão nova = endereço novo, baixado na hora.
//
//   node scripts/carimbar-versao.js            → atualiza os carimbos das páginas
//   node scripts/carimbar-versao.js --conferir → só confere; sai com erro se algum estiver desatualizado
//
// ⚠️ Rodar antes de todo commit que mude .js/.css (o hook .claude/hooks/carimbo.sh barra o commit se esquecer).
// Ficam de fora: js/vendor/ (nome do arquivo já tem a versão), o app de campo (diagnostico-app.html tem
// o próprio controle de versão no service worker) e o site-publico/ (outro autor).
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const RAIZ = path.resolve(__dirname, '..')
const FORA = new Set(['pages/diagnostico-app.html'])
const conferir = process.argv.includes('--conferir')

function paginas() {
  const l = ['index.html']
  for (const f of fs.readdirSync(path.join(RAIZ, 'pages'))) if (f.endsWith('.html')) l.push('pages/' + f)
  return l.filter(f => !FORA.has(f))
}

const hashes = {}
// No Windows o git grava os arquivos com CRLF; sem isto o carimbo mudaria em todas as páginas a cada computador.
const conteudo = arq => Buffer.from(fs.readFileSync(arq, 'latin1').replace(/\r\n/g, '\n'), 'latin1')
function hashDe(arq) {
  if (!(arq in hashes)) {
    hashes[arq] = fs.existsSync(arq) ? crypto.createHash('sha256').update(conteudo(arq)).digest('hex').slice(0, 10) : null
  }
  return hashes[arq]
}

// src="../js/x.js", href="../css/y.css", src="js/x.js" (index.html), com ou sem ?v= antigo
const RE = /((?:src|href)=")((?:\.\.\/)?(?:js|css)\/[^"?#]+\.(?:js|css))(?:\?v=[0-9a-f]*)?(")/g

let mudou = 0, desatualizadas = []
for (const pag of paginas()) {
  const caminho = path.join(RAIZ, pag)
  const antes = fs.readFileSync(caminho, 'utf8')
  const dir = path.dirname(caminho)
  const depois = antes.replace(RE, (m, a, ref, z) => {
    if (/\/vendor\//.test(ref)) return a + ref + z
    const h = hashDe(path.resolve(dir, ref))
    if (!h) return m            // arquivo não existe: não mexe (o erro aparece na página, não aqui)
    return a + ref + '?v=' + h + z
  })
  if (depois !== antes) {
    desatualizadas.push(pag)
    if (!conferir) { fs.writeFileSync(caminho, depois); mudou++ }
  }
}

if (conferir) {
  if (desatualizadas.length) {
    console.error('Carimbo de versão desatualizado em: ' + desatualizadas.join(', '))
    console.error('Rode: node scripts/carimbar-versao.js  (e inclua as páginas no commit)')
    process.exit(1)
  }
  console.log('Carimbos em dia.')
} else {
  console.log(mudou ? `Carimbos atualizados em ${mudou} página(s).` : 'Carimbos já estavam em dia.')
}
