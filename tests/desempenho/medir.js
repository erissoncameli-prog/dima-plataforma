// Medição de desempenho das páginas com banco falso (nada toca o Supabase).
// Cada consulta ao banco demora LAT ms (padrão 100), como uma ida e volta real. Para cada página mede:
//   • consultas  = quantas consultas/RPCs a página faz ao abrir (até o banco ficar quieto por 1,5 s);
//   • etapas     = quantas rodadas de espera em sequência (tempo do banco ÷ LAT): 1 = tudo de uma vez;
//   • pronto (ms) = da abertura até a última resposta do banco que a tela espera (sem sino nem 2º plano);
//   • KB         = arquivos baixados ao abrir (JS/CSS/HTML locais e bibliotecas), sem compressão;
//   • scripts    = quantos <script src> a página baixa antes de rodar.
// Bibliotecas de CDN vêm de LIBS (pasta node_modules com chart.js, xlsx, jspdf, mammoth); sem ela, vão vazias.
// A cotação externa (AwesomeAPI) responde em 800 ms, como um serviço de fora.
// uso: LIBS=<pasta>/node_modules node tests/desempenho/medir.js [--json saida.json] [--so dashboard,tdrs]
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

// RAIZ=<outra cópia do projeto> mede aquela versão (ex.: um git worktree do commit anterior)
const RAIZ = path.resolve(process.env.RAIZ || path.join(__dirname, '..', '..'))
const LAT = Number(process.env.LAT || 100)
const LIBS = process.env.LIBS || ''
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }
const PAGINAS = (arg('--so') || 'dashboard,tdrs,contratos,financeiro,viagens,atividades,produtos,tarefas,patrimonio,remanejamentos,relatorios,matriz,fornecedores,acervo,auditoria,usuarios,mapa')
  .split(',')

const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }
const LIB_ARQ = { 'chart.umd': 'chart.js/dist/chart.umd.js', 'xlsx.full.min': 'xlsx/dist/xlsx.full.min.js', 'jspdf.umd.min': 'jspdf/dist/jspdf.umd.min.js',
  'mammoth.browser.min': 'mammoth/mammoth.browser.min.js', 'leaflet.markercluster.js': 'leaflet.markercluster/dist/leaflet.markercluster.js',
  'leaflet@1.9.4/dist/leaflet.js': 'leaflet/dist/leaflet.js', 'turf.min': '@turf/turf/turf.min.js', 'jszip.min': 'jszip/dist/jszip.min.js', 'shp.js': 'shpjs/dist/shp.js' }

// Atraso nas consultas: embrulha o cliente do banco falso e registra início e fim de cada uma.
// "fundo" = consulta que não segura a tela: o sino (começa 500 ms depois, de propósito) e o que a página
// manda fazer em segundo plano. Reconhecida pela pilha de chamadas no momento da consulta.
const ATRASO = `(() => {
  const LAT = ${LAT}; window.__T = [];
  const FUNDO = ${process.env.FUNDO ? "/" + process.env.FUNDO + "/" : "/carregarNotificacoes|iniciarSino|buscarCotacaoHoje|verificarAutoTransicao/"};
  const fundo = () => FUNDO.test(new Error().stack || '');
  const marca = (nome, t0, f) => window.__T.push({ nome, t0, t1: performance.now(), fundo: f });
  const espera = () => new Promise(r => setTimeout(r, LAT));
  const cria = window.supabase.createClient;
  window.supabase.createClient = (...a) => {
    const c = cria(...a);
    const from = c.from, rpc = c.rpc;
    c.from = t => { const api = from(t); const th = api.then; const f = fundo();
      api.then = (res, rej) => { const t0 = performance.now(); return espera().then(() => { marca(t, t0, f); return th.call(api, res, rej) }) }; return api };
    c.rpc = (n, x) => { const f = fundo(); const t0 = performance.now(); return espera().then(() => { marca('rpc:' + n, t0, f); return rpc(n, x) }) };
    return c;
  };
})();`

// Dados mínimos para as cascatas aparecerem (atividades → contratos → produtos; pedido de encerramento; viagem atrasada)
const ontem = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
const ATV = [1, 2, 3].map(i => ({ id: 'atv-' + i, codigo: `1.${i}.1`, nome_pt: 'Atividade ' + i, fase: 'CONTRATADO', ativo: true, orcamento_usd: 100000, resultado_id: 'res-1' }))
const FORN = [1, 2].map(i => ({ id: 'for-' + i, nome: 'Fornecedor ' + i, tipo: 'PJ', ativo: true }))
const CT = [1, 2, 3, 4].map(i => ({ id: 'ct-' + i, numero: '45000' + i, objeto_pt: 'Contrato ' + i, atividade_id: ATV[i % 3].id, fornecedor_id: FORN[i % 2].id,
  status: 'vigente', valor_total_brl: 100000, valor_utilizado_brl: 0, criado_em: '2026-01-0' + i, fornecedores: FORN[i % 2], atividades: ATV[i % 3] }))
