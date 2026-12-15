// Código da página pages/viagens.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
// ── Constantes ────────────────────────────────────────────────
const SIT_LABELS={rascunho:'Rascunho',solicitado:'Solicitado',aprovado:'Aprovado',em_prestacao:'Em prestação',realizado:'Realizado',nao_realizado:'Não realizado',cancelado:'Cancelado',rejeitado:'Rejeitado'};
const ITEM_LABELS={solicitado:'Aguarda aprovação',aprovado:'Aprovado',rejeitado:'Rejeitado'};
const TIPOS_TRECHO=['Aérea','Rodoviária','Fluvial','Ferroviária','Outro'];
const FUNCOES=['Servidor SEMA','Consultor','Pesquisador','Coordenador','Convidado','Outro'];
const ATIV_217='44b7a6fc-dab6-49ba-bc1f-9764a99bb9d0';
// grupos do filtro de situação (a lista abre em "Em andamento")
const SIT_GRUPOS={_and:['rascunho','solicitado','aprovado','em_prestacao'],realizado:['realizado'],_enc:['cancelado','rejeitado','nao_realizado'],'':null};
let filtroSit='_and', filtroBenefAtivo='true';

// ── Ícones (sprite SVG no HTML, sem emoji) ─────────────────────
function viIc(n,cls){return '<svg class="vi-ic'+(cls?' '+cls:'')+'" aria-hidden="true"><use href="#vi-'+n+'"/></svg>';}

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico e das demais guias (componente .dgm-tema)
function seletorTema(){
  const tb=document.querySelector('.topbar'); if(!tb||tb.querySelector('.dgm-tema')||typeof DiagTema==='undefined')return;
  const d=document.createElement('div');
  d.className='dgm-tema'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML=[['claro','sol','Claro'],['escuro','lua','Escuro']].map(x=>`<button type="button" data-tema="${x[0]}" aria-pressed="${DiagTema.atual()===x[0]}">${viIc(x[1])}${x[2]}</button>`).join('');
  const bc=tb.querySelector('.topbar-breadcrumb');
  if(bc)bc.parentNode.insertBefore(d,bc); else tb.appendChild(d);
  d.addEventListener('click',ev=>{const b=ev.target.closest('[data-tema]');if(!b)return;DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
}

// ── Janelas: a classe .aberto é observada — pilha (Esc fecha a de cima), foco, Tab preso, foco volta ──
const VI_FOCAVEIS='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]):not([type=file]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const viPilha=[];
const VI_FECHAR={'modal-prot':()=>fecharModal(),'modal-cancelar':()=>fecharModalCancelar(),'modal-notif-email':()=>fecharModalNotif(),lightbox:()=>fecharLightbox()};
function viFechar(id){(VI_FECHAR[id]||(()=>document.getElementById(id)?.classList.remove('aberto')))();}
const viObs=new MutationObserver(ms=>ms.forEach(m=>{
  const el=m.target, aberto=el.classList.contains('aberto'), k=viPilha.findIndex(x=>x.el===el);
  if(aberto&&k<0){viPilha.push({el,volta:document.activeElement});requestAnimationFrame(()=>{const f=el.querySelector('.modal-close')||el.querySelector(VI_FOCAVEIS);if(f)f.focus({preventScroll:true});});}
  else if(!aberto&&k>=0){const {volta}=viPilha.splice(k,1)[0];if(volta&&document.contains(volta))volta.focus({preventScroll:true});}
}));
document.querySelectorAll('.vi-ov').forEach(el=>viObs.observe(el,{attributes:true,attributeFilter:['class']}));
document.addEventListener('keydown',e=>{
  const topo=viPilha[viPilha.length-1]; if(!topo)return;
  if(e.key==='Escape'){e.preventDefault();viFechar(topo.el.id);}
  else if(e.key==='Tab'){
    const f=[...topo.el.querySelectorAll(VI_FOCAVEIS)].filter(x=>x.offsetParent!==null); if(!f.length)return;
    const pri=f[0],ult=f[f.length-1];
    if(!topo.el.contains(document.activeElement)){e.preventDefault();pri.focus();}
    else if(e.shiftKey&&document.activeElement===pri){e.preventDefault();ult.focus();}
    else if(!e.shiftKey&&document.activeElement===ult){e.preventDefault();pri.focus();}
  }
});
document.querySelectorAll('.modal-overlay.vi-ov').forEach(el=>el.addEventListener('click',e=>{if(e.target===el)viFechar(el.id);}));

// ── Estado ────────────────────────────────────────────────────
let protocolos=[], protAtual=null, editandoProtocoloId=null, prestViaj=new Map();
let tdrsDireta=[];      // reservas de passagens e diárias (vw_tdr_execucao_direta), uma por linha
let tdrDireta=null;     // a 2.1.7 (padrão)
const tdrDe=p=>tdrsDireta.find(t=>t.tdr_id===p?.tdr_id)||(p?.tdr_id?null:tdrDireta);
let viajantesForm=[];   // [{id,nome,funcao,cpf,email,temPass,temDiar,trechos:[],diarias:[]}]
let embarqueFiles={};   // {viajante_idx: [File,...]}
let relatorioFiles={};  // {viajante_idx: File}
let trechoIdx=0, diariaIdx=0, viajanteIdx=0;
let benefVindoDeProtocolo=null; // {idx, acao:'novo'|'editar'}


// ── INIT ──────────────────────────────────────────────────────
(async()=>{
  const u=await carregarUsuario();
  if(!u){window.location.href='../index.html';return;}

  const isTecnico=appState.perfil==='tecnico';
  const isAdmin=['super_admin','coordenacao'].includes(appState.perfil);
  const abaInicial=new URLSearchParams(window.location.search).get('aba')||'protocolos';

  const paginaNavAtiva = abaInicial==='beneficiarios' ? 'beneficiarios' : 'viagens';
  document.getElementById('app').innerHTML=gerarLayout('Viagens e Diárias', paginaNavAtiva)+`
    <div class="fade-in vi-pagina">
      <div id="notif-banner"></div>
      <div class="vi-tabs" role="tablist" aria-label="Viagens">
        <button type="button" class="vi-tab" role="tab" id="aba-btn-protocolos" onclick="mudarAba('protocolos')">${viIc('aviao')}Protocolos <span class="n" id="n-prot"></span></button>
        ${isAdmin?`<button type="button" class="vi-tab" role="tab" id="aba-btn-beneficiarios" onclick="mudarAba('beneficiarios')">${viIc('pessoa')}Beneficiários <span class="n" id="n-benef"></span></button>`:''}
      </div>
      <!-- Aba Protocolos -->
      <div id="aba-protocolos" class="vi-pagina">
        <div id="tdr-direta"></div>
        <div class="vi-kpis" id="stats"></div>
        <div class="vi-filtros" role="group" aria-label="Filtros">
          <label class="vi-busca">${viIc('busca','p')}<input type="search" id="f-busca" placeholder="Protocolo, viajante, destino ou SEI" aria-label="Buscar protocolo" oninput="filtrar()"></label>
          <div class="vi-seg" id="seg-sit" role="group" aria-label="Situação"></div>
          ${isTecnico?`<span class="vi-meus">${viIc('pessoa','p')}Meus protocolos</span>`:''}
          <span class="vi-acoes">
            ${isAdmin?`<button type="button" class="btn btn-secondary btn-sm" onclick="exportarCSV()">${viIc('baixar','p')}CSV</button>`:''}
            <button type="button" class="btn btn-primary btn-sm" onclick="abrirFormNovo()">${viIc('mais','p')}Novo protocolo</button>
          </span>
        </div>
        <div id="lista-protocolos" class="vi-lista"></div>
      </div>
      <!-- Aba Beneficiários -->
      <div id="aba-beneficiarios" class="vi-pagina" hidden>
        <div class="vi-filtros" role="group" aria-label="Filtros de beneficiários">
          <label class="vi-busca">${viIc('busca','p')}<input type="search" id="f-benef-busca" placeholder="Nome ou CPF" aria-label="Buscar beneficiário" oninput="filtrarBenef()"></label>
          <div class="vi-seg" id="seg-benef" role="group" aria-label="Cadastro"></div>
          <span class="vi-acoes"><button type="button" class="btn btn-primary btn-sm" onclick="abrirFormBenef(null)">${viIc('mais','p')}Novo beneficiário</button></span>
        </div>
        <div id="lista-benef"></div>
      </div>
    </div>`+`</div></div></div>`;

  carregarLogosSidebar();
  seletorTema();
  document.getElementById('seg-sit').addEventListener('click',ev=>{const b=ev.target.closest('[data-f]');if(!b)return;filtroSit=b.dataset.f;renderStats();filtrar();});
  document.getElementById('seg-benef')?.addEventListener('click',ev=>{const b=ev.target.closest('[data-f]');if(!b)return;filtroBenefAtivo=b.dataset.f;filtrarBenef();});
  mudarAba(abaInicial, false);
  await Promise.all([carregar(), carregarNotifViagens()]);
  // vindo da Auditoria: ?protocolo=<id> abre o protocolo
  const qProt=new URLSearchParams(location.search).get('protocolo');
  if(qProt&&/^[0-9a-f-]{36}$/i.test(qProt)) abrirDetalhe(qProt);
})();

async function carregar(){
  const[{data},{data:tdr},{data:_tdrSt},{data:_perm},{data:_prest}]=await Promise.all([
    db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(
      *,
      beneficiario:beneficiarios(nome,cpf,email,telefone,cargo,instituicao,nacionalidade,passaporte_numero,passaporte_validade,passaporte_pais_emissao),
      trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*)
    ),notif_log:viagem_notif_log(*),devolucoes:viagem_devolucoes(id,viajante_id,componente,status)`)
    .order('criado_em',{ascending:false}),
    db.from('vw_tdr_execucao_direta').select('*'),
    db.from('tdrs').select('id,status').eq('execucao_direta',true),
    db.rpc('fn_viagem_fontes_permitidas'),
    db.from('vw_viagem_prestacao_viajante').select('viajante_id,protocolo_id,situacao,falta,dias_atraso,prazo')
  ]);
  prestViaj=new Map((_prest||[]).map(x=>[x.viajante_id,x]));
  // linhas em que esta pessoa pode pedir: super_admin todas; 2.1.7 todos; demais só responsável/substituto (o banco confere de novo)
  const _pode=new Set((_perm||[]).map(x=>typeof x==='string'?x:(x.fn_viagem_fontes_permitidas||x.id)));
  const _st=new Map((_tdrSt||[]).map(x=>[x.id,x.status]));
  // só reserva aprovada aceita viagem (o banco confere de novo: trg_viagem_fonte)
  tdrsDireta=(tdr||[]).map(t=>({...t,status:_st.get(t.tdr_id)||null,usavel:['aprovado','em_licitacao','contratado'].includes(_st.get(t.tdr_id)),pode:_pode.has(t.tdr_id)}))
    .sort((a,b)=>String(a.atividade_codigo).localeCompare(String(b.atividade_codigo),'pt-BR',{numeric:true}));
  protocolos=data||[];
  tdrDireta=tdrsDireta.find(t=>t.atividade_id===ATIV_217&&t.usavel)||tdrsDireta.find(t=>t.atividade_id===ATIV_217)||null;
  verificarAutoTransicao(protocolos);
  renderTdrDireta();renderStats();filtrar();
}

// TDR de execução direta (passagens e diárias pagas pela UNESCO). O limite é do banco
// (trg_ef_limite_tdr_direta): acima do TDR a aprovação é recusada; a tela só mostra.
const usd2=v=>'US$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function tdrFaixa(t){const p=Number(t?.pct_consumido||0);return p>=95?'er':p>=80?'al':'ok';}
function renderTdrDireta(){
  const el=document.getElementById('tdr-direta');if(!el)return;
  const lista=tdrsDireta.filter(t=>t.usavel);
  if(!lista.length){el.innerHTML='';return;}
  el.innerHTML=lista.map(tdrPainel).join('');
}
function tdrPainel(t){
  const pct=Number(t.pct_consumido||0), f=tdrFaixa(t);
  const aviso=f==='ok'?'Acima do valor do TDR, a aprovação de viagem é recusada.'
    :f==='al'?'Passou de 80% do TDR. Acima do valor do TDR, a aprovação de viagem é recusada.'
    :'Passou de 95% do TDR. Peça o aumento do TDR (remanejamento) antes de novas viagens.';
  return `<div class="vi-tdr ${f}">
    <div class="vi-tdr-cab">${viIc(f==='ok'?'moeda':'alerta')}<div><b>TDR ${esc(t.tdr_numero)} · passagens e diárias</b>
      <small>Execução direta UNESCO · ${esc(t.atividade_codigo||'')}</small></div>
      <span class="vi-tdr-resta"><small>Restam</small><b>${usd2(t.resta_usd)}</b></span></div>
    <div class="vi-tdr-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,pct)}" aria-label="Consumo do TDR"><span style="width:${Math.min(100,pct)}%"></span></div>
    <div class="vi-tdr-rod"><span>${usd2(t.consumido_usd)} de ${usd2(t.planejado_usd)} (${pct.toLocaleString('pt-BR')}%)${Number(t.a_pagar_usd)>0?` · ${usd2(t.a_pagar_usd)} a pagar`:''}</span><span>${aviso}</span></div>
  </div>`;
}
function abrirTrocaFonte(){
  const p=protAtual;if(!p)return;
  document.getElementById('fonte-sel').innerHTML=opcoesFonte(p.tdr_id||null);
  document.getElementById('fonte-motivo').value='';
  document.getElementById('fonte-erro').style.display='none';
  document.getElementById('modal-fonte').classList.add('aberto');
}
async function confirmarTrocaFonte(){
  const p=protAtual, tdr=document.getElementById('fonte-sel').value, mot=document.getElementById('fonte-motivo').value.trim();
  const er=document.getElementById('fonte-erro'), btn=document.getElementById('fonte-btn');
  const falha=m=>{er.textContent=m;er.style.display='block';};
  if(!tdr) return falha('Escolha a nova fonte.');
  if(tdr===p.tdr_id) return falha('Esta já é a fonte do protocolo.');
  if(mot.length<20) return falha('Escreva o motivo (mínimo 20 caracteres).');
  btn.disabled=true;
  const{data,error}=await db.rpc('fn_viagem_trocar_fonte',{p_protocolo:p.id,p_tdr:tdr,p_motivo:mot});
  btn.disabled=false;
  if(error) return falha(error.message.replace(/^[A-Z_]+:\s*/,''));
  document.getElementById('modal-fonte').classList.remove('aberto');
  toast(`Fonte trocada${data?.lancamentos?` · ${data.lancamentos} lançamento(s) a pagar movido(s)`:''}.`,'success');
  await carregar(); abrirDetalhe(p.id);
}
// fonte do protocolo: 1º a linha (atividade), depois o TDR de reserva dela; só TDR execucao_direta aprovado
const fontesUsaveis=sel=>tdrsDireta.filter(t=>(t.usavel&&t.pode)||t.tdr_id===sel);
function linhaPadrao(sel){const l=fontesUsaveis(sel);return (l.find(t=>t.tdr_id===sel)||l.find(t=>t.tdr_id===tdrDireta?.tdr_id)||l[0])?.atividade_id||'';}
function opcoesLinha(sel){
  const l=fontesUsaveis(sel), vistas=new Map();
  l.forEach(t=>{if(!vistas.has(t.atividade_id))vistas.set(t.atividade_id,t.atividade_codigo);});
  if(!vistas.size) return '<option value="">Você não é responsável por nenhuma linha com reserva de viagens</option>';
  const pad=linhaPadrao(sel);
  return [...vistas].map(([id,cod])=>`<option value="${esc(id)}" ${id===pad?'selected':''}>Linha ${esc(cod||'')}</option>`).join('');
}
function opcoesFonte(sel,linha){
  linha=linha||linhaPadrao(sel);
  const l=fontesUsaveis(sel).filter(t=>t.atividade_id===linha);
  if(!l.length) return '<option value="">Nenhum TDR de reserva</option>';
  const pad=l.find(t=>t.tdr_id===sel)?sel:l[0].tdr_id;
  return l.map(t=>`<option value="${esc(t.tdr_id)}" ${t.tdr_id===pad?'selected':''}>TDR ${esc(t.tdr_numero)} — restam ${usd2(t.resta_usd)}</option>`).join('');
}
function mudarLinhaFonte(){
  document.getElementById('f-fonte').innerHTML=opcoesFonte(null,document.getElementById('f-linha').value);
  atualizarSaldoFonte();
}
let _cotForm=null;
async function cotacaoForm(){
  if(_cotForm) return _cotForm;
  const{data}=await db.from('cotacoes_usd').select('cotacao').order('data_ref',{ascending:false}).limit(1);
  _cotForm=parseFloat(data?.[0]?.cotacao||0)||null; return _cotForm;
}
// total digitado no formulário (trechos + diárias), em R$
function totalFormBRL(){
  let t=0;
  document.querySelectorAll('[name^="tr-val-"]').forEach(e=>t+=parseFloat(e.value||0)||0);
  document.querySelectorAll('[name^="di-qtd-"]').forEach(e=>{const i=e.name.split('-').pop();t+=(parseFloat(e.value||0)||0)*(parseFloat(document.querySelector(`[name="di-unit-${i}"]`)?.value||0)||0);});
  return t;
}
// o que esta viagem passa do TDR escolhido (já lançada não conta de novo); null = cabe ou sem dado
async function excessoFonte(){
  const t=tdrsDireta.find(x=>x.tdr_id===document.getElementById('f-fonte')?.value);
  if(!t) return null;
  const cot=await cotacaoForm(); if(!cot) return null;
  const jaLanc=editandoProtocoloId&&['aprovado','em_prestacao','realizado'].includes(protAtual?.situacao);
  const usd=jaLanc?0:totalFormBRL()/cot;
  return {t,usd,passa:usd>Number(t.resta_usd||0)+0.005};
}
async function atualizarSaldoFonte(){
  const el=document.getElementById('f-fonte-saldo');if(!el)return;
  const x=await excessoFonte();
  if(!x){el.textContent='';return;}
  el.style.color=x.passa?'var(--erro)':'var(--cinza-500)';
  el.textContent=`Disponível no TDR ${x.t.tdr_numero}: ${usd2(x.t.resta_usd)} · esta viagem ≈ ${usd2(x.usd)} (cotação de hoje)`+(x.passa?' — passa do saldo do TDR: escolha outra fonte ou reduza a viagem.':'');
}
document.addEventListener('input',e=>{if(e.target?.name&&/^(tr-val|di-qtd|di-unit)-/.test(e.target.name))atualizarSaldoFonte();});

// ══════════════════════════════════════════════════════════════
// ABAS
// ══════════════════════════════════════════════════════════════
let abaAtiva='protocolos';

function mudarAba(aba, pushState=true){
  abaAtiva=aba;
  ['protocolos','beneficiarios'].forEach(a=>{
    const el=document.getElementById('aba-'+a);
    const btn=document.getElementById('aba-btn-'+a);
    if(el) el.hidden=a!==aba;
    if(btn) btn.setAttribute('aria-selected',String(a===aba));
  });
  if(aba==='beneficiarios') carregarBenef();
  if(pushState) history.replaceState(null,'',aba==='beneficiarios'?'?aba=beneficiarios':'viagens.html');
}

// ══════════════════════════════════════════════════════════════
// BENEFICIÁRIOS
// ══════════════════════════════════════════════════════════════
let todosbenef=[], benefEditando=null;
// Pendências de prestação por beneficiário: regra do banco (fn_viagem_bloqueio_beneficiarios,
// migração 20261204_viagem_prestacao_viajante). Chave = beneficiarios.id.
let pendentesMap=new Map(), pendentesErro=false;

async function carregarBenef(){
  // Dados bancários vivem em tabela separada, com RLS restrita a
  // super_admin/coordenação (ver 20260727_lgpd_c2_01). Para os demais perfis a
  // consulta simplesmente volta vazia e os campos ficam indefinidos.
  const[{data:benefs},{data:pend,error:pendErr},{data:bancarios}]=await Promise.all([
    db.from('beneficiarios').select('*').order('nome'),
    db.rpc('fn_viagem_bloqueio_beneficiarios'),
    db.from('beneficiario_dados_bancarios').select('*')
  ]);
  const mapaBanc=new Map((bancarios||[]).map(x=>[x.beneficiario_id,x]));
  todosbenef=(benefs||[]).map(b=>{
    const k=mapaBanc.get(b.id);
    if(!k) return b;
    return {...b, banco:k.banco, agencia:k.agencia, conta:k.conta,
            tipo_conta:k.tipo_conta, pix:k.pix, iban:k.iban};
  });

  pendentesErro=!!pendErr;
  pendentesMap=new Map((pend||[]).map(x=>[x.beneficiario_id,x]));
  filtrarBenef();
}

function infoPrestacaoPendente(b){return pendentesMap.get(b.id)||null;}
// Coluna "Prestação": mesma regra do banco (mais de 15 dias de atraso ou 2 protocolos em aberto = bloqueado)
function seloPrestacaoBenef(b){
  if(pendentesErro)return '<span style="color:var(--txt-3)">—</span>';
  const x=infoPrestacaoPendente(b);
  if(!x)return `<span class="vi-chip ok">${viIc('check','p')}em dia</span>`;
  const nums=(x.numeros||[]).join(', ');
  if(x.bloqueado)return `<span class="vi-chip er" title="Em aberto: ${esc(nums)}">${viIc('bloq','p')}bloqueado · ${x.motivo==='atraso'?`${x.maior_atraso} dias de atraso`:`${x.n_pendentes} protocolos em aberto`}</span>`;
  return `<span class="vi-chip al" title="Em aberto: ${esc(nums)}">${viIc('relogio','p')}${x.n_pendentes} em aberto${x.maior_atraso>0?` · ${x.maior_atraso} dia${x.maior_atraso!==1?'s':''} de atraso`:''}</span>`;
}

function filtrarBenef(){
  const q=(document.getElementById('f-benef-busca')?.value||'').toLowerCase();
  const qd=q.replace(/\D/g,'');
  let lista=todosbenef;
  if(q) lista=lista.filter(b=>(b.nome||'').toLowerCase().includes(q)||(qd&&(b.cpf||'').replace(/\D/g,'').includes(qd)));
  const nb=document.getElementById('n-benef');if(nb)nb.textContent=todosbenef.length;
  const seg=document.getElementById('seg-benef');
  if(seg)seg.innerHTML=[['true','Ativos',todosbenef.filter(b=>b.ativo!==false).length],['false','Inativos',todosbenef.filter(b=>b.ativo===false).length],['','Todos',todosbenef.length]]
    .map(([f,r,n])=>`<button type="button" data-f="${f}" aria-pressed="${filtroBenefAtivo===f}">${r} <span class="mono">${n}</span></button>`).join('');
  if(filtroBenefAtivo!=='') lista=lista.filter(b=>String(b.ativo!==false)===filtroBenefAtivo);
  renderBenef(lista);
}
// CPF na lista sempre mascarado (só os 2 últimos dígitos); o número inteiro fica na janela de edição
function mascaraCPF(cpf){const d=(cpf||'').replace(/\D/g,'');return d.length>=2?'***.***.***-'+d.slice(-2):'—';}
function selePassaporte(b){
  if(!b.passaporte_numero)return '<span style="color:var(--txt-3)">—</span>';
  if(!b.passaporte_validade)return `<span class="vi-chip">${viIc('globo','p')}sem validade</span>`;
  const v=new Date(b.passaporte_validade+'T12:00'),hoje=new Date();hoje.setHours(12,0,0,0);
  const dias=Math.round((v-hoje)/86400000);
  if(dias<0)return `<span class="vi-chip er">${viIc('alerta','p')}vencido em ${fmtData(b.passaporte_validade)}</span>`;
  if(dias<=180)return `<span class="vi-chip al">${viIc('alerta','p')}vence em ${dias} dia${dias===1?'':'s'}</span>`;
  return `<span class="vi-chip ok">${viIc('check','p')}válido até ${fmtData(b.passaporte_validade)}</span>`;
}

function renderBenef(lista){
  const el=document.getElementById('lista-benef');
  if(!el)return;
  if(!lista.length){el.innerHTML=`<div class="vi-vazio"><span class="ic-g">${viIc('pessoa','g')}</span><b>${todosbenef.length?'Nenhum beneficiário com esse filtro':'Nenhum beneficiário cadastrado'}</b></div>`;return;}
  el.innerHTML=`<div class="vi-card"><div class="vi-tbl-w"><table class="vi-tbl">
    <thead><tr><th>Nome</th><th>CPF</th><th>Cargo / instituição</th><th>Passaporte</th><th>Prestação</th><th>Cadastro</th><th></th></tr></thead>
    <tbody>
    ${lista.map(b=>{
      return`<tr class="${b.ativo===false?'inativo':''}">
      <td class="nm">${esc(b.nome)}</td>
      <td class="mono" title="CPF mascarado; o número completo fica na janela de edição">${esc(mascaraCPF(b.cpf))}</td>
      <td>${esc(b.cargo||'—')}${b.instituicao?`<div class="sub">${esc(b.instituicao)}</div>`:''}</td>
      <td>${selePassaporte(b)}</td>
      <td>${seloPrestacaoBenef(b)}</td>
      <td><span class="vi-chip ${b.ativo!==false?'':'er'}">${b.ativo!==false?'Ativo':'Inativo'}</span></td>
      <td style="text-align:right"><button type="button" class="btn btn-sm btn-secondary" onclick="abrirFormBenef('${b.id}')">${viIc('lapis','p')}Editar</button></td>
    </tr>`;}).join('')}
    </tbody>
  </table></div></div>
  <p class="vi-nota" style="margin-top:10px">${viIc('cadeado','p')}Dados bancários (banco, agência, conta, PIX, IBAN) e o CPF completo ficam só na janela de edição, para super_admin e coordenação.</p>`;
}

function abrirFormBenef(id){
  benefEditando=id?todosbenef.find(b=>b.id===id):null;
  const b=benefEditando||{};
  document.getElementById('modal-benef-titulo').textContent=id?'Editar Beneficiário':'Novo Beneficiário';
  const campos=[
    ['benef-nome',b.nome||''],['benef-cpf',b.cpf||''],['benef-nascimento',b.data_nascimento||''],
    ['benef-nacionalidade',b.nacionalidade||'Brasileira'],['benef-email',b.email||''],['benef-telefone',b.telefone||''],
    ['benef-cargo',b.cargo||''],['benef-instituicao',b.instituicao||''],
    ['benef-pass-num',b.passaporte_numero||''],['benef-pass-val',b.passaporte_validade||''],['benef-pass-pais',b.passaporte_pais_emissao||''],
    ['benef-banco',b.banco||''],['benef-agencia',b.agencia||''],['benef-conta',b.conta||''],['benef-tipo-conta',b.tipo_conta||'corrente'],
    ['benef-pix',b.pix||''],['benef-iban',b.iban||''],
  ];
  campos.forEach(([id,val])=>{const el=document.getElementById(id);if(el)el.value=val;});
  const sel=document.getElementById('benef-ativo');if(sel)sel.value=String(b.ativo!==false?'true':'false');
  document.getElementById('modal-benef').classList.add('aberto');
}

async function salvarBenef(){
  const nome=document.getElementById('benef-nome')?.value.trim();
  if(!nome){toast('Nome é obrigatório.','error');return;}
  const dados={
    nome,
    cpf:document.getElementById('benef-cpf')?.value.trim()||null,
    data_nascimento:document.getElementById('benef-nascimento')?.value||null,
    nacionalidade:document.getElementById('benef-nacionalidade')?.value.trim()||'Brasileira',
    email:document.getElementById('benef-email')?.value.trim()||null,
    telefone:document.getElementById('benef-telefone')?.value.trim()||null,
    cargo:document.getElementById('benef-cargo')?.value.trim()||null,
    instituicao:document.getElementById('benef-instituicao')?.value.trim()||null,
    passaporte_numero:document.getElementById('benef-pass-num')?.value.trim()||null,
    passaporte_validade:document.getElementById('benef-pass-val')?.value||null,
    passaporte_pais_emissao:document.getElementById('benef-pass-pais')?.value.trim()||null,
    ativo:document.getElementById('benef-ativo')?.value==='true',
    atualizado_em:new Date().toISOString(),
  };
  // Dados financeiros gravam em tabela própria, de acesso restrito
  const dadosBanc={
    banco:document.getElementById('benef-banco')?.value.trim()||null,
    agencia:document.getElementById('benef-agencia')?.value.trim()||null,
    conta:document.getElementById('benef-conta')?.value.trim()||null,
    tipo_conta:document.getElementById('benef-tipo-conta')?.value||'corrente',
    pix:document.getElementById('benef-pix')?.value.trim()||null,
    iban:document.getElementById('benef-iban')?.value.trim()||null,
    atualizado_em:new Date().toISOString(),
  };
  let error, benefId=benefEditando?.id||null;
  if(benefEditando){
    ({error}=await db.from('beneficiarios').update(dados).eq('id',benefEditando.id));
  } else {
    dados.criado_por=appState.usuario.id;
    const {data:novo,error:errIns}=await db.from('beneficiarios').insert(dados).select('id').single();
    error=errIns; benefId=novo?.id||null;
  }
  if(error){toast('Erro ao salvar: '+error.message,'error');return;}

  if(benefId){
    const {error:errBanc}=await db.from('beneficiario_dados_bancarios')
      .upsert({beneficiario_id:benefId, ...dadosBanc},{onConflict:'beneficiario_id'});
    if(errBanc){toast('Cadastro salvo, mas os dados bancários falharam: '+errBanc.message,'warning');}
  }
  toast(benefEditando?'Beneficiário atualizado!':'Beneficiário cadastrado!','success');
  document.getElementById('modal-benef').classList.remove('aberto');
  const contexto=benefVindoDeProtocolo;
  benefVindoDeProtocolo=null;
  await carregarBenef();
  // Se o modal foi aberto a partir do formulário de protocolo, vincular o beneficiário ao bloco do viajante
  if(contexto!==null){
    const {idx}=contexto;
    const benef=todosbenef.find(b=>b.nome===nome);
    if(benef && document.getElementById(`vn-busca-${idx}`)){
      selecionarBenefViajante(idx, benef.id);
    }
  }
}

// ── Funções auxiliares de beneficiário no form de protocolo ───

function toggleIntl(idx, isIntl){
  const vf=viajantesForm.find(x=>x.idx===idx);
  if(vf) vf.internacional=isIntl;
  document.getElementById(`vn-nac-btn-${idx}`)?.classList.toggle('ativo',!isIntl);
  document.getElementById(`vn-intl-btn-${idx}`)?.classList.toggle('ativo',isIntl);
  const benefId=document.getElementById(`vn-benef-id-${idx}`)?.value;
  if(benefId){
    const benef=todosbenef.find(b=>b.id===benefId);
    if(benef) mostrarStatusBenef(idx,benef,isIntl);
  }
}

function buscarBenefViajante(idx){
  const q=(document.getElementById(`vn-busca-${idx}`)?.value||'').toLowerCase().trim();
  const drop=document.getElementById(`vn-drop-${idx}`);
  if(!drop) return;
  // Limpar seleção anterior ao digitar
  const hidEl=document.getElementById(`vn-benef-id-${idx}`);
  if(hidEl) hidEl.value='';
  document.getElementById(`vn-nome-${idx}`)&&(document.getElementById(`vn-nome-${idx}`).value='');
  document.getElementById(`vn-cpf-${idx}`)&&(document.getElementById(`vn-cpf-${idx}`).value='');
  const statusEl=document.getElementById(`vn-benef-status-${idx}`);
  if(statusEl) statusEl.innerHTML='';
  if(!q||q.length<2){drop.style.display='none';return;}
  const matches=todosbenef.filter(b=>b.ativo!==false&&(
    (b.nome||'').toLowerCase().includes(q)||(b.cpf||'').includes(q)
  )).slice(0,8);
  drop.style.display='block';
  if(!matches.length){
    drop.innerHTML=`<div style="padding:10px 14px">
      <div style="font-size:12px;color:var(--cinza-500);margin-bottom:8px">Nenhum beneficiário encontrado para "<strong>${esc(q)}</strong>"</div>
      <button class="btn btn-secondary btn-sm" style="font-size:11px" onclick="abrirCadastroNovoBenef(${idx})">+ Cadastrar novo beneficiário</button>
    </div>`;
    return;
  }
  drop.innerHTML=matches.map(b=>`
    <div onmousedown="selecionarBenefViajante(${idx},'${b.id}')"
      style="padding:8px 14px;cursor:pointer;border-bottom:1px solid var(--borda);transition:background .1s"
      onmouseover="this.style.background='var(--cinza-50)'" onmouseout="this.style.background=''">
      <div style="font-size:12px;font-weight:500;color:var(--cinza-900)">${esc(b.nome)}</div>
      <div style="font-size:10px;color:var(--cinza-400)">${b.cpf?`CPF: ${esc(b.cpf)}`:''}${b.cargo?` · ${esc(b.cargo)}`:''}</div>
    </div>`).join('')+
    `<div style="padding:8px 14px;border-top:1px solid var(--borda)">
      <button class="btn btn-secondary btn-sm" style="font-size:11px" onmousedown="abrirCadastroNovoBenef(${idx})">+ Cadastrar novo beneficiário</button>
    </div>`;
}

function fecharDropBenef(idx){
  const drop=document.getElementById(`vn-drop-${idx}`);
  if(drop) drop.style.display='none';
}

async function selecionarBenefViajante(idx, benefId){
  const benef=todosbenef.find(b=>b.id===benefId);
  if(!benef) return;
  fecharDropBenef(idx);

  // Verificar bloqueio por prestação de contas pendente
  if(benef.cpf || benef.email){
    const statusEl=document.getElementById(`vn-benef-status-${idx}`);
    if(statusEl) statusEl.innerHTML=`<div style="font-size:11px;color:var(--cinza-500)"><svg class="vi-ic p"><use href="#vi-relogio"/></svg> Verificando pendências...</div>`;
    const bloqueio=await verificarBloqueioPrestacao(benef);
    if(bloqueio){
      const buscaEl=document.getElementById(`vn-busca-${idx}`);
      if(buscaEl) buscaEl.value='';
      const hidEl=document.getElementById(`vn-benef-id-${idx}`);
      if(hidEl) hidEl.value='';
      if(statusEl) statusEl.innerHTML=`<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:10px 12px;font-size:11px;color:var(--erro-txt)">
        <div style="font-weight:700;margin-bottom:4px"><svg class="vi-ic p"><use href="#vi-bloq"/></svg> Beneficiário bloqueado</div>
        <div>${esc(msgBloqueio(benef.nome,bloqueio))}</div>
        <div style="margin-top:6px;color:var(--erro-txt)">Para desbloquear: ${bloqueio.motivo==='atraso'?'o beneficiário precisa enviar a prestação de contas do protocolo atrasado':'o beneficiário precisa prestar contas de um dos protocolos em aberto'} (relatório de viagem, cartões de embarque ou comprovante de devolução das diárias).</div>
      </div>`;
      return;
    }
  }

  const buscaEl=document.getElementById(`vn-busca-${idx}`);
  if(buscaEl) buscaEl.value=benef.nome;
  const hidEl=document.getElementById(`vn-benef-id-${idx}`);
  if(hidEl) hidEl.value=benefId;
  document.getElementById(`vn-nome-${idx}`).value=benef.nome||'';
  document.getElementById(`vn-func-${idx}`).value=benef.cargo||'';
  document.getElementById(`vn-cpf-${idx}`).value=benef.cpf||'';
  const emailHid=document.getElementById(`vn-email-${idx}`);
  if(emailHid) emailHid.value=benef.email||'';
  const vf=viajantesForm.find(x=>x.idx===idx);
  mostrarStatusBenef(idx,benef,vf?.internacional||false);
}

// Bloqueio por prestação de contas: a regra é do banco (fn_viagem_bloqueio_pessoa, migração
// 20261204_viagem_prestacao_viajante): um protocolo com mais de 15 dias de atraso depois do prazo
// (retorno + 5 dias) ou 2 protocolos com prestação em aberto. O banco recusa de novo ao gravar.
async function verificarBloqueioPrestacao(benef){
  try{
    const{data,error}=await db.rpc('fn_viagem_bloqueio_pessoa',{
      p_cpf:benef.cpf||null,p_email:benef.email||null,p_beneficiario:benef.id||null,p_protocolo:editandoProtocoloId||null});
    if(error||!data?.bloqueado)return null;
    return data;
  }catch(e){return null;}
}
function msgBloqueio(nome,b){
  return String(b?.mensagem||'Prestação de contas pendente.').replace(/^O viajante/,nome||'O viajante');
}

function verificarCompletudeViajante(benef, isIntl){
  const faltando=[];
  if(!benef.cpf) faltando.push('CPF');
  if(!benef.email) faltando.push('E-mail (necessário para notificações)');
  if(!benef.cargo) faltando.push('Cargo/Função');
  if(isIntl){
    if(!benef.passaporte_numero) faltando.push('Nº do passaporte');
    if(!benef.passaporte_validade) faltando.push('Validade do passaporte');
  }
  return faltando;
}

function mostrarStatusBenef(idx, benef, isIntl){
  const statusEl=document.getElementById(`vn-benef-status-${idx}`);
  if(!statusEl) return;
  const faltando=verificarCompletudeViajante(benef,isIntl);
  if(!faltando.length){
    statusEl.innerHTML=`<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:6px 12px;font-size:11px;color:var(--ok-txt);display:flex;align-items:center;gap:6px">
      <svg class="vi-ic p"><use href="#vi-check"/></svg> Beneficiário encontrado com dados completos
    </div>`;
  } else {
    statusEl.innerHTML=`<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px 12px;font-size:11px;color:var(--alerta-txt)">
      <div style="font-weight:600;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-alerta"/></svg> Dados incompletos — ausentes: ${faltando.join(', ')}</div>
      <button class="btn btn-sm" style="font-size:11px;background:var(--alerta);color:#fff;border-color:var(--alerta)"
        onclick="abrirEdicaoBenefFromProt('${benef.id}',${idx})"><svg class="vi-ic p"><use href="#vi-lapis"/></svg> Completar dados do beneficiário</button>
    </div>`;
  }
}

function abrirCadastroNovoBenef(idx){
  fecharDropBenef(idx);
  const nome=(document.getElementById(`vn-busca-${idx}`)?.value||'').trim();
  benefVindoDeProtocolo={idx, acao:'novo'};
  abrirFormBenef(null);
  const nomeEl=document.getElementById('benef-nome');
  if(nomeEl&&nome) nomeEl.value=nome;
}

function abrirEdicaoBenefFromProt(benefId, idx){
  benefVindoDeProtocolo={idx, acao:'editar', benefId};
  abrirFormBenef(benefId);
}

// Viagem aprovada cujo retorno passou vira "em prestação". A tela mostra na hora e grava/avisa
// em segundo plano (antes a lista esperava, protocolo a protocolo, a gravação e o e-mail).
// _autoTransEmCurso evita gravar e mandar o e-mail duas vezes se a lista recarregar no meio.
const _autoTransEmCurso=new Set();
function verificarAutoTransicao(lista){
  const hoje=new Date();hoje.setHours(0,0,0,0);
  const pendentes=(lista||[]).filter(p=>
    p.situacao==='aprovado' && p.dt_retorno && new Date(p.dt_retorno) < hoje
  );
  pendentes.forEach(p=>{
    p.situacao='em_prestacao';
    if(_autoTransEmCurso.has(p.id))return;
    _autoTransEmCurso.add(p.id);
    (async()=>{
      try{
        await db.from('viagem_protocolos')
          .update({situacao:'em_prestacao',atualizado_em:new Date().toISOString()})
          .eq('id',p.id);
        await enviarEmailAuto(p.id,'em_prestacao');
      }catch(e){console.warn('[auto-transição]',e);}
    })();
  });
}

// ── E-MAIL AUTOMÁTICO ─────────────────────────────────────────
async function enviarEmailAuto(protocolo_id, evento){
  try{
    const{data:{session}}=await db.auth.getSession();
    const resp=await fetch(`${SUPABASE_URL}/functions/v1/enviar-email-viagem`,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${session?.access_token}`},
      body:JSON.stringify({protocolo_id,evento})
    });
    const result=await resp.json();
    if(result.ok&&result.enviados>0){
      await db.from('viagem_notif_log').insert({
        protocolo_id,evento,
        total_enviados:result.enviados,
        enviado_por:appState.usuario.id
      });
    }
  }catch(_){}
}

