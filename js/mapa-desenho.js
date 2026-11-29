// ── DIMA · Mapa Interativo — desenhar e editar no mapa (WebGIS, etapa D) ──
// Leaflet-Geoman Free 2.17.0 (MIT), carregado do jsDelivr no 1º uso, com encaixe (snap)
// nos desenhos vizinhos. Usos:
//   • Editar no mapa a área ou trilha do projeto aberta em "Editar polígono/trilha": os vértices
//     voltam para a janela, e salvar continua pedindo a senha (fn_mapa_geometria_salvar).
//   • Desenhar área ou trilha nova (Projeto, só coordenação e super_admin): abre a mesma janela,
//     com os dados a preencher; salvar pede a senha.
//   • Desenhar a área de uma análise (js/mapa-analise.js).
// Uma barra no alto do mapa diz o que fazer e tem Concluir/Cancelar; Esc cancela.

const WDS_GEOMAN = 'https://cdn.jsdelivr.net/npm/@geoman-io/leaflet-geoman-free@2.17.0/dist'
const WDS_ESTILO = { color: '#FACC15', weight: 3, fillColor: '#FACC15', fillOpacity: 0.15 }
const _wds = { carga: null, ativo: null }

function wdsGeoman() {
  if (typeof mapaL !== 'undefined' && mapaL && mapaL.pm) return Promise.resolve()
  if (_wds.carga) return _wds.carga
  _wds.carga = new Promise((ok, falha) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = WDS_GEOMAN + '/leaflet-geoman.css'; document.head.appendChild(css)
    const sc = document.createElement('script'); sc.src = WDS_GEOMAN + '/leaflet-geoman.js'
    sc.onload = () => {
      try {
        // o mapa nasceu antes da biblioteca: liga o Geoman nele e nas camadas que já existem (para o encaixe)
        if (!mapaL.pm) { if (L.PM.reInitLayer) L.PM.reInitLayer(mapaL); if (!mapaL.pm && L.PM.Map) mapaL.pm = new L.PM.Map(mapaL) }
        mapaL.eachLayer(l => { try { if (!l.pm && L.PM.reInitLayer) L.PM.reInitLayer(l) } catch (e) {} })
        try { mapaL.pm.setLang('pt_br') } catch (e) {}
        mapaL.pm.setGlobalOptions({ snappable: true, snapDistance: 15, allowSelfIntersection: false, templineStyle: { color: '#FACC15' }, hintlineStyle: { color: '#FACC15', dashArray: '5 5' }, pathOptions: WDS_ESTILO })
        ok()
      } catch (e) { falha(e) }
    }
    sc.onerror = () => { _wds.carga = null; falha(new Error('Geoman')) }
    document.head.appendChild(sc)
  })
  return _wds.carga
}

// Enquadra deixando de fora a gaveta e o painel de detalhes abertos
function _wdsFolga() {
  const w = document.getElementById('wg')
  const esq = w && w.classList.contains('wg-aberta') ? 460 : 90, dir = w && w.classList.contains('wg-det-aberto') ? 380 : 90
  return { paddingTopLeft: [esq, 110], paddingBottomRight: [dir, 70], maxZoom: 18 }
}

// Barra de instruções no alto do mapa
function _wdsBarra(texto, { concluir, cancelar, rotuloConcluir = 'Concluir' } = {}) {
  _wdsBarraFechar()
  const b = document.createElement('div')
  b.className = 'wds-barra'; b.id = 'wds-barra'; b.setAttribute('role', 'status')
  b.innerHTML = `<span>${texto}</span>${concluir ? `<button type="button" class="btn btn-primary" data-wds="ok">${esc(rotuloConcluir)}</button>` : ''}<button type="button" class="btn btn-outline" data-wds="cancelar">Cancelar</button>`
  b.addEventListener('click', e => { const x = e.target.closest('[data-wds]'); if (!x) return; if (x.dataset.wds === 'ok') concluir(); else cancelar() })
  document.getElementById('wg')?.appendChild(b)
  const tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); cancelar() } }
  document.addEventListener('keydown', tecla, true)
  b._sair = () => document.removeEventListener('keydown', tecla, true)
  return b
}
function _wdsBarraFechar() { const b = document.getElementById('wds-barra'); if (b) { b._sair && b._sair(); b.remove() } }

// Desenha um polígono ou linha; devolve a camada (ou null se cancelou)
function wdsDesenhar(forma, texto) {
  return wdsGeoman().then(() => new Promise(res => {
    if (_wds.ativo) _wds.ativo()
    const m = mapaL
    const fim = lay => { m.off('pm:create', criou); try { m.pm.disableDraw() } catch (e) {} _wdsBarraFechar(); _wds.ativo = null; res(lay) }
    const criou = e => fim(e.layer)
    m.on('pm:create', criou)
    m.pm.enableDraw(forma, { snappable: true, snapDistance: 15, finishOn: forma === 'Line' ? 'dblclick' : null, continueDrawing: false })
    _wdsBarra(texto, { cancelar: () => fim(null) })
    _wds.ativo = () => fim(null)
  }))
}

