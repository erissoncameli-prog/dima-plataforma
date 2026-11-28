// Conferência das etapas 1 a 6 do Mapa Interativo (ferramentas vindas do SIGUC) com banco falso.
// Nada toca o Supabase; mapas base e imagens são trocados por um quadrado vazio.
// Confere: página sem erro; medir (área) e o clique da medição não abrir janela de camada;
// minha localização; escala; legenda única; rótulo da imagem; janela configurada e cor por
// atributo da camada; "Ver dados pessoais" para quem pode; rios do IBGE e imagem da NASA
// (endereço com o nível da matriz); leitura de KML (tabela da descrição vira atributo).
// uso: node tests/mapa/conferir.js   (precisa do playwright; no Windows: NODE_PATH=<pasta>/node_modules)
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

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const C = [-67.81, -9.965]
const quad = (dx, dy, r) => [[[C[0] + dx - r, C[1] + dy - r], [C[0] + dx + r, C[1] + dy - r], [C[0] + dx + r, C[1] + dy + r], [C[0] + dx - r, C[1] + dy + r], [C[0] + dx - r, C[1] + dy - r]]]

const banco = montar({
  matriz_itens: [{ id: 'mi1', resultado: 1, produto_codigo: '1.1', produto_titulo: 'Sistemas agroflorestais', indicador: 'x', meta_numerica: 10, unidade: 'un', visivel_no_mapa: true, ods: [15], metas_km: [], cor: '#15803d', emoji: null, ativo: true }],
  produto_pontos_mapa: [
    { id: 'p1', nome_local: 'SAF do Sr. Teste', apa: 'Igarapé São Francisco', tipo_atividade: 'Sistemas agroflorestais', lat: -9.95, lng: -67.80, geometry_type: 'ponto', status: 'ativo', criado_em: '2026-11-01T10:00:00Z' },
  ],
  trilha_metadata: [], geometria_fotos: [], car_marcados: [],
  apa_demarcacoes: [{
    id: 'cam-1', nome: 'Lotes de teste', apa_key: 'isf', cor: '#7c3aed', visivel: true, created_at: '2026-11-01T10:00:00Z', feature_colors: {},
    style_config: { popup: { titulo: 'Lote', campos: [{ campo: 'Area_ha', rotulo: 'Área declarada', sufixo: ' ha', casas: 1 }, { campo: 'Uso', rotulo: 'Uso do solo' }] }, colorirPor: { campo: 'Uso', cores: {} } },
    geojson: { type: 'FeatureCollection', features: [
      { type: 'Feature', geometry: { type: 'Polygon', coordinates: quad(0, 0, 0.004) }, properties: { Lote: 'L-01', Area_ha: 12.345, Uso: 'Pasto', _dima_pid: 'a5a5a5a5-0000-0000-0000-000000000001' } },
      { type: 'Feature', geometry: { type: 'Polygon', coordinates: quad(0.012, 0, 0.004) }, properties: { Lote: 'L-02', Area_ha: 8, Uso: 'Floresta' } },
    ] },
  }],
  __rpc: { fn_car_dados_imovel: null },
})

// SICAR falso a partir do assentamento Vista Alegre (AC0012000): 4 imóveis no meio do polígono
// e 1 no canto do retângulo (fora do polígono: só entra com "Incluir o entorno").
const SICAR = (() => {
  const pa = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', 'assentamentos_acre.geojson'), 'utf8')).features.find(f => f.properties.cd_sipra === 'AC0012000')
  const anel = pa.geometry.type === 'Polygon' ? pa.geometry.coordinates[0] : pa.geometry.coordinates[0][0]
  const xs = anel.map(c => c[0]), ys = anel.map(c => c[1])
  const cx = xs.reduce((a, b) => a + b) / xs.length, cy = ys.reduce((a, b) => a + b) / ys.length
  const q = (x, y, r) => [[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]]]
  const im = (i, x, y, tipo) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: q(x, y, 0.0015) },
    properties: { cod_imovel: `AC-1200401-${String(i).padStart(32, 'A')}`, status_imovel: 'AT', condicao: 'Aguardando análise', area: 7.5 + i, municipio: 'Rio Branco', cod_municipio_ibge: 1200401, m_fiscal: 0.1, tipo_imovel: tipo, dat_criacao: '2015-08-06T06:46:44Z', data_atualizacao: '2025-02-17T15:42:11Z' } })
  return [im(1, cx, cy, 'AST'), im(2, cx + 0.004, cy, 'IRU'), im(3, cx - 0.004, cy, 'IRU'), im(4, cx, cy + 0.004, 'IRU'), im(5, Math.min(...xs) + 0.0016, Math.min(...ys) + 0.0016, 'IRU')]
})()

