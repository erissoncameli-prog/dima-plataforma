/* ── TDR · ida e volta do Word (Fase 3 de docs/tdr/plano-construcao.md §4; migração 20261129_tdr_05_word) ──
   Gera e lê .docx NO NAVEGADOR (o arquivo não passa por servidor de terceiros), com JSZip 3.10.1 carregado no 1º uso.
   · Gerar: revisão vigente na ordem do modelo; cada seção editável fica num controle de conteúdo do Word com a etiqueta
     "dima:<código>" (texto = parágrafos; quadro/tabela = tabela do Word montada pelo esquema). Textos oficiais e
     automáticos ficam fora dos controles (não são lidos de volta). Propriedades do arquivo: dima_tdr_id, dima_revisao,
     dima_sha256, dima_modelo, dima_numero. As propostas pendentes saem num anexo, só para leitura.
   · Ler: separa por etiqueta; texto com o controle de alterações do Word = versão com as marcas aceitas (w:ins entra,
     w:del sai); autores das marcas e comentários do Word são devolvidos para a importação.
   Mudou o formato de uma tabela aqui ⇒ mudar o leitor junto (as duas pontas estão neste arquivo). */
(function(){
  'use strict';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const ETQ = 'dima:';
  let carregando = null;

  function zipPronto(){
    if (window.JSZip) return Promise.resolve();
    if (carregando) return carregando;
    carregando = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
      s.onload = () => ok(); s.onerror = () => { carregando = null; erro(new Error('Não foi possível carregar o leitor de Word (verifique a internet).')); };
      document.head.appendChild(s);
    });
    return carregando;
  }

  // ── gerar ──────────────────────────────────────────────────────────────
  const xe = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const num = v => v == null || v === '' ? '' : String(v).replace('.', ',');
  function run(txt, o = {}){
    const rp = (o.b?'<w:b/>':'') + (o.i?'<w:i/>':'') + (o.cor?`<w:color w:val="${o.cor}"/>`:'') + (o.sz?`<w:sz w:val="${o.sz}"/>`:'');
    return String(txt ?? '').split('\t').map((pedaco, k) => (k ? '<w:r><w:tab/></w:r>' : '')
      + `<w:r>${rp?`<w:rPr>${rp}</w:rPr>`:''}<w:t xml:space="preserve">${xe(pedaco)}</w:t></w:r>`).join('');
  }
  const par = (txt, o = {}) => `<w:p>${o.estilo?`<w:pPr><w:pStyle w:val="${o.estilo}"/></w:pPr>`:''}${txt === '' || txt == null ? '' : run(txt, o)}</w:p>`;
  const pars = (txt, o) => { const L = String(txt ?? '').replace(/\r/g,'').split('\n'); return L.map(l => par(l, o)).join(''); };
  let idSdt = 1;
  const sdt = (codigo, alias, corpo) => `<w:sdt><w:sdtPr><w:alias w:val="${xe(alias)}"/><w:tag w:val="${ETQ}${xe(codigo)}"/><w:id w:val="${idSdt++}"/></w:sdtPr><w:sdtContent>${corpo || par('')}</w:sdtContent></w:sdt>`;
  const celula = linhas => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${(linhas.length ? linhas : ['']).map(l => par(l)).join('')}</w:tc>`;
  function tabela(cab, linhas){
    const n = cab.length, larg = Math.floor(9000 / n);
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TabelaDima"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr>`
      + `<w:tblGrid>${cab.map(() => `<w:gridCol w:w="${larg}"/>`).join('')}</w:tblGrid>`
      + `<w:tr><w:trPr><w:tblHeader/></w:trPr>${cab.map(c => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/><w:shd w:val="clear" w:color="auto" w:fill="EDEFEE"/></w:tcPr>${par(c, {b:true})}</w:tc>`).join('')}</w:tr>`
      + (linhas.length ? linhas : [cab.map(() => [''])]).map(l => `<w:tr>${l.map(celula).join('')}</w:tr>`).join('')
      + '</w:tbl>';
  }
  const TIPO_CRIT = { obrigatorio: 'Obrigatório', desejavel: 'Desejável' };
  const colsLinhas = m => [...(m.tipo === 'tabela_criterios' ? [{chave:'tipo', rotulo:'Critério (Obrigatório/Desejável)', tipo:'tipo_crit'}] : []), ...((m.esquema||{}).colunas||[])];
  function celValor(c, v){
    if (c.tipo === 'lista' && !c.opcoes) return Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []);
    if (c.tipo === 'faixas') return (v||[]).map(f => `${num(f.pontos)} pts | ${num(f.pct)}% | ${f.rotulo || ''}`);
    if (c.tipo === 'tipo_crit') return [TIPO_CRIT[v] || ''];
    if (['numero','dinheiro','percentual','percentual_na'].includes(c.tipo)) return [num(v)];
    return String(v ?? '').split('\n');
  }
  function dadosWord(m, d, valorTdr){
    const e = m.esquema || {};
    d = d || {};
    switch (m.tipo){
      case 'campos':
        return tabela(['Campo', 'Valor'], (e.campos||[]).map(f => {
          if (f.tipo === 'auto') return [[f.rotulo + ' (automático)'], [f.regra === 'valor_tdr' && valorTdr != null ? 'R$ ' + num(valorTdr) : 'Preenchido pela plataforma']];
          const v = d[f.chave];
          return [[f.rotulo + (f.obrigatorio ? ' *' : '')], [f.tipo === 'simnao' ? (v === true ? 'Sim' : v === false ? 'Não' : '') : celValor(f, v).join('\n')]];
        }));
      case 'tabela_produtos': case 'tabela_criterios': case 'tabela_entregas': case 'tabela_riscos': {
        const cols = colsLinhas(m);
        return ('intro' in d ? pars(d.intro) : '')
          + tabela(cols.map(c => c.rotulo || c.chave), (d.linhas||[]).map(l => cols.map(c => celValor(c, l[c.chave]))))
          + ('observacoes' in d ? pars(d.observacoes) : '');
      }
      case 'tabela_lotes':
        return (d.lotes && d.lotes.length ? d.lotes : [{nome:'', itens:[]}]).map(lo => par('Lote: ' + (lo.nome || ''), {b:true})
          + tabela((e.colunas||[]).map(c => c.rotulo), (lo.itens||[]).map(i => (e.colunas||[]).map(c => celValor(c, i[c.chave]))))).join('');
      case 'marcacoes':
        return tabela(['Aplica-se (Sim/Não)', 'Condição', 'Parâmetros'], (e.itens||[]).map(it => { const v = d[it.chave] || {};
          return [[v.aplicavel ? 'Sim' : 'Não'], [it.rotulo], (it.parametros||[]).map(p => `${p.rotulo}: ${Array.isArray(v[p.chave]) ? v[p.chave].map(num).join('; ') : num(v[p.chave])}`)]; }));
      default: return '';
    }
  }

  function gerarDocumento(doc){
    idSdt = 1;
    const r = (doc.revisoes||[])[0], secs = r?.conteudo?.secoes || [], oficial = !!doc.modelo_info?.oficial;
    const TR = { pf_ci_produto:'Anexo I', pj_bens:'Anexo VI', pj_servicos:'Anexo III' }[doc.modelo_info?.codigo];
    const PARTE = { quadro:'Quadro de dados (não vai para o edital publicado)', edital:'Edital', fixos:'Textos e formulários oficiais da UNESCO',
      rfp:'Dados da solicitação de proposta (RFP)', tr: (TR ? TR + ' — ' : '') + 'Termo de Referência' };
    const est = n => n >= 3 ? 'Heading4' : n === 2 ? 'Heading3' : 'Heading2';
    let b = par('TDR ' + (doc.tdr?.numero || ''), {estilo:'Title'})
      + par(`${doc.modelo_info?.nome || 'Modelo provisório'} · revisão ${r?.numero ?? '—'} · gerado na plataforma em ${new Date().toLocaleString('pt-BR', {timeZone:'America/Rio_Branco'})}`, {i:true, cor:'5B6660'})
      + par('Como editar: escreva dentro das caixas de cada seção. Não apague as caixas nem os títulos. Pode usar o controle de alterações e os comentários do Word. Textos oficiais em cinza e as propostas pendentes no fim não são lidos de volta. Depois, envie o arquivo pela aba Documento do TDR.', {i:true, cor:'5B6660', sz:18});
    if (!oficial) {
      secs.forEach(s => { b += par(s.titulo || s.codigo, {estilo:'Heading2'}) + sdt(s.codigo, s.titulo || s.codigo, pars(s.texto)); });
    } else {
      let parteAnt = null;
      (doc.modelo||[]).forEach(m => {
        if (m.parte !== parteAnt) { if (PARTE[m.parte]) b += par(PARTE[m.parte], {estilo:'Heading1'}); parteAnt = m.parte; }
        const tit = (m.numero ? m.numero + ' ' : '') + m.titulo, s = secs.find(x => x.codigo === m.codigo);
        if (m.tipo === 'titulo') { b += par(tit, {estilo: est(m.nivel)}); return; }
        b += par(tit, {estilo: est(m.nivel)});
        if (m.tipo === 'fixo') { b += pars(m.texto_padrao || m.orientacao || '', {cor:'7A847E', i:true}); return; }
        if (m.tipo === 'auto') { b += par(m.orientacao || 'Gerado pela plataforma.', {cor:'7A847E', i:true}); return; }
        b += m.tipo === 'texto' ? sdt(m.codigo, tit, pars(s?.texto)) : sdt(m.codigo, tit, dadosWord(m, s?.dados, doc.tdr?.valor_brl));
      });
    }
    const pend = (doc.propostas||[]).filter(p => p.status === 'pendente');
    if (pend.length) {
      b += par('Propostas pendentes na plataforma (só leitura — não são lidas de volta)', {estilo:'Heading1'});
      pend.forEach(p => { b += par(`${p.codigo} · ${p.secao} · ${p.autor || p.autor_externo || ''}`, {b:true}) + pars('Proposto: ' + (p.depois || ''), {cor:'5B6660'}); });
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${b}`
      + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }

  const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="1F4E2C"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/><w:color w:val="1F4E2C"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/><w:outlineLvl w:val="3"/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="22"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TabelaDima"><w:name w:val="Tabela do TDR"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:color="B8C2BC"/><w:left w:val="single" w:sz="4" w:color="B8C2BC"/><w:bottom w:val="single" w:sz="4" w:color="B8C2BC"/><w:right w:val="single" w:sz="4" w:color="B8C2BC"/><w:insideH w:val="single" w:sz="4" w:color="B8C2BC"/><w:insideV w:val="single" w:sz="4" w:color="B8C2BC"/></w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

  async function gerar(doc){
    await zipPronto();
    const r = (doc.revisoes||[])[0];
    const z = new window.JSZip();
    const props = { dima_tdr_id: doc.tdr_id || '', dima_revisao: String(r?.numero ?? ''), dima_sha256: r?.sha256 || '',
      dima_modelo: doc.modelo_info?.codigo || 'provisorio', dima_numero: doc.tdr?.numero || '' };
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
      + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
      + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
      + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
      + '<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
      + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
      + '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
      + '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>');
    z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    z.file('word/document.xml', gerarDocumento(doc));
    z.file('word/styles.xml', ESTILOS);
    const agora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    z.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
      + `<dc:title>TDR ${xe(doc.tdr?.numero || '')}</dc:title><dc:creator>Plataforma Inteligente de Gestão de Projetos</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${agora}</dcterms:created></cp:coreProperties>`);
    z.file('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Plataforma Inteligente de Gestão de Projetos</Application></Properties>');
    z.file('docProps/custom.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">'
      + Object.entries(props).map(([k, v], i) => `<property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="${i + 2}" name="${k}"><vt:lpwstr>${xe(v)}</vt:lpwstr></property>`).join('') + '</Properties>');
    return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  // ── ler ────────────────────────────────────────────────────────────────
  const filhos = (el, nome) => [...el.childNodes].filter(n => n.nodeType === 1 && n.namespaceURI === W && n.localName === nome);
  const attrW = (el, nome) => el ? (el.getAttributeNS(W, nome) ?? el.getAttribute('w:' + nome)) : null;
  // texto de um parágrafo com as marcas de revisão aceitas (w:del/w:moveFrom saem; w:ins entra)
  function textoPar(p){
    let s = '';
    (function anda(n, fora){
      for (const c of n.childNodes) {
        if (c.nodeType !== 1 || c.namespaceURI !== W) continue;
        const l = c.localName;
        if (l === 'del' || l === 'moveFrom' || l === 'delText' || l === 'instrText' || l === 'pPr' || l === 'rPr') continue;
        if (l === 't') { if (!fora) s += c.textContent; continue; }
        if (l === 'tab') { s += '\t'; continue; }
        if (l === 'br' || l === 'cr') { s += '\n'; continue; }
        anda(c, fora);
      }
    })(p, false);
    return s;
  }
  // blocos de um conteúdo (parágrafos e tabelas), atravessando controles de conteúdo internos e marcas de inserção
  function blocos(el, out = []){
    for (const c of el.childNodes) {
      if (c.nodeType !== 1 || c.namespaceURI !== W) continue;
      if (c.localName === 'p') {
        // parágrafo inteiro excluído com controle de alterações
        const rpr = c.getElementsByTagNameNS(W, 'pPr')[0]?.getElementsByTagNameNS(W, 'rPr')[0];
        const todoApagado = rpr && rpr.getElementsByTagNameNS(W, 'del').length && !textoPar(c).trim();
        if (!todoApagado) out.push({ tipo: 'p', texto: textoPar(c), el: c });
      } else if (c.localName === 'tbl') out.push({ tipo: 'tbl', el: c });
      else if (c.localName === 'sdt') { const sc = filhos(c, 'sdtContent')[0]; if (sc) blocos(sc, out); }
      else if (['ins','moveTo','customXml','smartTag','sdtContent'].includes(c.localName)) blocos(c, out);
    }
    return out;
  }
  function linhasTabela(tbl){
    return filhos(tbl, 'tr').filter(tr => !filhos(tr, 'trPr')[0]?.getElementsByTagNameNS(W, 'del').length)
      .map(tr => filhos(tr, 'tc').map(tc => blocos(tc).filter(b => b.tipo === 'p').map(b => b.texto.replace(/\s+$/,''))));
  }
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const juntaTexto = L => L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  function valorCel(c, linhas){
    const L = linhas.map(s => s.trim()).filter(s => s !== '');
    if (c.tipo === 'lista' && !c.opcoes) return L;
    if (c.tipo === 'faixas') return L.map(s => { const m = s.match(/^([\d.,]+)\s*pts?\s*\|\s*([\d.,]*)\s*%?\s*\|\s*(.*)$/i);
      return m ? { pontos: m[1], pct: m[2], rotulo: m[3].trim() } : { pontos: '', pct: '', rotulo: s }; });
    if (c.tipo === 'tipo_crit') { const v = sem(L[0]); return v.startsWith('obrig') ? 'obrigatorio' : v.startsWith('desej') ? 'desejavel' : null; }
    if (c.tipo === 'simnao') { const v = sem(L[0]); return v === 'sim' ? true : v === 'nao' ? false : null; }
    if (c.tipo === 'lista' && c.opcoes) { const v = L[0] || ''; return c.opcoes.find(o => sem(o) === sem(v)) || (v || null); }
    return L.length ? juntaTexto(linhas) : null;
  }
  // tabela → linhas de dados pela linha de cabeçalho (coluna desconhecida é ignorada; ordem pode mudar)
  function linhasPorCabecalho(cols, tbl, avisos, titulo){
    const T = linhasTabela(tbl); if (!T.length) return [];
    const cab = T[0].map(c => sem(c.join(' ')));
    const idx = cols.map(c => cab.indexOf(sem(c.rotulo || c.chave)));
    cols.forEach((c, i) => { if (idx[i] < 0) avisos.push(`${titulo}: a coluna "${c.rotulo || c.chave}" não foi encontrada no arquivo.`); });
    return T.slice(1).map(row => { const o = {}; cols.forEach((c, i) => { if (idx[i] >= 0) { const v = valorCel(c, row[idx[i]] || []); if (v != null && !(Array.isArray(v) && !v.length)) o[c.chave] = v; } }); return o; })
      .filter(o => Object.keys(o).length);
  }
  function lerDados(m, bl, avisos){
    const e = m.esquema || {}, tit = (m.numero ? m.numero + ' ' : '') + m.titulo;
    const tbls = bl.filter(b => b.tipo === 'tbl');
    switch (m.tipo){
      case 'campos': {
        if (!tbls.length) { avisos.push(`${tit}: a tabela do quadro não foi encontrada.`); return null; }
        const d = {}, T = linhasTabela(tbls[0].el).slice(1);
        (e.campos||[]).filter(f => f.tipo !== 'auto').forEach(f => {
          const row = T.find(r => sem((r[0]||[]).join(' ')).replace(/\s*\*$/, '') === sem(f.rotulo));
          if (!row) { avisos.push(`${tit}: o campo "${f.rotulo}" não foi encontrado (ficou como estava).`); return; }
          d[f.chave] = f.tipo === 'simnao' ? valorCel(f, row[1]||[]) : valorCel(f, row[1]||[]);
        });
        return d;
      }
      case 'tabela_produtos': case 'tabela_criterios': case 'tabela_entregas': case 'tabela_riscos': {
        if (!tbls.length) { avisos.push(`${tit}: a tabela não foi encontrada.`); return null; }
        const i0 = bl.indexOf(tbls[0]), d = { linhas: linhasPorCabecalho(colsLinhas(m), tbls[0].el, avisos, tit) };
        const antes = bl.slice(0, i0).filter(b => b.tipo === 'p').map(b => b.texto), depois = bl.slice(i0 + 1).filter(b => b.tipo === 'p').map(b => b.texto);
        if (m._temIntro) d.intro = juntaTexto(antes);
        if (m._temObs) d.observacoes = juntaTexto(depois);
        if (tbls.length > 1) avisos.push(`${tit}: o arquivo tem mais de uma tabela nesta seção; só a primeira foi lida.`);
        return d;
      }
      case 'tabela_lotes': {
        const lotes = []; let atual = null;
        bl.forEach(b => {
          if (b.tipo === 'p') { const mm = b.texto.match(/^\s*lote\s*:\s*(.*)$/i); if (mm) { atual = { nome: mm[1].trim(), itens: [] }; lotes.push(atual); } }
          else { if (!atual) { atual = { nome: '', itens: [] }; lotes.push(atual); } atual.itens = atual.itens.concat(linhasPorCabecalho(e.colunas||[], b.el, avisos, tit)); }
        });
        return { lotes: lotes.filter(l => l.nome || l.itens.length) };
      }
      case 'marcacoes': {
        if (!tbls.length) { avisos.push(`${tit}: a tabela não foi encontrada.`); return null; }
        const d = {}, T = linhasTabela(tbls[0].el).slice(1);
        (e.itens||[]).forEach(it => {
          const row = T.find(r => sem((r[1]||[]).join(' ')) === sem(it.rotulo));
          if (!row) { avisos.push(`${tit}: a condição "${it.rotulo}" não foi encontrada (ficou como estava).`); return; }
          const o = { aplicavel: sem((row[0]||[]).join(' ')).startsWith('sim') };
          (it.parametros||[]).forEach(p => { const lin = (row[2]||[]).find(s => sem(s).startsWith(sem(p.rotulo) + ':'));
            if (lin) { const v = lin.slice(lin.indexOf(':') + 1).trim(); o[p.chave] = p.tipo === 'lista_percentual' ? v.split(/[;+ ]+/).filter(Boolean) : v; } });
          d[it.chave] = o;
        });
        return d;
      }
      default: return null;
    }
  }

  async function ler(arquivo, doc){
    await zipPronto();
    const z = await window.JSZip.loadAsync(arquivo);
    const xmlDoc = z.file('word/document.xml');
    if (!xmlDoc) throw new Error('Este arquivo não é um documento do Word (.docx).');
    const dp = new DOMParser(), parse = s => dp.parseFromString(s, 'application/xml');
    const docXml = parse(await xmlDoc.async('string'));
    // propriedades da plataforma
    const meta = {};
    const cx = z.file('docProps/custom.xml');
    if (cx) [...parse(await cx.async('string')).getElementsByTagName('*')].filter(n => n.localName === 'property')
      .forEach(p => { meta[p.getAttribute('name')] = (p.textContent || '').trim(); });
    // seções por etiqueta
    const avisos = [], secoes = {}, vistos = new Set();
    const modelo = doc.modelo || [];
    const porCodigo = c => modelo.find(m => m.codigo === c);
    const todos = [...docXml.getElementsByTagNameNS(W, 'sdt')];
    todos.forEach(s => {
      const tag = attrW(s.getElementsByTagNameNS(W, 'sdtPr')[0]?.getElementsByTagNameNS(W, 'tag')[0], 'val') || '';
      if (!tag.startsWith(ETQ)) return;
      // controle dentro de outro controle da plataforma: o de fora já leu
      let pai = s.parentNode; while (pai && !(pai.localName === 'sdt' && (attrW(pai.getElementsByTagNameNS(W, 'tag')[0], 'val') || '').startsWith(ETQ))) pai = pai.parentNode;
      if (pai) return;
      const cod = tag.slice(ETQ.length), sc = filhos(s, 'sdtContent')[0];
      if (!sc || vistos.has(cod)) return;
      vistos.add(cod);
      const m = porCodigo(cod), bl = blocos(sc);
      if (!m) { avisos.push(`A seção "${cod}" do arquivo não existe no modelo deste TDR e foi ignorada.`); return; }
      if (m.tipo === 'texto') secoes[cod] = { texto: juntaTexto(bl.filter(b => b.tipo === 'p').map(b => b.texto)) };
      else { const d = lerDados(m, bl, avisos); if (d) secoes[cod] = { dados: d }; }
      if (m.tipo === 'texto' && bl.some(b => b.tipo === 'tbl')) avisos.push(`${m.numero ? m.numero + ' ' : ''}${m.titulo}: tabela dentro de seção de texto não é lida (só o texto).`);
    });
    // autores das marcas de revisão
    const autores = new Set();
    ['ins','del','moveFrom','moveTo'].forEach(t => [...docXml.getElementsByTagNameNS(W, t)].forEach(e => { const a = attrW(e, 'author'); if (a) autores.add(a); }));
    // comentários do Word, presos à seção onde começam
    const comentarios = [];
    const cm = z.file('word/comments.xml');
    if (cm) {
      const cdoc = parse(await cm.async('string')), mapa = {};
      [...cdoc.getElementsByTagNameNS(W, 'comment')].forEach(c => {
        mapa[attrW(c, 'id')] = { autor: attrW(c, 'author') || '', texto: [...c.getElementsByTagNameNS(W, 'p')].map(textoPar).join('\n').trim() };
      });
      const usados = new Set();
      [...docXml.getElementsByTagNameNS(W, 'commentRangeStart'), ...docXml.getElementsByTagNameNS(W, 'commentReference')].forEach(el => {
        const id = attrW(el, 'id'); if (usados.has(id) || !mapa[id]) return; usados.add(id);
        let n = el, secao = null, parP = null;
        while (n && n.nodeType === 1) {
          if (!parP && n.localName === 'p') parP = n;
          if (n.localName === 'sdt') { const tg = attrW(n.getElementsByTagNameNS(W, 'tag')[0], 'val') || ''; if (tg.startsWith(ETQ)) { secao = tg.slice(ETQ.length); break; } }
          n = n.parentNode;
        }
        comentarios.push({ secao, autor: mapa[id].autor, texto: mapa[id].texto, trecho: parP ? textoPar(parP).slice(0, 300) : null });
      });
    }
    return { meta, secoes, avisos, autores: [...autores], comentarios, controles: vistos.size };
  }

  // marca no modelo quais tabelas têm texto antes/depois (vem do padrão do modelo ou da revisão)
  function prepararModelo(doc){
    const secs = (doc.revisoes||[])[0]?.conteudo?.secoes || [];
    (doc.modelo||[]).forEach(m => { const d = secs.find(s => s.codigo === m.codigo)?.dados || {}; m._temIntro = 'intro' in d; m._temObs = 'observacoes' in d; });
  }

  window.TdrDocx = {
    async gerar(doc){ prepararModelo(doc); return gerar(doc); },
    async ler(arquivo, doc){ prepararModelo(doc); return ler(arquivo, doc); },
    _interno: { gerarDocumento, textoPar },
  };
})();
