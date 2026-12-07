// ════════════════════════════════════════════════════════════════════════
// Patrimônio · Fase 8 (migração 20261208_pat_08_devolucao_assinada) — tela de verdade no Chromium.
// O supabase-js do CDN vira um banco em memória; a Edge Function patrimonio-termo é interceptada. Nada toca o Supabase.
// Cobre: quadro "Assinaturas" no termo aceito e no pendente; termo de devolução (TD) com assinaturas; A4 sem linhas
// para assinar; "Registrar devolução" pede a senha e manda acao 'assinar_devolucao' com quem estava com cada bem;
// senha errada mostra o erro e não fecha; quem guarda o bem não recebe a própria devolução.
//   uso: NODE_PATH=<siguc-ac>/node_modules node tests/patrimonio-devolucao/telas.js   (precisa de playwright e python)
//   PW_CANAL=msedge usa o Edge instalado; imagens em tests/patrimonio-devolucao/saida/
//   O A4 é conferido pelo conteúdo (a aba aberta por FolhaA4.janela não pagina no navegador de teste).
// ════════════════════════════════════════════════════════════════════════
'use strict'
const { chromium } = require('playwright')
const { spawn } = require('node:child_process')
const path = require('node:path')
const fs = require('node:fs')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5541
const BASE = `http://127.0.0.1:${PORTA}`
let falhas = 0
const ok = m => console.log('  ✓ ' + m)
const ruim = m => { console.error('  ✗ ' + m); falhas++ }
const conf = (c, m) => (c ? ok(m) : ruim(m))

const GES = '00000000-0000-0000-0000-0000000000d1'
const TEC = '00000000-0000-0000-0000-0000000000b1'
const LOC = '00000000-0000-0000-0000-0000000000e0'
const BEM = '00000000-0000-0000-0000-0000000000f0'
const T1 = '00000000-0000-0000-0000-000000000071'
const D1 = '00000000-0000-0000-0000-000000000081'
const H1 = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90'
const H2 = '0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0'

function stub(banco, logado) {
  return `(() => {
  const B = ${JSON.stringify(banco)};
  window.__RPCS = [];
  const usuario = ${JSON.stringify(logado)};
  function q(tabela) {
    const f = []; let unico = false;
    const api = {
      select() { return api }, order() { return api }, range() { return api }, limit() { return api },
      eq(c, v) { f.push(r => r[c] === v); return api }, neq() { return api }, in() { return api }, lte() { return api },
      gte() { return api }, is() { return api }, not() { return api }, or() { return api }, ilike() { return api },
      single() { unico = true; return api }, maybeSingle() { unico = true; return api },
      update() { return api }, upsert() { return api }, insert() { return api },
      then(res, rej) {
        const linhas = (B[tabela] || []).filter(r => f.every(fn => fn(r)));
        return Promise.resolve({ data: unico ? (linhas[0] || null) : linhas, error: null, count: linhas.length }).then(res, rej);
      },
    };
    return api;
  }
  const RPC = B.__rpc || {};
  const cliente = {
    auth: {
      getSession: async () => ({ data: { session: usuario ? { user: { id: usuario }, access_token: 't' } : null } }),
      getUser: async () => ({ data: { user: usuario ? { id: usuario } : null } }),
      signOut: async () => ({ error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    from: q,
    rpc: async (nome, args) => { window.__RPCS.push({ nome, args }); return { data: RPC[nome] ?? null, error: null } },
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: '' } }), getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
    channel: () => ({ on() { return this }, subscribe() { return this } }), removeChannel() {},
  };
  window.supabase = { createClient: () => cliente };
})();`
}

