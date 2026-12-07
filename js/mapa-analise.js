// ── DIMA · Mapa Interativo — Analisar área (WebGIS, etapa D; decisão do dono 28/11/2026) ──
// A pessoa desenha, envia (KML, KMZ, GeoJSON, shapefile .zip) ou escolhe uma área do mapa
// ("Analisar esta área" no painel Neste ponto), soma uma faixa em volta se quiser, e recebe o
// que há dentro: UCs, Terras Indígenas, assentamentos, municípios, ZEE (Fase II e III),
// desmatamento PRODES por ano, alertas DETER e focos de calor (SIGUC), embargos e ASV (SIGUC) e,
// se marcar, os imóveis do CAR (SICAR). A análise é feita na hora, no navegador, e não fica
// guardada em lugar nenhum (diferente dos "Projetos de Análise" do SIGUC, que ficaram de fora).
// Reaproveita: _fetchProdesCAR (PRODES), _crSiguc (SIGUC), zim* (ZEE III), carBuscarSICAR (CAR).
// Relatório na folha A4 padrão (FolhaA4 + Carta.mapa). Resultado é orientativo: cruza desenhos de
// escalas diferentes e não substitui laudo nem análise técnica.

const WAN_CAR_MAX_HA = 300000   // acima disso (3.000 km²) não busca o CAR: use o CAR por município
const _wan = { area: null, nome: '', origem: '', camada: null, res: null, rodando: false, cache: {} }
const _wanN = (v, c = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })

function _wanJson(url) { return _wan.cache[url] || (_wan.cache[url] = _wgJson(url)) }

function wanMontar() {
  const box = document.querySelector('.wg-vista[data-vista="analise"]'); if (!box) return
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-wan]'); if (!b) return
    const a = b.dataset.wan
    if (a === 'desenhar') wanDesenhar()
    else if (a === 'analisar') wanAnalisar()
    else if (a === 'limpar') wanLimpar()
    else if (a === 'relatorio') wanRelatorio()
    else if (a === 'enquadrar') { if (_wan.camada) mapaL.fitBounds(_wan.camada.getBounds(), { padding: [40, 40] }) }
  })
  document.getElementById('wan-arquivo')?.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) wanLerArquivo(f) })
  document.getElementById('wan-faixa')?.addEventListener('change', () => _wanDesenharArea())
}

