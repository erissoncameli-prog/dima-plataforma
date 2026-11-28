// ── DIMA · Mapa Interativo — Monitoramento (etapa 5) ─────────────────────
// Alertas de desmatamento (DETER) e focos de calor LIDOS DO SIGUC (decisão E-1):
// a tela chama a Edge Function siguc-dados do DIMA (só usuário com o módulo
// Mapa), que repassa à API api-dados-ambientais do SIGUC com a chave do DIMA.
// O DIMA não coleta nada; o recorte pelo Acre e a UC de cada ponto já vêm do SIGUC.
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
//
// _monAlertasVisiveis() / _monFocosVisiveis() são a ÚNICA definição de "o que
// está no mapa": o resumo conta exatamente essas listas (mesma regra do SIGUC).

const MON_COR_SEV = { critica: '#DC2626', alta: '#F97316', media: '#D97706', baixa: '#059669' }
const MON_COR_TIPO = { desmatamento: '#166534', degradacao: '#92400E' }
const MON_COR_FONTE = { FIRMS: '#7c3aed', BDQUEIMADAS: '#ea580c' }
const MON_ROT_SEV = { critica: 'Crítica', alta: 'Alta', media: 'Média', baixa: 'Baixa' }
const MON_ROT_TIPO = { desmatamento: 'Desmatamento', degradacao: 'Degradação' }
const MON_ROT_FONTE = { FIRMS: 'FIRMS (NASA)', BDQUEIMADAS: 'BDQueimadas (INPE)', DETER: 'DETER (INPE)' }
const MON_ATUALIZA_MS = 5 * 60 * 1000

const _mon = {
  alertas: [], focos: [], coletas: null, erro: null,
  alOn: false, foOn: false, diasAl: 30, diasFo: 3,   // DETER sai com ~10 dias de atraso no INPE
  layerAl: null, layerFo: null, rendFo: null,
  em: null, timer: null, relogio: null, carregando: false,
}

const _monEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const _monN = (v, c = 0) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _monDataHora = v => v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
const _monData = v => { if (!v) return '—'; const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : _monDataHora(v) }
const _monDiasDesde = v => v ? Math.floor((Date.now() - new Date(v).getTime()) / 86400000) : null

// ── API (via Edge Function siguc-dados) ──────────────────────────────────
async function monApi(rota, { params, corpo } = {}) {
  const { data: { session } } = await db.auth.getSession()
  const qs = params ? '?' + new URLSearchParams(params).toString() : ''
  const r = await fetch(SUPABASE_URL + '/functions/v1/siguc-dados' + rota + qs, {
    method: corpo ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + (session?.access_token || ''), apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(40000),
  })
  let j = null
  try { j = await r.json() } catch (e) {}
  if (!r.ok) throw new Error(j?.erro || 'SIGUC respondeu ' + r.status)
  return j?.dados
}

