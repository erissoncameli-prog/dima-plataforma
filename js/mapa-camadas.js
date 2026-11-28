// ── Mapa Interativo — fábricas das camadas de imagem ───────────────
// Fonte única dos endereços de imagem do mapa (painel Cobertura Vegetal e
// comparação de imagens, js/mapa-comparar.js). Vindo do SIGUC-AC
// (js/mapa-camadas.js, mesmo autor) e refeito em 28/11/2026 onde o SIGUC
// parou de funcionar:
//   • MapBiomas — o bucket público (storage.googleapis.com/mapbiomas-public)
//     passou a responder 403 para tudo (COG, STAC e os tiles antigos da
//     Coleção 8). Agora a camada vem da API da plataforma MapBiomas
//     (prd.plataforma.mapbiomas.org), a mesma do plugin oficial do QGIS: ela
//     devolve, por ano, um endereço de tiles do Earth Engine. Anos, classes e
//     cores vêm da própria API (nada fixo aqui). Sem servidor nosso: a API e
//     os tiles aceitam chamada do navegador (CORS *), sem chave.
//   • Esri Wayback — a lista de versões e as "fotos novas num ponto" também
//     aceitam chamada do navegador; no SIGUC passavam por servidor por causa
//     da política de segurança (CSP) de lá.
//   • Sentinel-2 e Planet — precisam de chave: passam por /api/sentinel e
//     /api/planet (Vercel, chave só no servidor).
// Toda camada usa errorTileUrl transparente: falha de tile nunca quebra o mapa.

const MAPA_TILE_VAZIO = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='

// ── PRODES (WMS TerraBrasilis) ───────────────────────────────────────
// { ano } = só o desmatamento do ano (CQL year=N); { acumulado:true } = até 2007;
// { ate:N } = tudo o que foi desmatado até N (acumulado 2007 + anuais <= N).
const MAPA_PRODES_WMS = 'https://terrabrasilis.dpi.inpe.br/geoserver/prodes-amazon-nb/wms'
function mapaProdesLayer(L, { ano, ate, acumulado, opacidade, ...extra } = {}) {
  const o = {
    layers: acumulado ? 'prodes-amazon-nb:accumulated_deforestation_2007_biome' : 'prodes-amazon-nb:yearly_deforestation_biome',
    format: 'image/png', transparent: true, version: '1.1.1',
    attribution: 'PRODES/INPE', opacity: (opacidade ?? 70) / 100,
    maxZoom: 22, maxNativeZoom: 15, errorTileUrl: MAPA_TILE_VAZIO, ...extra,
  }
  if (ate) {
    o.layers = 'prodes-amazon-nb:accumulated_deforestation_2007_biome,prodes-amazon-nb:yearly_deforestation_biome'
    o.CQL_FILTER = `INCLUDE;year<=${Number(ate)}`
  } else if (ano && !acumulado) o.CQL_FILTER = `year=${Number(ano)}`
  return L.tileLayer.wms(MAPA_PRODES_WMS, o)
}

// ── Google Satélite como camada (só a foto atual; o Google não publica datas antigas) ──
function mapaGoogleSateliteLayer(L, { opacidade, ...extra } = {}) {
  return L.tileLayer('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    { attribution: 'Google Satélite', subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      opacity: (opacidade ?? 100) / 100, maxZoom: 22, errorTileUrl: MAPA_TILE_VAZIO, ...extra })
}

// ── MapBiomas pela API da plataforma ─────────────────────────────────
const MAPA_MB_API = 'https://prd.plataforma.mapbiomas.org/api/v1'
const MAPA_MB_REGIAO = 'brazil'
const _mapaMbCab = { 'tenant-id': 'mapbiomas' }   // organização pública da plataforma (mesma do plugin oficial)
let _mapaMb = null                                // { anos, classes, grupos, subtema, legenda, valores } ou { erro }
const _mapaMbUrls = new Map()                     // ano → Promise<url do Earth Engine>

// A API oscila (o plugin oficial registra 503 e lentidão em janelas de segundos):
// uma nova tentativa depois de 2 s em erro de rede, tempo esgotado ou 5xx/429.
async function _mapaMbGet(caminho) {
  let ultimo = null
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    if (tentativa) await new Promise(r => setTimeout(r, 2000))
    try {
      const r = await fetch(MAPA_MB_API + caminho, { headers: _mapaMbCab, signal: AbortSignal.timeout(30000) })
      if (r.ok) return r.json()
      ultimo = new Error('mapbiomas-http-' + r.status)
      if (r.status < 500 && r.status !== 429) break
    } catch (e) { ultimo = new Error(e && e.name === 'TimeoutError' ? 'mapbiomas-demorou' : 'mapbiomas-rede') }
  }
  throw ultimo
}

