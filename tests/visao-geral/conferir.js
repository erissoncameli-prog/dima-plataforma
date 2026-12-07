// Conferência da Visão Geral (pages/dashboard.html) com banco falso: os gráficos de cada guia, as paletas e o tema.
// Abre como super_admin em computador e celular, claro e escuro, e para cada guia:
//   • confere erro na página, página mais larga que a tela e se os gráficos novos apareceram;
//   • salva uma imagem da guia em tests/visao-geral/saida/<guia>-<vista>-<tema>.png;
//   • no computador claro, troca as 5 paletas (imagem de Financiadores por paleta) e testa o clique que abre o detalhe.
// O Chart.js vem do cdnjs (precisa de internet) ou de CHARTJS=<chart.umd.js local>; o resto é local.
// uso: NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node tests/visao-geral/conferir.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5800 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T12:00:00Z'
let seq = 0; const id = p => `${p}-${String(++seq).padStart(4, '0')}`
let sem = 11; const rnd = () => { sem = (sem * 16807) % 2147483647; return (sem - 1) / 2147483646 }

// ── Resultados, atividades e saldo (vw_saldo_atividade)
const RES = [['R1', 'Gestão territorial e ordenamento das APAs'], ['R2', 'Cadeias produtivas da sociobiodiversidade'], ['R3', 'Monitoramento ambiental e regularização']]
  .map(([c, n]) => ({ id: 'res-' + c, codigo: c, nome_pt: n }))
const FASES = ['A_INICIAR', 'ELABORACAO', 'LICITACAO', 'ELABORADO', 'CONTRATADO', 'CONCLUIDO']
const RESP = ['Ana Admin da Silva', 'Bruno Lima Souza', 'Carla Nunes', 'Diego Rocha Alves']
const ativs = [], saldos = []
;[12, 10, 9].forEach((n, ri) => {
  for (let i = 0; i < n; i++) {
    const r = rnd(), fase = r < .14 ? 0 : r < .4 ? 1 : r < .56 ? 2 : r < .68 ? 3 : r < .9 ? 4 : 5
    const orc = Math.round(40000 + rnd() * 120000)
    let pct = fase === 0 ? 0 : Math.round(15 + rnd() * 80)
    if (ri === 1 && i === 2) pct = 121; if (ri === 0 && i === 5) pct = 103; if (ri === 2 && i === 3) pct = 97
    const a = { id: id('atv'), codigo: `${ri + 1}.${1 + Math.floor(i / 4)}.${(i % 4) + 1}-01`, nome_pt: `Atividade ${ri + 1}.${i + 1} do projeto`, fase, resultado_id: RES[ri].id,
      orcamento_usd: orc, ativo: true, responsavel_id: SA }
    a.fase = FASES[fase]; a.__resp = RESP[(ri + i) % 4]; ativs.push(a)
    const comp = orc * pct / 100, pago = comp * (fase >= 4 ? .55 : fase >= 2 ? .2 : 0), ap = comp * .05
    saldos.push({ id: a.id, codigo: a.codigo, nome_pt: a.nome_pt, orcamento_usd: orc, comprometido_usd: comp, pago_usd: pago, a_pagar_usd: ap,
      saldo_livre_usd: orc - comp, pct_comprometido: pct, excedente_contrato_usd: 0,
      status_saldo: orc <= 0 ? 'sem_orcamento' : pct > 100 ? 'extrapolado' : pct >= 95 ? 'critico' : pct >= 75 ? 'atencao' : 'ok' })
  }
})

// ── TDRs com as datas de entrada na fase (tdr_acoes)
const tdrs = [], contratos = []
const ST = ['rascunho', 'submetido', 'pendente_correcao', 'em_avaliacao', 'em_revisao_unesco', 'aprovado', 'em_licitacao', 'contratado', 'cancelado']
ativs.forEach((a, i) => {
  if (a.fase === 'A_INICIAR' && i % 3 !== 1) return
  const n = 1 + Math.floor(rnd() * 2.4)
  for (let k = 0; k < n; k++) {
    const st = a.fase === 'A_INICIAR' ? 'rascunho' : ST[Math.floor(rnd() * ST.length)]
    const entrou = -Math.round(rnd() * (st === 'em_revisao_unesco' ? 70 : 35))
    const t = { id: id('tdr'), numero: `${a.codigo.slice(0, 5)}-00${k + 1}`, atividade_id: a.id, status: st, tipo: 'PJ', valor_usd: Math.round(10000 + rnd() * 40000),
      valor_brl: 0, objeto_pt: 'Objeto do TDR ' + seq, criado_em: ts(entrou - 20), atualizado_em: ts(entrou),
      atividades: { codigo: a.codigo, responsavel: { id: SA, nome_completo: a.__resp } },
      fases_reg: st === 'rascunho' ? [] : [{ status_novo: st === 'em_revisao_unesco' && k % 2 ? 'enviado_unesco' : st, criado_em: ts(entrou) }] }
    if (st === 'em_licitacao') t.dt_licitacao = dia(entrou)
    if (st === 'contratado') { t.dt_contratacao = dia(entrou); contratos.push({ id: id('ct'), numero: '45005' + seq, objeto_pt: 'Contrato', valor_total_brl: t.valor_usd * 5.4, status: 'vigente', tdr_id: t.id, fornecedor_id: 'f' + (seq % 12) }) }
    tdrs.push(t)
  }
})
ativs.forEach(a => { delete a.__resp })

