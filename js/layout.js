/*!
 * Plataforma Inteligente de Gestão de Projetos
 * © 2025–2026 Erisson Cameli Santiago. Todos os direitos reservados.
 */
// ── DIMA · Layout compartilhado ──────────────────────────────
// Rodapé do menu = crédito de autoria (js/autoria.js, carregado antes deste arquivo).

// Injetar sidebar.css se ainda não foi carregado
(function(){
  if (!document.querySelector('link[href*="sidebar.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '../css/sidebar.css';
    document.head.appendChild(link);
  }
})();

// ── Barra de progresso de navegação ──────────────────────────
;(function() {
  const bar = document.createElement('div');
  bar.id = 'dima-progress-bar';
  document.body.appendChild(bar);
  // Double rAF garante que o CSS já foi aplicado antes de animar
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = '42%'; }));
  setTimeout(() => { bar.style.width = '72%'; }, 460);
  window._dimaBar = bar;
})();

// Cores do menu lateral (tokens em css/sidebar.css, html[data-menu-cor]); escolha só do aparelho.
const DIMA_MENU_CORES = [
  { id: 'petroleo', nome: 'Petróleo (padrão)', amostra: '#0E3A42' },
  { id: 'verde',    nome: 'Verde da marca',    amostra: '#1F4E2C' },
  { id: 'floresta', nome: 'Floresta noturna',  amostra: '#12241B' },
  { id: 'grafite',  nome: 'Grafite',           amostra: '#1A1D23' },
  { id: 'musgo',    nome: 'Musgo',             amostra: '#33423A' },
  { id: 'claro',    nome: 'Claro',             amostra: '#F6F7F5' },
]
function _dimaMenuCor() { return document.documentElement.getAttribute('data-menu-cor') || 'petroleo' }
function dimaMenuCor(id) {
  if (!DIMA_MENU_CORES.some(c => c.id === id)) return
  const h = document.documentElement
  if (id === 'petroleo') h.removeAttribute('data-menu-cor'); else h.setAttribute('data-menu-cor', id)
  try { localStorage.setItem('dima_menu_cor', id) } catch (e) {}
  try { sessionStorage.removeItem('dima_menu_previa') } catch (e) {}
  document.querySelectorAll('.sb-cor').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cor === id)))
  const wrap = document.getElementById('sidebar-logos-topo')
  if (wrap && window.DimaLogos) wrap.innerHTML = _dimaLogosSidebar(DimaLogos.agora().topo)
}

// ── Menu de vidro: estado aplicado ANTES do 1º desenho (css/sidebar.css) ───────
// sb-trilho = menu recolhido (escolha guardada no aparelho); sb-vidro = desfoque só onde o
// aparelho aguenta; sb-sem-anim = nada anima até o menu aparecer (sem "pulo" ao abrir).
;(function () {
  const h = document.documentElement
  let trilho = false
  try { trilho = localStorage.getItem('dima_menu_trilho') === '1' } catch (e) {}
  h.classList.toggle('sb-trilho', trilho)
  let cor = null
  try { cor = localStorage.getItem('dima_menu_cor') } catch (e) {}
  if (cor && DIMA_MENU_CORES.some(c => c.id === cor) && cor !== 'petroleo') h.setAttribute('data-menu-cor', cor)
  h.classList.add('sb-sem-anim')
  const temBlur = window.CSS && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'))
  const fraco = (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
                (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
                (window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches) ||
                (navigator.connection && navigator.connection.saveData)
  h.classList.toggle('sb-vidro', !!temBlur && !fraco)

  // Prévia do menu: o menu da tela anterior (mesma aba do navegador, mesmo usuário) é desenhado
  // já no 1º quadro, para a troca de tela não piscar e a aba poder deslizar. O menu de verdade
  // (gerarLayout) substitui a prévia assim que entra no DOM.
  let previa = null
  try {
    const c = JSON.parse(sessionStorage.getItem('dima_menu_previa') || 'null')
    if (c && c.html && c.uid && c.uid === _dimaUidSessao() && window.innerWidth > 768) {
      const tmp = document.createElement('div')
      tmp.innerHTML = c.html
      previa = tmp.firstElementChild
      if (previa) {
        previa.id = 'sidebar-previa'
        previa.setAttribute('aria-hidden', 'true')
        previa.inert = true
        _dimaMarcarAtivo(previa)
        document.body.prepend(previa)
      }
    }
  } catch (e) { previa = null }

  const liberar = () => requestAnimationFrame(() => requestAnimationFrame(() => h.classList.remove('sb-sem-anim')))
  const mo = new MutationObserver(() => {
    if (!document.getElementById('sidebar')) return
    mo.disconnect()
    if (previa) previa.remove()
    liberar()
  })
  mo.observe(document.body, { childList: true, subtree: true })
  // página sem menu (erro, redireciona): não deixa a prévia parada na tela
  setTimeout(() => { if (!document.getElementById('sidebar')) { mo.disconnect(); if (previa) previa.remove(); liberar() } }, 8000)
})()

// id do usuário da sessão guardada pelo Supabase (só para não mostrar o menu de outra pessoa)
function _dimaUidSessao() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (/^sb-.*-auth-token$/.test(k)) return (JSON.parse(localStorage.getItem(k)) || {}).user?.id || null
    }
  } catch (e) {}
  return null
}

// marca como ativo o item do menu que aponta para esta página
function _dimaMarcarAtivo(raiz) {
  const arq = location.pathname.split('/').pop() || ''
  const itens = [...raiz.querySelectorAll('a.nav-item[href]')]
  const alvo = itens.find(a => a.getAttribute('href') === arq + location.search) ||
               itens.find(a => a.getAttribute('href') === arq)
  if (!alvo) return
  itens.forEach(a => a.classList.remove('ativo'))
  alvo.classList.add('ativo')
}

function _dimaGuardarMenu() {
  try {
    const sb = document.getElementById('sidebar'); const uid = _dimaUidSessao()
    if (!sb || !uid) return
    sessionStorage.setItem('dima_menu_previa', JSON.stringify({ uid, html: sb.outerHTML }))
  } catch (e) {}
}
window.addEventListener('pagehide', _dimaGuardarMenu)

