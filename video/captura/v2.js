// Dados FICTÍCIOS das telas novas do vídeo v2 (leitura da entrega, conferência, tarefas por e-mail,
// presença, documento do TDR, proposta da auditoria, monitoramento, linha do tempo e API).
// Nenhum nome, CPF, e-mail ou contrato real: pessoas, empresas e números foram inventados.
'use strict'
const D = require('./extras.js')
const B = D.base, U = D.U, { id, dia, ts } = D

const forn = fid => B.fornecedores.find(f => f.id === fid) || {}
const ctr = cid => B.contratos.find(c => c.id === cid) || {}
const atv = aid => B.atividades.find(a => a.id === aid) || {}
const nome = uid => (B.usuarios.find(u => u.id === uid) || {}).nome_completo

// ── produtos escolhidos ────────────────────────────────────────────────────
const P_AN = B.contratos_produtos.find(p => p.situacao === 'em_analise')
const P_PEN = B.contratos_produtos.find(p => p.situacao === 'pendente')
const P_CF = B.contratos_produtos.filter(p => p.situacao === 'aprovado')[1]
P_CF.situacao = 'em_conferencia'
const E_AN = B.contratos_produtos_entregas.find(e => e.produto_id === P_AN.id)
let E_CF = B.contratos_produtos_entregas.find(e => e.produto_id === P_CF.id)
E_CF.situacao = 'em_conferencia'; E_CF.despachado_por = U.julia; E_CF.despachado_em = ts(-2)
const C_AN = ctr(P_AN.contrato_id), C_CF = ctr(P_CF.contrato_id)

const ITENS = [
  ['i1', 'Caracterização das comunidades das duas APAs (população, renda e acesso a serviços)', 'conteudo', 'Item 4.2 — caracterização socioeconômica das comunidades', 6],
  ['i2', 'Mapa das localidades visitadas, com a rota das equipes de campo', 'anexo', 'mapa temático das localidades visitadas', 7],
  ['i3', 'Resultados do questionário aplicado (amostra mínima de 200 domicílios)', 'conteudo', 'amostra mínima de 200 (duzentos) domicílios', 7],
  ['i4', 'Registro fotográfico das oficinas comunitárias', 'anexo', 'registro fotográfico das oficinas', 8],
  ['i5', 'Relatório assinado eletronicamente pelo responsável técnico', 'assinatura', 'assinado pelo responsável técnico', 9],
]
const fichaVig = {
  id: id('f1'), versao: 2, origem: 'ia', titulo: 'Relatório de diagnóstico', confirmado_por: 'Júlia Prado', confirmado_em: ts(-12),
  objetivo: 'Relatório com o diagnóstico socioeconômico das comunidades das APAs, com mapa, resultados do questionário e registro das oficinas.',
  itens: ITENS.map(([iid, texto, tipo, trecho, pg]) => ({ id: iid, texto, tipo, obrigatorio: true,
    fonte: { doc: tipo === 'assinatura' ? 'contrato' : 'tdr', pagina: pg, trecho, conferido: true } })),
  formatos: ['pdf'], exige_assinatura: true, prazo_texto: '90 dias após a assinatura',
  anexos: [{ tipo: 'mapa', descricao: 'Mapa das localidades visitadas' }, { tipo: 'fotos', descricao: 'Registro fotográfico das oficinas' }],
  palavras_chave: ['diagnóstico', 'comunidades', 'APA', 'questionário'],
  fontes: [{ nome: 'TDR 3.2.1-001 (Word)' }, { nome: 'Contrato ' + C_AN.numero + ' (PDF)' }],
}
const fichaDe = pid => {
  const p = B.contratos_produtos.find(x => x.id === pid) || P_AN, c = ctr(p.contrato_id)
  return { permissoes: { ver_ficha: true, editar_ficha: true }, vigente: Object.assign({}, fichaVig, { titulo: p.descricao.replace(/^Produto \d+ — /, '') }), proposta: null,
    produto: { numero: p.numero_produto, descricao: p.descricao, contrato_numero: c.numero, tdr_numero: '3.2.1-001' } }
}
const VERED = [['atende', 'O relatório traz a caracterização das 14 localidades, com população, renda e acesso a saúde e escola.', 'Foram caracterizadas 14 localidades nas duas APAs, com 3.812 moradores', 12],
  ['atende', 'O mapa das localidades está no anexo B, com a rota das equipes.', 'Anexo B — Mapa das localidades visitadas e rotas de campo', 41],
  ['parcial', 'O relatório informa 186 domicílios, abaixo do mínimo de 200 pedido no TDR.', 'foram aplicados 186 questionários válidos', 18],
  ['atende', 'Há 24 fotos das oficinas, com data e local.', 'Registro fotográfico das oficinas comunitárias realizadas', 44],
  ['atende', 'O PDF traz a assinatura eletrônica do responsável técnico.', 'Documento assinado eletronicamente por Mariana Teles', 46]]
