// Código da página pages/contratos.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
(function(){
var todosContratos=[],atividades=[],fornecedores=[],tdrs=[];
// Encerramentos com saldo não executado e os termos anexados (migração 20261012_encerramento_documento)
var encPorContrato={},docsPorEnc={};
// Pedidos de encerramento aprovados pelo responsável da atividade (migração 20261013_encerramento_aprovacao)
var pedPorContrato={},pedPodeDecidir={};
var contratoEditando=null,filePDF=null;
var expandidos={};
var SL={vigente:'Vigente',encerrado:'Encerrado',rescindido:'Rescindido',suspenso:'Suspenso',aguardando_cobertura:'Aguardando cobertura',cancelado:'Cancelado'};
// forma do encerramento (migração 20261124_contrato_rescisao): distrato põe o contrato em rescindido
var FORMA_ENC={concluido:'Encerramento',distrato:'Distrato com indenização',distrato_sem_indenizacao:'Distrato sem indenização'};
var TIPOS=['Servico','Consultoria','Consumo','Diaria','Passagens','Obra','Equipamentos'];
// ── Ícones (SVG, sem emoji) ───────────────────────────────
var CT_IC={
  contrato:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h6M8 17h4"/>',
  moeda:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  alerta:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  cadeado:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pausa:'<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  doc:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  globo:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  olho:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  lapis:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  seta:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  externo:'<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  mais:'<path d="M12 5v14M5 12h14"/>',
  lixo:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  clipe:'<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
  despacho:'<path d="M9 4h6v3H9z"/><path d="M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 12h6M9 16h4"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
};
function ctIc(n,cls){return '<svg class="ct-ic'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(CT_IC[n]||'')+'</svg>';}
document.querySelectorAll('i[data-ic]').forEach(function(e){e.outerHTML=ctIc(e.dataset.ic);});
// situação do contrato: selo + ícone
var ST_PILL={vigente:['ct-p-ok','check'],encerrado:['ct-p-ne','check'],rescindido:['ct-p-se','x'],suspenso:['ct-p-al','pausa'],aguardando_cobertura:['ct-p-er','cadeado'],cancelado:['ct-p-riscado','x']};
function pillStatus(s){var p=ST_PILL[s]||['ct-p-ne','check'];return '<span class="ct-pill '+p[0]+'">'+ctIc(p[1],'p')+esc(SL[s]||s||'—')+'</span>';}
// situação do produto: selo + cor da borda do cartão (tokens)
var PROD_SIT={pendente:['Pendente','ct-p-al','--alerta'],em_analise:['Em análise','ct-p-in','--info'],em_conferencia:['Em conferência','ct-p-in','--info'],aprovado:['Aprovado','ct-p-ok','--ok'],pago:['Pago','ct-p-ok','--ok'],
  cancelado:['Cancelado','ct-p-ne','--txt-3'],entrega_parcial:['Parcial','ct-p-se','--ct-serio'],devolvido:['Devolvido','ct-p-er','--erro']};
function pillProd(s){var p=PROD_SIT[s]||[s||'—','ct-p-ne'];return '<span class="ct-pill '+p[1]+'">'+esc(p[0])+'</span>';}
var ENT_SIT={pendente:['Pendente','ct-p-al'],em_analise:['Em análise','ct-p-in'],em_conferencia:['Em conferência','ct-p-in'],aprovada:['Aprovada','ct-p-ok'],devolvida:['Devolvida','ct-p-er']};
function brlc(v){v=parseFloat(v||0);var a=Math.abs(v);if(a>=1e6)return 'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi';if(a>=1e3)return 'R$ '+Math.round(v/1e3)+' mil';return fmtBRL(v);}
function diasAte(d){if(!d)return null;var h=new Date();h.setHours(0,0,0,0);return Math.round((new Date(d+'T00:00:00')-h)/86400000);}

(async function(){
  var u=await carregarUsuario();
  if(!u){window.location.href='../index.html';return;}
  document.getElementById('app').innerHTML=gerarLayout('Contratos','contratos')+
  '<div class="fade-in ct-pagina">'+
  '<div class="ct-kpis" id="stats"></div>'+
  '<div id="ct-travados"></div>'+
  '<div class="ct-filtros" role="group" aria-label="Filtros">'+
  '<label class="ct-busca">'+ctIc('busca','p')+'<input type="search" id="busca" placeholder="Número, objeto ou fornecedor" aria-label="Buscar contrato" oninput="filtrar()"></label>'+
  '<select id="fil-status" onchange="filtrar()" aria-label="Situação">'+
  '<option value="">Todas as situações</option>'+
  '<option value="vigente">Vigente</option>'+
  '<option value="encerrado">Encerrado</option>'+
  '<option value="rescindido">Rescindido</option>'+
  '<option value="suspenso">Suspenso</option>'+
  '<option value="aguardando_cobertura">Aguardando cobertura</option>'+
  '<option value="cancelado">Cancelado</option>'+
  '</select>'+
  '<select id="fil-pdf" onchange="filtrar()" aria-label="PDF assinado">'+
  '<option value="">PDF: todos</option>'+
  '<option value="com">Com PDF</option>'+
  '<option value="sem">Sem PDF</option>'+
  '</select>'+
  '<select id="fil-ativ" onchange="filtrar()" aria-label="Atividade">'+
  '<option value="">Todas as atividades</option>'+
  '</select>'+
  '<select id="fil-forn" onchange="filtrar()" aria-label="Fornecedor">'+
  '<option value="">Todos os fornecedores</option>'+
  '</select>'+
  '<span id="cont" class="ct-cont"></span>'+
  (PODE.verFinanceiro()?'<button type="button" class="ct-btn pri" onclick="abrirNovo()">'+ctIc('mais','p')+'Novo contrato</button>':'')+
  '</div>'+
  '<div class="tbl-wrap"><div class="ct-tbl-w">'+
  '<table class="tbl">'+
  '<thead><tr>'+
  '<th style="width:40px"><span class="sr-only">Detalhes</span></th>'+
  '<th>Número</th><th>Objeto</th><th>Fornecedor</th>'+
  '<th>Valor e execução</th><th>Vigência</th><th>Situação</th>'+
  '<th>Documentos</th>'+
  '<th style="width:52px"><span class="sr-only">Ações</span></th>'+
  '</tr></thead>'+
  '<tbody id="tbody"></tbody>'+
  '</table>'+
  '<div id="tbl-empty"></div>'+
  '</div></div></div>'+fecharLayout();
  carregarLogosSidebar();
  seletorTema();
  await carregar();
  var qId=new URLSearchParams(location.search).get('contrato');
  if(qId&&todosContratos.some(function(x){return x.id===qId;})){
    if(!expandidos[qId])toggleDet(qId);
    var row=document.getElementById('det-'+qId);
    if(row&&row.previousElementSibling)row.previousElementSibling.scrollIntoView({behavior:'smooth',block:'center'});
  }
})();

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico, de TDRs, Atividades e Visão Geral (componente .dgm-tema)
function seletorTema(){
  var tb=document.querySelector('.topbar'); if(!tb||tb.querySelector('.dgm-tema')||typeof DiagTema==='undefined')return;
  var d=document.createElement('div');
  d.className='dgm-tema'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML=[['claro','sol','Claro'],['escuro','lua','Escuro']].map(function(x){
    return '<button type="button" data-tema="'+x[0]+'" aria-pressed="'+(DiagTema.atual()===x[0])+'">'+ctIc(x[1])+x[2]+'</button>';}).join('');
  var bc=tb.querySelector('.topbar-breadcrumb');
  if(bc)bc.parentNode.insertBefore(d,bc); else tb.appendChild(d);
  d.addEventListener('click',function(ev){
    var b=ev.target.closest('[data-tema]'); if(!b)return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});
  });
}

async function carregar(){
  // encerramentos e pedidos não dependem da lista: correm junto com ela (uma espera a menos)
  var encP=carregarEncerramentos();
  var rs=await Promise.all([
    db.from('contratos').select('*,fornecedores(id,nome,tipo),atividades(id,codigo,nome_pt),tdrs(id,numero)').order('criado_em',{ascending:false}),
    db.from('atividades').select('id,codigo,nome_pt').order('codigo'),
    db.from('fornecedores').select('id,nome,tipo').order('nome'),
    db.from('tdrs').select('id,numero,objeto_pt,atividade_id').neq('status','cancelado').order('numero')
  ]);
  todosContratos=rs[0].data||[];
  atividades=rs[1].data||[];
  fornecedores=rs[2].data||[];
  tdrs=rs[3].data||[];
  await encP;

  // Preencher filtro de atividades — só as que têm ao menos um contrato
  var filAtiv=document.getElementById('fil-ativ');
  if(filAtiv){
    var atvsComContrato=new Map();
    todosContratos.forEach(function(c){
      if(c.atividade_id&&c.atividades&&!atvsComContrato.has(c.atividade_id)){
        atvsComContrato.set(c.atividade_id,c.atividades);
      }
    });
    // Ordenar por código
    Array.from(atvsComContrato.values())
      .sort(function(a,b){return (a.codigo||'').localeCompare(b.codigo||'');})
      .forEach(function(a){
        var o=document.createElement('option');
        o.value=a.id;
        o.textContent=(a.codigo||'')+' — '+(a.nome_pt||'').substring(0,38);
        filAtiv.appendChild(o);
      });
  }

  // Preencher filtro de fornecedores — só os que têm ao menos um contrato
  var filForn=document.getElementById('fil-forn');
  if(filForn){
    var fornsComContrato=new Map();
    todosContratos.forEach(function(c){
      if(c.fornecedor_id&&c.fornecedores&&!fornsComContrato.has(c.fornecedor_id)){
        fornsComContrato.set(c.fornecedor_id,c.fornecedores.nome||'—');
      }
    });
    Array.from(fornsComContrato.entries())
      .sort(function(a,b){return a[1].localeCompare(b[1]);})
      .forEach(function(entry){
        var o=document.createElement('option');
        o.value=entry[0];
        o.textContent=entry[1].substring(0,45);
        filForn.appendChild(o);
      });
  }

  renderStats();filtrar();
}

let filtroCardCont='';
function clicarCardCont(card){
  filtroCardCont=(filtroCardCont===card)?'':card;
  renderStats();filtrar();
}
window.clicarCardCont=clicarCardCont;

function renderStats(){
  var vig=todosContratos.filter(function(c){return c.status==='vigente';});
  var totC=vig.reduce(function(s,c){return s+parseFloat(c.valor_total_brl||0);},0);
  var totU=vig.reduce(function(s,c){return s+parseFloat(c.valor_utilizado_brl||0);},0);
  var totComp=vig.reduce(function(s,c){return s+parseFloat(c.valor_comprometido_brl||c.valor_utilizado_brl||0);},0);
  var semPDF=todosContratos.filter(function(c){return !c.contrato_assinado_url;}).length;
  var trav=todosContratos.filter(function(c){return c.status==='aguardando_cobertura';});
  var pPago=totC>0?Math.min(totU/totC*100,100):0, pApagar=totC>0?Math.max(0,Math.min(totComp/totC*100,100)-pPago):0;
  var graf=window.KpiG?ctGraficos(vig,totC):{};
  function kpi(chave,ic,lbl,val,sub,extra,cls,vcls,titulo){
    var g=graf[chave];
    return '<button type="button" class="ct-kpi'+(cls?' '+cls:'')+(g?' kg-tem':'')+'" aria-pressed="'+(filtroCardCont===chave)+'" onclick="clicarCardCont(\''+chave+'\')" title="'+esc(titulo||'Clique para filtrar a lista')+'">'
      +'<span class="kg-in"><span class="kg-esq"><span class="ct-kpi-l">'+ctIc(ic)+lbl+'</span><span class="ct-kpi-v'+(vcls?' '+vcls:'')+'">'+val+'</span>'+(g?'':(extra||''))+'<span class="ct-kpi-s">'+sub+'</span></span>'+(g||'')+'</span></button>';
  }
  document.getElementById('stats').innerHTML=
    kpi('vigente','contrato','Vigentes',vig.length,'de '+todosContratos.length+' contratos')+
    kpi('total','moeda','Contratado (vigentes)',brlc(totC),'soma dos valores totais',null,'','',
      'Clique para ver os vigentes')+
    kpi('utilizado','check','Pago',brlc(totU),Math.round(pPago)+'% pago · '+Math.round(pApagar)+'% a pagar',
      '<span class="ct-meter"><i style="width:'+pPago.toFixed(1)+'%;background:var(--ct-pago)"></i><i style="width:'+pApagar.toFixed(1)+'%;background:var(--ct-comp)"></i></span>','','ok',
      'Pago dos contratos vigentes · clique para ver os vigentes com pagamento')+
    kpi('sem_pdf','alerta','Sem PDF assinado',semPDF,semPDF?'clique para ver quais':'todos com PDF',null,semPDF?'alerta':'',semPDF?'erro':'');

  // Faixa dos contratos travados aguardando cobertura do orçamento
  var el=document.getElementById('ct-travados');
  if(el) el.innerHTML=trav.length?'<div class="ct-travado" role="status">'+ctIc('cadeado')
    +'<div class="tx"><b>'+trav.length+' contrato'+(trav.length>1?'s':'')+' aguardando cobertura</b>'
    +esc(trav.slice(0,4).map(function(c){return c.numero;}).join(', ')+(trav.length>4?' e mais '+(trav.length-4):''))
    +(trav.length>1?' passaram':' passou')+' do TDR e o saldo livre da atividade não cobre. Sem produtos, pagamentos ou PDF até liberar.</div>'
    +'<div class="acoes"><button type="button" class="ct-btn peq" onclick="clicarCardCont(\'travado\')" aria-pressed="'+(filtroCardCont==='travado')+'">'+(filtroCardCont==='travado'?'Mostrar todos':'Mostrar')+'</button>'
    +'<a class="ct-btn pri peq" href="remanejamentos.html'+(trav.length===1?'?cobertura='+encodeURIComponent(trav[0].id):'')+'">Pedir cobertura'+ctIc('seta','p')+'</a></div></div>':'';
}

