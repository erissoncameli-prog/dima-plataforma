// Licitação do TDR em rodadas — tela (pages/tdrs.html). Regras no banco: migrações 20261013_licitacao_rodadas,
// 20261209_licitacao_unesco (modalidades da UNESCO) e 20261210_lic_retroativo_edital_opcional.
// Cada envio para licitação/contratação direta é uma rodada (tdr_licitacao_rodadas): edital, prazo com
// prorrogação (tdr_licitacao_prorrogacoes), lista curta (tdr_licitacao_empresas) e resultado sem valores.
// A tela só monta e pede: fn_lic_enviar / fn_lic_editar / fn_lic_prorrogar / fn_lic_resultado / fn_lic_relancar.
// Quem opera = fn_lic_pode (coordenação, super_admin, responsável/substituto da atividade).
// Usa globais da página: db, esc, tdIc, fmtData, tdrAtual, todosTDRs, pedirSenhaTDR, fecharModal,
// abrirTDR, carregar, abrirCancelamento, msgCanc, toast, SUPABASE_URL, SUPABASE_ANON_KEY, appState.

// Modalidades da UNESCO (Guia de Execução UBO 1.5.1) — só elas abrem rodada nova (fn_lic_nomes_unesco).
const LIC_UNESCO = ['Contratação direta', 'RFQ (Solicitação de Cotação)', 'RFP (Solicitação de Proposta)',
  'Concorrência internacional', 'Seleção de consultor individual', 'Contratação direta por fonte única']
// nome → classe (igual a fn_lic_classe); as antigas seguem para as rodadas já gravadas
const LIC_CLASSES = {
  'Contratação direta': 'direta', 'RFQ (Solicitação de Cotação)': 'rfq', 'RFP (Solicitação de Proposta)': 'rfp',
  'Concorrência internacional': 'internacional', 'Seleção de consultor individual': 'consultor',
  'Contratação direta por fonte única': 'inexigibilidade',
  'Pregão Eletrônico': 'aberta', 'Concorrência': 'aberta', 'Carta-Convite': 'convite',
  'Cotação/Shopping (ONU)': 'cotacao', 'Dispensa de Licitação': 'dispensa', 'Inexigibilidade': 'inexigibilidade' }
const licClasse = m => LIC_CLASSES[m] || 'outra'
// edital: rec (opcional, o guia da UNESCO pede) | opc | nao · prazo: obr | opc | nao · lista: livre | obr | uma
// min = prazo mínimo em dias corridos da abertura (fn_lic_prazo_minimo; não vale para registro retroativo)
const LIC_REGRA = {
  direta: { edital: 'opc', prazo: 'opc', lista: 'obr' },
  rfq: { edital: 'rec', prazo: 'obr', lista: 'obr' },
  rfp: { edital: 'rec', prazo: 'obr', lista: 'livre', min: 30 },
  internacional: { edital: 'rec', prazo: 'obr', lista: 'livre', min: 45, pub: true },
  consultor: { edital: 'rec', prazo: 'obr', lista: 'livre' },
  aberta: { edital: 'rec', prazo: 'obr', lista: 'livre' },
  convite: { edital: 'opc', prazo: 'obr', lista: 'obr' },
  cotacao: { edital: 'opc', prazo: 'obr', lista: 'obr' },
  dispensa: { edital: 'opc', prazo: 'opc', lista: 'obr' },
  inexigibilidade: { edital: 'nao', prazo: 'nao', lista: 'uma' },
  outra: { edital: 'opc', prazo: 'obr', lista: 'livre' },
}
// o que cada modalidade da UNESCO é (texto da janela)
const LIC_DICA = {
  direta: 'Até US$ 5 mil: cotação direta com ao menos uma empresa.',
  rfq: 'Até US$ 50 mil: solicitação de cotação divulgada na internet, com as empresas consultadas.',
  rfp: 'Até US$ 150 mil: solicitação de proposta com prazo de no mínimo 30 dias e pelo menos 3 propostas válidas.',
  internacional: 'Acima de US$ 150 mil: publicação em jornal de grande circulação, UNDB e UNGM; prazo de no mínimo 45 dias.',
  consultor: 'TDR de pessoa física: seleção de consultor individual com edital publicado.',
  inexigibilidade: 'Só uma empresa pode executar o objeto (exclusividade ou notória especialização).',
}
const LIC_NIVEL = { direta: 1, rfq: 2, rfp: 3, internacional: 4 }   // fn_lic_nivel
const licCotacao = cl => ['dispensa', 'cotacao', 'direta', 'rfq'].includes(cl)     // fala em "cotações"
const licDireta = cl => ['dispensa', 'inexigibilidade', 'direta'].includes(cl)    // contratação direta
const LIC_FUND = { exclusivo: 'Fornecedor exclusivo', notoria: 'Notória especialização', outro: 'Outro' }
const LIC_SIT = {
  aberta: 'Aberta', com_propostas: 'Com propostas', deserta: 'Deserta', fracassada: 'Fracassada',
  sem_proposta: 'Sem proposta', cancelada: 'Encerrada (TDR cancelado)',
}
const licSitTexto = (r) => r.situacao === 'deserta' && licCotacao(licClasse(r.modalidade)) ? 'Sem cotações' : (LIC_SIT[r.situacao] || r.situacao)
const licUsd = v => 'US$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// dia (AAAA-MM-DD) de um instante, no fuso do Acre
const licDiaAcre = ts => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' })
const LIC_SEM_EXITO = ['deserta', 'fracassada', 'sem_proposta']

let licPorTdr = {}            // cartões: rodada que pede atenção por TDR
let licEst = { rodadas: [], empresas: {}, prorr: {}, corr: {}, pode: false }   // TDR aberto
let licForm = { modo: 'novo', rodada: null, empresas: [] }
let licFornDir = null

const licDtHr = ts => ts ? new Date(ts).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', dateStyle: 'short', timeStyle: 'short' }) : '—'
const licDias = ts => Math.ceil((new Date(ts) - Date.now()) / 864e5)
const licIso = (d, h) => d ? `${d}T${(h || '17:00')}:00-05:00` : null    // hora do Acre
const licUrlOk = u => /^https?:\/\/[^\s/]+\.[^\s]+/i.test(u || '')
// Endereço colado sem protocolo (www.site.gov.br/…) ganha https://
const licUrlNorm = u => { u = (u || '').trim(); return u && !/^[a-z]+:/i.test(u) && /^[^\s/]+\.[^\s]+$/.test(u) ? 'https://' + u : u }
// Mensagem de erro sempre visível: o corpo da janela rola, então leva a mensagem (e o campo) para a vista.
function licMostrarErro (id, m, campo) {
  const e = document.getElementById(id); if (!e) return
  e.textContent = m || ''; e.hidden = !m
  document.querySelectorAll('.td-campo-erro').forEach(x => { x.classList.remove('td-campo-erro'); x.removeAttribute('aria-invalid') })
  if (!m) return
  e.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  const c = campo && document.getElementById(campo)
  if (c) { c.classList.add('td-campo-erro'); c.setAttribute('aria-invalid', 'true'); c.focus({ preventScroll: false }) }
}
const licAtiva = r => r && (r.situacao === 'aberta' || (LIC_SEM_EXITO.includes(r.situacao) && !r.medida))

// ── lista (cartões) ──────────────────────────────────────────────────────
async function licCarregarLista () {
  const { data, error } = await db.from('tdr_licitacao_rodadas')
    .select('id,tdr_id,rodada,modalidade,situacao,prazo_em,medida')
    .or('situacao.eq.aberta,and(medida.is.null,situacao.in.(deserta,fracassada,sem_proposta))')
  if (error) { console.error('[licitação]', error.message); licPorTdr = {}; return }
  licPorTdr = Object.fromEntries((data || []).map(r => [r.tdr_id, r]))
}
function licSelo (t) {
  const r = licPorTdr[t.id]; if (!r) return ''
  if (r.situacao !== 'aberta') return `<span class="td-selo td-lic-ruim" title="${esc(r.rodada + 'ª rodada · ' + r.modalidade)}">Licitação ${esc(licSitTexto(r).toLowerCase())} · definir medida</span>`
  if (!r.prazo_em) return `<span class="td-selo td-lic-aberta">${licDireta(licClasse(r.modalidade)) ? 'Contratação direta em andamento' : 'Licitação sem prazo informado'}</span>`
  const d = licDias(r.prazo_em)
  if (new Date(r.prazo_em) <= new Date()) return `<span class="td-selo td-lic-ruim">Prazo encerrado · registrar resultado</span>`
  if (d <= 2) return `<span class="td-selo td-lic-vence">Propostas até ${esc(licDtHr(r.prazo_em))}</span>`
  return `<span class="td-selo td-lic-aberta">Propostas até ${esc(fmtData(r.prazo_em))} · ${d} dias</span>`
}

// ── TDR aberto ───────────────────────────────────────────────────────────
async function licCarregarTDR (tdrId) {
  licEst = { rodadas: [], empresas: {}, prorr: {}, corr: {}, pode: false }
  const [{ data: rods }, pode] = await Promise.all([
    db.from('tdr_licitacao_rodadas').select('*,abriu:usuarios!tdr_licitacao_rodadas_aberta_por_fkey(nome_completo),registrou:usuarios!tdr_licitacao_rodadas_resultado_por_fkey(nome_completo),anulou:usuarios!tdr_licitacao_rodadas_anulada_por_fkey(nome_completo)')
      .eq('tdr_id', tdrId).order('rodada'),
    db.rpc('fn_lic_pode', { p_tdr: tdrId }),
  ])
  licEst.rodadas = rods || []
  licEst.pode = !!(pode && pode.data)
  const ids = licEst.rodadas.map(r => r.id)
  if (ids.length) {
    const [{ data: emps }, { data: pr }, { data: co }] = await Promise.all([
      db.from('tdr_licitacao_empresas').select('*').in('rodada_id', ids).eq('ativo', true).order('criado_em').order('id'),
      db.from('tdr_licitacao_prorrogacoes').select('*,quem:usuarios!tdr_licitacao_prorrogacoes_registrado_por_fkey(nome_completo)').in('rodada_id', ids).order('criado_em'),
      db.from('tdr_licitacao_correcoes').select('*,quem:usuarios!tdr_licitacao_correcoes_usuario_id_fkey(nome_completo)').in('rodada_id', ids).order('criado_em'),
    ])
    ;(emps || []).forEach(e => { (licEst.empresas[e.rodada_id] = licEst.empresas[e.rodada_id] || []).push(e) })
    ;(pr || []).forEach(p => { (licEst.prorr[p.rodada_id] = licEst.prorr[p.rodada_id] || []).push(p) })
    ;(co || []).forEach(c => { (licEst.corr[c.rodada_id] = licEst.corr[c.rodada_id] || []).push(c) })
  }
}
const licAtual = () => licEst.rodadas.filter(licAtiva).slice(-1)[0] || null

