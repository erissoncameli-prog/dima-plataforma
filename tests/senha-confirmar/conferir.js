// Confere dimaConfirmarSenha (js/config.js) com respostas falsas da Edge Function senha-confirmar:
// ok, senha errada, bloqueio, sessão vencida, sem internet e função ainda não publicada (404 ⇒ caminho antigo).
//   uso: node tests/senha-confirmar/conferir.js
'use strict'
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert')
const cfg = fs.readFileSync(path.join(__dirname, '../../js/config.js'), 'utf8')
const ini = cfg.indexOf('async function dimaConfirmarSenha')
const fim = cfg.indexOf('\n}\n', ini) + 3
const fonte = cfg.slice(ini, fim)
const J = x => JSON.parse(JSON.stringify(x)) // objetos do vm são de outro contexto

function rodar (resposta, { semSessao = false, authErro = null } = {}) {
  const chamadas = []
  const ctx = vm.createContext({
    SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon', JSON, Date, console,
    db: { auth: {
      getSession: async () => ({ data: { session: semSessao ? null : { access_token: 'jwt', user: { email: 'a@x' } } } }),
      signInWithPassword: async (o) => { chamadas.push(['auth', o]); return { error: authErro } },
    } },
    fetch: async (url, op) => {
      chamadas.push(['fetch', url, JSON.parse(op.body), op.headers.Authorization])
      if (resposta === 'rede') throw new TypeError('Failed to fetch')
      return { status: resposta.status, ok: resposta.status < 300, json: async () => resposta.corpo }
    },
  })
  vm.runInContext(fonte + '\nthis.f = dimaConfirmarSenha', ctx)
  return { f: ctx.f, chamadas }
}

;(async () => {
  let r, a
  a = rodar({ status: 200, corpo: { ok: true } }); r = await a.f('S3nha', 'pagamento')
  assert.deepStrictEqual(J(r), { ok: true })
  assert.strictEqual(a.chamadas[0][1], 'https://x.supabase.co/functions/v1/senha-confirmar')
  assert.deepStrictEqual(J(a.chamadas[0][2]), { senha: 'S3nha', origem: 'pagamento' })
  assert.strictEqual(a.chamadas[0][3], 'Bearer jwt')
  assert.ok(!a.chamadas.some(c => c[0] === 'auth'), 'não abre sessão nova')

  a = rodar({ status: 401, corpo: { ok: false, erro: 'SENHA_INVALIDA' } }); r = await a.f('x', 'tdr')
  assert.strictEqual(r.erro, 'SENHA_INVALIDA'); assert.match(r.mensagem, /incorreta/)

  a = rodar({ status: 429, corpo: { ok: false, erro: 'SENHA_BLOQUEADA', bloqueado_ate: '2026-12-12T15:30:00Z' } }); r = await a.f('x', 'tdr')
  assert.strictEqual(r.erro, 'SENHA_BLOQUEADA'); assert.match(r.mensagem, /Muitas tentativas.*às \d\d:\d\d/)

  a = rodar({ status: 401, corpo: { ok: false, erro: 'Sessão inválida. Entre de novo.' } }); r = await a.f('x', 'tdr')
  assert.strictEqual(r.erro, 'SESSAO')

  a = rodar({ status: 200, corpo: {} }, { semSessao: true }); r = await a.f('x', 'tdr')
  assert.strictEqual(r.erro, 'SESSAO'); assert.strictEqual(a.chamadas.length, 0)

  a = rodar('rede'); r = await a.f('x', 'tdr')
  assert.strictEqual(r.erro, 'REDE')

  // função ainda não publicada: confere como antes
  a = rodar({ status: 404, corpo: { code: 'NOT_FOUND' } }); r = await a.f('certa', 'atividade')
  assert.deepStrictEqual(J(r), { ok: true }); assert.deepStrictEqual(J(a.chamadas[1]), ['auth', { email: 'a@x', password: 'certa' }])
  a = rodar({ status: 404, corpo: {} }, { authErro: { message: 'Invalid login credentials' } }); r = await a.f('x', 'atividade')
  assert.strictEqual(r.erro, 'SENHA_INVALIDA')

  console.log('dimaConfirmarSenha: 8 casos ok')
})().catch(e => { console.error(e); process.exit(1) })