// Mini gráfico de cada número do topo (js/kpi-graficos.js) + frase de leitura
window.KpiG&&KpiG.redesenho(function(){renderStats();});
function ctGraficos(vig,totC){
  var G=KpiG, out={};
  // Vigentes: quando terminam (aditivo ou encerramento)
  var d=vig.map(function(c){return c.dt_fim?-G.diasDesde(c.dt_fim):null;});
  var venc=d.filter(function(x){return x!==null&&x<0;}).length,
      a30=d.filter(function(x){return x!==null&&x>=0&&x<=30;}).length,
      a90=d.filter(function(x){return x!==null&&x>30&&x<=90;}).length,
      mais=d.filter(function(x){return x!==null&&x>90;}).length;
  out.vigente=G.bloco(G.barras([
    {r:'vencido',v:venc,cor:'var(--erro)',dica:'Vigentes com o prazo final já vencido: '+venc},
    {r:'≤30d',v:a30,cor:'var(--alerta)',dica:'Terminam em até 30 dias: '+a30},
    {r:'≤90d',v:a90,cor:'var(--ct-pago)',fraco:true,dica:'Terminam em 31 a 90 dias: '+a90},
    {r:'90+',v:mais,cor:'var(--ct-pago)',fraco:true,dica:'Terminam em mais de 90 dias: '+mais}
  ]), venc?'<b>'+venc+'</b> com prazo vencido':a30?'<b>'+a30+'</b> terminam em 30 dias':'nenhum termina em 30 dias', venc?'erro':a30?'alerta':'');
  // Contratado: concentração nos maiores fornecedores
  var porF={};
  vig.forEach(function(c){var k=c.fornecedor_id||'?';porF[k]=porF[k]||{nome:(c.fornecedores&&c.fornecedores.nome)||'Sem fornecedor',v:0};porF[k].v+=parseFloat(c.valor_total_brl||0);});
  var lista=Object.keys(porF).map(function(k){return porF[k];}).sort(function(a,b){return b.v-a.v;});
  var top=lista.slice(0,3), resto=lista.slice(3).reduce(function(s,f){return s+f.v;},0), sTop=top.reduce(function(s,f){return s+f.v;},0);
  var tons=['1','.75','.5'];
  var itens=top.map(function(f,i){return {v:f.v,cor:'color-mix(in srgb, var(--ct-pago) '+(tons[i]*100)+'%, transparent)',dica:(i+1)+'º '+f.nome+': '+fmtBRL(f.v)+' ('+G.pct(f.v,totC)+'%)'};});
  itens.push({v:resto,cor:'var(--ct-comp)',dica:'Demais '+(lista.length-top.length)+' fornecedores: '+fmtBRL(resto)});
  out.total=G.bloco(G.faixa(itens,['3 maiores','demais']),
    lista.length?'<b>'+G.pct(sTop,totC)+'%</b> em '+Math.min(3,lista.length)+' de '+lista.length+' fornecedores':'nenhum vigente');
  // Pago: % pago × % do prazo decorrido (abaixo da diagonal = execução atrás do tempo)
  var pts=[], atras=0;
  vig.forEach(function(c){
    var tot=parseFloat(c.valor_total_brl||0); if(!(tot>0)||!c.dt_inicio||!c.dt_fim)return;
    var dur=-G.diasDesde(c.dt_fim)+G.diasDesde(c.dt_inicio); if(!(dur>0))return;
    var x=Math.max(0,Math.min(100,G.diasDesde(c.dt_inicio)/dur*100)), y=Math.min(100,parseFloat(c.valor_utilizado_brl||0)/tot*100);
    var al=x>=20&&x-y>=25; if(al)atras++;
    pts.push({x:x,y:y,alerta:al,dica:c.numero+': '+Math.round(y)+'% pago com '+Math.round(x)+'% do prazo'});
  });
  out.utilizado=G.bloco(G.dispersao(pts,{cor:'var(--ct-pago)',corAlerta:'var(--alerta)',eixo:['início','prazo →']}),
    !pts.length?'sem datas para comparar':atras?'<b>'+atras+'</b> pago'+(atras>1?'s':'')+' abaixo do tempo':'pagamento acompanha o prazo', atras?'alerta':'');
  // Sem PDF: em que situação estão
  var sem=todosContratos.filter(function(c){return !c.contrato_assinado_url;});
  var sV=sem.filter(function(c){return c.status==='vigente'||c.status==='aguardando_cobertura';}).length,
      sE=sem.filter(function(c){return c.status==='encerrado'||c.status==='rescindido';}).length, sO=sem.length-sV-sE;
  out.sem_pdf=G.bloco(G.barras([
    {r:'vigente',v:sV,cor:'var(--erro)',dica:'Vigentes sem PDF assinado: '+sV},
    {r:'encerr.',v:sE,cor:'var(--txt-3)',dica:'Encerrados ou rescindidos sem PDF: '+sE},
    {r:'outros',v:sO,cor:'var(--txt-3)',fraco:true,dica:'Suspensos ou cancelados sem PDF: '+sO}
  ]), sV?'<b>'+sV+'</b> vigente'+(sV>1?'s':'')+' sem PDF':sem.length?'nenhum vigente sem PDF':'todos com PDF', sV?'erro':'');
  return out;
}

function filtrar(){
  var b=(document.getElementById('busca').value||'').toLowerCase();
  var s=document.getElementById('fil-status').value;
  var fp=document.getElementById('fil-pdf').value;
  var fa=document.getElementById('fil-ativ')?.value||'';
  var ff=document.getElementById('fil-forn')?.value||'';
  var fil=todosContratos.filter(function(c){
    if(s&&c.status!==s)return false;
    if(fp==='com'&&!c.contrato_assinado_url)return false;
    if(fp==='sem'&&c.contrato_assinado_url)return false;
    if(fa&&c.atividade_id!==fa)return false;
    if(ff&&c.fornecedor_id!==ff)return false;
    if(b&&!((c.numero+' '+(c.objeto_pt||'')+' '+(c.fornecedores?c.fornecedores.nome:'')).toLowerCase()).includes(b))return false;
    if(filtroCardCont==='vigente'&&c.status!=='vigente')return false;
    if(filtroCardCont==='total'&&c.status!=='vigente')return false;
    if(filtroCardCont==='utilizado'&&!(c.status==='vigente'&&parseFloat(c.valor_utilizado_brl||0)>0))return false;
    if(filtroCardCont==='sem_pdf'&&c.contrato_assinado_url)return false;
    if(filtroCardCont==='travado'&&c.status!=='aguardando_cobertura')return false;
    return true;
  });
  document.getElementById('cont').textContent=fil.length+' de '+todosContratos.length+' contratos';
  var tbody=document.getElementById('tbody');
  var empty=document.getElementById('tbl-empty');
  if(!fil.length){
    tbody.innerHTML='';
    empty.innerHTML='<div class="ct-vazio">Nenhum contrato encontrado com esses filtros.</div>';
    return;
  }
  empty.innerHTML='';
  tbody.innerHTML=fil.map(function(c){return renderLinha(c);}).join('');
}
window.filtrar=filtrar;

function renderLinha(c){
  var total=parseFloat(c.valor_total_brl||0);
  var usado=parseFloat(c.valor_utilizado_brl||0);          // apenas PAGO
  var comp=parseFloat(c.valor_comprometido_brl||usado);     // pago + a pagar
  var pPago=total>0?Math.min(usado/total*100,100):0;
  var pComp=total>0?Math.min(comp/total*100,100):0;
  var dias=diasAte(c.dt_fim);
  var vencido=dias!==null&&dias<0&&c.status==='vigente';
  var temPDF=!!c.contrato_assinado_url;
  var temTrad=!!c.contrato_pt_url;
  var aberto=!!expandidos[c.id];
  var vigTxt=c.status!=='vigente'||dias===null?'':(vencido?'vencido há '+Math.abs(dias)+' dia'+(Math.abs(dias)!==1?'s':''):dias===0?'vence hoje':'vence em '+dias+' dia'+(dias!==1?'s':''));
  var vigCls=vencido?'vencido':(dias!==null&&dias<=30&&c.status==='vigente'?'perto':'');

  var main='<tr class="main-row'+(aberto?' aberto':'')+'">'
    +'<td><button type="button" class="xbtn'+(aberto?' aberto':'')+'" id="xb-'+c.id+'" onclick="toggleDet(\''+c.id+'\')" aria-expanded="'+aberto+'" aria-controls="det-'+c.id+'" aria-label="Detalhes do contrato '+esc(c.numero)+'">'+ctIc('chev')+'</button></td>'
    +'<td><span class="ct-cod">'+esc(c.numero)+'</span>'+(c.numero_sei?'<div class="ct-sei" title="Processo SEI">SEI '+esc(c.numero_sei)+'</div>':'')+'</td>'
    +'<td class="c-obj"><div class="ct-obj" title="'+esc(c.objeto_pt||'')+'">'+esc(c.objeto_pt||'—')+'</div>'
      +(vencido||pPago>90||pedAberto(c.id)?'<div class="ct-selos">'+(vencido?'<span class="ct-pill ct-p-er">'+ctIc('relogio','p')+'Vencido</span>':'')
        +(pPago>90&&!vencido?'<span class="ct-pill ct-p-al">'+ctIc('alerta','p')+'Uso acima de 90%</span>':'')
        +(pedAberto(c.id)?'<span class="ct-pill ct-p-se" title="Pedido de encerramento aguardando o responsável da atividade">'+ctIc('relogio','p')+(pedPodeDecidir[pedAberto(c.id).id]?'Encerramento: sua aprovação':'Encerramento aguardando responsável')+'</span>':'')+'</div>':'')
    +'</td>'
    +'<td class="c-forn"><div class="ct-forn">'+esc(c.fornecedores?c.fornecedores.nome:'—')+'</div>'+(c.fornecedores&&c.fornecedores.tipo?'<div class="ct-selos"><span class="ct-pill ct-p-ne">'+esc(c.fornecedores.tipo)+'</span></div>':'')+'</td>'
    +'<td class="c-exec"><div class="ct-exec"><span class="tot">'+fmtBRL(total)+'</span>'
      +'<span class="ct-meter" role="img" aria-label="'+Math.round(pPago)+'% pago, '+Math.round(pComp)+'% comprometido"><i style="width:'+pPago.toFixed(1)+'%;background:var(--ct-pago)"></i><i style="width:'+Math.max(0,pComp-pPago).toFixed(1)+'%;background:var(--ct-comp)"></i></span>'
      +'<span class="ln"><span>Pago <b class="pago">'+brlc(usado)+'</b></span><b>'+Math.round(pPago)+'%</b></span></div></td>'
    +'<td class="c-vig"><div class="ct-vig">'+(c.dt_inicio?fmtData(c.dt_inicio):'—')+' → '+(c.dt_fim?fmtData(c.dt_fim):'—')+(vigTxt?'<small class="'+vigCls+'">'+vigTxt+'</small>':'')+'</div></td>'
    +'<td>'+pillStatus(c.status)+'</td>'
    +'<td class="c-docs"><div class="ct-docs">'
      +(temPDF?'<span class="ct-pill ct-p-ok" title="PDF assinado (EN) no sistema">'+ctIc('doc','p')+'PDF EN</span>':'<span class="ct-pill ct-p-er" title="Falta o PDF assinado">'+ctIc('alerta','p')+'Sem PDF</span>')
      +(temTrad?'<span class="ct-pill ct-p-in" title="Tradução para o português disponível">'+ctIc('globo','p')+'PT</span>':'')
    +'</div></td>'
    +'<td>'+(PODE.verFinanceiro()?'<button type="button" class="ct-btn ic" onclick="event.stopPropagation();abrirEditar(\''+c.id+'\')" title="Editar" aria-label="Editar contrato '+esc(c.numero)+'">'+ctIc('lapis')+'</button>':'')+'</td>'
    +'</tr>';

  var det='<tr class="detail-row" id="det-'+c.id+'"'+(aberto?'':' hidden')+'>'
    +'<td colspan="9"><div class="detail-inner" id="inner-'+c.id+'">'+(aberto?buildDet(c):'')+'</div></td>'
    +'</tr>';

  return main+det;
}

// cartão de documento (abrir pelo link assinado: data-arquivo, bucket privado)
function cardDoc(cls,ic,nome,meta,url){
  return '<div class="pdf-card"><div class="pdf-card-icon '+cls+'">'+ctIc(ic)+'</div>'
    +'<div style="min-width:0"><div class="pdf-card-nome" title="'+esc(nome)+'">'+esc(nome)+'</div><div class="pdf-card-meta">'+meta+'</div></div>'
    +'<div class="pdf-card-btns"><a href="#" class="ct-btn ic" data-arquivo="'+esc(url)+'" title="Abrir" aria-label="Abrir '+esc(nome)+'">'+ctIc('olho','p')+'</a></div></div>';
}

