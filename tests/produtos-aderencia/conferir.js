// Leitura da entrega contra o contrato e o TDR (js/produtos-aderencia.js) com banco falso.
// 1) Registrar entrega: a triagem lê PDFs de verdade no navegador (pdf.js) e avisa — protocolo de e-mail,
//    outro produto, arquivo vazio, parecido com outro produto, anexo pedido na ficha que falta; pede justificativa.
// 2) Ficha do produto: ver, corrigir (pede o motivo), confirmar.
// 3) Avaliação: parecer item a item, discordar com nota, "Usar no despacho de devolução".
// Em computador e celular, claro e escuro; confere erros na página e largura.
// uso: NODE_PATH=<siguc-ac>/node_modules PW_CANAL=msedge node tests/produtos-aderencia/conferir.js
// (precisa de internet para o pdf.js do CDN, como a tela)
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

// PDF mínimo com texto (uma lista de linhas por página)
function pdf(paginas) {
  const objs = []
  const n = paginas.length
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objs[2] = '<< /Type /Pages /Kids [' + paginas.map((_, i) => (4 + i * 2) + ' 0 R').join(' ') + '] /Count ' + n + ' >>'
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  paginas.forEach((linhas, i) => {
    const conteudo = 'BT /F1 11 Tf 50 780 Td 14 TL ' + linhas.map(l => '(' + l.replace(/[()\\]/g, ' ') + ') Tj T*').join(' ') + ' ET'
    objs[4 + i * 2] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ' + (5 + i * 2) + ' 0 R >>'
    objs[5 + i * 2] = '<< /Length ' + conteudo.length + ' >>\nstream\n' + conteudo + '\nendstream'
  })
  let s = '%PDF-1.4\n', offs = []
  for (let k = 1; k < objs.length; k++) { offs[k] = s.length; s += k + ' 0 obj\n' + objs[k] + '\nendobj\n' }
  const x = s.length
  s += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n' + offs.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')
  s += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF'
  return s
}
const corpo = 'A oficina de turismo comunitario reuniu moradores das comunidades extrativistas da APA para planejar o roteiro de visitacao e a gestao das trilhas'
const PDF_BOM = pdf([
  ['PRODUTO 3', 'Relatorio da oficina de turismo comunitario', corpo, corpo],
  [corpo, 'Mapa da area de visitacao e lista de presenca anexa', corpo],
  [corpo, 'Documento assinado digitalmente gov.br Data 12/03/2026'],
])
const PDF_EMAIL = pdf([['De: consultor@exemplo.org', 'Enviado em: 3 de marco de 2026', 'Para: projeto@exemplo.org', 'Assunto: Envio do Produto 2', 'Segue em anexo o produto 2 para analise.']])

const ATV = { id: 'atv-1', codigo: '1.1.4-01', nome_pt: 'Turismo comunitário' }
const CT = { id: 'ct-1', numero: '4500-EXEMPLO-01', objeto_pt: 'Oficinas de turismo comunitário', atividade_id: ATV.id, fornecedor_id: 'f1',
  fornecedores: { id: 'f1', nome: 'Consultoria Exemplo Ltda' }, atividades: ATV, numero_sei: null, status: 'vigente' }
