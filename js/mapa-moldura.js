// ── DIMA · Mapa Interativo — moldura WebGIS (etapa B, docs/mapa/plano-webgis.md) ──
// O mapa ocupa a área inteira; por cima, recolhíveis:
//   • trilho à esquerda (.wg-trilho) com as vistas da gaveta: Catálogo, Camadas ativas,
//     Projeto e Ferramentas (Monitoramento é atalho para o tema no catálogo);
//   • gaveta (.wg-gaveta) com a vista escolhida. O Catálogo reaproveita os painéis de
//     cada tema (#mapa-layerbar, .mlb-tab/.mlb-dropdown): a lista de temas e, ao abrir
//     um, o painel dele com "Voltar";
//   • Camadas ativas = cartões lidos do catálogo único (js/mapa-catalogo.js): mostrar/
//     esconder, opacidade, legenda, enquadrar, configurar, ordem (arrastar ou subir/descer);
//   • busca única no alto (UC, TI, assentamento, município, ponto do projeto, código do CAR,
//     coordenada em graus ou UTM) — só nos dados da plataforma, nada vai a serviço externo;
//   • barra de status embaixo: coordenada do cursor (graus e UTM SIRGAS 2000), escala 1:N
//     que se pode digitar e a data/fonte da imagem.
// Preferências no aparelho (e na conta, por MPF_CHAVES): vista aberta, ordem das camadas.

const WG_VISTAS = {
  catalogo: 'Catálogo de camadas',
  ativas: 'Camadas ativas',
  projeto: 'Projeto',
  ferramentas: 'Ferramentas',
  analise: 'Analisar área',
}
// Tema do catálogo (painel .mlb-dropdown) de cada camada, para "Configurar"
const WG_TEMA = id => id.startsWith('veg:') ? 'veg' : id.startsWith('mon:') || id === 'tempo' ? 'mon'
  : id.startsWith('zee:') ? 'zee' : id.startsWith('mf:') ? 'mf' : id === 'zonas' ? 'uc'
  : id === 'municipios' ? 'mun' : id === 'car:projeto' ? 'car' : ['uc', 'ti', 'car', 'pa'].includes(id) ? id : null
const WG_PROJETO = id => id.startsWith('projeto:') || id.startsWith('cam:')

const _wg = { mapa: null, vista: null, vistos: new Set(), removidos: new Set(), ordem: [], manual: false,
  zOriginal: new Map(), arrastando: null, destaque: null, indice: null, indiceCarga: null, resultados: [], sel: -1 }

const _wgCelular = () => window.matchMedia('(max-width: 768px)').matches
const _wgLer = (k, padrao) => { try { const v = localStorage.getItem(k); return v == null ? padrao : v } catch (e) { return padrao } }
const _wgGravar = (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }
const _wgNorm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const _wgNum = (v, c = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })

const WG_IC = {
  olho: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  olhoFechado: '<path d="m3 3 18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  alca: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  enquadrar: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  ajustes: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  subir: '<path d="m6 15 6-6 6 6"/>',
  descer: '<path d="m6 9 6 6 6-6"/>',
  remover: '<path d="M18 6 6 18M6 6l12 12"/>',
  voltar: '<path d="m15 18-6-6 6-6"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  alvo: '<circle cx="12" cy="12" r="8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  tabela: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10"/>',
  selecao: '<path d="M4 4h4M4 4v4M20 4h-4M20 4v4M4 20h4M4 20v-4M20 20h-4M20 20v-4"/><path d="M9 9h6v6H9z"/>',
  baixar: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  estrela: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
}
const wgIc = n => `<svg class="wg-ic" viewBox="0 0 24 24" aria-hidden="true">${WG_IC[n] || ''}</svg>`

// ── Montagem ────────────────────────────────────────────────────────────
function wgMontar(mapa) {
  _wg.mapa = mapa
  try { _wg.ordem = JSON.parse(_wgLer('dima_mapa_ordem', '[]')) || [] } catch (e) { _wg.ordem = [] }
  _wg.manual = _wg.ordem.length > 0

  document.querySelectorAll('.wg-trilho [data-wg]').forEach(b => b.addEventListener('click', () => {
    const alvo = b.dataset.wg
    if (alvo.startsWith('tema:')) { const t = alvo.slice(5); if (_wg.vista === 'catalogo' && _wgTemaAberto() === t) wgAbrir(null); else wgAbrirTema(t) }
    else wgAlternar(alvo)
  }))
  document.getElementById('wg-cat-filtro')?.addEventListener('input', e => _wgFiltrarCatalogo(e.target.value))

  _wgPrepararPaineis()
  const bar = document.getElementById('mapa-layerbar')
  if (bar) new MutationObserver(_wgPrepararPaineis).observe(bar, { childList: true, subtree: false })

  document.addEventListener('mapa:catalogo', _wgAoMudarCatalogo)
  _wgStatusMontar(mapa)
  _wgBuscaMontar(mapa)
  _wgListaMontar()
  if (typeof wdMontar === 'function') wdMontar(mapa)
  if (typeof wanMontar === 'function') wanMontar()

  const salva = _wgLer('dima_mapa_vista', 'catalogo')
  wgAbrir(_wgCelular() ? null : (salva && WG_VISTAS[salva] ? salva : null), true)
  _wgAoMudarCatalogo()
}