function buildDet(c){
  var total=parseFloat(c.valor_total_brl||0);
  var usado=parseFloat(c.valor_utilizado_brl||0);      // apenas PAGO
  var comprometido=parseFloat(c.valor_comprometido_brl||0); // pago + a_pagar
  var saldo=parseFloat(c.saldo_brl||(total-usado));
  var prods=produtosPorContrato[c.id]||[];
  var qtdProd=prods.length;
  var qtdPend=prods.filter(function(p){return p.situacao==='pendente'||p.situacao==='em_analise';}).length;
  var tabAtiva=detTabAtiva[c.id]||'docs';
  var qtdEnt=(entregasPorContrato[c.id]||[]).length;

  var h='<div class="det-tabs" role="tablist">'
    +'<button type="button" role="tab" aria-selected="'+(tabAtiva==='docs')+'" class="det-tab'+(tabAtiva==='docs'?' ativo':'')+'" onclick="mudarDetTab(\''+c.id+'\',\'docs\')">Detalhes e documentos</button>'
    +'<button type="button" role="tab" aria-selected="'+(tabAtiva==='prods')+'" class="det-tab'+(tabAtiva==='prods'?' ativo':'')+'" onclick="mudarDetTab(\''+c.id+'\',\'prods\')">Produtos'+(qtdProd?' <span class="n">'+qtdProd+'</span>':'')+'</button>'
    +'<button type="button" role="tab" aria-selected="'+(tabAtiva==='entregas')+'" class="det-tab'+(tabAtiva==='entregas'?' ativo':'')+'" onclick="mudarDetTab(\''+c.id+'\',\'entregas\')">Histórico de entregas'+(qtdEnt?' <span class="n">'+qtdEnt+'</span>':'')+'</button>'
    +'</div>';

  if(tabAtiva==='entregas'){
    h+=buildTabEntregas(c);
  } else if(tabAtiva==='docs'){
    h+='<div class="detail-grid">'
      +'<div class="detail-item"><span class="detail-lbl">TDR vinculado</span><span class="detail-val">'+esc(c.tdrs?c.tdrs.numero:'—')+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl">Atividade</span><span class="detail-val">'+esc(c.atividades?c.atividades.codigo:'—')+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl">Tipo</span><span class="detail-val" style="font-family:var(--font-sans)">'+esc(c.tipo||'—')+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl">Pago (efetivado)</span><span class="detail-val ok">'+fmtBRL(usado)+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl" title="Pago + a pagar">Comprometido (pago + a pagar)</span><span class="detail-val">'+fmtBRL(comprometido)+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl">Saldo disponível</span><span class="detail-val'+(saldo<0?' erro':'')+'">'+fmtBRL(saldo)+'</span></div>'
      +'<div class="detail-item"><span class="detail-lbl">Elemento de despesa</span><span class="detail-val">'+esc(c.elemento_despesa||'—')+'</span></div>'
      +'</div>';
    h+=blocoPedidoEncerramento(c);
    h+='<div class="ct-eyebrow">Documentos</div><div class="pdf-row">';
    if(c.contrato_assinado_url){
      h+=cardDoc('en','doc',c.contrato_assinado_nome||'Contrato EN','Original EN'+(c.contrato_assinado_data?' · '+fmtData(c.contrato_assinado_data):''),c.contrato_assinado_url);
    } else {
      h+='<div class="pdf-card falta"><div class="pdf-card-icon vazio">'+ctIc('doc')+'</div>'
        +'<div style="min-width:0"><div class="pdf-card-nome">PDF original (EN) ausente</div><div class="pdf-card-meta">Contrato assinado pela UNESCO</div></div>'
        +(c.status==='aguardando_cobertura'
          ?'<span class="ct-pill ct-p-er" title="Só depois da cobertura">'+ctIc('cadeado','p')+'Travado</span>'
          :podeEnviarDocContrato()?'<label class="ct-btn peq" tabindex="0" style="cursor:pointer">'+ctIc('upload','p')+'Enviar<input type="file" accept=".pdf" style="display:none" onchange="uploadDireto(\''+c.id+'\',this.files[0],\'en\')"></label>':'<span></span>')
        +'</div>';
    }
    if(c.contrato_pt_url){
      h+=cardDoc('pt','globo',c.contrato_pt_nome||'Contrato PT','Tradução automática PT'+(c.contrato_pt_data?' · '+new Date(c.contrato_pt_data).toLocaleDateString('pt-BR'):''),c.contrato_pt_url);
    } else if(c.contrato_assinado_url){
      h+='<div class="pdf-card falta"><div class="pdf-card-icon pt">'+ctIc('globo')+'</div>'
        +'<div style="min-width:0"><div class="pdf-card-nome">Tradução PT não gerada</div><div class="pdf-card-meta">A IA traduz o contrato do inglês para o português</div></div>'
        +(podeEnviarDocContrato()?'<button type="button" class="ct-btn pri peq" id="btn-tr-'+c.id+'" onclick="traduzir(\''+c.id+'\')">'+ctIc('globo','p')+'Traduzir</button>':'<span></span>')
        +'</div>';
    } else {
      h+='<div class="pdf-card falta apagado"><div class="pdf-card-icon vazio">'+ctIc('globo')+'</div>'
        +'<div style="min-width:0"><div class="pdf-card-nome">Tradução PT</div><div class="pdf-card-meta">Disponível depois do envio do PDF em inglês</div></div><span></span></div>';
    }
    h+='</div>';
    if(c.objeto_pt)h+='<div class="ct-objeto"><strong>Objeto:</strong> '+esc(c.objeto_pt)+'</div>';
    h+=blocoEncerramento(c);
  } else {
    // ABA PRODUTOS
    h+='<div class="ct-prods-hd"><div>';
    if(qtdProd){
      var totProd=prods.reduce(function(s,p){return s+parseFloat(p.valor_brl||0);},0);
      var totPago=prods.filter(function(p){return p.situacao==='pago';}).reduce(function(s,p){return s+parseFloat(p.valor_brl||0);},0);
      h+='<strong>'+qtdProd+' produto(s)</strong> · Total <span class="mono">'+fmtBRL(totProd)+'</span> · Pago <span class="mono" style="color:var(--ok)">'+fmtBRL(totPago)+'</span>';
      if(qtdPend) h+=' · <span class="ct-pill ct-p-al">'+qtdPend+' pendente(s)</span>';
    } else {
      h+='Nenhum produto cadastrado ainda.';
    }
    h+='</div>';
    if(PODE.verFinanceiro()) h+='<button type="button" class="ct-btn pri peq" onclick="abrirModalProd(\''+c.id+'\')">'+ctIc('lapis','p')+'Gerenciar produtos</button>';
    h+='</div>';

    if(qtdProd){
      h+='<div class="prod-grid">';
      prods.forEach(function(p){
        var vencido=p.situacao==='pendente'&&p.dt_vencimento&&new Date(p.dt_vencimento)<new Date();
        var cor=vencido?'--erro':((PROD_SIT[p.situacao]||[])[2]||'--lin-forte');
        h+='<div class="prod-card'+(p.situacao==='cancelado'?' cancel':'')+'" style="--c:var('+cor+')">'
          +'<span class="prod-num">Produto '+esc(p.numero_produto)+'</span>'
          +'<span class="prod-desc">'+esc(p.descricao)+'</span>'
          +'<span class="prod-valor">'+fmtBRL(parseFloat(p.valor_brl||0))+'</span>'
          +(p.dt_vencimento?'<span class="prod-venc">Vencimento '+fmtData(p.dt_vencimento)+'</span>':'')
          +(p.dt_entrega?'<span class="prod-venc">Entregue '+fmtData(p.dt_entrega)+'</span>':'')
          +(vencido?'<span class="ct-pill ct-p-er">'+ctIc('relogio','p')+'Vencido</span>':pillProd(p.situacao))
          +'</div>';
      });
      h+='</div>';
    } else {
      h+='<div class="ct-vazio">Use "Gerenciar produtos" para cadastrar as entregas previstas neste contrato.</div>';
    }
  }
  return h;
}

window.toggleDet=function(id){
  expandidos[id]=!expandidos[id];
  var det=document.getElementById('det-'+id);
  var inner=document.getElementById('inner-'+id);
  var xb=document.getElementById('xb-'+id);
  var mainRow=det?det.previousElementSibling:null;
  if(!det){expandidos[id]=!expandidos[id];return;}
  det.hidden=!expandidos[id];
  if(expandidos[id]){
    var c=todosContratos.find(function(x){return x.id===id;});
    if(inner&&c)inner.innerHTML=buildDet(c);
  }
  if(xb){xb.classList.toggle('aberto',!!expandidos[id]);xb.setAttribute('aria-expanded',String(!!expandidos[id]));}
  if(mainRow)mainRow.classList.toggle('aberto',!!expandidos[id]);
};

window.uploadDireto=async function(id,file,lang){
  if(!file)return;
  toast('Enviando PDF...','info');
  var path='contratos/'+id+'/'+(lang==='en'?'original':'traduzido')+'_'+Date.now()+'_'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
  var up=await db.storage.from('contratos-docs').upload(path,file,{upsert:true});
  if(up.error){toast('Erro upload: '+up.error.message,'error');return;}
  var url=db.storage.from('contratos-docs').getPublicUrl(path).data.publicUrl;
  var upd=lang==='en'
    ?{contrato_assinado_url:url,contrato_assinado_nome:file.name,contrato_assinado_data:new Date().toISOString().split('T')[0]}
    :{contrato_pt_url:url,contrato_pt_nome:file.name,contrato_pt_data:new Date().toISOString()};
  var rUp=await db.from('contratos').update(upd).eq('id',id);
  if(rUp.error){toast('Erro: '+rUp.error.message,'error',8000);return;}
  var c=todosContratos.find(function(x){return x.id===id;});
  if(c)Object.assign(c,upd);
  toast('PDF enviado!','success');
  expandidos[id]=false;toggleDet(id);
};

function gerarPdfTraducao(txt,c){
  var jsPDF=window.jspdf.jsPDF;
  var doc=new jsPDF({orientation:'p',unit:'mm',format:'a4'});
  var pageW=210,pageH=297,mL=20,mR=20,mT=20,mB=28;
  var cW=pageW-mL-mR;
  var dataHoje=new Date().toLocaleDateString('pt-BR');
  var rodape='Tradução gerada por Inteligência Artificial Claude (Anthropic) em '+dataHoje+' — documento não oficial, sujeito a revisão.';

  function addHeader(pg){
    doc.setFontSize(7.5);doc.setFont('helvetica','normal');doc.setTextColor(140);
    doc.text('UNESCO · 218BRA2001  |  Contrato Nº '+(c.numero||''),mL,11);
    doc.text('TRADUÇÃO PARA O PORTUGUÊS',pageW/2,11,{align:'center'});
    doc.text('Página '+pg,pageW-mR,11,{align:'right'});
    doc.setDrawColor(180);doc.setLineWidth(0.25);
    doc.line(mL,14,pageW-mR,14);
    doc.setTextColor(0);
  }

  function addFooter(){
    doc.setDrawColor(180);doc.setLineWidth(0.25);
    doc.line(mL,pageH-mB+4,pageW-mR,pageH-mB+4);
    doc.setFontSize(7);doc.setFont('helvetica','italic');doc.setTextColor(130);
    doc.text(rodape,pageW/2,pageH-mB+10,{align:'center',maxWidth:cW});
    doc.setTextColor(0);
  }

  var pg=1;
  addHeader(pg);

  // Bloco título
  doc.setFontSize(13);doc.setFont('helvetica','bold');doc.setTextColor(20);
  doc.text('TRADUÇÃO — '+(c.numero||''),pageW/2,26,{align:'center'});
  doc.setFontSize(9.5);doc.setFont('helvetica','normal');doc.setTextColor(80);
  var forn=c.fornecedores&&c.fornecedores.nome?c.fornecedores.nome:'';
  if(forn)doc.text('Fornecedor: '+forn,pageW/2,32,{align:'center'});
  doc.setDrawColor(34,139,84);doc.setLineWidth(0.6);
  doc.line(mL,36,pageW-mR,36);

  var y=42,lh=5.5;
  var paras=txt.split(/\n+/);
  for(var i=0;i<paras.length;i++){
    var para=paras[i].trim();
    if(!para){y+=2;continue;}
    var isHead=/^[A-ZÁÉÍÓÚÀÃÕÂÊÎÔÛÇ0-9][A-ZÁÉÍÓÚÀÃÕÂÊÎÔÛÇ0-9\s\.\-:,\/]{2,79}$/.test(para)&&para===para.toUpperCase()&&para.length<100;
    if(isHead){doc.setFont('helvetica','bold');doc.setFontSize(10);}
    else{doc.setFont('helvetica','normal');doc.setFontSize(9.5);}
    doc.setTextColor(20);
    var lines=doc.splitTextToSize(para,cW);
    var bH=lines.length*lh+(isHead?4:3);
    if(y+bH>pageH-mB){
      addFooter();doc.addPage();pg++;addHeader(pg);y=mT+4;
    }
    if(isHead)y+=2;
    doc.text(lines,mL,y);
    y+=lines.length*lh+(isHead?4:3);
  }
  addFooter();
  return doc.output('arraybuffer');
}

window.traduzir=async function(id){
  var c=todosContratos.find(function(x){return x.id===id;});
  if(!c||!c.contrato_assinado_url){toast('PDF original nao encontrado.','error');return;}
  var btn=document.getElementById('btn-tr-'+id);
  if(btn){btn.textContent='Traduzindo...';btn.disabled=true;}
  toast('Traduzindo com IA -- aguarde ate 30 segundos...','info',30000);
  try{
    var SB_URL='https://wfymnmlinonvdqfucjya.supabase.co';
    var SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndmeW1ubWxpbm9udmRxZnVjanlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ3MzM1NzksImV4cCI6MjA5MDMwOTU3OX0.eC6T9VQ6OzF9mISEGy_pgbIbrOAnG4xp2z6WN-sCMt8';
    var efResp=await fetch(SB_URL+'/functions/v1/traduzir-contrato',{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY},
      body:JSON.stringify({pdf_url:c.contrato_assinado_url})
    });
    var efData=await efResp.json();
    if(!efData.ok)throw new Error(efData.erro||'Erro na traducao');
    var txt=efData.traducao||'';
    if(!txt||txt.trim().length<50)throw new Error('Traducao retornada vazia.');

    // Gerar PDF formatado com rodape IA
    await dimaLib('jspdf'); // biblioteca de PDF só agora, no 1º uso
    var pdfBuffer=gerarPdfTraducao(txt,c);
    var nomeBase=(c.contrato_assinado_nome||'contrato').replace(/\.(pdf|docx)$/i,'');
    var nomeTrad=nomeBase+'_PT_traduzido.pdf';
    var blobTrad=new Blob([pdfBuffer],{type:'application/pdf'});
    var path='contratos/'+id+'/'+nomeTrad;
    var upR=await db.storage.from('contratos-docs').upload(path,blobTrad,{upsert:true,contentType:'application/pdf'});
    if(upR.error)throw new Error('Erro upload: '+upR.error.message);
    var urlTrad=db.storage.from('contratos-docs').getPublicUrl(path).data.publicUrl;

    var dbR=await db.from('contratos').update({
      contrato_pt_url:urlTrad,
      contrato_pt_nome:nomeTrad,
      contrato_pt_data:new Date().toISOString()
    }).eq('id',id);
    if(dbR.error)throw new Error('Erro banco: '+dbR.error.message);

    Object.assign(c,{contrato_pt_url:urlTrad,contrato_pt_nome:nomeTrad,contrato_pt_data:new Date().toISOString()});
    toast('Contrato traduzido e salvo como PDF!','success');
    expandidos[id]=false;toggleDet(id);
  }catch(e){
    console.error('Erro traducao:',e);
    toast('Erro: '+e.message,'error',8000);
    if(btn){btn.textContent='Traduzir';btn.disabled=false;}
  }
};

window.abrirNovo=function(){
  contratoEditando=null;filePDF=null;
  document.getElementById('m-titulo').textContent='Novo contrato';
  document.getElementById('m-sub').textContent='';
  renderForm(null);
  document.getElementById('m-footer').innerHTML=
    '<button type="button" class="ct-btn" onclick="fecharModal()">Cancelar</button>'+
    '<button type="button" class="ct-btn pri" onclick="salvar()">Criar contrato</button>';
  ctAbrir('modal-contrato');
};

window.abrirEditar=function(id){
  contratoEditando=todosContratos.find(function(c){return c.id===id;})||null;
  if(!contratoEditando)return;
  filePDF=null;
  document.getElementById('m-titulo').textContent='Editar contrato '+contratoEditando.numero;
  document.getElementById('m-sub').textContent=contratoEditando.fornecedores?contratoEditando.fornecedores.nome:'';
  renderForm(contratoEditando);
  document.getElementById('m-footer').innerHTML=
    '<button type="button" class="ct-btn" onclick="fecharModal()">Cancelar</button>'+
    '<button type="button" class="ct-btn pri" onclick="salvar()">Salvar alterações</button>';
  ctAbrir('modal-contrato');
};

