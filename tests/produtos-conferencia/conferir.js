// Conferência da coordenação em Produtos Entregues (js/produtos-conferencia.js) com banco falso.
// Abre a lista, o produto em conferência, as janelas da Matriz e de gênero, o histórico e "Quem confere",
// em computador e celular, claro e escuro: confere erros na página, largura (nada passa da tela)
// e a validação na tela (botão Concluir só liga quando a conferência está completa).
// uso: NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node tests/produtos-conferencia/conferir.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5800 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T12:00:00Z'

const ATV = { id: 'atv-1', codigo: '1.1.4-01', nome_pt: 'Turismo comunitário' }
const CT = { id: 'ct-1', numero: '4500-EXEMPLO-01', objeto_pt: 'Oficinas', atividade_id: ATV.id, fornecedor_id: 'f1', fornecedores: { id: 'f1', nome: 'Consultoria Exemplo Ltda' },
  atividades: ATV, numero_sei: null, status: 'vigente' }
const ENT = { id: 'ent-1', produto_id: 'p-1', contrato_id: CT.id, numero_entrega: 1, situacao: 'em_conferencia', pct_entregue: 100, valor_entregue: 45000,
  tipo_decisao: 'aprovacao_total', despacho_numero: 'DESP-2026-101', despacho_texto: 'Aprovado.', despachado_em: ts(-2), dt_entrega: dia(-6),
  nota_tecnica_url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-1/nt.pdf', nota_tecnica_nome: 'Nota técnica 12.pdf', documentos: [] }
const produtos = [
  { id: 'p-1', contrato_id: CT.id, numero_produto: 3, descricao: 'Relatório da oficina de turismo comunitário', situacao: 'em_conferencia', valor_brl: 45000,
    pct_aprovado: 0, dt_vencimento: dia(5), dt_entrega: dia(-6), contratos: CT, contratos_produtos_entregas: [ENT] },
  { id: 'p-2', contrato_id: CT.id, numero_produto: 4, descricao: 'Plano de capacitação de brigadistas', situacao: 'em_analise', valor_brl: 30000,
    pct_aprovado: 0, dt_vencimento: dia(15), contratos: CT, contratos_produtos_entregas: [{ id: 'ent-2', situacao: 'em_analise', numero_entrega: 1, documentos: [] }] },
  { id: 'p-3', contrato_id: CT.id, numero_produto: 2, descricao: 'Diagnóstico das cadeias produtivas', situacao: 'pago', valor_brl: 25000, valor_aprovado: 25000,
    contratos: CT, contratos_produtos_entregas: [{ id: 'ent-3', situacao: 'aprovada', numero_entrega: 1, documentos: [] }] },
  { id: 'p-4', contrato_id: CT.id, numero_produto: 5, descricao: 'Relatório da segunda oficina', situacao: 'pendente', valor_brl: 20000,
    pct_aprovado: 0, dt_vencimento: dia(20), contratos: CT, contratos_produtos_entregas: [] },
]
// lista da atividade do contrato (fn_matriz_indicadores_contrato): mi-1 e mi-2 são da atividade, mi-3 não
const MZ = { atividade: { id: ATV.id, codigo: ATV.codigo, nome: ATV.nome_pt }, indicadores: [
  { id: 'mi-1', resultado: 1, produto_codigo: '1.1', posicao: 5, codigo: '1.1·5', indicador: 'Capacitação em turismo comunitário (proporção de mulheres)', unidade: 'pessoas',
    meta: 100, confirmado: 20, pendente: 15, falta: 65, ods18: true, da_atividade: true, produto_titulo: 'Turismo' },
  { id: 'mi-2', resultado: 1, produto_codigo: '1.3', posicao: 1, codigo: '1.3·1', indicador: 'Número de participantes nos programas de educação ambiental', unidade: 'pessoas',
    meta: 200, confirmado: 0, pendente: 0, falta: 200, ods18: false, da_atividade: true },
  { id: 'mi-3', resultado: 3, produto_codigo: '3.1', posicao: 2, codigo: '3.1·2', indicador: 'Planos de manejo revisados com participação comunitária', unidade: 'plano',
    meta: 3, confirmado: 1, pendente: 0, falta: 2, ods18: false, da_atividade: false },
] }
const PAR_MZ = { atividade: ATV.codigo, contribuicoes: [{ contrib_id: 'c-1', matriz_item_id: 'mi-1', indicador: 'Capacitação em turismo comunitário (proporção de mulheres)', unidade: 'pessoas', valor_declarado: 38,
  veredito: 'outro_valor', valor_comprovado: 36, trecho: 'Total de participantes: 36', arquivo: 'lista.pdf', pagina: 2, motivo: 'A lista tem 36 nomes.', trecho_conferido: 'exato' }],
  sugeridos: [{ matriz_item_id: 'mi-2', indicador: 'Número de participantes nos programas de educação ambiental', codigo: '1.3·1', valor: 36, trecho: 'módulo de educação ambiental',
    arquivo: 'Relatório da oficina.pdf', pagina: 7, motivo: 'A oficina teve um módulo de educação ambiental.', trecho_conferido: 'exato' }] }
const INDS_TXT1 = 'Capacitação em turismo comunitário (proporção de mulheres)'
const INDS = [
  { id: 'mi-1', resultado: 1, produto_codigo: '1.1', posicao: 5, indicador: 'Capacitação em turismo comunitário (proporção de mulheres)', unidade: 'pessoas', meta: 100 },
  { id: 'mi-2', resultado: 1, produto_codigo: '1.3', posicao: 1, indicador: 'Número de participantes nos programas de educação ambiental', unidade: 'pessoas', meta: 200 },
  { id: 'mi-3', resultado: 3, produto_codigo: '3.1', posicao: 2, indicador: 'Planos de manejo revisados com participação comunitária', unidade: 'plano', meta: 3 },
]
const DET = {
  entrega: { id: 'ent-1', produto_id: 'p-1', numero_entrega: 1, situacao: 'em_conferencia', tipo_decisao: 'aprovacao_total', pct_entregue: 100, valor_entregue: 45000,
    despacho_numero: 'DESP-2026-101', despachado_em: ts(-2), despachado_por: 'Bruno Responsável', arquivo_url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-1/rel.pdf',
    arquivo_nome: 'Relatório da oficina.pdf', nota_tecnica_url: ENT.nota_tecnica_url, nota_tecnica_nome: 'Nota técnica 12.pdf', iniciada_em: ts(-2) },
  produto: { numero_produto: 3, descricao: 'Relatório da oficina de turismo comunitário', valor_brl: 45000 },
  contrato: { id: CT.id, numero: CT.numero, objeto: 'Oficinas', atividade: ATV.codigo, atividade_nome: ATV.nome_pt, fornecedor: 'Consultoria Exemplo Ltda' },
  documentos: [{ url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-1/lista.pdf', nome: 'lista.pdf', tipo: 'Lista de presença' }],
  contribuicoes: [{ id: 'c-1', matriz_item_id: 'mi-1', valor: 38, status: 'pendente', unidade: 'pessoas', indicador: INDS[0].indicador, resultado: 1, produto_codigo: '1.1', criado_por: 'Consultoria Exemplo' }],
  indicadores: INDS,
  conferencias: [],
  valores_pessoas: [38],
  valores_pessoas_raca: [38],   // o indicador mi-1 está ligado ao ODS 18: a soma por cor ou raça também é exigida
  bloqueio: { matriz: null, genero: null },
}
const FILA = [{ entrega_id: 'ent-1', produto_id: 'p-1', numero_entrega: 1, situacao: 'em_conferencia', numero_produto: 3, descricao: 'Relatório da oficina', contrato_numero: CT.numero,
  atividade_codigo: ATV.codigo, despachado_em: ts(-2), despachado_por: 'Bruno', partes: { matriz: null, genero: { feita: true, por: 'Larisse', em: ts(-1), marcador: 2 } },
  bloqueio: { matriz: null, genero: 'Você não está designada(o) para conferir gênero.' }, pendentes_matriz: 1 }]
const HIST = Array.from({ length: 6 }, (_, i) => ({ entrega_id: 'h-' + i, produto_id: 'ph-' + i, numero_entrega: 1, situacao: 'aprovada', numero_produto: i + 1,
  descricao: 'Produto antigo ' + (i + 1) + ' com um título comprido para ver a quebra de linha no celular', contrato_numero: '4500' + (570000 + i), atividade_codigo: '2.' + i + '.1', fornecedor: i % 3 === 0 ? 'Instituto Ação Verde' : 'Consultoria Exemplo Ltda',
  despachado_em: ts(-90 - i * 10), partes: { matriz: i % 2 ? { feita: true } : null, genero: null }, bloqueio: { matriz: null, genero: i === 3 ? 'Você fez a avaliação técnica deste produto.' : null } }))

const banco = montar({
  contratos: [CT], contratos_produtos: produtos, contratos_produtos_entregas: [Object.assign({}, ENT, { contratos_produtos: { id: 'p-1', contrato_id: CT.id } })],
  produto_notif_log: [], entrega_documentos: [],
  produto_matriz_contribuicao: [{ id: 'c-1', produto_id: 'ent-1', matriz_item_id: 'mi-1', valor: 38, status: 'pendente', justificativa_fora: null }],
  __rpc: {
    get_minhas_atividades: [ATV], fn_produto_permissoes: { registrar: true, avaliar: true, fornecedor: false },
    fn_conf_resumo: { em_conferencia: 1, aprovadas: 97, aprovadas_completas: 41, eu_conferente: true, minhas_partes: ['matriz'] },
    fn_conf_fila: { __porArg: true, [JSON.stringify({ p_modo: 'atual' })]: FILA, [JSON.stringify({ p_modo: 'historico' })]: HIST, __padrao: [] },
    fn_conf_detalhe: DET,
    fn_matriz_indicadores_contrato: MZ,
    fn_parecer_matriz: { matriz: PAR_MZ, criado_em: ts(-1) },
    fn_parecer_entrega: { permissoes: { ver_parecer: true, gerar_parecer: true, refazer_parecer: true, avaliar: true }, entrega: { id: 'ent-1', situacao: 'em_conferencia' },
      ficha_vigente: null, tem_matriz: true, parecer: { id: 'par-1', situacao: 'concluido', calibracao: false, itens: [], objeto: { veredito: 'dentro', motivo: 'É o relatório da oficina.' },
        resumo: 'Relatório da oficina com lista de presença.', pontos_atencao: [], verificacoes: [], lidos: [], nao_lidos: [], matriz: PAR_MZ, criado_em: ts(-1), custo_usd: 0.12, ficha: null },
      avaliacoes: [], triagem: null },
    fn_conf_conferentes: [{ id: 'k1', parte: 'matriz', papel: 'titular', usuario_id: 'u-luc', nome: 'Luciana Cristina Rôla de Souza', designado_em: ts(-1) },
      { id: 'k2', parte: 'genero', papel: 'titular', usuario_id: 'u-lar', nome: 'Larisse Cristine Sá Costa Cruz', designado_em: ts(-1) }],
  },
})

const VISTAS = [['computador', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]
const problemas = []
const larguraOk = async (pg, nome) => {
  const w = await pg.evaluate(() => ({ doc: document.documentElement.scrollWidth, vp: innerWidth }))
  if (w.doc > w.vp + 1) problemas.push(`${nome}: página mais larga que a tela (${w.doc} > ${w.vp})`)
}

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  try {
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const nome = `${vista}-${tema}`
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      pg.on('pageerror', e => problemas.push(`${nome}: erro na página: ${e.message}`))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/xlsx|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      // Edge Function sugerir-conferencia simulada (nada vai à Anthropic no teste)
      await pg.route(/functions\/v1\/sugerir-conferencia/, r => {
        const parte = JSON.parse(r.request().postData() || '{}').parte
        const lidos = [{ nome: 'Relatório da oficina.pdf', caracteres: 18000, cortado: false }, { nome: 'Nota técnica 12.pdf', caracteres: 4000, cortado: false }]
        const nao_lidos = [{ nome: 'lista.pdf', motivo: 'sem texto legível (imagem, foto ou PDF escaneado)' }]
        const sugestao = parte === 'matriz'
          ? { indicadores: [{ matriz_item_id: 'mi-1', valor: 38, confianca: 'alta', evidencia: 'participaram 38 moradores das comunidades', arquivo: 'Relatório da oficina.pdf, p. 3' },
              { matriz_item_id: 'mi-2', valor: 38, confianca: 'baixa', evidencia: 'a oficina incluiu um módulo de educação ambiental', arquivo: 'Relatório da oficina.pdf, p. 7' }],
              nao_contribui: false, justificativa_nao_contribui: '', resumo: 'A oficina formou 38 pessoas em turismo comunitário.' }
          : { marcador: 2, justificativa: 'Vagas reservadas para mulheres e módulo sobre renda das mulheres.', evidencia: 'metade das vagas reservada para mulheres',
              pessoas: { mulheres: 22, homens: 16, outro: 0, nao_informado: 0, fonte: 'Relatório da oficina.pdf, p. 3' },
              raca: { branca: 6, preta: 9, parda: 20, amarela: 0, indigena: 2, nao_informado: 1, fonte: 'Lista de presença (autodeclaração)' }, observacao_pessoas: '', resumo: 'Produto com foco relevante em mulheres.' }
        r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, parte, sugestao, lidos, nao_lidos, modelo: 'claude-opus-5-5', gerada_em: new Date().toISOString() }) })
      })
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/produtos.html`)
      await pg.waitForSelector('.pr-pc', { timeout: 15000 })
      await pg.waitForTimeout(300)

      // lista: número "Em conferência", barra da conferência, seção e chips no cartão
      const lista = await pg.evaluate(() => ({
        kpi: [...document.querySelectorAll('#stats .pr-kpi')].map(b => b.textContent.replace(/\s+/g, ' ').trim()).find(t => /Em conferência/.test(t)) || '',
        barra: !document.getElementById('pr-conf-barra').hidden && document.getElementById('pr-conf-barra').textContent,
        secao: [...document.querySelectorAll('.pr-sec-t')].map(s => s.textContent).find(t => /conferência/.test(t)) || '',
        chips: (document.querySelector('.pr-conf-chips') || {}).textContent || '',
        acao: [...document.querySelectorAll('.pr-pc .ac')].map(a => a.textContent).find(t => /Conferir/.test(t)) || '',
      }))
      if (!/Em conferência\s*1/.test(lista.kpi) || !/1 com você/.test(lista.kpi)) problemas.push(`${nome}: número "Em conferência" errado: ${lista.kpi}`)
      if (!lista.barra || !/41 de 97/.test(lista.barra)) problemas.push(`${nome}: barra da conferência: ${lista.barra}`)
      if (!lista.secao) problemas.push(`${nome}: seção "Em conferência" não apareceu`)
      if (!/Matriz pendente · com você/.test(lista.chips) || !/Gênero conferido/.test(lista.chips)) problemas.push(`${nome}: chips: ${lista.chips}`)
      if (!lista.acao) problemas.push(`${nome}: cartão sem a ação "Conferir"`)
      await larguraOk(pg, nome + ' lista')
      await pg.screenshot({ path: path.join(SAIDA, `lista-${nome}.png`), fullPage: false })
      if (!lista.chips) problemas.push(nome + ': cartões: ' + JSON.stringify(await pg.$$eval('.pr-pc', l => l.map(c => c.textContent.slice(0, 90)))) + ' rpcs: ' + JSON.stringify(await pg.evaluate(() => window.__RPCS.map(r => r.nome))))

      // janela do produto: quadro da conferência com o botão
      await pg.$eval('.pr-pc:has(.pr-conf-chips) .pr-pc-abrir', b => b.click())
      await pg.waitForSelector('#pr-conf-bloco .pr-conf-linha', { timeout: 8000 }).catch(() => problemas.push(`${nome}: quadro da conferência não carregou`))
      await pg.screenshot({ path: path.join(SAIDA, `produto-${nome}.png`) })

      // Matriz: botão desligado até decidir; confirmar liga
      await pg.click('#pr-conf-bloco .pr-conf-linha button >> nth=0')
      await pg.waitForSelector('#modal-conf.aberto #cf-btn-ok', { timeout: 8000 })
      const m0 = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent }))
      if (!m0.dis || !/Decida/.test(m0.falta)) problemas.push(`${nome}: Matriz deveria pedir a decisão: ${JSON.stringify(m0)}`)
      await pg.click('#cf-body .pr-cf-dec button:first-child')
      const m1 = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent }))
      if (m1.dis) problemas.push(`${nome}: Matriz com indicador confirmado continua bloqueada: ${m1.falta}`)
      const opIni = await pg.$$eval('#cf-add-ind option', l => l.map(o => o.value))
      if (opIni.join(',') !== ',mi-1,mi-2,__outros') problemas.push(`${nome}: lista da conferência não é a da atividade: ${opIni}`)
      const evid = await pg.$eval('#cf-body .pr-cf-ind', d => d.textContent)
      if (!/outro número nos arquivos: 36 \(informado 38\)/.test(evid) || !/falta 65/.test(evid)) problemas.push(`${nome}: linha sem a leitura ou sem a meta: ${evid.slice(0, 300)}`)
      await pg.selectOption('#cf-add-ind', '__outros')
      await pg.selectOption('#cf-add-ind', 'mi-3'); await pg.fill('#cf-add-val', '1'); await pg.click('.pr-cf-add .btn')
      const nInd = await pg.$$eval('#cf-body .pr-cf-ind', l => l.length)
      if (nInd !== 2) problemas.push(`${nome}: incluir indicador — ${nInd} linhas`)
      const mf = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent,
        jus: document.querySelectorAll('#cf-body .pr-mz-just textarea').length }))
      if (!mf.dis || !/fora da atividade/.test(mf.falta) || mf.jus !== 1) problemas.push(`${nome}: fora da atividade sem justificativa não bloqueou: ${JSON.stringify(mf)}`)
      await pg.fill('#cf-body .pr-mz-just textarea', 'O relatório também revisa o plano de manejo da APA.')
      if (await pg.$eval('#cf-btn-ok', b => b.disabled)) problemas.push(`${nome}: com justificativa continua bloqueado`)
      await larguraOk(pg, nome + ' matriz-fora')
      await pg.$eval('#cf-body .pr-mz-just', e => e.scrollIntoView({ block: 'center' }))
      await pg.screenshot({ path: path.join(SAIDA, `matriz-fora-${nome}.png`) })
      await pg.click('#cf-btn-ok'); await pg.waitForTimeout(400)
      const envM = await pg.evaluate(() => (window.__RPCS.filter(r => r.nome === 'fn_conf_concluir' && r.args.p_parte === 'matriz').pop() || {}).args)
      const itM = envM && (envM.p_dados.itens || []).find(x => x.matriz_item_id === 'mi-3')
      if (!itM || itM.justificativa_fora !== 'O relatório também revisa o plano de manejo da APA.') problemas.push(`${nome}: conclusão sem a justificativa: ${JSON.stringify(envM && envM.p_dados)}`)
      await pg.evaluate(() => { if (document.getElementById('modal-conf').classList.contains('aberto')) prFechar('modal-conf') })
      await pg.evaluate(() => ConfProd.abrir('ent-1', 'matriz')); await pg.waitForSelector('#modal-conf.aberto #cf-btn-dev')
      await larguraOk(pg, nome + ' matriz')
      await pg.screenshot({ path: path.join(SAIDA, `matriz-${nome}.png`) })
      // devolver: abre a área do motivo
      await pg.click('#cf-btn-dev'); await pg.waitForSelector('#cf-motivo')
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)

      // IA na Matriz: pedir, usar → confirma o ligado (38) e inclui o sugerido (mi-2)
      await pg.evaluate(() => ConfProd.abrir('ent-1', 'matriz')); await pg.waitForSelector('#modal-conf.aberto .pr-ia button')
      await pg.click('.pr-ia button'); await pg.waitForSelector('.pr-ia-ac .btn-primary', { timeout: 8000 })
      await larguraOk(pg, nome + ' ia-matriz')
      await pg.screenshot({ path: path.join(SAIDA, `ia-matriz-${nome}.png`) })
      await pg.click('.pr-ia-ac .btn-primary')
      const mi = await pg.evaluate(() => ({ n: document.querySelectorAll('#cf-body .pr-cf-ind').length, conf: document.querySelectorAll('#cf-body .sel-ok').length,
        dis: document.getElementById('cf-btn-ok').disabled }))
      if (mi.n !== 2 || mi.conf !== 2 || mi.dis) problemas.push(`${nome}: IA na Matriz não aplicou: ${JSON.stringify(mi)}`)
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)

      // Gênero (abre direto): soma tem de bater com 38
      await pg.evaluate(() => ConfProd.abrir('ent-1', 'genero')); await pg.waitForSelector('#modal-conf.aberto [name=cf-marc]')
      await pg.check('[name=cf-marc][value="2"]'); await pg.fill('#cf-just', 'Oficina com vagas reservadas para mulheres.')
      const inp = await pg.$$('#cf-pes input'); await inp[0].fill('20'); await inp[1].fill('16')
      const g0 = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, tot: document.getElementById('cf-tot').textContent, st: document.getElementById('cf-tot-st').textContent }))
      if (!g0.dis || g0.tot !== '36' || !/não bate/.test(g0.st)) problemas.push(`${nome}: gênero com soma errada: ${JSON.stringify(g0)}`)
      await inp[0].fill('22')
      // sexo certo, mas o indicador é do ODS 18: falta a contagem por cor ou raça
      const gR = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent, raca: !document.getElementById('cf-raca').hidden }))
      if (!gR.dis || !/cor ou raça/.test(gR.falta) || !gR.raca) problemas.push(`${nome}: ODS 18 sem cor/raça não bloqueou: ${JSON.stringify(gR)}`)
      const ir = await pg.$$('#cf-raca input'); await ir[0].fill('6'); await ir[1].fill('9'); await ir[2].fill('20'); await ir[4].fill('2')
      const gR2 = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, tot: document.getElementById('cf-tot-raca').textContent, st: document.getElementById('cf-tot-raca-st').textContent }))
      if (!gR2.dis || gR2.tot !== '37' || !/não bate/.test(gR2.st)) problemas.push(`${nome}: soma por raça errada aceita: ${JSON.stringify(gR2)}`)
      await ir[5].fill('1')
      const g1 = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, st: document.getElementById('cf-tot-st').textContent, stR: document.getElementById('cf-tot-raca-st').textContent }))
      if (g1.dis || !/bate com/.test(g1.st) || !/bate com/.test(g1.stR)) problemas.push(`${nome}: gênero com somas certas continua bloqueado: ${JSON.stringify(g1)}`)
      await larguraOk(pg, nome + ' genero')
      await pg.screenshot({ path: path.join(SAIDA, `genero-${nome}.png`) })
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)

      // IA no gênero: usar a sugestão e concluir → a conferência leva ia_uso 'aceita' e a sugestão
      await pg.evaluate(() => ConfProd.abrir('ent-1', 'genero')); await pg.waitForSelector('#modal-conf.aberto .pr-ia button')
      await pg.click('.pr-ia button'); await pg.waitForSelector('.pr-ia-ac .btn-primary', { timeout: 8000 })
      await pg.screenshot({ path: path.join(SAIDA, `ia-genero-${nome}.png`) })
      await pg.click('.pr-ia-ac .btn-primary')
      const gi = await pg.evaluate(() => ({ tot: document.getElementById('cf-tot').textContent, dis: document.getElementById('cf-btn-ok').disabled }))
      if (gi.tot !== '38' || gi.dis) problemas.push(`${nome}: IA no gênero não aplicou: ${JSON.stringify(gi)}`)
      await pg.click('#cf-btn-ok'); await pg.waitForTimeout(400)
      const env = await pg.evaluate(() => (window.__RPCS.filter(r => r.nome === 'fn_conf_concluir').pop() || {}).args)
      if (!env || env.p_dados.ia_uso !== 'aceita' || !env.p_dados.ia_sugestao || env.p_dados.pessoas.mulheres !== 22 || !env.p_dados.raca || env.p_dados.raca.parda !== 20)
        problemas.push(`${nome}: conclusão sem a sugestão da IA: ${JSON.stringify(env && env.p_dados)}`)
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)

      // registro da entrega (produto pendente)
      await pg.evaluate(() => abrirModal('p-4')); await pg.waitForSelector('#matriz-contribs .pr-mz-cab', { timeout: 8000 })
      await pg.waitForFunction(() => { const c = document.getElementById('matriz-contribs'); return c && c.__mz })
      const cab = await pg.$eval('#matriz-contribs .pr-mz-cab', e => e.textContent)
      if (!/Indicadores da atividade 1\.1\.4-01/.test(cab)) problemas.push(`${nome}: cabeçalho da lista: ${cab}`)
      await pg.click('#matriz-contribs > .btn')
      const opR = await pg.$$eval('#matriz-contribs .pr-mz-ind option', l => l.map(o => o.value))
      if (opR.join(',') !== ',mi-1,mi-2,__outros') problemas.push(`${nome}: lista do registro não é a da atividade: ${opR}`)
      await pg.selectOption('#matriz-contribs .pr-mz-ind', 'mi-1'); await pg.fill('#matriz-contribs .pr-mz-val', '70')
      const avR = await pg.$eval('#matriz-contribs .pr-mz-linha', d => d.textContent)
      if (!/falta 65/.test(avR) || !/chega a 105% da meta/.test(avR) || !/lista de presença/.test(avR)) problemas.push(`${nome}: avisos do valor: ${avR}`)
      await pg.click('#matriz-contribs > .btn')
      await pg.selectOption('#matriz-contribs .pr-mz-linha:nth-child(2) .pr-mz-ind', '__outros')
      await pg.selectOption('#matriz-contribs .pr-mz-linha:nth-child(2) .pr-mz-ind', 'mi-3'); await pg.fill('#matriz-contribs .pr-mz-linha:nth-child(2) .pr-mz-val', '1')
      const c1 = await pg.evaluate(() => MatrizEnt.coletar(document.getElementById('matriz-contribs')))
      if (!/não está ligado à atividade/.test(c1.erro || '')) problemas.push(`${nome}: fora da atividade sem justificativa passou: ${JSON.stringify(c1)}`)
      await pg.fill('#matriz-contribs .pr-mz-linha:nth-child(2) .pr-mz-jus', 'O produto também revisa o plano de manejo.')
      const c2 = await pg.evaluate(() => MatrizEnt.coletar(document.getElementById('matriz-contribs')))
      if (c2.erro || c2.itens.length !== 2 || c2.itens[1].justificativa_fora !== 'O produto também revisa o plano de manejo.') problemas.push(`${nome}: coleta: ${JSON.stringify(c2)}`)
      await larguraOk(pg, nome + ' registro')
      await pg.$eval('#matriz-contribs', e => e.scrollIntoView())
      await pg.screenshot({ path: path.join(SAIDA, `registro-matriz-${nome}.png`) })
      // leitura da entrega: bloco da Matriz e pílula
      await pg.evaluate(async () => { const d = document.createElement('div'); d.id = 'teste-par'; document.getElementById('mp-body').prepend(d); await Aderencia.blocoParecer(d, 'ent-1', 'p-1') })
      const par = await pg.$eval('#teste-par', e => e.textContent)
      if (!/Contribuição à Matriz de Resultados/.test(par) || !/Matriz: 1 a conferir/.test(par) || !/outro número nos arquivos: 36/.test(par) || !/sugeriu este indicador/.test(par))
        problemas.push(`${nome}: leitura da entrega sem o bloco da Matriz: ${par.slice(0, 400)}`)
      await pg.$eval('#teste-par', e => e.scrollIntoView())
      await pg.screenshot({ path: path.join(SAIDA, `leitura-matriz-${nome}.png`) })
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(150)

      // histórico e quem confere
      await pg.evaluate(() => ConfProd.abrirHistorico()); await pg.waitForSelector('#modal-conf-hist .pr-cfh-item')
      const nh = await pg.$$eval('#modal-conf-hist .pr-cfh-item', l => l.length)
      if (nh !== 6) problemas.push(`${nome}: histórico com ${nh} itens`)
      // filtros: busca sem acento, fornecedor, o que falta, posso conferir, persistência no redesenho, limpar
      const conta = () => pg.$$eval('#cfh-lista .pr-cfh-item', l => l.length)
      const espera = async (n, oque) => { const v = await conta(); if (v !== n) problemas.push(`${nome}: histórico ${oque}: ${v} itens (esperado ${n})`) }
      await pg.fill('#cfh-q', 'acao verde'); await espera(2, 'busca "acao verde"')
      await pg.fill('#cfh-q', 'contrato 4500570004'); await espera(1, 'busca pelo contrato')
      await pg.fill('#cfh-q', '')
      await pg.selectOption('#cfh-forn', 'Consultoria Exemplo Ltda'); await espera(4, 'fornecedor')
      await pg.click('.pr-cfh-chip[data-falta="matriz"]'); await espera(2, 'fornecedor + falta Matriz')
      const ctOps = await pg.$$eval('#cfh-ct option', l => l.length - 1)
      if (ctOps !== 2) problemas.push(`${nome}: lista de contratos com ${ctOps} opções (esperado 2, só dos filtros escolhidos)`)
      await larguraOk(pg, nome + ' historico filtrado')
      await pg.screenshot({ path: path.join(SAIDA, `historico-filtro-${nome}.png`) })
      await pg.evaluate(() => ConfProd.abrirHistorico(true)); await espera(2, 'depois do redesenho')
      await pg.click('#cfh-limpar'); await espera(6, 'limpar')
      await pg.click('.pr-cfh-chip[data-falta="posso"]'); await espera(5, 'só o que posso conferir')
      await pg.click('.pr-cfh-chip[data-falta=""]')
      await pg.fill('#cfh-q', 'nada disso existe'); await pg.waitForSelector('#cfh-lista .pr-vazio')
      await pg.fill('#cfh-q', '')
      await larguraOk(pg, nome + ' historico')
      await pg.screenshot({ path: path.join(SAIDA, `historico-${nome}.png`) })
      await pg.keyboard.press('Escape')
      await pg.evaluate(() => ConfProd.abrirQuem()); await pg.waitForSelector('#modal-conf-quem .pr-cfq-item')
      await pg.screenshot({ path: path.join(SAIDA, `quem-${nome}.png`) })
      await pg.keyboard.press('Escape')

      // atividade ligada só ao indicador calculado pelo CAR (caso da 1.5.5): não dizer "nenhum indicador"
      const cabCalc = await pg.evaluate(async () => {
        const rpc0 = db.rpc.bind(db)
        db.rpc = (n, a) => {
          if (n === 'fn_matriz_indicadores_contrato' && a.p_contrato === 'ct-calc') return Promise.resolve({ data: { atividade: { id: 'a-calc', codigo: '1.5.5' }, indicadores: [
            { id: 'mi-car', resultado: 2, produto_codigo: '2.1', posicao: 1, indicador: 'Número de imóveis com CAR analisados', unidade: 'imóveis', meta: 500, confirmado: 601, da_atividade: true, calculo: 'car_imoveis_unicos' },
            { id: 'mi-3', resultado: 3, produto_codigo: '3.1', posicao: 2, indicador: 'Planos de manejo revisados', unidade: 'plano', meta: 3, da_atividade: false }] }, error: null })
          if (n === 'fn_conf_detalhe') return rpc0(n, a).then(r => { if (r.data && r.data.contrato) r.data.contrato = Object.assign({}, r.data.contrato, { id: 'ct-calc' }); return r })
          return rpc0(n, a)
        }
        try {
          await ConfProd.abrir('ent-1', 'matriz')
          for (let i = 0; i < 40 && !/1\.5\.5/.test((document.getElementById('modal-conf') || {}).textContent || ''); i++) await new Promise(r => setTimeout(r, 50))
          return [...document.querySelectorAll('#modal-conf .pr-conf-motivo')].map(e => e.textContent).join(' | ')
        } finally { db.rpc = rpc0; if (document.getElementById('modal-conf').classList.contains('aberto')) prFechar('modal-conf') }
      })
      if (!/1\.5\.5 está ligada só ao indicador calculado pela lista de imóveis do CAR/.test(cabCalc) || /não está ligada a nenhum/.test(cabCalc))
        problemas.push(`${nome}: atividade só com o indicador calculado: ${cabCalc}`)
      await ctx.close()
    }
  } catch (e) { problemas.push('parou: ' + String(e.message).split('\n')[0]) } finally { await nav.close(); srv.close() }
  if (problemas.length) { console.log('PROBLEMAS:\n' + problemas.join('\n')); process.exitCode = 1 }
  else console.log('Conferência da coordenação: tudo certo (computador e celular, claro e escuro). Imagens em tests/produtos-conferencia/saida/')
})()