const parecer = {
  permissoes: { avaliar: true, refazer_parecer: true, gerar_parecer: true }, ficha_vigente: true,
  parecer: { situacao: 'concluido', criado_em: ts(-1), ficha: { versao: 2 }, custo_usd: 0.41, calibracao: false,
    objeto: { veredito: 'dentro', motivo: 'O arquivo é o relatório de diagnóstico deste contrato.', trecho: 'Produto 2 — Relatório de diagnóstico socioambiental', arquivo: 'Relatorio_Produto_2.pdf', pagina: 1, trecho_conferido: true },
    resumo: 'Atende a 4 dos 5 itens da ficha. A amostra do questionário ficou abaixo do mínimo pedido no TDR.',
    verificacoes: [{ nivel: 'info', msg: 'Nenhum arquivo igual ou parecido com entregas anteriores.' }, { nivel: 'info', msg: 'Assinatura eletrônica encontrada no PDF.' }],
    itens: ITENS.map(([iid, texto], i) => ({ item_id: iid, texto, obrigatorio: true, veredito: VERED[i][0], motivo: VERED[i][1], trecho: VERED[i][2],
      arquivo: 'Relatorio_Produto_2.pdf', pagina: VERED[i][3], trecho_conferido: true })),
    pontos_atencao: ['Pedir a justificativa da amostra menor (186 de 200 domicílios) ou a complementação.'], nao_lidos: [] },
  avaliacoes: [{ item_id: 'i1', concorda: true, por: 'Júlia Prado' }, { item_id: 'i3', concorda: true, por: 'Júlia Prado', nota: 'Vou pedir a complementação no despacho.' }],
  triagem: null,
}

// ── conferência da coordenação ─────────────────────────────────────────────
const IND = B.matriz_itens.slice(0, 6).map((m, i) => ({ id: m.id, produto_codigo: m.produto_codigo, posicao: i + 1, resultado: m.resultado || 4,
  indicador: m.indicador, unidade: i === 0 ? 'pessoas' : m.unidade || 'unidade' }))
