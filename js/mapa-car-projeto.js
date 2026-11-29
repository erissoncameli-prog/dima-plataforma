// ── DIMA · Mapa Interativo — CAR analisado pelo projeto (atividade 1.5.5) ──
// Plataforma Inteligente de Gestão de Projetos · © 2025–2026 Erisson Cameli Santiago
//
// Camada própria (catálogo 'car:projeto') com os imóveis do CAR que os produtos do
// projeto trabalharam, e a aba "Projeto" do painel do imóvel (vale para qualquer CAR
// clicado no mapa). Os dados vêm de fn_car_analises_mapa (tabela car_analises, módulo
// Mapa); o desenho do imóvel vem do SICAR pelo código (carBuscarPorCodigos), nada de
// shapefile. Nome e CPF do titular nunca passam por aqui.
//
// Cor do imóvel = situação MAIS RECENTE da análise individual (o último produto aprovado
// que o analisou): RAT emitido, notificado, cancelamento, analisado (encaminhamento na
// planilha do consultor). Imóvel só priorizado/levantado/acompanhado/em restauração
// aparece com contorno tracejado quando "Outros trabalhos" está marcado.

const CPJ_SIT = {
  rat:          { cor: '#15803d', rotulo: 'RAT emitido (análise concluída)' },
  notificacao:  { cor: '#d97706', rotulo: 'Notificado (pendência a resolver)' },
  cancelamento: { cor: '#6b7280', rotulo: 'Indicado para cancelamento' },
  analisado:    { cor: '#2563eb', rotulo: 'Analisado (encaminhamento na planilha)' },
  outro:        { cor: '#7c3aed', rotulo: 'Outros trabalhos (priorização, levantamento, restauração)' },
}
const CPJ_TIPO = {
  analise: 'Análise do CAR', priorizacao: 'Priorização', levantamento: 'Levantamento cadastral',
  acompanhamento: 'Acompanhamento do processo', restauracao: 'Restauração (SAF)',
}
const CPJ_RES = { rat: 'RAT emitido', notificacao: 'Notificação de pendência', cancelamento: 'Cancelamento', analisado: 'Analisado' }

let _cpjLinhas = null          // linhas de fn_car_analises_mapa()
let _cpjPorCod = new Map()     // cod → linhas (todas as entregas)
let _cpjCacheCod = new Map()   // cod → linhas (consulta de um imóvel só, para a aba)
let _cpjGeo = new Map()        // cod → feature do SICAR
let _cpjLayer = null
let _cpjAtivo = false
let _cpjCarregando = null
let _cpjSel = null             // camada Leaflet selecionada
const _cpjFiltro = { sit: new Set(['rat', 'notificacao', 'cancelamento', 'analisado']), contrato: '' }

function cpjLigado() { return _cpjAtivo && !!_cpjLayer && typeof mapaL !== 'undefined' && mapaL.hasLayer(_cpjLayer) }

const _cpjNum = (v, d = 2) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d })
const _cpjData = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—'
const _cpjProd = r => `Produto ${r.produto_numero} · contrato ${r.contrato_numero}`

// Situação do imóvel = resultado da análise mais recente; no mesmo dia, o resultado mais
// conclusivo (RAT > cancelamento > notificação > analisado sem detalhe); sem análise, "outro".
const CPJ_PESO = { rat: 3, cancelamento: 2, notificacao: 1, analisado: 0 }
function cpjSituacao(linhas) {
  const an = (linhas || []).filter(r => r.tipo === 'analise')
  if (!an.length) return 'outro'
  const chave = r => (r.data_aprovacao || '') + ':' + (CPJ_PESO[r.resultado] ?? 0)
  const ult = an.reduce((a, b) => (chave(b) > chave(a) ? b : a))
  return ult.resultado || 'analisado'
}

function _cpjStatus(txt, tipo) {
  const el = document.getElementById('cpj-status')
  if (!el) return
  el.style.display = txt ? 'block' : 'none'
  el.className = 'cpj-status' + (tipo ? ' cpj-status-' + tipo : '')
  el.textContent = txt || ''
}

