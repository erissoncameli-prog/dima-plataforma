// QR projetado (Pulso da Equipe e Lista de presença) — peça comum às duas telas.
// Plataforma Inteligente de Gestão de Projetos · Concepção e Desenvolvimento: Erisson Cameli Santiago · © 2025–2026
//
// QrProjecao.abrir(el)  — el = a janela do QR (classe qrp; o conteúdo de antes fica em .qrp-meio).
//   · Cabeçalho: logos do topo (Governo do Acre, SEMA) à esquerda e a do projeto à direita, versão de fundo escuro;
//     rodapé: parceiros numa faixa clara única. Tudo de Dados do sistema por DimaLogos (nunca caminho fixo).
//   · Cubos dos ODS e das metas Kunming-Montreal do projeto (os que têm indicador na Matriz: matriz_itens.ods/metas_km)
//     flutuam devagar pelas laterais, girando em 3D, em ordem aleatória. Antes de cada trecho o caminho é medido contra
//     o título, o QR, o contador, as logos e os botões: o cubo só anda por onde não cobre nada disso.
//   · "Reduzir movimento" no aparelho: cubos parados. Tela estreita (≤ 760 px): sem cubos (CSS).
// QrProjecao.fechar(el) — para a animação e libera a camada.
;(function (g) {
  const KM_COR = n => n <= 8 ? '#0E6E6B' : n <= 13 ? '#2F7D32' : '#2B5C8A' // grupos do Marco Global (= OdsKm.kmCor)
  const ODS_COR_PADRAO = '#1F4E2C'
  const MAX_CUBOS = 16, TROCA_MS = 18000, FOLGA = 18

  // ── dados: ODS e metas KM do projeto (uma leitura por página) ─────────────────
  let dadosP = null
  function dados () {
    if (dadosP) return dadosP
    dadosP = (async () => {
      if (typeof db === 'undefined') return []
      const [ri, ro] = await Promise.all([
        db.from('matriz_itens').select('ods,metas_km').eq('ativo', true),
        db.from('ods_refs').select('numero,cor'),
      ])
      if (ri.error) return []
      const cor = {}; (ro.data || []).forEach(o => { cor[parseInt(o.numero, 10)] = o.cor })
      const ods = new Set(), km = new Set()
      ;(ri.data || []).forEach(i => {
        ;(i.ods || []).forEach(n => { n = parseInt(n, 10); if (n > 0) ods.add(n) })
        ;(i.metas_km || []).forEach(n => { n = parseInt(n, 10); if (n > 0) km.add(n) })
      })
      const ok = c => /^#[0-9a-f]{6}$/i.test(c || '')
      return [...[...ods].map(n => ({ t: 'o', n, c: ok(cor[n]) ? cor[n] : ODS_COR_PADRAO })),
              ...[...km].map(n => ({ t: 'k', n, c: KM_COR(n) }))]
    })().catch(() => [])
    return dadosP
  }
  const src = it => it.t === 'o'
    ? (typeof odsImgSrc === 'function' ? odsImgSrc(it.n) : '../assets/sdg/pt/sdg-' + it.n + '.jpg')
    : (typeof kmImgSrc === 'function' ? kmImgSrc(it.n) : '../assets/km/pt/km-' + it.n + '.svg')
  const rotulo = it => (it.t === 'o' ? 'ODS ' : 'Meta KM ') + it.n

  // ── logos ──────────────────────────────────────────────────────────────────
  async function pintarLogos (el) {
    if (typeof DimaLogos === 'undefined') return
    let topo = el.querySelector(':scope > .qrp-topo'), parc = el.querySelector(':scope > .qrp-parc')
    if (!topo) {
      topo = document.createElement('header'); topo.className = 'qrp-topo'
      topo.innerHTML = '<div class="qrp-inst"></div><div class="qrp-proj"></div>'
      el.insertBefore(topo, el.querySelector(':scope > .qrp-meio'))
    }
    if (!parc) {
      parc = document.createElement('footer'); parc.className = 'qrp-parc'
      parc.innerHTML = '<div class="qrp-faixa"></div>'; el.appendChild(parc)
    }
    const desenhar = L => {
      const H = window.innerHeight
      const hTopo = Math.round(Math.min(60, Math.max(30, H * 0.06)))
      const hProj = Math.round(Math.min(100, Math.max(48, H * 0.11)))
      const hParc = Math.round(Math.min(26, Math.max(15, H * 0.028)))
      topo.querySelector('.qrp-inst').innerHTML = DimaLogos.lista(L.topo, 'escuro', { altura: hTopo }).join('')
      topo.querySelector('.qrp-proj').innerHTML = L.projeto ? DimaLogos.img(L.projeto, 'escuro', { altura: hProj }) : ''
      const ls = L.parceiros || [], todosEscuros = ls.length && ls.every(l => l.url_escuro)
      const fundo = todosEscuros ? 'escuro' : 'claro'
      const it = ls.map(l => {
        const h = Math.round(hParc * DimaLogos.escalaParceiro(l))
        return DimaLogos.img(l, fundo, { altura: h, tamanho: false, estilo: 'max-width:' + Math.round(h * 4) + 'px' })
      }).filter(Boolean)
      const fx = parc.querySelector('.qrp-faixa')
      fx.innerHTML = it.join(''); fx.classList.toggle('sem-faixa', !!todosEscuros); parc.hidden = !it.length
    }
    desenhar(DimaLogos.agora())
    try { desenhar(await DimaLogos.carregar()) } catch (e) {}
  }

  // ── QR do maior tamanho que cabe entre o cabeçalho e o rodapé (máx. 56% da altura, mín. 180 px) ──
  function ajustarQR (el) {
    const meio = el.querySelector(':scope > .qrp-meio'), img = meio && meio.querySelector('[class$="-qr-cartao"] img')
    if (!img) return
    let w = Math.round(Math.min(window.innerHeight * 0.56, window.innerWidth * 0.72))
    el.style.setProperty('--qrp-qr', w + 'px')
    const sobra = () => meio.clientHeight - [...meio.children].reduce((t, c) => {
      const cs = getComputedStyle(c); return t + c.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom)
    }, 0) - 16 - 8 * (meio.children.length - 1)
    const falta = -sobra()
    if (falta > 0) { w = Math.max(180, w - falta); el.style.setProperty('--qrp-qr', w + 'px') }
  }

  // ── geometria: onde um cubo pode ficar sem cobrir o que importa ──────────────
  function obstaculos (el) {
    const rs = []
    const add = n => { const r = n.getBoundingClientRect(); if (r.width && r.height) rs.push(r) }
    el.querySelectorAll(':scope > .qrp-meio > *, .qrp-topo img, .qrp-topo .dima-placa, .qrp-faixa, :scope > button, :scope > div > button').forEach(add)
    return rs
  }
  function livre (x, y, h, rs, W, H) {
    if (x - h < 4 || y - h < 4 || x + h > W - 4 || y + h > H - 4) return false
    for (const r of rs) {
      if (x + h > r.left - FOLGA && x - h < r.right + FOLGA && y + h > r.top - FOLGA && y - h < r.bottom + FOLGA) return false
    }
    return true
  }
  function caminhoLivre (x0, y0, x1, y1, h, rs, W, H) {
    const d = Math.hypot(x1 - x0, y1 - y0), passos = Math.max(1, Math.ceil(d / 8))
    for (let i = 1; i <= passos; i++) {
      const t = i / passos
      if (!livre(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, h, rs, W, H)) return false
    }
    return true
  }
  const longeDosOutros = (x, y, c, cubos) => cubos.every(o => o === c || !o.vivo ||
    (Math.hypot(o.tx - x, o.ty - y) > (o.h + c.h) * 1.05 && Math.hypot(o.x - x, o.y - y) > (o.h + c.h) * 0.9))

  // ── estado da janela aberta ────────────────────────────────────────────────
  let A = null // { el, camada, cubos, fila, raf, troca, onResize, reduz }

  function novoCubo (it, s) {
    const pos = document.createElement('div'); pos.className = 'qrp-pos'
    const r = (a, b) => a + Math.random() * (b - a)
    // eixo de giro aleatório, sempre com um pouco de Y para mostrar as faces de lado
    pos.style.cssText = `--s:${s}px;--ax:${r(-.6, .6).toFixed(2)};--ay:${r(.6, 1).toFixed(2)};--az:${r(-.4, .4).toFixed(2)};` +
      `--d:${Math.round(r(26, 48))}s;--atraso:-${Math.round(r(0, 40))}s;--dir:${Math.random() < .5 ? 'normal' : 'reverse'};--a0:${Math.round(r(10, 40))}deg`
    pos.setAttribute('aria-hidden', 'true')
    pos.innerHTML = '<div class="qrp-cubo"></div>'
    const c = { pos, s, h: s * 0.9, it, x: 0, y: 0, tx: 0, ty: 0, fx: 0, fy: 0, t0: 0, dur: 0, espera: 0, vivo: false }
    faces(c, it)
    return c
  }
  function faces (c, it) {
    c.it = it
    const face = `<img src="${esc(src(it))}" alt="" onerror="this.remove()"><b>${esc(it.n)}</b>`
    c.pos.querySelector('.qrp-cubo').innerHTML = [1, 2, 3, 4, 5, 6]
      .map(k => `<div class="qrp-f f${k}" style="--c:${it.c}">${face}</div>`).join('')
    c.pos.title = rotulo(it)
  }
  function lugarAleatorio (c, rs, W, H) {
    for (let i = 0; i < 80; i++) {
      const x = c.h + Math.random() * (W - 2 * c.h), y = c.h + Math.random() * (H - 2 * c.h)
      if (livre(x, y, c.h, rs, W, H) && longeDosOutros(x, y, c, A.cubos)) return { x, y }
    }
    return null
  }
  function colocar (c, p) {
    c.x = c.tx = c.fx = p.x; c.y = c.ty = c.fy = p.y; c.dur = 0; c.espera = performance.now() + Math.random() * 2500
    c.pos.style.transform = `translate3d(${c.x - c.s / 2}px,${c.y - c.s / 2}px,0)`
  }
  // próximo trecho: ponto livre, caminho livre, a 25–55% da largura de distância no máximo
  function proximo (c, agora, rs, W, H) {
    const alcance = Math.max(120, W * (0.25 + Math.random() * 0.3))
    for (let i = 0; i < 40; i++) {
      const ang = Math.random() * Math.PI * 2, d = 60 + Math.random() * alcance
      const x = c.x + Math.cos(ang) * d, y = c.y + Math.sin(ang) * d
      if (livre(x, y, c.h, rs, W, H) && caminhoLivre(c.x, c.y, x, y, c.h, rs, W, H) && longeDosOutros(x, y, c, A.cubos)) {
        const vel = 10 + Math.random() * 12 // px por segundo: devagar
        c.fx = c.x; c.fy = c.y; c.tx = x; c.ty = y; c.t0 = agora; c.dur = Math.hypot(x - c.x, y - c.y) / vel * 1000
        return
      }
    }
    c.espera = agora + 1500 // sem saída agora: espera um pouco e tenta de novo
  }
  const suave = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

  function quadro (agora) {
    if (!A) return
    const W = window.innerWidth, H = window.innerHeight
    let rs = null
    for (const c of A.cubos) {
      if (!c.vivo) continue
      if (c.dur && agora < c.t0 + c.dur) {
        const t = suave((agora - c.t0) / c.dur)
        c.x = c.fx + (c.tx - c.fx) * t; c.y = c.fy + (c.ty - c.fy) * t
        c.pos.style.transform = `translate3d(${(c.x - c.s / 2).toFixed(1)}px,${(c.y - c.s / 2).toFixed(1)}px,0)`
      } else if (c.dur) {
        c.x = c.tx; c.y = c.ty; c.dur = 0; c.espera = agora + 800 + Math.random() * 3500
      } else if (agora >= c.espera) {
        rs = rs || obstaculos(A.el); proximo(c, agora, rs, W, H)
      }
    }
    A.raf = requestAnimationFrame(quadro)
  }

  // troca um cubo à vista por um que estava fora (ordem aleatória)
  function trocar () {
    if (!A || !A.fila.length) return
    const vivos = A.cubos.filter(c => c.vivo); if (!vivos.length) return
    const c = vivos[Math.floor(Math.random() * vivos.length)]
    c.pos.classList.remove('on')
    setTimeout(() => {
      if (!A) return
      A.fila.push(c.it); faces(c, A.fila.shift())
      const p = lugarAleatorio(c, obstaculos(A.el), window.innerWidth, window.innerHeight)
      if (p) { colocar(c, p); c.pos.classList.add('on') } else c.vivo = false
    }, 1500)
  }

  // tela mudou de tamanho: logos redesenhadas e cubo que ficou em cima de algo vai para outro lugar
  function reajustar () {
    if (!A) return
    ajustarQR(A.el)
    if (!A.cubos.length) { cubos(A.el); return } // abriu estreita e cresceu
    const W = window.innerWidth, H = window.innerHeight, rs = obstaculos(A.el)
    A.cubos.forEach(c => {
      if (c.vivo && livre(c.x, c.y, c.h, rs, W, H)) { c.dur = 0; c.espera = 0; return } // para onde está e escolhe outro trecho
      const p = lugarAleatorio(c, rs, W, H)
      if (p) { colocar(c, p); c.vivo = true; c.pos.classList.add('on') } else { c.vivo = false; c.pos.classList.remove('on') }
    })
  }

  function embaralhar (a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

  async function cubos (el) {
    const itens = embaralhar((await dados()).slice())
    if (!A || A.el !== el || A.cubos.length || !itens.length || window.innerWidth <= 760) return
    let camada = el.querySelector(':scope > .qrp-cubos')
    if (!camada) { camada = document.createElement('div'); camada.className = 'qrp-cubos'; el.insertBefore(camada, el.firstChild) }
    camada.innerHTML = ''; A.camada = camada
    const W = window.innerWidth, H = window.innerHeight, rs = obstaculos(el)
    const base = Math.min(96, Math.max(56, H * 0.1))
    // quantos cabem: área livre medida numa grade, ~1 cubo a cada 2,4 lados
    const passo = base * 2.4; let cabe = 0
    for (let y = passo / 2; y < H; y += passo) for (let x = passo / 2; x < W; x += passo) if (livre(x, y, base * 0.9, rs, W, H)) cabe++
    const n = Math.min(MAX_CUBOS, itens.length, cabe)
    A.fila = itens.slice(n)
    for (let i = 0; i < n; i++) {
      const c = novoCubo(itens[i], Math.round(base * (0.75 + Math.random() * 0.4)))
      A.cubos.push(c); camada.appendChild(c.pos)
      const p = lugarAleatorio(c, rs, W, H)
      if (!p) continue
      colocar(c, p); c.vivo = true
      c.pos.style.zIndex = String(c.s) // maior = mais perto, passa na frente
      setTimeout(() => c.pos.classList.add('on'), 200 + i * 180)
    }
    if (A.reduz) return // parados
    A.raf = requestAnimationFrame(quadro)
    if (A.fila.length) A.troca = setInterval(trocar, TROCA_MS)
  }

  async function abrir (el) {
    fechar()
    el.classList.add('qrp')
    const reduz = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    let t = 0
    const onResize = () => { clearTimeout(t); t = setTimeout(() => { pintarLogos(el).then(reajustar) }, 200) }
    A = { el, camada: null, cubos: [], fila: [], raf: 0, troca: 0, onResize, reduz }
    window.addEventListener('resize', onResize)
    await pintarLogos(el)
    await esperarImagens(el)
    if (!A || A.el !== el) return
    ajustarQR(el)
    // espera o QR e as logos assentarem para medir os obstáculos
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    if (A && A.el === el) cubos(el)
  }

  // logos com altura fixa já ocupam o lugar; espera só o que falta carregar (no máximo 1,5 s)
  function esperarImagens (el) {
    const pend = [...el.querySelectorAll('.qrp-topo img, .qrp-faixa img')].filter(i => !i.complete)
    if (!pend.length) return Promise.resolve()
    return Promise.race([Promise.all(pend.map(i => new Promise(r => { i.onload = i.onerror = r }))), new Promise(r => setTimeout(r, 1500))])
  }

  function fechar () {
    if (!A) return
    cancelAnimationFrame(A.raf); clearInterval(A.troca)
    window.removeEventListener('resize', A.onResize)
    if (A.camada) A.camada.innerHTML = ''
    A = null
  }

  function esc (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }

  g.QrProjecao = { abrir, fechar }
})(window)
