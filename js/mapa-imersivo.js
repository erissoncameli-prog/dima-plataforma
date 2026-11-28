// ── DIMA · Mapa Interativo — tela cheia imersiva (etapa 6, A8) ────────────
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
// Na tela cheia (computador): o mapa ocupa tudo, o painel lateral vira uma
// gaveta de vidro sobre o mapa (botão "Painel"), com alfinete para ficar aberta;
// sem alfinete, clicar no mapa fecha a gaveta. Tecla F liga/desliga a tela cheia
// (fora de campo de texto e sem janela aberta). No celular segue a folha de baixo.
// A gaveta mora dentro de .mapa-container (irmã do #mapa, que tem z-index 0):
// fica acima do mapa e abaixo das janelas (car-ov, 9999) e painéis do CAR (600).

function mpImersivoMontar() {
  // os botões moram na linha das abas, à direita (no canto do mapa cobririam o seletor de fundo)
  const cont = document.querySelector('.mlb-faixa') || document.querySelector('.mapa-container')
  if (!cont || document.getElementById('mp-gaveta-ctrl')) return
  const ctrl = document.createElement('div')
  ctrl.id = 'mp-gaveta-ctrl'; ctrl.className = 'mp-gaveta-ctrl'
  ctrl.innerHTML = `<button type="button" id="mp-gaveta-btn" aria-expanded="false" aria-controls="mapa-painel" title="Mostrar ou esconder o painel (filtros, camadas, pontos)">${mpIc('camadas')}<span>Painel</span></button>
    <button type="button" id="mp-gaveta-pino" aria-pressed="false" title="Fixar o painel aberto">${mpIc('alfinete')}<span class="sr-only">Fixar o painel</span></button>`
  cont.appendChild(ctrl)
  ctrl.querySelector('#mp-gaveta-btn').addEventListener('click', () => mpGaveta(!document.body.classList.contains('mp-gaveta-aberta')))
  ctrl.querySelector('#mp-gaveta-pino').addEventListener('click', () => mpPino(!document.body.classList.contains('mp-gaveta-fixa')))
  let fixa = false
  try { fixa = localStorage.getItem('dima_mapa_pino') === '1' } catch (e) {}
  mpPino(fixa, true)
  if (typeof mapaL !== 'undefined' && mapaL) mapaL.on('click', () => { if (document.body.classList.contains('mapa-cheio') && !document.body.classList.contains('mp-gaveta-fixa')) mpGaveta(false) })
}

function mpGaveta(abrir) {
  document.body.classList.toggle('mp-gaveta-aberta', !!abrir)
  document.getElementById('mp-gaveta-btn')?.setAttribute('aria-expanded', String(!!abrir))
}

function mpPino(fixar, semSalvar) {
  document.body.classList.toggle('mp-gaveta-fixa', !!fixar)
  const b = document.getElementById('mp-gaveta-pino')
  if (b) { b.setAttribute('aria-pressed', String(!!fixar)); b.title = fixar ? 'Soltar o painel (fecha ao clicar no mapa)' : 'Fixar o painel aberto' }
  if (fixar && document.body.classList.contains('mapa-cheio')) mpGaveta(true)
  if (!semSalvar) try { localStorage.setItem('dima_mapa_pino', fixar ? '1' : '0') } catch (e) {}
}

// chamado por alternarTelaCheia
function mpImersivoAoAlternar(ligar) {
  if (!ligar) { mpGaveta(false); return }
  mpGaveta(document.body.classList.contains('mp-gaveta-fixa'))
}

// Tecla F: liga/desliga a tela cheia
document.addEventListener('keydown', e => {
  if ((e.key !== 'f' && e.key !== 'F') || e.ctrlKey || e.metaKey || e.altKey) return
  const t = e.target
  if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return
  if (document.querySelector('.modal-overlay[style*="flex"]')) return
  if (typeof alternarTelaCheia !== 'function') return
  e.preventDefault()
  alternarTelaCheia()
})
