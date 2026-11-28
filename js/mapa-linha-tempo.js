// ── DIMA · Mapa Interativo — Linha do tempo (etapa 5, B9) ────────────────
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
// Modo "Anos" (2001 → ano corrente): imagem do ano (NASA MODIS de agosto ou a
// cobertura do MapBiomas), PRODES do ano, focos do ano e os totais do Acre.
// Modo "Dias" (últimos 7, 15 ou 30 dias): imagem NASA do dia, focos e alertas
// DETER daquele dia. Tudo LIDO DO SIGUC pela Edge Function siguc-dados (monApi):
//   /v1/resumo-anual (focos_resumo_ano, prodes_resumo_ano) — nunca constante no código;
//   /v1/focos-ano    (vw_focos_linha_tempo: série da TEMPORADA DE FOGO, 1º/jul a 4/nov).
// tlIndexarPorAno/tlDescreverAno = cópia sem mudança de js/mapa-linha-tempo.js do SIGUC.

const TL_ANO_MIN = 2001
const TL_ANO_MAX = new Date().getFullYear()
const TL_ORIGEM_ROTULO = {
  serie_historica: 'temporada de fogo · MODIS + VIIRS S-NPP',
  firms_diario: 'temporada de fogo · registro diário FIRMS, MODIS + VIIRS S-NPP',
}

const _tl = {
  aberta: false, modo: 'anos', filtro: 'ambos', fundo: 'nasa', janela: 30, tocando: false, timer: null, deb: null,
  resumo: null, focosAno: {}, focosDias: null, alertasDias: null,
  lImg: null, lProdes: null, lFocos: null, lDeter: null, rend: null, rotulo: null, pedido: 0,
}
function tlAberta() { return _tl.aberta }

