// Gera o corpo HTML do relatório "Saldo de Orçamento por Atividade (TDRs)" — usado tanto pelo
// relatório A4 da Central de Relatórios quanto pelo botão "Relatório A4" do painel Saldo de
// Orçamento na Visão Geral. Mantendo a lógica aqui (em vez de duplicada nas duas páginas),
// os dois lugares mostram sempre exatamente o mesmo relatório.
//
// rows: array de atividades no formato
//   { codigo, nome_pt, orcamento_usd, resultado:{codigo}, tdrs:[{id,numero,valor_brl,valor_usd,status,
//     execucao_direta, contratos:[{id,numero,valor_total_brl,status,fornecedor:{nome,tipo}}]}] }
//   excedente_contrato_usd (opcional): contrato acima do TDR já debitado no razão (vw_saldo_atividade,
//   rem_08) — entra no comprometido, como na Visão Geral.
//   variacao_cambial_usd (opcional): variação cambial dos TDRs fechados já lançada no saldo (tdr_ajustes_cambiais,
//   vw_saldo_atividade). Negativa = gastou-se mais dólar que o TDR reservou: aumenta o comprometido; positiva = sobra.
//   orcamento_original_usd (opcional): dotação congelada; se ≠ orcamento_usd, a diferença
//   veio de remanejamento/revisão (razão orcamento_fontes) e aparece sob o orçamento.
// taxa: cotação USD→BRL atual (0 se indisponível)
// direta (opcional): { tdr_id: linha de vw_tdr_execucao_direta } — TDR com execucao_direta (viagens pagas pela
//   UNESCO) não tem contrato: mostra o consumido × resta no lugar de "sem contrato".
function gerarRelatorioSaldoAtividadeHTML(rows, taxa, direta) {
  direta = direta || {};
  const toUSD = brl => taxa > 0 ? brl / taxa : 0;
  const toBRL = usd => usd * taxa;

  // Rótulos de status de TDR + classe de badge (verde = pós-aprovação/firmado)
  const TDR_LBL = {rascunho:'Rascunho',revisao_interna:'Revisão Interna',ajustes:'Ajustes',enviado_unesco:'Enviado UNESCO',retorno_unesco:'Retorno UNESCO',aprovado:'Aprovado',cancelado:'Cancelado',submetido:'Submetido',pendente_correcao:'Pendente Correção',em_avaliacao:'Em Avaliação',em_revisao_unesco:'Em Revisão UNESCO',em_licitacao:'Em Licitação',contratado:'Contratado'};
  const tdrBadge = st => {
    const cls = st==='cancelado'?'rb-cinza'
      : ['aprovado','em_licitacao','contratado'].includes(st)?'rb-verde'
      : st==='rascunho'?'rb-cinza':'rb-azul';
    return `<span class="rep-badge ${cls}">${TDR_LBL[st]||st}</span>`;
  };

  // Processa cada atividade — espelha vw_saldo_atividade:
  // comprometido = valor PLANEJADO do TDR (reservado); economia só sai do comprometido
  // quando é LIBERADA (contrato_encerramentos, status ativo). Saldo = orçamento − comprometido + liberado.
  const dados = rows.map(a=>{
    const seen=new Set();
    const tdrs=(a.tdrs||[])
      .filter(t=>{ if(seen.has(t.id))return false; seen.add(t.id); return true; })
      .filter(t=>t.status!=='cancelado');
    const orcUSD = parseFloat(a.orcamento_usd||0);

    // Liberações ativas (encerramentos) da atividade — total, e por TDR separadas por origem:
    // economia_contratacao tem tdr_id direto; encerramento_contrato não tem tdr_id (só contrato_id),
    // então é associado ao TDR casando contrato_id com os contratos do próprio TDR.
    const encsAtivos = (a.encerramentos||[]).filter(e=>e && (e.status==='ativo' || e.status==null));
    const libEcoByTdr = {};     // economia planejado×firmado já liberada (abate reservadaBRL)
    const libEncByContrato = {}; // encerramento de contrato (valor não executado devolvido)
    let libUSD=0, libBRL=0, libEcoTotalUSD=0, libEcoTotalBRL=0, libEncTotalUSD=0, libEncTotalBRL=0;
    encsAtivos.forEach(e=>{
      const uUSD = parseFloat(e.valor_liberado_usd||0) || toUSD(parseFloat(e.valor_liberado_brl||0));
      const uBRL = parseFloat(e.valor_liberado_brl||0) || toBRL(parseFloat(e.valor_liberado_usd||0));
      libUSD+=uUSD; libBRL+=uBRL;
      if(e.tipo==='economia_contratacao' && e.tdr_id){
        libEcoByTdr[e.tdr_id]=(libEcoByTdr[e.tdr_id]||0)+uBRL;
        libEcoTotalUSD+=uUSD; libEcoTotalBRL+=uBRL;
      } else if(e.contrato_id){
        libEncByContrato[e.contrato_id]=(libEncByContrato[e.contrato_id]||0)+uBRL;
        libEncTotalUSD+=uUSD; libEncTotalBRL+=uBRL;
      }
    });

    let compUSD=0, compBRL=0, firmUSD=0, firmBRL=0;
    const linhas = tdrs.map(t=>{
      const conts=(t.contratos||[]);
      const firmado = conts.length>0;
      const firmBRL_ = conts.reduce((s,c)=>s+parseFloat(c.valor_total_brl||0),0);
      const planBRL_ = parseFloat(t.valor_brl||0) || toBRL(parseFloat(t.valor_usd||0));
      // Comprometido = valor planejado do TDR (independe do contrato)
      const cUSD = parseFloat(t.valor_usd||0) || toUSD(planBRL_);
      const cBRL = planBRL_;
      if(firmado){ firmBRL+=firmBRL_; firmUSD+=toUSD(firmBRL_); }
      compUSD+=cUSD; compBRL+=cBRL;
      const ecoBRL = firmado ? Math.max(0, planBRL_ - firmBRL_) : 0; // economia potencial
      const libTdrBRL = Math.min(ecoBRL, libEcoByTdr[t.id]||0);       // economia já liberada deste TDR
      const reservadaBRL = Math.max(0, ecoBRL - libTdrBRL);          // ainda reservada
      // Valor liberado pelo encerramento do(s) contrato(s) deste TDR (produto não entregue/executado)
      const libEncBRL = conts.reduce((s,c)=>s+(libEncByContrato[c.id]||0),0);
      return { t, firmado, conts, cUSD, cBRL, ecoBRL, libTdrBRL, reservadaBRL, libEncBRL };
    }).sort((x,y)=>(x.t.numero||'').localeCompare(y.t.numero||'',undefined,{numeric:true}));

    // contrato acima do TDR: comprometido além do planejado (USD congelado pela PTAX do cadastro)
    const excUSD = parseFloat(a.excedente_contrato_usd||0);
    compUSD += excUSD; compBRL += toBRL(excUSD);
    // variação cambial lançada: o comprometido passa a ser o que o TDR de fato custou em dólar
    const varUSD = parseFloat(a.variacao_cambial_usd||0);
    compUSD -= varUSD; compBRL -= toBRL(varUSD);
    const saldoUSD = orcUSD - compUSD + libUSD;
    const saldoBRL = toBRL(orcUSD) - compBRL + libBRL;
    return { a, excUSD, varUSD, orcUSD, compUSD, compBRL, firmUSD, firmBRL, libUSD, libBRL, libEcoTotalUSD, libEcoTotalBRL, libEncTotalUSD, libEncTotalBRL, saldoUSD, saldoBRL, linhas };
  }).sort((x,y)=>(x.a.codigo||'').localeCompare(y.a.codigo||'',undefined,{numeric:true}));

  if(!dados.length) return `<div style="padding:32px;text-align:center;color:var(--cinza-400)">Nenhuma atividade encontrada para os filtros selecionados.</div>`;

  // Totais gerais
  const tOrcUSD   = dados.reduce((s,d)=>s+d.orcUSD,0);
  const tCompUSD  = dados.reduce((s,d)=>s+d.compUSD,0);
  const tCompBRL  = dados.reduce((s,d)=>s+d.compBRL,0);
  const tFirmUSD  = dados.reduce((s,d)=>s+d.firmUSD,0);
  const tLibUSD   = dados.reduce((s,d)=>s+d.libUSD,0);
  const tLibBRL   = dados.reduce((s,d)=>s+d.libBRL,0);
  const tLibEcoUSD = dados.reduce((s,d)=>s+d.libEcoTotalUSD,0);
  const tLibEcoBRL = dados.reduce((s,d)=>s+d.libEcoTotalBRL,0);
  const tLibEncUSD = dados.reduce((s,d)=>s+d.libEncTotalUSD,0);
  const tLibEncBRL = dados.reduce((s,d)=>s+d.libEncTotalBRL,0);
  const tSaldoUSD = dados.reduce((s,d)=>s+d.saldoUSD,0);
  const tSaldoBRL = dados.reduce((s,d)=>s+d.saldoBRL,0);
  const totalTDRs = dados.reduce((s,d)=>s+d.linhas.length,0);
  const firmados  = dados.reduce((s,d)=>s+d.linhas.filter(l=>l.firmado).length,0);
  const estouros  = dados.filter(d=>d.saldoUSD<0).length;

  // US$ sempre com duas casas ("US$ 431.275,00"), igual em toda a folha
  const usd2 = v => 'US$ '+Number(v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const fmtUSD = usd2;
  // Célula de valor: USD principal + BRL de referência (BRL à cotação atual)
  const val = (usd,brl,destaque) => `<span class="mono"${destaque&&usd<0?' style="color:var(--erro);font-weight:700"':''}>${fmtUSD(usd)}</span><div class="mono-sm" style="color:var(--cinza-400)">${fmtBRL(brl)}</div>`;
  const pctOrc = tOrcUSD>0 ? (tSaldoUSD/tOrcUSD*100) : 0;
  // Orçamento vigente ≠ dotação original ⇒ houve remanejamento/revisão (detalhe no extrato da atividade)
  const remNota = (a, orcUSD) => {
    if (a.orcamento_original_usd == null) return '';
    const dif = Math.round((orcUSD - parseFloat(a.orcamento_original_usd)) * 100) / 100;
    if (!dif) return '';
    return `<div class="mono-sm" style="color:${dif>0?'#065F46':'#991B1B'}" title="Dotação original ${fmtUSD(a.orcamento_original_usd)}; diferença por remanejamento/revisão (ver extrato da atividade em Remanejamento)">original ${fmtUSD(a.orcamento_original_usd)} · ${dif>0?'+':''}${fmtUSD(dif)} remanejado</div>`;
  };
  const tRemUSD = dados.reduce((s,d)=>s+(d.a.orcamento_original_usd==null?0:d.orcUSD-parseFloat(d.a.orcamento_original_usd)),0);
  const nRem = dados.filter(d=>d.a.orcamento_original_usd!=null && Math.abs(d.orcUSD-parseFloat(d.a.orcamento_original_usd))>=0.01).length;

  // TDR de execução direta: pago pela UNESCO sem contrato; consumo pelos lançamentos ligados ao TDR
  const execDireta = t => {
    const x = direta[t.id];
    if(!x) return `<span class="rep-badge rb-azul">Execução direta UNESCO</span>`;
    const pct = Number(x.pct_consumido||0);
    return `<span class="rep-badge rb-azul">Execução direta UNESCO</span>
      <div class="mono-sm" style="margin-top:3px">consumido ${usd2(x.consumido_usd)} (${pct.toLocaleString('pt-BR')}%) · resta ${usd2(x.resta_usd)}</div>
      <div class="rep-barra" style="margin-top:2px"><div class="rep-barra-fill ${pct>=95?'crit':pct>=80?'warn':''}" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div>`;
  };
  const nDireta = dados.reduce((s,d)=>s+d.linhas.filter(l=>l.t.execucao_direta).length,0);

  const corpo = dados.map(d=>{
    const estourou = d.saldoUSD < 0;
    const pctComp = d.orcUSD>0 ? Math.min(100, d.compUSD/d.orcUSD*100) : (d.compUSD>0?100:0);
    const barCls = estourou?'crit':pctComp>90?'warn':'';
    // Cabeçalho da atividade (o bloco inteiro fica num <tbody class="rep-grupo">: o nome não fica sozinho no pé da página)
    const resCod = d.a.resultado?.codigo ? String(d.a.resultado.codigo).replace(/^R/i,'') : '';
    let bloco = `<tr style="background:#eef5f0">
      <td colspan="3" style="border-top:2px solid #c8e6d0">
        <strong style="color:#1F4E2C">${esc(d.a.codigo||'')}</strong> · ${esc(d.a.nome_pt||'')}
        ${resCod?`<span class="rep-badge rb-verde" style="margin-left:6px">R${esc(resCod)}</span>`:''}
        <span style="font-size:10px;color:var(--cinza-500)"> · ${d.linhas.length} TDR${d.linhas.length!==1?'s':''}</span>
      </td>
      <td style="text-align:right;border-top:2px solid #c8e6d0">${val(d.orcUSD, toBRL(d.orcUSD))}${remNota(d.a, d.orcUSD)}</td>
      <td style="text-align:right;border-top:2px solid #c8e6d0">${val(d.compUSD, d.compBRL)}</td>
      <td style="text-align:right;border-top:2px solid #c8e6d0"><div class="rep-barra" style="margin-bottom:3px"><div class="rep-barra-fill ${barCls}" style="width:${pctComp.toFixed(0)}%"></div></div></td>
    </tr>`;
    // Linhas de TDR
    if(d.linhas.length){
      bloco += d.linhas.map(l=>{
        // um contrato por linha, como texto (selo não quebra e empurrava a tabela para fora da folha)
        const contratos = l.conts.map(c=>`<div class="mono-sm">${esc(c.numero||'—')}${c.fornecedor?.nome?' — '+esc(c.fornecedor.nome):''}</div>`).join('');
        const nota = (txt, cor, titulo) => `<div class="mono-sm" style="color:${cor};margin-top:2px" title="${titulo}">${txt}</div>`;
        return `<tr>
          <td style="padding-left:22px;color:var(--cinza-600)">↳ <span class="mono">${esc(l.t.numero||'—')}</span></td>
          <td>${tdrBadge(l.t.status)}</td>
          <td>${l.firmado
            ? `${contratos}${
                l.libEncBRL>0 ? nota(`Liberado no encerramento: ${fmtBRL(l.libEncBRL)}`, '#065F46', 'Valor não executado devolvido ao saldo da atividade no encerramento do contrato') : ''
              }${
                l.libTdrBRL>0 ? nota(`Economia liberada: ${fmtBRL(l.libTdrBRL)}`, '#065F46', 'Economia entre planejado e firmado liberada ao saldo da atividade') : ''
              }${
                l.reservadaBRL>0 ? nota(`Economia reservada: ${fmtBRL(l.reservadaBRL)}`, '#1E40AF', 'Economia entre planejado e firmado, ainda reservada a este TDR') : ''
              }`
            : l.t.execucao_direta ? execDireta(l.t)
            : `<span style="font-size:10px;color:var(--cinza-400)">sem contrato</span>`}</td>
          <td></td>
          <td style="text-align:right">${val(l.cUSD, l.cBRL)}</td>
          <td></td>
        </tr>`;
      }).join('');
    } else {
      bloco += `<tr><td style="padding-left:22px;color:var(--cinza-400)" colspan="4">Nenhum TDR — orçamento totalmente livre</td><td></td><td></td></tr>`;
    }
    if(d.excUSD){
      bloco += `<tr>
        <td style="padding-left:22px;color:var(--cinza-600)" colspan="3">↳ Contrato acima do valor do TDR
          <div style="font-size:10px;color:var(--cinza-500)">excedente convertido pela PTAX do cadastro e debitado no razão orçamentário</div></td>
        <td></td><td style="text-align:right">${val(d.excUSD, toBRL(d.excUSD))}</td><td></td></tr>`;
    }
    if(d.varUSD){
      bloco += `<tr>
        <td style="padding-left:22px;color:var(--cinza-600)" colspan="3">↳ Variação cambial dos TDRs fechados
          <div style="font-size:10px;color:var(--cinza-500)">${d.varUSD<0?'o mesmo real custou mais dólar do que o TDR reservou':'sobra em dólar dos TDRs fechados, devolvida ao saldo'} (câmbio da UNESCO; detalhe no relatório Or5)</div></td>
        <td></td><td style="text-align:right">${val(-d.varUSD, toBRL(-d.varUSD))}</td><td></td></tr>`;
    }
    // Saldo individual da atividade
    bloco += `<tr style="background:${estourou?'#FEF2F2':'#f8faf8'}">
      <td colspan="4" style="text-align:right;font-weight:600;color:${estourou?'#991B1B':'#1F4E2C'}">
        ${estourou?'Orçamento estourado · ':''}Saldo livre da atividade (orçamento − comprometido + liberado)
        ${d.libUSD>0?`<div style="font-weight:400;font-size:10px;color:var(--cinza-500);margin-top:2px">${fmtBRL(d.libBRL)} já liberado ao saldo desta atividade</div>`:''}
      </td>
      <td></td>
      <td style="text-align:right">${val(d.saldoUSD, d.saldoBRL, true)}</td>
    </tr>`;
    return `<tbody class="rep-grupo">${bloco}</tbody>`;
  }).join('');

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento Total (USD)</div><div class="rep-stat-val">${fmtUSD(tOrcUSD)}</div><div class="rep-stat-sub">${dados.length} atividade${dados.length!==1?'s':''}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Comprometido (USD)</div><div class="rep-stat-val">${fmtUSD(tCompUSD)}</div><div class="rep-stat-sub">${totalTDRs} TDR${totalTDRs!==1?'s':''} · ${fmtBRL(tCompBRL)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Firmado em Contrato (USD)</div><div class="rep-stat-val">${fmtUSD(tFirmUSD)}</div><div class="rep-stat-sub">${firmados} TDR${firmados!==1?'s':''} com contrato</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo Livre (USD)</div><div class="rep-stat-val"${tSaldoUSD<0?' style="color:var(--erro)"':''}>${fmtUSD(tSaldoUSD)}</div><div class="rep-stat-sub">${fmtPct1(pctOrc)} do orçamento${estouros?` · ${estouros} estourada${estouros!==1?'s':''}`:''}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Saldo de Orçamento por Atividade · TDRs comprometidos e firmados</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Atividade / TDR</th>
        <th>Status TDR</th>
        <th>Contrato firmado</th>
        <th style="text-align:right">Orçamento</th>
        <th style="text-align:right">Comprometido</th>
        <th style="text-align:right;min-width:110px">Saldo livre</th>
      </tr></thead>
      ${corpo}
      <tfoot><tr>
        <td colspan="3"><strong>TOTAL GERAL</strong></td>
        <td style="text-align:right">${val(tOrcUSD, toBRL(tOrcUSD))}</td>
        <td style="text-align:right">${val(tCompUSD, tCompBRL)}</td>
        <td style="text-align:right">${val(tSaldoUSD, tSaldoBRL, true)}</td>
      </tr>${tLibUSD>0?`<tr>
        <td colspan="6" style="font-weight:400;font-size:10px;color:var(--cinza-500);border-top:none;padding-top:2px">
          Do saldo livre acima, <strong>${fmtUSD(tLibUSD)}</strong> (${fmtBRL(tLibBRL)}) já foi <strong>liberado</strong> para as atividades
          — ${fmtUSD(tLibEncUSD)} (${fmtBRL(tLibEncBRL)}) de <strong>encerramento de contrato</strong> com produto não entregue/executado
          e ${fmtUSD(tLibEcoUSD)} (${fmtBRL(tLibEcoBRL)}) de <strong>economia</strong> entre valor planejado e firmado do TDR.
        </td>
      </tr>`:''}</tfoot>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px;line-height:1.6">
      Valores em <strong>USD</strong> (moeda do orçamento); linha menor em <strong>BRL</strong> é referência à cotação atual${taxa>0?` de R$ ${taxa.toFixed(4)}`:''}.
      Comprometido = valor <strong>planejado</strong> de cada TDR (reservado assim que o TDR existe), mais o que o contrato passar do TDR. Quando o contrato fecha abaixo do planejado, a diferença fica <strong>reservada</strong> ao TDR até coordenação/super admin <strong>liberá-la</strong> para a atividade. Se o contrato é encerrado com produto não entregue/executado, o valor não executado também aparece como <strong>liberado no encerramento</strong>. TDRs cancelados não entram no cálculo.
      Saldo livre = Orçamento − Comprometido + Liberado (espelha a Visão Geral). Quando o TDR fecha, a <strong>variação cambial</strong> (o que o real custou a mais ou a menos em dólar, pelo câmbio da UNESCO) entra no comprometido.
      ${nDireta?`TDR de <strong>execução direta</strong> (passagens e diárias pagas pela UNESCO) não tem contrato: compromete o valor planejado e mostra quanto já foi consumido pelas viagens e quanto resta.`:''}
      ${nRem?`Orçamento = orçamento <strong>vigente</strong>: ${nRem} atividade${nRem!==1?'s':''} com remanejamento efetivado (saldo líquido ${fmtUSD(tRemUSD)} entre elas; o total do projeto não muda). Cada centavo tem procedência no extrato da atividade, em Remanejamento.`:''}
    </div>
  </div>`;
}
