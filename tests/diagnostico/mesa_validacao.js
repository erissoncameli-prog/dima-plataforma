// ════════════════════════════════════════════════════════════════════════
// Aba "Validação" da mesa (pages/diagnostico.html), ponta a ponta.
// Chamado por rodar_app.sh DEPOIS de app_fluxo.js (usa o mesmo banco local).
// O supabase-js do CDN vira um stub que executa cada consulta COMO o
// usuário logado (set role authenticated + jwt sub): o RLS e as RPCs são os
// reais. Cobre: lista e filtros, ficha aberta (avisos, identificação,
// moradores com a escolaridade da v2, foto por URL assinada), apagar foto,
// devolver/validar/reabrir/descartar pela RPC, e a leitura do consultor
// externo sem identificação, sem fotos e sem botões.
// ════════════════════════════════════════════════════════════════════════
'use strict'
const { chromium } = require('playwright')
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')

const BASE = process.env.BASE
const TEC = '00000000-0000-0000-0000-0000000000e1'
const COORD = '00000000-0000-0000-0000-0000000000c0'
const CONS = '00000000-0000-0000-0000-0000000000ce'
let usuarioLogado = COORD

function falhar(msg) { console.error('FALHOU: ' + msg); process.exit(1) }
function ok(msg) { console.log('  ✓ ' + msg) }
function lit(v) {
  if (v === null || v === undefined) return 'null'
  if (Array.isArray(v)) return 'array[' + v.map(lit).join(',') + ']::text[]'
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return "'" + String(v).replace(/'/g, "''") + "'"
}
function psql(sql, como) {
  const pre = como ? "set role authenticated; select set_config('request.jwt.claim.sub', '" + como + "', false);\n" : ''
  return execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-qAtX'], { input: pre + sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim().split('\n').pop()
}
function consulta(sql) { return JSON.parse(psql("select coalesce(jsonb_agg(t), '[]') from (" + sql + ') t')) }
// planilha baixada → nomes das abas + todo o texto (sharedStrings e células inline)
async function xlsxTexto(download) {
  const caminho = require('node:path').join(require('node:os').tmpdir(), 'dg-' + Date.now() + '.xlsx')
  await download.saveAs(caminho)
  const out = execFileSync('python3', ['-c', `
import sys, zipfile, re
z = zipfile.ZipFile(sys.argv[1])
wb = z.read('xl/workbook.xml').decode()
print('|'.join(re.findall(r'<sheet [^>]*name="([^"]+)"', wb)))
txt = ''.join(z.read(n).decode() for n in z.namelist() if n.startswith('xl/sharedStrings') or n.startswith('xl/worksheets/sheet'))
print(txt)`, caminho], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  fs.unlinkSync(caminho)
  const i = out.indexOf('\n')
  return { abas: out.slice(0, i).split('|').map(a => a.replace(/&amp;/g, '&')), texto: out.slice(i + 1) }
}
function erroPg(e) { const m = /ERROR:\s+(.*)/.exec(String(e.stderr || e.message)); return { message: m ? m[1] : 'erro' } }

// supabase-js → SQL (só o que a mesa usa)
function where(filtros) {
  const w = filtros.map(f => f.op === 'eq' ? f.col + ' = ' + lit(f.val)
    : f.op === 'lte' ? f.col + ' <= ' + lit(f.val)
    : f.op === 'neq' ? f.col + ' <> ' + lit(f.val)
    : f.col + ' in (' + (f.val.length ? f.val.map(lit).join(',') : 'null') + ')')
  return w.length ? ' where ' + w.join(' and ') : ''
}
function pgQuery(q) {
  try {
    if (q.acao === 'update') return { data: null, error: null }          // registrar acesso: irrelevante aqui
    if (q.acao === 'delete') { psql('delete from public.' + q.tabela + where(q.filtros), usuarioLogado); return { data: null, error: null } }
    if (q.contar) return { data: null, count: +psql('select count(*) from public.' + q.tabela + where(q.filtros), usuarioLogado), error: null }
    let sql = 'select ' + q.cols + ' from public.' + q.tabela + where(q.filtros)
    if (q.ordem) sql += ' order by ' + q.ordem.col + (q.ordem.asc ? ' asc' : ' desc')
    const linhas = JSON.parse(psql("select coalesce(jsonb_agg(t), '[]') from (" + sql + ') t', usuarioLogado))
    return { data: q.unico ? (linhas[0] || null) : linhas, error: null }
  } catch (e) { return { data: null, error: erroPg(e) } }
}
function pgRpc(nome, args) {
  const params = Object.entries(args || {}).map(([k, v]) => k + ' := ' + lit(v)).join(', ')
  const vazio = ['diag_setor_meta', 'diag_setor_ajustar', 'diag_designacao_alterar', 'diag_designacao_encerrar']   // returns void
  const sql = ['fn_diag_agregados', 'fn_lgpd_conferir_tabelas', 'diag_campo_entrevistadores'].includes(nome)   // setof
    ? "select coalesce(jsonb_agg(t), '[]') from public." + nome + '(' + params + ') t'
    : vazio.includes(nome) ? "select 'null' from (select public." + nome + '(' + params + ')) t'
    : 'select to_json(public.' + nome + '(' + params + '))'
  try { return { data: JSON.parse(psql(sql, usuarioLogado)), error: null } }
  catch (e) { return { data: null, error: erroPg(e) } }
}
// URL assinada: só se o RLS do storage deixar este usuário ler o objeto
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAEUlEQVR4nGNoaGhgwAIGUBQAqu4ZwQ0fQ5UAAAAASUVORK5CYII='
function pgAssinar(bucket, caminho) {
  const pode = psql('select exists (select 1 from storage.objects where bucket_id = ' + lit(bucket) + ' and name = ' + lit(caminho) + ')', usuarioLogado)
  return pode === 't' ? { data: { signedUrl: PNG }, error: null } : { data: null, error: { message: 'Object not found' } }
}

const STUB = `
window.supabase = { createClient: function () {
  function Q(t) { this.q = { tabela: t, cols: '*', filtros: [], unico: false, acao: 'select' } }
  Q.prototype.select = function (c, o) { this.q.cols = c || '*'; if (o && o.head) this.q.contar = true; return this }
  Q.prototype.neq = function (c, v) { this.q.filtros.push({ op: 'neq', col: c, val: v }); return this }
  Q.prototype.eq = function (c, v) { this.q.filtros.push({ op: 'eq', col: c, val: v }); return this }
  Q.prototype.in = function (c, v) { this.q.filtros.push({ op: 'in', col: c, val: v }); return this }
  Q.prototype.lte = function (c, v) { this.q.filtros.push({ op: 'lte', col: c, val: v }); return this }
  Q.prototype.or = function () { return this }
  Q.prototype.order = function (c, o) { this.q.ordem = { col: c, asc: !o || o.ascending !== false }; return this }
  Q.prototype.limit = function () { return this }
  Q.prototype.single = function () { this.q.unico = true; return this }
  Q.prototype.maybeSingle = function () { this.q.unico = true; return this }
  Q.prototype.update = function () { this.q.acao = 'update'; return this }
  Q.prototype.delete = function () { this.q.acao = 'delete'; return this }
  Q.prototype.then = function (a, b) { return window.__pgQuery(this.q).then(a, b) }
  return {
    auth: {
      getSession: function () { return window.__uid().then(function (u) { return { data: { session: { user: { id: u }, access_token: 'x', expires_at: Date.now() / 1000 + 3600 } } } }) },
      onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } } },
      signOut: function () { return Promise.resolve({}) },
    },
    from: function (t) { return new Q(t) },
    rpc: function (n, a) { return window.__pgRpc(n, a || {}) },
    storage: { from: function (b) { return { createSignedUrl: function (p) { return window.__assinar(b, p) } } } },
  }
} }`

// ── Dados: duas fichas novas da técnica (v2), com identificação, moradores e foto ──
function semear() {
  const q2 = psql("select id from public.diag_questionarios where codigo = 'DSA' and versao = 2")
  const ficha = (uuid, cod, resp) => JSON.stringify({
    uuid_cliente: uuid, codigo: cod, questionario_id: q2, municipio_ibge: 1200708,
    comunidade_id: '11111111-1111-1111-1111-111111111111', localidade_id: '22222222-2222-2222-2222-222222222221',
    dt_entrevista: '2026-10-02', finalizada_em: new Date().toISOString(), aviso_lido: true, aceitou_participar: true,
    respostas: resp, entrevistado_nome: 'Maria da Silva', lat: -9.9731, lon: -67.8102, gps_precisao_m: 8 })
  const mor = JSON.stringify([
    { ordem: 1, nome: 'Maria da Silva', idade: 40, sexo_genero: 'mulher', parentesco: 'responsável', escolaridade: 'medio_completo', e_entrevistado: true },
    { ordem: 2, nome: 'J.', idade: 10, sexo_genero: 'homem', parentesco: 'filho', escolaridade: 'fundamental_incompleto' }])
  const u1 = 'aaaa1111-0000-0000-0000-000000000001', u2 = 'aaaa1111-0000-0000-0000-000000000002'
  const url = 'https://x.supabase.co/storage/v1/object/public/diagnostico-fotos/' + u1 + '/f0000000-0000-0000-0000-00000000f001.jpg'
  psql("insert into storage.objects (bucket_id, name, owner) values ('diagnostico-fotos', '" + u1 + "/f0000000-0000-0000-0000-00000000f001.jpg', '" + TEC + "')")
  const fotos = JSON.stringify([{ uuid_cliente: 'f0000000-0000-0000-0000-00000000f001', tema: 'moradia', arquivo_url: url, tirada_em: new Date().toISOString() }])
  const rpc = (f, m, ft) => psql('select public.diag_enviar_ficha($a$' + f + '$a$::jsonb, $b$' + m + '$b$::jsonb, $c$' + ft + '$c$::jsonb)', TEC)
  rpc(ficha(u1, 'DSA-XAP-261002-MESA-01', { sexo_genero: 'mulher', idade: 40, qtd_moradores: 2, agua_fonte: 'outro', agua_fonte_outro: 'cacimba', agua_falta: '_nr' }), mor, fotos)
  rpc(ficha(u2, 'DSA-XAP-261002-MESA-02', { sexo_genero: 'mulher', idade: 55, qtd_moradores: 2 }), mor, '[]')
  // o celular registrou 2 fotos, só 1 chegou (a outra ficou no aparelho)
  psql("update public.diag_fichas set fotos_registradas = 2 where codigo = 'DSA-XAP-261002-MESA-01'")
  psql("insert into public.usuarios values ('" + COORD + "','Coord','co@x','coordenacao',true) on conflict do nothing")
  // acesso por módulo liberado: sem a linha, a página manda para sem-acesso.html
  psql("insert into public.usuario_permissoes (usuario_id, modulo, valido_de) values ('" + COORD + "','diagnostico', now()-interval '1 day') on conflict do nothing")
  // consultor externo precisa da permissão do módulo
  psql("insert into public.usuarios values ('" + CONS + "','Consultora','ce@x','consultor_externo',true) on conflict do nothing")
  psql("insert into public.usuario_permissoes (usuario_id, modulo, valido_de) values ('" + CONS + "','diagnostico', now()-interval '1 day') on conflict do nothing")
}

;(async () => {
  semear()
  const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined })
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
  const page = await context.newPage()
  const errosJs = []
  page.on('pageerror', e => errosJs.push(e.message))
  if (process.env.DEBUG) page.on('console', m => console.log('[console]', m.text()))
  page.on('dialog', d => d.accept())
  await context.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: STUB }))
  await context.route('**/js/vendor/supabase-js-*', r => r.fulfill({ contentType: 'text/javascript', body: STUB }))
  // fontes do Google etc.: vazio (a rota do CDN acima fica fora deste filtro)
  await context.route(u => !u.href.startsWith(BASE) && !u.href.startsWith('https://cdn.jsdelivr.net/'), r => r.fulfill({ body: '' }))
  await page.exposeFunction('__pgQuery', pgQuery)
  await page.exposeFunction('__pgRpc', pgRpc)
  await page.exposeFunction('__assinar', pgAssinar)
  await page.exposeFunction('__uid', () => usuarioLogado)
  const foto = async n => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }) } }
  const linha = cod => page.locator('.dgv-tab tbody tr', { hasText: cod })

  console.log('· mesa — aba Validação')
  await page.goto(BASE + '/pages/diagnostico.html?aba=validacao')
  // 1º acesso: escolha do tema; depois, seletor no topo (mesmo 'diag_tema' do app)
  await page.locator('#dgm-escolha').waitFor({ timeout: 15000 })
  if (await page.getAttribute('#dgm-op-claro', 'aria-pressed') !== 'true') falhar('mesa: claro não veio marcado no 1º acesso')
  const TEMA = process.env.TEMA === 'escuro' ? 'escuro' : 'claro'
  await page.click('#dgm-op-escuro')
  if (await page.evaluate(() => document.documentElement.dataset.tema) !== 'escuro') falhar('mesa: prévia do escuro não aplicou')
  await page.click('#dgm-op-' + TEMA); await page.click('#dgm-tema-ok')
  await page.locator('#dgm-escolha').waitFor({ state: 'detached' })
  if (await page.evaluate(() => localStorage.getItem('diag_tema')) !== TEMA) falhar('mesa: tema escolhido não ficou guardado')
  const outro = TEMA === 'claro' ? 'escuro' : 'claro'
  await page.click('.dgm-tema [data-dgm-tema="' + outro + '"]')
  if (await page.evaluate(() => document.documentElement.dataset.tema + '|' + localStorage.getItem('diag_tema')) !== outro + '|' + outro) falhar('mesa: seletor do topo não trocou o tema')
  await page.click('.dgm-tema [data-dgm-tema="' + TEMA + '"]')
  if (!(await page.evaluate(() => document.body.classList.contains('dgm') && !!getComputedStyle(document.querySelector('.main-content')).getPropertyValue('--pri-600')))) falhar('mesa: design system não carregou')
  ok('tema: escolha no 1º acesso, seletor no topo, design system só nesta página')
  await page.locator('.dgv-tab').waitFor({ timeout: 15000 })
  if (!(await linha('MESA-01').count()) || !(await linha('MESA-02').count())) falhar('fichas aguardando não listadas')
  if (await page.locator('.dgv-tab tbody tr', { hasText: 'TRE-' }).count()) falhar('treino apareceu sem "mostrar treino"')
  await foto('mesa_lista')
  ok('lista: aguardando validação, treino escondido')

  // ficha aberta
  await linha('MESA-01').click()
  await page.locator('.dgv-gaveta .dgv-ident').waitFor()
  const corpo = await page.textContent('.dgv-g-corpo')
  if (!/Maria da Silva/.test(corpo) || !/GPS -9,9731/.test(corpo)) falhar('identificação ausente para a coordenação')
  if (!/Médio completo/.test(corpo) || !/Fundamental incompleto/.test(corpo)) falhar('escolaridade da v2 sem rótulo')
  if (!/Outra: cacimba/.test(corpo)) falhar('"especifique" não mostrado')
  if (!/aviso\(s\) da revisão/.test(corpo)) falhar('avisos da revisão ausentes')
  if (!(await page.locator('.dgv-resp.aviso', { hasText: 'Não respondeu' }).count())) falhar('"Não respondeu" sem destaque')
  await page.waitForFunction(() => /^data:image/.test((document.querySelector('.dgv-foto img') || {}).src || ''))
  if (!/registrou 2 fotos; chegaram 1/.test(await page.textContent('.dgv-fotos-faltam'))) falhar('mesa sem o aviso de fotos que não chegaram')
  await foto('mesa_ficha')
  ok('ficha: avisos, identificação, moradores (v2), "especifique" e foto assinada')

  // apagar foto
  await page.click('.dgv-foto button')
  await page.waitForFunction(() => !document.querySelector('.dgv-foto'))
  if (consulta("select f.id from diag_fotos f join diag_fichas x on x.id = f.ficha_id where x.codigo = 'DSA-XAP-261002-MESA-01'").length) falhar('foto não apagada')
  if (!consulta("select 1 from diag_expurgo_arquivos where caminho like 'aaaa1111-0000-0000-0000-000000000001/%'").length) falhar('arquivo da foto fora da fila de expurgo')
  ok('apagar foto (registro some, arquivo vai para a fila de expurgo)')

  // devolver: motivo obrigatório
  await page.click('.dgv-dev')
  await page.click('#dgv-acoes .btn-primary')
  if (consulta("select status from diag_fichas where codigo = 'DSA-XAP-261002-MESA-01'")[0].status !== 'enviada') falhar('devolveu sem motivo')
  await page.fill('#dgv-motivo', 'Conferir a P19 com a família')
  await page.click('#dgv-acoes .btn-primary')
  await page.locator('.dgv-g-topo .dgv-st-devolvida').waitFor()
  const d = consulta("select status, motivo_devolucao from diag_fichas where codigo = 'DSA-XAP-261002-MESA-01'")[0]
  if (d.status !== 'devolvida' || d.motivo_devolucao !== 'Conferir a P19 com a família') falhar('devolução no banco: ' + JSON.stringify(d))
  if (!/Aguardando → Devolvida.*Conferir a P19/.test(await page.textContent('.dgv-hist'))) falhar('histórico sem a devolução')
  ok('devolver ao técnico (motivo obrigatório, histórico)')
  await page.click('.dgv-g-topo button')

  // validar (com aviso de confirmação) e reabrir
  await linha('MESA-02').click()
  await page.locator('#dgv-acoes .btn-primary').waitFor()
  await page.click('#dgv-acoes .btn-primary')                     // Validar (confirm aceito)
  await page.locator('.dgv-g-topo .dgv-st-validada').waitFor()
  const v = consulta("select status, validado_em, validado_por from diag_fichas where codigo = 'DSA-XAP-261002-MESA-02'")[0]
  if (v.status !== 'validada' || !v.validado_em || v.validado_por !== COORD) falhar('validação no banco: ' + JSON.stringify(v))
  await page.click('.dgv-dev')                                     // Reabrir
  await page.fill('#dgv-motivo', 'Reabrir: idade da P6 divergente')
  await page.click('#dgv-acoes .btn-primary')
  await page.locator('.dgv-g-topo .dgv-st-devolvida').waitFor()
  await page.click('.dgv-desc')                                    // descartar a devolvida
  await page.fill('#dgv-motivo', 'Entrevista duplicada')
  await page.click('#dgv-acoes .btn-danger')
  await page.locator('.dgv-g-topo .dgv-st-descartada').waitFor()
  const hist = consulta("select h.status_para from diag_fichas_historico h join diag_fichas f on f.id = h.ficha_id where f.codigo = 'DSA-XAP-261002-MESA-02' order by h.id").map(h => h.status_para)
  if (hist.join('>') !== 'enviada>validada>devolvida>descartada') falhar('transições: ' + hist.join('>'))
  if (await page.locator('#dgv-acoes .btn').count()) falhar('ficha descartada ainda com botões')
  ok('validar → reabrir → descartar, pela RPC (histórico completo)')
  await page.click('.dgv-g-topo button')
  await page.click('.dgv-chip:has-text("Todas")')
  await page.check('.dgv-check input')
  const temTreino = consulta('select 1 from diag_fichas where treino').length > 0   // criado pelo app_fluxo.js
  if (temTreino && !(await page.locator('.dgv-tab tbody tr', { hasText: 'TRE-' }).count())) falhar('"mostrar treino" não mostrou o treino')
  ok('filtros: todas e mostrar treino')

  // exportação identificada (coordenação): confirmação obrigatória, registro no banco
  await page.click('#dgv-btn-exportar')
  await page.locator('#dge-ov .dge-modal').waitFor()
  await page.check('#dge-ov label:has-text("Devolvidas") input')
  await page.check('#dge-ov .dge-ident input[type=radio]')
  if (!(await page.isDisabled('#dge-exportar'))) falhar('exportação identificada sem a confirmação de uso interno')
  await page.check('#dge-ciente')
  await foto('mesa_exportar')
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dge-exportar')])
  const xIdent = await xlsxTexto(dl)
  if (!['Fichas', 'Moradores', 'Dicionário', 'Sobre'].every(a => xIdent.abas.includes(a))) falhar('abas da planilha: ' + xIdent.abas)
  if (!/Maria da Silva/.test(xIdent.texto) || !/cacimba/.test(xIdent.texto) || !/Médio completo/.test(xIdent.texto) || !/IDENTIFICADA/.test(xIdent.texto))
    falhar('planilha identificada sem nome/especifique/rótulos')
  if (/TRE-[A-Z]{3}-\d/.test(xIdent.texto)) falhar('treino na planilha')
  await page.locator('#dgv-exportacoes .dge-tag.i').waitFor()
  const regs = consulta('select perfil, identificada, com_texto, n_fichas from diag_exportacoes order by id')
  if (regs.length !== 1 || !regs[0].identificada || !regs[0].com_texto || regs[0].n_fichas < 1) falhar('registro da exportação: ' + JSON.stringify(regs))
  // padrão: sem identificação, com texto aberto
  await page.click('#dgv-btn-exportar')
  await page.check('#dge-ov label:has-text("Devolvidas") input')
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#dge-exportar')])
  const xPad = await xlsxTexto(dl2)
  if (/Maria da Silva/.test(xPad.texto) || /-9[.,]97/.test(xPad.texto)) falhar('planilha padrão com nome ou GPS')
  if (!/cacimba/.test(xPad.texto)) falhar('planilha padrão da coordenação sem o especifique')
  ok('exportação .xlsx: identificada só com confirmação, padrão sem nome/GPS, 4 abas, registrada')

  // consultor externo: lê sem identificação, fotos e botões
  usuarioLogado = CONS
  await page.goto(BASE + '/pages/diagnostico.html?aba=validacao')
  await page.locator('.dgv-chips').waitFor({ timeout: 15000 })
  if ((await page.textContent('.dg-aba[data-aba="validacao"]')).trim() !== 'Fichas') falhar('aba do consultor deveria se chamar "Fichas"')
  if (await page.locator('.dg-aba[data-aba="admin"]').count()) falhar('consultor vê a aba Admin')
  await page.click('.dgv-chip:has-text("Todas")')
  await linha('MESA-01').click()
  await page.locator('.dgv-g-corpo .dgv-bloco').first().waitFor()
  const c = await page.textContent('.dgv-g-corpo')
  if (/Maria da Silva/.test(c) || /GPS/.test(c) || (await page.locator('.dgv-ident').count())) falhar('consultor viu identificação')
  if (await page.locator('.dgv-foto, #dgv-acoes .btn').count()) falhar('consultor viu fotos ou botões')
  if (!/Médio completo/.test(c)) falhar('consultor não vê as respostas')
  await foto('mesa_consultor')
  ok('consultor externo: lê respostas sem nome, GPS, fotos e botões')
  await page.click('.dgv-g-topo button')
  await page.click('#dgv-btn-exportar')
  await page.locator('#dge-ov .dge-modal').waitFor()
  if (await page.locator('#dge-ov .dge-ident').count()) falhar('consultor vê a opção identificada')
  await page.check('#dge-ov label:has-text("Devolvidas") input')
  const [dl3] = await Promise.all([page.waitForEvent('download'), page.click('#dge-exportar')])
  const xCons = await xlsxTexto(dl3)
  if (/Maria da Silva/.test(xCons.texto) || /cacimba/.test(xCons.texto)) falhar('planilha do consultor com nome ou texto aberto')
  if (!/Médio completo/.test(xCons.texto)) falhar('planilha do consultor sem as respostas fechadas')
  if (await page.locator('#dgv-exportacoes .card').count()) falhar('consultor vê o registro de exportações')
  if (consulta("select 1 from diag_exportacoes where perfil = 'consultor_externo' and not com_texto and not identificada").length !== 1) falhar('exportação do consultor não registrada')
  ok('consultor: exportação só padrão, sem texto aberto, registrada')

  // Indicadores: menos de 5 fichas → oculto; com 5, números do banco
  usuarioLogado = COORD
  const validadas = () => consulta("select 1 from diag_fichas where status = 'validada' and not treino and aceitou_participar").length
  const copiar = n => psql("insert into public.diag_fichas (uuid_cliente, codigo, questionario_id, municipio_ibge, comunidade_id, dt_entrevista, finalizada_em, entrevistador_id, aviso_lido, aceitou_participar, respostas, status, validado_em) " +
    "select gen_random_uuid(), 'DSA-XAP-261002-IND' || lpad(g::text, 2, '0') || '-01', questionario_id, municipio_ibge, comunidade_id, dt_entrevista, finalizada_em, entrevistador_id, true, true, respostas || '{\"genero_oportunidades_iguais\": \"sim\"}'::jsonb, 'validada', now() " +
    "from public.diag_fichas, generate_series(" + n + ") g where codigo = 'DSA-XAP-261002-MESA-01'")
  const faltam = 4 - validadas()
  if (faltam > 0) copiar('1, ' + faltam)
  await page.goto(BASE + '/pages/diagnostico.html?aba=indicadores')
  await page.locator('#dg-indicadores .dgi-card').first().waitFor({ timeout: 15000 })
  if (!(await page.locator('#dg-indicadores .dgi-oculto').count())) falhar('com 4 fichas os números deveriam estar ocultos')
  if (/100,0%/.test(await page.textContent('#dg-indicadores'))) falhar('número apareceu com menos de 5 fichas')
  copiar('11, 11')
  await page.click('.dgi-seg button:has-text("Por município")'); await page.click('.dgi-seg button:has-text("Geral")')
  // P5 (todas responderam) sai com número; P19 (todas "Não respondeu" → 0 válidas) continua oculta
  await page.waitForFunction(() => [...document.querySelectorAll('#dg-indicadores .dgi-card')].some(c => /Sexo\/gênero/.test(c.textContent) && /100,0%/.test(c.textContent)), null, { timeout: 15000 })
  if (!(await page.locator('.dgi-card', { hasText: 'falta água' }).locator('.dgi-oculto').count())) falhar('pergunta com 0 respostas válidas deveria ficar oculta')
  const n5 = validadas()
  if (!new RegExp('^' + n5 + '\\b').test((await page.textContent('#dg-indicadores .dgi-nums .dg-num b')).trim())) falhar('fichas no cálculo: ' + await page.textContent('#dg-indicadores .dgi-nums'))
  const cartaoSexo = page.locator('.dgi-card', { hasText: 'Sexo/gênero' }).first()
  if (!/Mulher[\s\S]*100,0%/.test(await cartaoSexo.textContent())) falhar('P5 sem 100% de mulheres: ' + await cartaoSexo.textContent())
  if (await page.locator('.dgi-card', { hasText: 'Nome do entrevistado' }).count()) falhar('pergunta de identificação virou indicador')
  if (!/sempre por sexo/.test(await page.textContent('#dg-indicadores'))) falhar('bloco de gênero sem o recorte por sexo')
  if (!/Mulheres/.test(await page.locator('.dgi-card', { hasText: 'mesmas oportunidades' }).textContent())) falhar('P60 não veio por sexo')
  await foto('mesa_indicadores')
  await page.click('.dgi-seg button:has-text("Por comunidade")')
  await page.locator('.dgi-tab td', { hasText: 'Seringal Cachoeira' }).first().waitFor({ timeout: 15000 })
  await page.check('.dgi-ctrl label:has-text("Separar por sexo") input')
  await page.locator('.dgi-tab th', { hasText: 'Sexo' }).first().waitFor()
  const [dl4] = await Promise.all([page.waitForEvent('download'), page.click('.dgi-ctrl button:has-text("Baixar indicadores")')])
  const xInd = await xlsxTexto(dl4)
  if (!xInd.abas.includes('Indicadores') || !/Seringal Cachoeira/.test(xInd.texto)) falhar('planilha de indicadores')
  ok('indicadores: supressão abaixo de 5, números do banco, recorte por comunidade e por sexo, planilha')
  psql("delete from public.diag_fichas where codigo like 'DSA-XAP-261002-IND%'")

  // ── Áudio (v5): ouvir, transcrever; validar só com tudo transcrito ──
  usuarioLogado = COORD
  {
    const q2 = psql("select id from public.diag_questionarios where codigo = 'DSA' and versao = 2")
    const u3 = 'aaaa1111-0000-0000-0000-000000000003', a3 = 'a0000000-0000-0000-0000-0000000000a3'
    psql("insert into storage.objects (bucket_id, name, owner) values ('diagnostico-audios', '" + u3 + "/" + a3 + ".webm', '" + TEC + "')")
    const ficha = JSON.stringify({ uuid_cliente: u3, codigo: 'DSA-XAP-261002-MESA-03', questionario_id: q2, municipio_ibge: 1200708,
      comunidade_id: '11111111-1111-1111-1111-111111111111', dt_entrevista: '2026-10-02', finalizada_em: new Date().toISOString(),
      aviso_lido: true, aceitou_participar: true, audio_autorizado: true, respostas: { sexo_genero: 'mulher', idade: 50, qtd_moradores: 1 },
      audios: [{ uuid_cliente: a3, pergunta_chave: 'comunidade_problemas', mime: 'audio/webm', duracao_s: 74, bytes: 120000,
        arquivo_url: 'https://x.supabase.co/storage/v1/object/public/diagnostico-audios/' + u3 + '/' + a3 + '.webm' }] })
    const mor = JSON.stringify([{ ordem: 1, idade: 50, sexo_genero: 'mulher', escolaridade: 'medio_completo', e_entrevistado: true }])
    psql('select public.diag_enviar_ficha($a$' + ficha + '$a$::jsonb, $b$' + mor + '$b$::jsonb, $c$[]$c$::jsonb)', TEC)
  }
  await page.goto(BASE + '/pages/diagnostico.html?aba=validacao')
  await page.locator('.dgv-tab').waitFor({ timeout: 15000 })
  await linha('MESA-03').click()
  await page.locator('#dgv-audios').waitFor({ timeout: 15000 })
  if (!/1 resposta\(s\) gravada\(s\) sem transcrição/.test(await page.textContent('#dgv-audios'))) falhar('mesa sem o aviso de áudio sem transcrição')
  if (!/P77 · Quais são os principais problemas/.test(await page.textContent('#dgv-audios')) && !/problemas da comunidade/.test(await page.textContent('#dgv-audios'))) falhar('pergunta do áudio não identificada')
  await page.waitForFunction(() => /^data:/.test((document.querySelector('#dgv-audios audio') || {}).src || ''))
  // Validar fica bloqueado; atalhos levam ao áudio; controles de transcrição
  if (!(await page.isDisabled('#dgv-btn-validar'))) falhar('Validar liberado com áudio sem transcrição')
  if (!/Transcreva P\d+ antes de validar/.test(await page.textContent('#dgv-acoes'))) falhar('dica de validação bloqueada ausente')
  if (!(await page.locator('.dgv-g-corpo .dgv-gravada.pend', { hasText: 'Gravada em áudio — transcrever' }).count())) falhar('pergunta gravada aparece como "Em branco"')
  await foto('mesa_audio')
  await page.click('.dgv-audio-barra button')
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('#dgv-audios textarea'), null, { timeout: 5000 })
  await page.click('#dgv-audios .dgv-vel button[data-vel="0.75"]')
  if (await page.evaluate(() => document.querySelector('#dgv-audios audio').playbackRate) !== 0.75) falhar('velocidade 0,75× não aplicada')
  await page.locator('#dgv-audios').scrollIntoViewIfNeeded(); await foto('mesa_audio_secao')
  // IA local: o motor real (Whisper no navegador) precisa baixar o modelo — no teste
  // entra um motor falso pelo gancho _testar; o que se testa é o fluxo da tela
  await page.evaluate(() => DiagTranscricaoIA._testar({
    decodificar: async () => new Float32Array(16000),
    motor: async () => { await new Promise(r => setTimeout(r, 300)); return 'Estrada ruim no inverno falta posto de saude' } }))
  await page.click('#dgv-audios .dgv-ia-btn')
  await page.waitForFunction(() => /Estrada ruim/.test((document.querySelector('#dgv-audios textarea') || {}).value || ''), null, { timeout: 10000 })
  if (!(await page.locator('#dgv-audios textarea.dgv-ia').count()) || !/Rascunho da IA/.test(await page.textContent('.dgv-ia-status'))) falhar('sugestão da IA sem a marca de rascunho')
  if (consulta("select a.transcricao_origem from diag_audios a join diag_fichas f on f.id = a.ficha_id where f.codigo = 'DSA-XAP-261002-MESA-03'")[0].transcricao_origem) falhar('sugestão da IA salvou sozinha')
  await foto('mesa_audio_ia')
  // a pessoa ouve e corrige antes de salvar
  await page.fill('#dgv-audios textarea', 'Estrada ruim no inverno; falta posto de saúde')
  await page.click('#dgv-audios .btn-primary')
  await page.locator('#dgv-audios .dgv-nota', { hasText: 'Transcrito por Coord' }).waitFor({ timeout: 15000 })
  await page.locator('#dgv-audios').scrollIntoViewIfNeeded(); await foto('mesa_audio_transcrito')
  const org = consulta("select a.transcricao_origem, a.transcricao_modelo from diag_audios a join diag_fichas f on f.id = a.ficha_id where f.codigo = 'DSA-XAP-261002-MESA-03'")[0]
  if (org.transcricao_origem !== 'ia_local' || !/whisper/.test(org.transcricao_modelo || '')) falhar('origem da transcrição: ' + JSON.stringify(org))
  if (!/sugestão da IA local, conferida/.test(await page.textContent('#dgv-audios'))) falhar('mesa sem a marca "sugestão da IA local, conferida"')
  const tr = consulta("select respostas->>'comunidade_problemas' as txt, alertas from diag_fichas where codigo = 'DSA-XAP-261002-MESA-03'")[0]
  if (tr.txt !== 'Estrada ruim no inverno; falta posto de saúde' || JSON.stringify(tr.alertas).includes('audio_sem_transcricao')) falhar('transcrição no banco: ' + JSON.stringify(tr))
  if (await page.isDisabled('#dgv-btn-validar')) falhar('Validar continuou bloqueado depois da transcrição')
  if (!(await page.locator('.dgv-g-corpo .dgv-gravada', { hasText: 'gravada · ouvir' }).count())) falhar('resposta transcrita sem o atalho para o áudio')
  await page.click('#dgv-btn-validar')
  await page.locator('.dgv-g-topo .dgv-st-validada').waitFor({ timeout: 15000 })
  // consultor externo: ficha sem a seção de áudios
  usuarioLogado = CONS
  await page.goto(BASE + '/pages/diagnostico.html?aba=validacao')
  await page.locator('.dgv-chips').waitFor({ timeout: 15000 })
  await page.click('.dgv-chip:has-text("Todas")')
  await linha('MESA-03').click()
  await page.locator('.dgv-g-corpo .dgv-bloco').first().waitFor()
  if (await page.locator('#dgv-audios').count()) falhar('consultor viu os áudios')
  usuarioLogado = COORD
  ok('áudio: Validar bloqueado até transcrever, atalho e controles (0,75×), sugestão da IA local como rascunho conferido, consultor não vê')

  // ── Equipe de campo (diag_21/23): designar, fichas com problema, validar com justificativa, pedido ──
  usuarioLogado = COORD
  psql(`insert into public.diag_comunidades (id, municipio_ibge, nome) values ('44444444-4444-4444-4444-444444444444', 1200708, 'APA Mesa') on conflict do nothing;
        select public.fn_diag_setor_carregar('44444444-4444-4444-4444-444444444444', 'TM1', 1, 'Ramal do Mel', 'rural', 3, 120, 600,
          '{"type":"Polygon","coordinates":[[[-67.8155,-9.9781],[-67.8050,-9.9781],[-67.8050,-9.9681],[-67.8155,-9.9681],[-67.8155,-9.9781]]]}',
          '{"apoio":"Escola"}', array[-67.8155,-9.9781,-67.8050,-9.9681]);`)
  await page.goto(BASE + '/pages/diagnostico.html?aba=campo')
  await page.locator('#dgc-com').waitFor({ timeout: 15000 })
  await page.selectOption('#dgc-com', '44444444-4444-4444-4444-444444444444')
  await page.locator('#dg-campo .dmapa-pol').first().waitFor()   // abre no modo Casas (diag_26)
  await page.click('text=Designar entrevistador')
  await page.locator('#dgc-pessoa').waitFor()
  if (await page.inputValue('.dgc-multi .dgc-qtd') !== '3') falhar('campo: meta sugerida do setor não veio na designação')
  await page.selectOption('#dgc-pessoa', TEC)
  await page.click('#dgc-ov .btn-primary')
  await page.locator('#dg-campo .dg-tab', { hasText: 'Ramal do Mel' }).first().waitFor()
  const desig = consulta("select id, meta, tipo from public.diag_designacoes d where d.setor_id = (select id from public.diag_setores where codigo = 'TM1')")
  if (desig.length !== 1 || desig[0].meta !== 3) falhar('campo: designação no banco ' + JSON.stringify(desig))
  await foto('mesa_campo')
  ok('equipe de campo: setor da APA no mapa, designação com a meta sugerida (pela RPC)')
  // meta do setor ajustada no painel (com motivo)
  await page.click('#dg-campo >> text=Ajustar')
  await page.locator('#dgc-msetor').waitFor()
  await page.fill('#dgc-msetor', '5')
  await page.click('#dgc-ov .btn-primary')
  await page.waitForFunction(() => /meta do setor mudou/.test(document.getElementById('dgc-erro').textContent))
  await page.fill('#dgc-mmot', 'Contagem de casas maior')
  await page.click('#dgc-ov .btn-primary')
  await page.locator('#dg-campo td', { hasText: '(ajustada)' }).waitFor({ timeout: 10000 })
  if (consulta("select meta_sugerida from public.diag_setores where codigo = 'TM1'")[0].meta_sugerida !== 5) falhar('campo: meta do setor não gravou')
  // a mesma pessoa não ganha 2ª designação no mesmo setor: a caixa fica travada
  await page.click('text=Designar entrevistador'); await page.locator('#dgc-pessoa').waitFor()
  await page.selectOption('#dgc-pessoa', TEC)
  if (!(await page.isDisabled('.dgc-multi .dgc-sel'))) falhar('campo: deixou designar de novo no mesmo setor')
  await page.evaluate(() => dgcFechar())
  ok('meta do setor ajustada no painel com motivo; setor já designado à pessoa fica travado')

  const qId = psql("select id from public.diag_questionarios where status = 'publicado' order by versao desc limit 1")
  const enviarCampo = (u, cod, lat, extra) => psql('select public.diag_enviar_ficha($a$' + JSON.stringify(Object.assign({
    uuid_cliente: u, codigo: cod, questionario_id: qId, municipio_ibge: 1200708, comunidade_id: '44444444-4444-4444-4444-444444444444',
    dt_entrevista: '2026-11-15', finalizada_em: new Date().toISOString(), aviso_lido: true, aceitou_participar: true, respostas: {},
    designacao_id: desig[0].id, gps_ini_lat: lat, gps_ini_lon: -67.8102, gps_ini_precisao_m: 8, gps_fim_lat: lat, gps_fim_lon: -67.8102, gps_fim_precisao_m: 8 }, extra || {})) +
    '$a$::jsonb, $b$[]$b$::jsonb, $c$[]$c$::jsonb)', TEC)
  enviarCampo('bbbb2222-0000-0000-0000-000000000001', 'DSA-XAP-261115-CAMP-01', -9.9731)
  enviarCampo('bbbb2222-0000-0000-0000-000000000003', 'DSA-XAP-261115-CAMP-03', -9.9712, { aceitou_participar: false })
  // CAMP-01 com o que o balão mostra: nome, respostas, moradores e fotos
  {
    const pasta = 'bbbb2222-0000-0000-0000-000000000001/', idF = "(select id from public.diag_fichas where codigo = 'DSA-XAP-261115-CAMP-01')"
    psql(`update public.diag_fichas set respostas = '{"sexo_genero":"mulher","idade":44,"agua_fonte":"outro","agua_fonte_outro":"cacimba","energia_fonte":"_nr"}', fotos_registradas = 3 where id = ${idF};
      insert into public.diag_fichas_identificacao (ficha_id, entrevistado_nome) values (${idF}, 'Ana do Ramal') on conflict (ficha_id) do update set entrevistado_nome = excluded.entrevistado_nome;
      insert into public.diag_moradores (ficha_id, ordem, idade, sexo_genero) values (${idF}, 1, 44, 'mulher'), (${idF}, 2, 12, 'homem');` +
      ['moradia', 'agua'].map((t, i) => { const id = 'f0000000-0000-0000-0000-00000000fc0' + i, arq = pasta + id + '.jpg'
        return `insert into storage.objects (bucket_id, name, owner) values ('diagnostico-fotos', '${arq}', '${TEC}');
          insert into public.diag_fotos (ficha_id, uuid_cliente, tema, arquivo_url, tirada_em, criado_por) values (${idF}, '${id}', '${t}', 'https://x.supabase.co/storage/v1/object/public/diagnostico-fotos/${arq}', now() + interval '${i} minutes', '${TEC}');` }).join(''))
  }
  enviarCampo('bbbb2222-0000-0000-0000-000000000002', 'DSA-XAP-261115-CAMP-02', -9.9900, { justificativa_campo: 'ramal fechado pela cheia' })
  psql(`select public.diag_area_pedir('{"uuid_cliente":"bbbb2222-0000-0000-0000-0000000000a1","lat":-9.9731,"lon":-67.8102,"motivo":"Cobrir a área do colega","quantidade":2}')`, TEC)
  await page.click('#dg-campo >> text=Atualizar')
  await page.locator('#dg-campo .dg-tab', { hasText: 'CAMP-02' }).waitFor({ timeout: 10000 })
  if (/CAMP-01/.test(await page.textContent('#dg-campo'))) falhar('campo: ficha dentro da área entrou na lista de problemas')
  // modo Casas (diag_26): um ponto por entrevista, clicar mostra quem/quando e abre a ficha
  await page.waitForFunction(() => document.querySelectorAll('#dg-campo .dmapa-pt').length >= 3, null, { timeout: 10000 })
    .catch(async () => falhar('campo: mapa das casas sem os pontos: ' + await page.innerHTML('#dgc-mapa-casas')))
  const tocar = async i => {
    await page.waitForTimeout(350)                  // menos que isso conta como toque duplo (zoom)
    const p = await page.evaluate(i => { const r = document.querySelector('#dg-campo .dmapa-pt[data-i="' + i + '"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, i)
    await page.mouse.click(p[0], p[1])
  }
  const indice = cod => page.evaluate(cod => dgc.camadas.pontos.findIndex(p => p.codigo.endsWith(cod)), cod)
  const balao = page.locator('#dgc-balao')
  await tocar(await indice('CAMP-01'))
  await balao.locator('h5', { hasText: 'Fotos (2)' }).waitFor({ timeout: 5000 })
  const bt = await balao.innerText()
  for (const re of [/Entrevista nº 1/, /Aguardando/, /Ana do Ramal · Mulher · 44 anos/, /Moradores\s+2/, /setor TM1 · dentro da área/, /chegaram 2/, /Água\s+Outr[ao]: cacimba/, /Energia\s+Não respondeu/])
    if (!re.test(bt)) falhar('campo: balão sem ' + re + ': ' + bt)
  await page.waitForFunction(() => document.querySelectorAll('#dgc-balao .dgc-b-fotos img[src^="data:"]').length === 2)
  const dentro = () => page.evaluate(() => { const a = document.getElementById('dgc-balao').getBoundingClientRect(), b = document.getElementById('dgc-mapa-casas').getBoundingClientRect()
    return a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom })
  if (!(await dentro())) falhar('campo: balão fora do mapa')
  if (await page.evaluate(() => { const a = document.getElementById('dgc-balao').getBoundingClientRect(), p = document.querySelector('.dmapa-pt.sel').getBoundingClientRect(), x = p.x + p.width / 2, y = p.y + p.height / 2
    return x > a.left && x < a.right && y > a.top && y < a.bottom })) falhar('campo: balão cobre o ponto')
  await page.locator('#dgc-mapa-casas').scrollIntoViewIfNeeded()
  await foto('mesa_campo_casas')
  await balao.locator('.dgc-b-fotos button').first().click()
  await page.locator('#dgc-foto-ov img[src^="data:"]').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('#dgc-foto-ov figcaption', { hasText: '2 de 2' }).waitFor()
  await foto('mesa_campo_foto')
  await page.keyboard.press('Escape')
  if (!(await balao.isVisible())) falhar('campo: Esc da foto fechou também o balão')
  await page.keyboard.press('Escape')
  if (await balao.isVisible()) falhar('campo: Esc não fechou o balão')
  // teclado: o foco voltou ao ponto; Enter abre de novo
  if (!(await page.evaluate(() => document.activeElement.classList.contains('dmapa-pt')))) falhar('campo: foco não voltou ao ponto')
  await page.keyboard.press('Enter')
  await balao.locator('h5').first().waitFor()
  await tocar(await indice('CAMP-02'))
  await balao.locator('text=Nenhuma foto nesta entrevista').waitFor({ timeout: 5000 })
  if (/Ana do Ramal/.test(await balao.innerText())) falhar('campo: balão misturou duas fichas')
  await page.keyboard.press('Escape')              // o balão pode estar sobre o ponto vizinho
  await tocar(await indice('CAMP-03'))
  await balao.locator('text=não aceitou participar').waitFor({ timeout: 5000 })
  if (await balao.locator('h5').count()) falhar('campo: recusa com seção de fotos')
  // zoom máximo 21 com foto do Google; Google fora do ar → Esri só até o nível 17 (18+ = quadro cinza).
  // reserva primeiro: depois de carregadas, as fotos do Google ficariam na memória do navegador
  await page.keyboard.press('Escape')
  const jpg = { contentType: 'image/png', body: Buffer.from(PNG.split(',')[1], 'base64') }
  await context.route('https://server.arcgisonline.com/**', r => r.fulfill(jpg))
  for (const [nome, re, nivel] of [['reserva', /^https:\/\/server\.arcgisonline\.com\/.*\/tile\/(\d+)\//, 17], ['google', /^https:\/\/mt\d\.google\.com\/.*&z=(\d+)$/, 21]]) {
    await context.route(/^https:\/\/mt\d\.google\.com\//, r => nome === 'google' ? r.fulfill(jpg) : r.abort())
    await page.evaluate(() => dgcDesenhar())
    await page.waitForTimeout(500)
    for (let i = 0; i < 10; i++) await page.click('#dgc-mapa-casas [data-z="1"]')
    await page.waitForTimeout(500)
    const sat = await page.evaluate(() => ({ z: dgc.mapa.zoom, cred: document.querySelector('#dgc-mapa-casas .dmapa-cred').textContent, t: [...document.querySelectorAll('#dgc-mapa-casas .dmapa-tiles img')].map(i => i.src) }))
    if (sat.z !== 21 || !sat.t.length || !(nome === 'google' ? /Google/ : /Esri/).test(sat.cred) || sat.t.some(u => +(re.exec(u) || [])[1] !== nivel)) falhar('campo: satélite (' + nome + ') no zoom máximo ' + JSON.stringify(sat))
  }
  // celular: o balão fica abaixo do mapa, sem passar da tela
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  await page.evaluate(() => dgcTocarCasa(dgc.camadas.pontos.find(p => p.codigo.endsWith('CAMP-01'))))
  await balao.locator('h5').first().waitFor()
  await page.waitForTimeout(500)
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.getElementById('dgc-balao').getBoundingClientRect().top < document.getElementById('dgc-mapa-casas').getBoundingClientRect().bottom)) falhar('campo: balão no celular fora do lugar')
  await foto('mesa_campo_celular')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.evaluate(() => dgcBalaoFechar())
  ok('balão do ponto: resumo, fotos assinadas e ampliadas, recusa, Esc/Enter/foco e celular')
  await page.click('.dgc-modo >> text=Quadrículas')
  await page.locator('#dg-campo .dgc-cel').first().waitFor({ timeout: 5000 })
  if (/-9[.,]973/.test(await page.innerHTML('#dg-campo .dgc-mapa'))) falhar('campo: quadrículas com a posição da casa')
  await page.click('.dgc-modo >> text=Casas')
  ok('fichas com problema de campo listadas; mapa com o ponto de cada entrevista (Casas) e as quadrículas')

  // abrir na validação: quadro "Área de campo" e Validar pede justificativa
  await page.locator('#dg-campo tr', { hasText: 'CAMP-02' }).locator('text=Abrir').click()
  await page.locator('.dgv-campo.prob', { hasText: 'Fora da área designada' }).waitFor({ timeout: 10000 })
  await page.click('#dgv-btn-validar')
  await page.locator('#dgv-motivo').waitFor()
  await page.fill('#dgv-motivo', 'Conferido por telefone: a família mudou para a beira do ramal')
  await page.click('#dgv-acoes .btn-primary')
  await page.locator('.dgv-st-validada').first().waitFor({ timeout: 10000 })
  const val = consulta("select f.status, c.validacao_obs from public.diag_fichas f join public.diag_fichas_campo c on c.ficha_id = f.id where f.codigo = 'DSA-XAP-261115-CAMP-02'")
  if (val[0].status !== 'validada' || !/telefone/.test(val[0].validacao_obs || '')) falhar('campo: validação com justificativa ' + JSON.stringify(val))
  ok('validação: ficha fora da área só valida com justificativa (gravada junto da apuração)')
  await page.evaluate(() => dgValFechar())

  // pedido de autorização: aprovar cria a autorização com prazo
  await page.click('.dg-aba[data-aba="campo"]')
  await page.locator('#dg-campo', { hasText: 'Pedidos de autorização' }).waitFor()
  if (await page.locator('#dgc-com').inputValue() !== '44444444-4444-4444-4444-444444444444') await page.selectOption('#dgc-com', '44444444-4444-4444-4444-444444444444')
  await page.locator('#dg-campo tr', { hasText: 'Cobrir a área do colega' }).locator('text=Decidir').click()
  await page.locator('#dgc-ov', { hasText: 'Pedido de autorização' }).waitFor()
  await page.click('#dgc-ov >> text=Aprovar')
  await page.locator('#dgc-ov').waitFor({ state: 'hidden' })
  const aut = consulta("select d.tipo, d.meta, d.dt_fim from public.diag_designacoes d join public.diag_area_pedidos a on a.designacao_id = d.id where a.uuid_cliente = 'bbbb2222-0000-0000-0000-0000000000a1'")
  if (aut.length !== 1 || aut[0].tipo !== 'autorizacao' || aut[0].meta !== 2 || !aut[0].dt_fim) falhar('campo: autorização ' + JSON.stringify(aut))
  ok('pedido de autorização: aprovado na mesa vira autorização com prazo')
  if (errosJs.length) falhar('erros de JavaScript (equipe de campo): ' + errosJs.join(' | '))

  // ── Privacidade · ROPA (pages/ropa.html): leitura + conferência no banco ──
  usuarioLogado = COORD
  psql("insert into public.usuario_permissoes (usuario_id, modulo, valido_de) values ('" + COORD + "','ropa', now()-interval '1 day') on conflict do nothing")
  await page.goto(BASE + '/pages/ropa.html')
  await page.locator('.ad-trat[data-codigo="TRAT-001"]').waitFor({ timeout: 15000 })
  const nTab = +psql("select cardinality(tabelas) from public.lgpd_tratamentos where codigo = 'TRAT-001'")
  if (await page.locator('.ad-trat[data-codigo="TRAT-001"] .tb-ok').count() !== nTab) falhar('ROPA: tabelas do TRAT-001 não conferidas')
  const pendTxt = await page.textContent('#rp-pendencias')
  if (!/base legal a definir/.test(pendTxt) || !/RIPD ainda em rascunho/.test(pendTxt)) falhar('ROPA: pendências não derivadas do registro')
  if (!/2 anos/.test(await page.textContent('.ad-trat[data-codigo="TRAT-001"]'))) falhar('ROPA: prazo de retenção')
  const navCfg = await page.locator('#nav-children-configuracoes a').allTextContents()
  if (navCfg.length !== 1 || !/ROPA/.test(navCfg[0])) falhar('ROPA: coordenação deveria ver só "Privacidade (ROPA)" em Configurações: ' + navCfg.join(' / '))
  await foto('mesa_ropa')
  // tabela declarada que some do banco vira pendência
  psql("update public.lgpd_tratamentos set tabelas = tabelas || array['diag_tabela_renomeada'] where codigo = 'TRAT-001'")
  await page.reload()
  await page.locator('.tb-falta', { hasText: 'diag_tabela_renomeada' }).waitFor({ timeout: 15000 })
  if (!/não existe no banco: diag_tabela_renomeada/.test(await page.textContent('#rp-pendencias'))) falhar('ROPA: tabela ausente não entrou nas pendências')
  psql("update public.lgpd_tratamentos set tabelas = array_remove(tabelas, 'diag_tabela_renomeada') where codigo = 'TRAT-001'")
  // técnico não entra (a tela manda para o painel; o banco também nega)
  await page.route('**/pages/dashboard.html', r => r.fulfill({ contentType: 'text/html', body: '<p>painel</p>' }))
  usuarioLogado = TEC
  await page.goto(BASE + '/pages/ropa.html')
  await page.waitForURL('**/dashboard.html', { timeout: 15000 })
  usuarioLogado = COORD
  ok('ROPA: registro, tabelas conferidas no banco, pendências, nav da coordenação, técnico barrado')

  if (errosJs.length) falhar('erros de JavaScript: ' + errosJs.join(' | '))
  await browser.close()
  console.log('OK — mesa de validação passou')
})().catch(e => { console.error(e); process.exit(1) })
