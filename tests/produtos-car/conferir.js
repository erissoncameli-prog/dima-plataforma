// Imóveis do CAR na entrega (js/produtos-car.js) com banco e SICAR falsos: quadro na avaliação, registrar
// (texto colado com código partido em duas linhas e no formato antigo, com pontos), retirar, conferir sobreposição
// (dois desenhos 96% sobrepostos) e decidir "mesmo imóvel"; na conferência da Matriz o indicador calculado fica
// só leitura; no registro da entrega ele não aparece para escolher. Computador e celular, claro e escuro.
// uso: node tests/produtos-car/conferir.js   (turf vem de site-publico/vendor, sem internet)
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar, SA } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ts = n => dia(n) + 'T12:00:00Z'
const C = s => 'AC-1200401-' + s.padStart(32, 'F')   // código do CAR de teste
const A1 = C('A1'), A2 = C('A2'), A3 = C('A3'), N1 = C('B1'), N2 = C('B2'), N3 = C('B3'), OUT = C('C9')

const ATV = { id: 'atv-1', codigo: '1.5.5', nome_pt: 'Análise do CAR' }
const CT = { id: 'ct-1', numero: '4500571659', objeto_pt: 'Análise de CAR', atividade_id: ATV.id, fornecedor_id: 'f1', fornecedores: { id: 'f1', nome: 'Consultor Exemplo' },
  atividades: ATV, numero_sei: null, status: 'vigente' }
const ENT = { id: 'ent-a', produto_id: 'p-1', contrato_id: CT.id, numero_entrega: 1, situacao: 'em_analise', dt_entrega: dia(-3), documentos: [] }
const produtos = [
  { id: 'p-1', contrato_id: CT.id, numero_produto: 3, descricao: 'Relatório de análise de 20 imóveis do CAR', situacao: 'em_analise', valor_brl: 30000,
    pct_aprovado: 0, dt_vencimento: dia(5), contratos: CT, contratos_produtos_entregas: [ENT] },
  { id: 'p-4', contrato_id: CT.id, numero_produto: 4, descricao: 'Segundo relatório', situacao: 'pendente', valor_brl: 30000, pct_aprovado: 0, contratos: CT, contratos_produtos_entregas: [] },
]
const ROT = { entrega_id: 'ent-x', numero_entrega: 1, situacao: 'aprovada', produto: 2, contrato: '4500571706' }
const im = (id, cod, estado, extra) => Object.assign({ id, cod, canonico: cod, tipo: 'analise', resultado: 'analisado', estado, contado_em: null, tambem_em: [], n_outras: 0, equivalente: false }, extra || {})
const IMOVEIS = {
  entrega: { id: 'ent-a', numero_entrega: 1, situacao: 'em_analise', produto_id: 'p-1' },
  pode: { ver: true, registrar: true, retirar: true, decidir: true, fornecedor: false, motivo: false, situacao: 'em_analise' },
  indicador: { id: 'mi-car', indicador: 'Número de imóveis com CAR analisados', unidade: 'imóveis', meta: 500, confirmado: 601, da_atividade: true },
  contribuicao: { valor: 2, status: 'pendente', observacao: 'Previsão pela lista de imóveis do CAR' },
  resumo: { registros: 4, analisados: 3, contam: 2, ja_contados: 1, outros_tipos: 1, em_outras: 1 },
  imoveis: [im('i1', A1, 'previsto'), im('i2', A2, 'previsto'), im('i3', A3, 'ja_contado', { contado_em: ROT, tambem_em: [ROT], n_outras: 1, resultado: 'rat' }),
    im('i4', N3, 'nao_conta', { tipo: 'priorizacao', resultado: null })],
  anteriores: [], equivalencias: [],
}
const VIZ = [{ cod: A1, deste: true, encontrado: null }, { cod: A2, deste: true, encontrado: null }, { cod: A3, deste: true, encontrado: null },
  { cod: OUT, deste: false, encontrado: true, bbox: [-68.1, -10.1, -68.0, -10.0], area_ha: 10.4 }]