// SIGUC falso para a etapa 5 (monitoramento, linha do tempo e Código Florestal do relatório)
const HOJE = new Date()
const diasAtras = n => new Date(HOJE.getTime() - n * 86400000)
const isoDia = d => d.toLocaleDateString('sv-SE', { timeZone: 'America/Rio_Branco' })
const sq = (x, y, r) => ({ type: 'Polygon', coordinates: [[[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r], [x - r, y - r]]] })
const SIGUC_FALSO = (rota, q, corpo) => {
  if (rota === '/v1/alertas') return [
    { id: 'a1', tipo: 'desmatamento', severidade: 'critica', fonte: 'DETER', uc_nome: 'APA Igarapé São Francisco', municipio: 'Rio Branco', area_ha: 12.5, data_referencia: isoDia(diasAtras(2)), data_deteccao: diasAtras(1).toISOString(), lat: -9.955, lng: -67.81, poligono: sq(-67.81, -9.955, 0.004) },
    { id: 'a2', tipo: 'degradacao', severidade: 'alta', fonte: 'DETER', uc_nome: 'APA Igarapé São Francisco', municipio: 'Rio Branco', area_ha: 4, data_referencia: isoDia(diasAtras(3)), data_deteccao: diasAtras(2).toISOString(), lat: -9.97, lng: -67.83, poligono: null },
    { id: 'a3', tipo: 'desmatamento', severidade: 'media', fonte: 'DETER', uc_nome: null, municipio: 'Bujari', area_ha: 30, data_referencia: isoDia(diasAtras(4)), data_deteccao: diasAtras(3).toISOString(), lat: -9.80, lng: -67.95, poligono: sq(-67.95, -9.80, 0.006) },
  ]
  if (rota === '/v1/focos') return [
    { id: 1, lat: -9.956, lon: -67.811, data_hora: diasAtras(0.5).toISOString(), satelite: 'N', fonte: 'FIRMS', frp: 12.3, confianca: 'n', municipio: 'Rio Branco', uc_nome: 'APA Igarapé São Francisco' },
    { id: 2, lat: -9.90, lon: -67.70, data_hora: diasAtras(0.6).toISOString(), satelite: 'AQUA_M-T', fonte: 'BDQUEIMADAS', frp: 40, confianca: null, municipio: 'Rio Branco', uc_nome: null },
    { id: 3, lat: -9.85, lon: -67.60, data_hora: diasAtras(1.2).toISOString(), satelite: 'N', fonte: 'FIRMS', frp: 5, confianca: 'l', municipio: 'Senador Guiomard', uc_nome: null },
    { id: 4, lat: -9.99, lon: -67.84, data_hora: diasAtras(1.5).toISOString(), satelite: 'NPP-375', fonte: 'BDQUEIMADAS', frp: 8, confianca: null, municipio: 'Rio Branco', uc_nome: 'APA Lago do Amapá' },
  ]
  if (rota === '/v1/coletas') return { alertas: { DETER: diasAtras(40).toISOString() }, focos: { FIRMS: diasAtras(0.4).toISOString(), BDQUEIMADAS: diasAtras(0.3).toISOString() }, embargos: {}, agora: HOJE.toISOString() }
  if (rota === '/v1/resumo-anual') return {
    focos: [{ ano: 2024, focos: 47805, origem: 'serie_historica', periodo_ini: '2024-07-01', periodo_fim: '2024-11-04' }, { ano: HOJE.getFullYear(), focos: 1200, origem: 'firms_diario', periodo_ini: `${HOJE.getFullYear()}-07-01`, periodo_fim: `${HOJE.getFullYear()}-11-04` }],
    prodes: [{ ano: 2024, poligonos: 1234, area_ha: 31000.4 }], prodes_taxa: [],
  }
  if (rota === '/v1/focos-ano') return Array.from({ length: 12 }, (_, i) => ({ lat: -9.9 - i * 0.01, lon: -67.8 + i * 0.01, source: i % 2 ? 'VIIRS_SNPP' : 'MODIS', frp: 10, data: `${q.get('ano')}-08-1${i % 9}` }))
  if (rota === '/v1/focos-poligono') return [{ ano: 2019, focos: 2 }, { ano: 2021, focos: 3 }]
  if (rota === '/v1/asv') return SICAR.slice(1, 2).map(f => ({ id: 9, numero: 'ASV-TESTE-01', cod_imovel: f.properties.cod_imovel, municipio: 'Rio Branco', area_ha: 1.5, data_emissao: '2021-03-01', data_validade: '2023-03-01', situacao: 'Emitida', lat: null, lon: null }))
  if (rota === '/v1/embargos') return SICAR.slice(0, 1).map(f => ({ id: 7, fonte: 'ibama', num_termo: 'TE-123', num_auto: 'AI-456', data_embargo: '2022-05-10', situacao: 'vigente', area_ha: 3, municipio: 'Rio Branco', cod_car: null, geojson: f.geometry }))
  return null
}