function _tlFmtDataCurta(iso) {
  if (!iso) return ''
  const [a, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}
function tlIndexarPorAno(linhas) {
  const idx = {}
  ;(linhas || []).forEach(l => { if (l && l.ano != null) idx[Number(l.ano)] = l })
  return idx
}
function tlDescreverAno(ano, focos, prodes, hoje) {
  const agora = hoje instanceof Date ? hoje : new Date()
  const anoAtual = agora.getFullYear()
  const avisos = []
  let focosN = null
  if (focos) {
    focosN = Number(focos.focos)
    const origem = TL_ORIGEM_ROTULO[focos.origem] || focos.origem
    const periodo = `${_tlFmtDataCurta(focos.periodo_ini)} a ${_tlFmtDataCurta(focos.periodo_fim)}`
    avisos.push(ano >= anoAtual ? `Focos parciais de ${ano} (${periodo}, ${origem})` : `Focos de ${periodo} (${origem})`)
  } else {
    avisos.push(`Sem registro de focos para ${ano} no sistema`)
  }
  let desmatN = null, areaHa = null
  if (prodes) {
    desmatN = Number(prodes.poligonos)
    areaHa = Math.round(Number(prodes.area_ha))
  } else if (ano < 2008) {
    avisos.push('PRODES anual disponível a partir de 2008')
  } else {
    avisos.push(`PRODES ${ano} ainda não publicado pelo INPE (o dado anual costuma sair no fim do ano)`)
  }
  return { focosN, desmatN, areaHa, avisos }
}

// ── Abrir / fechar ───────────────────────────────────────────────────────
function tlAbrir() {
  if (_tl.aberta) return
  _tl.aberta = true
  const wrap = document.getElementById('mapa')   // dentro do mapa (claro nos dois temas, como os outros controles)
  if (!wrap) return
  const bar = document.createElement('div')
  bar.id = 'tl-barra'; bar.className = 'tl-barra'
  bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Linha do tempo')
  bar.innerHTML = `
    <div class="tl-topo">
      <div class="tl-grupo" role="group" aria-label="Modo">
        <button type="button" data-tl-modo="anos" aria-pressed="true">Anos</button>
        <button type="button" data-tl-modo="dias" aria-pressed="false">Dias</button>
      </div>
      <div class="tl-grupo" role="group" aria-label="Mostrar">
        <button type="button" data-tl-filtro="ambos" aria-pressed="true">Focos e desmatamento</button>
        <button type="button" data-tl-filtro="focos" aria-pressed="false">Focos</button>
        <button type="button" data-tl-filtro="desmat" aria-pressed="false">Desmatamento</button>
      </div>
      <label class="tl-sel" id="tl-fundo-w">Fundo <select id="tl-fundo"><option value="nasa">Imagem NASA de agosto</option><option value="mapbiomas">Cobertura MapBiomas</option><option value="nenhum">Nenhum</option></select></label>
      <label class="tl-sel" id="tl-janela-w" hidden>Período <select id="tl-janela"><option value="7">7 dias</option><option value="15">15 dias</option><option value="30" selected>30 dias</option></select></label>
      <button type="button" class="tl-fechar" onclick="tlFechar()" aria-label="Fechar a linha do tempo">Fechar</button>
    </div>
    <div class="tl-meio">
      <button type="button" class="tl-play" id="tl-play" onclick="tlTocar()" aria-label="Animar">${_tlIcPlay(false)}</button>
      <div class="tl-reg">
        <input type="range" id="tl-slider" aria-label="Ano" />
        <div class="tl-ticks" id="tl-ticks"></div>
      </div>
      <output id="tl-val" class="tl-val"></output>
      <label class="tl-sel">Velocidade <select id="tl-vel"><option value="2200">Lenta</option><option value="1300" selected>Normal</option><option value="700">Rápida</option></select></label>
    </div>
    <div class="tl-nums">
      <div class="tl-num" data-tl-caixa="focos"><b id="tl-n-focos">—</b><span>focos de calor</span></div>
      <div class="tl-num" data-tl-caixa="desmat"><b id="tl-n-desmat">—</b><span id="tl-r-desmat">polígonos de desmatamento</span></div>
      <div class="tl-num" data-tl-caixa="desmat"><b id="tl-n-area">—</b><span>hectares desmatados</span></div>
    </div>
    <p class="tl-stat" id="tl-stat" role="status"></p>`
  wrap.appendChild(bar)
  L.DomEvent.disableClickPropagation(bar); L.DomEvent.disableScrollPropagation(bar)
  bar.addEventListener('click', e => {
    const m = e.target.closest('[data-tl-modo]'); if (m) tlModo(m.dataset.tlModo)
    const f = e.target.closest('[data-tl-filtro]'); if (f) { _tl.filtro = f.dataset.tlFiltro; _tlPressionar('data-tl-filtro', _tl.filtro); tlSlide() }
  })
  document.getElementById('tl-slider').addEventListener('input', tlSlide)
  document.getElementById('tl-fundo').addEventListener('change', e => { _tl.fundo = e.target.value; tlSlide() })
  document.getElementById('tl-janela').addEventListener('change', e => { _tl.janela = Number(e.target.value); _tl.alertasDias = _tl.focosDias = null; tlModo('dias') })
  if (typeof monRedesenhar === 'function') monRedesenhar()   // tira alertas/focos ao vivo do mapa
  tlModo('anos')
}

function tlFechar() {
  _tl.aberta = false; _tlParar(); _tlLimpar()
  document.getElementById('tl-barra')?.remove()
  if (typeof monRedesenhar === 'function') monRedesenhar()
  if (typeof CART !== 'undefined') { CART.imagemDataAtualizar(null); if (typeof _atualizarRotuloImagem === 'function') _atualizarRotuloImagem() }
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}

function _tlPressionar(attr, v) { document.querySelectorAll(`[${attr}]`).forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === v))) }
function _tlIcPlay(t) { return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${t ? '<rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/>' : '<path d="M7 4l13 8-13 8z"/>'}</svg>` }
const _tlMostraFocos = () => _tl.filtro !== 'desmat'
const _tlMostraDesmat = () => _tl.filtro !== 'focos'

function _tlDias() {
  const fim = new Date(); fim.setHours(0, 0, 0, 0)
  const ini = new Date(fim); ini.setDate(ini.getDate() - _tl.janela)
  return { ini, fim }
}
function _tlDiaDe(v) { const d = new Date(_tlDias().ini); d.setDate(d.getDate() + v); return d }
const _tlIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function tlModo(m) {
  _tl.modo = m; _tlPressionar('data-tl-modo', m)
  const s = document.getElementById('tl-slider'), t = document.getElementById('tl-ticks')
  document.getElementById('tl-fundo-w').hidden = m !== 'anos'
  document.getElementById('tl-janela-w').hidden = m !== 'dias'
  if (m === 'anos') {
    s.min = 0; s.max = TL_ANO_MAX - TL_ANO_MIN; s.value = s.max; s.setAttribute('aria-label', 'Ano')
    t.innerHTML = `<span>${TL_ANO_MIN}</span><span>${Math.round((TL_ANO_MIN + TL_ANO_MAX) / 2)}</span><span>${TL_ANO_MAX}</span>`
    document.getElementById('tl-r-desmat').textContent = 'polígonos de desmatamento (PRODES)'
  } else {
    const r = _tlDias(); s.min = 0; s.max = _tl.janela; s.value = _tl.janela; s.setAttribute('aria-label', 'Dia')
    const fmt = d => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    const meio = new Date(r.ini); meio.setDate(meio.getDate() + Math.round(_tl.janela / 2))
    t.innerHTML = `<span>${fmt(r.ini)}</span><span>${fmt(meio)}</span><span>${fmt(r.fim)}</span>`
    document.getElementById('tl-r-desmat').textContent = 'alertas DETER no dia'
  }
  tlSlide()
}

function tlSlide() {
  const v = Number(document.getElementById('tl-slider')?.value || 0)
  const rot = _tl.modo === 'anos' ? String(TL_ANO_MIN + v) : _tlDiaDe(v).toLocaleDateString('pt-BR')
  const out = document.getElementById('tl-val'); if (out) out.textContent = rot
  document.getElementById('tl-slider')?.setAttribute('aria-valuetext', rot)
  clearTimeout(_tl.deb)
  _tl.deb = setTimeout(() => (_tl.modo === 'anos' ? _tlAno(TL_ANO_MIN + v) : _tlDia(_tlIso(_tlDiaDe(v)))), 170)
}

function _tlLimpar() {
  ;['lImg', 'lProdes', 'lFocos', 'lDeter'].forEach(k => { if (_tl[k]) { mapaL.removeLayer(_tl[k]); _tl[k] = null } })
}

function _tlGibs(dia) {
  const p = (typeof GIBS_CAMADAS !== 'undefined' && GIBS_CAMADAS[0]) || { id: 'MODIS_Terra_CorrectedReflectance_TrueColor', ext: 'jpg', nivel: 9 }
  return L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${p.id}/default/${dia}/GoogleMapsCompatible_Level${p.nivel}/{z}/{y}/{x}.${p.ext}`,
    { attribution: 'NASA GIBS', maxZoom: 22, maxNativeZoom: p.nivel, errorTileUrl: MAPA_TILE_VAZIO })
}

