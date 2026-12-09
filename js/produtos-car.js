// Imóveis do CAR analisados em cada entrega (pedido do dono, 07/12/2026 — opção C: o indicador da Matriz
// "Número de imóveis com CAR analisados" é CALCULADO pela lista, nunca digitado).
// Banco (migração 20261218_car_matriz_calculada): fn_car_entrega_imoveis (lista + onde cada imóvel já foi contado),
// fn_car_analises_registrar / fn_car_analises_desativar (quem pode: fn_car_pode), fn_car_imoveis_vizinhos +
// fn_car_contornos_gravar (retângulo de cada cadastro, guardado para achar vizinhos) e fn_car_equivalencia_decidir
// (dois códigos do mesmo terreno contam uma vez). A soma na Matriz é refeita pelo banco a cada mudança.
// Os códigos são lidos AQUI no navegador (PDF, Word, planilha, texto); o desenho dos imóveis vem do SICAR
// (geoserver.car.gov.br, aberto) só quando a pessoa pede a conferência de sobreposição.
var CarEnt = (function () {
  var RX = /[A-Z]{2}-\d{7}-(?:[0-9A-F]{4}\.?){7}[0-9A-F]{4}/g
  var VALIDO = /^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/
  var SICAR = 'https://geoserver.car.gov.br/geoserver/sicar/wfs'
  var dados = {}, blocos = {}, vis = {}, reg = null, viz = {}, varr = {}
  var TIPOS = { analise: 'Análise', priorizacao: 'Priorização', levantamento: 'Levantamento', acompanhamento: 'Acompanhamento', restauracao: 'Restauração' }
  var RES = { analisado: 'Analisado', rat: 'RAT', notificacao: 'Notificação', cancelamento: 'Cancelamento' }
  var EST = {
    contado: ['Soma aqui', 'pr-p-ok', 'check'], previsto: ['Soma ao aprovar', 'pr-p-in', 'relogio'],
    ja_contado: ['Já contado', 'pr-p-al', 'alerta'], nao_conta: ['Outro trabalho', 'pr-p-ne', 'info'], devolvida: ['Entrega devolvida', 'pr-p-ne', 'volta']
  }

  function ic(n) { return window.prIc ? prIc(n, 'p') : '' }
  function erroTxt(e) { var m = (e && e.message) || String(e || ''); return m.replace(/^[A-Z_]+:\s*/, '') }
  function n(v) { return Number(v || 0).toLocaleString('pt-BR') }
  function ha(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' ha' }
  function sem(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() }
  function plural(q, s, p) { return n(q) + ' ' + (Number(q) === 1 ? s : p) }
  function rot(r) { return r ? 'Contrato ' + (r.contrato || '—') + ' · Produto ' + (r.produto || '—') + (r.numero_entrega ? ' (entrega ' + r.numero_entrega + ')' : '') : '' }

  // ── códigos: tira do texto ────────────────────────────────────────────────────
  // O código pode chegar partido: hífen "tipográfico" (‐ – —), espaço ou quebra junto do hífen, célula de tabela
  // que quebra o código em duas linhas (às vezes logo depois de "AC-1200179-"), formato antigo com pontos,
  // letras minúsculas, hífen de quebra (U+00AD) e espaços invisíveis. Tudo é normalizado antes da busca.
  function normalizar(texto) {
    return String(texto || '').toUpperCase()
      .replace(/[­​-‍⁠﻿]/g, '')
      .replace(/[‐-―−﹘﹣－]/g, '-')
      .replace(/[  -   　]/g, ' ')
      .replace(/\s*-\s*/g, '-').replace(/([0-9A-F])\s*\.\s*(?=[0-9A-F])/g, '$1.')
  }
  function extrair(texto) {
    var t = normalizar(texto), out = [], visto = {}
    function add(m) { var c = m.replace(/\./g, ''); if (VALIDO.test(c) && !visto[c]) { visto[c] = 1; out.push(c) } }
    // sem espaços nem quebras: o código partido em linhas se junta (o hífen não é hexadecimal: não emenda dois códigos)
    ;(t.replace(/\s+/g, '').match(RX) || []).forEach(add)
    return out
  }
  // Começos de código que não chegaram a um código inteiro (o arquivo cortou o código ou cita só o começo).
  function parciais(texto, achados) {
    var t = normalizar(texto), ok = {}, n = 0
    ;(achados || []).forEach(function (c) { ok[c.slice(0, 15)] = 1 })
    ;(t.match(/[A-Z]{2}-\d{7}-[0-9A-F.]{0,40}/g) || []).forEach(function (m) { var c = m.replace(/\./g, ''); if (c.length < 43 && !ok[c.slice(0, 15)]) n++ })
    return n
  }

  // Texto de uma página do PDF em duas leituras: na ordem do arquivo e por COLUNA (itens alinhados à esquerda,
  // de cima para baixo) — numa tabela, as linhas quebradas da mesma célula ficam juntas, mesmo que o PDF as
  // tenha gravado intercaladas com as outras colunas da linha.
  function textoDosItens(items) {
    var l = (items || []).filter(function (i) { return i && i.str && i.str.trim() })
    var corrido = l.map(function (i) { return i.str }).join(' ')
    var col = l.map(function (i, k) { var tr = i.transform || [1, 0, 0, 1, 0, 0]; return { x: Math.round(tr[4] / 3), y: tr[5], k: k, s: i.str } })
    col.sort(function (a, b) { return a.x - b.x || b.y - a.y || a.k - b.k })
    return corrido + '\n' + col.map(function (i) { return i.s }).join(' ')
  }

  async function textoDe(bytes, nome, info) {
    var ext = (String(nome || '').split('.').pop() || '').toLowerCase()
    info = info || {}
    if (ext === 'pdf') {
      var lib = await Aderencia.pdfjs(), pdf = await lib.getDocument({ data: bytes.slice() }).promise, partes = []
      info.paginas = pdf.numPages; info.semTexto = 0
      for (var p = 1; p <= Math.min(pdf.numPages, 400); p++) {
        var tc = await (await pdf.getPage(p)).getTextContent()
        var tx = textoDosItens(tc.items)
        if (tx.replace(/\s/g, '').length < 20) info.semTexto++
        partes.push(tx)
      }
      return partes.join('\n')
    }
    if (['docx', 'xlsx', 'xlsm', 'odt', 'ods', 'pptx'].indexOf(ext) >= 0) {
      var Z = await Aderencia.jszip(), zip = await Z.loadAsync(bytes), txt = []
      var arqs = Object.keys(zip.files).filter(function (k) { return /\.xml$/i.test(k) && !/^_rels|\/_rels\//.test(k) })
      for (var i = 0; i < arqs.length; i++) txt.push((await zip.file(arqs[i]).async('text')).replace(/<[^>]+>/g, ' '))
      return txt.join('\n')
    }
    return new TextDecoder('utf-8').decode(bytes)
  }

  // Lê todos os arquivos da entrega (o principal e os documentos) e junta os códigos.
  async function lerArquivosEntrega(e, aoAvancar) {
    var r = await db.from('contratos_produtos_entregas').select('arquivo_url,arquivo_nome,documentos:entrega_documentos(arquivo_url,arquivo_nome)').eq('id', e).single()
    if (r.error || !r.data) throw new Error('Não foi possível ver os arquivos da entrega.')
    var arqs = [], vistos = {}
    function poe(u, nm) { if (u && !vistos[u]) { vistos[u] = 1; arqs.push({ url: u, nome: nm || decodeURIComponent(String(u).split('/').pop()) }) } }
    poe(r.data.arquivo_url, r.data.arquivo_nome)
    ;(r.data.documentos || []).forEach(function (x) { poe(x.arquivo_url, x.arquivo_nome) })
    var res = { codigos: [], arquivos: [], parciais: 0 }
    for (var i = 0; i < arqs.length; i++) {
      var a = { nome: arqs[i].nome, n: 0 }
      if (aoAvancar) aoAvancar(a.nome, i + 1, arqs.length)
      try {
        var u = await urlAssinada(arqs[i].url), resp = await fetch(u)
        if (!resp.ok) throw new Error('o arquivo não abriu (HTTP ' + resp.status + ')')
        var info = {}, tx = await textoDe(new Uint8Array(await resp.arrayBuffer()), a.nome, info)
        var cods = extrair(tx)
        a.n = cods.length; a.paginas = info.paginas; a.semTexto = info.semTexto
        a.parciais = parciais(tx, cods); res.parciais += a.parciais
        cods.forEach(function (c) { if (res.codigos.indexOf(c) < 0) res.codigos.push(c) })
      } catch (err) { a.erro = erroTxt(err) }
      res.arquivos.push(a)
    }
    return res
  }

  // ── bloco na janela do produto e na conferência ──────────────────────────────
  async function carregar(e) {
    var r = await db.rpc('fn_car_entrega_imoveis', { p_entrega: e })
    if (r.error) throw r.error
    dados[e] = r.data
    return r.data
  }

  async function bloco(el, entregaId, opts) {
    if (!el || !entregaId) return
    blocos[entregaId] = { el: el, opts: opts || {} }
    if (!(opts && opts.cache && dados[entregaId])) {
      try { await carregar(entregaId) } catch (err) {
        if (/SEM_ACESSO/.test((err && err.message) || '')) { el.hidden = true; return }
        el.hidden = false
        el.innerHTML = '<p class="pr-mz-aviso er">' + ic('alerta') + '<span>Não foi possível carregar os imóveis do CAR: ' + esc(erroTxt(err)) + '</span></p>'
        return
      }
    }
    desenhar(entregaId)
  }

  function relevante(d) {
    return d && ((d.resumo && d.resumo.registros > 0) || (d.indicador && d.indicador.da_atividade) || d.contribuicao)
  }

  function desenhar(e) {
    var b = blocos[e], d = dados[e]; if (!b || !b.el) return
    var el = b.el
    if (!relevante(d)) { el.hidden = true; el.innerHTML = ''; return }
    el.hidden = false
    var r = d.resumo || {}, p = d.pode || {}, sit = d.entrega && d.entrega.situacao
    var v = vis[e] || (vis[e] = { filtro: 'todos', busca: '', todos: false })
    if (b.sobArgs) b.sob = htmlSobreposicao(e, b.sobArgs[0], b.sobArgs[1], b.sobArgs[2])
    var ind = d.indicador || {}
    var h = '<div class="pr-car">'
    h += '<div class="pr-car-cab"><h3>' + ic('pin') + 'Imóveis do CAR analisados</h3>'
      + (ind.indicador ? '<span class="pr-car-ind" title="' + esc(ind.indicador) + '">Calcula o indicador da Matriz' + (ind.meta ? ' · meta ' + n(ind.meta) + ', confirmado ' + n(ind.confirmado) : '') + '</span>' : '') + '</div>'
    h += '<p class="pr-car-leit">' + esc(leitura(d)) + '</p>'
    if (!r.registros && !p.fornecedor && sit !== 'devolvida') h += '<div class="pr-car-varr" id="pr-car-varr-' + e + '">' + htmlVarredura(e) + '</div>'
    if (r.registros > 0) {
      h += '<div class="pr-car-nums">'
        + num(r.analisados, 'imóveis analisados', 'sem repetir códigos do mesmo terreno')
        + num(r.contam, sit === 'aprovada' ? 'somam na Matriz por esta entrega' : 'vão somar quando a entrega for aprovada', '')
        + num(r.ja_contados, 'já contados em outra entrega', 'não somam de novo')
        + (r.outros_tipos ? num(r.outros_tipos, 'outro trabalho', 'priorização, levantamento… não contam') : '')
        + '</div>'
    }
    if (d.contribuicao) h += '<p class="pr-car-contrib">' + ic('alvo') + '<span>' + esc(textoContrib(d.contribuicao)) + '</span></p>'
    var ac = []
    if (p.registrar) ac.push('<button type="button" class="btn btn-sm btn-primary" onclick="CarEnt.registrarAbrir(\'' + e + '\')">' + ic('mais') + 'Registrar imóveis</button>')
    if (!p.fornecedor && r.registros > 0) ac.push('<button type="button" class="btn btn-sm btn-secondary" onclick="CarEnt.sobreposicao(\'' + e + '\')">' + ic('busca') + 'Conferir sobreposição no SICAR</button>')
    if (ac.length) h += '<div class="pr-car-acoes">' + ac.join('') + '</div>'
    if (p.registrar && p.motivo) h += '<p class="pr-car-nota">A entrega já passou da avaliação: incluir ou retirar imóvel pede um motivo, que fica registrado.</p>'
    else if (!p.registrar && !p.fornecedor && (sit === 'em_analise' || sit === 'em_conferencia' || sit === 'aprovada'))
      h += '<p class="pr-car-nota">Registra a lista quem avalia o contrato (durante a avaliação) ou a coordenação.</p>'
    h += '<div class="pr-car-sob" id="pr-car-sob-' + e + '"' + (b.sob ? '' : ' hidden') + '>' + (b.sob || '') + '</div>'
    if (r.registros > 0) h += lista(e, d, v)
    h += equivalencias(e, d)
    h += '</div>'
    el.innerHTML = h
    if (!r.registros && !p.fornecedor && sit !== 'devolvida' && !varr[e]) varrer(e)
  }

  // Lista vazia: o painel procura sozinho os códigos nos arquivos da entrega (uma vez por entrega nesta visita)
  // e oferece registrar o que achou. Nada é gravado sem a pessoa confirmar na janela.
  async function varrer(e) {
    varr[e] = { lendo: true, msg: 'Procurando os códigos do CAR nos arquivos desta entrega…' }
    function mostra() { var x = document.getElementById('pr-car-varr-' + e); if (x) x.innerHTML = htmlVarredura(e) }
    mostra()
    try {
      varr[e] = await lerArquivosEntrega(e, function (nm, i, t) { varr[e].msg = 'Procurando os códigos do CAR em ' + nm + (t > 1 ? ' (' + i + ' de ' + t + ')' : '') + '…'; mostra() })
    } catch (err) { varr[e] = { erro: erroTxt(err) } }
    mostra()
  }
  function htmlVarredura(e) {
    var v = varr[e], d = dados[e] || {}, p = d.pode || {}
    if (!v) return ''
    if (v.lendo) return '<p class="pr-car-nota"><span class="pr-spin pr-spin-in"></span>' + esc(v.msg) + '</p>'
    if (v.erro) return '<p class="pr-car-nota">' + esc(v.erro) + '</p>'
    if (!v.codigos.length) return '<p class="pr-car-nota">' + esc(semCodigosTxt(v)) + '</p>'
    var de = v.arquivos.filter(function (a) { return a.n }).map(function (a) { return a.nome })
    return '<p class="pr-car-achou">' + ic('doc') + '<span><b>' + plural(v.codigos.length, 'código do CAR encontrado', 'códigos do CAR encontrados') + '</b> em ' + esc(de.join(', '))
      + '. Ainda não estão registrados: só contam na Matriz depois de registrados.'
      + (p.registrar ? '' : ' Quem avalia o contrato (durante a avaliação) ou a coordenação registra a lista.') + '</span></p>'
      + (p.registrar ? '<div class="pr-car-acoes"><button type="button" class="btn btn-sm btn-primary" onclick="CarEnt.registrarAbrir(\'' + e + '\',true)">' + ic('check') + 'Conferir e registrar os ' + n(v.codigos.length) + ' imóveis</button></div>' : '')
  }

  function num(v, rotulo, dica) {
    return '<div class="pr-car-num"><b class="mono">' + n(v) + '</b><span>' + esc(rotulo) + (dica ? '<small>' + esc(dica) + '</small>' : '') + '</span></div>'
  }

  function leitura(d) {
    var r = d.resumo || {}, p = d.pode || {}, sit = d.entrega && d.entrega.situacao
    if (!r.registros) {
      return 'Esta entrega não tem a lista de imóveis do CAR. O indicador da Matriz é calculado por essa lista: sem ela, a entrega não soma nada.'
        + (p.registrar ? ' Registre os códigos dos imóveis analisados.' : p.fornecedor ? ' Quem avalia a entrega registra a lista.' : '')
    }
    if (sit === 'devolvida') return 'A entrega foi devolvida: a lista fica guardada, mas não soma na Matriz.'
    if (r.ja_contados > 0) return plural(r.ja_contados, 'imóvel desta lista já foi contado', 'imóveis desta lista já foram contados') + ' em outra entrega e não soma de novo. Confira na lista abaixo onde foi contado.'
    if (r.em_outras > 0) return 'Nenhum imóvel desta lista foi contado antes, mas ' + plural(r.em_outras, 'aparece', 'aparecem') + ' também em outra entrega ainda não aprovada.'
    return 'Todos os imóveis desta lista são novos para a Matriz.'
  }

  function textoContrib(c) {
    if (c.status === 'confirmado') return 'Na Matriz: ' + n(c.valor) + ' imóvel(is) somado(s) por esta entrega.'
    if (c.status === 'pendente') return 'Previsão: ' + n(c.valor) + ' imóvel(is) vão somar na Matriz quando a entrega for aprovada.'
    if (c.status === 'cancelado') return 'Esta entrega não soma no indicador agora' + (c.observacao ? ' — ' + c.observacao : '.')
    return c.observacao || ''
  }

  function lista(e, d, v) {
    var im = d.imoveis || [], b = sem(v.busca)
    var filtros = [['todos', 'Todos', im.length], ['somam', 'Somam', im.filter(function (x) { return x.estado === 'contado' || x.estado === 'previsto' }).length],
      ['ja', 'Já contados', im.filter(function (x) { return x.estado === 'ja_contado' }).length],
      ['outro', 'Outro trabalho', im.filter(function (x) { return x.estado === 'nao_conta' }).length]].filter(function (f) { return f[0] === 'todos' || f[2] })
    var vis_ = im.filter(function (x) {
      if (v.filtro === 'somam' && !(x.estado === 'contado' || x.estado === 'previsto')) return false
      if (v.filtro === 'ja' && x.estado !== 'ja_contado') return false
      if (v.filtro === 'outro' && x.estado !== 'nao_conta') return false
      return !b || sem(x.cod).indexOf(b) >= 0
    })
    var LIM = 30, mostra = v.todos ? vis_ : vis_.slice(0, LIM), p = d.pode || {}
    var h = '<div class="pr-car-lista"><div class="pr-car-filtros" role="group" aria-label="Filtrar imóveis">'
      + filtros.map(function (f) { return '<button type="button" class="pr-btn peq' + (v.filtro === f[0] ? ' sel-ok' : '') + '" aria-pressed="' + (v.filtro === f[0]) + '" onclick="CarEnt.filtrar(\'' + e + '\',\'' + f[0] + '\')">' + esc(f[1]) + ' <span class="mono">' + n(f[2]) + '</span></button>' }).join('')
      + (im.length > 10 ? '<input type="search" class="form-control pr-car-busca" placeholder="Procurar código" aria-label="Procurar código do CAR" value="' + esc(v.busca) + '" oninput="CarEnt.buscar(\'' + e + '\',this.value)">' : '')
      + '</div>'
    h += '<div class="pr-car-tab" role="table" aria-label="Imóveis do CAR desta entrega">'
      + mostra.map(function (x) { return linha(e, x, p) }).join('')
      + (mostra.length ? '' : '<p class="pr-car-nota">Nenhum imóvel neste filtro.</p>') + '</div>'
    if (!v.todos && vis_.length > LIM) h += '<button type="button" class="pr-btn peq" onclick="CarEnt.mostrarTodos(\'' + e + '\')">Mostrar todos (' + n(vis_.length) + ')</button>'
    return h + '</div>'
  }

  function linha(e, x, p) {
    var st = EST[x.estado] || EST.nao_conta
    var onde = ''
    if (x.contado_em) onde = x.contado_em.outro ? 'Contado em outro produto.' : 'Contado em ' + rot(x.contado_em) + '.'
    var outras = (x.tambem_em || []).filter(function (r) { return !x.contado_em || r.entrega_id !== x.contado_em.entrega_id })
    if (outras.length) onde += (onde ? ' ' : '') + 'Também em ' + outras.slice(0, 2).map(rot).join('; ') + (outras.length > 2 ? ' e mais ' + (outras.length - 2) : '') + '.'
    else if (!x.contado_em && x.n_outras && p.fornecedor) onde += 'Aparece também em outro produto.'
    if (x.equivalente) onde += (onde ? ' ' : '') + 'Mesmo terreno que outro código (decidido na conferência de sobreposição).'
    return '<div class="pr-car-lin" role="row">'
      + '<span class="pr-car-cod mono" role="cell">' + esc(x.cod) + '</span>'
      + '<span class="pr-car-tipo" role="cell">' + esc(TIPOS[x.tipo] || x.tipo) + (x.resultado && x.resultado !== 'analisado' ? ' · ' + esc(RES[x.resultado] || x.resultado) : '') + '</span>'
      + '<span role="cell"><span class="pr-pill ' + st[1] + '">' + ic(st[2]) + esc(st[0]) + '</span></span>'
      + '<span class="pr-car-onde" role="cell">' + esc(onde) + (x.observacao ? '<small>' + esc(x.observacao) + '</small>' : '') + '</span>'
      + (p.retirar ? '<button type="button" class="pr-btn peq" onclick="CarEnt.retirarAbrir(\'' + e + '\',\'' + esc(x.id) + '\')" aria-label="Retirar ' + esc(x.cod) + ' da lista">' + ic('x') + 'Retirar</button>' : '')
      + '</div>'
  }

  function equivalencias(e, d) {
    var q = d.equivalencias || []; if (!q.length) return ''
    var p = d.pode || {}
    return '<div class="pr-car-eq"><h4>Decisões sobre cadastros sobrepostos</h4>' + q.map(function (x) {
      return '<div class="pr-car-eqi"><span class="pr-pill ' + (x.decisao === 'mesmo_imovel' ? 'pr-p-al' : 'pr-p-ne') + '">' + (x.decisao === 'mesmo_imovel' ? 'Mesmo imóvel' : 'Imóveis diferentes') + '</span>'
        + '<span class="mono">' + esc(x.cod_a) + '</span><span class="mono">' + esc(x.cod_b) + '</span>'
        + '<small>' + esc(x.motivo || '') + ' — ' + esc(x.por || '') + ', ' + (x.em ? new Date(x.em).toLocaleDateString('pt-BR') : '') + '</small>'
        + (p.decidir ? '<button type="button" class="pr-btn peq" onclick="CarEnt.decidirAbrir(\'' + e + '\',\'' + esc(x.cod_a) + '\',\'' + esc(x.cod_b) + '\',null,null,null)">Rever</button>' : '')
        + '</div>'
    }).join('') + '</div>'
  }

  async function recarregar(e) {
    try { await carregar(e) } catch (err) { toast(erroTxt(err), 'error'); return }
    desenhar(e)
    var b = blocos[e]; if (b && b.opts && b.opts.aoMudar) b.opts.aoMudar()
  }

  // ── janelas (criadas uma vez, anexadas ao body; classe pr-ov para o tema) ──
  function janela(id, titulo, corpo, rodape, largura) {
    var el = document.getElementById(id)
    if (!el) {
      el = document.createElement('div')
      el.className = 'modal-overlay pr-ov pr-sobre'; el.id = id
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', id + '-t')
      document.body.appendChild(el)
    }
    el.innerHTML = '<div class="modal" style="max-width:' + (largura || 640) + 'px"><div class="modal-header"><div class="modal-title" id="' + id + '-t">' + titulo + '</div>'
      + '<button type="button" class="modal-close" onclick="prFechar(\'' + id + '\')" aria-label="Fechar">' + ic('x') + '</button></div>'
      + '<div class="modal-body">' + corpo + '</div><div class="modal-footer">' + rodape + '</div></div>'
    prAbrir(id)
    return el
  }

  // ── registrar ────────────────────────────────────────────────────────────────
  async function vizinhos(e) {
    if (viz[e]) return viz[e]
    var r = await db.rpc('fn_car_imoveis_vizinhos', { p_entrega: e })
    if (r.error) throw r.error
    viz[e] = r.data || []
    return viz[e]
  }

  function registrarAbrir(e, achados) {
    var d = dados[e]; if (!d) return
    var p = d.pode || {}
    reg = { e: e, fixos: {}, outros: null, motEditado: false, sit: (d.entrega || {}).situacao || p.situacao || '' }
    vizinhos(e).then(function (l) { reg.outros = {}; l.forEach(function (x) { if (!x.deste) reg.outros[x.cod] = 1 }); previa() }).catch(function () {})
    var ant = (d.anteriores || []).filter(function (a) { return a.n > 0 })
    var corpo = '<p class="pr-car-nota">Cole os códigos, leia um arquivo ou os arquivos da entrega. Só os códigos do CAR (AC-0000000-…) são aproveitados; repetidos entram uma vez.</p>'
      + '<div class="pr-car-acoes">'
      + '<button type="button" class="btn btn-sm btn-secondary" onclick="CarEnt.lerEntrega()">' + ic('doc') + 'Ler os arquivos desta entrega</button>'
      + '<label class="btn btn-sm btn-secondary">' + ic('upload') + 'Ler um arquivo<input type="file" hidden multiple accept=".pdf,.docx,.xlsx,.xlsm,.ods,.odt,.csv,.txt" onchange="CarEnt.lerArquivos(this)"></label>'
      + ant.map(function (a) { return '<button type="button" class="btn btn-sm btn-secondary" onclick="CarEnt.trazer(\'' + a.entrega_id + '\')">' + ic('volta') + 'Trazer da entrega ' + a.numero_entrega + ' (' + n(a.n) + ')</button>' }).join('')
      + '</div><p class="pr-car-nota" id="car-reg-st" aria-live="polite"></p>'
      + '<label class="form-label" for="car-reg-txt">Códigos do CAR</label>'
      + '<textarea class="form-control mono" id="car-reg-txt" rows="7" oninput="CarEnt.previa()" placeholder="AC-1200401-…"></textarea>'
      + '<div class="pr-car-2"><label><span class="form-label">Trabalho feito</span><select class="form-control" id="car-reg-tipo" onchange="CarEnt.previa()">'
      + Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '">' + TIPOS[k] + '</option>' }).join('') + '</select></label>'
      + '<label><span class="form-label">Resultado da análise</span><select class="form-control" id="car-reg-res">'
      + Object.keys(RES).map(function (k) { return '<option value="' + k + '">' + RES[k] + '</option>' }).join('') + '</select></label></div>'
      + '<p class="pr-car-nota">Só "Análise" soma no indicador. Os outros trabalhos ficam registrados no imóvel, sem contar.</p>'
      + '<div id="car-reg-prev" class="pr-car-prev"></div>'
      + (p.motivo ? '<label class="form-label" for="car-reg-mot">Por que a lista muda depois da avaliação? <span class="obrig">*</span> <small>(10 letras ou mais)</small></label>'
        + '<textarea class="form-control" id="car-reg-mot" rows="2" maxlength="300" aria-describedby="car-reg-mot-n" oninput="CarEnt.motivoEditado();CarEnt.previa()"></textarea>'
        + '<p class="pr-car-nota" id="car-reg-mot-n" aria-live="polite"></p>' : '')
    janela('modal-car', ic('pin') + 'Registrar imóveis do CAR', corpo,
      '<button type="button" class="btn btn-secondary" onclick="prFechar(\'modal-car\')">Cancelar</button>'
      + '<button type="button" class="btn btn-primary" id="car-reg-ok" disabled onclick="CarEnt.registrar()">' + ic('check') + 'Registrar</button>', 680)
    if (achados && varr[e] && varr[e].codigos && varr[e].codigos.length) {
      juntarCodigos(varr[e].codigos, plural(varr[e].arquivos.length, 'arquivo da entrega', 'arquivos da entrega'))
      motivoDaEntrega()
    }
    previa()
  }

  function codigosDaJanela() {
    var t = document.getElementById('car-reg-txt'); return t ? extrair(t.value) : []
  }
  function juntarCodigos(novos, origem) {
    var t = document.getElementById('car-reg-txt'); if (!t) return
    var atuais = extrair(t.value), antes = atuais.length
    novos.forEach(function (c) { if (atuais.indexOf(c) < 0) atuais.push(c) })
    t.value = atuais.join('\n')
    status(n(novos.length) + ' código(s) em ' + origem + '; ' + n(atuais.length - antes) + ' novo(s) na lista.')
    previa()
  }
  // Códigos lidos dos arquivos da própria entrega: o motivo já vem escrito (editável), se a pessoa ainda não escreveu outro.
  function motivoDaEntrega() {
    var m = document.getElementById('car-reg-mot')
    if (!m || !reg || reg.motEditado || m.value.trim()) return
    m.value = reg.sit === 'em_conferencia' ? 'Lista lida dos arquivos da entrega na conferência da Matriz.'
      : 'Lista lida dos arquivos da entrega depois da avaliação técnica.'
  }
  function motivoEditado() { if (reg) reg.motEditado = true }
  function status(msg) { var s = document.getElementById('car-reg-st'); if (s) s.textContent = msg }

  function previa() {
    if (!reg) return
    var d = dados[reg.e], cods = codigosDaJanela(), out = document.getElementById('car-reg-prev'), ok = document.getElementById('car-reg-ok')
    if (!out) return
    var tipo = (document.getElementById('car-reg-tipo') || {}).value || 'analise'
    var regs = {}; (d.imoveis || []).forEach(function (x) { regs[x.cod + '|' + x.tipo] = 1 })
    var ja = {}; cods.forEach(function (c) { if (regs[c + '|' + ((reg.fixos[c] || {}).tipo || tipo)]) ja[c] = 1 })
    var aqui = cods.filter(function (c) { return ja[c] }), outros = reg.outros ? cods.filter(function (c) { return !ja[c] && reg.outros[c] }) : []
    var novos = cods.length - aqui.length
    var h = ''
    if (cods.length) {
      h += '<p><b>' + plural(cods.length, 'código encontrado', 'códigos encontrados') + '</b>: ' + plural(novos, 'entra', 'entram') + ' agora'
        + (aqui.length ? ', ' + plural(aqui.length, 'já está', 'já estão') + ' nesta entrega (ignorado' + (aqui.length > 1 ? 's' : '') + ')' : '') + '.</p>'
      if (outros.length) h += '<p class="pr-mz-aviso">' + ic('alerta') + '<span>' + plural(outros.length, 'código já aparece', 'códigos já aparecem') + ' em outra entrega: se a outra foi aprovada antes, não ' + (outros.length > 1 ? 'somam' : 'soma') + ' de novo aqui. ' + outros.slice(0, 5).map(function (c) { return '<span class="mono">' + esc(c) + '</span>' }).join(', ') + (outros.length > 5 ? '…' : '') + '</span></p>'
      if (reg.outros === null) h += '<p class="pr-car-nota">Conferindo se algum código já está em outra entrega…</p>'
    } else h += '<p class="pr-car-nota">Nenhum código do CAR ainda.</p>'
    out.innerHTML = h
    var mot = document.getElementById('car-reg-mot'), nMot = mot ? mot.value.trim().length : 0, faltaMot = mot && nMot < 10
    var mn = document.getElementById('car-reg-mot-n')
    if (mn) mn.textContent = !faltaMot ? '' : nMot ? 'Faltam ' + plural(10 - nMot, 'letra', 'letras') + ' no motivo.' : 'Escreva o motivo para poder registrar.'
    if (novos && faltaMot) out.insertAdjacentHTML('beforeend', '<p class="pr-mz-aviso">' + ic('alerta') + '<span>Para registrar, falta o motivo (10 letras ou mais), logo abaixo.</span></p>')
    if (ok) {
      ok.disabled = !novos || faltaMot || novos > 2000
      ok.innerHTML = ic('check') + 'Registrar ' + (novos ? plural(novos, 'imóvel', 'imóveis') : '')
      ok.title = !novos ? 'Nenhum código novo para registrar.' : faltaMot ? 'Falta o motivo (10 letras ou mais).' : novos > 2000 ? 'No máximo 2.000 imóveis por vez.' : ''
    }
  }

  async function lerArquivos(inp) {
    var fs = [].slice.call(inp.files || []); inp.value = ''
    for (var i = 0; i < fs.length; i++) {
      status('Lendo ' + fs[i].name + '…')
      try { juntarCodigos(extrair(await textoDe(new Uint8Array(await fs[i].arrayBuffer()), fs[i].name)), fs[i].name) }
      catch (err) { status('Não foi possível ler ' + fs[i].name + ': ' + erroTxt(err)) }
    }
  }

  async function lerEntrega() {
    if (!reg) return
    status('Buscando os arquivos da entrega…')
    try {
      var res = await lerArquivosEntrega(reg.e, function (nm, i, t) { status('Lendo ' + nm + ' (' + i + ' de ' + t + ')…') })
      varr[reg.e] = res
      if (res.codigos.length) { juntarCodigos(res.codigos, plural(res.arquivos.length, 'arquivo da entrega', 'arquivos da entrega')); motivoDaEntrega(); previa() }
      status(res.codigos.length ? 'Leitura terminada: confira a lista antes de registrar.' : semCodigosTxt(res))
    } catch (err) { status(erroTxt(err)) }
  }

  // Por que nenhum código saiu: arquivo que não abriu, PDF digitalizado (imagem), código cortado ou ausente.
  function semCodigosTxt(res) {
    var a = res.arquivos || []
    if (!a.length) return 'A entrega não tem arquivos.'
    var partes = []
    a.forEach(function (x) {
      if (x.erro) partes.push(x.nome + ': ' + x.erro + '.')
      else if (x.paginas && x.semTexto >= x.paginas) partes.push(x.nome + ': é imagem (digitalizado), sem texto para ler.')
      else partes.push(x.nome + (x.paginas ? ' (' + plural(x.paginas, 'página', 'páginas') + (x.semTexto ? ', ' + n(x.semTexto) + ' só com imagem' : '') + ')' : '') + ': nenhum código do CAR inteiro.')
    })
    return 'Nenhum código do CAR (AC-0000000-…, 32 letras e números) nos arquivos. ' + partes.join(' ')
      + (res.parciais ? ' Há ' + plural(res.parciais, 'código incompleto', 'códigos incompletos') + ' (o arquivo cita só o começo do código).' : '')
      + ' Se a lista está numa imagem, num mapa ou só com o final do código, peça a planilha ao consultor ou cole os códigos completos.'
  }

  async function trazer(entregaAnt) {
    status('Buscando a lista da entrega anterior…')
    var r = await db.rpc('fn_car_entrega_imoveis', { p_entrega: entregaAnt })
    if (r.error) { status(erroTxt(r.error)); return }
    var l = (r.data && r.data.imoveis) || []
    l.forEach(function (x) { reg.fixos[x.cod] = { tipo: x.tipo, resultado: x.resultado } })
    juntarCodigos(l.map(function (x) { return x.cod }), 'entrega anterior (trabalho e resultado de cada imóvel mantidos)')
  }

  async function registrar() {
    if (!reg) return
    var cods = codigosDaJanela(), tipo = document.getElementById('car-reg-tipo').value, res = document.getElementById('car-reg-res').value
    var mot = document.getElementById('car-reg-mot')
    var itens = cods.map(function (c) { var f = reg.fixos[c]; return { cod_imovel: c, tipo: f ? f.tipo : tipo, resultado: f ? f.resultado : (tipo === 'analise' ? res : null) } })
    var b = document.getElementById('car-reg-ok'); b.disabled = true; b.textContent = 'Registrando…'
    var r = await db.rpc('fn_car_analises_registrar', { p_entrega: reg.e, p_itens: itens, p_motivo: mot ? mot.value.trim() : null })
    if (r.error) { toast(erroTxt(r.error), 'error', 9000); previa(); return }
    var x = r.data || {}
    toast(plural(x.registrados, 'imóvel registrado', 'imóveis registrados') + (x.ja_existiam ? '; ' + n(x.ja_existiam) + ' já estava(m) na lista' : '') + '. A Matriz foi recalculada.', 'success', 7000)
    viz[reg.e] = null
    prFechar('modal-car')
    await recarregar(reg.e)
  }

  // ── retirar ──────────────────────────────────────────────────────────────────
  function retirarAbrir(e, id) {
    var x = ((dados[e] || {}).imoveis || []).find(function (y) { return y.id === id }); if (!x) return
    janela('modal-car-ret', ic('x') + 'Retirar imóvel da lista',
      '<p>Retirar <span class="mono">' + esc(x.cod) + '</span> desta entrega. Nada é apagado: a retirada fica registrada com o seu nome e o motivo, e a Matriz é recalculada.</p>'
      + '<label class="form-label" for="car-ret-mot">Motivo <span class="obrig">*</span></label><textarea class="form-control" id="car-ret-mot" rows="3" maxlength="300" placeholder="Ex.: código digitado errado no relatório"></textarea>',
      '<button type="button" class="btn btn-secondary" onclick="prFechar(\'modal-car-ret\')">Cancelar</button>'
      + '<button type="button" class="btn btn-primary" onclick="CarEnt.retirar(\'' + e + '\',\'' + esc(id) + '\')">' + ic('check') + 'Retirar</button>', 480)
  }
  async function retirar(e, id) {
    var m = document.getElementById('car-ret-mot').value.trim()
    if (m.length < 10) { toast('Explique o motivo (10 letras ou mais).', 'warning'); return }
    var r = await db.rpc('fn_car_analises_desativar', { p_id: id, p_motivo: m })
    if (r.error) { toast(erroTxt(r.error), 'error', 8000); return }
    toast('Imóvel retirado da lista. A Matriz foi recalculada.', 'success')
    viz[e] = null
    prFechar('modal-car-ret')
    await recarregar(e)
  }

  // ── sobreposição: desenho dos imóveis no SICAR ───────────────────────────────
  async function sicarPorCodigos(cods, aoAvancar) {
    var out = {}, lotes = []
    for (var i = 0; i < cods.length; i += 40) lotes.push(cods.slice(i, i + 40))
    var feitos = 0
    async function um(l) {
      var url = SICAR + '?service=WFS&version=2.0.0&request=GetFeature&typeNames=sicar:sicar_imoveis_ac&outputFormat=application/json&count=100&startIndex=0&CQL_FILTER='
        + encodeURIComponent('cod_imovel IN (' + l.map(function (c) { return "'" + c + "'" }).join(',') + ')')
      var r = await fetch(url, { signal: AbortSignal.timeout(90000) }), t = await r.text()
      if (!r.ok || t.trim().charAt(0) === '<') throw new Error('o SICAR não respondeu como esperado (HTTP ' + r.status + ')')
      ;(JSON.parse(t).features || []).forEach(function (f) { var c = f.properties && f.properties.cod_imovel; if (c && f.geometry) out[String(c).toUpperCase()] = f })
      feitos++; if (aoAvancar) aoAvancar(feitos, lotes.length)
    }
    for (var k = 0; k < lotes.length; k += 3) await Promise.all(lotes.slice(k, k + 3).map(um))
    return out
  }

  function cruza(a, b) { return a && b && a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3] }

  async function sobreposicao(e) {
    var b = blocos[e]; if (!b) return
    b.sobArgs = null
    function mostrar(h) { b.sob = h; var s = document.getElementById('pr-car-sob-' + e); if (s) { s.hidden = false; s.innerHTML = h } }
    mostrar('<p class="pr-car-nota"><span class="pr-spin pr-spin-p"></span> Carregando a ferramenta de desenho…</p>')
    var T
    try { T = await dimaLib('turf'); viz[e] = null } catch (err) { mostrar('<p class="pr-mz-aviso er">' + ic('alerta') + '<span>' + esc(erroTxt(err)) + '</span></p>'); return }
    try {
      var l = await vizinhos(e), geo = {}, caixa = {}, area = {}
      l.forEach(function (x) { if (x.bbox) { caixa[x.cod] = x.bbox.map(Number); area[x.cod] = x.area_ha } })
      // 1) desenho de quem ainda não tem retângulo guardado (na 1ª vez, todos) + os desta entrega
      var buscar = l.filter(function (x) { return x.deste || x.encontrado == null }).map(function (x) { return x.cod })
      mostrar('<p class="pr-car-nota"><span class="pr-spin pr-spin-p"></span> Buscando ' + plural(buscar.length, 'desenho', 'desenhos') + ' no SICAR…</p>')
      var g1 = await sicarPorCodigos(buscar, function (f, t) { mostrar('<p class="pr-car-nota"><span class="pr-spin pr-spin-p"></span> Buscando os desenhos no SICAR… ' + f + ' de ' + t + '</p>') })
      Object.assign(geo, g1)
      var grava = buscar.map(function (c) {
        var f = g1[c]; if (!f) return { cod: c, encontrado: false }
        var bb = T.bbox(f); caixa[c] = bb; area[c] = Math.round(T.area(f) / 100) / 100
        return { cod: c, encontrado: true, bbox: bb, area_ha: area[c] }
      })
      if (grava.length) await db.rpc('fn_car_contornos_gravar', { p_itens: grava })
      // 2) vizinhos: retângulos que se cruzam com os desta entrega
      var deste = l.filter(function (x) { return x.deste }).map(function (x) { return x.cod }).filter(function (c) { return geo[c] })
      var semDesenho = l.filter(function (x) { return x.deste && !geo[x.cod] }).map(function (x) { return x.cod })
      var cand = {}, pares = []
      deste.forEach(function (a) {
        Object.keys(caixa).forEach(function (c) { if (c !== a && cruza(caixa[a], caixa[c])) { cand[c] = 1; pares.push([a, c]) } })
      })
      var falta = Object.keys(cand).filter(function (c) { return !geo[c] })
      if (falta.length) Object.assign(geo, await sicarPorCodigos(falta))
      // 3) quanto um cobre do outro (sobre o menor dos dois)
      var visto = {}, achados = []
      pares.forEach(function (pp) {
        var k = [pp[0], pp[1]].sort().join('|'); if (visto[k]) return; visto[k] = 1
        var fa = geo[pp[0]], fb = geo[pp[1]]; if (!fa || !fb) return
        var inter = null; try { inter = T.intersect(fa, fb) } catch (err) { }
        if (!inter) return
        var aa = T.area(fa), ab = T.area(fb), ai = T.area(inter), pct = ai / Math.max(1, Math.min(aa, ab)) * 100
        if (pct >= 30) achados.push({ a: pp[0], b: pp[1], pct: Math.round(pct * 10) / 10, ha: Math.round(aa / 100) / 100, hb: Math.round(ab / 100) / 100 })
      })
      achados.sort(function (x, y) { return y.pct - x.pct })
      b.sobArgs = [achados, semDesenho, l]
      mostrar(htmlSobreposicao(e, achados, semDesenho, l))
    } catch (err) {
      mostrar('<p class="pr-mz-aviso er">' + ic('alerta') + '<span>Não foi possível conferir: ' + esc(erroTxt(err)) + '. Tente de novo em alguns minutos.</span></p>')
    }
  }

  function htmlSobreposicao(e, achados, semDesenho, l) {
    var d = dados[e], p = d.pode || {}, decid = {}
    ;(d.equivalencias || []).forEach(function (q) { decid[q.cod_a + '|' + q.cod_b] = q })
    var deste = {}; l.forEach(function (x) { if (x.deste) deste[x.cod] = 1 })
    var abertos = achados.filter(function (x) { return !decid[[x.a, x.b].sort().join('|')] })
    var h = '<h4>Sobreposição com outros cadastros do CAR</h4>'
    if (!abertos.length) h += '<p class="pr-mz-aviso ok">' + ic('check') + '<span>Nenhum imóvel desta lista cobre 30% ou mais de outro cadastro registrado no projeto' + (achados.length ? ' sem decisão' : '') + '.</span></p>'
    else {
      h += '<p class="pr-car-nota">Dois códigos podem ser o mesmo terreno (cadastro refeito ou duplicado). Decida cada par: "mesmo imóvel" conta uma vez só.'
        + (p.decidir ? '' : ' Quem decide: a coordenação ou quem confere a Matriz.') + '</p>'
      h += abertos.map(function (x) {
        var forte = x.pct >= 80
        return '<div class="pr-car-par"><span class="pr-pill ' + (forte ? 'pr-p-al' : 'pr-p-ne') + '">' + String(x.pct).replace('.', ',') + '% ' + (forte ? 'provável mesmo imóvel' : 'sobreposição parcial') + '</span>'
          + '<span><span class="mono">' + esc(x.a) + '</span> <small>' + ha(x.ha) + '</small></span>'
          + '<span><span class="mono">' + esc(x.b) + '</span> <small>' + ha(x.hb) + (deste[x.b] ? ' · também nesta entrega' : ' · em outra entrega') + '</small></span>'
          + (p.decidir ? '<span class="pr-car-par-ac"><button type="button" class="pr-btn peq" onclick="CarEnt.decidirAbrir(\'' + e + '\',\'' + x.a + '\',\'' + x.b + '\',' + x.pct + ',' + x.ha + ',' + x.hb + ')">Decidir</button></span>' : '')
          + '</div>'
      }).join('')
    }
    if (semDesenho.length) h += '<p class="pr-mz-aviso">' + ic('alerta') + '<span>' + plural(semDesenho.length, 'código desta lista não foi achado', 'códigos desta lista não foram achados') + ' no SICAR (cadastro cancelado, refeito ou digitado errado): '
      + semDesenho.slice(0, 6).map(function (c) { return '<span class="mono">' + esc(c) + '</span>' }).join(', ') + (semDesenho.length > 6 ? '…' : '') + '</span></p>'
    return h
  }

  function decidirAbrir(e, a, b, pct, ha1, ha2) {
    var sug = pct != null ? 'Desenhos ' + String(pct).replace('.', ',') + '% sobrepostos no SICAR (' + ha(ha1) + ' e ' + ha(ha2) + ').' : ''
    janela('modal-car-dec', ic('busca') + 'Mesmo imóvel ou imóveis diferentes?',
      '<p><span class="mono">' + esc(a) + '</span><br><span class="mono">' + esc(b) + '</span></p>'
      + '<p class="pr-car-nota">"Mesmo imóvel": os dois códigos contam uma vez no indicador, na entrega aprovada primeiro. "Imóveis diferentes": contam os dois. A decisão vale para todo o projeto e pode ser revista depois.</p>'
      + '<label class="form-label" for="car-dec-mot">Motivo <span class="obrig">*</span></label><textarea class="form-control" id="car-dec-mot" rows="3" maxlength="300">' + esc(sug) + '</textarea>',
      '<button type="button" class="btn btn-secondary" onclick="prFechar(\'modal-car-dec\')">Cancelar</button>'
      + '<button type="button" class="btn btn-secondary" onclick="CarEnt.decidir(\'' + e + '\',\'' + a + '\',\'' + b + '\',\'distintos\',' + (pct == null ? 'null' : pct) + ',' + (ha1 == null ? 'null' : ha1) + ',' + (ha2 == null ? 'null' : ha2) + ')">Imóveis diferentes</button>'
      + '<button type="button" class="btn btn-primary" onclick="CarEnt.decidir(\'' + e + '\',\'' + a + '\',\'' + b + '\',\'mesmo_imovel\',' + (pct == null ? 'null' : pct) + ',' + (ha1 == null ? 'null' : ha1) + ',' + (ha2 == null ? 'null' : ha2) + ')">Mesmo imóvel</button>', 560)
  }
  async function decidir(e, a, b, dec, pct, ha1, ha2) {
    var m = document.getElementById('car-dec-mot').value.trim()
    if (m.length < 10) { toast('Explique a decisão (10 letras ou mais).', 'warning'); return }
    var r = await db.rpc('fn_car_equivalencia_decidir', { p_cod1: a, p_cod2: b, p_decisao: dec, p_motivo: m, p_sobreposicao: pct, p_area1: ha1, p_area2: ha2 })
    if (r.error) { toast(erroTxt(r.error), 'error', 8000); return }
    toast(dec === 'mesmo_imovel' ? 'Registrado como mesmo imóvel: conta uma vez. A Matriz foi recalculada.' : 'Registrado como imóveis diferentes.', 'success', 7000)
    prFechar('modal-car-dec')
    await recarregar(e)
  }

  return {
    bloco: bloco, extrair: extrair, textoDosItens: textoDosItens, parciais: parciais, registrarAbrir: registrarAbrir, previa: previa, motivoEditado: motivoEditado, lerArquivos: lerArquivos, lerEntrega: lerEntrega,
    trazer: trazer, registrar: registrar, retirarAbrir: retirarAbrir, retirar: retirar, sobreposicao: sobreposicao,
    decidirAbrir: decidirAbrir, decidir: decidir,
    filtrar: function (e, f) { (vis[e] = vis[e] || {}).filtro = f; vis[e].todos = false; desenhar(e) },
    buscar: function (e, t) { (vis[e] = vis[e] || {}).busca = t; desenhar(e); var i = blocos[e] && blocos[e].el.querySelector('.pr-car-busca'); if (i) { i.focus(); i.setSelectionRange(t.length, t.length) } },
    mostrarTodos: function (e) { (vis[e] = vis[e] || {}).todos = true; desenhar(e) },
  }
})()