const confDet = {
  entrega: { id: E_CF.id, situacao: 'em_conferencia', despachado_por: 'Júlia Prado', despachado_em: ts(-2), despacho_numero: 'Despacho 0412/2026',
    tipo_decisao: 'aprovacao_total', valor_entregue: P_CF.valor_brl, arquivo_url: '/x', arquivo_nome: 'Relatorio_oficinas.pdf', nota_tecnica_url: '/x', nota_tecnica_nome: 'Nota Técnica 118/2026' },
  produto: { numero_produto: P_CF.numero_produto, descricao: 'Oficinas de formação de agentes ambientais' },
  contrato: { numero: C_CF.numero, fornecedor: forn(C_CF.fornecedor_id).nome, atividade: atv(C_CF.atividade_id).codigo + ' · ' + atv(C_CF.atividade_id).nome_pt },
  bloqueio: { matriz: 'A Matriz de Resultados é conferida por outra pessoa designada.', genero: null },
  conferencias: [{ ativo: true, decisao: 'concluida', parte: 'matriz', por: 'Carlos Menezes', em: ts(-1), sem_contribuicao: false }],
  contribuicoes: [{ id: id('cc'), matriz_item_id: IND[0].id, valor: 42, status: 'confirmado', indicador: IND[0].indicador, unidade: 'pessoas', criado_por: 'Júlia Prado' }],
  indicadores: IND, valores_pessoas: [42], documentos: [{ url: '/x', tipo: 'Lista de presença' }],
}
const sugGenero = { ok: true, lidos: [{ nome: 'Relatorio_oficinas.pdf' }, { nome: 'Lista_de_presenca.pdf' }, { nome: 'Nota Técnica 118/2026' }], nao_lidos: [],
  sugestao: { marcador: 2, justificativa: 'As oficinas reservaram vagas para mulheres e trataram da renda das extrativistas.',
    evidencia: 'metade das vagas foi reservada para mulheres das comunidades', pessoas: { mulheres: 24, homens: 18, outro: 0, nao_informado: 0, fonte: 'Lista de presença, coluna "Sexo", p. 2–4' },
    observacao_pessoas: 'A contagem vem da coluna de sexo da lista; nomes não foram usados.', resumo: 'Marcador 2 com 42 pessoas (24 mulheres e 18 homens), igual ao indicador da Matriz.' } }

Object.assign(B.__rpc, {
  fn_ficha_produto: fichaDe(P_AN.id),
  fn_parecer_entrega: parecer,
  fn_aderencia_permissoes: { ver_ficha: true, editar_ficha: true, ver_parecer: true, gerar_parecer: true, refazer_parecer: true, avaliar: true, fornecedor: false },
  fn_triagem_comparar: [{ chave: 'a', identicos: [], semelhantes: [] }],
  fn_conf_resumo: { aprovadas: 18, aprovadas_completas: 12, minhas_partes: ['genero'] },
  fn_conf_fila: [{ entrega_id: E_CF.id, partes: { matriz: true, genero: false }, bloqueio: { matriz: 'outra pessoa', genero: null } }],
  fn_conf_detalhe: confDet,
})

// ── tarefas: e-mail vira comentário, subtarefa do fornecedor, reunião com presença ──
const T_EMAIL = B.tarefas[0], T_REU = B.tarefas[3]
const F_SUB = B.fornecedores[1]
Object.assign(T_EMAIL, { titulo: 'Ajustar o mapa de uso do solo do Produto 3', descricao: 'Revisar a legenda e a escala do mapa entregue no Produto 3 e devolver a versão corrigida.',
  responsaveis: [U.ana, U.igor], fornecedor_id: F_SUB.id, status: 'em_andamento' })
Object.assign(T_REU, { titulo: 'Reunião com as cooperativas de castanha', dt_prazo: dia(0),
  dados_tipo: { inicio: '2026-11-24T09:00', fim: '2026-11-24T11:00', formato: 'Presencial', local: 'Sede da cooperativa, Xapuri', pauta: 'Preço da safra e boas práticas de coleta' } })
B.tarefa_tipos = [{ codigo: 'outras', nome: 'Outras', ativo: true, ordem: 9, campos: [] },
  { codigo: 'reuniao', nome: 'Reunião / convite', ativo: true, ordem: 1, cor: '#2563EB', campos: [
    { chave: 'inicio', rotulo: 'Início', tipo: 'datetime', obrigatorio: true, define_prazo: true }, { chave: 'fim', rotulo: 'Término', tipo: 'datetime' },
    { chave: 'formato', rotulo: 'Formato', tipo: 'select', opcoes: ['Presencial', 'Online', 'Híbrida'], obrigatorio: true },
    { chave: 'local', rotulo: 'Local', tipo: 'text' }, { chave: 'pauta', rotulo: 'Pauta', tipo: 'textarea' }] }]