// ── Lançamentos: pagamentos nos últimos 14 meses, a pagar nos próximos 4, 12 fornecedores
const FORN = ['Consultoria Alfa Ltda', 'Instituto Beta de Pesquisa', 'Gama Engenharia', 'Cooperativa Delta', 'Épsilon Serviços', 'Zeta Gráfica', 'Eta Agência',
  'Theta Consultores Associados', 'Iota', 'Kappa', 'Lambda', 'Mu Comunicação']
const lanc = []
for (let m = 13; m >= 0; m--) for (let k = 0; k < 2 + (m % 3); k++) {
  const f = Math.min(11, Math.floor(rnd() * rnd() * 12)), a = ativs[Math.floor(rnd() * ativs.length)], v = Math.round(8000 + rnd() * 60000)
  lanc.push({ id: id('l'), situacao: 'pago', valor_brl: v, valor_usd: Math.round(v / 5.4), dt_pagamento: dia(-m * 30 - k * 3), dt_vencimento: dia(-m * 30 - k * 3),
    descricao: 'Pagamento ' + seq, atividade_id: a.id, atividades: { id: a.id, codigo: a.codigo, nome_pt: a.nome_pt }, fornecedores: { id: 'f' + f, nome: FORN[f] }, contratos: null })
}
;[-12, -3, 5, 12, 25, 40, 70, 95, 120].forEach((n, i) => {
  const a = ativs[i * 3], v = 12000 + i * 6000
  lanc.push({ id: id('l'), situacao: 'a_pagar', valor_brl: v, valor_usd: Math.round(v / 5.4), dt_pagamento: null, dt_vencimento: dia(n), descricao: 'A pagar ' + seq,
    atividade_id: a.id, atividades: { id: a.id, codigo: a.codigo, nome_pt: a.nome_pt }, fornecedores: { id: 'f' + (i % 5), nome: FORN[i % 5] }, contratos: null })
})

// ── Matriz de Resultados
const mz = [], prog = []
;[[1, 300, 62], [1, 2, 100], [1, 500, 38], [1, 40, 15], [2, 20, 12], [2, 8, 25], [2, 100, 18], [3, 6, 40], [3, 12, 22], [3, null, 0]].forEach(([r, meta, pct], i) => {
  const iid = id('mz'); mz.push({ id: iid, resultado: r, produto_codigo: 'P' + r, produto_titulo: 'Produto ' + r, indicador: 'Indicador ' + (i + 1) + ' com nome comprido para conferir a quebra', meta_numerica: meta, unidade: 'un', ativo: true, ordem: i,
    ods: [['13', '15'], ['2', '12'], ['4', '5'], ['6'], ['13', '15', '6'], ['8', '12'], ['11'], ['5', '10'], ['4'], ['5']][i], metas_km: [['1', '2', '3'], ['10'], ['22', '23'], ['7', '11'], ['2', '8'], ['9', '10'], [], ['22'], ['21'], ['22', '23']][i] })
  prog.push({ id: iid, pct_confirmado: pct, realizado_pendente: i === 3 ? 4 : 0 })
})

