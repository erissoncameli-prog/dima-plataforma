// ── DIMA · Mapa Interativo — relevo em 3D (WebGIS, etapa E) ──────────────
// Botão "3D" no alto do mapa: abre o enquadramento atual numa visão 3D à parte, com o terreno
// inclinável e girável e a imagem de satélite por cima. O mapa 2D (Leaflet) continua como está.
//   • Biblioteca: MapLibre GL JS 5.6.0 (BSD-3-Clause), versão de script comum, carregada do
//     jsDelivr só no 1º uso (precisa de WebGL; sem ele a tela avisa).
//   • Altitude: Terrain Tiles (Mapzen/AWS Open Data, formato terrarium), aberta e gratuita, sem
//     cadastro; pedida direto pelo navegador (só vão as coordenadas dos ladrilhos).
//   • Imagem: Esri World Imagery (a mesma do relatório). Exagero do relevo ajustável (o Acre é quase
//     todo plano: sem exagero só a Serra do Divisor e os vales encaixados aparecem).
//   • Camadas desenhadas que estão ligadas (UC, TI, assentamentos, ZEE, camadas enviadas…), os pontos
//     do projeto e a área da análise vão por cima do terreno, com a cor da legenda de cada uma.
// Altitude no cursor = valor do terreno (≈ 30 m de resolução), orientativo.

const W3D_LIB = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.6.0/dist'
const W3D_DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const W3D_SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const _w3d = { carga: null, mapa: null, exagero: 2, sombra: true, camadas: true }

function _w3dCarregar() {
  if (window.maplibregl) return Promise.resolve()
  if (_w3d.carga) return _w3d.carga
  _w3d.carga = new Promise((ok, falha) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = W3D_LIB + '/maplibre-gl.css'; document.head.appendChild(css)
    const sc = document.createElement('script'); sc.src = W3D_LIB + '/maplibre-gl.js'
    sc.onload = () => window.maplibregl ? ok() : falha(new Error('MapLibre'))
    sc.onerror = () => { _w3d.carga = null; falha(new Error('MapLibre')) }
    document.head.appendChild(sc)
  })
  return _w3d.carga
}

function _w3dSuportaWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch (e) { return false }
}

// Camadas desenhadas ligadas no mapa 2D → GeoJSON com a cor da legenda de cada uma
function _w3dCamadas() {
  const out = []
  if (typeof MapaCatalogo === 'undefined') return out
  MapaCatalogo.lista({ ligadas: true }).forEach(d => {
    if (d.tipo === 'imagem' || d.tipo === 'temporaria' || ['projeto:pontos', 'car'].includes(d.id)) return
    let feats = []
    try { feats = MapaCatalogo.feicoes(d.id) } catch (e) {}
    feats = feats.filter(f => f && f.geometry && !/Point/.test(f.geometry.type))
    if (!feats.length) return
    let cor = '#FACC15'
    try { const l = d.legenda(); if (l && l[0] && l[0].cor) cor = l[0].cor } catch (e) {}
    // limite do Acre e dos municípios: só o contorno (o preenchimento tingiria o estado inteiro)
    out.push({ id: d.id, nome: d.nome, cor, contorno: ['acre', 'municipios'].includes(d.id), gj: { type: 'FeatureCollection', features: feats.slice(0, 20000) } })
  })
  // imóveis do CAR carregados (desenhados em canvas no 2D)
  if (typeof _carVisiveis !== 'undefined' && Array.isArray(_carVisiveis) && _carVisiveis.length && MapaCatalogo.ligada('car')) {
    out.push({ id: 'car', nome: 'CAR', cor: '#FACC15', gj: { type: 'FeatureCollection', features: _carVisiveis.filter(f => f && f.geometry) } })
  }
  return out
}

function _w3dPontos() {
  if (typeof pontos === 'undefined' || !Array.isArray(pontos)) return null
  const fs = pontos.filter(p => (p.geometry_type || 'ponto') === 'ponto' && isFinite(p.lat) && isFinite(p.lng) && (typeof pontoVisivel !== 'function' || pontoVisivel(p)))
    .map(p => ({ type: 'Feature', properties: { nome: p.nome_local || '', cor: typeof corIcone === 'function' ? corIcone(p) : '#16a34a' }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } }))
  return fs.length ? { type: 'FeatureCollection', features: fs } : null
}

