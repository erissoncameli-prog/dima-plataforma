// ── DIMA · Mapa Interativo — link da vista e vistas salvas (WebGIS, etapa C) ──
// Uma "vista" = centro, zoom, mapa de fundo, camadas ligadas (com opacidade) e a área do CAR.
// • "Copiar link" põe a vista no endereço (#v=…) — quem abre o link (com acesso ao mapa) vê o mesmo.
//   Só vão ids de camada e coordenadas: nenhum dado de pessoa nem de imóvel além do código da área.
// • Vistas salvas: guardadas no aparelho (localStorage dima_mapa_vistas) e na conta (MPF_CHAVES).
// Formato do endereço: #v=lat,lng,zoom&b=fundo&l=id~opacidade,id2&car=modo~chave

const WV_MAX = 30

function wvAtual() {
  const m = mapaL, c = m.getCenter()
  const camadas = MapaCatalogo.lista({ ligadas: true })
    .filter(d => d.tipo !== 'temporaria' && !['projeto:pontos', 'projeto:geometrias', 'acre', 'car'].includes(d.id))
    .map(d => { const o = d.opacidade ? MapaCatalogo.opacidade(d.id) : null; return o == null ? d.id : `${d.id}~${Math.round(o * 100)}` })
  const v = { v: `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${m.getZoom()}`, b: typeof modoMapaAtual !== 'undefined' ? modoMapaAtual : '', l: camadas.join(',') }
  if (typeof _carArea !== 'undefined' && _carArea && MapaCatalogo.ligada('car')) v.car = `${_carArea.modo}~${_carArea.chave}`
  return v
}

function wvParaTexto(v) { return Object.entries(v).filter(([, x]) => x).map(([k, x]) => `${k}=${encodeURIComponent(x)}`).join('&') }
function wvDeTexto(t) {
  const q = new URLSearchParams(String(t || '').replace(/^#/, ''))
  if (!q.get('v')) return null
  return { v: q.get('v'), b: q.get('b') || '', l: q.get('l') || '', car: q.get('car') || '' }
}

async function wvAplicar(v) {
  if (!v || !v.v) return false
  const [lat, lng, z] = v.v.split(',').map(Number)
  if (!isFinite(lat) || !isFinite(lng)) return false
  if (v.b && typeof MODOS_MAPA !== 'undefined' && MODOS_MAPA[v.b] && v.b !== modoMapaAtual) _aplicarModoMapa(v.b)
  mapaL.setView([lat, lng], isFinite(z) ? z : mapaL.getZoom(), { animate: false })
  const pedidas = (v.l || '').split(',').filter(Boolean).map(x => { const [id, op] = x.split('~'); return { id, op: op == null ? null : Number(op) / 100 } })
  const ids = new Set(pedidas.map(p => p.id))
  // desliga o que não faz parte da vista (menos os pontos do projeto e o limite do Acre)
  for (const d of MapaCatalogo.lista({ ligadas: true })) {
    if (!ids.has(d.id) && !['projeto:pontos', 'projeto:geometrias', 'acre', 'tempo'].includes(d.id) && !(d.id === 'car' && v.car)) await MapaCatalogo.ligar(d.id, false)
  }
  for (const p of pedidas) {
    if (!MapaCatalogo.obter(p.id)) continue
    if (!MapaCatalogo.ligada(p.id)) await MapaCatalogo.ligar(p.id, true)
    if (p.op != null) MapaCatalogo.opacidade(p.id, p.op)
  }
  if (v.car && typeof carCarregarArea === 'function') {
    const [modo, chave] = v.car.split('~')
    const tg = document.getElementById('car-toggle')
    try {
      if (tg && !tg.checked) { tg.checked = true; await toggleCamadaCAR(tg) }
      carMudarModo(modo); await carPopularSeletor()
      const sel = document.getElementById('car-sel-area'); if (sel) sel.value = chave
      await carCarregarArea(modo, chave)
    } catch (e) { console.warn('[vista] CAR', e) }
  }
  return true
}

// Ao abrir a página com #v=… no endereço
async function wvAplicarDoEndereco() {
  const v = wvDeTexto(location.hash)
  if (!v) return
  try { history.replaceState(null, '', location.pathname + location.search) } catch (e) {}
  const ok = await wvAplicar(v)
  if (ok) toast('Vista do link aberta.', 'success')
}

function wvLink() { return location.origin + location.pathname + '#' + wvParaTexto(wvAtual()) }

async function wvCopiarLink() {
  const link = wvLink()
  try { await navigator.clipboard.writeText(link); toast('Link desta vista copiado. Quem abrir vê o mesmo enquadramento e as mesmas camadas (precisa ter acesso ao mapa).', 'success'); return }
  catch (e) { /* sem área de transferência: copia pelo campo */ }
  const i = document.createElement('input'); i.value = link; document.body.appendChild(i); i.select()
  try { document.execCommand('copy'); toast('Link desta vista copiado.', 'success') } catch (e) { toast('Copie o link: ' + link, 'info') }
  i.remove()
}

// ── Vistas salvas ───────────────────────────────────────────────────────
function wvLista() { try { const l = JSON.parse(localStorage.getItem('dima_mapa_vistas') || '[]'); return Array.isArray(l) ? l : [] } catch (e) { return [] } }
function _wvGravar(l) { try { localStorage.setItem('dima_mapa_vistas', JSON.stringify(l.slice(0, WV_MAX))) } catch (e) {} }

function wvSalvar(nome) {
  nome = String(nome || '').trim().slice(0, 60)
  if (!nome) { toast('Dê um nome para a vista.', 'warning'); return false }
  const l = wvLista().filter(x => x.nome.toLowerCase() !== nome.toLowerCase())
  l.unshift({ nome, v: wvParaTexto(wvAtual()), em: new Date().toISOString() })
  _wvGravar(l); wvRender()
  toast('Vista salva.', 'success')
  return true
}

function wvRemover(i) { const l = wvLista(); l.splice(i, 1); _wvGravar(l); wvRender() }
function wvAbrir(i) { const x = wvLista()[i]; if (x) wvAplicar(wvDeTexto(x.v)) }

function wvRender() {
  const ul = document.getElementById('wv-lista'); if (!ul) return
  const l = wvLista()
  ul.innerHTML = l.length ? l.map((x, i) => `<li><button type="button" class="wv-abrir" data-wv="abrir" data-i="${i}">${wgIc('estrela')}<span>${esc(x.nome)}</span></button>
      <button type="button" class="wg-btn-ic" data-wv="remover" data-i="${i}" title="Apagar a vista" aria-label="Apagar a vista ${esc(x.nome)}">${wgIc('remover')}</button></li>`).join('')
    : '<li class="wv-vazio">Nenhuma vista salva ainda.</li>'
}

function wvMontar() {
  const box = document.getElementById('wv-box'); if (!box) return
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-wv]'); if (!b) return
    if (b.dataset.wv === 'salvar') { const inp = document.getElementById('wv-nome'); if (wvSalvar(inp.value)) inp.value = '' }
    else if (b.dataset.wv === 'abrir') wvAbrir(Number(b.dataset.i))
    else if (b.dataset.wv === 'remover') wvRemover(Number(b.dataset.i))
    else if (b.dataset.wv === 'link') wvCopiarLink()
  })
  document.getElementById('wv-nome')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (wvSalvar(e.target.value)) e.target.value = '' } })
  wvRender()
}