// ── Painel ───────────────────────────────────────────────────────────────
function monPainelHTML() {
  const chk = (attr, v, rot, cor) => `<label class="mon-chk"><input type="checkbox" ${attr}="${v}" checked onchange="monRedesenhar()"><span class="mon-pt" style="background:${cor}"></span>${rot}</label>`
  return `
  <div class="mon-sec">
    <label class="mon-liga"><input type="checkbox" id="mon-al" onchange="monLigar('al', this.checked)"> <b>Alertas de desmatamento (DETER)</b></label>
    <div class="mon-lin">Últimos <select id="mon-al-dias" onchange="monDias('al', this.value)">${[7, 15, 30, 90].map(d => `<option value="${d}"${d === 30 ? ' selected' : ''}>${d} dias</option>`).join('')}</select> <span class="mon-nota">pela data da imagem; o INPE publica com cerca de 10 dias de atraso</span></div>
    <div class="mon-filtros" aria-label="Severidade">${Object.keys(MON_ROT_SEV).map(k => chk('data-mon-sev', k, MON_ROT_SEV[k], MON_COR_SEV[k])).join('')}</div>
    <div class="mon-filtros" aria-label="Tipo">${Object.keys(MON_ROT_TIPO).map(k => chk('data-mon-tipo', k, MON_ROT_TIPO[k], MON_COR_TIPO[k])).join('')}</div>
  </div>
  <div class="mon-sec">
    <label class="mon-liga"><input type="checkbox" id="mon-fo" onchange="monLigar('fo', this.checked)"> <b>Focos de calor</b></label>
    <div class="mon-lin">Últimos <select id="mon-fo-dias" onchange="monDias('fo', this.value)">${[1, 3, 7].map(d => `<option value="${d}"${d === 3 ? ' selected' : ''}>${d === 1 ? '1 dia' : d + ' dias'}</option>`).join('')}</select></div>
    <div class="mon-filtros" aria-label="Fonte">${Object.keys(MON_COR_FONTE).map(k => chk('data-mon-fonte', k, MON_ROT_FONTE[k], MON_COR_FONTE[k])).join('')}</div>
  </div>
  <div class="mon-sec" role="radiogroup" aria-label="Localização">
    <span class="mon-rot">Onde</span>
    ${[['todos', 'Todo o Acre'], ['dentro', 'Só dentro de UC'], ['fora', 'Só fora de UC']].map(([v, r]) => `<label class="mon-chk"><input type="radio" name="mon-loc" value="${v}"${v === 'todos' ? ' checked' : ''} onchange="monRedesenhar()">${r}</label>`).join('')}
  </div>
  <div id="mon-resumo" class="mon-resumo" aria-live="polite"></div>
  <div class="mon-rod">
    <span id="mon-status" class="mon-status"></span>
    <button type="button" class="btn btn-outline mon-btn" onclick="monAtualizar(true)">Atualizar</button>
    <button type="button" class="btn btn-outline mon-btn" onclick="typeof tlAbrir === 'function' && tlAbrir()">Linha do tempo</button>
  </div>
  <div id="mon-coletas" class="mon-coletas"></div>`
}

function monLigarPainel() {
  const a = document.getElementById('mon-al'), f = document.getElementById('mon-fo')
  if (a) a.checked = _mon.alOn
  if (f) f.checked = _mon.foOn
  _monResumo(); _monStatus(); _monColetasHTML()
  if (!_mon.coletas) monApi('/v1/coletas').then(c => { _mon.coletas = c; _monColetasHTML() }).catch(e => { _mon.erro = e.message; _monStatus() })
}

async function monLigar(qual, on) {
  if (qual === 'al') _mon.alOn = on; else _mon.foOn = on
  if (on) await monAtualizar(false, qual)
  monRedesenhar()
  _monAgendar()
}

function monDias(qual, v) {
  if (qual === 'al') _mon.diasAl = Number(v); else _mon.diasFo = Number(v)
  if ((qual === 'al' && _mon.alOn) || (qual === 'fo' && _mon.foOn)) monAtualizar(true, qual)
}

// Busca no SIGUC (as ligadas, ou só `qual`) e redesenha
async function monAtualizar(forcar, qual) {
  if (_mon.carregando) return
  _mon.carregando = true; _monStatus('Buscando no SIGUC…')
  try {
    const tarefas = []
    if ((qual ? qual === 'al' : _mon.alOn)) tarefas.push(monApi('/v1/alertas', { params: { dias: _mon.diasAl } }).then(d => { _mon.alertas = d || [] }))
    if ((qual ? qual === 'fo' : _mon.foOn)) tarefas.push(monApi('/v1/focos', { params: { dias: _mon.diasFo } }).then(d => { _mon.focos = d || [] }))
    if (forcar || !_mon.coletas) tarefas.push(monApi('/v1/coletas').then(c => { _mon.coletas = c }).catch(() => {}))
    await Promise.all(tarefas)
    _mon.erro = null; _mon.em = Date.now()
  } catch (e) {
    _mon.erro = e.message
  } finally {
    _mon.carregando = false
  }
  monRedesenhar(); _monColetasHTML()
}

// Atualização automática a cada 5 min, só com camada ligada e aba visível
function _monAgendar() {
  clearInterval(_mon.timer); clearInterval(_mon.relogio)
  if (!_mon.alOn && !_mon.foOn) { _monStatus(); return }
  _mon.timer = setInterval(() => { if (!document.hidden) monAtualizar(false) }, MON_ATUALIZA_MS)
  _mon.relogio = setInterval(() => _monStatus(), 30000)
}