// Subtema de cobertura: começa por "coverage", prefere o de 30 m, sem os
// derivados (transições, nº de classes…). As chaves mudam por região, por isso
// a escolha é por regra, como no plugin oficial.
// Os anos ficam em `asset.years` e a série tem de ser anual (dataType 'annual').
function _mapaMbAnos(s) { return ((s && s.asset && s.asset.years) || []).filter(y => typeof y === 'number') }
function _mapaMbEscolherSubtema(lista) {
  const derivados = /number_of|transition|stable|changes|classes-/i
  const nota = s => (/30m/.test(s.key) ? 5 : 0) + _mapaMbAnos(s).length / 100
  const cands = (lista || []).filter(s => /^coverage/.test(s.key || '') && s.dataType === 'annual' && !derivados.test(s.key || '') && _mapaMbAnos(s).length)
  cands.sort((a, b) => nota(b) - nota(a))
  return cands[0] || null
}

// Anos, classes (com cor oficial) e chaves. Cacheado na sessão.
async function mapaMapbiomasInfo() {
  if (_mapaMb && !_mapaMb.erro) return _mapaMb
  try {
    const st = await _mapaMbGet(`/${MAPA_MB_REGIAO}/themes/subthemes?pageSize=200`)
    const lista = st.subthemes || st.items || (Array.isArray(st) ? st : [])
    const sub = _mapaMbEscolherSubtema(lista)
    if (!sub) throw new Error('mapbiomas-sem-cobertura')
    const lg = await _mapaMbGet(`/${MAPA_MB_REGIAO}/legends?subthemeKey=${encodeURIComponent(sub.key)}&pageSize=50`)
    const ents = lg.legends || []
    const ent = ents.find(e => /^coverage/.test(e.key || '')) || ents[0]
    if (!ent) throw new Error('mapbiomas-sem-legenda')
    const det = await _mapaMbGet(`/${MAPA_MB_REGIAO}/legends/${encodeURIComponent(ent.id)}`)
    const itens = (det.legend && det.legend.items) || []
    const nome = n => (n && (n['pt-BR'] || n['en-US'])) || ''
    const classes = [], grupos = []
    const andar = (lst, grupo) => (lst || []).forEach(it => {
      const g = grupo || nome(it.name).trim()
      if (it.children && it.children.length) andar(it.children, g)
      else classes.push({ valor: it.pixelValue, nome: nome(it.name).trim(), cor: it.color, grupo: g })
    })
    andar(itens, null)
    // grupos = 1º nível oficial (Floresta, Agropecuária…), com a cor do próprio grupo
    itens.forEach(it => { const n = nome(it.name).trim(); if (!grupos.some(g => g.nome === n)) grupos.push({ nome: n, cor: it.color, classes: [] }) })
    for (const c of classes) { let g = grupos.find(x => x.nome === c.grupo); if (!g) grupos.push(g = { nome: c.grupo, cor: c.cor, classes: [] }); g.classes.push(c) }
    const anos = _mapaMbAnos(sub).map(Number).filter(Number.isFinite).sort((a, b) => b - a)
    const col = /collection(\d+)/i.exec((sub.asset && sub.asset.assetId) || '')
    _mapaMb = { anos, ano_min: anos[anos.length - 1], ano_max: anos[0], classes, grupos, subtema: sub.key, legenda: ent.key,
      valores: classes.map(c => c.valor), colecao: col ? col[1] : '' }
  } catch (e) {
    _mapaMb = { erro: String((e && e.message) || e) }
  }
  return _mapaMb
}

