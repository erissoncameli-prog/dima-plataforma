// ── DIMA · Mapa Interativo — tecla F da tela cheia (etapa 6, A8) ──────────
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
// Desde a moldura WebGIS (etapa B, js/mapa-moldura.js) o painel já é uma gaveta sobre
// o mapa em qualquer tamanho; aqui ficou só o atalho: tecla F liga/desliga a tela cheia
// (fora de campo de texto e sem janela aberta).

document.addEventListener('keydown', e => {
  if ((e.key !== 'f' && e.key !== 'F') || e.ctrlKey || e.metaKey || e.altKey) return
  const t = e.target
  if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return
  if (document.querySelector('.modal-overlay[style*="flex"]')) return
  if (typeof alternarTelaCheia !== 'function') return
  e.preventDefault()
  alternarTelaCheia()
})
