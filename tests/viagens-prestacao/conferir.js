// Conferência da prestação de contas por viajante (migração 20261204_viagem_prestacao_viajante) com banco falso.
// Abre pages/viagens.html e confere: cartão "1 de 2 viajantes em dia"; selo de cada viajante no detalhe; sem
// "Confirmar realizado" enquanto falta documento; a janela de prestação envia só um viajante e exige os cartões
// de embarque quando houve passagem comprada; coluna "Prestação" dos beneficiários; trava ao escolher um
// beneficiário bloqueado. Salva imagens em tests/viagens-prestacao/saida/.
// uso: NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node tests/viagens-prestacao/conferir.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 6010 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T15:00:00Z'

const BA = { id: 'b-a', nome: 'Ana Viajante', cpf: '111.111.111-11', email: 'ana@v.br', cargo: 'Técnica', ativo: true }
const BB = { id: 'b-b', nome: 'Bruno Atrasado', cpf: '222.222.222-22', email: 'bruno@v.br', cargo: 'Consultor', ativo: true }
const viaj = (o) => Object.assign({ funcao: 'Técnico', tem_passagem: true, sit_passagem: 'aprovado', tem_diaria: true, sit_diaria: 'aprovado',
  cartoes_embarque_urls: [], relatorio_url: null, desfecho: null, trechos: [], diarias: [], beneficiario: null }, o)

const P1 = { id: 'p1', numero: 'VGM-2026-027', situacao: 'em_prestacao', destino_principal: 'Brasília', objetivo: 'Reunião técnica',
  dt_saida: dia(-12), dt_retorno: dia(-9), criado_por: SA, criado_em: ts(-30), aprovado_em: ts(-25), tdr_id: null, notif_log: [], devolucoes: [], comprovantes: [],
  viajantes: [
    viaj({ id: 'v1', protocolo_id: 'p1', nome: BA.nome, cpf: BA.cpf, email: BA.email, relatorio_url: '/object/public/viagens-arquivos/a.pdf', relatorio_nome: 'relatorio.pdf', cartoes_embarque_urls: ['/object/public/viagens-arquivos/c1.png', '/object/public/viagens-arquivos/c2.png'] }),
    viaj({ id: 'v2', protocolo_id: 'p1', nome: BB.nome, cpf: BB.cpf, email: BB.email }),
  ] }
const P2 = { id: 'p2', numero: 'VGM-2026-021', situacao: 'em_prestacao', destino_principal: 'Manaus', objetivo: 'Oficina',
  dt_saida: dia(-20), dt_retorno: dia(-16), criado_por: SA, criado_em: ts(-40), aprovado_em: ts(-35), tdr_id: null, notif_log: [], comprovantes: [],
  devolucoes: [{ id: 'd1', viajante_id: 'v3', componente: 'diaria', status: 'devolvido', criado_em: ts(-5) }, { id: 'd2', viajante_id: 'v4', componente: 'diaria', status: 'aguardando_devolucao', criado_em: ts(-5) }],
  viajantes: [
    viaj({ id: 'v3', protocolo_id: 'p2', nome: 'Carla Devolveu', cpf: '333.333.333-33', desfecho: 'nao_realizada' }),
    viaj({ id: 'v4', protocolo_id: 'p2', nome: 'Davi Não Devolveu', cpf: '444.444.444-44', desfecho: 'nao_realizada' }),
  ] }

const prest = [
  { viajante_id: 'v1', protocolo_id: 'p1', situacao: 'em_dia', falta: [], dias_atraso: 4, prazo: dia(-4) },
  { viajante_id: 'v2', protocolo_id: 'p1', situacao: 'pendente', falta: ['relatorio', 'cartoes'], dias_atraso: 4, prazo: dia(-4) },
  { viajante_id: 'v3', protocolo_id: 'p2', situacao: 'em_dia', falta: [], dias_atraso: 11, prazo: dia(-11) },
  { viajante_id: 'v4', protocolo_id: 'p2', situacao: 'pendente', falta: ['devolucao_diarias'], dias_atraso: 11, prazo: dia(-11) },
]

const BLOQ_BB = { bloqueado: true, motivo: 'limite', n_pendentes: 2, maior_atraso: 4,
  pendentes: [{ numero: 'VGM-2026-027' }, { numero: 'VGM-2026-030' }],
  mensagem: 'O viajante já tem 2 protocolos com prestação de contas em aberto (VGM-2026-027, VGM-2026-030). Só pode entrar em outro depois de prestar contas de um deles.' }

