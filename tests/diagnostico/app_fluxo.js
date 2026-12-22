// ════════════════════════════════════════════════════════════════════════
// Ponta a ponta do app de campo (chamado por rodar_app.sh).
// O supabase-js do CDN é trocado por um stub que encaminha as chamadas que
// importam para o Postgres LOCAL, executando COMO o usuário logado (set role
// authenticated + jwt sub) — ou seja, com RLS e as funções reais do banco.
// Offline é simulado derrubando as rotas do Supabase.
// ════════════════════════════════════════════════════════════════════════
'use strict'
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const zlib = require('node:zlib')
const fs = require('node:fs')

const BASE = process.env.BASE
const UID_TEC = '00000000-0000-0000-0000-0000000000e1'
const SUPA = 'https://wfymnmlinonvdqfucjya.supabase.co'
let online = true
let usuarioLogado = null

function falhar(msg) { console.error('FALHOU: ' + msg); process.exit(1) }
function ok(msg) { console.log('  ✓ ' + msg) }

// ── Postgres local ──────────────────────────────────────────────────────
function lit(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return "'" + String(v).replace(/'/g, "''") + "'"
}
function jsonLit(o) {
  const tag = '$j' + Math.random().toString(36).slice(2, 8) + '$'
  return tag + JSON.stringify(o) + tag + '::jsonb'
}
function psql(sql, comoUsuario) {
  const pre = comoUsuario
    ? "set role authenticated; select set_config('request.jwt.claim.sub', '" + comoUsuario + "', false);\n" : ''
  return execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-qAtX'], { input: pre + sql, encoding: 'utf8' }).trim().split('\n').pop()
}
function consulta(sql) { return JSON.parse(psql('select coalesce(jsonb_agg(t), \'[]\') from (' + sql + ') t')) }

// select do supabase-js → SQL, com RLS do usuário logado
function pgSelect(q) {
  let sql = 'select ' + q.cols + ' from public.' + q.tabela
  const w = q.filtros.map(f => f.op === 'eq' ? f.col + ' = ' + lit(f.val)
    : f.col + ' in (' + (f.val.length ? f.val.map(lit).join(',') : 'null') + ')')
  if (w.length) sql += ' where ' + w.join(' and ')
  if (q.ordem) sql += ' order by ' + q.ordem.col + (q.ordem.asc ? ' asc' : ' desc')
  if (q.limite) sql += ' limit ' + q.limite
  try {
    const linhas = JSON.parse(psql('select coalesce(jsonb_agg(t), \'[]\') from (' + sql + ') t', usuarioLogado))
    return { data: q.unico ? (linhas[0] || null) : linhas, error: null }
  } catch (e) { return { data: null, error: { message: String(e.stderr || e.message).split('\n')[0] } } }
}
function pgRpc(nome, args) {
  const params = Object.entries(args || {}).map(([k, v]) =>
    k + ' := ' + (v !== null && typeof v === 'object' ? jsonLit(v) : lit(v))).join(', ')
  try {
    const setof = nome === 'fn_diag_sugestoes'
    const sql = setof
      ? "select coalesce(jsonb_agg(t), '[]') from public." + nome + '(' + params + ') t'
      : 'select to_json(public.' + nome + '(' + params + '))'
    return { data: JSON.parse(psql(sql, usuarioLogado)), error: null }
  } catch (e) {
    const m = /ERROR:\s+(.*)/.exec(String(e.stderr || e.message))
    return { data: null, error: { message: m ? m[1] : 'erro' } }
  }
}
// bytes recebidos pelo "Storage" ficam aqui para o teste conferir (tamanho, EXIF)
const DIR_FOTOS = require('node:path').join(require('node:os').tmpdir(), 'diag-e2e-fotos-' + process.pid)
function pgUpload(bucket, caminho, b64) {
  // igual ao Storage real: corpo vazio é recusado ("No content provided")
  if (!b64) return { error: { message: 'No content provided', statusCode: '400' } }
  try {
    const destino = require('node:path').join(DIR_FOTOS, caminho)
    fs.mkdirSync(require('node:path').dirname(destino), { recursive: true })
    fs.writeFileSync(destino, Buffer.from(b64, 'base64'))
    psql('insert into storage.objects (bucket_id, name) values (' + lit(bucket) + ', ' + lit(caminho) + ')', usuarioLogado)
    return { error: null }
  } catch (e) {
    const msg = String(e.stderr || e.message)
    return { error: { message: /duplicate|exist/i.test(msg) ? 'The resource already exists' : msg.split('\n')[0] } }
  }
}

// ── stub do supabase-js (vai para o navegador no lugar do CDN) ──────────
const STUB = `
window.supabase = { createClient: function () {
  function Q(tabela) { this.q = { tabela: tabela, cols: '*', filtros: [], unico: false } }
  Q.prototype.select = function (c) { this.q.cols = c; return this }
  Q.prototype.eq = function (c, v) { this.q.filtros.push({ op: 'eq', col: c, val: v }); return this }
  Q.prototype.in = function (c, v) { this.q.filtros.push({ op: 'in', col: c, val: v }); return this }
  Q.prototype.order = function (c, o) { this.q.ordem = { col: c, asc: !o || o.ascending !== false }; return this }
  Q.prototype.limit = function (n) { this.q.limite = n; return this }
  Q.prototype.single = function () { this.q.unico = true; return this }
  Q.prototype.maybeSingle = function () { this.q.unico = true; return this }
  Q.prototype.then = function (a, b) { return window.__pgSelect(this.q).then(a, b) }
  return {
    auth: {
      signInWithPassword: function (c) { return window.__login(c.email, c.password) },
      getSession: function () { return Promise.resolve({ data: { session: localStorage.getItem('stub-sessao') ? { expires_at: Date.now() / 1000 + 3600 } : null } }) },
      refreshSession: function () { return Promise.resolve({ error: null }) },
      signOut: function () { localStorage.removeItem('stub-sessao'); return Promise.resolve({}) },
    },
    from: function (t) { return new Q(t) },
    rpc: function (n, a) { return window.__pgRpc(n, a || {}) },
    storage: { from: function (b) { return { createSignedUrl: function (p) { return window.__assinar(b, p).then(function (u) { return { data: { signedUrl: u } } }) }, upload: function (p, corpo) {
      // o app manda ArrayBuffer (bytes); Blob também é aceito aqui, para testar o legado
      var ler = corpo instanceof Blob ? corpo.arrayBuffer() : Promise.resolve(corpo)
      return ler.then(function (ab) {
        var u8 = new Uint8Array(ab || new ArrayBuffer(0)), s = ''
        for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192))
        return window.__pgUpload(b, p, u8.length ? btoa(s) : '')
      })
    } } } },
  }
} }
`

function png1x1() {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 }
  const chunk = (tipo, dados) => { const l = Buffer.alloc(4); l.writeUInt32BE(dados.length); const td = Buffer.concat([Buffer.from(tipo), dados]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }
  const ihdr = Buffer.from([0, 0, 0, 8, 0, 0, 0, 6, 8, 2, 0, 0, 0])   // 8x6, RGB
  const cru = Buffer.alloc(6 * (1 + 8 * 3), 0x7f); for (let y = 0; y < 6; y++) cru[y * 25] = 0
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(cru)), chunk('IEND', Buffer.alloc(0))])
}