// ── NOTIFICAÇÕES ──────────────────────────────────────────────
// avisos de viagem no topo da página (nome próprio: "carregarNotificacoes" é a do sino, em js/layout.js)
async function carregarNotifViagens(){
  try{
    const{data}=await db.from('notificacoes')
      .select('*').eq('usuario_id',appState.usuario.id)
      .eq('lida',false)
      .eq('entidade_tipo','viagem_protocolos')
      .order('criado_em',{ascending:false})
      .limit(10);
    if(!data?.length)return;
    const el=document.getElementById('notif-banner');
    if(!el)return;
    el.innerHTML=data.map(n=>`
      <div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio-lg);padding:10px 14px;margin-bottom:8px;display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:18px;flex-shrink:0">${n.tipo==='viagem_aprovada'?'<svg class="vi-ic p"><use href="#vi-check"/></svg>':n.tipo==='viagem_rejeitada'?'<svg class="vi-ic p"><use href="#vi-x"/></svg>':n.tipo==='viagem_prestacao'?'<svg class="vi-ic p"><use href="#vi-prancheta"/></svg>':'<svg class="vi-ic p"><use href="#vi-sino"/></svg>'}</span>
        <div style="flex:1">
          <div style="font-size:12px;font-weight:600;color:var(--cinza-900)">${esc(n.titulo)}</div>
          ${n.mensagem?`<div style="font-size:11px;color:var(--cinza-600);margin-top:2px">${esc(n.mensagem)}</div>`:''}
          <div style="font-size:10px;color:var(--cinza-400);margin-top:3px">${new Date(n.criado_em).toLocaleString('pt-BR')}</div>
        </div>
        <button onclick="marcarLida('${n.id}',this.parentNode)" style="font-size:10px;color:var(--cinza-400);background:none;border:none;cursor:pointer;padding:2px 6px;flex-shrink:0"><svg class="vi-ic p"><use href="#vi-x"/></svg> marcar lida</button>
      </div>`).join('');
  }catch(e){}
}

async function marcarLida(id,el){
  try{await db.from('notificacoes').update({lida:true}).eq('id',id);}catch(e){}
  el?.remove();
}

// ── Prestação de contas por VIAJANTE (migração 20261204_viagem_prestacao_viajante) ──
// A situação de cada viajante vem da vw_viagem_prestacao_viajante (regra do banco): em dia quando
// entregou a parte dele (relatório + cartões de embarque se teve passagem comprada; comprovante de
// devolução das diárias enviado, se não viajou ou viajou em parte). A tela só mostra.
// (prestViaj, o mapa viajante_id → linha da view, é declarado junto de "protocolos")
const PREST_FALTA={relatorio:'relatório de viagem',cartoes:'cartões de embarque',devolucao_diarias:'comprovante de devolução das diárias'};
const PREST_ATRASO_MAX=15; // dias depois do prazo — mesmo número de fn_viagem_bloqueio_calc
function prestDe(v){return v?prestViaj.get(v.id)||null:null;}
function prestConta(r){return !!r&&['em_dia','pendente'].includes(r.situacao);}
function prestResumo(p){
  const rs=(p.viajantes||[]).map(prestDe).filter(prestConta);
  return {total:rs.length,emDia:rs.filter(r=>r.situacao==='em_dia').length};
}
// faltam relatório/cartões de alguém que viajou (o banco recusa "realizado" assim)
function prestFaltaDocs(p){
  return (p.viajantes||[]).filter(v=>{const r=prestDe(v);return r&&(r.falta||[]).some(f=>f==='relatorio'||f==='cartoes');});
}
function exigeCartoes(v){return !!v.tem_passagem&&v.sit_passagem==='aprovado';}
function prestSelo(v){
  const r=prestDe(v);
  if(!prestConta(r))return '';
  if(r.situacao==='em_dia')return `<span class="vi-chip ok">${viIc('check','p')}Prestação em dia</span>`;
  const falta=(r.falta||[]).map(f=>PREST_FALTA[f]||f).join(', ');
  const atr=r.dias_atraso>0?` · ${r.dias_atraso} dia${r.dias_atraso!==1?'s':''} de atraso`:'';
  return `<span class="vi-chip vi-chip-txt ${r.dias_atraso>PREST_ATRASO_MAX?'er':r.dias_atraso>0?'al':''}" title="${r.dias_atraso>PREST_ATRASO_MAX?'Bloqueado para novas viagens até prestar contas':'Prestação de contas deste viajante'}">${viIc('relogio','p')}Falta: ${esc(falta)}${atr}</span>`;
}
async function prestRecarregar(protocoloId){
  const{data}=await db.from('vw_viagem_prestacao_viajante').select('viajante_id,protocolo_id,situacao,falta,dias_atraso,prazo').eq('protocolo_id',protocoloId);
  (data||[]).forEach(x=>prestViaj.set(x.viajante_id,x));
}

// prazo da prestação de contas = retorno + 5 dias (mesma regra do aviso no detalhe)
function prazoPrestacao(p){
  if(!p.dt_retorno)return null;
  const prazo=new Date(p.dt_retorno+'T12:00');prazo.setDate(prazo.getDate()+5);
  const hoje=new Date();hoje.setHours(12,0,0,0);
  return {prazo,dias:Math.round((prazo-hoje)/86400000)};
}



function renderStats(){
  const t=protocolos, n=st=>t.filter(p=>p.situacao===st).length;
  const atrasados=t.filter(p=>p.situacao==='em_prestacao'&&(prazoPrestacao(p)?.dias??0)<0).length;
  const g=window.KpiG?viGraficos(t):{};
  const kpi=(f,ic,l,v,sub,cor,subCls)=>`<button type="button" class="vi-kpi${g[f]?' kg-tem':''}" style="--c:var(${cor})" aria-pressed="${filtroSit===f}" onclick="filtroCard('${f}')"><span class="kg-in"><span class="kg-esq">
    <span class="vi-kpi-l">${viIc(ic)}${l}</span><span class="vi-kpi-v">${v}</span><span class="vi-kpi-s ${subCls||''}">${sub}</span></span>${g[f]||''}</span></button>`;
  document.getElementById('stats').innerHTML=
      kpi('solicitado','relogio','Aguardando aprovação',n('solicitado'),'solicitados','--vi-sol')
    + kpi('aprovado','check','Aprovados',n('aprovado'),'aguardando a viagem e as SPDs','--vi-apr')
    + kpi('em_prestacao','prancheta','Em prestação',n('em_prestacao'),atrasados?`${atrasados} com prazo vencido`:'nenhum com prazo vencido','--vi-pre',atrasados?'er':'')
    + kpi('realizado','check','Realizados',n('realizado'),'lançados no financeiro','--vi-rea');
  const np=document.getElementById('n-prot');if(np)np.textContent=t.length;
  const cnt=g=>SIT_GRUPOS[g]?t.filter(p=>SIT_GRUPOS[g].includes(p.situacao)).length:t.length;
  document.getElementById('seg-sit').innerHTML=[['_and','Em andamento'],['realizado','Realizados'],['_enc','Cancelados e não realizados'],['','Todos']]
    .map(([f,r])=>`<button type="button" data-f="${f}" aria-pressed="${filtroSit===f}">${r} <span class="mono">${cnt(f)}</span></button>`).join('');
}

// Mini gráfico de cada número do topo (js/kpi-graficos.js) + frase de leitura
window.KpiG&&KpiG.redesenho(()=>renderStats());
function viGraficos(t){
  const G=KpiG,out={},de=s=>t.filter(p=>p.situacao===s);
  const ateSaida=p=>p.dt_saida?-G.diasDesde(p.dt_saida):null;
  // Aguardando aprovação e Aprovados: quanto falta para a viagem
  const porSaida=(lista,cor,nome)=>{
    const d=lista.map(ateSaida);
    const fx=[['passou',x=>x!==null&&x<0,'var(--erro)'],['≤5d',x=>x!==null&&x>=0&&x<=5,'var(--alerta)'],['≤15d',x=>x!==null&&x>5&&x<=15,cor],['15+',x=>x!==null&&x>15,cor]];
    return {d,barras:G.barras(fx.map(([r,f,c],i)=>{const v=d.filter(f).length;
      return {r,v,cor:c,fraco:i===3,dica:`${nome}: ${i===0?'a data de saída já passou':i===3?'saída em mais de 15 dias':'saída em '+r.replace('≤','até ').replace('d',' dias')}: ${v}`};}))};
  };
  const sol=porSaida(de('solicitado'),'var(--vi-sol)','Aguardando aprovação');
  const sPas=sol.d.filter(x=>x!==null&&x<0).length, s5=sol.d.filter(x=>x!==null&&x>=0&&x<=5).length;
  out.solicitado=G.bloco(sol.barras, sPas?`<b>${sPas}</b> com a saída já passada`:s5?`<b>${s5}</b> saem em até 5 dias`:sol.d.length?'nenhuma sai em 5 dias':'nada aguardando', sPas?'erro':s5?'alerta':'');
  const apr=porSaida(de('aprovado'),'var(--vi-apr)','Aprovados');
  const a5=apr.d.filter(x=>x!==null&&x>=0&&x<=5).length, aPas=apr.d.filter(x=>x!==null&&x<0).length;
  out.aprovado=G.bloco(apr.barras, a5?`<b>${a5}</b> viajam em até 5 dias`:aPas?`<b>${aPas}</b> já saíram`:apr.d.length?'nenhuma sai em 5 dias':'nada aprovado', a5?'alerta':'');
  // Em prestação: prazo de prestar contas (retorno + 5 dias)
  const pr=de('em_prestacao').map(p=>prazoPrestacao(p)?.dias).filter(x=>x!=null);
  const fp=[['vencido',x=>x<0,'var(--erro)'],['≤2d',x=>x>=0&&x<=2,'var(--alerta)'],['no prazo',x=>x>2,'var(--vi-pre)']];
  out.em_prestacao=G.bloco(G.barras(fp.map(([r,f,c])=>{const v=pr.filter(f).length;return {r,v,cor:c,dica:`Prestação ${r==='vencido'?'com prazo vencido':r==='no prazo'?'dentro do prazo':'vence em até 2 dias'}: ${v}`};})),
    pr.length?`mais atrasada: <b>${Math.max(0,-Math.min(...pr))} dias</b>`:'nada em prestação', pr.some(x=>x<0)?'erro':'');
  // Realizados: viagens concluídas por mês (12 meses) e quanto custaram
  const MES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'], h=new Date(), ms=[];
  for(let i=11;i>=0;i--){const m=new Date(h.getFullYear(),h.getMonth()-i,1);ms.push({k:m.getFullYear()+'-'+String(m.getMonth()+1).padStart(2,'0'),r:MES[m.getMonth()],ano:m.getFullYear(),v:0,rs:0});}
  const ix=Object.fromEntries(ms.map((m,i)=>[m.k,i]));
  de('realizado').forEach(p=>{const k=String(p.realizado_em||p.dt_retorno||'').slice(0,7);if(k in ix){ms[ix[k]].v++;ms[ix[k]].rs+=calcTotalProtocolo(p);}});
  ms.forEach(m=>m.dica=`${m.r}/${m.ano}: ${m.v} viagem${m.v!==1?'ns':''} · ${fmtBRL(m.rs)}`);
  const n12=ms.reduce((s,m)=>s+m.v,0), r12=ms.reduce((s,m)=>s+m.rs,0);
  out.realizado=G.bloco(G.colunas(ms,'var(--vi-rea)'), `<b>${n12}</b> em 12 meses<br>${G.brl(r12)}`);
  return out;
}

function filtroCard(status){
  filtroSit=(filtroSit===status)?'_and':status;
  renderStats();
  filtrar();
}

function calcTotalProtocolo(p){
  return (p.viajantes||[]).reduce((sv,v)=>{
    const tp=(v.trechos||[]).reduce((s,tr)=>s+parseFloat(tr.valor||0),0);
    const td=(v.diarias||[]).reduce((s,d)=>s+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0);
    return sv+tp+td;
  },0);
}

function filtrar(){
  const b=(document.getElementById('f-busca')?.value||'').toLowerCase();
  const grupo=filtroSit in SIT_GRUPOS?SIT_GRUPOS[filtroSit]:[filtroSit];
  const fil=protocolos.filter(p=>{
    if(grupo&&!grupo.includes(p.situacao))return false;
    if(b){
      const nomes=(p.viajantes||[]).map(v=>v.nome||'').join(' ');
      const txt=[(p.numero||''),(p.destino_principal||''),(p.numero_sei||''),nomes].join(' ').toLowerCase();
      if(!txt.includes(b))return false;
    }
    return true;
  });
  const el=document.getElementById('lista-protocolos');
  if(!fil.length){
    el.innerHTML=`<div class="vi-vazio"><span class="ic-g">${viIc('aviao','g')}</span>
      <b>${protocolos.length?'Nenhum protocolo com esse filtro':'Nenhum protocolo de viagem ainda'}</b>
      ${protocolos.length&&filtroSit!==''?`<button type="button" class="btn btn-secondary btn-sm" onclick="filtroSit='';renderStats();filtrar()">Ver todos (${protocolos.length})</button>`:''}
      <button type="button" class="btn btn-primary btn-sm" onclick="abrirFormNovo()">${viIc('mais','p')}Novo protocolo</button>
    </div>`;return;
  }
  el.innerHTML=fil.map(renderCard).join('');
}

function renderCard(p){
  const total=calcTotalProtocolo(p);
  const viajantes=p.viajantes||[];
  const v0=viajantes[0];
  const extras=viajantes.length-1;
  const podEditar=(p.situacao==='rascunho'||p.situacao==='solicitado')&&(p.criado_por===appState.usuario?.id||['super_admin','coordenacao'].includes(appState.perfil));
  const pass=viajantes.reduce((s,v)=>s+(v.trechos||[]).reduce((st,tr)=>st+parseFloat(tr.valor||0),0),0);
  const diar=viajantes.reduce((s,v)=>s+(v.diarias||[]).reduce((sd,d)=>sd+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0),0);
  const pz=p.situacao==='em_prestacao'?prazoPrestacao(p):null;
  return`<div class="vi-pc pc-${p.situacao}" role="button" tabindex="0" onclick="abrirDetalhe('${p.id}')" onkeydown="if(event.key==='Enter'){event.preventDefault();abrirDetalhe('${p.id}')}">
    <span class="proto-num">${esc(p.numero||'—')}</span>
    <span class="dest">${viIc('pin','p')}<span class="t">${esc(p.destino_principal||'—')}</span><span class="sit-badge sb-${p.situacao}">${SIT_LABELS[p.situacao]||esc(p.situacao)}</span></span>
    <span class="val">${total>0?fmtBRL(total):'<span style="color:var(--txt-3);font-family:var(--font-sans);font-size:12px">sem valor</span>'}</span>
    <span>${podEditar?`<button type="button" class="btn btn-secondary btn-sm" onclick="event.stopPropagation();abrirFormEdicao('${p.id}')">${viIc('lapis','p')}Editar</button>`:''}</span>
    <div class="meta">
      ${p.dt_saida?`<span>${viIc('cal','p')}${fmtData(p.dt_saida)}${p.dt_retorno?' → '+fmtData(p.dt_retorno):''}</span>`:''}
      ${v0?`<span>${viIc('pessoa','p')}${esc(v0.nome)}${extras>0?` <span style="color:var(--txt-3)">+${extras}</span>`:''}</span>`:''}
      ${pass>0?`<span class="vi-chip">${viIc('aviao','p')}passagens ${fmtBRL(pass)}</span>`:''}
      ${diar>0?`<span class="vi-chip">${viIc('cama','p')}diárias ${fmtBRL(diar)}</span>`:''}
      ${devPendentes(p)?`<span class="vi-chip al">${viIc('volta','p')}${devPendentes(p)} devolução(ões) pendente(s)</span>`:''}
      ${devPassagensUnesco(p)?`<span class="vi-chip in" title="O reembolso da passagem é resolvido pela UNESCO/agência; o financeiro registra quando ela informar">${viIc('aviao','p')}${devPassagensUnesco(p)===1?'1 passagem':devPassagensUnesco(p)+' passagens'}: reembolso com a UNESCO</span>`:''}
      ${pz?`<span class="vi-chip ${pz.dias<0?'er':'al'}">${viIc('relogio','p')}${pz.dias<0?'prestação vencida em '+pz.prazo.toLocaleDateString('pt-BR'):'prestação até '+pz.prazo.toLocaleDateString('pt-BR')}</span>`:''}
      ${(()=>{const r=prestResumo(p);if(p.situacao!=='em_prestacao'||r.total<2)return'';
        return `<span class="vi-chip ${r.emDia===r.total?'ok':''}" title="Cada viajante fica em dia quando entrega a parte dele">${viIc('pessoa','p')}${r.emDia===r.total?'todos em dia':`${r.emDia} de ${r.total} viajantes em dia`}</span>`;})()}
      ${p.numero_sei?`<span class="sei mono" style="font-size:11px">SEI ${esc(p.numero_sei)}</span>`:(['aprovado','em_prestacao','realizado'].includes(p.situacao)?'<span class="sei vi-chip al">sem SEI</span>':'')}
    </div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// FORMULÁRIO — NOVO PROTOCOLO
// ══════════════════════════════════════════════════════════════
async function abrirFormNovo(){
  if(!todosbenef.length) await carregarBenef();
  protAtual=null;editandoProtocoloId=null;viajantesForm=[];trechoIdx=0;diariaIdx=0;viajanteIdx=0;
  embarqueFiles={};relatorioFiles={};
  document.getElementById('mp-titulo').textContent='Novo protocolo de viagem';
  document.getElementById('mp-sub').textContent='Número gerado automaticamente ao salvar';
  document.getElementById('mp-body').innerHTML=buildFormProtocolo();
  document.getElementById('mp-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
    <button class="btn btn-secondary" id="btn-salvar-rasc" style="margin-left:8px" onclick="salvarProtocolo('rascunho')"><svg class="vi-ic p"><use href="#vi-salvar"/></svg> Salvar rascunho</button>
    <button class="btn btn-primary" id="btn-enviar-aprov" style="margin-left:auto;opacity:.4;cursor:not-allowed" disabled title="Salve o rascunho primeiro"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Enviar para aprovação</button>`;
  document.getElementById('modal-prot').classList.add('aberto');
  addViajante(); // iniciar com 1 viajante
}

// ══════════════════════════════════════════════════════════════
// EDITAR RASCUNHO
// ══════════════════════════════════════════════════════════════
async function abrirFormEdicao(id){
  if(!todosbenef.length) await carregarBenef();
  // Buscar dados atualizados do banco
  const{data:p}=await db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .eq('id',id).single();
  if(!p)return;

  protAtual=p;
  editandoProtocoloId=id;
  viajantesForm=[];trechoIdx=0;diariaIdx=0;viajanteIdx=0;
  embarqueFiles={};relatorioFiles={};

  document.getElementById('mp-titulo').innerHTML=`<svg class="vi-ic p"><use href="#vi-lapis"/></svg> Editar rascunho <span class="proto-num" style="margin-left:6px">${esc(p.numero||'')}</span>`;
  document.getElementById('mp-sub').textContent='Rascunho — salve novamente antes de enviar para aprovação';
  document.getElementById('mp-body').innerHTML=buildFormProtocolo();
  document.getElementById('mp-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
    <button class="btn btn-secondary" id="btn-salvar-rasc" style="margin-left:8px" onclick="salvarProtocolo('rascunho')"><svg class="vi-ic p"><use href="#vi-salvar"/></svg> Salvar rascunho</button>
    <button class="btn btn-primary" id="btn-enviar-aprov" style="margin-left:auto" onclick="salvarProtocolo('solicitado')"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Enviar para aprovação</button>`;
  document.getElementById('modal-prot').classList.add('aberto');

  // Pré-preencher campos do evento
  document.getElementById('f-objetivo').value=p.objetivo||'';
  document.getElementById('f-destino').value=p.destino_principal||'';
  document.getElementById('f-sei').value=p.numero_sei||'';
  document.getElementById('f-saida').value=p.dt_saida||'';
  document.getElementById('f-retorno').value=p.dt_retorno||'';
  document.getElementById('f-email-sol').value=p.email_solicitante||'';
  document.getElementById('f-obs').value=p.observacoes||'';
  document.getElementById('f-linha').innerHTML=opcoesLinha(p.tdr_id||null);
  document.getElementById('f-fonte').innerHTML=opcoesFonte(p.tdr_id||null);
  atualizarSaldoFonte();

  // Adicionar viajantes pré-preenchidos (deduplica por ID — produto cartesiano do PostgREST)
  const _vSeen=new Set();
  const viajantes=(p.viajantes||[])
    .filter(v=>{ if(_vSeen.has(v.id))return false; _vSeen.add(v.id); return true; })
    .sort((a,b)=>a.id<b.id?-1:1);
  if(viajantes.length){
    viajantes.forEach(v=>addViajantePreenchido(v));
  } else {
    addViajante();
  }
  calcTotalForm();
}

function addViajantePreenchido(v){
  const idx=viajanteIdx++;
  viajantesForm.push({idx,temPass:v.tem_passagem||false,temDiar:v.tem_diaria||false});
  embarqueFiles[idx]=[];

  const dest=document.getElementById('f-destino')?.value||'';
  const saida=document.getElementById('f-saida')?.value||'';
  const retorno=document.getElementById('f-retorno')?.value||'';

  const el=document.createElement('div');
  el.id=`viajante-block-${idx}`;
  el.innerHTML=renderViajanteForm(idx,dest,saida,retorno);
  document.getElementById('viajantes-container').appendChild(el);

  // Preencher dados básicos
  const nomeVal=v.nome||'';
  document.getElementById(`vn-nome-${idx}`).value=nomeVal;
  document.getElementById(`vn-func-${idx}`).value=v.funcao||'';
  document.getElementById(`vn-cpf-${idx}`).value=v.cpf||'';
  // Preencher campo de busca e tentar vincular ao beneficiário cadastrado
  const buscaEl=document.getElementById(`vn-busca-${idx}`);
  if(buscaEl) buscaEl.value=nomeVal;
  if(nomeVal){
    const benef=todosbenef.find(b=>(b.nome||'').toLowerCase()===nomeVal.toLowerCase()||(v.cpf&&b.cpf===v.cpf));
    if(benef){
      const hidEl=document.getElementById(`vn-benef-id-${idx}`);
      if(hidEl) hidEl.value=benef.id;
      const emailHid2=document.getElementById(`vn-email-${idx}`);
      if(emailHid2) emailHid2.value=benef.email||'';
      mostrarStatusBenef(idx,benef,false);
    } else {
      const statusEl=document.getElementById(`vn-benef-status-${idx}`);
      if(statusEl) statusEl.innerHTML=`<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:6px 12px;font-size:11px;color:var(--info-txt)">ℹ️ Viajante salvo anteriormente (não vinculado ao cadastro de beneficiários)</div>`;
    }
  }

  // Passagem
  if(v.tem_passagem){
    // Ativar seção manualmente sem auto-add de trechos
    const sec=document.getElementById(`vn-pass-sec-${idx}`);
    if(sec)sec.style.display='block';
    document.getElementById(`vn-pass-sim-${idx}`)?.classList.add('ativo');
    document.getElementById(`vn-pass-nao-${idx}`)?.classList.remove('ativo');
    const vf=viajantesForm.find(x=>x.idx===idx);if(vf)vf.temPass=true;
    if(document.getElementById(`vn-spd-pass-${idx}`))
      document.getElementById(`vn-spd-pass-${idx}`).value=v.spd_passagem||'';
    // Inserir trechos salvos
    (v.trechos||[]).sort((a,b)=>a.ordem-b.ordem).forEach(tr=>addTrechoPreenchido(idx,tr));
    calcTotalPassViajante(idx);
  }

  // Diárias
  if(v.tem_diaria){
    const sec=document.getElementById(`vn-diar-sec-${idx}`);
    if(sec)sec.style.display='block';
    document.getElementById(`vn-diar-sim-${idx}`)?.classList.add('ativo');
    document.getElementById(`vn-diar-nao-${idx}`)?.classList.remove('ativo');
    const vf=viajantesForm.find(x=>x.idx===idx);if(vf)vf.temDiar=true;
    if(document.getElementById(`vn-spd-diar-${idx}`))
      document.getElementById(`vn-spd-diar-${idx}`).value=v.spd_diaria||'';
    // Inserir diárias salvas
    (v.diarias||[]).forEach(d=>addDiariaPreenchida(idx,d));
    calcTotalDiarViajante(idx);
  }
}

