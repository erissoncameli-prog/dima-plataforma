// Conferência do cartão do TDR (linha do tempo com datas, faixa de valores, contrato compacto) com banco falso.
// Abre pages/tdrs.html em computador e celular, claro e escuro; confere erros, datas da linha do tempo e se algo
// passa da largura do cartão; salva imagens em tests/tdr-cartao/saida/.
// uso: NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node tests/tdr-cartao/conferir.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5990 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T15:00:00Z'
const ATV = { id: 'atv-1', codigo: '1.1.1', nome_pt: 'Atividade teste', responsavel_id: SA, responsavel: { id: SA, nome_completo: 'Ana Admin' } }
const reg = pares => pares.map(([s, n]) => ({ status_novo: s, criado_em: ts(n) }))
const base = o => Object.assign({ atividade_id: ATV.id, atividades: ATV, tipo: 'PJ', valor_usd: 18436, cotacao_registro: 5.37, versao_atual: 3,
  arquivo_url: 'https://drive.google.com/x', prazo_limite: null, contratos: [], fases_reg: [] }, o)

const tdrs = [
  base({ id: 't1', numero: '1.1.1-001', status: 'contratado', valor_brl: 99000, criado_em: ts(-430), prazo_limite: '2026-04-30',
    dt_licitacao: dia(-310), dt_contratacao: dia(-216),
    objeto_pt: 'A execução do Programa demanda suporte técnico qualificado para a gestão de processos intersetoriais e para a coordenação das ações em campo apoiando as atividades dos gestores das referidas Unidades de Conservação (UCs), envolvendo as lideranças e comunidades locais, órgãos governamentais e academia.',
    fases_reg: reg([['submetido', -415], ['pendente_correcao', -411], ['submetido', -405], ['em_avaliacao', -403], ['em_revisao_unesco', -389], ['aprovado', -362]]),
    contratos: [{ id: 'c1', numero: '4500544253', valor_total_brl: 100000, valor_utilizado_brl: 100000, valor_comprometido_brl: 100000, saldo_brl: 0, status: 'encerrado',
      fornecedores: { nome: 'Elielton da Silva Ferreira', tipo: 'PF', cpf_cnpj: '' } }] }),
  base({ id: 't2', numero: '2.3.1-004', tipo: 'PF', status: 'em_avaliacao', valor_brl: 60000, valor_usd: 11173, versao_atual: 2, criado_em: ts(-56), prazo_limite: dia(-6),
    objeto_pt: 'Contratação de consultor individual para elaborar o plano de uso público da APA.',
    fases_reg: reg([['submetido', -38], ['pendente_correcao', -30], ['submetido', -25], ['pendente_correcao', -16], ['submetido', -12], ['em_avaliacao', -9]]) }),
  base({ id: 't3', numero: '3.1.2-002', status: 'em_licitacao', valor_brl: 250000, criado_em: ts(-200), dt_licitacao: dia(-20), arquivo_url: null,
    objeto_pt: 'Aquisição de equipamentos (TDR antigo, sem registro das trocas de fase).', fases_reg: [] }),
  base({ id: 't4', numero: '3.1.2-003', status: 'contratado', valor_brl: 300000, criado_em: ts(-180),
    objeto_pt: 'TDR com dois contratos, um vigente pela metade.', fases_reg: reg([['submetido', -170], ['em_avaliacao', -160], ['em_revisao_unesco', -150], ['aprovado', -140], ['em_licitacao', -100], ['contratado', -60]]),
    contratos: [{ id: 'c2', numero: '4500571659', valor_total_brl: 180000, valor_utilizado_brl: 60000, valor_comprometido_brl: 120000, saldo_brl: 120000, status: 'vigente', fornecedores: { nome: 'Consultoria Alfa Ltda', tipo: 'PJ' } },
      { id: 'c3', numero: '4500571700', valor_total_brl: 90000, valor_utilizado_brl: 0, valor_comprometido_brl: 0, saldo_brl: 90000, status: 'vigente', fornecedores: { nome: 'Beta Engenharia e Serviços Ambientais da Amazônia Ocidental', tipo: 'PJ' } }] }),
  base({ id: 't5', numero: '1.2.1-001', status: 'rascunho', valor_brl: 40000, criado_em: ts(-3), objeto_pt: 'Rascunho recém-criado.' }),
  base({ id: 't6', numero: '1.2.1-002', status: 'cancelado', valor_brl: 40000, criado_em: ts(-90), objeto_pt: 'TDR cancelado.' }),
]

const banco = montar({ tdrs, atividades: [ATV], tdr_cancelamentos: [], contratos: [], cotacoes_usd: [{ id: 'q', data_ref: dia(0), cotacao: 5.4, criado_em: ts(0) }],
  __rpc: { fn_cob_livre: 0, get_minhas_atividades: [ATV] } })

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
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of [['computador', { width: 1500, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 2 })
      const pg = await ctx.newPage()
      const erros = []
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/tdrs.html`)
      await pg.waitForSelector('.td-card', { timeout: 15000 }).catch(() => problemas.push(`${vista}-${tema}: cartões não apareceram`))
      await pg.waitForTimeout(400)
      const r = await pg.evaluate(() => [...document.querySelectorAll('.td-card')].map(c => {
        const b = c.getBoundingClientRect(); let fora = 0
        c.querySelectorAll('*').forEach(e => { if (e.closest('.td-tl')) return; const x = e.getBoundingClientRect(); if (x.width && (x.right > b.right + 1 || x.left < b.left - 1)) fora++ })
        return { num: c.querySelector('.td-num').textContent, fora, fase: (c.querySelector('.td-fase-tx') || {}).textContent?.replace(/\s+/g, ' ').trim(),
          datas: [...c.querySelectorAll('.td-tl-p')].map(p => p.className.replace('td-tl-p', '').trim() + ':' + p.querySelector('.td-tl-dt').textContent) }
      }))
      const nome = `${vista}-${tema}`
      r.forEach(c => { if (c.fora) problemas.push(`${nome}: ${c.num} com ${c.fora} elemento(s) fora do cartão`) })
      erros.forEach(e => problemas.push(`${nome}: erro na página: ${e}`))
      if (nome === 'computador-claro') r.forEach(c => console.log(c.num, '|', c.fase, '\n   ', c.datas.join('  ')))
      const cards = await pg.$$('.td-card')
      for (const [i, el] of cards.slice(0, 4).entries()) await el.screenshot({ path: path.join(SAIDA, `${nome}-${i + 1}.png`) })
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  console.log(problemas.length ? 'PROBLEMAS:\n' + problemas.join('\n') : 'ok: sem problemas')
  process.exit(problemas.length ? 1 : 0)
})()
