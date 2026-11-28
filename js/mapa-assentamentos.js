// ── Mapa Interativo — Projetos de Assentamento do INCRA (prefixo pa) ──
// Vindo do Mapa das UCs do SIGUC-AC (js/mapa-assentamentos.js, mesmo autor), adaptado em
// 28/11/2026: aba própria na barra de camadas, controles de estilo no próprio painel (o SIGUC
// usa o bloco "Aparência"), preferência no aparelho (dima_pa_estilo), sem caixa colorida.
// Dado: data/assentamentos_acre.geojson (110 polígonos), gerado no SIGUC por
// scripts/assentamentos_geojson.py a partir do Acervo Fundiário do INCRA (recebido em
// 07/10/2026). Sem dado pessoal. Mudou lá ⇒ copiar o arquivo de novo.
// Regra do SIGUC mantida: as DUAS áreas (do ato de criação e do desenho) aparecem sempre;
// divergência acima de 10% é avisada.
// "Ver CARs deste assentamento" só aparece quando a página tiver carAbrirAssentamento (etapa 4).

const PA_MODALIDADES = {
  PA:  'Projeto de Assentamento',
  PAE: 'Assentamento Agroextrativista',
  PDS: 'Desenvolvimento Sustentável',
  PAF: 'Assentamento Florestal',
  Outro: 'Outra modalidade',
}
const PA_ESTILO_PADRAO = { cor: '#6D28D9', fill: '#8B5CF6', dash: '', peso: '1.5', opacity: '30', nomes: false, mods: null }
const PA_ACRE_HA = 16421980

let _paGeojson = null, _paLayer = null, _paAtivo = false, _paCarregando = null
let _paEstado = (() => {
  try { return { ...PA_ESTILO_PADRAO, ...(JSON.parse(localStorage.getItem('dima_pa_estilo') || 'null') || {}) } }
  catch (e) { return { ...PA_ESTILO_PADRAO } }
})()

function _paEl(id) { return document.getElementById(id) }
function _paNum(v, casas = 0) { return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: casas }) }
function _paData(iso) { if (!iso) return ''; const [a, m, d] = String(iso).split('-'); return d ? `${d}/${m}/${a}` : iso }
function _paEsc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) }

function _paModsAtivas() { return new Set(Array.isArray(_paEstado.mods) ? _paEstado.mods : Object.keys(PA_MODALIDADES)) }

function paFeaturesVisiveis() {
  if (!_paGeojson) return []
  const ok = _paModsAtivas()
  return (_paGeojson.features || []).filter(f => ok.has(f.properties?.modalidade || 'Outro'))
}

function paEstilo() {
  const s = _paEstado
  return { color: s.cor, weight: parseFloat(s.peso) || 1.5, opacity: .95, fillColor: s.fill,
    fillOpacity: (parseFloat(s.opacity) || 0) / 100, dashArray: s.dash || null }
}

function paPopupHTML(p) {
  const linha = (rot, val) => val || val === 0 ? `<div class="cp-row"><strong>${rot}:</strong><span>${val}</span></div>` : ''
  const ato = p.area_ato_ha, poli = p.area_poligono_ha
  const diverge = ato && poli && Math.abs(ato - poli) / ato > 0.1
  return `<div class="camada-popup"><div class="cp-layer">
      <div class="cp-layer-nome">${_paEsc(p.nome_completo || p.nome)}</div>
      ${linha('Modalidade', _paEsc(PA_MODALIDADES[p.modalidade] ? `${p.modalidade} — ${PA_MODALIDADES[p.modalidade]}` : p.modalidade))}
      ${linha('Código SIPRA', _paEsc(p.cd_sipra))}
      ${linha('Município', _paEsc(p.municipio))}
      ${linha('Área no ato', ato ? _paNum(ato) + ' ha' : '')}
      ${linha('Área do desenho', poli ? _paNum(poli) + ' ha' : '')}
      ${diverge ? '<div class="cp-row" style="color:#92400E;font-weight:600"><span>As duas áreas divergem mais de 10%: vale conferir com o INCRA.</span></div>' : ''}
      ${linha('Famílias assentadas', p.familias != null ? _paNum(p.familias) : '')}
      ${linha('Capacidade', p.capacidade != null ? _paNum(p.capacidade) + ' famílias' : '')}
      ${linha('Fase', p.fase_nome ? _paEsc(`${p.fase} — ${p.fase_nome}`) : '')}
      ${linha('Criado em', _paData(p.criado_em))}
      ${linha('Forma de obtenção', _paEsc(p.forma_obtencao))}
      ${linha('Obtido em', _paData(p.obtido_em))}
      <div class="cp-row" style="color:#6b7280;font-size:10px"><span>Fonte: INCRA, Acervo Fundiário (recebido em 07/10/2026)</span></div>
      ${p.cd_sipra && typeof carAbrirAssentamento === 'function'
        ? `<button type="button" class="pa-btn-car" data-pa-car="${_paEsc(p.cd_sipra)}">Ver CARs deste assentamento</button>` : ''}
    </div></div>`
}