function licTabelaEmpresas (lista, comProposta) {
  if (!lista || !lista.length) return '<div class="td-peq">Nenhuma empresa na lista curta.</div>'
  return `<div class="td-lic-tw"><table class="td-lic-tb"><thead><tr><th>Empresa</th><th>Contato</th><th>Telefone</th><th>E-mail</th>${comProposta ? '<th>Proposta</th>' : ''}</tr></thead><tbody>${lista.map(e => `<tr>
    <td><b>${esc(e.empresa)}</b>${e.convidada ? '' : ' <span class="td-peq">(fora da lista)</span>'}</td>
    <td>${esc(e.contato || '—')}</td><td>${esc(e.telefone || '—')}</td>
    <td>${e.email ? `<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>` : '—'}</td>
    ${comProposta ? `<td>${e.apresentou_proposta ? '<span class="td-selo td-c-ok">Apresentou</span>' : '<span class="td-peq">não</span>'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
}

// ── correção e anulação (só super_admin; a senha é conferida no servidor, Edge Function tdr-fase) ──
const licSuper = () => appState.perfil === 'super_admin'
const LIC_CAMPO = { modalidade: 'Modalidade', numero_processo: 'Nº do processo', dt_abertura: 'Abertura', edital_url: 'Link do edital',
  publicacoes: 'Publicações', fundamento: 'Fundamento', fundamento_tipo: 'Tipo de fundamento', justificativa: 'Justificativa',
  justificativa_faixa: 'Justificativa da faixa de valor', prazo_em: 'Prazo das propostas', situacao: 'Resultado',
  n_propostas: 'Nº de propostas', resultado_obs: 'Observação do resultado', empresas: 'Empresas' }
function licValorCorr (k, v) {
  if (v === null || v === undefined || v === '') return '—'
  if (k === 'prazo_em') return licDtHr(v)
  if (k === 'dt_abertura') return fmtData(v)
  if (k === 'situacao') return LIC_SIT[v] || v
  if (k === 'fundamento_tipo') return LIC_FUND[v] || v
  if (k === 'publicacoes') return Object.entries(v).map(([a, b]) => `${a.toUpperCase()}: ${b}`).join('; ') || '—'
  if (k === 'empresas') return Array.isArray(v) && v.length ? v.map(e => e.empresa + (e.proposta ? ' (propôs)' : '')).join(', ') : 'nenhuma'
  return String(v)
}
// histórico de correções de uma rodada (lido de tdr_licitacao_correcoes)
function licCorrHist (r) {
  const cs = (licEst.corr[r.id] || []).filter(c => c.tipo === 'correcao')
  if (!cs.length) return ''
  return `<details class="td-lic-corr"><summary>Registro corrigido ${cs.length === 1 ? '1 vez' : cs.length + ' vezes'} · última em ${esc(fmtData(cs[cs.length - 1].criado_em))}</summary>
    <ul class="td-lic-hist">${cs.map(c => `<li><b>${esc(licDtHr(c.criado_em))}</b> · ${esc(c.quem?.nome_completo || '—')} — ${esc(c.motivo)}
      <ul class="td-lic-corr-campos">${Object.entries(c.campos || {}).map(([k, d]) => `<li>${esc(LIC_CAMPO[k] || k)}: <span class="td-lic-antes">${esc(licValorCorr(k, d?.antes))}</span> → <b>${esc(licValorCorr(k, d?.depois))}</b></li>`).join('')}</ul></li>`).join('')}</ul></details>`
}
// botões do super_admin numa rodada; anular só a última rodada válida de TDR em licitação, sem medida
function licBotoesSuper (r) {
  if (!licSuper() || r.anulada) return ''
  const ultima = !licEst.rodadas.some(x => x.rodada > r.rodada && !x.anulada)
  const podeAnular = ultima && tdrAtual && tdrAtual.status === 'em_licitacao' && !r.medida
  return `<button class="btn btn-sm btn-secondary" onclick="licAbrirCorrigir('${esc(r.id)}')">${tdIc('editar')}Corrigir registro</button>` +
    (podeAnular ? `<button class="btn btn-sm td-btn-perigo" onclick="licAbrirAnular('${esc(r.id)}')">${tdIc('xcirc')}Anular rodada</button>` : '')
}

function licBloco (t) {
  const R = licEst.rodadas
  if (!R.length) return ''
  const atual = licAtual()
  const anteriores = R.filter(r => r !== atual)
  let h = ''
  if (atual) {
    const r = atual, cl = licClasse(r.modalidade), emps = licEst.empresas[r.id] || [], pr = licEst.prorr[r.id] || []
    const venceu = r.prazo_em && new Date(r.prazo_em) <= new Date()
    let estado
    if (r.situacao !== 'aberta') estado = `<span class="td-selo td-lic-ruim">${esc(licSitTexto(r))} · definir medida</span>`
    else if (!r.prazo_em) estado = cl === 'inexigibilidade' ? '<span class="td-selo td-lic-aberta">Aguardando a proposta</span>'
      : `<span class="td-selo td-lic-aberta">${licDireta(cl) ? 'Aguardando as cotações (sem prazo)' : 'Prazo não informado'}</span>`
    else if (venceu) estado = `<span class="td-selo td-lic-ruim">Prazo encerrado em ${esc(licDtHr(r.prazo_em))} · registrar resultado</span>`
    else estado = `<span class="td-selo ${licDias(r.prazo_em) <= 2 ? 'td-lic-vence' : 'td-lic-aberta'}">Propostas até ${esc(licDtHr(r.prazo_em))} · ${licDias(r.prazo_em)} dia(s)</span>`
    const dados = [
      r.numero_processo ? `<span>Processo <b class="td-mono">${esc(r.numero_processo)}</b></span>` : '',
      r.dt_abertura ? `<span>Aberta em <b>${fmtData(r.dt_abertura)}</b></span>` : '',
      r.edital_url && licUrlOk(r.edital_url) ? `<a href="${esc(r.edital_url)}" target="_blank" rel="noopener noreferrer">${tdIc('link')}${licCotacao(cl) ? 'Aviso / pedido de cotação' : 'Edital publicado'}</a>` : '',
      ...['undb', 'ungm'].map(k => r.publicacoes?.[k] && licUrlOk(r.publicacoes[k]) ? `<a href="${esc(r.publicacoes[k])}" target="_blank" rel="noopener noreferrer">${tdIc('link')}${k.toUpperCase()}</a>` : ''),
      r.publicacoes?.jornal ? `<span>Jornal: <b>${esc(r.publicacoes.jornal)}</b></span>` : '',
      r.prazo_original && r.prazo_em && r.prazo_original !== r.prazo_em ? `<span>Prazo original ${esc(licDtHr(r.prazo_original))}</span>` : '',
    ].filter(Boolean).join('')
    const faixa = r.justificativa_faixa ? `<div class="td-lic-fund"><b>Abaixo da faixa de valor</b>${r.faixa_sugerida ? ` (a UNESCO pede ${esc(r.faixa_sugerida)})` : ''}<div>${esc(r.justificativa_faixa)}</div></div>` : ''
    const fund = r.fundamento_tipo || r.fundamento || r.justificativa ? `<div class="td-lic-fund">
        ${r.fundamento_tipo ? `<b>${esc(LIC_FUND[r.fundamento_tipo] || r.fundamento_tipo)}</b>` : ''}${r.fundamento ? `${r.fundamento_tipo ? ' · ' : '<b>Fundamento:</b> '}${esc(r.fundamento)}` : ''}
        ${r.justificativa ? `<div>${esc(r.justificativa)}</div>` : ''}</div>` : ''
    const prorr = pr.length ? `<div class="td-lic-sub">Prorrogações</div><ul class="td-lic-hist">${pr.map(p => `<li>${esc(licDtHr(p.prazo_anterior))} → <b>${esc(licDtHr(p.prazo_novo))}</b> · ${esc(p.motivo)}
        ${p.aviso_url && licUrlOk(p.aviso_url) ? ` · <a href="${esc(p.aviso_url)}" target="_blank" rel="noopener noreferrer">aviso</a>` : ''} <span class="td-peq">(${esc(p.quem?.nome_completo || '—')}, ${fmtData(p.criado_em)})</span></li>`).join('')}</ul>` : ''
    const incompleto = r.situacao === 'aberta' && ((LIC_REGRA[cl].prazo === 'obr' && !r.prazo_em) || r.modalidade === 'Não informada')
    const podeRes = r.situacao === 'aberta' && (!r.prazo_em || venceu)
    const acoesLic = !licEst.pode ? '' : r.situacao === 'aberta'
      ? `<button class="btn btn-sm btn-secondary" onclick="licAbrirEditar()">${tdIc('editar')}Editar dados e lista curta</button>
         ${cl !== 'inexigibilidade' && r.prazo_em ? `<button class="btn btn-sm btn-secondary" onclick="licAbrirProrrogar()">${tdIc('calendario')}Prorrogar prazo</button>` : ''}
         <button class="btn btn-sm ${podeRes ? 'btn-primary' : 'btn-secondary'}" onclick="licAbrirResultado()" ${podeRes ? '' : `disabled title="Disponível depois de ${esc(licDtHr(r.prazo_em))}"`}>${tdIc('check')}Registrar resultado</button>`
      : `<button class="btn btn-sm btn-primary" onclick="licAbrirRelancar()">${tdIc('desfazer')}Relançar (nova rodada)</button>
         ${['super_admin', 'coordenacao'].includes(appState.perfil) ? `<button class="btn btn-sm td-btn-perigo" onclick="licPedirCancelamento()">${tdIc('xcirc')}Pedir cancelamento do TDR</button>` : ''}`
    const acoes = acoesLic + licBotoesSuper(r)
    h += `<section class="td-lic${r.situacao === 'aberta' ? '' : ' ruim'}" aria-label="Licitação">
      <div class="td-lic-h"><b>${r.rodada}ª rodada · ${esc(r.modalidade)}</b>${estado}${r.retroativo ? '<span class="td-selo td-lic-retro" title="Lançada depois de encerrada: sem aviso à equipe nem tarefa de contato">Registro de licitação já encerrada</span>' : ''}</div>
      ${incompleto ? `<div class="td-lic-aviso">${tdIc('alerta')}Complete os dados desta licitação (${[r.modalidade === 'Não informada' ? 'modalidade' : '', LIC_REGRA[cl].prazo === 'obr' && !r.prazo_em ? 'prazo para propostas' : ''].filter(Boolean).join(', ')}) em "Editar dados e lista curta".</div>` : ''}
      ${dados ? `<div class="td-lic-dados">${dados}</div>` : ''}
      ${faixa}${fund}
      ${r.situacao !== 'aberta' ? `<div class="td-lic-res">${r.n_propostas ? `<b>${r.n_propostas} proposta(s)</b> · ` : ''}${esc(r.resultado_obs || '')}
        <span class="td-peq"> — registrado ${r.resultado_em ? 'em ' + fmtData(r.resultado_em) : ''}${r.registrou ? ' por ' + esc(r.registrou.nome_completo) : ''}</span>
        <div class="td-peq" style="margin-top:4px">Escolha a medida: relançar (abre a próxima rodada, dá para trocar a modalidade e ampliar a lista) ou pedir o cancelamento do TDR.</div></div>` : ''}
      <div class="td-lic-sub">${cl === 'inexigibilidade' ? 'Empresa' : licCotacao(cl) ? 'Empresas consultadas' : 'Lista curta'}${emps.length ? ` (${emps.length})` : ''}</div>
      ${licTabelaEmpresas(emps, r.situacao !== 'aberta')}
      ${cl !== 'inexigibilidade' && emps.filter(e => e.convidada).length > 0 && emps.filter(e => e.convidada).length < 3 && r.situacao === 'aberta' ? `<div class="td-peq td-lic-alerta">${tdIc('alerta')}Menos de 3 empresas na lista — a competição pode ficar fraca.</div>` : ''}
      ${prorr}
      ${licCorrHist(r)}
      ${acoes ? `<div class="td-lin td-lic-ac">${acoes}</div>` : ''}
    </section>`
  }
  if (anteriores.length) {
    h += `<details class="td-lic-ant"><summary>Rodadas anteriores (${anteriores.length})</summary><ul class="td-lic-hist">${anteriores.map(r => {
      const emps = licEst.empresas[r.id] || []
      const prop = emps.filter(e => e.apresentou_proposta).map(e => e.empresa)
      if (r.anulada) {
        return `<li class="td-lic-li-anulada"><b>${r.rodada}ª · ${esc(r.modalidade)}</b> <span class="td-selo td-lic-anulada">Anulada</span>
          <div class="td-peq">Lançada por engano — anulada em ${esc(fmtData(r.anulada_em))}${r.anulou ? ' por ' + esc(r.anulou.nome_completo) : ''}: ${esc(r.anulada_motivo || '')}</div></li>`
      }
      const sup = licBotoesSuper(r)
      return `<li><b>${r.rodada}ª · ${esc(r.modalidade)}</b> — ${esc(licSitTexto(r))}${r.n_propostas ? ` (${r.n_propostas} proposta(s)${prop.length ? ': ' + esc(prop.join(', ')) : ''})` : ''}
        · ${emps.filter(e => e.convidada).length} convidada(s)${(licEst.prorr[r.id] || []).length ? ` · ${(licEst.prorr[r.id] || []).length} prorrogação(ões)` : ''}
        ${r.medida ? ` · medida: <b>${r.medida === 'relancada' ? 'relançada' : r.medida === 'cancelamento' ? 'cancelamento' : 'contrato registrado'}</b>${r.medida_motivo ? ' — ' + esc(r.medida_motivo) : ''}` : ''}
        ${r.resultado_obs ? `<div class="td-peq">${esc(r.resultado_obs)}</div>` : ''}
        ${licCorrHist(r)}
        ${sup ? `<div class="td-lin td-lic-ac">${sup}</div>` : ''}</li>`
    }).join('')}</ul></details>`
  }
  return h
}

// ── janela Enviar para licitação / Editar dados ──────────────────────────
// Rodada nova: só as modalidades da UNESCO. Editando: mostra a da rodada (pode ser antiga).
function licOpcoesModalidade (atual) {
  const pj = licForm.ori && licForm.ori.tipo && licForm.ori.tipo !== 'PF'
  const ops = licForm.modo !== 'novo' ? [...new Set([...(atual && atual !== 'Não informada' ? [atual] : []), ...LIC_UNESCO])] : LIC_UNESCO
  return `<option value="">Selecionar modalidade…</option>${ops.map(o => {
    const so = o === 'Seleção de consultor individual' && pj
    return `<option value="${esc(o)}"${o === atual ? ' selected' : ''}${so ? ' disabled' : ''}>${esc(o)}${so ? ' (só TDR de pessoa física)' : ''}</option>`
  }).join('')}`
}
async function abrirLicitacao () {
  if (!tdrAtual) return
  // nova rodada: reaproveita a lista curta da rodada anterior (relançamento)
  const ant = licEst.rodadas.slice(-1)[0]
  licForm = { modo: 'novo', rodada: null, ori: null,
    empresas: ant ? (licEst.empresas[ant.id] || []).filter(e => e.convidada).map(e => ({ empresa: e.empresa, contato: e.contato, telefone: e.telefone, email: e.email, fornecedor_id: e.fornecedor_id })) : [] }
  // faixa da UNESCO pelo valor do TDR e aviso de fracionamento (só orientação; quem decide é o banco)
  try { const { data } = await db.rpc('fn_lic_orientacao', { p_tdr: tdrAtual.id }); licForm.ori = data || null } catch (e) { licForm.ori = null }
  document.getElementById('lic-tit').textContent = 'Enviar para licitação'
  document.getElementById('lic-intro').innerHTML = `O TDR aprovado avança para <strong>Em Licitação</strong>${ant ? ` (${ant.rodada + 1}ª rodada; a lista curta da rodada anterior já vem preenchida)` : ''}. Os campos mudam conforme a modalidade da UNESCO. Licitação que já se encerrou também pode ser lançada: informe as datas reais e depois registre o resultado.`
  const sel = document.getElementById('lic-modalidade')
  sel.innerHTML = licOpcoesModalidade(licForm.ori?.sugerida || '')
  sel.disabled = false
  document.getElementById('lic-outro-wrap').style.display = 'none'
  document.getElementById('lic-ok').innerHTML = `${tdIc('seta')}Confirmar licitação`
  licRenderCampos({})
  document.getElementById('modal-licitacao').classList.add('aberto')
}
function licAbrirEditar () {
  const r = licAtual(); if (!r) return
  licForm = { modo: 'editar', rodada: r, ori: null, empresas: (licEst.empresas[r.id] || []).filter(e => e.convidada).map(e => ({ ...e })) }
  document.getElementById('lic-tit').textContent = `Editar dados da ${r.rodada}ª rodada`
  document.getElementById('lic-intro').innerHTML = 'Corrija os dados ou a lista curta. O prazo, depois de informado, só muda por <strong>Prorrogar prazo</strong> (fica no histórico).'
  const sel = document.getElementById('lic-modalidade')
  sel.innerHTML = licOpcoesModalidade(r.modalidade); sel.disabled = true
  document.getElementById('lic-outro-wrap').style.display = 'none'
  document.getElementById('lic-ok').innerHTML = `${tdIc('salvar')}Salvar`
  licRenderCampos({ ...r, _pub: r.publicacoes || {} })
  document.getElementById('modal-licitacao').classList.add('aberto')
}
function toggleModalidadeOutro () { licRenderCampos(licLerCampos(true)) }
function licModalidade () { return document.getElementById('lic-modalidade').value }

// modalidade escolhida abaixo da faixa de valor (TDR PJ) ⇒ justificativa obrigatória (igual a fn_lic_enviar)
function licAbaixoFaixa (cl) {
  const o = licForm.ori
  // na correção a regra só vale quando a modalidade muda (como em fn_lic_corrigir)
  const confere = licForm.modo === 'novo' || (licForm.modo === 'corrigir' && licModalidade() !== licForm.rodada?.modalidade)
  return confere && o && o.confere_faixa && o.faixa && LIC_NIVEL[cl] && LIC_NIVEL[o.faixa] && LIC_NIVEL[cl] < LIC_NIVEL[o.faixa]
}
// dias corridos entre a abertura (ou hoje) e o encerramento, no fuso do Acre
function licDiasPrazo (abertura, prazoIso) {
  const base = abertura || licDiaAcre(Date.now())
  return Math.round((new Date(licDiaAcre(prazoIso) + 'T12:00:00Z') - new Date(base + 'T12:00:00Z')) / 864e5)
}
// aviso ao vivo do prazo: já passou (registro retroativo) ou menor que o mínimo da modalidade
function licPrazoAviso () {
  const el = document.getElementById('lic-pz-aviso'); if (!el) return
  const cl = licClasse(licModalidade()), rg = LIC_REGRA[cl] || {}
  const d = document.getElementById('lic-pz-d')?.value, hh = document.getElementById('lic-pz-h')?.value
  const ab = document.getElementById('lic-data')?.value || ''
  let msg = '', retro = false
  if (d && !document.getElementById('lic-pz-d').disabled) {
    const iso = licIso(d, hh)
    const corr = licForm.modo === 'corrigir'
    if (ab && ab > d) msg = 'A data de abertura é depois do encerramento.'
    else if (corr) {
      // correção: só vale o prazo mínimo se o novo prazo for futuro, mudou e a rodada não foi lançada já encerrada
      const r = licForm.rodada, mudou = !r.prazo_em || new Date(iso).getTime() !== new Date(r.prazo_em).getTime()
      if (mudou && !r.retroativo && new Date(iso) > new Date() && rg.min && licDiasPrazo(ab, iso) < rg.min) msg = `Na ${licModalidade()} o prazo é de no mínimo ${rg.min} dias corridos a partir da abertura.`
    } else if (new Date(iso) <= new Date()) {
      retro = true
      msg = 'Prazo já encerrado: a licitação será registrada como já encerrada, sem aviso à equipe nem tarefa de contatar as empresas. Depois de confirmar, registre o resultado.'
    } else if (rg.min && licDiasPrazo(ab, iso) < rg.min) msg = `Na ${licModalidade()} o prazo é de no mínimo ${rg.min} dias corridos a partir da abertura.`
  }
  el.innerHTML = msg ? (retro ? tdIc('info') : tdIc('alerta')) + esc(msg) : ''
  el.hidden = !msg
  el.classList.toggle('td-lic-info', retro)
}

function licRenderCampos (v) {
  const sel = document.getElementById('lic-modalidade').value
  const mod = licModalidade(), cl = licClasse(mod === '' ? '__nada' : mod), rg = LIC_REGRA[cl]
  const box = document.getElementById('lic-campos')
  const ori = licForm.ori
  const oriHtml = ori && licForm.modo !== 'editar' ? `<div class="td-lic-fund td-lic-ori">${ori.tipo === 'PF'
      ? `TDR de pessoa física: a UNESCO indica a <b>Seleção de consultor individual</b>.`
      : ori.faixa_nome ? `Pelo valor do TDR (${esc(licUsd(ori.valor_usd))}) a UNESCO indica <b>${esc(ori.faixa_nome)}</b>.` : 'O TDR não tem valor em US$: a faixa da UNESCO não pôde ser calculada.'}
      ${cl === 'direta' && ori.fracionamento?.tdrs?.length ? `<div class="td-lic-alerta">${tdIc('alerta')}Nesta atividade já houve contratação direta nos últimos 12 meses (${esc(ori.fracionamento.tdrs.join(', '))}; ${esc(licUsd(ori.fracionamento.outros_usd))} somados). Cuidado com o fracionamento da despesa.</div>` : ''}</div>` : ''
  if (!sel) { box.innerHTML = oriHtml + '<p class="td-peq">Escolha a modalidade para ver os campos.</p>'; return }
  const editando = licForm.modo === 'editar', r = licForm.rodada, corrigindo = licForm.modo === 'corrigir'
  const prazoTrav = editando && r && r.prazo_em
  const pz = v.prazo_em ? new Date(v.prazo_em) : null
  const pzD = v._pzD ?? (pz ? licDiaAcre(pz) : '')
  const pzH = v._pzH ?? (pz ? pz.toLocaleTimeString('pt-BR', { timeZone: 'America/Rio_Branco', hour: '2-digit', minute: '2-digit' }) : '17:00')
  const ob = s => s === 'obr' ? ' <span class="obrig">*</span>' : ' <span class="td-peq">(opcional)</span>'
  const pub = v._pub || {}
  let h = oriHtml + (LIC_DICA[cl] && licForm.modo === 'novo' ? `<p class="td-peq" style="margin:0 0 12px">${esc(LIC_DICA[cl])}</p>` : '')
  if (licAbaixoFaixa(cl)) {
    h += `<div class="form-group"><label class="form-label" for="lic-jfaixa">Por que usar ${esc(mod)} e não ${esc(ori.faixa_nome)} <span class="obrig">*</span></label>
      <textarea class="form-control" id="lic-jfaixa" rows="3" placeholder="Pelo valor do TDR a UNESCO pede ${esc(ori.faixa_nome)}. Explique a escolha (mínimo 30 caracteres).">${esc(v.justificativa_faixa || '')}</textarea></div>`
  } else if (corrigindo && r.justificativa_faixa) {
    h += `<div class="form-group"><label class="form-label" for="lic-jfaixa">Justificativa da faixa de valor</label>
      <textarea class="form-control" id="lic-jfaixa" rows="3">${esc(v.justificativa_faixa || '')}</textarea></div>`
  }
  h += `<div class="grid-2">
    <div class="form-group"><label class="form-label" for="lic-processo">Nº do processo</label>
      <input class="form-control" type="text" id="lic-processo" placeholder="Ex.: 0001/2026" value="${esc(v.numero_processo || '')}"></div>
    <div class="form-group"><label class="form-label" for="lic-data">Data de abertura</label>
      <input class="form-control" type="date" id="lic-data" value="${esc(v.dt_abertura || '')}" oninput="licPrazoAviso()"></div></div>`
  if (cl === 'dispensa') {
    h += `<div class="form-group"><label class="form-label" for="lic-fund">Fundamento legal <span class="obrig">*</span></label>
      <input class="form-control" type="text" id="lic-fund" placeholder="Ex.: dispensa por valor (art. 75, II) / emergência" value="${esc(v.fundamento || '')}"></div>`
  }
  if (cl === 'inexigibilidade') {
    h += `<fieldset class="form-group td-lic-op"><legend class="form-label">Fundamento <span class="obrig">*</span></legend>
      ${Object.entries(LIC_FUND).map(([k, l]) => `<label><input type="radio" name="lic-ftipo" value="${k}"${v.fundamento_tipo === k ? ' checked' : ''} onchange="licRenderCampos(licLerCampos(true))"> ${esc(l)}</label>`).join('')}</fieldset>
      ${v.fundamento_tipo === 'outro' ? `<div class="form-group"><label class="form-label" for="lic-fund">Qual fundamento <span class="obrig">*</span></label>
        <input class="form-control" type="text" id="lic-fund" value="${esc(v.fundamento || '')}"></div>` : ''}
      <div class="form-group"><label class="form-label" for="lic-just">Justificativa <span class="obrig">*</span></label>
        <textarea class="form-control" id="lic-just" rows="3" placeholder="Por que só esta empresa pode executar o objeto (mínimo 30 caracteres)">${esc(v.justificativa || '')}</textarea></div>`
  }
  if (rg.edital !== 'nao') {
    h += `<div class="form-group"><label class="form-label" for="lic-edital">${licCotacao(cl) ? 'Link do aviso ou do pedido de cotação' : 'Link da publicação do edital'}${ob(rg.edital)}</label>
      <input class="form-control" type="url" id="lic-edital" placeholder="https://…" value="${esc(v.edital_url || '')}">
      ${rg.edital === 'rec' ? `<div class="td-peq">O guia da UNESCO pede a ${cl === 'rfq' ? 'divulgação na internet' : 'publicação do edital'}; se tiver o link, informe.</div>` : ''}</div>`
  }
  if (rg.pub) {
    h += `<div class="td-lic-sub">Publicações da concorrência internacional <span class="td-peq">(opcionais)</span></div>
      <div class="form-group"><label class="form-label" for="lic-pub-jornal">Jornal de grande circulação nacional e data</label>
        <input class="form-control" type="text" id="lic-pub-jornal" placeholder="Ex.: Folha de S.Paulo, 10/03/2026" value="${esc(pub.jornal || '')}"></div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="lic-pub-undb">Link no UNDB</label>
          <input class="form-control" type="url" id="lic-pub-undb" placeholder="https://…" value="${esc(pub.undb || '')}"></div>
        <div class="form-group"><label class="form-label" for="lic-pub-ungm">Link no UNGM</label>
          <input class="form-control" type="url" id="lic-pub-ungm" placeholder="https://…" value="${esc(pub.ungm || '')}"></div></div>`
  }
  if (rg.prazo !== 'nao') {
    h += `<div class="form-group"><label class="form-label" for="lic-pz-d">${licCotacao(cl) ? 'Cotações até' : 'Propostas até'} (encerramento)${ob(rg.prazo)}</label>
      <div class="td-lic-pz"><input class="form-control" type="date" id="lic-pz-d" value="${esc(pzD)}"${prazoTrav ? ' disabled' : ''} oninput="licPrazoAviso()">
      <input class="form-control" type="time" id="lic-pz-h" value="${esc(pzH)}"${prazoTrav ? ' disabled' : ''} oninput="licPrazoAviso()"><span class="td-peq">hora do Acre</span></div>
      ${prazoTrav ? '<div class="td-peq">Para mudar, use "Prorrogar prazo".</div>' : corrigindo ? '<div class="td-peq">Corrigir o prazo não conta como prorrogação: use só quando a data foi lançada errada. Prazo adiado de verdade = "Prorrogar prazo".</div>' : rg.prazo === 'opc' ? '<div class="td-peq">Sem prazo, o sistema cria a tarefa de registrar o resultado com 15 dias.</div>' : `<div class="td-peq">Pode ser uma data que já passou. Com data futura, dois dias antes o sistema avisa e, no vencimento, cria a tarefa de registrar o resultado.${rg.min ? ` Mínimo de ${rg.min} dias corridos da abertura.` : ''}</div>`}
      <div class="td-peq td-lic-alerta" id="lic-pz-aviso" role="status" hidden></div></div>`
  }
  // modalidade sem prazo (direta, fonte única): marcar quando já se encerrou
  if (licForm.modo === 'novo' && rg.prazo !== 'obr') {
    h += `<div class="form-group td-lic-op"><label><input type="checkbox" id="lic-retro"${v.retroativo ? ' checked' : ''}>
      <span>Contratação já encerrada: só registrar (sem aviso à equipe nem tarefa). Depois de confirmar, registre o resultado.</span></label></div>`
  }
  const tit = cl === 'inexigibilidade' ? 'Empresa (exatamente uma)' : licCotacao(cl) ? 'Empresas consultadas' : 'Lista curta de possíveis fornecedores'
  h += `<div class="td-lic-sub">${tit}${rg.lista === 'obr' ? ' <span class="obrig">*</span>' : ''}</div>
    <div id="lic-emps"></div>
    <div class="td-lin" style="margin-top:8px">
      <button type="button" class="btn btn-sm btn-secondary" onclick="licAddEmpresa()" id="lic-add">${tdIc('mais')}Adicionar empresa</button>
      <select class="form-control td-lic-forn" id="lic-forn" onchange="licAddFornecedor(this)" aria-label="Buscar no cadastro de fornecedores"><option value="">Buscar no cadastro de fornecedores…</option></select>
    </div>
    <div class="td-peq td-lic-alerta" id="lic-emp-aviso" hidden></div>`
  if (corrigindo) h += licCamposCorrecao(v, cl)
  box.innerHTML = h
  licPrazoAviso()
  licRenderEmpresas()
  licCarregarForn()
}
function licRenderEmpresas () {
  const el = document.getElementById('lic-emps'); if (!el) return
  const cl = licClasse(licModalidade())
  const sitC = licForm.modo === 'corrigir' ? document.getElementById('lic-c-sit')?.value : ''
  const comProp = sitC === 'com_propostas' || sitC === 'fracassada'
  el.innerHTML = licForm.empresas.length ? licForm.empresas.map((e, i) => `<div class="td-lic-linha${comProp ? ' td-lic-linha-prop' : ''}">
      <input class="form-control" type="text" data-i="${i}" data-k="empresa" placeholder="Empresa *" value="${esc(e.empresa || '')}" aria-label="Empresa">
      <input class="form-control" type="text" data-i="${i}" data-k="contato" placeholder="Contato de referência" value="${esc(e.contato || '')}" aria-label="Contato de referência">
      <input class="form-control" type="tel" data-i="${i}" data-k="telefone" placeholder="Telefone" value="${esc(e.telefone || '')}" aria-label="Telefone">
      <input class="form-control" type="email" data-i="${i}" data-k="email" placeholder="E-mail" value="${esc(e.email || '')}" aria-label="E-mail">
      ${comProp ? `<label class="td-lic-prop"${e.id ? '' : ' title="Empresa nova: salve a correção e corrija de novo para marcar a proposta"'}><input type="checkbox" data-i="${i}" data-prop${e.apresentou_proposta ? ' checked' : ''}${e.id ? '' : ' disabled'}> Propôs</label>` : ''}
      <button type="button" class="btn btn-sm btn-secondary td-lic-x" onclick="licTirarEmpresa(${i})" aria-label="Tirar ${esc(e.empresa || 'empresa')} da lista">${tdIc('fechar')}</button>
    </div>`).join('') : '<div class="td-peq">Nenhuma empresa ainda.</div>'
  el.querySelectorAll('input[data-prop]').forEach(inp => inp.addEventListener('change', () => { licForm.empresas[+inp.dataset.i].apresentou_proposta = inp.checked }))
  el.querySelectorAll('input[data-k]').forEach(inp => inp.addEventListener('input', () => {
    licForm.empresas[+inp.dataset.i][inp.dataset.k] = inp.value; licAvisoEmpresas()
  }))
  const add = document.getElementById('lic-add'), forn = document.getElementById('lic-forn')
  const cheio = cl === 'inexigibilidade' && licForm.empresas.length >= 1
  if (add) add.disabled = cheio
  if (forn) forn.disabled = cheio
  licAvisoEmpresas()
}
function licAvisoEmpresas () {
  const el = document.getElementById('lic-emp-aviso'); if (!el) return
  const cl = licClasse(licModalidade()), n = licForm.empresas.filter(e => (e.empresa || '').trim()).length
  const msg = cl === 'inexigibilidade' ? (n !== 1 ? 'Informe exatamente uma empresa.' : '')
    : n < 3 ? `${n ? 'Só ' + n + ' empresa(s)' : 'Nenhuma empresa'} na lista — com menos de 3 a competição pode ficar fraca.` : ''
  el.innerHTML = msg ? tdIc('alerta') + esc(msg) : ''; el.hidden = !msg
}
function licAddEmpresa () { licForm.empresas.push({ empresa: '' }); licRenderEmpresas(); const ins = document.querySelectorAll('#lic-emps input[data-k="empresa"]'); ins[ins.length - 1]?.focus() }
function licTirarEmpresa (i) { licForm.empresas.splice(i, 1); licRenderEmpresas() }
async function licCarregarForn () {
  const sel = document.getElementById('lic-forn'); if (!sel) return
  if (!licFornDir) { const { data } = await db.rpc('fn_fornecedores_diretorio'); licFornDir = (data || []).filter(f => f.ativo !== false) }
  sel.innerHTML = '<option value="">Buscar no cadastro de fornecedores…</option>' +
    licFornDir.map(f => `<option value="${f.id}">${esc(f.nome)}${f.tipo ? ' (' + esc(f.tipo) + ')' : ''}</option>`).join('')
}
function licAddFornecedor (sel) {
  const f = (licFornDir || []).find(x => x.id === sel.value); sel.value = ''
  if (!f) return
  if (licForm.empresas.some(e => e.fornecedor_id === f.id)) { toast('Esta empresa já está na lista.', 'info'); return }
  licForm.empresas.push({ empresa: f.nome, fornecedor_id: f.id }); licRenderEmpresas()
}
// lê o formulário; leve=true não valida (usado ao redesenhar)
function licLerCampos () {
  const g = id => document.getElementById(id)
  const ft = document.querySelector('input[name="lic-ftipo"]:checked')
  return {
    numero_processo: g('lic-processo')?.value.trim() || '', dt_abertura: g('lic-data')?.value || '',
    edital_url: licUrlNorm(g('lic-edital')?.value), fundamento: g('lic-fund')?.value.trim() || '',
    fundamento_tipo: ft ? ft.value : '', justificativa: g('lic-just')?.value.trim() || '',
    _pzD: g('lic-pz-d')?.value ?? '', _pzH: g('lic-pz-h')?.value ?? '17:00',
    justificativa_faixa: g('lic-jfaixa')?.value.trim() || '', retroativo: !!g('lic-retro')?.checked,
    _pub: { jornal: g('lic-pub-jornal')?.value.trim() || '', undb: licUrlNorm(g('lic-pub-undb')?.value), ungm: licUrlNorm(g('lic-pub-ungm')?.value) },
    _sit: g('lic-c-sit')?.value, _n: g('lic-c-n')?.value, _obs: g('lic-c-obs')?.value, _motivo: g('lic-c-motivo')?.value,
  }
}

async function salvarLicitacao () {
  if (!tdrAtual) return
  if (licForm.modo === 'corrigir') return licSalvarCorrecao()
  const erro = (m, campo) => licMostrarErro('lic-erro', m, campo)
  erro('')
  const mod = licModalidade()
  if (!mod) { erro('Escolha a modalidade.', 'lic-modalidade'); return }
  const cl = licClasse(mod), rg = LIC_REGRA[cl], v = licLerCampos()
  const emps = licForm.empresas.map(e => ({ ...e, empresa: (e.empresa || '').trim() })).filter(e => e.empresa || e.contato || e.email || e.telefone)
  if (emps.some(e => e.empresa.length < 2)) { erro('Informe o nome de cada empresa da lista (ou tire a linha vazia).'); return }
  if (emps.some(e => e.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email.trim()))) { erro('Há e-mail inválido na lista.'); return }
  if (v.edital_url && !licUrlOk(v.edital_url)) { erro('O link do edital deve ser o endereço completo, começando com http:// ou https://.', 'lic-edital'); return }
  if (rg.pub) {
    if (v._pub.undb && !licUrlOk(v._pub.undb)) { erro('O link do UNDB deve ser o endereço completo, começando com http:// ou https://.', 'lic-pub-undb'); return }
    if (v._pub.ungm && !licUrlOk(v._pub.ungm)) { erro('O link do UNGM deve ser o endereço completo, começando com http:// ou https://.', 'lic-pub-ungm'); return }
  }
  if (licAbaixoFaixa(cl) && v.justificativa_faixa.length < 30) {
    erro(`Pelo valor do TDR a UNESCO pede ${licForm.ori.faixa_nome}. Explique por que usar ${mod} (mínimo 30 caracteres).`, 'lic-jfaixa'); return
  }
  const prazo = rg.prazo !== 'nao' && v._pzD ? licIso(v._pzD, v._pzH) : null
  const temPrazo = licForm.modo === 'editar' && licForm.rodada?.prazo_em
  if (rg.prazo === 'obr' && !prazo && !temPrazo && licForm.modo === 'novo') { erro('Informe até quando as propostas são recebidas.', 'lic-pz-d'); return }
  // a data pode já ter passado (registro de licitação encerrada); só a abertura não pode ser depois do encerramento
  const fimPrazo = temPrazo ? licForm.rodada.prazo_em : prazo
  if (v.dt_abertura && fimPrazo && v.dt_abertura > licDiaAcre(fimPrazo)) { erro('A data de abertura é depois do encerramento das propostas.', 'lic-data'); return }
  const retro = (prazo && !temPrazo && new Date(prazo) <= new Date()) || (licForm.modo === 'editar' && licForm.rodada?.retroativo)
  if (prazo && !temPrazo && !retro && rg.min && licDiasPrazo(v.dt_abertura, prazo) < rg.min) {
    erro(`Na ${mod} o prazo para propostas é de no mínimo ${rg.min} dias corridos a partir da abertura.`, 'lic-pz-d'); return
  }
  if (rg.lista === 'obr' && !emps.length) { erro('Informe ao menos uma empresa consultada.'); return }
  if (rg.lista === 'uma' && emps.length !== 1) { erro('Na contratação por fonte única informe exatamente uma empresa.'); return }
  if (cl === 'dispensa' && v.fundamento.length < 5) { erro('Informe o fundamento legal da dispensa.', 'lic-fund'); return }
  if (cl === 'inexigibilidade') {
    if (!v.fundamento_tipo) { erro('Escolha o fundamento da contratação por fonte única.'); return }
    if (v.fundamento_tipo === 'outro' && v.fundamento.length < 5) { erro('Descreva o fundamento.', 'lic-fund'); return }
    if (v.justificativa.length < 30) { erro('Escreva a justificativa (mínimo 30 caracteres).', 'lic-just'); return }
  }
  const p = { modalidade: mod, numero_processo: v.numero_processo, dt_abertura: v.dt_abertura || null, edital_url: v.edital_url,
    fundamento: v.fundamento, fundamento_tipo: v.fundamento_tipo || null, justificativa: v.justificativa,
    empresas: emps.map(e => ({ id: e.id || null, empresa: e.empresa, contato: e.contato || '', telefone: e.telefone || '', email: (e.email || '').trim(), fornecedor_id: e.fornecedor_id || null })) }
  if (prazo && !temPrazo) p.prazo_em = prazo
  if (rg.pub) p.publicacoes = v._pub
  if (licAbaixoFaixa(cl)) p.justificativa_faixa = v.justificativa_faixa
  if (licForm.modo === 'novo' && !prazo && v.retroativo) p.retroativo = true
  const jaEncerrada = licForm.modo === 'novo' && (retro || p.retroativo)

  if (licForm.modo === 'editar') {
    const { error } = await db.rpc('fn_lic_editar', { p_rodada: licForm.rodada.id, p })
    if (error) { erro(msgCanc(error.message)); return }
    licEmailEdital(licForm.rodada.id)
    fecharModal('modal-licitacao'); toast('Dados da licitação salvos.', 'success')
    await licRecarregar(); return
  }
  const id = tdrAtual.id, numero = tdrAtual.numero
  fecharModal('modal-licitacao')
  pedirSenhaTDR('Enviar para licitação', `TDR ${numero} → Em Licitação · ${mod}`, async () => {
    const { data, error } = await db.rpc('fn_lic_enviar', { p_tdr: id, p })
    if (error) { toast('Não foi enviado: ' + msgCanc(error.message), 'error', 9000); document.getElementById('modal-licitacao').classList.add('aberto'); return }
    if (data?.tarefa_id) licEmailTarefa(data.tarefa_id)
    if (data?.retroativo || jaEncerrada) {
      // licitação que já se encerrou: abre o TDR e segue direto para o resultado
      toast('Licitação registrada como já encerrada (sem aviso à equipe). Agora registre o resultado.', 'success', 8000)
      fecharModal('modal-tdr'); await carregar(); await abrirTDR(id)
      if (licAtual()) licAbrirResultado()
      return
    }
    if (data?.rodada_id) licEmailEdital(data.rodada_id)
    toast(licDireta(cl) && !prazo
      ? 'TDR em contratação direta. Foi criada a tarefa de registrar o resultado (15 dias).'
      : 'TDR enviado para licitação. O sistema avisa 2 dias antes do prazo e cria a tarefa do resultado no vencimento.', 'success', 8000)
    fecharModal('modal-tdr'); await carregar()
  })
}

async function licRecarregar () {
  const id = tdrAtual?.id; if (!id) return
  await carregar(); await abrirTDR(id)
}
async function licEmailTarefa (tarefaId) {
  try {
    const { data: { session } } = await db.auth.getSession()
    await fetch(SUPABASE_URL + '/functions/v1/enviar-email-tarefa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || ''), apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ tarefa_id: tarefaId, evento: 'atribuicao', autor_id: appState.usuario.id }),
    })
  } catch (e) { console.error('e-mail da tarefa:', e) }
}

// Edital publicado: o banco já avisou no sino (e criou a tarefa de contatar a lista curta);
// a função manda o e-mail só do que o banco acabou de avisar — chamar sempre é seguro.
async function licEmailEdital (rodadaId) {
  try {
    const { data: { session } } = await db.auth.getSession()
    await fetch(SUPABASE_URL + '/functions/v1/enviar-email-tarefa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || ''), apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify({ evento: 'edital', rodada_id: rodadaId }),
    })
  } catch (e) { console.error('e-mail do edital:', e) }
}

// ── prorrogar ────────────────────────────────────────────────────────────
function licAbrirProrrogar () {
  const r = licAtual(); if (!r) return
  document.getElementById('lpr-sub').textContent = `${r.rodada}ª rodada · prazo atual ${licDtHr(r.prazo_em)}`
  // rodada lançada depois de encerrada: a prorrogação também já aconteceu — sugere a semana seguinte ao prazo atual
  const base = new Date((r.retroativo ? new Date(r.prazo_em).getTime() : Math.max(Date.now(), new Date(r.prazo_em).getTime())) + 7 * 864e5)
  document.getElementById('lpr-d').value = base.toLocaleDateString('en-CA', { timeZone: 'America/Rio_Branco' })
  document.getElementById('lpr-h').value = new Date(r.prazo_em).toLocaleTimeString('pt-BR', { timeZone: 'America/Rio_Branco', hour: '2-digit', minute: '2-digit' })
  document.getElementById('lpr-motivo').value = ''; document.getElementById('lpr-aviso').value = ''
  document.getElementById('lpr-erro').hidden = true
  document.getElementById('modal-lic-prorr').classList.add('aberto')
}
async function licProrrogar () {
  const r = licAtual(); if (!r) return
  const erro = (m, campo) => licMostrarErro('lpr-erro', m, campo)
  const d = document.getElementById('lpr-d').value, h = document.getElementById('lpr-h').value
  const mot = document.getElementById('lpr-motivo').value.trim(), aviso = document.getElementById('lpr-aviso').value.trim()
  if (!d) { erro('Informe o novo prazo.'); return }
  const novo = licIso(d, h)
  if (new Date(novo) <= new Date(r.prazo_em)) { erro('O novo prazo precisa ser depois do prazo atual.'); return }
  if (mot.length < 10) { erro('Informe o motivo (mínimo 10 caracteres).'); return }
  if (aviso && !licUrlOk(aviso)) { erro('O link do edital deve ser o endereço completo, começando com http:// ou https://.', 'lic-edital'); return }
  const { error } = await db.rpc('fn_lic_prorrogar', { p_rodada: r.id, p_prazo: novo, p_motivo: mot, p_aviso_url: aviso || null })
  if (error) { erro(msgCanc(error.message)); return }
  fecharModal('modal-lic-prorr'); toast('Prazo prorrogado para ' + licDtHr(novo) + '.', 'success')
  await licRecarregar()
}

// ── resultado ────────────────────────────────────────────────────────────
let licRes = { sit: '', novas: [] }
function licAbrirResultado () {
  const r = licAtual(); if (!r) return
  const cl = licClasse(r.modalidade)
  licRes = { sit: '', novas: [] }
  document.getElementById('lrs-sub').textContent = `${r.rodada}ª rodada · ${r.modalidade}${r.prazo_em ? ' · prazo encerrado em ' + licDtHr(r.prazo_em) : ''}`
  const ops = cl === 'inexigibilidade'
    ? [['com_propostas', 'Proposta recebida'], ['sem_proposta', 'Sem proposta (a empresa recusou ou não apresentou a documentação)']]
    : [['com_propostas', licCotacao(cl) ? 'Houve cotações' : 'Houve propostas'],
       ['deserta', licCotacao(cl) ? 'Nenhuma cotação recebida' : 'Não houve propostas (deserta)'],
       ['fracassada', 'Houve propostas, mas todas foram desclassificadas (fracassada)']]
  document.getElementById('lrs-ops').innerHTML = ops.map(([k, l]) => `<label><input type="radio" name="lrs-sit" value="${k}" onchange="licResSit(this.value)"> ${esc(l)}</label>`).join('')
  document.getElementById('lrs-det').innerHTML = ''
  document.getElementById('lrs-obs').value = ''
  document.getElementById('lrs-erro').hidden = true
  document.getElementById('modal-lic-res').classList.add('aberto')
}
function licResSit (sit) {
  licRes.sit = sit
  const r = licAtual(), cl = licClasse(r.modalidade), emps = (licEst.empresas[r.id] || []).filter(e => e.convidada)
  const el = document.getElementById('lrs-det')
  document.getElementById('lrs-obs-rot').innerHTML = ['deserta', 'fracassada', 'sem_proposta'].includes(sit) ? 'O que aconteceu <span class="obrig">*</span>' : 'Observação <span class="td-peq">(opcional)</span>'
  if (sit === 'deserta' || sit === 'sem_proposta') { el.innerHTML = '<p class="td-peq">Sem propostas. Depois de registrar, o sistema cria a tarefa "definir medida": relançar ou pedir o cancelamento do TDR.</p>'; return }
  el.innerHTML = `${cl === 'inexigibilidade' ? '' : `<div class="form-group"><label class="form-label" for="lrs-n">Quantas ${licCotacao(cl) ? 'cotações' : 'propostas'} foram recebidas <span class="obrig">*</span></label>
      <input class="form-control" type="number" min="1" step="1" id="lrs-n" style="max-width:140px"></div>`}
    <div class="td-lic-sub">Quais empresas apresentaram ${licCotacao(cl) ? 'cotação' : 'proposta'} <span class="td-peq">(sem valores)</span></div>
    <div class="td-lic-op">${emps.map(e => `<label><input type="checkbox" class="lrs-emp" value="${e.id}"${cl === 'inexigibilidade' ? ' checked' : ''}> ${esc(e.empresa)}</label>`).join('') || '<span class="td-peq">Nenhuma empresa na lista curta.</span>'}</div>
    <div id="lrs-novas"></div>
    ${cl === 'inexigibilidade' ? '' : `<button type="button" class="btn btn-sm btn-secondary" style="margin-bottom:12px" onclick="licResNova()">${tdIc('mais')}Empresa fora da lista</button>`}
    ${sit === 'fracassada' ? '<p class="td-peq" style="margin-top:8px">Fracassada também cria a tarefa "definir medida".</p>' : ''}`
  licResNovas()
}
function licResNova () { licRes.novas.push({ empresa: '' }); licResNovas() }
function licResNovas () {
  const el = document.getElementById('lrs-novas'); if (!el) return
  el.innerHTML = licRes.novas.map((e, i) => `<div class="td-lic-linha">
      <input class="form-control" type="text" data-i="${i}" data-k="empresa" placeholder="Empresa *" value="${esc(e.empresa || '')}" aria-label="Empresa">
      <input class="form-control" type="text" data-i="${i}" data-k="contato" placeholder="Contato" value="${esc(e.contato || '')}" aria-label="Contato">
      <input class="form-control" type="tel" data-i="${i}" data-k="telefone" placeholder="Telefone" value="${esc(e.telefone || '')}" aria-label="Telefone">
      <input class="form-control" type="email" data-i="${i}" data-k="email" placeholder="E-mail" value="${esc(e.email || '')}" aria-label="E-mail">
      <button type="button" class="btn btn-sm btn-secondary td-lic-x" onclick="licRes.novas.splice(${i},1);licResNovas()" aria-label="Tirar">${tdIc('fechar')}</button></div>`).join('')
  el.querySelectorAll('input[data-k]').forEach(inp => inp.addEventListener('input', () => { licRes.novas[+inp.dataset.i][inp.dataset.k] = inp.value }))
}
function licSalvarResultado () {
  const r = licAtual(); if (!r) return
  const cl = licClasse(r.modalidade)
  const erro = (m, campo) => licMostrarErro('lrs-erro', m, campo)
  document.getElementById('lrs-erro').hidden = true
  const sit = licRes.sit, obs = document.getElementById('lrs-obs').value.trim()
  if (!sit) { erro('Escolha o resultado.'); return }
  const marcadas = [...document.querySelectorAll('.lrs-emp:checked')].map(x => x.value)
  const novas = licRes.novas.map(e => ({ ...e, empresa: (e.empresa || '').trim() })).filter(e => e.empresa)
  let n = cl === 'inexigibilidade' ? 1 : parseInt(document.getElementById('lrs-n')?.value || '0', 10)
  if (sit === 'deserta' || sit === 'sem_proposta') n = 0
  else {
    if (!(n >= 1)) { erro('Informe quantas propostas foram recebidas.'); return }
    if (!marcadas.length && !novas.length) { erro('Marque ao menos uma empresa que apresentou proposta.'); return }
    if (marcadas.length + novas.length > n) { erro('Há mais empresas marcadas do que propostas.'); return }
  }
  if (sit !== 'com_propostas' && obs.length < 10) { erro('Descreva o que aconteceu (mínimo 10 caracteres).'); return }
  // RFP e concorrência internacional: a UNESCO pede no mínimo 3 propostas válidas (fn_lic_resultado)
  if (sit === 'com_propostas' && ['rfp', 'internacional'].includes(cl) && n < 3 && obs.length < 20) {
    erro(`A UNESCO pede no mínimo 3 propostas válidas na ${r.modalidade}. Com ${n} proposta(s), explique na observação por que a rodada segue (mínimo 20 caracteres) ou registre como fracassada.`, 'lrs-obs'); return
  }
  fecharModal('modal-lic-res')
  pedirSenhaTDR('Registrar resultado', `${r.rodada}ª rodada · ${licSitTexto({ ...r, situacao: sit })}`, async () => {
    const { data, error } = await db.rpc('fn_lic_resultado', { p_rodada: r.id, p_situacao: sit, p_n: n,
      p_empresas: sit === 'com_propostas' || sit === 'fracassada' ? marcadas : [], p_novas: sit === 'com_propostas' || sit === 'fracassada' ? novas : [], p_obs: obs })
    if (error) { toast('Resultado não registrado: ' + msgCanc(error.message), 'error', 9000); document.getElementById('modal-lic-res').classList.add('aberto'); return }
    if (data?.tarefa_medida_id) licEmailTarefa(data.tarefa_medida_id)
    toast(sit === 'com_propostas' ? 'Resultado registrado. Registre a contratação quando o contrato for assinado.'
      : 'Resultado registrado. Foi criada a tarefa "definir medida": relançar ou pedir o cancelamento.', 'success', 8000)
    await licRecarregar()
  })
}

// ── medida: relançar ou pedir cancelamento ───────────────────────────────
function licAbrirRelancar () {
  const r = licAtual(); if (!r) return
  document.getElementById('lrl-sub').textContent = `${r.rodada}ª rodada · ${r.modalidade} · ${licSitTexto(r)}`
  document.getElementById('lrl-motivo').value = ''
  document.getElementById('lrl-erro').hidden = true
  document.getElementById('modal-lic-rel').classList.add('aberto')
}
async function licRelancar () {
  const r = licAtual(); if (!r) return
  const mot = document.getElementById('lrl-motivo').value.trim()
  const erro = (m, campo) => licMostrarErro('lrl-erro', m, campo)
  if (mot.length < 10) { erro('Explique o que muda na nova rodada (mínimo 10 caracteres).'); return }
  const { error } = await db.rpc('fn_lic_relancar', { p_rodada: r.id, p_motivo: mot })
  if (error) { erro(msgCanc(error.message)); return }
  fecharModal('modal-lic-rel')
  toast('Rodada encerrada. O TDR voltou para Aprovado: preencha a próxima rodada.', 'success', 7000)
  await licRecarregar()
  abrirLicitacao()
}
function licPedirCancelamento () {
  const r = licAtual(); if (!r) return
  abrirCancelamento({ motivo_tipo: r.situacao === 'deserta' ? 'licitacao_deserta' : r.situacao === 'fracassada' ? 'licitacao_fracassada' : 'outro',
    justificativa: `${r.rodada}ª rodada (${r.modalidade}) ${licSitTexto(r).toLowerCase()}. ${r.resultado_obs || ''}`.trim() })
}

// ── corrigir registro / anular rodada (só super_admin) ───────────────────
// Corrigir = mesma janela do envio, modo 'corrigir': tudo editável (inclusive modalidade, prazo e, se
// houver, o resultado) + motivo. Só vão ao banco os campos que mudaram; o banco confere as regras da
// UNESCO, guarda antes/depois em tdr_licitacao_correcoes e não avisa ninguém.
async function licServidor (corpo) {
  const { data: { session } } = await db.auth.getSession()
  const res = await fetch(`${SUPABASE_URL}/functions/v1/tdr-fase`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (session?.access_token || '') },
    body: JSON.stringify(corpo),
  })
  return await res.json().catch(() => ({ ok: false, erro: 'Resposta inválida do servidor.' }))
}
async function licHash (rodadaId) {
  const { data, error } = await db.rpc('fn_lic_hash', { p_rodada: rodadaId })
  if (error || !data) { toast('Não foi possível conferir a licitação: ' + (error?.message || 'sem acesso'), 'error'); return null }
  return data
}

function licCamposCorrecao (v, cl) {
  const r = licForm.rodada
  let h = ''
  if (!['aberta', 'cancelada'].includes(r.situacao)) {
    const ops = cl === 'inexigibilidade'
      ? [['com_propostas', 'Proposta recebida'], ['sem_proposta', 'Sem proposta']]
      : [['com_propostas', licCotacao(cl) ? 'Houve cotações' : 'Houve propostas'], ['deserta', licCotacao(cl) ? 'Nenhuma cotação recebida' : 'Não houve propostas (deserta)'],
         ['fracassada', 'Houve propostas, todas desclassificadas (fracassada)']]
    const sit = v._sit ?? r.situacao
    h += `<div class="td-lic-sub">Resultado registrado</div>
      <div class="grid-2">
        <div class="form-group"><label class="form-label" for="lic-c-sit">Resultado</label>
          <select class="form-control" id="lic-c-sit" onchange="licRenderEmpresas()">${ops.map(([k, l]) => `<option value="${k}"${k === sit ? ' selected' : ''}>${esc(l)}</option>`).join('')}
            ${ops.some(([k]) => k === sit) ? '' : `<option value="${esc(sit)}" selected>${esc(LIC_SIT[sit] || sit)}</option>`}</select></div>
        ${cl === 'inexigibilidade' ? '' : `<div class="form-group"><label class="form-label" for="lic-c-n">Nº de ${licCotacao(cl) ? 'cotações' : 'propostas'}</label>
          <input class="form-control" type="number" min="0" step="1" id="lic-c-n" value="${esc(String(v._n ?? r.n_propostas ?? ''))}"></div>`}
      </div>
      <div class="td-peq" style="margin:-4px 0 8px">Quem apresentou proposta é marcado na lista de empresas acima ("Propôs").</div>
      <div class="form-group"><label class="form-label" for="lic-c-obs">Observação do resultado</label>
        <textarea class="form-control" id="lic-c-obs" rows="2">${esc(v._obs ?? r.resultado_obs ?? '')}</textarea></div>`
  }
  h += `<div class="form-group td-lic-motivo"><label class="form-label" for="lic-c-motivo">Motivo da correção <span class="obrig">*</span></label>
      <textarea class="form-control" id="lic-c-motivo" rows="2" placeholder="O que estava errado no registro (mínimo 20 caracteres). Fica no histórico do TDR.">${esc(v._motivo || '')}</textarea></div>`
  return h
}

async function licAbrirCorrigir (rodadaId) {
  const r = licEst.rodadas.find(x => x.id === rodadaId); if (!r || !tdrAtual) return
  const hash = await licHash(r.id); if (!hash) return
  let ori = null
  try { const { data } = await db.rpc('fn_lic_orientacao', { p_tdr: tdrAtual.id }); ori = data || null } catch (e) { ori = null }
  licForm = { modo: 'corrigir', rodada: r, ori, hash, empresas: (licEst.empresas[r.id] || []).map(e => ({ ...e })) }
  document.getElementById('lic-tit').textContent = `Corrigir registro da ${r.rodada}ª rodada`
  document.getElementById('lic-intro').innerHTML = 'Use para acertar o que foi <strong>lançado errado</strong>. Nada é apagado: cada campo alterado fica no histórico do TDR com o valor anterior, o novo e o motivo. A correção não avisa a equipe. Pede a sua senha.'
  const sel = document.getElementById('lic-modalidade')
  sel.innerHTML = licOpcoesModalidade(r.modalidade); sel.disabled = false
  document.getElementById('lic-outro-wrap').style.display = 'none'
  document.getElementById('lic-ok').innerHTML = `${tdIc('salvar')}Corrigir registro`
  document.getElementById('lic-erro').hidden = true
  licRenderCampos({ ...r, _pub: r.publicacoes || {} })
  document.getElementById('modal-licitacao').classList.add('aberto')
}

function licSalvarCorrecao () {
  const erro = (m, campo) => licMostrarErro('lic-erro', m, campo)
  erro('')
  const r = licForm.rodada, mod = licModalidade()
  if (!mod) { erro('Escolha a modalidade.', 'lic-modalidade'); return }
  const cl = licClasse(mod), rg = LIC_REGRA[cl] || {}, v = licLerCampos()
  const emps = licForm.empresas.map(e => ({ ...e, empresa: (e.empresa || '').trim() })).filter(e => e.empresa || e.contato || e.email || e.telefone)
  if (emps.some(e => e.empresa.length < 2)) { erro('Informe o nome de cada empresa da lista (ou tire a linha vazia).'); return }
  if (emps.some(e => e.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email.trim()))) { erro('Há e-mail inválido na lista.'); return }
  if (v.edital_url && !licUrlOk(v.edital_url)) { erro('O link do edital deve ser o endereço completo, começando com http:// ou https://.', 'lic-edital'); return }
  if (rg.pub) {
    if (v._pub.undb && !licUrlOk(v._pub.undb)) { erro('O link do UNDB deve ser o endereço completo, começando com http:// ou https://.', 'lic-pub-undb'); return }
    if (v._pub.ungm && !licUrlOk(v._pub.ungm)) { erro('O link do UNGM deve ser o endereço completo, começando com http:// ou https://.', 'lic-pub-ungm'); return }
  }
  if (licAbaixoFaixa(cl) && v.justificativa_faixa.length < 30) {
    erro(`Pelo valor do TDR a UNESCO pede ${licForm.ori.faixa_nome}. Explique por que usar ${mod} (mínimo 30 caracteres).`, 'lic-jfaixa'); return
  }
  const prazo = rg.prazo !== 'nao' && v._pzD ? licIso(v._pzD, v._pzH) : null
  if (rg.prazo === 'obr' && !prazo) { erro('Informe até quando as propostas foram recebidas.', 'lic-pz-d'); return }
  if (v.dt_abertura && prazo && v.dt_abertura > licDiaAcre(prazo)) { erro('A data de abertura é depois do encerramento das propostas.', 'lic-data'); return }
  const prazoMudou = (prazo ? new Date(prazo).getTime() : null) !== (r.prazo_em ? new Date(r.prazo_em).getTime() : null)
  if (prazo && prazoMudou && !r.retroativo && new Date(prazo) > new Date() && rg.min && licDiasPrazo(v.dt_abertura, prazo) < rg.min) {
    erro(`Na ${mod} o prazo para propostas é de no mínimo ${rg.min} dias corridos a partir da abertura.`, 'lic-pz-d'); return
  }
  if (rg.lista === 'obr' && !emps.length) { erro('Informe ao menos uma empresa consultada.'); return }
  if (rg.lista === 'uma' && emps.length !== 1) { erro('Na contratação por fonte única informe exatamente uma empresa.'); return }
  if (cl === 'dispensa' && v.fundamento.length < 5) { erro('Informe o fundamento legal da dispensa.', 'lic-fund'); return }
  if (cl === 'inexigibilidade') {
    if (!v.fundamento_tipo) { erro('Escolha o fundamento da contratação por fonte única.'); return }
    if (v.fundamento_tipo === 'outro' && v.fundamento.length < 5) { erro('Descreva o fundamento.', 'lic-fund'); return }
    if (v.justificativa.length < 30) { erro('Escreva a justificativa (mínimo 30 caracteres).', 'lic-just'); return }
  }

  // só o que mudou vai ao banco
  const p = {}
  const nz = x => (x === undefined || x === null || String(x).trim() === '') ? null : String(x).trim()
  const dif = (k, novo, velho) => { if (nz(novo) !== nz(velho)) p[k] = nz(novo) ?? '' }
  dif('modalidade', mod, r.modalidade)
  dif('numero_processo', v.numero_processo, r.numero_processo)
  dif('dt_abertura', v.dt_abertura, r.dt_abertura)
  if (rg.edital !== 'nao') dif('edital_url', v.edital_url, r.edital_url)
  if (cl === 'dispensa' || cl === 'inexigibilidade') dif('fundamento', v.fundamento, r.fundamento)
  if (cl === 'inexigibilidade') { dif('fundamento_tipo', v.fundamento_tipo, r.fundamento_tipo); dif('justificativa', v.justificativa, r.justificativa) }
  if (document.getElementById('lic-jfaixa')) dif('justificativa_faixa', v.justificativa_faixa, r.justificativa_faixa)
  if (rg.pub) {
    const normPub = o => JSON.stringify(['jornal', 'undb', 'ungm'].map(k => nz(o?.[k])))
    if (normPub(v._pub) !== normPub(r.publicacoes)) p.publicacoes = v._pub
  }
  if (rg.prazo !== 'nao' && prazoMudou) p.prazo_em = prazo || ''
  const orig = licEst.empresas[r.id] || []
  const normE = l => JSON.stringify(l.map(e => [e.id || null, nz(e.empresa), nz(e.contato), nz(e.telefone), nz((e.email || '').toLowerCase()), e.fornecedor_id || null]))
  if (normE(emps) !== normE(orig)) {
    p.empresas = emps.map(e => ({ id: e.id || null, empresa: e.empresa, contato: e.contato || '', telefone: e.telefone || '', email: (e.email || '').trim(), fornecedor_id: e.fornecedor_id || null }))
  }
  if (!['aberta', 'cancelada'].includes(r.situacao)) {
    const sit = v._sit || r.situacao, obs = (v._obs || '').trim()
    let n = cl === 'inexigibilidade' ? 1 : parseInt(v._n || '0', 10)
    const marcadas = (sit === 'com_propostas' || sit === 'fracassada') ? emps.filter(e => e.id && e.apresentou_proposta).map(e => e.id) : []
    if (sit === 'deserta' || sit === 'sem_proposta') n = 0
    else {
      if (!(n >= 1)) { erro('Informe quantas propostas foram recebidas.', 'lic-c-n'); return }
      if (!marcadas.length) { erro('Marque na lista ao menos uma empresa que apresentou proposta ("Propôs").'); return }
      if (marcadas.length > n) { erro('Há mais empresas marcadas do que propostas.', 'lic-c-n'); return }
    }
    const resMudou = sit !== r.situacao || n !== r.n_propostas || mod !== r.modalidade
    if (resMudou && sit !== 'com_propostas' && obs.length < 10) { erro('Descreva o que aconteceu na rodada (mínimo 10 caracteres).', 'lic-c-obs'); return }
    if (resMudou && sit === 'com_propostas' && ['rfp', 'internacional'].includes(cl) && n < 3 && obs.length < 20) {
      erro(`A UNESCO pede no mínimo 3 propostas válidas na ${mod}. Com ${n} proposta(s), explique na observação por que a rodada segue (mínimo 20 caracteres).`, 'lic-c-obs'); return
    }
    dif('situacao', sit, r.situacao)
    if (n !== r.n_propostas) p.n_propostas = n
    const propOrig = orig.filter(e => e.apresentou_proposta).map(e => e.id).sort().join()
    if ([...marcadas].sort().join() !== propOrig) p.propuseram = marcadas
    dif('resultado_obs', obs, r.resultado_obs)
  }
  if (!Object.keys(p).length) { erro('Nada mudou: altere o que estava errado antes de corrigir.'); return }
  const motivo = (v._motivo || '').trim()
  if (motivo.length < 20) { erro('Escreva o motivo da correção (mínimo 20 caracteres).', 'lic-c-motivo'); return }

  const rodadaId = r.id, hash = licForm.hash
  const campos = Object.keys(p).map(k => (LIC_CAMPO[k] || (k === 'propuseram' ? 'Quem propôs' : k)).toLowerCase())
  fecharModal('modal-licitacao')
  pedirSenhaServidor('Corrigir registro da licitação', `TDR ${tdrAtual.numero} · ${r.rodada}ª rodada · ${campos.join(', ')}`,
    async senha => {
      const j = await licServidor({ acao: 'corrigir_licitacao', rodada_id: rodadaId, p, motivo, hash, senha })
      if (!j.ok && !/^SENHA_/.test(j.erro || '')) document.getElementById('modal-licitacao').classList.add('aberto')
      return j
    },
    async () => { toast('Registro da licitação corrigido. O antes e depois ficou no histórico.', 'success', 7000); await licRecarregar() })
}

async function licAbrirAnular (rodadaId) {
  const r = licEst.rodadas.find(x => x.id === rodadaId); if (!r) return
  const hash = await licHash(r.id); if (!hash) return     // o que a pessoa viu ao abrir
  licForm = { ...licForm, anular: r, anularHash: hash }
  document.getElementById('lan-sub').textContent = `TDR ${tdrAtual.numero} · ${r.rodada}ª rodada · ${r.modalidade}`
  document.getElementById('lan-motivo').value = ''
  document.getElementById('lan-erro').hidden = true
  document.getElementById('modal-lic-anular').classList.add('aberto')
}
async function licAnular () {
  const r = licForm.anular; if (!r || !tdrAtual) return
  const erro = (m, campo) => licMostrarErro('lan-erro', m, campo)
  const motivo = document.getElementById('lan-motivo').value.trim()
  if (motivo.length < 20) { erro('Explique por que a rodada foi lançada por engano (mínimo 20 caracteres).', 'lan-motivo'); return }
  const hash = licForm.anularHash
  const tdrId = tdrAtual.id
  fecharModal('modal-lic-anular')
  pedirSenhaServidor('Anular rodada da licitação', `TDR ${tdrAtual.numero} · ${r.rodada}ª rodada volta a "Aprovado"`,
    async senha => {
      const j = await licServidor({ acao: 'anular_licitacao', rodada_id: r.id, motivo, hash, senha })
      if (!j.ok && !/^SENHA_/.test(j.erro || '')) document.getElementById('modal-lic-anular').classList.add('aberto')
      return j
    },
    async () => {
      toast('Rodada anulada. O TDR voltou para Aprovado e as tarefas dela foram canceladas.', 'success', 8000)
      fecharModal('modal-tdr'); await carregar(); await abrirTDR(tdrId)
    })
}
