// Conferência dos mini gráficos dos números do topo (js/kpi-graficos.js) com banco falso.
// Abre TDRs, Contratos e Financeiro em computador e celular, temas claro e escuro, e:
//   • confere erros na página, se cada quadro ganhou o gráfico (.kg-tem) e se algo passa da largura do quadro;
//   • salva uma imagem da linha de números de cada combinação em tests/kpi-graficos/saida/.
// uso: node tests/kpi-graficos/conferir.js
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
let seq = 0; const id = p => `${p}-${String(++seq).padStart(4, '0')}`

// ── TDRs: todas as fases, rascunhos de várias idades, atrasados, contratos acima e abaixo do TDR
const ATV = { id: 'atv-1', codigo: '1.1.1-01', nome_pt: 'Atividade teste', responsavel_id: SA, responsavel: { id: SA, nome_completo: 'Ana Admin da Silva' } }
const tdrs = []
const T = (status, o = {}) => tdrs.push(Object.assign({ id: id('tdr'), numero: `TDR-${seq}`, atividade_id: ATV.id, atividades: ATV, tipo: 'PJ', status,
  valor_brl: 100000 + seq * 3000, valor_usd: 20000, objeto_pt: 'Objeto ' + seq, criado_em: ts(-10), prazo_limite: null, contratos: [] }, o))
;[-5, -12, -40, -70, -120, -200].forEach(n => T('rascunho', { criado_em: ts(n) }))
T('submetido', { prazo_limite: dia(-3) }); T('submetido'); T('revisao_interna'); T('pendente_correcao', { prazo_limite: dia(-20) })
T('em_avaliacao', { prazo_limite: dia(-45) }); T('em_revisao_unesco', { prazo_limite: dia(-90) }); T('enviado_unesco')
T('rascunho', { prazo_limite: dia(-8), criado_em: ts(-30) })
T('aprovado'); T('aprovado'); T('em_licitacao'); T('em_licitacao')
for (let i = 0; i < 9; i++) T('contratado', { contratos: [{ id: id('c'), numero: 'X', valor_total_brl: 90000 + i * 2000, status: 'vigente' }] })
T('contratado', { valor_brl: 50000, contratos: [{ id: id('c'), numero: 'Y', valor_total_brl: 80000, status: 'vigente' }] })
T('cancelado', { prazo_limite: dia(-50) }); T('cancelado')

// ── Contratos: vigentes com prazos variados e execução atrás/à frente do tempo
const FORN = ['Consultoria Alfa Ltda', 'Beta Engenharia', 'Gama Serviços', 'Delta', 'Épsilon', 'Zeta']
const contratos = []
const C = (status, o = {}) => contratos.push(Object.assign({ id: id('ct'), numero: '45005' + seq, status, fornecedor_id: 'f' + (seq % 6), fornecedores: { id: 'f' + (seq % 6), nome: FORN[seq % 6], tipo: 'PJ' },
  atividade_id: ATV.id, atividades: { id: ATV.id, codigo: ATV.codigo, nome_pt: ATV.nome_pt }, tdrs: null, objeto_pt: 'Objeto', valor_total_brl: 200000,
  valor_utilizado_brl: 0, valor_comprometido_brl: 0, dt_inicio: dia(-200), dt_fim: dia(160), contrato_assinado_url: 'x.pdf', criado_em: ts(-200) }, o))
C('vigente', { valor_total_brl: 900000, valor_utilizado_brl: 100000, dt_inicio: dia(-300), dt_fim: dia(20) })
C('vigente', { valor_total_brl: 500000, valor_utilizado_brl: 400000, dt_inicio: dia(-100), dt_fim: dia(200) })
C('vigente', { valor_total_brl: 300000, valor_utilizado_brl: 50000, dt_inicio: dia(-400), dt_fim: dia(-10), contrato_assinado_url: null })
C('vigente', { valor_utilizado_brl: 150000, dt_fim: dia(60) }); C('vigente', { valor_utilizado_brl: 20000, dt_inicio: dia(-20), dt_fim: dia(300) })
C('vigente', { valor_total_brl: 120000, valor_utilizado_brl: 0, dt_inicio: dia(-150), dt_fim: dia(25) })
C('encerrado', { contrato_assinado_url: null }); C('cancelado', { contrato_assinado_url: null }); C('aguardando_cobertura')

