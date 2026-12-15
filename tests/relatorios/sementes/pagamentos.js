// Semente do P6 (Produtos enviados para pagamento): lançamentos a pagar ligados a entregas, lançamento antigo sem vínculo
// (contrato + nº do produto), entregas em conferência, histórico com devolução e e-mails com e sem registro por destinatário.
// P6_AGR=fornecedor|atividade|ambos troca o agrupamento; P6_SIT=a_pagar|vencidos|em_conferencia|ambos (padrão ambos);
// P6_SIMPLES=1 desliga histórico e e-mails; P6_RES=1 marca "Só o resumo".
'use strict'
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString() }
const uid = (p, i) => `${p}0000000-0000-4000-8000-${String(i).padStart(12, '0')}`
let s = 11; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
const pick = a => a[Math.floor(rnd() * a.length)]
const PAL = ['Consultoria especializada para', 'elaboração participativa do plano de gestão territorial', 'das áreas de proteção ambiental Igarapé São Francisco e Lago do Amapá', 'com oficinas comunitárias, levantamento socioeconômico e georreferenciamento', 'Desenvolvimento-institucional-socioambiental']
const texto = n => { let t = ''; while (t.length < n) t += pick(PAL) + ' '; return t.trim().slice(0, n) }
const FN = ['Consórcio Amazônia Sustentável de Desenvolvimento-institucional-socioambiental e Assessoria Técnica Integrada Ltda', 'Maria Aparecida dos Santos Nascimento Ferreira de Albuquerque', 'Instituto de Pesquisa Ambiental da Amazônia Ocidental', 'ABC Eventos']
const fornecedores = FN.map((n, i) => ({ id: uid('f', i), nome: n, tipo: i % 2 ? 'PF' : 'PJ', ativo: true }))
const resultados = [1, 2, 3, 4].map(n => ({ id: uid('r', n), codigo: 'R' + n }))
const atividades = Array.from({ length: 5 }, (_, i) => ({ id: uid('a', i), codigo: `1.${i + 1}.${i + 2}`, nome_pt: texto(120), resultado_id: resultados[i % 4].id }))
const tdrs = atividades.map((a, i) => ({ id: uid('d', i), numero: `${a.codigo}-00${i + 1}` }))
const usuarios = ['Larisse Técnica Responsável', 'João Avaliador da Atividade', 'Fernanda Financeiro'].map((n, i) => ({ id: uid('u', i), nome_completo: n, email: `u${i}@x.br`, perfil: 'tecnico', ativo: true }))
const contratos = Array.from({ length: 9 }, (_, i) => ({ id: uid('c', i), numero: i % 2 ? `45005${71600 + i}` : `4500563${100 + i}/2026-UNESCO-BRA-218BRA2001`,
  objeto_pt: texto(200 + i * 20), tipo: pick(['Consultoria', 'Servico', 'Consumo']), status: 'vigente', valor_total_brl: 250000 + i * 33333.33,
  dt_inicio: dia(-300), dt_fim: dia(200), fornecedor_id: fornecedores[i % 4].id, atividade_id: atividades[i % 5].id, tdr_id: i % 3 ? tdrs[i % 5].id : null }))
