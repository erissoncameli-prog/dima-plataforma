// ── DIMA · Diagnóstico Socioambiental — app de campo (controlador) ───────
//
// Regra que manda neste arquivo: NADA bloqueia o trabalho de campo.
//   · sem internet: abre com PIN, cria e preenche fichas, guarda fotos;
//   · acesso vencido: continua aplicando (o servidor aceita até 15 dias de
//     carência; depois disso a ficha espera no aparelho, nunca é apagada);
//   · pendências da revisão AVISAM, não travam.
//
// Sessão própria (storageKey 'dima-diag-session'), separada da mesa, e sem
// carregarUsuario() — ver comentário em pages/diagnostico-app.html.

const DIAG_APP_VERSAO = '2.6.2'
const DIAG_PIN_TAMANHO = 4
const DIAG_PIN_TENTATIVAS = 5

let diagDb = null
try {
  if (window.supabase && !window.supabase._stub && typeof window.supabase.createClient === 'function') {
    diagDb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { storageKey: 'dima-diag-session', storage: window.localStorage,
              persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  }
} catch (e) { console.warn('[diag-app] cliente Supabase indisponível:', e) }

const App = {
  usuario: null,        // { id, nome_completo, perfil } — guardado no aparelho
  ficha: null,          // ficha aberta
  estrutura: null,      // estrutura da versão da ficha aberta
  bloco: 0,
  fotos: [],
  audios: {},           // chave da pergunta → gravação (bytes + _url para ouvir)
  gravacao: null,       // { chave, ctrl } enquanto grava
  pend: null,           // modo pendências: { seq: [{chave, n}], atual, vistas: Set }
  abaIni: 'entrevistas',
  pin: '', pinModo: 'entrar', pinPrimeiro: null,
}

// ── Utilidades de tela ─────────────────────────────────────────────────
function mostrar(id) {
  document.querySelectorAll('body > section').forEach(s => { s.hidden = s.id !== id })
  if (App.gravacao && id !== 't-ficha') App.gravacao.ctrl.parar()   // sair da ficha encerra a gravação (e guarda)
  App.tela = id
  aplicarFaixaTreino()
  campoGps(id)
  // Guia: o botão "?" só na tela inicial e em Configurações — nas telas da
  // ficha ele cobriria a navegação do fim do bloco. Trocar de tela fecha o guia.
  if (typeof guiaBotaoFlutuanteVisivel === 'function') {
    guiaBotaoFlutuanteVisivel(id === 't-inicio' || id === 't-config')
    if (id !== 't-inicio') guiaFechar()
  }
  window.scrollTo(0, 0)
}

// ── Modo treino ────────────────────────────────────────────────────────
// Fichas TRE-… vão para o servidor de verdade, mas ficam fora de números e
// sugestões e são apagadas pela coordenação (diag_apagar_treino). Só com a
// permissão 'diagnostico_treino' (ou super_admin). A faixa laranja aparece
// com o modo ligado e em qualquer ficha de treino aberta.
async function carregarTreino() {
  const uid = App.usuario && App.usuario.id
  App.podeTreinar = !!(uid && await dConfigGet('pode_treinar_' + uid))
  // perfil que não aplica ficha real (coordenação) usa o app SÓ em treino
  App.soTreino = !!(App.usuario && App.usuario.so_treino)
  App.treinoAtivo = App.podeTreinar && (App.soTreino || !!(await dConfigGet('modo_treino_' + uid)))
  aplicarFaixaTreino()
}
function aplicarFaixaTreino() {
  const naFicha = ['t-aviso', 't-ficha', 't-revisao'].includes(App.tela)
  const on = naFicha ? !!(App.ficha && App.ficha.treino)
           : !['t-carregando', 't-login', 't-pin'].includes(App.tela) && !!App.treinoAtivo
  document.body.classList.toggle('treino', on)
  document.getElementById('faixa-treino').hidden = !on
}
async function questionarioAtual() {
  return App.treinoAtivo ? dCacheGet('questionario_treino') : dCacheGet('questionario')
}
// ícone do sprite de pages/diagnostico-app.html
function ic(nome) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + nome + '"/></svg>' }
// aviso (toast): pílula no topo que some sozinha; um de cada vez
function aviso(msg, tipo) {
  tipo = tipo || 'info'
  document.querySelectorAll('.aviso-flutuante').forEach(a => a.remove())
  const el = document.createElement('div')
  el.className = 'aviso-flutuante ' + tipo; el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status')
  el.innerHTML = '<span class="pt">' + ic({ ok: 'ok', erro: 'alerta', aviso: 'alerta', info: 'info' }[tipo] || 'info') + '</span><span></span>'
  el.lastChild.textContent = msg
  document.body.appendChild(el)
  setTimeout(() => { el.classList.add('saindo'); setTimeout(() => el.remove(), 260) }, 3500)
}
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  const x = Array.from(b, v => v.toString(16).padStart(2, '0')).join('')
  return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20)
}
function hojeIso() {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 10)
}
async function sha256(txt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt))
  return Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('')
}

// ── Boot ───────────────────────────────────────────────────────────────
async function boot() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('../diagnostico-sw.js', { scope: './diagnostico-app.html' })
      .then(reg => { App.swReg = reg; vigiarAtualizacao(reg) })
      .catch(e => console.warn(e))
  }
  atualizarBotoesInstalar()
  await dOfflineInit()
  dPersistir()
  // fotos antigas (Blob) → bytes; as que voltarem vazias ficam marcadas como perdidas
  dFotosMigrarLegado().catch(e => console.warn('[diag-app] migração de fotos:', e))
  ligarEventos()
  // 1ª abertura neste aparelho: a pessoa escolhe o tema antes de tudo
  if (!DiagTema.escolhido()) await DiagTema.perguntar()
  App.usuario = await dConfigGet('usuario_atual')
  if (App.usuario && await dConfigGet('pin_' + App.usuario.id)) abrirPin('entrar')
  else mostrar('t-login')
}

// ── Login (online) ─────────────────────────────────────────────────────
async function entrar(ev) {
  ev.preventDefault()
  const erro = document.getElementById('login-erro')
  const btn = document.getElementById('btn-login')
  erro.hidden = true
  if (!diagDb) { erro.textContent = 'Sem internet. O primeiro acesso precisa de conexão.'; erro.hidden = false; return }
  btn.disabled = true; btn.textContent = 'Entrando…'
  try {
    const email = document.getElementById('login-email').value.trim()
    const senha = document.getElementById('login-senha').value
    // captcha contra robôs (js/captcha.js; null enquanto estiver desligado)
    let captchaToken = null
    try { captchaToken = window.DimaCaptcha ? await DimaCaptcha.token(document.getElementById('login-captcha')) : null }
    catch (_) { throw new Error('Não foi possível fazer a verificação de segurança. Confira a internet e tente de novo.') }
    const { data, error } = await diagDb.auth.signInWithPassword(
      captchaToken ? { email, password: senha, options: { captchaToken } } : { email, password: senha })
    if (error) throw new Error(/invalid/i.test(error.message) ? 'E-mail ou senha incorretos.'
      : (error.status === 429 || /too many|rate limit/i.test(error.message)) ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
      : /captcha/i.test(error.message) ? 'Não foi possível fazer a verificação de segurança. Recarregue a tela e tente de novo.'
      : /banned|disabled/i.test(error.message) ? 'Sua entrada está suspensa: a conta foi desativada ou ficou 15 dias sem uso. Peça a liberação ao administrador (super_admin). As fichas guardadas neste aparelho continuam salvas.'
      : 'Não foi possível entrar. Verifique a internet.')
    const uid = data.user.id
    const { data: u } = await diagDb.from('usuarios').select('id,nome_completo,perfil,ativo').eq('id', uid).single()
    if (!u || !u.ativo) throw new Error('Usuário inativo. Procure a coordenação.')
    const { data: pode } = await diagDb.rpc('fn_diag_pode_aplicar')
    // entrevista real = acesso "Diagnóstico — entrevistador" (diag_27, qualquer perfil, concedido pelo super_admin);
    // sem ele, a coordenação com "modo treino" entra só para treinar
    const { data: treina } = pode ? { data: false } : await diagDb.rpc('fn_diag_pode_treinar')
    const pendentes = (await dFichasNaoEnviadas(uid)).length
    if (!pode && !treina && !pendentes) {
      await diagDb.auth.signOut({ scope: 'local' })
      throw new Error('Seu usuário não é entrevistador do Diagnóstico. Para entrevistar, peça ao super_admin o acesso "Diagnóstico — entrevistador (app de campo)".' +
        (u.perfil === 'coordenacao' ? ' Para só testar e treinar, o acesso é "Diagnóstico — modo treino". A gestão das fichas fica na página Diagnóstico da plataforma.' : ''))
    }
    if (!pode && treina) await dConfigSet('pode_treinar_' + uid, true)
    const { data: perm } = await diagDb.from('usuario_permissoes').select('valido_ate,ativo')
      .eq('usuario_id', uid).eq('modulo', 'diagnostico_entrevistador').maybeSingle()
    App.semSessao = false
    App.usuario = { id: u.id, nome_completo: u.nome_completo, perfil: u.perfil,
                    acesso_ate: perm && perm.ativo ? perm.valido_ate : null, so_treino: !pode && !!treina }
    await dConfigSet('usuario_atual', App.usuario)
    await dSyncBaixarReferencias(uid).catch(e => console.warn('[diag-app] referências:', e))
    if (await dConfigGet('pin_' + uid)) irInicio()
    else abrirPin('criar')
  } catch (e) {
    erro.textContent = e.message; erro.hidden = false
  } finally {
    btn.disabled = false; btn.textContent = 'Entrar'
  }
}

// ── PIN (abre o app offline) ───────────────────────────────────────────
// Mesmo PIN dos apps de campo do SIGUC: js/pin-baralho.js troca as bolinhas
// por cartas que viram um monte enquanto confere (verde = certo; abre de
// volta e treme = errado). Todo uso guarda com typeof: sem o módulo, as
// bolinhas do HTML continuam funcionando.
const pinEl = () => document.getElementById('pin-casas')
function abrirPin(modo) {
  App.pin = ''; App.pinModo = modo; App.pinPrimeiro = null; App.pinOcupado = false
  document.getElementById('pin-titulo').textContent = modo === 'entrar' ? 'Digite seu PIN de campo' : 'Crie um PIN de 4 números'
  document.getElementById('pin-sub').textContent = App.usuario ? App.usuario.nome_completo : ''
  document.getElementById('pin-erro').hidden = true
  if (typeof pinBaralhoMontar === 'function') pinBaralhoMontar(pinEl())
  desenharPin(); mostrar('t-pin')
}
function desenharPin() {
  if (typeof pinBaralhoPintar === 'function' && pinBaralhoPintar(pinEl(), App.pin)) return
  pinEl().querySelectorAll('.pin-dot').forEach((el, i) => el.classList.toggle('cheia', i < App.pin.length))
}
async function pinResultado(certo) {
  if (typeof pinBaralhoAprovar !== 'function') return
  await (certo ? pinBaralhoAprovar(pinEl()) : pinBaralhoRecusar(pinEl()))
}
async function teclaPin(d) {
  if (App.pinOcupado) return
  const erro = document.getElementById('pin-erro')
  if (d === 'apagar') { App.pin = App.pin.slice(0, -1); desenharPin(); return }
  if (d === 'ok') { if (App.pin.length < DIAG_PIN_TAMANHO) return }
  else {
    if (App.pin.length >= DIAG_PIN_TAMANHO) return
    App.pin += d; desenharPin()
    if (App.pin.length < DIAG_PIN_TAMANHO) return
  }
  erro.hidden = true
  App.pinOcupado = true
  try {
    // o monte é o próprio indicador de espera (nada muda de tamanho na tela)
    if (typeof pinBaralhoFechar === 'function') await pinBaralhoFechar(pinEl())
    await conferirPin(erro)
  } finally {
    App.pinOcupado = false
  }
}
async function conferirPin(erro) {
  const uid = App.usuario.id
  if (App.pinModo === 'entrar') {
    const reg = await dConfigGet('pin_' + uid)
    if (reg && await sha256(reg.sal + App.pin) === reg.hash) {
      await dConfigSet('pin_tentativas_' + uid, 0)
      await pinResultado(true)
      irInicio(); return
    }
    const n = (await dConfigGet('pin_tentativas_' + uid) || 0) + 1
    await dConfigSet('pin_tentativas_' + uid, n)
    await pinResultado(false)
    App.pin = ''; desenharPin()
    if (n >= DIAG_PIN_TENTATIVAS) {
      await dConfigSet('pin_' + uid, null)
      erro.textContent = 'PIN errado ' + n + ' vezes. Entre com e-mail e senha (as fichas continuam no aparelho).'
      erro.hidden = false
      setTimeout(() => mostrar('t-login'), 2500)
    } else { erro.textContent = 'PIN incorreto.'; erro.hidden = false }
    return
  }
  // criar / trocar: pede duas vezes
  if (!App.pinPrimeiro) {
    App.pinPrimeiro = App.pin; App.pin = ''
    if (typeof pinBaralhoLimpar === 'function') pinBaralhoLimpar(pinEl())
    desenharPin()
    document.getElementById('pin-titulo').textContent = 'Repita o PIN'
    return
  }
  if (App.pin !== App.pinPrimeiro) {
    await pinResultado(false)
    App.pinPrimeiro = null; App.pin = ''; desenharPin()
    document.getElementById('pin-titulo').textContent = 'Crie um PIN de 4 números'
    erro.textContent = 'Os PINs não conferem. Tente de novo.'; erro.hidden = false
    return
  }
  const sal = uuid()
  await dConfigSet('pin_' + uid, { sal, hash: await sha256(sal + App.pin) })
  await dConfigSet('pin_tentativas_' + uid, 0)
  await pinResultado(true)
  aviso('PIN criado.', 'ok')
  irInicio()
}

