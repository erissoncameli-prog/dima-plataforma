// Origem do pedido sem login (supabase/functions/_shared/origem.ts), sem banco — achado C21.
// uso: node tests/conta-acesso-origem/conferir.js   (Node 22.18+ lê o .ts direto)
'use strict'
const assert = require('node:assert')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

;(async () => {
  const { normalizarIp, origemDoPedido, resumoOrigem, ipCompleto, ipDoPedido } = await import(pathToFileURL(
    path.resolve(__dirname, '../../supabase/functions/_shared/origem.ts')))
  const h = (o) => ({ get: (n) => (n in o ? o[n] : null) })

  // IPv4
  assert.strictEqual(normalizarIp(' 200.10.3.4 '), '200.10.3.4')
  assert.strictEqual(normalizarIp('256.1.1.1'), null)
  assert.strictEqual(normalizarIp('1.2.3'), null)
  // IPv6: conta o /64, com e sem '::', maiúsculas, colchetes e zona
  const p = '2804:14c:5b:8000::/64'
  assert.strictEqual(normalizarIp('2804:14c:5b:8000:1:2:3:4'), p)
  assert.strictEqual(normalizarIp('2804:014C:005B:8000:ffff:ffff:ffff:ffff'), p)
  assert.strictEqual(normalizarIp('2804:14c:5b:8000::1'), p)
  assert.strictEqual(normalizarIp('[2804:14c:5b:8000::abcd]'), p)
  assert.strictEqual(normalizarIp('fe80::1%eth0'), 'fe80:0:0:0::/64')
  assert.strictEqual(normalizarIp('::1'), '0:0:0:0::/64')
  assert.strictEqual(normalizarIp('2804::14c::1'), null, 'dois ::')
  assert.strictEqual(normalizarIp('2804:14c:5b:8000:1:2:3:4:5'), null, '9 grupos')
  assert.strictEqual(normalizarIp('2804:14c:5b'), null, 'curto sem ::')
  assert.strictEqual(normalizarIp('12345::1'), null, 'grupo de 5')
  // IPv4 dentro do IPv6
  assert.strictEqual(normalizarIp('::ffff:189.4.5.6'), '189.4.5.6')
  assert.strictEqual(normalizarIp('0:0:0:0:0:ffff:189.4.5.6'), '189.4.5.6')
  // lixo
  for (const x of ['', null, undefined, 'abc', '<script>', 'a'.repeat(70), '1.2.3.4; drop']) assert.strictEqual(normalizarIp(x), null, String(x))

  // cabeçalhos: cf-connecting-ip vale mais que o x-forwarded-for (que o cliente forja)
  assert.deepStrictEqual(origemDoPedido(h({ 'cf-connecting-ip': '189.4.5.6', 'x-forwarded-for': '1.1.1.1, 189.4.5.6' })), { ip: '189.4.5.6', fonte: 'cf' })
  assert.deepStrictEqual(origemDoPedido(h({ 'x-forwarded-for': ' 1.1.1.1 , 189.4.5.6' })), { ip: '1.1.1.1', fonte: 'xff' })
  assert.deepStrictEqual(origemDoPedido(h({ 'cf-connecting-ip': 'lixo', 'x-forwarded-for': '189.4.5.6' })), { ip: '189.4.5.6', fonte: 'xff' })
  assert.deepStrictEqual(origemDoPedido(h({})), { ip: null, fonte: 'nenhuma' })
  // dois endereços do mesmo /64 = mesma origem
  assert.strictEqual(origemDoPedido(h({ 'cf-connecting-ip': '2804:14c:5b:8000::1' })).ip, origemDoPedido(h({ 'cf-connecting-ip': '2804:14c:5b:8000:9::9' })).ip)

  // ipDoPedido (registro das assinaturas): IP COMPLETO, sem cortar o IPv6 no /64
  assert.strictEqual(ipCompleto(' 189.4.5.6 '), '189.4.5.6')
  assert.strictEqual(ipCompleto('2804:14C:5B:8000:1:2:3:4'), '2804:14c:5b:8000:1:2:3:4')
  assert.strictEqual(ipCompleto('[2804:14c:5b:8000::abcd]'), '2804:14c:5b:8000::abcd')
  assert.strictEqual(ipCompleto('fe80::1%eth0'), 'fe80::1')
  assert.strictEqual(ipCompleto('::ffff:189.4.5.6'), '189.4.5.6')
  for (const x of ['', null, undefined, 'abc', '<script>', '256.1.1.1', '2804::14c::1', 'a'.repeat(70), '1.2.3.4; drop']) assert.strictEqual(ipCompleto(x), null, String(x))
  // cf-connecting-ip vale mais que o x-forwarded-for forjado ("forjado, IP real")
  assert.strictEqual(ipDoPedido(h({ 'cf-connecting-ip': '189.4.5.6', 'x-forwarded-for': '6.6.6.6, 189.4.5.6' })), '189.4.5.6')
  assert.strictEqual(ipDoPedido(h({ 'cf-connecting-ip': '2804:14c:5b:8000:9::9', 'x-forwarded-for': '6.6.6.6' })), '2804:14c:5b:8000:9::9')
  assert.notStrictEqual(ipDoPedido(h({ 'cf-connecting-ip': '2804:14c:5b:8000::1' })), ipDoPedido(h({ 'cf-connecting-ip': '2804:14c:5b:8000::2' })),
    'dois aparelhos do mesmo /64 não podem virar o mesmo IP no registro')
  // sem cf-connecting-ip (ou inválido): 1º do x-forwarded-for, como antes; lixo não é gravado
  assert.strictEqual(ipDoPedido(h({ 'x-forwarded-for': ' 1.1.1.1 , 189.4.5.6' })), '1.1.1.1')
  assert.strictEqual(ipDoPedido(h({ 'cf-connecting-ip': 'lixo', 'x-forwarded-for': '189.4.5.6' })), '189.4.5.6')
  assert.strictEqual(ipDoPedido(h({ 'x-forwarded-for': '<script>, 189.4.5.6' })), null)
  assert.strictEqual(ipDoPedido(h({})), null)

  // resumo: 64 hex, depende da chave, igual para o mesmo IP, diferente do SHA-256 puro
  const a = await resumoOrigem('189.4.5.6', 'k1')
  assert.match(a, /^[0-9a-f]{64}$/)
  assert.strictEqual(a, await resumoOrigem('189.4.5.6', 'k1'))
  assert.notStrictEqual(a, await resumoOrigem('189.4.5.6', 'k2'))
  assert.notStrictEqual(a, await resumoOrigem('189.4.5.7', 'k1'))
  const puro = require('node:crypto').createHash('sha256').update('189.4.5.6').digest('hex')
  assert.notStrictEqual(a, puro, 'não pode ser o SHA-256 puro do IP')
  console.log('conta-acesso-origem: ok')
})().catch(e => { console.error(e); process.exit(1) })
