// Lista de telas capturadas para o vídeo.
'use strict'
const CSS = '#ajuda-btn{display:none!important}'
module.exports = [
  {
    nome: 'dashboard', url: '/pages/dashboard.html', espera: 3500, css: CSS,
    capturas: [
      { sufixo: 'tarefas' },
      { sufixo: 'financiadores', antes: pg => pg.click('.vg-tab[data-aba="financiadores"]'), espera: 1800 },
      { sufixo: 'operacional', antes: pg => pg.click('.vg-tab[data-aba="operacional"]'), espera: 1800 },
      { sufixo: 'execucao', antes: pg => pg.click('.vg-tab[data-aba="execucao"]'), espera: 1800 },
      { sufixo: 'resultados', antes: pg => pg.click('.vg-tab[data-aba="resultados"]'), espera: 1800 },
    ],
  },
  { nome: 'atividades', url: '/pages/atividades.html', css: CSS },
  { nome: 'tdrs', url: '/pages/tdrs.html', css: CSS },
  { nome: 'contratos', url: '/pages/contratos.html', css: CSS },
  { nome: 'produtos', url: '/pages/produtos.html', css: CSS },
  { nome: 'financeiro', url: '/pages/financeiro.html', css: CSS },
  { nome: 'remanejamentos', url: '/pages/remanejamentos.html', css: CSS, capturas: [
    { sufixo: 'saldos' },
    { sufixo: 'pedido', antes: (pg, D) => pg.evaluate(id => remAbrirPedido(id), D.base.remanejamentos[0].id), espera: 1500 }] },
  { nome: 'matriz', url: '/pages/matriz.html', css: CSS },
  { nome: 'mapa', url: '/pages/mapa.html', css: CSS + '.mapa-modo-ctrl{display:none!important}', espera: 4000,
    prep: async pg => { await pg.keyboard.press('Escape'); await pg.evaluate(() => { document.querySelectorAll('.basemap-menu,.modo-mapa-menu').forEach(e => e.style.display = 'none'); mapaL.setView([-9.985, -67.85], 12) }); await pg.waitForTimeout(5000) } },
  { nome: 'patrimonio', url: '/pages/patrimonio.html', css: CSS },
  { nome: 'auditoria', url: '/pages/auditoria.html', css: CSS },
  { nome: 'relatorios', url: '/pages/relatorios.html', css: CSS, capturas: [
    { sufixo: 'f1', antes: async pg => { await pg.evaluate(() => { selecionarRel('F1') }); await pg.waitForTimeout(800); await pg.evaluate(() => gerarRelatorio('F1')) }, espera: 3000 },
    { sufixo: 'm1', antes: async pg => { await pg.evaluate(() => { selecionarRel('M1') }); await pg.waitForTimeout(800); await pg.evaluate(() => gerarRelatorio('M1')) }, espera: 3000 }] },
  { nome: 'dashboard-claro', url: '/pages/dashboard.html', espera: 3500, css: CSS, tema: 'claro', capturas: [
    { sufixo: 'fin', antes: pg => pg.click('.vg-tab[data-aba="financiadores"]'), espera: 1800 }] },
  { nome: 'tarefas', url: '/pages/tarefas.html', css: CSS },
  { nome: 'diagnostico', url: '/pages/diagnostico.html', css: CSS },
  { nome: 'diag-app', url: '/pages/diagnostico-app.html', viewport: { width: 390, height: 844 }, escala: 3, celular: true, espera: 3500 },
  // ── telas extras para a apresentação ──
  { nome: 'repositorio', url: '/pages/repositorio.html', css: CSS },
  { nome: 'usuarios', url: '/pages/usuarios.html', css: CSS },
  { nome: 'ajuda', url: '/pages/ajuda.html', css: CSS },
  { nome: 'acervo', url: '/pages/acervo.html', css: CSS, espera: 4000 },
  { nome: 'viagens', url: '/pages/viagens.html', css: CSS },
  { nome: 'fornecedores', url: '/pages/fornecedores.html', css: CSS },
  { nome: 'pulso', url: '/pages/pulso.html', css: CSS },
  { nome: 'site-home', url: '/site-publico/index.html', uid: null, espera: 4000, tema: 'claro' },
  { nome: 'site-galeria', url: '/site-publico/produtos.html', uid: null, espera: 4000, tema: 'claro' },
  { nome: 'contrato-detalhe', url: '/pages/contratos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => toggleDet(id), D.base.contratos[0].id); await pg.waitForTimeout(1200)
      await pg.evaluate(id => document.getElementById('det-' + id).scrollIntoView({ block: 'center' }), D.base.contratos[0].id) } },
  { nome: 'produto-avaliacao', url: '/pages/produtos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { const p = D.base.contratos_produtos.find(x => x.situacao === 'em_analise'); await pg.evaluate(id => abrirModal(id), p.id); await pg.waitForTimeout(1500) } },,
  // ── telas novas do vídeo v2 ──
  { nome: 'prod-ficha', url: '/pages/produtos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => abrirModal(id), D.v2.P_AN.id); await pg.waitForTimeout(1500); await pg.evaluate(id => Aderencia.abrirFicha(id), D.v2.P_AN.id); await pg.waitForTimeout(1500) } },
  { nome: 'prod-leitura', url: '/pages/produtos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => abrirModal(id), D.v2.P_AN.id); await pg.waitForTimeout(2500)
      await pg.evaluate(() => { const e = document.getElementById('pr-ad-parecer'); e && e.scrollIntoView({ block: 'start' }) }) } },
  { nome: 'prod-triagem', url: '/pages/produtos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => abrirModal(id), D.v2.P_PEN.id); await pg.waitForTimeout(2000)
      await pg.evaluate(() => {
        const f = (n, s) => ({ name: n, size: s })
        docsEntrega = [
          { nome: 'Relatorio_Produto_1.pdf', tipo: 'Relatório Técnico', file: f('Relatorio_Produto_1.pdf', 2400000),
            tri: { estado: 'pronto', paginas: 38, texto: 'relatorio', assinado: false, sha256: 'a1', avisos: [{ nivel: 'forte', codigo: 'outro_produto', msg: 'O arquivo diz ser o Produto 2, e você está registrando o Produto 1.' }] } },
          { nome: 'Anexo_fotos_oficina.pdf', tipo: 'Relatório Técnico', file: f('Anexo_fotos_oficina.pdf', 9800000),
            tri: { estado: 'pronto', paginas: 12, texto: 'x', escaneado: true, sha256: 'a2', avisos: [{ nivel: 'aviso', codigo: 'escaneado', msg: 'O PDF não tem texto (parece escaneado): a leitura automática fica limitada.' }] } },
          { nome: 'Lista_presenca.pdf', tipo: 'Relatório Técnico', file: f('Lista_presenca.pdf', 0), tri: { estado: 'pronto', avisos: [{ nivel: 'bloqueio', codigo: 'vazio', msg: 'O arquivo está vazio (0 byte).' }] } }]
        renderListaDocs()
        const e = document.getElementById('pr-ad-triagem') || document.querySelector('.pr-ad-av'); e && e.scrollIntoView({ block: 'center' })
      }) } },
  { nome: 'prod-conf', url: '/pages/produtos.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => ConfProd.abrir(id, 'genero'), D.v2.E_CF.id); await pg.waitForTimeout(1200); await pg.evaluate(() => ConfProd.pedirIA()); await pg.waitForTimeout(1500) } },
  { nome: 'tarefa-email', url: '/pages/tarefas.html?tarefa=TAREFA', css: CSS, espera: 3500, urlv2: D => D.v2.T_EMAIL.id,
    capturas: [{ sufixo: 'sub' }, { sufixo: 'coment', antes: pg => pg.evaluate(() => [...document.querySelectorAll('button,[role=tab]')].find(b => /^\s*Coment/.test(b.textContent)).click()), espera: 800 }] },
  { nome: 'tarefa-reuniao', url: '/pages/tarefas.html?tarefa=TAREFA', css: CSS, espera: 3500, urlv2: D => D.v2.T_REU.id,
    capturas: [{ sufixo: 'ficha' }, { sufixo: 'qr', antes: async pg => { await pg.evaluate(() => document.querySelector('[data-pp-qr]').click()); await pg.waitForTimeout(1200)
      await pg.evaluate(() => { document.getElementById('pp-qr-url').textContent = 'plataforma · lista de presença'; document.getElementById('pp-qr-n').textContent = '18' }) }, espera: 600 }] },
  { nome: 'tarefas-presencas', url: '/pages/tarefas.html?aba=presencas', css: CSS, espera: 3500 },
  { nome: 'presenca-cel', url: '/pages/presenca.html?l=TOKEN', urlv2: D => D.v2.TOKEN, uid: null, viewport: { width: 390, height: 844 }, escala: 3, celular: true, espera: 3000, tema: 'claro' },
  { nome: 'tdr-doc', url: '/pages/tdrs.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(id => abrirTDR(id), D.v2.TDR_DOC.id); await pg.waitForTimeout(1800); await pg.click('#tab-btn-documento'); await pg.waitForTimeout(800) } },
  { nome: 'auditoria-chat', url: '/pages/auditoria.html', css: CSS, espera: 3000,
    prep: async (pg, D) => { await pg.evaluate(() => { toggleChat(true); expandirChat(true) }); await pg.waitForTimeout(800)
      await pg.evaluate(id => abrirConversaChat(id), D.base.ia_conversas[0].id); await pg.waitForTimeout(1500) } },
  { nome: 'mapa-mon', url: '/pages/mapa.html', css: CSS, espera: 4000,
    prep: async pg => { await pg.keyboard.press('Escape'); await pg.evaluate(() => { wgAbrirTema('mon') }); await pg.waitForTimeout(800)
      await pg.evaluate(async () => { await monLigar('al', true); await monLigar('fo', true); mapaL.setView([-10.1, -68.0], 9) }); await pg.waitForTimeout(5000) } },
  { nome: 'mapa-3d', url: '/pages/mapa.html', css: CSS, espera: 4000,
    prep: async pg => { await pg.keyboard.press('Escape'); await pg.evaluate(() => { mapaL.setView([-7.48, -73.66], 11); _w3d.exagero = 3 }); await pg.waitForTimeout(1000); await pg.evaluate(() => w3dAbrir()); await pg.waitForTimeout(45000) } },
  { nome: 'site-tempo', url: '/site-publico/linha-do-tempo.html', uid: null, espera: 4000, tema: 'claro' },
  { nome: 'site-dados', url: '/site-publico/index.html', uid: null, espera: 4000, tema: 'claro',
    prep: async pg => { await pg.evaluate(() => { const e = document.getElementById('dados-abertos'); e && e.scrollIntoView({ block: 'start' }) }); await pg.waitForTimeout(1200) } },
  { nome: 'integracoes', url: '/pages/integracoes.html', css: CSS, espera: 3000 },
]
