// Código da página pages/tdrs.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
let todosTDRs=[], atividades=[], tdrAtual=null;
// Cancelamento de TDR (20261012_tdr_cancelamento): pedido vivo por TDR (lista) e, no TDR aberto, pedidos e tentativas
let cancVivos={}, cancFeitos={}, cancTDR={pedidos:[],tentativas:[]}, cancEdit=null;
let dadosOriginais={}, dadosEditados={}, arquivoSelecionado=null;
let senhaTDRCallback=null, tdrAcoes={}, camposModificados={};
// Fase do TDR (20261129_tdr_00_fluxo_fases): a senha vai ao servidor (Edge Function tdr-fase)
let senhaTDRServidor=null, senhaTDRDepois=null, tdrPodeEditar=false;
// Documento do TDR (20261129_tdr_01_documento): revisões, propostas, comentários — fn_tdr_doc_historico
let tdrDoc=null;
const DOC_CAMPOS=['objeto_pt','escopo_pt','formacao_minima_pt','experiencia_requerida_pt'];

const FASES=['rascunho','submetido','pendente_correcao','em_avaliacao','em_revisao_unesco','aprovado','em_licitacao','contratado'];
const FASES_LABELS={rascunho:'Rascunho',submetido:'Submetido',pendente_correcao:'Pendente Correção',em_avaliacao:'Em Avaliação',em_revisao_unesco:'Em Revisão UNESCO',aprovado:'Aprovado',em_licitacao:'Em Licitação',contratado:'Contratado',cancelado:'Cancelado'};
// Status que representam "aprovado ou além" — usados em stats e regras que tratavam 'aprovado' como fase final
const FASES_POS_APROVACAO=['aprovado','em_licitacao','contratado'];

// Quem pode editar em cada fase
const PERM_FASE={
  rascunho:['super_admin','coordenacao','tecnico'],
  submetido:[], // bloqueado — aguardando análise do agente
  pendente_correcao:['super_admin','coordenacao','tecnico'],
  em_avaliacao:['super_admin','coordenacao'],
  em_revisao_unesco:[], // bloqueado
  aprovado:[], // bloqueado
  em_licitacao:[], // bloqueado — pós-aprovação
  contratado:[], // bloqueado — fase final
  cancelado:[]
};

function podeEditarFase(status){
  return (PERM_FASE[status]||[]).includes(appState.perfil);
}

// ── INIT ──────────────────────────────────────────────────────
// Ícones da lista (SVG, sem emoji — padrão Tarefas/Pulso/Diagnóstico)
const TD_IC={
  busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  mais:'<path d="M12 5v14M5 12h14"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  atividade:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  pessoa:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  empresa:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  calendario:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clipe:'<path d="M21 11.5 12.5 20a5 5 0 0 1-7-7L14 4.5a3.5 3.5 0 0 1 5 5L10.5 18a2 2 0 0 1-3-3L15 7.5"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  fechar:'<path d="M18 6 6 18M6 6l12 12"/>',
  editar:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  cadeado:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>',
  alerta:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  alvo:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  moeda:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.8 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  balao:'<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  robo:'<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
  salvar:'<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
  desfazer:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  seta:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  lixeira:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>',
  documento:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
  baixar:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  subir:'<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
  brilho:'<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
  balanca:'<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
  xcirc:'<circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/>',
  okcirc:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'
};
function tdIc(n){return '<svg class="td-ic" viewBox="0 0 24 24" aria-hidden="true">'+(TD_IC[n]||'')+'</svg>';}

// Ícones dos modais fixos do HTML (<i data-ic="nome">)
document.querySelectorAll('i[data-ic]').forEach(e=>{e.outerHTML=tdIc(e.dataset.ic);});

// ── Modais: foco, Esc e Tab ficam no modal de cima ────────────
// Os modais abrem/fecham pela classe .aberto (vários caminhos no código) ou são
// criados/removidos na hora; o observador cuida do foco sem mexer em cada um.
const TD_FOCAVEIS='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const tdPilha=[]; // modais abertos, o último é o de cima: {el, volta}
function tdModalAbriu(el){
  if(tdPilha.some(x=>x.el===el))return;
  tdPilha.push({el,volta:document.activeElement});
  requestAnimationFrame(()=>{
    const alvo=el.id==='modal-tdr'
      ? el.querySelector('.modal-close')
      : el.querySelector('.modal-body :is(input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled]))')||el.querySelector('.modal-close')||el.querySelector(TD_FOCAVEIS);
    alvo?.focus({preventScroll:true});
  });
}
function tdModalFechou(el){
  const i=tdPilha.findIndex(x=>x.el===el); if(i<0)return;
  const [{volta}]=tdPilha.splice(i,1);
  if(volta&&document.contains(volta)&&!volta.closest('.td-ov:not(.aberto)'))volta.focus({preventScroll:true});
}
new MutationObserver(ms=>ms.forEach(m=>{
  if(m.type==='attributes'){
    const el=m.target; if(!el.classList?.contains('td-ov'))return;
    el.classList.contains('aberto')?tdModalAbriu(el):tdModalFechou(el);
  }else{
    m.addedNodes.forEach(n=>{if(n.classList?.contains('td-ov')&&n.classList.contains('aberto'))tdModalAbriu(n);});
    m.removedNodes.forEach(n=>{if(n.classList?.contains('td-ov'))tdModalFechou(n);});
  }
})).observe(document.body,{attributes:true,attributeFilter:['class'],subtree:true,childList:true});

document.addEventListener('keydown',e=>{
  const topo=tdPilha[tdPilha.length-1]?.el;
  // Enter/Espaço em <label class="btn" tabindex="0"> abre o seletor de arquivo
  if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('label.btn[tabindex]')){
    e.preventDefault();e.target.querySelector('input[type=file]')?.click();return;
  }
  if(!topo)return;
  if(e.key==='Escape'){
    if(document.getElementById('agente-overlay'))return; // análise em andamento
    e.preventDefault();
    if(topo.id==='modal-senha-tdr')fecharSenhaTDR();
    else if(topo.id==='modal-coment-tmp')topo.remove();
    else fecharModal(topo.id);
  }else if(e.key==='Tab'){
    const f=[...topo.querySelectorAll(TD_FOCAVEIS)].filter(x=>x.offsetParent!==null);
    if(!f.length)return;
    const pri=f[0], ult=f[f.length-1];
    if(!topo.contains(document.activeElement)){e.preventDefault();pri.focus();}
    else if(e.shiftKey&&document.activeElement===pri){e.preventDefault();ult.focus();}
    else if(!e.shiftKey&&document.activeElement===ult){e.preventDefault();pri.focus();}
  }
});

(async()=>{
  const u=await carregarUsuario();
  if(!u){window.location.href='../index.html';return;}
  document.getElementById('app').innerHTML=
    gerarLayout('TDRs — Termos de Referência','tdrs')+`
    <div class="fade-in">
      <div class="td-kpis" id="stats" role="group" aria-label="Filtrar por situação"></div>
      <div class="td-filtros">
        <label class="td-busca">${tdIc('busca')}
          <input class="form-control" type="search" id="busca" aria-label="Buscar TDR"
            placeholder="Buscar número ou objeto" oninput="filtrar()">
        </label>
        <select class="form-control" id="fil-st" aria-label="Status" onchange="sincronizarFiltroStatus()">
          <option value="">Todos os status</option>
          ${FASES.map(f=>`<option value="${f}">${FASES_LABELS[f]}</option>`).join('')}
          <option value="cancelado">Cancelado</option>
        </select>
        <select class="form-control" id="fil-tp" aria-label="Tipo" onchange="filtrar()">
          <option value="">PF e PJ</option>
          <option value="PF">Pessoa Física</option>
          <option value="PJ">Pessoa Jurídica</option>
        </select>
        <select class="form-control" id="fil-resp" aria-label="Responsável" onchange="filtrar()">
          <option value="">Todos os responsáveis</option>
        </select>
        ${PODE.editarTDR()?`<button class="btn btn-primary btn-sm" onclick="abrirNovo()">${tdIc('mais')}Novo TDR</button>`:''}
      </div>
      <p class="td-cont" id="cont" aria-live="polite"></p>
      <div id="lista"></div>
    </div>`+`</div></div></div>`;
  seletorTema();
  // Cartão abre com Enter/Espaço (é role=button)
  document.getElementById('lista').addEventListener('keydown',ev=>{
    const c=ev.target.closest?.('.td-card');
    if(!c||ev.target!==c||(ev.key!=='Enter'&&ev.key!==' '))return;
    ev.preventDefault();abrirTDR(c.dataset.id);
  });
  await carregar();
})();

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico e do Pulso (componente .dgm-tema).
// Vale para a lista e para os modais (.td-ov).
function seletorTema(){
  const tb=document.querySelector('.topbar'); if(!tb||tb.querySelector('.dgm-tema'))return;
  const d=document.createElement('div');
  d.className='dgm-tema td-tema-wrap'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML=[['claro','sol','Claro'],['escuro','lua','Escuro']].map(([t,ic,r])=>
    `<button type="button" data-tema="${t}" aria-pressed="${DiagTema.atual()===t}">${tdIc(ic)}${r}</button>`).join('');
  const bc=tb.querySelector('.topbar-breadcrumb');
  if(bc)bc.parentNode.insertBefore(d,bc); else tb.appendChild(d);
  d.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-tema]'); if(!b)return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  });
}

async function carregar(){
  try{
    let tdrQuery=db.from('tdrs').select(`*,atividades(id,codigo,nome_pt,responsavel_id,responsavel:usuarios!atividades_responsavel_id_fkey(id,nome_completo)),fornecedores(nome,tipo),contratos(id,numero,valor_total_brl,valor_utilizado_brl,valor_comprometido_brl,saldo_brl,status,fornecedores(nome,tipo,cpf_cnpj)),fases_reg:tdr_acoes(status_novo,criado_em)`)
      .order('criado_em',{ascending:false});

    // Técnico: vê TDRs que criou OU cujas atividades ele é responsável OU substituto
    if(appState.perfil==='tecnico'){
      const uid=appState.usuario.id;
      // Buscar IDs das atividades onde é responsável ou substituto
      const {data:ativsResp}=await db.from('atividades')
        .select('id')
        .or(`responsavel_id.eq.${uid},substituto_id.eq.${uid}`);
      const idsAtivs=(ativsResp||[]).map(a=>a.id);

      if(idsAtivs.length>0){
        // Ver TDRs criados por ele OU vinculados às suas atividades (responsável ou substituto)
        tdrQuery=tdrQuery.or(`criado_por.eq.${uid},atividade_id.in.(${idsAtivs.join(',')})`);
      } else {
        // Não é responsável nem substituto de nenhuma atividade — só vê os que criou
        tdrQuery=tdrQuery.eq('criado_por',uid);
      }
    }

    const [{data:tdrs},{data:ativs},{data:vivos}]=await Promise.all([
      tdrQuery,
      db.from('atividades').select('id,codigo,nome_pt').order('codigo'),
      db.from('tdr_cancelamentos').select('id,tdr_id,numero,status,etapa_atual,motivo_tipo,efetivado_em').in('status',['rascunho','em_aprovacao','efetivado']),
      TarefasVinc.carregar(db),
      licCarregarLista()
    ]);
    atividades=ativs||[];todosTDRs=tdrs||[];
    cancVivos=Object.fromEntries((vivos||[]).filter(c=>c.status!=='efetivado').map(c=>[c.tdr_id,c]));
    cancFeitos=Object.fromEntries((vivos||[]).filter(c=>c.status==='efetivado').map(c=>[c.tdr_id,c]));
    renderStats();popularFiltroResp();filtrar();
  }catch(e){toast('Erro ao carregar TDRs.','error');}
}

function renderStats(){
  const t=todosTDRs;
  const soma=arr=>arr.reduce((s,x)=>s+parseFloat(x.valor_brl||0),0);
  const tAtivos=t.filter(x=>x.status!=='cancelado');
  const tRascunho=t.filter(x=>x.status==='rascunho');
  const tAprovados=t.filter(x=>FASES_POS_APROVACAO.includes(x.status));
  const fase=x=>TD_STATUS_NORM[x.status]||x.status;
  const tAndamento=t.filter(x=>TD_GRUPO_ANDAMENTO.includes(fase(x)));
  const tAtrasados=t.filter(tdAtrasado);
  const tContratado=t.filter(x=>x.status==='contratado');
  const tCancel=t.filter(x=>x.status==='cancelado');
  const den=t.length||1;
  const G=window.KpiG;
  const graf=G?tdGraficos({t,tAtivos,tRascunho,tAndamento,tAtrasados,tAprovados,tContratado,tCancel,fase,soma}):{};
  // [chave do filtro, classe de cor, rótulo, lista, valor em R$]
  const cards=[
    ['total','td-c-total','Total',t,soma(tAtivos)],
    ['rascunho','td-c-rascunho','Rascunho',tRascunho,soma(tRascunho)],
    ['andamento','td-c-andamento','Em andamento',tAndamento,soma(tAndamento)],
    ['atrasados','td-c-atrasados','Atrasados',tAtrasados,soma(tAtrasados)],
    ['aprovados','td-c-aprovado','Aprovados',tAprovados,soma(tAprovados)],
    ['contratado','td-c-contratado','Contratados',tContratado,soma(tContratado)],
  ];
  const DICA={total:`${t.length} TDRs (${tCancel.length} cancelados) · valor sem os cancelados`,
    andamento:'Entre o envio e a aprovação: submetido, correção, avaliação e revisão da UNESCO',
    atrasados:'Prazo vencido e ainda não aprovados',
    aprovados:'Aprovado, em licitação ou contratado'};
  document.getElementById('stats').innerHTML=cards.map(([k,cls,lbl,lista,val])=>{
    const titulo=(DICA[k]||`${Math.round(lista.length/den*100)}% do total`)+' · '+fmtBRL(val);
    return `<button type="button" class="td-kpi ${cls}${graf[k]?' kg-tem':''}" aria-pressed="${filtroCard===k}" title="${esc(titulo)}" onclick="clicarCardStat('${k}')"><span class="kg-in">
      <span class="kg-esq">
        <span class="td-kpi-lbl">${lbl}</span>
        <span class="td-kpi-num">${lista.length}</span>
        <span class="td-kpi-val">${G&&G.ligado()?G.brl(val):fmtBRL(val)}</span>
      </span>${graf[k]||''}</span>
    </button>`;
  }).join('');
}

// Fases entre o envio e a aprovação (licitação já é pós-aprovação: conta em Aprovados)
const TD_GRUPO_ANDAMENTO=['submetido','pendente_correcao','em_avaliacao','em_revisao_unesco'];
function tdAtrasado(x){return !!(x.prazo_limite&&new Date(x.prazo_limite)<new Date()&&!FASES_POS_APROVACAO.includes(x.status)&&x.status!=='cancelado');}

// Mini gráfico de cada número do topo (js/kpi-graficos.js) + frase de leitura
window.KpiG&&KpiG.redesenho(()=>renderStats());
function tdGraficos(d){
  const G=KpiG, out={}, cor=v=>`var(--td-${v})`;
  // Total: onde está o grosso dos TDRs
  const nAprSem=d.tAprovados.length-d.tContratado.length;
  const nOutros=d.t.length-d.tRascunho.length-d.tAndamento.length-d.tAprovados.length-d.tCancel.length;
  out.total=G.bloco(G.faixa([
    {v:d.tRascunho.length+Math.max(0,nOutros),cor:cor('neutro'),dica:`Rascunho: ${d.tRascunho.length+Math.max(0,nOutros)}`},
    {v:d.tAndamento.length,cor:cor('submetido'),dica:`Em andamento: ${d.tAndamento.length}`},
    {v:nAprSem,cor:cor('aprovado'),dica:`Aprovados sem contrato: ${nAprSem}`},
    {v:d.tContratado.length,cor:cor('contratado'),dica:`Contratados: ${d.tContratado.length}`},
    {v:d.tCancel.length,cor:cor('cancelado'),dica:`Cancelados: ${d.tCancel.length}`},
  ],['rascunho','contratado']),
    `<b>${G.pct(d.tContratado.length,d.tAtivos.length)}%</b> contratados`+(d.tCancel.length?` · ${d.tCancel.length} cancel.`:''));
  // Rascunho: há quanto tempo foi criado
  const idade=d.tRascunho.map(x=>G.diasDesde(x.criado_em)||0);
  const r30=idade.filter(v=>v<30).length, r90=idade.filter(v=>v>=30&&v<=90).length, rV=idade.filter(v=>v>90).length;
  out.rascunho=G.bloco(G.barras([
    {r:'<30d',v:r30,cor:cor('neutro'),fraco:true,dica:`Criados há menos de 30 dias: ${r30}`},
    {r:'30–90',v:r90,cor:cor('neutro'),dica:`Criados há 30 a 90 dias: ${r90}`},
    {r:'>90d',v:rV,cor:'var(--alerta)',dica:`Criados há mais de 90 dias: ${rV}`},
  ]), !d.tRascunho.length?'nenhum rascunho':rV?`<b>${rV}</b> parado${rV>1?'s':''} há +90 dias`:'todos recentes', rV?'alerta':'');
  // Em andamento: em que etapa estão (gargalo)
  const ET=[['submetido','Sub','Submetido'],['pendente_correcao','Corr','Em correção'],['em_avaliacao','Aval','Em avaliação'],['em_revisao_unesco','UN','Revisão da UNESCO']];
  const porEt=ET.map(([f,r,nome])=>({r,nome,v:d.tAndamento.filter(x=>d.fase(x)===f).length,cor:{submetido:cor('submetido'),pendente_correcao:cor('pendente'),em_avaliacao:cor('avaliacao'),em_revisao_unesco:cor('unesco')}[f]}));
  const maior=porEt.reduce((a,b)=>b.v>a.v?b:a,porEt[0]);
  out.andamento=G.bloco(G.barras(porEt.map(e=>({...e,dica:`${e.nome}: ${e.v}`}))),
    d.tAndamento.length?`mais em <b>${maior.nome.toLowerCase()}</b>`:'nenhum em análise');
  // Atrasados: quantos dias de atraso
  const atr=d.tAtrasados.map(x=>Math.max(1,G.diasDesde(String(x.prazo_limite).slice(0,10))||1));
  const fx=[[1,15,'≤15'],[16,30,'≤30'],[31,60,'≤60'],[61,1e9,'60+']];
  out.atrasados=G.bloco(G.barras(fx.map(([a,b,r],i)=>{const v=atr.filter(x=>x>=a&&x<=b).length;
      return {r,v,cor:'var(--erro)',fraco:i<2,dica:`${b<1e9?`${a} a ${b}`:'Mais de 60'} dias de atraso: ${v}`};})),
    atr.length?`mais antigo: <b>${Math.max(...atr)} dias</b>`:'nenhum atrasado', atr.length?'erro':'ok');
  // Aprovados: quantos já viraram contrato
  const nLic=d.tAprovados.filter(x=>x.status==='em_licitacao').length;
  out.aprovados=G.bloco(G.anel(d.tContratado.length,d.tAprovados.length,cor('contratado'),`${d.tContratado.length} de ${d.tAprovados.length} aprovados já contratados`),
    d.tAprovados.length?`viraram contrato<br>${nLic} em licitação · ${d.tAprovados.length-d.tContratado.length-nLic} aguardando`:'nenhum aprovado');
  // Contratados: valor planejado no TDR × valor dos contratos
  const plan=d.soma(d.tContratado);
  const firm=d.tContratado.reduce((s,x)=>s+(x.contratos||[]).filter(c=>c.status!=='cancelado').reduce((a,c)=>a+parseFloat(c.valor_total_brl||0),0),0);
  const dif=plan-firm;
  out.contratado=G.bloco(G.bala(firm,plan,{cor:cor('contratado'),corExc:'var(--erro)',legenda:['contratado','planejado'],
      dica:`Contratado ${fmtBRL(firm)} de ${fmtBRL(plan)} planejado nos TDRs`}),
    !d.tContratado.length?'nenhum contratado':Math.abs(dif)<1?'contratado = planejado':dif>0?`economia <b>${G.brl(dif)}</b>`:`acima do TDR <b>${G.brl(-dif)}</b>`, dif<=-1?'erro':'');
  return out;
}