// ── Financeiro: pagamentos nos últimos 12 meses, a pagar com vencimentos variados
const lanc = []
const L = (situacao, o = {}) => lanc.push(Object.assign({ id: id('l'), situacao, valor_brl: 20000, valor_usd_unesco: 3800, cotacao_unesco: 5.2,
  atividade_id: ATV.id, atividades: { id: ATV.id, codigo: ATV.codigo, nome_pt: ATV.nome_pt, resultado_id: null }, contratos: null, fornecedores: { id: 'f1', nome: 'Beta', tipo: 'PJ' },
  descricao: 'Lançamento', dt_vencimento: dia(10), dt_pagamento: null, criado_em: ts(-30) }, o))
for (let m = 0; m < 12; m++) for (let k = 0; k <= (m * 7) % 4; k++) L('pago', { dt_pagamento: dia(-m * 30 - k), dt_vencimento: dia(-m * 30 - k), valor_brl: 15000 + k * 9000 + m * 1000 })
;[-5, -45, -75, -130, 3, 6, 20, 60, null].forEach((n, i) => L('a_pagar', { dt_vencimento: n === null ? null : dia(n), valor_brl: 10000 + i * 5000, valor_usd_unesco: null }))
L('cancelado')
lanc.forEach((l, i) => { l.fornecedor_id = 'f' + (i % 4) })

// ── Produtos: todas as situações, entregas com datas e uma devolução
const produtos = []
const P = (situacao, o = {}, ent = []) => produtos.push(Object.assign({ id: id('p'), contrato_id: contratos[0].id, numero_produto: seq, descricao: 'Produto ' + seq,
  situacao, valor_brl: 30000 + seq * 100, valor_aprovado: null, dt_vencimento: dia(20), contratos_produtos_entregas: ent }, o))
P('pendente', { dt_vencimento: dia(-10) }); P('pendente', { dt_vencimento: dia(12) }); P('entrega_parcial', { dt_vencimento: dia(90) }); P('pendente', { dt_vencimento: null })
P('em_analise', {}, [{ situacao: 'em_analise', numero_entrega: 1, dt_entrega: dia(-3) }]); P('em_analise', {}, [{ situacao: 'devolvida', numero_entrega: 1, dt_entrega: dia(-60) }, { situacao: 'em_analise', numero_entrega: 2, dt_entrega: dia(-22) }])
P('devolvido', {}, [{ situacao: 'devolvida', numero_entrega: 1, dt_entrega: dia(-9) }])
P('aprovado', {}, [{ situacao: 'aprovada', numero_entrega: 1, dt_entrega: dia(-40), despachado_em: ts(-35) }]); P('aprovado', {}, [{ situacao: 'aprovada', numero_entrega: 1, dt_entrega: dia(-8), despachado_em: ts(-5) }])
for (let i = 0; i < 5; i++) P('pago', { valor_aprovado: 28000 }, [{ situacao: 'aprovada', numero_entrega: 1, dt_entrega: dia(-100), despachado_em: ts(-95) }])

// ── Viagens: saídas próximas, prestação vencida, realizadas por mês
const viag = []
const V = (situacao, o = {}) => viag.push(Object.assign({ id: id('v'), numero: 'VGM-2026-' + seq, situacao, objetivo: 'Campo', destino_principal: 'Xapuri', atividade_id: ATV.id,
  dt_saida: dia(20), dt_retorno: dia(24), criado_em: ts(-10), realizado_em: null, viajantes: [{ id: id('vj'), trechos: [{ valor: 1800 }], diarias: [{ quantidade: 3, valor_unitario: 400 }] }], notif_log: [], devolucoes: [] }, o))
