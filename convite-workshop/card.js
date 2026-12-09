// Monta um card do convite do workshop a partir de workshop.json.
// ?tipo=convite|programacao|sintonia|pendencias|lembrete  &tema=a|b|c  &fmt=feed|story
;(async function () {
  const P = new URLSearchParams(location.search)
  const TIPO = P.get('tipo') || 'convite', TEMA = P.get('tema') || 'a', FMT = P.get('fmt') || 'feed'
  const W = 1080, H = FMT === 'story' ? 1920 : 1350
  const D = await (await fetch('workshop.json')).json()
  const card = document.getElementById('card')
  card.className = `t-${TEMA} f-${FMT} k-${TIPO}`
  card.style.width = W + 'px'; card.style.height = H + 'px'
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

  // ícones Lucide (ISC), lidos dos SVG do pacote
  const ICS = new Set(['calendar', 'clock', 'map-pin', 'sparkles', 'scan-line', 'activity'])
  D.programacao.forEach(x => ICS.add(x[3])); D.pilares.forEach(x => ICS.add(x[0])); D.pendencias.forEach(x => ICS.add(x[0])); D.lembretes.forEach(x => ICS.add(x[0]))
  const SVG = {}
  await Promise.all([...ICS].filter(Boolean).map(async n => {
    const r = await fetch(`ferramentas/node_modules/lucide-static/icons/${n}.svg`)
    if (r.ok) SVG[n] = (await r.text()).replace(/<!--.*?-->/s, '').replace(/width="24"\s+height="24"/, '')
  }))
  const ic = n => `<span class="ic">${SVG[n] || ''}</span>`

  // ── ilustração: o Acre como rede de pontos ligados (as pessoas do projeto) ──
  const geo = await (await fetch('../data/acre_estado.geojson')).json()
  const anel = (geo.features ? geo.features[0] : geo).geometry.coordinates[0]
  function rede(w, h, n, semente) {
    const lat0 = -9.2, k = Math.cos(lat0 * Math.PI / 180)
    const xs = anel.map(p => p[0] * k), ys = anel.map(p => -p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const s = Math.min(w / (x1 - x0), h / (y1 - y0)), ox = (w - (x1 - x0) * s) / 2, oy = (h - (y1 - y0) * s) / 2
    const pt = p => [ox + (p[0] * k - x0) * s, oy + (-p[1] - y0) * s]
    const poly = anel.map(pt)
    const dentro = (x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
    let sd = semente; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    const nos = []
    for (let t = 0; nos.length < n && t < 20000; t++) {
      const x = rnd() * w, y = rnd() * h
      if (dentro(x, y) && nos.every(q => Math.hypot(q[0] - x, q[1] - y) > Math.min(w, h) / Math.sqrt(n) * .55)) nos.push([x, y])
    }
    const arestas = new Set()
    nos.forEach((a, i) => nos.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j]).sort((p, q) => p[0] - q[0]).slice(1, 3).forEach(([, j]) => arestas.add(Math.min(i, j) + '-' + Math.max(i, j))))
    const d = 'M' + poly.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z'
    return `<svg class="rede" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
      <path class="uf" d="${d}"/>
      ${[...arestas].map(e => { const [i, j] = e.split('-').map(Number); return `<line x1="${nos[i][0].toFixed(1)}" y1="${nos[i][1].toFixed(1)}" x2="${nos[j][0].toFixed(1)}" y2="${nos[j][1].toFixed(1)}"/>` }).join('')}
      ${nos.map((q, i) => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${i % 7 === 0 ? 7 : 4}" class="${i % 7 === 0 ? 'destaque' : ''}"/>`).join('')}
    </svg>`
  }

  // ── partes comuns ──
  const ESCURO = TEMA !== 'c'
  const topo = ESCURO
    ? `<img src="../assets/brasao-acre.png" alt="Governo do Acre"><img src="../assets/sema-branco.png" alt="SEMA/AC"><img class="res" src="../assets/logo-resiliencia.png" alt="Projeto Resiliência">`
    : `<img src="../assets/3-vertical-verde-conjunto-1024x805.png" alt="Governo do Acre"><img src="../assets/1695134345-1-horizontal-verde-solo.png" alt="SEMA/AC"><img class="res" src="img/resiliencia-claro.png" alt="Projeto Resiliência">`
  const parceiros = `<div class="parc"><img src="../assets/UNESCO_logo_hor_blue_transparent.png.png" alt="UNESCO"><img src="../assets/UNCT_Logo_RGB_Brazil_Portuguese_horiz_color.png" alt="ONU Brasil">
    <img class="g" src="../assets/logo-fundo-brasil-onu.png" alt="Fundo Brasil-ONU"><img class="g" src="../assets/logo-consorcio-amazonia.png" alt="Consórcio Amazônia Legal"></div>`
  const quando = (cls = '') => `<div class="quando ${cls}">
    <div>${ic('calendar')}<span><small>Quando</small><b>${esc(D.data)}${D.dia_semana ? ' · ' + esc(D.dia_semana) : ''}</b></span></div>
    <div>${ic('clock')}<span><small>Horário</small><b>${esc(D.horario)}</b></span></div>
    <div>${ic('map-pin')}<span><small>Onde</small><b>${esc(D.local)}</b><em>${esc(D.formato)}</em></span></div></div>`
  const titulo = D.titulo.split('|').map((l, i) => i ? `<em>${esc(l)}</em>` : esc(l)).join('<br>')
  const qr = (tam, rot) => `<div class="qr-bloco"><div class="qr" data-tam="${tam}"></div><p>${esc(rot)}</p></div>`

  let fundo = '', corpo = ''
  if (TEMA === 'a') fundo = `<div class="brilho b1"></div><div class="brilho b2"></div><div class="grade"></div>${rede(W * 1.05, H * .78, 46, 11)}`
  if (TEMA === 'b') fundo = `<div class="foto" style="background-image:url('../assets/${TIPO === 'sintonia' ? 'foto9.jpeg' : TIPO === 'pendencias' ? 'foto8.jpeg' : 'foto7.jpeg'}')"></div><div class="veu"></div>`
  if (TEMA === 'c') fundo = `<div class="papel"></div>${rede(W * .9, H * .62, 40, 5)}`

  if (TIPO === 'convite') corpo = `
    <div class="kicker">${ic('sparkles')}Convite · Workshop</div>
    <h1>${titulo}</h1>
    <p class="sub">${esc(D.subtitulo)}</p>
    <p class="chamada">${esc(D.chamada)}</p>
    <div class="pilares">${D.pilares.map(p => `<div>${ic(p[0])}<b>${esc(p[1])}</b><small>${esc(p[2])}</small></div>`).join('')}</div>
    ${quando()}
    ${qr(FMT === 'story' ? 190 : 150, D.qr_rotulo)}`
  if (TIPO === 'programacao') corpo = `
    <div class="kicker">${ic('calendar')}Programação</div>
    <h2>${esc(D.horario.replace(' às ', ' – '))}<br><em>${D.programacao.filter(p => p[1] !== 'Café').length} momentos</em></h2>
    <ol class="agenda">${D.programacao.map(p => `<li class="${p[1] === 'Café' ? 'pausa' : ''}"><time>${esc(p[0])}</time>${ic(p[3])}<span><b>${esc(p[1])}</b>${p[2] ? `<small>${esc(p[2])}</small>` : ''}</span></li>`).join('')}</ol>
    <div class="linha-quando">${ic('map-pin')}${esc(D.local)} · ${esc(D.dia_semana)}, ${esc(D.data)}</div>`
  if (TIPO === 'sintonia') corpo = `
    <div class="kicker">${ic('activity')}Antes do encontro</div>
    <h1>Como está a<br><em>sintonia do time?</em></h1>
    <p class="chamada">Responda o <b>Pulso da Equipe</b>: 3 minutos, pelo celular e <b>anônimo</b>. O resultado do grupo abre a conversa do workshop.</p>
    <div class="metricas"><div><b>Comprometimento</b><small>o quanto a equipe veste a camisa</small></div><div><b>Sintonia</b><small>o quanto pensamos parecido</small></div><div><b>Recomendação</b><small>se indicaria o projeto a alguém</small></div></div>
    ${qr(FMT === 'story' ? 300 : 230, 'Aponte a câmera do celular')}
    <p class="nota">Ninguém vê respostas individuais: resultados só com 5 ou mais respostas.</p>`
  if (TIPO === 'pendencias') corpo = `
    <div class="kicker">${ic('list-checks')}Mutirão de pendências</div>
    <h1>Traga suas pendências.<br><em>Saia com elas resolvidas.</em></h1>
    <ul class="pend">${D.pendencias.map(p => `<li>${ic(p[0])}<b>${esc(p[1])}</b><i class="caixa"></i></li>`).join('')}</ul>
    <p class="chamada">Cada pessoa recebe a <b>sua</b> lista em particular, antes do encontro. No mutirão, cada pendência vira <b>tarefa com prazo combinado</b>, direto na plataforma.</p>`
  if (TIPO === 'lembrete') corpo = `
    <div class="kicker">${ic('clock')}Lembrete</div>
    <h1 class="enorme">É <em>amanhã.</em></h1>
    <p class="sub">${esc(D.subtitulo)}</p>
    ${quando('grande')}
    <ul class="dicas">${D.lembretes.map(p => `<li>${ic(p[0])}<span><b>${esc(p[1])}</b><small>${esc(p[2])}</small></span></li>`).join('')}</ul>`

  card.innerHTML = `<div class="fundo">${fundo}</div>
    <header class="topo">${topo}</header>
    <main class="corpo">${corpo}</main>
    <footer class="rodape"><p>Realização: <b>${esc(D.realizacao)}</b></p>${parceiros}</footer>`

  // QR estilizado (qr-code-styling, MIT) com o ícone da plataforma no centro
  const cor = { a: ['#C6F36B', 'rgba(0,0,0,0)'], b: ['#FFFFFF', 'rgba(0,0,0,0)'], c: ['#14301F', '#FFFFFF'] }[TEMA]
  await Promise.all([...card.querySelectorAll('.qr')].map(el => {
    const t = +el.dataset.tam
    const q = new QRCodeStyling({ width: t, height: t, type: 'svg', data: D.qr_url, margin: 0, image: '../assets/marca/icone-192.png',
      qrOptions: { errorCorrectionLevel: 'Q' }, imageOptions: { margin: 4, imageSize: .3, hideBackgroundDots: true },
      dotsOptions: { type: 'rounded', color: cor[0] }, cornersSquareOptions: { type: 'extra-rounded', color: cor[0] }, cornersDotOptions: { type: 'dot', color: cor[0] },
      backgroundOptions: { color: cor[1] } })
    q.append(el)
    return new Promise(ok => setTimeout(ok, 400))
  }))

  await document.fonts.ready
  await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok })))
  const fotos = [...card.querySelectorAll('.foto')].map(f => new Promise(ok => { const im = new Image(); im.onload = im.onerror = ok; im.src = f.style.backgroundImage.slice(5, -2) }))
  await Promise.all(fotos)
  // Stories: centraliza o conteúdo na área livre entre o topo e o rodapé (sem passar de 180 px)
  if (FMT === 'story') {
    const corpo = card.querySelector('.corpo'), rod = card.querySelector('.rodape').getBoundingClientRect()
    const fim = Math.max(...[...corpo.querySelectorAll('*')].map(e => e.getBoundingClientRect().bottom))
    const folga = rod.top - 40 - fim
    if (folga > 0) corpo.style.top = (parseFloat(getComputedStyle(corpo).top) + Math.min(180, folga / 2)) + 'px'
  }
  window.__pronto = true
})()