const CK1 = id('ck'), CK2 = id('ck'), CM1 = id('cm'), CM2 = id('cm'), CM3 = id('cm')
B.tarefa_checklist = [
  { id: CK1, tarefa_id: T_EMAIL.id, descricao: 'Enviar o mapa corrigido (legenda e escala 1:50.000)', concluida: false, ordem: 1, responsavel_fornecedor_id: F_SUB.id, dt_prazo: dia(3), criado_em: ts(-3) },
  { id: CK2, tarefa_id: T_EMAIL.id, descricao: 'Conferir a nova versão com a camada do CAR', concluida: false, ordem: 2, responsavel_usuario_id: U.igor, dt_prazo: dia(5), criado_em: ts(-3) },
  { id: id('ck'), tarefa_id: T_EMAIL.id, descricao: 'Apontar as correções no mapa entregue', concluida: true, ordem: 0, responsavel_usuario_id: U.ana, criado_em: ts(-4) }]
B.tarefa_comentarios = [
  { id: CM1, tarefa_id: T_EMAIL.id, corpo: 'Enviei a subtarefa à Geoterra com o mapa marcado em anexo.', autor_id: U.ana, origem: 'painel', criado_em: ts(-3) },
  { id: CM2, tarefa_id: T_EMAIL.id, corpo: 'Bom dia! Segue o mapa com a legenda revista e a escala 1:50.000. Ficamos à disposição.', autor_fornecedor_id: F_SUB.id, checklist_id: CK1, origem: 'email', criado_em: ts(-0.2) },
  { id: CM3, tarefa_id: T_EMAIL.id, corpo: 'Recebido. Confiro hoje à tarde com a camada do CAR.', autor_id: U.igor, origem: 'email', criado_em: ts(-0.1) }]
B.tarefa_anexos = [
  { id: id('ax'), tarefa_id: T_EMAIL.id, arquivo_nome: 'mapa_uso_solo_v2.pdf', arquivo_url: '/x', comentario_id: CM2, checklist_id: CK1, criado_em: ts(-0.2), enviado_por: null },
  { id: id('ax'), tarefa_id: T_EMAIL.id, arquivo_nome: 'mapa_marcado_correcoes.pdf', arquivo_url: '/x', comentario_id: CM1, criado_em: ts(-3), enviado_por: U.ana }]
B.tarefa_historico = [
  { id: id('th'), tarefa_id: T_EMAIL.id, tipo: 'comentario_fornecedor', usuario_id: null, detalhes: { fornecedor: F_SUB.nome }, criado_em: ts(-0.2) },
  { id: id('th'), tarefa_id: T_EMAIL.id, tipo: 'subtarefa_resp', usuario_id: U.ana, criado_em: ts(-3) },
  { id: id('th'), tarefa_id: T_EMAIL.id, tipo: 'criacao', usuario_id: U.ana, criado_em: ts(-4) }]
B.vw_tarefa_progresso = B.tarefas.map(t => ({ tarefa_id: t.id, total: 3, feitas: Math.round(3 * (t.progresso || 0) / 100), pct: t.progresso || 0 }))
B.tarefa_participantes = [{ tarefa_id: T_EMAIL.id, usuario_id: U.ana, papel: 'responsavel' }, { tarefa_id: T_EMAIL.id, usuario_id: U.igor, papel: 'responsavel' },
  { tarefa_id: T_EMAIL.id, usuario_id: U.carlos, papel: 'observador' }, { tarefa_id: T_REU.id, usuario_id: U.ana, papel: 'responsavel' }, { tarefa_id: T_REU.id, usuario_id: U.julia, papel: 'observador' }]
T_EMAIL.participantes = B.tarefa_participantes.filter(p => p.tarefa_id === T_EMAIL.id); T_REU.participantes = B.tarefa_participantes.filter(p => p.tarefa_id === T_REU.id)
B.tarefa_email_recebidos = []