function _tlPlotFocos(lista) {
  if (_tl.lFocos) { mapaL.removeLayer(_tl.lFocos); _tl.lFocos = null }
  if (!lista.length || !_tlMostraFocos()) return
  if (!mapaL.getPane('monPane')) { mapaL.createPane('monPane'); mapaL.getPane('monPane').style.zIndex = 470 }
  if (!_tl.rend) _tl.rend = L.canvas({ pane: 'monPane' })
  _tl.lFocos = L.layerGroup(lista.map(f => L.circleMarker([f.lat, f.lon], {
    pane: 'monPane', renderer: _tl.rend, radius: 4, color: '#fff', weight: 0.8, fillColor: f.cor, fillOpacity: 0.9,
  }).bindPopup(`<div class="camada-popup"><div class="cp-header" style="background:${f.cor}">Foco de calor</div><div class="cp-layer">
      <div class="cp-row"><strong>Data</strong><span>${_tlFmtDataCurta(f.data)}</span></div>
      ${f.sat ? `<div class="cp-row"><strong>Satélite</strong><span>${_monEsc(f.sat)}</span></div>` : ''}
      ${f.frp != null ? `<div class="cp-row"><strong>FRP</strong><span>${Number(f.frp).toLocaleString('pt-BR')} MW</span></div>` : ''}</div></div>`))).addTo(mapaL)
}