function alternarMenuTrilho() {
  const h = document.documentElement
  const trilho = !h.classList.contains('sb-trilho')
  h.classList.toggle('sb-trilho', trilho)
  try { localStorage.setItem('dima_menu_trilho', trilho ? '1' : '0') } catch (e) {}
  const b = document.getElementById('sb-recolher')
  if (b) { b.setAttribute('aria-expanded', String(!trilho)); b.title = trilho ? 'Expandir menu' : 'Recolher menu' }
}

// Navegador sem View Transitions: a aba desliza até o item clicado antes de trocar de tela
function _dimaDeslizarAba(destino) {
  const nav = destino.closest('.sidebar-nav'); const atual = nav && nav.querySelector('.nav-item.ativo')
  if (!nav || !atual || atual === destino) return
  nav.classList.add('sb-movendo')
  const aba = document.createElement('div')
  aba.className = 'sb-aba-movel'
  aba.style.top = atual.offsetTop + 'px'; aba.style.height = atual.offsetHeight + 'px'
  nav.appendChild(aba)
  atual.classList.remove('ativo')
  requestAnimationFrame(() => requestAnimationFrame(() => {
    aba.style.top = destino.offsetTop + 'px'; aba.style.height = destino.offsetHeight + 'px'
  }))
}

function _dimaBarCompleta() {
  const bar = window._dimaBar || document.getElementById('dima-progress-bar');
  if (!bar || bar._concluida) return;
  bar._concluida = true;
  bar.style.transition = 'width 0.18s ease';
  bar.style.width = '100%';
  setTimeout(() => {
    bar.style.transition = 'width 0.18s ease, opacity 0.32s ease';
    bar.style.opacity = '0';
  }, 210);
}

function _dimaAtivarNavLinks() {
  document.querySelectorAll('a.nav-item[href]').forEach(link => {
    if (link._dimaNav) return;
    link._dimaNav = true;
    link.addEventListener('click', function(e) {
      const href = this.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
      e.preventDefault();
      fecharSidebarMobile();
      _dimaGuardarMenu();
      // Com View Transitions (global.css) o navegador anima a troca: sai na hora.
      if (window.CSS && CSS.supports('view-transition-name', 'a') && 'onpagereveal' in window) {
        window.location.href = href; return;
      }
      _dimaDeslizarAba(this);
      document.body.classList.add('dima-saindo');
      setTimeout(() => { window.location.href = href; }, 160);
    });
  });
}