V('solicitado', { dt_saida: dia(3) }); V('solicitado', { dt_saida: dia(-1) }); V('solicitado', { dt_saida: dia(40) })
V('aprovado', { dt_saida: dia(2) }); V('aprovado', { dt_saida: dia(10) })
V('em_prestacao', { dt_saida: dia(-20), dt_retorno: dia(-15) }); V('em_prestacao', { dt_saida: dia(-6), dt_retorno: dia(-4) })
for (let m = 0; m < 12; m += 2) V('realizado', { dt_saida: dia(-m * 30 - 6), dt_retorno: dia(-m * 30 - 3), realizado_em: ts(-m * 30) })

// ── Atividades: fases, orçamento e saldo da vw_saldo_atividade
const FASES = ['A_INICIAR', 'ELABORACAO', 'LICITACAO', 'ELABORADO', 'CONTRATADO', 'CONTRATADO', 'CONCLUIDO', 'A_INICIAR']
const ativs = FASES.map((f, i) => ({ id: i ? 'atv-' + (i + 1) : ATV.id, codigo: '1.' + (i + 1) + '.1-01', nome_pt: 'Atividade ' + (i + 1), fase: f, orcamento_usd: 50000 + i * 10000,
  resultado_id: null, ativo: true, responsavel_id: SA }))
const saldos = ativs.map((a, i) => { const comp = [0, 20000, 60000, 80000, 90000, 130000, 110000, 0][i]; return { id: a.id, orcamento_usd: a.orcamento_usd, comprometido_usd: comp,
  pago_usd: comp * [0, 0, .1, .3, .6, .9, 1, 0][i], saldo_livre_usd: a.orcamento_usd - comp } })
tdrs.forEach((t, i) => { t.atividade_id = ativs[1 + (i % 6)].id })

// ── Matriz: indicadores com meta, qualitativos e pendentes
const mz = [], prog = []
;[[1, 10, 10, 0], [1, 10, 4, 3], [1, 5, 0, 0], [2, 20, 25, 0], [2, 8, 2, 0], [3, 100, 30, 40], [3, null, 0, 0], [3, 6, 0, 2]].forEach(([r, meta, conf, pend], i) => {
  const iid = id('mz'); mz.push({ id: iid, resultado: r, produto_codigo: 'P' + r, produto_titulo: 'Produto ' + r, indicador: 'Indicador ' + i, meta_numerica: meta, unidade: 'un', ativo: true, ordem: i, ods: [], metas_km: [] })
  prog.push({ id: iid, realizado_confirmado: conf, realizado_pendente: pend })
})