const LISTA = id('pl'), TOKEN = 'k7Qe2vXo9Lm4Rt8sB1nYc6Wd'
const ASS = [['Maria das Graças Souza', 'mulher', 'parda', '40_49', true], ['João Batista Lima', 'homem', 'parda', '50_59', true], ['Raimunda Oliveira', 'mulher', 'indigena', '30_39', true],
  ['Francisco Alves', 'homem', 'preta', '25_29', false], ['Antônia Ferreira', 'mulher', 'parda', '60_mais', true], ['Igor Albuquerque', 'homem', 'branca', '30_39', true]]
Object.assign(B.__rpc, {
  fn_presenca_da_tarefa: { id: LISTA, aberta: true, abre_em: '2026-11-24T13:45:00Z', fecha_em: '2026-11-24T18:00:00Z', assinaturas: 18, convidados: 14, convidados_assinaram: 12,
    email_enviado_em: '2026-11-24T14:10:00Z', pode_gerir: true, token: TOKEN },
  fn_presenca_detalhe: { lista: { id: LISTA, token: TOKEN, aberta: true, abre_em: '2026-11-24T13:45:00Z', fecha_em: '2026-11-24T18:00:00Z' }, tarefa: { titulo: T_REU.titulo, codigo: T_REU.codigo },
    assinaturas: ASS.map(([n, s, r, f, c], i) => ({ id: 'as' + i, nome: n, sexo_genero: s, cor_raca: r, faixa_etaria: f, convidado_inicial: c, imagem: 'sim', criado_em: ts(-0.01 * i) })) },
  fn_presenca_contagem: 18,
  fn_presenca_painel: { indicadores: { reunioes_realizadas: 9, presencas: 164, pessoas: 97, convidados: 120, convidados_assinaram: 98, internos: 41, externos: 123, sem_convite: 23, sem_imagem: 4,
      sexo: { mulher: 88, homem: 72, prefere_nao_responder: 4 }, raca: { parda: 96, branca: 31, preta: 19, indigena: 14, prefere_nao_responder: 4 },
      faixa: { '18_24': 14, '25_29': 21, '30_39': 46, '40_49': 39, '50_59': 27, '60_mais': 17 } },
    reunioes: [['Reunião com as cooperativas de castanha', 0, 18, 14, 12, 3], ['Oficina de boas práticas de coleta', -6, 27, 20, 18, 6], ['Comitê gestor da APA', -13, 22, 25, 21, 1],
      ['Devolutiva do diagnóstico — Lago Azul', -20, 34, 22, 19, 9], ['Alinhamento com a UNESCO', -27, 9, 10, 9, 0]].map(([t, d, a, c, ca, se], i) => ({
      id: i ? id('pl') : LISTA, titulo: t, codigo: 'TR-0' + (43 - i * 3), atividade: B.atividades[i + 3].codigo, inicio: new Date(Date.parse('2026-11-24T14:00:00Z') + d * 864e5).toISOString(),
      formato: i === 4 ? 'Online' : 'Presencial', assinaturas: a, convidados: c, convidados_assinaram: ca, sem_convite: se, sem_imagem: i === 1 ? 2 : 0, pode_gerir: true,
      aberta: i === 0, encerrada_em: i ? ts(d + 0.1) : null, abre_em: ts(d), fecha_em: ts(d + 0.1) })) },
  fn_publico_presenca_lista: { encontrado: true, codigo: T_REU.codigo, titulo: T_REU.titulo, inicio: '2026-11-24T09:00', fim: '2026-11-24T11:00', formato: 'Presencial',
    local: 'Sede da cooperativa, Xapuri', aberta: true, abre_em: '2026-11-24T13:45:00Z', fecha_em: '2026-11-24T18:00:00Z', pessoal: false, pre: {},
    termo: { id: id('tm'), versao: 1, sha256: '5d1f0a9c3e7b2d4f6a8c0e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f', texto: 'Termo de autorização de uso de imagem (demonstração).' } },
})