const contratos_produtos = [], contratos_produtos_entregas = [], execucao_financeira = [], produto_notif_log = [], entrega_documentos = [], devol = []
let np = 0, ne = 0, nl = 0
contratos.forEach((c, ci) => {
  for (let k = 1; k <= 3; k++) {
    const pid = uid('p', np++)
    const tipo = (ci + k) % 4 // 0 a pagar com vínculo; 1 a pagar antigo sem vínculo; 2 em conferência; 3 pago (não entra)
    contratos_produtos.push({ id: pid, contrato_id: c.id, numero_produto: k, descricao: `Produto ${k} — ` + texto(140 + k * 40), valor_brl: 40000 + ci * 1500 + k * 700,
      valor_aprovado: tipo === 2 ? null : 40000 + ci * 1500 + k * 700, pct_aprovado: tipo === 2 ? null : 100, situacao: ['aprovado', 'aprovado', 'em_conferencia', 'pago'][tipo],
      dt_vencimento: dia(-20 + ci * 6), criado_em: ts(-200) })
    // 1ª entrega devolvida (histórico), 2ª a que vale
    const e1 = uid('e', ne++)
    contratos_produtos_entregas.push({ id: e1, produto_id: pid, numero_entrega: 1, situacao: 'devolvida', dt_entrega: dia(-90), pct_entregue: 100, tipo_decisao: 'devolucao',
      despacho_numero: `DESP-${ci}${k}1/2026`, despacho_data: dia(-80), despacho_texto: texto(260), despachado_em: ts(-80), criado_em: ts(-90), criado_por: usuarios[0].id, despachado_por: usuarios[1].id })
    const e2 = uid('e', ne++)
    const lid = uid('l', nl++)
    contratos_produtos_entregas.push({ id: e2, produto_id: pid, numero_entrega: 2, situacao: tipo === 2 ? 'em_conferencia' : 'aprovada', dt_entrega: dia(-40), pct_entregue: 100,
      valor_entregue: 40000 + ci * 1500 + k * 700, tipo_decisao: 'aprovacao_total', despacho_numero: `DESP-${ci}${k}2/2026`, despacho_data: dia(-30), despacho_texto: texto(180),
      despachado_em: ts(-30), nota_tecnica_url: '/object/public/entregas-docs/nt.pdf', nota_tecnica_nome: `Nota Técnica nº ${ci}${k}/2026/SEMA-DIMA.pdf`,
      conferencia_iniciada_em: ts(-28), criado_em: ts(-40), criado_por: usuarios[0].id, despachado_por: usuarios[1].id, lancamento_id: tipo === 0 || tipo === 3 ? lid : null })
    entrega_documentos.push({ entrega_id: e2, arquivo_url: '/object/public/entregas-docs/r.pdf', arquivo_nome: `Relatório-técnico-final-produto-${k}-versão-revisada-${ci}.pdf`, tipo_documento: 'Relatório' })
    if (ci % 3 === 0) devol.push({ entrega_id: e2, parte: 'matriz', justificativa: texto(150), conferido_em: ts(-29), conferido_por: 'Luciana Conferente',
      despacho_anterior: { tipo: 'aprovacao_total', data: dia(-35), em: ts(-35), por_nome: usuarios[1].nome_completo, numero: 'DESP-ANT', texto: texto(90) } })
    if (tipo !== 2) {
      execucao_financeira.push({ id: lid, contrato_id: c.id, numero_produto: k, descricao: `Pagamento do produto ${k} do contrato ${c.numero}`, numero_nf: ci % 2 ? `NF ${1000 + ci}` : null,
        valor_brl: 40000 + ci * 1500 + k * 700, dt_vencimento: dia(-25 + ci * 7 + k), criado_em: ts(-27 + k), tdr_id: c.tdr_id, situacao: tipo === 3 ? 'pago' : 'a_pagar' })
      const det = ci % 2 ? null : [{ tipo: 'responsavel', para: 'u0@x.br', ok: true }, { tipo: 'fornecedor', ok: true },
        { tipo: 'unesco', para: 'projetounesco.acre@gmail.com', ok: true }, { tipo: 'unesco', para: 'm.lang@unesco.org', ok: ci % 4 !== 0, erro: ci % 4 ? null : '421 Try again later', tentativas: 3 }]
      produto_notif_log.push({ id: uid('n', nl), produto_id: pid, entrega_id: e2, evento: 'aprovado', total_enviados: 4, falhas: ci % 4 === 0 && det ? 1 : 0, detalhes: det, enviado_por: usuarios[1].id, criado_em: ts(-27) })
      produto_notif_log.push({ id: uid('m', nl), produto_id: pid, entrega_id: e1, evento: 'devolvido', total_enviados: 2, falhas: 0, detalhes: null, enviado_por: usuarios[1].id, criado_em: ts(-80) })
    }
  }
})
// indenização de rescisão (contrato sem produto): fica de fora com aviso
execucao_financeira.push({ id: uid('l', 999), contrato_id: contratos[0].id, numero_produto: null, descricao: 'Indenização de rescisão', valor_brl: 2956.43, dt_vencimento: dia(5), criado_em: ts(-3), situacao: 'a_pagar' })

module.exports = {
  banco: {
    usuarios, contratos, contratos_produtos, contratos_produtos_entregas, execucao_financeira, produto_notif_log, entrega_documentos, atividades, resultados, tdrs,
    cotacoes_usd: [{ cotacao: 5.4321, data_ref: dia(-1) }], viagem_protocolos: [], viagem_viajantes: [],
    __rpc: { fn_fornecedores_diretorio: fornecedores, fn_conf_devolucoes: devol },
  },
  filtros: { P6: Object.assign({ 'fil-p6-agrupar': process.env.P6_AGR || 'fornecedor', 'fil-p6-sit': process.env.P6_SIT || 'ambos' },
    process.env.P6_SIMPLES ? {} : { '#fil-p6-mostrar [value="historico"]': true, '#fil-p6-mostrar [value="emails"]': true },
    process.env.P6_RES ? { '#fil-p6-mostrar [value="so_resumo"]': true } : {}) },
}