const ENT2 = { id: 'ent-2', produto_id: 'p-2', contrato_id: CT.id, numero_entrega: 1, situacao: 'em_analise', pct_entregue: 100, valor_entregue: 30000, dt_entrega: dia(-2), documentos: [] }
// produto pago com duas entregas: a 1ª devolvida (despacho longo, com quebras de linha), a 2ª aprovada
const DESP_LONGO = 'Devolvo o produto para ajustes. Pontos a corrigir, conforme o Termo de Referência:\n' + [1, 2, 3, 4, 5, 6, 7].map(n => n + ') Item ' + n + ' do TDR que precisa ser revisto com mais detalhe pelo consultor.').join('\n') + '\nFIM DO DESPACHO'
const ENT3 = [
  { id: 'ent-3a', produto_id: 'p-3', contrato_id: CT.id, numero_entrega: 1, situacao: 'devolvida', tipo_decisao: 'devolucao', despacho_numero: 'DESP-2026-0101', despacho_texto: DESP_LONGO, despacho_data: dia(-20), dt_entrega: dia(-25), documentos: [] },
  { id: 'ent-3b', produto_id: 'p-3', contrato_id: CT.id, numero_entrega: 2, situacao: 'pago', tipo_decisao: 'aprovacao_total', despacho_numero: 'DESP-2026-0140', despacho_texto: 'Aprovado.', despacho_data: dia(-5), dt_entrega: dia(-8), documentos: [] },
]
const produtos = [
  { id: 'p-1', contrato_id: CT.id, numero_produto: 3, descricao: 'Relatório da oficina de turismo comunitário', situacao: 'pendente', valor_brl: 45000,
    pct_aprovado: 0, dt_vencimento: dia(5), contratos: CT, contratos_produtos_entregas: [] },
  { id: 'p-2', contrato_id: CT.id, numero_produto: 4, descricao: 'Plano de capacitação de brigadistas', situacao: 'em_analise', valor_brl: 30000,
    pct_aprovado: 0, dt_vencimento: dia(15), contratos: CT, contratos_produtos_entregas: [ENT2] },
  { id: 'p-3', contrato_id: CT.id, numero_produto: 5, descricao: 'Mapa das trilhas', situacao: 'pago', valor_brl: 20000,
    pct_aprovado: 100, dt_vencimento: dia(-10), contratos: CT, contratos_produtos_entregas: ENT3 },
]
const FICHA = {
  id: 'fi-1', versao: 2, situacao: 'confirmada', origem: 'ia', titulo: 'Relatório da oficina de turismo comunitário',
  objetivo: 'Registrar a oficina de planejamento do roteiro de turismo comunitário com as comunidades da APA.',
  itens: [
    { id: 'i1', texto: 'Apresenta o roteiro de visitação planejado com as comunidades', tipo: 'conteudo', obrigatorio: true, fonte: { doc: 'tdr', pagina: 4, trecho: 'roteiro de visitação construído com as comunidades', conferido: true } },
    { id: 'i2', texto: 'Inclui o mapa da área de visitação', tipo: 'anexo', obrigatorio: true, fonte: { doc: 'tdr', pagina: 4, trecho: 'mapa da área', conferido: false } },
    { id: 'i3', texto: 'Traz a lista de presença da oficina', tipo: 'anexo', obrigatorio: false, fonte: null },
  ],
  formatos: ['pdf'], exige_assinatura: true, anexos: [{ tipo: 'planilha', descricao: 'Planilha dos pontos da trilha' }], palavras_chave: ['turismo', 'oficina'],
  prazo_texto: '60 dias após a assinatura', fontes: [{ tipo: 'tdr', nome: 'TDR 1.1.4-002.docx' }, { tipo: 'contrato', nome: 'Contrato 4500-EXEMPLO-01' }],
  confirmado_por: 'Bruno Responsável', confirmado_em: ts(-3), justificativa: null,
}
const PERM = { ver_ficha: true, editar_ficha: true, ver_parecer: true, gerar_parecer: true, refazer_parecer: true, avaliar: true, fornecedor: false }
const FICHA_P1 = { produto: { id: 'p-1', numero: 3, descricao: produtos[0].descricao, contrato_id: CT.id, contrato_numero: CT.numero, tdr_numero: '1.1.4-002' },
  permissoes: PERM, vigente: FICHA, proposta: null,
  historico: [{ id: 'fi-1', versao: 2, situacao: 'confirmada', origem: 'ia', criado_em: ts(-3), por: 'Bruno' }, { id: 'fi-0', versao: 1, situacao: 'descartada', origem: 'ia', criado_em: ts(-5), por: 'Bruno' }] }
const FICHA_P2 = Object.assign({}, FICHA_P1, { produto: Object.assign({}, FICHA_P1.produto, { id: 'p-2', numero: 4, descricao: produtos[1].descricao }), vigente: null,
  proposta: Object.assign({}, FICHA, { id: 'fi-9', situacao: 'proposta', versao: 1, titulo: 'Plano de capacitação de brigadistas' }), historico: [] })