function periodoDia(hr){
  if(!hr) return '';
  const h=parseInt(hr.split(':')[0]);
  if(h>=6&&h<12) return 'Manhã';
  if(h>=12&&h<18) return 'Tarde';
  return 'Noite';
}
function periodoCor(hr){
  if(!hr) return 'var(--txt-3)';
  const h=parseInt(hr.split(':')[0]);
  if(h>=6&&h<12) return 'var(--info-txt)';
  if(h>=12&&h<18) return 'var(--alerta-txt)';
  return 'var(--ia)';
}
function atualizarPeriodo(tidx){
  const hr=document.querySelector(`[name="tr-hr-saida-${tidx}"]`)?.value||'';
  const el=document.getElementById(`tr-periodo-${tidx}`);
  if(el){ el.textContent=periodoDia(hr); el.style.color=periodoCor(hr); }
}

function addTrechoPreenchido(vidx,tr){
  const tidx=trechoIdx++;
  const el=document.createElement('div');
  el.innerHTML=`<div class="trecho-row" id="tr-${tidx}">
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr 90px 80px 1fr auto;gap:6px;align-items:end">
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Origem</label>
        <input class="form-control" name="tr-orig-${tidx}" data-vidx="${vidx}" type="text" value="${esc(tr.origem||'')}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Destino</label>
        <input class="form-control" name="tr-dest-${tidx}" data-vidx="${vidx}" type="text" value="${esc(tr.destino||'')}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Tipo</label>
        <select class="form-control" name="tr-tipo-${tidx}" style="height:30px;font-size:11px">
          ${TIPOS_TRECHO.map(t=>`<option value="${t}"${t===tr.tipo?' selected':''}>${t}</option>`).join('')}</select></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Data</label>
        <input class="form-control" name="tr-saida-${tidx}" type="date" value="${tr.dt_saida||''}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Hr Saída</label>
        <input class="form-control" name="tr-hr-saida-${tidx}" type="time" value="${tr.hr_saida||''}" style="height:30px;font-size:11px" oninput="atualizarPeriodo(${tidx})"></div>
      <div style="display:flex;flex-direction:column;justify-content:flex-end">
        <label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Período</label>
        <span id="tr-periodo-${tidx}" style="height:30px;display:flex;align-items:center;font-size:11px;font-weight:600;color:${periodoCor(tr.hr_saida||'')}">${periodoDia(tr.hr_saida||'')}</span>
      </div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Valor R$</label>
        <input class="form-control" name="tr-val-${tidx}" type="number" step="0.01" value="${tr.valor||''}"
          style="height:30px;font-size:11px" oninput="calcTotalPassViajante(${vidx})"></div>
      <button onclick="document.getElementById('tr-${tidx}').remove();calcTotalPassViajante(${vidx});calcTotalForm()"
        style="height:30px;width:28px;border:1px solid color-mix(in srgb,var(--erro) 35%,transparent);border-radius:var(--raio);background:var(--erro-bg);color:var(--erro);cursor:pointer;font-size:12px;margin-top:14px"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
    </div>
  </div>`;
  document.getElementById(`vn-trechos-${vidx}`).appendChild(el.firstChild);
}

function addDiariaPreenchida(vidx,d){
  const didx=diariaIdx++;
  const qtd=parseFloat(d.quantidade||0);
  const unit=parseFloat(d.valor_unitario||0);
  const el=document.createElement('div');
  el.innerHTML=`<div class="diaria-row" id="di-${didx}">
    <input class="form-control" name="di-tipo-${didx}" data-vidx="${vidx}" type="text" value="${esc(d.tipo_diaria||'Diária padrão')}" style="height:30px;font-size:11px">
    <input class="form-control" name="di-qtd-${didx}" data-vidx="${vidx}" type="number" min="0" value="${qtd}"
      style="height:30px;font-size:11px;text-align:center" oninput="calcSubDiariaViajante(${didx},${vidx})">
    <input class="form-control" name="di-unit-${didx}" data-vidx="${vidx}" type="number" step="0.01" value="${unit}"
      style="height:30px;font-size:11px;text-align:right" oninput="calcSubDiariaViajante(${didx},${vidx})">
    <div id="di-sub-${didx}" style="font-family:var(--font-mono);font-size:11px;font-weight:600;text-align:right;padding:0 2px">${fmtBRL(qtd*unit)}</div>
    <button onclick="document.getElementById('di-${didx}').remove();calcTotalDiarViajante(${vidx});calcTotalForm()"
      style="height:30px;width:28px;border:1px solid color-mix(in srgb,var(--erro) 35%,transparent);border-radius:var(--raio);background:var(--erro-bg);color:var(--erro);cursor:pointer;font-size:12px"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
  </div>`;
  document.getElementById(`vn-diarias-${vidx}`).appendChild(el.firstChild);
}

function buildFormProtocolo(){
  return`
  <!-- DADOS DO EVENTO -->
  <div class="form-secao">
    <div class="form-secao-header"><span style="font-size:18px"><svg class="vi-ic p"><use href="#vi-prancheta"/></svg></span><span class="form-secao-titulo">Dados do evento</span></div>
    <div class="form-secao-body">
      <div class="form-group">
        <label class="form-label">Objetivo / Evento <span class="obrig">*</span></label>
        <textarea class="form-control" id="f-objetivo" rows="2" placeholder="Descreva o objetivo da viagem ou nome do evento..."></textarea>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Destino principal <span class="obrig">*</span></label>
          <input class="form-control" id="f-destino" type="text" placeholder="Ex: Brasília/DF" oninput="propagarDestinoViajantes()">
        </div>
        <div class="form-group">
          <label class="form-label">Nº SEI</label>
          <input class="form-control" id="f-sei" type="text" placeholder="Preencher quando disponível" style="font-family:var(--font-mono)">
        </div>
      </div>
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Data de saída <span class="obrig">*</span></label>
          <input class="form-control" id="f-saida" type="date" min="${viSaidaMinima()}" onchange="propagarDatasViajantes()">
          <div style="font-size:11px;color:var(--cinza-500);margin-top:3px">Pelo menos 5 dias depois da data do protocolo: a partir de ${fmtData(viSaidaMinima())}.</div>
        </div>
        <div class="form-group">
          <label class="form-label">Data de retorno</label>
          <input class="form-control" id="f-retorno" type="date" min="${viSaidaMinima()}" onchange="propagarDatasViajantes()">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Fonte do recurso <span class="obrig">*</span></label>
        <div class="grid-2">
          <select class="form-control" id="f-linha" aria-label="Linha (atividade)" onchange="mudarLinhaFonte()">${opcoesLinha(null)}</select>
          <select class="form-control" id="f-fonte" aria-label="TDR de passagens e diárias" onchange="atualizarSaldoFonte()">${opcoesFonte(null)}</select>
        </div>
        <div id="f-fonte-saldo" style="font-size:11px;margin-top:4px;color:var(--cinza-500)"></div>
        <small style="color:var(--cinza-500);font-size:11px">Aparecem a linha 2.1.7 e as linhas pelas quais você é responsável ou substituto, com TDR de reserva para passagens e diárias.</small>
      </div>
      <div class="form-group">
        <label class="form-label">E-mail do solicitante</label>
        <input class="form-control" id="f-email-sol" type="email" value="${esc(appState.usuario?.email||'')}">
      </div>
      <div class="form-group">
        <label class="form-label">Observações</label>
        <textarea class="form-control" id="f-obs" rows="1"></textarea>
      </div>
    </div>
  </div>

  <!-- VIAJANTES -->
  <div id="viajantes-container"></div>

  <!-- TOTAL -->
  <div style="background:var(--verde-bg);border:1px solid var(--lin);border-radius:var(--raio-lg);padding:12px 16px;display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
    <div>
      <div style="font-size:11px;color:var(--cinza-600);margin-bottom:2px">Total estimado do protocolo</div>
      <div id="total-protocolo" style="font-family:var(--font-mono);font-size:20px;font-weight:700;color:var(--verde-medio)">R$ 0,00</div>
    </div>
    <button class="btn btn-secondary btn-sm" onclick="addViajante()">+ Adicionar viajante</button>
  </div>`;
}

// ── Gerenciar viajantes no form ────────────────────────────────
function addViajante(){
  const idx=viajanteIdx++;
  viajantesForm.push({idx,temPass:false,temDiar:false});
  embarqueFiles[idx]=[];
  const dest=document.getElementById('f-destino')?.value||'';
  const saida=document.getElementById('f-saida')?.value||'';
  const retorno=document.getElementById('f-retorno')?.value||'';

  const el=document.createElement('div');
  el.id=`viajante-block-${idx}`;
  el.innerHTML=renderViajanteForm(idx,dest,saida,retorno);
  document.getElementById('viajantes-container').appendChild(el);
}

function renderViajanteForm(idx,dest,saida,retorno){
  return`<div class="viajante-form-card">
    <div class="viajante-form-header">
      <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;background:var(--info);color:#fff;padding:1px 8px;border-radius:3px">Viajante ${idx+1}</span>
      <span class="form-secao-titulo" style="color:var(--info-txt)">Dados do viajante</span>
      <div style="margin-left:auto;display:flex;align-items:center;gap:8px">
        <div class="toggle-group">
          <button class="toggle-btn ativo" id="vn-nac-btn-${idx}" onclick="toggleIntl(${idx},false)">Nacional</button>
          <button class="toggle-btn" id="vn-intl-btn-${idx}" onclick="toggleIntl(${idx},true)">Internacional</button>
        </div>
        <button onclick="removerViajante(${idx})" style="width:24px;height:24px;border:1px solid color-mix(in srgb,var(--erro) 35%,transparent);border-radius:50%;background:var(--erro-bg);color:var(--erro);cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
      </div>
    </div>
    <div class="viajante-form-body">
      <!-- Busca de beneficiário -->
      <div style="margin-bottom:10px;position:relative">
        <label class="form-label" style="font-size:10px">Buscar beneficiário <span class="obrig">*</span></label>
        <input class="form-control" id="vn-busca-${idx}" type="text" style="height:34px;font-size:12px"
          placeholder="Digite nome ou CPF para buscar no cadastro..."
          oninput="buscarBenefViajante(${idx})"
          onblur="setTimeout(()=>fecharDropBenef(${idx}),220)">
        <div id="vn-drop-${idx}" style="display:none;position:absolute;top:100%;left:0;right:0;background:#fff;border:1px solid var(--borda);border-radius:var(--raio);box-shadow:0 4px 16px rgba(0,0,0,.12);z-index:200;max-height:220px;overflow-y:auto"></div>
      </div>
      <!-- Status do beneficiário -->
      <div id="vn-benef-status-${idx}" style="margin-bottom:10px"></div>
      <!-- Campos do viajante (preenchidos automaticamente) -->
      <input type="hidden" id="vn-benef-id-${idx}" value="">
      <input type="hidden" id="vn-email-${idx}" value="">
      <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;margin-bottom:12px">
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-size:10px">Nome completo</label>
          <input class="form-control" id="vn-nome-${idx}" type="text" style="height:34px;font-size:12px;background:var(--cinza-50);color:var(--cinza-700)" readonly placeholder="Preenchido ao selecionar beneficiário">
        </div>
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-size:10px">Função</label>
          <input class="form-control" id="vn-func-${idx}" type="text" style="height:34px;font-size:12px" list="funcoes-list-${idx}" placeholder="Cargo/Função">
          <datalist id="funcoes-list-${idx}">${FUNCOES.map(f=>`<option value="${f}">`).join('')}</datalist>
        </div>
        <div class="form-group" style="margin:0">
          <label class="form-label" style="font-size:10px">CPF</label>
          <input class="form-control" id="vn-cpf-${idx}" type="text" style="height:34px;font-size:12px;font-family:var(--font-mono);background:var(--cinza-50);color:var(--cinza-700)" readonly placeholder="000.000.000-00">
        </div>
      </div>

      <!-- PASSAGEM -->
      <div style="border:1px solid var(--borda);border-radius:var(--raio);margin-bottom:10px;overflow:hidden">
        <div style="padding:8px 12px;background:var(--cinza-50);border-bottom:1px solid var(--borda);display:flex;align-items:center;gap:10px">
          <span style="font-size:15px"><svg class="vi-ic p"><use href="#vi-bilhete"/></svg></span>
          <span style="font-size:12px;font-weight:600;flex:1">Passagem</span>
          <div class="toggle-group">
            <button class="toggle-btn" id="vn-pass-sim-${idx}" onclick="toggleViajante(${idx},'pass',true)">Sim</button>
            <button class="toggle-btn ativo" id="vn-pass-nao-${idx}" onclick="toggleViajante(${idx},'pass',false)">Não</button>
          </div>
        </div>
        <div id="vn-pass-sec-${idx}" style="display:none;padding:12px">
          <div class="form-group" style="margin-bottom:10px">
            <label class="form-label" style="font-size:10px">SPD Passagem</label>
            <input class="form-control" id="vn-spd-pass-${idx}" type="text" style="height:32px;font-size:12px;max-width:280px;font-family:var(--font-mono)" placeholder="Preenchido após emissão pela UNESCO">
          </div>
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--cinza-500);margin-bottom:6px">Trechos</div>
          <div id="vn-trechos-${idx}"></div>
          <button class="btn btn-secondary btn-sm" style="font-size:11px" onclick="addTrechoViajante(${idx})">+ Adicionar trecho</button>
          <div style="text-align:right;margin-top:8px;font-size:11px;font-weight:600">
            Total passagens: <span id="vn-total-pass-${idx}" style="font-family:var(--font-mono);color:var(--azul-medio)">R$ 0,00</span>
          </div>
        </div>
      </div>

      <!-- DIÁRIAS -->
      <div style="border:1px solid var(--borda);border-radius:var(--raio);overflow:hidden">
        <div style="padding:8px 12px;background:var(--cinza-50);border-bottom:1px solid var(--borda);display:flex;align-items:center;gap:10px">
          <span style="font-size:15px"><svg class="vi-ic p"><use href="#vi-cama"/></svg></span>
          <span style="font-size:12px;font-weight:600;flex:1">Diárias</span>
          <div class="toggle-group">
            <button class="toggle-btn" id="vn-diar-sim-${idx}" onclick="toggleViajante(${idx},'diar',true)">Sim</button>
            <button class="toggle-btn ativo" id="vn-diar-nao-${idx}" onclick="toggleViajante(${idx},'diar',false)">Não</button>
          </div>
        </div>
        <div id="vn-diar-sec-${idx}" style="display:none;padding:12px">
          <div class="form-group" style="margin-bottom:10px">
            <label class="form-label" style="font-size:10px">SPD Diárias</label>
            <input class="form-control" id="vn-spd-diar-${idx}" type="text" style="height:32px;font-size:12px;max-width:280px;font-family:var(--font-mono)" placeholder="Preenchido após emissão pela UNESCO">
          </div>
          <div style="display:grid;grid-template-columns:1fr 70px 110px 90px 34px;gap:6px;align-items:center;margin-bottom:4px;padding:0 2px">
            ${['Tipo','Qtd.','Valor unit.','Subtotal',''].map(h=>`<span style="font-size:9px;font-weight:700;text-transform:uppercase;color:var(--cinza-500)">${h}</span>`).join('')}
          </div>
          <div id="vn-diarias-${idx}"></div>
          <button class="btn btn-secondary btn-sm" style="font-size:11px" onclick="addDiariaViajante(${idx})">+ Adicionar linha</button>
          <div id="vn-dias-info-${idx}" style="font-size:11px;color:var(--azul-medio);margin-top:4px"></div>
          <div style="text-align:right;margin-top:8px;font-size:11px;font-weight:600">
            Total diárias: <span id="vn-total-diar-${idx}" style="font-family:var(--font-mono);color:var(--aviso)">R$ 0,00</span>
          </div>
        </div>
      </div>

    </div>
  </div>`;
}

function removerViajante(idx){
  document.getElementById(`viajante-block-${idx}`)?.remove();
  viajantesForm=viajantesForm.filter(v=>v.idx!==idx);
  calcTotalForm();
}

function toggleViajante(idx,tipo,sim){
  const sec=document.getElementById(`vn-${tipo==='pass'?'pass':'diar'}-sec-${idx}`);
  const btnS=document.getElementById(`vn-${tipo==='pass'?'pass':'diar'}-sim-${idx}`);
  const btnN=document.getElementById(`vn-${tipo==='pass'?'pass':'diar'}-nao-${idx}`);
  if(sec)sec.style.display=sim?'block':'none';
  if(btnS)btnS.classList.toggle('ativo',sim);
  if(btnN)btnN.classList.toggle('ativo',!sim);
  // Ao abrir passagem, adicionar trechos de ida e volta automaticamente
  if(sim&&tipo==='pass'){
    const lista=document.getElementById(`vn-trechos-${idx}`);
    if(lista&&lista.children.length===0){
      addTrechoViajante(idx,'ida');
      addTrechoViajante(idx,'volta');
    }
  }
  // Ao abrir diária, adicionar 1 linha e calcular
  if(sim&&tipo==='diar'){
    const lista=document.getElementById(`vn-diarias-${idx}`);
    if(lista&&lista.children.length===0){
      addDiariaViajante(idx);
      calcDiariasViajante(idx);
    }
  }
  const vf=viajantesForm.find(v=>v.idx===idx);
  if(vf){if(tipo==='pass')vf.temPass=sim;else vf.temDiar=sim;}
}

// ── Propagação automática ──────────────────────────────────────
function propagarDestinoViajantes(){
  const dest=document.getElementById('f-destino')?.value||'';
  // Propaga destino para todos os campos tr-dest de todos os viajantes
  document.querySelectorAll('[name^="tr-dest-"]').forEach(el=>{el.value=dest;});
}

function propagarDatasViajantes(){
  const saida=document.getElementById('f-saida')?.value||'';
  document.querySelectorAll('[name^="tr-saida-"]').forEach(el=>{el.value=saida;});
  // Calcular diárias para cada viajante
  document.querySelectorAll('[id^="vn-diar-sec-"]').forEach(sec=>{
    if(sec.style.display!=='none'){
      const idx=sec.id.split('-').pop();
      calcDiariasViajante(parseInt(idx));
    }
  });
}

// ── Trechos ────────────────────────────────────────────────────
function addTrechoViajante(vidx, sentido){
  const tidx=trechoIdx++;
  const dest=document.getElementById('f-destino')?.value||'';
  const saida=document.getElementById('f-saida')?.value||'';
  const retorno=document.getElementById('f-retorno')?.value||'';
  // Definir origem/destino/data conforme sentido
  let orig='', destTrecho=dest, dataTrecho=saida;
  if(sentido==='ida'){
    orig='Rio Branco/AC'; destTrecho=dest; dataTrecho=saida;
  } else if(sentido==='volta'){
    orig=dest; destTrecho='Rio Branco/AC'; dataTrecho=retorno;
  } else {
    // Manual: pegar destino do campo anterior ou vazio
    const origemPrev=document.querySelector(`#vn-trechos-${vidx} [name^="tr-dest-"]`);
    orig=origemPrev?origemPrev.value:'';
  }

  const el=document.createElement('div');
  el.innerHTML=`<div class="trecho-row" id="tr-${tidx}">
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr 90px 80px 1fr auto;gap:6px;align-items:end">
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Origem</label>
        <input class="form-control" name="tr-orig-${tidx}" data-vidx="${vidx}" type="text" value="${esc(orig)}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Destino</label>
        <input class="form-control" name="tr-dest-${tidx}" data-vidx="${vidx}" type="text" value="${esc(destTrecho)}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Tipo</label>
        <select class="form-control" name="tr-tipo-${tidx}" style="height:30px;font-size:11px">
          ${TIPOS_TRECHO.map(t=>`<option value="${t}">${t}</option>`).join('')}</select></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Data</label>
        <input class="form-control" name="tr-saida-${tidx}" type="date" value="${dataTrecho}" style="height:30px;font-size:11px"></div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Hr Saída</label>
        <input class="form-control" name="tr-hr-saida-${tidx}" type="time" style="height:30px;font-size:11px" oninput="atualizarPeriodo(${tidx})"></div>
      <div style="display:flex;flex-direction:column;justify-content:flex-end">
        <label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Período</label>
        <span id="tr-periodo-${tidx}" style="height:30px;display:flex;align-items:center;font-size:11px;font-weight:600;color:var(--txt-3)">—</span>
      </div>
      <div><label style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">Valor R$</label>
        <input class="form-control" name="tr-val-${tidx}" type="number" step="0.01" placeholder="UNESCO"
          style="height:30px;font-size:11px" oninput="calcTotalPassViajante(${vidx})"></div>
      <button onclick="document.getElementById('tr-${tidx}').remove();calcTotalPassViajante(${vidx});calcTotalForm()"
        style="height:30px;width:28px;border:1px solid color-mix(in srgb,var(--erro) 35%,transparent);border-radius:var(--raio);background:var(--erro-bg);color:var(--erro);cursor:pointer;font-size:12px;margin-top:14px"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
    </div>
  </div>`;
  document.getElementById(`vn-trechos-${vidx}`).appendChild(el.firstChild);
}

function calcTotalPassViajante(vidx){
  let total=0;
  document.querySelectorAll(`[name^="tr-val-"][data-vidx="${vidx}"]`).forEach(i=>{
    total+=parseFloat(i.value||0);
  });
  // Fallback: varrer todos os trechos deste viajante
  if(total===0){
    document.querySelectorAll(`#vn-trechos-${vidx} [name^="tr-val-"]`).forEach(i=>{
      total+=parseFloat(i.value||0);
    });
  }
  const el=document.getElementById(`vn-total-pass-${vidx}`);
  if(el)el.textContent=fmtBRL(total);
  calcTotalForm();
}

// ── Diárias ────────────────────────────────────────────────────
function addDiariaViajante(vidx){
  const didx=diariaIdx++;
  const el=document.createElement('div');
  el.innerHTML=`<div class="diaria-row" id="di-${didx}">
    <input class="form-control" name="di-tipo-${didx}" data-vidx="${vidx}" type="text" value="Diária padrão" style="height:30px;font-size:11px">
    <input class="form-control" name="di-qtd-${didx}" data-vidx="${vidx}" type="number" min="0" value="1"
      style="height:30px;font-size:11px;text-align:center" oninput="calcSubDiariaViajante(${didx},${vidx})">
    <input class="form-control" name="di-unit-${didx}" data-vidx="${vidx}" type="number" step="0.01" placeholder="0,00"
      style="height:30px;font-size:11px;text-align:right" oninput="calcSubDiariaViajante(${didx},${vidx})">
    <div id="di-sub-${didx}" style="font-family:var(--font-mono);font-size:11px;font-weight:600;text-align:right;padding:0 2px">R$ 0,00</div>
    <button onclick="document.getElementById('di-${didx}').remove();calcTotalDiarViajante(${vidx});calcTotalForm()"
      style="height:30px;width:28px;border:1px solid color-mix(in srgb,var(--erro) 35%,transparent);border-radius:var(--raio);background:var(--erro-bg);color:var(--erro);cursor:pointer;font-size:12px"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
  </div>`;
  document.getElementById(`vn-diarias-${vidx}`).appendChild(el.firstChild);
}

function calcSubDiariaViajante(didx,vidx){
  const qtd=parseFloat(document.querySelector(`[name="di-qtd-${didx}"]`)?.value||0);
  const unit=parseFloat(document.querySelector(`[name="di-unit-${didx}"]`)?.value||0);
  const sub=document.getElementById(`di-sub-${didx}`);
  if(sub)sub.textContent=fmtBRL(qtd*unit);
  calcTotalDiarViajante(vidx);
}

function calcTotalDiarViajante(vidx){
  let total=0;
  document.querySelectorAll(`#vn-diarias-${vidx} [name^="di-qtd-"]`).forEach(q=>{
    const didx=q.name.split('-').pop();
    total+=parseFloat(q.value||0)*parseFloat(document.querySelector(`[name="di-unit-${didx}"]`)?.value||0);
  });
  const el=document.getElementById(`vn-total-diar-${vidx}`);
  if(el)el.textContent=fmtBRL(total);
  calcTotalForm();
}

function calcDiariasViajante(vidx){
  const saida=document.getElementById('f-saida')?.value;
  const retorno=document.getElementById('f-retorno')?.value;
  const info=document.getElementById(`vn-dias-info-${vidx}`);
  if(!saida||!retorno){if(info)info.textContent='';return;}
  const dias=Math.ceil((new Date(retorno)-new Date(saida))/(1000*60*60*24));
  if(dias<=0){if(info)info.textContent='Retorno deve ser após saída.';return;}
  document.querySelectorAll(`#vn-diarias-${vidx} [name^="di-qtd-"]`).forEach(el=>{
    el.value=dias;
    calcSubDiariaViajante(el.name.split('-').pop(),vidx);
  });
  if(info)info.textContent=`ℹ ${dias} noite${dias!==1?'s':''} calculadas automaticamente.`;
}

function calcTotalForm(){
  let grand=0;
  // Somar todos os trechos
  document.querySelectorAll('[name^="tr-val-"]').forEach(i=>grand+=parseFloat(i.value||0));
  // Somar todas as diárias
  document.querySelectorAll('[name^="di-qtd-"]').forEach(q=>{
    const idx=q.name.split('-').pop();
    grand+=parseFloat(q.value||0)*parseFloat(document.querySelector(`[name="di-unit-${idx}"]`)?.value||0);
  });
  const el=document.getElementById('total-protocolo');
  if(el)el.textContent=fmtBRL(grand);
}

// ══════════════════════════════════════════════════════════════
// SALVAR PROTOCOLO
// ══════════════════════════════════════════════════════════════
// Antecedência: a saída é pelo menos 5 dias depois da data do protocolo (criado_em, hora do Acre).
// A mesma regra está no banco (trg_viagem_antecedencia); aqui só avisa antes.
function viSaidaMinima(){
  const base=(editandoProtocoloId&&protAtual?.criado_em)?new Date(protAtual.criado_em):new Date();
  const acre=new Date(base.getTime()-5*3600*1000); // UTC-5 fixo
  acre.setUTCDate(acre.getUTCDate()+5);
  return acre.toISOString().slice(0,10);
}
function viErroDatas(saida,retorno,enviar){
  if(enviar&&!saida)return 'Informe a data de saída antes de enviar para aprovação.';
  const min=viSaidaMinima();
  if(saida&&saida<min)return `A data de saída tem de ser pelo menos 5 dias depois da data do protocolo. A primeira data possível é ${fmtData(min)}.`;
  if(saida&&retorno&&retorno<saida)return 'A data de retorno não pode ser anterior à data de saída.';
  return null;
}