// ── Gaveta e vistas ─────────────────────────────────────────────────────
function wgAbrir(vista, inicial) {
  const cont = document.getElementById('wg'), gav = document.getElementById('wg-gaveta')
  if (!cont || !gav) return
  if (vista && !WG_VISTAS[vista]) vista = 'catalogo'
  _wg.vista = vista || null
  cont.classList.toggle('wg-aberta', !!vista)
  cont.dataset.vista = vista || ''
  gav.hidden = !vista
  gav.querySelectorAll('.wg-vista').forEach(s => { s.hidden = s.dataset.vista !== vista })
  const tit = document.getElementById('wg-gav-tit'); if (tit && vista) tit.textContent = WG_VISTAS[vista]
  document.querySelectorAll('.wg-trilho [data-wg]').forEach(b => {
    const v = b.dataset.wg
    const on = v === vista || (v.startsWith('tema:') && vista === 'catalogo' && _wgTemaAberto() === v.slice(5))
    b.setAttribute('aria-pressed', String(!!on))
  })
  if (vista === 'ativas') wgRenderAtivas()
  if (!inicial) _wgGravar('dima_mapa_vista', vista || '')
}
function wgAlternar(vista) { wgAbrir(_wg.vista === vista && !_wgTemaAberto() ? null : vista) }
function wgFechar() { wgAbrir(null) }

function _wgTemaAberto() {
  const p = [...document.querySelectorAll('#mapa-layerbar .mlb-dropdown')].find(x => x.style.display !== 'none')
  return p ? p.id.replace('mlb-panel-', '') : null
}

// Abre um tema do catálogo (sem fechar se já estiver aberto)
function wgAbrirTema(id) {
  if (_wg.vista !== 'catalogo') wgAbrir('catalogo')
  if (_wgTemaAberto() !== id && typeof toggleLayerBar === 'function') toggleLayerBar(id)
  wgAbrir('catalogo')
  document.getElementById('wg-gaveta')?.querySelector('.wg-gav-corpo')?.scrollTo({ top: 0 })
}

// Chamado por toggleLayerBar/fecharLayerBar: lista de temas ou painel do tema
function wgTemaMudou() {
  const bar = document.getElementById('mapa-layerbar'); if (!bar) return
  const aberto = _wgTemaAberto()
  bar.classList.toggle('mlb-com-painel', !!aberto)
  const cont = document.getElementById('wg'); if (cont) cont.dataset.tema = aberto || ''
  if (_wg.vista) wgAbrir(_wg.vista, true)
}

// O "fechar" de cada painel vira "Voltar ao catálogo"
function _wgPrepararPaineis() {
  document.querySelectorAll('#mapa-layerbar .mlb-close:not([data-wg-voltar])').forEach(b => {
    b.dataset.wgVoltar = '1'
    b.innerHTML = wgIc('voltar') + '<span>Catálogo</span>'
    b.setAttribute('aria-label', 'Voltar ao catálogo'); b.title = 'Voltar ao catálogo'
    const cab = b.closest('.mlb-dropdown-header'); if (cab) cab.prepend(b)
  })
}

function _wgFiltrarCatalogo(txt) {
  const q = _wgNorm(txt).trim()
  document.querySelectorAll('#mapa-layerbar .mlb-tab').forEach(b => { b.hidden = !!q && !_wgNorm(b.textContent + ' ' + (b.dataset.busca || '')).includes(q) })
  document.querySelectorAll('#mapa-layerbar .wg-cat-grupo').forEach(g => {
    let n = g.nextElementSibling, algum = false
    while (n && !n.classList.contains('wg-cat-grupo')) { if (n.classList.contains('mlb-tab') && !n.hidden) algum = true; n = n.nextElementSibling }
    g.hidden = !algum
  })
}

// Vista Ferramentas: aciona as mesmas ferramentas que estão nos botões do mapa
function wgFerramenta(t) {
  if (['coord', 'dist', 'area'].includes(t) && typeof medAlternar === 'function') medAlternar(t)
  else if (t === 'gps') document.querySelector('.gps-ctrl .gps-btn')?.click()
  else if (t === 'comparar' && typeof cmpAbrir === 'function') cmpAbrir()
  else if (t === 'tempo' && typeof tlAbrir === 'function') tlAbrir()
  if (_wgCelular()) wgFechar()   // no celular o painel cobre o mapa: fecha para usar a ferramenta
}

