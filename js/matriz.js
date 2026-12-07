// Código da página pages/matriz.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
// ── Dados globais ─────────────────────────────────────────────
let matrizItens = [], progresso = [], odsRefs = [], kmRefs = [], resultadosRef = [], pendPorItem = {};
let indAtual = null;
let filtroSit = '', abaAtual = 'matriz';
const resFechados = new Set();

// ── Ícones (SVG, sem emoji) ───────────────────────────────────
const MZ_IC = {
  check:'<path d="M20 6 9 17l-5-5"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  alerta:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  alvo:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  grafico:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  mais:'<path d="M12 5v14M5 12h14"/>',
  baixar:'<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  lapis:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  globo:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  folha:'<path d="M5 21c0-9 5-15 15-16-1 10-7 15-15 16z"/><path d="M5 21 14 12"/>',
  salvar:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
};
function mzIc(n, cls) { return '<svg class="mz-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (MZ_IC[n] || '') + '</svg>'; }
document.querySelectorAll('i[data-ic]').forEach(e => { e.outerHTML = mzIc(e.dataset.ic); });

// Situação do indicador (sem prazo por indicador, não há "atrasado": nada fica vermelho)
const SIT = {
  ating: { rot:'Atingida',      cor:'--mz-ating', pill:'mz-p-ok', ic:'check' },
  and:   { rot:'Em andamento',  cor:'--mz-and',   pill:'mz-p-in', ic:'grafico' },
  sem:   { rot:'Sem registro',  cor:'--mz-sem',   pill:'mz-p-ne', ic:'relogio' },
  qual:  { rot:'Qualitativa',   cor:'--mz-qual',  pill:'mz-p-ia', ic:'info' },
};
const COR_RES = { 1:'--mz-r1', 2:'--mz-r2', 3:'--mz-r3' };
const ODS_COR = {1:'#E5243B',2:'#DDA63A',3:'#4C9F38',4:'#C5192D',5:'#FF3A21',6:'#26BDE2',7:'#FCC30B',8:'#A21942',9:'#FD6925',10:'#DD1367',11:'#FD9D24',12:'#BF8B2E',13:'#3F7E44',14:'#0A97D9',15:'#56C02B',16:'#00689D',17:'#19486A',18:'#7B3110'}; // 18 = ODS voluntário do Brasil (cor do ícone oficial, = ods_refs)
const num = v => parseFloat(v || 0);
const fmtN = v => num(v).toLocaleString('pt-BR');

(async () => {
  const usuario = await carregarUsuario();
  if (!usuario) { window.location.href = '../index.html'; return; }
  const podeEditar = PODE.editarAtividade() || PODE.aprovarProduto();

  document.getElementById('app').innerHTML =
    gerarLayout('Matriz de Resultados', 'matriz') + `
    <div class="fade-in mz-pagina">
      <div class="mz-kpis" id="stats-row"></div>
      <div class="mz-tabs" role="tablist" aria-label="Visões da Matriz">
        <button type="button" class="mz-tab" role="tab" data-aba="matriz" aria-selected="true">${mzIc('alvo','p')}Matriz <span class="n" id="n-mz"></span></button>
        <button type="button" class="mz-tab" role="tab" data-aba="ods" aria-selected="false">${mzIc('globo','p')}ODS <span class="n" id="n-ods"></span></button>
        <button type="button" class="mz-tab" role="tab" data-aba="km" aria-selected="false">${mzIc('folha','p')}Kunming-Montreal <span class="n" id="n-km"></span></button>
      </div>

      <div class="mz-painel" id="tc-matriz" role="tabpanel">
        <div class="mz-filtros" role="group" aria-label="Filtros">
          <label class="mz-busca">${mzIc('busca','p')}<input type="search" id="busca-ind" placeholder="Indicador, produto ou código" aria-label="Buscar indicador" oninput="renderMatriz()"></label>
          <div class="mz-seg" id="seg-sit" role="group" aria-label="Situação"></div>
          <span class="mz-cont" id="cont" aria-live="polite"></span>
          <button type="button" class="mz-btn" onclick="exportarCSV()">${mzIc('baixar','p')}Exportar CSV</button>
          ${podeEditar ? `<button type="button" class="mz-btn pri" onclick="abrirModalNovoInd()">${mzIc('mais','p')}Indicador</button>` : ''}
        </div>
        <div class="mz-leg"><span><i style="background:var(--mz-ating)"></i>Confirmado</span><span><i class="pd"></i>Pendente de confirmação</span><span>Progresso médio com teto de 100% por indicador</span></div>
        <div id="conteudo-matriz" style="display:flex;flex-direction:column;gap:12px"></div>
      </div>

      <div class="mz-painel" id="tc-ods" role="tabpanel" hidden>
        <p class="mz-nota" id="ods-info-txt"></p>
        <div class="mz-odsg" id="ods-grid"></div>
      </div>

      <div class="mz-painel" id="tc-km" role="tabpanel" hidden>
        <p class="mz-nota" id="km-info-txt"></p>
        <div class="mz-kml" id="km-lista"></div>
      </div>
    </div>` + `</div></div></div>`;

  carregarLogosSidebar();
  seletorTema();
  document.querySelector('.mz-tabs').addEventListener('click', ev => {
    const b = ev.target.closest('[data-aba]'); if (b) mudarAba(b.dataset.aba);
  });
  document.getElementById('seg-sit').addEventListener('click', ev => {
    const b = ev.target.closest('[data-sit]'); if (!b) return;
    filtroSit = b.dataset.sit; renderSeg(); renderMatriz();
  });
  await carregar();
  // vindo da Auditoria: ?indicador=<id> abre o indicador
  const qInd = new URLSearchParams(location.search).get('indicador');
  if (qInd && /^[0-9a-f-]{36}$/i.test(qInd) && matrizItens.some(x => x.id === qInd)) abrirIndicador(qInd);
  // vindo da Visão Geral: ?ods=<n> ou ?km=<n> abre a aba e o destaque
  const qs = new URLSearchParams(location.search), qOds = qs.get('ods'), qKm = qs.get('km');
  if (qOds && /^\d{1,2}$/.test(qOds)) { mudarAba('ods'); abrirRefODS(qOds); }
  else if (qKm && /^\d{1,2}$/.test(qKm)) { mudarAba('km'); abrirRefKM(qKm); }
})();

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico e das demais guias (componente .dgm-tema)
function seletorTema() {
  const tb = document.querySelector('.topbar'); if (!tb || tb.querySelector('.dgm-tema') || typeof DiagTema === 'undefined') return;
  const d = document.createElement('div');
  d.className = 'dgm-tema'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML = [['claro','sol','Claro'],['escuro','lua','Escuro']].map(x =>
    `<button type="button" data-tema="${x[0]}" aria-pressed="${DiagTema.atual()===x[0]}">${mzIc(x[1])}${x[2]}</button>`).join('');
  const bc = tb.querySelector('.topbar-breadcrumb');
  if (bc) bc.parentNode.insertBefore(d, bc); else tb.appendChild(d);
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tema]'); if (!b) return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });
}

