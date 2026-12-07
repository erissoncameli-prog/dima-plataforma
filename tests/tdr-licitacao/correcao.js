// Conferência da correção do registro e da anulação de rodada (migração 20261211_lic_correcao_anulacao)
// com banco falso. Abre pages/tdrs.html e confere:
//  1. super_admin vê "Corrigir registro" e "Anular rodada"; coordenação não vê;
//  2. a janela de correção abre com tudo editável (modalidade, prazo, resultado) e a coluna "Propôs";
//  3. sem mudança → "Nada mudou"; motivo curto → recusa; RFP com 2 propostas sem observação → recusa;
//  4. correção válida manda à Edge Function tdr-fase só os campos que mudaram + motivo + hash;
//  5. trocar para modalidade abaixo da faixa pede a justificativa;
//  6. anular: motivo curto recusado; válido manda acao anular_licitacao;
//  7. histórico de correções e rodada anulada aparecem no quadro.
// Salva imagens em tests/tdr-licitacao/saida/.
// uso: node tests/tdr-licitacao/correcao.js   (PW_CANAL=msedge no Windows)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 6020 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const ATV = { id: 'atv-1', codigo: '2.1.1', nome_pt: 'Atividade teste', responsavel_id: SA, responsavel: { id: SA, nome_completo: 'Ana Admin' } }
const TDR = { id: 't1', numero: '2.1.1-001', tipo: 'PJ', status: 'em_licitacao', valor_brl: 300000, valor_usd: 58281.9, atividade_id: ATV.id,
  atividades: ATV, criado_em: '2026-06-01T10:00:00Z', objeto_pt: 'Serviço de teste.', contratos: [], fases_reg: [], versao_atual: 1 }
const ORI = { tipo: 'PJ', valor_usd: 58281.9, faixa: 'rfp', faixa_nome: 'RFP (Solicitação de Proposta)', sugerida: 'RFP (Solicitação de Proposta)', confere_faixa: true }
const ROD = { id: 'r1', tdr_id: 't1', rodada: 1, modalidade: 'RFP (Solicitação de Proposta)', situacao: 'com_propostas', numero_processo: '0001/2026',
  dt_abertura: '2026-09-01', prazo_em: '2026-10-01T22:00:00+00:00', prazo_original: '2026-10-01T22:00:00+00:00', edital_url: null, publicacoes: null,
  n_propostas: 3, resultado_obs: null, retroativo: true, medida: null, anulada: false, n_correcoes: 0, resultado_em: '2026-10-02T10:00:00Z' }
const EMPS = ['A', 'B', 'C'].map((x, i) => ({ id: 'e' + i, rodada_id: 'r1', empresa: 'Empresa ' + x, contato: null, telefone: null, email: null,
  convidada: true, apresentou_proposta: true, ativo: true, criado_em: '2026-09-01T10:0' + i + ':00Z' }))