// ── Camadas ativas ──────────────────────────────────────────────────────
// Lista = o que está ligado + o que foi ligado nesta visita e só escondido (olho fechado).
function _wgAtivas() {
  const todos = MapaCatalogo.lista().filter(d => d.tipo !== 'temporaria')
  todos.forEach(d => { if (MapaCatalogo.ligada(d.id)) { _wg.vistos.add(d.id); _wg.removidos.delete(d.id) } })
  const lista = todos.filter(d => _wg.vistos.has(d.id) && !_wg.removidos.has(d.id))
  // ordem: a da pessoa (se arrastou) ou a do desenho na tela (de cima para baixo)
  const pos = new Map(_wg.ordem.map((id, i) => [id, i]))
  const z = new Map(lista.map(d => [d.id, _wgZ(d)]))
  lista.sort((a, b) => {
    const pa = pos.has(a.id) ? pos.get(a.id) : -1, pb = pos.has(b.id) ? pos.get(b.id) : -1
    if (_wg.manual && (pa >= 0 || pb >= 0)) return (pa < 0 ? -1 : pa) - (pb < 0 ? -1 : pb)
    return z.get(b.id) - z.get(a.id)
  })
  return lista
}

// Altura de desenho de uma camada: z do painel do Leaflet (+ z do tile dentro do painel de imagens)
function _wgZ(d) {
  const m = _wg.mapa; let z = -1
  ;(MapaCatalogo.camadasLeaflet(d.id) || []).forEach(l => {
    const p = (l.options && l.options.pane) || (l instanceof L.TileLayer ? 'tilePane' : l instanceof L.Marker || l instanceof L.MarkerClusterGroup ? 'markerPane' : 'overlayPane')
    const pz = Number(getComputedStyle(m.getPane(p) || m.getPane('overlayPane')).zIndex) || 400
    let tz = l instanceof L.TileLayer ? (Number(l.options.zIndex) || 1) / 1000 : 0
    // no mesmo painel, vale a posição do desenho (o último da camada) entre os irmãos
    if (!tz) {
      let ultimo = null
      const andar = x => { if (x.eachLayer) x.eachLayer(andar); else if (x._path) ultimo = x._path }
      andar(l)
      const pai = ultimo && ultimo.parentNode
      if (pai) tz = (Array.prototype.indexOf.call(pai.children, ultimo) + 1) / (pai.children.length + 1) / 2
    }
    z = Math.max(z, pz + tz)
  })
  if (z < 0) z = d.tipo === 'imagem' ? 200 : d.tipo === 'pontos' ? 600 : 400
  return z
}

function _wgListaMontar() {
  const ul = document.getElementById('wg-ativas'); if (!ul) return
  ul.addEventListener('click', e => {
    const b = e.target.closest('button[data-acao]'); if (!b) return
    const id = b.closest('[data-id]')?.dataset.id; if (!id) return
    const a = b.dataset.acao
    if (a === 'olho') MapaCatalogo.ligar(id, !MapaCatalogo.ligada(id)).then(wgRenderAtivas)
    else if (a === 'enquadrar') { if (!MapaCatalogo.enquadrar(id)) toast('Esta camada não tem desenho na tela para enquadrar.', 'info') }
    else if (a === 'tabela') { if (typeof wdTabelaAbrir === 'function') wdTabelaAbrir(id) }
    else if (a === 'configurar') { const t = WG_TEMA(id); if (t) wgAbrirTema(t); else if (WG_PROJETO(id)) wgAbrir('projeto') }
    else if (a === 'subir' || a === 'descer') _wgMover(id, a === 'subir' ? -1 : 1)
    else if (a === 'remover') { _wg.removidos.add(id); MapaCatalogo.ligar(id, false).then(wgRenderAtivas) }
  })
  ul.addEventListener('input', e => {
    const r = e.target.closest('input[data-acao="opacidade"]'); if (!r) return
    const id = r.closest('[data-id]').dataset.id
    MapaCatalogo.opacidade(id, Number(r.value) / 100)
    const v = r.parentElement.querySelector('output'); if (v) v.textContent = r.value + '%'
  })
  // arrastar para mudar a ordem
  // arrastar a ordem só pela alça (os pontinhos): o cartão inteiro arrastável roubava o arrasto da barra de opacidade
  ul.addEventListener('pointerdown', e => {
    const li = e.target.closest('.wg-cam'); if (!li) return
    li.draggable = !!e.target.closest('.wg-cam-alca')
  })
  ul.addEventListener('pointerup', e => { const li = e.target.closest('.wg-cam'); if (li && !_wg.arrastando) li.draggable = false })
  ul.addEventListener('dragstart', e => {
    if (!e.target.closest || !e.target.closest('.wg-cam') || e.target.closest('input')) { e.preventDefault(); return }
    const li = e.target.closest('.wg-cam'); if (!li) return
    _wg.arrastando = li.dataset.id; li.classList.add('arrastando')
    try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.dataset.id) } catch (_) {}
  })
  ul.addEventListener('dragover', e => {
    if (!_wg.arrastando) return
    e.preventDefault()
    const li = e.target.closest('.wg-cam'); if (!li || li.dataset.id === _wg.arrastando) return
    const r = li.getBoundingClientRect(), antes = e.clientY < r.top + r.height / 2
    const arr = ul.querySelector(`.wg-cam[data-id="${CSS.escape(_wg.arrastando)}"]`)
    if (arr) ul.insertBefore(arr, antes ? li : li.nextSibling)
  })
  ul.addEventListener('drop', e => { e.preventDefault() })
  ul.addEventListener('dragend', () => {
    ul.querySelectorAll('.wg-cam[draggable="true"]').forEach(li => { li.draggable = false })
    if (!_wg.arrastando) return
    _wg.arrastando = null
    _wgDefinirOrdem([...ul.querySelectorAll('.wg-cam')].map(li => li.dataset.id))
  })
}

