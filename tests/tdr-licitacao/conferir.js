// Conferência da janela "Enviar para licitação" (modalidades da UNESCO, link opcional, licitação já encerrada)
// com banco falso. Abre pages/tdrs.html, abre a janela para um TDR aprovado e confere:
//  1. só as modalidades da UNESCO no seletor; consultor individual desabilitado para TDR PJ; faixa indicada pelo valor;
//  2. RFP sem link e com datas passadas é aceita, avisa "já encerrada" e manda o prazo passado ao banco;
//  3. abertura depois do encerramento é recusada na tela;
//  4. RFQ abaixo da faixa pede a justificativa;
//  5. RFP com prazo futuro menor que 30 dias é recusada; internacional mostra jornal/UNDB/UNGM opcionais;
//  6. contratação direta mostra "Contratação já encerrada" e manda retroativo = true.
// Salva imagens em tests/tdr-licitacao/saida/.
// uso: node tests/tdr-licitacao/conferir.js   (PW_CANAL=msedge no Windows)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 6010 + Math.floor(Math.random() * 9)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const ATV = { id: 'atv-1', codigo: '2.1.1', nome_pt: 'Atividade teste', responsavel_id: SA, responsavel: { id: SA, nome_completo: 'Ana Admin' } }
const TDR = { id: 't1', numero: '2.1.1-001', tipo: 'PJ', status: 'aprovado', valor_brl: 300000, valor_usd: 58281.9, atividade_id: ATV.id,
  atividades: ATV, criado_em: '2026-06-01T10:00:00Z', objeto_pt: 'Serviço de teste.', contratos: [], fases_reg: [], versao_atual: 1 }
const ORI = { tipo: 'PJ', valor_usd: 58281.9, faixa: 'rfp', faixa_nome: 'RFP (Solicitação de Proposta)', sugerida: 'RFP (Solicitação de Proposta)',
  confere_faixa: true, fracionamento: { tdrs: ['2.1.1-002'], outros_usd: 4200 } }