// Endereço de tiles (Earth Engine) de um ano, com todas as classes ligadas.
// O endereço é temporário (o Earth Engine renova): guardado só durante a sessão.
async function mapaMapbiomasUrl(ano) {
  if (_mapaMbUrls.has(ano)) return _mapaMbUrls.get(ano)
  const p = (async () => {
    const info = await mapaMapbiomasInfo()
    if (info.erro) throw new Error(info.erro)
    const qs = new URLSearchParams({ subthemeKey: info.subtema, legendKey: info.legenda, year: String(ano) })
    info.valores.forEach(v => qs.append('pixelValue', String(v)))
    const j = await _mapaMbGet(`/${MAPA_MB_REGIAO}/maps/map?${qs}`)
    if (!j || !/^https:\/\/earthengine\.googleapis\.com\//.test(j.url || '')) throw new Error('mapbiomas-sem-url')
    return j.url
  })()
  _mapaMbUrls.set(ano, p)
  p.catch(() => _mapaMbUrls.delete(ano))
  return p
}

// Camada de um ano. Nasce vazia e ganha o endereço quando a API responde
// (setUrl). `layer.mbEstado` = 'carregando' | 'ok' | motivo do erro.
function mapaMapbiomasLayer(L, { ano, opacidade, ...extra } = {}) {
  const lay = L.tileLayer(MAPA_TILE_VAZIO, {
    attribution: 'MapBiomas (CC BY 4.0)', opacity: (opacidade ?? 80) / 100,
    maxZoom: 22, maxNativeZoom: 14, errorTileUrl: MAPA_TILE_VAZIO, ...extra,
  })
  lay.mbEstado = 'carregando'
  const pronto = async () => {
    const info = await mapaMapbiomasInfo()
    const a = Number(ano) || info.ano_max
    return mapaMapbiomasUrl(a)
  }
  pronto().then(url => { lay.mbEstado = 'ok'; lay.setUrl(url); lay.fire('mbpronto') })
    .catch(e => { lay.mbEstado = String((e && e.message) || e); lay.fire('mberro') })
  return lay
}

// ── Esri World Imagery Wayback (foto de satélite, versões desde 2014) ──
const MAPA_WB_CONFIG = 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json'
const MAPA_WB_TILEMAP = 'https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tilemap'
let _mapaWb = null

// Lista de versões publicadas, mais recente primeiro: { disponivel, versoes:[{num, data, meta}] }
async function mapaWaybackVersoes() {
  if (_mapaWb && _mapaWb.disponivel) return _mapaWb
  try {
    const r = await fetch(MAPA_WB_CONFIG, { signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error('wayback-' + r.status)
    const cfg = await r.json()
    const versoes = Object.entries(cfg).map(([num, v]) => {
      const m = /(\d{4}-\d{2}-\d{2})/.exec(v.itemTitle || '')
      return { num: Number(num), data: m ? m[1] : null, meta: v.metadataLayerUrl || null }
    }).filter(v => v.data).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.num - a.num))
    _mapaWb = { disponivel: versoes.length > 0, versoes }
  } catch (e) {
    _mapaWb = { disponivel: false, motivo: String((e && e.message) || e), versoes: [] }
  }
  return _mapaWb
}

function _mapaWbTileXY(lat, lng, z) {
  const n = 2 ** z, r = lat * Math.PI / 180
  return { x: Math.floor((lng + 180) / 360 * n), y: Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n) }
}

