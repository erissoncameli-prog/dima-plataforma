// Renderiza os cards em PNG (Playwright, que já vem nesta máquina).
//   node convite-workshop/render.js                 → todos (5 tipos × 3 temas × 2 formatos) em convite-workshop/saida/
//   node convite-workshop/render.js convite a feed   → só os que casam com os filtros
//   node convite-workshop/render.js a4               → só a programação em A4 (saida/programacao-workshop-a4.pdf)
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const path = require('node:path'), fs = require('node:fs')
const RAIZ = path.resolve(__dirname, '..'), SAIDA = path.join(__dirname, 'saida'), PORTA = 5733
// Direção escolhida: A (Mesa de controle). Para comparar as outras: node convite-workshop/render.js todas
const TIPOS = ['convite', 'programacao', 'sintonia', 'pendencias', 'lembrete'], FMTS = ['feed', 'story']
const TEMAS = process.argv.includes('todas') ? ['a', 'b', 'c'] : ['a']
const filtro = process.argv.slice(2).filter(a => a !== 'todas')
fs.mkdirSync(SAIDA, { recursive: true })
;(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.1'], { cwd: RAIZ, stdio: 'ignore' })
  await new Promise(r => setTimeout(r, 700))
  const nav = await chromium.launch()
  try {
    if (!filtro.length || filtro.includes('a4')) {
      const pg = await nav.newPage()
      await pg.goto(`http://127.0.0.1:${PORTA}/convite-workshop/programacao-a4.html`)
      await pg.waitForFunction(() => window.__pronto === true, null, { timeout: 30000 })
      const arq = path.join(SAIDA, 'programacao-workshop-a4.pdf')
      await pg.pdf({ path: arq, format: 'A4', printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
        footerTemplate: '<div style="width:100%;padding:0 16mm;font:500 7.5pt Inter,Arial,sans-serif;color:#4E5F54;display:flex;justify-content:space-between"><span>Workshop do Projeto Resiliência · 18/12/2026</span><span>Página <span class=pageNumber></span> de <span class=totalPages></span></span></div>' })
      console.log('✓', path.relative(RAIZ, arq)); await pg.close()
      if (filtro.includes('a4')) return
    }
    for (const fmt of FMTS) for (const tema of TEMAS) for (const tipo of TIPOS) {
      if (filtro.some(f => ![fmt, tema, tipo].includes(f))) continue
      const H = fmt === 'story' ? 1920 : 1350
      const pg = await nav.newPage({ viewport: { width: 1080, height: H }, deviceScaleFactor: 1 })
      pg.on('pageerror', e => console.log('  erro', tipo, tema, fmt, e.message))
      await pg.goto(`http://127.0.0.1:${PORTA}/convite-workshop/card.html?tipo=${tipo}&tema=${tema}&fmt=${fmt}`)
      await pg.waitForFunction(() => window.__pronto === true, null, { timeout: 30000 })
      await pg.waitForTimeout(300)
      // nada pode passar da borda do card nem invadir o rodapé
      const fora = await pg.evaluate(() => {
        const c = document.getElementById('card').getBoundingClientRect(), rod = document.querySelector('.rodape').getBoundingClientRect()
        return [...document.querySelectorAll('.corpo *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > c.right - 40 || r.bottom > rod.top - 8) }).map(e => e.className || e.tagName).slice(0, 4)
      })
      const arq = path.join(SAIDA, `${tipo}-${tema}-${fmt}.png`)
      await pg.locator('#card').screenshot({ path: arq })
      console.log(fora.length ? '⚠' : '✓', path.relative(RAIZ, arq), fora.length ? 'passa do limite: ' + fora.join(', ') : '')
      await pg.close()
    }
  } finally { await nav.close(); srv.kill() }
})()