function gerarLayout(tituloPagina, paginaAtiva) {
  window.AJUDA_NAV_ID = paginaAtiva;
  // Página de módulo não liberado: vai para "Sem acesso" (os dados já são barrados no banco)
  if (appState.usuario && typeof acessoLiberado === 'function' && !acessoLiberado(paginaAtiva)) {
    // vínculos guardados na aba (config.js) podem estar velhos: a próxima página consulta de novo
    try { sessionStorage.removeItem('dima_vinculos'); } catch (e) {}
    window.location.replace('sem-acesso.html?m=' + encodeURIComponent(paginaAtiva || ''));
  }

  // SVG paths inline — sem dependência de CDN, renderiza instantaneamente
  const iconePills = {
    dashboard:    { svg: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',                                                                                           cor: '#60a5fa', bg: 'rgba(96,165,250,0.22)'  },
    atividades:   { svg: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',                                                                                                                                                                                  cor: '#34d399', bg: 'rgba(52,211,153,0.22)'  },
    tarefas:      { svg: '<rect width="8" height="18" x="3" y="3" rx="1.5"/><rect width="8" height="11" x="13" y="3" rx="1.5"/><path d="M6 8h2"/><path d="M16 8h2"/>',                                                                                                                                                     cor: '#f472b6', bg: 'rgba(244,114,182,0.22)' },
    tdrs:         { svg: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',                                                                                                                       cor: '#a78bfa', bg: 'rgba(167,139,250,0.22)' },
    remanejamentos:{ svg: '<path d="M7 7h11l-3-3"/><path d="M17 17H6l3 3"/><path d="M18 7v4"/><path d="M6 17v-4"/>', cor: '#22d3ee', bg: 'rgba(34,211,238,0.22)' },
    matriz:       { svg: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',                                                                                                                                                                                                 cor: '#f59e0b', bg: 'rgba(245,158,11,0.22)'  },
    fornecedores: { svg: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',                                             cor: '#38bdf8', bg: 'rgba(56,189,248,0.22)'  },
    contratos:    { svg: '<path d="M20 19.5v.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8.5L18 5.5"/><path d="M8 18h1"/><path d="M18.42 9.61a2.1 2.1 0 1 1 2.97 2.97L16.95 17 13 18l.99-3.95 4.43-4.44Z"/>',                                                                                                      cor: '#fb7185', bg: 'rgba(251,113,133,0.22)' },
    produtos:     { svg: '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 2 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',                            cor: '#4ade80', bg: 'rgba(74,222,128,0.22)'  },
    patrimonio:   { svg: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/><path d="m7.5 5.5 9 5"/>', cor: '#c084fc', bg: 'rgba(192,132,252,0.22)' },
    acervo:       { svg: '<path d="M4 4v16"/><path d="M8 8v12"/><path d="M12 6v14"/><path d="m16 6 4 14"/>',                                                                                                                                                                                              cor: '#f4d35e', bg: 'rgba(244,211,94,0.22)' },
    diagnostico:  { svg: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>', cor: '#86efac', bg: 'rgba(134,239,172,0.22)' },
    financeiro:   { svg: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',                                                                                                                                                          cor: '#fbbf24', bg: 'rgba(251,191,36,0.22)'  },
    viagens:      { svg: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21 4 19 2c-2-2-4-2-5.5-.5L10 5 1.8 6.2a.27.27 0 0 0-.1.5l1.7 1.7 4.4-1.1L4.3 11l.6.6L9 10l1.1 4.4 1.7 1.7a.27.27 0 0 0 .5-.1z"/>',                                                                                                                   cor: '#67e8f9', bg: 'rgba(103,232,249,0.22)' },
    beneficiarios:{ svg: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',                                                                                                                               cor: '#c084fc', bg: 'rgba(192,132,252,0.22)' },
    relatorios:   { svg: '<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>',                                                                                                                                                                           cor: '#f97316', bg: 'rgba(249,115,22,0.22)'  },
    mapa:         { svg: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',                                                                                                                                                                                                     cor: '#2dd4bf', bg: 'rgba(45,212,191,0.22)'  },
    repositorio:  { svg: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',                                                                                            cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    auditoria:    { svg: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',                                                                                   cor: '#ef4444', bg: 'rgba(239,68,68,0.22)'   },
    usuarios:     { svg: '<circle cx="18" cy="15" r="3"/><circle cx="9" cy="7" r="4"/><path d="M10 15H6a4 4 0 0 0-4 4v2"/><path d="m21.7 16.4-.9-.3"/><path d="m15.2 13.9-.9-.3"/><path d="m16.6 18.7.3-.9"/><path d="m19.1 12.2.3-.9"/><path d="m19.6 18.7-.4-1"/><path d="m16.8 12.3-.4-1"/><path d="m14.3 16.6 1-.4"/><path d="m20.7 13.8 1-.4"/>', cor: '#e2e8f0', bg: 'rgba(226,232,240,0.15)' },
    configuracoes:{ svg: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',                                                                                                                                                                                           cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    dados_sistema:{ svg: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    ropa:         { svg: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M9 12h6M9 15h4M9 9h6"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    banco_dados:  { svg: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',                                                                                                                                                                                cor: '#38bdf8', bg: 'rgba(56,189,248,0.22)'  },
    integracoes:  { svg: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' },
    pulso:        { svg: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>', cor: '#f472b6', bg: 'rgba(244,114,182,0.22)' },
    ajuda:        { svg: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',                                                                                                                                                                                           cor: '#a3e635', bg: 'rgba(163,230,53,0.22)'  },
  };

  function renderPill(id, size) {
    const p = iconePills[id] || { svg: '<circle cx="12" cy="12" r="4"/>', cor: '#94a3b8', bg: 'rgba(148,163,184,0.18)' };
    const px = size || 28;
    return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${px}px;height:${px}px;border-radius:7px;background:${p.bg};flex-shrink:0">
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="${p.cor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p.svg}</svg>
    </span>`;
  }

  const navItems = [
    // ── Visão geral ──────────────────────────────────────────
    { id: 'dashboard',    href: 'dashboard.html',    perfis: null },
    { id: 'tarefas',      href: 'tarefas.html',      perfis: null },
    // ── Planejamento ─────────────────────────────────────────
    { id: 'atividades',   href: 'atividades.html',   perfis: null },
    { id: 'tdrs',         href: 'tdrs.html',         perfis: null },
    { id: 'matriz',       href: 'matriz.html',       perfis: null },
    { id: 'remanejamentos', href: 'remanejamentos.html', perfis: null },
    // ── Execução ─────────────────────────────────────────────
    { id: 'fornecedores', href: 'fornecedores.html', perfis: ['super_admin','coordenacao','financeiro'] },
    { id: 'contratos',    href: 'contratos.html',    perfis: ['super_admin','coordenacao','financeiro'] },
    { id: 'produtos',     href: 'produtos.html',     perfis: ['super_admin','coordenacao','tecnico'] },
    { id: 'acervo',       href: 'acervo.html',       perfis: ['super_admin','coordenacao','financeiro','tecnico'] },
    { id: 'financeiro',   href: 'financeiro.html',   perfis: ['super_admin','coordenacao','financeiro'] },
    // consultor externo só com acesso extra 'patrimonio' ou 'patrimonio_gestor' (regra no banco: fn_pat_pode_ver)
    { id: 'patrimonio',   href: 'patrimonio.html',   perfis: ['super_admin','coordenacao','financeiro','tecnico','visualizador'] },
    // técnico/consultor só com a permissão 'diagnostico' (temPermissao abaixo)
    { id: 'diagnostico',  href: 'diagnostico.html',  perfis: ['super_admin','coordenacao'] },
    // ── Apoio ────────────────────────────────────────────────
    { id: 'viagens',       href: 'viagens.html',                   perfis: ['super_admin','coordenacao','financeiro','tecnico'] },
    { id: 'beneficiarios', href: 'viagens.html?aba=beneficiarios', perfis: ['super_admin','coordenacao'] },
    { id: 'relatorios',    href: 'relatorios.html',                perfis: ['super_admin','coordenacao','financeiro'] },
    { id: 'mapa',          href: 'mapa.html',                      perfis: null },
    { id: 'repositorio',   href: 'repositorio.html',               perfis: null },
    { id: 'auditoria',     href: 'auditoria.html',                 perfis: ['super_admin','coordenacao'] },
    { id: 'pulso',         href: 'pulso.html',                     perfis: null },
    { id: 'ajuda',         href: 'ajuda.html',                     perfis: null },
    { id: 'usuarios',      href: 'usuarios.html',                  perfis: ['super_admin'] },
    // coordenação vê Configurações só pelo ROPA (os demais filhos seguem super_admin)
    { id: 'configuracoes', href: null,                             perfis: ['super_admin','coordenacao'], collapsible: true },
    { id: 'dados_sistema', href: 'configuracoes.html',             perfis: ['super_admin'], parent: 'configuracoes' },
    { id: 'banco_dados',   href: 'banco-dados.html',               perfis: ['super_admin'], parent: 'configuracoes' },
    { id: 'ropa',          href: 'ropa.html',                      perfis: ['super_admin','coordenacao'], parent: 'configuracoes' },
    { id: 'integracoes',   href: 'integracoes.html',               perfis: ['super_admin'], parent: 'configuracoes' },
  ];

  const u = appState.usuario;
  const iniciais = u?.nome_completo?.split(' ').slice(0,2).map(n=>n[0]).join('').toUpperCase() || 'US';

  const navGroups = [
    { label: null,           key: null,            ids: ['dashboard','tarefas'] },
    { label: 'Planejamento', key: 'planejamento',  ids: ['atividades','tdrs','matriz','remanejamentos'] },
    { label: 'Execução',     key: 'execucao',      ids: ['fornecedores','contratos','produtos','acervo','financeiro','patrimonio','viagens','beneficiarios','diagnostico'] },
    { label: 'Apoio',        key: 'apoio',         ids: ['relatorios','mapa','repositorio','auditoria','pulso','ajuda'] },
    { label: 'Sistema',      key: 'sistema',       ids: ['usuarios','configuracoes'] },
  ];

  function grupoAberto(key, ids) {
    if (ids.includes(paginaAtiva)) return true; // sempre aberto se página ativa está no grupo
    const saved = localStorage.getItem('dima_nav_grupo_' + key);
    return saved === null ? true : saved === '1'; // padrão: aberto
  }

  const navHtml = navGroups.map(group => {
    const itens = navItems.filter(item => group.ids.includes(item.id));
    const linhas = itens.map(item => {
      if (item.parent) return ''; // sub-items renderizados pelo pai
      // Módulo liberado (ou núcleo, ou vínculo) — regra única em acessoLiberado() (js/config.js).
      // O perfil (item.perfis) só diz o que é "do perfil" e o que é extra.
      const temPerfil = !item.perfis || item.perfis.includes(appState.perfil);
      const temPermissao = item.collapsible || acessoLiberado(item.id);
      if (!temPermissao) return '';
      // a página 'usuarios' é também o "Meu perfil" de todos; o item do menu é só do super_admin
      if (item.id === 'usuarios' && appState.perfil !== 'super_admin') return '';

      // ── Item recolhível (ex: Configurações) ──────────────────
      if (item.collapsible) {
        const filhos = navItems.filter(si => si.parent === item.id && acessoLiberado(si.id));
        if (!filhos.length) return '';
        // Expandir apenas se a página atual é um sub-item — recolhe ao sair
        const aberto = filhos.some(si => paginaAtiva === si.id || (si.id === 'dados_sistema' && paginaAtiva === 'configuracoes'));
        const subHtml = filhos.map(si => {
          const siAtivo = (paginaAtiva === si.id || (si.id === 'dados_sistema' && paginaAtiva === 'configuracoes')) ? 'ativo' : '';
          return `<a class="nav-item ${siAtivo}" href="${si.href}"
            style="display:flex;align-items:center;gap:8px;padding-left:22px;font-size:12.5px">
            <span style="color:var(--sb-tx-3);font-size:10px;flex-shrink:0">└</span>
            ${renderPill(si.id, 24)}
            <span style="flex:1">${t('nav', si.id)}</span>
          </a>`;
        }).join('');
        return `
          <button class="nav-item" title="${esc(t('nav', item.id))}" onclick="toggleNavGroup('${item.id}')"
            style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:none;border:none;cursor:pointer;font-family:inherit;color:var(--sb-tx);">
            ${renderPill(item.id)}
            <span style="flex:1">${t('nav', item.id)}</span>
            <span id="nav-chevron-${item.id}"
              style="font-size:9px;flex-shrink:0;transition:transform .2s;${aberto ? 'transform:rotate(90deg)' : ''}">▶</span>
          </button>
          <div id="nav-children-${item.id}"
            style="overflow:hidden;transition:max-height .22s ease;max-height:${aberto ? '200px' : '0px'}">
            ${subHtml}
          </div>`;
      }

      // ── Item normal ───────────────────────────────────────────
      const ativo = paginaAtiva === item.id ? 'ativo' : '';
      const extraTag = (!temPerfil && temPermissao)
        ? `<span style="font-size:8px;background:var(--sb-hover);color:var(--sb-tx-2);padding:1px 5px;border-radius:99px;margin-left:auto;flex-shrink:0" title="Acesso extra concedido pelo administrador">extra</span>`
        : '';
      return `<a class="nav-item ${ativo}" href="${item.href}" title="${esc(t('nav', item.id))}" style="display:flex;align-items:center;gap:8px">
        ${renderPill(item.id)}
        <span style="flex:1">${t('nav', item.id)}</span>
        ${extraTag}
      </a>`;
    }).join('');
    if (!linhas.trim()) return '';
    if (!group.label) return linhas;
    const aberto = grupoAberto(group.key, group.ids);
    return `
      <button onclick="toggleGrupoNav('${group.key}')"
        style="display:flex;align-items:center;width:100%;text-align:left;background:none;border:none;
               cursor:pointer;padding:14px 14px 5px;gap:6px;font-family:inherit;
               border-top:1px solid var(--sb-borda);margin-top:4px;">
        <span style="flex:1;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;
                     color:var(--sb-tx-3)">${group.label}</span>
        <span id="nav-group-chevron-${group.key}"
          style="font-size:9px;color:var(--sb-tx-3);transition:transform .2s;
                 ${aberto ? '' : 'transform:rotate(-90deg)'}">▼</span>
      </button>
      <div id="nav-group-${group.key}"
        style="overflow:hidden;transition:max-height .25s ease;max-height:${aberto ? '800px' : '0px'}">
        ${linhas}
      </div>`;
  }).join('');

  return `
  <div class="app-layout">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-brand" style="padding:18px 14px 14px;">
        <button type="button" class="sb-recolher" id="sb-recolher" onclick="alternarMenuTrilho()"
          aria-expanded="${document.documentElement.classList.contains('sb-trilho') ? 'false' : 'true'}" aria-controls="sidebar"
          title="${document.documentElement.classList.contains('sb-trilho') ? 'Expandir menu' : 'Recolher menu'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>
        </button>
        <div id="sidebar-logos-topo" style="display:flex;align-items:center;justify-content:center;gap:10px;min-height:40px;margin-bottom:10px;flex-wrap:wrap">${_dimaLogosSidebar(window.DimaLogos ? DimaLogos.agora().topo : [])}</div>
        <div class="sb-marca" title="Plataforma Inteligente de Gestão de Projetos"><img src="../assets/marca/icone.svg" alt="" width="30" height="30"><span>Plataforma Inteligente<small>de Gestão de Projetos</small></span></div>
        <div class="sidebar-brand-sub" id="sidebar-brand-sub" style="color:var(--sb-tx-3);">UNESCO · 218BRA2001</div>
      </div>

      <div class="sidebar-lang">
        <button class="lang-btn ${appState.idioma==='pt'?'ativo':''}" onclick="trocarIdioma('pt')">PT</button>
        <button class="lang-btn ${appState.idioma==='en'?'ativo':''}" onclick="trocarIdioma('en')">EN</button>
        <button class="lang-btn ${appState.idioma==='es'?'ativo':''}" onclick="trocarIdioma('es')">ES</button>
      </div>

      <nav class="sidebar-nav">
        ${navHtml}
      </nav>

      <button type="button" class="dg-menu-aprender" onclick="fecharSidebarMobile();window.DimaGuias&&DimaGuias.abrirCentral()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/><path d="M22 9v6"/></svg>
        Aprender a usar
      </button>
      ${window.DimaAutoria ? DimaAutoria.rodapeMenu() : ''}
    </aside>

    <div id="sidebar-overlay" class="sidebar-overlay" onclick="fecharSidebarMobile()"></div>
    <div class="main-content">
      <div class="topbar">
        <button class="mobile-menu-btn" id="mobile-menu-btn" onclick="abrirSidebarMobile()" aria-label="Menu">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <img class="topbar-marca" src="${window.DimaAutoria ? DimaAutoria.marcaUrl : '../assets/marca/icone.svg'}" alt="" width="22" height="22" title="Plataforma Inteligente de Gestão de Projetos">
        <div class="topbar-title">${tituloPagina}</div>
        <div class="topbar-dir" style="display:flex;align-items:center;gap:12px;margin-left:auto">
          <div class="topbar-breadcrumb">
            <span>SEMA/AC</span>
            <span>›</span>
            <span>${tituloPagina}</span>
          </div>
          <!-- GUIAS PASSO A PASSO (js/guias-plataforma.js liga e mostra) -->
          <button type="button" id="topbar-aprender" class="topbar-aprender" hidden title="Aprender a usar: guias passo a passo">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/><path d="M22 9v6"/></svg>
            <span>Aprender</span>
          </button>
          <!-- SINO DE NOTIFICAÇÕES -->
          <div style="position:relative" id="sino-wrap">
            <button id="sino-btn" onclick="toggleSino()"
              style="width:36px;height:36px;border-radius:50%;border:1px solid var(--borda);
                background:var(--branco);cursor:pointer;display:flex;align-items:center;
                justify-content:center;font-size:16px;position:relative;transition:all .15s;"
              onmouseover="this.style.background='var(--cinza-50)'"
              onmouseout="this.style.background='var(--branco)'">
              🔔
              <span id="sino-badge" style="display:none;position:absolute;top:-2px;right:-2px;
                background:#DC2626;color:#fff;font-size:9px;font-weight:700;min-width:16px;height:16px;
                border-radius:99px;display:none;align-items:center;justify-content:center;padding:0 4px;
                font-family:var(--font-mono)">0</span>
            </button>
            <!-- Dropdown de notificações -->
            <div id="sino-dropdown" style="display:none;position:absolute;right:0;top:44px;
              width:360px;background:var(--branco);border:1px solid var(--borda);
              border-radius:var(--raio-lg);box-shadow:0 8px 32px rgba(0,0,0,.12);z-index:1000;overflow:hidden">
              <div style="padding:12px 16px;border-bottom:1px solid var(--borda);display:flex;align-items:center;justify-content:space-between">
                <span style="font-size:13px;font-weight:600;color:var(--cinza-900)">Notificações</span>
                <button onclick="marcarTodasLidas()" style="font-size:11px;color:var(--verde-medio);border:none;background:none;cursor:pointer;font-family:var(--font-sans)">Marcar todas como lidas</button>
              </div>
              <div id="sino-lista" style="max-height:380px;overflow-y:auto">
                <div style="padding:20px;text-align:center;color:var(--cinza-400);font-size:12px">Carregando...</div>
              </div>
            </div>
          </div>
          <!-- USER MENU -->
          <div style="position:relative" id="user-menu-wrap">
            <button id="user-avatar-btn" class="tb-avatar${u?.avatar_url ? ' com-foto' : ''}" onclick="toggleUserMenu()"
              title="${esc(u?.nome_completo || 'Usuário')}" aria-label="Menu da conta: ${esc(u?.nome_completo || 'Usuário')}">
              ${u?.avatar_url
                ? `<img src="${esc(u.avatar_url)}" alt="" decoding="async" onerror="this.remove();this.parentNode&&this.parentNode.classList.remove('com-foto')">${iniciais}`
                : iniciais}
            </button>
            <div id="user-menu-dropdown" style="display:none;position:absolute;right:0;top:62px;
              width:284px;background:#fff;border:1px solid rgba(0,0,0,.12);
              border-radius:12px;box-shadow:0 6px 28px rgba(0,0,0,.16);z-index:1000;overflow:hidden">
              <div style="padding:22px 20px 16px;text-align:center;background:#fafafa;border-bottom:1px solid #efefef">
                <div style="width:60px;height:60px;border-radius:50%;margin:0 auto 10px;
                  background:${u?.avatar_url ? 'transparent' : 'linear-gradient(135deg,#F4D35E,#D4A017)'};
                  color:#1F4E2C;font-size:20px;font-weight:700;
                  display:flex;align-items:center;justify-content:center;
                  box-shadow:0 2px 10px rgba(212,160,23,.3);overflow:hidden">
                  ${u?.avatar_url
                    ? `<img src="${u.avatar_url}" alt="${iniciais}" style="width:100%;height:100%;object-fit:cover" onerror="this.style.display='none'">`
                    : iniciais}
                </div>
                <div style="font-size:15px;font-weight:600;color:#202124">${esc(u?.nome_completo || 'Usuário')}</div>
                <div style="font-size:12px;color:#5f6368;margin-top:3px">${esc(u?.email || '')}</div>
                <div style="margin-top:10px">
                  <span style="display:inline-block;font-size:11px;background:#e8f5e9;color:#2e7d32;
                    padding:3px 12px;border-radius:99px;font-weight:500;border:1px solid #c8e6c9">
                    ${t('perfis', appState.perfil)}
                  </span>
                </div>
              </div>
              <div style="padding:6px 8px">
                <a href="usuarios.html?self=1" onclick="fecharUserMenu()"
                  style="display:flex;align-items:center;gap:12px;padding:10px 14px;
                    border-radius:8px;text-decoration:none;color:#3c4043;font-size:13px;
                    transition:background .12s"
                  onmouseover="this.style.background='#f1f3f4'"
                  onmouseout="this.style.background=''">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#5f6368" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                  </svg>
                  Meu perfil
                </a>
                <button type="button" onclick="fecharUserMenu();window.DimaGuias&&DimaGuias.abrirCentral()"
                  style="display:flex;align-items:center;gap:12px;padding:10px 14px;width:100%;border:none;background:none;
                    border-radius:8px;cursor:pointer;color:#3c4043;font-size:13px;font-family:inherit;text-align:left;
                    transition:background .12s"
                  onmouseover="this.style.background='#f1f3f4'"
                  onmouseout="this.style.background=''">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#5f6368" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/><path d="M22 9v6"/>
                  </svg>
                  Aprender a usar
                </button>
                <label title="Mostra ou esconde os gráficos pequenos ao lado dos números do topo das telas (vale para todas, neste aparelho)"
                  style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:8px;cursor:pointer;color:#3c4043;font-size:13px;transition:background .12s"
                  onmouseover="this.style.background='#f1f3f4'"
                  onmouseout="this.style.background=''">
                  <input type="checkbox" id="um-kpi-graficos" ${_dimaGraficosLigados() ? 'checked' : ''} onchange="dimaGraficosNumeros(this.checked)"
                    style="width:16px;height:16px;margin:0 1px;accent-color:var(--acao-700,#1F4E2C);cursor:pointer;flex:none">
                  Gráficos nos números do topo
                </label>
                <div style="display:flex;align-items:center;gap:12px;padding:10px 14px 4px;color:#3c4043;font-size:13px">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#5f6368" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>
                  </svg>
                  <span id="um-menu-cor-rot">Cor do menu lateral</span>
                </div>
                <div class="sb-cores" role="group" aria-labelledby="um-menu-cor-rot">
                  ${DIMA_MENU_CORES.map(c => `<button type="button" class="sb-cor" data-cor="${c.id}" title="${c.nome}" aria-label="${c.nome}"
                    aria-pressed="${_dimaMenuCor() === c.id}" style="background:${c.amostra}" onclick="dimaMenuCor('${c.id}')"></button>`).join('')}
                </div>
              </div>
              <div style="border-top:1px solid #efefef"></div>
              <div style="padding:6px 8px">
                <button onclick="sair()"
                  style="display:flex;align-items:center;gap:12px;padding:10px 14px;
                    border-radius:8px;width:100%;border:none;background:none;
                    cursor:pointer;color:#3c4043;font-size:13px;font-family:inherit;
                    text-align:left;transition:background .12s"
                  onmouseover="this.style.background='#f1f3f4'"
                  onmouseout="this.style.background=''">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#5f6368" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>
                  </svg>
                  Sair
                </button>
              </div>
            </div>
          </div>
          <button class="btn-sair" onclick="sair()" title="${t('nav','sair')}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>
            </svg>
            <span class="btn-sair-txt">${t('nav','sair')}</span>
          </button>
        </div>
      </div>
      <div class="page-body" id="page-body" style="overflow-x:hidden;min-width:0;width:100%">
  `;
}

function fecharLayout() {
  return `</div></div></div>`;
}

async function trocarIdioma(lang) {
  appState.idioma = lang;
  localStorage.setItem('dima_idioma', lang);
  try { sessionStorage.removeItem('dima_menu_previa'); } catch (e) {}
  window.removeEventListener('pagehide', _dimaGuardarMenu);
  if (appState.usuario) {
    await db.from('usuarios').update({ idioma_pref: lang }).eq('id', appState.usuario.id);
  }
  location.reload();
}

// Logos do topo (Dados do sistema) sobre o menu: versão para fundo escuro, ou clara no menu Claro (js/logos.js).
function _dimaLogosSidebar(topo) {
  if (!window.DimaLogos || !topo || !topo.length) return '';
  const sep = '<div style="width:1px;height:26px;background:var(--sb-borda);flex-shrink:0"></div>';
  return DimaLogos.lista(topo, _dimaMenuCor() === 'claro' ? 'claro' : 'escuro', { altura: 30, estilo: 'max-width:120px' }).join(sep);
}

async function carregarLogosSidebar() {
  document.getElementById('sidebar-previa')?.remove();
  _dimaBarCompleta();
  _dimaAtivarNavLinks();
  try {
    // uma leitura só de configuracoes_sistema: logos e código do projeto (DimaLogos.carregar traz os dois)
    let codigo = null;
    if (window.DimaLogos) {
      const L = await DimaLogos.carregar(db);
      const wrap = document.getElementById('sidebar-logos-topo');
      if (wrap) wrap.innerHTML = _dimaLogosSidebar(L.topo);
      codigo = L.projeto_codigo;
    } else {
      const { data } = await db.from('configuracoes_sistema')
        .select('projeto_codigo').eq('projeto_id', 'default').maybeSingle();
      codigo = data && data.projeto_codigo;
    }
    const sub = document.getElementById('sidebar-brand-sub');
    if (sub && codigo) sub.textContent = codigo;
  } catch(e) { console.error('[sidebar-logos]', e); }
}

async function initPagina(tituloPagina, paginaAtiva, callback) {
  const usuario = await carregarUsuario();
  if (!usuario) { localStorage.setItem('dima_redirect', window.location.href); window.location.href = '../index.html'; return; }
  document.getElementById('app').innerHTML =
    gerarLayout(tituloPagina, paginaAtiva) + `</div></div></div>`;
  carregarLogosSidebar();
  if (callback) await callback();
}

// ── Grupos do nav (Planejamento, Execução, Apoio…) ───────────
function toggleGrupoNav(key) {
  const wrap    = document.getElementById('nav-group-' + key);
  const chevron = document.getElementById('nav-group-chevron-' + key);
  if (!wrap) return;
  const aberto = wrap.style.maxHeight !== '0px';
  wrap.style.maxHeight = aberto ? '0px' : '800px';
  if (chevron) chevron.style.transform = aberto ? 'rotate(-90deg)' : '';
  localStorage.setItem('dima_nav_grupo_' + key, aberto ? '0' : '1');
}

// ── Sub-menu recolhível (ex: Configurações) ───────────────────
function toggleNavGroup(id) {
  const children = document.getElementById(`nav-children-${id}`);
  const chevron  = document.getElementById(`nav-chevron-${id}`);
  if (!children) return;
  const aberto = children.style.maxHeight !== '0px';
  if (aberto) {
    children.style.maxHeight = '0px';
    if (chevron) chevron.style.transform = '';
  } else {
    children.style.maxHeight = '200px';
    if (chevron) chevron.style.transform = 'rotate(90deg)';
  }
}

// ── Menu do usuário (topbar) ──────────────────────────────────
let _userMenuAberto = false;

function toggleUserMenu() {
  _userMenuAberto ? fecharUserMenu() : _abrirUserMenu();
}
function _abrirUserMenu() {
  _userMenuAberto = true;
  const d = document.getElementById('user-menu-dropdown');
  if (d) d.style.display = 'block';
}
function fecharUserMenu() {
  _userMenuAberto = false;
  const d = document.getElementById('user-menu-dropdown');
  if (d) d.style.display = 'none';
}

// Gráficos pequenos ao lado dos números do topo (js/kpi-graficos.js): preferência do aparelho.
// A caixa vale para todas as telas; na tela atual os números são redesenhados na hora.
function _dimaGraficosLigados() { try { return localStorage.getItem('dima_kpi_graficos') !== '0'; } catch (e) { return true; } }
function dimaGraficosNumeros(on) {
  if (window.KpiG) KpiG.definir(on);
  else { try { localStorage.setItem('dima_kpi_graficos', on ? '1' : '0'); } catch (e) {} }
  if (typeof toast === 'function') toast(on ? 'Gráficos nos números ligados.' : 'Gráficos nos números desligados.', 'info');
}

// ── SINO DE NOTIFICAÇÕES ──────────────────────────────────────
let sinoAberto = false;
let notifCache = [];

// Uma vez por página: algumas telas também chamam iniciarSino() (o sino carregava duas vezes e o clique fora era ouvido em dobro)
let _sinoIniciado = false, _sinoTentativas = 0;
async function iniciarSino() {
  if (_sinoIniciado) return;
  // ainda sem usuário: tenta de novo por até 10 s (página sem login nunca terá)
  if (!appState?.usuario?.id) { if (++_sinoTentativas < 20) setTimeout(iniciarSino, 500); return; }
  _sinoIniciado = true;
  await carregarNotificacoes();
  // Fechar ao clicar fora
  document.addEventListener('click', e => {
    if (sinoAberto && !document.getElementById('sino-wrap')?.contains(e.target)) {
      fecharSino();
    }
    if (_userMenuAberto && !document.getElementById('user-menu-wrap')?.contains(e.target)) {
      fecharUserMenu();
    }
  });
}

async function carregarNotificacoes() {
  if (!appState?.usuario?.id) return;
  const { data } = await db.from('notificacoes')
    .select('*')
    .eq('usuario_id', appState.usuario.id)
    .eq('lida', false)
    .order('criado_em', { ascending: false })
    .limit(20);

  const todas = data || [];

  // Verificar status atual das entidades para detectar notificações
  // já atendidas (por este ou outro usuário)
  const prodAvalIds = todas.filter(n => n.tipo === 'produto_para_avaliar'    && n.entidade_id).map(n => n.entidade_id);
  const prodPagIds  = todas.filter(n => n.tipo === 'produto_aguarda_pagamento' && n.entidade_id).map(n => n.entidade_id);
  const viagIds     = todas.filter(n => n.tipo === 'viagem_solicitada'        && n.entidade_id).map(n => n.entidade_id);
  const tdrIds      = todas.filter(n => n.tipo === 'tdr_para_revisar'         && n.entidade_id).map(n => n.entidade_id);
  // Tarefas: as notificações "acionáveis" (atribuição/prazo) deixam de valer
  // quando a tarefa é concluída/cancelada/inativada (por este ou outro usuário).
  const TIPOS_TAREFA_ACAO = ['tarefa_atribuida', 'tarefa_prazo', 'tarefa_subtarefa', 'tarefa_observador', 'tarefa_revisao', 'tarefa_devolvida', 'tarefa_reaberta'];
  const tarIds      = todas.filter(n => TIPOS_TAREFA_ACAO.includes(n.tipo) && n.entidade_id).map(n => n.entidade_id);

  // IDs únicos de contratos_produtos a consultar
  const cpIds = [...new Set([...prodAvalIds, ...prodPagIds])];

  const statusProd = {}, statusViag = {}, statusTdr = {}, statusTar = {};
  await Promise.all([
    cpIds.length    && db.from('contratos_produtos').select('id,situacao').in('id', cpIds)
      .then(({ data: d }) => (d || []).forEach(p => statusProd[p.id] = p.situacao)),
    viagIds.length  && db.from('viagem_protocolos').select('id,situacao').in('id', viagIds)
      .then(({ data: d }) => (d || []).forEach(v => statusViag[v.id] = v.situacao)),
    tdrIds.length   && db.from('tdrs').select('id,status').in('id', tdrIds)
      .then(({ data: d }) => (d || []).forEach(t => statusTdr[t.id] = t.status)),
    tarIds.length   && db.from('tarefas').select('id,status,ativo').in('id', tarIds)
      .then(({ data: d }) => (d || []).forEach(t => statusTar[t.id] = t)),
  ].filter(Boolean));

  // Identificar notificações cujo item já foi atendido
  const jaAtendidas = [];
  todas.forEach(n => {
    if (n.tipo === 'produto_para_avaliar' && n.entidade_id) {
      const sit = statusProd[n.entidade_id];
      // Órfão (registro deletado) ou produto não está mais em análise
      if (!sit || sit !== 'em_analise') jaAtendidas.push(n.id);
    } else if (n.tipo === 'produto_aguarda_pagamento' && n.entidade_id) {
      const sit = statusProd[n.entidade_id];
      // Órfão (registro deletado/substituído) ou já pago
      if (!sit || sit === 'pago') jaAtendidas.push(n.id);
    } else if (n.tipo === 'viagem_solicitada' && n.entidade_id) {
      const sit = statusViag[n.entidade_id];
      if (sit && sit !== 'solicitado') jaAtendidas.push(n.id);
    } else if (n.tipo === 'tdr_para_revisar' && n.entidade_id) {
      const sit = statusTdr[n.entidade_id];
      const pendentes = ['rascunho','revisao_interna','enviado_unesco','retorno_unesco','submetido'];
      if (sit && !pendentes.includes(sit)) jaAtendidas.push(n.id);
    } else if (TIPOS_TAREFA_ACAO.includes(n.tipo) && n.entidade_id) {
      const t = statusTar[n.entidade_id];
      // Órfã (apagada/sem acesso) ou já encerrada → não é mais acionável
      if (!t || t.ativo === false || t.status === 'concluida' || t.status === 'cancelada') jaAtendidas.push(n.id);
      // pedido de aprovação: vale só enquanto a tarefa está em revisão
      else if (n.tipo === 'tarefa_revisao' && t.status !== 'em_revisao') jaAtendidas.push(n.id);
    }
  });

  // Auto-marcar como lida as que já foram atendidas
  if (jaAtendidas.length) {
    db.from('notificacoes')
      .update({ lida: true, lida_em: new Date().toISOString() })
      .in('id', jaAtendidas)
      .then(() => {}).catch(() => {});
  }

  notifCache = todas.filter(n => !jaAtendidas.includes(n.id));
  renderBadge();
}

function renderBadge() {
  const badge = document.getElementById('sino-badge');
  if (!badge) return;
  const total = notifCache.length;
  if (total > 0) {
    badge.style.display = 'flex';
    badge.textContent = total > 9 ? '9+' : total;
  } else {
    badge.style.display = 'none';
  }
}

function toggleSino() {
  sinoAberto ? fecharSino() : abrirSino();
}

async function abrirSino() {
  sinoAberto = true;
  const dropdown = document.getElementById('sino-dropdown');
  if (dropdown) dropdown.style.display = 'block';
  await carregarNotificacoes();
  renderListaNotif();
}

function fecharSino() {
  sinoAberto = false;
  const dropdown = document.getElementById('sino-dropdown');
  if (dropdown) dropdown.style.display = 'none';
}

function renderListaNotif() {
  const lista = document.getElementById('sino-lista');
  if (!lista) return;

  if (!notifCache.length) {
    lista.innerHTML = `<div style="padding:24px;text-align:center;color:var(--cinza-400);font-size:12px">
      ✓ Nenhuma notificação pendente
    </div>`;
    return;
  }

  const icones = {
    produto_para_avaliar: '📋',
    produto_aprovado:     '✅',
    produto_devolvido:    '↩',
    tdr_para_revisar:     '📄',
    viagem_solicitada:    '✈️',
    viagem_aprovada:      '✅',
    viagem_prestacao:     '🧾',
    tarefa_atribuida:     '📌',
    tarefa_prazo:         '⏰',
    tarefa_concluida:     '✅',
    tarefa_subtarefa:     '☑️',
    tarefa_observador:    '👁',
    tarefa_comentario:    '💬',
    tarefa_revisao:       '🔎',
    tarefa_devolvida:     '↩',
    tarefa_reaberta:      '🔄',
  };

  lista.innerHTML = notifCache.map(n => {
    const needsAction = (n.tipo === 'produto_para_avaliar' || n.tipo === 'produto_devolvido') && !n.lida;
    const badgeBg  = n.tipo === 'produto_devolvido' ? '#FEF2F2' : '#FEF3C7';
    const badgeCor = n.tipo === 'produto_devolvido' ? '#DC2626'  : '#92400E';
    const badgeTxt = n.tipo === 'produto_devolvido' ? 'Corrigir' : 'Aguarda ação';
    const badgePendente = needsAction
      ? `<span style="font-size:9px;background:${badgeBg};color:${badgeCor};padding:1px 6px;border-radius:99px;font-weight:700;margin-left:4px">${badgeTxt}</span>`
      : '';
    const rowBg = n.lida ? 'var(--branco)' : (n.tipo === 'produto_devolvido' ? '#FFF5F5' : '#F0FDF4');
    return `
    <div onclick="clicarNotif('${n.id}','${n.link||''}','${n.entidade_id||''}')"
      style="padding:12px 16px;border-bottom:1px solid var(--borda);cursor:pointer;
        background:${rowBg};transition:background .1s"
      onmouseover="this.style.background='var(--cinza-50)'"
      onmouseout="this.style.background='${n.lida?'var(--branco)':'#F0FDF4'}'">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <span style="font-size:18px;flex-shrink:0">${icones[n.tipo]||'🔔'}</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;font-weight:600;color:var(--cinza-900);margin-bottom:2px">
            ${esc(n.titulo||'')}${badgePendente}
          </div>
          <div style="font-size:11px;color:var(--cinza-600);line-height:1.4">${esc(n.mensagem||'')}</div>
          <div style="font-size:10px;color:var(--cinza-400);margin-top:4px">
            ${n.criado_em ? new Date(n.criado_em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : ''}
            ${n.tipo === 'produto_para_avaliar' ? '<span style="color:#1E40AF;margin-left:6px">→ Clique para avaliar</span>' : ''}
          </div>
        </div>
        ${!n.lida ? '<div style="width:7px;height:7px;background:#059669;border-radius:50%;flex-shrink:0;margin-top:4px"></div>' : ''}
      </div>
    </div>`}).join('');
}

async function clicarNotif(id, link, entidadeId) {
  fecharSino();

  // Se for notificação de produto para avaliar: navegar com params, NÃO marcar lida ainda
  if(link && link.includes('produtos.html') && entidadeId){
    window.location.href = `${link}?entrega=${entidadeId}&notif=${id}`;
    return;
  }

  // Para outros tipos: marcar como lida e navegar normalmente
  await db.from('notificacoes').update({ lida: true, lida_em: new Date().toISOString() }).eq('id', id);
  notifCache = notifCache.filter(n => n.id !== id);
  renderBadge();
  if (link) window.location.href = link;
}

async function marcarTodasLidas() {
  await db.rpc('marcar_notificacoes_lidas');
  notifCache = [];
  renderBadge();
  renderListaNotif();
}

// Iniciar sino após carregar a página
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(iniciarSino, 500);
});

// ── SIDEBAR MOBILE ────────────────────────────────────────────
function abrirSidebarMobile() {
  document.getElementById('sidebar')?.classList.add('aberta');
  document.getElementById('sidebar-overlay')?.classList.add('ativo');
  document.body.style.overflow = 'hidden';
}

function fecharSidebarMobile() {
  document.getElementById('sidebar')?.classList.remove('aberta');
  document.getElementById('sidebar-overlay')?.classList.remove('ativo');
  document.body.style.overflow = '';
}