function _monStatus(txt) {
  const el = document.getElementById('mon-status'); if (!el) return
  if (txt) { el.textContent = txt; el.className = 'mon-status'; return }
  if (_mon.erro) { el.textContent = 'Não foi possível ler do SIGUC: ' + _mon.erro; el.className = 'mon-status mon-erro'; return }
  if (!_mon.em) { el.textContent = 'Dados do SIGUC (DETER/INPE, FIRMS/NASA, BDQueimadas/INPE).'; el.className = 'mon-status'; return }
  const min = Math.round((Date.now() - _mon.em) / 60000)
  el.textContent = `Atualizado ${min < 1 ? 'agora' : `há ${min} min`}${_mon.alOn || _mon.foOn ? ' · atualiza sozinho a cada 5 min' : ''}`
  el.className = 'mon-status'
}

function _monColetasHTML() {
  const el = document.getElementById('mon-coletas'); if (!el) return
  const c = _mon.coletas; if (!c) { el.innerHTML = ''; return }
  const it = []
  const linha = (rot, v, limite) => {
    const d = _monDiasDesde(v)
    const velho = d != null && d > limite
    it.push(`<li><span>${rot}</span><span class="${velho ? 'mon-velho' : ''}">${v ? _monDataHora(v) : 'sem registro'}${velho ? ` · há ${d} dias` : ''}</span></li>`)
  }
  linha('DETER', c.alertas?.DETER, 15)
  linha('FIRMS', c.focos?.FIRMS, 3)
  linha('BDQueimadas', c.focos?.BDQUEIMADAS, 3)
  const avisoDeter = _monDiasDesde(c.alertas?.DETER) > 15
    ? `<p class="mon-velho">Nenhum alerta DETER novo desde ${_monData(c.alertas.DETER)}. Pode ser falta de alerta (nuvens, entressafra) ou coleta parada no SIGUC.</p>` : ''
  el.innerHTML = `<details><summary>Última coleta de cada fonte (no SIGUC)</summary><ul>${it.join('')}</ul>${avisoDeter}</details>`
}

// ── Filtros (definição única do que está no mapa) ────────────────────────
function _monMarcados(attr) { return new Set([...document.querySelectorAll(`[${attr}]`)].filter(c => c.checked).map(c => c.getAttribute(attr))) }
function _monLoc() { return document.querySelector('input[name="mon-loc"]:checked')?.value || 'todos' }
function _monPassaLoc(item, loc) { return loc === 'todos' || (loc === 'dentro' ? !!item.uc_nome : !item.uc_nome) }

function _monAlertasVisiveis() {
  if (!_mon.alOn) return []
  const sev = _monMarcados('data-mon-sev'), tipo = _monMarcados('data-mon-tipo'), loc = _monLoc()
  return _mon.alertas.filter(a => sev.has(a.severidade) && tipo.has(a.tipo) && _monPassaLoc(a, loc) && a.lat && a.lng)
}
function _monFocosVisiveis() {
  if (!_mon.foOn) return []
  const fonte = _monMarcados('data-mon-fonte'), loc = _monLoc()
  return _mon.focos.filter(f => fonte.has(f.fonte) && _monPassaLoc(f, loc) && f.lat && f.lon)
}

// ── Desenho ──────────────────────────────────────────────────────────────
function _monPane() {
  if (!mapaL.getPane('monPane')) { mapaL.createPane('monPane'); mapaL.getPane('monPane').style.zIndex = 470 }
}