// ── Carregar dados ────────────────────────────────────────────
async function carregar() {
  try {
    const [rItens, rProg, rOds, rKm, rRes, rPend] = await Promise.all([
      db.from('matriz_itens').select('*').eq('ativo', true).order('ordem'),
      db.from('vw_matriz_progresso').select('*'),
      db.from('ods_refs').select('*'),
      db.from('metas_km_refs').select('*'),
      db.from('resultados').select('codigo,nome_pt,nome_en,nome_es'),
      // pendente que já conta na barra (entrega aprovada) = aguardando confirmação
      db.from('vw_matriz_contribuicoes').select('matriz_item_id').eq('status', 'pendente').eq('entrega_situacao', 'aprovada'),
    ]);
    [['matriz_itens', rItens], ['vw_matriz_progresso', rProg], ['ods_refs', rOds], ['metas_km_refs', rKm], ['resultados', rRes], ['vw_matriz_contribuicoes', rPend]]
      .forEach(([n, r]) => { if (r.error) console.warn('[matriz] ' + n + ':', r.error.message); });

    matrizItens = rItens.data || [];
    progresso = rProg.data || [];
    odsRefs = (rOds.data || []).sort((a, b) => parseInt(a.numero, 10) - parseInt(b.numero, 10));
    kmRefs = (rKm.data || []).sort((a, b) => parseInt(a.numero, 10) - parseInt(b.numero, 10));
    resultadosRef = rRes.data || [];
    pendPorItem = {};
    (rPend.data || []).forEach(c => { pendPorItem[c.matriz_item_id] = (pendPorItem[c.matriz_item_id] || 0) + 1; });
    prepararItens();

    renderStats();
    renderSeg();
    renderMatriz();
    renderODS();
    renderKM();
  } catch (e) {
    console.error('[matriz] erro geral:', e);
    document.getElementById('conteudo-matriz').innerHTML = '<div class="mz-vazio">Erro ao carregar a Matriz. Recarregue a página.</div>';
  }
}

// Código do indicador = produto · posição dentro do produto (pela ordem); título do grupo = o mais comum do produto
let tituloProduto = {};
function prepararItens() {
  const pos = {}, titulos = {};
  matrizItens.forEach(i => {
    pos[i.produto_codigo] = (pos[i.produto_codigo] || 0) + 1;
    i._cod = (i.produto_codigo || '?') + '·' + pos[i.produto_codigo];
    const t = (titulos[i.produto_codigo] = titulos[i.produto_codigo] || {});
    t[i.produto_titulo || ''] = (t[i.produto_titulo || ''] || 0) + 1;
  });
  tituloProduto = {};
  Object.keys(titulos).forEach(cod => {
    tituloProduto[cod] = Object.entries(titulos[cod]).sort((a, b) => b[1] - a[1])[0][0];
  });
}

// ── Helpers ───────────────────────────────────────────────────
function getProgresso(id) {
  return progresso.find(p => p.id === id) || { realizado_confirmado: 0, realizado_pendente: 0 };
}
function calcPct(item) {
  const p = getProgresso(item.id), meta = num(item.meta_numerica);
  if (!meta) return { real: null, conf: 0, pend: 0 };
  const real = Math.round(num(p.realizado_confirmado) / meta * 100);
  const conf = Math.min(real, 100);
  const pend = Math.round(Math.min(num(p.realizado_pendente) / meta * 100, 100 - conf));
  return { real, conf, pend };
}
function sitItem(item) {
  if (!num(item.meta_numerica)) return 'qual';
  const p = getProgresso(item.id);
  if (calcPct(item).real >= 100) return 'ating';
  return (num(p.realizado_confirmado) > 0 || num(p.realizado_pendente) > 0) ? 'and' : 'sem';
}
function mediaConf(itens) {
  const c = itens.filter(i => num(i.meta_numerica) > 0);
  return c.length ? Math.round(c.reduce((s, i) => s + calcPct(i).conf, 0) / c.length) : 0;
}
function pillSit(s) { const S = SIT[s]; return `<span class="mz-pill ${S.pill}">${mzIc(S.ic,'p')}${S.rot}</span>`; }
function nomeResultado(r) {
  const x = resultadosRef.find(z => z.codigo === 'R' + r);
  if (!x) return 'Resultado ' + r;
  const l = appState.idioma || 'pt';
  return (l === 'en' && x.nome_en) || (l === 'es' && x.nome_es) || x.nome_pt || ('Resultado ' + r);
}
function odsRef(n) { return odsRefs.find(o => String(o.numero) === String(n)); }
function odsCor(n) { const o = odsRef(n); return (o && o.cor) || ODS_COR[parseInt(n, 10)] || '#1F4E2C'; }
function odsDescricao(o) {
  const l = appState.idioma || 'pt';
  return (l === 'en' && o.descricao_en) || (l === 'es' && o.descricao_es) || o.descricao || '';
}
function odsTitulo(o) {
  const l = appState.idioma || 'pt';
  return (l === 'en' && o.titulo_en) || (l === 'es' && o.titulo_es) || o.titulo || '';
}
const temOds = (i, n) => (i.ods || []).some(x => String(parseInt(x, 10)) === String(parseInt(n, 10)));
const temKm = (i, n) => (i.metas_km || []).some(x => String(x) === String(n));
function chipsRef(i) {
  return (i.ods || []).map(o => `<span class="mz-ods" style="--c:${odsCor(o)}">ODS ${esc(o)}</span>`).join('')
    + (i.metas_km || []).map(k => `<span class="mz-km">KM ${esc(k)}</span>`).join('');
}
function barra(i, grande) {
  const meta = num(i.meta_numerica), p = getProgresso(i.id), { conf, pend } = calcPct(i);
  return `<div class="mz-bar"><div class="mz-tr"${grande ? ' style="height:10px"' : ''}><i class="cf" style="width:${conf}%"></i>${pend ? `<i class="pd" style="width:${pend}%"></i>` : ''}</div>
    <div class="nm"><span><b>${fmtN(p.realizado_confirmado)}</b> / ${fmtN(meta)} ${esc(i.unidade || '')}</span>${num(p.realizado_pendente) > 0 ? `<span>+ ${fmtN(p.realizado_pendente)} pendente</span>` : ''}</div></div>`;
}

