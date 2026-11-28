// Conferência da etapa 1 do Mapa Interativo (ferramentas vindas do SIGUC) com banco falso.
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
    await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
    await pg.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/, r => r.fulfill({ body: '' }))
    await pg.route(/google\.com\/vt|arcgisonline|openstreetmap|gibs\.earthdata|geoservicos\.ibge|terrabrasilis|servicodados\.ibge|earthengine\.googleapis|wayback\.maptiles\.arcgis\.com\/arcgis\/rest\/services\/World_Imagery\/WMTS/, r => { tiles.push(r.request().url()); r.fulfill({ contentType: 'image/png', body: PNG }) })
    // Servidores da Vercel (não existem no servidor de teste): como em produção sem as credenciais
    await pg.route(/\/api\/sentinel/, r => { tiles.push(r.request().url()); r.request().url().includes('bbox=')
      ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ disponivel: false, motivo: 'sem-credenciais', datas: [] }) })
      : r.fulfill({ contentType: 'image/png', body: PNG }) })
    await pg.route(/\/api\/planet/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ disponivel: false, motivo: 'conta-sem-mosaicos', mosaicos: [] }) }))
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
    confere(/Área no ato/.test(pa.pop) && /Área do desenho/.test(pa.pop) && !/Ver CARs/.test(pa.pop), 'janela do assentamento mostra as duas áreas (sem o botão do CAR, que é da etapa 4)')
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

    // KML: tabela da descrição vira atributo; imagem sobreposta é contada
    const kml = await pg.evaluate(async t => { const r = await kmlLerArquivo(new File([t], 'lotes.kml')); return { n: r.geojson.features.length, p: r.geojson.features[0]?.properties, fora: kmlTextoIgnorados(r.ignorados), doc: r.nomeDocumento } }, KML)
    confere(kml.n === 1 && kml.p.CPF === '123.456.789-09' && kml.p.Uso === 'Roça' && kml.p.pasta === 'Setor A', 'KML: atributos da tabela da descrição e pasta (' + JSON.stringify(kml.p) + ')')
    confere(/imagem sobreposta/.test(kml.fora) && kml.doc === 'Lotes KML', 'KML: conta o que não entrou e lê o nome do documento')

    erros.forEach(e => problemas.push('erro na página: ' + e))
  } finally {
    await nav.close(); srv.close()
  }
  ok.forEach(m => console.log('ok   ' + m))
  problemas.forEach(m => console.log('FALHA ' + m))
  console.log(`\n${ok.length} ok, ${problemas.length} falha(s). Imagens em tests/mapa/saida/`)
  process.exit(problemas.length ? 1 : 0)
})()