;(async () => {
  // microfone falso (tom de teste) para a gravação de áudio das respostas abertas
  const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 },
    geolocation: { latitude: -9.973102, longitude: -67.810245, accuracy: 8 }, permissions: ['geolocation', 'microphone'] })
  const page = await context.newPage()
  const errosJs = []
  page.on('pageerror', e => errosJs.push(String(e)))
  if (process.env.DEBUG) page.on('console', m => console.log('    [console] ' + m.type() + ': ' + m.text()))
  await context.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }))
  await context.route('**/js/vendor/supabase-js-*', r => r.fulfill({ contentType: 'text/javascript', body: STUB }))
  await context.route(SUPA + '/**', r => online ? r.fulfill({ status: 200, body: '' }) : r.abort())
  await page.exposeFunction('__pgSelect', q => online ? pgSelect(q) : { data: null, error: { message: 'Failed to fetch' } })
  await page.exposeFunction('__pgRpc', (n, a) => online ? pgRpc(n, a) : { data: null, error: { message: 'Failed to fetch' } })
  await page.exposeFunction('__pgUpload', (b, p, b64) => online ? pgUpload(b, p, b64) : { error: { message: 'Failed to fetch' } })
  // endereço assinado = os bytes que o "Storage" recebeu
  await page.exposeFunction('__assinar', (b, p) => 'data:image/jpeg;base64,' + fs.readFileSync(require('node:path').join(DIR_FOTOS, p)).toString('base64'))
  await page.exposeFunction('__login', (email, senha) => {
    const uid = { 'tec@x': UID_TEC, 'coord@x': '00000000-0000-0000-0000-0000000000c1', 'coord2@x': '00000000-0000-0000-0000-0000000000c2' }[email]
    if (!uid || senha !== 'senha') return { data: {}, error: { message: 'Invalid login credentials' } }
    usuarioLogado = uid
    return { data: { user: { id: uid } }, error: null }
  })
  await page.addInitScript(() => { window.__marcarSessao = () => localStorage.setItem('stub-sessao', '1') })
  const clicar = sel => page.locator(sel).first().click()
  // SHOTS=<pasta>: salva capturas das telas principais (conferência visual)
  const foto = async nome => { if (process.env.SHOTS) { await page.waitForTimeout(450); await page.screenshot({ path: process.env.SHOTS + '/' + nome + '.png', fullPage: false }) } }
  const pin = async d => { for (const x of d) await page.click('#teclado button[data-d="' + x + '"]') }

  console.log('· app de campo — ponta a ponta')
  await page.goto(BASE + '/pages/diagnostico-app.html')
  // 1ª abertura: a pessoa escolhe o tema antes do login (claro vem marcado)
  await page.locator('#ov-tema').waitFor({ state: 'visible' })
  if (await page.getAttribute('#tema-op-claro', 'aria-pressed') !== 'true') falhar('tema claro não veio marcado na 1ª abertura')
  await clicar('#tema-op-escuro')
  if (await page.evaluate(() => document.documentElement.dataset.tema) !== 'escuro') falhar('prévia do tema escuro não aplicou')
  await foto('tema_escolha')
  // TEMA=escuro roda o fluxo todo no escuro (conferência visual com SHOTS)
  const TEMA = process.env.TEMA === 'escuro' ? 'escuro' : 'claro'
  await clicar('#tema-op-' + TEMA); await clicar('#btn-tema-ok')
  await page.locator('#ov-tema').waitFor({ state: 'hidden' })
  if (await page.evaluate(() => localStorage.getItem('diag_tema')) !== TEMA) falhar('tema escolhido não ficou guardado')
  await page.locator('#t-login').waitFor({ state: 'visible' })
  ok('1ª abertura: escolha do tema (claro/escuro) antes do login')

  // login errado, depois certo
  await page.fill('#login-email', 'tec@x'); await page.fill('#login-senha', 'errada'); await clicar('#btn-login')
  await page.locator('#login-erro').waitFor({ state: 'visible' })
  if (!/incorretos/.test(await page.textContent('#login-erro'))) falhar('mensagem de senha errada')
  await page.fill('#login-senha', 'senha'); await page.evaluate(() => window.__marcarSessao()); await clicar('#btn-login')
  await page.locator('#t-pin').waitFor({ state: 'visible' })
  await foto('pin')
  await pin('1234')
  await page.waitForFunction(() => /Repita/.test(document.getElementById('pin-titulo').textContent))   // baralho confere antes
  if (await page.locator('#pin-casas .pin-carta').count() !== 4) falhar('baralho de PIN (SIGUC) não montou')
  await pin('1234')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await foto('inicio')
  ok('login + criação de PIN')

  // guia de treinamento (motor do SIGUC): convite + botão "?" na 1ª vez
  await page.locator('#ini-guia #guia-convite').waitFor({ state: 'visible' })
  if (await page.locator('#guia-fab').isHidden()) falhar('botão de ajuda não apareceu na tela inicial')
  await clicar('#guia-convite [data-guia-abrir]')
  await page.locator('#guia-raiz .guia-painel').waitFor({ state: 'visible' })
  let passosVistos = 0, destacou = false
  for (;;) {
    passosVistos++
    if (/sincronize/i.test(await page.textContent('#guia-raiz .guia-titulo'))) {
      destacou = await page.locator('#guia-raiz .guia-spot').isVisible()
      if (process.env.SHOTS) { await page.waitForTimeout(500); await foto('guia_passo') }
    }
    const prox = page.locator('#guia-raiz [data-guia-prox]')
    const fim = /Concluir/.test(await prox.textContent())
    await prox.click()
    if (fim) break
    if (passosVistos > 10) falhar('guia não terminou')
  }
  if (passosVistos !== 4) falhar('guia "Primeiros passos" mostrou ' + passosVistos + ' passos (esperado 4)')
  if (!destacou) falhar('passo "sincronize" não destacou o botão real')
  if (!/1 de 7 guias/.test(await page.textContent('#guia-raiz .guia-progresso'))) falhar('central não contou o guia concluído')
  await foto('guia_central')
  if (await page.evaluate(() => localStorage.getItem('siguc_guia_pendentes')) !== '[]') falhar('conclusão do guia ficou na fila de envio ao banco')
  await clicar('#guia-raiz [data-guia-fechar]')
  if (await page.locator('#guia-raiz').isVisible()) falhar('guia não fechou')
  ok('guia de treinamento: convite, 4 passos com destaque, progresso na central')

  // nova entrevista
  if (await page.isDisabled('#btn-nova')) falhar('botão Nova entrevista desabilitado (questionário não baixado)')
  await clicar('#btn-nova')

  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)   // comunidades recarregam (async)
  await page.selectOption('#nova-comunidade', '11111111-1111-1111-1111-111111111111')
  await page.locator('#nova-loc-wrap').waitFor({ state: 'visible' })   // sublocalidade cadastrada pela coordenação
  await page.selectOption('#nova-localidade', '_nova')
  await clicar('#btn-nova-continuar')
  if (!/sublocalidade/.test(await page.textContent('#nova-erro'))) falhar('aceitou "Outra" sublocalidade sem nome')
  await page.selectOption('#nova-localidade', '22222222-2222-2222-2222-222222222221')
  await clicar('#btn-nova-continuar')
  await page.locator('#t-aviso').waitFor({ state: 'visible' })
  if (!/Encarregada de Dados da SEMA\/AC, pelo e-mail divbioac@gmail\.com/.test(await page.textContent('#aviso-texto'))) falhar('aviso ao entrevistado não carregou')
  const avisoTxt = await page.textContent('#aviso-texto')
  if (!/solicitar, separadamente, sua autorização para fotografar/.test(avisoTxt) || !/UNESCO\.\n\nO objetivo/.test(avisoTxt)) falhar('aviso da v4 (parágrafos e autorização das fotos)')
  await clicar('#btn-aceitou')
  if (await page.isHidden('#aviso-erro')) falhar('deixou começar sem marcar o aviso como lido')
  await page.check('#aviso-lido'); await clicar('#btn-aceitou')
  if (!/autoriza ou não as fotos/.test(await page.textContent('#aviso-erro'))) falhar('deixou começar sem a resposta sobre as fotos')
  await foto('aviso')
  await page.check('input[name="aviso-fotos"][value="sim"]'); await clicar('#btn-aceitou')
  if (!/gravar em áudio/.test(await page.textContent('#aviso-erro'))) falhar('deixou começar sem a resposta sobre a gravação de áudio')
  await page.check('input[name="aviso-audio"][value="sim"]'); await clicar('#btn-aceitou')
  await page.locator('#t-ficha').waitFor({ state: 'visible' })
  if (await page.locator('#guia-fab').isVisible()) falhar('botão de ajuda cobrindo a ficha')
  const codigo = await page.textContent('#ficha-codigo')
  if (!/^DSA-XAP-\d{6}-[A-Z0-9]{4}-01$/.test(codigo)) falhar('código da ficha fora do padrão: ' + codigo)
  ok('nova ficha ' + codigo)

  // bloco 1: identificação + moradores
  await page.fill('[data-campo="entrevistado_nome"]', 'Maria da Silva')
  await clicar('[data-chave="sexo_genero"][data-v="mulher"]')
  await page.fill('[data-acao="numero"][data-chave="idade"]', '40'); await page.press('[data-acao="numero"][data-chave="idade"]', 'Tab')
  await clicar('[data-chave="tempo_comunidade"][data-v="nasceu_na_comunidade"]')
  await page.fill('[data-acao="numero"][data-chave="qtd_moradores"]', '3'); await page.press('[data-acao="numero"][data-chave="qtd_moradores"]', 'Tab')
  const idade1 = await page.inputValue('[data-acao="mor"][data-i="0"][data-campo="idade"]')
  if (idade1 !== '40') falhar('1ª linha da P9 não acompanhou a idade do entrevistado (' + idade1 + ')')
  await clicar('[data-acao="mor-adicionar"]'); await clicar('[data-acao="mor-adicionar"]')
  await page.fill('[data-acao="mor"][data-i="1"][data-campo="idade"]', '42')
  await page.selectOption('[data-acao="mor"][data-i="1"][data-campo="sexo_genero"]', 'homem')
  await page.fill('[data-acao="mor"][data-i="1"][data-campo="nome"]', 'João')
  await page.fill('[data-acao="mor"][data-i="2"][data-campo="idade"]', '10')
  await page.selectOption('[data-acao="mor"][data-i="2"][data-campo="sexo_genero"]', 'mulher')
  await page.fill('[data-acao="mor"][data-i="2"][data-campo="parentesco"]', 'filha')
  // escolaridade em lista fechada (v2); doutorado a partir da v3
  await page.selectOption('[data-acao="mor"][data-i="2"][data-campo="escolaridade"]', 'fundamental_incompleto')
  await page.selectOption('[data-acao="mor"][data-i="1"][data-campo="escolaridade"]', 'doutorado_completo')
  await foto('bloco1')
  if (process.env.SHOTS) { await page.waitForTimeout(3900); await page.locator('#bloco-nav').scrollIntoViewIfNeeded(); await foto('fim_bloco') }
  ok('P4–P9 com a 1ª linha sincronizada')

  // bloco 2 (moradia) → 3 (água)
  await clicar('#btn-proximo')
  await clicar('[data-chave="moradia_situacao"][data-v="propria"]')
  await clicar('[data-chave="comunicacao_meios"][data-v="celular"]')
  await clicar('[data-chave="comunicacao_meios"][data-v="nenhum"]')   // exclusiva desmarca celular
  const cel = await page.getAttribute('[data-chave="comunicacao_meios"][data-v="celular"]', 'aria-pressed')
  if (cel !== 'false') falhar('opção exclusiva não desmarcou as outras')
  await clicar('#btn-proximo')
  await clicar('[data-chave="agua_fonte"][data-v="outro"]')
  await page.fill('[data-acao="outro"][data-chave="agua_fonte"]', 'cacimba')
  await clicar('[data-chave="agua_tratada"][data-v="sim"]')
  await clicar('[data-chave="agua_tratamento"][data-v="fervura"]')
  await clicar('[data-chave="agua_tratada"][data-v="nao"]')
  if (await page.locator('[data-chave="agua_tratamento"]').count()) falhar('S1: P18 continuou visível com P17 = Não')
  await clicar('[data-acao="nr"][data-chave="agua_falta"]')
  if (await page.getAttribute('[data-acao="nr"][data-chave="agua_falta"]', 'aria-pressed') !== 'true') falhar('botão Não respondeu')
  await foto('agua')
  ok('salto S1, especifique, exclusiva e "Não respondeu"')

  // bloco 4: P26 derivada aparece como calculada
  await clicar('#btn-proximo')
  if (!/Sim — calculado/.test(await page.textContent('[data-chave="tem_escolar"]'))) falhar('P26 derivada (criança de 10 anos) não mostrou Sim')
  ok('P26 calculada pelos moradores')

  // até as fotos — no caminho, grava a resposta de uma pergunta aberta (v5)
  let gravou = false
  while (!/Fotos/.test(await page.textContent('#ficha-bloco'))) {
    const btnGr = page.locator('[data-acao="audio-gravar"][data-chave="comunidade_problemas"]')
    if (!gravou && await btnGr.count()) {
      if (await page.locator('[data-acao="audio-gravar"][data-chave="sexo_genero"]').count()) falhar('gravação oferecida em pergunta fechada')
      await btnGr.click()
      await page.locator('.gravando #grav-tempo').waitFor()
      await page.waitForTimeout(2300)
      if (!/^0:0[1-9]/.test(await page.textContent('#grav-tempo'))) falhar('cronômetro da gravação parado: ' + await page.textContent('#grav-tempo'))
      await foto('audio_gravando')
      await page.click('[data-acao="audio-parar"]')
      await page.locator('[data-chave="comunidade_problemas"] .clip audio').waitFor({ timeout: 10000 })
      if (!/a transcrever/.test(await page.textContent('.pergunta[data-chave="comunidade_problemas"]'))) falhar('selo "a transcrever" ausente')
      await foto('audio_gravado')
      const ga = await page.evaluate(async u => (await dAudiosDaFicha(u)).map(a => ({ bytes: a.bytes ? a.bytes.byteLength : 0, blob: !!a.blob, mime: a.mime, dur: a.duracao_s, chave: a.pergunta_chave })),
        await page.evaluate(() => App.ficha.uuid_cliente))
      if (ga.length !== 1 || !ga[0].bytes || ga[0].blob || !/^audio\//.test(ga[0].mime) || !(ga[0].dur >= 1)) falhar('áudio no aparelho: ' + JSON.stringify(ga))
      // "Gravar de novo" substitui (uma gravação por pergunta)
      await page.click('[data-acao="audio-gravar"][data-chave="comunidade_problemas"]')
      await page.waitForTimeout(1300)
      await page.click('[data-acao="audio-parar"]')
      await page.locator('[data-chave="comunidade_problemas"] .clip audio').waitFor({ timeout: 10000 })
      if ((await page.evaluate(async u => (await dAudiosDaFicha(u)).length, await page.evaluate(() => App.ficha.uuid_cliente))) !== 1) falhar('regravar deixou duas gravações')
      ok('áudio: só em pergunta aberta, cronômetro, guardado como bytes (' + ga[0].mime + ', ' + ga[0].dur + ' s), regravar substitui')
      gravou = true
    }
    await clicar('#btn-proximo')
  }
  if (!gravou) falhar('botão de gravar não apareceu na P77')
  // foto de verdade (paisagem 2560×1440, ~665 KB) do acervo do projeto
  await page.setInputFiles('input[data-acao="foto"]', { name: 'casa.jpg', mimeType: 'image/jpeg',
    buffer: fs.readFileSync(require('node:path').join(__dirname, '../../assets/foto7.jpeg')) })
  await page.locator('.foto img').first().waitFor({ timeout: 20000 })
  const guardada = await page.evaluate(async u => { const l = await dFotosDaFicha(u); const f = l[0]
    return { bytes: f.bytes ? f.bytes.byteLength : 0, blob: !!f.blob, mime: f.mime, lat: f.lat, origem: f.gps_origem } },
    await page.evaluate(() => App.ficha.uuid_cliente))
  if (!guardada.bytes || guardada.blob) falhar('foto deveria ficar guardada como bytes, não Blob: ' + JSON.stringify(guardada))
  if (guardada.bytes > 350 * 1024) falhar('foto acima do teto de 350 KB: ' + guardada.bytes)
  if (guardada.origem !== 'foto' || Math.abs(guardada.lat - -9.973102) > 1e-6) falhar('GPS da foto: ' + JSON.stringify(guardada))
  // carimbo com as três logos (Governo, SEMA, projeto): a faixa muda em relação à mesma foto sem elas
  const lg = await page.evaluate(async () => (await DiagFoto.prepararLogos()).map(l => { const d = l.im.getContext('2d').getImageData(0, 0, l.im.width, l.im.height).data
    let vis = 0, cor = 0, max = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20) { vis++; max = Math.max(max, d[i + 3]); if (Math.min(d[i], d[i + 1], d[i + 2]) < 240) cor++ }
    return { vis, cor, max } }))
  if (lg.length !== 3 || lg.some(l => !l.vis || l.cor || l.max > 210)) falhar('carimbo sem as três logos em branco translúcido: ' + JSON.stringify(lg))
  // sinal fraco: logo cadastrada que não termina de baixar → cópia do app, em ~2 s
  await context.route('**/plataforma-assets/logos/travada.png*', () => {})
  const fraco = await page.evaluate(async () => {
    const antes = localStorage.getItem('dima_logos_v1'), R = DimaLogos.RESERVA
    const presa = { ...R.projeto, url_escuro: 'https://x.supabase.co/storage/v1/object/public/plataforma-assets/logos/travada.png' }
    localStorage.setItem('dima_logos_v1', JSON.stringify({ topo: R.topo.map(l => ({ ...l, url_escuro: presa.url_escuro })), projeto: presa, parceiros: [] }))
    const t = Date.now(), n = (await DiagFoto._relerLogos()).length
    antes == null ? localStorage.removeItem('dima_logos_v1') : localStorage.setItem('dima_logos_v1', antes)
    return { n, ms: Date.now() - t }
  })
  if (fraco.n !== 3 || fraco.ms < 1500 || fraco.ms > 5000) falhar('logos com sinal fraco: ' + JSON.stringify(fraco))
  ok('foto com carimbo e EXIF guardada como bytes (' + Math.round(guardada.bytes / 1024) + ' KB, GPS da foto)')

  // revisão: pendências avisam, não travam
  await clicar('#btn-proximo')
  await page.locator('#t-revisao').waitFor({ state: 'visible' })
  const itens = await page.locator('#revisao-lista .item-ficha').count()
  if (itens < 10) falhar('revisão deveria listar pendências (veio ' + itens + ')')
  if (await page.locator('#revisao-lista [data-ir="comunidade_problemas"]').count()) falhar('pergunta gravada contou como em branco')
  if (await page.isDisabled('#btn-concluir')) falhar('revisão travou o salvamento')
  await clicar('#revisao-lista [data-ir="saude_onde"]')
  await page.locator('.pergunta.destaque[data-chave="saude_onde"]').waitFor()
  await page.evaluate(() => { sairModoPendencias(); abrirRevisao() })
  await foto('revisao')
  ok('revisão lista ' + itens + ' avisos e leva até a pergunta')

  // modo pendências: uma pergunta por vez, direto ao que falta
  const nPend = await page.evaluate(() => pendentesAgora().length)
  if (!new RegExp('Resolver as ' + nPend + ' pendências').test(await page.textContent('#btn-pendencias'))) falhar('botão de pendências com contagem errada')
  await clicar('#btn-pendencias')
  await page.locator('#pend-barra').waitFor({ state: 'visible' })
  if (!new RegExp('Pendência 1 de ' + nPend).test(await page.textContent('#pend-barra'))) falhar('barra de pendências: ' + await page.textContent('#pend-barra'))
  if (await page.locator('#ficha-corpo .pergunta').count() !== 1) falhar('modo pendências mostrou mais de uma pergunta')
  if (await page.isVisible('#bloco-nav')) falhar('navegação de blocos visível no modo pendências')
  const p1 = await page.getAttribute('#ficha-corpo .pergunta', 'data-chave')
  await clicar('#ficha-corpo [data-acao="nr"]')
  await clicar('#btn-pend-proxima')
  const p2 = await page.getAttribute('#ficha-corpo .pergunta', 'data-chave')
  if (p2 === p1 || !/Pendência 2 de/.test(await page.textContent('#pend-barra'))) falhar('próxima pendência não avançou')
  // muitas pendências: contagem de resolvidas no lugar dos pontos
  if (!/1 resolvida/.test(await page.textContent('#pend-barra'))) falhar('pendência resolvida não contou: ' + await page.textContent('#pend-barra'))
  await clicar('#btn-pend-anterior')
  if (await page.getAttribute('#ficha-corpo .pergunta', 'data-chave') !== p1) falhar('anterior não voltou')
  await clicar('#btn-pend-revisao')
  await page.locator('#t-revisao').waitFor({ state: 'visible' })
  if (await page.evaluate(() => pendentesAgora().length) !== nPend - 1) falhar('"Não respondeu" no modo pendências não resolveu')
  // salto: responder P24 = Sim abre a P25, que entra na fila na hora
  await clicar('#revisao-lista [data-ir="saude_problemas_freq"]')
  await page.locator('.pergunta[data-chave="saude_problemas_freq"]').waitFor()
  const antes = await page.textContent('#pend-barra b')
  await clicar('[data-chave="saude_problemas_freq"][data-v="sim"]')
  const totalDe = t => +/de (\d+)/.exec(t)[1]
  if (totalDe(await page.textContent('#pend-barra b')) !== totalDe(antes) + 1) falhar('pergunta aberta pelo salto não entrou na fila: ' + antes + ' → ' + await page.textContent('#pend-barra'))
  if (!/P25/.test(await page.textContent('#btn-pend-proxima'))) falhar('próxima deveria ser a P25: ' + await page.textContent('#btn-pend-proxima'))
  await foto('pendencias')
  await clicar('#btn-pend-proxima')
  await page.locator('.pergunta[data-chave="saude_problemas_quais"]').waitFor()
  // "Concluir" na última volta à revisão
  await page.evaluate(() => { App.pend.atual = App.pend.seq[App.pend.seq.length - 1].chave; desenharPendencia() })
  if (!/Concluir/.test(await page.textContent('#btn-pend-proxima'))) falhar('última pendência deveria oferecer Concluir')
  await clicar('#btn-pend-proxima')
  await page.locator('#t-revisao').waitFor({ state: 'visible' })
  if (await page.isVisible('#pend-barra')) falhar('barra de pendências ficou ligada')
  ok('modo pendências: uma por vez, anterior/próxima, salto entra na fila, concluir volta à revisão')

  // salvar SEM sinal: fica na fila
  online = false
  await clicar('#btn-concluir')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.waitForTimeout(400)
  if (await page.textContent('#c-fila') !== '1') falhar('ficha deveria estar na fila sem sinal')
  ok('sem sinal: ficha guardada na fila')

  // volta o sinal: envia para o banco (RLS + validação reais)
  online = true
  await clicar('#btn-sync')
  await page.waitForFunction(() => document.getElementById('c-enviada').textContent === '1', null, { timeout: 15000 })
  const f = consulta("select codigo, respostas, alertas, status, localidade_id from diag_fichas where codigo = " + lit(codigo))[0]
  if (!f) falhar('ficha não chegou ao banco')
  if (f.localidade_id !== '22222222-2222-2222-2222-222222222221') falhar('sublocalidade não chegou ao banco')
  if (f.respostas.agua_tratamento) falhar('resposta de pergunta pulada (P18) chegou ao banco')
  if (f.respostas.agua_fonte_outro !== 'cacimba') falhar('especifique não chegou')
  if (f.respostas.agua_falta !== '_nr') falhar('"Não respondeu" não chegou')
  if (f.respostas.tem_escolar !== 'sim') falhar('P26 derivada no banco')
  if (JSON.stringify(f.respostas.comunicacao_meios) !== '["nenhum"]') falhar('exclusiva no banco')
  const mor = consulta("select m.ordem, m.idade, m.e_entrevistado, m.escolaridade, mi.nome from diag_moradores m join diag_fichas f on f.id = m.ficha_id left join diag_moradores_identificacao mi on mi.morador_id = m.id where f.codigo = " + lit(codigo) + ' order by m.ordem')
  if (mor.length !== 3 || !mor[0].e_entrevistado || mor[0].idade !== 40 || mor[1].nome !== 'João' || mor[1].escolaridade !== 'doutorado_completo' || mor[2].escolaridade !== 'fundamental_incompleto') falhar('moradores no banco: ' + JSON.stringify(mor))
  const ident = consulta("select i.entrevistado_nome from diag_fichas_identificacao i join diag_fichas f on f.id = i.ficha_id where f.codigo = " + lit(codigo))[0]
  if (!ident || ident.entrevistado_nome !== 'Maria da Silva') falhar('nome do entrevistado não foi para a identificação')
  const fotos = consulta("select ft.arquivo_url, ft.lat, ft.gps_origem, f.fotos_registradas from diag_fotos ft join diag_fichas f on f.id = ft.ficha_id where f.codigo = " + lit(codigo))
  if (fotos.length !== 1) falhar('foto não registrada no banco')
  if (fotos[0].gps_origem !== 'foto' || Math.abs(fotos[0].lat - -9.973102) > 1e-6 || fotos[0].fotos_registradas !== 1) falhar('GPS/contagem da foto no banco: ' + JSON.stringify(fotos[0]))
  // arquivo recebido: JPEG ≤ 350 KB, lado maior ≤ 1280, EXIF com GPS, data e entrevistador
  const arq = require('node:path').join(DIR_FOTOS, fotos[0].arquivo_url.replace(/^.*\/diagnostico-fotos\//, ''))
  const exif = JSON.parse(execFileSync('python3', ['-c', `
import sys, json
from PIL import Image, ExifTags
im = Image.open(sys.argv[1]); ex = im.getexif()
gps = ex.get_ifd(0x8825); sub = ex.get_ifd(0x8769)
def dec(v, ref): d = float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600; return -d if ref in ('S', 'W') else d
print(json.dumps({'fmt': im.format, 'w': im.width, 'h': im.height, 'artist': ex.get(0x013B), 'desc': ex.get(0x010E),
  'dt': sub.get(0x9003), 'lat': dec(gps[2], gps[1]), 'lon': dec(gps[4], gps[3])}))`, arq], { encoding: 'utf8' }))
  const kb = fs.statSync(arq).size / 1024
  if (exif.fmt !== 'JPEG' || Math.max(exif.w, exif.h) > 1280 || kb > 350) falhar('arquivo da foto: ' + JSON.stringify(exif) + ' ' + kb + ' KB')
  if (exif.artist !== 'Tecnica de Campo' || !/ - (Fonte de agua|Moradia|Esgoto|Lixo|Producao|Acesso|Problema ambiental|Outro)$/.test(exif.desc || '') || !exif.dt ||
      Math.abs(exif.lat - -9.973102) > 1e-5 || Math.abs(exif.lon - -67.810245) > 1e-5) falhar('EXIF da foto: ' + JSON.stringify(exif))
  const obj = consulta("select name from storage.objects where bucket_id = 'diagnostico-fotos'")
  if (obj.length !== 1 || !fotos[0].arquivo_url.endsWith(obj[0].name)) falhar('arquivo da foto × registro')
  const alertasBanco = f.alertas.map(a => a.tipo + ':' + (a.chave || '')).sort().join('|')
  const alertasApp = (await page.evaluate(([c, u]) => dFichasDoUsuario(u).then(l => l.find(x => x.codigo === c).alertas), [codigo, UID_TEC]))
    .map(a => a.tipo + ':' + (a.chave || '')).sort().join('|')
  if (alertasBanco !== alertasApp) falhar('alertas do banco × app divergem')
  const aud = consulta("select a.pergunta_chave, a.mime, a.duracao_s, a.arquivo_url, f.audio_autorizado from diag_audios a join diag_fichas f on f.id = a.ficha_id where f.codigo = " + lit(codigo))
  const objA = consulta("select name from storage.objects where bucket_id = 'diagnostico-audios'")
  if (aud.length !== 1 || aud[0].pergunta_chave !== 'comunidade_problemas' || !aud[0].audio_autorizado || !(aud[0].duracao_s > 0) ||
      objA.length !== 1 || !aud[0].arquivo_url.endsWith(objA[0].name)) falhar('áudio no banco: ' + JSON.stringify({ aud, objA }))
  if (!/audio_sem_transcricao:comunidade_problemas/.test(alertasBanco) || /pendente:comunidade_problemas/.test(alertasBanco)) falhar('alerta do áudio: ' + alertasBanco)
  ok('ficha no banco: sublocalidade, respostas normalizadas, 3 moradores, identificação separada, foto no bucket (JPEG ' + Math.round(kb) + ' KB, EXIF com GPS/data/entrevistador)')

  // legado: foto guardada como Blob (app ≤ 1.6) — a legível vira bytes, a vazia vira "perdida"
  const leg = await page.evaluate(async () => {
    await dFotoSalvar({ uuid_cliente: 'leg00000-0000-0000-0000-000000000001', ficha_uuid: 'leg-ficha', blob: new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }), tema: 'moradia', enviada: false })
    await dFotoSalvar({ uuid_cliente: 'leg00000-0000-0000-0000-000000000002', ficha_uuid: 'leg-ficha', blob: new Blob([], { type: 'image/jpeg' }), tema: 'agua', enviada: false })
    const r = await dFotosMigrarLegado()
    const l = await dFotosDaFicha('leg-ficha')
    const out = { r, boa: l.find(x => x.tema === 'moradia'), ruim: l.find(x => x.tema === 'agua') }
    const res = { r: out.r, boaBytes: out.boa.bytes && out.boa.bytes.byteLength, boaBlob: !!out.boa.blob, ruimPerdida: !!out.ruim.perdida }
    for (const x of l) await dFotoApagar(x.uuid_cliente)
    return res
  })
  if (leg.r.convertidas !== 1 || leg.r.perdidas !== 1 || leg.boaBytes !== 4 || leg.boaBlob || !leg.ruimPerdida) falhar('migração de fotos antigas: ' + JSON.stringify(leg))
  ok('fotos antigas (Blob): legível convertida para bytes, vazia marcada como perdida')

  // reenviar não duplica
  await page.evaluate(async c => { const l = await dFichasDoUsuario('00000000-0000-0000-0000-0000000000e1'); const x = l.find(y => y.codigo === c); x.estado = 'pronta'; await dFichaSalvar(x) }, codigo)
  await clicar('#btn-sync')
  await page.waitForFunction(() => document.getElementById('c-fila').textContent === '0', null, { timeout: 15000 })
  if (consulta('select id from diag_fichas').length !== 1) falhar('reenvio duplicou a ficha')
  ok('reenvio idempotente (continua 1 ficha)')

  // recusa
  await clicar('#btn-nova')
  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)   // comunidades recarregam (async)
  await page.selectOption('#nova-comunidade', '_nova'); await page.fill('#nova-com-outra', 'Colocação Nova Esperança')
  await clicar('#btn-nova-continuar')
  await page.locator('#t-aviso').waitFor({ state: 'visible' })
  if (await page.isChecked('#aviso-lido')) falhar('aviso veio marcado da entrevista anterior')
  if (await page.locator('input[name="aviso-fotos"]:checked').count()) falhar('autorização das fotos veio marcada da entrevista anterior')
  await page.check('#aviso-lido')
  await clicar('#btn-recusou')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-sync')
  await page.waitForFunction(() => document.getElementById('c-enviada').textContent === '2', null, { timeout: 15000 })
  const rec = consulta("select respostas, aceitou_participar, comunidade_nova from diag_fichas where not aceitou_participar")[0]
  if (!rec || JSON.stringify(rec.respostas) !== '{}' || rec.comunidade_nova !== 'Colocação Nova Esperança') falhar('recusa no banco')
  ok('recusa enviada só com comunidade/data/entrevistador')

  // Meu painel: só as fichas desta técnica (outra pessoa com ficha no banco não conta)
  psql("insert into public.usuarios values ('00000000-0000-0000-0000-0000000000e9','Outro Técnico','o@x','tecnico',true)")
  psql("insert into public.diag_fichas (uuid_cliente, codigo, questionario_id, municipio_ibge, comunidade_id, dt_entrevista, finalizada_em, entrevistador_id, aviso_lido, aceitou_participar, respostas, status) " +
       "select gen_random_uuid(), 'DSA-XAP-260926-OUTR-01', questionario_id, municipio_ibge, comunidade_id, dt_entrevista, finalizada_em, '00000000-0000-0000-0000-0000000000e9', true, true, respostas, 'enviada' from public.diag_fichas where codigo = " + lit(codigo))
  await clicar('#btn-sync'); await page.waitForTimeout(800)
  await clicar('#aba-painel')
  await page.locator('#ini-painel .pn-total').waitFor()
  if (await page.textContent('#ini-painel .pn-total b') !== '2') falhar('painel contou ' + await page.textContent('#ini-painel .pn-total b') + ' (esperado 2: só as da técnica)')
  if (!/1\s*recusa/.test(await page.textContent('#ini-painel'))) falhar('painel sem a recusa')
  if (!/3\s*pessoas/.test(await page.textContent('#ini-painel'))) falhar('painel: pessoas nos domicílios')
  if (!/Seringal Cachoeira/.test(await page.textContent('#ini-painel')) || !/Nova Esperança/.test(await page.textContent('#ini-painel'))) falhar('painel por comunidade')
  if (await page.locator('#ini-painel .pn-barras .col').count() !== 14) falhar('gráfico de 14 dias')
  if (await page.isVisible('#ini-lista')) falhar('lista de entrevistas visível na aba painel')
  await foto('painel')
  // sem sinal, o painel abre com a última foto do servidor + a fila do aparelho
  online = false
  await page.evaluate(async u => { const f = (await dFichasDoUsuario(u))[0]; await dFichaSalvar(Object.assign({}, f, { uuid_cliente: 'ffffffff-0000-0000-0000-000000000001', codigo: 'DSA-XAP-TESTE-FILA-01', estado: 'pronta', status_servidor: null, servidor_id: null, treino: false })) }, UID_TEC)
  await page.evaluate(() => desenharPainel())
  if (await page.textContent('#ini-painel .pn-total b') !== '3' || !/1 no aparelho/.test(await page.textContent('#ini-painel'))) falhar('painel offline não somou a fila do aparelho')
  await page.evaluate(() => dFichaApagarLocal('ffffffff-0000-0000-0000-000000000001'))
  online = true
  psql("delete from public.diag_fichas where codigo = 'DSA-XAP-260926-OUTR-01'")
  await clicar('#aba-entrevistas')
  ok('Meu painel: só as fichas da técnica, com recusa, pessoas, comunidades, 14 dias e fila offline')

  // devolução pela coordenação volta para o aparelho
  psql("insert into public.usuarios values ('00000000-0000-0000-0000-0000000000c0','Coord','co@x','coordenacao',true)")
  psql("select public.diag_mudar_status((select id from diag_fichas where codigo = " + lit(codigo) + "), 'devolvida', 'Conferir a P9')", '00000000-0000-0000-0000-0000000000c0')
  await clicar('#btn-sync')
  await page.locator('#ini-lista .selo-devolvida').waitFor({ timeout: 15000 })
  await clicar('#ini-lista .item-ficha:has(.selo-devolvida)')
  // devolvida abre na revisão: motivo no topo e pendências agrupadas
  await page.locator('#t-revisao').waitFor({ state: 'visible' })
  if (!/Conferir a P9/.test(await page.textContent('#revisao-devolvida'))) falhar('motivo da devolução não apareceu na revisão')
  if (await page.isHidden('#btn-pendencias')) falhar('revisão da devolvida sem o botão de pendências')
  await foto('devolvida_revisao')
  await clicar('#btn-revisao-voltar')
  await page.locator('#t-ficha').waitFor({ state: 'visible' })
  if (!/Conferir a P9/.test(await page.textContent('#ficha-devolvida'))) falhar('motivo da devolução não apareceu na ficha')
  // versão da ficha fora do aparelho (ex.: treino devolvido na v1 arquivada): a sincronização baixa…
  const qidDev = await page.evaluate(() => App.ficha.questionario_id)
  const semVersao = () => page.evaluate(async q => { const t = (await dCacheGet('questionarios')) || {}; delete t[q]; await dCacheSet('questionarios', t) }, qidDev)
  await clicar('#btn-ficha-sair'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await semVersao()
  await clicar('#btn-sync'); await page.waitForTimeout(1000)
  if (!(await page.evaluate(async q => !!((await dCacheGet('questionarios')) || {})[q], qidDev))) falhar('sincronização não baixou a versão da ficha devolvida')
  // motivo da devolução em linha própria (não por cima do selo)
  if (await page.$eval('#ini-lista .item-ficha:has(.selo-devolvida) .sub', e => getComputedStyle(e).display) !== 'block') falhar('linhas da ficha na lista não quebram')
  // …e, se ainda faltar, abrir a ficha baixa na hora
  await semVersao()
  await clicar('#ini-lista .item-ficha:has(.selo-devolvida)')
  await page.locator('#t-revisao').waitFor({ state: 'visible' })
  if (!(await page.evaluate(async q => !!((await dCacheGet('questionarios')) || {})[q], qidDev))) falhar('abrir a ficha não baixou a versão que faltava')
  ok('ficha devolvida em versão que não estava no aparelho: baixada na sincronização e ao abrir')
  await clicar('#btn-revisao-voltar'); await page.locator('#t-ficha').waitFor({ state: 'visible' })
  await clicar('#btn-ficha-sair')
  ok('ficha devolvida voltou ao aparelho com o motivo')

  // modo treino: sem a permissão própria, a chave nem aparece
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  if (await page.isVisible('#config-treino-wrap')) falhar('modo treino visível sem a permissão diagnostico_treino')
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  // v8 em RASCUNHO + permissão de treino: o treino usa a mais nova (v8); a ficha real continua na v5 publicada
  psql("insert into public.diag_questionarios (codigo, versao, titulo, estrutura, aviso_entrevistado) select codigo, 8, titulo, estrutura, aviso_entrevistado from public.diag_questionarios where versao = 6")
  psql("insert into public.usuario_permissoes (usuario_id, modulo, valido_de, valido_ate) values ('00000000-0000-0000-0000-0000000000e1','diagnostico_treino', now()-interval '1 day', now()+interval '10 days')")
  await clicar('#btn-sync'); await page.waitForTimeout(800)
  await clicar('#btn-config'); await page.locator('#config-treino-wrap').waitFor({ state: 'visible' })
  await page.check('#config-treino')
  await page.waitForTimeout(300)
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.waitForTimeout(300)
  if (await page.isHidden('#faixa-treino')) falhar('faixa MODO TREINO não apareceu')
  await foto('treino')
  await clicar('#btn-nova')
  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)
  await page.selectOption('#nova-comunidade', '11111111-1111-1111-1111-111111111111')
  await clicar('#btn-nova-continuar')
  await page.locator('#t-aviso').waitFor({ state: 'visible' })
  if (await page.isHidden('#faixa-treino')) falhar('faixa MODO TREINO sumiu no aviso')
  await page.check('#aviso-lido'); await clicar('#btn-recusou')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-sync')
  await page.locator('#ini-lista .selo-treino').waitFor({ timeout: 15000 })
  await page.waitForFunction(() => document.getElementById('c-fila').textContent === '0', null, { timeout: 15000 })
  const tr = consulta("select f.codigo, f.treino, q.versao, q.status as q_status from diag_fichas f join diag_questionarios q on q.id = f.questionario_id where f.treino")
  if (tr.length !== 1 || !/^TRE-XAP-\d{6}-[A-Z0-9]{4}-\d{2}$/.test(tr[0].codigo) || tr[0].versao !== 8 || tr[0].q_status !== 'rascunho')
    falhar('ficha de treino no banco: ' + JSON.stringify(tr))
  if (consulta("select ficha_id from vw_diag_respostas r join diag_fichas f on f.id = r.ficha_id where f.treino").length) falhar('treino entrou nos números')
  // coordenação apaga o treino; as reais ficam
  const nApag = JSON.parse(psql('select public.diag_apagar_treino()', '00000000-0000-0000-0000-0000000000c0'))
  if (nApag !== 1 || consulta('select id from diag_fichas').length !== 2) falhar('apagar treino: ' + nApag)
  // v6 (bloco 7 "A APA e a situação da terra"): numeração, botão "O que é uma APA?" e saltos — no treino, que usa o rascunho
  await clicar('#btn-nova')
  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)
  await page.selectOption('#nova-comunidade', '11111111-1111-1111-1111-111111111111')
  await clicar('#btn-nova-continuar'); await page.locator('#t-aviso').waitFor({ state: 'visible' })
  await page.check('#aviso-lido'); await page.check('input[name="aviso-fotos"][value="nao"]'); await page.check('input[name="aviso-audio"][value="nao"]')
  await clicar('#btn-aceitou'); await page.locator('#t-ficha').waitFor({ state: 'visible' })
  for (let i = 0; i < 12 && !/A APA/.test(await page.textContent('#ficha-bloco')); i++) { await clicar('#btn-proximo'); await page.waitForTimeout(150) }
  if (!/^7 de 12 · A APA e a situação da terra$/.test(await page.textContent('#ficha-bloco'))) falhar('bloco da APA: ' + await page.textContent('#ficha-bloco'))
  const numsApa = await page.$$eval('#ficha-corpo .p-num', els => els.map(e => e.textContent.trim()))
  if (numsApa[0] !== 'P46' || numsApa.includes('P47') || numsApa.includes('P53')) falhar('P46–P53 com saltos iniciais: ' + numsApa.join(','))
  const botoesApa = await page.$$eval('#ficha-corpo .btn-leitura', els => els.map(e => e.closest('.pergunta').dataset.chave))
  if (botoesApa.join(',') !== 'apa_sabe,apa_percepcao,apa_conselho') falhar('botão da APA nas perguntas erradas: ' + botoesApa)
  await clicar('.pergunta[data-chave="apa_sabe"] .btn-leitura'); await page.locator('#ov-leitura').waitFor({ state: 'visible' })
  if (await page.textContent('#ov-leitura-tit') !== 'O que é uma APA?' || !/Área de Proteção Ambiental/.test(await page.textContent('#ov-leitura-txt'))) falhar('texto da APA não abriu')
  await foto('apa_leitura')
  await clicar('#ov-leitura [data-fechar]'); await page.locator('#ov-leitura').waitFor({ state: 'hidden' })
  await clicar('[data-acao="opcao"][data-chave="apa_sabe"][data-v="nao"]')
  if (await page.locator('.pergunta[data-chave="apa_regras"]').count()) falhar('P47 apareceu com "Não" na P46')
  if (!(await page.locator('.pergunta[data-chave="apa_percepcao"]').count())) falhar('P48 sumiu com "Não" na P46')
  await clicar('[data-acao="opcao"][data-chave="apa_sabe"][data-v="ouviu_falar"]')
  if (!(await page.locator('.pergunta[data-chave="apa_regras"]').count())) falhar('P47 não apareceu com "Já ouviu falar"')
  await clicar('[data-acao="opcao"][data-chave="terra_conflitos"][data-v="sim"]')
  if (!(await page.locator('.pergunta[data-chave="terra_conflitos_tipos"] [data-v="orgaos_ambientais"]').count())) falhar('P53 (múltipla) não apareceu com conflito = Sim')
  await page.locator('.pergunta[data-chave="apa_sabe"]').scrollIntoViewIfNeeded(); await foto('apa_bloco')
  const fApa = await page.evaluate(() => App.ficha.uuid_cliente)
  await clicar('#btn-ficha-sair'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.evaluate(async u => { await dFichaApagarLocal(u); await desenharInicio() }, fApa)
  ok('v6: bloco 7 da APA (P46–P53), botão "O que é uma APA?" em P46/P48/P49, P47 só com Sim/Já ouviu falar, P53 múltipla com conflito')
  // desligar: volta ao normal
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  await page.uncheck('#config-treino'); await page.waitForTimeout(300)
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.waitForTimeout(300)
  if (await page.isVisible('#faixa-treino')) falhar('faixa MODO TREINO ficou com o modo desligado')
  ok('modo treino: TRE- na versão em rascunho, faixa, fora dos números, apagado pela coordenação')

  // configurações (padrão SIGUC): perfil, QR de instalação, privacidade
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  await page.waitForTimeout(300)
  if (!/Técnica de Campo/.test(await page.textContent('#cfg-nome'))) falhar('config sem o nome do usuário')
  if (!/DSA v5/.test(await page.textContent('#cfg-quest'))) falhar('config sem a versão do questionário: ' + await page.textContent('#cfg-quest'))
  if (await page.isHidden('#btn-cfg-instalar')) falhar('"Instalar neste celular" escondido fora do app instalado')
  await clicar('#btn-cfg-qr'); await page.locator('#ov-qr').waitFor({ state: 'visible' })
  const qrSrc = await page.getAttribute('#ov-qr-img', 'src')
  if (!/^data:image\/(gif|png)/.test(qrSrc || '')) falhar('QR de instalação não gerado')
  if (!/instalar-diagnostico\.html$/.test(await page.textContent('#ov-qr-link'))) falhar('QR não aponta para a página de instalação')
  await clicar('#ov-qr [data-fechar]'); await page.locator('#ov-qr').waitFor({ state: 'hidden' })
  await clicar('#btn-cfg-privacidade'); await page.locator('#ov-privacidade').waitFor({ state: 'visible' })
  if (!/divbioac@gmail\.com/.test(await page.textContent('#ov-priv-corpo'))) falhar('aviso de privacidade sem a Encarregada')
  await clicar('#ov-privacidade [data-fechar]')
  await clicar('#btn-cfg-instalar'); await page.locator('#ov-instalar').waitFor({ state: 'visible' })
  if (!/Chrome|Safari/.test(await page.textContent('#ov-instalar-passos'))) falhar('instruções de instalação vazias')
  await foto('config_instalar')
  await clicar('#ov-instalar [data-fechar]')
  // aparência: troca na hora, fica guardada e não volta a perguntar ao reabrir
  if (await page.getAttribute('#cfg-tema-' + TEMA, 'aria-pressed') !== 'true') falhar('config não marca o tema atual')
  await clicar('#cfg-tema-escuro')
  if (await page.evaluate(() => document.documentElement.dataset.tema + '|' + localStorage.getItem('diag_tema')) !== 'escuro|escuro') falhar('troca para o escuro não aplicou')
  if (await page.getAttribute('#cfg-tema-escuro', 'aria-pressed') !== 'true') falhar('botão do tema escuro não ficou marcado')
  await page.evaluate(() => document.getElementById('t-config').scrollIntoView())
  await foto('config_escuro')
  await clicar('#cfg-tema-claro')
  if (await page.evaluate(() => document.documentElement.dataset.tema) !== 'claro') falhar('volta para o claro não aplicou')
  await clicar('#cfg-tema-' + TEMA)
  ok('configurações: tema claro/escuro troca na hora e fica guardado')
  await page.evaluate(() => document.getElementById('t-config').scrollIntoView())
  await foto('config')
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })

  // ── área designada (setores da APA, diag_21/23) ──────────────────────
  // setor TA1 (~1,1 km) em volta do ponto do GPS do teste; meta 2, limite 1 por quadrícula
  const DENTRO = { latitude: -9.973102, longitude: -67.810245, accuracy: 8 }
  const FORA = { latitude: -9.990, longitude: -67.810245, accuracy: 8 }
  psql(`select public.fn_diag_setor_carregar('33333333-3333-3333-3333-333333333333', 'TA1', 1, 'Beira-rio', 'rural', 2, 120, 600,
          '{"type":"Polygon","coordinates":[[[-67.8155,-9.9781],[-67.8050,-9.9781],[-67.8050,-9.9681],[-67.8155,-9.9681],[-67.8155,-9.9781]]]}',
          '{}', array[-67.8155,-9.9781,-67.8050,-9.9681]);
        update public.diag_setores set limite_celula = 1 where codigo = 'TA1';
        insert into public.diag_designacoes (setor_id, entrevistador_id, meta)
          select id, '${UID_TEC}', 2 from public.diag_setores where codigo = 'TA1';`)
  await clicar('#btn-sync')
  await page.locator('#ini-areas .area-lista').waitFor({ timeout: 15000 })
  if (!/Setor 1 · Beira-rio/.test(await page.textContent('#ini-areas')) || !/0 de 2/.test(await page.textContent('#ini-areas')))
    falhar('quadro "Minhas áreas": ' + await page.textContent('#ini-areas'))
  await page.locator('#ini-areas .area-sit-dentro').waitFor({ timeout: 10000 })
  await foto('area_inicio')
  ok('início: "Minhas áreas" com a meta (0 de 2) e "dentro da área agora"')
  if (!(await page.isVisible('#btn-ini-mapa'))) falhar('botão fixo do mapa não aparece no início')
  // "Meu painel" também traz o mapa (prévia + botão que abre o mapa completo)
  await clicar('#aba-painel')
  await page.locator('#ini-painel .pn-mapa .dmapa-pol').first().waitFor({ timeout: 10000 })
    .catch(async () => falhar('Meu painel sem o mapa: ' + await page.innerHTML('#ini-painel')))
  await clicar('#ini-painel [data-area-mapa]')
  await page.locator('#t-mapa').waitFor({ state: 'visible' })
  await clicar('#btn-mapa-voltar')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#aba-entrevistas')
  ok('Meu painel: quadro com o mapa da área e botão para o mapa completo')

  const abrirNovaNaApa = async () => {
    await clicar('#btn-nova')
    await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)
    await page.selectOption('#nova-comunidade', '33333333-3333-3333-3333-333333333333')
    await page.locator('#nova-area').waitFor({ state: 'visible' })
  }
  await abrirNovaNaApa()
  await page.locator('#nova-area .area-ok', { hasText: 'Entrevista 1 de 2' }).waitFor({ timeout: 10000 })
  await foto('area_nova_dentro')
  // "Outra" dentro da APA: não começa (nem pelo ponto, nem pelo nome) e leva à APA da lista
  await page.selectOption('#nova-comunidade', '_nova'); await page.fill('#nova-com-outra', 'Ramal qualquer')
  await page.locator('#nova-area [data-area-usar-apa]').waitFor({ timeout: 10000 })
  if (!(await page.isDisabled('#btn-nova-continuar'))) falhar('"Outra" dentro da APA deixou começar')
  await foto('area_nova_outra')
  await context.setGeolocation({ latitude: -9.5, longitude: -68.5, accuracy: 8 })
  await page.locator('#nova-area').waitFor({ state: 'hidden', timeout: 10000 })
  if (await page.isDisabled('#btn-nova-continuar')) falhar('"Outra" longe da APA ficou travada')
  const nomeApa = await page.evaluate(async () => (await dCacheGet('comunidades')).find(c => c.id === '33333333-3333-3333-3333-333333333333').nome)
  await page.fill('#nova-com-outra', nomeApa.toLowerCase() + ' - SETOR 2')
  await page.locator('#nova-area [data-area-usar-apa]').waitFor({ timeout: 10000 })
  await context.setGeolocation(DENTRO)
  await clicar('#nova-area [data-area-usar-apa]')
  await page.locator('#nova-area .area-ok', { hasText: 'Entrevista 1 de 2' }).waitFor({ timeout: 10000 })
  if (await page.inputValue('#nova-comunidade') !== '33333333-3333-3333-3333-333333333333') falhar('botão não escolheu a APA')
  ok('"Outra" dentro da APA (ou com o nome dela) não começa; o botão escolhe a APA da lista')
  // saiu da área: não começa e oferece o pedido de autorização
  await context.setGeolocation(FORA)
  await page.locator('#nova-area .area-erro', { hasText: 'fora da sua área' }).waitFor({ timeout: 10000 })
  if (!(await page.isDisabled('#btn-nova-continuar'))) falhar('deixou começar fora da área designada')
  await foto('area_nova_fora')
  await clicar('#nova-area [data-area-pedir]'); await page.locator('#ov-pedido').waitFor({ state: 'visible' })
  await clicar('#btn-ped-enviar')
  if (await page.isHidden('#ped-erro')) falhar('pedido de autorização sem motivo foi aceito')
  await page.fill('#ped-motivo', 'Colega da área vizinha adoeceu'); await page.fill('#ped-qtd', '3')
  await clicar('#btn-ped-enviar'); await page.locator('#ov-pedido').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => /Pedido (enviado|guardado)/.test(document.body.textContent), null, { timeout: 10000 })
  const ped = consulta(`select status, quantidade, lat, motivo from public.diag_area_pedidos where entrevistador_id = '${UID_TEC}'`)
  if (ped.length !== 1 || ped[0].status !== 'pendente' || ped[0].quantidade !== 3 || Number(ped[0].lat) !== -9.99) falhar('pedido no banco: ' + JSON.stringify(ped))
  ok('fora da área: não deixa começar; pedido de autorização chega à coordenação (posição com 4 casas)')

  // de volta à área: começa com o número 1; a faixa da ficha avisa ao sair
  await context.setGeolocation(DENTRO)
  await page.locator('#nova-area .area-ok', { hasText: 'Entrevista 1 de 2' }).waitFor({ timeout: 10000 })
  await clicar('#btn-nova-continuar'); await page.locator('#t-aviso').waitFor({ state: 'visible' })
  await page.check('#aviso-lido'); await page.check('input[name="aviso-fotos"][value="nao"]'); await page.check('input[name="aviso-audio"][value="nao"]')
  await clicar('#btn-aceitou'); await page.locator('#t-ficha').waitFor({ state: 'visible' })
  await page.locator('#ficha-area.area-sit-dentro', { hasText: 'entrevista 1 de 2' }).waitFor({ timeout: 10000 })
  await context.setGeolocation(FORA)
  await page.locator('#ficha-area.area-sit-fora').waitFor({ timeout: 10000 })
  await foto('area_ficha_fora')
  await context.setGeolocation(DENTRO)
  await page.locator('#ficha-area.area-sit-dentro').waitFor({ timeout: 10000 })
  ok('ficha: faixa "dentro da área · entrevista 1 de 2", vira alerta ao sair e volta ao entrar')
  await page.evaluate(() => concluirFicha())
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-sync')
  await page.waitForFunction(() => document.getElementById('c-fila').textContent === '0', null, { timeout: 15000 })
  const fc1 = consulta(`select c.situacao, c.numero_designado, c.celula, g.ini_lat, g.fim_lat
    from public.diag_fichas_campo c join public.diag_fichas f on f.id = c.ficha_id
    left join public.diag_fichas_campo_gps g on g.ficha_id = c.ficha_id
    where f.comunidade_id = '33333333-3333-3333-3333-333333333333'`)
  if (fc1.length !== 1 || fc1[0].situacao !== 'dentro' || fc1[0].numero_designado !== 1 || !fc1[0].celula || fc1[0].ini_lat == null || fc1[0].fim_lat == null)
    falhar('apuração da ficha no banco: ' + JSON.stringify(fc1))
  ok('servidor: ficha dentro, número 1, quadrícula e posição de início e fim gravadas')

  // dispersão: o mesmo trecho já tem 1 (limite 1) ⇒ pede justificativa
  await abrirNovaNaApa()
  await page.locator('#nova-area .area-aviso', { hasText: 'neste trecho' }).waitFor({ timeout: 10000 })
  if (!/Entrevista <b>2 de 2/.test(await page.innerHTML('#nova-area'))) falhar('2ª entrevista não recebeu o número 2')
  await clicar('#btn-nova-continuar')
  await page.waitForFunction(() => /mesmo trecho/.test(document.getElementById('nova-erro').textContent), null, { timeout: 5000 })
    .catch(async () => falhar('começou no trecho cheio sem justificativa: ' + await page.textContent('#nova-erro')))
  if ((await page.evaluate(() => App.tela)) !== 't-nova') falhar('saiu da tela sem a justificativa')
  await page.fill('#area-just-conc', 'As casas ficam todas na beira do ramal')
  await clicar('#btn-nova-continuar'); await page.locator('#t-aviso').waitFor({ state: 'visible' })
  await page.check('#aviso-lido'); await clicar('#btn-recusou')   // recusa: não gasta número
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await abrirNovaNaApa()
  await page.locator('#nova-area', { hasText: 'Entrevista 2 de 2' }).waitFor({ timeout: 10000 })
  // mapa da área (diag_26): no mesmo lugar da 1ª entrevista, avisa casa já visitada
  await page.locator('#nova-area .area-aviso', { hasText: 'Possível casa já visitada' }).waitFor({ timeout: 10000 })
  await clicar('#nova-area [data-area-mapa]')
  await page.locator('#t-mapa').waitFor({ state: 'visible' })
  await page.waitForFunction(() => document.querySelectorAll('#mapa-area .dmapa-pt').length >= 2 &&
    document.querySelector('#mapa-area .dmapa-eu') && document.querySelector('#mapa-area .dmapa-pol.meu'), null, { timeout: 10000 })
    .catch(async () => falhar('mapa sem pontos/posição/setor: ' + await page.innerHTML('#mapa-area')))
  const cores = await page.evaluate(() => [...document.querySelectorAll('#mapa-area .dmapa-pol')].map(p => getComputedStyle(p).stroke))
  if (!cores.length || cores.some(c => !c || c === 'none') || !/\(sua área\)/.test(await page.textContent('#mapa-setores')))
    falhar('setores sem cor própria ou sem legenda: ' + JSON.stringify(cores))
  const recs = await page.evaluate(() => [...document.querySelectorAll('#mapa-area .dmapa-pt')].map(c => [c.classList.contains('rec'), getComputedStyle(c).fill]))
  if (!recs.some(x => x[0]) || recs.some(x => x[0] !== (x[1] === 'rgb(211, 18, 27)')) || await page.locator('#mapa-area .dmapa-x').count() !== recs.filter(x => x[0]).length) falhar('recusa deveria ser o único ponto vermelho, com ×: ' + JSON.stringify(recs))
  if (!/1 entrevista\(s\) sua\(s\).*1 recusa/.test(await page.textContent('#mapa-resumo'))) falhar('resumo do mapa: ' + await page.textContent('#mapa-resumo'))
  await page.locator('#mapa-perto', { hasText: 'Possível casa já visitada' }).waitFor({ timeout: 10000 })
  const alvo = await page.evaluate(() => { const r = document.querySelector('#mapa-area .dmapa-pt.prop:not(.rec)').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await page.mouse.click(alvo[0], alvo[1])
  await page.waitForFunction(() => /Sua (entrevista|recusa)/.test(document.getElementById('mapa-info').textContent), null, { timeout: 5000 })
    .catch(async () => falhar('toque no ponto: ' + await page.textContent('#mapa-info')))
  await foto('area_mapa')
  // resumo (diag_30): a própria enviada abre; a do colega e a que está só no aparelho, não; sem sinal, avisa
  const ovCasa = page.locator('#ov-casa')
  if (await ovCasa.isVisible()) { await clicar('#ov-casa [data-fechar]') }
  await page.evaluate(() => tocarCasa({ propria: false, lat: -9.98, lon: -67.98, data: '2026-12-21' }))
  if (await ovCasa.isVisible()) falhar('resumo abriu para entrevista de colega')
  await page.evaluate(() => { const c = App.mapaCasas.find(c => c.propria && !c.local && !c.recusa); if (c) tocarCasa(c); else throw new Error('sem casa própria do servidor') })
  await ovCasa.locator('text=A família não autorizou fotos').waitFor({ timeout: 8000 })
  if (!/Entrevista nº 1/.test(await ovCasa.innerText()) || !/Técnica de Campo/.test(await ovCasa.innerText())) falhar('resumo próprio: ' + await ovCasa.innerText())
  await clicar('#ov-casa [data-fechar]')
  if (await ovCasa.isVisible() || await page.innerHTML('#ov-casa-corpo')) falhar('resumo não foi apagado ao fechar')
  online = false
  await page.evaluate(() => tocarCasa(App.mapaCasas.find(c => c.propria && !c.local && !c.recusa)))
  await ovCasa.locator('.dgc-nota', { hasNotText: 'Carregando' }).waitFor({ timeout: 15000 })
  if (!/Sem internet|Não foi possível/.test(await ovCasa.innerText())) falhar('resumo sem sinal: ' + await ovCasa.innerText())
  online = true
  await page.keyboard.press('Escape')
  await clicar('#btn-mapa-voltar')
  await page.locator('#t-nova').waitFor({ state: 'visible' })
  ok('mapa da área: setor, você, casas (entrevista e recusa), aviso de casa já visitada e toque no ponto')
  await clicar('#nova-area [data-voltar], #t-nova [data-voltar]')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  ok('dispersão: trecho cheio exige justificativa; recusa não gasta o número da meta')
  if (errosJs.length) falhar('erros de JavaScript na página (área designada): ' + errosJs.join(' | '))

  // página pública de instalação (aberta pelo QR)
  const pgInst = await browser.newPage({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1' })
  const errosInst = []; pgInst.on('pageerror', e => errosInst.push(e.message))
  await pgInst.goto(BASE + '/pages/instalar-diagnostico.html')
  if (!/\/pages\/diagnostico-app\.html$/.test(await pgInst.textContent('#link-app'))) falhar('link do app na página de instalação')
  if (await pgInst.evaluate(() => document.querySelector('main .cartao').id) !== 'c-ios') falhar('iPhone não vê o cartão do iPhone primeiro')
  if (process.env.SHOTS) await pgInst.screenshot({ path: process.env.SHOTS + '/instalar.png' })
  if (errosInst.length) falhar('erros na página de instalação: ' + errosInst.join(' | '))
  await pgInst.close()
  ok('configurações: perfil, QR de instalação, privacidade, instalar (Android/iPhone)')

  // reabrir o app: PIN (errado, depois certo)
  await page.reload()
  await page.locator('#t-pin').waitFor({ state: 'visible' })
  await pin('9999')
  await page.locator('#pin-erro').waitFor({ state: 'visible' })
  await pin('1234')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  ok('reabrir com PIN (errado recusado)')

  // coordenação: sem "modo treino" não entra; com ele, entra SÓ em treino
  page.on('dialog', d => d.accept())
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  await clicar('#btn-sair'); await page.locator('#t-login').waitFor({ state: 'visible' })
  await page.fill('#login-email', 'coord2@x'); await page.fill('#login-senha', 'senha'); await clicar('#btn-login')
  await page.locator('#login-erro').waitFor({ state: 'visible' })
  if (!/não é entrevistador.*Diagnóstico — entrevistador.*modo treino/.test(await page.textContent('#login-erro'))) falhar('mensagem para coordenação sem treino: ' + await page.textContent('#login-erro'))
  await page.fill('#login-email', 'coord@x'); await page.fill('#login-senha', 'senha'); await page.evaluate(() => window.__marcarSessao()); await clicar('#btn-login')
  await page.locator('#t-pin').waitFor({ state: 'visible' })
  await pin('2468')
  await page.waitForFunction(() => /Repita/.test(document.getElementById('pin-titulo').textContent))
  await pin('2468')
  await page.locator('#t-inicio').waitFor({ state: 'visible' }); await page.waitForTimeout(400)
  if (await page.isHidden('#faixa-treino')) falhar('coordenação entrou fora do modo treino')
  if (!/só em modo treino/.test(await page.textContent('#ini-avisos'))) falhar('aviso de "só treino" ausente')
  await clicar('#btn-nova')
  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)
  await page.selectOption('#nova-comunidade', '11111111-1111-1111-1111-111111111111'); await page.waitForTimeout(200)
  await clicar('#btn-nova-continuar'); await page.locator('#t-aviso').waitFor({ state: 'visible' })
  await page.check('#aviso-lido'); await clicar('#btn-recusou')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-sync')
  await page.waitForFunction(() => document.getElementById('c-fila').textContent === '0', null, { timeout: 15000 })
  const fc = consulta("select codigo, treino from diag_fichas where entrevistador_id = '00000000-0000-0000-0000-0000000000c1'")
  if (fc.length !== 1 || !fc[0].treino || !/^TRE-/.test(fc[0].codigo)) falhar('ficha da coordenação: ' + JSON.stringify(fc))
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  if (!(await page.isDisabled('#config-treino')) || !(await page.isChecked('#config-treino'))) falhar('coordenação conseguiu desligar o treino')
  ok('coordenação: sem "modo treino" não entra; com ele, entra só em treino (TRE-)')

  // quem gere, sem designação: vê a casa do colega no mapa e abre o resumo com foto (diag_29/30)
  psql("update public.diag_fichas set fotos_autorizadas = true, fotos_registradas = 1 where comunidade_id = '33333333-3333-3333-3333-333333333333' and aceitou_participar")
  psql("update public.diag_fotos set ficha_id = (select id from public.diag_fichas where comunidade_id = '33333333-3333-3333-3333-333333333333' and aceitou_participar limit 1)")
  await page.evaluate(() => abrirMapaArea('t-inicio'))
  await page.locator('#t-mapa').waitFor({ state: 'visible' })
  await page.locator('#mapa-area .dmapa-pt.col:not(.rec)').first().waitFor({ timeout: 10000 })
  if (!/Toque num ponto para ver o resumo/.test(await page.textContent('#mapa-quem'))) falhar('texto do mapa para quem gere')
  const pc = await page.evaluate(() => { const r = document.querySelector('#mapa-area .dmapa-pt.col:not(.rec)').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await page.mouse.click(pc[0], pc[1])
  await page.locator('#ov-casa h5', { hasText: 'Fotos (1)' }).waitFor({ timeout: 8000 })
  await page.waitForFunction(() => { const i = document.querySelector('#ov-casa [data-foto] img'); return i && i.naturalWidth > 0 }, null, { timeout: 8000 })
  if (!/Técnica de Campo/.test(await page.innerText('#ov-casa'))) falhar('resumo para quem gere sem entrevistador')
  if (await page.evaluate(() => { const c = document.querySelector('.ov-casa'); return c.scrollWidth > c.clientWidth })) falhar('resumo passa da largura')
  await foto('mapa_resumo')
  await clicar('#ov-casa [data-foto]')
  await page.waitForFunction(() => document.getElementById('ov-foto-img').naturalWidth > 0, null, { timeout: 8000 })
  await foto('mapa_resumo_foto')
  await page.keyboard.press('Escape')
  if (await page.isVisible('#ov-foto') || !(await page.isVisible('#ov-casa'))) falhar('Esc da foto fechou o resumo junto')
  await clicar('#ov-casa [data-fechar]')
  await clicar('#btn-mapa-voltar'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  ok('mapa: quem gere abre o resumo com foto da entrevista do colega; entrevistador, só da própria')

  // sessão encerrada em outro aparelho: o PIN abre, mas o app avisa no início e no mapa, e deixa entrar de novo
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.evaluate(() => localStorage.removeItem('stub-sessao'))
  await page.evaluate(() => sincronizar(true))
  await page.locator('#ini-avisos [data-entrar]').waitFor({ state: 'visible', timeout: 8000 })
  await page.evaluate(() => abrirMapaArea('t-inicio'))
  await page.locator('#mapa-sessao [data-entrar]').waitFor({ state: 'visible', timeout: 8000 })
  await foto('sem_sessao_mapa')
  await clicar('#mapa-sessao [data-entrar]'); await page.locator('#t-login').waitFor({ state: 'visible' })
  await page.fill('#login-email', 'coord@x'); await page.fill('#login-senha', 'senha'); await page.evaluate(() => window.__marcarSessao()); await clicar('#btn-login')
  await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await page.waitForFunction(() => !document.querySelector('#ini-avisos [data-entrar]'), null, { timeout: 8000 })
  await clicar('#btn-config'); await page.locator('#t-config').waitFor({ state: 'visible' })
  ok('sessão encerrada: aviso no início e no mapa, com botão para entrar; some depois de entrar')

  // família não autoriza fotos: a ficha segue, o bloco de fotos fica sem câmera
  await clicar('#t-config [data-voltar]'); await page.locator('#t-inicio').waitFor({ state: 'visible' })
  await clicar('#btn-nova')
  await page.selectOption('#nova-municipio', '1200708'); await page.waitForTimeout(300)
  await page.selectOption('#nova-comunidade', '11111111-1111-1111-1111-111111111111'); await page.waitForTimeout(200)
  await clicar('#btn-nova-continuar'); await page.locator('#t-aviso').waitFor({ state: 'visible' })
  await page.check('#aviso-lido'); await page.check('input[name="aviso-fotos"][value="nao"]'); await page.check('input[name="aviso-audio"][value="nao"]'); await clicar('#btn-aceitou')
  await page.locator('#t-ficha').waitFor({ state: 'visible' })
  await page.evaluate(() => { App.bloco = DiagForm.blocos().length - 1; desenharBloco() })
  await page.locator('#ficha-corpo', { hasText: 'não autorizou fotos' }).waitFor({ timeout: 5000 })
  if (await page.locator('#ficha-corpo input[type=file]').count()) falhar('câmera disponível sem autorização das fotos')
  await page.evaluate(() => { App.bloco = DiagForm.blocos().findIndex(b => b.perguntas.some(p => p.chave === 'comunidade_problemas')); desenharBloco() })
  if (await page.locator('[data-acao="audio-gravar"]').count()) falhar('gravação disponível sem autorização do áudio')
  await foto('fotos_nao_autorizadas')
  ok('fotos e áudio: autorizações separadas obrigatórias ao aceitar; "Não" deixa a ficha sem câmera e sem gravação')

  if (errosJs.length) falhar('erros de JavaScript na página: ' + errosJs.join(' | '))
  await browser.close()
  console.log('OK — app de campo passou de ponta a ponta')
})().catch(e => { console.error(e); process.exit(1) })
