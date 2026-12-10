// ── DIMA UNESCO · Módulo de Auditoria IA ──────────────────────
// Visual: design system da mesa (body.dgm + css/auditoria.css, prefixo au-).
// Severidade = classe .s-<severidade> (token --au-*); nada de cor solta aqui.

const DOMINIOS = {
  tdr_contrato:    'TDR / Contrato',
  financeiro:      'Financeiro',
  orcamento:       'Orçamento',          // virtual: domínio financeiro com título "Orçamento: …"
  produtos:        'Produtos',
  viagens:         'Viagens',
  matriz:          'Matriz',
  qualidade_dados: 'Qualidade de dados',
  patrimonio:      'Patrimônio',         // virtual: domínio qualidade_dados com título "Patrimônio: …"
  acessos:         'Acessos',            // virtual: domínio qualidade_dados com título "Acessos: …"
}

const SEV_ORDEM = { critico: 0, alto: 1, medio: 2, baixo: 3, info: 4 }
const DIAS_VELHA = 7   // acima disso a faixa avisa que a auditoria está velha (não há rotina automática)

let _achados      = []
let _filtroStatus = 'aberto'   // aberto (inclui em_analise) | resolvido | ignorado | todos
let _filtroDom    = ''
let _modal        = null       // { id, modo: 'resolver' | 'ignorar' }
let _execAtual    = null       // execução exibida
let _trat         = {}         // tratamento de cada achado (fn_auditoria_tratamento), por id
let _ctx          = {}         // contrato, fornecedor, produto, atividade e TDR de cada achado (fn_auditoria_contexto)
let _confM        = {}         // achados "sem mapeamento na Matriz": quem confere e se a pessoa pode (fn_auditoria_conf_matriz)
let _ultimaId     = null       // execução concluída mais recente
let _rodando      = false

// Chat do assistente: js/auditoria-assistente.js (carregado depois deste arquivo)

// ── Ícones (SVG, sem emoji) ────────────────────────────────────
const AU_IC = {
  alvo: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  escudo: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  ia: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  dir: '<path d="m9 18 6-6-6-6"/>',
  enviar: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  cadeado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  volta: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  lista: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  expandir: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  recolher: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  'seta-cima': '<path d="M12 19V5M5 12l7-7 7 7"/>',
  copiar: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  refazer: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>',
  polegar: '<path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.4 7A2 2 0 0 1 17.6 21H7"/>',
  tarefa: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.7 3 2 3 .9 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  troca: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
}
function auIc(n, cls) { return '<svg class="au-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (AU_IC[n] || '') + '</svg>' }
document.querySelectorAll('i[data-ic]').forEach(function (e) { e.outerHTML = auIc(e.dataset.ic, 'p') })

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico e das demais guias (componente .dgm-tema)
function seletorTema() {
  const tb = document.querySelector('.topbar'); if (!tb || tb.querySelector('.dgm-tema') || typeof DiagTema === 'undefined') return
  const d = document.createElement('div')
  d.className = 'dgm-tema'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Tema')
  d.innerHTML = [['claro', 'sol', 'Claro'], ['escuro', 'lua', 'Escuro']].map(function (x) {
    return '<button type="button" data-tema="' + x[0] + '" aria-pressed="' + (DiagTema.atual() === x[0]) + '">' + auIc(x[1]) + x[2] + '</button>'
  }).join('')
  const bc = tb.querySelector('.topbar-breadcrumb')
  if (bc) bc.parentNode.insertBefore(d, bc); else tb.appendChild(d)
  d.addEventListener('click', function (ev) {
    const b = ev.target.closest('[data-tema]'); if (!b) return
    DiagTema.definir(b.dataset.tema)
    d.querySelectorAll('[data-tema]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)) })
  })
}

const fmtDtHr = function (s) {
  return s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
}
const fmtCurto = function (s) {
  return s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
}
const plural = function (n, um, varios) { return n + ' ' + (n === 1 ? um : varios) }
const ehAberto = function (a) { return a.status === 'aberto' || a.status === 'em_analise' }
// Achado do agente de orçamento: gravado como domínio financeiro (o check de
// auditoria_registros.dominio não tem 'orcamento'), com título "Orçamento: …".
function domDe(a) {
  if (a.dominio === 'financeiro' && /^or[çc]amento\s*:/i.test(a.titulo || '')) return 'orcamento'
  if (/^patrim[ôo]nio\s*:/i.test(a.titulo || '')) return 'patrimonio'
  if (/^acessos\s*:/i.test(a.titulo || '')) return 'acessos'
  return a.dominio
}

// ── Inicialização ──────────────────────────────────────────────
;(async function () {
  const usuario = await carregarUsuario()
  if (!usuario) { localStorage.setItem('dima_redirect', window.location.href); window.location.href = '../index.html'; return }

  if (!['super_admin', 'coordenacao'].includes(appState.perfil)) {
    document.getElementById('app').innerHTML =
      gerarLayout('Auditoria IA', 'auditoria') +
      '<div class="au-restrito">' + auIc('cadeado') +
      '<b>Acesso restrito</b>Este módulo é exclusivo para Coordenação e Super Admin.</div>' +
      '</div></div></div>'
    carregarLogosSidebar(); seletorTema()
    return
  }

  const html =
    '<div class="fade-in">' +
    '<div class="au-topo">' +
      '<div><h2>Auditoria IA</h2><p>Varredura automatizada de conformidade e consistência dos dados do projeto.</p></div>' +
      '<div class="au-topo-ac">' +
        '<button type="button" class="btn btn-secondary" id="btn-chat" onclick="toggleChat()" aria-expanded="false" aria-controls="chat-panel">' + auIc('ia', 'p') + 'Assistente</button>' +
        '<button type="button" class="btn btn-primary" id="btn-auditar" onclick="dispararAuditoria()">' + auIc('busca', 'p') + 'Rodar auditoria</button>' +
      '</div>' +
    '</div>' +
    '<div class="au-run" id="au-run" role="status"></div>' +
    '<div class="au-kpis" id="au-kpis"></div>' +
    '<div class="au-g">' +
      '<div class="au-lista">' +
        '<div class="au-confbar" id="au-confbar" hidden></div>' +
        '<div class="au-filtros" id="au-filtros" hidden></div>' +
        '<div id="lista-achados" class="au-lista"></div>' +
      '</div>' +
      '<div class="au-side">' +
        '<div class="au-card" id="painel-acomp" hidden><h4>Acompanhamento das tarefas</h4><div id="acomp-corpo"></div></div>' +
        '<div class="au-card" id="painel-propostas" hidden><h4 id="prop-tit">Propostas de tarefa</h4><div id="prop-lista"></div></div>' +
        '<div class="au-card" id="painel-dominios" hidden><h4>Abertos por domínio</h4><div id="dom-chart"></div></div>' +
        '<div class="au-card"><h4 id="hist-tit">Execuções</h4><div id="historico-execucoes"><div class="au-mini">Nenhuma execução ainda</div></div></div>' +
        '<div class="au-card" id="painel-consumo">' +
          '<div class="au-cons-h"><h4>' + (appState.perfil === 'super_admin' ? 'Consumo do assistente' : 'Seu uso do assistente') + '</h4>' +
            '<select id="consumo-periodo" aria-label="Período do consumo" onchange="carregarConsumo()">' +
              '<option value="mes">Este mês</option><option value="mes_ant">Mês passado</option><option value="30d">Últimos 30 dias</option>' +
            '</select></div>' +
          '<div id="consumo-corpo"><div class="au-mini">Carregando…</div></div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '</div>'

  document.getElementById('app').innerHTML = gerarLayout('Auditoria IA', 'auditoria') + html + '</div></div></div>'
  carregarLogosSidebar()
  seletorTema()
  ligarEventos()

  renderFaixa()
  await Promise.all([carregarUltimaExecucao(), carregarHistorico(), carregarConsumo()])
})()

function ligarEventos() {
  document.getElementById('au-modal').addEventListener('click', function (e) { if (e.target.id === 'au-modal') fecharModal() })
  const prop = document.getElementById('au-prop')
  prop.addEventListener('click', function (e) {
    if (e.target.id === 'au-prop') { fecharPropostas(); return }
    const pa = e.target.closest('[data-prop-acao]')
    if (pa) acaoProposta(pa)
  })
  document.addEventListener('keydown', function (e) {
    if (prop.classList.contains('aberto')) {
      if (e.key === 'Escape') { e.preventDefault(); fecharPropostas() }
      else if (e.key === 'Tab') prenderTab(e, prop)
      return
    }
    const modal = document.getElementById('au-modal')
    if (modal.classList.contains('aberto')) {
      if (e.key === 'Escape') { e.preventDefault(); fecharModal() }
      else if (e.key === 'Tab') prenderTab(e, modal)
      return
    }
    if (e.key === 'Escape' && _chatAberto) { e.preventDefault(); toggleChat(false) }
  })
}
const AU_FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
function prenderTab(e, el) {
  const f = [...el.querySelectorAll(AU_FOCAVEIS)].filter(function (x) { return x.offsetParent !== null })
  if (!f.length) return
  const pri = f[0], ult = f[f.length - 1]
  if (!el.contains(document.activeElement)) { e.preventDefault(); pri.focus() }
  else if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus() }
  else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus() }
}