async function salvarProtocolo(situacaoAlvo='solicitado'){
  const objetivo=document.getElementById('f-objetivo')?.value.trim();
  const destino=document.getElementById('f-destino')?.value.trim();
  if(!objetivo||!destino){toast('Preencha objetivo e destino.','error');return;}
  const erroDatas=viErroDatas(document.getElementById('f-saida')?.value||'',document.getElementById('f-retorno')?.value||'',situacaoAlvo==='solicitado');
  if(erroDatas){toast(erroDatas,'error');document.getElementById('f-saida')?.focus();return;}

  // Coletar viajantes do DOM
  const viajBlocos=document.querySelectorAll('[id^="viajante-block-"]');
  if(!viajBlocos.length){toast('Adicione pelo menos um viajante.','error');return;}

  const viajantesData=[];
  let erros=[];
  viajBlocos.forEach(bloco=>{
    const idx=parseInt(bloco.id.split('-').pop());
    const nome=document.getElementById(`vn-nome-${idx}`)?.value.trim();
    if(!nome){erros.push(`Viajante ${idx+1}: selecione um beneficiário cadastrado pelo campo de busca.`);return;}
    const temPass=document.getElementById(`vn-pass-sim-${idx}`)?.classList.contains('ativo');
    const temDiar=document.getElementById(`vn-diar-sim-${idx}`)?.classList.contains('ativo');

    // Trechos
    const trechos=[];
    let ordem=1;
    bloco.querySelectorAll('[name^="tr-orig-"]').forEach(el=>{
      const tidx=el.name.split('-').pop();
      const val=parseFloat(document.querySelector(`[name="tr-val-${tidx}"]`)?.value||0);
      trechos.push({
        ordem:ordem++,
        origem:el.value||null,
        destino:document.querySelector(`[name="tr-dest-${tidx}"]`)?.value||null,
        tipo:document.querySelector(`[name="tr-tipo-${tidx}"]`)?.value||'Aérea',
        dt_saida:document.querySelector(`[name="tr-saida-${tidx}"]`)?.value||null,
        hr_saida:document.querySelector(`[name="tr-hr-saida-${tidx}"]`)?.value||null,
        valor:val,
      });
    });

    // Diárias
    const diarias=[];
    bloco.querySelectorAll('[name^="di-qtd-"]').forEach(el=>{
      const didx=el.name.split('-').pop();
      const qtd=parseFloat(el.value||0);
      const unit=parseFloat(document.querySelector(`[name="di-unit-${didx}"]`)?.value||0);
      diarias.push({
        tipo_diaria:document.querySelector(`[name="di-tipo-${didx}"]`)?.value||'Diária padrão',
        quantidade:qtd,valor_unitario:unit,
      });
    });

    viajantesData.push({
      idx,nome,
      funcao:document.getElementById(`vn-func-${idx}`)?.value.trim()||null,
      cpf:document.getElementById(`vn-cpf-${idx}`)?.value.trim()||null,
      email:document.getElementById(`vn-email-${idx}`)?.value.trim()||null,
      tem_passagem:temPass, tem_diaria:temDiar,
      spd_passagem:document.getElementById(`vn-spd-pass-${idx}`)?.value.trim()||null,
      spd_diaria:document.getElementById(`vn-spd-diar-${idx}`)?.value.trim()||null,
      sit_passagem:temPass?'solicitado':null,
      sit_diaria:temDiar?'solicitado':null,
      trechos, diarias,
    });
  });

  if(erros.length){toast(erros.join('\n'),'error');return;}
  if(!viajantesData.length){toast('Adicione pelo menos um viajante.','error');return;}
  if(!document.getElementById('f-fonte')?.value){toast('Escolha a linha e o TDR de passagens e diárias.','error');return;}
  if(situacaoAlvo==='solicitado'){
    const x=await excessoFonte();
    if(x?.passa){toast(`Esta viagem (≈ ${usd2(x.usd)}) passa do saldo do TDR ${x.t.tdr_numero} (${usd2(x.t.resta_usd)}). Escolha outra fonte ou reduza a viagem.`,'error');return;}
  }
  // Prestação de contas pendente: confere antes de gravar (o banco recusa de novo; assim nada fica pela metade)
  for(const v of viajantesData){
    const b=await verificarBloqueioPrestacao({cpf:v.cpf,email:v.email});
    if(b){toast(msgBloqueio(v.nome,b),'error');return;}
  }

  let protId, protNumero;

  if(editandoProtocoloId){
    // ── MODO EDIÇÃO — UPDATE ────────────────────────────────────
    const camposUpdate={
      objetivo,
      destino_principal:destino,
      dt_saida:document.getElementById('f-saida')?.value||null,
      dt_retorno:document.getElementById('f-retorno')?.value||null,
      numero_sei:document.getElementById('f-sei')?.value.trim()||null,
      email_solicitante:document.getElementById('f-email-sol')?.value.trim()||null,
      observacoes:document.getElementById('f-obs')?.value.trim()||null,
      tdr_id:document.getElementById('f-fonte')?.value||null,
      situacao:situacaoAlvo,
    };
    const{error:pErr}=await db.from('viagem_protocolos').update(camposUpdate).eq('id',editandoProtocoloId);
    if(pErr){toast(viMsgDatas(pErr.message)||('Erro ao atualizar protocolo: '+pErr.message),'error');return;}
    protId=editandoProtocoloId;
    protNumero=protAtual?.numero||'';
    // Apagar sub-registros para re-inserir limpo
    // Deleta por viajante_id (FK garantida) para evitar violação de constraint ao deletar viajantes
    const viajIdsAntigos=(protAtual?.viajantes||[]).map(v=>v.id).filter(Boolean);
    if(viajIdsAntigos.length){
      const{error:tErr}=await db.from('viagem_trechos').delete().in('viajante_id',viajIdsAntigos);
      if(tErr){toast('Erro ao limpar trechos: '+tErr.message,'error');return;}
      const{error:dErr}=await db.from('viagem_diarias_v2').delete().in('viajante_id',viajIdsAntigos);
      if(dErr){toast('Erro ao limpar diárias: '+dErr.message,'error');return;}
    }
    const{error:vDelErr}=await db.from('viagem_viajantes').delete().eq('protocolo_id',protId);
    if(vDelErr){toast('Erro ao limpar viajantes: '+vDelErr.message,'error');return;}
  } else {
    // ── MODO CRIAÇÃO — INSERT ───────────────────────────────────
    const{data:prot,error:pErr}=await db.from('viagem_protocolos').insert({
      objetivo,
      destino_principal:destino,
      dt_saida:document.getElementById('f-saida')?.value||null,
      dt_retorno:document.getElementById('f-retorno')?.value||null,
      numero_sei:document.getElementById('f-sei')?.value.trim()||null,
      email_solicitante:document.getElementById('f-email-sol')?.value.trim()||null,
      observacoes:document.getElementById('f-obs')?.value.trim()||null,
      atividade_id:ATIV_217,
      tdr_id:document.getElementById('f-fonte')?.value||null,
      criado_por:appState.usuario.id,
      situacao:situacaoAlvo,
    }).select().single();
    if(pErr){toast(viMsgDatas(pErr.message)||('Erro ao criar protocolo: '+pErr.message),'error');return;}
    protId=prot.id;
    protNumero=prot.numero;
  }

  // Inserir viajantes + trechos + diárias (igual para criação e edição)
  for(const v of viajantesData){
    const{data:viaj,error:vErr}=await db.from('viagem_viajantes').insert({
      protocolo_id:protId,
      nome:v.nome, funcao:v.funcao, cpf:v.cpf, email:v.email||null,
      tem_passagem:v.tem_passagem, tem_diaria:v.tem_diaria,
      spd_passagem:v.spd_passagem, spd_diaria:v.spd_diaria,
      sit_passagem:v.sit_passagem, sit_diaria:v.sit_diaria,
    }).select().single();
    if(vErr){toast(viMsgDatas(vErr.message)||('Erro viajante: '+vErr.message),'error');return;}

    if(v.tem_passagem&&v.trechos.length){
      await db.from('viagem_trechos').insert(
        v.trechos.map(tr=>({...tr,viajante_id:viaj.id,protocolo_id:protId}))
      );
    }
    if(v.tem_diaria&&v.diarias.length){
      await db.from('viagem_diarias_v2').insert(
        v.diarias.map(d=>({...d,viajante_id:viaj.id,protocolo_id:protId}))
      );
    }
  }

  const ehEdicao=!!editandoProtocoloId;
  const msg=situacaoAlvo==='rascunho'
    ?`Rascunho ${protNumero} ${ehEdicao?'atualizado':'salvo'}! Envie para aprovação quando estiver pronto.`
    :`Protocolo ${protNumero} enviado para aprovação!`;
  toast(msg,'success');

  if(situacaoAlvo==='rascunho'){
    if(ehEdicao){
      // Edição: fechar e recarregar — protAtual ficaria stale, não manter modal aberto
      editandoProtocoloId=null;
      fecharModal();await carregar();
    } else {
      // Criação nova: habilitar "Enviar para aprovação" e bloquear novo save para evitar duplicação
      const btnEnv=document.getElementById('btn-enviar-aprov');
      if(btnEnv){
        btnEnv.disabled=false;
        btnEnv.style.opacity='1';
        btnEnv.style.cursor='pointer';
        btnEnv.removeAttribute('title');
        btnEnv.onclick=()=>enviarParaAprovacao(protId);
      }
      const btnRasc=document.getElementById('btn-salvar-rasc');
      if(btnRasc){btnRasc.disabled=true;btnRasc.style.opacity='.4';btnRasc.style.cursor='not-allowed';}
      carregar();
    }
    return;
  }

  await enviarEmailAuto(protId,'solicitado');
  editandoProtocoloId=null;
  fecharModal();await carregar();
}

// ── Timeline do fluxo ─────────────────────────────────────────
const CAMPOS_EDITAVEIS_LABELS={
  objetivo:'Objetivo',destino_principal:'Destino',dt_saida:'Data de saída',dt_retorno:'Data de retorno',
  numero_sei:'Nº SEI',email_solicitante:'E-mail do solicitante',atividade_id:'Atividade',
  observacoes:'Observações',numero:'Número'
};
const CAMPOS_TRANSICAO_STATUS=new Set([
  'situacao','aprovado_por','aprovado_em','rejeitado_por','rejeitado_em','rejeitado_motivo',
  'realizado_por','realizado_em','cancelado_por','cancelado_em','cancelado_motivo',
  'notificado_unesco_em','notificado_unesco_conclusao_em','atualizado_em'
]);
// Etapas do protocolo (só exibição): solicitado → aprovado → UNESCO avisada → prestação → realizado
function viEtapas(p){
  const fim=['cancelado','rejeitado'].includes(p.situacao);
  const ordem=['rascunho','solicitado','aprovado','em_prestacao','realizado'];
  const at=Math.max(0,ordem.indexOf(p.situacao));
  const dt=d=>d?new Date(d).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):'';
  const pz=prazoPrestacao(p);
  const E=[
    ['Solicitado','pessoa',at>=1||fim,at===0&&!fim,dt(p.criado_em)],
    ['Aprovado','check',at>=2,at===1&&!fim,dt(p.aprovado_em)],
    ['UNESCO avisada','email',!!p.notificado_unesco_em,at===2&&!p.notificado_unesco_em&&!fim,dt(p.notificado_unesco_em)],
    ['Prestação','prancheta',at>=4,at===3,at===3&&pz?'até '+pz.prazo.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'}):''],
    ['Realizado','bandeira',at>=4,false,dt(p.realizado_em)]];
  let h=E.map(([r,ic,ok,atual,d])=>`<li class="${ok?'ok':atual?'atual':''}"><span class="b">${viIc(ok?'check':ic,'p')}</span><span class="e">${r}</span><span class="d">${d||'—'}</span></li>`).join('');
  if(fim)h+=`<li class="fim"><span class="b">${viIc(p.situacao==='cancelado'?'bloq':'x','p')}</span><span class="e">${SIT_LABELS[p.situacao]}</span><span class="d">${dt(p.cancelado_em||p.rejeitado_em)||'—'}</span></li>`;
  return `<ol class="vi-etapas" style="--c:var(--vi-${{rascunho:'ras',solicitado:'sol',aprovado:'apr',em_prestacao:'pre'}[p.situacao]||'rea'})" aria-label="Etapas do protocolo">${h}</ol>`;
}

function renderTimeline(p){
  const nome=id=>id?(p._nomes?.[id]||'Usuário'):null;
  const por=id=>id?` — por ${nome(id)}`:'';
  const etapas=[];
  // Criação
  if(p.criado_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-lapis"/></svg>', cor:'var(--txt-3)',
    label:'Solicitação criada',
    data:p.criado_em,
    desc:(p.situacao==='rascunho'?'Rascunho salvo':'Enviado para aprovação')+por(p.criado_por)
  });
  // Aprovação
  if(p.aprovado_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-check"/></svg>', cor:'var(--ok)',
    label:'Aprovado',
    data:p.aprovado_em,
    desc:'Aguardando emissão de SPDs pela UNESCO'+por(p.aprovado_por)
  });
  // Notificação UNESCO
  if(p.notificado_unesco_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-email"/></svg>', cor:'var(--info)',
    label:'UNESCO notificada',
    data:p.notificado_unesco_em,
    desc:'E-mail de solicitação enviado'
  });
  // Rejeição
  if(p.rejeitado_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-x"/></svg>', cor:'var(--erro)',
    label:'Rejeitado',
    data:p.rejeitado_em,
    desc:(p.rejeitado_motivo?`Motivo: ${p.rejeitado_motivo.substring(0,60)}`:'')+por(p.rejeitado_por)
  });
  // Cancelamento
  if(p.cancelado_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-bloq"/></svg>', cor:'var(--erro)',
    label:'Cancelado',
    data:p.cancelado_em,
    desc:(p.cancelado_motivo?`Motivo: ${p.cancelado_motivo.substring(0,60)}`:'')+por(p.cancelado_por)
  });
  // Prestação
  // em_prestacao entra sozinho após a data de retorno: "enviada" quando todos os viajantes estão em dia
  // (situação de cada um vem do banco: vw_viagem_prestacao_viajante; sem ela, conta só o relatório)
  if(p.situacao==='em_prestacao'){
    const comRegra=(p.viajantes||[]).some(v=>prestDe(v));
    const devem=comRegra?(p.viajantes||[]).filter(v=>prestConta(prestDe(v))):(p.viajantes||[]).filter(v=>v.desfecho!=='nao_realizada');
    const enviaram=comRegra?devem.filter(v=>prestDe(v).situacao==='em_dia'):devem.filter(v=>v.relatorio_url);
    const completa=devem.length&&enviaram.length===devem.length;
    etapas.push(completa?{
      icone:'<svg class="vi-ic p"><use href="#vi-prancheta"/></svg>', cor:'var(--ia)',
      label:'Prestação enviada',
      data:enviaram.map(v=>v.relatorio_data).filter(Boolean).sort().pop()||null,
      desc:'Documentos aguardando confirmação pelo coordenador/admin'
    }:{
      icone:'<svg class="vi-ic p"><use href="#vi-relogio"/></svg>', cor:'var(--alerta)',
      label:'Aguardando envio de documentos',
      data:null,
      desc:enviaram.length?`${enviaram.length} de ${devem.length} viajantes já estão em dia (quem está em dia não fica bloqueado)`:'O viajante ainda não enviou a prestação de contas'
    });
  }
  if(p.situacao==='realizado') etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-prancheta"/></svg>', cor:'var(--ok)',
    label:'Prestação confirmada',
    data:p.realizado_em||null,
    desc:'Documentos validados'+por(p.realizado_por)
  });
  // Realizado
  if(p.realizado_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-bandeira"/></svg>', cor:'var(--ok)',
    label:'Realizado',
    data:p.realizado_em,
    desc:'Lançado no financeiro'+por(p.realizado_por)
  });

  // UNESCO — conclusão
  if(p.notificado_unesco_conclusao_em) etapas.push({
    icone:'<svg class="vi-ic p"><use href="#vi-email"/></svg>', cor:'var(--info-txt)',
    label:'UNESCO notificada — conclusão',
    data:p.notificado_unesco_conclusao_em,
    desc:'E-mail com os documentos de prestação de contas enviado à UNESCO'
  });

  // Notificações enviadas por e-mail
  const NOTIF_LABELS_LOCAL={solicitado:'Solicitação registrada',aprovado:'Aprovação',rejeitado:'Não aprovado',em_prestacao:'Prestação de contas',realizado:'Conclusão',conclusao_unesco:'UNESCO — conclusão (reenvio)',devolucao_unesco:'UNESCO — devolução (comprovante ou pedido de reembolso)'};
  (p.notif_log||[]).forEach(n=>{
    etapas.push({
      icone:'<svg class="vi-ic p"><use href="#vi-email"/></svg>', cor:'var(--info)',
      label:`Notificação — ${NOTIF_LABELS_LOCAL[n.evento]||n.evento}`,
      data:n.enviado_em,
      desc:`${n.total_enviados} e-mail(s) enviado(s)`+por(n.enviado_por)
    });
  });

  // Edições de conteúdo (trilha de auditoria — quem editou o quê)
  (p._auditLog||[]).forEach(a=>{
    if(a.operacao!=='UPDATE'||!a.campos_alterados)return;
    const campos=Object.keys(a.campos_alterados).filter(c=>!CAMPOS_TRANSICAO_STATUS.has(c));
    if(!campos.length)return;
    const rotulos=campos.map(c=>CAMPOS_EDITAVEIS_LABELS[c]||c);
    etapas.push({
      icone:'<svg class="vi-ic p"><use href="#vi-lapis"/></svg>', cor:'var(--alerta-txt)',
      label:'Editado',
      data:a.criado_em,
      desc:`${rotulos.join(', ')}`+por(a.usuario_id)
    });
  });

  // Ordenar por data
  etapas.sort((a,b)=>{if(!a.data)return 1;if(!b.data)return -1;return new Date(a.data)-new Date(b.data);});

  if(!etapas.length) return '<div style="font-size:11px;color:var(--cinza-400)">Nenhum evento registrado.</div>';

  return etapas.map((e,i)=>`
    <div style="display:flex;gap:8px;align-items:flex-start;${i<etapas.length-1?'padding-bottom:8px;border-left:2px solid var(--ok-bg);margin-left:9px;padding-left:12px;':'margin-left:9px;padding-left:12px;'}">
      <div style="width:20px;height:20px;border-radius:50%;background:${e.cor};color:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;flex-shrink:0;margin-left:-21px">${e.icone}</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:11px;font-weight:600;color:var(--cinza-900)">${e.label}</div>
        ${e.data?`<div style="font-size:10px;color:var(--cinza-500)">${new Date(e.data).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}</div>`:''}
        ${e.desc?`<div style="font-size:10px;color:var(--cinza-600);margin-top:1px">${esc(e.desc)}</div>`:''}
      </div>
    </div>`).join('');
}

// ══════════════════════════════════════════════════════════════
// DETALHE DO PROTOCOLO
// ══════════════════════════════════════════════════════════════
async function abrirDetalhe(id){
  prestFormAberta=false;
  const isAdmin=['super_admin','coordenacao'].includes(appState.perfil);
  const podeComp=['financeiro','super_admin','coordenacao'].includes(appState.perfil);
  // Tudo o que só depende do id sai de uma vez (antes eram 8 consultas uma depois da outra)
  const[{data:p},{data:auditLog},{data:regra},,cp,cotRows,trocas]=await Promise.all([
    db.from('viagem_protocolos')
      .select(`*,viajantes:viagem_viajantes(*,beneficiario:beneficiarios(email),trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*)),notif_log:viagem_notif_log(*),devolucoes:viagem_devolucoes(*),comprovantes:viagem_comprovantes(*)`)
      .eq('id',id).single(),
    // Trilha de auditoria (quem editou o quê) — leitura restrita a super_admin/coordenacao via RLS
    db.from('audit_log')
      .select('usuario_id,operacao,campos_alterados,criado_em')
      .eq('tabela','viagem_protocolos').eq('registro_id',id)
      .order('criado_em',{ascending:true}),
    // Quem pode decidir é o banco (fn_viagem_regra): a tela só pergunta para mostrar os botões
    db.rpc('fn_viagem_pode_decidir',{p_protocolo:id}),
    // Situação da prestação de cada viajante (vw_viagem_prestacao_viajante)
    prestRecarregar(id),
    // Quem anexa bilhete/comprovante de diárias (regra no banco: financeiro/coordenação/super_admin fora do protocolo)
    podeComp?db.rpc('fn_viagem_comp_pode',{p_protocolo:id,p_usuario:appState.usuario.id}):null,
    // cotação atual para admin/coordenação (disponível no TDR de execução direta)
    isAdmin?db.from('cotacoes_usd').select('cotacao').order('data_ref',{ascending:false}).limit(1):null,
    // Trocas de relatório/cartões e quem pode trocar (migração 20261216_viagem_prestacao_troca)
    prestTrocasCarregar(id),
  ]);
  if(!p)return;
  p._trocas=trocas.trocas;p._trocaveis=trocas.trocaveis;
  p._auditLog=auditLog||[];
  p._regra=regra||{decisoes:[]};
  p._compPode=!!(cp&&cp.data);

  // Resolver nomes de todos os atores citados no protocolo
  const idsAtores=[...new Set([
    p.criado_por,p.aprovado_por,p.rejeitado_por,p.realizado_por,p.cancelado_por,
    ...(p.notif_log||[]).map(n=>n.enviado_por),
    ...p._auditLog.map(a=>a.usuario_id),
    ...p._trocas.map(t=>t.feito_por)
  ].filter(Boolean))];
  p._nomes={};
  await Promise.all([
    idsAtores.length?db.from('usuarios').select('id,nome_completo').in('id',idsAtores)
      .then(({data:usrs})=>(usrs||[]).forEach(u=>p._nomes[u.id]=u.nome_completo)):null,
    // Devoluções que a pessoa logada pode confirmar (regra no banco; a tela só pergunta)
    devCarregarPodeConfirmar(p),
  ]);

  protAtual=p;
  const canEditValues=['super_admin','financeiro'].includes(appState.perfil);
  const viajantes=p.viajantes||[];
  const total=calcTotalProtocolo(p);
  const numDias=p.dt_retorno&&p.dt_saida?Math.ceil((new Date(p.dt_retorno)-new Date(p.dt_saida))/(1000*60*60*24)):null;

  const cotacaoAtual=isAdmin?parseFloat(cotRows?.data?.[0]?.cotacao||1):1;
  p._cotacao=cotacaoAtual;
  // o que esta viagem ainda vai consumir do TDR (já aprovada/lançada não conta de novo)
  const jaLancado=['aprovado','em_prestacao','realizado'].includes(p.situacao);
  const tdrDireta=tdrDe(p);
  const restaBRL=tdrDireta?Number(tdrDireta.resta_usd||0)*cotacaoAtual:0;
  const excedeTdr=!!tdrDireta&&!jaLancado&&total>restaBRL+0.01;

  document.getElementById('mp-titulo').innerHTML=`<span class="proto-num">${esc(p.numero)}</span> <span>${esc(p.destino_principal||'—')}</span> <span class="sit-badge sb-${p.situacao}">${SIT_LABELS[p.situacao]||esc(p.situacao)}</span>`;
  document.getElementById('mp-sub').textContent=`${viajantes.length} viajante${viajantes.length!==1?'s':''}${p.numero_sei?' · SEI '+p.numero_sei:''}`;

  // Banner devolvido (rascunho com motivo)
  const bannerDevolvido = p.situacao==='rascunho' && p.rejeitado_motivo
    ? `<div class="vi-banner al">${viIc('volta')}<div><b>Protocolo devolvido para correção</b><div>${esc(p.rejeitado_motivo)}</div></div></div>` : '';

  // Banner prazo prestação (retorno + 5 dias)
  let bannerPrestacao = '';
  const pz=p.situacao==='em_prestacao'?prazoPrestacao(p):null;
  if(pz){
    const pd=pz.prazo.toLocaleDateString('pt-BR');
    bannerPrestacao=pz.dias<0
      ? `<div class="vi-banner er">${viIc('alerta')}<span><b>Prazo encerrado:</b> prestação de contas atrasada (venceu em ${pd}).</span></div>`
      : `<div class="vi-banner in">${viIc('relogio')}<span><b>Prazo da prestação de contas: ${pd}</b> (${pz.dias} dia${pz.dias!==1?'s':''}). Cartões de embarque e relatório de viagem de cada viajante.</span></div>`;
  }

  let html=`${viEtapas(p)}${bannerDevolvido}${bannerPrestacao}
  <!-- Cabeçalho -->
  <div class="vi-g2" style="margin-bottom:16px">
    <div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:12px">
      ${[
        ['Objetivo',p.objetivo],['Destino',p.destino_principal],
        ['Saída',p.dt_saida?fmtData(p.dt_saida):null],
        ['Retorno',p.dt_retorno?fmtData(p.dt_retorno):null],
        ...(numDias?[['Duração',numDias+'d']]:[]),
        ['SEI',p.numero_sei],['Solicitante',p.email_solicitante],
        ['Observações',p.observacoes]
      ].filter(([,v])=>v).map(([l,v])=>`
        <div style="display:flex;gap:8px;padding:4px 0;border-bottom:1px solid var(--borda);font-size:12px">
          <span style="color:var(--cinza-500);min-width:100px;flex-shrink:0">${l}</span>
          <span style="color:var(--cinza-900)">${esc(v)}</span>
        </div>`).join('')}
    </div>
    <div style="background:var(--verde-bg);border:1px solid var(--lin);border-radius:var(--raio);padding:12px;display:flex;flex-direction:column;gap:10px">
      <div>
        <div style="font-size:10px;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px">Total do protocolo</div>
        <div style="font-family:var(--font-mono);font-size:22px;font-weight:700;color:var(--verde-medio)">${fmtBRL(total)}</div>
        ${isAdmin&&tdrDireta?`<div style="margin-top:6px;padding:6px 8px;background:${excedeTdr?'var(--erro-bg)':'var(--ok-bg)'};border-radius:var(--raio);border:1px solid ${excedeTdr?'color-mix(in srgb,var(--erro) 35%,transparent)':'color-mix(in srgb,var(--ok) 40%,transparent)'}">
          <div style="font-size:9px;text-transform:uppercase;font-weight:700;color:var(--cinza-500);margin-bottom:2px">Disponível no TDR ${esc(tdrDireta.tdr_numero)}</div>
          <div style="font-size:11px;font-weight:600;color:var(--cinza-900)">${usd2(tdrDireta.resta_usd)} · ≈ ${fmtBRL(restaBRL)}</div>
          <div style="font-size:10px;color:var(--cinza-500)">${excedeTdr?'Esta viagem passa do TDR: a aprovação será recusada.':`${Number(tdrDireta.pct_consumido||0).toLocaleString('pt-BR')}% do TDR já consumido`}</div>
        </div>`:''}
        ${appState.perfil==='super_admin'&&!['cancelado','rejeitado','nao_realizado'].includes(p.situacao)?`<button type="button" class="btn btn-secondary btn-sm" style="margin-top:6px" onclick="abrirTrocaFonte()">${viIc('moeda','p')} Trocar fonte</button>`:''}
      </div>
      <!-- Aviso de ação pendente para admins -->
      ${isAdmin&&p.situacao==='em_prestacao'&&!devPendentes(p)&&!devTodosNaoRealizaram(p)&&!prestFaltaDocs(p).length?`
      <div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px 12px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px"><svg class="vi-ic p"><use href="#vi-relogio"/></svg></span>
        <div>
          <div style="font-size:11px;font-weight:700;color:var(--alerta-txt)">Aguarda sua confirmação</div>
          <div style="font-size:10px;color:var(--alerta-txt)">Clique em <strong>"<svg class="vi-ic p"><use href="#vi-check"/></svg> Confirmar realizado"</strong> abaixo para validar a prestação e lançar no financeiro.</div>
        </div>
      </div>`:''}
      <!-- Timeline do fluxo -->
      <div>
        <div style="font-size:9px;text-transform:uppercase;font-weight:700;color:var(--cinza-500);margin-bottom:6px;letter-spacing:.05em">Histórico do fluxo</div>
        ${renderTimeline(p)}
      </div>
    </div>
  </div>

  <!-- Viajantes -->
  <div style="font-size:13px;font-weight:700;margin-bottom:10px">Viajantes (${viajantes.length})</div>`;

  viajantes.forEach((v,vi)=>{
    const totalPass=(v.trechos||[]).reduce((s,t)=>s+parseFloat(t.valor||0),0);
    const totalDiar=(v.diarias||[]).reduce((s,d)=>s+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0);
    html+=`
    <div style="border:1px solid var(--borda);border-radius:var(--raio-lg);margin-bottom:12px;overflow:hidden">
      <div style="padding:10px 14px;background:var(--azul-bg);border-bottom:1px solid color-mix(in srgb,var(--info) 35%,transparent);display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;background:var(--info);color:#fff;padding:1px 8px;border-radius:3px">Viajante ${vi+1}</span>
        <span style="font-size:13px;font-weight:600;color:var(--cinza-900)">${esc(v.nome)}</span>
        ${v.funcao?`<span style="font-size:11px;color:var(--cinza-600)">${esc(v.funcao)}</span>`:''}
        ${v.cpf?`<span style="font-size:11px;font-family:var(--font-mono);color:var(--cinza-500)">${esc(v.cpf)}</span>`:''}
        <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          ${prestSelo(v)}
          ${v.tem_passagem?`<span class="item-badge ib-${v.sit_passagem||'solicitado'}"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Passagem: ${ITEM_LABELS[v.sit_passagem||'solicitado']}</span>`:`<span class="item-badge ib-nao"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Sem passagem</span>`}
          ${v.tem_diaria?`<span class="item-badge ib-${v.sit_diaria||'solicitado'}"><svg class="vi-ic p"><use href="#vi-cama"/></svg> Diária: ${ITEM_LABELS[v.sit_diaria||'solicitado']}</span>`:`<span class="item-badge ib-nao"><svg class="vi-ic p"><use href="#vi-cama"/></svg> Sem diária</span>`}
          <span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--verde-medio)">${fmtBRL(totalPass+totalDiar)}</span>
        </div>
      </div>
      <div style="padding:12px 14px">
        ${v.spd_passagem||v.spd_diaria?`<div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap">
          ${v.spd_passagem?`<span style="font-family:var(--font-mono);font-size:11px;background:var(--info-bg);color:var(--info-txt);padding:2px 8px;border-radius:3px">SPD Pass: ${esc(v.spd_passagem)}</span>`:''}
          ${v.spd_diaria?`<span style="font-family:var(--font-mono);font-size:11px;background:var(--alerta-bg);color:var(--alerta-txt);padding:2px 8px;border-radius:3px">SPD Diár: ${esc(v.spd_diaria)}</span>`:''}
        </div>`:''}
        ${v.tem_passagem&&v.trechos?.length?`
          <div style="font-size:11px;font-weight:700;color:var(--cinza-700);margin-bottom:6px">Trechos de passagem</div>
          <table style="width:100%;font-size:11px;border-collapse:collapse;margin-bottom:10px">
            <thead><tr style="background:var(--cinza-50)">
              ${['Trecho','Tipo','Data','Valor R$'].map(h=>`<th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda);font-size:9px;text-transform:uppercase;color:var(--cinza-500)">${h}</th>`).join('')}
            </tr></thead>
            <tbody>
              ${(v.trechos||[]).sort((a,b)=>a.ordem-b.ordem).map(tr=>`<tr style="border-bottom:1px solid var(--borda)">
                <td style="padding:6px 8px">${esc(tr.origem||'—')} → ${esc(tr.destino||'—')}</td>
                <td style="padding:6px 8px">${esc(tr.tipo||'—')}</td>
                <td style="padding:6px 8px">${tr.dt_saida?fmtData(tr.dt_saida):'—'}</td>
                <td style="padding:6px 8px;font-family:var(--font-mono);font-weight:600;text-align:right">${fmtBRL(tr.valor)}</td>
              </tr>`).join('')}
              <tr style="background:var(--cinza-50)">
                <td colspan="3" style="padding:6px 8px;font-weight:600;text-align:right">Total passagens</td>
                <td style="padding:6px 8px;font-family:var(--font-mono);font-weight:700;text-align:right;color:var(--azul-medio)">${fmtBRL(totalPass)}</td>
              </tr>
            </tbody>
          </table>`:''}
        ${v.tem_diaria&&v.diarias?.length?`
          <div style="font-size:11px;font-weight:700;color:var(--cinza-700);margin-bottom:6px">Diárias</div>
          <table style="width:100%;font-size:11px;border-collapse:collapse;margin-bottom:10px">
            <thead><tr style="background:var(--cinza-50)">
              ${['Tipo','Qtd.','Valor unit.','Subtotal'].map(h=>`<th style="padding:5px 8px;text-align:left;border-bottom:1px solid var(--borda);font-size:9px;text-transform:uppercase;color:var(--cinza-500)">${h}</th>`).join('')}
            </tr></thead>
            <tbody>
              ${(v.diarias||[]).map(d=>`<tr style="border-bottom:1px solid var(--borda)">
                <td style="padding:6px 8px">${esc(d.tipo_diaria||'—')}</td>
                <td style="padding:6px 8px;text-align:center">${d.quantidade||0}</td>
                <td style="padding:6px 8px;font-family:var(--font-mono)">${fmtBRL(d.valor_unitario)}</td>
                <td style="padding:6px 8px;font-family:var(--font-mono);font-weight:600">${fmtBRL(parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0))}</td>
              </tr>`).join('')}
              <tr style="background:var(--cinza-50)">
                <td colspan="3" style="padding:6px 8px;font-weight:600;text-align:right">Total diárias</td>
                <td style="padding:6px 8px;font-family:var(--font-mono);font-weight:700;color:var(--aviso)">${fmtBRL(totalDiar)}</td>
              </tr>
            </tbody>
          </table>`:''}
        ${renderComprovantesViajante(p,v)}
        ${renderDevolucoesViajante(p,v)}
        ${v.desfecho==='nao_realizada'?'':renderPrestacaoViajante(p,v)}
      </div>
    </div>`;
  });

  document.getElementById('mp-body').innerHTML=html;

  const ehDono=p.criado_por===appState.usuario.id;

  // Footer — botões por perfil e fase
  // "realizado" = pago — cancelar/excluir nunca permitidos nessa fase
  const pago=['realizado','nao_realizado'].includes(p.situacao);
  let footer=`<button class="btn btn-secondary" onclick="fecharModal()">Fechar</button>`;

  // Notificar por e-mail: admin ou dono, em qualquer fase notificável
  if(p.situacao!=='rascunho'&&p.situacao!=='cancelado'&&(ehDono||isAdmin))
    footer+=`<button class="btn" style="margin-left:8px;background:var(--info-bg);color:var(--info-txt);border:1px solid color-mix(in srgb,var(--info) 35%,transparent)" onclick="abrirModalNotif('${p.id}','${p.situacao}')"><svg class="vi-ic p"><use href="#vi-email"/></svg> Notificar</button>`;

  // Cancelar: dono só em rascunho/solicitado; super_admin em qualquer fase não-paga
  // com devolução registrada o protocolo já tem pagamento: cancelar/excluir apagaria o histórico
  const temDev=(p.devolucoes||[]).length>0;
  const podeCancelar=!pago&&!temDev&&p.situacao!=='cancelado'&&p.situacao!=='rejeitado'&&(
    (ehDono&&['rascunho','solicitado'].includes(p.situacao))||
    appState.perfil==='super_admin'
  );
  if(podeCancelar)
    footer+=`<button class="btn" style="margin-left:8px;background:var(--erro-bg);color:var(--erro-txt);border:1px solid color-mix(in srgb,var(--erro) 35%,transparent)" onclick="cancelarProtocolo()"><svg class="vi-ic p"><use href="#vi-x"/></svg> Cancelar</button>`;

  // Excluir: apenas admin, qualquer fase não-paga
  if(!pago && !temDev && isAdmin)
    footer+=`<button class="btn" style="margin-left:8px;background:var(--erro-txt);color:#fff;border:1px solid var(--erro-txt)" onclick="excluirProtocolo()"><svg class="vi-ic p"><use href="#vi-lixo"/></svg> Excluir</button>`;

  // Técnico: editar se solicitado e for dono
  if(ehDono && p.situacao==='solicitado' && !isAdmin)
    footer+=`<button class="btn btn-secondary" style="margin-left:8px" onclick="abrirFormEdicao('${p.id}')"><svg class="vi-ic p"><use href="#vi-lapis"/></svg> Editar</button>`;

  // Decisão (aprovar/devolver/rejeitar): super_admin decide o solicitado; super_admin ou financeiro
  // devolvem o aprovado; quem pediu ou viaja no protocolo nunca decide (regra no banco, com senha)
  const dec=p._regra.decisoes||[];
  const btnDevolver=`<button class="btn" style="background:var(--alerta-bg);color:var(--alerta-txt);border:1px solid color-mix(in srgb,var(--alerta) 40%,transparent)" onclick="abrirModalDevolver()"><svg class="vi-ic p"><use href="#vi-volta"/></svg> Devolver</button>`;
  if(p.situacao==='solicitado'&&dec.length)
    footer+=`<div style="display:flex;gap:8px;margin-left:auto">
      ${dec.includes('devolver')?btnDevolver:''}
      ${dec.includes('rejeitar')?`<button class="btn" style="background:var(--erro-bg);color:var(--erro-txt);border:1px solid color-mix(in srgb,var(--erro) 35%,transparent)" onclick="abrirModalRejeitar()"><svg class="vi-ic p"><use href="#vi-x"/></svg> Rejeitar</button>`:''}
      ${dec.includes('aprovar')?`<button class="btn btn-primary" onclick="aprovarProtocolo()"><svg class="vi-ic p"><use href="#vi-check"/></svg> Aprovar</button>`:''}</div>`;
  else if(p._regra.bloqueio&&['solicitado','aprovado'].includes(p.situacao))
    footer+=`<span style="margin-left:auto;font-size:11px;color:var(--alerta-txt);background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:6px 10px;display:flex;align-items:center;gap:6px"><svg class="vi-ic p"><use href="#vi-alerta"/></svg> ${p._regra.bloqueio==='viajante'?'Você viaja neste protocolo':'Você pediu este protocolo'}: a decisão cabe a outra pessoa.</span>`;
  else if(p.situacao==='solicitado')
    footer+=`<span style="margin-left:auto;font-size:11px;color:var(--cinza-600);display:flex;align-items:center;gap:6px"><svg class="vi-ic p"><use href="#vi-relogio"/></svg> Aguardando aprovação de um super_admin que não esteja no protocolo.</span>`;

  // Admin: SPDs/UNESCO/realizar
  if(isAdmin){
    if(p.situacao==='aprovado')
      footer+=`<div style="display:flex;gap:8px;margin-left:auto">
        ${!p.notificado_unesco_em?`<button class="btn" style="background:var(--info-bg);color:var(--info-txt);border:1px solid color-mix(in srgb,var(--info) 35%,transparent)" onclick="notificarUnescoDireto('${p.id}')"><svg class="vi-ic p"><use href="#vi-email"/></svg> Notificar UNESCO</button>`:`<span style="font-size:11px;color:var(--ok);display:flex;align-items:center;gap:4px"><svg class="vi-ic p"><use href="#vi-email"/></svg> UNESCO notificada em ${fmtData(p.notificado_unesco_em.split('T')[0])}</span>`}
        <button class="btn btn-primary" onclick="abrirFormSPDs()"><svg class="vi-ic p"><use href="#vi-lapis"/></svg> SPDs / Atualizar</button>
      </div>`;
    if(p.situacao==='em_prestacao'&&devPendentes(p))
      footer+=`<span style="margin-left:auto;font-size:11px;color:var(--alerta-txt);display:flex;align-items:center;gap:6px">${viIc('relogio','p')} ${devPendentes(p)} devolução(ões) de diárias pendente(s): conclua antes de confirmar o protocolo.</span>`;
    else if(p.situacao==='em_prestacao'&&devTodosNaoRealizaram(p))
      footer+=`<span style="margin-left:auto;font-size:11px;color:var(--cinza-600);display:flex;align-items:center;gap:6px">${viIc('volta','p')} Nenhum viajante foi: o protocolo fecha como "não realizado" quando as devoluções das diárias forem confirmadas; o reembolso das passagens segue com a UNESCO.</span>`;
    else if(p.situacao==='em_prestacao'&&prestFaltaDocs(p).length)
      footer+=`<span style="margin-left:auto;font-size:11px;color:var(--alerta-txt);display:flex;align-items:center;gap:6px">${viIc('relogio','p')} Falta a prestação de ${esc(prestFaltaDocs(p).map(v=>v.nome).join(', '))}: o protocolo só é confirmado com relatório e cartões de embarque de quem viajou.</span>`;
    else if(p.situacao==='em_prestacao')
      footer+=`<button class="btn btn-primary" style="margin-left:auto;background:var(--ok)" onclick="realizarProtocolo()"><svg class="vi-ic p"><use href="#vi-check"/></svg> Confirmar realizado → lançar financeiro</button>`;
    if(['realizado','nao_realizado'].includes(p.situacao)){
      if(p.notificado_unesco_conclusao_em){
        footer+=`<div style="display:flex;align-items:center;gap:8px;margin-left:auto">
          <span style="font-size:11px;color:var(--ok);display:flex;align-items:center;gap:4px"><svg class="vi-ic p"><use href="#vi-email"/></svg> UNESCO notificada (conclusão) em ${fmtData(p.notificado_unesco_conclusao_em.split('T')[0])}</span>
          <button class="btn btn-secondary btn-sm" style="font-size:11px" data-unesco-conc onclick="notificarUnescoConcluso('${p.id}').then(ok=>{if(ok){fecharModal();carregar();}})"><svg class="vi-ic p"><use href="#vi-refazer"/></svg> Reenviar</button>
        </div>`;
      }else{
        footer+=`<button class="btn" data-unesco-conc style="margin-left:auto;background:var(--info-bg);color:var(--info-txt);border:1px solid color-mix(in srgb,var(--info) 35%,transparent)" onclick="notificarUnescoConcluso('${p.id}').then(ok=>{if(ok){fecharModal();carregar();}})"><svg class="vi-ic p"><use href="#vi-email"/></svg> Notificar UNESCO — conclusão</button>`;
      }
    }
  }

  if(p.situacao==='aprovado'&&dec.includes('devolver'))
    footer+=`<span style="margin-left:8px">${btnDevolver}</span>`;

  // Rascunho: dono pode editar e enviar para aprovação
  if(p.situacao==='rascunho'&&(ehDono||isAdmin)){
    footer+=`<button class="btn btn-secondary" style="margin-left:auto" onclick="abrirFormEdicao('${p.id}')"><svg class="vi-ic p"><use href="#vi-lapis"/></svg> Editar rascunho</button>`;
    footer+=`<button class="btn btn-primary" style="margin-left:8px" onclick="enviarParaAprovacao('${p.id}')"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Enviar para aprovação</button>`;
  }

  // Atualizar valores (diárias/passagens): super_admin e financeiro
  // em_prestacao: isAdmin não tem outro botão de valores nessa fase, então mostra aqui
  // aprovado: financeiro não tem acesso ao SPDs, então mostra aqui; isAdmin já tem via SPDs
  if(canEditValues&&p.situacao==='em_prestacao')
    footer+=`<button class="btn btn-secondary" style="margin-left:8px" onclick="abrirFormValores()"><svg class="vi-ic p"><use href="#vi-moeda"/></svg> Atualizar valores</button>`;
  if(canEditValues&&!isAdmin&&p.situacao==='aprovado')
    footer+=`<button class="btn btn-secondary" style="margin-left:auto" onclick="abrirFormValores()"><svg class="vi-ic p"><use href="#vi-moeda"/></svg> Atualizar valores</button>`;

  // Prestação: disponível quando o protocolo está em prestação (a partir da data de retorno).
  // Cada viajante envia a parte dele sem esperar os outros; quem gere o protocolo envia por todos.
  const souViajPrest=(p.viajantes||[]).some(v=>v.desfecho!=='nao_realizada'&&devSouViajante(v));
  if(p.situacao==='em_prestacao'&&(isAdmin||ehDono||souViajPrest))
    footer+=`<button class="btn btn-secondary" style="margin-left:${isAdmin?'8px':'auto'}" onclick="abrirPrestacao('${p.id}')"><svg class="vi-ic p"><use href="#vi-prancheta"/></svg> ${(p.viajantes||[]).some(v=>v.relatorio_url)?'<svg class="vi-ic p"><use href="#vi-lapis"/></svg> Atualizar prestação':'<svg class="vi-ic p"><use href="#vi-prancheta"/></svg> Prestação de contas'}</button>`;

  document.getElementById('mp-footer').innerHTML=footer;
  document.getElementById('modal-prot').classList.add('aberto');
}