function _wgMover(id, passo) {
  const ids = _wgAtivas().map(d => d.id), i = ids.indexOf(id), j = i + passo
  if (i < 0 || j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j], ids[i]]
  _wgDefinirOrdem(ids)
  requestAnimationFrame(() => document.querySelector(`#wg-ativas .wg-cam[data-id="${CSS.escape(id)}"] button[data-acao="${passo < 0 ? 'subir' : 'descer'}"]`)?.focus())
}

function _wgDefinirOrdem(ids) {
  // guarda a ordem dos visíveis na frente; as outras conhecidas ficam atrás, na ordem que tinham
  _wg.ordem = [...ids, ..._wg.ordem.filter(x => !ids.includes(x))]
  _wg.manual = true
  _wgGravar('dima_mapa_ordem', JSON.stringify(_wg.ordem))
  wgAplicarOrdem()
  wgRenderAtivas()
}

function wgOrdemOriginal() {
  _wg.ordem = []; _wg.manual = false
  _wgGravar('dima_mapa_ordem', '[]')
  _wg.zOriginal.forEach((z, pane) => { const p = _wg.mapa.getPane(pane); if (p) p.style.zIndex = z })
  _wg.zOriginal.clear()
  if (typeof VEG_LAYERS !== 'undefined') Object.values(VEG_LAYERS).forEach(c => { try { c.layer && c.layer.setZIndex(150) } catch (e) {} })
  wgRenderAtivas()
}

// Aplica a ordem escolhida: imagens entre si (z do tile); desenhos entre si (z do painel do
// Leaflet; os que dividem o painel comum vão um por cima do outro). Imagens ficam sempre
// por baixo dos desenhos e os pontos de entrega por cima de tudo.
function wgAplicarOrdem() {
  if (!_wg.manual || !_wg.mapa) return
  const m = _wg.mapa, lista = _wgAtivas().filter(d => MapaCatalogo.ligada(d.id)).reverse()   // de baixo para cima
  let zImg = 1, zVet = 401
  const usados = new Set()
  const zPane = (nome, z) => {
    const p = m.getPane(nome); if (!p) return
    if (!_wg.zOriginal.has(nome)) _wg.zOriginal.set(nome, p.style.zIndex || getComputedStyle(p).zIndex)
    p.style.zIndex = String(z)
  }
  lista.forEach(d => {
    const camadas = MapaCatalogo.camadasLeaflet(d.id)
    if (d.tipo === 'imagem') { camadas.forEach(l => { try { l.setZIndex && l.setZIndex(zImg) } catch (e) {} }); zImg++; return }
    if (d.tipo === 'pontos' && d.id === 'projeto:pontos') return
    const panes = new Set()
    const coletar = l => {
      if (l.eachLayer && !(l instanceof L.MarkerClusterGroup)) l.eachLayer(coletar)
      else {
        const p = (l.options && l.options.pane) || (l instanceof L.Marker ? 'markerPane' : 'overlayPane')
        panes.add(p)
        // no painel comum, a de cima é a que vem por último
        if (p === 'overlayPane' && l.bringToFront) try { l.bringToFront() } catch (e) {}
      }
    }
    camadas.forEach(coletar)
    panes.forEach(p => {
      if (['markerPane', 'shadowPane', 'tooltipPane', 'popupPane', 'tilePane'].includes(p)) return
      if (p === 'overlayPane' && usados.has(p)) return
      usados.add(p); zPane(p, Math.min(599, zVet++))
    })
  })
}

function _wgLegendaHTML(itens) {
  if (!Array.isArray(itens) || !itens.length || typeof CART === 'undefined') return ''
  const max = 8, mostra = itens.slice(0, max)
  return `<ul class="wg-cam-leg">${mostra.map(it => it.simbolo === 'degrade' ? `<li>${CART.degradeHTML(it)}</li>`
    : `<li>${CART.simboloSVG(it)}<span>${esc(it.label)}</span></li>`).join('')}${itens.length > max ? `<li class="wg-mais">mais ${itens.length - max}</li>` : ''}</ul>`
}

