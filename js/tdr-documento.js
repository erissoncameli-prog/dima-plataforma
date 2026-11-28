/* ── TDR · aba Documento (Fase 1 de docs/tdr/plano-construcao.md, migração 20261129_tdr_01_documento) ──
   Mostra o texto vigente (revisão numerada com SHA-256), as propostas de alteração (decidir, recusar,
   retirar), os comentários por seção (responder, resolver), as revisões (comparar duas), os arquivos e a
   trilha de eventos. Tudo vem de fn_tdr_doc_historico; toda gravação é por função do banco
   (fn_tdr_doc_decidir/_retirar/_comentar/_resolver), que grava o usuário do login e a hora do servidor.
   Usa os globais da página de TDRs: db, esc, toast, tdIc, abrirTDR, tdrAtual. */
(function(){
  'use strict';
  const D = { doc: null, tdrId: null };

  const ORIGEM = { plataforma:'Na plataforma', edicao_direta:'Edição direta', arquivo:'Arquivo Word', unesco:'Retorno UNESCO', agente_ia:'Agente IA' };
  const STATUS = { pendente:'Pendente', aceita:'Aceita', recusada:'Recusada', retirada:'Retirada', superada:'Desatualizada' };
  const FASE = { rascunho:'Rascunho', submetido:'Submetido', pendente_correcao:'Pendente de correção', em_avaliacao:'Em avaliação',
    em_revisao_unesco:'Em revisão UNESCO', enviado_unesco:'Em revisão UNESCO', aprovado:'Aprovado', em_licitacao:'Em licitação',
    contratado:'Contratado', cancelado:'Cancelado', ajustes:'Pendente de correção' };
  const ARQ = { legado:'Arquivo que já existia', arquivo_tdr:'Arquivo do TDR', download:'Baixado', upload:'Enviado editado',
    unesco:'Retorno da UNESCO', gerado_envio:'Enviado à UNESCO' };

  const dt = s => { if(!s) return '—'; const d = new Date(s);
    return d.toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'})+' às '+d.toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco',hour:'2-digit',minute:'2-digit',second:'2-digit'}); };
  const quem = n => esc(n || 'Sistema (carga inicial)');
  const curto = h => h ? `<span class="td-mono" title="${esc(h)}">${esc(h.slice(0,12))}…</span>` : '<span class="td-peq">—</span>';
  const tituloSec = c => ((D.doc?.modelo||[]).find(m=>m.codigo===c)||{}).titulo || c || 'Documento todo';

  // diferença por palavra (LCS); texto grande cai no "antes / depois"
  function diff(a, b){
    const tk = s => String(s||'').split(/(\s+)/).filter(x=>x!=='');
    const A = tk(a), B = tk(b);
    if (A.length * B.length > 2500000) return `<div class="td-doc-del">${esc(a)}</div><div class="td-doc-ins">${esc(b)}</div>`;
    const n=A.length, m=B.length, L=Array.from({length:n+1},()=>new Uint32Array(m+1));
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=A[i]===B[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
    let i=0,j=0,h='',cur=null,buf='';
    const sai=()=>{ if(!buf)return; h+=cur==='='?esc(buf):cur==='-'?`<del class="td-doc-del">${esc(buf)}</del>`:`<ins class="td-doc-ins">${esc(buf)}</ins>`; buf=''; };
    const poe=(o,t)=>{ if(o!==cur){sai();cur=o;} buf+=t; };
    while(i<n&&j<m){ if(A[i]===B[j]){poe('=',A[i]);i++;j++;} else if(L[i+1][j]>=L[i][j+1]){poe('-',A[i]);i++;} else {poe('+',B[j]);j++;} }
    while(i<n)poe('-',A[i++]); while(j<m)poe('+',B[j++]); sai();
    return h || '<span class="td-peq">(sem texto)</span>';
  }

  function atual(){ return (D.doc?.revisoes||[])[0] || null; }

  function cartProposta(p){
    const cls = { aceita:'td-doc-ok', recusada:'td-doc-no', superada:'td-doc-al', retirada:'td-doc-mudo', pendente:'td-doc-al' }[p.status];
    const autor = p.origem==='agente_ia' ? `Agente IA <span class="td-peq">(acionado por ${quem(p.autor)})</span>` : quem(p.autor);
    let rod = '';
    if (p.status==='pendente'){
      rod = `<div class="td-doc-acoes" id="dp-acoes-${p.id}">
        ${p.pode_decidir?`<button class="btn btn-sm btn-primary" onclick="TdrDoc.abrirDecisao('${p.id}','aceitar')">${tdIc('check')}Aceitar</button>
          <button class="btn btn-sm td-btn-perigo" onclick="TdrDoc.abrirDecisao('${p.id}','recusar')">${tdIc('xcirc')}Recusar</button>`:''}
        ${p.pode_retirar?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.retirar('${p.id}')">${tdIc('desfazer')}Retirar</button>`:''}
        ${!p.pode_decidir&&!p.pode_retirar?`<span class="td-peq">${tdIc('cadeado')} ${p.autor_id&&D.doc?.pode?.decidir?'Quem propôs não decide a própria proposta.':'Aguardando quem decide nesta fase.'}</span>`:''}
      </div><div class="td-doc-decisao" id="dp-dec-${p.id}" hidden></div>`;
    } else {
      rod = `<div class="td-peq ${cls}">${STATUS[p.status]} por ${quem(p.decisor)} em ${dt(p.decidido_em)}${p.revisao_gerada?` · gerou a revisão ${p.revisao_gerada}`:''}</div>
        ${p.motivo_decisao?`<div class="td-peq">${esc(p.motivo_decisao)}</div>`:''}`;
    }
    return `<article class="td-doc-cart" id="dp-${p.id}">
      <div class="td-lin" style="flex-wrap:wrap;gap:6px">
        <strong class="td-mono">${esc(p.codigo)}</strong>
        <span class="td-doc-selo">${esc(tituloSec(p.secao))}</span>
        <span class="td-doc-selo">${esc(ORIGEM[p.origem]||p.origem)}</span>
        <span class="td-doc-selo ${cls}">${esc(STATUS[p.status]||p.status)}</span>
        <span class="td-peq">sobre a revisão ${p.revisao_base}</span>
      </div>
      <div class="td-peq">${autor} · ${dt(p.criado_em)}${p.autor_externo?` · autor no arquivo: ${esc(p.autor_externo)}`:''}</div>
      <div class="td-doc-diff">${diff(p.antes, p.depois)}</div>
      ${p.justificativa?`<div class="td-peq"><strong>Justificativa:</strong> ${esc(p.justificativa)}</div>`:''}
      ${rod}
    </article>`;
  }

  function threads(secao){
    const cs = (D.doc?.comentarios||[]).filter(c => (c.secao||null) === (secao||null));
    const raiz = cs.filter(c=>!c.pai_id);
    return raiz.map(c => {
      const resp = cs.filter(r=>r.pai_id===c.id);
      return `<div class="td-doc-com${c.resolvido_em?' resolvido':''}" id="dc-${c.id}">
        <div class="td-peq"><strong>${quem(c.autor)}</strong> · ${dt(c.criado_em)}</div>
        ${c.trecho?`<div class="td-doc-cita">“${esc(c.trecho)}”</div>`:''}
        <div class="td-doc-txt">${esc(c.texto)}</div>
        ${resp.map(r=>`<div class="td-doc-resp"><div class="td-peq"><strong>${quem(r.autor)}</strong> · ${dt(r.criado_em)}</div><div class="td-doc-txt">${esc(r.texto)}</div></div>`).join('')}
        ${c.resolvido_em?`<div class="td-peq td-doc-ok">${tdIc('check')} Resolvido por ${quem(c.resolvido_por)} em ${dt(c.resolvido_em)}</div>`
          :`<div class="td-doc-acoes">
            ${D.doc?.pode?.comentar?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.abrirComentario(null,'${c.id}')">${tdIc('balao')}Responder</button>`:''}
            ${c.pode_resolver?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.resolver('${c.id}')">${tdIc('check')}Marcar como resolvido</button>`:''}
          </div><div id="dc-form-${c.id}" hidden></div>`}
      </div>`;
    }).join('');
  }

  function evTexto(e){
    const d = e.detalhes || {};
    switch(e.tipo){
      case 'revisao':   return `Revisão <strong>${e.revisao}</strong> gravada${d.resumo?` — ${esc(d.resumo)}`:d.origem==='inicial'?' — texto que o TDR já tinha':''}`;
      case 'proposta':  return `Propôs <strong>${esc(e.proposta||d.codigo||'')}</strong> em “${esc(tituloSec(d.secao))}”${d.origem==='agente_ia'?' (Agente IA)':''}`;
      case 'direta':    return `Editou direto: ${esc((d.propostas||[]).join(', '))}${d.justificativa?` — ${esc(d.justificativa)}`:''}`;
      case 'aceita':    return `Aceitou <strong>${esc(e.proposta||'')}</strong>${d.motivo?` — ${esc(d.motivo)}`:''}`;
      case 'recusada':  return `Recusou <strong>${esc(e.proposta||'')}</strong> — ${esc(d.motivo||'')}`;
      case 'superada':  return `<strong>${esc(e.proposta||'')}</strong> ficou desatualizada (o texto já tinha mudado)`;
      case 'retirada':  return `Retirou <strong>${esc(e.proposta||'')}</strong>`;
      case 'comentario':return `Comentou em “${esc(tituloSec(d.secao))}”`;
      case 'resposta':  return `Respondeu a um comentário em “${esc(tituloSec(d.secao))}”`;
      case 'resolvido': return 'Marcou um comentário como resolvido';
      case 'arquivo':   return `Arquivo: ${esc(ARQ[d.tipo]||d.tipo||'')}`;
      case 'fase':      return `${d.agente?'Análise do agente: ':''}fase “${esc(FASE[d.de]||d.de||'')}” → “${esc(FASE[d.para]||d.para||'')}”${d.marco?' · <strong>marco</strong> (texto da revisão '+e.revisao+')':''}${d.motivo&&!d.agente?` — ${esc(d.motivo)}`:''}`;
      default:          return esc(e.tipo);
    }
  }

  function comparar(a, b){
    const rv = D.doc?.revisoes||[], A = rv.find(r=>r.numero===a), B = rv.find(r=>r.numero===b);
    if(!A||!B) return '';
    const secs = new Map();
    [...(A.conteudo.secoes||[]), ...(B.conteudo.secoes||[])].forEach(s=>secs.set(s.codigo, s.titulo));
    let h = '', iguais = 0;
    secs.forEach((tit, cod) => {
      const ta = ((A.conteudo.secoes||[]).find(s=>s.codigo===cod)||{}).texto||'';
      const tb = ((B.conteudo.secoes||[]).find(s=>s.codigo===cod)||{}).texto||'';
      if(ta===tb){ iguais++; return; }
      h += `<div class="td-doc-cart"><strong>${esc(tit||cod)}</strong><div class="td-doc-diff">${diff(ta, tb)}</div></div>`;
    });
    return (h || '<div class="td-peq">As duas revisões têm o mesmo texto.</div>') + (h&&iguais?`<div class="td-peq">${iguais} seção(ões) sem mudança.</div>`:'');
  }

  function aba(doc, t){
    D.doc = doc; D.tdrId = t.id;
    if(!doc) return `<div class="td-peq">Sem acesso ao documento deste TDR.</div>`;
    if(!doc.tem_documento) return `<div class="alert alert-info">${tdIc('info')}<div>Este TDR é anterior à ferramenta de construção do documento (ela vale para os TDRs em construção desde 29/11/2026). O histórico antigo continua na aba Versões.</div></div>`;
    const r = atual(), P = doc.propostas||[], pend = P.filter(p=>p.status==='pendente'), dec = P.filter(p=>p.status!=='pendente');
    const marcos = (doc.eventos||[]).filter(e=>e.tipo==='fase'&&e.detalhes?.marco);
    const pode = doc.pode||{};
    const comoEdita = pode.direta ? 'Você edita o texto direto na aba de campos: cada salvamento vira uma revisão nova com seu nome, a data e a hora.'
      : pode.propor ? 'Você propõe alterações pela aba de campos; quem decide aceita ou recusa aqui.'
      : 'Nesta fase você não altera o texto.';
    const secoes = (r?.conteudo?.secoes||[]).map(s => {
      const nC = (doc.comentarios||[]).filter(c=>c.secao===s.codigo&&!c.pai_id&&!c.resolvido_em).length;
      return `<section class="td-doc-sec" id="ds-${esc(s.codigo)}">
        <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <h4 class="td-doc-sec-tit">${esc(s.titulo||s.codigo)}${nC?` <span class="td-doc-selo td-doc-al">${nC} comentário(s) aberto(s)</span>`:''}</h4>
          ${pode.comentar?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.abrirComentario('${esc(s.codigo)}')">${tdIc('balao')}Comentar</button>`:''}
        </div>
        <div class="td-doc-txt">${s.texto?esc(s.texto):'<span class="td-peq">(em branco)</span>'}</div>
        <div id="ds-form-${esc(s.codigo)}" hidden></div>
        ${threads(s.codigo)}
      </section>`;
    }).join('');
    const nrev = (doc.revisoes||[]).length;
    const opt = v => (doc.revisoes||[]).map(x=>`<option value="${x.numero}" ${x.numero===v?'selected':''}>Revisão ${x.numero}</option>`).join('');
    return `<div class="td-doc">
      <div class="td-doc-topo">
        <div><strong>Revisão ${r.numero}</strong> · SHA-256 ${curto(r.sha256)} · ${quem(r.autor)} · ${dt(r.criado_em)}</div>
        ${marcos.length?`<div class="td-lin" style="flex-wrap:wrap;gap:6px">${marcos.slice(0,4).map(m=>`<span class="td-doc-selo">${tdIc('check')}${esc(FASE[m.detalhes.para]||m.detalhes.para)} · rev. ${m.revisao}</span>`).join('')}</div>`:''}
        <div class="td-peq">${tdIc('info')} ${esc(comoEdita)} Nada aqui se apaga: proposta recusada, comentário resolvido e arquivo antigo continuam no histórico.</div>
      </div>

      <h3 class="td-doc-h">Propostas pendentes (${pend.length})</h3>
      ${pend.map(cartProposta).join('') || '<div class="td-peq">Nenhuma proposta aguardando decisão.</div>'}

      <h3 class="td-doc-h">Texto vigente</h3>
      ${secoes}
      ${pode.comentar?`<div class="td-lin" style="margin:6px 0 4px"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.abrirComentario('')">${tdIc('balao')}Comentário sobre o documento todo</button></div><div id="ds-form-" hidden></div>`:''}
      ${threads(null)}

      ${dec.length?`<details class="td-doc-det"><summary>Propostas já decididas (${dec.length})</summary>${dec.map(cartProposta).join('')}</details>`:''}

      <details class="td-doc-det"><summary>Revisões (${nrev})</summary>
        <div class="tbl-wrap"><table class="tbl td-doc-tbl"><thead><tr><th>Nº</th><th>Data e hora</th><th>Quem</th><th>Origem</th><th>Fase</th><th>SHA-256</th></tr></thead><tbody>
          ${(doc.revisoes||[]).map(x=>`<tr><td><strong>${x.numero}</strong></td><td class="td-mono">${dt(x.criado_em)}</td><td>${quem(x.autor)}</td><td>${esc(x.resumo||x.origem)}</td><td>${esc(FASE[x.fase]||x.fase)}</td><td>${curto(x.sha256)}</td></tr>`).join('')}
        </tbody></table></div>
        ${nrev>1?`<div class="td-lin" style="gap:8px;margin:10px 0;flex-wrap:wrap"><strong>Comparar</strong>
          <select class="form-control" style="width:auto" id="dcmp-a" onchange="TdrDoc.comparar()">${opt(r.numero-1)}</select><span class="td-peq">com</span>
          <select class="form-control" style="width:auto" id="dcmp-b" onchange="TdrDoc.comparar()">${opt(r.numero)}</select></div>
          <div id="dcmp-res">${comparar(r.numero-1, r.numero)}</div>`:''}
      </details>

      <details class="td-doc-det"><summary>Arquivos (${(doc.arquivos||[]).length})</summary>
        ${(doc.arquivos||[]).map(a=>`<div class="td-doc-cart"><div class="td-lin" style="flex-wrap:wrap;gap:6px"><span class="td-doc-selo">${esc(ARQ[a.tipo]||a.tipo)}</span><strong>${esc(a.nome||a.caminho)}</strong><span class="td-peq">revisão ${a.revisao??'—'}</span></div>
          <div class="td-peq">${quem(a.autor)} · ${dt(a.criado_em)} · SHA-256 ${curto(a.sha256)}${a.etag?` · ETag ${esc(String(a.etag).replace(/"/g,'').slice(0,12))}…`:''}</div>
          ${a.observacao?`<div class="td-peq">${esc(a.observacao)}</div>`:''}</div>`).join('') || '<div class="td-peq">Nenhum arquivo registrado.</div>'}
        <div class="td-peq">Nenhum arquivo é apagado ou enviado por cima de outro.</div>
      </details>

      <details class="td-doc-det" open><summary>Histórico do documento (${(doc.eventos||[]).length})</summary>
        <ol class="td-doc-hist">${(doc.eventos||[]).map(e=>`<li><span class="td-mono td-peq">${dt(e.criado_em)}</span><span><strong>${quem(e.usuario)}</strong> — ${evTexto(e)}</span></li>`).join('')}</ol>
        <div class="td-peq">${tdIc('cadeado')} Gravado pelo banco com o usuário do login e a hora do servidor (Acre). Não se edita nem se apaga.</div>
      </details>
    </div>`;
  }

  async function recarregar(msg){
    if(msg) toast(msg, 'success');
    const id = D.tdrId;
    await abrirTDR(id);
    document.getElementById('tab-btn-documento')?.click();
  }
  const erroTxt = e => String(e?.message||e||'Erro').replace(/^(TDR_DOC|DOCUMENTO_ALTERADO|PROPOSTAS_PENDENTES):\s*/,'');

  window.TdrDoc = {
    aba,
    pendentes: doc => (doc?.propostas||[]).filter(p=>p.status==='pendente').length,
    revisaoAtual: () => atual()?.numero ?? null,
    comparar(){
      const a = +document.getElementById('dcmp-a').value, b = +document.getElementById('dcmp-b').value;
      document.getElementById('dcmp-res').innerHTML = comparar(a, b);
    },
    abrirDecisao(id, decisao){
      const box = document.getElementById('dp-dec-'+id); if(!box) return;
      box.hidden = false;
      box.innerHTML = `<label class="form-label" for="dp-mot-${id}">${decisao==='recusar'?'Motivo da recusa (obrigatório, pelo menos 10 caracteres)':'Observação (opcional)'}</label>
        <textarea class="form-control" id="dp-mot-${id}" rows="2"></textarea>
        <div class="td-peq" style="margin:6px 0">Fica registrado com seu nome, a data e a hora.${decisao==='aceitar'?' Aceitar gera uma revisão nova do texto.':''}</div>
        <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="this.closest('.td-doc-decisao').hidden=true">Cancelar</button>
        <button class="btn btn-sm ${decisao==='recusar'?'td-btn-perigo':'btn-primary'}" onclick="TdrDoc.decidir('${id}','${decisao}',this)">${decisao==='recusar'?'Recusar e gravar':'Aceitar e gravar'}</button></div>`;
      document.getElementById('dp-mot-'+id).focus();
    },
    async decidir(id, decisao, btn){
      const mot = (document.getElementById('dp-mot-'+id)?.value||'').trim();
      if(decisao==='recusar' && mot.length<10){ toast('Escreva o motivo da recusa (pelo menos 10 caracteres).','error'); return; }
      if(btn) btn.disabled = true;
      const { data, error } = await db.rpc('fn_tdr_doc_decidir', { p_proposta:id, p_decisao:decisao, p_motivo:mot||null });
      if(error){ if(btn) btn.disabled=false; toast(erroTxt(error),'error'); return; }
      await recarregar(data?.status==='aceita' ? `Proposta aceita. Revisão ${data.revisao} gravada.`
        : data?.status==='superada' ? 'A proposta ficou desatualizada: o texto já tinha mudado. Quem propôs foi avisado.' : 'Proposta recusada.');
    },
    async retirar(id){
      const { error } = await db.rpc('fn_tdr_doc_retirar', { p_proposta:id });
      if(error){ toast(erroTxt(error),'error'); return; }
      await recarregar('Proposta retirada. Ela continua no histórico.');
    },
    abrirComentario(secao, pai){
      const box = document.getElementById(pai ? 'dc-form-'+pai : 'ds-form-'+(secao||'')); if(!box) return;
      box.hidden = false;
      box.innerHTML = `<div class="td-doc-form">${pai?'':`<label class="form-label" for="dcf-trecho-${pai||secao}">Trecho comentado (opcional)</label>
        <input class="form-control" id="dcf-trecho-${pai||secao}" maxlength="500" placeholder="Copie aqui a frase de que está falando">`}
        <label class="form-label" for="dcf-txt-${pai||secao}">${pai?'Resposta':'Comentário'}</label>
        <textarea class="form-control" id="dcf-txt-${pai||secao}" rows="3"></textarea>
        <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="this.closest('[hidden],div[id]').hidden=true">Cancelar</button>
        <button class="btn btn-sm btn-primary" onclick="TdrDoc.comentar(${secao===null?'null':`'${esc(secao||'')}'`},${pai?`'${pai}'`:'null'},this)">${tdIc('check')}Gravar</button></div></div>`;
      document.getElementById('dcf-txt-'+(pai||secao)).focus();
    },
    async comentar(secao, pai, btn){
      const k = pai || secao || '';
      const texto = (document.getElementById('dcf-txt-'+k)?.value||'').trim();
      const trecho = (document.getElementById('dcf-trecho-'+k)?.value||'').trim();
      if(texto.length<2){ toast('Escreva o comentário.','error'); return; }
      if(btn) btn.disabled = true;
      const { error } = await db.rpc('fn_tdr_doc_comentar', { p_tdr:D.tdrId, p_secao:secao||null, p_texto:texto,
        p_trecho:trecho||null, p_pai:pai||null, p_proposta:null });
      if(error){ if(btn) btn.disabled=false; toast(erroTxt(error),'error'); return; }
      await recarregar(pai ? 'Resposta gravada.' : 'Comentário gravado.');
    },
    async resolver(id){
      const { error } = await db.rpc('fn_tdr_doc_resolver', { p_comentario:id });
      if(error){ toast(erroTxt(error),'error'); return; }
      await recarregar('Comentário marcado como resolvido.');
    },
    erroTxt,
  };
})();