// ══════════════════════════════════════════════════════════════
// COMPROVANTES DA EMISSÃO — bilhete e pagamento das diárias (20261120_viagem_comprovantes)
// Grava só fn_viagem_comprovante_salvar (financeiro/coordenação/super_admin fora do protocolo).
// Bilhete: o total vira o valor real das passagens e o lançamento a pagar acompanha (no banco).
// O roteiro em PDF é lido no navegador por ViagemBilhete (js/viagem-bilhete.js); quem anexa confere.
// ══════════════════════════════════════════════════════════════
let compCtx=null;
function renderComprovantesViajante(p,v){
  if(!['aprovado','em_prestacao','realizado','nao_realizado'].includes(p.situacao))return'';
  if(!v.tem_passagem&&!v.tem_diaria)return'';
  const comps=(p.comprovantes||[]).filter(c=>c.viajante_id===v.id&&c.ativo);
  const pode=p._compPode&&p.situacao!=='nao_realizado';
  const bil=comps.filter(c=>c.tipo==='bilhete'), dia=comps.filter(c=>c.tipo==='diaria');
  const linha=c=>`<div class="vi-dev-item">
    <span class="vi-dev-comp">${viIc(c.tipo==='bilhete'?'bilhete':'moeda','p')}${c.tipo==='bilhete'?'Bilhete':'Diárias pagas'}</span>
    <span class="mono">${fmtBRL(c.valor_brl)}</span>
    <div class="vi-dev-det">${c.tipo==='bilhete'
      ?[c.agencia,c.ordem_servico?'O.S. '+c.ordem_servico:'',c.localizador?'localizador <b>'+esc(c.localizador)+'</b>':'',c.bilhete?'bilhete '+esc(c.bilhete):'',c.dt_emissao?'emitido em '+fmtData(c.dt_emissao):''].filter(Boolean).map(x=>x.startsWith('localizador')?x:esc(x)).join(' · ')
      :(c.dt_pagamento?'pago em '+fmtData(c.dt_pagamento):'')}
      · <a href="#" data-arquivo="${esc(c.arquivo_url)}">${viIc('clipe','p')}${esc(c.arquivo_nome||'arquivo')}</a>${c.observacao?` · ${esc(c.observacao)}`:''}</div>
    ${pode?`<div class="vi-dev-acoes"><button type="button" class="btn btn-secondary btn-sm" onclick="abrirComp('${v.id}','${c.tipo}','${c.id}')">${viIc('refazer','p')}Trocar</button></div>`:''}
  </div>`;
  const falta=[];
  if(v.tem_passagem&&!bil.length)falta.push(pode?`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirComp('${v.id}','bilhete')">${viIc('bilhete','p')}Anexar bilhete</button>`:'<span class="vi-chip al">Bilhete ainda não anexado</span>');
  else if(v.tem_passagem&&pode)falta.push(`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirComp('${v.id}','bilhete')">${viIc('mais','p')}Outro bilhete</button>`);
  if(v.tem_diaria&&!dia.length)falta.push(pode?`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirComp('${v.id}','diaria')">${viIc('moeda','p')}Anexar comprovante de diárias</button>`:'<span class="vi-chip al">Diárias: comprovante ainda não anexado</span>');
  return `<div class="vi-comp"><div class="vi-dev-cab">${viIc('doc','p')}<b>Comprovantes da emissão</b></div>
    ${comps.map(linha).join('')}${falta.length?`<div class="vi-dev-acoes">${falta.join('')}</div>`:''}</div>`;
}
function compErro(m){const el=document.getElementById('comp-erro');el.textContent=m||'';el.style.display=m?'block':'none';}
function abrirComp(viajId,tipo,substitui){
  const p=protAtual;const v=(p?.viajantes||[]).find(x=>x.id===viajId);if(!v)return;
  compCtx={v,tipo,substitui:substitui||null,lido:false};
  const bil=tipo==='bilhete';
  document.getElementById('comp-titulo').innerHTML=`${viIc(bil?'bilhete':'moeda','p')} ${substitui?'Trocar':'Anexar'} ${bil?'bilhete':'comprovante de pagamento das diárias'}`;
  document.getElementById('comp-sub').textContent=`${p.numero} · ${v.nome}`;
  document.getElementById('comp-campos-bilhete').style.display=bil?'':'none';
  document.getElementById('comp-pag-wrap').style.display=bil?'none':'';
  document.getElementById('comp-val-rot').innerHTML=(bil?'Total do bilhete (R$)':'Valor pago (R$)')+' <span class="obrig">*</span>';
  ['comp-arq','comp-loc','comp-bil','comp-ag','comp-os','comp-emi','comp-tar','comp-tax','comp-val','comp-pag','comp-obs'].forEach(i=>document.getElementById(i).value='');
  if(!bil){
    const diar=(v.diarias||[]).reduce((s,d)=>s+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0);
    document.getElementById('comp-val').value=diar?diar.toFixed(2):'';
  }
  document.getElementById('comp-leitura').innerHTML=bil?'<span style="color:var(--cinza-500)">Escolha o roteiro em PDF: os campos são preenchidos pela leitura do arquivo. Confira antes de anexar.</span>':'';
  document.getElementById('comp-info').innerHTML=`${viIc('relogio','p')}<span>${bil
    ?'O total do bilhete passa a ser o valor real das passagens deste viajante e atualiza o lançamento enquanto ele estiver a pagar.'
    :'Só registra o comprovante. O pagamento do lançamento continua em Financeiro › Efetivar pagamento, com senha.'}${substitui?' O comprovante anterior fica no histórico.':''}</span>`;
  compErro('');
  document.getElementById('modal-comp').classList.add('aberto');
}
function compSomar(){
  const t=parseFloat(document.getElementById('comp-tar').value)||0, x=parseFloat(document.getElementById('comp-tax').value)||0;
  if(t||x)document.getElementById('comp-val').value=(t+x).toFixed(2);
}
async function compLerArquivo(){
  const f=document.getElementById('comp-arq').files[0];const el=document.getElementById('comp-leitura');
  if(!f||compCtx?.tipo!=='bilhete'||!window.ViagemBilhete)return;
  el.innerHTML='<span style="color:var(--cinza-500)">Lendo o arquivo…</span>';
  try{
    const r=await ViagemBilhete.ler(f);
    if(!r.achou){el.innerHTML=`<span style="color:var(--alerta-txt)">${r.motivo==='nao_pdf'?'Imagem: preencha os campos à mão.':'Não foi possível ler o texto deste arquivo: preencha os campos à mão.'}</span>`;return;}
    const set=(id,v)=>{if(v!=null&&v!=='')document.getElementById(id).value=v;};
    set('comp-loc',r.localizador);set('comp-bil',r.bilhete);set('comp-ag',r.agencia);set('comp-os',r.ordem_servico);set('comp-emi',r.dt_emissao);
    set('comp-tar',r.tarifa_brl!=null?r.tarifa_brl.toFixed(2):null);set('comp-tax',r.taxas_brl!=null?r.taxas_brl.toFixed(2):null);
    set('comp-val',r.valor_brl!=null?r.valor_brl.toFixed(2):null);
    compCtx.lido=true;
    const nomeOk=!r.passageiro||ViagemBilhete.mesmoNome(r.passageiro,compCtx.v.nome);
    el.innerHTML=`<span style="color:var(--ok-txt)">${viIc('check','p')} Lido do arquivo${r.passageiro?`: passageiro ${esc(r.passageiro)}`:''}. Confira os campos.</span>`
      +(nomeOk?'':`<div style="color:var(--erro-txt);margin-top:4px">${viIc('alerta','p')} O passageiro do bilhete não parece ser <b>${esc(compCtx.v.nome)}</b>. Confira se é o arquivo certo.</div>`);
  }catch(e){el.innerHTML='<span style="color:var(--alerta-txt)">Não foi possível ler o arquivo agora: preencha os campos à mão.</span>';}
}
async function compEnviar(file,protId){
  if(file.size>15*1024*1024)throw new Error('Arquivo acima de 15 MB.');
  const ext=(file.name.split('.').pop()||'pdf').toLowerCase().replace(/[^a-z0-9]/g,'');
  const path=`comprovantes/${protId}/${crypto.randomUUID()}.${ext}`;
  const sha=await devSha256(file);
  const{error}=await db.storage.from('viagens-arquivos').upload(path,file,{upsert:false,contentType:file.type||undefined});
  if(error)throw new Error('Falha ao enviar o arquivo: '+error.message);
  return {url:db.storage.from('viagens-arquivos').getPublicUrl(path).data.publicUrl,nome:file.name,sha};
}
async function confirmarComp(){
  const c=compCtx;if(!c)return;
  const f=document.getElementById('comp-arq').files[0];
  const val=document.getElementById('comp-val').value;
  if(!f){compErro('Escolha o arquivo.');return;}
  if(val===''||!(parseFloat(val)>=0)){compErro('Informe o valor.');return;}
  if(c.tipo==='diaria'&&!document.getElementById('comp-pag').value){compErro('Informe a data do pagamento.');return;}
  const btn=document.getElementById('comp-btn');btn.disabled=true;compErro('');
  try{
    const arq=await compEnviar(f,protAtual.id);
    const g=id=>document.getElementById(id).value.trim()||null;
    const dados={valor_brl:val,observacao:g('comp-obs'),lido_do_pdf:c.lido};
    if(c.tipo==='bilhete')Object.assign(dados,{localizador:g('comp-loc'),bilhete:g('comp-bil'),agencia:g('comp-ag'),ordem_servico:g('comp-os'),
      dt_emissao:g('comp-emi'),tarifa_brl:g('comp-tar'),taxas_brl:g('comp-tax')});
    else dados.dt_pagamento=g('comp-pag');
    const{data,error}=await db.rpc('fn_viagem_comprovante_salvar',{p_viajante:c.v.id,p_tipo:c.tipo,p_dados:dados,
      p_url:arq.url,p_nome:arq.nome,p_sha256:arq.sha,p_substitui:c.substitui});
    if(error)throw error;
    document.getElementById('modal-comp').classList.remove('aberto');
    toast(c.tipo==='bilhete'
      ?(data?.lancamento==='atualizado'?`Bilhete anexado. Passagens agora em ${fmtBRL(data.passagens_brl)} e o lançamento foi atualizado.`:'Bilhete anexado.')
      :'Comprovante de diárias anexado.','success');
    await abrirDetalhe(protAtual.id);carregar();
  }catch(e){compErro(devMsg(e));}
  finally{btn.disabled=false;}
}

// ══════════════════════════════════════════════════════════════
// VIAGEM NÃO REALIZADA / DEVOLUÇÕES (20261120_viagem_devolucoes)
// Regras todas no banco: fn_viagem_registrar_desfecho, fn_viagem_devolucao_informar,
// fn_viagem_devolucao_confirmar (só pela Edge Function, com senha) e fn_viagem_devolucao_cancelar.
// A tela só mostra os botões e monta os pedidos.
// ══════════════════════════════════════════════════════════════
const DEV_ST={aguardando_devolucao:['Aguardando devolução do viajante','al'],devolvido:['Devolvido — aguarda confirmação do financeiro','in'],
  aguardando_unesco:['Aguardando resposta da UNESCO/agência','al'],confirmado:['Confirmado','ok'],cancelado:['Cancelado','']};
// Antes de confirmar, a devolução vai à UNESCO (20261226_viagem_devolucao_unesco): o comprovante das diárias sai
// SOZINHO quando o viajante o grava (20261227_viagem_devolucao_unesco_auto; botão só para reenviar ou se o envio
// automático falhar 5 vezes). O reembolso da PASSAGEM fica a cargo da UNESCO/agência (20261228_viagem_encerrar_sem_passagem):
// pedir pelo botão é opcional, ela não segura o protocolo e o financeiro confirma quando a UNESCO informar o resultado.
const DEV_AUTO_MAX=5;
const devAutoFalhou=d=>d.componente==='diaria'&&!d.unesco_enviado_em&&(d.unesco_auto_tentativas||0)>=DEV_AUTO_MAX;
function devRotulo(d){
  if(d.componente==='diaria'&&d.status==='devolvido')
    return d.unesco_enviado_em?['Enviado à UNESCO — aguarda a confirmação do crédito','in']
      :devAutoFalhou(d)?['Envio automático falhou','al']
      :['Comprovante recebido — enviando à UNESCO','in'];
  if(d.componente==='passagem'&&d.status==='aguardando_unesco')
    return d.unesco_enviado_em?['Pedido enviado à UNESCO — aguarda o resultado','in']:['Reembolso com a UNESCO — aguarda o resultado','in'];
  return DEV_ST[d.status]||[d.status,''];
}
const DEV_FORMA={deposito:'Depósito na conta da UNESCO',reembolso_dinheiro:'Reembolso em dinheiro',credito_companhia:'Crédito com a companhia',sem_reembolso:'Sem reembolso'};
const DEV_PEND=['aguardando_devolucao','devolvido','aguardando_unesco'];
let devAtual=null;
// só a devolução de diárias segura o protocolo; a passagem segue com a UNESCO mesmo depois do encerramento
function devPendentes(p){return (p.devolucoes||[]).filter(d=>['aguardando_devolucao','devolvido'].includes(d.status)).length;}
function devPassagensUnesco(p){return (p.devolucoes||[]).filter(d=>d.componente==='passagem'&&d.status==='aguardando_unesco').length;}
function devTodosNaoRealizaram(p){
  const vs=(p.viajantes||[]).filter(v=>v.tem_passagem||v.tem_diaria);
  return vs.length>0&&vs.every(v=>v.desfecho==='nao_realizada');
}
const devNorm=t=>String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
function devSouViajante(v){
  const u=appState.usuario||{};
  return (!!u.email&&(devNorm(u.email)===devNorm(v.email)||devNorm(u.email)===devNorm(v.beneficiario?.email)))
      ||(!!u.nome_completo&&devNorm(u.nome_completo)===devNorm(v.nome));
}
function devPodeOperar(p,v){
  return ['super_admin','coordenacao'].includes(appState.perfil)||p.criado_por===appState.usuario?.id||devSouViajante(v);
}
async function devCarregarPodeConfirmar(p){
  const conf=['financeiro','super_admin'].includes(appState.perfil);
  const env=['financeiro','coordenacao','super_admin'].includes(appState.perfil);
  if(!conf&&!env)return;
  const pend=(p.devolucoes||[]).filter(d=>['devolvido','aguardando_unesco'].includes(d.status));
  await Promise.all(pend.flatMap(d=>[
    conf?db.rpc('fn_viagem_devolucao_pode_confirmar',{p_devolucao:d.id}).then(({data})=>{d._conf=data||{};}):null,
    env?db.rpc('fn_viagem_devolucao_pode_enviar_unesco',{p_devolucao:d.id}).then(({data})=>{d._env=data||{};}):null,
  ]));
}
function devErro(pre,msg){const el=document.getElementById(pre+'-erro');el.textContent=msg||'';el.style.display=msg?'block':'none';}
const devMsg=e=>String(e?.message||e||'Erro').replace(/^[A-Z_]+:\s*/,'');

function renderDevolucoesViajante(p,v){
  const devs=(p.devolucoes||[]).filter(d=>d.viajante_id===v.id).sort((a,b)=>String(a.criado_em).localeCompare(String(b.criado_em)));
  const podeReg=['aprovado','em_prestacao'].includes(p.situacao)&&!v.desfecho&&v.lancamento_id&&(v.tem_passagem||v.tem_diaria)&&devPodeOperar(p,v);
  if(!devs.length&&!v.desfecho&&!podeReg)return'';
  const isAdmin=['super_admin','coordenacao'].includes(appState.perfil);
  let h=`<div class="vi-dev">`;
  if(v.desfecho){
    h+=`<div class="vi-dev-cab">${viIc('volta','p')}<b>${v.desfecho==='nao_realizada'?'Viagem não realizada':'Viagem realizada em parte'}</b>
      <span class="vi-dev-just">${esc(v.desfecho_justificativa||'')}</span></div>`;
  }
  devs.forEach(d=>{
    const[rot,cls]=devRotulo(d);
    const comp=d.componente==='diaria'?'Diárias':'Passagem';
    let det='';
    if(d.componente==='diaria'){
      det=`a devolver <b>${fmtBRL(d.valor_previsto_brl)}</b>${d.prazo&&d.status==='aguardando_devolucao'?` até ${fmtData(d.prazo)}`:''}`;
      if(d.valor_informado_brl!=null)det+=` · informado ${fmtBRL(d.valor_informado_brl)} em ${fmtData(d.dt_devolucao)}`;
    }else{
      det=`bilhete <b>${fmtBRL(d.valor_previsto_brl)}</b>`;
    }
    if(d.status==='confirmado'){
      det+=` · ${esc(DEV_FORMA[d.forma]||d.forma||'')}: <b>${fmtBRL(d.valor_creditado_brl)}</b> de volta ao TDR`
        +(d.valor_creditado_usd?` (US$ ${Number(d.valor_creditado_usd).toLocaleString('pt-BR',{minimumFractionDigits:2})})`:'');
      if(d.componente==='passagem')det+=` · custo de cancelamento <b>${fmtBRL(d.custo_cancelamento_brl)}</b>`;
      if(d.credito_companhia_brl)det+=` · crédito com a companhia ${fmtBRL(d.credito_companhia_brl)}`;
    }
    if(d.unesco_enviado_em)det+=` · ${d.componente==='diaria'?'comprovante enviado':'pedido enviado'} à UNESCO em ${fmtData(String(d.unesco_enviado_em).split('T')[0])}${d.unesco_enviado_auto?' (automático)':''}${d.unesco_envios>1?` (${d.unesco_envios} envios)`:''}`;
    else if(devAutoFalhou(d)&&d.unesco_auto_erro)det+=` · envio automático à UNESCO falhou: ${esc(d.unesco_auto_erro)}`;
    if(d.status==='cancelado')det+=` · ${esc(d.cancelado_motivo||'')}`;
    const docs=[d.comprovante_url?`<a href="#" data-arquivo="${esc(d.comprovante_url)}">${viIc('clipe','p')}comprovante</a>`:'',
                d.documento_url?`<a href="#" data-arquivo="${esc(d.documento_url)}">${viIc('clipe','p')}documento UNESCO/agência</a>`:''].filter(Boolean).join(' ');
    const acoes=[];
    if(d.componente==='diaria'&&['aguardando_devolucao','devolvido'].includes(d.status)&&devPodeOperar(p,v))
      acoes.push(`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirDevInformar('${d.id}')">${viIc('upload','p')}${d.status==='devolvido'?'Trocar comprovante':'Informar devolução'}</button>`);
    // diária: o envio é automático; o botão aparece para reenviar ou quando o automático falhou
    if(d._env?.pode&&(d.componente!=='diaria'||d.unesco_enviado_em||devAutoFalhou(d))){
      const ehD=d.componente==='diaria';
      const rotEnv=d.unesco_enviado_em?(ehD?'Reenviar à UNESCO':'Reenviar pedido à UNESCO'):(ehD?'Enviar à UNESCO':'Pedir reembolso à UNESCO');
      acoes.push(`<button type="button" class="btn ${d.unesco_enviado_em||!ehD?'btn-secondary':'btn-primary'} btn-sm" data-dev-unesco="${d.id}" onclick="abrirDevUnesco('${d.id}')">${viIc('email','p')}${rotEnv}</button>`);
    }
    if(d._conf?.pode)
      acoes.push(`<button type="button" class="btn btn-primary btn-sm" onclick="abrirDevConfirmar('${d.id}')">${viIc('check','p')}Confirmar</button>`);
    else if(d._conf?.falta_unesco)
      acoes.push(d.componente==='diaria'&&!devAutoFalhou(d)
        ?`<span class="vi-chip in">${viIc('email','p')}Aguardando o envio automático à UNESCO</span>`
        :`<span class="vi-chip al">${viIc('email','p')}Envie à UNESCO antes de confirmar</span>`);
    else if(d._conf?.bloqueio)
      acoes.push(`<span class="vi-chip al">${viIc('alerta','p')}Você ${d._conf.bloqueio==='viajante'?'viaja':'pediu'} neste protocolo: outra pessoa confirma</span>`);
    if(isAdmin&&DEV_PEND.includes(d.status))
      acoes.push(`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirDevCancelar('${d.id}')">${viIc('x','p')}Cancelar</button>`);
    h+=`<div class="vi-dev-item ${d.status==='cancelado'?'canc':''}">
      <span class="mono vi-dev-num">${esc(d.numero||'')}</span>
      <span class="vi-dev-comp">${viIc(d.componente==='diaria'?'cama':'aviao','p')}${comp}</span>
      <span class="vi-chip ${cls}">${esc(rot)}</span>
      <div class="vi-dev-det">${det}${docs?` · ${docs}`:''}</div>
      ${acoes.length?`<div class="vi-dev-acoes">${acoes.join('')}</div>`:''}
    </div>`;
  });
  if(podeReg)
    h+=`<button type="button" class="btn btn-secondary btn-sm" onclick="abrirDesfecho('${v.id}')">${viIc('volta','p')}Viagem não realizada ou retorno antecipado</button>`;
  return h+`</div>`;
}