function renderForm(c){
  var fOpts=fornecedores.map(function(f){return '<option value="'+f.id+'" '+(c&&c.fornecedor_id===f.id?'selected':'')+'>'+esc(f.nome)+' ('+esc(f.tipo)+')</option>';}).join('');
  var aOpts=atividades.map(function(a){return '<option value="'+a.id+'" '+(c&&c.atividade_id===a.id?'selected':'')+'>'+esc(a.codigo+' — '+(a.nome_pt||'').substring(0,50))+'</option>';}).join('');
  var tOpts=tdrs.map(function(t){return '<option value="'+t.id+'" '+(c&&c.tdr_id===t.id?'selected':'')+'>'+esc(t.numero+' — '+(t.objeto_pt||'').substring(0,45))+'</option>';}).join('');
  var travado=c&&c.status==='aguardando_cobertura';
  document.getElementById('m-body').innerHTML=
    (travado?'<div class="ct-aviso-trava">'+ctIc('cadeado','p')+' <b>Contrato travado aguardando cobertura.</b> O valor acima do TDR não cabe no saldo livre da atividade. '+
      'Sem produtos, pagamentos ou PDF assinado até a cobertura. Libera sozinho quando o saldo cobrir (remanejamento, economia, encerramento): '+
      '<a href="remanejamentos.html?cobertura='+encodeURIComponent(c.id)+'">pedir cobertura em Remanejamento</a>, reduzir o valor ou cancelar.</div>':'')+
    '<div class="sec-label">Identificação</div>'+
    '<div class="grid-2"><div class="form-group"><label class="form-label" for="f-num">Número do contrato <span class="obrig">*</span></label>'+
    '<input class="form-control" id="f-num" type="text" value="'+esc(c&&c.numero||'')+'" placeholder="Ex.: CTR-2025-001" style="font-family:var(--font-mono)"></div>'+
    '<div class="form-group"><label class="form-label" for="f-tipo">Tipo</label>'+
    '<select class="form-control" id="f-tipo"><option value="">Selecione…</option>'+
    TIPOS.map(function(t){return '<option value="'+t+'" '+(c&&c.tipo===t?'selected':'')+'>'+t+'</option>';}).join('')+
    '</select></div></div>'+
    '<div class="form-group"><label class="form-label" for="f-sei">Número SEI <span class="obrig">*</span></label>'+
    '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
    '<input class="form-control" id="f-sei" type="text" value="'+esc(c&&c.numero_sei||'')+'" placeholder="0000.000000.00000/0000-00" maxlength="25" style="font-family:var(--font-mono);max-width:290px" oninput="this.value=maskSEI(this.value)">'+
    (c&&c.numero_sei?'<a class="ct-link" href="'+SEI_BASE_URL+encodeURIComponent(c.numero_sei)+'" target="_blank" rel="noopener">Abrir no SEI '+ctIc('externo','p')+'</a>':'')+
    '</div><div class="ct-dica">Processo no Sistema Eletrônico de Informações</div></div>'+
    '<div class="sec-label">Vínculos</div>'+
    '<div class="form-group"><label class="form-label" for="f-forn">Fornecedor <span class="obrig">*</span></label>'+
    '<select class="form-control" id="f-forn"><option value="">Selecione o fornecedor…</option>'+fOpts+'</select></div>'+
    '<div class="grid-2"><div class="form-group"><label class="form-label" for="f-tdr">TDR vinculado</label>'+
    '<select class="form-control" id="f-tdr" onchange="preencherAtiv()"><option value="">Selecionar TDR…</option>'+tOpts+'</select>'+
    '<div class="ct-dica">Preenche a atividade sozinho</div></div>'+
    '<div class="form-group"><label class="form-label" for="f-ativ">Atividade</label>'+
    '<select class="form-control" id="f-ativ"><option value="">Selecione…</option>'+aOpts+'</select></div></div>'+
    '<div class="form-group"><label class="form-label" for="f-objeto">Objeto do contrato</label>'+
    '<textarea class="form-control" id="f-objeto" rows="2">'+esc(c&&c.objeto_pt||'')+'</textarea></div>'+
    '<div class="sec-label">Valores e prazo</div>'+
    '<div class="grid-2"><div class="form-group"><label class="form-label" for="f-total">Valor total (R$) <span class="obrig">*</span></label>'+
    '<input class="form-control" id="f-total" type="number" step="0.01" value="'+(c&&c.valor_total_brl||'')+'" placeholder="0,00"></div>'+
    '<div class="form-group"><label class="form-label" for="f-usado">Valor utilizado (R$)</label>'+
    '<input class="form-control" id="f-usado" type="text" readonly value="'+fmtBRL(c&&c.valor_utilizado_brl||0)+'" aria-describedby="f-usado-dica">'+
    '<div class="ct-dica" id="f-usado-dica">'+ctIc('cadeado','p')+'Vem dos lançamentos do Financeiro; não se digita aqui</div></div></div>'+
    '<div class="grid-2"><div class="form-group"><label class="form-label" for="f-inicio">Data de início</label>'+
    '<input class="form-control" id="f-inicio" type="date" value="'+(c&&c.dt_inicio||'')+'"></div>'+
    '<div class="form-group"><label class="form-label" for="f-fim">Data de término</label>'+
    '<input class="form-control" id="f-fim" type="date" value="'+(c&&c.dt_fim||'')+'"></div></div>'+
    '<div class="grid-2"><div class="form-group"><label class="form-label" for="f-elem">Elemento de despesa</label>'+
    '<input class="form-control" id="f-elem" value="'+esc(c&&c.elemento_despesa||'')+'" placeholder="Ex.: 33903900"></div>'+
    '<div class="form-group"><label class="form-label" for="f-status">Situação</label>'+
    '<select class="form-control" id="f-status">'+
    // aguardando_cobertura é do sistema (trigger trg_contrato_cobertura): travado só reduz valor ou cancela
    (travado?['aguardando_cobertura','cancelado']
      :c&&c.status==='cancelado'?['cancelado']
      :c&&c.status==='rescindido'?['rescindido']
      :c?['vigente','encerrado','suspenso','cancelado']:['vigente','encerrado','suspenso'])
      .map(function(s){return '<option value="'+s+'" '+((c?c.status:'vigente')===s?'selected':'')+'>'+SL[s]+'</option>';}).join('')+
    '</select><div class="ct-dica">"Aguardando cobertura" e "Rescindido" são postos só pelo sistema (rescisão = pedido de encerramento com distrato)</div></div></div>'+
    '<div class="sec-label">PDF do contrato assinado</div>'+
    '<div class="upload-zone" id="zone-pdf" role="button" tabindex="0" onclick="document.getElementById(\'inp-pdf\').click()" '+
    'onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();document.getElementById(\'inp-pdf\').click()}" '+
    'ondragover="event.preventDefault();this.classList.add(\'drag\')" ondragleave="this.classList.remove(\'drag\')" '+
    'ondrop="event.preventDefault();this.classList.remove(\'drag\');dropPDF(event)">'+
    '<input type="file" id="inp-pdf" accept=".pdf" onchange="selPDF(this.files)">'+
    ctIc('upload')+
    '<b>'+(c&&c.contrato_assinado_nome?esc(c.contrato_assinado_nome)+' (substituir)':'Arraste o PDF ou clique para escolher')+'</b>'+
    '<span style="font-size:12px;color:var(--txt-3)">PDF do contrato assinado pela UNESCO · até 20 MB</span>'+
    '<div id="pdf-prev" style="width:100%"></div></div>'+
    '<div class="traduz-info">'+ctIc('globo')+
    '<div>Depois de salvar, use "Traduzir" no contrato aberto: a IA traduz o PDF do inglês para o português e guarda as duas versões.</div>'+
    '</div>'+
    '<div class="prog-bar" id="prog-bar"><div class="prog-fill" id="prog-fill" style="width:0%"></div></div>';
}

window.preencherAtiv=function(){
  var tId=document.getElementById('f-tdr').value;
  if(!tId)return;
  var t=tdrs.find(function(x){return x.id===tId;});
  if(!t||!t.atividade_id)return;
  document.getElementById('f-ativ').value=t.atividade_id;
};
window.selPDF=function(files){
  if(!files||!files[0])return;
  filePDF=files[0];
  document.getElementById('pdf-prev').innerHTML=
    '<div class="ct-arq">'+ctIc('doc','p')+'<span style="font-weight:600">'+esc(filePDF.name)+'</span>'+
    '<span>('+Math.round(filePDF.size/1024)+' KB)</span></div>';
};
window.dropPDF=function(e){selPDF(e.dataTransfer.files);};

window.salvar=async function(){
  var num=(document.getElementById('f-num').value||'').trim();
  var fornId=document.getElementById('f-forn').value;
  var total=parseFloat(document.getElementById('f-total').value)||0;
  var sei=(document.getElementById('f-sei').value||'').trim();
  if(!num||!fornId||!total){toast('Preencha numero, fornecedor e valor total.','error');return;}
  if(!sei){toast('Preencha o Número SEI.','error');document.getElementById('f-sei').focus();return;}
  var dados={
    numero:num,fornecedor_id:fornId,
    tdr_id:document.getElementById('f-tdr').value||null,
    atividade_id:document.getElementById('f-ativ').value||null,
    objeto_pt:document.getElementById('f-objeto').value.trim()||null,
    tipo:document.getElementById('f-tipo').value||null,
    valor_total_brl:total,
    dt_inicio:document.getElementById('f-inicio').value||null,
    dt_fim:document.getElementById('f-fim').value||null,
    elemento_despesa:document.getElementById('f-elem').value.trim()||null,
    status:document.getElementById('f-status').value,
    numero_sei:sei||null,
  };
  // saldo_brl é GENERATED ALWAYS no banco, não enviar
  // valor_utilizado_brl vem dos lançamentos do Financeiro: a tela não grava (só leitura); contrato novo nasce com 0
  if(!contratoEditando)dados.valor_utilizado_brl=0;

  // Encerrando um contrato que ainda tem produtos não entregues/aprovados:
  // exige justificativa formal antes de liberar o saldo não executado para a atividade.
  if(contratoEditando&&dados.status==='encerrado'&&contratoEditando.status!=='encerrado'){
    var todosProds=await carregarProdutos(contratoEditando.id);
    var afetados=todosProds.filter(function(p){return ['pendente','em_analise','entrega_parcial','devolvido'].includes(p.situacao);});
    if(afetados.length){
      abrirModalEncerramento(dados,afetados);
      return;
    }
  }

  // Cancelando: mostra antes o que acontece com o TDR e com a economia (o banco faz; a tela só explica)
  if(contratoEditando&&dados.status==='cancelado'&&contratoEditando.status!=='cancelado'){
    await abrirCancContrato(dados);
    return;
  }

  await executarSalvarContrato(dados);
};

// ── CANCELAR CONTRATO: se o TDR ficar sem contrato, volta a Aprovado e a economia liberada dele é estornada
// (gatilho trg_contrato_cancelado_tdr → fn_tdr_reabrir_sem_contrato). Contrato com lançamento não cancela (encerrar).
var CC={dados:null};
async function abrirCancContrato(dados){
  CC.dados=dados;
  var c=contratoEditando, tdrId=c.tdr_id, h='', tdr=null, outros=[], econ=[];
  document.getElementById('cc-sub').textContent='Contrato '+(c.numero||'')+' · cancelado não volta';
  if(tdrId){
    try{
      var rs=await Promise.all([
        db.from('tdrs').select('id,numero,status,valor_brl').eq('id',tdrId).maybeSingle(),
        db.from('contratos').select('id,numero,status').eq('tdr_id',tdrId).neq('id',c.id).neq('status','cancelado'),
        db.from('contrato_encerramentos').select('id,valor_liberado_brl').eq('tdr_id',tdrId).eq('tipo','economia_contratacao').eq('status','ativo')
      ]);
      tdr=rs[0].data; outros=rs[1].data||[]; econ=rs[2].data||[];
    }catch(e){}
  }
  h+='<p class="ct-enc-intro">O contrato deixa de valer e não pode ser reativado. Só cancele contrato que <b>não chegou a ser executado</b>; '
    +'se houve entrega ou pagamento, use "Pedir encerramento" (libera o que não foi executado).</p>';
  if(!tdrId||!tdr){
    h+='<div class="ct-enc-ind"><span>Sem TDR: o valor do contrato deixa de contar na atividade.</span></div>';
  }else if(outros.length){
    h+='<div class="ct-enc-ind"><span>O TDR <strong>'+esc(tdr.numero)+'</strong> continua com '+outros.length+' outro(s) contrato(s) ('
      +outros.map(function(o){return esc(o.numero);}).join(', ')+') e não muda de fase.</span></div>';
  }else if(tdr.status==='contratado'){
    var econBrl=econ.reduce(function(s,e){return s+(parseFloat(e.valor_liberado_brl)||0);},0);
    h+='<div class="ct-enc-ind"><span>O TDR <strong>'+esc(tdr.numero)+'</strong> fica sem contrato e <strong>volta a Aprovado</strong>.</span></div>'
      +'<div class="ct-enc-ind"><span>O valor do TDR continua reservado na atividade</span><b>'+fmtBRL(tdr.valor_brl||0)+'</b>'
      +'<small>Depois, contrate de novo ou peça o cancelamento do TDR para liberar esse valor.</small></div>';
    if(econBrl>0)h+='<div class="ct-enc-ind"><span>A economia liberada deste TDR será estornada</span><b>'+fmtBRL(econBrl)+'</b>'
      +'<small>Ela vinha da diferença entre o TDR e este contrato, que deixa de existir.</small></div>';
  }else{
    h+='<div class="ct-enc-ind"><span>O TDR <strong>'+esc(tdr.numero)+'</strong> não muda de fase.</span></div>';
  }
  document.getElementById('cc-body').innerHTML=h;
  var b=document.getElementById('cc-btn'); b.disabled=false;
  ctAbrir('modal-ctcanc');
}
window.fecharCancContrato=function(){ctFechar('modal-ctcanc');CC.dados=null;};
window.confirmarCancContrato=async function(){
  if(!CC.dados)return;
  var b=document.getElementById('cc-btn'); b.disabled=true;
  var dados=CC.dados, tdrId=contratoEditando&&contratoEditando.tdr_id;
  try{
    await executarSalvarContrato(dados);
    ctFechar('modal-ctcanc');CC.dados=null;
    if(tdrId){
      var r=await db.from('tdrs').select('numero,status').eq('id',tdrId).maybeSingle();
      if(r.data&&r.data.status==='aprovado')toast('O TDR '+r.data.numero+' voltou a Aprovado. Contrate de novo ou peça o cancelamento do TDR para liberar o valor.','info',10000);
    }
  }catch(e){b.disabled=false;}
};

// Contrato travado: dispara já o e-mail do aviso (rem_11); o cron reenvia o que falhar.
async function enviarAvisoCobertura(){
  try{
    const {data:{session}}=await db.auth.getSession();
    fetch(SUPABASE_URL+'/functions/v1/assinar-remanejamento',{method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session?.access_token||''),'apikey':SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'drenar'})}).catch(function(){});
  }catch(e){}
}

async function executarSalvarContrato(dados){
  var prog=document.getElementById('prog-bar');
  var fill=document.getElementById('prog-fill');
  if(prog)prog.style.display='block';
  if(fill)fill.style.width='20%';
  try{
    var cId;
    if(!contratoEditando){
      var ins=await db.from('contratos').insert(Object.assign({},dados,{criado_por:appState.usuario.id})).select('*,fornecedores(id,nome,tipo),atividades(id,codigo,nome_pt),tdrs(id,numero)').single();
      if(ins.error)throw ins.error;
      todosContratos.unshift(ins.data);cId=ins.data.id;
      if(ins.data.status==='aguardando_cobertura'){
        toast('Contrato '+ins.data.numero+' criado, mas TRAVADO: o valor acima do TDR não cabe no saldo da atividade. Peça cobertura em Remanejamento.','warning',10000);
        enviarAvisoCobertura();
        if(filePDF){toast('PDF assinado não anexado: só após a cobertura.','warning',8000);filePDF=null;}
      } else toast('Contrato '+ins.data.numero+' criado!','success');
    } else {
      var upd2=await db.from('contratos').update(dados).eq('id',contratoEditando.id).select('status').single();
      if(upd2.error)throw upd2.error;
      cId=contratoEditando.id;
      var f2=fornecedores.find(function(f){return f.id===dados.fornecedor_id;});
      var a2=atividades.find(function(a){return a.id===dados.atividade_id;});
      // o status final vem do banco (aditivo acima do saldo trava; cobertura libera)
      Object.assign(contratoEditando,dados,{status:upd2.data.status,fornecedores:f2||null,atividades:a2||null});
      if(upd2.data.status==='aguardando_cobertura'){
        toast('Contrato salvo, mas TRAVADO aguardando cobertura do orçamento. Peça cobertura em Remanejamento.','warning',10000);
        enviarAvisoCobertura();
        if(filePDF){toast('PDF assinado não anexado: só após a cobertura.','warning',8000);filePDF=null;}
      } else toast('Contrato atualizado!','success');
    }
    if(fill)fill.style.width='60%';
    if(filePDF&&cId){
      var path='contratos/'+cId+'/original_'+Date.now()+'_'+filePDF.name.replace(/[^a-zA-Z0-9._-]/g,'_');
      var up=await db.storage.from('contratos-docs').upload(path,filePDF,{upsert:true});
      if(!up.error){
        var url=db.storage.from('contratos-docs').getPublicUrl(path).data.publicUrl;
        await db.from('contratos').update({contrato_assinado_url:url,contrato_assinado_nome:filePDF.name,contrato_assinado_data:new Date().toISOString().split('T')[0]}).eq('id',cId);
        var c2=todosContratos.find(function(x){return x.id===cId;});
        if(c2){c2.contrato_assinado_url=url;c2.contrato_assinado_nome=filePDF.name;}
      } else toast('Aviso: erro no upload do PDF -- '+up.error.message,'error');
    }
    if(fill)fill.style.width='100%';
    fecharModal();renderStats();filtrar();
    return cId;
  }catch(e){
    if(e.code==='23505')toast('Numero de contrato ja cadastrado.','error');
    else toast('Erro: '+(e.message||''),'error');
    if(prog)prog.style.display='none';
    throw e;
  }
}