// ── Início ─────────────────────────────────────────────────────────────
const ROTULO_ESTADO = {
  rascunho: 'em andamento', pronta: 'na fila', enviando: 'enviando…', enviada: 'enviada',
  erro: 'com problema', aguardando_permissao: 'acesso vencido', conflito: 'já conferida',
}

async function irInicio() {
  mostrar('t-inicio')
  await desenharInicio()
  diagGuiaIniciar()
  sincronizar(true)
}

function htmlSemSessao(texto) {
  return '<div class="faixa faixa-aviso" role="alert"><b>Entre de novo para atualizar.</b> ' + esc(texto) +
    ' As fichas guardadas continuam salvas.<button type="button" class="btn btn-prim btn-bloco" style="margin-top:12px" data-entrar>Entrar com e-mail e senha</button></div>'
}
async function desenharInicio() {
  await carregarTreino()
  const u = App.usuario
  document.getElementById('ini-usuario').textContent = 'Olá, ' + String(u.nome_completo || '').trim().split(/\s+/)[0]
  atualizarRede()
  const fichas = await dFichasDoUsuario(u.id)
  const q = await questionarioAtual()
  const ult = await dConfigGet('ultima_sync_' + u.id)
  document.getElementById('ini-ultima-sync').textContent = ult
    ? 'Última sincronização: ' + new Date(ult).toLocaleString('pt-BR') : 'Ainda não sincronizado neste aparelho'
  const cont = { rascunho: 0, fila: 0, enviada: 0 }
  fichas.forEach(f => {
    if (f.estado === 'rascunho') cont.rascunho++
    else if (f.estado === 'enviada') cont.enviada++
    else cont.fila++
  })
  document.getElementById('c-rascunho').textContent = cont.rascunho
  document.getElementById('c-fila').textContent = cont.fila
  document.getElementById('c-enviada').textContent = cont.enviada

  let avisos = App.semSessao ? htmlSemSessao('Este celular não está recebendo nem enviando dados.') : ''
  if (App.soTreino) avisos += '<div class="faixa faixa-treino-info">Seu perfil (' + esc(ROTULO_PERFIL[u.perfil] || u.perfil) + ') usa o app só em <b>modo treino</b>: as entrevistas saem com código TRE-, não contam nos números e a coordenação apaga depois.</div>'
  else if (App.treinoAtivo) avisos += '<div class="faixa faixa-treino-info">Modo treino ligado: as entrevistas novas saem com código TRE-, usam a versão mais nova do questionário (mesmo em rascunho) e não contam nos números. Desligue em ⚙ Configurações.</div>'
  else if (!q) avisos += '<div class="faixa faixa-aviso">Nenhum questionário publicado neste aparelho. Conecte à internet e sincronize. Se continuar assim, a coordenação ainda não publicou a versão do questionário.</div>'
  if (u.acesso_ate && Date.parse(u.acesso_ate) < Date.now())
    avisos += '<div class="faixa faixa-aviso">Seu acesso ao Diagnóstico venceu em ' + new Date(u.acesso_ate).toLocaleDateString('pt-BR') +
      '. Fichas concluídas até essa data ainda são aceitas por 15 dias. Peça a renovação ao super_admin.</div>'
  document.getElementById('ini-avisos').innerHTML = avisos
  document.getElementById('ini-areas').innerHTML = await DiagCampo.htmlInicio(u.id)
  // botão fixo do mapa: aparece sempre que o aparelho tem setores de alguma APA
  document.getElementById('btn-ini-mapa').hidden = !((await DiagCampo.pacote()).setores || []).length
  campoGps(App.tela)                 // a 1ª área pode ter chegado agora, na sincronização
  document.getElementById('btn-nova').disabled = !q
  trocarAbaInicio(App.abaIni, true)

  const grupos = [
    ['Para corrigir (devolvidas pela coordenação)', fichas.filter(f => f.status_servidor === 'devolvida' && f.estado !== 'enviada')],
    ['Com problema', fichas.filter(f => ['erro', 'conflito', 'aguardando_permissao'].includes(f.estado))],
    ['Em andamento', fichas.filter(f => f.estado === 'rascunho' && f.status_servidor !== 'devolvida')],
    ['Na fila de envio', fichas.filter(f => f.estado === 'pronta' || f.estado === 'enviando')],
    ['Enviadas', fichas.filter(f => f.estado === 'enviada')],
  ]
  const municipios = (await dCacheGet('municipios')) || []
  const comunidades = (await dCacheGet('comunidades')) || []
  const localidades = (await dCacheGet('localidades')) || []
  document.getElementById('ini-lista').innerHTML = grupos.filter(g => g[1].length).map(([tit, l]) =>
    '<h2 class="secao-titulo">' + esc(tit) + ' (' + l.length + ')</h2>' + l.map(f => {
      const com = f.comunidade_nova || (comunidades.find(c => c.id === f.comunidade_id) || {}).nome || ''
      const loc = f.localidade_nova || (localidades.find(l => l.id === f.localidade_id) || {}).nome || ''
      const mun = (municipios.find(m => m.ibge === f.municipio_ibge) || {}).nome || ''
      const selo = f.status_servidor === 'validada' ? 'validada' : f.status_servidor === 'devolvida' && f.estado !== 'enviada' ? 'devolvida' : f.estado
      const rot = selo === 'validada' ? 'validada' : selo === 'devolvida' ? 'devolvida' : ROTULO_ESTADO[f.estado]
      const icEst = { rascunho: 'ficha', pronta: 'subir', enviando: 'subir', enviada: 'ok', validada: 'ok', devolvida: 'devolvida' }[selo] || 'alerta'
      return '<button type="button" class="item-ficha" data-uuid="' + esc(f.uuid_cliente) + '">' +
        '<span class="est est-' + esc(selo) + '">' + ic(icEst) + '</span>' +
        '<span class="meio"><span class="cod">' + esc(f.codigo) + (f.treino ? ' <span class="selo selo-treino">treino</span>' : '') + '</span>' +
        '<span class="sub">' + esc([loc ? com + ' / ' + loc : com, mun, f.aceitou_participar ? '' : 'recusa',
          f.setor_rotulo ? f.setor_rotulo + (f.numero_designado && f.aceitou_participar !== false ? ' · nº ' + f.numero_designado + (f._meta ? '/' + f._meta : '') : '') : ''].filter(Boolean).join(' · ')) + '</span>' +
        (f.erro_msg ? '<span class="sub" style="color:var(--erro)">' + esc(f.erro_msg) + '</span>' : '') +
        (f.estado === 'enviada' && (f.fotos_nao_enviadas || f.fotos_perdidas)
          ? '<span class="sub" style="color:var(--aviso)">' + [f.fotos_nao_enviadas ? f.fotos_nao_enviadas + ' foto(s) ainda não enviada(s) — toque em Sincronizar' : '',
              f.fotos_perdidas ? f.fotos_perdidas + ' foto(s) perdida(s) no celular' : ''].filter(Boolean).join(' · ') + '</span>' : '') +
        (f.motivo_devolucao && f.status_servidor === 'devolvida' ? '<span class="sub" style="color:var(--aviso)">' + esc(f.motivo_devolucao) + '</span>' : '') +
        '</span><span class="selo selo-' + esc(selo) + '">' + esc(rot) + '</span></button>'
    }).join('')).join('') ||
    '<div class="vazio"><span class="est">' + ic('vazio') + '</span><b>Nenhuma entrevista neste aparelho</b>As fichas que você fizer aqui aparecem nesta lista.</div>'
}

async function atualizarRede() {
  const el = document.getElementById('ini-rede')
  const on = diagDb && await dSyncTemConexao()
  el.textContent = on ? 'Online' : 'Sem sinal'
  el.classList.toggle('off', !on)
  return on
}

async function sincronizar(silencioso) {
  const btn = document.getElementById('btn-sync')
  btn.disabled = true; btn.innerHTML = ic('sync') + 'Sincronizando…'
  try {
    const r = await dSyncRodar(App.usuario.id, p => { btn.innerHTML = ic('sync') + 'Enviando ' + p.atual + ' de ' + p.total + '…' })
    // o PIN abre o app sem sessão: sem este aviso a pessoa vê dados antigos (ou o mapa vazio) sem saber por quê
    if (r.situacao === 'sem_sessao') App.semSessao = true
    else if (r.situacao === 'ok') App.semSessao = false
    // conta como atividade (a entrada é suspensa após 15 dias sem uso da mesa ou do app) — sem rede, só não registra
    if (r.situacao === 'ok' && diagDb) diagDb.rpc('fn_registrar_acesso', { p_origem: 'app' }).then(() => {}, () => {})
    if (r.situacao === 'sem_conexao') { if (!silencioso) aviso('Sem sinal. As fichas ficam guardadas e vão depois.', 'aviso') }
    else if (r.situacao === 'sem_sessao') { if (!silencioso) aviso('Sessão expirada. Entre com e-mail e senha para enviar.', 'aviso'); if (!silencioso) mostrar('t-login') }
    else if (r.situacao === 'ok') {
      if (r.enviadas || !silencioso) aviso(r.enviadas + ' ficha(s) enviada(s)' + (r.recusadas ? ', ' + r.recusadas + ' com problema' : '') + '.', r.recusadas ? 'aviso' : 'ok')
    }
  } catch (e) {
    console.warn('[diag-app] sincronização:', e)
    if (!silencioso) aviso('Não foi possível sincronizar agora.', 'erro')
  } finally {
    btn.disabled = false; btn.innerHTML = ic('sync') + 'Sincronizar'
    if (!document.getElementById('t-inicio').hidden) desenharInicio()
  }
}