// Data de captura da foto no ponto (camada de metadados da versão; subcamada = 23 − zoom).
async function _mapaWbCaptura(metaUrl, lat, lng, z) {
  if (!metaUrl || !/^https:\/\/metadata\.maptiles\.arcgis\.com\//.test(metaUrl)) return null
  const q = 'query?f=json&returnGeometry=false&spatialRel=esriSpatialRelIntersects&geometryType=esriGeometryPoint'
    + `&inSR=4326&geometry=${lng},${lat}&outFields=*`
  const base = Math.max(0, Math.min(13, 23 - z))
  for (const c of [base, base + 1, base + 2, base - 1, base + 3].filter(c => c >= 0 && c <= 13)) {
    try {
      const r = await fetch(`${metaUrl}/${c}/${q}`, { signal: AbortSignal.timeout(8000) })
      if (!r.ok) continue
      const j = await r.json()
      const a = j && j.features && j.features[0] && j.features[0].attributes
      if (!a) continue
      const bruto = a.SRC_DATE2 ?? a.SRC_DATE ?? a.src_date2 ?? a.src_date
      let data = null
      if (typeof bruto === 'number') data = new Date(bruto).toISOString().slice(0, 10)
      else if (typeof bruto === 'string' && /^\d{8}$/.test(bruto)) data = `${bruto.slice(0, 4)}-${bruto.slice(4, 6)}-${bruto.slice(6, 8)}`
      if (!data) continue
      const res = a.SAMP_RES ?? a.SRC_RES
      return { data, fonte: a.NICE_DESC || a.SRC_DESC || a.NICE_NAME || null, resolucao_m: typeof res === 'number' ? res : null }
    } catch (_) { /* próxima subcamada */ }
  }
  return null
}

// Só as versões em que a foto DAQUELE ponto mudou (mesmo método do app Wayback da
// Esri: a tilemap diz em qual versão o tile foi publicado pela última vez).
async function mapaWaybackMudancas(lat, lng, zPedido) {
  try {
    const wb = await mapaWaybackVersoes()
    if (!wb.disponivel) return { disponivel: false, motivo: wb.motivo, mudancas: [] }
    const lista = wb.versoes
    const z = Math.min(17, Math.max(10, Math.round(zPedido) || 14))
    const { x, y } = _mapaWbTileXY(lat, lng, z)
    const mudancas = []
    let i = 0, guarda = 0
    while (i < lista.length && guarda++ < 60) {
      const v = lista[i]
      const r = await fetch(`${MAPA_WB_TILEMAP}/${v.num}/${z}/${y}/${x}`, { signal: AbortSignal.timeout(8000) })
      if (!r.ok) throw new Error('wayback-tilemap-' + r.status)
      const j = await r.json()
      if (!j || !Array.isArray(j.data) || j.data[0] !== 1) break
      const num = Array.isArray(j.select) && j.select[0] ? Number(j.select[0]) : v.num
      const k = lista.findIndex(w => w.num === num)
      const dono = k >= 0 ? lista[k] : v
      if (!mudancas.some(m => m.num === dono.num)) mudancas.push(dono)
      i = (k >= 0 ? k : i) + 1
    }
    const comCaptura = await Promise.all(mudancas.map(async m => ({ num: m.num, data: m.data, captura: await _mapaWbCaptura(m.meta, lat, lng, z) })))
    return { disponivel: true, z, mudancas: comCaptura }
  } catch (e) {
    return { disponivel: false, motivo: String((e && e.message) || e), mudancas: [] }
  }
}

function mapaWaybackLayer(L, num, { opacidade, ...extra } = {}) {
  return L.tileLayer(
    `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${encodeURIComponent(num)}/{z}/{y}/{x}`,
    { attribution: 'Esri World Imagery Wayback', opacity: (opacidade ?? 100) / 100,
      maxZoom: 22, maxNativeZoom: 19, errorTileUrl: MAPA_TILE_VAZIO, ...extra })
}

// ── Sentinel-2 (servidor /api/sentinel, Copernicus Data Space) ──────────
// { data:'AAAA-MM-DD', nuvem } = cena do dia; { ano } = composição da época seca (mai–out, menos nuvem).
function mapaSentinelLayer(L, { data, ano, nuvem, opacidade, ...extra } = {}) {
  const q = ano ? `ano=${encodeURIComponent(ano)}` : `data=${encodeURIComponent(data)}&nuvem=${encodeURIComponent(nuvem ?? 30)}`
  return L.tileLayer(`/api/sentinel?z={z}&x={x}&y={y}&${q}`, {
    attribution: 'Sentinel-2 / Copernicus', opacity: (opacidade ?? 80) / 100,
    maxZoom: 22, maxNativeZoom: 15, errorTileUrl: MAPA_TILE_VAZIO, ...extra,
  })
}
// Cenas que cobrem [oeste, sul, leste, norte] nos últimos ~60 dias: { disponivel, motivo?, datas:[{data, nuvem}] }
async function mapaSentinelCenas(bbox) {
  try {
    const r = await fetch(`/api/sentinel?bbox=${encodeURIComponent(bbox.map(n => n.toFixed(4)).join(','))}`, { signal: AbortSignal.timeout(20000) })
    if (!r.ok) return { disponivel: false, motivo: 'http-' + r.status, datas: [] }
    return await r.json()
  } catch (_) {
    return { disponivel: false, motivo: 'rede', datas: [] }
  }
}
// Motivo do servidor → frase para quem usa o mapa
function mapaSentinelMotivoTexto(m) {
  if (!m) return ''
  if (m === 'sem-credenciais') return 'Sentinel-2 ainda não ligado: falta a credencial do Copernicus no servidor (CDSE_CLIENT_ID e CDSE_CLIENT_SECRET na Vercel).'
  if (/^token-http-(400|401|403)$/.test(m)) return `Sentinel-2 fora do ar: o Copernicus recusou a credencial do servidor (${m}). É preciso gerar um novo cliente OAuth no Copernicus Data Space e atualizar a Vercel.`
  if (m === 'rede' || /^http-404$/.test(m)) return 'Sentinel-2 sem resposta do servidor agora. Tente de novo em instantes.'
  return `Sentinel-2 indisponível no momento (${m}).`
}

// ── Planet / NICFI (servidor /api/planet) ──────────────────────────────
// O programa gratuito NICFI terminou em 23/01/2025: sem assinatura, a lista volta
// vazia ("conta-sem-mosaicos" ou "sem-chave") e a fonte aparece desligada.
let _mapaPlanet = null
async function mapaPlanetMosaicos() {
  if (_mapaPlanet) return _mapaPlanet
  try {
    const r = await fetch('/api/planet?op=mosaics', { signal: AbortSignal.timeout(15000) })
    _mapaPlanet = r.ok ? await r.json() : { disponivel: false, motivo: 'http-' + r.status, mosaicos: [] }
  } catch (_) {
    _mapaPlanet = { disponivel: false, motivo: 'rede', mosaicos: [] }
  }
  return _mapaPlanet
}
function mapaPlanetLayer(L, mosaico, opacidade, extra) {
  return L.tileLayer(`/api/planet?op=tiles&z={z}&x={x}&y={y}&m=${encodeURIComponent(mosaico)}`, {
    attribution: 'Planet', opacity: (opacidade ?? 80) / 100,
    maxZoom: 22, maxNativeZoom: 18, errorTileUrl: MAPA_TILE_VAZIO, ...(extra || {}),
  })
}
function mapaPlanetMotivoTexto(m) {
  if (m === 'sem-chave') return 'Planet desligado: não há chave da Planet no servidor. O programa gratuito (NICFI) terminou em janeiro de 2025; só volta com assinatura.'
  if (m === 'conta-sem-mosaicos') return 'Planet desligado: a conta não tem acesso a mosaicos. O programa gratuito (NICFI) terminou em janeiro de 2025; só volta com assinatura.'
  return m ? `Planet indisponível (${m}).` : ''
}
