// Contribuição à Matriz de Resultados nos produtos (pedido do dono, 29/11/2026 — opções B e C)
// Lista de indicadores = fn_matriz_indicadores_contrato: os da ATIVIDADE do contrato primeiro (atividade_matriz), com meta,
// confirmado, aguardando confirmação e quanto falta. Indicador fora da atividade só com justificativa (20 letras ou mais);
// o banco confere de novo (trg_pmc_atividade, MATRIZ_FORA_ATIVIDADE). Os avisos sobre o valor não bloqueiam.
// Usado no registro da entrega e no editor do super_admin (js/produtos.js) e na conferência (js/produtos-conferencia.js).
var MatrizEnt = (function () {
  var JUST_MIN = 20
  var cache = {}

  function num(v) { return Number(v || 0) }
  function fmt(v) { return num(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) }
  function un(i) { return i.unidade ? ' ' + i.unidade : '' }
  function sem(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() }
  function ic(n) { return window.prIc ? prIc(n, 'p') : '' }

  function carregar(contratoId) {
    var k = contratoId || '_'
    if (!cache[k]) cache[k] = db.rpc('fn_matriz_indicadores_contrato', { p_contrato: contratoId || null }).then(function (r) {
      if (r.error) { delete cache[k]; throw r.error }
      var d = r.data || {}
      return { atividade: d.atividade || null, indicadores: d.indicadores || [] }
    })
    return cache[k]
  }

  function rotulo(i) { return 'R' + i.resultado + ' · ' + i.codigo + ' · ' + (i.indicador || '') + (i.unidade ? ' (' + i.unidade + ')' : '') }
  function curto(t, m) { t = String(t || ''); return t.length > m ? t.slice(0, m - 1) + '…' : t }
  // indicador calculado (calculo = 'car_imoveis_unicos'): o valor sai da lista de imóveis do CAR da entrega
  // (js/produtos-car.js), nunca é escolhido nem digitado aqui — o banco recusa (MATRIZ_CALCULADO)
  function manuais(d) { return d.indicadores.filter(function (i) { return !i.calculo }) }
  function calculados(d) { return d.indicadores.filter(function (i) { return i.calculo && i.da_atividade }) }
  function daAtividade(d) { return manuais(d).filter(function (i) { return i.da_atividade }) }
  function porId(d, id) { return d.indicadores.find(function (i) { return i.id === id }) || null }

  // todos=false: só os da atividade + "Outro indicador…"; todos=true: os dois grupos
  function opcoes(d, todos, sel) {
    var da = daAtividade(d), fora = manuais(d).filter(function (i) { return !i.da_atividade })
    var op = function (i) { return '<option value="' + esc(i.id) + '"' + (i.id === sel ? ' selected' : '') + ' title="' + esc(rotulo(i)) + '">' + esc(curto(rotulo(i), 110)) + '</option>' }
    var h = '<option value="">Selecione o indicador…</option>'
    if (!todos && da.length) return h + da.map(op).join('') + (fora.length ? '<option value="__outros">Outro indicador, fora da atividade…</option>' : '')
    if (da.length) h += '<optgroup label="Da atividade ' + esc(d.atividade ? d.atividade.codigo : '') + '">' + da.map(op).join('') + '</optgroup>'
    return h + '<optgroup label="Fora da atividade (exige justificativa)">' + fora.map(op).join('') + '</optgroup>'
  }

  function situacao(i) {
    if (i.meta == null) return 'Indicador qualitativo (sem meta numérica).'
    return 'Meta ' + fmt(i.meta) + un(i) + ' · confirmado ' + fmt(i.confirmado)
      + (num(i.pendente) ? ' · aguardando confirmação ' + fmt(i.pendente) : '') + ' · falta ' + fmt(i.falta) + '.'
  }

  // C: avisos sobre o valor (não bloqueiam; o valor zero ou vazio é conferido em coletar)
  function avisos(i, valorTxt, ctx) {
    var a = [], v = valorTxt === '' || valorTxt == null ? null : Number(valorTxt)
    if (v !== null && v > 0 && i.meta != null && num(i.meta) > 0 && v > num(i.falta)) {
      var depois = num(i.confirmado) + num(i.pendente) + v
      a.push({ n: 'al', msg: 'Com este valor o indicador chega a ' + Math.round(depois / num(i.meta) * 100) + '% da meta (' + fmt(depois) + ' de ' + fmt(i.meta) + un(i) + '). Confira o número antes de enviar.' })
    }
    if (v !== null && v > 100 && /%|porcent|percent/.test(sem(i.unidade))) a.push({ n: 'al', msg: 'O indicador é em porcentagem: o valor costuma ficar entre 0 e 100.' })
    var pessoas = /pessoa|participante|membro|produtor|famil|beneficiari/.test(sem(i.unidade))
    if (pessoas && ctx && ctx.temLista === false) a.push({ n: 'al', msg: 'Indicador de pessoas: anexe a lista de presença (ou o relatório com a contagem). A conferência vai precisar da contagem por sexo' + (i.ods18 ? ' e por cor ou raça.' : '.') })
    else if (pessoas && i.ods18) a.push({ n: 'in', msg: 'Indicador ligado ao ODS 18: a lista de presença precisa trazer sexo e cor ou raça de cada pessoa.' })
    return a
  }

  // ── linhas (registro da entrega e editor) ─────────────────────────────────
  function estado(el) { var c = el.closest('[data-mz]'); return c && c.__mz }

  async function montar(cont, contratoId, opts) {
    opts = opts || {}
    cont.setAttribute('data-mz', '1')
    cont.innerHTML = '<p class="pr-mz-cab"><span class="pr-spin pr-spin-p"></span> Carregando os indicadores da atividade…</p>'
    var d
    try { d = await carregar(contratoId) } catch (e) {
      cont.innerHTML = '<p class="pr-mz-aviso er">' + ic('alerta') + '<span>Não foi possível carregar os indicadores da Matriz. Feche e abra a janela de novo.</span></p>'
      return
    }
    cont.__mz = { d: d, ctx: opts.ctx || null, opts: opts }
    var da = daAtividade(d), a = d.atividade
    var cab = a
      ? (da.length
        ? 'Indicadores da atividade <b>' + esc(a.codigo) + '</b>' + (a.nome ? ' — ' + esc(a.nome) : '') + ' (' + da.length + ').'
        : 'A atividade <b>' + esc(a.codigo) + '</b> não está ligada a ' + (calculados(d).length ? 'outro indicador da Matriz' : 'nenhum indicador da Matriz') + '. Só vincule se o produto contribuir mesmo para um indicador, com justificativa.')
      : 'O contrato não tem atividade: qualquer indicador precisa de justificativa.'
    var calc = calculados(d)
    if (calc.length) cab += '<br>' + calc.map(function (i) { return '“' + esc(curto(i.indicador, 80)) + '” não se informa aqui: é calculado pela lista de imóveis do CAR, que quem avalia a entrega registra.' }).join('<br>')
    cont.innerHTML = '<p class="pr-mz-cab">' + cab + '</p><div class="pr-mz-lista" id="' + esc(opts.listaId || '') + '"></div>'
      + (opts.semAdicionar ? '' : '<button type="button" class="btn btn-sm btn-secondary" onclick="MatrizEnt.adicionar(this.closest(\'[data-mz]\'))">' + ic('mais') + 'Vincular indicador</button>')
    if (!cont.querySelector('.pr-mz-lista').id) cont.querySelector('.pr-mz-lista').removeAttribute('id')
    for (var k = 0; k < (opts.linhas || 0); k++) adicionar(cont)
  }

  function adicionar(cont) {
    var st = cont && cont.__mz
    if (!st) { toast('Os indicadores ainda estão carregando. Aguarde um instante.', 'info'); return }
    var todos = !daAtividade(st.d).length
    var div = document.createElement('div')
    div.className = 'pr-mz-linha'
    div.setAttribute('data-todos', todos ? '1' : '0')
    div.innerHTML = '<div class="pr-mz-campos">'
      + '<select class="form-control pr-mz-ind" aria-label="Indicador da Matriz" onchange="MatrizEnt.escolheu(this)">' + opcoes(st.d, todos, '') + '</select>'
      + '<input class="form-control pr-mz-val" type="number" min="0" step="0.01" placeholder="Valor" aria-label="Valor" oninput="MatrizEnt.mudou(this)">'
      + (st.opts.semObs ? '' : '<input class="form-control pr-mz-obs" type="text" placeholder="Observação (opcional)" aria-label="Observação">')
      + (st.opts.semAdicionar ? '' : '<button type="button" class="pr-mz-tirar" title="Remover" aria-label="Remover indicador" onclick="MatrizEnt.tirar(this)">' + ic('x') + '</button>')
      + '</div><p class="pr-mz-sit"></p>'
      + '<label class="pr-mz-just" hidden><span>Este indicador não está ligado à atividade do contrato. Por que o produto contribui para ele? <small>(20 letras ou mais)</small></span>'
      + '<textarea class="form-control pr-mz-jus" rows="2" oninput="MatrizEnt.mudou(this)"></textarea></label>'
      + '<div class="pr-mz-avs"></div>'
    cont.querySelector('.pr-mz-lista').appendChild(div)
    div.querySelector('select').focus()
  }

  function escolheu(sel) {
    var st = estado(sel), linha = sel.closest('.pr-mz-linha')
    if (sel.value === '__outros') {
      linha.setAttribute('data-todos', '1')
      sel.innerHTML = opcoes(st.d, true, '')
      sel.focus()
    }
    desenharLinha(linha)
  }

  function desenharLinha(linha) {
    var st = estado(linha), sel = linha.querySelector('.pr-mz-ind'), i = porId(st.d, sel.value)
    var sit = linha.querySelector('.pr-mz-sit'), just = linha.querySelector('.pr-mz-just'), avs = linha.querySelector('.pr-mz-avs')
    if (!i) { sit.textContent = ''; just.hidden = true; avs.innerHTML = ''; return }
    sit.textContent = situacao(i)
    just.hidden = !!i.da_atividade
    var ctx = st.ctx ? st.ctx() : null
    avs.innerHTML = avisos(i, linha.querySelector('.pr-mz-val').value, ctx).map(function (a) {
      return '<p class="pr-mz-aviso ' + a.n + '">' + ic(a.n === 'in' ? 'info' : 'alerta') + '<span>' + esc(a.msg) + '</span></p>'
    }).join('')
  }

  function mudou(el) { desenharLinha(el.closest('.pr-mz-linha')) }
  function tirar(btn) { btn.closest('.pr-mz-linha').remove() }
  function atualizar(cont) {
    var cs = cont ? [cont] : [].slice.call(document.querySelectorAll('[data-mz]'))
    cs.forEach(function (c) { [].slice.call(c.querySelectorAll('.pr-mz-linha')).forEach(desenharLinha) })
  }

  // {itens:[{matriz_item_id, valor, unidade, observacao, justificativa_fora, produto_titulo}], erro}
  function coletar(cont) {
    var st = cont && cont.__mz, itens = [], erro = null, vistos = {}
    if (!st) return { itens: itens, erro: null }
    ;[].slice.call(cont.querySelectorAll('.pr-mz-linha')).forEach(function (l) {
      var id = l.querySelector('.pr-mz-ind').value, vtxt = l.querySelector('.pr-mz-val').value
      if ((!id || id === '__outros') && vtxt === '') return
      var i = porId(st.d, id)
      if (!i) { erro = erro || 'Escolha o indicador da Matriz em cada linha (ou tire a linha).'; return }
      var v = Number(vtxt)
      if (vtxt === '' || !(v > 0)) { erro = erro || 'Informe um valor maior que zero para "' + curto(i.indicador, 60) + '".'; return }
      if (vistos[id]) { erro = erro || 'O indicador "' + curto(i.indicador, 60) + '" aparece duas vezes.'; return }
      vistos[id] = 1
      var jus = String((l.querySelector('.pr-mz-jus') || {}).value || '').trim()
      if (!i.da_atividade && jus.length < JUST_MIN) { erro = erro || 'Explique por que o produto contribui para "' + curto(i.indicador, 60) + '", que não está ligado à atividade do contrato (20 letras ou mais).'; return }
      var obs = l.querySelector('.pr-mz-obs')
      itens.push({ matriz_item_id: id, valor: v, unidade: i.unidade || '', produto_titulo: i.produto_titulo || null,
        observacao: obs && obs.value.trim() || null, justificativa_fora: i.da_atividade ? null : jus, fora: !i.da_atividade })
    })
    return { itens: itens, erro: erro }
  }

  // ── D: o que a leitura da entrega (aderencia-produto) achou nos arquivos sobre o valor declarado ──
  // c = item de entrega_pareceres.matriz.contribuicoes (ou .sugeridos, com sugerido=true)
  var VER_MZ = { comprova: ['ok', 'check', 'A leitura da entrega comprova o valor'], outro_valor: ['al', 'alerta', 'A leitura achou outro número nos arquivos'],
    nao_encontrado: ['al', 'alerta', 'A leitura não achou este número nos arquivos'], humano: ['in', 'info', 'A leitura não conseguiu conferir'] }
  function htmlTrechoMz(c) {
    if (!c || !c.trecho) return ''
    var conf = c.trecho_conferido
    return '<span class="pr-mz-evid">“' + esc(c.trecho) + '” — ' + esc(c.arquivo || '') + (c.pagina ? ', p. ' + c.pagina : '')
      + (conf === 'visual' ? ' (leitura da imagem, não conferido)' : conf ? ' (trecho conferido no arquivo)' : ' (trecho não localizado)') + '</span>'
  }
  function htmlEvidencia(c, sugerido) {
    if (!c) return ''
    if (sugerido) return '<p class="pr-mz-aviso in">' + ic('info') + '<span>A leitura da entrega sugeriu este indicador'
      + (c.valor != null ? ' com ' + fmt(c.valor) : '') + (c.motivo ? ': ' + esc(c.motivo) : '.') + ' ' + htmlTrechoMz(c) + '</span></p>'
    var v = VER_MZ[c.veredito] || VER_MZ.humano, txt = v[2]
    if (c.veredito === 'outro_valor' && c.valor_comprovado != null) txt += ': ' + fmt(c.valor_comprovado) + ' (informado ' + fmt(c.valor_declarado) + ')'
    else if (c.veredito === 'comprova' && c.valor_comprovado != null) txt += ' (' + fmt(c.valor_comprovado) + ')'
    return '<p class="pr-mz-aviso ' + v[0] + '">' + ic(v[1]) + '<span>' + esc(txt) + (c.motivo ? '. ' + esc(c.motivo) : '') + ' ' + htmlTrechoMz(c) + '</span></p>'
  }

  return { carregar: carregar, opcoes: opcoes, calculados: calculados, rotulo: rotulo, situacao: situacao, avisos: avisos, porId: porId, daAtividade: daAtividade,
    htmlEvidencia: htmlEvidencia,
    montar: montar, adicionar: adicionar, escolheu: escolheu, mudou: mudou, tirar: tirar, atualizar: atualizar, coletar: coletar,
    JUST_MIN: JUST_MIN, limpar: function () { cache = {} } }
})()