const MZ = { atividade: { id: ATV.id, codigo: ATV.codigo, nome: ATV.nome_pt }, indicadores: [
  { id: 'mi-car', resultado: 1, produto_codigo: '1.5', posicao: 2, codigo: '1.5·2', indicador: 'Número de imóveis com CAR analisados', unidade: 'imóveis', meta: 500, confirmado: 601, pendente: 0, falta: 0, calculo: 'car_imoveis_unicos', da_atividade: true },
  { id: 'mi-2', resultado: 1, produto_codigo: '1.5', posicao: 3, codigo: '1.5·3', indicador: 'Hectares com regularização ambiental', unidade: 'ha', meta: 1000, confirmado: 0, pendente: 0, falta: 1000, da_atividade: true },
] }
const DET = {
  entrega: { id: 'ent-a', produto_id: 'p-1', numero_entrega: 1, situacao: 'em_conferencia', tipo_decisao: 'aprovacao_total', pct_entregue: 100, valor_entregue: 30000,
    despacho_numero: 'DESP-1', despachado_em: ts(-1), despachado_por: 'Responsável', arquivo_url: null, iniciada_em: ts(-1) },
  produto: { numero_produto: 3, descricao: 'Relatório de análise', valor_brl: 30000 },
  contrato: { id: CT.id, numero: CT.numero, atividade: ATV.codigo, fornecedor: 'Consultor Exemplo' },
  documentos: [], indicadores: MZ.indicadores.map(i => Object.assign({}, i)),
  contribuicoes: [{ id: 'c-car', matriz_item_id: 'mi-car', valor: 2, status: 'pendente', unidade: 'imóveis', indicador: 'Número de imóveis com CAR analisados', calculo: 'car_imoveis_unicos', criado_por: null }],
  conferencias: [], valores_pessoas: [], valores_pessoas_raca: [], bloqueio: { matriz: null, genero: null },
}
// desenhos do SICAR: A1 cobre 96% de OUT (mesmo terreno?), A2 longe, A3 não existe mais no SICAR
const quadrado = (x0, y0, x1, y1) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] })
const SICAR = { [A1]: quadrado(-68.104, -10.1, -68.004, -10.0), [OUT]: quadrado(-68.1, -10.1, -68.0, -10.0), [A2]: quadrado(-69.5, -9.5, -69.4, -9.4) }

const banco = montar({
  contratos: [CT], contratos_produtos: produtos, contratos_produtos_entregas: [Object.assign({}, ENT, { contratos_produtos: { id: 'p-1', contrato_id: CT.id } })],
  produto_notif_log: [], entrega_documentos: [], produto_matriz_contribuicao: [],
  __rpc: {
    get_minhas_atividades: [ATV], fn_produto_permissoes: { registrar: true, avaliar: true, fornecedor: false },
    fn_conf_resumo: { em_conferencia: 0, aprovadas: 7, aprovadas_completas: 7, eu_conferente: true, minhas_partes: ['matriz'] },
    fn_conf_fila: [], fn_conf_detalhe: DET, fn_matriz_indicadores_contrato: MZ, fn_parecer_matriz: null,
    fn_car_entrega_imoveis: IMOVEIS, fn_car_imoveis_vizinhos: VIZ,
    fn_car_analises_registrar: { registrados: 2, ja_existiam: 0 }, fn_car_analises_desativar: null, fn_car_contornos_gravar: 3,
    fn_car_equivalencia_decidir: { id: 'q1' },
  },
})