// ── registrar o desfecho ───────────────────────────────────────
let desfechoViaj=null;
function abrirDesfecho(viajId){
  const p=protAtual;const v=(p?.viajantes||[]).find(x=>x.id===viajId);if(!v)return;
  desfechoViaj=v;
  const diar=(v.diarias||[]).reduce((s,d)=>s+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0);
  const pass=(v.trechos||[]).reduce((s,t)=>s+parseFloat(t.valor||0),0);
  v._diar=diar;v._pass=pass;
  document.getElementById('desfecho-sub').textContent=`${p.numero} · ${v.nome}`;
  document.querySelector('input[name="desfecho-tipo"][value="nao_realizada"]').checked=true;
  document.getElementById('desfecho-motivo').value='viagem_nao_realizada';
  document.getElementById('desfecho-just').value='';
  devErro('desfecho','');
  desfechoTipo();
  document.getElementById('modal-desfecho').classList.add('aberto');
}
function desfechoTipo(){
  const v=desfechoViaj;if(!v)return;
  const tipo=document.querySelector('input[name="desfecho-tipo"]:checked').value;
  const wrap=document.getElementById('desfecho-diaria-wrap'),inp=document.getElementById('desfecho-diaria');
  wrap.style.display=v.tem_diaria&&v._diar>0?'':'none';
  inp.value=tipo==='nao_realizada'?v._diar.toFixed(2):'';
  document.getElementById('desfecho-diaria-dica').textContent=`Diárias pagas: ${fmtBRL(v._diar)}.`+(tipo==='parcial'?' Informe só o valor dos dias não usados.':'');
  if(tipo==='parcial')document.getElementById('desfecho-motivo').value='retorno_antecipado';
  const info=[];
  if(v.tem_diaria&&v._diar>0)info.push(`O viajante recebe uma tarefa para devolver as diárias à conta da UNESCO em até 5 dias, com o comprovante.`);
  if(tipo==='nao_realizada'&&v.tem_passagem&&v._pass>0)info.push(`A passagem (${fmtBRL(v._pass)}) fica aguardando a UNESCO/agência; o financeiro registra o reembolso, o crédito ou o custo de cancelamento.`);
  info.push('Nada é lançado agora: o valor só volta ao TDR quando o financeiro confirmar.');
  document.getElementById('desfecho-info').innerHTML=`${viIc('relogio','p')}<span>${info.join(' ')}</span>`;
}
async function confirmarDesfecho(){
  const v=desfechoViaj;if(!v)return;
  const tipo=document.querySelector('input[name="desfecho-tipo"]:checked').value;
  const just=document.getElementById('desfecho-just').value.trim();
  if(just.length<20){devErro('desfecho','Escreva a justificativa (mínimo 20 caracteres).');return;}
  const val=parseFloat(document.getElementById('desfecho-diaria').value);
  if(v.tem_diaria&&v._diar>0&&!(val>0)&&tipo==='parcial'){devErro('desfecho','Informe o valor das diárias não usadas.');return;}
  const btn=document.getElementById('desfecho-btn');btn.disabled=true;devErro('desfecho','');
  const{error}=await db.rpc('fn_viagem_registrar_desfecho',{p_viajante:v.id,p_desfecho:tipo,
    p_motivo:document.getElementById('desfecho-motivo').value,p_justificativa:just,
    p_diaria_devolver_brl:(v.tem_diaria&&v._diar>0&&val>0)?val:null});
  btn.disabled=false;
  if(error){devErro('desfecho',devMsg(error));return;}
  document.getElementById('modal-desfecho').classList.remove('aberto');
  toast('Registrado. As tarefas de devolução foram criadas.','success');
  await abrirDetalhe(protAtual.id);carregar();
}

// ── informar devolução (comprovante) ───────────────────────────
async function devSha256(file){
  const buf=await file.arrayBuffer();
  const h=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function devEnviarArquivo(file,protId){
  if(file.size>15*1024*1024)throw new Error('Arquivo acima de 15 MB.');
  const ext=(file.name.split('.').pop()||'pdf').toLowerCase().replace(/[^a-z0-9]/g,'');
  const path=`devolucoes/${protId}/${crypto.randomUUID()}.${ext}`;
  const sha=await devSha256(file);
  const{error}=await db.storage.from('viagens-arquivos').upload(path,file,{upsert:false,contentType:file.type||undefined});
  if(error)throw new Error('Falha ao enviar o arquivo: '+error.message);
  const{data}=db.storage.from('viagens-arquivos').getPublicUrl(path);
  return {url:data.publicUrl,nome:file.name,sha};
}
function abrirDevInformar(id){
  const d=(protAtual?.devolucoes||[]).find(x=>x.id===id);if(!d)return;
  devAtual=d;
  const v=(protAtual.viajantes||[]).find(x=>x.id===d.viajante_id);
  document.getElementById('devinf-sub').textContent=`${d.numero} · ${v?.nome||''} · a devolver ${fmtBRL(d.valor_previsto_brl)}`;
  document.getElementById('devinf-valor').value=Number(d.valor_informado_brl??d.valor_previsto_brl).toFixed(2);
  document.getElementById('devinf-data').value=d.dt_devolucao||new Date().toLocaleDateString('en-CA',{timeZone:'America/Rio_Branco'});
  document.getElementById('devinf-arq').value='';
  devErro('devinf','');
  document.getElementById('modal-dev-informar').classList.add('aberto');
}
async function confirmarDevInformar(){
  const d=devAtual;if(!d)return;
  const val=parseFloat(document.getElementById('devinf-valor').value);
  const dt=document.getElementById('devinf-data').value;
  const f=document.getElementById('devinf-arq').files[0];
  if(!(val>0)){devErro('devinf','Informe o valor devolvido.');return;}
  if(!dt){devErro('devinf','Informe a data da devolução.');return;}
  if(!f){devErro('devinf','Anexe o comprovante.');return;}
  const btn=document.getElementById('devinf-btn');btn.disabled=true;devErro('devinf','');
  try{
    const arq=await devEnviarArquivo(f,d.protocolo_id);
    const{error}=await db.rpc('fn_viagem_devolucao_informar',{p_devolucao:d.id,p_valor_brl:val,p_dt:dt,
      p_url:arq.url,p_nome:arq.nome,p_sha256:arq.sha});
    if(error)throw error;
    document.getElementById('modal-dev-informar').classList.remove('aberto');
    toast('Devolução informada. O comprovante está sendo enviado à UNESCO; depois o financeiro confirma.','success');
    await devDrenarUnesco();
    await abrirDetalhe(protAtual.id);carregar();
  }catch(e){devErro('devinf',devMsg(e));}
  finally{btn.disabled=false;}
}

// Envio automático do comprovante à UNESCO logo após gravar (o cron viagem-devolucao-emails é a reserva).
// A regra (o que está pendente) é do banco; erro aqui não atrapalha a pessoa.
async function devDrenarUnesco(){
  try{
    const{data:{session}}=await db.auth.getSession();
    await fetch(SUPABASE_URL+'/functions/v1/notificar-unesco-conclusao',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'drenar_devolucoes'})});
  }catch(e){console.warn('Envio automático à UNESCO: fica para a rotina.',e);}
}

// ── confirmar (financeiro, com senha) ──────────────────────────
function abrirDevConfirmar(id){
  const d=(protAtual?.devolucoes||[]).find(x=>x.id===id);if(!d?._conf?.pode)return;
  devAtual=d;
  const v=(protAtual.viajantes||[]).find(x=>x.id===d.viajante_id);
  const ehDiaria=d.componente==='diaria';
  document.getElementById('devconf-titulo').innerHTML=`${viIc('check','p')} Confirmar ${ehDiaria?'devolução de diárias':'resultado da passagem'}`;
  document.getElementById('devconf-resumo').innerHTML=`<strong>${esc(d.numero)}</strong> · ${esc(protAtual.numero)} · ${esc(v?.nome||'')}<br>`
    +(ehDiaria?`Diárias pagas ${fmtBRL(d.valor_pago_brl)} · a devolver ${fmtBRL(d.valor_previsto_brl)} · <b>informado ${fmtBRL(d.valor_informado_brl)}</b> em ${fmtData(d.dt_devolucao)}`
      +(d.comprovante_url?` · <a href="#" data-arquivo="${esc(d.comprovante_url)}">ver comprovante</a>`:'')
      :`Bilhete ${fmtBRL(d.valor_previsto_brl)}`)
    +`<br><span style="color:var(--cinza-600)">Justificativa: ${esc(d.justificativa)}</span>`
    +(d.unesco_enviado_em?`<br><span style="color:var(--cinza-600)">Enviado à UNESCO em ${fmtData(String(d.unesco_enviado_em).split('T')[0])}. Confirme com o que a UNESCO respondeu (crédito e câmbio).</span>`:'');
  document.getElementById('devconf-forma-wrap').style.display=ehDiaria?'none':'';
  document.getElementById('devconf-doc-obrig').style.display=ehDiaria?'none':'';
  document.querySelector('input[name="devconf-forma"][value="reembolso_dinheiro"]').checked=true;
  document.getElementById('devconf-valor').value=ehDiaria?Number(d.valor_informado_brl).toFixed(2):'';
  document.getElementById('devconf-cot').value='';
  document.getElementById('devconf-doc').value='';
  document.getElementById('devconf-obs').value='';
  viDecPreparar('devconf');
  devConfForma();
  document.getElementById('modal-dev-confirmar').classList.add('aberto');
}
function devConfForma(){
  const d=devAtual;if(!d)return;
  const ehDiaria=d.componente==='diaria';
  const forma=ehDiaria?'deposito':document.querySelector('input[name="devconf-forma"]:checked').value;
  document.getElementById('devconf-valor-wrap').style.display=forma==='sem_reembolso'?'none':'';
  document.getElementById('devconf-valor-rot').innerHTML=(forma==='credito_companhia'?'Valor do crédito com a companhia (R$)':forma==='reembolso_dinheiro'?'Valor reembolsado (R$)':'Valor creditado à UNESCO (R$)')+' <span class="obrig">*</span>';
  devConfCusto();
}
function devConfCusto(){
  const d=devAtual;const el=document.getElementById('devconf-custo');
  if(!d||d.componente==='diaria'){el.textContent='';return;}
  const forma=document.querySelector('input[name="devconf-forma"]:checked').value;
  const val=forma==='sem_reembolso'?0:(parseFloat(document.getElementById('devconf-valor').value)||0);
  const custo=Math.max(0,Number(d.valor_previsto_brl)-val);
  el.innerHTML=`Custo de cancelamento registrado: <b>${fmtBRL(custo)}</b>`+(forma==='credito_companhia'?' · o crédito fica anotado, mas não volta ao TDR':'');
}
async function confirmarDevConfirmar(){
  const d=devAtual;if(!d)return;
  const ehDiaria=d.componente==='diaria';
  const forma=ehDiaria?'deposito':document.querySelector('input[name="devconf-forma"]:checked').value;
  const val=parseFloat(document.getElementById('devconf-valor').value);
  const cot=parseFloat(document.getElementById('devconf-cot').value);
  const f=document.getElementById('devconf-doc').files[0];
  const obs=document.getElementById('devconf-obs').value.trim();
  const senha=document.getElementById('devconf-senha').value;
  if(forma!=='sem_reembolso'&&!(val>0)){viDecErro('devconf','Informe o valor.');return;}
  if(!ehDiaria&&!f){viDecErro('devconf','Anexe o documento da UNESCO/agência.');return;}
  if(!senha){viDecErro('devconf','Digite sua senha para confirmar.');return;}
  const btn=document.getElementById('devconf-btn');btn.disabled=true;viDecErro('devconf','');
  try{
    const arq=f?await devEnviarArquivo(f,d.protocolo_id):null;
    const{data:{session}}=await db.auth.getSession();
    const r=await fetch(SUPABASE_URL+'/functions/v1/assinar-remanejamento',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'confirmar_devolucao_viagem',devolucao_id:d.id,forma,
        valor_creditado_brl:(forma==='deposito'||forma==='reembolso_dinheiro')?val:null,
        credito_companhia_brl:forma==='credito_companhia'?val:null,
        cotacao:cot>0?cot:null,documento_url:arq?.url||null,documento_nome:arq?.nome||null,documento_sha256:arq?.sha||null,
        observacao:obs||null,hash:d._conf.hash,senha})
    });
    const j=await r.json().catch(()=>({}));
    if(!j.ok){const e=String(j.erro||'Não foi possível confirmar.');viDecErro('devconf',VI_DEC_ERRO[e]||e.replace(/^[A-Z_]+:\s*/,''));return;}
    document.getElementById('devconf-senha').value='';
    document.getElementById('modal-dev-confirmar').classList.remove('aberto');
    const res=j.resultado||{};
    toast(`Confirmado: ${fmtBRL(res.creditado_brl||0)} de volta ao TDR.`+(res.protocolo_encerrado?' Protocolo encerrado como não realizado.':''),'success');
    await abrirDetalhe(protAtual.id);carregar();
  }catch(e){viDecErro('devconf','Falha: '+devMsg(e));}
  finally{btn.disabled=false;}
}

// ── enviar a devolução à UNESCO (financeiro, coordenação ou super_admin fora do protocolo) ─
// Diária: e-mail com o comprovante do depósito pedindo a confirmação do crédito e o câmbio.
// Passagem: e-mail com o(s) bilhete(s) pedindo o reembolso (ou crédito) junto à agência.
// Regra e trava no banco (fn_viagem_dev_unesco_reservar); a confirmação só libera depois do envio.
let devUniAtual=null,_devUniEnviando=false;
function abrirDevUnesco(id){
  const d=(protAtual?.devolucoes||[]).find(x=>x.id===id);if(!d?._env?.pode)return;
  devUniAtual=d;
  const v=(protAtual.viajantes||[]).find(x=>x.id===d.viajante_id);
  const ehDiaria=d.componente==='diaria';
  document.getElementById('devuni-titulo').innerHTML=`${viIc('email','p')} ${ehDiaria?'Enviar o comprovante à UNESCO':'Pedir o reembolso da passagem à UNESCO'}`;
  const anexos=ehDiaria
    ?(d.comprovante_url?[`<a href="#" data-arquivo="${esc(d.comprovante_url)}">${viIc('clipe','p')}comprovante do depósito</a>`]:[])
    :(protAtual.comprovantes||[]).filter(c=>c.ativo&&c.tipo==='bilhete'&&c.viajante_id===d.viajante_id&&c.arquivo_url)
      .map((c,i,a)=>`<a href="#" data-arquivo="${esc(c.arquivo_url)}">${viIc('clipe','p')}bilhete${a.length>1?' '+(i+1):''}${c.localizador?' · '+esc(c.localizador):''}</a>`);
  document.getElementById('devuni-resumo').innerHTML=`<strong>${esc(d.numero)}</strong> · ${esc(protAtual.numero)} · ${esc(v?.nome||'')}<br>`
    +(ehDiaria?`Diárias pagas ${fmtBRL(d.valor_pago_brl)} · <b>devolvido ${fmtBRL(d.valor_informado_brl)}</b> em ${fmtData(d.dt_devolucao)}`
              :`Bilhete ${fmtBRL(d.valor_previsto_brl)} · passagem não utilizada`)
    +`<br><span style="color:var(--cinza-600)">Justificativa: ${esc(d.justificativa)}</span>`;
  document.getElementById('devuni-texto').innerHTML=(ehDiaria
      ?'O e-mail vai para a UNESCO com o comprovante e pede a <b>confirmação do crédito</b> na conta da UNESCO e o <b>câmbio aplicado</b>.'
      :'O e-mail vai para a UNESCO com o(s) bilhete(s) e pede o <b>reembolso (ou crédito)</b> junto à agência, com o custo de cancelamento e o câmbio.')
    +' Fica registrado no histórico do protocolo e na tarefa do financeiro. Quando a UNESCO responder, o financeiro clica em <b>Confirmar</b>.';
  document.getElementById('devuni-anexos').innerHTML=anexos.length
    ?`<b>Vai anexado:</b> ${anexos.join(' · ')}`
    :(ehDiaria?'<span style="color:var(--erro-txt)">Sem comprovante anexado.</span>':'<span style="color:var(--alerta-txt)">Nenhum bilhete anexado na plataforma: o e-mail sai sem anexo.</span>');
  document.getElementById('devuni-reenvio').style.display=d.unesco_enviado_em?'':'none';
  document.getElementById('devuni-reenvio').textContent=d.unesco_enviado_em
    ?`Já enviado em ${fmtData(String(d.unesco_enviado_em).split('T')[0])}${d.unesco_envios>1?` (${d.unesco_envios} envios)`:''}. Reenvie só se a UNESCO não recebeu.`:'';
  devErro('devuni','');
  document.getElementById('modal-dev-unesco').classList.add('aberto');
}
async function confirmarDevUnesco(){
  const d=devUniAtual;if(!d||_devUniEnviando)return;
  _devUniEnviando=true;
  const btn=document.getElementById('devuni-btn');btn.disabled=true;btn.setAttribute('aria-busy','true');
  const orig=btn.innerHTML;btn.innerHTML=`${viIc('relogio','p')} Enviando…`;devErro('devuni','');
  try{
    const{data:{session}}=await db.auth.getSession();
    const r=await fetch(`${SUPABASE_URL}/functions/v1/notificar-unesco-conclusao`,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'devolucao',devolucao_id:d.id})
    });
    const j=await r.json().catch(()=>({}));
    if(!j.ok){devErro('devuni',String(j.error||'Não foi possível enviar.').replace(/^[A-Z_]+:\s*/,''));return;}
    document.getElementById('modal-dev-unesco').classList.remove('aberto');
    toast(`Enviado à UNESCO${j.anexos?` com ${j.anexos} anexo(s)`:''}. A confirmação fica liberada para o financeiro.`,'success');
    await abrirDetalhe(protAtual.id);
  }catch(e){devErro('devuni','Falha: '+devMsg(e));}
  finally{_devUniEnviando=false;btn.disabled=false;btn.removeAttribute('aria-busy');btn.innerHTML=orig;}
}

// ── cancelar devolução registrada por engano ───────────────────
function abrirDevCancelar(id){
  devAtual=(protAtual?.devolucoes||[]).find(x=>x.id===id)||null;if(!devAtual)return;
  document.getElementById('devcan-motivo').value='';devErro('devcan','');
  document.getElementById('modal-dev-cancelar').classList.add('aberto');
}
async function confirmarDevCancelar(){
  const d=devAtual;if(!d)return;
  const mot=document.getElementById('devcan-motivo').value.trim();
  if(mot.length<10){devErro('devcan','Escreva o motivo (mínimo 10 caracteres).');return;}
  const btn=document.getElementById('devcan-btn');btn.disabled=true;
  const{error}=await db.rpc('fn_viagem_devolucao_cancelar',{p_devolucao:d.id,p_motivo:mot});
  btn.disabled=false;
  if(error){devErro('devcan',devMsg(error));return;}
  document.getElementById('modal-dev-cancelar').classList.remove('aberto');
  toast('Devolução cancelada.','info');
  await abrirDetalhe(protAtual.id);carregar();
}

// Cartão de embarque: bucket privado ⇒ sempre por link assinado. Imagem vira miniatura; PDF ganha a 1ª página
// (pdf.js) ou, se não der, um cartão com ícone. Clique: imagem amplia, PDF abre em nova aba.
function cartaoEhPdf(url){return /\.pdf($|\?)/i.test(String(url||''));}
function cartaoEmbarqueHtml(url,i){
  const pdf=cartaoEhPdf(url);
  return `<div class="vi-cartao" data-cartao="${esc(url)}" data-pdf="${pdf?1:0}" role="button" tabindex="0"
    aria-label="Abrir cartão ${i+1}${pdf?' (PDF)':''}" onclick="abrirCartao(this)" onkeydown="if(event.key==='Enter')abrirCartao(this)"
    style="position:relative;aspect-ratio:4/3;border-radius:var(--raio);overflow:hidden;border:1px solid var(--borda);cursor:pointer;background:var(--cinza-100);display:flex;align-items:center;justify-content:center">
    <span class="vi-cartao-ph" style="display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;color:var(--cinza-600);text-align:center;padding:4px">
      <svg class="vi-ic p"><use href="#vi-doc"/></svg>Cartão ${i+1}${pdf?' · PDF':''}</span>
  </div>`;
}
async function carregarCartoes(root){
  const els=(root||document).querySelectorAll('.vi-cartao[data-cartao]:not([data-ok])');
  await Promise.all(Array.from(els).map(async el=>{
    el.dataset.ok='1';
    const assinada=await urlAssinada(el.dataset.cartao);
    let src=assinada;
    if(el.dataset.pdf==='1'){
      src=window.ViagemBilhete?.miniatura?await ViagemBilhete.miniatura(assinada):null;
      if(!src)return; // fica o cartão com ícone "PDF"
    }
    const img=new Image();img.alt='';img.loading='lazy';
    img.style.cssText='width:100%;height:100%;object-fit:cover;position:absolute;inset:0';
    img.onload=()=>{const ph=el.querySelector('.vi-cartao-ph');if(ph)ph.remove();};
    img.onerror=()=>{img.remove();const ph=el.querySelector('.vi-cartao-ph');if(ph)ph.innerHTML='<svg class="vi-ic p"><use href="#vi-alerta"/></svg>Não carregou · toque para abrir';};
    img.src=src;el.appendChild(img);
  }));
}
async function abrirCartao(el){
  const url=el.dataset.cartao;
  if(el.dataset.pdf==='1'){abrirDoc(url);return;}
  abrirLightbox(url);
}

function renderPrestacaoViajante(p,v){
  const cartoes=v.cartoes_embarque_urls||[];
  const temCartoes=cartoes.length>0;
  const temRelatorio=!!v.relatorio_url;
  const trocas=(p._trocas||[]).filter(t=>t.viajante_id===v.id);
  if(!temCartoes&&!temRelatorio&&!trocas.length)return'';
  const troca=prestPodeTrocar(p,v);
  let h=`<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:10px;margin-top:8px">
    <div style="font-size:11px;font-weight:700;color:var(--cinza-700);margin-bottom:8px"><svg class="vi-ic p"><use href="#vi-prancheta"/></svg> Prestação de contas</div>`;
  if(temCartoes||(troca&&v.tem_passagem)){
    h+=`<div style="font-size:11px;color:var(--cinza-600);margin-bottom:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">Cartões de embarque (${cartoes.length})
      ${!temCartoes&&exigeCartoes(v)?`<span style="color:var(--erro-txt);font-weight:600">falta enviar</span>`:''}
      ${troca?prestBotaoAcrescentar(v):''}</div>
    ${temCartoes?`<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px">
      ${cartoes.map((url,i)=>`<div>${cartaoEmbarqueHtml(url,i)}${troca?prestBotoesCartao(v,i):''}</div>`).join('')}
    </div>`:''}`;
  }
  if(temRelatorio){
    h+=`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="font-size:16px"><svg class="vi-ic p"><use href="#vi-doc"/></svg></span>
      <div style="flex:1;min-width:140px;font-size:11px"><strong>${esc(v.relatorio_nome||'Relatório')}</strong> — PDF assinado</div>
      <a class="btn btn-sm btn-secondary" style="font-size:11px" href="#" data-arquivo="${esc(v.relatorio_url)}">Abrir</a>
      ${troca?`<button type="button" class="btn btn-sm btn-secondary" style="font-size:11px" onclick="prestTrocaAbrir('${v.id}','relatorio','trocar',0)">${viIc('refazer','p')} Trocar</button>`:''}
    </div>`;
  }
  if(troca)h+=`<div class="vi-prest-dica">${viIc('refazer','p')}Enviou o arquivo errado? Troque ou remova até a coordenação confirmar o protocolo. O arquivo anterior fica guardado no histórico.</div>`;
  h+=prestTrocasHtml(p,trocas);
  return h+'</div>';
}