// ── Números do topo ───────────────────────────────────────────
function renderStats() {
  const total = matrizItens.length;
  const comMeta = matrizItens.filter(i => num(i.meta_numerica) > 0);
  const ating = comMeta.filter(i => sitItem(i) === 'ating').length;
  const media = mediaConf(matrizItens);
  const pend = Object.values(pendPorItem).reduce((s, n) => s + n, 0);
  const kpi = (ic, l, v, s, m) => `<div class="mz-kpi"><div class="mz-kpi-l">${mzIc(ic)}${l}</div><div class="mz-kpi-v">${v}</div>${m || ''}<div class="mz-kpi-s">${s}</div></div>`;
  document.getElementById('stats-row').innerHTML =
      kpi('alvo', 'Indicadores', total, `${comMeta.length} com meta numérica · ${total - comMeta.length} qualitativo${total - comMeta.length === 1 ? '' : 's'}`)
    + kpi('check', 'Metas atingidas', `${ating} <small>de ${comMeta.length}</small>`, 'confirmado ≥ 100% da meta',
        `<div class="mz-meter"><i style="width:${comMeta.length ? ating / comMeta.length * 100 : 0}%;background:var(--mz-ating)"></i></div>`)
    + kpi('grafico', 'Progresso médio', media + '%', 'confirmado, teto de 100% por indicador',
        `<div class="mz-meter"><i style="width:${media}%;background:var(--mz-and)"></i></div>`)
    + kpi('relogio', 'Aguardando confirmação', pend, pend === 1 ? 'contribuição pendente' : 'contribuições pendentes');
  document.getElementById('n-mz').textContent = total;
  if (window.KpiG) { const g = mzGraficos(comMeta, media); const K = ['ind', 'ating', 'media', 'pend'];
    KpiG.aplicar(document.getElementById('stats-row'), g, c => K[[...c.parentNode.children].indexOf(c)]); }
}

// Mini gráfico de cada número do topo (js/kpi-graficos.js) + frase de leitura
window.KpiG && KpiG.redesenho(() => renderStats());
function mzGraficos(comMeta, media) {
  const G = KpiG, out = {};
  // Indicadores: situação de cada um (mesma regra de sitItem)
  const cnt = {}; matrizItens.forEach(i => { const s = sitItem(i); cnt[s] = (cnt[s] || 0) + 1; });
  out.ind = G.bloco(G.faixa(Object.keys(SIT).map(s => ({ v: cnt[s] || 0, cor: `var(${SIT[s].cor})`, dica: `${SIT[s].rot}: ${cnt[s] || 0}` })),
    ['atingida', 'qualitativa']), cnt.sem ? `<b>${cnt.sem}</b> sem registro` : 'todos com registro', cnt.sem ? 'alerta' : '');
  // Metas atingidas: % atingido em cada resultado
  const res = [...new Set(comMeta.map(i => i.resultado).filter(v => v != null))].sort((a, b) => a - b);
  const por = res.map(r => { const l = comMeta.filter(i => i.resultado === r), a = l.filter(i => sitItem(i) === 'ating').length;
    return { r: 'R' + r, v: G.pct(a, l.length), vTxt: G.pct(a, l.length) + '%', cor: `var(--mz-r${r}, var(--mz-ating))`, dica: `R${r}: ${a} de ${l.length} metas atingidas` }; });
  const pior = por.reduce((a, b) => (!a || b.v < a.v) ? b : a, null);
  out.ating = G.bloco(G.barras(por.length ? por : [{ r: '—', v: 0 }], { max: 100 }), pior ? `mais atrás: <b>${pior.r}</b>` : 'sem metas numéricas');
  // Progresso médio: como os indicadores se distribuem por faixa de avanço
  const cs = comMeta.map(i => calcPct(i).conf);
  const fx = [['0%', x => x <= 0], ['<50%', x => x > 0 && x < 50], ['<100%', x => x >= 50 && x < 100], ['100%', x => x >= 100]];
  const nBaixo = cs.filter(x => x < 50).length;
  out.media = G.bloco(G.barras(fx.map(([r, f], i) => { const v = cs.filter(f).length;
      return { r, v, cor: i === 3 ? 'var(--mz-ating)' : i === 0 ? 'var(--mz-sem)' : 'var(--mz-and)', fraco: i === 1, dica: `Avanço confirmado ${r}: ${v} indicador${v !== 1 ? 'es' : ''}` }; })),
    comMeta.length ? `<b>${nBaixo}</b> abaixo de 50%` : 'sem metas numéricas', nBaixo ? 'alerta' : '');
  // Aguardando confirmação: quanto o progresso médio sobe se as pendentes forem confirmadas
  // só os indicadores que têm contribuição pendente de entrega aprovada (o mesmo que o número conta)
  const comPend = comMeta.length ? Math.round(comMeta.reduce((s, i) => { const c = calcPct(i); return s + (pendPorItem[i.id] ? Math.min(100, c.conf + (c.pend || 0)) : c.conf); }, 0) / comMeta.length) : 0;
  out.pend = G.bloco(G.bala(media, comPend, { cor: 'var(--mz-and)', legenda: ['hoje ' + media + '%', 'confirmando ' + comPend + '%'], dica: `Progresso médio hoje ${media}%; com as pendentes confirmadas, ${comPend}%` }),
    comPend > media ? `confirmar sobe <b>+${comPend - media} pontos</b>` : 'nada a ganhar confirmando');
  return out;
}