// ── Carregar última execução ───────────────────────────────────
async function carregarUltimaExecucao() {
  const { data: execucao } = await db
    .from('auditoria_execucoes')
    .select('*')
    .eq('status', 'concluido')
    .order('concluido_em', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!execucao) { renderFaixa(); renderAchados(); renderKpis(); return }
  _ultimaId = execucao.id
  await mostrarExecucao(execucao)
}

async function carregarExecucao(execucaoId) {
  const { data: execucao } = await db.from('auditoria_execucoes').select('*').eq('id', execucaoId).single()
  if (execucao) await mostrarExecucao(execucao)
}

async function mostrarExecucao(execucao) {
  _execAtual = execucao
  // o assistente (js/auditoria-assistente.js) carrega depois deste arquivo: se o banco responder antes,
  // a execução fica guardada e o assistente a pega ao carregar (sem isso a tela parava aqui)
  if (typeof setChatExecucao === 'function') setChatExecucao(execucao.id, execucao.concluido_em)
  else window._auChatPendente = [execucao.id, execucao.concluido_em]
  renderFaixa()
  document.querySelectorAll('.au-hr').forEach(function (r) { r.classList.toggle('on', r.dataset.exec === execucao.id) })
  await carregarAchados(execucao.id)
}

// ── Faixa da execução (com aviso de auditoria velha) ──────────
function renderFaixa(estado, msgErro) {
  const el = document.getElementById('au-run')
  if (!el) return
  const btnRodar = '<button type="button" class="btn btn-primary btn-sm" onclick="dispararAuditoria()"' + (_rodando ? ' disabled' : '') + '>' + auIc('busca', 'p') + 'Rodar agora</button>'

  if (estado === 'rodando') {
    el.className = 'au-run'
    el.innerHTML = '<span class="au-run-ic"><span class="au-spin"></span></span>' +
      '<div class="au-run-tx"><b>Auditoria em andamento…</b><small>Os agentes especialistas e o agente de orçamento estão varrendo o sistema. Pode levar até 1 minuto.</small></div>'
    return
  }
  if (estado === 'erro') {
    el.className = 'au-run erro'
    el.innerHTML = '<span class="au-run-ic">' + auIc('alerta') + '</span>' +
      '<div class="au-run-tx"><b>Erro na execução</b><small>' + esc(msgErro || '') + '</small></div>' + btnRodar
    return
  }
  const e = _execAtual
  if (!e) {
    el.className = 'au-run'
    el.innerHTML = '<span class="au-run-ic">' + auIc('busca') + '</span>' +
      '<div class="au-run-tx"><b>Nenhuma auditoria executada ainda</b><small>A auditoria só roda pelo botão: não há rotina automática.</small></div>' + btnRodar
    return
  }

  const total = e.total_achados || 0, crit = e.achados_criticos || 0, altos = e.achados_altos || 0
  const dias = e.concluido_em ? Math.floor((Date.now() - new Date(e.concluido_em).getTime()) / 86400000) : null
  const antiga = _ultimaId && e.id !== _ultimaId
  const velha = !antiga && dias != null && dias > DIAS_VELHA
  const quando = dias == null ? '' : dias === 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : 'há ' + dias + ' dias'

  el.className = 'au-run' + (velha ? ' velha' : crit ? ' crit' : total === 0 ? ' ok' : '')
  const tit = antiga
    ? 'Vendo a execução de ' + fmtDtHr(e.concluido_em) + ' (não é a mais recente)'
    : 'Última auditoria ' + quando + ' · ' + fmtDtHr(e.concluido_em)
  const resumo = total === 0
    ? 'Nenhuma inconsistência detectada.'
    : plural(total, 'achado', 'achados') + ', ' + (crit ? plural(crit, 'crítico', 'críticos') : 'nenhum crítico') + (altos ? ', ' + plural(altos, 'alto', 'altos') : '') + '.'
  const sub = resumo + (velha ? ' A auditoria só roda pelo botão: não há rotina automática.' : '')
  el.innerHTML = '<span class="au-run-ic">' + auIc(velha ? 'relogio' : crit ? 'alerta' : 'escudo') + '</span>' +
    '<div class="au-run-tx"><b>' + esc(tit) + '</b><small>' + esc(sub) + '</small></div>' +
    (antiga ? '<button type="button" class="btn btn-secondary btn-sm" onclick="carregarExecucao(\'' + _ultimaId + '\')">' + auIc('volta', 'p') + 'Ver a mais recente</button>' : btnRodar) +
    (e.resumo_geral ? '<div class="au-resumo">' + esc(e.resumo_geral) + '</div>' : '')
}

// ── Carregar achados de uma execução ──────────────────────────
async function carregarAchados(execucaoId) {
  const { data } = await db
    .from('auditoria_registros')
    .select('*')
    .eq('execucao_id', execucaoId)
    .order('severidade')

  _achados = data || []
  // Tratamento (tarefa aberta, voltou a aparecer, proposta pendente) e propostas da lateral
  const [{ data: tr }, { data: cx }, { data: cm }] = await Promise.all([
    db.rpc('fn_auditoria_tratamento', { p_execucao: execucaoId }),
    db.rpc('fn_auditoria_contexto', { p_execucao: execucaoId }),
    db.rpc('fn_auditoria_conf_matriz', { p_execucao: execucaoId }),
    carregarPropostasPendentes(),
    carregarAcompanhamento(),
  ])
  _trat = {}
  ;(tr || []).forEach(function (t) { if (t.situacao) _trat[t.registro_id] = t })
  _ctx = {}
  ;(cx || []).forEach(function (c) { _ctx[c.registro_id] = c })
  _confM = {}
  ;(cm || []).forEach(function (c) { _confM[c.registro_id] = c })
  renderConfBarra()
  renderTudo()
}
function renderTudo() { renderKpis(); renderFiltros(); renderAchados(); renderDomChart() }