const VISTAS = [['computador', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]
const problemas = []
const larguraOk = async (pg, nome) => {
  const w = await pg.evaluate(() => ({ doc: document.documentElement.scrollWidth, vp: innerWidth }))
  if (w.doc > w.vp + 1) problemas.push(`${nome}: página mais larga que a tela (${w.doc} > ${w.vp})`)
}
const rpc = (pg, n) => pg.evaluate(n => window.__RPCS.filter(r => r.nome === n).map(r => r.args), n)

;(async () => {
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  const nav = await chromium.launch(process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const turf = fs.readFileSync(path.join(RAIZ, 'site-publico/vendor/turf-6.5.0/turf.min.js'), 'utf8')
  try {
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const nome = `${vista}-${tema}`
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      pg.on('pageerror', e => problemas.push(`${nome}: erro na página: ${e.message}`))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
      await pg.route(/unpkg\.com\/@turf/, r => r.fulfill({ contentType: 'application/javascript', body: turf }))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/xlsx|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com\/(?!@turf)/, r => r.fulfill({ body: '' }))
      await pg.route(/geoserver\.car\.gov\.br/, r => {
        const cql = decodeURIComponent(r.request().url().split('CQL_FILTER=')[1] || '')
        const cods = (cql.match(/AC-\d{7}-[0-9A-F]{32}/g) || []).filter(c => SICAR[c])
        r.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'FeatureCollection', features: cods.map(c => ({ type: 'Feature', properties: { cod_imovel: c }, geometry: SICAR[c] })) }) })
      })
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/produtos.html`)
      await pg.waitForSelector('.pr-pc', { timeout: 15000 })

      // 1. avaliação: o quadro aparece com os números e onde o imóvel já foi contado
      await pg.evaluate(() => abrirModal('p-1'))
      await pg.waitForSelector('#pr-car .pr-car', { timeout: 8000 }).catch(() => problemas.push(`${nome}: quadro do CAR não apareceu`))
      const q = await pg.$eval('#pr-car', e => e.textContent)
      if (!/1 imóvel desta lista já foi contado/.test(q) || !/Contado em Contrato 4500571706 · Produto 2/.test(q) || !/Previsão: 2/.test(q) || !/Outro trabalho/.test(q))
        problemas.push(`${nome}: quadro do CAR: ${q.slice(0, 500)}`)
      await larguraOk(pg, nome + ' quadro')
      await pg.$eval('#pr-car', e => e.scrollIntoView())
      await pg.screenshot({ path: path.join(SAIDA, `quadro-${nome}.png`) })

      // 2. registrar: código partido em duas linhas, formato com pontos, repetido e um que já está
      await pg.click('#pr-car .pr-car-acoes .btn-primary'); await pg.waitForSelector('#modal-car.aberto #car-reg-txt')
      const pontos = N2.slice(0, 11) + N2.slice(11).match(/.{4}/g).join('.')
      await pg.fill('#car-reg-txt', `Imóvel 1: ${N1} (analisado)\nImóvel 2: ${pontos}\nImóvel 3: ${A1}\nrepetido ${N1}\npartido ${N3.slice(0, 30)}\n${N3.slice(30)}`)
      await pg.evaluate(() => CarEnt.previa()); await pg.waitForTimeout(100)
      const pv = await pg.evaluate(() => ({ t: document.getElementById('car-reg-prev').textContent, ok: document.getElementById('car-reg-ok').textContent, dis: document.getElementById('car-reg-ok').disabled }))
      // N3 já está como priorização; como Análise é outro registro → entra; A1 já está como análise → ignorado
      if (!/4 códigos encontrados/.test(pv.t) || !/3 entram/.test(pv.t) || !/já está nesta entrega/.test(pv.t) || pv.dis || !/Registrar 3 imóveis/.test(pv.ok))
        problemas.push(`${nome}: prévia: ${JSON.stringify(pv)}`)
      await larguraOk(pg, nome + ' registrar')
      await pg.screenshot({ path: path.join(SAIDA, `registrar-${nome}.png`) })
      await pg.click('#car-reg-ok'); await pg.waitForTimeout(300)
      const reg = (await rpc(pg, 'fn_car_analises_registrar')).pop()
      const cods = reg && reg.p_itens.map(i => i.cod_imovel)
      if (!reg || cods.join() !== [N1, N2, A1, N3].join() || reg.p_itens[0].tipo !== 'analise' || reg.p_itens[0].resultado !== 'analisado')
        problemas.push(`${nome}: registrar mandou: ${JSON.stringify(reg)}`)
      if (await pg.$eval('#modal-car', e => e.classList.contains('aberto'))) problemas.push(`${nome}: janela de registrar não fechou`)

      // 3. retirar exige motivo
      await pg.click('#pr-car .pr-car-lin button'); await pg.waitForSelector('#modal-car-ret.aberto')
      await pg.fill('#car-ret-mot', 'curto'); await pg.click('#modal-car-ret .btn-primary')
      if ((await rpc(pg, 'fn_car_analises_desativar')).length) problemas.push(`${nome}: retirou com motivo curto`)
      await pg.fill('#car-ret-mot', 'Código digitado errado no relatório'); await pg.click('#modal-car-ret .btn-primary'); await pg.waitForTimeout(200)
      const ret = (await rpc(pg, 'fn_car_analises_desativar')).pop()
      if (!ret || ret.p_id !== 'i1') problemas.push(`${nome}: retirar mandou: ${JSON.stringify(ret)}`)

      // 4. sobreposição: A1 × OUT 96% → par para decidir; A3 sem desenho no SICAR
      await pg.click('#pr-car .pr-car-acoes .btn-secondary')
      await pg.waitForSelector('#pr-car .pr-car-par, #pr-car .pr-car-sob .pr-mz-aviso.er', { timeout: 15000 }).catch(() => {})
      const sob = await pg.$eval('#pr-car .pr-car-sob', e => e.textContent)
      if (!/9[5-7](,\d)?% provável mesmo imóvel/.test(sob) || !/não foi achado no SICAR/.test(sob) || sob.indexOf(A3) < 0) problemas.push(`${nome}: sobreposição: ${sob.slice(0, 400)}`)
      const cont = (await rpc(pg, 'fn_car_contornos_gravar')).pop()
      const gA1 = cont && cont.p_itens.find(x => x.cod === A1), gA3 = cont && cont.p_itens.find(x => x.cod === A3)
      if (!gA1 || !gA1.encontrado || gA1.bbox.length !== 4 || !gA3 || gA3.encontrado !== false) problemas.push(`${nome}: contornos gravados: ${JSON.stringify(cont)}`)
      await larguraOk(pg, nome + ' sobreposicao')
      await pg.$eval('#pr-car .pr-car-sob', e => e.scrollIntoView())
      await pg.screenshot({ path: path.join(SAIDA, `sobreposicao-${nome}.png`) })
      await pg.click('#pr-car .pr-car-par button'); await pg.waitForSelector('#modal-car-dec.aberto')
      const sug = await pg.$eval('#car-dec-mot', e => e.value)
      if (!/sobrepostos no SICAR/.test(sug)) problemas.push(`${nome}: motivo sugerido: ${sug}`)
      await pg.click('#modal-car-dec .btn-primary'); await pg.waitForTimeout(200)
      const dec = (await rpc(pg, 'fn_car_equivalencia_decidir')).pop()
      if (!dec || dec.p_decisao !== 'mesmo_imovel' || !(dec.p_sobreposicao > 95) || dec.p_cod1 !== A1 || dec.p_cod2 !== OUT) problemas.push(`${nome}: decisão mandou: ${JSON.stringify(dec)}`)
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(150)

      // 5. conferência da Matriz: o calculado fica só leitura, com o quadro do CAR; "não contribui" é recusado
      await pg.evaluate(() => ConfProd.abrir('ent-a', 'matriz')); await pg.waitForSelector('#modal-conf.aberto #cf-btn-ok')
      await pg.waitForSelector('#cf-car .pr-car', { timeout: 8000 }).catch(() => problemas.push(`${nome}: quadro do CAR não apareceu na conferência`))
      const cf = await pg.evaluate(() => ({ calc: (document.querySelector('#cf-body .pr-cf-ind.calc') || {}).textContent || '', botoes: document.querySelectorAll('#cf-body .pr-cf-ind.calc button').length,
        dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent,
        ops: [...document.querySelectorAll('#cf-add-ind option')].map(o => o.value) }))
      if (!/Calculado pela lista de imóveis do CAR/.test(cf.calc) || !/Soma ao aprovar/.test(cf.calc) || cf.botoes || cf.dis) problemas.push(`${nome}: linha calculada na conferência: ${JSON.stringify(cf)}`)
      if (cf.ops.includes('mi-car')) problemas.push(`${nome}: conferência oferece o indicador calculado para incluir: ${cf.ops}`)
      await pg.check('#cf-sem')
      const cs = await pg.evaluate(() => ({ dis: document.getElementById('cf-btn-ok').disabled, falta: document.getElementById('cf-falta').textContent }))
      if (!cs.dis || !/não marque "não contribui"/.test(cs.falta)) problemas.push(`${nome}: "não contribui" com lista do CAR: ${JSON.stringify(cs)}`)
      await pg.uncheck('#cf-sem')
      await pg.click('#cf-btn-ok'); await pg.waitForTimeout(300)
      const conc = (await rpc(pg, 'fn_conf_concluir')).pop()
      if (!conc || (conc.p_dados.itens || []).length) problemas.push(`${nome}: conclusão mandou o indicador calculado: ${JSON.stringify(conc && conc.p_dados)}`)
      await larguraOk(pg, nome + ' conferencia')
      await pg.screenshot({ path: path.join(SAIDA, `conferencia-${nome}.png`) })
      await pg.evaluate(() => { if (document.getElementById('modal-conf').classList.contains('aberto')) prFechar('modal-conf') })

      // 6. registro da entrega: o calculado não aparece para escolher e o cabeçalho explica
      await pg.evaluate(() => abrirModal('p-4')); await pg.waitForFunction(() => { const c = document.getElementById('matriz-contribs'); return c && c.__mz })
      const cab = await pg.$eval('#matriz-contribs .pr-mz-cab', e => e.textContent)
      await pg.click('#matriz-contribs > .btn')
      const opR = await pg.$$eval('#matriz-contribs .pr-mz-ind option', l => l.map(o => o.value))
      if (opR.includes('mi-car') || !/calculado pela lista de imóveis do CAR/.test(cab)) problemas.push(`${nome}: registro da entrega: ${opR} · ${cab}`)

      // 7. lista vazia: o painel procura sozinho os códigos nos arquivos da entrega (hífen do Word, código quebrado
      //    na linha da tabela) e oferece registrar; arquivo sem código explica o porquê
      const VAZIA = Object.assign({}, IMOVEIS, { entrega: Object.assign({}, IMOVEIS.entrega, { situacao: 'aprovada' }), resumo: { registros: 0 }, imoveis: [],
        contribuicao: { valor: 5, status: 'cancelado', observacao: 'Sem lista' }, pode: Object.assign({}, IMOVEIS.pode, { motivo: true }) })
      const TXT = { 'ent-v': `Quadro 2 — Imóveis\n1 ${N1.replace(/-/g, '‐').slice(0, 11)}\n${N1.slice(11)} Capixaba\n2 ${N2.slice(0, 25).toLowerCase()}\n${N2.slice(25)}\nImóvel 31F6 (${A1})`,
        'ent-w': `Imóveis 31F6, D3F2 e ${N3.slice(0, 20)}… (ver mapa)` }
      await pg.evaluate(({ VAZIA, TXT }) => {
        const rpc0 = db.rpc.bind(db), from0 = db.from
        db.rpc = (n, a) => n === 'fn_car_entrega_imoveis' && TXT[a.p_entrega] ? Promise.resolve({ data: VAZIA, error: null }) : rpc0(n, a)
        db.from = t => { if (t !== 'contratos_produtos_entregas') return from0(t); let id; const api = { select() { return api }, eq(c, v) { id = v; return api },
          single() { return Promise.resolve({ data: { arquivo_url: null, documentos: [{ arquivo_url: 'x/' + id + '.txt', arquivo_nome: 'Relatorio_' + id + '.txt' }] }, error: null }) } }; return api }
        window.urlAssinada = async u => 'data:text/plain;charset=utf-8,' + encodeURIComponent(TXT[u.slice(2, 7)])
        const corpo = document.querySelector('.pr-ov.aberto .modal-body')
        for (const e of ['ent-v', 'ent-w']) { const d = document.createElement('div'); d.id = 'teste-' + e; corpo.prepend(d); CarEnt.bloco(d, e) }
      }, { VAZIA, TXT })
      await pg.waitForSelector('#teste-ent-v .pr-car-achou', { timeout: 8000 }).catch(() => {})
      await pg.waitForFunction(() => !document.querySelector('#teste-ent-w .pr-spin'), null, { timeout: 8000 }).catch(() => {})
      const vz = await pg.evaluate(() => ({ v: document.getElementById('teste-ent-v').textContent, w: document.getElementById('teste-ent-w').textContent }))
      if (!/3 códigos do CAR encontrados/.test(vz.v) || !/Relatorio_ent-v\.txt/.test(vz.v) || !/Conferir e registrar os 3 imóveis/.test(vz.v)) problemas.push(`${nome}: procura automática: ${vz.v.slice(0, 400)}`)
      if (!/Nenhum código do CAR/.test(vz.w) || !/1 código incompleto/.test(vz.w)) problemas.push(`${nome}: arquivo sem código: ${vz.w.slice(0, 400)}`)
      await pg.$eval('#teste-ent-v', e => e.scrollIntoView())
      await larguraOk(pg, nome + ' procura')
      await pg.screenshot({ path: path.join(SAIDA, `procura-${nome}.png`) })
      await pg.click('#teste-ent-v .pr-car-acoes .btn-primary'); await pg.waitForSelector('#modal-car.aberto #car-reg-txt')
      const pre = await pg.evaluate(() => ({ t: document.getElementById('car-reg-txt').value.split('\n'), mot: !!document.getElementById('car-reg-mot') }))
      if (pre.t.join() !== [N1, N2, A1].join() || !pre.mot) problemas.push(`${nome}: janela preenchida: ${JSON.stringify(pre)}`)
      // motivo: vem escrito quando os códigos são dos arquivos da entrega; curto ⇒ botão apagado + o que falta
      const estMot = () => pg.evaluate(() => { const b = document.getElementById('car-reg-ok'); return { mot: document.getElementById('car-reg-mot').value,
        n: document.getElementById('car-reg-mot-n').textContent, prev: document.getElementById('car-reg-prev').textContent, dis: b.disabled,
        op: +getComputedStyle(b).opacity, tit: b.title } })
      const m1 = await estMot()
      if (!/Lista lida dos arquivos da entrega/.test(m1.mot) || m1.dis || m1.n) problemas.push(`${nome}: motivo preenchido: ${JSON.stringify(m1)}`)
      await pg.fill('#car-reg-mot', 'conferido'); await pg.waitForTimeout(50)
      const m2 = await estMot()
      if (!m2.dis || m2.op > .6 || !/Faltam 1 letra/.test(m2.n) || !/falta o motivo/.test(m2.prev) || !/10 letras/.test(m2.tit)) problemas.push(`${nome}: motivo curto: ${JSON.stringify(m2)}`)
      await pg.screenshot({ path: path.join(SAIDA, `motivo-curto-${nome}.png`) })
      await pg.fill('#car-reg-mot', ''); await pg.evaluate(() => CarEnt.lerEntrega()); await pg.waitForTimeout(400)
      const m3 = await estMot()
      if (m3.mot !== '' || !/Escreva o motivo/.test(m3.n)) problemas.push(`${nome}: motivo apagado pela pessoa não volta sozinho: ${JSON.stringify(m3)}`)
      await pg.evaluate(() => prFechar('modal-car'))
      await pg.evaluate(() => fecharModal())
      await ctx.close()
    }
  } catch (e) { problemas.push('parou: ' + String(e.message).split('\n')[0]) } finally { await nav.close(); srv.close() }
  if (problemas.length) { console.log('PROBLEMAS:\n' + problemas.join('\n')); process.exitCode = 1 }
  else console.log('Imóveis do CAR na entrega: tudo certo (computador e celular, claro e escuro). Imagens em tests/produtos-car/saida/')
})()