async function w3dAbrir() {
  if (!_w3dSuportaWebGL()) { toast('Este navegador não tem WebGL ligado; a visão 3D precisa dele.', 'warning'); return }
  const cont = document.getElementById('wg'); if (!cont || !mapaL) return
  let ov = document.getElementById('w3d')
  if (!ov) {
    ov = document.createElement('section')
    ov.id = 'w3d'; ov.className = 'w3d'; ov.setAttribute('aria-label', 'Relevo em 3D')
    ov.innerHTML = `<div class="w3d-mapa" id="w3d-mapa"></div>
      <div class="w3d-barra" role="toolbar" aria-label="Opções do 3D">
        <b>Relevo em 3D</b>
        <label class="w3d-ex">Exagero do relevo <input type="range" id="w3d-exagero" min="1" max="6" step="0.5" value="${_w3d.exagero}" aria-label="Exagero do relevo"><output id="w3d-exagero-v">${_w3d.exagero}×</output></label>
        <label class="w3d-chk"><input type="checkbox" id="w3d-sombra" ${_w3d.sombra ? 'checked' : ''}> Sombreamento</label>
        <label class="w3d-chk"><input type="checkbox" id="w3d-camadas" ${_w3d.camadas ? 'checked' : ''}> Camadas do mapa</label>
        <span class="w3d-alt" id="w3d-alt" aria-live="off">Altitude: passe o mouse no terreno</span>
        <button type="button" class="btn btn-primary" id="w3d-fechar">Voltar ao mapa</button>
      </div>
      <p class="w3d-dica">Arraste para mover · botão direito (ou Ctrl) e arraste para inclinar e girar · rodinha para aproximar</p>`
    cont.appendChild(ov)
    ov.querySelector('#w3d-fechar').addEventListener('click', w3dFechar)
    ov.querySelector('#w3d-exagero').addEventListener('input', e => {
      _w3d.exagero = Number(e.target.value); ov.querySelector('#w3d-exagero-v').textContent = _w3d.exagero + '×'
      if (_w3d.mapa) _w3d.mapa.setTerrain({ source: 'dem', exaggeration: _w3d.exagero })
    })
    ov.querySelector('#w3d-sombra').addEventListener('change', e => { _w3d.sombra = e.target.checked; if (_w3d.mapa && _w3d.mapa.getLayer('sombra')) _w3d.mapa.setLayoutProperty('sombra', 'visibility', _w3d.sombra ? 'visible' : 'none') })
    ov.querySelector('#w3d-camadas').addEventListener('change', e => { _w3d.camadas = e.target.checked; _w3dVisCamadas() })
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ov.hidden && !document.querySelector('.modal-overlay[style*="flex"]')) w3dFechar() })
  }
  ov.hidden = false
  document.getElementById('wg')?.classList.add('w3d-aberto')
  const status = ov.querySelector('#w3d-alt'); status.textContent = 'Carregando o 3D…'
  try { await _w3dCarregar() } catch (e) { ov.hidden = true; toast('Não foi possível carregar a visão 3D agora. Tente de novo.', 'error'); return }
  const c = mapaL.getCenter()
  if (_w3d.mapa) { try { _w3d.mapa.remove() } catch (e) {} _w3d.mapa = null }
  const m = new maplibregl.Map({
    container: 'w3d-mapa', center: [c.lng, c.lat], zoom: Math.max(1, mapaL.getZoom() - 1), pitch: 60, bearing: -15, maxPitch: 85,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        // nível 17 no máximo: acima disso a Esri não tem imagem na maior parte do Acre e devolve quadros
        // cinza ("Map data not yet available"); com o 3D inclinado, a parte perto da câmera pedia esses níveis
        sat: { type: 'raster', tiles: [W3D_SAT], tileSize: 256, maxzoom: 17, attribution: 'Esri World Imagery' },
        dem: { type: 'raster-dem', tiles: [W3D_DEM], tileSize: 256, maxzoom: 15, encoding: 'terrarium', attribution: 'Terrain Tiles: Mapzen, AWS Open Data' },
        demSombra: { type: 'raster-dem', tiles: [W3D_DEM], tileSize: 256, maxzoom: 15, encoding: 'terrarium' },
      },
      layers: [
        { id: 'sat', type: 'raster', source: 'sat' },
        { id: 'sombra', type: 'hillshade', source: 'demSombra', layout: { visibility: _w3d.sombra ? 'visible' : 'none' }, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#0b1a12' } },
      ],
      terrain: { source: 'dem', exaggeration: _w3d.exagero },
      sky: {},
    },
  })
  _w3d.mapa = m
  m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
  m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
  m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Altitude orientativa (~30 m)' }), 'bottom-left')
  m.on('load', () => {
    _w3dDesenharCamadas(m)
    status.textContent = 'Altitude: passe o mouse no terreno'
  })
  m.on('mousemove', e => {
    let alt = null
    try { alt = m.queryTerrainElevation(e.lngLat) } catch (er) {}
    if (alt == null) return
    const real = alt / (_w3d.exagero || 1)
    status.textContent = `Altitude: ${Math.round(real).toLocaleString('pt-BR')} m · ${e.lngLat.lat.toFixed(5)}°, ${e.lngLat.lng.toFixed(5)}°`
  })
  m.on('error', e => { if (/dem|terrarium|elevation/i.test(String(e?.error?.message || e?.sourceId || ''))) status.textContent = 'O servidor de relevo não respondeu agora; o terreno pode aparecer plano.' })
}