// ── Números (abertos por severidade) ───────────────────────────
function renderKpis() {
  const el = document.getElementById('au-kpis')
  if (!el) return
  if (!_achados.length) { el.innerHTML = ''; el.hidden = true; return }
  el.hidden = false
  const c = { critico: 0, alto: 0, medio: 0, baixo: 0, info: 0 }
  _achados.filter(ehAberto).forEach(function (a) { if (a.severidade in c) c[a.severidade]++ })
  const k = function (s, rot, sub) {
    return '<div class="au-kpi s-' + s + '"><span class="au-kpi-l"><i></i>' + rot + '</span>' +
      '<span class="au-kpi-v' + (c[s] ? '' : ' z') + '">' + c[s] + '</span><span class="au-kpi-s">' + sub + '</span></div>'
  }
  el.innerHTML = k('critico', 'Crítico', c.critico === 1 ? 'aberto' : 'abertos') + k('alto', 'Alto', c.alto === 1 ? 'aberto' : 'abertos') +
    k('medio', 'Médio', c.medio === 1 ? 'aberto' : 'abertos') +
    k('baixo', 'Baixo', (c.baixo === 1 ? 'aberto' : 'abertos') + (c.info ? ' · + ' + plural(c.info, 'informativo', 'informativos') : ''))
  if (window.KpiG) {
    const g = auGraficos(), S = ['critico', 'alto', 'medio', 'baixo']
    KpiG.aplicar(el, g, function (x) { return S.find(function (s) { return x.classList.contains('s-' + s) }) })
  }
}
// Mini gráfico de cada número do topo (js/kpi-graficos.js) + frase de leitura:
// em que domínio estão os achados abertos de cada severidade.
if (window.KpiG) KpiG.redesenho(function () { renderKpis() })
const DOM_CURTO = { tdr_contrato: 'TDR', financeiro: 'Financ.', orcamento: 'Orçam.', produtos: 'Prod.', viagens: 'Viag.', matriz: 'Matriz', qualidade_dados: 'Dados', patrimonio: 'Patrim.', acessos: 'Acesso' }
function auGraficos() {
  const G = KpiG, out = {}
  const abertos = _achados.filter(ehAberto), doms = []
  abertos.forEach(function (a) { const d = domDe(a); if (doms.indexOf(d) < 0) doms.push(d) })
  ;['critico', 'alto', 'medio', 'baixo'].forEach(function (s) {
    const l = abertos.filter(function (a) { return a.severidade === s })
    if (!l.length) return
    const por = doms.map(function (d) { return { d: d, v: l.filter(function (a) { return domDe(a) === d }).length } }).filter(function (x) { return x.v }).sort(function (a, b) { return b.v - a.v })
    const top = por.slice(0, 4)
    out[s] = G.bloco(G.barras(top.map(function (x) { const nome = DOMINIOS[x.d] || x.d
        return { r: DOM_CURTO[x.d] || String(nome).slice(0, 6), v: x.v, cor: 'var(--c)', dica: nome + ': ' + x.v } })),
      'mais em <b>' + esc(String(DOMINIOS[top[0].d] || top[0].d).toLowerCase()) + '</b>')
  })
  return out
}

// ── Filtros (situação + domínio) ───────────────────────────────
function renderFiltros() {
  const el = document.getElementById('au-filtros')
  if (!el) return
  el.hidden = !_achados.length
  if (!_achados.length) return
  const n = {
    aberto: _achados.filter(ehAberto).length,
    resolvido: _achados.filter(function (a) { return a.status === 'resolvido' }).length,
    ignorado: _achados.filter(function (a) { return a.status === 'ignorado' }).length,
    todos: _achados.length,
  }
  const rot = { aberto: 'Abertos', resolvido: 'Resolvidos', ignorado: 'Ignorados', todos: 'Todos' }
  const doms = Object.keys(DOMINIOS).filter(function (d) { return _achados.some(function (a) { return domDe(a) === d }) })
  el.innerHTML =
    '<span class="au-seg" role="group" aria-label="Situação">' +
    Object.keys(rot).map(function (s) {
      return '<button type="button" class="' + (_filtroStatus === s ? 'on' : '') + '" aria-pressed="' + (_filtroStatus === s) + '" onclick="filtrar(\'' + s + '\')">' +
        rot[s] + ' <span class="n">' + n[s] + '</span></button>'
    }).join('') + '</span>' +
    '<select class="au-sel" aria-label="Domínio" onchange="filtrarDom(this.value)">' +
    '<option value="">Todos os domínios</option>' +
    doms.map(function (d) { return '<option value="' + d + '"' + (_filtroDom === d ? ' selected' : '') + '>' + DOMINIOS[d] + '</option>' }).join('') +
    '</select>' +
    '<span class="au-cont" id="au-cont"></span>'
}
function filtrar(status) { _filtroStatus = status; renderFiltros(); renderAchados() }
function filtrarDom(d) { _filtroDom = d || ''; renderAchados() }

// ── Lista de achados (informativos agrupados no fim) ───────────
function renderAchados() {
  const lista = document.getElementById('lista-achados')
  if (!lista) return

  let f = _achados.slice()
  if (_filtroStatus === 'aberto') f = f.filter(ehAberto)
  else if (_filtroStatus !== 'todos') f = f.filter(function (a) { return a.status === _filtroStatus })
  if (_filtroDom) f = f.filter(function (a) { return domDe(a) === _filtroDom })

  const ordemStatus = { aberto: 0, em_analise: 1, resolvido: 2, ignorado: 3 }
  f.sort(function (a, b) {
    return ((SEV_ORDEM[a.severidade] ?? 99) - (SEV_ORDEM[b.severidade] ?? 99)) || ((ordemStatus[a.status] || 0) - (ordemStatus[b.status] || 0))
  })
  const cont = document.getElementById('au-cont')
  if (cont) cont.textContent = plural(f.length, 'achado', 'achados')

  if (!f.length) {
    lista.innerHTML = _achados.length
      ? '<div class="au-vazio">' + auIc('check') + '<b>Nenhum achado neste filtro</b>Troque a situação ou o domínio para ver os demais.</div>'
      : (_execAtual
        ? '<div class="au-vazio">' + auIc('escudo') + '<b>Nenhuma inconsistência nesta execução</b>Os agentes não encontraram achados.</div>'
        : '<div class="au-vazio">' + auIc('busca') + '<b>Nenhuma auditoria executada ainda</b>Clique em "Rodar auditoria" para iniciar a varredura.</div>')
    return
  }

  const acao = f.filter(function (a) { return a.severidade !== 'info' })
  const info = f.filter(function (a) { return a.severidade === 'info' })
  let h = acao.map(renderAchadoCard).join('')
  if (info.length) {
    const porDom = {}
    info.forEach(function (a) { const d = DOMINIOS[domDe(a)] || domDe(a); porDom[d] = (porDom[d] || 0) + 1 })
    const resumo = Object.keys(porDom).map(function (d) { return d + ' ' + porDom[d] }).join(' · ')
    h += '<details class="au-grupo s-info"' + (acao.length ? '' : ' open') + '><summary>' + auIc('dir', 'gira') +
      '<span style="flex:1;min-width:0"><b>' + plural(info.length, 'informativo', 'informativos') + '</b><span class="sub">' + esc(resumo) + ' · não pedem ação imediata</span></span>' +
      '<span class="au-pill sev">Info</span></summary>' +
      (info.some(ehAberto) ? '<div class="au-ciente-bar"><span>Registro do que veio antes ou lembrete. Se já é sabido, marque como ciente: a próxima auditoria repete a mesma linha já marcada.</span>' +
        '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirCiente()">' + auIc('check', 'p') + 'Marcar como ciente…</button></div>' : '') +
      '<div class="au-grupo-l">' + info.map(renderAchadoCard).join('') + '</div></details>'
  }
  lista.innerHTML = h
}

