// Código da página pages/dashboard.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
(function(){

// ── Utilitários locais ────────────────────────────────────
var D_BRL = function(v){ return 'R$ '+parseFloat(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); };
var D_USD = function(v){ return 'US$ '+parseFloat(v||0).toLocaleString('pt-BR',{minimumFractionDigits:0,maximumFractionDigits:0}); };
var D_PCT = function(v){ return Math.round(parseFloat(v||0))+'%'; };
var D_DATE = function(d){ return d ? new Date(d+'T12:00:00').toLocaleDateString('pt-BR') : '—'; };
var D_P = function(v,t){ return t>0 ? Math.min(parseFloat(v||0)/parseFloat(t)*100,100) : 0; };
// valores curtos para eixos e rótulos: US$ 1,2 mi · US$ 340 mil
function D_USDc(v){ v=parseFloat(v||0); var a=Math.abs(v); if(a>=1e6) return 'US$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi'; if(a>=1e3) return 'US$ '+Math.round(v/1e3)+' mil'; return 'US$ '+Math.round(v); }
function D_BRLc(v){ v=parseFloat(v||0); var a=Math.abs(v); if(a>=1e6) return 'R$ '+(v/1e6).toLocaleString('pt-BR',{maximumFractionDigits:2})+' mi'; if(a>=1e3) return 'R$ '+Math.round(v/1e3)+' mil'; return 'R$ '+Math.round(v); }
function D_PCT1(v){ return (Math.round(parseFloat(v||0)*10)/10).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%'; }
var D = {};
var CHARTS = {};
// Paletas dos gráficos (css/visao-geral.css, html[data-graf-paleta]); preferência só do aparelho
var VG_PALETAS=[['institucional','Institucional'],['okabe','Daltonismo (Okabe-Ito)'],['tol','Paul Tol'],['terra','Terra'],['cinza','Tons de cinza']];
function vgPaleta(){ try{ var p=localStorage.getItem('dima_graf_paleta'); return VG_PALETAS.some(function(x){return x[0]===p;})?p:'institucional'; }catch(e){ return 'institucional'; } }
function vgAplicarPaleta(p){ if(!p||p==='institucional') document.documentElement.removeAttribute('data-graf-paleta'); else document.documentElement.setAttribute('data-graf-paleta',p); }
vgAplicarPaleta(vgPaleta());
var _podeCobertura = false; // definido após carregarUsuario()
var _podeSaldo = false;     // painel Saldo de Orçamento — só coordenação/super_admin
var FASES_POS_APROVACAO = ['aprovado','em_licitacao','contratado']; // mesmas fases pós-aprovação usadas em tdrs.html

// ── Vocabulário compartilhado (fases, estados, cores = tokens de css/visao-geral.css) ──
// Nomes antigos de status de TDR → equivalentes atuais (mesmo mapeamento de tdrs.html)
var TDR_NORM = {enviado_unesco:'em_revisao_unesco',retorno_unesco:'em_revisao_unesco',revisao_interna:'submetido',ajustes:'pendente_correcao'};
var TDR_FASES = [
  ['rascunho','Rascunho','--vg-f-rascunho'],['submetido','Submetido','--vg-f-submetido'],
  ['pendente_correcao','Pendente de correção','--vg-f-pendente'],['em_avaliacao','Em avaliação','--vg-f-avaliacao'],
  ['em_revisao_unesco','Revisão UNESCO','--vg-f-unesco'],['aprovado','Aprovado','--vg-f-aprovado'],
  ['em_licitacao','Em licitação','--vg-f-licitacao'],['contratado','Contratado','--vg-f-contratado'],
  ['cancelado','Cancelado','--vg-f-cancelado']
];
var TDR_FASE = {}; TDR_FASES.forEach(function(f){ TDR_FASE[f[0]]={nome:f[1],tok:f[2]}; });
function tdrFase(s){ return TDR_NORM[s]||s; }
function vgPillFase(s){ var f=TDR_FASE[tdrFase(s)]||{nome:s||'—',tok:'--vg-f-rascunho'}; return '<span class="vg-pill vg-pf" style="--c:var('+f.tok+')">'+esc(f.nome)+'</span>'; }
var ATV_FASES = [
  ['A_INICIAR','A iniciar','--vg-a-iniciar'],['ELABORACAO','Elaboração','--vg-a-elaboracao'],['LICITACAO','Licitação','--vg-a-licitacao'],
  ['ELABORADO','Elaborado','--vg-a-elaborado'],['CONTRATADO','Contratado','--vg-a-contratado'],['CONCLUIDO','Concluído','--vg-a-concluido']
];
// situação do saldo (vw_saldo_atividade.status_saldo): rótulo, selo, ícone, token
var SAL_ST = {
  ok:['OK','vg-p-ok','check','--vg-s-ok'], atencao:['Atenção','vg-p-al','alerta','--vg-s-atencao'],
  critico:['Crítico','vg-p-se','alerta','--vg-s-critico'], extrapolado:['Estourado','vg-p-er','octa','--vg-s-estourado'],
  sem_orcamento:['Sem orçamento','vg-p-ne','info','--vg-s-sem']
};
function vgPillSaldo(k){ var s=SAL_ST[k]||[k||'—','vg-p-ne','info']; return '<span class="vg-pill '+s[1]+'">'+vgIc(s[2],'p')+esc(s[0])+'</span>'; }
function vgResTok(cod){ var m=/^R?(\d)$/.exec(String(cod||'')); return m&&+m[1]>=1&&+m[1]<=4 ? '--vg-r'+m[1] : '--vg-rx'; }

// ── Ícones (SVG, sem emoji) ───────────────────────────────
var VG_IC = {
  sobe:'<path d="M7 17 17 7M9 7h8v8"/>',
  desce:'<path d="M7 7l10 10M17 9v8H9"/>',
  tarefas:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m8 12 2.5 2.5L16 9"/>',
  moeda:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  fluxo:'<rect x="3" y="4" width="6" height="6" rx="1"/><rect x="15" y="14" width="6" height="6" rx="1"/><path d="M6 10v4a3 3 0 0 0 3 3h6"/>',
  alvo:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  grafico:'<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  megafone:'<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  sino:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  balanca:'<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 7a3 3 0 0 0 6 0L6 7M18 7l-3 7a3 3 0 0 0 6 0l-3-7"/>',
  grade:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  doc:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  planilha:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  imprimir:'<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  voltar:'<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alerta:'<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  octa:'<path d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9z"/><path d="M12 8v4M12 16h.01"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  link:'<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  filtro:'<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  clipe:'<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>',
  aviao:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  recibo:'<path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 2 2V2l-2 2-3-2-3 2-3-2-3 2z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  seta:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  mais:'<path d="M12 5v14M5 12h14"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'
};
function vgIc(n,cls){ return '<svg class="vg-ic'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(VG_IC[n]||'')+'</svg>'; }

// ── Cores do tema para o Chart.js (lidas dos tokens; nunca cor solta) ──
function vgCor(tok,alfa){
  var el=document.querySelector('.main-content')||document.body;
  var v=getComputedStyle(el).getPropertyValue(tok).trim()||'#8C9A92';
  return alfa==null ? v : vgAlfa(v,alfa);
}
function vgAlfa(c,a){
  if(c.charAt(0)==='#'){ var h=c.slice(1); if(h.length===3)h=h.split('').map(function(x){return x+x;}).join('');
    return 'rgba('+parseInt(h.substr(0,2),16)+','+parseInt(h.substr(2,2),16)+','+parseInt(h.substr(4,2),16)+','+a+')'; }
  var m=/rgba?\(([^)]+)\)/.exec(c); if(!m) return c;
  var p=m[1].split(',').map(function(x){return x.trim();}); return 'rgba('+p[0]+','+p[1]+','+p[2]+','+a+')';
}
function vgTemaChart(){
  if(typeof Chart==='undefined') return;
  Chart.defaults.font.family="'DM Sans', system-ui, sans-serif";
  Chart.defaults.font.size=11;
  Chart.defaults.color=vgCor('--txt-2');
  Chart.defaults.borderColor=vgCor('--vg-grade');
  Chart.defaults.plugins.legend.display=false;
  var tt=Chart.defaults.plugins.tooltip;
  tt.backgroundColor=vgCor('--sup'); tt.titleColor=vgCor('--txt'); tt.bodyColor=vgCor('--txt-2'); tt.footerColor=vgCor('--txt-3');
  tt.borderColor=vgCor('--lin-forte'); tt.borderWidth=1; tt.padding=10; tt.cornerRadius=10; tt.boxPadding=4;
  tt.titleFont={weight:'600'}; tt.bodyFont={family:"'DM Mono', ui-monospace, monospace"};
}
// Datasets guardam tokens em _bg/_bd/_pt (string ou lista); vgPinta resolve para cor real.
function vgPinta(cfg){
  function r(t,a){ return Array.isArray(t)?t.map(function(x){return vgCor(x,a);}):vgCor(t,a); }
  ((cfg.data&&cfg.data.datasets)||[]).forEach(function(ds){
    if(ds._bg) ds.backgroundColor=r(ds._bg,ds._bgA);
    if(ds._bd) ds.borderColor=r(ds._bd);
    if(ds._pt) ds.pointBackgroundColor=r(ds._pt);
    if(ds._ptb) ds.pointBorderColor=r(ds._ptb);
  });
}
// Troca de tema: redesenha todos os gráficos com as cores novas
function vgRetemar(){
  vgTemaChart();
  Object.keys(CHARTS).forEach(function(k){ var c=CHARTS[k]; try{ vgPinta(c.config); c.update('none'); }catch(e){} });
}
new MutationObserver(function(){ vgRetemar(); }).observe(document.documentElement,{attributes:true,attributeFilter:['data-tema','data-graf-paleta']});

// Plugins: linha de referência (ex.: 100%) com zona de risco, total no fim da barra e texto no centro da rosca
var vgPlugRef={id:'vgRef',afterDatasetsDraw:function(c,a,o){
  if(!o||o.x==null)return; var xs=c.scales.x,ar=c.chartArea,px=xs.getPixelForValue(o.x); if(px<ar.left||px>ar.right)return;
  var ct=c.ctx; ct.save();
  if(o.zona){ ct.fillStyle=vgCor('--vg-zona-risco'); ct.globalCompositeOperation='destination-over'; ct.fillRect(px,ar.top,ar.right-px,ar.bottom-ar.top); ct.globalCompositeOperation='source-over'; }
  ct.strokeStyle=vgCor('--erro'); ct.lineWidth=1.5; ct.setLineDash([5,4]); ct.beginPath(); ct.moveTo(px,ar.top); ct.lineTo(px,ar.bottom); ct.stroke();
  if(o.rotulo){ ct.setLineDash([]); ct.fillStyle=vgCor('--erro-txt'); ct.font="600 11px 'DM Sans', sans-serif"; ct.textAlign='left'; ct.fillText(o.rotulo,px+6,ar.top+12); }
  ct.restore();
}};
var vgPlugFim={id:'vgFim',afterDatasetsDraw:function(c,a,o){
  if(!o||!o.fmt)return; var ct=c.ctx,n=(c.data.labels||[]).length; ct.save();
  ct.font="500 11px 'DM Mono', ui-monospace, monospace"; ct.fillStyle=vgCor('--txt'); ct.textBaseline='middle';
  for(var i=0;i<n;i++){
    var x=null,y=null;
    c.data.datasets.forEach(function(ds,di){ var m=c.getDatasetMeta(di); if(m.hidden||!m.data[i])return; var el=m.data[i];
      if(c.options.indexAxis==='y'){ if(x===null||el.x>x)x=el.x; y=el.y; } else { if(y===null||el.y<y)y=el.y; x=el.x; } });
    if(x===null)continue; var t=o.fmt(i); if(!t)continue;
    if(c.options.indexAxis==='y'){ ct.textAlign='left'; ct.fillText(t,x+6,y); } else { ct.textAlign='center'; ct.fillText(t,x,y-9); }
  }
  ct.restore();
}};
var vgPlugCentro={id:'vgCentro',afterDraw:function(c,a,o){
  if(!o||!o.t)return; var ar=c.chartArea,cx=(ar.left+ar.right)/2,cy=(ar.top+ar.bottom)/2,ct=c.ctx; ct.save(); ct.textAlign='center'; ct.textBaseline='middle';
  ct.fillStyle=vgCor('--txt'); ct.font="500 17px 'DM Mono', ui-monospace, monospace"; ct.fillText(o.t,cx,cy-(o.s?7:0));
  if(o.s){ ct.fillStyle=vgCor('--txt-3'); ct.font="11px 'DM Sans', sans-serif"; ct.fillText(o.s,cx,cy+12); }
  ct.restore();
}};
// linha vertical "hoje" num gráfico de linha (o = {i: índice do mês atual})
var vgPlugHoje={id:'vgHoje',afterDatasetsDraw:function(c,a,o){
  if(!o||o.i==null||o.i<0)return; var xs=c.scales.x,ar=c.chartArea,px=xs.getPixelForValue(o.i); if(px<ar.left||px>ar.right)return;
  var ct=c.ctx; ct.save(); ct.strokeStyle=vgCor('--lin-forte'); ct.lineWidth=1; ct.setLineDash([3,3]); ct.beginPath(); ct.moveTo(px,ar.top); ct.lineTo(px,ar.bottom); ct.stroke();
  ct.setLineDash([]); ct.fillStyle=vgCor('--txt-2'); ct.font="600 11px 'DM Sans', sans-serif"; ct.textAlign='left'; ct.fillText('hoje',px+5,ar.top+11);
  ct.restore();
}};
// fundo nos meses que ainda vão chegar (o = {de: índice do 1º mês futuro, rotulo})
var vgPlugFuturo={id:'vgFuturo',beforeDatasetsDraw:function(c,a,o){
  if(!o||o.de==null||o.de<0)return; var xs=c.scales.x,ar=c.chartArea,n=(c.data.labels||[]).length; if(o.de>=n)return;
  var passo=n>1?(xs.getPixelForValue(1)-xs.getPixelForValue(0)):(ar.right-ar.left), px=Math.max(ar.left,xs.getPixelForValue(o.de)-passo/2);
  var ct=c.ctx; ct.save(); ct.fillStyle=vgCor('--txt',.045); ct.fillRect(px,ar.top,ar.right-px,ar.bottom-ar.top);
  if(o.rotulo){ ct.fillStyle=vgCor('--txt-2'); ct.font="600 11px 'DM Sans', sans-serif"; ct.textAlign='left'; ct.fillText(o.rotulo,px+6,ar.top+12); }
  ct.restore();
}};
if(typeof Chart!=='undefined') Chart.register(vgPlugRef,vgPlugFim,vgPlugCentro,vgPlugHoje,vgPlugFuturo);
vgTemaChart();

// Eixo em dinheiro / em número
function vgEixoUSD(v){ return D_USDc(v); }
function vgEixoBRL(v){ return D_BRLc(v); }
function vgInteiro(v){ return Number.isInteger(v)?v:''; }

// Cartão de gráfico: título, subtítulo, área do canvas, legenda e "Ver como tabela"
function vgCardGraf(id,titulo,sub,altura,opts){
  opts=opts||{};
  return '<div class="vg-card'+(opts.cls?' '+opts.cls:'')+'"'+(opts.style?' style="'+opts.style+'"':'')+'>'
    +'<div class="vg-card-h"><div><h3 class="vg-tit">'+titulo+'</h3>'+(sub?'<div class="vg-sub">'+sub+'</div>':'')+'</div>'+(opts.extra||'')+'</div>'
    +(opts.antes||'')
    +(opts.rolar?'<div id="'+id+'-rolar" style="overflow-x:auto;overflow-y:hidden">':'')
    +'<div class="vg-graf" id="'+id+'-wrap" style="height:'+altura+'px"><canvas id="'+id+'" role="img" aria-label="'+esc(String(titulo).replace(/<[^>]+>/g,''))+'"></canvas></div>'
    +(opts.rolar?'</div>':'')
    +(opts.leg||'')
    +(opts.leit?'<div class="vg-leit">'+opts.leit+'</div>':'')
    +(opts.nota?'<div class="vg-nota">'+opts.nota+'</div>':'')
    +'<button type="button" class="vg-link" aria-expanded="false" onclick="vgVerTabela(\''+id+'\',this)">Ver como tabela</button>'
    +'<div class="vg-dados" id="'+id+'-dados" hidden></div>'
    +'</div>';
}
// Cartão de gráfico desenhado na própria página (SVG ou HTML, sem Chart.js). A tabela vem de VG_TAB[id]
// e o clique de VG_CLICK[id] (elementos com data-vg-c="id" data-i="n"). data-vg-tab = o exportador lê a tabela.
var VG_TAB={}, VG_CLICK={};
function vgCardSvg(id,titulo,sub,corpo,opts){
  opts=opts||{};
  return '<div class="vg-card'+(opts.cls?' '+opts.cls:'')+'" data-vg-tab="'+id+'">'
    +'<div class="vg-card-h"><div><h3 class="vg-tit">'+titulo+'</h3>'+(sub?'<div class="vg-sub">'+sub+'</div>':'')+'</div>'+(opts.extra||'')+'</div>'
    +'<div class="vg-svg" id="'+id+'">'+corpo+'</div>'
    +(opts.leg||'')
    +(opts.leit?'<div class="vg-leit" id="'+id+'-leit">'+opts.leit+'</div>':'')
    +(opts.nota?'<div class="vg-nota">'+opts.nota+'</div>':'')
    +'<button type="button" class="vg-link" aria-expanded="false" onclick="vgVerTabela(\''+id+'\',this)">Ver como tabela</button>'
    +'<div class="vg-dados" id="'+id+'-dados" hidden></div>'
    +'</div>';
}
function vgClique(e){
  var el=e.target&&e.target.closest&&e.target.closest('[data-vg-c]'); if(!el)return;
  var fn=VG_CLICK[el.getAttribute('data-vg-c')]; if(!fn)return;
  try{ var r=fn(+el.getAttribute('data-i')); if(r)POP.show(r.title,r.html,r.color,e); }catch(er){ console.error('popup',er); }
}
document.addEventListener('click',vgClique);
// teclado: Enter/Espaço em ponto do SVG ou linha de tabela clicável (botão já dispara o clique sozinho)
document.addEventListener('keydown',function(e){
  if(e.key!=='Enter'&&e.key!==' ')return;
  var el=e.target&&e.target.closest&&e.target.closest('[data-vg-c]'); if(!el||el.tagName==='BUTTON')return;
  e.preventDefault(); var b=el.getBoundingClientRect(); vgClique({target:el,clientX:b.left+b.width/2,clientY:b.top+b.height/2});
});
// peças de SVG (cores sempre por token: var(--…))
function vgT(x,y,t,o){o=o||{};return '<text x="'+(+x).toFixed(1)+'" y="'+(+y).toFixed(1)+'"'+(o.a?' text-anchor="'+o.a+'"':'')+(o.n?' class="n"':'')+' style="fill:'+(o.c||'var(--txt-2)')+';font-size:'+(o.s||11)+'px'+(o.w?';font-weight:'+o.w:'')+'">'+t+'</text>';}
function vgLn(x1,y1,x2,y2,c,o){o=o||{};return '<line x1="'+(+x1).toFixed(1)+'" y1="'+(+y1).toFixed(1)+'" x2="'+(+x2).toFixed(1)+'" y2="'+(+y2).toFixed(1)+'" style="stroke:'+c+';stroke-width:'+(o.w||1)+(o.d?';stroke-dasharray:'+o.d:'')+'"/>';}
function vgClicavel(id,i,rot){ return ' data-pop data-vg-c="'+id+'" data-i="'+i+'" role="button" tabindex="0" aria-label="'+esc(rot)+'"'; }
function vgTabHtml(cab,linhas){ return '<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr>'+cab.map(function(c){return '<th'+(c.charAt(0)==='#'?' class="n">'+esc(c.slice(1)):'>'+esc(c))+'</th>';}).join('')+'</tr></thead><tbody>'
  +linhas.map(function(l){return '<tr>'+l.map(function(v,i){return '<td'+(cab[i]&&cab[i].charAt(0)==='#'?' class="n"':'')+'>'+v+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>'; }
function vgDias(d){ if(!d)return null; var t=new Date(String(d).length<=10?d+'T12:00:00':d); if(isNaN(t))return null; return Math.max(0,Math.floor((Date.now()-t.getTime())/864e5)); }
// Tabela dos dados do gráfico (gerada do próprio gráfico; cfg._tabela substitui quando precisa)
window.vgVerTabela=function(id,btn){
  var box=document.getElementById(id+'-dados'); if(!box)return;
  var abrir=box.hidden;
  if(abrir){
    var c=CHARTS[id], html='<div class="vg-nota">Sem dados.</div>';
    if(VG_TAB[id]) html=VG_TAB[id]();
    else if(c){
      var cf=c.config._config||c.config;   // Chart.js 4 guarda a configuração original em config._config (_tabela, _fmt, _rotulo, _nomes)
      if(cf._tabela) html=cf._tabela();
      else {
        var fmt=cf._fmt||function(v){return v==null?'—':Number(v).toLocaleString('pt-BR');};
        var dss=c.data.datasets.filter(function(ds){return !ds._semTabela;});
        html='<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>'+(cf._rotulo||'Item')+'</th>'
          +dss.map(function(ds){return '<th class="n">'+esc(ds.label||'Valor')+'</th>';}).join('')+'</tr></thead><tbody>'
          +(c.data.labels||[]).map(function(l,i){ var nome=(cf._nomes&&cf._nomes[i])||l;
            return '<tr><td>'+esc(String(nome))+'</td>'+dss.map(function(ds){return '<td class="n">'+fmt(ds.data[i],ds)+'</td>';}).join('')+'</tr>'; }).join('')
          +'</tbody></table></div>';
      }
    }
    box.innerHTML=html;
  }
  box.hidden=!abrir; btn.setAttribute('aria-expanded',String(abrir)); btn.textContent=abrir?'Ocultar tabela':'Ver como tabela';
};
// Barra de composição (segmentos clicáveis) e legenda
function vgCompBar(partes,total,fn,aria){
  var den=Math.max(total,partes.reduce(function(s,p){return s+(p[0]>0?p[0]:0);},0))||1;
  return '<div class="vg-comp" role="group" aria-label="'+esc(aria||'Composição')+'">'+partes.map(function(p,i){
    var w=p[0]/den*100; if(!(w>0))return '';
    var rot=p[2]+': '+(p[3]||D_USD)(p[0])+' ('+D_PCT1(p[0]/den*100)+')';
    return '<button type="button" style="width:'+w.toFixed(3)+'%;background:var('+p[1]+')" title="'+esc(rot)+'" aria-label="'+esc(rot)+'"'
      +(fn?' data-pop onclick="vgPopSeg(\''+fn+'\','+i+',event)"':' tabindex="-1"')+'></button>';
  }).join('')+'</div>';
}
function vgLeg(itens){ return '<div class="vg-leg">'+itens.map(function(x){return '<span><i class="vg-sw'+(x[0]==='--vg-livre'?' livre':'')+(x[3]?' r':'')+'" style="background:var('+x[0]+')"></i>'+esc(x[1])+(x[2]!=null&&x[2]!==''?' <b>'+x[2]+'</b>':'')+'</span>';}).join('')+'</div>'; }
function vgMeter(partes){ return '<div class="vg-meter">'+partes.map(function(p){return '<i style="width:'+Math.max(0,Math.min(100,p[0])).toFixed(2)+'%;background:var('+p[1]+')"></i>';}).join('')+'</div>'; }
function vgKpi(ic,lbl,val,sub,extra,cls){ return '<div class="vg-kpi'+(cls?' '+cls:'')+'"><div class="vg-kpi-l">'+vgIc(ic)+lbl+'</div><div class="vg-kpi-v">'+val+'</div>'+(extra||'')+(sub?'<div class="vg-kpi-s">'+sub+'</div>':'')+'</div>'; }
function vgContador(aba,n){ var b=document.querySelector('.vg-tab[data-aba="'+aba+'"] .vg-cnt'); if(!b)return; b.textContent=n; b.hidden=!(n>0); }
function vgVazio(msg,ic){ return '<div class="vg-vazio">'+vgIc(ic||'check')+esc(msg)+'</div>'; }
// Fonte que falhou: diz o que não carregou e o motivo (nunca "Nenhum…", que esconde o erro)
function vgErroCarga(oque,err){ return '<div class="vg-vazio vg-erro-carga" role="alert">'+vgIc('alerta')+'<span>Não foi possível carregar '+esc(oque)+'. '+esc((err&&err.message)||'')+'</span></div>'; }
// objeto mínimo com o formato que os geradores de popup leem de um gráfico do Chart.js
function vgFalsoGraf(dados,labels){ return {data:{labels:labels||[],datasets:[{data:dados}]}}; }

// ── Init ──────────────────────────────────────────────────
var ABAS=[
  ['tarefas','Minhas tarefas','tarefas'],
  ['financiadores','Financiadores','moeda'],
  ['operacional','Gestão operacional','fluxo'],
  ['resultados','Resultados × Financeiro','alvo'],
  ['ligacoes','Ligações ODS e KM','link'],
  ['execucao','Execução financeira','grafico'],
  ['alertas','Alertas','sino']
];
(async function(){
  var u = await carregarUsuario();
  if(!u){ window.location.href='../index.html'; return; }
  _podeCobertura = appState.perfil==='super_admin' || (appState.permissoes||[]).includes('dashboard_cobertura');  // módulo liberado (acessos 20261126)
  _podeSaldo = ['super_admin','coordenacao'].includes(appState.perfil);

  document.getElementById('app').innerHTML = gerarLayout(
    'Bem-vindo(a), '+u.nome_completo.split(' ')[0]+'!', 'dashboard'
  ) + `
    <div id="pane-tarefas" class="dash-pane" role="tabpanel" aria-labelledby="aba-tarefas"></div>
    <div id="pane-financiadores" class="dash-pane" role="tabpanel" aria-labelledby="aba-financiadores"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-operacional" class="dash-pane" role="tabpanel" aria-labelledby="aba-operacional"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-resultados" class="dash-pane" role="tabpanel" aria-labelledby="aba-resultados"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-ligacoes" class="dash-pane" role="tabpanel" aria-labelledby="aba-ligacoes"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-execucao" class="dash-pane" role="tabpanel" aria-labelledby="aba-execucao"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-saldo" class="dash-pane" role="tabpanel" aria-labelledby="aba-saldo"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-alertas" class="dash-pane" role="tabpanel" aria-labelledby="aba-alertas"><div class="empty-state"><div class="spinner"></div></div></div>
    <div id="pane-cobertura" class="dash-pane" role="tabpanel" aria-labelledby="aba-cobertura"><div class="empty-state"><div class="spinner"></div></div></div>
  ` + fecharLayout();

  carregarLogosSidebar();
  vgTemaChart();

  // Guias no topbar: linha de cima (título + tema) e linha das guias
  var _topbar = document.querySelector('.topbar');
  if(_topbar) {
    _topbar.style.padding = '0';
    _topbar.style.flexDirection = 'column';
    _topbar.style.height = 'auto';
    _topbar.style.alignItems = 'stretch';
    _topbar.style.gap = '0';
    var _topRow = document.createElement('div');
    _topRow.className = 'vg-top';
    while(_topbar.firstChild) _topRow.appendChild(_topbar.firstChild);
    _topbar.appendChild(_topRow);
    seletorTema(_topRow);
    // Exportar todas as guias (PDF, Excel, PowerPoint, HTML) — js/visao-geral-exportar.js
    var _bExp=document.createElement('button');
    _bExp.type='button'; _bExp.className='vg-btn vg-exp-btn'; _bExp.innerHTML=vgIc('upload')+'Exportar';
    _bExp.addEventListener('click',function(){ VGExportar.abrir(); });
    var _tema=_topRow.querySelector('.dgm-tema'); if(_tema) _tema.parentNode.insertBefore(_bExp,_tema); else _topRow.appendChild(_bExp);
    // Cores dos gráficos (paletas de css/visao-geral.css)
    var _pal=document.createElement('label'); _pal.className='vg-pal'; _pal.htmlFor='vg-pal';
    _pal.innerHTML=vgIc('grafico','p')+'<span>Cores dos gráficos</span><select id="vg-pal">'
      +VG_PALETAS.map(function(p){return '<option value="'+p[0]+'">'+esc(p[1])+'</option>';}).join('')+'</select>';
    // fica fora do grupo da direita (topbar-dir não quebra linha): no celular desce para uma linha própria
    var _anc=_bExp; while(_anc.parentNode&&_anc.parentNode!==_topRow) _anc=_anc.parentNode;
    if(_anc.parentNode===_topRow) _topRow.insertBefore(_pal,_anc); else _bExp.parentNode.insertBefore(_pal,_bExp);
    var _selPal=_pal.querySelector('select'); _selPal.value=vgPaleta();
    _selPal.addEventListener('change',function(){ try{ localStorage.setItem('dima_graf_paleta',_selPal.value); }catch(e){} vgAplicarPaleta(_selPal.value); });
    var abas = ABAS.slice();
    if(_podeSaldo) abas.push(['saldo','Saldo de orçamento','balanca']);
    if(_podeCobertura) abas.push(['cobertura','Cobertura de indicadores','grade']);
    var _tabs = document.createElement('div');
    _tabs.className = 'vg-tabs'; _tabs.setAttribute('role','tablist'); _tabs.setAttribute('aria-label','Guias da Visão Geral');
    _tabs.innerHTML = abas.map(function(a){
      return '<button type="button" class="vg-tab" role="tab" id="aba-'+a[0]+'" data-aba="'+a[0]+'" aria-controls="pane-'+a[0]+'" aria-selected="false" tabindex="-1">'
        +vgIc(a[2])+a[1]+'<span class="vg-cnt" hidden></span>'+(a[0]==='tarefas'?'<span class="vg-cnt-ed" hidden></span>':'')+'</button>';
    }).join('');
    _tabs.addEventListener('click',function(ev){ var b=ev.target.closest('.vg-tab'); if(!b)return; mudarAba(b.dataset.aba); if(b.dataset.aba==='tarefas') vgTarefasSeVelha(); });
    _tabs.addEventListener('keydown',function(ev){
      if(ev.key!=='ArrowRight'&&ev.key!=='ArrowLeft'&&ev.key!=='Home'&&ev.key!=='End')return;
      var bs=[].slice.call(_tabs.querySelectorAll('.vg-tab')), i=bs.indexOf(document.activeElement); if(i<0)return;
      ev.preventDefault();
      var j=ev.key==='Home'?0:ev.key==='End'?bs.length-1:(i+(ev.key==='ArrowRight'?1:-1)+bs.length)%bs.length;
      mudarAba(bs[j].dataset.aba); bs[j].focus();
    });
    _topbar.appendChild(_tabs);
  }
  // Aba inicial: Minhas tarefas para todos (com os editais abertos). Não depende de loadData: desenha já.
  mudarAba('tarefas');
  renderTarefas();

  await loadData();
})();

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico, de TDRs e do Pulso (componente .dgm-tema)
function seletorTema(alvo){
  if(!alvo||alvo.querySelector('.dgm-tema')||typeof DiagTema==='undefined')return;
  var d=document.createElement('div');
  d.className='dgm-tema'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML=[['claro','sol','Claro'],['escuro','lua','Escuro']].map(function(x){
    return '<button type="button" data-tema="'+x[0]+'" aria-pressed="'+(DiagTema.atual()===x[0])+'">'+vgIc(x[1])+x[2]+'</button>';}).join('');
  var bc=alvo.querySelector('.topbar-breadcrumb');
  if(bc)bc.parentNode.insertBefore(d,bc); else alvo.appendChild(d);
  d.addEventListener('click',function(ev){
    var b=ev.target.closest('[data-tema]'); if(!b)return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});
  });
}

// Cada guia é desenhada só quando é aberta pela 1ª vez (antes as 8 eram desenhadas ao carregar a página).
// Alertas e Cobertura são desenhadas logo (o número delas aparece na própria guia). Dados mudaram ⇒ vgRedesenhar(guia).
var VG_RENDER={financiadores:function(){renderFinanciadores();},operacional:function(){renderOperacional();},
  resultados:function(){renderResultados();},ligacoes:function(){renderLigacoes();},execucao:function(){renderExecucao();},
  alertas:function(){renderAlertas();},saldo:function(){if(_podeSaldo)renderSaldo();},cobertura:function(){if(_podeCobertura)renderCobertura();}};
var _vgFeito={}, _vgAbaAtual='tarefas';
function vgGarantir(id){
  if(!D.atv||_vgFeito[id]||!VG_RENDER[id])return;
  _vgFeito[id]=true;
  try{ VG_RENDER[id](); }catch(e){ console.error('guia '+id,e); }
}
function vgRedesenhar(id){ if(_vgFeito[id]){ _vgFeito[id]=false; vgGarantir(id); } }
function vgGarantirTodas(){ Object.keys(VG_RENDER).forEach(vgGarantir); }
// Minhas tarefas: voltar à guia só busca de novo se a última leitura tiver mais de 1 minuto
var _vgTarefasEm=0;
function vgTarefasSeVelha(){ if(Date.now()-_vgTarefasEm>60000) renderTarefas(); }

window.mudarAba = function(id){
  _vgAbaAtual=id;
  document.querySelectorAll('.vg-tab').forEach(function(b){ var on=b.dataset.aba===id; b.setAttribute('aria-selected',String(on)); b.tabIndex=on?0:-1; });
  document.querySelectorAll('.dash-pane').forEach(function(p){ p.classList.toggle('ativo',p.id==='pane-'+id); });
  vgGarantir(id);  // depois de mostrar: os gráficos desenhados na página medem a largura do cartão
  POP.close();
  // Redimensiona os gráficos ao trocar de aba (canvas precisa estar visível)
  setTimeout(function(){
    Object.values(CHARTS).forEach(function(c){ try{ c.resize(); }catch(e){} });
    // gráficos próprios desenhados na largura do cartão (a aba escondida mede 0)
    Object.keys(VG_RESIZE).forEach(function(k){ try{ VG_RESIZE[k](); }catch(e){} });
  }, 30);
};

// ── Dados ─────────────────────────────────────────────────
async function loadData(){
  var r = await Promise.all([
    db.from('atividades').select('*'),
    // fases_reg: entrada em cada fase (esteira de TDRs: dias na fase atual)
    db.from('tdrs').select('*,atividades(codigo,responsavel:usuarios!atividades_responsavel_id_fkey(id,nome_completo)),fases_reg:tdr_acoes(status_novo,criado_em)'),
    db.from('resultados').select('*'),
    db.from('vw_saldo_atividade').select('*'),
    db.from('indicadores').select('*,resultados(codigo,nome_pt)').eq('ativo',true),
    db.from('execucao_financeira').select('*,atividades(id,codigo,nome_pt),fornecedores(id,nome),contratos(id,numero)'),
    db.rpc('fn_fornecedores_diretorio'),
    db.from('contratos').select('id,numero,objeto_pt,valor_total_brl,status,tdr_id,fornecedor_id'),
    db.from('matriz_itens').select('id,resultado,produto_codigo,produto_titulo,indicador,meta_numerica,unidade,ordem,ods,metas_km').eq('ativo',true).order('ordem'),
    db.from('vw_matriz_progresso').select('*'),
    db.from('atividade_matriz').select('atividade_id,matriz_item_id'),
    // data da entrega pela view (a entrega em si só é legível por quem vê o contrato)
    db.from('vw_matriz_contribuicoes').select('matriz_item_id,valor,status,entrega_dt').eq('status','confirmado'),
    db.from('contrato_encerramentos').select('atividade_id,tdr_id,contrato_id,tipo,valor_liberado_brl,valor_liberado_usd,status'),
    // início e fim do projeto (Dados do sistema): ritmo planejado de execução
    db.from('configuracoes_sistema').select('projeto_data_acordo,projeto_data_fim').eq('projeto_id','default').maybeSingle(),
    // nomes e cores dos ODS e das metas Kunming-Montreal (teia de ligações da guia Resultados)
    db.from('ods_refs').select('numero,titulo,cor,descricao,descricao_en,descricao_es'),
    db.from('metas_km_refs').select('numero,titulo,resumo'),
  ]);
  D.atv=r[0].data||[]; D.tdrs=r[1].data||[]; D.res=r[2].data||[];
  D.sal=r[3].data||[]; D.ind=r[4].data||[]; D.lanc=r[5].data||[];
  D.forns=r[6].data||[]; D.contr=r[7].data||[];
  D.matrizItens=r[8].data||[]; D.matrizProg=r[9].data||[];
  D.atvMatriz=r[10].data||[]; D.contribs=(r[11].data||[]).map(function(c){c.contratos_produtos_entregas=c.entrega_dt?{dt_entrega:c.entrega_dt}:null;return c;});
  D.encerr=r[12].data||[];
  D.cfg=r[13].data||{};
  D.odsRefs={}; (r[14].data||[]).forEach(function(o){ D.odsRefs[String(o.numero)]=o; });
  D.kmRefs={}; (r[15].data||[]).forEach(function(k){ D.kmRefs[String(k.numero)]=k; });
  D.lancFilt = D.lanc.slice(); // cópia para filtros

  // só o que precisa aparecer já: a guia aberta e as que mostram um número na própria guia
  vgGarantir('alertas');
  vgGarantir('cobertura');
  if(_vgAbaAtual!=='tarefas') mudarAba(_vgAbaAtual);
}

// ── resMap helper ─────────────────────────────────────────
function resMap(){
  var m={};
  D.res.forEach(function(rv){
    m[rv.codigo]={orc:0,comp:0,pago:0,apagar:0,nome:rv.nome_pt,ind:[]};
  });
  D.sal.forEach(function(s){
    var a=D.atv.find(function(x){return x.id===s.id;});
    if(!a)return;
    var rv=D.res.find(function(x){return x.id===a.resultado_id;});
    if(!rv)return;
    var k=rv.codigo;
    if(!m[k])m[k]={orc:0,comp:0,pago:0,apagar:0,nome:rv.nome_pt,ind:[]};
    m[k].orc+=parseFloat(s.orcamento_usd||0);
    // comprometido LÍQUIDO = o que a view chama de comprometido menos o já liberado (encerramento/rescisão e economia de TDR):
    // assim o livre daqui é o saldo_livre_usd oficial (orçamento − comprometido + liberado)
    m[k].comp+=parseFloat(s.comprometido_usd||0)-parseFloat(s.liberado_usd||0);
    m[k].pago+=parseFloat(s.pago_usd||0);
    m[k].apagar+=parseFloat(s.a_pagar_usd||0);
  });
  D.matrizItens.forEach(function(mi){
    var k='R'+mi.resultado;
    if(m[k])m[k].ind.push(mi);
  });
  return m;
}

function destroyChart(id){
  if(CHARTS[id]){CHARTS[id].destroy();delete CHARTS[id];}
}
function mkChart(id,cfg){
  destroyChart(id);
  var el=document.getElementById(id);
  if(!el)return;
  vgPinta(cfg);
  CHARTS[id]=new Chart(el,cfg);
}

// ─────────────────────────────────────────────────────────
// SISTEMA DE POPUP DE DETALHE (clique num gráfico ou num segmento)
// ─────────────────────────────────────────────────────────
var _POP_DATA={};
var POP={
  show:function(title,html,cor,evt){
    var el=document.getElementById('chart-popup');
    if(!el)return;
    el.querySelector('.cpop-accent').style.background=cor?(cor.indexOf('--')===0?'var('+cor+')':cor):'var(--pri-600)';
    el.querySelector('.cpop-tit').textContent=title;
    el.querySelector('.cpop-body').innerHTML=html;
    el.style.display='block';
    var x=evt&&evt.native?evt.native.clientX:(evt&&evt.clientX||400);
    var y=evt&&evt.native?evt.native.clientY:(evt&&evt.clientY||300);
    var pw=Math.min(364,window.innerWidth-16),ph=Math.min(el.scrollHeight+30,480);
    var vw=window.innerWidth,vh=window.innerHeight;
    var left=x+14,top=y-20;
    if(left+pw>vw-8)left=x-pw-14;
    if(left<8)left=8;
    if(top+ph>vh-8)top=vh-ph-8;
    if(top<8)top=8;
    el.style.left=left+'px';el.style.top=top+'px';
  },
  close:function(){var el=document.getElementById('chart-popup');if(el)el.style.display='none';}
};
window.POP=POP;
document.addEventListener('click',function(e){var el=document.getElementById('chart-popup');if(el&&el.style.display!=='none'&&!el.contains(e.target)&&!e.target.closest('[data-pop]'))POP.close();});
document.addEventListener('keydown',function(e){if(e.key==='Escape')POP.close();});

function _popRows(rows){return rows.map(function(r){return '<div class="cpop-row"><span class="cpop-lbl">'+r[0]+'</span><span class="cpop-val">'+r[1]+'</span></div>';}).join('');}
function _popSec(t){return '<div class="cpop-sec">'+t+'</div>';}
function _popList(items){if(!items||!items.length)return '<div class="cpop-empty">Nenhum item</div>';return items.map(function(x){return '<div class="cpop-li">'+x+'</div>';}).join('');}
function _popCod(c){return '<span class="vg-cod">'+esc(c||'—')+'</span>';}
function _popTdrLi(t,comAtv){ return _popCod(t.numero)+(comAtv?' '+esc(t.atividades?t.atividades.codigo:'—'):'')+' '+D_USD(t.valor_usd||0)+' '+vgPillFase(t.status); }

function addPopupToChart(chartId,fn){
  setTimeout(function(){
    var c=CHARTS[chartId];
    if(!c)return;
    // Chart.js 4 lê options.onClick dinamicamente — sem necessidade de update()
    c.options.onClick=function(evt,elements,chart){
      if(!elements||!elements.length)return;
      try{var r=fn(elements[0].index,elements[0].datasetIndex,chart);if(r)POP.show(r.title,r.html,r.color,evt);}
      catch(e){console.error('popup:'+chartId,e);}
    };
    if(c.canvas)c.canvas.style.cursor='pointer';
  },400);
}
// segmento de barra de composição (HTML): abre o mesmo popup
var VG_SEG={}; // nome → gerador (idx) do popup; preenchido por cada aba
window.vgPopSeg=function(nome,idx,evt){ var fn=VG_SEG[nome]; if(!fn)return; var r=fn(idx); if(r)POP.show(r.title,r.html,r.color,evt); };

// ── Geradores de conteúdo ──────────────────────────────────

function _popStackedRes(idx,ds,chart){
  var rm2=resMap(),rks=Object.keys(rm2),rk=rks[idx]||chart.data.labels[idx],r=rm2[rk]||{};
  var resObj=D.res.find(function(x){return x.codigo===rk;})||{};
  var atvs=D.atv.filter(function(a){return a.resultado_id===resObj.id;});
  var faseNm={}; ATV_FASES.forEach(function(f){faseNm[f[0]]=f[1];});
  var html=_popRows([['Orçamento',D_USD(r.orc||0)],['Comprometido',D_USD(r.comp||0)+' ('+D_PCT(r.orc>0?r.comp/r.orc*100:0)+')'],['A pagar',D_USD(r.apagar||0)],['Pago',D_USD(r.pago||0)+' ('+D_PCT(r.orc>0?r.pago/r.orc*100:0)+')'],['Saldo livre',D_USD(Math.max(0,(r.orc||0)-(r.comp||0)))]]);
  html+=_popSec('Atividades ('+atvs.length+')');
  html+=_popList(atvs.map(function(a){return _popCod(a.codigo)+' '+esc((a.nome_pt||'').substring(0,42))+' · <span class="vg-nota">'+esc(faseNm[a.fase]||a.fase||'')+'</span>';}));
  return{title:rk+(r.nome?' — '+r.nome.substring(0,30):''),html:html,color:vgResTok(rk)};
}

var ORC_PARTES=[['Pago','--vg-pago'],['A pagar','--vg-apagar'],['Comprometido (TDR)','--vg-comp'],['Livre','--vg-livre']];
function _popDonutOrc(idx,ds,chart){
  var val=chart.data.datasets[0].data[idx]||0,total=chart.data.datasets[0].data.reduce(function(s,v){return s+(v||0);},0);
  var html=_popRows([['Valor',D_USD(val)],['% do orçamento',total>0?D_PCT(val/total*100):'—']]);
  if(idx===0){var top5=D.lanc.filter(function(l){return l.situacao==='pago';}).sort(function(a,b){return parseFloat(b.valor_usd||0)-parseFloat(a.valor_usd||0);}).slice(0,5);html+=_popSec('Maiores pagamentos');html+=_popList(top5.map(function(l){return D_USD(l.valor_usd||0)+' — '+esc((l.fornecedores&&l.fornecedores.nome||'—').substring(0,30));}));}
  else if(idx===2){var aprov=D.tdrs.filter(function(t){return FASES_POS_APROVACAO.includes(t.status);}).sort(function(a,b){return parseFloat(b.valor_usd||0)-parseFloat(a.valor_usd||0);}).slice(0,5);html+=_popSec('Maiores TDRs aprovados');html+=_popList(aprov.map(function(t){return _popTdrLi(t,true);}));}
  return{title:(ORC_PARTES[idx]||['—'])[0],html:html,color:(ORC_PARTES[idx]||[])[1]};
}

// TDRs de uma fase (já normalizada)
function _popTdrsFase(fk){
  var f=TDR_FASE[fk]||{nome:fk,tok:'--vg-f-rascunho'};
  var tdrs=D.tdrs.filter(function(t){return tdrFase(t.status)===fk;}).sort(function(a,b){return parseFloat(b.valor_usd||0)-parseFloat(a.valor_usd||0);});
  var totalVal=tdrs.reduce(function(s,t){return s+parseFloat(t.valor_usd||0);},0);
  var html=_popRows([['Quantidade',tdrs.length+' TDR(s)'],['Valor total',D_USD(totalVal)],['Média',tdrs.length>0?D_USD(totalVal/tdrs.length):'—']]);
  html+=_popSec('TDRs ('+Math.min(tdrs.length,8)+' de '+tdrs.length+')');
  var contaDias=fk!=='contratado'&&fk!=='cancelado';
  if(contaDias) tdrs.sort(function(a,b){return (vgDiasNaFase(b)||0)-(vgDiasNaFase(a)||0);});
  html+=_popList(tdrs.slice(0,8).map(function(t){ var d=contaDias?vgDiasNaFase(t):null;
    return _popCod(t.numero)+' '+esc(t.atividades?t.atividades.codigo:'—')+' · '+D_USD(t.valor_usd||0)+(d!=null?' · <span class="vg-nota">há '+d+' dia'+(d===1?'':'s')+'</span>':''); }));
  return{title:f.nome,html:html,color:f.tok};
}
// dias desde a última entrada do TDR na fase atual (tdr_acoes; sem registro: criação, licitação ou contratação)
function vgDiasNaFase(t){
  var fk=tdrFase(t.status), ult=null;
  (t.fases_reg||[]).forEach(function(r){ if(tdrFase(r.status_novo)===fk&&(!ult||r.criado_em>ult))ult=r.criado_em; });
  if(!ult) ult=fk==='rascunho'?t.criado_em:fk==='em_licitacao'?t.dt_licitacao:fk==='contratado'?t.dt_contratacao:(t.atualizado_em||t.criado_em);
  return vgDias(ult);
}
function _popTdrCombo(idx){ return _popTdrsFase((_POP_DATA.fluxoTdr||[])[idx]); }

function _popFase(idx){
  var f=ATV_FASES[idx]; if(!f)return null;
  var atvs=D.atv.filter(function(a){return a.fase===f[0];});
  var html=_popRows([['Atividades',atvs.length]]);
  html+=_popSec('Atividades nesta fase');
  html+=_popList(atvs.map(function(a){var sal=D.sal.find(function(s){return s.id===a.id;})||{};return _popCod(a.codigo)+' '+esc((a.nome_pt||'').substring(0,38))+' · <span class="vg-nota">'+D_USD(sal.orcamento_usd||0)+'</span>';}));
  return{title:f[1],html:html,color:f[2]};
}

function _popTopComp(idx){
  var topComp=_POP_DATA.topComp||[],sal=topComp[idx];
  if(!sal)return null;
  var atv=D.atv.find(function(a){return a.id===sal.id;})||{};
  var tdrs=D.tdrs.filter(function(t){return t.atividade_id===sal.id&&t.status!=='cancelado';});
  var pct=parseFloat(sal.pct_comprometido||0);
  var st=SAL_ST[sal.status_saldo]||SAL_ST.ok;
  var html=_popRows([['Orçamento',D_USD(sal.orcamento_usd||0)],['Comprometido',D_USD(sal.comprometido_usd||0)+' ('+D_PCT(pct)+')'],['Pago',D_USD(sal.pago_usd||0)],['A pagar',D_USD(sal.a_pagar_usd||0)],['Saldo livre',D_USD(sal.saldo_livre_usd||0)],['Situação',vgPillSaldo(sal.status_saldo)]]);
  html+=_popSec('TDRs ativos ('+tdrs.length+')');
  html+=_popList(tdrs.slice(0,6).map(function(t){return _popTdrLi(t,false);}));
  return{title:sal.codigo+' — '+(atv.nome_pt||'').substring(0,34),html:html,color:st[3]};
}

function _popAtvTdrs(idx){
  var atvTdrs=_POP_DATA.atvTdrs||[],entry=atvTdrs[idx];
  if(!entry)return null;
  var tdrs=D.tdrs.filter(function(t){return t.atividade_id===entry.atv.id;});
  var sal=D.sal.find(function(s){return s.id===entry.atv.id;})||{};
  var html=_popRows([['Orçamento',D_USD(sal.orcamento_usd||0)],['Comprometido',D_USD(sal.comprometido_usd||0)],['TDRs',tdrs.length+' cadastrado(s)']]);
  html+=_popSec('TDRs desta atividade');
  if(!tdrs.length)html+='<div class="cpop-empty">Nenhum TDR cadastrado</div>';
  else html+=_popList(tdrs.map(function(t){return _popTdrLi(t,false);}));
  return{title:entry.atv.codigo+' — '+(entry.atv.nome_pt||'').substring(0,36),html:html,color:tdrs.length===0?'--erro':'--vg-pago'};
}

function _popTdrResp(idx,ds,chart){
  var respNomes=_POP_DATA.respNomes||[],nome=respNomes[idx];
  var tdrs=D.tdrs.filter(function(t){var n=(t.atividades&&t.atividades.responsavel&&t.atividades.responsavel.nome_completo)||'Sem responsável';return n===nome;});
  var totalVal=tdrs.reduce(function(s,t){return s+parseFloat(t.valor_usd||0);},0);
  var html=_popRows([['Total TDRs',tdrs.length],['Valor total',D_USD(totalVal)],['Aprovados',tdrs.filter(function(t){return FASES_POS_APROVACAO.includes(t.status);}).length],['Pendentes',tdrs.filter(function(t){return !FASES_POS_APROVACAO.includes(t.status)&&t.status!=='cancelado';}).length]]);
  html+=_popSec('TDRs ('+Math.min(tdrs.length,8)+' de '+tdrs.length+')');
  html+=_popList(tdrs.slice(0,8).map(function(t){return _popTdrLi(t,true);}));
  return{title:nome,html:html,color:'--info'};
}

function _popResGrouped(idx,ds,chart){return _popStackedRes(idx,ds,chart);}

function _popResRadar(idx,ds,chart){
  var rm2=resMap(),rks=Object.keys(rm2),rk=rks[idx]||chart.data.labels[idx],r=rm2[rk]||{};
  var pComp=r.orc>0?r.comp/r.orc*100:0,pPago=r.orc>0?r.pago/r.orc*100:0;
  var html=_popRows([['% comprometido',D_PCT(pComp)],['% pago',D_PCT(pPago)],['Distância',D_PCT(pComp-pPago)],['Comprometido',D_USD(r.comp||0)],['Pago',D_USD(r.pago||0)]]);
  return{title:rk+(r.nome?' — '+r.nome.substring(0,30):''),html:html,color:vgResTok(rk)};
}

function _popContrDonut(idx,ds,chart){
  var lbls=['Pago','A pagar','Saldo a executar'],cors=['--vg-pago','--vg-apagar','--vg-comp'];
  var val=chart.data.datasets[0].data[idx]||0,total=chart.data.datasets[0].data.reduce(function(s,v){return s+(v||0);},0);
  var html=_popRows([['Valor R$',D_BRL(val)],['% do contratado',total>0?D_PCT(val/total*100):'—']]);
  if(idx<2){var sit=idx===0?'pago':'a_pagar';var lancs=D.lanc.filter(function(l){return l.situacao===sit;}).sort(function(a,b){return parseFloat(b.valor_brl||0)-parseFloat(a.valor_brl||0);}).slice(0,5);html+=_popSec('Lançamentos '+(idx===0?'pagos':'a pagar')+' (5 maiores)');html+=_popList(lancs.map(function(l){return D_BRL(l.valor_brl||0)+' — '+esc((l.fornecedores&&l.fornecedores.nome||'—').substring(0,28));}));}
  return{title:lbls[idx]||'—',html:html,color:cors[idx]};
}

function _popAcumulado(idx,ds,chart){
  var label=chart.data.labels[idx]||'—';
  var lanc=D.lancFilt||D.lanc;
  var nmMeses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  var filtrados=lanc.filter(function(l){
    var dt=l.dt_pagamento||l.dt_vencimento;if(!dt)return false;
    var d=new Date(dt+'T00:00:00');
    var lbFull=nmMeses[d.getMonth()]+'/'+String(d.getFullYear()).slice(2);
    var lbShort=nmMeses[d.getMonth()];
    if(_acumModoAtual!=='todos'&&String(d.getFullYear())!==String(_acumModoAtual))return false;
    return label===lbFull||label===lbShort;
  });
  var totPago=filtrados.filter(function(l){return l.situacao==='pago';}).reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0);
  var totAp=filtrados.filter(function(l){return l.situacao==='a_pagar';}).reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0);
  var html=_popRows([['Pago',D_BRL(totPago)],['A pagar',D_BRL(totAp)],['Lançamentos',filtrados.length]]);
  html+=_popSec('Lançamentos (8 maiores)');
  html+=_popList(filtrados.sort(function(a,b){return parseFloat(b.valor_brl||0)-parseFloat(a.valor_brl||0);}).slice(0,8).map(function(l){
    var sit=l.situacao==='pago'?'<span class="vg-pill vg-p-ok">Pago</span>':'<span class="vg-pill vg-p-al">A pagar</span>';
    return D_BRL(l.valor_brl||0)+' '+sit+' — '+esc((l.fornecedores&&l.fornecedores.nome||'—').substring(0,24));
  }));
  return{title:label,html:html,color:'--vg-pago'};
}

function _popFinAtv(idx,ds,chart){
  var atvCod=chart.data.labels[idx];
  var lanc=D.lancFilt||D.lanc;
  var filtrados=lanc.filter(function(l){return (l.atividades&&l.atividades.codigo||'Sem atividade')===atvCod;});
  var html=_popRows([['Lançamentos',filtrados.length],['Total US$',D_USD(filtrados.reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0))],['Pago',D_USD(filtrados.filter(function(l){return l.situacao==='pago';}).reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0))],['A pagar',D_USD(filtrados.filter(function(l){return l.situacao==='a_pagar';}).reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0))]]);
  html+=_popSec('Lançamentos (6 primeiros)');
  html+=_popList(filtrados.slice(0,6).map(function(l){return D_BRL(l.valor_brl||0)+' — '+esc((l.fornecedores&&l.fornecedores.nome||'—').substring(0,28))+' · '+_sitPill(l.situacao);}));
  return{title:atvCod||'Atividade',html:html,color:'--vg-pago'};
}

