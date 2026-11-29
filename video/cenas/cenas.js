// Motion design do vídeo publicitário — GSAP numa linha do tempo pausada.
// Cada quadro é desenhado por window.__render(t): tl.seek(t) + efeitos procedurais (partículas, legenda).
// Os tempos vêm de build/linha.json (gerado da locução), então voz, legenda e imagem andam juntas.
;(async function () {
  // ?linha=corte30 lê outra montagem (build/corte30/linha.json), com as mesmas telas
  const LINHA = new URLSearchParams(location.search).get('linha')
  const L = await (await fetch(LINHA ? `../build/${LINHA}/linha.json` : '../build/linha.json')).json()
  const CURTO = L.total < 45                       // corte curto: fecho com frase e logos juntos
  // formato: horizontal 1920×1080 (padrão) ou vertical 1080×1920 (?formato=vertical, Reels/TikTok/Shorts)
  const V = new URLSearchParams(location.search).get('formato') === 'vertical'
  const W = V ? 1080 : 1920, H = V ? 1920 : 1080
  if (V) document.documentElement.classList.add('v')
  const G = (hz, vt) => (V ? vt : hz)
  // tela padrão de cada cena: à direita no horizontal; no vertical, no meio, entre o título e a legenda
  const STD = G({ x: 1250, y: 470, w: 1060 }, { x: 540, y: 1022, w: 960, h: 740 })
  const C = Object.fromEntries(L.cenas.map(c => [c.id, c]))
  // numeração dos módulos (01, 02…) segue a ordem da montagem
  const MODS = L.cenas.map(c => c.id).filter(i => !['pergunta', 'gancho', 'marca', 'seguranca', 'fecho'].includes(i))
  const num = id => MODS.indexOf(id) + 1
  const tl = gsap.timeline({ paused: true })
  const PROC = []                                  // desenhos procedurais por quadro (texto digitado, luz nos fios): função do tempo
  const palco = document.getElementById('palco'), cenasEl = document.getElementById('cenas')
  const T = n => '../build/telas/' + n + '.png'
  const iniciados = new WeakSet()
  // fromTo sem render imediato; o 1º tween de cada alvo define o estado inicial (antes dele, o alvo fica como no "de")
  const ft = (alvo, de, para, em) => {
    for (const a of (alvo.length !== undefined && !alvo.nodeType ? [...alvo] : [alvo])) if (a && !iniciados.has(a)) { iniciados.add(a); gsap.set(a, de) }
    return tl.fromTo(alvo, de, { ...para, immediateRender: false }, em)
  }

  // tempo da palavra falada (para sincronizar chips e zooms com a voz)
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  function wt(id, palavra, n = 0) {
    const c = C[id], alvo = norm(palavra)
    const hits = c.palavras.filter(p => norm(p.w).startsWith(alvo))
    return hits[n] ? hits[n].ini : c.voz + 0.6
  }

  const IC = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    moeda: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.2-1.6M12 6v2m0 8v2"/>',
    relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    chave: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 2 2m-5 1 2 2"/>',
    digital: '<path d="M12 11v4M8.5 8.5A5 5 0 0 1 17 12v1.5M7 12c0 3.5 1 5.5 2.5 7.5M12 3a9 9 0 0 1 9 9v1M3 12a9 9 0 0 1 3-6.7M15.5 20a14 14 0 0 0 1.4-4"/>',
    hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    semRede: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.1-1.6M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8A15 15 0 0 0 10.7 5M12 20h.01"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
    cadeado: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    escudo: '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    olho: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>',
    caixa: '<path d="m21 8-9-5-9 5 9 5z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    clipe: '<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
    seta: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 5 5v6"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4"/>',
  }
  const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`
  const el = (html, pai) => { const d = document.createElement('div'); d.innerHTML = html.trim(); const e = d.firstElementChild; (pai || cenasEl).appendChild(e); return e }

  // ── componentes ─────────────────────────────────────────────────────────────
  const BARRA = 34
  function tela(pai, { img, x, y, w, h, url = 'plataforma de gestão de projetos', ry = -14, rx = 4, hl = [], pulsos = [] }) {
    h = Math.round(h || w * 0.625)
    const iw = Math.max(w, h / 0.625), ih = iw * 0.625          // a captura (16:10) cobre a janela, como object-fit: cover
    if (V) { ry *= .45; rx = 6 }
    const d = el(`<div class="dev" style="left:${x - w / 2}px;top:${y - (h + BARRA) / 2}px;width:${w}px;height:${h + BARRA}px">
      <div class="dev-bar"><i></i><i></i><i></i><span>${url}</span></div>
      <div class="dev-tela" style="width:${w}px;height:${h}px"><div class="zoom" style="width:${iw}px;height:${ih}px"><img src="${T(img)}">
        ${hl.map((r, i) => `<div class="hl" data-i="${i}" style="left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%"></div>`).join('')}
        ${pulsos.map(p => `<div class="pulso" style="left:${p[0] * 100}%;top:${p[1] * 100}%"></div>`).join('')}
      </div><div class="brilho"></div></div></div>`, pai)
    gsap.set(d, { rotationY: ry, rotationX: rx, transformPerspective: 2400 })
    return { d, w, h, iw, ih, zoom: d.querySelector('.zoom'), hls: [...d.querySelectorAll('.hl')], pulsos: [...d.querySelectorAll('.pulso')] }
  }
  // câmera dentro da tela: centra o ponto (fx, fy) com escala s
  function camera(t, chaves) {
    const pos = ({ s, x, y }) => ({ scale: s, x: gsap.utils.clamp(t.w - t.iw * s, 0, t.w / 2 - x * t.iw * s), y: gsap.utils.clamp(t.h - t.ih * s, 0, t.h / 2 - y * t.ih * s) })
    gsap.set(t.zoom, pos(chaves[0]))
    let fimAnt = -1
    for (let i = 1; i < chaves.length; i++) {
      const k = chaves[i], d = k.d || 1.1, ini = Math.max(k.t, fimAnt)
      tl.fromTo(t.zoom, pos(chaves[i - 1]), { ...pos(k), duration: d, ease: k.ease || 'power3.inOut', immediateRender: false }, ini)
      fimAnt = ini + d
    }
  }
  function realce(t, i, de, ate) {
    const h = t.hls[i]; if (!h) return
    ft(h, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: .35, ease: 'power2.out' }, de)
    tl.to(h, { opacity: 0, duration: .3 }, ate)
  }
  function esquerda(pai, { n, kicker, titulo, chips = [] }) {
    const e = el(`<div class="esq"><div class="kicker"><b>${String(n).padStart(2, '0')}</b><i></i>${kicker}</div><div class="titulo">${titulo}</div>
      <div class="chips">${chips.map(c => `<div class="chip"><span class="ic">${ic(c.ic || 'check')}</span>${c.tx}</div>`).join('')}</div></div>`, pai)
    return { e, k: e.querySelector('.kicker'), t: e.querySelector('.titulo'), chips: [...e.querySelectorAll('.chip')], box: e.querySelector('.chips') }
  }
  function entradaEsq(E, a, tempos) {
    ft(E.k, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: .6, ease: 'power3.out' }, a + .1)
    ft(E.t, { opacity: 0, y: 34, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .8, ease: 'power3.out' }, a + .22)
    E.chips.forEach((c, i) => ft(c, { opacity: 0, x: -30, scale: .9 }, { opacity: 1, x: 0, scale: 1, duration: .5, ease: 'back.out(2)' }, tempos[i]))
  }
  function entradaTela(t, a, f, ry = -14, ryFim = -7) {
    if (V) { ry *= .45; ryFim *= .45 }
    ft(t.d, { rotationY: ry - 16, z: -420, opacity: 0, filter: 'blur(14px)' }, { rotationY: ry, z: 0, opacity: 1, filter: 'blur(0px)', duration: 1.15, ease: 'expo.out' }, a - .1)
    tl.to(t.d, { rotationY: ryFim, duration: f - a - 1, ease: 'sine.inOut' }, a + 1.05)
  }
  function cena(id) { return el(`<div class="cena" id="c-${id}"></div>`) }

  // transições: a cena que sai cresce e desfoca; a que entra chega em 3D (feito pelos componentes)
  function janela(e, id, entrada = 'padrao') {
    const c = C[id]
    tl.set(e, { opacity: 1 }, c.ini - .3)
    if (entrada === 'padrao') ft(e, { opacity: 0 }, { opacity: 1, duration: .35, ease: 'power1.out' }, c.ini - .3)
    const prox = L.cenas[L.cenas.indexOf(c) + 1]
    if (prox) {
      ft(e, { scale: 1, filter: 'blur(0px)' }, { scale: 1.12, filter: 'blur(16px)', duration: .5, ease: 'power2.in' }, prox.ini - .35)
      tl.to(e, { opacity: 0, duration: .3, ease: 'power1.in' }, prox.ini - .15)
      tl.set(e, { opacity: 0 }, prox.ini + .2)
    }
  }
  const varredura = document.getElementById('varredura'), flash = document.getElementById('flash')
  L.cenas.filter(c => !['pergunta', 'gancho'].includes(c.id) && c !== L.cenas[0]).forEach(c => ft(varredura, { left: -500, opacity: 1 }, { left: W + 300, opacity: 1, duration: .55, ease: 'power2.inOut' }, c.ini - .38))
  iniciados.add(flash)
  function clarao(t, forte = .85) { ft(flash, { opacity: forte }, { opacity: 0, duration: .9, ease: 'power2.out' }, t) }

  // ═══ Cenas (v2: pergunta, esteira dos produtos, e-mail das tarefas, painel público e API) ═══════════════

  // ── 0. PERGUNTA: o caos de planilhas ───────────────────────────────────────
  if (C.pergunta) {
    const c = C.pergunta, e = cena('pergunta'), prox = L.cenas[1]
    tl.set(e, { opacity: 1 }, 0)
    const cel = (v, k) => `<td${/REF/.test(v) ? ' class="ref"' : k ? ' class="tot"' : ''}>${v}</td>`
    const grade = (seed, tot) => {
      let s = seed, r = () => (s = (s * 16807) % 2147483647) / 2147483647, h = ''
      for (let i = 0; i < 6; i++) h += '<tr>' + [0, 1, 2, 3].map(j => cel(i === 2 && j === seed % 4 ? '#REF!' : (r() * 90000 + 800).toLocaleString('pt-BR', { maximumFractionDigits: 0 }))).join('') + '</tr>'
      return h + `<tr>${cel('TOTAL', 1)}${cel('')}${cel('')}${cel(tot, 1)}</tr>`
    }
    const JAN = [
      ['orcamento_final_v3.xlsx', ['Plan1', 'Orçamento (2)', 'NÃO MEXER'], 'R$ 1.284.330', G([120, 90, -7], [40, 250, -6])],
      ['contratos_ATUALIZADO(2).xlsx', ['Contratos', 'Cópia de Contratos'], 'R$ 1.291.870', G([1240, 120, 6], [520, 380, 5])],
      ['produtos_FINAL_revisado.xlsx', ['Entregas', 'Pagos?', 'Plan3'], 'R$ 312.400', G([660, 330, -3], [140, 760, -3])],
      ['saldo_atividades_NOVO.xlsx', ['Saldo', 'Saldo (antigo)'], '#REF!', G([1330, 560, 4], [560, 1080, 4])],
      ['orcamento_final_v3 - Cópia.xlsx', ['Plan1', 'Orçamento (2)'], 'R$ 1.279.990', G([240, 600, 5], [60, 1300, 6])],
    ]
    const jans = JAN.map(([nome, abas, tot, [x, y, r]], i) => el(`<div class="planilha" style="left:${x}px;top:${y}px;transform:rotate(${r}deg)">
      <div class="pl-bar"><span class="pl-ic">X</span>${nome}</div><div class="pl-abas">${abas.map((a, k) => `<span${k ? '' : ' class="on"'}>${a}</span>`).join('')}</div>
      <table>${grade(i + 3, tot)}</table></div>`, e))
    const mail = el(`<div class="pl-mail" style="${G('left:760px;top:40px', 'left:150px;top:600px')}"><b>RE: RE: ENC: planilha atualizada</b>
      <span>Para: equipe do projeto (14) · Anexos: 3</span><p>Pessoal, segue a versão certa (acho). Desconsiderem a anterior.</p></div>`, e)
    const veu = el('<div class="pl-veu"></div>', e)
    const pal = c.palavras.map(p => p.w)
    const q = el(`<div class="pergunta">${pal.map(w => `<span${/planilhas|resta/i.test(w) ? ' class="em"' : ''}>${w}</span>`).join(' ')}</div>`, e)
    const ws = [...q.children]
    const tJ = (i) => c.ini + .15 + i * Math.max(.18, (c.voz - c.ini + .9) / 6)
    jans.forEach((j, i) => {
      ft(j, { opacity: 0, scale: .7, y: 120, rotationX: 30 }, { opacity: 1, scale: 1, y: 0, rotationX: 0, duration: .6, ease: 'back.out(1.6)' }, tJ(i))
      tl.to(j, { x: (i % 2 ? -1 : 1) * 26, y: -18, duration: prox.ini - tJ(i) - .6, ease: 'sine.inOut' }, tJ(i) + .6)
    })
    ft(mail, { opacity: 0, x: 160 }, { opacity: 1, x: 0, duration: .55, ease: 'expo.out' }, tJ(5))
    ft(veu, { opacity: 0 }, { opacity: 1, duration: .8 }, c.voz - .2)
    ws.forEach((w, i) => ft(w, { opacity: 0, y: 26, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .35, ease: 'power3.out' }, c.palavras[i].ini - .05))
    // os dois totais que não batem piscam em vermelho na palavra "resta"
    const tots = [jans[0], jans[1]].map(j => j.querySelectorAll('.tot')[1])
    tots.forEach(t => { iniciados.add(t); for (let k = 0; k < 3; k++) ft(t, { boxShadow: 'inset 0 0 0 3px rgba(255,90,90,1)' }, { boxShadow: 'inset 0 0 0 3px rgba(255,90,90,0)', duration: .5 }, wt('pergunta', 'resta') + k * .5) })
    // resposta: o caos se desfaz num brilho verde
    const brilho = el('<div class="brilho-verde"></div>', palco)
    ft(brilho, { opacity: 0, scale: .3 }, { opacity: 1, scale: 1.4, duration: .45, ease: 'power2.out' }, prox.ini - .25)
    tl.to(brilho, { opacity: 0, scale: 2.2, duration: .9, ease: 'power2.in' }, prox.ini + .2)
    tl.to([...jans, mail], { scale: .15, x: 0, y: 0, left: W / 2 - 200, top: H / 2 - 120, rotation: 0, opacity: 0, filter: 'blur(14px)', duration: .6, ease: 'power3.in', stagger: .03 }, prox.ini - .45)
    tl.to(q, { scale: 1.2, opacity: 0, filter: 'blur(16px)', duration: .4, ease: 'power2.in' }, prox.ini - .3)
    tl.to(veu, { opacity: 0, duration: .4 }, prox.ini - .2)
    tl.set(e, { opacity: 0 }, prox.ini + .3)
  }

  // ── 1. GANCHO ───────────────────────────────────────────────────────────────
  if (C.gancho) {
    const c = C.gancho, e = cena('gancho'), prox = L.cenas[L.cenas.indexOf(c) + 1]
    const g = el(`<div class="gancho">
      <div class="frase">Cada <em>real</em> investido.</div><div class="frase">Cada <em>entrega.</em></div><div class="frase">Cada <em>resultado.</em></div>
      <div class="frase so">Em um <em>só lugar.</em></div></div>`, e)
    tl.set(e, { opacity: 1 }, C.pergunta ? c.ini - .1 : 0)
    const fr = [...g.querySelectorAll('.frase')], ts = [wt('gancho', 'cada', 0), wt('gancho', 'cada', 1), wt('gancho', 'cada', 2), wt('gancho', 'em')]
    fr.forEach((f, i) => ft(f, { opacity: 0, scale: 1.35, filter: 'blur(18px)', y: 30 }, { opacity: 1, scale: 1, filter: 'blur(0px)', y: 0, duration: .55, ease: 'expo.out' }, ts[i] - .08))
    tl.to(fr[0], { opacity: .4, duration: .4 }, ts[1]); tl.to(fr[1], { opacity: .4, duration: .4 }, ts[2]); tl.to(fr[2], { opacity: .4, duration: .4 }, ts[3])
    tl.to(fr, { opacity: 1, duration: .3 }, c.fim_voz + .1)
    tl.to(g, { scale: 1.25, opacity: 0, filter: 'blur(20px)', duration: .45, ease: 'power2.in' }, prox.ini - .3)
    tl.set(e, { opacity: 0 }, prox.ini + .2)
    if (!C.marca) clarao(prox.ini, .55)
  }

  // ── 2. MARCA ────────────────────────────────────────────────────────────────
  if (C.marca) {
    const c = C.marca, e = cena('marca')
    const imgs = ['dashboard-financiadores', 'prod-leitura', 'mapa-mon', 'tarefa-email-coment', 'tdr-doc', 'dashboard-operacional', 'prod-conf', 'auditoria-chat', 'matriz', 'remanejamentos-pedido', 'tarefas-presencas', 'contratos']
    if (V) imgs.push(...imgs.slice(0, 6))
    const mov = el('<div style="position:absolute;inset:0"></div>', e)
    const parede = el(`<div class="parede">${imgs.map(i => `<img src="../build/telas-mini/${i}.jpg">`).join('')}</div>`, mov)
    el('<div class="parede-veu"></div>', e)
    const mc = el(`<div class="marca-centro"><img class="icone" src="../../assets/marca/icone.svg" alt="">
      <div class="marca-nome">${'Plataforma Inteligente de Gestão de Projetos'.split(' ').map(w => `<span>${w}</span>`).join(' ')}</div>
      <div class="marca-sub">SEMA/AC · Fundo Brasil-ONU · <b>UNESCO</b> · Projeto 218BRA2001</div></div>`, e)
    tl.set(e, { opacity: 1 }, c.ini - .05)
    clarao(c.ini, 1)
    ft(parede, { opacity: 0, y: 300, scale: 1.15 }, { opacity: .95, y: 0, scale: 1, duration: 2, ease: 'expo.out' }, c.ini)
    ft(mov, { x: 0, y: 0 }, { x: 120, y: -260, duration: c.fim - c.ini, ease: 'none' }, c.ini)
    ft(mc.querySelector('img'), { opacity: 0, scale: .6, rotation: -8, filter: 'blur(14px)' }, { opacity: 1, scale: 1, rotation: 0, filter: 'blur(0px)', duration: .9, ease: 'back.out(1.6)' }, c.ini + .15)
    const ws = [...mc.querySelectorAll('.marca-nome span')]
    ws.forEach((w, i) => ft(w, { opacity: 0, y: 40, rotationX: -70 }, { opacity: 1, y: 0, rotationX: 0, duration: .55, ease: 'expo.out' }, Math.max(c.ini + .5, wt('marca', 'plataforma') - .15) + i * .09))
    ft(mc.querySelector('.marca-sub'), { opacity: 0, letterSpacing: '.3em' }, { opacity: 1, letterSpacing: '.08em', duration: 1, ease: 'power3.out' }, c.fim_voz - .3)
    janela(e, 'marca', 'nenhuma')
  }

  // troca de tela no mesmo lugar: a nova chega em 3D, a anterior sai desfocada
  function trocaTela(ant, nova, t, ry = -14) {
    if (V) ry *= .45
    ft(nova.d, { opacity: 0, x: G(140, 60), z: -260, rotationY: ry - 18, filter: 'blur(10px)' }, { opacity: 1, x: 0, z: 0, rotationY: ry, filter: 'blur(0px)', duration: .8, ease: 'expo.out' }, t - .1)
    if (ant) { tl.to(ant.d, { opacity: 0, x: G(-120, -40), filter: 'blur(10px)', duration: .45, ease: 'power2.in' }, t - .15) }
  }

  // ── 3. VISÃO GERAL ──────────────────────────────────────────────────────────
  if (C.visao) {
    const id = 'visao', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Visão Geral', titulo: 'Cada gráfico,<br><em>uma pergunta</em>', chips: [{ tx: 'Ritmo da execução', ic: 'relogio' }, { tx: 'Onde as contratações param', ic: 'lista' }, { tx: 'O que vence no mês', ic: 'alvo' }] })
    const t = tela(e, { img: 'dashboard-financiadores', ...STD, url: 'Visão Geral · Financiadores' })
    const t2 = tela(e, { img: 'dashboard-operacional', ...STD, url: 'Visão Geral · Gestão operacional' })
    const t3 = tela(e, { img: 'dashboard-execucao', ...STD, url: 'Visão Geral · Execução financeira' })
    entradaTela(t, c.ini, c.fim); entradaEsq(E, c.ini, [wt(id, 'ritmo'), wt(id, 'contratacoes'), wt(id, 'vence')])
    gsap.set([t2.d, t3.d], { opacity: 0 })
    trocaTela(t, t2, wt(id, 'contratacoes')); trocaTela(t2, t3, wt(id, 'vence'))
    camera(t, [{ s: 1.1, x: .5, y: .3 }, { t: c.voz + .5, s: 1.5, x: .5, y: .22, d: 1.4 }])
    camera(t2, [{ s: 1.25, x: .5, y: .25 }, { t: wt(id, 'contratacoes') + .4, s: 1.6, x: .42, y: .26, d: 1.2 }])
    camera(t3, [{ s: 1.25, x: .5, y: .2 }, { t: wt(id, 'vence') + .3, s: 1.5, x: .55, y: .45, d: 1.2 }])
  }

  // ── 4. TDR — documento ──────────────────────────────────────────────────────
  if (C.tdrs) {
    const id = 'tdrs', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Termo de referência', titulo: 'Escrito na<br><em>plataforma</em>', chips: [{ tx: 'Modelo oficial PF e PJ', ic: 'doc' }, { tx: 'Revisões, propostas e comentários', ic: 'hist' }, { tx: 'Fase só muda com senha', ic: 'chave' }] })
    const t = tela(e, { img: 'tdr-doc', ...STD, url: 'TDRs · 2.1.2-001 · Documento', hl: [{ x: .175, y: .405, w: .63, h: .08 }, { x: .175, y: .69, w: .63, h: .17 }] })
    entradaTela(t, c.ini, c.fim); entradaEsq(E, c.ini, [wt(id, 'modelo'), wt(id, 'revisao'), c.fim_voz - .2])
    camera(t, [{ s: 1.1, x: .45, y: .4 }, { t: wt(id, 'modelo') - .2, s: 1.55, x: .45, y: .5, d: 1.2 }, { t: wt(id, 'revisao') - .3, s: 1.6, x: .45, y: .74, d: 1.1 }])
    realce(t, 0, wt(id, 'modelo') + .5, wt(id, 'revisao') - .3); realce(t, 1, wt(id, 'revisao') + .6, c.fim - .4)
  }

  // ── 5. CONTRATOS + REMANEJAMENTO ───────────────────────────────────────────
  if (C.contratos) {
    const id = 'contratos', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Contratos e remanejamento', titulo: 'Tudo conectado,<br><em>com rastro</em>', chips: [{ tx: 'Contratos e pagamentos', ic: 'doc' }, { tx: 'Cadeia de assinaturas', ic: 'pessoas' }, { tx: 'Senha confirmada no servidor', ic: 'chave' }] })
    const hash = el(`<div class="hash"><span>SHA-256 · </span><span class="hx"></span></div>`, E.e)
    const t = tela(e, { img: 'contratos', ...G({ x: 1190, y: 420, w: 980 }, { x: 520, y: 880, w: 900, h: 520 }), url: 'Contratos', ry: -12 })
    const t2 = tela(e, { img: 'remanejamentos-pedido', ...G({ x: 1420, y: 600, w: 820 }, { x: 600, y: 1170, w: 760, h: 440 }), url: 'Remanejamento · REM-2026-007', ry: -16 })
    entradaTela(t, c.ini, c.fim, -12, -6); entradaEsq(E, c.ini, [wt(id, 'contratos'), wt(id, 'cadeia'), wt(id, 'senha')])
    ft(t2.d, { opacity: 0, x: 260, z: -300, rotationY: -36 }, { opacity: 1, x: 0, z: G(120, 60), rotationY: G(-16, -7), duration: 1, ease: 'expo.out' }, wt(id, 'remanejar') - .1)
    camera(t, [{ s: 1, x: .5, y: .5 }, { t: c.voz + .3, s: 1.5, x: .55, y: .4, d: 1.6 }])
    camera(t2, [{ s: 1.4, x: .6, y: .4 }, { t: wt(id, 'cadeia') - .2, s: 1.8, x: .62, y: .42, d: 1.2 }])
    const hx = hash.querySelector('.hx'), HX = '9c1e4b7a02d6f35e8a41c7b9d0e2f6a13b58c94e7d21a0f6c3b8e5d47a92f1c0'
    ft(hash, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .4 }, wt(id, 'senha') - .2)
    const st = { n: 0 }; tl.to(st, { n: 44, duration: 1.4, ease: 'none' }, wt(id, 'senha'))
    PROC.push(() => { hx.textContent = HX.slice(0, Math.round(st.n)) })
  }

  // ── 6. PRODUTOS — esteira com travas ───────────────────────────────────────
  if (C.produtos) {
    const id = 'produtos', c = C[id], e = cena(id); janela(e, id)
    const CURTA = !C.marca                                     // corte de 30 s: frase curta, sem a ficha
    const ET = [['Ficha do produto', 'a IA propõe, o responsável confirma', 'ficha'], ['Triagem no envio', 'barra vazio, ilegível ou repetido', 'triagem'],
      ['Leitura item a item', 'mostra o trecho que comprova', 'leitura'], ['Nota técnica e senha', 'quem decide é quem avalia', 'nota'],
      ['Conferência da coordenação', 'Matriz de Resultados e gênero', 'coordenacao']].filter(x => !(CURTA && x[2] === 'coordenacao'))
    const tE = ET.map(x => CURTA && x[2] === 'ficha' ? c.voz + 1.2 : wt(id, x[2]))
    const E = esquerda(e, { n: num(id), kicker: 'Produtos entregues', titulo: 'Nenhuma entrega<br><em>avança sem conferir</em>' })
    E.box.innerHTML = `<div class="trilho"><i class="trilho-linha"><b></b></i>${ET.map((x, i) => `<div class="etapa"><span class="bola"><span class="cad">${ic('cadeado')}</span><span class="ok">${ic('check')}</span></span>
      <span class="et-tx"><b>${x[0]}</b><small>${x[1]}</small></span></div>`).join('')}
      <div class="etapa fim"><span class="bola">${ic('moeda')}</span><span class="et-tx"><b>A pagar · e-mail à UNESCO</b><small>só depois de todas as travas</small></span></div></div>`
    const etapas = [...E.box.querySelectorAll('.etapa')], linha = E.box.querySelector('.trilho-linha b')
    ft(E.k, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: .6, ease: 'power3.out' }, c.ini + .1)
    ft(E.t, { opacity: 0, y: 34, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .8, ease: 'power3.out' }, c.ini + .22)
    etapas.forEach((et, i) => ft(et, { opacity: 0, x: -30 }, { opacity: .38, x: 0, duration: .4, ease: 'power2.out' }, c.ini + .6 + i * .07))
    const tFim = CURTA ? c.fim_voz - .3 : wt(id, 'pagamento')
    ;[...tE, tFim].forEach((t, i) => {
      const et = etapas[i]
      tl.to(et, { opacity: 1, duration: .3 }, t - .1)
      et.classList.add('ativa-' + i)
      const cad = et.querySelector('.cad'), ok = et.querySelector('.ok'), bola = et.querySelector('.bola')
      ft(bola, { scale: 1, boxShadow: '0 0 0 0 rgba(198,243,107,0)' }, { scale: 1.18, boxShadow: '0 0 0 10px rgba(198,243,107,.18)', duration: .25, ease: 'power2.out' }, t - .1)
      tl.to(bola, { scale: 1, boxShadow: '0 0 0 0 rgba(198,243,107,0)', duration: .4 }, t + .2)
      if (cad) { ft(cad, { opacity: 1, scale: 1 }, { opacity: 0, scale: .5, duration: .25 }, t + .05); ft(ok, { opacity: 0, scale: .5 }, { opacity: 1, scale: 1, duration: .3, ease: 'back.out(2.4)' }, t + .15) }
      ft(et.querySelector('.bola'), { background: 'rgba(16,34,24,.9)', borderColor: 'rgba(198,243,107,.22)' }, { background: 'rgba(198,243,107,.24)', borderColor: 'rgba(198,243,107,.9)', duration: .3 }, t)
    })
    const nTot = tE.length
    ft(linha, { scaleY: 0 }, { scaleY: 1 / nTot, duration: .4 }, tE[0])
    tE.slice(1).forEach((t, i) => tl.to(linha, { scaleY: (i + 2) / nTot, duration: .4 }, t))
    tl.to(linha, { scaleY: 1, duration: .4 }, tFim)
    // telas: ficha → triagem → leitura → conferência
    const TL = CURTA ? [['prod-triagem', 'Produtos · Registrar entrega', null], ['prod-leitura', 'Produtos · Leitura da entrega', 'leitura']]
      : [['prod-ficha', 'Produtos · Ficha do produto', null], ['prod-triagem', 'Produtos · Registrar entrega', 'triagem'], ['prod-leitura', 'Produtos · Leitura da entrega', 'leitura'], ['prod-conf', 'Produtos · Conferência de gênero', 'coordenacao']]
    const CAM = { 'prod-ficha': [{ s: 1.25, x: .45, y: .32 }, { s: 1.6, x: .42, y: .45 }], 'prod-triagem': [{ s: 1.2, x: .45, y: .55 }, { s: 1.6, x: .38, y: .7 }],
      'prod-leitura': [{ s: 1.3, x: .7, y: .3 }, { s: 1.95, x: .83, y: .45 }], 'prod-conf': [{ s: 1.25, x: .55, y: .3 }, { s: 1.65, x: .55, y: .4 }] }
    let ant = null
    TL.forEach(([img, url, palavra], i) => {
      const t = tela(e, { img, ...STD, url })
      const t0 = palavra ? wt(id, palavra) : c.ini
      if (!ant) entradaTela(t, c.ini, c.fim); else { gsap.set(t.d, { opacity: 0 }); trocaTela(ant, t, t0) }
      const prox = TL[i + 1] ? wt(id, TL[i + 1][2]) : c.fim
      camera(t, [CAM[img][0], { t: t0 + .5, ...CAM[img][1], d: Math.min(2.2, Math.max(.8, prox - t0 - 1)) }])
      ant = t
    })
    // nota técnica conferida + senha (cartão sobre a leitura)
    const NT = ['Assinatura eletrônica do SEI', 'Código verificador e CRC', 'Número do contrato e do produto', 'Assinada há menos de 60 dias']
    const nota = el(`<div class="nota-sei" style="${G('left:1290px;top:300px', 'left:330px;top:760px')}"><div class="ns-t">${ic('doc')}Nota técnica do SEI</div>
      ${NT.map(x => `<div class="ns-l"><span>${ic('check')}</span>${x}</div>`).join('')}
      <div class="ns-senha">${ic('chave')}<span class="ns-campo">${'<i>•</i>'.repeat(9)}</span></div><div class="ns-ok">Senha confirmada no servidor</div></div>`, e)
    const tN = wt(id, 'nota'), tSai = CURTA ? c.fim : wt(id, 'coordenacao') - .2
    ft(nota, { opacity: 0, y: 40, scale: .92 }, { opacity: 1, y: 0, scale: 1, duration: .5, ease: 'back.out(1.6)' }, tN - .2)
    nota.querySelectorAll('.ns-l').forEach((l, i) => ft(l, { opacity: .25 }, { opacity: 1, duration: .2 }, tN + .15 + i * .2))
    nota.querySelectorAll('.ns-campo i').forEach((d, i) => ft(d, { opacity: 0 }, { opacity: 1, duration: .05 }, wt(id, 'senha') + i * .06))
    ft(nota.querySelector('.ns-ok'), { opacity: 0 }, { opacity: 1, duration: .3 }, wt(id, 'senha') + .7)
    tl.to(nota, { opacity: 0, y: -30, duration: .35 }, tSai)
    // regras ditas em tela
    if (!CURTA) {
      const reg = el(`<div class="regras"><span>${ic('cadeado')}O fornecedor registra e nunca avalia</span><span>${ic('cadeado')}Contrato com produto em conferência não encerra</span></div>`, e)
      ;[...reg.children].forEach((r, i) => ft(r, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .45, ease: 'back.out(1.8)' }, [wt(id, 'decide'), wt(id, 'gênero') + .2][i]))
    }
  }

  // ── 7. TAREFAS — o e-mail vira comentário ──────────────────────────────────
  if (C.tarefas) {
    const id = 'tarefas', c = C[id], e = cena(id); janela(e, id)
    const CURTA = !C.marca
    const E = esquerda(e, { n: num(id), kicker: 'Painel de Tarefas', titulo: 'O e&#8209;mail vira<br><em>comentário</em>',
      chips: CURTA ? [{ tx: 'Aviso por e-mail', ic: 'mail' }, { tx: 'Resposta com anexos', ic: 'clipe' }]
        : [{ tx: 'Aviso por e-mail', ic: 'mail' }, { tx: 'Resposta com anexos', ic: 'clipe' }, { tx: 'Até do fornecedor', ic: 'pessoas' }, { tx: 'Agenda e presença por QR', ic: 'qr' }] })
    const t = tela(e, { img: 'tarefa-email-coment', ...STD, url: 'Tarefas · TR-040', hl: [{ x: .505, y: .305, w: .335, h: .135 }] })
    entradaTela(t, c.ini, c.fim)
    const tc = CURTA ? [wt(id, 'e-mail'), wt(id, 'anexos')] : [wt(id, 'e-mail'), wt(id, 'anexos'), wt(id, 'fornecedor'), wt(id, 'agenda')]
    entradaEsq(E, c.ini, tc)
    camera(t, [{ s: 1.15, x: .5, y: .35 }, { t: wt(id, 'respo') + .4, s: 1.75, x: .67, y: .35, d: 1.2 }])
    // o e-mail do fornecedor entra e pousa na tarefa
    const mail = el(`<div class="email" style="${G('left:560px;top:600px', 'left:120px;top:1180px')}"><div class="em-cab">${ic('mail')}<b>Re: Subtarefa — Enviar o mapa corrigido</b></div>
      <div class="em-de">De: Geoterra Consultoria Ambiental</div><p>Bom dia! Segue o mapa com a legenda revista e a escala 1:50.000.</p>
      <div class="em-anexo">${ic('clipe')}mapa_uso_solo_v2.pdf</div><div class="em-env">${ic('seta')}Responder</div></div>`, e)
    const tR = wt(id, 'respo'), tCom = wt(id, 'comentario')
    ft(mail, { opacity: 0, x: -200, rotation: -4 }, { opacity: 1, x: 0, rotation: -2, duration: .6, ease: 'expo.out' }, tR - .3)
    tl.to(mail, { x: G(560, 300), y: G(-260, -200), scale: .3, opacity: 0, rotation: 0, duration: .65, ease: 'power3.in' }, Math.max(tR + .9, tCom - .55))
    realce(t, 0, tCom + .1, CURTA ? c.fim - .3 : wt(id, 'reunioes') - .3)
    if (!CURTA) {
      const t2 = tela(e, { img: 'tarefa-reuniao-qr', ...STD, url: 'Tarefas · Reunião · lista de presença' }); gsap.set(t2.d, { opacity: 0 })
      trocaTela(t, t2, wt(id, 'reunioes'))
      camera(t2, [{ s: 1, x: .5, y: .5 }, { t: wt(id, 'presenca') + .2, s: 1.3, x: .5, y: .55, d: 1.4 }])
      const ics = el(`<div class="ics" style="${G('left:690px;top:110px', 'left:80px;top:640px')}">${ic('relogio')}<span><b>Convite de agenda (.ics)</b><small>atualiza ou cancela sozinho</small></span></div>`, e)
      ft(ics, { opacity: 0, y: -20, scale: .9 }, { opacity: 1, y: 0, scale: 1, duration: .5, ease: 'back.out(2)' }, wt(id, 'agenda') - .1)
      const cel = el(`<div class="celular mini" style="${G('left:1560px;top:250px', 'left:690px;top:820px')}"><div class="ilha"></div><div class="tela-cel"><img src="${T('presenca-cel')}"></div></div>`, e)
      ft(cel, { opacity: 0, y: 160, rotationY: -30 }, { opacity: 1, y: 0, rotationY: -10, duration: .9, ease: 'expo.out' }, wt(id, 'presenca') - .1)
    }
  }

  // ── 8. MATRIZ + MAPA ───────────────────────────────────────────────────────
  if (C.mapa) {
    const id = 'mapa', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Matriz e Mapa', titulo: 'Resultados<br><em>no território</em>' })
    const ODS = [[1, '#E5243B', 'Erradicação da pobreza'], [4, '#C5192D', 'Educação de qualidade'], [5, '#FF3A21', 'Igualdade de gênero'], [8, '#A21942', 'Trabalho decente'],
      [13, '#3F7E44', 'Ação climática'], [15, '#56C02B', 'Vida terrestre'], [17, '#19486A', 'Parcerias'], [18, '#7B3110', 'Igualdade étnico-racial']]
    const CH = [['Relevo em 3D', 'alvo', 'relevo'], ['Alertas de desmatamento e focos', 'olho', 'alertas'], ['Imóveis do CAR', 'lista', 'imoveis']]
    E.box.innerHTML = `<div class="troca"><div class="ods">${ODS.map(o => `<div style="background:${o[1]}">${o[0]}<small>${o[2]}</small></div>`).join('')}</div>
      <div class="chips">${CH.map(x => `<div class="chip"><span class="ic">${ic(x[1])}</span>${x[0]}</div>`).join('')}</div></div>`
    const odsEl = E.box.querySelector('.ods'), chips = [...E.box.querySelectorAll('.chip')]
    entradaEsq(E, c.ini, [])
    E.box.querySelectorAll('.ods div').forEach((d, i) => ft(d, { opacity: 0, scale: .4, rotation: -12 }, { opacity: 1, scale: 1, rotation: 0, duration: .45, ease: 'back.out(2.2)' }, wt(id, 'objetivos') - .2 + i * .07))
    tl.to(odsEl, { opacity: 0, y: -20, duration: .35 }, wt(id, 'mapa') - .1)
    chips.forEach((ch, i) => ft(ch, { opacity: 0, x: -30, scale: .9 }, { opacity: 1, x: 0, scale: 1, duration: .5, ease: 'back.out(2)' }, wt(id, CH[i][2])))
    const t = tela(e, { img: 'matriz', ...STD, url: 'Matriz de Resultados' })
    const t2 = tela(e, { img: 'mapa-3d', ...STD, url: 'Mapa Interativo · Relevo em 3D' })
    const t3 = tela(e, { img: 'mapa-mon', ...STD, url: 'Mapa Interativo · Monitoramento' })
    const t4 = tela(e, { img: 'mapa', ...STD, url: 'Mapa Interativo · Catálogo de camadas' })
    gsap.set([t2.d, t3.d, t4.d], { opacity: 0 })
    entradaTela(t, c.ini, c.fim)
    trocaTela(t, t2, wt(id, 'mapa')); trocaTela(t2, t3, wt(id, 'alertas')); trocaTela(t3, t4, wt(id, 'imoveis'))
    camera(t, [{ s: 1, x: .5, y: .5 }, { t: c.voz + .3, s: 1.45, x: .55, y: .55, d: 1.6 }])
    camera(t2, [{ s: 1.1, x: .5, y: .45 }, { t: wt(id, 'relevo'), s: 1.5, x: .45, y: .4, d: 1.4, ease: 'sine.inOut' }])
    camera(t3, [{ s: 1.1, x: .45, y: .5 }, { t: wt(id, 'alertas') + .3, s: 1.45, x: .4, y: .5, d: 1.2 }])
    camera(t4, [{ s: 1.2, x: .3, y: .55 }, { t: wt(id, 'imoveis') + .2, s: 1.6, x: .18, y: .62, d: 1 }])
  }

  // ── 9. CAMPO + PATRIMÔNIO ──────────────────────────────────────────────────
  if (C.campo) {
    const id = 'campo', c = C[id], e = cena(id); janela(e, id)
    el(`<div style="position:absolute;inset:0;background:url(${T('mapa')}) 60% 50%/150% no-repeat;opacity:.16;filter:blur(6px) saturate(1.2)"></div>`, e)
    const cel = el(`<div class="celular" style="${G('left:330px;top:90px', 'left:60px;top:560px')}"><div class="ilha"></div><div class="tela-cel"><img src="${T('diag-app')}"></div></div>`, e)
    const k = el(`<div class="kicker" style="position:absolute;${G('left:880px;top:200px', 'left:72px;top:250px')}"><b>${String(num(id)).padStart(2, '0')}</b><i></i>Campo e Patrimônio</div>`, e)
    const tit = el(`<div class="titulo" style="position:absolute;${G('left:880px;top:250px;width:900px', 'left:72px;top:300px;width:940px')}">No campo<br><em>e no almoxarifado</em></div>`, e)
    const fs = el(`<div class="feats" style="${G('left:880px;top:500px;width:560px', 'left:466px;top:620px;width:560px')}">
      <div class="feat"><div class="ic">${ic('semRede')}</div><div><b>Funciona offline</b><span>a ficha é enviada quando o sinal volta</span></div></div>
      <div class="feat"><div class="ic">${ic('qr')}</div><div><b>Placa com código QR</b><span>ficha, termo e inventário de cada bem</span></div></div></div>`, e)
    const q = qrcode(0, 'M'); q.addData(location.origin + '/pages/patrimonio.html?bem=PAT-000143'); q.make()
    const placa = el(`<div class="placa" style="${G('left:1420px;top:430px', 'left:640px;top:960px')}"><div class="top">Patrimônio do projeto</div><div class="qr">${q.createSvgTag({ cellSize: 6, margin: 0, scalable: true })}</div>
      <div class="num">PAT-000143</div><div class="rod">Adquirido com recurso do projeto</div></div>`, e)
    ft(cel, { opacity: 0, y: 200, rotationY: 30, rotationZ: -6 }, { opacity: 1, y: 0, rotationY: 12, rotationZ: -3, duration: 1.2, ease: 'expo.out' }, c.ini - .1)
    tl.to(cel, { rotationY: 4, rotationZ: 0, y: -16, duration: c.fim - c.ini - 1, ease: 'sine.inOut' }, c.ini + 1.1)
    ft(k, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: .6 }, c.ini + .15)
    ft(tit, { opacity: 0, y: 34, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .8, ease: 'power3.out' }, c.ini + .3)
    ;[...fs.children].forEach((f, i) => ft(f, { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: .55, ease: 'back.out(1.8)' }, [wt(id, 'internet'), wt(id, 'placa')][i] - .1))
    ft(placa, { opacity: 0, rotationY: -80, rotationZ: 10, x: 200, z: 200 }, { opacity: 1, rotationY: -12, rotationZ: 4, x: 0, z: 200, duration: 1.1, ease: 'expo.out' }, wt(id, 'patrimonio') - .15)
    tl.to(placa, { rotationY: 6, rotationZ: 2, y: -20, duration: Math.max(1, c.fim - wt(id, 'patrimonio') - 1), ease: 'sine.inOut' }, wt(id, 'patrimonio') + 1)
  }

  // ── 10. AUDITORIA IA → tarefa ──────────────────────────────────────────────
  if (C.auditoria) {
    const id = 'auditoria', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Auditoria IA', titulo: 'A IA aponta.<br><em>Uma pessoa aprova.</em>' })
    E.box.innerHTML = '<div class="sev"><div class="s-c"><b>1</b>crítico</div><div class="s-a"><b>2</b>altos</div><div class="s-m"><b>3</b>médios</div></div>'
      + `<div class="chips" style="margin-top:18px"><div class="chip"><span class="ic">${ic('lista')}</span>Propõe a tarefa</div><div class="chip"><span class="ic">${ic('check')}</span>Só nasce com aprovação</div></div>`
    const t = tela(e, { img: 'auditoria', ...STD, url: 'Auditoria IA' })
    const t2 = tela(e, { img: 'auditoria-chat', ...STD, url: 'Auditoria IA · Assistente', hl: [{ x: .925, y: .765, w: .062, h: .032 }] }); gsap.set(t2.d, { opacity: 0 })
    const scan = el('<div class="scan"></div>', t.d.querySelector('.dev-tela'))
    entradaTela(t, c.ini, c.fim); entradaEsq(E, c.ini, [])
    E.box.querySelectorAll('.sev div').forEach((d, i) => ft(d, { opacity: 0, y: 24, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .45, ease: 'back.out(2)' }, wt(id, 'riscos') + i * .14))
    E.box.querySelectorAll('.chip').forEach((d, i) => ft(d, { opacity: 0, x: -30, scale: .9 }, { opacity: 1, x: 0, scale: 1, duration: .5, ease: 'back.out(2)' }, [wt(id, 'propoe'), wt(id, 'aprova')][i]))
    ft(scan, { top: -160 }, { top: t.h + 20, duration: 1.4, ease: 'sine.inOut' }, c.voz + .2)
    trocaTela(t, t2, wt(id, 'propoe'))
    camera(t, [{ s: 1, x: .5, y: .5 }, { t: c.voz + .4, s: 1.5, x: .5, y: .35 }])
    camera(t2, [{ s: 1.3, x: .78, y: .4 }, { t: wt(id, 'propoe') + .5, s: 1.7, x: .8, y: .55, d: 1.2 }, { t: wt(id, 'aprova') - .3, s: 2.1, x: .88, y: .72, d: .9 }])
    realce(t2, 0, wt(id, 'aprova') + .3, c.fim - .3)
  }

  // ── 11. RELATÓRIOS ─────────────────────────────────────────────────────────
  if (C.relatorios) {
    const id = 'relatorios', c = C[id], e = cena(id); janela(e, id)
    const E = esquerda(e, { n: num(id), kicker: 'Relatórios A4', titulo: '55 relatórios,<br><em>um só padrão</em>' })
    E.box.innerHTML = '<div class="fmt"><div class="f-pdf">PDF<small>folha A4</small></div><div class="f-xls">XLSX<small>planilha</small></div><div class="f-ppt">PPTX<small>apresentação</small></div></div>'
    const t = tela(e, { img: 'relatorios-m1', ...STD, url: 'Relatórios · Central', ry: -10 })
    entradaTela(t, c.ini, c.fim, -10, -5); entradaEsq(E, c.ini, [])
    E.box.querySelectorAll('.fmt div').forEach((d, i) => ft(d, { opacity: 0, y: 40, rotation: -8 }, { opacity: 1, y: 0, rotation: 0, duration: .5, ease: 'back.out(2)' }, [wt(id, 'pdf'), wt(id, 'planilha'), wt(id, 'apresentacao')][i] - .1))
    camera(t, [{ s: 1.1, x: .6, y: .45 }, { t: c.voz + .2, s: 1.75, x: .67, y: .7, d: 1.6 }])
  }

  // ── 12. PAINEL PÚBLICO E API ───────────────────────────────────────────────
  if (C.publico) {
    const id = 'publico', c = C[id], e = cena(id); janela(e, id)
    const CURTA = !C.marca
    const k = el(`<div class="kicker" style="position:absolute;${G('left:96px;top:150px', 'left:72px;top:250px')}"><b>${String(num(id)).padStart(2, '0')}</b><i></i>Transparência</div>`, e)
    const tit = el(`<div class="titulo" style="position:absolute;${G('left:96px;top:200px;width:700px', 'left:72px;top:300px;width:940px')}">Além da<br><em>plataforma</em></div>`, e)
    const no = el(`<div class="no-plat" style="${G('left:300px;top:540px', 'left:450px;top:470px')}"><img src="../../assets/marca/icone.svg" alt=""><span>Plataforma</span></div>`, e)
    const site = tela(e, { img: 'site-galeria', ...G({ x: 1270, y: 330, w: 820, h: 420 }, { x: 540, y: 880, w: 900, h: 360 }), url: 'Site do projeto · Galeria de Produtos', ry: -8 })
    const api = el(`<div class="api" style="${G('left:880px;top:640px;width:780px', 'left:90px;top:1100px;width:900px')}"><div class="api-cab"><span class="get">GET</span><span class="url">/v1/resumo</span><span class="fmt2">JSON · CSV</span></div>
      <pre class="api-json"></pre></div>`, e)
    const sel = el(`<div class="selo-pessoal" style="${G('left:96px;top:800px', 'left:470px;top:1070px')}">${ic('escudo')}Só números · nunca dado pessoal</div>`, e)
    const svg = el(`<svg class="fios" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#C6F36B"/><stop offset="1" stop-color="#5CE0A0"/></linearGradient></defs>
      <path class="f1" d="${G('M480 630 C 640 600, 700 380, 860 340', 'M540 650 C 540 670, 540 680, 540 700')}"/><path class="f2" d="${G('M480 670 C 640 700, 720 770, 880 770', 'M650 600 C 1010 680, 1050 1000, 940 1100')}"/></svg>`, e)
    const fios = [...svg.querySelectorAll('path')]
    fios.forEach(p => { const n = p.getTotalLength ? p.getTotalLength() : 600; p.style.strokeDasharray = n; iniciados.add(p); gsap.set(p, { strokeDashoffset: n }) })
    ft(k, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: .6 }, c.ini + .1)
    ft(tit, { opacity: 0, y: 34, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: .8, ease: 'power3.out' }, c.ini + .22)
    ft(no, { opacity: 0, scale: .5 }, { opacity: 1, scale: 1, duration: .7, ease: 'back.out(2)' }, c.ini + .3)
    const tSite = wt(id, 'site'), tApi = wt(id, 'api'), tNum = wt(id, 'numeros')
    tl.to(fios[0], { strokeDashoffset: 0, duration: .7, ease: 'power2.inOut' }, tSite - .4)
    ft(site.d, { opacity: 0, z: -300, rotationY: G(-30, -14), filter: 'blur(12px)' }, { opacity: 1, z: 0, rotationY: G(-8, -4), filter: 'blur(0px)', duration: 1, ease: 'expo.out' }, tSite)
    camera(site, [{ s: 1.05, x: .5, y: .3 }, { t: tSite + .8, s: 1.3, x: .5, y: .45, d: 2 }])
    tl.to(fios[1], { strokeDashoffset: 0, duration: .7, ease: 'power2.inOut' }, tApi - .5)
    ft(api, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: .55, ease: 'expo.out' }, tApi - .1)
    const JSON_TX = '{\n  "atividades": 12,\n  "orcamento_usd": 3346190,\n  "pago_usd": 692429,\n  "indicadores_atingidos": 3,\n  "dados_pessoais": 0\n}'
    const jsEl = api.querySelector('.api-json'), st = { n: 0 }
    tl.to(st, { n: JSON_TX.length, duration: CURTA ? .8 : 1.6, ease: 'none' }, tApi + .2)
    PROC.push(() => { jsEl.textContent = JSON_TX.slice(0, Math.round(st.n)) })
    ft(sel, { opacity: 0, scale: .7, y: 20 }, { opacity: 1, scale: 1, y: 0, duration: .5, ease: 'back.out(2.2)' }, tNum - .1)
    // pulsos de luz correndo pelos fios (desenhados a cada quadro a partir do tempo, sem estado)
    fios.forEach((p, i) => {
      const pt = el('<div class="luz"></div>', e), n = p.getTotalLength(), t0 = [tSite, tApi][i] + .2
      PROC.push(tAt => {
        const k2 = [0, 1, 2].find(k => tAt - (t0 + k * 1.1) >= 0 && tAt - (t0 + k * 1.1) <= .9)
        if (k2 === undefined) { pt.style.opacity = 0; return }
        const u = (tAt - (t0 + k2 * 1.1)) / .9, q = p.getPointAtLength(n * u)
        pt.style.transform = `translate(${q.x - 7}px,${q.y - 7}px)`; pt.style.opacity = 1 - Math.abs(u - .5) * .8
      })
    })
  }

  // ── 14. SEGURANÇA ──────────────────────────────────────────────────────────
  if (C.seguranca) {
    const id = 'seguranca', c = C[id], e = cena(id); janela(e, id)
    const tit = el(`<div class="titulo" style="position:absolute;left:0;right:0;top:${G(110, 300)}px;text-align:center">Segurança ${G('', '<br>')}<em>de ponta a ponta</em></div>`, e)
    const aneis = G([380, 560, 760], [360, 540, 740]).map(r => el(`<div class="anel" style="width:${r}px;height:${r}px;margin:-${r / 2}px 0 0 -${r / 2}px"></div>`, e))
    const esc = el(`<div class="escudo"><svg viewBox="0 0 24 24" fill="none" stroke="url(#gq)" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
      <defs><linearGradient id="gq" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C6F36B"/><stop offset="1" stop-color="#5CE0A0"/></linearGradient></defs>
      <path d="M12 2.5 4 5.6v6.2c0 5.1 3.4 8.5 8 9.7 4.6-1.2 8-4.6 8-9.7V5.6z" fill="rgba(198,243,107,.08)"/><path d="m8.6 12.1 2.4 2.4 4.6-4.8" stroke-width="1.8"/></svg></div>`, e)
    const IT = [['chave', 'Assinatura com senha', 250, 420], ['hist', 'Trilha de auditoria imutável', 1250, 420], ['pessoas', 'Acesso por perfil e módulo', 250, 700], ['cadeado', 'Conformidade com a LGPD', 1250, 700]]
    if (V) IT.forEach((it, i) => { it[2] = null; it[3] = 1090 + i * 82 })
    const its = IT.map(([i, tx, x, y]) => el(`<div class="seg-item" style="${x == null ? 'left:50%;margin-left:-260px;width:520px' : 'left:' + x + 'px'};top:${y}px"><span class="ic">${ic(i)}</span>${tx}</div>`, e))
    ft(tit, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .7, ease: 'power3.out' }, c.ini + .1)
    ft(esc, { opacity: 0, scale: .4, rotationY: 180 }, { opacity: 1, scale: 1, rotationY: 0, duration: 1.2, ease: 'expo.out' }, c.ini)
    aneis.forEach((a, i) => { iniciados.add(a); for (let k = 0; k < 2; k++) ft(a, { opacity: .7, scale: .5 }, { opacity: 0, scale: 1.3, duration: 2.2, ease: 'power2.out' }, c.ini + .4 + i * .35 + k * 2.4) })
    its.forEach((d, i) => ft(d, { opacity: 0, x: i % 2 ? 80 : -80 }, { opacity: 1, x: 0, duration: .6, ease: 'back.out(1.7)' }, c.voz + .4 + i * .55))
  }

  // ── 15. FECHO ──────────────────────────────────────────────────────────────
  {
    const id = 'fecho', c = C[id], e = cena(id)
    tl.set(e, { opacity: 1 }, c.ini - .05)
    clarao(c.ini, 1)
    const tag = el(`<div class="fecho-tag"><div class="l">Transparência <em>que se vê.</em></div><div class="l">Resultados <em>que ficam.</em></div></div>`, e)
    const ls = [...tag.children]
    ls.forEach((l, i) => ft(l, { opacity: 0, y: 50, filter: 'blur(16px)', scale: 1.1 }, { opacity: 1, y: 0, filter: 'blur(0px)', scale: 1, duration: .8, ease: 'expo.out' }, [wt(id, 'transparencia'), wt(id, 'resultados')][i] - .12))
    const t2 = CURTO ? c.ini + .9 : c.fim_voz + .5
    if (CURTO) { e.classList.add('curto'); gsap.set(tag, { y: G(-300, -470), scale: .62 }) }
    else tl.to(tag, { opacity: 0, scale: .92, filter: 'blur(12px)', duration: .5, ease: 'power2.in' }, t2)
    const fim = el(`<div class="fecho-fim">
      <div class="topo"><img src="../../assets/brasao-acre.png" alt=""><img src="../../assets/sema-branco.png" alt=""><img class="res" src="../../assets/logo-resiliencia.png" alt=""></div>
      <div class="nome">Plataforma Inteligente de Gestão de Projetos</div>
      <div class="faixa-parc"><img src="../../assets/UNESCO_logo_hor_blue_transparent.png.png" alt=""><img src="../../assets/UNCT_Logo_RGB_Brazil_Portuguese_horiz_color.png" alt="">
        <img class="g" src="../../assets/logo-fundo-brasil-onu.png" alt=""><img class="g" src="../../assets/logo-consorcio-amazonia.png" alt=""></div>
      <div class="credito"><span class="p">Concepção e Desenvolvimento</span><br><b>Erisson Cameli Santiago</b> · © 2025–2026</div></div>`, e)
    ft(fim, { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 1, ease: 'power3.out' }, t2 + .3)
    ;[...fim.children].forEach((ch, i) => ft(ch, { y: 30 }, { y: 0, duration: .9, ease: 'expo.out' }, t2 + .3 + i * .12))
    tl.to(palco, { opacity: 0, duration: CURTO ? .6 : 1.2, ease: 'power1.in' }, L.total - (CURTO ? .6 : 1.2))
  }

  // aviso discreto: telas com dados de demonstração
  const demo = el('<div class="demo">Telas reais da plataforma com dados fictícios de demonstração</div>', palco)
  gsap.set(demo, { opacity: 0 })
  ft(demo, { opacity: 0 }, { opacity: 1, duration: .6 }, C[MODS[0]].ini); tl.to(demo, { opacity: 0, duration: .4 }, (C.seguranca || C.fecho).ini - .3)

  // ── procedurais: fundo, partículas, grão e legenda ───────────────────────────
  const blobs = [...document.querySelectorAll('.blob')], grade = document.getElementById('grade'), grao = document.getElementById('grao')
  const cv = document.getElementById('part'), g2 = cv.getContext('2d')
  let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  cv.width = W; cv.height = H
  const PT = Array.from({ length: G(110, 120) }, () => ({ x: r() * W, y: r() * H, v: 8 + r() * 26, z: .4 + r() * 1.6, f: r() * 6 }))
  const legenda = document.getElementById('legenda')
  const LEG = L.cenas.filter(c => !['pergunta', 'gancho', 'fecho'].includes(c.id))
  let legAtual = null
  function procedural(t) {
    const sx = W / 1920, sy = H / 1080
    blobs[0].style.transform = `translate(${(-200 + Math.sin(t * .23) * 260) * sx}px, ${(-250 + Math.cos(t * .17) * 160) * sy}px)`
    blobs[1].style.transform = `translate(${(1150 + Math.cos(t * .19) * 240) * sx}px, ${(380 + Math.sin(t * .21) * 200) * sy}px)`
    blobs[2].style.transform = `translate(${(600 + Math.sin(t * .13) * 300) * sx}px, ${(650 + Math.cos(t * .11) * 120) * sy}px)`
    grade.style.backgroundPosition = `0 ${(t * 40) % 80}px`
    grao.style.backgroundPosition = `${(Math.floor(t * 30) * 73) % 220}px ${(Math.floor(t * 30) * 151) % 220}px`
    g2.clearRect(0, 0, W, H)
    for (const p of PT) {
      const y = ((p.y - p.v * t) % H + H) % H, x = (p.x + Math.sin(t * .5 + p.f) * 20)
      const a = (.25 + .35 * Math.sin(t * 1.3 + p.f) ** 2) * (p.z / 2)
      g2.fillStyle = `rgba(198,243,107,${a})`; g2.beginPath(); g2.arc(x, y, p.z * 1.4, 0, 7); g2.fill()
    }
    // legenda karaokê
    const c = LEG.find(c => t >= c.voz - .15 && t <= c.fim_voz + .45)
    if (!c) { legenda.style.opacity = 0; return }
    // fala longa: a legenda mostra uma frase por vez (corta em ponto, dois-pontos ou vírgula; no máximo 14 palavras)
    if (!c.blocos) {
      c.blocos = [[]]
      c.palavras.forEach((p, i) => {
        const bl = c.blocos[c.blocos.length - 1]; bl.push(i)
        const fimFrase = /[.:;?!]$/.test(p.w) && bl.length >= 4, virgula = /,$/.test(p.w) && bl.length >= 8
        if ((fimFrase || virgula || bl.length >= 14) && i < c.palavras.length - 1) c.blocos.push([])
      })
    }
    let bi = 0; c.blocos.forEach((bl, k) => { if (t >= c.palavras[bl[0]].ini - .12) bi = k })
    const bloco = c.blocos[bi]
    if (legAtual !== c.id + ':' + bi) { legenda.innerHTML = bloco.map(i => `<span class="w">${c.palavras[i].w}</span>`).join(' '); legAtual = c.id + ':' + bi }
    const ws = legenda.children
    bloco.forEach((i, k) => { const p = c.palavras[i]; ws[k].className = 'w' + (t >= p.fim ? ' dito' : t >= p.ini - .05 ? ' agora' : '') })
    legenda.style.opacity = Math.min(1, (t - c.voz + .15) / .2, (c.fim_voz + .45 - t) / .2)
  }

  window.__total = L.total
  window.__render = t => { tl.seek(t, false); PROC.forEach(f => f(t)); procedural(t) }
  await document.fonts.ready
  await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok })))
  window.__render(0)
  window.__pronto = true
})()