async function wanDesenhar() {
  if (window.matchMedia('(max-width: 768px)').matches && typeof wgFechar === 'function') wgFechar()
  let lay
  try { lay = await wdsDesenhar('Polygon', 'Clique no mapa para marcar os vértices da área a analisar; clique no primeiro para fechar.') }
  catch (e) { toast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  if (!lay) return
  const f = lay.toGeoJSON(); mapaL.removeLayer(lay)
  wanUsarArea(f, 'Área desenhada', 'desenho')
}

async function wanLerArquivo(file) {
  const nome = file.name.replace(/\.[^.]+$/, '')
  try {
    let gj
    const ext = (file.name.split('.').pop() || '').toLowerCase()
    if (ext === 'kml' || ext === 'kmz') gj = (await kmlLerArquivo(file)).geojson
    else if (ext === 'zip') { await dimaLib('jszip'); await dimaLib('shp'); gj = await shp(await file.arrayBuffer()); if (Array.isArray(gj)) gj = { type: 'FeatureCollection', features: gj.flatMap(x => x.features || []) } }
    else gj = JSON.parse((await file.text()).replace(/^﻿/, ''))
    const area = wanJuntarPoligonos(gj)
    if (!area) { toast('O arquivo não tem nenhuma área (polígono).', 'warning'); return }
    wanUsarArea(area, nome, 'arquivo')
  } catch (e) { console.warn('[análise] arquivo', e); toast('Não foi possível ler o arquivo. Use KML, KMZ, GeoJSON ou shapefile (.zip).', 'error') }
}

// Junta todos os polígonos de um GeoJSON numa área só (MultiPolygon)
function wanJuntarPoligonos(gj) {
  const feats = gj.type === 'FeatureCollection' ? gj.features : gj.type === 'Feature' ? [gj] : [{ type: 'Feature', properties: {}, geometry: gj }]
  const partes = []
  feats.forEach(f => { const g = f && f.geometry; if (!g) return; if (g.type === 'Polygon') partes.push(g.coordinates); else if (g.type === 'MultiPolygon') partes.push(...g.coordinates) })
  if (!partes.length) return null
  return { type: 'Feature', properties: {}, geometry: partes.length === 1 ? { type: 'Polygon', coordinates: partes[0] } : { type: 'MultiPolygon', coordinates: partes } }
}

// Usa uma área (do desenho, do arquivo ou de uma feição clicada)
function wanUsarArea(feature, nome, origem) {
  _wan.area = { type: 'Feature', properties: {}, geometry: feature.geometry }
  _wan.nome = nome || 'Área'; _wan.origem = origem || ''
  _wan.res = null
  if (typeof wgAbrir === 'function') wgAbrir('analise')
  _wanDesenharArea()
  _wanPainelArea()
  document.getElementById('wan-res').innerHTML = ''
  if (_wan.camada) mapaL.fitBounds(_wan.camada.getBounds(), { padding: [40, 40], maxZoom: 15 })
}

function _wanFaixa() { return Number(document.getElementById('wan-faixa')?.value || 0) }
function _wanAreaFinal() {
  const km = _wanFaixa()
  if (!_wan.area || !(km > 0)) return _wan.area
  try { return turf.buffer(_wan.area, km, { units: 'kilometers' }) } catch (e) { return _wan.area }
}

function _wanDesenharArea() {
  if (_wan.camada) { mapaL.removeLayer(_wan.camada); _wan.camada = null }
  if (!_wan.area) return
  const g = L.layerGroup()
  const fim = _wanAreaFinal()
  if (fim !== _wan.area) L.geoJSON(fim, { pane: 'wgDestaque', style: { color: '#FACC15', weight: 2, dashArray: '6 5', fillColor: '#FACC15', fillOpacity: 0.06, interactive: false } }).addTo(g)
  L.geoJSON(_wan.area, { pane: 'wgDestaque', style: { color: '#FACC15', weight: 3, fillColor: '#FACC15', fillOpacity: 0.14, interactive: false } }).addTo(g)
  _wan.camada = g.addTo(mapaL)
  _wan.camada.getBounds = () => L.geoJSON(fim).getBounds()
  _wanPainelArea()
}

function _wanPainelArea() {
  const el = document.getElementById('wan-area'), bt = document.querySelector('[data-wan="analisar"]')
  if (bt) bt.disabled = !_wan.area || _wan.rodando
  if (!el) return
  el.hidden = !_wan.area
  if (!_wan.area) return
  const ha = turf.area(_wan.area) / 1e4, km = _wanFaixa(), haF = km > 0 ? turf.area(_wanAreaFinal()) / 1e4 : ha
  el.innerHTML = `<div><b>${esc(_wan.nome)}</b><span>${_wanN(ha)} ha${km > 0 ? ` · com a faixa de ${km < 1 ? km * 1000 + ' m' : km + ' km'}: ${_wanN(haF)} ha` : ''}</span></div>
    <button type="button" class="wg-btn-ic" data-wan="enquadrar" title="Enquadrar a área" aria-label="Enquadrar a área">${wgIc('enquadrar')}</button>
    <button type="button" class="wg-btn-ic" data-wan="limpar" title="Tirar a área" aria-label="Tirar a área">${wgIc('remover')}</button>`
}

function wanLimpar() {
  if (_wan.camada) { mapaL.removeLayer(_wan.camada); _wan.camada = null }
  _wan.area = null; _wan.res = null
  _wanPainelArea()
  const r = document.getElementById('wan-res'); if (r) r.innerHTML = ''
}

// ── Cálculo ─────────────────────────────────────────────────────────────
function _wanCruzar(area, feats, rotulo) {
  const bb = turf.bbox(area), out = []
  ;(feats || []).forEach(f => {
    if (!f || !f.geometry) return
    try {
      const fb = turf.bbox(f)
      if (fb[0] > bb[2] || fb[2] < bb[0] || fb[1] > bb[3] || fb[3] < bb[1]) return
      const i = turf.intersect(area, f); if (!i) return
      const ha = turf.area(i) / 1e4; if (ha < 0.01) return
      out.push({ nome: rotulo(f.properties || {}), ha })
    } catch (e) {}
  })
  return out.sort((a, b) => b.ha - a.ha)
}

function _wanStatus(t) { const r = document.getElementById('wan-res'); if (r) r.innerHTML = `<p class="wd-vazio">${esc(t)}</p>` }

async function wanAnalisar() {
  if (!_wan.area || _wan.rodando) return
  _wan.rodando = true; _wanPainelArea()
  const area = _wanAreaFinal(), km = _wanFaixa()
  const ha = turf.area(area) / 1e4
  const comCar = !!document.getElementById('wan-car')?.checked
  const res = { nome: _wan.nome, km, ha, haBase: turf.area(_wan.area) / 1e4, area, base: _wan.area, em: new Date() }
  try { res.perimetroKm = (area.geometry.type === 'Polygon' ? [area.geometry.coordinates] : area.geometry.coordinates).reduce((s, pol) => s + turf.length(turf.lineString(pol[0]), { units: 'kilometers' }), 0) } catch (e) {}
  _wanStatus('Cruzando com as áreas protegidas, terras indígenas, assentamentos e municípios…')
  const [uc, ti, pa, mun] = await Promise.all(['uc_acre', 'ti_acre', 'assentamentos_acre', 'municipios_acre'].map(n => _wanJson(`../data/${n}.geojson`)))
  res.uc = _wanCruzar(area, uc?.features, p => p.sigla ? `${p.sigla} — ${p.nome}` : p.nome)
  res.ti = _wanCruzar(area, ti?.features, p => p.terrai_nome)
  res.pa = _wanCruzar(area, pa?.features, p => p.nome_completo || p.nome)
  res.mun = _wanCruzar(area, mun?.features, p => p.nome)
  res.faltou = [!uc && 'UCs', !ti && 'Terras Indígenas', !pa && 'assentamentos', !mun && 'municípios'].filter(Boolean)

  _wanStatus('Cruzando com o ZEE e consultando o PRODES, o SIGUC e o CAR…')
  const tarefas = {
    zee2: (async () => { await zeeManifesto(); const reg = await _zeeCarregar('fase2_gestao'); return _wanCruzar(area, reg.gj.features, p => p._titulo || (p.zona ? 'Zona ' + p.zona : 'Zona')) })(),
    zee3: (async () => { const gj = await zimCarregar(); if (!gj) throw new Error('o arquivo do ZEE Fase III não carregou'); return zimDoImovel(area, zimPreparar(gj, turf.bbox(area))) })(),
    prodes: _fetchProdesCAR(area),
    siguc: _crSiguc(area, ''),
    alertas: monApi('/v1/alertas', { params: { dias: 90 } }),
    focos: monApi('/v1/focos', { params: { dias: 7 } }),
    car: comCar && ha <= WAN_CAR_MAX_HA ? (async () => { const b = turf.bbox(area); const fs = await carBuscarSICAR(`BBOX=${b[0]},${b[1]},${b[2]},${b[3]},EPSG:4326`); return fs.filter(f => { try { return turf.booleanIntersects(area, f) } catch (e) { return false } }) })() : Promise.resolve(null),
  }
  const chaves = Object.keys(tarefas)
  const saidas = await Promise.allSettled(chaves.map(k => tarefas[k]))
  chaves.forEach((k, i) => { res[k] = saidas[i].status === 'fulfilled' ? saidas[i].value : { erro: saidas[i].reason?.message || 'falha' } })
  // alertas e focos recentes dentro da área
  if (Array.isArray(res.alertas)) res.alertas = res.alertas.filter(a => { try { return a.poligono ? turf.booleanIntersects(area, { type: 'Feature', properties: {}, geometry: a.poligono }) : turf.booleanPointInPolygon([a.lng, a.lat], area) } catch (e) { return false } })
  if (Array.isArray(res.focos)) res.focos = res.focos.filter(f => { try { return turf.booleanPointInPolygon([f.lon, f.lat], area) } catch (e) { return false } })
  if (comCar && ha > WAN_CAR_MAX_HA) res.car = { erro: 'área grande demais para buscar no SICAR (mais de 3.000 km²). Use o CAR por município no Catálogo.' }
  _wan.res = res; _wan.rodando = false; _wanPainelArea()
  document.getElementById('wan-res').innerHTML = _wanResultadoHTML(res)
}

// ── Resultado na gaveta ─────────────────────────────────────────────────
function _wanTab(titulo, lista, total, vazio) {
  if (lista && lista.erro) return `<div class="wan-sec"><h3>${titulo}</h3><p class="wd-vazio">Não consultado: ${esc(lista.erro)}</p></div>`
  if (!lista || !lista.length) return `<div class="wan-sec"><h3>${titulo}</h3><p class="wd-vazio">${vazio}</p></div>`
  return `<div class="wan-sec"><h3>${titulo} <span>${lista.length}</span></h3><table class="wan-tab"><tbody>${lista.slice(0, 12).map(x => `<tr><td>${esc(x.nome)}</td><td class="n">${_wanN(x.ha)} ha</td><td class="n">${_wanN(x.ha / total * 100, 1)}%</td></tr>`).join('')}</tbody></table>${lista.length > 12 ? `<p class="wd-vazio">e mais ${lista.length - 12}.</p>` : ''}</div>`
}

function _wanResultadoHTML(r) {
  const pr = r.prodes, s = r.siguc || {}
  const prodesH = !pr || pr.erro ? `<p class="wd-vazio">PRODES não consultado${pr?.erro ? ': ' + esc(pr.erro) : ''}. A falta do dado não significa ausência de desmatamento.</p>`
    : pr.totalGeral > 0.01 ? `<p><b>${_wanN(pr.totalGeral)} ha</b> desmatados (${_wanN(pr.totalGeral / r.ha * 100, 1)}% da área): ${_wanN(pr.historico.totalHa)} ha até 2007 e ${_wanN(pr.anual.totalHa)} ha de 2008 em diante.</p>
      ${pr.anosAnual.length ? `<table class="wan-tab"><tbody>${pr.anosAnual.slice().reverse().slice(0, 10).map(a => `<tr><td>${a}</td><td class="n">${_wanN(pr.anual.porAno[a])} ha</td></tr>`).join('')}</tbody></table>` : ''}`
      : '<p>O PRODES não registra desmatamento na área.</p>'
  const al = Array.isArray(r.alertas) ? `<p><b>${r.alertas.length}</b> alerta(s) DETER nos últimos 90 dias${r.alertas.length ? ` (${_wanN(r.alertas.reduce((t, a) => t + (Number(a.area_ha) || 0), 0))} ha)` : ''}.</p>` : `<p class="wd-vazio">Alertas não consultados: ${esc(r.alertas?.erro || '')}</p>`
  const fo = Array.isArray(r.focos) ? `<p><b>${r.focos.length}</b> foco(s) de calor nos últimos 7 dias.</p>` : `<p class="wd-vazio">Focos não consultados: ${esc(r.focos?.erro || '')}</p>`
  const foAno = Array.isArray(s.focos) && s.focos.length ? `<p>Focos por ano (temporada de fogo): ${s.focos.slice(-5).map(x => `${x.ano}: <b>${x.focos}</b>`).join(' · ')}.</p>` : ''
  const emb = s.falhou ? '' : `<p><b>${(s.embargos || []).filter(e => e.situacao === 'vigente').length}</b> embargo(s) vigente(s) e <b>${(s.asv || []).length}</b> autorização(ões) de supressão (ASV) na área.</p>`
  const car = r.car == null ? '' : r.car.erro ? `<p class="wd-vazio">CAR: ${esc(r.car.erro)}</p>` : `<p><b>${r.car.length}</b> imóvel(is) do CAR tocam a área${r.car.length ? ` (${_wanN(r.car.reduce((t, f) => t + (parseFloat(f.properties?.area) || 0), 0))} ha declarados)` : ''}.</p>`
  const zee3 = Array.isArray(r.zee3) ? r.zee3.map(c => ({ nome: zimRotulo(c), ha: c.ha })) : r.zee3
  return `<div class="wan-resumo">
      <div><span>Área analisada</span><b>${_wanN(r.ha)} ha</b></div>
      <div><span>Perímetro</span><b>${_wanN(r.perimetroKm || 0)} km</b></div>
      <div><span>Desmatamento PRODES</span><b>${pr && !pr.erro ? _wanN(pr.totalGeral) + ' ha' : '—'}</b></div>
    </div>
    ${r.km > 0 ? `<p class="wd-vazio">Inclui uma faixa de ${r.km < 1 ? r.km * 1000 + ' m' : r.km + ' km'} em volta (área desenhada: ${_wanN(r.haBase)} ha).</p>` : ''}
    <div class="wan-acoes"><button type="button" class="btn btn-primary" data-wan="relatorio">${wgIc('baixar')}Relatório (A4)</button></div>
    ${_wanTab('Unidades de Conservação', r.uc, r.ha, 'Nenhuma UC na área.')}
    ${_wanTab('Terras Indígenas', r.ti, r.ha, 'Nenhuma Terra Indígena na área.')}
    ${_wanTab('Assentamentos (INCRA)', r.pa, r.ha, 'Nenhum assentamento na área.')}
    ${_wanTab('Municípios', r.mun, r.ha, 'Fora dos municípios do Acre.')}
    ${_wanTab('ZEE Fase II (lei em vigor)', r.zee2, r.ha, 'Fora do ZEE Fase II.')}
    ${_wanTab('ZEE Fase III (subsídio)', zee3, r.ha, 'Fora do ZEE Fase III.')}
    <div class="wan-sec"><h3>Desmatamento (PRODES)</h3>${prodesH}</div>
    <div class="wan-sec"><h3>Alertas e focos (SIGUC)</h3>${al}${fo}${foAno}${emb}</div>
    ${car ? `<div class="wan-sec"><h3>Imóveis do CAR</h3>${car}</div>` : ''}
    <p class="wan-aviso">Análise orientativa: cruza desenhos de escalas diferentes (ZEE 1:250 mil, PRODES 30 m). Não substitui laudo nem análise técnica. Nada desta análise fica guardado.</p>`
}

// ── Relatório A4 ────────────────────────────────────────────────────────
async function wanRelatorio() {
  const r = _wan.res; if (!r) return
  const win = FolhaA4.janela()   // antes de qualquer await
  if (!win) return
  const camadas = [], leg = []
  const pr = r.prodes
  if (pr && !pr.erro) {
    const h = pr.historico?.geojsonFeatures || [], a = pr.anual?.geojsonFeatures || []
    if (h.length) { camadas.push({ features: h, preenchimento: '#ea580c', cor: '#ea580c', opacidade: 0.5, espessura: 1 }); leg.push({ preenchimento: '#ea580c', cor: '#ea580c', opacidade: 0.5, rotulo: 'PRODES até 2007' }) }
    if (a.length) { camadas.push({ features: a, preenchimento: '#dc2626', cor: '#dc2626', opacidade: 0.55, espessura: 1 }); leg.push({ preenchimento: '#dc2626', cor: '#dc2626', opacidade: 0.55, rotulo: 'PRODES 2008 em diante' }) }
  }
  if (r.km > 0) { camadas.push({ feature: r.area, tipo: 'linha', cor: '#FACC15', espessura: 2, tracejado: '8 5' }); leg.push({ tipo: 'linha', cor: '#FACC15', tracejado: '6 3', rotulo: `Faixa de ${r.km < 1 ? r.km * 1000 + ' m' : r.km + ' km'}` }) }
  camadas.push({ feature: r.base, preenchimento: 'none', cor: '#FACC15', espessura: 3 }); leg.unshift({ preenchimento: 'none', cor: '#FACC15', rotulo: 'Área analisada' })
  let mapa = null
  try { mapa = await Carta.mapa({ bbox: turf.bbox(r.area), larguraMm: 190, alturaMm: 120, fundo: 'satelite', camadas, titulo: 'Área analisada' }) } catch (e) { console.warn('[análise] carta', e) }
  const tab = (titulo, lista, vazio) => {
    if (lista && lista.erro) return `<div class="rep-secao"><div class="rep-secao-titulo">${titulo}</div><p>Não consultado: ${esc(lista.erro)}</p></div>`
    if (!lista || !lista.length) return `<div class="rep-secao"><div class="rep-secao-titulo">${titulo}</div><p>${vazio}</p></div>`
    return `<div class="rep-secao"><div class="rep-secao-titulo">${titulo}</div><table class="rep-tbl"><thead><tr><th>Nome</th><th class="c-min" style="text-align:right">Área na análise</th><th class="c-min" style="text-align:right">% da área</th></tr></thead><tbody>
      ${lista.map(x => `<tr><td>${esc(x.nome)}</td><td class="mono" style="text-align:right">${_wanN(x.ha)} ha</td><td class="mono" style="text-align:right">${_wanN(x.ha / r.ha * 100, 1)}%</td></tr>`).join('')}</tbody></table></div>`
  }
  const s = r.siguc || {}
  const zee3 = Array.isArray(r.zee3) ? r.zee3.map(c => ({ nome: zimRotulo(c), ha: c.ha })) : r.zee3
  const prodes = !pr || pr.erro ? `<p>PRODES não consultado${pr?.erro ? ': ' + esc(pr.erro) : ''}. A falta do dado não significa ausência de desmatamento.</p>`
    : `<p>${pr.totalGeral > 0.01 ? `${_wanN(pr.totalGeral)} ha desmatados na área (${_wanN(pr.totalGeral / r.ha * 100, 1)}%): ${_wanN(pr.historico.totalHa)} ha até 2007 e ${_wanN(pr.anual.totalHa)} ha de 2008 em diante.` : 'O PRODES não registra desmatamento na área.'}</p>
      ${pr.anosAnual.length ? `<table class="rep-tbl"><thead><tr><th>Ano</th><th class="c-min" style="text-align:right">Desmatamento</th></tr></thead><tbody>${pr.anosAnual.map(a => `<tr><td class="mono">${a}</td><td class="mono" style="text-align:right">${_wanN(pr.anual.porAno[a])} ha</td></tr>`).join('')}</tbody></table>` : ''}`
  const corpo = `<div class="rep-secao"><div class="rep-stats">
      <div class="rep-stat"><div class="rep-stat-lbl">Área analisada</div><div class="rep-stat-val">${_wanN(r.ha)} ha</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Perímetro</div><div class="rep-stat-val">${_wanN(r.perimetroKm || 0)} km</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Desmatamento PRODES</div><div class="rep-stat-val">${pr && !pr.erro ? _wanN(pr.totalGeral) + ' ha' : '—'}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Alertas DETER (90 dias)</div><div class="rep-stat-val">${Array.isArray(r.alertas) ? r.alertas.length : '—'}</div></div>
    </div>
    ${r.km > 0 ? `<p>Inclui uma faixa de ${r.km < 1 ? r.km * 1000 + ' m' : r.km + ' km'} em volta da área (área desenhada: ${_wanN(r.haBase)} ha).</p>` : ''}</div>
    ${mapa ? `<figure class="carta-fig">${mapa.svg}${Carta.legendaHTML(leg)}<figcaption class="carta-fonte">${esc(Carta.fonteTexto(mapa.fundoOk ? 'satelite' : 'sem', mapa.zona))}${mapa.fundoOk ? '' : ' A imagem de satélite não carregou; mapa sem fundo.'}</figcaption></figure>` : ''}
    ${tab('Unidades de Conservação', r.uc, 'Nenhuma UC na área.')}
    ${tab('Terras Indígenas', r.ti, 'Nenhuma Terra Indígena na área.')}
    ${tab('Assentamentos (INCRA)', r.pa, 'Nenhum assentamento na área.')}
    ${tab('Municípios', r.mun, 'Fora dos municípios do Acre.')}
    ${tab('ZEE Fase II (Lei Estadual nº 1.904/2007)', r.zee2, 'Fora do ZEE Fase II.')}
    ${tab('ZEE Fase III (subsídio aprovado pelo CEMAF, sem lei)', zee3, 'Fora do ZEE Fase III.')}
    <div class="rep-secao"><div class="rep-secao-titulo">Desmatamento (PRODES/INPE)</div>${prodes}</div>
    <div class="rep-secao"><div class="rep-secao-titulo">Alertas, focos, embargos e autorizações (SIGUC)</div>
      <p>${Array.isArray(r.alertas) ? `${r.alertas.length} alerta(s) DETER nos últimos 90 dias.` : 'Alertas não consultados.'} ${Array.isArray(r.focos) ? `${r.focos.length} foco(s) de calor nos últimos 7 dias.` : 'Focos recentes não consultados.'}</p>
      ${Array.isArray(s.focos) && s.focos.length ? `<p>Focos por ano na área (temporada de fogo, 1º/jul a 4/nov): ${s.focos.map(x => `${x.ano}: ${x.focos}`).join(' · ')}.</p>` : ''}
      ${s.falhou ? '' : `<p>${(s.embargos || []).length} embargo(s) na área (${(s.embargos || []).filter(e => e.situacao === 'vigente').length} vigente(s)); ${(s.asv || []).length} autorização(ões) de supressão de vegetação (ASV).</p>`}</div>
    ${r.car == null ? '' : `<div class="rep-secao"><div class="rep-secao-titulo">Imóveis do CAR (SICAR)</div><p>${r.car.erro ? 'Não consultado: ' + esc(r.car.erro) : `${r.car.length} imóvel(is) tocam a área (${_wanN(r.car.reduce((t, f) => t + (parseFloat(f.properties?.area) || 0), 0))} ha declarados).`}</p></div>`}
    <p class="rep-sm">Análise orientativa feita em ${r.em.toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco' })}: cruza desenhos de escalas diferentes (ZEE 1:250 mil, PRODES 30 m, limites de UC, TI e assentamentos dos órgãos responsáveis). Áreas calculadas pelo desenho, em hectares. Não substitui laudo nem análise técnica.</p>`
  FolhaA4.escrever(win, { titulo: 'Análise de área', selo: 'Mapa Interativo', tema: 'atividades', periodo: r.nome, corpo, css: Carta.css, nomeArquivo: 'analise-de-area' })
}
