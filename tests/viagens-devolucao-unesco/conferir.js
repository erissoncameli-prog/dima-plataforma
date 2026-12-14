// Conferência do envio da devolução à UNESCO (migração 20261226_viagem_devolucao_unesco) com banco falso.
// Envio automático do comprovante (20261227_viagem_devolucao_unesco_auto).
// Abre pages/viagens.html e confere: diária devolvida sem envio mostra "enviando à UNESCO" (automático), sem botão
// nem "Confirmar"; diária cujo envio automático falhou mostra "Enviar à UNESCO"; passagem já pedida mostra "Reenviar pedido" e "Confirmar"; a janela
// de envio lista o anexo, chama a Edge Function com acao 'devolucao' e avisa; protocolo "Não realizado" tem
// o botão "Notificar UNESCO — conclusão". Salva imagens em tests/viagens-devolucao-unesco/saida/.
// uso: PW_CANAL=msedge node tests/viagens-devolucao-unesco/conferir.js   (ou sem PW_CANAL, com o Chromium do Playwright)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 6030 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T15:00:00Z'
const viaj = (o) => Object.assign({ funcao: 'Técnico', tem_passagem: true, sit_passagem: 'aprovado', tem_diaria: true, sit_diaria: 'aprovado',
  cartoes_embarque_urls: [], relatorio_url: null, desfecho: 'nao_realizada', desfecho_justificativa: 'Evento adiado pela organização por força maior',
  trechos: [], diarias: [], beneficiario: null, lancamento_id: 'ef1' }, o)
const dev = (o) => Object.assign({ protocolo_id: 'p2', motivo: 'viagem_nao_realizada', justificativa: 'Evento adiado pela organização por força maior',
  valor_pago_brl: 1200, valor_previsto_brl: 1200, criado_em: ts(-6), unesco_envios: 0, unesco_enviado_em: null }, o)

const P2 = { id: 'p2', numero: 'VGM-2026-021', situacao: 'em_prestacao', destino_principal: 'Manaus', objetivo: 'Oficina',
  dt_saida: dia(-20), dt_retorno: dia(-16), criado_por: 'outra-pessoa', criado_em: ts(-40), aprovado_em: ts(-35), tdr_id: null, notif_log: [],
  comprovantes: [{ id: 'c1', protocolo_id: 'p2', viajante_id: 'v4', tipo: 'bilhete', ativo: true, localizador: 'ABC123',
    arquivo_url: '/object/public/viagens-arquivos/comprovantes/p2/b.pdf', criado_em: ts(-30) }],
  devolucoes: [
    dev({ id: 'd1', numero: 'DEV-2026-0005', viajante_id: 'v3', componente: 'diaria', status: 'devolvido', valor_informado_brl: 1200,
      dt_devolucao: dia(-4), comprovante_url: '/object/public/viagens-arquivos/devolucoes/p2/comp.pdf' }),
    dev({ id: 'd3', numero: 'DEV-2026-0010', viajante_id: 'v5', componente: 'diaria', status: 'devolvido', valor_informado_brl: 600,
      dt_devolucao: dia(-3), comprovante_url: '/object/public/viagens-arquivos/devolucoes/p2/comp2.pdf',
      unesco_auto_tentativas: 5, unesco_auto_erro: 'SMTP recusou a conexão' }),
    dev({ id: 'd2', numero: 'DEV-2026-0006', viajante_id: 'v4', componente: 'passagem', status: 'aguardando_unesco', valor_previsto_brl: 2150.4,
      unesco_enviado_em: ts(-2), unesco_envios: 1 }),
  ],
  viajantes: [
    viaj({ id: 'v3', protocolo_id: 'p2', nome: 'Carla Devolveu', cpf: '333.333.333-33', tem_passagem: false }),
    viaj({ id: 'v4', protocolo_id: 'p2', nome: 'Davi Passagem', cpf: '444.444.444-44', tem_diaria: false }),
    viaj({ id: 'v5', protocolo_id: 'p2', nome: 'Fábio Falhou', cpf: '666.666.666-66', tem_passagem: false }),
  ] }
