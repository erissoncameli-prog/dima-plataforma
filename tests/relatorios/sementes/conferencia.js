// Semente de estresse: relatórios da conferência da coordenação (G1 gênero, G2 pessoas por sexo nos indicadores,
// G3 situação da conferência). fn_rel_conferencias devolve as entregas; matriz_itens tem indicadores de pessoas.
// Textos longos, nulos misturados. Só para tests/relatorios/rodar.js.
'use strict'
let s = 11
const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
const pick = a => a[Math.floor(rnd() * a.length)]
const uid = (p, i) => `${p}000000-0000-0000-0000-${String(i).padStart(12, '0')}`
const ts = d => new Date(Date.now() + d * 864e5).toISOString()
const PAL = 'oficina de turismo comunitário capacitação de brigadistas levantamento socioambiental das comunidades extrativistas ribeirinhas da APA do Lago do Amapá com participação das mulheres jovens agricultores e lideranças locais restauração florestal sistemas agroflorestais'.split(' ')
const texto = n => { let t = ''; while (t.length < n) t += pick(PAL) + ' '; return t.trim().replace(/^./, c => c.toUpperCase()) + '.' }
const PESS = ['Luciana Cristina Rôla de Souza', 'Larisse Cristine Sá Costa Cruz', 'Reserva Coordenação Albuquerque Monteiro']

const matriz_itens = [], vw_matriz_progresso = []
for (let i = 1; i <= 24; i++) {
  const pes = i % 3 === 0
  matriz_itens.push({ id: uid('a', i), produto_codigo: `${1 + (i % 4)}.${1 + (i % 3)}`, produto_titulo: texto(50), indicador: texto(120 + Math.floor(rnd() * 120)),
    resultado: 1 + (i % 4), unidade: pes ? 'pessoas' : pick(['plano', 'hectares', 'documentos']), meta_numerica: pes ? 200 : 10, ordem: i, ods: i % 6 === 0 ? ['5', '18'] : [], metas_km: [], ativo: true })
  vw_matriz_progresso.push({ id: uid('a', i), realizado_confirmado: Math.round(rnd() * 150), realizado_pendente: 0 })
}
const pesIds = matriz_itens.filter(i => i.unidade === 'pessoas').map(i => i.id)

const conf = []
for (let i = 1; i <= 70; i++) {
  const aprovada = i > 8
  const temG = aprovada ? rnd() > .35 : rnd() > .5
  const temM = aprovada ? (temG || rnd() > .5) : rnd() > .5
  const n = Math.round(10 + rnd() * 90)
  const m = Math.round(n * rnd())
  const comPes = temG && rnd() > .3
  const inds = temM ? [{ matriz_item_id: pick(pesIds), valor: rnd() > .2 ? n : n + 5, unidade: 'pessoas' }] : []
  if (temM && rnd() > .5) inds.push({ matriz_item_id: uid('a', 1 + Math.floor(rnd() * 24)), valor: 1, unidade: 'plano' })
  conf.push({
    entrega_id: uid('e', i), produto_id: uid('p', i), numero_entrega: 1 + (i % 2), situacao: aprovada ? 'aprovada' : 'em_conferencia',
    tipo_decisao: i % 9 ? 'aprovacao_total' : 'aprovacao_parcial', pct_entregue: 100, valor_entregue: 30000 + i * 1000,
    despachado_em: ts(-i * 4), iniciada_em: aprovada ? null : ts(-(i * 3)), numero_produto: 1 + (i % 7), descricao: texto(160 + Math.floor(rnd() * 140)),
    situacao_produto: aprovada ? pick(['aprovado', 'pago']) : 'em_conferencia', contrato_numero: '45005' + String(70000 + (i % 12)),
    fornecedor: pick(['Consultoria Socioambiental Amazônia Viva Ltda', 'Instituto de Pesquisa e Extensão Rural do Acre', null]),
    atividade_id: uid('t', 1 + (i % 6)), atividade_codigo: `${1 + (i % 3)}.${1 + (i % 4)}.${1 + (i % 2)}-01`, resultado: 'R' + (1 + (i % 4)),
    matriz: temM ? { por: PESS[i % 3 === 0 ? 2 : 0], em: ts(-i), retroativa: aprovada, sem_contribuicao: !inds.length, ia_uso: pick(['aceita', 'alterada', 'descartada', 'sem_ia']), justificativa: null } : null,
    genero: temG ? { por: PESS[1], em: ts(-i), retroativa: aprovada && i % 2 === 0, marcador: Math.floor(rnd() * 4), justificativa: texto(140 + Math.floor(rnd() * 200)),
      ia_uso: pick(['aceita', 'alterada', 'sem_ia']), mulheres: comPes ? m : null, homens: comPes ? n - m - 1 : null, outro: comPes ? 0 : null, nao_informado: comPes ? 1 : null,
      raca: comPes && i % 3 ? { branca: Math.round(n * .2), preta: Math.round(n * .15), parda: n - Math.round(n * .2) - Math.round(n * .15) - 2, amarela: 0, indigena: 1, nao_informado: 1 } : null } : null,
    genero_revisar: !temG && aprovada && i % 11 === 0, devolucoes: i % 13 === 0 ? 1 : 0, indicadores: inds,
  })
}

module.exports = {
  banco: {
    matriz_itens, vw_matriz_progresso, atividades: [1, 2, 3, 4, 5, 6].map(i => ({ id: uid('t', i), codigo: `1.${i}.1-01`, nome_pt: texto(60) })),
    resultados: [1, 2, 3, 4].map(i => ({ id: uid('o', i), codigo: 'R' + i, nome_pt: texto(40) })), fornecedores: [], contratos: [], viagem_protocolos: [], viagem_viajantes: [],
    __rpc: { fn_rel_conferencias: conf },
  },
  filtros: {},
}