function _paTooltip(layer) {
  const p = layer.feature?.properties || {}
  layer.unbindTooltip()
  layer.bindTooltip(p.nome_completo || p.nome || 'Assentamento', { permanent: !!_paEstado.nomes, direction: 'center', className: 'subbacia-label' })
  if (_paEstado.nomes) layer.openTooltip()
}

function paRenderizar() {
  if (typeof mapaL === 'undefined' || !mapaL) return
  if (_paLayer) { mapaL.removeLayer(_paLayer); _paLayer = null }
  if (!_paGeojson || !_paAtivo) return
  _paLayer = L.geoJSON({ type: 'FeatureCollection', features: paFeaturesVisiveis() }, {
    style: paEstilo(),
    onEachFeature: (f, layer) => {
      _paTooltip(layer)
      layer.bindPopup(paPopupHTML(f.properties || {}), { className: 'camada-popup-wrap', maxWidth: 320 })
    },
  })
  _paLayer.addTo(mapaL)
}

async function paCarregar() {
  if (_paGeojson) return _paGeojson
  if (_paCarregando) return _paCarregando
  _paCarregando = (async () => {
    const st = _paEl('pa-stat')
    if (st) st.textContent = 'Carregando…'
    try {
      const r = await fetch('../data/assentamentos_acre.geojson')
      if (!r.ok) throw new Error('HTTP ' + r.status)
      _paGeojson = await r.json()
    } catch (e) {
      if (st) st.textContent = 'Não foi possível carregar os assentamentos: ' + e.message
      _paCarregando = null
      return null
    }
    return _paGeojson
  })()
  return _paCarregando
}

async function togglePA(ativo) {
  _paAtivo = !!ativo
  if (_paAtivo) await paCarregar()
  paRenderizar()
  paAtualizarPainel()
}

function paResumo(feats) {
  feats = feats || paFeaturesVisiveis()
  const area = feats.reduce((s, f) => s + (Number(f.properties?.area_poligono_ha) || 0), 0)
  const familias = feats.reduce((s, f) => s + (Number(f.properties?.familias) || 0), 0)
  return { total: feats.length, area, familias, pct: area / PA_ACRE_HA * 100 }
}

function paAtualizarPainel() {
  const set = (id, prop, v) => { const e = _paEl(id); if (e) e[prop] = v }
  set('pa-toggle', 'checked', _paAtivo)
  set('pa-cor-linha', 'value', _paEstado.cor); set('pa-cor-fill', 'value', _paEstado.fill)
  set('pa-dash', 'value', _paEstado.dash); set('pa-peso', 'value', _paEstado.peso)
  set('pa-opacity', 'value', _paEstado.opacity); set('pa-nomes', 'checked', !!_paEstado.nomes)
  const ov = _paEl('pa-opacity-val'); if (ov) ov.textContent = Math.round(parseFloat(_paEstado.opacity) || 0) + '%'
  const box = _paEl('pa-mods')
  if (box && _paGeojson) {
    const cont = {}
    ;(_paGeojson.features || []).forEach(f => { const m = f.properties?.modalidade || 'Outro'; cont[m] = (cont[m] || 0) + 1 })
    const ok = _paModsAtivas()
    box.innerHTML = Object.keys(PA_MODALIDADES).filter(m => cont[m]).map(m => `
      <label class="pa-mod" title="${_paEsc(PA_MODALIDADES[m])}">
        <input type="checkbox" data-pa-mod="${m}" ${ok.has(m) ? 'checked' : ''} onchange="paFiltrarModalidade()">
        <span class="pa-mod-sigla">${m}</span><span class="pa-mod-nome">${_paEsc(PA_MODALIDADES[m])}</span><span class="pa-mod-n">${cont[m]}</span>
      </label>`).join('')
  }
  const res = _paEl('pa-resumo')
  if (res) {
    if (!_paGeojson) res.style.display = 'none'
    else {
      const r = paResumo()
      set('pa-res-total', 'textContent', _paNum(r.total))
      set('pa-res-area', 'textContent', _paNum(r.area / 1e6, 2))
      set('pa-res-fam', 'textContent', _paNum(r.familias))
      set('pa-res-pct', 'textContent', r.pct.toFixed(1).replace('.', ',') + '%')
      res.style.display = ''
    }
  }
  const st = _paEl('pa-stat')
  if (st && _paGeojson) {
    const n = _paGeojson.features.length, v = paFeaturesVisiveis().length
    st.textContent = v === n ? `${n} assentamentos` : `${v} de ${n} assentamentos no filtro`
  }
  const badge = _paEl('pa-count-badge')
  if (badge) { const v = _paAtivo && _paGeojson ? paFeaturesVisiveis().length : 0; badge.textContent = v; badge.style.display = v ? '' : 'none' }
}