function wgRenderAtivas() {
  const ul = document.getElementById('wg-ativas'); if (!ul) return
  // não refaz a lista no meio de um arrasto nem com a barra de opacidade na mão
  const ativo = document.activeElement
  if (_wg.arrastando || (ativo && ativo.matches && ativo.matches('#wg-ativas input[type=range]'))) return
  const lista = _wgAtivas()
  const vazio = document.getElementById('wg-ativas-vazio'); if (vazio) vazio.hidden = lista.length > 0
  const reset = document.getElementById('wg-ordem-original'); if (reset) reset.hidden = !_wg.manual
  ul.innerHTML = lista.map((d, i) => {
    const on = MapaCatalogo.ligada(d.id)
    const op = d.opacidade ? MapaCatalogo.opacidade(d.id) : null
    const leg = on ? _wgLegendaHTML(d.legenda && (() => { try { return d.legenda() } catch (e) { return [] } })()) : ''
    const conf = WG_TEMA(d.id) || WG_PROJETO(d.id)
    const nomeGrupo = MapaCatalogo.GRUPOS[d.grupo] || ''
    return `<li class="wg-cam${on ? '' : ' oculta'}" data-id="${esc(d.id)}">
      <div class="wg-cam-cab">
        <span class="wg-cam-alca" title="Arraste para mudar a ordem">${wgIc('alca')}</span>
        <button type="button" class="wg-btn-ic" data-acao="olho" aria-pressed="${on}" title="${on ? 'Esconder' : 'Mostrar'} ${esc(d.nome)}" aria-label="${on ? 'Esconder' : 'Mostrar'} ${esc(d.nome)}">${wgIc(on ? 'olho' : 'olhoFechado')}</button>
        <div class="wg-cam-txt"><span class="wg-cam-nome">${esc(d.nome)}</span><span class="wg-cam-fonte">${esc([nomeGrupo, d.fonte].filter(Boolean).join(' · '))}</span></div>
      </div>
      ${op != null ? `<label class="wg-cam-op"><span>Opacidade</span><input type="range" min="0" max="100" step="5" value="${Math.round(op * 100)}" data-acao="opacidade" aria-label="Opacidade de ${esc(d.nome)}"><output>${Math.round(op * 100)}%</output></label>` : ''}
      ${leg}
      <div class="wg-cam-acoes">
        <button type="button" class="wg-btn-ic" data-acao="enquadrar" title="Enquadrar no mapa" aria-label="Enquadrar ${esc(d.nome)} no mapa"${on ? '' : ' disabled'}>${wgIc('enquadrar')}</button>
        ${on && d.tipo !== 'imagem' && typeof wdFolhas === 'function' && wdFolhas(d.id).length ? `<button type="button" class="wg-btn-ic" data-acao="tabela" title="Ver a tabela de atributos" aria-label="Tabela de atributos de ${esc(d.nome)}">${wgIc('tabela')}</button>` : ''}
        ${conf ? `<button type="button" class="wg-btn-ic" data-acao="configurar" title="Configurar (filtros, cores, ano…)" aria-label="Configurar ${esc(d.nome)}">${wgIc('ajustes')}</button>` : ''}
        <button type="button" class="wg-btn-ic" data-acao="subir" title="Subir (desenha por cima)" aria-label="Subir ${esc(d.nome)}"${i === 0 ? ' disabled' : ''}>${wgIc('subir')}</button>
        <button type="button" class="wg-btn-ic" data-acao="descer" title="Descer (desenha por baixo)" aria-label="Descer ${esc(d.nome)}"${i === lista.length - 1 ? ' disabled' : ''}>${wgIc('descer')}</button>
        <button type="button" class="wg-btn-ic wg-rem" data-acao="remover" title="Tirar da lista (desliga a camada)" aria-label="Tirar ${esc(d.nome)} da lista">${wgIc('remover')}</button>
      </div>
    </li>`
  }).join('')
}

function _wgAoMudarCatalogo() {
  const n = MapaCatalogo.lista({ ligadas: true }).filter(d => d.tipo !== 'temporaria').length
  const b = document.getElementById('wg-n-ativas'); if (b) { b.textContent = n; b.hidden = !n }
  wgAplicarOrdem()
  if (_wg.vista === 'ativas') wgRenderAtivas()
}