function monRedesenhar() {
  if (typeof mapaL === 'undefined' || !mapaL) return
  _monPane()
  if (_mon.layerAl) { mapaL.removeLayer(_mon.layerAl); _mon.layerAl = null }
  if (_mon.layerFo) { mapaL.removeLayer(_mon.layerFo); _mon.layerFo = null }
  if (typeof tlAberta === 'function' && tlAberta()) { _monResumo(); return }   // a linha do tempo assume o mapa

  const al = _monAlertasVisiveis(), fo = _monFocosVisiveis()
  if (al.length) {
    _mon.layerAl = L.layerGroup()
    al.forEach(a => {
      const cor = MON_COR_SEV[a.severidade] || '#6b7280'
      if (a.poligono) L.geoJSON(a.poligono, { pane: 'monPane', style: { color: cor, weight: 2, fillColor: cor, fillOpacity: 0.25 }, interactive: false }).addTo(_mon.layerAl)
      L.marker([a.lat, a.lng], { pane: 'monPane', icon: _monIconeAlerta(a), title: `${MON_ROT_TIPO[a.tipo] || a.tipo} · ${MON_ROT_SEV[a.severidade] || a.severidade}` })
        .bindPopup(() => _monPopupAlerta(a), { maxWidth: 280 }).addTo(_mon.layerAl)
    })
    _mon.layerAl.addTo(mapaL)
  }
  if (fo.length) {
    if (!_mon.rendFo) _mon.rendFo = L.canvas({ pane: 'monPane' })
    _mon.layerFo = L.layerGroup(fo.map(f => L.circleMarker([f.lat, f.lon], {
      pane: 'monPane', renderer: _mon.rendFo, radius: 5, color: '#fff', weight: 1.2,
      fillColor: MON_COR_FONTE[f.fonte] || '#ea580c', fillOpacity: 0.95,
    }).bindPopup(() => _monPopupFoco(f), { maxWidth: 260 }))).addTo(mapaL)
  }
  const ba = document.getElementById('mon-count-badge')
  if (ba) { const n = al.length + fo.length; ba.textContent = n; ba.style.display = (_mon.alOn || _mon.foOn) ? '' : 'none' }
  _monResumo(); _monStatus()
  if (typeof _atualizarLegendaMapa === 'function') _atualizarLegendaMapa()
}

function _monIconeAlerta(a) {
  const cor = MON_COR_SEV[a.severidade] || '#6b7280'
  return L.divIcon({ className: '', iconSize: [18, 18], iconAnchor: [9, 9],
    html: `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="2" y="2" width="14" height="14" rx="3" transform="rotate(45 9 9)" fill="${cor}" stroke="#fff" stroke-width="1.6"/></svg>` })
}

function _monLinha(r, v) { return v == null || v === '' ? '' : `<div class="cp-row"><strong>${r}</strong><span>${v}</span></div>` }

function _monPopupAlerta(a) {
  return `<div class="camada-popup">
    <div class="cp-header" style="background:${MON_COR_TIPO[a.tipo] || '#374151'}">${_monEsc(MON_ROT_TIPO[a.tipo] || a.tipo)} · ${_monEsc(MON_ROT_SEV[a.severidade] || a.severidade)}</div>
    <div class="cp-layer">
      ${_monLinha('UC', _monEsc(a.uc_nome || 'Fora de UC'))}
      ${_monLinha('Município', _monEsc(a.municipio))}
      ${_monLinha('Fonte', _monEsc(MON_ROT_FONTE[a.fonte] || a.fonte))}
      ${_monLinha('Data do evento', _monData(a.data_referencia))}
      ${a.area_ha ? _monLinha('Área', _monN(a.area_ha, 2) + ' ha') : ''}
      ${_monLinha('Coordenadas', `${Number(a.lat).toFixed(5)}, ${Number(a.lng).toFixed(5)}`)}
      <button type="button" class="btn btn-primary mon-pop-btn" onclick="monAnalisar('${_monEsc(a.id)}')">Analisar o alerta</button>
    </div></div>`
}

function _monPopupFoco(f) {
  return `<div class="camada-popup">
    <div class="cp-header" style="background:${MON_COR_FONTE[f.fonte] || '#ea580c'}">Foco de calor</div>
    <div class="cp-layer">
      ${_monLinha('Data e hora', _monDataHora(f.data_hora) + ' (Acre)')}
      ${_monLinha('Fonte', _monEsc(MON_ROT_FONTE[f.fonte] || f.fonte))}
      ${_monLinha('Satélite', _monEsc(f.satelite))}
      ${f.frp != null ? _monLinha('Potência radiativa (FRP)', _monN(f.frp, 1) + ' MW') : ''}
      ${_monLinha('Confiança', _monEsc(f.confianca))}
      ${_monLinha('UC', _monEsc(f.uc_nome || 'Fora de UC'))}
      ${_monLinha('Município', _monEsc(f.municipio))}
    </div></div>`
}