const banco = montar({
  viagem_protocolos: [P1, P2], vw_viagem_prestacao_viajante: prest, beneficiarios: [BA, BB], beneficiario_dados_bancarios: [],
  vw_tdr_execucao_direta: [], tdrs: [], audit_log: [], cotacoes_usd: [{ id: 'q', data_ref: dia(0), cotacao: 5.4 }],
  // troca de arquivos da prestação antes de validar (20261216_viagem_prestacao_troca)
  viagem_prestacao_trocas: [{ id: 't1', protocolo_id: 'p1', viajante_id: 'v1', tipo: 'cartao', acao: 'trocar',
    arquivo_anterior: '/object/public/viagens-arquivos/c0.png', arquivo_novo: '/object/public/viagens-arquivos/c2.png',
    motivo: 'cartão da ida no lugar da volta', origem: 'plataforma', feito_por: SA, criado_em: ts(-2) }],
  viagem_viajantes: P1.viajantes.map(v => ({ id: v.id, relatorio_url: v.relatorio_url, relatorio_nome: v.relatorio_nome || null, cartoes_embarque_urls: v.cartoes_embarque_urls })),
  __rpc: {
    fn_viagem_prest_trocaveis: { __porArg: true, [JSON.stringify({ p_protocolo: 'p1' })]: ['v1', 'v2'], __padrao: [] },
    fn_viagem_prestacao_trocar: { relatorio_url: null, cartoes: 1 },
    fn_viagem_fontes_permitidas: [], fn_viagem_pode_decidir: { decisoes: [] }, fn_viagem_comp_pode: false,
    fn_viagem_bloqueio_beneficiarios: [{ beneficiario_id: 'b-b', bloqueado: true, motivo: 'limite', n_pendentes: 2, maior_atraso: 4, numeros: ['VGM-2026-027', 'VGM-2026-030'] }],
    fn_viagem_bloqueio_pessoa: { __porArg: true,
      [JSON.stringify({ p_cpf: BB.cpf, p_email: BB.email, p_beneficiario: BB.id, p_protocolo: null })]: BLOQ_BB,
      __padrao: { bloqueado: false, n_pendentes: 0 } },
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
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/viagens.html`)
      await pg.waitForSelector('.vi-pc', { timeout: 15000 }).catch(() => problemas.push(`${nome}: cartões não apareceram`))
      await pg.waitForTimeout(300)
      // guarda os avisos (toast) para conferir
      await pg.evaluate(() => { window.__toasts = []; const o = window.toast; window.toast = (m, t) => { window.__toasts.push([t, m]); try { o(m, t) } catch (e) {} } })
      // o banco falso não tem upload de arquivo: simula o envio ao Storage
      await pg.evaluate(() => { const f = db.storage.from; db.storage.from = b => ({ ...f(b), upload: async () => ({ error: null }), getPublicUrl: p => ({ data: { publicUrl: '/object/public/' + b + '/' + p } }) }) })

      const card = await pg.evaluate(() => document.querySelector('.vi-pc')?.textContent.replace(/\s+/g, ' '))
      ok(/1 de 2 viajantes em dia/.test(card || ''), `${nome}: cartão mostra "1 de 2 viajantes em dia"`)

      await pg.evaluate(() => abrirDetalhe('p1'))
      await pg.waitForSelector('#modal-prot.aberto')
      await pg.waitForTimeout(200)
      const det = await pg.evaluate(() => ({ corpo: document.getElementById('mp-body').textContent.replace(/\s+/g, ' '), rod: document.getElementById('mp-footer').textContent.replace(/\s+/g, ' ') }))
      ok(det.corpo.includes('Prestação em dia'), `${nome}: viajante que entregou aparece "Prestação em dia"`)
      ok(det.corpo.includes('Falta: relatório de viagem, cartões de embarque'), `${nome}: colega mostra o que falta`)
      ok(!det.rod.includes('Confirmar realizado') && det.rod.includes('Falta a prestação de Bruno Atrasado'), `${nome}: sem "Confirmar realizado" enquanto falta documento`)
      await pg.screenshot({ path: path.join(SAIDA, `detalhe-${nome}.png`), fullPage: false })
      const fora = await pg.evaluate(() => { const w = document.querySelector('#modal-prot .modal, #modal-prot > div'); if (!w) return []; const b = w.getBoundingClientRect(); const n = []; w.querySelectorAll('#mp-body .vi-chip').forEach(e => { const x = e.getBoundingClientRect(); if (x.right > b.right + 1) n.push(e.textContent.trim() + ' (' + Math.round(x.right - b.right) + 'px)') }); return n })
      ok(fora.length === 0, `${nome}: nenhum selo passa da janela ${fora.join('; ')}`)
      await pg.evaluate(() => [...document.querySelectorAll('#mp-body .vi-chip')].pop()?.scrollIntoView({ block: 'center' }))
      await pg.screenshot({ path: path.join(SAIDA, `detalhe-viajantes-${nome}.png`) })

      // Trocar/remover arquivos já enviados (só antes de validar)
      const tr = await pg.evaluate(() => ({
        botoes: [...document.querySelectorAll('#mp-body button')].filter(b => /^(Trocar|Remover)$/.test(b.textContent.trim())).length,
        hist: document.querySelector('#mp-body .vi-prest-hist summary')?.textContent.replace(/\s+/g, ' ').trim() || '' }))
      ok(tr.botoes === 5, `${nome}: relatório e 2 cartões com Trocar/Remover (${tr.botoes} botões)`)
      ok(/Trocas e remoções \(1\)/.test(tr.hist), `${nome}: histórico das trocas aparece`)
      const acr = await pg.evaluate(() => [...document.querySelectorAll('#mp-body button')].filter(b => /Acrescentar cartão/.test(b.textContent)).length)
      ok(acr === 1, `${nome}: quem já enviou a prestação tem "Acrescentar cartão", que grava na hora (${acr})`)
      await pg.evaluate(() => prestTrocaAbrir('v1', 'cartao', 'remover', 1))
      await pg.waitForSelector('#modal-prest-troca.aberto')
      await pg.screenshot({ path: path.join(SAIDA, `troca-${nome}.png`) })
      const caixa = await pg.evaluate(() => { const m = document.querySelector('#modal-prest-troca .modal').getBoundingClientRect(); return m.right <= innerWidth + 1 && m.left >= -1 })
      ok(caixa, `${nome}: janela de troca cabe na tela`)
      await pg.keyboard.press('Escape')
      await pg.waitForTimeout(150)
      const esc1 = await pg.evaluate(() => ({ troca: document.getElementById('modal-prest-troca').classList.contains('aberto'), prot: document.getElementById('modal-prot').classList.contains('aberto') }))
      ok(!esc1.troca && esc1.prot, `${nome}: Esc fecha só a janela de troca, o protocolo continua aberto`)

      if (nome === 'computador-claro') {
        // troca: motivo curto é recusado na tela; com motivo, chama a função e avisa
        await pg.evaluate(() => prestTrocaAbrir('v1', 'cartao', 'remover', 2))
        await pg.fill('#ptr-motivo', 'curto')
        await pg.evaluate(() => prestTrocaConfirmar())
        const e1 = await pg.evaluate(() => document.getElementById('ptr-erro').textContent)
        ok(/mínimo 10/.test(e1), `${nome}: troca sem motivo suficiente é recusada`)
        await pg.fill('#ptr-motivo', 'cartão duplicado, mesma foto')
        await pg.evaluate(() => { window.__toasts = []; return prestTrocaConfirmar() })
        await pg.waitForTimeout(300)
        let tt = await pg.evaluate(() => window.__toasts)
        ok(tt.some(([tp, m]) => tp === 'success' && /Cartão removido/.test(m)), `${nome}: remover cartão chama a função e avisa`)
        // trocar relatório exige o arquivo novo em PDF
        await pg.evaluate(() => { abrirDetalhe('p1') })
        await pg.waitForTimeout(300)
        await pg.evaluate(() => prestTrocaAbrir('v1', 'relatorio', 'trocar', 0))
        await pg.setInputFiles('#ptr-arquivo', { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('x') })
        const e2 = await pg.evaluate(() => document.getElementById('ptr-erro').textContent)
        ok(/tem de ser PDF/.test(e2), `${nome}: relatório novo tem de ser PDF`)
        await pg.setInputFiles('#ptr-arquivo', { name: 'certo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
        await pg.fill('#ptr-motivo', 'anexei o relatório de outra missão')
        await pg.evaluate(() => { window.__toasts = []; return prestTrocaConfirmar() })
        await pg.waitForTimeout(300)
        tt = await pg.evaluate(() => window.__toasts)
        ok(tt.some(([tp, m]) => tp === 'success' && /Arquivo trocado/.test(m)), `${nome}: trocar relatório envia e avisa`)
        // na janela de prestação, o relatório já enviado tem "Trocar relatório" (sem o antigo "Substituir")
        await pg.evaluate(() => { fecharModal(); abrirPrestacao('p1') })
        await pg.waitForSelector('#prest-ja-rel-0')
        const pf = await pg.evaluate(() => document.getElementById('mp-body').textContent.replace(/\s+/g, ' '))
        ok(pf.includes('Trocar relatório') && !pf.includes('Substituir relatório'), `${nome}: janela de prestação oferece "Trocar relatório"`)
        await pg.evaluate(() => fecharModal())

        // VGM-021: quem devolveu fica em dia; quem não devolveu, pendente
        await pg.evaluate(() => { fecharModal(); abrirDetalhe('p2') })
        await pg.waitForTimeout(400)
        const d2 = await pg.evaluate(() => document.getElementById('mp-body').textContent.replace(/\s+/g, ' '))
        ok(d2.includes('Prestação em dia') && d2.includes('Falta: comprovante de devolução das diárias'), `${nome}: VGM-021 separa quem devolveu de quem não devolveu`)

        // Prestação: envia só o Bruno; sem cartões é recusado, com cartões passa
        await pg.evaluate(() => { fecharModal(); abrirPrestacao('p1') })
        await pg.waitForSelector('#inp-rel-1', { state: 'attached' })
        await pg.screenshot({ path: path.join(SAIDA, `prestacao-${nome}.png`) })
        const pdf = { name: 'relatorio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }
        await pg.setInputFiles('#inp-rel-1', pdf)
        await pg.evaluate(() => { window.__toasts = []; return enviarPrestacao() })
        let t = await pg.evaluate(() => window.__toasts)
        ok(t.some(([tp, m]) => tp === 'error' && /cartões de embarque são obrigatórios/.test(m)), `${nome}: sem cartões de embarque a prestação é recusada`)
        await pg.setInputFiles('#inp-emb-1', { name: 'cartao.png', mimeType: 'image/png', buffer: Buffer.from('x') })
        const av = await pg.evaluate(() => document.getElementById('emb-count-1')?.textContent || '')
        ok(/ainda não gravado/.test(av) && /Enviar prestação de contas/.test(av), `${nome}: cartão escolhido avisa que falta clicar em Enviar`)
        await pg.evaluate(() => { window.__toasts = []; return enviarPrestacao() })
        t = await pg.evaluate(() => window.__toasts)
        ok(t.some(([tp, m]) => tp === 'success' && /Prestação de Bruno Atrasado enviada/.test(m)), `${nome}: envia só o viajante que anexou, sem esperar o colega`)

        // Beneficiários: coluna "Prestação"
        await pg.evaluate(() => carregarBenef())
        await pg.waitForTimeout(300)
        const lb = await pg.evaluate(() => document.getElementById('lista-benef')?.textContent.replace(/\s+/g, ' ') || '')
        ok(lb.includes('bloqueado · 2 protocolos em aberto') && lb.includes('em dia'), `${nome}: coluna Prestação mostra bloqueado/em dia`)

        // Novo protocolo: escolher o beneficiário bloqueado
        await pg.evaluate(() => abrirFormNovo())
        await pg.waitForTimeout(300)
        await pg.evaluate(() => selecionarBenefViajante(0, 'b-b'))
        await pg.waitForTimeout(300)
        const st = await pg.evaluate(() => document.getElementById('vn-benef-status-0')?.textContent.replace(/\s+/g, ' ') || '')
        ok(st.includes('Beneficiário bloqueado') && st.includes('Bruno Atrasado já tem 2 protocolos'), `${nome}: beneficiário bloqueado não entra no protocolo novo`)
        await pg.evaluate(() => selecionarBenefViajante(0, 'b-a'))
        await pg.waitForTimeout(300)
        const st2 = await pg.evaluate(() => document.getElementById('vn-benef-status-0')?.textContent || '')
        ok(!st2.includes('bloqueado'), `${nome}: beneficiário em dia entra normalmente`)
        await pg.screenshot({ path: path.join(SAIDA, `novo-${nome}.png`) })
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