// ── TDR: aba Documento ─────────────────────────────────────────────────────
const TDR_DOC = B.tdrs.find(t => t.status === 'revisao_interna') || B.tdrs[7]
TDR_DOC.status = 'em_avaliacao'
const SEC = [['objeto', 'Objeto', 'Contratação de consultoria para elaborar o plano de manejo florestal comunitário nas duas APAs, com oficinas participativas e mapa das áreas de uso.'],
  ['escopo', 'Escopo', 'A consultoria fará o levantamento de campo, a análise das áreas de manejo, quatro oficinas comunitárias e o plano final, com cronograma de exploração e monitoramento.'],
  ['formacao', 'Formação exigida', 'Graduação em Engenharia Florestal ou Agronomia, com especialização em manejo florestal.'],
  ['experiencia', 'Experiência', 'Ao menos cinco anos em manejo florestal comunitário na Amazônia.']]
const rev = (n, mud) => ({ numero: n, sha256: ['8f3a1c9e0b7d4f2a6c5e8b1d3f7a9c2e4b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a', '2c7e9a1b3d5f7c9e0a2b4d6f8a1c3e5b7d9f0a2c4e6b8d1f3a5c7e9b0d2f4a6c', '6b1d3f5a7c9e2b4d6f8a0c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d'][n - 1],
  autor: ['Beatriz Nunes', 'Beatriz Nunes', 'Carlos Menezes'][n - 1], criado_em: ts(-12 + n * 4), origem: ['inicial', 'edicao_direta', 'plataforma'][n - 1],
  resumo: ['Texto inicial do TDR', 'Escopo detalhado com as oficinas', 'Aceitou P-002 (formação)'][n - 1], fase: n < 3 ? 'rascunho' : 'em_avaliacao',
  conteudo: { secoes: SEC.map(([c, t, x]) => ({ codigo: c, titulo: t, texto: n < mud && c === 'escopo' ? 'Levantamento de campo e elaboração do plano de manejo.' : x })) } })
Object.assign(B.__rpc, {
  fn_tdr_doc_historico: { tem_documento: true, modelo_info: { oficial: false, nome: 'Modelo provisório' }, modelos_destino: [{ codigo: 'pj_servicos', nome: 'PJ — serviços (RFP)' }],
    pode: { comentar: true, propor: true, direta: false, migrar: true, unesco: false },
    revisoes: [rev(3, 2), rev(2, 2), rev(1, 2)],
    propostas: [
      { id: id('pp'), codigo: 'P-003', secao: 'experiencia', status: 'pendente', origem: 'plataforma', autor: 'Carlos Menezes', criado_em: ts(-1), revisao_base: 3, pode_decidir: true,
        antes: 'Ao menos cinco anos em manejo florestal comunitário na Amazônia.', depois: 'Ao menos cinco anos em manejo florestal comunitário na Amazônia, com dois planos de manejo aprovados.' },
      { id: id('pp'), codigo: 'P-002', secao: 'formacao', status: 'aceita', origem: 'agente_ia', autor: 'Beatriz Nunes', criado_em: ts(-5), decisor: 'Carlos Menezes', decidido_em: ts(-4), revisao_gerada: 3,
        antes: 'Graduação em Engenharia Florestal.', depois: 'Graduação em Engenharia Florestal ou Agronomia, com especialização em manejo florestal.' }],
    comentarios: [{ id: id('dc'), secao: 'escopo', texto: 'Incluir o número de comunidades atendidas em cada oficina.', autor: 'Igor Albuquerque', criado_em: ts(-0.5), trecho: 'quatro oficinas comunitárias' }],
    arquivos: [{ tipo: 'download', nome: 'TDR_2.1.2-001_rev3.docx', revisao: 3, autor: 'Carlos Menezes', criado_em: ts(-0.8), sha256: '9e1c3a5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a8c0e1b3d5f7a9c2e4b6d8f0a1c' }],
    eventos: [
      { tipo: 'proposta', usuario: 'Carlos Menezes', criado_em: ts(-1), proposta: 'P-003', detalhes: { secao: 'experiencia' } },
      { tipo: 'comentario', usuario: 'Igor Albuquerque', criado_em: ts(-0.5), detalhes: { secao: 'escopo' } },
      { tipo: 'aceita', usuario: 'Carlos Menezes', criado_em: ts(-4), proposta: 'P-002' },
      { tipo: 'revisao', usuario: 'Carlos Menezes', criado_em: ts(-4), revisao: 3, detalhes: { resumo: 'Aceitou P-002 (formação)' } },
      { tipo: 'proposta', usuario: 'Beatriz Nunes', criado_em: ts(-5), proposta: 'P-002', detalhes: { secao: 'formacao', origem: 'agente_ia' } },
      { tipo: 'revisao', usuario: 'Beatriz Nunes', criado_em: ts(-8), revisao: 2, detalhes: { resumo: 'Escopo detalhado com as oficinas' } }],
    conferencia: [], tdr: { valor_brl: TDR_DOC.valor_brl } },
  fn_tdr_pode_editar: true, fn_tdr_doc_pode: { comentar: true, propor: true },
})
B.tdr_licitacao_rodadas = []; B.tdr_cancelamentos = B.tdr_cancelamentos || []