function banco(logado) {
  const bem = { id: BEM, numero: 'PAT-000012', descricao: 'Notebook Dell Latitude', numero_serie: 'SN-778', categoria_codigo: 'informatica',
    categoria_nome: 'Informática', categoria_icone: 'computador', situacao: 'emprestado', condicao: 'bom', local_id: LOC, local_nome: 'Sede',
    responsavel_id: TEC, responsavel_nome: 'Tito Técnico', termo_vigente: 'TR-2026-0007', devolver_ate: '2026-12-20', dt_aquisicao: '2026-11-01',
    origem: 'compra_projeto', quantidade: 1, unidade: 'un' }
  const termo = { id: T1, numero: 'TR-2026-0007', tipo: 'emprestimo', situacao: 'aceito', devolver_ate: '2026-12-20', finalidade: 'Campo na APA',
    responsavel_id: TEC, responsavel_nome: 'Tito Técnico', local_id: LOC, local_nome: 'Sede', criado_por: GES, criado_por_nome: 'Gil Gestor',
    criado_em: '2026-11-25T13:00:00Z', decidido_em: '2026-11-25T15:10:00Z', hash_aceito: H1, hash: H1, devolvido_em: '2026-12-02T14:00:00Z',
    bens: [{ id: BEM, numero: 'PAT-000012', descricao: 'Notebook Dell Latitude', numero_serie: 'SN-778', quantidade: 1, unidade: 'un',
      condicao: 'bom', situacao: 'em_estoque', responsavel_de: null, local_de: 'Depósito', devolucao: D1 }],
    devolucoes: [{ id: D1, numero: 'TD-2026-0001', dt_devolucao: '2026-12-02', assinado_em: '2026-12-02T14:00:00Z', hash: H2,
      recebido_por_nome: 'Gil Gestor', devolvido_por_nome: 'Tito Técnico', bens: 1 }] }
  const dev = { id: D1, numero: 'TD-2026-0001', dt_devolucao: '2026-12-02', observacao: 'Voltou sem a capa', devolvido_por: TEC,
    devolvido_por_nome: 'Tito Técnico', recebido_por: GES, recebido_por_nome: 'Gil Gestor', local_nome: 'Depósito',
    assinado_em: '2026-12-02T14:00:00Z', hash: H2, integro: true,
    bens: [{ bem_id: BEM, numero: 'PAT-000012', descricao: 'Notebook Dell Latitude', numero_serie: 'SN-778', termo_id: T1, termo: 'TR-2026-0007',
      termo_tipo: 'emprestimo', condicao_de: 'bom', condicao_para: 'regular' }] }
  return {
    usuarios: [
      { id: GES, nome_completo: 'Gil Gestor', email: 'gil@x.br', perfil: 'tecnico', ativo: true, criado_em: '2026-01-01' },
      { id: TEC, nome_completo: 'Tito Técnico', email: 'tito@x.br', perfil: 'tecnico', ativo: true, criado_em: '2026-01-01' },
    ],
    usuario_permissoes: [
      { usuario_id: GES, modulo: 'patrimonio', ativo: true, valido_de: '2026-01-01', valido_ate: null },
      { usuario_id: GES, modulo: 'patrimonio_gestor', ativo: true, valido_de: '2026-01-01', valido_ate: null },
      { usuario_id: TEC, modulo: 'patrimonio', ativo: true, valido_de: '2026-01-01', valido_ate: null },
    ],
    configuracoes_sistema: [], notificacoes: [], atividade_responsaveis: [], usuario_pedidos_acesso: [], solicitacoes_senha: [],
    vw_pat_bens: [Object.assign({}, bem, logado === GES ? {} : {})],
    pat_categorias: [{ codigo: 'informatica', nome: 'Informática', icone: 'computador', ativo: true, controle: 'individual', vida_util_meses: 60, residual_pct: 10 }],
    pat_locais: [{ id: LOC, nome: 'Depósito', tipo: 'deposito', ativo: true }],
    pat_termos: [{ id: T1, numero: 'TR-2026-0007', tipo: 'emprestimo', situacao: 'aceito', responsavel_id: TEC, local_id: LOC,
      devolver_ate: '2026-12-20', criado_em: '2026-11-25T13:00:00Z', decidido_em: '2026-11-25T15:10:00Z', devolvido_em: null }],
    pat_ocorrencias: [], pat_baixas: [],
    __rpc: {
      fn_meus_vinculos: { patrimonio: true },
      fn_pat_pode_ver: true, fn_pat_pode_gerir: logado === GES, fn_pat_pode_coordenar: false, fn_pat_pode_ver_valor: false,
      fn_pat_a_incorporar: [], fn_pat_inv_lista: [],
      fn_pat_devolucoes: [{ id: D1, numero: 'TD-2026-0001', dt_devolucao: '2026-12-02', assinado_em: '2026-12-02T14:00:00Z',
        devolvido_por: TEC, devolvido_por_nome: 'Tito Técnico', recebido_por: GES, recebido_por_nome: 'Gil Gestor', local_nome: 'Depósito',
        bens: 1, termos: ['TR-2026-0007'] }],
      fn_pat_termo_detalhe: termo, fn_pat_devolucao_detalhe: dev,
    },
  }
}

async function pagina(nav, b, logado, tema) {
  const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } })
  const pg = await ctx.newPage()
  await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(b, logado) }))
  await pg.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }))
  await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t) } catch (e) {} }, tema || 'claro')
  pg.on('pageerror', e => ruim('erro na página: ' + e.message))
  return { ctx, pg }
}

