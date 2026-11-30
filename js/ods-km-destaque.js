// ODS e metas Kunming-Montreal em destaque — peça única usada pela Visão Geral (guia
// Ligações ODS e KM) e pela Matriz. Clicar num ODS ou numa meta: o ladrilho cresce do
// lugar onde estava, vira um cubo 3D que gira devagar e a janela flutuante explica o
// que ele significa. Esc, clicar fora ou o X fecham e o cubo volta para o lugar.
// Com "reduzir movimento" no aparelho, o cubo aparece parado, sem zoom nem giro.
// Imagens: ODS = odsImgSrc (oficiais da ONU); meta KM = kmImgSrc (desenho próprio,
// assets/km/pt, gerado por scripts/gerar-icones-km.js). CSS em css/ods-km-destaque.css.
;(function () {
  'use strict'

  // cor do grupo oficial da meta: 1–8 reduzir as ameaças, 9–13 atender às pessoas, 14–23 ferramentas
  function kmCor(n) { n = parseInt(n, 10); return n <= 8 ? '#0E6E6B' : n <= 13 ? '#2F7D32' : '#2B5C8A' }
  function src(tipo, n) {
    if (tipo === 'o') return typeof odsImgSrc === 'function' ? odsImgSrc(n) : '../assets/sdg/pt/sdg-' + parseInt(n, 10) + '.jpg'
    return typeof kmImgSrc === 'function' ? kmImgSrc(n) : '../assets/km/pt/km-' + parseInt(n, 10) + '.svg'
  }
  function e(s) { return typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  var SEM_IMG = 'this.parentNode&&this.parentNode.classList.add(\'sem-img\');this.remove()'

  // ladrilho pequeno (22 px) para listas; com `botao`, abre o destaque ao clicar
  function chip(tipo, n, cor, titulo, botao) {
    var c = tipo === 'o' ? (cor || '#555') : kmCor(n)
    var nome = (tipo === 'o' ? 'ODS ' : 'Meta Kunming-Montreal ') + n + (titulo ? ' · ' + titulo : '')
    var corpo = e(n) + '<img src="' + e(src(tipo, n)) + '" alt="" loading="lazy" onerror="' + SEM_IMG + '">'
    return botao
      ? '<button type="button" class="ok-chip" style="--c:' + c + '" data-okd="' + tipo + ':' + e(n) + '" title="' + e(nome) + '" aria-label="' + e(nome) + ' — ver em destaque">' + corpo + '</button>'
      : '<span class="ok-chip" style="--c:' + c + '" title="' + e(nome) + '">' + corpo + '</span>'
  }

  var ov, pos, cubo, pop, atual = null, reduz = false

  function montar() {
    if (ov) return
    ov = document.createElement('div')
    ov.className = 'ok-ov'
    ov.hidden = true
    ov.innerHTML = '<div class="ok-veu"></div>'
      + '<div class="ok-pos" aria-hidden="true" title="Clique para pausar ou continuar o giro"><div class="ok-cubo"></div><div class="ok-chao"></div></div>'
      + '<div class="ok-pop" role="dialog" aria-modal="true" aria-labelledby="ok-tit">'
      + '<button type="button" class="ok-x" aria-label="Fechar"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
      + '<span class="ok-rot"></span><h2 id="ok-tit"></h2><p class="ok-txt"></p><div class="ok-nums"></div><div class="ok-lista"></div><div class="ok-acoes"></div></div>'
    document.body.appendChild(ov)
    pos = ov.querySelector('.ok-pos'); cubo = ov.querySelector('.ok-cubo'); pop = ov.querySelector('.ok-pop')
    ov.querySelector('.ok-veu').addEventListener('click', fechar)
    ov.querySelector('.ok-x').addEventListener('click', fechar)
    pos.addEventListener('click', function () { pos.classList.toggle('pausa') })
    window.addEventListener('resize', function () { if (atual) posicionar() })
  }

  function posicionar() {
    var W = window.innerWidth, H = window.innerHeight, cel = W < 700
    var S = Math.round(cel ? Math.min(132, W * .36) : Math.min(190, H * .3))
    pos.style.setProperty('--s', S + 'px')
    var pw = Math.min(400, W - 32), ph = pop.offsetHeight || 320, cx, cy, px, py
    if (cel) {
      cx = (W - S) / 2; cy = Math.max(28, H * .07)
      px = (W - pw) / 2; py = cy + S * 1.55
      if (py + ph > H - 12) py = Math.max(12, H - ph - 12)
    } else {
      var tot = S + 70 + pw
      cx = (W - tot) / 2; cy = (H - S) / 2 - 10
      px = cx + S + 70; py = Math.max(16, Math.min(H - ph - 16, (H - ph) / 2))
    }
    pos.style.left = cx + 'px'; pos.style.top = cy + 'px'
    pop.style.left = px + 'px'; pop.style.top = py + 'px'
    return S
  }

  function voo(de, S, ida) {
    var r = de.getBoundingClientRect(), p = pos.getBoundingClientRect()
    var t = 'translate(' + (r.left - p.left) + 'px,' + (r.top - p.top) + 'px) scale(' + (Math.max(r.width, r.height) / S) + ')'
    var q = ida ? [{ transform: t, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }]
      : [{ transform: 'none', transformOrigin: '0 0' }, { transform: t, transformOrigin: '0 0', opacity: .6 }]
    return pos.animate(q, { duration: ida ? 560 : 380, easing: ida ? 'cubic-bezier(.2,.8,.2,1)' : 'cubic-bezier(.4,0,.2,1)' })
  }

  // ponto de onde o cubo sai e para onde volta: o desenho do ladrilho (de) ou o próprio botão (origem)
  function alvo(o) { return o.de && o.de.isConnected ? o.de : (o.origem && o.origem.isConnected ? o.origem : null) }

  // o: { tipo:'o'|'k', n, cor, rotulo, titulo, texto, numeros:[{v,r}], lista:[{cod,tx,fn}], mais, acoes:[{rotulo,pri,fn}],
  //      origem (foco volta para ele), de (desenho do ladrilho, opcional), aoFechar }
  function destacar(o) {
    montar()
    if (atual) fecharJa()
    reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    atual = o
    var c = o.tipo === 'o' ? (o.cor || '#555') : kmCor(o.n)
    var face = '<img src="' + e(src(o.tipo, o.n)) + '" alt="" onerror="this.remove()"><b>' + e(o.n) + '</b>'
    cubo.style.setProperty('--c', c)
    cubo.innerHTML = [1, 2, 3, 4].map(function (k) { return '<div class="ok-f f' + k + '" style="--c:' + c + '">' + face + '</div>' }).join('')
      + '<div class="ok-f f5" style="--c:' + c + '"></div><div class="ok-f f6" style="--c:' + c + '"></div>'
    cubo.classList.remove('gira'); pos.classList.remove('pausa')
    pop.querySelector('.ok-rot').textContent = o.rotulo || ''
    pop.querySelector('#ok-tit').textContent = o.titulo || ''
    var tx = pop.querySelector('.ok-txt'); tx.textContent = o.texto || ''; tx.hidden = !o.texto
    var nums = pop.querySelector('.ok-nums')
    nums.innerHTML = (o.numeros || []).map(function (x) { return '<div><b>' + e(x.v) + '</b><span>' + e(x.r) + '</span></div>' }).join('')
    nums.hidden = !(o.numeros || []).length
    var li = pop.querySelector('.ok-lista')
    li.innerHTML = (o.lista || []).map(function (x, k) {
      var corpo = (x.cod ? '<span class="cod">' + e(x.cod) + '</span>' : '') + '<span>' + e(x.tx) + '</span>'
      return x.fn ? '<button type="button" data-k="' + k + '">' + corpo + '</button>' : '<div>' + corpo + '</div>'
    }).join('') + (o.mais ? '<div class="mais">' + e(o.mais) + '</div>' : '')
    li.hidden = !li.innerHTML
    li.querySelectorAll('button[data-k]').forEach(function (b) {
      b.addEventListener('click', function () { var f = o.lista[+b.dataset.k].fn; fechar(); f() })
    })
    var ac = pop.querySelector('.ok-acoes')
    ac.innerHTML = (o.acoes || []).map(function (a, k) { return '<button type="button" class="btn ' + (a.pri ? 'btn-primary' : 'btn-secondary') + '" data-k="' + k + '">' + e(a.rotulo) + '</button>' }).join('')
    ac.hidden = !(o.acoes || []).length
    ac.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { var f = o.acoes[+b.dataset.k].fn; fechar(); if (f) f() })
    })
    pop.classList.remove('flutua')
    ov.hidden = false
    var S = posicionar()
    requestAnimationFrame(function () {
      ov.classList.add('aberto')
      if (!reduz) setTimeout(function () { if (atual === o) pop.classList.add('flutua') }, 700)
    })
    var giro = function () { if (atual === o && !reduz) cubo.classList.add('gira') }
    if (!reduz && alvo(o) && pos.animate) voo(alvo(o), S, true).onfinish = giro
    else giro()
    pop.querySelector('.ok-x').focus()
  }

  function fecharJa() {
    var o = atual; atual = null
    ov.classList.remove('aberto'); pop.classList.remove('flutua'); cubo.classList.remove('gira')
    ov.hidden = true
    return o
  }

  function fechar() {
    if (!atual) return
    var o = atual
    var fim = function () {
      if (atual !== o) return
      fecharJa()
      if (o.origem && o.origem.isConnected && o.origem.focus) o.origem.focus({ preventScroll: true })
      if (o.aoFechar) o.aoFechar()
    }
    ov.classList.remove('aberto'); pop.classList.remove('flutua'); cubo.classList.remove('gira')
    if (!reduz && alvo(o) && pos.animate) voo(alvo(o), pos.getBoundingClientRect().width, false).onfinish = fim
    else fim()
  }

  // Esc fecha e Tab fica preso na janela (captura: as telas não recebem a tecla enquanto ela está aberta)
  document.addEventListener('keydown', function (ev) {
    if (!atual) return
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); fechar(); return }
    if (ev.key === 'Tab') {
      var f = [].slice.call(pop.querySelectorAll('button')).filter(function (b) { return !b.closest('[hidden]') })
      var i = f.indexOf(document.activeElement)
      if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus() }
      else if (!ev.shiftKey && (i === f.length - 1 || i < 0)) { ev.preventDefault(); f[0].focus() }
    }
  }, true)

  window.OdsKm = { destacar: destacar, fechar: fechar, chip: chip, kmCor: kmCor, src: src, aberto: function () { return !!atual } }
})()