async function _cpjCarregarLinhas() {
  if (_cpjLinhas) return _cpjLinhas
  const { data, error } = await db.rpc('fn_car_analises_mapa')
  if (error) throw new Error(error.message.replace(/^[A-Z_]+:\s*/, ''))
  _cpjLinhas = data || []
  _cpjPorCod = new Map()
  for (const r of _cpjLinhas) {
    if (!_cpjPorCod.has(r.cod_imovel)) _cpjPorCod.set(r.cod_imovel, [])
    _cpjPorCod.get(r.cod_imovel).push(r)
  }
  _cpjPopularContratos()
  return _cpjLinhas
}

function _cpjPopularContratos() {
  const sel = document.getElementById('cpj-contrato')
  if (!sel || !_cpjLinhas) return
  const m = new Map()
  for (const r of _cpjLinhas) m.set(r.contrato_numero, (m.get(r.contrato_numero) || new Set()).add(r.cod_imovel))
  sel.innerHTML = '<option value="">Todos os contratos</option>' + [...m.keys()].sort()
    .map(c => `<option value="${esc(c)}">${esc(c)} (${m.get(c).size} imóveis)</option>`).join('')
  sel.value = _cpjFiltro.contrato
}

// Códigos que passam no filtro
function _cpjCodigosVisiveis() {
  const out = []
  for (const [cod, linhas] of _cpjPorCod) {
    const ls = _cpjFiltro.contrato ? linhas.filter(r => r.contrato_numero === _cpjFiltro.contrato) : linhas
    if (!ls.length) continue
    if (!_cpjFiltro.sit.has(cpjSituacao(ls))) continue
    out.push(cod)
  }
  return out
}

function _cpjEstilo(f, sel) {
  const sit = f.properties?._cpj_sit || 'outro'
  const cor = (CPJ_SIT[sit] || CPJ_SIT.outro).cor
  return { color: sel ? '#111827' : cor, weight: sel ? 3 : 2, opacity: 1, fillColor: cor,
           fillOpacity: sit === 'outro' ? 0.08 : 0.28, dashArray: sit === 'outro' ? '5 4' : null }
}

async function _cpjBuscarGeometrias(codigos) {
  const faltam = codigos.filter(c => !_cpjGeo.has(c))
  if (!faltam.length) return
  for (let i = 0; i < faltam.length; i += 120) {
    _cpjStatus(`Buscando o desenho dos imóveis no SICAR… ${Math.min(i + 120, faltam.length)} de ${faltam.length}`)
    const feats = await carBuscarPorCodigos(faltam.slice(i, i + 120))
    for (const f of feats) { const c = f.properties?.cod_imovel; if (c) _cpjGeo.set(String(c).toUpperCase(), f) }
  }
  for (const c of faltam) if (!_cpjGeo.has(c)) _cpjGeo.set(c, null)   // não achado no SICAR (cancelado/retificado)
}

function _cpjDesenhar() {
  if (_cpjLayer) mapaL.removeLayer(_cpjLayer)
  _cpjSel = null
  const cods = _cpjCodigosVisiveis()
  const feats = []
  for (const cod of cods) {
    const g = _cpjGeo.get(cod)
    if (!g) continue
    const linhas = _cpjFiltro.contrato ? _cpjPorCod.get(cod).filter(r => r.contrato_numero === _cpjFiltro.contrato) : _cpjPorCod.get(cod)
    feats.push({ ...g, properties: { ...g.properties, cod_imovel: cod, _cpj_sit: cpjSituacao(linhas), _cpj_n: linhas.length } })
  }
  _cpjLayer = L.geoJSON({ type: 'FeatureCollection', features: feats }, {
    pane: 'carPane',
    style: f => _cpjEstilo(f, false),
    onEachFeature: (f, layer) => {
      layer.on('click', e => { L.DomEvent.stopPropagation(e); cpjAbrirImovel(f, layer) })
      layer.on('mouseover', () => { mapaL.getContainer().style.cursor = 'pointer' })
      layer.on('mouseout', () => { mapaL.getContainer().style.cursor = '' })
    },
  })
  if (_cpjAtivo) _cpjLayer.addTo(mapaL)
  _cpjResumo(cods)
  if (typeof MapaCatalogo !== 'undefined') MapaCatalogo.avisar()
}