const banco = montar({
  tdrs, contratos, execucao_financeira: lanc, atividades: ativs, fornecedores: FORN.map((n, i) => ({ id: 'f' + i, nome: n, tipo: i % 3 ? 'PJ' : 'PF', ativo: i !== 5 })).concat([{ id: 'f9', nome: 'Nunca contratado', tipo: 'PF', ativo: true }]),
  resultados: [], tdr_cancelamentos: [], cotacoes_usd: [{ id: 'q', data_ref: dia(0), cotacao: 5.4, criado_em: ts(0) }],
  contratos_produtos: produtos, viagem_protocolos: viag, vw_tdr_execucao_direta: [], vw_saldo_atividade: saldos, atividade_responsaveis: [],
  matriz_itens: mz, vw_matriz_progresso: prog, vw_matriz_contribuicoes: [{ matriz_item_id: mz[1].id }, { matriz_item_id: mz[5].id }], ods_refs: [], metas_km_refs: [],
  // fase 3
  vw_orcamento_atividade: ativs.map((a, i) => ({ id: a.id, atividade_id: a.id, codigo: a.codigo, nome_pt: a.nome_pt, resultado_codigo: 'R1', orcamento_vigente_usd: a.orcamento_usd,
    remanejavel_usd: [30000, 12000, 8000, 0, 2500, 0, 900, 15000][i], reservado_usd: i === 1 ? 5000 : 0, deficit_usd: i === 5 ? 18000 : i === 3 ? 4200 : 0, saldo_usd: 0, debito_usd: 0 })),
  vw_acervo_obras: Array.from({ length: 10 }, (_, i) => ({ id: 'ob' + i, obra_id: 'ob' + i, titulo: 'Produto ' + i, total_vigentes: i % 4 ? 2 : 0, total_superadas: i % 3, tipos_midia: [['documento'], ['documento', 'imagem'], ['video'], ['planilha']][i % 4],
    resultado_codigo: 'R' + (1 + i % 3), entrega_ref_data: dia(-i * 35), situacao_acervo: 'aprovado', rotulos_vigentes: [], rotulos_midia: [] })),
  vw_acervo_midias: [], vw_acervo_publicacoes: [{ midia_id: 'm1', publico: true, valida: true }, { midia_id: 'm2', publico: true, valida: true }],
  vw_pat_bens: Array.from({ length: 9 }, (_, i) => ({ id: 'b' + i, numero: 'PAT-00000' + i, situacao: ['em_uso', 'em_uso', 'em_uso', 'em_estoque', 'emprestado', 'em_uso', 'em_manutencao', 'em_uso', 'em_estoque'][i],
    valor_aquisicao_brl: 3000 + i * 1500, valor_contabil_brl: 2000 + i * 900, depreciacao_acumulada_brl: 1000, valor_aquisicao_usd: 600, categoria_nome: ['Informática', 'Mobiliário', 'Veículos'][i % 3],
    categoria_codigo: 'c' + (i % 3), nf_pendente: i === 2, termo_pendente: i === 4, devolver_ate: i === 4 ? dia(-3) : null, quantidade: 1, n_fotos: 1 })),
  pat_locais: [], pat_categorias: [], pat_termos: [], pat_ocorrencias: [], pat_baixas: [],
  auditoria_execucoes: [{ id: 'ex1', criado_em: ts(-1), iniciado_em: ts(-1), concluido_em: ts(-1), status: 'concluido', total_achados: 6, achados_criticos: 1 }],
  auditoria_registros: [['critico', 'financeiro', 'Orçamento: déficit'], ['alto', 'tdr_contrato', 'x'], ['alto', 'viagens', 'y'], ['alto', 'tdr_contrato', 'z'], ['medio', 'produtos', 'w'], ['baixo', 'matriz', 'k']]
    .map(([s, d, t], i) => ({ id: 'ar' + i, execucao_id: 'ex1', severidade: s, dominio: d, titulo: t, descricao: 'd', status: 'aberto', criado_em: ts(-i) })),
  repositorio_links: Array.from({ length: 14 }, (_, i) => ({ id: 'rl' + i, url: 'https://' + ['g1.globo.com', 'ac24horas.com', 'agencia.ac.gov.br', 'folha.uol.com.br'][i % 4] + '/m' + i,
    titulo: 'Matéria ' + (i % 6), inserido_em: ts(-i * 25), ativo: true, categoria: 'noticia', idioma: 'pt' })),
  __rpc: { fn_cob_livre: 0, get_minhas_atividades: ativs, fn_viagem_fontes_permitidas: [], fn_pat_a_incorporar: [{ contrato_produto_id: 'p1', restante: 1000, valor_ref: 2000 }],
    fn_pulso_ciclos: [5, 9, 12, 7, 15].map((n, i) => ({ id: 'pc' + i, titulo: 'Ciclo ' + i, criado_em: ts(-120 + i * 25), aberto: i >= 3, n_respostas: n, meu: true, autor: 'Ana',
      indices: n >= 5 ? { comprometimento: 60 + i * 4, sintonia: 70 } : null })),
    fn_api_acessos: Array.from({ length: 40 }, (_, i) => ({ id: 'aa' + i, criado_em: ts(-(i % 25)), cliente: 'Painel BI', rota: '/v1/resumo', status: 200 })),
    fn_api_clientes: [], fn_api_pedidos: [], fn_pat_pode_ver: true, fn_pat_pode_gerir: true, fn_pat_pode_coordenar: true, fn_pat_pode_ver_valor: true },
})