// ── ENCERRAMENTO: quadro na janela do contrato e termo anexado ──
async function carregarEncerramentos(){
  var rs=await Promise.all([
    db.from('contrato_encerramentos').select('id,contrato_id,atividade_id,valor_liberado_brl,valor_liberado_usd,motivo,produtos_afetados,status,criado_em,forma,indenizacao_brl,indenizacao_lancamento_id,lanc:execucao_financeira!contrato_encerramentos_indenizacao_lancamento_fkey(situacao,dt_pagamento,valor_usd_unesco),autorizou:usuarios!contrato_encerramentos_autorizado_por_fkey(nome_completo),atividades(codigo)').eq('tipo','encerramento_contrato').order('criado_em'),
    db.from('contrato_encerramento_documentos').select('id,encerramento_id,caminho,nome,sha256,tamanho,criado_em,autor:usuarios(nome_completo)').order('criado_em'),
    db.from('contrato_encerramento_pedidos').select('id,contrato_id,atividade_id,status,motivo,produtos,valor_liberado_brl,forma,indenizacao_brl,valor_nao_executado_brl,termo_nome,solicitado_por,criado_em,decidido_em,parecer,cancelado_motivo,encerramento_id,solicitante:usuarios!contrato_encerramento_pedidos_solicitado_por_fkey(nome_completo),decisor:usuarios!contrato_encerramento_pedidos_decidido_por_fkey(nome_completo)').order('criado_em')
  ]);
  if(rs[2].error)console.error('[pedidos de encerramento]',rs[2].error);
  pedPorContrato={};pedPodeDecidir={};
  (rs[2].data||[]).forEach(function(p){(pedPorContrato[p.contrato_id]=pedPorContrato[p.contrato_id]||[]).push(p);});
  var abertos=(rs[2].data||[]).filter(function(p){return p.status==='aguardando';});
  var pode=await Promise.all(abertos.map(function(p){return db.rpc('fn_encp_pode_decidir',{p_pedido:p.id});}));
  abertos.forEach(function(p,i){pedPodeDecidir[p.id]=!!(pode[i]&&pode[i].data);});
  if(rs[0].error)console.error('[encerramentos]',rs[0].error);
  encPorContrato={};docsPorEnc={};
  (rs[0].data||[]).forEach(function(e){(encPorContrato[e.contrato_id]=encPorContrato[e.contrato_id]||[]).push(e);});
  (rs[1].data||[]).forEach(function(d){(docsPorEnc[d.encerramento_id]=docsPorEnc[d.encerramento_id]||[]).push(d);});
}
var urlDocsContrato=function(caminho){return SUPABASE_URL+'/storage/v1/object/public/contratos-docs/'+caminho;};
var podeAnexarTermo=function(){return ['super_admin','coordenacao'].indexOf(appState.perfil)>=0;};
// envia/troca PDF do contrato: mesmos perfis que gravam contratos (policy contratos_docs_enviar)
var podeEnviarDocContrato=function(){return ['super_admin','coordenacao','financeiro'].indexOf(appState.perfil)>=0;};

function blocoEncerramento(c){
  var lista=encPorContrato[c.id]||[];
  return lista.map(function(e){
    var prods=Array.isArray(e.produtos_afetados)?e.produtos_afetados:[];
    var docs=docsPorEnc[e.id]||[];
    var sitAnt={entrega_parcial:'Entrega parcial',pendente:'Pendente',em_analise:'Em análise',devolvido:'Devolvido'};
    var linhas=prods.map(function(p){
      var pago=parseFloat(p.valor_aprovado||0);
      return '<tr><td>Produto '+esc(p.numero_produto||'?')+(p.descricao?' — '+esc(String(p.descricao).substring(0,60)):'')+'</td>'
        +'<td>'+esc(sitAnt[p.situacao_anterior]||p.situacao_anterior||'—')+(pago>0?'':' → cancelado')+'</td>'
        +'<td class="n">'+fmtBRL(p.valor_brl||0)+'</td><td class="n">'+(pago>0?fmtBRL(pago):'—')+'</td><td class="n">'+fmtBRL(p.valor_nao_executado||0)+'</td></tr>';
    }).join('');
    var docsH=docs.length?docs.map(function(d,i){
      var atual=i===docs.length-1;
      return '<div class="pdf-card'+(atual?'':' apagado')+'"><div class="pdf-card-icon en">'+ctIc('doc')+'</div>'
        +'<div style="min-width:0"><div class="pdf-card-nome" title="'+esc(d.nome)+'">'+esc(d.nome)+(atual?'':' (versão anterior)')+'</div>'
        +'<div class="pdf-card-meta">Anexado em '+fmtData(d.criado_em)+(d.autor?' por '+esc(d.autor.nome_completo):'')
        +' · <span class="ct-sha" title="SHA-256 '+esc(d.sha256)+'">SHA-256 '+esc(d.sha256.substring(0,8))+'…'+esc(d.sha256.slice(-4))+'</span></div></div>'
        +'<div class="pdf-card-btns"><a href="#" class="ct-btn ic" data-arquivo="'+esc(urlDocsContrato(d.caminho))+'" title="Abrir" aria-label="Abrir '+esc(d.nome)+'">'+ctIc('olho','p')+'</a></div></div>';
    }).join(''):'<div class="pdf-card falta"><div class="pdf-card-icon vazio">'+ctIc('doc')+'</div>'
      +'<div style="min-width:0"><div class="pdf-card-nome">Termo de encerramento / distrato não anexado</div><div class="pdf-card-meta">PDF assinado pelas partes · fica guardado e não pode ser apagado</div></div>'
      +(podeAnexarTermo()?'':'<span></span>')+'</div>';
    var botao=podeAnexarTermo()
      ?'<label class="ct-btn '+(docs.length?'':'pri ')+'peq" tabindex="0" style="cursor:pointer">'+ctIc('upload','p')+(docs.length?'Anexar nova versão':'Anexar PDF')
        +'<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="anexarTermo(\''+e.id+'\',\''+c.id+'\',this)"></label>':'';
    var dist=e.forma&&e.forma!=='concluido';
    return '<div class="ct-enc'+(e.status==='revertido'?' revertido':'')+'">'
      +'<div class="ct-enc-h">'+(dist?'<span class="ct-pill ct-p-se">'+ctIc('x','p')+'Rescindido</span><b>Rescisão por distrato'+(e.forma==='distrato_sem_indenizacao'?' (sem indenização)':'')+'</b>'
        :'<span class="ct-pill ct-p-ne">'+ctIc('check','p')+'Encerrado</span><b>Encerramento com saldo não executado</b>')
      +'<small>'+fmtData(e.criado_em)+(pedDoEnc(e)?' · pedido por '+esc(pedDoEnc(e).solicitante?pedDoEnc(e).solicitante.nome_completo:'—')+' · aprovado por '+esc(e.autorizou?e.autorizou.nome_completo:'—')+' (com senha)'
        :(e.autorizou?(dist?' · regularizado por '+esc(e.autorizou.nome_completo)+' (fora do pedido, com o Termo de Distrato)':' · registrado por '+esc(e.autorizou.nome_completo)+' (antes da aprovação obrigatória)'):''))+(e.status==='revertido'?' · liberação estornada':'')+'</small></div>'
      +'<div class="ct-enc-mot"><strong>Justificativa:</strong> '+esc(e.motivo||'')+'</div>'
      +(linhas?'<div class="ct-enc-tw"><table class="ct-enc-tb"><thead><tr><th>Produto</th><th>Situação anterior</th><th class="n">Valor</th><th class="n">Pago</th><th class="n">Não executado</th></tr></thead><tbody>'+linhas+'</tbody></table></div>':'')
      +'<div class="ct-enc-tot"><span>Devolvido à atividade'+(e.atividades?' '+esc(e.atividades.codigo):'')+' <small>(R$ ÷ cotação do dia)</small></span>'
      +'<b>'+fmtBRL(e.valor_liberado_brl||0)+(e.valor_liberado_usd!=null?' · US$ '+Number(e.valor_liberado_usd).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'')+'</b></div>'
      +blocoIndenizacao(c,e)
      +'<div class="ct-enc-dh"><span class="ct-eyebrow" style="margin:0">'+(dist?'Termo de distrato':'Termo de encerramento')+'</span>'+botao+'</div>'
      +'<div class="ct-enc-docs">'+docsH+'</div>'
      +'</div>';
  }).join('');
}

// Indenização do distrato (lançamento a pagar no Financeiro) e a conta do contrato:
// valor = pago (produtos) + indenização + devolvido à atividade (mesma conta de vw_contrato_rescisoes)
function usdFmt(v){return Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});}
function blocoIndenizacao(c,e){
  var ind=parseFloat(e.indenizacao_brl||0);
  if(!(ind>0))return '';
  var l=e.lanc,sit;
  if(!e.indenizacao_lancamento_id)sit='<span class="ct-pill ct-p-er">Sem lançamento</span>';
  else if(!l)sit='<span class="ct-pill ct-p-ne">Lançada no Financeiro</span>';
  else if(l.situacao==='pago')sit='<span class="ct-pill ct-p-ok">'+ctIc('check','p')+'Paga'+(l.dt_pagamento?' em '+fmtData(l.dt_pagamento):'')+'</span>'
    +(l.valor_usd_unesco!=null?' <small>US$ '+usdFmt(l.valor_usd_unesco)+' (câmbio UNESCO)</small>':'');
  else if(l.situacao==='cancelado')sit='<span class="ct-pill ct-p-er">Lançamento cancelado</span>';
  else sit='<span class="ct-pill ct-p-al">'+ctIc('relogio','p')+'A pagar no Financeiro</span>';
  var h='<div class="ct-enc-ind"><span>Indenização ao contratado <small>(Termo de Distrato · paga pela UNESCO, não volta à atividade)</small></span>'
    +'<b>'+fmtBRL(ind)+'</b><span class="ct-enc-ind-sit">'+sit+'</span></div>';
  if(e.status==='ativo'){
    var pagoInd=l&&l.situacao==='pago'?ind:0;
    var pago=parseFloat(c.valor_utilizado_brl||0)-pagoInd;
    var lib=parseFloat(e.valor_liberado_brl||0),tot=parseFloat(c.valor_total_brl||0);
    var dif=Math.round((tot-pago-ind-lib)*100)/100;
    h+='<div class="ct-enc-conta'+(Math.abs(dif)>0.01?' erro':'')+'">'
      +'<span>Valor do contrato <b>'+fmtBRL(tot)+'</b></span><span>= pago <b>'+fmtBRL(pago)+'</b></span>'
      +'<span>+ indenização <b>'+fmtBRL(ind)+'</b></span><span>+ devolvido <b>'+fmtBRL(lib)+'</b></span>'
      +(Math.abs(dif)>0.01?'<span class="ct-enc-conta-dif">'+ctIc('alerta','p')+'Não fecha: diferença de '+fmtBRL(dif)+'</span>':'<span class="ct-enc-conta-ok">'+ctIc('check','p')+'Confere</span>')
      +'</div>';
  }
  return h;
}

// ── PEDIDO DE ENCERRAMENTO: aguardando o responsável, devolvido ou cancelado ──
function pedAberto(cid){return (pedPorContrato[cid]||[]).find(function(p){return p.status==='aguardando';})||null;}
function pedDoEnc(e){var l=pedPorContrato[e.contrato_id]||[];return l.find(function(p){return p.encerramento_id===e.id;})||null;}
var podePedirEncerramento=function(){return ['super_admin','coordenacao','financeiro'].indexOf(appState.perfil)>=0;};
function tabelaProdsPedido(prods){
  if(!prods||!prods.length)return '';
  return '<div class="ct-enc-tw"><table class="ct-enc-tb"><thead><tr><th>Produto</th><th>Situação</th><th class="n">Valor</th><th class="n">Pago</th><th class="n">Volta à atividade</th></tr></thead><tbody>'
    +prods.map(function(p){var pago=parseFloat(p.valor_aprovado||0);
      return '<tr><td>Produto '+esc(p.numero_produto||'?')+(p.descricao?' — '+esc(String(p.descricao).substring(0,60)):'')+'</td>'
        +'<td>'+pillProd(p.situacao_anterior)+(pago>0?'':' → cancelado')+'</td>'
        +'<td class="n">'+fmtBRL(p.valor_brl||0)+'</td><td class="n">'+(pago>0?fmtBRL(pago):'—')+'</td><td class="n">'+fmtBRL(p.valor_nao_executado||0)+'</td></tr>';}).join('')
    +'</tbody></table></div>';
}
function ehDistrato(p){return !!(p&&p.forma&&p.forma!=='concluido');}
// não executado − indenização = volta à atividade (o banco grava assim no pedido)
function linhasValorPedido(p,c,sufixo){
  var ind=parseFloat(p.indenizacao_brl||0),h='';
  if(ind>0){
    var ne=p.valor_nao_executado_brl!=null?parseFloat(p.valor_nao_executado_brl):parseFloat(p.valor_liberado_brl||0)+ind;
    h+='<div class="ct-enc-ind"><span>Não executado (produtos cancelados)</span><b>'+fmtBRL(ne)+'</b></div>'
      +'<div class="ct-enc-ind"><span>− Indenização ao contratado <small>(Termo de Distrato · vai a pagar no Financeiro)</small></span><b>'+fmtBRL(ind)+'</b></div>';
  }
  return h+'<div class="ct-enc-tot"><span>Volta para a atividade'+(c&&c.atividades?' '+esc(c.atividades.codigo):'')+(sufixo||'')+'</span><b>'+fmtBRL(p.valor_liberado_brl||0)+'</b></div>';
}
function blocoPedidoEncerramento(c){
  var lista=pedPorContrato[c.id]||[];
  var aberto=pedAberto(c.id);
  var ult=lista.length?lista[lista.length-1]:null;
  var h='';
  if(aberto){
    var p=aberto,eu=p.solicitado_por===appState.usuario.id;
    h+='<div class="ct-enc ct-encp">'
      +'<div class="ct-enc-h"><span class="ct-pill ct-p-se">'+ctIc('relogio','p')+'Aguardando o responsável</span><b>'+(ehDistrato(p)?'Pedido de rescisão: '+esc(FORMA_ENC[p.forma]):'Pedido de encerramento com saldo não executado')+'</b>'
      +'<small>'+fmtData(p.criado_em)+' · pedido por '+esc(p.solicitante?p.solicitante.nome_completo:'—')+'</small></div>'
      +'<div class="ct-enc-mot"><strong>Justificativa:</strong> '+esc(p.motivo||'')+'</div>'
      +tabelaProdsPedido(p.produtos)
      +linhasValorPedido(p,c,' se aprovado')
      +'<div class="ct-encp-ac"><span>Aprovam o responsável ou o substituto da atividade, com a senha de login. Nada muda no contrato até a aprovação.</span>'
      +((eu||appState.perfil==='super_admin')?'<button type="button" class="ct-btn peq" onclick="abrirEncp(\''+p.id+'\',\'cancelar\')">'+ctIc('x','p')+'Cancelar pedido</button>':'')
      +(pedPodeDecidir[p.id]?'<button type="button" class="ct-btn pri peq" onclick="abrirEncp(\''+p.id+'\',\'decidir\')">'+ctIc('check','p')+'Analisar e decidir</button>':'')
      +'</div></div>';
  } else if(ult&&ult.status==='devolvido'&&!(encPorContrato[c.id]||[]).length){
    h+='<div class="ct-enc ct-encp devolvido">'
      +'<div class="ct-enc-h"><span class="ct-pill ct-p-er">'+ctIc('x','p')+'Devolvido</span><b>Pedido de encerramento devolvido</b>'
      +'<small>'+fmtData(ult.decidido_em)+' · por '+esc(ult.decisor?ult.decisor.nome_completo:'—')+'</small></div>'
      +'<div class="ct-enc-mot"><strong>Parecer:</strong> '+esc(ult.parecer||'')+'</div>'
      +'<div class="ct-enc-mot" style="color:var(--txt-2)"><strong>Pedido:</strong> '+esc(ult.motivo||'')+' · '+fmtBRL(ult.valor_liberado_brl||0)+'</div>'
      +'</div>';
  }
  if(!aberto&&podePedirEncerramento()&&['vigente','suspenso'].indexOf(c.status)>=0){
    h+='<div class="ct-encp-novo"><span class="ct-encp-novo-ic">'+ctIc('alerta')+'</span>'
      +'<div class="ct-encp-novo-tx"><b>Contrato não será cumprido até o fim?</b><span>Peça o encerramento: os produtos em aberto são cancelados e o que não foi executado volta para a atividade depois da aprovação do responsável.</span></div>'
      +'<button type="button" class="ct-btn perigo" onclick="pedirEncerramento(\''+c.id+'\')">'+ctIc('alerta','p')+(ult&&ult.status==='devolvido'?'Fazer novo pedido de encerramento':'Pedir encerramento')+'</button></div>';
  }
  return h;
}
window.pedirEncerramento=async function(cid){
  var c=todosContratos.find(function(x){return x.id===cid;}); if(!c)return;
  var prods=await carregarProdutos(cid);
  var afetados=prods.filter(function(p){return ['pendente','em_analise','entrega_parcial','devolvido'].includes(p.situacao);});
  if(!afetados.length){toast('Este contrato não tem produto em aberto. Contrato com tudo pago é encerrado sozinho pelo sistema; sem saldo a devolver, encerre pela edição do contrato.','info',9000);return;}
  contratoEditando=c;
  abrirModalEncerramento(null,afetados);
};