// ── Filtro por clique nos cards de estatística ───────────────
let filtroCard='';
const CARDS_STATUS_UNICO=['rascunho','contratado']; // cards que mapeiam 1:1 para uma opção do dropdown de status
function clicarCardStat(card){
  filtroCard=(filtroCard===card)?'':card;
  // Cards de status único já existem como opção do dropdown de status — sincroniza
  const selSt=document.getElementById('fil-st');
  if(selSt){
    if(CARDS_STATUS_UNICO.includes(filtroCard)) selSt.value=filtroCard;
    else if(CARDS_STATUS_UNICO.includes(selSt.value)) selSt.value='';
  }
  renderStats();
  filtrar();
}

function sincronizarFiltroStatus(){
  const selSt=document.getElementById('fil-st');
  filtroCard=(selSt&&CARDS_STATUS_UNICO.includes(selSt.value))?selSt.value:'';
  renderStats();
  filtrar();
}

function getResponsavelTDR(t){
  // Responsável vem da atividade vinculada
  return t.atividades?.responsavel || null;
}

function popularFiltroResp(){
  const sel=document.getElementById('fil-resp');
  if(!sel)return;
  // Coletar responsáveis únicos via atividade
  const mapa=new Map();
  todosTDRs.forEach(t=>{
    const r=getResponsavelTDR(t);
    if(r?.id && r?.nome_completo) mapa.set(r.id, r.nome_completo);
  });
  const atual=sel.value;
  sel.innerHTML='<option value="">Todos os responsáveis</option>';
  [...mapa.entries()].sort((a,b)=>a[1].localeCompare(b[1])).forEach(([id,nome])=>{
    const opt=document.createElement('option');
    opt.value=id; opt.textContent=nome;
    sel.appendChild(opt);
  });
  if(atual)sel.value=atual;
}