const banco = montar({ tdrs: [TDR], atividades: [ATV], tdr_cancelamentos: [], contratos: [], tdr_licitacao_rodadas: [],
  cotacoes_usd: [{ id: 'q', data_ref: '2026-12-01', cotacao: 5.4, criado_em: '2026-12-01T10:00:00Z' }],
  __rpc: { fn_cob_livre: 0, get_minhas_atividades: [ATV], fn_lic_orientacao: ORI, fn_lic_pode: true, fn_tdr_pode_editar: true, fn_lic_hash: 'h1' } })

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const falhas = []
  const ok = (cond, msg) => { console.log((cond ? 'ok    ' : 'FALHOU') + ' ' + msg); if (!cond) falhas.push(msg) }
  try {
    for (const tema of ['claro', 'escuro']) {
      const ctx = await nav.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      const erros = [], envios = []
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.route(/functions\/v1\/tdr-fase/, r => { envios.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"resultado":{}}' }) })
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/tdrs.html`)
      await pg.waitForSelector('.td-card', { timeout: 15000 })
      // estado do TDR aberto, sem senha (a janela da senha chama direto o envio) e sem recarregar
      const montarEstado = async (perfil, extra = {}) => pg.evaluate(({ t, r, e, perfil, extra }) => {
        appState.perfil = perfil; tdrAtual = t
        licEst = { rodadas: [{ ...r, ...(extra.rod || {}) }, ...(extra.mais || [])], empresas: { r1: e.map(x => ({ ...x })) }, prorr: {}, corr: extra.corr || {}, pode: true }
        window.pedirSenhaServidor = async (a, b, enviar, depois) => { const j = await enviar('x'); if (j.ok && depois) await depois(j) }
        window.licRecarregar = async () => {}
        window.carregar = async () => {}; window.abrirTDR = async () => {}
        return licBloco(t)
      }, { t: TDR, r: ROD, e: EMPS, perfil, extra })
      const erro = () => pg.$eval('#lic-erro', e => e.hidden ? '' : e.textContent)
      const salvar = async () => { await pg.click('#lic-ok'); await pg.waitForTimeout(250) }

      let html = await montarEstado('coordenacao')
      if (tema === 'claro') ok(!/Corrigir registro|Anular rodada/.test(html), 'coordenação não vê Corrigir/Anular')
      html = await montarEstado('super_admin')
      if (tema === 'claro') ok(/Corrigir registro/.test(html) && /Anular rodada/.test(html), 'super_admin vê Corrigir registro e Anular rodada')

      await pg.evaluate(() => licAbrirCorrigir('r1'))
      await pg.waitForSelector('#modal-licitacao.aberto')
      if (tema === 'claro') {
        ok(await pg.$eval('#lic-modalidade', s => !s.disabled), 'modalidade editável na correção')
        ok(await pg.$eval('#lic-pz-d', s => !s.disabled), 'prazo editável na correção')
        ok(!!(await pg.$('#lic-c-sit')) && !!(await pg.$('#lic-c-motivo')), 'resultado e motivo na janela')
        ok((await pg.$$('#lic-emps input[data-prop]')).length === 3, 'coluna "Propôs" nas empresas')

        await salvar()
        ok(/Nada mudou/.test(await erro()), 'sem mudança: "Nada mudou"')
        await pg.fill('#lic-processo', 'UNESCO-RFP-2026-001')
        await pg.fill('#lic-c-motivo', 'curto')
        await salvar()
        ok(/motivo da correção/.test(await erro()), 'motivo curto é recusado')
        await pg.fill('#lic-c-n', '2')
        await pg.uncheck('#lic-emps input[data-prop][data-i="2"]')
        await pg.fill('#lic-c-motivo', 'Número de propostas lançado errado no registro antigo.')
        await salvar()
        ok(/no mínimo 3 propostas/.test(await erro()), 'RFP com 2 propostas sem observação é recusada')
        await pg.fill('#lic-c-obs', 'Duas propostas válidas; a UNESCO autorizou seguir com a avaliação.')
        await pg.screenshot({ path: path.join(SAIDA, 'correcao.png'), fullPage: false })
        await salvar()
        const c = envios.slice(-1)[0] || {}
        ok(c.acao === 'corrigir_licitacao' && c.rodada_id === 'r1' && c.hash === 'h1' && c.senha === 'x', 'correção enviada à tdr-fase com hash e senha')
        ok(c.p && Object.keys(c.p).sort().join() === 'n_propostas,numero_processo,propuseram,resultado_obs', 'só os campos que mudaram vão ao banco (' + Object.keys(c.p || {}).join(',') + ')')
        ok(c.p && c.p.n_propostas === 2 && c.p.propuseram.length === 2 && c.motivo.length >= 20, 'propostas e motivo corretos')

        // modalidade abaixo da faixa pede justificativa
        await pg.evaluate(() => licAbrirCorrigir('r1'))
        await pg.selectOption('#lic-modalidade', 'RFQ (Solicitação de Cotação)'); await pg.waitForTimeout(100)
        ok(!!(await pg.$('#lic-jfaixa')), 'trocar para RFQ pede a justificativa da faixa')
        await pg.fill('#lic-c-motivo', 'Modalidade lançada errada no registro da rodada.')
        await salvar()
        ok(/UNESCO pede RFP/.test(await erro()), 'RFQ sem justificativa é recusada')
        await pg.evaluate(() => fecharModal('modal-licitacao'))

        // anular
        await pg.evaluate(() => licAbrirAnular('r1')); await pg.waitForSelector('#modal-lic-anular.aberto')
        await pg.fill('#lan-motivo', 'engano')
        await pg.click('#modal-lic-anular .td-btn-perigo'); await pg.waitForTimeout(200)
        ok(await pg.$eval('#lan-erro', e => !e.hidden && /20 caracteres/.test(e.textContent)), 'anular com motivo curto é recusado')
        await pg.fill('#lan-motivo', 'Licitação lançada no TDR errado; era do 2.1.1-002.')
        await pg.screenshot({ path: path.join(SAIDA, 'anular.png'), fullPage: false })
        await pg.click('#modal-lic-anular .td-btn-perigo'); await pg.waitForTimeout(300)
        const a = envios.slice(-1)[0] || {}
        ok(a.acao === 'anular_licitacao' && a.rodada_id === 'r1' && a.hash === 'h1' && /errado/.test(a.motivo), 'anulação enviada à tdr-fase')

        // histórico e rodada anulada
        html = await montarEstado('super_admin', {
          corr: { r1: [{ id: 'c1', rodada_id: 'r1', tipo: 'correcao', motivo: 'Processo lançado errado.', criado_em: '2026-12-02T12:00:00Z',
            quem: { nome_completo: 'Ana Admin' }, campos: { numero_processo: { antes: '0001/2026', depois: 'UNESCO-RFP-2026-001' } } }] } })
        ok(/Registro corrigido 1 vez/.test(html) && /0001\/2026/.test(html) && /UNESCO-RFP-2026-001/.test(html), 'histórico da correção com antes e depois')
        html = await montarEstado('super_admin', { rod: { situacao: 'cancelada', anulada: true, anulada_em: '2026-12-02T12:00:00Z', anulada_motivo: 'Lançada no TDR errado.', anulou: { nome_completo: 'Ana Admin' } } })
        ok(/Anulada/.test(html) && /Lançada no TDR errado/.test(html) && !/Corrigir registro/.test(html), 'rodada anulada aparece como Anulada, sem botões')
      } else {
        await pg.fill('#lic-c-motivo', 'Número do processo lançado errado no registro.')
        await pg.screenshot({ path: path.join(SAIDA, 'correcao-escuro.png'), fullPage: false })
      }
      erros.forEach(e => falhas.push(`${tema}: erro na página: ${e}`))
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.log('\n' + falhas.length + ' problema(s):\n- ' + falhas.join('\n- ')); process.exit(1) }
  console.log('\nTudo certo.')
})()