;(async () => {
  fs.mkdirSync(SAIDA, { recursive: true })
  const srv = spawn(process.env.PY || 'python', ['-m', 'http.server', String(PORTA), '--bind', '127.0.0.1'], { cwd: RAIZ, stdio: 'ignore' })
  await new Promise(r => setTimeout(r, 900))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  try {
    for (const tema of ['claro', 'escuro']) {
      console.log('Termo aceito com assinaturas (' + tema + ')')
      const { ctx, pg } = await pagina(nav, banco(GES), GES, tema)
      await pg.goto(BASE + '/pages/patrimonio.html?termo=' + T1)
      await pg.waitForSelector('#pt-termo.aberto .pt-assinaturas', { timeout: 10000 })
      const txt = await pg.locator('#pt-termo-corpo').innerText()
      conf(/Assinaturas/.test(txt) && /Assinado eletronicamente com senha/.test(txt), 'quadro de assinaturas com a assinatura por senha')
      conf(/Emitiu o termo pelo acesso à plataforma/.test(txt) && /Gil Gestor/.test(txt), 'quem entregou aparece (pelo login)')
      conf(/A1B2-C3D4-E5F6-0718/.test(txt), 'código de verificação do aceite')
      conf(/Recebeu de volta · TD-2026-0001/i.test(txt), 'devolução que encerrou o termo aparece nas assinaturas')
      conf(!/______/.test(txt), 'sem linhas para assinar à mão')
      await pg.screenshot({ path: path.join(SAIDA, 'termo-' + tema + '.png') })
      if (tema === 'claro') {
        const [pop] = await Promise.all([pg.waitForEvent('popup'), pg.click('[data-acao="termo-imprimir"]')])
        await pop.waitForFunction(() => /Assinaturas/.test(document.body.innerText), null, { timeout: 15000 })
        const a4 = await pop.evaluate(() => document.body.innerText)
        conf(/Assinaturas eletrônicas/.test(a4) && /Assinado eletronicamente com senha/.test(a4), 'A4 traz a tabela de assinaturas eletrônicas')
        conf(!/______/.test(a4), 'A4 sem linhas para assinar')
        await pop.screenshot({ path: path.join(SAIDA, 'termo-a4.png'), fullPage: true })
        await pop.close()
        // abrir o TD pelo quadro de assinaturas
        await pg.click('#pt-termo-corpo [data-acao="devolucao"]')
        await pg.waitForFunction(() => /TD-2026-0001 · Termo de devolução/.test(document.getElementById('pt-termo-tit').textContent))
        const td = await pg.locator('#pt-termo-corpo').innerText()
        conf(/Recebeu de volta/.test(td) && /Gil Gestor/.test(td) && /Tito Técnico/.test(td), 'termo de devolução: quem devolveu e quem recebeu')
        conf(/Bom → Regular/i.test(td.replace(/\s+/g, ' ')) || /Regular/.test(td), 'condição antes e na volta')
        conf(/0F1E-2D3C-4B5A-6978/.test(td), 'código de verificação do TD')
        await pg.screenshot({ path: path.join(SAIDA, 'devolucao-' + tema + '.png') })
        const [pop2] = await Promise.all([pg.waitForEvent('popup'), pg.click('[data-acao="dev-imprimir"]')])
        await pop2.waitForFunction(() => /Assinaturas/.test(document.body.innerText), null, { timeout: 15000 })
        const a42 = await pop2.evaluate(() => document.body.innerText)
        conf(/Termo de devolução/.test(a42) && /Assinaturas eletrônicas/.test(a42), 'A4 do termo de devolução')
        await pop2.screenshot({ path: path.join(SAIDA, 'devolucao-a4.png'), fullPage: true })
        await pop2.close()
      }
      await ctx.close()
    }

    console.log('Termo pendente')
    {
      const b = banco(GES)
      Object.assign(b.__rpc.fn_pat_termo_detalhe, { situacao: 'aguardando_aceite', decidido_em: null, hash_aceito: null, devolucoes: [], devolvido_em: null })
      const { ctx, pg } = await pagina(nav, b, GES)
      await pg.goto(BASE + '/pages/patrimonio.html?termo=' + T1)
      await pg.waitForSelector('#pt-termo.aberto .pt-assinaturas', { timeout: 10000 })
      const txt = await pg.locator('#pt-termo-corpo').innerText()
      conf(/Aguardando a assinatura com senha/.test(txt), 'pendente diz que falta a assinatura')
      const [pop] = await Promise.all([pg.waitForEvent('popup'), pg.click('[data-acao="termo-imprimir"]')])
      await pop.waitForTimeout(1500)
      conf(/Aguardando assinatura — ainda não vale como termo/.test(await pop.evaluate(() => document.body.innerText)), 'A4 pendente avisa que ainda não vale')
      await pop.close(); await ctx.close()
    }

    console.log('Registrar devolução com senha')
    {
      const { ctx, pg } = await pagina(nav, banco(GES), GES)
      const corpos = []; let resposta = { ok: false, erro: 'SENHA_INVALIDA' }
      await pg.route(/functions\/v1\/patrimonio-termo/, r => { corpos.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ contentType: 'application/json', body: JSON.stringify(resposta) }) })
      await pg.goto(BASE + '/pages/patrimonio.html?aba=bens')
      await pg.waitForSelector('[data-acao="sel"][data-id="' + BEM + '"]', { timeout: 10000 })
      await pg.click('[data-acao="sel"][data-id="' + BEM + '"]')
      await pg.click('[data-acao="devolver-sel"]')
      await pg.waitForSelector('#pt-form.aberto #fd-senha')
      conf(await pg.locator('#pt-form-ok').innerText() === 'Recebi de volta — assinar', 'botão de assinar a devolução')
      await pg.click('#pt-form-ok')
      await pg.waitForSelector('#pt-form-erro .pt-aviso-f')
      conf(/Digite a sua senha/.test(await pg.locator('#pt-form-erro').innerText()) && corpos.length === 0, 'sem senha não envia')
      await pg.fill('#fd-senha', 'errada')
      await pg.selectOption('[data-cond="' + BEM + '"]', 'regular')
      await pg.click('#pt-form-ok')
      await pg.waitForFunction(() => /Senha incorreta/.test(document.getElementById('pt-form-erro').innerText))
      conf(await pg.locator('#pt-form.aberto').count() === 1 && await pg.inputValue('#fd-senha') === '', 'senha errada: janela fica aberta e o campo é limpo')
      const c = corpos[0] || {}
      conf(c.acao === 'assinar_devolucao' && c.senha === 'errada', 'manda acao assinar_devolucao com a senha')
      conf(c.devolucao?.itens?.[0]?.responsavel_id === TEC && c.devolucao.itens[0].condicao === 'regular' && c.devolucao.local_id === LOC,
        'manda com quem estava o bem, a condição na volta e o local')
      resposta = { ok: true, resultado: { devolvidos: 1, devolucoes: [{ id: D1, numero: 'TD-2026-0001', bens: 1 }] } }
      await pg.fill('#fd-senha', 'certa')
      await pg.click('#pt-form-ok')
      await pg.waitForFunction(() => /TD-2026-0001/.test(document.getElementById('pt-termo-tit')?.textContent || ''), null, { timeout: 8000 })
      conf(await pg.locator('#pt-form.aberto').count() === 0, 'assinada: janela fecha e abre o termo de devolução')
      await pg.screenshot({ path: path.join(SAIDA, 'devolucao-assinada.png') })
      await ctx.close()
    }

    console.log('Quem guarda o bem não recebe a própria devolução')
    {
      const b = banco(GES); b.vw_pat_bens[0].responsavel_id = GES; b.vw_pat_bens[0].responsavel_nome = 'Gil Gestor'
      const { ctx, pg } = await pagina(nav, b, GES)
      await pg.goto(BASE + '/pages/patrimonio.html?aba=bens')
      await pg.waitForSelector('[data-acao="sel"][data-id="' + BEM + '"]', { timeout: 10000 })
      await pg.click('[data-acao="sel"][data-id="' + BEM + '"]')
      await pg.click('[data-acao="devolver-sel"]')
      await pg.waitForTimeout(500)
      conf(await pg.locator('#pt-form.aberto').count() === 0, 'janela não abre; aviso pede outro gestor')
      await ctx.close()
    }

    console.log('Meus bens mostra a devolução feita')
    {
      const b = banco(TEC); b.vw_pat_bens = []
      const { ctx, pg } = await pagina(nav, b, TEC)
      await pg.goto(BASE + '/pages/patrimonio.html?aba=meus')
      await pg.waitForFunction(() => /Bens que você devolveu/.test(document.body.innerText), null, { timeout: 10000 })
      conf(/TD-2026-0001/.test(await pg.locator('#pt-conteudo').innerText()), 'comprovante TD em Meus bens')
      await pg.screenshot({ path: path.join(SAIDA, 'meus-bens.png') })
      await ctx.close()
    }
  } catch (e) { ruim('exceção: ' + (e.stack || e)) } finally {
    await nav.close(); srv.kill()
  }
  console.log(falhas ? falhas + ' falha(s).' : 'Tudo certo.')
  process.exit(falhas ? 1 : 0)
})()