function _popFinForn(idx){
  var fornNome=(_POP_DATA.fornKs||[])[idx];
  var lanc=D.lancFilt||D.lanc;
  var outros=_POP_DATA.fornOutros||[];
  var filtrados=lanc.filter(function(l){var n=l.fornecedores&&l.fornecedores.nome||'Sem fornecedor';return fornNome===_POP_DATA.fornRotOutros?outros.indexOf(n)>=0:n===fornNome;});
  var html=_popRows([['Lançamentos',filtrados.length],['Total US$',D_USD(filtrados.reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0))],['Total R$',D_BRL(filtrados.reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0))],['Pago',D_USD(filtrados.filter(function(l){return l.situacao==='pago';}).reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0))]]);
  html+=_popSec('Lançamentos (6 primeiros)');
  html+=_popList(filtrados.slice(0,6).map(function(l){var atv=l.atividades&&l.atividades.codigo||'—';return _popCod(atv)+' '+D_BRL(l.valor_brl||0)+' · '+_sitPill(l.situacao)+' · '+D_DATE(l.dt_vencimento);}));
  return{title:(fornNome||'Fornecedor').substring(0,40),html:html,color:'--vg-pago'};
}

function _sitPill(s){ return s==='pago'?'<span class="vg-pill vg-p-ok">Pago</span>':s==='a_pagar'?'<span class="vg-pill vg-p-al">A pagar</span>':'<span class="vg-pill vg-p-ne">Cancelado</span>'; }

// Opções comuns: barras horizontais (h) e verticais (v). Cores de eixo/grade vêm do tema (vgTemaChart).
function vgOptH(o){
  o=o||{};
  return {responsive:true,maintainAspectRatio:false,indexAxis:'y',animation:{duration:400},
    layout:{padding:{right:o.padR||0}},
    plugins:{tooltip:{callbacks:o.tt||{},filter:o.stacked?function(it){return it.raw>0;}:undefined},vgFim:o.fim?{fmt:o.fim}:{},vgRef:o.ref||{}},
    scales:{
      x:{stacked:!!o.stacked,min:0,max:o.max,border:{display:false},ticks:{callback:o.xfmt||vgEixoUSD,maxTicksLimit:6,precision:0}},
      y:{stacked:!!o.stacked,grid:{display:false},border:{display:false},ticks:{autoSkip:false,font:o.mono?{family:"'DM Mono', ui-monospace, monospace"}:{} ,color:o.yCor}}
    }};
}
function vgOptV(o){
  o=o||{};
  return {responsive:true,maintainAspectRatio:false,animation:{duration:400},
    layout:{padding:{top:o.padT||0}},
    plugins:{tooltip:{callbacks:o.tt||{}},vgFim:o.fim?{fmt:o.fim}:{}},
    scales:{
      x:{stacked:!!o.stacked,grid:{display:false},border:{display:false},ticks:{maxRotation:o.rot||0,autoSkip:o.autoSkip!==false}},
      y:{stacked:!!o.stacked,min:0,suggestedMax:o.max,border:{display:false},ticks:{callback:o.yfmt,maxTicksLimit:5,precision:0}}
    }};
}
// espaçador de 2px entre segmentos empilhados (borda na cor da superfície)
var VG_GAP={_bd:'--sup',borderWidth:{right:2,left:0,top:0,bottom:0},borderSkipped:false};
var VG_GAPV={_bd:'--sup',borderWidth:{top:2,left:0,right:0,bottom:0},borderSkipped:false};
function vgDs(label,dados,tok,extra){ var d={label:label,data:dados,_bg:tok,borderRadius:4,maxBarThickness:28}; if(extra)Object.keys(extra).forEach(function(k){d[k]=extra[k];}); return d; }

// ─────────────────────────────────────────────────────────
// GUIA 1 — FINANCIADORES
// ─────────────────────────────────────────────────────────
function renderFinanciadores(){
  var orc=D.atv.reduce(function(s,a){return s+parseFloat(a.orcamento_usd||0);},0);
  var comp=D.sal.reduce(function(s,a){return s+parseFloat(a.comprometido_usd||0);},0);
  var pago=D.sal.reduce(function(s,a){return s+parseFloat(a.pago_usd||0);},0);
  var apagar=D.sal.reduce(function(s,a){return s+parseFloat(a.a_pagar_usd||0);},0);
  var tdrResto=Math.max(0,comp-pago-apagar), livre=Math.max(0,orc-comp);
  var _mPF=D.matrizProg||[];
  var _cmF=D.matrizItens;
  var metasProg=_cmF.filter(function(i){
    var p=_mPF.find(function(x){return x.id===i.id;})||{pct_confirmado:0};
    return parseFloat(p.pct_confirmado||0)>0;
  }).length;
  var pExec=orc>0?pago/orc*100:0;
  var pComp=orc>0?comp/orc*100:0;
  var pApagar=orc>0?apagar/orc*100:0;
  var rm=resMap(); var rks=Object.keys(rm);
  var rit=vgRitmo();
  var partes=[pago,apagar,tdrResto,livre];
  VG_SEG.orc=function(i){ return _popDonutOrc(i,0,vgFalsoGraf(partes)); };
  var legOrc=vgLeg([['--vg-pago','Pago',D_USDc(pago)],['--vg-apagar','A pagar',D_USDc(apagar)],['--vg-comp','Comprometido (TDR)',D_USDc(tdrResto)],['--vg-livre','Livre',D_USDc(livre)]]);

  var h='<div class="vg-hero">';
  h+='<div class="vg-card vg-hero-n"><span class="vg-eyebrow">Taxa de execução</span>'
    +'<div class="vg-big">'+D_PCT1(pExec).replace('%','')+'<small>%</small></div>'
    +'<div class="vg-sub"><span class="mono">'+D_USDc(pago)+'</span> pagos de <span class="mono">'+D_USDc(orc)+'</span></div></div>';
  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Para onde foi o orçamento</h3><div class="vg-sub">Os '+D_USDc(orc)+' do projeto, por estágio · clique num trecho para detalhes</div></div></div>'
    +vgCompBar([[pago,'--vg-pago','Pago'],[apagar,'--vg-apagar','A pagar'],[tdrResto,'--vg-comp','Comprometido (TDR)']],orc,'orc','Composição do orçamento')
    +legOrc+'</div>';
  h+='</div>';

  h+='<div class="vg-kpis">'
    +vgKpi('fluxo','Comprometido (TDR)',D_PCT(pComp),D_USDc(comp)+' em TDRs ativos',vgMeter([[pComp,'--vg-comp']]))
    +vgKpi('relogio','A pagar',D_PCT(pApagar),D_USDc(apagar)+' lançados a pagar',vgMeter([[pApagar,'--vg-apagar']]))
    +vgKpiRitmo(rit)
    +vgKpi('alvo','Metas com avanço',metasProg+' / '+_cmF.length,'indicadores com progresso',vgMeter([[D_P(metasProg,_cmF.length),'--pri-600']]))
    +'</div>';

  // Ritmo de execução: pago acumulado × ritmo planejado (datas de Dados do sistema)
  h+=vgCardGraf('ch-ritmo','Ritmo de execução',
    rit.temDatas?'Pago acumulado (área) × ritmo planejado do início ao fim do projeto (tracejado) · pontilhado = no ritmo dos últimos 6 meses'
      :'Pago acumulado por mês, em US$',260,
    {leg:vgLeg([['--vg-pago','Pago acumulado',D_USDc(rit.pagoTot)]].concat(rit.temDatas?[['--txt-3','Ritmo planejado (tracejado)'],['--vg-pago','No ritmo dos últimos meses (pontilhado)']]:[])),
     leit:rit.leit,rolar:rit.labels.length>30});

  // Execução por resultado (menor % pago em destaque) e grade de atividades
  var piorRes=rks.filter(function(k){return rm[k].orc>0;}).sort(function(a,b){return rm[a].pago/rm[a].orc-rm[b].pago/rm[b].orc;})[0];
  var fCntA={}; D.atv.forEach(function(a){fCntA[a.fase]=(fCntA[a.fase]||0)+1;});
  var atvOrd=D.atv.slice().sort(function(a,b){
    var ia=ATV_FASES.findIndex(function(f){return f[0]===a.fase;}),ib=ATV_FASES.findIndex(function(f){return f[0]===b.fase;});
    return ia-ib||String(a.codigo||'').localeCompare(String(b.codigo||''),'pt-BR',{numeric:true}); });
  var nIni=fCntA.A_INICIAR||0;
  h+='<div class="vg-g2">';
  h+=vgCardGraf('ch-stacked-res','Execução por resultado','Pago, a pagar, comprometido e livre · clique para detalhes',Math.max(rks.length*46+40,160),
    {leg:legOrc,leit:piorRes?esc(piorRes)+' pagou '+D_PCT(rm[piorRes].pago/rm[piorRes].orc*100)+' do orçamento, o menor entre os resultados.':''});
  h+=vgCardSvg('vg-grade-atv','Onde está cada atividade','Um quadrado por atividade, na cor da fase · clique para ver as atividades da fase',
    atvOrd.length?'<div class="vg-grade" role="group" aria-label="Atividades por fase">'+atvOrd.map(function(a){
      var fi=ATV_FASES.findIndex(function(f){return f[0]===a.fase;}), f=ATV_FASES[fi]||['','Sem fase','--vg-a-iniciar'];
      return '<button type="button" data-pop data-vg-c="vg-grade-atv" data-i="'+fi+'" style="--c:var('+f[2]+')" title="'+esc((a.codigo||'')+' — '+(a.nome_pt||'')+' · '+f[1])+'" aria-label="'+esc((a.codigo||'')+', '+f[1])+'"></button>';
    }).join('')+'</div>':vgVazio('Nenhuma atividade cadastrada.','info'),
    {leg:vgLeg(ATV_FASES.map(function(f){return [f[2],f[1],String(fCntA[f[0]]||0)];})),
     leit:!D.atv.length?'':nIni?'<span class="al">'+nIni+' atividade'+(nIni>1?'s ainda não começaram':' ainda não começou')+'.</span>':'Todas as atividades já começaram.'});
  h+='</div>';
  VG_CLICK['vg-grade-atv']=_popFase;
  VG_TAB['vg-grade-atv']=function(){ return vgTabHtml(['Fase','#Atividades','Códigos'],ATV_FASES.map(function(f){
    var l=atvOrd.filter(function(a){return a.fase===f[0];}); return [esc(f[1]),String(l.length),esc(l.map(function(a){return a.codigo;}).join(', ')||'—')]; })); };

  document.getElementById('pane-financiadores').innerHTML = h;

  setTimeout(function(){
    vgRitmoGraf(rit,orc);

    var dPago=rks.map(function(k){return rm[k].pago;});
    var dAp=rks.map(function(k){return rm[k].apagar||0;});
    var dComp=rks.map(function(k){return Math.max(0,rm[k].comp-rm[k].pago-(rm[k].apagar||0));});
    var dLivre=rks.map(function(k){return Math.max(0,rm[k].orc-rm[k].comp);});
    mkChart('ch-stacked-res',{type:'bar',data:{labels:rks,datasets:[
      vgDs('Pago',dPago,'--vg-pago',VG_GAP),vgDs('A pagar',dAp,'--vg-apagar',VG_GAP),
      vgDs('Comprometido (TDR)',dComp,'--vg-comp',VG_GAP),vgDs('Livre',dLivre,'--vg-livre',VG_GAP)
    ]},options:vgOptH({stacked:true,mono:true,padR:64,fim:function(i){var r=rm[rks[i]];return r.orc>0?D_PCT(r.pago/r.orc*100)+' pago':'';},
      tt:{label:function(c){return ' '+c.dataset.label+': '+D_USD(c.raw);},footer:function(it){var r=rm[rks[it[0].dataIndex]];return 'Orçamento '+D_USD(r.orc);}}}),
      _fmt:function(v){return D_USD(v);},_rotulo:'Resultado'});

    addPopupToChart('ch-stacked-res',_popStackedRes);
  },50);
}