// ── auditoria: proposta de tarefa no chat ──────────────────────────────────
const CONV = id('cv'), MSG = id('mg'), ATV_P = B.atividades[6]
B.ia_conversas = [{ id: CONV, titulo: 'Produtos parados há mais de 15 dias', origem: 'auditoria', atualizado_em: ts(-0.02), expurgado_em: null },
  { id: id('cv'), titulo: 'Saldo da atividade 3.1.1', origem: 'auditoria', atualizado_em: ts(-1.2), expurgado_em: null }]
B.ia_mensagens = [
  { id: id('mg'), conversa_id: CONV, papel: 'user', conteudo: 'Quais produtos estão parados há mais de 15 dias? Proponha uma tarefa para resolver.', criado_em: ts(-0.03) },
  { id: MSG, conversa_id: CONV, papel: 'assistant', criado_em: ts(-0.02), custo_usd: 0.06, ferramentas: ['achados', 'produtos'],
    conteudo: 'Encontrei **2 produtos** da atividade **3.1.1** aguardando avaliação há mais de 15 dias:\n\n- Produto 3 — Mapa temático (19 dias)\n- Produto 4 — Oficinas realizadas (16 dias)\n\nPropus uma tarefa para a responsável pela atividade. Ela só será criada se você aprovar.' }]
B.ia_propostas_tarefa = [{ id: id('ip'), conversa_id: CONV, mensagem_id: MSG, status: 'pendente', titulo: 'Avaliar os produtos parados da atividade 3.1.1',
  descricao: 'Dois produtos aguardam avaliação há mais de 15 dias. Avaliar ou devolver com despacho.', prioridade: 'alta', dt_prazo: dia(7),
  atividade_id: ATV_P.id, tdr_id: null, responsavel_id: ATV_P.responsavel_id, criado_em: ts(-0.02), atividade: { codigo: ATV_P.codigo, nome_pt: ATV_P.nome_pt }, tdr: null, tarefa: null,
  subtarefas: [{ registro_id: 'r1', descricao: 'Produto 3 — Mapa temático: 19 dias sem avaliação' }, { registro_id: 'r2', descricao: 'Produto 4 — Oficinas realizadas: 16 dias sem avaliação' }] }]
B.atividade_responsaveis = B.atividade_responsaveis || B.atividades.map(a => ({ id: id('ar'), atividade_id: a.id, usuario_id: a.responsavel_id, papel: 'responsavel', ativo: true }))
B.__rpc.fn_ia_consumo = [{ usuario_id: U.ana, nome: 'Ana Ribeiro', perguntas: 37, custo_usd: 2.84 }]

// ── mapa: monitoramento (respostas da ponte siguc-dados) ────────────────────
const rndp = (() => { let s = 11; return () => (s = (s * 16807) % 2147483647) / 2147483647 })()
const ALERTAS = Array.from({ length: 34 }, (_, i) => ({ id: 'al' + i, tipo: i % 4 ? 'desmatamento' : 'degradacao', severidade: ['critica', 'alta', 'media', 'baixa'][i % 4],
  lat: -9.6 - rndp() * 1.4, lng: -68.9 + rndp() * 2.2, area_ha: +(2 + rndp() * 40).toFixed(2), data_referencia: dia(-Math.round(rndp() * 28)), uc_nome: i % 3 ? null : 'APA do Lago Azul', municipio: 'Rio Branco', fonte: 'DETER' }))