// ── Nova entrevista ────────────────────────────────────────────────────
async function abrirNova() {
  const municipios = (await dCacheGet('municipios')) || []
  document.getElementById('nova-data').value = hojeIso()
  const sel = document.getElementById('nova-municipio')
  const ultimo = await dConfigGet('ultimo_municipio')
  sel.innerHTML = '<option value="">Escolha…</option>' + municipios.map(m =>
    '<option value="' + m.ibge + '"' + (m.ibge === ultimo ? ' selected' : '') + '>' + esc(m.nome) + '</option>').join('')
  await preencherComunidades()
  document.getElementById('nova-erro').hidden = true
  document.getElementById('nova-loc-outra').value = ''
  mostrar('t-nova')
}
async function preencherComunidades() {
  const ibge = +document.getElementById('nova-municipio').value
  const comunidades = ((await dCacheGet('comunidades')) || []).filter(c => c.municipio_ibge === ibge)
  const ultima = await dConfigGet('ultima_comunidade')
  document.getElementById('nova-comunidade').innerHTML = '<option value="">Escolha…</option>' +
    comunidades.map(c => '<option value="' + esc(c.id) + '"' + (c.id === ultima ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') +
    '<option value="_nova">Outra (não está na lista)</option>'
  await mudouComunidade()
}
async function mudouComunidade() {
  const com = document.getElementById('nova-comunidade').value
  document.getElementById('nova-com-outra-wrap').hidden = com !== '_nova'
  // sublocalidades cadastradas pela coordenação (aba Admin da mesa)
  const locs = com && com !== '_nova'
    ? ((await dCacheGet('localidades')) || []).filter(l => l.comunidade_id === com) : []
  const ultima = await dConfigGet('ultima_localidade')
  document.getElementById('nova-loc-wrap').hidden = !locs.length
  document.getElementById('nova-localidade').innerHTML = '<option value="">Não informar</option>' +
    locs.map(l => '<option value="' + esc(l.id) + '"' + (l.id === ultima ? ' selected' : '') + '>' + esc(l.nome) + '</option>').join('') +
    '<option value="_nova">Outra (não está na lista)</option>'
  mudouLocalidade()
  App.areaChave = null
  await atualizarAreaNova()
}
function mudouLocalidade() {
  document.getElementById('nova-loc-outra-wrap').hidden = document.getElementById('nova-localidade').value !== '_nova'
}
async function continuarNova() {
  const erro = document.getElementById('nova-erro')
  const ibge = +document.getElementById('nova-municipio').value
  const com = document.getElementById('nova-comunidade').value
  const outra = document.getElementById('nova-com-outra').value.trim()
  const data = document.getElementById('nova-data').value
  const temLoc = !document.getElementById('nova-loc-wrap').hidden
  const loc = temLoc ? document.getElementById('nova-localidade').value : ''
  const locOutra = document.getElementById('nova-loc-outra').value.trim()
  if (!data || !ibge || !com || (com === '_nova' && outra.length < 2)) {
    erro.textContent = 'Preencha data, município e comunidade.'; erro.hidden = false; return
  }
  if (loc === '_nova' && locOutra.length < 2) {
    erro.textContent = 'Escreva o nome da sublocalidade ou escolha "Não informar".'; erro.hidden = false; return
  }
  const treino = !!App.treinoAtivo
  const q = await questionarioAtual()
  if (!q) { erro.textContent = 'Questionário não disponível neste aparelho. Sincronize.'; erro.hidden = false; return }
  // área designada (setores da APA): no treino só mostra, não trava nem numera
  let campo = {}
  if (!treino && com === '_nova') {
    const a = await DiagCampo.apaDaOutra(outra, true)
    if (a) { mostrarApaDaOutra(a); erro.textContent = 'Escolha ' + a.nome + ' na lista de comunidades.'; erro.hidden = false; return }
  }
  if (!treino && com !== '_nova') {
    const r = await DiagCampo.avaliar(App.usuario.id, com)
    const c = DiagCampo.conferirNova(r, document.getElementById('nova-area'))
    if (c.erro) { erro.textContent = c.erro; erro.hidden = false; await atualizarAreaNova(true); return }
    campo = c.campos
    if (c.precisaNumero) {
      campo.numero_designado = await DiagCampo.numeroPara(App.usuario.id, campo.designacao_id)
      if (!campo.numero_designado) { erro.textContent = 'Meta desta área cumprida. Peça mais à coordenação.'; erro.hidden = false; return }
    }
  }
  const mun = ((await dCacheGet('municipios')) || []).find(m => m.ibge === ibge)
  const disp = await dDispositivoId()
  App.ficha = {
    uuid_cliente: uuid(), usuario_id: App.usuario.id, estado: 'rascunho', treino,
    codigo: DiagRegras.gerarCodigo(mun.sigla, data, disp, await dProximoSeq(data), treino ? 'TRE' : 'DSA'),
    questionario_id: q.id, municipio_ibge: ibge,
    comunidade_id: com === '_nova' ? null : com, comunidade_nova: com === '_nova' ? outra : null,
    localidade_id: loc && loc !== '_nova' ? loc : null, localidade_nova: loc === '_nova' ? locOutra : null,
    dt_entrevista: data, iniciada_em: new Date().toISOString(), finalizada_em: null,
    aviso_lido: false, aceitou_participar: null, respostas: {}, moradores: [],
    entrevistado_nome: '', obs_localizacao: '', lat: null, lon: null, dispositivo_id: disp, bloco_atual: 0,
  }
  Object.assign(App.ficha, campo)
  await dConfigSet('ultimo_municipio', ibge)
  if (com !== '_nova') await dConfigSet('ultima_comunidade', com)
  if (temLoc) await dConfigSet('ultima_localidade', loc && loc !== '_nova' ? loc : null)
  document.getElementById('aviso-texto').textContent = q.aviso_entrevistado
  document.getElementById('aviso-lido').checked = false
  document.querySelectorAll('input[name="aviso-fotos"], input[name="aviso-audio"]').forEach(r => { r.checked = false })
  document.getElementById('aviso-erro').hidden = true
  mostrar('t-aviso')
}
async function decidirAviso(aceitou) {
  const lido = document.getElementById('aviso-lido').checked
  if (!lido) {
    const e = document.getElementById('aviso-erro'); e.textContent = 'Marque que o aviso foi lido.'; e.hidden = false; return
  }
  // Fotos: autorização pedida SEPARADAMENTE (aviso v4). Só vale se aceitou;
  // "Não" desliga a câmera e o banco recusa foto da ficha.
  const fotosSel = document.querySelector('input[name="aviso-fotos"]:checked')
  if (aceitou && !fotosSel) {
    const e = document.getElementById('aviso-erro'); e.textContent = 'Marque se a família autoriza ou não as fotos.'; e.hidden = false; return
  }
  // Gravação de áudio: mesma lógica, pergunta própria (aviso v5)
  const audioSel = document.querySelector('input[name="aviso-audio"]:checked')
  if (aceitou && !audioSel) {
    const e = document.getElementById('aviso-erro'); e.textContent = 'Marque se a família autoriza ou não gravar em áudio.'; e.hidden = false; return
  }
  const f = App.ficha
  f.aviso_lido = true; f.aceitou_participar = aceitou
  f.fotos_autorizadas = aceitou ? fotosSel.value === 'sim' : null
  f.audio_autorizado = aceitou ? audioSel.value === 'sim' : null
  if (!aceitou) {
    await marcarFimCampo(f)
    f.estado = 'pronta'; f.finalizada_em = new Date().toISOString()
    await dFichaSalvar(f)
    aviso('Recusa registrada. Obrigado.', 'info')
    irInicio(); return
  }
  await dFichaSalvar(f)
  abrirFicha(f.uuid_cliente)
}

// ── Ficha ──────────────────────────────────────────────────────────────
async function abrirFicha(uuidFicha, irParaChave, irParaRevisao) {
  const f = await dFichaObter(uuidFicha)
  let qs = (await dCacheGet('questionarios')) || {}
  if (!qs[f.questionario_id] && diagDb && await dSyncTemConexao()) {
    await dSyncGarantirVersoes(App.usuario.id)          // versão antiga (ex.: devolvida na v1)
    qs = (await dCacheGet('questionarios')) || {}
  }
  const q = qs[f.questionario_id] || await dCacheGet('questionario')
  if (!q || q.id !== f.questionario_id) { aviso('A versão do questionário desta ficha não está no aparelho. Conecte à internet e toque em Sincronizar.', 'erro'); return }
  App.ficha = f; App.estrutura = q.estrutura
  App.bloco = f.bloco_atual || 0
  sairModoPendencias()
  await carregarFotos()
  await carregarAudios()
  DiagForm.iniciar({
    ficha: f, estrutura: q.estrutura, sugestoes: await sugestoesCombinadas(), fotos: App.fotos, audios: App.audios,
    aoMudar: redesenhar => { salvarFichaAtual(); if (redesenhar) redesenharFicha() },
    aoPedirGps: capturarGps, aoFoto: adicionarFoto, aoRemoverFoto: removerFoto,
    gravando: () => App.gravacao && App.gravacao.chave,
    aoGravarAudio: gravarAudio, aoPararAudio: () => App.gravacao && App.gravacao.ctrl.parar(), aoApagarAudio: apagarAudio,
    aoAviso: msg => aviso(msg, 'aviso'),
  })
  DiagForm.sincronizarEntrevistado()
  document.getElementById('ficha-codigo').textContent = f.codigo
  App.areaSitAnterior = null
  atualizarFaixaFicha()
  document.getElementById('ficha-devolvida').innerHTML = f.status_servidor === 'devolvida' && f.motivo_devolucao
    ? '<div class="faixa faixa-aviso"><b>Devolvida pela coordenação:</b> ' + esc(f.motivo_devolucao) + '</div>' : ''
  if (irParaChave) App.bloco = blocoDaChave(irParaChave)
  // devolvida: abre na revisão (motivo + pendências agrupadas), não no bloco 1
  if (irParaRevisao) { abrirRevisao(); return }
  mostrar('t-ficha')
  desenharBloco(irParaChave)
}

// sugestões do servidor + respostas que se repetem nas fichas DESTE aparelho
async function sugestoesCombinadas() {
  const s = JSON.parse(JSON.stringify((await dCacheGet('sugestoes')) || {}))
  const fichas = await dFichasDoUsuario(App.usuario.id)
  const add = (k, t) => { if (!t || t === DiagRegras.NR) return; s[k] = s[k] || []; if (!s[k].some(x => x.toLowerCase() === t.toLowerCase())) s[k].push(t) }
  const cont = {}
  fichas.forEach(f => {
    ;['producao_produtos', 'participa_org_quais'].forEach(k => { const t = (f.respostas || {})[k]; if (typeof t === 'string') cont[k + '|' + t.trim()] = (cont[k + '|' + t.trim()] || 0) + 1 })
    ;(f.moradores || []).forEach(m => ['parentesco', 'escolaridade', 'atividade_principal'].forEach(c => { if (m[c]) cont['moradores.' + c + '|' + m[c].trim()] = (cont['moradores.' + c + '|' + m[c].trim()] || 0) + 1 }))
  })
  Object.keys(cont).forEach(k => { if (cont[k] >= 2) { const i = k.indexOf('|'); add(k.slice(0, i), k.slice(i + 1)) } })
  return s
}

let _salvarTimer = null
function salvarFichaAtual() {
  clearTimeout(_salvarTimer)
  _salvarTimer = setTimeout(() => { if (App.ficha) dFichaSalvar(App.ficha) }, 250)
}

function blocoDaChave(chave) {
  // a lista de moradores era do 1º bloco até a v6; na v7 o 1º é o controle da entrevista
  return Math.max(0, DiagForm.blocos().findIndex(b => b.perguntas.some(p => chave === 'moradores' ? p.tipo === 'tabela' : p.chave === chave)))
}

function desenharBloco(destacar) {
  const bs = DiagForm.blocos()
  const b = bs[App.bloco]
  document.getElementById('ficha-bloco').textContent = (App.bloco + 1) + ' de ' + bs.length + ' · ' + b.titulo
  document.getElementById('ficha-prog').style.width = Math.round(100 * (App.bloco + 1) / bs.length) + '%'
  const corpo = document.getElementById('ficha-corpo')
  corpo.innerHTML = DiagForm.renderBloco(App.bloco, destacar)
  if (b.id === '_fotos') { DiagFoto.aquecerGps(); DiagFoto.prepararLogos() }   // GPS esquenta enquanto a pessoa enquadra
  corpo.querySelectorAll('.foto img').forEach((img, i) => { if (App.fotos[i] && App.fotos[i]._url) img.src = App.fotos[i]._url })
  // botões ficam no FIM do bloco (depois da última pergunta), não fixos
  document.getElementById('fim-bloco-txt').textContent = 'Fim do bloco ' + (App.bloco + 1) + ' de ' + bs.length + ' · ' + b.titulo
  document.getElementById('btn-anterior').disabled = App.bloco === 0
  document.getElementById('btn-proximo').innerHTML = App.bloco === bs.length - 1
    ? 'Revisar a ficha' : 'Próximo<small>' + esc(bs[App.bloco + 1].titulo) + '</small>'
  if (destacar) {
    const el = document.getElementById('perg-' + destacar)
    if (el) setTimeout(() => el.scrollIntoView({ block: 'center' }), 50)
  }
}

function navegar(delta) {
  const bs = DiagForm.blocos()
  if (App.bloco + delta >= bs.length) { abrirRevisao(); return }
  App.bloco = Math.max(0, Math.min(bs.length - 1, App.bloco + delta))
  App.ficha.bloco_atual = App.bloco
  salvarFichaAtual()
  desenharBloco()
  window.scrollTo(0, 0)
}

// GPS pontual: uma leitura, nunca trava (sem sinal = segue sem localização)
function capturarGps() {
  if (!navigator.geolocation) { aviso('Este aparelho não informa localização.', 'aviso'); return }
  aviso('Buscando localização…', 'info')
  navigator.geolocation.getCurrentPosition(p => {
    const f = App.ficha
    f.lat = Math.round(p.coords.latitude * 1e6) / 1e6
    f.lon = Math.round(p.coords.longitude * 1e6) / 1e6
    f.gps_precisao_m = Math.round(p.coords.accuracy * 10) / 10
    f.gps_em = new Date(p.timestamp).toISOString()
    salvarFichaAtual(); desenharBloco()
    aviso('Localização registrada.', 'ok')
  }, () => aviso('Não foi possível obter a localização. Pode seguir sem ela.', 'aviso'),
  { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 })
}

// ── Fotos: comprimidas no aparelho (~1600 px, JPEG). O canvas descarta o
// EXIF — inclusive o GPS gravado na foto; a localização oficial é a da ficha.
async function carregarFotos() {
  App.fotos.forEach(ft => { if (ft._url && ft._url.startsWith('blob:')) URL.revokeObjectURL(ft._url) })
  App.fotos.length = 0
  const lista = await dFotosDaFicha(App.ficha.uuid_cliente)
  lista.forEach(ft => {
    const dados = ft.bytes ? new Blob([ft.bytes], { type: ft.mime || 'image/jpeg' }) : ft.blob
    ft._url = dados && dados.size ? URL.createObjectURL(dados) : ''
    App.fotos.push(ft)
  })
}
// Foto: GPS do momento (ou da ficha), carimbo, 1280 px, JPEG ≤ 350 KB, EXIF —
// tudo em js/diag-foto.js. Guardada como BYTES e relida na hora: se não voltar
// íntegra do armazenamento, avisa já (é o único momento de tirar de novo).
async function adicionarFoto(arquivo, tema, legenda) {
  if (App.ficha.fotos_autorizadas === false) { aviso('A família não autorizou fotos nesta ficha.', 'aviso'); return }
  if (App.fotos.length >= 8) { aviso('Limite de 8 fotos por ficha.', 'aviso'); return }
  const f = App.ficha
  try {
    aviso('Processando a foto…', 'info')
    let gps = await DiagFoto.lerGps(10000), origem = gps ? 'foto' : null
    if (!gps && f.lat != null && f.lon != null) { gps = { lat: +f.lat, lon: +f.lon, precisao: f.gps_precisao_m != null ? +f.gps_precisao_m : null }; origem = 'ficha' }
    const quando = new Date()
    const r = await DiagFoto.processar(arquivo, {
      codigo: f.codigo, tema: DiagForm.ROTULO_TEMA[tema] || tema, entrevistador: App.usuario && App.usuario.nome_completo,
      gps, gpsOrigem: origem, quando, appVersao: DIAG_APP_VERSAO })
    const ft = { uuid_cliente: uuid(), ficha_uuid: f.uuid_cliente, bytes: r.bytes, mime: r.mime, tamanho: r.tamanho,
                 tema, legenda: legenda || null, tirada_em: quando.toISOString(), enviada: false,
                 lat: gps ? gps.lat : null, lon: gps ? gps.lon : null,
                 gps_precisao_m: gps && gps.precisao != null ? Math.round(gps.precisao * 10) / 10 : null, gps_origem: origem }
    await dFotoSalvar(ft)
    const volta = await dFotoObter(ft.uuid_cliente)
    if (!volta || !volta.bytes || volta.bytes.byteLength !== r.tamanho) {
      await dFotoApagar(ft.uuid_cliente)
      aviso('A foto não foi guardada no celular. Tire de novo.', 'erro')
      return
    }
    await carregarFotos(); desenharBloco()
    aviso('Foto guardada (' + Math.round(r.tamanho / 1024) + ' KB' + (gps ? '' : ', sem GPS') + ').', gps ? 'ok' : 'aviso')
  } catch (e) {
    console.warn(e); aviso('Não foi possível guardar a foto. Tire de novo.', 'erro')
  }
}
// ── Áudio (js/diag-audio.js): uma gravação por pergunta de texto aberto ──
async function carregarAudios() {
  Object.values(App.audios).forEach(a => { if (a._url) URL.revokeObjectURL(a._url) })
  Object.keys(App.audios).forEach(k => { delete App.audios[k] })
  for (const a of await dAudiosDaFicha(App.ficha.uuid_cliente)) {
    a._url = a.bytes && a.bytes.byteLength ? URL.createObjectURL(new Blob([a.bytes], { type: a.mime || 'audio/webm' })) : ''
    App.audios[a.pergunta_chave] = a
  }
}
async function gravarAudio(chave) {
  const f = App.ficha
  if (f.audio_autorizado !== true) { aviso('A família não autorizou gravar em áudio.', 'aviso'); return }
  if (App.gravacao) { aviso('Pare a gravação em andamento primeiro.', 'aviso'); return }
  const maxS = (App.estrutura && App.estrutura.audio_max_s) || 180
  try {
    const ctrl = await DiagAudio.iniciar({
      maxS,
      aoTick: s => { const el = document.getElementById('grav-tempo'); if (el) el.textContent = DiagAudio.fmt(s) },
      aoFim: r => guardarAudio(chave, r),
    })
    App.gravacao = { chave, ctrl }
    redesenharFicha()
  } catch (e) {
    console.warn(e)
    aviso(/Permission|NotAllowed|denied/i.test(String(e && (e.name || e.message)))
      ? 'Permita o uso do microfone para gravar (configurações do navegador).' : 'Não foi possível usar o microfone.', 'erro')
  }
}
async function guardarAudio(chave, r) {
  App.gravacao = null
  if (r.erro || !r.tamanho) { aviso('A gravação não foi guardada. Grave de novo.', 'erro'); redesenharFicha(); return }
  const f = App.ficha
  const anterior = App.audios[chave]
  const a = { uuid_cliente: uuid(), ficha_uuid: f.uuid_cliente, pergunta_chave: chave, bytes: r.bytes, mime: r.mime,
              tamanho: r.tamanho, duracao_s: r.duracao_s, gravado_em: new Date().toISOString(), enviada: false }
  await dAudioSalvar(a)
  const volta = await dAudioObter(a.uuid_cliente)
  if (!volta || !volta.bytes || volta.bytes.byteLength !== r.tamanho) {
    await dAudioApagar(a.uuid_cliente)
    aviso('A gravação não foi guardada no celular. Grave de novo.', 'erro'); redesenharFicha(); return
  }
  // regravar: a anterior sai do aparelho (se já subiu, o servidor a troca ao reenviar)
  if (anterior) await dAudioApagar(anterior.uuid_cliente)
  await carregarAudios(); redesenharFicha()
  aviso('Gravação guardada (' + DiagAudio.fmt(r.duracao_s) + ').', 'ok')
}
async function apagarAudio(uuidAudio) {
  const a = await dAudioObter(uuidAudio)
  if (!a || a.enviada) return
  await dAudioApagar(uuidAudio)
  await carregarAudios(); redesenharFicha()
}
// pergunta com gravação não é "em branco" (a transcrição pode vir depois)
function comAudioNaoPendente(alertas) {
  return alertas.filter(a => !(a.tipo === 'pendente' && a.chave && App.audios[a.chave]))
}

async function removerFoto(uuidFoto) {
  await dFotoApagar(uuidFoto)
  await carregarFotos(); desenharBloco()
}

// ── Revisão antes de salvar ────────────────────────────────────────────
function abrirRevisao() {
  const f = App.ficha
  let alertas = []
  let erroEstrutura = null
  try {
    const norm = DiagRegras.normalizar(App.estrutura, f.respostas || {}, f.moradores || [])
    alertas = comAudioNaoPendente(DiagRegras.alertas(App.estrutura, norm, f.moradores || [], { comunidade_nova: !f.comunidade_id }))
  } catch (e) { erroEstrutura = e.message }
  document.getElementById('revisao-codigo').textContent = f.codigo
  document.getElementById('revisao-devolvida').innerHTML = f.status_servidor === 'devolvida' && f.motivo_devolucao
    ? '<div class="faixa faixa-aviso"><b>Devolvida pela coordenação:</b> ' + esc(f.motivo_devolucao) + '</div>' : ''
  const pend = alertas.filter(a => a.tipo === 'pendente').length
  document.getElementById('revisao-resumo').innerHTML = erroEstrutura
    ? '<div class="faixa faixa-erro">Há uma resposta em formato inválido (' + esc(erroEstrutura) + '). Volte à pergunta e responda de novo.</div>'
    : alertas.length === 0
      ? '<div class="faixa faixa-ok">Tudo respondido. Pode salvar.</div>'
      : '<div class="faixa faixa-aviso">' + (pend ? pend + ' pergunta(s) em branco. ' : '') +
        'Toque para voltar à pergunta e completar, ou marque "Não respondeu". Você pode salvar mesmo assim — a coordenação verá os avisos.</div>'
  // agrupadas por bloco, na ordem do questionário; aviso sem pergunta vai em "Geral"
  const bs = DiagForm.blocos()
  const grupos = new Map()
  alertas.forEach(a => {
    const ir = a.chave || (a.tipo === 'entrevistado_fora_da_1a_linha' ? 'moradores' : '')
    const k = ir ? blocoDaChave(ir) : -1
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(a)
  })
  document.getElementById('revisao-lista').innerHTML = [...grupos.keys()].sort((x, y) => x - y).map(k =>
    '<h2 class="rev-grupo">' + (k < 0 ? 'Geral' : 'Bloco ' + (k + 1) + ' · ' + esc(bs[k].titulo)) + '</h2><div class="rev-lista">' +
    grupos.get(k).map(a => {
      const ir = a.chave || (a.tipo === 'entrevistado_fora_da_1a_linha' ? 'moradores' : '')
      return '<button type="button" class="item-ficha" data-ir="' + esc(ir) + '">' +
        '<span class="meio">' + esc(DiagRegras.descreverAlerta(a, App.estrutura)) + '</span>' +
        (ir ? '<span class="chev">' + ic('chev') + '</span>' : '') + '</button>'
    }).join('') + '</div>').join('')
  document.getElementById('btn-concluir').disabled = !!erroEstrutura
  const btnPend = document.getElementById('btn-pendencias')
  const nPend = erroEstrutura ? 0 : pendentesAgora().length
  btnPend.hidden = nPend === 0
  btnPend.textContent = nPend === 1 ? 'Resolver a pendência' : 'Resolver as ' + nPend + ' pendências, uma por vez'
  mostrar('t-revisao')
}

// ── Modo pendências ────────────────────────────────────────────────────
// Da revisão, vai direto a cada pergunta em branco, uma por vez, sem passar
// pelos blocos já respondidos. A lista é recalculada a cada resposta (mesma
// regra da revisão, DiagRegras.alertas): pergunta que passa a valer por salto
// entra na fila; a que deixa de valer sai (se ainda não foi vista).
function pendentesAgora() {
  const f = App.ficha
  try {
    const norm = DiagRegras.normalizar(App.estrutura, f.respostas || {}, f.moradores || [])
    return comAudioNaoPendente(DiagRegras.alertas(App.estrutura, norm, f.moradores || [], { comunidade_nova: !f.comunidade_id }))
      .filter(a => a.tipo === 'pendente' && a.chave)
      .map(a => ({ chave: a.chave, n: a.n }))
      .sort((a, b) => a.n - b.n)
  } catch (e) { return [] }
}

function abrirPendencias(chaveInicial) {
  const lista = pendentesAgora()
  if (!lista.length) { abrirRevisao(); return }
  const ini = lista.find(p => p.chave === chaveInicial) || lista[0]
  App.pend = { seq: lista, atual: ini.chave, vistas: new Set([ini.chave]) }
  document.getElementById('bloco-nav').hidden = true
  document.getElementById('pend-nav').hidden = false
  document.getElementById('pend-barra').hidden = false
  mostrar('t-ficha')
  desenharPendencia()
}

function sairModoPendencias() {
  App.pend = null
  document.getElementById('bloco-nav').hidden = false
  document.getElementById('pend-nav').hidden = true
  document.getElementById('pend-barra').hidden = true
}

// a sequência só cresce com o que o salto abriu; o que já foi visto fica
// (para o "Anterior" continuar funcionando e o ponto ficar verde)
function atualizarSeqPendencias() {
  const agora = pendentesAgora()
  const emAberto = new Set(agora.map(p => p.chave))
  const pd = App.pend
  pd.seq = pd.seq.filter(p => emAberto.has(p.chave) || pd.vistas.has(p.chave))
  agora.forEach(p => { if (!pd.seq.some(x => x.chave === p.chave)) pd.seq.push(p) })
  pd.seq.sort((a, b) => a.n - b.n)
  return emAberto
}

function proximaPendencia(emAberto) {
  const pd = App.pend
  const i = pd.seq.findIndex(p => p.chave === pd.atual)
  return pd.seq.slice(i + 1).find(p => emAberto.has(p.chave)) || null
}

function desenharPendencia() {
  const pd = App.pend
  const emAberto = atualizarSeqPendencias()
  const i = pd.seq.findIndex(p => p.chave === pd.atual)
  document.getElementById('ficha-bloco').textContent = 'Corrigindo pendências'
  document.getElementById('ficha-prog').style.width = Math.round(100 * (i + 1) / pd.seq.length) + '%'
  const feitas = pd.seq.filter(p => !emAberto.has(p.chave)).length
  // pontos só enquanto cabem numa linha; com muitas, só a contagem de resolvidas
  document.getElementById('pend-barra').innerHTML = '<b>Pendência ' + (i + 1) + ' de ' + pd.seq.length + '</b>' +
    (pd.seq.length <= 15
      ? '<span class="pend-pontos" aria-hidden="true">' + pd.seq.map(p =>
          '<i class="' + (p.chave === pd.atual ? 'atual' : emAberto.has(p.chave) ? '' : 'feita') + '"></i>').join('') + '</span>'
      : ' <span class="pend-feitas">' + feitas + ' resolvida' + (feitas === 1 ? '' : 's') + '</span>')
  const corpo = document.getElementById('ficha-corpo')
  corpo.innerHTML = DiagForm.renderPendencia(pd.atual)
  corpo.querySelectorAll('.foto img').forEach((img, k) => { if (App.fotos[k] && App.fotos[k]._url) img.src = App.fotos[k]._url })
  document.getElementById('btn-pend-anterior').disabled = i <= 0
  const prox = proximaPendencia(emAberto)
  const perg = prox && prox.chave !== 'moradores' ? DiagRegras.porChave(App.estrutura)[prox.chave] : null
  document.getElementById('btn-pend-proxima').innerHTML = prox
    ? 'Próxima<small>P' + prox.n + (perg ? ' · ' + esc(perg.texto) : ' · Moradores') + '</small>'
    : 'Concluir<small>voltar à revisão</small>'
}

function navegarPendencia(delta) {
  const pd = App.pend
  salvarFichaAtual()
  if (delta > 0) {
    const prox = proximaPendencia(atualizarSeqPendencias())
    if (!prox) { sairModoPendencias(); abrirRevisao(); return }
    pd.atual = prox.chave
  } else {
    const i = pd.seq.findIndex(p => p.chave === pd.atual)
    if (i <= 0) return
    pd.atual = pd.seq[i - 1].chave
  }
  pd.vistas.add(pd.atual)
  desenharPendencia()
  window.scrollTo(0, 0)
}

function redesenharFicha() {
  if (App.pend) desenharPendencia(); else desenharBloco()
}

// ── Meu painel ─────────────────────────────────────────────────────────
// Só as fichas de quem está logado. Base = foto do servidor
// (diag_meu_painel, trazida na sincronização e guardada no aparelho, abre
// sem sinal) + as concluídas que ainda estão na fila deste aparelho (ainda
// não chegaram ao servidor). Treino fica sempre à parte.
function trocarAbaInicio(aba, soDesenhar) {
  App.abaIni = aba
  document.getElementById('aba-entrevistas').setAttribute('aria-selected', aba === 'entrevistas')
  document.getElementById('aba-painel').setAttribute('aria-selected', aba === 'painel')
  document.getElementById('ini-entrevistas').hidden = aba !== 'entrevistas'
  document.getElementById('ini-painel').hidden = aba !== 'painel'
  document.getElementById('ini-titulo').textContent = aba === 'painel' ? 'Meu painel' : 'Entrevistas'
  if (aba === 'painel') desenharPainel()
  if (!soDesenhar) window.scrollTo(0, 0)
}

const _fmtN = n => Number(n || 0).toLocaleString('pt-BR')
function _diaIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }

async function desenharPainel() {
  await desenharPainelNumeros()
  await desenharMapaPainel()
}
async function desenharPainelNumeros() {
  const u = App.usuario
  const el = document.getElementById('ini-painel')
  const srv = (await dConfigGet('painel_' + u.id)) || null
  const fichas = await dFichasDoUsuario(u.id)
  // concluídas que ainda não estão no servidor (nunca enviadas)
  const naFila = fichas.filter(f => !f.servidor_id && !f.status_servidor &&
    ['pronta', 'enviando', 'erro', 'aguardando_permissao'].includes(f.estado))
  const locais = naFila.filter(f => !f.treino)
  const treino = ((srv && srv.treino) || 0) + naFila.filter(f => f.treino).length
  const rodape = '<p class="dica" style="text-align:center">' + (srv
    ? 'Atualizado em ' + new Date(srv.gerado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : 'Sincronize com internet para trazer os números do servidor.') +
    (treino ? ' · treino fora da conta (' + treino + ' ficha' + (treino > 1 ? 's' : '') + ' TRE-)' : '') + '</p>'

  if (App.soTreino) {
    el.innerHTML = '<div class="pn-total"><b>' + _fmtN(treino) + '</b><span>fichas de treino feitas por você</span></div>' +
      '<div class="faixa faixa-treino-info">Seu perfil usa o app só em modo treino. Fichas de treino não contam nos números do diagnóstico.</div>' + rodape
    return
  }

  const st = (srv && srv.por_status) || {}
  const total = ((srv && srv.total) || 0) + locais.length
  const aceitasLoc = locais.filter(f => f.aceitou_participar)
  const recusas = ((srv && srv.recusas) || 0) + (locais.length - aceitasLoc.length)
  const pessoas = ((srv && srv.pessoas) || 0) + aceitasLoc.reduce((s, f) => s + (f.moradores || []).length, 0)
  const porDia = {}
  ;((srv && srv.por_dia) || []).forEach(d => { porDia[d.dia] = (porDia[d.dia] || 0) + d.n })
  locais.forEach(f => { porDia[f.dt_entrevista] = (porDia[f.dt_entrevista] || 0) + 1 })
  const hoje = new Date(); hoje.setHours(12, 0, 0, 0)
  const dias = []
  for (let k = 13; k >= 0; k--) { const d = new Date(hoje); d.setDate(d.getDate() - k); dias.push(_diaIso(d)) }
  const nHoje = porDia[dias[13]] || 0
  const nSemana = dias.slice(7).reduce((s, d) => s + (porDia[d] || 0), 0)
  const max = Math.max(1, ...dias.map(d => porDia[d] || 0))
  const ddmm = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7)

  const comunidades = (await dCacheGet('comunidades')) || []
  const porCom = {}
  ;((srv && srv.por_comunidade) || []).forEach(c => { porCom[c.nome] = (porCom[c.nome] || 0) + c.n })
  locais.forEach(f => {
    const nome = f.comunidade_nova || (comunidades.find(c => c.id === f.comunidade_id) || {}).nome || '—'
    porCom[nome] = (porCom[nome] || 0) + 1
  })
  const coms = Object.entries(porCom).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

  const selo = (cls, txt, n) => n ? '<span class="selo ' + cls + '">' + txt.replace('#', _fmtN(n)) + '</span>' : ''
  el.innerHTML =
    '<div class="pn-total"><b>' + _fmtN(total) + '</b><span>entrevista' + (total === 1 ? '' : 's') + ' feita' + (total === 1 ? '' : 's') + ' por você</span></div>' +
    '<div class="pn-status">' +
      selo('selo-validada', '✓ # validada' + ((st.validada || 0) === 1 ? '' : 's'), st.validada) +
      selo('selo-pronta', '● # em conferência', st.enviada) +
      selo('selo-devolvida', '↺ # para corrigir', st.devolvida) +
      selo('selo-rascunho', '# no aparelho', locais.length) +
      selo('selo-rascunho', '# descartada' + ((st.descartada || 0) === 1 ? '' : 's'), st.descartada) +
    '</div>' +
    '<div class="pn-kpis">' +
      '<div class="pn-kpi"><b>' + _fmtN(nHoje) + '</b><span>hoje · ' + _fmtN(nSemana) + ' em 7 dias</span></div>' +
      '<div class="pn-kpi"><b>' + _fmtN(pessoas) + '</b><span>pessoas nos domicílios</span></div>' +
      '<div class="pn-kpi"><b>' + (srv && srv.tempo_medio_min != null ? _fmtN(srv.tempo_medio_min) + ' min' : '—') + '</b><span>tempo médio de entrevista</span></div>' +
      '<div class="pn-kpi"><b>' + _fmtN(recusas) + '</b><span>recusa' + (recusas === 1 ? '' : 's') +
        (total ? ' · ' + Math.round(100 * (total - recusas) / total) + '% aceitaram' : '') + '</span></div>' +
    '</div>' +
    '<div class="pn-cartao"><h3>Entrevistas por dia · últimos 14 dias</h3>' +
      '<div class="pn-barras" role="img" aria-label="' + esc(dias.map(d => ddmm(d) + ': ' + (porDia[d] || 0)).join('; ')) + '">' +
      dias.map((d, k) => {
        const n = porDia[d] || 0
        return '<span class="col' + (k === 13 ? ' hoje' : '') + '" title="' + ddmm(d) + ': ' + n + '">' +
          (n && n === max ? '<em style="bottom:calc(' + Math.round(100 * n / max) + '% + 2px)">' + n + '</em>' : '') +
          '<i' + (n ? ' style="height:' + Math.max(4, Math.round(100 * n / max)) + '%"' : ' class="zero"') + '></i></span>'
      }).join('') + '</div>' +
      '<div class="pn-eixo"><span>' + ddmm(dias[0]) + '</span><span>hoje</span></div></div>' +
    (coms.length ? '<div class="pn-cartao"><h3>Por comunidade</h3>' +
      coms.map(([nome, n]) => '<div class="pn-com"><span>' + esc(nome) + '</span><b>' + _fmtN(n) + '</b></div>').join('') + '</div>' : '') +
    rodape
}

async function concluirFicha() {
  const f = App.ficha
  f.respostas = DiagRegras.normalizar(App.estrutura, f.respostas || {}, f.moradores || [])
  await marcarFimCampo(f)
  f.finalizada_em = new Date().toISOString()
  f.estado = 'pronta'
  f.erro_msg = null
  await dFichaSalvar(f)
  App.ficha = null
  aviso('Ficha salva e na fila de envio.', 'ok')
  irInicio()
}

// ── Área designada (setores da APA) ────────────────────────────────────
// Regra e textos em js/diag-campo.js; aqui só a ligação com as telas.
let _desligarCampo = null
function campoGps(tela) {
  const vale = tela === 't-inicio' || tela === 't-nova' || tela === 't-ficha' || tela === 't-mapa'
  if (!vale) { if (_desligarCampo) { _desligarCampo(); _desligarCampo = null }; DiagCampo.desligar(); return }
  DiagCampo.pacote().then(pk => {
    // só pede a localização a quem tem área designada (ou está numa APA com setores)
    if (!pk.designacoes.length && !(tela === 't-nova' && pk.setores.length)) return
    if (!_desligarCampo) _desligarCampo = DiagCampo.aoMudar(() => {
      if (App.tela === 't-nova') atualizarAreaNova()
      else if (App.tela === 't-ficha') atualizarFaixaFicha()
      else if (App.tela === 't-mapa') atualizarMapaEu()
      else if (App.tela === 't-inicio' && App.usuario) {
        DiagCampo.htmlInicio(App.usuario.id).then(h => { document.getElementById('ini-areas').innerHTML = h })
        if (_mapaPainel) _mapaPainel.eu(DiagCampo.posicao(120000))
      }
    })
    DiagCampo.ligar()
  })
}

// ── Mapa da área: você e as casas já entrevistadas (diag_26) ─────────────
let _mapa = null
async function abrirMapaArea(voltar) {
  document.getElementById('btn-mapa-voltar').dataset.voltar = voltar || 't-inicio'
  mostrar('t-mapa')
  if (!_mapa) {
    _mapa = DiagMapa.criar(document.getElementById('mapa-area'), {
      rotulo: 'Mapa da sua área com as casas já entrevistadas',
      satelite: localStorage.getItem('diag_mapa_sat') !== '0',
      aoTocar: tocarCasa,
      aoArrastar: () => { if (App.mapaSeguir) { App.mapaSeguir = false; marcarMapaSeguir() } },
    })
  }
  marcarMapaSeguir()
  document.getElementById('btn-mapa-sat').setAttribute('aria-pressed', String(localStorage.getItem('diag_mapa_sat') !== '0'))
  document.getElementById('mapa-info').textContent = 'Toque num ponto para ver o que foi feito ali.'
  await desenharMapaArea(true)
}
// o que o mapa desenha: os setores da(s) APA(s) em que a pessoa trabalha (os dela em destaque),
// as casas e o texto-resumo. Usado pela tela do mapa e pelo quadro do "Meu painel".
async function dadosMapaArea() {
  const uid = App.usuario.id
  const pk = await DiagCampo.pacote()
  const porId = {}; pk.setores.forEach(s => { porId[s.id] = s })
  const meus = new Set(pk.designacoes.filter(d => porId[d.setor_id]).map(d => d.setor_id))
  const coms = new Set([...meus].map(id => porId[id].comunidade_id))
  const gere = (pk.casas || []).some(c => c.ficha_id)      // só quem gere recebe o id da ficha (diag_30): vê todas as áreas
  const setores = pk.setores.filter(s => meus.size && !gere ? coms.has(s.comunidade_id) : true)
  const poligonos = setores.map((s, i) => ({ geojson: s.geojson, classe: meus.has(s.id) ? 'meu' : (meus.size ? 'outro' : ''),
    cor: DiagMapa.corSetor(i), rotulo: DiagCampo.nomeSetor(s), rotuloCurto: 'Setor ' + (s.numero || s.codigo), centro: DiagMapa.centro(s.geojson) }))
  const legenda = setores.map((s, i) =>
    '<span><i class="lg-setor" style="--c:' + DiagMapa.corSetor(i) + '"></i>' + esc(DiagCampo.nomeSetor(s)) + (meus.has(s.id) ? ' <b>(sua área)</b>' : '') + '</span>').join('')
  const casas = (await DiagCampo.casas(uid)).filter(c => gere || !meus.size || meus.has(c.setor_id))
  const pontos = casas.map(c => Object.assign({}, c, {
    classe: (c.propria ? 'prop' : 'col') + (c.recusa ? ' rec' : '') + (c.propria && c.estado && c.estado !== 'enviada' ? ' pend' : ''),
    rotulo: DiagCampo.txtCasa(c) }))
  const n = k => casas.filter(k).length
  const resumo = casas.length
    ? casas.length + ' ponto(s) no mapa: ' + n(c => c.propria && !c.recusa) + ' entrevista(s) sua(s), ' +
      n(c => !c.propria && !c.recusa) + ' de colegas, ' + n(c => c.recusa) + ' recusa(s).'
    : 'Ainda não há entrevista com posição nesta área.'
  const caixa = DiagMapa.bboxDe(setores.filter(s => !meus.size || meus.has(s.id)).map(s => s.bbox))
  return { setores, poligonos, pontos, casas, legenda, resumo, caixa, gere }
}
async function desenharMapaArea(enquadrar) {
  const d = await dadosMapaArea()
  App.mapaCasas = d.casas
  document.getElementById('mapa-setores').innerHTML = d.legenda
  _mapa.dados({ poligonos: d.poligonos, pontos: d.pontos, eu: DiagCampo.posicao(120000) })
  document.getElementById('mapa-resumo').textContent = d.resumo
  document.getElementById('mapa-sessao').innerHTML = App.semSessao ? htmlSemSessao('O mapa mostra só o que já estava neste celular; as entrevistas novas não aparecem.') : ''
  if (d.gere) document.getElementById('mapa-quem').textContent = 'Toque num ponto para ver o resumo da entrevista e as fotos (precisa de internet).'
  if (enquadrar && d.caixa) _mapa.ajustar(d.caixa)
  await atualizarMapaEu()
}

// ── Quadro do mapa no "Meu painel": prévia (toque abre o mapa completo) ──
let _mapaPainel = null
async function desenharMapaPainel() {
  const el = document.getElementById('ini-painel')
  if (_mapaPainel) { _mapaPainel.destruir(); _mapaPainel = null }
  const pk = await DiagCampo.pacote()
  if (!(pk.setores || []).length || App.abaIni !== 'painel') return
  const d = await dadosMapaArea()
  el.querySelectorAll('.pn-mapa').forEach(x => x.remove())      // dois desenhos seguidos não duplicam o quadro
  el.insertAdjacentHTML('afterbegin',
    '<div class="cartao pn-mapa"><h3>Mapa da minha área</h3>' +
    '<div id="pn-mapa" class="pn-mapa-caixa"></div>' +
    '<div class="mapa-legenda">' + d.legenda + '</div>' +
    '<p class="dica">' + esc(d.resumo) + ' ' + esc(DiagCampo.txtPos(DiagCampo.posicao(120000))) + '.</p>' +
    '<button type="button" class="btn btn-sec btn-bloco" data-area-mapa>' + ic('mapa') + 'Abrir o mapa: você e as casas entrevistadas</button></div>')
  let sat = true; try { sat = localStorage.getItem('diag_mapa_sat') !== '0' } catch (e) { /* só preferência */ }
  _mapaPainel = DiagMapa.criar(document.getElementById('pn-mapa'), { rotulo: 'Prévia do mapa da sua área', satelite: sat, estatico: true,
    aoTocar: () => abrirMapaArea('t-inicio') })
  _mapaPainel.dados({ poligonos: d.poligonos, pontos: d.pontos, eu: DiagCampo.posicao(120000) })
  if (d.caixa) _mapaPainel.ajustar(d.caixa)
}
async function atualizarMapaEu() {
  if (!_mapa || App.tela !== 't-mapa') return
  const p = DiagCampo.posicao(120000)
  _mapa.eu(p)
  if (p && App.mapaSeguir && !_mapa.aVista(p.lat, p.lon)) _mapa.centrar(p.lat, p.lon, 16)
  const el = document.getElementById('mapa-perto')
  const pr = await DiagCampo.perto(App.usuario.id, p)
  if (pr) {
    el.innerHTML = '<b>Possível casa já visitada aqui</b><p>A ' + pr.dist + ' m de você: ' + esc(DiagCampo.txtCasa(pr.casa)) + '.</p>'
    el.hidden = false
  } else el.hidden = true
  if (!p) document.getElementById('mapa-info').textContent = DiagCampo.txtPos(null)
}
function tocarCasa(pt) {
  const el = document.getElementById('mapa-info')
  if (!pt) { el.textContent = 'Toque num ponto para ver o que foi feito ali.'; return }
  const p = DiagCampo.posicao(120000)
  el.textContent = DiagCampo.txtCasa(pt) + (p ? ' · a ' + Math.round(DiagMapa.distancia(p.lat, p.lon, pt.lat, pt.lon)) + ' m de você' : '')
  if (pt.ficha_id || (pt.propria && pt.uuid_cliente && !pt.local && (!pt.estado || pt.estado === 'enviada'))) abrirCasa(pt)
}

// ── Resumo da entrevista com fotos (js/diag-resumo.js) ───────────────────
// Só com internet e sessão: é lido na hora e apagado da tela ao fechar.
async function abrirCasa(pt) {
  const corpo = document.getElementById('ov-casa-corpo')
  App.casa = pt; App.casaFotos = []
  document.getElementById('ov-casa-tit').textContent = pt.recusa ? 'Recusa' : 'Entrevista' + (pt.numero ? ' nº ' + pt.numero : '')
  corpo.innerHTML = '<p class="dgc-nota" role="status">Carregando o resumo…</p>'
  abrirOv('ov-casa')
  document.getElementById('ov-casa-tit').focus({ preventScroll: true })
  let html, r = null
  try {
    if (!diagDb || !(await dSyncTemConexao())) html = '<p class="dgc-nota">Sem internet. O resumo e as fotos não ficam guardados no celular; tente de novo com sinal.</p>'
    else if ((await dSyncGarantirSessao()) !== 'ok') html = '<p class="dgc-nota">Sua sessão acabou. Volte ao início, toque em Sincronizar e entre com e-mail e senha.</p>'
    else {
      r = await DiagResumo.buscar(diagDb, pt.ficha_id ? { id: pt.ficha_id } : { uuid_cliente: pt.uuid_cliente }, questionarioDaFicha)
      const [cmp, ent] = await Promise.all([
        diagDb.from('diag_fichas_campo').select('numero_designado,situacao').eq('ficha_id', r.f.id).maybeSingle(),
        diagDb.from('usuarios').select('nome_completo').eq('id', r.f.entrevistador_id).maybeSingle(),
      ])
      const c = cmp.data || {}, setor = ((await DiagCampo.pacote()).setores || []).find(s => s.id === pt.setor_id)
      if (App.casa !== pt) return
      if (!pt.recusa && c.numero_designado) document.getElementById('ov-casa-tit').textContent = 'Entrevista nº ' + c.numero_designado
      html = '<p class="ov-casa-cod">' + esc(r.f.codigo || '') + ' · ' + esc(DiagResumo.SITUACAO[r.f.status] || r.f.status) + '</p><dl>' +
        DiagResumo.linha('Entrevistador(a)', ent.data && ent.data.nome_completo) +
        DiagResumo.linha('Data', DiagResumo.data(r.f.dt_entrevista) + (r.f.finalizada_em ? ', terminou às ' + DiagResumo.hora(r.f.finalizada_em) : '')) +
        DiagResumo.linha('Local', [setor ? DiagCampo.nomeSetor(setor) : '', DiagResumo.LOCAL[c.situacao]].filter(Boolean).join(' · ')) + '</dl>' + DiagResumo.html(r)
    }
  } catch (e) {
    console.warn('[diag-app] resumo da entrevista:', e)
    html = '<p class="dgc-nota" role="alert">Não foi possível carregar o resumo agora. Tente de novo.</p>'
  }
  if (App.casa !== pt) return                    // fechou ou tocou em outro ponto
  corpo.innerHTML = html
  App.casaFotos = r ? r.fotos : []
  corpo.querySelectorAll('[data-foto] img').forEach(async (img, i) => {
    const falhou = () => { const b = img.closest('button'); if (b) b.innerHTML = '<span>Foto não carregou</span>' }
    img.onerror = falhou
    const u = await fotoAssinada(App.casaFotos[i])
    if (u) img.src = u; else falhou()
  })
}
async function questionarioDaFicha(id) {
  const guardado = ((await dCacheGet('questionarios')) || {})[id]
  if (guardado) return guardado
  const { data } = await diagDb.from('diag_questionarios').select('id,estrutura').eq('id', id).maybeSingle()
  return data
}
// endereço temporário (1 h) com a sessão do app — o db do config.js é outra sessão
async function fotoAssinada(ft) {
  const ref = ft && parseStorageUrl(ft.arquivo_url)
  if (!ref) return null
  if (!ft._url) {
    const { data } = await diagDb.storage.from(ref.bucket).createSignedUrl(ref.path, 3600)
    ft._url = data && data.signedUrl
  }
  return ft._url
}
async function abrirFotoCasa(i) {
  const n = App.casaFotos.length
  if (!n) return
  i = (i + n) % n
  App.casaFotoI = i
  const ft = App.casaFotos[i], img = document.getElementById('ov-foto-img'), nova = document.getElementById('ov-foto').hidden
  const txt = DiagResumo.fotoTexto(ft)
  img.removeAttribute('src'); img.alt = txt
  document.getElementById('ov-foto-txt').textContent = txt + (n > 1 ? ' · ' + (i + 1) + ' de ' + n : '')
  document.getElementById('btn-foto-ant').hidden = document.getElementById('btn-foto-prox').hidden = n < 2
  abrirOv('ov-foto')
  if (nova) document.getElementById('btn-foto-fechar').focus()
  const u = await fotoAssinada(ft)
  if (u && App.casaFotos[App.casaFotoI] === ft) img.src = u
}
function marcarMapaSeguir() {
  document.getElementById('btn-mapa-eu').setAttribute('aria-pressed', String(!!App.mapaSeguir))
}

// "Outra" dentro de uma APA com setores: não começa; oferece a APA da lista
function mostrarApaDaOutra(a) {
  const el = document.getElementById('nova-area')
  const chave = 'outra|' + a.comunidade_id + '|' + (a.setor ? a.setor.id : '')
  if (chave !== App.areaChave) { el.innerHTML = DiagCampo.htmlOutra(a); App.areaChave = chave }
  App.areaNova = null
  App.apaOutra = a
  el.hidden = false
  document.getElementById('btn-nova-continuar').disabled = true
}
async function usarApaDaOutra() {
  const a = App.apaOutra
  if (!a) return
  document.getElementById('nova-municipio').value = String(a.municipio_ibge)
  await preencherComunidades()
  document.getElementById('nova-comunidade').value = a.comunidade_id
  document.getElementById('nova-com-outra').value = ''
  document.getElementById('nova-erro').hidden = true
  await mudouComunidade()
}

async function atualizarAreaNova(forcar) {
  const el = document.getElementById('nova-area')
  const com = document.getElementById('nova-comunidade').value
  const limpar = () => { el.hidden = true; el.innerHTML = ''; App.areaChave = null; App.areaNova = null
                         document.getElementById('btn-nova-continuar').disabled = false }
  if (!com) { limpar(); return }
  if (com === '_nova') {
    const a = App.treinoAtivo ? null : await DiagCampo.apaDaOutra(document.getElementById('nova-com-outra').value)
    if (document.getElementById('nova-comunidade').value !== '_nova') return   // trocou enquanto conferia
    if (!a) { limpar(); return }
    mostrarApaDaOutra(a)
    return
  }
  const r = await DiagCampo.avaliar(App.usuario.id, com)
  if (!r.aplica) { limpar(); return }
  if (App.treinoAtivo) r.treino = true
  const chave = DiagCampo.chaveNova(r)
  if (forcar || chave !== App.areaChave) {
    el.innerHTML = (App.treinoAtivo ? '<p class="dica"><b>Modo treino:</b> a área é só mostrada — não trava nem conta na meta.</p>' : '') + DiagCampo.htmlNova(r)
    App.areaChave = chave
  } else {
    const g = el.querySelector('[data-area-gps]'); if (g) g.textContent = DiagCampo.txtPos(r.pos)
  }
  App.areaNova = r
  el.hidden = false
  document.getElementById('btn-nova-continuar').disabled = !App.treinoAtivo && ['sem_designacao', 'fora', 'meta_cumprida'].includes(r.estado)
}

async function atualizarFaixaFicha() {
  const el = document.getElementById('ficha-area')
  const f = App.ficha
  const s = f && !f.treino ? await DiagCampo.situacaoFicha(f) : null
  if (!s) { el.hidden = true; return }
  const n = f.numero_designado ? ' · entrevista ' + f.numero_designado + (f._meta ? ' de ' + f._meta : '') : ''
  el.className = 'faixa-area area-sit-' + s.cls
  el.innerHTML = ic(s.cls === 'fora' ? 'alerta' : s.cls === 'dentro' ? 'ok' : 'info') +
    '<span><b>' + esc(DiagArea.ROTULO[s.cls]) + '</b> · ' + esc(DiagCampo.nomeSetor(s.setor)) + esc(n) + '</span>'
  el.hidden = false
  // saiu da área: avisa uma vez por saída (vibra no celular)
  if (s.cls === 'fora' && App.areaSitAnterior && App.areaSitAnterior !== 'fora') {
    if (navigator.vibrate) navigator.vibrate([250, 120, 250])
    aviso('Você saiu da sua área designada (' + DiagCampo.nomeSetor(s.setor) + ').', 'aviso')
  }
  App.areaSitAnterior = s.cls
}

// posição no fim da entrevista (não trava: sem sinal em 10 s, segue sem)
async function marcarFimCampo(f) {
  if (!f || f.treino || !f.designacao_id) return
  const p = await DiagCampo.lerAgora(10000)
  if (p) Object.assign(f, { gps_fim_lat: p.lat, gps_fim_lon: p.lon, gps_fim_precisao_m: p.precisao, gps_fim_em: p.em })
}

function abrirPedidoArea() {
  const r = App.areaNova
  document.getElementById('ped-setor').textContent = r && r.setorPonto
    ? 'Você está no ' + DiagCampo.nomeSetor(r.setorPonto) + '.' : 'O GPS não indica um setor da APA neste ponto.'
  document.getElementById('ped-motivo').value = ''
  document.getElementById('ped-qtd').value = '1'
  document.getElementById('ped-erro').hidden = true
  abrirOv('ov-pedido')
}
async function enviarPedidoArea() {
  const r = App.areaNova || {}
  const motivo = document.getElementById('ped-motivo').value.trim()
  const qtd = Math.max(1, Math.min(50, +document.getElementById('ped-qtd').value || 1))
  const e = document.getElementById('ped-erro')
  if (motivo.length < 10) { e.textContent = 'Explique o motivo (pelo menos 10 letras).'; e.hidden = false; return }
  const p = r.pos || DiagCampo.posicao(300000)
  await DiagCampo.guardarPedido(App.usuario.id, {
    comunidade_id: document.getElementById('nova-comunidade').value || null,
    setor_id: r.setorPonto ? r.setorPonto.id : null,
    lat: p ? p.lat : null, lon: p ? p.lon : null, precisao_m: p ? p.precisao : null, motivo, quantidade: qtd,
  })
  document.getElementById('ov-pedido').hidden = true
  let enviado = false
  if (diagDb && await dSyncTemConexao() && (await dSyncGarantirSessao()) === 'ok') {
    try { enviado = (await DiagCampo.enviarPedidos(App.usuario.id, diagDb)) > 0 } catch (x) { console.warn('[diag-app] pedido de área:', x) }
  }
  aviso(enviado ? 'Pedido enviado. A coordenação decide no painel; sincronize para ver a resposta.'
                : 'Pedido guardado. Vai para a coordenação na próxima sincronização.', 'ok')
}

// ── Configurações ──────────────────────────────────────────────────────
// Mesmo conjunto dos apps de campo do SIGUC (Água, Brigadas, Frota,
// Biomonitor), no que cabe aqui: perfil, armazenamento, listas, PIN,
// instalar (aqui e em outro aparelho por QR), atualização, privacidade.
const ROTULO_PERFIL = { super_admin: 'Super admin', coordenacao: 'Coordenação', tecnico: 'Técnico(a) de campo',
  consultor_externo: 'Consultor externo', visualizador: 'Visualizador', financeiro: 'Financeiro' }
async function abrirConfig() {
  const u = App.usuario
  const fichas = await dFichasDoUsuario(u.id)
  const naoEnv = (await dFichasNaoEnviadas(u.id)).length
  document.getElementById('cfg-avatar').textContent = (u.nome_completo || '?').trim().charAt(0).toUpperCase()
  document.getElementById('cfg-nome').textContent = u.nome_completo
  document.getElementById('cfg-perfil').textContent = (ROTULO_PERFIL[u.perfil] || u.perfil || '') +
    (u.acesso_ate ? ' · acesso até ' + new Date(u.acesso_ate).toLocaleDateString('pt-BR') : '')
  document.getElementById('cfg-aparelho').textContent = 'Aparelho ' + (await dDispositivoId()) + (ehInstalado() ? ' · app instalado' : ' · aberto no navegador')
  document.getElementById('cfg-versao').textContent = 'Versão do app ' + DIAG_APP_VERSAO
  document.getElementById('cfg-fichas').textContent = fichas.length + ' ficha(s) neste aparelho · ' + naoEnv + ' ainda não enviada(s)'
  try {
    const e = await navigator.storage.estimate()
    const pct = e.quota ? Math.min(100, Math.round(100 * e.usage / e.quota)) : 0
    document.getElementById('cfg-quota-barra').style.width = Math.max(pct, 1) + '%'
    const prot = navigator.storage.persisted ? await navigator.storage.persisted() : false
    document.getElementById('cfg-quota').textContent = (e.usage / 1048576).toFixed(1) + ' MB usados de ' +
      Math.round((e.quota || 0) / 1048576) + ' MB · ' + (prot ? 'dados protegidos contra limpeza automática' : 'o sistema pode limpar se faltar espaço')
  } catch (e) { document.getElementById('cfg-quota').textContent = 'Não disponível neste navegador' }
  const q = await questionarioAtual()
  document.getElementById('cfg-quest').textContent = q ? 'Questionário ' + q.codigo + ' v' + q.versao + (q.status === 'rascunho' ? ' (rascunho — treino)' : '') : 'Nenhum questionário baixado'
  const ult = await dConfigGet('ultima_sync_' + u.id)
  document.getElementById('cfg-sync').textContent = ult ? 'Última sincronização: ' + new Date(ult).toLocaleString('pt-BR') : 'Ainda não sincronizado neste aparelho'
  const nTreino = fichas.filter(f => f.treino).length
  document.getElementById('btn-cfg-limpar-treino').hidden = !nTreino
  document.getElementById('cfg-n-treino').textContent = nTreino + ' ficha(s) TRE-'
  await carregarTreino()
  document.getElementById('config-treino-wrap').hidden = !App.podeTreinar
  document.getElementById('config-treino').checked = !!App.treinoAtivo
  document.getElementById('config-treino').disabled = App.soTreino
  document.getElementById('config-treino-so').hidden = !App.soTreino
  marcarTemaConfig()
  atualizarBotoesInstalar()
  mostrar('t-config')
}

function marcarTemaConfig() {
  document.querySelectorAll('[data-cfg-tema]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cfgTema === DiagTema.atual())))
}

function abrirOv(id) { document.getElementById(id).hidden = false }
function fecharOv(el) {
  const ov = el.closest('.ov')
  ov.hidden = true
  if (ov.id === 'ov-casa') { App.casa = null; App.casaFotos = []; document.getElementById('ov-casa-corpo').innerHTML = '' }   // nada da família fica na tela
  if (ov.id === 'ov-foto') {
    document.getElementById('ov-foto-img').removeAttribute('src')
    const b = document.querySelector('#ov-casa-corpo [data-foto="' + App.casaFotoI + '"]'); if (b) b.focus({ preventScroll: true })
  }
}

// QR com o endereço da página de instalação (gerado no aparelho, sem internet)
function abrirQRInstalacao() {
  const url = new URL('instalar-diagnostico.html', location.href).href
  const img = document.getElementById('ov-qr-img')
  try {
    const qr = qrcode(0, 'M'); qr.addData(url); qr.make()
    img.src = qr.createDataURL(8, 4); img.hidden = false
  } catch (e) { img.hidden = true }
  document.getElementById('ov-qr-link').textContent = url
  abrirOv('ov-qr')
}

// ── Instalar neste aparelho (Android: prompt do Chrome; iPhone: Safari) ──
let _pedidoInstalar = null
window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); _pedidoInstalar = ev; atualizarBotoesInstalar() })
window.addEventListener('appinstalled', () => { _pedidoInstalar = null; atualizarBotoesInstalar(); aviso('App instalado. Use sempre pelo ícone.', 'ok') })
function ehIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) }
function ehInstalado() {
  try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true } catch (e) { return false }
}
function atualizarBotoesInstalar() {
  const mostrar = !ehInstalado()
  ;['btn-cfg-instalar', 'btn-login-instalar'].forEach(id => { const b = document.getElementById(id); if (b) b.hidden = !mostrar })
}
async function instalarAqui() {
  if (_pedidoInstalar) {
    _pedidoInstalar.prompt()
    try { await _pedidoInstalar.userChoice } catch (e) { /* ignorado */ }
    _pedidoInstalar = null; atualizarBotoesInstalar(); return
  }
  const passos = ehIOS()
    ? ['Abra esta página no <b>Safari</b> (no Chrome do iPhone não funciona).',
       'Toque em <b>compartilhar</b> (quadrado com seta para cima).',
       'Toque em <b>Adicionar à Tela de Início</b> → <b>Adicionar</b>.',
       'Use sempre pelo ícone: aberto pelo Safari, o iPhone pode apagar os dados guardados.']
    : ['Abra esta página no <b>Google Chrome</b>.',
       'Toque no menu <b>⋮</b> (canto de cima).',
       'Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b> → <b>Instalar</b>.',
       'Use sempre pelo ícone <b>Diagnóstico</b> da tela inicial.']
  document.getElementById('ov-instalar-passos').innerHTML = passos.map(p => '<li>' + p + '</li>').join('')
  abrirOv('ov-instalar')
}