// ── Resumo (conta só o que está no mapa) ─────────────────────────────────
function _monResumo() {
  const el = document.getElementById('mon-resumo'); if (!el) return
  if (!_mon.alOn && !_mon.foOn) { el.innerHTML = '<p class="mon-vazio">Ligue os alertas ou os focos para ver o resumo.</p>'; return }
  const al = _monAlertasVisiveis(), fo = _monFocosVisiveis()
  const ha = al.reduce((s, a) => s + (Number(a.area_ha) || 0), 0)
  const dentroAl = al.filter(a => a.uc_nome).length, dentroFo = fo.filter(f => f.uc_nome).length
  const porUC = {}
  al.forEach(a => { if (a.uc_nome) (porUC[a.uc_nome] ||= { al: 0, fo: 0 }).al++ })
  fo.forEach(f => { if (f.uc_nome) (porUC[f.uc_nome] ||= { al: 0, fo: 0 }).fo++ })
  const top = Object.entries(porUC).sort((x, y) => (y[1].al + y[1].fo) - (x[1].al + x[1].fo)).slice(0, 5)
  const porTipo = Object.keys(MON_ROT_TIPO).map(t => [MON_ROT_TIPO[t], al.filter(a => a.tipo === t).length]).filter(x => x[1])
  const porFonte = Object.keys(MON_COR_FONTE).map(k => [MON_ROT_FONTE[k], fo.filter(f => f.fonte === k).length]).filter(x => x[1])
  const num = (v, r) => `<div class="mon-num"><b>${v}</b><span>${r}</span></div>`
  el.innerHTML = `
    <div class="mon-nums">
      ${_mon.alOn ? num(_monN(al.length), `alertas · ${_monN(ha, 1)} ha`) : ''}
      ${_mon.foOn ? num(_monN(fo.length), 'focos de calor') : ''}
      ${num(_monN(dentroAl + dentroFo), 'dentro de UC')}
      ${num(_monN(al.length + fo.length - dentroAl - dentroFo), 'fora de UC')}
    </div>
    ${porTipo.length || porFonte.length ? `<div class="mon-lista">${[...porTipo, ...porFonte].map(([r, n]) => `<span>${_monEsc(r)} <b>${_monN(n)}</b></span>`).join('')}</div>` : ''}
    ${top.length ? `<div class="mon-rot">UCs mais atingidas</div><ol class="mon-top">${top.map(([n, v]) => `<li><span>${_monEsc(n)}</span><span>${v.al ? v.al + ' alerta(s)' : ''}${v.al && v.fo ? ' · ' : ''}${v.fo ? v.fo + ' foco(s)' : ''}</span></li>`).join('')}</ol>` : ''}
    ${!al.length && !fo.length && !_mon.carregando ? `<p class="mon-vazio">Nada no período e nos filtros escolhidos.</p>` : ''}`
}

function monItensLegenda() {
  const it = []
  if (_mon.layerAl) Object.keys(MON_COR_SEV).forEach(k => { if (_monAlertasVisiveis().some(a => a.severidade === k)) it.push({ simbolo: 'circle', cor: MON_COR_SEV[k], label: `Alerta DETER — ${MON_ROT_SEV[k].toLowerCase()}` }) })
  if (_mon.layerFo) Object.keys(MON_COR_FONTE).forEach(k => { if (_monFocosVisiveis().some(f => f.fonte === k)) it.push({ simbolo: 'circle', cor: MON_COR_FONTE[k], label: `Foco de calor — ${MON_ROT_FONTE[k]}` }) })
  return it
}

