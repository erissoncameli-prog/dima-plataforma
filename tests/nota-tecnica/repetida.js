// Regra "nota exclusiva deste produto" (supabase/functions/conferir-nota-tecnica/repetida.ts), sem banco.
// uso: node tests/nota-tecnica/repetida.js   (Node 22.18+ lê o .ts direto)
'use strict'
const assert = require('node:assert')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

;(async () => {
  const { notaRepetida, caminhoDaNota } = await import(pathToFileURL(
    path.resolve(__dirname, '../../supabase/functions/conferir-nota-tecnica/repetida.ts')))
  const conf = (o, e) => ({ entrega_id: 'e1', origem: 'tela', aprovada: true, caminho: 'produtos/p3/nt.pdf', sha256: 'SHA', codigo_crc: 'CRC',
    ...o, entrega: e === null ? null : { produto_id: 'p3', situacao: 'devolvida', numero_entrega: 1, ...e } })
  const nota = (o) => ({ produtoId: 'p3', sha: 'SHA', crc: 'CRC', ...o })
  const nt94 = conf({ caminho: 'produtos/p3/nt94.pdf', sha256: 'S94', codigo_crc: 'C94' })
  const dev94 = [{ entrega_id: 'e1', caminho: 'produtos/p3/nt94.pdf' }]
  const casos = [
    ['nota nunca usada', [], [], nota(), null],
    ['caso real: NT 102 ficou só na entrega devolvida do mesmo produto', [conf()], dev94, nota(), null],
    ['caso real: NT 102 assinada de novo (outro CRC)', [conf()], dev94, nota({ sha: 'S2', crc: 'C2' }), null],
    ['nota devolvida pela conferência, mesmo arquivo', [nt94], dev94, nota({ sha: 'S94', crc: 'C94' }), 'devolvida'],
    ['nota devolvida, PDF gerado de novo com o mesmo CRC', [nt94], dev94, nota({ sha: 'X', crc: 'C94' }), 'devolvida'],
    ['nota devolvida, corrigida no mesmo documento SEI', [nt94], dev94, nota({ sha: 'X', crc: 'C95' }), null],
    ['nota usada em outro produto aprovado', [conf({}, { produto_id: 'p2', situacao: 'aprovada' })], [], nota(), 'usada'],
    ['nota anexada em outro produto devolvido continua barrada', [conf({}, { produto_id: 'p2' })], [], nota(), 'usada'],
    ['entrega aprovada do mesmo produto (parcial)', [conf({}, { situacao: 'aprovada' })], [], nota(), 'usada'],
    ['entrega em conferência do mesmo produto', [conf({}, { situacao: 'em_conferencia' })], [], nota(), 'usada'],
    ['conferência reprovada não conta', [conf({ aprovada: false }, { produto_id: 'p2' })], [], nota(), null],
    ['calibração conta mesmo reprovada', [conf({ aprovada: false, origem: 'calibracao' }, { produto_id: 'p2' })], [], nota(), 'usada'],
    ['sem dados da entrega, barra', [conf({}, null)], [], nota(), 'usada'],
    ['devolvida do mesmo produto + usada em outro: barra', [conf(), conf({ entrega_id: 'e9' }, { produto_id: 'p9', situacao: 'aprovada' })], [], nota(), 'usada'],
  ]
  for (const [nome, outras, devs, n, esp] of casos) {
    const r = notaRepetida(outras, devs, n)
    assert.strictEqual(r ? r.tipo : null, esp, nome)
  }
  assert.strictEqual(caminhoDaNota('https://x/storage/v1/object/public/entregas-docs/produtos/p3/nota%20t.pdf?x=1'), 'produtos/p3/nota t.pdf')
  assert.strictEqual(caminhoDaNota(null), null)
  console.log(`Tudo certo: ${casos.length} casos da nota repetida.`)
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1) })