// ── Barra de status: coordenada, UTM, escala, imagem ───────────────────
function _wgStatusMontar(mapa) {
  const elG = document.getElementById('wg-st-graus'), elU = document.getElementById('wg-st-utm'), esc1 = document.getElementById('wg-escala')
  let pend = null
  const mostrar = ll => {
    if (!ll || !elG) return
    elG.textContent = `${_wgNum(ll.lat, 5)}°  ${_wgNum(ll.lng, 5)}°`
    if (elU && typeof medCoordenada === 'function') {
      const c = medCoordenada(ll.lat, ll.lng)
      elU.textContent = c.e == null ? '' : `UTM ${c.zona}${c.hemisferio}  ${_wgNum(c.e)} E  ${_wgNum(c.n)} N`
    }
  }
  mapa.on('mousemove', e => { pend = e.latlng; if (!mostrar._raf) mostrar._raf = requestAnimationFrame(() => { mostrar._raf = null; mostrar(pend) }) })
  mapa.on('moveend', () => { if (!pend) mostrar(mapa.getCenter()) })
  const escalaAtual = () => {
    const lat = mapa.getCenter().lat, res = 156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, mapa.getZoom())
    return Math.round(res / 0.00028)
  }
  const arred = d => { const p = Math.pow(10, Math.max(0, String(Math.round(d)).length - 2)); return Math.round(d / p) * p }
  const atualizarEscala = () => { if (esc1 && document.activeElement !== esc1) esc1.value = _wgNum(arred(escalaAtual())) }
  mapa.on('zoomend moveend', atualizarEscala)
  if (esc1) {
    const aplicar = () => {
      const den = Number(String(esc1.value).replace(/\D/g, ''))
      if (!den || den < 100) { atualizarEscala(); return }
      const lat = mapa.getCenter().lat
      const z = Math.log2(156543.03392 * Math.cos(lat * Math.PI / 180) / (den * 0.00028))
      mapa.setZoom(Math.max(mapa.getMinZoom(), Math.min(mapa.getMaxZoom(), Math.round(z))))
      esc1.blur()
    }
    esc1.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); aplicar() } else if (e.key === 'Escape') { atualizarEscala(); esc1.blur() } })
    esc1.addEventListener('change', aplicar)
    esc1.addEventListener('blur', () => setTimeout(atualizarEscala, 0))
  }
  mostrar(mapa.getCenter()); atualizarEscala()
  // data/fonte da imagem: a mesma que a cartografia escreve no canto do mapa
  const img = document.getElementById('wg-st-img')
  const copiar = () => { const c = document.getElementById('cart-img-ctrl'); if (img) img.textContent = c && !c.hidden && c.style.display !== 'none' ? c.textContent.trim() : '' }
  const vigiar = () => { const c = document.getElementById('cart-img-ctrl'); if (!c) return setTimeout(vigiar, 400); new MutationObserver(copiar).observe(c, { childList: true, characterData: true, subtree: true, attributes: true }); copiar() }
  vigiar()
}

// ── Busca ───────────────────────────────────────────────────────────────
function _wgBuscaMontar(mapa) {
  const inp = document.getElementById('wg-busca'), res = document.getElementById('wg-busca-res')
  if (!inp || !res) return
  mapa.createPane('wgDestaque'); mapa.getPane('wgDestaque').style.zIndex = 630; mapa.getPane('wgDestaque').style.pointerEvents = 'none'
  let t = null
  inp.addEventListener('focus', () => { _wgIndice(); if (inp.value.trim()) _wgBuscar(inp.value) })
  inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => _wgBuscar(inp.value), 120) })
  inp.addEventListener('keydown', e => {
    const n = _wg.resultados.length
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); _wgMarcar((_wg.sel + 1) % n) }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); _wgMarcar((_wg.sel - 1 + n) % n) }
    else if (e.key === 'Enter') { e.preventDefault(); if (n) _wgEscolher(_wg.sel < 0 ? 0 : _wg.sel) }
    else if (e.key === 'Escape') { e.stopPropagation(); if (!res.hidden) _wgFecharResultados(); else { inp.value = ''; _wgLimparDestaque(); inp.blur() } }
  })
  inp.addEventListener('blur', () => setTimeout(_wgFecharResultados, 150))
  res.addEventListener('mousedown', e => { const li = e.target.closest('[data-i]'); if (li) { e.preventDefault(); _wgEscolher(Number(li.dataset.i)) } })
  document.addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
    const a = e.target
    if (a && (a.isContentEditable || /^(input|textarea|select)$/i.test(a.tagName))) return
    if (document.querySelector('.modal-overlay[style*="flex"]')) return
    e.preventDefault(); inp.focus(); inp.select()
  })
}

async function _wgJson(url) { try { const r = await fetch(url); if (!r.ok) return null; return JSON.parse((await r.text()).replace(/^﻿/, '')) } catch (e) { return null } }