const KML = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Lotes KML</name>
<Folder><name>Setor A</name><Placemark><name>Lote 9</name><description><![CDATA[<table><tr><td>CPF</td><td>123.456.789-09</td></tr><tr><td>Uso</td><td>Roça</td></tr></table><p>Visita em março</p>]]></description>
<Polygon><outerBoundaryIs><LinearRing><coordinates>-67.8,-9.9,0 -67.79,-9.9,0 -67.79,-9.91,0 -67.8,-9.9,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
<GroundOverlay><name>foto</name></GroundOverlay></Folder></Document></kml>`

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.geojson': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const problemas = [], ok = []
  const confere = (cond, msg) => (cond ? ok : problemas).push(msg)
  try {
    const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, geolocation: { latitude: -9.97, longitude: -67.81, accuracy: 25 }, permissions: ['geolocation'] })
    const pg = await ctx.newPage()
    const erros = [], tiles = []
    pg.on('pageerror', e => erros.push(e.message))
    await ctx.route(/cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
    await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/, r => r.fulfill({ body: '' }))
    await ctx.route(/google\.com\/vt|arcgisonline|openstreetmap|gibs\.earthdata|geoservicos\.ibge|terrabrasilis|servicodados\.ibge|earthengine\.googleapis|wayback\.maptiles\.arcgis\.com\/arcgis\/rest\/services\/World_Imagery\/WMTS/, r => { tiles.push(r.request().url()); r.fulfill({ contentType: 'image/png', body: PNG }) })
    // Servidores da Vercel (não existem no servidor de teste): como em produção sem as credenciais
    await ctx.route(/\/api\/sentinel/, r => { tiles.push(r.request().url()); r.request().url().includes('bbox=')
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ disponivel: false, motivo: 'sem-credenciais', datas: [] }) })
      : r.fulfill({ contentType: 'image/png', body: PNG }) })
    await ctx.route(/\/api\/planet/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ disponivel: false, motivo: 'conta-sem-mosaicos', mosaicos: [] }) }))
    // SIGUC falso (Edge Function siguc-dados do DIMA) e PRODES falso (prodes-proxy): nada sai para a produção
    await ctx.route(/\/functions\/v1\/siguc-dados\//, r => {
      const u = new URL(r.request().url()), rota = u.pathname.replace(/^.*\/siguc-dados/, '')
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ dados: SIGUC_FALSO(rota, u.searchParams, r.request().postData()) }) })
    })
    await ctx.route(/\/functions\/v1\/prodes-proxy/, r => {
      const b = JSON.parse(r.request().postData() || '{}').bbox || [-67.82, -9.97, -67.80, -9.95]
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, w = (b[2] - b[0]) / 6
      const q = (x, y, ano) => ({ type: 'Feature', properties: { year: ano }, geometry: { type: 'Polygon', coordinates: [[[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w], [x - w, y - w]]] } })
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ anual: { type: 'FeatureCollection', features: [q(cx, cy, 2021)] }, historico: { type: 'FeatureCollection', features: [q(cx + w * 2.2, cy, 2005)] } }) })
    })
    // SICAR falso: imóveis inventados dentro e fora do assentamento de teste (o WFS de verdade recusa navegador de teste)
    await ctx.route(/geoserver\.car\.gov\.br/, r => {
      const u = new URL(r.request().url()), cql = u.searchParams.get('CQL_FILTER') || ''
      let lista = SICAR
      if (/cod_imovel IN/.test(cql)) lista = SICAR.filter(f => cql.includes(f.properties.cod_imovel))
      else if (!cql && u.searchParams.get('BBOX')) { const [a, b, c, d] = u.searchParams.get('BBOX').split(',').map(Number); lista = SICAR.filter(f => { const [x, y] = f.geometry.coordinates[0][0]; return x >= a && x <= c && y >= b && y <= d }) }
      const ini = Number(u.searchParams.get('startIndex') || 0), qtd = Number(u.searchParams.get('count') || 1000)
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', numberMatched: lista.length, features: lista.slice(ini, ini + qtd) }) })
    })
    // A API do MapBiomas e a lista do Wayback são de verdade (rede): confere a integração real
    await pg.addInitScript(() => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}'); localStorage.removeItem('dima_camadas_vis') } catch (e) {} })
    await pg.goto(`${BASE}/pages/mapa.html`)
    await pg.waitForSelector('.med-ctrl', { timeout: 20000 })
    await pg.waitForTimeout(1200)

    confere(await pg.$('.leaflet-control-scale'), 'escala métrica no mapa')
    confere(await pg.$('.gps-ctrl .gps-btn'), 'botão Minha localização')
    const leg = await pg.evaluate(() => { const d = document.getElementById('cart-legenda-ctrl'); return d && !d.hidden ? d.textContent : '' })
    confere(/Sistemas agroflorestais/.test(leg), 'legenda traz o tipo de entrega visível')
    confere(/Lotes de teste — Pasto/.test(leg) && /Floresta/.test(leg), 'legenda traz as classes da cor por atributo (' + leg.slice(0, 120) + ')')
    const img = await pg.evaluate(() => document.getElementById('cart-img-ctrl')?.textContent || '')
    confere(/Google/.test(img), 'rótulo da imagem do satélite Google (' + img + ')')

    // ponto (em pixels da página) de uma coordenada
    const px = (lat, lng) => pg.evaluate(([a, b]) => { const p = mapaL.latLngToContainerPoint([a, b]); const r = mapaL.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y } }, [lat, lng])
    await pg.evaluate(c => mapaL.setView([c[1], c[0]], 15, { animate: false }), C)
    await pg.waitForTimeout(300)

    // Medir área: 3 cliques + Enter; o clique não abre a janela da camada
    await pg.click('.med-btn[data-med="area"]')
    for (const [dy, dx] of [[0.002, -0.003], [0.002, 0.003], [-0.003, 0]]) { const p = await px(C[1] + dy, C[0] + dx); await pg.mouse.click(p.x, p.y); await pg.waitForTimeout(120) }
    await pg.keyboard.press('Enter'); await pg.waitForTimeout(200)
    const painel = await pg.evaluate(() => document.querySelector('.med-painel')?.textContent || '')
    confere(/Área medida/.test(painel) && /ha|m²/.test(painel), 'medir área mostra o resultado (' + painel.replace(/\s+/g, ' ').slice(0, 90) + ')')
    confere(!(await pg.$('.leaflet-popup .camada-popup')), 'clique da medição não abre janela de camada')
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)
    await pg.screenshot({ path: path.join(SAIDA, 'medicao.png') })

    // Janela configurada da camada (fora da medição)
    const pc = await px(C[1], C[0]); await pg.mouse.click(pc.x, pc.y); await pg.waitForTimeout(400)
    const pop = await pg.evaluate(() => document.querySelector('.leaflet-popup .camada-popup')?.textContent || '')
    confere(/Área declarada:\s*12,3 ha/.test(pop) && /Uso do solo/.test(pop) && /L-01/.test(pop), 'janela usa título, rótulo, sufixo e casas configurados (' + pop.replace(/\s+/g, ' ').slice(0, 120) + ')')
    confere(/Ver dados pessoais/.test(pop), 'super_admin vê o botão "Ver dados pessoais"')
    confere(/não são registrais/.test(pop), 'medida calculada marcada como não registral')
    await pg.screenshot({ path: path.join(SAIDA, 'janela-camada.png') })
    await pg.evaluate(() => mapaL.closePopup())

    // Minha localização (posição simulada pelo navegador)
    await pg.click('.gps-btn'); await pg.waitForTimeout(800)
    const gps = await pg.evaluate(() => document.querySelector('.gps-painel')?.textContent || '')
    confere(/UTM/.test(gps) && /Precisão/.test(gps), 'Minha localização mostra coordenada UTM e precisão (' + gps.replace(/\s+/g, ' ').slice(0, 90) + ')')
    await pg.click('.gps-btn')

    // Rios do IBGE e imagem da NASA
    await pg.click('#mlb-btn-veg'); await pg.waitForTimeout(150)
    await pg.check('#veg-hidro_ibge-toggle'); await pg.check('#veg-gibs-toggle'); await pg.waitForTimeout(800)
    const leg2 = await pg.evaluate(() => document.getElementById('cart-legenda-ctrl')?.textContent || '')
    confere(/IBGE/.test(leg2), 'legenda traz os rios do IBGE')
    const img2 = await pg.evaluate(() => document.getElementById('cart-img-ctrl')?.textContent || '')
    confere(/NASA/.test(img2), 'rótulo mostra a imagem da NASA e a data (' + img2 + ')')
    confere(tiles.some(u => /gibs\.earthdata.*GoogleMapsCompatible_Level9\//.test(u)), 'NASA pedida com o nível da matriz (GoogleMapsCompatible_Level9)')
    confere(tiles.some(u => /geoservicos\.ibge.*BC100_AC_2023/.test(u)), 'IBGE pedido com a base BC100 do Acre')
    await pg.screenshot({ path: path.join(SAIDA, 'camadas-imagem.png') })

    // ── Etapa 2: MapBiomas por ano (API da plataforma), Sentinel-2/Planet sem credencial, comparação
    await pg.uncheck('#veg-hidro_ibge-toggle'); await pg.uncheck('#veg-gibs-toggle')
    await pg.waitForFunction(() => document.querySelectorAll('#mb-ano option').length > 20, null, { timeout: 40000 }).catch(() => {})
    const anos = await pg.evaluate(() => [...document.querySelectorAll('#mb-ano option')].map(o => o.value))
    confere(anos.length > 30 && Number(anos[0]) >= 2024 && anos.includes('1985'), `MapBiomas: anos da API (${anos.length}: ${anos[0]}…${anos[anos.length - 1]})`)
    await pg.selectOption('#mb-ano', '2000'); await pg.check('#veg-mapbiomas-toggle')
    await pg.waitForFunction(() => VEG_LAYERS.mapbiomas.layer && VEG_LAYERS.mapbiomas.layer.mbEstado !== 'carregando', null, { timeout: 40000 }).catch(() => {})
    await pg.waitForTimeout(800)
    const mbEst = await pg.evaluate(() => VEG_LAYERS.mapbiomas.layer && VEG_LAYERS.mapbiomas.layer.mbEstado)
    confere(mbEst === 'ok' && tiles.some(u => /earthengine\.googleapis\.com\/v1\/projects\/mapbiomas\/maps\/.+\/tiles\//.test(u)), 'MapBiomas 2000: endereço do Earth Engine pedido (' + mbEst + ')')
    const leg3 = await pg.evaluate(() => document.getElementById('cart-legenda-ctrl')?.textContent || '')
    confere(/MapBiomas 2000 — Floresta/.test(leg3), 'legenda traz os grupos do MapBiomas do ano')
    const s2 = await pg.evaluate(() => document.getElementById('s2-status')?.textContent || '')
    confere(/credencial do Copernicus/.test(s2), 'Sentinel-2 sem credencial avisa a causa (' + s2.slice(0, 70) + ')')
    const pl = await pg.evaluate(() => ({ t: document.getElementById('planet-status')?.textContent || '', d: document.getElementById('veg-planet-toggle')?.disabled }))
    confere(pl.d && /NICFI/.test(pl.t), 'Planet desligado com o motivo (NICFI encerrado)')
    await pg.uncheck('#veg-mapbiomas-toggle')
    await pg.click('#mlb-btn-veg')

    await pg.click('.cmp-abrir')
    await pg.waitForSelector('.cmp-painel', { timeout: 40000 })
    await pg.waitForTimeout(1500)
    const tags = await pg.evaluate(() => [...document.querySelectorAll('.cmp-tag')].map(t => t.textContent))
    confere(tags.length === 2 && tags.every(t => /MapBiomas · \d{4}/.test(t)) && tags[0] !== tags[1], 'comparação abre com MapBiomas no maior intervalo (' + tags.join(' × ') + ')')
    const avisos = await pg.evaluate(() => document.querySelector('.cmp-avisos')?.textContent || '')
    await pg.selectOption('[data-cmp-fonte="dir"]', 'wayback'); await pg.waitForTimeout(2500)
    const wbOps = await pg.evaluate(() => document.querySelectorAll('[data-cmp-valor="dir"] option').length)
    confere(wbOps > 50, `Wayback: versões publicadas na lista (${wbOps})`)
    const pos0 = await pg.evaluate(() => document.querySelector('.cmp-divisor')?.getAttribute('aria-valuenow'))
    await pg.focus('.cmp-divisor'); await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft')
    const pos1 = await pg.evaluate(() => document.querySelector('.cmp-divisor')?.getAttribute('aria-valuenow'))
    confere(Number(pos1) < Number(pos0), `divisor anda pelo teclado (${pos0}% → ${pos1}%)`)
    await pg.screenshot({ path: path.join(SAIDA, 'comparar.png') })
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200)
    confere(!(await pg.$('.cmp-painel')), 'Esc sai da comparação' + (avisos ? '' : ''))

    // ── Etapa 3: áreas territoriais
    await pg.evaluate(() => mapaL.setView([-9.6, -68.5], 8, { animate: false }))
    confere(await pg.evaluate(() => !!(typeof _acreLayer !== 'undefined' && _acreLayer)) && !tiles.some(u => /servicodados\.ibge/.test(u)), 'limite do Acre lido do arquivo do site (sem chamar o IBGE)')
    await pg.click('#mlb-btn-pa'); await pg.check('#pa-toggle')
    await pg.waitForFunction(() => document.getElementById('pa-count-badge')?.textContent === '110', null, { timeout: 20000 }).catch(() => {})
    const pa = await pg.evaluate(() => ({ n: document.getElementById('pa-count-badge')?.textContent, res: document.getElementById('pa-resumo')?.textContent.replace(/\s+/g, ' '),
      pop: (() => { let h = ''; _paLayer.eachLayer(l => { if (!h) h = paPopupHTML(l.feature.properties) }); return h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') })() }))
    confere(pa.n === '110' && /Famílias/.test(pa.res), `assentamentos: 110 polígonos e resumo (${(pa.res || '').trim().slice(0, 80)})`)
    confere(/Área no ato/.test(pa.pop) && /Área do desenho/.test(pa.pop) && /Ver CARs/.test(pa.pop), 'janela do assentamento mostra as duas áreas e o botão Ver CARs deste assentamento')
    await pg.click('#mlb-btn-uc'); await pg.check('#uc-toggle')
    await pg.waitForFunction(() => typeof _ucLayer !== 'undefined' && _ucLayer && _ucDetalhes, null, { timeout: 20000 }).catch(() => {})
    const ucPop = await pg.evaluate(() => { let h = ''; _ucLayer.eachLayer(l => { if (l.feature.properties.nome === 'Igarapé São Francisco') h = l.getPopup().getContent() }); return h })
    confere(/Plano de manejo/.test(ucPop) && /Ver zonas de manejo/.test(ucPop) && !/gmail|telefone/i.test(ucPop), 'janela da UC traz gestão e plano de manejo, sem contato pessoal (mesmo depois de Minha localização ter lido as UCs)')
    await pg.check('#zonas-toggle'); await pg.waitForTimeout(1500)
    const zon = await pg.evaluate(() => ({ st: document.getElementById('zonas-stat')?.textContent, leg: zonasItensLegenda().length }))
    confere(/90 zonas/.test(zon.st || '') && zon.leg >= 5, `zonas de manejo: ${zon.st} · ${zon.leg} tipos na legenda`)
    await pg.uncheck('#zonas-toggle'); await pg.uncheck('#uc-toggle')
    await pg.click('#mlb-btn-ti'); await pg.check('#ti-toggle')
    await pg.waitForFunction(() => /% do Acre/.test(document.getElementById('ti-stat')?.textContent || ''), null, { timeout: 20000 }).catch(() => {})
    confere(/% do Acre/.test(await pg.evaluate(() => document.getElementById('ti-stat')?.textContent || '')), 'Terras Indígenas: resumo com hectares e % do Acre')
    await pg.uncheck('#ti-toggle')
    await pg.click('#mlb-btn-mf'); await pg.waitForSelector('[data-mf-tema="pedologia"]')
    await pg.check('[data-mf-tema="pedologia"] [data-mf-acao="ligar"]')
    await pg.waitForFunction(() => mfAtivos().includes('pedologia'), null, { timeout: 40000 }).catch(() => {})
    await pg.waitForTimeout(800)
    const mf = await pg.evaluate(() => ({ at: mfAtivos(), badge: document.getElementById('mf-count-badge')?.textContent, leg: document.getElementById('cart-legenda-ctrl')?.textContent || '' }))
    confere(mf.at.includes('pedologia') && mf.badge === '1' && mf.leg.length > 40, `meio físico: solos ligados (selo ${mf.badge})`)
    await pg.uncheck('[data-mf-tema="pedologia"] [data-mf-acao="ligar"]'); await pg.waitForTimeout(300)
    await pg.click('#mlb-btn-zee'); await pg.waitForSelector('#zee-corpo [data-zee-camada]', { timeout: 20000 })
    await pg.waitForFunction(() => document.querySelectorAll('#zee-corpo .zee-doc').length > 0, null, { timeout: 20000 }).catch(() => {})
    const docs = await pg.evaluate(() => document.querySelectorAll('#zee-corpo .zee-doc').length)
    await pg.check('#zee-corpo [data-zee-camada="fase2_gestao"] [data-zee-acao="ligar"]')
    await pg.waitForFunction(() => zeeAtiva() === 'fase2_gestao', null, { timeout: 40000 }).catch(() => {})
    await pg.waitForTimeout(800)
    const zee = await pg.evaluate(() => ({ at: zeeAtiva(), leg: zeeItensLegenda().length, badge: document.getElementById('zee-count-badge')?.textContent }))
    confere(zee.at === 'fase2_gestao' && zee.leg >= 3 && docs > 10, `ZEE: Fase II ligada (${zee.leg} itens na legenda, ${docs} documentos)`)
    await pg.screenshot({ path: path.join(SAIDA, 'territorial.png') })
    await pg.uncheck('#zee-corpo [data-zee-camada="fase2_gestao"] [data-zee-acao="ligar"]')
    await pg.click('#mlb-btn-pa'); await pg.uncheck('#pa-toggle')


    // ── Etapa 5: monitoramento e linha do tempo (SIGUC falso)
    await pg.click('#mlb-btn-mon'); await pg.waitForSelector('#mon-al')
    await pg.check('#mon-al'); await pg.check('#mon-fo')
    await pg.waitForFunction(() => _mon.layerAl && _mon.layerFo && !_mon.carregando, null, { timeout: 20000 }).catch(() => {})
    const mon = await pg.evaluate(() => ({ al: _monAlertasVisiveis().length, fo: _monFocosVisiveis().length, badge: document.getElementById('mon-count-badge').textContent,
      res: document.getElementById('mon-resumo').textContent.replace(/\s+/g, ' '), st: document.getElementById('mon-status').textContent, col: document.getElementById('mon-coletas').textContent,
      leg: document.getElementById('cart-legenda-ctrl')?.textContent || '' }))
    confere(mon.al === 3 && mon.fo === 4 && mon.badge === '7', `monitoramento: 3 alertas e 4 focos no mapa (selo ${mon.badge})`)
    confere(/dentro de UC/.test(mon.res) && /APA Igarapé São Francisco/.test(mon.res) && /46,5 ha/.test(mon.res), 'monitoramento: resumo com área, dentro × fora de UC e UCs mais atingidas')
    confere(/Atualizado agora/.test(mon.st) && /atualiza sozinho a cada 5 min/.test(mon.st), 'monitoramento: "atualizado agora" e atualização automática')
    confere(/Nenhum alerta DETER novo desde/.test(mon.col) && /há 40 dias/.test(mon.col), 'monitoramento: avisa que o DETER está sem coleta nova há 40 dias')
    confere(/Alerta DETER/.test(mon.leg) && /Foco de calor/.test(mon.leg), 'monitoramento: alertas e focos entram na legenda única')
    await pg.check('input[name="mon-loc"][value="dentro"]')
    const dentro = await pg.evaluate(() => ({ al: _monAlertasVisiveis().length, fo: _monFocosVisiveis().length }))
    confere(dentro.al === 2 && dentro.fo === 2, `filtro "só dentro de UC" vale para alertas e focos (${dentro.al} + ${dentro.fo})`)
    await pg.check('input[name="mon-loc"][value="todos"]')
    await pg.uncheck('[data-mon-sev="critica"]')
    confere(await pg.evaluate(() => _monAlertasVisiveis().length) === 2, 'filtro de severidade tira o alerta crítico do mapa')
    await pg.check('[data-mon-sev="critica"]')
    // análise do alerta
    await pg.evaluate(() => monAnalisar('a1'))
    await pg.waitForFunction(() => /ha desmatados|não registra/.test(document.getElementById('mon-an-corpo')?.textContent || ''), null, { timeout: 30000 }).catch(() => {})
    const an1 = await pg.evaluate(() => document.getElementById('mon-an-corpo').textContent)
    await pg.click('[data-mon-aba="focos"]'); const an2 = await pg.evaluate(() => document.getElementById('mon-an-corpo').textContent)
    await pg.click('[data-mon-aba="legal"]'); const an3 = await pg.evaluate(() => document.getElementById('mon-an-corpo').textContent)
    confere(/ha desmatados/.test(an1) && /2021/.test(an1), 'análise do alerta: PRODES no entorno com a série por ano')
    confere(/foco\(s\) de calor/.test(an2) && /2019/.test(an2), 'análise do alerta: focos recentes e focos por ano na área')
    confere(/Lei 9\.985\/2000, art\. 28/.test(an3) && /orientativa/.test(an3), 'análise do alerta: enquadramento (dentro de UC) com o aviso de que é orientativo')
    await pg.screenshot({ path: path.join(SAIDA, 'monitoramento.png') })
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200)
    await pg.evaluate(() => document.getElementById('mon-analise')?.remove())
    // linha do tempo
    await pg.evaluate(() => tlAbrir())
    await pg.waitForFunction(() => /parciais|Focos de/.test(document.getElementById('tl-stat')?.textContent || ''), null, { timeout: 20000 }).catch(() => {})
    const tl1 = await pg.evaluate(() => ({ val: document.getElementById('tl-val').textContent, focos: document.getElementById('tl-n-focos').textContent, st: document.getElementById('tl-stat').textContent,
      noMapa: !!_tl.lFocos && !_mon.layerAl, img: document.querySelector('.cart-img-data, #cart-img-data')?.textContent || '' }))
    confere(tl1.val === String(new Date().getFullYear()) && tl1.focos === '1.200' && /parciais/.test(tl1.st) && tl1.noMapa, `linha do tempo: abre no ano corrente com totais do SIGUC e esconde os alertas ao vivo (${tl1.st.slice(0, 60)})`)
    await pg.evaluate(() => { const s = document.getElementById('tl-slider'); s.value = 2024 - TL_ANO_MIN; tlSlide() })
    await pg.waitForFunction(() => document.getElementById('tl-n-desmat').textContent === '1.234', null, { timeout: 10000 }).catch(() => {})
    const tl2 = await pg.evaluate(() => ({ f: document.getElementById('tl-n-focos').textContent, d: document.getElementById('tl-n-desmat').textContent, a: document.getElementById('tl-n-area').textContent, prodes: !!_tl.lProdes }))
    confere(tl2.f === '47.805' && tl2.d === '1.234' && tl2.a === '31.000' && tl2.prodes, `linha do tempo 2024: focos, PRODES e área (${tl2.f} · ${tl2.d} · ${tl2.a} ha)`)
    await pg.click('[data-tl-modo="dias"]')
    await pg.waitForFunction(() => /foco\(s\) e/.test(document.getElementById('tl-stat')?.textContent || ''), null, { timeout: 10000 }).catch(() => {})
    confere(/imagem NASA do dia/.test(await pg.evaluate(() => document.getElementById('tl-stat').textContent)), 'linha do tempo: modo por dias com a imagem NASA do dia')
    await pg.screenshot({ path: path.join(SAIDA, 'linha-tempo.png') })
    await pg.evaluate(() => tlFechar())
    confere(await pg.evaluate(() => !document.getElementById('tl-barra') && !!_mon.layerAl), 'fechar a linha do tempo devolve os alertas ao vivo')
    await pg.evaluate(async () => { document.getElementById('mon-al').checked = false; document.getElementById('mon-fo').checked = false; await monLigar('al', false); await monLigar('fo', false); fecharLayerBar('mon') })


    // ── Etapa 6: barra numa faixa, preferências na conta e tela cheia imersiva
    const barra = await pg.evaluate(() => {
      const tabs = [...document.querySelectorAll('.mlb-tabs .mlb-tab')]
      return { abas: tabs.length, linhas: new Set(tabs.map(t => t.offsetTop)).size, pagina: document.scrollingElement.scrollWidth - innerWidth }
    })
    confere(barra.abas >= 9 && barra.linhas === 1 && barra.pagina <= 1, `barra de camadas numa linha só (${barra.abas} abas, ${barra.linhas} linha) e a página não rola de lado`)
    await pg.setViewportSize({ width: 1000, height: 800 }); await pg.waitForTimeout(400)
    await pg.evaluate(() => { document.querySelector('.mlb-tabs').scrollLeft = 0 }); await pg.waitForTimeout(200)
    const set1 = await pg.evaluate(() => ({ dir: !document.querySelector('.mlb-seta-dir').hidden, esq: !document.querySelector('.mlb-seta-esq').hidden, pagina: document.querySelector('.mlb-faixa').getBoundingClientRect().right - document.querySelector('.page-body').getBoundingClientRect().right }))
    await pg.click('.mlb-seta-dir'); await pg.waitForTimeout(700)
    const set2 = await pg.evaluate(() => ({ rolou: document.querySelector('.mlb-tabs').scrollLeft > 0, esq: !document.querySelector('.mlb-seta-esq').hidden }))
    confere(set1.dir && !set1.esq && set2.rolou && set2.esq && set1.pagina <= 1, 'tela estreita: seta › aparece, rola as abas e a seta ‹ aparece')
    await pg.evaluate(() => toggleLayerBar('zee')); await pg.waitForTimeout(700)
    const pz = await pg.evaluate(() => { const b = document.getElementById('mapa-layerbar').getBoundingClientRect(), p = document.getElementById('mlb-panel-zee').getBoundingClientRect(), t = document.getElementById('mlb-btn-zee').getBoundingClientRect(), tabs = document.querySelector('.mlb-tabs').getBoundingClientRect()
      return { dentro: p.left >= b.left - 1 && p.right <= b.right + 1, abaVisivel: t.left >= tabs.left - 1 && t.right <= tabs.right + 1 } })
    confere(pz.dentro && pz.abaVisivel, 'aba aberta rola até aparecer e o painel dela fica dentro da largura da barra')
    await pg.evaluate(() => fecharLayerBar('zee'))
    await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(300)
    // preferências na conta (tabela trocada por memória na página; o banco falso não devolve a linha gravada)
    const pref = await pg.evaluate(async () => {
      const mem = {}, orig = db.from.bind(db)
      db.from = t => t !== 'mapa_preferencias' ? orig(t) : {
        select() { return this }, eq() { return this },
        maybeSingle: async () => ({ data: mem.linha || null, error: null }),
        upsert(l) { mem.linha = { dados: l.dados, atualizado_em: new Date(Date.now() + 1000).toISOString() }; return { select: () => ({ single: async () => ({ data: { atualizado_em: mem.linha.atualizado_em }, error: null }) }) } },
      }
      _aplicarModoMapa('hibrido')
      await mapaPrefCarregar()
      await mapaPrefSalvar()
      const gravou = mem.linha && mem.linha.dados.dima_mapa_base === 'hibrido'
      // "outro aparelho": nada no aparelho, conta com uma versão mais nova
      localStorage.removeItem('dima_mapa_pref_sinc'); localStorage.setItem('dima_mapa_base', 'ruas')
      mem.linha = { dados: { ...mem.linha.dados, dima_mapa_base: 'topo' }, atualizado_em: new Date(Date.now() + 5000).toISOString() }
      const trouxe = await mapaPrefCarregar()
      return { gravou, trouxe, base: localStorage.getItem('dima_mapa_base') }
    })
    confere(pref.gravou && pref.trouxe && pref.base === 'topo', `preferências: grava o mapa de fundo na conta e outro aparelho recebe a versão da conta (${JSON.stringify(pref)})`)
    await pg.evaluate(() => _aplicarModoMapa('satelite'))
    // tela cheia imersiva: tecla F, gaveta, alfinete
    await pg.evaluate(() => document.activeElement && document.activeElement.blur())
    await pg.keyboard.press('f'); await pg.waitForTimeout(400)
    const im1 = await pg.evaluate(() => ({ cheio: document.body.classList.contains('mapa-cheio'), ctrl: getComputedStyle(document.getElementById('mp-gaveta-ctrl')).display !== 'none',
      fechada: getComputedStyle(document.querySelector('.mapa-painel-wrap')).visibility === 'hidden' }))
    await pg.click('#mp-gaveta-btn'); await pg.waitForTimeout(400)
    const im2 = await pg.evaluate(() => getComputedStyle(document.querySelector('.mapa-painel-wrap')).visibility === 'visible')
    await pg.click('#mapa', { position: { x: 200, y: 300 } }); await pg.waitForTimeout(400)
    const im3 = await pg.evaluate(() => getComputedStyle(document.querySelector('.mapa-painel-wrap')).visibility === 'hidden')
    await pg.click('#mp-gaveta-pino'); await pg.waitForTimeout(300)
    await pg.click('#mapa', { position: { x: 200, y: 300 } }); await pg.waitForTimeout(400)
    const im4 = await pg.evaluate(() => ({ aberta: getComputedStyle(document.querySelector('.mapa-painel-wrap')).visibility === 'visible', pino: localStorage.getItem('dima_mapa_pino') }))
    await pg.screenshot({ path: path.join(SAIDA, 'tela-cheia.png') })
    await pg.click('#mp-gaveta-pino')
    await pg.evaluate(() => document.activeElement && document.activeElement.blur())
    await pg.keyboard.press('f'); await pg.waitForTimeout(400)
    const im5 = await pg.evaluate(() => !document.body.classList.contains('mapa-cheio'))
    confere(im1.cheio && im1.ctrl && im1.fechada && im2 && im3, 'tela cheia pela tecla F: painel vira gaveta que abre no botão e fecha ao clicar no mapa')
    confere(im4.aberta && im4.pino === '1' && im5, 'alfinete deixa a gaveta aberta (fica guardado) e F sai da tela cheia')

    // ── Etapa 4: CAR por área (SICAR de verdade), análise em lote e relatório com mapa
    await pg.evaluate(async () => { const t = document.getElementById('pa-toggle'); t.checked = true; await togglePA(true) })
    await pg.evaluate(() => carAbrirAssentamento('AC0012000'))
    await pg.waitForFunction(() => !_carCarregando && _carFeatures.length > 0, null, { timeout: 90000 }).catch(() => {})
    const ca = await pg.evaluate(() => ({ n: _carFeatures.length, modo: _carModo, st: document.getElementById('car-status-txt')?.textContent || '', tipos: document.getElementById('car-tipos')?.textContent || '',
      todos: _carFeatures.every(f => turf.booleanIntersects(f, _carArea.feat)), sel: document.getElementById('car-sel-area')?.value }))
    confere(ca.n > 0 && ca.modo === 'pa' && ca.todos && ca.sel === 'AC0012000', `CAR por assentamento: ${ca.n} imóveis, todos tocando o polígono (${ca.st.trim()})`)
    confere(/IRU|AST/.test(ca.tipos), 'CAR por assentamento: contagem por tipo do cadastro (' + ca.tipos.trim().slice(0, 60) + ')')
    await pg.check('#car-entorno')
    await pg.waitForFunction(n => !_carCarregando && _carFeatures.length >= n && document.getElementById('car-status-txt').textContent.includes('entorno'), ca.n, { timeout: 90000 }).catch(() => {})
    const ent = await pg.evaluate(() => _carFeatures.length)
    confere(ent > ca.n, `incluir o entorno traz o retângulo inteiro (${ca.n} → ${ent})`)
    await pg.uncheck('#car-entorno'); await pg.waitForFunction(n => !_carCarregando && _carFeatures.length === n, ca.n, { timeout: 30000 }).catch(() => {})
    await pg.click('[data-car-modo="municipio"]'); await pg.waitForTimeout(400)
    const mun = await pg.evaluate(() => document.querySelectorAll('#car-sel-area option').length)
    confere(mun === 23, `seletor de municípios com os 22 do Acre (${mun - 1})`)
    await pg.click('[data-car-modo="pa"]'); await pg.waitForTimeout(300)
    // análise em lote de 3 imóveis (o PRODES cai no quadrado vazio do teste: o lote não pode parar por isso)
    await pg.evaluate(() => { _carVisiveis = _carVisiveis.slice(0, 3); carAtualizarBotaoAnalise() })
    const btn = await pg.evaluate(() => document.querySelector('#car-analisar-todos span').textContent)
    await pg.click('#car-analisar-todos')
    await pg.waitForFunction(() => !document.getElementById('car-prog') && _carMarcados.size >= 3, null, { timeout: 120000 }).catch(() => {})
    const marc = await pg.evaluate(() => ({ n: _carMarcados.size, diag: _carVisiveis.filter(f => _carDiagCache.has(f.properties.cod_imovel)).length }))
    confere(marc.n >= 3 && marc.diag === 3, `analisar e marcar: ${marc.n} marcados, ${marc.diag} com diagnóstico (${btn})`)
    // relatório dos marcados, detalhado, com satélite
    await pg.evaluate(() => carRelatorioAbrir('marcados'))
    await pg.check('input[name="cr-modo"][value="detalhado"]')
    // A janela nova (about:blank escrita por document.write) trava se houver interceptação ativa no Playwright:
    // desliga antes de gerar (o banco falso já está carregado; a imagem de satélite vem da Esri de verdade).
    await pg.evaluate(f => { monApi = async rota => f[rota] }, { '/v1/asv': SIGUC_FALSO('/v1/asv'), '/v1/embargos': SIGUC_FALSO('/v1/embargos'), '/v1/focos-poligono': SIGUC_FALSO('/v1/focos-poligono') })
    await ctx.unrouteAll({ behavior: 'ignoreErrors' })
    const [rel] = await Promise.all([ctx.waitForEvent('page', { timeout: 30000 }), pg.click('#cr-opcoes .btn-primary')])
    await rel.waitForFunction(() => document.querySelectorAll('.fa4-pag').length > 0 && document.querySelectorAll('.carta-svg').length > 0, null, { timeout: 40000 }).catch(() => {})
    await rel.waitForTimeout(800)
    const r = await rel.evaluate(() => ({ pags: document.querySelectorAll('.fa4-pag').length, mapas: document.querySelectorAll('.fa4-folhas .carta-svg').length,
      img: [...document.querySelectorAll('.fa4-folhas .carta-svg image')].filter(i => (i.getAttribute('href') || '').startsWith('data:image/jpeg')).length,
      txt: document.querySelector('.fa4-folhas').textContent, html: document.querySelector('.fa4-folhas').innerHTML, aviso: document.querySelector('.fa4-aviso').textContent,
      larg: Math.max(0, ...[...document.querySelectorAll('.fa4-pag')].map(p => p.scrollWidth - p.clientWidth)) }))
    confere(r.mapas === 3 && r.img === 3, `relatório: ${r.mapas} mapas desenhados com fundo de satélite (${r.pags} páginas)`)
    confere(r.txt.includes('Grade UTM SIRGAS 2000 / zona 19S') && r.html.includes('Escala aproximada 1:') && r.txt.includes('Zoneamento Ecológico-Econômico'), 'relatório: grade UTM, escala numérica e quadro do ZEE')
    confere(/Página 1 de/.test(r.txt) && r.larg <= 1 && !r.aviso, `relatório: páginas numeradas e nada passa da largura da folha (${r.larg} ${r.aviso})`)
    confere(!r.txt.includes('Titular'), 'relatório: sem o titular quando a opção não é marcada')
    confere(r.txt.includes('Código Florestal, autorizações e embargos') && r.txt.includes('TE-123') && r.txt.includes('ASV-TESTE-01') && /Recomendação:/.test(r.txt), 'relatório: Código Florestal com embargo vigente e ASV lidos do SIGUC')
    const pags = await rel.$$('.fa4-folhas .fa4-pag'); if (pags[0]) await pags[0].screenshot({ path: path.join(SAIDA, 'relatorio-car-1.png') }); if (pags[1]) await pags[1].screenshot({ path: path.join(SAIDA, 'relatorio-car-2.png') })
    await rel.close()

    // imprimir o mapa (F3): mesma folha A4, sem interceptação ativa (janela nova)
    await pg.evaluate(() => { mapaL.setView([-9.97, -67.82], 13, { animate: false }); mapaImprimirAbrir() })
    await pg.fill('#mi-titulo', 'Mapa de teste')
    const [imp] = await Promise.all([ctx.waitForEvent('page', { timeout: 30000 }), pg.click('#mi-opcoes .btn-primary')])
    await imp.waitForFunction(() => document.querySelectorAll('.fa4-folhas .carta-svg').length > 0, null, { timeout: 120000 }).catch(() => {})
    await imp.waitForTimeout(600)
    const mi = await imp.evaluate(() => ({ svg: document.querySelectorAll('.fa4-folhas .carta-svg').length, img: document.querySelectorAll('.fa4-folhas .carta-svg image').length,
      desenhos: document.querySelectorAll('.fa4-folhas .carta-svg path, .fa4-folhas .carta-svg circle').length, leg: document.querySelectorAll('.fa4-folhas .mi-leg-i').length,
      txt: document.querySelector('.fa4-folhas').textContent, aviso: document.querySelector('.fa4-aviso').textContent, pags: document.querySelectorAll('.fa4-pag').length,
      paisagem: !!document.querySelector('.fa4-folhas .doc-paisagem, .fa4-pag.doc-paisagem') }))
    confere(mi.svg === 1 && mi.img >= 1 && mi.desenhos > 20 && mi.leg >= 1, `imprimir o mapa: fundo, ${mi.desenhos} desenhos e ${mi.leg} itens de legenda`)
    confere(mi.txt.includes('Mapa de teste') && /Grade UTM SIRGAS 2000/.test(mi.txt) && !mi.aviso && mi.pags === 1, `imprimir o mapa: título, grade UTM, uma página e nada passa da folha (${mi.pags} pág. ${mi.aviso})`)
    const pagsMap = await imp.$$('.fa4-folhas .fa4-pag'); if (pagsMap[0]) await pagsMap[0].screenshot({ path: path.join(SAIDA, 'imprimir-mapa.png') })
    await imp.close()
    await pg.evaluate(() => { document.getElementById('pa-toggle').checked = false; togglePA(false) })
    // KML: tabela da descrição vira atributo; imagem sobreposta é contada
    const kml = await pg.evaluate(async t => { const r = await kmlLerArquivo(new File([t], 'lotes.kml')); return { n: r.geojson.features.length, p: r.geojson.features[0]?.properties, fora: kmlTextoIgnorados(r.ignorados), doc: r.nomeDocumento } }, KML)
    confere(kml.n === 1 && kml.p.CPF === '123.456.789-09' && kml.p.Uso === 'Roça' && kml.p.pasta === 'Setor A', 'KML: atributos da tabela da descrição e pasta (' + JSON.stringify(kml.p) + ')')
    confere(/imagem sobreposta/.test(kml.fora) && kml.doc === 'Lotes KML', 'KML: conta o que não entrou e lê o nome do documento')

    // Catálogo único de camadas (WebGIS, etapa A): lista, legenda, ligar/desligar, opacidade, enquadrar e feições
    const cat = await pg.evaluate(async () => {
      const ids = MapaCatalogo.lista().map(d => d.id)
      let eventos = 0; document.addEventListener('mapa:catalogo', () => eventos++)
      const espera = ms => new Promise(r => setTimeout(r, ms))
      const legTela = () => document.getElementById('cart-legenda-ctrl')?.textContent || ''
      const r = { ids, unicos: new Set(ids).size === ids.length }
      await MapaCatalogo.ligar('uc', true)
      for (let i = 0; i < 40 && !MapaCatalogo.ligada('uc'); i++) await espera(100)
      await espera(300)
      r.ucLigada = MapaCatalogo.ligada('uc'); r.ucCaixa = document.getElementById('uc-toggle').checked
      r.ucLegenda = MapaCatalogo.legenda().some(i => /RESEX|APA|Reserva|Parque|Floresta|Estação|Unidades de Conservação/.test(i.label))
      r.legIgual = MapaCatalogo.legenda().every(i => legTela().includes(i.label))
      MapaCatalogo.opacidade('uc', 0.6); r.ucOpac = [_ucOpacity, document.getElementById('uc-opacity').value]
      r.ucFeicoes = MapaCatalogo.feicoes('uc').length
      r.ucEnquadra = MapaCatalogo.enquadrar('uc')
      await MapaCatalogo.ligar('uc', false); await espera(200)
      r.ucDesligada = !MapaCatalogo.ligada('uc') && !document.getElementById('uc-toggle').checked
      document.getElementById('veg-prodes-hist-opacity').value = '40'
      await MapaCatalogo.ligar('veg:prodes_hist', true); await espera(200)
      r.histOpac = VEG_LAYERS.prodes_hist.layer?.options.opacity
      r.histLeg = document.getElementById('veg-prodes-hist-legenda')?.style.display !== 'none'
      await MapaCatalogo.ligar('veg:prodes_hist', false)
      r.camada = MapaCatalogo.obter('cam:cam-1')?.nome
      await espera(150); r.eventos = eventos
      return r
    })
    const precisa = ['projeto:pontos', 'veg:prodes', 'veg:mapbiomas', 'veg:gibs', 'cam:cam-1', 'uc', 'ti', 'car', 'pa', 'zonas', 'mon:alertas', 'mon:focos', 'tempo', 'zee:fase2_gestao', 'zee:fase3_fundiario', 'mf:geologia', 'municipios', 'acre']
    const faltam = precisa.filter(i => !cat.ids.includes(i))
    confere(!faltam.length && cat.unicos, `catálogo: ${cat.ids.length} camadas, ids únicos${faltam.length ? ' (faltam ' + faltam.join(', ') + ')' : ''}`)
    confere(cat.ucLigada && cat.ucCaixa && cat.ucLegenda && cat.legIgual, 'catálogo: ligar UC marca a caixa do painel e a legenda da tela é a do catálogo')
    confere(cat.ucOpac[0] === 0.6 && cat.ucOpac[1] === '60' && cat.ucFeicoes > 0 && cat.ucEnquadra, `catálogo: opacidade (${cat.ucOpac}), ${cat.ucFeicoes} feições e enquadrar`)
    confere(cat.ucDesligada && cat.eventos > 0, `catálogo: desligar UC e aviso "mapa:catalogo" (${cat.eventos})`)
    confere(cat.histOpac === 0.4 && cat.histLeg, `PRODES até 2007 respeita a opacidade da barra e mostra a legenda do cartão (${cat.histOpac})`)
    confere(cat.camada === 'Lotes de teste', 'catálogo: camada enviada entra pela família')

    // Importar pontos (.xlsx) com ExcelJS: baixa o modelo, acrescenta uma linha com vírgula e data de verdade e lê de volta
    const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 20000 }), pg.evaluate(() => _impBaixarTemplate())])
    const modelo = fs.readFileSync(await dl.path()).toString('base64')
    const xl = await pg.evaluate(async b64 => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
      const wb = new ExcelJS.Workbook(); await wb.xlsx.load(bin.buffer)
      const abas = wb.worksheets.map(w => w.name)
      const fmt = wb.getWorksheet('Pontos').getColumn(6).numFmt
      wb.getWorksheet('Pontos').addRow(['Casa 2', 'Lago do Amapá', 'x', 'Ana', new Date(Date.UTC(2025, 3, 11)), '-9,95', '-67,81', ''])
      const buf = await wb.xlsx.writeBuffer()
      let erros = null; const orig = window._impEtapa2; window._impEtapa2 = e => { erros = e }
      await _impLerArquivo(new File([buf], 'teste.xlsx'))
      window._impEtapa2 = orig
      return { abas, fmt, n: [_impLinhas.pontos.length, _impLinhas.poligonos.length, _impLinhas.trilhas.length], erros, p: _impLinhas.pontos[1], ord: _impLinhas.poligonos.map(x => x.geometry_order) }
    }, modelo)
    confere(dl.suggestedFilename() === 'template_geo_mapa.xlsx' && xl.abas.join() === 'Pontos,Polígono,Trilha' && xl.fmt === '@', `importar: modelo .xlsx (ExcelJS) com 3 abas e lat/lng em texto (${xl.abas} ${xl.fmt})`)
    confere(xl.n.join() === '2,3,3' && xl.erros && !xl.erros.length && xl.p.lat === -9.95 && xl.p.lng === -67.81 && xl.p.data_implantacao === '2025-04-11' && xl.ord.join() === '1,2,3',
      `importar: lê pontos, polígono e trilha, vírgula decimal e data (${xl.n} ${JSON.stringify(xl.p)})`)

    erros.forEach(e => problemas.push('erro na página: ' + e))
  } finally {
    await nav.close(); srv.close()
  }
  ok.forEach(m => console.log('ok   ' + m))
  problemas.forEach(m => console.log('FALHA ' + m))
  console.log(`\n${ok.length} ok, ${problemas.length} falha(s). Imagens em tests/mapa/saida/`)
  process.exit(problemas.length ? 1 : 0)
})()
