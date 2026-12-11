// Devolução pela conferência da coordenação, vista por quem avalia (js/produtos.js: htmlDevConf, prUsarDevConf,
// histórico). Banco falso. Três casos: quem avalia (quadro + "O produto precisa de ajuste"; o caminho
// "O erro está só na nota técnica" é conferido em tests/nota-tecnica/tela.js), quem só lê (quadro sem botão e
// linha do tempo com a aprovação sem efeito, sem repetir o despacho) e sem a devolução (fornecedor: nada aparece).
// uso: PW_CANAL=msedge node tests/produtos-conferencia/devolucao.js   (ou sem PW_CANAL, com o Chromium do Playwright)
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

const ATV = { id: 'atv-1', codigo: '1.5.5', nome_pt: 'Recomposição florestal' }
const CT = { id: 'ct-1', numero: '4500558371', objeto_pt: 'Consultoria', atividade_id: ATV.id, numero_sei: null, status: 'vigente',
  fornecedores: { id: 'f1', nome: 'Consultora Exemplo', cpf_cnpj: null, email: null }, atividades: ATV }
const DESP_EM = '2026-12-03T10:40:31.395+00:00'
const ENT = { id: 'ent-6', produto_id: 'p-6', contrato_id: CT.id, numero_entrega: 1, situacao: 'em_analise', pct_entregue: 100, valor_entregue: 9000,
  tipo_decisao: 'aprovacao_total', despacho_numero: 'DESP-2026-001', despacho_data: '2026-12-03', despachado_em: DESP_EM, despachado_por: 'u-cla',
  despacho_texto: 'Conclui-se que o produto atende ao especificado no contrato. Desse modo, o Produto 06 é considerado APROVADO.',
  dt_entrega: '2026-12-03', criado_em: '2026-12-03T10:38:49Z', nota_tecnica_url: 'https://x/storage/v1/object/public/entregas-docs/produtos/p-6/nt.pdf',
  nota_tecnica_nome: 'SEI_Nota_Tecnica_90.pdf', fotos_urls: [], fotos_nomes: [], fotos_total: 0, documentos: [] }
const PROD = { id: 'p-6', contrato_id: CT.id, numero_produto: 6, descricao: 'Produto 6- Relatório Técnico', situacao: 'em_analise', valor_brl: 9000,
  pct_aprovado: 0, dt_vencimento: '2026-12-07', criado_em: '2026-01-10T12:00:00Z', contratos: CT, contratos_produtos_entregas: [ENT] }
const MOTIVO = 'Devolve-se o Produto 6 para nova avaliação técnica, pelos motivos abaixo.\n\nBanco de dados não verificável: a planilha e o painel não acompanham o relatório.\nGênero: apresentar os participantes por sexo.'
const DEV = [{ id: 'dev-1', entrega_id: 'ent-6', parte: 'genero', justificativa: MOTIVO, conferido_em: '2026-12-04T17:06:03.587673+00:00',
  conferido_por: 'Larisse Cristine Sá Costa Cruz',
  despacho_anterior: { numero: 'DESP-2026-001', texto: ENT.despacho_texto, data: '2026-12-03', tipo_decisao: 'aprovacao_total', por: 'u-cla',
    por_nome: 'Claudio Roberto da Silva Cavalcante', em: DESP_EM, nota_tecnica_nome: ENT.nota_tecnica_nome, nota_tecnica_url: ENT.nota_tecnica_url } }]

const banco = (avaliar, devs) => montar({
  contratos: [CT], contratos_produtos: [PROD], contratos_produtos_entregas: [ENT],
  entrega_documentos: [], produto_notif_log: [], produto_pontos_mapa: [], produto_matriz_contribuicao: [], nota_tecnica_conferencias: [],
  __rpc: {
    get_minhas_atividades: [ATV], fn_produto_permissoes: { registrar: avaliar, avaliar, fornecedor: false },
    fn_conf_devolucoes: devs, fn_conf_resumo: { em_conferencia: 0, aprovadas: 0, aprovadas_completas: 0, eu_conferente: false, minhas_partes: [] },
    fn_conf_fila: [], fn_matriz_indicadores_contrato: { atividade: null, indicadores: [] },
    fn_parecer_entrega: { permissoes: { ver_parecer: false } },
  },
})

