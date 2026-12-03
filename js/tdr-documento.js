/* ── TDR · aba Documento (Fases 1, 2a e 2b de docs/tdr/plano-construcao.md; migrações 20261129_tdr_01_documento, _02_modelos, _03_quadros) ──
   Fase 2a: TDR no modelo oficial (PF = edital de consultor individual; PJ bens = convite de licitação) mostra as seções
   numeradas do modelo — texto, quadros, tabelas, marcações e textos fixos da UNESCO — e as pendências de fn_tdr_doc_conferir
   (com pendência o TDR não é submetido: trg_tdr_doc_pendencias). TDR no modelo provisório oferece "Passar para o modelo
   oficial" (fn_tdr_doc_migrar), que grava uma revisão nova. Fase 2b: quadros e tabelas se editam aqui (editar/edOp/salvarEd →
   fn_tdr_doc_salvar_dados); a elaboradora grava direto, os demais propõem.
   Fase 5: "Ler o documento anexado" (lerAnexo) — fn_tdr_doc_leitura_criar + Edge Function ler-tdr-documento (IA, trecho conferido)
   + fn_tdr_doc_leitura; a prévia (desenharLeitura) marca só as seções vazias ou com pendência e aplica por fn_tdr_doc_aplicar_leitura.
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
  const secModelo = c => (D.doc?.modelo||[]).find(m=>m.codigo===c) || null;
  const tituloSec = c => { const m = secModelo(c); return m ? (m.numero ? m.numero+' · ' : '') + m.titulo : (c || 'Documento todo'); };
  const brl = v => v==null||v==='' ? '—' : Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const vazio = '<span class="td-peq">—</span>';

  // destino do texto antigo na passagem para o modelo oficial — igual a fn_tdr_doc_migrar (campo_cache das seções novas)
  const DESTINO = {
    pf_ci_produto: { objeto:'1.1 · Objeto', escopo:'1.4 · Necessidade da consultoria', formacao:'5.1.1 · Formação acadêmica',
      experiencia:'5.1.2 · Experiência profissional', area_atuacao:'Quadro de dados · Área de atuação', _sobra:'1.8 · Outras previsões (marcado para revisar)' },
    pj_bens: { objeto:'1 · Objeto', escopo:'3 · Escopo', _sobra:'3 · Escopo (marcado para revisar)' },
    pj_servicos: { objeto:'1 · Objeto', escopo:'3 · Escopo', _sobra:'3 · Escopo (marcado para revisar)' },
  };
  const PARTE = { quadro:'Quadro de dados (não vai para o edital publicado)', edital:'Edital', fixos:'Textos e formulários oficiais da UNESCO',
    rfp:'Dados da solicitação de proposta (RFP)' };
  const TR_ANEXO = { pf_ci_produto:'Anexo I', pj_bens:'Anexo VI', pj_servicos:'Anexo III' };
  const temPct = m => (m?.esquema?.colunas||[]).some(c=>c.chave==='pct');
  // meta de pontos da tabela de critérios: PF = 100; PJ serviços = pontuação técnica máxima do quadro de dados
  function metaPontos(m){
    if (m?.codigo==='pf1.criterios') return 100;
    if (m?.codigo==='pj2.criterios'){ const s = (atual()?.conteudo?.secoes||[]).find(x=>x.codigo==='pj2.dados'); const v = s?.dados?.pontuacao_tecnica; return v==null||v==='' ? null : +v; }
    return null;
  }

  // valor de um campo de quadro (auto = vem do cadastro ou da geração do arquivo)
  function valorCampo(f, d){
    if (f.tipo==='auto') return f.regra==='valor_tdr' ? esc(brl(D.doc?.tdr?.valor_brl)) + ' <span class="td-peq">(do cadastro)</span>'
      : f.regra==='prazo_licitacao' ? '<span class="td-peq">Vem da rodada de licitação</span>' : '<span class="td-peq">Gerada no arquivo do edital</span>';
    const v = d?.[f.chave];
    if (f.tipo==='simnao') return v===true ? 'Sim' : v===false ? 'Não' : vazio;
    if (v==null || v==='') return vazio;
    return esc(String(v)) + (f.sufixo ? ' <span class="td-peq">'+esc(f.sufixo)+'</span>' : '');
  }
  const tabela = (cab, linhas, pe) => `<div class="tbl-wrap"><table class="tbl td-doc-tbl"><thead><tr>${cab.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.join('') || `<tr><td colspan="${cab.length}" class="td-peq">Nenhuma linha ainda.</td></tr>`}</tbody>${pe?`<tfoot>${pe}</tfoot>`:''}</table></div>`;

  // corpo (só leitura) de uma seção que não é texto
  function blocoDados(m, s){
    const d = s?.dados || {}, e = m.esquema || {};
    switch (m.tipo){
      case 'campos': return `<dl class="td-doc-kv">${(e.campos||[]).map(f=>`<dt>${esc(f.rotulo)}${f.obrigatorio?' *':''}</dt><dd>${valorCampo(f,d)}</dd>`).join('')}</dl>`;
      case 'tabela_produtos': {
        const L = d.linhas||[], pct = temPct(m);
        const tot = L.reduce((a,l)=>a+(+(pct?l.pct:l.valor_brl)||0),0);
        return (d.intro?`<div class="td-doc-txt td-peq">${esc(d.intro)}</div>`:'') + tabela(['Produto','Atividades','Entrega (dias)', pct?'Parcela':'Valor'],
          L.map(l=>`<tr><td>${esc(l.titulo||'')}</td><td>${(Array.isArray(l.atividades)?l.atividades:[l.atividades].filter(Boolean)).map(a=>esc(a)).join('<br>')}</td><td class="td-mono">${esc(String(l.prazo_dias??''))}</td><td class="td-mono">${pct?esc(l.pct!=null?l.pct+'%':''):esc(brl(l.valor_brl))}</td></tr>`),
          L.length?(pct?`<tr><th colspan="3">Total (precisa somar 100%)</th><th class="td-mono">${esc(String(tot))}%</th></tr>`
                       :`<tr><th colspan="3">Total (valor do TDR: ${esc(brl(D.doc?.tdr?.valor_brl))})</th><th class="td-mono">${esc(brl(tot))}</th></tr>`):'');
      }
      case 'tabela_criterios': {
        const L = d.linhas||[], tot = L.reduce((a,l)=>a+(+l.pontos||0),0), meta = metaPontos(m);
        const tipoRot = t => t==='obrigatorio' ? ' · obrigatório' : t==='desejavel' ? ' · desejável' : '';
        return (d.intro?`<div class="td-doc-txt td-peq">${esc(d.intro)}</div>`:'') + tabela(['Item','Descritivo','Faixas','Pontos'],
          L.map(l=>`<tr><td class="td-mono">${esc(l.item||'')}</td><td><span class="td-peq">${esc(l.grupo||'')}${tipoRot(l.tipo)}</span><br>${esc(l.descritivo||'')}</td>
            <td>${(l.faixas||[]).map(x=>`${esc(String(x.pontos))} pts (${esc(String(x.pct))}%) — ${esc(x.rotulo||'')}`).join('<br>')}</td><td class="td-mono">${esc(String(l.pontos??''))}</td></tr>`),
          `<tr><th colspan="3">Total (${meta!=null?`precisa somar ${esc(String(meta))}`:'informe a pontuação técnica máxima nos Dados da solicitação'}; abaixo de 70% desclassifica)</th><th class="td-mono">${esc(String(tot))}</th></tr>`);
      }
      case 'tabela_lotes': {
        const Ls = d.lotes||[];
        if (!Ls.length) return '<div class="td-peq">Nenhum lote cadastrado ainda.</div>';
        return Ls.map(lo=>`<div class="td-doc-sub"><strong>${esc(lo.nome||'Lote')}</strong>${tabela(['Descrição','Característica','Qtd.','Unidade'],
          (lo.itens||[]).map(i=>`<tr><td>${esc(i.descricao||'')}</td><td>${esc(i.caracteristica||'')}</td><td class="td-mono">${esc(String(i.qtd??''))}</td><td>${esc(i.unidade||'')}</td></tr>`))}</div>`).join('');
      }
      case 'tabela_entregas': case 'tabela_riscos': {  // tabela genérica: colunas do esquema (cronograma, riscos, equipe, habilitação)
        const cols = e.colunas||[], num = c => ['numero','dinheiro','percentual','percentual_na'].includes(c.tipo);
        return (d.intro?`<div class="td-doc-txt td-peq">${esc(d.intro)}</div>`:'')
          + tabela(cols.map(c=>c.rotulo||c.chave),
              (d.linhas||[]).map(l=>`<tr>${cols.map(c=>`<td${num(c)?' class="td-mono"':''}>${esc(Array.isArray(l[c.chave])?l[c.chave].join(', '):String(l[c.chave]??''))}</td>`).join('')}</tr>`))
          + (d.observacoes?`<div class="td-doc-txt td-peq">${esc(d.observacoes)}</div>`:'');
      }
      case 'marcacoes':
        return `<ul class="td-doc-marc">${(e.itens||[]).map(it=>{ const v = d[it.chave]||{};
          const ps = (it.parametros||[]).map(p=>{ const x = v[p.chave]; return `${esc(p.rotulo)}: ${Array.isArray(x)?(x.length?esc(x.join(' + ')):'—'):esc(String(x??'—'))}`; }).join(' · ');
          return `<li><span class="${v.aplicavel?'td-doc-ok':'td-doc-mudo'}">${tdIc(v.aplicavel?'check':'xcirc')}${v.aplicavel?'Aplica-se':'Não se aplica'}</span> <strong>${esc(it.rotulo)}</strong>${v.aplicavel&&ps?`<div class="td-peq">${ps}</div>`:''}</li>`; }).join('')}</ul>`;
      default: return '';
    }
  }

  // ── editor de quadro/tabela (Fase 2b): estado em D.ed, caminho de cada campo em data-p ("linhas.0.titulo") ──
  const clone = o => JSON.parse(JSON.stringify(o ?? {}));
  const LONGO = ['descricao','caracteristica','descritivo','risco','controles','acoes','endereco','titulo','responsabilidades','requisito'];
  function pega(o, p){ return p.split('.').reduce((a,k)=>a==null?undefined:a[/^\d+$/.test(k)?+k:k], o); }
  function poe(o, p, v){ const ks = p.split('.'); let a = o;
    ks.slice(0,-1).forEach((k,i)=>{ const kk = /^\d+$/.test(k)?+k:k; if(a[kk]==null) a[kk] = /^\d+$/.test(ks[i+1])?[]:{}; a = a[kk]; });
    const u = ks[ks.length-1]; a[/^\d+$/.test(u)?+u:u] = v; }
  const vl = v => v==null ? '' : String(v);
  function campoEd(c, p, v){
    const id = 'de-'+p.replace(/\./g,'-'), rot = esc(c.rotulo||c.chave), t = c.tipo||'texto';
    let inp;
    if (t==='simnao') inp = `<select class="form-control" id="${id}" data-p="${p}" data-t="simnao"><option value="">—</option><option value="true" ${v===true?'selected':''}>Sim</option><option value="false" ${v===false?'selected':''}>Não</option></select>`;
    else if (t==='lista' && c.opcoes) inp = `<select class="form-control" id="${id}" data-p="${p}"><option value="">—</option>${c.opcoes.map(o=>`<option value="${esc(o)}" ${o===v?'selected':''}>${esc(c.rotulos?.[o]||o)}</option>`).join('')}</select>`;
    else if (t==='lista') inp = `<textarea class="form-control" id="${id}" data-p="${p}" rows="3" placeholder="Uma por linha">${esc((Array.isArray(v)?v:[v].filter(Boolean)).join('\n'))}</textarea>`;
    else if (t==='lista_percentual') inp = `<input class="form-control" id="${id}" data-p="${p}" value="${esc((Array.isArray(v)?v:[]).join('; '))}" placeholder="ex.: 30; 70">`;
    else if (['numero','dinheiro','percentual_na','percentual'].includes(t)) inp = `<input class="form-control" id="${id}" data-p="${p}" inputmode="decimal" value="${esc(vl(v))}"${t==='percentual_na'?' placeholder="Não se aplica"':''}>`;
    else if (LONGO.includes(c.chave) || c.longo) inp = `<textarea class="form-control" id="${id}" data-p="${p}" rows="2">${esc(vl(v))}</textarea>`;
    else inp = `<input class="form-control" id="${id}" data-p="${p}" value="${esc(vl(v))}"${c.chave==='lote'?' list="de-lotes"':''}>`;
    return `<div class="td-ed-campo"><label class="form-label" for="${id}">${rot}${c.obrigatorio?' *':''}${c.sufixo?` <span class="td-peq">(${esc(c.sufixo)})</span>`:''}</label>${inp}</div>`;
  }
  const btnOp = (op, p, ic, rot) => `<button type="button" class="btn btn-sm btn-secondary" onclick="TdrDoc.edOp('${op}','${p}')" title="${rot}" aria-label="${rot}">${ic?tdIc(ic):''}${ic?'':rot}</button>`;
  const opsLinha = (p, i, n) => `<div class="td-doc-acoes">${i>0?btnOp('subir',p,'','↑ Subir'):''}${i<n-1?btnOp('descer',p,'','↓ Descer'):''}${btnOp('tirar',p,'','Remover')}</div>`;
  function faixasEd(p, fx){
    return `<div class="td-ed-sub"><div class="td-peq"><strong>Faixas de pontuação</strong></div>${(fx||[]).map((f,i)=>`<div class="td-ed-grade td-ed-g3">
        ${campoEd({chave:'pct',rotulo:'% da pontuação',tipo:'numero'}, `${p}.${i}.pct`, f.pct)}
        ${campoEd({chave:'pontos',rotulo:'Pontos',tipo:'numero'}, `${p}.${i}.pontos`, f.pontos)}
        ${campoEd({chave:'rotulo',rotulo:'Faixa',tipo:'texto'}, `${p}.${i}.rotulo`, f.rotulo)}
        ${btnOp('tirar',`${p}.${i}`,'','Remover faixa')}</div>`).join('')}
      ${btnOp('mais',p,'','+ Faixa')}</div>`;
  }
  function linhasEd(m, d, p, cols, extra){
    const L = pega(d, p) || [];
    return `<div class="td-ed-linhas">${L.map((l,i)=>`<div class="td-ed-linha"><div class="td-lin" style="justify-content:space-between;gap:8px"><strong class="td-peq">Linha ${i+1}</strong>${opsLinha(`${p}.${i}`,i,L.length)}</div>
        <div class="td-ed-grade">${[...(extra||[]), ...cols].map(c => c.tipo==='faixas' ? '' : campoEd(c, `${p}.${i}.${c.chave}`, l[c.chave])).join('')}</div>
        ${cols.some(c=>c.tipo==='faixas') ? faixasEd(`${p}.${i}.faixas`, l.faixas) : ''}</div>`).join('') || '<div class="td-peq">Nenhuma linha ainda.</div>'}
      ${btnOp('mais',p,'','+ Linha')}</div>`;
  }
  function formEd(m, d){
    const e = m.esquema||{}, cols = e.colunas||[];
    switch (m.tipo){
      case 'campos': return `<div class="td-ed-grade">${(e.campos||[]).filter(f=>f.tipo!=='auto').map(f=>campoEd(f, f.chave, d[f.chave])).join('')}</div>`;
      case 'tabela_produtos': case 'tabela_criterios': case 'tabela_entregas': case 'tabela_riscos': {
        const extra = m.tipo==='tabela_criterios' ? [{chave:'tipo',rotulo:'Critério',tipo:'lista',opcoes:['obrigatorio','desejavel'],rotulos:{obrigatorio:'Obrigatório',desejavel:'Desejável'}}] : [];
        const soma = ['tabela_produtos','tabela_criterios'].includes(m.tipo) ? `<div class="td-peq" id="de-soma">${textoSoma(m, d)}</div>` : '';
        let lotesDl = '';
        if (m.codigo==='pj1.entregas') { const lot = (fn => fn ? (fn.dados?.lotes||[]) : [])((atual()?.conteudo?.secoes||[]).find(x=>x.codigo==='pj1.lotes'));
          lotesDl = `<datalist id="de-lotes">${lot.map(x=>`<option value="${esc(x.nome||'')}">`).join('')}</datalist><div class="td-peq">Use o nome do lote igual ao do item 3.</div>`; }
        return ('intro' in d ? campoEd({chave:'intro',rotulo:'Texto antes da tabela',longo:true}, 'intro', d.intro) : '')
          + linhasEd(m, d, 'linhas', cols, extra) + soma + lotesDl
          + ('observacoes' in d ? campoEd({chave:'observacoes',rotulo:'Observações abaixo da tabela',longo:true}, 'observacoes', d.observacoes) : '');
      }
      case 'tabela_lotes':
        return `<div class="td-ed-linhas">${(d.lotes||[]).map((lo,i)=>`<div class="td-ed-linha"><div class="td-lin" style="justify-content:space-between;gap:8px"><strong class="td-peq">Lote ${i+1}</strong>${opsLinha(`lotes.${i}`,i,(d.lotes||[]).length)}</div>
            ${campoEd({chave:'nome',rotulo:'Nome do lote',obrigatorio:true}, `lotes.${i}.nome`, lo.nome)}
            ${linhasEd(m, d, `lotes.${i}.itens`, cols)}</div>`).join('') || '<div class="td-peq">Nenhum lote ainda.</div>'}
          ${btnOp('mais','lotes','','+ Lote')}</div>`;
      case 'marcacoes':
        return `<div class="td-ed-linhas">${(e.itens||[]).map(it=>{ const v = d[it.chave]||{}; const id = 'de-'+it.chave+'-ap';
          return `<div class="td-ed-linha"><label class="td-lin" style="gap:8px" for="${id}"><input type="checkbox" id="${id}" data-p="${it.chave}.aplicavel" data-t="check" ${v.aplicavel?'checked':''}><strong>${esc(it.rotulo)}</strong></label>
            ${(it.parametros||[]).length?`<div class="td-ed-grade">${it.parametros.map(pa=>campoEd(pa, `${it.chave}.${pa.chave}`, v[pa.chave])).join('')}</div>`:''}</div>`; }).join('')}</div>`;
      default: return '';
    }
  }
  function lerEd(){
    const box = document.getElementById('de-'+D.ed.codigo); if(!box) return D.ed.dados;
    box.querySelectorAll('[data-p]').forEach(el=>{
      const v = el.dataset.t==='check' ? el.checked : el.dataset.t==='simnao' ? (el.value===''?null:el.value==='true') : el.value;
      poe(D.ed.dados, el.dataset.p, v);
    });
    return D.ed.dados;
  }
  function desenharEd(){
    const m = secModelo(D.ed.codigo), box = document.getElementById('de-'+D.ed.codigo); if(!m||!box) return;
    const pode = D.doc?.pode||{};
    box.innerHTML = `<div class="td-doc-form td-ed">
      ${formEd(m, D.ed.dados)}
      <label class="form-label" for="de-just">${pode.direta?'O que mudou e por quê':'Justificativa da proposta'} (pelo menos 10 caracteres)</label>
      <textarea class="form-control" id="de-just" rows="2">${esc(D.ed.just||'')}</textarea>
      <div class="td-peq">${pode.direta?'Salvar grava uma revisão nova com seu nome, a data e a hora.':'A proposta vai para quem decide aceitar ou recusar.'}</div>
      <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.cancelarEd()">Cancelar</button>
        <button class="btn btn-sm btn-primary" onclick="TdrDoc.salvarEd(this)">${tdIc('salvar')}${pode.direta?'Salvar (revisão nova)':'Enviar proposta'}</button></div></div>`;
    box.querySelectorAll('[data-p]').forEach(el=>el.addEventListener('input', somaEd));
  }
  // soma ao vivo do editor: produtos (R$ contra o valor do TDR, ou parcelas contra 100%) e pontos (contra a meta do modelo)
  function textoSoma(m, d){
    const num = x => +String(x||0).replace(',','.')||0, L = d.linhas||[];
    if (m.tipo==='tabela_produtos') return temPct(m)
      ? `Soma das parcelas: <strong>${esc(String(L.reduce((a,l)=>a+num(l.pct),0)))}%</strong> (precisa ser 100%)`
      : `Soma: <strong>${esc(brl(L.reduce((a,l)=>a+num(l.valor_brl),0)))}</strong> · valor do TDR: ${esc(brl(D.doc?.tdr?.valor_brl))}`;
    const meta = metaPontos(m);
    return `Soma: <strong>${esc(String(L.reduce((a,l)=>a+num(l.pontos),0)))}</strong> pontos ${meta!=null?`(precisa ser ${esc(String(meta))})`:'(informe a pontuação técnica máxima nos Dados da solicitação)'}`;
  }
  function somaEd(){
    const el = document.getElementById('de-soma'); if(!el || !D.ed) return;
    el.innerHTML = textoSoma(secModelo(D.ed.codigo), lerEd());
  }

  // ── Word: comparação do arquivo com a revisão de origem e com a vigente ──
  async function shaHex(buf){ const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join(''); }
  const normTxt = s => String(s||'').replace(/\r/g,'').split('\n').map(l=>l.replace(/\s+$/,'')).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  // forma canônica para comparar dados (o banco normaliza de verdade; aqui só evita proposta que não muda nada)
  function canon(v){
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === 'object'){ const o = {}; Object.keys(v).sort().forEach(k => { const c = canon(v[k]);
      if (c !== null && c !== '' && !(Array.isArray(c) && !c.length)) o[k] = c; }); return o; }
    if (typeof v === 'string'){ const s = v.trim().replace(/\r/g,''); return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',','.')) : s; }
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    return null;
  }
  const igualDados = (a, b) => JSON.stringify(canon(a||{})) === JSON.stringify(canon(b||{}));
  function montarPrevia(lido, arq, buf, sha){
    const revs = D.doc?.revisoes||[], vig = atual();
    const nb = parseInt(lido.meta.dima_revisao, 10);
    const base = revs.find(r => r.numero === nb) || vig;
    const avisos = [...lido.avisos];
    if (!revs.find(r => r.numero === nb)) avisos.push('O arquivo não diz de qual revisão saiu; ele foi comparado com a revisão vigente.');
    else if (base.numero !== vig.numero) avisos.push(`O arquivo saiu da revisão ${base.numero}; a vigente é a ${vig.numero}. Seções que mudaram nos dois lugares aparecem como conflito.`);
    if (lido.meta.dima_modelo && lido.meta.dima_modelo !== (D.doc?.modelo_info?.codigo||'provisorio'))
      avisos.push('O arquivo foi baixado em outro modelo do TDR; só as seções que existem no modelo atual foram lidas.');
    const sec = (rev, c) => (rev?.conteudo?.secoes||[]).find(s => s.codigo === c);
    const itens = []; let n = 0;
    Object.entries(lido.secoes).forEach(([cod, v]) => {
      const m = secModelo(cod), tipo = v.texto != null ? 'texto' : 'dados';
      const b = sec(base, cod), c = sec(vig, cod);
      if (tipo === 'texto'){
        const f = normTxt(v.texto), tb = normTxt(b?.texto), tc = normTxt(c?.texto);
        if (f === tb || f === tc) return;
        itens.push({ n: n++, codigo: cod, tipo, titulo: tituloSec(cod), antes: c?.texto || '', novo: f, conflito: tb !== tc });
      } else {
        const db_ = b?.dados, dc = c?.dados;
        if (igualDados(v.dados, db_) || igualDados(v.dados, dc)) return;
        itens.push({ n: n++, codigo: cod, tipo, titulo: tituloSec(cod), antes: textoDe(c), novoTxt: textoDe({dados: v.dados}), novo: v.dados, conflito: !igualDados(db_, dc), m });
      }
    });
    const faltam = (D.doc?.modelo||[]).filter(m => !['titulo','fixo','auto'].includes(m.tipo) && !(m.codigo in lido.secoes) && (vig?.conteudo?.secoes||[]).some(s=>s.codigo===m.codigo));
    if (faltam.length) avisos.push(`${faltam.length} seção(ões) não estão no arquivo e ficam como estão: ${faltam.slice(0,5).map(m=>tituloSec(m.codigo)).join('; ')}${faltam.length>5?'…':''}.`);
    return { nome: arq.name, tamanho: arq.size, buf, sha, base: base?.numero ?? null, itens, avisos, autores: lido.autores, comentarios: lido.comentarios };
  }
  function desenharPrevia(){
    const w = D.word, box = document.getElementById('dw-prev'); if (!w || !box) return;
    const pode = D.doc?.pode||{}, unesco = D.wordTipo === 'unesco';
    const destino = unesco ? 'As alterações viram propostas de origem "Retorno UNESCO" para a coordenação decidir.'
      : pode.direta ? 'Você elabora este TDR: as alterações viram uma revisão nova, direto.' : 'As alterações viram propostas para quem decide aceitar ou recusar.';
    box.innerHTML = `<div class="td-doc-cart td-dw">
      <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><strong class="td-lin" style="gap:6px">${tdIc('documento')}${esc(w.nome)}</strong>
        <span class="td-peq">feito sobre a revisão ${w.base ?? '—'} · SHA-256 ${curto(w.sha)}</span></div>
      <div class="td-peq">${esc(destino)} Nada é gravado até você confirmar.</div>
      ${w.avisos.length?`<ul class="td-doc-conf">${w.avisos.map(a=>`<li class="td-doc-al">${esc(a)}</li>`).join('')}</ul>`:''}
      <h4 class="td-doc-sec-tit">${w.itens.length ? `${w.itens.length} seção(ões) com alteração` : 'Nenhuma seção mudou em relação à plataforma'}</h4>
      ${w.itens.map(it => `<div class="td-doc-cart">
        <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><strong>${esc(it.titulo)}</strong>
          ${it.conflito?`<label class="td-lin td-doc-al" style="gap:6px"><input type="checkbox" id="dw-c-${it.n}"> Conflito: a seção também mudou na plataforma — incluir mesmo assim</label>`:''}</div>
        <div class="td-doc-diff">${diff(it.antes, it.tipo==='texto'?it.novo:it.novoTxt)}</div>
        ${it.tipo==='dados'&&it.m?`<details class="td-doc-det"><summary>Ver o quadro como ficaria</summary>${blocoDados(it.m, {dados:it.novo})}</details>`:''}
      </div>`).join('')}
      ${w.comentarios.length?`<label class="td-lin" style="gap:6px"><input type="checkbox" id="dw-coms" checked> Trazer ${w.comentarios.length} comentário(s) do Word para as seções</label>
        <ul class="td-doc-conf">${w.comentarios.slice(0,8).map(c=>`<li><strong>${esc(c.autor||'Sem autor')}</strong> em ${esc(c.secao?tituloSec(c.secao):'documento todo')}: ${esc(c.texto)}</li>`).join('')}${w.comentarios.length>8?`<li class="td-peq">e mais ${w.comentarios.length-8}…</li>`:''}</ul>`:''}
      ${w.autores.length?`<div class="td-peq">Autores das marcas de revisão no Word: ${esc(w.autores.join(', '))}</div>`:''}
      <label class="form-label" for="dw-just">De onde vem o arquivo e o que mudou (pelo menos 10 caracteres)</label>
      <textarea class="form-control" id="dw-just" rows="2">${unesco?'Retorno da UNESCO recebido em ':''}</textarea>
      <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.cancelarWord()">Cancelar</button>
        <button class="btn btn-sm btn-primary" onclick="TdrDoc.gravarWord(this)" ${!w.itens.length&&!w.comentarios.length?'disabled':''}>${tdIc('salvar')}Gravar</button></div>
      <div class="td-peq">${tdIc('cadeado')} O arquivo enviado fica guardado no TDR com o SHA-256, seu nome, a data e a hora.</div>
    </div>`;
    box.scrollIntoView({behavior:'smooth', block:'start'});
  }

  // texto de uma seção para comparar revisões (quadro e tabela viram linhas "chave: valor")
  function textoDe(s){
    if (!s) return '';
    if (s.texto != null) return s.texto;
    const lin = [];
    const anda = (v, p) => { if (v==null) return;
      if (Array.isArray(v)) v.forEach((x,i)=>anda(x, p+'['+(i+1)+']'));
      else if (typeof v==='object') Object.keys(v).sort().forEach(k=>anda(v[k], p?p+'.'+k:k));
      else lin.push(p+': '+v); };
    anda(s.dados||{}, '');
    return lin.join('\n');
  }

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

  // ── Leitura do documento anexado ao TDR (Fase 5: migração 20261214_tdr_07_leitura_documento + Edge Function ler-tdr-documento) ──
  // A IA propõe o texto de cada seção copiado do documento, com o trecho de onde tirou (conferido no servidor). Vêm marcadas só as
  // seções vazias ou com pendência cujo trecho foi achado; quadro de campos só completa os campos vazios; tabela cheia não é trocada sem marcar.
  const anexoLegivel = t => { const u = String(t?.arquivo_url||''); return !!u && !/drive\.google|docs\.google/.test(u) && /\.(docx|pdf)$/i.test(u.split('?')[0]); };
  const nada = v => v==null || v==='' || (Array.isArray(v) && !v.length);
  function secVazia(m, s){
    if (m.tipo==='texto') return !String(s?.texto||'').trim();
    const d = s?.dados || {};
    if (m.tipo==='campos') return !Object.entries(d).some(([k,v]) => !nada(v) && (m.esquema?.campos||[]).some(f=>f.chave===k && f.tipo!=='auto'));
    if (m.tipo==='tabela_lotes') return !(d.lotes||[]).length;
    if (m.tipo==='marcacoes') return !Object.values(d).some(v => v && v.aplicavel);
    return !(d.linhas||[]).length;
  }
  function avisosProdutos(m, d){
    const L = d?.linhas||[], av = []; if (!L.length) return av;
    if (temPct(m)){ const t = L.reduce((a,l)=>a+(+l.pct||0),0); if (Math.abs(t-100) > 0.01) av.push(`As parcelas somam ${t}%; precisam somar 100%.`); }
    else { const t = L.reduce((a,l)=>a+(+l.valor_brl||0),0), v = +D.doc?.tdr?.valor_brl || 0;
      if (v && Math.abs(t-v) > 0.009) av.push(`Os produtos somam ${brl(t)}; o valor do TDR é ${brl(v)}.`); }
    const pz = L.map(l=>l.prazo_dias).filter(x=>x!=null&&x!=='').map(Number);
    if (pz.some((x,i)=>i&&x<pz[i-1])) av.push('Os prazos de entrega não estão em ordem crescente.');
    return av;
  }
  function montarLeitura(){
    const l = D.leitura, vig = atual(), pendSec = new Set((D.doc?.conferencia||[]).map(c=>c.secao));
    const itens = [];
    (l?.resultado?.secoes||[]).forEach((x, n) => {
      const m = secModelo(x.codigo); if (!m) return;
      const s = (vig?.conteudo?.secoes||[]).find(y=>y.codigo===x.codigo);
      const vazia = secVazia(m, s), pend = pendSec.has(x.codigo);
      if (m.tipo !== 'texto' && !x.dados){ itens.push({ n, x, m, erro: x.erro_dados || 'formato inválido' }); return; }
      let novo, modo, avisos = [];
      if (m.tipo==='texto'){
        novo = String(x.texto||''); if (!novo.trim() || normTxt(novo)===normTxt(s?.texto)) return;
        modo = vazia ? 'preenche' : 'substitui';
      } else if (m.tipo==='campos'){
        const at = s?.dados || {}; novo = Object.assign({}, at); let add = 0;
        Object.entries(x.dados).forEach(([k,v]) => { if (!nada(v) && nada(at[k])){ novo[k] = v; add++; } });
        if (!add) return;
        modo = vazia ? 'preenche' : 'completa';
      } else {
        novo = x.dados; if (igualDados(novo, s?.dados)) return;
        modo = vazia ? 'preenche' : 'substitui';
        if (m.tipo==='tabela_produtos') avisos = avisosProdutos(m, novo);
      }
      itens.push({ n, x, m, s, novo, modo, vazia, pend, avisos, marcado: (vazia || pend || modo==='completa') && !!x.conferido });
    });
    return itens;
  }
  function desenharLeitura(){
    const l = D.leitura, box = document.getElementById('dl-prev'); if (!l || !box) return;
    const R = l.resultado || {}, pode = D.doc?.pode || {};
    const itens = D.leituraItens = montarLeitura();
    const achadas = new Set(itens.map(i=>i.x.codigo));
    const vig = atual(), pendSec = new Set((D.doc?.conferencia||[]).map(c=>c.secao));
    const faltam = (D.doc?.modelo||[]).filter(m => !['titulo','fixo','auto'].includes(m.tipo) && !achadas.has(m.codigo)
      && (pendSec.has(m.codigo) || secVazia(m, (vig?.conteudo?.secoes||[]).find(y=>y.codigo===m.codigo))));
    const destino = pode.direta ? 'Você elabora este TDR: o que marcar vira uma revisão nova, direto.' : 'O que marcar vira proposta para quem decide aceitar ou recusar.';
    const MODO = { preenche:'Seção vazia', completa:'Completa só os campos vazios', substitui:'Substitui o conteúdo atual' };
    const linhaConf = x => x.conferido
      ? `<span class="td-doc-ok td-lin" style="gap:4px">${tdIc('check')}Trecho achado no documento${x.parte?` (parte ${esc(String(x.parte))})`:''}${x.cobertura!=null?` · ${Math.round(x.cobertura*100)}% do texto está no documento`:''}</span>`
      : `<span class="td-doc-al td-lin" style="gap:4px">${tdIc('alerta')}Não conferido: o trecho citado não foi achado no documento. Confira antes de marcar.</span>`;
    const item = it => {
      if (it.erro) return `<div class="td-doc-cart"><strong>${esc(tituloSec(it.x.codigo))}</strong>
        <div class="td-doc-no">${tdIc('alerta')} A leitura achou esta seção, mas o conteúdo não passou na conferência do quadro: ${esc(it.erro)}. Preencha pelo botão da seção.</div></div>`;
      const rows = Math.min(16, Math.max(3, Math.ceil(String(it.novo).length / 110) + String(it.novo).split('\n').length));
      return `<div class="td-doc-cart">
        <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <label class="td-lin" style="gap:8px"><input type="checkbox" id="dl-c-${it.n}" ${it.marcado?'checked':''}> <strong>${esc(tituloSec(it.x.codigo))}</strong></label>
          <span class="td-lin" style="gap:6px;flex-wrap:wrap"><span class="td-doc-selo">${esc(MODO[it.modo])}</span>${it.pend?`<span class="td-doc-selo td-doc-al">${tdIc('alerta')}pendência</span>`:''}</span>
        </div>
        ${linhaConf(it.x)}
        ${it.m.tipo==='texto'
          ? `<label class="form-label" for="dl-t-${it.n}">Texto que vai para a seção (pode corrigir aqui)</label>
             <textarea class="form-control" id="dl-t-${it.n}" rows="${rows}">${esc(it.novo)}</textarea>
             ${!it.vazia?`<details class="td-doc-det"><summary>Ver a diferença para o texto atual</summary><div class="td-doc-diff">${diff(it.s?.texto||'', it.novo)}</div></details>`:''}`
          : `${blocoDados(it.m, {dados: it.novo})}
             ${it.modo==='substitui'?`<div class="td-peq">${tdIc('info')} Troca o quadro atual inteiro; o atual continua no histórico.</div>`:''}`}
        ${(it.avisos||[]).map(a=>`<div class="td-doc-al td-peq">${tdIc('alerta')} ${esc(a)}</div>`).join('')}
        <details class="td-doc-det"><summary>De onde veio</summary>
          <div class="td-doc-cita">“${esc(it.x.trecho||'')}”</div>
          ${it.x.observacao?`<div class="td-peq"><strong>Observação da leitura:</strong> ${esc(it.x.observacao)}</div>`:''}</details>
      </div>`;
    };
    const nMarc = itens.filter(i=>i.marcado).length;
    box.hidden = false;
    box.innerHTML = `<div class="td-doc-cart">
      <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><strong class="td-lin" style="gap:6px">${tdIc('robo')}Leitura de ${esc(l.arquivo_nome||'documento anexado')}</strong>
        <span class="td-peq">SHA-256 ${curto(l.arquivo_sha256)} · ${esc(String(R.partes_lidas ?? '—'))} parte(s) lida(s)${R.partes_total>R.partes_lidas?` de ${esc(String(R.partes_total))}`:''}</span></div>
      <div class="td-peq">${esc(destino)} Nada é gravado até você confirmar. A leitura é feita por IA: confira cada seção antes de marcar.</div>
      ${R.cortado?`<div class="td-doc-al td-peq">${tdIc('alerta')} O documento é longo: só o começo foi lido. Seções do fim podem ter ficado de fora.</div>`:''}
      ${R.observacoes?`<div class="td-peq"><strong>Observação geral da leitura:</strong> ${esc(R.observacoes)}</div>`:''}
      <h4 class="td-doc-sec-tit">${itens.length ? `${itens.length} seção(ões) achada(s) no documento · ${nMarc} marcada(s)` : 'O documento não trouxe nada novo para as seções'}</h4>
      ${itens.map(item).join('')}
      ${faltam.length?`<div class="td-peq"><strong>Vazias ou com pendência e não achadas no documento:</strong> ${faltam.map(m=>esc(tituloSec(m.codigo))).join('; ')}.</div>`:''}
      ${itens.some(i=>!i.erro)?`<label class="form-label" for="dl-just">O que foi completado e por quê (pelo menos 10 caracteres)</label>
      <textarea class="form-control" id="dl-just" rows="2">Seções completadas a partir do documento anexado ao TDR (${esc(l.arquivo_nome||'arquivo')}).</textarea>`:''}
      <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.descartarLeitura()">${itens.some(i=>!i.erro)?'Descartar':'Fechar'}</button>
        ${itens.some(i=>!i.erro)?`<button class="btn btn-sm btn-primary" onclick="TdrDoc.aplicarLeitura(this)">${tdIc('salvar')}${pode.direta?'Aplicar as marcadas':'Propor as marcadas'}</button>`:''}</div>
      <div class="td-peq">${tdIc('cadeado')} O documento lido fica registrado no TDR com o SHA-256, seu nome, a data e a hora.</div>
    </div>`;
    box.scrollIntoView({behavior:'smooth', block:'start'});
  }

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
      ${p.dados_depois && secModelo(p.secao) ? `<details class="td-doc-det"><summary>Ver o quadro antes e depois</summary>
        <div class="td-peq"><strong>Antes</strong></div>${blocoDados(secModelo(p.secao), {dados:p.dados_antes||{}})}
        <div class="td-peq" style="margin-top:8px"><strong>Proposto</strong></div>${blocoDados(secModelo(p.secao), {dados:p.dados_depois})}</details>` : ''}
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
      const ta = textoDe((A.conteudo.secoes||[]).find(s=>s.codigo===cod));
      const tb = textoDe((B.conteudo.secoes||[]).find(s=>s.codigo===cod));
      if(ta===tb){ iguais++; return; }
      h += `<div class="td-doc-cart"><strong>${esc(secModelo(cod)?tituloSec(cod):(tit||cod))}</strong><div class="td-doc-diff">${diff(ta, tb)}</div></div>`;
    });
    return (h || '<div class="td-peq">As duas revisões têm o mesmo texto.</div>') + (h&&iguais?`<div class="td-peq">${iguais} seção(ões) sem mudança.</div>`:'');
  }

  function aba(doc, t){
    D.doc = doc; D.tdrId = t.id; D.tdr = t;
    if(!doc) return `<div class="td-peq">Sem acesso ao documento deste TDR.</div>`;
    if(!doc.tem_documento) return `<div class="alert alert-info">${tdIc('info')}<div>Este TDR é anterior à ferramenta de construção do documento (ela vale para os TDRs em construção desde 29/11/2026). O histórico antigo continua na aba Versões.</div></div>`;
    const r = atual(), P = doc.propostas||[], pend = P.filter(p=>p.status==='pendente'), dec = P.filter(p=>p.status!=='pendente');
    const marcos = (doc.eventos||[]).filter(e=>e.tipo==='fase'&&e.detalhes?.marco);
    const pode = doc.pode||{};
    const oficial = !!doc.modelo_info?.oficial;
    const onde = oficial ? 'pelo botão de cada seção, aqui' : 'pela aba de campos';
    const comoEdita = pode.direta ? `Você edita o texto direto ${onde}: cada salvamento vira uma revisão nova com seu nome, a data e a hora.`
      : pode.propor ? `Você propõe alterações ${onde}; quem decide aceita ou recusa aqui.`
      : 'Nesta fase você não altera o texto.';
    const cabSec = (cod, tit, nivel, extra) => {
      const nC = (doc.comentarios||[]).filter(c=>c.secao===cod&&!c.pai_id&&!c.resolvido_em).length;
      return `<div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <h4 class="td-doc-sec-tit${nivel>1?' td-doc-n'+Math.min(nivel,3):''}">${esc(tit)}${extra||''}${nC?` <span class="td-doc-selo td-doc-al">${nC} comentário(s) aberto(s)</span>`:''}</h4>
          ${pode.comentar?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.abrirComentario('${esc(cod)}')">${tdIc('balao')}Comentar</button>`:''}
        </div>`;
    };
    const rodSec = cod => `<div id="ds-form-${esc(cod)}" hidden></div>${threads(cod)}`;
    let secoes;
    if (!oficial) {
      secoes = (r?.conteudo?.secoes||[]).map(s => `<section class="td-doc-sec" id="ds-${esc(s.codigo)}">
        ${cabSec(s.codigo, s.titulo||s.codigo, 1)}
        <div class="td-doc-txt">${s.texto?esc(s.texto):'<span class="td-peq">(em branco)</span>'}</div>
        ${rodSec(s.codigo)}</section>`).join('');
    } else {
      const pendSec = new Set((doc.conferencia||[]).map(c=>c.secao));
      const trTit = (TR_ANEXO[doc.modelo_info.codigo] || 'Anexo') + ' — Termo de Referência';
      let parteAnt = null;
      secoes = (doc.modelo||[]).map(m => {
        const s = (r?.conteudo?.secoes||[]).find(x=>x.codigo===m.codigo);
        let cab = '';
        if (m.parte !== parteAnt) { const pt = m.parte==='tr' ? trTit : PARTE[m.parte]; if (pt) cab = `<h3 class="td-doc-parte">${esc(pt)}</h3>`; parteAnt = m.parte; }
        const tit = (m.numero ? m.numero+' · ' : '') + m.titulo;
        if (m.tipo==='titulo') return cab + `<h4 class="td-doc-sec-tit td-doc-tit-grupo">${esc(tit)}</h4>`;
        if (m.tipo==='fixo') return cab + `<details class="td-doc-sec td-doc-fixo" id="ds-${esc(m.codigo)}"><summary><strong>${esc(tit)}</strong>
            <span class="td-peq">${tdIc('cadeado')} texto oficial, igual em todo TDR deste modelo</span></summary>
            <div class="td-doc-txt td-peq">${esc(m.texto_padrao||m.orientacao||'')}</div></details>`;
        if (m.tipo==='auto') return cab + `<section class="td-doc-sec" id="ds-${esc(m.codigo)}"><h4 class="td-doc-sec-tit${m.nivel>1?' td-doc-n2':''}">${esc(tit)}</h4>
            <div class="td-peq">${tdIc('info')} ${esc(m.orientacao||'Gerado automaticamente.')}</div></section>`;
        const sel = pendSec.has(m.codigo) ? ` <span class="td-doc-selo td-doc-al">${tdIc('alerta')}pendência</span>` : '';
        const acaoEd = pode.direta ? `<button class="btn btn-sm btn-secondary" onclick="TdrDoc.editar('${esc(m.codigo)}')">${tdIc('editar')}Editar</button>`
          : pode.propor ? `<button class="btn btn-sm btn-secondary" onclick="TdrDoc.editar('${esc(m.codigo)}')">${tdIc('editar')}Propor alteração</button>`
          : `<span class="td-peq">${tdIc('cadeado')} Nesta fase você não altera este quadro.</span>`;
        const acaoTx = pode.direta ? `<button class="btn btn-sm btn-secondary" onclick="TdrDoc.editarTexto('${esc(m.codigo)}')">${tdIc('editar')}Editar</button>`
          : pode.propor ? `<button class="btn btn-sm btn-secondary" onclick="TdrDoc.editarTexto('${esc(m.codigo)}')">${tdIc('editar')}Propor alteração</button>`
          : `<span class="td-peq">${tdIc('cadeado')} Nesta fase você não altera esta seção.</span>`;
        const corpo = m.tipo==='texto'
          ? `<div id="dv-${esc(m.codigo)}"><div class="td-doc-txt">${s?.texto?esc(s.texto):'<span class="td-peq">(em branco)</span>'}</div><div class="td-doc-acoes" style="margin-top:6px">${acaoTx}</div></div><div id="de-${esc(m.codigo)}" hidden></div>`
          : `<div id="dv-${esc(m.codigo)}">${blocoDados(m, s)}<div class="td-doc-acoes" style="margin-top:6px">${acaoEd}</div></div><div id="de-${esc(m.codigo)}" hidden></div>`;
        return cab + `<section class="td-doc-sec" id="ds-${esc(m.codigo)}">
          ${cabSec(m.codigo, tit, m.nivel, sel)}
          ${m.orientacao?`<div class="td-peq">${esc(m.orientacao)}</div>`:''}
          ${corpo}${rodSec(m.codigo)}</section>`;
      }).join('');
    }

    // passagem para o modelo oficial (só no provisório) e pendências do modelo
    const destinos = doc.modelos_destino||[];
    const blocoMigrar = !oficial && destinos.length ? `<div class="td-doc-cart" id="dmig">
        <div class="td-lin" style="justify-content:space-between;flex-wrap:wrap;gap:8px">
          <strong class="td-lin" style="gap:6px">${tdIc('info')}Modelo oficial disponível</strong>
          ${pode.migrar?`<button class="btn btn-sm btn-primary" onclick="TdrDoc.abrirMigrar()">Passar para o modelo oficial</button>`:''}
        </div>
        <div class="td-peq">Este TDR ainda usa os campos antigos. O modelo oficial ${destinos.map(x=>'<strong>'+esc(x.nome)+'</strong>').join(' ou ')}
          traz as seções numeradas, os quadros e os textos padrão da UNESCO.${pode.migrar?'':' Quem elabora o TDR ou a coordenação faz a passagem, na elaboração ou na avaliação interna.'}</div>
        <div id="dmig-form" hidden></div></div>` : '';
    const conf = doc.conferencia||[];
    const blocoConf = oficial ? (conf.length ? `<details class="td-doc-det" open><summary>${tdIc('alerta')} Pendências do modelo (${conf.length})</summary>
        <ul class="td-doc-conf">${conf.map(c=>`<li><a href="#ds-${esc(c.secao)}" onclick="document.getElementById('ds-${esc(c.secao)}')?.scrollIntoView({behavior:'smooth',block:'start'});return false">${esc(tituloSec(c.secao))}</a> — ${esc(c.msg)}</li>`).join('')}</ul>
        <div class="td-peq">Com pendência, o TDR não é submetido, não vai à UNESCO nem é aprovado.</div></details>`
      : `<div class="td-peq td-doc-ok">${tdIc('check')} Nenhuma pendência no modelo.</div>`) : '';
    const nrev = (doc.revisoes||[]).length;
    const opt = v => (doc.revisoes||[]).map(x=>`<option value="${x.numero}" ${x.numero===v?'selected':''}>Revisão ${x.numero}</option>`).join('');
    return `<div class="td-doc">
      <div class="td-doc-topo">
        <div><strong>Revisão ${r.numero}</strong> · SHA-256 ${curto(r.sha256)} · ${quem(r.autor)} · ${dt(r.criado_em)}</div>
        <div class="td-peq">Modelo: <strong>${esc(doc.modelo_info?.nome||'Modelo provisório')}</strong>${doc.modelo_info?.oficial?' · versão '+esc(String(doc.modelo_info.versao)):''}</div>
        <div class="td-doc-acoes">
          <button class="btn btn-sm btn-secondary" onclick="TdrDoc.baixarWord(this)">${tdIc('baixar')}Baixar Word</button>
          <button class="btn btn-sm btn-secondary" onclick="TdrDoc.relatorioA4()">${tdIc('documento')}Histórico (A4)</button>
          ${pode.direta||pode.propor?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.escolherWord('upload')">${tdIc('subir')}Enviar Word editado</button>`:''}
          ${pode.unesco?`<button class="btn btn-sm btn-secondary" onclick="TdrDoc.escolherWord('unesco')">${tdIc('subir')}Registrar retorno da UNESCO (Word)</button>`:''}
          ${oficial&&(pode.direta||pode.propor)&&anexoLegivel(t)?`<button class="btn btn-sm btn-secondary" id="dl-btn" onclick="TdrDoc.lerAnexo(this)" title="A IA lê o documento anexado ao TDR e propõe o texto das seções vazias ou com pendência">${tdIc('robo')}Ler o documento anexado</button>`:''}
          <input type="file" id="dw-arq" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onchange="TdrDoc.lerWord(this)">
        </div>
        <div id="dw-prev" hidden></div>
        <div id="dl-prev" hidden></div>
        ${marcos.length?`<div class="td-lin" style="flex-wrap:wrap;gap:6px">${marcos.slice(0,4).map(m=>`<span class="td-doc-selo">${tdIc('check')}${esc(FASE[m.detalhes.para]||m.detalhes.para)} · rev. ${m.revisao}</span>`).join('')}</div>`:''}
        <div class="td-peq">${tdIc('info')} ${esc(comoEdita)} Nada aqui se apaga: proposta recusada, comentário resolvido e arquivo antigo continuam no histórico.</div>
      </div>

      ${blocoMigrar}${blocoConf}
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
  const erroTxt = e => String(e?.message||e||'Erro').replace(/^(TDR_DOC|TDR_MODELO|TDR_LEITURA|DOCUMENTO_ALTERADO|PROPOSTAS_PENDENTES):\s*/,'');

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
    editar(cod){
      const m = secModelo(cod); if(!m) return;
      if (D.ed && D.ed.codigo !== cod) this.cancelarEd();
      const s = (atual()?.conteudo?.secoes||[]).find(x=>x.codigo===cod);
      const d = clone(s?.dados);
      if (['tabela_produtos','tabela_criterios','tabela_entregas','tabela_riscos'].includes(m.tipo) && !Array.isArray(d.linhas)) d.linhas = [];
      if (m.tipo==='tabela_lotes' && !Array.isArray(d.lotes)) d.lotes = [];
      D.ed = { codigo: cod, dados: d, just: '' };
      document.getElementById('dv-'+cod).hidden = true;
      document.getElementById('de-'+cod).hidden = false;
      desenharEd();
      document.querySelector(`#de-${CSS.escape(cod)} [data-p]`)?.focus();
    },
    edOp(op, p){
      if(!D.ed) return;
      lerEd(); D.ed.just = document.getElementById('de-just')?.value || '';
      const d = D.ed.dados;
      if (op==='mais'){
        let arr = pega(d, p); if(!Array.isArray(arr)){ arr = []; poe(d, p, arr); }
        const m = secModelo(D.ed.codigo);
        arr.push(/faixas$/.test(p) ? {pct:'',pontos:'',rotulo:''} : p==='lotes' ? {nome:'',itens:[{}]}
          : m.tipo==='tabela_criterios' && p==='linhas' ? {tipo:'desejavel',faixas:[]} : {});
      } else {
        const ks = p.split('.'), i = +ks.pop(), arr = pega(d, ks.join('.'));
        if (!Array.isArray(arr)) return;
        if (op==='tirar') arr.splice(i, 1);
        if (op==='subir' && i>0) [arr[i-1], arr[i]] = [arr[i], arr[i-1]];
        if (op==='descer' && i<arr.length-1) [arr[i+1], arr[i]] = [arr[i], arr[i+1]];
      }
      desenharEd();
    },
    // seção de texto do modelo oficial: editor próprio, grava por fn_tdr_doc_salvar (revisão nova ou proposta)
    editarTexto(cod){
      const m = secModelo(cod); if(!m) return;
      if (D.ed) this.cancelarEd();
      const s = (atual()?.conteudo?.secoes||[]).find(x=>x.codigo===cod);
      const box = document.getElementById('de-'+cod), dv = document.getElementById('dv-'+cod); if(!box||!dv) return;
      const pode = D.doc?.pode||{};
      D.ed = { codigo: cod, texto: true };
      box.innerHTML = `<div class="td-doc-form td-ed">
        <label class="form-label" for="de-txt">Texto da seção</label>
        <textarea class="form-control" id="de-txt" rows="10">${esc(s?.texto||'')}</textarea>
        <label class="form-label" for="de-just">${pode.direta?'O que mudou e por quê':'Justificativa da proposta'} (pelo menos 10 caracteres)</label>
        <textarea class="form-control" id="de-just" rows="2"></textarea>
        <div class="td-peq">${pode.direta?'Salvar grava uma revisão nova com seu nome, a data e a hora.':'A proposta vai para quem decide aceitar ou recusar.'}</div>
        <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.cancelarEd()">Cancelar</button>
          <button class="btn btn-sm btn-primary" onclick="TdrDoc.salvarTexto(this)">${tdIc('salvar')}${pode.direta?'Salvar (revisão nova)':'Enviar proposta'}</button></div></div>`;
      dv.hidden = true; box.hidden = false;
      document.getElementById('de-txt')?.focus();
    },
    async salvarTexto(btn){
      if(!D.ed?.texto) return;
      const cod = D.ed.codigo, texto = document.getElementById('de-txt')?.value ?? '', just = (document.getElementById('de-just')?.value||'').trim();
      if (just.length<10){ toast('Escreva o que mudou e por quê (pelo menos 10 caracteres).','error'); document.getElementById('de-just')?.focus(); return; }
      if (btn) btn.disabled = true;
      const { data, error } = await db.rpc('fn_tdr_doc_salvar', { p_tdr:D.tdrId, p_textos:{ [cod]: texto }, p_justificativa:just, p_base:atual()?.numero ?? null });
      if (error){ if(btn) btn.disabled=false; toast(erroTxt(error),'error'); return; }
      if (data?.nada){ toast('Nada mudou nesta seção.','info'); this.cancelarEd(); return; }
      D.ed = null;
      await recarregar(data?.direta ? `Seção salva. Revisão ${data.revisao} gravada.` : 'Proposta enviada para decisão.');
    },
    cancelarEd(){
      if(!D.ed) return;
      const c = D.ed.codigo; D.ed = null;
      const de = document.getElementById('de-'+c), dv = document.getElementById('dv-'+c);
      if (de){ de.hidden = true; de.innerHTML = ''; } if (dv) dv.hidden = false;
    },
    async salvarEd(btn){
      if(!D.ed) return;
      const dados = lerEd(), just = (document.getElementById('de-just')?.value||'').trim();
      if (just.length<10){ toast('Escreva o que mudou e por quê (pelo menos 10 caracteres).','error'); document.getElementById('de-just')?.focus(); return; }
      if (btn) btn.disabled = true;
      const { data, error } = await db.rpc('fn_tdr_doc_salvar_dados', { p_tdr:D.tdrId, p_secao:D.ed.codigo, p_dados:dados,
        p_justificativa:just, p_base:atual()?.numero ?? null });
      if (error){ if(btn) btn.disabled=false; toast(erroTxt(error),'error'); return; }
      if (data?.nada){ toast('Nada mudou neste quadro.','info'); this.cancelarEd(); return; }
      D.ed = null;
      await recarregar(data?.direta ? `Quadro salvo. Revisão ${data.revisao} gravada.` : 'Proposta enviada para decisão.');
    },
    // ── Relatório A4 "Histórico do documento" (FolhaA4, padrão único; só o que a aba já leu do banco) ──
    relatorioA4(){
      const doc = D.doc; if (!doc?.tem_documento || !window.FolhaA4) { toast('Relatório indisponível.','error'); return; }
      const w = FolhaA4.janela(); if (!w) return;   // antes de qualquer await
      const r = atual(), P = doc.propostas||[], C = doc.comentarios||[], A = doc.arquivos||[], R = doc.revisoes||[], E = doc.eventos||[];
      const cont = st => P.filter(p => p.status === st).length;
      const mono = h => h ? `<span class="mono">${esc(h)}</span>` : '—';
      const det = (n, pares) => { const itens = pares.filter(([,v]) => v != null && String(v).trim() !== '');
        return itens.length ? `<tr class="rep-det"><td colspan="${n}">${itens.map(([l, v, html]) => `<div><span class="rep-det-lbl">${esc(l)}</span>${html ? v : esc(v)}</div>`).join('')}</td></tr>` : ''; };
      const secao = (tit, cab, linhas, vazio) => `<div class="rep-secao"><div class="rep-secao-titulo">${esc(tit)}</div>${linhas.length
        ? `<table class="rep-tbl"><thead><tr>${cab.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>${linhas.join('')}</table>` : `<p class="rep-sm">${esc(vazio)}</p>`}</div>`;
      const autorP = p => p.origem === 'agente_ia' ? `Agente IA (acionado por ${p.autor || '—'})` : (p.autor || 'Sistema') + (p.autor_externo ? ` · no arquivo: ${p.autor_externo}` : '');
      const corpo = `
        <div class="rep-stats rep-stats-4">
          <div class="rep-stat"><div class="rep-stat-lbl">Revisões</div><div class="rep-stat-val">${R.length}</div><div class="rep-stat-sub">vigente: ${r?.numero ?? '—'}</div></div>
          <div class="rep-stat"><div class="rep-stat-lbl">Propostas</div><div class="rep-stat-val">${P.length}</div><div class="rep-stat-sub">${cont('aceita')} aceitas · ${cont('recusada')} recusadas · ${cont('pendente')} pendentes</div></div>
          <div class="rep-stat"><div class="rep-stat-lbl">Comentários</div><div class="rep-stat-val">${C.length}</div><div class="rep-stat-sub">${C.filter(c => !c.pai_id && !c.resolvido_em).length} em aberto</div></div>
          <div class="rep-stat"><div class="rep-stat-lbl">Arquivos</div><div class="rep-stat-val">${A.length}</div><div class="rep-stat-sub">baixados, enviados e do TDR</div></div>
        </div>
        <div class="rep-secao"><div class="rep-secao-titulo">Documento</div><table class="rep-tbl"><tbody>
          <tr><td class="c-min">TDR</td><td>${esc(doc.tdr?.numero || '')} · ${esc(doc.tdr?.tipo || '')}</td></tr>
          <tr><td class="c-min">Modelo</td><td>${esc(doc.modelo_info?.nome || 'Modelo provisório')}${doc.modelo_info?.oficial ? ' · versão ' + esc(String(doc.modelo_info.versao)) : ''}</td></tr>
          <tr><td class="c-min">Revisão vigente</td><td>${r ? `${r.numero} · ${esc(r.autor || 'Sistema (carga inicial)')} · ${esc(dt(r.criado_em))}` : '—'}</td></tr>
          <tr><td class="c-min">SHA-256</td><td>${mono(r?.sha256)}</td></tr>
        </tbody></table>
        <p class="rep-sm">Tudo abaixo foi gravado pelo banco com o usuário do login e a hora do servidor (Acre). Revisões, eventos e arquivos não se alteram; propostas e comentários só mudam de situação.</p></div>
        ${secao('Revisões do texto', ['Nº','Data e hora','Quem','Origem','Fase'], [...R].reverse().map(x => `<tbody class="rep-grupo"><tr class="rep-mae">
          <td class="mono">${x.numero}</td><td class="mono">${esc(dt(x.criado_em))}</td><td>${esc(x.autor || 'Sistema (carga inicial)')}</td>
          <td>${esc(({inicial:'Inicial',proposta:'Proposta aceita',edicao_direta:'Edição direta',importacao:'Importação',unesco:'Retorno UNESCO'})[x.origem] || x.origem)}</td><td>${esc(FASE[x.fase] || x.fase || '')}</td></tr>
          ${det(5, [['Resumo', x.resumo], ['SHA-256', mono(x.sha256), true]])}</tbody>`), 'Sem revisões.')}
        ${secao('Propostas de alteração', ['Código','Seção','Origem','Autor','Proposta em','Situação','Decidida por','Decidida em'], [...P].reverse().map(p => `<tbody class="rep-grupo"><tr class="rep-mae">
          <td class="mono">${esc(p.codigo)}</td><td>${esc(tituloSec(p.secao))}</td><td>${esc(ORIGEM[p.origem] || p.origem)}</td><td>${esc(autorP(p))}</td>
          <td class="mono">${esc(dt(p.criado_em))}</td><td>${esc(STATUS[p.status] || p.status)}</td><td>${esc(p.decisor || (p.status === 'pendente' ? '—' : ''))}</td>
          <td class="mono">${p.decidido_em ? esc(dt(p.decidido_em)) : '—'}</td></tr>
          ${det(8, [['Justificativa', p.justificativa], ['Decisão', p.motivo_decisao], ['Texto anterior', p.antes], ['Texto proposto', p.depois], ['Gerou a revisão', p.revisao_gerada]])}</tbody>`), 'Nenhuma proposta.')}
        ${secao('Comentários', ['Seção','Autor','Data e hora','Situação'], C.map(c => `<tbody class="rep-grupo"><tr class="rep-mae">
          <td>${esc(c.secao ? tituloSec(c.secao) : 'Documento todo')}${c.pai_id ? ' · resposta' : ''}</td><td>${esc(c.autor || '')}</td><td class="mono">${esc(dt(c.criado_em))}</td>
          <td>${c.pai_id ? '—' : c.resolvido_em ? esc(`Resolvido por ${c.resolvido_por || '—'} em ${dt(c.resolvido_em)}`) : 'Em aberto'}</td></tr>
          ${det(4, [['Trecho', c.trecho], ['Comentário', c.texto]])}</tbody>`), 'Nenhum comentário.')}
        ${secao('Arquivos', ['Tipo','Nome','Revisão','Quem','Data e hora'], A.map(a => `<tbody class="rep-grupo"><tr class="rep-mae">
          <td>${esc(ARQ[a.tipo] || a.tipo)}</td><td>${esc(a.nome || a.caminho || '')}</td><td class="mono">${a.revisao ?? '—'}</td><td>${esc(a.autor || 'Sistema')}</td><td class="mono">${esc(dt(a.criado_em))}</td></tr>
          ${det(5, [['SHA-256', a.sha256 ? mono(a.sha256) : null, true], ['ETag', a.etag ? String(a.etag).replace(/"/g, '') : null], ['Observação', a.observacao]])}</tbody>`), 'Nenhum arquivo registrado.')}
        ${secao('Histórico do documento', ['Data e hora','Quem','O que aconteceu'], [...E].reverse().map(e => `<tbody><tr>
          <td class="mono">${esc(dt(e.criado_em))}</td><td>${esc(e.usuario || 'Sistema')}</td><td>${evTexto(e)}</td></tr></tbody>`), 'Sem eventos.')}`;
      FolhaA4.escrever(w, { titulo: `Histórico do documento — TDR ${doc.tdr?.numero || ''}`, selo: 'TDR', tema: 'tdrs', corpo, paisagem: true,
        nomeArquivo: `Historico_TDR_${doc.tdr?.numero || ''}` });
    },
    // ── Word: baixar, ler o editado, prévia, gravar (js/tdr-docx.js + fn_tdr_doc_importar) ──
    async baixarWord(btn){
      if (!window.TdrDocx){ toast('O módulo do Word não carregou.','error'); return; }
      if (btn) btn.disabled = true;
      try {
        const doc = Object.assign({}, D.doc, { tdr_id: D.tdrId });
        const blob = await TdrDocx.gerar(doc);
        const nome = `TDR-${String(D.doc?.tdr?.numero||'').replace(/[^\w.-]+/g,'_')}-rev${atual()?.numero ?? ''}.docx`;
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
        const sha = await shaHex(await blob.arrayBuffer());
        const { error } = await db.rpc('fn_tdr_doc_arquivo', { p_tdr:D.tdrId, p_tipo:'download', p_caminho:'gerado:'+nome, p_nome:nome,
          p_sha256:sha, p_tamanho:blob.size, p_obs:'Gerado na plataforma (o arquivo baixado não é guardado).' });
        if (error) toast('Word baixado, mas o download não foi registrado: ' + erroTxt(error), 'warning');
        else toast('Word baixado. Edite dentro das caixas de cada seção e envie de volta por "Enviar Word editado".', 'success');
      } catch (e) { toast('Não foi possível gerar o Word: ' + (e?.message||e), 'error'); }
      finally { if (btn) btn.disabled = false; }
    },
    escolherWord(tipo){
      D.wordTipo = tipo;
      const inp = document.getElementById('dw-arq'); if (!inp) return;
      inp.value = ''; inp.click();
    },
    async lerWord(inp){
      const arq = inp.files?.[0]; if (!arq) return;
      const box = document.getElementById('dw-prev'); if (!box) return;
      box.hidden = false; box.innerHTML = `<div class="td-doc-cart"><span class="td-peq">Lendo o arquivo…</span></div>`;
      try {
        if (arq.size > 20 * 1024 * 1024) throw new Error('arquivo maior que 20 MB.');
        const buf = await arq.arrayBuffer();
        const lido = await TdrDocx.ler(buf, D.doc);
        if (lido.meta.dima_tdr_id && lido.meta.dima_tdr_id !== D.tdrId)
          throw new Error(`este Word é de outro TDR (${lido.meta.dima_numero || 'sem número'}). Baixe o Word deste TDR e edite esse arquivo.`);
        if (!lido.controles)
          throw new Error('o arquivo não tem as caixas de seção da plataforma. Use "Baixar Word", edite o arquivo baixado e envie esse arquivo.');
        D.word = montarPrevia(lido, arq, buf, await shaHex(buf));
        desenharPrevia();
      } catch (e) {
        box.innerHTML = `<div class="td-doc-cart"><div class="td-doc-no">${tdIc('alerta')} Não foi possível usar o arquivo: ${esc(e?.message||String(e))}</div>
          <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.cancelarWord()">Fechar</button></div></div>`;
      }
    },
    cancelarWord(){ D.word = null; const box = document.getElementById('dw-prev'); if (box){ box.hidden = true; box.innerHTML = ''; } },
    async gravarWord(btn){
      const w = D.word; if (!w) return;
      const just = (document.getElementById('dw-just')?.value||'').trim();
      if (just.length < 10){ toast('Escreva de onde vem o arquivo e o que mudou (pelo menos 10 caracteres).','error'); return; }
      const textos = {}, dados = {};
      w.itens.forEach(it => { const marcado = !it.conflito || document.getElementById('dw-c-'+it.n)?.checked;
        if (!marcado) return; if (it.tipo === 'texto') textos[it.codigo] = it.novo; else dados[it.codigo] = it.novo; });
      const coms = document.getElementById('dw-coms')?.checked === false ? [] : w.comentarios;
      if (!Object.keys(textos).length && !Object.keys(dados).length && !coms.length){ toast('Nada para gravar.','info'); return; }
      if (btn) btn.disabled = true;
      try {
        const caminho = `tdr-${D.tdrId}/doc/${crypto.randomUUID()}.docx`;
        const { error: eUp } = await db.storage.from('tdrs-arquivos').upload(caminho, new Blob([w.buf]),
          { upsert:false, contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
        if (eUp) throw eUp;
        const { data, error } = await db.rpc('fn_tdr_doc_importar', { p_tdr:D.tdrId, p_tipo:D.wordTipo==='unesco'?'unesco':'upload',
          p_caminho:caminho, p_nome:w.nome, p_sha256:w.sha, p_tamanho:w.tamanho, p_base:w.base, p_textos:textos, p_dados:dados,
          p_comentarios:coms, p_autores:w.autores.join(', ') || null, p_justificativa:just });
        if (error) throw error;
        D.word = null;
        const n = (data?.propostas||[]).length;
        await recarregar(data?.direta ? `Word gravado: revisão ${data.revisao} com ${n} alteração(ões)${data.comentarios?` e ${data.comentarios} comentário(s)`:''}.`
          : `${n} proposta(s)${data?.comentarios?` e ${data.comentarios} comentário(s)`:''} gravadas a partir do Word.`);
      } catch (e) { if (btn) btn.disabled = false; toast(erroTxt(e), 'error'); }
    },
    abrirMigrar(){
      const box = document.getElementById('dmig-form'); if(!box) return;
      const ds = D.doc?.modelos_destino||[];
      box.hidden = false;
      box.innerHTML = `<div class="td-doc-form">
        <label class="form-label" for="dmig-mod">Modelo</label>
        <select class="form-control" id="dmig-mod" onchange="TdrDoc.previaMigrar()">${ds.map(x=>`<option value="${esc(x.codigo)}">${esc(x.nome)} (versão ${esc(String(x.versao))})</option>`).join('')}</select>
        <div class="td-peq" id="dmig-desc"></div>
        <div class="td-peq"><strong>Para onde vai o texto que o TDR já tem:</strong></div>
        <ul class="td-doc-conf" id="dmig-prev"></ul>
        <div class="td-peq">As demais seções começam com o texto padrão do modelo ou em branco. Nada se perde: a revisão atual continua no histórico.</div>
        <label class="form-label" for="dmig-just">Por que passar agora (pelo menos 10 caracteres)</label>
        <textarea class="form-control" id="dmig-just" rows="2">Adequação ao modelo oficial da UNESCO.</textarea>
        ${anexoLegivel(D.tdr)?`<label class="td-lin" style="gap:8px"><input type="checkbox" id="dmig-ler" checked> Em seguida, ler o documento anexado (${esc(D.tdr?.arquivo_nome||'arquivo do TDR')}) e propor o texto das seções que ficarem vazias</label>
          <div class="td-peq">A leitura é feita por IA e só propõe: você confere cada seção antes de gravar.</div>`:''}
        <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="document.getElementById('dmig-form').hidden=true">Cancelar</button>
        <button class="btn btn-sm btn-primary" onclick="TdrDoc.migrar(this)">Passar e gravar a revisão</button></div></div>`;
      this.previaMigrar();
      document.getElementById('dmig-mod').focus();
    },
    previaMigrar(){
      const cod = document.getElementById('dmig-mod')?.value; if(!cod) return;
      const m = (D.doc?.modelos_destino||[]).find(x=>x.codigo===cod), map = DESTINO[cod]||{};
      const secs = (atual()?.conteudo?.secoes||[]).filter(s=>(s.texto||'').trim());
      document.getElementById('dmig-desc').textContent = m?.descricao || '';
      document.getElementById('dmig-prev').innerHTML = secs.map(s=>`<li><strong>${esc(s.titulo||s.codigo)}</strong> → ${esc(map[s.codigo]||map._sobra||'?')}</li>`).join('')
        || '<li class="td-peq">O TDR ainda não tem texto.</li>';
    },
    async migrar(btn){
      const cod = document.getElementById('dmig-mod')?.value, just = (document.getElementById('dmig-just')?.value||'').trim();
      if(just.length<10){ toast('Escreva por que o TDR passa para o modelo (pelo menos 10 caracteres).','error'); return; }
      if(btn) btn.disabled = true;
      const { data, error } = await db.rpc('fn_tdr_doc_migrar', { p_tdr:D.tdrId, p_modelo:cod, p_justificativa:just, p_base:atual()?.numero ?? null });
      if(error){ if(btn) btn.disabled=false; toast(erroTxt(error),'error'); return; }
      const ler = document.getElementById('dmig-ler')?.checked;
      await recarregar(`TDR no modelo oficial. Revisão ${data?.revisao} gravada.${data?.sobra?' O texto sem lugar no modelo ficou em uma seção, marcado para revisar.':''}`);
      if (ler) this.lerAnexo(document.getElementById('dl-btn'));
    },
    // ── leitura do documento anexado (Fase 5) ──
    async lerAnexo(btn){
      const box = document.getElementById('dl-prev'); if (!box) return;
      if (btn) btn.disabled = true;
      box.hidden = false;
      box.innerHTML = `<div class="td-doc-cart"><span class="td-lin" style="gap:6px">${tdIc('robo')}<strong>Lendo o documento anexado…</strong> <span class="td-peq" id="dl-tempo"></span></span>
        <div class="td-peq">A IA procura no documento o conteúdo de cada seção do modelo. Costuma levar de 1 a 3 minutos; pode continuar usando a página.</div></div>`;
      box.scrollIntoView({behavior:'smooth', block:'start'});
      try {
        const { data, error } = await db.rpc('fn_tdr_doc_leitura_criar', { p_tdr: D.tdrId });
        if (error) throw error;
        const id = data.id; D.leitura = { id };
        const { data: { session } } = await db.auth.getSession();
        const res = await fetch(SUPABASE_URL + '/functions/v1/ler-tdr-documento', { method:'POST',
          headers: { 'Content-Type':'application/json', 'Authorization':'Bearer ' + (session?.access_token || ''), 'apikey': SUPABASE_ANON_KEY },
          body: JSON.stringify({ leitura_id: id }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(j.erro || 'A leitura não começou.');
        const ini = Date.now();
        for (;;) {
          await new Promise(r => setTimeout(r, 3000));
          if (D.leitura?.id !== id || !document.getElementById('dl-prev')) return;   // trocou de TDR, descartou ou fechou
          const { data: l, error: eL } = await db.rpc('fn_tdr_doc_leitura', { p_id: id });
          if (eL) throw eL;
          if (l.situacao === 'pronta'){ D.leitura = l; desenharLeitura(); return; }
          if (l.situacao === 'erro') throw new Error(l.erro || 'A leitura falhou.');
          if (l.situacao !== 'processando') return;
          if (Date.now() - ini > 6 * 60 * 1000) throw new Error('A leitura demorou demais. Tente de novo em alguns minutos.');
          const tp = document.getElementById('dl-tempo'); if (tp) tp.textContent = Math.round((Date.now() - ini) / 1000) + ' s';
        }
      } catch (e) {
        const b = document.getElementById('dl-prev');
        if (b) b.innerHTML = `<div class="td-doc-cart"><div class="td-doc-no">${tdIc('alerta')} Não foi possível ler o documento: ${esc(erroTxt(e))}</div>
          <div class="td-doc-acoes"><button class="btn btn-sm btn-secondary" onclick="TdrDoc.fecharLeitura()">Fechar</button></div></div>`;
      } finally { const b2 = document.getElementById('dl-btn'); if (b2) b2.disabled = false; }
    },
    fecharLeitura(){ D.leitura = null; D.leituraItens = null; const b = document.getElementById('dl-prev'); if (b){ b.hidden = true; b.innerHTML = ''; } },
    async descartarLeitura(){
      const id = D.leitura?.id;
      this.fecharLeitura();
      if (id) await db.rpc('fn_tdr_doc_leitura_descartar', { p_id: id });
    },
    async aplicarLeitura(btn){
      const l = D.leitura, itens = D.leituraItens || []; if (!l) return;
      const just = (document.getElementById('dl-just')?.value || '').trim();
      if (just.length < 10){ toast('Escreva o que foi completado e por quê (pelo menos 10 caracteres).','error'); return; }
      const textos = {}, dados = {};
      itens.forEach(it => {
        if (it.erro || !document.getElementById('dl-c-'+it.n)?.checked) return;
        if (it.m.tipo === 'texto'){ const v = document.getElementById('dl-t-'+it.n)?.value ?? it.novo; if (v.trim()) textos[it.x.codigo] = v; }
        else dados[it.x.codigo] = it.novo;
      });
      if (!Object.keys(textos).length && !Object.keys(dados).length){ toast('Marque pelo menos uma seção.','info'); return; }
      if (btn) btn.disabled = true;
      const { data, error } = await db.rpc('fn_tdr_doc_aplicar_leitura', { p_leitura: l.id, p_textos: textos, p_dados: dados,
        p_justificativa: just, p_base: atual()?.numero ?? null });
      if (error){ if (btn) btn.disabled = false; toast(erroTxt(error), 'error'); return; }
      D.leitura = null; D.leituraItens = null;
      const n = (data?.propostas||[]).length;
      await recarregar(data?.nada ? 'Nada mudou: as seções marcadas já tinham esse conteúdo.'
        : data?.direta ? `Revisão ${data.revisao} gravada com ${n} seção(ões) tirada(s) do documento.` : `${n} proposta(s) enviada(s) para decisão.`);
    },
    erroTxt,
  };
})();