// ── Análise de um alerta (PRODES, focos, enquadramento legal) ────────────
async function monAnalisar(id) {
  const a = _mon.alertas.find(x => String(x.id) === String(id)); if (!a) return
  try { mapaL.closePopup() } catch (e) {}
  document.getElementById('mon-analise')?.remove()
  const el = document.createElement('div')
  el.id = 'mon-analise'; el.className = 'modal-overlay car-ov'; el.style.display = 'flex'
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'mon-an-tit')
  el.innerHTML = `<div class="car-prog-caixa mon-an">
    <div class="mon-an-cab"><h3 id="mon-an-tit">${_monEsc(MON_ROT_TIPO[a.tipo] || a.tipo)} · ${_monEsc(MON_ROT_SEV[a.severidade] || a.severidade)}</h3>
      <button type="button" class="btn btn-outline btn-close car-btn-txt" onclick="document.getElementById('mon-analise').remove()" aria-label="Fechar">Fechar</button></div>
    <p>${_monEsc(a.uc_nome || 'Fora de UC')} · ${_monEsc(a.municipio || '')} · evento em ${_monData(a.data_referencia)}${a.area_ha ? ` · ${_monN(a.area_ha, 2)} ha` : ''}</p>
    <div class="mon-abas" role="tablist">${[['prodes', 'PRODES no entorno'], ['focos', 'Focos de calor'], ['legal', 'Enquadramento']].map(([k, r], i) => `<button type="button" role="tab" data-mon-aba="${k}" aria-selected="${i === 0}">${r}</button>`).join('')}</div>
    <div id="mon-an-corpo" class="mon-an-corpo" role="tabpanel">Consultando PRODES e focos…</div></div>`
  document.body.appendChild(el)
  el.querySelector('[data-mon-aba]').focus()

  const area = _monAreaAnalise(a)
  const dados = { prodes: null, focosAno: null, focosPerto: null }
  const desenhar = aba => {
    el.querySelectorAll('[data-mon-aba]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.monAba === aba)))
    const c = document.getElementById('mon-an-corpo'); if (!c) return
    c.innerHTML = aba === 'prodes' ? _monAnProdes(dados.prodes) : aba === 'focos' ? _monAnFocos(dados) : _monAnLegal(a, dados.prodes)
  }
  let aba = 'prodes'
  el.addEventListener('click', e => { const b = e.target.closest('[data-mon-aba]'); if (b) { aba = b.dataset.monAba; desenhar(aba) } })
  const [pr, fa] = await Promise.allSettled([
    typeof _fetchProdesCAR === 'function' ? _fetchProdesCAR(area) : Promise.resolve({ erro: 'PRODES indisponível nesta tela' }),
    monApi('/v1/focos-poligono', { corpo: { geojson: area.geometry } }),
  ])
  dados.prodes = pr.status === 'fulfilled' ? pr.value : { erro: pr.reason?.message || 'falha' }
  dados.focosAno = fa.status === 'fulfilled' ? fa.value : { erro: fa.reason?.message || 'falha' }
  try { dados.focosPerto = (_mon.focos || []).filter(f => turf.booleanPointInPolygon([f.lon, f.lat], area)) } catch (e) { dados.focosPerto = [] }
  if (document.getElementById('mon-analise') === el) desenhar(aba)
}

// Área analisada = polígono do alerta + 1 km (sem polígono, raio de 1 km no ponto)
function _monAreaAnalise(a) {
  try {
    const base = a.poligono ? { type: 'Feature', properties: {}, geometry: a.poligono } : turf.point([a.lng, a.lat])
    return turf.buffer(base, 1, { units: 'kilometers' })
  } catch (e) { return turf.buffer(turf.point([a.lng, a.lat]), 1, { units: 'kilometers' }) }
}

function _monAnProdes(d) {
  if (!d) return 'Consultando…'
  if (d.erro) return `<p class="mon-velho">PRODES não consultado: ${_monEsc(d.erro)}. A falta do dado não significa ausência de desmatamento.</p>`
  if (!(d.totalGeral > 0.01)) return '<p>O PRODES não registra desmatamento no polígono do alerta e num raio de 1 km.</p>'
  const mx = Math.max(...d.anosAnual.map(x => d.anual.porAno[x]), 0.01)
  return `<p>No polígono do alerta e num raio de 1 km: <b>${_monN(d.totalGeral, 1)} ha</b> desmatados (${_monN(d.historico.totalHa, 1)} ha até 2007 e ${_monN(d.anual.totalHa, 1)} ha de 2008 em diante).</p>
    ${d.anosAnual.length ? `<table class="mon-tab"><tbody>${d.anosAnual.map(x => `<tr><td>${x}</td><td><span class="mon-barra" style="width:${(d.anual.porAno[x] / mx * 100).toFixed(1)}%"></span></td><td>${_monN(d.anual.porAno[x], 1)} ha</td></tr>`).join('')}</tbody></table>` : ''}`
}

