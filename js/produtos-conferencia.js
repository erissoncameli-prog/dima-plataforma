// ════════════════════════════════════════════════════════════════════════════
// Conferência da coordenação antes do pagamento (Produtos Entregues)
// Migração 20261130_produto_conferencia. A avaliação técnica leva a entrega a 'em_conferencia';
// duas conferências independentes (Matriz → Luciana, gênero → Larisse, designadas em
// "Quem confere") levam a 'aprovada' ⇒ lançamento a pagar + e-mail à UNESCO.
// A tela não decide nada: quem pode, o que falta e a conta das pessoas vêm do banco
// (fn_conf_fila, fn_conf_detalhe, fn_conf_concluir, fn_conf_devolver, fn_conf_designar).
// Depende de js/produtos.js (prIc, prAbrir, prFechar, enviarEmailProduto, renderStats…).
// ════════════════════════════════════════════════════════════════════════════
var ConfProd=(function(){
  var resumo=null, mapa={}, conferentes=[], det=null, parteAtual='', estado=null, enviando=false;
  var histSo=null;   // fila "Completar histórico" só com o que falta numa parte (vindo da Auditoria: ?conferencia=historico&parte=matriz)
  var NOME={matriz:'Matriz de Resultados',genero:'gênero'};
  var MARC=[
    [0,'Não se aplica','O produto não trata de igualdade de gênero.'],
    [1,'Limitado','Considera gênero de forma pontual.'],
    [2,'Significativo','Igualdade de gênero é um objetivo importante, mas não o principal.'],
    [3,'Principal','Igualdade de gênero é o objetivo do produto.']];

  function erroTxt(e){var m=(e&&e.message)||String(e||'');return m.replace(/^[A-Z_]+:\s*/,'');}
  function $(id){return document.getElementById(id);}
  function dt(d){return d?new Date(d).toLocaleDateString('pt-BR'):'—';}
  function podeVer(){return !!(resumo&&Object.keys(resumo).length);}

  // ── carga ────────────────────────────────────────────────────────────────
  // resumo e fila pedidos juntos (uma espera a menos); a fila só vale para quem vê o resumo
  async function iniciar(){
    var rs=await Promise.all([db.rpc('fn_conf_resumo'),db.rpc('fn_conf_fila',{p_modo:'atual'})]);
    var r=rs[0];
    resumo=(r&&!r.error&&r.data)||{};
    mapa={};
    if(podeVer())((rs[1]&&!rs[1].error&&rs[1].data)||[]).forEach(function(x){mapa[x.entrega_id]=x;});
    renderBarra();
  }
  async function carregarFila(){
    mapa={};
    var r=await db.rpc('fn_conf_fila',{p_modo:'atual'});
    ((r&&r.data)||[]).forEach(function(x){mapa[x.entrega_id]=x;});
  }
  async function recarregar(){
    var r=await db.rpc('fn_conf_resumo');
    resumo=(r&&!r.error&&r.data)||{};
    if(podeVer())await carregarFila();
    renderBarra();
  }

  // partes que a pessoa pode conferir e ainda faltam
  function minhasPartes(x){
    if(!x)return [];
    return ['matriz','genero'].filter(function(pt){return !(x.partes&&x.partes[pt])&&x.bloqueio&&x.bloqueio[pt]===null;});
  }
  function minhasNoTopo(){
    var n=0;Object.keys(mapa).forEach(function(k){if(minhasPartes(mapa[k]).length)n++;});
    return n?(n+' com você'):'';
  }
  function entregaConf(p){
    return (p.contratos_produtos_entregas||[]).find(function(e){return e.situacao==='em_conferencia';});
  }
  function possoNoProduto(p){var e=entregaConf(p);return !!(e&&minhasPartes(mapa[e.id]).length);}

  function chipParte(x,pt){
    var f=x.partes&&x.partes[pt];
    var ic=pt==='matriz'?'alvo':'pessoas';
    if(f)return '<span class="pr-pill pr-p-ok">'+prIc('check','p')+(pt==='matriz'?'Matriz':'Gênero')+' conferid'+(pt==='matriz'?'a':'o')+'</span>';
    var quem=(x.bloqueio&&x.bloqueio[pt]===null)?' · com você':'';
    return '<span class="pr-pill pr-p-al">'+prIc(ic,'p')+(pt==='matriz'?'Matriz':'Gênero')+' pendente'+quem+'</span>';
  }
  function chipsProduto(p){
    var e=entregaConf(p);var x=e&&mapa[e.id];
    if(!x)return '<div class="pr-conf-chips"><span class="pr-pill pr-p-cf">'+prIc('escudo','p')+'Aguardando a conferência da coordenação</span></div>';
    return '<div class="pr-conf-chips">'+chipParte(x,'matriz')+chipParte(x,'genero')+'</div>';
  }

  // ── barra (conferentes, super_admin e coordenação) ─────────────────────────
  function renderBarra(){
    var el=$('pr-conf-barra');if(!el)return;
    if(!podeVer()){el.hidden=true;return;}
    var apr=resumo.aprovadas||0, comp=resumo.aprovadas_completas||0;
    var partes=(resumo.minhas_partes||[]).map(function(p){return NOME[p];});
    el.hidden=false;
    el.innerHTML='<div class="pr-conf-barra-t">'+prIc('escudo','p')+'<span><b>Conferência da coordenação</b>'
      +(partes.length?' · você confere '+esc(partes.join(' e ')):'')+'</span></div>'
      +'<div class="pr-conf-barra-ac">'
      +'<button type="button" class="pr-btn peq" onclick="ConfProd.abrirHistorico(false,\'\')">'+prIc('relogio','p')+'Completar histórico <span class="mono">'+comp+' de '+apr+'</span></button>'
      +(appState.perfil==='super_admin'?'<button type="button" class="pr-btn peq" onclick="ConfProd.abrirQuem()">'+prIc('pessoas','p')+'Quem confere</button>':'')
      +'</div>';
  }

  // ── quadro dentro da janela do produto ────────────────────────────────────
  async function blocoProduto(el,entregaId){
    el.className='pr-conf-bloco';
    el.innerHTML='<div class="pr-conf-cab">'+prIc('escudo','p')+'<b>Conferência da coordenação</b></div><div class="pr-vazio"><div class="pr-spin"></div></div>';
    var r=await db.rpc('fn_conf_detalhe',{p_entrega:entregaId});
    if(r.error){
      // quem não confere nem coordena (responsável que avaliou, fornecedor): só o aviso, e só se ainda está em conferência
      if(el.dataset.sit!=='em_conferencia'){el.remove();return;}
      el.innerHTML='<div class="pr-conf-cab">'+prIc('escudo','p')+'<b>Conferência da coordenação</b></div>'
        +'<p class="pr-conf-txt">O produto foi aprovado tecnicamente e aguarda a conferência da coordenação (Matriz de Resultados e gênero). '
        +'O lançamento no Financeiro e o e-mail à UNESCO saem depois dela.</p>';
      return;
    }
    var d=r.data, e=d.entrega, ativos={};
    (d.conferencias||[]).forEach(function(k){if(k.ativo&&k.decisao==='concluida'&&!ativos[k.parte])ativos[k.parte]=k;});
    var emConf=e.situacao==='em_conferencia';
    if(!emConf&&!ativos.matriz&&!ativos.genero&&d.bloqueio.matriz&&d.bloqueio.genero){el.remove();return;}
    var linhas=['matriz','genero'].map(function(pt){
      var k=ativos[pt], pode=d.bloqueio[pt]===null;
      var info=k?('Conferida por '+esc(k.por)+' em '+dt(k.em)+(k.retroativa?' (retroativa)':'')
                  +(pt==='genero'&&k.marcador!==null?' · marcador '+k.marcador+' — '+esc(MARC[k.marcador][1]):'')
                  +(pt==='matriz'&&k.sem_contribuicao?' · não contribui para a Matriz':''))
               :(emConf?'Pendente':'Não conferida (entrega anterior à conferência)');
      var bt=pode?'<button type="button" class="btn btn-sm '+(k?'btn-secondary':'btn-primary')+'" onclick="ConfProd.abrir(\''+e.id+'\',\''+pt+'\')">'
                  +prIc(k?'olho':'escudo','p')+(k?'Rever / refazer':'Conferir')+'</button>'
              :'<span class="pr-conf-motivo">'+esc(d.bloqueio[pt]||'')+'</span>';
      return '<div class="pr-conf-linha"><span class="pr-conf-pt">'+prIc(pt==='matriz'?'alvo':'pessoas','p')+(pt==='matriz'?'Matriz de Resultados':'Gênero')+'</span>'
        +'<span class="pr-conf-info '+(k?'ok':'al')+'">'+info+'</span>'+bt+'</div>';
    }).join('');
    el.innerHTML='<div class="pr-conf-cab">'+prIc('escudo','p')+'<b>Conferência da coordenação</b>'
      +(emConf?'<span class="pr-pill pr-p-cf">'+prIc('relogio','p')+'Antes do pagamento</span>':'')+'</div>'
      +(emConf?'<p class="pr-conf-txt">Aprovado tecnicamente por '+esc(e.despachado_por||'—')+'. O lançamento no Financeiro e o e-mail à UNESCO saem quando as duas conferências terminarem.</p>':'')
      +linhas;
  }

  // ── janela de conferência ─────────────────────────────────────────────────
  async function abrir(entregaId,parte){
    parteAtual=parte;
    var r=await db.rpc('fn_conf_detalhe',{p_entrega:entregaId});
    if(r.error){toast(erroTxt(r.error),'error',7000);return;}
    det=r.data;
    var ultimo=(det.conferencias||[]).find(function(k){return k.ativo&&k.decisao==='concluida'&&k.parte===parte;});
    estado={itens:[],sem:!!(ultimo&&ultimo.sem_contribuicao),just:ultimo?(ultimo.justificativa||''):'',obs:'',
      marc:ultimo?ultimo.marcador:null,alcanca:null,pes:{m:'',h:'',o:'',n:''},comRaca:false,raca:{b:'',p:'',d:'',a:'',i:'',n:''},devolver:false,motivo:'',
      ia:null,iaErro:'',iaCarregando:false,iaSnap:null,iaFechada:false};
    if(parte==='matriz'){
      estado.mz=null;estado.mzTodos=false;estado.parMz=null;var jus={};
      if(window.MatrizEnt){
        var extra=await Promise.all([
          MatrizEnt.carregar(det.contrato&&det.contrato.id).catch(function(){return null;}),
          db.rpc('fn_parecer_matriz',{p_entrega:entregaId}),
          db.from('produto_matriz_contribuicao').select('id,justificativa_fora').eq('produto_id',entregaId)
        ]);
        estado.mz=extra[0];
        estado.parMz=extra[1]&&!extra[1].error&&extra[1].data?extra[1].data.matriz:null;
        ((extra[2]&&extra[2].data)||[]).forEach(function(x){jus[x.id]=x.justificativa_fora;});
        estado.mzTodos=!!(estado.mz&&!MatrizEnt.daAtividade(estado.mz).length);
      }
      estado.itens=itensDe(det,jus);
    } else {
      if(ultimo&&ultimo.mulheres!==null&&ultimo.mulheres!==undefined){
        estado.pes={m:ultimo.mulheres,h:ultimo.homens,o:ultimo.outro||0,n:ultimo.nao_informado||0};estado.alcanca=true;
      }
      if((det.valores_pessoas||[]).length)estado.alcanca=true;
      if(ultimo&&ultimo.raca){var u=ultimo.raca;estado.raca={b:u.branca||0,p:u.preta||0,d:u.parda||0,a:u.amarela||0,i:u.indigena||0,n:u.nao_informado||0};estado.comRaca=true;}
      if((det.valores_pessoas_raca||[]).length){estado.comRaca=true;estado.alcanca=true;}
    }
    desenhar();
    prAbrir('modal-conf');
  }

  // contribuição do indicador calculado (lista de imóveis do CAR, js/produtos-car.js): só leitura, sem decisão
  function itensDe(d,jus){
    return (d.contribuicoes||[]).filter(function(c){return c.status!=='cancelado'&&!(c.calculo&&c.status==='rejeitado');}).map(function(c){
      if(c.calculo)return {contrib_id:c.id,matriz_item_id:c.matriz_item_id,valor:c.valor,status:c.status,calc:true,indicador:c.indicador,unidade:c.unidade};
      return {contrib_id:c.id,matriz_item_id:c.matriz_item_id,valor:c.valor,status:c.status==='pendente'?'':c.status,
              indicador:c.indicador,unidade:c.unidade,origem:'Indicado por '+(c.criado_por||'—')+(c.status!=='pendente'?' · '+c.status:''),
              justificativa_fora:(jus||{})[c.id]||null};
    });
  }
  function manuais(){return estado.itens.filter(function(it){return !it.calc;});}
  function nCalc(){return estado.itens.filter(function(it){return it.calc&&Number(it.valor)>0;}).length;}
  // a lista de imóveis mudou na conferência: relê só as contribuições calculadas (o resto do que a pessoa marcou fica)
  async function atualizarCalc(){
    if(!det||parteAtual!=='matriz')return;
    var r=await db.rpc('fn_conf_detalhe',{p_entrega:det.entrega.id});
    if(r.error||!r.data)return;
    det.contribuicoes=r.data.contribuicoes;
    var novos=itensDe(r.data,{}).filter(function(it){return it.calc;});
    estado.itens=manuais().concat(novos);
    desenharMantendo();
  }

  function codigo(id){
    var i=(det.indicadores||[]).find(function(x){return x.id===id;});
    return i?(i.produto_codigo+'·'+i.posicao):'';
  }
  function docsHtml(){
    var e=det.entrega, l=[];
    if(e.arquivo_url)l.push('<a href="#" class="pr-link" data-arquivo="'+esc(e.arquivo_url)+'">'+prIc('clipe','p')+esc(e.arquivo_nome||'Arquivo da entrega')+'</a>');
    (det.documentos||[]).forEach(function(d){if(d.url)l.push('<a href="#" class="pr-link" data-arquivo="'+esc(d.url)+'">'+prIc('clipe','p')+esc(d.tipo||d.nome||'Documento')+'</a>');});
    if(e.nota_tecnica_url)l.push('<a href="#" class="pr-link ok" data-arquivo="'+esc(e.nota_tecnica_url)+'">'+prIc('doc','p')+esc(e.nota_tecnica_nome||'Nota técnica')+'</a>');
    return l.length?'<div class="pr-links">'+l.join('')+'</div>':'<span class="pr-conf-motivo">Sem arquivos anexados.</span>';
  }

  function desenhar(){
    var e=det.entrega, p=det.produto||{}, c=det.contrato||{};
    var bloq=det.bloqueio[parteAtual], retro=e.situacao==='aprovada', soLer=!!bloq;
    $('cf-titulo').innerHTML=prIc(parteAtual==='matriz'?'alvo':'pessoas')+'Conferência '+(parteAtual==='matriz'?'da Matriz de Resultados':'de gênero');
    $('cf-sub').textContent='Produto '+(p.numero_produto||'')+' — '+(p.descricao||'')+(c.numero?' · Contrato '+c.numero:'')+(c.atividade?' · '+c.atividade:'');
    var h='';
    h+='<div class="pr-cf-resumo">'
      +'<div><span>Avaliação técnica</span><b>'+esc(e.despachado_por||'—')+'</b><small>'+dt(e.despachado_em)+(e.despacho_numero?' · '+esc(e.despacho_numero):'')+'</small></div>'
      +'<div><span>Decisão</span><b>'+(e.tipo_decisao==='aprovacao_parcial'?'Parcial · '+Number(e.pct_entregue||0)+'%':'Aprovação total')+'</b><small class="mono">'+fmtBRL(parseFloat(e.valor_entregue||0))+'</small></div>'
      +'<div><span>Fornecedor</span><b>'+esc(c.fornecedor||'—')+'</b><small>'+esc(c.atividade||'')+'</small></div>'
      +'</div>';
    if(retro)h+='<p class="pr-cf-aviso">'+prIc('relogio','p')+'<span><b>Conferência retroativa.</b> Este produto já foi aprovado antes da conferência existir. Registrar aqui completa a Matriz e o gênero; não muda a situação nem o pagamento.</span></p>';
    if(soLer)h+='<p class="pr-cf-aviso er">'+prIc('cadeado','p')+'<span>'+esc(bloq)+' Você pode ver, mas não registrar.</span></p>';
    if(!soLer&&!estado.iaFechada)h+=htmlIA();
    h+='<div class="pr-cf-sec"><h3>Arquivos da entrega</h3>'+docsHtml()+'</div>';
    h+=parteAtual==='matriz'?htmlMatriz(soLer):htmlGenero(soLer);
    h+=htmlHistorico();
    $('cf-body').innerHTML=h;
    if(parteAtual==='matriz'&&window.CarEnt&&$('cf-car'))CarEnt.bloco($('cf-car'),e.id,{cache:true,aoMudar:atualizarCalc});
    atualizarRodape(soLer,retro);
    validar();
  }

  function htmlMatriz(soLer){
    var dis=soLer?' disabled':'';
    var linhas=estado.itens.map(function(it,i){
      if(it.calc)return '<div class="pr-cf-ind calc">'
        +'<div class="pr-cf-ind-t"><span class="pr-cf-cod">'+esc(codigo(it.matriz_item_id))+'</span> '+esc(it.indicador||'')
        +'<small>Calculado pela lista de imóveis do CAR desta entrega (quadro abaixo). Não se confirma nem se digita: muda quando a lista muda.</small></div>'
        +'<span class="pr-cf-val mono">'+esc(Number(it.valor||0).toLocaleString('pt-BR'))+'</span>'
        +'<span class="pr-pill '+(it.status==='confirmado'?'pr-p-ok':'pr-p-in')+'">'+prIc(it.status==='confirmado'?'check':'relogio','p')+(it.status==='confirmado'?'Somado na Matriz':'Soma ao aprovar')+'</span>'
        +'</div>';
      var stOk=it.status==='confirmado', stRej=it.status==='rejeitado';
      return '<div class="pr-cf-ind'+(stRej?' rej':'')+'">'
        +'<div class="pr-cf-ind-t"><span class="pr-cf-cod">'+esc(codigo(it.matriz_item_id))+'</span> '+esc(it.indicador||'')
        +'<small>'+esc(it.origem||'')+(it.unidade?' · unidade: '+esc(it.unidade):'')+'</small>'+htmlMzExtra(it,i,soLer)+'</div>'
        +'<label class="pr-cf-val"><span class="sr">Valor</span><input type="number" min="0" step="any" value="'+esc(it.valor===null||it.valor===undefined?'':it.valor)+'"'+dis
        +' oninput="ConfProd.mItem('+i+',\'valor\',this.value)" aria-label="Valor de '+esc(it.indicador||'indicador')+'"></label>'
        +'<div class="pr-cf-dec" role="group" aria-label="Decisão">'
        +'<button type="button" class="pr-btn peq'+(stOk?' sel-ok':'')+'"'+dis+' aria-pressed="'+stOk+'" onclick="ConfProd.mItem('+i+',\'status\',\'confirmado\')">'+prIc('check','p')+'Confirmar</button>'
        +'<button type="button" class="pr-btn peq'+(stRej?' sel-er':'')+'"'+dis+' aria-pressed="'+stRej+'" onclick="ConfProd.mItem('+i+',\'status\',\'rejeitado\')">'+prIc('x','p')+'Rejeitar</button>'
        +(it.novo&&!soLer?'<button type="button" class="pr-btn peq" onclick="ConfProd.mTirar('+i+')" aria-label="Tirar indicador incluído">'+prIc('x','p')+'</button>':'')
        +'</div></div>';
    }).join('');
    var opts=estado.mz?MatrizEnt.opcoes(estado.mz,estado.mzTodos,'')
      :'<option value="">Escolha o indicador…</option>'+(det.indicadores||[]).filter(function(i){return !i.calculo;}).map(function(i){
      return '<option value="'+esc(i.id)+'">R'+esc(i.resultado)+' · '+esc(i.produto_codigo+'·'+i.posicao)+' — '+esc((i.indicador||'').substring(0,110))+(i.unidade?' ('+esc(i.unidade)+')':'')+'</option>';
    }).join('');
    var at=estado.mz&&estado.mz.atividade, nDa=estado.mz?MatrizEnt.daAtividade(estado.mz).length:0;
    // o indicador calculado pela lista do CAR é da atividade, mas não entra na lista de inclusão manual
    var nCalcAt=estado.mz?MatrizEnt.calculados(estado.mz).length:0;
    var cabMz=!estado.mz?'':(at?(nDa?'<p class="pr-conf-motivo">Para incluir: indicadores da atividade <b>'+esc(at.codigo)+'</b> ('+nDa+'). Outro indicador só com justificativa.</p>'
        :nCalcAt?'<p class="pr-conf-motivo">A atividade <b>'+esc(at.codigo)+'</b> está ligada só '+(nCalcAt>1?'aos indicadores calculados':'ao indicador calculado')+' pela lista de imóveis do CAR (quadro acima). Outro indicador exige justificativa.</p>'
        :'<p class="pr-conf-motivo">A atividade <b>'+esc(at.codigo)+'</b> não está ligada a nenhum indicador da Matriz: incluir um exige justificativa.</p>')
      :'<p class="pr-conf-motivo">O contrato não tem atividade: incluir indicador exige justificativa.</p>');
    return '<div class="pr-cf-sec" id="cf-car" hidden></div><div class="pr-cf-sec"><h3>Indicadores ligados a esta entrega</h3>'
      +(linhas||'<p class="pr-conf-motivo">Nenhum indicador foi ligado na entrega.</p>')
      +(soLer?'':cabMz+'<div class="pr-cf-add"><select id="cf-add-ind" aria-label="Indicador a incluir" onchange="ConfProd.mOutros(this)">'+opts+'</select>'
        +'<input type="number" id="cf-add-val" min="0" step="any" placeholder="Valor" aria-label="Valor do indicador">'
        +'<button type="button" class="btn btn-sm btn-secondary" onclick="ConfProd.mIncluir()">'+prIc('mais','p')+'Incluir indicador</button></div>')
      +'</div>'
      +'<div class="pr-cf-sec"><label class="pr-cf-chk"><input type="checkbox" id="cf-sem"'+(estado.sem?' checked':'')+dis+' onchange="ConfProd.mSem(this.checked)">'
      +'<span><b>Este produto não contribui para nenhum indicador.</b> Exige justificativa.</span></label>'
      +'<div id="cf-sem-just"'+(estado.sem?'':' hidden')+'><label class="campo" for="cf-just">Justificativa</label>'
      +'<textarea id="cf-just"'+dis+' oninput="ConfProd.campo(\'just\',this.value)" placeholder="Por que o produto não contribui para a Matriz?">'+esc(estado.just)+'</textarea></div></div>'
      +'<div class="pr-cf-sec"><label class="campo" for="cf-obs">Observação da conferência (opcional)</label>'
      +'<textarea id="cf-obs"'+dis+' oninput="ConfProd.campo(\'obs\',this.value)" placeholder="Ex.: valor ajustado para 38, conforme a lista de presença.">'+esc(estado.obs)+'</textarea></div>';
  }

  function mzInd(id){return estado.mz&&window.MatrizEnt?MatrizEnt.porId(estado.mz,id):null;}
  function mzFora(it){var ind=mzInd(it.matriz_item_id);return !!(ind&&!ind.da_atividade);}
  function htmlMzExtra(it,i,soLer){
    var ind=mzInd(it.matriz_item_id), h='';
    if(ind)h+='<small>'+esc(MatrizEnt.situacao(ind))+'</small>';
    if(ind&&!ind.da_atividade){
      if(it.contrib_id)h+='<small class="pr-mz-fora">'+prIc('alerta','p')+' Fora da atividade do contrato'+(it.justificativa_fora?': '+esc(it.justificativa_fora):' (sem justificativa — vínculo anterior à regra)')+'</small>';
      else h+='<label class="pr-mz-just"><span>Este indicador não está ligado à atividade do contrato. Por que o produto contribui para ele? <small>(20 letras ou mais)</small></span>'
        +'<textarea class="form-control" rows="2"'+(soLer?' disabled':'')+' oninput="ConfProd.mItem('+i+',\'justificativa_fora\',this.value)">'+esc(it.justificativa_fora||'')+'</textarea></label>';
    }
    var pm=estado.parMz;
    if(pm&&window.MatrizEnt){
      var ev=it.contrib_id?(pm.contribuicoes||[]).find(function(x){return x.contrib_id===it.contrib_id;})
        :(pm.sugeridos||[]).find(function(x){return x.matriz_item_id===it.matriz_item_id;});
      if(ev)h+=MatrizEnt.htmlEvidencia(ev,!it.contrib_id);
    }
    return h;
  }
  function mOutros(sel){
    if(sel.value!=='__outros')return;
    estado.mzTodos=true;
    sel.innerHTML=MatrizEnt.opcoes(estado.mz,true,'');
    sel.focus();
  }

  function htmlGenero(soLer){
    var dis=soLer?' disabled':'';
    var vals=det.valores_pessoas||[];
    var marc='<div class="pr-cf-marc" role="radiogroup" aria-label="Marcador de gênero">'+MARC.map(function(m){
      return '<label><input type="radio" name="cf-marc" value="'+m[0]+'"'+(estado.marc===m[0]?' checked':'')+dis+' onchange="ConfProd.campo(\'marc\','+m[0]+')">'
        +'<span><span class="n">'+m[0]+'</span> '+m[1]+'<small>'+m[2]+'</small></span></label>';
    }).join('')+'</div>';
    var pes;
    if(vals.length){
      pes='<p class="pr-conf-txt">A Matriz tem indicador de pessoas nesta entrega: <b class="mono">'+vals.map(function(v){return Number(v);}).join(', ')+'</b>. A soma por sexo precisa bater com '+(vals.length>1?'um deles':'esse número')+'.</p>';
    } else {
      pes='<label class="pr-cf-chk"><input type="checkbox" id="cf-alcanca"'+(estado.alcanca?' checked':'')+dis+' onchange="ConfProd.campo(\'alcanca\',this.checked)">'
        +'<span>O produto alcança pessoas diretamente (capacitação, oficina, evento…)</span></label>';
    }
    var mostrar=vals.length||estado.alcanca;
    pes+='<div id="cf-pes"'+(mostrar?'':' hidden')+'><div class="pr-cf-pes">'
      +[['m','Mulheres'],['h','Homens'],['o','Outro'],['n','Não informado']].map(function(x){
        return '<label><span>'+x[1]+'</span><input type="number" min="0" step="1" value="'+esc(estado.pes[x[0]])+'"'+dis
          +' oninput="ConfProd.pes(\''+x[0]+'\',this.value)"></label>';
      }).join('')
      +'<div class="pr-cf-tot"><span>Total</span><b class="mono" id="cf-tot">0</b><span id="cf-tot-st"></span></div></div></div>';
    return '<div class="pr-cf-sec"><h3>Marcador de gênero do produto</h3>'+marc
      +'<label class="campo" for="cf-just">Justificativa (obrigatória)</label>'
      +'<textarea id="cf-just"'+dis+' oninput="ConfProd.campo(\'just\',this.value)" placeholder="Por que este marcador?">'+esc(estado.just)+'</textarea></div>'
      +'<div class="pr-cf-sec"><h3>Pessoas alcançadas por sexo</h3>'+pes+'</div>'
      +htmlRaca(soLer)
      +'<div class="pr-cf-sec"><label class="campo" for="cf-obs">Observação (opcional)</label>'
      +'<textarea id="cf-obs"'+dis+' oninput="ConfProd.campo(\'obs\',this.value)">'+esc(estado.obs)+'</textarea></div>';
  }

  // Pessoas por cor ou raça (categorias do IBGE, as mesmas da lista de presença). Obrigatório quando a entrega
  // alimenta indicador de pessoas ligado ao ODS 18 (det.valores_pessoas_raca); nos demais, opcional.
  var RACA=[['b','branca','Branca'],['p','preta','Preta'],['d','parda','Parda'],['a','amarela','Amarela'],['i','indigena','Indígena'],['n','nao_informado','Não informado']];
  function htmlRaca(soLer){
    var dis=soLer?' disabled':'', vr=det.valores_pessoas_raca||[], cab;
    if(vr.length){
      cab='<p class="pr-conf-txt">Esta entrega alimenta indicador ligado ao <b>ODS 18 (igualdade étnico-racial)</b>: a soma por cor ou raça precisa bater com <b class="mono">'
        +vr.map(function(v){return Number(v);}).join(', ')+'</b> e com a soma por sexo.</p>';
    } else {
      cab='<label class="pr-cf-chk"><input type="checkbox" id="cf-com-raca"'+(estado.comRaca?' checked':'')+dis+' onchange="ConfProd.campo(\'comRaca\',this.checked)">'
        +'<span>O relatório ou a lista de presença traz a contagem por cor ou raça (opcional)</span></label>';
    }
    return '<div class="pr-cf-sec"><h3>Pessoas alcançadas por cor ou raça</h3>'+cab
      +'<div id="cf-raca"'+(estado.comRaca?'':' hidden')+'><div class="pr-cf-pes raca">'
      +RACA.map(function(x){
        return '<label><span>'+x[2]+'</span><input type="number" min="0" step="1" value="'+esc(estado.raca[x[0]])+'"'+dis
          +' oninput="ConfProd.raca(\''+x[0]+'\',this.value)"></label>';
      }).join('')
      +'<div class="pr-cf-tot"><span>Total</span><b class="mono" id="cf-tot-raca">0</b><span id="cf-tot-raca-st"></span></div></div>'
      +'<p class="pr-conf-motivo">Use só o que está escrito no relatório ou na lista de presença (autodeclaração). Nunca deduza pela aparência, pelo nome ou pela foto; quem não informou vai em Não informado.</p></div></div>';
  }

  // ── sugestão por IA (Edge Function sugerir-conferencia) ───────────────────
  // A IA só sugere: "Usar a sugestão" preenche os campos, a conferente revisa e conclui.
  var CONF_NOME={alta:'confiança alta',media:'confiança média',baixa:'confiança baixa'};
  function htmlIA(){
    var cab='<div class="pr-ia-cab"><span class="pr-pill pr-p-ia">'+prIc('ia','p')+'Sugestão da IA</span>';
    if(estado.iaCarregando)return '<div class="pr-ia" aria-live="polite">'+cab+'</div><p class="pr-conf-txt"><span class="pr-spin pr-spin-in"></span> A IA está lendo os arquivos da entrega. Isso leva até um minuto.</p></div>';
    if(!estado.ia){
      return '<div class="pr-ia">'+cab+'<button type="button" class="btn btn-sm btn-secondary" onclick="ConfProd.pedirIA()">'+prIc('ia','p')+'Pedir sugestão à IA</button></div>'
        +(estado.iaErro?'<p class="pr-cf-aviso er">'+prIc('alerta','p')+'<span>'+esc(estado.iaErro)+'</span></p>':'')
        +'<p class="pr-conf-motivo">A IA lê o relatório, os documentos e a nota técnica e sugere '
        +(parteAtual==='matriz'?'os indicadores e os valores':'o marcador e a contagem por sexo e por cor ou raça')
        +'. Você revisa e decide. CPF, CNPJ, e-mail e telefone são tirados antes do envio ao Claude (Anthropic).</p></div>';
    }
    var s=estado.ia.sugestao||{}, h='<div class="pr-ia" aria-live="polite">'+cab
      +'<span class="pr-conf-motivo">'+(estado.iaSnap?'Sugestão aplicada nos campos abaixo':'Leu '+estado.ia.lidos.length+' arquivo(s)')+'</span></div>';
    if(parteAtual==='matriz'){
      if(s.nao_contribui)h+='<p class="pr-conf-txt"><b>Não contribui para a Matriz.</b> '+esc(s.justificativa_nao_contribui||'')+'</p>';
      h+=(s.indicadores||[]).map(function(x){
        return '<div class="pr-ia-item"><div class="min0"><span class="pr-cf-cod">'+esc(codigo(x.matriz_item_id))+'</span> '+esc(indTexto(x.matriz_item_id))
          +' — <b class="mono">'+esc(String(x.valor))+'</b> <span class="pr-ia-conf c-'+esc(x.confianca)+'">'+esc(CONF_NOME[x.confianca]||'')+'</span>'
          +(x.evidencia?'<q>'+esc(x.evidencia)+'</q>':'')+(x.arquivo?'<small>'+esc(x.arquivo)+'</small>':'')+'</div></div>';
      }).join('');
    } else {
      var m=MARC[s.marcador]||['?','—'];
      h+='<div class="pr-ia-item"><div class="min0">Marcador <b>'+esc(String(s.marcador))+' — '+esc(m[1])+'</b>. '+esc(s.justificativa||'')
        +(s.evidencia?'<q>'+esc(s.evidencia)+'</q>':'')+'</div></div>';
      h+='<div class="pr-ia-item"><div class="min0">'+(s.pessoas
        ?'Pessoas: <b class="mono">'+s.pessoas.mulheres+'</b> mulheres, <b class="mono">'+s.pessoas.homens+'</b> homens'
          +(s.pessoas.outro?', <b class="mono">'+s.pessoas.outro+'</b> outro':'')+(s.pessoas.nao_informado?', <b class="mono">'+s.pessoas.nao_informado+'</b> não informado':'')
          +(s.pessoas.fonte?'<small>'+esc(s.pessoas.fonte)+'</small>':'')
        :'Pessoas por sexo: a IA não encontrou a contagem escrita nos arquivos.')
        +(s.observacao_pessoas?'<small>'+esc(s.observacao_pessoas)+'</small>':'')+'</div></div>';
      h+='<div class="pr-ia-item"><div class="min0">'+(s.raca
        ?'Por cor ou raça: '+RACA.filter(function(x){return s.raca[x[1]];}).map(function(x){return '<b class="mono">'+Number(s.raca[x[1]])+'</b> '+x[2].toLowerCase();}).join(', ')
          +(s.raca.fonte?'<small>'+esc(s.raca.fonte)+'</small>':'')
        :'Por cor ou raça: a IA não encontrou a contagem escrita nos arquivos.')+'</div></div>';
    }
    if(s.resumo)h+='<p class="pr-conf-txt">'+esc(s.resumo)+'</p>';
    var nl=estado.ia.nao_lidos||[], cort=(estado.ia.lidos||[]).filter(function(l){return l.cortado;});
    if(nl.length)h+='<p class="pr-conf-motivo">Não lidos: '+nl.map(function(x){return esc(x.nome)+' ('+esc(x.motivo)+')';}).join('; ')+'. Confira esses arquivos você mesma(o).</p>';
    if(cort.length)h+='<p class="pr-conf-motivo">Lido só o começo de: '+cort.map(function(x){return esc(x.nome);}).join(', ')+' (arquivo muito longo).</p>';
    if(!estado.iaSnap)h+='<div class="pr-ia-ac"><button type="button" class="btn btn-sm btn-primary" onclick="ConfProd.usarIA()">'+prIc('check','p')+'Usar a sugestão</button>'
      +'<button type="button" class="btn btn-sm btn-secondary" onclick="ConfProd.descartarIA()">Descartar</button></div>';
    return h+'</div>';
  }
  function indTexto(id){var i=(det.indicadores||[]).find(function(x){return x.id===id;});return i?i.indicador:'(indicador)';}

  async function pedirIA(){
    estado.iaCarregando=true;estado.iaErro='';desenharMantendo();
    try{
      var s=await db.auth.getSession(), tk=s&&s.data&&s.data.session&&s.data.session.access_token||'';
      var r=await fetch(SUPABASE_URL+'/functions/v1/sugerir-conferencia',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+tk,'apikey':SUPABASE_ANON_KEY},
        body:JSON.stringify({entrega_id:det.entrega.id,parte:parteAtual})});
      var j=await r.json().catch(function(){return {};});
      if(!r.ok||!j.ok){estado.iaErro=(j&&j.erro)||'Não foi possível gerar a sugestão agora.';}
      else estado.ia=j;
    }catch(e){estado.iaErro='Sem conexão com o servidor. Tente de novo.';}
    estado.iaCarregando=false;
    if($('modal-conf')&&$('modal-conf').classList.contains('aberto'))desenharMantendo();
  }

  function usarIA(){
    var s=estado.ia&&estado.ia.sugestao;if(!s)return;
    if(parteAtual==='matriz'){
      var calcIds={};(det.indicadores||[]).forEach(function(i){if(i.calculo)calcIds[i.id]=1;});
      var sugIds={};(s.indicadores||[]).forEach(function(x){if(!calcIds[x.matriz_item_id])sugIds[x.matriz_item_id]=x;});
      // os já ligados: confirma com o valor sugerido ou rejeita o que a IA não sustentou (o calculado pelo CAR não muda)
      manuais().forEach(function(it){
        var x=sugIds[it.matriz_item_id];
        if(x){it.status='confirmado';it.valor=x.valor;delete sugIds[it.matriz_item_id];}
        else if(!it.novo)it.status='rejeitado';
      });
      Object.keys(sugIds).forEach(function(id){
        var x=sugIds[id], ind=(det.indicadores||[]).find(function(i){return i.id===id;})||{};
        estado.itens.push({matriz_item_id:id,valor:x.valor,status:'confirmado',novo:true,indicador:ind.indicador,unidade:ind.unidade,origem:'Sugerido pela IA'});
      });
      estado.sem=!!s.nao_contribui&&!(s.indicadores||[]).length&&!nCalc();
      if(estado.sem)estado.just=s.justificativa_nao_contribui||'';
    } else {
      estado.marc=s.marcador;estado.just=s.justificativa||'';
      if(s.pessoas){estado.alcanca=true;estado.pes={m:s.pessoas.mulheres,h:s.pessoas.homens,o:s.pessoas.outro||0,n:s.pessoas.nao_informado||0};}
      if(s.raca){estado.comRaca=true;RACA.forEach(function(x){estado.raca[x[0]]=s.raca[x[1]]||0;});}
    }
    estado.iaSnap=retrato();
    desenharMantendo();
    toast('Sugestão aplicada. Revise antes de concluir.','info');
  }
  function descartarIA(){estado.iaFechada=true;desenharMantendo();}

  // O que a conferente decidiu, para saber se aceitou a sugestão como veio ou mudou
  function retrato(){
    if(parteAtual==='matriz')return JSON.stringify({sem:!!estado.sem,itens:estado.itens.map(function(it){
      return [it.matriz_item_id,it.status,it.status==='confirmado'?Number(it.valor):null];}).sort()});
    return JSON.stringify({m:Number(estado.marc),p:['m','h','o','n'].map(function(k){return String(estado.pes[k]);}),
      r:estado.comRaca?RACA.map(function(x){return String(estado.raca[x[0]]);}):null});
  }
  function iaUso(){
    if(!estado.ia)return 'sem_ia';
    if(!estado.iaSnap)return 'descartada';
    return retrato()===estado.iaSnap?'aceita':'alterada';
  }

  function htmlHistorico(){
    var ks=(det.conferencias||[]);
    if(!ks.length)return '';
    return '<details class="pr-cf-sec pr-cf-hist"><summary>Histórico da conferência <span class="n">'+ks.length+'</span></summary><ul>'
      +ks.map(function(k){
        var o=k.decisao==='devolvida'?'Devolveu à avaliação técnica':(k.ativo?'Conferiu':'Conferiu (substituída)');
        return '<li><b>'+(k.parte==='matriz'?'Matriz':'Gênero')+'</b> · '+o+' · '+esc(k.por)+' · '+fmtDT(k.em)+(k.retroativa?' · retroativa':'')
          +(k.justificativa?'<div class="pr-conf-txt">'+esc(k.justificativa)+'</div>':'')
          +(!k.ativo&&k.motivo_inativa&&k.decisao!=='devolvida'?'<div class="pr-conf-motivo">'+esc(k.motivo_inativa)+'</div>':'')+'</li>';
      }).join('')+'</ul></details>';
  }

  function atualizarRodape(soLer,retro){
    var emConf=det.entrega.situacao==='em_conferencia';
    var h='<button type="button" class="btn btn-secondary" onclick="prFechar(\'modal-conf\')">Fechar</button>';
    if(!soLer){
      if(emConf)h+='<button type="button" class="btn btn-secondary" id="cf-btn-dev" onclick="ConfProd.devolverAbrir()">'+prIc('volta','p')+'Devolver à avaliação técnica</button>';
      h+='<span class="pr-cf-falta" id="cf-falta" aria-live="polite"></span>'
        +'<button type="button" class="btn btn-primary" id="cf-btn-ok" onclick="ConfProd.concluir()">'+prIc('check','p')
        +(retro?'Registrar conferência':'Concluir conferência '+(parteAtual==='matriz'?'da Matriz':'de gênero'))+'</button>';
    }
    $('cf-footer').innerHTML=h;
  }

  // ── estado (chamado pelos campos) ─────────────────────────────────────────
  function mItem(i,campo,v){
    var it=estado.itens[i];if(!it)return;
    if(campo==='status'){it.status=(it.status===v?'':v);if(v==='confirmado')estado.sem=false;desenharMantendo();return;}
    it[campo]=v;validar();
  }
  function mTirar(i){estado.itens.splice(i,1);desenharMantendo();}
  function mIncluir(){
    var sel=$('cf-add-ind'),val=$('cf-add-val');
    if(!sel.value||sel.value==='__outros'){toast('Escolha o indicador.','warning');return;}
    if(estado.itens.some(function(x){return x.matriz_item_id===sel.value&&x.status!=='rejeitado';})){toast('Este indicador já está na lista.','warning');return;}
    var ind=(det.indicadores||[]).find(function(x){return x.id===sel.value;})||mzInd(sel.value)||{};
    estado.itens.push({matriz_item_id:sel.value,valor:val.value,status:'confirmado',novo:true,indicador:ind.indicador,unidade:ind.unidade,origem:'Incluído na conferência'});
    estado.sem=false;desenharMantendo();
  }
  function mSem(v){estado.sem=v;if(v)estado.itens=estado.itens.filter(function(it){return !it.novo;});desenharMantendo();}
  function campo(k,v){
    estado[k]=v;
    if(k==='alcanca'){var el=$('cf-pes');if(el)el.hidden=!v;}
    if(k==='comRaca'){var er=$('cf-raca');if(er)er.hidden=!v;}
    validar();
  }
  function pes(k,v){estado.pes[k]=v;validar();}
  function raca(k,v){estado.raca[k]=v;validar();}
  function desenharMantendo(){var y=$('cf-body')?$('cf-body').scrollTop:0;desenhar();if($('cf-body'))$('cf-body').scrollTop=y;}

  function totalPessoas(){
    var p=estado.pes;
    if(p.m===''&&p.h===''&&p.o===''&&p.n==='')return null;
    return ['m','h','o','n'].reduce(function(s,k){return s+(parseInt(p[k],10)||0);},0);
  }

  function totalRaca(){
    var r=estado.raca;
    if(RACA.every(function(x){return r[x[0]]===''||r[x[0]]===null||r[x[0]]===undefined;}))return null;
    return RACA.reduce(function(s,x){return s+(parseInt(r[x[0]],10)||0);},0);
  }

  // Mesmas regras de fn_conf_concluir (o banco confere de novo)
  function falta(){
    if(parteAtual==='matriz'){
      var vivos=manuais();
      if(estado.sem&&nCalc())return 'A lista de imóveis do CAR soma no indicador: não marque "não contribui". Se a lista estiver errada, corrija-a no quadro do CAR ou devolva a entrega.';
      if(vivos.some(function(it){return !it.status;}))return 'Decida cada indicador (confirmar ou rejeitar).';
      if(vivos.some(function(it){return it.status==='confirmado'&&!(parseFloat(it.valor)>0);}))return 'Informe o valor de cada indicador confirmado.';
      if(vivos.some(function(it){return it.novo&&it.status==='confirmado'&&mzFora(it)&&String(it.justificativa_fora||'').trim().length<20;}))
        return 'Explique por que o produto contribui para o indicador fora da atividade (20 letras ou mais).';
      var conf=vivos.filter(function(it){return it.status==='confirmado';}).length+nCalc();
      if(estado.sem&&conf)return 'Há indicador confirmado: desmarque "não contribui".';
      if(!estado.sem&&!conf)return 'Confirme ao menos um indicador ou marque que o produto não contribui.';
      if(estado.sem&&String(estado.just||'').trim().length<10)return 'Explique por que não contribui (10 letras ou mais).';
      return '';
    }
    if(estado.marc===null||estado.marc===undefined)return 'Escolha o marcador de gênero.';
    if(String(estado.just||'').trim().length<10)return 'Escreva a justificativa (10 letras ou mais).';
    var vals=(det.valores_pessoas||[]).map(Number), tot=totalPessoas();
    if(vals.length||estado.alcanca){
      if(estado.pes.m===''||estado.pes.h==='')return 'Informe quantas mulheres e quantos homens (0 se ninguém).';
      if(vals.length&&vals.indexOf(tot)<0)return 'A soma por sexo ('+tot+') precisa ser '+vals.join(' ou ')+'.';
    }
    var vr=(det.valores_pessoas_raca||[]).map(Number), tr=totalRaca();
    if(vr.length&&tr===null)return 'Informe as pessoas por cor ou raça (indicador ligado ao ODS 18).';
    if(estado.comRaca&&tr!==null){
      if(vr.length&&vr.indexOf(tr)<0)return 'A soma por cor ou raça ('+tr+') precisa ser '+vr.join(' ou ')+'.';
      if(tot!==null&&tr!==tot)return 'A soma por cor ou raça ('+tr+') precisa ser igual à soma por sexo ('+tot+').';
    }
    return '';
  }
  function validar(){
    if(parteAtual==='genero'){
      var t=totalPessoas(), el=$('cf-tot'), st=$('cf-tot-st'), vals=(det.valores_pessoas||[]).map(Number);
      if(el)el.textContent=t===null?0:t;
      if(st){
        if(!vals.length){st.textContent='';st.className='';}
        else{var ok=vals.indexOf(t)>=0;st.textContent=ok?'bate com a Matriz':'não bate com a Matriz';st.className='pr-pill '+(ok?'pr-p-ok':'pr-p-al');}
      }
      var tr=totalRaca(), er=$('cf-tot-raca'), sr=$('cf-tot-raca-st'), vr=(det.valores_pessoas_raca||[]).map(Number);
      if(er)er.textContent=tr===null?0:tr;
      if(sr){
        var alvo=vr.length?vr:(t!==null?[t]:[]);
        if(!alvo.length||tr===null){sr.textContent='';sr.className='';}
        else{var okr=alvo.indexOf(tr)>=0&&(t===null||tr===t);
          sr.textContent=okr?(vr.length?'bate com a Matriz':'bate com a soma por sexo'):(vr.length?'não bate com a Matriz':'diferente da soma por sexo');
          sr.className='pr-pill '+(okr?'pr-p-ok':'pr-p-al');}
      }
    }
    var f=falta(), b=$('cf-btn-ok'), ft=$('cf-falta');
    if(ft)ft.textContent=f||'Pronto para concluir';
    if(b)b.disabled=!!f;
  }

  // ── gravar ────────────────────────────────────────────────────────────────
  async function concluir(){
    if(enviando)return;
    var f=falta();if(f){toast(f,'warning');return;}
    var dados;
    if(parteAtual==='matriz'){
      dados={itens:manuais().filter(function(it){return it.contrib_id||it.status==='confirmado';}).map(function(it){
          return {contrib_id:it.contrib_id||null,matriz_item_id:it.matriz_item_id,valor:it.valor===''?null:Number(it.valor),status:it.status,
                  justificativa_fora:it.contrib_id?null:(String(it.justificativa_fora||'').trim()||null)};}),
        sem_contribuicao:!!estado.sem,justificativa:estado.sem?estado.just:null,observacao:estado.obs||null};
    } else {
      var vals=det.valores_pessoas||[], comPes=vals.length||estado.alcanca;
      dados={marcador:estado.marc,justificativa:estado.just,observacao:estado.obs||null,
        pessoas:comPes?{mulheres:estado.pes.m===''?null:Number(estado.pes.m),homens:estado.pes.h===''?null:Number(estado.pes.h),
                        outro:Number(estado.pes.o||0),nao_informado:Number(estado.pes.n||0)}:null};
      if(estado.comRaca&&totalRaca()!==null){dados.raca={};RACA.forEach(function(x){dados.raca[x[1]]=Number(estado.raca[x[0]]||0);});}
    }
    // sugestão da IA guardada com a conferência (sem o texto dos arquivos): o que sugeriu e se foi usada
    dados.ia_uso=iaUso();
    dados.ia_sugestao=estado.ia?{sugestao:estado.ia.sugestao,modelo:estado.ia.modelo,gerada_em:estado.ia.gerada_em,
      lidos:(estado.ia.lidos||[]).map(function(l){return l.nome;}),nao_lidos:(estado.ia.nao_lidos||[]).map(function(l){return l.nome;})}:null;
    enviando=true;var b=$('cf-btn-ok');if(b){b.disabled=true;b.textContent='Gravando…';}
    try{
      var r=await db.rpc('fn_conf_concluir',{p_entrega:det.entrega.id,p_parte:parteAtual,p_dados:dados});
      if(r.error){toast(erroTxt(r.error),'error',9000);validar();if(b)b.innerHTML=prIc('check','p')+'Concluir conferência';return;}
      var res=r.data||{};
      if(res.aprovada){
        toast('Conferência concluída. Produto aprovado: lançamento a pagar criado no Financeiro. Enviando o e-mail à UNESCO…','success',9000);
        if(typeof enviarEmailProduto==='function')enviarEmailProduto(res.produto_id,res.entrega_id,res.evento);
      } else if(res.retroativa){
        toast('Conferência retroativa registrada.','success');
      } else {
        toast('Conferência de '+NOME[parteAtual]+' concluída. O produto segue para pagamento quando a outra conferência terminar.','success',8000);
      }
      prFechar('modal-conf');
      await depoisDeGravar();
    } finally {enviando=false;}
  }

  function devolverAbrir(){
    var area=$('cf-dev');
    if(!area){
      var d=document.createElement('div');d.id='cf-dev';d.className='pr-cf-sec pr-cf-dev';
      d.innerHTML='<h3>Devolver à avaliação técnica</h3><p class="pr-conf-txt">O produto volta para o responsável da atividade avaliar de novo. As duas conferências recomeçam depois.</p>'
        +'<label class="campo" for="cf-motivo">Motivo (20 letras ou mais)</label><textarea id="cf-motivo"></textarea>'
        +'<div class="acoes"><button type="button" class="btn btn-sm btn-secondary" onclick="document.getElementById(\'cf-dev\').remove()">Cancelar</button>'
        +'<button type="button" class="btn btn-sm btn-danger" id="cf-dev-ok" onclick="ConfProd.devolver()">'+prIc('volta','p')+'Confirmar devolução</button></div>';
      $('cf-body').appendChild(d);area=d;
    }
    area.scrollIntoView({block:'center',behavior:'smooth'});
    var t=$('cf-motivo');if(t)t.focus();
  }
  async function devolver(){
    var m=($('cf-motivo')||{}).value||'';
    if(m.trim().length<20){toast('Explique o motivo (20 letras ou mais).','warning');return;}
    var b=$('cf-dev-ok');if(b)b.disabled=true;
    var r=await db.rpc('fn_conf_devolver',{p_entrega:det.entrega.id,p_parte:parteAtual,p_motivo:m.trim()});
    if(r.error){toast(erroTxt(r.error),'error',8000);if(b)b.disabled=false;return;}
    toast('Produto devolvido à avaliação técnica. O responsável da atividade foi avisado.','success',8000);
    prFechar('modal-conf');
    await depoisDeGravar();
  }

  async function depoisDeGravar(){
    if($('modal-prod')&&$('modal-prod').classList.contains('aberto'))fecharModal();
    if($('modal-conf-hist')&&$('modal-conf-hist').classList.contains('aberto'))await abrirHistorico(true);
    await recarregar();
    if(typeof renderStats==='function')await renderStats();
    if(filtroStatus){var s=filtroStatus;filtroStatus=null;await setFiltroStatus(s);}
    else if(filtCont)await selecionarCont(filtCont);
    // a fila de produtos da página (js/produtos.js), não a fila da conferência deste módulo
    else if(!filtAtiv&&!filtForn)await window.carregarFila();
  }

  // ── completar histórico (entregas aprovadas antes da conferência) ─────────
  // Filtros só na tela, sobre o que fn_conf_fila('historico') já devolveu (fornecedor, contrato, atividade).
  // Valem até fechar a janela e sobrevivem ao redesenho depois de cada conferência (abrirHistorico(true)).
  var histLista=[], hf={q:'',forn:'',ct:'',atv:'',falta:''};
  var HF_FALTA=[['','Tudo'],['matriz','Falta Matriz'],['genero','Falta gênero'],['posso','Só o que eu posso conferir']];
  function semAc(t){return String(t==null?'':t).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();}
  function nomeAtiv(cod){
    var l=(typeof atividades!=='undefined'&&Array.isArray(atividades))?atividades:[];
    for(var i=0;i<l.length;i++)if(l[i].codigo===cod)return l[i].nome_pt||'';
    return '';
  }
  function hfPassa(x,ignora){
    if(hf.falta==='matriz'&&x.partes&&x.partes.matriz)return false;
    if(hf.falta==='genero'&&x.partes&&x.partes.genero)return false;
    if(hf.falta==='posso'&&!['matriz','genero'].some(function(pt){return !(x.partes&&x.partes[pt])&&x.bloqueio&&x.bloqueio[pt]===null;}))return false;
    if(ignora!=='forn'&&hf.forn&&(x.fornecedor||'')!==hf.forn)return false;
    if(ignora!=='atv'&&hf.atv&&(x.atividade_codigo||'')!==hf.atv)return false;
    if(ignora!=='ct'&&hf.ct&&(x.contrato_numero||'')!==hf.ct)return false;
    if(hf.q){
      var alvo=semAc(['produto '+x.numero_produto,x.descricao,'contrato '+x.contrato_numero,x.fornecedor,x.atividade_codigo,nomeAtiv(x.atividade_codigo)].join(' | '));
      var ok=semAc(hf.q).split(/\s+/).filter(Boolean).every(function(p){return alvo.indexOf(p)>=0;});
      if(!ok)return false;
    }
    return true;
  }
  // opções de uma lista = valores das entregas que passam pelos OUTROS filtros (com a contagem)
  function hfOpcoes(campo,chave,rotulo){
    var cont={};
    histLista.forEach(function(x){if(!hfPassa(x,chave))return;var v=x[campo]||'';if(v)cont[v]=(cont[v]||0)+1;});
    if(hf[chave]&&!cont[hf[chave]])cont[hf[chave]]=0;   // a escolhida fica visível mesmo sem resultado
    return Object.keys(cont).sort(function(a,b){return a.localeCompare(b,'pt-BR',{numeric:true});}).map(function(v){
      return '<option value="'+esc(v)+'"'+(v===hf[chave]?' selected':'')+'>'+esc(rotulo(v))+' ('+cont[v]+')</option>';
    }).join('');
  }
  function hfBarra(){
    return '<div class="pr-cfh-fil" role="search">'
      +'<label class="pr-busca pr-cfh-q">'+prIc('busca','p')+'<input id="cfh-q" type="search" placeholder="Buscar produto, contrato, fornecedor ou atividade" autocomplete="off"'
      +' aria-label="Buscar no histórico" value="'+esc(hf.q)+'" oninput="ConfProd.hfMudar(\'q\',this.value)"></label>'
      +'<select id="cfh-forn" aria-label="Fornecedor" onchange="ConfProd.hfMudar(\'forn\',this.value)"></select>'
      +'<select id="cfh-atv" aria-label="Atividade" onchange="ConfProd.hfMudar(\'atv\',this.value)"></select>'
      +'<select id="cfh-ct" aria-label="Contrato" onchange="ConfProd.hfMudar(\'ct\',this.value)"></select>'
      +'<div class="pr-cfh-chips" role="group" aria-label="O que falta">'+HF_FALTA.map(function(f){
        return '<button type="button" class="pr-cfh-chip" data-falta="'+f[0]+'" aria-pressed="false" onclick="ConfProd.hfMudar(\'falta\',\''+f[0]+'\')">'+f[1]+'</button>';
      }).join('')+'</div>'
      +'<span class="pr-cfh-cont" id="cfh-cont" aria-live="polite"></span>'
      +'<button type="button" class="pr-btn peq" id="cfh-limpar" onclick="ConfProd.hfLimpar()">'+prIc('x','p')+'Limpar</button>'
      +'</div><div class="pr-cfh-lista" id="cfh-lista"></div>';
  }
  function hfItem(x){
    var bts=['matriz','genero'].map(function(pt){
      if(x.partes&&x.partes[pt])return '<span class="pr-pill pr-p-ok">'+prIc('check','p')+(pt==='matriz'?'Matriz':'Gênero')+'</span>';
      if(x.bloqueio&&x.bloqueio[pt]===null)return '<button type="button" class="pr-btn peq" onclick="ConfProd.abrir(\''+x.entrega_id+'\',\''+pt+'\')">'+prIc(pt==='matriz'?'alvo':'pessoas','p')+'Conferir '+(pt==='matriz'?'Matriz':'gênero')+'</button>';
      return '<span class="pr-pill pr-p-al" title="'+esc(x.bloqueio&&x.bloqueio[pt]||'')+'">'+(pt==='matriz'?'Matriz':'Gênero')+' pendente</span>';
    }).join('');
    return '<div class="pr-cfh-item"><div class="min0"><b>Produto '+esc(x.numero_produto)+' — '+esc(x.descricao||'')+'</b>'
      +'<small>Contrato '+esc(x.contrato_numero||'')+(x.fornecedor?' · '+esc(x.fornecedor):'')+' · '+esc(x.atividade_codigo||'')
      +' · entrega '+esc(x.numero_entrega)+' · aprovada em '+dt(x.despachado_em)+'</small></div>'
      +'<div class="pr-cfh-ac">'+bts+'</div></div>';
  }
  function hfDesenhar(){
    var sel=function(id,campo,chave,todos,rot){var e=$(id);if(e)e.innerHTML='<option value="">'+todos+'</option>'+hfOpcoes(campo,chave,rot);};
    sel('cfh-forn','fornecedor','forn','Todos os fornecedores',function(v){return v;});
    sel('cfh-atv','atividade_codigo','atv','Todas as atividades',function(v){var n=nomeAtiv(v);return n?v+' — '+(n.length>50?n.slice(0,50)+'…':n):v;});
    sel('cfh-ct','contrato_numero','ct','Todos os contratos',function(v){return v;});
    document.querySelectorAll('#cfh-body .pr-cfh-chip').forEach(function(b){var on=b.getAttribute('data-falta')===hf.falta;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');});
    var l=histLista.filter(function(x){return hfPassa(x);});
    var filtrando=!!(hf.q||hf.forn||hf.ct||hf.atv||hf.falta);
    $('cfh-cont').textContent=filtrando?(l.length+' de '+histLista.length):(histLista.length+' entrega'+(histLista.length===1?'':'s'));
    $('cfh-limpar').hidden=!filtrando;
    $('cfh-lista').innerHTML=l.length?l.map(hfItem).join('')
      :'<div class="pr-vazio">'+prIc('busca')+'<span>Nenhuma entrega com esses filtros.</span></div>';
  }
  function hfMudar(campo,v){
    hf[campo]=v||'';
    if(campo==='falta')histSo=(v==='matriz'||v==='genero')?v:null;
    hfDesenhar();
  }
  function hfLimpar(){
    hf={q:'',forn:'',ct:'',atv:'',falta:''};histSo=null;
    var q=$('cfh-q');if(q)q.value='';
    hfDesenhar();
    if(q)q.focus();
  }
  async function abrirHistorico(soAtualizar,so){
    if(!soAtualizar){
      if(so!==undefined)histSo=(so==='matriz'||so==='genero')?so:null;
      hf={q:'',forn:'',ct:'',atv:'',falta:histSo||''};
    }
    var body=$('cfh-body');
    if(!soAtualizar){body.innerHTML=prSpin();prAbrir('modal-conf-hist');}
    var r=await db.rpc('fn_conf_fila',{p_modo:'historico'});
    histLista=(r&&r.data)||[];
    $('cfh-sub').textContent=(resumo.aprovadas_completas||0)+' de '+(resumo.aprovadas||0)+' entregas aprovadas já têm as duas conferências · faltam '+histLista.length;
    if(!histLista.length){body.innerHTML='<div class="pr-vazio">'+prIc('check')+'<span>Todas as entregas aprovadas têm Matriz e gênero conferidos.</span></div>';return;}
    if(!$('cfh-lista')){
      body.innerHTML='<p class="pr-conf-txt">Produtos aprovados antes de a conferência existir. Registrar aqui completa a Matriz e o gênero, sem mudar a situação nem o pagamento.</p>'+hfBarra();
    }
    hfDesenhar();
  }

  // ── quem confere (super_admin) ────────────────────────────────────────────
  var usuariosAtivos=[];
  async function abrirQuem(){
    prAbrir('modal-conf-quem');
    $('cfq-body').innerHTML=prSpin();
    var a=await Promise.all([db.rpc('fn_conf_conferentes'),db.from('usuarios').select('id,nome_completo,perfil').eq('ativo',true).order('nome_completo')]);
    conferentes=(a[0]&&a[0].data)||[];usuariosAtivos=(a[1]&&a[1].data)||[];
    desenharQuem();
  }
  function desenharQuem(){
    var h='';
    ['matriz','genero'].forEach(function(pt){
      var l=conferentes.filter(function(c){return c.parte===pt;});
      h+='<div class="pr-cf-sec"><h3>'+prIc(pt==='matriz'?'alvo':'pessoas','p')+'Conferência '+(pt==='matriz'?'da Matriz de Resultados':'de gênero')+'</h3>'
        +(l.length?l.map(function(c){
          return '<div class="pr-cfq-item"><span class="pr-pill '+(c.papel==='titular'?'pr-p-cf':'pr-p-ne')+'">'+(c.papel==='titular'?'Titular':'Reserva')+'</span>'
            +'<b>'+esc(c.nome)+'</b><small>desde '+dt(c.designado_em)+'</small>'
            +'<button type="button" class="pr-btn peq" onclick="ConfProd.designar(\''+pt+'\',\''+c.usuario_id+'\',\''+c.papel+'\',false)">'+prIc('x','p')+'Tirar</button></div>';
        }).join(''):'<p class="pr-conf-motivo">Ninguém designado. Sem conferente, a tarefa vai para o super_admin.</p>')
        +'</div>';
    });
    h+='<div class="pr-cf-sec"><h3>Designar</h3><div class="pr-cf-add">'
      +'<select id="cfq-parte" aria-label="Conferência"><option value="matriz">Matriz de Resultados</option><option value="genero">Gênero</option></select>'
      +'<select id="cfq-pessoa" aria-label="Pessoa"><option value="">Escolha a pessoa…</option>'
      +usuariosAtivos.map(function(u){return '<option value="'+esc(u.id)+'">'+esc(u.nome_completo)+'</option>';}).join('')+'</select>'
      +'<select id="cfq-papel" aria-label="Papel"><option value="reserva">Reserva</option><option value="titular">Titular</option></select>'
      +'<button type="button" class="btn btn-sm btn-primary" onclick="ConfProd.designar()">Designar</button></div>'
      +'<p class="pr-conf-motivo">A tarefa vai para a titular. Se ela fez a avaliação técnica do produto, vai para a reserva. Titular nova: a anterior vira reserva.</p></div>';
    $('cfq-body').innerHTML=h;
  }
  async function designar(parte,uid,papel,ativo){
    if(!parte){parte=$('cfq-parte').value;uid=$('cfq-pessoa').value;papel=$('cfq-papel').value;ativo=true;}
    if(!uid){toast('Escolha a pessoa.','warning');return;}
    var r=await db.rpc('fn_conf_designar',{p_parte:parte,p_usuario:uid,p_papel:papel,p_ativo:ativo!==false});
    if(r.error){toast(erroTxt(r.error),'error',7000);return;}
    conferentes=r.data||[];desenharQuem();
    toast(ativo===false?'Designação retirada.':'Designação gravada.','success');
    await recarregar();
  }

  return {iniciar:iniciar,recarregar:recarregar,minhasNoTopo:minhasNoTopo,possoNoProduto:possoNoProduto,chipsProduto:chipsProduto,
    blocoProduto:blocoProduto,abrir:abrir,mItem:mItem,mTirar:mTirar,mIncluir:mIncluir,mOutros:mOutros,mSem:mSem,campo:campo,pes:pes,raca:raca,
    concluir:concluir,devolverAbrir:devolverAbrir,pedirIA:pedirIA,usarIA:usarIA,descartarIA:descartarIA,devolver:devolver,abrirHistorico:abrirHistorico,hfMudar:hfMudar,hfLimpar:hfLimpar,abrirQuem:abrirQuem,designar:designar};
})();
