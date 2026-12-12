// Confere js/captcha.js com uma Cloudflare Turnstile falsa (sem rede):
//   desligado (SITEKEY vazio) não carrega nada; ligado pede um token novo a cada tentativa (reset entre elas),
//   recusa quando o desafio falha e remonta quando a tela redesenha o formulário.
//   uso: node tests/captcha/conferir.js
'use strict'
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert')
const fonte = fs.readFileSync(path.join(__dirname, '../../js/captcha.js'), 'utf8')

function ambiente (sitekey, modo) {
  const log = []
  const els = new Set()
  const el = () => { const e = { filhos: [] }; return e }
  const document = {
    head: { appendChild: s => { log.push('script:' + s.src); setTimeout(() => { win.turnstile = ts; s.onload() }, 0) } },
    body: { appendChild: e => { els.add(e); log.push('div-fim') } },
    createElement: t => { const e = el(); e.tag = t; return e },
    contains: e => els.has(e),
  }
  let n = 0; const ws = {}
  const ts = {
    render: (e, o) => { const id = 'w' + (++n); ws[id] = o; log.push('render:' + id); return id },
    execute: id => { log.push('execute:' + id); setTimeout(() => modo.falhar ? ws[id]['error-callback']() : ws[id].callback('tok-' + id + '-' + log.length), 0) },
    reset: id => log.push('reset:' + id),
    remove: id => log.push('remove:' + id),
  }
  const win = { document, console }
  win.window = win
  const ctx = vm.createContext({ window: win, document, console, setTimeout, clearTimeout, Promise, Error })
  vm.runInContext(fonte.replace("const SITEKEY = ''", "const SITEKEY = " + JSON.stringify(sitekey)), ctx)
  return { C: win.DimaCaptcha, log, add: e => els.add(e), del: e => els.delete(e) }
}

;(async () => {
  // 1. desligado
  { const a = ambiente('', {})
    assert.strictEqual(a.C.ativo(), false)
    await a.C.montar({})
    assert.strictEqual(await a.C.token({}), null)
    assert.deepStrictEqual(a.log, [], 'desligado não carrega nada da Cloudflare') }

  // 2. ligado: um token por tentativa, reset a partir da 2ª
  { const a = ambiente('0x4AAA-teste', {})
    const e = { }; a.add(e)
    await a.C.montar(e)
    const t1 = await a.C.token(); const t2 = await a.C.token()
    assert.ok(t1 && t2 && t1 !== t2, 'tokens diferentes')
    assert.deepStrictEqual(a.log.filter(x => /render|execute|reset|script/.test(x)),
      ['script:https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', 'render:w1', 'execute:w1', 'reset:w1', 'execute:w1']) }

  // 3. desafio falha ⇒ erro (a tela mostra a mensagem e não tenta o login)
  { const a = ambiente('0x4AAA-teste', { falhar: true })
    const e = {}; a.add(e)
    await assert.rejects(a.C.token(e), /captcha_falhou/) }

  // 4. formulário redesenhado (Pulso): remove o antigo e monta no novo
  { const a = ambiente('0x4AAA-teste', {})
    const e1 = {}; a.add(e1); await a.C.token(e1)
    a.del(e1); const e2 = {}; a.add(e2); await a.C.token(e2)
    assert.ok(a.log.includes('remove:w1') && a.log.includes('render:w2'), a.log.join(' ')) }

  // 5. sem elemento nenhum: cria um no fim da página
  { const a = ambiente('0x4AAA-teste', {})
    assert.ok(await a.C.token())
    assert.ok(a.log.includes('div-fim')) }

  console.log('captcha: 5 casos ok')
})().catch(e => { console.error(e); process.exit(1) })