// ── Atualização do app (service worker) ──────────────────────────────
// O SW novo se instala sozinho (skipWaiting) quando VERSAO muda; aqui só
// avisamos e recarregamos. Recarregar não perde nada: a ficha já está
// gravada no aparelho a cada toque.
function vigiarAtualizacao(reg) {
  const tinhaControle = !!navigator.serviceWorker.controller
  reg.addEventListener('updatefound', () => {
    const nw = reg.installing
    if (!nw) return
    nw.addEventListener('statechange', () => {
      if (nw.state !== 'activated') return
      if (App.atualizandoManual) { aviso('Atualização encontrada — recarregando…', 'ok'); setTimeout(() => location.reload(), 900) }
      else if (tinhaControle) document.getElementById('banner-update').hidden = false
    })
  })
  if (navigator.onLine) reg.update().catch(() => {})
}
async function verificarAtualizacao() {
  if (!navigator.onLine || !(await dSyncTemConexao().catch(() => false))) { aviso('Sem internet para verificar agora.', 'aviso'); return }
  const reg = App.swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration('./diagnostico-app.html'))
  if (!reg) { location.reload(); return }
  aviso('Verificando atualização…', 'info')
  App.atualizandoManual = true
  let achou = false
  const marca = () => { achou = true }
  reg.addEventListener('updatefound', marca, { once: true })
  try { await reg.update() } catch (e) { /* segue */ }
  setTimeout(() => {
    if (!achou && !reg.installing && !reg.waiting) { App.atualizandoManual = false; aviso('O app já está atualizado (versão ' + DIAG_APP_VERSAO + ').', 'ok') }
  }, 3000)
}

