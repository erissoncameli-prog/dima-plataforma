// Painel de Tarefas com banco falso: de quem é a vez (em revisão não é atraso; super_admin valida depois de 10 dias úteis).
// uso: node tests/tarefas-emails/painel.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http'), path = require('node:path'), fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')
const RAIZ = path.resolve(__dirname, '..', '..'), PORTA = 5800 + Math.floor(Math.random() * 90)
fs.mkdirSync(path.join(__dirname, 'saida'), { recursive: true })
const eu = SA.id || SA
const T = (id, titulo, status, criado_por, resp) => ({ id, codigo: 'TR-' + id, titulo, status, prioridade: 'media', dt_prazo: '2026-11-01', criado_por, criado_em: '2026-10-01T12:00:00Z',
  atualizado_em: '2026-10-01T12:00:00Z', ativo: true, tipo: 'outras', dados_tipo: {}, ordem: 1, participantes: resp.map(r => ({ usuario_id: r, papel: 'responsavel' })), vinc_tdrs: [] })
;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
  const srv = http.createServer((q, r) => { const a = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0]))
    if (!a.startsWith(RAIZ) || !fs.existsSync(a) || fs.statSync(a).isDirectory()) { r.writeHead(404); return r.end() }
    r.writeHead(200, { 'Content-Type': TIPOS[path.extname(a)] || 'application/octet-stream' }); fs.createReadStream(a).pipe(r) })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(), falhas = [], ok = (c, m) => { if (!c) falhas.push(m) }
  try {
    const banco = montar({
      usuarios: [{ id: 'u2', nome_completo: 'Bia Criadora', email: 'b@x', perfil: 'coordenacao', ativo: true }],
      tarefas: [T('1', 'Minha entrega', 'em_revisao', 'u2', [eu]), T('2', 'Entrega para mim', 'em_revisao', eu, ['u2']), T('3', 'Entrega vencida', 'em_revisao', 'u2', ['u2']), T('4', 'Fazer mesmo', 'a_fazer', 'u2', [eu])],
      tarefa_tipos: [{ codigo: 'outras', nome: 'Outras', ativo: true, ordem: 9, campos: [] }], atividades: [], tdrs: [], vw_tarefa_progresso: [], tarefa_checklist: [], tarefa_comentarios: [], tarefa_anexos: [],
      __rpc: { fn_fornecedores_diretorio: [], fn_comunicado_lista: { recebidos: [], gerir: [] }, fn_tarefas_em_validacao: [
        { tarefa_id: '1', dias_uteis: 2, posso_validar: false }, { tarefa_id: '2', dias_uteis: 4, posso_validar: true }, { tarefa_id: '3', dias_uteis: 12, posso_validar: true }] },
    })
    const ctx = await nav.newContext({ viewport: { width: 1400, height: 800 } }), p = await ctx.newPage(), erros = []
    p.on('pageerror', e => erros.push(e.message))
    await p.route('**/*', r => { const u = r.request().url()
      if (/js\/vendor\/supabase-js/.test(u)) return r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) })
      return u.startsWith(`http://127.0.0.1:${PORTA}`) ? r.continue() : r.abort() })
    await p.addInitScript(() => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} })
    await p.goto(`http://127.0.0.1:${PORTA}/pages/tarefas.html`)
    await p.waitForSelector('.card[data-id="1"]', { timeout: 15000 })
    const c = id => p.locator(`.card[data-id="${id}"] .c-meta`).innerText()
    ok(/Aguardando Bia Criadora · 2 dias úteis/.test(await c('1')) && !/atrasada/.test(await c('1')), 'entregue por mim: aguarda quem criou, sem atraso: ' + await c('1'))
    ok(/Aguardando você · 4 dias úteis/.test(await c('2')), 'criada por mim: aguarda você')
    ok(/atrasada/.test(await c('4')), 'a fazer vencida segue atrasada')
    ok(/1 atrasada\b/.test(await p.locator('#tk-sub').innerText()), 'contagem de atrasadas: ' + await p.locator('#tk-sub').innerText())
    await p.evaluate(() => TK.aba('minhas'))
    const m = await p.locator('#tk-view').innerText()
    await p.screenshot({ path: path.join(__dirname, 'saida', 'minhas.png') })
    ok(/Para você validar/i.test(m) && /Entregues, aguardando validação/i.test(m) && !/Entrega vencida/.test(m), 'Minhas: grupos')
    await p.evaluate(() => TK.fluxo('3', 'aprovar'))
    await p.waitForSelector('#tk-dlg.on')
    ok(/não validou em 12 dias úteis\. Como super_admin/.test(await p.locator('#tk-dlg').innerText()), 'super_admin decide no lugar')
    await p.evaluate(() => TK.confFechar()); await p.evaluate(() => TK.fluxo('1', 'aprovar')); await p.waitForTimeout(300)
    ok(!(await p.locator('#tk-dlg.on').count()), 'antes de 10 dias úteis o super_admin não aprova')
    ok(!erros.length, 'erros: ' + erros.join(' | '))
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.error('FALHOU:\n- ' + falhas.join('\n- ')); process.exit(1) }
  console.log('OK: painel — de quem é a vez')
})().catch(e => { console.error(e); process.exit(1) })
