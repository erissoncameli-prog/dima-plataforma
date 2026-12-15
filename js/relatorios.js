// Código da página pages/relatorios.html. Saiu de dentro da página (07/12/2026) para o navegador guardar o arquivo
// entre as visitas (carimbo ?v= na página). Roda no mesmo ponto em que estava: a ordem dos scripts não mudou.
// ══════════════════════════════════════════════════════════════
// ESTADO
// ══════════════════════════════════════════════════════════════
let relAtivo = null;   // id do relatório selecionado
let filtros  = {};     // filtros do relatório atual
let dadosRel = null;   // dados carregados

// ══════════════════════════════════════════════════════════════
// CATÁLOGO DE RELATÓRIOS
// ══════════════════════════════════════════════════════════════
// Cor do tema = token --re-* (css/relatorios.css, claro e escuro); ícone SVG por tema (reIc), sem emoji
const TEMAS = [
  { id:'todos',       label:'Todos',             cor:'--txt-3',  ic:'lista' },
  { id:'financeiro',  label:'Financeiro',        cor:'--re-fin', ic:'moeda' },
  { id:'contratos',   label:'Contratos',         cor:'--re-ctr', ic:'doc' },
  { id:'fornecedores',label:'Fornecedores',      cor:'--re-for', ic:'predio' },
  { id:'produtos',    label:'Produtos/Entregas', cor:'--re-pro', ic:'caixa' },
  { id:'tdrs',        label:'TDRs',              cor:'--re-tdr', ic:'lista' },
  { id:'atividades',  label:'Atividades',        cor:'--re-atv', ic:'camadas' },
  { id:'orcamento',   label:'Orçamento e remanejamento', cor:'--re-orc', ic:'moeda' },
  { id:'matriz',      label:'Matriz',            cor:'--re-mat', ic:'alvo' },
  { id:'patrimonio',  label:'Patrimônio',        cor:'--re-pat', ic:'caixa' },
  { id:'viagens',     label:'Viagens',           cor:'--re-via', ic:'aviao' },
  { id:'usuarios',    label:'Usuários',          cor:'--re-usu', ic:'pessoas' },
  { id:'logs',        label:'Logs',              cor:'--re-log', ic:'relogio' },
];

const RE_IC = {
  lista:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  moeda:'<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  doc:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  predio:'<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M8 7h4M8 11h4M8 15h4M2 21h20"/>',
  caixa:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  camadas:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  alvo:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  aviao:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  pessoas:'<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-4-6.3"/>',
  relogio:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  busca:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  play:'<path d="M7 4v16l13-8z"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  planilha:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  imprimir:'<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2M6 14h12v7H6z"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  grafico:'<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  sol:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  lua:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'
};
function reIc(n, cls){ return '<svg class="re-ic'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" aria-hidden="true">'+(RE_IC[n]||'')+'</svg>'; }
document.querySelectorAll('i[data-ic]').forEach(e=>{ e.outerHTML = reIc(e.dataset.ic,'p'); });

// Tema claro/escuro: mesmo 'diag_tema' da mesa do Diagnóstico e das demais guias (componente .dgm-tema)
function seletorTema(){
  const tb = document.querySelector('.topbar'); if(!tb || tb.querySelector('.dgm-tema') || typeof DiagTema==='undefined') return;
  const d = document.createElement('div');
  d.className='dgm-tema'; d.setAttribute('role','group'); d.setAttribute('aria-label','Tema');
  d.innerHTML = [['claro','sol','Claro'],['escuro','lua','Escuro']].map(x=>
    `<button type="button" data-tema="${x[0]}" aria-pressed="${DiagTema.atual()===x[0]}">${reIc(x[1])}${x[2]}</button>`).join('');
  const bc = tb.querySelector('.topbar-breadcrumb');
  if(bc) bc.parentNode.insertBefore(d,bc); else tb.appendChild(d);
  d.addEventListener('click', ev=>{
    const b = ev.target.closest('[data-tema]'); if(!b) return;
    DiagTema.definir(b.dataset.tema);
    d.querySelectorAll('[data-tema]').forEach(x=>x.setAttribute('aria-pressed', String(x===b)));
  });
}

const RELATORIOS = [
  // ── FINANCEIRO ────────────────────────────────────────────
  { id:'F1', paisagem:true, tema:'financeiro', titulo:'Execução Orçamentária Geral',
    desc:'Orçamento, comprometido, pago, a pagar e saldo livre por atividade (US$, saldo oficial da Visão Geral), inclusive viagens pagas pela UNESCO.',
    filtros:['atividade','resultado'] },
  { id:'F2', tema:'financeiro', titulo:'Fluxo de Caixa — Vencimentos',
    desc:'Produtos de contrato e lançamentos de execução direta (viagens pagas pela UNESCO) a vencer nos próximos 30/60/90 dias.',
    filtros:['horizonte','atividade','fornecedor'] },
  { id:'F3', paisagem:true, tema:'financeiro', titulo:'Pagamentos Realizados',
    desc:'Lista de pagamentos com fornecedor, contrato ou TDR, atividade, valor BRL/USD e cotação — inclui viagens pagas pela UNESCO (execução direta).',
    filtros:['periodo','atividade','fornecedor','situacao'] },
  { id:'F4', tema:'financeiro', titulo:'Evolução da Cotação USD',
    desc:'Histórico da cotação UNESCO, variação acumulada e impacto no orçamento.',
    filtros:['periodo'] },
  { id:'F5', paisagem:true, tema:'financeiro', titulo:'Saldo por Atividade',
    desc:'Orçamento previsto, comprometido, pago, liberado e saldo livre por atividade, com a situação do saldo (US$, saldo oficial).',
    filtros:['atividade','resultado','fase'] },
  { id:'F6', paisagem:true, tema:'financeiro', titulo:'Inadimplência / Atrasos',
    desc:'Produtos e lançamentos de execução direta (viagens) com vencimento ultrapassado e ainda não pagos.',
    filtros:['atividade','fornecedor'] },
  // ── CONTRATOS ─────────────────────────────────────────────
  { id:'C1', paisagem:true, tema:'contratos', titulo:'Carteira de Contratos',
    desc:'Todos os contratos com valor total, utilizado, saldo, vigência e status.',
    filtros:['status_contrato','tipo_contrato','atividade','periodo'] },
  { id:'C2', tema:'contratos', titulo:'Contratos Próximos do Vencimento',
    desc:'Contratos com encerramento nos próximos 30/60/90 dias.',
    filtros:['horizonte','status_contrato'] },
  { id:'C3', paisagem:true, tema:'contratos', titulo:'Execução por Contrato',
    desc:'Valor total vs. produtos pagos, a pagar e cancelados por contrato.',
    filtros:['fornecedor','atividade'] },
  { id:'C4', paisagem:true, tema:'contratos', titulo:'Contratos sem Documentos',
    desc:'Contratos sem o PDF assinado anexado.',
    filtros:['atividade'] },
  { id:'C5', tema:'contratos', titulo:'Entregas por Contrato',
    desc:'Todos os contratos com suas entregas — quem carregou, aprovou, data de pagamento e links para documentos.',
    filtros:['atividade','fornecedor','status_contrato','situacao_entrega','periodo'] },
  // ── FORNECEDORES ──────────────────────────────────────────
  { id:'V1', tema:'fornecedores', titulo:'Cadastro de Fornecedores',
    desc:'Lista completa com tipo, CPF/CNPJ, e-mail, contratos vinculados e total contratado.',
    filtros:['tipo_forn','ativo_forn'] },
  { id:'V2', tema:'fornecedores', titulo:'Concentração de Contratos',
    desc:'Valor total contratado por fornecedor para análise de concentração de risco.',
    filtros:['periodo','tipo_forn'] },
  { id:'V3', tema:'fornecedores', titulo:'Histórico por Fornecedor',
    desc:'Contratos, produtos entregues e pagamentos de um fornecedor específico.',
    filtros:['fornecedor'] },
  { id:'V4', tema:'fornecedores', titulo:'Rastreabilidade de Entregas',
    desc:'Todas as entregas por fornecedor com documentação, responsáveis e datas de aprovação e pagamento.',
    filtros:['fornecedor','atividade','situacao_entrega','periodo'] },
  // ── PRODUTOS ──────────────────────────────────────────────
  { id:'P1', paisagem:true, tema:'produtos', titulo:'Status de Entregas',
    desc:'Produtos por situação (pendente → pago) com percentual de execução.',
    filtros:['atividade','fornecedor','periodo','situacao_produto'] },
  { id:'P2', tema:'produtos', titulo:'Atrasos na Entrega',
    desc:'Produtos com vencimento passado e sem entrega registrada.',
    filtros:['atividade','fornecedor'] },
  { id:'P3', tema:'produtos', titulo:'Taxa de Aprovação',
    desc:'% aprovado por produto, contrato e fornecedor com valor aprovado vs. contratado.',
    filtros:['atividade','fornecedor'] },
  { id:'P4', tema:'produtos', titulo:'Tempo de Avaliação',
    desc:'Dias entre entrega e avaliação de cada produto.',
    filtros:['periodo'] },
  { id:'P5', tema:'produtos', titulo:'Auditoria de Documentação de Entregas',
    desc:'Visão tabular de todas as entregas com rastreabilidade completa: quem carregou, aprovou, data de pagamento e links para documentos.',
    filtros:['atividade','fornecedor','situacao_entrega','situacao_produto','tem_nota_tecnica','tem_despacho','periodo'], paisagem:true },
  { id:'P6', paisagem:true, tema:'produtos', temas:['produtos','financeiro'], titulo:'Produtos enviados para pagamento',
    desc:'Produtos aprovados que estão a pagar no Financeiro (os que aguardam a conferência da coordenação, pelo filtro Situação): contrato, fornecedor, atividade, entrega, avaliação técnica, vencimento, valor e se a UNESCO recebeu o e-mail. Opcional: histórico do produto e e-mails de envio. Agrupe por fornecedor, por atividade ou pelos dois.',
    filtros:['p6_agrupar','p6_situacao','atividade','resultado','fornecedor','p6_vencimento','p6_unesco','p6_mostrar'] },
  { id:'G1', paisagem:true, tema:'produtos', temas:['produtos','matriz'], titulo:'Gênero nos produtos',
    desc:'Marcador de gênero de cada produto conferido (0 a 3), distribuição pelo marcador e pessoas alcançadas por sexo, com a justificativa da conferente.',
    filtros:['atividade','resultado','periodo','marcador_genero'] },
  { id:'G3', paisagem:true, tema:'produtos', titulo:'Conferência da coordenação',
    desc:'Produtos em conferência (há quantos dias, o que falta), conferências por pessoa, uso da sugestão da IA e aprovadas que ainda não têm Matriz e gênero conferidos.',
    filtros:['atividade','periodo'] },
  // ── TDRs ──────────────────────────────────────────────────
  { id:'T1', tema:'tdrs', titulo:'Pipeline de TDRs',
    desc:'Quantidade e valor por status — visualização de gargalos no fluxo.',
    filtros:['status_tdr','tipo_tdr','atividade'] },
  { id:'T2', tema:'tdrs', titulo:'Tempo de Tramitação',
    desc:'Tempo médio entre cada etapa do fluxo de aprovação.',
    filtros:['periodo','tipo_tdr'] },
  { id:'T3', tema:'tdrs', titulo:'TDRs Aprovados sem Contrato',
    desc:'TDRs aprovados ou em licitação que ainda não possuem contrato vinculado (fora os de execução direta, como passagens e diárias, que não têm contrato).',
    filtros:['periodo','atividade'] },
  // temas: o mesmo relatório aparece em vários grupos (o selo da folha usa o tema principal)
  { id:'T4', paisagem:true, tema:'tdrs', temas:['tdrs','contratos','orcamento','financeiro'], titulo:'TDRs contratados com saldo',
    desc:'Diferença entre o valor do TDR e o dos contratos firmados (ex.: TDR 100.000, contrato 95.000, saldo 5.000), o que já foi liberado ao orçamento e o que falta liberar; contratos acima do TDR à parte.',
    filtros:['atividade','sit_saldo_tdr'] },
  { id:'T5', paisagem:true, tema:'tdrs', temas:['tdrs','orcamento'], titulo:'Licitações e contratações diretas',
    desc:'Rodadas de licitação de cada TDR: modalidade, prazo e prorrogações, empresas convidadas e quais apresentaram proposta (sem valores), desertas e a medida tomada.',
    filtros:['atividade','sit_lic','tipo_lic','periodo'] },
  // ── ATIVIDADES ────────────────────────────────────────────
  { id:'A1', paisagem:true, tema:'atividades', titulo:'Execução por Atividade',
    desc:'Fase, orçamento, comprometido (TDRs), pago, saldo livre (saldo oficial, US$) e responsável.',
    filtros:['resultado','fase'] },
  { id:'A2', tema:'atividades', titulo:'Atividades sem TDR',
    desc:'Atividades em fases iniciais sem nenhum TDR criado.',
    filtros:['resultado','fase'] },
  { id:'A3', tema:'atividades', titulo:'Concentração por Responsável',
    desc:'Quantidade de atividades e orçamento por técnico responsável.',
    filtros:[] },
  { id:'A4', tema:'atividades', titulo:'Saldo de Orçamento por Atividade (TDRs)',
    desc:'Orçamento previsto de cada atividade, os TDRs que o comprometem (destacando os já firmados em contrato) e o saldo livre — individual e total.',
    filtros:['resultado','atividade'], paisagem:true },
  { id:'A5', paisagem:true, tema:'atividades', titulo:'Ficha completa da atividade',
    desc:'Cada atividade em detalhe: responsáveis, orçamento, pago e saldo (US$ e R$), seus TDRs e situação, os contratos de cada TDR com valor, pago e saldo, os indicadores da Matriz e as tarefas. Marque as atividades e o que mostrar.',
    filtros:['a5_atividades','resultado','fase','responsavel_atv','status_tdr','status_contrato','a5_situacao','a5_produtos','a5_mostrar'] },
  // ── ORÇAMENTO E REMANEJAMENTO (razão orçamentário) ────────
  { id:'Or1', paisagem:true, tema:'orcamento', titulo:'Remanejamentos',
    desc:'Pedidos de remanejamento com situação, atividades que cedem e recebem, valor movimentado e justificativa.',
    filtros:['periodo','status_rem','atividade'] },
  { id:'Or2', tema:'orcamento', titulo:'Cancelamentos de TDR',
    desc:'Pedidos de cancelamento de TDR (licitação sem êxito e outros motivos), situação, valor liberado e justificativa.',
    filtros:['periodo','status_canc','atividade'] },
  { id:'Or3', paisagem:true, tema:'orcamento', titulo:'Liberações de saldo (encerramentos e economias)',
    desc:'Saldos devolvidos às atividades: contratos encerrados com parte não executada e economias de contratação, com o termo de encerramento.',
    filtros:['periodo','tipo_liberacao','atividade'] },
  // ── PATRIMÔNIO (bens do projeto; corpo montado por js/patrimonio-relatorios.js) ──
  { id:'Pt1', paisagem:true, tema:'patrimonio', titulo:'Inventário geral de bens',
    desc:'Todos os bens por local, com responsável, situação, condição, valor de aquisição e valor contábil hoje.',
    filtros:['pat_situacao','pat_local','pat_categoria'] },
  { id:'Pt2', tema:'patrimonio', titulo:'Bens sob responsabilidade (por pessoa)',
    desc:'Bens que cada pessoa guarda, com o termo aceito e o prazo dos empréstimos, com espaço para assinatura.',
    filtros:['pat_pessoa'] },
  { id:'Pt3', paisagem:true, tema:'patrimonio', titulo:'Mapa de depreciação',
    desc:'Posição contábil numa data: cota mensal, depreciação do ano, acumulada e valor contábil, por categoria e por atividade.',
    filtros:['pat_data'] },
  { id:'Pt4', paisagem:true, tema:'patrimonio', titulo:'Movimentações no período',
    desc:'Entradas, entregas, transferências, empréstimos, devoluções, manutenção, inventário e baixas, com quem registrou.',
    filtros:['periodo','pat_tipo_evento'] },
  { id:'Pt5', paisagem:true, tema:'patrimonio', titulo:'Ocorrências e sinistros',
    desc:'Avarias, defeitos, extravios, furtos, roubos e sinistros, com boletim, desfecho e valor ressarcido ou indenizado.',
    filtros:['periodo','pat_sit_oc'] },
  { id:'Pt6', paisagem:true, tema:'patrimonio', titulo:'Relatório de inventário',
    desc:'Resultado de um inventário: comissão e assinaturas, não localizados, divergências e a lista completa conferida.',
    filtros:['pat_inventario'] },
  { id:'Pt7', tema:'patrimonio', titulo:'Ficha completa do bem',
    desc:'Dados, origem, valor e depreciação, fotos, linha do tempo e arquivos de um bem.',
    filtros:['pat_bem'] },
  { id:'Pt8', paisagem:true, tema:'patrimonio', titulo:'Baixas no período',
    desc:'Pedidos de baixa com motivo, quem pediu, quem decidiu com senha e o valor contábil baixado.',
    filtros:['periodo','pat_sit_bx'] },
  { id:'Or4', tema:'orcamento', titulo:'Extrato orçamentário da atividade',
    desc:'Créditos com procedência, débitos de hoje, fontes do saldo, remanejamentos e histórico dos TDRs de uma atividade.',
    filtros:['atividade_obrig'] },
  { id:'Or5', paisagem:true, tema:'orcamento', titulo:'Variação cambial dos TDRs',
    desc:'TDRs com contrato terminado: quanto em dólar o TDR reservou, quanto foi pago e liberado, e a diferença causada pelo câmbio, com o efeito no saldo livre de cada atividade.',
    filtros:['variacao_sit','atividade'] },
  // ── MATRIZ ────────────────────────────────────────────────
  { id:'M1', tema:'matriz', titulo:'Progresso dos Indicadores',
    desc:'% de avanço de cada indicador da matriz em relação à meta.',
    filtros:['resultado','ods'] },
  { id:'M2', paisagem:true, tema:'matriz', titulo:'Contribuição de Produtos',
    desc:'Entregas que contribuíram para cada indicador com % e confirmação.',
    filtros:['resultado'] },
  { id:'M4', paisagem:true, tema:'matriz', titulo:'Indicadores abaixo da meta',
    desc:'Todos os indicadores com meta numérica que ainda não a atingiram, do mais distante ao mais próximo.',
    filtros:['resultado'] },
  { id:'G2', paisagem:true, tema:'matriz', temas:['matriz','produtos'], titulo:'Pessoas por sexo e cor ou raça nos indicadores',
    desc:'Para cada indicador da Matriz que conta pessoas: meta, confirmado, quantas são mulheres, homens, outro e não informado, e a mesma contagem por cor ou raça (obrigatória nos indicadores ligados ao ODS 18). Mostra quanto ainda não tem desagregação.',
    filtros:['resultado','atividade'] },
  // ── VIAGENS ───────────────────────────────────────────────
  { id:'Vi1', tema:'viagens', titulo:'Protocolos por Período',
    desc:'Todos os protocolos com status, viajantes, datas e valores.',
    filtros:['periodo','status_viagem','protocolo_viagem'] },
  { id:'Vi2', tema:'viagens', titulo:'Gasto por Viajante',
    desc:'Total de diárias e passagens por pessoa no período.',
    filtros:['periodo','viajante_viagem'], paisagem:true },
  { id:'Vi3', tema:'viagens', titulo:'Gasto por Atividade',
    desc:'Custo de viagens imputado por atividade.',
    filtros:['atividade','periodo'] },
  { id:'Vi4', tema:'viagens', titulo:'Relatório Detalhado de Protocolo',
    desc:'Histórico completo, trechos, diárias, prestação de contas e cartões de embarque por protocolo.',
    filtros:['protocolo_viagem_multi','status_viagem','periodo'] },
  { id:'Vi5', paisagem:true, tema:'viagens', temas:['viagens','financeiro','orcamento'], titulo:'Execução direta: passagens e diárias',
    desc:'Consumo do TDR de execução direta (viagens pagas pela UNESCO): planejado, consumido e restante, passagens × diárias e o gasto de cada protocolo.',
    filtros:['atividade','periodo'] },
  // ── USUÁRIOS ──────────────────────────────────────────────
  { id:'U1', tema:'usuarios', titulo:'Cadastro de Usuários',
    desc:'Lista com perfil, status, primeiro e último acesso.',
    filtros:['perfil','ativo_forn'] },
  { id:'U4', tema:'usuarios', titulo:'Usuários Inativos',
    desc:'Usuários ativos há mais de X dias sem acessar a plataforma.',
    filtros:['dias_sem_acesso'] },
  // ── LOGS ──────────────────────────────────────────────────
  { id:'L1', tema:'logs', titulo:'Ações em TDRs',
    desc:'Todas as ações registradas por usuário, data e tipo.',
    filtros:['periodo'] },
  { id:'L4', paisagem:true, tema:'logs', titulo:'Avaliações de Produtos',
    desc:'Quem avaliou, quando, % aprovado e parecer registrado.',
    filtros:['periodo'] },
  { id:'L5', tema:'logs', titulo:'Log de Alterações — Mapa',
    desc:'Histórico de criação, edição e exclusão de pontos, polígonos e trilhas no Mapa Interativo. Campo a campo.',
    filtros:['periodo','acao_log','usuario_log'], somente_super_admin:true },
];

// ══════════════════════════════════════════════════════════════
// DADOS AUXILIARES
// ══════════════════════════════════════════════════════════════
let _atividades=[], _fornecedores=[], _usuarios=[], _protocolos=[], _viajantesNomes=[];
let _pat = null;   // auxiliares do Patrimônio (carregados no 1º relatório do grupo)
async function carregarPat(){
  if(_pat) return _pat;
  const [l,c,b,i] = await Promise.all([
    db.from('pat_locais').select('id,nome').order('nome'),
    db.from('pat_categorias').select('codigo,nome').order('nome'),
    db.from('vw_pat_bens').select('id,numero,descricao,responsavel_id,responsavel_nome,situacao').order('numero'),
    db.rpc('fn_pat_inv_lista'),
  ]);
  _pat = { locais:l.data||[], cats:c.data||[], bens:(b.data||[]).filter(x=>x.situacao!=='anulado'), invs:i.data||[] };
  return _pat;
}

async function carregarAuxiliares(){
  const [ra,rf,ru,rp,rv] = await Promise.all([
    db.from('atividades').select('id,codigo,nome_pt').order('codigo'),
    db.rpc('fn_fornecedores_diretorio'),
    db.from('usuarios').select('id,nome_completo,perfil').eq('ativo',true).order('nome_completo'),
    db.from('viagem_protocolos').select('id,numero,destino_principal').order('numero',{ascending:false}),
    db.from('viagem_viajantes').select('nome').order('nome'),
  ]);
  _atividades = ra.data||[];
  // inativos entram (contratos antigos seguem filtráveis), marcados na lista
  _fornecedores = (rf.data||[]).slice().sort((a,b)=>(b.ativo!==false)-(a.ativo!==false)||String(a.nome||'').localeCompare(String(b.nome||''),'pt-BR'));
  _usuarios = ru.data||[];
  _protocolos = rp.data||[];
  _viajantesNomes = [...new Set((rv.data||[]).map(v=>v.nome).filter(Boolean))].sort();
}

// ══════════════════════════════════════════════════════════════
// INIT
// ── Abas visíveis para o usuário atual ───────────────────────
function getAbasPermitidas(){
  // Cada tema abre pelo módulo liberado relatorios_<tema> (migrações 20261126_acessos_*): o perfil só define
  // o que "Aplicar o padrão do perfil" marca em Usuários. super_admin vê tudo.
  if(appState.perfil==='super_admin') return TEMAS.filter(t=>t.id!=='todos').map(t=>t.id);
  const perms=appState.permissoes||[];
  const padrao=[];
  // gestor patrimonial e acesso "Patrimônio — ver valores" veem o grupo do patrimônio
  if(perms.some(p=>p==='patrimonio'||p==='patrimonio_gestor')) padrao.push('patrimonio');
  // Usuários e Registros: coordenação, desde que tenha ao menos um relatório liberado
  if(appState.perfil==='coordenacao'&&perms.some(p=>p.indexOf('relatorios_')===0)) padrao.push('usuarios','logs');
  return TEMAS
    .filter(t=>t.id!=='todos')
    .filter(t=>padrao.includes(t.id)||perms.includes('relatorios_'+t.id))
    .map(t=>t.id);
}

// ══════════════════════════════════════════════════════════════
(async()=>{
  const usuario = await carregarUsuario();
  if(!usuario){ window.location.href='../index.html'; return; }
  if(getAbasPermitidas().length===0){ window.location.href='../index.html'; return; }
  document.getElementById('app').innerHTML =
    gerarLayout('Relatórios','relatorios') +
    `<div class="page-body">
      <div class="re-topo">
        <h2>Central de Relatórios</h2>
        <p>Escolha um relatório no catálogo, ajuste os filtros e gere a folha para exportar ou imprimir.</p>
      </div>
      <div class="re">
        <aside class="re-cat" aria-label="Catálogo de relatórios">
          <div class="re-cat-hd">
            <label class="re-busca">${reIc('busca','p')}<input id="re-q" type="search" placeholder="Buscar relatório" aria-label="Buscar relatório" autocomplete="off"></label>
            <div class="re-chips" id="temas-grid" role="group" aria-label="Temas"></div>
          </div>
          <div class="re-ls" id="rel-lista"></div>
        </aside>
        <section class="re-pn" id="re-pn" aria-live="polite">
          <div class="re-inicio">${reIc('grafico')}<b>Nenhum relatório escolhido</b>Escolha um relatório no catálogo para configurar os filtros e gerar a folha.</div>
        </section>
      </div>
    </div>` +
    fecharLayout();
  seletorTema();

  document.getElementById('re-q').addEventListener('input', e=>{ buscaRel = e.target.value; renderLista(temaAtivo); });
  document.getElementById('temas-grid').addEventListener('click', e=>{
    const b = e.target.closest('[data-tema-rel]'); if(!b) return;
    renderTemas(b.dataset.temaRel); renderLista(b.dataset.temaRel);
  });
  document.getElementById('rel-lista').addEventListener('click', e=>{
    const b = e.target.closest('[data-rel]'); if(b) selecionarRel(b.dataset.rel);
  });

  await carregarAuxiliares();
  renderTemas('todos');
  renderLista('todos');
  // relatorios.html?rel=Or5 (botão da Auditoria) já abre o relatório, se a pessoa tem o tema
  const relUrl = new URLSearchParams(location.search).get('rel');
  if(relUrl) selecionarRel(relUrl);
  iniciarSino();
})();

// ══════════════════════════════════════════════════════════════
// CATÁLOGO: TEMAS (chips) + LISTA AGRUPADA + BUSCA (sem acento)
// ══════════════════════════════════════════════════════════════
let temaAtivo = 'todos';
let buscaRel  = '';
const semAcento = t => String(t||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const temaDe    = id => TEMAS.find(t=>t.id===id) || { id, label:id, cor:'--txt-3', ic:'lista' };
const temasRel  = r => r.temas || [r.tema];   // grupos em que o relatório aparece
function relsVisiveis(){
  const isSuperAdmin = appState.perfil === 'super_admin';
  const abasOk = getAbasPermitidas();
  return RELATORIOS.filter(r => (!r.somente_super_admin || isSuperAdmin) && temasRel(r).some(t=>abasOk.includes(t)));
}
function renderTemas(ativo){
  temaAtivo = ativo;
  const abasOk = getAbasPermitidas();
  const rels = relsVisiveis();
  const temasVisiveis = TEMAS.filter(t=>t.id==='todos'||abasOk.includes(t.id));
  document.getElementById('temas-grid').innerHTML = temasVisiveis.map(t=>{
    const n = t.id==='todos' ? rels.length : rels.filter(r=>temasRel(r).includes(t.id)).length;
    return `<button type="button" class="re-chip${t.id===ativo?' on':''}" style="--c:var(${t.cor})" data-tema-rel="${t.id}" aria-pressed="${t.id===ativo}">
      ${t.id==='todos'?'':'<span class="re-dot"></span>'}${esc(t.label)} <span class="re-n">${n}</span></button>`;
  }).join('');
}
function renderLista(tema){
  const q = semAcento(buscaRel).trim();
  const rels = relsVisiveis()
    .filter(r => tema==='todos' || temasRel(r).includes(tema))
    .filter(r => !q || semAcento(r.id+' '+r.titulo+' '+r.desc).includes(q));
  const html = TEMAS.filter(t=>t.id!=='todos').map(t=>{
    // em "Todos", cada relatório fica só no grupo principal (sem repetir); num tema, entra em todos os seus grupos
    const it = rels.filter(r=>tema==='todos' ? r.tema===t.id : temasRel(r).includes(t.id) && t.id===tema); if(!it.length) return '';
    return `<div class="re-grp" style="--c:var(${t.cor})"><span class="re-dot"></span>${esc(t.label)}</div>` +
      it.map(r=>`<button type="button" class="re-it${relAtivo===r.id?' on':''}" style="--c:var(${t.cor})" data-rel="${r.id}" aria-pressed="${relAtivo===r.id}" title="${esc(r.desc)}">
        <span class="re-icb">${reIc(t.ic,'p')}</span>
        <span><span class="re-it-t">${esc(r.titulo)}</span><span class="re-it-c">${r.id}</span></span>
      </button>`).join('');
  }).join('');
  document.getElementById('rel-lista').innerHTML = html || `<div class="re-vazio-ls">Nenhum relatório encontrado${q?' para “'+esc(buscaRel.trim())+'”':''}.</div>`;
}

// ══════════════════════════════════════════════════════════════
// SELECIONAR RELATÓRIO
// ══════════════════════════════════════════════════════════════
function previewVazio(){
  return `<div class="preview-vazio">${reIc('grafico')}<div>Ajuste os filtros e clique em <strong>Gerar relatório</strong>.</div></div>`;
}
function selecionarRel(id){
  const rel = RELATORIOS.find(r=>r.id===id);
  if(!rel || !relsVisiveis().includes(rel)) return;
  // listas dos filtros do Patrimônio (locais, bens, inventários) vêm no 1º uso
  if(rel.tema==='patrimonio' && !_pat){ carregarPat().then(()=>selecionarRel(id)).catch(e=>toast('Erro ao carregar o patrimônio: '+(e.message||e),'error')); return; }
  relAtivo = id;
  filtros = {};
  dadosRel = null;
  renderLista(temaAtivo);
  const ti = temaDe(rel.tema);
  document.getElementById('re-pn').innerHTML = `
    <div class="re-hd" style="--c:var(${ti.cor})">
      <div class="re-hd-t">
        <span class="re-icb" style="--c:var(${ti.cor})">${reIc(ti.ic,'p')}</span>
        <h3>${esc(rel.titulo)}</h3>
        <span class="re-cod">${rel.id}</span>
      </div>
      <p>${esc(rel.desc)}</p>
      <div class="re-fil" id="filtros-form">
        ${renderFiltros(rel.filtros)}
        <span class="re-ac">
          <button type="button" class="btn btn-secondary btn-sm" onclick="limparPreview()">${reIc('x','p')}Limpar</button>
          <button type="button" class="btn btn-secondary btn-sm" id="re-btn-exp" onclick="abrirExport()" disabled>${reIc('upload','p')}Exportar</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="gerarRelatorio('${id}')">${reIc('play','p')}Gerar relatório</button>
        </span>
      </div>
    </div>
    <div class="preview-wrap" id="preview-area">${previewVazio()}</div>`;
  if(window.matchMedia('(max-width: 1000px)').matches)
    document.getElementById('re-pn').scrollIntoView({behavior:'smooth',block:'start'});
}

// ══════════════════════════════════════════════════════════════
// FILTROS DINÂMICOS
// ══════════════════════════════════════════════════════════════
function renderFiltros(lista){
  const P = _pat || { locais:[], cats:[], bens:[], invs:[] };
  const pessoas = [...new Map(P.bens.filter(b=>b.responsavel_id).map(b=>[b.responsavel_id,b.responsavel_nome])).entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),'pt-BR'));
  const sel = (rot,id,opc,todos='Todos') => `<div class="config-grupo"><span class="config-lbl">${rot}</span><select class="config-select" id="${id}">${todos?`<option value="">${todos}</option>`:''}${opc}</select></div>`;
  return lista.map(f=>{
    switch(f){
      case 'pat_situacao': return sel('Situação','fil-pat-sit',`<option value="ativos" selected>No patrimônio (ativos)</option>
          <option value="em_uso">Em uso</option><option value="em_estoque">Em estoque</option><option value="emprestado">Emprestados</option>
          <option value="em_manutencao">Em manutenção</option><option value="extraviado">Extraviados</option><option value="baixado">Baixados</option>`, '');
      case 'pat_local': return sel('Local','fil-pat-local', P.locais.map(x=>`<option value="${x.id}">${esc(x.nome)}</option>`).join(''));
      case 'pat_categoria': return sel('Categoria','fil-pat-cat', P.cats.map(x=>`<option value="${esc(x.codigo)}">${esc(x.nome)}</option>`).join(''), 'Todas');
      case 'pat_pessoa': return sel('Pessoa','fil-pat-pessoa', pessoas.map(([id,n])=>`<option value="${id}">${esc(n||'—')}</option>`).join(''), 'Todas');
      case 'pat_data': return `<div class="config-grupo"><span class="config-lbl">Posição em</span><input type="date" class="config-input" id="fil-pat-data" value="${new Date().toISOString().slice(0,10)}"></div>`;
      case 'pat_tipo_evento': return sel('Movimento','fil-pat-evt', [['incorporacao','Entrada'],['distribuicao','Entrega ao responsável'],['transferencia_interna','Transferência'],
          ['emprestimo','Empréstimo'],['devolucao','Devolução'],['manutencao_saida','Saída para manutenção'],['manutencao_retorno','Volta da manutenção'],
          ['condicao','Condição registrada'],['reavaliacao','Reavaliação'],['transferencia_definitiva','Transferência definitiva'],
          ['ocorrencia','Ocorrência'],['inventario','Inventário'],['baixa','Baixa'],['correcao','Correção'],['estorno','Estorno']].map(([k,v])=>`<option value="${k}">${v}</option>`).join(''));
      case 'pat_sit_oc': return sel('Situação','fil-pat-sitoc','<option value="abertas">Em aberto</option><option value="concluidas">Concluídas</option>', 'Todas');
      case 'pat_sit_bx': return sel('Situação','fil-pat-sitbx','<option value="aguardando">Aguardando</option><option value="aprovada">Aprovadas</option><option value="devolvida">Devolvidas</option><option value="cancelada">Canceladas</option>', 'Todas');
      case 'pat_inventario': return sel('Inventário <span style="color:var(--erro)">*</span>','fil-pat-inv', P.invs.map(v=>`<option value="${v.id}">${esc(v.numero)} — ${esc(v.titulo)}</option>`).join(''), 'Escolha o inventário');
      case 'pat_bem': return sel('Bem <span style="color:var(--erro)">*</span>','fil-pat-bem', P.bens.map(b=>`<option value="${b.id}">${esc(b.numero)} — ${esc((b.descricao||'').substring(0,40))}</option>`).join(''), 'Escolha o bem');
      case 'periodo': return `
        <div class="config-grupo">
          <span class="config-lbl">Data início</span>
          <input type="date" class="config-input" id="fil-dt-ini" >
        </div>
        <div class="config-grupo">
          <span class="config-lbl">Data fim</span>
          <input type="date" class="config-input" id="fil-dt-fim" >
        </div>`;
      case 'horizonte': return `
        <div class="config-grupo">
          <span class="config-lbl">Horizonte</span>
          <select class="config-select" id="fil-horizonte">
            <option value="30">Próximos 30 dias</option>
            <option value="60">Próximos 60 dias</option>
            <option value="90">Próximos 90 dias</option>
          </select>
        </div>`;
      case 'atividade_obrig': return `
        <div class="config-grupo">
          <span class="config-lbl">Atividade <span style="color:var(--erro)">*</span></span>
          <select class="config-select" id="fil-atividade">
            <option value="">Escolha a atividade</option>
            ${_atividades.map(a=>`<option value="${a.id}">${esc(a.codigo)} — ${esc((a.nome_pt||'').substring(0,30))}</option>`).join('')}
          </select>
        </div>`;
      case 'status_rem': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação</span>
          <select class="config-select" id="fil-status-rem">
            <option value="">Todas</option>
            ${Object.entries(O_SIT).map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')}
          </select>
        </div>`;
      case 'status_canc': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação</span>
          <select class="config-select" id="fil-status-canc">
            <option value="">Todas</option>
            ${Object.entries(O_SIT).filter(([k])=>k!=='estornado').map(([k,v])=>`<option value="${k}">${v[0]}</option>`).join('')}
          </select>
        </div>`;
      case 'sit_lic': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação</span>
          <select class="config-select" id="fil-sit-lic">
            <option value="">Todas</option>
            <option value="aberta">Abertas</option>
            <option value="vencida">Prazo encerrado sem resultado</option>
            <option value="sem_exito">Sem êxito (deserta, fracassada, sem proposta)</option>
            <option value="com_propostas">Com propostas</option>
          </select>
        </div>`;
      case 'tipo_lic': return `
        <div class="config-grupo">
          <span class="config-lbl">Tipo</span>
          <select class="config-select" id="fil-tipo-lic">
            <option value="">Todos</option>
            <option value="licitacao">Licitação (pregão, concorrência, convite, cotação)</option>
            <option value="direta">Contratação direta (dispensa, inexigibilidade)</option>
          </select>
        </div>`;
      case 'sit_saldo_tdr': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação</span>
          <select class="config-select" id="fil-sit-saldo">
            <option value="a_liberar">Com saldo a liberar</option>
            <option value="liberado">Já liberado</option>
            <option value="com_saldo">Todos com saldo</option>
            <option value="acima">Contrato acima do TDR</option>
          </select>
        </div>`;
      case 'variacao_sit': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação do TDR</span>
          <select class="config-select" id="fil-var-sit">
            <option value="">Contrato terminado (fechados e aguardando pagamento)</option>
            <option value="fechado">Fechados (nada a pagar)</option>
            <option value="aguardando_pagamento">Aguardando pagamento</option>
            <option value="todos">Todos, inclusive em execução</option>
          </select>
        </div>`;
      case 'tipo_liberacao': return `
        <div class="config-grupo">
          <span class="config-lbl">Tipo</span>
          <select class="config-select" id="fil-tipo-lib">
            <option value="">Todos</option>
            <option value="encerramento_contrato">Encerramento de contrato</option>
            <option value="economia_contratacao">Economia de contratação</option>
          </select>
        </div>`;
      case 'a5_atividades': return `
        <div class="config-grupo re-grupo-largo">
          <span class="config-lbl">Atividades <span class="config-dica">nenhuma marcada = todas</span></span>
          <input type="search" class="config-input" id="fil-a5-busca" placeholder="Filtrar a lista…" aria-label="Filtrar a lista de atividades"
            oninput="a5FiltrarLista(this.value)">
          <div class="re-chk-lista" id="fil-a5-atividades" role="group" aria-label="Atividades">
            ${_atividades.map(a=>`<label class="re-chk"><input type="checkbox" value="${a.id}"><span><b class="mono">${esc(a.codigo)}</b> ${esc(a.nome_pt||'')}</span></label>`).join('')}
          </div>
          <span class="re-chk-ac">
            <button type="button" class="btn btn-secondary btn-sm" onclick="a5Marcar(true)">Marcar visíveis</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="a5Marcar(false)">Desmarcar todas</button>
          </span>
        </div>`;
      case 'responsavel_atv': return `
        <div class="config-grupo">
          <span class="config-lbl">Responsável / substituto</span>
          <select class="config-select" id="fil-resp-atv">
            <option value="">Todos</option>
            ${_usuarios.map(u=>`<option value="${u.id}">${esc(u.nome_completo||'—')}</option>`).join('')}
          </select>
        </div>`;
      case 'a5_situacao': return `
        <div class="config-grupo">
          <span class="config-lbl">Só atividades com</span>
          <select class="config-select" id="fil-a5-sit">
            <option value="">Todas</option>
            <option value="saldo_neg">Saldo livre negativo</option>
            <option value="tdr_sem_ctr">TDR aprovado ou em licitação sem contrato</option>
            <option value="ctr_acima">Contrato acima do valor do TDR</option>
            <option value="tarefa_atrasada">Tarefa atrasada</option>
          </select>
        </div>`;
      case 'a5_produtos': return `
        <div class="config-grupo">
          <span class="config-lbl">Produtos</span>
          <select class="config-select" id="fil-a5-prod">
            <option value="">Todos</option>
            <option value="pago">Pagos</option>
            <option value="a_pagar">A pagar (aprovados)</option>
            <option value="aberto">Ainda sem pagamento</option>
          </select>
        </div>`;
      case 'a5_mostrar': return `
        <div class="config-grupo re-grupo-largo">
          <span class="config-lbl">O que mostrar</span>
          <div class="re-chk-chips" id="fil-a5-mostrar" role="group" aria-label="O que mostrar">
            ${A5_BLOCOS.map(b=>`<label class="re-chk re-chk-chip"><input type="checkbox" value="${b[0]}"${b[2]?' checked':''}><span>${esc(b[1])}</span></label>`).join('')}
          </div>
        </div>`;
      case 'p6_agrupar': return sel('Agrupar por','fil-p6-agrupar',
          '<option value="fornecedor">Fornecedor</option><option value="atividade">Atividade</option><option value="ambos">Atividade e fornecedor</option>', '');
      case 'p6_situacao': return sel('Situação','fil-p6-sit',
          '<option value="a_pagar">A pagar no Financeiro</option><option value="vencidos">A pagar vencidos</option>'
          +'<option value="em_conferencia">Em conferência da coordenação</option><option value="ambos">A pagar e em conferência</option>', '');
      case 'p6_unesco': return sel('E-mail à UNESCO','fil-p6-unesco',
          '<option value="sim">Recebeu</option><option value="parcial">Recebeu em parte</option><option value="nao">Não recebeu</option>', 'Todos');
      case 'p6_vencimento': return `
        <div class="config-grupo"><span class="config-lbl">Vencimento de</span><input type="date" class="config-input" id="fil-p6-vini"></div>
        <div class="config-grupo"><span class="config-lbl">Vencimento até</span><input type="date" class="config-input" id="fil-p6-vfim"></div>`;
      case 'p6_mostrar': return `
        <div class="config-grupo re-grupo-largo">
          <span class="config-lbl">Incluir também</span>
          <div class="re-chk-chips" id="fil-p6-mostrar" role="group" aria-label="Incluir também">
            <label class="re-chk re-chk-chip"><input type="checkbox" value="so_resumo"><span>Só o resumo</span></label>
            <label class="re-chk re-chk-chip"><input type="checkbox" value="historico"><span>Histórico do produto</span></label>
            <label class="re-chk re-chk-chip"><input type="checkbox" value="emails"><span>E-mails de envio</span></label>
          </div>
        </div>`;
      case 'atividade': return `
        <div class="config-grupo">
          <span class="config-lbl">Atividade</span>
          <select class="config-select" id="fil-atividade">
            <option value="">Todas</option>
            ${_atividades.map(a=>`<option value="${a.id}">${esc(a.codigo)} — ${esc((a.nome_pt||'').substring(0,30))}</option>`).join('')}
          </select>
        </div>`;
      case 'marcador_genero': return `
        <div class="config-grupo">
          <span class="config-lbl">Marcador de gênero</span>
          <select class="config-select" id="fil-marcador">
            <option value="">Todos</option>
            <option value="0">0 · Não se aplica</option>
            <option value="1">1 · Limitado</option>
            <option value="2">2 · Significativo</option>
            <option value="3">3 · Principal</option>
          </select>
        </div>`;
      case 'resultado': return `
        <div class="config-grupo">
          <span class="config-lbl">Resultado</span>
          <select class="config-select" id="fil-resultado">
            <option value="">Todos</option>
            <option value="1">Resultado 1</option>
            <option value="2">Resultado 2</option>
            <option value="3">Resultado 3</option>
            <option value="4">Resultado 4</option>
          </select>
        </div>`;
      case 'fornecedor': return `
        <div class="config-grupo">
          <span class="config-lbl">Fornecedor</span>
          <select class="config-select" id="fil-fornecedor">
            <option value="">Todos</option>
            ${_fornecedores.map(f=>`<option value="${f.id}">${esc((f.nome||'').substring(0,35))}${f.ativo===false?' (inativo)':''}</option>`).join('')}
          </select>
        </div>`;
      case 'situacao': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação</span>
          <select class="config-select" id="fil-situacao">
            <option value="">Todas</option>
            <option value="pago">Pago</option>
            <option value="a_pagar">A pagar</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>`;
      case 'status_contrato': return `
        <div class="config-grupo">
          <span class="config-lbl">Status do contrato</span>
          <select class="config-select" id="fil-status-contrato">
            <option value="">Todos</option>
            <option value="vigente">Vigente</option>
            <option value="encerrado">Encerrado</option>
            <option value="rescindido">Rescindido</option>
            <option value="suspenso">Suspenso</option>
            <option value="aguardando_cobertura">Aguardando cobertura</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>`;
      case 'tipo_contrato': return `
        <div class="config-grupo">
          <span class="config-lbl">Tipo</span>
          <select class="config-select" id="fil-tipo-contrato">
            <option value="">Todos</option>
            <option value="Servico">Serviço</option>
            <option value="Consultoria">Consultoria</option>
            <option value="Consumo">Consumo</option>
            <option value="Equipamentos">Equipamentos</option>
            <option value="Obra">Obra</option>
            <option value="Diaria">Diária</option>
            <option value="Passagens">Passagens</option>
          </select>
        </div>`;
      case 'fase': return `
        <div class="config-grupo">
          <span class="config-lbl">Fase</span>
          <select class="config-select" id="fil-fase">
            <option value="">Todas</option>
            <option value="A_INICIAR">A Iniciar</option>
            <option value="ELABORACAO">Elaboração</option>
            <option value="LICITACAO">Licitação</option>
            <option value="ELABORADO">Elaborado</option>
            <option value="CONTRATADO">Contratado</option>
            <option value="CONCLUIDO">Concluído</option>
          </select>
        </div>`;
      case 'status_tdr': return `
        <div class="config-grupo">
          <span class="config-lbl">Status TDR</span>
          <select class="config-select" id="fil-status-tdr">
            <option value="">Todos</option>
            <option value="rascunho">Rascunho</option>
            <option value="submetido">Submetido</option>
            <option value="em_avaliacao">Em avaliação</option>
            <option value="pendente_correcao">Pendente de correção</option>
            <option value="revisao_interna">Revisão interna</option>
            <option value="ajustes">Ajustes</option>
            <option value="enviado_unesco">Enviado à UNESCO</option>
            <option value="em_revisao_unesco">Em revisão UNESCO</option>
            <option value="retorno_unesco">Retorno UNESCO</option>
            <option value="aprovado">Aprovado</option>
            <option value="em_licitacao">Em licitação</option>
            <option value="contratado">Contratado</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>`;
      case 'tipo_tdr': return `
        <div class="config-grupo">
          <span class="config-lbl">Tipo TDR</span>
          <select class="config-select" id="fil-tipo-tdr">
            <option value="">Todos</option>
            <option value="PF">Pessoa Física (PF)</option>
            <option value="PJ">Pessoa Jurídica (PJ)</option>
          </select>
        </div>`;
      case 'status_viagem': return `
        <div class="config-grupo">
          <span class="config-lbl">Status</span>
          <select class="config-select" id="fil-status-viagem">
            <option value="">Todos</option>
            <option value="rascunho">Rascunho</option>
            <option value="solicitado">Solicitado</option>
            <option value="aprovado">Aprovado</option>
            <option value="em_prestacao">Em prestação</option>
            <option value="nao_realizado">Não realizado</option>
            <option value="realizado">Realizado</option>
            <option value="cancelado">Cancelado</option>
            <option value="rejeitado">Rejeitado</option>
          </select>
        </div>`;
      case 'protocolo_viagem': return `
        <div class="config-grupo">
          <span class="config-lbl">Protocolo</span>
          <select class="config-select" id="fil-protocolo-viagem">
            <option value="">Todos</option>
            ${_protocolos.map(p=>`<option value="${p.id}">${esc(p.numero)}</option>`).join('')}
          </select>
        </div>`;
      case 'protocolo_viagem_multi': return `
        <div class="config-grupo">
          <span class="config-lbl">Protocolos</span>
          <div class="config-dica">Segure <kbd>Ctrl</kbd> para selecionar mais de um · sem seleção = todos</div>
          <select class="config-select" id="fil-protocolo-vi4-multi" multiple size="7">
            ${_protocolos.map(p=>`<option value="${p.id}">${esc(p.numero||'—')}${p.destino_principal?' — '+esc(p.destino_principal):''}</option>`).join('')}
          </select>
        </div>`;
      case 'viajante_viagem': return `
        <div class="config-grupo">
          <span class="config-lbl">Viajante</span>
          <select class="config-select" id="fil-viajante-viagem">
            <option value="">Todos</option>
            ${_viajantesNomes.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}
          </select>
        </div>`;
      case 'perfil': return `
        <div class="config-grupo">
          <span class="config-lbl">Perfil</span>
          <select class="config-select" id="fil-perfil">
            <option value="">Todos</option>
            <option value="super_admin">Super Admin</option>
            <option value="coordenacao">Coordenação</option>
            <option value="tecnico">Técnico</option>
            <option value="financeiro">Financeiro</option>
            <option value="consultor_externo">Consultor externo</option>
            <option value="visualizador">Visualizador</option>
          </select>
        </div>`;
      case 'tipo_forn': return `
        <div class="config-grupo">
          <span class="config-lbl">Tipo</span>
          <select class="config-select" id="fil-tipo-forn">
            <option value="">Todos</option>
            <option value="PF">Pessoa Física</option>
            <option value="PJ">Pessoa Jurídica</option>
          </select>
        </div>`;
      case 'ativo_forn': return `
        <div class="config-grupo">
          <span class="config-lbl">Status</span>
          <select class="config-select" id="fil-ativo">
            <option value="">Todos</option>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </div>`;
      case 'ods': return `
        <div class="config-grupo">
          <span class="config-lbl">ODS</span>
          <select class="config-select" id="fil-ods">
            <option value="">Todos</option>
            ${[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18].map(n=>`<option value="${n}">ODS ${n}${n===18?' (Igualdade étnico-racial)':''}</option>`).join('')}
          </select>
        </div>`;
      case 'dias_sem_acesso': return `
        <div class="config-grupo">
          <span class="config-lbl">Sem acesso há mais de</span>
          <select class="config-select" id="fil-dias">
            <option value="30">30 dias</option>
            <option value="60">60 dias</option>
            <option value="90">90 dias</option>
          </select>
        </div>`;
      case 'acao_log': return `
        <div class="config-grupo">
          <span class="config-lbl">Ação</span>
          <select class="config-select" id="fil-acao-log">
            <option value="">Todas</option>
            <option value="criar">Criar</option>
            <option value="editar">Editar</option>
            <option value="excluir">Excluir</option>
          </select>
        </div>`;
      case 'usuario_log': return `
        <div class="config-grupo">
          <span class="config-lbl">Usuário</span>
          <select class="config-select" id="fil-usuario-log">
            <option value="">Todos</option>
            ${_usuarios.map(u=>`<option value="${u.id}">${esc(u.nome_completo||u.id)}</option>`).join('')}
          </select>
        </div>`;
      case 'situacao_entrega': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação da Entrega</span>
          <select class="config-select" id="fil-sit-entrega">
            <option value="">Todas</option>
            <option value="pendente">Pendente</option>
            <option value="em_analise">Em Análise</option>
            <option value="aprovada">Aprovada</option>
            <option value="devolvida">Devolvida</option>
          </select>
        </div>`;
      case 'situacao_produto': return `
        <div class="config-grupo">
          <span class="config-lbl">Situação do Produto</span>
          <select class="config-select" id="fil-sit-produto">
            <option value="">Todos</option>
            <option value="pendente">Pendente</option>
            <option value="entrega_parcial">Entrega parcial</option>
            <option value="em_analise">Em Análise</option>
            <option value="devolvido">Devolvido</option>
            <option value="aprovado">Aprovado</option>
            <option value="pago">Pago</option>
            <option value="cancelado">Cancelado</option>
          </select>
        </div>`;
      case 'tem_nota_tecnica': return `
        <div class="config-grupo">
          <span class="config-lbl">Nota Técnica</span>
          <select class="config-select" id="fil-tem-nt">
            <option value="">Todos</option>
            <option value="sim">Com Nota Técnica</option>
            <option value="nao">Sem Nota Técnica</option>
          </select>
        </div>`;
      case 'tem_despacho': return `
        <div class="config-grupo">
          <span class="config-lbl">Despacho</span>
          <select class="config-select" id="fil-tem-despacho">
            <option value="">Todos</option>
            <option value="sim">Com Despacho</option>
            <option value="nao">Sem Despacho</option>
          </select>
        </div>`;
      default: return '';
    }
  }).join('');
}

function limparPreview(){
  document.getElementById('preview-area').innerHTML = previewVazio();
  const be = document.getElementById('re-btn-exp'); if(be) be.disabled = true;
}

// ══════════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════════
// fmtPct1 vem de js/config.js (compartilhado com dashboard.html)
const fmtDt  = s => !s?'—':new Date(s+'T00:00:00').toLocaleDateString('pt-BR');
const now    = ()=> new Date().toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
// resultados.codigo é 'R1'…'R4'; o filtro manda só o número
const resNum = c => String(c||'').replace(/^R/i,'');
const filVal = id => { const el=document.getElementById(id); return el?el.value:null; };
// US$ com centavos (fmtUSD do config.js arredonda para inteiro)
const usd2 = v => v==null||v==='' ? '—' : 'US$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
// Saldo oficial por atividade = vw_saldo_atividade (mesmo da Visão Geral e do razão; inclui a execução direta
// de viagens pelo TDR guarda-chuva). Relatório de saldo/execução por atividade lê daqui — nunca recalcular.
const SAL_ST_REL = { ok:['OK','rb-verde'], atencao:['Atenção','rb-ouro'], critico:['Crítico','rb-vermelho'],
  extrapolado:['Estourado','rb-vermelho'], sem_orcamento:['Sem orçamento','rb-cinza'] };
const seloSaldo = k => { const s=SAL_ST_REL[k]||[k||'—','rb-cinza']; return `<span class="rep-badge ${s[1]}">${esc(s[0])}</span>`; };
async function saldoPorAtividade(){
  const {data, error} = await db.from('vw_saldo_atividade')
    .select('id,orcamento_usd,comprometido_usd,pago_usd,a_pagar_usd,liberado_usd,saldo_livre_usd,status_saldo,excedente_contrato_usd,variacao_cambial_usd');
  if(error) throw error;
  return Object.fromEntries((data||[]).map(s=>[s.id, s]));
}
const NOTA_SALDO = `<div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Fonte: saldo oficial (vw_saldo_atividade), o mesmo da Visão Geral. Comprometido = valor planejado dos TDRs + contrato acima do TDR; inclui a execução direta da UNESCO (passagens e diárias) pelo TDR de execução direta. Saldo livre = orçamento − comprometido + liberado.</div>`;
// Texto longo (objeto, objetivo) numa linha própria abaixo do registro — ver .rep-grupo em css/folha-a4.css.
// Uso: `<tbody class="rep-grupo"><tr class="rep-mae">…</tr>${linhaDet(N,'Objeto',txt)}</tbody>`
const linhaDet = (colspan, rotulo, texto) => texto
  ? `<tr class="rep-det"><td colspan="${colspan}"><span class="rep-det-lbl">${esc(rotulo)}</span>${esc(texto)}</td></tr>` : '';

// ══════════════════════════════════════════════════════════════
// CABEÇALHO E RODAPÉ PADRÃO
// ══════════════════════════════════════════════════════════════
// Folha A4 = padrão único da plataforma (js/folha-a4.js + css/folha-a4.css).
function wrapDoc(conteudo, rel){
  const ti = temaDe(rel.tema);
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  const periodo = dtIni||dtFim
    ? 'Período: '+(dtIni?fmtDt(dtIni):'início')+' a '+(dtFim?fmtDt(dtFim):'hoje')
    : '';
  return FolhaA4.html({ id: 'doc-content', titulo: rel.titulo, selo: ti.label.toUpperCase(), tema: rel.tema, periodo, corpo: conteudo, paisagem: !!rel.paisagem });
}

// ══════════════════════════════════════════════════════════════
// MODAL DE EXPORTAÇÃO
// ══════════════════════════════════════════════════════════════
let expVolta = null;
function abrirExport() {
  const content = document.getElementById('doc-content');
  if (!content) return;
  const rel = RELATORIOS.find(r => r.id === relAtivo);
  document.getElementById('exp-rel-nome').textContent = rel ? `${rel.id} · ${rel.titulo}` : '—';
  const preview = document.getElementById('exp-preview-content');
  preview.innerHTML = content.outerHTML;
  preview.querySelector('#doc-content')?.removeAttribute('id');

  // Abre na orientação recomendada do relatório; a pessoa pode trocar (a prévia acompanha)
  expOrientar(rel?.paisagem ? 'landscape' : 'portrait');

  const m = document.getElementById('export-modal');
  if (!m.classList.contains('aberto')) expVolta = document.activeElement;
  m.classList.add('aberto');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => m.querySelector('.exp-btn')?.focus({ preventScroll: true }));
}

function fecharExport() {
  const m = document.getElementById('export-modal');
  if (!m.classList.contains('aberto')) return;
  m.classList.remove('aberto');
  document.body.style.overflow = '';
  if (expVolta && document.contains(expVolta)) expVolta.focus({ preventScroll: true });
  expVolta = null;
}

// Janela: Esc fecha, Tab preso dentro, clique no fundo fecha
const RE_FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
document.addEventListener('keydown', e => {
  const m = document.getElementById('export-modal');
  if (!m || !m.classList.contains('aberto')) return;
  if (e.key === 'Escape') { e.preventDefault(); fecharExport(); }
  else if (e.key === 'Tab') {
    const f = [...m.querySelectorAll(RE_FOCAVEIS)].filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const pri = f[0], ult = f[f.length - 1];
    if (!m.contains(document.activeElement)) { e.preventDefault(); pri.focus(); }
    else if (e.shiftKey && document.activeElement === pri) { e.preventDefault(); ult.focus(); }
    else if (!e.shiftKey && document.activeElement === ult) { e.preventDefault(); pri.focus(); }
  }
});
document.getElementById('export-modal').addEventListener('click', e => { if (e.target.id === 'export-modal') fecharExport(); });

// ── Folha A4: orientação, ajuste de largura e impressão ──────────────────
// A prévia da janela tem a largura exata do A4 (css/folha-a4.css), então o que cabe nela cabe no papel.
let expOrient = 'portrait';
function expOrientar(o) {
  expOrient = o === 'landscape' ? 'landscape' : 'portrait';
  document.querySelectorAll('#export-modal [data-orient]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.orient === expOrient)));
  const w = document.querySelector('#exp-preview-content .doc-wrap');
  if (!w) return;
  w.classList.toggle('doc-paisagem', expOrient === 'landscape');
  expAjustar(w);
}
// Se não couber, compacta (FolhaA4.ajustar: letra menor, quebra de palavra) e avisa.
function expAjustar(w) {
  const msg = FolhaA4.aviso(FolhaA4.ajustar(w), expOrient);
  const av = document.getElementById('exp-ajuste');
  if (!av) return;
  av.hidden = !msg;
  av.innerHTML = msg ? reIc('info','p') + '<span>' + esc(msg) + '</span>' : '';
}
// Monta a área de impressão: a folha da prévia (mesma orientação e ajuste) dividida em páginas A4 pelo
// FolhaA4.paginar — cabeçalho, rodapé e "Página X de Y" em cada página, em qualquer navegador.
function prepararImpressao(orientacao) {
  if (orientacao) expOrientar(orientacao);
  const el = document.querySelector('#exp-preview-content .doc-wrap');
  if (!el) return false;
  const printArea = document.getElementById('print-area');
  // visível fora da tela enquanto mede: a página precisa de layout para saber onde quebrar
  printArea.style.cssText = 'display:block;position:absolute;left:-10000px;top:0';
  if (!FolhaA4.paginar(el, printArea)) printArea.innerHTML = el.outerHTML;
  printArea.style.cssText = 'display:none';
  let s = document.getElementById('_po');
  if (!s) { s = document.createElement('style'); s.id = '_po'; document.head.appendChild(s); }
  s.textContent = FolhaA4.paginaCss(expOrient);
  return true;
}
// Texto de verdade pelo motor de impressão do navegador (Imprimir ou "Salvar como PDF"); nada sai do navegador.
function exportPrint(orientacao) {
  if (!prepararImpressao(orientacao)) return;
  const rel = RELATORIOS.find(r => r.id === relAtivo);
  const tituloAntes = document.title;
  // nome sugerido do arquivo PDF = título da página no momento da impressão
  document.title = `${relAtivo}_${(rel?.titulo || 'relatorio').replace(/[^\w\sÀ-ú-]/g,'').trim().replace(/\s+/g,'_').slice(0,40)}_${new Date().toISOString().slice(0,10)}`;
  window.addEventListener('afterprint', () => { document.getElementById('print-area').innerHTML = ''; document.title = tituloAntes; }, { once: true });
  // logos copiadas para cada página: imprime quando estiverem prontas
  const imgs = [...document.querySelectorAll('#print-area img')].filter(i => !i.complete);
  if (!imgs.length) return window.print();
  let n = imgs.length; const ir = () => { if (--n === 0) window.print(); };
  imgs.forEach(i => { i.addEventListener('load', ir, { once: true }); i.addEventListener('error', ir, { once: true }); });
  setTimeout(() => { if (n > 0) { n = -1; window.print(); } }, 3000);
}

function exportCSV() {
  if (relAtivo === 'A5' && _a5) return a5Exportar('csv');
  if (relAtivo === 'P6' && _p6) return exportarAbas(_p6.abas, 'P6_Produtos_enviados_para_pagamento', 'csv');
  const table = document.querySelector('#exp-preview-content table');
  if (!table) { alert('Nenhuma tabela encontrada neste relatório.'); return; }
  const rel = RELATORIOS.find(r => r.id === relAtivo);
  const nome = (rel?.titulo || 'relatorio').replace(/[^\w\s]/g,'').trim().replace(/\s+/g,'_').slice(0,40);
  const linhas = [];
  table.querySelectorAll('tr').forEach(tr => {
    const cols = [...tr.querySelectorAll('th,td')].map(c =>
      '"' + c.textContent.trim().replace(/\s+/g,' ').replace(/"/g,'""') + '"'
    );
    if (cols.some(c => c !== '""')) linhas.push(cols.join(';'));
  });
  _download('\uFEFF' + linhas.join('\r\n'), `${relAtivo}_${nome}_${new Date().toISOString().slice(0,10)}.csv`, 'text/csv;charset=utf-8;');
}

async function exportExcel() {
  if (relAtivo === 'A5' && _a5) return a5Exportar('xlsx');
  if (relAtivo === 'P6' && _p6) return exportarAbas(_p6.abas, 'P6_Produtos_enviados_para_pagamento', 'xlsx');
  try { await dimaLib('xlsx'); } catch (e) { toast(e.message, 'error'); return; }
  const tables = [...document.querySelectorAll('#exp-preview-content table')];
  if (!tables.length) { alert('Nenhuma tabela encontrada neste relatório.'); return; }
  const rel = RELATORIOS.find(r => r.id === relAtivo);
  const nome = (rel?.titulo || 'relatorio').replace(/[^\w\s]/g,'').trim().replace(/\s+/g,'_').slice(0,40);
  const wb = XLSX.utils.book_new();
  tables.forEach((tbl, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.table_to_sheet(tbl), `Aba${i+1}`));
  XLSX.writeFile(wb, `${relAtivo}_${nome}_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function _download(conteudo, nome, tipo) {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([conteudo], { type: tipo })),
    download: nome
  });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ══════════════════════════════════════════════════════════════
// GERADOR DE RELATÓRIOS
// ══════════════════════════════════════════════════════════════
async function gerarRelatorio(id){
  const rel = RELATORIOS.find(r=>r.id===id);
  if(!rel) return;
  const area = document.getElementById('preview-area');
  const btnExp = document.getElementById('re-btn-exp'); if(btnExp) btnExp.disabled = true;
  area.innerHTML = `<div class="re-gerando" role="status"><div class="re-spin"></div>Gerando relatório…</div>`;
  try {
    let html = '';
    switch(id){
      case 'F1': html = await relF1(); break;
      case 'F2': html = await relF2(); break;
      case 'F3': html = await relF3(); break;
      case 'C1': html = await relC1(); break;
      case 'V1': html = await relV1(); break;
      case 'P1': html = await relP1(); break;
      case 'P2': html = await relP2(); break;
      case 'A1': html = await relA1(); break;
      case 'Vi1': html = await relVi1(); break;
      case 'U1': html = await relU1(); break;
      case 'F4': html = await relF4(); break;
      case 'F5': html = await relF5(); break;
      case 'F6': html = await relF6(); break;
      case 'C2': html = await relC2(); break;
      case 'C3': html = await relC3(); break;
      case 'C4': html = await relC4(); break;
      case 'V2': html = await relV2(); break;
      case 'V3': html = await relV3(); break;
      case 'P3': html = await relP3(); break;
      case 'P4': html = await relP4(); break;
      case 'T1': html = await relT1(); break;
      case 'T2': html = await relT2(); break;
      case 'T3': html = await relT3(); break;
      case 'T4': html = await relT4(); break;
      case 'T5': html = await relT5(); break;
      case 'A2': html = await relA2(); break;
      case 'A3': html = await relA3(); break;
      case 'A4': html = await relA4(); break;
      case 'A5': html = await relA5(); break;
      case 'M1': html = await relM1(); break;
      case 'M2': html = await relM2(); break;
      case 'M4': html = await relM4(); break;
      case 'G1': html = await relG1(); break;
      case 'G2': html = await relG2(); break;
      case 'G3': html = await relG3(); break;
      case 'Vi2': html = await relVi2(); break;
      case 'Vi3': html = await relVi3(); break;
      case 'Vi4': html = await relVi4(); break;
      case 'Vi5': html = await relVi5(); break;
      case 'U4': html = await relU4(); break;
      case 'L1': html = await relL1(); break;
      case 'L4': html = await relL4(); break;
      case 'L5': html = await relL5(); break;
      case 'C5': html = await relC5(); break;
      case 'V4': html = await relV4(); break;
      case 'P5': html = await relP5(); break;
      case 'P6': html = await relP6(); break;
      case 'Or1': html = await relO1(); break;
      case 'Or2': html = await relO2(); break;
      case 'Or3': html = await relO3(); break;
      case 'Or4': html = await relO4(); break;
      case 'Or5': html = await relO5(); break;
      case 'Pt1': html = await PatRel.pt1({ situacao:filVal('fil-pat-sit'), local:filVal('fil-pat-local'), categoria:filVal('fil-pat-cat') }); break;
      case 'Pt2': html = await PatRel.pt2({ pessoa:filVal('fil-pat-pessoa') }); break;
      case 'Pt3': html = await PatRel.pt3({ data:filVal('fil-pat-data') }); break;
      case 'Pt4': html = await PatRel.pt4({ ini:filVal('fil-dt-ini'), fim:filVal('fil-dt-fim'), tipo:filVal('fil-pat-evt') }); break;
      case 'Pt5': html = await PatRel.pt5({ ini:filVal('fil-dt-ini'), fim:filVal('fil-dt-fim'), situacao_oc:filVal('fil-pat-sitoc') }); break;
      case 'Pt6': html = await PatRel.pt6({ inventario:filVal('fil-pat-inv') }); break;
      case 'Pt7': html = await PatRel.pt7({ bem:filVal('fil-pat-bem') }); break;
      case 'Pt8': html = await PatRel.pt8({ ini:filVal('fil-dt-ini'), fim:filVal('fil-dt-fim'), situacao_bx:filVal('fil-pat-sitbx') }); break;
      default: html = `<div style="padding:32px;text-align:center;color:var(--cinza-400)">Relatório <strong>${esc(id)}</strong> em desenvolvimento.</div>`;
    }
    await FolhaA4.pronto; // identificação do projeto (Dados do sistema)
    area.innerHTML = wrapDoc(html, rel) + `
      <div class="re-pos"><button type="button" class="btn btn-primary btn-sm" onclick="abrirExport()">${reIc('upload','p')}Exportar / imprimir</button></div>`;
    if(btnExp) btnExp.disabled = false;
    // Resolve imagens de buckets privados (ex.: cartões de embarque) — os
    // elementos são renderizados com data-arquivo-src e assinados aqui.
    assinarImagens(area);
  } catch(e){
    area.innerHTML = `<div class="re-erro" role="alert">Erro ao gerar relatório: ${esc(e.message||String(e))}</div>`;
  }
}

// ══════════════════════════════════════════════════════════════
// F1 — EXECUÇÃO ORÇAMENTÁRIA GERAL
// ══════════════════════════════════════════════════════════════
async function relF1(){
  const ativFil = filVal('fil-atividade');
  const resFil  = filVal('fil-resultado');

  let q = db.from('atividades')
    .select('id,codigo,nome_pt,fase,resultado:resultados(codigo,nome_pt)')
    .order('codigo');
  if(ativFil) q = q.eq('id', ativFil);
  const [{data:ativs, error}, sal] = await Promise.all([q, saldoPorAtividade()]);
  if(error) throw error;

  let rows = (ativs||[]).filter(a => sal[a.id]).map(a => ({ ...a, s: sal[a.id] }));
  if(resFil) rows = rows.filter(a => resNum(a.resultado?.codigo)===resFil);

  const soma = k => rows.reduce((t,a)=>t+Number(a.s[k]||0),0);
  const totalOrc=soma('orcamento_usd'), totalComp=soma('comprometido_usd'), totalPago=soma('pago_usd'),
        totalAPagar=soma('a_pagar_usd'), totalLivre=soma('saldo_livre_usd');

  const badgeStatus = f => {
    const m = {A_INICIAR:'rb-cinza',ELABORACAO:'rb-ouro',LICITACAO:'rb-azul',ELABORADO:'rb-azul',CONTRATADO:'rb-verde',CONCLUIDO:'rb-teal'};
    const l = {A_INICIAR:'A Iniciar',ELABORACAO:'Elaboração',LICITACAO:'Licitação',ELABORADO:'Elaborado',CONTRATADO:'Contratado',CONCLUIDO:'Concluído'};
    return `<span class="rep-badge ${m[f]||'rb-cinza'}">${l[f]||f}</span>`;
  };
  const pct = (v,t) => t>0?fmtPct1(v/t*100):'—';

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento (USD)</div><div class="rep-stat-val">${usd2(totalOrc)}</div><div class="rep-stat-sub">${rows.length} atividades</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Comprometido (USD)</div><div class="rep-stat-val">${usd2(totalComp)}</div><div class="rep-stat-sub">${pct(totalComp,totalOrc)} do orçamento</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pago (USD)</div><div class="rep-stat-val">${usd2(totalPago)}</div><div class="rep-stat-sub">${pct(totalPago,totalOrc)} do orçamento${totalAPagar>0?` · ${usd2(totalAPagar)} a pagar`:''}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo livre (USD)</div><div class="rep-stat-val">${usd2(totalLivre)}</div><div class="rep-stat-sub">orçamento − comprometido + liberado</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Execução por Atividade</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Atividade</th><th>Resultado</th><th>Fase</th>
        <th style="text-align:right">Orçamento</th>
        <th style="text-align:right">Comprometido</th>
        <th style="text-align:right">Pago</th>
        <th style="text-align:right">A pagar</th>
        <th style="text-align:right">Saldo livre</th>
        <th style="min-width:80px">Pago / orçamento</th>
      </tr></thead>
      <tbody>
      ${rows.map(a=>{
        const s=a.s, orc=Number(s.orcamento_usd||0), pago=Number(s.pago_usd||0), livre=Number(s.saldo_livre_usd||0);
        const pctExec = orc>0?(pago/orc*100):0;
        const cls = pctExec>100?'crit':pctExec>80?'warn':'';
        return `<tr>
          <td class="mono">${esc(a.codigo)}</td>
          <td>${esc(a.nome_pt)}</td>
          <td><span class="rep-badge rb-verde">${esc(a.resultado?.codigo||'R?')}</span></td>
          <td>${badgeStatus(a.fase)}</td>
          <td class="mono" style="text-align:right">${usd2(orc)}</td>
          <td class="mono" style="text-align:right">${usd2(s.comprometido_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(pago)}</td>
          <td class="mono" style="text-align:right">${usd2(s.a_pagar_usd)}</td>
          <td class="mono" style="text-align:right;${livre<0?'color:var(--erro);font-weight:700':''}">${usd2(livre)}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill ${cls}" style="width:${Math.min(100,pctExec).toFixed(0)}%"></div></div><div class="mono-sm" style="margin-top:2px">${pct(pago,orc)}</div></td>
        </tr>`;
      }).join('')}
      </tbody>
      <tfoot><tr>
        <td colspan="4"><strong>TOTAL GERAL</strong></td>
        <td class="mono" style="text-align:right">${usd2(totalOrc)}</td>
        <td class="mono" style="text-align:right">${usd2(totalComp)}</td>
        <td class="mono" style="text-align:right">${usd2(totalPago)}</td>
        <td class="mono" style="text-align:right">${usd2(totalAPagar)}</td>
        <td class="mono" style="text-align:right">${usd2(totalLivre)}</td>
        <td></td>
      </tr></tfoot>
    </table>
    ${NOTA_SALDO}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// F2 — FLUXO DE CAIXA / VENCIMENTOS
// ══════════════════════════════════════════════════════════════
async function relF2(){
  const dias = parseInt(filVal('fil-horizonte')||'30');
  const hoje = new Date();
  const fim  = new Date(hoje); fim.setDate(fim.getDate()+dias);
  const fimStr = fim.toISOString().split('T')[0];
  const hojStr = hoje.toISOString().split('T')[0];

  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');

  let q = db.from('contratos_produtos')
    .select(`id,numero_produto,descricao,valor_brl,dt_vencimento,situacao,
      contrato:contratos(numero,objeto_pt,atividade_id,fornecedor_id,fornecedor:fornecedores(nome),atividade:atividades(codigo,nome_pt))`)
    .gte('dt_vencimento', hojStr)
    .lte('dt_vencimento', fimStr)
    .not('situacao','in','("pago","cancelado")')
    .order('dt_vencimento');

  // lançamentos a pagar sem contrato (execução direta UNESCO: viagens), vencimento = retorno da viagem
  let qDir = db.from('execucao_financeira')
    .select('id,descricao,valor_brl,dt_vencimento,atividade_id,fornecedor_id,atividade:atividades(codigo),fornecedor:fornecedores(nome),tdr:tdrs(numero)')
    .is('contrato_id', null).eq('situacao','a_pagar')
    .gte('dt_vencimento', hojStr).lte('dt_vencimento', fimStr);
  if(ativFil) qDir = qDir.eq('atividade_id', ativFil);
  if(fornFil) qDir = qDir.eq('fornecedor_id', fornFil);

  const [{data, error}, {data:dir, error:eDir}] = await Promise.all([q, qDir]);
  if(error) throw error;
  if(eDir) throw eDir;

  let rows = (data||[]).map(r=>({ dt_vencimento:r.dt_vencimento, descricao:r.descricao, situacao:r.situacao, valor_brl:r.valor_brl,
    ref:r.contrato?.numero, fornecedor:r.contrato?.fornecedor?.nome, atividade:r.contrato?.atividade?.codigo,
    atividade_id:r.contrato?.atividade_id, fornecedor_id:r.contrato?.fornecedor_id }));
  if(ativFil) rows = rows.filter(r=>r.atividade_id===ativFil);
  if(fornFil) rows = rows.filter(r=>r.fornecedor_id===fornFil);
  const nDir = (dir||[]).length;
  rows = rows.concat((dir||[]).map(l=>({ dt_vencimento:l.dt_vencimento, descricao:l.descricao, situacao:'a_pagar_direto', valor_brl:l.valor_brl,
    ref:l.tdr?.numero?'TDR '+l.tdr.numero:'Sem contrato', fornecedor:l.fornecedor?.nome, atividade:l.atividade?.codigo })))
    .sort((a,b)=>String(a.dt_vencimento).localeCompare(String(b.dt_vencimento)));

  const total = rows.reduce((s,r)=>s+(Number(r.valor_brl)||0),0);

  // produto: rótulo único de situação (seloProd); lançamento sem contrato = execução direta da UNESCO
  const sitBadge = s => s==='a_pagar_direto' ? `<span class="rep-badge rb-azul">A pagar (UNESCO)</span>` : seloProd(s);

  const diasAte = dt => {
    const d = Math.ceil((new Date(dt+' 12:00')-hoje)/(1000*60*60*24));
    return `<span class="${d<=7?'rep-badge rb-vermelho':d<=15?'rep-badge rb-ouro':''}">${d}d</span>`;
  };

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Vencimentos nos Próximos ${dias} dias</div><div class="rep-stat-val">${rows.length}</div><div class="rep-stat-sub">${nDir?`${rows.length-nDir} produtos + ${nDir} execução direta`:'produtos/entregas'}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor Total a Pagar</div><div class="rep-stat-val">${fmtBRL(total)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Período</div><div class="rep-stat-val" style="font-size:13px">${fmtDt(hojStr)} — ${fmtDt(fimStr)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Vencimentos Previstos</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum vencimento nos próximos ${dias} dias.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Vencimento</th><th>Falta</th><th>Contrato / TDR</th>
        <th>Fornecedor</th><th>Atividade</th>
        <th style="text-align:right">Valor</th><th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${fmtDt(r.dt_vencimento)}</td>
        <td class="c-min">${diasAte(r.dt_vencimento)}</td>
        <td class="mono">${esc(r.ref||'—')}</td>
        <td>${esc(r.fornecedor||'—')}</td>
        <td class="mono">${esc(r.atividade||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td>${sitBadge(r.situacao)}</td>
      </tr>${linhaDet(7, r.situacao==='a_pagar_direto'?'Lançamento':'Produto', r.descricao)}</tbody>`).join('')}
      <tfoot><tr><td colspan="5"><strong>TOTAL</strong></td><td class="mono" style="text-align:right">${fmtBRL(total)}</td><td></td></tr></tfoot>
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// F3 — PAGAMENTOS REALIZADOS
// ══════════════════════════════════════════════════════════════
async function relF3(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  const sitFil = filVal('fil-situacao');
  const fornFil = filVal('fil-fornecedor');
  const ativFil = filVal('fil-atividade');

  let q = db.from('execucao_financeira')
    .select(`*,contrato:contratos(numero),atividade:atividades(codigo),tdr:tdrs(numero),fornecedor:fornecedores(nome)`)
    .order('dt_pagamento',{ascending:false});
  // período: pago pela data de pagamento; a pagar/cancelado (sem pagamento) pelo vencimento
  if(dtIni && dtFim) q = q.or(`and(dt_pagamento.gte.${dtIni},dt_pagamento.lte.${dtFim}),and(dt_pagamento.is.null,dt_vencimento.gte.${dtIni},dt_vencimento.lte.${dtFim})`);
  else if(dtIni) q = q.or(`dt_pagamento.gte.${dtIni},and(dt_pagamento.is.null,dt_vencimento.gte.${dtIni})`);
  else if(dtFim) q = q.or(`dt_pagamento.lte.${dtFim},and(dt_pagamento.is.null,dt_vencimento.lte.${dtFim})`);
  if(sitFil) q = q.eq('situacao', sitFil);
  if(fornFil) q = q.eq('fornecedor_id', fornFil);
  if(ativFil) q = q.eq('atividade_id', ativFil);

  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];

  const totBRL = rows.filter(r=>r.situacao==='pago').reduce((s,r)=>s+(r.valor_brl||0),0);
  // US$ = câmbio UNESCO do pagamento; sem ele, o estimado do lançamento (marcado com ≈)
  const usdDe = r => r.valor_usd_unesco!=null ? Number(r.valor_usd_unesco) : (r.valor_usd!=null ? Number(r.valor_usd) : null);
  const pagos = rows.filter(r=>r.situacao==='pago');
  const totUSD = pagos.reduce((s,r)=>s+(usdDe(r)||0),0);
  const nEst = pagos.filter(r=>r.valor_usd_unesco==null && r.valor_usd!=null).length;
  const aPagar = rows.filter(r=>r.situacao==='a_pagar').reduce((s,r)=>s+(r.valor_brl||0),0);

  const sitBadge = s => {
    const m = {pago:'rb-verde',a_pagar:'rb-ouro',cancelado:'rb-cinza'};
    const l = {pago:'Pago',a_pagar:'A pagar',cancelado:'Cancelado'};
    return `<span class="rep-badge ${m[s]||'rb-cinza'}">${l[s]||s}</span>`;
  };

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Pago (BRL)</div><div class="rep-stat-val">${fmtBRL(totBRL)}</div><div class="rep-stat-sub">${rows.filter(r=>r.situacao==='pago').length} lançamentos</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Pago (USD)</div><div class="rep-stat-val">${usd2(totUSD)}</div><div class="rep-stat-sub">${nEst?`câmbio UNESCO; ${nEst} estimado${nEst>1?'s':''} (≈)`:'Cotação UNESCO'}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">A Pagar (BRL)</div><div class="rep-stat-val">${fmtBRL(aPagar)}</div><div class="rep-stat-sub">${rows.filter(r=>r.situacao==='a_pagar').length} pendentes</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Lançamentos Financeiros</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Data Pagamento</th><th>Fornecedor</th><th>Contrato / TDR</th><th>Atividade</th>
        <th style="text-align:right">Valor BRL</th>
        <th style="text-align:right">Cotação</th>
        <th style="text-align:right">Valor USD</th>
        <th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${fmtDt(r.dt_pagamento)}</td>
        <td>${esc(r.fornecedor?.nome||'—')}</td>
        <td class="mono">${esc(r.contrato?.numero||(r.tdr?.numero?'TDR '+r.tdr.numero:'—'))}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td class="mono" style="text-align:right">${r.cotacao_unesco?Number(r.cotacao_unesco).toFixed(4):'—'}</td>
        <td class="mono" style="text-align:right">${r.valor_usd_unesco!=null?usd2(r.valor_usd_unesco):(r.valor_usd!=null?'≈ '+usd2(r.valor_usd):'—')}</td>
        <td>${sitBadge(r.situacao)}</td>
      </tr>${linhaDet(8, 'Descrição', r.descricao)}</tbody>`).join('')}
      <tfoot><tr>
        <td colspan="4"><strong>TOTAL PAGO</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totBRL)}</td>
        <td></td>
        <td class="mono" style="text-align:right">${usd2(totUSD)}</td>
        <td></td>
      </tr></tfoot>
    </table>
    ${nEst?`<div style="font-size:10px;color:var(--cinza-500);margin-top:8px">≈ valor em US$ estimado pela cotação do lançamento (sem câmbio UNESCO registrado no pagamento).</div>`:''}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// C1 — CARTEIRA DE CONTRATOS
// ══════════════════════════════════════════════════════════════
async function relC1(){
  const stFil   = filVal('fil-status-contrato');
  const tpFil   = filVal('fil-tipo-contrato');
  const ativFil = filVal('fil-atividade');

  let q = db.from('contratos')
    .select(`*,fornecedor:fornecedores(nome),atividade:atividades(codigo,nome_pt)`)
    .order('dt_inicio',{ascending:false});
  if(stFil) q = q.eq('status', stFil);
  if(tpFil) q = q.eq('tipo', tpFil);
  if(ativFil) q = q.eq('atividade_id', ativFil);
  // período = data de início do contrato
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  if(dtIni) q = q.gte('dt_inicio', dtIni);
  if(dtFim) q = q.lte('dt_inicio', dtFim);

  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];

  const totalContratado = rows.reduce((s,r)=>s+(r.valor_total_brl||0),0);
  const totalUtilizado  = rows.reduce((s,r)=>s+(r.valor_utilizado_brl||0),0);
  const totalSaldo      = rows.reduce((s,r)=>s+(r.saldo_brl||0),0);

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Contratos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Contratado</div><div class="rep-stat-val">${fmtBRL(totalContratado)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Utilizado</div><div class="rep-stat-val">${fmtBRL(totalUtilizado)}</div><div class="rep-stat-sub">${fmtPct1(totalContratado>0?totalUtilizado/totalContratado*100:0)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo Total</div><div class="rep-stat-val">${fmtBRL(totalSaldo)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contratos</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Atividade</th>
        <th style="text-align:right">Total</th>
        <th style="text-align:right">Utilizado</th>
        <th style="text-align:right">Saldo</th>
        <th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_total_brl)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_utilizado_brl)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.saldo_brl)}</td>
        <td>${seloCont(r.status)}</td>
      </tr><tr class="rep-det"><td colspan="6"><span class="rep-det-lbl">Fornecedor</span>${esc(r.fornecedor?.nome||'—')}<span class="rep-det-lbl" style="margin-left:14px">Tipo</span>${tipoCont(r.tipo)}<span class="rep-det-lbl" style="margin-left:14px">Vigência</span><span style="white-space:nowrap">${fmtDt(r.dt_inicio)} a ${fmtDt(r.dt_fim)}</span></td></tr></tbody>`).join('')}
      <tfoot><tr>
        <td colspan="2"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totalContratado)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(totalUtilizado)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(totalSaldo)}</td>
        <td></td>
      </tr></tfoot>
    </table>
  </div>`;
}

// Locais de V1–V4, P1–P5, U1, U4, L4:
// nº do contrato em fonte de máquina que pode quebrar no hífen/barra (td sem .mono), com o nº do produto embaixo
const _vpContrato = (num, np) => `<span style="display:block;font-family:var(--font-mono);font-size:10px">${esc(num||'—')}</span>${np!=null&&np!==''?`<span class="rep-sub">Produto #${esc(np)}</span>`:''}`;
// e-mail menor e com ponto de quebra depois de @ e . (sem espaço, alargava a coluna)
const _vpEmail = s => s ? `<span class="rep-sm">${esc(s).replace(/([@.])/g,'$1<wbr>')}</span>` : '—';
// nº SEI do despacho só até o ano ("SEI-0820.012…/2026"); o resto (unidade) fica fora da célula
const _vpSeiCurto = s => { const m = String(s||'').match(/^(.*?\/\d{4})/); return m ? m[1] : String(s||''); };
// data de timestamptz no fuso do Acre
const _vpDia = s => !s ? '—' : new Date(s).toLocaleDateString('pt-BR',{timeZone:'America/Rio_Branco'});
const _vpHora = s => !s ? '' : new Date(s).toLocaleTimeString('pt-BR',{timeZone:'America/Rio_Branco',hour:'2-digit',minute:'2-digit'});

// ══════════════════════════════════════════════════════════════
// V1 — CADASTRO DE FORNECEDORES
// ══════════════════════════════════════════════════════════════
async function relV1(){
  const tpFil  = filVal('fil-tipo-forn');
  const atFil  = filVal('fil-ativo');

  let q = db.from('fornecedores')
    .select(`*,contratos(id,valor_total_brl,status)`)
    .order('nome');
  if(tpFil) q = q.eq('tipo', tpFil);
  if(atFil!==null&&atFil!=='') q = q.eq('ativo', atFil==='true');

  const {data, error} = await q;
  if(error) throw error;
  const rows = (data||[]).map(f=>{
    const seenC=new Set();
    // contrato cancelado não conta (nem na contagem nem no total contratado)
    return {...f, contratos:(f.contratos||[]).filter(c=>{ if(c.status==='cancelado'||seenC.has(c.id)) return false; seenC.add(c.id); return true; })};
  });

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Fornecedores</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pessoa Física</div><div class="rep-stat-val">${rows.filter(r=>r.tipo==='PF').length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pessoa Jurídica</div><div class="rep-stat-val">${rows.filter(r=>r.tipo==='PJ').length}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Fornecedores</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Nome</th><th>Tipo</th><th>CPF/CNPJ</th><th>E-mail</th>
        <th style="text-align:center">Contratos</th>
        <th style="text-align:right">Total Contratado</th>
        <th>Status</th>
      </tr></thead>
      <tbody>
      ${rows.map(r=>{
        const totalContr = (r.contratos||[]).reduce((s,c)=>s+(c.valor_total_brl||0),0);
        return `<tr>
          <td style="font-weight:500">${esc(r.nome)}</td>
          <td><span class="rep-badge ${r.tipo==='PF'?'rb-azul':'rb-ouro'}">${esc(r.tipo)}</span></td>
          <td class="mono">${esc(r.cpf_cnpj||'—')}</td>
          <td>${_vpEmail(r.email)}</td>
          <td class="mono" style="text-align:center">${(r.contratos||[]).length}</td>
          <td class="mono" style="text-align:right">${fmtBRL(totalContr)}</td>
          <td><span class="rep-badge ${r.ativo?'rb-verde':'rb-cinza'}">${r.ativo?'Ativo':'Inativo'}</span></td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Contratos e total contratado sem os contratos cancelados.</div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// P1 — STATUS DE ENTREGAS
// ══════════════════════════════════════════════════════════════
async function relP1(){
  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');
  const sitFil  = filVal('fil-sit-produto');
  const dtIni   = filVal('fil-dt-ini');
  const dtFim   = filVal('fil-dt-fim');

  let q = db.from('contratos_produtos')
    .select(`*,contrato:contratos(numero,atividade_id,fornecedor_id,fornecedor:fornecedores(nome),atividade:atividades(codigo))`)
    .order('dt_vencimento');
  if(sitFil) q = q.eq('situacao', sitFil);
  // período = vencimento do produto
  if(dtIni)  q = q.gte('dt_vencimento', dtIni);
  if(dtFim)  q = q.lte('dt_vencimento', dtFim);

  const {data, error} = await q;
  if(error) throw error;
  let rows = data||[];
  if(ativFil) rows = rows.filter(r=>r.contrato?.atividade_id===ativFil);
  if(fornFil) rows = rows.filter(r=>r.contrato?.fornecedor_id===fornFil);

  const cnt = s => rows.filter(r=>r.situacao===s).length;

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Produtos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pendentes</div><div class="rep-stat-val">${cnt('pendente')}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Em Avaliação</div><div class="rep-stat-val">${cnt('em_analise')}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pagos</div><div class="rep-stat-val">${cnt('pago')}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Produtos / Entregas</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato · produto</th><th>Fornecedor</th><th>Atividade</th>
        <th>Vencimento</th><th>Entrega</th>
        <th style="text-align:right">Valor</th>
        <th style="text-align:right">% Aprov.</th>
        <th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${_vpContrato(r.contrato?.numero, r.numero_produto)}</td>
        <td>${esc(r.contrato?.fornecedor?.nome||'—')}</td>
        <td class="mono">${esc(r.contrato?.atividade?.codigo||'—')}</td>
        <td class="mono">${fmtDt(r.dt_vencimento)}</td>
        <td class="mono">${fmtDt(r.dt_entrega)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td class="mono" style="text-align:right">${r.pct_aprovado!=null?fmtPct1(r.pct_aprovado):'—'}</td>
        <td>${seloProd(r.situacao)}</td>
      </tr>${linhaDet(8,'Produto',r.descricao)}</tbody>`).join('')}
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// P2 — ATRASOS NA ENTREGA
// ══════════════════════════════════════════════════════════════
async function relP2(){
  const hoje = new Date().toISOString().split('T')[0];
  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');

  const {data, error} = await db.from('contratos_produtos')
    .select(`*,contrato:contratos(numero,atividade_id,fornecedor_id,fornecedor:fornecedores(nome),atividade:atividades(codigo))`)
    .lt('dt_vencimento', hoje)
    .is('dt_entrega', null)
    .not('situacao','in','("pago","cancelado")')
    .order('dt_vencimento');
  if(error) throw error;
  let rows = data||[];
  if(ativFil) rows = rows.filter(r=>r.contrato?.atividade_id===ativFil);
  if(fornFil) rows = rows.filter(r=>r.contrato?.fornecedor_id===fornFil);

  const diasAtraso = dt => Math.ceil((new Date()-new Date(dt+' 12:00'))/(1000*60*60*24));
  const totalVal   = rows.reduce((s,r)=>s+(r.valor_brl||0),0);

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Produtos em Atraso</div><div class="rep-stat-val" style="color:var(--erro)">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor em Risco</div><div class="rep-stat-val">${fmtBRL(totalVal)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Atraso Médio</div><div class="rep-stat-val">${rows.length>0?Math.round(rows.reduce((s,r)=>s+diasAtraso(r.dt_vencimento),0)/rows.length):0} dias</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Produtos com Atraso na Entrega</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum produto em atraso.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato · produto</th><th>Fornecedor</th><th>Atividade</th>
        <th>Vencimento</th><th>Dias em Atraso</th>
        <th style="text-align:right">Valor</th><th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${_vpContrato(r.contrato?.numero, r.numero_produto)}</td>
        <td>${esc(r.contrato?.fornecedor?.nome||'—')}</td>
        <td class="mono">${esc(r.contrato?.atividade?.codigo||'—')}</td>
        <td class="mono">${fmtDt(r.dt_vencimento)}</td>
        <td><span class="rep-badge ${diasAtraso(r.dt_vencimento)>30?'rb-vermelho':'rb-ouro'}">${diasAtraso(r.dt_vencimento)} dias</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td>${seloProd(r.situacao)}</td>
      </tr>${linhaDet(7,'Produto',r.descricao)}</tbody>`).join('')}
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// A1 — EXECUÇÃO POR ATIVIDADE
// ══════════════════════════════════════════════════════════════
async function relA1(){
  const resFil  = filVal('fil-resultado');
  const faseFil = filVal('fil-fase');

  let q = db.from('atividades')
    .select(`*,resultado:resultados(codigo,nome_pt),
      responsaveis:atividade_responsaveis(papel,ativo,usuario:usuarios!usuario_id(nome_completo)),
      tdrs(id,status,valor_brl)`)
    .order('codigo');
  if(faseFil) q = q.eq('fase', faseFil);

  const [{data, error}, sal] = await Promise.all([q, saldoPorAtividade()]);
  if(error) throw error;
  let rows = data||[];
  if(resFil) rows = rows.filter(a=>resNum(a.resultado?.codigo)===resFil);

  const faseLabel = {A_INICIAR:'A Iniciar',ELABORACAO:'Elaboração',LICITACAO:'Licitação',ELABORADO:'Elaborado',CONTRATADO:'Contratado',CONCLUIDO:'Concluído'};
  const faseClass = {A_INICIAR:'rb-cinza',ELABORACAO:'rb-ouro',LICITACAO:'rb-azul',ELABORADO:'rb-azul',CONTRATADO:'rb-verde',CONCLUIDO:'rb-teal'};

  return `
  <div class="rep-secao">
    <div class="rep-secao-titulo">Atividades — Execução e Fase</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Atividade</th><th>Res.</th><th>Fase</th>
        <th>Responsável</th>
        <th style="text-align:right">Orçamento</th>
        <th style="text-align:right">Comprometido</th>
        <th style="text-align:right">Pago</th>
        <th style="text-align:right">Saldo livre</th>
        <th style="text-align:center">TDRs</th>
      </tr></thead>
      <tbody>
      ${rows.map(a=>{
        const sa=sal[a.id]||{}, saldo=Number(sa.saldo_livre_usd||0);
        const nomesPapel=p=>[...new Set((a.responsaveis||[]).filter(r=>r.ativo&&r.papel===p).map(r=>r.usuario?.nome_completo).filter(Boolean))];
        const resps=nomesPapel('responsavel'), subs=nomesPapel('substituto');
        const tdrsAprov=(a.tdrs||[]).filter(t=>['aprovado','em_licitacao','contratado'].includes(t.status)).length;
        return `<tr>
          <td class="mono">${esc(a.codigo)}</td>
          <td>${esc(a.nome_pt)}</td>
          <td><span class="rep-badge rb-verde">${esc(a.resultado?.codigo||'R?')}</span></td>
          <td><span class="rep-badge ${faseClass[a.fase]||'rb-cinza'}">${faseLabel[a.fase]||a.fase}</span></td>
          <td style="font-size:10px">${esc(resps.join(', ')||'—')}${subs.length?`<br><span class="rep-sm">Substituto: ${esc(subs.join(', '))}</span>`:''}</td>
          <td class="mono" style="text-align:right">${usd2(a.orcamento_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(sa.comprometido_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(sa.pago_usd)}</td>
          <td class="mono" style="text-align:right;${saldo<0?'color:var(--erro);font-weight:700':''}">${usd2(saldo)}</td>
          <td class="mono" style="text-align:center">${tdrsAprov}/${(a.tdrs||[]).length}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
    ${NOTA_SALDO}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// Vi1 — PROTOCOLOS DE VIAGEM
// ══════════════════════════════════════════════════════════════
// Protocolo cancelado ou rejeitado não entra em total de gasto (Vi1, Vi2, Vi3; Vi5 usa o mesmo critério)
const VI_FORA_TOTAL = ['cancelado','rejeitado'];
async function relVi1(){
  const dtIni  = filVal('fil-dt-ini');
  const dtFim  = filVal('fil-dt-fim');
  const stFil  = filVal('fil-status-viagem');
  const protFil = filVal('fil-protocolo-viagem');

  let q = db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .order('dt_saida',{ascending:false});
  if(dtIni)   q = q.gte('dt_saida', dtIni);
  if(dtFim)   q = q.lte('dt_saida', dtFim);
  if(stFil)   q = q.eq('situacao', stFil);
  if(protFil) q = q.eq('id', protFil);

  const {data, error} = await q;
  if(error) throw error;

  const rows = (data||[]).map(p=>{
    const seenV=new Set();
    const viajantes=(p.viajantes||[]).filter(v=>{if(seenV.has(v.id))return false;seenV.add(v.id);return true;});
    const total=viajantes.reduce((s,v)=>{
      const seenT=new Set(), seenD=new Set();
      const pass=(v.trechos||[]).filter(t=>{if(seenT.has(t.id))return false;seenT.add(t.id);return true;})
        .reduce((st,t)=>st+parseFloat(t.valor||0),0);
      const diar=(v.diarias||[]).filter(d=>{if(seenD.has(d.id))return false;seenD.add(d.id);return true;})
        .reduce((sd,d)=>sd+parseFloat(d.valor_unitario||0)*parseFloat(d.quantidade||d.qtd_dias||0),0);
      return s+pass+diar;
    },0);
    return {...p, viajantes, _total:total, _fora:VI_FORA_TOTAL.includes(p.situacao)};
  });

  // protocolo cancelado ou rejeitado aparece na lista, mas fica fora dos totais (mesmo critério do Vi5)
  const vivos = rows.filter(r=>!r._fora), nFora = rows.length - vivos.length;
  const totalGeral = vivos.reduce((s,r)=>s+r._total,0);
  const stBadge = s=>{
    const m={rascunho:'rb-cinza',solicitado:'rb-ouro',aprovado:'rb-verde',em_prestacao:'rb-teal',realizado:'rb-azul',nao_realizado:'rb-ouro',cancelado:'rb-vermelho',rejeitado:'rb-vermelho'};
    const l={rascunho:'Rascunho',solicitado:'Solicitado',aprovado:'Aprovado',em_prestacao:'Em prestação',realizado:'Realizado',nao_realizado:'Não realizado',cancelado:'Cancelado',rejeitado:'Rejeitado'};
    return`<span class="rep-badge ${m[s]||'rb-cinza'}">${l[s]||esc(s||'—')}</span>`;
  };

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Protocolos</div><div class="rep-stat-val">${rows.length}</div>${nFora?`<div class="rep-stat-sub">${nFora} cancelado(s) ou rejeitado(s) fora dos totais</div>`:''}</div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Viajantes</div><div class="rep-stat-val">${vivos.reduce((s,r)=>s+r.viajantes.length,0)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Estimado</div><div class="rep-stat-val">${fmtBRL(totalGeral)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Protocolos de Viagem</div>
    <table class="rep-tbl">
      <thead><tr>
        <th class="c-min">Número</th><th>Destino</th>
        <th>Saída</th><th>Retorno</th>
        <th style="text-align:center">Viajantes</th>
        <th style="text-align:right">Total Est.</th>
        <th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td>${esc(r.destino_principal||'—')}</td>
        <td class="mono">${fmtDt(r.dt_saida)}</td>
        <td class="mono">${fmtDt(r.dt_retorno)}</td>
        <td class="mono" style="text-align:center">${r.viajantes.length}</td>
        <td class="mono" style="text-align:right${r._fora?';color:var(--cinza-400);text-decoration:line-through':''}">${fmtBRL(r._total)}</td>
        <td>${stBadge(r.situacao)}</td>
      </tr>${linhaDet(7,'Objetivo',r.objetivo)}</tbody>`).join('')}
      <tfoot><tr><td colspan="5"><strong>TOTAL GERAL</strong>${nFora?'<span class="rep-sub">sem cancelados e rejeitados</span>':''}</td><td class="mono" style="text-align:right">${fmtBRL(totalGeral)}</td><td></td></tr></tfoot>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// F4 — EVOLUÇÃO DA COTAÇÃO USD
// ══════════════════════════════════════════════════════════════
async function relF4(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  let q = db.from('cotacoes_usd').select('id,cotacao,cotacao_anterior,variacao_pct,data_ref,fonte').order('data_ref',{ascending:true});
  if(dtIni) q = q.gte('data_ref', dtIni);
  if(dtFim) q = q.lte('data_ref', dtFim);
  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  const ult = rows[rows.length-1];
  const prim = rows[0];
  const varAcum = (ult&&prim&&prim.cotacao>0)?((ult.cotacao-prim.cotacao)/prim.cotacao*100):0;
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Registros no Período</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Cotação Atual</div><div class="rep-stat-val">${ult?Number(ult.cotacao).toFixed(4):'—'}</div><div class="rep-stat-sub">${ult?fmtDt(ult.data_ref):''}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Variação Acumulada</div><div class="rep-stat-val" style="color:${varAcum>=0?'var(--sucesso)':'var(--erro)'}">${varAcum>=0?'+':''}${varAcum.toFixed(2)}%</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Histórico da Cotação USD</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Data Ref.</th><th>Cotação (BRL/USD)</th><th>Anterior</th><th>Variação</th><th>Fonte</th>
      </tr></thead>
      <tbody>
      ${rows.map(r=>{
        const v=parseFloat(r.variacao_pct||0);
        return `<tr>
          <td class="mono">${fmtDt(r.data_ref)}</td>
          <td class="mono" style="font-weight:600">${Number(r.cotacao).toFixed(4)}</td>
          <td class="mono">${r.cotacao_anterior?Number(r.cotacao_anterior).toFixed(4):'—'}</td>
          <td><span class="rep-badge ${v>0?'rb-vermelho':v<0?'rb-verde':'rb-cinza'}">${v>=0?'+':''}${v.toFixed(2)}%</span></td>
          <td style="font-size:10px">${esc(r.fonte||'—')}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// F5 — SALDO POR ATIVIDADE
// ══════════════════════════════════════════════════════════════
async function relF5(){
  const ativFil = filVal('fil-atividade');
  const resFil  = filVal('fil-resultado');
  const faseFil = filVal('fil-fase');
  let q = db.from('atividades').select('id,codigo,nome_pt,fase,resultado:resultados(codigo)').order('codigo');
  if(faseFil) q = q.eq('fase',faseFil);
  if(ativFil) q = q.eq('id',ativFil);
  const [{data, error}, sal] = await Promise.all([q, saldoPorAtividade()]);
  if(error) throw error;
  let rows = (data||[]).filter(a=>sal[a.id]).map(a=>({...a, s:sal[a.id]}));
  if(resFil) rows = rows.filter(a=>resNum(a.resultado?.codigo)===resFil);
  const soma = k => rows.reduce((t,a)=>t+Number(a.s[k]||0),0);
  const totOrc=soma('orcamento_usd'), totComp=soma('comprometido_usd'), totPago=soma('pago_usd'),
        totLib=soma('liberado_usd'), totSald=soma('saldo_livre_usd');
  const nEst = rows.filter(a=>a.s.status_saldo==='extrapolado').length;
  const faseL={A_INICIAR:'A Iniciar',ELABORACAO:'Elaboração',LICITACAO:'Licitação',ELABORADO:'Elaborado',CONTRATADO:'Contratado',CONCLUIDO:'Concluído'};
  const faseC={A_INICIAR:'rb-cinza',ELABORACAO:'rb-ouro',LICITACAO:'rb-azul',ELABORADO:'rb-azul',CONTRATADO:'rb-verde',CONCLUIDO:'rb-teal'};
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento (USD)</div><div class="rep-stat-val">${usd2(totOrc)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Comprometido (USD)</div><div class="rep-stat-val">${usd2(totComp)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pago (USD)</div><div class="rep-stat-val">${usd2(totPago)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo livre (USD)</div><div class="rep-stat-val">${usd2(totSald)}</div><div class="rep-stat-sub">${nEst?`${nEst} atividade${nEst>1?'s':''} estourada${nEst>1?'s':''}`:'nenhuma estourada'}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Saldo por Atividade</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Atividade</th><th>Res.</th><th>Fase</th>
        <th style="text-align:right">Orçamento</th>
        <th style="text-align:right">Comprometido</th>
        <th style="text-align:right">Pago</th>
        <th style="text-align:right">Liberado</th>
        <th style="text-align:right">Saldo livre</th>
        <th>Situação</th>
      </tr></thead>
      <tbody>
      ${rows.map(a=>{
        const sald=Number(a.s.saldo_livre_usd||0);
        return `<tr>
          <td class="mono">${esc(a.codigo)}</td>
          <td>${esc(a.nome_pt)}</td>
          <td><span class="rep-badge rb-verde">${esc(a.resultado?.codigo||'R?')}</span></td>
          <td><span class="rep-badge ${faseC[a.fase]||'rb-cinza'}">${faseL[a.fase]||a.fase}</span></td>
          <td class="mono" style="text-align:right">${usd2(a.s.orcamento_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(a.s.comprometido_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(a.s.pago_usd)}</td>
          <td class="mono" style="text-align:right">${usd2(a.s.liberado_usd)}</td>
          <td class="mono" style="text-align:right;font-weight:${sald<0?'700':'400'};color:${sald<0?'var(--erro)':'inherit'}">${usd2(sald)}</td>
          <td>${seloSaldo(a.s.status_saldo)}</td>
        </tr>`;
      }).join('')}
      </tbody>
      <tfoot><tr>
        <td colspan="4"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${usd2(totOrc)}</td>
        <td class="mono" style="text-align:right">${usd2(totComp)}</td>
        <td class="mono" style="text-align:right">${usd2(totPago)}</td>
        <td class="mono" style="text-align:right">${usd2(totLib)}</td>
        <td class="mono" style="text-align:right">${usd2(totSald)}</td>
        <td></td>
      </tr></tfoot>
    </table>
    ${NOTA_SALDO}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// F6 — INADIMPLÊNCIA / ATRASOS
// ══════════════════════════════════════════════════════════════
async function relF6(){
  const hoje = new Date().toISOString().split('T')[0];
  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');
  const {data, error} = await db.from('contratos_produtos')
    .select(`*,contrato:contratos(numero,atividade_id,fornecedor_id,fornecedor:fornecedores(nome),atividade:atividades(codigo))`)
    .lt('dt_vencimento', hoje)
    .not('situacao','in','("pago","cancelado")')
    .order('dt_vencimento');
  if(error) throw error;
  let rows = data||[];
  if(ativFil) rows = rows.filter(r=>r.contrato?.atividade_id===ativFil);
  if(fornFil) rows = rows.filter(r=>r.contrato?.fornecedor_id===fornFil);
  rows = rows.map(r=>({ ...r, ref:r.contrato?.numero, forn:r.contrato?.fornecedor?.nome, ativ:r.contrato?.atividade?.codigo }));
  // lançamentos sem contrato (execução direta UNESCO: viagens) a pagar com vencimento passado
  let qDir = db.from('execucao_financeira')
    .select('id,descricao,valor_brl,dt_vencimento,situacao,atividade:atividades(codigo),fornecedor:fornecedores(nome),tdr:tdrs(numero)')
    .is('contrato_id', null).eq('situacao','a_pagar').lt('dt_vencimento', hoje);
  if(ativFil) qDir = qDir.eq('atividade_id', ativFil);
  if(fornFil) qDir = qDir.eq('fornecedor_id', fornFil);
  const {data:dir, error:eDir} = await qDir;
  if(eDir) throw eDir;
  rows = rows.concat((dir||[]).map(l=>({ descricao:l.descricao, valor_brl:l.valor_brl, dt_vencimento:l.dt_vencimento, situacao:'a_pagar_direto',
    ref:l.tdr?.numero?'TDR '+l.tdr.numero:'Sem contrato', forn:l.fornecedor?.nome, ativ:l.atividade?.codigo })))
    .sort((a,b)=>String(a.dt_vencimento).localeCompare(String(b.dt_vencimento)));
  const totalVal = rows.reduce((s,r)=>s+(Number(r.valor_brl)||0),0);
  const diasAt = dt=>Math.ceil((new Date()-new Date(dt+' 12:00'))/(864e5));
  // produto: rótulo único de situação (seloProd); lançamento sem contrato = execução direta da UNESCO
  const sitBadge = s => s==='a_pagar_direto' ? `<span class="rep-badge rb-azul">A pagar (UNESCO)</span>` : seloProd(s);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Itens em Atraso/Inadimplentes</div><div class="rep-stat-val" style="color:var(--erro)">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor em Aberto</div><div class="rep-stat-val">${fmtBRL(totalVal)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Atraso Médio</div><div class="rep-stat-val">${rows.length?Math.round(rows.reduce((s,r)=>s+diasAt(r.dt_vencimento),0)/rows.length):0} dias</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pagamentos em Atraso (produtos e execução direta)</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Sem inadimplências no período.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato / TDR</th><th>Fornecedor</th><th>Atividade</th>
        <th>Vencimento</th><th>Atraso</th>
        <th style="text-align:right">Valor</th><th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.ref||'—')}</td>
        <td>${esc(r.forn||'—')}</td>
        <td class="mono">${esc(r.ativ||'—')}</td>
        <td class="mono">${fmtDt(r.dt_vencimento)}</td>
        <td><span class="rep-badge ${diasAt(r.dt_vencimento)>60?'rb-vermelho':diasAt(r.dt_vencimento)>30?'rb-ouro':'rb-cinza'}">${diasAt(r.dt_vencimento)}d</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td>${sitBadge(r.situacao)}</td>
      </tr>${linhaDet(7, r.situacao==='a_pagar_direto'?'Lançamento':'Produto', r.descricao)}</tbody>`).join('')}
      <tfoot><tr><td colspan="5"><strong>TOTAL</strong></td><td class="mono" style="text-align:right">${fmtBRL(totalVal)}</td><td></td></tr></tfoot>
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// C2 — CONTRATOS PRÓXIMOS DO VENCIMENTO
// ══════════════════════════════════════════════════════════════
async function relC2(){
  const dias = parseInt(filVal('fil-horizonte')||'30');
  const hoje = new Date();
  const fim  = new Date(hoje); fim.setDate(fim.getDate()+dias);
  const hojStr = hoje.toISOString().split('T')[0];
  const fimStr = fim.toISOString().split('T')[0];
  const stFil  = filVal('fil-status-contrato');
  let q = db.from('contratos')
    .select(`*,fornecedor:fornecedores(nome),atividade:atividades(codigo)`)
    .gte('dt_fim', hojStr).lte('dt_fim', fimStr).order('dt_fim');
  if(stFil) q = q.eq('status', stFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  const diasAte = dt=>Math.ceil((new Date(dt+' 12:00')-hoje)/864e5);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos a Vencer (${dias}d)</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor Total em Risco</div><div class="rep-stat-val">${fmtBRL(rows.reduce((s,r)=>s+(r.saldo_brl||0),0))}</div><div class="rep-stat-sub">saldo remanescente</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Prazo</div><div class="rep-stat-val" style="font-size:13px">${fmtDt(hojStr)} — ${fmtDt(fimStr)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contratos com Encerramento Próximo</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum contrato a vencer nos próximos ${dias} dias.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Atividade</th><th>Tipo</th>
        <th>Vencimento</th><th>Falta</th>
        <th style="text-align:right">Saldo BRL</th><th>Situação</th>
      </tr></thead>
      ${rows.map(r=>{const d=diasAte(r.dt_fim);return`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="c-min">${tipoCont(r.tipo)}</td>
        <td class="mono">${fmtDt(r.dt_fim)}</td>
        <td><span class="rep-badge ${d<=7?'rb-vermelho':d<=15?'rb-ouro':'rb-cinza'}">${d}d</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(r.saldo_brl)}</td>
        <td>${seloCont(r.status)}</td>
      </tr>${linhaDet(7, 'Fornecedor', r.fornecedor?.nome||'—')}</tbody>`;}).join('')}
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// C3 — EXECUÇÃO POR CONTRATO
// ══════════════════════════════════════════════════════════════
async function relC3(){
  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');
  let q = db.from('contratos')
    .select(`*,fornecedor:fornecedores(id,nome),atividade:atividades(id,codigo),
      produtos:contratos_produtos(id,situacao,valor_brl)`)
    .order('numero');
  if(ativFil) q = q.eq('atividade_id', ativFil);
  if(fornFil) q = q.eq('fornecedor_id', fornFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = (data||[]).map(c=>{
    const seen=new Set();
    return {...c,produtos:(c.produtos||[]).filter(p=>{if(seen.has(p.id))return false;seen.add(p.id);return true;})};
  });
  // "Pago" = Σ dos produtos pagos do contrato — a mesma conta no cartão e na coluna
  const pagoDe = c => (c.produtos||[]).filter(p=>p.situacao==='pago').reduce((s,p)=>s+(Number(p.valor_brl)||0),0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Contratado</div><div class="rep-stat-val">${fmtBRL(rows.reduce((s,r)=>s+(r.valor_total_brl||0),0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Pago</div><div class="rep-stat-val">${fmtBRL(rows.reduce((s,c)=>s+pagoDe(c),0))}</div><div class="rep-stat-sub">produtos pagos</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Execução por Contrato</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Atividade</th>
        <th style="text-align:right">Total</th>
        <th style="text-align:right">Pago</th>
        <th style="text-align:right">A Pagar</th>
        <th style="text-align:right">Saldo</th>
        <th style="min-width:52px">Exec.</th>
      </tr></thead>
      ${rows.map(c=>{
        const prods=c.produtos||[];
        const pago   =pagoDe(c);
        const aPagar =prods.filter(p=>!['pago','cancelado'].includes(p.situacao)).reduce((s,p)=>s+(p.valor_brl||0),0);
        const cancel =prods.filter(p=>p.situacao==='cancelado').reduce((s,p)=>s+(p.valor_brl||0),0);
        const total  =c.valor_total_brl||0;
        const pct    =total>0?pago/total*100:0;
        return `<tbody class="rep-grupo"><tr class="rep-mae">
          <td class="mono">${esc(c.numero||'—')}</td>
          <td class="mono">${esc(c.atividade?.codigo||'—')}</td>
          <td class="mono" style="text-align:right">${fmtBRL(total)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(pago)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(aPagar)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(c.saldo_brl)}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill ${pct>80?'crit':pct>50?'warn':''}" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div><div class="mono-sm">${fmtPct1(pct)}</div></td>
        </tr><tr class="rep-det"><td colspan="7"><span class="rep-det-lbl">Fornecedor</span>${esc(c.fornecedor?.nome||'—')}${cancel>0?`<span class="rep-det-lbl" style="margin-left:14px">Cancelado</span><span style="white-space:nowrap">${fmtBRL(cancel)}</span>`:''}</td></tr></tbody>`;
      }).join('')}
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// C4 — CONTRATOS SEM DOCUMENTOS
// ══════════════════════════════════════════════════════════════
async function relC4(){
  const ativFil = filVal('fil-atividade');
  let q = db.from('contratos')
    .select(`*,fornecedor:fornecedores(nome),atividade:atividades(id,codigo)`)
    .order('numero');
  if(ativFil) q = q.eq('atividade_id', ativFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = (data||[]).filter(c=>!c.contrato_assinado_url);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos sem PDF Assinado</div><div class="rep-stat-val" style="color:var(--erro)">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor sem Documentação</div><div class="rep-stat-val">${fmtBRL(rows.reduce((s,r)=>s+(r.valor_total_brl||0),0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos Vigentes</div><div class="rep-stat-val">${rows.filter(r=>r.status==='vigente').length}</div><div class="rep-stat-sub">sem documento</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contratos sem Documentação</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Todos os contratos possuem documentação.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Atividade</th><th>Tipo</th>
        <th>Início</th><th>Fim</th>
        <th style="text-align:right">Valor Total</th><th>Situação</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="c-min">${tipoCont(r.tipo)}</td>
        <td class="mono">${fmtDt(r.dt_inicio)}</td>
        <td class="mono">${fmtDt(r.dt_fim)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_total_brl)}</td>
        <td>${seloCont(r.status)}</td>
      </tr>${linhaDet(7, 'Fornecedor', r.fornecedor?.nome||'—')}</tbody>`).join('')}
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// V2 — CONCENTRAÇÃO DE CONTRATOS
// ══════════════════════════════════════════════════════════════
async function relV2(){
  const tpFil = filVal('fil-tipo-forn');
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  let q = db.from('fornecedores').select(`id,nome,tipo,ativo,contratos(id,valor_total_brl,status,dt_inicio)`).order('nome');
  if(tpFil) q = q.eq('tipo', tpFil);
  // pagamentos sem contrato (execução direta: viagens pagas pela UNESCO), no período pela data de pagamento/vencimento
  let qDir = db.from('execucao_financeira').select('fornecedor_id,valor_brl,situacao,dt_pagamento,dt_vencimento,fornecedor:fornecedores(nome,tipo)')
    .is('contrato_id', null).neq('situacao','cancelado').not('fornecedor_id','is',null);
  if(dtIni) qDir = qDir.gte('dt_vencimento', dtIni);
  if(dtFim) qDir = qDir.lte('dt_vencimento', dtFim);
  const [{data, error}, {data:dir, error:eDir}] = await Promise.all([q, qDir]);
  if(error) throw error;
  if(eDir) throw eDir;
  const dirPorForn = {};
  (dir||[]).filter(l=>!tpFil||l.fornecedor?.tipo===tpFil).forEach(l=>{
    const k=l.fornecedor_id, d=dirPorForn[k]||(dirPorForn[k]={nome:l.fornecedor?.nome, tipo:l.fornecedor?.tipo, n:0, pago:0, apagar:0});
    d.n++; if(l.situacao==='pago') d.pago+=Number(l.valor_brl||0); else d.apagar+=Number(l.valor_brl||0);
  });
  const dirRows = Object.values(dirPorForn).sort((x,y)=>(y.pago+y.apagar)-(x.pago+x.apagar));
  const rows = (data||[]).map(f=>{
    const seen=new Set();
    // por id: contratos diferentes com o mesmo valor são contratos distintos
    // contrato cancelado fica fora da concentração
    const contratos=(f.contratos||[]).filter(c=>{if(c.status==='cancelado'||seen.has(c.id))return false;seen.add(c.id);return true;})
      // período = data de início do contrato
      .filter(c=>(!dtIni||(c.dt_inicio&&c.dt_inicio>=dtIni))&&(!dtFim||(c.dt_inicio&&c.dt_inicio<=dtFim)));
    const total=contratos.reduce((s,c)=>s+(c.valor_total_brl||0),0);
    return {...f,contratos,_total:total};
  }).filter(f=>f._total>0).sort((a,b)=>b._total-a._total);
  const totalGeral=rows.reduce((s,r)=>s+r._total,0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Fornecedores com Contrato</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Volume Total Contratado</div><div class="rep-stat-val">${fmtBRL(totalGeral)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Maior Concentração</div><div class="rep-stat-val" style="font-size:13px">${rows[0]?fmtPct1(rows[0]._total/totalGeral*100):'—'}</div><div class="rep-stat-sub">${esc(rows[0]?.nome||'')}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Concentração por Fornecedor</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>#</th><th>Fornecedor</th><th>Tipo</th>
        <th style="text-align:center">Contratos</th>
        <th style="text-align:right">Total Contratado</th>
        <th style="text-align:right">% do Total</th>
        <th style="min-width:80px">Participação</th>
      </tr></thead>
      <tbody>
      ${rows.map((r,i)=>{
        const pct=totalGeral>0?r._total/totalGeral*100:0;
        return `<tr>
          <td class="mono">${i+1}</td>
          <td style="font-weight:500">${esc(r.nome)}</td>
          <td><span class="rep-badge ${r.tipo==='PF'?'rb-azul':'rb-ouro'}">${esc(r.tipo)}</span></td>
          <td class="mono" style="text-align:center">${r.contratos.length}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r._total)}</td>
          <td class="mono" style="text-align:right">${fmtPct1(pct)}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill ${pct>40?'crit':pct>20?'warn':''}" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div></td>
        </tr>`;
      }).join('')}
      </tbody>
      <tfoot><tr><td colspan="4"><strong>TOTAL</strong></td><td class="mono" style="text-align:right">${fmtBRL(totalGeral)}</td><td class="mono" style="text-align:right">100%</td><td></td></tr></tfoot>
    </table>
  </div>
  ${dirRows.length?`<div class="rep-secao">
    <div class="rep-secao-titulo">Pagamentos sem contrato (execução direta)</div>
    <table class="rep-tbl">
      <thead><tr><th>Fornecedor</th><th>Tipo</th><th style="text-align:center">Lançamentos</th><th style="text-align:right">Pago</th><th style="text-align:right">A pagar</th></tr></thead>
      <tbody>${dirRows.map(d=>`<tr>
        <td style="font-weight:500">${esc(d.nome||'—')}</td>
        <td><span class="rep-badge ${d.tipo==='PF'?'rb-azul':'rb-ouro'}">${esc(d.tipo||'—')}</span></td>
        <td class="mono" style="text-align:center">${d.n}</td>
        <td class="mono" style="text-align:right">${fmtBRL(d.pago)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(d.apagar)}</td>
      </tr>`).join('')}</tbody>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Passagens e diárias pagas diretamente pela UNESCO, sem contrato. Ficam fora da concentração de contratos acima.</div>
  </div>`:''}`;
}

// ══════════════════════════════════════════════════════════════
// V3 — HISTÓRICO POR FORNECEDOR
// ══════════════════════════════════════════════════════════════
async function relV3(){
  const fornFil = filVal('fil-fornecedor');
  if(!fornFil) return `<div style="padding:32px;text-align:center;color:var(--cinza-400)">Selecione um fornecedor para visualizar o histórico.</div>`;
  const [{data:forn},{data:conts},{data:prods},{data:dirs}] = await Promise.all([
    db.from('fornecedores').select('*').eq('id',fornFil).single(),
    db.from('contratos').select('*,atividade:atividades(codigo,nome_pt)').eq('fornecedor_id',fornFil).order('dt_inicio',{ascending:false}),
    db.from('contratos_produtos').select(`*,contrato:contratos!inner(numero)`).eq('contratos.fornecedor_id',fornFil).order('dt_vencimento',{ascending:false}),
    // pagamentos sem contrato (execução direta: viagens pagas pela UNESCO)
    db.from('execucao_financeira').select('id,descricao,valor_brl,valor_usd,valor_usd_unesco,situacao,dt_pagamento,dt_vencimento,atividade:atividades(codigo),tdr:tdrs(numero)')
      .eq('fornecedor_id',fornFil).is('contrato_id',null).neq('situacao','cancelado').order('dt_pagamento',{ascending:false,nullsFirst:true}),
  ]);
  const ds = dirs||[];
  const totalDir = ds.filter(l=>l.situacao==='pago').reduce((s,l)=>s+Number(l.valor_brl||0),0);
  const f = forn||{};
  const cs = conts||[];
  const ps = prods||[];
  const totalContr = cs.reduce((s,c)=>s+(c.valor_total_brl||0),0);
  const totalPago  = cs.reduce((s,c)=>s+(c.valor_utilizado_brl||0),0);
  return `
  <div class="rep-secao">
    <div class="rep-secao-titulo">Dados do Fornecedor</div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">
      <div class="rep-stat"><div class="rep-stat-lbl">Nome</div><div style="font-size:13px;font-weight:600">${esc(f.nome||'—')}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Tipo</div><div style="font-size:13px">${f.tipo==='PF'?'Pessoa Física':'Pessoa Jurídica'}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">CPF / CNPJ</div><div class="mono" style="font-size:12px">${esc(f.cpf_cnpj||'—')}</div></div>
    </div>
  </div>
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos</div><div class="rep-stat-val">${cs.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Contratado</div><div class="rep-stat-val">${fmtBRL(totalContr)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Pago</div><div class="rep-stat-val">${fmtBRL(totalPago+totalDir)}</div>${ds.length?`<div class="rep-stat-sub">${fmtBRL(totalPago)} em contratos + ${fmtBRL(totalDir)} sem contrato</div>`:''}</div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contratos</div>
    <table class="rep-tbl">
      <thead><tr><th>Número</th><th>Atividade</th><th>Tipo</th><th>Vigência</th><th style="text-align:right">Total</th><th style="text-align:right">Pago</th><th>Status</th></tr></thead>
      <tbody>${cs.map(c=>`<tr>
        <td>${_vpContrato(c.numero)}</td>
        <td class="mono">${esc(c.atividade?.codigo||'—')}</td>
        <td>${tipoCont(c.tipo)}</td>
        <td class="c-min"><span class="mono" style="display:block">${fmtDt(c.dt_inicio)}</span><span class="rep-sub">até ${fmtDt(c.dt_fim)}</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(c.valor_total_brl)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(c.valor_utilizado_brl)}</td>
        <td>${seloCont(c.status)}</td>
      </tr>`).join('')}</tbody>
    </table>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Produtos / Entregas</div>
    <table class="rep-tbl">
      <thead><tr><th>#</th><th>Descrição</th><th>Contrato</th><th>Vencimento</th><th>Entrega</th><th style="text-align:right">Valor</th><th>Situação</th></tr></thead>
      <tbody>${ps.map(p=>`<tr>
        <td class="mono">${esc(p.numero_produto||'—')}</td>
        <td>${esc(p.descricao||'—')}</td>
        <td>${_vpContrato(p.contrato?.numero)}</td>
        <td class="mono">${fmtDt(p.dt_vencimento)}</td>
        <td class="mono">${fmtDt(p.dt_entrega)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(p.valor_brl)}</td>
        <td>${seloProd(p.situacao)}</td>
      </tr>`).join('')}</tbody>
    </table>
  </div>
  ${ds.length?`<div class="rep-secao">
    <div class="rep-secao-titulo">Pagamentos sem contrato (execução direta)</div>
    <table class="rep-tbl">
      <thead><tr><th>Pagamento</th><th>Descrição</th><th>Atividade</th><th>TDR</th><th style="text-align:right">Valor</th><th style="text-align:right">US$</th><th>Situação</th></tr></thead>
      <tbody>${ds.map(l=>`<tr>
        <td class="mono">${fmtDt(l.dt_pagamento||l.dt_vencimento)}</td>
        <td>${esc(l.descricao||'—')}</td>
        <td class="mono">${esc(l.atividade?.codigo||'—')}</td>
        <td class="mono">${esc(l.tdr?.numero||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(l.valor_brl)}</td>
        <td class="mono" style="text-align:right">${l.valor_usd_unesco!=null?usd2(l.valor_usd_unesco):(l.valor_usd!=null?'≈ '+usd2(l.valor_usd):'—')}</td>
        <td><span class="rep-badge ${l.situacao==='pago'?'rb-verde':'rb-ouro'}">${l.situacao==='pago'?'Pago':'A pagar'}</span></td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4"><strong>TOTAL PAGO</strong></td><td class="mono" style="text-align:right">${fmtBRL(totalDir)}</td><td colspan="2"></td></tr></tfoot>
    </table>
  </div>`:''}`;
}

// ══════════════════════════════════════════════════════════════
// P3 — TAXA DE APROVAÇÃO
// ══════════════════════════════════════════════════════════════
async function relP3(){
  const ativFil = filVal('fil-atividade');
  const fornFil = filVal('fil-fornecedor');
  const [{data, error}, {data:entAval, error:eEnt}] = await Promise.all([
    db.from('contratos_produtos')
      .select(`*,contrato:contratos(numero,atividade_id,fornecedor_id,fornecedor:fornecedores(nome),atividade:atividades(codigo))`)
      .not('pct_aprovado','is',null)
      .order('numero_produto'),
    db.from('contratos_produtos_entregas').select('produto_id').in('situacao',['aprovada','devolvida']),
  ]);
  if(error) throw error;
  if(eEnt) throw eEnt;
  // só produto já avaliado: pendente e cancelado têm pct_aprovado = 0 e puxavam a média para baixo
  const comAval = new Set((entAval||[]).map(e=>e.produto_id));
  const SIT_AVAL = ['aprovado','pago','entrega_parcial','devolvido'];
  let rows = (data||[]).filter(r=>r.situacao!=='cancelado'&&(SIT_AVAL.includes(r.situacao)||comAval.has(r.id)));
  if(ativFil) rows = rows.filter(r=>r.contrato?.atividade_id===ativFil);
  if(fornFil) rows = rows.filter(r=>r.contrato?.fornecedor_id===fornFil);
  const mediaAprov = rows.length?rows.reduce((s,r)=>s+(r.pct_aprovado||0),0)/rows.length:0;
  const totContrat = rows.reduce((s,r)=>s+(r.valor_brl||0),0);
  const totAprov   = rows.reduce((s,r)=>s+(r.valor_aprovado||0),0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Produtos Avaliados</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Taxa Média de Aprovação</div><div class="rep-stat-val" style="color:${mediaAprov>=80?'var(--sucesso)':'var(--aviso)'}">${fmtPct1(mediaAprov)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor Aprovado / Contratado</div><div class="rep-stat-val">${fmtBRL(totAprov)}<span style="font-size:11px;color:var(--cinza-500)"> / ${fmtBRL(totContrat)}</span></div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Taxa de Aprovação por Produto</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato · produto</th><th>Fornecedor</th><th>Atividade</th>
        <th style="text-align:right">Valor Contrat.</th>
        <th style="text-align:right">Valor Aprov.</th>
        <th style="text-align:right">% Aprov.</th>
      </tr></thead>
      ${rows.map(r=>{
        const pct=r.pct_aprovado||0;
        return `<tbody class="rep-grupo"><tr class="rep-mae">
          <td>${_vpContrato(r.contrato?.numero, r.numero_produto)}</td>
          <td>${esc(r.contrato?.fornecedor?.nome||'—')}</td>
          <td class="mono">${esc(r.contrato?.atividade?.codigo||'—')}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.valor_aprovado)}</td>
          <td><span class="rep-badge ${pct>=80?'rb-verde':pct>=50?'rb-ouro':'rb-vermelho'}">${fmtPct1(pct)}</span></td>
        </tr>${linhaDet(6,'Produto',r.descricao)}</tbody>`;
      }).join('')}
      <tfoot><tr>
        <td colspan="3"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totContrat)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(totAprov)}</td>
        <td><span class="rep-badge ${mediaAprov>=80?'rb-verde':mediaAprov>=50?'rb-ouro':'rb-vermelho'}">${fmtPct1(mediaAprov)}</span></td>
      </tr></tfoot>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Só produtos já avaliados (aprovado, pago, parcial, devolvido ou com entrega aprovada/devolvida). Pendentes e cancelados ficam fora da média.</div>
  </div>`;
}

// Entregas já decididas (aprovada/devolvida), com produto, contrato e quem despachou — base de P4 e L4.
// A avaliação mora na ENTREGA (contratos_produtos_entregas.despachado_em); contratos_produtos.avaliado_em está vazio.
async function _vpEntregasAvaliadas(dtIni, dtFim){
  let q = db.from('contratos_produtos_entregas')
    .select(`id,produto_id,numero_entrega,situacao,dt_entrega,despacho_numero,despacho_data,despacho_texto,despachado_em,pct_entregue,valor_entregue,
      despachado_por_u:usuarios!contratos_produtos_entregas_despachado_por_fkey(nome_completo),
      produto:contratos_produtos!contratos_produtos_entregas_produto_id_fkey(numero_produto,descricao,valor_brl,
        contrato:contratos(numero,fornecedor:fornecedores(nome),atividade:atividades(codigo)))`)
    .in('situacao',['aprovada','devolvida'])
    .order('despachado_em',{ascending:false});
  if(dtIni) q = q.gte('despachado_em', dtIni);
  if(dtFim) q = q.lte('despachado_em', dtFim+'T23:59:59');
  const {data, error} = await q;
  if(error) throw error;
  // dia da decisão no fuso do Acre (despachado_em; sem ele, a data do despacho)
  const diaDec = e => e.despachado_em ? new Date(e.despachado_em).toLocaleDateString('sv-SE',{timeZone:'America/Rio_Branco'}) : (e.despacho_data||null);
  return (data||[]).map(e=>{
    const d = diaDec(e);
    const dias = e.dt_entrega&&d ? Math.max(0,Math.round((new Date(d+'T12:00:00')-new Date(e.dt_entrega+'T12:00:00'))/864e5)) : null;
    return {...e, _dia:d, _dias:dias};
  });
}

// ══════════════════════════════════════════════════════════════
// P4 — TEMPO DE AVALIAÇÃO
// ══════════════════════════════════════════════════════════════
async function relP4(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  // período = data da decisão (despacho da entrega)
  const rows = await _vpEntregasAvaliadas(dtIni, dtFim);
  const comDias = rows.filter(r=>r._dias!=null);
  const media = comDias.length?Math.round(comDias.reduce((s,r)=>s+r._dias,0)/comDias.length):0;
  const maximo = comDias.length?Math.max(...comDias.map(r=>r._dias)):0;
  const nAprov = rows.filter(r=>r.situacao==='aprovada').length;
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Entregas Avaliadas</div><div class="rep-stat-val">${rows.length}</div><div class="rep-stat-sub">${nAprov} aprovada(s) · ${rows.length-nAprov} devolvida(s)</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Tempo Médio de Avaliação</div><div class="rep-stat-val">${media} dias</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Maior Prazo</div><div class="rep-stat-val">${maximo} dias</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Tempo entre Entrega e Avaliação</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhuma entrega avaliada no período.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato · produto</th><th>Fornecedor</th><th>Atividade</th>
        <th>Entrega</th><th>Avaliação</th><th>Decisão</th><th style="text-align:right">Dias</th>
      </tr></thead>
      ${rows.map(r=>{
        const p=r.produto||{}, c=p.contrato||{};
        return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${_vpContrato(c.numero, p.numero_produto)}</td>
        <td>${esc(c.fornecedor?.nome||'—')}</td>
        <td class="mono">${esc(c.atividade?.codigo||'—')}</td>
        <td class="mono">${fmtDt(r.dt_entrega)}</td>
        <td class="mono">${fmtDt(r._dia)}</td>
        <td>${`<span class="rep-badge ${COR_ENT[r.situacao]||'rb-cinza'}">${esc(SIT_ENT[r.situacao]||rotuloCodigo(r.situacao))}</span>`}</td>
        <td style="text-align:right"><span class="rep-badge ${r._dias>15?'rb-vermelho':r._dias>7?'rb-ouro':'rb-verde'}">${r._dias!=null?r._dias+'d':'—'}</span></td>
      </tr>${linhaDet(7,'Produto',p.descricao)}</tbody>`;
      }).join('')}
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Uma linha por entrega aprovada ou devolvida. Dias = da data da entrega até o despacho da avaliação (hora do Acre). Produto reentregue aparece uma vez por entrega.</div>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// T1 — PIPELINE DE TDRs
// ══════════════════════════════════════════════════════════════
async function relT1(){
  const stFil   = filVal('fil-status-tdr');
  const tpFil   = filVal('fil-tipo-tdr');
  const ativFil = filVal('fil-atividade');
  let q = db.from('tdrs')
    .select(`id,numero,tipo,objeto_pt,valor_brl,valor_usd,status,criado_em,
      atividade:atividades(id,codigo,nome_pt)`)
    .order('criado_em',{ascending:false});
  if(stFil)   q = q.eq('status', stFil);
  if(tpFil)   q = q.eq('tipo', tpFil);
  if(ativFil) q = q.eq('atividade_id', ativFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  // todas as fases do enum status_tdr (o resumo antigo deixava contratado/em licitação de fora)
  const STATUS_ORDER = ['rascunho','submetido','em_avaliacao','pendente_correcao','revisao_interna','ajustes','enviado_unesco','em_revisao_unesco','retorno_unesco','aprovado','em_licitacao','contratado','cancelado'];
  const stLabel = {rascunho:'Rascunho',submetido:'Submetido',em_avaliacao:'Em avaliação',pendente_correcao:'Pendente de correção',revisao_interna:'Revisão Interna',ajustes:'Em Ajustes',enviado_unesco:'Enviado UNESCO',em_revisao_unesco:'Em revisão UNESCO',retorno_unesco:'Retorno UNESCO',aprovado:'Aprovado',em_licitacao:'Em licitação',contratado:'Contratado',cancelado:'Cancelado'};
  const stClass = {rascunho:'rb-cinza',submetido:'rb-azul',em_avaliacao:'rb-ouro',pendente_correcao:'rb-ouro',revisao_interna:'rb-ouro',ajustes:'rb-ouro',enviado_unesco:'rb-azul',em_revisao_unesco:'rb-azul',retorno_unesco:'rb-ouro',aprovado:'rb-verde',em_licitacao:'rb-verde',contratado:'rb-teal',cancelado:'rb-vermelho'};
  const POS_APROV = ['aprovado','em_licitacao','contratado'];
  const TRAMITE   = ['submetido','em_avaliacao','pendente_correcao','revisao_interna','ajustes','enviado_unesco','em_revisao_unesco','retorno_unesco'];
  const cnt = s=>rows.filter(r=>r.status===s).length;
  const val = s=>rows.filter(r=>r.status===s).reduce((t,r)=>t+(r.valor_brl||0),0);
  const cntG = l=>l.reduce((t,s)=>t+cnt(s),0);
  const valG = l=>l.reduce((t,s)=>t+val(s),0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total TDRs</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovados (inclui licitação e contratados)</div><div class="rep-stat-val" style="color:var(--sucesso)">${cntG(POS_APROV)}</div><div class="rep-stat-sub">${fmtBRL(valG(POS_APROV))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Em Tramitação</div><div class="rep-stat-val" style="color:var(--aviso)">${cntG(TRAMITE)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Resumo por Status</div>
    <table class="rep-tbl">
      <thead><tr><th>Status</th><th style="text-align:center">Qtd.</th><th style="text-align:right">Valor BRL</th><th style="min-width:80px">%</th></tr></thead>
      <tbody>
      ${STATUS_ORDER.filter(s=>cnt(s)>0).map(s=>`<tr>
        <td><span class="rep-badge ${stClass[s]}">${stLabel[s]}</span></td>
        <td class="mono" style="text-align:center">${cnt(s)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(val(s))}</td>
        <td><div class="rep-barra"><div class="rep-barra-fill" style="width:${rows.length>0?Math.round(cnt(s)/rows.length*100):0}%"></div></div><div class="mono-sm">${rows.length>0?fmtPct1(cnt(s)/rows.length*100):'—'}</div></td>
      </tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Lista de TDRs</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Atividade</th><th>Tipo</th>
        <th style="text-align:right">Valor BRL</th><th>Status</th><th>Criado em</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td><span class="rep-badge rb-azul">${esc(r.tipo||'—')}</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td><span class="rep-badge ${stClass[r.status]||'rb-cinza'}">${stLabel[r.status]||r.status}</span></td>
        <td class="mono">${r.criado_em?new Date(r.criado_em).toLocaleDateString('pt-BR'):'—'}</td>
      </tr>${linhaDet(6,'Objeto',r.objeto_pt)}</tbody>`).join('')}
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// T2 — TEMPO DE TRAMITAÇÃO
// ══════════════════════════════════════════════════════════════
async function relT2(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  const tpFil = filVal('fil-tipo-tdr');
  let q = db.from('tdrs')
    .select(`id,numero,tipo,objeto_pt,status,criado_em,
      atividade:atividades(codigo),
      acoes:tdr_acoes(status_novo,criado_em)`)
    .not('status','eq','rascunho')
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  if(tpFil) q = q.eq('tipo', tpFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = (data||[]).map(t=>{
    // em ordem de data: envio = o 1º 'enviado_unesco'; aprovação = o último 'aprovado' (a que valeu)
    const acoes=[...(t.acoes||[])].sort((a,b)=>String(a.criado_em||'').localeCompare(String(b.criado_em||'')));
    const dtEnv = acoes.find(a=>a.status_novo==='enviado_unesco')?.criado_em;
    const dtAprov = acoes.filter(a=>a.status_novo==='aprovado').pop()?.criado_em;
    const diasTotal = t.criado_em&&dtAprov?Math.ceil((new Date(dtAprov)-new Date(t.criado_em))/864e5):null;
    const diasAteEnvio = t.criado_em&&dtEnv?Math.ceil((new Date(dtEnv)-new Date(t.criado_em))/864e5):null;
    return {...t,dtEnv,dtAprov,diasTotal,diasAteEnvio};
  });
  const comAprov = rows.filter(r=>r.diasTotal!=null);
  const media = comAprov.length?Math.round(comAprov.reduce((s,r)=>s+r.diasTotal,0)/comAprov.length):0;
  const stLabel={rascunho:'Rascunho',submetido:'Submetido',em_avaliacao:'Em avaliação',pendente_correcao:'Pendente de correção',revisao_interna:'Revisão Interna',ajustes:'Em Ajustes',enviado_unesco:'Enviado UNESCO',em_revisao_unesco:'Em revisão UNESCO',retorno_unesco:'Retorno UNESCO',aprovado:'Aprovado',em_licitacao:'Em licitação',contratado:'Contratado',cancelado:'Cancelado'};
  const stClass={rascunho:'rb-cinza',submetido:'rb-azul',em_avaliacao:'rb-ouro',pendente_correcao:'rb-ouro',revisao_interna:'rb-ouro',ajustes:'rb-ouro',enviado_unesco:'rb-azul',em_revisao_unesco:'rb-azul',retorno_unesco:'rb-ouro',aprovado:'rb-verde',em_licitacao:'rb-verde',contratado:'rb-teal',cancelado:'rb-vermelho'};
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">TDRs Analisados</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovados com Tempo Medido</div><div class="rep-stat-val">${comAprov.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Tempo Médio Total</div><div class="rep-stat-val">${media} dias</div><div class="rep-stat-sub">criação → aprovação</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Tempo de Tramitação por TDR</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Tipo</th><th>Atividade</th>
        <th>Criado em</th><th>Enviado UNESCO</th><th>Aprovado em</th>
        <th style="text-align:right">Dias (Total)</th><th>Status</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td><span class="rep-badge rb-azul">${esc(r.tipo||'—')}</span></td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="mono">${r.criado_em?new Date(r.criado_em).toLocaleDateString('pt-BR'):'—'}</td>
        <td class="mono">${r.dtEnv?new Date(r.dtEnv).toLocaleDateString('pt-BR'):'—'}</td>
        <td class="mono">${r.dtAprov?new Date(r.dtAprov).toLocaleDateString('pt-BR'):'—'}</td>
        <td style="text-align:right"><span class="rep-badge ${r.diasTotal!=null?(r.diasTotal>60?'rb-vermelho':r.diasTotal>30?'rb-ouro':'rb-verde'):'rb-cinza'}">${r.diasTotal!=null?r.diasTotal+'d':'—'}</span></td>
        <td><span class="rep-badge ${stClass[r.status]||'rb-cinza'}">${stLabel[r.status]||esc(r.status)}</span></td>
      </tr>${linhaDet(8,'Objeto',r.objeto_pt)}</tbody>`).join('')}
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// T3 — TDRs APROVADOS SEM CONTRATO
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
// T5 — LICITAÇÕES E CONTRATAÇÕES DIRETAS (tdr_licitacao_rodadas, migração 20261013_licitacao_rodadas)
// Sem valores de proposta. Empresas convidadas × que propuseram vêm de tdr_licitacao_empresas (ativas).
// ══════════════════════════════════════════════════════════════
async function relT5(){
  const ativFil = filVal('fil-atividade'), sitFil = filVal('fil-sit-lic'), tipoFil = filVal('fil-tipo-lic');
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  let q = db.from('tdr_licitacao_rodadas')
    .select('id,rodada,modalidade,situacao,numero_processo,dt_abertura,prazo_original,prazo_em,n_propostas,resultado_obs,medida,medida_motivo,fundamento,fundamento_tipo,criado_em,tdr:tdrs(numero,atividade_id,atividade:atividades(codigo))')
    .eq('anulada', false)   // rodada anulada (lançada por engano, migração 20261211) não conta
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  const {data, error} = await q;
  if(error) throw error;
  let rows = (data||[]).filter(r=>r.tdr);
  if(ativFil) rows = rows.filter(r=>r.tdr.atividade_id===ativFil);
  // contratação direta (modalidades antigas e da UNESCO; mesma classe de fn_lic_classe)
  const direta = m => ['Dispensa de Licitação','Inexigibilidade','Contratação direta','Contratação direta por fonte única'].includes(m);
  if(tipoFil==='direta') rows = rows.filter(r=>direta(r.modalidade));
  if(tipoFil==='licitacao') rows = rows.filter(r=>!direta(r.modalidade));
  const agora = new Date();
  const vencida = r => r.situacao==='aberta' && r.prazo_em && new Date(r.prazo_em)<=agora;
  const SEM = ['deserta','fracassada','sem_proposta'];
  const ids = rows.map(r=>r.id);
  const [{data:emps},{data:prs}] = ids.length ? await Promise.all([
    db.from('tdr_licitacao_empresas').select('rodada_id,empresa,convidada,apresentou_proposta').in('rodada_id',ids).eq('ativo',true),
    db.from('tdr_licitacao_prorrogacoes').select('rodada_id').in('rodada_id',ids)
  ]) : [{data:[]},{data:[]}];
  const empPor = {}, prPor = {};
  (emps||[]).forEach(e=>{(empPor[e.rodada_id]=empPor[e.rodada_id]||[]).push(e);});
  (prs||[]).forEach(p=>{prPor[p.rodada_id]=(prPor[p.rodada_id]||0)+1;});
  const todas = rows;
  if(sitFil==='aberta') rows = rows.filter(r=>r.situacao==='aberta');
  if(sitFil==='vencida') rows = rows.filter(vencida);
  if(sitFil==='sem_exito') rows = rows.filter(r=>SEM.includes(r.situacao));
  if(sitFil==='com_propostas') rows = rows.filter(r=>r.situacao==='com_propostas');
  const SIT = { aberta:['Aberta','rb-azul'], com_propostas:['Com propostas','rb-verde'], deserta:['Deserta','rb-vermelho'],
    fracassada:['Fracassada','rb-vermelho'], sem_proposta:['Sem proposta','rb-vermelho'], cancelada:['TDR cancelado','rb-cinza'] };
  const sitTxt = r => r.situacao==='deserta' && ['Dispensa de Licitação','Cotação/Shopping (ONU)','Contratação direta','RFQ (Solicitação de Cotação)'].includes(r.modalidade) ? 'Sem cotações' : (SIT[r.situacao]||[r.situacao])[0];
  const MED = { relancada:'Relançada', cancelamento:'Cancelamento do TDR', contratado:'Contrato registrado' };
  const dh = ts => ts ? new Date(ts).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',dateStyle:'short',timeStyle:'short'}) : '—';
  // taxa de resposta: propostas ÷ convidadas, nas rodadas com resultado e lista curta
  const comRes = todas.filter(r=>r.situacao!=='aberta'&&r.situacao!=='cancelada'&&(empPor[r.id]||[]).some(e=>e.convidada));
  const conv = comRes.reduce((s,r)=>s+(empPor[r.id]||[]).filter(e=>e.convidada).length,0);
  const resp = comRes.reduce((s,r)=>s+(empPor[r.id]||[]).filter(e=>e.convidada&&e.apresentou_proposta).length,0);
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Rodadas abertas</div><div class="rep-stat-val">${todas.filter(r=>r.situacao==='aberta').length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Prazo encerrado sem resultado</div><div class="rep-stat-val" style="color:${todas.filter(vencida).length?'var(--aviso)':'var(--sucesso)'}">${todas.filter(vencida).length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sem êxito</div><div class="rep-stat-val"${todas.filter(r=>SEM.includes(r.situacao)).length?' style="color:var(--erro)"':''}>${todas.filter(r=>SEM.includes(r.situacao)).length}<span style="font-size:11px;color:var(--cinza-500)"> · ${todas.filter(r=>SEM.includes(r.situacao)&&!r.medida).length} sem medida</span></div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Convidadas que propuseram</div><div class="rep-stat-val">${conv?Math.round(resp/conv*100)+'%':'—'}<span style="font-size:11px;color:var(--cinza-500)"> · ${resp} de ${conv}</span></div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Rodadas</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhuma rodada com esses filtros.</div>`:`
    <table class="rep-tbl">
      <thead><tr><th>TDR</th><th>Atividade</th><th>Rodada · modalidade</th><th>Processo</th><th>Prazo</th><th>Situação</th>
        <th style="text-align:right">Convidadas</th><th style="text-align:right">Propostas</th><th>Medida</th></tr></thead>
      ${rows.map(r=>{
        const es = empPor[r.id]||[], c = es.filter(e=>e.convidada).length, prop = es.filter(e=>e.apresentou_proposta).map(e=>e.empresa);
        const sit = SIT[r.situacao]||[r.situacao,'rb-cinza'];
        const det = [prop.length?'Propuseram: '+prop.join(', '):'', r.fundamento_tipo||r.fundamento?'Fundamento: '+[{exclusivo:'fornecedor exclusivo',notoria:'notória especialização',outro:''}[r.fundamento_tipo]||'',r.fundamento||''].filter(Boolean).join(' — '):'', r.resultado_obs||'', r.medida_motivo?'Medida: '+r.medida_motivo:''].filter(Boolean).join(' · ');
        return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.tdr.numero||'—')}</td>
        <td class="mono">${esc(r.tdr.atividade?.codigo||'—')}</td>
        <td>${r.rodada}ª · ${esc(r.modalidade)}</td>
        <td class="mono">${esc(r.numero_processo||'—')}</td>
        <td class="mono">${r.prazo_em?dh(r.prazo_em):'—'}${prPor[r.id]?`<br><span style="color:var(--cinza-500)">${prPor[r.id]} prorrog.</span>`:''}</td>
        <td><span class="rep-badge ${vencida(r)?'rb-ouro':sit[1]}">${vencida(r)?'Prazo encerrado':esc(sitTxt(r))}</span></td>
        <td class="mono" style="text-align:right">${c}</td>
        <td class="mono" style="text-align:right">${r.n_propostas==null?'—':r.n_propostas}</td>
        <td>${r.medida?esc(MED[r.medida]||r.medida):SEM.includes(r.situacao)?'<span class="rep-badge rb-ouro">Definir</span>':'—'}</td>
      </tr>${linhaDet(9,'Detalhe',det)}</tbody>`;}).join('')}
    </table>`}
  </div>
  <p style="font-size:10px;color:var(--cinza-500)">Sem valores de proposta. Prazo em hora do Acre. "Convidadas que propuseram" considera as rodadas com resultado e lista curta; empresas fora da lista não entram na conta.</p>`;
}

// ══════════════════════════════════════════════════════════════
// T4 — TDRs CONTRATADOS COM SALDO (valor do TDR − contratos firmados)
// Saldo = tdrs.valor_brl − Σ contratos não cancelados do TDR. Já liberado = economias
// (contrato_encerramentos tipo economia_contratacao, status ativo) — mesma conta de
// fn_liberar_economia_tdr. Negativo = contrato acima do TDR (excedente, já descontado no razão).
// ══════════════════════════════════════════════════════════════
async function relT4(){
  const ativFil = filVal('fil-atividade');
  const sit = filVal('fil-sit-saldo') || 'a_liberar';
  let q = db.from('tdrs')
    .select(`id,numero,status,valor_brl,atividade:atividades(codigo,nome_pt),
      contratos(id,numero,status,valor_total_brl,fornecedores(nome))`)
    .neq('status','cancelado').order('numero');
  if(ativFil) q = q.eq('atividade_id', ativFil);
  let qLib = db.from('contrato_encerramentos').select('tdr_id,valor_liberado_brl')
    .eq('tipo','economia_contratacao').eq('status','ativo');
  if(ativFil) qLib = qLib.eq('atividade_id', ativFil);
  const [{data, error}, {data:libs, error:eLib}] = await Promise.all([q, qLib]);
  if(error) throw error;
  if(eLib) throw eLib;
  const libPorTdr = {};
  (libs||[]).forEach(l=>{ if(l.tdr_id) libPorTdr[l.tdr_id] = (libPorTdr[l.tdr_id]||0) + Number(l.valor_liberado_brl||0); });
  const cent = v => Math.round(v*100)/100;
  const todos = (data||[]).map(t=>{
    const vistos = new Set();
    const ctrs = (t.contratos||[]).filter(c=>c.status!=='cancelado' && !vistos.has(c.id) && vistos.add(c.id));
    const contratado = ctrs.reduce((s,c)=>s+Number(c.valor_total_brl||0),0);
    const saldo = cent(Number(t.valor_brl||0) - contratado);
    const liberado = cent(libPorTdr[t.id]||0);
    return { ...t, ctrs, contratado, saldo, liberado, falta: cent(Math.max(0, saldo - liberado)) };
  }).filter(t=>t.ctrs.length);
  const comSaldo = todos.filter(t=>t.saldo>0);
  const acima = todos.filter(t=>t.saldo<0).sort((a,b)=>a.saldo-b.saldo);
  const soma = (l,k) => l.reduce((s,t)=>s+t[k],0);
  let rows = sit==='liberado' ? comSaldo.filter(t=>t.liberado>0)
           : sit==='com_saldo' ? comSaldo
           : sit==='acima' ? [] : comSaldo.filter(t=>t.falta>0);
  rows.sort((a,b)=>b.falta-a.falta || b.saldo-a.saldo || String(a.numero).localeCompare(String(b.numero)));
  const ctrTxt = t => t.ctrs.map(c=>`<span class="mono">${esc(c.numero||'—')}</span>${c.fornecedores?.nome?' · '+esc(c.fornecedores.nome):''}`
    + (t.ctrs.length>1?` <span class="mono" style="color:var(--cinza-500)">(${fmtBRL(c.valor_total_brl)})</span>`:'')).join('<br>');
  const traco = '<span style="color:var(--cinza-400)">—</span>';
  const SIT_TXT = { a_liberar:'TDRs com saldo a liberar', liberado:'TDRs com saldo já liberado', com_saldo:'TDRs com saldo' };
  const tabela = sit==='acima' ? '' : `
  <div class="rep-secao">
    <div class="rep-secao-titulo">${SIT_TXT[sit]}</div>
    ${rows.length===0?oVazio('Nenhum TDR contratado nessa situação.'):`
    <table class="rep-tbl">
      <thead><tr><th>TDR</th><th>Atividade</th><th>Contrato · fornecedor</th>
        <th style="text-align:right">Valor do TDR</th><th style="text-align:right">Contratado</th><th style="text-align:right">Saldo</th>
        <th style="text-align:right">Já liberado</th><th style="text-align:right">Falta liberar</th></tr></thead>
      <tbody>${rows.map(t=>`<tr>
        <td class="mono">${esc(t.numero||'—')}</td>
        <td class="mono">${esc(t.atividade?.codigo||'—')}</td>
        <td>${ctrTxt(t)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(t.valor_brl)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(t.contratado)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(t.saldo)}</td>
        <td class="mono" style="text-align:right">${t.liberado?fmtBRL(t.liberado):traco}</td>
        <td class="mono" style="text-align:right">${t.falta?'<strong>'+fmtBRL(t.falta)+'</strong>':traco}</td>
      </tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="3"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(rows.reduce((x,t)=>x+Number(t.valor_brl||0),0))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(soma(rows,'contratado'))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(soma(rows,'saldo'))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(soma(rows,'liberado'))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(soma(rows,'falta'))}</td></tr></tfoot>
    </table>`}
  </div>`;
  const secAcima = sit==='liberado' || sit==='a_liberar' && !acima.length ? '' : `
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contrato acima do valor do TDR</div>
    ${acima.length===0?oVazio('Nenhum contrato acima do valor do TDR.'):`
    <table class="rep-tbl">
      <thead><tr><th>TDR</th><th>Atividade</th><th>Contrato · fornecedor</th>
        <th style="text-align:right">Valor do TDR</th><th style="text-align:right">Contratado</th><th style="text-align:right">Excedente</th></tr></thead>
      <tbody>${acima.map(t=>`<tr>
        <td class="mono">${esc(t.numero||'—')}</td>
        <td class="mono">${esc(t.atividade?.codigo||'—')}</td>
        <td>${ctrTxt(t)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(t.valor_brl)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(t.contratado)}</td>
        <td class="mono" style="text-align:right;color:var(--erro)">${fmtBRL(t.saldo)}</td>
      </tr>`).join('')}</tbody>
    </table>
    <p style="font-size:10px;color:var(--cinza-500)">O excedente já é descontado do saldo da atividade (linha "Contrato acima do valor do TDR" no razão).</p>`}
  </div>`;
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo total dos TDRs</div><div class="rep-stat-val">${fmtBRL(soma(comSaldo,'saldo'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Já liberado ao orçamento</div><div class="rep-stat-val" style="color:var(--sucesso)">${fmtBRL(soma(comSaldo,'liberado'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Falta liberar</div><div class="rep-stat-val" style="color:${soma(comSaldo,'falta')?'var(--aviso)':'var(--sucesso)'}">${fmtBRL(soma(comSaldo,'falta'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos acima do TDR</div><div class="rep-stat-val"${acima.length?' style="color:var(--erro)"':''}>${acima.length}${acima.length?' · '+fmtBRL(-soma(acima,'saldo')):''}</div></div>
  </div>
  ${tabela}${secAcima}
  <p style="font-size:10px;color:var(--cinza-500)">Saldo = valor do TDR − soma dos contratos não cancelados do TDR. O que falta liberar continua reservado no TDR; para devolvê-lo ao orçamento da atividade use TDRs › abrir o TDR › aba Financeiro › Liberar economia (coordenação/super_admin). Só entram os contratos que você tem acesso para ver.</p>`;
}

async function relT3(){
  const dtIni   = filVal('fil-dt-ini');
  const dtFim   = filVal('fil-dt-fim');
  const ativFil = filVal('fil-atividade');
  let q = db.from('tdrs')
    .select(`id,numero,tipo,objeto_pt,valor_brl,valor_usd,status,criado_em,
      atividade:atividades(id,codigo,nome_pt),
      contratos(id)`)
    // aprovado e em_licitacao = pós-aprovação ainda sem contrato (contratado já tem)
    .in('status',['aprovado','em_licitacao'])
    // execução direta (viagens pagas pela UNESCO) nunca terá contrato: não é pendência
    .not('execucao_direta','is',true)
    .order('criado_em',{ascending:false});
  if(dtIni)   q = q.gte('criado_em', dtIni);
  if(dtFim)   q = q.lte('criado_em', dtFim+'T23:59:59');
  if(ativFil) q = q.eq('atividade_id', ativFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = (data||[]).filter(t=>(t.contratos||[]).length===0);
  const totalVal = rows.reduce((s,r)=>s+(r.valor_brl||0),0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">TDRs Aprovados sem Contrato</div><div class="rep-stat-val" style="color:var(--aviso)">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor Total sem Contrato</div><div class="rep-stat-val">${fmtBRL(totalVal)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor em USD</div><div class="rep-stat-val">${fmtUSD(rows.reduce((s,r)=>s+(r.valor_usd||0),0))}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">TDRs Aprovados sem Contrato Vinculado</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Todos os TDRs aprovados possuem contrato vinculado.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Número</th><th>Tipo</th><th>Fase</th><th>Atividade</th>
        <th>Aprovado/Criado</th>
        <th style="text-align:right">Valor BRL</th>
        <th style="text-align:right">Valor USD</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td><span class="rep-badge rb-azul">${esc(r.tipo||'—')}</span></td>
        <td><span class="rep-badge ${r.status==='em_licitacao'?'rb-ouro':'rb-verde'}">${r.status==='em_licitacao'?'Em licitação':'Aprovado'}</span></td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td class="mono">${r.criado_em?new Date(r.criado_em).toLocaleDateString('pt-BR'):'—'}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
        <td class="mono" style="text-align:right">${fmtUSD(r.valor_usd)}</td>
      </tr>${linhaDet(7,'Objeto',r.objeto_pt)}</tbody>`).join('')}
      <tfoot><tr><td colspan="5"><strong>TOTAL</strong></td><td class="mono" style="text-align:right">${fmtBRL(totalVal)}</td><td></td></tr></tfoot>
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// O1–O4 — ORÇAMENTO E REMANEJAMENTO (razão orçamentário; só leitura)
// ══════════════════════════════════════════════════════════════
const O_SIT = { rascunho:['Rascunho','rb-cinza'], em_aprovacao:['Em aprovação','rb-ouro'], efetivado:['Efetivado','rb-verde'],
  recusado:['Recusado','rb-vermelho'], cancelado:['Cancelado','rb-cinza'], estornado:['Estornado','rb-azul'] };
const oSit = s => `<span class="rep-badge ${(O_SIT[s]||['','rb-cinza'])[1]}">${esc((O_SIT[s]||[s])[0])}</span>`;
const oData = s => s ? new Date(s).toLocaleDateString('pt-BR') : '—';
const oVazio = t => `<div style="padding:24px;text-align:center;color:var(--cinza-400)">${esc(t)}</div>`;

async function relO1(){
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  const stFil = filVal('fil-status-rem'), ativFil = filVal('fil-atividade');
  let q = db.from('remanejamentos')
    .select(`id,numero,tipo,status,justificativa,criado_em,submetido_em,efetivado_em,estorno_de,
      contrato:contratos(numero,fornecedores(nome)),
      solicitante:usuarios!remanejamentos_criado_por_fkey(nome_completo),
      itens:remanejamento_itens(atividade_id,valor_usd,ativo,atividade:atividades(codigo))`)
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  if(stFil) q = q.eq('status', stFil);
  const {data, error} = await q;
  if(error) throw error;
  const porId = Object.fromEntries((data||[]).map(r=>[r.id,r.numero]));
  const rows = (data||[]).map(r=>({ ...r, itens:(r.itens||[]).filter(i=>i.ativo) }))
    .filter(r=>!ativFil || r.itens.some(i=>i.atividade_id===ativFil));
  const mov = r => r.itens.filter(i=>Number(i.valor_usd)>0).reduce((s,i)=>s+Number(i.valor_usd),0);
  const lado = (r,sinal) => r.itens.filter(i=>sinal<0?Number(i.valor_usd)<0:Number(i.valor_usd)>0)
    .map(i=>`${esc(i.atividade?.codigo||'—')} <span class="mono" style="color:var(--cinza-500)">${fmtUSD(Math.abs(i.valor_usd))}</span>`).join('<br>') || '—';
  const efet = rows.filter(r=>r.status==='efetivado');
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Pedidos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Efetivados</div><div class="rep-stat-val" style="color:var(--sucesso)">${efet.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor efetivado</div><div class="rep-stat-val">${fmtUSD(efet.reduce((s,r)=>s+mov(r),0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Em aprovação</div><div class="rep-stat-val" style="color:var(--aviso)">${rows.filter(r=>r.status==='em_aprovacao').length}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pedidos de remanejamento</div>
    ${rows.length===0?oVazio('Nenhum pedido de remanejamento com esses filtros.'):`
    <table class="rep-tbl">
      <thead><tr><th>Pedido</th><th>Situação</th><th>Solicitante</th><th>Criado</th><th>Efetivado</th>
        <th>Cede (origem)</th><th>Recebe (destino)</th><th style="text-align:right">Valor movimentado</th></tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td><span class="mono">${esc(r.numero||'—')}</span>${r.tipo==='cobertura_contrato'?`<br><span class="rep-badge rb-azul">Cobertura</span>`:''}${r.estorno_de?`<br><span class="rep-badge rb-azul">Estorno de ${esc(porId[r.estorno_de]||'—')}</span>`:''}</td>
        <td>${oSit(r.status)}</td>
        <td>${esc(r.solicitante?.nome_completo||'—')}</td>
        <td class="mono">${oData(r.criado_em)}</td>
        <td class="mono">${oData(r.efetivado_em)}</td>
        <td>${lado(r,-1)}</td><td>${lado(r,1)}</td>
        <td class="mono" style="text-align:right">${fmtUSD(mov(r))}</td>
      </tr>${r.tipo==='cobertura_contrato'&&r.contrato?linhaDet(8,'Contrato',(r.contrato.numero||'—')+(r.contrato.fornecedores?.nome?' · '+r.contrato.fornecedores.nome:'')):''}${linhaDet(8,'Justificativa',r.justificativa)}</tbody>`).join('')}
      <tfoot><tr><td colspan="7"><strong>TOTAL movimentado (todos os listados)</strong></td><td class="mono" style="text-align:right">${fmtUSD(rows.reduce((s,r)=>s+mov(r),0))}</td></tr></tfoot>
    </table>`}
  </div>
  <p style="font-size:10px;color:var(--cinza-500)">Valor movimentado = soma do que as atividades de destino recebem (igual ao que as de origem cedem). Só o pedido efetivado altera o orçamento.</p>`;
}

const O_MOTIVO = { licitacao_deserta:'Licitação deserta', licitacao_fracassada:'Licitação fracassada', sem_necessidade:'Sem necessidade', substituido:'Substituído por outro TDR', outro:'Outro motivo' };
async function relO2(){
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  const stFil = filVal('fil-status-canc'), ativFil = filVal('fil-atividade');
  let q = db.from('tdr_cancelamentos')
    .select(`id,numero,tdr_numero,tdr_objeto,valor_usd,valor_brl,motivo_tipo,justificativa,status,criado_em,efetivado_em,nota_nome,
      atividade:atividades(codigo)`)
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  if(stFil) q = q.eq('status', stFil);
  if(ativFil) q = q.eq('atividade_id', ativFil);
  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  const efet = rows.filter(r=>r.status==='efetivado');
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Pedidos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">TDRs cancelados</div><div class="rep-stat-val" style="color:var(--sucesso)">${efet.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor liberado</div><div class="rep-stat-val">${fmtUSD(efet.reduce((s,r)=>s+Number(r.valor_usd||0),0))}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pedidos de cancelamento de TDR</div>
    ${rows.length===0?oVazio('Nenhum pedido de cancelamento de TDR com esses filtros.'):`
    <table class="rep-tbl">
      <thead><tr><th>Pedido</th><th>TDR</th><th>Atividade</th><th>Motivo</th><th>Situação</th><th>Efetivado</th>
        <th style="text-align:right">Valor USD</th><th style="text-align:right">Valor BRL</th></tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(r.numero||'—')}</td>
        <td class="mono">${esc(r.tdr_numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td>${esc(O_MOTIVO[r.motivo_tipo]||r.motivo_tipo||'—')}</td>
        <td>${oSit(r.status)}</td>
        <td class="mono">${oData(r.efetivado_em)}</td>
        <td class="mono" style="text-align:right">${fmtUSD(r.valor_usd)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_brl)}</td>
      </tr>${linhaDet(8,'Justificativa',r.justificativa)}${linhaDet(8,'Nota técnica',r.nota_nome)}</tbody>`).join('')}
    </table>`}
  </div>
  <p style="font-size:10px;color:var(--cinza-500)">O valor do TDR só volta ao saldo livre da atividade quando o pedido é efetivado (última assinatura).</p>`;
}

async function relO3(){
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  const tipoFil = filVal('fil-tipo-lib'), ativFil = filVal('fil-atividade');
  let q = db.from('contrato_encerramentos')
    .select(`id,tipo,status,valor_liberado_brl,valor_liberado_usd,motivo,criado_em,revertido_em,forma,indenizacao_brl,
      atividade:atividades(codigo), contrato:contratos(numero,fornecedores(nome)), tdr:tdrs(numero),
      autorizou:usuarios!contrato_encerramentos_autorizado_por_fkey(nome_completo)`)
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  if(tipoFil) q = q.eq('tipo', tipoFil);
  if(ativFil) q = q.eq('atividade_id', ativFil);
  const [{data, error}, {data:docs}, {data:peds}] = await Promise.all([q, db.from('contrato_encerramento_documentos').select('encerramento_id'),
    db.from('contrato_encerramento_pedidos').select('encerramento_id,solicitante:usuarios!contrato_encerramento_pedidos_solicitado_por_fkey(nome_completo)').eq('status','aprovado')]);
  if(error) throw error;
  const comTermo = new Set((docs||[]).map(d=>d.encerramento_id));
  // encerramento de contrato aprovado pelo responsável da atividade: quem pediu (o "autorizou" é quem aprovou)
  const pedidoPor = {}; (peds||[]).forEach(p=>{ if(p.encerramento_id) pedidoPor[p.encerramento_id] = p.solicitante?.nome_completo||'—'; });
  const rows = data||[];
  const ativos = rows.filter(r=>r.status==='ativo');
  const semTermo = rows.filter(r=>r.tipo==='encerramento_contrato'&&r.status==='ativo'&&!comTermo.has(r.id)).length;
  const TIPO = { encerramento_contrato:['Encerramento de contrato','rb-azul'], economia_contratacao:['Economia de contratação','rb-verde'] };
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Liberações</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Devolvido (BRL)</div><div class="rep-stat-val">${fmtBRL(ativos.reduce((s,r)=>s+Number(r.valor_liberado_brl||0),0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Devolvido (USD)</div><div class="rep-stat-val">${fmtUSD(ativos.reduce((s,r)=>s+Number(r.valor_liberado_usd||0),0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Encerramentos sem termo</div><div class="rep-stat-val" style="color:${semTermo?'var(--aviso)':'var(--sucesso)'}">${semTermo}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Saldos devolvidos às atividades</div>
    ${rows.length===0?oVazio('Nenhuma liberação de saldo com esses filtros.'):`
    <table class="rep-tbl">
      <thead><tr><th>Data</th><th>Tipo</th><th>Contrato · fornecedor</th><th>TDR</th><th>Atividade</th><th>Situação</th><th>Termo</th><th>Pedido / aprovado por</th>
        <th style="text-align:right">Valor BRL</th><th style="text-align:right">Valor USD</th></tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${oData(r.criado_em)}</td>
        <td>${r.forma&&r.forma!=='concluido'?'<span class="rep-badge rb-ouro">Rescisão (distrato)</span>':`<span class="rep-badge ${(TIPO[r.tipo]||['','rb-cinza'])[1]}">${esc((TIPO[r.tipo]||[r.tipo])[0])}</span>`}</td>
        <td><span class="mono">${esc(r.contrato?.numero||'—')}</span>${r.contrato?.fornecedores?.nome?'<br>'+esc(r.contrato.fornecedores.nome):''}</td>
        <td class="mono">${esc(r.tdr?.numero||'—')}</td>
        <td class="mono">${esc(r.atividade?.codigo||'—')}</td>
        <td>${r.status==='ativo'?'<span class="rep-badge rb-verde">Valendo</span>':`<span class="rep-badge rb-cinza">Estornada ${oData(r.revertido_em)}</span>`}</td>
        <td>${r.tipo!=='encerramento_contrato'?'<span style="color:var(--cinza-400)">—</span>':comTermo.has(r.id)?'<span class="rep-badge rb-verde">Anexado</span>':'<span class="rep-badge rb-ouro">Pendente</span>'}</td>
        <td>${pedidoPor[r.id]?`${esc(pedidoPor[r.id])}<br><span style="color:var(--cinza-500)">aprovado:</span> ${esc(r.autorizou?.nome_completo||'—')}`:esc(r.autorizou?.nome_completo||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(r.valor_liberado_brl)}</td>
        <td class="mono" style="text-align:right">${fmtUSD(r.valor_liberado_usd)}</td>
      </tr>${Number(r.indenizacao_brl)>0?linhaDet(10,'Indenização',`${fmtBRL(r.indenizacao_brl)} ao contratado (Termo de Distrato) — descontada do não executado, paga pelo Financeiro; não volta à atividade.`):''}${linhaDet(10,'Motivo',r.motivo)}</tbody>`).join('')}
      <tfoot><tr><td colspan="8"><strong>TOTAL valendo</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(ativos.reduce((s,r)=>s+Number(r.valor_liberado_brl||0),0))}</td>
        <td class="mono" style="text-align:right">${fmtUSD(ativos.reduce((s,r)=>s+Number(r.valor_liberado_usd||0),0))}</td></tr></tfoot>
    </table>`}
  </div>
  <p style="font-size:10px;color:var(--cinza-500)">US$ = R$ ÷ cotação do dia da liberação. Liberação estornada não volta ao saldo e fica fora do total. Encerramento de contrato com saldo é pedido por quem administra o contrato e aprovado com senha pelo responsável (ou substituto) da atividade; os registrados antes dessa regra mostram só quem registrou. Na rescisão por distrato, o devolvido já é líquido da indenização ao contratado.</p>`;
}

// Or5 — variação cambial dos TDRs (fn_tdr_variacao_cambial, mesma conta do auditor). Só mostra: nada aqui muda o saldo.
async function relO5(){
  const sitFil = filVal('fil-var-sit'), ativFil = filVal('fil-atividade');
  const [{data, error}, sal] = await Promise.all([db.rpc('fn_tdr_variacao_cambial'), saldoPorAtividade()]);
  if(error) throw error;
  const todos = (data||[]).filter(r=>!ativFil || r.atividade_id===ativFil);
  const rows = todos.filter(r=> sitFil==='todos' ? true : sitFil ? r.situacao===sitFil : r.situacao!=='em_execucao');
  const n = v => Number(v||0);
  const fech = todos.filter(r=>r.situacao==='fechado' && Math.abs(n(r.variacao_usd))>=1);
  const aguard = todos.filter(r=>r.situacao==='aguardando_pagamento');
  const semCambio = todos.reduce((s,r)=>s+n(r.n_sem_cambio_unesco),0);
  const somaFech = fech.reduce((s,r)=>s+n(r.variacao_usd),0);
  // lançada = ajuste ativo com o mesmo valor de hoje (tdr_ajustes_cambiais); o resto ainda está fora do saldo
  const noSaldo = r => r.ajuste_usd!=null && n(r.ajuste_usd)===n(r.variacao_usd);
  const fora = r => n(r.variacao_usd) - n(r.ajuste_usd);
  const nLanc = fech.filter(noSaldo).length;
  const somaFora = fech.reduce((s,r)=>s+fora(r),0);
  const somaPrev = aguard.reduce((s,r)=>s+n(r.variacao_prevista_usd),0);
  const SIT = { no_saldo:['Fechado · no saldo','rb-verde'], fechado:['Fechado · fora do saldo','rb-ouro'], aguardando_pagamento:['Aguardando pagamento','rb-ouro'], em_execucao:['Em execução','rb-cinza'] };
  const selo = k => { const x=SIT[k]||[k,'rb-cinza']; return `<span class="rep-badge ${x[1]}">${esc(x[0])}</span>`; };
  const varCel = (v, est) => v==null ? '<span style="color:var(--cinza-400)">—</span>'
    : `<span${n(v)<0?' style="color:var(--erro)"':''}>${est?'≈ ':''}${n(v)>0?'+':''}${usd2(v)}</span>`;
  // por atividade: só os fechados (o que a regra vai lançar); livre depois = livre hoje + variação
  const porAtv = {};
  fech.forEach(r=>{ const k=r.atividade_id; (porAtv[k]=porAtv[k]||{codigo:r.atividade_codigo, tdrs:[], soma:0, fora:0}); porAtv[k].tdrs.push(r.tdr_numero); porAtv[k].soma+=n(r.variacao_usd); porAtv[k].fora+=fora(r); });
  const atvRows = Object.entries(porAtv).sort((a,b)=>a[1].codigo.localeCompare(b[1].codigo,'pt',{numeric:true})).map(([id,a])=>{
    const livre = sal[id] ? n(sal[id].saldo_livre_usd) : null, depois = livre==null ? null : livre + a.fora;
    return `<tr><td class="mono">${esc(a.codigo)}</td><td>${a.tdrs.map(t=>`<span class="mono">${esc(t)}</span>`).join(', ')}</td>
      <td class="mono" style="text-align:right">${varCel(a.soma)}</td>
      <td class="mono" style="text-align:right">${varCel(a.soma - a.fora)}</td>
      <td class="mono" style="text-align:right">${usd2(livre)}</td>
      <td class="mono" style="text-align:right${depois!=null&&depois<0?';color:var(--erro)':''}">${usd2(depois)}</td></tr>`;
  }).join('');
  const tdrRows = rows.map(r=>{
    const notas = [];
    if(n(r.n_sem_cambio_unesco)>0) notas.push(`${r.n_sem_cambio_unesco} pagamento(s) sem o câmbio da UNESCO: usado o US$ estimado do lançamento.`);
    if(n(r.a_pagar_n)>0) notas.push(`${r.a_pagar_n} lançamento(s) a pagar (${fmtBRL(r.a_pagar_brl)}): a variação prevista desconta esse valor pelo US$ estimado; a definitiva sai depois do pagamento.`);
    if(n(r.excedente_usd)) notas.push(`Inclui ${usd2(r.excedente_usd)} de contrato acima do valor do TDR.`);
    if(r.ajuste_usd!=null) notas.push(`Lançada no saldo em ${oData(r.ajuste_em)} (${r.ajuste_origem==='regularizacao'?'regularização dos TDRs já fechados':'automático, quando o TDR fechou'}): ${usd2(r.ajuste_usd)}.${noSaldo(r)?'':' O valor de hoje mudou; a regra recalcula no próximo movimento do TDR.'}`);
    return `<tbody class="rep-grupo"><tr class="rep-mae">
      <td class="mono">${esc(r.tdr_numero)}</td><td class="mono">${esc(r.atividade_codigo||'—')}</td>
      <td>${selo(r.situacao==='fechado' && noSaldo(r) ? 'no_saldo' : r.situacao)}</td>
      <td class="mono" style="text-align:right">${usd2(r.compromisso_usd)}</td>
      <td class="mono" style="text-align:right">${n(r.n_sem_cambio_unesco)?'≈ ':''}${usd2(r.pago_usd)}</td>
      <td class="mono" style="text-align:right">${usd2(r.liberado_usd)}</td>
      <td class="mono" style="text-align:right">${n(r.a_pagar_brl)?fmtBRL(r.a_pagar_brl):'—'}</td>
      <td class="mono" style="text-align:right">${varCel(r.variacao_usd, r.situacao==='fechado'&&r.estimada)}</td>
      <td class="mono" style="text-align:right">${r.situacao==='aguardando_pagamento'?varCel(r.variacao_prevista_usd,true):'—'}</td>
    </tr>${linhaDet(9,'Contratos',r.contratos)}${notas.length?linhaDet(9,'Observação',notas.join(' ')):''}</tbody>`;
  }).join('');
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">TDRs fechados com variação</div><div class="rep-stat-val">${fech.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Variação dos fechados</div><div class="rep-stat-val"${somaFech<0?' style="color:var(--erro)"':''}>${somaFech>0?'+':''}${usd2(somaFech)}</div><div class="rep-stat-sub">${nLanc} de ${fech.length} no saldo${Math.abs(somaFora)>=0.01?' · fora '+(somaFora>0?'+':'')+usd2(somaFora):''}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aguardando pagamento</div><div class="rep-stat-val">${aguard.length}</div><div class="rep-stat-sub">previsto ${somaPrev>0?'+':''}${usd2(somaPrev)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pagamentos sem câmbio da UNESCO</div><div class="rep-stat-val"${semCambio?' style="color:var(--aviso)"':''}>${semCambio}</div></div>
  </div>
  ${fech.length?`<div class="rep-secao">
    <div class="rep-secao-titulo">Efeito no saldo livre de cada atividade (TDRs fechados)</div>
    <table class="rep-tbl">
      <thead><tr><th>Atividade</th><th>TDRs</th><th style="text-align:right">Variação</th><th style="text-align:right">Já no saldo</th><th style="text-align:right">Saldo livre hoje</th><th style="text-align:right">Saldo livre com o que falta</th></tr></thead>
      <tbody>${atvRows}</tbody>
    </table>
  </div>`:''}
  <div class="rep-secao">
    <div class="rep-secao-titulo">TDRs</div>
    ${rows.length===0?oVazio('Nenhum TDR com esses filtros.'):`
    <table class="rep-tbl">
      <thead><tr><th>TDR</th><th>Atividade</th><th>Situação</th><th style="text-align:right">Reservado pelo TDR</th><th style="text-align:right">Pago</th>
        <th style="text-align:right">Liberado</th><th style="text-align:right">A pagar (R$)</th><th style="text-align:right">Variação</th><th style="text-align:right">Prevista</th></tr></thead>
      ${tdrRows}
    </table>`}
  </div>
  <p style="font-size:10px;color:var(--cinza-500)">Variação = reservado pelo TDR em US$ (com o contrato acima do TDR) − pago em US$ (câmbio da UNESCO do pagamento) − liberado à atividade em US$ (PTAX do dia da liberação). Negativa: o mesmo real custou mais dólar do que o TDR previu, e o saldo livre da atividade ainda conta esse dinheiro como disponível. Positiva: sobra que volta ao saldo. Quando o TDR fecha (contratos terminados, nada a pagar e todos os pagamentos com o câmbio da UNESCO), a variação entra sozinha no saldo livre da atividade; sem o câmbio da UNESCO, o Financeiro recebe a tarefa "Informar câmbio da UNESCO". Variação abaixo de US$ 1 não é lançada. ≈ = valor estimado.</p>`;
}

async function relO4(){
  const ativFil = filVal('fil-atividade');
  if(!ativFil) return oVazio('Escolha a atividade no filtro para gerar o extrato.');
  const [{data:e, error}, {data:ctrs}] = await Promise.all([
    db.rpc('fn_orcamento_extrato', { p_atividade: ativFil }),
    db.from('contratos').select('numero,status,tdrs(numero),fornecedores(nome)').eq('atividade_id', ativFil).neq('status','cancelado').order('numero')
  ]);
  if(error) throw error;
  // TDR contratado → contrato(s) e fornecedor (só os contratos que a pessoa enxerga)
  const ctrPorTdr = {};
  (ctrs||[]).forEach(c=>{ const t=c.tdrs?.numero; if(t)(ctrPorTdr[t]=ctrPorTdr[t]||[]).push(c); });
  const ctrTxt = ref => (ctrPorTdr[ref]||[]).map(c=>`<span class="mono">${esc(c.numero)}</span>${c.fornecedores?.nome?' · '+esc(c.fornecedores.nome):''}`).join('<br>');
  const r = e.resumo;
  const FONTE = { dotacao_original:'Dotação original', revisao_orcamentaria:'Revisão orçamentária', economia_contratacao:'Economia de contratação',
    encerramento_contrato:'Encerramento de contrato', remanejamento_recebido:'Remanejamento recebido', remanejamento_cedido:'Remanejamento cedido' };
  const DEB = { tdr:'TDR', execucao_direta:'Execução direta', excedente_contrato:'Contrato acima do TDR', pagamento_contrato_sem_tdr:'Contrato sem TDR', variacao_cambial:'Variação cambial do TDR' };
  const neg = v => Number(v)<0 ? ' style="text-align:right;color:var(--erro)"' : ' style="text-align:right"';
  const cred = (e.creditos||[]).map(c=>{
    const proc = [c.remanejamento&&'pedido '+c.remanejamento, c.atividade_procedencia&&'de '+c.atividade_procedencia,
      c.contrato&&'contrato '+c.contrato, c.tdr&&'TDR '+c.tdr, c.estorno_de&&'estorno'].filter(Boolean).join(' · ');
    return `<tbody class="rep-grupo"><tr class="rep-mae"><td class="mono">${oData(c.criado_em)}</td>
      <td>${esc(FONTE[c.tipo]||c.tipo)}${c.orcamentaria?'':' <span style="color:var(--cinza-500)">(liberação)</span>'}</td>
      <td>${esc(proc||'—')}</td><td>${esc(c.lancado_por||'—')}</td><td class="mono"${neg(c.valor_usd)}>${fmtUSD(c.valor_usd)}</td></tr>
      ${linhaDet(5,'Descrição',c.descricao)}</tbody>`;
  }).join('');
  const deb = (e.debitos||[]).map(d=>`<tr><td>${esc(DEB[d.tipo]||d.tipo)}</td><td class="mono">${esc(d.referencia||'—')}</td>
    <td>${esc(d.situacao||'')}</td><td>${(d.tipo==='tdr'&&ctrTxt(d.referencia))||(d.situacao==='contratado'?'<span style="color:var(--cinza-400)">contrato não visível</span>':'—')}</td>
    <td class="mono" style="text-align:right">${fmtUSD(d.valor_usd)}</td></tr>`).join('');
  const fontes = (e.fontes||[]).map(f=>`<tr><td class="mono">${f.ordem_consumo}</td><td>${esc(FONTE[f.tipo]||f.tipo)}</td>
    <td class="mono" style="text-align:right">${fmtUSD(f.liquido_usd)}</td><td class="mono" style="text-align:right">${fmtUSD(f.consumido_usd)}</td>
    <td class="mono" style="text-align:right">${fmtUSD(f.reservado_usd)}</td><td class="mono" style="text-align:right"><strong>${fmtUSD(f.livre_usd)}</strong></td></tr>`).join('');
  const rems = (e.remanejamentos||[]).map(x=>`<tr><td class="mono">${esc(x.numero)}</td><td>${oSit(x.status)}</td>
    <td class="mono">${oData(x.efetivado_em)}</td><td class="mono"${neg(x.valor_usd)}>${fmtUSD(x.valor_usd)}</td></tr>`).join('');
  const ev = (e.eventos_tdr||[]).map(x=>`<tr><td class="mono">${oData(x.criado_em)}</td><td class="mono">${esc(x.tdr_numero||'—')}</td>
    <td>${esc((x.evento||'').replace(/_/g,' '))}${/contrat/.test(x.evento||'')&&ctrTxt(x.tdr_numero)?'<br>'+ctrTxt(x.tdr_numero):''}</td><td class="mono" style="text-align:right">${fmtUSD(x.efeito_usd)}</td></tr>`).join('');
  return `
  <p style="margin:0 0 10px"><strong>${esc(r.codigo)}</strong> — ${esc(r.nome_pt||'')}</p>
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Dotação original</div><div class="rep-stat-val">${fmtUSD(r.orcamento_original_usd)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento vigente</div><div class="rep-stat-val">${fmtUSD(r.orcamento_vigente_usd)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo (créditos − débitos)</div><div class="rep-stat-val"${Number(r.saldo_usd)<0?' style="color:var(--erro)"':''}>${fmtUSD(r.saldo_usd)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Remanejável</div><div class="rep-stat-val">${fmtUSD(r.remanejavel_usd)}</div></div>
  </div>
  <p style="font-size:11px;margin:0 0 10px;color:${e.fecha?'var(--sucesso)':'var(--erro)'}">${e.fecha?'Conferido: Σ créditos − Σ débitos = saldo do razão.':'Atenção: o extrato não fecha com o saldo do razão — rode a conferência do orçamento.'}</p>
  <div class="rep-secao"><div class="rep-secao-titulo">Créditos e ajustes do razão</div>
    <table class="rep-tbl"><thead><tr><th>Data</th><th>Tipo</th><th>Procedência</th><th>Lançado por</th><th style="text-align:right">Valor</th></tr></thead>
      ${cred||'<tbody><tr><td colspan="5">Sem créditos.</td></tr></tbody>'}
      <tfoot><tr><td colspan="4"><strong>Total de créditos</strong></td><td class="mono" style="text-align:right">${fmtUSD(e.total_creditos_usd)}</td></tr></tfoot></table></div>
  <div class="rep-secao"><div class="rep-secao-titulo">Débitos (compromissos de hoje)</div>
    <table class="rep-tbl"><thead><tr><th>Natureza</th><th>Referência</th><th>Situação</th><th>Contrato · fornecedor</th><th style="text-align:right">Valor</th></tr></thead>
      <tbody>${deb||'<tr><td colspan="5">Sem débitos.</td></tr>'}</tbody>
      <tfoot><tr><td colspan="4"><strong>Total de débitos</strong></td><td class="mono" style="text-align:right">${fmtUSD(e.total_debitos_usd)}</td></tr>
      <tr><td colspan="4"><strong>Saldo = créditos − débitos</strong></td><td class="mono"${neg(e.saldo_calculado_usd)}>${fmtUSD(e.saldo_calculado_usd)}</td></tr></tfoot></table></div>
  <div class="rep-secao"><div class="rep-secao-titulo">Procedência do saldo (fontes, ordem de consumo)</div>
    <table class="rep-tbl"><thead><tr><th>#</th><th>Fonte</th><th style="text-align:right">Líquido</th><th style="text-align:right">Consumido</th><th style="text-align:right">Reservado</th><th style="text-align:right">Livre</th></tr></thead>
      <tbody>${fontes}</tbody></table></div>
  ${rems?`<div class="rep-secao"><div class="rep-secao-titulo">Remanejamentos</div>
    <table class="rep-tbl"><thead><tr><th>Pedido</th><th>Situação</th><th>Efetivado</th><th style="text-align:right">Nesta atividade</th></tr></thead><tbody>${rems}</tbody></table></div>`:''}
  ${ev?`<div class="rep-secao"><div class="rep-secao-titulo">Histórico de TDRs</div>
    <table class="rep-tbl"><thead><tr><th>Data</th><th>TDR</th><th>Evento</th><th style="text-align:right">Efeito no débito</th></tr></thead><tbody>${ev}</tbody></table></div>`:''}`;
}

// ══════════════════════════════════════════════════════════════
// A2 — ATIVIDADES SEM TDR
// ══════════════════════════════════════════════════════════════
async function relA2(){
  const resFil  = filVal('fil-resultado');
  const faseFil = filVal('fil-fase');
  let q = db.from('atividades')
    .select(`id,codigo,nome_pt,fase,orcamento_usd,resultado:resultados(codigo),
      tdrs(id)`)
    .order('codigo');
  if(faseFil) q = q.eq('fase', faseFil);
  const {data, error} = await q;
  if(error) throw error;
  let rows = data||[];
  if(resFil) rows = rows.filter(a=>resNum(a.resultado?.codigo)===resFil);
  const semTDR = rows.filter(a=>(a.tdrs||[]).length===0);
  const faseLabel={A_INICIAR:'A Iniciar',ELABORACAO:'Elaboração',LICITACAO:'Licitação',ELABORADO:'Elaborado',CONTRATADO:'Contratado',CONCLUIDO:'Concluído'};
  const faseClass={A_INICIAR:'rb-cinza',ELABORACAO:'rb-ouro',LICITACAO:'rb-azul',ELABORADO:'rb-azul',CONTRATADO:'rb-verde',CONCLUIDO:'rb-teal'};
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Atividades</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sem TDR</div><div class="rep-stat-val" style="color:var(--aviso)">${semTDR.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento sem TDR</div><div class="rep-stat-val">${fmtUSD(semTDR.reduce((s,a)=>s+(a.orcamento_usd||0),0))}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Atividades sem Nenhum TDR</div>
    ${semTDR.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Todas as atividades possuem pelo menos um TDR.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Atividade</th><th>Resultado</th><th>Fase</th>
        <th style="text-align:right">Orçamento (USD)</th>
      </tr></thead>
      <tbody>
      ${semTDR.map(a=>`<tr>
        <td class="mono">${esc(a.codigo)}</td>
        <td>${esc(a.nome_pt)}</td>
        <td><span class="rep-badge rb-verde">${esc(a.resultado?.codigo||'R?')}</span></td>
        <td><span class="rep-badge ${faseClass[a.fase]||'rb-cinza'}">${faseLabel[a.fase]||a.fase}</span></td>
        <td class="mono" style="text-align:right">${fmtUSD(a.orcamento_usd)}</td>
      </tr>`).join('')}
      </tbody>
      <tfoot><tr><td colspan="4"><strong>TOTAL SEM TDR</strong></td><td class="mono" style="text-align:right">${fmtUSD(semTDR.reduce((s,a)=>s+(a.orcamento_usd||0),0))}</td></tr></tfoot>
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// A3 — CONCENTRAÇÃO POR RESPONSÁVEL
// ══════════════════════════════════════════════════════════════
async function relA3(){
  const {data, error} = await db.from('atividades')
    .select(`id,codigo,nome_pt,orcamento_usd,fase,
      responsaveis:atividade_responsaveis(papel,ativo,usuario:usuarios!usuario_id(id,nome_completo))`)
    .order('codigo');
  if(error) throw error;
  const rows = data||[];
  const mapa = {};
  rows.forEach(a=>{
    // só o responsável ativo (substituto e vínculo encerrado não contam como responsável)
    const resps=[...new Set((a.responsaveis||[]).filter(r=>r.ativo&&r.papel==='responsavel').map(r=>r.usuario?.nome_completo).filter(Boolean))];
    if(!resps.length){
      const k='— Sem Responsável';
      if(!mapa[k]) mapa[k]={nome:k,qtd:0,orc:0,atividades:[]};
      mapa[k].qtd++; mapa[k].orc+=(a.orcamento_usd||0); mapa[k].atividades.push(a.codigo);
    } else {
      resps.forEach(nome=>{
        if(!mapa[nome]) mapa[nome]={nome,qtd:0,orc:0,atividades:[]};
        mapa[nome].qtd++; mapa[nome].orc+=(a.orcamento_usd||0); mapa[nome].atividades.push(a.codigo);
      });
    }
  });
  const lista = Object.values(mapa).sort((a,b)=>b.qtd-a.qtd);
  const totQtd = lista.reduce((s,r)=>s+r.qtd,0);
  const totOrc = lista.reduce((s,r)=>s+r.orc,0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Técnicos Responsáveis</div><div class="rep-stat-val">${lista.filter(r=>r.nome!=='— Sem Responsável').length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Atividades Totais</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento Total (USD)</div><div class="rep-stat-val">${fmtUSD(totOrc)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Concentração por Responsável</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Responsável</th>
        <th style="text-align:center">Atividades</th>
        <th style="text-align:right">Orçamento (USD)</th>
        <th style="text-align:right">% Atividades</th>
        <th style="min-width:90px">Distribuição</th>
        <th>Atividades</th>
      </tr></thead>
      <tbody>
      ${lista.map(r=>{
        const pct=totQtd>0?r.qtd/totQtd*100:0;
        return `<tr>
          <td style="font-weight:500">${esc(r.nome)}</td>
          <td class="mono" style="text-align:center">${r.qtd}</td>
          <td class="mono" style="text-align:right">${fmtUSD(r.orc)}</td>
          <td class="mono" style="text-align:right">${fmtPct1(pct)}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill ${pct>40?'crit':pct>25?'warn':''}" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div></td>
          <td style="font-size:10px;font-family:var(--font-mono)">${esc(r.atividades.join(', '))}</td>
        </tr>`;
      }).join('')}
      </tbody>
      <tfoot><tr>
        <td><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:center">${totQtd}</td>
        <td class="mono" style="text-align:right">${fmtUSD(totOrc)}</td>
        <td colspan="3"></td>
      </tr></tfoot>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// A4 — SALDO DE ORÇAMENTO POR ATIVIDADE (TDRs)
// ══════════════════════════════════════════════════════════════
async function relA4(){
  const ativFil = filVal('fil-atividade');
  const resFil  = filVal('fil-resultado');

  let q = db.from('atividades')
    .select(`id,codigo,nome_pt,orcamento_usd,orcamento_original_usd,
      resultado:resultados(codigo),
      encerramentos:contrato_encerramentos(tdr_id,contrato_id,tipo,valor_liberado_brl,valor_liberado_usd,status),
      tdrs(id,numero,valor_brl,valor_usd,status,execucao_direta,
        contratos(id,numero,valor_total_brl,status,fornecedor:fornecedores(nome,tipo)))`)
    .order('codigo');
  if(ativFil) q = q.eq('id', ativFil);

  const [{data:ativs, error},{data:cotRows},{data:sal},{data:dir}] = await Promise.all([
    q,
    db.from('cotacoes_usd').select('cotacao').order('data_ref',{ascending:false}).limit(1),
    db.from('vw_saldo_atividade').select('id,excedente_contrato_usd,variacao_cambial_usd'),
    db.from('vw_tdr_execucao_direta').select('*'),
  ]);
  if(error) throw error;
  const taxa = parseFloat(cotRows?.[0]?.cotacao || 0);
  // contrato acima do TDR (razão, rem_08) entra no comprometido, como na Visão Geral
  const excPorAtv = Object.fromEntries((sal||[]).map(s => [s.id, s.excedente_contrato_usd]));
  const varPorAtv = Object.fromEntries((sal||[]).map(s => [s.id, s.variacao_cambial_usd]));

  let rows = (ativs||[]).map(a => ({ ...a, excedente_contrato_usd: excPorAtv[a.id] || 0, variacao_cambial_usd: varPorAtv[a.id] || 0 }));
  if(resFil) rows = rows.filter(a => resNum(a.resultado?.codigo)===resFil);

  // Lógica de cálculo e montagem do HTML fica em js/relatorio-saldo-atividade.js,
  // compartilhada com o botão "Relatório A4" do painel Saldo de Orçamento na Visão Geral.
  return gerarRelatorioSaldoAtividadeHTML(rows, taxa, Object.fromEntries((dir||[]).map(x=>[x.tdr_id, x])));
}

// ══════════════════════════════════════════════════════════════
// A5 — FICHA COMPLETA DA ATIVIDADE
// Uma ficha por atividade: responsáveis, valores (saldo oficial em US$ da vw_saldo_atividade + R$ dos
// lançamentos), TDRs com situação, contratos de cada TDR (valor, pago, saldo), indicadores da Matriz
// (ligados à atividade por atividade_matriz — não há vínculo por TDR) e tarefas (da atividade ou de seus TDRs).
// Só leitura; a RLS decide o que cada pessoa enxerga. Planilha/CSV saem dos dados planos em _a5.
// ══════════════════════════════════════════════════════════════
// [chave, rótulo, marcado por padrão]
const A5_BLOCOS = [
  ['resp','Responsáveis',true], ['valores','Orçamento, pago e saldo',true], ['tdrs','TDRs',true],
  ['contratos','Contratos dos TDRs',true], ['produtos','Produtos dos contratos',true], ['fornecedores','Total por fornecedor',true],
  ['matriz','Matriz de resultados',true], ['tarefas','Tarefas',true],
  ['tarefas_abertas','Só tarefas a fazer',false], ['cancelados','Incluir TDRs, contratos e tarefas cancelados',false],
  ['resumo','Quadro-resumo no início',true], ['pagina','Uma atividade por página',true],
];
const A5_TDR_ST = { rascunho:['Rascunho','rb-cinza'], submetido:['Submetido','rb-azul'], em_avaliacao:['Em avaliação','rb-ouro'],
  pendente_correcao:['Pendente de correção','rb-ouro'], revisao_interna:['Revisão interna','rb-ouro'], ajustes:['Em ajustes','rb-ouro'],
  enviado_unesco:['Enviado à UNESCO','rb-azul'], em_revisao_unesco:['Em revisão UNESCO','rb-azul'], retorno_unesco:['Retorno UNESCO','rb-ouro'],
  aprovado:['Aprovado','rb-verde'], em_licitacao:['Em licitação','rb-verde'], contratado:['Contratado','rb-teal'], cancelado:['Cancelado','rb-vermelho'] };
const A5_CTR_ST = { vigente:['Vigente','rb-verde'], encerrado:['Encerrado','rb-teal'], rescindido:['Rescindido','rb-ouro'], suspenso:['Suspenso','rb-ouro'],
  aguardando_cobertura:['Aguardando cobertura','rb-vermelho'], cancelado:['Cancelado','rb-cinza'] };
const A5_TK_ST = { a_fazer:['A fazer','rb-cinza'], em_andamento:['Em andamento','rb-azul'], em_revisao:['Em revisão','rb-ouro'],
  bloqueada:['Bloqueada','rb-vermelho'], concluida:['Concluída','rb-verde'], cancelada:['Cancelada','rb-cinza'] };
const A5_FASE = { A_INICIAR:['A iniciar','rb-cinza'], ELABORACAO:['Elaboração','rb-ouro'], LICITACAO:['Licitação','rb-azul'],
  ELABORADO:['Elaborado','rb-azul'], CONTRATADO:['Contratado','rb-verde'], CONCLUIDO:['Concluído','rb-teal'] };
const A5_LIC = { aberta:'aberta', com_propostas:'com propostas', deserta:'deserta', fracassada:'fracassada', sem_proposta:'sem proposta', cancelada:'cancelada' };
const A5_TK_ABERTAS = ['a_fazer','em_andamento','em_revisao','bloqueada'];
// Produto do contrato: pago / a pagar vêm da SITUAÇÃO do produto (aprovado ou entrega parcial = a pagar)
const A5_PROD_ST = { pendente:['Pendente','rb-cinza'], em_analise:['Em análise','rb-ouro'], em_conferencia:['Em conferência','rb-ouro'], devolvido:['Devolvido','rb-vermelho'],
  entrega_parcial:['Entrega parcial — a pagar','rb-azul'], aprovado:['Aprovado — a pagar','rb-azul'], pago:['Pago','rb-verde'], cancelado:['Cancelado','rb-cinza'] };
const a5ProdEstado = p => p.situacao==='pago' ? 'pago' : ['aprovado','entrega_parcial'].includes(p.situacao) ? 'a_pagar' : p.situacao==='cancelado' ? 'cancelado' : 'aberto';
// valor que conta: o aprovado (entrega parcial) quando houver, senão o valor do produto
const a5ProdValor = p => Number(p.valor_aprovado||0) > 0 ? Number(p.valor_aprovado) : Number(p.valor_brl||0);
const a5Selo = (m, k) => { const s = m[k] || [k||'—','rb-cinza']; return `<span class="rep-badge ${s[1]}">${esc(s[0])}</span>`; };
const a5Rot  = (m, k) => (m[k] || [k||''])[0];
let _a5 = null;   // { abas: [[nome, cabeçalho, linhas]] } da última geração

function a5FiltrarLista(q){
  const t = semAcento(q||'').trim();
  document.querySelectorAll('#fil-a5-atividades .re-chk').forEach(l => { l.hidden = !!t && !semAcento(l.textContent).includes(t); });
}
function a5Marcar(v){
  document.querySelectorAll('#fil-a5-atividades .re-chk').forEach(l => { if(!v || !l.hidden) l.querySelector('input').checked = v; });
}

async function relA5(){
  _a5 = null;
  const marcadas = [...document.querySelectorAll('#fil-a5-atividades input:checked')].map(i=>i.value);
  const resFil = filVal('fil-resultado'), faseFil = filVal('fil-fase'), respFil = filVal('fil-resp-atv');
  const stTdr = filVal('fil-status-tdr'), stCtr = filVal('fil-status-contrato'), sitFil = filVal('fil-a5-sit'), prodFil = filVal('fil-a5-prod');
  const mostrar = new Set([...document.querySelectorAll('#fil-a5-mostrar input:checked')].map(i=>i.value));
  const ver = k => mostrar.has(k);
  const comCanc = ver('cancelados');

  let qA = db.from('atividades')
    .select('id,codigo,nome_pt,fase,orcamento_usd,orcamento_original_usd,resultado:resultados(codigo,nome_pt)').order('codigo');
  if(marcadas.length) qA = qA.in('id', marcadas);
  if(faseFil) qA = qA.eq('fase', faseFil);
  const [rA, rR, rT, rC, rE, rM, rK, sal, mz, rCot, rP] = await Promise.all([
    qA,
    db.from('atividade_responsaveis').select('atividade_id,usuario_id,papel,dt_inicio,usuario:usuarios!usuario_id(nome_completo)').eq('ativo',true),
    db.from('tdrs').select('id,numero,tipo,status,valor_brl,valor_usd,execucao_direta,objeto_pt,atividade_id,rodadas:tdr_licitacao_rodadas(rodada,situacao,modalidade,anulada)').order('numero'),
    db.from('contratos').select('id,numero,tdr_id,atividade_id,status,valor_total_brl,dt_inicio,dt_fim,fornecedor:fornecedores(nome)').order('numero'),
    db.from('execucao_financeira').select('atividade_id,tdr_id,contrato_id,situacao,valor_brl,valor_usd,valor_usd_unesco,numero_produto,dt_pagamento'),
    db.from('atividade_matriz').select('atividade_id,matriz_item_id'),
    db.from('tarefas').select('id,codigo,titulo,status,dt_prazo,atividade_id,' +
      'participantes:tarefa_participantes(papel,usuario:usuarios(nome_completo)),vinc:tarefa_tdrs(tdr_id)')
      .eq('ativo',true).order('dt_prazo',{ascending:true,nullsFirst:false}),
    saldoPorAtividade(),
    matrizBase(true),
    db.rpc('fn_cotacao_usd'),   // PTAX (cotação oficial) só para o "≈ R$" do saldo; sem ela, só US$
    db.from('contratos_produtos').select('id,contrato_id,numero_produto,descricao,valor_brl,valor_aprovado,dt_vencimento,situacao').order('numero_produto'),
  ]);
  for(const r of [rA,rR,rT,rC,rE,rM,rK,rP]) if(r.error) throw r.error;
  const cot = !rCot.error && rCot.data?.[0]?.ptax_venda ? rCot.data[0] : null;
  const ptax = cot ? Number(cot.ptax_venda) : 0;
  const hoje = new Date().toLocaleDateString('sv-SE',{timeZone:'America/Rio_Branco'});
  const cent = v => Math.round(Number(v||0)*100)/100;
  const grupo = (lista, k) => { const m = {}; (lista||[]).forEach(x=>{ (m[x[k]] = m[x[k]] || []).push(x); }); return m; };

  // Lançamentos: por contrato; sem contrato com TDR (execução direta); sem contrato nem TDR; e por atividade
  const novo = () => ({ pago:0, pagoUsd:0, est:false, apagar:0 });
  const efCtr = {}, efTdr = {}, efSolto = {}, efAtv = {};
  (rE.data||[]).forEach(l=>{
    if(l.situacao==='cancelado') return;
    const alvos = [efAtv[l.atividade_id] ||= novo()];
    if(l.contrato_id) alvos.push(efCtr[l.contrato_id] ||= novo());
    else if(l.tdr_id) alvos.push(efTdr[l.tdr_id] ||= novo());
    else alvos.push(efSolto[l.atividade_id] ||= novo());
    const brl = Number(l.valor_brl||0);
    alvos.forEach(a=>{
      if(l.situacao==='pago'){
        a.pago += brl;
        const u = l.valor_usd_unesco!=null ? Number(l.valor_usd_unesco) : (l.valor_usd!=null ? Number(l.valor_usd) : 0);
        if(l.valor_usd_unesco==null && l.valor_usd!=null) a.est = true;
        a.pagoUsd += u;
      } else if(l.situacao==='a_pagar') a.apagar += brl;
    });
  });
  const ef = (m, k) => m[k] || novo();
  // data do pagamento do produto: lançamento pago do mesmo contrato e nº do produto (o mais recente)
  const pagoEm = {};
  (rE.data||[]).forEach(l=>{ if(l.situacao!=='pago' || !l.contrato_id || l.numero_produto==null || !l.dt_pagamento) return;
    const k = l.contrato_id+'|'+l.numero_produto; if(!pagoEm[k] || l.dt_pagamento > pagoEm[k]) pagoEm[k] = l.dt_pagamento; });
  const prodPor = grupo((rP.data||[]).map(p=>Object.assign({}, p, { _est: a5ProdEstado(p), _val: a5ProdValor(p),
    _pagoEm: pagoEm[p.contrato_id+'|'+p.numero_produto] || null })), 'contrato_id');

  const respPor = grupo(rR.data, 'atividade_id');
  const tdrPor  = grupo(rT.data, 'atividade_id');
  const ctrPorTdr = grupo((rC.data||[]).filter(c=>c.tdr_id), 'tdr_id');
  const ctrSemTdr = grupo((rC.data||[]).filter(c=>!c.tdr_id), 'atividade_id');
  const mzPorId = Object.fromEntries((mz||[]).map(i=>[i.id, i]));
  const mzPor = {};
  (rM.data||[]).forEach(v=>{ const i = mzPorId[v.matriz_item_id]; if(i) (mzPor[v.atividade_id] ||= []).push(i); });
  const tdrAtv = Object.fromEntries((rT.data||[]).map(t=>[t.id, t]));
  const tkPor = {};
  (rK.data||[]).forEach(t=>{
    t._atrasada = A5_TK_ABERTAS.includes(t.status) && !!t.dt_prazo && String(t.dt_prazo).slice(0,10) < hoje;
    t._tdrs = (t.vinc||[]).map(v=>tdrAtv[v.tdr_id]).filter(Boolean);
    const atvs = new Set([t.atividade_id, ...t._tdrs.map(x=>x.atividade_id)].filter(Boolean));
    atvs.forEach(a=>{ (tkPor[a] ||= []).push(t); });
  });

  const ctrVisivel = c => (comCanc || c.status!=='cancelado' || stCtr==='cancelado') && (!stCtr || c.status===stCtr);
  const tdrVisivel = t => (comCanc || t.status!=='cancelado' || stTdr==='cancelado') && (!stTdr || t.status===stTdr);
  const tkVisivel  = t => ver('tarefas_abertas') ? A5_TK_ABERTAS.includes(t.status) : (comCanc || t.status!=='cancelada');
  const nomes = l => [...new Set(l.map(r=>r.usuario?.nome_completo).filter(Boolean))].join(', ');

  // Monta cada atividade com os números de TDR/contrato (R$) já calculados
  let ativs = (rA.data||[]).map(a=>{
    const resps = respPor[a.id] || [];
    const tdrsTodos = (tdrPor[a.id] || []).map(t=>{
      const ctrsTodos = ctrPorTdr[t.id] || [];
      const validos = ctrsTodos.filter(c=>c.status!=='cancelado');
      const contratado = validos.reduce((s,c)=>s+Number(c.valor_total_brl||0),0);
      const dir = ef(efTdr, t.id);
      const ctrs = ctrsTodos.filter(ctrVisivel).map(c=>{ const e = ef(efCtr, c.id); return { ...c, _ef:e, _saldo: cent(Number(c.valor_total_brl||0) - e.pago) }; });
      const pago = ctrsTodos.reduce((s,c)=>s+ef(efCtr,c.id).pago,0) + dir.pago;
      const pagoUsd = ctrsTodos.reduce((s,c)=>s+ef(efCtr,c.id).pagoUsd,0) + dir.pagoUsd;
      const est = ctrsTodos.some(c=>ef(efCtr,c.id).est) || dir.est;
      const rod = (t.rodadas||[]).filter(x=>!x.anulada).sort((x,y)=>y.rodada-x.rodada)[0];
      return { ...t, _ctrs:ctrs, _nCtrValidos:validos.length, _contratado:cent(contratado), _dir:dir, _pago:cent(pago), _pagoUsd:cent(pagoUsd), _est:est,
        _saldo: t.status==='cancelado' ? 0 : cent(Number(t.valor_brl||0) - contratado - dir.pago - dir.apagar), _rod:rod };
    });
    const tdrs = tdrsTodos.filter(tdrVisivel).filter(t=>!stCtr || t._ctrs.length);
    const semTdr = (ctrSemTdr[a.id] || []).filter(ctrVisivel).map(c=>{ const e = ef(efCtr, c.id); return { ...c, _ef:e, _saldo: cent(Number(c.valor_total_brl||0) - e.pago) }; });
    const tarefas = (tkPor[a.id] || []).filter(tkVisivel);
    // contratos listados (dos TDRs e sem TDR) com os produtos: _prods = todos (soma), _prodsVis = os do filtro
    const prodCtrs = [...tdrs.flatMap(t=>t._ctrs.map(c=>Object.assign({}, c, { _tdrNum: t.numero }))), ...semTdr.map(c=>Object.assign({}, c, { _tdrNum: '' }))]
      .map(c=>{ const todos = prodPor[c.id] || [], vivos = todos.filter(p=>p._est!=='cancelado')
        return Object.assign(c, { _prods: vivos,
          _prodsVis: todos.filter(p=>(comCanc || p._est!=='cancelado') && (!prodFil || p._est===prodFil)) }); });
    return { ...a, _sa: sal[a.id] || {}, _resps:resps, _tdrsTodos:tdrsTodos, _tdrs:tdrs, _semTdr:semTdr,
      _ef: ef(efAtv, a.id), _solto: ef(efSolto, a.id), _mz: mzPor[a.id] || [], _tarefas:tarefas,
      _tarefasTodas: tkPor[a.id] || [], _prodCtrs: prodCtrs };
  });

  if(resFil)  ativs = ativs.filter(a=>resNum(a.resultado?.codigo)===resFil);
  if(respFil) ativs = ativs.filter(a=>a._resps.some(r=>r.usuario_id===respFil));
  if(stTdr)   ativs = ativs.filter(a=>a._tdrs.length);
  if(stCtr)   ativs = ativs.filter(a=>a._tdrs.some(t=>t._ctrs.length) || a._semTdr.length);
  if(sitFil==='saldo_neg')       ativs = ativs.filter(a=>Number(a._sa.saldo_livre_usd||0) < 0);
  if(sitFil==='tdr_sem_ctr')     ativs = ativs.filter(a=>a._tdrsTodos.some(t=>['aprovado','em_licitacao'].includes(t.status) && !t.execucao_direta && !t._nCtrValidos));
  if(sitFil==='ctr_acima')       ativs = ativs.filter(a=>a._tdrsTodos.some(t=>t._nCtrValidos && t._contratado > Number(t.valor_brl||0) + 0.005));
  if(sitFil==='tarefa_atrasada') ativs = ativs.filter(a=>a._tarefasTodas.some(t=>t._atrasada));

  if(!ativs.length) return oVazio('Nenhuma atividade com esses filtros.');

  const traco = '<span style="color:var(--cinza-400)">—</span>';
  const R = 'class="mono" style="text-align:right"';
  const usdEst = (v, est) => v ? (est ? '≈ ' : '') + usd2(v) : traco;
  const aproxBRL = usd => ptax ? '≈ ' + fmtBRL(usd * ptax) : '';
  const tkTxt = t => `${t.codigo ? t.codigo + ' ' : ''}${t.titulo || ''} (${a5Rot(A5_TK_ST, t.status)}${t.dt_prazo ? ', prazo ' + fmtDt(String(t.dt_prazo).slice(0,10)) : ''}${t._atrasada ? ', atrasada' : ''})`;
  const situacaoTdr = t => a5Selo(A5_TDR_ST, t.status)
    + (t._rod ? `<div style="font-size:9.5px;color:var(--cinza-500);margin-top:2px">${t._rod.rodada}ª rodada${t._rod.modalidade ? ' · ' + esc(t._rod.modalidade) : ''} · ${esc(A5_LIC[t._rod.situacao] || t._rod.situacao || '')}</div>` : '')
    + (t.execucao_direta ? '<div style="font-size:9.5px;color:var(--cinza-500);margin-top:2px">Execução direta</div>' : '');
  // Pago numa coluna só: R$ em cima, US$ embaixo (e o a pagar, se houver) — em retrato não cabem duas
  const pagoCel = (brl, usd, est, apagar) => `<td style="text-align:right">${brl ? `<span class="mono">${fmtBRL(brl)}</span>` : traco}${
      usd ? `<div class="mono-sm" style="color:var(--cinza-500)">${usdEst(usd, est)}</div>` : ''}${
      apagar ? `<div class="mono-sm" style="color:var(--cinza-500)">a pagar ${fmtBRL(apagar)}</div>` : ''}</td>`;
  // Contrato: fornecedor e período na linha de baixo (a coluna estreita espremia o nome em retrato)
  const linhaCtr = c => `<tr class="rep-mae">
      <td style="padding-left:14px"><span style="color:var(--cinza-400)">↳</span> Contrato <span class="mono">${esc(c.numero||'—')}</span></td>
      <td>${a5Selo(A5_CTR_ST, c.status)}</td>
      <td ${R}>${fmtBRL(c.valor_total_brl)}</td><td ${R}>${traco}</td>
      ${pagoCel(c._ef.pago, c._ef.pagoUsd, c._ef.est, c._ef.apagar)}
      <td ${R}>${fmtBRL(c._saldo)}</td>
    </tr>${linhaDet(6, 'Fornecedor', (c.fornecedor?.nome || '—') + (c.dt_inicio||c.dt_fim ? ' · ' + fmtDt(c.dt_inicio) + ' a ' + fmtDt(c.dt_fim) : ''))}`;
  const CAB_TDR = `<thead><tr><th>TDR / contrato</th><th>Situação</th>
      <th style="text-align:right">Valor</th><th style="text-align:right">Contratado R$</th>
      <th style="text-align:right">Pago</th><th style="text-align:right">Saldo R$</th></tr></thead>`;

  function blocoTdrs(a){
    if(!a._tdrs.length) return `<div class="rep-secao"><div class="rep-secao-titulo">TDRs</div>${oVazio('Nenhum TDR'+(stTdr||stCtr?' com esses filtros.':' nesta atividade.'))}</div>`;
    const vivos = a._tdrs.filter(t=>t.status!=='cancelado');
    const soma = k => vivos.reduce((s,t)=>s+Number(t[k]||0),0);
    return `<div class="rep-secao"><div class="rep-secao-titulo">TDRs${ver('contratos')?' e contratos':''} (${a._tdrs.length})</div>
      <table class="rep-tbl">${CAB_TDR}
      ${a._tdrs.map(t=>{
        const canc = t.status==='cancelado';
        const tks = ver('tarefas') ? a._tarefas.filter(k=>k._tdrs.some(x=>x.id===t.id)) : [];
        const dir = t._dir;
        return `<tbody class="rep-grupo"><tr class="rep-mae"${canc?' style="color:var(--cinza-500)"':''}>
          <td><span class="mono"><strong>${esc(t.numero||'—')}</strong></span>${t.tipo ? `<div class="rep-sm">${esc(t.tipo)}</div>` : ''}</td>
          <td>${situacaoTdr(t)}</td>
          <td style="text-align:right"><span class="mono">${canc?'<s>'+fmtBRL(t.valor_brl)+'</s>':fmtBRL(t.valor_brl)}</span>${t.valor_usd ? `<div class="mono-sm" style="color:var(--cinza-500)">${usd2(t.valor_usd)}</div>` : ''}</td>
          <td ${R}>${t._nCtrValidos ? fmtBRL(t._contratado) : (t.execucao_direta ? traco : '<span style="font-size:9.5px;color:var(--cinza-500)">sem contrato</span>')}</td>
          ${pagoCel(t._pago, t._pagoUsd, t._est)}
          <td class="mono" style="text-align:right${t._saldo<0?';color:var(--erro);font-weight:700':''}">${canc ? traco : fmtBRL(t._saldo)}</td>
        </tr>
        ${ver('contratos') ? t._ctrs.map(linhaCtr).join('') : ''}
        ${ver('contratos') && (dir.pago || dir.apagar) ? `<tr>
          <td style="padding-left:14px"><span style="color:var(--cinza-400)">↳</span> Lançamentos sem contrato<div class="rep-sm">Execução direta</div></td><td></td>
          <td ${R}>${traco}</td><td ${R}>${traco}</td>
          ${pagoCel(dir.pago, dir.pagoUsd, dir.est, dir.apagar)}
          <td ${R}>${traco}</td></tr>` : ''}
        ${linhaDet(6, 'Objeto', t.objeto_pt)}
        ${tks.length ? linhaDet(6, 'Tarefas', tks.map(tkTxt).join(' · ')) : ''}
        </tbody>`;
      }).join('')}
      <tfoot><tr><td colspan="2"><strong>Total${a._tdrs.length>vivos.length?' (sem cancelados)':''}</strong></td>
        <td style="text-align:right"><span class="mono">${fmtBRL(soma('valor_brl'))}</span><div class="mono-sm" style="color:var(--cinza-500)">${usd2(soma('valor_usd'))}</div></td><td ${R}>${fmtBRL(soma('_contratado'))}</td>
        <td style="text-align:right"><span class="mono">${fmtBRL(soma('_pago'))}</span><div class="mono-sm" style="color:var(--cinza-500)">${usd2(soma('_pagoUsd'))}</div></td><td ${R}>${fmtBRL(soma('_saldo'))}</td></tr></tfoot>
      </table></div>`;
  }

  function blocoSemTdr(a){
    if(!ver('contratos') || !a._semTdr.length) return '';
    return `<div class="rep-secao"><div class="rep-secao-titulo">Contratos sem TDR (${a._semTdr.length})</div>
      <table class="rep-tbl">${CAB_TDR}${a._semTdr.map(c=>`<tbody class="rep-grupo">${linhaCtr(c)}</tbody>`).join('')}</table>
      <p style="font-size:10px;color:var(--cinza-500)">Contrato sem TDR entra inteiro no comprometido da atividade (como contrato acima do TDR).</p></div>`;
  }

  function blocoValores(a){
    const sa = a._sa, saldo = Number(sa.saldo_livre_usd||0);
    const tdrBrl = a._tdrsTodos.filter(t=>t.status!=='cancelado').reduce((s,t)=>s+Number(t.valor_brl||0),0);
    const orig = Number(a.orcamento_original_usd||0), vig = Number(a.orcamento_usd||0);
    return `<div class="rep-stats rep-stats-4">
      <div class="rep-stat"><div class="rep-stat-lbl">Orçamento vigente</div><div class="rep-stat-val">${usd2(vig)}</div>
        <div class="rep-stat-sub">${aproxBRL(vig)}${orig && Math.abs(orig-vig)>0.005 ? (ptax?' · ':'')+'original '+usd2(orig) : ''}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Comprometido</div><div class="rep-stat-val">${usd2(sa.comprometido_usd)}</div>
        <div class="rep-stat-sub">TDRs ${fmtBRL(tdrBrl)}${Number(sa.excedente_contrato_usd||0)>0 ? ' · contrato acima do TDR '+usd2(sa.excedente_contrato_usd) : ''}${Number(sa.variacao_cambial_usd||0) ? ' · variação cambial '+usd2(-Number(sa.variacao_cambial_usd)) : ''}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Pago</div><div class="rep-stat-val" style="color:var(--sucesso)">${usd2(sa.pago_usd)}</div>
        <div class="rep-stat-sub">${fmtBRL(a._ef.pago)}${a._ef.apagar ? ' · a pagar '+fmtBRL(a._ef.apagar) : ''}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Saldo livre</div><div class="rep-stat-val"${saldo<0?' style="color:var(--erro)"':''}>${usd2(saldo)}</div>
        <div class="rep-stat-sub">${aproxBRL(saldo)}${Number(sa.liberado_usd||0)>0 ? (ptax?' · ':'')+'liberado '+usd2(sa.liberado_usd) : ''}</div></div>
    </div>
    ${a._solto.pago || a._solto.apagar ? `<p style="font-size:10px;color:var(--cinza-500);margin:-4px 0 8px">Pagamentos sem contrato nem TDR nesta atividade: ${fmtBRL(a._solto.pago)} pagos${a._solto.apagar?' · '+fmtBRL(a._solto.apagar)+' a pagar':''}.</p>` : ''}`;
  }

  function blocoMatriz(a){
    return `<div class="rep-secao"><div class="rep-secao-titulo">Matriz de resultados (${a._mz.length})</div>
      ${!a._mz.length ? oVazio('Nenhum indicador da Matriz ligado a esta atividade.') : `
      <table class="rep-tbl"><thead><tr><th>Código</th><th>Indicador</th><th style="text-align:right">Meta</th>
        <th style="text-align:right">Confirmado</th><th style="text-align:right">Aguardando</th><th style="text-align:right">%</th><th>Situação</th></tr></thead>
      <tbody>${a._mz.map(i=>`<tr>
        <td class="mono">${esc(i._cod)}</td><td>${esc(i.indicador||'—')}</td>
        <td ${R}>${i._meta>0?mzNum(i._meta,i.unidade):'—'}</td>
        <td ${R}>${i._meta>0?mzNum(i._conf,i.unidade):'—'}</td>
        <td ${R}>${i._pend?mzNum(i._pend,i.unidade):'—'}</td>
        <td ${R}>${mzPct(i._real)}</td><td>${mzSelo(i._sit)}</td></tr>`).join('')}</tbody></table>
      <p style="font-size:10px;color:var(--cinza-500)">Os indicadores se ligam à atividade (valem para todos os TDRs dela).</p>`}</div>`;
  }

  // Produtos dos contratos: pago / a pagar pela situação do produto; data do pagamento pelo lançamento pago
  const somaP = (l, est) => l.filter(p=>!est || p._est===est).reduce((x,p)=>x+p._val,0);
  function blocoProdutos(a){
    const ctrs = a._prodCtrs.filter(c=>c._prodsVis.length)
    const FIL = { pago:'pagos', a_pagar:'a pagar', aberto:'ainda sem pagamento' }
    const titulo = `Produtos dos contratos${prodFil ? ' — ' + FIL[prodFil] : ''}`
    if(!ctrs.length) return `<div class="rep-secao"><div class="rep-secao-titulo">${titulo}</div>${oVazio(a._prodCtrs.length ? 'Nenhum produto nessa situação.' : 'Nenhum contrato com produtos.')}</div>`
    const todos = ctrs.flatMap(c=>c._prodsVis)
    return `<div class="rep-secao"><div class="rep-secao-titulo">${titulo} (${todos.length})</div>
      <table class="rep-tbl"><thead><tr><th>Nº</th><th>Produto</th><th>Vencimento</th><th>Situação</th>
        <th style="text-align:right">Valor R$</th><th style="text-align:right">Pago R$</th><th style="text-align:right">A pagar R$</th><th>Pago em</th></tr></thead>
      ${ctrs.map(c=>{ const l = c._prodsVis
        return `<tbody${l.length<=8 ? ' class="rep-grupo"' : ''}>
        <tr class="rep-mae"><td colspan="8" style="background:var(--cinza-50)"><strong>Contrato <span class="mono">${esc(c.numero||'—')}</span></strong>
          · ${esc(c.fornecedor?.nome||'—')}${c._tdrNum ? ' · TDR <span class="mono">'+esc(c._tdrNum)+'</span>' : ' · sem TDR'} · ${a5Selo(A5_CTR_ST, c.status)}
          <span style="color:var(--cinza-500)"> · contratado ${fmtBRL(c.valor_total_brl)}</span></td></tr>
        ${l.map(p=>`<tr${p._est==='cancelado'?' style="color:var(--cinza-500)"':''}>
          <td class="mono">${p.numero_produto ?? '—'}</td><td>${esc(p.descricao||'—')}</td>
          <td class="mono">${p.dt_vencimento ? fmtDt(p.dt_vencimento) : '—'}</td><td>${a5Selo(A5_PROD_ST, p.situacao)}</td>
          <td ${R}>${fmtBRL(p._val)}</td><td ${R}>${p._est==='pago' ? fmtBRL(p._val) : traco}</td>
          <td ${R}>${p._est==='a_pagar' ? fmtBRL(p._val) : traco}</td><td class="mono">${p._est==='pago' ? (p._pagoEm ? fmtDt(p._pagoEm) : 'sem lançamento ligado') : traco}</td></tr>`).join('')}
        <tr><td colspan="4" style="text-align:right;font-size:10px;color:var(--cinza-500)">Subtotal do contrato${prodFil ? ' (produtos listados)' : ''}${!prodFil && somaP(l,'aberto') ? ' · falta pagar/entregar '+fmtBRL(somaP(l,'aberto')) : ''}</td>
          <td ${R}><strong>${fmtBRL(somaP(l.filter(p=>p._est!=='cancelado')))}</strong></td><td ${R}><strong>${fmtBRL(somaP(l,'pago'))}</strong></td>
          <td ${R}><strong>${fmtBRL(somaP(l,'a_pagar'))}</strong></td><td></td></tr>
        </tbody>` }).join('')}
      <tfoot><tr><td colspan="4"><strong>Total${prodFil ? ' (produtos listados)' : ''}</strong></td>
        <td ${R}>${fmtBRL(somaP(todos.filter(p=>p._est!=='cancelado')))}</td><td ${R}>${fmtBRL(somaP(todos,'pago'))}</td><td ${R}>${fmtBRL(somaP(todos,'a_pagar'))}</td><td></td></tr></tfoot>
      </table></div>`
  }

  // Total por fornecedor (contratos não cancelados; pago/a pagar pela situação dos produtos)
  function porFornecedor(lista){
    const m = new Map()
    lista.filter(c=>c.status!=='cancelado').forEach(c=>{
      const k = c.fornecedor?.nome || '(fornecedor não visível)'
      const f = m.get(k) || { nome:k, ctrs:new Set(), contratado:0, pago:0, apagar:0, nPagos:0, nProd:0 }
      if(!f.ctrs.has(c.id)){ f.ctrs.add(c.id); f.contratado += Number(c.valor_total_brl||0) }
      f.pago += somaP(c._prods,'pago'); f.apagar += somaP(c._prods,'a_pagar')
      f.nPagos += c._prods.filter(p=>p._est==='pago').length; f.nProd += c._prods.length
      m.set(k, f)
    })
    return [...m.values()].map(f=>Object.assign(f, { nCtr: f.ctrs.size, saldo: cent(f.contratado - f.pago) }))
      .sort((x,y)=>y.contratado-x.contratado || x.nome.localeCompare(y.nome,'pt-BR'))
  }
  function blocoFornecedores(lista, titulo){
    const fs = porFornecedor(lista)
    if(!fs.length) return `<div class="rep-secao"><div class="rep-secao-titulo">${esc(titulo)}</div>${oVazio('Nenhum contrato.')}</div>`
    const t = k => fs.reduce((x,f)=>x+f[k],0)
    return `<div class="rep-secao"><div class="rep-secao-titulo">${esc(titulo)} (${fs.length})</div>
      <table class="rep-tbl"><thead><tr><th>Fornecedor</th><th style="text-align:center">Contratos</th><th style="text-align:right">Contratado R$</th>
        <th style="text-align:right">Pago R$</th><th style="text-align:right">A pagar R$</th><th style="text-align:right">Saldo R$</th><th style="text-align:center">Produtos pagos</th></tr></thead>
      <tbody>${fs.map(f=>`<tr><td>${esc(f.nome)}</td><td class="mono" style="text-align:center">${f.nCtr}</td><td ${R}>${fmtBRL(f.contratado)}</td>
        <td ${R}>${fmtBRL(f.pago)}</td><td ${R}>${f.apagar ? fmtBRL(f.apagar) : traco}</td><td class="mono" style="text-align:right${f.saldo<0?';color:var(--erro)':''}">${fmtBRL(f.saldo)}</td>
        <td class="mono" style="text-align:center">${f.nPagos} / ${f.nProd}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td><strong>TOTAL</strong></td><td class="mono" style="text-align:center">${t('nCtr')}</td><td ${R}>${fmtBRL(t('contratado'))}</td><td ${R}>${fmtBRL(t('pago'))}</td>
        <td ${R}>${fmtBRL(t('apagar'))}</td><td ${R}>${fmtBRL(t('saldo'))}</td><td class="mono" style="text-align:center">${t('nPagos')} / ${t('nProd')}</td></tr></tfoot></table>
      <p style="font-size:10px;color:var(--cinza-500)">Contratos não cancelados. Pago e a pagar pela situação dos produtos (aprovado ou entrega parcial = a pagar); saldo = contratado − pago.</p></div>`
  }

  function blocoTarefas(a){
    const l = a._tarefas;
    return `<div class="rep-secao"><div class="rep-secao-titulo">Tarefas${ver('tarefas_abertas')?' a fazer':''} (${l.length})</div>
      ${!l.length ? oVazio('Nenhuma tarefa'+(ver('tarefas_abertas')?' a fazer':'')+' vinculada.') : `
      <table class="rep-tbl"><thead><tr><th>Código</th><th>Tarefa</th><th>TDR</th><th>Responsável</th><th>Prazo</th><th>Situação</th></tr></thead>
      <tbody>${l.map(t=>{
        const resp = (t.participantes||[]).filter(p=>p.papel==='responsavel').map(p=>p.usuario?.nome_completo).filter(Boolean);
        return `<tr><td class="mono">${esc(t.codigo||'—')}</td><td>${esc(t.titulo||'—')}</td>
          <td class="mono">${esc(t._tdrs.map(x=>x.numero).join(', ') || '—')}</td>
          <td>${esc(resp.join(', ')||'—')}</td>
          <td class="mono"${t._atrasada?' style="color:var(--erro);font-weight:700"':''}>${t.dt_prazo?fmtDt(String(t.dt_prazo).slice(0,10)):'—'}${t._atrasada?' · atrasada':''}</td>
          <td>${a5Selo(A5_TK_ST, t.status)}</td></tr>`;
      }).join('')}</tbody></table>`}</div>`;
  }

  const fichas = ativs.map((a, i)=>{
    const resp = a._resps.filter(r=>r.papel==='responsavel'), subs = a._resps.filter(r=>r.papel==='substituto');
    return `<div class="a5-atv"${ver('pagina') && (i>0 || ver('resumo') && ativs.length>1) ? ' style="break-before:page"' : ''}>
      <div class="rep-secao">
        <div class="rep-secao-titulo">${esc(a.codigo)} · ${esc(a.nome_pt||'')}</div>
        <div style="font-size:11px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:2px 0 6px">
          <span class="rep-badge rb-verde">${esc(a.resultado?.codigo||'R?')}</span>${a.resultado?.nome_pt?`<span>${esc(a.resultado.nome_pt)}</span>`:''}
          <span>· Fase</span>${a5Selo(A5_FASE, a.fase)}<span>· Saldo</span>${seloSaldo(a._sa.status_saldo)}
        </div>
        ${ver('resp') ? `<div style="font-size:11px;margin-bottom:6px"><strong>Responsável:</strong> ${esc(nomes(resp)||'não definido')}
          &nbsp;·&nbsp; <strong>Substituto:</strong> ${esc(nomes(subs)||'não definido')}</div>` : ''}
      </div>
      ${ver('valores') ? blocoValores(a) : ''}
      ${ver('tdrs') ? blocoTdrs(a) + blocoSemTdr(a) : ''}
      ${ver('produtos') ? blocoProdutos(a) : ''}
      ${ver('fornecedores') ? blocoFornecedores(a._prodCtrs, 'Total por fornecedor') : ''}
      ${ver('matriz') ? blocoMatriz(a) : ''}
      ${ver('tarefas') ? blocoTarefas(a) : ''}
    </div>`;
  }).join('');

  // ── quadro-resumo ──
  const tot = k => ativs.reduce((s,a)=>s+Number(a._sa[k]||0),0);
  const nCtr = a => a._tdrs.reduce((s,t)=>s+t._ctrs.length,0) + a._semTdr.length;
  const nAbertas = a => a._tarefasTodas.filter(t=>A5_TK_ABERTAS.includes(t.status)).length;
  const resumo = ver('resumo') && ativs.length>1 ? `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento vigente</div><div class="rep-stat-val">${usd2(tot('orcamento_usd'))}</div><div class="rep-stat-sub">${ativs.length} atividades · ${aproxBRL(tot('orcamento_usd'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Comprometido</div><div class="rep-stat-val">${usd2(tot('comprometido_usd'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pago</div><div class="rep-stat-val" style="color:var(--sucesso)">${usd2(tot('pago_usd'))}</div><div class="rep-stat-sub">${fmtBRL(ativs.reduce((s,a)=>s+a._ef.pago,0))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo livre</div><div class="rep-stat-val"${tot('saldo_livre_usd')<0?' style="color:var(--erro)"':''}>${usd2(tot('saldo_livre_usd'))}</div><div class="rep-stat-sub">${aproxBRL(tot('saldo_livre_usd'))}</div></div>
  </div>
  <div class="rep-secao"><div class="rep-secao-titulo">Resumo por atividade</div>
    <table class="rep-tbl"><thead><tr><th>Código</th><th>Atividade</th><th>Fase</th>
      <th style="text-align:right">Orçamento US$</th><th style="text-align:right">Comprometido US$</th><th style="text-align:right">Pago US$</th>
      <th style="text-align:right">Saldo livre US$</th><th style="text-align:center">TDRs</th><th style="text-align:center">Contratos</th><th style="text-align:center">Tarefas a fazer</th></tr></thead>
    <tbody>${ativs.map(a=>{ const s = Number(a._sa.saldo_livre_usd||0); return `<tr>
      <td class="mono">${esc(a.codigo)}</td><td>${esc(a.nome_pt||'')}</td><td>${a5Selo(A5_FASE, a.fase)}</td>
      <td ${R}>${usd2(a._sa.orcamento_usd ?? a.orcamento_usd)}</td><td ${R}>${usd2(a._sa.comprometido_usd)}</td><td ${R}>${usd2(a._sa.pago_usd)}</td>
      <td class="mono" style="text-align:right${s<0?';color:var(--erro);font-weight:700':''}">${usd2(s)}</td>
      <td class="mono" style="text-align:center">${a._tdrs.length}</td><td class="mono" style="text-align:center">${nCtr(a)}</td>
      <td class="mono" style="text-align:center">${nAbertas(a)}</td></tr>`; }).join('')}</tbody>
    <tfoot><tr><td colspan="3"><strong>TOTAL</strong></td><td ${R}>${usd2(tot('orcamento_usd'))}</td><td ${R}>${usd2(tot('comprometido_usd'))}</td>
      <td ${R}>${usd2(tot('pago_usd'))}</td><td ${R}>${usd2(tot('saldo_livre_usd'))}</td>
      <td class="mono" style="text-align:center">${ativs.reduce((s,a)=>s+a._tdrs.length,0)}</td><td class="mono" style="text-align:center">${ativs.reduce((s,a)=>s+nCtr(a),0)}</td>
      <td class="mono" style="text-align:center">${ativs.reduce((s,a)=>s+nAbertas(a),0)}</td></tr></tfoot></table>
  </div>
  ${ver('fornecedores') ? blocoFornecedores(ativs.flatMap(a=>a._prodCtrs), 'Total por fornecedor — todas as atividades do relatório') : ''}` : '';

  // ── dados planos para planilha/CSV (números como número) ──
  const n2 = v => v==null || v==='' ? '' : cent(v);
  const abas = [['Atividades',
    ['Código','Atividade','Resultado','Fase','Responsável','Substituto','Orçamento vigente US$','Orçamento original US$','Comprometido US$',
     'Contrato acima do TDR US$','Pago US$','A pagar US$','Liberado US$','Saldo livre US$','Situação do saldo','Pago R$','A pagar R$',
     'Saldo livre ≈ R$ (PTAX)','TDRs','Contratos','Indicadores da Matriz','Tarefas a fazer'],
    ativs.map(a=>{ const sa = a._sa; return [a.codigo, a.nome_pt||'', a.resultado?.codigo||'', a5Rot(A5_FASE,a.fase),
      nomes(a._resps.filter(r=>r.papel==='responsavel')), nomes(a._resps.filter(r=>r.papel==='substituto')),
      n2(a.orcamento_usd), n2(a.orcamento_original_usd), n2(sa.comprometido_usd), n2(sa.excedente_contrato_usd), n2(sa.pago_usd), n2(sa.a_pagar_usd),
      n2(sa.liberado_usd), n2(sa.saldo_livre_usd), (SAL_ST_REL[sa.status_saldo]||[sa.status_saldo||''])[0], n2(a._ef.pago), n2(a._ef.apagar),
      ptax ? n2(Number(sa.saldo_livre_usd||0)*ptax) : '', a._tdrs.length, nCtr(a), a._mz.length, nAbertas(a)]; })]];
  if(ver('tdrs')) abas.push(['TDRs',
    ['Atividade','TDR','Tipo','Situação','Execução direta','Rodada de licitação','Valor R$','Valor US$','Contratado R$','Nº contratos',
     'Pago R$','Pago US$','Pago US$ estimado','Saldo do TDR R$','Objeto'],
    ativs.flatMap(a=>a._tdrs.map(t=>[a.codigo, t.numero||'', t.tipo||'', a5Rot(A5_TDR_ST,t.status), t.execucao_direta?'Sim':'Não',
      t._rod ? `${t._rod.rodada}ª · ${A5_LIC[t._rod.situacao]||t._rod.situacao||''}` : '', n2(t.valor_brl), n2(t.valor_usd), n2(t._contratado),
      t._nCtrValidos, n2(t._pago), n2(t._pagoUsd), t._est?'Sim':'Não', t.status==='cancelado' ? '' : n2(t._saldo), t.objeto_pt||'']))]);
  if(ver('tdrs') && ver('contratos')) abas.push(['Contratos',
    ['Atividade','TDR','Contrato','Fornecedor','Situação','Início','Fim','Valor total R$','Pago R$','Pago US$','Pago US$ estimado','A pagar R$','Saldo R$'],
    ativs.flatMap(a=>[...a._tdrs.flatMap(t=>t._ctrs.map(c=>[a.codigo, t.numero||'', c])), ...a._semTdr.map(c=>[a.codigo, '(sem TDR)', c])]
      .map(([cod, tdr, c])=>[cod, tdr, c.numero||'', c.fornecedor?.nome||'', a5Rot(A5_CTR_ST,c.status), c.dt_inicio?fmtDt(c.dt_inicio):'', c.dt_fim?fmtDt(c.dt_fim):'',
        n2(c.valor_total_brl), n2(c._ef.pago), n2(c._ef.pagoUsd), c._ef.est?'Sim':'Não', n2(c._ef.apagar), n2(c._saldo)]))]);
  if(ver('produtos')) abas.push(['Produtos',
    ['Atividade','TDR','Contrato','Fornecedor','Situação do contrato','Nº','Produto','Vencimento','Situação do produto','Valor R$','Pago R$','A pagar R$','Pago em'],
    ativs.flatMap(a=>a._prodCtrs.flatMap(c=>c._prodsVis.map(p=>[a.codigo, c._tdrNum||'(sem TDR)', c.numero||'', c.fornecedor?.nome||'', a5Rot(A5_CTR_ST,c.status),
      p.numero_produto ?? '', p.descricao||'', p.dt_vencimento ? fmtDt(p.dt_vencimento) : '', a5Rot(A5_PROD_ST,p.situacao), n2(p._val),
      p._est==='pago' ? n2(p._val) : '', p._est==='a_pagar' ? n2(p._val) : '', p._est==='pago' ? (p._pagoEm ? fmtDt(p._pagoEm) : 'sem lançamento ligado') : ''])))]);
  if(ver('fornecedores')) {
    const linhaF = f => [f.nome, f.nCtr, n2(f.contratado), n2(f.pago), n2(f.apagar), n2(f.saldo), f.nPagos, f.nProd]
    const cabF = ['Fornecedor','Contratos','Contratado R$','Pago R$','A pagar R$','Saldo R$','Produtos pagos','Produtos']
    abas.push(['Fornecedores (total)', cabF, porFornecedor(ativs.flatMap(a=>a._prodCtrs)).map(linhaF)]);
    abas.push(['Fornecedores por atividade', ['Atividade', ...cabF], ativs.flatMap(a=>porFornecedor(a._prodCtrs).map(f=>[a.codigo, ...linhaF(f)]))]);
  }
  if(ver('matriz')) abas.push(['Matriz',
    ['Atividade','Código','Indicador','Meta','Unidade','Confirmado','Aguardando confirmação','% confirmado','Situação'],
    ativs.flatMap(a=>a._mz.map(i=>[a.codigo, i._cod, i.indicador||'', i._meta>0?i._meta:'', i.unidade||'', n2(i._conf), n2(i._pend),
      i._real==null ? '' : cent(i._real), MZ_SIT[i._sit].rot]))]);
  if(ver('tarefas')) abas.push(['Tarefas',
    ['Atividade','Código','Tarefa','TDRs','Responsável','Prazo','Situação','Atrasada'],
    ativs.flatMap(a=>a._tarefas.map(t=>[a.codigo, t.codigo||'', t.titulo||'', t._tdrs.map(x=>x.numero).join(', '),
      (t.participantes||[]).filter(p=>p.papel==='responsavel').map(p=>p.usuario?.nome_completo).filter(Boolean).join(', '),
      t.dt_prazo?fmtDt(String(t.dt_prazo).slice(0,10)):'', a5Rot(A5_TK_ST,t.status), t._atrasada?'Sim':'Não']))]);
  _a5 = { abas };

  return resumo + fichas + `
  <p style="font-size:10px;color:var(--cinza-500);margin-top:8px">Orçamento, comprometido, pago e saldo livre em US$ = saldo oficial (vw_saldo_atividade), o mesmo da Visão Geral;
  comprometido = valor planejado dos TDRs + contrato acima do TDR. Valores em R$ dos TDRs, contratos e pagamentos vêm do cadastro e dos lançamentos do Financeiro;
  pago em US$ = câmbio UNESCO do pagamento (≈ quando estimado). Saldo do TDR = valor do TDR − contratos não cancelados (na execução direta, − lançamentos);
  negativo = contrato acima do TDR. Saldo do contrato = valor total − pago.${ptax ? ` "≈ R$" = conversão pela PTAX de ${fmtDt(cot.data_cotacao)} (R$ ${Number(ptax).toLocaleString('pt-BR',{minimumFractionDigits:4})}).` : ''}
  Só entra o que o seu perfil tem acesso para ver.</p>`;
}

// Planilha (uma aba por bloco) ou CSV (aba Atividades) do A5
function a5Exportar(fmt){ return exportarAbas(_a5.abas, 'A5_Ficha_completa_da_atividade', fmt); }
// Planilha (uma aba por bloco) ou CSV (1ª aba) a partir de dados planos: abas = [[nome, cabeçalho, linhas]]
async function exportarAbas(abas, prefixo, fmt){
  const nome = `${prefixo}_${new Date().toISOString().slice(0,10)}`;
  if(fmt==='csv'){
    const [, cab, lin] = abas[0];
    const cel = v => '"' + String(v ?? '').replace(/"/g,'""') + '"';
    const num = v => typeof v==='number' ? String(v).replace('.',',') : v;
    _download('﻿' + [cab, ...lin].map(l=>l.map(v=>cel(num(v))).join(';')).join('\r\n'), nome + '.csv', 'text/csv;charset=utf-8;');
    return;
  }
  try { await dimaLib('xlsx'); } catch (e) { toast(e.message, 'error'); return; }
  const wb = XLSX.utils.book_new();
  abas.forEach(([aba, cab, lin])=>{
    const ws = XLSX.utils.aoa_to_sheet([cab, ...lin]);
    ws['!cols'] = cab.map((c, i)=>({ wch: Math.min(60, Math.max(10, String(c).length + 2, ...lin.slice(0,300).map(l=>String(l[i] ?? '').length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, aba);
  });
  XLSX.writeFile(wb, nome + '.xlsx');
}

// ══════════════════════════════════════════════════════════════
// MATRIZ — base comum de M1/M2/M4 (mesma régua de pages/matriz.html)
// Progresso por vw_matriz_progresso.id (= matriz_itens.id). Código = produto·posição
// (pela ordem dentro do produto). Situação: Atingida · Em andamento · Sem registro ·
// Qualitativa — sem "em risco" (não há prazo por indicador).
// ══════════════════════════════════════════════════════════════
const MZ_SIT = {
  ating:{ rot:'Atingida',     cls:'rb-verde' },
  and:  { rot:'Em andamento', cls:'rb-azul'  },
  sem:  { rot:'Sem registro', cls:'rb-cinza' },
  qual: { rot:'Qualitativa',  cls:'rb-teal'  },
};
// semFiltro: todos os indicadores (A5 usa o resultado para filtrar atividades, não indicadores)
async function matrizBase(semFiltro){
  const resFil = semFiltro ? null : filVal('fil-resultado');
  const odsFil = semFiltro ? null : filVal('fil-ods');
  const [{data:itens, error:e1},{data:prog, error:e2}] = await Promise.all([
    db.from('matriz_itens').select('*').eq('ativo',true).order('ordem'),
    db.from('vw_matriz_progresso').select('*'),
  ]);
  if(e1) throw e1; if(e2) throw e2;
  const progs = prog||[];
  const pos = {};
  let rows = (itens||[]).map(i=>{
    pos[i.produto_codigo] = (pos[i.produto_codigo]||0) + 1;
    const p = progs.find(x=>x.id===i.id) || {};
    const meta = parseFloat(i.meta_numerica||0);
    const conf = parseFloat(p.realizado_confirmado||0);
    const pend = parseFloat(p.realizado_pendente||0);
    const real = meta>0 ? conf/meta*100 : null;        // % real (pode passar de 100)
    const sit  = !meta ? 'qual' : real>=100 ? 'ating' : (conf>0||pend>0) ? 'and' : 'sem';
    return { ...i, _cod:(i.produto_codigo||'?')+'·'+pos[i.produto_codigo], _meta:meta, _conf:conf, _pend:pend, _real:real, _sit:sit };
  });
  if(resFil) rows = rows.filter(i=>String(i.resultado)===resFil);
  if(odsFil) rows = rows.filter(i=>(i.ods||[]).some(x=>String(parseInt(x,10))===String(parseInt(odsFil,10))));
  return rows;
}
const mzNum  = (v,u) => Number(v||0).toLocaleString('pt-BR') + (u?' '+esc(u):'');
const mzPct  = v => v==null ? '—' : fmtPct1(v);
const mzSelo = s => `<span class="rep-badge ${MZ_SIT[s].cls}">${MZ_SIT[s].rot}</span>`;
const mzBarra = i => i._meta>0
  ? `<div class="rep-barra"><div class="rep-barra-fill${i._sit==='ating'?'':' and'}" style="width:${Math.min(100,i._real).toFixed(0)}%"></div></div>`
  : '<span style="font-size:10px;color:var(--cinza-400)">Qualitativa</span>';

// ══════════════════════════════════════════════════════════════
// M1 — PROGRESSO DOS INDICADORES
// ══════════════════════════════════════════════════════════════
async function relM1(){
  const rows = await matrizBase();
  const comMeta = rows.filter(r=>r._meta>0);
  const mediaGeral = comMeta.length ? Math.round(comMeta.reduce((s,i)=>s+Math.min(100,i._real),0)/comMeta.length) : 0;
  const atingidos = comMeta.filter(i=>i._sit==='ating').length;
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Indicadores</div><div class="rep-stat-val">${rows.length}</div><div class="rep-stat-sub">${comMeta.length} com meta numérica</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Metas atingidas</div><div class="rep-stat-val">${atingidos} de ${comMeta.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Progresso médio</div><div class="rep-stat-val">${mediaGeral}%</div><div class="rep-stat-sub">teto de 100% por indicador</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Progresso por indicador</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Indicador</th><th>Res.</th><th>Unidade</th>
        <th style="text-align:right">Meta</th>
        <th style="text-align:right">Confirmado</th>
        <th style="text-align:right">%</th>
        <th style="min-width:90px">Avanço</th>
        <th>Situação</th>
      </tr></thead>
      <tbody>
      ${rows.map(i=>`<tr>
          <td class="mono">${esc(i._cod)}</td>
          <td>${esc(i.indicador||'—')}</td>
          <td><span class="rep-badge rb-verde">R${esc(i.resultado||'?')}</span></td>
          <td style="font-size:10px">${esc(i.unidade||'—')}</td>
          <td class="mono" style="text-align:right">${i._meta>0?mzNum(i._meta):'—'}</td>
          <td class="mono" style="text-align:right">${i._meta>0?mzNum(i._conf):'—'}</td>
          <td class="mono" style="text-align:right">${mzPct(i._real)}</td>
          <td>${mzBarra(i)}</td>
          <td>${mzSelo(i._sit)}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// M2 — CONTRIBUIÇÃO DE PRODUTOS
// ══════════════════════════════════════════════════════════════
async function relM2(){
  const [rows, {data:ctb, error:eC}] = await Promise.all([
    matrizBase(),
    // contribuições pela view aberta (só nº, data, situação e tipo da entrega — nunca o contrato)
    db.from('vw_matriz_contribuicoes').select('matriz_item_id,valor,unidade,status,observacao,entrega_numero,entrega_dt,entrega_situacao,entrega_tipo_documento,criado_em').order('criado_em',{ascending:true}),
  ]);
  if(eC) throw eC;
  const CTB_ST = { confirmado:'confirmada', pendente:'pendente', rejeitado:'rejeitada' };
  const porItem = {};
  (ctb||[]).forEach(c=>{ (porItem[c.matriz_item_id] ||= []).push(c); });
  const txtCtb = (c, uInd) => {
    const ent = 'Entrega ' + (c.entrega_numero ?? '—') + (c.entrega_dt ? ' de ' + fmtDt(c.entrega_dt) : '')
      + (c.entrega_tipo_documento ? ' (' + c.entrega_tipo_documento + ')' : '');
    const u = c.unidade || uInd || '';
    const pend = c.status === 'pendente' && c.entrega_situacao !== 'aprovada' ? ', entrega ainda não aprovada' : '';
    return `${ent}: ${Number(c.valor||0).toLocaleString('pt-BR')}${u?' '+u:''} — ${CTB_ST[c.status]||rotuloCodigo(c.status)}${pend}`;
  };
  const listaCtb = i => (porItem[i.id]||[]).map(c=>txtCtb(c, i.unidade)).join(' · ');
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Indicadores</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Com contribuição confirmada</div><div class="rep-stat-val">${rows.filter(i=>i._conf>0).length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Com contribuição pendente</div><div class="rep-stat-val">${rows.filter(i=>i._pend>0).length}</div><div class="rep-stat-sub">${(ctb||[]).length} contribuição(ões) registrada(s)</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Contribuição de produtos por indicador</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Indicador</th><th>Res.</th><th>Unidade</th>
        <th style="text-align:right">Meta</th>
        <th style="text-align:right">Confirmado</th>
        <th style="text-align:right">Pendente</th>
        <th style="text-align:right">% conf.</th>
        <th>Situação</th>
      </tr></thead>
      ${rows.map(i=>`<tbody class="rep-grupo"><tr class="rep-mae">
          <td class="mono">${esc(i._cod)}</td>
          <td>${esc(i.indicador||'—')}</td>
          <td><span class="rep-badge rb-verde">R${esc(i.resultado||'?')}</span></td>
          <td style="font-size:10px">${esc(i.unidade||'—')}</td>
          <td class="mono" style="text-align:right">${i._meta>0?mzNum(i._meta):'—'}</td>
          <td class="mono" style="text-align:right;color:var(--sucesso)">${i._conf>0?mzNum(i._conf):'—'}</td>
          <td class="mono" style="text-align:right;color:var(--aviso)">${i._pend>0?mzNum(i._pend):'—'}</td>
          <td class="mono" style="text-align:right">${mzPct(i._real)}</td>
          <td>${mzSelo(i._sit)}</td>
        </tr>${linhaDet(9,'Entregas que contribuíram',listaCtb(i)||'Nenhuma contribuição registrada.')}</tbody>`).join('')}
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Cada entrega de produto que informou um valor para o indicador. Confirmado e pendente = soma das contribuições confirmadas e pendentes. A entrega aparece só pelo número, data, situação e tipo de documento.</div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// M4 — INDICADORES ABAIXO DA META (todos com meta ainda não atingida,
// do mais distante ao mais próximo; mesma situação da Matriz, sem vermelho)
// ══════════════════════════════════════════════════════════════
async function relM4(){
  const rows = await matrizBase();
  const comMeta = rows.filter(r=>r._meta>0);
  const abaixo = comMeta.filter(i=>i._sit!=='ating').sort((a,b)=>a._real-b._real || String(a._cod).localeCompare(String(b._cod),'pt-BR',{numeric:true}));
  const semReg = abaixo.filter(i=>i._sit==='sem').length;
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Indicadores com meta</div><div class="rep-stat-val">${comMeta.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Abaixo da meta</div><div class="rep-stat-val">${abaixo.length}</div><div class="rep-stat-sub">${comMeta.length-abaixo.length} atingida(s)</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sem registro</div><div class="rep-stat-val">${semReg}</div><div class="rep-stat-sub">${abaixo.length-semReg} em andamento</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Indicadores abaixo da meta · do mais distante ao mais próximo</div>
    ${abaixo.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Todos os indicadores com meta já a atingiram.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Código</th><th>Indicador</th><th>Res.</th><th>Unidade</th>
        <th style="text-align:right">Meta</th>
        <th style="text-align:right">Confirmado</th>
        <th style="text-align:right">Falta</th>
        <th style="text-align:right">%</th>
        <th style="min-width:90px">Avanço</th>
        <th>Situação</th>
      </tr></thead>
      <tbody>
      ${abaixo.map(i=>`<tr>
          <td class="mono">${esc(i._cod)}</td>
          <td>${esc(i.indicador||'—')}</td>
          <td><span class="rep-badge rb-verde">R${esc(i.resultado||'?')}</span></td>
          <td style="font-size:10px">${esc(i.unidade||'—')}</td>
          <td class="mono" style="text-align:right">${mzNum(i._meta)}</td>
          <td class="mono" style="text-align:right">${mzNum(i._conf)}</td>
          <td class="mono" style="text-align:right">${mzNum(Math.max(0,i._meta-i._conf))}</td>
          <td class="mono" style="text-align:right">${mzPct(i._real)}</td>
          <td>${mzBarra(i)}</td>
          <td>${mzSelo(i._sit)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// G1–G3 — GÊNERO E CONFERÊNCIA DA COORDENAÇÃO (migração 20261130_produto_conferencia_c)
// Dados de fn_rel_conferencias: uma linha por entrega em conferência ou aprovada, com a conferência vigente
// de Matriz e de gênero. Pessoas por sexo são só totais (ninguém identificado).
// ══════════════════════════════════════════════════════════════
const G_MARC = [['Não se aplica','rb-cinza'],['Limitado','rb-azul'],['Significativo','rb-ouro'],['Principal','rb-verde']];
const gMarcSelo = m => m==null ? '<span class="rep-badge rb-cinza">—</span>'
  : `<span class="rep-badge ${G_MARC[m][1]}">${m} · ${G_MARC[m][0]}</span>`;
const gN = v => v==null ? '—' : Number(v).toLocaleString('pt-BR');
const gPct = (a,b) => b>0 ? fmtPct1(a/b*100) : '—';
const gTot = g => g && g.mulheres!=null ? (g.mulheres||0)+(g.homens||0)+(g.outro||0)+(g.nao_informado||0) : null;
const G_IA = {aceita:'aceita', alterada:'alterada', descartada:'descartada', sem_ia:'sem IA'};

async function confDados(){
  const ini = filVal('fil-dt-ini')||null, fim = filVal('fil-dt-fim')||null;
  const { data, error } = await db.rpc('fn_rel_conferencias', { p_ini: ini, p_fim: fim });
  if(error) throw error;
  let rows = data||[];
  const ativ = filVal('fil-atividade'), res = filVal('fil-resultado');
  if(ativ) rows = rows.filter(r=>r.atividade_id===ativ);
  if(res) rows = rows.filter(r=>resNum(r.resultado)===res);
  return rows;
}
const gProduto = r => `<span class="mono">${esc(r.contrato_numero||'—')}</span> · prod. ${esc(r.numero_produto??'—')}`;

async function relG1(){
  let rows = await confDados();
  const total = rows.length;
  let conf = rows.filter(r=>r.genero);
  const marcFil = filVal('fil-marcador');
  if(marcFil!=='' && marcFil!=null) conf = conf.filter(r=>String(r.genero.marcador)===marcFil);
  const dist = [0,1,2,3].map(m=>conf.filter(r=>r.genero.marcador===m).length);
  const comPes = conf.filter(r=>gTot(r.genero)!=null);
  const S = k => comPes.reduce((s,r)=>s+(r.genero[k]||0),0);
  const pM=S('mulheres'), pH=S('homens'), pO=S('outro'), pN=S('nao_informado'), pT=pM+pH+pO+pN;
  const relevantes = dist[2]+dist[3];
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Produtos com gênero conferido</div><div class="rep-stat-val">${conf.length}</div><div class="rep-stat-sub">de ${total} entrega${total!==1?'s':''} aprovada${total!==1?'s':''} ou em conferência</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Marcador 2 ou 3</div><div class="rep-stat-val">${relevantes}</div><div class="rep-stat-sub">${gPct(relevantes,conf.length)} dos conferidos</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pessoas alcançadas</div><div class="rep-stat-val">${gN(pT)}</div><div class="rep-stat-sub">em ${comPes.length} produto${comPes.length!==1?'s':''} com contagem por sexo</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Mulheres</div><div class="rep-stat-val">${gPct(pM, pM+pH+pO)}</div><div class="rep-stat-sub">das pessoas com sexo informado</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Distribuição pelo marcador de gênero</div>
    <table class="rep-tbl">
      <thead><tr><th>Marcador</th><th>O que significa</th><th class="c-min" style="text-align:right">Produtos</th><th class="c-min" style="text-align:right">%</th><th style="min-width:90px">Proporção</th></tr></thead>
      <tbody>${[0,1,2,3].map(m=>`<tr>
        <td>${gMarcSelo(m)}</td>
        <td>${['O produto não trata de igualdade de gênero.','Considera gênero de forma pontual.','Igualdade de gênero é um objetivo importante, mas não o principal.','Igualdade de gênero é o objetivo do produto.'][m]}</td>
        <td class="mono" style="text-align:right">${dist[m]}</td>
        <td class="mono" style="text-align:right">${gPct(dist[m],conf.length)}</td>
        <td><div class="rep-barra"><div class="rep-barra-fill" style="width:${conf.length?(dist[m]/conf.length*100).toFixed(0):0}%"></div></div></td>
      </tr>`).join('')}</tbody>
    </table>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pessoas alcançadas por sexo</div>
    <table class="rep-tbl">
      <thead><tr><th class="c-min" style="text-align:right">Mulheres</th><th class="c-min" style="text-align:right">Homens</th><th class="c-min" style="text-align:right">Outro</th><th class="c-min" style="text-align:right">Não informado</th><th class="c-min" style="text-align:right">Total</th><th class="c-min" style="text-align:right">% mulheres</th></tr></thead>
      <tbody><tr>
        <td class="mono" style="text-align:right">${gN(pM)}</td><td class="mono" style="text-align:right">${gN(pH)}</td>
        <td class="mono" style="text-align:right">${gN(pO)}</td><td class="mono" style="text-align:right">${gN(pN)}</td>
        <td class="mono" style="text-align:right">${gN(pT)}</td><td class="mono" style="text-align:right">${gPct(pM, pM+pH+pO)}</td>
      </tr></tbody>
    </table>
    <div class="rep-sm" style="color:var(--cinza-500);margin-top:6px">% de mulheres calculado sobre quem tem o sexo informado. Os números vêm da conferência de gênero de cada produto (contagem escrita no documento ou lista com coluna de sexo).</div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Produtos conferidos</div>
    ${conf.length ? `<table class="rep-tbl">
      <thead><tr><th>Contrato · produto</th><th>Atividade</th><th>Marcador</th>
        <th class="c-min" style="text-align:right">Mulh.</th><th class="c-min" style="text-align:right">Hom.</th><th class="c-min" style="text-align:right">Outro</th><th class="c-min" style="text-align:right">Não inf.</th><th class="c-min" style="text-align:right">Total</th>
        <th>Conferido por</th></tr></thead>
      ${conf.map(r=>{ const g=r.genero; return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${gProduto(r)}</td>
        <td class="mono">${esc(r.atividade_codigo||'—')}</td>
        <td>${gMarcSelo(g.marcador)}</td>
        <td class="mono" style="text-align:right">${gN(g.mulheres)}</td><td class="mono" style="text-align:right">${gN(g.homens)}</td>
        <td class="mono" style="text-align:right">${gN(g.outro)}</td><td class="mono" style="text-align:right">${gN(g.nao_informado)}</td>
        <td class="mono" style="text-align:right">${gN(gTot(g))}</td>
        <td>${esc(g.por||'—')}<span class="rep-sub">${fmtData(g.em)}${g.retroativa?' · retroativa':''}</span></td>
      </tr>${linhaDet(9,'Produto',r.descricao)}${linhaDet(9,'Justificativa',g.justificativa)}</tbody>`; }).join('')}
    </table>` : '<div class="rep-sm" style="color:var(--cinza-500)">Nenhum produto com a conferência de gênero nesta seleção.</div>'}
  </div>`;
}

async function relG2(){
  const [rows, itens] = await Promise.all([confDados(), matrizBase()]);
  const pes = itens.filter(i=>String(i.unidade||'').toLowerCase()==='pessoas');
  const aprov = rows.filter(r=>r.situacao==='aprovada');
  const linhas = pes.map(i=>{
    const o = { conf:0, m:0, h:0, o:0, n:0, sem:0, prods:0, rb:0, rp:0, rd:0, ra:0, ri:0, rn:0, semR:0 };
    aprov.forEach(r=>{
      (r.indicadores||[]).filter(c=>c.matriz_item_id===i.id).forEach(c=>{
        const v = Number(c.valor||0); o.conf += v; o.prods++;
        const g = r.genero, t = gTot(g);
        // a contagem por sexo só vale para o indicador quando soma o mesmo número de pessoas
        if(t!=null && t===v){ o.m+=g.mulheres||0; o.h+=g.homens||0; o.o+=g.outro||0; o.n+=g.nao_informado||0; }
        else o.sem += v;
        // cor ou raça: mesma regra (só entra quando soma o mesmo número de pessoas)
        const rc = g && g.raca, tr = rc ? ['branca','preta','parda','amarela','indigena','nao_informado'].reduce((s,k)=>s+(Number(rc[k])||0),0) : null;
        if(tr!=null && tr===v){ o.rb+=rc.branca||0; o.rp+=rc.preta||0; o.rd+=rc.parda||0; o.ra+=rc.amarela||0; o.ri+=rc.indigena||0; o.rn+=rc.nao_informado||0; }
        else o.semR += v;
      });
    });
    return { i, ods18:(i.ods||[]).map(String).includes('18'), ...o };
  });
  const T = k => linhas.reduce((s,l)=>s+l[k],0);
  const tConf=T('conf'), tSem=T('sem'), tM=T('m'), tH=T('h'), tO=T('o');
  const tSemR=T('semR'), tNeg=T('rp')+T('rd'), tRInf=T('rb')+T('rp')+T('rd')+T('ra')+T('ri');
  const l18=linhas.filter(l=>l.ods18), semR18=l18.reduce((s,l)=>s+l.semR,0);
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Indicadores de pessoas</div><div class="rep-stat-val">${pes.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Pessoas confirmadas</div><div class="rep-stat-val">${gN(tConf)}</div><div class="rep-stat-sub">entregas aprovadas</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Com contagem por sexo</div><div class="rep-stat-val">${gPct(tConf-tSem,tConf)}</div><div class="rep-stat-sub">${gN(tSem)} sem desagregação</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Mulheres</div><div class="rep-stat-val">${gPct(tM,tM+tH+tO)}</div><div class="rep-stat-sub">das pessoas com sexo informado</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pessoas por sexo em cada indicador</div>
    ${pes.length ? `<table class="rep-tbl">
      <thead><tr><th>Código</th><th>Indicador</th><th>Res.</th>
        <th class="c-min" style="text-align:right">Meta</th><th class="c-min" style="text-align:right">Confirmado</th>
        <th class="c-min" style="text-align:right">Mulh.</th><th class="c-min" style="text-align:right">Hom.</th><th class="c-min" style="text-align:right">Outro</th><th class="c-min" style="text-align:right">Não inf.</th>
        <th class="c-min" style="text-align:right">Sem desagr.</th><th class="c-min" style="text-align:right">% mulheres</th></tr></thead>
      <tbody>${linhas.map(l=>`<tr>
        <td class="mono">${esc(l.i._cod)}</td>
        <td>${esc(l.i.indicador||'—')}<span class="rep-sub">${l.prods} contribuição${l.prods!==1?'ões':''}</span></td>
        <td><span class="rep-badge rb-verde">R${esc(l.i.resultado||'?')}</span></td>
        <td class="mono" style="text-align:right">${l.i._meta>0?gN(l.i._meta):'—'}</td>
        <td class="mono" style="text-align:right">${gN(l.conf)}</td>
        <td class="mono" style="text-align:right">${gN(l.m)}</td><td class="mono" style="text-align:right">${gN(l.h)}</td>
        <td class="mono" style="text-align:right">${gN(l.o)}</td><td class="mono" style="text-align:right">${gN(l.n)}</td>
        <td class="mono" style="text-align:right">${gN(l.sem)}</td>
        <td class="mono" style="text-align:right">${gPct(l.m,l.m+l.h+l.o)}</td>
      </tr>`).join('')}</tbody>
    </table>` : '<div class="rep-sm" style="color:var(--cinza-500)">Nenhum indicador da Matriz com unidade "pessoas" nesta seleção.</div>'}
    <div class="rep-sm" style="color:var(--cinza-500);margin-top:6px">Confirmado = soma das contribuições confirmadas de entregas aprovadas. A contagem por sexo de um produto só entra no indicador quando soma o mesmo número de pessoas; o resto aparece em "Sem desagr.".</div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Pessoas por cor ou raça em cada indicador</div>
    <div class="rep-sm" style="margin-bottom:6px">Com contagem por cor ou raça: <b>${gPct(tConf-tSemR,tConf)}</b> das pessoas confirmadas · pretas e pardas: <b>${gPct(tNeg,tRInf)}</b> das que informaram
      · indicadores ligados ao ODS 18: ${l18.length}${l18.length?(semR18?' — <b>'+gN(semR18)+' pessoa(s) ainda sem a contagem</b>':' — todos com a contagem'):''}.</div>
    ${pes.length ? `<table class="rep-tbl">
      <thead><tr><th>Código</th><th>Indicador</th><th class="c-min">ODS 18</th>
        <th class="c-min" style="text-align:right">Confirmado</th>
        <th class="c-min" style="text-align:right">Branca</th><th class="c-min" style="text-align:right">Preta</th><th class="c-min" style="text-align:right">Parda</th>
        <th class="c-min" style="text-align:right">Amarela</th><th class="c-min" style="text-align:right">Indígena</th><th class="c-min" style="text-align:right">Não inf.</th>
        <th class="c-min" style="text-align:right">Sem desagr.</th><th class="c-min" style="text-align:right">% pretas e pardas</th></tr></thead>
      <tbody>${linhas.map(l=>`<tr>
        <td class="mono">${esc(l.i._cod)}</td>
        <td>${esc(l.i.indicador||'—')}</td>
        <td>${l.ods18?'<span class="rep-badge rb-verde">Sim</span>':'—'}</td>
        <td class="mono" style="text-align:right">${gN(l.conf)}</td>
        <td class="mono" style="text-align:right">${gN(l.rb)}</td><td class="mono" style="text-align:right">${gN(l.rp)}</td><td class="mono" style="text-align:right">${gN(l.rd)}</td>
        <td class="mono" style="text-align:right">${gN(l.ra)}</td><td class="mono" style="text-align:right">${gN(l.ri)}</td><td class="mono" style="text-align:right">${gN(l.rn)}</td>
        <td class="mono" style="text-align:right">${gN(l.semR)}</td>
        <td class="mono" style="text-align:right">${gPct(l.rp+l.rd,l.rb+l.rp+l.rd+l.ra+l.ri)}</td>
      </tr>`).join('')}</tbody>
    </table>` : ''}
    <div class="rep-sm" style="color:var(--cinza-500);margin-top:6px">Cor ou raça autodeclarada, nas categorias do IBGE. A contagem de um produto só entra no indicador quando soma o mesmo número de pessoas; nos indicadores ligados ao ODS 18 ela é obrigatória na conferência de gênero.</div>
  </div>`;
}

async function relG3(){
  const rows = await confDados();
  const hoje = Date.now();
  const emConf = rows.filter(r=>r.situacao==='em_conferencia').map(r=>({ ...r, _dias: r.iniciada_em ? Math.floor((hoje-new Date(r.iniciada_em))/86400000) : null }));
  const aprov = rows.filter(r=>r.situacao==='aprovada');
  const completas = aprov.filter(r=>r.matriz&&r.genero);
  const faltam = aprov.filter(r=>!(r.matriz&&r.genero));
  const parados = emConf.filter(r=>r._dias>7).length;
  const ia = {aceita:0, alterada:0, descartada:0, sem_ia:0};
  const pessoas = {};
  rows.forEach(r=>['matriz','genero'].forEach(p=>{
    const k = r[p]; if(!k) return;
    ia[k.ia_uso||'sem_ia'] = (ia[k.ia_uso||'sem_ia']||0)+1;
    const q = pessoas[k.por] = pessoas[k.por] || {matriz:0, genero:0, retro:0, ia:0};
    q[p]++; if(k.retroativa) q.retro++; if(k.ia_uso==='aceita'||k.ia_uso==='alterada') q.ia++;
  }));
  const parte = (k, nome) => k ? `<span class="rep-badge rb-verde">${nome} ok</span>` : `<span class="rep-badge rb-ouro">${nome} pendente</span>`;
  const totIa = ia.aceita+ia.alterada+ia.descartada+ia.sem_ia;
  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Em conferência</div><div class="rep-stat-val">${emConf.length}</div><div class="rep-stat-sub">${parados} há mais de 7 dias</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovadas com as duas conferências</div><div class="rep-stat-val">${completas.length}</div><div class="rep-stat-sub">de ${aprov.length} aprovadas</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Faltam completar</div><div class="rep-stat-val">${faltam.length}</div><div class="rep-stat-sub">conferência retroativa</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sugestão da IA usada</div><div class="rep-stat-val">${gPct(ia.aceita+ia.alterada, totIa)}</div><div class="rep-stat-sub">${ia.aceita} aceita · ${ia.alterada} alterada · ${ia.descartada} descartada</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Em conferência</div>
    ${emConf.length ? `<table class="rep-tbl">
      <thead><tr><th>Contrato · produto</th><th>Atividade</th><th>Aprovação técnica</th><th class="c-min" style="text-align:right">Dias parado</th><th>Matriz</th><th>Gênero</th></tr></thead>
      ${emConf.sort((a,b)=>(b._dias||0)-(a._dias||0)).map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${gProduto(r)}</td><td class="mono">${esc(r.atividade_codigo||'—')}</td>
        <td class="mono">${fmtData(r.despachado_em)}</td>
        <td class="mono" style="text-align:right">${r._dias==null?'—':r._dias}</td>
        <td>${parte(r.matriz,'Matriz')}</td><td>${parte(r.genero,'Gênero')}</td>
      </tr>${linhaDet(6,'Produto',r.descricao)}</tbody>`).join('')}
    </table>` : '<div class="rep-sm" style="color:var(--cinza-500)">Nenhum produto em conferência.</div>'}
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Conferências por pessoa</div>
    ${Object.keys(pessoas).length ? `<table class="rep-tbl">
      <thead><tr><th>Quem conferiu</th><th class="c-min" style="text-align:right">Matriz</th><th class="c-min" style="text-align:right">Gênero</th><th class="c-min" style="text-align:right">Retroativas</th><th class="c-min" style="text-align:right">Com a IA</th></tr></thead>
      <tbody>${Object.entries(pessoas).sort((a,b)=>a[0].localeCompare(b[0])).map(([n,q])=>`<tr>
        <td>${esc(n)}</td><td class="mono" style="text-align:right">${q.matriz}</td><td class="mono" style="text-align:right">${q.genero}</td>
        <td class="mono" style="text-align:right">${q.retro}</td><td class="mono" style="text-align:right">${q.ia}</td>
      </tr>`).join('')}</tbody>
    </table>` : '<div class="rep-sm" style="color:var(--cinza-500)">Nenhuma conferência registrada nesta seleção.</div>'}
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Aprovadas sem as duas conferências</div>
    ${faltam.length ? `<table class="rep-tbl">
      <thead><tr><th>Contrato · produto</th><th>Atividade</th><th>Aprovada em</th><th>Matriz</th><th>Gênero</th></tr></thead>
      ${faltam.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${gProduto(r)}</td><td class="mono">${esc(r.atividade_codigo||'—')}</td>
        <td class="mono">${fmtData(r.despachado_em)}</td>
        <td>${parte(r.matriz,'Matriz')}</td><td>${r.genero_revisar?'<span class="rep-badge rb-vermelho">Gênero a rever</span>':parte(r.genero,'Gênero')}</td>
      </tr>${linhaDet(5,'Produto',r.descricao)}</tbody>`).join('')}
    </table>
    <div class="rep-sm" style="color:var(--cinza-500);margin-top:6px">Completar em Produtos Entregues › Completar histórico. A conferência retroativa não muda a situação nem o pagamento.</div>` : '<div class="rep-sm" style="color:var(--cinza-500)">Todas as entregas aprovadas têm as duas conferências.</div>'}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// Vi2 — GASTO POR VIAJANTE
// ══════════════════════════════════════════════════════════════
async function relVi2(){
  const dtIni    = filVal('fil-dt-ini');
  const dtFim    = filVal('fil-dt-fim');
  const viaFil   = filVal('fil-viajante-viagem');

  let q = db.from('viagem_protocolos')
    .select(`*,atividade:atividades(id,codigo,nome_pt,orcamento_usd),viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .order('dt_saida',{ascending:false});
  if(dtIni) q = q.gte('dt_saida', dtIni);
  if(dtFim) q = q.lte('dt_saida', dtFim);
  const [{data, error}, qCot] = await Promise.all([q, db.from('cotacoes_usd').select('cotacao').order('data_ref',{ascending:false}).limit(1)]);
  if(error) throw error;

  const cotacao = parseFloat(qCot.data?.[0]?.cotacao||0);
  // saldo oficial da atividade (vw_saldo_atividade, US$) — o mesmo de F1/A1 e da Visão Geral
  const salAtv = await saldoPorAtividade();

  // mapa[nome] = { nome, totalPass, totalDiar, itens:[{prot, viajante}] }
  const mapa = {};
  const viaFil_lc = viaFil?.toLowerCase();
  (data||[]).forEach(p=>{
    const seenV=new Set();
    (p.viajantes||[])
      .filter(v=>{ if(seenV.has(v.id)) return false; seenV.add(v.id); return true; })
      .filter(v=>!viaFil_lc||(v.nome||'').toLowerCase()===viaFil_lc)
      .forEach(v=>{
        const nome = v.nome||'Sem Nome';
        if(!mapa[nome]) mapa[nome]={nome,totalPass:0,totalDiar:0,itens:[]};
        const seenT=new Set(), seenD=new Set();
        const trechos = (v.trechos||[]).filter(t=>{ if(seenT.has(t.id)) return false; seenT.add(t.id); return true; });
        const diarias = (v.diarias||[]).filter(d=>{ if(seenD.has(d.id)) return false; seenD.add(d.id); return true; });
        const vPass = trechos.reduce((s,t)=>s+parseFloat(t.valor||0),0);
        const vDiar = diarias.reduce((s,d)=>s+parseFloat(d.quantidade||d.qtd_dias||0)*parseFloat(d.valor_unitario||0),0);
        const fora = VI_FORA_TOTAL.includes(p.situacao);
        if(!fora){ mapa[nome].totalPass += vPass; mapa[nome].totalDiar += vDiar; }
        mapa[nome].itens.push({prot:p, viajante:v, trechos, diarias, vPass, vDiar, fora});
      });
  });

  const SIT_BADGE_V2  = {rascunho:'rb-cinza',solicitado:'rb-ouro',aprovado:'rb-verde',em_prestacao:'rb-teal',realizado:'rb-azul',nao_realizado:'rb-ouro',cancelado:'rb-vermelho',rejeitado:'rb-vermelho'};
  const SIT_LABELS_V2 = {rascunho:'Rascunho',solicitado:'Solicitado',aprovado:'Aprovado',em_prestacao:'Em Prestação',realizado:'Realizado',nao_realizado:'Não realizado',cancelado:'Cancelado',rejeitado:'Rejeitado'};

  const lista = Object.values(mapa).sort((a,b)=>(b.totalPass+b.totalDiar)-(a.totalPass+a.totalDiar));
  const totPass = lista.reduce((s,r)=>s+r.totalPass,0);
  const totDiar = lista.reduce((s,r)=>s+r.totalDiar,0);

  const detalhesPorViajante = lista.map(r=>{
    const protRows = r.itens.map(({prot:p, trechos, diarias, vPass, vDiar, fora})=>{
      // trechos e diárias vão para a linha de detalhe, cada um numa frase (antes eram colunas estreitas)
      const tStr = trechos.length
        ? trechos.map(t=>`${esc(t.origem||'?')} → ${esc(t.destino||'?')} <span style="color:var(--cinza-400)">(${esc(String(t.tipo||'—').toLowerCase())}, ${fmtDt(t.dt_saida)})</span> <span class="mono">${fmtBRL(t.valor||0)}</span>`).join(' · ')
        : '<span style="color:var(--cinza-400)">—</span>';
      const dStr = diarias.length
        ? diarias.map(d=>`${esc(d.tipo_diaria||d.tipo||'—')}: ${d.quantidade||d.qtd_dias||0}d × <span class="mono">${fmtBRL(d.valor_unitario||0)}</span>`).join(' · ')
        : '<span style="color:var(--cinza-400)">—</span>';
      const nDias = (p.dt_saida&&p.dt_retorno) ? Math.round((new Date(p.dt_retorno+'T12:00')-new Date(p.dt_saida+'T12:00'))/864e5)+1 : null;
      const resDiar = diarias.map(d=>(d.quantidade||d.qtd_dias||0)+'d').join(' + ');

      // % do gasto (R$ → US$ pela cotação de referência) sobre o saldo livre oficial da atividade
      const livreUsd  = p.atividade_id && salAtv[p.atividade_id] ? Number(salAtv[p.atividade_id].saldo_livre_usd||0) : null;
      const gastoUsd  = cotacao > 0 ? (vPass + vDiar) / cotacao : null;
      const pctAtiv   = fora || livreUsd == null || livreUsd <= 0 || gastoUsd == null ? null : gastoUsd / livreUsd * 100;
      const pctCor    = pctAtiv === null ? '' : pctAtiv >= 30 ? '#DC2626' : pctAtiv >= 15 ? '#D97706' : '#059669';
      const pctHtml   = fora ? '<span class="rep-sub">fora dos totais</span>'
        : pctAtiv === null
        ? `<span style="color:var(--cinza-400)">—</span>${livreUsd!=null?`<span class="rep-sub">saldo livre ${usd2(livreUsd)}</span>`:''}`
        : `<span class="mono" style="font-weight:700;color:${pctCor}">${fmtPct1(pctAtiv)}</span><span class="rep-sub">de ${usd2(livreUsd)} livre</span>
           <div class="rep-barra" style="margin-top:3px"><div class="rep-barra-fill" style="width:${Math.min(100,pctAtiv).toFixed(0)}%;background:${pctCor}"></div></div>`;
      const ativHtml  = p.atividade ? `<span class="mono">${esc(p.atividade.codigo)}</span> · ` : '';

      // linha do registro (dados curtos) + linha de detalhe (objetivo, trechos, diárias) — ver .rep-grupo em folha-a4.css
      return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="c-min"><span class="rep-cod">${esc(p.numero||'—')}</span>${p.numero_sei?`<span class="rep-sub">SEI ${esc(p.numero_sei)}</span>`:''}</td>
        <td><span class="mono">${fmtDt(p.dt_saida)} → ${fmtDt(p.dt_retorno)}</span>${nDias?`<span class="rep-sub">${nDias} dia${nDias!==1?'s':''}</span>`:''}</td>
        <td class="c-min"><span class="rep-badge ${SIT_BADGE_V2[p.situacao]||'rb-cinza'}">${SIT_LABELS_V2[p.situacao]||esc(p.situacao)}</span></td>
        <td class="c-min mono" style="text-align:right">${fmtBRL(vPass)}<span class="rep-sub">${trechos.length} trecho${trechos.length!==1?'s':''}</span></td>
        <td class="c-min mono" style="text-align:right">${fmtBRL(vDiar)}${resDiar?`<span class="rep-sub">${resDiar}</span>`:''}</td>
        <td class="c-min mono" style="text-align:right;font-weight:700${fora?';color:var(--cinza-400);text-decoration:line-through':''}">${fmtBRL(vPass+vDiar)}</td>
        <td>${ativHtml}${pctHtml}</td>
      </tr>
      <tr class="rep-det"><td colspan="7"><span class="rep-det-lbl">Objetivo</span>${esc(p.objetivo||p.destino_principal||'—')}
        <div class="rep-det-grade"><div><span class="rep-det-lbl">Trechos</span>${tStr}</div><div><span class="rep-det-lbl">Diárias</span>${dStr}</div></div>
      </td></tr></tbody>`;
    }).join('');

    const tot = r.totalPass+r.totalDiar;
    return `
    <div style="border:1px solid var(--borda);border-radius:var(--raio);margin-bottom:20px">
      <h4 style="margin:0;font-weight:400;background:var(--cinza-50);border-bottom:1px solid var(--borda);padding:10px 14px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <span style="font-size:13px;font-weight:700;color:var(--cinza-900);flex:1">${esc(r.nome)}</span>
        <span style="font-size:11px;color:var(--cinza-500)">${r.itens.length} protocolo${r.itens.length!==1?'s':''}</span>
        <span class="mono" style="font-size:11px;color:var(--cinza-600)">Pass: ${fmtBRL(r.totalPass)}</span>
        <span class="mono" style="font-size:11px;color:var(--cinza-600)">Diárias: ${fmtBRL(r.totalDiar)}</span>
        <span class="mono" style="font-size:12px;font-weight:700;color:var(--verde-medio)">Total: ${fmtBRL(tot)}</span>
      </h4>
      <table class="rep-tbl" style="margin-bottom:0">
        <thead><tr>
          <th class="c-min">Protocolo</th><th>Período</th><th class="c-min">Situação</th>
          <th class="c-min" style="text-align:right">Passagens</th>
          <th class="c-min" style="text-align:right">Diárias</th>
          <th class="c-min" style="text-align:right">Total</th>
          <th>Atividade · % do saldo livre</th>
        </tr></thead>
        ${protRows}
        <tfoot><tr>
          <td colspan="3"><strong>TOTAL — ${esc(r.nome)}</strong></td>
          <td class="mono" style="text-align:right">${fmtBRL(r.totalPass)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.totalDiar)}</td>
          <td class="mono" style="text-align:right;font-weight:700">${fmtBRL(tot)}</td>
          <td></td>
        </tr></tfoot>
      </table>
    </div>`;
  }).join('');

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Viajantes no Período</div><div class="rep-stat-val">${lista.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Passagens</div><div class="rep-stat-val">${fmtBRL(totPass)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Diárias</div><div class="rep-stat-val">${fmtBRL(totDiar)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Resumo por Viajante</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>#</th><th>Viajante</th>
        <th style="text-align:center">Protocolos</th>
        <th style="text-align:right">Passagens</th>
        <th style="text-align:right">Diárias</th>
        <th style="text-align:right">Total</th>
        <th style="min-width:80px">%</th>
      </tr></thead>
      <tbody>
      ${lista.map((r,i)=>{
        const tot=r.totalPass+r.totalDiar;
        const pct=(totPass+totDiar)>0?tot/(totPass+totDiar)*100:0;
        return `<tr>
          <td class="mono">${i+1}</td>
          <td style="font-weight:500">${esc(r.nome)}</td>
          <td class="mono" style="text-align:center">${r.itens.length}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.totalPass)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.totalDiar)}</td>
          <td class="mono" style="text-align:right;font-weight:600">${fmtBRL(tot)}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div><div class="mono-sm">${fmtPct1(pct)}</div></td>
        </tr>`;
      }).join('')}
      </tbody>
      <tfoot><tr>
        <td colspan="3"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totPass)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(totDiar)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(totPass+totDiar)}</td>
        <td></td>
      </tr></tfoot>
    </table>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Detalhamento por Viajante</div>
    ${detalhesPorViajante}
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">% do saldo livre = gasto do viajante no protocolo, convertido em US$ pela cotação de referência${cotacao?` (R$ ${cotacao.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:4})})`:''}, sobre o saldo livre oficial da atividade (vw_saldo_atividade, o mesmo da Visão Geral). Protocolos cancelados e rejeitados aparecem riscados e ficam fora dos totais.</div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// Vi3 — GASTO POR ATIVIDADE
// ══════════════════════════════════════════════════════════════
async function relVi3(){
  const dtIni   = filVal('fil-dt-ini');
  const dtFim   = filVal('fil-dt-fim');
  const ativFil = filVal('fil-atividade');

  // Query 1: protocolos com viajantes (sem tentar aninhar contratos)
  let q = db.from('viagem_protocolos')
    .select(`id,numero,dt_saida,atividade_id,situacao,
      atividade:atividades(id,codigo,nome_pt,orcamento_usd),
      viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .order('dt_saida',{ascending:false});
  if(dtIni)   q = q.gte('dt_saida', dtIni);
  if(dtFim)   q = q.lte('dt_saida', dtFim);
  if(ativFil) q = q.eq('atividade_id', ativFil);

  // saldo oficial da atividade (vw_saldo_atividade, US$) — o mesmo de F1/A1 e da Visão Geral
  const [{data,error}, salAtv] = await Promise.all([q, saldoPorAtividade()]);
  if(error) throw error;

  // Mapa por atividade — gasto com viagens (R$, protocolos não cancelados/rejeitados) + saldo oficial (US$)
  const mapa = {};
  let nFora = 0;
  (data||[]).forEach(p=>{
    if(VI_FORA_TOTAL.includes(p.situacao)){ nFora++; return; }
    const key = p.atividade?.id||'sem-atv';
    if(!mapa[key]){
      const atv = p.atividade, sal = atv ? salAtv[atv.id] : null;
      mapa[key]={ id:key, codigo:atv?.codigo||'—', nome:atv?.nome_pt||'Sem atividade', sal, viagens:0, protocolos:0 };
    }
    mapa[key].protocolos++;
    const seenV=new Set();
    (p.viajantes||[]).filter(v=>{if(seenV.has(v.id))return false;seenV.add(v.id);return true;}).forEach(v=>{
      const seenT=new Set(),seenD=new Set();
      mapa[key].viagens+=(v.trechos||[]).filter(t=>{if(seenT.has(t.id))return false;seenT.add(t.id);return true;}).reduce((s,t)=>s+parseFloat(t.valor||0),0);
      mapa[key].viagens+=(v.diarias||[]).filter(d=>{if(seenD.has(d.id))return false;seenD.add(d.id);return true;}).reduce((s,d)=>s+parseFloat(d.quantidade||d.qtd_dias||0)*parseFloat(d.valor_unitario||0),0);
    });
  });

  const n = v => Number(v||0);
  const lista       = Object.values(mapa).sort((a,b)=>b.protocolos-a.protocolos);
  const comSal      = lista.filter(r=>r.sal);
  const totalViag   = lista.reduce((s,r)=>s+r.viagens,0);
  const totalOrc    = comSal.reduce((s,r)=>s+n(r.sal.orcamento_usd),0);
  const totalComp   = comSal.reduce((s,r)=>s+n(r.sal.comprometido_usd),0);
  const totalLivre  = comSal.reduce((s,r)=>s+n(r.sal.saldo_livre_usd),0);

  // ── gráfico empilhado por atividade (US$, mesma conta do saldo oficial) ──
  const grafico = comSal.filter(r=>n(r.sal.orcamento_usd)>0).map(r=>{
    const sl = r.sal, pago=n(sl.pago_usd), apagar=n(sl.a_pagar_usd), comp=n(sl.comprometido_usd), livre=n(sl.saldo_livre_usd);
    const reserv = Math.max(0, comp-pago-apagar), over = livre < 0;
    const base = pago + apagar + reserv + Math.max(0,livre) || 1;
    const pc = v => (v/base*100).toFixed(1);
    return `
    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:4px">
        <div style="font-size:10px;font-weight:600;color:var(--cinza-800);min-width:0">
          <span class="rep-cod" style="margin-right:6px">${esc(r.codigo)}</span>${esc(r.nome)}
        </div>
        <div style="font-size:10px;font-family:var(--font-mono);white-space:nowrap">
          Saldo livre: <strong style="color:${over?'#DC2626':'#059669'}">${usd2(livre)}</strong>
        </div>
      </div>
      <div style="height:18px;border-radius:4px;overflow:hidden;display:flex;background:var(--cinza-100)">
        ${pago>0  ?`<div style="width:${pc(pago)}%;background:#059669;height:100%"></div>`:''}
        ${apagar>0?`<div style="width:${pc(apagar)}%;background:#D97706;height:100%"></div>`:''}
        ${reserv>0?`<div style="width:${pc(reserv)}%;background:#FCD34D;height:100%"></div>`:''}
        ${livre>0 ?`<div style="width:${pc(livre)}%;background:#E5E7EB;height:100%"></div>`:''}
        ${over    ?`<div style="width:4px;background:#DC2626;height:100%"></div>`:''}
      </div>
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:3px;font-size:9px;color:var(--cinza-500);font-family:var(--font-mono)">
        <span>Orç: ${usd2(sl.orcamento_usd)} · Viagens: ${fmtBRL(r.viagens)}</span>
        <span style="display:flex;gap:10px">
          <span style="color:#059669">Pago ${usd2(pago)}</span>
          <span style="color:#D97706">A pagar ${usd2(apagar)}</span>
        </span>
      </div>
    </div>`;
  }).join('');

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Atividades com Viagem</div><div class="rep-stat-val">${lista.length}</div>${nFora?`<div class="rep-stat-sub">${nFora} protocolo(s) cancelado(s) ou rejeitado(s) fora</div>`:''}</div>
    <div class="rep-stat"><div class="rep-stat-lbl">Gasto com Viagens</div><div class="rep-stat-val">${fmtBRL(totalViag)}</div><div class="rep-stat-sub">passagens + diárias</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Orçamento das Atividades</div><div class="rep-stat-val">${usd2(totalOrc)}</div><div class="rep-stat-sub">comprometido ${usd2(totalComp)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Saldo Livre</div><div class="rep-stat-val" style="color:${totalLivre>=0?'var(--sucesso)':'var(--erro)'}">${usd2(totalLivre)}</div></div>
  </div>

  <div class="rep-secao">
    <div class="rep-secao-titulo">Orçamento × Execução por Atividade</div>
    <div style="padding:4px 0 8px;display:flex;gap:16px;flex-wrap:wrap;font-size:10px;margin-bottom:12px">
      <span style="display:flex;align-items:center;gap:5px"><span style="width:12px;height:12px;background:#059669;border-radius:2px;display:inline-block"></span>Pago</span>
      <span style="display:flex;align-items:center;gap:5px"><span style="width:12px;height:12px;background:#D97706;border-radius:2px;display:inline-block"></span>A pagar</span>
      <span style="display:flex;align-items:center;gap:5px"><span style="width:12px;height:12px;background:#FCD34D;border-radius:2px;display:inline-block"></span>Reservado (TDR ainda sem lançamento)</span>
      <span style="display:flex;align-items:center;gap:5px"><span style="width:12px;height:12px;background:#E5E7EB;border:1px solid #D1D5DB;border-radius:2px;display:inline-block"></span>Saldo livre</span>
    </div>
    ${grafico||'<div style="color:var(--cinza-400);font-size:11px">Nenhuma atividade com orçamento cadastrado.</div>'}
  </div>

  <div class="rep-secao">
    <div class="rep-secao-titulo">Execução por Atividade</div>
    <table class="rep-tbl">
      <thead><tr>
        <th class="c-min">Código</th>
        <th style="text-align:center">Protocolos</th>
        <th style="text-align:right">Viagens (R$)</th>
        <th style="text-align:right">Orçamento</th>
        <th style="text-align:right">Comprometido</th>
        <th style="text-align:right">Saldo livre</th>
        <th style="min-width:80px">Execução</th>
      </tr></thead>
      ${lista.map(r=>{
        const sl = r.sal, orc = sl?n(sl.orcamento_usd):0, livre = sl?n(sl.saldo_livre_usd):null;
        const pctExec = orc>0 ? n(sl.comprometido_usd)/orc*100 : 0;
        return `<tbody class="rep-grupo"><tr class="rep-mae">
          <td class="mono">${esc(r.codigo)}</td>
          <td class="mono" style="text-align:center">${esc(r.protocolos)}</td>
          <td class="mono" style="text-align:right">${fmtBRL(r.viagens)}</td>
          <td class="mono" style="text-align:right">${orc>0?usd2(orc):'—'}</td>
          <td class="mono" style="text-align:right">${sl?usd2(sl.comprometido_usd):'—'}</td>
          <td class="mono" style="text-align:right;font-weight:600;color:${livre!=null&&livre<0?'#DC2626':'#059669'}">${livre!=null?usd2(livre):'—'}</td>
          <td><div class="rep-barra"><div class="rep-barra-fill" style="width:${Math.min(100,pctExec).toFixed(0)}%"></div></div><div class="mono-sm">${orc>0?fmtPct1(pctExec):'—'}</div></td>
        </tr>${linhaDet(7,'Atividade',r.nome)}</tbody>`;
      }).join('')}
      <tfoot><tr>
        <td colspan="2"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totalViag)}</td>
        <td class="mono" style="text-align:right">${usd2(totalOrc)}</td>
        <td class="mono" style="text-align:right">${usd2(totalComp)}</td>
        <td class="mono" style="text-align:right;font-weight:700;color:${totalLivre>=0?'#059669':'#DC2626'}">${usd2(totalLivre)}</td>
        <td></td>
      </tr></tfoot>
    </table>
    ${NOTA_SALDO}
    <div style="font-size:10px;color:var(--cinza-500);margin-top:4px">Viagens (R$) = passagens e diárias dos protocolos do período (sem cancelados e rejeitados); esse gasto já está dentro do comprometido, pelo TDR de execução direta. Orçamento, comprometido e saldo livre são da atividade inteira, em US$.</div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// Vi5 — EXECUÇÃO DIRETA: PASSAGENS E DIÁRIAS (TDR de execução direta)
// Consumo do TDR = vw_tdr_execucao_direta (mesma medida do razão e da trava); passagens × diárias e
// gasto por protocolo = vw_viagens_execucao (1 linha por viajante; US$ = câmbio UNESCO ou estimado ≈).
// ══════════════════════════════════════════════════════════════
async function relVi5(){
  const ativFil = filVal('fil-atividade');
  const dtIni = filVal('fil-dt-ini'), dtFim = filVal('fil-dt-fim');
  let qT = db.from('vw_tdr_execucao_direta').select('*').order('tdr_numero');
  let qV = db.from('vw_viagens_execucao').select('*').order('dt_saida',{ascending:false});
  if(ativFil){ qT = qT.eq('atividade_id', ativFil); qV = qV.eq('atividade_id', ativFil); }
  if(dtIni) qV = qV.gte('dt_saida', dtIni);
  if(dtFim) qV = qV.lte('dt_saida', dtFim);
  const [{data:tdrs, error:e1}, {data:viaj, error:e2}] = await Promise.all([qT, qV]);
  if(e1) throw e1; if(e2) throw e2;

  // só o que conta: protocolo vivo e lançamento não cancelado (sem lançamento = ainda não aprovado)
  const vivos = (viaj||[]).filter(v=>!['cancelado','rejeitado'].includes(v.protocolo_situacao) && v.lancamento_situacao!=='cancelado');
  const lanc  = vivos.filter(v=>v.lancamento_id);
  const soma = (arr,k) => arr.reduce((t,x)=>t+Number(x[k]||0),0);
  const nEst = lanc.filter(v=>v.usd_estimado).length;
  const periodo = dtIni||dtFim;

  // por protocolo
  const porProt = {};
  vivos.forEach(v=>{
    const p = porProt[v.protocolo_id] || (porProt[v.protocolo_id] = { numero:v.protocolo, saida:v.dt_saida, destino:v.destino_principal,
      ativ:v.atividade_codigo, tdr:v.tdr_numero, sit:v.protocolo_situacao, n:0, pas:0, dia:0, usd:0, est:false, pago:0, apagar:0, sem:0, dev:0, devUsd:0, custo:0, cred:0, pend:0 });
    p.n++; p.pas+=Number(v.passagens_brl||0); p.dia+=Number(v.diarias_brl||0);
    p.dev+=Number(v.devolvido_brl||0); p.devUsd+=Number(v.devolvido_usd||0); p.custo+=Number(v.custo_cancelamento_brl||0);
    p.cred+=Number(v.credito_companhia_brl||0); p.pend+=Number(v.devolucoes_pendentes||0);
    if(v.lancamento_id){ p.usd+=Number(v.usd||0); if(v.usd_estimado) p.est=true; v.lancamento_situacao==='pago'?p.pago++:p.apagar++; }
    else p.sem++;
  });
  const prots = Object.values(porProt).sort((a,b)=>String(b.saida||'').localeCompare(String(a.saida||'')));
  const sitProt = p => (p.pend?`<span class="rep-badge rb-ouro">${p.pend} dev. pendente${p.pend>1?'s':''}</span> `:'')
    + (p.sit==='nao_realizado' ? '<span class="rep-badge rb-ouro">Não realizado</span>' : sitProtPag(p));
  const sitProtPag = p => p.sem===p.n ? '<span class="rep-badge rb-cinza">Sem lançamento</span>'
    : p.apagar ? `<span class="rep-badge rb-ouro">${p.pago?`${p.pago} pago · `:''}${p.apagar} a pagar</span>`
    : '<span class="rep-badge rb-verde">Pago</span>';
  const usdCel = (v,est) => v ? (est?'≈ ':'')+usd2(v) : '—';

  const blocoTdr = (tdrs||[]).length ? `
  <div class="rep-secao">
    <div class="rep-secao-titulo">TDR de execução direta</div>
    <table class="rep-tbl">
      <thead><tr><th>TDR</th><th>Atividade</th><th style="text-align:right">Planejado</th><th style="text-align:right">Consumido</th>
        <th style="text-align:right">Pago</th><th style="text-align:right">A pagar</th><th style="text-align:right">Resta</th><th style="min-width:90px">Consumo</th></tr></thead>
      <tbody>${(tdrs||[]).map(t=>{ const pct=Number(t.pct_consumido||0); return `<tr>
        <td class="mono">${esc(t.tdr_numero)}</td>
        <td class="mono">${esc(t.atividade_codigo||'—')}</td>
        <td class="mono" style="text-align:right">${usd2(t.planejado_usd)}<div class="mono-sm" style="color:var(--cinza-400)">${fmtBRL(t.planejado_brl)}</div></td>
        <td class="mono" style="text-align:right">${usd2(t.consumido_usd)}<div class="mono-sm" style="color:var(--cinza-400)">${fmtBRL(t.consumido_brl)}</div></td>
        <td class="mono" style="text-align:right">${usd2(t.pago_usd)}</td>
        <td class="mono" style="text-align:right">${usd2(t.a_pagar_usd)}</td>
        <td class="mono" style="text-align:right;${Number(t.resta_usd)<0?'color:var(--erro);font-weight:700':''}">${usd2(t.resta_usd)}</td>
        <td><div class="rep-barra"><div class="rep-barra-fill ${pct>=95?'crit':pct>=80?'warn':''}" style="width:${Math.min(100,pct).toFixed(0)}%"></div></div><div class="mono-sm" style="margin-top:2px">${pct.toLocaleString('pt-BR')}%</div></td>
      </tr>`; }).join('')}</tbody>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Consumido = soma em US$ dos lançamentos não cancelados ligados ao TDR (mesma medida do razão orçamentário)${periodo?', desde o início — o filtro de período vale só para as tabelas abaixo':''}. Acima do valor do TDR, a aprovação de nova viagem é recusada.</div>
  </div>` : `<div class="rep-secao"><div style="padding:16px;text-align:center;color:var(--cinza-400)">Nenhum TDR de execução direta${ativFil?' nesta atividade':''}.</div></div>`;

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Passagens</div><div class="rep-stat-val">${fmtBRL(soma(lanc,'passagens_brl'))}</div><div class="rep-stat-sub">${usdCel(soma(lanc,'passagens_usd'),nEst>0)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Diárias</div><div class="rep-stat-val">${fmtBRL(soma(lanc,'diarias_brl'))}</div><div class="rep-stat-sub">${usdCel(soma(lanc,'diarias_usd'),nEst>0)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Devolvido</div><div class="rep-stat-val">${fmtBRL(soma(lanc,'devolvido_brl'))}</div><div class="rep-stat-sub">${usd2(soma(lanc,'devolvido_usd'))} · custo de cancelamento ${fmtBRL(soma(lanc,'custo_cancelamento_brl'))}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total líquido</div><div class="rep-stat-val">${fmtBRL(soma(lanc,'liquido_brl'))}</div><div class="rep-stat-sub">${lanc.length} viajante${lanc.length!==1?'s':''} · ${prots.length} protocolo${prots.length!==1?'s':''} · ${usdCel(soma(lanc,'liquido_usd'),nEst>0)}</div></div>
  </div>
  ${blocoTdr}
  <div class="rep-secao">
    <div class="rep-secao-titulo">Gasto por protocolo</div>
    ${prots.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum protocolo no período.</div>`:`
    <table class="rep-tbl">
      <thead><tr><th>Protocolo · TDR</th><th>Saída</th><th style="text-align:center">Viaj.</th>
        <th style="text-align:right">Passagens</th><th style="text-align:right">Diárias</th><th style="text-align:right">Devolvido</th><th style="text-align:right">Líquido</th><th style="text-align:right">US$ líquido</th><th>Situação</th></tr></thead>
      ${prots.map(p=>{
        const canc = [p.custo?'custo de cancelamento '+fmtBRL(p.custo):'', p.cred?'crédito com a companhia aérea '+fmtBRL(p.cred):''].filter(Boolean).join(' · ');
        return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${esc(p.numero||'—')}${p.tdr?`<span class="rep-sub">TDR ${esc(p.tdr)}</span>`:''}</td>
        <td class="mono">${fmtDt(p.saida)}</td>
        <td class="mono" style="text-align:center">${p.n}</td>
        <td class="mono" style="text-align:right">${fmtBRL(p.pas)}</td>
        <td class="mono" style="text-align:right">${fmtBRL(p.dia)}</td>
        <td class="mono" style="text-align:right">${p.dev?'− '+fmtBRL(p.dev):'—'}</td>
        <td class="mono" style="text-align:right">${fmtBRL(p.pas+p.dia-p.dev)}</td>
        <td class="mono" style="text-align:right">${usdCel(p.usd-p.devUsd,p.est)}</td>
        <td>${sitProt(p)}</td>
      </tr>${linhaDet(9,'Destino',p.destino)}${linhaDet(9,'Cancelamento',canc)}</tbody>`; }).join('')}
      <tfoot><tr><td colspan="3"><strong>TOTAL</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(prots.reduce((t,p)=>t+p.pas,0))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(prots.reduce((t,p)=>t+p.dia,0))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(prots.reduce((t,p)=>t+p.dev,0))}</td>
        <td class="mono" style="text-align:right">${fmtBRL(prots.reduce((t,p)=>t+p.pas+p.dia-p.dev,0))}</td>
        <td class="mono" style="text-align:right">${usdCel(prots.reduce((t,p)=>t+p.usd-p.devUsd,0),nEst>0)}</td><td></td></tr></tfoot>
    </table>`}
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Passagens e diárias em R$ pelos trechos e diárias do protocolo; cada viajante tem um lançamento no Financeiro com os dois juntos. US$ = câmbio UNESCO do pagamento${nEst?`; ≈ = estimado pela cotação do lançamento (${nEst} viajante${nEst!==1?'s':''} sem câmbio UNESCO), dividido entre passagens e diárias na proporção do R$`:''}. Protocolos sem lançamento ainda não foram aprovados e não consomem o TDR. Devolvido = diárias devolvidas e reembolso de passagem já confirmados pelo financeiro (voltaram ao TDR); custo de cancelamento e crédito com a companhia aérea não voltam; líquido = lançado − devolvido.</div>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// Vi4 — RELATÓRIO DETALHADO DE PROTOCOLO
// ══════════════════════════════════════════════════════════════
async function relVi4(){
  const sel = document.getElementById('fil-protocolo-vi4-multi');
  const selectedIds = sel ? [...sel.selectedOptions].map(o=>o.value) : [];
  const stFil  = filVal('fil-status-viagem');
  const dtIni  = filVal('fil-dt-ini');
  const dtFim  = filVal('fil-dt-fim');

  let q = db.from('viagem_protocolos')
    .select(`*,viajantes:viagem_viajantes(*,trechos:viagem_trechos(*),diarias:viagem_diarias_v2(*))`)
    .order('dt_saida',{ascending:false});
  if(selectedIds.length) q = q.in('id', selectedIds);
  if(stFil) q = q.eq('situacao', stFil);
  if(dtIni) q = q.gte('dt_saida', dtIni);
  if(dtFim) q = q.lte('dt_saida', dtFim);

  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  if(!rows.length) return `<div style="padding:32px;text-align:center;color:var(--cinza-400)">Nenhum protocolo encontrado para os filtros selecionados.</div>`;

  const SIT_LABELS2 = {rascunho:'Rascunho',solicitado:'Solicitado',aprovado:'Aprovado',em_prestacao:'Em Prestação',realizado:'Realizado',nao_realizado:'Não realizado',cancelado:'Cancelado',rejeitado:'Rejeitado'};
  const SIT_BADGE2  = {rascunho:'rb-cinza',solicitado:'rb-ouro',aprovado:'rb-verde',em_prestacao:'rb-teal',realizado:'rb-azul',nao_realizado:'rb-ouro',cancelado:'rb-vermelho',rejeitado:'rb-vermelho'};

  const nomeUsuario = id => {
    if(!id) return '—';
    const u = _usuarios.find(u=>u.id===id);
    return u?.nome_completo||id;
  };

  const dedup = (arr, key='id') => {
    const seen = new Set();
    return (arr||[]).filter(x=>{ if(seen.has(x[key])) return false; seen.add(x[key]); return true; });
  };

  const calcTotais = vList => {
    let pass=0, diar=0;
    vList.forEach(v=>{
      dedup(v.trechos).forEach(t=>{ pass+=parseFloat(t.valor||0); });
      dedup(v.diarias).forEach(d=>{ diar+=parseFloat(d.quantidade||d.qtd_dias||0)*parseFloat(d.valor_unitario||0); });
    });
    return {pass, diar, total:pass+diar};
  };

  const blocos = rows.map(p=>{
    const vList = dedup(p.viajantes);
    const {pass:totalPass, diar:totalDiar, total:totalGeral} = calcTotais(vList);

    // ── Timeline ──────────────────────────────────────────────
    const etapas = [];
    const solicitante = p.email_solicitante||nomeUsuario(p.criado_por);
    etapas.push({icone:'✓',cor:'#2563EB',label:'Solicitado',data:p.criado_em,desc:`Por: ${solicitante}`,ok:true});

    // devolvido e depois aprovado: mostra as duas etapas e segue o fluxo (antes parava em "Rejeitado")
    const reaprovado = p.rejeitado_em && p.aprovado_em && new Date(p.aprovado_em) > new Date(p.rejeitado_em)
    if(p.rejeitado_em){
      etapas.push({icone:'✕',cor:'#DC2626',label:reaprovado?'Devolvido para correção':'Rejeitado / Devolvido',data:p.rejeitado_em,
        desc:p.rejeitado_motivo?`Motivo: ${p.rejeitado_motivo}`:'',ok:true});
    }
    if(p.aprovado_em && (!p.rejeitado_em || reaprovado)){
      etapas.push({icone:'✓',cor:'#059669',label:'Aprovado',data:p.aprovado_em,
        desc:`Por: ${nomeUsuario(p.aprovado_por)}`,ok:true});
    } else if(!p.rejeitado_em){
      etapas.push({icone:'·',cor:'#9CA3AF',label:'Aguardando aprovação',data:null,desc:'',ok:false});
    }

    if(p.aprovado_em && (!p.rejeitado_em || reaprovado)){
      const viagemOcorreu = p.dt_retorno && new Date(p.dt_retorno) < new Date();
      if(viagemOcorreu || p.situacao==='em_prestacao' || p.situacao==='realizado'){
        etapas.push({icone:'✓',cor:'#7C3AED',label:'Viagem realizada',data:p.dt_retorno,desc:'',ok:true});
        if(p.situacao==='realizado'){
          etapas.push({icone:'✓',cor:'#059669',label:'Prestação confirmada',data:p.realizado_em,desc:'Documentos validados',ok:true});
          etapas.push({icone:'✓',cor:'#059669',label:'Concluído',data:p.realizado_em,desc:'Lançado no financeiro',ok:true});
        } else if(p.situacao==='em_prestacao'){
          // em_prestacao entra sozinho quando passa a data de retorno: "enviada" só quando os viajantes
          // anexaram o relatório de viagem (quem não viajou fica fora da conta)
          const devem = vList.filter(v=>v.desfecho!=='nao_realizada');
          const enviaram = devem.filter(v=>v.relatorio_url);
          if(devem.length && enviaram.length===devem.length){
            const ultima = enviaram.map(v=>v.relatorio_data).filter(Boolean).sort().pop()||null;
            etapas.push({icone:'✓',cor:'#7C3AED',label:'Prestação de contas enviada',data:ultima,desc:'Aguardando validação pelo coordenador',ok:true});
          } else {
            etapas.push({icone:'·',cor:'#D97706',label:'Prestação de contas',data:null,
              desc:enviaram.length?`Aguardando envio de documentos (${enviaram.length} de ${devem.length} viajantes)`:'Aguardando envio de documentos pelo viajante',ok:false});
          }
          etapas.push({icone:'·',cor:'#9CA3AF',label:'Conclusão',data:null,desc:'Aguardando dados',ok:false});
        } else {
          etapas.push({icone:'·',cor:'#9CA3AF',label:'Prestação de contas',data:null,desc:'Aguardando dados',ok:false});
          etapas.push({icone:'·',cor:'#9CA3AF',label:'Conclusão',data:null,desc:'Aguardando dados',ok:false});
        }
      } else {
        etapas.push({icone:'·',cor:'#9CA3AF',label:'Viagem ainda não ocorrida',data:null,desc:`Prevista: ${fmtDt(p.dt_saida)}`,ok:false});
        etapas.push({icone:'·',cor:'#9CA3AF',label:'Prestação de contas',data:null,desc:'Aguardando dados',ok:false});
        etapas.push({icone:'·',cor:'#9CA3AF',label:'Conclusão',data:null,desc:'Aguardando dados',ok:false});
      }
    }

    // histórico em linha (etapas lado a lado) — protocolo mais baixo, cabem dois por página
    const timelineHtml = `<div style="display:flex;align-items:flex-start;gap:0">${etapas.map((e,i)=>`
      <div style="flex:1 1 0;min-width:0;text-align:center;position:relative;${e.ok?'':'opacity:.45'}">
        ${i?`<div style="position:absolute;top:9px;right:50%;width:100%;height:2px;background:${e.ok?e.cor:'#E5E7EB'};opacity:.35"></div>`:''}
        <div style="position:relative;width:18px;height:18px;margin:0 auto;border-radius:50%;background:${e.cor};color:#fff;font-size:9px;line-height:18px">${e.icone}</div>
        <div style="font-size:9.5px;font-weight:600;color:var(--cinza-900);margin-top:3px;line-height:1.2">${e.label}</div>
        ${e.data?`<div style="font-size:8.5px;color:var(--cinza-500)">${new Date(e.data).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}</div>`:''}
        ${e.desc&&!e.desc.startsWith('Motivo')?`<div style="font-size:8.5px;color:var(--cinza-600);line-height:1.2">${esc(e.desc)}</div>`:''}
      </div>`).join('')}</div>${p.rejeitado_motivo&&p.rejeitado_em?`<div style="font-size:9.5px;color:var(--cinza-700);margin-top:6px;padding:2px 0;color:#B91C1C">Motivo da devolução: ${esc(p.rejeitado_motivo)}</div>`:''}`;

    // ── Viajantes / trechos / diárias ─────────────────────────
    const vRows = vList.map(v=>{
      const trechos = dedup(v.trechos);
      const diarias = dedup(v.diarias);
      const vPass   = trechos.reduce((s,t)=>s+parseFloat(t.valor||0),0);
      const vDiar   = diarias.reduce((s,d)=>s+parseFloat(d.quantidade||d.qtd_dias||0)*parseFloat(d.valor_unitario||0),0);
      const tStr    = trechos.length
        ? trechos.map(t=>`${esc(t.origem||'?')} → ${esc(t.destino||'?')} <span style="color:var(--cinza-400)">(${esc(String(t.tipo||'—').toLowerCase())}, ${fmtDt(t.dt_saida)})</span> <span class="mono">${fmtBRL(t.valor||0)}</span>`).join(' · ')
        : '<span style="color:var(--cinza-400)">—</span>';
      const dStr    = diarias.length
        ? diarias.map(d=>`${esc(d.tipo_diaria||d.tipo||'—')}: ${d.quantidade||d.qtd_dias||0}d × <span class="mono">${fmtBRL(d.valor_unitario||0)}</span>`).join(' · ')
        : '<span style="color:var(--cinza-400)">—</span>';
      // trechos e diárias na linha de detalhe (antes eram colunas estreitas que esticavam a linha)
      return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td>${esc(v.nome||'—')}</td>
        <td style="color:var(--cinza-500);font-size:10px">${esc(v.funcao||'—')}</td>
        <td class="mono" style="text-align:right">${fmtBRL(vPass)}<span class="rep-sub">${trechos.length} trecho${trechos.length!==1?'s':''}</span></td>
        <td class="mono" style="text-align:right">${fmtBRL(vDiar)}${diarias.length?`<span class="rep-sub">${diarias.map(d=>(d.quantidade||d.qtd_dias||0)+'d').join(' + ')}</span>`:''}</td>
        <td class="mono" style="text-align:right;font-weight:600">${fmtBRL(vPass+vDiar)}</td>
      </tr>
      <tr class="rep-det"><td colspan="5"><div class="rep-det-grade" style="margin-top:0;padding-top:0;border-top:0"><div><span class="rep-det-lbl">Trechos</span>${tStr}</div><div><span class="rep-det-lbl">Diárias</span>${dStr}</div></div></td></tr></tbody>`;
    }).join('') || `<tbody><tr><td colspan="5" style="text-align:center;color:var(--cinza-400);padding:12px">Nenhum viajante cadastrado</td></tr></tbody>`;

    // ── Prestação de contas ───────────────────────────────────
    const prestacaoAtiva = ['em_prestacao','realizado'].includes(p.situacao);
    let prestacaoHtml;
    if(!prestacaoAtiva){
      prestacaoHtml = `<div style="font-size:11px;color:var(--cinza-400);font-style:italic;padding:2px 0">Aguardando dados — prestação de contas ainda não iniciada.</div>`;
    } else {
      const secoes = vList.map(v=>{
        const cartoes = v.cartoes_embarque_urls||[];
        const thumbs  = cartoes.map((url,i)=>`
          <a href="#" data-arquivo="${esc(url)}"
             style="display:inline-flex;align-items:center;justify-content:center;width:72px;height:56px;border:1px solid var(--borda);border-radius:var(--raio);overflow:hidden;text-decoration:none;flex-shrink:0">
            <img data-arquivo-src="${esc(url)}" style="width:100%;height:100%;object-fit:cover"
              onerror="this.parentElement.innerHTML='<span style=\\'font-size:10px;color:#6B7280\\'>Cartão</span>'"
              alt="Cartão ${i+1}">
          </a>`).join('');
        const relHtml = v.relatorio_url
          ? `<a href="#" data-arquivo="${esc(v.relatorio_url)}" style="font-size:10px;color:var(--cinza-900);text-decoration:none">${esc(v.relatorio_nome||'Relatório de viagem')}</a>`
          : `<span style="font-size:11px;color:var(--cinza-400);font-style:italic">Aguardando dados</span>`;
        return `
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-bottom:4px;font-size:10px">
            <strong style="color:var(--cinza-700)">${esc(v.nome||'—')}</strong>
            <span style="color:var(--cinza-400);font-size:9px;text-transform:uppercase">Relatório:</span> ${relHtml}
            ${cartoes.length?`<span style="color:var(--cinza-400);font-size:9px;text-transform:uppercase">Cartões de embarque: ${cartoes.length}</span>`:''}
          </div>`;
      }).join('');
      prestacaoHtml = secoes || `<span style="font-size:11px;color:var(--cinza-400);font-style:italic">Aguardando dados</span>`;
    }

    const dados = [
      ['Número SEI', p.numero_sei||'—'],
      ['Saída',      p.dt_saida?fmtDt(p.dt_saida):'—'],
      ['Solicitante',p.email_solicitante||nomeUsuario(p.criado_por)||'—'],
      ['Retorno',    p.dt_retorno?fmtDt(p.dt_retorno):'—'],
    ];
    const caixa = (l,v,dest)=>`<div style="flex:1 1 0;min-width:0;background:${dest?'var(--verde-bg)':'var(--cinza-50)'};border:1px solid ${dest?'var(--borda-verde)':'var(--borda)'};border-radius:var(--raio);padding:4px 8px;display:flex;justify-content:space-between;align-items:baseline;gap:6px">
        <span style="font-size:9px;color:var(--cinza-500);text-transform:uppercase">${l}</span>
        <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;white-space:nowrap;color:${dest?'var(--verde-medio)':'var(--cinza-900)'}">${fmtBRL(v)}</span></div>`;

    // protocolo inteiro numa página: só se divide (entre viajantes) se sozinho passar de uma página
    return `
    <div class="vi4-prot" style="margin-bottom:14px;break-inside:avoid;page-break-inside:avoid">
      <h3 style="margin:0;background:var(--verde-bg);border:1px solid var(--borda-verde);border-radius:6px 6px 0 0;padding:6px 10px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-weight:400">
        <span style="font-family:var(--font-mono);font-size:12px;font-weight:700;background:var(--verde);color:#fff;padding:2px 8px;border-radius:4px">${esc(p.numero||'—')}</span>
        <span style="font-size:12px;font-weight:600;color:var(--cinza-900);flex:1;min-width:0">${esc(p.destino_principal||'—')}</span>
        <span class="rep-badge ${SIT_BADGE2[p.situacao]||'rb-cinza'}">${SIT_LABELS2[p.situacao]||p.situacao}</span>
      </h3>
      <div style="border:1px solid var(--borda);border-top:0;padding:8px 10px">
        <div style="font-size:10.5px;color:var(--cinza-900);margin-bottom:6px"><span style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--cinza-500);margin-right:6px">Objetivo</span>${esc(p.objetivo||'—')}</div>
        <div style="display:grid;grid-template-columns:auto 1fr auto 1fr;gap:2px 8px;font-size:10px;margin-bottom:8px">
          ${dados.map(([l,v])=>`<span style="color:var(--cinza-500)">${l}</span><span style="color:var(--cinza-900);overflow-wrap:break-word;min-width:0">${esc(String(v))}</span>`).join('')}
          ${p.observacoes?`<span style="color:var(--cinza-500)">Observações</span><span style="grid-column:span 3;color:var(--cinza-900)">${esc(p.observacoes)}</span>`:''}
        </div>
        <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--cinza-500);margin-bottom:4px">Histórico</div>
        ${timelineHtml}
        <div style="display:flex;gap:6px;margin-top:8px">${caixa('Passagens',totalPass)}${caixa('Diárias',totalDiar)}${caixa('Total',totalGeral,true)}</div>
        <div style="margin-top:8px"><div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--cinza-500);margin-bottom:3px">Prestação de contas</div>${prestacaoHtml}</div>
      </div>
      <table class="rep-tbl" style="margin-top:6px">
        <thead><tr>
          <th>Viajante</th><th>Função</th>
          <th class="c-min" style="text-align:right">Passagens</th>
          <th class="c-min" style="text-align:right">Diárias</th>
          <th class="c-min" style="text-align:right">Total</th>
        </tr></thead>
        ${vRows}
        <tfoot><tr>
          <td colspan="2"><strong>TOTAL DO PROTOCOLO</strong></td>
          <td class="mono" style="text-align:right;white-space:nowrap">${fmtBRL(totalPass)}</td>
          <td class="mono" style="text-align:right;white-space:nowrap">${fmtBRL(totalDiar)}</td>
          <td class="mono" style="text-align:right;white-space:nowrap;font-weight:700">${fmtBRL(totalGeral)}</td>
        </tr></tfoot>
      </table>
    </div>`;
  });

  const grandTotal = rows.reduce((s,p)=>{ const vl=dedup(p.viajantes); return s+calcTotais(vl).total; },0);
  const grandPass  = rows.reduce((s,p)=>{ const vl=dedup(p.viajantes); return s+calcTotais(vl).pass;  },0);
  const grandDiar  = rows.reduce((s,p)=>{ const vl=dedup(p.viajantes); return s+calcTotais(vl).diar;  },0);

  return `
  <div class="rep-stats rep-stats-4" style="margin-bottom:24px">
    <div class="rep-stat"><div class="rep-stat-lbl">Protocolos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Viajantes</div><div class="rep-stat-val">${rows.reduce((s,p)=>s+dedup(p.viajantes).length,0)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Passagens</div><div class="rep-stat-val">${fmtBRL(grandPass)}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Total Diárias</div><div class="rep-stat-val">${fmtBRL(grandDiar)}</div></div>
  </div>
  ${blocos.join('')}`;
}

// ══════════════════════════════════════════════════════════════
// U4 — USUÁRIOS INATIVOS
// ══════════════════════════════════════════════════════════════
async function relU4(){
  const dias = parseInt(filVal('fil-dias')||'30');
  const corte = new Date(); corte.setDate(corte.getDate()-dias);
  const {data, error} = await db.from('usuarios').select('*').eq('ativo',true).order('nome_completo');
  if(error) throw error;
  // último acesso = o mais recente entre a plataforma (ultimo_acesso_em) e o app de campo (ultimo_acesso_app_em)
  const ultimo = u => { const a=u.ultimo_acesso_em, b=u.ultimo_acesso_app_em; if(!a) return b||null; if(!b) return a; return new Date(b)>new Date(a)?b:a; };
  const rows = (data||[]).map(u=>{ const ult=ultimo(u); return {...u,_ult:ult,_pelaApp:!!ult&&ult===u.ultimo_acesso_app_em&&ult!==u.ultimo_acesso_em}; })
    .filter(u=>!u._ult||new Date(u._ult)<corte);
  const perfilLabel={super_admin:'Super Admin',coordenacao:'Coordenação',tecnico:'Técnico',financeiro:'Financeiro',consultor_externo:'Consultor Externo',visualizador:'Visualizador'};
  const diasSem=s=>!s?null:Math.floor((new Date()-new Date(s))/864e5);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Usuários Inativos</div><div class="rep-stat-val" style="color:var(--aviso)">${rows.length}</div><div class="rep-stat-sub">sem acesso há +${dias} dias</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sem Nenhum Acesso</div><div class="rep-stat-val">${rows.filter(r=>!r._ult).length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Corte</div><div class="rep-stat-val" style="font-size:13px">${corte.toLocaleDateString('pt-BR')}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Usuários Ativos sem Acesso Recente</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum usuário inativo no período selecionado.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Nome</th><th>E-mail</th><th>Perfil</th>
        <th>Último Acesso</th><th>Sem acesso</th>
      </tr></thead>
      <tbody>
      ${rows.map(r=>{
        const d=diasSem(r._ult);
        return `<tr>
          <td style="font-weight:500">${esc(r.nome_completo||'—')}</td>
          <td>${_vpEmail(r.email)}</td>
          <td><span class="rep-badge rb-azul">${esc(perfilLabel[r.perfil]||rotuloCodigo(r.perfil))}</span></td>
          <td class="c-min"><span class="mono" style="display:block">${_vpDia(r._ult)}</span>${r._ult?`<span class="rep-sub">${_vpHora(r._ult)}${r._pelaApp?' · app de campo':''}</span>`:''}</td>
          <td><span class="rep-badge ${d==null?'rb-vermelho':d>90?'rb-vermelho':d>60?'rb-ouro':'rb-cinza'}">${d!=null?d+'d':'nunca'}</span></td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Último acesso = o mais recente entre a plataforma e o app de campo.</div>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// L1 — AÇÕES EM TDRs
// ══════════════════════════════════════════════════════════════
async function relL1(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  let q = db.from('tdr_acoes')
    .select(`*,usuario:usuarios(nome_completo),tdr:tdrs(numero,objeto_pt,atividade:atividades(codigo))`)
    .order('criado_em',{ascending:false});
  if(dtIni) q = q.gte('criado_em', dtIni);
  if(dtFim) q = q.lte('criado_em', dtFim+'T23:59:59');
  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];
  const acoesMap={};
  rows.forEach(a=>{const t=a.usuario?.nome_completo||'—';if(!acoesMap[t])acoesMap[t]=0;acoesMap[t]++;});
  // mesma lista completa de fases de T2 (status_tdr)
  const stLabel={rascunho:'Rascunho',submetido:'Submetido',em_avaliacao:'Em avaliação',pendente_correcao:'Pendente de correção',revisao_interna:'Revisão Interna',ajustes:'Em Ajustes',enviado_unesco:'Enviado UNESCO',em_revisao_unesco:'Em revisão UNESCO',retorno_unesco:'Retorno UNESCO',aprovado:'Aprovado',em_licitacao:'Em licitação',contratado:'Contratado',cancelado:'Cancelado'};
  const stClass={rascunho:'rb-cinza',submetido:'rb-azul',em_avaliacao:'rb-ouro',pendente_correcao:'rb-ouro',revisao_interna:'rb-ouro',ajustes:'rb-ouro',enviado_unesco:'rb-azul',em_revisao_unesco:'rb-azul',retorno_unesco:'rb-ouro',aprovado:'rb-verde',em_licitacao:'rb-verde',contratado:'rb-teal',cancelado:'rb-vermelho'};
  // tdr_acoes.acao (check da tabela) — vira selo quando a ação não mudou a fase
  const acaoLabel={cadastrado:'Cadastrado',editado:'Editado',enviado_revisao:'Enviado para revisão',aprovado_revisao:'Aprovado na revisão',devolvido_ajuste:'Devolvido para ajuste',enviado_unesco:'Enviado à UNESCO',retorno_unesco:'Retorno da UNESCO',aprovado_final:'Aprovação final',cancelado:'Cancelado',substituto_designado:'Substituto designado',confirmacao_senha:'Confirmação de senha',em_licitacao:'Licitação',contratado:'Contratado'};
  const seloFase = f => `<span class="rep-badge ${stClass[f]||'rb-cinza'}">${esc(stLabel[f]||rotuloCodigo(f))}</span>`;
  const celFase = r => {
    const mudou = r.status_novo && r.status_novo !== r.status_anterior;
    if(!mudou) return `<td colspan="2"><span class="rep-badge rb-cinza">${esc(acaoLabel[r.acao]||rotuloCodigo(r.acao))}</span><span class="rep-sub">sem mudança de fase${r.status_novo?' · '+esc(stLabel[r.status_novo]||rotuloCodigo(r.status_novo)):''}</span></td>`;
    return `<td>${r.status_anterior?seloFase(r.status_anterior):'—'}</td><td>${seloFase(r.status_novo)}</td>`;
  };
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total de Ações</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Usuários Envolvidos</div><div class="rep-stat-val">${Object.keys(acoesMap).length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">TDRs Afetados</div><div class="rep-stat-val">${new Set(rows.map(r=>r.tdr_id)).size}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Ações Registradas em TDRs</div>
    <table class="rep-tbl">
      <thead><tr>
        <th class="c-min">Data/Hora</th><th>Usuário</th><th class="c-min">TDR</th><th class="c-min">Atividade</th>
        <th>Fase anterior</th><th>Nova fase</th>
      </tr></thead>
      ${rows.map(r=>`<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="mono">${r.criado_em?new Date(r.criado_em).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'}</td>
        <td>${esc(r.usuario?.nome_completo||'—')}</td>
        <td class="mono">${esc(r.tdr?.numero||'—')}</td>
        <td class="mono">${esc(r.tdr?.atividade?.codigo||'—')}</td>
        ${celFase(r)}
      </tr>${linhaDet(6,'Comentário',r.comentario)}</tbody>`).join('')}
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// L4 — AVALIAÇÕES DE PRODUTOS
// ══════════════════════════════════════════════════════════════
async function relL4(){
  const dtIni = filVal('fil-dt-ini');
  const dtFim = filVal('fil-dt-fim');
  // a avaliação é da ENTREGA (despacho): contratos_produtos.avaliado_em não é preenchido
  const rows = await _vpEntregasAvaliadas(dtIni, dtFim);
  const aprov = rows.filter(r=>r.situacao==='aprovada');
  const nDev = rows.length - aprov.length;
  const totAprov = aprov.reduce((s,r)=>s+Number(r.valor_entregue||0),0);
  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Avaliações no Período</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovadas / Devolvidas</div><div class="rep-stat-val">${aprov.length} / ${nDev}</div><div class="rep-stat-sub">${rows.length?fmtPct1(aprov.length/rows.length*100):'—'} aprovadas</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Valor Total Aprovado</div><div class="rep-stat-val">${fmtBRL(totAprov)}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Avaliações de Produtos</div>
    ${rows.length===0?`<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhuma avaliação no período.</div>`:`
    <table class="rep-tbl">
      <thead><tr>
        <th>Data</th><th>Avaliador</th><th>Contrato · produto</th><th>Fornecedor</th>
        <th>Decisão</th>
        <th style="text-align:right">% Entregue</th>
        <th style="text-align:right">Valor</th>
      </tr></thead>
      ${rows.map(r=>{
        const p=r.produto||{}, c=p.contrato||{};
        const hora=_vpHora(r.despachado_em);
        return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="c-min"><span class="mono" style="display:block">${fmtDt(r._dia)}</span>${hora?`<span class="rep-sub">${hora}</span>`:''}</td>
        <td>${esc(r.despachado_por_u?.nome_completo||'—')}</td>
        <td>${_vpContrato(c.numero, p.numero_produto)}</td>
        <td>${esc(c.fornecedor?.nome||'—')}${c.atividade?.codigo?`<span class="rep-sub">${esc(c.atividade.codigo)}</span>`:''}</td>
        <td>${`<span class="rep-badge ${COR_ENT[r.situacao]||'rb-cinza'}">${esc(SIT_ENT[r.situacao]||rotuloCodigo(r.situacao))}</span>`}</td>
        <td class="mono" style="text-align:right">${r.pct_entregue!=null?fmtPct1(r.pct_entregue):'—'}</td>
        <td class="mono" style="text-align:right">${r.situacao==='aprovada'?fmtBRL(r.valor_entregue):'—'}</td>
      </tr>${linhaDet(7,'Produto',p.descricao)}${linhaDet(7,'Parecer'+(r.despacho_numero?' ('+_vpSeiCurto(r.despacho_numero)+')':''),r.despacho_texto)}</tbody>`;
      }).join('')}
      <tfoot><tr>
        <td colspan="6"><strong>TOTAL APROVADO</strong></td>
        <td class="mono" style="text-align:right">${fmtBRL(totAprov)}</td>
      </tr></tfoot>
    </table>
    <div style="font-size:10px;color:var(--cinza-500);margin-top:8px">Uma linha por entrega aprovada ou devolvida; data e avaliador = despacho da entrega. Valor = valor da entrega aprovada.</div>`}
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// L5 — LOG DE ALTERAÇÕES NO MAPA
// ══════════════════════════════════════════════════════════════
async function relL5(){
  if(appState.perfil !== 'super_admin'){
    return `<div style="padding:32px;text-align:center;color:var(--erro)">Acesso restrito a Super Administradores.</div>`;
  }

  const dtIni   = filVal('fil-dt-ini');
  const dtFim   = filVal('fil-dt-fim');
  const acaoFil = filVal('fil-acao-log');
  const usrFil  = filVal('fil-usuario-log');

  let q = db.from('mapa_pontos_log').select('*').order('criado_em',{ascending:false});
  if(dtIni)   q = q.gte('criado_em', dtIni);
  if(dtFim)   q = q.lte('criado_em', dtFim+'T23:59:59');
  if(acaoFil) q = q.eq('acao', acaoFil);
  if(usrFil)  q = q.eq('usuario_id', usrFil);

  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];

  const fmtDtHr = s => !s ? '—' : new Date(s).toLocaleString('pt-BR',{timeZone:'America/Rio_Branco',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});

  const acaoCor  = { criar:'#16a34a', editar:'#2563eb', excluir:'#dc2626' };
  const acaoIcon = { criar:'+', editar:'✎', excluir:'✕' };
  const acaoLabel= { criar:'Criação', editar:'Edição', excluir:'Exclusão' };
  const geoLabel = { ponto:'Ponto', poligono:'Polígono', trilha:'Trilha', caminho:'Caminho' };

  // campos com rótulo legível — exclui campos internos/estruturais
  const CAMPOS = {
    nome_local:'Nome', apa:'APA', tipo_atividade:'Tipo de Atividade',
    responsavel:'Responsável', data_implantacao:'Data de Implantação',
    observacao:'Observação', lat:'Latitude', lng:'Longitude',
    foto_url:'Foto URL', foto_nome:'Nome da Foto', status:'Status'
  };

  // diff campo a campo sempre visível (vai para o papel). Larguras fixas 22/39/39; só valor sem espaço (URL)
  // quebra em qualquer ponto — texto com espaço quebra entre palavras.
  const L5_TD = 'padding:4px 8px;font-size:11px;vertical-align:top';
  const l5Val = (txt, estilo) => {
    const t = String(txt), semEsp = t.length > 20 && !/\s/.test(t);
    return `<td${semEsp?' class="rep-quebra"':''} style="${L5_TD};${estilo}${semEsp?';overflow-wrap:anywhere;word-break:break-all':''}">${esc(t)}</td>`;
  };
  const l5Linha = (label, va, vd) => `<tr>
          <td style="${L5_TD};font-weight:600;color:var(--cinza-600)">${esc(label)}</td>
          ${va==null ? `<td style="${L5_TD};color:var(--cinza-400)">—</td>` : l5Val(va,'color:#dc2626;text-decoration:line-through')}
          ${vd==null ? `<td style="${L5_TD};color:var(--cinza-400)">—</td>` : l5Val(vd,'color:#16a34a')}
        </tr>`;

  function _diffHtml(antes, depois){
    if(!antes && !depois) return '<em style="color:var(--cinza-400)">Sem dados.</em>';
    const a = antes || {};
    const d = depois || {};
    const linhas = [];
    Object.keys(CAMPOS).forEach(k => {
      const va = a[k] !== undefined ? a[k] : null;
      const vd = d[k] !== undefined ? d[k] : null;
      const mudou = JSON.stringify(va) !== JSON.stringify(vd);
      if(!mudou) return; // edição: só os alterados; criação/exclusão: todos com valor
      const valAntes  = va !== null && va !== '' ? String(va) : '—';
      const valDepois = vd !== null && vd !== '' ? String(vd) : '—';
      linhas.push(l5Linha(CAMPOS[k], antes?valAntes:null, depois?valDepois:null));
    });
    // Vértices — para polígonos/trilhas
    if(a.vertices || d.vertices){
      const nAntes  = a.vertices ? a.vertices.length : null;
      const nDepois = d.vertices ? d.vertices.length : null;
      if(!depois || !antes || nAntes !== nDepois)
        linhas.push(l5Linha('Vértices', antes&&nAntes!=null?nAntes+' ponto(s)':null, depois&&nDepois!=null?nDepois+' ponto(s)':null));
    }
    if(!linhas.length) return '<em style="color:var(--cinza-400);font-size:11px">Nenhuma alteração de campo registrada.</em>';
    return `<table style="width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid var(--borda)">
      <colgroup><col style="width:22%"><col style="width:39%"><col style="width:39%"></colgroup>
      <thead><tr style="background:var(--cinza-50)">
        <th style="padding:4px 8px;font-size:10px;text-align:left;border-bottom:1px solid var(--borda);color:var(--cinza-500)">Campo</th>
        <th style="padding:4px 8px;font-size:10px;text-align:left;border-bottom:1px solid var(--borda);color:#dc2626">Antes</th>
        <th style="padding:4px 8px;font-size:10px;text-align:left;border-bottom:1px solid var(--borda);color:#16a34a">Depois</th>
      </tr></thead>
      <tbody>${linhas.join('')}</tbody>
    </table>`;
  }

  const totCriar  = rows.filter(r=>r.acao==='criar').length;
  const totEditar = rows.filter(r=>r.acao==='editar').length;
  const totExcluir= rows.filter(r=>r.acao==='excluir').length;

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total de Eventos</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Criações / Edições / Exclusões</div>
      <div class="rep-stat-val" style="font-size:14px">
        <span style="color:#16a34a">${totCriar}</span> /
        <span style="color:#2563eb">${totEditar}</span> /
        <span style="color:#dc2626">${totExcluir}</span>
      </div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Usuários distintos</div><div class="rep-stat-val">${new Set(rows.map(r=>r.usuario_email).filter(Boolean)).size}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Histórico de Alterações no Mapa</div>
    ${rows.length === 0
      ? '<div style="padding:24px;text-align:center;color:var(--cinza-400)">Nenhum registro encontrado para os filtros selecionados.</div>'
      : rows.map((r,i) => {
          const cor = acaoCor[r.acao]||'#374151';
          const geo = geoLabel[r.geometry_type]||r.geometry_type||'Ponto';
          return `
          <div style="border:1px solid var(--borda);border-radius:8px;margin-bottom:10px;overflow:hidden">
            <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;background:${cor}11;border-bottom:1px solid ${cor}33">
              <span style="font-size:16px">${acaoIcon[r.acao]||'•'}</span>
              <div style="flex:1;min-width:0">
                <div style="font-size:12px;font-weight:600;color:var(--cinza-900)">
                  <span style="color:${cor};background:${cor}1a;padding:1px 8px;border-radius:99px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin-right:6px">${acaoLabel[r.acao]||r.acao}</span>
                  ${r.ponto_nome ? `<strong>${esc(r.ponto_nome)}</strong>` : '<em style="color:var(--cinza-400)">sem nome</em>'}
                  <span style="font-size:10px;color:var(--cinza-400);margin-left:6px">[${geo}]</span>
                </div>
                <div style="font-size:10px;color:var(--cinza-500);margin-top:2px">
                  ${fmtDtHr(r.criado_em)} · ${esc(r.usuario_nome||r.usuario_email||'Desconhecido')}
                  ${r.apa ? ` · APA: ${esc(r.apa)}` : ''}
                </div>
              </div>
            </div>
            <div class="l5-diff" style="padding:12px 14px">
              ${_diffHtml(r.dados_antes, r.dados_depois)}
            </div>
          </div>`;
        }).join('')
    }
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// U1 — CADASTRO DE USUÁRIOS
// ══════════════════════════════════════════════════════════════
async function relU1(){
  const perfFil = filVal('fil-perfil');
  const atFil   = filVal('fil-ativo');

  let q = db.from('usuarios').select('*').order('nome_completo');
  if(perfFil) q = q.eq('perfil', perfFil);
  if(atFil!==null&&atFil!=='') q = q.eq('ativo', atFil==='true');

  const {data, error} = await q;
  if(error) throw error;
  const rows = data||[];

  const perfilLabel = {super_admin:'Super Admin',coordenacao:'Coordenação',tecnico:'Técnico',financeiro:'Financeiro',consultor_externo:'Consultor Externo',visualizador:'Visualizador'};

  return `
  <div class="rep-stats rep-stats-3">
    <div class="rep-stat"><div class="rep-stat-lbl">Total Usuários</div><div class="rep-stat-val">${rows.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Ativos</div><div class="rep-stat-val">${rows.filter(r=>r.ativo).length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Inativos</div><div class="rep-stat-val">${rows.filter(r=>!r.ativo).length}</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Usuários do Sistema</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Nome</th><th>E-mail</th><th>Perfil</th>
        <th>Primeiro Acesso</th><th>Último Acesso</th><th>Status</th>
      </tr></thead>
      <tbody>
      ${rows.map(r=>`<tr>
        <td style="font-weight:500">${esc(r.nome_completo||'—')}</td>
        <td>${_vpEmail(r.email)}</td>
        <td><span class="rep-badge rb-azul">${esc(perfilLabel[r.perfil]||rotuloCodigo(r.perfil))}</span></td>
        <td class="c-min"><span class="mono" style="display:block">${_vpDia(r.primeiro_acesso_em)}</span>${r.primeiro_acesso_em?`<span class="rep-sub">${_vpHora(r.primeiro_acesso_em)}</span>`:''}</td>
        <td class="c-min"><span class="mono" style="display:block">${_vpDia(r.ultimo_acesso_em)}</span>${r.ultimo_acesso_em?`<span class="rep-sub">${_vpHora(r.ultimo_acesso_em)}</span>`:''}</td>
        <td><span class="rep-badge ${r.ativo?'rb-verde':'rb-cinza'}">${r.ativo?'Ativo':'Inativo'}</span></td>
      </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// HELPERS COMPARTILHADOS — entregas
// ══════════════════════════════════════════════════════════════
// Rótulo e cor únicos para situação de contrato e de produto e tipo de contrato: todo relatório usa estes
// (nunca o código cru do banco no selo — "AGUARDANDO_COBERTURA", "SERVICO").
const SIT_CONT = {vigente:'Vigente',encerrado:'Encerrado',rescindido:'Rescindido',suspenso:'Suspenso',aguardando_cobertura:'Aguardando cobertura',cancelado:'Cancelado'};
const COR_CONT = {vigente:'rb-verde',encerrado:'rb-cinza',rescindido:'rb-ouro',suspenso:'rb-vermelho',aguardando_cobertura:'rb-vermelho',cancelado:'rb-cinza'};
const TIPO_CONT = {Servico:'Serviço',servico:'Serviço',Consultoria:'Consultoria',Consumo:'Consumo',Equipamentos:'Equipamentos',Obra:'Obra'};
const rotuloCodigo = v => { const t = String(v||'').replace(/_/g,' ').trim(); return t ? t.charAt(0).toUpperCase()+t.slice(1) : '—'; };
const seloCont = s => `<span class="rep-badge ${COR_CONT[s]||'rb-cinza'}">${esc(SIT_CONT[s]||rotuloCodigo(s))}</span>`;
const seloProd = s => `<span class="rep-badge ${COR_PROD[s]||'rb-cinza'}">${esc(SIT_PROD[s]||rotuloCodigo(s))}</span>`;
const tipoCont = t => t ? esc(TIPO_CONT[t]||t) : '—';
const SIT_PROD = {pendente:'Pendente',em_analise:'Em Análise',em_conferencia:'Em conferência',aprovado:'Aprovado',pago:'Pago',cancelado:'Cancelado',entrega_parcial:'Parcial',devolvido:'Devolvido'};
const COR_PROD = {pendente:'rb-ouro',em_analise:'rb-azul',em_conferencia:'rb-azul',aprovado:'rb-verde',pago:'rb-teal',cancelado:'rb-cinza',entrega_parcial:'rb-ouro',devolvido:'rb-vermelho'};
const SIT_ENT  = {pendente:'Pendente',em_analise:'Em Análise',em_conferencia:'Em conferência',aprovada:'Aprovada',devolvida:'Devolvida'};
const COR_ENT  = {pendente:'rb-ouro',em_analise:'rb-azul',em_conferencia:'rb-azul',aprovada:'rb-verde',devolvida:'rb-vermelho'};

async function _buscarEntregas(pIds, sitEntFil, dtIni, dtFim){
  if(!pIds.length) return [];
  let q = db.from('contratos_produtos_entregas')
    .select('id,produto_id,situacao,dt_entrega,despacho_numero,despacho_data,nota_tecnica_url,nota_tecnica_nome,pct_entregue,criado_por_u:usuarios!contratos_produtos_entregas_criado_por_fkey(nome_completo),despachado_por_u:usuarios!contratos_produtos_entregas_despachado_por_fkey(nome_completo),lancamento:execucao_financeira!contratos_produtos_entregas_lancamento_id_fkey(dt_pagamento),documentos:entrega_documentos(arquivo_url,arquivo_nome,tipo_documento)')
    .in('produto_id', pIds)
    .order('dt_entrega',{ascending:true});
  if(sitEntFil) q = q.eq('situacao', sitEntFil);
  if(dtIni) q = q.gte('dt_entrega', dtIni);
  if(dtFim) q = q.lte('dt_entrega', dtFim);
  const {data, error} = await q;
  if(error) throw error;
  return data||[];
}

function _linksEntrega(e){
  const docs = e.documentos||[];
  const parts = [];
  if(e.despacho_numero) parts.push(`<span style="font-size:9px;padding:1px 6px;border-radius:3px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1E40AF;white-space:nowrap">${esc(e.despacho_numero)}${e.despacho_data?' · '+fmtDt(e.despacho_data):''}</span>`);
  if(e.nota_tecnica_url) parts.push(`<a href="#" data-arquivo="${esc(e.nota_tecnica_url)}" style="font-size:9px;padding:1px 6px;border-radius:3px;border:1px solid #BBF7D0;background:#F0FDF4;color:#166534;text-decoration:none;white-space:nowrap">${esc(e.nota_tecnica_nome||'Nota Técnica')}</a>`);
  docs.forEach(d=>{ if(d.arquivo_url) parts.push(`<a href="#" data-arquivo="${esc(d.arquivo_url)}" style="font-size:9px;padding:1px 6px;border-radius:3px;border:1px solid var(--borda);background:#fff;color:var(--cinza-700);text-decoration:none;white-space:nowrap">${esc(d.tipo_documento||d.arquivo_nome||'Doc')}</a>`); });
  return parts.length ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px">${parts.join('')}</div>` : '';
}

function _quemEntrega(e){
  const parts = [];
  if(e.criado_por_u?.nome_completo) parts.push(`<span style="font-size:10px"><span style="font-size:9px;font-weight:700;color:var(--cinza-400);text-transform:uppercase">Carregou</span> ${esc(e.criado_por_u.nome_completo)}</span>`);
  if(e.despachado_por_u?.nome_completo) parts.push(`<span style="font-size:10px"><span style="font-size:9px;font-weight:700;color:var(--cinza-400);text-transform:uppercase">Aprovou</span> ${esc(e.despachado_por_u.nome_completo)}${e.despacho_data?` <span style="color:var(--cinza-400)">em ${fmtDt(e.despacho_data)}</span>`:''}</span>`);
  if(e.lancamento?.dt_pagamento) parts.push(`<span style="font-size:10px"><span style="font-size:9px;font-weight:700;color:var(--cinza-400);text-transform:uppercase">Pago em</span> ${fmtDt(e.lancamento.dt_pagamento)}</span>`);
  return parts.length ? `<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:4px;margin-bottom:2px">${parts.join('')}</div>` : '';
}

// ══════════════════════════════════════════════════════════════
// C5 — ENTREGAS POR CONTRATO
// ══════════════════════════════════════════════════════════════
async function relC5(){
  const ativFil   = filVal('fil-atividade');
  const fornFil   = filVal('fil-fornecedor');
  const statusFil = filVal('fil-status-contrato');
  const sitEntFil = filVal('fil-sit-entrega');
  const dtIni     = filVal('fil-dt-ini');
  const dtFim     = filVal('fil-dt-fim');

  let qC = db.from('contratos')
    .select('id,numero,status,objeto_pt,valor_total_brl,fornecedores(nome,tipo),atividades(codigo)')
    .order('numero');
  if(ativFil)   qC = qC.eq('atividade_id', ativFil);
  if(fornFil)   qC = qC.eq('fornecedor_id', fornFil);
  if(statusFil) qC = qC.eq('status', statusFil);

  const {data:contratos, error:eC} = await qC;
  if(eC) throw eC;
  if(!contratos?.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhum contrato encontrado com os filtros selecionados.</div>`;

  const cIds = contratos.map(c=>c.id);

  const {data:prods, error:eP} = await db.from('contratos_produtos')
    .select('id,contrato_id,numero_produto,descricao,valor_brl,situacao')
    .in('contrato_id', cIds).order('numero_produto');
  if(eP) throw eP;

  const pIds = (prods||[]).map(p=>p.id);
  const entregas = await _buscarEntregas(pIds, sitEntFil, dtIni, dtFim);

  const prodsByContrato = {};
  (prods||[]).forEach(p=>{ if(!prodsByContrato[p.contrato_id]) prodsByContrato[p.contrato_id]=[]; prodsByContrato[p.contrato_id].push(p); });
  const entsByProd = {};
  entregas.forEach(e=>{ if(!entsByProd[e.produto_id]) entsByProd[e.produto_id]=[]; entsByProd[e.produto_id].push(e); });

  const totEnts  = entregas.length;
  const totAprov = entregas.filter(e=>e.situacao==='aprovada').length;
  const totAnali = entregas.filter(e=>e.situacao==='em_analise').length;
  const totDev   = entregas.filter(e=>e.situacao==='devolvida').length;

  let html = `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos</div><div class="rep-stat-val">${contratos.length}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Entregas</div><div class="rep-stat-val">${totEnts}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovadas</div><div class="rep-stat-val" style="color:#065F46">${totAprov}</div><div class="rep-stat-sub">${totEnts?Math.round(totAprov/totEnts*100):0}% do total</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Em Análise / Devolvidas</div><div class="rep-stat-val" style="color:#1E40AF">${totAnali}</div><div class="rep-stat-sub">${totDev} devolvida(s)</div></div>
  </div>`;

  contratos.forEach(c=>{
    const ps   = prodsByContrato[c.id]||[];
    const cEnts= ps.flatMap(p=>entsByProd[p.id]||[]);
    html += `<div class="rep-secao">
      <div class="rep-secao-titulo">
        ${esc(c.numero)} — ${esc(c.fornecedores?.nome||'—')}
        <span style="margin-left:6px">${seloCont(c.status)}</span>
        <span style="margin-left:auto;font-size:10px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--cinza-500)">${esc(c.atividades?.codigo||'')} &nbsp;·&nbsp; ${fmtBRL(c.valor_total_brl)} &nbsp;·&nbsp; ${cEnts.length} entrega(s)</span>
      </div>`;

    if(!ps.length){
      html += `<p style="font-size:11px;color:var(--cinza-400);font-style:italic;padding:4px 0">Nenhum produto cadastrado.</p>`;
    } else {
      ps.forEach(p=>{
        const pe = entsByProd[p.id]||[];
        const entregaHtml = (e,ei) => `<div style="padding:8px 10px;margin-bottom:4px;border:1px solid #e2ede8;border-radius:4px;background:#fff">
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:9px;font-weight:700;font-family:var(--font-mono);color:var(--cinza-400)">Entrega ${ei+1}</span>
                ${e.dt_entrega?`<span style="font-size:11px;color:var(--cinza-700)">${fmtDt(e.dt_entrega)}</span>`:''}
                <span class="rep-badge ${COR_ENT[e.situacao]||'rb-cinza'}">${esc(SIT_ENT[e.situacao]||rotuloCodigo(e.situacao))}</span>
                ${e.pct_entregue&&e.pct_entregue<100?`<span style="font-size:10px;color:var(--cinza-500)">${e.pct_entregue}%</span>`:''}
              </div>
              ${_quemEntrega(e)}
              ${_linksEntrega(e)}
            </div>`;
        // cabeçalho do produto + 1ª entrega num bloco que não se separa (FolhaA4.paginar respeita break-inside: avoid):
        // o título do produto nunca fica sozinho no pé da página
        html += `<div style="margin-bottom:10px">
          <div style="break-inside:avoid;page-break-inside:avoid">
          <div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:#f4f8f5;border-radius:4px;border:1px solid #ddeee4;margin-bottom:4px">
            <span style="font-size:10px;font-weight:700;color:var(--cinza-400);font-family:var(--font-mono)">#${esc(p.numero_produto)}</span>
            <span style="font-size:12px;font-weight:600;color:var(--cinza-900);flex:1">${esc(p.descricao)}</span>
            <span style="font-family:var(--font-mono);font-size:11px;color:#2D6A4F;white-space:nowrap">${fmtBRL(parseFloat(p.valor_brl||0))}</span>
            ${seloProd(p.situacao)}
          </div>
          ${pe.length ? entregaHtml(pe[0],0) : `<div style="padding:5px 10px;font-size:11px;color:var(--cinza-400);font-style:italic">Nenhuma entrega registrada.</div>`}
          </div>
          ${pe.slice(1).map((e,i)=>entregaHtml(e,i+1)).join('')}
        </div>`;
      });
    }
    html += `</div>`;
  });
  return html;
}

// ══════════════════════════════════════════════════════════════
// V4 — RASTREABILIDADE DE ENTREGAS POR FORNECEDOR
// ══════════════════════════════════════════════════════════════
async function relV4(){
  const fornFil   = filVal('fil-fornecedor');
  const ativFil   = filVal('fil-atividade');
  const sitEntFil = filVal('fil-sit-entrega');
  const dtIni     = filVal('fil-dt-ini');
  const dtFim     = filVal('fil-dt-fim');

  let qC = db.from('contratos')
    .select('id,numero,status,valor_total_brl,fornecedor_id,fornecedores(id,nome,tipo,cpf_cnpj),atividades(codigo)')
    .order('numero');
  if(fornFil) qC = qC.eq('fornecedor_id', fornFil);
  if(ativFil) qC = qC.eq('atividade_id', ativFil);

  const {data:contratos, error:eC} = await qC;
  if(eC) throw eC;
  if(!contratos?.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhum contrato encontrado com os filtros selecionados.</div>`;

  const cIds = contratos.map(c=>c.id);
  const {data:prods, error:eP} = await db.from('contratos_produtos')
    .select('id,contrato_id,numero_produto,descricao,valor_brl,situacao')
    .in('contrato_id', cIds).order('numero_produto');
  if(eP) throw eP;

  const pIds = (prods||[]).map(p=>p.id);
  const entregas = await _buscarEntregas(pIds, sitEntFil, dtIni, dtFim);

  // Agrupar por fornecedor
  const fornMap = {};
  contratos.forEach(c=>{
    const fid = c.fornecedor_id;
    if(!fornMap[fid]) fornMap[fid]={info:c.fornecedores, contratos:[]};
    fornMap[fid].contratos.push(c);
  });
  const prodsByContrato = {};
  (prods||[]).forEach(p=>{ if(!prodsByContrato[p.contrato_id]) prodsByContrato[p.contrato_id]=[]; prodsByContrato[p.contrato_id].push(p); });
  const entsByProd = {};
  entregas.forEach(e=>{ if(!entsByProd[e.produto_id]) entsByProd[e.produto_id]=[]; entsByProd[e.produto_id].push(e); });

  const totForn    = Object.keys(fornMap).length;
  const totConts   = contratos.length;
  const totEnts    = entregas.length;
  const totAprov   = entregas.filter(e=>e.situacao==='aprovada').length;

  let html = `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Fornecedores</div><div class="rep-stat-val">${totForn}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Contratos</div><div class="rep-stat-val">${totConts}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Entregas</div><div class="rep-stat-val">${totEnts}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovadas</div><div class="rep-stat-val" style="color:#065F46">${totAprov}</div><div class="rep-stat-sub">${totEnts?Math.round(totAprov/totEnts*100):0}%</div></div>
  </div>`;

  Object.values(fornMap).forEach(({info:f, contratos:cs})=>{
    const fEnts = cs.flatMap(c=>(prodsByContrato[c.id]||[]).flatMap(p=>entsByProd[p.id]||[]));
    const fIdDoc = f?.cpf_cnpj ? `${f.tipo==='PF'?'CPF':'CNPJ'} ${esc(f.cpf_cnpj)}` : '';
    // documento e contagens numa linha própria abaixo do nome (dentro do título, para não ficar órfão no fim da página)
    html += `<div class="rep-secao">
      <div class="rep-secao-titulo" style="flex-wrap:wrap;row-gap:2px">
        <span style="min-width:0">${esc(f?.nome||'—')}</span>
        <span class="rep-badge ${f?.tipo==='PF'?'rb-azul':'rb-teal'}">${f?.tipo==='PF'?'PF':'PJ'}</span>
        <span style="flex-basis:100%;font-size:10px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--cinza-500)">${fIdDoc?`<span style="font-family:var(--font-mono)">${fIdDoc}</span> &nbsp;·&nbsp; `:''}${cs.length} contrato(s) &nbsp;·&nbsp; ${fEnts.length} entrega(s)</span>
      </div>`;

    cs.forEach(c=>{
      const ps   = prodsByContrato[c.id]||[];
      const cEnts= ps.flatMap(p=>entsByProd[p.id]||[]);
      // cartão do contrato = tabela: o cabeçalho (nº do contrato) se repete se o cartão continuar na página seguinte
      // (FolhaA4.paginar copia o thead), e cada produto é um tbody que não se parte
      html += `<table style="width:100%;border-collapse:separate;border-spacing:0;margin-bottom:12px;border:1px solid var(--borda);border-radius:var(--raio)">
        <thead><tr><th style="text-align:left;font-weight:400;padding:8px 12px 6px">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding-bottom:6px;border-bottom:1px solid #eaf3ec">
            <span style="font-family:var(--font-mono);font-size:11px;font-weight:700;color:var(--cinza-800);min-width:0">${esc(c.numero)}</span>
            ${seloCont(c.status)}
            ${c.atividades?.codigo?`<span style="font-size:10px;color:var(--cinza-500)">${esc(c.atividades.codigo)}</span>`:''}
            <span style="font-family:var(--font-mono);font-size:11px;color:#2D6A4F;margin-left:auto;white-space:nowrap">${fmtBRL(parseFloat(c.valor_total_brl||0))}</span>
            <span style="font-size:10px;color:var(--cinza-400);white-space:nowrap">${cEnts.length} entrega(s)</span>
          </div>
        </th></tr></thead>`;

      if(!ps.length) html += `<tbody style="break-inside:avoid"><tr><td style="padding:2px 12px 10px;font-size:10px;color:var(--cinza-400);font-style:italic">Nenhum produto cadastrado.</td></tr></tbody>`;
      ps.forEach(p=>{
        const pe = entsByProd[p.id]||[];
        // um tbody por produto e uma linha por entrega: o produto pode continuar na página seguinte (com o nº do
        // contrato repetido no cabeçalho), mas o título do produto nunca fica sozinho — vai junto da 1ª entrega
        const cel = (conteudo, fim) => `<tr><td style="padding:0 12px ${fim?'8px':'0'}"><div style="padding:0 0 ${fim?'0':'3px'} 10px">${conteudo}</div></td></tr>`;
        const cab = `<div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:4px;padding-top:2px">
            <span style="font-size:10px;font-weight:700;color:var(--cinza-400);white-space:nowrap">#${esc(p.numero_produto)}</span>
            <span style="font-size:11px;font-weight:600;color:var(--cinza-900);flex:1;min-width:0">${esc(p.descricao)}</span>
            <span style="font-family:var(--font-mono);font-size:10px;color:#2D6A4F;white-space:nowrap">${fmtBRL(parseFloat(p.valor_brl||0))}</span>
            ${seloProd(p.situacao)}
          </div>`;
        const ent = (e,ei) => `<div style="padding:6px 8px;background:#f8fafb;border-radius:4px;border:1px solid #e8f0ea">
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:9px;font-family:var(--font-mono);color:var(--cinza-400)">Ent.${ei+1}</span>
                ${e.dt_entrega?`<span style="font-size:10px;color:var(--cinza-700)">${fmtDt(e.dt_entrega)}</span>`:''}
                <span class="rep-badge ${COR_ENT[e.situacao]||'rb-cinza'}">${esc(SIT_ENT[e.situacao]||rotuloCodigo(e.situacao))}</span>
                ${e.pct_entregue&&e.pct_entregue<100?`<span style="font-size:9px;color:var(--cinza-500)">${e.pct_entregue}%</span>`:''}
              </div>
              ${_quemEntrega(e)}
              ${_linksEntrega(e)}
            </div>`;
        html += `<tbody>`;
        if(!pe.length) html += cel(cab+`<div style="font-size:10px;color:var(--cinza-400);font-style:italic;padding:2px 0">Sem entregas.</div>`, true);
        else pe.forEach((e,ei)=>{ html += cel((ei===0?cab:'')+ent(e,ei), ei===pe.length-1); });
        html += `</tbody>`;
      });
      html += `</table>`;
    });
    html += `</div>`;
  });
  return html;
}

// ══════════════════════════════════════════════════════════════
// P5 — AUDITORIA DE DOCUMENTAÇÃO DE ENTREGAS (paisagem)
// ══════════════════════════════════════════════════════════════
async function relP5(){
  const ativFil    = filVal('fil-atividade');
  const fornFil    = filVal('fil-fornecedor');
  const sitEntFil  = filVal('fil-sit-entrega');
  const sitProdFil = filVal('fil-sit-produto');
  const temNTFil   = filVal('fil-tem-nt');
  const temDespFil = filVal('fil-tem-despacho');
  const dtIni      = filVal('fil-dt-ini');
  const dtFim      = filVal('fil-dt-fim');

  let qC = db.from('contratos').select('id,numero,fornecedor_id,fornecedores(nome)').order('numero');
  if(ativFil) qC = qC.eq('atividade_id', ativFil);
  if(fornFil) qC = qC.eq('fornecedor_id', fornFil);
  const {data:contratos, error:eC} = await qC;
  if(eC) throw eC;
  if(!contratos?.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhum dado encontrado.</div>`;

  const contratoMap = Object.fromEntries(contratos.map(c=>[c.id,c]));

  let qP = db.from('contratos_produtos')
    .select('id,contrato_id,numero_produto,descricao,valor_brl,situacao')
    .in('contrato_id', contratos.map(c=>c.id));
  if(sitProdFil) qP = qP.eq('situacao', sitProdFil);
  const {data:prods, error:eP} = await qP;
  if(eP) throw eP;

  const prodMap = Object.fromEntries((prods||[]).map(p=>[p.id,p]));
  const pIds = (prods||[]).map(p=>p.id);

  let entregas = await _buscarEntregas(pIds, sitEntFil, dtIni, dtFim);
  if(temNTFil==='sim')    entregas = entregas.filter(e=>e.nota_tecnica_url);
  if(temNTFil==='nao')    entregas = entregas.filter(e=>!e.nota_tecnica_url);
  if(temDespFil==='sim')  entregas = entregas.filter(e=>e.despacho_numero);
  if(temDespFil==='nao')  entregas = entregas.filter(e=>!e.despacho_numero);

  if(!entregas.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhuma entrega encontrada com os filtros selecionados.</div>`;

  const totEnts  = entregas.length;
  const totAprov = entregas.filter(e=>e.situacao==='aprovada').length;
  const totDev   = entregas.filter(e=>e.situacao==='devolvida').length;
  const totSemDoc= entregas.filter(e=>!e.nota_tecnica_url&&!e.despacho_numero&&!(e.documentos?.length)).length;

  return `
  <div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">Total de Entregas</div><div class="rep-stat-val">${totEnts}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aprovadas</div><div class="rep-stat-val" style="color:#065F46">${totAprov}</div><div class="rep-stat-sub">${Math.round(totAprov/totEnts*100)}% do total</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Devolvidas</div><div class="rep-stat-val" style="color:#991B1B">${totDev}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Sem Documentos</div><div class="rep-stat-val" style="color:#92400E">${totSemDoc}</div><div class="rep-stat-sub">sem NT, despacho ou doc</div></div>
  </div>
  <div class="rep-secao">
    <div class="rep-secao-titulo">Registro de Entregas com Rastreabilidade</div>
    <table class="rep-tbl">
      <thead><tr>
        <th>Contrato · produto</th><th>Fornecedor</th>
        <th>Entrega</th><th>Situação</th>
        <th>Carregou</th><th>Aprovou</th><th>Pago em</th>
        <th>Documentos</th>
      </tr></thead>
      ${entregas.map(e=>{
        const prod = prodMap[e.produto_id];
        const cont = prod ? contratoMap[prod.contrato_id] : null;
        const docs  = e.documentos||[];
        const links = [];
        // despacho: nº SEI curto (até o ano) e a data embaixo; o selo quebra se precisar
        if(e.despacho_numero) links.push(`<span title="${esc(e.despacho_numero)}" style="display:inline-block;font-size:9px;padding:1px 5px;border-radius:3px;border:1px solid #BFDBFE;background:#EFF6FF;color:#1E40AF">${esc(_vpSeiCurto(e.despacho_numero))}${e.despacho_data?`<span class="rep-sub" style="color:#1E40AF">${fmtDt(e.despacho_data)}</span>`:''}</span>`);
        if(e.nota_tecnica_url) links.push(`<a href="#" data-arquivo="${esc(e.nota_tecnica_url)}" style="font-size:9px;padding:1px 5px;border-radius:3px;border:1px solid #BBF7D0;background:#F0FDF4;color:#166534;text-decoration:none;white-space:nowrap">NT</a>`);
        docs.forEach(d=>{ if(d.arquivo_url) links.push(`<a href="#" data-arquivo="${esc(d.arquivo_url)}" style="font-size:9px;padding:1px 5px;border-radius:3px;border:1px solid var(--borda);background:#fff;color:var(--cinza-700);text-decoration:none">${esc(d.tipo_documento||'Doc')}</a>`); });
        const desc = prod ? `#${prod.numero_produto??'—'} ${prod.descricao||''}`.trim() : '';
        return `<tbody class="rep-grupo"><tr class="rep-mae">
          <td>${_vpContrato(cont?.numero, prod?.numero_produto)}</td>
          <td>${esc(cont?.fornecedores?.nome||'—')}</td>
          <td class="mono">${fmtDt(e.dt_entrega)}</td>
          <td>${`<span class="rep-badge ${COR_ENT[e.situacao]||'rb-cinza'}">${esc(SIT_ENT[e.situacao]||rotuloCodigo(e.situacao))}</span>`}</td>
          <td><span class="rep-sm">${esc(e.criado_por_u?.nome_completo||'—')}</span></td>
          <td>${e.despachado_por_u?.nome_completo?`<span class="rep-sm">${esc(e.despachado_por_u.nome_completo)}</span>`:'—'}</td>
          <td class="mono">${fmtDt(e.lancamento?.dt_pagamento)}</td>
          <td><div style="display:flex;flex-wrap:wrap;gap:2px">${links.join('')||'<span style="font-size:9px;color:var(--cinza-300)">—</span>'}</div></td>
        </tr>${linhaDet(8,'Produto',desc)}</tbody>`;
      }).join('')}
      <tfoot><tr>
        <td colspan="8">${totEnts} entrega(s) &nbsp;·&nbsp; ${totAprov} aprovada(s) &nbsp;·&nbsp; ${totDev} devolvida(s) &nbsp;·&nbsp; ${totSemDoc} sem documentos</td>
      </tr></tfoot>
    </table>
  </div>`;
}

// ══════════════════════════════════════════════════════════════
// P6 — PRODUTOS ENVIADOS PARA PAGAMENTO
// Lançamento a pagar do Financeiro ligado a produto de contrato (pela entrega que o gerou,
// contratos_produtos_entregas.lancamento_id; lançamento antigo sem o vínculo, pelo contrato + nº do produto,
// como fn_pat_lancamento_do_produto) e, se pedido, entrega em conferência da coordenação (ainda vai ao Financeiro).
// Só leitura; a RLS decide o que cada pessoa enxerga. Planilha/CSV saem dos dados planos em _p6.
// ══════════════════════════════════════════════════════════════
// mesma lista de NOTIF_UNESCO (js/produtos.js) e da Edge Function enviar-email-produto
const P6_UNESCO = ['projetounesco.acre@gmail.com','m.lang@unesco.org'];
const P6_SIT = { a_pagar:['A pagar','rb-ouro'], em_conferencia:['Em conferência','rb-azul'] };
const P6_UN  = { sim:['Recebeu','rb-verde'], parcial:['Recebeu em parte','rb-ouro'], nao:['Não recebeu','rb-vermelho'], na:['Após a conferência','rb-cinza'] };
const P6_DEC = { aprovacao_total:'Aprovação total', aprovacao_parcial:'Aprovação parcial', devolucao:'Devolução para ajustes' };
const P6_EVT = { entregue:'Entrega registrada', aprovado:'Aprovado', aprovado_parcial:'Aprovação parcial', devolvido:'Devolvido', pago:'Pago', reenvio_unesco:'Reenvio à UNESCO' };
const P6_DEST = { responsavel:'Responsável', fornecedor:'Fornecedor', unesco:'UNESCO' };
const P6_ENT_SEL = 'id,produto_id,numero_entrega,situacao,dt_entrega,pct_entregue,valor_entregue,tipo_decisao,despacho_numero,despacho_data,despacho_texto,despachado_em,nota_tecnica_url,nota_tecnica_nome,arquivo_url,arquivo_nome,lancamento_id,conferencia_iniciada_em,criado_em,criado_por,despachado_por';
let _p6 = null;   // { abas: [[nome, cabeçalho, linhas]] } da última geração

const p6Hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone:'America/Rio_Branco' });
const p6Dia  = ts => ts ? (String(ts).length <= 10 ? String(ts) : new Date(ts).toLocaleDateString('sv-SE', { timeZone:'America/Rio_Branco' })) : null;
const p6DtHr = ts => ts ? new Date(ts).toLocaleString('pt-BR', { timeZone:'America/Rio_Branco', day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
const p6Dias = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const p6Selo = (m, k) => { const s = m[k] || [k || '—','rb-cinza']; return `<span class="rep-badge ${s[1]}">${esc(s[0])}</span>`; };
const p6Num  = v => v==null || v==='' || isNaN(Number(v)) ? '' : Math.round(Number(v) * 100) / 100;

// .in() em lotes (URL curta mesmo com muitos ids)
async function p6Em(tabela, sel, col, ids){
  const u = [...new Set(ids.filter(Boolean))], out = [];
  for(let i = 0; i < u.length; i += 150){
    const { data, error } = await db.from(tabela).select(sel).in(col, u.slice(i, i + 150));
    if(error) throw error;
    out.push(...(data || []));
  }
  return out;
}

// Quais caixas da UNESCO receberam o e-mail da entrega — mesma regra de unescoRecebeu() (js/produtos.js e Edge Function):
// log com detalhes = cada caixa unesco com ok; log antigo sem detalhes = aprovação sem falha conta como todas.
function p6Unesco(logs){
  const ok = {};
  logs.forEach(l => {
    if(Array.isArray(l.detalhes)) l.detalhes.forEach(d => { if(d && d.tipo==='unesco' && d.ok && d.para) ok[String(d.para).toLowerCase()] = true; });
    else if((l.evento==='aprovado' || l.evento==='aprovado_parcial') && Number(l.falhas)===0 && Number(l.total_enviados) > 0) P6_UNESCO.forEach(e => { ok[e] = true; });
  });
  const faltam = P6_UNESCO.filter(e => !ok[e]);
  return { st: !faltam.length ? 'sim' : faltam.length < P6_UNESCO.length ? 'parcial' : 'nao', faltam };
}

async function relP6(){
  _p6 = null;
  const agr = filVal('fil-p6-agrupar') || 'fornecedor';
  const sitFil = filVal('fil-p6-sit') || 'a_pagar';   // em conferência só entra se escolhido no filtro
  const unFil = filVal('fil-p6-unesco') || '';
  const ativFil = filVal('fil-atividade'), resFil = filVal('fil-resultado'), fornFil = filVal('fil-fornecedor');
  const vIni = filVal('fil-p6-vini'), vFim = filVal('fil-p6-vfim');
  const mostrar = new Set([...document.querySelectorAll('#fil-p6-mostrar input:checked')].map(i => i.value));
  const soResumo = mostrar.has('so_resumo');
  const verHist = !soResumo && mostrar.has('historico'), verMail = !soResumo && mostrar.has('emails');
  const hoje = p6Hoje();
  const querLanc = sitFil !== 'em_conferencia', querConf = sitFil === 'ambos' || sitFil === 'em_conferencia';

  // 1. lançamentos a pagar de contrato + entregas em conferência + cotação de referência (US$ estimado)
  const [rL, rC, rCot] = await Promise.all([
    querLanc ? db.from('execucao_financeira')
      .select('id,contrato_id,numero_produto,descricao,numero_nf,valor_brl,dt_vencimento,criado_em,tdr_id,situacao')
      .eq('situacao','a_pagar').not('contrato_id','is',null) : { data: [] },
    querConf ? db.from('contratos_produtos_entregas').select(P6_ENT_SEL).eq('situacao','em_conferencia') : { data: [] },
    db.from('cotacoes_usd').select('cotacao,data_ref').order('data_ref',{ascending:false}).limit(1),
  ]);
  if(rL.error) throw rL.error;
  if(rC.error) throw rC.error;
  const lancs = (rL.data || []).filter(l => l.contrato_id && l.situacao === 'a_pagar');
  const entsConf = (rC.data || []).filter(e => e.situacao === 'em_conferencia');
  const cot = Number(rCot.data?.[0]?.cotacao || 0);

  // 2. produtos dos contratos com lançamento a pagar e entregas que geraram esses lançamentos
  const [prodsCtr, entsLanc] = await Promise.all([
    p6Em('contratos_produtos', 'id,contrato_id,numero_produto,descricao,valor_brl,valor_aprovado,pct_aprovado,situacao,dt_vencimento,criado_em', 'contrato_id', lancs.map(l => l.contrato_id)),
    p6Em('contratos_produtos_entregas', P6_ENT_SEL, 'lancamento_id', lancs.map(l => l.id)),
  ]);
  const prodMap = Object.fromEntries(prodsCtr.map(p => [p.id, p]));
  const faltaProd = [...new Set(entsConf.concat(entsLanc).map(e => e.produto_id))].filter(id => !prodMap[id]);
  if(faltaProd.length) (await p6Em('contratos_produtos', 'id,contrato_id,numero_produto,descricao,valor_brl,valor_aprovado,pct_aprovado,situacao,dt_vencimento,criado_em', 'id', faltaProd)).forEach(p => { prodMap[p.id] = p; });
  const entPorLanc = Object.fromEntries(entsLanc.map(e => [e.lancamento_id, e]));

  // itens: lançamento → produto (pela entrega; senão contrato + nº do produto)
  const itens = [], semProduto = [];
  lancs.forEach(l => {
    const e = entPorLanc[l.id];
    const p = e ? prodMap[e.produto_id] : prodsCtr.find(x => x.contrato_id === l.contrato_id && l.numero_produto != null && x.numero_produto === l.numero_produto);
    if(!p) { semProduto.push(l); return; }
    itens.push({ tipo:'a_pagar', lanc:l, prod:p, ent:e || null });
  });
  entsConf.forEach(e => { const p = prodMap[e.produto_id]; if(p) itens.push({ tipo:'em_conferencia', lanc:null, prod:p, ent:e }); });
  if(!itens.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhum produto a pagar${querConf ? ' ou em conferência' : ''}.</div>`;

  // 3. contratos, atividades, TDRs, todas as entregas dos produtos, documentos, e-mails e nomes
  const prodIds = [...new Set(itens.map(i => i.prod.id))];
  const [ctrs, ents, logs, rRes] = await Promise.all([
    p6Em('contratos', 'id,numero,objeto_pt,tipo,status,valor_total_brl,dt_inicio,dt_fim,fornecedor_id,atividade_id,tdr_id', 'id', itens.map(i => i.prod.contrato_id)),
    p6Em('contratos_produtos_entregas', P6_ENT_SEL, 'produto_id', prodIds),
    p6Em('produto_notif_log', 'id,produto_id,entrega_id,evento,total_enviados,falhas,erro,detalhes,enviado_por,criado_em', 'produto_id', prodIds),
    db.from('resultados').select('id,codigo'),
  ]);
  const ctrMap = Object.fromEntries(ctrs.map(c => [c.id, c]));
  const entIds = ents.map(e => e.id);
  const [atvs, tdrs, docs, devsR] = await Promise.all([
    p6Em('atividades', 'id,codigo,nome_pt,resultado_id', 'id', ctrs.map(c => c.atividade_id)),
    p6Em('tdrs', 'id,numero', 'id', ctrs.map(c => c.tdr_id).concat(lancs.map(l => l.tdr_id))),
    p6Em('entrega_documentos', 'entrega_id,arquivo_url,arquivo_nome,tipo_documento', 'entrega_id', entIds),
    verHist && entIds.length ? db.rpc('fn_conf_devolucoes', { p_entregas: entIds }) : { data: [] },
  ]);
  const usuIds = ents.flatMap(e => [e.criado_por, e.despachado_por]).concat(logs.map(l => l.enviado_por));
  const usus = await p6Em('usuarios', 'id,nome_completo', 'id', usuIds);
  const nomeU = id => (usus.find(u => u.id === id) || {}).nome_completo || '';
  const atvMap = Object.fromEntries(atvs.map(a => [a.id, a]));
  const tdrMap = Object.fromEntries(tdrs.map(t => [t.id, t]));
  const resMap = Object.fromEntries((rRes.data || []).map(r => [r.id, r]));
  const fornMap = Object.fromEntries(_fornecedores.map(f => [f.id, f]));
  const entsPorProd = {};
  ents.slice().sort((a, b) => (a.numero_entrega || 0) - (b.numero_entrega || 0)).forEach(e => { (entsPorProd[e.produto_id] = entsPorProd[e.produto_id] || []).push(e); });
  const docsPorEnt = {}; docs.forEach(d => { (docsPorEnt[d.entrega_id] = docsPorEnt[d.entrega_id] || []).push(d); });
  const devsPorEnt = {}; ((devsR && !devsR.error && devsR.data) || []).forEach(d => { (devsPorEnt[d.entrega_id] = devsPorEnt[d.entrega_id] || []).push(d); });
  const logsPorProd = {}; logs.slice().sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em))).forEach(l => { (logsPorProd[l.produto_id] = logsPorProd[l.produto_id] || []).push(l); });

  // completa cada item e aplica os filtros
  let lista = itens.map(it => {
    const p = it.prod, c = ctrMap[p.contrato_id] || {};
    const todas = entsPorProd[p.id] || [];
    // lançamento antigo sem vínculo: a última entrega aprovada do produto
    const ent = it.ent || todas.filter(e => e.situacao === 'aprovada').slice(-1)[0] || null;
    const atv = atvMap[c.atividade_id] || null;
    const lp = logsPorProd[p.id] || [];
    let un = { st:'na', faltam:[] };
    if(it.tipo === 'a_pagar'){
      const ev = ['aprovado','aprovado_parcial','reenvio_unesco'];
      const daEnt = lp.filter(l => ev.includes(l.evento) && ent && l.entrega_id === ent.id);
      un = p6Unesco(daEnt.length ? daEnt : lp.filter(l => ev.includes(l.evento) && !l.entrega_id));
    }
    const venc = it.tipo === 'a_pagar' ? it.lanc.dt_vencimento : p.dt_vencimento;
    const desde = it.tipo === 'a_pagar' ? p6Dia(it.lanc.criado_em) : p6Dia(ent?.conferencia_iniciada_em || ent?.despachado_em);
    const valor = it.tipo === 'a_pagar' ? Number(it.lanc.valor_brl || 0)
      : Number(ent?.valor_entregue || 0) > 0 ? Number(ent.valor_entregue) : (Number(p.valor_aprovado || 0) > 0 ? Number(p.valor_aprovado) : Number(p.valor_brl || 0));
    return Object.assign(it, {
      ent, ctr:c, atv, forn: fornMap[c.fornecedor_id] || null,
      res: atv ? resMap[atv.resultado_id] || null : null,
      tdr: tdrMap[c.tdr_id] || (it.lanc && tdrMap[it.lanc.tdr_id]) || null,
      todas, logs: lp, un, venc, desde, valor, usd: cot > 0 ? valor / cot : null,
      diasVenc: venc ? p6Dias(venc, hoje) : null, diasDesde: desde ? p6Dias(hoje, desde) : null,
    });
  });
  if(ativFil) lista = lista.filter(i => i.ctr.atividade_id === ativFil);
  if(fornFil) lista = lista.filter(i => i.ctr.fornecedor_id === fornFil);
  if(resFil)  lista = lista.filter(i => resNum(i.res?.codigo) === resFil);
  if(sitFil === 'vencidos') lista = lista.filter(i => i.diasVenc != null && i.diasVenc < 0);
  if(vIni) lista = lista.filter(i => i.venc && i.venc >= vIni);
  if(vFim) lista = lista.filter(i => i.venc && i.venc <= vFim);
  if(unFil) lista = lista.filter(i => i.un.st === unFil);
  if(!lista.length) return `<div style="text-align:center;padding:32px;color:var(--cinza-400)">Nenhum produto encontrado com os filtros escolhidos.</div>`;

  // ── textos de apoio ──
  const nomeForn = i => i.forn?.nome || '(fornecedor sem nome visível)';
  const nomeAtv  = i => i.atv ? `${i.atv.codigo} — ${i.atv.nome_pt || ''}` : '(sem atividade)';
  const venceTxt = i => i.diasVenc == null ? '' : i.diasVenc < 0 ? `vencido há ${-i.diasVenc} d` : i.diasVenc === 0 ? 'vence hoje' : `em ${i.diasVenc} d`;
  const semEfeito = (e, dv) => dv.some(d => { const a = d.despacho_anterior; return a && e.despacho_numero && a.numero === e.despacho_numero
    && (!a.em || !e.despachado_em || new Date(a.em).getTime() === new Date(e.despachado_em).getTime()); });
  const docsDe = e => (docsPorEnt[e.id] || []).concat(!(docsPorEnt[e.id] || []).length && e.arquivo_url ? [{ arquivo_url:e.arquivo_url, arquivo_nome:e.arquivo_nome }] : []);

  // histórico: eventos em ordem (entrega, devoluções da conferência, avaliação, conferência, lançamento)
  const historico = i => {
    const ev = [];
    i.todas.forEach(e => {
      const dv = devsPorEnt[e.id] || [];
      const nd = docsDe(e).length;
      ev.push([e.dt_entrega || p6Dia(e.criado_em), `Entrega ${e.numero_entrega} registrada`, nomeU(e.criado_por),
        [e.pct_entregue != null ? `${e.pct_entregue}% entregue` : '', nd ? `${nd} documento(s)` : 'sem documento'].filter(Boolean).join(' · ')]);
      dv.forEach(d => {
        const a = d.despacho_anterior;
        if(a) ev.push([a.data || p6Dia(a.em), `${P6_DEC[a.tipo] || 'Avaliação técnica'} (sem efeito)`, a.por_nome || '', [a.numero, a.texto].filter(Boolean).join(' — ')]);
        ev.push([p6Dia(d.conferido_em), `Conferência (${d.parte === 'matriz' ? 'Matriz' : 'gênero'}) devolveu à avaliação técnica`, d.conferido_por || '', d.justificativa || '']);
      });
      if((e.despacho_numero || !['pendente','em_analise'].includes(e.situacao)) && !semEfeito(e, dv))
        ev.push([e.despacho_data || p6Dia(e.despachado_em), P6_DEC[e.tipo_decisao] || SIT_ENT[e.situacao] || e.situacao, nomeU(e.despachado_por),
          [e.despacho_numero ? 'Despacho ' + e.despacho_numero : '', e.despacho_texto].filter(Boolean).join(' — ')]);
      if(e.situacao === 'em_conferencia') ev.push([p6Dia(e.conferencia_iniciada_em), 'Em conferência da coordenação', '', 'Matriz de Resultados e gênero']);
      if(i.lanc && e.lancamento_id === i.lanc.id) ev.push([p6Dia(i.lanc.criado_em), 'Enviado ao Financeiro (a pagar)', '', fmtBRL(i.lanc.valor_brl)]);
    });
    if(i.lanc && !i.todas.some(e => e.lancamento_id === i.lanc.id)) ev.push([p6Dia(i.lanc.criado_em), 'Lançamento a pagar no Financeiro', '', fmtBRL(i.lanc.valor_brl)]);
    return ev;
  };
  const emails = i => i.logs.map(l => ({
    l, quando: p6DtHr(l.criado_em), evento: P6_EVT[l.evento] || l.evento, por: nomeU(l.enviado_por),
    dest: Array.isArray(l.detalhes) ? l.detalhes : null,
  }));

  // ── corpo ──
  const N = 9;
  const det = (rot, html) => html ? `<div><span class="rep-det-lbl">${esc(rot)}</span>${html}</div>` : '';
  const linhaItem = i => {
    const p = i.prod, c = i.ctr, e = i.ent;
    const terceira = agr === 'fornecedor' ? `<td><span class="mono">${esc(i.atv?.codigo || '—')}</span></td>`
      : agr === 'atividade' ? `<td>${esc(nomeForn(i))}</td>` : `<td><span class="mono">${esc(i.tdr?.numero || '—')}</span></td>`;
    const dd = e ? docsDe(e) : [];
    const grade = [
      det('Objeto do contrato', esc(c.objeto_pt || '—')),
      det('Contrato', [tipoCont(c.tipo), SIT_CONT[c.status] || esc(c.status || ''), c.valor_total_brl != null ? 'total ' + fmtBRL(c.valor_total_brl) : '',
        c.dt_inicio || c.dt_fim ? `vigência ${fmtDt(c.dt_inicio)} a ${fmtDt(c.dt_fim)}` : '', i.tdr ? 'TDR ' + esc(i.tdr.numero) : 'sem TDR'].filter(Boolean).join(' · ')),
      det('Produto', [p.valor_brl != null ? 'contratado ' + fmtBRL(p.valor_brl) : '', Number(p.valor_aprovado || 0) > 0 ? 'aprovado ' + fmtBRL(p.valor_aprovado) + (p.pct_aprovado != null ? ` (${p.pct_aprovado}%)` : '') : '',
        p.dt_vencimento ? 'prazo ' + fmtDt(p.dt_vencimento) : '', i.res ? 'resultado ' + esc(i.res.codigo) : ''].filter(Boolean).join(' · ')),
      e ? det('Entrega', [`nº ${e.numero_entrega}`, e.dt_entrega ? fmtDt(e.dt_entrega) : '', nomeU(e.criado_por) ? 'por ' + esc(nomeU(e.criado_por)) : '',
        e.pct_entregue != null ? `${e.pct_entregue}% entregue` : ''].filter(Boolean).join(' · ')) : det('Entrega', 'sem entrega ligada ao lançamento'),
      e ? det('Avaliação técnica', [esc(P6_DEC[e.tipo_decisao] || ''), e.despacho_numero ? 'despacho ' + esc(e.despacho_numero) : '', e.despacho_data ? fmtDt(e.despacho_data) : '',
        nomeU(e.despachado_por) ? 'por ' + esc(nomeU(e.despachado_por)) : ''].filter(Boolean).join(' · ') || '—') : '',
      e?.nota_tecnica_url ? det('Nota técnica', `<a href="#" data-arquivo="${esc(e.nota_tecnica_url)}">${esc(e.nota_tecnica_nome || 'Nota técnica')}</a>`) : '',
      dd.length ? det('Documentos da entrega', dd.map(d => `<a href="#" data-arquivo="${esc(d.arquivo_url)}">${esc(d.arquivo_nome || d.tipo_documento || 'arquivo')}</a>`).join(' · ')) : '',
      i.lanc ? det('Financeiro', [`lançado em ${p6DtHr(i.lanc.criado_em)}`, i.lanc.numero_nf ? (/^\s*nf/i.test(i.lanc.numero_nf) ? '' : 'NF ') + esc(i.lanc.numero_nf) : 'sem NF informada', esc(i.lanc.descricao || '')].filter(Boolean).join(' · '))
        : det('Conferência', `iniciada em ${e?.conferencia_iniciada_em ? p6DtHr(e.conferencia_iniciada_em) : '—'}; o lançamento a pagar nasce quando a Matriz e o gênero forem conferidos`),
      i.un.faltam.length && i.un.st !== 'na' ? det('E-mail à UNESCO', 'não recebeu: ' + esc(i.un.faltam.join(', '))) : '',
    ].filter(Boolean).join('');
    let extra = '';
    // histórico e e-mails: uma linha por evento, fora do grupo do produto (podem continuar na página seguinte)
    const sub = (rot, linhas, vazio) => `<tr class="rep-det"><td colspan="${N}" style="background:transparent"><span class="rep-det-lbl">${esc(rot)}</span>${linhas.length ? '' : esc(vazio)}</td></tr>`
      + linhas.map(h => `<tr class="rep-det"><td colspan="${N}" style="padding-left:18px;background:transparent">${h}</td></tr>`).join('');
    if(verHist) extra += sub('Histórico do produto · Contrato ' + (c.numero || '') + ' · Produto #' + (p.numero_produto ?? ''), historico(i).map(x =>
      `<span class="mono">${x[0] ? fmtDt(x[0]) : '—'}</span> · <b>${esc(x[1])}</b>${x[2] ? ' · ' + esc(x[2]) : ''}${x[3] ? ` — ${esc(x[3])}` : ''}`), 'sem registro');
    if(verMail) extra += sub('E-mails de envio', emails(i).map(x =>
      `<span class="mono">${esc(x.quando)}</span> · <b>${esc(x.evento)}</b>${x.por ? ' · por ' + esc(x.por) : ''} · ${x.dest
        ? x.dest.map(d => `${d.ok ? 'enviado' : '<b style="color:#991B1B">FALHOU</b>'} para ${esc(P6_DEST[d.tipo] || d.tipo || '—')}${d.para ? ' (' + esc(d.para) + ')' : ''}${(d.tentativas || 1) > 1 ? `, ${d.tentativas} tentativas` : ''}${d.ok ? '' : ': ' + esc(d.erro || 'erro desconhecido')}`).join('; ')
        : `${x.l.total_enviados || 0} enviado(s)${x.l.falhas ? `, ${x.l.falhas} falha(s)` : ''}${x.l.erro ? ' — ' + esc(x.l.erro) : ''} (envio anterior ao registro por destinatário)`}`), 'nenhum e-mail registrado');
    return `<tbody class="rep-grupo"><tr class="rep-mae">
        <td class="c-min"><span class="mono">${esc(c.numero || '—')}</span><span class="rep-sub">Produto #${esc(p.numero_produto ?? '—')}</span></td>
        <td>${esc(p.descricao || '—')}</td>
        ${terceira}
        <td>${p6Selo(P6_SIT, i.tipo)}</td>
        <td class="c-min"><span class="mono">${i.desde ? fmtDt(i.desde) : '—'}</span>${i.diasDesde != null ? `<span class="rep-sub">há ${i.diasDesde} d</span>` : ''}</td>
        <td class="c-min"><span class="mono">${i.venc ? fmtDt(i.venc) : '—'}</span>${i.venc ? `<span class="rep-sub"${i.diasVenc < 0 ? ' style="color:#991B1B"' : ''}>${venceTxt(i)}</span>` : ''}</td>
        <td class="mono" style="text-align:right">${fmtBRL(i.valor)}</td>
        <td class="mono" style="text-align:right">${i.usd != null ? '≈ ' + usd2(i.usd) : '—'}</td>
        <td>${p6Selo(P6_UN, i.un.st)}</td>
      </tr><tr class="rep-det"><td colspan="${N}"><div class="rep-det-grade" style="margin-top:0;padding-top:0;border-top:0">${grade}</div></td></tr></tbody>${extra ? `<tbody>${extra}</tbody>` : ''}`;
  };
  const soma = l => l.reduce((s, i) => s + i.valor, 0);
  const tabela = l => `<table class="rep-tbl">
      <thead><tr><th>Contrato</th><th>Produto</th><th>${agr === 'fornecedor' ? 'Atividade' : agr === 'atividade' ? 'Fornecedor' : 'TDR'}</th><th>Situação</th>
        <th>Desde</th><th>Vencimento</th><th style="text-align:right">Valor R$</th><th style="text-align:right">US$</th><th>UNESCO</th></tr></thead>
      ${l.map(linhaItem).join('')}
      <tfoot><tr><td colspan="6">${l.length} produto(s)</td><td class="mono" style="text-align:right">${fmtBRL(soma(l))}</td>
        <td class="mono" style="text-align:right">${cot > 0 ? '≈ ' + usd2(soma(l) / cot) : '—'}</td><td></td></tr></tfoot>
    </table>`;
  const agrupar = (l, chave, rot) => {
    const m = new Map();
    l.forEach(i => { const k = chave(i); if(!m.has(k)) m.set(k, { rot: rot(i), itens: [] }); m.get(k).itens.push(i); });
    return [...m.values()].sort((a, b) => String(a.rot).localeCompare(String(b.rot), 'pt-BR', { numeric:true }));
  };
  const ordem = (a, b) => String(a.venc || '9999').localeCompare(String(b.venc || '9999')) || String(a.ctr.numero).localeCompare(String(b.ctr.numero)) || (a.prod.numero_produto || 0) - (b.prod.numero_produto || 0);
  lista.sort(ordem);
  const resumoGrupo = g => `${g.itens.length} produto(s) · ${fmtBRL(soma(g.itens))}`;
  let secoes;
  if(agr === 'ambos'){
    secoes = agrupar(lista, i => i.atv?.id || '-', nomeAtv).map(g => `<div class="rep-secao">
      <div class="rep-secao-titulo">${esc(g.rot)} <span class="rep-sm">· ${resumoGrupo(g)}</span></div>
      ${agrupar(g.itens, i => i.ctr.fornecedor_id || '-', nomeForn).map(s => `<h5 class="rep-secao-titulo" style="font-size:11px;margin-top:10px">${esc(s.rot)} <span class="rep-sm">· ${resumoGrupo(s)}</span></h5>${tabela(s.itens)}`).join('')}
    </div>`).join('');
  } else {
    secoes = agrupar(lista, agr === 'atividade' ? (i => i.atv?.id || '-') : (i => i.ctr.fornecedor_id || '-'), agr === 'atividade' ? nomeAtv : nomeForn)
      .map(g => `<div class="rep-secao"><div class="rep-secao-titulo">${esc(g.rot)} <span class="rep-sm">· ${resumoGrupo(g)}</span></div>${tabela(g.itens)}</div>`).join('');
  }

  // ── números do topo ──
  const aPagar = lista.filter(i => i.tipo === 'a_pagar'), emConf = lista.filter(i => i.tipo === 'em_conferencia');
  const venc = aPagar.filter(i => i.diasVenc != null && i.diasVenc < 0), em30 = aPagar.filter(i => i.diasVenc != null && i.diasVenc >= 0 && i.diasVenc <= 30);
  const esperas = lista.filter(i => i.diasDesde != null).map(i => i.diasDesde);
  const unNao = aPagar.filter(i => i.un.st !== 'sim').length;
  const stats = `<div class="rep-stats rep-stats-4">
    <div class="rep-stat"><div class="rep-stat-lbl">A pagar no Financeiro</div><div class="rep-stat-val">${fmtBRL(soma(aPagar))}</div>
      <div class="rep-stat-sub">${aPagar.length} produto(s)${cot > 0 ? ' · ≈ ' + usd2(soma(aPagar) / cot) : ''}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Em conferência da coordenação</div><div class="rep-stat-val">${fmtBRL(soma(emConf))}</div>
      <div class="rep-stat-sub">${querConf ? emConf.length + ' produto(s), ainda sem lançamento' : 'escolha no filtro Situação para incluir'}</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Vencidos</div><div class="rep-stat-val"${venc.length ? ' style="color:var(--erro)"' : ''}>${venc.length}</div>
      <div class="rep-stat-sub">${fmtBRL(soma(venc))} · ${em30.length} vencem em 30 dias (${fmtBRL(soma(em30))})</div></div>
    <div class="rep-stat"><div class="rep-stat-lbl">Aguardando (média)</div><div class="rep-stat-val">${esperas.length ? Math.round(esperas.reduce((s, d) => s + d, 0) / esperas.length) : 0} dias</div>
      <div class="rep-stat-sub">mais antigo: ${esperas.length ? Math.max(...esperas) : 0} dias · ${unNao} a pagar sem e-mail completo à UNESCO</div></div>
  </div>`;
  // resumo: contagem e uma linha por produto (fornecedor, contrato e produto, valor), na mesma ordem dos grupos
  const ordemResumo = agrupar(lista, agr === 'fornecedor' ? (i => i.ctr.fornecedor_id || '-') : (i => i.atv?.id || '-'), agr === 'fornecedor' ? nomeForn : nomeAtv)
    .flatMap(g => agr === 'ambos' ? agrupar(g.itens, i => i.ctr.fornecedor_id || '-', nomeForn).flatMap(x => x.itens) : g.itens);
  const resumo = `<div class="rep-secao">
    <div class="rep-secao-titulo">Resumo <span class="rep-sm">· ${aPagar.length} produto(s) a pagar · ${fmtBRL(soma(aPagar))}${emConf.length ? ` · ${emConf.length} em conferência · ${fmtBRL(soma(emConf))}` : ''}</span></div>
    <table class="rep-tbl">
      <thead><tr><th style="width:4%">Nº</th><th>Fornecedor</th><th>Contrato e produto</th>${agr !== 'fornecedor' ? '<th>Atividade</th>' : ''}<th>Vencimento</th><th style="text-align:right">Valor R$</th></tr></thead>
      <tbody>${ordemResumo.map((i, n) => `<tr>
        <td class="mono">${n + 1}</td><td>${esc(nomeForn(i))}</td>
        <td><span class="mono">${esc(i.ctr.numero || '—')}</span> · Produto #${esc(i.prod.numero_produto ?? '—')}${i.tipo === 'em_conferencia' ? ' <span class="rep-sm">(em conferência)</span>' : ''}</td>
        ${agr !== 'fornecedor' ? `<td class="mono">${esc(i.atv?.codigo || '—')}</td>` : ''}
        <td class="mono">${i.venc ? fmtDt(i.venc) : '—'}</td><td class="mono" style="text-align:right">${fmtBRL(i.valor)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="${agr !== 'fornecedor' ? 5 : 4}">${lista.length} produto(s)</td><td class="mono" style="text-align:right">${fmtBRL(soma(lista))}</td></tr></tfoot>
    </table></div>`;
  const filtrosTxt = [vIni || vFim ? `Vencimento: ${vIni ? fmtDt(vIni) : 'início'} a ${vFim ? fmtDt(vFim) : 'sem limite'}` : ''].filter(Boolean).join(' · ');

  // ── dados planos para planilha/CSV ──
  const abas = [['Produtos', ['Situação','Fornecedor','Atividade','Nome da atividade','Resultado','TDR','Contrato','Objeto do contrato','Tipo de contrato','Situação do contrato',
      'Valor do contrato (R$)','Produto nº','Descrição do produto','Valor do produto (R$)','Valor aprovado (R$)','% aprovado','Entrega nº','Data da entrega','Registrada por','% entregue',
      'Decisão técnica','Despacho','Data do despacho','Avaliado por','Nota técnica','Documentos','Desde','Dias aguardando','Vencimento','Dias para vencer','Valor (R$)','US$ estimado',
      'NF','Descrição do lançamento','E-mail à UNESCO','Caixas da UNESCO sem o e-mail'],
    lista.map(i => { const e = i.ent || {}, c = i.ctr, p = i.prod; return [P6_SIT[i.tipo][0], i.forn?.nome || '', i.atv?.codigo || '', i.atv?.nome_pt || '', i.res?.codigo || '',
      i.tdr?.numero || '', c.numero || '', c.objeto_pt || '', TIPO_CONT[c.tipo] || c.tipo || '', SIT_CONT[c.status] || c.status || '', p6Num(c.valor_total_brl),
      p.numero_produto ?? '', p.descricao || '', p6Num(p.valor_brl), p6Num(p.valor_aprovado), p6Num(p.pct_aprovado), e.numero_entrega ?? '', e.dt_entrega ? fmtDt(e.dt_entrega) : '',
      nomeU(e.criado_por), p6Num(e.pct_entregue), P6_DEC[e.tipo_decisao] || '', e.despacho_numero || '', e.despacho_data ? fmtDt(e.despacho_data) : '', nomeU(e.despachado_por),
      e.nota_tecnica_nome || '', (i.ent ? docsDe(i.ent) : []).map(d => d.arquivo_nome || d.tipo_documento || '').join('; '), i.desde ? fmtDt(i.desde) : '', i.diasDesde ?? '',
      i.venc ? fmtDt(i.venc) : '', i.diasVenc ?? '', p6Num(i.valor), p6Num(i.usd), i.lanc?.numero_nf || '', i.lanc?.descricao || '', P6_UN[i.un.st][0], i.un.faltam.join('; ')]; })]];
  if(verHist) abas.push(['Histórico', ['Contrato','Produto nº','Data','Evento','Quem','Detalhe'],
    lista.flatMap(i => historico(i).map(x => [i.ctr.numero || '', i.prod.numero_produto ?? '', x[0] ? fmtDt(x[0]) : '', x[1], x[2], x[3]]))]);
  if(verMail) abas.push(['E-mails', ['Contrato','Produto nº','Data e hora','Evento','Enviado por','Destinatário','E-mail','Resultado','Tentativas','Erro'],
    lista.flatMap(i => emails(i).flatMap(x => x.dest
      ? x.dest.map(d => [i.ctr.numero || '', i.prod.numero_produto ?? '', x.quando, x.evento, x.por, P6_DEST[d.tipo] || d.tipo || '', d.para || '', d.ok ? 'Enviado' : 'Falhou', d.tentativas || 1, d.ok ? '' : (d.erro || '')])
      : [[i.ctr.numero || '', i.prod.numero_produto ?? '', x.quando, x.evento, x.por, '(sem registro por destinatário)', '', `${x.l.total_enviados || 0} enviado(s), ${x.l.falhas || 0} falha(s)`, '', x.l.erro || '']]))]);
  _p6 = { abas };

  return `${filtrosTxt ? `<p class="rep-sm" style="margin:0 0 10px">${esc(filtrosTxt)}</p>` : ''}${stats}${resumo}${soResumo ? '' : secoes}
  <p style="font-size:10px;color:var(--cinza-500);margin-top:8px">A pagar = lançamento do Financeiro ainda não pago, ligado ao produto pela entrega que o gerou
  (lançamento antigo sem o vínculo: pelo contrato e nº do produto). "Desde" = data do lançamento (a pagar) ou do início da conferência da coordenação.
  Em conferência = aprovado na avaliação técnica, aguardando a conferência da Matriz e de gênero; o valor é o previsto e o lançamento só nasce ao concluir.
  US$ estimado pela cotação de referência mais recente${cot > 0 ? ` (R$ ${cot.toLocaleString('pt-BR',{minimumFractionDigits:4})})` : ' (indisponível)'}; o valor oficial é o câmbio da UNESCO no pagamento.
  E-mail à UNESCO = as caixas da UNESCO receberam o e-mail de aprovação desta entrega (mesma regra do botão "Reenviar à UNESCO").
  ${semProduto.length ? `Ficaram de fora ${semProduto.length} lançamento(s) a pagar de contrato sem produto (ex.: indenização de rescisão), somando ${fmtBRL(semProduto.reduce((s, l) => s + Number(l.valor_brl || 0), 0))}.` : ''}
  Só entra o que o seu perfil tem acesso para ver.</p>`;
}
