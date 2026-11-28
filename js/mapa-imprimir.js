// ── DIMA · Mapa Interativo — imprimir o mapa (etapa 6, F3) ───────────────
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4), no molde
// FolhaA4 do DIMA. O que está na tela vira um mapa desenhado de verdade
// (js/mapa-carta.js), sem "fotografar" a tela:
//   • enquadramento = o da tela;
//   • fundo = o mapa de fundo escolhido (ou nenhum);
//   • camadas de imagem ligadas (PRODES, MapBiomas, NASA…) = montadas a partir dos
//     tiles; a que o servidor não liberar sai da folha e é avisada;
//   • camadas desenhadas (UCs, CAR, assentamentos, pontos, alertas…) = vetor, com a
//     cor e o traço da tela;
//   • legenda = a mesma da tela (CART.itensLegenda), grade UTM, escala, norte e localização.

const MI_MAX_FEICOES = 8000

function mapaImprimirAbrir() {
  document.getElementById('mi-opcoes')?.remove()
  const el = document.createElement('div')
  el.id = 'mi-opcoes'; el.className = 'modal-overlay car-ov'; el.style.display = 'flex'
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'mi-tit')
  el.innerHTML = `<div class="car-prog-caixa cr-caixa">
    <h3 id="mi-tit">Imprimir o mapa</h3>
    <p>Sai o que está na tela agora: o mesmo enquadramento, as camadas ligadas e a legenda, com grade UTM, escala e norte. Abre em outra aba para imprimir ou salvar em PDF.</p>
    <fieldset><legend>Título</legend>
      <input type="text" id="mi-titulo" maxlength="120" value="Mapa Interativo" aria-label="Título do mapa">
      <input type="text" id="mi-obs" maxlength="300" placeholder="Observação (opcional): finalidade, fonte, quem preparou…" aria-label="Observação">
    </fieldset>
    <fieldset><legend>Folha</legend>
      <label class="cr-opc"><input type="radio" name="mi-orient" value="paisagem" checked> Deitada (paisagem)</label>
      <label class="cr-opc"><input type="radio" name="mi-orient" value="retrato"> Em pé (retrato)</label>
    </fieldset>
    <fieldset><legend>Fundo</legend>
      <label class="cr-opc"><input type="radio" name="mi-fundo" value="tela" checked> O mapa de fundo da tela</label>
      <label class="cr-opc"><input type="radio" name="mi-fundo" value="sem"> Sem fundo (imprime mais claro)</label>
      <label class="cr-opc"><input type="checkbox" id="mi-imagens" checked> Incluir as camadas de imagem ligadas (PRODES, MapBiomas, NASA…)</label>
    </fieldset>
    <div class="car-prog-rod" style="justify-content:flex-end;gap:8px">
      <button type="button" class="btn btn-outline btn-close car-btn-txt" onclick="document.getElementById('mi-opcoes').remove()">Cancelar</button>
      <button type="button" class="btn btn-primary" onclick="mapaImprimirGerar()">Gerar folha</button>
    </div></div>`
  document.body.appendChild(el)
  el.querySelector('#mi-titulo').select()
}

// Endereço de um tile de uma camada do Leaflet em qualquer zoom (o Leaflet usa o
// zoom da tela; troca-se por um instante para montar o endereço).
function _miFonteTiles(l) {
  return (x, y, z) => {
    const c = L.point(x, y); c.z = z
    const antes = l._tileZoom
    l._tileZoom = z
    try { return l.getTileUrl(c) } finally { l._tileZoom = antes }
  }
}