function _w3dDesenharCamadas(m) {
  const lista = _w3dCamadas()
  lista.forEach((c, i) => {
    const src = 'cam' + i
    m.addSource(src, { type: 'geojson', data: c.gj })
    if (!c.contorno) m.addLayer({ id: src + '-f', type: 'fill', source: src, filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]], paint: { 'fill-color': c.cor, 'fill-opacity': 0.18 }, metadata: { w3d: 1 } })
    m.addLayer({ id: src + '-l', type: 'line', source: src, paint: { 'line-color': c.cor, 'line-width': 2 }, metadata: { w3d: 1 } })
  })
  const pts = _w3dPontos()
  if (pts) {
    m.addSource('pontos', { type: 'geojson', data: pts })
    m.addLayer({ id: 'pontos', type: 'circle', source: 'pontos', paint: { 'circle-radius': 6, 'circle-color': ['get', 'cor'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 }, metadata: { w3d: 1 } })
  }
  if (typeof _wan !== 'undefined' && _wan && _wan.area) {
    m.addSource('analise', { type: 'geojson', data: _wan.area })
    m.addLayer({ id: 'analise', type: 'line', source: 'analise', paint: { 'line-color': '#FACC15', 'line-width': 3 }, metadata: { w3d: 1 } })
  }
  _w3d.nCamadas = lista.length + (pts ? 1 : 0)
  _w3dVisCamadas()
}

function _w3dVisCamadas() {
  const m = _w3d.mapa; if (!m || !m.getStyle()) return
  m.getStyle().layers.filter(l => l.metadata && l.metadata.w3d).forEach(l => m.setLayoutProperty(l.id, 'visibility', _w3d.camadas ? 'visible' : 'none'))
}

function w3dFechar() {
  const ov = document.getElementById('w3d'); if (!ov || ov.hidden) return
  // o 2D volta para onde o 3D estava
  if (_w3d.mapa) {
    try { const c = _w3d.mapa.getCenter(); mapaL.setView([c.lat, c.lng], Math.round(_w3d.mapa.getZoom() + 1), { animate: false }) } catch (e) {}
    try { _w3d.mapa.remove() } catch (e) {}
    _w3d.mapa = null
  }
  ov.hidden = true
  document.getElementById('wg')?.classList.remove('w3d-aberto')
  setTimeout(() => mapaL.invalidateSize(), 50)
}