var encpAtual=null;
window.abrirEncp=async function(pid,modo){
  var p=null;Object.keys(pedPorContrato).some(function(k){p=pedPorContrato[k].find(function(x){return x.id===pid;});return !!p;});
  if(!p)return;
  var c=todosContratos.find(function(x){return x.id===p.contrato_id;});
  encpAtual={p:p,modo:modo,hash:null};
  document.getElementById('ep-sub').textContent='Contrato '+(c?c.numero:'')+(c&&c.fornecedores?' · '+c.fornecedores.nome:'');
  var body=document.getElementById('ep-body'),foot=document.getElementById('ep-footer');
  if(modo==='cancelar'){
    document.getElementById('ep-titulo').innerHTML=ctIc('x')+'Cancelar o pedido de encerramento';
    body.innerHTML='<p class="ct-enc-intro">O pedido sai da fila do responsável e o contrato segue como está.</p>'
      +'<div class="form-group"><label class="form-label" for="ep-motivo">Motivo <span class="obrig">*</span></label><textarea class="form-control" id="ep-motivo" rows="2"></textarea></div>'
      +'<div class="ct-encp-erro" id="ep-erro" role="alert"></div>';
    foot.innerHTML='<button type="button" class="ct-btn" onclick="fecharEncp()">Voltar</button><button type="button" class="ct-btn perigo" id="ep-ok" onclick="cancelarEncp()">Cancelar pedido</button>';
    ctAbrir('modal-encp');return;
  }
  document.getElementById('ep-titulo').innerHTML=ctIc('check')+(ehDistrato(p)?'Aprovar a rescisão (distrato) do contrato':'Aprovar o encerramento do contrato');
  body.innerHTML='<p class="ct-enc-intro">Pedido por <b>'+esc(p.solicitante?p.solicitante.nome_completo:'—')+'</b> em '+fmtData(p.criado_em)+'. Ao aprovar, o contrato é <b>'+(ehDistrato(p)?'rescindido (distrato)':'encerrado')+'</b>, os produtos abaixo são cancelados'+(parseFloat(p.indenizacao_brl||0)>0?', a indenização vai a pagar no Financeiro':'')+' e o valor volta para a atividade'+(c&&c.atividades?' '+esc(c.atividades.codigo):'')+'.</p>'
    +'<div class="ct-enc-mot"><strong>Justificativa:</strong> '+esc(p.motivo||'')+'</div>'
    +tabelaProdsPedido(p.produtos)
    +(parseFloat(p.indenizacao_brl||0)>0?linhasValorPedido(p,c,' (R$ ÷ cotação do dia)'):'<div class="ct-lib"><span>Volta para a atividade (R$ ÷ cotação do dia)</span><b>'+fmtBRL(p.valor_liberado_brl||0)+'</b></div>')
    +(p.termo_nome?'<p class="ct-enc-intro">'+(ehDistrato(p)?'Termo de distrato':'Termo de encerramento')+' anexado ao pedido (confira o valor da indenização nele): <b>'+esc(p.termo_nome)+'</b></p>':'<p class="ct-enc-intro">Sem termo anexado: depois da aprovação o sistema cria a tarefa de anexar o termo.</p>')
    +'<div class="form-group"><label class="form-label" for="ep-motivo">Parecer <span class="op">obrigatório para devolver</span></label><textarea class="form-control" id="ep-motivo" rows="2" placeholder="Ex.: De acordo. / Falta o distrato assinado."></textarea></div>'
    +'<div class="form-group"><label class="form-label" for="ep-senha">Sua senha de login <span class="obrig">*</span></label><input type="password" class="form-control" id="ep-senha" autocomplete="current-password"></div>'
    +'<div class="ct-encp-erro" id="ep-erro" role="alert"></div>';
  foot.innerHTML='<button type="button" class="ct-btn" onclick="fecharEncp()">Fechar</button>'
    +'<button type="button" class="ct-btn" id="ep-dev" onclick="decidirEncp(\'devolver\')">'+ctIc('x','p')+'Devolver ao solicitante</button>'
    +'<button type="button" class="ct-btn pri" id="ep-ok" onclick="decidirEncp(\'aprovar\')">'+ctIc('check','p')+(ehDistrato(p)?'Aprovar rescisão':'Aprovar encerramento')+'</button>';
  ctAbrir('modal-encp');
  var r=await db.rpc('fn_encp_hash',{p_pedido:p.id});
  if(r.error||!r.data){document.getElementById('ep-erro').textContent='Não foi possível conferir o pedido: '+((r.error&&r.error.message)||'sem acesso');return;}
  encpAtual.hash=r.data;
};
window.fecharEncp=function(){ctFechar('modal-encp');encpAtual=null;};
var ENCP_ERRO={SENHA_INVALIDA:'Senha incorreta.',SENHA_BLOQUEADA:'Assinatura bloqueada por excesso de tentativas. Tente de novo mais tarde.'};
function msgEncp(m){m=String(m||'');return ENCP_ERRO[m]||m.replace(/^[A-Z_]+:\s*/,'');}
window.decidirEncp=async function(decisao){
  var E=encpAtual; if(!E)return;
  var erro=function(t){document.getElementById('ep-erro').textContent=t;};
  var motivo=(document.getElementById('ep-motivo').value||'').trim();
  var senha=document.getElementById('ep-senha').value;
  if(!E.hash){erro('Aguarde a conferência do pedido.');return;}
  if(decisao==='devolver'&&motivo.length<10){erro('Escreva o parecer para devolver (mínimo 10 caracteres).');return;}
  if(!senha){erro('Digite sua senha.');return;}
  var b=document.getElementById(decisao==='aprovar'?'ep-ok':'ep-dev'),txt=b.innerHTML;b.disabled=true;b.textContent='Conferindo…';
  try{
    var sess=(await db.auth.getSession()).data.session;
    var r=await fetch(SUPABASE_URL+'/functions/v1/assinar-remanejamento',{method:'POST',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+(sess?sess.access_token:''),apikey:SUPABASE_ANON_KEY},
      body:JSON.stringify({acao:'decidir_encerramento',pedido_id:E.p.id,decisao:decisao,motivo:motivo||null,hash:E.hash,senha:senha})});
    var j=await r.json().catch(function(){return {};});
    if(!r.ok||!j.ok){
      document.getElementById('ep-senha').value='';
      erro(msgEncp(j.erro||('Falha ('+r.status+')'))+(j.bloqueado_ate?' Liberada às '+new Date(j.bloqueado_ate).toLocaleTimeString('pt-BR',{timeStyle:'short'})+'.':''));
      b.disabled=false;b.innerHTML=txt;return;
    }
    var cid=E.p.contrato_id;
    fecharEncp();
    toast(decisao==='aprovar'
      ?(ehDistrato(E.p)?'Rescisão aprovada: contrato rescindido, '+fmtBRL(E.p.valor_liberado_brl||0)+' devolvido(s) à atividade'+(parseFloat(E.p.indenizacao_brl||0)>0?' e indenização de '+fmtBRL(E.p.indenizacao_brl)+' lançada a pagar no Financeiro.':'.')
        :'Encerramento aprovado: contrato encerrado e '+fmtBRL(E.p.valor_liberado_brl||0)+' devolvido(s) à atividade.')
      :'Pedido devolvido a quem pediu.','success',9000);
    await atualizarContrato(cid);
  }catch(e){erro('Erro: '+(e.message||e));b.disabled=false;b.innerHTML=txt;}
};
window.cancelarEncp=async function(){
  var E=encpAtual; if(!E)return;
  var motivo=(document.getElementById('ep-motivo').value||'').trim();
  if(motivo.length<5){document.getElementById('ep-erro').textContent='Informe o motivo.';return;}
  var r=await db.rpc('fn_encp_cancelar',{p_pedido:E.p.id,p_motivo:motivo});
  if(r.error){document.getElementById('ep-erro').textContent=msgEncp(r.error.message);return;}
  var cid=E.p.contrato_id;fecharEncp();toast('Pedido de encerramento cancelado.','success');
  await atualizarContrato(cid);
};
// relê o contrato, os encerramentos/pedidos e redesenha a linha
async function atualizarContrato(cid){
  var r=await db.from('contratos').select('*,fornecedores(id,nome,tipo),atividades(id,codigo,nome_pt),tdrs(id,numero)').eq('id',cid).single();
  if(r.data){var i=todosContratos.findIndex(function(x){return x.id===cid;});if(i>=0)todosContratos[i]=r.data;}
  await carregarEncerramentos();
  await carregarProdutos(cid);
  renderStats();filtrar();
}