// ══════════════════════════════════════════════════════════════
// TROCAR / REMOVER RELATÓRIO E CARTÕES DE EMBARQUE (20261216_viagem_prestacao_troca)
// Só antes de validar (protocolo aprovado ou em prestação). Regras no banco:
// fn_viagem_prestacao_trocar (motivo, pasta do viajante, arquivo no bucket, quem pode) e o gatilho
// trg_viagem_prest_arquivos (recusa trocar/tirar arquivo por outro caminho e grava o histórico).
// A tela só pergunta quem pode (fn_viagem_prest_trocaveis) para mostrar os botões.
// ══════════════════════════════════════════════════════════════
let prestTroca=null,prestFormAberta=false;
async function prestTrocasCarregar(id){
  const[tr,pd]=await Promise.all([
    db.from('viagem_prestacao_trocas').select('*').eq('protocolo_id',id).order('criado_em',{ascending:true}),
    db.rpc('fn_viagem_prest_trocaveis',{p_protocolo:id}),
  ]);
  // Sem a migração no banco: sem histórico e sem botões (nada quebra)
  return {trocas:tr.error?[]:(tr.data||[]),trocaveis:new Set(pd.error?[]:(pd.data||[]))};
}
function prestPodeTrocar(p,v){
  return ['aprovado','em_prestacao'].includes(p.situacao)&&!!p._trocaveis?.has(v.id);
}
function prestBotoesCartao(v,i){
  return `<div class="vi-prest-acoes">
    <button type="button" class="btn btn-sm btn-secondary" onclick="prestTrocaAbrir('${v.id}','cartao','trocar',${i+1})" aria-label="Trocar o cartão ${i+1}">${viIc('refazer','p')} Trocar</button>
    <button type="button" class="btn btn-sm btn-secondary" onclick="prestTrocaAbrir('${v.id}','cartao','remover',${i+1})" aria-label="Remover o cartão ${i+1}">${viIc('x','p')} Remover</button>
  </div>`;
}
// Acrescentar um cartão grava na hora (como trocar e remover), sem passar pelo "Enviar prestação de contas"
const PREST_MAX_CARTOES=6;
function prestBotaoAcrescentar(v){
  if((v.cartoes_embarque_urls||[]).length>=PREST_MAX_CARTOES)return'';
  return `<button type="button" class="btn btn-sm btn-secondary" style="font-size:11px;margin-left:auto" onclick="prestTrocaAbrir('${v.id}','cartao','acrescentar',0)">${viIc('mais','p')} Acrescentar cartão</button>`;
}
function prestNomeArq(url){return decodeURIComponent(String(url||'').split('/').pop()||'arquivo');}
function prestTrocasHtml(p,trocas){
  if(!trocas.length)return'';
  const quem=t=>t.origem==='link_publico'?'o viajante, pelo link de prestação (sem login)':esc(p._nomes?.[t.feito_por]||'—');
  const linha=t=>{
    const ant=`<a href="#" data-arquivo="${esc(t.arquivo_anterior)}">${esc(t.nome_anterior||prestNomeArq(t.arquivo_anterior))}</a>`;
    const nov=t.arquivo_novo?`<a href="#" data-arquivo="${esc(t.arquivo_novo)}">${esc(t.nome_novo||prestNomeArq(t.arquivo_novo))}</a>`:'';
    const oque=t.tipo==='relatorio'?`Relatório trocado: ${ant} → ${nov}`
      :t.acao==='trocar'?`Cartão de embarque trocado: ${ant} → ${nov}`:`Cartão de embarque removido: ${ant}`;
    return `<li><div>${oque}</div>
      <div class="vi-prest-hist-meta">${new Date(t.criado_em).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})} · ${quem(t)}</div>
      <div class="vi-prest-hist-mot">Motivo: ${esc(t.motivo)}</div></li>`;
  };
  return `<details class="vi-prest-hist"><summary>${viIc('relogio','p')} Trocas e remoções (${trocas.length})</summary>
    <ul>${trocas.map(linha).join('')}</ul></details>`;
}
function prestTrocaViajante(id){
  const p=protAtual;if(!p)return null;
  return (p.viajantes||[]).find(x=>x.id===id)||null;
}
function prestTrocaAbrir(viajanteId,tipo,acao,indice){
  const p=protAtual,v=prestTrocaViajante(viajanteId);if(!p||!v)return;
  const cartoes=v.cartoes_embarque_urls||[];
  const novoCartao=acao==='acrescentar';
  const atual=novoCartao?null:tipo==='relatorio'?v.relatorio_url:cartoes[indice-1];
  if(!novoCartao&&!atual){toast('Arquivo não encontrado. Abra o protocolo de novo.','error');return;}
  if(novoCartao&&cartoes.length>=PREST_MAX_CARTOES){toast(`Máximo ${PREST_MAX_CARTOES} cartões por viajante.`,'error');return;}
  prestTroca={viajanteId,tipo,acao,indice,arquivo:null};
  const rot=tipo==='relatorio'?'o relatório de viagem':`o cartão de embarque ${indice}`;
  document.getElementById('ptr-titulo').innerHTML=novoCartao?`${viIc('mais','p')} Acrescentar cartão de embarque`
    :`${viIc(acao==='remover'?'x':'refazer','p')} ${acao==='remover'?'Remover':'Trocar'} ${rot}`;
  document.getElementById('ptr-sub').textContent=v.nome||'';
  document.getElementById('ptr-atual').innerHTML=novoCartao
    ?`${cartoes.length?`Já enviados: ${cartoes.length} cartão(ões). O novo entra junto com eles.`:'Nenhum cartão de embarque enviado ainda.'} <span style="color:var(--cinza-500)">O arquivo é gravado assim que você clicar em <b>Acrescentar</b>.</span>`
    :`Arquivo atual: <a href="#" data-arquivo="${esc(atual)}">${esc(tipo==='relatorio'?(v.relatorio_nome||prestNomeArq(atual)):prestNomeArq(atual))}</a> <span style="color:var(--cinza-500)">(fica guardado no histórico)</span>`;
  document.getElementById('ptr-motivo-wrap').style.display=novoCartao?'none':'';
  document.getElementById('ptr-arquivo-rot').textContent=novoCartao?'Arquivo do cartão de embarque':'Arquivo certo';
  document.getElementById('ptr-nota').style.display=novoCartao?'none':'';
  const novo=document.getElementById('ptr-novo-wrap');
  novo.style.display=acao==='remover'?'none':'';
  const inp=document.getElementById('ptr-arquivo');inp.value='';
  inp.accept=tipo==='relatorio'?'.pdf':'.jpg,.jpeg,.png,.pdf';
  document.getElementById('ptr-arquivo-dica').textContent=tipo==='relatorio'?'PDF assinado.':'JPEG, PNG ou PDF.';
  document.getElementById('ptr-arquivo-nome').textContent='';
  const ultimo=tipo==='cartao'&&acao==='remover'&&cartoes.length===1&&exigeCartoes(v);
  const av=document.getElementById('ptr-aviso');
  av.innerHTML=ultimo?`${viIc('alerta','p')} É o único cartão de embarque de ${esc(v.nome)}. Sem ele, a prestação dele volta a ficar pendente até enviar outro.`:'';
  av.style.display=ultimo?'flex':'none';
  document.getElementById('ptr-motivo').value='';
  devErro('ptr','');
  const btn=document.getElementById('ptr-btn');
  btn.innerHTML=novoCartao?`${viIc('mais','p')} Acrescentar`:acao==='remover'?`${viIc('x','p')} Remover`:`${viIc('refazer','p')} Trocar arquivo`;
  btn.disabled=false;
  document.getElementById('modal-prest-troca').classList.add('aberto');
}
function prestTrocaArquivo(f){
  if(!prestTroca)return;
  const el=document.getElementById('ptr-arquivo-nome');
  if(!f){prestTroca.arquivo=null;el.textContent='';return;}
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  const ok=prestTroca.tipo==='relatorio'?ext==='pdf':['pdf','jpg','jpeg','png'].includes(ext);
  if(!ok){prestTroca.arquivo=null;el.textContent='';document.getElementById('ptr-arquivo').value='';
    devErro('ptr',prestTroca.tipo==='relatorio'?'O relatório tem de ser PDF.':'O cartão tem de ser JPEG, PNG ou PDF.');return;}
  devErro('ptr','');
  prestTroca.arquivo=f;el.textContent=f.name;
}
async function prestTrocaConfirmar(){
  const t=prestTroca,p=protAtual;if(!t||!p)return;
  const v=prestTrocaViajante(t.viajanteId);if(!v)return;
  const mot=document.getElementById('ptr-motivo').value.trim();
  if(t.acao!=='remover'&&!t.arquivo){devErro('ptr',t.acao==='acrescentar'?'Escolha o arquivo do cartão de embarque.':'Escolha o arquivo certo.');return;}
  if(t.acao!=='acrescentar'&&mot.length<10){devErro('ptr','Escreva o motivo (mínimo 10 caracteres).');return;}
  const btn=document.getElementById('ptr-btn');btn.disabled=true;devErro('ptr','');
  try{
    if(t.acao==='acrescentar'){
      await prestAcrescentarCartao(p,v,t.arquivo);
      document.getElementById('modal-prest-troca').classList.remove('aberto');
      prestTroca=null;
      toast('Cartão de embarque acrescentado.','success');
      if(prestFormAberta)await prestFormAtualizar(v.id);
      else{await abrirDetalhe(p.id);carregar();}
      return;
    }
    let url=null,nome=null;
    if(t.acao==='trocar'){
      const f=t.arquivo,ext=(f.name.split('.').pop()||'').toLowerCase();
      const path=`viagens/${p.id}/viajante-${v.id}/${t.tipo==='relatorio'?'relatorio':'embarque'}-${Date.now()}-troca.${ext}`;
      const{error:upErr}=await db.storage.from('viagens-arquivos').upload(path,f,{upsert:false});
      if(upErr)throw new Error('Não foi possível enviar o arquivo: '+upErr.message);
      url=db.storage.from('viagens-arquivos').getPublicUrl(path).data.publicUrl;nome=f.name;
    }
    const{data,error}=await db.rpc('fn_viagem_prestacao_trocar',{p_viajante:v.id,p_tipo:t.tipo,p_acao:t.acao,
      p_indice:t.tipo==='cartao'?t.indice:null,p_arquivo_url:url,p_arquivo_nome:nome,p_motivo:mot});
    if(error)throw error;
    document.getElementById('modal-prest-troca').classList.remove('aberto');
    prestTroca=null;
    toast(t.acao==='remover'?'Cartão removido. O anterior ficou no histórico.':'Arquivo trocado. O anterior ficou no histórico.','success');
    if(prestFormAberta)await prestFormAtualizar(v.id);
    else{await abrirDetalhe(p.id);carregar();}
  }catch(e){devErro('ptr',devMsg(e));}
  finally{btn.disabled=false;}
}
// Acrescentar não troca nem tira nada: o gatilho do banco deixa passar (só registra troca/remoção).
// Relê os cartões na hora de gravar, para não perder um que outra pessoa tenha enviado no meio tempo.
async function prestAcrescentarCartao(p,v,f){
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  const path=`viagens/${p.id}/viajante-${v.id}/embarque-${Date.now()}-novo.${ext}`;
  const{error:upErr}=await db.storage.from('viagens-arquivos').upload(path,f,{upsert:false});
  if(upErr)throw new Error('Não foi possível enviar o arquivo: '+upErr.message);
  const url=db.storage.from('viagens-arquivos').getPublicUrl(path).data.publicUrl;
  const{data:at,error:lErr}=await db.from('viagem_viajantes').select('cartoes_embarque_urls').eq('id',v.id).single();
  if(lErr)throw lErr;
  const cartoes=[...(at?.cartoes_embarque_urls||[]),url];
  if(cartoes.length>PREST_MAX_CARTOES)throw new Error(`Máximo ${PREST_MAX_CARTOES} cartões por viajante.`);
  const{data:gr,error:gErr}=await db.from('viagem_viajantes').update({cartoes_embarque_urls:cartoes}).eq('id',v.id).select('id');
  if(gErr)throw gErr;
  if(!gr?.length)throw new Error('Você não tem permissão para alterar a prestação deste viajante.');
  try{await db.rpc('fn_viagem_avisar',{p_protocolo_id:p.id,p_evento:'prestacao'});}catch(e){}
}
// Janela de prestação aberta: relê só o viajante trocado e redesenha os arquivos já enviados dele
// (o que a pessoa já escolheu para enviar continua lá).
async function prestFormAtualizar(viajanteId){
  const{data:nv}=await db.from('viagem_viajantes').select('relatorio_url,relatorio_nome,cartoes_embarque_urls').eq('id',viajanteId).single();
  const p=protAtual;if(!nv||!p)return;
  [p.viajantes||[],p._prestLista||[]].forEach(arr=>arr.forEach(x=>{if(x.id===viajanteId)Object.assign(x,nv);}));
  const i=(p._prestLista||[]).findIndex(x=>x.id===viajanteId);
  if(i<0)return;
  const v=p._prestLista[i];
  const emb=document.getElementById(`prest-ja-emb-${i}`);if(emb)emb.innerHTML=prestJaCartoesHtml(p,v);
  const rel=document.getElementById(`prest-ja-rel-${i}`);if(rel)rel.innerHTML=prestJaRelatorioHtml(p,v);
  carregarCartoes(document.getElementById('mp-body'));
  prestRecarregar(p.id);carregar();
}
// Arquivos já enviados, na janela de prestação
function prestJaCartoesHtml(p,v){
  const c=v.cartoes_embarque_urls||[];if(!c.length)return'';
  return `<div style="font-size:11px;color:var(--ok-txt);margin-bottom:6px;display:flex;align-items:center;gap:6px">${viIc('check','p')}${c.length} cartão(ões) já enviado(s) — pode acrescentar mais${prestPodeTrocar(p,v)?' ou trocar/remover o que estiver errado':''}.</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px">
      ${c.map((url,i)=>`<div>${cartaoEmbarqueHtml(url,i)}${prestPodeTrocar(p,v)?prestBotoesCartao(v,i):''}</div>`).join('')}
    </div>`;
}
function prestJaRelatorioHtml(p,v){
  if(!v.relatorio_url)return'';
  return `<div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:8px;margin-bottom:8px;font-size:11px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
    <svg class="vi-ic p"><use href="#vi-doc"/></svg> <strong>${esc(v.relatorio_nome||'Relatório')}</strong> — já enviado
    <button type="button" class="btn btn-sm btn-secondary" style="margin-left:auto;font-size:10px" data-arquivo="${esc(v.relatorio_url)}">Abrir</button>
    ${prestPodeTrocar(p,v)?`<button type="button" class="btn btn-sm btn-secondary" style="font-size:10px" onclick="prestTrocaAbrir('${v.id}','relatorio','trocar',0)">${viIc('refazer','p')} Trocar relatório</button>`:''}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// APROVAÇÃO
// ══════════════════════════════════════════════════════════════
// A decisão passa pela Edge Function assinar-remanejamento (acao 'decidir_viagem'): reconfere a senha
// no servidor e chama fn_viagem_decidir, que faz tudo numa transação (itens, lançamentos, avisos).
const VI_DEC_ERRO={SENHA_INVALIDA:'Senha incorreta.',SENHA_BLOQUEADA:'Muitas tentativas erradas. Tente de novo em 30 minutos.'};
function viDecErro(pre,msg){
  const el=document.getElementById(pre+'-erro');
  el.textContent=msg;el.style.display=msg?'block':'none';
}
function viDecPreparar(pre){
  document.getElementById(pre+'-senha').value='';viDecErro(pre,'');
}
async function viDecidir(pre,decisao,motivo){
  const p=protAtual;if(!p)return null;
  const senha=document.getElementById(pre+'-senha').value;
  if(!senha){viDecErro(pre,'Digite sua senha para confirmar.');return null;}
  const btn=document.getElementById(pre+'-btn');btn.disabled=true;viDecErro(pre,'');
  try{
    const{data:{session}}=await db.auth.getSession();
    const r=await fetch(SUPABASE_URL+'/functions/v1/assinar-remanejamento',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'decidir_viagem',protocolo_id:p.id,decisao,motivo:motivo||null,hash:p._regra?.hash||'',senha})
    });
    const j=await r.json().catch(()=>({}));
    if(!j.ok){
      const e=String(j.erro||'Não foi possível registrar a decisão.');
      viDecErro(pre,VI_DEC_ERRO[e]||e.replace(/^[A-Z_]+:\s*/,''));
      return null;
    }
    document.getElementById(pre+'-senha').value='';
    return j.resultado||{};
  }catch(e){viDecErro(pre,'Falha de conexão: '+e.message);return null;}
  finally{btn.disabled=false;}
}

function aprovarProtocolo(){
  const p=protAtual;if(!p)return;
  const viaj=(p.viajantes||[]).length, tdrDireta=tdrDe(p);
  document.getElementById('aprovar-resumo').innerHTML=`<strong>${esc(p.numero||'—')}</strong> · ${esc(p.destino_principal||'—')}<br>
    ${p.dt_saida?fmtData(p.dt_saida):'—'} a ${p.dt_retorno?fmtData(p.dt_retorno):'—'} · ${viaj} viajante(s) · ${fmtBRL(calcTotalProtocolo(p))}`
    +(tdrDireta?(()=>{
      const cot=p._cotacao>1?p._cotacao:0, usdViagem=cot?calcTotalProtocolo(p)/cot:null;
      const passa=usdViagem!=null&&usdViagem>Number(tdrDireta.resta_usd||0)+0.005;
      return `<div class="vi-tdr-linha ${passa?'er':''}">${viIc(passa?'alerta':'moeda','p')}<span>${usdViagem!=null?`Esta viagem ≈ ${usd2(usdViagem)} (cotação de hoje) · `:''}disponível no TDR ${esc(tdrDireta.tdr_numero)}: <b>${usd2(tdrDireta.resta_usd)}</b>${passa?' — passa do TDR, a aprovação será recusada.':''}</span></div>`;
    })():'');
  viDecPreparar('aprovar');
  document.getElementById('modal-aprovar').classList.add('aberto');
  // conferência: quem pediu pode usar esta linha? (o banco já recusa na criação; aqui é só para quem aprova ver)
  if(p.tdr_id&&p.criado_por) db.rpc('fn_viagem_pode_usar_fonte',{p_tdr:p.tdr_id,p_uid:p.criado_por}).then(({data})=>{
    const t=tdrDe(p),el=document.getElementById('aprovar-resumo'); if(!el||!t)return;
    el.insertAdjacentHTML('beforeend',`<div class="vi-tdr-linha ${data?'':'er'}">${viIc(data?'check':'alerta','p')}<span>Linha ${esc(t.atividade_codigo||'')}: ${data?'quem pediu pode usar esta linha.':'quem pediu <b>não</b> é responsável nem substituto desta linha.'}</span></div>`);
  });
  setTimeout(()=>document.getElementById('aprovar-senha').focus(),50);
}

async function confirmarAprovar(){
  const p=protAtual;
  const res=await viDecidir('aprovar','aprovar',null);if(!res)return;
  document.getElementById('modal-aprovar').classList.remove('aberto');
  toast(`Protocolo ${p.numero} aprovado! Lançamentos a pagar gerados.`,'success');
  await enviarEmailAuto(p.id,'aprovado');
  fecharModal();await carregar();
}

function abrirModalDevolver(){
  const p=protAtual;
  document.getElementById('devolver-motivo').value='';
  const av=document.getElementById('devolver-aviso');
  if(p?.situacao==='aprovado'){
    av.innerHTML='O protocolo já foi aprovado: os lançamentos <strong>a pagar</strong> gerados pela aprovação serão cancelados e passagens e diárias voltam a aguardar aprovação. Se já houver pagamento, a devolução é recusada.';
    av.style.display='block';
  }else av.style.display='none';
  viDecPreparar('devolver');
  document.getElementById('modal-devolver').classList.add('aberto');
}

async function confirmarDevolver(){
  const motivo=document.getElementById('devolver-motivo').value.trim();
  if(motivo.length<10){viDecErro('devolver','Escreva o motivo da devolução (mínimo 10 caracteres).');return;}
  const res=await viDecidir('devolver','devolver',motivo);if(!res)return;
  document.getElementById('modal-devolver').classList.remove('aberto');
  toast(res.lancamentos_cancelados?`Protocolo devolvido para correção; ${res.lancamentos_cancelados} lançamento(s) a pagar cancelado(s).`:'Protocolo devolvido para correção.','info');
  fecharModal();await carregar();
}

function abrirModalRejeitar(){
  document.getElementById('rejeitar-motivo').value='';
  viDecPreparar('rejeitar');
  document.getElementById('modal-rejeitar').classList.add('aberto');
}

async function confirmarRejeitar(){
  const motivo=document.getElementById('rejeitar-motivo').value.trim();
  if(motivo.length<10){viDecErro('rejeitar','Escreva o motivo da rejeição (mínimo 10 caracteres).');return;}
  const p=protAtual;
  const res=await viDecidir('rejeitar','rejeitar',motivo);if(!res)return;
  document.getElementById('modal-rejeitar').classList.remove('aberto');
  toast('Protocolo rejeitado.','info');
  await enviarEmailAuto(p.id,'rejeitado');
  fecharModal();await carregar();
}

function cancelarProtocolo(){
  const p=protAtual;if(!p)return;
  if(p.situacao==='realizado'){toast('Protocolo já realizado/pago — não pode ser cancelado.','error');return;}
  document.getElementById('cancelar-motivo').value='';
  document.getElementById('cancelar-senha').value='';
  document.getElementById('cancelar-erro').style.display='none';
  document.getElementById('cancelar-btn-confirmar').disabled=false;
  document.getElementById('cancelar-btn-confirmar').textContent='Cancelar protocolo';
  document.getElementById('modal-cancelar').classList.add('aberto');
}

function fecharModalCancelar(){
  document.getElementById('modal-cancelar').classList.remove('aberto');
}

async function confirmarCancelamento(){
  const motivo=document.getElementById('cancelar-motivo').value.trim();
  const senha=document.getElementById('cancelar-senha').value;
  const erroEl=document.getElementById('cancelar-erro');
  const btn=document.getElementById('cancelar-btn-confirmar');

  if(!motivo){erroEl.textContent='Informe o despacho de cancelamento.';erroEl.style.display='block';return;}
  if(!senha){erroEl.textContent='Digite sua senha para confirmar.';erroEl.style.display='block';return;}

  erroEl.style.display='none';
  btn.disabled=true;btn.textContent='Verificando…';

  // Senha conferida no servidor, com o bloqueio por tentativas (dimaConfirmarSenha, js/config.js)
  const conf=await dimaConfirmarSenha(senha,'viagem_cancelar');
  if(!conf.ok){
    erroEl.textContent=conf.mensagem;
    erroEl.style.display='block';
    btn.disabled=false;btn.textContent='Cancelar protocolo';
    return;
  }

  const p=protAtual;
  const{error}=await db.from('viagem_protocolos').update({
    situacao:'cancelado',
    cancelado_motivo:motivo,
    cancelado_por:appState.usuario.id,
    cancelado_em:new Date().toISOString()
  }).eq('id',p.id);

  if(error){
    erroEl.textContent='Erro ao cancelar: '+error.message;
    erroEl.style.display='block';
    btn.disabled=false;btn.textContent='Cancelar protocolo';
    return;
  }

  fecharModalCancelar();
  await enviarEmailAuto(p.id,'cancelado');
  toast('Protocolo cancelado. Viajantes notificados por e-mail.','info');
  fecharModal();await carregar();
}

async function excluirProtocolo(){
  const p=protAtual;if(!p)return;
  if(p.situacao==='realizado'){toast('Protocolo já realizado/pago — não pode ser excluído.','error');return;}
  if(!confirm(`Excluir permanentemente o protocolo ${p.numero}?\n\nTodos os viajantes, trechos e diárias serão removidos. Esta ação não pode ser desfeita.`))return;
  const id=p.id;
  // Deleta cascata: trechos → diárias → viajantes → protocolo
  const viajIds=(p.viajantes||[]).map(v=>v.id).filter(Boolean);
  if(viajIds.length){
    const{error:tErr}=await db.from('viagem_trechos').delete().in('viajante_id',viajIds);
    if(tErr){toast('Erro ao excluir trechos: '+tErr.message,'error');return;}
    const{error:dErr}=await db.from('viagem_diarias_v2').delete().in('viajante_id',viajIds);
    if(dErr){toast('Erro ao excluir diárias: '+dErr.message,'error');return;}
    const{error:vErr}=await db.from('viagem_viajantes').delete().eq('protocolo_id',id);
    if(vErr){toast('Erro ao excluir viajantes: '+vErr.message,'error');return;}
  }
  const{error}=await db.from('viagem_protocolos').delete().eq('id',id);
  if(error){toast('Erro ao excluir protocolo: '+error.message,'error');return;}
  toast('Protocolo excluído permanentemente.','info');fecharModal();await carregar();
}

// ── SPDs + Valores ────────────────────────────────────────────
function abrirFormSPDs(){
  const p=protAtual;
  let html=`<div style="font-size:13px;font-weight:600;margin-bottom:14px">SPDs, Valores Reais e Situação</div>`;
  (p.viajantes||[]).forEach((v,i)=>{
    const trechos=(v.trechos||[]).sort((a,b)=>(a.ordem||0)-(b.ordem||0));
    const diarias=(v.diarias||[]);
    html+=`<div style="border:1px solid var(--borda);border-radius:var(--raio);padding:12px;margin-bottom:12px">
      <div style="font-size:12px;font-weight:700;margin-bottom:10px;color:var(--cinza-800)"><svg class="vi-ic p"><use href="#vi-pessoa"/></svg> ${esc(v.nome)}</div>

      ${v.tem_passagem&&trechos.length?`
      <div style="margin-bottom:10px">
        <div style="font-size:11px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Passagens — Valores Reais</div>
        ${trechos.map(t=>`
        <div style="display:grid;grid-template-columns:1fr 1fr 140px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
          <span style="color:var(--cinza-700)">${esc(t.origem||'—')} → ${esc(t.destino||'—')}</span>
          <span style="color:var(--cinza-500)">${t.dt_saida?fmtData(t.dt_saida):''}</span>
          <input class="form-control" id="trecho-val-${t.id}" type="number" step="0.01" min="0"
            value="${parseFloat(t.valor||0).toFixed(2)}"
            style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
        </div>`).join('')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-size:10px">SPD Passagem</label>
            <input class="form-control" id="spd-pass-${v.id}" type="text" value="${esc(v.spd_passagem||'')}" style="font-family:var(--font-mono);height:30px;font-size:11px">
          </div>
        </div>
      </div>`:''}

      ${v.tem_diaria&&diarias.length?`
      <div style="margin-bottom:10px">
        <div style="font-size:11px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-cama"/></svg> Diárias — Valores Reais</div>
        ${diarias.map(d=>`
        <div style="display:grid;grid-template-columns:1fr 80px 140px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
          <span style="color:var(--cinza-700)">${esc(d.tipo_diaria||'—')}</span>
          <input class="form-control" id="diar-qtd-${d.id}" type="number" step="1" min="0"
            value="${parseFloat(d.quantidade||0)}"
            placeholder="Qtd" style="height:28px;font-size:11px;text-align:center">
          <input class="form-control" id="diar-vunit-${d.id}" type="number" step="0.01" min="0"
            value="${parseFloat(d.valor_unitario||0).toFixed(2)}"
            placeholder="Valor unit." style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
        </div>`).join('')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px">
          <div class="form-group" style="margin:0">
            <label class="form-label" style="font-size:10px">SPD Diárias</label>
            <input class="form-control" id="spd-diar-${v.id}" type="text" value="${esc(v.spd_diaria||'')}" style="font-family:var(--font-mono);height:30px;font-size:11px">
          </div>
        </div>
      </div>`:''}
    </div>`;
  });
  html+=`<div class="form-group"><label class="form-label">Situação do protocolo</label>
    <select class="form-control" id="s-situacao" style="max-width:280px">
      <option value="aprovado"${p.situacao==='aprovado'?' selected':''}>Aprovado</option>
      <option value="em_prestacao"${p.situacao==='em_prestacao'?' selected':''}>Em prestação de contas</option>
    </select></div>`;
  document.getElementById('mp-body').innerHTML=html;
  document.getElementById('mp-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="abrirDetalhe('${p.id}')"><svg class="vi-ic p"><use href="#vi-voltar"/></svg> Voltar</button>
    <button class="btn btn-primary" style="margin-left:auto" onclick="salvarSPDs()"><svg class="vi-ic p"><use href="#vi-salvar"/></svg> Salvar</button>`;
}

async function salvarSPDs(){
  const p=protAtual;
  for(const v of (p.viajantes||[])){
    // SPDs
    const upd={};
    const sp=document.getElementById(`spd-pass-${v.id}`)?.value.trim();
    const sd=document.getElementById(`spd-diar-${v.id}`)?.value.trim();
    if(sp!==undefined)upd.spd_passagem=sp||null;
    if(sd!==undefined)upd.spd_diaria=sd||null;
    if(Object.keys(upd).length)await db.from('viagem_viajantes').update(upd).eq('id',v.id);
    // Valores reais dos trechos
    for(const t of (v.trechos||[])){
      const el=document.getElementById(`trecho-val-${t.id}`);
      if(el)await db.from('viagem_trechos').update({valor:parseFloat(el.value)||0}).eq('id',t.id);
    }
    // Valores reais das diárias
    for(const d of (v.diarias||[])){
      const elQ=document.getElementById(`diar-qtd-${d.id}`);
      const elV=document.getElementById(`diar-vunit-${d.id}`);
      if(elQ||elV)await db.from('viagem_diarias_v2').update({
        quantidade:elQ?parseInt(elQ.value)||0:d.quantidade,
        valor_unitario:elV?parseFloat(elV.value)||0:d.valor_unitario
      }).eq('id',d.id);
    }
  }
  const sit=document.getElementById('s-situacao')?.value||p.situacao;
  await db.from('viagem_protocolos').update({situacao:sit,atualizado_em:new Date().toISOString()}).eq('id',p.id);

  // Sincronizar lançamentos financeiros se protocolo já foi lançado
  const situacaoLancada=['aprovado','em_prestacao','realizado'];
  if(situacaoLancada.includes(sit)){
    const erroFin=await _syncFinanceiroSPDs(p);
    if(erroFin){
      // o banco recusa lançamento a pagar acima do TDR de execução direta (TDR_EXECUCAO_DIRETA_ESGOTADO)
      toast('Valores salvos, mas o lançamento no Financeiro foi recusado: '+erroFin.replace(/^[A-Z_]+:\s*/,''),'error');
      fecharModal();await carregar();return;
    }
  }

  toast('Valores e SPDs salvos!','success');fecharModal();await carregar();
}

async function _syncFinanceiroSPDs(p){
  // Buscar cotação atual uma só vez
  const{data:cotData}=await db.from('cotacoes_usd')
    .select('cotacao').order('data_ref',{ascending:false}).limit(1).single();
  const cotacao=parseFloat(cotData?.cotacao||5.87);
  let erro=null;   // 1ª mensagem de erro do banco (devolvida a quem chamou)

  for(const v of (p.viajantes||[])){
    // Recalcular totais usando os valores recém-salvos (lidos dos inputs ou do estado anterior)
    const totalPass=(v.trechos||[]).reduce((s,t)=>{
      const el=document.getElementById(`trecho-val-${t.id}`);
      return s+(el?parseFloat(el.value)||0:parseFloat(t.valor)||0);
    },0);
    const totalDiar=(v.diarias||[]).reduce((s,d)=>{
      const elQ=document.getElementById(`diar-qtd-${d.id}`);
      const elV=document.getElementById(`diar-vunit-${d.id}`);
      const qty=elQ?parseInt(elQ.value)||0:parseFloat(d.quantidade)||0;
      const vunit=elV?parseFloat(elV.value)||0:parseFloat(d.valor_unitario)||0;
      return s+qty*vunit;
    },0);
    const total=Math.round((totalPass+totalDiar)*100)/100;

    if(v.lancamento_id){
      // Lançamento existe: atualizar se não estiver pago
      const{data:lanc}=await db.from('execucao_financeira')
        .select('situacao,valor_brl').eq('id',v.lancamento_id).single();
      if(lanc&&lanc.situacao!=='pago'&&parseFloat(lanc.valor_brl)!==total){
        const{error:eUpd}=await db.from('execucao_financeira').update({
          valor_brl:total,
          valor_usd:Math.round(total/cotacao*100)/100,
          atualizado_em:new Date().toISOString()
        }).eq('id',v.lancamento_id);
        if(eUpd)erro=erro||eUpd.message;
      }
    } else if(total>0&&(v.sit_passagem==='aprovado'||v.sit_diaria==='aprovado')){
      // Lançamento nunca foi criado (total era zero na aprovação): criar agora
      const descricao=(p.numero||'')+' — '+v.nome+' ('+(p.destino_principal||'')+')';
      const{data:newLanc,error:eIns}=await db.from('execucao_financeira').insert({
        atividade_id:p.atividade_id,
        descricao,
        valor_brl:total,
        valor_usd:Math.round(total/cotacao*100)/100,
        cotacao_uso:cotacao,
        cotacao_travada_em:new Date().toISOString(),
        dt_vencimento:p.dt_retorno||new Date().toISOString().split('T')[0],
        situacao:'a_pagar',
        elemento_despesa:'33903',
        criado_por:p.criado_por
      }).select('id').single();
      if(eIns)erro=erro||eIns.message;
      if(newLanc){
        // ligar o viajante grava o TDR no lançamento e confere o limite do TDR de execução direta
        const{error:eVinc}=await db.from('viagem_viajantes')
          .update({lancamento_id:newLanc.id})
          .eq('id',v.id);
        if(eVinc){
          erro=erro||eVinc.message;
          await db.from('execucao_financeira').update({situacao:'cancelado'}).eq('id',newLanc.id);
        }
      }
    }
  }
  return erro;
}

