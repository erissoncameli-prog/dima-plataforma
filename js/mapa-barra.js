// ── DIMA · Mapa Interativo — barra de camadas numa faixa só (etapa 6, A1) ──
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
// As abas ficam numa linha que rola de lado: setas ‹ › aparecem só do lado que
// tem aba escondida, a borda esmaece, a roda do mouse rola de lado e a aba
// aberta rola até ficar à vista. O painel da aba abre embaixo dela, sem passar
// da largura da barra.
// ⚠️ `.mlb-tabs` com `flex:1 1 0; width:0`: sem o width:0 a largura das abas em
// nowrap sobe pelos itens flex e a página inteira passa a rolar de lado (achado no SIGUC).

function mlbMontar() {
  const bar = document.getElementById('mapa-layerbar')
  const tabs = bar && bar.querySelector('.mlb-tabs')
  if (!tabs || bar.querySelector('.mlb-faixa')) return
  const faixa = document.createElement('div')
  faixa.className = 'mlb-faixa'
  const seta = (lado, rot) => {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'mlb-seta mlb-seta-' + lado; b.setAttribute('aria-label', rot); b.hidden = true
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${lado === 'esq' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'}"/></svg>`
    b.addEventListener('click', () => tabs.scrollBy({ left: (lado === 'esq' ? -1 : 1) * Math.max(160, tabs.clientWidth * 0.7), behavior: 'smooth' }))
    return b
  }
  const esq = seta('esq', 'Ver abas anteriores'), dir = seta('dir', 'Ver mais abas')
  tabs.parentNode.insertBefore(faixa, tabs)
  faixa.append(esq, tabs, dir)
  const atualizar = () => {
    const max = tabs.scrollWidth - tabs.clientWidth
    const aEsq = tabs.scrollLeft > 2, aDir = tabs.scrollLeft < max - 2
    esq.hidden = !aEsq; dir.hidden = !aDir
    faixa.classList.toggle('mlb-corta-esq', aEsq)
    faixa.classList.toggle('mlb-corta-dir', aDir)
    const aberto = bar.querySelector('.mlb-dropdown:not([style*="display: none"]):not([style*="display:none"])')
    if (aberto) mlbPosicionar(aberto.id.replace('mlb-panel-', ''))
  }
  tabs.addEventListener('scroll', atualizar, { passive: true })
  tabs.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && tabs.scrollWidth > tabs.clientWidth) { tabs.scrollLeft += e.deltaY; e.preventDefault() }
  }, { passive: false })
  tabs.addEventListener('focusin', e => { const t = e.target.closest('.mlb-tab'); if (t) mlbMostrarAba(t) })
  if (typeof ResizeObserver === 'function') new ResizeObserver(atualizar).observe(tabs)
  new MutationObserver(atualizar).observe(tabs, { childList: true })   // aba acrescentada depois (municípios)
  window.addEventListener('resize', atualizar)
  atualizar()
}

function mlbMostrarAba(aba) {
  const t = typeof aba === 'string' ? document.getElementById('mlb-btn-' + aba) : aba
  const tabs = t && t.closest('.mlb-tabs')
  if (!tabs) return
  const a = t.offsetLeft - tabs.offsetLeft, b = a + t.offsetWidth
  if (a < tabs.scrollLeft) tabs.scrollTo({ left: a - 24, behavior: 'smooth' })
  else if (b > tabs.scrollLeft + tabs.clientWidth) tabs.scrollTo({ left: b - tabs.clientWidth + 24, behavior: 'smooth' })
}

// Painel da aba: embaixo dela, sem passar da largura da barra
function mlbPosicionar(id) {
  const bar = document.getElementById('mapa-layerbar')
  const t = document.getElementById('mlb-btn-' + id), p = document.getElementById('mlb-panel-' + id)
  if (!bar || !t || !p || p.style.display === 'none') return
  const rb = bar.getBoundingClientRect(), rt = t.getBoundingClientRect()
  const larg = Math.min(p.offsetWidth, rb.width)
  const esq = Math.max(0, Math.min(rt.left - rb.left, rb.width - larg))
  p.style.left = esq + 'px'; p.style.right = 'auto'
  p.style.maxWidth = rb.width + 'px'
}