async function sha256Hex(buf){
  var h=await crypto.subtle.digest('SHA-256',buf);
  return Array.from(new Uint8Array(h)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
}
// envia o PDF para contratos-docs/encerramentos/<contrato>/… e registra pela RPC (que também conclui a tarefa de lembrete)
async function enviarTermo(encId,contratoId,file){
  if(!file)return false;
  if(!/\.pdf$/i.test(file.name)&&file.type!=='application/pdf'){toast('O termo de encerramento deve ser PDF.','error');return false;}
  if(file.size>20*1024*1024){toast('PDF acima de 20 MB.','error');return false;}
  var sha=await sha256Hex(await file.arrayBuffer());
  var caminho='encerramentos/'+contratoId+'/'+Date.now()+'-'+sha.substring(0,12)+'.pdf';
  var up=await db.storage.from('contratos-docs').upload(caminho,file,{contentType:'application/pdf',upsert:false});
  if(up.error){toast('Erro ao enviar o PDF: '+up.error.message,'error');return false;}
  var r=await db.rpc('fn_encerramento_anexar_documento',{p_encerramento_id:encId,p_caminho:caminho,p_nome:file.name,p_sha256:sha,p_tamanho:file.size});
  if(r.error){toast((r.error.message||'').replace(/^ENCERRAMENTO_DOC:\s*/,''),'error');return false;}
  return true;
}
window.anexarTermo=async function(encId,contratoId,input){
  var file=input.files&&input.files[0];input.value='';
  if(!file)return;
  toast('Enviando o termo de encerramento…','info');
  if(await enviarTermo(encId,contratoId,file)){
    toast('Termo anexado. A tarefa de lembrete foi concluída.','success',6000);
    await carregarEncerramentos();
    var c=todosContratos.find(function(x){return x.id===contratoId;});
    var inner=document.getElementById('inner-'+contratoId);
    if(inner&&c)inner.innerHTML=buildDet(c);
  }
};

// ── ENCERRAMENTO COM SALDO NÃO EXECUTADO ─────────────────────
var dadosEncerramentoPendente=null,produtosEncerramentoPendente=null;

function calcNaoExecutado(p){
  return Math.max(0,parseFloat(p.valor_brl||0)-parseFloat(p.valor_aprovado||0));
}

window.abrirModalEncerramento=function(dados,afetados){
  dadosEncerramentoPendente=dados;
  produtosEncerramentoPendente=afetados;
  document.getElementById('me-sub').textContent='Contrato '+contratoEditando.numero+(contratoEditando.fornecedores?' · '+contratoEditando.fornecedores.nome:'');
  var atv=atividades.find(function(a){return a.id===(dados?dados.atividade_id:contratoEditando.atividade_id);});

  var linhas=afetados.map(function(p,i){
    var naoExec=calcNaoExecutado(p);
    return '<label class="ct-enc-it"><input type="checkbox" class="chk-prod-enc" data-idx="'+i+'" checked onchange="recalcLiberado()">'
      +'<span><b>Produto '+esc(p.numero_produto||'?')+' — '+esc((p.descricao||'').substring(0,70))+'</b><br>'+pillProd(p.situacao)+'</span>'
      +'<b class="mono" title="Não executado">'+fmtBRL(naoExec)+'</b></label>';
  }).join('');

  var podeDist=podeAnexarTermo();
  var forma=function(v,t,d){return '<label class="ct-forma'+(v!=='concluido'&&!podeDist?' off':'')+'"><input type="radio" name="me-forma" value="'+v+'"'+(v==='concluido'?' checked':'')
    +(v!=='concluido'&&!podeDist?' disabled':'')+' onchange="mudarFormaEnc()"><span><b>'+t+'</b><small>'+d+'</small></span></label>';};
  document.getElementById('me-body').innerHTML=
    '<fieldset class="ct-formas"><legend class="form-label">Como o contrato termina <span class="obrig">*</span></legend>'
    +forma('concluido','Encerramento','Os produtos em aberto são cancelados e todo o não executado volta para a atividade. O contrato fica "Encerrado".')
    +forma('distrato','Distrato com indenização','Rescisão com Termo de Distrato: a UNESCO paga uma indenização ao contratado, que é descontada do que volta à atividade e vai a pagar no Financeiro. O contrato fica "Rescindido".')
    +forma('distrato_sem_indenizacao','Distrato sem indenização','Rescisão com Termo de Distrato, sem valor a pagar ao contratado. O contrato fica "Rescindido".')
    +(podeDist?'':'<div class="ct-contador">O distrato exige anexar o Termo de Distrato, o que só a coordenação ou o super_admin fazem.</div>')
    +'</fieldset>'
    +'<p class="ct-enc-intro"><strong>'+afetados.length+' produto(s)</strong> ainda não foram entregues ou aprovados. O pedido vai para o <strong>responsável da atividade</strong> (ou o substituto), que aprova com a senha de login. Só então o contrato é encerrado, os produtos marcados são cancelados e o que não foi executado volta para o saldo da atividade. Desmarque os que <u>não</u> devem ser cancelados.</p>'
    +'<div>'+linhas+'</div>'
    +'<div class="form-group" id="me-ind-g" hidden><label class="form-label" for="me-ind">Indenização ao contratado (R$) <span class="obrig">*</span></label>'
    +'<input class="form-control" id="me-ind" type="number" min="0" step="0.01" inputmode="decimal" oninput="recalcLiberado()" placeholder="0,00">'
    +'<div class="ct-contador">Valor de "Total Termination Indemnity Payable" do Termo de Distrato (calculadora da UNESCO). Sai do não executado e vai a pagar no Financeiro, pago com o câmbio da UNESCO.</div></div>'
    +'<div class="ct-enc-ind" id="me-ne-l" hidden><span>Não executado (produtos marcados)</span><b id="me-ne"></b></div>'
    +'<div class="ct-enc-ind" id="me-ind-l" hidden><span>− Indenização ao contratado</span><b id="me-ind-v"></b></div>'
    +'<div class="ct-lib"><span>Volta para a atividade'+(atv?' '+esc(atv.codigo):'')+'</span><b id="me-valor-liberado"></b></div>'
    +'<div class="form-group"><label class="form-label" for="me-motivo">Justificativa do encerramento <span class="obrig">*</span></label>'
    +'<textarea class="form-control" id="me-motivo" rows="3" oninput="contarMotivo()" placeholder="Ex.: Fornecedor não entregou os produtos 03, 04 e 05 no prazo contratual (encerrado em DD/MM/AAAA). Saldo remanescente devolvido para nova contratação."></textarea>'
    +'<div class="ct-contador" id="me-contador"></div></div>'
    +(podeAnexarTermo()?'<div class="form-group"><label class="form-label" for="me-termo" id="me-termo-l">Termo de encerramento / distrato (PDF) <span class="op">opcional agora</span></label>'
    +'<input type="file" class="form-control" id="me-termo" accept="application/pdf,.pdf">'
    +'<div class="ct-contador" id="me-termo-d">Se ainda não estiver assinado, envie o pedido assim mesmo: depois da aprovação o sistema cria a tarefa de anexar o termo.</div></div>':'');

  recalcLiberado();contarMotivo();
  ctAbrir('modal-encerramento');
};

window.contarMotivo=function(){
  var n=(document.getElementById('me-motivo').value||'').trim().length;
  var el=document.getElementById('me-contador');
  if(el){el.textContent=n+' caractere'+(n!==1?'s':'')+' · mínimo 20 · fica no histórico do contrato';el.classList.toggle('curto',n<20);}
};

function formaEnc(){var r=document.querySelector('input[name="me-forma"]:checked');return r?r.value:'concluido';}
window.mudarFormaEnc=function(){
  var f=formaEnc(),dist=f!=='concluido';
  document.getElementById('me-ind-g').hidden=f!=='distrato';
  var l=document.getElementById('me-termo-l'),d=document.getElementById('me-termo-d');
  if(l)l.innerHTML=dist?'Termo de Distrato assinado (PDF) <span class="obrig">*</span>':'Termo de encerramento / distrato (PDF) <span class="op">opcional agora</span>';
  if(d)d.textContent=dist?'Obrigatório no distrato: o responsável confere o valor da indenização no termo antes de aprovar.':'Se ainda não estiver assinado, envie o pedido assim mesmo: depois da aprovação o sistema cria a tarefa de anexar o termo.';
  recalcLiberado();
};
window.recalcLiberado=function(){
  var total=0;
  document.querySelectorAll('.chk-prod-enc').forEach(function(chk){
    if(chk.checked){
      var p=produtosEncerramentoPendente[parseInt(chk.dataset.idx)];
      total+=calcNaoExecutado(p);
    }
  });
  total=Math.round(total*100)/100;
  var ind=formaEnc()==='distrato'?Math.round((parseFloat((document.getElementById('me-ind')||{}).value)||0)*100)/100:0;
  var com=ind>0;
  ['me-ne-l','me-ind-l'].forEach(function(id){var x=document.getElementById(id);if(x)x.hidden=!com;});
  if(com){document.getElementById('me-ne').textContent=fmtBRL(total);document.getElementById('me-ind-v').textContent=fmtBRL(ind);}
  var lib=total-ind;
  var el=document.getElementById('me-valor-liberado');
  if(el){el.textContent=fmtBRL(lib);el.classList.toggle('neg',lib<0);}
  var b=document.getElementById('me-btn');
  if(b)b.textContent='Enviar para aprovação ('+fmtBRL(lib)+')';
};

window.fecharModalEncerramento=function(){
  ctFechar('modal-encerramento');
  // aberto pelo botão "Pedir encerramento" (fora da edição): solta o contrato
  var mc=document.getElementById('modal-contrato');
  if(mc&&!mc.classList.contains('aberto'))contratoEditando=null;
  dadosEncerramentoPendente=null;produtosEncerramentoPendente=null;
};

window.confirmarEncerramento=async function(){
  var motivo=(document.getElementById('me-motivo').value||'').trim();
  if(!motivo||motivo.length<20){toast('Descreva a justificativa do encerramento (mínimo 20 caracteres).','error');return;}

  var selecionados=[];
  document.querySelectorAll('.chk-prod-enc').forEach(function(chk){
    if(chk.checked)selecionados.push(produtosEncerramentoPendente[parseInt(chk.dataset.idx)]);
  });
  var dados=dadosEncerramentoPendente;
  var contratoId=contratoEditando.id;
  var statusAntes=contratoEditando.status;
  var termo=(document.getElementById('me-termo')||{}).files;termo=termo&&termo[0];
  var forma=formaEnc(),ind=0;
  if(forma!=='concluido'){
    if(!termo){toast('O distrato exige o Termo de Distrato assinado em PDF.','error');return;}
    if(forma==='distrato'){
      ind=Math.round((parseFloat((document.getElementById('me-ind')||{}).value)||0)*100)/100;
      var ne=selecionados.reduce(function(a,p){return a+calcNaoExecutado(p);},0);
      if(!(ind>0)){toast('Informe o valor da indenização do Termo de Distrato (ou escolha "Distrato sem indenização").','error');return;}
      if(ind>ne+0.005){toast('A indenização ('+fmtBRL(ind)+') é maior que o não executado dos produtos marcados ('+fmtBRL(ne)+').','error');return;}
    }
  }
  var b=document.getElementById('me-btn');if(b){b.disabled=true;}

  try{
    // veio da edição do contrato: grava os outros campos sem mudar a situação (quem encerra é a aprovação)
    if(dados){
      dados=Object.assign({},dados,{status:statusAntes});
      await executarSalvarContrato(dados);
    }
    var pTermo=null;
    if(termo){
      if(!/\.pdf$/i.test(termo.name)&&termo.type!=='application/pdf')throw new Error('O termo de encerramento deve ser PDF.');
      if(termo.size>20*1024*1024)throw new Error('PDF acima de 20 MB.');
      var sha=await sha256Hex(await termo.arrayBuffer());
      var caminho='encerramentos/'+contratoId+'/'+Date.now()+'-'+sha.substring(0,12)+'.pdf';
      var up=await db.storage.from('contratos-docs').upload(caminho,termo,{contentType:'application/pdf',upsert:false});
      if(up.error)throw new Error('Erro ao enviar o PDF: '+up.error.message);
      pTermo={caminho:caminho,nome:termo.name,sha256:sha,tamanho:termo.size};
    }
    var r=await db.rpc('fn_encp_pedir',{p_contrato:contratoId,p_produtos:selecionados.map(function(p){return p.id;}),p_motivo:motivo,p_termo:pTermo,p_forma:forma,p_indenizacao:ind});
    if(r.error)throw new Error(msgEncp(r.error.message));
    // e-mail da tarefa para quem aprova (o sino já foi pelo banco)
    try{
      var sess=(await db.auth.getSession()).data.session;
      await fetch(SUPABASE_URL+'/functions/v1/enviar-email-tarefa',{method:'POST',
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+(sess?sess.access_token:''),apikey:SUPABASE_ANON_KEY},
        body:JSON.stringify({tarefa_id:r.data.tarefa_id,evento:'atribuicao',autor_id:appState.usuario.id})});
    }catch(e){console.error('e-mail do pedido:',e);}
    toast('Pedido enviado ao responsável da atividade. O contrato será '+(forma==='concluido'?'encerrado':'rescindido')+' e '+fmtBRL(r.data.valor_liberado_brl||0)+' voltará à atividade quando ele aprovar'+(ind>0?' (indenização de '+fmtBRL(ind)+' a pagar no Financeiro)':'')+'.','success',9000);
    fecharModalEncerramento();
    if(contratoEditando&&!dados)contratoEditando=null;
    expandidos[contratoId]=true;
    await atualizarContrato(contratoId);
  }catch(e){
    toast((e.message||String(e)),'error',9000);
  }finally{if(b)b.disabled=false;}
};

// ── ESTADO PRODUTOS / ENTREGAS ────────────────────────────────
var produtosPorContrato={};
var entregasPorContrato={};
var detTabAtiva={};
var contratoModalProdId=null;

async function carregarProdutos(contratoId){
  var r=await db.from('contratos_produtos').select('*').eq('contrato_id',contratoId).order('numero_produto',{ascending:true});
  produtosPorContrato[contratoId]=r.data||[];
  return produtosPorContrato[contratoId];
}

window.mudarDetTab=async function(contratoId,tab){
  detTabAtiva[contratoId]=tab;
  if(tab==='prods'&&!produtosPorContrato[contratoId])await carregarProdutos(contratoId);
  if(tab==='entregas'){
    if(!produtosPorContrato[contratoId])await carregarProdutos(contratoId);
    await carregarEntregas(contratoId);
  }
  var c=todosContratos.find(function(x){return x.id===contratoId;});
  var inner=document.getElementById('inner-'+contratoId);
  if(inner&&c)inner.innerHTML=buildDet(c);
};

async function recarregarDet(contratoId){
  await carregarProdutos(contratoId);
  if(entregasPorContrato[contratoId]!==undefined)await carregarEntregas(contratoId);
  var c=todosContratos.find(function(x){return x.id===contratoId;});
  var inner=document.getElementById('inner-'+contratoId);
  if(inner&&c)inner.innerHTML=buildDet(c);
}

async function carregarEntregas(contratoId){
  var prods=produtosPorContrato[contratoId]||[];
  if(!prods.length){entregasPorContrato[contratoId]=[];return [];}
  var ids=prods.map(function(p){return p.id;});
  var r=await db.from('contratos_produtos_entregas')
    .select('*,criado_por_u:usuarios!contratos_produtos_entregas_criado_por_fkey(nome_completo),despachado_por_u:usuarios!contratos_produtos_entregas_despachado_por_fkey(nome_completo),lancamento:execucao_financeira!contratos_produtos_entregas_lancamento_id_fkey(id,situacao,valor_brl,dt_pagamento,pago_por_u:usuarios!execucao_financeira_pago_por_fkey(nome_completo)),documentos:entrega_documentos(*)')
    .in('produto_id',ids)
    .order('criado_em',{ascending:true});
  if(r.error){console.error('[carregarEntregas]',r.error);entregasPorContrato[contratoId]=[];return [];}
  entregasPorContrato[contratoId]=r.data||[];
  return entregasPorContrato[contratoId];
}

function buildTabEntregas(c){
  if(!entregasPorContrato[c.id]){
    setTimeout(async function(){
      if(!produtosPorContrato[c.id])await carregarProdutos(c.id);
      await carregarEntregas(c.id);
      var inner=document.getElementById('inner-'+c.id);
      if(inner)inner.innerHTML=buildDet(c);
    },0);
    return '<div class="ct-vazio" role="status">Carregando entregas…</div>';
  }
  var prods=produtosPorContrato[c.id]||[];
  var entregas=entregasPorContrato[c.id]||[];

  if(!prods.length)return '<div class="ent-vazia">Nenhum produto cadastrado.</div>';

  var h='<div class="ct-prods-hd"><div>'+
    (entregas.length?'<strong>'+entregas.length+'</strong> entrega(s) registrada(s) neste contrato.':'Nenhuma entrega registrada ainda.')+
    '</div></div>';

  prods.forEach(function(p){
    var pe=entregas.filter(function(e){return e.produto_id===p.id;});
    var valorTotalProd=parseFloat(p.valor_brl||0);
    var valorAprovProd=parseFloat(p.valor_aprovado||0);
    var naoExecProd=Math.max(0,valorTotalProd-valorAprovProd);
    var ehParcial=p.situacao==='entrega_parcial'&&valorAprovProd>0&&naoExecProd>0;
    var valorHtml=ehParcial
      ?'<span class="mono">'+fmtBRL(valorAprovProd)+' <span style="color:var(--txt-3)">de '+fmtBRL(valorTotalProd)+'</span></span>'
      :'<span class="mono">'+fmtBRL(valorTotalProd)+'</span>';
    h+='<div class="ent-bloco">';
    h+='<div class="ent-prod-header">'
      +'<span class="ent-num">#'+esc(p.numero_produto)+'</span>'
      +'<span class="ent-prod-title" title="'+escHtml(p.descricao)+'">'+escHtml(p.descricao)+'</span>'
      +valorHtml+pillProd(p.situacao)
      +'</div>';
    if(ehParcial){
      h+='<div class="ent-parcial">Pago parcialmente: <strong>'+fmtBRL(valorAprovProd)+'</strong> aprovado · <strong>'+fmtBRL(naoExecProd)+'</strong> não executado'
        +(p.pct_aprovado!=null?' ('+parseFloat(p.pct_aprovado)+'%)':'')+'</div>';
    }
    if(!pe.length){
      h+='<div class="ent-vazia">Nenhuma entrega registrada.</div>';
    } else {
      pe.forEach(function(e,ei){
        var se=ENT_SIT[e.situacao]||[e.situacao||'—','ct-p-ne'];
        h+='<div class="ent-item">';
        h+='<div class="ent-row">'
          +'<span class="ent-num">Entrega '+(ei+1)+'</span>'
          +(e.dt_entrega?'<span>'+fmtData(e.dt_entrega)+'</span>':'')
          +'<span class="ct-pill '+se[1]+'">'+esc(se[0])+'</span>'
          +(e.pct_entregue&&e.pct_entregue<100?'<span style="color:var(--txt-3)">'+esc(e.pct_entregue)+'%</span>':'')
          +'</div>';
        var temQuem=e.criado_por_u||e.despachado_por_u||(e.lancamento&&e.lancamento.dt_pagamento);
        if(temQuem){
          h+='<div class="ent-quem">';
          if(e.criado_por_u&&e.criado_por_u.nome_completo){
            h+='<div class="ent-quem-item"><span class="ent-quem-lbl">Carregou</span><span>'+escHtml(e.criado_por_u.nome_completo)+'</span></div>';
          }
          if(e.despachado_por_u&&e.despachado_por_u.nome_completo){
            var lblDesp=e.situacao==='devolvida'?'Devolveu':e.situacao==='em_analise'?'Enviou para análise':'Aprovou';
            h+='<div class="ent-quem-item"><span class="ent-quem-lbl">'+lblDesp+'</span><span>'+escHtml(e.despachado_por_u.nome_completo)+'</span>'
              +(e.despacho_data?'<span class="ent-quem-data">em '+fmtData(e.despacho_data)+'</span>':'')
              +'</div>';
          }
          if(e.lancamento&&e.lancamento.dt_pagamento){
            var pagNome=e.lancamento.pago_por_u&&e.lancamento.pago_por_u.nome_completo?e.lancamento.pago_por_u.nome_completo:'';
            h+='<div class="ent-quem-item"><span class="ent-quem-lbl">Pagamento</span>'
              +(pagNome?'<span>'+escHtml(pagNome)+'</span>':'')
              +'<span class="ent-quem-data">em '+fmtData(e.lancamento.dt_pagamento)+'</span></div>';
          }
          h+='</div>';
        }
        var temLinks=e.despacho_numero||e.nota_tecnica_url||(e.documentos&&e.documentos.length);
        if(temLinks){
          h+='<div class="ent-links">';
          if(e.despacho_numero){
            h+='<span class="ent-link ent-link-desp">'+ctIc('despacho','p')+'Despacho '+escHtml(e.despacho_numero)
              +(e.despacho_data?' · '+fmtData(e.despacho_data):'')+'</span>';
          }
          if(e.nota_tecnica_url){
            h+='<a href="#" data-arquivo="'+esc(e.nota_tecnica_url)+'" class="ent-link ent-link-nt">'+ctIc('doc','p')
              +escHtml(e.nota_tecnica_nome||'Nota Técnica')+'</a>';
          }
          if(e.documentos&&e.documentos.length){
            e.documentos.forEach(function(d){
              if(d.arquivo_url){
                h+='<a href="#" data-arquivo="'+esc(d.arquivo_url)+'" class="ent-link">'+ctIc('clipe','p')
                  +escHtml(d.tipo_documento||d.arquivo_nome||'Documento')+'</a>';
              }
            });
          }
          h+='</div>';
        }
        h+='</div>'; // ent-item
      });
    }
    h+='</div>'; // ent-bloco
  });
  return h;
}