function _cpjResumo(cods) {
  const el = document.getElementById('cpj-resumo')
  if (!el) return
  const conta = {}
  let semGeo = 0, contados = 0, area = 0
  for (const cod of cods) {
    const ls = _cpjFiltro.contrato ? _cpjPorCod.get(cod).filter(r => r.contrato_numero === _cpjFiltro.contrato) : _cpjPorCod.get(cod)
    const s = cpjSituacao(ls); conta[s] = (conta[s] || 0) + 1
    if (!_cpjGeo.get(cod)) semGeo++
    if (ls.some(r => r.contado)) contados++
    const g = _cpjGeo.get(cod); area += parseFloat(g?.properties?.area) || 0
  }
  const linha = (rot, v, cls) => `<div class="cpj-res-linha"><span${cls ? ` class="${cls}"` : ''}>${rot}</span><strong>${v}</strong></div>`
  el.innerHTML =
    linha('Imóveis no filtro', cods.length.toLocaleString('pt-BR')) +
    ['rat', 'notificacao', 'cancelamento', 'analisado', 'outro'].filter(k => conta[k])
      .map(k => linha(`<i class="cpj-bola" style="background:${CPJ_SIT[k].cor}"></i>${CPJ_SIT[k].rotulo}`, conta[k])).join('') +
    linha('Contam na Matriz (imóveis únicos)', contados.toLocaleString('pt-BR')) +
    (area ? linha('Área declarada no SICAR', _cpjNum(area, 0) + ' ha') : '') +
    (semGeo ? `<div class="cpj-res-nota">${semGeo} imóvel(is) sem desenho no SICAR hoje (código retificado ou cancelado): aparecem na tabela, não no mapa.</div>` : '')
}

// Liga/desliga a camada (chamado pela caixa do painel e pelo catálogo)
async function cpjLigar(on) {
  _cpjAtivo = !!on
  const caixa = document.getElementById('cpj-toggle'); if (caixa) caixa.checked = _cpjAtivo
  const corpo = document.getElementById('cpj-corpo'); if (corpo) corpo.style.display = _cpjAtivo ? 'flex' : 'none'
  if (!_cpjAtivo) { if (_cpjLayer) mapaL.removeLayer(_cpjLayer); _cpjStatus(''); if (typeof MapaCatalogo !== 'undefined') MapaCatalogo.avisar(); return }
  if (_cpjCarregando) return _cpjCarregando
  _cpjCarregando = (async () => {
    try {
      _cpjStatus('Lendo os imóveis registrados nos produtos…')
      await _cpjCarregarLinhas()
      await _cpjBuscarGeometrias([..._cpjPorCod.keys()])
      _cpjStatus('')
      _cpjDesenhar()
    } catch (e) {
      _cpjStatus('Não foi possível carregar: ' + (e.message || e), 'erro')
    } finally { _cpjCarregando = null }
  })()
  return _cpjCarregando
}

function cpjFiltrar() {
  _cpjFiltro.sit = new Set([...document.querySelectorAll('[data-cpj-sit]')].filter(c => c.checked).map(c => c.dataset.cpjSit))
  _cpjFiltro.contrato = document.getElementById('cpj-contrato')?.value || ''
  if (_cpjLinhas) _cpjDesenhar()
}

function cpjEnquadrar() {
  if (!_cpjLayer) return
  const b = _cpjLayer.getBounds()
  if (b.isValid()) mapaL.fitBounds(b, { padding: [30, 30] })
}

function cpjLegenda() {
  if (!cpjLigado()) return []
  return ['rat', 'notificacao', 'cancelamento', 'analisado', 'outro'].filter(k => _cpjFiltro.sit.has(k))
    .map(k => ({ simbolo: 'rect', cor: CPJ_SIT[k].cor, label: 'Projeto — ' + CPJ_SIT[k].rotulo, opacidade: k === 'outro' ? 0.08 : 0.28, dash: k === 'outro' }))
}

// ── Clique num imóvel da camada: abre o painel do CAR na aba "Projeto" ──
function cpjAbrirImovel(f, layer) {
  if (_cpjSel) { try { _cpjSel.setStyle(_cpjEstilo(_cpjSel.feature, false)) } catch (_) {} }
  _cpjSel = layer
  layer.setStyle(_cpjEstilo(f, true)); layer.bringToFront()
  _carDetAba = 'projeto'
  abrirDetalhesCAR(f)
}