// ── Atualizar Valores (super_admin / financeiro) ───────────────
function abrirFormValores(){
  const p=protAtual;
  if(!['super_admin','financeiro'].includes(appState.perfil)){toast('Sem permissão.','error');return;}
  let html=`<div style="font-size:13px;font-weight:600;margin-bottom:14px"><svg class="vi-ic p"><use href="#vi-moeda"/></svg> Atualizar valores reais</div>`;
  (p.viajantes||[]).forEach(v=>{
    const trechos=(v.trechos||[]).sort((a,b)=>(a.ordem||0)-(b.ordem||0));
    const diarias=(v.diarias||[]);
    html+=`<div style="border:1px solid var(--borda);border-radius:var(--raio);padding:12px;margin-bottom:12px">
      <div style="font-size:12px;font-weight:700;margin-bottom:10px;color:var(--cinza-800)"><svg class="vi-ic p"><use href="#vi-pessoa"/></svg> ${esc(v.nome)}</div>
      ${v.tem_passagem&&trechos.length?`
      <div style="margin-bottom:10px">
        <div style="font-size:11px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Passagens — Valores Reais</div>
        ${trechos.map(t=>`
        <div style="display:grid;grid-template-columns:1fr 1fr 140px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
          <span style="color:var(--cinza-700)">${esc(t.origem||'—')} → ${esc(t.destino||'—')}</span>
          <span style="color:var(--cinza-500)">${t.dt_saida?fmtData(t.dt_saida):''}</span>
          <input class="form-control" id="fv-trecho-${t.id}" type="number" step="0.01" min="0"
            value="${parseFloat(t.valor||0).toFixed(2)}"
            style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
        </div>`).join('')}
      </div>`:''}
      ${v.tem_diaria&&diarias.length?`
      <div>
        <div style="font-size:11px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-cama"/></svg> Diárias — Valores Reais</div>
        ${diarias.map(d=>`
        <div style="display:grid;grid-template-columns:1fr 80px 140px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
          <span style="color:var(--cinza-700)">${esc(d.tipo_diaria||'—')}</span>
          <input class="form-control" id="fv-diar-qtd-${d.id}" type="number" step="1" min="0"
            value="${parseFloat(d.quantidade||0)}"
            placeholder="Qtd" style="height:28px;font-size:11px;text-align:center">
          <input class="form-control" id="fv-diar-vunit-${d.id}" type="number" step="0.01" min="0"
            value="${parseFloat(d.valor_unitario||0).toFixed(2)}"
            placeholder="Valor unit." style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
        </div>`).join('')}
      </div>`:''}
    </div>`;
  });
  document.getElementById('mp-body').innerHTML=html;
  document.getElementById('mp-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="abrirDetalhe('${p.id}')"><svg class="vi-ic p"><use href="#vi-voltar"/></svg> Voltar</button>
    <button class="btn btn-primary" style="margin-left:auto" onclick="salvarFormValores()"><svg class="vi-ic p"><use href="#vi-salvar"/></svg> Salvar valores</button>`;
}

async function salvarFormValores(){
  const p=protAtual;
  if(!['super_admin','financeiro'].includes(appState.perfil)){toast('Sem permissão.','error');return;}
  for(const v of (p.viajantes||[])){
    for(const t of (v.trechos||[])){
      const el=document.getElementById(`fv-trecho-${t.id}`);
      if(el)await db.from('viagem_trechos').update({valor:parseFloat(el.value)||0}).eq('id',t.id);
    }
    for(const d of (v.diarias||[])){
      const elQ=document.getElementById(`fv-diar-qtd-${d.id}`);
      const elV=document.getElementById(`fv-diar-vunit-${d.id}`);
      if(elQ||elV)await db.from('viagem_diarias_v2').update({
        quantidade:elQ?parseInt(elQ.value)||0:d.quantidade,
        valor_unitario:elV?parseFloat(elV.value)||0:d.valor_unitario
      }).eq('id',d.id);
    }
  }
  // Recarregar protAtual atualizado para sync financeiro
  const{data:pAtual}=await db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .eq('id',p.id).single();
  if(pAtual){protAtual=pAtual;await _syncFinanceiroSPDs(pAtual);}
  toast('Valores salvos!','success');fecharModal();await carregar();
}

// ══════════════════════════════════════════════════════════════
// PRESTAÇÃO DE CONTAS
// ══════════════════════════════════════════════════════════════
// Prestação de contas: cada viajante envia a parte dele, sem esperar os demais.
// Quem gere o protocolo (super_admin, coordenação, financeiro ou quem pediu) vê todos; o viajante vê só o dele.
// Quem não viajou (desfecho 'nao_realizada') não entra aqui: a parte dele é a devolução das diárias.
async function abrirPrestacao(id){
  const{data:p}=await db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(*,beneficiario:beneficiarios(email),trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .eq('id',id).single();
  if(!p)return;
  protAtual=p;
  embarqueFiles={};relatorioFiles={};
  const[,tr]=await Promise.all([prestRecarregar(p.id),prestTrocasCarregar(p.id)]);
  p._trocas=tr.trocas;p._trocaveis=tr.trocaveis;
  prestFormAberta=true;

  const gere=['super_admin','coordenacao','financeiro'].includes(appState.perfil)||p.criado_por===appState.usuario?.id;
  const devem=(p.viajantes||[]).filter(v=>v.desfecho!=='nao_realizada'&&(v.tem_passagem||v.tem_diaria));
  const lista=gere?devem:devem.filter(devSouViajante);
  p._prestLista=lista;

  document.getElementById('mp-titulo').innerHTML=`<span class="proto-num">${esc(p.numero)}</span> <span style="font-size:13px;color:var(--cinza-600);margin-left:8px">Prestação de contas</span>`;
  document.getElementById('mp-sub').textContent=`${p.destino_principal||''} · ${lista.length} viajante(s)`;

  const canEditValues=['super_admin','financeiro'].includes(appState.perfil);
  let html=`<p class="vi-nota" style="margin:0 0 12px">${viIc('pessoa','p')}Cada viajante pode enviar a parte dele sem esperar os outros. Quem entrega relatório${devem.some(exigeCartoes)?' e cartões de embarque':''} fica em dia e não é bloqueado pelo atraso de um colega.</p>`;
  if(!lista.length)html+=`<div class="vi-vazio"><b>Nenhuma prestação a enviar por você neste protocolo.</b></div>`;
  lista.forEach((v,i)=>{
    const trechos=(v.trechos||[]).sort((a,b)=>(a.ordem||0)-(b.ordem||0));
    const diarias=(v.diarias||[]);
    const secaoValores=canEditValues?`
      <div style="background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);padding:12px;margin-bottom:14px">
        <div style="font-size:11px;font-weight:700;color:var(--alerta-txt);margin-bottom:10px;display:flex;align-items:center;gap:6px"><svg class="vi-ic p"><use href="#vi-moeda"/></svg> Valores reais <span style="font-weight:400;color:var(--alerta-txt)">(super_admin / financeiro)</span></div>
        ${v.tem_passagem&&trechos.length?`
        <div style="margin-bottom:10px">
          <div style="font-size:10px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-aviao"/></svg> Passagens</div>
          ${trechos.map(t=>`
          <div style="display:grid;grid-template-columns:1fr 1fr 130px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
            <span style="color:var(--cinza-700)">${esc(t.origem||'—')} → ${esc(t.destino||'—')}</span>
            <span style="color:var(--cinza-500)">${t.dt_saida?fmtData(t.dt_saida):''}</span>
            <input class="form-control" id="prest-trecho-val-${t.id}" type="number" step="0.01" min="0"
              value="${parseFloat(t.valor||0).toFixed(2)}"
              style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
          </div>`).join('')}
        </div>`:''}
        ${v.tem_diaria&&diarias.length?`
        <div>
          <div style="font-size:10px;font-weight:700;color:var(--cinza-600);text-transform:uppercase;letter-spacing:.04em;margin-bottom:6px"><svg class="vi-ic p"><use href="#vi-cama"/></svg> Diárias</div>
          ${diarias.map(d=>`
          <div style="display:grid;grid-template-columns:1fr 80px 130px;gap:6px;align-items:center;margin-bottom:4px;font-size:11px">
            <span style="color:var(--cinza-700)">${esc(d.tipo_diaria||'—')}</span>
            <input class="form-control" id="prest-diar-qtd-${d.id}" type="number" step="1" min="0"
              value="${parseFloat(d.quantidade||0)}"
              placeholder="Qtd" style="height:28px;font-size:11px;text-align:center">
            <input class="form-control" id="prest-diar-vunit-${d.id}" type="number" step="0.01" min="0"
              value="${parseFloat(d.valor_unitario||0).toFixed(2)}"
              placeholder="Valor unit." style="height:28px;font-size:11px;font-family:var(--font-mono);text-align:right">
          </div>`).join('')}
        </div>`:''}
      </div>`:'';
    html+=`
    <div style="border:1px solid var(--borda);border-radius:var(--raio-lg);margin-bottom:14px;overflow:hidden">
      <div style="padding:10px 14px;background:var(--azul-bg);border-bottom:1px solid color-mix(in srgb,var(--info) 35%,transparent);display:flex;align-items:center;gap:8px">
        <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;background:var(--info);color:#fff;padding:1px 8px;border-radius:3px">Viajante ${i+1}</span>
        <span style="font-size:13px;font-weight:600;color:var(--cinza-900)">${esc(v.nome)}</span>
        <span style="margin-left:auto">${prestSelo(v)}</span>
      </div>
      <div style="padding:14px">
        ${secaoValores}
        ${v.tem_passagem?`
        <div style="margin-bottom:14px">
          <div style="font-size:12px;font-weight:600;margin-bottom:8px;display:flex;align-items:center;gap:6px">
            <svg class="vi-ic p"><use href="#vi-bilhete"/></svg> Cartões de embarque
            ${exigeCartoes(v)?'<span style="font-size:10px;font-weight:700;background:var(--erro-bg);color:var(--erro);padding:1px 6px;border-radius:99px">obrigatório</span>':'<span style="font-size:10px;color:var(--cinza-500)">se houver</span>'}
          </div>
          <div id="prest-ja-emb-${i}">${prestJaCartoesHtml(p,v)}</div>
          <div class="upload-mini" onclick="document.getElementById('inp-emb-${i}').click()">
            <input type="file" id="inp-emb-${i}" style="display:none" accept=".jpg,.jpeg,.png,.pdf" multiple
              onchange="adicionarEmbarque(${i},'${v.id}',this.files)">
            <svg class="vi-ic p"><use href="#vi-camera"/></svg> Clique para adicionar cartões de embarque · JPEG/PNG/PDF · até 6
          </div>
          <div id="emb-grid-${i}" class="embarque-grid" style="grid-template-columns:repeat(4,1fr)"></div>
          <div id="emb-count-${i}" style="font-size:11px;color:var(--cinza-500);margin-top:4px"></div>
        </div>`:''}
        <div>
          <div style="font-size:12px;font-weight:600;margin-bottom:6px;display:flex;align-items:center;gap:6px">
            <svg class="vi-ic p"><use href="#vi-doc"/></svg> Relatório de viagem
            <span style="font-size:10px;font-weight:700;background:var(--erro-bg);color:var(--erro);padding:1px 6px;border-radius:99px">obrigatório</span>
          </div>
          <div class="aviso-pdf" style="margin-bottom:8px">
            ℹ️ PDF assinado com <strong>fotos do evento</strong>, lista de participantes e resultados.
          </div>
          <div style="margin-bottom:10px">
            <a href="../assets/template-relatorio-missao.docx" download="Relatorio-de-Missao-Unesco.docx"
              style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:var(--info-txt);text-decoration:none;background:var(--info-bg);border:1px solid color-mix(in srgb,var(--info) 35%,transparent);border-radius:6px;padding:5px 10px">
              <svg class="vi-ic p"><use href="#vi-baixar"/></svg> Baixar modelo de relatório (Word)
            </a>
          </div>
          <div id="prest-ja-rel-${i}">${prestJaRelatorioHtml(p,v)}</div>
          ${v.relatorio_url?'':`<div class="upload-mini" id="upload-rel-${i}" onclick="document.getElementById('inp-rel-${i}').click()">
            <input type="file" id="inp-rel-${i}" style="display:none" accept=".pdf"
              onchange="selecionarRelatorio(${i},'${v.id}',this.files[0])">
            <svg class="vi-ic p"><use href="#vi-clipe"/></svg> Clique para anexar relatório em PDF
          </div>`}
        </div>
      </div>
    </div>`;
  });

  document.getElementById('mp-body').innerHTML=html;
  document.getElementById('mp-footer').innerHTML=`
    <button class="btn btn-secondary" onclick="fecharModal()">Cancelar</button>
    ${lista.length||canEditValues?`<button class="btn btn-primary" style="margin-left:auto" onclick="enviarPrestacao()"><svg class="vi-ic p"><use href="#vi-upload"/></svg> Enviar prestação de contas</button>`:''}`;
  document.getElementById('modal-prot').classList.add('aberto');
  carregarCartoes(document.getElementById('mp-body'));
}

function adicionarEmbarque(visIdx,viajanteId,files){
  if(!embarqueFiles[visIdx])embarqueFiles[visIdx]=[];
  const MAX=6;
  const TIPOS=['image/jpeg','image/jpg','image/png','application/pdf'];
  Array.from(files).forEach(f=>{
    if(!TIPOS.includes(f.type)){toast(f.name+': apenas JPEG/PNG/PDF.','error');return;}
    if(embarqueFiles[visIdx].length>=MAX){toast(`Máximo ${MAX} cartões por viajante.`,'error');return;}
    embarqueFiles[visIdx].push({file:f,viajanteId});
  });
  const grid=document.getElementById(`emb-grid-${visIdx}`);
  const count=document.getElementById(`emb-count-${visIdx}`);
  if(grid)grid.innerHTML=embarqueFiles[visIdx].map((item,i)=>{
    const isPdf=item.file.type==='application/pdf';
    const thumb=isPdf
      ?`<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;background:var(--erro-bg);font-size:22px;gap:4px"><svg class="vi-ic p"><use href="#vi-doc"/></svg><span style="font-size:9px;color:var(--erro-txt);word-break:break-all;padding:0 4px;text-align:center">${esc(item.file.name)}</span></div>`
      :`<img src="${URL.createObjectURL(item.file)}" alt="Cartão ${i+1}">`;
    return`<div class="embarque-thumb">
      ${thumb}
      <button class="embarque-del" onclick="embarqueFiles[${visIdx}].splice(${i},1);adicionarEmbarque(${visIdx},'${viajanteId}',[])"><svg class="vi-ic p"><use href="#vi-x"/></svg></button>
    </div>`;
  }).join('');
  if(count){
    const n=embarqueFiles[visIdx].length;
    count.innerHTML=n?`<span style="color:var(--alerta-txt);font-weight:600">${viIc('alerta','p')} ${n} cartão(ões) escolhido(s), ainda não gravado(s).</span> Clique em <b>Enviar prestação de contas</b> para gravar.`:'';
  }
}

function selecionarRelatorio(visIdx,viajanteId,file){
  if(!file)return;
  relatorioFiles[visIdx]={file,viajanteId};
  const el=document.getElementById(`upload-rel-${visIdx}`);
  if(el){el.classList.add('tem');el.innerHTML='<svg class="vi-ic p"><use href="#vi-check"/></svg> '+esc(file.name)+'<input type="file" id="inp-rel-'+visIdx+'" style="display:none" accept=".pdf" onchange="selecionarRelatorio('+visIdx+',\''+viajanteId+'\',this.files[0])">';}
}

async function enviarPrestacao(){
  const p=protAtual;
  const viajantes=p.viajantes||[];
  const lista=p._prestLista||[];
  const editaValores=['super_admin','financeiro'].includes(appState.perfil);
  // Envia só os viajantes com arquivo novo; cada um precisa ficar completo (relatório + cartões se teve passagem comprada).
  // Os demais não são cobrados aqui: cada viajante fica em dia sozinho (regra do banco).
  const enviar=lista.map((v,i)=>({v,i})).filter(({i})=>relatorioFiles[i]||embarqueFiles[i]?.length);
  if(!enviar.length&&!editaValores){toast('Anexe os documentos de pelo menos um viajante.','error');return;}
  for(const {v,i} of enviar){
    if(!relatorioFiles[i]&&!v.relatorio_url){toast(`${v.nome}: anexe também o relatório de viagem.`,'error');return;}
    if(exigeCartoes(v)&&!(embarqueFiles[i]?.length)&&!v.cartoes_embarque_urls?.length){
      toast(`${v.nome}: houve compra de passagem — os cartões de embarque são obrigatórios.`,'error');return;
    }
  }
  toast(enviar.length?'Enviando arquivos...':'Salvando valores...','info');

  // Salvar valores reais (diárias/passagens) se o perfil tem permissão
  if(editaValores){
    for(const v of viajantes){
      for(const t of (v.trechos||[])){
        const el=document.getElementById(`prest-trecho-val-${t.id}`);
        if(el)await db.from('viagem_trechos').update({valor:parseFloat(el.value)||0}).eq('id',t.id);
      }
      for(const d of (v.diarias||[])){
        const elQ=document.getElementById(`prest-diar-qtd-${d.id}`);
        const elV=document.getElementById(`prest-diar-vunit-${d.id}`);
        if(elQ||elV)await db.from('viagem_diarias_v2').update({
          quantidade:elQ?parseInt(elQ.value)||0:d.quantidade,
          valor_unitario:elV?parseFloat(elV.value)||0:d.valor_unitario
        }).eq('id',d.id);
      }
    }
  }

  const idsEnviados=[];
  for(const {v,i} of enviar){
    let cartUrls=[...(v.cartoes_embarque_urls||[])];
    let relUrl=v.relatorio_url,relNome=v.relatorio_nome,falhou=false;

    // Cartões
    const embs=embarqueFiles[i]||[];
    for(let j=0;j<embs.length;j++){
      const f=embs[j].file;const ext=f.name.split('.').pop().toLowerCase();
      const path=`viagens/${p.id}/viajante-${v.id}/embarque-${Date.now()}-${j}.${ext}`;
      const{error}=await db.storage.from('viagens-arquivos').upload(path,f,{upsert:true});
      if(!error){const{data:ud}=db.storage.from('viagens-arquivos').getPublicUrl(path);cartUrls.push(ud.publicUrl);}
      else{falhou=true;toast(`${v.nome}: erro ao enviar o cartão ${j+1}: ${error.message}`,'error');}
    }
    // Relatório
    if(relatorioFiles[i]){
      const f=relatorioFiles[i].file;const ext=f.name.split('.').pop();
      const path=`viagens/${p.id}/viajante-${v.id}/relatorio-${Date.now()}.${ext}`;
      const{error}=await db.storage.from('viagens-arquivos').upload(path,f,{upsert:true});
      if(!error){const{data:ud}=db.storage.from('viagens-arquivos').getPublicUrl(path);relUrl=ud.publicUrl;relNome=f.name;}
      else{falhou=true;toast(`${v.nome}: erro ao enviar o relatório: ${error.message}`,'error');}
    }
    const{error:uErr}=await db.from('viagem_viajantes').update({
      cartoes_embarque_urls:cartUrls,relatorio_url:relUrl,relatorio_nome:relNome,
      relatorio_data:new Date().toISOString()
    }).eq('id',v.id);
    if(uErr){toast(`${v.nome}: não foi possível gravar a prestação: ${uErr.message}`,'error');continue;}
    if(!falhou)idsEnviados.push(v.id);
  }

  if(enviar.length){
    // Protocolo aprovado cuja data de retorno passou entra em prestação (normalmente já entrou sozinho)
    if(p.situacao==='aprovado') await db.from('viagem_protocolos').update({situacao:'em_prestacao'}).eq('id',p.id);
    // Avisar os super_admins — o aviso é montado no banco (o cliente só grava aviso para si)
    try{await db.rpc('fn_viagem_avisar',{p_protocolo_id:p.id,p_evento:'prestacao'});}catch(e){}
  }

  embarqueFiles={};relatorioFiles={};

  // Expirar tokens de magic link dos viajantes que acabaram de enviar
  if(idsEnviados.length){
    fetch(`${SUPABASE_URL}/functions/v1/prestacao-publica?action=expirar`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({viajante_ids:idsEnviados})
    }).catch(()=>{});
  }

  toast(!enviar.length?'Valores atualizados.':enviar.length===1?`Prestação de ${enviar[0].v.nome} enviada.`:'Prestação enviada!','success');
  fecharModal();await carregar();
}

// Mensagem das travas do banco, sem o código: datas (VIAGEM_ANTECEDENCIA / _SEM_DATA / _RETORNO_ANTES)
// e prestação de contas (VIAGEM_PRESTACAO_PENDENTE / _INCOMPLETA)
function viMsgDatas(m){
  const r=/VIAGEM_(ANTECEDENCIA|SEM_DATA|RETORNO_ANTES|PRESTACAO_PENDENTE|PRESTACAO_INCOMPLETA):\s*(.*)/.exec(m||'');
  return r?r[2]:null;
}
async function enviarParaAprovacao(id){
  const{error}=await db.from('viagem_protocolos').update({situacao:'solicitado'}).eq('id',id);
  if(error){toast(viMsgDatas(error.message)||('Erro: '+error.message),'error');return;}
  toast('Protocolo enviado para aprovação!','success');
  await enviarEmailAuto(id,'solicitado');
  fecharModal();await carregar();
}

function abrirModalEmail(){
  const p=protAtual;if(!p)return;
  const viajantes=p.viajantes||[];
  const SEP='━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

  function nan(v){return v||'—';}
  function fmtHr(hr){return hr?hr.substring(0,5):'—';}
  function periodo(hr){
    if(!hr)return '—';
    const h=parseInt(hr.split(':')[0]);
    if(h>=6&&h<12)return 'Manhã';
    if(h>=12&&h<18)return 'Tarde';
    return 'Noite';
  }
  function fmtPassVal(s){if(!s)return '—';const p=s.split('T')[0].split('-');return `${p[2]}/${p[1]}/${p[0]}`;}

  const aprovadoPor=appState.usuario?.nome_completo||'';
  const dtAprov=p.aprovado_em?fmtData(p.aprovado_em.split('T')[0]):'';
  const algumPass=viajantes.some(v=>v.tem_passagem);
  const algumDiar=viajantes.some(v=>v.tem_diaria);
  const spd=algumPass&&algumDiar?'passagens e diárias':algumPass?'passagens':algumDiar?'diárias':'benefícios';

  const assunto=`[Resiliência APAs] ✅ Protocolo ${p.numero||'—'} aprovado — Providenciar ${spd}`;

  const blocoProtocolo=`${SEP}
 DADOS DO PROTOCOLO
${SEP}
PROTOCOLO          : ${nan(p.numero)}
SEI                : ${nan(p.numero_sei)}
DESTINO            : ${nan(p.destino_principal)}
PERÍODO            : ${p.dt_saida?fmtData(p.dt_saida):'—'} a ${p.dt_retorno?fmtData(p.dt_retorno):'—'}
OBJETIVO           : ${nan(p.objetivo)}
OBSERVAÇÕES        : ${nan(p.observacoes)}
APROVADO EM        : ${dtAprov||'—'}
E-MAIL SOLICITANTE : ${nan(p.email_solicitante)}`;

  const blocoViajantes=viajantes.map((v,i)=>{
    const b=v.beneficiario||{};
    const nome=v.nome||b.nome||'—';
    const cpf=v.cpf||b.cpf||'—';
    const email=v.email||b.email||'—';
    const spd_v=[v.tem_passagem&&'passagem',v.tem_diaria&&'diária'].filter(Boolean).join(' + ')||'—';
    let bloco=`
${SEP}
 VIAJANTE ${i+1} — ${nome}
${SEP}
FUNÇÃO             : ${nan(v.funcao||b.cargo)}
CPF                : ${cpf}
E-MAIL             : ${email}
TELEFONE           : ${nan(b.telefone)}
INSTITUIÇÃO        : ${nan(b.instituicao)}
NACIONALIDADE      : ${nan(b.nacionalidade)}
PASSAPORTE Nº      : ${nan(b.passaporte_numero)}
VALIDADE PASSAP.   : ${fmtPassVal(b.passaporte_validade)}
PAÍS DE EMISSÃO    : ${nan(b.passaporte_pais_emissao)}

  BENEFÍCIOS SOLICITADOS: ${spd_v}`;

    if(v.tem_passagem&&(v.trechos||[]).length>0){
      const linhas=(v.trechos||[]).sort((a,b2)=>a.ordem-b2.ordem).map((tr,ti)=>{
        const hr=fmtHr(tr.hr_saida);
        const per=periodo(tr.hr_saida);
        const bil=nan(tr.numero_bilhete);
        const val=tr.valor?`R$ ${parseFloat(tr.valor).toLocaleString('pt-BR',{minimumFractionDigits:2})}` :'a confirmar';
        return `  #${ti+1}  ${tr.origem||'—'} → ${tr.destino||'—'}\n       Tipo: ${nan(tr.tipo)} | Data: ${tr.dt_saida?fmtData(tr.dt_saida):'—'} | Hr Saída: ${hr} | Período: ${per}\n       Bilhete: ${bil} | Valor: ${val}`;
      }).join('\n\n');
      bloco+=`\n\n  ✈ TRECHOS DE PASSAGEM\n${linhas}`;
    }
    return bloco;
  }).join('\n');

  const corpo=`Prezado(a) Coordenador(a),

O Protocolo de viagem abaixo foi aprovado pela gestão do Projeto. Solicitamos as providências para emissão dos SPDs de ${spd}.

${blocoProtocolo}
${blocoViajantes}

${SEP}

Em caso de dúvidas ou necessidade de informações complementares, entre em contato com a equipe de gestão.

Atenciosamente,
${aprovadoPor}
Secretaria de Estado do Meio Ambiente — SEMA/AC
Programa de Resiliência Socioambiental nas APAs Igarapé São Francisco e Lago do Amapá — UNESCO / Fundo Brasil`;

  document.getElementById('email-para').value='m.lang@unesco.org';
  document.getElementById('email-cc').value='';
  document.getElementById('email-assunto').value=assunto;
  document.getElementById('email-corpo').value=corpo;
  document.getElementById('modal-email').classList.add('aberto');
}

async function enviarEmailUnesco(){
  const para=document.getElementById('email-para').value.trim();
  const cc=document.getElementById('email-cc').value.trim();
  const assunto=encodeURIComponent(document.getElementById('email-assunto').value);
  const corpo=encodeURIComponent(document.getElementById('email-corpo').value);
  if(!para){toast('Informe o e-mail da UNESCO.','error');return;}

  // Registrar no banco
  if(protAtual){
    await db.from('viagem_protocolos').update({
      notificado_unesco_em:new Date().toISOString()
    }).eq('id',protAtual.id);
  }

  // Abrir cliente de e-mail
  const ccParam=cc?`&cc=${encodeURIComponent(cc)}`:'';
  window.location.href=`mailto:${encodeURIComponent(para)}${ccParam}&subject=${assunto}&body=${corpo}`;

  document.getElementById('modal-email').classList.remove('aberto');
  toast('E-mail aberto no cliente de e-mail. UNESCO marcada como notificada.','success');
  await carregar();
  if(protAtual) abrirDetalhe(protAtual.id);
}

function copiarEmail(){
  const corpo=document.getElementById('email-corpo').value;
  navigator.clipboard.writeText(corpo).then(()=>toast('Texto copiado!','success'));
}

async function notificarUnescoDireto(protId){
  if(!confirm('Enviar e-mail diretamente para m.lang@unesco.org com todos os dados do protocolo?'))return;
  try{
    const{data:{session}}=await db.auth.getSession();
    const resp=await fetch(`${SUPABASE_URL}/functions/v1/enviar-email-viagem`,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({protocolo_id:protId,evento:'notificar_unesco'})
    });
    const result=await resp.json();
    if(result.ok){
      await db.from('viagem_protocolos').update({notificado_unesco_em:new Date().toISOString()}).eq('id',protId);
      toast('E-mail enviado para m.lang@unesco.org com sucesso!','success');
      fecharModal();await carregar();
    }else{
      toast('Erro ao enviar: '+(result.error||'falha desconhecida'),'error');
    }
  }catch(e){
    toast('Erro ao enviar: '+(e?.message||'falha de rede'),'error');
  }
}

// ══════════════════════════════════════════════════════════════
// NOTIFICAÇÃO POR E-MAIL (viajantes + criador)
// ══════════════════════════════════════════════════════════════
const NOTIF_LABELS={
  solicitado:'Solicitação registrada',
  aprovado:'Aprovação',
  rejeitado:'Não aprovado',
  em_prestacao:'Prestação de contas',
  realizado:'Conclusão'
};

async function abrirModalNotif(protId,evento){
  const p=protocolos.find(x=>x.id===protId)||protAtual;
  if(!p)return;

  document.getElementById('notif-protocolo-num').textContent=p.numero||'—';
  document.getElementById('notif-evento-label').textContent=NOTIF_LABELS[evento]||evento;

  // Viajantes com e-mail
  const comEmail=(p.viajantes||[]).filter(v=>v.email);
  const semEmail=(p.viajantes||[]).filter(v=>!v.email);

  let html='';

  // Criador (e-mail do usuário logado se for dono, senão indicação genérica)
  const isCriador=p.criado_por===appState.usuario.id;
  const criadorEmail=isCriador?appState.usuario.email:null;
  html+=`<div style="padding:9px 12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);margin-bottom:6px;display:flex;align-items:center;gap:10px">
    <span style="font-size:16px"><svg class="vi-ic p"><use href="#vi-pessoa"/></svg></span>
    <div style="flex:1">
      <div style="font-size:12px;font-weight:600">${esc(p.criado_por_nome||'Criador do protocolo')}</div>
      <div style="font-size:11px;color:var(--cinza-500)">${criadorEmail?esc(criadorEmail):'e-mail buscado automaticamente'}</div>
    </div>
    <span style="font-size:10px;background:var(--info-bg);color:var(--info-txt);padding:2px 7px;border-radius:99px;white-space:nowrap">Msg detalhada</span>
  </div>`;

  // Viajantes com e-mail
  comEmail.forEach(v=>{
    if(v.email===criadorEmail)return; // já incluído acima
    html+=`<div style="padding:9px 12px;background:var(--cinza-50);border:1px solid var(--borda);border-radius:var(--raio);margin-bottom:6px;display:flex;align-items:center;gap:10px">
      <span style="font-size:16px"><svg class="vi-ic p"><use href="#vi-aviao"/></svg></span>
      <div style="flex:1">
        <div style="font-size:12px;font-weight:600">${esc(v.nome||'—')}</div>
        <div style="font-size:11px;color:var(--cinza-500)">${esc(v.email)}</div>
      </div>
      <span style="font-size:10px;background:var(--ok-bg);color:var(--ok-txt);padding:2px 7px;border-radius:99px;white-space:nowrap">Msg simplificada</span>
    </div>`;
  });

  if(semEmail.length>0)
    html+=`<div style="margin-top:4px;font-size:11px;color:var(--alerta-txt);background:var(--cinza-50);padding:7px 10px;border-radius:var(--raio);border:1px solid var(--borda)">
      <svg class="vi-ic p"><use href="#vi-alerta"/></svg> ${semEmail.length} viajante(s) sem e-mail cadastrado não receberão notificação:
      ${semEmail.map(v=>esc(v.nome||'—')).join(', ')}
    </div>`;

  document.getElementById('notif-destinatarios').innerHTML=html;

  const btn=document.getElementById('notif-btn-enviar');
  btn.dataset.protocolo=protId;
  btn.dataset.evento=evento;
  btn.disabled=false;
  btn.textContent='Enviar e-mails';

  document.getElementById('modal-notif-email').classList.add('aberto');
}

function fecharModalNotif(){
  document.getElementById('modal-notif-email').classList.remove('aberto');
}

async function confirmarEnvioEmails(){
  const btn=document.getElementById('notif-btn-enviar');
  const protocolo_id=btn.dataset.protocolo;
  const evento=btn.dataset.evento;
  btn.disabled=true;btn.textContent='Enviando...';
  try{
    const {data:{session}}=await db.auth.getSession();
    const resp=await fetch(`${SUPABASE_URL}/functions/v1/enviar-email-viagem`,{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${session?.access_token}`},
      body:JSON.stringify({protocolo_id,evento})
    });
    const result=await resp.json();
    if(result.ok){
      toast(`${result.enviados} e-mail(s) enviado(s) com sucesso!`,'success');
      await db.from('viagem_notif_log').insert({
        protocolo_id,evento,
        total_enviados:result.enviados,
        enviado_por:appState.usuario.id
      });
      fecharModalNotif();
      await carregar();
    } else {
      throw new Error(result.error||'Erro desconhecido ao enviar e-mails');
    }
  }catch(e){
    toast(`Erro: ${e.message}`,'error');
    btn.disabled=false;btn.textContent='Enviar e-mails';
  }
}

// ══════════════════════════════════════════════════════════════
// REALIZAR (super_admin)
// ══════════════════════════════════════════════════════════════
async function realizarProtocolo(){
  if(!confirm('Confirmar realização e lançar todos os lançamentos como PAGO no financeiro?'))return;
  const{error:rErr}=await db.from('viagem_protocolos').update({
    situacao:'realizado',
    realizado_por:appState.usuario.id,
    realizado_em:new Date().toISOString()
  }).eq('id',protAtual.id);
  if(rErr){toast(viMsgDatas(rErr.message)||String(rErr.message).replace(/^[A-Z_]+:\s*/,''),'error');return;}
  // Avisar quem criou o protocolo — o aviso é montado no banco
  await db.rpc('fn_viagem_avisar',{p_protocolo_id:protAtual.id,p_evento:'realizado'});
  toast('Protocolo realizado e lançado no financeiro!','success');
  await enviarEmailAuto(protAtual.id,'realizado');
  const protId=protAtual.id;
  fecharModal();await carregar();
  await notificarUnescoConcluso(protId);
  await carregar();
}

// ══════════════════════════════════════════════════════════════
// NOTIFICAÇÃO UNESCO — CONCLUSÃO (com anexos)
// ══════════════════════════════════════════════════════════════
// Trava contra clique duplo: enquanto o envio de um protocolo está em andamento,
// os botões "Notificar UNESCO — conclusão"/"Reenviar" ficam desativados e
// uma nova chamada para o mesmo protocolo é ignorada (antes saíam 2 e-mails).
const _enviandoConclusao=new Set();
function _botoesConclusao(desativar){
  document.querySelectorAll('[data-unesco-conc]').forEach(b=>{
    if(desativar){b.dataset.htmlOrig=b.innerHTML;b.disabled=true;b.setAttribute('aria-busy','true');b.innerHTML='<svg class="vi-ic p"><use href="#vi-relogio"/></svg> Enviando…';}
    else{b.disabled=false;b.removeAttribute('aria-busy');if(b.dataset.htmlOrig)b.innerHTML=b.dataset.htmlOrig;}
  });
}
async function notificarUnescoConcluso(protId){
  if(_enviandoConclusao.has(protId)){toast('O e-mail para a UNESCO já está sendo enviado. Aguarde.','info');return false;}
  _enviandoConclusao.add(protId);
  _botoesConclusao(true);
  try{
    const{data:{session}}=await db.auth.getSession();
    const token=session?.access_token||SUPABASE_ANON_KEY;
    const resp=await fetch(`${SUPABASE_URL}/functions/v1/notificar-unesco-conclusao`,{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'Authorization':`Bearer ${token}`,
        'apikey':SUPABASE_ANON_KEY,
      },
      body:JSON.stringify({protocolo_id:protId,enviado_por:appState.usuario?.id})
    });
    const result=await resp.json();
    if(result.ok){
      toast(`E-mail de conclusão enviado para UNESCO com ${result.anexos} anexo(s).`,'success');
    }else{
      toast('Erro ao notificar UNESCO: '+(result.error||'erro desconhecido'),'error');
    }
    return result.ok;
  }catch(e){
    toast('Erro ao notificar UNESCO: '+(e?.message||'falha de rede'),'error');
    return false;
  }finally{
    _enviandoConclusao.delete(protId);
    _botoesConclusao(false);
  }
}

// ══════════════════════════════════════════════════════════════
// UTILITÁRIOS
// ══════════════════════════════════════════════════════════════
async function abrirLightbox(url){
  if(cartaoEhPdf(url)){abrirDoc(url);return;}
  const lb=document.getElementById('lightbox');
  const img=document.getElementById('lb-img');
  if(img)img.src='';
  if(lb)lb.classList.add('aberto');
  const assinada=await urlAssinada(url);
  if(img&&lb?.classList.contains('aberto'))img.src=assinada;
}
function fecharLightbox(){
  const lb=document.getElementById('lightbox');
  if(lb)lb.classList.remove('aberto');
  const img=document.getElementById('lb-img');if(img)img.src='';
}
function fecharModal(){
  const pend=prestFormAberta&&(Object.values(embarqueFiles).some(a=>a?.length)||Object.keys(relatorioFiles).length);
  if(pend&&!confirm('Há arquivos escolhidos que ainda não foram enviados. Fechar assim mesmo e descartá-los?'))return;
  prestFormAberta=false;
  document.getElementById('modal-prot').classList.remove('aberto');
  protAtual=null;editandoProtocoloId=null;viajantesForm=[];embarqueFiles={};relatorioFiles={};trechoIdx=0;diariaIdx=0;viajanteIdx=0;
}
// Esc: tratado pela pilha de janelas (viPilha) — fecha só a de cima.

function exportarCSV(){
  const headers=['Protocolo','Situação','Destino','SEI','Saída','Retorno','Viajante','Função','CPF','Passagem R$','Diárias R$','Total R$'];
  const rows=[];
  protocolos.forEach(p=>{
    (p.viajantes||[]).forEach(v=>{
      const tp=(v.trechos||[]).reduce((s,t)=>s+parseFloat(t.valor||0),0);
      const td=(v.diarias||[]).reduce((s,d)=>s+parseFloat(d.quantidade||0)*parseFloat(d.valor_unitario||0),0);
      rows.push([p.numero||'',SIT_LABELS[p.situacao]||p.situacao,p.destino_principal||'',
        p.numero_sei||'',p.dt_saida||'',p.dt_retorno||'',
        `"${(v.nome||'').replace(/"/g,'""')}"`,v.funcao||'',v.cpf||'',
        tp.toFixed(2).replace('.',','),td.toFixed(2).replace('.',','),
        (tp+td).toFixed(2).replace('.',',')]);
    });
    if(!(p.viajantes?.length))rows.push([p.numero||'',SIT_LABELS[p.situacao]||p.situacao,
      p.destino_principal||'',p.numero_sei||'',p.dt_saida||'',p.dt_retorno||'','','','','','','']);
  });
  const csv=[headers.join(';'),...rows.map(r=>r.join(';'))].join('\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}));
  a.download=`protocolos-viagem-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();toast('CSV exportado!','success');
}