const P3 = { id: 'p3', numero: 'VGM-2026-031', situacao: 'nao_realizado', destino_principal: 'Belém', objetivo: 'Seminário',
  dt_saida: dia(-30), dt_retorno: dia(-27), criado_por: 'outra-pessoa', criado_em: ts(-50), aprovado_em: ts(-45), tdr_id: null, notif_log: [],
  comprovantes: [], devolucoes: [dev({ id: 'd9', numero: 'DEV-2026-0009', viajante_id: 'v9', componente: 'diaria', status: 'confirmado',
    valor_informado_brl: 800, valor_creditado_brl: 800, forma: 'deposito', dt_devolucao: dia(-20), unesco_enviado_em: ts(-19), unesco_envios: 1,
    comprovante_url: '/object/public/viagens-arquivos/devolucoes/p3/c.pdf' })],
  viajantes: [viaj({ id: 'v9', protocolo_id: 'p3', nome: 'Elisa Não Foi', cpf: '555.555.555-55', tem_passagem: false })] }

const porDev = (m) => ({ __porArg: true, ...Object.fromEntries(Object.entries(m).map(([k, v]) => [JSON.stringify({ p_devolucao: k }), v])), __padrao: { pode: false } })
const banco = montar({
  viagem_protocolos: [P2, P3], vw_viagem_prestacao_viajante: [], beneficiarios: [], beneficiario_dados_bancarios: [],
  vw_tdr_execucao_direta: [], tdrs: [], audit_log: [], cotacoes_usd: [{ id: 'q', data_ref: dia(0), cotacao: 5.4 }], viagem_prestacao_trocas: [],
  __rpc: {
    fn_viagem_devolucao_pode_enviar_unesco: porDev({ d1: { pode: true }, d2: { pode: true }, d3: { pode: true } }),
    fn_viagem_devolucao_pode_confirmar: porDev({ d1: { pode: false, falta_unesco: true }, d2: { pode: true, hash: 'h' }, d3: { pode: false, falta_unesco: true } }),
    fn_viagem_prest_trocaveis: [], fn_viagem_fontes_permitidas: [], fn_viagem_pode_decidir: { decisoes: [] }, fn_viagem_comp_pode: false,
    fn_viagem_bloqueio_beneficiarios: [], fn_viagem_bloqueio_pessoa: { bloqueado: false, n_pendentes: 0 },
  },
})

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
  const ok = (cond, msg) => { if (!cond) problemas.push(msg); else console.log('ok  ', msg) }
  try {
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of [['computador', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]) {
      const nome = `${vista}-${tema}`
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      const erros = []
      const chamadas = []
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.route(/\/functions\/v1\/notificar-unesco-conclusao/, r => {
        chamadas.push(JSON.parse(r.request().postData() || '{}'))
        r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, anexos: 1 }) })
      })
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/viagens.html`)
      await pg.waitForSelector('.vi-pc', { timeout: 15000 }).catch(() => problemas.push(`${nome}: cartões não apareceram`))
      await pg.waitForTimeout(300)
      await pg.evaluate(() => { window.__toasts = []; const o = window.toast; window.toast = (m, t) => { window.__toasts.push([t, m]); try { o(m, t) } catch (e) {} } })

      await pg.evaluate(() => abrirDetalhe('p2'))
      await pg.waitForSelector('#modal-prot.aberto')
      await pg.waitForTimeout(300)
      const itens = await pg.evaluate(() => [...document.querySelectorAll('#mp-body .vi-dev-item')].map(e => e.textContent.replace(/\s+/g, ' ')))
      const d1 = itens.find(t => t.includes('DEV-2026-0005')) || ''
      const d2 = itens.find(t => t.includes('DEV-2026-0006')) || ''
      const d3 = itens.find(t => t.includes('DEV-2026-0010')) || ''
      ok(d1.includes('Comprovante recebido — enviando à UNESCO'), `${nome}: diária sem envio mostra "enviando à UNESCO" (automático)`)
      ok(!d1.includes('Enviar à UNESCO') && !/\bConfirmar\b/.test(d1), `${nome}: diária esperando o envio automático não tem botão de envio nem "Confirmar"`)
      ok(d1.includes('Aguardando o envio automático à UNESCO'), `${nome}: aviso "Aguardando o envio automático à UNESCO"`)
      ok(d3.includes('Envio automático falhou') && d3.includes('Enviar à UNESCO') && d3.includes('SMTP recusou'),
        `${nome}: envio automático que falhou mostra o erro e o botão "Enviar à UNESCO"`)
      ok(d3.includes('Envie à UNESCO antes de confirmar'), `${nome}: aviso "Envie à UNESCO antes de confirmar" quando o automático falhou`)
      ok(d2.includes('Pedido enviado à UNESCO — aguarda o resultado') && d2.includes('Reenviar pedido à UNESCO') && d2.includes('Confirmar'),
        `${nome}: passagem já pedida tem "Reenviar pedido" e "Confirmar"`)
      ok(/pedido enviado à UNESCO em \d{2}\/\d{2}\/\d{4}/.test(d2), `${nome}: data do envio aparece na passagem`)
      await pg.evaluate(() => document.querySelector('#mp-body .vi-dev')?.scrollIntoView({ block: 'center' }))
      await pg.screenshot({ path: path.join(SAIDA, `devolucoes-${nome}.png`) })
      const fora = await pg.evaluate(() => { const w = document.querySelector('#modal-prot .modal'); if (!w) return []; const b = w.getBoundingClientRect(); const n = []; w.querySelectorAll('#mp-body .vi-dev-item button, #mp-body .vi-dev-item .vi-chip').forEach(e => { const x = e.getBoundingClientRect(); if (x.right > b.right + 1) n.push(e.textContent.trim()) }); return n })
      ok(fora.length === 0, `${nome}: botões e selos das devoluções cabem na janela ${fora.join('; ')}`)

      // janela de envio da diária
      await pg.evaluate(() => abrirDevUnesco('d3'))
      await pg.waitForSelector('#modal-dev-unesco.aberto')
      const jan = await pg.evaluate(() => ({ t: document.getElementById('modal-dev-unesco').textContent.replace(/\s+/g, ' '),
        caixa: (() => { const m = document.querySelector('#modal-dev-unesco .modal').getBoundingClientRect(); return m.right <= innerWidth + 1 && m.left >= -1 })() }))
      ok(jan.t.includes('Enviar o comprovante à UNESCO') && jan.t.includes('comprovante do depósito') && jan.t.includes('confirmação do crédito'),
        `${nome}: janela explica o envio e lista o comprovante`)
      ok(jan.caixa, `${nome}: janela de envio cabe na tela`)
      await pg.screenshot({ path: path.join(SAIDA, `enviar-${nome}.png`) })
      await pg.keyboard.press('Escape')
      await pg.waitForTimeout(150)
      const esc1 = await pg.evaluate(() => ({ uni: document.getElementById('modal-dev-unesco').classList.contains('aberto'), prot: document.getElementById('modal-prot').classList.contains('aberto') }))
      ok(!esc1.uni && esc1.prot, `${nome}: Esc fecha só a janela de envio`)

      if (nome === 'computador-claro') {
        await pg.evaluate(() => abrirDevUnesco('d3'))
        await pg.evaluate(() => confirmarDevUnesco())
        await pg.waitForTimeout(300)
        const tt = await pg.evaluate(() => window.__toasts)
        ok(chamadas.some(c => c.acao === 'devolucao' && c.devolucao_id === 'd3'), `${nome}: chama a Edge Function com acao 'devolucao'`)
        await pg.evaluate(() => devDrenarUnesco())
        ok(chamadas.some(c => c.acao === 'drenar_devolucoes'), `${nome}: envio automático chama a Edge Function com acao 'drenar_devolucoes'`)
        ok(tt.some(([tp, m]) => tp === 'success' && /Enviado à UNESCO com 1 anexo/.test(m)), `${nome}: avisa o envio`)
        // passagem: janela lista o bilhete
        await pg.evaluate(() => abrirDevUnesco('d2'))
        const jp = await pg.evaluate(() => document.getElementById('modal-dev-unesco').textContent.replace(/\s+/g, ' '))
        ok(jp.includes('Pedir o reembolso da passagem à UNESCO') && jp.includes('bilhete · ABC123') && jp.includes('Já enviado em'),
          `${nome}: pedido da passagem lista o bilhete e avisa o reenvio`)
        await pg.screenshot({ path: path.join(SAIDA, `pedir-reembolso-${nome}.png`) })
        await pg.keyboard.press('Escape')
        // protocolo "Não realizado": e-mail de conclusão disponível
        await pg.evaluate(() => { fecharModal(); abrirDetalhe('p3') })
        await pg.waitForTimeout(400)
        const rod = await pg.evaluate(() => document.getElementById('mp-footer').textContent.replace(/\s+/g, ' '))
        ok(rod.includes('Notificar UNESCO — conclusão'), `${nome}: protocolo "Não realizado" tem "Notificar UNESCO — conclusão"`)
        await pg.screenshot({ path: path.join(SAIDA, `nao-realizado-${nome}.png`) })
      }
      erros.forEach(e => problemas.push(`${nome}: erro na página: ${e}`))
      await ctx.close()
    }
  } finally {
    await nav.close(); srv.close()
  }
  if (problemas.length) { console.log('\nPROBLEMAS:\n' + problemas.map(p => ' - ' + p).join('\n')); process.exit(1) }
  console.log('\nTudo certo. Imagens em', SAIDA)
})()