// ── Aba "Projeto" do painel do imóvel ──
async function _cpjLinhasDoImovel(cod) {
  if (_cpjPorCod.has(cod)) return _cpjPorCod.get(cod)
  if (_cpjCacheCod.has(cod)) return _cpjCacheCod.get(cod)
  const { data, error } = await db.rpc('fn_car_analises_mapa', { p_cod: cod })
  if (error) throw new Error(error.message.replace(/^[A-Z_]+:\s*/, ''))
  _cpjCacheCod.set(cod, data || [])
  return data || []
}

function cpjHtmlAbaCarregando() {
  return '<div class="cd-carregando"><div class="cd-giro"></div>Procurando os produtos do projeto que trabalharam neste imóvel…</div>'
}

async function cpjRenderAba(f) {
  const bod = document.getElementById('car-det-body')
  const cod = String(f?.properties?.cod_imovel || '').toUpperCase()
  if (!bod) return
  if (!cod) { bod.innerHTML = '<div class="cpj-aba-vazio">Nenhum imóvel selecionado.</div>'; return }
  let linhas
  try { linhas = await _cpjLinhasDoImovel(cod) }
  catch (e) { if (_carAbertoCod === cod && _carDetAba === 'projeto') bod.innerHTML = `<div class="cpj-aba-vazio cpj-erro">Não foi possível consultar: ${esc(e.message)}</div>`; return }
  if (_carAbertoCod !== cod || _carDetAba !== 'projeto') return
  _cpjMarcarAba(linhas.length)
  if (!linhas.length) {
    bod.innerHTML = '<div class="cpj-aba-vazio">Nenhum produto do projeto registrou trabalho neste imóvel.</div>'
    return
  }
  const sit = cpjSituacao(linhas)
  const an = linhas.filter(r => r.tipo === 'analise')
  const contado = an.find(r => r.contado)
  const cab = `
    <div class="cpj-aba-topo">
      <span class="cpj-selo" style="--cpj-cor:${CPJ_SIT[sit].cor}">${esc(CPJ_SIT[sit].rotulo)}</span>
      <div class="cpj-aba-matriz">${an.length
        ? (contado ? `Conta na Matriz pelo ${esc(_cpjProd(contado))}.` : `Conta na Matriz pelo Produto ${an[0].contado_em_produto} · contrato ${esc(an[0].contado_em_contrato || '—')}.`)
        : 'Não conta na Matriz (sem análise individual do CAR).'}</div>
    </div>`
  const cartoes = linhas.slice().sort((a, b) => (b.data_aprovacao || '').localeCompare(a.data_aprovacao || '')).map(r => {
    const nums = [
      r.area_ha != null ? `Área: ${_cpjNum(r.area_ha)} ha` : '',
      r.app_recompor_ha != null ? `APP a recompor: ${_cpjNum(r.app_recompor_ha)} ha` : '',
      r.rl_recompor_ha != null ? `Reserva Legal a recompor: ${_cpjNum(r.rl_recompor_ha)} ha` : '',
    ].filter(Boolean)
    const conta = r.tipo !== 'analise' ? ''
      : r.contado ? '<span class="cpj-conta cpj-conta-sim">Soma na Matriz</span>'
      : `<span class="cpj-conta">Já contado no Produto ${r.contado_em_produto} · contrato ${esc(r.contado_em_contrato || '—')}</span>`
    return `
      <div class="cpj-cartao">
        <div class="cpj-cartao-cab">
          <strong>${esc(_cpjProd(r))}</strong>
          <span class="cpj-data">aprovado em ${_cpjData(r.data_aprovacao)}</span>
        </div>
        ${r.produto_descricao && !/^\s*prod\w*\s*0?\d+\s*$/i.test(r.produto_descricao) ? `<div class="cpj-cartao-desc">${esc(r.produto_descricao)}</div>` : ''}
        <div class="cpj-cartao-linha">
          <span class="cpj-tipo">${esc(CPJ_TIPO[r.tipo] || r.tipo)}</span>
          ${r.resultado ? `<span class="cpj-res" style="color:${(CPJ_SIT[r.resultado] || CPJ_SIT.outro).cor}">${esc(CPJ_RES[r.resultado] || r.resultado)}</span>` : ''}
          ${r.documento ? `<span class="cpj-doc">${esc(r.documento)}</span>` : ''}
        </div>
        ${r.situacao && r.situacao !== CPJ_RES[r.resultado] && r.situacao !== 'Notificação de pendência' ? `<div class="cpj-cartao-txt">${esc(r.situacao)}</div>` : ''}
        ${r.recorte ? `<div class="cpj-cartao-txt cpj-sec">${esc(r.recorte)}</div>` : ''}
        ${nums.length ? `<div class="cpj-cartao-txt">${nums.map(esc).join(' · ')}</div>` : ''}
        ${r.observacao ? `<div class="cpj-cartao-txt cpj-sec">${esc(r.observacao)}</div>` : ''}
        <div class="cpj-cartao-pe">
          ${conta}
          <a class="cpj-link" href="acervo.html?obra=${encodeURIComponent(r.produto_id)}" target="_blank" rel="noopener">Abrir o relatório no Acervo</a>
        </div>
      </div>`
  }).join('')
  bod.innerHTML = cab + cartoes +
    '<div class="cpj-aba-nota">O resultado vem do relatório aprovado de cada produto. A situação atual no SICAR está na aba Dados.</div>'
}