// ── Aviso de privacidade (o que o app coleta e guarda) ────────────────
async function abrirPrivacidade() {
  const q = await questionarioAtual()
  document.getElementById('ov-priv-corpo').innerHTML =
    '<h4>Aviso lido ao entrevistado</h4><div class="aviso-txt">' + esc(q ? q.aviso_entrevistado : 'Sincronize para baixar o questionário.') + '</div>' +
    '<h4>O que fica neste celular</h4><ul>' +
      '<li>Fichas ainda não enviadas e as fotos delas (apagadas do aparelho 7 dias depois de enviadas).</li>' +
      '<li>Seu nome, o questionário e as listas de municípios e comunidades, para funcionar sem internet.</li>' +
      '<li>O PIN, guardado só como código cifrado (não dá para ler o número).</li></ul>' +
    '<h4>Cuidados</h4><ul>' +
      '<li>Não fotografe pessoas. Não anote nomes além do que o questionário pede (iniciais bastam); no questionário novo o nome fica só no Termo.</li>' +
      '<li>Mantenha o bloqueio de tela do celular ligado. "Sair deste aparelho" não apaga fichas pendentes.</li>' +
      '<li>Nome, localização e fotos são apagados do sistema 2 anos após a validação da ficha.</li></ul>' +
    '<h4>Dúvidas e pedidos sobre dados pessoais</h4>' +
    '<p>Encarregada de Dados da SEMA/AC: Luciana Rôla — <b>divbioac@gmail.com</b>. Pedido feito em campo: anote e encaminhe a esse e-mail.</p>'
  abrirOv('ov-privacidade')
}