// Índice montado no 1º uso a partir dos arquivos que o próprio mapa usa
function _wgIndice() {
  if (_wg.indiceCarga) return _wg.indiceCarga
  _wg.indiceCarga = (async () => {
    const [uc, ti, mun, pa] = await Promise.all(['uc_acre', 'ti_acre', 'municipios_acre', 'assentamentos_acre'].map(n => _wgJson(`../data/${n}.geojson`)))
    const it = []
    ;(uc?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Unidade de Conservação', nome: p.sigla ? `${p.sigla} — ${p.nome}` : p.nome, extra: [p.nome_full, p.categoria, p.municipios].join(' '), sub: [p.categoria, p.esfera].filter(Boolean).join(' · '), feature: f, camada: 'uc' }) })
    ;(ti?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Terra Indígena', nome: p.terrai_nome, extra: [p.etnia_nome, p.municipio_nome].join(' '), sub: [p.etnia_nome, p.fase_ti].filter(Boolean).join(' · '), feature: f, camada: 'ti' }) })
    ;(mun?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Município', nome: p.nome, sub: 'Acre', feature: f, camada: 'municipios' }) })
    ;(pa?.features || []).forEach(f => { const p = f.properties || {}; it.push({ tipo: 'Assentamento', nome: p.nome_completo || p.nome, extra: [p.cd_sipra, p.municipio].join(' '), sub: [p.cd_sipra, p.municipio].filter(Boolean).join(' · '), feature: f, camada: 'pa' }) })
    it.forEach(x => { x.chave = _wgNorm(`${x.nome} ${x.extra || ''}`) })
    _wg.indice = it
    return it
  })()
  return _wg.indiceCarga
}

// Itens do projeto (mudam ao longo da visita): pontos, áreas e trilhas de entrega
function _wgItensProjeto() {
  if (typeof pontos === 'undefined' || !Array.isArray(pontos)) return []
  const it = [], grupos = new Map()
  pontos.forEach(p => {
    if (!p || isNaN(p.lat) || isNaN(p.lng)) return
    if ((p.geometry_type || 'ponto') === 'ponto') it.push({ tipo: 'Ponto de entrega', nome: p.nome_local, sub: [p.tipo_atividade, p.apa].filter(Boolean).join(' · '), latlng: [p.lat, p.lng], chave: _wgNorm(`${p.nome_local} ${p.tipo_atividade || ''} ${p.responsavel || ''}`) })
    else { const k = p.geometry_type + ':' + (p.geometry_group || p.nome_local); if (!grupos.has(k)) grupos.set(k, { p, pts: [] }); grupos.get(k).pts.push([p.lat, p.lng]) }
  })
  grupos.forEach(({ p, pts }) => it.push({ tipo: p.geometry_type === 'trilha' ? 'Trilha' : 'Área de entrega', nome: p.geometry_group || p.nome_local, sub: [p.tipo_atividade, p.apa].filter(Boolean).join(' · '), pontos: pts, chave: _wgNorm(`${p.geometry_group || ''} ${p.nome_local} ${p.tipo_atividade || ''}`) }))
  return it
}

// Coordenada digitada: graus decimais ("-9,965 -67,81" ou "-9.965, -67.81") ou UTM ("19L 629412 8898210")
function wgLerCoordenada(txt) {
  const s = String(txt || '').trim()
  if (!s) return []
  const num = v => Number(String(v).replace(',', '.'))
  const utm = s.match(/^(?:(\d{1,2})\s*([C-HJ-NP-Xc-hj-np-x])?\s+)?(\d{6}(?:[.,]\d+)?)\s*(?:[;,]\s*|\s+)(\d{7}(?:[.,]\d+)?)$/)
  if (utm && typeof proj4 !== 'undefined') {
    const e = num(utm[3]), n = num(utm[4])
    const zonas = utm[1] ? [Number(utm[1])] : [19, 18]
    const out = []
    zonas.forEach(z => {
      const def = `+proj=utm +zone=${z} +south +ellps=GRS80 +towgs84=0,0,0 +units=m +no_defs`
      try { const [lng, lat] = proj4(def, 'EPSG:4326', [e, n]); if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.push({ lat, lng, rotulo: `UTM ${z}S ${_wgNum(e)} E ${_wgNum(n)} N` }) } catch (er) {}
    })
    // sem zona: fica só a que cai no Acre e arredores (se as duas caírem, mostra as duas)
    const noAcre = out.filter(c => c.lng > -74.5 && c.lng < -65.5 && c.lat > -12 && c.lat < -6.5)
    return noAcre.length ? noAcre : out.slice(0, 1)
  }
  // "-9,965 -67,81" (vírgula decimal, separadas por espaço) ou "-9.965,-67.81" / "-9.965, -67.81"
  const t = s.replace(/;/g, ' ').replace(/,\s+/g, ' ').trim()
  const partes = /\s/.test(t) ? t.split(/\s+/) : t.split(',')
  if (partes.length !== 2) return []
  let [a, b] = partes.map(num)
  if (!isFinite(a) || !isFinite(b)) return []
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a]
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return []
  return [{ lat: a, lng: b, rotulo: `${_wgNum(a, 5)}°, ${_wgNum(b, 5)}°` }]
}

async function _wgBuscar(txt) {
  const res = document.getElementById('wg-busca-res'), inp = document.getElementById('wg-busca')
  const q = String(txt || '').trim()
  _wg.resultados = []; _wg.sel = -1
  if (!q) { _wgFecharResultados(); return }
  const r = []
  wgLerCoordenada(q).forEach(c => r.push({ tipo: 'Coordenada', nome: c.rotulo, sub: `${_wgNum(c.lat, 5)}°, ${_wgNum(c.lng, 5)}° (SIRGAS 2000)`, latlng: [c.lat, c.lng] }))
  const car = q.match(/^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/i)
  if (car) r.push({ tipo: 'Imóvel do CAR', nome: q.toUpperCase(), sub: 'Buscar no SICAR', car: q.toUpperCase() })
  if (!r.length) {
    const toks = _wgNorm(q).split(/\s+/).filter(Boolean)
    const idx = (_wg.indice || []).concat(_wgItensProjeto())
    const achados = idx.filter(x => toks.every(t => x.chave.includes(t)))
      .map(x => ({ x, s: (_wgNorm(x.nome).startsWith(toks[0]) ? 0 : 1) + (x.nome || '').length / 1000 }))
      .sort((a, b) => a.s - b.s).slice(0, 8).map(o => o.x)
    r.push(...achados)
    if (!_wg.indice) _wgIndice().then(() => { if (inp && inp.value.trim() === q) _wgBuscar(q) })
  }
  _wg.resultados = r
  res.innerHTML = r.length ? r.map((x, i) => `<li role="option" id="wg-res-${i}" data-i="${i}" aria-selected="false"><span class="wg-res-tipo">${esc(x.tipo)}</span><span class="wg-res-nome">${esc(x.nome)}</span>${x.sub ? `<span class="wg-res-sub">${esc(x.sub)}</span>` : ''}</li>`).join('')
    : `<li class="wg-res-nada">${_wg.indice ? 'Nada encontrado. Tente o nome da UC, do assentamento ou do município, um código do CAR ou uma coordenada.' : 'Carregando…'}</li>`
  res.hidden = false
  inp?.setAttribute('aria-expanded', 'true')
  if (r.length) _wgMarcar(0)
}

function _wgMarcar(i) {
  _wg.sel = i
  document.querySelectorAll('#wg-busca-res [data-i]').forEach(li => li.setAttribute('aria-selected', String(Number(li.dataset.i) === i)))
  document.getElementById('wg-busca')?.setAttribute('aria-activedescendant', 'wg-res-' + i)
}

function _wgFecharResultados() {
  const res = document.getElementById('wg-busca-res'); if (res) res.hidden = true
  document.getElementById('wg-busca')?.setAttribute('aria-expanded', 'false')
}

function _wgLimparDestaque() { if (_wg.destaque) { try { _wg.mapa.removeLayer(_wg.destaque) } catch (e) {} _wg.destaque = null } }

async function _wgEscolher(i) {
  const x = _wg.resultados[i]; if (!x) return
  const m = _wg.mapa
  _wgFecharResultados(); _wgLimparDestaque()
  const estilo = { pane: 'wgDestaque', color: '#FACC15', weight: 3, dashArray: '6 4', fill: false, interactive: false }
  if (x.car) {
    if (typeof irParaCAR === 'function' && typeof _carFeatures !== 'undefined' && _carFeatures.some(f => f.properties?.cod_imovel === x.car)) { irParaCAR(x.car); return }
    toast('Buscando o imóvel no SICAR…', 'info')
    let fs = []
    try { fs = typeof carBuscarPorCodigos === 'function' ? await carBuscarPorCodigos([x.car]) : [] } catch (e) { fs = [] }
    if (!fs.length) { toast('Imóvel não encontrado no SICAR.', 'warning'); return }
    _wg.destaque = L.geoJSON(fs[0], { style: estilo }).addTo(m)
    m.fitBounds(_wg.destaque.getBounds(), { padding: [40, 40], maxZoom: 16 })
    toast('Imóvel destacado. Para ver os dados, ligue o CAR da área no Catálogo.', 'info')
    return
  }
  if (x.feature) {
    _wg.destaque = L.geoJSON(x.feature, { style: estilo }).addTo(m)
    m.fitBounds(_wg.destaque.getBounds(), { padding: [40, 40], maxZoom: 15 })
  } else if (x.pontos) {
    _wg.destaque = L.polyline(x.pontos, estilo).addTo(m)
    m.fitBounds(_wg.destaque.getBounds(), { padding: [40, 40], maxZoom: 17 })
  } else if (x.latlng) {
    _wg.destaque = L.layerGroup([
      L.circleMarker(x.latlng, { pane: 'wgDestaque', radius: 9, color: '#FACC15', weight: 3, fillColor: '#1F4E2C', fillOpacity: 0.9, interactive: false }),
      L.circleMarker(x.latlng, { pane: 'wgDestaque', radius: 18, color: '#FACC15', weight: 2, fill: false, dashArray: '4 4', interactive: false }),
    ]).addTo(m)
    m.setView(x.latlng, Math.max(m.getZoom(), 15))
  }
  const inp = document.getElementById('wg-busca'); if (inp) inp.value = x.nome || ''
  // liga a camada do resultado quando ela está desligada (UC, TI, assentamento, município)
  if (x.camada && !MapaCatalogo.ligada(x.camada)) MapaCatalogo.ligar(x.camada, true)
}