// ── Editar no mapa a geometria aberta na janela "Editar polígono/trilha" ──
async function wdsEditarGeometria() {
  if (typeof _geoEditando === 'undefined' || !_geoEditando) return
  try { await wdsGeoman() } catch (e) { toast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  const ed = _geoEditando, pol = ed.tipo === 'poligono'
  const janela = document.getElementById('modal-geometria'); if (janela) janela.style.display = 'none'
  const ll = ed.pts.map(p => [p.lat, p.lng])
  const lay = (pol ? L.polygon(ll, WDS_ESTILO) : L.polyline(ll, { ...WDS_ESTILO, fill: false })).addTo(mapaL)
  mapaL.fitBounds(lay.getBounds(), _wdsFolga())
  lay.pm.enable({ snappable: true, snapDistance: 15, allowSelfIntersection: false })
  const voltar = () => { try { lay.pm.disable() } catch (e) {} mapaL.removeLayer(lay); _wdsBarraFechar(); if (janela) janela.style.display = 'flex' }
  _wdsBarra(`Editando <b>${esc(ed.pts[0]?.nome_local || ed.group || '')}</b>: arraste os vértices; clique no meio de um lado para criar um; clique com o botão direito num vértice para apagar.`, {
    concluir: () => {
      const novos = (pol ? lay.getLatLngs()[0] : lay.getLatLngs()).map(x => ({ lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6) }))
      if (novos.length < (pol ? 3 : 2)) { toast(pol ? 'A área precisa de pelo menos 3 vértices.' : 'A trilha precisa de pelo menos 2 pontos.', 'warning'); return }
      ed.pts = wdsReaproveitarVertices(ed.pts, novos)
      voltar(); abaGeometria('vertices')
      toast('Vértices atualizados. Confira e clique em Salvar (pede a senha).', 'info')
    },
    cancelar: voltar,
  })
}

// Vértice que não mudou de lugar mantém o que tinha (ponto especial, foto, vídeo); o novo nasce sem nada disso
function wdsReaproveitarVertices(antigos, novos) {
  const usados = new Set(), base = antigos[0] || {}
  return novos.map(n => {
    const i = antigos.findIndex((p, k) => !usados.has(k) && Math.abs(p.lat - n.lat) < 1e-6 && Math.abs(p.lng - n.lng) < 1e-6)
    if (i >= 0) { usados.add(i); return { ...antigos[i], lat: n.lat, lng: n.lng } }
    return { ...base, id: null, lat: n.lat, lng: n.lng, ponto_especial: null, foto_url: null, video_url: null }
  })
}

// ── Desenhar área ou trilha nova do projeto ──
async function wdsNovaGeometria(tipo) {
  if (typeof _ehEditor === 'function' && !_ehEditor()) return
  if (typeof wgFechar === 'function' && window.matchMedia('(max-width: 768px)').matches) wgFechar()
  let lay
  try {
    lay = await wdsDesenhar(tipo === 'poligono' ? 'Polygon' : 'Line', tipo === 'poligono'
      ? 'Clique no mapa para marcar os vértices da área; clique no primeiro para fechar. Encaixa nos desenhos vizinhos.'
      : 'Clique no mapa para marcar os pontos da trilha; duplo clique termina. Encaixa nos desenhos vizinhos.')
  } catch (e) { toast('Não foi possível carregar a ferramenta de desenho agora.', 'error'); return }
  if (!lay) return
  const lls = tipo === 'poligono' ? lay.getLatLngs()[0] : lay.getLatLngs()
  mapaL.removeLayer(lay)
  const apa = Object.keys(APA_CONFIG).find(k => k !== 'Outra') || 'Outra'
  _geoEditando = {
    novo: true, group: '', tipo, abaAtiva: 'dados',
    pts: lls.map((x, i) => ({ id: null, nome_local: '', apa, tipo_atividade: null, responsavel: null, data_implantacao: null, observacao: null,
      lat: +x.lat.toFixed(6), lng: +x.lng.toFixed(6), geometry_type: tipo, geometry_order: i, ponto_especial: null, foto_url: null, video_url: null })),
  }
  _geoFotos = []
  document.getElementById('modal-geo-titulo').textContent = tipo === 'poligono' ? 'Nova área desenhada' : 'Nova trilha desenhada'
  abaGeometria('dados')
  document.getElementById('modal-geometria').style.display = 'flex'
  document.getElementById('fg-nome')?.focus()
}