function _miCorMarcador(l) {
  const html = l.options?.icon?.options?.html || ''
  const m = String(html).match(/(?:background(?:-color)?|fill)\s*[:=]\s*["']?(#[0-9a-f]{3,8}|rgb\([^)]+\))/i)
  return m ? m[1] : '#1d4ed8'
}

// Tudo o que está no mapa e dentro do enquadramento
function _miColetar(bounds, fator, comImagens) {
  const camadas = [], imagens = []
  let n = 0, cortado = false
  const dentro = l => { try { return l.getBounds ? bounds.intersects(l.getBounds()) : bounds.pad(0.02).contains(l.getLatLng()) } catch (e) { return false } }
  mapaL.eachLayer(l => {
    if (l instanceof L.LayerGroup) return               // os filhos entram um a um
    if (l instanceof L.TileLayer) {
      if (l === googleLayer || !comImagens) return
      if (l.options.opacity === 0 || l._url === MAPA_TILE_VAZIO) return
      imagens.push({ fonte: _miFonteTiles(l), opacidade: l.options.opacity ?? 1, maxZ: l.options.maxNativeZoom ?? l.options.maxZoom ?? 18,
        nome: String(l.options.attribution || '').replace(/<[^>]+>/g, '') || 'camada de imagem' })
      return
    }
    if (!(l instanceof L.Path) && !(l instanceof L.Marker)) return
    if (!dentro(l)) return
    if (++n > MI_MAX_FEICOES) { cortado = true; return }
    const o = l.options || {}
    if (l instanceof L.CircleMarker) {
      camadas.push({ tipo: 'ponto', feature: l.toGeoJSON(), preenchimento: o.fillColor || o.color, opacidade: o.fillOpacity ?? 0.9,
        contorno: o.color || '#fff', raio: Math.max(3, (o.radius || 6) * fator), espessura: Math.max(1, (o.weight || 1) * fator) })
    } else if (l instanceof L.Marker) {
      camadas.push({ tipo: 'ponto', feature: l.toGeoJSON(), preenchimento: _miCorMarcador(l), raio: 7 * fator, espessura: 1.6 * fator })
    } else {
      const poligono = l instanceof L.Polygon
      camadas.push({ feature: l.toGeoJSON(), tipo: poligono ? undefined : 'linha', cor: o.stroke === false ? 'none' : (o.color || '#3388ff'),
        preenchimento: poligono && o.fill !== false ? (o.fillColor || o.color || '#3388ff') : 'none', opacidade: o.fillOpacity ?? 0.2,
        espessura: o.stroke === false ? 0 : Math.max(0.6, (o.weight ?? 3) * fator), tracejado: o.dashArray ? String(o.dashArray).split(/[ ,]+/).map(v => Number(v) * fator).join(' ') : null })
    }
  })
  return { camadas, imagens, n, cortado }
}

function _miLegendaHTML(itens) {
  if (!itens.length || typeof CART === 'undefined' || !CART.simboloSVG) return ''
  return `<div class="mi-leg">${itens.map(it => it.simbolo === 'degrade' ? CART.degradeHTML(it)
    : `<div class="mi-leg-i">${CART.simboloSVG(it)}<span>${_carEsc(it.label)}</span></div>`).join('')}</div>`
}

async function mapaImprimirGerar() {
  const v = n => document.querySelector(`input[name="${n}"]:checked`)?.value
  const titulo = (document.getElementById('mi-titulo')?.value || '').trim() || 'Mapa Interativo'
  const obs = (document.getElementById('mi-obs')?.value || '').trim()
  const paisagem = v('mi-orient') !== 'retrato', fundoTela = v('mi-fundo') !== 'sem'
  const comImagens = !!document.getElementById('mi-imagens')?.checked
  const win = FolhaA4.janela()          // antes de qualquer await (senão o navegador bloqueia)
  if (!win) return
  document.getElementById('mi-opcoes')?.remove()
  const ov = _carProgressoAbrir(1)
  ov.querySelector('h3').textContent = 'Montando o mapa'
  ov.querySelector('p').textContent = 'Juntando o fundo, as camadas de imagem e as camadas desenhadas.'
  ov.querySelector('.btn-close').hidden = true

  const b = mapaL.getBounds()
  const larguraMm = paisagem ? 277 : 190, alturaMm = paisagem ? 108 : 172   // cabe numa página com a legenda
  const fator = 1400 / Math.max(300, mapaL.getSize().x)
  const col = _miColetar(b, fator, comImagens)
  const fundo = fundoTela && googleLayer ? [{ fonte: _miFonteTiles(googleLayer), opacidade: 1, maxZ: googleLayer.options.maxNativeZoom ?? googleLayer.options.maxZoom ?? 19, nome: 'fundo' }] : []
  let mapa = null
  try {
    mapa = await Carta.mapa({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], margem: 0, larguraMm, alturaMm,
      fundo: 'sem', imagens: [...fundo, ...col.imagens], camadas: col.camadas, titulo })
  } catch (e) { console.warn('imprimir mapa', e) }
  _carProgresso(ov, 1, 1); ov.remove()
  if (!mapa) { try { win.close() } catch (_) {} ; toast('Não foi possível montar o mapa.', 'error'); return }

  const falhas = [...fundo, ...col.imagens].filter(s => s.ok === false).map(s => s.nome)
  const rotuloImg = (document.getElementById('cart-img-ctrl')?.textContent || '').trim()
  const base = (typeof MODOS_MAPA !== 'undefined' && MODOS_MAPA[modoMapaAtual]?.label) || ''
  const avisos = []
  if (falhas.length) avisos.push(`Não entraram na folha (o servidor não liberou a imagem): ${falhas.join(', ')}.`)
  if (col.cortado) avisos.push(`Havia mais de ${MI_MAX_FEICOES.toLocaleString('pt-BR')} desenhos na tela; aproxime o mapa para imprimir todos.`)
  const corpo = `<figure class="carta-fig">${mapa.svg}
      <figcaption class="carta-fonte">${_carEsc(Carta.fonteTexto('sem', mapa.zona).replace('Sem imagem de fundo.', ''))}
        ${fundoTela && base ? `Fundo: ${_carEsc(base)}.` : 'Sem fundo.'}${rotuloImg ? ' ' + _carEsc(rotuloImg) + '.' : ''}</figcaption></figure>
    ${_miLegendaHTML(CART.itensLegenda ? CART.itensLegenda() : [])}
    ${obs ? `<p class="mi-obs">${_carEsc(obs)}</p>` : ''}
    ${avisos.map(a => `<p class="mi-aviso">${_carEsc(a)}</p>`).join('')}`
  FolhaA4.escrever(win, { titulo, selo: 'Mapa Interativo', tema: 'atividades', corpo, paisagem,
    css: Carta.css + `.mi-leg{display:grid;grid-template-columns:repeat(auto-fill,minmax(52mm,1fr));gap:1mm 4mm;margin-top:2mm;font-size:8pt;color:#1f2937;break-inside:avoid}
.mi-leg-i{display:flex;align-items:center;gap:1.5mm;min-width:0}
.mi-leg-i span{overflow-wrap:break-word;min-width:0}
.cart-leg-degrade{display:flex;align-items:center;gap:1.5mm;flex-wrap:wrap}
.cart-leg-degrade-rot{display:flex;justify-content:space-between;width:32mm;font-size:7pt;color:#6b7280}
.mi-obs{font-size:9pt;color:#1f2937;margin:2mm 0 0}
.mi-aviso{font-size:8pt;color:#92400e;margin:1mm 0 0}`, nomeArquivo: 'mapa' })
}