function _tlNums(focos, desmat, area) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v == null ? '—' : Number(v).toLocaleString('pt-BR') }
  set('tl-n-focos', _tlMostraFocos() ? focos : null)
  set('tl-n-desmat', _tlMostraDesmat() ? desmat : null)
  set('tl-n-area', _tlMostraDesmat() ? area : null)
  document.querySelectorAll('[data-tl-caixa]').forEach(c => c.classList.toggle('tl-off', c.dataset.tlCaixa === 'focos' ? !_tlMostraFocos() : !_tlMostraDesmat()))
}
function _tlStat(t) { const el = document.getElementById('tl-stat'); if (el) el.textContent = t }

async function _tlAno(ano) {
  const pedido = ++_tl.pedido
  _tlLimpar()
  // imagem do ano
  if (_tl.fundo === 'nasa') { _tl.lImg = _tlGibs(`${ano}-08-15`).addTo(mapaL); _tl.lImg.setZIndex(140); _tl.rotulo = `Imagem NASA MODIS · 15/08/${ano} · 250 m` }
  else if (_tl.fundo === 'mapbiomas' && typeof mapaMapbiomasLayer === 'function') {
    const info = await mapaMapbiomasInfo()
    if (pedido !== _tl.pedido || !_tl.aberta) return
    const a = info.erro ? ano : Math.max(info.ano_min, Math.min(ano, info.ano_max))
    _tl.lImg = mapaMapbiomasLayer(L, { ano: a, opacidade: 85 }).addTo(mapaL)
    _tl.rotulo = `Cobertura MapBiomas · ${a}${a !== ano ? ' (ano mais próximo publicado)' : ''}`
  } else _tl.rotulo = null
  if (typeof CART !== 'undefined') CART.imagemDataAtualizar(_tl.rotulo)
  if (_tlMostraDesmat() && ano >= 2008 && typeof mapaProdesLayer === 'function') { _tl.lProdes = mapaProdesLayer(L, { ano, opacidade: 85 }).addTo(mapaL); _tl.lProdes.setZIndex(160) }
  _tlStat('Carregando o ano…')
  try {
    if (!_tl.resumo) { const r = await monApi('/v1/resumo-anual'); _tl.resumo = { focos: tlIndexarPorAno(r.focos), prodes: tlIndexarPorAno(r.prodes) } }
    if (_tlMostraFocos() && !_tl.focosAno[ano] && _tl.resumo.focos[ano]) _tl.focosAno[ano] = await monApi('/v1/focos-ano', { params: { ano } })
  } catch (e) {
    if (pedido === _tl.pedido) _tlStat('Não foi possível ler do SIGUC: ' + e.message)
    return
  }
  if (pedido !== _tl.pedido || !_tl.aberta) return
  _tlPlotFocos((_tl.focosAno[ano] || []).map(p => ({ lat: p.lat, lon: p.lon, frp: p.frp, sat: p.source, data: p.data, cor: String(p.source || '').includes('VIIRS') ? '#7c3aed' : '#ea580c' })))
  const d = tlDescreverAno(ano, _tl.resumo.focos[ano], _tl.resumo.prodes[ano])
  _tlNums(d.focosN, d.desmatN, d.areaHa)
  const n = (_tl.focosAno[ano] || []).length
  _tlStat(d.avisos.join(' · ') + (n >= 1500 && _tlMostraFocos() ? ` · o mapa mostra 1.500 dos ${Number(d.focosN).toLocaleString('pt-BR')} focos do ano` : ''))
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}