function renderAchadoCard(a) {
  const aberto = ehAberto(a)
  const t = _trat[a.id]
  const podePropor = aberto && (!t || t.situacao === 'voltou' || t.situacao === 'tratado')
  const d = domDe(a)
  return (
    '<div class="au-ach s-' + esc(a.severidade) + '" id="card-' + esc(a.id) + '">' +
      '<button type="button" class="au-ach-h" aria-expanded="false" onclick="toggleCard(\'' + esc(a.id) + '\')">' +
        '<span style="min-width:0"><span class="au-ach-t">' + esc(a.titulo) + '</span>' +
          '<span class="au-meta">' +
            '<span class="au-pill sev">' + labelSev(a.severidade) + '</span>' +
            '<span class="au-pill dom">' + esc(DOMINIOS[d] || d) + '</span>' +
            (a.referencia_label ? '<span class="au-ref">' + esc(a.referencia_label) + '</span>' : '') +
            '<span class="au-pill st-' + esc(a.status) + '">' + labelStatus(a.status) + '</span>' +
          '</span>' + ctxLinha(_ctx[a.id]) + tratLinha(t) + '</span>' +
        '<span class="au-chev">' + auIc('chev') + '</span>' +
      '</button>' +
      '<div class="au-ach-b">' +
        '<div>' + esc(a.descricao) + '</div>' +
        ctxBloco(_ctx[a.id]) +
        (a.recomendacao ? '<div class="au-rec"><small>Recomendação</small>' + esc(a.recomendacao) + '</div>' : '') +
        (a.comentario_resolucao
          ? '<div class="au-res"><small>' + (a.status === 'ignorado' ? 'Motivo para ignorar' : 'Resolução') + '</small>' + esc(a.comentario_resolucao) + '</div>'
          : '') +
        confNota(a) +
        '<div class="au-ac">' +
          confBotao(a) +
          acaoBotao(a) +
          (aberto
            ? '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirModal(\'' + esc(a.id) + '\',\'resolver\')">' + auIc('check', 'p') + 'Marcar como resolvido</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirModal(\'' + esc(a.id) + '\',\'ignorar\')">Ignorar…</button>'
            : '') +
          (t && t.tarefa_id ? '<a class="btn btn-secondary btn-sm" href="tarefas.html?tarefa=' + esc(t.tarefa_id) + '">' + auIc('tarefa', 'p') + 'Abrir ' + esc(t.tarefa_codigo || 'tarefa') + '</a>' : '') +
          (t && t.situacao === 'proposta' ? '<button type="button" class="btn btn-secondary btn-sm" onclick="verProposta(\'' + esc(t.proposta_id) + '\')">' + auIc('tarefa', 'p') + 'Ver proposta</button>' : '') +
          (podePropor ? '<button type="button" class="btn btn-secondary btn-sm" onclick="proporTarefa(\'' + esc(a.id) + '\', this)">' + auIc('tarefa', 'p') + 'Propor tarefa</button>' : '') +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="perguntarSobre(\'' + esc(a.id) + '\')">' + auIc('ia', 'p') + 'Perguntar ao assistente</button>' +
        '</div>' +
      '</div>' +
    '</div>'
  )
}

// ── Conferência da Matriz a partir do achado "sem mapeamento na Matriz" ──
// A conferência acontece em Produtos Entregues (mesma janela e mesmas travas). Concluída, o banco
// resolve o achado sozinho (trg_conferencia_resolve_achado) e o auditor não o aponta de novo.
function confBotao(a) {
  const m = _confM[a.id]
  if (!m || !ehAberto(a) || m.conferida_por || !m.pode) return ''
  return '<a class="btn btn-primary btn-sm" href="produtos.html?conferencia=' + esc(m.entrega_id) + '&parte=matriz">' + auIc('alvo', 'p') + 'Conferir na Matriz</a>'
}
function confNota(a) {
  const m = _confM[a.id]
  if (!m || !ehAberto(a)) return ''
  if (m.conferida_por) {
    return '<p class="au-conf-n ok">' + auIc('check', 'p') + 'Matriz conferida por ' + esc(m.conferida_por) + ' em ' +
      new Date(m.conferida_em).toLocaleDateString('pt-BR') + (m.sem_contribuicao ? ': não contribui.' : '.') + '</p>'
  }
  if (m.pode) return ''
  return '<p class="au-conf-n">' + auIc('alvo', 'p') + 'A conferência da Matriz é feita por ' + esc(m.conferente || 'quem foi designado em "Quem confere"') +
    '. Para encaminhar, use "Propor tarefa".' + (m.motivo && /avalia/.test(m.motivo) ? ' ' + esc(m.motivo) : '') + '</p>'
}
function renderConfBarra() {
  const el = document.getElementById('au-confbar')
  if (!el) return
  const meus = _achados.filter(function (a) { const m = _confM[a.id]; return m && ehAberto(a) && m.pode && !m.conferida_por })
  el.hidden = !meus.length
  if (!meus.length) return
  el.innerHTML = '<span>' + auIc('alvo', 'p') + '<b>' + plural(meus.length, 'produto aprovado', 'produtos aprovados') + '</b> sem a conferência da Matriz esperando você.</span>' +
    '<a class="btn btn-secondary btn-sm" href="produtos.html?conferencia=historico&parte=matriz">Conferir em sequência</a>'
}