// ligações atividade → indicador (o indicador 7 fica sem atividade; as 4 últimas atividades, sem indicador)
const atvMz = []
ativs.slice(0, -4).forEach((a, k) => { atvMz.push({ atividade_id: a.id, matriz_item_id: mz[k % 10 === 6 ? 7 : k % 10].id }); if (k % 3 === 0) atvMz.push({ atividade_id: a.id, matriz_item_id: mz[(k + 4) % 10 === 6 ? 8 : (k + 4) % 10].id }) })
const ODS_REF = [['2', 'Fome zero e agricultura sustentável', '#DDA63A'], ['4', 'Educação de qualidade', '#C5192D'], ['5', 'Igualdade de gênero', '#FF3A21'], ['6', 'Água potável e saneamento', '#26BDE2'], ['8', 'Trabalho decente e crescimento econômico', '#A21942'],
  ['10', 'Redução das desigualdades', '#DD1367'], ['11', 'Cidades e comunidades sustentáveis', '#FD9D24'], ['12', 'Consumo e produção responsáveis', '#BF8B2E'], ['13', 'Ação contra a mudança global do clima', '#3F7E44'], ['15', 'Vida terrestre', '#56C02B']].map(([numero, titulo, cor]) => ({ numero, titulo, cor, descricao: 'Objetivo ' + numero + ' da Agenda 2030 (texto de teste).' }))
const KM_REF = [['1', 'Planejamento espacial participativo'], ['2', 'Restauração de ecossistemas degradados'], ['3', 'Conservação de ecossistemas terrestres e marinhos'], ['7', 'Redução da poluição'], ['8', 'Minimizar impactos das mudanças climáticas'], ['9', 'Gestão da vida silvestre de forma sustentável'],
  ['10', 'Agricultura, aquicultura, pesca e silvicultura'], ['11', 'Restauração e manutenção dos serviços ecossistêmicos'], ['21', 'Conhecimento, dados e informação'], ['22', 'Participação de povos indígenas e comunidades'], ['23', 'Igualdade de gênero na governança da biodiversidade']].map(([numero, titulo]) => ({ numero, titulo, resumo: 'Resumo da meta ' + numero + ' (texto de teste).' }))

const banco = montar({
  atividades: ativs, tdrs, resultados: RES, vw_saldo_atividade: saldos, indicadores: [], execucao_financeira: lanc, contratos,
  matriz_itens: mz, vw_matriz_progresso: prog, atividade_matriz: atvMz, ods_refs: ODS_REF, metas_km_refs: KM_REF, vw_matriz_contribuicoes: [], contrato_encerramentos: [],
  cotacoes_ptax: [5.36, 5.41, 5.43, 5.39, 5.36, 5.38].map((v, i) => ({ data: dia(-8 + i), ptax_venda: v, ptax_compra: v - .001 })),
  tarefas: [], tarefa_responsaveis: [],
  __rpc: { fn_fornecedores_diretorio: FORN.map((n, i) => ({ id: 'f' + i, nome: n, tipo: 'PJ', ativo: true })), fn_editais_licitacao: [], fn_minhas_tarefas: [] },
})
banco.configuracoes_sistema[0].projeto_data_acordo = dia(-700)
banco.configuracoes_sistema[0].projeto_data_fim = dia(220)