// ── Ritmo de execução: pago acumulado por mês × ritmo planejado (início e fim em Dados do sistema) ──
function vgRitmo(){
  var NM=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  function mes(d){ var t=new Date(String(d).slice(0,10)+'T12:00:00'); return t.getFullYear()*12+t.getMonth(); }
  var orc=D.atv.reduce(function(s,a){return s+parseFloat(a.orcamento_usd||0);},0);
  var pagoTot=D.sal.reduce(function(s,a){return s+parseFloat(a.pago_usd||0);},0);
  var ini=D.cfg&&D.cfg.projeto_data_acordo, fim=D.cfg&&D.cfg.projeto_data_fim;
  var temDatas=!!(ini&&fim&&fim>ini);
  var hoje=new Date(), mH=hoje.getFullYear()*12+hoje.getMonth();
  var porMes={}, m0=null;
  D.lanc.forEach(function(l){ if(l.situacao!=='pago'||!l.dt_pagamento)return; var m=mes(l.dt_pagamento);
    porMes[m]=(porMes[m]||0)+parseFloat(l.valor_usd||0); if(m0===null||m<m0)m0=m; });
  if(temDatas) m0=Math.min(m0===null?mes(ini):m0,mes(ini));
  if(m0===null) m0=mH;
  var m1=temDatas?Math.max(mes(fim),mH):mH;
  var labels=[],pago=[],plan=[],proj=[],noMes=[],ac=0,iH=-1;
  for(var m=m0;m<=m1;m++){
    labels.push(NM[m%12]+'/'+String(Math.floor(m/12)).slice(2));
    var v=porMes[m]||0; ac+=v;
    noMes.push(m<=mH?v:null); pago.push(m<=mH?ac:null);
    if(m===mH)iH=labels.length-1;
    if(temDatas){ var a=mes(ini),b=mes(fim); plan.push(m<a?0:orc*Math.min(1,(m-a+1)/(b-a+1))); }
  }
  var r={temDatas:temDatas,labels:labels,pago:pago,plan:plan,noMes:noMes,iH:iH,orc:orc,pagoTot:pagoTot,
    pctPago:orc>0?pagoTot/orc*100:0,pctPrazo:null,projPct:null,proj:null};
  if(temDatas){
    var t0=new Date(ini+'T12:00:00').getTime(), t1=new Date(fim+'T12:00:00').getTime();
    r.pctPrazo=Math.max(0,Math.min(100,(Date.now()-t0)/(t1-t0)*100));
    // projeção: média mensal paga nos últimos 6 meses (até o mês atual), estendida até o fim
    var n=Math.min(6,iH+1);
    if(iH>=2&&n>=3){
      var base=pago[iH]-(iH-n>=0?pago[iH-n]:0), ritmoMes=base/n;
      r.proj=labels.map(function(_,i){return i<iH?null:pago[iH]+ritmoMes*(i-iH);});
      r.projPct=orc>0?Math.round(r.proj[r.proj.length-1]/orc*100):null;
    }
    var atras=r.pctPago<r.pctPrazo-10;
    r.leit=(atras?'<span class="al">':'')+'Hoje o projeto deveria ter '+D_PCT(r.pctPrazo)+' pago (prazo decorrido) e tem '+D_PCT(r.pctPago)+'.'+(atras?'</span>':'')
      +(r.projPct!=null?' No ritmo dos últimos '+n+' meses, termina com cerca de '+r.projPct+'% pago.':'');
  } else {
    r.leit='Para comparar com o ritmo planejado, preencha a data do acordo e a data prevista de encerramento em Dados do sistema.';
  }
  return r;
}
function vgKpiRitmo(r){
  if(!r.temDatas) return vgKpi('relogio','Ritmo','—','preencha início e fim do projeto em Dados do sistema');
  var atras=r.pctPago<r.pctPrazo-10, frente=r.pctPago>r.pctPrazo+10;
  return vgKpi('relogio','Ritmo','<span class="'+(atras?'vg-v-alerta':'')+'">'+D_PCT(r.pctPago)+' · '+D_PCT(r.pctPrazo)+'</span>',
    'pago × prazo decorrido · '+(atras?'atrás do ritmo':frente?'à frente do ritmo':'no ritmo'),vgMeter([[r.pctPago,'--vg-pago']]));
}
function vgRitmoGraf(r){
  var wrap=document.getElementById('ch-ritmo-wrap'),rol=document.getElementById('ch-ritmo-rolar');
  if(wrap&&rol) wrap.style.width=Math.max(r.labels.length*40,rol.clientWidth||600)+'px';
  VG_RESIZE['ch-ritmo']=function(){ var w=document.getElementById('ch-ritmo-wrap'),sc=document.getElementById('ch-ritmo-rolar');
    if(w&&sc&&sc.clientWidth){ w.style.width=Math.max(r.labels.length*40,sc.clientWidth)+'px'; if(CHARTS['ch-ritmo'])CHARTS['ch-ritmo'].resize(); } };
  var ds=[{label:'Pago acumulado',data:r.pago,_bd:'--vg-pago',_bg:'--vg-pago',_bgA:.14,fill:'origin',borderWidth:2.5,tension:.25,spanGaps:false,
    pointRadius:function(c){return c.dataIndex===r.iH?5:0;},pointHoverRadius:5,_pt:'--vg-pago',_ptb:'--sup',pointBorderWidth:2}];
  if(r.temDatas){
    ds.push({label:'Ritmo planejado',data:r.plan,_bd:'--txt-3',borderDash:[6,5],borderWidth:1.5,pointRadius:0,fill:false,tension:0});
    if(r.proj) ds.push({label:'No ritmo dos últimos meses',data:r.proj,_bd:'--vg-pago',borderDash:[2,4],borderWidth:2,pointRadius:0,fill:false,tension:0,spanGaps:false});
  }
  var o=vgOptV({yfmt:vgEixoUSD,autoSkip:true,tt:{label:function(c){return c.raw==null?'':' '+c.dataset.label+': '+D_USD(c.raw);}}});
  o.interaction={mode:'index',intersect:false}; o.plugins.tooltip.filter=function(it){return it.raw!=null;};
  o.plugins.vgHoje={i:r.iH}; o.layout.padding={top:16,right:8};
  mkChart('ch-ritmo',{type:'line',data:{labels:r.labels,datasets:ds},options:o,
    _tabela:function(){ return vgTabHtml(['Mês','#Pago no mês','#Pago acumulado'].concat(r.temDatas?['#Planejado']:[]),
      r.labels.map(function(l,i){ return [esc(l),r.noMes[i]==null?'—':D_USD(r.noMes[i]),r.pago[i]==null?'—':D_USD(r.pago[i])].concat(r.temDatas?[D_USD(r.plan[i])]:[]); })); }});
}

// ─────────────────────────────────────────────────────────
// GUIA 2 — OPERACIONAL (os números gerais ficam em Financiadores)
// ─────────────────────────────────────────────────────────
function renderOperacional(){
  // Top comprometidas (% do orçamento já em TDR)
  var topComp=D.sal.filter(function(s){return parseFloat(s.comprometido_usd||0)>0;})
    .sort(function(a,b){return parseFloat(b.pct_comprometido||0)-parseFloat(a.pct_comprometido||0);}).slice(0,10);

  // Esteira de TDRs: quantos, quanto valem e há quantos dias (média) estão em cada fase; cancelados à parte
  var fCnt={},fVal={},fDias={};
  D.tdrs.forEach(function(t){ var k=tdrFase(t.status); fCnt[k]=(fCnt[k]||0)+1; fVal[k]=(fVal[k]||0)+parseFloat(t.valor_usd||0);
    if(k!=='contratado'&&k!=='cancelado'){ var d=vgDiasNaFase(t); if(d!=null)(fDias[k]=fDias[k]||[]).push(d); } });
  var fluxo=TDR_FASES.filter(function(f){return f[0]!=='cancelado';});
  _POP_DATA.fluxoTdr=fluxo.map(function(f){return f[0];});
  var nCanc=fCnt.cancelado||0;
  function media(k){ var l=fDias[k]; return l&&l.length?Math.round(l.reduce(function(s,v){return s+v;},0)/l.length):null; }
  var maxCnt=Math.max.apply(null,fluxo.map(function(f){return fCnt[f[0]]||0;}).concat([1]));
  var gargalo=null;
  // gargalo = fase do fluxo de análise (rascunho fica de fora) com a maior média acima de 30 dias
  fluxo.forEach(function(f){ var m=media(f[0]); if(f[0]!=='rascunho'&&fCnt[f[0]]&&m!=null&&m>30&&(!gargalo||m>gargalo.m))gargalo={k:f[0],nome:f[1],m:m,n:fCnt[f[0]],v:fVal[f[0]]||0}; });
  var esteira='<div class="vg-esteira" role="group" aria-label="TDRs por fase">'+fluxo.map(function(f,i){
    var k=f[0],n=fCnt[k]||0,m=media(k),gar=gargalo&&gargalo.k===k;
    var rot=f[1]+': '+n+' TDR'+(n===1?'':'s')+', '+D_USD(fVal[k]||0)+(m!=null?', '+m+' dias em média na fase':'');
    return '<button type="button" class="vg-est'+(gar?' gar':'')+'" style="--c:var('+f[2]+')" data-pop data-vg-c="vg-esteira" data-i="'+i+'" title="'+esc(rot)+'" aria-label="'+esc(rot)+'">'
      +'<span class="f"><i></i><span>'+esc(f[1])+'</span></span><span class="q">'+n+'</span><span class="v">'+D_USDc(fVal[k]||0)+'</span>'
      +'<span class="b"><i style="width:'+(n/maxCnt*100).toFixed(1)+'%"></i></span>'
      +'<span class="d">'+(k==='contratado'?'fim do fluxo':m==null?'—':m+' dia'+(m===1?'':'s')+' na fase')+'</span></button>';
  }).join('')+'</div>';
  VG_CLICK['vg-esteira']=_popTdrCombo;
  VG_TAB['vg-esteira']=function(){ return vgTabHtml(['Fase','#TDRs','#Valor','#Dias em média na fase'],TDR_FASES.map(function(f){
    var m=media(f[0]); return [vgPillFase(f[0]),String(fCnt[f[0]]||0),D_USD(fVal[f[0]]||0),m==null?'—':String(m)]; })); };

  // Atividades e seus TDRs: cada atividade na cor da fase do TDR mais avançado (cancelado não conta)
  var ordemFase={}; TDR_FASES.forEach(function(f,i){ordemFase[f[0]]=i;});
  var atvTdrs=D.atv.map(function(a){
    var tdrsAtv=D.tdrs.filter(function(t){return t.atividade_id===a.id&&tdrFase(t.status)!=='cancelado';});
    var mais=null; tdrsAtv.forEach(function(t){ var k=tdrFase(t.status); if(mais===null||(ordemFase[k]||0)>(ordemFase[mais]||0))mais=k; });
    return {atv:a,total:tdrsAtv.length,mais:mais};
  });
  var nSem=atvTdrs.filter(function(x){return !x.total;}).length;
  var grupos=[], porRes={};
  atvTdrs.forEach(function(x,i){ var rv=D.res.find(function(r){return r.id===x.atv.resultado_id;}); var k=rv?rv.codigo:'—';
    if(!porRes[k]){ porRes[k]={cod:k,nome:rv?rv.nome_pt:'Sem resultado',itens:[]}; grupos.push(porRes[k]); } porRes[k].itens.push(i); });
  grupos.sort(function(a,b){return String(a.cod).localeCompare(String(b.cod),'pt-BR',{numeric:true});});
  var etqs=grupos.map(function(g){
    g.itens.sort(function(a,b){return String(atvTdrs[a].atv.codigo||'').localeCompare(String(atvTdrs[b].atv.codigo||''),'pt-BR',{numeric:true});});
    return '<div class="vg-rgrupo"><div class="vg-rcab">'+(g.cod!=='—'?'<span class="vg-res" style="background:var('+vgResTok(g.cod)+')">'+esc(g.cod)+'</span>':'')
      +'<span>'+esc(g.nome||'')+' · '+g.itens.length+' atividade'+(g.itens.length===1?'':'s')+'</span></div><div class="vg-etqs">'
      +g.itens.map(function(i){ var x=atvTdrs[i], f=x.mais?TDR_FASE[x.mais]:null;
        var rot=(x.atv.codigo||'')+' — '+(x.atv.nome_pt||'')+' · '+(x.total?x.total+' TDR'+(x.total>1?'s':'')+', mais avançado: '+f.nome:'nenhum TDR');
        return '<button type="button" class="vg-etq'+(x.total?'':' sem')+'"'+(f?' style="--c:var('+f.tok+')"':'')+' data-pop data-vg-c="vg-atv-tdrs" data-i="'+i+'" title="'+esc(rot)+'" aria-label="'+esc(rot)+'">'+esc(x.atv.codigo||'—')+'</button>';
      }).join('')+'</div></div>';
  }).join('');
  VG_CLICK['vg-atv-tdrs']=_popAtvTdrs;
  VG_TAB['vg-atv-tdrs']=function(){ return vgTabHtml(['Atividade','#TDRs','Fase mais avançada'],atvTdrs.slice().sort(function(a,b){return String(a.atv.codigo||'').localeCompare(String(b.atv.codigo||''),'pt-BR',{numeric:true});})
    .map(function(x){ return ['<span class="vg-cod">'+esc(x.atv.codigo||'—')+'</span> '+esc(x.atv.nome_pt||''),String(x.total),x.mais?vgPillFase(x.mais):'sem TDR']; })); };

  // TDRs por responsável: fases e quantos estão parados há mais de 30 dias (antes do contrato)
  var respSet=new Map();
  D.tdrs.forEach(function(t){
    var nome=(t.atividades&&t.atividades.responsavel&&t.atividades.responsavel.nome_completo)||'Sem responsável';
    if(!respSet.has(nome)) respSet.set(nome,{fases:{},total:0,parados:0});
    var r=respSet.get(nome),k=tdrFase(t.status); r.fases[k]=(r.fases[k]||0)+1; r.total++;
    if(k!=='contratado'&&k!=='cancelado'){ var d=vgDiasNaFase(t); if(d!=null&&d>30)r.parados++; }
  });
  var respNomes=Array.from(respSet.keys()).sort(function(a,b){ var x=respSet.get(a),y=respSet.get(b); return y.parados-x.parados||y.total-x.total; });
  var maisParado=respNomes.filter(function(n){return respSet.get(n).parados>0;})[0];
  var tabResp=respNomes.length?'<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>Responsável</th><th>Fases dos TDRs</th><th class="n">TDRs</th><th class="n">Parados +30 dias</th></tr></thead><tbody>'
    +respNomes.map(function(n,i){ var r=respSet.get(n);
      return '<tr class="vg-clica" data-pop data-vg-c="vg-tdr-resp" data-i="'+i+'" tabindex="0" aria-label="'+esc(n+': '+r.total+' TDRs, '+r.parados+' parados há mais de 30 dias')+'">'
        +'<td>'+esc(n)+'</td><td><div class="vg-mini" title="'+esc(TDR_FASES.filter(function(f){return r.fases[f[0]];}).map(function(f){return f[1]+' '+r.fases[f[0]];}).join(' · '))+'">'
        +TDR_FASES.map(function(f){ var q=r.fases[f[0]]||0; return q?'<i style="width:'+(q/r.total*100).toFixed(1)+'%;background:var('+f[2]+')"></i>':''; }).join('')+'</div></td>'
        +'<td class="n">'+r.total+'</td><td class="n'+(r.parados?' vg-v-alerta':'')+'"'+(r.parados?' style="font-weight:600"':'')+'>'+(r.parados||'—')+'</td></tr>';
    }).join('')+'</tbody></table></div>':vgVazio('Nenhum TDR cadastrado.','info');
  VG_CLICK['vg-tdr-resp']=_popTdrResp;
  VG_TAB['vg-tdr-resp']=function(){ return vgTabHtml(['Responsável'].concat(TDR_FASES.map(function(f){return '#'+f[1];})).concat(['#Total','#Parados +30 dias']),
    respNomes.map(function(n){ var r=respSet.get(n); return [esc(n)].concat(TDR_FASES.map(function(f){return String(r.fases[f[0]]||0);})).concat([String(r.total),String(r.parados)]); })); };
  var legFases=vgLeg(TDR_FASES.filter(function(f){return f[0]!=='cancelado';}).map(function(f){return [f[2],f[1]];}));

  var h=vgCardSvg('vg-esteira','Esteira de TDRs','Quantos TDRs, quanto valem e há quantos dias, em média, estão em cada fase · clique numa fase'+(nCanc?' · '+nCanc+' cancelado(s) fora do fluxo':''),esteira,
    {leit:gargalo?'<span class="al">Gargalo: '+gargalo.n+' TDR'+(gargalo.n>1?'s':'')+' em '+esc(gargalo.nome)+' há '+gargalo.m+' dias em média</span> ('+D_USDc(gargalo.v)+').':(D.tdrs.length?'Nenhuma fase com média acima de 30 dias.':''),
     nota:'Dias contados da última entrada do TDR na fase, pelo registro de ações do TDR.'});
  h+='<div class="vg-g2">';
  h+=vgCardGraf('ch-top-comp','Atividades mais comprometidas','% do orçamento já em TDR · linha tracejada = 100% · clique para detalhes',Math.max(topComp.length*30+40,140),
    {nota:topComp.length?'':'Nenhuma atividade com TDR.',
     leit:topComp.length&&parseFloat(topComp[0].pct_comprometido||0)>100?'<span class="er">'+esc(topComp[0].codigo)+' passou '+D_PCT(parseFloat(topComp[0].pct_comprometido)-100)+' do orçamento.</span>':''});
  h+=vgCardSvg('vg-tdr-resp','TDRs por responsável','Fases dos TDRs das atividades de cada responsável · clique numa linha',tabResp,
    {leg:legFases,leit:maisParado?'<span class="al">'+esc(maisParado)+' tem '+respSet.get(maisParado).parados+' TDR'+(respSet.get(maisParado).parados>1?'s parados':' parado')+' há mais de 30 dias.</span>':(D.tdrs.length?'Nenhum TDR parado há mais de 30 dias.':'')});
  h+='</div>';
  h+=vgCardSvg('vg-atv-tdrs','Atividades e seus TDRs','Cada etiqueta é uma atividade, na cor da fase do TDR mais avançado · contorno vermelho = sem TDR · clique para ver os TDRs',
    D.atv.length?etqs:vgVazio('Nenhuma atividade cadastrada.','info'),
    {leg:legFases,leit:nSem?'<span class="er">'+nSem+' atividade'+(nSem>1?'s':'')+' sem TDR</span>, sem dinheiro comprometido.':(D.atv.length?'Todas as atividades têm TDR.':'')});

  document.getElementById('pane-operacional').innerHTML = h;
  _POP_DATA.topComp=topComp;
  _POP_DATA.atvTdrs=atvTdrs;
  _POP_DATA.respNomes=respNomes;

  setTimeout(function(){
    var topPct=topComp.map(function(s){return parseFloat(s.pct_comprometido||0);});
    var maxPct=Math.max(120,Math.ceil(Math.max.apply(null,topPct.concat([0]))/10)*10);
    mkChart('ch-top-comp',{type:'bar',data:{labels:topComp.map(function(s){return s.codigo;}),datasets:[
      vgDs('% comprometido',topPct,topComp.map(function(s){return (SAL_ST[s.status_saldo]||SAL_ST.ok)[3];}),{maxBarThickness:18})
    ]},options:vgOptH({max:maxPct,mono:true,padR:120,xfmt:function(v){return v+'%';},ref:{x:100,zona:true},
      fim:function(i){var s=topComp[i];return D_PCT(topPct[i])+'  '+(SAL_ST[s.status_saldo]||SAL_ST.ok)[0];},
      tt:{label:function(c){var s=topComp[c.dataIndex];return ' '+D_PCT(c.raw)+' · '+D_USD(s.comprometido_usd)+' de '+D_USD(s.orcamento_usd);}}}),
      _tabela:function(){return '<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>Atividade</th><th class="n">Orçamento</th><th class="n">Comprometido</th><th class="n">%</th><th>Situação</th></tr></thead><tbody>'
        +topComp.map(function(s){return '<tr><td><span class="vg-cod">'+esc(s.codigo)+'</span></td><td class="n">'+D_USD(s.orcamento_usd)+'</td><td class="n">'+D_USD(s.comprometido_usd)+'</td><td class="n">'+D_PCT(s.pct_comprometido)+'</td><td>'+vgPillSaldo(s.status_saldo)+'</td></tr>';}).join('')+'</tbody></table></div>';}});
    addPopupToChart('ch-top-comp',_popTopComp);
  },50);
}

// ─────────────────────────────────────────────────────────
// PAINEL — SALDO DE ORÇAMENTO POR ATIVIDADE (coord/super_admin)
// Orçamento → Comprometido (TDRs) → Firmado (c/ contrato) → Saldo livre
// ─────────────────────────────────────────────────────────
var _saldoRows=[], _firmSet={};
// Cores fixas só da janela de impressão (documento claro à parte); a tela usa os tokens de SAL_ST
var SALDO_COR={firm:'#047857',afirm:'#F59E0B',livre:'#94A3B8',exc:'#DC2626'};
var STAT_COR={ok:'#10B981',atencao:'#FACC15',critico:'#F97316',extrapolado:'#B91C1C',sem_orcamento:'#D1D5DB'};
var STAT_LBL={ok:'OK',atencao:'Atenção',critico:'Crítico',extrapolado:'Estourado',sem_orcamento:'Sem orçamento'};
var STAT_ICO={ok:'✓',atencao:'!',critico:'▲',extrapolado:'✕',sem_orcamento:'–'};

function renderSaldo(){
  // TDRs firmados = os que já têm contrato vinculado (contratos.tdr_id)
  _firmSet={};
  D.contr.forEach(function(c){ if(c.tdr_id) _firmSet[c.tdr_id]=true; });

  // Uma linha por atividade a partir da view vw_saldo_atividade
  // (comprometido = Σ valor_usd dos TDRs + contrato acima do TDR, já debitado no razão — rem_08)
  _saldoRows = D.sal.map(function(s){
    var tdrsAtv = D.tdrs.filter(function(t){ return t.atividade_id===s.id && t.status!=='cancelado'; });
    // o excedente de contrato é valor firmado (não "a firmar")
    var lib = parseFloat(s.liberado_usd||0);   // devolvido à atividade (encerramento/rescisão de contrato, economia de TDR)
    var firmado = tdrsAtv.reduce(function(acc,t){ return acc + (_firmSet[t.id] ? parseFloat(t.valor_usd||0) : 0); }, 0)
                + parseFloat(s.excedente_contrato_usd||0)
                - parseFloat(s.variacao_cambial_usd||0)   // variação cambial dos TDRs fechados (custo real em dólar)
                - lib;                                    // o liberado sai do contratado: não vai mais ser gasto
    var orc  = parseFloat(s.orcamento_usd||0);
    // comprometido LÍQUIDO: o livre fica igual ao saldo_livre_usd oficial (orçamento − comprometido + liberado)
    var comp = parseFloat(s.comprometido_usd||0) - lib;
    firmado = Math.max(0, Math.min(firmado, comp));
    return {
      id:s.id, codigo:s.codigo||'—', nome:s.nome_pt||'',
      orc:orc, comp:comp, firmado:firmado, aFirmar:Math.max(0,comp-firmado), lib:lib,
      livre:Math.max(0,orc-comp), status:s.status_saldo||'ok',
      pctComp: orc>0 ? comp/orc*100 : 0,
      nTdrs: tdrsAtv.length, nFirmados: tdrsAtv.filter(function(t){return _firmSet[t.id];}).length
    };
  }).filter(function(r){ return r.orc>0 || r.comp>0; })
    .sort(function(a,b){ return b.pctComp - a.pctComp; });

  var rows=_saldoRows;
  var tOrc  = rows.reduce(function(s,r){return s+r.orc;},0);
  var tComp = rows.reduce(function(s,r){return s+r.comp;},0);
  var tFirm = rows.reduce(function(s,r){return s+r.firmado;},0);
  var tAfirm= Math.max(0,tComp-tFirm);
  var tLivre= Math.max(0,tOrc-tComp);
  var tExc  = Math.max(0,tComp-tOrc);
  var nFirmTdrs = rows.reduce(function(s,r){return s+r.nFirmados;},0);
  var nExtra = rows.filter(function(r){return r.comp>r.orc;}).length;

  var statOrder=['ok','atencao','critico','extrapolado','sem_orcamento'];
  var statCnt={}; statOrder.forEach(function(k){statCnt[k]=0;});
  rows.forEach(function(r){ if(statCnt[r.status]===undefined)statCnt[r.status]=0; statCnt[r.status]++; });

  var h='<div class="vg-acoes">'
    +'<button type="button" class="vg-btn" onclick="abrirRelatorioA4Saldo()">'+vgIc('doc')+'Relatório A4</button>'
    +'<button type="button" class="vg-btn" onclick="imprimirPainelSaldo()">'+vgIc('imprimir')+'Imprimir painel</button>'
    +'<button type="button" class="vg-btn pri" onclick="exportSaldoExcel()">'+vgIc('planilha')+'Exportar Excel</button>'
    +'</div>';

  h+='<div class="vg-kpis">'
    +vgKpi('moeda','Orçamento total',D_USDc(tOrc),rows.length+' atividades')
    +vgKpi('fluxo','Comprometido (TDRs − liberado)',D_USDc(tComp),D_PCT(tOrc>0?tComp/tOrc*100:0)+' do orçamento',vgMeter([[tOrc>0?tComp/tOrc*100:0,'--vg-comp']]))
    +vgKpi('check','Firmado em contrato',D_USDc(tFirm),D_PCT(tComp>0?tFirm/tComp*100:0)+' do comprometido · '+nFirmTdrs+' TDRs',vgMeter([[tComp>0?tFirm/tComp*100:0,'--vg-pago']]))
    +vgKpi('balanca','Saldo livre','<span class="'+(tLivre<=0?'vg-v-erro':'')+'">'+D_USDc(tLivre)+'</span>',
      D_PCT(tOrc>0?tLivre/tOrc*100:0)+' do orçamento'+(nExtra>0?' · <span class="vg-v-erro">'+nExtra+' acima do orçamento</span>':''))
    +'</div>';

  var legSaldo=[['--vg-pago','Firmado',D_USDc(tFirm)],['--vg-comp','A firmar',D_USDc(tAfirm)],['--vg-livre','Saldo livre',D_USDc(tLivre)]];
  if(tExc>0) legSaldo.push(['--vg-exc','Excedente',D_USDc(tExc)]);
  h+='<div class="vg-g2">';
  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Composição do orçamento do portfólio</h3><div class="vg-sub">Como o orçamento total se divide hoje</div></div></div>'
    +vgCompBar([[tFirm,'--vg-pago','Firmado'],[tAfirm,'--vg-comp','A firmar'],[tLivre,'--vg-livre','Saldo livre'],[tExc,'--vg-exc','Excedente']],Math.max(tOrc,tComp),null,'Composição do orçamento do portfólio')
    +vgLeg(legSaldo)+'</div>';
  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Atividades por situação do saldo</h3><div class="vg-sub">Consumo do orçamento pelos TDRs</div></div></div>'
    +'<div style="display:flex;flex-direction:column;gap:8px">';
  statOrder.forEach(function(k){
    if(!statCnt[k])return;
    var pct=rows.length>0?statCnt[k]/rows.length*100:0;
    h+='<div style="display:grid;grid-template-columns:118px minmax(0,1fr) 30px;gap:10px;align-items:center">'+vgPillSaldo(k)
      +'<div class="vg-meter" style="height:8px"><i style="width:'+pct.toFixed(1)+'%;background:var('+SAL_ST[k][3]+')"></i></div>'
      +'<span class="mono" style="text-align:right;color:var(--txt)">'+statCnt[k]+'</span></div>';
  });
  h+='<div class="vg-nota">Atenção ≥ 75% · Crítico ≥ 95% · Estourado acima de 100% do orçamento comprometido</div></div></div>';
  h+='</div>';

  // Régua de consumo: uma marca por atividade conforme o % do orçamento já em TDR (substitui o quadrante de bolhas)
  var nEst=statCnt.extrapolado||0, nCri=statCnt.critico||0, nAte=statCnt.atencao||0;
  var lReg=[]; if(nEst)lReg.push('<span class="er">'+nEst+' estourada'+(nEst>1?'s':'')+'</span>'); if(nCri)lReg.push('<span class="al">'+nCri+' crítica'+(nCri>1?'s':'')+'</span>'); if(nAte)lReg.push(nAte+' em atenção');
  h+=vgCardSvg('vg-regua','Régua de consumo','Onde cada atividade está em relação ao próprio orçamento · clique num ponto para detalhes','',
    {leg:vgLeg(statOrder.filter(function(k){return statCnt[k];}).map(function(k){return [SAL_ST[k][3],SAL_ST[k][0],String(statCnt[k]),true];})),
     leit:lReg.length?'Atividades acima de 75%: '+lReg.join(', ')+'.':'Nenhuma atividade acima de 75% do orçamento.'});
  VG_CLICK['vg-regua']=function(i){ return _popSaldoRow(_saldoRows[i]); };
  VG_TAB['vg-regua']=function(){ return vgTabHtml(['Atividade','#Orçamento','#% comprometido','#Saldo livre','Situação'],
    rows.map(function(r){return ['<span class="vg-cod">'+esc(r.codigo)+'</span> '+esc(r.nome),D_USD(r.orc),D_PCT(r.pctComp),D_USD(r.orc-r.comp),vgPillSaldo(r.status)];})); };

  // Saldo por atividade, com filtro por situação
  var legBar=vgLeg([['--vg-pago','Firmado'],['--vg-comp','A firmar'],['--vg-livre','Saldo livre'],['--vg-exc','Acima do orçamento']]);
  var filtros=[['todas','Todas',rows.length]].concat(['extrapolado','critico','atencao'].filter(function(k){return statCnt[k];}).map(function(k){return [k,SAL_ST[k][0],statCnt[k]];}));
  if(!filtros.some(function(f){return f[0]===_saldoFiltro;})) _saldoFiltro='todas';
  h+=vgCardGraf('ch-saldo-atv','Saldo de orçamento por atividade','Firmado + a firmar + saldo livre, em US$ · ordenado por % comprometido · clique para detalhes',Math.max(rows.length*26+50,200),
    {leg:legBar,extra:filtros.length>1?'<div class="vg-fchips" role="group" aria-label="Filtrar por situação">'+filtros.map(function(f){
      return '<button type="button" data-f="'+f[0]+'" aria-pressed="'+(f[0]===_saldoFiltro)+'" onclick="vgSaldoFiltrar(\''+f[0]+'\')">'+esc(f[1])+' <span class="mono">'+f[2]+'</span></button>';}).join('')+'</div>':''});

  if(!rows.length) h='<div class="empty-state"><div class="empty-state-msg">Nenhuma atividade com orçamento cadastrado.</div></div>';
  document.getElementById('pane-saldo').innerHTML=h;
  if(!rows.length)return;
  vgReguaDesenhar();
  VG_RESIZE['vg-regua']=vgReguaDesenhar;

  setTimeout(vgSaldoBarras,50);
}