// ── Ação de cada tipo de achado: leva à tela onde o problema se resolve ──
// O botão só leva; quem decide é a própria tela (mesmas travas de sempre). Só aparece se a pessoa tem o módulo.
// Tipo novo de achado: acrescentar uma linha aqui (título, tabela da referência, módulo, rótulo e endereço).
const AU_ACOES = [
  { t: /^Lançamento financeiro vencido/, tab: 'execucao_financeira', mod: 'financeiro', rot: 'Abrir lançamento', url: a => 'financeiro.html?lancamento=' + a.referencia_id },
  { t: /^Orçamento: atividade .* saldo livre negativo/, tab: 'atividades', mod: 'remanejamentos', rot: 'Pedir remanejamento', url: a => 'remanejamentos.html?destino=' + a.referencia_id },
  { t: /^Orçamento: variação cambial/, mod: 'relatorios', rot: 'Ver relatório Or5', url: () => 'relatorios.html?rel=Or5' },
  { t: /^Orçamento: pagamento sem câmbio da UNESCO/, tab: 'execucao_financeira', mod: 'financeiro', rot: 'Abrir lançamento', url: a => 'financeiro.html?lancamento=' + a.referencia_id },
  { t: /^(Orçamento: )?TDR /, tab: 'tdrs', mod: 'tdrs', rot: 'Abrir TDR', url: a => 'tdrs.html?tdr=' + a.referencia_id },
  { t: /^TDR \(documento\):/, mod: 'tdrs', rot: 'Abrir TDRs', url: () => 'tdrs.html' },
  { t: /^Viagem/, tab: 'viagem_protocolos', mod: 'viagens', rot: 'Abrir protocolo', url: a => 'viagens.html?protocolo=' + a.referencia_id },
  { t: /^Atividade .* sem contratos/, tab: 'atividades', mod: 'atividades', rot: 'Abrir atividade', url: a => 'atividades.html?atividade=' + a.referencia_id },
  { t: /^Patrimônio: produto de equipamento/, tab: 'contratos_produtos', mod: 'patrimonio', rot: 'Incorporar bens', url: a => 'patrimonio.html?incorporar=' + a.referencia_id },
  { t: /^Conferência: sem reserva/, mod: 'produtos', so: 'super_admin', rot: 'Designar quem confere', url: () => 'produtos.html?conferencia=quem' },
  { t: /^Conferência: .*sem Matriz e gênero/, mod: 'produtos', rot: 'Completar histórico', url: () => 'produtos.html?conferencia=historico' },
  { t: /^(Conferência|Aderência):/, mod: 'produtos', rot: 'Abrir Produtos Entregues', url: () => 'produtos.html' },
  { t: /^Indicador .* sem nenhuma contribuição/, tab: 'matriz_itens', mod: 'matriz', rot: 'Abrir indicador', url: a => 'matriz.html?indicador=' + a.referencia_id },
  { t: /^Acessos:/, mod: 'usuarios', so: 'super_admin', rot: 'Abrir Usuários', url: () => 'usuarios.html' },
]
const AU_UUID = /^[0-9a-f-]{36}$/i
function acaoDe(a) {
  if (_confM[a.id]) return null   // "sem mapeamento na Matriz" tem o botão próprio da conferência
  const ac = AU_ACOES.find(function (x) { return x.t.test(a.titulo || '') && (!x.tab || x.tab === a.referencia_tabela) })
  if (!ac) return null
  if (ac.tab && !AU_UUID.test(a.referencia_id || '')) return null
  if (ac.so && (appState.perfil || '') !== ac.so) return null
  if (typeof acessoLiberado === 'function' && !acessoLiberado(ac.mod)) return null
  return ac
}
function acaoBotao(a) {
  if (!ehAberto(a)) return ''
  const ac = acaoDe(a)
  if (!ac) return ''
  return '<a class="btn btn-primary btn-sm" href="' + esc(ac.url(a)) + '">' + auIc('dir', 'p') + esc(ac.rot) + '</a>'
}