const problemas = []
const CASOS = [
  ['avalia', true, DEV], ['leitura', false, DEV], ['sem-devolucao', true, []],
]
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
    for (const [caso, avaliar, devs] of CASOS) for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const nome = `${caso}-${vista}-${tema}`
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 1 })
      const pg = await ctx.newPage()
      pg.on('pageerror', e => problemas.push(`${nome}: erro na página: ${e.message}`))
      await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco(avaliar, devs), SA) }))
      await pg.route(/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
      await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
      await pg.goto(`${BASE}/pages/produtos.html`)
      await pg.waitForFunction(() => typeof abrirModal === 'function' && document.getElementById('modal-prod'), null, { timeout: 15000 })
      await pg.waitForTimeout(400)
      await pg.evaluate(() => { abrirModal('p-6'); prAbrir('modal-prod') })
      await pg.waitForSelector('#mp-body .pr-ctx', { timeout: 8000 })
      await pg.waitForTimeout(300)

      const r = await pg.evaluate(() => ({
        quadro: (document.querySelector('#mp-body .pr-cdev') || {}).textContent || '',
        botao: !!document.querySelector('#mp-body .pr-cdev button'),
        mini: [...document.querySelectorAll('#mp-body .pr-cdev-mini')].map(x => x.textContent).join(' | '),
        corpo: document.getElementById('mp-body').textContent,
        largura: { doc: document.documentElement.scrollWidth, vp: innerWidth },
        fora: [...document.querySelectorAll('#mp-body .pr-cdev')].some(el => el.scrollWidth > el.clientWidth + 1),
      }))
      if (r.largura.doc > r.largura.vp + 1) problemas.push(`${nome}: página mais larga que a tela (${r.largura.doc} > ${r.largura.vp})`)
      if (r.fora) problemas.push(`${nome}: texto do quadro passa da caixa`)

      if (caso === 'sem-devolucao') {
        if (r.quadro || r.mini) problemas.push(`${nome}: apareceu devolução sem haver`)
        if (/sem efeito/i.test(r.corpo)) problemas.push(`${nome}: marcou despacho sem efeito sem devolução`)
      } else {
        if (!/Devolvido pela conferência de gênero/.test(r.quadro)) problemas.push(`${nome}: quadro não apareceu: ${r.quadro.slice(0, 120)}`)
        if (!/Larisse/.test(r.quadro) || !/apresentar os participantes por sexo/.test(r.quadro)) problemas.push(`${nome}: quadro sem autora ou sem o motivo inteiro`)
        if (!/DESP-2026-001/.test(r.quadro) || !/ficou sem efeito/.test(r.quadro)) problemas.push(`${nome}: quadro não diz que a aprovação ficou sem efeito`)
        if (r.botao !== avaliar) problemas.push(`${nome}: os dois caminhos ${r.botao ? 'apareceu para quem só lê' : 'faltou para quem avalia'}`)
      }

      if (caso === 'avalia') {
        if (!/Conferência de gênero devolveu/.test(r.mini)) problemas.push(`${nome}: histórico de entregas sem a devolução`)
        if (!/Sem efeito/.test(r.corpo)) problemas.push(`${nome}: despacho antigo não marcado como sem efeito`)
        await pg.screenshot({ path: path.join(SAIDA, `devolucao-${nome}.png`) })
        await pg.click('#mp-body .pr-cdev [data-op="produto"]')
        const d = await pg.evaluate(() => ({
          txt: document.getElementById('f-despacho').value,
          devol: document.querySelector('input[name="decisao"][value="devolucao"]').checked,
          btn: getComputedStyle(document.getElementById('btn-devolver')).display !== 'none',
        }))
        if (!/conferência de gênero da coordenação/.test(d.txt) || !/Banco de dados não verificável/.test(d.txt)) problemas.push(`${nome}: despacho sem o texto: ${d.txt.slice(0, 120)}`)
        if (!d.devol || !d.btn) problemas.push(`${nome}: "Devolução" não ficou marcada`)
      }

      if (caso === 'leitura') {
        // linha do tempo: aprovação sem efeito + devolução, e o despacho não aparece duas vezes
        const tl = r.corpo.slice(r.corpo.indexOf('Histórico do produto'))
        const n = (tl.match(/considerado APROVADO/g) || []).length
        if (n !== 1) problemas.push(`${nome}: despacho aprovado aparece ${n} vezes na linha do tempo`)
        if (!/sem efeito/.test(tl) || !/Conferência de gênero devolveu à avaliação técnica/.test(tl)) problemas.push(`${nome}: linha do tempo sem a aprovação sem efeito ou sem a devolução`)
        await pg.screenshot({ path: path.join(SAIDA, `devolucao-${nome}.png`), fullPage: true })
      }
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  if (problemas.length) { console.log('PROBLEMAS:\n- ' + problemas.join('\n- ')); process.exit(1) }
  console.log('Tudo certo: quadro, botão e histórico da devolução da conferência (3 casos × 2 temas × 2 telas).')
})()