window.abrirModalProd=async function(contratoId){
  contratoModalProdId=contratoId;
  var c=todosContratos.find(function(x){return x.id===contratoId;});
  if(!c)return;
  document.getElementById('mp-titulo').textContent='Produtos do contrato '+c.numero;
  document.getElementById('mp-sub').textContent=(c.fornecedores?c.fornecedores.nome:'')+(c.objeto_pt?' · '+c.objeto_pt.substring(0,60):'');
  document.getElementById('mp-footer').innerHTML='<button type="button" class="ct-btn" onclick="fecharModalProd()">Fechar</button><button type="button" class="ct-btn pri" onclick="salvarProdutos()">Salvar produtos</button>';
  var prods=produtosPorContrato[contratoId];
  if(!prods)prods=await carregarProdutos(contratoId);
  var pa=await db.rpc('fn_pode_avaliar_contrato',{p_contrato_id:contratoId});
  podeAvaliarProd=!pa.error&&pa.data===true;
  renderFormProd(c,prods);
  ctAbrir('modal-produtos');
};

var linhasProd=[];
var podeAvaliarProd=false; // fn_pode_avaliar_contrato: responsável/substituto da atividade ou super_admin

function renderFormProd(c,prods){
  linhasProd=prods.length
    ?prods.map(function(p){return{id:p.id,num:p.numero_produto,desc:p.descricao,val:p.valor_brl,venc:p.dt_vencimento||'',entrega:p.dt_entrega||'',sit:p.situacao,obs:p.observacoes||''};})
    :[{id:null,num:1,desc:'',val:'',venc:'',entrega:'',sit:'pendente',obs:''}];
  var total=parseFloat(c.valor_total_brl||0);
  document.getElementById('mp-body').innerHTML=
    '<div class="ct-somas">'
    +'<span>Valor do contrato: <strong class="mono">'+fmtBRL(total)+'</strong></span>'
    +'<span id="mp-soma">Soma dos produtos: <strong class="mono">—</strong></span>'
    +'<span id="mp-diff"></span></div>'
    +'<div id="prod-linhas"></div>'
    +'<button type="button" class="ct-btn" style="margin-top:8px" onclick="addLinhaProd()">'+ctIc('mais','p')+'Adicionar produto</button>';
  renderLinhasProd();
  calcSoma(total);
}

function escHtml(s){return (s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}

function renderLinhasProd(){
  var container=document.getElementById('prod-linhas');
  if(!container)return;
  // registrar entrega é do responsável da atividade (o banco recusa os demais: trg_cp_guarda_situacao).
  // Aprovado/parcial/em conferência vêm da entrega (avaliação + conferência em Produtos Entregues), nunca daqui.
  var SIT0=podeAvaliarProd?['pendente','em_analise','cancelado']:['pendente','cancelado'];
  var SLBL={pendente:'Pendente',em_analise:'Em análise',em_conferencia:'Em conferência',aprovado:'Aprovado',pago:'Pago',cancelado:'Cancelado',devolvido:'Devolvido',entrega_parcial:'Entrega parcial'};

  container.innerHTML=linhasProd.map(function(p,i){
    var isPago    = p.sit==='pago';
    var isAprovado= p.sit==='aprovado'||p.sit==='em_conferencia';
    if(isPago||isAprovado){
      return '<div class="ct-prod-ed travado">'
        +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">'
        +'<span class="ct-cod">Produto '+esc(p.num)+'</span>'
        +(isPago?'<span class="ct-pill ct-p-ok">'+ctIc('cadeado','p')+'Pago · bloqueado para edição</span>':(p.sit==='em_conferencia'?'<span class="ct-pill ct-p-in">'+ctIc('check','p')+'Aprovado tecnicamente · em conferência da coordenação</span>':'<span class="ct-pill ct-p-ok">'+ctIc('check','p')+'Aprovado · aguardando pagamento no Financeiro</span>'))
        +'</div>'
        +'<div class="ct-prod-trav">'
        +'<div class="d">'+escHtml(p.desc)+'</div>'
        +'<div class="mono" style="font-size:13px;font-weight:500">'+fmtBRL(parseFloat(p.val||0))+'</div>'
        +(p.venc?'<div style="font-size:12px;color:var(--txt-3)">Vencimento '+fmtData(p.venc)+'</div>':'<div></div>')
        +'</div></div>';
    }
    var SIT=SIT0.indexOf(p.sit)<0&&SLBL[p.sit]?SIT0.concat([p.sit]):SIT0;
    return '<div class="ct-prod-ed'+(p.sit==='cancelado'?' cancel':'')+'">'
      +'<div class="ct-prod-g1">'
      +'<div><label class="form-label" for="pp-num-'+i+'">Nº</label><input class="form-control" id="pp-num-'+i+'" type="number" min="1" value="'+esc(p.num)+'" oninput="updProd('+i+',\'num\',this.value)" style="font-family:var(--font-mono)"></div>'
      +'<div><label class="form-label" for="pp-desc-'+i+'">Descrição <span class="obrig">*</span></label><input class="form-control" id="pp-desc-'+i+'" type="text" value="'+escHtml(p.desc)+'" placeholder="Ex.: Relatório técnico final" oninput="updProd('+i+',\'desc\',this.value)"></div>'
      +'<div><label class="form-label" for="pp-val-'+i+'">Valor R$ <span class="obrig">*</span></label><input class="form-control" id="pp-val-'+i+'" type="number" step="0.01" value="'+esc(p.val)+'" placeholder="0,00" oninput="updProd('+i+',\'val\',this.value);calcSoma()" style="font-family:var(--font-mono)"></div>'
      +'<div><label class="form-label" for="pp-sit-'+i+'">Situação</label><select class="form-control" id="pp-sit-'+i+'" onchange="updProd('+i+',\'sit\',this.value);renderLinhasProd()">'
      +SIT.map(function(s){return '<option value="'+s+'" '+(p.sit===s?'selected':'')+'>'+SLBL[s]+'</option>';}).join('')+'</select></div>'
      +'<div>'+(linhasProd.length>1?'<button type="button" class="ct-rem" onclick="remLinhaProd('+i+')" title="Remover produto" aria-label="Remover produto '+esc(p.num)+'">'+ctIc('lixo','p')+'</button>':'')+'</div>'
      +'</div>'
      +'<div class="ct-prod-g2">'
      +'<div><label class="form-label" for="pp-venc-'+i+'">Vencimento previsto</label><input class="form-control" id="pp-venc-'+i+'" type="date" value="'+esc(p.venc)+'" oninput="updProd('+i+',\'venc\',this.value)"></div>'
      +'<div><label class="form-label" for="pp-ent-'+i+'">Data de entrega</label><input class="form-control" id="pp-ent-'+i+'" type="date" value="'+esc(p.entrega)+'" oninput="updProd('+i+',\'entrega\',this.value)"></div>'
      +'<div><label class="form-label" for="pp-obs-'+i+'">Observações</label><input class="form-control" id="pp-obs-'+i+'" type="text" value="'+escHtml(p.obs)+'" placeholder="Opcional" oninput="updProd('+i+',\'obs\',this.value)"></div>'
      +'</div></div>';
  }).join('');
}

window.updProd=function(i,campo,val){linhasProd[i][campo]=val;};
window.addLinhaProd=function(){
  var maxNum=linhasProd.reduce(function(m,p){return Math.max(m,parseInt(p.num)||0);},0);
  linhasProd.push({id:null,num:maxNum+1,desc:'',val:'',venc:'',entrega:'',sit:'pendente',obs:''});
  renderLinhasProd();
};
window.remLinhaProd=function(i){linhasProd.splice(i,1);renderLinhasProd();calcSoma();};

function calcSoma(){
  var c=todosContratos.find(function(x){return x.id===contratoModalProdId;});
  var total=c?parseFloat(c.valor_total_brl||0):0;
  var soma=linhasProd.reduce(function(s,p){return s+parseFloat(p.val||0);},0);
  var el=document.getElementById('mp-soma');
  var elD=document.getElementById('mp-diff');
  if(el)el.innerHTML='Soma dos produtos: <strong class="mono">'+fmtBRL(soma)+'</strong>';
  if(elD){
    var diff=total-soma;
    if(Math.abs(diff)<0.01){elD.innerHTML='<span class="ct-dif ok">'+ctIc('check','p')+' Valores conferem</span>';}
    else{elD.innerHTML='<span class="ct-dif '+(diff<0?'er':'al')+'">'+(diff<0?'Excedido':'Restante')+': '+fmtBRL(Math.abs(diff))+'</span>';}
  }
}

window.salvarProdutos=async function(){
  if(!contratoModalProdId)return;
  // Filtrar apenas os editáveis (excluir pago e aprovado)
  var editaveis=linhasProd.filter(function(p){return p.sit!=='pago'&&p.sit!=='aprovado'&&p.sit!=='em_conferencia';});
  var invalidos=editaveis.filter(function(p){return !p.desc.trim()||!p.val;});
  if(invalidos.length){toast('Preencha descrição e valor em todos os produtos.','error');return;}
  toast('Salvando produtos...','info');
  try{
    for(var i=0;i<linhasProd.length;i++){
      var p=linhasProd[i];
      // Pular produtos travados — não enviar update para o banco
      if(p.sit==='pago'||p.sit==='aprovado'||p.sit==='em_conferencia') continue;
      var dados={contrato_id:contratoModalProdId,numero_produto:parseInt(p.num)||i+1,descricao:p.desc.trim(),valor_brl:parseFloat(p.val)||0,dt_vencimento:p.venc||null,dt_entrega:p.entrega||null,situacao:p.sit,observacoes:p.obs.trim()||null,criado_por:appState.usuario.id};
      if(p.id){var upd=await db.from('contratos_produtos').update(dados).eq('id',p.id);if(upd.error)throw upd.error;}
      else{var ins=await db.from('contratos_produtos').insert(dados).select('id').single();if(ins.error)throw ins.error;linhasProd[i].id=ins.data.id;}
    }
    toast('Produtos salvos!','success');
    var idSalvo=contratoModalProdId;
    fecharModalProd();
    detTabAtiva[idSalvo]='prods';
    await recarregarDet(idSalvo);
  }catch(e){toast('Erro ao salvar: '+(e.message||''),'error');}
};

window.fecharModalProd=function(){
  ctFechar('modal-produtos');
  contratoModalProdId=null;
};

window.fecharModal=function(){
  ctFechar('modal-contrato');
  contratoEditando=null;filePDF=null;
};

// ── Janelas: foco no primeiro campo, Esc fecha a de cima, Tab preso, foco volta ao sair ──
var CT_FOCAVEIS='a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]):not([type=file]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
var ctPilha=[];
function ctAbrir(id){
  var el=document.getElementById(id); if(!el)return;
  el.classList.add('aberto');
  if(!ctPilha.some(function(x){return x.el===el;})) ctPilha.push({el:el,volta:document.activeElement});
  requestAnimationFrame(function(){
    var alvo=el.querySelector('.modal-body :is(input:not([readonly]):not([type=checkbox]):not([type=file]),select,textarea)')||el.querySelector(CT_FOCAVEIS);
    if(alvo)alvo.focus({preventScroll:true});
  });
}
function ctFechar(id){
  var el=document.getElementById(id); if(!el)return;
  el.classList.remove('aberto');
  var i=ctPilha.findIndex(function(x){return x.el===el;}); if(i<0)return;
  var volta=ctPilha.splice(i,1)[0].volta;
  if(volta&&document.contains(volta))volta.focus({preventScroll:true});
}
document.addEventListener('keydown',function(e){
  var topo=ctPilha.length?ctPilha[ctPilha.length-1].el:null; if(!topo)return;
  if(e.key==='Escape'){
    e.preventDefault();
    if(topo.id==='modal-encerramento')fecharModalEncerramento();
    else if(topo.id==='modal-ctcanc')fecharCancContrato();
    else if(topo.id==='modal-encp')fecharEncp();
    else if(topo.id==='modal-produtos')fecharModalProd();
    else fecharModal();
  }else if(e.key==='Tab'){
    var f=[].slice.call(topo.querySelectorAll(CT_FOCAVEIS)).filter(function(x){return x.offsetParent!==null;});
    if(!f.length)return;
    var pri=f[0],ult=f[f.length-1];
    if(!topo.contains(document.activeElement)){e.preventDefault();pri.focus();}
    else if(e.shiftKey&&document.activeElement===pri){e.preventDefault();ult.focus();}
    else if(!e.shiftKey&&document.activeElement===ult){e.preventDefault();pri.focus();}
  }
});
})();