var _saldoFiltro='todas';
window.vgSaldoFiltrar=function(k){
  _saldoFiltro=k;
  document.querySelectorAll('#pane-saldo .vg-fchips button').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.f===k)); });
  vgSaldoBarras();
};
function vgSaldoBarras(){
  var rows=_saldoFiltro==='todas'?_saldoRows:_saldoRows.filter(function(r){return r.status===_saldoFiltro;});
  var wrap=document.getElementById('ch-saldo-atv-wrap'); if(!wrap)return;
  wrap.style.height=Math.max(rows.length*26+50,120)+'px';
  var dsFirm=rows.map(function(r){return Math.min(r.firmado,r.orc);});
  var dsAfirm=rows.map(function(r){return Math.max(0,Math.min(r.comp,r.orc)-Math.min(r.firmado,r.orc));});
  var dsLivre=rows.map(function(r){return Math.max(0,r.orc-r.comp);});
  var dsExc=rows.map(function(r){return Math.max(0,r.comp-r.orc);});
  var g=Object.assign({maxBarThickness:16,borderRadius:3},VG_GAP);
  mkChart('ch-saldo-atv',{type:'bar',data:{labels:rows.map(function(r){return r.codigo;}),datasets:[
    vgDs('Firmado',dsFirm,'--vg-pago',g),vgDs('A firmar',dsAfirm,'--vg-comp',g),
    vgDs('Saldo livre',dsLivre,'--vg-livre',g),vgDs('Excedente',dsExc,'--vg-exc',g)
  ]},options:vgOptH({stacked:true,mono:true,padR:120,
    fim:function(i){var r=rows[i];return D_PCT(r.pctComp)+'  '+(SAL_ST[r.status]||SAL_ST.ok)[0];},
    tt:{label:function(c){return ' '+c.dataset.label+': '+D_USD(c.raw);},
      footer:function(it){var r=rows[it[0].dataIndex];return 'Orçamento '+D_USD(r.orc)+' · comprometido '+D_PCT(r.pctComp);}}}),
    _fmt:function(v){return D_USD(v);},_rotulo:'Atividade',_nomes:rows.map(function(r){return r.codigo+' — '+r.nome;})});
  addPopupToChart('ch-saldo-atv',function(idx){return _popSaldoRow(rows[idx]);});
}
// desenha a régua na largura do cartão (redesenha ao mudar o tamanho da janela)
function vgReguaDesenhar(){
  var el=document.getElementById('vg-regua'); if(!el||!_saldoRows.length)return;
  var rows=_saldoRows, W=Math.max(320,Math.round(el.clientWidth||900)), L=12, R=22;
  var com=[]; rows.forEach(function(r,i){ if(r.pctComp>0)com.push(i); });
  var zero=rows.length-com.length;
  var maxP=Math.max(130,Math.ceil(Math.max.apply(null,com.map(function(i){return rows[i].pctComp;}).concat([0]))/10)*10+10);
  function X(p){ return L+Math.min(p,maxP)/maxP*(W-L-R); }
  var passo=13, pilha={}, pos=[];
  com.slice().sort(function(a,b){return rows[a].pctComp-rows[b].pctComp;}).forEach(function(i){
    var b=Math.round(X(rows[i].pctComp)/passo); pilha[b]=(pilha[b]||0)+1; pos.push([i,pilha[b]-1]); });
  var maxPilha=Math.max(1,Math.max.apply(null,Object.keys(pilha).map(function(k){return pilha[k];}).concat([1])));
  var top=34, base=top+maxPilha*passo+6, H=base+44, s='';
  s+='<rect x="'+X(75).toFixed(1)+'" y="18" width="'+(X(95)-X(75)).toFixed(1)+'" height="'+(base-18)+'" style="fill:var(--vg-s-atencao);opacity:.09"/>';
  s+='<rect x="'+X(95).toFixed(1)+'" y="18" width="'+(X(100)-X(95)).toFixed(1)+'" height="'+(base-18)+'" style="fill:var(--vg-s-critico);opacity:.14"/>';
  s+='<rect x="'+X(100).toFixed(1)+'" y="18" width="'+(X(maxP)-X(100)).toFixed(1)+'" height="'+(base-18)+'" style="fill:var(--vg-s-estourado);opacity:.09"/>';
  if(W>=520){ s+=vgT((X(75)+X(95))/2,31,'atenção',{a:'middle',c:'var(--vg-s-atencao)',w:600}); s+=vgT((X(100)+X(maxP))/2,31,'estourado',{a:'middle',c:'var(--vg-s-estourado)',w:600}); }
  pos.forEach(function(p){ var r=rows[p[0]], st=SAL_ST[r.status]||SAL_ST.ok;
    s+='<circle cx="'+X(r.pctComp).toFixed(1)+'" cy="'+(base-8-p[1]*passo)+'" r="6"'+vgClicavel('vg-regua',p[0],r.codigo+': '+D_PCT(r.pctComp)+' do orçamento em TDR, '+st[0])
      +' style="fill:var('+st[3]+');stroke:var(--sup);stroke-width:1.5"><title>'+esc(r.codigo+' — '+(r.nome||'').substring(0,60)+' · '+D_PCT(r.pctComp))+'</title></circle>'; });
  s+=vgLn(L,base,W-R,base,'var(--lin-forte)');
  [0,25,50,75,100,maxP].concat(W>=640?[95]:[]).forEach(function(p){ s+=vgT(X(p),base+16,p+'%',{a:'middle',n:true,c:'var(--txt-3)'}); });
  s+=vgT(L,base+36,'cada ponto é uma atividade · posição = % do orçamento já em TDR'+(zero?' · '+zero+' sem nada comprometido fora da régua':''),{c:'var(--txt-3)'});
  el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Régua de consumo do orçamento por atividade">'+s+'</svg>';
}
// gráficos desenhados na largura do cartão: redesenha ao mudar o tamanho da janela
var VG_RESIZE={}, _vgResizeT=null;
window.addEventListener('resize',function(){ clearTimeout(_vgResizeT); _vgResizeT=setTimeout(function(){
  Object.keys(VG_RESIZE).forEach(function(k){ try{ VG_RESIZE[k](); }catch(e){} }); },150); });

function _popSaldoRow(row){
  if(!row)return null;
  var html=_popRows([
    ['Orçamento',D_USD(row.orc)],
    ['Comprometido',D_USD(row.comp)+' ('+D_PCT(row.pctComp)+')'],
    ['Firmado (contrato)',D_USD(row.firmado)+' · '+row.nFirmados+' TDR(s)'],
    ['A firmar',D_USD(row.aFirmar)],
    ['Liberado à atividade',row.lib?D_USD(row.lib)+' · já descontado do comprometido':'—'],
    ['Saldo livre',D_USD(row.orc-row.comp)],
    ['Situação',vgPillSaldo(row.status)]
  ]);
  var tdrsAtv=D.tdrs.filter(function(t){return t.atividade_id===row.id && t.status!=='cancelado';})
    .sort(function(a,b){return parseFloat(b.valor_usd||0)-parseFloat(a.valor_usd||0);});
  html+=_popSec('TDRs ('+tdrsAtv.length+')');
  html+=_popList(tdrsAtv.slice(0,8).map(function(t){
    var firm=_firmSet[t.id];
    return _popCod(t.numero)+' '+D_USD(t.valor_usd||0)+' '+(firm?'<span class="vg-pill vg-p-ok">'+vgIc('check','p')+'firmado</span>':'<span class="vg-pill vg-p-ne">a firmar</span>');
  }));
  if(tdrsAtv.length>8)html+='<div class="cpop-empty">... e mais '+(tdrsAtv.length-8)+'</div>';
  return {title:row.codigo+(row.nome?' — '+row.nome.substring(0,26):''), html:html, color:(SAL_ST[row.status]||SAL_ST.ok)[3]};
}

// Totais do painel de saldo (reusado por KPI/export/impressão)
function _saldoTot(){
  var t={tOrc:0,tComp:0,tFirm:0};
  _saldoRows.forEach(function(r){ t.tOrc+=r.orc; t.tComp+=r.comp; t.tFirm+=r.firmado; });
  t.tAfirm=Math.max(0,t.tComp-t.tFirm);
  t.tLivre=Math.max(0,t.tOrc-t.tComp);
  t.tExc=Math.max(0,t.tComp-t.tOrc);
  t.nExtra=_saldoRows.filter(function(r){return r.comp>r.orc;}).length;
  return t;
}

function _saldoAviso(msg,tipo){ if(typeof toast==='function')toast(msg,tipo||'info'); else alert(msg); }

// Exporta os dados do painel para Excel (.xlsx) — valores numéricos p/ somar no Excel
async function exportSaldoExcel(){
  try{ await dimaLib('xlsx'); }catch(e){ _saldoAviso(e.message,'error'); return; }
  if(!_saldoRows.length){ _saldoAviso('Nenhum dado para exportar.','warning'); return; }
  var r2=function(v){return Math.round(parseFloat(v||0));};
  var aoa=[['Código','Atividade','Orçamento (USD)','Comprometido (USD)','Firmado (USD)','A firmar (USD)','Saldo livre (USD)','% Comprometido','Status','TDRs','TDRs firmados']];
  _saldoRows.forEach(function(r){
    aoa.push([r.codigo, r.nome, r2(r.orc), r2(r.comp), r2(r.firmado), r2(r.aFirmar), r2(r.orc-r.comp), Math.round(r.pctComp*10)/10, STAT_LBL[r.status]||r.status, r.nTdrs, r.nFirmados]);
  });
  var t=_saldoTot();
  aoa.push([]);
  aoa.push(['TOTAL GERAL','', r2(t.tOrc), r2(t.tComp), r2(t.tFirm), r2(t.tAfirm), r2(t.tOrc-t.tComp), t.tOrc>0?Math.round(t.tComp/t.tOrc*1000)/10:0,'','','']);
  var ws=XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols']=[{wch:10},{wch:46},{wch:16},{wch:17},{wch:14},{wch:14},{wch:15},{wch:13},{wch:14},{wch:7},{wch:12}];
  var wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Saldo por Atividade');
  XLSX.writeFile(wb, 'saldo_orcamento_atividade_'+new Date().toISOString().slice(0,10)+'.xlsx');
}

// Abre o relatório "Saldo de Orçamento por Atividade (TDRs)" (A4) — mesmo padrão robusto do
// Imprimir Painel (janela local, sem depender do carregamento de outra página inteira). Usa a
// MESMA lógica de cálculo/HTML de js/relatorio-saldo-atividade.js (compartilhada com a Central
// de Relatórios), garantindo que o conteúdo é sempre idêntico ao relatório oficial.
async function abrirRelatorioA4Saldo(){
  // Folha A4 padrão (js/folha-a4.js): a aba abre antes do await, senão o navegador bloqueia
  var win = FolhaA4.janela();
  if(!win){ _saldoAviso('Permita pop-ups neste site para gerar o relatório.','warning'); return; }
  try{
    var fornById = {};
    (D.forns||[]).forEach(function(f){ fornById[f.id]=f; });
    var contrByTdr = {};
    (D.contr||[]).forEach(function(c){ if(!c.tdr_id) return; (contrByTdr[c.tdr_id]=contrByTdr[c.tdr_id]||[]).push({id:c.id,numero:c.numero,valor_total_brl:c.valor_total_brl,status:c.status,fornecedor:fornById[c.fornecedor_id]?{nome:fornById[c.fornecedor_id].nome,tipo:fornById[c.fornecedor_id].tipo}:null}); });
    var encByAtv = {};
    (D.encerr||[]).forEach(function(e){ if(!e.atividade_id) return; (encByAtv[e.atividade_id]=encByAtv[e.atividade_id]||[]).push({tdr_id:e.tdr_id,contrato_id:e.contrato_id,tipo:e.tipo,valor_liberado_brl:e.valor_liberado_brl,valor_liberado_usd:e.valor_liberado_usd,status:e.status}); });
    var tdrsByAtv = {};
    (D.tdrs||[]).forEach(function(t){ (tdrsByAtv[t.atividade_id]=tdrsByAtv[t.atividade_id]||[]).push({id:t.id,numero:t.numero,valor_brl:t.valor_brl,valor_usd:t.valor_usd,status:t.status,execucao_direta:t.execucao_direta,contratos:contrByTdr[t.id]||[]}); });
    var rows = (D.atv||[]).map(function(a){
      var res = (D.res||[]).find(function(r){return r.id===a.resultado_id;});
      var sal = (D.sal||[]).find(function(s){return s.id===a.id;});
      return { codigo:a.codigo, nome_pt:a.nome_pt, orcamento_usd:a.orcamento_usd, orcamento_original_usd:a.orcamento_original_usd, excedente_contrato_usd: sal?sal.excedente_contrato_usd:0, variacao_cambial_usd: sal?sal.variacao_cambial_usd:0, resultado: res?{codigo:res.codigo}:null, tdrs: tdrsByAtv[a.id]||[], encerramentos: encByAtv[a.id]||[] };
    });
    var resps = await Promise.all([
      db.from('cotacoes_usd').select('cotacao').order('data_ref',{ascending:false}).limit(1),
      db.from('vw_tdr_execucao_direta').select('*')
    ]);
    var cotResp = resps[0];
    var taxa = parseFloat((cotResp.data && cotResp.data[0] && cotResp.data[0].cotacao) || 0);
    var direta = {};
    (resps[1].data||[]).forEach(function(x){ direta[x.tdr_id]=x; });
    var corpo = gerarRelatorioSaldoAtividadeHTML(rows, taxa, direta);
    FolhaA4.escrever(win, { titulo: 'Saldo de Orçamento por Atividade (TDRs)', selo: 'ATIVIDADES', tema: 'atividades', corpo: corpo, paisagem: true });
  } catch(e){
    win.document.open();
    win.document.write('<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;color:#991B1B;padding:40px">Erro ao gerar o relatório: '+esc(e&&e.message||String(e))+'</body>');
    win.document.close();
    _saldoAviso('Erro ao gerar o relatório A4: '+(e&&e.message||e),'error');
  }
}
window.abrirRelatorioA4Saldo = abrirRelatorioA4Saldo;