const SEMENTE = {
  atividades: ATV, fornecedores: FORN, contratos: CT, resultados: [{ id: 'res-1', codigo: 'R1', nome_pt: 'Resultado 1' }],
  tdrs: [1, 2, 3].map(i => ({ id: 'tdr-' + i, numero: `1.${i}.1-001`, atividade_id: ATV[i - 1].id, status: 'contratado', tipo: 'PJ', valor_brl: 100000, valor_usd: 19000, atividades: ATV[i - 1] })),
  contratos_produtos: CT.flatMap(c => [1, 2].map(n => ({ id: `cp-${c.id}-${n}`, contrato_id: c.id, numero_produto: n, descricao: 'Produto ' + n, valor_brl: 10000,
    situacao: n === 1 ? 'em_analise' : 'pendente', contratos: c, contratos_produtos_entregas: [] }))),
  contrato_encerramento_pedidos: [{ id: 'encp-1', contrato_id: 'ct-1', status: 'aguardando', criado_em: '2026-11-01' }, { id: 'encp-2', contrato_id: 'ct-2', status: 'aguardando', criado_em: '2026-11-02' }],
  viagem_protocolos: [{ id: 'vg-1', numero: 'VGM-2026-001', situacao: 'aprovado', objetivo: 'Campo', destino_principal: 'Xapuri', dt_saida: ontem, dt_retorno: ontem,
    criado_em: '2026-11-01', viajantes: [], notif_log: [], devolucoes: [] }],
  cotacoes_usd: [{ id: 'c1', cotacao: 5.3, data_ref: '2026-12-01' }],
  __rpc: { get_minhas_atividades: ATV, fn_conf_resumo: { aprovadas: 1, aprovadas_completas: 0, minhas_partes: ['matriz'] }, fn_conf_fila: [],
    fn_encp_pode_decidir: true, fn_tdr_pode_editar: true },
}

function servidor() {
  return http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0])
    const f = path.join(RAIZ, u)
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' })
    fs.createReadStream(f).pipe(res)
  })
}

async function medir(nav, pagina, base, banco) {
  const ctx = await nav.newContext({ viewport: { width: 1366, height: 860 } })
  const pg = await ctx.newPage()
  const erros = []; let bytes = 0, scripts = 0
  pg.on('pageerror', e => erros.push(e.message.slice(0, 160)))
  pg.on('response', async r => {
    try { if (r.request().resourceType() === 'script') scripts++; const b = await r.body(); bytes += b.length } catch (e) {}
  })
  const corpoStub = stub(banco, SA) + '\n' + ATRASO
  await pg.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com/, r => {
    const u = r.request().url()
    const k = Object.keys(LIB_ARQ).find(n => u.includes(n))
    if (k && LIBS && fs.existsSync(path.join(LIBS, LIB_ARQ[k]))) return r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(path.join(LIBS, LIB_ARQ[k])) })
    return r.fulfill({ contentType: 'application/javascript', body: '' })
  })
  await pg.route(/\/functions\/v1\//, async r => { await new Promise(s => setTimeout(s, 300)); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"enviados":0}' }) })
  await pg.route(/economia\.awesomeapi\.com\.br/, async r => { await new Promise(s => setTimeout(s, 800)); r.fulfill({ contentType: 'application/json', body: '{"USDBRL":{"bid":"5.40"}}' }) })
  await pg.route(/fonts\.(googleapis|gstatic)\.com|arcgisonline|openstreetmap|google\.com|tile/, r => r.fulfill({ body: '' }))
  // a última rota registrada vale primeiro: o banco falso por cima do CDN
  await pg.route(/supabase-js@|supabase\.min\.js|\/js\/vendor\/supabase-js[^/]*\.js/, r => r.fulfill({ contentType: 'application/javascript', body: corpoStub }))
  await pg.addInitScript(() => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} })

  await pg.goto(`${base}/pages/${pagina}.html`, { waitUntil: 'load' })
  // espera o banco ficar quieto por 1,5 s (no máximo 20 s)
  let ult = -1, quieto = 0
  for (let i = 0; i < 200 && quieto < 15; i++) {
    await pg.waitForTimeout(100)
    const n = await pg.evaluate(() => (window.__T || []).length).catch(() => ult)
    if (n === ult) quieto++; else { quieto = 0; ult = n }
  }
  const T = await pg.evaluate(() => window.__T || []).catch(() => [])
  if (process.env.DET) T.forEach(t => console.log(`   ${String(Math.round(t.t0)).padStart(5)}→${String(Math.round(t.t1)).padStart(5)} ${t.nome}${t.fundo ? '  (2º plano)' : ''}`))
  await ctx.close()
  // caminho até a tela: sem o sino e sem o que roda em segundo plano
  const C = T.filter(t => !t.fundo)
  const ini = C.length ? Math.min(...C.map(t => t.t0)) : 0
  const fim = C.length ? Math.max(...C.map(t => t.t1)) : 0
  return { pagina, consultas: C.length, fundo: T.length - C.length, etapas: C.length ? Math.round((fim - ini) / LAT) : 0, pronto_ms: Math.round(fim),
    kb: Math.round(bytes / 1024), scripts, erros: erros.slice(0, 3), lista: T.map(t => t.nome) }
}

;(async () => {
  const srv = servidor(); await new Promise(r => srv.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${srv.address().port}`
  const nav = await chromium.launch()
  const banco = montar(SEMENTE)
  const out = []
  for (const p of PAGINAS) {
    const r = await medir(nav, p, base, banco)
    out.push(r)
    console.log(`${p.padEnd(15)} consultas ${String(r.consultas).padStart(3)} (+${r.fundo} em 2º plano)  etapas ${String(r.etapas).padStart(2)}  pronto ${String(r.pronto_ms).padStart(5)} ms  ` +
      `${String(r.kb).padStart(5)} KB  scripts ${String(r.scripts).padStart(2)}${r.erros.length ? '  ERROS: ' + r.erros.join(' | ') : ''}`)
  }
  await nav.close(); srv.close()
  const j = arg('--json'); if (j) fs.writeFileSync(j, JSON.stringify(out, null, 1))
})().catch(e => { console.error(e); process.exit(1) })