function paFiltrarModalidade() {
  const marcadas = [...document.querySelectorAll('[data-pa-mod]')].filter(e => e.checked).map(e => e.dataset.paMod)
  const presentes = [...document.querySelectorAll('[data-pa-mod]')].map(e => e.dataset.paMod)
  const outras = Object.keys(PA_MODALIDADES).filter(m => !presentes.includes(m))
  _paEstado.mods = marcadas.length === presentes.length ? null : [...marcadas, ...outras]
  _paSalvarEstado()
  paRenderizar()
  paAtualizarPainel()
}

function paAplicarEstilo() {
  const v = id => _paEl(id)?.value
  _paEstado = { ..._paEstado,
    cor: v('pa-cor-linha') || _paEstado.cor, fill: v('pa-cor-fill') || _paEstado.fill,
    dash: v('pa-dash') ?? _paEstado.dash, peso: v('pa-peso') || _paEstado.peso,
    opacity: v('pa-opacity') ?? _paEstado.opacity, nomes: !!_paEl('pa-nomes')?.checked }
  const ov = _paEl('pa-opacity-val'); if (ov) ov.textContent = Math.round(parseFloat(_paEstado.opacity) || 0) + '%'
  _paSalvarEstado()
  if (_paLayer) { _paLayer.setStyle(paEstilo()); _paLayer.eachLayer(_paTooltip) }
}

function paRestaurarEstilo() {
  _paEstado = { ...PA_ESTILO_PADRAO, mods: _paEstado.mods }
  _paSalvarEstado()
  paAtualizarPainel()
  if (_paLayer) { _paLayer.setStyle(paEstilo()); _paLayer.eachLayer(_paTooltip) }
}

function _paSalvarEstado() { try { localStorage.setItem('dima_pa_estilo', JSON.stringify(_paEstado)) } catch (e) { } }

// Itens da legenda do mapa
function paItensLegenda() {
  if (!_paAtivo || !_paLayer) return []
  return [{ simbolo: 'rect', cor: _paEstado.fill, opacidade: (parseFloat(_paEstado.opacity) || 0) / 100, label: 'Projetos de Assentamento (INCRA)' }]
}

