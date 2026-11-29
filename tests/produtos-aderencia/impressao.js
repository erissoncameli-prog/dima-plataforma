// Confere que js/impressao-texto.js (navegador) e supabase/functions/_shared/impressao.ts (servidor)
// dão o MESMO resultado, e que os sinais funcionam. Rodar: node tests/produtos-aderencia/impressao.js
'use strict'
const fs = require('fs')
const path = require('path')
const os = require('os')
const { stripTypeScriptTypes } = require('node:module')

const raiz = path.resolve(__dirname, '..', '..')
const nav = require(path.join(raiz, 'js', 'impressao-texto.js'))
const tmp = path.join(os.tmpdir(), 'impressao-' + process.pid + '.mjs')
fs.writeFileSync(tmp, stripTypeScriptTypes(fs.readFileSync(path.join(raiz, 'supabase/functions/_shared/impressao.ts'), 'utf8')))

let falhas = 0
const ok = (c, m) => { if (!c) { falhas++; console.log('FALHOU:', m) } else console.log('ok  ', m) }

;(async () => {
  const srv = await import('file://' + tmp.replace(/\\/g, '/'))
  const base = 'O presente relatório técnico apresenta o diagnóstico socioambiental das comunidades extrativistas da APA do Lago do Amapá, com a participação de 38 pessoas nas oficinas realizadas em março de 2026, mapas das áreas de uso e a proposta de plano de manejo comunitário. '.repeat(6)
  const parecido = base.replace('março de 2026', 'abril de 2026').replace('38 pessoas', '41 pessoas') + ' Anexo com fotos.'
  const outro = 'Plano de trabalho da consultoria de turismo de base comunitária com cronograma de oficinas e metodologia participativa para o roteiro do Lago, incluindo orçamento e matriz de responsabilidades das instituições parceiras. '.repeat(6)

  const a1 = nav.minhash(base), a2 = srv.minhash(base)
  ok(JSON.stringify(a1) === JSON.stringify(a2), 'MinHash igual no navegador e no servidor')
  ok(nav.minhash('curto demais') === null && srv.minhash('curto demais') === null, 'texto curto não tem MinHash')
  const sP = nav.similaridade(a1, nav.minhash(parecido)), sO = nav.similaridade(a1, nav.minhash(outro))
  ok(sP >= 0.6, 'texto quase igual é parecido (' + sP + ')')
  ok(sO < 0.2, 'texto diferente não é parecido (' + sO + ')')
  ok(nav.similaridade(a1, nav.minhash(base.toUpperCase())) === 1, 'maiúsculas e acentos não mudam a impressão')

  const bytes = new TextEncoder().encode('abc')
  ok(await nav.sha256Hex(bytes) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 do navegador')
  ok(await srv.sha256Hex(bytes) === await nav.sha256Hex(bytes), 'SHA-256 igual nos dois')

  const cit = nav.produtosCitados('CONTRATO 4500571726 — PRODUTO 3 — Relatório. Produto III revisado; ver Produto nº 2.')
  ok(cit[3] === 2 && cit[2] === 1, 'produtos citados (arábico, romano e nº): ' + JSON.stringify(cit))
  ok(JSON.stringify(srv.produtosCitados('Produto 4')) === JSON.stringify(nav.produtosCitados('Produto 4')), 'produtos citados igual nos dois')

  const email = 'De: consultor@exemplo.org\nEnviado em: 3 de março\nPara: projeto@exemplo.org\nAssunto: Envio do produto 2\nSegue em anexo o produto.'
  ok(nav.pareceProtocolo(email, 1) && srv.pareceProtocolo(email, 1), 'protocolo de e-mail reconhecido')
  ok(!nav.pareceProtocolo(base, 30), 'relatório longo não é protocolo')
  ok(nav.temTextoAssinatura('Documento assinado digitalmente GOV.BR Data: 12/03/2026'), 'texto de assinatura gov.br')
  ok(!nav.temTextoAssinatura('Relatório sem nada'), 'sem assinatura')
  const pdfSig = new TextEncoder().encode('%PDF-1.7 ... 1 0 obj << /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 840 960 240] >>')
  ok(nav.temAssinaturaDigital(pdfSig) && srv.temAssinaturaDigital(pdfSig), 'assinatura digital no PDF (/Sig + /ByteRange)')
  ok(!nav.temAssinaturaDigital(new TextEncoder().encode('%PDF-1.7 sem assinatura')), 'PDF sem assinatura')
  ok(nav.proporcaoTitulo('Diagnóstico socioambiental das comunidades', base) === 1, 'título encontrado no texto')

  fs.rmSync(tmp, { force: true })
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK')
  process.exit(falhas ? 1 : 0)
})()
