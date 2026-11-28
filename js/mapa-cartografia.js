// ── Mapa Interativo — elementos cartográficos ──────────────────────
// Escala métrica, legenda única (o que está ligado no mapa) e rótulo da
// imagem de satélite exibida. Ideia e desenho da legenda vindos do Mapa das
// UCs do SIGUC-AC (js/mapa-cartografia.js, mesmo autor), em versão menor:
// a impressão do mapa em A4 é a etapa 6 da migração (docs/mapa/inventario-siguc.md)
// e vai usar o molde FolhaA4.
//
// API (objeto global CART):
//   CART.init(mapa)                 — chamar depois de criar o mapa
//   CART.legendaAtualizar(itens)    — itens: { simbolo:'rect'|'circle'|'line', cor, label, dash?, opacidade? }
//                                     ou { simbolo:'degrade', cores:[…], min, max, label }
//   CART.imagemDataAtualizar(texto) — texto curto da imagem exibida (null esconde)
//
// O mapa fica claro nos dois temas (regra do Mapa Interativo): as cores daqui são fixas.
// Texto que vem de camada enviada passa por _cartEsc antes de virar HTML.

window.CART = (function () {
  const DATUM = 'SIRGAS 2000 · exibição Web Mercator'
  let _map = null
  let _aberta = true
  try { _aberta = localStorage.getItem('dima_mapa_legenda') !== '0' } catch (_) {}

  function _cartEsc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  function _estilos() {
    if (document.getElementById('cart-estilos')) return
    const st = document.createElement('style')
    st.id = 'cart-estilos'
    st.textContent = `
.cart-legenda{background:rgba(255,255,255,.96);border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.3);font:12px/1.35 'DM Sans',sans-serif;color:#1f2937;max-width:250px;}
.cart-legenda[hidden]{display:none;}
.cart-leg-cab{display:flex;align-items:center;gap:6px;width:100%;min-height:30px;padding:5px 10px;border:0;background:none;font:700 12px 'DM Sans',sans-serif;color:#1F4E2C;cursor:pointer;text-align:left;}
.cart-leg-cab:focus-visible{outline:2px solid #C9A84C;outline-offset:-2px;border-radius:8px;}
.cart-leg-cab span{flex:1;}
.cart-leg-cab svg{width:14px;height:14px;transition:transform .15s;}
.cart-legenda.fechada .cart-leg-cab svg{transform:rotate(-90deg);}
.cart-legenda.fechada .cart-leg-corpo{display:none;}
.cart-leg-corpo{padding:0 10px 8px;max-height:min(42vh,320px);overflow-y:auto;scrollbar-width:thin;}
.cart-leg-item{display:flex;align-items:center;gap:7px;padding:2px 0;font-size:11.5px;}
.cart-leg-item svg{flex-shrink:0;}
.cart-leg-item span{min-width:0;overflow-wrap:break-word;}
.cart-leg-degrade{flex-direction:column;align-items:flex-start;gap:2px;}
.cart-leg-degrade-rot{display:flex;justify-content:space-between;width:120px;font-size:10.5px;color:#4b5563;font-variant-numeric:tabular-nums;}
.cart-leg-ref{margin-top:6px;padding-top:5px;border-top:1px solid #e5e7eb;font-size:10.5px;color:#6b7280;}
.cart-img{background:rgba(255,255,255,.92);border-radius:6px;box-shadow:0 1px 4px rgba(0,0,0,.25);padding:3px 8px;font:600 11px 'DM Sans',sans-serif;color:#1f2937;max-width:280px;}
.cart-img[hidden]{display:none;}
.leaflet-control-scale-line{font:600 10.5px 'DM Sans',sans-serif;border-color:#1f2937;background:rgba(255,255,255,.85);}
@media (max-width:768px){.cart-legenda{max-width:200px;}.cart-leg-corpo{max-height:30vh;}}
@media print{.cart-legenda,.cart-img{display:none!important;}}
`
    document.head.appendChild(st)
  }

  const _seta = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'

  function init(mapa) {
    if (!mapa || _map === mapa || typeof L === 'undefined') return
    _map = mapa
    _estilos()
    L.control.scale({ position: 'bottomleft', metric: true, imperial: false, maxWidth: 120 }).addTo(mapa)

    const Leg = L.Control.extend({
      options: { position: 'bottomleft' },
      onAdd() {
        const div = L.DomUtil.create('div', 'cart-legenda' + (_aberta ? '' : ' fechada'))
        div.id = 'cart-legenda-ctrl'
        div.hidden = true
        div.innerHTML = `<button type="button" class="cart-leg-cab" aria-expanded="${_aberta}" aria-controls="cart-leg-corpo"><span>Legenda</span>${_seta}</button><div class="cart-leg-corpo" id="cart-leg-corpo"></div>`
        L.DomEvent.disableClickPropagation(div)
        L.DomEvent.disableScrollPropagation(div)
        div.querySelector('.cart-leg-cab').addEventListener('click', () => {
          _aberta = !_aberta
          div.classList.toggle('fechada', !_aberta)
          div.querySelector('.cart-leg-cab').setAttribute('aria-expanded', String(_aberta))
          try { localStorage.setItem('dima_mapa_legenda', _aberta ? '1' : '0') } catch (_) {}
        })
        return div
      },
    })
    new Leg().addTo(mapa)

    const Img = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd() {
        const div = L.DomUtil.create('div', 'cart-img')
        div.id = 'cart-img-ctrl'
        div.hidden = true
        div.setAttribute('role', 'status')
        L.DomEvent.disableClickPropagation(div)
        return div
      },
    })
    new Img().addTo(mapa)
  }

  function _simboloSVG(it) {
    const cor = _cartEsc(it.cor || '#6b7280')
    const o = it.opacidade != null ? Math.max(Number(it.opacidade), 0.35) : 0.55
    if (it.simbolo === 'line') {
      return `<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true"><line x1="1" y1="6" x2="21" y2="6" stroke="${cor}" stroke-width="3" stroke-linecap="round"${it.dash ? ' stroke-dasharray="4 3"' : ''}/></svg>`
    }
    if (it.simbolo === 'circle') {
      return `<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true"><circle cx="11" cy="6" r="5" fill="${cor}" stroke="#fff" stroke-width="1.5"/></svg>`
    }
    return `<svg width="22" height="12" viewBox="0 0 22 12" aria-hidden="true"><rect x="1" y="1" width="20" height="10" rx="2" fill="${cor}" fill-opacity="${o}" stroke="${cor}" stroke-width="1.5"${it.dash ? ' stroke-dasharray="3 2"' : ''}/></svg>`
  }

  // Barra em segmentos de <rect> (sem <linearGradient>: id de gradiente repetido
  // no DOM clonado de uma impressão pintaria a cor errada — lição do SIGUC).
  function _degradeHTML(it) {
    const cores = it.cores || []
    if (cores.length < 2) return ''
    const N = 40, W = 120
    const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
    const cor = t => {
      const k = t * (cores.length - 1), i = Math.min(cores.length - 2, Math.floor(k)), f = k - i
      const a = hex(cores[i]), b = hex(cores[i + 1])
      return 'rgb(' + a.map((x, j) => Math.round(x + (b[j] - x) * f)).join(',') + ')'
    }
    let seg = ''
    for (let i = 0; i < N; i++) seg += `<rect x="${(i * W / N).toFixed(2)}" y="0" width="${(W / N + 0.4).toFixed(2)}" height="10" fill="${cor(i / (N - 1))}"/>`
    return `<div class="cart-leg-item cart-leg-degrade"><span>${_cartEsc(it.label)}</span>
      <svg width="${W}" height="10" viewBox="0 0 ${W} 10" role="img" aria-label="${_cartEsc(it.label)}: de ${_cartEsc(it.min)} a ${_cartEsc(it.max)}">${seg}<rect x="0.5" y="0.5" width="${W - 1}" height="9" fill="none" stroke="rgba(0,0,0,.25)"/></svg>
      <span class="cart-leg-degrade-rot"><span>${_cartEsc(it.min)}</span><span>${_cartEsc(it.max)}</span></span></div>`
  }

  let _ultimosItens = []
  function legendaAtualizar(itens) {
    _ultimosItens = Array.isArray(itens) ? itens.slice() : []
    const div = document.getElementById('cart-legenda-ctrl')
    if (!div) return
    const corpo = div.querySelector('.cart-leg-corpo')
    if (!itens || !itens.length) { div.hidden = true; corpo.innerHTML = ''; return }
    corpo.innerHTML = itens.map(it => it.simbolo === 'degrade'
      ? _degradeHTML(it)
      : `<div class="cart-leg-item">${_simboloSVG(it)}<span>${_cartEsc(it.label)}</span></div>`).join('')
      + `<div class="cart-leg-ref">${DATUM}</div>`
    div.hidden = false
  }

  function imagemDataAtualizar(texto) {
    const div = document.getElementById('cart-img-ctrl')
    if (!div) return
    div.textContent = texto || ''
    div.hidden = !texto
  }

  // itens da legenda que está na tela (a impressão do mapa usa os mesmos)
  return { init, legendaAtualizar, imagemDataAtualizar, itensLegenda: () => _ultimosItens.slice(), simboloSVG: _simboloSVG, degradeHTML: _degradeHTML }
})()