function paSecaoHTML() {
  return `
    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:var(--cinza-700)">
      <input type="checkbox" id="pa-toggle" style="accent-color:#6D28D9;width:13px;height:13px;cursor:pointer" onchange="togglePA(this.checked)">
      <strong>Exibir Projetos de Assentamento</strong>
    </label>
    <p style="font-size:11px;color:var(--cinza-500);margin:0">Fonte: INCRA, Acervo Fundiário (assentamentos federais do Acre, recebido em 07/10/2026).</p>
    <div id="pa-resumo" class="pa-resumo" style="display:none">
      <div><b id="pa-res-total">—</b><span>Assentamentos</span></div>
      <div><b id="pa-res-area">—</b><span>Milhões de ha</span></div>
      <div><b id="pa-res-fam">—</b><span>Famílias</span></div>
      <div><b id="pa-res-pct">—</b><span>do Acre</span></div>
    </div>
    <div>
      <div class="uc-secao-titulo">Modalidade</div>
      <div id="pa-mods" class="pa-mods"><span style="font-size:11px;color:var(--cinza-400)">Ligue a camada para ver as modalidades.</span></div>
    </div>
    <details class="pa-aparencia"><summary>Aparência</summary>
      <div class="pa-ap-grade">
        <label>Borda <input type="color" id="pa-cor-linha" value="${_paEsc(_paEstado.cor)}" oninput="paAplicarEstilo()"></label>
        <label>Preenchimento <input type="color" id="pa-cor-fill" value="${_paEsc(_paEstado.fill)}" oninput="paAplicarEstilo()"></label>
        <label>Traço <select id="pa-dash" onchange="paAplicarEstilo()">
          <option value="">Sólido</option><option value="6 4">Tracejado</option><option value="2 4">Pontilhado</option><option value="12 6">Traço longo</option></select></label>
        <label>Espessura <select id="pa-peso" onchange="paAplicarEstilo()">
          <option value="0.8">Fina</option><option value="1.5">Normal</option><option value="2.5">Grossa</option><option value="4">Muito grossa</option></select></label>
        <label class="pa-ap-op">Opacidade <input type="range" min="0" max="100" step="5" id="pa-opacity" value="${_paEsc(_paEstado.opacity)}" class="camada-slider" oninput="paAplicarEstilo()"><span id="pa-opacity-val">${Math.round(parseFloat(_paEstado.opacity) || 0)}%</span></label>
        <label class="pa-ap-nomes"><input type="checkbox" id="pa-nomes" onchange="paAplicarEstilo()"${_paEstado.nomes ? ' checked' : ''}> Exibir nomes dos assentamentos</label>
      </div>
      <button type="button" class="pa-restaurar" onclick="paRestaurarEstilo()">Restaurar padrão</button>
    </details>
    <div id="pa-stat" style="font-size:10px;color:var(--cinza-400);text-align:right"></div>`
}

function paEstilos() {
  if (document.getElementById('pa-estilos')) return
  const st = document.createElement('style')
  st.id = 'pa-estilos'
  st.textContent = `
.pa-resumo{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;}
.pa-resumo div{display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 4px;border:1px solid var(--borda);border-radius:var(--raio);}
.pa-resumo b{font-size:14px;color:var(--cinza-800);font-variant-numeric:tabular-nums;}
.pa-resumo span{font-size:9.5px;color:var(--cinza-500);text-align:center;}
.pa-mods{display:flex;flex-direction:column;gap:3px;padding-top:4px;}
.pa-mod{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--cinza-700);cursor:pointer;min-height:22px;}
.pa-mod input{accent-color:#6D28D9;width:12px;height:12px;}
.pa-mod-sigla{font-weight:700;min-width:30px;}
.pa-mod-nome{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pa-mod-n{font-size:10px;color:var(--cinza-400);}
.pa-aparencia summary{cursor:pointer;font-size:11px;font-weight:600;color:var(--cinza-700);min-height:24px;}
.pa-ap-grade{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px;margin-top:6px;font-size:11px;color:var(--cinza-600);}
.pa-ap-grade label{display:flex;align-items:center;gap:6px;justify-content:space-between;}
.pa-ap-grade select{font-size:11px;min-height:24px;border:1px solid var(--borda);border-radius:5px;background:var(--branco);color:var(--cinza-800);}
.pa-ap-grade input[type=color]{width:30px;height:22px;padding:0;border:1px solid var(--borda);border-radius:4px;background:none;}
.pa-ap-op,.pa-ap-nomes{grid-column:1 / -1;justify-content:flex-start !important;}
.pa-ap-op input{flex:1;}
.pa-restaurar,.pa-btn-car{margin-top:6px;min-height:26px;padding:3px 10px;border:1px solid var(--borda,#cbd5d0);border-radius:6px;background:var(--branco,#fff);color:var(--cinza-800,#1f2937);font:inherit;font-size:11px;font-weight:600;cursor:pointer;}
`
  document.head.appendChild(st)
}

document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-pa-car]')
  if (b && typeof carAbrirAssentamento === 'function') carAbrirAssentamento(b.dataset.paCar)
})
