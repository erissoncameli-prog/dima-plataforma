// Visão Geral › Minhas tarefas com banco falso: avaliações, conferências e vencimentos aparecem; função com erro
// mostra "Não foi possível carregar" (antes virava "Nenhum…" e escondia o defeito).
// uso: node tests/visao-geral/minhas-tarefas.js   (PW_CANAL=msedge ou PW_CHROME=<caminho> opcionais)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const PORTA = 5900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

const AVAL = [1, 2].map(i => ({ entrega_id: 'ent-' + i, produto_id: 'p-' + i, produto_desc: 'Relatório técnico ' + i, produto_num: i, contrato_id: 'c1',
  contrato_numero: '4500000001', atividade_id: 'a1', atividade_cod: '1.1.1', atividade_nome: 'Atividade de teste', fornecedor_nome: 'Fornecedor X',
  dt_entrega: dia(-i), arquivo_nome: 'produto' + i + '.pdf', dias_aguardando: i * 2 }))
const VENC = [[-10, 'pendente'], [5, 'em_analise'], [25, 'pendente']].map(([d, s], i) => ({ produto_id: 'v-' + i, produto_desc: 'Produto que vence ' + i,
  produto_num: 10 + i, contrato_numero: '4500000002', atividade_cod: '1.2.1', dt_vencimento: dia(d), dias_restantes: d, situacao: s }))
const CONF = [
  { entrega_id: 'cf-1', numero_produto: 3, descricao: 'Oficina comunitária', contrato_numero: '4500000003', atividade_codigo: '1.5.2', fornecedor: 'Empresa Y',
    iniciada_em: dia(-9) + 'T12:00:00Z', partes: { matriz: null, genero: { feita: true } }, bloqueio: { matriz: null, genero: null } },
  { entrega_id: 'cf-2', numero_produto: 4, descricao: 'Não é minha', contrato_numero: '4500000004', atividade_codigo: '1.5.3', fornecedor: 'Empresa Z',
    iniciada_em: dia(-1) + 'T12:00:00Z', partes: { matriz: null, genero: null }, bloqueio: { matriz: 'Não designada', genero: 'Não designada' } },
]
const COM = { pode_enviar: false, gerir: [], pendentes: 1, recebidos: [
  { id: 'cm-1', codigo: 'TR-200', titulo: 'Recesso de fim de ano', enviado_em: dia(-4) + 'T12:00:00Z', remetente: 'Coordenação', lido_em: null, ciente_em: null, n_anexos: 1 },
  { id: 'cm-2', codigo: 'TR-199', titulo: 'Já dei ciência', enviado_em: dia(-8) + 'T12:00:00Z', remetente: 'Coordenação', lido_em: dia(-7), ciente_em: dia(-7), n_anexos: 0 },
] }
const CENARIOS = {
  dados: { get_minhas_tarefas: AVAL, get_produtos_vencendo: VENC, get_minhas_entregas_devolvidas: [], fn_conf_fila: CONF, fn_comunicado_lista: COM },
  erro: { get_minhas_tarefas: { __erro: 'structure of query does not match' }, get_produtos_vencendo: { __erro: 'function extract(unknown, integer) does not exist' },
          get_minhas_entregas_devolvidas: [], fn_conf_fila: [], fn_comunicado_lista: { __erro: 'comunicado falhou' } },
}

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
    for (const [nome, rpc] of Object.entries(CENARIOS)) {
      const banco = montar({ atividades: [], tdrs: [], vw_saldo_atividade: [], resultados: [], notificacoes: [], __rpc: { fn_editais_licitacao: [], ...rpc } })
      const pg = await (await nav.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
      const erros = []
      // o Chart.js (gráficos das outras guias) é bloqueado de propósito: o erro dele não conta
      pg.on('pageerror', e => { if (!/Chart is not defined/.test(e.message)) erros.push(e.message) })
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(() => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} })
      await pg.goto(`${BASE}/pages/dashboard.html`)
      await pg.waitForSelector('#pane-tarefas .vg-saud', { timeout: 20000 }).catch(() => falhas.push(nome + ': painel não carregou'))
      const r = await pg.evaluate(() => {
        const card = t => [...document.querySelectorAll('#pane-tarefas .vg-card')].find(c => c.querySelector('.vg-tit')?.textContent.trim() === t)
        const com = card('Comunicados aguardando sua ciência'), comErro = card('Comunicados'), aval = card('Avaliações pendentes'), venc = card('Vencimentos próximos'), conf = card('Conferências pendentes')
        return {
          com: com ? com.querySelectorAll('.vg-item').length : 0, comLink: com?.querySelector('a.vg-btn')?.getAttribute('href') || '',
          comErro: !!comErro?.querySelector('.vg-erro-carga'),
          aval: aval ? aval.querySelectorAll('#lista-aval .vg-item').length : -1, avalErro: !!aval?.querySelector('.vg-erro-carga'),
          avalTxt: aval?.textContent || '', venc: venc ? venc.querySelectorAll('.vg-venc').length : -1, vencErro: !!venc?.querySelector('.vg-erro-carga'),
          vencTxt: venc?.textContent || '', conf: conf ? conf.querySelectorAll('.vg-item').length : 0,
          confLink: conf?.querySelector('a.vg-btn')?.getAttribute('href') || '', saud: document.querySelector('#pane-tarefas .vg-saud p')?.textContent || '',
        }
      })
      if (nome === 'dados') {
        ok(r.aval === 2, `dados: avaliações = ${r.aval} (esperado 2)`)
        ok(r.venc === 3, `dados: vencimentos = ${r.venc} (esperado 3)`)
        ok(/10\s*dias atrás/.test(r.vencTxt), 'dados: vencido há 10 dias não aparece como "dias atrás"')
        ok(r.conf === 1, `dados: conferências = ${r.conf} (esperado 1: a bloqueada não entra)`)
        ok(r.confLink === 'produtos.html?conferencia=cf-1&parte=matriz', 'dados: link da conferência = ' + r.confLink)
        ok(/1 produto\(s\) para conferir/.test(r.saud), 'dados: saudação sem as conferências: ' + r.saud)
        ok(r.com === 1, `dados: comunicados = ${r.com} (esperado 1: o com ciência não entra)`)
        ok(r.comLink === 'tarefas.html?comunicado=cm-1', 'dados: link do comunicado = ' + r.comLink)
        ok(/1 comunicado\(s\) aguardando sua ciência/.test(r.saud), 'dados: saudação sem os comunicados: ' + r.saud)
      } else {
        ok(r.avalErro && /Não foi possível carregar/.test(r.avalTxt) && !/Nenhuma avaliação/.test(r.avalTxt), 'erro: avaliações não mostraram o erro')
        ok(r.comErro, 'erro: comunicados não mostraram o erro')
        ok(r.vencErro && /extract/.test(r.vencTxt) && !/Nenhum vencimento/.test(r.vencTxt), 'erro: vencimentos não mostraram o erro')
      }
      erros.forEach(e => falhas.push(nome + ': erro na página: ' + e))
      await pg.context().close()
    }
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.log('FALHAS:\n - ' + falhas.join('\n - ')); process.exit(1) }
  console.log('OK: Minhas tarefas — dados e erro conferidos')
})()