const GUIAS = [['financiadores', '#ch-ritmo'], ['operacional', '.vg-esteira'], ['resultados', '#vg-din-metas svg'], ['ligacoes', '#vg-teia'], ['execucao', '#vg-fin-forn svg'], ['saldo', '#vg-regua svg'], ['alertas', '.vg-item']]
const PALETAS = ['institucional', 'okabe', 'tol', 'terra', 'cinza']
const VISTAS = [['computador', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const problemas = []
  try {
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1.5 })
      const pg = await ctx.newPage()
      const erros = []
      pg.on('pageerror', e => erros.push(e.message))
      pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) erros.push('console: ' + m.text()) })
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      // CHARTJS=<caminho do chart.umd.js> usa uma cópia local (sem internet)
      await pg.route(/cdnjs\.cloudflare\.com/, r => /Chart\.js/i.test(r.request().url())
        ? (process.env.CHARTJS ? r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(process.env.CHARTJS, 'utf8') }) : r.continue())
        : r.fulfill({ body: '' }))
      await pg.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}'); localStorage.removeItem('dima_graf_paleta') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/dashboard.html`)
      // as guias são desenhadas no 1º clique; Alertas é desenhada logo que os dados chegam
      await pg.waitForFunction(() => { const p = document.getElementById('pane-alertas'); return p && p.firstChild && !p.querySelector('.spinner') }, null, { timeout: 20000 })
        .catch(() => problemas.push(`${vista}-${tema}: Visão Geral não carregou`))
      if (await pg.$('#ch-ritmo')) problemas.push(`${vista}-${tema}: Financiadores foi desenhada antes de ser aberta`)
      for (const [guia, sel] of GUIAS) {
        const nome = `${guia}-${vista}-${tema}`
        await pg.click(`.vg-tab[data-aba="${guia}"]`)
        await pg.waitForTimeout(900)
        if (!await pg.$(sel)) problemas.push(`${nome}: não apareceu ${sel}`)
        const larg = await pg.evaluate(() => ({ doc: document.documentElement.scrollWidth, tela: innerWidth }))
        if (larg.doc > larg.tela + 1) problemas.push(`${nome}: página mais larga que a tela (${larg.doc} > ${larg.tela}): ` + await pg.evaluate(() => { const W = innerWidth
          return [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && !e.closest('.vg-tabs,[style*=overflow]') })
            .slice(0, 6).map(e => e.tagName.toLowerCase() + '.' + String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className).split(' ')[0] + ':' + Math.round(e.getBoundingClientRect().right)).join(' ') }))
        const leit = await pg.evaluate(g => [...document.querySelectorAll('#pane-' + g + ' .vg-leit')].map(e => e.textContent.trim()).filter(Boolean), guia)
        if (tema === 'claro' && vista === 'computador') console.log(guia + ':\n  ' + leit.join('\n  '))
        await pg.screenshot({ path: path.join(SAIDA, nome + '.png'), fullPage: true })
      }
      if (vista === 'celular') {   // no celular a teia abre como lista
        await pg.click('.vg-tab[data-aba="ligacoes"]'); await pg.waitForTimeout(300)
        if (!await pg.$('#vg-teia .vg-teia-piv')) problemas.push('celular-' + tema + ': a teia não abriu como lista')
        await pg.$eval('#vg-teia details', e => { e.open = true })
        await (await pg.$('.vg-teia-card')).screenshot({ path: path.join(SAIDA, 'teia-celular-' + tema + '.png') })
        await pg.waitForTimeout(400)   // o print do cartão muda a janela e a lista se redesenha
        await pg.$eval('#vg-teia details', e => { e.open = true })
        await pg.click('#vg-teia details[open] button.ok-chip'); await pg.waitForTimeout(900)
        if (await pg.evaluate(() => { const o = document.querySelector('.ok-ov'); return !o || o.hidden })) problemas.push('celular-' + tema + ': o ladrilho da lista não abriu o destaque')
        await pg.screenshot({ path: path.join(SAIDA, 'destaque-celular-' + tema + '.png') })
        const fora = await pg.evaluate(() => { const r = document.querySelector('.ok-pop').getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight })
        if (fora) problemas.push('celular-' + tema + ': janela do destaque passa da tela')
        await pg.keyboard.press('Escape'); await pg.waitForTimeout(600)
      }
      if (tema === 'claro' && vista === 'computador') {
        // clique que abre o detalhe (esteira, régua, grade)
        for (const [guia, sel] of [['operacional', '.vg-est'], ['saldo', '#vg-regua circle'], ['financiadores', '.vg-grade button'], ['resultados', '#vg-din-metas circle'], ['execucao', '#vg-fin-forn g']]) {
          await pg.click(`.vg-tab[data-aba="${guia}"]`); await pg.waitForTimeout(500)
          if (!await pg.$(sel)) { problemas.push(`${guia}: não achou ${sel} para clicar`); continue }
          await pg.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await pg.click(sel, { force: true }); await pg.waitForTimeout(200)
          const ok = await pg.evaluate(() => { const p = document.getElementById('chart-popup'); return p && p.style.display === 'block' ? p.querySelector('.cpop-tit').textContent : '' })
          if (!ok) problemas.push(`clique em ${sel} (${guia}) não abriu o detalhe: ` + await pg.evaluate(s => { const e = document.querySelector(s), b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
            return (t ? t.tagName + '.' + t.className : 'nada') + ' | ' + e.outerHTML.slice(0, 160) }, sel)); else console.log(`detalhe ${guia}: ${ok}`)
          await pg.keyboard.press('Escape')
        }
        // Ligações das atividades: teia (computador), clique acende o caminho, lista por ODS e tabela
        await pg.click('.vg-tab[data-aba="ligacoes"]'); await pg.waitForTimeout(400)
        if (!await pg.$('#vg-teia svg')) problemas.push('teia: não desenhou o SVG no computador')
        else {
          const sel = '#vg-teia [data-tv^="o:"]'
          await pg.$eval(sel, e => e.scrollIntoView({ block: 'center' })); await pg.click(sel, { force: true }); await pg.waitForTimeout(250)
          const t = await pg.evaluate(() => ({ sel: !!document.querySelector('#vg-teia svg.tem-sel'), on: document.querySelectorAll('#vg-teia .l.on').length, leit: (document.getElementById('vg-teia-leit') || {}).textContent }))
          if (!t.sel || !t.on) problemas.push('teia: clique no ODS não acendeu o caminho ' + JSON.stringify(t)); else console.log('teia: ' + t.leit + ' (' + t.on + ' linhas)')
          await pg.$eval('#vg-teia', e => e.closest('.vg-card').scrollIntoView({ block: 'start' }))
          // ODS em destaque: cubo girando + janela flutuante; Esc fecha e o caminho segue aceso
          await pg.waitForTimeout(900)
          const d = await pg.evaluate(() => { const o = document.querySelector('.ok-ov'); return o && !o.hidden ? { tit: o.querySelector('#ok-tit').textContent, gira: !!o.querySelector('.ok-cubo.gira'), faces: o.querySelectorAll('.ok-f img').length } : null })
          if (!d || !d.tit || !d.gira || d.faces !== 4) problemas.push('teia: clique no ODS não abriu o destaque com o cubo ' + JSON.stringify(d)); else console.log('destaque: ' + d.tit)
          await pg.screenshot({ path: path.join(SAIDA, 'destaque-ods.png') })
          await pg.keyboard.press('Escape'); await pg.waitForTimeout(600)
          if (await pg.evaluate(() => !document.querySelector('.ok-ov').hidden)) problemas.push('teia: Esc não fechou o destaque')
          if (!await pg.$('#vg-teia svg.tem-sel')) problemas.push('teia: o caminho apagou ao fechar o destaque')
          await (await pg.$('.vg-teia-card')).screenshot({ path: path.join(SAIDA, 'teia-caminho.png') })
          await pg.click('#vg-teia [data-tv^="k:"]', { force: true }); await pg.waitForTimeout(900)
          await pg.screenshot({ path: path.join(SAIDA, 'destaque-km.png') })
          await pg.keyboard.press('Escape'); await pg.waitForTimeout(600)
          await pg.keyboard.press('Escape')
          await pg.click('[data-teia-modo="lista"]'); await pg.waitForTimeout(200)
          await pg.click('[data-teia-piv="o"]'); await pg.waitForTimeout(200)
          if (!await pg.$('#vg-teia .ok-chip')) problemas.push('teia: lista por ODS sem os ladrilhos')
          await pg.$eval('#vg-teia details', e => { e.open = true })
          await (await pg.$('.vg-teia-card')).screenshot({ path: path.join(SAIDA, 'teia-lista-ods.png') })
          await pg.click('[data-teia-modo="teia"]'); await pg.waitForTimeout(200)
          await pg.click('[data-vg-tab="vg-teia"] > .vg-link')
          if (!await pg.$('#vg-teia-dados table')) problemas.push('teia: Ver como tabela não abriu')
          await pg.evaluate(() => localStorage.removeItem('vg_teia_modo'))
        }
        // "Ver como tabela" dos gráficos próprios
        await pg.click('.vg-tab[data-aba="operacional"]'); await pg.waitForTimeout(300)
        await pg.click('[data-vg-tab="vg-esteira"] .vg-link')
        if (!await pg.$('#vg-esteira-dados table')) problemas.push('Ver como tabela da esteira não abriu')
        // paletas
        await pg.click('.vg-tab[data-aba="financiadores"]'); await pg.waitForTimeout(400)
        for (const p of PALETAS) {
          await pg.selectOption('#vg-pal', p); await pg.waitForTimeout(500)
          const attr = await pg.evaluate(() => document.documentElement.getAttribute('data-graf-paleta') || 'institucional')
          if (attr !== p) problemas.push(`paleta ${p}: atributo ${attr}`)
          await pg.screenshot({ path: path.join(SAIDA, 'paleta-' + p + '.png'), fullPage: true })
        }
        const guard = await pg.evaluate(() => localStorage.getItem('dima_graf_paleta'))
        if (guard !== 'cinza') problemas.push('preferência da paleta não gravada (' + guard + ')')
        await pg.selectOption('#vg-pal', 'institucional')
      }
      erros.forEach(e => problemas.push(`${vista}-${tema}: erro na página: ${e}`))
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  console.log(problemas.length ? 'PROBLEMAS:\n' + problemas.join('\n') : 'OK: todas as guias, paletas e cliques, sem erro na página e nada mais largo que a tela.')
  console.log('Imagens em ' + SAIDA)
})()