// Abre uma versão imprimível do painel (como exibido na tela) — 100% HTML nativo (sem imagens), pagina sem cortes
function imprimirPainelSaldo(){
  if(!_saldoRows.length){ _saldoAviso('Nenhum dado para imprimir.','warning'); return; }
  var t=_saldoTot();
  var dt=new Date().toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
  var esc=function(s){return String(s==null?'':s).replace(/[&<>]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;'}[c];});};

  // Escala absoluta comum p/ as mini-barras (mesma lógica do gráfico da tela)
  var gmax=Math.max.apply(null,_saldoRows.map(function(r){return Math.max(r.orc,r.comp);}).concat([1]));
  function miniBar(r){
    var firmIn=Math.min(r.firmado,r.orc);
    var afirmIn=Math.max(0,Math.min(r.comp,r.orc)-firmIn);
    var livre=Math.max(0,r.orc-r.comp);
    var exc=Math.max(0,r.comp-r.orc);
    function s(v,c){var w=v/gmax*100;return w>0.1?'<span style="width:'+w.toFixed(2)+'%;background:'+c+'"></span>':'';}
    return '<span class="mb">'+s(firmIn,'#047857')+s(afirmIn,'#F59E0B')+s(livre,'#94A3B8')+s(exc,'#DC2626')+'</span>';
  }

  var linhas=_saldoRows.map(function(r){
    var estour=r.comp>r.orc;
    return '<tr>'
      +'<td class="c mono">'+esc(r.codigo)+'</td><td>'+esc(r.nome||'')+'</td>'
      +'<td class="n">'+D_USD(r.orc)+'</td><td class="n">'+D_USD(r.comp)+'</td>'
      +'<td class="n">'+D_USD(r.firmado)+'</td><td class="n">'+D_USD(r.aFirmar)+'</td>'
      +'<td class="n" style="font-weight:700;color:'+(estour?'#B91C1C':'#065F46')+'">'+D_USD(r.orc-r.comp)+'</td>'
      +'<td class="c">'+D_PCT(r.pctComp)+'</td><td class="c">'+(STAT_LBL[r.status]||r.status)+'</td>'
      +'<td>'+miniBar(r)+'</td></tr>';
  }).join('');

  // Termômetro do portfólio (composição do orçamento)
  var den=Math.max(t.tOrc,t.tComp)||1;
  function segTop(v,c){var w=v/den*100;return w>0?'<div style="width:'+w.toFixed(2)+'%;background:'+c+'"></div>':'';}
  var thermo='<div class="bar30">'+segTop(t.tFirm,'#047857')+segTop(t.tAfirm,'#F59E0B')+segTop(t.tLivre,'#94A3B8')+segTop(t.tExc,'#DC2626')+'</div>'
    +'<div class="leg">'
    +'<span><i style="background:#047857"></i>Firmado '+D_USD(t.tFirm)+'</span>'
    +'<span><i style="background:#F59E0B"></i>A firmar '+D_USD(t.tAfirm)+'</span>'
    +'<span><i style="background:#94A3B8"></i>Saldo livre '+D_USD(t.tLivre)+'</span>'
    +(t.tExc>0?'<span><i style="background:#DC2626"></i>Excedente '+D_USD(t.tExc)+'</span>':'')
    +'</div>';

  // Status das atividades
  var statOrder=['ok','atencao','critico','extrapolado','sem_orcamento'];
  var statCnt={}; statOrder.forEach(function(k){statCnt[k]=0;});
  _saldoRows.forEach(function(r){ if(statCnt[r.status]===undefined)statCnt[r.status]=0; statCnt[r.status]++; });
  var statHtml=statOrder.filter(function(k){return statCnt[k];}).map(function(k){
    var pct=_saldoRows.length?statCnt[k]/_saldoRows.length*100:0;
    return '<div class="strow"><span class="stico" style="background:'+STAT_COR[k]+'">'+STAT_ICO[k]+'</span>'
      +'<span class="stlbl">'+STAT_LBL[k]+'</span>'
      +'<span class="stbarwrap"><span class="stbar" style="width:'+pct.toFixed(1)+'%;background:'+STAT_COR[k]+'"></span></span>'
      +'<span class="stn">'+statCnt[k]+'</span></div>';
  }).join('');

  // Folha A4 padrão (js/folha-a4.js); o CSS do painel é escopado em .doc-body pela FolhaA4
  var css=''
    +'.mono{font-family:"DM Mono",Consolas,monospace}'
    +'.kpis{display:flex;gap:10px;margin-bottom:14px}.kpi{flex:1;border:1px solid #E5E7EB;border-radius:8px;padding:9px 12px}'
    +'.kpi .l{font-size:9px;font-weight:700;text-transform:uppercase;color:#6B7280}.kpi .v{font-size:16px;font-weight:800;margin-top:3px}'
    +'.summary{display:flex;gap:14px;margin-bottom:16px}.card{flex:1;border:1px solid #E5E7EB;border-radius:8px;padding:11px 13px}'
    +'.card h2{font-size:11px;margin:0 0 9px;color:#1F4E2C;text-transform:uppercase;letter-spacing:.04em}'
    +'.bar30{display:flex;height:22px;border-radius:5px;overflow:hidden;background:#F3F4F6;gap:1px}'
    +'.leg{display:flex;flex-wrap:wrap;gap:12px;margin-top:9px;font-size:10px}.leg span{display:flex;align-items:center;gap:5px}.leg i{width:11px;height:11px;border-radius:3px;display:inline-block}'
    +'.strow{display:flex;align-items:center;gap:9px;margin-bottom:7px}.stico{width:17px;height:17px;border-radius:4px;color:#fff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0}'
    +'.stlbl{width:84px;flex-shrink:0;color:#374151}.stbarwrap{flex:1;height:13px;background:#F3F4F6;border-radius:4px;overflow:hidden}.stbar{display:block;height:100%;border-radius:4px}.stn{width:22px;text-align:right;font-weight:700;flex-shrink:0}'
    +'table{width:100%;border-collapse:collapse;font-size:10px}th{background:#1F4E2C;color:#fff;padding:6px 7px;text-align:left;font-size:9px;text-transform:uppercase}'
    +'td{padding:5px 7px;border-bottom:1px solid #E5E7EB;vertical-align:middle}td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}td.c{text-align:center;white-space:nowrap}'
    +'.mb{display:flex;height:9px;width:150px;border-radius:2px;overflow:hidden;background:#F3F4F6}.mb span{display:block;height:100%}'
    +'tfoot td{font-weight:800;border-top:2px solid #1F4E2C;background:#F0F7F2}'
    +'.foot{margin-top:12px;font-size:9px;color:#9CA3AF}';
  var corpo=''
    +'<div class="kpis">'
    +'<div class="kpi"><div class="l">Orçamento total</div><div class="v" style="color:#2563EB">'+D_USD(t.tOrc)+'</div></div>'
    +'<div class="kpi"><div class="l">Comprometido (TDRs − liberado)</div><div class="v" style="color:#B45309">'+D_USD(t.tComp)+'</div></div>'
    +'<div class="kpi"><div class="l">Firmado em contrato</div><div class="v" style="color:#047857">'+D_USD(t.tFirm)+'</div></div>'
    +'<div class="kpi"><div class="l">Saldo livre</div><div class="v" style="color:'+(t.tLivre>0?'#059669':'#DC2626')+'">'+D_USD(t.tLivre)+'</div></div>'
    +'</div>'
    +'<div class="summary">'
    +'<div class="card"><h2>Composição do orçamento</h2>'+thermo+'</div>'
    +'<div class="card"><h2>Atividades por status</h2>'+statHtml+'</div>'
    +'</div>'
    +'<table><thead><tr><th>Cód.</th><th>Atividade</th><th>Orçamento</th><th>Comprometido</th><th>Firmado</th><th>A firmar</th><th>Saldo livre</th><th>% Comp.</th><th>Status</th><th>Distribuição</th></tr></thead>'
    +'<tbody>'+linhas+'</tbody>'
    +'<tfoot><tr><td class="c">—</td><td>TOTAL GERAL ('+_saldoRows.length+' atividades'+(t.nExtra?' · '+t.nExtra+' estouradas':'')+')</td><td class="n">'+D_USD(t.tOrc)+'</td><td class="n">'+D_USD(t.tComp)+'</td><td class="n">'+D_USD(t.tFirm)+'</td><td class="n">'+D_USD(t.tAfirm)+'</td><td class="n">'+D_USD(t.tLivre)+'</td><td class="c">'+D_PCT(t.tOrc>0?t.tComp/t.tOrc*100:0)+'</td><td></td><td></td></tr></tfoot>'
    +'</table>'
    +'<div class="foot">Comprometido = soma dos TDRs não cancelados · Firmado = TDRs já com contrato vinculado · Saldo livre = Orçamento − Comprometido. Distribuição: '
    +'<span style="color:#047857">■</span> firmado <span style="color:#F59E0B">■</span> a firmar <span style="color:#94A3B8">■</span> saldo livre <span style="color:#DC2626">■</span> excedente — barras em escala comum de valor.</div>'
    ;
  var win=FolhaA4.janela();
  if(!win){ _saldoAviso('Permita pop-ups neste site para gerar o relatório.','warning'); return; }
  FolhaA4.escrever(win, { titulo: 'Saldo de Orçamento por Atividade — painel', selo: 'ATIVIDADES', tema: 'atividades', corpo: corpo, css: css, paisagem: true });
}
window.imprimirPainelSaldo = imprimirPainelSaldo;
window.exportSaldoExcel = exportSaldoExcel;


// ─────────────────────────────────────────────────────────
// GUIA 3 — RESULTADOS × FINANCEIRO
// ─────────────────────────────────────────────────────────
function vgPctMeta(p){ return p>=80?['vg-p-ok','check','--ok']:p>=40?['vg-p-al','alerta','--alerta']:['vg-p-er','alerta','--erro']; }

// Dinheiro × metas (SVG na largura do cartão): x = % do orçamento pago, y = % médio das metas confirmado
var _dmDados=[];
function vgDinMetasDesenhar(){
  var el=document.getElementById('vg-din-metas'); if(!el)return;
  var pts=_dmDados.filter(function(d){return d.pMeta!=null&&d.orc>0;});
  if(!pts.length){ el.innerHTML=vgVazio('Sem resultados com orçamento e metas para comparar.','info'); return; }
  var W=Math.max(300,Math.round(el.clientWidth||520)), H=Math.round(Math.min(340,Math.max(240,W*.6)));
  var L=44,B=H-34,T=16,R=18;
  var mx=Math.min(100,Math.max(40,Math.ceil(Math.max.apply(null,pts.map(function(d){return Math.max(d.pPago,d.pMeta);}))/20)*20+10));
  function X(v){return L+Math.min(v,mx)/mx*(W-L-R);} function Y(v){return B-Math.min(v,mx)/mx*(B-T);}
  var s='<path d="M'+X(0)+','+Y(0)+' L'+X(mx)+','+Y(mx)+' L'+X(mx)+','+Y(0)+'Z" style="fill:var(--erro);opacity:.06"/>';
  var passo=mx<=60?10:20;
  for(var v=0;v<=mx;v+=passo){ s+=vgLn(L,Y(v),W-R,Y(v),'var(--vg-grade)')+vgT(L-6,Y(v)+4,v+'%',{a:'end',n:true,c:'var(--txt-3)'})+vgT(X(v),B+16,v+'%',{a:'middle',n:true,c:'var(--txt-3)'}); }
  s+=vgLn(X(0),Y(0),X(mx),Y(mx),'var(--txt-3)',{d:'4 4'});
  if(W>=420){ s+=vgT(X(mx)-6,Y(mx*.06),'gastou mais do que entregou',{a:'end',c:'var(--erro)',w:600}); s+=vgT(X(mx*.03),Y(mx*.93),'entregou mais do que gastou',{c:'var(--txt-2)',w:600}); }
  pts.forEach(function(d){ var i=_dmDados.indexOf(d);
    s+='<circle cx="'+X(d.pPago).toFixed(1)+'" cy="'+Y(d.pMeta).toFixed(1)+'" r="10"'+vgClicavel('vg-din-metas',i,d.k+': '+D_PCT(d.pPago)+' do orçamento pago, '+D_PCT(d.pMeta)+' das metas confirmado')
      +' style="fill:var('+vgResTok(d.k)+');stroke:var(--sup);stroke-width:2"><title>'+esc(d.k+' · '+D_PCT(d.pPago)+' pago · '+D_PCT(d.pMeta)+' das metas')+'</title></circle>'
      +vgT(X(d.pPago)+14,Y(d.pMeta)+4,esc(d.k),{c:'var(--txt)',w:700,s:12});
  });
  s+=vgT(L,H-2,'% do orçamento pago →',{c:'var(--txt-3)'})+vgT(L+2,T-4,'↑ % das metas confirmado',{c:'var(--txt-3)'});
  el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Percentual pago e percentual das metas por resultado">'+s+'</svg>';
}
function _popDinMetas(i){
  var d=_dmDados[i]; if(!d)return null;
  var html=_popRows([['Orçamento',D_USD(d.orc)],['Pago',D_USD(d.pago)+' ('+D_PCT(d.pPago)+')'],['Metas confirmadas',d.pMeta==null?'—':D_PCT(d.pMeta)+' em média'],['Indicadores com meta',d.nInd]]);
  return {title:d.k+(d.nome?' — '+d.nome.substring(0,30):''),html:html,color:vgResTok(d.k)};
}

// ── Ligações das atividades: atividade → indicador da Matriz → ODS e metas Kunming-Montreal ──
// Teia em colunas (computador) ou lista que se abre (celular e quem preferir). Só leitura: as ligações vêm
// de atividade_matriz e os vínculos ODS/KM de matriz_itens. Nó = data-tv="a:<id>|i:<id>|o:<n>|k:<n>".
var TEIA={sel:null,piv:'a',modo:null,d:null};
function teiaModo(){ if(TEIA.modo)return TEIA.modo; var m=null; try{ m=localStorage.getItem('vg_teia_modo'); }catch(e){}
  return m==='teia'||m==='lista'?m:(window.innerWidth<760?'lista':'teia'); }
function teiaNum(a,b){ return String(a||'').localeCompare(String(b||''),'pt-BR',{numeric:true}); }
function teiaDados(){
  var atv=(D.atv||[]).filter(function(a){return a.ativo!==false;}).sort(function(a,b){return teiaNum(a.codigo,b.codigo);});
  var its=(D.matrizItens||[]).slice().sort(function(a,b){return (a.ordem||0)-(b.ordem||0);});
  var pos={}; its.forEach(function(i){ var k=i.produto_codigo||'—'; pos[k]=(pos[k]||0)+1; i._cod=k+'·'+pos[k]; });
  var I={},A={},aI={},iA={},odsN={},kmN={};
  its.forEach(function(i){ I[i.id]=i; iA[i.id]=[]; (i.ods||[]).forEach(function(o){odsN[o]=1;}); (i.metas_km||[]).forEach(function(k){kmN[k]=1;}); });
  atv.forEach(function(a){ A[a.id]=a; aI[a.id]=[]; });
  (D.atvMatriz||[]).forEach(function(l){ if(!I[l.matriz_item_id]||!A[l.atividade_id])return; aI[l.atividade_id].push(l.matriz_item_id); iA[l.matriz_item_id].push(l.atividade_id); });
  atv.forEach(function(a){ aI[a.id].sort(function(x,y){return (I[x].ordem||0)-(I[y].ordem||0);}); });
  its.forEach(function(i){ iA[i.id].sort(function(x,y){return teiaNum(A[x].codigo,A[y].codigo);}); });
  var num=function(o){return Object.keys(o).sort(function(a,b){return a-b;});};
  return {atv:atv,its:its,I:I,A:A,aI:aI,iA:iA,ods:num(odsN),km:num(kmN)};
}
function teiaOdsCor(n){ var o=D.odsRefs&&D.odsRefs[n], c=o&&o.cor; return /^#[0-9a-f]{6}$/i.test(c||'')?c:'var(--vg-rx)'; }
function teiaOdsNome(n){ var o=D.odsRefs&&D.odsRefs[n]; return o&&o.titulo?o.titulo:'ODS '+n; }
function teiaKmNome(n){ var k=D.kmRefs&&D.kmRefs[n]; return k&&k.titulo?k.titulo:'Meta '+n; }
// ladrilho pequeno do ODS (ícone oficial) e da meta KM (assets/km/pt); com `botao`, abre o destaque em cubo
function teiaOdsChip(n,botao){ return OdsKm.chip('o',n,teiaOdsCor(n),teiaOdsNome(n),botao); }
function teiaKmChip(n,botao){ return OdsKm.chip('k',n,null,teiaKmNome(n),botao); }
function teiaOdsDesc(n){ var o=D.odsRefs&&D.odsRefs[n]; if(!o)return ''; var l=appState&&appState.idioma;
  return (l==='en'&&o.descricao_en)||(l==='es'&&o.descricao_es)||o.descricao||''; }
// ODS ou meta KM em destaque (js/ods-km-destaque.js): cubo que gira + janela com o que significa e o que liga no projeto
function teiaDestacar(id,origem,de){
  var T=TEIA.d||teiaDados(), t=id.charAt(0), v=id.slice(2), s=teiaCaminho(id), k=Object.keys(s);
  var its=k.filter(function(x){return x.charAt(0)==='i';}).map(function(x){return T.I[x.slice(2)];}).filter(Boolean)
    .sort(function(a,b){return teiaNum(a._cod,b._cod);});
  var nA=k.filter(function(x){return x.charAt(0)==='a';}).length, km=D.kmRefs&&D.kmRefs[v];
  OdsKm.destacar({
    tipo:t, n:v, cor:t==='o'?teiaOdsCor(v):null,
    rotulo:t==='o'?'Objetivo de Desenvolvimento Sustentável '+v:'Meta '+v+' · Marco Global Kunming-Montreal',
    titulo:t==='o'?teiaOdsNome(v):teiaKmNome(v),
    texto:t==='o'?teiaOdsDesc(v):(km&&km.resumo)||'',
    numeros:[{v:its.length,r:its.length===1?'indicador do projeto':'indicadores do projeto'},{v:nA,r:nA===1?'atividade ligada':'atividades ligadas'}],
    lista:its.length?its.slice(0,8).map(function(i){return {cod:i._cod,tx:i.indicador||'',fn:function(){location.href='matriz.html?indicador='+encodeURIComponent(i.id);}};})
      :[{tx:'Nenhum indicador do projeto está ligado a '+(t==='o'?'este ODS.':'esta meta.')}],
    mais:its.length>8?'e mais '+(its.length-8)+' indicador(es) — veja na Matriz':'',
    acoes:[{rotulo:'Ver o caminho na teia',pri:true,fn:function(){
        TEIA.sel=id; if(teiaModo()!=='teia'){ TEIA.modo='teia'; teiaDesenhar(); } else teiaMarcar();
        var el=document.getElementById('vg-teia'); if(el) el.scrollIntoView({block:'center',behavior:'smooth'}); }},
      {rotulo:'Abrir na Matriz',fn:function(){ location.href='matriz.html?'+(t==='o'?'ods=':'km=')+encodeURIComponent(v); }}],
    origem:origem, de:de
  });
}
function teiaResTok(r){ return r?vgResTok('R'+r):'--vg-rx'; }
// tudo o que está no caminho do nó escolhido
function teiaCaminho(id){
  var T=TEIA.d, s={}, t=id.charAt(0), v=id.slice(2); s[id]=1;
  function ind(iid,comAtv){ var i=T.I[iid]; s['i:'+iid]=1; (i.ods||[]).forEach(function(o){s['o:'+o]=1;}); (i.metas_km||[]).forEach(function(k){s['k:'+k]=1;});
    if(comAtv) T.iA[iid].forEach(function(a){s['a:'+a]=1;}); }
  if(t==='a') (T.aI[v]||[]).forEach(function(iid){ ind(iid,false); });
  else if(t==='i') ind(v,true);
  else T.its.forEach(function(i){ if(((t==='o'?i.ods:i.metas_km)||[]).indexOf(v)>=0){ s['i:'+i.id]=1; T.iA[i.id].forEach(function(a){s['a:'+a]=1;}); } });
  return s;
}
function teiaNome(id){ var T=TEIA.d, t=id.charAt(0), v=id.slice(2);
  if(t==='a'){ var a=T.A[v]; return (a.codigo||'')+' '+(a.nome_pt||''); }
  if(t==='i'){ var i=T.I[v]; return i._cod+' '+(i.indicador||''); }
  return t==='o'?'ODS '+v+' · '+teiaOdsNome(v):'Meta KM '+v+' · '+teiaKmNome(v); }
function teiaLeitura(){
  var el=document.getElementById('vg-teia-leit'), T=TEIA.d; if(!el||!T)return;
  if(TEIA.sel&&teiaModo()==='teia'){
    var s=teiaCaminho(TEIA.sel), k=Object.keys(s), c=function(p){return k.filter(function(x){return x.charAt(0)===p;});};
    var ods=c('o').map(function(x){return x.slice(2);}).sort(function(a,b){return a-b;}), km=c('k').map(function(x){return x.slice(2);}).sort(function(a,b){return a-b;});
    var ext='ok'.indexOf(TEIA.sel.charAt(0))>=0;   // partiu de um ODS ou meta: o caminho é indicadores e atividades
    el.innerHTML=esc(teiaNome(TEIA.sel))+' → '+c('i').length+' indicador(es) · '+c('a').length+' atividade(s)'
      +(ext?'':' · '+(ods.length?'ODS '+ods.join(', '):'nenhum ODS')+' · '+(km.length?'metas KM '+km.join(', '):'nenhuma meta KM'))
      +' <button type="button" class="vg-link" data-teia-limpar>Limpar</button>';
    return;
  }
  var aLig=T.atv.filter(function(a){return T.aI[a.id].length;}).length, iLig=T.its.filter(function(i){return T.iA[i.id].length;}).length;
  var sem=T.its.filter(function(i){return !T.iA[i.id].length;});
  el.innerHTML=aLig+' de '+T.atv.length+' atividades alimentam '+iLig+' dos '+T.its.length+' indicadores da Matriz.'
    +(sem.length?' <span class="al">Sem atividade: '+sem.map(function(i){return esc(i._cod+' '+(i.indicador||''));}).join('; ')+'.</span>':'');
}
// ladrilho de 16 px na teia: cor + número por baixo (se a imagem não carregar) e o ícone por cima
function teiaLadrilho(t,n,cor,x,y){
  return '<g class="tl"><rect x="'+x+'" y="'+(y-8).toFixed(1)+'" width="16" height="16" rx="2" style="fill:'+cor+'"/>'
    +'<text x="'+(x+8)+'" y="'+(y+3.5).toFixed(1)+'" text-anchor="middle" style="fill:#fff;font-size:9px;font-weight:700">'+esc(n)+'</text>'
    +'<image href="'+esc(OdsKm.src(t,n))+'" x="'+x+'" y="'+(y-8).toFixed(1)+'" width="16" height="16" preserveAspectRatio="xMidYMid slice"/></g>';
}
// Teia em colunas, desenhada na largura do cartão
function teiaDesenhar(){
  var el=document.getElementById('vg-teia'); if(!el)return;
  var T=TEIA.d=teiaDados();
  document.querySelectorAll('[data-teia-modo]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.teiaModo===teiaModo())); });
  if(!T.its.length){ el.innerHTML=vgVazio('Nenhum indicador na Matriz de Resultados.','info'); teiaLeitura(); return; }
  var card=el.closest('.vg-card'); if(card) card.classList.toggle('vg-teia-lista',teiaModo()==='lista');
  if(teiaModo()==='lista'){ el.innerHTML=teiaLista(T); teiaLeitura(); return; }
  var W=Math.max(640,Math.round(el.clientWidth||900)), RH=18, TOP=34;
  var nR=Math.max(T.its.length,T.atv.length,T.ods.length+T.km.length+2);
  var H=TOP+nR*RH+6, base=H-6;
  var xAd=Math.round(W*.25)+6, xId=Math.round(W*.32)+6, wI=Math.round(W*.34), xIo=xId+8+wI+4, xR=Math.round(W*.80), wR=W-xR-26;
  var cA=Math.floor((xAd-12)/6.1), cI=Math.floor(wI/6.1), cR=Math.floor(wR/6.1);
  function corta(t,n){ t=String(t||''); return t.length>n?t.slice(0,Math.max(1,n-1)).trimEnd()+'…':t; }
  function yDe(k,n,ini,fim){ return n<=1?ini:ini+k*(fim-ini)/(n-1); }
  var Y={}, s='', ls='';
  var y0=TOP+RH/2, yF=base-RH/2;
  T.atv.forEach(function(a,k){ Y['a:'+a.id]=yDe(k,T.atv.length,y0,yF); });
  T.its.forEach(function(i,k){ Y['i:'+i.id]=yDe(k,T.its.length,y0,yF); });
  T.ods.forEach(function(o,k){ Y['o:'+o]=y0+k*RH; });
  var yK0=y0+(T.ods.length+2)*RH;
  T.km.forEach(function(m,k){ Y['k:'+m]=yK0+k*RH; });
  function no(id,rot,x,w,y,corpo){ return '<g class="n" data-tv="'+id+'" tabindex="0" role="button" aria-pressed="false" aria-label="'+esc(rot)+'">'
    +'<rect class="fx" x="'+x+'" y="'+(y-RH/2+1).toFixed(1)+'" width="'+w+'" height="'+(RH-2)+'" rx="3"/>'+corpo+'<title>'+esc(rot)+'</title></g>'; }
  function txt(x,y,t,o){ o=o||{}; return '<text x="'+x+'" y="'+(y+4).toFixed(1)+'"'+(o.a?' text-anchor="'+o.a+'"':'')+' style="fill:'+(o.c||'var(--txt-2)')+';font-size:11.5px'+(o.w?';font-weight:'+o.w:'')+'">'+t+'</text>'; }
  function curva(id1,x1,id2,x2,cor){ var y1=Y[id1],y2=Y[id2],m=(x1+x2)/2;
    return '<path class="l" data-a="'+id1+'" data-b="'+id2+'" style="--lc:'+cor+'" d="M'+x1+' '+y1.toFixed(1)+'C'+m+' '+y1.toFixed(1)+','+m+' '+y2.toFixed(1)+','+x2+' '+y2.toFixed(1)+'"/>'; }
  // cabeçalhos
  s+=txt(0,14,'Atividades',{c:'var(--txt)',w:600})+txt(xId-4,14,'Indicadores da Matriz',{c:'var(--txt)',w:600})+txt(xR,14,'ODS',{c:'var(--txt)',w:600})
    +txt(xR,yK0-RH-6,'Metas Kunming-Montreal',{c:'var(--txt)',w:600});
  // atividades
  T.atv.forEach(function(a){ var id='a:'+a.id, y=Y[id], lig=T.aI[a.id].length, rot=(a.codigo||'')+' '+(a.nome_pt||'')+(lig?'':' — sem indicador ligado');
    s+=no(id,rot,0,xAd+6,y,txt(0,y,'<tspan style="fill:var(--txt);font-weight:600">'+esc(a.codigo||'')+'</tspan> '+esc(corta(a.nome_pt,cA-String(a.codigo||'').length-1)),{c:lig?'var(--txt-2)':'var(--txt-3)'})
      +'<circle cx="'+xAd+'" cy="'+y.toFixed(1)+'" r="3.5" style="'+(lig?'fill:var(--txt-3)':'fill:none;stroke:var(--txt-3);stroke-dasharray:2 2')+'"/>');
    T.aI[a.id].forEach(function(iid){ ls+=curva(id,xAd+4,'i:'+iid,xId-4,'var('+teiaResTok(T.I[iid].resultado)+')'); }); });
  // indicadores
  T.its.forEach(function(i){ var id='i:'+i.id, y=Y[id], lig=T.iA[i.id].length, tok=teiaResTok(i.resultado), rot=i._cod+' '+(i.indicador||'')+(lig?'':' — sem atividade');
    s+=no(id,rot,xId-6,wI+16,y,'<circle cx="'+xId+'" cy="'+y.toFixed(1)+'" r="3.5" style="'+(lig?'fill:var('+tok+')':'fill:none;stroke:var('+tok+');stroke-width:1.5')+'"/>'
      +txt(xId+8,y,'<tspan style="font-family:var(--font-mono);fill:var(--txt-3)">'+esc(i._cod)+'</tspan> '+esc(corta(i.indicador,cI-i._cod.length-1)),{c:lig?'var(--txt-2)':'var(--alerta)'}));
    (i.ods||[]).forEach(function(o){ ls+=curva(id,xIo,'o:'+o,xR-4,teiaOdsCor(o)); });
    (i.metas_km||[]).forEach(function(m){ ls+=curva(id,xIo,'k:'+m,xR-4,'var(--vg-km)'); }); });
  // ODS (cor oficial) e metas KM
  T.ods.forEach(function(o){ var y=Y['o:'+o];
    s+=no('o:'+o,'ODS '+o+' · '+teiaOdsNome(o),xR-2,wR+28,y,teiaLadrilho('o',o,teiaOdsCor(o),xR,y)+txt(xR+24,y,esc(corta(teiaOdsNome(o),cR)))); });
  T.km.forEach(function(m){ var y=Y['k:'+m];
    s+=no('k:'+m,'Meta Kunming-Montreal '+m+' · '+teiaKmNome(m),xR-2,wR+28,y,teiaLadrilho('k',m,OdsKm.kmCor(m),xR,y)+txt(xR+24,y,esc(corta(teiaKmNome(m),cR)))); });
  el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Ligações das atividades com os indicadores da Matriz, os ODS e as metas Kunming-Montreal">'
    +'<g class="ls">'+ls+'</g>'+s+'</svg>';
  teiaMarcar();
}
function teiaMarcar(){
  var svg=document.querySelector('#vg-teia svg'); if(!svg){ teiaLeitura(); return; }
  if(TEIA.sel&&!svg.querySelector('[data-tv="'+TEIA.sel+'"]')) TEIA.sel=null;
  var s=TEIA.sel?teiaCaminho(TEIA.sel):null;
  svg.classList.toggle('tem-sel',!!s);
  svg.querySelectorAll('.n').forEach(function(g){ var id=g.getAttribute('data-tv'); g.classList.toggle('on',!!(s&&s[id])); g.setAttribute('aria-pressed',String(id===TEIA.sel)); });
  svg.querySelectorAll('.l').forEach(function(p){ p.classList.toggle('on',!!(s&&s[p.getAttribute('data-a')]&&s[p.getAttribute('data-b')])); });
  teiaLeitura();
}
// Lista que se abre (organograma): por atividade, por ODS ou por meta KM
function teiaLista(T){
  var h='<div class="vg-seg vg-teia-piv" role="group" aria-label="Começar por">'+[['a','Por atividade'],['o','Por ODS'],['k','Por meta KM']].map(function(p){
    return '<button type="button" data-teia-piv="'+p[0]+'" aria-pressed="'+(TEIA.piv===p[0])+'">'+p[1]+'</button>'; }).join('')+'</div>';
  function chips(i){ return '<span class="ch">'+(i.ods||[]).map(function(o){return teiaOdsChip(o,true);}).join('')+(i.metas_km||[]).map(function(k){return teiaKmChip(k,true);}).join('')+'</span>'; }
  function det(cab,cnt,corpo,aberto){ return '<details class="vg-det"'+(aberto?' open':'')+'><summary>'+cab+'<span class="vg-nota" style="white-space:nowrap">'+cnt+'</span>'+vgIc('chev','vg-chev')+'</summary>'+corpo+'</details>'; }
  function atvCods(iid){ var l=T.iA[iid]; return l.length?l.map(function(a){return '<span class="vg-teia-cod">'+esc(T.A[a].codigo||'')+'</span>';}).join(' · '):'<span class="vg-teia-sem">sem atividade</span>'; }
  if(TEIA.piv==='a'){
    var grupos={}, ordem=[];
    T.atv.forEach(function(a){ var r=(D.res||[]).find(function(x){return x.id===a.resultado_id;}), k=r?r.codigo:'—';
      if(!grupos[k]){ grupos[k]={nome:r?r.nome_pt:'',l:[]}; ordem.push(k); } grupos[k].l.push(a); });
    ordem.sort(teiaNum).forEach(function(k){
      h+='<div class="vg-teia-grp">'+esc(k==='—'?'Sem resultado':k+' do plano de atividades')+(grupos[k].nome?' · '+esc(grupos[k].nome):'')+'</div>';
      grupos[k].l.forEach(function(a){ var l=T.aI[a.id];
        if(!l.length){ h+='<div class="vg-teia-ln sem-ind"><span class="tx"><span class="vg-teia-cod">'+esc(a.codigo||'')+'</span> '+esc(a.nome_pt||'')+'</span><span class="vg-nota">sem indicador ligado</span></div>'; return; }
        var o={},m={}; l.forEach(function(iid){ (T.I[iid].ods||[]).forEach(function(x){o[x]=1;}); (T.I[iid].metas_km||[]).forEach(function(x){m[x]=1;}); });
        h+=det('<span class="vg-teia-cod">'+esc(a.codigo||'')+'</span><span class="nm">'+esc(a.nome_pt||'')+'</span>',
          l.length+' indicador'+(l.length===1?'':'es')+' · '+Object.keys(o).length+' ODS · '+Object.keys(m).length+' KM',
          l.map(function(iid){ var i=T.I[iid]; return '<div class="vg-teia-ln"><span class="tx"><span class="vg-teia-cod">'+esc(i._cod)+'</span> '+esc(i.indicador||'')+'</span>'+chips(i)+'</div>'; }).join(''),false);
      });
    });
    var sem=T.its.filter(function(i){return !T.iA[i.id].length;});
    if(sem.length) h+='<div class="vg-teia-grp">Indicadores sem atividade</div>'+sem.map(function(i){
      return '<div class="vg-teia-ln"><span class="tx vg-teia-sem"><span class="vg-teia-cod">'+esc(i._cod)+'</span> '+esc(i.indicador||'')+'</span>'+chips(i)+'</div>'; }).join('');
    return h;
  }
  var lista=TEIA.piv==='o'?T.ods:T.km;
  lista.forEach(function(v){
    var is=T.its.filter(function(i){return ((TEIA.piv==='o'?i.ods:i.metas_km)||[]).indexOf(v)>=0;}), at={};
    is.forEach(function(i){ T.iA[i.id].forEach(function(a){at[a]=1;}); });
    var cab=TEIA.piv==='o'?teiaOdsChip(v)+'<span class="nm">'+esc(teiaOdsNome(v))+'</span>':teiaKmChip(v)+'<span class="nm">'+esc(teiaKmNome(v))+'</span>';
    h+=det(cab,is.length+' indicador'+(is.length===1?'':'es')+' · '+Object.keys(at).length+' atividade'+(Object.keys(at).length===1?'':'s'),
      is.map(function(i){ return '<div class="vg-teia-ln"><span class="tx"><span class="vg-teia-cod">'+esc(i._cod)+'</span> '+esc(i.indicador||'')+'</span><span class="ch">'+atvCods(i.id)+'</span></div>'; }).join(''),false);
  });
  return h;
}
function teiaCard(){
  VG_TAB['vg-teia']=function(){ var T=TEIA.d||teiaDados(), l=[];
    T.atv.forEach(function(a){ var lig=T.aI[a.id];
      if(!lig.length) l.push([esc(a.codigo||''),esc(a.nome_pt||''),'—','—','—','—']);
      lig.forEach(function(iid){ var i=T.I[iid]; l.push([esc(a.codigo||''),esc(a.nome_pt||''),esc(i._cod),esc(i.indicador||''),esc((i.ods||[]).join(', ')||'—'),esc((i.metas_km||[]).join(', ')||'—')]); }); });
    T.its.filter(function(i){return !T.iA[i.id].length;}).forEach(function(i){ l.push(['—','sem atividade',esc(i._cod),esc(i.indicador||''),esc((i.ods||[]).join(', ')||'—'),esc((i.metas_km||[]).join(', ')||'—')]); });
    return vgTabHtml(['Atividade','Nome','Código','Indicador','ODS','Metas KM'],l); };
  var res=[]; (D.matrizItens||[]).forEach(function(i){ if(i.resultado&&res.indexOf(i.resultado)<0)res.push(i.resultado); }); res.sort();
  var modo='<div class="vg-seg" role="group" aria-label="Mostrar como">'+[['teia','Teia'],['lista','Lista']].map(function(m){
    return '<button type="button" data-teia-modo="'+m[0]+'" aria-pressed="'+(teiaModo()===m[0])+'">'+m[1]+'</button>'; }).join('')+'</div>';
  return vgCardSvg('vg-teia','Ligações das atividades','Cada atividade ligada aos indicadores da Matriz, e cada indicador aos ODS e às metas Kunming-Montreal · clique para ver o caminho','',
    {cls:'vg-teia-card',extra:modo,leit:' ',
     leg:vgLeg(res.map(function(r){return [vgResTok('R'+r),'Indicador do R'+r];}).concat([['--vg-km','Meta Kunming-Montreal']])),
     nota:'O ODS aparece com o ícone oficial e a meta KM com o ladrilho do seu grupo; clique num deles para vê-lo em destaque. Ponto vazado = sem ligação. As ligações são feitas na guia Cobertura de indicadores; os ODS e as metas, na Matriz.'});
}
// cliques e teclado (uma vez só; o cartão é redesenhado a cada carga)
document.addEventListener('click',function(e){
  var t=e.target; if(!t.closest||!t.closest('.vg-teia-card'))return;
  var b=t.closest('[data-teia-modo]');
  if(b){ TEIA.modo=b.dataset.teiaModo; try{ localStorage.setItem('vg_teia_modo',TEIA.modo); }catch(er){} teiaDesenhar(); return; }
  b=t.closest('[data-teia-piv]'); if(b){ TEIA.piv=b.dataset.teiaPiv; teiaDesenhar(); return; }
  if(t.closest('[data-teia-limpar]')){ TEIA.sel=null; teiaMarcar(); return; }
  var c=t.closest('[data-okd]'); if(c){ e.preventDefault(); teiaDestacar(c.getAttribute('data-okd'),c,c); return; }
  var n=t.closest('[data-tv]'); if(n) teiaClicarNo(n);
});
// ODS e meta KM: acende o caminho e abre o destaque; atividade e indicador: só liga/desliga o caminho
function teiaClicarNo(n){
  var id=n.getAttribute('data-tv');
  if(id.charAt(0)==='o'||id.charAt(0)==='k'){ TEIA.sel=id; teiaMarcar(); teiaDestacar(id,n,n.querySelector('.tl')); return; }
  TEIA.sel=TEIA.sel===id?null:id; teiaMarcar();
}
document.addEventListener('keydown',function(e){
  var n=e.target&&e.target.closest&&e.target.closest('.vg-teia-card [data-tv]'); if(!n)return;
  if(e.key==='Escape'&&TEIA.sel){ TEIA.sel=null; teiaMarcar(); return; }
  if(e.key!=='Enter'&&e.key!==' ')return;
  e.preventDefault(); teiaClicarNo(n);
});

// Guia Ligações ODS e KM: números do topo + teia (atividade → indicador → ODS e metas Kunming-Montreal)
function renderLigacoes(){
  var box=document.getElementById('pane-ligacoes'); if(!box)return;
  if(!(D.matrizItens||[]).length){ box.innerHTML=vgVazio('Nenhum indicador na Matriz de Resultados.','info'); return; }
  var T=TEIA.d=teiaDados();
  var aLig=T.atv.filter(function(a){return T.aI[a.id].length;}).length, iLig=T.its.filter(function(i){return T.iA[i.id].length;}).length;
  // ODS e metas alcançados = ligados a algum indicador que tem atividade
  var oA={},kA={}; T.its.forEach(function(i){ if(!T.iA[i.id].length)return; (i.ods||[]).forEach(function(o){oA[o]=1;}); (i.metas_km||[]).forEach(function(k){kA[k]=1;}); });
  var nO=Object.keys(oA).length, nK=Object.keys(kA).length, pct=function(a,b){return b?a/b*100:0;};
  box.innerHTML='<div class="vg-kpis">'
    +vgKpi('fluxo','Atividades ligadas',aLig+' / '+T.atv.length,(T.atv.length-aLig)?(T.atv.length-aLig)+' sem indicador':'todas ligadas',vgMeter([[pct(aLig,T.atv.length),'--pri-600']]))
    +vgKpi('alvo','Indicadores com atividade',iLig+' / '+T.its.length,(T.its.length-iLig)?(T.its.length-iLig)+' sem atividade':'todos cobertos',vgMeter([[pct(iLig,T.its.length),'--pri-600']]))
    +vgKpi('grade','ODS com atividade',nO+' / '+T.ods.length,'ODS da Matriz alcançados por alguma atividade',vgMeter([[pct(nO,T.ods.length),'--pri-600']]))
    +vgKpi('link','Metas Kunming-Montreal com atividade',nK+' / '+T.km.length,'metas da Matriz alcançadas por alguma atividade',vgMeter([[pct(nK,T.km.length),'--vg-km']]))
    +'</div>'+teiaCard();
  teiaDesenhar();
  VG_RESIZE['vg-teia']=teiaDesenhar;
}

function renderResultados(){
  var rm=resMap(); var rks=Object.keys(rm);
  var mProgR=D.matrizProg||[];
  function progDe(id){ return mProgR.find(function(x){return x.id===id;})||{pct_confirmado:0,realizado_pendente:0}; }

  var h='';
  // ── Matriz de Resultados ───────────────────────────────
  if(D.matrizItens&&D.matrizItens.length){
    var totalInd=D.matrizItens.length;
    var comMeta=D.matrizItens.filter(function(i){return parseFloat(i.meta_numerica||0)>0;});
    var atingidos=comMeta.filter(function(i){return parseFloat(progDe(i.id).pct_confirmado||0)>=100;}).length;
    var emRisco=comMeta.filter(function(i){return parseFloat(progDe(i.id).pct_confirmado||0)<40;}).length;
    var pendConf=mProgR.reduce(function(s,p){return s+parseFloat(p.realizado_pendente||0);},0);
    var mediaGeral=comMeta.length?Math.round(comMeta.reduce(function(s,i){return s+Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100);},0)/comMeta.length):0;
    var nomeRes={}; D.res.forEach(function(r){nomeRes[r.codigo]=r.nome_pt;});
    var resNums=[]; comMeta.forEach(function(i){if(resNums.indexOf(i.resultado)<0)resNums.push(i.resultado);}); resNums.sort();

    var blocos=resNums.map(function(r){
      var itensR=comMeta.filter(function(i){return i.resultado===r;});
      var tok=vgResTok(r);
      var mediaR=Math.round(itensR.reduce(function(s,i){return s+Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100);},0)/itensR.length);
      var hasPend=itensR.some(function(i){return parseFloat(progDe(i.id).realizado_pendente||0)>0;});
      var c=2*Math.PI*28,off=c*(1-Math.min(mediaR,100)/100);
      var dots=itensR.map(function(i){var p=parseFloat(progDe(i.id).pct_confirmado||0),m=vgPctMeta(p);
        return '<i title="'+esc((i.indicador||'')+' — '+Math.round(p)+'%')+'" style="background:var('+m[2]+')"></i>';}).join('');
      return '<div class="vg-ind"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="vg-res" style="background:var('+tok+')">R'+r+'</span>'
        +'<span class="vg-sub" style="margin:0;min-width:0;flex:1">'+esc(nomeRes['R'+r]||'')+'</span>'
        +(hasPend?'<span class="vg-pill vg-p-al">'+vgIc('relogio','p')+'pendente</span>':'')+'</div>'
        +'<div style="display:flex;gap:14px;align-items:center"><div class="vg-ring"><svg viewBox="0 0 68 68" width="68" height="68"><circle cx="34" cy="34" r="28" style="fill:none;stroke:var(--vg-livre);stroke-width:7"/>'
        +'<circle cx="34" cy="34" r="28" style="fill:none;stroke:var('+tok+');stroke-width:7;stroke-linecap:round" stroke-dasharray="'+c.toFixed(1)+'" stroke-dashoffset="'+off.toFixed(1)+'"/></svg><span>'+mediaR+'%</span></div>'
        +'<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><span class="vg-nota">'+itensR.length+' indicador'+(itensR.length!==1?'es':'')+'</span><div class="vg-dots">'+dots+'</div></div></div></div>';
    }).join('');

    h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Matriz de Resultados</h3><div class="vg-sub">Progresso confirmado pelos técnicos</div></div>'
      +'<a href="matriz.html" class="vg-btn">Ver matriz completa'+vgIc('seta','p')+'</a></div>'
      +'<div class="vg-kpis c5">'
      +'<div class="vg-kpi suave"><div class="vg-kpi-v peq '+(mediaGeral>=70?'vg-v-ok':mediaGeral>=40?'vg-v-alerta':'vg-v-erro')+'">'+mediaGeral+'%</div><div class="vg-kpi-s">progresso médio</div></div>'
      +'<div class="vg-kpi suave"><div class="vg-kpi-v peq">'+atingidos+'</div><div class="vg-kpi-s">metas atingidas</div></div>'
      +'<div class="vg-kpi suave"><div class="vg-kpi-v peq '+(emRisco>0?'vg-v-erro':'')+'">'+emRisco+'</div><div class="vg-kpi-s">em risco (abaixo de 40%)</div></div>'
      +'<div class="vg-kpi suave"><div class="vg-kpi-v peq '+(pendConf>0?'vg-v-alerta':'')+'">'+Math.round(pendConf)+'</div><div class="vg-kpi-s">aguardam confirmação</div></div>'
      +'<div class="vg-kpi suave"><div class="vg-kpi-v peq">'+totalInd+'</div><div class="vg-kpi-s">indicadores</div></div>'
      +'</div>'
      +'<div class="vg-g3">'+blocos+'</div>'
      +vgLeg([['--ok','80% ou mais','',true],['--alerta','40 a 79%','',true],['--erro','abaixo de 40%','',true]])
      +'</div>';
  }

  // Dinheiro × metas: % do orçamento pago × % das metas confirmado, por resultado
  _dmDados=rks.map(function(k){ var r=rm[k], cm=r.ind.filter(function(i){return parseFloat(i.meta_numerica||0)>0;});
    return {k:k,nome:r.nome||'',orc:r.orc,pago:r.pago,pPago:r.orc>0?r.pago/r.orc*100:0,
      pMeta:cm.length?cm.reduce(function(s,i){return s+Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100);},0)/cm.length:null,nInd:cm.length}; });
  var dmGap=_dmDados.filter(function(d){return d.pMeta!=null&&d.pPago-d.pMeta>10;}).sort(function(a,b){return (b.pPago-b.pMeta)-(a.pPago-a.pMeta);})[0];
  var maxComp=rks.filter(function(k){return rm[k].orc>0;}).sort(function(a,b){return rm[b].comp/rm[b].orc-rm[a].comp/rm[a].orc;})[0];
  VG_SEG.res=function(i){ return _popResRadar(i,0,{data:{labels:rks}}); };
  VG_CLICK['vg-din-metas']=_popDinMetas;
  VG_TAB['vg-din-metas']=function(){ return vgTabHtml(['Resultado','Nome','#Orçamento','#Pago','#% pago','#% das metas','#Indicadores com meta'],
    _dmDados.map(function(d){ return [esc(d.k),esc(d.nome),D_USD(d.orc),D_USD(d.pago),D_PCT(d.pPago),d.pMeta==null?'—':D_PCT(d.pMeta),String(d.nInd)]; })); };
  h+='<div class="vg-g2">';
  h+=vgCardSvg('vg-din-metas','Dinheiro × metas','Cada ponto é um resultado: quanto do orçamento foi pago × quanto das metas foi confirmado · clique num ponto','',
    {leit:dmGap?'<span class="er">'+esc(dmGap.k)+' pagou '+D_PCT(dmGap.pPago)+' do orçamento e confirmou '+D_PCT(dmGap.pMeta)+' das metas.</span>'
      :(_dmDados.length?'Pagamentos e metas andam juntos em todos os resultados.':''),
     nota:'Abaixo da diagonal, o resultado gastou proporcionalmente mais do que entregou.'});
  h+=vgCardGraf('ch-res-grouped','Orçamento × comprometido × pago','Trilho = orçamento · barra = comprometido · núcleo = pago · clique para detalhes',Math.max(rks.length*56+40,160),
    {leg:vgLeg([['--vg-livre','Orçamento'],['--vg-comp','Comprometido'],['--vg-pago','Pago']]),
     leit:maxComp?esc(maxComp)+' já comprometeu '+D_PCT(rm[maxComp].comp/rm[maxComp].orc*100)+' do orçamento.':''});
  h+='</div>';

  // Indicadores por resultado, em lista recolhível
  if(rks.length){
    var comInd=rks.filter(function(k){return rm[k].ind.length;});
    VG_TAB['vg-ind-res']=function(){ var l=[]; rks.forEach(function(k){ rm[k].ind.forEach(function(i){
      l.push([esc(k),esc(i.indicador||'—'),D_PCT(Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100)),esc(String(i.meta_numerica||'—'))]); }); });
      return vgTabHtml(['Resultado','Indicador','#Progresso','#Meta'],l); };
    h+=vgCardSvg('vg-ind-res','Indicadores por resultado','Progresso confirmado de cada indicador · clique num resultado para abrir',
      comInd.length?comInd.map(function(k,j){ var rv=rm[k];
        var cm=rv.ind.filter(function(i){return parseFloat(i.meta_numerica||0)>0;});
        var med=cm.length?Math.round(cm.reduce(function(s,i){return s+Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100);},0)/cm.length):null;
        return '<details class="vg-det"'+(j===0?' open':'')+'><summary><span class="vg-res" style="background:var('+vgResTok(k)+')">'+esc(k)+'</span>'
          +'<span class="nm">'+esc(rv.nome||'')+'</span><span class="vg-nota" style="white-space:nowrap">'+rv.ind.length+' indicador'+(rv.ind.length===1?'':'es')+(med!=null?' · '+med+'% médio':'')+'</span>'+vgIc('chev','vg-chev')+'</summary>'
          +rv.ind.map(function(i){ var pct=Math.min(parseFloat(progDe(i.id).pct_confirmado||0),100),m=vgPctMeta(pct);
            return '<div class="vg-indrow"><span class="vg-pill '+m[0]+'">'+vgIc(m[1],'p')+Math.round(pct)+'%</span><span class="nm" title="'+esc(i.indicador||'')+'">'+esc(i.indicador||'—')+'</span><span class="mt">meta '+esc(String(i.meta_numerica||'—'))+'</span></div>'; }).join('')
          +'</details>';
      }).join(''):vgVazio('Nenhum indicador ligado aos resultados.','info'));
  } else {
    h+='<div class="empty-state"><div class="empty-state-msg">Nenhum resultado com atividades cadastradas.</div></div>';
  }
  document.getElementById('pane-resultados').innerHTML=h;
  vgDinMetasDesenhar();
  VG_RESIZE['vg-din-metas']=vgDinMetasDesenhar;

  setTimeout(function(){
    // Gráfico de bala: as três barras na mesma linha, uma dentro da outra
    function bala(lbl,dados,tok,bp,ord){ return {label:lbl,data:dados,_bg:tok,grouped:false,barPercentage:bp,categoryPercentage:.9,borderRadius:4,order:ord}; }
    mkChart('ch-res-grouped',{type:'bar',data:{labels:rks,datasets:[
      bala('Orçamento',rks.map(function(k){return rm[k].orc;}),'--vg-livre',.9,3),
      bala('Comprometido',rks.map(function(k){return rm[k].comp;}),'--vg-comp',.55,2),
      bala('Pago',rks.map(function(k){return rm[k].pago;}),'--vg-pago',.25,1)
    ]},options:vgOptH({mono:true,padR:80,fim:function(i){var r=rm[rks[i]];return r.orc>0?D_PCT(r.pago/r.orc*100)+' pago':'';},
      tt:{label:function(c){return ' '+c.dataset.label+': '+D_USD(c.raw);}}}),
      _fmt:function(v){return D_USD(v);},_rotulo:'Resultado'});
    addPopupToChart('ch-res-grouped',_popResGrouped);
  },50);
}

