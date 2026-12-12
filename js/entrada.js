// Tela de entrada (index.html). Estilo em css/entrada.css; tema = diag_tema (aplicado no <head>).
// Conteúdo da vitrine (fotos, projeto, logos) vem de Dados do sistema (configuracoes_sistema) e fica
// guardado no aparelho para a próxima abertura — não há mais fotos fixas no HTML (baixava tudo duas vezes).
// Lógica de entrar igual à anterior: conta desativada sai, 1º acesso vai para trocar-senha, dima_redirect.
;(function () {
  const SUPABASE_URL = 'https://wfymnmlinonvdqfucjya.supabase.co'
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8'
  const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  const $ = id => document.getElementById(id)
  const ls = { ler(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, gravar(k, v) { try { localStorage.setItem(k, v) } catch (e) {} } }

  // ── Textos (PT · EN · ES) ────────────────────────────────────────────────
  const TX = {
    pt: { titulo: 'Entrar na plataforma', sub: 'Acesse com suas credenciais institucionais', email: 'E-mail', senha: 'Senha', btn: 'Entrar', entrando: 'Entrando…',
      esqueci: 'Esqueceu a senha?', caps: 'Caps Lock ligado', ou: 'ou', publico: 'Visualizar painel público', parceiros: 'Realização e parceiros',
      restrito: 'Acesso restrito a usuários autorizados', claro: 'Claro', escuro: 'Escuro', tema: 'Tema', idioma: 'Idioma',
      mostrar: 'Mostrar senha', ocultar: 'Ocultar senha', pausar: 'Pausar fotos', continuar: 'Continuar fotos', foto: (i, n) => `Foto ${i} de ${n}`,
      vazio: 'Informe o e-mail e a senha.', email_inv: 'Informe um e-mail válido.',
      erro_cred: 'E-mail ou senha incorretos.', erro_gen: 'Não foi possível conectar. Verifique a internet e tente novamente.',
      erro_rede: 'Sem conexão com o servidor da plataforma. Verifique a internet; em rede de empresa ou universidade, o endereço supabase.co pode estar bloqueado — tente pelo celular (4G).',
      erro_serv: c => `O servidor não conseguiu concluir a entrada (código ${c}). Tente de novo em alguns minutos; se continuar, avise a coordenação informando este código.`,
      erro_conf: 'E-mail não confirmado. Peça ao administrador para reenviar a confirmação.', erro_muitas: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', erro_captcha: 'Não foi possível fazer a verificação de segurança. Recarregue a página e tente de novo.',
      erro_desat: 'Sua entrada está suspensa: a conta foi desativada ou ficou 15 dias sem uso.',
      lib_btn: 'Pedir para voltar a entrar', lib_titulo: 'Pedir para voltar a entrar',
      lib_sub: 'Sua entrada fica suspensa se a conta passou 15 dias sem uso ou foi desativada. Informe o e-mail da conta e o motivo: você recebe um e-mail para confirmar o pedido, e o administrador decide.',
      lib_ok: 'Se o e-mail for de uma conta suspensa ou desativada, enviamos uma mensagem para você confirmar o pedido (confira também o spam). O pedido só chega ao administrador depois da confirmação.',
      lib_just: 'Por que precisa voltar?', lib_just_ph: 'Ex.: continuo na equipe do projeto e preciso acompanhar as entregas.', lib_just_curta: 'Escreva o motivo (pelo menos 10 caracteres).',
      voltar: 'Voltar para entrar', ped_titulo: 'Pedir nova senha', ped_btn: 'Enviar pedido', enviando: 'Enviando…',
      ped_sub: 'Informe o e-mail da sua conta. Enviamos um link para você mesmo criar a senha nova; ele vale por 24 horas e só uma vez.',
      ped_ok: 'Se o e-mail for de uma conta da plataforma, enviamos o link para criar a senha nova (vale por 24 horas). Confira também o spam. Não chegou? Procure a coordenação do projeto.' },
    en: { titulo: 'Sign in', sub: 'Access with your institutional credentials', email: 'Email', senha: 'Password', btn: 'Sign in', entrando: 'Signing in…',
      esqueci: 'Forgot your password?', caps: 'Caps Lock is on', ou: 'or', publico: 'View public dashboard', parceiros: 'Implementation and partners',
      restrito: 'Restricted to authorized users', claro: 'Light', escuro: 'Dark', tema: 'Theme', idioma: 'Language',
      mostrar: 'Show password', ocultar: 'Hide password', pausar: 'Pause photos', continuar: 'Resume photos', foto: (i, n) => `Photo ${i} of ${n}`,
      vazio: 'Enter your email and password.', email_inv: 'Enter a valid email.',
      erro_cred: 'Incorrect email or password.', erro_gen: 'Could not connect. Check your internet and try again.',
      erro_rede: 'No connection to the platform server. Check your internet; on a company or university network, the address supabase.co may be blocked — try on your phone (mobile data).',
      erro_serv: c => `The server could not complete the sign-in (code ${c}). Try again in a few minutes; if it continues, tell the coordination this code.`,
      erro_conf: 'Email not confirmed. Ask the administrator to resend the confirmation.', erro_muitas: 'Too many attempts. Wait a few minutes and try again.', erro_captcha: 'The security check could not be completed. Reload the page and try again.',
      erro_desat: 'Your access is suspended: the account was disabled or went unused for 15 days.',
      lib_btn: 'Ask to sign in again', lib_titulo: 'Ask to sign in again',
      lib_sub: 'Access is suspended when the account goes unused for 15 days or is disabled. Enter the account email and the reason: you get an email to confirm the request, and the administrator decides.',
      lib_ok: 'If the email belongs to a suspended or disabled account, we sent a message for you to confirm the request (check spam too). The administrator only receives it after you confirm.',
      lib_just: 'Why do you need to come back?', lib_just_ph: 'E.g.: I am still on the project team and need to follow the deliverables.', lib_just_curta: 'Write the reason (at least 10 characters).',
      voltar: 'Back to sign in', ped_titulo: 'Request a new password', ped_btn: 'Send request', enviando: 'Sending…',
      ped_sub: 'Enter your account email. We send a link for you to create the new password yourself; it is valid for 24 hours and only once.',
      ped_ok: 'If the email belongs to a platform account, we sent the link to create the new password (valid for 24 hours). Check spam too. Nothing arrived? Contact the project coordination.' },
    es: { titulo: 'Iniciar sesión', sub: 'Acceda con sus credenciales institucionales', email: 'Correo electrónico', senha: 'Contraseña', btn: 'Entrar', entrando: 'Entrando…',
      esqueci: '¿Olvidó su contraseña?', caps: 'Bloq Mayús activado', ou: 'o', publico: 'Ver panel público', parceiros: 'Realización y socios',
      restrito: 'Acceso restringido a usuarios autorizados', claro: 'Claro', escuro: 'Oscuro', tema: 'Tema', idioma: 'Idioma',
      mostrar: 'Mostrar contraseña', ocultar: 'Ocultar contraseña', pausar: 'Pausar fotos', continuar: 'Reanudar fotos', foto: (i, n) => `Foto ${i} de ${n}`,
      vazio: 'Ingrese el correo y la contraseña.', email_inv: 'Ingrese un correo válido.',
      erro_cred: 'Correo o contraseña incorrectos.', erro_gen: 'No fue posible conectar. Verifique internet e inténtelo de nuevo.',
      erro_rede: 'Sin conexión con el servidor de la plataforma. Verifique internet; en una red de empresa o universidad, la dirección supabase.co puede estar bloqueada — intente desde el celular (datos móviles).',
      erro_serv: c => `El servidor no pudo completar el inicio de sesión (código ${c}). Inténtelo de nuevo en unos minutos; si continúa, informe este código a la coordinación.`,
      erro_conf: 'Correo no confirmado. Pida al administrador que reenvíe la confirmación.', erro_muitas: 'Demasiados intentos. Espere unos minutos e inténtelo de nuevo.', erro_captcha: 'No fue posible completar la verificación de seguridad. Recargue la página e inténtelo de nuevo.',
      erro_desat: 'Su acceso está suspendido: la cuenta fue desactivada o pasó 15 días sin uso.',
      lib_btn: 'Pedir volver a entrar', lib_titulo: 'Pedir volver a entrar',
      lib_sub: 'El acceso queda suspendido si la cuenta pasó 15 días sin uso o fue desactivada. Ingrese el correo de la cuenta y el motivo: recibirá un correo para confirmar la solicitud y el administrador decide.',
      lib_ok: 'Si el correo es de una cuenta suspendida o desactivada, enviamos un mensaje para que confirme la solicitud (revise también el spam). El administrador solo la recibe después de la confirmación.',
      lib_just: '¿Por qué necesita volver?', lib_just_ph: 'Ej.: sigo en el equipo del proyecto y necesito acompañar las entregas.', lib_just_curta: 'Escriba el motivo (al menos 10 caracteres).',
      voltar: 'Volver a iniciar sesión', ped_titulo: 'Solicitar nueva contraseña', ped_btn: 'Enviar solicitud', enviando: 'Enviando…',
      ped_sub: 'Ingrese el correo de su cuenta. Le enviamos un enlace para que usted mismo cree la nueva contraseña; vale 24 horas y una sola vez.',
      ped_ok: 'Si el correo es de una cuenta de la plataforma, enviamos el enlace para crear la nueva contraseña (vale 24 horas). Revise también el spam. ¿No llegó? Contacte a la coordinación del proyecto.' },
  }
  let lang = ['pt', 'en', 'es'].includes(ls.ler('dima_idioma')) ? ls.ler('dima_idioma') : 'pt'
  const t = k => (TX[lang] || TX.pt)[k] ?? TX.pt[k]

  function aplicarTextos() {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang
    document.querySelectorAll('[data-t]').forEach(el => { const v = t(el.dataset.t); if (typeof v === 'string') el.textContent = v })
    document.querySelectorAll('[data-t-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.tAria)))
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)))
    atualizarOlho(); atualizarPausa(); atualizarDots()
  }
  document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => {
    lang = b.dataset.lang; ls.gravar('dima_idioma', lang); aplicarTextos()
  }))

  // ── Tema (mesmo diag_tema das outras telas) ──────────────────────────────
  const temaAtual = () => document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro'
  function marcarTema() { document.querySelectorAll('button[data-tema]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tema === temaAtual()))) }
  document.querySelectorAll('button[data-tema]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.tema
    document.documentElement.dataset.tema = v; ls.gravar('diag_tema', v)
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = v === 'escuro' ? '#0A1A0F' : '#EEF2EF'
    marcarTema(); pintarParceiros()
  }))
  marcarTema()

  // ── Logos (Dados do sistema). Vitrine = fundo escuro. Parceiros no rodapé, no fundo do tema:
  // claro = versão de fundo claro, direto; escuro = versão escura se TODOS tiverem, senão uma faixa clara única
  // (en-parc-faixa) com a versão de fundo claro — nunca uma placa por logo.
  let LOGOS = DimaLogos.agora()
  function pintarLogos(L) {
    LOGOS = L
    const topo = DimaLogos.lista(L.topo, 'escuro', { altura: 45 })
    $('en-logos-topo').innerHTML = topo.join('<span class="en-logos-sep"></span>'); $('en-logos-topo').hidden = !topo.length
    const pj = DimaLogos.img(L.projeto, 'escuro', { altura: 168, tamanho: false })
    $('en-logo-proj').innerHTML = pj; $('en-logo-proj').hidden = !pj
    pintarParceiros()
  }
  // Tamanho de cada parceiro no rodapé (base 24 px), pedido pela coordenação em 11/10/2026: ONU e UNESCO +50%,
  // Fundo Brasil-ONU +125%, Consórcio (ou qualquer um marcado "grande") 2,5x. Busca pelo nome (alt) do cadastro.
  const ESCALA_PARC = [[/fundo brasil/i, 2.25], [/unesco/i, 1.5], [/^onu\b|na[cç][oõ]es unidas/i, 1.5]]
  function escalaParceiro(l) {
    const r = ESCALA_PARC.find(([re]) => re.test(l.alt || ''))
    return r ? r[1] : l.tamanho === 'grande' ? 2.5 : 1
  }
  function pintarParceiros() {
    const ls = LOGOS.parceiros || []
    const escuro = temaAtual() === 'escuro', todosEscuros = ls.length && ls.every(l => l.url_escuro)
    const fundo = escuro && todosEscuros ? 'escuro' : 'claro'
    const it = ls.map(l => { const h = Math.round(24 * escalaParceiro(l))
      return DimaLogos.img(l, fundo, { altura: h, tamanho: false, estilo: `max-width:${Math.round(h * 4)}px` }) }).filter(Boolean)
    $('en-parc-logos').innerHTML = it.join('')
    $('en-parc').classList.toggle('en-parc-faixa', escuro && !todosEscuros)
    $('en-parc').hidden = !it.length
  }
  pintarLogos(LOGOS)
  DimaLogos.carregar(db).then(pintarLogos)

  // ── Vitrine: fotos e vídeos de Dados do sistema, carregados aos poucos ───
  const CHAVE_CFG = 'dima_entrada_v1'
  const RESERVA_FOTO = [{ url: 'assets/foto1.jpg', tipo: 'foto', legenda: 'APAs · Rio Branco, Acre' }]
  const menosMov = matchMedia('(prefers-reduced-motion: reduce)')
  const con = navigator.connection || {}
  // celular no 4G/3G ou com economia de dados: só a 1ª foto, sem troca automática
  const economia = !!con.saveData || /(^|-)2g|3g/.test(con.effectiveType || '') || (con.type === 'cellular' && innerWidth <= 960)
  let fotos = [], atual = 0, timer = null, pausado = menosMov.matches || economia, assinaturaFotos = ''

  function carregarMidia(i) {
    const el = $('en-slides').children[i]; if (!el || el.dataset.ok) return
    el.dataset.ok = '1'
    if (el.tagName === 'VIDEO') { el.src = el.dataset.src; el.load() } else el.style.backgroundImage = `url("${el.dataset.src.replace(/"/g, '%22')}")`
  }
  function montarFotos(lista) {
    const sig = JSON.stringify(lista.map(f => [f.url, f.tipo]))
    if (sig === assinaturaFotos) { fotos = lista; atualizarDots(); return }
    assinaturaFotos = sig; fotos = lista; atual = 0; clearTimeout(timer)
    const box = $('en-slides'); box.innerHTML = ''
    lista.forEach((f, i) => {
      const el = f.tipo === 'video' ? Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'metadata' }) : document.createElement('div')
      el.className = 'en-slide' + (i === 0 ? ' ativo' : '')
      el.dataset.src = DimaLogos.url(f.url)
      if (f.tipo === 'video') { el.setAttribute('muted', ''); el.setAttribute('playsinline', '') }
      box.appendChild(el)
    })
    const dots = $('en-dots'); dots.innerHTML = ''
    lista.forEach((f, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'en-dot'
      b.addEventListener('click', () => { irPara(i); if (!pausado) agendar() })
      dots.appendChild(b)
    })
    $('en-slide-ctl').hidden = lista.length < 2
    carregarMidia(0); tocarSeVideo(0); atualizarDots()
    if (!pausado) agendar()
  }
  function tocarSeVideo(i) {
    const el = $('en-slides').children[i]
    if (el && el.tagName === 'VIDEO') { el.currentTime = 0; if (!pausado) el.play().catch(() => {}) }
  }
  function irPara(n) {
    const box = $('en-slides'); if (!fotos.length) return
    const ant = box.children[atual]; if (ant) { ant.classList.remove('ativo'); if (ant.tagName === 'VIDEO') ant.pause() }
    atual = (n + fotos.length) % fotos.length
    carregarMidia(atual); box.children[atual].classList.add('ativo'); tocarSeVideo(atual)
    carregarMidia((atual + 1) % fotos.length)  // a próxima já vem baixando
    atualizarDots()
  }
  function agendar() {
    clearTimeout(timer); if (pausado || fotos.length < 2 || document.hidden) return
    const el = $('en-slides').children[atual]
    if (el && el.tagName === 'VIDEO') el.addEventListener('ended', () => { irPara(atual + 1); agendar() }, { once: true })
    else timer = setTimeout(() => { irPara(atual + 1); agendar() }, 6000)
  }
  function atualizarDots() {
    const n = fotos.length
    ;[...$('en-dots').children].forEach((b, i) => { b.setAttribute('aria-label', t('foto')(i + 1, n)); b.setAttribute('aria-current', String(i === atual)) })
    $('en-legenda').textContent = fotos[atual]?.legenda || ''
  }
  function atualizarPausa() {
    const b = $('en-pausa'); b.setAttribute('aria-pressed', String(pausado)); b.setAttribute('aria-label', t(pausado ? 'continuar' : 'pausar'))
    b.querySelector('use').setAttribute('href', pausado ? '#ic-play' : '#ic-pausa')
  }
  $('en-pausa').addEventListener('click', () => {
    pausado = !pausado; atualizarPausa()
    const el = $('en-slides').children[atual]
    if (pausado) { clearTimeout(timer); if (el && el.tagName === 'VIDEO') el.pause() } else { if (el && el.tagName === 'VIDEO') el.play().catch(() => {}); agendar() }
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else agendar() })
  // setas trocam a foto só quando a pessoa não está num campo
  document.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return
    irPara(atual + (e.key === 'ArrowRight' ? 1 : -1)); agendar()
  })

  function pintarProjeto(c) {
    if (c.projeto_codigo) { $('en-proj-cod').textContent = c.projeto_codigo; $('en-rod-proj').textContent = 'Projeto ' + c.projeto_codigo }
    $('en-proj-cod-wrap').hidden = !c.projeto_codigo
    if (c.projeto_nome) $('en-proj-nome').textContent = c.projeto_nome
    $('en-proj-local').textContent = c.projeto_localizacao || ''
    if (/^#[0-9a-f]{6}$/i.test(c.cor_primaria || '')) document.querySelector('.en-vitrine').style.backgroundColor = c.cor_primaria
    const lista = [...(c.fotos || [])].filter(f => f && f.url).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    montarFotos(lista)
  }
  const guardada = (() => { try { return JSON.parse(ls.ler(CHAVE_CFG) || 'null') } catch (e) { return null } })()
  if (guardada) pintarProjeto(guardada)
  db.from('configuracoes_sistema').select('projeto_codigo,projeto_nome,projeto_localizacao,cor_primaria,fotos').eq('projeto_id', 'default').maybeSingle()
    .then(({ data, error }) => {
      if (error || !data) throw error || new Error('sem configuração')
      ls.gravar(CHAVE_CFG, JSON.stringify(data)); pintarProjeto(data)
    })
    .catch(() => { if (!guardada) montarFotos(RESERVA_FOTO) })

  // ── Celular: teclado aberto encolhe a foto e o campo fica à vista ────────
  const celular = matchMedia('(max-width: 960px)')
  let saida = null
  document.addEventListener('focusin', e => {
    if (!celular.matches || !e.target.matches('input')) return
    clearTimeout(saida); document.body.classList.add('en-teclado')
    setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 260)
  })
  document.addEventListener('focusout', () => { saida = setTimeout(() => { if (!document.activeElement?.matches('input')) document.body.classList.remove('en-teclado') }, 120) })

  // ── Senha: mostrar/ocultar e Caps Lock ───────────────────────────────────
  const senha = $('en-senha')
  function atualizarOlho() {
    const vis = senha.type === 'text', b = $('en-olho')
    b.setAttribute('aria-pressed', String(vis)); b.setAttribute('aria-label', t(vis ? 'ocultar' : 'mostrar'))
    b.querySelector('use').setAttribute('href', vis ? '#ic-olho-x' : '#ic-olho')
  }
  $('en-olho').addEventListener('click', () => {
    const fim = senha.selectionEnd
    senha.type = senha.type === 'password' ? 'text' : 'password'; atualizarOlho()
    senha.focus(); try { senha.setSelectionRange(fim, fim) } catch (e) {}
  })
  const caps = e => { if (e.getModifierState) $('en-caps').hidden = !e.getModifierState('CapsLock') }
  senha.addEventListener('keydown', caps); senha.addEventListener('keyup', caps)
  senha.addEventListener('blur', () => { $('en-caps').hidden = true })

  // ── Entrar ───────────────────────────────────────────────────────────────
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
  // Falha que não é senha/conta: separa "não chegou ao servidor" (rede) de "o servidor recusou" (com o código),
  // para a pessoa e o suporte saberem o que houve. O detalhe técnico vai para o console.
  function textoFalha(e) {
    try { console.error('[entrada] falha ao entrar:', e && e.name, e && e.status, e && e.message) } catch (_) {}
    const m = String((e && e.message) || ''), st = e && e.status
    if (!st && /fetch|network|load failed|conex|timed? ?out|abort/i.test(m + ' ' + ((e && e.name) || ''))) return t('erro_rede')
    if (!st && !m) return t('erro_gen')
    const cod = (st ? String(st) : ((e && e.name) || 'erro')) + (m ? ' · ' + m.slice(0, 80) : '')
    return t('erro_serv')(cod)
  }
  function mostrarErro(box, msg) { box.querySelector('span').textContent = msg; box.hidden = !msg }
  function ocupado(btn, sim, chave) {
    btn.disabled = sim
    btn.innerHTML = sim ? `<span class="en-giro" aria-hidden="true"></span><span>${t(chave)}</span>` : `<span data-t="${btn.id === 'en-entrar' ? 'btn' : 'ped_btn'}">${t(btn.id === 'en-entrar' ? 'btn' : 'ped_btn')}</span>`
  }
  function irDestino(deveTrocar) {
    ls.gravar('dima_menu_trilho', '1') // todo login começa com o menu lateral recolhido (a pessoa expande se quiser)
    const destino = deveTrocar ? 'pages/trocar-senha.html' : (ls.ler('dima_redirect') || 'pages/dashboard.html')
    try { localStorage.removeItem('dima_redirect') } catch (e) {}
    window.location.replace(destino)
  }

  // desafio contra robôs: preparado ao abrir a tela, roda só no Entrar (js/captcha.js; nada se estiver desligado)
  if (window.DimaCaptcha) DimaCaptcha.montar($('en-captcha'))

  $('en-form').addEventListener('submit', async e => {
    e.preventDefault()
    const erro = $('en-erro'), btn = $('en-entrar'), inE = $('en-email')
    const email = inE.value.trim(), pw = senha.value
    inE.removeAttribute('aria-invalid'); senha.removeAttribute('aria-invalid')
    if (!email || !pw) {
      if (!email) inE.setAttribute('aria-invalid', 'true'); if (!pw) senha.setAttribute('aria-invalid', 'true')
      mostrarErro(erro, t('vazio')); (email ? senha : inE).focus(); return
    }
    if (!emailOk(email)) { inE.setAttribute('aria-invalid', 'true'); mostrarErro(erro, t('email_inv')); inE.focus(); return }
    mostrarErro(erro, ''); $('en-liberar').hidden = true; ocupado(btn, true, 'entrando')
    let saindo = false
    try {
      // captcha contra robôs (js/captcha.js; null enquanto estiver desligado)
      let captchaToken = null
      try { captchaToken = window.DimaCaptcha ? await DimaCaptcha.token() : null }
      catch (eC) { mostrarErro(erro, t('erro_captcha')); return }
      const { data, error } = await db.auth.signInWithPassword(
        captchaToken ? { email, password: pw, options: { captchaToken } } : { email, password: pw })
      if (error) {
        const m = error.message || ''
        const msg = /Invalid login credentials|invalid_credentials|User not found/.test(m) ? 'erro_cred'
          : /Email not confirmed|email_not_confirmed/.test(m) ? 'erro_conf'
          : /Too many requests|rate limit/i.test(m) || error.status === 429 ? 'erro_muitas'
          : /captcha/i.test(m) ? 'erro_captcha'
          : /disabled|banned/i.test(m) ? 'erro_desat' : null
        if (!msg) { mostrarErro(erro, textoFalha(error)); $('en-liberar').hidden = true; return }
        mostrarErro(erro, t(msg)); $('en-liberar').hidden = msg !== 'erro_desat'; if (msg === 'erro_cred') senha.select(); return
      }
      const { data: usuario } = await db.from('usuarios').select('idioma_pref,deve_trocar_senha,ativo,bloqueado_inatividade_em').eq('id', data.user.id).single()
      if (!usuario?.ativo || usuario.bloqueado_inatividade_em) { await db.auth.signOut(); mostrarErro(erro, t('erro_desat')); $('en-liberar').hidden = false; return }
      if (usuario.idioma_pref) ls.gravar('dima_idioma', usuario.idioma_pref)
      // espera o SDK gravar a sessão antes de navegar (senão a próxima página pode não achar a sessão)
      const { data: { session } } = await db.auth.getSession()
      if (!session) await new Promise(res => {
        const { data: { subscription } } = db.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_IN' && s) { subscription.unsubscribe(); res() } })
        setTimeout(res, 3000)
      })
      saindo = true; irDestino(usuario.deve_trocar_senha)
    } catch (err) {
      mostrarErro(erro, textoFalha(err))
    } finally {
      if (!saindo) ocupado(btn, false)
    }
  })

  // ── Esqueceu a senha: pedido ao administrador (fn_publico_pedir_nova_senha) ──
  // A resposta é sempre a mesma: a tela não revela se o e-mail existe nem se a conta está ativa.
  function vista(qual) {
    $('en-vista-entrar').hidden = qual !== 'entrar'; $('en-vista-pedido').hidden = qual !== 'pedido'
  }
  // Mesma vista para os dois pedidos: nova senha (fn_publico_pedir_nova_senha) ou liberação da entrada
  // suspensa por inatividade (fn_publico_pedir_liberacao). Os dois respondem sempre igual.
  let modoPedido = 'senha'
  function abrirPedido(modo) {
    modoPedido = modo
    const lib = modo === 'liberacao'
    $('en-ped-titulo').dataset.t = lib ? 'lib_titulo' : 'ped_titulo'
    $('en-vista-pedido').querySelector('.en-sub').dataset.t = lib ? 'lib_sub' : 'ped_sub'
    $('en-ped-ok').querySelector('span').dataset.t = lib ? 'lib_ok' : 'ped_ok'
    $('en-ped-just-campo').hidden = !lib
    aplicarTextos()
    $('en-ped-just').placeholder = t('lib_just_ph')
  }
  $('en-liberar').addEventListener('click', () => {
    abrirPedido('liberacao')
    $('en-ped-email').value = $('en-email').value.trim()
    $('en-ped-ok').hidden = true; mostrarErro($('en-ped-erro'), ''); $('en-ped-btn').disabled = false
    vista('pedido'); $('en-ped-titulo').focus()
  })
  $('en-esqueci').addEventListener('click', () => {
    abrirPedido('senha')
    $('en-ped-email').value = $('en-email').value.trim()
    $('en-ped-ok').hidden = true; mostrarErro($('en-ped-erro'), ''); $('en-ped-btn').disabled = false
    vista('pedido'); $('en-ped-titulo').focus()
  })
  $('en-voltar').addEventListener('click', () => { vista('entrar'); $('en-esqueci').focus() })
  $('en-form-pedido').addEventListener('submit', async e => {
    e.preventDefault()
    const inp = $('en-ped-email'), email = inp.value.trim(), btn = $('en-ped-btn'), er = $('en-ped-erro')
    inp.removeAttribute('aria-invalid')
    if (!emailOk(email)) { inp.setAttribute('aria-invalid', 'true'); mostrarErro(er, t('email_inv')); inp.focus(); return }
    const just = $('en-ped-just').value.trim()
    if (modoPedido === 'liberacao' && just.length < 10) { mostrarErro(er, t('lib_just_curta')); $('en-ped-just').focus(); return }
    mostrarErro(er, ''); ocupado(btn, true, 'enviando')
    try {
      // Edge Function conta-acesso: responde sempre igual; o e-mail (link de 24 h) sai só para conta que existe
      const r = await fetch(SUPABASE_URL + '/functions/v1/conta-acesso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + SUPABASE_KEY, apikey: SUPABASE_KEY },
        body: JSON.stringify(modoPedido === 'liberacao' ? { acao: 'pedir_retorno', email, justificativa: just } : { acao: 'pedir_senha', email }),
      })
      if (!r.ok) throw new Error('http ' + r.status)
      ocupado(btn, false); btn.disabled = true
      $('en-ped-ok').hidden = false
    } catch (err) {
      ocupado(btn, false); mostrarErro(er, t('erro_gen'))
    }
  })

  // Esc na vista do pedido volta para entrar
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('en-vista-pedido').hidden) $('en-voltar').click() })

  aplicarTextos()

  // Já logado: segue direto
  ;(async () => {
    try {
      const { data: { session } } = await db.auth.getSession()
      if (!session) return
      const { data: u } = await db.from('usuarios').select('deve_trocar_senha').eq('id', session.user.id).single()
      if (u?.deve_trocar_senha) window.location.href = 'pages/trocar-senha.html'
      else { const d = ls.ler('dima_redirect'); try { localStorage.removeItem('dima_redirect') } catch (e) {}; window.location.href = d || 'pages/dashboard.html' }
    } catch (e) { /* fica na tela de entrada */ }
  })()
})()