// Status antigos → fase atual da linha do tempo
const TD_STATUS_NORM={enviado_unesco:'em_revisao_unesco',retorno_unesco:'em_revisao_unesco',revisao_interna:'submetido',ajustes:'pendente_correcao'};
// Nome curto de cada fase na linha do tempo do cartão (o nome inteiro vai no title)
const TD_FASE_CURTA={rascunho:'Rascunho',submetido:'Submetido',pendente_correcao:'Correção',em_avaliacao:'Avaliação',em_revisao_unesco:'UNESCO',aprovado:'Aprovado',em_licitacao:'Licitação',contratado:'Contratado'};
// Data em que o TDR entrou em cada fase: a última troca registrada em tdr_acoes (status_novo) e quantas vezes entrou.
// Sem registro: rascunho = criação do TDR; licitação/contratado = datas gravadas no próprio TDR.
function tdFasesDatas(t){
  const r={};
  (t.fases_reg||[]).forEach(a=>{
    if(!a.status_novo||!a.criado_em) return;
    const f=TD_STATUS_NORM[a.status_novo]||a.status_novo;
    if(!FASES.includes(f)) return;
    const d=new Date(a.criado_em);
    if(!r[f]) r[f]={data:d,vezes:1};
    else { r[f].vezes++; if(d>r[f].data) r[f].data=d; }
  });
  const dia=s=>s?new Date(String(s).length===10?s+'T12:00:00':s):null;
  if(!r.rascunho&&t.criado_em) r.rascunho={data:dia(t.criado_em),vezes:1};
  if(!r.em_licitacao&&t.dt_licitacao) r.em_licitacao={data:dia(t.dt_licitacao),vezes:1};
  if(!r.contratado&&t.dt_contratacao) r.contratado={data:dia(t.dt_contratacao),vezes:1};
  return r;
}
function tdDataCurta(d){ return d?d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'}):'—'; }

function filtrar(){
  const b=document.getElementById('busca').value.toLowerCase();
  const s=document.getElementById('fil-st').value;
  const tp=document.getElementById('fil-tp').value;
  const resp=document.getElementById('fil-resp')?.value||'';
  const f=todosTDRs.filter(t=>{
    if(b&&!t.numero.toLowerCase().includes(b)&&!(t.objeto_pt||'').toLowerCase().includes(b))return false;
    if(s&&(TD_STATUS_NORM[t.status]||t.status)!==s)return false;
    if(tp&&t.tipo!==tp)return false;
    if(resp&&getResponsavelTDR(t)?.id!==resp)return false;
    if(filtroCard==='andamento'&&!TD_GRUPO_ANDAMENTO.includes(TD_STATUS_NORM[t.status]||t.status))return false;
    if(filtroCard==='atrasados'&&!tdAtrasado(t))return false;
    if(filtroCard==='aprovados'&&!FASES_POS_APROVACAO.includes(t.status))return false;
    return true;
  });
  f.sort((a,b)=>(a.numero||'').localeCompare(b.numero||'','pt',{numeric:true}));
  document.getElementById('cont').textContent=`${f.length} de ${todosTDRs.length} TDRs · ordenados por número`;
  const el=document.getElementById('lista');
  if(!f.length){el.innerHTML=`<div class="empty-state"><div class="empty-state-icon">◧</div><div class="empty-state-msg">Nenhum TDR encontrado.</div></div>`;return;}
  el.innerHTML=f.map(cardTDR).join('');
  // celular: a linha do tempo rola de lado — abre com a fase atual à vista
  el.querySelectorAll('.td-tl').forEach(tl=>{ if(tl.scrollWidth<=tl.clientWidth) return;
    const a=tl.querySelector('.td-tl-p.atual'); if(a) tl.scrollLeft=a.offsetLeft-tl.clientWidth/2+a.offsetWidth/2; });
}

function cardTDR(t){
  const st=TD_STATUS_NORM[t.status]||t.status;
  const fi=FASES.indexOf(st);
  const rotulo=FASES_LABELS[st]||st;
  const atr=t.prazo_limite&&new Date(t.prazo_limite)<new Date()&&!FASES_POS_APROVACAO.includes(t.status);
  const diasAtraso=atr?Math.max(1,Math.floor((Date.now()-new Date(String(t.prazo_limite).slice(0,10)+'T23:59:59'))/864e5)+1):0;

  // Documento do TDR
  const ehDrive=t.arquivo_url&&(t.arquivo_url.includes('drive.google.com')||t.arquivo_url.includes('docs.google.com'));
  const doc=!t.arquivo_url?`<span class="td-mudo">${tdIc('clipe')}Sem documento</span>`
    :ehDrive?`<span class="td-info">${tdIc('link')}Google Drive</span>`
    :`<span class="td-ok">${tdIc('clipe')}Documento no sistema</span>`;

  // Fase: "Fase N de 8 · Rótulo" + linha do tempo com a data em que entrou em cada fase
  // (cancelado: data, motivo e pedido do cancelamento no lugar da linha do tempo)
  const canc=st==='cancelado';
  const ef=canc?cancFeitos[t.id]:null;
  let fase;
  if(canc){
    fase=`<div class="td-canc-info">${ef?`<b>Cancelado em ${fmtData(ef.efetivado_em)}</b> · ${esc(CAN_MOTIVOS[ef.motivo_tipo]||ef.motivo_tipo||'')} · pedido ${esc(ef.numero)}`:'<b>Cancelado</b>'}</div>`;
  }else if(fi<0){
    fase=`<div class="td-fase"><div class="td-fase-tx"><span><b>${esc(rotulo)}</b></span></div></div>`;
  }else{
    const dts=tdFasesDatas(t);
    const dAtual=dts[st]?.data;
    const dIni=dts.rascunho?.data;
    const dias=(a,b)=>Math.max(0,Math.round((b-a)/864e5));
    const tempo=st==='contratado'
      ?(dIni&&dAtual?`${dias(dIni,dAtual)} dias do rascunho ao contrato`:'')
      :(dAtual?(()=>{const n=dias(dAtual,new Date());return n===0?'desde hoje':`há ${n} dia${n>1?'s':''}`;})():'');
    const passos=FASES.map((f,i)=>{
      const r=dts[f];
      const nome=FASES_LABELS[f];
      let cl, dt, tit;
      if(i===fi){ cl='atual'; dt=r?tdDataCurta(r.data):'—'; tit=r?`${nome}: desde ${fmtData(r.data)}`:`${nome}: data não registrada`; }
      else if(i<fi&&r){ cl='feito'; dt=tdDataCurta(r.data); tit=`${nome}: ${fmtData(r.data)}${r.vezes>1?` (última de ${r.vezes} vezes)`:''}`; }
      else if(i<fi&&f==='pendente_correcao'&&(t.fases_reg||[]).some(a=>a.status_novo)){ cl='pulou'; dt='não houve'; tit='Não foi devolvido para correção'; }
      else if(i<fi){ cl='feito'; dt='—'; tit=`${nome}: data não registrada`; }
      else { cl=''; dt='—'; tit=`${nome}: ainda não chegou`; }
      if(i>fi&&r){ dt=tdDataCurta(r.data); tit=`${nome}: passou em ${fmtData(r.data)} e voltou`; }
      const vezes=r&&r.vezes>1?` <span class="td-tl-vz">${r.vezes}×</span>`:'';
      return `<li class="td-tl-p ${cl}" title="${esc(tit)}"><span class="td-tl-d" aria-hidden="true">${cl==='feito'||(cl==='atual'&&i===FASES.length-1)?tdIc('check'):''}</span><span class="td-tl-n">${TD_FASE_CURTA[f]||nome}${vezes}</span><span class="td-tl-dt">${dt}</span><span class="sr-only">${esc(tit)}</span></li>`;
    }).join('');
    fase=`<div class="td-fase">
        <div class="td-fase-tx"><span>Fase <b>${fi+1} de ${FASES.length} · ${esc(rotulo)}</b>${dAtual?(st==='contratado'?` em ${fmtData(dAtual)}`:` ${tempo}`):''}</span>
          ${fi<FASES.length-1?`<span>próxima: ${FASES_LABELS[FASES[fi+1]]}</span>`:(tempo?`<span>${tempo}</span>`:'')}</div>
        <ol class="td-tl" aria-label="Linha do tempo das fases">${passos}</ol>
      </div>`;
  }

  // Valores: TDR, dólar, cotação e diferença TDR × contratos (uma faixa, sem caixas)
  const conts=t.contratos||[];
  let dif='';
  if(conts.length){
    const totalContratos=conts.reduce((s,c)=>s+parseFloat(c.valor_total_brl||0),0);
    const delta=parseFloat(t.valor_brl||0)-totalContratos;
    dif=delta<0
      ?`<div class="td-acima" title="Contratos somam mais que o valor do TDR — o excedente entra no razão como compromisso da atividade"><small>${tdIc('alerta')}Contrato acima do TDR</small><b>+ ${fmtBRL(-delta)}</b></div>`
      :`<div class="td-sobra" title="Valor do TDR menos o total dos contratos"><small>Saldo do TDR</small><b>${fmtBRL(delta)}</b></div>`;
  }
  const valores=`<div class="td-din${canc?' td-riscado':''}">
      <div class="td-din-pri"><small>Valor do TDR</small><b>${t.valor_brl?fmtBRL(t.valor_brl):'—'}</b></div>
      <div><small>Em dólar</small><b>${t.valor_usd?fmtUSD(t.valor_usd):'—'}</b></div>
      ${t.cotacao_registro?`<div><small>Cotação</small><b>R$ ${parseFloat(t.cotacao_registro).toFixed(2).replace('.',',')}</b></div>`:''}
      ${dif}
    </div>${canc?'<p class="td-canc-nota">Valor liberado — não compromete mais o saldo da atividade</p>':''}`;

  // Contratos vinculados: uma linha compacta por contrato (barra fina + legenda pequena)
  const ctrs=!conts.length?'':`<div class="td-ctrs" onclick="event.stopPropagation()">${conts.map(c=>{
    const total=parseFloat(c.valor_total_brl||0);
    const utilizado=parseFloat(c.valor_utilizado_brl||0);
    const comprometido=parseFloat(c.valor_comprometido_brl||0);
    const saldo=c.saldo_brl!=null?parseFloat(c.saldo_brl):(total-utilizado);
    const pctUtil=total>0?Math.min(utilizado/total*100,100):0;
    const pctComp=total>0?Math.min(comprometido/total*100,100):0;
    const clSaldo=saldo<0?'neg':saldo<total*0.1?'baixo':'';
    const forn=c.fornecedores;
    return `<div class="td-ctr">
      <div class="td-ctr-id"><span class="td-ctr-ic">${tdIc('documento')}</span><b>Contrato ${esc(c.numero)}</b>${forn?`<span class="td-forn" title="${esc((forn.cpf_cnpj||'').toString())}"> · ${esc(forn.nome||'')}${forn.tipo?` (${esc(forn.tipo)})`:''}</span>`:''}</div>
      <div class="td-ctr-uso">
        <div class="td-barra" role="img" aria-label="Utilizado ${Math.round(pctUtil)}%, comprometido ${Math.round(pctComp)}% do contrato">
          <span class="comp" style="width:${pctComp.toFixed(1)}%"></span><span class="util" style="width:${pctUtil.toFixed(1)}%"></span>
        </div>
        <small>${Math.round(pctUtil)}% utilizado</small>
      </div>
      <div class="td-ctr-tot"><span class="td-ctr-st">${esc(c.status||'')}</span><b>${fmtBRL(total)}</b></div>
      <div class="td-leg">
        <span><i class="u"></i>Utilizado <b>${fmtBRL(utilizado)}</b></span>
        <span><i class="c"></i>Comprometido <b>${fmtBRL(comprometido)}</b></span>
        <span class="${clSaldo}"><i class="s"></i>Saldo <b>${fmtBRL(saldo)}</b></span>
      </div>
    </div>`;
  }).join('')}</div>`;

  return `<article class="td-card td-c-${st}" data-id="${t.id}" tabindex="0" role="button"
      aria-label="Abrir ${esc(t.numero)} · ${esc(rotulo)}" onclick="abrirTDR('${t.id}')">
    <div class="td-cab">
      <span class="td-num">${esc(t.numero)}</span>
      ${t.tipo?`<span class="td-tag">${esc(t.tipo)}</span>`:''}
      <span class="td-selo td-selo-fase">${canc?tdIc('x'):''}${esc(rotulo)}</span>
      ${atr?`<span class="td-selo td-atraso">Atrasado ${diasAtraso} dia${diasAtraso>1?'s':''}</span>`:''}
      ${licSelo(t)}
      ${cancVivos[t.id]?`<span class="td-selo td-cancelando" title="Pedido ${esc(cancVivos[t.id].numero)}">${cancVivos[t.id].status==='rascunho'?'Cancelamento em rascunho':'Em cancelamento'}</span>`:''}
      <span class="td-versao">versão ${t.versao_atual||1}</span>
    </div>
    <h3 class="td-obj${t.objeto_pt?'':' vazio'}">${t.objeto_pt?esc(t.objeto_pt):'Objeto não preenchido'}</h3>
    <div class="td-meta">
      ${t.atividades?`<span title="${esc(t.atividades.nome_pt||'')}">${tdIc('atividade')}${esc(t.atividades.codigo)}</span>`:''}
      ${t.fornecedores?`<span>${tdIc(t.fornecedores.tipo==='PF'?'pessoa':'empresa')}${esc(t.fornecedores.nome)}</span>`:''}
      ${t.prazo_limite?`<span>${tdIc('calendario')}Prazo ${fmtData(t.prazo_limite)}</span>`:''}
      ${doc}
      ${TarefasVinc.botao(TarefasVinc.doTdr(t.id),`verTarefasTDR('${t.id}')`)}
    </div>
    ${fase}
    ${valores}
    ${ctrs}
  </article>`;
}

// ── ABRIR TDR ─────────────────────────────────────────────────
async function abrirTDR(id){
  try{
  const _i18n=window.t; // salva ref global antes de sobrescrever com var local
  tdrAtual=todosTDRs.find(x=>x.id===id);
  if(!tdrAtual)return;
  _iaFeito=false; // reset análise a cada TDR aberto
  const t=tdrAtual;
  const stFase=TD_STATUS_NORM[t.status]||t.status;
  const fi=FASES.indexOf(stFase);
  // Tudo o que a janela lê é pedido de uma vez (uma espera só); cada parte é esperada onde é usada.
  const pPode=db.rpc('fn_tdr_pode_editar',{p_tdr:id}).then(r=>r,()=>({data:false}));
  const pDoc=db.rpc('fn_tdr_doc_historico',{p_tdr:id}).then(r=>r,()=>({data:null}));
  const pCot=obterCotacao().catch(()=>null);
  const pBloco=Promise.all([
    db.from('tdr_versoes').select('*').eq('tdr_id',id).order('numero_versao',{ascending:false}),
    db.from('tdr_comentarios').select('*,usuarios(nome_completo)').eq('tdr_id',id).order('criado_em',{ascending:false}),
    db.from('tdr_acoes').select('*,usuarios(nome_completo)').eq('tdr_id',id).order('criado_em',{ascending:true}),
    t.atividades?.id
      ? db.from('atividade_matriz').select('matriz_itens(id,produto_codigo,produto_titulo,indicador,meta_numerica,unidade,meta_descricao)').eq('atividade_id',t.atividades.id)
      : Promise.resolve({data:[]}),
    db.from('tdr_anexos').select('*,usuarios:enviado_por(nome_completo)').eq('tdr_id',id).eq('ativo',true).order('criado_em',{ascending:true}),
    db.from('contrato_encerramentos').select('*,autorizou:usuarios!contrato_encerramentos_autorizado_por_fkey(nome_completo),reverteu:usuarios!contrato_encerramentos_revertido_por_fkey(nome_completo)').eq('tdr_id',id).eq('tipo','economia_contratacao').order('criado_em',{ascending:true})
  ]);
  const pCanc=Promise.all([
    db.from('tdr_cancelamentos').select('id,numero,status,etapa_atual,versao,motivo_tipo,justificativa,destino_valor,nota_caminho,nota_nome,nota_sha256,nota_tamanho,criado_por,criado_em,efetivado_em,motivo_encerramento').eq('tdr_id',id).order('criado_em',{ascending:false}),
    db.from('tdr_licitacoes').select('*').eq('tdr_id',id).order('rodada')
  ]);
  const pLic=licCarregarTDR(id);
  // Quem edita = regra do banco (fn_tdr_pode_editar: criador, elaborador, responsável/substituto da atividade, coordenação)
  try{ const {data:pe}=await pPode; tdrPodeEditar=!!pe; }catch(_){ tdrPodeEditar=false; }
  const podeEd=podeEditarFase(stFase)&&tdrPodeEditar;
  try{ const {data:dh}=await pDoc; tdrDoc=dh||null; }catch(_){ tdrDoc=null; }
  // texto do TDR: quem edita direto (revisão nova) ou propõe (decidido na aba Documento)
  const docAtivo=!!tdrDoc?.tem_documento;
  const podeDocCampo=docAtivo?!!(tdrDoc.pode?.direta||tdrDoc.pode?.propor):podeEd;
  const docSoPropoe=docAtivo&&!tdrDoc.pode?.direta&&!!tdrDoc.pode?.propor;
  const docPend=docAtivo?TdrDoc.pendentes(tdrDoc):0;
  // modelo oficial: o campo do cadastro mostra o número e o nome da seção; campo sem seção no modelo some
  const docOficial=docAtivo&&!!tdrDoc.modelo_info?.oficial;
  const rotuloDoc=(campo,padrao)=>{ if(!docOficial) return padrao;
    const m=(tdrDoc.modelo||[]).find(x=>x.campo===campo&&x.tipo==='texto'); return m?((m.numero?m.numero+' · ':'')+m.titulo):null; };
  const bloqueado=['submetido','em_revisao_unesco','aprovado','em_licitacao','contratado','cancelado'].includes(stFase);
  const cotacao=await pCot;
  const taxaAtual=cotacao?.cotacao||5.87;
  const eCoordenador=['super_admin','coordenacao'].includes(appState.perfil);
  const temArquivoStorage=t.arquivo_url&&!t.arquivo_url.includes('drive.google.com')&&!t.arquivo_url.includes('docs.google.com');
  const temDrive=t.arquivo_url&&(t.arquivo_url.includes('drive.google.com')||t.arquivo_url.includes('docs.google.com'));

  const [{data:versoes},{data:comentarios},{data:acoes},{data:matrizLinks},{data:anexos},{data:liberacoes}]=await pBloco;
  const [{data:cPed},{data:cTent}]=await pCanc;
  cancTDR={pedidos:cPed||[],tentativas:cTent||[]};
  await pLic;
  // Mapear último ação por status_novo para a timeline
  const acaosPorFase={};
  (acoes||[]).forEach(a=>{
    if(a.status_novo) acaosPorFase[a.status_novo]=a;
  });

  // Inicializar dados para edição
  dadosOriginais={
    objeto_pt:t.objeto_pt||'',
    escopo_pt:t.escopo_pt||'',
    formacao_minima_pt:t.formacao_minima_pt||'',
    experiencia_requerida_pt:t.experiencia_requerida_pt||'',
    valor_brl:t.valor_brl||'',
    prazo_limite:t.prazo_limite||'',
    dt_contratacao:t.dt_contratacao||'',
    motivo_recusa:t.motivo_recusa||'',
    observacao:t.observacao||''
  };
  dadosEditados={...dadosOriginais};

  const comsAbertos=(comentarios||[]).filter(c=>!c.resolvido).length;
  const stN=TD_STATUS_NORM[t.status]||t.status;
  document.getElementById('m-titulo').textContent=t.numero;
  document.getElementById('m-sub').innerHTML=
    `<span class="td-selo td-c-${stN}">${esc(FASES_LABELS[stN]||t.status)}</span>`+
    `<span>${esc(t.tipo||'')} · versão ${t.versao_atual||1}${t.atividades?.codigo?' · '+esc(t.atividades.codigo):''}</span>`+
    `<span class="td-lin" style="gap:4px">${podeEd?tdIc('editar')+'Você pode editar':tdIc('cadeado')+'Somente leitura nesta fase'}</span>`;

  // Mensagem de permissão por fase
  const msgPerm=()=>{
    if(bloqueado)return`<div class="alert alert-warning">${tdIc('cadeado')}<div>TDR em <strong>${esc(FASES_LABELS[t.status]||t.status)}</strong>: campos bloqueados para edição.</div></div>`;
    if(!podeEd)return`<div class="alert alert-info">${tdIc('info')}<div>Seu perfil (${esc(_i18n('perfis',appState.perfil))}) não edita na fase <strong>${esc(FASES_LABELS[t.status]||t.status)}</strong>. Aguarde o responsável desta fase.</div></div>`;
    return'';
  };

  // Linha do tempo: fase, data e quem fez
  const fiN=FASES.indexOf(stN);
  const linhaTempo=`<ol class="td-fases td-c-${stN}" aria-label="Fases do TDR">${FASES.map((f,i)=>{
    const feito=i<fiN, atual=i===fiN;
    const acao=acaosPorFase[f];
    const dataAcao=acao?.criado_em?new Date(acao.criado_em).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'}):'';
    const quem=acao?.usuarios?.nome_completo||'';
    const dica=[FASES_LABELS[f],quem,dataAcao].filter(Boolean).join(' · ');
    return `<li class="td-fp${feito?' feito':atual?' atual':''}" title="${esc(dica)}"${atual?' aria-current="step"':''}>
      <span class="td-fp-dot">${feito?tdIc('check'):i+1}</span>
      <span class="td-fp-lbl">${esc(FASES_LABELS[f])}</span>
      ${(feito||atual)&&dataAcao?`<span class="td-fp-data">${dataAcao}</span>`:''}
    </li>`;
  }).join('')}</ol>`;

  // Indicadores da Matriz de Resultados
  const itensMatriz=(matrizLinks||[]).map(l=>l.matriz_itens).filter(Boolean);
  const matriz=!itensMatriz.length
    ?`<div class="alert alert-warning">${tdIc('alerta')}<div>Esta atividade não está vinculada a nenhum indicador da Matriz de Resultados. Configure em <strong>Atividades</strong> antes de submeter.</div></div>`
    :`<div class="td-matriz"><h4>${tdIc('alvo')}Indicadores da Matriz de Resultados</h4>${itensMatriz.map(mi=>{
        const meta=mi.meta_numerica?`${mi.meta_numerica} ${mi.unidade||''}`:mi.meta_descricao||'qualitativa';
        return `<div class="td-matriz-item"><b>${esc(mi.produto_codigo)} — ${esc(mi.produto_titulo)}</b><span>${esc(mi.indicador)} · Meta: ${esc(meta)}</span></div>`;
      }).join('')}</div>`;

  // Arquivo principal do TDR
  const btnArq=(texto,acao,multi,cls)=>`<label class="btn btn-sm ${cls}" tabindex="0" role="button">${tdIc('subir')}${texto}
      <input type="file" ${multi?'multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.jpg,.jpeg,.png,.webp,.gif,.zip"':'accept=".docx,.doc,.pdf"'} hidden onchange="${acao}"></label>`;
  const arquivo=temArquivoStorage
    ?`<div class="td-item">${tdIc('documento')}<span class="td-cresce" title="${esc(t.arquivo_nome||'')}">${esc(t.arquivo_nome||'Arquivo')}</span>
        <button class="btn btn-sm btn-secondary" onclick="abrirArquivo()">Abrir</button>
        ${eCoordenador?btnArq('Substituir',`uploadArquivoTDR('${t.id}',this.files[0])`,false,'btn-secondary'):''}
      </div>`
    :temDrive
    ?`<div class="td-box info">
        <div class="td-lin">${tdIc('link')}<strong>Google Drive</strong>
          <a class="td-cresce" href="${esc(t.arquivo_url)}" target="_blank" rel="noopener">${esc(t.arquivo_url)}</a></div>
        ${eCoordenador?`<p class="td-peq" style="margin:8px 0">Para garantir acesso permanente, traga o arquivo para o sistema:</p>
        <div class="td-lin">
          <button class="btn btn-sm btn-primary" onclick="importarDoDrive('${t.id}',${esc(JSON.stringify(t.arquivo_url))})">${tdIc('baixar')}Importar do Drive</button>
          ${btnArq('Enviar arquivo do computador',`uploadArquivoTDR('${t.id}',this.files[0])`,false,'btn-secondary')}
        </div>`:''}
      </div>`
    :`<div class="td-box tracejada td-lin"><span class="td-mudo td-cresce">${tdIc('documento')} Nenhum arquivo anexado</span>
        ${eCoordenador?btnArq('Enviar arquivo do TDR',`uploadArquivoTDR('${t.id}',this.files[0])`,false,'btn-primary'):''}
      </div>`;

  // Anexos complementares
  const anexosHtml=(anexos&&anexos.length)
    ?`<div class="td-lista">${anexos.map(a=>`<div class="td-item">
        <span class="td-ext">${esc(extAnexo(a.nome))}</span>
        <span class="td-cresce" title="${esc(a.nome)}">${esc(a.nome)}</span>
        <span class="td-peq td-mono">${fmtTamanho(a.tamanho_bytes)}</span>
        <button class="btn btn-sm btn-secondary" onclick="abrirAnexo(${esc(JSON.stringify(a.arquivo_url))})">Abrir</button>
        ${eCoordenador?`<button class="btn btn-sm td-btn-perigo td-btn-ic" aria-label="Excluir anexo ${esc(a.nome)}" title="Excluir anexo"
          data-anexo-id="${a.id}" data-anexo-url="${esc(a.arquivo_url)}" data-anexo-nome="${esc(a.nome)}" onclick="removerAnexo(this.dataset.anexoId,this.dataset.anexoUrl,this.dataset.anexoNome)">${tdIc('lixeira')}</button>`:''}
      </div>`).join('')}</div>`
    :`<div class="td-box tracejada td-peq">Nenhum anexo complementar.${eCoordenador?' Use “Adicionar anexos” (PDF, Word, Excel, TXT, imagens etc. · até 50 MB cada).':''}</div>`;

  // Versões
  const iniciais=n=>(n||'?').split(' ').filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const versoesHtml=(versoes||[]).length?versoes.map((v,idx)=>{
    const campos=v.campos_alterados?Object.entries(v.campos_alterados):[];
    const fv=TD_STATUS_NORM[v.fase]||v.fase;
    return `<article class="td-ver">
      <div class="td-ver-cab">
        <span class="td-ver-n">v${esc(v.numero_versao)}</span>
        ${v.fase?`<span class="td-selo td-c-${fv}">${esc(FASES_LABELS[fv]||v.fase)}</span>`:''}
        ${idx===0?`<span class="td-selo td-c-ok">Versão atual</span>`:''}
        <span class="td-ver-autor"><span class="td-av" aria-hidden="true">${esc(iniciais(v.autor_nome))}</span>${esc(v.autor_nome||'Sistema')} · ${fmtData(v.criado_em)}</span>
      </div>
      <div class="td-ver-corpo">
        ${v.comentario?`<div class="td-nota">${esc(v.comentario)}</div>`:''}
        ${campos.length?campos.map(([campo,vals])=>`<div>
            <div class="td-diff-nome">${esc(nomeCampo(campo))}</div>
            <div class="td-diff">
              <div class="antes"><small>ANTES</small>${esc(String(vals?.antes??'—').substring(0,400))}</div>
              <div class="depois"><small>DEPOIS</small>${esc(String(vals?.depois??'—').substring(0,400))}</div>
            </div></div>`).join('')
          :`<p class="td-peq" style="margin:0">Versão inicial, sem alterações de campos registradas.</p>`}
      </div>
    </article>`;
  }).join(''):`<div class="td-vazio">${tdIc('relogio')}<b>Nenhuma versão registrada ainda</b></div>`;

  // Comentários de revisão
  const comentHtml=(comentarios||[]).length?(comentarios||[]).map(c=>`<article class="td-com${c.resolvido?' resolvido':''}">
      <div class="td-lin">
        <span class="td-av" aria-hidden="true">${esc(iniciais(c.usuarios?.nome_completo))}</span>
        <strong style="font-size:13px">${esc(c.usuarios?.nome_completo||'Usuário')}</strong>
        ${c.campo?`<span class="td-selo td-c-info">${esc(c.campo)}</span>`:''}
        <span class="td-peq" style="margin-left:auto">${fmtData(c.criado_em)}</span>
        ${c.resolvido?`<span class="td-selo td-c-ok">Resolvido</span>`:
          podeEd?`<button class="btn btn-sm btn-secondary" onclick="resolverComent('${c.id}')">${tdIc('check')}Resolver</button>`:''}
      </div>
      <div class="td-com-tx">${esc(c.comentario)}</div>
    </article>`).join(''):`<div class="td-vazio">${tdIc('balao')}<b>Nenhum comentário ainda</b></div>`;

  const subiu=t.cotacao_registro&&taxaAtual>parseFloat(t.cotacao_registro);

  document.getElementById('m-body').innerHTML=`
    ${linhaTempo}
    ${blocoCancelamento(t)}
    ${licBloco(t)}
    ${msgPerm()}
    ${t.prazo_limite&&new Date(t.prazo_limite)<new Date()&&!FASES_POS_APROVACAO.includes(t.status)?`<div class="alert alert-danger">${tdIc('alerta')}<div>Prazo vencido em ${fmtData(t.prazo_limite)}.</div></div>`:''}
    ${matriz}

    <div class="tab-bar" role="tablist" aria-label="Seções do TDR">
      <button class="tab-btn ativo" role="tab" aria-selected="true" aria-controls="tab-campos" onclick="aba('campos',this)">${tdIc(podeEd?'editar':'documento')}${podeEd?'Editar campos':'Campos'}</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-documento" id="tab-btn-documento" onclick="aba('documento',this)">${tdIc('documento')}Documento${docPend?`<span class="notif-badge" aria-label="${docPend} proposta(s) pendente(s)">${docPend}</span>`:''}</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-financeiro" onclick="aba('financeiro',this)">${tdIc('moeda')}Financeiro</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-versoes" id="tab-btn-versoes" onclick="aba('versoes',this)">${tdIc('relogio')}Versões (${(versoes||[]).length})</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-comentarios" onclick="aba('comentarios',this)">${tdIc('balao')}Revisão${comsAbertos>0?`<span class="notif-badge" aria-label="${comsAbertos} em aberto">${comsAbertos}</span>`:` (${(comentarios||[]).length})`}</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-tarefas" onclick="aba('tarefas',this)">${tdIc('check')}Tarefas (${TarefasVinc.doTdr(t.id).length})</button>
      <button class="tab-btn" role="tab" aria-selected="false" aria-controls="tab-ia" id="tab-btn-ia" onclick="aba('ia',this);if(!_iaFeito)analisarComIA()">${tdIc('robo')}Análise do agente</button>
    </div>

    <!-- ABA CAMPOS (EDIÇÃO RASTREADA) -->
    <div class="tab-content ativo" id="tab-campos" role="tabpanel">
      <div id="alerta-mudancas" class="alert alert-warning" style="display:none">${tdIc('alerta')}<div>Você tem alterações não salvas. Clique em “Salvar nova versão” quando terminar.</div></div>

      ${docSoPropoe?`<div class="alert alert-info">${tdIc('info')}<div>Você <strong>propõe</strong> alterações no texto: o que mudar aqui vira proposta, e quem decide aceita ou recusa na aba Documento.</div></div>`:''}
      ${docOficial?`<div class="alert alert-info">${tdIc('info')}<div>Este TDR está no modelo oficial <strong>${esc(tdrDoc.modelo_info.nome)}</strong>. Aqui ficam só as seções que o cadastro já tinha; as demais seções, quadros e tabelas estão na aba Documento.</div></div>`:''}
      ${[['objeto_pt','Objeto / Escopo',3],['escopo_pt','Descrição detalhada',2],['formacao_minima_pt','Formação / Qualificação exigida',2],['experiencia_requerida_pt','Experiência requerida',2]]
        .map(([c,r,l])=>{ const rot=rotuloDoc(c,r); return rot?campoEditavel(c,esc(rot),'textarea',t[c],podeDocCampo,l):''; }).join('')}

      <div class="grid-2">
        ${campoEditavel('prazo_limite','Prazo limite','date',t.prazo_limite,podeEd)}
        ${campoEditavel('dt_contratacao','Data de contratação','date',t.dt_contratacao,podeEd)}
      </div>

      ${t.status==='pendente_correcao'||t.motivo_recusa?campoEditavel('motivo_recusa','Correções solicitadas','textarea',t.motivo_recusa,podeEd,3):''}
      ${campoEditavel('observacao','Observações gerais','textarea',t.observacao,podeEd,2)}

      <section class="td-sec">
        <div class="td-sec-cab"><h3 class="td-sec-tit">${tdIc('documento')}Arquivo do TDR</h3></div>
        ${arquivo}
      </section>

      <section class="td-sec">
        <div class="td-sec-cab"><h3 class="td-sec-tit">${tdIc('clipe')}Anexos complementares</h3>
          ${eCoordenador?btnArq('Adicionar anexos',`uploadAnexos('${t.id}',this.files)`,true,'btn-primary'):''}
        </div>
        ${anexosHtml}
      </section>

      ${podeEd||podeDocCampo?`<div class="td-lin" style="margin-top:20px">
        <button class="btn btn-primary" id="btn-salvar-ed" onclick="abrirSalvar(${taxaAtual})" disabled>${tdIc('salvar')}${docSoPropoe&&!podeEd?'Propor alteração':'Salvar nova versão'}</button>
        <button class="btn btn-secondary btn-sm" onclick="descartarAlteracoes()">${tdIc('desfazer')}Descartar alterações</button>
        <span id="txt-mudancas" class="td-peq" aria-live="polite"></span>
      </div>`:''}
    </div>

    <!-- ABA FINANCEIRO -->
    <div class="tab-content" id="tab-financeiro" role="tabpanel">
      <div class="td-fin">
        <div class="td-box">
          <span class="td-rot">Valor do TDR (no registro)</span>
          <div class="td-grande">${fmtBRL(t.valor_brl)}</div>
          <div class="td-peq td-mono" style="margin-top:2px">≈ ${fmtUSD(t.valor_usd)}</div>
          ${podeEd?`<div style="margin-top:14px">
            <label class="form-label" for="ed-brl">Atualizar valor (R$)</label>
            <input class="form-control td-mono" id="ed-brl" type="number" step="0.01" value="${esc(t.valor_brl??'')}" data-campo="valor_brl"
              style="text-align:right" oninput="atualizarBRL(${taxaAtual},this.value)">
            <div class="td-peq" style="margin-top:4px">Em dólar: <span id="usd-calc" class="td-mono">—</span></div>
          </div>
          <div class="td-lin" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--lin)">
            <button class="btn btn-primary btn-sm" id="btn-salvar-fin" onclick="abrirSalvar(${taxaAtual})" disabled>${tdIc('salvar')}Salvar alteração de valor</button>
            <span id="txt-mudancas-fin" class="td-peq" aria-live="polite"></span>
          </div>`:''}
        </div>
        <div class="td-box">
          <span class="td-rot">Cotação USD/BRL</span>
          <div style="font-size:14px;margin-bottom:6px">No registro: <strong class="td-mono">R$ ${t.cotacao_registro?parseFloat(t.cotacao_registro).toFixed(2):'—'}</strong></div>
          <div style="font-size:14px;margin-bottom:6px">Hoje: <strong class="td-mono ${t.cotacao_registro?(subiu?'td-sobe':'td-desce'):''}">R$ ${taxaAtual.toFixed(2)}</strong>
            ${t.cotacao_registro?`<span class="td-peq">(${subiu?'subiu':'caiu'} ${Math.abs(taxaAtual-parseFloat(t.cotacao_registro)).toFixed(2)})</span>`:''}</div>
          ${t.valor_brl&&t.cotacao_registro?`<div class="td-peq">Pelo câmbio de hoje: <strong class="td-mono">${fmtUSD(parseFloat(t.valor_brl)/taxaAtual)}</strong></div>`:''}
        </div>
      </div>
      ${painelEconomiaTDR(t, liberacoes||[], taxaAtual, eCoordenador)}
    </div>

    <!-- ABA VERSÕES COM DIFF -->
    <div class="tab-content" id="tab-documento" role="tabpanel">${TdrDoc.aba(tdrDoc,t)}</div>
    <div class="tab-content" id="tab-versoes" role="tabpanel">${docAtivo?`<div class="alert alert-info" style="margin-bottom:12px">${tdIc('info')}<div>Versões antigas (até 29/11/2026). O histórico do texto agora fica na aba Documento.</div></div>`:''}${versoesHtml}</div>

    <!-- ABA ANÁLISE DO AGENTE -->
    <div class="tab-content" id="tab-tarefas" role="tabpanel">${TarefasVinc.lista(TarefasVinc.doTdr(t.id),{atividadeId:t.atividade_id,tdrId:t.id})}</div>
    <div class="tab-content" id="tab-ia" role="tabpanel">
      <div style="margin-bottom:14px">
        <h3 class="td-sec-tit">${tdIc('robo')}Histórico de análises do agente</h3>
        <p class="td-peq" style="margin:4px 0 0">Resultado de cada análise feita pelo agente a cada submissão do TDR.</p>
      </div>
      <div id="ia-resultado" aria-live="polite"><div class="td-carrega"><span class="td-giro"></span>Carregando análises…</div></div>
    </div>

    <!-- ABA REVISÃO (COMENTÁRIOS) -->
    <div class="tab-content" id="tab-comentarios" role="tabpanel">
      ${podeEd?`<button class="btn btn-secondary btn-sm" style="margin-bottom:14px" onclick="abrirComentario()">${tdIc('mais')}Adicionar comentário de revisão</button>`:''}
      ${comentHtml}
    </div>
  `;

  // Botões de ação — por fase e por perfil
  const eCoordenadorModal=['super_admin','coordenacao'].includes(appState.perfil);
  const eTecnicoModal=['super_admin','coordenacao','tecnico'].includes(appState.perfil);

  const acoesFase={
    rascunho:{
      avancar: tdrPodeEditar?{s:'submetido',l:'Submeter para análise do agente'}:null,
      devolver: null,
    },
    submetido:{
      // o agente analisa logo após a submissão; se a análise falhar, o TDR fica aqui:
      // quem elabora tenta de novo, a coordenação abre a avaliação sem o agente ou devolve
      avancar: eCoordenadorModal?{s:'em_avaliacao',l:'Abrir avaliação sem o agente'}:null,
      devolver: eCoordenadorModal,
      reanalisar: eTecnicoModal,
    },
    pendente_correcao:{
      avancar: tdrPodeEditar?{s:'submetido',l:'Submeter de novo após correções'}:null,
      devolver: null,
    },
    em_avaliacao:{
      avancar: eCoordenadorModal?{s:'em_revisao_unesco',l:'Enviar à UNESCO'}:null,
      devolver: eCoordenadorModal,
    },
    em_revisao_unesco:{
      avancar: eCoordenadorModal?{s:'aprovado',l:'Aprovar'}:null,
      devolver: eCoordenadorModal,
    },
    aprovado:{
      licitacao: eCoordenadorModal||licEst.pode, // abre a janela da rodada (js/tdr-licitacao.js) → em_licitacao
    },
    em_licitacao:{
      contratar: eCoordenadorModal, // abre modal de contratação → contratado
    },
  };
  const stAcao=TD_STATUS_NORM[t.status]||t.status; // enviado_unesco/retorno_unesco antigos = em_revisao_unesco
  const fa=acoesFase[stAcao]||{};
  const podeAbrirEditorModal=
    (eTecnicoModal&&['rascunho','pendente_correcao'].includes(stAcao))||
    (eCoordenadorModal&&['em_avaliacao','em_revisao_unesco'].includes(stAcao))||
    appState.perfil==='super_admin';

  // Permissão de exclusão: restrita a super_admin
  const podeApagarTDR = appState.perfil==='super_admin';
  // Cancelamento: coordenação/super_admin pedem, em qualquer fase, se não há contrato nem pedido em andamento
  const vivoC=cancTDR.pedidos.find(c=>['rascunho','em_aprovacao'].includes(c.status));
  const podePedirCanc=eCoordenadorModal&&!vivoC&&!['cancelado','contratado'].includes(t.status)
    &&!(t.contratos||[]).some(c=>c.status!=='cancelado');

  document.getElementById('m-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="fecharModal('modal-tdr')">Fechar</button>
    ${podeApagarTDR?`
      <button class="btn td-btn-perigo" id="btn-apagar-tdr" data-id="${t.id}" data-numero="${esc(t.numero||'')}">${tdIc('lixeira')}Apagar TDR</button>`:''
    }
    ${podePedirCanc?`<button class="btn td-btn-perigo" onclick="abrirCancelamento()">${tdIc('xcirc')}Pedir cancelamento</button>`:''}
    <div class="td-lin" style="margin-left:auto">
      ${FASES_POS_APROVACAO.includes(t.status)?`<button class="btn btn-secondary" onclick="gerarPDF()">${tdIc('documento')}PDF</button>`:''}
      ${fa.reanalisar?`<button class="btn btn-secondary" onclick="rodarAgente('${t.id}')">${tdIc('seta')}Analisar de novo</button>`:''}
      ${fa.devolver?`<button class="btn td-btn-perigo" onclick="abrirDevolver()">${tdIc('desfazer')}Devolver</button>`:''}
      ${fa.avancar?`<button class="btn btn-primary" id="btn-avancar-fase" data-status="${fa.avancar.s}" data-label="${esc(fa.avancar.l)}">${tdIc(fa.avancar.s==='aprovado'?'check':'seta')}${esc(fa.avancar.l)}</button>`:''}
      ${fa.licitacao?`<button class="btn td-btn-cor td-c-em_licitacao" id="btn-licitacao-fase">${tdIc('seta')}Enviar para licitação</button>`:''}
      ${fa.contratar?`<button class="btn td-btn-cor td-c-contratado" id="btn-contratado-fase">${tdIc('check')}Registrar contratação</button>`:''}
    </div>`;

  // Listeners seguros para botões de ação (evita quebra por caracteres especiais no onclick inline)
  const btnApagar = document.getElementById('btn-apagar-tdr');
  if(btnApagar){
    btnApagar.addEventListener('click', ()=>{
      confirmarApagarTDR(btnApagar.dataset.id, btnApagar.dataset.numero);
    });
  }
  const btnAvancar = document.getElementById('btn-avancar-fase');
  if(btnAvancar){
    btnAvancar.addEventListener('click', ()=>{
      faseTDR(btnAvancar.dataset.status,{titulo:btnAvancar.dataset.label});
    });
  }
  const btnLicitacao = document.getElementById('btn-licitacao-fase');
  if(btnLicitacao){
    btnLicitacao.addEventListener('click', ()=>abrirLicitacao());
  }
  const btnContratado = document.getElementById('btn-contratado-fase');
  if(btnContratado){
    btnContratado.addEventListener('click', ()=>abrirContratado());
  }

  document.getElementById('modal-tdr').classList.add('aberto');

  // Listeners para detectar mudanças nos campos editáveis
  if(podeEd){
    setTimeout(()=>{
      document.querySelectorAll('[data-campo]').forEach(el=>{
        el.addEventListener('input',()=>detectarMudancas(el));
        el.addEventListener('change',()=>detectarMudancas(el));
      });
    },100);
  }
  }catch(e){
    console.error('[abrirTDR] Erro:',e);
    toast('Erro ao abrir TDR: '+e.message,'error');
  }
}

function campoEditavel(id,label,tipo,valor,podeEd,rows=1){
  const val=valor??'';
  if(podeEd){
    return`<div class="form-group campo-edit">
      <label class="form-label" for="campo-${id}">${label}</label>
      ${tipo==='textarea'
        ?`<textarea class="form-control" data-campo="${id}" id="campo-${id}" rows="${rows}">${esc(val)}</textarea>`
        :`<input class="form-control" type="${tipo}" data-campo="${id}" id="campo-${id}" value="${esc(val)}">`}
    </div>`;
  }
  const txt=tipo==='date'&&val?fmtData(val):val;
  return`<div class="form-group">
    <div class="form-label">${label}</div>
    <div class="td-ro${txt?'':' vazio'}">${txt?esc(txt):'—'}</div>
  </div>`;
}

function nomeCampo(campo){
  const nomes={objeto_pt:'Objeto',escopo_pt:'Escopo',formacao_minima_pt:'Qualificação',
    experiencia_requerida_pt:'Experiência',valor_brl:'Valor R$',prazo_limite:'Prazo',
    dt_contratacao:'Contratação',motivo_recusa:'Correções UNESCO',observacao:'Observações'};
  return nomes[campo]||campo;
}

function detectarMudancas(el){
  const campo=el.dataset.campo;
  const novoValor=el.value;
  dadosEditados[campo]=novoValor;
  const temMudancas=Object.keys(dadosOriginais).some(k=>String(dadosEditados[k]||'')!==String(dadosOriginais[k]||''));

  el.classList.toggle('campo-alterado',String(novoValor)!==String(dadosOriginais[campo]||''));

  const btn=document.getElementById('btn-salvar-ed');
  const btnFin=document.getElementById('btn-salvar-fin');
  const alerta=document.getElementById('alerta-mudancas');
  const txt=document.getElementById('txt-mudancas');
  const txtFin=document.getElementById('txt-mudancas-fin');
  if(btn)btn.disabled=!temMudancas;
  if(btnFin)btnFin.disabled=!temMudancas;
  if(alerta)alerta.style.display=temMudancas?'flex':'none';
  const qtd=Object.keys(dadosOriginais).filter(k=>String(dadosEditados[k]||'')!==String(dadosOriginais[k]||'')).length;
  if(txt)txt.textContent=temMudancas?`${qtd} campo(s) alterado(s)`:'';
  if(txtFin)txtFin.textContent=temMudancas?`${qtd} campo(s) alterado(s)`:'';
}

function descartarAlteracoes(){
  dadosEditados={...dadosOriginais};
  document.querySelectorAll('[data-campo]').forEach(el=>{
    el.value=dadosOriginais[el.dataset.campo]||'';
    el.classList.remove('campo-alterado');
  });
  const btn=document.getElementById('btn-salvar-ed');
  const btnFin=document.getElementById('btn-salvar-fin');
  const alerta=document.getElementById('alerta-mudancas');
  if(btn)btn.disabled=true;
  if(btnFin)btnFin.disabled=true;
  if(alerta)alerta.style.display='none';
  toast('Alterações descartadas.','info');
}

let taxaSalvar=5.87, brlSalvar=null;
function abrirSalvar(taxa){
  taxaSalvar=taxa;
  brlSalvar=document.getElementById('ed-brl')?.value||null;
  const diff={};
  Object.keys(dadosOriginais).forEach(k=>{
    if(String(dadosEditados[k]||'')!==String(dadosOriginais[k]||'')){
      diff[k]={antes:dadosOriginais[k],depois:dadosEditados[k]};
    }
  });
  if(!Object.keys(diff).length){toast('Nenhuma alteração detectada.','info');return;}

  const soPropoe=!!tdrDoc?.tem_documento&&!tdrDoc.pode?.direta&&!!tdrDoc.pode?.propor&&Object.keys(diff).some(k=>DOC_CAMPOS.includes(k));
  document.getElementById('salvar-tit').textContent=soPropoe?'Propor alteração':'Salvar';
  document.getElementById('prox-versao').textContent=soPropoe?'Confirmar e propor':'Confirmar e salvar';
  document.getElementById('resumo-alteracoes').innerHTML=`
    <div class="td-rot">Campos alterados</div>
    <div class="td-lista">${Object.entries(diff).map(([k,v])=>`<div>
      <div class="td-diff-nome">${esc(nomeCampo(k))}</div>
      <div class="td-diff">
        <div class="antes"><small>ANTES</small>${esc(String(v.antes||'vazio').substring(0,120))}</div>
        <div class="depois"><small>DEPOIS</small>${esc(String(v.depois||'vazio').substring(0,120))}</div>
      </div></div>`).join('')}</div>`;
  document.getElementById('inp-comentario-salvar').value='';
  document.getElementById('modal-salvar').classList.add('aberto');
}

async function confirmarSalvar(){
  if(!tdrAtual){toast('Nenhum TDR selecionado.','error');return;}
  pedirSenhaTDR('Confirmar salvamento','Suas alterações serão registradas com assinatura digital',async()=>{
    await _executarSalvar();
  });
}

async function _executarSalvar(){
  const comentario=document.getElementById('inp-comentario-salvar').value.trim();
  if(!comentario){toast('Comentário obrigatório.','error');return;}
  if(!tdrAtual)return;

  const diff={};
  Object.keys(dadosOriginais).forEach(k=>{
    if(String(dadosEditados[k]||'')!==String(dadosOriginais[k]||'')){
      diff[k]={antes:dadosOriginais[k],depois:dadosEditados[k]};
    }
  });

  try{
    const brl=brlSalvar?parseFloat(brlSalvar):null;
    const docAtivo=!!tdrDoc?.tem_documento;
    const msgs=[];
    // 1. texto do TDR: revisão nova (edição direta) ou proposta — fn_tdr_doc_salvar
    const textos={};
    DOC_CAMPOS.forEach(k=>{ if(diff[k]) textos[k]=dadosEditados[k]||''; });
    if(docAtivo&&Object.keys(textos).length){
      const {data:r,error:eD}=await db.rpc('fn_tdr_doc_salvar',{p_tdr:tdrAtual.id,p_textos:textos,p_justificativa:comentario,p_base:TdrDoc.revisaoAtual()});
      if(eD)throw new Error(TdrDoc.erroTxt(eD));
      if(!r?.nada)msgs.push(r.direta?`Revisão ${r.revisao} gravada`:`Proposta(s) ${(r.propostas||[]).join(', ')} enviada(s) para decisão`);
    }
    // 2. demais campos (prazos, observações, valor): direto, como antes
    const updates={};
    ['prazo_limite','dt_contratacao','motivo_recusa','observacao'].forEach(k=>{ if(diff[k]) updates[k]=dadosEditados[k]||null; });
    if(!docAtivo) DOC_CAMPOS.forEach(k=>{ if(diff[k]) updates[k]=dadosEditados[k]||null; });
    if(brl&&String(brl)!==String(dadosOriginais.valor_brl||'')){
      Object.assign(updates,{valor_brl:brl,valor_usd:parseFloat((brl/taxaSalvar).toFixed(2)),cotacao_registro:taxaSalvar,cotacao_data:new Date().toISOString().split('T')[0]});
    }
    if(Object.keys(updates).length){
      const {error}=await db.from('tdrs').update(updates).eq('id',tdrAtual.id);
      if(error)throw error;
      // TDR anterior à ferramenta: guarda a versão antiga (só os campos do próprio TDR)
      if(!docAtivo){
        await db.from('tdr_versoes').insert({
          tdr_id:tdrAtual.id, numero_versao:(tdrAtual.versao_atual||1)+1, fase:tdrAtual.status,
          snapshot_dados:Object.fromEntries(Object.entries({...tdrAtual,...updates}).filter(([,v])=>v===null||typeof v!=='object')),
          campos_alterados:diff, comentario, usuario_id:appState.usuario.id, autor_nome:appState.usuario.nome_completo,
        });
      }
      msgs.push('Campos do cadastro salvos');
    }
    fecharModal('modal-salvar');
    await abrirTDR(tdrAtual.id);
    renderStats();filtrar();
    toast((msgs.join('. ')||'Nada mudou')+'. Registrado com seu nome, a data e a hora.','success');
  }catch(e){toast('Erro ao salvar: '+(e.message||''),'error');}
}

function atualizarBRL(taxa,val){
  const brl=parseFloat(val)||0;
  const el=document.getElementById('usd-calc');
  if(el)el.textContent=brl>0?fmtUSD(brl/taxa):'—';
}

// ── COMENTÁRIOS ───────────────────────────────────────────────
function abrirComentario(){
  const modal=document.createElement('div');
  modal.className='modal-overlay td-ov aberto';modal.id='modal-coment-tmp';
  modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','coment-tit');
  modal.innerHTML=`<div class="modal" style="max-width:480px">
    <div class="modal-header"><h2 class="modal-title" id="coment-tit" style="margin:0">Adicionar comentário de revisão</h2>
      <button class="modal-close" type="button" aria-label="Fechar" onclick="document.getElementById('modal-coment-tmp').remove()">${tdIc('fechar')}</button></div>
    <div class="modal-body">
      <div class="form-group"><label class="form-label" for="coment-campo">Campo ou seção</label>
        <input class="form-control" id="coment-campo" placeholder="Ex.: Objeto, Qualificação, Valor"></div>
      <div class="form-group"><label class="form-label" for="coment-texto">Comentário <span class="obrig">*</span></label>
        <textarea class="form-control" id="coment-texto" rows="4" placeholder="Descreva o ajuste necessário."></textarea></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="document.getElementById('modal-coment-tmp').remove()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarComent()">Salvar comentário</button>
    </div></div>`;
  document.body.appendChild(modal);
}

async function salvarComent(){
  const texto=document.getElementById('coment-texto').value.trim();
  if(!texto||!tdrAtual){toast('Preencha o comentário.','error');return;}
  await db.from('tdr_comentarios').insert({
    tdr_id:tdrAtual.id,usuario_id:appState.usuario.id,
    campo:document.getElementById('coment-campo').value.trim()||null,
    comentario:texto,resolvido:false
  });
  document.getElementById('modal-coment-tmp')?.remove();
  toast('Comentário adicionado!','success');
  setTimeout(()=>abrirTDR(tdrAtual.id),400);
}

async function resolverComent(id){
  await db.from('tdr_comentarios').update({resolvido:true}).eq('id',id);
  toast('Comentário resolvido.','success');
  setTimeout(()=>abrirTDR(tdrAtual.id),300);
}

function _mostrarProgressoAgente(){
  document.getElementById('agente-overlay')?.remove();

  const overlay=document.createElement('div');
  overlay.id='agente-overlay';
  overlay.style.cssText=`
    position:absolute;inset:0;z-index:999;
    background:linear-gradient(160deg,#fefcf8 0%,#f5f0e8 100%);
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    gap:20px;border-radius:var(--raio-lg);backdrop-filter:blur(4px);
    font-family:inherit;
  `;

  const MONKEY_SVG = `
  <style>
    @keyframes _detetive-flutua{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
    @keyframes _detetive-pisca{0%,86%,100%{transform:scaleY(1)}90%{transform:scaleY(0.07)}}
    @keyframes _detetive-lupa-scan{0%,100%{transform:rotate(-10deg) translate(0,0)}50%{transform:rotate(10deg) translate(8px,-5px)}}
    @keyframes _detetive-lupa-lendo{0%,100%{transform:rotate(-4deg) translateX(0)}50%{transform:rotate(-4deg) translateX(10px)}}
    @keyframes _detetive-lupa-analisa{0%,100%{transform:rotate(-18deg) scale(1)}50%{transform:rotate(-18deg) scale(1.1)}}
    @keyframes _detetive-lupa-salva{0%{transform:rotate(-10deg) translate(0,0)}100%{transform:rotate(28deg) translate(20px,-24px);opacity:0}}
    @keyframes _detetive-bigode-twitch{0%,80%,100%{transform:scaleX(1)}84%,94%{transform:scaleX(1.09)}}
    @keyframes _detetive-ombro{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
    @keyframes _detetive-chapeu-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
    @keyframes _shimmer-lupa{0%,100%{opacity:0.3}50%{opacity:0.9}}
    @keyframes _nariz-fremi{0%,82%,100%{transform:scaleY(1)}87%{transform:scaleY(1.08)}}
    @keyframes _detetive-corpo-respira{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.02)}}
  </style>
  <svg id="detetive-svg" width="190" height="200" viewBox="0 0 190 200" fill="none" xmlns="http://www.w3.org/2000/svg"
    style="filter:drop-shadow(0 12px 32px rgba(80,40,0,0.18));animation:_detetive-flutua 3.2s ease-in-out infinite">

    <!-- ===== CORPO / POLO (branco como na imagem) ===== -->
    <!-- Corpo grande e redondo -->
    <ellipse cx="95" cy="162" rx="52" ry="38" fill="#f0ede8" style="animation:_detetive-corpo-respira 4s ease-in-out infinite;transform-origin:95px 162px"/>
    <!-- gola polo -->
    <path d="M 75 128 Q 95 122 115 128 L 118 138 Q 95 132 72 138 Z" fill="#e0ddd8"/>
    <path d="M 83 128 Q 95 124 107 128 L 107 136 Q 95 130 83 136 Z" fill="#f8f7f5"/>
    <!-- botão gola -->
    <circle cx="95" cy="133" r="2" fill="#ccc"/>
    <!-- ombros -->
    <ellipse cx="44" cy="148" rx="18" ry="13" fill="#ece9e4" style="animation:_detetive-ombro 2.4s ease-in-out infinite"/>
    <ellipse cx="146" cy="148" rx="18" ry="13" fill="#ece9e4" style="animation:_detetive-ombro 2.4s ease-in-out infinite 0.5s"/>
    <!-- sombra embaixo do corpo -->
    <ellipse cx="95" cy="196" rx="42" ry="5" fill="rgba(0,0,0,0.08)"/>

    <!-- ===== BRAÇO ESQUERDO ===== -->
    <g id="braco-esq">
      <path d="M 46 148 Q 26 158 18 172" stroke="#e8e4de" stroke-width="18" stroke-linecap="round" fill="none"/>
      <!-- patinha -->
      <ellipse cx="16" cy="176" rx="11" ry="8" fill="#b8906a"/>
      <ellipse cx="10" cy="177" rx="3.5" ry="2.5" fill="#a07858"/>
      <ellipse cx="16" cy="180" rx="3.5" ry="2.5" fill="#a07858"/>
      <ellipse cx="22" cy="177" rx="3.5" ry="2.5" fill="#a07858"/>
    </g>

    <!-- ===== BRAÇO DIREITO + LUPA ===== -->
    <g id="braco-dir" style="animation:_detetive-lupa-scan 2.8s ease-in-out infinite">
      <path d="M 144 148 Q 162 156 168 168" stroke="#e8e4de" stroke-width="18" stroke-linecap="round" fill="none"/>
      <!-- patinha -->
      <ellipse cx="170" cy="172" rx="11" ry="8" fill="#b8906a"/>
      <!-- LUPA dourada -->
      <g transform="translate(156,152)">
        <circle cx="16" cy="16" r="16" stroke="#c8960a" stroke-width="4.5" fill="none"/>
        <circle cx="16" cy="16" r="12.5" fill="rgba(200,230,255,0.20)"/>
        <!-- brilho vidro -->
        <ellipse cx="11" cy="10" rx="4.5" ry="3" fill="white" opacity="0.6" style="animation:_shimmer-lupa 2.2s ease-in-out infinite"/>
        <ellipse cx="20" cy="8" rx="2" ry="1.2" fill="white" opacity="0.35"/>
        <!-- cabo -->
        <line x1="27" y1="27" x2="38" y2="40" stroke="#8B5E00" stroke-width="5.5" stroke-linecap="round"/>
        <rect x="35" y="37" width="11" height="6" rx="3" fill="#c8960a" transform="rotate(42 35 37)"/>
      </g>
    </g>

    <!-- ===== PESCOÇO (grosso e curto) ===== -->
    <rect x="74" y="110" width="42" height="20" rx="10" fill="#a87848"/>

    <!-- ===== CABEÇA (grande e retangular — Capivara Dica) ===== -->
    <!-- Forma principal: larga e alta -->
    <rect x="34" y="42" width="122" height="80" rx="28" fill="#b8844e"/>
    <!-- Topo levemente côncavo (característica da capivara) -->
    <path d="M 34 58 Q 95 48 156 58" stroke="#c49060" stroke-width="3" fill="none"/>
    <!-- tom mais claro nas bochechas/laterais -->
    <ellipse cx="48" cy="88" rx="16" ry="20" fill="#c49060" opacity="0.5"/>
    <ellipse cx="142" cy="88" rx="16" ry="20" fill="#c49060" opacity="0.5"/>

    <!-- ===== ORELHAS (pequenas, arredondadas, na lateral) ===== -->
    <ellipse cx="38" cy="72" rx="13" ry="12" fill="#a07040"/>
    <ellipse cx="38" cy="72" rx="8" ry="7" fill="#c49060"/>
    <ellipse cx="152" cy="72" rx="13" ry="12" fill="#a07040"/>
    <ellipse cx="152" cy="72" rx="8" ry="7" fill="#c49060"/>

    <!-- ===== FOCINHO (enorme e quadrado — o mais característico) ===== -->
    <!-- base do focinho -->
    <rect x="54" y="85" width="82" height="42" rx="16" fill="#d4a070"/>
    <!-- divisão superior/inferior do focinho -->
    <line x1="54" y1="99" x2="136" y2="99" stroke="#c08850" stroke-width="1.5" opacity="0.5"/>
    <!-- NARIZ QUADRADO E LARGO -->
    <rect x="64" y="82" width="62" height="24" rx="10" fill="#e0b888" style="animation:_nariz-fremi 3.5s ease-in-out infinite;transform-origin:95px 94px"/>
    <rect x="72" y="85" width="46" height="18" rx="8" fill="#d4a870"/>
    <!-- narinas grandes e expressivas -->
    <ellipse cx="82" cy="93" rx="7" ry="6" fill="#3a1e08" opacity="0.8"/>
    <ellipse cx="108" cy="93" rx="7" ry="6" fill="#3a1e08" opacity="0.8"/>
    <!-- brilho narinas -->
    <ellipse cx="80" cy="91" rx="2.5" ry="2" fill="rgba(255,255,255,0.25)"/>
    <ellipse cx="106" cy="91" rx="2.5" ry="2" fill="rgba(255,255,255,0.25)"/>
    <!-- sulco central nariz→boca -->
    <line x1="95" y1="99" x2="95" y2="113" stroke="#b07040" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
    <!-- boca -->
    <path d="M 76 113 Q 95 120 114 113" stroke="#a06030" stroke-width="2.5" fill="none" stroke-linecap="round"/>

    <!-- ===== BIGODES (longos, naturais da capivara + Poirot nas pontas) ===== -->
    <g style="animation:_detetive-bigode-twitch 4s ease-in-out infinite;transform-origin:95px 96px">
      <!-- esquerdo — 3 fios longos saindo do focinho -->
      <line x1="64" y1="89" x2="28" y2="80" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <line x1="64" y1="94" x2="26" y2="94" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <line x1="64" y1="99" x2="30" y2="107" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <!-- direito — 3 fios -->
      <line x1="126" y1="89" x2="162" y2="80" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <line x1="126" y1="94" x2="164" y2="94" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <line x1="126" y1="99" x2="160" y2="107" stroke="#2a1505" stroke-width="2" stroke-linecap="round" opacity="0.9"/>
      <!-- BIGODE POIROT nas extremidades do focinho -->
      <path d="M 64 99 Q 50 97 42 90" stroke="#1a0800" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <path d="M 126 99 Q 140 97 148 90" stroke="#1a0800" stroke-width="3.2" stroke-linecap="round" fill="none"/>
      <!-- pontas enroladas para cima -->
      <path d="M 42 90 Q 38 87 40 84 Q 42 81 46 84" stroke="#1a0800" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      <path d="M 148 90 Q 152 87 150 84 Q 148 81 144 84" stroke="#1a0800" stroke-width="2.4" stroke-linecap="round" fill="none"/>
    </g>

    <!-- ===== OLHOS (pequenos, expressivos, bem separados) ===== -->
    <g style="animation:_detetive-pisca 4.5s ease-in-out infinite">
      <!-- olho esq -->
      <ellipse cx="68" cy="68" rx="11" ry="12" fill="#2a1608"/>
      <circle cx="68" cy="68" r="9" fill="#1a0e04"/>
      <ellipse cx="65" cy="64" rx="3.5" ry="2.5" fill="white" opacity="0.7"/>
      <ellipse cx="72" cy="66" rx="1.5" ry="1" fill="white" opacity="0.4"/>
      <!-- olho dir -->
      <ellipse cx="122" cy="68" rx="11" ry="12" fill="#2a1608"/>
      <circle cx="122" cy="68" r="9" fill="#1a0e04"/>
      <ellipse cx="119" cy="64" rx="3.5" ry="2.5" fill="white" opacity="0.7"/>
      <ellipse cx="126" cy="66" rx="1.5" ry="1" fill="white" opacity="0.4"/>
    </g>
    <!-- sobrancelhas expressivas -->
    <path id="sobrancelha-e" d="M 57 55 Q 68 50 79 54" stroke="#3a1e08" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path id="sobrancelha-d" d="M 111 54 Q 122 50 133 55" stroke="#3a1e08" stroke-width="3" stroke-linecap="round" fill="none"/>

    <!-- ===== CHAPÉU FLAT CAP estilo Dica (não fedora) ===== -->
    <g id="chapeu" style="animation:_detetive-chapeu-bounce 3.2s ease-in-out infinite">
      <!-- aba plana na frente -->
      <ellipse cx="95" cy="45" rx="62" ry="9" fill="#1a1a2e"/>
      <!-- copa baixa e arredondada -->
      <rect x="42" y="14" width="106" height="33" rx="14" fill="#222240"/>
      <!-- costura central -->
      <path d="M 95 14 L 95 47" stroke="#2d2d50" stroke-width="2" opacity="0.6"/>
      <ellipse cx="95" cy="14" rx="53" ry="6" fill="#2a2a45"/>
      <!-- faixa dourada -->
      <rect x="42" y="41" width="106" height="7" rx="0" fill="#9B7316"/>
      <rect x="88" y="41" width="14" height="7" fill="#B88820"/>
      <!-- sombra -->
      <rect x="42" y="14" width="106" height="10" rx="14" fill="#2d2d50" opacity="0.6"/>
    </g>

    <!-- ===== ELEMENTOS POR ETAPA ===== -->
    <g id="etapa-envelope" opacity="0" style="transition:opacity .5s">
      <rect x="2" y="155" width="26" height="18" rx="3" fill="#22c55e" transform="rotate(-8 2 155)"/>
      <path d="M 2 155 L 15 164 L 28 155" stroke="white" stroke-width="1.8" fill="none" transform="rotate(-8 2 155)"/>
    </g>
    <g id="etapa-doc" opacity="0" style="transition:opacity .5s">
      <rect x="4" y="148" width="22" height="30" rx="3" fill="white" stroke="#e0d8cc" stroke-width="1.2"/>
      <line x1="8" y1="155" x2="22" y2="155" stroke="#ccc" stroke-width="1.5"/>
      <line x1="8" y1="160" x2="22" y2="160" stroke="#ccc" stroke-width="1.5"/>
      <line x1="8" y1="165" x2="18" y2="165" stroke="#ccc" stroke-width="1.5"/>
      <line x1="8" y1="170" x2="21" y2="170" stroke="#ccc" stroke-width="1.5"/>
    </g>
    <g id="etapa-gear" opacity="0" style="transition:opacity .5s">
      <circle cx="15" cy="162" r="13" fill="none" stroke="#6366f1" stroke-width="2.8" stroke-dasharray="5 2"/>
      <circle cx="15" cy="162" r="6" fill="#6366f1" opacity="0.8"/>
    </g>
    <g id="etapa-check" opacity="0" style="transition:opacity .5s">
      <circle cx="15" cy="162" r="13" fill="#22c55e"/>
      <path d="M 8 162 L 13 169 L 23 154" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </g>

    <!-- ===== BALÃO DE FALA ===== -->
    <g id="balao-fala" opacity="0" style="transition:opacity .4s">
      <rect x="110" y="12" width="68" height="30" rx="10" fill="white" stroke="#e5e7eb" stroke-width="1.5"/>
      <path d="M 122 42 L 128 52 L 134 42" fill="white" stroke="#e5e7eb" stroke-width="1.5" stroke-linejoin="round"/>
      <text id="balao-texto" x="144" y="31" text-anchor="middle" font-size="10" fill="#374151" font-weight="700"></text>
    </g>
  </svg>`;

  overlay.innerHTML=`
    <style>
      #agente-overlay { font-family: inherit; }
      .detetive-wrap { position:relative; display:flex; align-items:center; justify-content:center; margin-bottom:4px; }
      .detetive-titulo {
        font-size:16px;font-weight:800;color:#1a1a2e;letter-spacing:-0.3px;
        text-align:center;
      }
      .detetive-subtitulo {
        font-size:12px;color:#6b7280;text-align:center;min-height:20px;
        font-style:italic;transition:opacity .3s;
      }
      .detetive-barra-wrap { width:300px;max-width:80% }
      .detetive-barra-track {
        height:8px;background:#e5e7eb;border-radius:99px;overflow:hidden;
        box-shadow:inset 0 1px 3px rgba(0,0,0,0.08);
      }
      .detetive-barra-fill {
        height:100%;width:0%;
        background:linear-gradient(90deg,#8B6914,#f59e0b,#fcd34d);
        border-radius:99px;
        transition:width 0.7s cubic-bezier(.4,0,.2,1);
        box-shadow:0 0 8px rgba(251,191,36,0.5);
      }
      .detetive-dots { display:flex;gap:8px;align-items:center }
      .detetive-dot {
        display:flex;align-items:center;gap:5px;
        font-size:10px;color:#9ca3af;font-weight:500;
        transition:color .4s;
      }
      .detetive-dot.ativo { color:#1a1a2e; font-weight:700; }
      .detetive-dot.feito { color:#16a34a; }
      .detetive-dot-circle {
        width:8px;height:8px;border-radius:50%;
        background:#e5e7eb;flex-shrink:0;transition:background .4s,box-shadow .4s;
      }
      .detetive-dot.ativo .detetive-dot-circle {
        background:#f59e0b;
        box-shadow:0 0 6px rgba(245,158,11,0.6);
      }
      .detetive-dot.feito .detetive-dot-circle { background:#22c55e; }
      .detetive-sep { font-size:10px;color:#d1d5db }
    </style>

    <div class="detetive-wrap">${MONKEY_SVG}</div>

    <div>
      <div class="detetive-titulo">Capivara Detetive analisando seu TDR…</div>
      <div class="detetive-subtitulo" id="agente-etapa">Preparando a investigação...</div>
    </div>

    <div class="detetive-barra-wrap">
      <div class="detetive-barra-track">
        <div id="agente-barra" class="detetive-barra-fill"></div>
      </div>
    </div>

    <div class="detetive-dots" id="agente-etapas-lista">
      ${['Submetendo','Lendo','Analisando','Salvando'].map((e,i)=>`
        <div class="detetive-dot" id="dot-${i}">
          <div class="detetive-dot-circle" id="dot-circle-${i}"></div>${e}
        </div>
        ${i<3?'<div class="detetive-sep">›</div>':''}
      `).join('')}
    </div>`;

  // Inserir na caixa branca do modal (não no backdrop — setar relative no backdrop
  // derrubaria o position:fixed dele e faria o modal sair da viewport)
  const modalOverlay=document.getElementById('modal-tdr');
  const modal=modalOverlay?.querySelector('.modal');
  if(modal)modal.style.position='relative';
  modal?.appendChild(overlay);
  return overlay;
}

function _atualizarProgressoAgente(etapa, pct){
  const barra=document.getElementById('agente-barra');
  const etapaEl=document.getElementById('agente-etapa');

  const msgs=[
    'Hm... deixa eu ver esse documento!',
    'Fascinante... lendo cada cláusula...',
    'Eureka! Encontrei algo suspeito aqui...',
    'Arquivando o relatório final...'
  ];
  const balaoTexts=['Submetendo!','Lendo...','Aha!','Salvo! ✓'];
  const sobrancelhas=[
    // etapa 0: neutro/concentrado
    {e:'M 60 58 Q 68 54 76 57', d:'M 84 57 Q 92 54 100 58'},
    // etapa 1: franzido (lendo)
    {e:'M 60 56 Q 68 56 76 58', d:'M 84 58 Q 92 56 100 56'},
    // etapa 2: surpreso (aha!)
    {e:'M 60 54 Q 68 50 76 53', d:'M 84 53 Q 92 50 100 54'},
    // etapa 3: satisfeito
    {e:'M 60 58 Q 68 55 76 58', d:'M 84 58 Q 92 55 100 58'},
  ];
  const lupas=[
    '_detetive-lupa-scan',
    '_detetive-lupa-lendo',
    '_detetive-lupa-analisa',
    '_detetive-lupa-salva',
  ];
  const etapaEls=['etapa-envelope','etapa-doc','etapa-gear','etapa-check'];

  if(barra)barra.style.width=pct+'%';
  if(etapaEl)etapaEl.textContent=msgs[etapa]||'';

  // Dots
  for(let i=0;i<4;i++){
    const dot=document.getElementById(`dot-${i}`);
    if(!dot)continue;
    dot.className='detetive-dot'+(i<etapa?' feito':i===etapa?' ativo':'');
  }

  // Sobrancelhas
  const sb=sobrancelhas[etapa];
  if(sb){
    const se=document.getElementById('sobrancelha-e');
    const sd=document.getElementById('sobrancelha-d');
    if(se)se.setAttribute('d',sb.e);
    if(sd)sd.setAttribute('d',sb.d);
  }

  // Animação da lupa
  const bracoDirEl=document.getElementById('braco-dir');
  if(bracoDirEl){
    lupas.forEach(l=>bracoDirEl.style.animation='');
    bracoDirEl.style.animation=`${lupas[etapa]} 2.5s ease-in-out infinite`;
  }

  // Elementos por etapa
  etapaEls.forEach((id,i)=>{
    const el=document.getElementById(id);
    if(el)el.style.opacity=i===etapa?'1':'0';
  });

  // Balão de fala
  const balao=document.getElementById('balao-fala');
  const balaoTxt=document.getElementById('balao-texto');
  if(balao&&balaoTxt){
    balaoTxt.textContent=balaoTexts[etapa]||'';
    balao.style.opacity='1';
    setTimeout(()=>{ if(balao)balao.style.opacity='0'; },2200);
  }
}

// ── FASE DO TDR (20261129_tdr_00_fluxo_fases) ──────────────────
// A fase muda só no servidor: a Edge Function tdr-fase confere a senha e chama
// fn_tdr_mudar_fase, que valida quem pode, grava tdr_acoes e avisa a equipe no sino.
function tdrErroTexto(erro){
  const m=String(erro||'Erro ao mudar a fase.');
  return m.replace(/^[A-Z][A-Z_]+:\s*/,'');  // código do erro do banco (TDR_FASE, MODELO_PENDENTE…) sai; fica a frase
}
async function faseTDR(para,op={}){
  if(!tdrAtual)return;
  const tdrId=tdrAtual.id, numero=tdrAtual.numero;
  const {data:hash,error:eH}=await db.rpc('fn_tdr_hash',{p_tdr:tdrId});
  if(eH||!hash){toast('Não foi possível conferir o TDR: '+(eH?.message||'sem acesso'),'error');return;}
  pedirSenhaServidor(op.titulo||('Mudar para '+(FASES_LABELS[para]||para)),
    op.sub||`TDR ${numero} → ${FASES_LABELS[para]||para}`,
    async senha=>{
      const {data:{session}}=await db.auth.getSession();
      const res=await fetch(`${SUPABASE_URL}/functions/v1/tdr-fase`,{
        method:'POST',
        headers:{'Content-Type':'application/json','apikey':SUPABASE_ANON_KEY,'Authorization':'Bearer '+(session?.access_token||'')},
        body:JSON.stringify({tdr_id:tdrId,para,motivo:op.motivo||null,dt:op.dt||null,hash,senha}),
      });
      return await res.json().catch(()=>({ok:false,erro:'Resposta inválida do servidor.'}));
    },
    async ()=>{
      const extra={status:para};
      if(para==='pendente_correcao'&&op.motivo)extra.motivo_recusa=op.motivo;
      if(para==='contratado'&&op.dt)extra.dt_contratacao=op.dt;
      const idx=todosTDRs.findIndex(x=>x.id===tdrId);
      if(idx>=0)Object.assign(todosTDRs[idx],extra);
      if(tdrAtual&&tdrAtual.id===tdrId)Object.assign(tdrAtual,extra);
      renderStats();filtrar();
      if(para==='submetido'){await rodarAgente(tdrId);return;}
      fecharModal('modal-tdr');
      toast(op.ok||`TDR ${numero}: ${FASES_LABELS[para]||para}. Registrado em seu nome, com data e hora.`,'success');
    });
}

// Análise do agente logo depois da submissão (ou "Analisar de novo"): a fase sai do servidor
async function rodarAgente(tdrId){
  _mostrarProgressoAgente();
  _atualizarProgressoAgente(0,8);
  const timerEtapa1=setTimeout(()=>_atualizarProgressoAgente(1,28),800);
  const timerEtapa2=setTimeout(()=>_atualizarProgressoAgente(2,52),2200);
  const timerEtapa3=setTimeout(()=>_atualizarProgressoAgente(2,78),6000);
  try{
    const {data:{session}}=await db.auth.getSession();
    const res=await fetch(`${SUPABASE_URL}/functions/v1/analisar-tdr`,{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':SUPABASE_ANON_KEY,'Authorization':'Bearer '+(session?.access_token||'')},
      body:JSON.stringify({tdr_id:tdrId}),
    });
    const resultado=await res.json();
    if(!res.ok)throw new Error(resultado.error||'Erro na análise');

    clearTimeout(timerEtapa1);clearTimeout(timerEtapa2);clearTimeout(timerEtapa3);
    _atualizarProgressoAgente(3,92);
    await new Promise(r=>setTimeout(r,600));
    _atualizarProgressoAgente(3,100);
    await new Promise(r=>setTimeout(r,500));
    document.getElementById('agente-overlay')?.remove();

    const idx=todosTDRs.findIndex(t=>t.id===tdrId);
    if(idx>=0)todosTDRs[idx].status=resultado.novo_status_tdr;
    if(tdrAtual&&tdrAtual.id===tdrId)tdrAtual.status=resultado.novo_status_tdr;
    renderStats();filtrar();

    _iaFeito=false;
    await abrirTDR(tdrId);
    const tabBtn=document.getElementById('tab-btn-ia');
    if(tabBtn){tabBtn.click();}else{aba('ia',null);analisarComIA(true);}
  }catch(e){
    clearTimeout(timerEtapa1);clearTimeout(timerEtapa2);clearTimeout(timerEtapa3);
    document.getElementById('agente-overlay')?.remove();
    console.error('[AGENTE]',e);
    // o TDR continua "Submetido" (a submissão já foi registrada)
    toast('A análise do agente não terminou ('+(e.message||'erro')+'). O TDR ficou "Submetido": tente "Analisar de novo" ou peça à coordenação para abrir a avaliação.','error');
    if(tdrAtual&&tdrAtual.id===tdrId)await abrirTDR(tdrId);
  }
}

// ── ENVIAR PARA LICITAÇÃO, prorrogar, resultado e relançar: js/tdr-licitacao.js ──

// ── REGISTRAR CONTRATAÇÃO (em_licitacao → contratado) ────────
async function abrirContratado(){
  if(!tdrAtual)return;
  const cont=document.getElementById('contratado-conteudo');
  document.getElementById('contratado-data').value=new Date().toISOString().slice(0,10);
  cont.innerHTML='<div class="td-carrega"><span class="td-giro"></span>Carregando contratos…</div>';
  document.getElementById('modal-contratado').classList.add('aberto');

  try{
    // Contratos já vinculados a este TDR + contratos sem TDR (disponíveis para vincular)
    const [{data:vinculados},{data:disponiveis}]=await Promise.all([
      db.from('contratos').select('id,numero,valor_total_brl,status').eq('tdr_id',tdrAtual.id),
      db.from('contratos').select('id,numero,valor_total_brl,status,fornecedores(nome)').is('tdr_id',null).order('criado_em',{ascending:false})
    ]);
    const vinc=vinculados||[], disp=disponiveis||[];

    let html='';
    if(vinc.length){
      html+=`<div class="td-rot">Contrato vinculado a este TDR</div><div class="td-lista">`;
      html+=vinc.map(c=>`<div class="td-item">
        <span class="td-mono" style="font-weight:600">${esc(c.numero)}</span>
        <span class="td-cresce td-mono">${fmtBRL(c.valor_total_brl||0)}</span>
        <span class="td-peq">${esc(c.status||'')}</span>
      </div>`).join('')+`</div>`;
      html+=`<input type="hidden" id="contratado-contrato-id" value="">`;
    } else {
      html+=`<div class="form-group">
        <label class="form-label" for="contratado-contrato-id">Vincular contrato existente</label>
        <select class="form-control" id="contratado-contrato-id">
          <option value="">Selecionar contrato cadastrado…</option>
          ${disp.map(c=>`<option value="${c.id}">${esc(c.numero)} · ${esc(c.fornecedores?.nome||'sem fornecedor')} · ${fmtBRL(c.valor_total_brl||0)}</option>`).join('')}
        </select>
        <div class="form-hint">Nenhum contrato vinculado ainda. Selecione um já cadastrado ou cadastre em
          <a href="contratos.html">Contratos</a> escolhendo este TDR.</div>
      </div>`;
    }
    cont.innerHTML=html;
  }catch(e){
    console.error('[CONTRATADO] Erro ao carregar contratos:',e);
    cont.innerHTML=`<div class="alert alert-warning">${tdIc('alerta')}<div>Erro ao carregar contratos.</div></div>`;
  }
}

async function confirmarContratado(){
  if(!tdrAtual)return;
  const sel=document.getElementById('contratado-contrato-id');
  const contratoId=sel?sel.value:'';
  const dtContratacao=document.getElementById('contratado-data').value;
  if(!dtContratacao){toast('Informe a data da contratação.','error');return;}

  // Se há select (nenhum vinculado), exigir escolha de contrato
  if(sel && sel.tagName==='SELECT' && !contratoId){
    toast('Selecione um contrato para vincular, ou cadastre na aba Contratos.','error');return;
  }

  fecharModal('modal-contratado');
  // Vincular o contrato escolhido ao TDR (fica no histórico do contrato); a fase muda no servidor, com a senha
  if(contratoId){
    const {error:cErr}=await db.from('contratos').update({tdr_id:tdrAtual.id}).eq('id',contratoId);
    if(cErr){toast('Falha ao vincular o contrato: '+cErr.message,'error');return;}
  }
  faseTDR('contratado',{dt:dtContratacao,titulo:'Registrar contratação',ok:'Contratação registrada.'});
}

// ── PAINEL DE ECONOMIA / LIBERAÇÃO DE SALDO ──────────────────
// Renderiza o bloco "Economia do processo" na aba Financeiro do modal do TDR.
// Economia = valor planejado (TDR) − valor firmado (Σ contratos). Fica RESERVADA
// ao TDR até coordenação/super admin liberá-la para o saldo livre da atividade.
function painelEconomiaTDR(t, liberacoes, taxa, eCoordenador){
  const conts = t.contratos||[];
  const isContratado = t.status==='contratado';
  if(!isContratado && !conts.length) return '';

  const planejado = parseFloat(t.valor_brl||0);
  const firmado = conts.reduce((s,c)=>s+parseFloat(c.valor_total_brl||0),0);
  const economia = planejado - firmado;

  const libs = (liberacoes||[]).slice().sort((a,b)=> new Date(a.criado_em)-new Date(b.criado_em));
  const ativa = libs.find(l=>l.status==='ativo');

  let estadoBadge='', estadoTxt='';
  if(economia<=0){
    estadoBadge = `<span class="td-selo td-c-alerta">Sem economia</span>`;
    estadoTxt = economia<0 ? 'O contrato ficou acima do valor planejado do TDR: não há saldo a liberar.' : 'Contrato firmado no valor exato do planejado.';
  } else if(ativa){
    estadoBadge = `<span class="td-selo td-c-ok">Liberada</span>`;
    estadoTxt = 'Economia liberada para o saldo livre da atividade.';
  } else {
    estadoBadge = `<span class="td-selo td-c-info">Reservada</span>`;
    estadoTxt = 'Economia ainda reservada a este TDR: não conta no saldo livre da atividade.';
  }

  const hist = libs.length ? `<div style="margin-top:16px">
    <div class="td-rot">Histórico de liberações</div>
    ${libs.map(l=>{
      const estornada = l.status==='revertido';
      return `<div class="td-lib ${estornada?'td-c-alerta':'td-c-ok'}">
        <div class="td-lin" style="justify-content:space-between">
          <span class="td-lib-tit">${estornada?'Estornada':'Liberada'} · <span class="td-mono">${fmtBRL(l.valor_liberado_brl)}</span></span>
          <span class="td-peq">${fmtData(l.criado_em)}</span>
        </div>
        <div class="td-peq" style="margin-top:4px">Por ${esc(l.autorizou?.nome_completo||'—')} · ${esc(l.motivo||'')}</div>
        ${estornada?`<div class="td-lib-est">Estorno por ${esc(l.reverteu?.nome_completo||'—')} em ${fmtData(l.revertido_em)} · ${esc(l.motivo_reversao||'')}</div>`:''}
      </div>`;
    }).join('')}
  </div>` : '';

  let acoes='';
  if(eCoordenador && isContratado){
    if(economia>0 && !ativa){
      acoes = `<button class="btn btn-sm td-btn-cor td-c-ok" style="margin-top:12px" onclick="abrirLiberarSaldo()">${tdIc('check')}Liberar saldo para a atividade</button>`;
    } else if(ativa){
      acoes = `<button class="btn btn-sm btn-secondary" style="margin-top:12px" onclick="abrirEstornarSaldo('${ativa.id}')">${tdIc('desfazer')}Estornar liberação</button>`;
    }
  } else if(!eCoordenador && economia>0 && !ativa && isContratado){
    acoes = `<p class="td-peq" style="margin:10px 0 0">Somente coordenação ou super admin liberam o saldo.</p>`;
  }

  return `<section class="td-sec">
    <div class="td-sec-cab"><h3 class="td-sec-tit">${tdIc('balanca')}Economia do processo</h3>${estadoBadge}</div>
    <div class="td-tres">
      <div><small>Planejado (TDR)</small><b>${fmtBRL(planejado)}</b></div>
      <div><small>Firmado (contrato)</small><b>${fmtBRL(firmado)}</b></div>
      <div class="${economia>0?'pos':economia<0?'neg':''}"><small>Economia</small><b>${fmtBRL(economia)}</b></div>
    </div>
    <p class="td-peq" style="margin:8px 0 0">${estadoTxt}</p>
    ${acoes}
    ${hist}
  </section>`;
}

function abrirLiberarSaldo(){
  if(!tdrAtual)return;
  const conts = tdrAtual.contratos||[];
  const planejado = parseFloat(tdrAtual.valor_brl||0);
  const firmado = conts.reduce((s,c)=>s+parseFloat(c.valor_total_brl||0),0);
  const economia = planejado - firmado;
  if(economia<=0){toast('Não há economia a liberar.','warning');return;}
  document.getElementById('liberar-saldo-justificativa').value='';
  document.getElementById('liberar-saldo-resumo').innerHTML=`
    <div class="td-tres">
      <div><small>Planejado</small><b>${fmtBRL(planejado)}</b></div>
      <div><small>Firmado</small><b>${fmtBRL(firmado)}</b></div>
      <div class="pos"><small>A liberar</small><b>${fmtBRL(economia)}</b></div>
    </div>`;
  document.getElementById('modal-liberar-saldo').classList.add('aberto');
}

async function confirmarLiberarSaldo(){
  if(!tdrAtual)return;
  const just = document.getElementById('liberar-saldo-justificativa').value.trim();
  if(!just){toast('A justificativa é obrigatória.','error');return;}
  fecharModal('modal-liberar-saldo');
  const tdrId = tdrAtual.id, tdrNum = tdrAtual.numero;
  pedirSenhaTDR('Liberar saldo',`TDR ${tdrNum} — economia → atividade`, async()=>{
    try{
      // US$ = R$ ÷ PTAX do dia, calculado no banco (trg_encerramento_ptax, rem_09) — cotação nunca vem do navegador
      const {error} = await db.rpc('fn_liberar_economia_tdr',{p_tdr_id:tdrId,p_justificativa:just,p_taxa:null});
      if(error)throw new Error(error.message);
      toast('Saldo liberado para a atividade.','success');
      abrirTDR(tdrId);
    }catch(e){
      console.error('[LIBERAR SALDO] Erro:',e);
      toast('Erro ao liberar saldo: '+(e.message||JSON.stringify(e)),'error');
    }
  });
}

let _estornoLibId=null;
function abrirEstornarSaldo(libId){
  _estornoLibId=libId;
  document.getElementById('estornar-saldo-motivo').value='';
  document.getElementById('modal-estornar-saldo').classList.add('aberto');
}

async function confirmarEstornarSaldo(){
  const motivo = document.getElementById('estornar-saldo-motivo').value.trim();
  if(!motivo){toast('O motivo do estorno é obrigatório.','error');return;}
  if(!_estornoLibId)return;
  fecharModal('modal-estornar-saldo');
  const tdrId = tdrAtual?.id, tdrNum = tdrAtual?.numero||'', libId = _estornoLibId;
  pedirSenhaTDR('Estornar liberação',`TDR ${tdrNum} — valor volta a reservado`, async()=>{
    try{
      const {error} = await db.rpc('fn_estornar_economia_tdr',{p_encerramento_id:libId,p_motivo:motivo});
      if(error)throw new Error(error.message);
      toast('Liberação estornada.','success');
      if(tdrId)abrirTDR(tdrId);
    }catch(e){
      console.error('[ESTORNAR SALDO] Erro:',e);
      toast('Erro ao estornar: '+(e.message||JSON.stringify(e)),'error');
    }
  });
}

// ── DEVOLVER PARA AJUSTES ────────────────────────────────────
function abrirDevolver(){
  document.getElementById('devolver-motivo').value='';
  document.getElementById('modal-devolver').classList.add('aberto');
}

async function executarDevolucao(){
  const motivo=document.getElementById('devolver-motivo').value.trim();
  if(motivo.length<20){toast('Escreva o motivo da devolução (pelo menos 20 caracteres).','error');return;}
  if(!tdrAtual)return;

  fecharModal('modal-devolver');
  faseTDR('pendente_correcao',{motivo,titulo:'Confirmar devolução',sub:`TDR ${tdrAtual.numero} volta para correção`,
    ok:'TDR devolvido para correção. A equipe do TDR foi avisada.'});
}
// ── SISTEMA DE SENHA PARA TDRs ───────────────────────────────
function pedirSenhaTDR(titulo,subtitulo,callback){
  document.getElementById('senha-tdr-titulo').textContent=titulo;
  document.getElementById('senha-tdr-sub').textContent=(subtitulo?subtitulo+' · ':'')+'Digite sua senha para confirmar.';
  document.getElementById('senha-tdr-input').value='';
  document.getElementById('senha-tdr-erro').style.display='none';
  senhaTDRCallback=callback;
  document.getElementById('modal-senha-tdr').classList.add('aberto');
}

// Senha conferida NO SERVIDOR (fase do TDR): enviar(senha) devolve a resposta da Edge Function;
// senha errada mantém a janela aberta; deu certo ⇒ fecha e chama depois(resposta).
function pedirSenhaServidor(titulo,subtitulo,enviar,depois){
  pedirSenhaTDR(titulo,subtitulo,null);
  senhaTDRServidor=enviar; senhaTDRDepois=depois;
}
async function confirmarSenhaTDR(){
  const senha=document.getElementById('senha-tdr-input').value;
  if(!senha){toast('Digite sua senha.','error');return;}
  const btn=document.getElementById('senha-tdr-btn');
  btn.textContent='Verificando...';btn.disabled=true;
  if(senhaTDRServidor){
    const enviar=senhaTDRServidor, depois=senhaTDRDepois;
    let r;
    try{ r=await enviar(senha); }catch(e){ r={ok:false,erro:e.message}; }
    if(r&&r.erro==='SENHA_INVALIDA'){
      document.getElementById('senha-tdr-erro').style.display='flex';
      document.getElementById('senha-tdr-input').value='';
      document.getElementById('senha-tdr-input').focus();
      btn.textContent='Confirmar';btn.disabled=false;
      return;
    }
    fecharSenhaTDR();
    if(r&&r.erro==='SENHA_BLOQUEADA'){
      const ate=r.bloqueado_ate?new Date(r.bloqueado_ate).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'alguns minutos';
      toast('Muitas tentativas com a senha errada. Tente de novo depois de '+ate+'.','error');return;
    }
    if(!r||!r.ok){toast(tdrErroTexto(r&&r.erro),'error');return;}
    if(depois){ try{ await depois(r); }catch(e){ toast('Erro: '+(e.message||e),'error'); } }
    return;
  }
  try{
    // Pegar e-mail direto da sessão Auth (não depende da tabela usuarios)
    const {data:{session}}=await db.auth.getSession();
    const email=session?.user?.email||appState.usuario?.email||appState.sessao?.user?.email;
    if(!email){
      toast('Não foi possível identificar o e-mail do usuário. Faça login novamente.','error');
      btn.textContent='Confirmar';btn.disabled=false;
      return;
    }

    const {data:authData,error:authErr}=await db.auth.signInWithPassword({email,password:senha});

    if(authErr||!authData?.session){
      document.getElementById('senha-tdr-erro').style.display='flex';
      document.getElementById('senha-tdr-input').value='';
      document.getElementById('senha-tdr-input').focus();
      btn.textContent='Confirmar';btn.disabled=false;
      return;
    }

    // Usar a nova sessão diretamente (mesmo usuário, token atualizado)
    appState.sessao=authData.session;

    // Salvar callback ANTES de fecharSenhaTDR (que zera senhaTDRCallback)
    const cb=senhaTDRCallback;
    fecharSenhaTDR();
    btn.textContent='Confirmar';btn.disabled=false;

    if(cb){
      try{
        await cb();
      }catch(cbErr){
        console.error('[SENHA callback] Erro:',cbErr);
        toast('Erro ao executar ação: '+(cbErr.message||JSON.stringify(cbErr)),'error');
      }
    }
  }catch(e){
    console.error('[SENHA] Erro:',e);
    toast('Erro na verificação: '+(e.message||''),'error');
    btn.textContent='Confirmar';btn.disabled=false;
  }
}

function fecharSenhaTDR(){
  document.getElementById('modal-senha-tdr').classList.remove('aberto');
  document.getElementById('senha-tdr-input').value='';
  document.getElementById('senha-tdr-erro').style.display='none';
  const btn=document.getElementById('senha-tdr-btn');
  if(btn){btn.textContent='Confirmar';btn.disabled=false;}
  senhaTDRCallback=null; senhaTDRServidor=null; senhaTDRDepois=null;
}

// ── APAGAR TDR ────────────────────────────────────────────────
function confirmarApagarTDR(id, numero){
  pedirSenhaTDR(
    `Apagar TDR ${numero}`,
    'Ação irreversível: o TDR e todos os seus dados serão removidos permanentemente',
    async () => {
      try {
        // Exclusão via função RPC (super_admin only) — trata registros filhos e
        // a regra de imutabilidade de tdr_acoes no servidor
        const { error } = await db.rpc('apagar_tdr', { p_tdr_id: id });
        if (error) {
          console.error('[APAGAR TDR] Erro:', error);
          throw new Error(error.message||'Erro ao apagar TDR. Verifique as políticas de acesso.');
        }

        // Remover do cache local e atualizar UI
        todosTDRs = todosTDRs.filter(t => t.id !== id);
        fecharModal('modal-tdr');
        renderStats();
        filtrar();
        toast(`TDR ${numero} removido com sucesso.`, 'success');
      } catch(e) {
        console.error('[APAGAR TDR] catch:', e);
        toast('Erro ao apagar TDR: ' + (e.message || JSON.stringify(e)), 'error');
      }
    }
  );
}

// ── ABRIR ARQUIVO (link temporário 1h) ───────────────────────
async function abrirArquivoCard(url){
  await abrirDoc(url);
}

async function abrirArquivo(){
  if(!tdrAtual?.arquivo_url)return;
  await abrirDoc(tdrAtual.arquivo_url);
  toast('Link gerado — válido por 1 hora.','success');
}

// ── IMPORTAR ARQUIVO DO GOOGLE DRIVE ─────────────────────────
window.importarDoDrive = async function(tdrId, driveUrl) {
  if (!driveUrl) { toast('URL do Drive não encontrada.', 'error'); return; }
  toast('Baixando do Google Drive… aguarde.', 'info');
  try {
    const { data: { session } } = await db.auth.getSession();
    const res = await fetch(SUPABASE_URL + '/functions/v1/importar-arquivo-drive', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (session?.access_token || ''),
        'apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ tdr_id: tdrId, drive_url: driveUrl }),
    });
    const json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error || 'Erro desconhecido');
    // Atualizar cache local
    const tdr = todosTDRs.find(t => t.id === tdrId);
    if (tdr) { tdr.arquivo_url = json.arquivo_url; tdr.arquivo_nome = json.arquivo_nome; }
    if (tdrAtual && tdrAtual.id === tdrId) { tdrAtual.arquivo_url = json.arquivo_url; tdrAtual.arquivo_nome = json.arquivo_nome; }
    const kb = json.tamanho_bytes ? ` (${(json.tamanho_bytes/1024).toFixed(0)} KB)` : '';
    toast(`"${json.arquivo_nome}" importado com sucesso${kb}.`, 'success');
    filtrar();          // atualiza o badge no card da lista
    await abrirTDR(tdrId);
  } catch(e) {
    toast('Erro ao importar: ' + (e.message || 'Tente novamente.'), 'error');
  }
};

// ── UPLOAD ARQUIVO TDR EXISTENTE ─────────────────────────────
window.uploadArquivoTDR = async function(tdrId, file) {
  if (!file) return;
  const MAX = 50 * 1024 * 1024;
  if (file.size > MAX) { toast('Arquivo muito grande (máx 50 MB).', 'error'); return; }
  toast('Enviando arquivo...', 'info');
  try {
    const ext = file.name.split('.').pop().toLowerCase();
    const path = `tdr-${tdrId}/v-upload-${Date.now()}.${ext}`;
    const { error: upErr } = await db.storage.from('tdrs-arquivos').upload(path, file, { upsert: false }); // nunca por cima
    if (upErr) throw upErr;
    const { data: urlData } = db.storage.from('tdrs-arquivos').getPublicUrl(path);
    const { error: dbErr } = await db.from('tdrs').update({ arquivo_url: urlData.publicUrl, arquivo_nome: file.name }).eq('id', tdrId);
    if (dbErr) throw dbErr;
    // Registrar o arquivo no documento do TDR (hash calculado aqui; o arquivo nunca vai por cima de outro)
    try{
      const sha=await sha256Hex(await file.arrayBuffer());
      await db.rpc('fn_tdr_doc_arquivo',{p_tdr:tdrId,p_tipo:'arquivo_tdr',p_caminho:path,p_nome:file.name,p_sha256:sha,p_tamanho:file.size,p_obs:null});
    }catch(e){ console.warn('[ARQUIVO] registro no documento falhou:',e.message); }
    // Atualizar cache local
    const tdr = todosTDRs.find(t => t.id === tdrId);
    if (tdr) { tdr.arquivo_url = urlData.publicUrl; tdr.arquivo_nome = file.name; }
    if (tdrAtual && tdrAtual.id === tdrId) { tdrAtual.arquivo_url = urlData.publicUrl; tdrAtual.arquivo_nome = file.name; }
    toast('Arquivo enviado com sucesso!', 'success');
    // Reabrir o painel para refletir a mudança
    await abrirTDR(tdrId);
  } catch(e) {
    toast('Erro no upload: ' + (e.message || 'Tente novamente.'), 'error');
  }
};

// ── ANEXOS COMPLEMENTARES (múltiplos) ────────────────────────
function extAnexo(nome){
  const ext=(nome||'').split('.').pop();
  return ext&&ext!==nome&&ext.length<=5?ext:'arq';
}
function fmtTamanho(bytes){
  if(!bytes&&bytes!==0)return'';
  if(bytes<1024)return bytes+' B';
  if(bytes<1048576)return(bytes/1024).toFixed(0)+' KB';
  return(bytes/1048576).toFixed(1)+' MB';
}
window.uploadAnexos = async function(tdrId, fileList){
  const files=Array.from(fileList||[]);
  if(!files.length)return;
  const MAX=52428800; // 50 MB
  let ok=0, falhas=0;
  toast(`Enviando ${files.length} anexo(s)...`,'info');
  for(const file of files){
    if(file.size>MAX){toast(`"${file.name}" excede 50 MB — ignorado.`,'error');falhas++;continue;}
    try{
      const ext=file.name.split('.').pop().toLowerCase();
      const safe=file.name.replace(/[^\w.\-]+/g,'_');
      const path=`tdr-${tdrId}/anexos/${Date.now()}-${Math.random().toString(36).slice(2,7)}-${safe}`;
      const {error:upErr}=await db.storage.from('tdrs-arquivos').upload(path,file,{upsert:false});
      if(upErr)throw upErr;
      const {data:urlData}=db.storage.from('tdrs-arquivos').getPublicUrl(path);
      const {error:dbErr}=await db.from('tdr_anexos').insert({
        tdr_id:tdrId, nome:file.name, arquivo_url:urlData.publicUrl,
        mime_type:file.type||null, tamanho_bytes:file.size,
        enviado_por:appState.usuario.id
      });
      if(dbErr)throw dbErr;
      ok++;
    }catch(e){
      falhas++;
      toast(`Erro ao enviar "${file.name}": ${(e.message||e)}`,'error');
    }
  }
  if(ok)toast(`${ok} anexo(s) enviado(s) com sucesso!`,'success');
  await abrirTDR(tdrId);
};
window.abrirAnexo = async function(url){
  await abrirDoc(url);
};
// Anexo sai da lista com o motivo (fn_tdr_anexo_remover): a linha e o arquivo ficam guardados
let anexoRemoverId=null;
window.removerAnexo = function(id, url, nome){
  anexoRemoverId=id;
  document.getElementById('anexo-remover-nome').textContent=nome||'';
  document.getElementById('anexo-remover-motivo').value='';
  document.getElementById('modal-anexo-remover').classList.add('aberto');
};
async function confirmarRemoverAnexo(){
  const motivo=document.getElementById('anexo-remover-motivo').value.trim();
  if(motivo.length<5){toast('Diga por que o anexo sai da lista.','error');return;}
  try{
    const {error}=await db.rpc('fn_tdr_anexo_remover',{p_anexo:anexoRemoverId,p_motivo:motivo});
    if(error)throw error;
    fecharModal('modal-anexo-remover');
    toast('Anexo retirado da lista. O arquivo continua guardado e a retirada fica no histórico.','success');
    if(tdrAtual)await abrirTDR(tdrAtual.id);
  }catch(e){
    toast('Erro ao retirar: '+String(e.message||e).replace(/^TDR_ANEXO:\s*/,''),'error');
  }
}

// ── NOVO TDR ─────────────────────────────────────────────────
function abrirNovo(){
  arquivoSelecionado=null;
  document.getElementById('btn-criar').disabled=false;
  document.getElementById('novo-body').innerHTML=`
    <div class="grid-2">
      <div class="form-group">
        <label class="form-label">Atividade <span class="obrig">*</span></label>
        <select class="form-control" id="n-ativ">
          <option value="">Selecione...</option>
          ${atividades.map(a=>`<option value="${a.id}">${esc(a.codigo)} — ${esc((a.nome_pt||'').substring(0,50))}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Tipo <span class="obrig">*</span></label>
        <div style="display:flex;gap:12px;margin-top:4px">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px"><input type="radio" name="n-tipo" value="PF" checked> Pessoa Física (PF)</label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px"><input type="radio" name="n-tipo" value="PJ"> Pessoa Jurídica (PJ)</label>
        </div>
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Objeto / Escopo <span class="obrig">*</span></label>
      <textarea class="form-control" id="n-objeto" rows="3" placeholder="Descreva o objeto da contratação..."></textarea>
    </div>
    <div class="form-group">
      <label class="form-label">Qualificação exigida</label>
      <textarea class="form-control" id="n-qual" rows="2" placeholder="Formação mínima e experiência..."></textarea>
      ${appState.perfil==='super_admin'?`<label style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:13px;cursor:pointer">
        <input type="checkbox" id="n-direta" style="margin-top:3px">
        <span><b>Reserva para passagens e diárias</b> (execução direta UNESCO). O valor fica separado nesta linha para viagens. A reserva já nasce aprovada (sem revisão) e aparece na hora como fonte no protocolo de Viagens.</span></label>`:''}
    </div>
    <div class="grid-2">
      <div class="form-group">
        <label class="form-label" for="n-brl">Valor R$ <span class="obrig">*</span></label>
        <input class="form-control" id="n-brl" type="number" step="0.01" min="0.01" placeholder="0,00" required>
      </div>
      <div class="form-group">
        <label class="form-label">Prazo limite</label>
        <input class="form-control" id="n-prazo" type="date">
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Arquivo do TDR (.docx / .pdf) — opcional</label>
      <input type="file" class="form-control" id="n-arquivo" accept=".docx,.doc,.pdf" style="height:auto;padding:6px">
      <div class="form-hint">O arquivo será armazenado e poderá ser acessado com link temporário de 1 hora.</div>
    </div>`;
  document.getElementById('modal-novo').classList.add('aberto');
}

async function criarTDR(){
  const ativId=document.getElementById('n-ativ').value;
  const objeto=document.getElementById('n-objeto').value.trim();
  if(!ativId||!objeto){toast('Preencha atividade e objeto.','error');return;}
  if(!(parseFloat(document.getElementById('n-brl').value)>0)){toast('Informe o valor do TDR em R$.','error');document.getElementById('n-brl').focus();return;}
  document.getElementById('btn-criar').disabled=true;
  document.getElementById('btn-criar').textContent='Criando...';
  const cotacao=await obterCotacao();
  const taxa=cotacao?.cotacao||5.87;
  const tipo=document.querySelector('input[name="n-tipo"]:checked')?.value||'PF';
  const brl=parseFloat(document.getElementById('n-brl').value)||null;
  const arquivo=document.getElementById('n-arquivo').files[0];
  try{
    const {data:novo,error}=await db.from('tdrs').insert({
      atividade_id:ativId,tipo,status:'rascunho',
      objeto_pt:objeto,
      formacao_minima_pt:document.getElementById('n-qual').value.trim()||null,
      ...(document.getElementById('n-direta')?.checked?{execucao_direta:true}:{}),
      valor_brl:brl,valor_usd:brl?parseFloat((brl/taxa).toFixed(2)):null,
      cotacao_registro:taxa,cotacao_data:new Date().toISOString().split('T')[0],
      prazo_limite:document.getElementById('n-prazo').value||null,
      criado_por:appState.usuario.id,elaborador_id:appState.usuario.id,
      versao_atual:1,
    }).select().single();
    if(error)throw error;
    if(arquivo){
      const ext=arquivo.name.split('.').pop();
      const path=`tdr-${novo.id}/v1-original.${ext}`;
      const {error:upErr}=await db.storage.from('tdrs-arquivos').upload(path,arquivo,{upsert:false});
      if(!upErr){
        const {data:urlData}=db.storage.from('tdrs-arquivos').getPublicUrl(path);
        await db.from('tdrs').update({arquivo_url:urlData.publicUrl,arquivo_nome:arquivo.name}).eq('id',novo.id);
        novo.arquivo_url=urlData.publicUrl;novo.arquivo_nome=arquivo.name;
        try{
          const sha=await sha256Hex(await arquivo.arrayBuffer());
          await db.rpc('fn_tdr_doc_arquivo',{p_tdr:novo.id,p_tipo:'arquivo_tdr',p_caminho:path,p_nome:arquivo.name,p_sha256:sha,p_tamanho:arquivo.size,p_obs:null});
        }catch(e){ console.warn('[ARQUIVO] registro no documento falhou:',e.message); }
      }
    }
    fecharModal('modal-novo');
    todosTDRs.unshift(novo);
    renderStats();filtrar();
    toast(`TDR ${novo.numero} criado com sucesso!`,'success');
  }catch(e){
    toast('Erro: '+(e.message||e),'error');
    document.getElementById('btn-criar').disabled=false;
    document.getElementById('btn-criar').textContent='Criar TDR';
  }
}

// ── PDF ───────────────────────────────────────────────────────
async function gerarPDF(){
  if(!tdrAtual)return;
  try{ await dimaLib('jspdf'); }catch(e){ toast(e.message,'error'); return; }
  const{jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
  const t=tdrAtual;
  const W=210,M=20,CW=W-2*M;let y=M;
  const add=(txt,sz=10,bold=false,cor=[60,60,60])=>{
    doc.setFontSize(sz);doc.setFont('helvetica',bold?'bold':'normal');doc.setTextColor(...cor);
    doc.splitTextToSize(String(txt||''),CW).forEach(l=>{if(y>280){doc.addPage();y=M;}doc.text(l,M,y);y+=sz*0.45;});y+=2;
  };
  const sep=()=>{y+=2;doc.setDrawColor(200,200,200);doc.line(M,y,W-M,y);y+=5;};
  doc.setFillColor(31,78,44);doc.rect(0,0,W,22,'F');
  doc.setFontSize(12);doc.setFont('helvetica','bold');doc.setTextColor(255,255,255);
  doc.text('SECRETARIA DE ESTADO DE MEIO AMBIENTE — SEMA/AC',M,9);
  doc.setFontSize(9);doc.setFont('helvetica','normal');
  doc.text('UNESCO · MPTF · Projeto 218BRA2001',M,16);y=30;
  add('TERMO DE REFERÊNCIA',16,true,[31,78,44]);
  add(t.tipo==='PF'?'CONSULTOR INDIVIDUAL — PESSOA FÍSICA':'CONTRATAÇÃO DE PESSOA JURÍDICA',10,false,[80,80,80]);
  sep();
  add('IDENTIFICAÇÃO',10,true,[31,78,44]);
  add(`Número: ${t.numero}  |  Versão: v${t.versao_atual||1}  |  Tipo: ${t.tipo}`);
  add(`Atividade: ${t.atividades?.codigo||'—'}  |  Status: ${FASES_LABELS[t.status]||t.status}`);
  add(`Emissão: ${fmtData(t.criado_em)}  |  Prazo: ${t.prazo_limite?fmtData(t.prazo_limite):'—'}`);
  sep();
  add('1. OBJETO DA CONSULTORIA',10,true,[31,78,44]);add(t.objeto_pt||'—');
  if(t.escopo_pt){add('Escopo detalhado:',9,true);add(t.escopo_pt);}
  sep();
  add('2. QUALIFICAÇÃO EXIGIDA',10,true,[31,78,44]);add(t.formacao_minima_pt||'—');
  if(t.experiencia_requerida_pt){add('Experiência requerida:',9,true);add(t.experiencia_requerida_pt);}
  sep();
  add('3. VALOR E PAGAMENTO',10,true,[31,78,44]);
  add(`Valor total: ${fmtBRL(t.valor_brl)} (≈ ${fmtUSD(t.valor_usd)})`);
  add(`Cotação USD/BRL (data do registro): R$ ${parseFloat(t.cotacao_registro||0).toFixed(2)}`);
  if(t.observacao){sep();add('OBSERVAÇÕES',10,true,[31,78,44]);add(t.observacao);}
  const pgs=doc.getNumberOfPages();
  for(let i=1;i<=pgs;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(150,150,150);
    doc.text(`SEMA/AC · UNESCO · ${t.numero} · v${t.versao_atual||1} · Página ${i}/${pgs}`,M,290);}
  doc.save(`TDR-${t.numero}-v${t.versao_atual||1}.pdf`);
  toast('PDF gerado e baixado!','success');
}

function aba(id,btn){
  btn=btn||document.querySelector(`.tab-btn[aria-controls="tab-${id}"]`);
  document.querySelectorAll('#m-body .tab-content').forEach(e=>e.classList.remove('ativo'));
  document.querySelectorAll('#m-body .tab-btn').forEach(e=>{e.classList.remove('ativo');e.setAttribute('aria-selected','false');});
  document.getElementById('tab-'+id)?.classList.add('ativo');
  if(btn){btn.classList.add('ativo');btn.setAttribute('aria-selected','true');}
}

function fecharModal(id){
  const el=document.getElementById(id);
  el?.classList.remove('aberto');
  if(id==='modal-tdr'){
    // Limpa inline styles que o overlay do agente pode ter deixado no backdrop ou na caixa interna
    el?.style.removeProperty('position');
    el?.querySelector('.modal')?.style.removeProperty('position');
    tdrAtual=null;dadosOriginais={};dadosEditados={};_iaFeito=false;
  }
}

// ── ANÁLISE IA ────────────────────────────────────────────────
let _iaFeito=false;

async function analisarComIA(forcar=false){
  if(!tdrAtual)return;
  if(_iaFeito&&!forcar)return;
  _iaFeito=false;

  const el=document.getElementById('ia-resultado');
  if(!el)return;

  el.innerHTML=`<div class="td-carrega"><span class="td-giro"></span>Carregando histórico de análises…</div>`;

  try{
    const{data:analises}=await db.from('agente_analises')
      .select('*')
      .eq('referencia_id',tdrAtual.id)
      .eq('checkpoint',1)
      .order('criado_em',{ascending:false});

    if(!analises||analises.length===0){
      el.innerHTML=`<div class="td-vazio">${tdIc('robo')}<b>Nenhuma análise realizada ainda</b>
        Use <strong>Submeter para análise do agente</strong> para começar.</div>`;
      _iaFeito=true;
      return;
    }

    const IA_ST={
      aprovado:{c:'td-c-ok',ic:'okcirc',l:'Aprovado'},
      alerta:{c:'td-c-alerta',ic:'alerta',l:'Aprovado com alertas'},
      reprovado:{c:'td-c-erro',ic:'xcirc',l:'Pendente de correção'},
    };

    el.innerHTML=analises.map((a,idx)=>{
      const det=a.detalhes||{};
      const criterios=det.criterios||[];
      const sugestoes=det.sugestoes||[];
      const st=IA_ST[a.status]||{c:'',ic:'info',l:a.status||'—'};
      const atual=idx===0;
      return`<article class="td-ia ${st.c}${atual?' atual':''}">
        <div class="td-ia-cab">${tdIc(st.ic)}
          <div><b>${esc(st.l)}${atual?' · análise mais recente':''}</b>
            <span class="td-peq">${new Date(a.criado_em).toLocaleString('pt-BR')} · ${esc(a.modelo_ia||'agente')} · ${a.tokens_usados||0} tokens</span></div>
        </div>
        ${a.resumo?`<div class="td-ia-sec">${esc(a.resumo)}</div>`:''}
        ${criterios.length?`<div class="td-ia-sec"><h5>Critérios avaliados</h5>
          ${criterios.map(c=>`<div class="td-ia-crit ${c.ok?'ok':'nao'}">${tdIc(c.ok?'okcirc':'xcirc')}
            <div><strong>${esc(String(c.nome||'').replace(/_/g,' '))}</strong>${c.observacao?` <span class="td-mudo">— ${esc(c.observacao)}</span>`:''}</div>
            <span class="sr-only">${c.ok?'atende':'não atende'}</span>
          </div>`).join('')}
        </div>`:''}
        ${sugestoes.length?`<div class="td-ia-sec"><h5>Sugestões</h5>
          ${sugestoes.map(x=>`<div class="td-ia-crit">${tdIc('seta')}<div>${esc(x)}</div></div>`).join('')}
        </div>`:''}
      </article>`;
    }).join('');

    // Botões de ação após análise
    document.getElementById('btn-corrigir-ia-wrap')?.remove();
    const wrap=document.createElement('div');
    wrap.id='btn-corrigir-ia-wrap';
    wrap.className='td-lin';
    wrap.style.cssText='margin-top:12px;justify-content:flex-end';
    wrap.innerHTML=`
      <button class="btn btn-secondary" id="btn-corrigir-ia" onclick="corrigirComIA()">${tdIc('brilho')}Pedir propostas à IA</button>
      <button class="btn btn-primary" onclick="abrirRevisor()">${tdIc('busca')}Iniciar revisão guiada</button>`;
    el.parentElement.appendChild(wrap);

    _iaFeito=true;
  }catch(e){
    el.innerHTML=`<div class="alert alert-danger">${tdIc('alerta')}<div>Erro ao carregar análises: ${esc(e.message)}</div></div>`;
  }
}

async function corrigirComIA(){
  if(!tdrAtual)return;
  const btn=document.getElementById('btn-corrigir-ia');
  if(btn){btn.disabled=true;btn.innerHTML='<span class="td-giro" style="width:14px;height:14px;border-width:2px"></span>Corrigindo…';}

  try{
    const SUPABASE_URL=db.supabaseUrl||window._env?.SUPABASE_URL;
    const SUPABASE_ANON_KEY=db.supabaseKey||window._env?.SUPABASE_ANON_KEY;
    const fnUrl=`${SUPABASE_URL}/functions/v1/corrigir-tdr`;

    // A função confere quem chama: vai o token da sessão, não a chave pública
    const {data:{session}}=await db.auth.getSession();
    const res=await fetch(fnUrl,{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':SUPABASE_ANON_KEY,'Authorization':`Bearer ${session?.access_token||''}`},
      body:JSON.stringify({tdr_id:tdrAtual.id})
    });
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Erro desconhecido');

    // O agente só PROPÕE (fn_tdr_doc_propor_agente): quem decide aceita ou recusa na aba Documento
    const props=data.propostas||[];
    toast(props.length?`O agente propôs ${props.length} alteração(ões) (${props.join(', ')}). Decida na aba Documento.`:'O agente não propôs alteração.','success');
    const tdrId=tdrAtual.id;
    await abrirTDR(tdrId);
    await new Promise(r=>setTimeout(r,300));
    document.getElementById('tab-btn-documento')?.click();

  }catch(e){
    toast(`Erro ao corrigir: ${e.message}`,'error');
    if(btn){btn.disabled=false;btn.innerHTML=tdIc('brilho')+'Pedir propostas à IA';}
  }
}

// ══════════════════════════════════════════════════════════════
// CANCELAMENTO DE TDR — pedido com nota técnica e cadeia de assinaturas
// A tela só monta o rascunho (fn_tcan_salvar). Enviar, assinar, devolver e recusar
// acontecem na fila única de Remanejamentos (Edge Function com a senha). Regras no
// banco: 20261012_tdr_cancelamento.sql.
// ══════════════════════════════════════════════════════════════
const CAN_MOTIVOS={licitacao_deserta:'Licitação deserta (nenhuma proposta)',licitacao_fracassada:'Licitação fracassada (propostas recusadas)',
  sem_necessidade:'O objeto deixou de ser necessário',substituido:'Substituído por outro TDR',outro:'Outro motivo'};
const CAN_DESTINO={a_definir:'Ainda não definido',novo_tdr:'Novo TDR na mesma atividade',remanejamento:'Remanejamento para outra atividade'};
const CAN_ST={rascunho:'em rascunho',em_aprovacao:'em aprovação',efetivado:'efetivado',recusado:'recusado',cancelado:'cancelado'};
const CAN_ETAPA={1:'coordenação',2:'responsável da atividade',3:'UNESCO'};
const CAN_RES={deserta:'deserta',fracassada:'fracassada',outro:'sem êxito'};

function blocoCancelamento(t){
  const P=cancTDR.pedidos, T=cancTDR.tentativas;
  const link=c=>`<a href="remanejamentos.html?can=${c.id}">${esc(c.numero)}</a>`;
  let h='';
  const ef=P.find(c=>c.status==='efetivado');
  if(t.status==='cancelado'){
    h+=`<div class="alert alert-warning">${tdIc('xcirc')}<div><strong>TDR cancelado</strong>${ef?` pelo pedido ${link(ef)} em ${fmtData(ef.efetivado_em)} — ${esc(CAN_MOTIVOS[ef.motivo_tipo]||'')}`:''}.
      O valor voltou ao saldo livre da atividade. TDR cancelado não volta: para retomar, crie um TDR novo.</div></div>`;
  }
  const vivo=P.find(c=>['rascunho','em_aprovacao'].includes(c.status));
  if(vivo){
    const devolvido=vivo.status==='em_aprovacao'&&vivo.etapa_atual===1;
    const onde=vivo.status==='rascunho'?'em rascunho — falta enviar para assinatura'
      :devolvido?'devolvido à coordenação':`aguardando a etapa ${vivo.etapa_atual} (${CAN_ETAPA[vivo.etapa_atual]||''})`;
    const podeEditar=['super_admin','coordenacao'].includes(appState.perfil)&&(vivo.status==='rascunho'||devolvido);
    h+=`<div class="alert alert-warning">${tdIc('relogio')}<div><strong>Pedido de cancelamento ${link(vivo)}</strong> ${esc(onde)}.
      ${vivo.status==='em_aprovacao'?' Enquanto isso o TDR não muda de fase, valor nem atividade e não recebe contrato.':''}
      <div class="td-lin" style="margin-top:8px">
        <a class="btn btn-sm btn-secondary" href="remanejamentos.html?can=${vivo.id}" style="text-decoration:none">Abrir na fila de assinaturas</a>
        ${podeEditar?`<button class="btn btn-sm btn-secondary" onclick="abrirCancelamento()">${tdIc('editar')}Editar pedido</button>`:''}
      </div></div></div>`;
  }
  if(T.length){
    h+=`<div class="td-box" style="margin-bottom:14px"><span class="td-rot">Licitações sem êxito</span>${T.map(x=>
      `<div class="td-peq" style="margin-top:6px"><strong>${x.rodada}ª rodada — ${esc(CAN_RES[x.resultado]||x.resultado)}</strong>
        ${x.modalidade?' · '+esc(x.modalidade):''}${x.numero_processo?' · processo '+esc(x.numero_processo):''}${x.dt_abertura?' · aberta em '+fmtData(x.dt_abertura):''}
        · ${x.desfecho==='relancada'?'relançada':'terminou em cancelamento'} — ${esc(x.motivo)}</div>`).join('')}</div>`;
  }
  return h;
}

// Tarefas vinculadas ao TDR (tarefa_tdrs) que ainda falta fazer — js/tarefas-vinculadas.js
function verTarefasTDR(id){
  const t=todosTDRs.find(x=>x.id===id);if(!t)return;
  document.getElementById('tk-tdr-tit').textContent='Tarefas do TDR '+(t.numero||'');
  document.getElementById('tk-tdr-corpo').innerHTML=
    `<p class="td-peq" style="margin:0 0 12px">Tarefas do Painel de Tarefas vinculadas a este TDR que ainda falta fazer. Clique numa tarefa para abri-la.</p>`+
    TarefasVinc.lista(TarefasVinc.doTdr(id),{atividadeId:t.atividade_id,tdrId:id});
  document.getElementById('modal-tarefas-tdr').classList.add('aberto');
}

async function abrirCancelamento(pre){
  const t=tdrAtual; if(!t)return;
  const vivo=cancTDR.pedidos.find(c=>['rascunho','em_aprovacao'].includes(c.status));
  if(vivo&&!(vivo.status==='rascunho'||vivo.etapa_atual===1)){
    toast(`O pedido ${vivo.numero} está na etapa ${vivo.etapa_atual}: só pode ser editado quando voltar à coordenação.`,'warning');return;
  }
  cancEdit=vivo||null;
  const sel=(id,mapa,v)=>{document.getElementById(id).innerHTML=Object.entries(mapa).map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${esc(l)}</option>`).join('');};
  const motivoIni=cancEdit?.motivo_tipo||pre?.motivo_tipo||(t.status==='em_licitacao'?'licitacao_fracassada':'sem_necessidade');
  sel('cx-motivo',CAN_MOTIVOS,motivoIni);
  sel('cx-destino',CAN_DESTINO,cancEdit?.destino_valor||'a_definir');
  const just=cancEdit&&cancEdit.justificativa!=='(rascunho)'?cancEdit.justificativa:(pre?.justificativa||'');
  document.getElementById('cx-just').value=just;
  document.getElementById('cx-cont').textContent=just.trim().length+' caracteres';
  document.getElementById('cx-nota').value='';
  document.getElementById('cx-nota-atual').innerHTML=cancEdit?.nota_caminho
    ?`<div class="td-item" style="margin-bottom:6px">${tdIc('documento')}<span class="td-cresce">${esc(cancEdit.nota_nome||'Nota técnica')}</span>
        <a class="btn btn-sm btn-secondary" href="#" data-arquivo="${esc(SUPABASE_URL+'/storage/v1/object/public/tdrs-arquivos/'+cancEdit.nota_caminho)}">Abrir</a></div>
      <div class="td-peq" style="margin-bottom:4px">Escolha outro arquivo só se quiser trocar a nota.</div>`:'';
  document.getElementById('cx-erro').hidden=true;
  document.getElementById('cx-sub').textContent=`${t.numero}${t.atividades?.codigo?' · atividade '+t.atividades.codigo:''} · ${fmtBRL(t.valor_brl)} (${fmtUSD(t.valor_usd)})`
    +(cancEdit?` · pedido ${cancEdit.numero}${cancEdit.status==='em_aprovacao'?' (editar abre nova versão e as assinaturas recomeçam)':''}`:'');
  document.getElementById('cx-tit').textContent=cancEdit?'Editar pedido de cancelamento':'Pedir cancelamento do TDR';
  document.getElementById('cx-aviso').innerHTML='';
  document.getElementById('modal-cancelar-tdr').classList.add('aberto');
  // aviso antecipado: a etapa 2 precisa de um responsável que não seja titular da coordenação nem da UNESCO
  try{
    const [{data:resp},{data:tit}]=await Promise.all([
      db.from('atividade_responsaveis').select('usuario_id').eq('atividade_id',t.atividade_id).eq('ativo',true).eq('papel','responsavel'),
      db.from('rem_cargo_titulares').select('cargo,usuario_id').is('vigencia_fim',null)
    ]);
    const titulares=new Set((tit||[]).filter(x=>['coordenacao_solicitante','unesco_financeiro'].includes(x.cargo)).map(x=>x.usuario_id));
    const falta=[];
    if(!(resp||[]).some(r=>!titulares.has(r.usuario_id))) falta.push('a atividade não tem responsável que possa assinar a etapa 2 (precisa de um responsável que não seja titular da coordenação nem da UNESCO — ajuste em Atividades)');
    if(!(tit||[]).some(x=>x.cargo==='coordenacao_solicitante')) falta.push('o cargo de coordenação solicitante está sem titular (Remanejamentos › Signatários)');
    if(!(tit||[]).some(x=>x.cargo==='unesco_financeiro')) falta.push('o cargo UNESCO está sem titular (Remanejamentos › Signatários)');
    if(falta.length) document.getElementById('cx-aviso').innerHTML=`<div class="alert alert-warning">${tdIc('alerta')}<div>Dá para salvar o rascunho, mas o envio vai ser recusado: ${falta.map(esc).join('; ')}.</div></div>`;
  }catch(e){}
}

async function sha256Hex(buf){
  const h=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function salvarCancelamento(){
  const t=tdrAtual; if(!t)return;
  const erro=m=>{const e=document.getElementById('cx-erro');e.textContent=m;e.hidden=false;};
  const just=document.getElementById('cx-just').value.trim();
  const arq=document.getElementById('cx-nota').files[0];
  if(just.length<30){erro('Escreva a justificativa (mínimo 30 caracteres).');return;}
  if(!arq&&!cancEdit?.nota_caminho){erro('Anexe a nota técnica em PDF.');return;}
  if(arq&&!/\.pdf$/i.test(arq.name)&&arq.type!=='application/pdf'){erro('A nota técnica precisa ser um PDF.');return;}
  if(arq&&arq.size>20*1024*1024){erro('O PDF passa de 20 MB.');return;}
  const b=document.getElementById('cx-ok');b.disabled=true;b.textContent='Salvando…';
  try{
    const dados={motivo_tipo:document.getElementById('cx-motivo').value,justificativa:just,
      destino_valor:document.getElementById('cx-destino').value};
    if(!cancEdit){dados.tdr_id=t.id;dados.uuid_cliente=crypto.randomUUID();}
    if(arq){
      const buf=await arq.arrayBuffer();
      const sha=await sha256Hex(buf);
      const caminho=`cancelamentos/${t.id}/${Date.now()}-${sha.slice(0,12)}.pdf`;
      const {error:eUp}=await db.storage.from('tdrs-arquivos').upload(caminho,new Blob([buf],{type:'application/pdf'}),{contentType:'application/pdf',upsert:false});
      if(eUp)throw new Error('Não foi possível enviar a nota técnica: '+eUp.message);
      Object.assign(dados,{nota_caminho:caminho,nota_nome:arq.name,nota_sha256:sha,nota_tamanho:arq.size});
    }
    const {data:id,error}=await db.rpc('fn_tcan_salvar',{p_id:cancEdit?.id||null,p_dados:dados});
    if(error)throw new Error(msgCanc(error.message));
    toast('Pedido salvo. Confira e envie para assinatura na fila.','success');
    location.href='remanejamentos.html?can='+id;
  }catch(e){
    erro(e.message||String(e));
    b.disabled=false;b.innerHTML=tdIc('salvar')+'Salvar e revisar para enviar';
  }
}
function msgCanc(m){
  if(/Could not find the function|relation .* does not exist|tdr_cancelamentos/.test(m||'')&&/function|relation/.test(m||''))
    return 'O cancelamento de TDR ainda não foi instalado no banco (migração 20261012_tdr_cancelamento).';
  return String(m||'Erro desconhecido.').replace(/^[A-Z_]+:\s*/,'');
}

function abrirRevisor(){
  if(!tdrAtual)return;
  window.location.href=`revisor-tdr.html?tdr_id=${tdrAtual.id}`;
}

// Ao retornar do revisor: ?abrir=ID&aba=versoes
(function verificarRetornoRevisor(){
  const params=new URLSearchParams(location.search);
  const abrirId=params.get('abrir')||params.get('tdr');
  const aba=params.get('aba');
  if(abrirId){
    // Limpar params da URL sem recarregar
    history.replaceState(null,'',location.pathname);
    // Aguardar dados carregarem e abrir TDR
    const tentarAbrir=setInterval(async()=>{
      if(todosTDRs.length>0){
        clearInterval(tentarAbrir);
        await abrirTDR(abrirId);
        if(params.get('cancelar')==='1') abrirCancelamento();
        if(aba==='versoes'||aba==='documento'){
          await new Promise(r=>setTimeout(r,400));
          document.getElementById(aba==='documento'?'tab-btn-documento':'tab-btn-versoes')?.click();
        }
      }
    },200);
  }
})();