// ─────────────────────────────────────────────────────────
// GUIA 4 — EXECUÇÃO FINANCEIRA (com filtros)
// ─────────────────────────────────────────────────────────
function renderExecucao(){
  var fornsOpts=D.forns.slice().sort(function(a,b){return (a.nome||'').localeCompare(b.nome||'');}).map(function(f){return '<option value="'+f.id+'">'+esc(f.nome)+'</option>';}).join('');
  var contrOpts=D.contr.map(function(c){return '<option value="'+c.id+'">'+esc(c.numero)+'</option>';}).join('');
  var atvOpts=D.atv.slice().sort(function(a,b){return (a.codigo||'').localeCompare(b.codigo||'');}).map(function(a){return '<option value="'+a.id+'">'+esc(a.codigo+' — '+(a.nome_pt||'').substring(0,40))+'</option>';}).join('');

  // Contratos em R$ (o orçamento em US$ fica no topo de Financiadores)
  var _brl_contratado=D.contr.reduce(function(s,c){return s+parseFloat(c.valor_total_brl||0);},0);
  var _brl_pago=D.lanc.filter(function(l){return l.situacao==='pago';}).reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0);
  var _brl_apagar=D.lanc.filter(function(l){return l.situacao==='a_pagar';}).reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0);
  var _brl_saldo=Math.max(0,_brl_contratado-_brl_pago-_brl_apagar);
  var contrPartes=[_brl_pago,_brl_apagar,_brl_saldo];
  VG_SEG.contr=function(i){ return _popContrDonut(i,0,vgFalsoGraf(contrPartes)); };

  var h='<div class="vg-filtros" role="group" aria-label="Filtros dos lançamentos">'
    +'<label for="fil-dt-ini">Vencimento de<input type="date" id="fil-dt-ini"></label>'
    +'<label for="fil-dt-fim">até<input type="date" id="fil-dt-fim"></label>'
    +'<label for="fil-sit">Situação<select id="fil-sit"><option value="">Todas</option><option value="pago">Pago</option><option value="a_pagar">A pagar</option><option value="cancelado">Cancelado</option></select></label>'
    +'<label for="fil-forn">Fornecedor<select id="fil-forn"><option value="">Todos</option>'+fornsOpts+'</select></label>'
    +'<label for="fil-contr">Contrato<select id="fil-contr"><option value="">Todos</option>'+contrOpts+'</select></label>'
    +'<label for="fil-atv">Atividade<select id="fil-atv"><option value="">Todas</option>'+atvOpts+'</select></label>'
    +'<button type="button" class="vg-btn" onclick="limparFiltros()">'+vgIc('x','p')+'Limpar filtros</button>'
    +'</div>';

  h+='<div id="fin-kpis" class="vg-kpis c5"></div>';

  var legMes=vgLeg([['--vg-pago','Pago'],['--vg-apagar','A pagar']]);
  h+=vgCardGraf('ch-acumulado-mensal','Pagamentos por mês','Pago e a pagar no mês, em R$ (data de pagamento ou de vencimento) · fundo cinza = meses que ainda vão chegar · clique num mês',240,
    {leg:legMes,rolar:true,extra:'<div id="acum-btns" class="vg-seg" role="group" aria-label="Período"></div>',leit:'<span id="acum-leit"></span>'});

  // Contratos em R$ e, ao lado, o dólar oficial (PTAX do Banco Central, cotacoes_ptax) dos últimos 5 dias úteis, compacto
  h+='<div class="vg-g2">';
  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Contratos em R$</h3><div class="vg-sub">Contratado '+D_BRLc(_brl_contratado)+' · pago × a pagar × saldo · clique num trecho</div></div></div>'
    +vgCompBar([[_brl_pago,'--vg-pago','Pago',D_BRL],[_brl_apagar,'--vg-apagar','A pagar',D_BRL],[_brl_saldo,'--vg-comp','Saldo a executar',D_BRL]],_brl_contratado,'contr','Contratos em R$')
    +vgLeg([['--vg-pago','Pago',D_BRLc(_brl_pago)],['--vg-apagar','A pagar',D_BRLc(_brl_apagar)],['--vg-comp','Saldo a executar',D_BRLc(_brl_saldo)]])+'</div>';
  h+=vgCardGraf('ch-dolar','Dólar oficial (PTAX)','<span id="dolar-sub">Últimos 5 dias úteis · carregando…</span>',104,{cls:'vg-dolar-card',
    antes:'<div id="dolar-topo" class="vg-dolar" aria-live="polite"></div>',
    leg:'<div class="vg-dolar-var-t">Variação de cada dia</div><div class="vg-graf" id="ch-dolar-var-wrap" style="height:52px"><canvas id="ch-dolar-var" role="img" aria-label="Variação diária do dólar"></canvas></div>',
    nota:'Fonte: Banco Central (PTAX de fechamento, venda).'});
  h+='</div>';

  h+='<div class="vg-g2">';
  h+=vgCardGraf('ch-fin-atv','Valor por atividade','8 maiores nos lançamentos filtrados, em US$ · clique para detalhes',300,{leg:legMes});
  h+=vgCardSvg('vg-fin-forn','Concentração por fornecedor','Área = valor (pago + a pagar) de cada fornecedor nos lançamentos filtrados · 8 maiores e "Outros" · clique num bloco','',
    {leit:'<span id="vg-fin-forn-txt"></span>'});
  h+='</div>';

  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Lançamentos financeiros</h3><div class="vg-sub" id="fin-tab-sub"></div></div></div><div id="fin-tabela-wrap"><div class="empty-state"><div class="spinner"></div></div></div></div>';
  document.getElementById('pane-execucao').innerHTML=h;
  vgDolar();

  // filtros aplicam na hora
  ['fil-dt-ini','fil-dt-fim','fil-sit','fil-forn','fil-contr','fil-atv'].forEach(function(id){
    var el=document.getElementById(id); if(el) el.addEventListener('change',aplicarFiltros);
  });
  renderFinTabela();
}

// ── Dólar oficial: 6 últimas PTAX (5 dias úteis + o anterior, para a variação do 1º) ──
var _dolarPromessa=null;
function _dolarCarregar(){
  if(!_dolarPromessa) _dolarPromessa=db.from('cotacoes_ptax').select('data,ptax_venda,ptax_compra')
    .order('data',{ascending:false}).limit(6)
    .then(function(r){ if(r.error) throw r.error; return (r.data||[]).slice().reverse(); })
    .catch(function(e){ _dolarPromessa=null; throw e; });
  return _dolarPromessa;
}
function _dolarR(v,c){ return 'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:c==null?4:c,maximumFractionDigits:c==null?4:c}); }
function _dolarPct(v){ var t=Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); return (v>0.0049?'+':v<-0.0049?'−':'')+t+'%'; }
function _dolarAbs(v){ return Math.abs(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%'; }
function _dolarDia(iso){ var p=iso.split('-'); return p[2]+'/'+p[1]; }
// dias úteis (seg–sex) entre a data da cotação e hoje — feriado conta como útil (só serve para o aviso)
function _dolarUteisDesde(iso){
  var d=new Date(iso+'T12:00:00'), hoje=new Date(), n=0; hoje.setHours(12,0,0,0);
  while(d<hoje){ d.setDate(d.getDate()+1); if(d<=hoje && d.getDay()!==0 && d.getDay()!==6) n++; }
  return n;
}
function vgDolar(){
  var topo=document.getElementById('dolar-topo'), sub=document.getElementById('dolar-sub');
  if(!topo) return;
  _dolarCarregar().then(function(linhas){
    if(!document.getElementById('dolar-topo')) return;
    var vals=linhas.map(function(l){return parseFloat(l.ptax_venda);});
    if(vals.length<2){ topo.innerHTML=vgVazio('Ainda não há cotações suficientes do Banco Central.','info'); if(sub) sub.textContent='Últimos 5 dias úteis'; return; }
    var dias=linhas.slice(1), v5=vals.slice(1);            // os dias mostrados (até 5)
    var varDia=v5.map(function(v,i){ return (v/vals[i]-1)*100; });
    var ult=v5[v5.length-1], dUlt=dias[dias.length-1].data;
    var vDia=varDia[varDia.length-1], vPer=(ult/vals[0]-1)*100;
    var mn=Math.min.apply(null,v5), mx=Math.max.apply(null,v5), amp=(mx/mn-1)*100;
    var verbo=function(v){ return v>0.0049?'subiu ':v<-0.0049?'caiu ':'ficou estável '; };
    var quanto=function(v){ return Math.abs(v)>0.0049?_dolarAbs(v)+' ':''; };
    var parado=_dolarUteisDesde(dUlt)>3;
    topo.innerHTML='<div class="vg-dolar-l">'
        +'<div class="vg-dolar-v">'+_dolarR(ult)+'<span>em '+_dolarDia(dUlt)+'</span></div>'
        +'<div class="vg-dolar-mv">'+vgIc(vDia>=0?'sobe':'desce','p')+verbo(vDia)+quanto(vDia)+'no dia · '
          +verbo(vPer)+quanto(vPer)+'em '+v5.length+' dias úteis</div>'
        +(parado?'<div class="vg-dolar-aviso">'+vgIc('alerta','p')+'A última cotação é de '+_dolarDia(dUlt)+': a atualização automática pode estar parada.</div>':'')
      +'</div>'
      +'<dl class="vg-dolar-n"><div><dt>Mínima</dt><dd>'+_dolarR(mn)+'</dd></div><div><dt>Máxima</dt><dd>'+_dolarR(mx)+'</dd></div>'
      +'<div><dt>Amplitude</dt><dd>'+_dolarAbs(amp)+'</dd></div></dl>';
    if(sub) sub.textContent='Últimos '+v5.length+' dias úteis';

    var labels=dias.map(function(l){return _dolarDia(l.data);});
    var oL=vgOptV({padT:22,yfmt:function(v){return 'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});},
      fim:function(i){ return Number(v5[i]).toLocaleString('pt-BR',{minimumFractionDigits:4,maximumFractionDigits:4}); },
      tt:{label:function(c){ return ' PTAX venda: '+_dolarR(c.raw)+' ('+_dolarPct(varDia[c.dataIndex])+' no dia)'; }}});
    delete oL.scales.y.min; oL.scales.y.grace='12%'; delete oL.scales.y.ticks.precision; oL.scales.y.ticks.maxTicksLimit=3;
    // os dois gráficos com o eixo da mesma largura e os pontos no centro de cada dia: dias alinhados com as barras da variação
    var _dolarEixo=function(s){ s.width=64; };
    oL.scales.y.afterFit=_dolarEixo; oL.scales.x.offset=true; oL.layout.autoPadding=false;
    mkChart('ch-dolar',{type:'line',data:{labels:labels,datasets:[
        {label:'PTAX venda',data:v5,_bd:'--vg-dolar',_bg:'--vg-dolar',_bgA:.10,fill:'start',borderWidth:2.5,tension:.3,
         pointRadius:function(c){return c.dataIndex===v5.length-1?5:4;},_pt:'--vg-dolar',_ptb:'--sup',pointBorderWidth:2}
      ]},options:oL,
      _tabela:function(){
        return '<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>Dia</th><th class="n">Venda</th><th class="n">Compra</th><th class="n">Variação no dia</th></tr></thead><tbody>'
          +dias.map(function(l,i){ return '<tr><td>'+esc(_dolarDia(l.data)+'/'+l.data.slice(0,4))+'</td><td class="n">'+_dolarR(l.ptax_venda)+'</td><td class="n">'+_dolarR(l.ptax_compra)+'</td><td class="n">'+_dolarPct(varDia[i])+'</td></tr>'; }).join('')
          +'</tbody></table></div>';
      }});

    var lim=Math.max(0.3,Math.max.apply(null,varDia.map(Math.abs))*1.35);
    var oV=vgOptV({yfmt:function(v){return _dolarPct(v);},tt:{title:function(it){return labels[it[0].dataIndex];},label:function(c){return ' Variação: '+_dolarPct(c.raw);}}});
    // gráfico baixo: escala fixa em ±lim e sem números no eixo (o % de cada dia já está embaixo da barra)
    oV.scales.y.min=-lim; oV.scales.y.max=lim; oV.scales.y.ticks.display=false; delete oV.scales.y.ticks.precision; oV.scales.y.afterFit=_dolarEixo;
    oV.scales.y.grid={color:function(c){ return c.tick && c.tick.value===0?vgCor('--vg-eixo'):vgCor('--vg-grade'); }};
    mkChart('ch-dolar-var',{type:'bar',data:{labels:varDia.map(_dolarPct),datasets:[
        vgDs('Variação no dia',varDia,varDia.map(function(v){return v<0?'--vg-dolar-baixa':'--vg-dolar';}),{maxBarThickness:26,borderRadius:3})
      ]},options:oV});
  }).catch(function(e){
    console.error('[dolar]',e);
    var t=document.getElementById('dolar-topo'); if(t) t.innerHTML=vgVazio('Não foi possível ler as cotações do Banco Central agora.','alerta');
    var s2=document.getElementById('dolar-sub'); if(s2) s2.textContent='Últimos 5 dias úteis';
  });
}

var _acumModoAtual='todos';
function _acumSetBtn(modo){
  _acumModoAtual=modo;
  document.querySelectorAll('.acum-btn').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.modo===String(modo))); });
  renderAcumuladoMensal(modo);
}
window._acumSetBtn=_acumSetBtn;

function _acumPopularBtns(){
  var el=document.getElementById('acum-btns');
  if(!el)return;
  if(el.childElementCount===0){
    var anosSet={};
    D.lanc.forEach(function(l){var dt=l.dt_pagamento||l.dt_vencimento;if(dt){var y=new Date(dt+'T00:00:00').getFullYear();anosSet[y]=1;}});
    var anos=Object.keys(anosSet).map(Number).sort();
    var lista=[{label:'Todos os meses',modo:'todos'}].concat(anos.map(function(a){return {label:String(a),modo:a};}));
    el.innerHTML=lista.map(function(x){return '<button type="button" class="acum-btn" data-modo="'+x.modo+'" aria-pressed="false" onclick="_acumSetBtn(\''+x.modo+'\')">'+x.label+'</button>';}).join('');
  }
  _acumSetBtn(_acumModoAtual);
}

function renderAcumuladoMensal(modo){
  var lanc=D.lancFilt||D.lanc;
  var nmMeses=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  var labels=[],pagoArr=[],apagarArr=[];

  if(modo==='todos'){
    // Todos os meses presentes nos dados (ano+mês únicos, ordenados, sem lacunas)
    var mapa={};
    lanc.forEach(function(l){
      var dt=l.dt_pagamento||l.dt_vencimento;
      if(!dt)return;
      var d=new Date(dt+'T00:00:00');
      var key=d.getFullYear()*100+d.getMonth();
      if(!mapa[key])mapa[key]={pago:0,apagar:0};
      var v=parseFloat(l.valor_brl||0);
      if(l.situacao==='pago')mapa[key].pago+=v;
      else if(l.situacao==='a_pagar')mapa[key].apagar+=v;
    });
    var keys=Object.keys(mapa).map(Number).sort();
    if(keys.length>0){
      var cur=keys[0],kMax=keys[keys.length-1];
      while(cur<=kMax){
        var ano=Math.floor(cur/100),mes=cur%100;
        labels.push(nmMeses[mes]+'/'+String(ano).slice(2));
        var entry=mapa[cur]||{pago:0,apagar:0};
        pagoArr.push(entry.pago); apagarArr.push(entry.apagar);
        mes++;if(mes>11){mes=0;ano++;}
        cur=ano*100+mes;
      }
    }
  } else {
    var anoSel=parseInt(modo,10);
    for(var i=0;i<12;i++){pagoArr.push(0);apagarArr.push(0);}
    lanc.forEach(function(l){
      var dt=l.dt_pagamento||l.dt_vencimento;
      if(!dt)return;
      var d=new Date(dt+'T00:00:00');
      if(d.getFullYear()!==anoSel)return;
      var v=parseFloat(l.valor_brl||0);
      if(l.situacao==='pago')pagoArr[d.getMonth()]+=v;
      else if(l.situacao==='a_pagar')apagarArr[d.getMonth()]+=v;
    });
    labels=nmMeses.slice();
  }

  // 1º mês que ainda vai chegar (fundo cinza: o que vence pela frente)
  var hj=new Date(), futuro=-1;
  if(modo==='todos'){ var mAt=hj.getFullYear()*100+hj.getMonth();
    if(keys&&keys.length){ var c0=keys[0],idx=0; while(c0<=keys[keys.length-1]){ if(c0>mAt){futuro=idx;break;} var mm=c0%100+1,aa=Math.floor(c0/100); if(mm>11){mm=0;aa++;} c0=aa*100+mm; idx++; } } }
  else { var aSel=parseInt(modo,10); futuro=aSel>hj.getFullYear()?0:aSel===hj.getFullYear()?hj.getMonth()+1:-1; }
  // frase: o que vence nos próximos 90 dias (lançamentos filtrados)
  var h0=hj.toISOString().slice(0,10), h90=new Date(hj.getTime()+90*864e5).toISOString().slice(0,10);
  var prox=lanc.filter(function(l){return l.situacao==='a_pagar'&&l.dt_vencimento&&l.dt_vencimento>=h0&&l.dt_vencimento<=h90;});
  var venc=lanc.filter(function(l){return l.situacao==='a_pagar'&&l.dt_vencimento&&l.dt_vencimento<h0;});
  var lt=document.getElementById('acum-leit');
  if(lt) lt.innerHTML=(prox.length?'Vencem '+D_BRLc(prox.reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0))+' nos próximos 90 dias ('+prox.length+' lançamento'+(prox.length>1?'s':'')+').':'Nada vence nos próximos 90 dias.')
    +(venc.length?' <span class="al">'+venc.length+' a pagar com vencimento já passado ('+D_BRLc(venc.reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0))+').</span>':'');

  // Largura dinâmica: 56px por mês quando há muitos meses (rola na horizontal); refeita ao mostrar a guia
  var nCols=labels.length;
  VG_RESIZE['ch-acumulado-mensal']=function(){ var w=document.getElementById('ch-acumulado-mensal-wrap'),sc=document.getElementById('ch-acumulado-mensal-rolar');
    if(w&&sc&&modo==='todos'&&sc.clientWidth){ w.style.width=Math.max(nCols*56,sc.clientWidth)+'px'; if(CHARTS['ch-acumulado-mensal'])CHARTS['ch-acumulado-mensal'].resize(); } };
  ['ch-acumulado-mensal'].forEach(function(id){
    var wrap=document.getElementById(id+'-wrap'),scroll=document.getElementById(id+'-rolar');
    if(!wrap)return;
    var minW=modo==='todos'?Math.max(nCols*56,scroll?scroll.clientWidth:600):null;
    wrap.style.width=minW?minW+'px':'';
  });

  var mesTab={_rotulo:'Mês',_fmt:function(v){return v==null?'—':D_BRL(v);}};
  var oM=vgOptV({stacked:true,yfmt:vgEixoBRL,autoSkip:false,rot:nCols>14?45:0,padT:16,
      tt:{label:function(c){return ' '+c.dataset.label+': '+D_BRL(c.raw);}}});
  oM.plugins.vgFuturo={de:futuro,rotulo:futuro>=0&&futuro<labels.length?'a vencer':''};
  mkChart('ch-acumulado-mensal',Object.assign({type:'bar',data:{labels:labels,datasets:[
      vgDs('Pago',pagoArr,'--vg-pago',Object.assign({stack:'m',maxBarThickness:32},VG_GAPV)),
      vgDs('A pagar',apagarArr,'--vg-apagar',Object.assign({stack:'m',maxBarThickness:32},VG_GAPV))
    ]},options:oM},mesTab));
  addPopupToChart('ch-acumulado-mensal',_popAcumulado);
}
window.renderAcumuladoMensal=renderAcumuladoMensal;

function aplicarFiltros(){
  var dtIni=document.getElementById('fil-dt-ini').value;
  var dtFim=document.getElementById('fil-dt-fim').value;
  var sit=document.getElementById('fil-sit').value;
  var forn=document.getElementById('fil-forn').value;
  var contr=document.getElementById('fil-contr').value;
  var atv=document.getElementById('fil-atv').value;
  D.lancFilt=D.lanc.filter(function(l){
    if(sit&&l.situacao!==sit)return false;
    if(forn&&(!l.fornecedores||l.fornecedores.id!==forn))return false;
    if(contr&&(!l.contratos||l.contratos.id!==contr))return false;
    if(atv&&(!l.atividades||l.atividades.id!==atv))return false;
    if(dtIni&&l.dt_vencimento&&l.dt_vencimento<dtIni)return false;
    if(dtFim&&l.dt_vencimento&&l.dt_vencimento>dtFim)return false;
    return true;
  });
  renderFinTabela();
}
window.aplicarFiltros=aplicarFiltros;

function limparFiltros(){
  ['fil-dt-ini','fil-dt-fim','fil-sit','fil-forn','fil-contr','fil-atv'].forEach(function(id){
    var el=document.getElementById(id); if(el)el.value='';
  });
  D.lancFilt=D.lanc.slice();
  renderFinTabela();
}
window.limparFiltros=limparFiltros;

function renderFinTabela(){
  var lanc=D.lancFilt||D.lanc;
  var totBRL=lanc.reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0);
  var totUSD=lanc.reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0);
  var pagoUSD=lanc.filter(function(l){return l.situacao==='pago';}).reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0);
  var apagarUSD=lanc.filter(function(l){return l.situacao==='a_pagar';}).reduce(function(s,l){return s+parseFloat(l.valor_usd||0);},0);
  var nPago=lanc.filter(function(l){return l.situacao==='pago';}).length, nAp=lanc.filter(function(l){return l.situacao==='a_pagar';}).length;
  // vencem nos próximos 30 dias (e quantos a pagar já passaram do vencimento)
  var _h0=new Date().toISOString().slice(0,10), _h30=new Date(Date.now()+30*864e5).toISOString().slice(0,10);
  var v30=lanc.filter(function(l){return l.situacao==='a_pagar'&&l.dt_vencimento&&l.dt_vencimento>=_h0&&l.dt_vencimento<=_h30;});
  var nVencido=lanc.filter(function(l){return l.situacao==='a_pagar'&&l.dt_vencimento&&l.dt_vencimento<_h0;}).length;

  var kEl=document.getElementById('fin-kpis');
  if(kEl){
    kEl.innerHTML=
      vgKpi('recibo','Total (R$)',D_BRLc(totBRL),lanc.length+' lançamento(s)')+
      vgKpi('moeda','Total (US$)',D_USDc(totUSD),'mesmos lançamentos')+
      vgKpi('check','Pago',D_USDc(pagoUSD),nPago+' lançamento(s)',vgMeter([[totUSD>0?pagoUSD/totUSD*100:0,'--vg-pago']]))+
      vgKpi('relogio','A pagar',D_USDc(apagarUSD),nAp+' lançamento(s)',vgMeter([[totUSD>0?apagarUSD/totUSD*100:0,'--vg-apagar']]))+
      vgKpi('alerta','Vencem em 30 dias',D_BRLc(v30.reduce(function(s,l){return s+parseFloat(l.valor_brl||0);},0)),
        v30.length+' lançamento(s)'+(nVencido?' · <span class="vg-v-alerta">'+nVencido+' com vencimento passado</span>':''));
  }

  var tbody='';
  if(lanc.length===0){
    tbody='<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--txt-3)">Nenhum lançamento encontrado para os filtros escolhidos.</td></tr>';
  } else {
    lanc.forEach(function(l){
      tbody+='<tr>'
        +'<td><span class="vg-cod">'+esc(l.atividades&&l.atividades.codigo||'—')+'</span></td>'
        +'<td class="trunc" title="'+esc(l.descricao||'')+'">'+esc(l.descricao||'—')+'</td>'
        +'<td>'+esc(l.fornecedores&&l.fornecedores.nome||'—')+'</td>'
        +'<td class="mono">'+esc(l.numero_nf||'—')+'</td>'
        +'<td>'+esc(l.elemento_despesa||'—')+'</td>'
        +'<td class="n">'+D_BRL(l.valor_brl)+'</td>'
        +'<td class="n">'+D_USD(l.valor_usd)+'</td>'
        +'<td class="mono" style="white-space:nowrap">'+D_DATE(l.dt_vencimento)+'</td>'
        +'<td>'+_sitPill(l.situacao)+'</td>'
        +'</tr>';
    });
  }
  var sub=document.getElementById('fin-tab-sub'); if(sub) sub.textContent=lanc.length+' lançamento(s) · '+D_BRL(totBRL)+' · '+D_USD(totUSD);
  var wrap=document.getElementById('fin-tabela-wrap');
  if(wrap) wrap.innerHTML='<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>Atividade</th><th>Descrição</th><th>Fornecedor</th><th>NF</th><th>Elemento</th><th class="n">Valor R$</th><th class="n">Valor US$</th><th>Vencimento</th><th>Situação</th></tr></thead><tbody>'+tbody+'</tbody>'
    +(lanc.length?'<tfoot><tr><td colspan="5">Total ('+lanc.length+')</td><td class="n">'+D_BRL(totBRL)+'</td><td class="n">'+D_USD(totUSD)+'</td><td colspan="2"></td></tr></tfoot>':'')+'</table></div>';

  setTimeout(function(){
    // Valor por atividade (pago + a pagar, US$)
    var atvMap={};
    lanc.forEach(function(l){ if(l.situacao==='cancelado')return; var k=l.atividades&&l.atividades.codigo||'Sem atividade';
      if(!atvMap[k])atvMap[k]={p:0,a:0}; atvMap[k][l.situacao==='pago'?'p':'a']+=parseFloat(l.valor_usd||0); });
    var atvKs=Object.keys(atvMap).sort(function(a,b){return (atvMap[b].p+atvMap[b].a)-(atvMap[a].p+atvMap[a].a);}).slice(0,8);
    var g=Object.assign({maxBarThickness:18,borderRadius:3},VG_GAP);
    mkChart('ch-fin-atv',{type:'bar',data:{labels:atvKs,datasets:[
      vgDs('Pago',atvKs.map(function(k){return atvMap[k].p;}),'--vg-pago',g),vgDs('A pagar',atvKs.map(function(k){return atvMap[k].a;}),'--vg-apagar',g)
    ]},options:vgOptH({stacked:true,mono:true,padR:72,fim:function(i){var x=atvMap[atvKs[i]];return D_USDc(x.p+x.a);},
      tt:{label:function(c){return ' '+c.dataset.label+': '+D_USD(c.raw);}}}),_fmt:function(v){return D_USD(v);},_rotulo:'Atividade'});

    // Por fornecedor: 8 maiores + "Outros"
    var fornMap={};
    lanc.forEach(function(l){ if(l.situacao==='cancelado')return; var k=l.fornecedores&&l.fornecedores.nome||'Sem fornecedor';
      if(!fornMap[k])fornMap[k]={p:0,a:0}; fornMap[k][l.situacao==='pago'?'p':'a']+=parseFloat(l.valor_usd||0); });
    var fornTodos=Object.keys(fornMap).sort(function(a,b){return (fornMap[b].p+fornMap[b].a)-(fornMap[a].p+fornMap[a].a);});
    var fornKs=fornTodos.slice(0,8), outros=fornTodos.slice(8);
    var rotOutros='Outros ('+outros.length+')';
    if(outros.length){ fornMap[rotOutros]=outros.reduce(function(s,k){return {p:s.p+fornMap[k].p,a:s.a+fornMap[k].a};},{p:0,a:0}); fornKs.push(rotOutros); }
    _POP_DATA.fornOutros=outros; _POP_DATA.fornRotOutros=rotOutros; _POP_DATA.fornKs=fornKs;
    _fornMapa={ks:fornKs,mapa:fornMap,tot:fornTodos.reduce(function(s,k){return s+fornMap[k].p+fornMap[k].a;},0)};
    vgFornDesenhar();
    VG_RESIZE['vg-fin-forn']=vgFornDesenhar;
    VG_CLICK['vg-fin-forn']=_popFinForn;
    VG_TAB['vg-fin-forn']=function(){ var t=_fornMapa.tot||1; return vgTabHtml(['Fornecedor','#Pago','#A pagar','#Total','#% do total'],
      _fornMapa.ks.map(function(k){ var x=_fornMapa.mapa[k]; return [esc(k),D_USD(x.p),D_USD(x.a),D_USD(x.p+x.a),D_PCT1((x.p+x.a)/t*100)]; })); };

    _acumPopularBtns();
    addPopupToChart('ch-fin-atv',_popFinAtv);
  },50);
}