// ── Ciente em lote (informativos do histórico) — fn_auditoria_marcar_ciente ──
// Agrupa os informativos abertos pelo título sem números (mesma ideia da chave do achado). Os grupos de histórico
// ("antes da trava", "antes do registro", "modelo provisório") já vêm marcados; os demais a pessoa escolhe.
const AU_HISTORICO = /antes da trava|antes do registro|modelo provisório/i
function cienteGrupos() {
  const g = {}
  _achados.filter(function (a) { return a.severidade === 'info' && ehAberto(a) }).forEach(function (a) {
    const k = (a.titulo || '').replace(/[0-9]+([.,/-][0-9]+)*/g, '#')
    ;(g[k] = g[k] || { k: k, ex: a.titulo, ids: [] }).ids.push(a.id)
  })
  return Object.keys(g).map(function (k) { return g[k] })
}
function abrirCiente() {
  const grupos = cienteGrupos()
  if (!grupos.length) { toast('Não há informativos abertos nesta auditoria.', 'info'); return }
  _modal = { modo: 'ciente', grupos: grupos }
  document.getElementById('au-modal-tit').textContent = 'Marcar informativos como ciente'
  document.getElementById('au-modal-sub').textContent = 'Saem da lista de abertos com o motivo. Se a mesma linha voltar na próxima auditoria, já nasce marcada; se o texto mudar, volta a aparecer.'
  const ex = document.getElementById('au-modal-extra')
  ex.innerHTML = '<fieldset class="au-ciente-l"><legend class="au-lbl">Quais grupos</legend>' + grupos.map(function (g, i) {
    return '<label><input type="checkbox" value="' + i + '"' + (AU_HISTORICO.test(g.k) ? ' checked' : '') + '>' +
      '<span>' + esc(g.ids.length > 1 ? g.k.replace(/#/g, '…') : g.ex) + '</span><b>' + g.ids.length + '</b></label>'
  }).join('') + '</fieldset>'
  ex.hidden = false
  document.getElementById('au-modal-lbl').textContent = 'Motivo (fica registrado em cada achado) *'
  const txt = document.getElementById('au-modal-txt')
  txt.value = ''
  txt.placeholder = 'Ex.: aprovações anteriores à trava de 16/10/2026, já conhecidas pela coordenação.'
  document.getElementById('au-modal-ok').textContent = 'Marcar como ciente'
  _modalVolta = document.activeElement
  document.getElementById('au-modal').classList.add('aberto')
  requestAnimationFrame(function () { txt.focus() })
}
async function confirmarCiente() {
  const motivo = (document.getElementById('au-modal-txt').value || '').trim()
  const marc = Array.prototype.slice.call(document.querySelectorAll('#au-modal-extra input:checked'))
  const ids = []
  marc.forEach(function (c) { (_modal.grupos[+c.value] || { ids: [] }).ids.forEach(function (id) { ids.push(id) }) })
  if (!ids.length) { toast('Marque ao menos um grupo.', 'warning'); return }
  if (motivo.length < 10) { toast('Escreva o motivo (pelo menos 10 caracteres).', 'warning'); return }
  const btn = document.getElementById('au-modal-ok')
  const rot = btn.textContent
  btn.disabled = true; btn.textContent = 'Salvando…'
  try {
    const { data, error } = await db.rpc('fn_auditoria_marcar_ciente', { p_registros: ids, p_motivo: motivo })
    if (error) throw error
    const n = data || 0
    toast(n ? plural(n, 'informativo marcado', 'informativos marcados') + ' como ciente.' : 'Nada mudou (já tratados ou ligados a uma tarefa).', n ? 'success' : 'info')
    fecharModal()
    await carregarAchados(_execAtual.id)
  } catch (e) {
    toast('Erro ao salvar: ' + (e.message || e), 'error')
  } finally {
    btn.disabled = false; btn.textContent = rot
  }
}

// Contexto do achado (fn_auditoria_contexto): na lista, contrato e fornecedor; aberto, tudo completo
function ctxLinha(c) {
  if (!c || (!c.contrato_numero && !c.fornecedor)) return ''
  return '<span class="au-ctx-l">' +
    (c.contrato_numero ? '<span><small>Contrato</small> <span class="mono">' + esc(c.contrato_numero) + '</span></span>' : '') +
    (c.fornecedor ? '<span><small>Fornecedor</small> ' + esc(c.fornecedor) + '</span>' : '') +
  '</span>'
}
function ctxBloco(c) {
  if (!c) return ''
  const lin = function (rot, val) { return val ? '<dt>' + rot + '</dt><dd>' + val + '</dd>' : '' }
  const produto = c.produto_descricao
    ? (c.produto_numero != null ? '<b>Produto ' + esc(c.produto_numero) + (c.entrega_numero ? ' · entrega ' + esc(c.entrega_numero) : '') + ':</b> ' : '') + esc(c.produto_descricao)
    : ''
  const contrato = c.contrato_numero
    ? '<a class="mono" href="contratos.html?contrato=' + esc(c.contrato_id) + '">' + esc(c.contrato_numero) + '</a>' + (c.contrato_objeto ? ' — ' + esc(c.contrato_objeto) : '')
    : ''
  const tdr = c.tdr_numero
    ? '<a class="mono" href="tdrs.html?tdr=' + esc(c.tdr_id) + '">' + esc(c.tdr_numero) + '</a>' + (c.tdr_objeto && c.tdr_objeto !== c.contrato_objeto ? ' — ' + esc(c.tdr_objeto) : '')
    : ''
  const html = lin('Produto', produto) + lin('Contrato', contrato) + lin('Fornecedor', c.fornecedor ? esc(c.fornecedor) : '') +
    lin('Atividade', c.atividade_codigo ? '<span class="mono">' + esc(c.atividade_codigo) + '</span>' : '') + lin('TDR', tdr)
  return html ? '<dl class="au-ctx">' + html + '</dl>' : ''
}

// Linha de tratamento no cabeçalho do achado (texto colorido, sem caixa)
function tratLinha(t) {
  if (!t) return ''
  const dt = function (d) { return d ? String(d).slice(0, 10).split('-').reverse().join('/') : '' }
  const cod = esc(t.tarefa_codigo || 'tarefa')
  if (t.situacao === 'em_tratamento') {
    return '<span class="au-trat em">' + auIc('tarefa', 'p') + 'Em tratamento na ' + cod +
      (t.responsavel ? ' · ' + esc(t.responsavel) : '') + (t.tarefa_prazo ? ' · prazo ' + dt(t.tarefa_prazo) : '') + '</span>'
  }
  if (t.situacao === 'voltou') {
    return '<span class="au-trat volta">' + auIc('volta', 'p') + 'Voltou a aparecer depois da ' + cod +
      (t.tarefa_concluida_em ? ' (concluída em ' + dt(t.tarefa_concluida_em) + ')' : '') + '</span>'
  }
  if (t.situacao === 'tratado') return '<span class="au-trat ok">' + auIc('check', 'p') + 'Tratado na ' + cod + '</span>'
  if (t.situacao === 'proposta') return '<span class="au-trat prop">' + auIc('tarefa', 'p') + 'Proposta de tarefa aguardando o ok</span>'
  return ''
}

// ── Propor tarefa a partir do achado (mesma regra do assistente: fn_ia_propor_tarefas) ──
async function proporTarefa(id, btn) {
  if (btn) { btn.disabled = true; btn.dataset.rot = btn.innerHTML; btn.textContent = 'Preparando…' }
  const volta = function () { if (btn && document.contains(btn)) { btn.disabled = false; btn.innerHTML = btn.dataset.rot } }
  const { data, error } = await db.rpc('fn_ia_propor_tarefas', {
    p_registros: [id], p_agrupar: 'achado', p_titulo: null, p_justificativa: null, p_conversa: null,
  })
  if (error) { volta(); toast(erroProposta(error.message), 'error'); return }
  const ids = ((data && data.propostas) || []).map(function (p) { return p.id })
  if (!ids.length) {
    volta()
    const ign = (data && data.ignorados && data.ignorados[0]) || null
    toast(ign ? ign.motivo.charAt(0).toUpperCase() + ign.motivo.slice(1) + '.' : ((data && data.aviso) || 'Nada a propor.'), 'info')
    return
  }
  await abrirPropostas(ids, 'Proposta de tarefa')
  if (_execAtual) carregarAchados(_execAtual.id)
}

async function verProposta(id) { await abrirPropostas([id], 'Proposta de tarefa') }

let _propVolta = null
async function abrirPropostas(ids, titulo) {
  const { data, error } = await db.from('ia_propostas_tarefa').select(PROP_COLUNAS).in('id', ids).order('criado_em')
  if (error || !data || !data.length) { toast('Não foi possível abrir a proposta' + (error ? ': ' + error.message : '.'), 'error'); return }
  const corpo = document.getElementById('au-prop-corpo')
  corpo.innerHTML = ''
  document.getElementById('au-prop-tit').textContent = titulo || 'Propostas de tarefa'
  _propVolta = document.activeElement
  document.getElementById('au-prop').classList.add('aberto')
  await desenharPropostas(corpo, data)
  const f = corpo.querySelector('input, select, button')
  if (f) f.focus()
}

function fecharPropostas() {
  document.getElementById('au-prop').classList.remove('aberto')
  if (_propVolta && document.contains(_propVolta)) _propVolta.focus({ preventScroll: true })
  _propVolta = null
}

// ── Acompanhamento (fn_auditoria_acompanhamento): o que exige ação nas tarefas da Auditoria ──
let _acomp = null
async function carregarAcompanhamento() {
  const painel = document.getElementById('painel-acomp')
  if (!painel) return
  const { data, error } = await db.rpc('fn_auditoria_acompanhamento')
  if (error || !data) { painel.hidden = true; return }
  _acomp = data
  const r = data.resumo || {}
  const tarefas = data.tarefas || []
  painel.hidden = !(tarefas.length || (data.voltaram || []).length || (data.propostas_paradas || []).length)
  if (painel.hidden) return
  const num = function (v, rot, cls) { return '<span class="au-ac-n' + (v && cls ? ' ' + cls : '') + '"><b>' + (v || 0) + '</b>' + rot + '</span>' }
  // O que pede ação: atrasadas, paradas (7+ dias sem movimento) e em revisão
  const acao = tarefas.filter(function (t) {
    return t.aberta && (t.dias_atraso > 0 || t.status === 'em_revisao' || t.dias_sem_movimento >= 7)
  }).slice(0, 6)
  const motivo = function (t) {
    if (t.dias_atraso > 0) return '<span class="au-ac-m atraso">' + plural(t.dias_atraso, 'dia', 'dias') + ' de atraso</span>'
    if (t.status === 'em_revisao') return '<span class="au-ac-m rev">entregue, aguarda aprovação</span>'
    return '<span class="au-ac-m parada">' + plural(t.dias_sem_movimento, 'dia', 'dias') + ' sem movimento</span>'
  }
  document.getElementById('acomp-corpo').innerHTML =
    '<div class="au-ac-nums">' + num(r.em_tratamento, 'em tratamento') + num(r.atrasadas, 'atrasadas', 'atraso') +
      num(r.paradas, 'paradas', 'parada') + num(r.voltaram, 'voltaram', 'atraso') + '</div>' +
    (acao.length ? '<div class="au-ac-lista">' + acao.map(function (t) {
      const cobra = t.status !== 'em_revisao'
      return '<div class="au-ac-it">' +
        '<a class="t" href="tarefas.html?tarefa=' + esc(t.tarefa_id) + '"><span class="mono">' + esc(t.codigo) + '</span> ' + esc(t.titulo) + '</a>' +
        '<span class="m">' + motivo(t) + (t.responsavel ? ' · ' + esc(t.responsavel) : '') +
          (t.achados_abertos ? ' · ' + plural(t.achados_abertos, 'achado aberto', 'achados abertos') : '') + '</span>' +
        (cobra ? '<button type="button" class="btn btn-secondary btn-sm" onclick="abrirModal(\'' + esc(t.tarefa_id) + '\',\'cobrar\')">Cobrar</button>' : '') +
      '</div>'
    }).join('') + '</div>' : '<div class="au-mini">Nada atrasado nem parado.</div>') +
    ((data.propostas_paradas || []).length ? '<div class="au-ac-nota">' + plural(data.propostas_paradas.length, 'proposta espera', 'propostas esperam') + ' o ok há mais de 3 dias.</div>' : '') +
    '<button type="button" class="btn btn-secondary btn-sm au-ac-ia" onclick="perguntarAcompanhamento()">' + auIc('ia', 'p') + 'Pedir um resumo ao assistente</button>'
}

function perguntarAcompanhamento() {
  toggleChat(true)
  enviarSugestao('Como está o tratamento dos achados? O que está atrasado ou parado e quem devo cobrar?')
}

// Cobrar = comentário na tarefa, escrito e enviado pela própria pessoa (avisa no sino e por e-mail)
function abrirCobranca(tarefaId) {
  const t = ((_acomp && _acomp.tarefas) || []).find(function (x) { return x.tarefa_id === tarefaId })
  if (!t) return
  _modal = { id: tarefaId, modo: 'cobrar' }
  const nome = (t.responsavel || '').split(' ')[0]
  document.getElementById('au-modal-tit').textContent = 'Cobrar andamento'
  document.getElementById('au-modal-sub').textContent = t.codigo + ' · ' + (t.titulo || '')
  document.getElementById('au-modal-lbl').textContent = 'Comentário na tarefa (o responsável é avisado no sino e por e-mail) *'
  const txt = document.getElementById('au-modal-txt')
  txt.placeholder = ''
  txt.value = (nome ? 'Olá, ' + nome + '. ' : 'Olá. ') +
    (t.dias_atraso > 0
      ? 'O prazo desta tarefa venceu há ' + plural(t.dias_atraso, 'dia', 'dias') + '.'
      : 'Esta tarefa está sem movimento há ' + plural(t.dias_sem_movimento, 'dia', 'dias') + '.') +
    ' Ela trata ' + plural(t.achados || 0, 'achado', 'achados') + ' da Auditoria. Pode registrar aqui como está o andamento' +
    (t.dias_atraso > 0 ? ' e a nova previsão de conclusão' : '') + '? Obrigado.'
  document.getElementById('au-modal-ok').textContent = 'Enviar comentário'
  _modalVolta = document.activeElement
  document.getElementById('au-modal').classList.add('aberto')
  requestAnimationFrame(function () { txt.focus() })
}

async function enviarCobranca() {
  const corpo = (document.getElementById('au-modal-txt').value || '').trim()
  if (!corpo) { toast('Escreva o comentário.', 'warning'); return }
  const btn = document.getElementById('au-modal-ok')
  btn.disabled = true; btn.textContent = 'Enviando…'
  const tarefaId = _modal.id
  const { data: comentarioId, error } = await db.rpc('fn_comentar_tarefa', { p_tarefa_id: tarefaId, p_corpo: corpo })
  btn.disabled = false; btn.textContent = 'Enviar comentário'
  if (error) { toast('Não foi possível comentar: ' + error.message, 'error'); return }
  try {
    const { data: { session } } = await db.auth.getSession()
    fetch(SUPABASE_URL + '/functions/v1/enviar-email-tarefa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (session?.access_token || ''), 'apikey': SUPABASE_ANON_KEY },
      body: JSON.stringify({ tarefa_id: tarefaId, evento: 'comentario', autor_id: appState.usuario?.id, comentario_id: comentarioId }),
    }).catch(function (e) { console.warn('[cobrar] e-mail', e) })
  } catch (e) { console.warn('[cobrar] e-mail', e) }
  fecharModal()
  toast('Comentário enviado na tarefa.', 'success')
  carregarAcompanhamento()
}

// Lateral: propostas aguardando o ok (a própria pessoa; super_admin vê as de todos).
// Roda antes de js/auditoria-assistente.js carregar: não usar as constantes de lá aqui.
async function carregarPropostasPendentes() {
  const painel = document.getElementById('painel-propostas')
  if (!painel) return
  const { data } = await db.from('ia_propostas_tarefa')
    .select('id, titulo, prioridade, dt_prazo, criado_em, atividade:atividades(codigo)')
    .eq('status', 'pendente').order('criado_em', { ascending: false }).limit(20)
  const lista = data || []
  painel.hidden = !lista.length
  if (!lista.length) return
  document.getElementById('prop-tit').textContent = 'Propostas aguardando o ok (' + lista.length + ')'
  document.getElementById('prop-lista').innerHTML = lista.map(function (p) {
    return '<button type="button" class="au-pr" onclick="verProposta(\'' + esc(p.id) + '\')">' +
      '<span class="t">' + esc(p.titulo) + '</span>' +
      '<span class="m">' + (p.atividade ? 'Atividade ' + esc(p.atividade.codigo) + ' · ' : '') +
        esc(({ baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' })[p.prioridade] || p.prioridade) + (p.dt_prazo ? ' · prazo ' + String(p.dt_prazo).split('-').reverse().join('/') : '') + '</span>' +
    '</button>'
  }).join('')
}

function labelSev(s) {
  return { critico: 'Crítico', alto: 'Alto', medio: 'Médio', baixo: 'Baixo', info: 'Info' }[s] || esc(s)
}
function labelStatus(s) {
  return { aberto: 'Aberto', em_analise: 'Em análise', resolvido: 'Resolvido', ignorado: 'Ignorado' }[s] || esc(s)
}

function toggleCard(id) {
  const card = document.getElementById('card-' + id)
  if (!card) return
  const aberto = card.classList.toggle('aberto')
  card.querySelector('.au-ach-h').setAttribute('aria-expanded', String(aberto))
}

// ── Domínios (abertos) ─────────────────────────────────────────
function renderDomChart() {
  const painel = document.getElementById('painel-dominios')
  const cont = document.getElementById('dom-chart')
  if (!cont) return
  painel.hidden = !_achados.length
  const counts = {}
  _achados.filter(ehAberto).forEach(function (a) { const d = domDe(a); counts[d] = (counts[d] || 0) + 1 })
  const max = Math.max.apply(null, Object.values(counts).concat([1]))
  cont.innerHTML = Object.keys(DOMINIOS)
    .sort(function (a, b) { return (counts[b] || 0) - (counts[a] || 0) })
    .map(function (key) {
      const n = counts[key] || 0
      return '<div class="au-dr' + (n ? '' : ' zero') + '"><span>' + DOMINIOS[key] + '</span>' +
        '<span class="b"><i style="width:' + Math.round(n / max * 100) + '%"></i></span><span class="n">' + n + '</span></div>'
    }).join('')
}

// ── Histórico de execuções ─────────────────────────────────────
async function carregarHistorico() {
  const [{ data }, { count }] = await Promise.all([
    db.from('auditoria_execucoes').select('id,concluido_em,total_achados,achados_criticos,status')
      .order('concluido_em', { ascending: false }).limit(8),
    db.from('auditoria_execucoes').select('id', { count: 'exact', head: true }),
  ])

  const cont = document.getElementById('historico-execucoes')
  const tit = document.getElementById('hist-tit')
  if (tit && count) tit.textContent = 'Execuções (' + count + ')'
  if (!cont || !data || !data.length) return

  cont.innerHTML = data.map(function (e) {
    const rodando = !e.concluido_em
    return (
      '<button type="button" class="au-hr' + (_execAtual && _execAtual.id === e.id ? ' on' : '') + '" data-exec="' + esc(e.id) + '"' +
        (rodando ? ' disabled' : ' onclick="carregarExecucao(\'' + esc(e.id) + '\')"') + '>' +
        '<span class="d">' + (rodando ? 'rodando…' : fmtCurto(e.concluido_em)) + '</span>' +
        '<span>' + plural(e.total_achados || 0, 'achado', 'achados') + '</span>' +
        ((e.achados_criticos || 0) > 0
          ? '<span class="au-pill cr">' + plural(e.achados_criticos, 'crítico', 'críticos') + '</span>'
          : '<span class="au-pill ok">sem crítico</span>') +
      '</button>'
    )
  }).join('')
}

// ── Consumo do assistente (fn_ia_consumo: super_admin vê todos; os demais, só o próprio) ──
// Custo = ESTIMATIVA pelos tokens gravados e o preço de tabela (fn_ia_preco); a cobrança
// real é a do Console da Anthropic, na conta dona da ANTHROPIC_API_KEY.
function consumoPeriodo(p) {
  const ymd = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const hoje = new Date()
  if (p === 'mes_ant') {
    return [ymd(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), ymd(new Date(hoje.getFullYear(), hoje.getMonth(), 0))]
  }
  if (p === '30d') return [ymd(new Date(hoje.getTime() - 29 * 86400e3)), ymd(hoje)]
  return [ymd(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ymd(hoje)]
}

function fmtUsd(v) {
  const n = Number(v || 0)
  if (n > 0 && n < 0.01) return '< US$ 0,01'
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
}

async function carregarConsumo() {
  const corpo = document.getElementById('consumo-corpo')
  if (!corpo) return
  const per = consumoPeriodo(document.getElementById('consumo-periodo')?.value || 'mes')
  const { data, error } = await db.rpc('fn_ia_consumo', { p_inicio: per[0], p_fim: per[1] })
  if (error) { corpo.innerHTML = '<div class="au-mini">Não foi possível ler o consumo.</div>'; return }
  const linhas = data || []
  const tot = linhas.reduce(function (t, l) {
    t.perguntas += Number(l.perguntas || 0); t.custo += Number(l.custo_usd || 0); return t
  }, { perguntas: 0, custo: 0 })
  if (!tot.perguntas) {
    corpo.innerHTML = '<div class="au-mini">Nenhuma pergunta ao assistente no período.</div>'
    return
  }
  const todos = appState.perfil === 'super_admin'
  corpo.innerHTML =
    '<div class="au-cons-tot">' +
      '<div><b>' + tot.perguntas.toLocaleString('pt-BR') + '</b><span>' + (tot.perguntas === 1 ? 'pergunta' : 'perguntas') + '</span></div>' +
      '<div><b>' + fmtUsd(tot.custo) + '</b><span>custo estimado</span></div>' +
      (todos ? '<div><b>' + linhas.length + '</b><span>' + (linhas.length === 1 ? 'pessoa' : 'pessoas') + '</span></div>' : '') +
    '</div>' +
    (todos
      ? '<div class="au-cons-lista">' + linhas.map(function (l) {
          return '<div class="au-cons-lin" title="Última pergunta: ' + esc(fmtDtHr(l.ultima)) + '">' +
            '<span class="n">' + esc(l.nome || '—') + '</span>' +
            '<span class="q">' + plural(Number(l.perguntas || 0), 'pergunta', 'perguntas') + '</span>' +
            '<span class="v">' + fmtUsd(l.custo_usd) + '</span></div>'
        }).join('') + '</div>'
      : '') +
    '<p class="au-cons-nota">Estimativa pelo preço de tabela da IA. A cobrança real está no Console da Anthropic.</p>'
}

// ── Disparar auditoria ─────────────────────────────────────────
function setRodando(sim) {
  _rodando = sim
  const btn = document.getElementById('btn-auditar')
  if (btn) {
    btn.disabled = sim
    btn.innerHTML = sim ? '<span class="au-spin"></span>Auditando…' : auIc('busca', 'p') + 'Rodar auditoria'
  }
  if (sim) renderFaixa('rodando')
}

async function chamarAuditor() {
  const { data: { session } } = await db.auth.getSession()
  const res = await fetch(SUPABASE_URL + '/functions/v1/auditor-ia', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (session?.access_token || ''),
      'apikey': SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ usuario_id: appState.usuario?.id }),
  })
  const json = await res.json().catch(function () { return {} })
  if (!res.ok) throw new Error(json.error || 'Erro HTTP ' + res.status)
  return json
}

async function dispararAuditoria() {
  if (_rodando) return
  setRodando(true)
  try {
    const resultado = await chamarAuditor()
    const tipo = resultado.achados_criticos > 0 ? 'error' : resultado.total_achados > 0 ? 'warning' : 'success'
    toast('Auditoria concluída: ' + resultado.total_achados + ' achados (' + resultado.achados_criticos + ' críticos)', tipo)
    setRodando(false)
    await Promise.all([carregarUltimaExecucao(), carregarHistorico()])
  } catch (e) {
    console.error('[auditoria]', e)
    toast('Erro ao executar auditoria: ' + e.message, 'error')
    setRodando(false)
    renderFaixa('erro', e.message)
  }
}

// ── Resolver / ignorar (motivo obrigatório nos dois) ───────────
let _modalVolta = null
function abrirModal(id, modo) {
  if (modo === 'cobrar') { abrirCobranca(id); return }
  const a = _achados.find(function (x) { return x.id === id })
  if (!a) return
  _modal = { id: id, modo: modo }
  const ign = modo === 'ignorar'
  document.getElementById('au-modal-tit').textContent = ign ? 'Ignorar achado' : 'Resolver achado'
  document.getElementById('au-modal-sub').textContent = a.titulo || ''
  document.getElementById('au-modal-lbl').textContent = ign ? 'Por que ignorar? *' : 'O que foi feito para corrigir? *'
  const txt = document.getElementById('au-modal-txt')
  txt.value = ''
  txt.placeholder = ign
    ? 'Ex.: indicador só recebe contribuição no 2º ano, conforme o plano de trabalho.'
    : 'Ex.: TDR aprovado em reunião de coordenação em 10/05/2026…'
  document.getElementById('au-modal-ok').textContent = ign ? 'Ignorar' : 'Confirmar resolução'
  _modalVolta = document.activeElement
  document.getElementById('au-modal').classList.add('aberto')
  requestAnimationFrame(function () { txt.focus() })
}

function fecharModal() {
  const ex = document.getElementById('au-modal-extra')
  if (ex) { ex.hidden = true; ex.innerHTML = '' }
  document.getElementById('au-modal').classList.remove('aberto')
  _modal = null
  if (_modalVolta && document.contains(_modalVolta)) _modalVolta.focus({ preventScroll: true })
  _modalVolta = null
}

async function confirmarModal() {
  if (!_modal) return
  if (_modal.modo === 'cobrar') { enviarCobranca(); return }
  if (_modal.modo === 'ciente') { confirmarCiente(); return }
  const ign = _modal.modo === 'ignorar'
  const comentario = (document.getElementById('au-modal-txt').value || '').trim()
  if (!comentario) { toast(ign ? 'Informe por que o achado será ignorado.' : 'Informe o que foi feito para resolver o achado.', 'warning'); return }

  const btn = document.getElementById('au-modal-ok')
  const rot = btn.textContent
  btn.disabled = true; btn.textContent = 'Salvando…'
  const id = _modal.id
  try {
    const novo = {
      status: ign ? 'ignorado' : 'resolvido',
      resolvido_por: appState.usuario?.id,
      resolvido_em: new Date().toISOString(),
      comentario_resolucao: comentario,
    }
    const { error } = await db.from('auditoria_registros').update(novo).eq('id', id)
    if (error) throw error

    const a = _achados.find(function (x) { return x.id === id })
    if (a) Object.assign(a, novo)
    toast(ign ? 'Achado ignorado.' : 'Achado marcado como resolvido.', ign ? 'info' : 'success')
    fecharModal()
    renderTudo()
  } catch (e) {
    toast('Erro ao salvar: ' + e.message, 'error')
  } finally {
    btn.disabled = false; btn.textContent = rot
  }
}