async function limparTreinoLocal() {
  const lista = (await dFichasDoUsuario(App.usuario.id)).filter(f => f.treino)
  if (!lista.length) return
  if (!confirm('Apagar deste celular ' + lista.length + ' ficha(s) de TREINO (TRE-)?\n\nFichas reais não são tocadas. As que já foram enviadas continuam no sistema até a coordenação apagar o treino.')) return
  for (const f of lista) await dFichaApagarLocal(f.uuid_cliente)
  aviso(lista.length + ' ficha(s) de treino apagada(s) do aparelho.', 'ok')
  abrirConfig()
}

async function sincronizarPelaConfig() {
  await sincronizar(false)
  if (!document.getElementById('t-config').hidden) abrirConfig()
}
async function mudarModoTreino(ev) {
  await dConfigSet('modo_treino_' + App.usuario.id, ev.target.checked)
  await carregarTreino()
  aviso(App.treinoAtivo ? 'Modo treino ligado. Entrevistas novas serão de teste (TRE-).' : 'Modo treino desligado.', App.treinoAtivo ? 'aviso' : 'info')
}
async function sairDoAparelho() {
  const naoEnv = (await dFichasNaoEnviadas(App.usuario.id)).length
  if (naoEnv && !confirm('Há ' + naoEnv + ' ficha(s) não enviada(s). Elas continuam guardadas neste aparelho e serão enviadas quando você entrar de novo. Sair mesmo assim?')) return
  try { if (diagDb) await diagDb.auth.signOut({ scope: 'local' }) } catch (e) { /* offline: segue */ }
  await dConfigSet('usuario_atual', null)
  App.usuario = null
  mostrar('t-login')
}

