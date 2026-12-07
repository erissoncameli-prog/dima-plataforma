// Painel de Tarefas › Comunicados com banco falso: aba, lista "Para mim", lista de gestão, janela do comunicado
// (ciência e quadro de quem leu) e editor (destinatários padrão = usuários, consultores fora).
// uso: node tests/tarefas-comunicados/conferir.js   (PW_CANAL=msedge ou PW_CHROME=<caminho> opcionais)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const PORTA = 5900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(path.join(__dirname, 'saida'), { recursive: true })
const LISTA = { pode_enviar: true, pendentes: 1,
  recebidos: [{ id: 'cm-1', codigo: 'TR-300', titulo: 'Recesso de fim de ano', enviado_em: '2026-12-01T12:00:00Z', remetente: 'Coordenação', lido_em: null, ciente_em: null, n_anexos: 1 }],
  gerir: [{ id: 'cm-1', codigo: 'TR-300', titulo: 'Recesso de fim de ano', situacao: 'enviado', enviado_em: '2026-12-01T12:00:00Z', autor: 'Ana', meu: true, pode_editar: false, total: 3, lidos: 2, cientes: 1, fila: 0, falhas: 1, lembretes: 0 },
          { id: 'cm-2', codigo: 'TR-301', titulo: 'Rascunho', situacao: 'rascunho', criado_em: '2026-12-02T12:00:00Z', autor: 'Ana', meu: true, pode_editar: true, total: 0, lidos: 0, cientes: 0, fila: 0, falhas: 0, lembretes: 0 }] }
const DET = { id: 'cm-1', codigo: 'TR-300', titulo: 'Recesso de fim de ano', mensagem: 'Texto do comunicado.\n\nSegunda linha.', situacao: 'enviado',
  enviado_em: '2026-12-01T12:00:00Z', remetente: 'Coordenação', gestor: true, pode_editar: false, anexos: [{ id: 'a1', nome: 'calendario.pdf', url: 'x', tamanho: 1000 }],
  eu: { lido_em: null, ciente_em: null }, retificacoes: [],
  destinatarios: [{ nome: 'Ana', tipo: 'usuario', email: 'a@x', lido_em: '2026-12-01T13:00:00Z', ciente_em: '2026-12-01T13:00:00Z', ciente_origem: 'plataforma' },
                  { nome: 'Bia', tipo: 'usuario', email: 'b@x', lido_em: '2026-12-01T14:00:00Z', ciente_em: null },
                  { nome: 'Fornecedor X', tipo: 'fornecedor', email: 'f@x', lido_em: null, ciente_em: null, email_erro: 'recusado' }] }

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const falhas = []
  const ok = (c, msg) => { if (!c) falhas.push(msg) }
  try {
    const banco = montar({
      usuarios: [{ id: 'u2', nome_completo: 'Bia Técnica', email: 'b@x', perfil: 'tecnico', ativo: true },
                 { id: 'u3', nome_completo: 'Caio Consultor', email: 'c@x', perfil: 'consultor_externo', ativo: true }],
      tarefas: [], tarefa_tipos: [{ codigo: 'outras', nome: 'Outras', ativo: true, ordem: 9, campos: [] }, { codigo: 'comunicado', nome: 'Comunicado', ativo: true, ordem: 5, campos: [] }],
      atividades: [], tdrs: [], vw_tarefa_progresso: [], tarefa_checklist: [],
      __rpc: { fn_comunicado_lista: LISTA, fn_comunicado_detalhe: DET, fn_fornecedores_diretorio: [{ id: 'f1', nome: 'Fornecedor X', tipo: 'PJ', ativo: true, tem_email: true }] },
    })
    const pg = await (await nav.newContext({ viewport: { width: 1366, height: 860 } })).newPage()
    const erros = []
    pg.on('pageerror', e => erros.push(e.message))
    await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
    await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
    await pg.addInitScript(() => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} })
    await pg.goto(`${BASE}/pages/tarefas.html?aba=comunicados`)
    await pg.waitForSelector('.cm-painel', { timeout: 20000 }).catch(() => falhas.push('aba Comunicados não abriu'))
    ok(await pg.locator('.cm-item').count() === 1, 'Para mim: esperado 1 comunicado')
    ok(/1/.test(await pg.locator('#cm-aba-n').textContent().catch(() => '')), 'contador da aba sem o pendente')
    await pg.click('[data-cm-vista="gerir"]').catch(() => falhas.push('sem a vista Enviados e rascunhos'))
    ok(await pg.locator('.cm-tabela tbody tr').count() === 2, 'Enviados e rascunhos: esperado 2 linhas')
    await pg.click('.cm-tabela tbody tr >> nth=0')
    await pg.waitForSelector('#cm-ov .cm-kpis', { timeout: 5000 }).catch(() => falhas.push('janela do comunicado sem o quadro de ciência'))
    const txt = await pg.locator('#cm-ov').textContent().catch(() => '')
    ok(/Estou ciente/.test(txt), 'janela sem "Estou ciente"')
    ok(/deram ciência/.test(txt) && /Aguardando/.test(txt), 'janela sem a lista de ciência')
    ok(/calendario\.pdf/.test(txt), 'janela sem o anexo')
    await pg.screenshot({ path: path.join(__dirname, 'saida', 'detalhe.png') }).catch(() => {})
    await pg.keyboard.press('Escape')
    await pg.waitForTimeout(300)
    ok(!(await pg.locator('#cm-ov').isVisible().catch(() => false)), 'Esc não fechou a janela')
    await pg.click('[data-cm-acao="novo"]')
    await pg.waitForSelector('#cm-ov [data-cm-todos]', { timeout: 5000 }).catch(() => falhas.push('editor sem grupos de destinatários'))
    const marcados = await pg.evaluate(() => [...document.querySelectorAll('#cm-ov [data-cm-todos]')].map(i => [i.dataset.cmTodos, i.checked]))
    ok(marcados.some(([k, v]) => /internos/.test(k) && v), 'usuários não vêm marcados: ' + JSON.stringify(marcados))
    ok(marcados.some(([k, v]) => /consultores/.test(k) && !v), 'consultores vêm marcados: ' + JSON.stringify(marcados))
    await pg.screenshot({ path: path.join(__dirname, 'saida', 'editor.png') }).catch(() => {})
    erros.forEach(e => falhas.push('erro na página: ' + e))
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.log('FALHAS:\n - ' + falhas.join('\n - ')); process.exit(1) }
  console.log('OK: Comunicados — lista, janela e editor conferidos')
})()