// ─────────────────────────────────────────────────────────
// GUIA 5 — ALERTAS
// ─────────────────────────────────────────────────────────
// Concentração por fornecedor (mapa de áreas, SVG na largura do cartão; divide sempre ao meio do valor)
var _fornMapa={ks:[],mapa:{},tot:0};
function vgFornDesenhar(){
  var el=document.getElementById('vg-fin-forn'), txt=document.getElementById('vg-fin-forn-txt'); if(!el)return;
  var ks=_fornMapa.ks, mp=_fornMapa.mapa, tot=_fornMapa.tot;
  if(!ks.length||!(tot>0)){ el.innerHTML=vgVazio('Nenhum lançamento para os filtros escolhidos.','info'); if(txt)txt.textContent=''; return; }
  var W=Math.max(300,Math.round(el.clientWidth||520)), H=Math.round(Math.min(320,Math.max(220,W*.55))), caixas=[];
  var itens=ks.map(function(k,i){return {i:i,k:k,v:mp[k].p+mp[k].a};}).filter(function(x){return x.v>0;});
  (function partir(lista,x,y,w,h){
    if(lista.length===1){ caixas.push([lista[0],x,y,w,h]); return; }
    var soma=lista.reduce(function(s,d){return s+d.v;},0), ac=0, k=0;
    for(;k<lista.length-1;k++){ if(k>0&&ac+lista[k].v>soma/2)break; ac+=lista[k].v; }
    var a=lista.slice(0,k), b=lista.slice(k), f=ac/soma;
    if(w>=h){ partir(a,x,y,w*f,h); partir(b,x+w*f,y,w*(1-f),h); } else { partir(a,x,y,w,h*f); partir(b,x,y+h*f,w,h*(1-f)); }
  })(itens,0,0,W,H);
  var rotOutros=_POP_DATA.fornRotOutros, s='';
  caixas.forEach(function(c){
    var d=c[0], outros=d.k===rotOutros, cor=outros?'--vg-livre':d.i<3?'--vg-pago':'--vg-apagar', tc=outros?'var(--txt)':'var(--sup)';
    var pct=d.v/tot*100, x=c[1]+1.5, y=c[2]+1.5, w=c[3]-3, h=c[4]-3;
    s+='<g'+vgClicavel('vg-fin-forn',d.i,d.k+': '+D_USD(d.v)+', '+D_PCT1(pct)+' do total')+'><title>'+esc(d.k+' · '+D_USD(d.v)+' · '+D_PCT1(pct))+'</title>'
      +'<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+Math.max(0,w).toFixed(1)+'" height="'+Math.max(0,h).toFixed(1)+'" rx="6" style="fill:var('+cor+')"/>';
    if(w>74&&h>38){ var n=d.k, max=Math.floor((w-16)/6.4); if(n.length>max)n=n.substring(0,Math.max(4,max-1))+'…';
      var l2=D_PCT(pct)+' · '+D_USDc(d.v); if(l2.length*6.4>w-16)l2=D_PCT(pct);
      s+=vgT(x+8,y+18,esc(n),{c:tc,w:600,s:11.5})+vgT(x+8,y+33,l2,{c:tc,n:true,s:10.5}); }
    s+='</g>';
  });
  el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Valor por fornecedor como áreas proporcionais">'+s+'</svg>';
  if(txt){ var top3=ks.filter(function(k){return k!==rotOutros;}).slice(0,3), v3=top3.reduce(function(s,k){return s+mp[k].p+mp[k].a;},0);
    txt.textContent=top3.length>=3?'Os 3 maiores fornecedores ficam com '+D_PCT(v3/tot*100)+' do valor.':top3.length?'Só '+top3.length+' fornecedor(es) nos lançamentos filtrados.':''; }
}

var ALERTA_NIVEL={
  alto:['Crítico','vg-p-er','octa','--erro','--erro-bg','Requerem ação imediata'],
  medio:['Atenção','vg-p-se','alerta','--vg-serio','--vg-serio-bg','Monitorar de perto'],
  leve:['Leve','vg-p-al','alerta','--alerta','--alerta-bg','Saldo acima de 75%'],
  info:['Informativo','vg-p-in','info','--info','--info-bg','Pendências e avisos']
};
function renderAlertas(){
  var alertas=[];
  function acaoSaldo(){ return _podeSaldo?{t:'Abrir saldo',js:"mudarAba('saldo')"}:{t:'Abrir atividades',href:'atividades.html'}; }
  D.sal.filter(function(s){return s.status_saldo==='extrapolado';}).forEach(function(s){
    alertas.push({n:'alto',cod:s.codigo,t:'Saldo estourado',d:'TDRs somam '+D_USD(s.comprometido_usd)+' contra orçamento de '+D_USD(s.orcamento_usd)+' ('+Math.round(parseFloat(s.pct_comprometido||0))+'%)',a:acaoSaldo()});
  });
  D.contr.filter(function(c){return c.status==='aguardando_cobertura';}).forEach(function(c){
    alertas.push({n:'medio',t:'Contrato '+c.numero+' aguardando cobertura',d:'Valor acima do saldo livre da atividade: produtos e lançamentos ficam travados até a cobertura',a:{t:'Ver contratos',href:'contratos.html'}});
  });
  D.sal.filter(function(s){return s.status_saldo==='critico';}).forEach(function(s){
    alertas.push({n:'medio',cod:s.codigo,t:'Saldo crítico',d:Math.round(parseFloat(s.pct_comprometido||0))+'% comprometido · saldo livre '+D_USD(s.saldo_livre_usd),a:acaoSaldo()});
  });
  D.sal.filter(function(s){return s.status_saldo==='atencao';}).forEach(function(s){
    alertas.push({n:'leve',cod:s.codigo,t:Math.round(parseFloat(s.pct_comprometido||0))+'% comprometido',d:'Saldo restante '+D_USD(s.saldo_livre_usd),a:acaoSaldo()});
  });
  D.tdrs.filter(function(t){return tdrFase(t.status)==='submetido';}).forEach(function(t){
    alertas.push({n:'info',t:'TDR '+t.numero+' aguardando revisão interna',d:'Objeto: '+(t.objeto_pt||'').substring(0,80)+((t.objeto_pt||'').length>80?'…':''),a:{t:'Abrir TDRs',href:'tdrs.html'}});
  });
  var semTdr=D.atv.filter(function(a){return !D.tdrs.some(function(t){return t.atividade_id===a.id&&t.status!=='cancelado';});});
  if(semTdr.length>0)alertas.push({n:'info',t:semTdr.length+' atividade(s) sem TDR cadastrado',d:semTdr.slice(0,6).map(function(a){return a.codigo;}).join(', ')+(semTdr.length>6?' e mais '+(semTdr.length-6):'')+' · sem comprometimento financeiro registrado',a:{t:'Abrir TDRs',href:'tdrs.html'}});

  var cnt={alto:0,medio:0,leve:0,info:0};
  alertas.forEach(function(a){cnt[a.n]++;});
  vgContador('alertas',alertas.length);

  var h='<div class="vg-kpis">'+['alto','medio','leve','info'].map(function(k){var n=ALERTA_NIVEL[k];
    return '<button type="button" class="vg-kpi" data-nivel="'+k+'" aria-pressed="false" onclick="vgFiltrarAlertas(\''+k+'\')">'
      +'<div class="vg-kpi-l"><span class="vg-pill '+n[1]+'">'+vgIc(n[2],'p')+n[0]+'</span></div>'
      +'<div class="vg-kpi-v'+(cnt[k]&&k==='alto'?' vg-v-erro':'')+'">'+cnt[k]+'</div><div class="vg-kpi-s">'+n[5]+'</div></button>';}).join('')+'</div>';

  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Todos os alertas ('+alertas.length+')</h3><div class="vg-sub" id="al-filtro-txt">Clique num contador acima para filtrar</div></div></div>';
  if(alertas.length===0){
    h+=vgVazio('Nenhum alerta ativo. Projeto em conformidade.');
  } else {
    h+='<div class="vg-lista" id="lista-alertas">';
    var ordem={alto:0,medio:1,leve:2,info:3};
    alertas.sort(function(a,b){return ordem[a.n]-ordem[b.n];}).forEach(function(a){
      var n=ALERTA_NIVEL[a.n];
      var btn=a.a?(a.a.href?'<a class="vg-btn peq" href="'+a.a.href+'">'+esc(a.a.t)+'</a>':'<button type="button" class="vg-btn peq" onclick="'+a.a.js+'">'+esc(a.a.t)+'</button>'):'';
      h+='<div class="vg-item" data-nivel="'+a.n+'">'
        +'<span class="vg-ico" style="background:var('+n[4]+');color:var('+n[3]+')">'+vgIc(n[2])+'</span>'
        +'<div style="min-width:0"><div class="vg-it-t">'+(a.cod?'<span class="vg-cod">'+esc(a.cod)+'</span> ':'')+esc(a.t)+'</div><div class="vg-it-s">'+esc(a.d)+'</div></div>'
        +'<div class="vg-it-a"><span class="vg-pill '+n[1]+'">'+n[0]+'</span>'+btn+'</div></div>';
    });
    h+='</div>';
  }
  h+='</div>';
  document.getElementById('pane-alertas').innerHTML=h;

}
window.vgFiltrarAlertas=function(k){
  var bs=document.querySelectorAll('#pane-alertas button.vg-kpi');
  var ativo=document.querySelector('#pane-alertas button.vg-kpi[data-nivel="'+k+'"]');
  var ligar=ativo&&ativo.getAttribute('aria-pressed')!=='true';
  bs.forEach(function(b){b.setAttribute('aria-pressed',String(ligar&&b===ativo));});
  document.querySelectorAll('#lista-alertas .vg-item').forEach(function(it){ it.hidden=ligar&&it.dataset.nivel!==k; });
  var t=document.getElementById('al-filtro-txt');
  if(t) t.textContent=ligar?'Mostrando só: '+ALERTA_NIVEL[k][0]+' · clique de novo para ver todos':'Clique num contador acima para filtrar';
};