const banco = montar({ tdrs: [TDR], atividades: [ATV], tdr_cancelamentos: [], contratos: [], tdr_licitacao_rodadas: [],
  cotacoes_usd: [{ id: 'q', data_ref: '2026-12-01', cotacao: 5.4, criado_em: '2026-12-01T10:00:00Z' }],
  __rpc: { fn_cob_livre: 0, get_minhas_atividades: [ATV], fn_lic_orientacao: ORI, fn_lic_pode: true, fn_tdr_pode_editar: true,
    fn_lic_enviar: { rodada_id: 'r1', rodada: 1, tarefa_id: null, retroativo: true } } })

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
      const erros = []
      pg.on('pageerror', e => erros.push(e.message))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/tdrs.html`)
      await pg.waitForSelector('.td-card', { timeout: 15000 })
      // abre a janela direto (o botão vive dentro do modal do TDR), sem senha
      await pg.evaluate(async t => { tdrAtual = t; window.pedirSenhaTDR = (a, b, cb) => cb(); licEst = { rodadas: [], empresas: {}, prorr: {}, pode: true }; await abrirLicitacao() }, TDR)
      await pg.waitForSelector('#modal-licitacao.aberto')
      const escolher = async m => { await pg.selectOption('#lic-modalidade', m); await pg.waitForTimeout(80) }
      const preencher = async (id, v) => { await pg.fill(id, v); await pg.dispatchEvent(id, 'input') }
      const erro = () => pg.$eval('#lic-erro', e => e.hidden ? '' : e.textContent)
      const ultimoEnvio = () => pg.evaluate(() => (window.__RPCS.filter(x => x.nome === 'fn_lic_enviar').slice(-1)[0] || {}).args)

      if (tema === 'claro') {
        const ops = await pg.$$eval('#lic-modalidade option', os => os.map(o => ({ t: o.value, d: o.disabled })).filter(o => o.t))
        ok(ops.length === 6 && ops.every(o => !/Pregão|Carta-Convite|Dispensa de/.test(o.t)), 'só as 6 modalidades da UNESCO no seletor')
        ok(ops.find(o => o.t === 'Seleção de consultor individual')?.d === true, 'consultor individual desabilitado para TDR PJ')
        ok(await pg.$eval('#lic-modalidade', s => s.value) === 'RFP (Solicitação de Proposta)', 'RFP já vem escolhida pela faixa de valor')
        ok(/indica RFP/.test(await pg.textContent('#lic-campos')), 'mostra a modalidade indicada pelo valor')

        // 2. RFP sem link, datas passadas
        await pg.fill('#lic-data', '2026-09-01'); await preencher('#lic-pz-d', '2026-10-01')
        const aviso = await pg.$eval('#lic-pz-aviso', e => e.hidden ? '' : e.textContent)
        ok(/já encerrado/.test(aviso), 'prazo passado avisa que fica registrada como já encerrada')
        ok(/opcional/.test(await pg.textContent('label[for="lic-edital"]')), 'link do edital marcado como opcional')
        await pg.screenshot({ path: path.join(SAIDA, 'rfp-retroativa.png'), fullPage: false })
        // 3. abertura depois do encerramento
        await pg.fill('#lic-data', '2026-11-01')
        await pg.click('#lic-ok'); await pg.waitForTimeout(150)
        ok(/abertura é depois do encerramento/.test(await erro()), 'abertura depois do encerramento é recusada')
        await pg.fill('#lic-data', '2026-09-01')
        await pg.click('#lic-ok'); await pg.waitForTimeout(600)
        const a1 = await ultimoEnvio()
        ok(a1 && a1.p.modalidade === 'RFP (Solicitação de Proposta)' && a1.p.prazo_em.startsWith('2026-10-01') && !a1.p.edital_url, 'RFP retroativa enviada ao banco sem link e com o prazo passado')

        // 4/5/6 numa janela nova
        await pg.evaluate(async t => { document.querySelectorAll('.modal-overlay.aberto').forEach(m => m.classList.remove('aberto')); tdrAtual = t; licEst = { rodadas: [], empresas: {}, prorr: {}, pode: true }; await abrirLicitacao() }, TDR)
        await escolher('RFQ (Solicitação de Cotação)')
        ok(!!(await pg.$('#lic-jfaixa')), 'RFQ abaixo da faixa mostra a justificativa')
        await pg.click('#lic-ok'); await pg.waitForTimeout(150)
        ok(/UNESCO pede RFP/.test(await erro()), 'RFQ sem justificativa é recusada')
        await escolher('RFP (Solicitação de Proposta)')
        const futuro = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10)
        await pg.fill('#lic-data', ''); await preencher('#lic-pz-d', futuro)
        await pg.click('#lic-ok'); await pg.waitForTimeout(150)
        ok(/mínimo 30 dias/.test(await erro()), 'RFP futura com menos de 30 dias é recusada')
        await escolher('Concorrência internacional')
        ok(!!(await pg.$('#lic-pub-undb')) && !!(await pg.$('#lic-pub-ungm')) && !!(await pg.$('#lic-pub-jornal')), 'internacional mostra jornal, UNDB e UNGM')
        await escolher('Contratação direta')
        ok(!!(await pg.$('#lic-retro')), 'contratação direta mostra "Contratação já encerrada"')
        ok(/fracionamento/.test(await pg.textContent('#lic-campos')), 'contratação direta avisa o fracionamento')
        await pg.fill('#lic-jfaixa', 'Contratação feita antes de a plataforma ter as modalidades da UNESCO.')
        if (await pg.$('#lic-pz-d')) await preencher('#lic-pz-d', '')   // sem prazo: só assim vale "já encerrada"
        await pg.check('#lic-retro')
        await pg.evaluate(() => { licForm.empresas = [{ empresa: 'Empresa Teste' }]; licRenderEmpresas() })
        await pg.screenshot({ path: path.join(SAIDA, 'direta-ja-encerrada.png'), fullPage: false })
        await pg.click('#lic-ok'); await pg.waitForTimeout(600)
        const a2 = await ultimoEnvio()
        ok(a2 && a2.p.modalidade === 'Contratação direta' && a2.p.retroativo === true && a2.p.justificativa_faixa, 'direta já encerrada vai com retroativo e justificativa')
      } else {
        await escolher('Concorrência internacional')
        await pg.fill('#lic-data', '2026-08-01'); await preencher('#lic-pz-d', '2026-08-20')
        await pg.screenshot({ path: path.join(SAIDA, 'internacional-escuro.png'), fullPage: false })
      }
      erros.forEach(e => falhas.push(`${tema}: erro na página: ${e}`))
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  if (falhas.length) { console.log('\n' + falhas.length + ' problema(s):\n- ' + falhas.join('\n- ')); process.exit(1) }
  console.log('\nTudo certo.')
})()