const PARECER = {
  permissoes: PERM, entrega: { id: 'ent-2', situacao: 'em_analise' }, ficha_vigente: { id: 'fi-2', versao: 1 },
  parecer: { id: 'par-1', situacao: 'concluido', calibracao: false, criado_em: ts(-1), modelo: 'claude-opus-5-5', custo_usd: 0.31, ficha: { id: 'fi-2', versao: 1, titulo: 'Plano' },
    objeto: { veredito: 'dentro', motivo: 'O arquivo é o plano de capacitação de brigadistas do contrato.', trecho: 'Plano de capacitação de brigadistas comunitários', arquivo: 'Plano.pdf', pagina: 1, trecho_conferido: 'exato' },
    resumo: 'O plano traz o cronograma e a metodologia; falta o orçamento detalhado pedido no TDR.',
    itens: [
      { item_id: 'i1', texto: 'Apresenta o cronograma das capacitações', obrigatorio: true, veredito: 'atende', motivo: 'Cronograma por mês na seção 4.', trecho: 'cronograma das capacitações de março a novembro', arquivo: 'Plano.pdf', pagina: 6, trecho_conferido: 'exato' },
      { item_id: 'i2', texto: 'Traz o orçamento detalhado por atividade', obrigatorio: true, veredito: 'nao_encontrado', motivo: 'Não há tabela de custos.', trecho: '', arquivo: '', pagina: null, trecho_conferido: null },
      { item_id: 'i3', texto: 'Descreve a metodologia participativa', obrigatorio: true, veredito: 'parcial', motivo: 'Cita a metodologia sem detalhar as etapas.', trecho: 'metodologia participativa com as brigadas locais', arquivo: 'Plano.pdf', pagina: 3, trecho_conferido: 'aproximado' },
      { item_id: 'i4', texto: 'Avalia a qualidade técnica do conteúdo de combate a incêndio', obrigatorio: true, veredito: 'humano', motivo: 'Só um especialista consegue julgar.', trecho: '', arquivo: '', pagina: null, trecho_conferido: null },
    ],
    verificacoes: [{ codigo: 'prazo', nivel: 'info', msg: 'Entregue 3 dia(s) depois do vencimento.' }, { codigo: 'sem_assinatura', nivel: 'aviso', msg: 'Não foi encontrada assinatura digital nem texto de assinatura eletrônica nos arquivos.' }],
    pontos_atencao: ['Confirmar com o consultor se o orçamento virá em anexo separado.'], lidos: [{ nome: 'Plano.pdf', paginas: 18 }], nao_lidos: [] },
  avaliacoes: [{ item_id: 'i1', concorda: true, nota: null, por: 'Bruno Responsável', em: ts(-1) }],
  triagem: { avisos: [{ nivel: 'aviso', msg: 'Não encontrei assinatura.', arquivo: 'Plano.pdf' }], justificativa: 'A assinatura vai no SEI, conforme combinado com a coordenação.', por: 'Consultoria Exemplo', n_fortes: 0, n_avisos: 1 },
}
// entrega enviada antes da ficha (caso do 4500571726 P2): aviso "sem ficha" gravado no envio, ficha confirmada depois, sem leitura
const PARECER_ANTES_FICHA = {
  permissoes: PERM, entrega: { id: 'ent-2', situacao: 'em_analise' }, ficha_vigente: { id: 'fi-9', versao: 2 }, tem_matriz: false, parecer: null, avaliacoes: [],
  triagem: { avisos: [{ nivel: 'info', codigo: 'sem_ficha', msg: 'Este produto ainda não tem ficha confirmada: a leitura confere só o básico.' }], justificativa: null, por: 'Consultoria Exemplo', em: '2026-12-07T15:00:00Z', n_fortes: 0, n_avisos: 0 },
}
const banco = montar({
  contratos: [CT], contratos_produtos: produtos, contratos_produtos_entregas: [Object.assign({}, ENT2, { contratos_produtos: { id: 'p-2', contrato_id: CT.id } })].concat(ENT3.map(e => Object.assign({}, e, { contratos_produtos: { id: 'p-3', contrato_id: CT.id } }))),
  produto_notif_log: [], entrega_documentos: [], produto_pontos_mapa: [], produto_matriz_contribuicao: [], matriz_itens: [],
  __rpc: {
    get_minhas_atividades: [ATV], fn_produto_permissoes: { registrar: true, avaliar: true, fornecedor: false },
    fn_conf_resumo: { em_conferencia: 0, aprovadas: 0, aprovadas_completas: 0, eu_conferente: false, minhas_partes: [] },
    fn_conf_fila: [],
    fn_ficha_produto: { __porArg: true, [JSON.stringify({ p_produto: 'p-1' })]: FICHA_P1, [JSON.stringify({ p_produto: 'p-2' })]: FICHA_P2, __padrao: FICHA_P1 },
    fn_triagem_comparar: [{ chave: 'a', identicos: [], semelhantes: [{ rotulo: 'Produto 2 · contrato 4500-EXEMPLO-01 · entrega 1', situacao: 'aprovada', mesmo_produto: false, similaridade: 0.9 }] }],
    fn_triagem_registrar: 'tri-1', fn_ficha_salvar: 'fi-3', fn_parecer_avaliar: null,
    fn_parecer_entrega: PARECER,
    fn_aderencia_tarefa: { situacao: 'feito', tipo: 'parecer', resultado: { ok: true, parecer_id: 'par-1', fichas: 2 } },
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
      // pdf.js do CDN: a cópia local do site público (mesma versão) quando a página não alcança a internet
      await pg.route(/cdn\.jsdelivr\.net\/npm\/pdfjs-dist@4\.7\.76\/build\/pdf(\.worker)?\.min\.mjs/, r => r.fulfill({ contentType: 'application/javascript',
        body: fs.readFileSync(path.join(RAIZ, 'site-publico/vendor/pdfjs-dist-4.7.76', /worker/.test(r.request().url()) ? 'pdf.worker.min.js' : 'pdf.min.js')) }))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/xlsx|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      const chamadas = []
      await pg.route(/functions\/v1\/aderencia-produto/, r => {
        const c = JSON.parse(r.request().postData() || '{}'); chamadas.push(c)
        r.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ ok: true, tarefa_id: 'tar-' + c.acao, iniciado: true }) })
      })
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/produtos.html`)
      await pg.waitForSelector('.pr-pc', { timeout: 15000 })

      // ── 1. Registrar entrega: ficha + triagem ──
      await pg.evaluate(() => abrirModal('p-1'))
      await pg.waitForSelector('#pr-ad-ficha:not([hidden]) .pr-pill', { timeout: 8000 }).catch(() => problemas.push(`${nome}: linha da ficha não apareceu`))
      const fl = await pg.$eval('#pr-ad-ficha', e => e.textContent)
      if (!/Ficha confirmada/.test(fl) || !/3 itens/.test(fl)) problemas.push(`${nome}: linha da ficha: ${fl}`)
      await pg.evaluate(({ bom, email }) => {
        const arq = (txt, nomeArq) => new File([new TextEncoder().encode(txt)], nomeArq, { type: 'application/pdf' })
        adicionarDoc(arq(bom, 'Produto 3 - relatorio da oficina.pdf'))
        adicionarDoc(arq(email, 'protocolo-envio.pdf'))
        adicionarDoc(new File([], 'vazio.pdf', { type: 'application/pdf' }))
      }, { bom: PDF_BOM, email: PDF_EMAIL })
      await pg.waitForFunction(() => !Aderencia._reg().pend && document.querySelector('#pr-ad-triagem .pr-conf-cab'), null, { timeout: 30000 })
        .catch(() => problemas.push(`${nome}: a leitura dos arquivos não terminou`))
      const tri = await pg.evaluate(() => ({ docs: [...document.querySelectorAll('#lista-docs .pr-ad-doc')].map(d => d.textContent.replace(/\s+/g, ' ')), resumo: document.getElementById('pr-ad-triagem').textContent }))
      const [dBom, dEmail, dVazio] = tri.docs
      if (!/Lido: 3 página/.test(dBom || '') && !/parecido/.test(dBom || '')) problemas.push(`${nome}: arquivo bom: ${dBom}`)
      if (!/Muito parecido \(90%\)/.test(dBom || '')) problemas.push(`${nome}: aviso de parecido não apareceu: ${dBom}`)
      if (!/e-mail ou recibo/.test(dEmail || '') || !/Produto 2/.test(dEmail || '')) problemas.push(`${nome}: protocolo/outro produto: ${dEmail}`)
      if (!/vazio/.test(dVazio || '')) problemas.push(`${nome}: arquivo vazio: ${dVazio}`)
      if (!/impede o envio/.test(tri.resumo) || !/planilha dos pontos/i.test(tri.resumo)) problemas.push(`${nome}: resumo da leitura: ${tri.resumo}`)
      await larguraOk(pg, nome + ' triagem')
      await pg.screenshot({ path: path.join(SAIDA, `triagem-${nome}.png`), fullPage: false })
      let v = await pg.evaluate(() => Aderencia.validar(docsEntrega, 0))
      if (v.ok) problemas.push(`${nome}: arquivo vazio deveria impedir o envio`)
      await pg.evaluate(() => removerDoc(2))
      v = await pg.evaluate(() => Aderencia.validar(docsEntrega, 0))
      if (v.ok || !/20 caracteres/.test(v.msg)) problemas.push(`${nome}: sem justificativa deveria parar: ${JSON.stringify(v)}`)
      await pg.fill('#f-tri-just', 'O protocolo vai junto a pedido da coordenação, para registro.')
      v = await pg.evaluate(() => Aderencia.validar(docsEntrega, 0))
      if (!v.ok) problemas.push(`${nome}: com justificativa deveria passar: ${JSON.stringify(v)}`)
      await pg.evaluate(() => Aderencia.registrar('ent-novo', docsEntrega.map(d => ({ doc: d, arquivo_url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-1/' + d.nome })), docsEntrega, 0))
      const reg = await pg.evaluate(() => (window.__RPCS.filter(r => r.nome === 'fn_triagem_registrar').pop() || {}).args)
      if (!reg || reg.p_impressoes.length !== 2 || !reg.p_impressoes.every(i => /^[0-9a-f]{64}$/.test(i.sha256)) || !/protocolo/.test(reg.p_justificativa)
          || !reg.p_avisos.some(a => a.codigo === 'protocolo') || reg.p_ficha !== 'fi-1' || !reg.p_impressoes.some(i => Array.isArray(i.minhash) && i.minhash.length === 128 && i.assinado))
        problemas.push(`${nome}: registro da triagem: ${JSON.stringify(reg && { n: reg.p_impressoes.length, just: reg.p_justificativa, ficha: reg.p_ficha, av: reg.p_avisos.map(a => a.codigo) })}`)

      // ── 2. Ficha: ver, corrigir (motivo obrigatório), confirmar ──
      await pg.evaluate(() => Aderencia.abrirFicha('p-1'))
      await pg.waitForSelector('#modal-ficha.aberto .pr-ad-itens li', { timeout: 8000 })
      const fv = await pg.$eval('#fx-body', e => e.textContent)
      if (!/roteiro de visitação/.test(fv) || !/trecho conferido/.test(fv) || !/não localizado/.test(fv)) problemas.push(`${nome}: ficha (leitura): ${fv.slice(0, 200)}`)
      await larguraOk(pg, nome + ' ficha')
      await pg.screenshot({ path: path.join(SAIDA, `ficha-${nome}.png`) })
      await pg.click('#fx-footer .btn-primary')
      await pg.waitForSelector('.pr-ad-ed-item textarea')
      await pg.click('#fx-conf')
      const falta = await pg.$eval('#fx-falta', e => e.textContent)
      if (!/por que a ficha muda/i.test(falta)) problemas.push(`${nome}: corrigir sem motivo deveria parar: ${falta}`)
      await pg.fill('#fx-j', 'Inclui o item do mapa pedido no TDR.')
      await pg.click('#fx-conf'); await pg.waitForTimeout(400)
      const fs1 = await pg.evaluate(() => (window.__RPCS.filter(r => r.nome === 'fn_ficha_salvar').pop() || {}).args)
      if (!fs1 || fs1.p_confirmar !== true || fs1.p_base !== 'fi-1' || fs1.p_dados.itens.length !== 3 || !/mapa/.test(fs1.p_justificativa)) problemas.push(`${nome}: salvar ficha: ${JSON.stringify(fs1)}`)
      await larguraOk(pg, nome + ' ficha-edicao')
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)
      // proposta sem ficha confirmada abre direto na revisão
      await pg.evaluate(() => Aderencia.abrirFicha('p-2'))
      await pg.waitForSelector('#modal-ficha.aberto .pr-ad-ed-item', { timeout: 8000 }).catch(() => problemas.push(`${nome}: proposta não abriu na revisão`))
      await pg.screenshot({ path: path.join(SAIDA, `ficha-proposta-${nome}.png`) })
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(150)

      // ── 3. Avaliação: parecer ──
      await pg.evaluate(() => abrirModal('p-2'))
      await pg.waitForSelector('#pr-ad-parecer .pr-ad-pitem', { timeout: 8000 }).catch(() => problemas.push(`${nome}: parecer não apareceu`))
      const pv = await pg.$eval('#pr-ad-parecer', e => e.textContent.replace(/\s+/g, ' '))
      if (!/1 atende/.test(pv) || !/1 não encontrado/.test(pv) || !/Corresponde a este produto/.test(pv) || !/Bruno Responsável concorda/.test(pv) || !/assinatura vai no SEI/.test(pv))
        problemas.push(`${nome}: parecer: ${pv.slice(0, 300)}`)
      await larguraOk(pg, nome + ' parecer')
      await pg.$eval('#pr-ad-parecer', e => e.scrollIntoView())
      await pg.screenshot({ path: path.join(SAIDA, `parecer-${nome}.png`) })
      await pg.click('#pr-ad-parecer .pr-ad-pitem:nth-child(2) .btn:has-text("Discordo")')
      await pg.fill('#ad-nota', 'O orçamento está no anexo II, página 14.')
      await pg.click('#pr-ad-parecer .pr-ad-disc .btn-primary'); await pg.waitForTimeout(400)
      const av = await pg.evaluate(() => (window.__RPCS.filter(r => r.nome === 'fn_parecer_avaliar').pop() || {}).args)
      if (!av || av.p_item !== 'i2' || av.p_concorda !== false || !/anexo II/.test(av.p_nota)) problemas.push(`${nome}: discordar: ${JSON.stringify(av)}`)
      await pg.waitForSelector('#pr-ad-parecer .pr-ad-pitem')
      await pg.click('#pr-ad-parecer .btn:has-text("Usar no despacho")')
      const desp = await pg.$eval('#f-despacho', e => e.value)
      if (!/orçamento detalhado/.test(desp) || !/metodologia participativa/.test(desp) || /cronograma/.test(desp) || /objeto deste produto/.test(desp)) problemas.push(`${nome}: texto do despacho: ${desp}`)
      await pg.click('#pr-ad-parecer .btn:has-text("Ler de novo")'); await pg.waitForTimeout(400)
      if (!chamadas.some(c => c.acao === 'parecer' && c.refazer === true)) problemas.push(`${nome}: "Ler de novo" não chamou a função`)
      // ── 4. Histórico do produto: leitura e avisos de cada entrega, despacho inteiro ──
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(200)
      await pg.evaluate(() => abrirModal('p-3'))
      await pg.waitForSelector('[data-ad-hist]:not([hidden]) .pr-ad-hent', { timeout: 8000 }).catch(() => problemas.push(`${nome}: leitura no histórico não apareceu`))
      const hs = await pg.$$eval('[data-ad-hist]', els => els.map(e => ({ esc: e.hidden, t: e.textContent.replace(/\s+/g, ' ') })))
      if (hs.length !== 2 || hs.some(h => h.esc || !/Leitura da entrega/.test(h.t) || !/Avisos no envio/.test(h.t) || !/1 não encontrado/.test(h.t)))
        problemas.push(`${nome}: histórico: ${JSON.stringify(hs.map(h => h.t.slice(0, 120)))}`)
      if (await pg.$$eval('[data-ad-hist] .btn', b => b.length)) problemas.push(`${nome}: histórico não deveria ter botões`)
      const dsp = await pg.$$eval('.pr-hist-desp', els => els.map(e => e.textContent))
      if (!dsp.some(t => /FIM DO DESPACHO/.test(t))) problemas.push(`${nome}: despacho cortado no histórico`)
      await pg.click('[data-ad-hist="ent-3a"] .pr-ad-hent > summary')
      if (!await pg.$eval('[data-ad-hist="ent-3a"] .pr-ad-hent', d => d.open && /Bruno Responsável concorda/.test(d.textContent))) problemas.push(`${nome}: abrir a leitura no histórico`)
      await larguraOk(pg, nome + ' historico')
      await pg.$eval('[data-ad-hist="ent-3a"]', e => e.scrollIntoView({ block: 'start' }))
      await pg.screenshot({ path: path.join(SAIDA, `historico-${nome}.png`) })

      // ── 5. Entrega enviada antes da ficha: aviso resolvido e leitura pedida ao confirmar a ficha ──
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(200)
      await pg.evaluate(p => { window.__RPC_EXTRA = { fn_parecer_entrega: p } }, PARECER_ANTES_FICHA)
      await pg.evaluate(() => abrirModal('p-2'))
      await pg.waitForSelector('#pr-ad-parecer .pr-ad-hist', { timeout: 8000 }).catch(() => problemas.push(`${nome}: avisos do envio não apareceram`))
      const ae = await pg.$eval('#pr-ad-parecer', e => e.textContent.replace(/\s+/g, ' '))
      if (!/Avisos no envio de 07\/12\/2026 \(1 resolvido\)/.test(ae) || !/Resolvido: a ficha foi confirmada depois do envio \(versão 2\)/.test(ae))
        problemas.push(`${nome}: aviso resolvido: ${ae.slice(0, 400)}`)
      await pg.$eval('#pr-ad-parecer .pr-ad-hist', d => { d.open = true; d.scrollIntoView({ block: 'center' }) })
      await pg.screenshot({ path: path.join(SAIDA, `avisos-resolvidos-${nome}.png`) })
      const antes = chamadas.length
      await pg.evaluate(() => Aderencia.abrirFicha('p-2'))
      await pg.waitForSelector('#modal-ficha.aberto .pr-ad-ed-item', { timeout: 8000 })
      await pg.click('#fx-conf')
      await pg.waitForFunction(n => window.__RPCS.some(r => r.nome === 'fn_ficha_salvar' && r.args.p_produto === 'p-2'), null, { timeout: 8000 }).catch(() => {})
      await pg.waitForTimeout(800)
      const pedidas = chamadas.slice(antes).filter(c => c.acao === 'parecer')
      if (pedidas.length !== 1 || pedidas[0].entrega_id !== 'ent-2' || pedidas[0].refazer) problemas.push(`${nome}: leitura ao confirmar a ficha: ${JSON.stringify(pedidas)}`)
      await pg.evaluate(() => { window.__RPC_EXTRA = null })
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)
      await pg.evaluate(() => fecharModal()); await pg.waitForTimeout(150)
      await ctx.close()
    }
  } catch (e) { problemas.push('parou: ' + String(e.message).split('\n')[0]) } finally { await nav.close(); srv.close() }
  if (problemas.length) { console.log('PROBLEMAS:\n' + problemas.join('\n')); process.exitCode = 1 }
  else console.log('Leitura da entrega: tudo certo (computador e celular, claro e escuro). Imagens em tests/produtos-aderencia/saida/')
})()