// ── PAINEL DE TAREFAS ─────────────────────────────────────
async function renderTarefas() {
  var el = document.getElementById('pane-tarefas');
  if(!el) return;
  _vgTarefasEm = Date.now();
  if(!el.firstChild) el.innerHTML = '<div class="empty-state"><div class="spinner"></div></div>';

  // Buscar tarefas, vencimentos, devolvidos e notificações em paralelo
  var [rTarefas, rVenc, rDevolvidas, rConf, rCom, rNotifAval, rNotifDev, rNotifOutras] = await Promise.all([
    db.rpc('get_minhas_tarefas'),
    db.rpc('get_produtos_vencendo', { dias_limite: 30 }),
    db.rpc('get_minhas_entregas_devolvidas'),
    db.rpc('fn_conf_fila', { p_modo: 'atual' }),
    db.rpc('fn_comunicado_lista'),
    db.from('notificacoes')
      .select('id,titulo,mensagem,tipo,link,entidade_id,criado_em')
      .eq('usuario_id', appState.usuario.id)
      .eq('tipo', 'produto_para_avaliar')
      .eq('lida', false)
      .order('criado_em', {ascending: false})
      .limit(10),
    db.from('notificacoes')
      .select('id,titulo,mensagem,tipo,link,entidade_id,criado_em')
      .eq('usuario_id', appState.usuario.id)
      .eq('tipo', 'produto_devolvido')
      .eq('lida', false)
      .order('criado_em', {ascending: false})
      .limit(10),
    db.from('notificacoes')
      .select('id,titulo,mensagem,tipo,link,entidade_id,criado_em')
      .eq('usuario_id', appState.usuario.id)
      .eq('lida', false)
      .not('tipo', 'in', '("produto_para_avaliar","produto_devolvido")')
      .order('criado_em', {ascending: false})
      .limit(5)
  ]);

  var tarefas     = rTarefas.data     || [];
  var vencendo    = rVenc.data        || [];
  var devolvidas  = rDevolvidas.data  || [];
  // Conferências da coordenação que cabem a esta pessoa: parte ainda não feita e sem bloqueio (não designada,
  // fez a avaliação técnica ou é o fornecedor). A regra é do banco (fn_conf_bloqueio); aqui só se filtra.
  var conferencias = (Array.isArray(rConf.data) ? rConf.data : []).map(function(e){
    var partes = ['matriz','genero'].filter(function(p){ return !(e.partes && e.partes[p]) && !(e.bloqueio && e.bloqueio[p]); });
    return partes.length ? { e: e, partes: partes } : null;
  }).filter(Boolean);
  // Falha ao ler uma fonte aparece no quadro (antes virava lista vazia e escondia o erro)
  if (rTarefas.error) console.error('get_minhas_tarefas', rTarefas.error);
  if (rVenc.error) console.error('get_produtos_vencendo', rVenc.error);
  if (rDevolvidas.error) console.error('get_minhas_entregas_devolvidas', rDevolvidas.error);
  if (rConf.error) console.error('fn_conf_fila', rConf.error);
  if (rCom.error) console.error('fn_comunicado_lista', rCom.error);
  // Comunicados recebidos que ainda pedem a ciência desta pessoa (regra no banco: fn_comunicado_lista)
  var comunicados = ((rCom.data && rCom.data.recebidos) || []).filter(function(c){ return !c.ciente_em; });
  var notifAval   = rNotifAval.data   || [];
  var notifDev    = rNotifDev.data    || [];
  var notifOutras = rNotifOutras.data || [];

  // ── Verificar status atual das entidades para detectar notificações já atendidas ──
  // Garante que o painel não mostre "pendente" para itens que outro usuário já resolveu.
  var prodIdsAval  = notifAval.filter(function(n){ return n.entidade_id; }).map(function(n){ return n.entidade_id; });
  var prodIdsDev   = notifDev.filter(function(n){ return n.entidade_id; }).map(function(n){ return n.entidade_id; });
  var prodIdsPag   = notifOutras.filter(function(n){ return n.tipo==='produto_aguarda_pagamento' && n.entidade_id; }).map(function(n){ return n.entidade_id; });
  var viagIds      = notifOutras.filter(function(n){ return n.tipo==='viagem_solicitada' && n.entidade_id; }).map(function(n){ return n.entidade_id; });
  var tdrIdsOut    = notifOutras.filter(function(n){ return n.tipo==='tdr_para_revisar' && n.entidade_id; }).map(function(n){ return n.entidade_id; });

  // IDs únicos de contratos_produtos (aval + dev + pag)
  var cpIdsUnicos = [...new Set([...prodIdsAval, ...prodIdsDev, ...prodIdsPag])];

  var statusProdAval = {}, statusProdDev = {}, statusProdPag = {}, statusViag = {}, statusTdrOut = {};
  await Promise.all([
    cpIdsUnicos.length && db.from('contratos_produtos').select('id,situacao').in('id', cpIdsUnicos)
      .then(function(r){ (r.data||[]).forEach(function(p){
        statusProdAval[p.id] = p.situacao;
        statusProdDev[p.id]  = p.situacao;
        statusProdPag[p.id]  = p.situacao;
      }); }),
    viagIds.length     && db.from('viagem_protocolos').select('id,situacao').in('id', viagIds)
      .then(function(r){ (r.data||[]).forEach(function(v){ statusViag[v.id]=v.situacao; }); }),
    tdrIdsOut.length   && db.from('tdrs').select('id,status').in('id', tdrIdsOut)
      .then(function(r){ (r.data||[]).forEach(function(t){ statusTdrOut[t.id]=t.status; }); }),
  ].filter(Boolean));

  // Separar notifAval em ativas vs já atendidas por outro usuário
  var notifAvalAtivas = [], notifAvalAtendidas = [];
  notifAval.forEach(function(n) {
    var sit = statusProdAval[n.entidade_id];
    if (sit && sit !== 'em_analise') notifAvalAtendidas.push(n);
    else notifAvalAtivas.push(n);
  });
  // Separar notifDev: se produto não está mais "devolvido" (foi resubmetido), já foi atendido
  var notifDevAtivas = [], notifDevAtendidas = [];
  notifDev.forEach(function(n) {
    var sit = statusProdDev[n.entidade_id];
    // Permanece devolvido quando situação ainda indica pendência de correção
    var pendDev = !sit || sit === 'devolvido' || sit === 'pendente';
    if (pendDev) notifDevAtivas.push(n);
    else notifDevAtendidas.push(n);
  });
  // Separar notifOutras: viagens aprovadas/rejeitadas, TDRs resolvidos e pagamentos já feitos
  var notifOutrasPend = [], notifOutrasAtend = [];
  var tdrPendentes = ['rascunho','revisao_interna','enviado_unesco','retorno_unesco','submetido','pendente_correcao'];
  notifOutras.forEach(function(n) {
    var atendido = false;
    if (n.tipo === 'produto_aguarda_pagamento' && n.entidade_id) {
      var sit = statusProdPag[n.entidade_id];
      // Órfão (registro deletado/substituído) ou já pago
      if (!sit || sit === 'pago') atendido = true;
    } else if (n.tipo === 'viagem_solicitada' && n.entidade_id) {
      var sit = statusViag[n.entidade_id];
      if (sit && sit !== 'solicitado') atendido = true;
    } else if (n.tipo === 'tdr_para_revisar' && n.entidade_id) {
      var sit = statusTdrOut[n.entidade_id];
      if (sit && !tdrPendentes.includes(sit)) atendido = true;
    }
    if (atendido) notifOutrasAtend.push(n);
    else notifOutrasPend.push(n);
  });

  // Auto-marcar como lida as que já foram atendidas (disparo sem aguardar)
  var idsParaMarcar = notifAvalAtendidas.concat(notifDevAtendidas).concat(notifOutrasAtend).map(function(n){ return n.id; });
  if (idsParaMarcar.length) {
    db.from('notificacoes').update({ lida: true, lida_em: new Date().toISOString() })
      .in('id', idsParaMarcar).then(function(){}).catch(function(){});
  }

  // Usar listas filtradas daqui em diante
  notifAval   = notifAvalAtivas;
  notifDev    = notifDevAtivas;
  notifOutras = notifOutrasPend;

  var perfil   = appState.perfil;
  var nome     = appState.usuario?.nome_completo?.split(' ')[0] || '';
  var hora     = new Date().getHours();
  var saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';

  var totalAval = tarefas.length || notifAval.length;
  var totalDev  = devolvidas.length || notifDev.length;
  vgContador('tarefas', totalAval + totalDev + conferencias.length + comunicados.length);
  function q(s){ return String(s||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'"); }
  function notifClick(n){ return "clicarNotif('"+q(n.id)+"','"+q(n.link)+"','"+q(n.entidade_id)+"')"; }
  function dtHora(d){ return d ? new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : ''; }
  // item de lista: ícone + texto + ação
  function item(o){
    return '<div class="vg-item'+(o.clic?' clic':'')+'"'+(o.atv!=null?' data-atv="'+esc(o.atv)+'"':'')+(o.clic?' role="button" tabindex="0" onclick="'+o.clic+'" onkeydown="if(event.key===\'Enter\')'+o.clic.replace(/"/g,'&quot;')+'"':'')+'>'
      +'<span class="vg-ico" style="background:var('+o.bg+');color:var('+o.cor+')">'+vgIc(o.ic)+'</span>'
      +'<div style="min-width:0"><div class="vg-it-t">'+o.t+'</div>'+(o.s?'<div class="vg-it-s">'+o.s+'</div>':'')+(o.extra||'')+(o.m?'<div class="vg-it-m">'+o.m+'</div>':'')+'</div>'
      +'<div class="vg-it-a">'+(o.a||'')+'</div></div>';
  }
  function filtrosAval(cods,total,contar){
    if(cods.length<2) return '';
    return '<div class="vg-seg" role="group" aria-label="Filtrar por atividade"><button type="button" class="pill-aval" aria-pressed="true" onclick="filtrarAval(null,this)">Todas ('+total+')</button>'
      +cods.map(function(cod){return '<button type="button" class="pill-aval" aria-pressed="false" onclick="filtrarAval(\''+q(esc(cod))+'\',this)">'+esc(cod)+' ('+contar(cod)+')</button>';}).join('')+'</div>';
  }

  var h = '';

  // ── Faixa de saudação ─────────────────────────────────────
  var resumoTxt;
  if(totalAval === 0 && totalDev === 0 && conferencias.length === 0 && comunicados.length === 0 && vencendo.length === 0 && notifOutras.length === 0) resumoTxt = 'Você não tem tarefas pendentes no momento.';
  else {
    var partes = [];
    if(comunicados.length) partes.push(comunicados.length + ' comunicado(s) aguardando sua ciência');
    if(totalAval) partes.push(totalAval + ' produto(s) aguardando avaliação');
    if(totalDev)  partes.push(totalDev  + ' produto(s) devolvido(s) para correção');
    if(conferencias.length) partes.push(conferencias.length + ' produto(s) para conferir');
    if(vencendo.length) partes.push(vencendo.length + ' produto(s) com vencimento próximo');
    resumoTxt = partes.length ? partes.join(' · ') : 'Você tem notificações não lidas.';
  }
  h += '<div class="vg-saud"><div><h2>'+saudacao+', '+esc(nome)+'</h2><p>'+esc(resumoTxt)+'</p></div>'
    + '<div class="vg-saud-n"><div><b>'+totalAval+'</b><span>avaliações</span></div><div><b>'+totalDev+'</b><span>devolvidos</span></div>'
    + '<div><b>'+vencendo.length+'</b><span>vencem em 30 dias</span></div><div><b>'+notifOutras.length+'</b><span>notificações</span></div>'
    + '<button type="button" id="vg-saud-ed" class="vg-saud-ed" hidden onclick="vgEdIrPara()"></button></div></div>';

  // Editais publicados (todos veem; preenchido por renderEditais)
  h += '<div id="vg-editais"></div>';

  h += '<div class="vg-g2">';

  // ── COLUNA ESQUERDA: Avaliações + Devolvidos ─────────────
  h += '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">';
  if(comunicados.length) {
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Comunicados aguardando sua ciência</h3><div class="vg-sub">Leia e confirme que está ciente</div></div>'
      + '<span class="vg-pill vg-p-in">'+comunicados.length+'</span></div><div class="vg-lista">';
    comunicados.forEach(function(c) {
      var dias = c.enviado_em ? Math.max(0, Math.floor((Date.now() - new Date(c.enviado_em)) / 86400000)) : null;
      var meta = (c.lido_em ? '<span class="vg-pill vg-p-ne">Lido</span>' : '<span class="vg-pill vg-p-in">Não lido</span>')
        + (c.enviado_em ? '<span>Enviado '+dtHora(c.enviado_em)+'</span>' : '')
        + (dias !== null && dias >= 3 ? '<span class="vg-pill vg-p-er">'+vgIc('alerta','p')+dias+'d sem ciência</span>' : '')
        + (c.n_anexos ? '<span>'+vgIc('clipe','p')+' '+c.n_anexos+' anexo(s)</span>' : '')
        + (c.retifica ? '<span class="vg-pill vg-p-al">Retifica '+esc(c.retifica)+'</span>' : '');
      h += item({cor:'--info',bg:'--info-bg',ic:'megafone',
        t:esc(c.codigo||'')+' — '+esc(c.titulo||''), s:c.remetente ? 'De '+esc(c.remetente) : '',
        m:meta, a:'<a href="tarefas.html?comunicado='+encodeURIComponent(c.id)+'" class="vg-btn pri peq">'+vgIc('check','p')+'Ler e dar ciência</a>'});
    });
    h += '</div></div>';
  } else if(rCom.error) {
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Comunicados</h3></div></div>'+vgErroCarga('os comunicados', rCom.error)+'</div>';
  }
  h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Avaliações pendentes</h3><div class="vg-sub">Produtos entregues aguardando seu parecer</div></div>'
    + (totalAval?'<span class="vg-pill vg-p-in">'+totalAval+'</span>':'')+'</div>';

  if(tarefas.length) {
    // Fonte primária: produtos em_analise no banco
    var atvMap = {};
    tarefas.forEach(function(t){ if(t.atividade_cod) atvMap[t.atividade_cod] = 1; });
    h += filtrosAval(Object.keys(atvMap),tarefas.length,function(cod){return tarefas.filter(function(t){return t.atividade_cod===cod;}).length;});
    h += '<div class="vg-lista" id="lista-aval">';
    tarefas.forEach(function(t) {
      var dias = parseInt(t.dias_aguardando) || 0;
      var urgente = dias >= 3;
      var meta = '<span class="vg-pill vg-p-in">Em avaliação</span>'
        + (t.dt_entrega ? '<span>Entregue '+D_DATE(t.dt_entrega)+'</span>' : '')
        + '<span class="vg-pill '+(urgente?'vg-p-er':'vg-p-ne')+'">'+(urgente?vgIc('alerta','p'):'')+dias+'d aguardando</span>'
        + (t.arquivo_nome ? '<span>'+vgIc('clipe','p')+' '+esc(t.arquivo_nome.substring(0,24))+'</span>' : '');
      h += item({atv:t.atividade_cod||'',cor:'--info',bg:'--info-bg',ic:'doc',
        t:'Produto '+esc(t.produto_num)+' — '+esc((t.produto_desc||'').substring(0,60))+((t.produto_desc||'').length>60?'…':''),
        s:'<span class="vg-cod">'+esc(t.atividade_cod||'')+'</span> '+esc((t.atividade_nome||'').substring(0,50))+((t.atividade_nome||'').length>50?'…':''),
        m:meta, a:'<a href="produtos.html?entrega='+encodeURIComponent(t.entrega_id)+'" class="vg-btn pri peq">'+vgIc('busca','p')+'Avaliar</a>'});
    });
    h += '</div>';
  } else if(notifAval.length) {
    // Fallback: notificações produto_para_avaliar não lidas ("Produto aguardando avaliação — AT-001")
    var atvMapN = {};
    notifAval.forEach(function(n){ var cod = (n.titulo||'').split(' — ')[1] || ''; if(cod) atvMapN[cod] = 1; });
    h += filtrosAval(Object.keys(atvMapN),notifAval.length,function(cod){return notifAval.filter(function(n){return (n.titulo||'').endsWith('— '+cod);}).length;});
    h += '<div class="vg-lista" id="lista-aval">';
    notifAval.forEach(function(n) {
      h += item({atv:(n.titulo||'').split(' — ')[1]||'',cor:'--alerta',bg:'--alerta-bg',ic:'doc',clic:notifClick(n),
        t:esc(n.titulo||''), s:n.mensagem?esc((n.mensagem||'').substring(0,80)):'',
        m:'<span class="vg-pill vg-p-al">Aguarda avaliação</span><span>'+dtHora(n.criado_em)+'</span>',
        a:'<button type="button" class="vg-btn pri peq" onclick="event.stopPropagation();'+notifClick(n)+'">'+vgIc('busca','p')+'Avaliar</button>'});
    });
    h += '</div>';
  } else if(rTarefas.error) {
    h += vgErroCarga('as avaliações pendentes', rTarefas.error);
  } else {
    h += vgVazio('Nenhuma avaliação pendente');
  }
  h += '</div>';

  if(conferencias.length) {
    var nmParte = {matriz:'Matriz', genero:'Gênero e raça'};
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Conferências pendentes</h3><div class="vg-sub">Produtos aprovados na avaliação técnica aguardando a sua conferência</div></div>'
      + '<span class="vg-pill vg-p-in">'+conferencias.length+'</span></div><div class="vg-lista">';
    conferencias.forEach(function(c) {
      var e = c.e, desde = e.iniciada_em || e.despachado_em;
      var dias = desde ? Math.max(0, Math.floor((Date.now() - new Date(desde)) / 86400000)) : null;
      var meta = c.partes.map(function(p){ return '<span class="vg-pill vg-p-in">'+nmParte[p]+'</span>'; }).join('')
        + (dias !== null ? '<span class="vg-pill '+(dias>=7?'vg-p-er':'vg-p-ne')+'">'+(dias>=7?vgIc('alerta','p'):'')+dias+'d em conferência</span>' : '');
      h += item({atv:e.atividade_codigo||'',cor:'--info',bg:'--info-bg',ic:'check',
        t:'Produto '+esc(e.numero_produto)+' — '+esc((e.descricao||'').substring(0,60))+((e.descricao||'').length>60?'…':''),
        s:'<span class="vg-cod">'+esc(e.atividade_codigo||'')+'</span> Contrato '+esc(e.contrato_numero||'')+(e.fornecedor?' · '+esc(e.fornecedor):''),
        m:meta, a:'<a href="produtos.html?conferencia='+encodeURIComponent(e.entrega_id)+'&parte='+c.partes[0]+'" class="vg-btn pri peq">'+vgIc('check','p')+'Conferir</a>'});
    });
    h += '</div></div>';
  } else if(rConf.error) {
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Conferências pendentes</h3></div></div>'+vgErroCarga('as conferências', rConf.error)+'</div>';
  }

  if(rDevolvidas.error && !notifDev.length) {
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Produtos devolvidos para você</h3></div></div>'+vgErroCarga('os produtos devolvidos', rDevolvidas.error)+'</div>';
  }

  if(totalDev) {
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Produtos devolvidos para você</h3><div class="vg-sub">Aguardando correção e reenvio</div></div><span class="vg-pill vg-p-er">'+totalDev+'</span></div><div class="vg-lista">';
    if(devolvidas.length) {
      devolvidas.forEach(function(d) {
        var venc = d.dt_vencimento ? new Date(d.dt_vencimento+'T12:00:00') : null;
        var diasV = venc ? Math.ceil((venc - new Date()) / 86400000) : null;
        var vencTxt = '';
        if(diasV !== null) {
          if(diasV < 0) vencTxt = '<span class="vg-pill vg-p-er">'+vgIc('relogio','p')+Math.abs(diasV)+'d vencido</span>';
          else if(diasV <= 7) vencTxt = '<span class="vg-pill vg-p-al">'+vgIc('relogio','p')+'Vence em '+diasV+'d</span>';
        }
        var dtDesp = d.despachado_em ? new Date(d.despachado_em).toLocaleDateString('pt-BR') : '';
        h += item({cor:'--erro',bg:'--erro-bg',ic:'voltar',
          t:'Produto '+esc(d.produto_num)+' — '+esc((d.produto_desc||'').substring(0,60))+((d.produto_desc||'').length>60?'…':''),
          s:d.atividade_cod?'<span class="vg-cod">'+esc(d.atividade_cod)+'</span> '+esc((d.atividade_nome||'').substring(0,50)):'',
          extra:d.despacho_texto?'<div class="vg-citacao">'+esc(d.despacho_texto.substring(0,140))+(d.despacho_texto.length>140?'…':'')+'</div>':'',
          m:'<span class="vg-pill vg-p-er">Devolvido</span>'+(dtDesp?'<span>Devolvido '+dtDesp+'</span>':'')+vencTxt,
          a:'<a href="produtos.html?entrega='+encodeURIComponent(d.entrega_id)+'" class="vg-btn perigo peq">'+vgIc('voltar','p')+'Corrigir</a>'});
      });
    } else {
      notifDev.forEach(function(n) {
        h += item({cor:'--erro',bg:'--erro-bg',ic:'voltar',clic:notifClick(n),t:esc(n.titulo||''),
          extra:n.mensagem?'<div class="vg-citacao">'+esc((n.mensagem||'').substring(0,140))+'</div>':'',
          m:'<span class="vg-pill vg-p-er">Devolvido</span><span>'+dtHora(n.criado_em)+'</span>',
          a:'<button type="button" class="vg-btn perigo peq" onclick="event.stopPropagation();'+notifClick(n)+'">'+vgIc('voltar','p')+'Corrigir</button>'});
      });
    }
    h += '</div></div>';
  }
  h += '</div>';

  // ── COLUNA DIREITA: Vencimentos + Notificações ───────────
  h += '<div style="display:flex;flex-direction:column;gap:16px;min-width:0">';
  h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Vencimentos próximos</h3><div class="vg-sub">Produtos com prazo nos próximos 30 dias ou vencidos há até 90 dias</div></div>'
    + (vencendo.length?'<span class="vg-pill vg-p-al">'+vencendo.length+'</span>':'')+'</div>';
  if(rVenc.error) {
    h += vgErroCarga('os vencimentos', rVenc.error);
  } else if(!vencendo.length) {
    h += vgVazio('Nenhum vencimento próximo');
  } else {
    h += '<div>';
    var sitNm = {pendente:['Pendente','vg-p-al'],em_analise:['Em avaliação','vg-p-in'],em_conferencia:['Em conferência','vg-p-in'],entrega_parcial:['Parcial','vg-p-ia']};
    vencendo.forEach(function(v) {
      var dias = parseInt(v.dias_restantes);
      var vencido = dias < 0;
      var cls = vencido ? 'vg-p-er' : dias <= 7 ? 'vg-p-al' : 'vg-p-ne';
      var sit = sitNm[v.situacao] || [v.situacao||'—','vg-p-ne'];
      h += '<div class="vg-venc"><div class="vg-venc-d '+cls+'">'+Math.abs(dias)+'<small>'+(vencido?'dias atrás':'dias')+'</small></div>'
        + '<div style="min-width:0"><div class="vg-it-t">Produto '+esc(v.produto_num)+' — '+esc((v.produto_desc||'').substring(0,50))+((v.produto_desc||'').length>50?'…':'')+'</div>'
        + '<div class="vg-it-s"><span class="vg-cod">'+esc(v.atividade_cod||'')+'</span> Contrato '+esc(v.contrato_numero||'')+' <span class="vg-pill '+sit[1]+'">'+esc(sit[0])+'</span></div></div></div>';
    });
    h += '</div>';
  }
  h += '</div>';

  // Notificações não lidas (exceto produto_para_avaliar — já exibidas acima)
  if(notifOutras.length) {
    var icoNotif = {produto_aprovado:'check',produto_devolvido:'voltar',tdr_para_revisar:'doc',viagem_solicitada:'aviao',viagem_aprovada:'check',viagem_prestacao:'recibo'};
    h += '<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Notificações</h3><div class="vg-sub">Não lidas · clique para abrir</div></div><span class="vg-pill vg-p-er">'+notifOutras.length+'</span></div><div class="vg-lista">';
    notifOutras.forEach(function(n) {
      var temLink = !!(n.link || n.entidade_id);
      h += item({cor:'--txt-3',bg:'--bg-2',ic:icoNotif[n.tipo]||'sino',clic:temLink?notifClick(n):null,
        t:esc((n.titulo||'').substring(0,70)), s:n.mensagem?esc((n.mensagem||'').substring(0,80)):'',
        a:'<span class="vg-nota">'+dtHora(n.criado_em)+'</span>'+(temLink?vgIc('seta','p'):'')});
    });
    h += '</div><button type="button" onclick="abrirSino()" class="vg-btn" style="align-self:center">Ver todas as notificações</button></div>';
  }

  h += '</div>'; // coluna direita
  h += '</div>'; // .vg-g2

  el.innerHTML = h;
  renderEditais();
}

// ── Editais publicados (rodadas de licitação dos TDRs) ──────
// Fonte: fn_editais_licitacao() — aberta a todo usuário ativo, sem contatos das empresas.
var VG_ED = { lista: [], filtro: 'abertos', exp: {} };
var VG_ED_SIT = { aberta:['Aberto','vg-p-in'], com_propostas:['Com propostas','vg-p-ok'], deserta:['Deserta','vg-p-al'],
  fracassada:['Fracassada','vg-p-al'], sem_proposta:['Sem proposta','vg-p-al'], cancelada:['Cancelada','vg-p-ne'] };
function vgEdHr(d){ return d ? new Date(d).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}) : ''; }
function vgEdUrl(u){ try { var x = new URL(String(u||'')); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch(e){ return ''; } }
async function renderEditais() {
  var el = document.getElementById('vg-editais'); if(!el) return;
  var r = await db.rpc('fn_editais_licitacao');
  if(r.error){ console.error('editais:', r.error); el.innerHTML = ''; return; }
  // mais novo primeiro (data de publicação da rodada)
  VG_ED.lista = (r.data || []).slice().sort(function(a,b){ return new Date(b.criado_em) - new Date(a.criado_em); });
  vgEdIndicar();
  if(!VG_ED.lista.length){ el.innerHTML = ''; return; }
  vgEdDesenhar();
}
// Indicativo dos editais abertos: número na faixa de saudação (leva ao painel) e selo azul na guia Minhas tarefas
function vgEdIndicar(){
  var ab = VG_ED.lista.filter(function(e){ return e.situacao === 'aberta'; }), agora = Date.now();
  var breve = ab.filter(function(e){ var t = e.prazo_em ? new Date(e.prazo_em).getTime() : null; return t && t >= agora && t - agora <= 2*864e5; }).length;
  var n = ab.length;
  var b = document.getElementById('vg-saud-ed');
  if(b){
    b.hidden = !n;
    b.innerHTML = vgIc('doc') + '<span class="vg-saud-ed-t"><b>'+n+'</b><span>edita'+(n===1?'l aberto':'is abertos')+'</span></span>'
      + (breve ? '<em>'+breve+' encerra'+(breve===1?'':'m')+' em até 2 dias</em>' : '') + vgIc('seta','p');
    b.setAttribute('aria-label', n+' edita'+(n===1?'l aberto':'is abertos')+(breve?', '+breve+' encerrando em até 2 dias':'')+'. Ver os editais');
  }
  var t = document.querySelector('.vg-tab[data-aba="tarefas"] .vg-cnt-ed');
  if(t){ t.hidden = !n; t.textContent = n; t.title = n+' edita'+(n===1?'l aberto':'is abertos'); t.className = 'vg-cnt-ed'+(breve?' urg':''); }
}
function vgEdIrPara(){
  VG_ED.filtro = 'abertos'; vgEdDesenhar();
  var el = document.getElementById('vg-editais'); if(!el) return;
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  var c = el.querySelector('.vg-ed'); if(c){ c.classList.remove('vg-ed-pisca'); void c.offsetWidth; c.classList.add('vg-ed-pisca'); }
  var f = el.querySelector('.vg-ed-f[data-f="abertos"]'); if(f) f.focus({ preventScroll: true });
}
window.vgEdIrPara = vgEdIrPara;
function vgEdFiltrar(f, btn){ VG_ED.filtro = f; vgEdDesenhar(); var b=document.querySelector('.vg-ed-f[data-f="'+f+'"]'); if(b) b.focus(); }
window.vgEdFiltrar = vgEdFiltrar;
function vgEdExpandir(id){
  VG_ED.exp[id] = !VG_ED.exp[id]; vgEdDesenhar();
  var b = document.querySelector('.vg-ed-mais[aria-controls="vg-ed-d-'+id+'"]'); if(b) b.focus();
}
window.vgEdExpandir = vgEdExpandir;
function vgEdDesenhar() {
  var el = document.getElementById('vg-editais'); if(!el) return;
  var todos = VG_ED.lista, agora = Date.now(), lim = agora - 30*864e5;
  var abertos = todos.filter(function(e){ return e.situacao === 'aberta'; });
  var recentes = todos.filter(function(e){ return e.situacao === 'aberta' || new Date(e.criado_em).getTime() >= lim || (e.resultado_em && new Date(e.resultado_em).getTime() >= lim); });
  var vis = VG_ED.filtro === 'abertos' ? abertos : VG_ED.filtro === 'recentes' ? recentes : todos;
  function bt(f, rot, n){ return '<button type="button" class="vg-ed-f" data-f="'+f+'" aria-pressed="'+(VG_ED.filtro===f)+'" onclick="vgEdFiltrar(\''+f+'\')">'+rot+' ('+n+')</button>'; }
  var h = '<div class="vg-card vg-ed"><div class="vg-card-h"><div><h3 class="vg-tit">Editais publicados</h3>'
    + '<div class="vg-sub">TDRs enviados para licitação ou contratação direta · prazos no horário do Acre</div></div>'
    + '<div class="vg-seg" role="group" aria-label="Mostrar editais">'+bt('abertos','Abertos',abertos.length)+bt('recentes','Últimos 30 dias',recentes.length)+bt('todos','Todos',todos.length)+'</div></div>';
  if(!vis.length){
    h += '<p class="vg-nota" style="margin:8px 0 0">'+(VG_ED.filtro==='abertos'?'Nenhum edital aberto agora.':'Nenhum edital neste período.')+'</p></div>';
    el.innerHTML = h; return;
  }
  h += '<div class="vg-ed-grade">';
  vis.forEach(function(e){
    var sit = VG_ED_SIT[e.situacao] || [e.situacao||'—','vg-p-ne'];
    var prazo = e.prazo_em ? new Date(e.prazo_em).getTime() : null;
    var selo = '<span class="vg-pill '+sit[1]+'">'+esc(sit[0])+'</span>';
    if(e.situacao === 'aberta' && prazo){
      var d = Math.ceil((prazo - agora)/864e5);
      selo += prazo < agora ? ' <span class="vg-pill vg-p-er">Prazo vencido</span>'
        : d <= 2 ? ' <span class="vg-pill vg-p-al">Encerra em '+(d<=1?'até 1 dia':d+' dias')+'</span>'
        : ' <span class="vg-pill vg-p-ne">Encerra em '+d+' dias</span>';
    }
    var url = vgEdUrl(e.edital_url);
    // nº do edital = numero_processo da rodada (a tela de licitação grava ali "Edital 019-2026…" ou o nº do processo UNESCO)
    var numEd = String(e.numero_processo||'').trim().replace(/^edital\s*(n[º°o.]*\s*)?/i,'').trim();
    if(!/[0-9A-Za-z]/.test(numEd)) numEd = '';
    var proc = [e.modalidade, e.rodada ? e.rodada+'ª rodada' : ''].filter(Boolean).map(esc).join(' · ');
    var enc = e.prazo_em ? vgEdHr(e.prazo_em) + (e.prazo_original && e.prazo_original !== e.prazo_em ? ' <span class="vg-nota">(prorrogado; era '+vgEdHr(e.prazo_original)+')</span>' : '') : '<span class="vg-nota">sem prazo</span>';
    var lista = '';
    if(e.n_empresas){
      lista = '<div class="vg-ed-lc">'+vgIc('tarefas','p')+' Lista curta: '+e.n_empresas+' empresa'+(e.n_empresas>1?'s':'');
      if(e.tarefa_contato_id) lista += ' · contato '+(e.subtarefas_feitas||0)+'/'+(e.subtarefas||0)
        + (e.tarefa_status==='concluida'?' <span class="vg-pill vg-p-ok">feito</span>':e.tarefa_status==='cancelada'?' <span class="vg-pill vg-p-ne">encerrada</span>':'');
      lista += '</div>';
    }
    var aberto = !!VG_ED.exp[e.rodada_id], did = 'vg-ed-d-'+esc(e.rodada_id);
    var objeto = e.objeto || 'Objeto não informado no TDR';
    var encCurto = e.prazo_em ? new Date(e.prazo_em).toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'}) : 'sem prazo';
    h += '<article class="vg-ed-c'+(e.situacao==='aberta'?' aberto':'')+(aberto?' exp':'')+'">'
      + '<div class="vg-ed-lin">'
      + '<div class="vg-ed-pri"><div class="vg-ed-top">'+(numEd?'<span class="vg-ed-num">Edital nº '+esc(numEd)+'</span>':'<span class="vg-ed-num sem">Edital sem número</span>')+'<span class="vg-cod">TDR '+esc(e.tdr_numero||'')+'</span>'+selo+'</div>'
      + '<p class="vg-ed-obj" title="'+esc(objeto)+'">'+esc(objeto)+'</p></div>'
      + '<div class="vg-ed-enc"><span>Encerra</span><b>'+esc(encCurto)+'</b></div>'
      + (url ? '<a class="vg-btn pri vg-ed-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+vgIc('link','p')+'Abrir edital</a>'
             : '<span class="vg-ed-semlink">Sem link do edital</span>')
      + '<button type="button" class="vg-btn peq vg-ed-mais" aria-expanded="'+aberto+'" aria-controls="'+did+'" onclick="vgEdExpandir(\''+esc(e.rodada_id)+'\')">'
      + (aberto?'Mostrar menos':'Mostrar mais')+vgIc('chev','p')+'</button>'
      + '</div>'
      + '<div class="vg-ed-det" id="'+did+'"'+(aberto?'':' hidden')+'>'
      + '<p class="vg-ed-objc">'+esc(objeto)+'</p>'
      + '<div class="vg-it-s">'+(e.atividade_codigo?'Atividade '+esc(e.atividade_codigo)+' · ':'')+proc+'</div>'
      + '<dl class="vg-ed-dt"><div><dt>Abertura</dt><dd>'+(e.dt_abertura?D_DATE(e.dt_abertura):'<span class="vg-nota">não informada</span>')+'</dd></div>'
      + '<div><dt>Encerramento</dt><dd>'+enc+'</dd></div>'
      + '<div><dt>Publicado em</dt><dd>'+vgEdHr(e.criado_em)+'</dd></div></dl>'
      + lista
      + (url ? '<div class="vg-ed-url">'+vgIc('link','p')+'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(url)+'</a></div>' : '')
      + '<div class="vg-ed-ac"><a class="vg-btn peq" href="tdrs.html?tdr='+encodeURIComponent(e.tdr_id)+'">'+vgIc('doc','p')+'Ver TDR</a>'
      + (e.pode_operar && e.situacao==='aberta' ? '<button type="button" class="vg-btn peq" onclick="vgEdNotificar(\''+esc(e.rodada_id)+'\',this)">'+vgIc('sino','p')+'Notificar</button>' : '')
      + '</div></div></article>';
  });
  h += '</div></div>';
  el.innerHTML = h;
}
async function vgEdNotificar(rodadaId, btn) {
  if(!confirm('Avisar de novo (sino e e-mail) o responsável e o substituto da atividade, a coordenação e o super_admin sobre este edital?')) return;
  btn.disabled = true;
  var r = await db.rpc('fn_lic_notificar_edital', { p_rodada: rodadaId });
  if(r.error){ btn.disabled = false; toast('Não foi possível notificar: '+r.error.message, 'error'); return; }
  try {
    var s = (await db.auth.getSession()).data.session;
    await fetch(SUPABASE_URL + '/functions/v1/enviar-email-tarefa', { method:'POST',
      headers:{ 'Content-Type':'application/json', Authorization:'Bearer '+(s?.access_token||''), apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ evento:'edital', rodada_id: rodadaId }) });
  } catch(e){ console.error('e-mail do edital:', e); }
  toast('Aviso enviado.', 'success');
  btn.disabled = false;
}
window.vgEdNotificar = vgEdNotificar;

function filtrarAval(cod, btn) {
  document.querySelectorAll('.pill-aval').forEach(function(b) { b.setAttribute('aria-pressed', String(b === btn)); });
  var lista = document.getElementById('lista-aval');
  if(!lista) return;
  lista.querySelectorAll('.vg-item').forEach(function(el) { el.hidden = !!cod && el.dataset.atv !== cod; });
}
window.filtrarAval = filtrarAval;

// ─────────────────────────────────────────────────────────
// GUIA 7 — COBERTURA DE INDICADORES
// ─────────────────────────────────────────────────────────
function renderCobertura(){
  var el=document.getElementById('pane-cobertura');
  if(!el)return;

  var resById={}; D.res.forEach(function(r){resById[r.id]=r;});
  var resNomes={}; D.res.forEach(function(r){resNomes[r.codigo]=r.nome_pt||r.nome||r.codigo;});
  var atvById={}; D.atv.forEach(function(a){atvById[a.id]=a;});
  // atividade → [matriz_item_id] e indicador → [atividade_id]
  var atvToMat={}, matToAtv={};
  D.atvMatriz.forEach(function(l){
    (atvToMat[l.atividade_id]=atvToMat[l.atividade_id]||[]).push(l.matriz_item_id);
    (matToAtv[l.matriz_item_id]=matToAtv[l.matriz_item_id]||[]).push(l.atividade_id);
  });
  var progMap={}; D.matrizProg.forEach(function(p){progMap[p.id]=p;});
  // contribuições confirmadas por indicador e mês
  var sparkByInd={};
  D.contribs.forEach(function(c){
    var dt=c.contratos_produtos_entregas&&c.contratos_produtos_entregas.dt_entrega;
    if(!dt)return;
    var m=dt.substring(0,7);
    if(!sparkByInd[c.matriz_item_id])sparkByInd[c.matriz_item_id]={};
    sparkByInd[c.matriz_item_id][m]=(sparkByInd[c.matriz_item_id][m]||0)+parseFloat(c.valor||0);
  });
  function corPct(p){ return p>=70?'--ok':p>=40?'--alerta':'--erro'; }

  // Minigráfico do acumulado confirmado; linha pontilhada = meta
  function sparkSVG(indId, meta){
    var byMonth=sparkByInd[indId]||{};
    var months=Object.keys(byMonth).sort().slice(-8);
    if(months.length<2)return'<div class="vg-nota" style="height:40px;display:flex;align-items:center">Sem histórico de contribuições</div>';
    var cum=0;
    var pts=months.map(function(m){cum+=byMonth[m];return cum;});
    var maxV=parseFloat(meta)||Math.max.apply(null,pts)||1;
    var W=200,H=40,pad=4;
    var coords=pts.map(function(v,i){ return [pad+i*(W-2*pad)/(pts.length-1), pad+(1-Math.min(v/maxV,1))*(H-2*pad)]; });
    var line=coords.map(function(c,i){return(i?'L':'M')+c[0].toFixed(1)+','+c[1].toFixed(1);}).join('');
    var fim=coords[coords.length-1];
    var cor=corPct(maxV>0?Math.min(pts[pts.length-1]/maxV,1)*100:0);
    return '<svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:40px;display:block" preserveAspectRatio="none" role="img" aria-label="Acumulado confirmado nos últimos meses">'
      +(parseFloat(meta)>0?'<line x1="'+pad+'" y1="'+pad+'" x2="'+(W-pad)+'" y2="'+pad+'" style="stroke:var(--lin-forte);stroke-dasharray:3 3" vector-effect="non-scaling-stroke"/>':'')
      +'<path d="'+line+' L'+fim[0].toFixed(1)+','+(H-pad)+' L'+pad+','+(H-pad)+' Z" style="fill:var('+cor+');opacity:.12"/>'
      +'<path d="'+line+'" style="fill:none;stroke:var('+cor+');stroke-width:2;stroke-linejoin:round;stroke-linecap:round" vector-effect="non-scaling-stroke"/>'
      +'<circle cx="'+fim[0].toFixed(1)+'" cy="'+fim[1].toFixed(1)+'" r="3.5" style="fill:var('+cor+');stroke:var(--sup);stroke-width:1.5"/>'
      +'</svg>';
  }

  // ── Resumo ───────────────────────────────────────────────
  var total=D.atv.length;
  var comVinculo=D.atv.filter(function(a){return(atvToMat[a.id]||[]).length>0;}).length;
  var semVinculo=total-comVinculo;
  var indOrfaos=D.matrizItens.filter(function(mi){return!(matToAtv[mi.id]||[]).length;}).length;
  var pctCob=total>0?Math.round(comVinculo/total*100):0;
  vgContador('cobertura',semVinculo+indOrfaos);

  var h='<div class="vg-kpis">'
    +vgKpi('fluxo','Total de atividades',String(total),'no projeto')
    +vgKpi('link','Com indicador vinculado',String(comVinculo),pctCob+'% do total',vgMeter([[pctCob,'--ok']]))
    +vgKpi('alerta','Sem vínculo com indicador','<span class="'+(semVinculo?'vg-v-erro':'')+'">'+semVinculo+'</span>','não aparecem na matriz')
    +vgKpi('alvo','Indicadores órfãos','<span class="'+(indOrfaos?'vg-v-serio':'')+'">'+indOrfaos+'</span>','de '+D.matrizItens.length+' na matriz')
    +'</div>';

  // ── Indicadores agrupados por resultado (seções recolhíveis) ──
  h+='<div><h3 class="vg-tit">Indicadores da Matriz de Resultados</h3><div class="vg-sub">Progresso confirmado, tendência e atividades que cobrem cada indicador</div></div>';
  if(!D.matrizItens.length){
    h+='<div class="vg-card">'+vgVazio('Nenhum indicador cadastrado na Matriz de Resultados.','info')+'</div>';
  } else {
    var resultadosUnicos=[];
    D.matrizItens.forEach(function(mi){if(resultadosUnicos.indexOf(mi.resultado)<0)resultadosUnicos.push(mi.resultado);});
    resultadosUnicos.sort();
    resultadosUnicos.forEach(function(res){
      var itensRes=D.matrizItens.filter(function(mi){return mi.resultado===res;});
      var tok=vgResTok(res);
      var rotRes=/^\d+$/.test(String(res))?'R'+res:String(res);
      var nomeRes=resNomes[rotRes]||resNomes[res]||rotRes;
      var comMetaR=itensRes.filter(function(mi){return parseFloat(mi.meta_numerica||0)>0;});
      var mediaR=comMetaR.length?Math.round(comMetaR.reduce(function(s,mi){return s+Math.min(parseFloat((progMap[mi.id]||{}).pct_confirmado||0),100);},0)/comMetaR.length):0;
      var indOrfaosR=itensRes.filter(function(mi){return!(matToAtv[mi.id]||[]).length;}).length;

      h+='<details class="vg-sec" open><summary><span class="vg-res" style="background:var('+tok+')">'+esc(rotRes)+'</span><span class="nm">'+esc(nomeRes)+'</span>'
        +'<span class="vg-meter" style="width:90px">'+'<i style="width:'+mediaR+'%;background:var('+tok+')"></i></span>'
        +'<span class="mono" style="font-size:12px;color:var(--txt)">'+mediaR+'%</span><span class="vg-nota">'+itensRes.length+' ind.</span>'
        +(indOrfaosR>0?'<span class="vg-pill vg-p-al">'+indOrfaosR+' sem atividade</span>':'')
        +vgIc('chev','vg-chev')+'</summary><div class="vg-sec-c">';

      itensRes.forEach(function(mi){
        var prog=progMap[mi.id]||{realizado_confirmado:0,realizado_pendente:0,pct_confirmado:0};
        var meta=parseFloat(mi.meta_numerica||0);
        var conf=parseFloat(prog.realizado_confirmado||0);
        var pend=parseFloat(prog.realizado_pendente||0);
        var pct=meta>0?Math.min(conf/meta*100,100):0;
        var pctPend=meta>0?Math.min(pend/meta*100,100-pct):0;
        var atvsIds=matToAtv[mi.id]||[];
        h+='<div class="vg-ind'+(atvsIds.length?'':' sem')+'"><div class="vg-ind-h"><div style="min-width:0">'
          +'<div class="vg-eyebrow" style="color:var('+tok+')">'+esc(mi.produto_codigo||'')+'</div><div class="vg-ind-n" title="'+esc(mi.indicador||'')+'">'+esc(mi.indicador||'')+'</div></div>'
          +(meta>0?'<span class="vg-ind-p" style="color:var('+corPct(pct)+')">'+Math.round(pct)+'%</span>':'')+'</div>';
        h+=sparkSVG(mi.id, meta);
        if(meta>0){
          h+=vgMeter([[pct,'--ok'],[pctPend,'--alerta']])
            +'<div class="vg-nota mono">'+conf.toLocaleString('pt-BR')+' confirmados'+(pend>0?' · '+pend.toLocaleString('pt-BR')+' pendentes':'')+' · meta '+meta.toLocaleString('pt-BR')+' '+esc(mi.unidade||'')+'</div>';
        } else {
          h+='<div class="vg-nota">Indicador qualitativo</div>';
        }
        h+='<div class="vg-ind-ats">';
        if(atvsIds.length){
          h+='<span>Atividades ('+atvsIds.length+'):</span>';
          atvsIds.slice(0,4).forEach(function(aid){ var a=atvById[aid]; if(a) h+='<span class="vg-cod" title="'+esc(a.nome_pt||a.nome||'')+'">'+esc(a.codigo)+'</span>'; });
          if(atvsIds.length>4)h+='<span>+'+(atvsIds.length-4)+'</span>';
        } else {
          h+='<span class="vg-pill vg-p-er">'+vgIc('alerta','p')+'Sem atividade vinculada</span>';
        }
        h+='</div></div>';
      });
      h+='</div></details>';
    });
  }

  // ── Tabela atividade × indicadores com vinculação inline ──
  var faseInfo={}; ATV_FASES.forEach(function(f){faseInfo[f[0]]=f;});
  var atvSort=D.atv.slice().sort(function(a,b){
    var la=(atvToMat[a.id]||[]).length,lb=(atvToMat[b.id]||[]).length;
    if(la===0&&lb>0)return-1;
    if(lb===0&&la>0)return 1;
    return(a.codigo||'').localeCompare(b.codigo||'');
  });
  var indOptsHtml='<option value="">Escolha um indicador…</option>';
  D.matrizItens.forEach(function(mi){ indOptsHtml+='<option value="'+mi.id+'">'+esc(mi.resultado+' · '+mi.produto_codigo+' — '+(mi.indicador||'').substring(0,60))+'</option>'; });

  h+='<div class="vg-card"><div class="vg-card-h"><div><h3 class="vg-tit">Atividades × indicadores da matriz</h3><div class="vg-sub">Vínculo de cada atividade com as metas que ela cobre · sem vínculo primeiro · use "Vincular" para adicionar</div></div>'
    +'<div class="vg-seg" role="group" aria-label="Mostrar"><button type="button" class="cob-f" aria-pressed="true" onclick="vgCobFiltro(false,this)">Todas</button><button type="button" class="cob-f" aria-pressed="false" onclick="vgCobFiltro(true,this)">Sem vínculo ('+semVinculo+')</button></div></div>';
  h+='<div class="vg-tbl-w"><table class="vg-tbl"><thead><tr><th>Código</th><th>Atividade</th><th>Resultado</th><th>Fase</th><th>Indicadores vinculados</th><th class="c">Melhor progresso</th><th></th></tr></thead><tbody id="cob-tbody">';
  atvSort.forEach(function(a){
    var rv=resById[a.resultado_id];
    var resCod=rv?rv.codigo:'—';
    var inds=atvToMat[a.id]||[];
    var semLink=inds.length===0;
    var f=faseInfo[a.fase];
    var bestPct=0;
    inds.forEach(function(mid){ var p=progMap[mid]; if(p&&parseFloat(p.pct_confirmado||0)>bestPct)bestPct=parseFloat(p.pct_confirmado||0); });
    var dropId='vdrop-'+a.id;
    h+='<tr data-sem="'+(semLink?1:0)+'">';
    h+='<td><span class="vg-cod">'+esc(a.codigo)+'</span></td>';
    h+='<td style="min-width:200px;max-width:320px;line-height:1.4">'+esc(a.nome_pt||a.nome||'')+'</td>';
    h+='<td>'+(rv?'<span class="vg-res" style="background:var('+vgResTok(resCod)+')">'+esc(resCod)+'</span>':'—')+'</td>';
    h+='<td>'+(f?'<span class="vg-pill vg-pf" style="--c:var('+f[2]+')">'+f[1]+'</span>':esc(a.fase||'—'))+'</td>';
    h+='<td>';
    if(semLink){
      h+='<span class="vg-pill vg-p-er">Sem indicador</span>';
    } else {
      h+='<div style="display:flex;flex-wrap:wrap;gap:4px">';
      inds.forEach(function(mid){
        var mi=D.matrizItens.find(function(x){return x.id===mid;});
        if(!mi)return;
        var pct2=parseFloat((progMap[mid]||{}).pct_confirmado||0);
        h+='<span class="vg-pill vg-p-ne" title="'+esc(mi.indicador||'')+'">'+esc(mi.produto_codigo)
          +(mi.meta_numerica?' <span class="mono" style="color:var('+corPct(pct2)+')">'+Math.round(pct2)+'%</span>':'')
          +'<button type="button" class="vg-x" onclick="desvincularInd(\''+a.id+'\',\''+mid+'\')" title="Remover vínculo" aria-label="Remover vínculo com '+esc(mi.produto_codigo)+'">×</button></span>';
      });
      h+='</div>';
    }
    h+='</td>';
    h+='<td class="c">'+(semLink?'<span class="vg-nota">—</span>':'<span class="mono" style="font-size:13px;color:var('+corPct(bestPct)+')">'+Math.round(bestPct)+'%</span>')+'</td>';
    h+='<td style="white-space:nowrap"><div style="position:relative;display:inline-block">'
      +'<button type="button" class="vg-btn peq" onclick="toggleVdrop(\''+dropId+'\')" aria-expanded="false">'+vgIc('mais','p')+'Vincular</button>'
      +'<div id="'+dropId+'" class="vg-vdrop" hidden><select aria-label="Indicador para vincular" onchange="vincularInd(\''+a.id+'\',this)">'+indOptsHtml+'</select></div>'
      +'</div></td>';
    h+='</tr>';
  });
  h+='</tbody></table></div></div>';

  el.innerHTML=h;
}

window.vgCobFiltro=function(so,btn){
  document.querySelectorAll('.cob-f').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});
  document.querySelectorAll('#cob-tbody tr').forEach(function(tr){ tr.hidden=so&&tr.dataset.sem!=='1'; });
};

window.toggleVdrop=function(id){
  var el=document.getElementById(id);
  if(!el)return;
  var abrir=el.hidden;
  document.querySelectorAll('.vg-vdrop').forEach(function(d){d.hidden=true;});
  el.hidden=!abrir;
  if(abrir){ var s=el.querySelector('select'); if(s)s.focus(); }
};

window.vincularInd=async function(atvId, sel){
  var matrizItemId=sel.value;
  if(!matrizItemId)return;
  sel.value='';
  var dropEl=sel.closest('.vg-vdrop');
  if(dropEl)dropEl.hidden=true;
  var{error}=await db.from('atividade_matriz').upsert({atividade_id:atvId,matriz_item_id:matrizItemId},{onConflict:'atividade_id,matriz_item_id'});
  if(error){toast('Erro ao vincular: '+error.message,'error');return;}
  var r=await db.from('atividade_matriz').select('atividade_id,matriz_item_id');
  D.atvMatriz=r.data||[];
  renderCobertura(); vgRedesenhar('ligacoes');
  toast('Indicador vinculado','success');
};

window.desvincularInd=async function(atvId, matrizItemId){
  if(!confirm('Remover vínculo entre esta atividade e o indicador?'))return;
  var{error}=await db.from('atividade_matriz').delete().eq('atividade_id',atvId).eq('matriz_item_id',matrizItemId);
  if(error){toast('Erro ao remover: '+error.message,'error');return;}
  var r=await db.from('atividade_matriz').select('atividade_id,matriz_item_id');
  D.atvMatriz=r.data||[];
  renderCobertura(); vgRedesenhar('ligacoes');
  toast('Vínculo removido','success');
};

// ── Ponte para a exportação (js/visao-geral-exportar.js): gráficos, cores do tema e guias visíveis ──
window.VGExp={
  charts:function(){ return CHARTS; },
  pinta:vgPinta, cor:vgCor, temaChart:vgTemaChart, ic:vgIc,
  // guias exportáveis (Minhas tarefas e Cobertura ficam de fora)
  abas:function(){ return ABAS.filter(function(a){return a[0]!=='tarefas';}).concat(_podeSaldo?[['saldo','Saldo de orçamento','balanca']]:[]); },
  // ao exportar, desenha antes as guias que a pessoa ainda não abriu
  pronto:function(){ if(!D.atv)return false; vgGarantirTodas(); return true; },
  // tabela de um gráfico desenhado na própria página (cartão com data-vg-tab)
  tabela:function(id){ return VG_TAB[id]?VG_TAB[id]():''; },
  acumModo:function(){ return _acumModoAtual; }
};

})();