// ── Eventos ────────────────────────────────────────────────────────────
function ligarEventos() {
  document.getElementById('form-login').addEventListener('submit', entrar)
  document.addEventListener('click', ev => { if (ev.target.closest('[data-entrar]')) mostrar('t-login') })
  document.getElementById('teclado').addEventListener('click', ev => { const b = ev.target.closest('button[data-d]'); if (b) teclaPin(b.dataset.d) })
  document.getElementById('btn-pin-login').addEventListener('click', () => mostrar('t-login'))
  document.getElementById('btn-nova').addEventListener('click', abrirNova)
  document.getElementById('btn-sync').addEventListener('click', () => sincronizar(false))
  document.getElementById('btn-config').addEventListener('click', abrirConfig)
  document.getElementById('btn-cfg-ajuda').addEventListener('click', () => guiaAbrirCentral())
  // troca na hora (as cores são variáveis); a barra de status do iPhone acompanha na próxima abertura
  document.querySelectorAll('[data-cfg-tema]').forEach(b => b.addEventListener('click', () => {
    if (DiagTema.definir(b.dataset.cfgTema)) aviso(b.dataset.cfgTema === 'escuro' ? 'Tema escuro ligado' : 'Tema claro ligado', 'ok')
    marcarTemaConfig()
  }))
  document.getElementById('nova-municipio').addEventListener('change', preencherComunidades)
  document.getElementById('nova-comunidade').addEventListener('change', mudouComunidade)
  document.getElementById('nova-com-outra').addEventListener('input', () => atualizarAreaNova())
  document.getElementById('nova-localidade').addEventListener('change', mudouLocalidade)
  document.getElementById('btn-nova-continuar').addEventListener('click', continuarNova)
  document.getElementById('nova-area').addEventListener('click', ev => {
    if (ev.target.closest('[data-area-pedir]')) abrirPedidoArea()
    else if (ev.target.closest('[data-area-usar-apa]')) usarApaDaOutra()
    else if (ev.target.closest('[data-area-mapa]')) abrirMapaArea('t-nova')
  })
  document.getElementById('ini-areas').addEventListener('click', ev => { if (ev.target.closest('[data-area-mapa]')) abrirMapaArea('t-inicio') })
  document.getElementById('btn-ini-mapa').addEventListener('click', () => abrirMapaArea('t-inicio'))
  document.getElementById('ini-painel').addEventListener('click', ev => { if (ev.target.closest('[data-area-mapa]')) abrirMapaArea('t-inicio') })
  document.getElementById('btn-mapa-eu').addEventListener('click', () => {
    const p = DiagCampo.posicao(120000)
    if (!p) { aviso('Ainda sem sinal de GPS.', 'aviso'); return }
    App.mapaSeguir = true; marcarMapaSeguir(); _mapa.centrar(p.lat, p.lon, 17)
  })
  document.getElementById('btn-mapa-tudo').addEventListener('click', () => { App.mapaSeguir = false; marcarMapaSeguir(); desenharMapaArea(true) })
  document.getElementById('btn-mapa-sat').addEventListener('click', ev => {
    const on = localStorage.getItem('diag_mapa_sat') === '0'
    try { localStorage.setItem('diag_mapa_sat', on ? '1' : '0') } catch (e) { /* só preferência */ }
    ev.currentTarget.setAttribute('aria-pressed', String(on)); _mapa.satelite(on)
  })
  document.getElementById('btn-ped-enviar').addEventListener('click', enviarPedidoArea)
  document.getElementById('btn-aceitou').addEventListener('click', () => decidirAviso(true))
  document.getElementById('btn-recusou').addEventListener('click', () => decidirAviso(false))
  document.getElementById('btn-anterior').addEventListener('click', () => navegar(-1))
  document.getElementById('btn-proximo').addEventListener('click', () => navegar(1))
  document.getElementById('btn-ficha-sair').addEventListener('click', async () => {
    if (App.ficha) await dFichaSalvar(App.ficha)
    if (App.pend) { sairModoPendencias(); abrirRevisao() } else irInicio()
  })
  document.getElementById('btn-revisao-voltar').addEventListener('click', () => { sairModoPendencias(); mostrar('t-ficha'); desenharBloco() })
  document.getElementById('btn-pendencias').addEventListener('click', () => abrirPendencias())
  document.getElementById('btn-pend-anterior').addEventListener('click', () => navegarPendencia(-1))
  document.getElementById('btn-pend-proxima').addEventListener('click', () => navegarPendencia(1))
  document.getElementById('btn-pend-revisao').addEventListener('click', () => { salvarFichaAtual(); sairModoPendencias(); abrirRevisao() })
  document.getElementById('aba-entrevistas').addEventListener('click', () => trocarAbaInicio('entrevistas'))
  document.getElementById('aba-painel').addEventListener('click', () => trocarAbaInicio('painel'))
  document.getElementById('btn-concluir').addEventListener('click', concluirFicha)
  document.getElementById('btn-trocar-pin').addEventListener('click', () => abrirPin('criar'))
  document.getElementById('btn-sair').addEventListener('click', sairDoAparelho)
  document.getElementById('config-treino').addEventListener('change', mudarModoTreino)
  document.getElementById('btn-cfg-listas').addEventListener('click', sincronizarPelaConfig)
  document.getElementById('btn-cfg-instalar').addEventListener('click', instalarAqui)
  document.getElementById('btn-login-instalar').addEventListener('click', instalarAqui)
  document.getElementById('btn-cfg-qr').addEventListener('click', abrirQRInstalacao)
  document.getElementById('btn-cfg-update').addEventListener('click', verificarAtualizacao)
  document.getElementById('btn-cfg-privacidade').addEventListener('click', abrirPrivacidade)
  document.getElementById('btn-cfg-limpar-treino').addEventListener('click', limparTreinoLocal)
  document.getElementById('btn-update-agora').addEventListener('click', () => location.reload())
  document.getElementById('btn-update-depois').addEventListener('click', () => { document.getElementById('banner-update').hidden = true })
  document.getElementById('ov-casa-corpo').addEventListener('click', ev => {
    const b = ev.target.closest('[data-foto]'); if (b) abrirFotoCasa(Number(b.dataset.foto))
  })
  document.getElementById('btn-foto-ant').addEventListener('click', () => abrirFotoCasa(App.casaFotoI - 1))
  document.getElementById('btn-foto-prox').addEventListener('click', () => abrirFotoCasa(App.casaFotoI + 1))
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return
    const ov = ['ov-foto', 'ov-casa'].map(id => document.getElementById(id)).find(o => !o.hidden)
    if (ov) fecharOv(ov)
  })
  document.querySelectorAll('.ov').forEach(ov => ov.addEventListener('click', ev => {
    if (ev.target === ov || ev.target.closest('[data-fechar]')) fecharOv(ev.target)
  }))
  document.querySelectorAll('[data-voltar]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.voltar === 't-inicio') irInicio()
    else { mostrar(b.dataset.voltar); if (b.dataset.voltar === 't-nova') atualizarAreaNova() }
  }))
  const corpo = document.getElementById('ficha-corpo')
  corpo.addEventListener('click', ev => DiagForm.tratarClique(ev))
  corpo.addEventListener('input', ev => { if (ev.target.type !== 'file') DiagForm.tratarEntrada(ev) })
  // número mexe na 1ª linha da P9 e em avisos: redesenha ao sair do campo
  corpo.addEventListener('change', ev => {
    if (ev.target.type === 'file') DiagForm.tratarArquivo(ev)
    else if (ev.target.type === 'number' && ev.target.dataset.acao === 'numero') redesenharFicha()
  })
  document.getElementById('ini-lista').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-uuid]'); if (!b) return
    const f = await dFichaObter(b.dataset.uuid)
    if (f.estado === 'rascunho') abrirFicha(f.uuid_cliente, null, f.status_servidor === 'devolvida')
    else if (f.estado === 'erro' || f.estado === 'conflito' || f.estado === 'aguardando_permissao') {
      if (f.estado === 'erro' && f.aceitou_participar && confirm((f.erro_msg || 'Problema no envio') + '\n\nAbrir a ficha para corrigir?')) {
        f.estado = 'rascunho'; await dFichaSalvar(f); abrirFicha(f.uuid_cliente)
      } else if (f.estado !== 'erro') aviso(f.erro_msg || ROTULO_ESTADO[f.estado], 'aviso')
    } else aviso('Ficha ' + f.codigo + ': ' + (f.status_servidor === 'validada' ? 'validada pela coordenação' : ROTULO_ESTADO[f.estado]) + '.', 'info')
  })
  document.getElementById('revisao-lista').addEventListener('click', ev => {
    const b = ev.target.closest('[data-ir]'); if (!b || !b.dataset.ir) return
    // pergunta em branco: entra no modo pendências a partir dela
    if (pendentesAgora().some(p => p.chave === b.dataset.ir)) { abrirPendencias(b.dataset.ir); return }
    App.bloco = blocoDaChave(b.dataset.ir)
    mostrar('t-ficha'); desenharBloco(b.dataset.ir)
  })
  window.addEventListener('online', () => { if (App.usuario && !document.getElementById('t-inicio').hidden) sincronizar(true) })
  document.addEventListener('visibilitychange', () => { if (document.hidden && App.ficha) dFichaSalvar(App.ficha) })
}

boot().catch(e => { console.error('[diag-app] falha no boot:', e); mostrar('t-login') })