const FOCOS = Array.from({ length: 60 }, (_, i) => ({ id: 'fo' + i, fonte: i % 2 ? 'FIRMS' : 'BDQUEIMADAS', lat: -9.5 - rndp() * 1.6, lon: -69.2 + rndp() * 2.6,
  data_hora: ts(-rndp() * 3), satelite: i % 2 ? 'VIIRS NOAA-20' : 'AQUA_M-T', uc_nome: i % 5 ? null : 'APA do Lago Azul' }))
D.FUNCOES = {
  'siguc-dados/v1/alertas': { dados: ALERTAS }, 'siguc-dados/v1/focos': { dados: FOCOS },
  'siguc-dados/v1/coletas': { dados: { deter: ts(-0.2), firms: ts(-0.05), bdqueimadas: ts(-0.08) } },
  'sugerir-conferencia': sugGenero,
}
B.mapa_preferencias = []

// ── site público: linha do tempo ───────────────────────────────────────────
B.__rpc.fn_publico_linha_tempo = { inicio: '2025-03-18', eventos: [
  ['2025-09-02', 'Plano de manejo da APA ganha zoneamento', 'O zoneamento define onde cada uso é permitido e foi construído em oficinas com as comunidades.', 'R1', 'Gestão das Áreas Protegidas fortalecida'],
  ['2025-12-10', 'Armadilhas fotográficas registram 38 espécies', 'O monitoramento confirmou a presença de onça-pintada e anta nas duas APAs.', 'R1', 'Gestão das Áreas Protegidas fortalecida'],
  ['2026-04-22', 'Cooperativas recebem assistência técnica', 'Mais de 200 famílias extrativistas participaram das capacitações de boas práticas da castanha.', 'R2', 'Cadeias produtivas da sociobiodiversidade'],
  ['2026-08-15', 'Cadastros ambientais analisados', 'A análise individual dos imóveis rurais passou da meta prevista para o projeto.', 'R3', 'Regularização ambiental e monitoramento']]
  .map(([data, titulo, texto, rc, rn]) => ({ data, titulo, texto, resultado_codigo: rc, resultado_nome_pt: rn })) }

// ── integrações (API de dados) ─────────────────────────────────────────────
Object.assign(B.__rpc, {
  fn_api_pedidos: [{ id: id('ap'), situacao: 'pendente', status: 'pendente', remetente_nome: 'Observatório Ambiental (demonstração)', remetente_email: 'dados@exemplo.org', assunto: 'Pedido de acesso à API',
    finalidade: 'Painel de BI com os números do projeto', autenticado: true, criado_em: ts(-0.4) }],
  fn_api_clientes: [{ id: id('ac'), nome: 'Painel da Secretaria (demonstração)', descricao: 'Painel de BI interno', chave_prefixo: 'dima_7Kq2', escopos: ['resumo', 'atividades', 'matriz'],
    origens: ['https://painel.exemplo.org'], ativo: true, expira_em: ts(300), ultimo_acesso: ts(-0.1), acessos_30d: 412, contato_email: 'ti@exemplo.org', criado_em: ts(-60) }],
  fn_api_acessos: Array.from({ length: 12 }, (_, i) => ({ id: 'aa' + i, cliente: 'Painel da Secretaria (demonstração)', rota: ['/v1/resumo', '/v1/atividades', '/v1/matriz'][i % 3],
    formato: i % 4 ? 'json' : 'csv', status: 200, criado_em: ts(-i * 0.1) })),
})

D.v2 = { P_AN, P_PEN, P_CF, E_AN, E_CF, T_EMAIL, T_REU, TDR_DOC, TOKEN }
module.exports = D