async function _tlDia(dia) {
  const pedido = ++_tl.pedido
  _tlLimpar()
  _tl.lImg = _tlGibs(dia).addTo(mapaL); _tl.lImg.setZIndex(140)
  _tl.rotulo = `Imagem NASA MODIS · ${_tlFmtDataCurta(dia)} · 250 m`
  if (typeof CART !== 'undefined') CART.imagemDataAtualizar(_tl.rotulo)
  _tlStat('Carregando…')
  try {
    if (!_tl.focosDias) _tl.focosDias = await monApi('/v1/focos', { params: { dias: Math.min(30, _tl.janela + 1) } })
    if (!_tl.alertasDias) _tl.alertasDias = await monApi('/v1/alertas', { params: { dias: Math.min(90, _tl.janela + 1) } })
  } catch (e) { if (pedido === _tl.pedido) _tlStat('Não foi possível ler do SIGUC: ' + e.message); return }
  if (pedido !== _tl.pedido || !_tl.aberta) return
  const doDia = v => v && new Date(v).toLocaleDateString('sv-SE', { timeZone: 'America/Rio_Branco' }) === dia
  const focos = _tl.focosDias.filter(f => doDia(f.data_hora))
  _tlPlotFocos(focos.map(f => ({ lat: f.lat, lon: f.lon, frp: f.frp, sat: f.satelite, data: dia, cor: MON_COR_FONTE[f.fonte] || '#ea580c' })))
  const al = _tlMostraDesmat() ? _tl.alertasDias.filter(a => (a.data_referencia || '') === dia) : []
  if (al.length) {
    _tl.lDeter = L.layerGroup(al.map(a => a.poligono
      ? L.geoJSON(a.poligono, { pane: 'monPane', style: { color: MON_COR_SEV[a.severidade] || '#DC2626', weight: 2, fillOpacity: 0.3 } })
      : L.circleMarker([a.lat, a.lng], { pane: 'monPane', radius: 6, color: '#fff', weight: 1.4, fillColor: MON_COR_SEV[a.severidade] || '#DC2626', fillOpacity: 0.95 }))).addTo(mapaL)
  }
  const ha = al.reduce((s, a) => s + (Number(a.area_ha) || 0), 0)
  _tlNums(focos.length, al.length, Math.round(ha))
  _tlStat(`${focos.length} foco(s) e ${al.length} alerta(s) DETER em ${_tlFmtDataCurta(dia)} · imagem NASA do dia (pode ter nuvem)`)
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}

// ── Animação ─────────────────────────────────────────────────────────────
function tlTocar() { _tl.tocando ? _tlParar() : (_tl.tocando = true, _tlPasso()); document.getElementById('tl-play').innerHTML = _tlIcPlay(_tl.tocando) }
function _tlParar() { _tl.tocando = false; clearTimeout(_tl.timer); const b = document.getElementById('tl-play'); if (b) b.innerHTML = _tlIcPlay(false) }
function _tlPasso() {
  const s = document.getElementById('tl-slider'); if (!s || !_tl.tocando) return
  let v = Number(s.value) + 1; if (v > Number(s.max)) v = Number(s.min)
  s.value = v; tlSlide()
  _tl.timer = setTimeout(_tlPasso, Number(document.getElementById('tl-vel')?.value || 1300))
}

function tlItensLegenda() {
  if (!_tl.aberta) return []
  const it = []
  if (_tl.lFocos) it.push({ simbolo: 'circle', cor: _tl.modo === 'anos' ? '#ea580c' : MON_COR_FONTE.FIRMS, label: _tl.modo === 'anos' ? 'Foco de calor (MODIS; VIIRS em roxo)' : 'Foco de calor' })
  if (_tl.lProdes) it.push({ simbolo: 'rect', cor: '#e53e3e', label: 'PRODES — desmatamento do ano' })
  if (_tl.lDeter) it.push({ simbolo: 'rect', cor: MON_COR_SEV.alta, label: 'Alerta DETER do dia' })
  return it
}