function _monAnFocos(d) {
  if (!d.focosAno) return 'Consultando…'
  const perto = d.focosPerto || []
  let h = `<p>${perto.length ? `<b>${perto.length}</b> foco(s) de calor dos últimos ${_mon.diasFo} dia(s) no polígono e a 1 km.` : `Nenhum foco dos últimos ${_mon.diasFo} dia(s) no polígono e a 1 km${_mon.foOn ? '' : ' (ligue os focos para conferir os recentes)'}.`}</p>`
  if (d.focosAno.erro) return h + `<p class="mon-velho">Série anual não consultada: ${_monEsc(d.focosAno.erro)}</p>`
  if (!d.focosAno.length) return h + '<p>Sem focos na série anual (temporada de fogo, 2001 em diante) nesta área.</p>'
  const mx = Math.max(...d.focosAno.map(x => x.focos), 1)
  return h + `<div class="mon-rot">Focos por ano na área (temporada de fogo, 1º/jul a 4/nov)</div>
    <table class="mon-tab"><tbody>${d.focosAno.map(x => `<tr><td>${x.ano}</td><td><span class="mon-barra mon-barra-fogo" style="width:${(x.focos / mx * 100).toFixed(1)}%"></span></td><td>${_monN(x.focos)}</td></tr>`).join('')}</tbody></table>`
}

function _monAnLegal(a, prodes) {
  const itens = []
  if (a.uc_nome) {
    itens.push(['Ocorrência dentro de Unidade de Conservação', 'Atividade em desacordo com os objetivos, o plano de manejo e o regulamento da UC é proibida (Lei 9.985/2000, art. 28). Em APA, a supressão depende de autorização e do zoneamento da unidade.'])
    if (a.tipo === 'desmatamento') itens.push(['Desmatamento em UC', 'Dano a Unidade de Conservação (Lei 9.605/1998, art. 40) e destruição de floresta nativa (art. 50). Comunicar a gestão da UC, a fiscalização e o Ministério Público.'])
    if (a.tipo === 'degradacao') itens.push(['Degradação em UC', 'Verificar a extensão e a causa; dano a UC (Lei 9.605/1998, art. 40).'])
  } else if (a.tipo === 'desmatamento') {
    const so2007 = prodes && !prodes.erro && prodes.historico?.totalHa > 0 && !(prodes.anual?.totalHa > 0)
    itens.push(so2007
      ? ['Provável área já aberta antes de 2008', 'O PRODES só registra desmatamento até 2007 no local. Área rural consolidada tem regras próprias (Código Florestal, Lei 12.651/2012, arts. 61-A e 67). Conferir o CAR e o PRA.']
      : ['Desmatamento fora de UC: conferir a autorização', 'Supressão de vegetação nativa exige autorização do órgão ambiental (Código Florestal, art. 26). Conferir no SINAFLOR se há ASV para a área.'])
  } else if (a.tipo === 'degradacao') {
    itens.push(['Degradação de vegetação nativa', 'Verificar a extensão e a forma de recuperação (Lei 9.605/1998, art. 50; Código Florestal).'])
  }
  const prio = { critica: 'Ação imediata: acionar a fiscalização.', alta: 'Alta prioridade: responder em 24 horas.', media: 'Monitorar e verificar em campo.', baixa: 'Registro preventivo: monitorar.' }[a.severidade] || 'Verificar.'
  return `<p><b>${prio}</b></p>${itens.map(([t, d]) => `<div class="mon-item"><b>${t}</b><p>${d}</p></div>`).join('')}
    <p class="mon-nota">Análise automática e orientativa, com base no tipo, na severidade, na UC e no PRODES. Para fins legais, consultar a assessoria jurídica da SEMA/AC.</p>`
}