function renderSeg() {
  const cnt = {}; matrizItens.forEach(i => { const s = sitItem(i); cnt[s] = (cnt[s] || 0) + 1; });
  const pend = matrizItens.filter(i => pendPorItem[i.id]).length;
  const ops = [['', 'Todos', matrizItens.length]].concat(Object.keys(SIT).map(s => [s, SIT[s].rot, cnt[s] || 0]));
  if (pend) ops.push(['pend', 'Aguarda confirmação', pend]);
  document.getElementById('seg-sit').innerHTML = ops.map(([k, r, n]) =>
    `<button type="button" data-sit="${k}" aria-pressed="${filtroSit === k}">${SIT[k] ? `<span class="dt" style="--c:var(${SIT[k].cor})"></span>` : ''}${r} <span class="mono">${n}</span></button>`).join('');
}

// ── Abas ──────────────────────────────────────────────────────
function mudarAba(aba) {
  abaAtual = aba;
  document.querySelectorAll('.mz-tab[data-aba]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.aba === aba)));
  ['matriz', 'ods', 'km'].forEach(a => { document.getElementById('tc-' + a).hidden = a !== aba; });
}

// ── MATRIZ ────────────────────────────────────────────────────
function renderMatriz() {
  const el = document.getElementById('conteudo-matriz');
  if (!matrizItens.length) { el.innerHTML = '<div class="mz-vazio">Nenhum indicador cadastrado.</div>'; document.getElementById('cont').textContent = ''; return; }
  const busca = (document.getElementById('busca-ind')?.value || '').toLowerCase();
  const vis = matrizItens.filter(i => {
    if (filtroSit === 'pend') { if (!pendPorItem[i.id]) return false; }
    else if (filtroSit && sitItem(i) !== filtroSit) return false;
    if (!busca) return true;
    return [i.indicador, i.produto_titulo, i.produto_codigo, i._cod, i.meta_descricao].some(t => (t || '').toLowerCase().includes(busca));
  });
  document.getElementById('cont').textContent = vis.length + ' de ' + matrizItens.length + ' indicadores';
  const resultados = [...new Set(matrizItens.map(i => i.resultado))].sort((a, b) => a - b);

  el.innerHTML = resultados.map(r => {
    const ir = vis.filter(i => i.resultado === r);
    if (!ir.length) return '';
    const todosR = matrizItens.filter(i => i.resultado === r);
    const mR = mediaConf(todosR);
    const cnt = {}; todosR.forEach(i => { const s = sitItem(i); cnt[s] = (cnt[s] || 0) + 1; });
    const resumo = Object.keys(SIT).filter(s => cnt[s]).map(s => cnt[s] + ' ' + SIT[s].rot.toLowerCase()).join(' · ');
    const aberto = !resFechados.has(r);
    const produtos = [...new Set(ir.map(i => i.produto_codigo))];
    return `<div class="mz-res" style="--c:var(${COR_RES[r] || '--mz-sem'})">
      <button type="button" class="mz-res-h" aria-expanded="${aberto}" onclick="toggleResultado(${r})">
        <span class="mz-res-c">R${r}</span>
        <span class="mz-res-n">${esc(nomeResultado(r))}<small>${resumo}</small></span>
        <span class="mz-res-r"><span class="mz-mini"><i style="width:${mR}%"></i></span><span class="mz-pct">${mR}%</span>${mzIc('chev','chev')}</span>
      </button>
      <div${aberto ? '' : ' hidden'}>
        ${produtos.map(cod => {
          const ip = ir.filter(i => i.produto_codigo === cod);
          const nTot = matrizItens.filter(i => i.produto_codigo === cod).length;
          return `<div class="mz-prod-h"><span class="mz-cod">${esc(cod)}</span><span class="t">${esc(tituloProduto[cod] || cod)}</span><span class="s">${nTot} indicador${nTot === 1 ? '' : 'es'}</span></div>`
            + ip.map(renderIndCard).join('');
        }).join('')}
      </div>
    </div>`;
  }).join('') || '<div class="mz-vazio">Nenhum indicador com esse filtro.</div>';
}

function toggleResultado(r) {
  if (resFechados.has(r)) resFechados.delete(r); else resFechados.add(r);
  renderMatriz();
}

function renderIndCard(i) {
  const s = sitItem(i), S = SIT[s], { real } = calcPct(i);
  const outroTitulo = (i.produto_titulo || '') !== (tituloProduto[i.produto_codigo] || '');
  const bar = num(i.meta_numerica) ? barra(i) : `<div class="mz-bar q">Meta qualitativa, sem valor numérico</div>`;
  return `<div class="mz-ind" role="button" tabindex="0" onclick="abrirIndicador('${i.id}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();abrirIndicador('${i.id}')}">
    <span class="ic-c">${esc(i._cod)}</span>
    <div style="min-width:0">
      <div class="tx">${esc(i.indicador || '—')}</div>
      <div class="mt">Meta: ${esc(i.meta_descricao || '—')}${outroTitulo && i.produto_titulo ? ' · Produto: ' + esc(i.produto_titulo) : ''}</div>
      <div class="mz-rf">${chipsRef(i)}</div>
    </div>
    ${bar}
    <div class="mz-st" style="--c:var(${S.cor})"><span class="mz-pct">${real == null ? '—' : real + '%'}</span>${pillSit(s)}${pendPorItem[i.id] ? `<span class="mz-pill mz-p-al">${mzIc('relogio','p')}${pendPorItem[i.id]} a confirmar</span>` : ''}</div>
  </div>`;
}

// ── ODS ───────────────────────────────────────────────────────
// Destaque = ODS com indicador no cadastro (não a marcação fixa de ods_refs)
function odsImgFalhou(img) {
  // sem imagem do ODS no idioma (assets/sdg[/pt]/sdg-N.jpg, ver odsImgSrc em config.js): número + nome
  const wrap = img.parentNode, o = odsRef(wrap.dataset.n);
  wrap.classList.add('sem-img');
  wrap.innerHTML = `<b>${esc(wrap.dataset.n)}</b>${o ? `<small>${esc(odsTitulo(o))}</small>` : ''}`;
}
function renderODS() {
  const el = document.getElementById('ods-grid'); if (!el) return;
  if (!odsRefs.length) { el.innerHTML = '<div class="mz-vazio">Referências de ODS não encontradas.</div>'; return; }
  const comInd = odsRefs.filter(o => matrizItens.some(i => temOds(i, o.numero))).length;
  document.getElementById('n-ods').textContent = comInd;
  document.getElementById('ods-info-txt').innerHTML = `<b>${comInd} ODS</b> têm indicador neste projeto. Os demais aparecem esmaecidos, para referência.`;
  el.innerHTML = odsRefs.map(o => {
    const n = parseInt(o.numero, 10), cnt = matrizItens.filter(i => temOds(i, o.numero)).length;
    return `<button type="button" class="mz-odsc${cnt ? '' : ' fora'}" style="--c:${odsCor(o.numero)}" onclick="abrirRefODS('${esc(o.numero)}', this)">
      <span class="img" data-n="${n}"><img src="${odsImgSrc(n)}" alt="ODS ${n}" onerror="odsImgFalhou(this)"></span>
      <span class="b"><span>${esc(odsTitulo(o))}</span><span class="n">${cnt ? cnt + ' indicador' + (cnt === 1 ? '' : 'es') : 'Sem indicador'}</span></span>
    </button>`;
  }).join('');
}

// ODS e meta KM em destaque (js/ods-km-destaque.js): cubo que gira + janela com os indicadores do projeto
function refDestacar(tipo, n, cor, rotulo, titulo, texto, inds, origem) {
  const ordem = [...inds].sort((a, b) => String(a._cod).localeCompare(String(b._cod), 'pt-BR', { numeric: true }));
  OdsKm.destacar({
    tipo, n, cor, rotulo, titulo, texto,
    numeros: [{ v: inds.length, r: inds.length === 1 ? 'indicador do projeto' : 'indicadores do projeto' },
      { v: inds.length ? mediaConf(inds) + '%' : '—', r: 'confirmado, em média' }],
    lista: ordem.length ? ordem.map(i => ({ cod: i._cod, tx: i.indicador || '', fn: () => abrirIndicador(i.id) }))
      : [{ tx: 'Nenhum indicador deste projeto está ligado a ele.' }],
    origem, de: origem && origem.querySelector('.img, .n')
  });
}

function abrirRefODS(numero, origem) {
  const o = odsRef(numero); if (!o) return;
  const n = parseInt(o.numero, 10);
  refDestacar('o', n, odsCor(o.numero), 'Objetivo ' + n + ' · Agenda 2030', odsTitulo(o), odsDescricao(o),
    matrizItens.filter(i => temOds(i, o.numero)), origem);
}

// ── KM ────────────────────────────────────────────────────────
function renderKM() {
  const el = document.getElementById('km-lista'); if (!el) return;
  if (!kmRefs.length) { el.innerHTML = '<div class="mz-vazio">Referências de Kunming-Montreal não encontradas.</div>'; return; }
  const comInd = kmRefs.filter(k => matrizItens.some(i => temKm(i, k.numero)));
  document.getElementById('n-km').textContent = comInd.length;
  document.getElementById('km-info-txt').innerHTML = `<b>${comInd.length} metas de Kunming-Montreal</b> têm indicador neste projeto (${comInd.map(k => esc(k.numero)).join(', ')}). As demais aparecem esmaecidas.`;
  el.innerHTML = kmRefs.map(k => {
    const inds = matrizItens.filter(i => temKm(i, k.numero));
    return `<button type="button" class="mz-kmi${inds.length ? '' : ' fora'}" onclick="abrirRefKM('${esc(k.numero)}', this)">
      <span class="n" style="--c:${OdsKm.kmCor(k.numero)}"><b>${esc(k.numero)}</b><img src="${kmImgSrc(k.numero)}" alt="Meta ${esc(k.numero)}" loading="lazy" onerror="this.remove()"></span>
      <span style="min-width:0"><span class="t">${esc(k.titulo || '')}</span>
        ${k.resumo ? `<span class="r" style="display:block">${esc(k.resumo.length > 140 ? k.resumo.substring(0, 138) + '…' : k.resumo)}</span>` : ''}
        ${inds.length ? `<span class="c">${inds.slice(0, 6).map(i => `<span class="mz-cod">${esc(i._cod)}</span>`).join('')}${inds.length > 6 ? `<span class="mz-muted" style="font-size:11px">+${inds.length - 6}</span>` : ''}</span>` : ''}
      </span>
      <span class="mz-pill ${inds.length ? 'mz-p-in' : 'mz-p-ne'}">${inds.length ? inds.length + ' ind. · ' + mediaConf(inds) + '%' : 'Sem indicador'}</span>
    </button>`;
  }).join('');
}

function abrirRefKM(numero, origem) {
  const k = kmRefs.find(x => String(x.numero) === String(numero)); if (!k) return;
  refDestacar('k', parseInt(k.numero, 10), null, 'Meta ' + k.numero + ' · Marco Global Kunming-Montreal', k.titulo || '', k.resumo || '',
    matrizItens.filter(i => temKm(i, numero)), origem);
}

// ── JANELA DO INDICADOR ───────────────────────────────────────
async function abrirIndicador(id) {
  indAtual = matrizItens.find(i => i.id === id);
  if (!indAtual) return;
  const i = indAtual, meta = num(i.meta_numerica), p = getProgresso(id), s = sitItem(i), { real } = calcPct(i);
  document.getElementById('mi-sub').textContent = `R${i.resultado} · Produto ${i.produto_codigo || '—'} · ${i._cod}`;
  document.getElementById('mi-titulo').textContent = i.indicador || 'Indicador';

  // entrega pela view: só nº, data, situação e tipo (a entrega em si só é legível por quem vê o contrato)
  const { data: contribs } = await db.from('vw_matriz_contribuicoes')
    .select('*').eq('matriz_item_id', id).order('criado_em', { ascending: false }).limit(30);
  const lista = contribs || [];
  const pendentes = lista.filter(c => c.status === 'pendente');
  const podeAprovar = PODE.aprovarProduto();
  const ST = { pendente: ['Pendente', 'mz-p-al', 'relogio'], confirmado: ['Confirmado', 'mz-p-ok', 'check'], rejeitado: ['Rejeitado', 'mz-p-er', 'x'] };
  const nomeEnt = c => 'Entrega ' + (c.entrega_numero || '—') + (c.entrega_dt ? ' · ' + fmtData(c.entrega_dt) : '');
  const subEnt = c => [c.entrega_tipo_documento, c.observacao].filter(Boolean).map(esc).join(' · ')
    + (c.status === 'pendente' && c.entrega_situacao !== 'aprovada' ? (c.observacao || c.entrega_tipo_documento ? ' · ' : '') + 'entrega ainda não aprovada' : '');
  const linhaC = (c, acoes) => {
    const st = ST[c.status] || [c.status, 'mz-p-ne', 'info'];
    return `<div class="mz-ctb${acoes ? ' pend' : ''}"><div style="min-width:0"><div class="t">${esc(nomeEnt(c))}</div><div class="o">${subEnt(c)}</div></div>
      <div class="v">${fmtN(c.valor)} <small>${esc(c.unidade || i.unidade || '')}</small></div>
      <span class="mz-pill ${st[1]}">${mzIc(st[2],'p')}${st[0]}</span>
      ${acoes ? `<div class="ac"><button type="button" class="mz-btn peq perigo" onclick="confirmarContrib('${c.id}','rejeitado')">${mzIc('x','p')}Rejeitar</button><button type="button" class="mz-btn peq ok" onclick="confirmarContrib('${c.id}','confirmado')">${mzIc('check','p')}Confirmar</button></div>` : ''}
    </div>`;
  };

  document.getElementById('mi-body').innerHTML = `
    <div class="mz-prog" style="--c:var(${SIT[s].cor})">
      ${meta ? barra(i, true) : '<div class="mz-bar q">Indicador qualitativo: progresso acompanhado pelos registros.</div>'}
      <div class="mz-big">${real == null ? '—' : real + '%'}<small>${SIT[s].rot}</small></div>
    </div>
    ${(i.ods || []).length || (i.metas_km || []).length ? `<div class="mz-rf" style="margin-top:0">${chipsRef(i)}</div>` : ''}
    <div class="mz-mtabs" role="tablist">
      <button type="button" class="mz-tab" role="tab" data-mt="det" aria-selected="true">Detalhes</button>
      <button type="button" class="mz-tab" role="tab" data-mt="contrib" aria-selected="false">Contribuições <span class="n">${lista.length}</span></button>
      ${pendentes.length && podeAprovar ? `<button type="button" class="mz-tab" role="tab" data-mt="aprovar" aria-selected="false">Confirmar <span class="n">${pendentes.length}</span></button>` : ''}
    </div>
    <div class="mz-mp ativo" id="mtab-det">
      <dl class="mz-dl">
        <div><dt>Resultado</dt><dd>R${i.resultado} · ${esc(nomeResultado(i.resultado))}</dd></div>
        <div><dt>Produto</dt><dd>${esc(i.produto_codigo || '—')} · ${esc(i.produto_titulo || '—')}</dd></div>
        <div><dt>Meta</dt><dd>${esc(i.meta_descricao || '—')}</dd></div>
        <div><dt>Meta numérica</dt><dd>${meta ? fmtN(meta) + ' ' + esc(i.unidade || '') : 'Qualitativa'}</dd></div>
      </dl>
      ${i.meios_verificacao ? `<div class="form-label" style="margin-top:6px">Meios de verificação</div><div class="mz-txt">${esc(i.meios_verificacao)}</div>` : ''}
      ${i.hipoteses_riscos ? `<div class="form-label" style="margin-top:6px">Hipóteses e riscos</div><div class="mz-txt">${esc(i.hipoteses_riscos)}</div>` : ''}
    </div>
    <div class="mz-mp" id="mtab-contrib">
      ${lista.length
        ? `<div class="mz-muted" style="font-size:12px">Confirmado: <b class="mono" style="color:var(--txt)">${fmtN(p.realizado_confirmado)} ${esc(i.unidade || '')}</b>${num(p.realizado_pendente) > 0 ? ` · Pendente: <b class="mono" style="color:var(--alerta-txt)">${fmtN(p.realizado_pendente)}</b>` : ''}</div>`
          + lista.map(c => linhaC(c, false)).join('')
        : '<div class="mz-vazio" style="padding:20px">Nenhuma contribuição registrada ainda.</div>'}
    </div>
    ${pendentes.length && podeAprovar ? `<div class="mz-mp" id="mtab-aprovar">
      <div class="mz-aviso">${mzIc('relogio','p')}<span><b>${pendentes.length} contribuição${pendentes.length === 1 ? '' : 'ões'}</b> aguardam confirmação técnica para contar no progresso.</span></div>
      ${pendentes.map(c => linhaC(c, true)).join('')}
    </div>` : ''}`;
  document.querySelector('#mi-body .mz-mtabs').addEventListener('click', ev => {
    const b = ev.target.closest('[data-mt]'); if (!b) return;
    document.querySelectorAll('#mi-body .mz-mtabs [data-mt]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    document.querySelectorAll('#mi-body .mz-mp').forEach(x => x.classList.toggle('ativo', x.id === 'mtab-' + b.dataset.mt));
  });

  document.getElementById('mi-footer').innerHTML =
    ((PODE.editarAtividade() || PODE.aprovarProduto()) ? `<button type="button" class="mz-btn" onclick="abrirEditarInd('${id}')">${mzIc('lapis','p')}Editar indicador</button>` : '')
    + `<button type="button" class="mz-btn" onclick="mzFechar('modal-ind')">Fechar</button>`;
  mzAbrir('modal-ind');
}

// ── Confirmar contribuição ────────────────────────────────────
async function confirmarContrib(contribId, novoStatus) {
  const { error } = await db.from('produto_matriz_contribuicao')
    .update({ status: novoStatus, confirmado_por: appState.usuario.id, confirmado_em: new Date().toISOString() })
    .eq('id', contribId);
  if (error) { toast('Não foi possível atualizar a contribuição: ' + error.message, 'error'); return; }
  toast(novoStatus === 'confirmado' ? 'Contribuição confirmada.' : 'Contribuição rejeitada.', novoStatus === 'confirmado' ? 'success' : 'info');
  const id = indAtual && indAtual.id;
  await carregar();
  if (id) await abrirIndicador(id);
}

// ── Criar/editar indicador ────────────────────────────────────
function abrirModalNovoInd() { indAtual = null; abrirFormInd(null); }
function abrirEditarInd(id) { abrirFormInd(matrizItens.find(x => x.id === id)); }

function abrirFormInd(i) {
  const v = (x) => esc(x == null ? '' : x);
  const resOps = [1, 2, 3].map(r => `<option value="${r}" ${i?.resultado === r ? 'selected' : ''}>R${r} · ${esc(nomeResultado(r))}</option>`).join('');
  document.getElementById('mi-sub').textContent = i ? `${i.produto_codigo || ''} · ${i._cod || ''}` : 'Preencha os campos abaixo';
  document.getElementById('mi-titulo').textContent = i ? 'Editar indicador' : 'Novo indicador';
  document.getElementById('mi-body').innerHTML = `<div class="mz-form">
    <div class="mz-g2">
      <div class="form-group"><label class="form-label" for="fi-resultado">Resultado *</label><select class="form-control" id="fi-resultado">${resOps}</select></div>
      <div class="form-group"><label class="form-label" for="fi-produto-cod">Código do produto *</label><input class="form-control" id="fi-produto-cod" placeholder="ex.: 1.1" value="${v(i?.produto_codigo)}"></div>
    </div>
    <div class="form-group"><label class="form-label" for="fi-produto-titulo">Título do produto *</label><input class="form-control" id="fi-produto-titulo" placeholder="ex.: Desenvolvimento de Produtos Sustentáveis" value="${v(i?.produto_titulo)}"></div>
    <div class="form-group"><label class="form-label" for="fi-indicador">Indicador *</label><textarea class="form-control" id="fi-indicador" rows="2" placeholder="Descreva o indicador">${v(i?.indicador)}</textarea></div>
    <div class="mz-g2">
      <div class="form-group"><label class="form-label" for="fi-meta-desc">Meta (descrição)</label><input class="form-control" id="fi-meta-desc" placeholder="ex.: 200 unidades produtivas" value="${v(i?.meta_descricao)}"></div>
      <div class="form-group"><label class="form-label" for="fi-meta-num">Meta numérica <span class="mz-dica">vazio = qualitativa</span></label><input class="form-control" type="number" id="fi-meta-num" step="0.01" placeholder="200" value="${v(i?.meta_numerica)}"></div>
    </div>
    <div class="mz-g2">
      <div class="form-group"><label class="form-label" for="fi-unidade">Unidade de medida</label><input class="form-control" id="fi-unidade" placeholder="ex.: pessoas, hectares" value="${v(i?.unidade)}"></div>
      <div class="form-group"><label class="form-label" for="fi-ordem">Ordem</label><input class="form-control" type="number" id="fi-ordem" value="${v(i?.ordem || 0)}"></div>
    </div>
    <div class="form-group"><div class="form-label">ODS vinculados</div><div class="mz-chips" id="fi-ods-grid" role="group" aria-label="ODS vinculados"></div></div>
    <div class="form-group"><div class="form-label">Metas Kunming-Montreal</div><div class="mz-kmsel" id="fi-km-grid" role="group" aria-label="Metas Kunming-Montreal"></div></div>
    <div class="form-group"><label class="form-label" for="fi-meios">Meios de verificação</label><textarea class="form-control" id="fi-meios" rows="2" placeholder="Como será medido">${v(i?.meios_verificacao)}</textarea></div>
  </div>`;
  document.getElementById('mi-footer').innerHTML =
    `<button type="button" class="mz-btn" onclick="mzFechar('modal-ind')">Cancelar</button>`
    + `<button type="button" class="mz-btn pri" onclick="salvarIndicador('${i?.id || ''}')">${mzIc('salvar','p')}Salvar</button>`;

  const selOds = new Set((i?.ods || []).map(x => String(parseInt(x, 10))));
  document.getElementById('fi-ods-grid').innerHTML = odsRefs.map(o => {
    const n = String(parseInt(o.numero, 10));
    return `<button type="button" class="mz-chip" data-ods="${esc(o.numero)}" aria-pressed="${selOds.has(n)}" style="--c:${odsCor(o.numero)}" title="${esc(odsTitulo(o))}"><span class="dot"></span>ODS ${esc(o.numero)}</button>`;
  }).join('') || '<span class="mz-muted" style="font-size:12px">Referências de ODS não encontradas.</span>';
  const selKm = new Set((i?.metas_km || []).map(String));
  document.getElementById('fi-km-grid').innerHTML = kmRefs.map(k =>
    `<button type="button" class="mz-chip" data-km="${esc(k.numero)}" aria-pressed="${selKm.has(String(k.numero))}"><span class="mono">${esc(k.numero)}</span>${esc(k.titulo || k.resumo || '')}</button>`).join('')
    || '<span class="mz-muted" style="font-size:12px">Referências de Kunming-Montreal não encontradas.</span>';
  document.querySelectorAll('#fi-ods-grid .mz-chip, #fi-km-grid .mz-chip').forEach(b =>
    b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
  mzAbrir('modal-ind');
}

async function salvarIndicador(id) {
  const val = x => (document.getElementById(x).value || '').trim();
  const payload = {
    resultado: parseInt(val('fi-resultado'), 10) || 1,
    produto_codigo: val('fi-produto-cod'),
    produto_titulo: val('fi-produto-titulo'),
    indicador: val('fi-indicador'),
    meta_descricao: val('fi-meta-desc'),
    meta_numerica: parseFloat(val('fi-meta-num')) || null,
    unidade: val('fi-unidade') || null,
    ordem: parseInt(val('fi-ordem'), 10) || 0,
    ods: [...document.querySelectorAll('#fi-ods-grid [aria-pressed="true"]')].map(x => x.dataset.ods),
    metas_km: [...document.querySelectorAll('#fi-km-grid [aria-pressed="true"]')].map(x => x.dataset.km),
    meios_verificacao: val('fi-meios') || null,
    atualizado_em: new Date().toISOString()
  };
  if (!payload.indicador || !payload.produto_codigo || !payload.produto_titulo) { toast('Preencha resultado, código e título do produto e o indicador.', 'warning'); return; }
  const { error } = id
    ? await db.from('matriz_itens').update(payload).eq('id', id)
    : await db.from('matriz_itens').insert(payload);
  if (error) { toast('Não foi possível salvar: ' + error.message, 'error'); return; }
  toast(id ? 'Indicador atualizado.' : 'Indicador criado.', 'success');
  mzFechar('modal-ind');
  await carregar();
}

// ── Exportar CSV ──────────────────────────────────────────────
function exportarCSV() {
  const rows = [['Resultado', 'Produto', 'Código', 'Indicador', 'Meta', 'Meta numérica', 'Unidade', 'Confirmado', 'Pendente', '% confirmado', 'Situação', 'ODS', 'KM', 'Meios de verificação']];
  matrizItens.forEach(i => {
    const p = getProgresso(i.id), { real } = calcPct(i);
    rows.push([`R${i.resultado}`, i.produto_codigo, i._cod, i.indicador, i.meta_descricao, i.meta_numerica || '', i.unidade || '',
      num(p.realizado_confirmado), num(p.realizado_pendente), real == null ? '' : real + '%', SIT[sitItem(i)].rot,
      (i.ods || []).join(';'), (i.metas_km || []).join(';'), (i.meios_verificacao || '').replace(/[\n\r]+/g, ' ')]);
  });
  const csv = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = 'data:text/csv;charset=utf-8,﻿' + encodeURIComponent(csv);
  a.download = 'matriz_resultados_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
}

// ── Janelas: pilha (Esc fecha a de cima), foco no primeiro controle, Tab preso, foco volta ──
const MZ_FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]):not([type=file]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const mzPilha = [];
function mzAbrir(id) {
  const el = document.getElementById(id);
  if (!el.classList.contains('aberto')) { mzPilha.push({ id, volta: document.activeElement }); el.classList.add('aberto'); }
  requestAnimationFrame(() => {
    const alvo = el.querySelector('.modal-body :is(input:not([type=file]),select,textarea)') || el.querySelector('.modal-close');
    if (alvo) alvo.focus({ preventScroll: true });
    el.querySelector('.modal-body').scrollTop = 0;
  });
}
function mzFechar(id) {
  const el = document.getElementById(id);
  el.classList.remove('aberto');
  const k = mzPilha.findIndex(x => x.id === id);
  if (k >= 0) { const { volta } = mzPilha.splice(k, 1)[0]; if (volta && document.contains(volta)) volta.focus({ preventScroll: true }); }
}
document.addEventListener('keydown', e => {
  const topo = mzPilha[mzPilha.length - 1]; if (!topo) return;
  const el = document.getElementById(topo.id);
  if (e.key === 'Escape') { e.preventDefault(); mzFechar(topo.id); }
  else if (e.key === 'Tab') {
    const f = [...el.querySelectorAll(MZ_FOCAVEIS)].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const pri = f[0], ult = f[f.length - 1];
    if (!el.contains(document.activeElement)) { e.preventDefault(); pri.focus(); }
    else if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
});
['modal-ind'].forEach(id => document.getElementById(id).addEventListener('click', e => { if (e.target.id === id) mzFechar(id); }));