const PAGINAS = [['tdrs', '#stats'], ['contratos', '#stats'], ['financeiro', '#stats'],
  ['produtos', '#stats'], ['viagens', '#stats'], ['atividades', '#stats-row'], ['fornecedores', '#stats'], ['matriz', '#stats-row'],
  ['remanejamentos', '#rm-kpis'], ['acervo', '.acv-kpis'], ['patrimonio', '.pt-kpis'], ['auditoria', '#au-kpis'], ['pulso', '.pu-kpis'],
  ['integracoes', '.ad-kpis'], ['repositorio', '#stats']]
// Quadros que ficam sem gráfico de propósito (dado não dá leitura melhor que o número)
const SEM_GRAFICO = { produtos: [3], remanejamentos: [4], pulso: [1, 3], integracoes: [1, 2, 3], repositorio: [1, 2] }
const SO = (process.env.SO || '').split(',').filter(Boolean)
const VISTAS = [['computador', { width: 1600, height: 900 }], ['notebook', { width: 1280, height: 800 }], ['celular', { width: 390, height: 844 }]]

;(async () => {
  // servidor de arquivos simples (sem depender do python)
  const TIPOS = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' }
  const srv = http.createServer((req, res) => {
    const arq = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]))
    if (!arq.startsWith(RAIZ) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' }); fs.createReadStream(arq).pipe(res)
  })
  await new Promise(r => srv.listen(PORTA, '127.0.0.1', r))
  // PW_CANAL=msedge usa o Edge instalado; PW_CHROME=<caminho> usa outro executável
  const nav = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : process.env.PW_CANAL ? { channel: process.env.PW_CANAL } : {})
  const problemas = []
  try {
    for (const tema of ['claro', 'escuro']) for (const [vista, vp] of VISTAS) {
      const ctx = await nav.newContext({ viewport: vp, deviceScaleFactor: 2 })
      for (const [pag, sel] of PAGINAS.filter(p => !SO.length || SO.includes(p[0]))) {
        const pg = await ctx.newPage()
        const erros = []
        pg.on('pageerror', e => erros.push(e.message))
        await pg.route(/cdn\.jsdelivr\.net\/npm\/@supabase|\/js\/vendor\/supabase-js/, r => r.fulfill({ contentType: 'application/javascript', body: stub(banco, SA) }))
        await pg.route(/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com|unpkg\.com/, r => r.fulfill({ body: '' }))
        await pg.addInitScript(t => { try { localStorage.setItem('dima_ultima_atividade', String(Date.now())); localStorage.setItem('diag_tema', t); localStorage.setItem('siguc_guia_plataforma', '{"visto":true}') } catch (e) {} }, tema)
        await pg.goto(`${BASE}/pages/${pag}.html`)
        await pg.waitForSelector(sel + ' .kg-tem', { timeout: 15000 }).catch(() => {})
        await pg.waitForTimeout(300)
        const r = await pg.evaluate(s => {
          const cards = [...document.querySelectorAll(s + ' > *')]
          return cards.map(c => {
            const b = c.getBoundingClientRect(); let fora = 0
            c.querySelectorAll('*').forEach(e => { const x = e.getBoundingClientRect(); if (x.width && (x.right > b.right + 1 || x.left < b.left - 1)) fora++ })
            return { grafico: c.classList.contains('kg-tem'), fora, texto: (c.querySelector('.kg-ler') || {}).textContent || '' }
          })
        }, sel)
        const nome = `${pag}-${vista}-${tema}`
        if (!r.length) problemas.push(`${nome}: linha de números não apareceu`)
        r.forEach((c, i) => { if (!c.grafico && !(SEM_GRAFICO[pag] || []).includes(i + 1)) problemas.push(`${nome}: quadro ${i + 1} sem gráfico`); if (c.fora) problemas.push(`${nome}: quadro ${i + 1} com ${c.fora} elemento(s) fora`) })
        erros.forEach(e => problemas.push(`${nome}: erro na página: ${e}`))
        // Auditoria: o assistente recebeu a execução mesmo carregando depois do banco responder
        if (pag === 'auditoria') { const sub = await pg.evaluate(() => (document.getElementById('chat-header-sub') || {}).textContent || ''); if (!/Auditoria de [0-9]/.test(sub)) problemas.push(nome + ': assistente sem a execução (' + sub + ')') }
        if (tema === 'claro' && vista === 'computador') console.log(pag + ': ' + r.map(c => c.texto.trim()).join(' | '))
        const el = await pg.$(sel)
        if (el) await el.screenshot({ path: path.join(SAIDA, nome + '.png'), timeout: 4000 }).catch(() => problemas.push(nome + ': linha de números não está visível'))
        // Botão "Gráficos" acima dos números: existe uma vez, desligar tira todos os gráficos, religar devolve
        // (sem recarregar), e a caixa do menu do usuário acompanha
        if (tema === 'claro' && vista === 'computador') {
          const tem = () => pg.evaluate(s => document.querySelectorAll(s + ' .kg-tem').length, sel)
          const ctl = () => pg.evaluate(s => { const l = document.querySelector(s), c = l && l.previousElementSibling
            return { n: document.querySelectorAll('.kg-ctl:not([hidden])').length, antes: !!(c && c.classList.contains('kg-ctl')),
              on: c && c.querySelector('.kg-ctl-btn') ? c.querySelector('.kg-ctl-btn').getAttribute('aria-pressed') : null,
              menu: (document.getElementById('um-kpi-graficos') || {}).checked } }, sel)
          const antes = await tem(), c0 = await ctl()
          if (c0.n !== 1 || !c0.antes || c0.on !== 'true') problemas.push(`${pag}: botão Gráficos — visíveis ${c0.n}, antes da linha ${c0.antes}, ligado ${c0.on}`)
          await pg.click('.kg-ctl:not([hidden]) .kg-ctl-btn'); await pg.waitForTimeout(400)
          const desl = await tem(), c1 = await ctl()
          if (c1.on !== 'false' || c1.menu !== false) problemas.push(`${pag}: botão desligado não sincronizou (botão ${c1.on}, menu ${c1.menu})`)
          const caixa = await pg.evaluate(s => { const l = document.querySelector(s), c = l.previousElementSibling, a = c.getBoundingClientRect(), b = l.getBoundingClientRect()
            return { x: Math.max(0, b.left - 4), y: Math.max(0, a.top + scrollY - 4), width: b.width + 8, height: b.bottom - a.top + 8 } }, sel)
          await pg.screenshot({ path: path.join(SAIDA, pag + '-desligado.png'), clip: caixa, fullPage: true }).catch(() => {})
          await pg.click('.kg-ctl:not([hidden]) .kg-ctl-btn'); await pg.waitForTimeout(400)
          const relig = await tem(), c2 = await ctl()
          await pg.screenshot({ path: path.join(SAIDA, pag + '-ligado-botao.png'), clip: caixa, fullPage: true }).catch(() => {})
          if (desl !== 0 || relig !== antes) problemas.push(`${pag}: liga/desliga — antes ${antes}, desligado ${desl}, religado ${relig}`)
          if (c2.on !== 'true' || c2.menu !== true) problemas.push(`${pag}: botão religado não sincronizou (botão ${c2.on}, menu ${c2.menu})`)
          const pref = await pg.evaluate(() => localStorage.getItem('dima_kpi_graficos'))
          if (pref !== '1') problemas.push(`${pag}: preferência não gravada (${pref})`)
        }
        await pg.close()
      }
      await ctx.close()
    }
  } finally { await nav.close(); srv.close() }
  console.log(problemas.length ? 'PROBLEMAS:\n' + problemas.join('\n') : 'OK: todos os quadros com gráfico, nada fora do quadro, sem erro na página.')
  console.log('Imagens em ' + SAIDA)
})()
