// Nota técnica na avaliação depois que a conferência da coordenação devolve (js/produtos.js). Banco falso.
//  1) nota da aprovação devolvida, ainda recente: aparece marcada como devolvida, sem trava; "O erro está só na nota
//     técnica" marca Aprovar, escreve o despacho e pede a nota nova;
//  2) nota devolvida há mais de 2 dias: nenhuma anexada, botão "Anexar PDF";
//  3) nota corrigida já conferida depois da devolução (a entrega ainda guarda a antiga): vale a nova; Devolver pede
//     confirmação, "Voltar à avaliação" não devolve nada (caso 4500572185 P3, 10/12/2026).
// uso: PW_CANAL=msedge node tests/nota-tecnica/tela.js
'use strict'
const { chromium } = require('playwright')
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { stub, montar } = require('../relatorios/banco-falso')

const RAIZ = path.resolve(__dirname, '..', '..')
const SAIDA = path.join(__dirname, 'saida')
const PORTA = 5900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORTA}`
fs.mkdirSync(SAIDA, { recursive: true })

const ATV = { id: 'atv-1', codigo: '1.5.5', nome_pt: 'Recomposição florestal' }
const CT = { id: 'ct-1', numero: '4500558371', objeto_pt: 'Consultoria', atividade_id: ATV.id, numero_sei: null, status: 'vigente',
  fornecedores: { id: 'f1', nome: 'Consultora Exemplo', cpf_cnpj: null, email: null }, atividades: ATV }
const H = h => new Date(Date.now() - h * 36e5).toISOString()
const DESP_EM = H(30)
const ENT = { id: 'ent-6', produto_id: 'p-6', contrato_id: CT.id, numero_entrega: 1, situacao: 'em_analise', pct_entregue: 100, valor_entregue: 9000,
  tipo_decisao: 'aprovacao_total', despacho_numero: 'DESP-2026-001', despacho_data: '2026-12-03', despachado_em: DESP_EM, despachado_por: 'u-cla',
  despacho_texto: 'Conclui-se que o produto atende ao especificado no contrato. Desse modo, o Produto 06 é considerado APROVADO.',
  dt_entrega: '2026-12-03', criado_em: '2026-12-03T10:38:49Z', nota_tecnica_url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-6/nt.pdf',
  nota_tecnica_nome: 'SEI_Nota_Tecnica_90.pdf', fotos_urls: [], fotos_nomes: [], fotos_total: 0, documentos: [] }
const PROD = { id: 'p-6', contrato_id: CT.id, numero_produto: 6, descricao: 'Produto 6- Relatório Técnico', situacao: 'em_analise', valor_brl: 9000,
  pct_aprovado: 0, dt_vencimento: '2026-12-07', criado_em: '2026-01-10T12:00:00Z', contratos: CT, contratos_produtos_entregas: [ENT] }
const MOTIVO = 'Devolve-se o Produto 6 para nova avaliação técnica, pelos motivos abaixo.\n\nBanco de dados não verificável: a planilha e o painel não acompanham o relatório.\nGênero: apresentar os participantes por sexo.'
const DEV = [{ id: 'dev-1', entrega_id: 'ent-6', parte: 'genero', justificativa: MOTIVO, conferido_em: H(20),
  conferido_por: 'Larisse Cristine Sá Costa Cruz',
  despacho_anterior: { numero: 'DESP-2026-001', texto: ENT.despacho_texto, data: '2026-12-03', tipo_decisao: 'aprovacao_total', por: 'u-cla',
    por_nome: 'Claudio Roberto da Silva Cavalcante', em: DESP_EM, nota_tecnica_nome: ENT.nota_tecnica_nome, nota_tecnica_url: ENT.nota_tecnica_url } }]

const conf = (o) => ({ id: 'n1', entrega_id: 'ent-6', caminho: 'produtos/p-6/nt.pdf', arquivo_nome: 'SEI_Nota_Tecnica_90.pdf', aprovada: true,
  regras: [{ id: 'pdf', ok: true, titulo: 'Arquivo em PDF' }], nt_numero: 'Nota Técnica 90/2026', sei_documento: '001', signatarios: [], data_assinatura: null,
  origem: 'tela', conferido_por: 'u-cla', retirada_em: null, retirada_motivo: null, conferido_em: H(31), ...o })
const NOVA = conf({ id: 'n2', caminho: 'produtos/p-6/nt-nova.pdf', arquivo_nome: 'SEI_Nota_Tecnica_102.pdf', nt_numero: 'Nota Técnica 102/2026', conferido_em: H(1) })

const banco = (notas) => montar({
  usuario_permissoes: [{ id: 'pm', usuario_id: 'u-cla', modulo: 'produtos', ativo: true, valido_ate: null }],
  // quem avalia não é super_admin (o super_admin troca a nota mesmo travada)
  usuarios: [{ id: 'u-cla', nome_completo: 'Claudio Avaliador', email: 'c@x.br', perfil: 'coordenacao', ativo: true, criado_em: '2026-01-01T10:00:00Z' }],
  contratos: [CT], contratos_produtos: [PROD], contratos_produtos_entregas: [ENT],
  entrega_documentos: [], produto_notif_log: [], produto_pontos_mapa: [], produto_matriz_contribuicao: [], nota_tecnica_conferencias: notas,
  __rpc: {
    get_minhas_atividades: [ATV], fn_produto_permissoes: { registrar: true, avaliar: true, fornecedor: false },
    fn_conf_devolucoes: DEV, fn_conf_resumo: { em_conferencia: 0, aprovadas: 0, aprovadas_completas: 0, eu_conferente: false, minhas_partes: [] },
    fn_conf_fila: [], fn_matriz_indicadores_contrato: { atividade: null, indicadores: [] },
    fn_parecer_entrega: { permissoes: { ver_parecer: false } },
  },
})

const problemas = []
const CASOS = [['devolvida', [conf({})]], ['antiga', [conf({ conferido_em: H(90) })]], ['corrigida', [NOVA, conf({})]]]
const VISTAS = [['computador', { width: 1440, height: 900 }], ['celular', { width: 390, height: 844 }]]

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
    for (const [caso, notas] of CASOS) for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const nome = `${caso}-${vista}-${tema}`
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      pg.on('pageerror', e => problemas.push(`${nome}: erro na página: ${e.message}`))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco(notas), 'u-cla') }))
      await pg.route(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/produtos.html`)
      await pg.waitForFunction(() => typeof abrirModal === 'function' && document.getElementById('modal-prod'), null, { timeout: 15000 })
      await pg.waitForTimeout(400)
      await pg.evaluate(() => { abrirModal('p-6'); prAbrir('modal-prod') })
      await pg.waitForSelector('#mp-body .pr-ctx', { timeout: 8000 })
      await pg.waitForTimeout(300)

      const ler = () => pg.evaluate(() => ({
        nome: document.getElementById('nt-nome').textContent, conf: document.getElementById('nt-conf').textContent,
        btn: document.getElementById('nt-btn-anexar').textContent.trim(), btnVis: !document.getElementById('nt-btn-anexar').hidden,
        trava: !document.getElementById('nt-trava').hidden, retirar: !!document.getElementById('nt-btn-retirar'),
        dec: (document.querySelector('input[name="decisao"]:checked') || {}).value || '', desp: document.getElementById('f-despacho').value,
        ops: document.querySelectorAll('.pr-cdev-op').length, modal: document.getElementById('modal-nt-devolver').classList.contains('aberto'),
        fora: [...document.querySelectorAll('#mp-body .pr-cdev, #mp-body .pr-cdev-op, #mp-body .pr-nt')].some(el => el.scrollWidth > el.clientWidth + 1),
        janela: document.getElementById('modal-prod').classList.contains('aberto'),
      }))
      const ok = (c, m) => { if (!c) problemas.push(`${nome}: ${m}`) }
      ok(await pg.evaluate(() => appState.perfil) === 'coordenacao', 'teste rodou com o perfil errado')
      let r = await ler()
      ok(r.ops === 2, 'faltam os dois caminhos'); ok(!r.fora, 'conteúdo passa da caixa')
      await pg.locator('#mp-body .pr-cdev').scrollIntoViewIfNeeded()
      await pg.screenshot({ path: path.join(SAIDA, `${nome}.png`) })
      if (caso === 'devolvida') {
        ok(/90/.test(r.nome) && /conferência devolveu/.test(r.conf), 'não marcou a nota como devolvida: ' + r.conf)
        ok(!r.trava && r.btnVis && /Substituir/.test(r.btn) && !r.retirar, 'a nota devolvida continua travada')
      }
      if (caso === 'antiga') ok(/nenhuma/.test(r.nome) && /Anexar PDF/.test(r.btn) && !r.trava, `nota antiga ainda aparece: ${r.nome} / ${r.btn}`)
      if (caso === 'corrigida') {
        ok(/102/.test(r.nome) && r.trava && !r.btnVis && r.retirar && !/conferência devolveu/.test(r.conf), `não usou a nota corrigida: ${r.nome}`)
      }
      await pg.click('.pr-cdev-op[data-op="nota"]')
      r = await ler()
      ok(r.dec === 'aprovacao_total' && /nota técnica corrigida/.test(r.desp) && /considerado APROVADO/.test(r.desp), 'caminho da nota não preparou a aprovação')
      ok(caso === 'corrigida' ? /102/.test(r.nome) : /nenhuma/.test(r.nome), 'caminho da nota: anexo errado: ' + r.nome)
      if (caso === 'corrigida') {
        await pg.click('.pr-cdev-op[data-op="produto"]')
        await pg.click('#btn-devolver')
        await pg.waitForTimeout(150)
        r = await ler(); ok(r.modal, 'devolver com a nota conferida não pediu confirmação')
        await pg.screenshot({ path: path.join(SAIDA, `${nome}-confirmar.png`) })
        await pg.click('#modal-nt-devolver .btn-primary'); await pg.waitForTimeout(150)
        r = await ler(); ok(!r.modal && r.janela, 'Voltar à avaliação devolveu o produto')
        await pg.click('#btn-devolver'); await pg.waitForTimeout(100); await pg.keyboard.press('Escape'); await pg.waitForTimeout(150)
        r = await ler(); ok(!r.modal && r.janela, 'Esc devolveu o produto')
        await pg.click('#btn-devolver'); await pg.waitForTimeout(100); await pg.click('#ntd-ok')
        await pg.waitForFunction(() => !document.getElementById('modal-prod').classList.contains('aberto'), null, { timeout: 5000 }).catch(() => ok(false, 'Devolver mesmo assim não devolveu'))
      }
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  if (problemas.length) { console.log('PROBLEMAS:\n- ' + problemas.join('\n- ')); process.exit(1) }
  console.log('Tudo certo: nota devolvida, antiga e corrigida (3 casos × 2 temas × 2 telas).')
})()