// Marca na aba quantos produtos trabalharam no imóvel
function _cpjMarcarAba(n) {
  const el = document.getElementById('car-tab-projeto-n')
  if (!el) return
  el.textContent = n ? String(n) : ''
  el.style.display = n ? 'inline-flex' : 'none'
}

// Ao abrir qualquer imóvel, já marca a aba se houver trabalho do projeto (sem trocar de aba)
async function cpjAoAbrirImovel(f) {
  const cod = String(f?.properties?.cod_imovel || '').toUpperCase()
  _cpjMarcarAba(0)
  if (!cod) return
  try { const ls = await _cpjLinhasDoImovel(cod); if (_carAbertoCod === cod) _cpjMarcarAba(ls.length) } catch (_) {}
}

// ── Bloco no painel "CAR — Imóveis Rurais" do catálogo ──
function cpjPainelHtml() {
  const sit = k => `<label class="cpj-chk"><input type="checkbox" data-cpj-sit="${k}" ${_cpjFiltro.sit.has(k) ? 'checked' : ''} onchange="cpjFiltrar()"><i class="cpj-bola" style="background:${CPJ_SIT[k].cor}"></i>${esc(CPJ_SIT[k].rotulo)}</label>`
  return `
    <div class="cpj-bloco">
      <label class="cpj-titulo">
        <input type="checkbox" id="cpj-toggle" onchange="cpjLigar(this.checked)">
        <span><strong>Imóveis trabalhados pelo projeto</strong><small>Análises do CAR dos produtos da atividade 1.5.5</small></span>
      </label>
      <div id="cpj-status" class="cpj-status" role="status" style="display:none"></div>
      <div id="cpj-corpo" class="cpj-corpo" style="display:none">
        <div class="cpj-filtros">
          <div class="cpj-filtro-col">
            <div class="cpj-rot">Situação mais recente</div>
            ${['rat', 'notificacao', 'cancelamento', 'analisado', 'outro'].map(sit).join('')}
          </div>
          <div class="cpj-filtro-col">
            <label class="cpj-rot" for="cpj-contrato">Contrato</label>
            <select id="cpj-contrato" onchange="cpjFiltrar()"><option value="">Todos os contratos</option></select>
            <button type="button" class="btn btn-outline cpj-btn" onclick="cpjEnquadrar()">${typeof mpIc === 'function' ? mpIc('alvo') : ''}<span>Enquadrar no mapa</span></button>
          </div>
        </div>
        <div id="cpj-resumo" class="cpj-resumo"></div>
        <div class="cpj-res-nota">Clique num imóvel para ver, na aba Projeto, que produto o analisou, o resultado e o relatório.</div>
      </div>
    </div>`
}
