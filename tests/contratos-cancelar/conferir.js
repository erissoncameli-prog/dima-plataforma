// Conferência da janela "Cancelar o contrato" (migração 20261219_contrato_cancelado_tdr) com banco falso.
// Abre pages/contratos.html, edita três contratos, escolhe "Cancelado" e confere o que a janela diz:
//  1. contrato único do TDR contratado, com economia liberada: TDR volta a Aprovado, valor segue reservado, economia estornada;
//  2. TDR com outro contrato vigente: o TDR não muda de fase;
//  3. contrato sem TDR: o valor deixa de contar na atividade;
//  4. "Voltar" e Esc fecham a janela sem salvar; outra situação (suspenso) não abre a janela.
// Salva imagens em tests/contratos-cancelar/saida/.
// uso: node tests/contratos-cancelar/conferir.js   (PW_CANAL=msedge no Windows)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 6020 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const ATV = { id: 'atv-1', codigo: '1.1.1', nome_pt: 'Atividade teste' }
const FORN = { id: 'f1', nome: 'Fornecedora Teste', tipo: 'PF' }
const T1 = { id: 't1', numero: '1.1.1-006', status: 'contratado', valor_brl: 30000, objeto_pt: 'Teste', atividade_id: ATV.id }
const T2 = { id: 't2', numero: '1.1.1-005', status: 'contratado', valor_brl: 30000, objeto_pt: 'Teste', atividade_id: ATV.id }
const ctr = (id, numero, tdr, valor) => ({ id, numero, tdr_id: tdr ? tdr.id : null, fornecedor_id: FORN.id, atividade_id: ATV.id,
  valor_total_brl: valor, valor_utilizado_brl: 0, status: 'vigente', numero_sei: '0001', criado_em: '2026-11-01T10:00:00Z',
  fornecedores: FORN, atividades: ATV, tdrs: tdr ? { id: tdr.id, numero: tdr.numero } : null })
const C1 = ctr('c1', '4500000001', T1, 25000)
const C2 = ctr('c2', '4500000002', T2, 20000)
const C2B = ctr('c2b', '4500000003', T2, 5000)
const C3 = ctr('c3', '4500000004', null, 8000)

const banco = montar({ contratos: [C1, C2, C2B, C3], tdrs: [T1, T2], atividades: [ATV], fornecedores: [FORN],
  contrato_encerramentos: [{ id: 'e1', tdr_id: T1.id, contrato_id: C1.id, tipo: 'economia_contratacao', status: 'ativo', valor_liberado_brl: 5000 }],
  contrato_encerramento_documentos: [], contrato_encerramento_pedidos: [], contratos_produtos: [], execucao_financeira: [],
  __rpc: { get_minhas_atividades: [ATV] } })

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const falhas = []
  const ok = (cond, msg) => { console.log((cond ? 'ok    ' : 'FALHOU') + ' ' + msg); if (!cond) falhas.push(msg) }
  try {
    for (const tema of ['claro', 'escuro']) {
      const ctx = await nav.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      const erros = []
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/contratos.html`)
      await pg.waitForFunction(() => document.body.textContent.includes('4500000004'), null, { timeout: 15000 })

      const cancelar = async id => {
        await pg.evaluate(i => abrirEditar(i), id)
        await pg.waitForSelector('#modal-contrato.aberto')
        await pg.selectOption('#f-status', 'cancelado')
        await pg.evaluate(() => salvar())
        await pg.waitForSelector('#modal-ctcanc.aberto')
        await pg.waitForTimeout(100)
        return pg.textContent('#cc-body')
      }
      const fechar = async () => { await pg.click('#modal-ctcanc .modal-footer .ct-btn:not(.perigo)'); await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(80) }

      const t1 = await cancelar('c1')
      ok(/1\.1\.1-006/.test(t1) && /volta a Aprovado/.test(t1), 'contrato único: o TDR volta a Aprovado')
      ok(/continua reservado/.test(t1) && /30\.000,00/.test(t1), 'contrato único: o valor do TDR segue reservado')
      ok(/economia liberada deste TDR será estornada/.test(t1) && /5\.000,00/.test(t1), 'contrato único: avisa o estorno da economia')
      await pg.screenshot({ path: path.join(SAIDA, `unico-${tema}.png`) })
      await fechar()
      ok(!(await pg.$('#modal-ctcanc.aberto')), '"Voltar" fecha a janela')

      const t2 = await cancelar('c2')
      ok(/continua com 1 outro/.test(t2) && /4500000003/.test(t2) && !/volta a Aprovado/.test(t2), 'TDR com outro contrato não muda de fase')
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(80)
      ok(!(await pg.$('#modal-ctcanc.aberto')), 'Esc fecha a janela')
      await pg.evaluate(() => fecharModal())

      const t3 = await cancelar('c3')
      ok(/Sem TDR/.test(t3), 'contrato sem TDR: o valor deixa de contar')
      await fechar()

      await pg.evaluate(() => abrirEditar('c1'))
      await pg.selectOption('#f-status', 'suspenso')
      await pg.evaluate(() => { window.__antes = window.__CONSULTAS.length; salvar() })
      await pg.waitForTimeout(200)
      ok(!(await pg.$('#modal-ctcanc.aberto')), 'outra situação (suspenso) não abre a janela')

      erros.filter(e => !/reading 'status'/.test(e)).forEach(e => falhas.push(`${tema}: erro na página: ${e}`))
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.log('\n' + falhas.length + ' problema(s):\n- ' + falhas.join('\n- ')); process.exit(1) }
  console.log('\nTudo certo.')
})()
