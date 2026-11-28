// ── DIMA · Mapa Interativo — mapas para relatório (Carta) ────────────────
// Desenha um mapa de verdade para a folha A4, sem "fotografar" a tela:
//   • fundo: imagem de satélite (Esri World Imagery) montada num canvas a partir
//     dos tiles (o servidor responde com CORS, então o canvas não fica "sujo");
//   • por cima, em SVG: as camadas (imóvel, PRODES, limite da área…), grade UTM
//     SIRGAS 2000 com coordenadas na moldura, escala gráfica e numérica, seta do
//     norte e quadro de localização no Acre.
// Saída = texto SVG, que entra no corpo da FolhaA4 e imprime nítido.
// Projeção da tela: Web Mercator (a mesma do mapa); a grade é calculada em UTM
// com proj4 (js/vendor/proj4-2.11.0.min.js).

const Carta = (() => {
  const TILE_SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
  const FONTE = "'DM Sans',Arial,sans-serif"

  // Web Mercator normalizado (0..1)
  const mx = lon => (lon + 180) / 360
  const my = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
  const lonDe = x => x * 360 - 180
  const latDe = y => { const n = Math.PI - 2 * Math.PI * y; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))) }

  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const num = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })

  // Enquadramento: bbox [x0,y0,x1,y1] em graus → janela em Mercator com a
  // proporção do mapa (largura/altura em px) e uma margem.
  function enquadrar(bbox, W, H, margem = 0.12) {
    let x0 = mx(bbox[0]), x1 = mx(bbox[2]), y0 = my(bbox[3]), y1 = my(bbox[1])
    let dx = Math.max(x1 - x0, 1e-7), dy = Math.max(y1 - y0, 1e-7)
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    dx *= 1 + margem * 2; dy *= 1 + margem * 2
    if (dx / dy > W / H) dy = dx * H / W; else dx = dy * W / H
    return { x0: cx - dx / 2, y0: cy - dy / 2, dx, dy, W, H }
  }
  const px = (v, lon, lat) => [(mx(lon) - v.x0) / v.dx * v.W, (my(lat) - v.y0) / v.dy * v.H]

  // ── Fundo de satélite ──────────────────────────────────────────────────
  function _img(url) {
    return new Promise(res => {
      const i = new Image(); i.crossOrigin = 'anonymous'
      const t = setTimeout(() => res(null), 15000)
      i.onload = () => { clearTimeout(t); res(i) }
      i.onerror = () => { clearTimeout(t); res(null) }
      i.src = url
    })
  }

  // Monta um quadro de tiles (fonte = função (x, y, z) → endereço). Cada fonte vai num canvas
  // próprio: se o servidor não liberar a leitura (CORS), só aquela camada fica de fora.
  async function quadroTiles(v, fonte, { maxZ = 17, cor = null, formato = 'image/jpeg' } = {}) {
    let z = Math.ceil(Math.log2(v.W / (v.dx * 256)))
    z = Math.max(2, Math.min(maxZ, z))
    const faixa = zz => {
      const n = 2 ** zz
      return [Math.floor(v.x0 * n), Math.floor((v.x0 + v.dx) * n), Math.floor(v.y0 * n), Math.floor((v.y0 + v.dy) * n), n]
    }
    let [tx0, tx1, ty0, ty1, n] = faixa(z)
    while ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 80 && z > 2) { z--; [tx0, tx1, ty0, ty1, n] = faixa(z) }
    const cv = document.createElement('canvas'); cv.width = v.W; cv.height = v.H
    const ctx = cv.getContext('2d')
    if (cor) { ctx.fillStyle = cor; ctx.fillRect(0, 0, v.W, v.H) }
    const pedidos = []
    for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
      if (y < 0 || y >= n) continue
      const xx = ((x % n) + n) % n
      let url = null
      try { url = fonte(xx, y, z) } catch (e) {}
      if (url) pedidos.push(_img(url).then(img => ({ img, x, y })))
    }
    const tiles = await Promise.all(pedidos)
    let ok = 0
    for (const { img, x, y } of tiles) {
      if (!img) continue
      ok++
      const a = (x / n - v.x0) / v.dx * v.W, b = (y / n - v.y0) / v.dy * v.H
      const w = (1 / n) / v.dx * v.W, h = (1 / n) / v.dy * v.H
      ctx.drawImage(img, a, b, w + 0.6, h + 0.6)
    }
    if (!ok) return null
    try { return cv.toDataURL(formato, 0.82) } catch (e) { return null }
  }

  async function fundoSatelite(v) {
    return quadroTiles(v, (x, y, z) => TILE_SAT.replace('{z}', z).replace('{x}', x).replace('{y}', y), { maxZ: 17, cor: '#1b2a22' })
  }

  // ── Geometria → caminho SVG ────────────────────────────────────────────
  function caminho(v, geom) {
    if (!geom) return ''
    const anel = r => r.map(([lo, la], i) => { const [a, b] = px(v, lo, la); return (i ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1) }).join('')
    switch (geom.type) {
      case 'Polygon': return geom.coordinates.map(r => anel(r) + 'Z').join('')
      case 'MultiPolygon': return geom.coordinates.map(p => p.map(r => anel(r) + 'Z').join('')).join('')
      case 'LineString': return anel(geom.coordinates)
      case 'MultiLineString': return geom.coordinates.map(anel).join('')
      case 'GeometryCollection': return geom.geometries.map(g => caminho(v, g)).join('')
      default: return ''
    }
  }

  // Recorta pela janela do mapa (com folga): o que sai da moldura não entra no SVG
  // (senão a medição da folha A4 acha que o desenho passa da largura).
  function recortar(v, f) {
    const g = f.geometry || f
    if (!g || typeof turf === 'undefined' || !turf.bboxClip) return g
    const fx = v.dx * 0.01, fy = v.dy * 0.01
    const bb = [lonDe(v.x0 - fx), latDe(v.y0 + v.dy + fy), lonDe(v.x0 + v.dx + fx), latDe(v.y0 - fy)]
    try {
      if (g.type === 'GeometryCollection') return { type: 'GeometryCollection', geometries: g.geometries.map(x => recortar(v, x)).filter(Boolean) }
      const r = turf.bboxClip({ type: 'Feature', properties: {}, geometry: g }, bb).geometry
      const vazio = !r || !r.coordinates || !r.coordinates.length || (r.type.startsWith('Multi') && r.coordinates.every(p => !p.length))
      return vazio ? null : r
    } catch (e) { return g }
  }

  function camadaSVG(v, c) {
    const feats = c.features || (c.geojson?.features) || (c.feature ? [c.feature] : [])
    if (c.tipo === 'ponto') {
      const r = c.raio ?? 7
      const pts = []
      feats.forEach(f => {
        const g = f.geometry || f
        const lista = g.type === 'Point' ? [g.coordinates] : g.type === 'MultiPoint' ? g.coordinates : []
        lista.forEach(([lo, la]) => { const [a, b] = px(v, lo, la); if (a >= -r && b >= -r && a <= v.W + r && b <= v.H + r) pts.push(`<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="${r}"/>`) })
      })
      return pts.length ? `<g fill="${c.preenchimento || c.cor || '#1d4ed8'}" fill-opacity="${c.opacidade ?? 0.95}" stroke="${c.contorno || '#fff'}" stroke-width="${c.espessura ?? 1.6}">${pts.join('')}</g>` : ''
    }
    const d = feats.map(f => caminho(v, recortar(v, f))).join('')
    if (!d) return ''
    const linha = c.tipo === 'linha'
    return `<path d="${d}" fill="${linha ? 'none' : (c.preenchimento || 'none')}" fill-opacity="${c.opacidade ?? 0.35}" fill-rule="evenodd"
      stroke="${c.cor || '#000'}" stroke-width="${c.espessura ?? 1.6}" ${c.tracejado ? `stroke-dasharray="${c.tracejado}"` : ''} stroke-linejoin="round"/>`
  }

  // ── Grade UTM ──────────────────────────────────────────────────────────
  const zonaUTM = lon => Math.floor((lon + 180) / 6) + 1
  const defUTM = z => `+proj=utm +zone=${z} +south +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs`
  function passoBonito(span, alvo = 4) {
    const bruto = span / alvo, p = 10 ** Math.floor(Math.log10(bruto)), r = bruto / p
    return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p
  }

  function gradeUTM(v, cor) {
    if (typeof proj4 !== 'function') return { svg: '', zona: null }
    const lon0 = lonDe(v.x0), lon1 = lonDe(v.x0 + v.dx), lat0 = latDe(v.y0 + v.dy), lat1 = latDe(v.y0)
    const z = zonaUTM((lon0 + lon1) / 2), def = defUTM(z)
    const para = (lo, la) => proj4('EPSG:4326', def, [lo, la]), de = (e, n) => proj4(def, 'EPSG:4326', [e, n])
    const cantos = [para(lon0, lat0), para(lon1, lat0), para(lon0, lat1), para(lon1, lat1)]
    const eMin = Math.min(...cantos.map(c => c[0])), eMax = Math.max(...cantos.map(c => c[0]))
    const nMin = Math.min(...cantos.map(c => c[1])), nMax = Math.max(...cantos.map(c => c[1]))
    // ~6 linhas no lado maior: no mapa largo (impressão deitada) os rótulos de cima não se encostam
    const passo = passoBonito(Math.max(eMax - eMin, nMax - nMin), 6)
    let linhas = '', rot = ''
    const halo = `stroke="#fff" stroke-width="2.6" paint-order="stroke" stroke-linejoin="round"`
    const fs = Math.max(12, Math.round(v.W / 92))
    for (let e = Math.ceil(eMin / passo) * passo; e <= eMax; e += passo) {
      const pts = []; for (let k = 0; k <= 12; k++) { const [lo, la] = de(e, nMin + (nMax - nMin) * k / 12); pts.push(px(v, lo, la)) }
      linhas += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('')}"/>`
      const topo = pts.reduce((a, b) => (Math.abs(b[1]) < Math.abs(a[1]) ? b : a))
      const x = Math.max(28, Math.min(v.W - 28, topo[0]))
      // rótulos longe da seta do norte, no canto de cima à direita
      if (x > 30 && x < v.W - Math.max(80, v.W / 16)) rot += `<text x="${x.toFixed(1)}" y="${fs + 3}" text-anchor="middle" ${halo}>${num(e)} E</text>`
    }
    for (let n = Math.ceil(nMin / passo) * passo; n <= nMax; n += passo) {
      const pts = []; for (let k = 0; k <= 12; k++) { const [lo, la] = de(eMin + (eMax - eMin) * k / 12, n); pts.push(px(v, lo, la)) }
      linhas += `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('')}"/>`
      const esq = pts.reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a))
      const y = esq[1]
      if (y > fs * 2 && y < v.H - fs) rot += `<text x="4" y="${(y - 3).toFixed(1)}" ${halo}>${num(n)} N</text>`
    }
    return {
      zona: z,
      svg: `<g fill="none" stroke="${cor}" stroke-width="0.7" stroke-opacity="0.75">${linhas}</g>
        <g font-family="${FONTE}" font-size="${fs}" fill="#1f2937">${rot}</g>`,
    }
  }

  // ── Escala, norte ──────────────────────────────────────────────────────
  function metrosLargura(v) {
    const lat = latDe(v.y0 + v.dy / 2)
    return v.dx * 40075016.686 * Math.cos(lat * Math.PI / 180)
  }
  function escalaSVG(v, larguraMm) {
    const m = metrosLargura(v), mPorPx = m / v.W
    const alvo = m / 4
    const p = 10 ** Math.floor(Math.log10(alvo)), r = alvo / p
    const comp = (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p
    const fs = Math.max(12, Math.round(v.W / 92)), w = comp / mPorPx, x = 14, y = v.H - fs * 2 - 16   // texto da escala numérica dentro da moldura
    const rot = c => (c >= 1000 ? num(c / 1000, c % 1000 ? 1 : 0) + ' km' : num(c) + ' m')
    const quarto = w / 4
    let seg = ''
    for (let i = 0; i < 4; i++) seg += `<rect x="${(x + i * quarto).toFixed(1)}" y="${y}" width="${quarto.toFixed(1)}" height="6" fill="${i % 2 ? '#fff' : '#111'}" stroke="#111" stroke-width="0.8"/>`
    const den = larguraMm ? Math.round(m / (larguraMm / 1000)) : null
    const denBonito = den ? (() => { const q = 10 ** Math.floor(Math.log10(den)) / 2; return Math.round(den / q) * q })() : null
    return `<g font-family="${FONTE}" font-size="${fs}" fill="#111">
      <rect x="${x - 6}" y="${y - fs - 8}" width="${w + 64}" height="${fs * 2 + 22}" rx="3" fill="#fff" fill-opacity="0.88"/>
      ${seg}
      <text x="${x}" y="${y - 3}">0</text>
      <text x="${(x + w).toFixed(1)}" y="${y - 3}" text-anchor="middle">${rot(comp)}</text>
      ${denBonito ? `<text x="${x}" y="${y + 6 + fs + 2}">Escala aproximada 1:${num(denBonito)}</text>` : ''}
    </g>`
  }
  function norteSVG(v) {
    const s = Math.max(26, Math.round(v.W / 32)), x = v.W - s - 12, y = 12
    return `<g transform="translate(${x},${y})">
      <rect x="-4" y="-4" width="${s + 8}" height="${s * 1.45 + 8}" rx="3" fill="#fff" fill-opacity="0.88"/>
      <path d="M${s / 2} 0 L${s * 0.82} ${s} L${s / 2} ${s * 0.78} Z" fill="#111"/>
      <path d="M${s / 2} 0 L${s * 0.18} ${s} L${s / 2} ${s * 0.78} Z" fill="#fff" stroke="#111" stroke-width="1"/>
      <text x="${s / 2}" y="${s * 1.38}" text-anchor="middle" font-family="${FONTE}" font-weight="700" font-size="${Math.round(s * 0.42)}" fill="#111">N</text>
    </g>`
  }

  // ── Quadro de localização (Acre) ───────────────────────────────────────
  let _acre = null
  async function acre() {
    if (_acre) return _acre
    try { const r = await fetch('../data/acre_estado.geojson'); if (r.ok) _acre = await r.json() } catch (e) {}
    return _acre
  }
  function localizacaoSVG(acreGj, alvoBbox, W, H, destaque) {
    if (!acreGj) return ''
    const bb = turf.bbox(acreGj)
    const v = enquadrar(bb, W, H, 0.06)
    const d = (acreGj.features || []).map(f => caminho(v, f.geometry)).join('')
    const cx = (alvoBbox[0] + alvoBbox[2]) / 2, cy = (alvoBbox[1] + alvoBbox[3]) / 2
    const [a, b] = px(v, cx, cy)
    const [r0, r1] = [px(v, alvoBbox[0], alvoBbox[3]), px(v, alvoBbox[2], alvoBbox[1])]
    const rw = r1[0] - r0[0], rh = r1[1] - r0[1]
    const marca = rw > 6 && rh > 6
      ? `<rect x="${r0[0].toFixed(1)}" y="${r0[1].toFixed(1)}" width="${rw.toFixed(1)}" height="${rh.toFixed(1)}" fill="none" stroke="${destaque}" stroke-width="1.6"/>`
      : `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="4" fill="${destaque}" stroke="#fff" stroke-width="1.2"/>`
    return `<rect width="${W}" height="${H}" fill="#fff"/><path d="${d}" fill="#e8efe9" stroke="#475569" stroke-width="0.8"/>${marca}
      <text x="${W / 2}" y="${H - 5}" text-anchor="middle" font-family="${FONTE}" font-size="9" fill="#475569">Acre</text>`
  }

  // ── Mapa completo ──────────────────────────────────────────────────────
  // opts: { bbox, larguraMm, alturaMm, fundo:'satelite'|'sem', camadas:[…], localizacao:true, titulo }
  // Devolve { svg, fundoOk, zona }.
  async function mapa(opts) {
    const W = 1400, H = Math.round(W * (opts.alturaMm || 110) / (opts.larguraMm || 180))
    const v = enquadrar(opts.bbox, W, H, opts.margem ?? 0.12)
    const sat = opts.fundo !== 'sem'
    const fundo = sat ? await fundoSatelite(v) : null
    const grade = gradeUTM(v, sat ? '#ffffff' : '#64748b')
    const imagens = []
    for (const s of (opts.imagens || [])) {
      const url = await quadroTiles(v, s.fonte, { maxZ: s.maxZ ?? 18, formato: 'image/png' })
      if (url) imagens.push(`<image href="${url}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none" opacity="${s.opacidade ?? 1}"/>`)
      s.ok = !!url
    }
    const camadas = (opts.camadas || []).map(c => camadaSVG(v, c)).join('')
    let loc = ''
    if (opts.localizacao !== false) {
      const gj = await acre()
      const lw = Math.round(W * 0.2), lh = Math.round(lw * 0.72)
      const inner = localizacaoSVG(gj, opts.bbox, lw, lh, '#dc2626')
      if (inner) loc = `<g transform="translate(${W - lw - 12},${H - lh - 12})"><g>${inner}</g><rect width="${lw}" height="${lh}" fill="none" stroke="#111" stroke-width="1"/></g>`
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="carta-svg" role="img" aria-label="${esc(opts.titulo || 'Mapa')}">
      ${fundo ? `<image href="${fundo}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>` : `<rect width="${W}" height="${H}" fill="#f8faf8"/>`}
      ${imagens.join('')}${grade.svg}${camadas}${norteSVG(v)}${escalaSVG(v, opts.larguraMm)}${loc}
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" fill="none" stroke="#111" stroke-width="1.4"/>
    </svg>`
    return { svg, fundoOk: !!fundo || !sat, zona: grade.zona }
  }

  // Legenda em HTML (texto pesquisável na folha)
  function legendaHTML(itens) {
    return `<div class="carta-leg">${itens.map(i => `<span class="carta-leg-i"><svg viewBox="0 0 18 12" aria-hidden="true">${
      i.tipo === 'linha' ? `<path d="M1 6H17" stroke="${i.cor}" stroke-width="2.4" ${i.tracejado ? `stroke-dasharray="${i.tracejado}"` : ''}/>`
        : `<rect x="1" y="1" width="16" height="10" fill="${i.preenchimento || 'none'}" fill-opacity="${i.opacidade ?? 0.4}" stroke="${i.cor}" stroke-width="1.8" ${i.tracejado ? `stroke-dasharray="${i.tracejado}"` : ''}/>`
    }</svg>${esc(i.rotulo)}</span>`).join('')}</div>`
  }

  function fonteTexto(fundo, zona) {
    const g = zona ? `Grade UTM SIRGAS 2000 / zona ${zona}S (EPSG:${31960 + zona})` : 'Coordenadas geográficas SIRGAS 2000'
    return `${g}. ${fundo === 'sem' ? 'Sem imagem de fundo.' : 'Imagem: Esri World Imagery (Maxar e outros), data variável por local.'}`
  }

  const css = `.carta-fig{margin:0 0 3mm;break-inside:avoid}
.carta-svg{display:block;width:100%;height:auto}
.carta-leg{display:flex;flex-wrap:wrap;gap:2mm 5mm;margin-top:1.5mm;font-size:8.5pt;color:#1f2937}
.carta-leg-i{display:inline-flex;align-items:center;gap:1.5mm}
.carta-leg-i svg{width:18px;height:12px;flex-shrink:0}
.carta-fonte{font-size:7.5pt;color:#6b7280;margin-top:1mm}`

  return { mapa, legendaHTML, fonteTexto, css, enquadrar }
})()
