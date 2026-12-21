// ════════════════════════════════════════════════════════════════════════════
// Produtos Entregues — leitura da entrega contra o contrato e o TDR (Aderencia)
// Migração 20261201_produto_aderencia · Edge Function aderencia-produto · ROPA TRAT-014.
//
// 1. Ficha do produto (o que deve conter): linha no topo da janela do produto + janela #modal-ficha.
//    A IA propõe a partir do TDR e do contrato; quem avalia o contrato revisa e confirma.
// 2. Triagem no envio: cada arquivo anexado é lido AQUI, no navegador (pdf.js / JSZip), e ganha
//    avisos (produto errado, protocolo de e-mail, sem assinatura, escaneado, repetido, anexo
//    faltando). Bloqueia só arquivo vazio, ilegível ou repetido; o resto pede justificativa.
// 3. Parecer de aderência: quadro na avaliação (item a item, com trecho e página), concordância
//    de quem avalia e "Usar no despacho de devolução". O fornecedor não vê o parecer.
// Regras de permissão e gravação: banco (fn_aderencia_permissoes, fn_ficha_*, fn_triagem_*, fn_parecer_*).
// Impressão digital (SHA-256 + MinHash) e sinais: js/impressao-texto.js (igual ao servidor).
// Carregar DEPOIS de impressao-texto.js e ANTES de produtos.js.
// ════════════════════════════════════════════════════════════════════════════
var Aderencia = (function () {
  'use strict'
  var NIVEL = { bloqueio: ['Não pode enviar', 'er', 'x'], forte: ['Atenção', 'er', 'alerta'], aviso: ['Aviso', 'al', 'alerta'], info: ['Para saber', 'in', 'info'] }
  var TIPO_ITEM = { conteudo: 'Conteúdo', formato: 'Formato', anexo: 'Anexo', assinatura: 'Assinatura', objeto: 'Objeto', prazo: 'Prazo', outro: 'Outro' }
  var ANEXOS = [['planilha', 'Planilha'], ['mapa', 'Mapa'], ['fotos', 'Fotos'], ['lista_presenca', 'Lista de presença'], ['outro', 'Outro anexo']]
  var ANEXO_NOME = {}; ANEXOS.forEach(function (a) { ANEXO_NOME[a[0]] = a[1] })
  var FORMATOS = ['pdf', 'docx', 'xlsx', 'csv', 'kml', 'kmz', 'shp', 'zip', 'jpg', 'png']
  var VER = { atende: ['Atende', 'pr-p-ok', 'check'], parcial: ['Atende em parte', 'pr-p-al', 'parcial'], nao_atende: ['Não atende', 'pr-p-er', 'x'],
    nao_encontrado: ['Não encontrado', 'pr-p-er', 'busca'], humano: ['Precisa de uma pessoa', 'pr-p-in', 'pessoas'] }
  // Reentrega: cada ponto da devolução anterior conferido no arquivo novo (entrega_pareceres.devolucao)
  var DEV = { corrigido: ['Corrigido', 'pr-p-ok', 'check'], parcial: ['Corrigido em parte', 'pr-p-al', 'parcial'], nao_corrigido: ['Não corrigido', 'pr-p-er', 'x'],
    humano: ['Precisa de uma pessoa', 'pr-p-in', 'pessoas'] }
  var JUS = { sim: ['Confere', 'pr-p-ok', 'check'], em_parte: ['Confere em parte', 'pr-p-al', 'parcial'], nao: ['Não confere', 'pr-p-er', 'x'],
    nao_verificavel: ['Não dá para conferir nos arquivos', 'pr-p-ne', 'busca'] }
  var OBJ = { dentro: ['Corresponde a este produto', 'ok'], fora: ['Não parece ser este produto', 'er'], duvida: ['Dúvida se é este produto', 'al'] }
  var NAO_PRINCIPAL = ['Nota Fiscal', 'Comprovante de Pagamento', 'Contrato / Aditivo', 'Planilha de Geolocalização']
  var ORIGEM = { ia: 'proposta da IA (TDR e contrato)', modelo_tdr: 'quadro de produtos do TDR', manual: 'feita à mão', calibracao: 'proposta da IA (teste com o histórico)' }

  var cache = {}
  var reg = { produto: null, ficha: null, aoMudar: null, pend: 0, just: '' }
  var fx = null      // janela da ficha
  var par = null     // quadro do parecer
  var parTimer = null // leitura automática na fila: a tela se atualiza sozinha até ela terminar

  function erroTxt(e) { return String((e && (e.message || e.erro)) || e || 'Erro.').replace(/^[A-Z_]+:\s*/, '') }
  function ic(n) { return prIc(n, 'p') }

  async function chamar(corpo) {
    var s = (await db.auth.getSession()).data.session
    var r = await fetch(SUPABASE_URL + '/functions/v1/aderencia-produto', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (s && s.access_token || ''), 'apikey': SUPABASE_ANON_KEY },
      body: JSON.stringify(corpo) })
    return r.json().catch(function () { return { ok: false, erro: 'Resposta inválida do servidor (' + r.status + ').' } })
  }
  // "Montar com a IA" e "Ler a entrega" viram tarefa na fila (a Edge Function só tem 150 s para responder):
  // a função devolve tarefa_id e a tela acompanha até terminar (no máximo 6 minutos)
  async function resultadoDe(r) {
    if (!r || !r.ok || !r.tarefa_id) return r || { ok: false, erro: 'Sem resposta do servidor.' }
    var ini = Date.now()
    while (Date.now() - ini < 360000) {
      await new Promise(function (ok) { setTimeout(ok, 4000) })
      var t = await db.rpc('fn_aderencia_tarefa', { p_id: r.tarefa_id })
      var d = t && t.data
      if (d && (d.situacao === 'feito' || d.situacao === 'erro')) return Object.assign({ ok: d.situacao === 'feito' }, d.resultado || {})
    }
    return { ok: false, erro: 'A leitura está demorando mais que o normal. Feche a janela e volte em alguns minutos.' }
  }
  async function carregarFicha(produtoId, forcar) {
    if (!forcar && cache[produtoId]) return cache[produtoId]
    var r = await db.rpc('fn_ficha_produto', { p_produto: produtoId })
    if (r.error) throw r.error
    if (!r.data) throw new Error('Ficha indisponível.')
    cache[produtoId] = r.data
    return r.data
  }

  // ── 1. Ficha: linha na janela do produto ───────────────────────────────────
  async function blocoFicha(el, produtoId) {
    if (!el) return null
    el.className = 'pr-ad-fl'
    el.innerHTML = '<span class="pr-spin pr-spin-p"></span><span class="pr-ad-fl-t">Carregando a ficha do produto…</span>'
    var d
    try { d = await carregarFicha(produtoId, true) } catch (e) { el.hidden = true; return null }
    var p = d.permissoes || {}, v = d.vigente, pr = d.proposta, t, bt = ''
    if (v) t = '<span class="pr-pill pr-p-ok">' + ic('check') + 'Ficha confirmada</span><span class="pr-ad-fl-t">versão ' + v.versao + ' · ' + (v.itens || []).length + ' itens do que o produto deve conter</span>'
    else if (pr && p.editar_ficha) t = '<span class="pr-pill pr-p-al">' + ic('relogio') + 'Ficha a revisar</span><span class="pr-ad-fl-t">' + esc(ORIGEM[pr.origem] || 'rascunho') + ' aguardando sua confirmação</span>'
    else t = '<span class="pr-pill pr-p-ne">' + ic('lista') + 'Sem ficha</span><span class="pr-ad-fl-t">' + (p.editar_ficha ? 'monte a ficha para a leitura da entrega conferir o conteúdo pedido no TDR' : 'a leitura da entrega confere só o básico') + '</span>'
    if (v) bt = 'Ver ficha'
    else if (p.editar_ficha) bt = pr ? 'Revisar ficha' : 'Montar ficha'
    el.innerHTML = '<span class="pr-ad-fl-ic">' + ic('lista') + '</span>' + t
      + (bt ? '<button type="button" class="btn btn-sm btn-secondary" data-ad-ficha="' + esc(produtoId) + '">' + bt + '</button>' : '')
    var b = el.querySelector('[data-ad-ficha]'); if (b) b.addEventListener('click', function () { abrirFicha(produtoId) })
    el.hidden = false
    if (reg.produto && reg.produto.id === produtoId) { reg.ficha = v || null; if (reg.aoMudar) reg.aoMudar() }
    return d
  }

  // ── 1. Ficha: janela ───────────────────────────────────────────────────────
  async function abrirFicha(produtoId) {
    fx = { produtoId: produtoId, d: null, modo: 'ver', ed: null, carregandoIA: false }
    document.getElementById('fx-titulo').textContent = 'Ficha do produto'
    document.getElementById('fx-sub').textContent = ''
    document.getElementById('fx-body').innerHTML = '<div class="pr-ad-centro"><span class="pr-spin"></span></div>'
    document.getElementById('fx-footer').innerHTML = ''
    prAbrir('modal-ficha')
    await recarregarFicha()
  }
  async function recarregarFicha() {
    try { fx.d = await carregarFicha(fx.produtoId, true) } catch (e) { document.getElementById('fx-body').innerHTML = '<p class="pr-cf-aviso er">' + ic('alerta') + esc(erroTxt(e)) + '</p>'; return }
    var d = fx.d, p = d.permissoes || {}
    document.getElementById('fx-titulo').textContent = 'Ficha do Produto ' + (d.produto.numero || '')
    document.getElementById('fx-sub').textContent = (d.produto.descricao || '') + ' · Contrato ' + (d.produto.contrato_numero || '') + (d.produto.tdr_numero ? ' · TDR ' + d.produto.tdr_numero : '')
    // proposta sem ficha confirmada: abre direto para revisar
    if (!d.vigente && d.proposta && p.editar_ficha) editar(d.proposta)
    else { fx.modo = 'ver'; desenharFicha() }
    var linha = document.getElementById('pr-ad-ficha'); if (linha && produtoAtual && produtoAtual.id === fx.produtoId) blocoFicha(linha, fx.produtoId)
  }

  function htmlFonte(f) {
    if (!f || !f.trecho) return ''
    return '<small class="pr-ad-fonte">' + (f.doc === 'contrato' ? 'Contrato' : 'TDR') + (f.pagina ? ', p. ' + f.pagina : '') + ': “' + esc(f.trecho) + '”'
      + (f.conferido ? ' <span class="pr-ad-conf ok">' + ic('check') + 'trecho conferido</span>' : ' <span class="pr-ad-conf al">trecho não localizado no documento</span>') + '</small>'
  }
  function htmlFichaLeitura(f) {
    var h = ''
    if (f.objetivo) h += '<p class="pr-conf-txt">' + esc(f.objetivo) + '</p>'
    h += '<div class="pr-cf-sec"><h3>O que o produto deve conter</h3><ol class="pr-ad-itens">'
      + (f.itens || []).map(function (it) {
        return '<li><span class="pr-ad-tipo">' + esc(TIPO_ITEM[it.tipo] || it.tipo) + '</span><div class="min0"><div>' + esc(it.texto)
          + (it.obrigatorio ? '' : ' <span class="pr-ad-opc">(desejável)</span>') + '</div>' + htmlFonte(it.fonte) + '</div></li>'
      }).join('') + '</ol></div>'
    h += '<div class="pr-cf-resumo">'
      + '<div><span>Formato</span><b>' + esc((f.formatos || []).join(', ').toUpperCase() || '—') + '</b></div>'
      + '<div><span>Assinatura</span><b>' + (f.exige_assinatura ? 'Exigida' : 'Não exigida') + '</b></div>'
      + '<div><span>Prazo</span><b>' + esc(f.prazo_texto || '—') + '</b></div></div>'
    if ((f.anexos || []).length) h += '<div class="pr-cf-sec"><h3>Anexos pedidos</h3><ul class="pr-ad-lista">' + f.anexos.map(function (a) { return '<li><b>' + esc(ANEXO_NOME[a.tipo] || a.tipo) + '</b>' + (a.descricao ? ' — ' + esc(a.descricao) : '') + '</li>' }).join('') + '</ul></div>'
    if ((f.palavras_chave || []).length) h += '<p class="pr-conf-motivo">Palavras que identificam o produto: ' + f.palavras_chave.map(esc).join(', ') + '</p>'
    if ((f.fontes || []).length) h += '<p class="pr-conf-motivo">Lido de: ' + f.fontes.map(function (x) { return esc(x.nome || x.tipo) }).join(' · ') + '</p>'
    return h
  }
  function desenharFicha() {
    var d = fx.d, p = d.permissoes || {}, v = d.vigente, h = ''
    if (fx.carregandoIA) {
      document.getElementById('fx-body').innerHTML = '<p class="pr-conf-txt pr-ad-esp"><span class="pr-spin pr-spin-p"></span> A IA está lendo o TDR e o contrato para propor a ficha de cada produto deste contrato. Isso leva até quatro minutos; deixe esta janela aberta.</p>'
      document.getElementById('fx-footer').innerHTML = ''
      return
    }
    if (v) {
      h += '<p class="pr-cf-aviso">' + ic('check') + '<span>Confirmada por <b>' + esc(v.confirmado_por || '—') + '</b>' + (v.confirmado_em ? ' em ' + fmtData(String(v.confirmado_em).slice(0, 10)) : '') + ' · versão ' + v.versao + ' · ' + esc(ORIGEM[v.origem] || '') + '</span></p>'
      if (v.justificativa) h += '<p class="pr-conf-motivo">Motivo da mudança: ' + esc(v.justificativa) + '</p>'
      h += htmlFichaLeitura(v)
    } else {
      h += '<p class="pr-conf-txt">Este produto ainda não tem ficha: a leitura da entrega confere só o básico (arquivo certo, assinatura, repetição).'
        + (p.editar_ficha ? ' Peça à IA para montar a ficha a partir do TDR e do contrato, ou monte à mão.' : ' O responsável pela atividade monta a ficha.') + '</p>'
    }
    if ((d.historico || []).length > 1) h += '<details class="pr-ad-hist"><summary>Versões (' + d.historico.length + ')</summary><ul>' + d.historico.map(function (x) {
      return '<li>Versão ' + x.versao + ' · ' + esc(x.situacao) + ' · ' + esc(ORIGEM[x.origem] || x.origem) + ' · ' + esc(x.por || '') + ' · ' + fmtData(String(x.criado_em).slice(0, 10)) + (x.justificativa ? ' — ' + esc(x.justificativa) : '') + '</li>'
    }).join('') + '</ul></details>'
    document.getElementById('fx-body').innerHTML = h
    var f = '<button type="button" class="btn btn-secondary" onclick="prFechar(\'modal-ficha\')">Fechar</button>'
    if (p.editar_ficha) {
      f += '<button type="button" class="btn btn-secondary" onclick="Aderencia.montarIA()">' + ic('ia') + (v ? 'Propor de novo com a IA' : 'Montar com a IA') + '</button>'
      f += '<button type="button" class="btn btn-primary" onclick="Aderencia.editar()">' + ic('lista') + (v ? 'Corrigir a ficha' : 'Montar à mão') + '</button>'
    }
    document.getElementById('fx-footer').innerHTML = f
  }

  function editar(base) {
    var d = fx.d, b = base || d.vigente || null
    fx.modo = 'editar'
    fx.ed = {
      base: b ? b.id : null, ehProposta: !!(b && b.situacao === 'proposta'), origem: b ? b.origem : 'manual',
      titulo: b ? b.titulo : (d.produto.descricao || ''), objetivo: b ? (b.objetivo || '') : '',
      itens: b ? (b.itens || []).map(function (it) { return { texto: it.texto, tipo: it.tipo, obrigatorio: it.obrigatorio !== false, fonte: it.fonte || null } }) : [{ texto: '', tipo: 'conteudo', obrigatorio: true, fonte: null }],
      formatos: b ? (b.formatos || ['pdf']).slice() : ['pdf'], exige_assinatura: b ? b.exige_assinatura !== false : true,
      anexos: b ? (b.anexos || []).map(function (a) { return { tipo: a.tipo, descricao: a.descricao || '' } }) : [],
      palavras: b ? (b.palavras_chave || []).join(', ') : '', prazo: b ? (b.prazo_texto || '') : '', just: '',
    }
    desenharEdicao()
  }
  function desenharEdicao() {
    var e = fx.ed, d = fx.d, h = ''
    if (e.ehProposta) h += '<p class="pr-cf-aviso">' + ic('ia') + '<span>Esta é a ' + esc(ORIGEM[e.origem] || 'proposta') + '. Leia cada item, corrija o que precisar e confirme. Só a ficha confirmada vale para a leitura das entregas.</span></p>'
    h += '<div class="pr-cf-sec"><label class="campo" for="fx-t">Título do produto</label><input id="fx-t" class="form-control" value="' + esc(e.titulo) + '" oninput="Aderencia.ed(\'titulo\',this.value)">'
      + '<label class="campo" for="fx-o">Objetivo (opcional)</label><textarea id="fx-o" class="form-control" rows="2" oninput="Aderencia.ed(\'objetivo\',this.value)">' + esc(e.objetivo) + '</textarea></div>'
    h += '<div class="pr-cf-sec"><h3>O que o produto deve conter</h3><p class="pr-conf-motivo">Uma exigência por linha, que dê para conferir lendo o produto (ex.: “Apresenta o mapa da área de intervenção”).</p>'
      + e.itens.map(function (it, i) {
        return '<div class="pr-ad-ed-item"><textarea class="form-control" rows="2" aria-label="Item ' + (i + 1) + '" oninput="Aderencia.edItem(' + i + ',\'texto\',this.value)">' + esc(it.texto) + '</textarea>'
          + '<div class="pr-ad-ed-ac"><select class="form-control" aria-label="Tipo do item ' + (i + 1) + '" onchange="Aderencia.edItem(' + i + ',\'tipo\',this.value)">'
          + Object.keys(TIPO_ITEM).map(function (k) { return '<option value="' + k + '"' + (it.tipo === k ? ' selected' : '') + '>' + TIPO_ITEM[k] + '</option>' }).join('') + '</select>'
          + '<label class="pr-cf-chk"><input type="checkbox"' + (it.obrigatorio ? ' checked' : '') + ' onchange="Aderencia.edItem(' + i + ',\'obrigatorio\',this.checked)"> Obrigatório</label>'
          + '<button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.edTirar(' + i + ')" aria-label="Tirar o item ' + (i + 1) + '">' + ic('x') + '</button></div>'
          + (it.fonte && it.fonte.trecho ? htmlFonte(it.fonte) : '') + '</div>'
      }).join('')
      + '<div><button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.edMais()">' + ic('mais') + 'Mais um item</button></div></div>'
    h += '<div class="pr-cf-sec"><h3>Formato e assinatura</h3><div class="pr-ad-chks">'
      + FORMATOS.map(function (f) { return '<label class="pr-cf-chk"><input type="checkbox"' + (e.formatos.indexOf(f) >= 0 ? ' checked' : '') + ' onchange="Aderencia.edFormato(\'' + f + '\',this.checked)"> ' + f.toUpperCase() + '</label>' }).join('')
      + '</div><label class="pr-cf-chk"><input type="checkbox"' + (e.exige_assinatura ? ' checked' : '') + ' onchange="Aderencia.ed(\'exige_assinatura\',this.checked)"> Exige assinatura (digital ou eletrônica)</label></div>'
    h += '<div class="pr-cf-sec"><h3>Anexos pedidos</h3>' + ANEXOS.map(function (a) {
      var x = e.anexos.find(function (y) { return y.tipo === a[0] })
      return '<div class="pr-ad-ed-anexo"><label class="pr-cf-chk"><input type="checkbox"' + (x ? ' checked' : '') + ' onchange="Aderencia.edAnexo(\'' + a[0] + '\',this.checked)"> ' + a[1] + '</label>'
        + (x ? '<input class="form-control" placeholder="Descrição (opcional)" value="' + esc(x.descricao) + '" oninput="Aderencia.edAnexoDesc(\'' + a[0] + '\',this.value)">' : '') + '</div>'
    }).join('') + '</div>'
    h += '<div class="pr-cf-sec"><label class="campo" for="fx-p">Palavras que identificam o produto (separe por vírgula)</label><input id="fx-p" class="form-control" value="' + esc(e.palavras) + '" oninput="Aderencia.ed(\'palavras\',this.value)">'
      + '<label class="campo" for="fx-z">Prazo (texto do TDR)</label><input id="fx-z" class="form-control" value="' + esc(e.prazo) + '" oninput="Aderencia.ed(\'prazo\',this.value)"></div>'
    if (d.vigente) h += '<div class="pr-cf-sec"><label class="campo" for="fx-j">Por que a ficha muda? <span class="obrig">*</span></label><textarea id="fx-j" class="form-control" rows="2" placeholder="Mínimo 10 caracteres" oninput="Aderencia.ed(\'just\',this.value)">' + esc(e.just) + '</textarea></div>'
    document.getElementById('fx-body').innerHTML = h
    document.getElementById('fx-footer').innerHTML = '<button type="button" class="btn btn-secondary" onclick="Aderencia.cancelarEdicao()">Cancelar</button>'
      + '<button type="button" class="btn btn-secondary" onclick="Aderencia.montarIA()">' + ic('ia') + 'Propor com a IA</button>'
      + '<span class="pr-cf-falta" id="fx-falta"></span>'
      + '<button type="button" class="btn btn-secondary" id="fx-rasc" onclick="Aderencia.salvar(false)">Salvar rascunho</button>'
      + '<button type="button" class="btn btn-primary" id="fx-conf" onclick="Aderencia.salvar(true)">' + ic('check') + 'Confirmar ficha</button>'
  }
  function dadosEdicao() {
    var e = fx.ed
    return {
      titulo: e.titulo, objetivo: e.objetivo,
      itens: e.itens.filter(function (it) { return String(it.texto || '').trim().length >= 5 }).map(function (it) { return { texto: it.texto.trim(), tipo: it.tipo, obrigatorio: !!it.obrigatorio, fonte: it.fonte } }),
      formatos: e.formatos, exige_assinatura: e.exige_assinatura, anexos: e.anexos,
      palavras_chave: String(e.palavras || '').split(',').map(function (s) { return s.trim() }).filter(Boolean), prazo_texto: e.prazo,
    }
  }
  async function salvar(confirmar) {
    var e = fx.ed, dados = dadosEdicao(), falta = ''
    if (String(e.titulo || '').trim().length < 3) falta = 'Informe o título do produto.'
    else if (!dados.itens.length) falta = 'Escreva pelo menos um item (5 caracteres ou mais).'
    else if (confirmar && fx.d.vigente && String(e.just || '').trim().length < 10) falta = 'Diga por que a ficha muda (mínimo 10 caracteres).'
    var fEl = document.getElementById('fx-falta'); if (fEl) fEl.textContent = falta
    if (falta) return
    ;['fx-rasc', 'fx-conf'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = true })
    var r = await db.rpc('fn_ficha_salvar', { p_produto: fx.produtoId, p_dados: dados, p_confirmar: !!confirmar, p_justificativa: e.just || null, p_base: e.base })
    ;['fx-rasc', 'fx-conf'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = false })
    if (r.error) { toast(erroTxt(r.error), 'error', 7000); return }
    toast(confirmar ? 'Ficha confirmada. As próximas entregas deste produto serão lidas contra ela.' : 'Rascunho da ficha salvo.', 'success')
    await recarregarFicha()
    if (confirmar) lerPendentes(fx.produtoId).catch(function () {})
  }
  // Ficha confirmada com entrega já em avaliação e sem leitura (enviada antes da ficha): pede a leitura agora,
  // só onde quem confirmou pode pedir (permissoes.gerar_parecer). A Edge Function não repete leitura que já existe.
  async function lerPendentes(produtoId) {
    var q = await db.from('contratos_produtos_entregas').select('id').eq('produto_id', produtoId).eq('situacao', 'em_analise')
    var ids = (q.data || []).map(function (e) { return e.id }), n = 0, lerAberto = false
    var aberto = par && par.el && par.el.isConnected && ids.indexOf(par.entrega) >= 0 ? par.entrega : null
    await Promise.all(ids.map(async function (id) {
      var r = await db.rpc('fn_parecer_entrega', { p_entrega: id })
      var d = r && !r.error && r.data
      if (!d || !(d.permissoes || {}).gerar_parecer) return
      if (d.parecer && !d.parecer.calibracao) return
      n++
      if (id === aberto) lerAberto = true; else pedirParecer(id)
    }))
    if (aberto && par.el.isConnected) {
      if (lerAberto && !par.gerando) gerar(false)
      else blocoParecer(par.el, par.entrega, par.produto)
    }
    if (n) toast(n === 1 ? 'A entrega em avaliação deste produto já está sendo lida contra a ficha.' : n + ' entregas em avaliação deste produto já estão sendo lidas contra a ficha.', 'info', 7000)
  }
  async function montarIA() {
    var d = fx.d
    if (fx.modo === 'editar' && !(await prConfirmar('Pedir uma proposta nova à IA? O que você mudou nesta tela e ainda não salvou será perdido.'))) return
    fx.carregandoIA = true; desenharFicha()
    var r = await resultadoDe(await chamar({ acao: 'ficha', contrato_id: d.produto.contrato_id, produto_id: fx.produtoId }))
    fx.carregandoIA = false
    if (!r.ok) { toast(r.erro || 'Não foi possível montar a ficha.', 'error', 8000); await recarregarFicha(); return }
    toast('Ficha proposta para ' + r.fichas + ' produto(s) deste contrato. Revise e confirme.' + (r.nao_lidos && r.nao_lidos.length ? ' Não lido: ' + r.nao_lidos.map(function (x) { return x.nome }).join(', ') + '.' : ''), 'success', 8000)
    fx.d = await carregarFicha(fx.produtoId, true)
    if (fx.d.proposta) editar(fx.d.proposta); else desenharFicha()
    var linha = document.getElementById('pr-ad-ficha'); if (linha && produtoAtual && produtoAtual.id === fx.produtoId) blocoFicha(linha, fx.produtoId)
  }
  // confirmação simples (a página não tem a de administração)
  function prConfirmar(msg) { return Promise.resolve(window.confirm(msg)) }

  // ── 2. Triagem no envio ────────────────────────────────────────────────────
  function iniciarRegistro(produto, aoMudar) {
    reg = { produto: { id: produto.id, numero: produto.numero_produto, descricao: produto.descricao }, ficha: null, aoMudar: aoMudar, pend: 0, just: '' }
    carregarFicha(produto.id).then(function (d) { reg.ficha = d && d.vigente || null; if (reg.aoMudar) reg.aoMudar() }).catch(function () {})
  }
  var _pdf = null, _zip = null
  async function pdfjs() {
    if (_pdf) return _pdf
    var base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.7.76/build/'
    var mod = await import(base + 'pdf.min.mjs')
    try { var fonte = await fetch(base + 'pdf.worker.min.mjs').then(function (r) { return r.text() }); mod.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([fonte], { type: 'text/javascript' })) } catch (e) { }
    _pdf = mod; return mod
  }
  function jszip() {
    if (window.JSZip) return Promise.resolve(window.JSZip)
    if (_zip) return _zip
    _zip = new Promise(function (ok, falha) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'; s.onload = function () { ok(window.JSZip) }; s.onerror = falha; document.head.appendChild(s) })
    return _zip
  }
  function extDe(nome) { return (String(nome || '').split('.').pop() || '').toLowerCase() }
  function principal(doc) { var x = extDe(doc.nome); return (x === 'pdf' || x === 'docx') && NAO_PRINCIPAL.indexOf(doc.tipo) < 0 }

  async function lerDoc(doc) {
    var f = doc.file, ext = extDe(f.name), av = [], r = { estado: 'pronto', ext: ext, avisos: av }
    if (!f.size) { av.push({ nivel: 'bloqueio', codigo: 'vazio', msg: 'O arquivo está vazio (0 byte).' }); return r }
    var bytes = new Uint8Array(await f.arrayBuffer())
    r.sha256 = await ImpressaoTexto.sha256Hex(bytes)
    var paginas = null
    if (ext === 'pdf') {
      var lib = await pdfjs(), pdf
      try { pdf = await lib.getDocument({ data: bytes.slice() }).promise } catch (e) {
        av.push({ nivel: 'bloqueio', codigo: 'ilegivel', msg: 'O PDF não abre (corrompido ou protegido por senha). Gere o PDF de novo.' }); return r
      }
      r.paginas = pdf.numPages; paginas = []
      for (var n = 1; n <= Math.min(pdf.numPages, 60); n++) {   // mesmas 60 páginas que o servidor lê
        var pg = await pdf.getPage(n), tc = await pg.getTextContent()
        paginas.push(tc.items.map(function (i) { return i.str }).join(' '))
      }
    } else if (ext === 'docx') {
      try {
        var Z = await jszip(), zip = await Z.loadAsync(bytes), xml = await zip.file('word/document.xml').async('text')
        paginas = [xml.replace(/<w:p[ >]/g, '\n<w:p ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')]
      } catch (e) { av.push({ nivel: 'bloqueio', codigo: 'ilegivel', msg: 'O arquivo Word não abre (corrompido?).' }); return r }
    }
    if (!paginas) return r
    var texto = paginas.join('\n')
    r.caracteres = texto.length
    r.minhash = ImpressaoTexto.minhash(texto)
    r.texto = ImpressaoTexto.normalizar(texto.slice(0, 200000))
    r.escaneado = ext === 'pdf' && paginas.length > 0 && texto.replace(/\s/g, '').length / paginas.length < 80
    r.assinado = (ext === 'pdf' && ImpressaoTexto.temAssinaturaDigital(bytes)) || ImpressaoTexto.temTextoAssinatura(texto)
    if (!principal(doc)) return r
    if (r.escaneado) { av.push({ nivel: 'aviso', codigo: 'escaneado', msg: 'O PDF não tem texto (parece escaneado): a leitura automática fica limitada. Se possível, envie o PDF gerado direto do editor de texto.' }); return r }
    var num = reg.produto && reg.produto.numero
    if (ImpressaoTexto.pareceProtocolo(texto, r.paginas || 1)) av.push({ nivel: 'forte', codigo: 'protocolo', msg: 'Parece um e-mail ou recibo de envio, não o produto. Confira se anexou o arquivo certo.' })
    var cit = ImpressaoTexto.produtosCitados(paginas.slice(0, 3).join('\n'), 8000)
    var outros = Object.keys(cit).map(Number).filter(function (x) { return x !== num })
    if (num && !cit[num] && outros.length) av.push({ nivel: 'forte', codigo: 'outro_produto', msg: 'O arquivo diz ser o Produto ' + outros.join(', ') + ', e você está registrando o Produto ' + num + '.' })
    else if (num && !cit[num]) {
      var tit = reg.ficha ? reg.ficha.titulo : (reg.produto.descricao || '')
      var prop = ImpressaoTexto.proporcaoTitulo(tit, paginas.slice(0, 3).join('\n'))
      if (prop !== null && prop < 0.4) av.push({ nivel: 'aviso', codigo: 'sem_identificacao', msg: 'Não encontrei no começo do arquivo o número do Produto ' + num + ' nem o título dele.' })
    }
    if (doc.tipo === 'Relatório Técnico' && ext === 'pdf' && (r.paginas || 0) < 3) av.push({ nivel: 'aviso', codigo: 'poucas_paginas', msg: 'Só ' + r.paginas + ' página(s) para um relatório técnico.' })
    return r
  }
  async function comparar(doc) {
    var t = doc.tri; if (!t || !t.sha256 || !reg.produto) return
    var r = await db.rpc('fn_triagem_comparar', { p_produto: reg.produto.id, p_arquivos: [{ chave: 'a', sha256: t.sha256, minhash: t.minhash || null }] })
    if (r.error || !r.data || !r.data[0]) return
    var c = r.data[0]
    ;(c.identicos || []).forEach(function (x) {
      if (x.mesmo_produto && x.devolvida) t.avisos.push({ nivel: 'forte', codigo: 'mesmo_devolvido', msg: 'É exatamente o mesmo arquivo da entrega devolvida (' + x.rotulo + '). A correção pedida foi feita?' })
      else t.avisos.push({ nivel: 'bloqueio', codigo: 'repetido', msg: 'É idêntico a um arquivo já entregue: ' + x.rotulo + '.' })
    })
    ;(c.semelhantes || []).forEach(function (x) {
      var pct = Math.round(Number(x.similaridade) * 100)
      if (x.mesmo_produto && x.devolvida) t.avisos.push({ nivel: 'info', codigo: 'parecido_devolvido', msg: pct + '% parecido com a versão devolvida (' + x.rotulo + ').' })
      else if (x.similaridade >= 0.85) t.avisos.push({ nivel: 'forte', codigo: 'muito_parecido', msg: 'Muito parecido (' + pct + '%) com ' + x.rotulo + '.' })
      else if (x.similaridade >= 0.6) t.avisos.push({ nivel: 'aviso', codigo: 'parecido', msg: pct + '% parecido com ' + x.rotulo + '.' })
    })
  }
  function analisar(doc) {
    if (!window.ImpressaoTexto || !doc || !doc.file) return Promise.resolve()
    doc.tri = { estado: 'lendo', avisos: [] }
    reg.pend++
    doc._tri = lerDoc(doc)
      .then(function (t) { doc.tri = t; return comparar(doc) })
      .catch(function (e) { doc.tri = { estado: 'pronto', avisos: [{ nivel: 'bloqueio', codigo: 'ilegivel', msg: 'Não foi possível ler o arquivo (' + erroTxt(e) + ').' }] } })
      .finally(function () { reg.pend--; if (reg.aoMudar) reg.aoMudar() })
    return doc._tri
  }
  // avisos que dependem do conjunto (assinatura, formato, anexos da ficha, arquivo repetido na própria entrega)
  function avisosGerais(docs, nFotos) {
    var av = [], f = reg.ficha
    var reais = docs.filter(function (d) { return d.file })
    if (!reais.length || reg.pend) return av
    if (!f) av.push({ nivel: 'info', codigo: 'sem_ficha', msg: 'Este produto ainda não tem ficha confirmada: a leitura confere só o básico.' })
    var princ = reais.filter(principal), comTexto = princ.filter(function (d) { return d.tri && d.tri.texto && !d.tri.escaneado })
    var exige = f ? f.exige_assinatura : true
    if (exige && comTexto.length && !princ.some(function (d) { return d.tri && d.tri.assinado })) av.push({ nivel: 'aviso', codigo: 'sem_assinatura', msg: 'Não encontrei assinatura digital nem texto de assinatura eletrônica no produto.' })
    if (f && princ.length && (f.formatos || []).length && !princ.some(function (d) { return f.formatos.indexOf(extDe(d.nome)) >= 0 })) av.push({ nivel: 'aviso', codigo: 'formato', msg: 'A ficha pede ' + f.formatos.join(' ou ').toUpperCase() + '.' })
    var exts = reais.map(function (d) { return extDe(d.nome) }), geo = docs.some(function (d) { return d.isGeo })
    var todo = reais.map(function (d) { return d.tri && d.tri.texto || '' }).join(' ')
    ;(f && f.anexos || []).forEach(function (a) {
      var ok = a.tipo === 'planilha' ? exts.some(function (x) { return x === 'xlsx' || x === 'csv' }) || geo
        : a.tipo === 'mapa' ? geo || exts.some(function (x) { return ['kml', 'kmz', 'shp', 'zip'].indexOf(x) >= 0 }) || / mapa /.test(' ' + todo + ' ')
        : a.tipo === 'fotos' ? nFotos > 0 || / (foto|registro fotografico)/.test(' ' + todo)
        : a.tipo === 'lista_presenca' ? /lista de (presenca|frequencia)/.test(todo)
        : true
      if (!ok) av.push({ nivel: 'aviso', codigo: 'anexo_' + a.tipo, msg: 'A ficha pede ' + (a.descricao || ANEXO_NOME[a.tipo] || a.tipo).toLowerCase() + ', e não encontrei nesta entrega.' })
    })
    var shas = {}
    reais.forEach(function (d) { if (d.tri && d.tri.sha256) { if (shas[d.tri.sha256]) av.push({ nivel: 'aviso', codigo: 'duplicado_aqui', msg: '"' + d.nome + '" e "' + shas[d.tri.sha256] + '" são o mesmo arquivo.' }); else shas[d.tri.sha256] = d.nome } })
    return av
  }
  function htmlAviso(a) {
    var n = NIVEL[a.nivel] || NIVEL.info
    return '<div class="pr-ad-av n-' + n[1] + '">' + ic(n[2]) + '<span>' + esc(a.msg) + '</span></div>'
  }
  // Avisos do envio = foto gravada em entrega_triagens na hora do envio (nunca mudam). A tela diz a data e marca
  // como resolvido o "sem ficha" quando a ficha foi confirmada depois (se existe hoje, foi confirmada após o envio).
  function semFichaAviso(a) { return a && (a.codigo === 'sem_ficha' || /^Este produto ainda não tem ficha confirmada/.test(a.msg || '')) }
  function avisosEnvio(tri, d) {
    var r = { html: '', ativos: 0, resolvidos: 0, fortes: 0, titulo: 'Avisos no envio' }
    if (!tri) return r
    if (tri.em) r.titulo += ' de ' + new Date(tri.em).toLocaleDateString('pt-BR', { timeZone: 'America/Rio_Branco' })
    var fv = d && d.ficha_vigente
    r.html = (tri.avisos || []).map(function (a) {
      var msg = (a.arquivo ? a.arquivo + ': ' : '') + a.msg
      if (fv && semFichaAviso(a)) {
        r.resolvidos++
        return '<div class="pr-ad-av n-ne">' + ic('check') + '<span>' + esc(msg) + ' <b>Resolvido:</b> a ficha foi confirmada depois do envio (versão ' + esc(fv.versao) + ').</span></div>'
      }
      r.ativos++
      if (a.nivel === 'forte' || a.nivel === 'bloqueio') r.fortes++
      return htmlAviso({ nivel: a.nivel, msg: msg })
    }).join('')
    return r
  }
  function htmlDoc(doc) {
    var t = doc && doc.tri; if (!t) return ''
    if (t.estado === 'lendo') return '<div class="pr-ad-av n-ne"><span class="pr-spin pr-spin-p"></span><span>Lendo o arquivo…</span></div>'
    var h = (t.avisos || []).map(htmlAviso).join('')
    if (!h && principal(doc) && t.texto) h = '<div class="pr-ad-av n-ok">' + ic('check') + '<span>Lido' + (t.paginas ? ': ' + t.paginas + ' página(s)' : '') + (t.assinado ? ' · assinatura encontrada' : '') + '</span></div>'
    return h
  }
  function renderResumo(docs, nFotos) {
    var el = document.getElementById('pr-ad-triagem'); if (!el) return
    var reais = docs.filter(function (d) { return d.file })
    if (!reais.length) { el.innerHTML = ''; el.hidden = true; return }
    el.hidden = false
    if (reg.pend) { el.innerHTML = '<p class="pr-conf-txt"><span class="pr-spin pr-spin-p"></span> Lendo os arquivos para conferir com o contrato e o TDR…</p>'; return }
    var ger = avisosGerais(docs, nFotos), todos = todosAvisos(docs, nFotos)
    var nb = todos.filter(function (a) { return a.nivel === 'bloqueio' }).length
    var nf = todos.filter(function (a) { return a.nivel === 'forte' || a.nivel === 'aviso' }).length
    var h = '<div class="pr-conf-cab">' + ic('busca') + '<b>Leitura dos arquivos</b>'
      + (nb ? '<span class="pr-pill pr-p-er">' + nb + ' impede o envio</span>' : nf ? '<span class="pr-pill pr-p-al">' + nf + ' aviso(s)</span>' : '<span class="pr-pill pr-p-ok">' + ic('check') + 'sem avisos</span>') + '</div>'
    h += ger.map(htmlAviso).join('')
    if (nb) h += '<p class="pr-cf-aviso er">' + ic('x') + '<span>Tire o arquivo marcado com “Não pode enviar” para registrar a entrega.</span></p>'
    else if (nf) h += '<label class="campo" for="f-tri-just">Por que enviar mesmo com os avisos? <span class="obrig">*</span></label>'
      + '<textarea id="f-tri-just" class="form-control" rows="2" placeholder="Mínimo 20 caracteres. Fica registrado para quem avalia." oninput="Aderencia.justificar(this.value)">' + esc(reg.just) + '</textarea>'
    el.innerHTML = h
  }
  function todosAvisos(docs, nFotos) {
    var av = []
    docs.forEach(function (d) { (d.tri && d.tri.avisos || []).forEach(function (a) { av.push(Object.assign({ arquivo: d.nome }, a)) }) })
    return av.concat(avisosGerais(docs, nFotos))
  }
  async function validar(docs, nFotos) {
    await Promise.all(docs.map(function (d) { return d._tri }).filter(Boolean))
    var av = todosAvisos(docs, nFotos)
    if (av.some(function (a) { return a.nivel === 'bloqueio' })) return { ok: false, msg: 'Há arquivo que não pode ser enviado (vazio, ilegível ou repetido). Tire-o da lista.' }
    if (av.some(function (a) { return a.nivel === 'forte' || a.nivel === 'aviso' }) && String(reg.just || '').trim().length < 20) {
      var j = document.getElementById('f-tri-just'); if (j) { j.focus(); j.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
      return { ok: false, msg: 'A leitura dos arquivos trouxe avisos: explique em pelo menos 20 caracteres por que enviar assim.' }
    }
    return { ok: true, avisos: av }
  }
  // pares = [{doc, arquivo_url}] dos arquivos já gravados em entrega_documentos
  async function registrar(entregaId, pares, docs, nFotos) {
    var imp = pares.filter(function (p) { return p.doc.tri && p.doc.tri.sha256 }).map(function (p) {
      var t = p.doc.tri
      return { arquivo_url: p.arquivo_url, sha256: t.sha256, minhash: t.minhash || null, paginas: t.paginas || null, caracteres: t.caracteres || null, escaneado: !!t.escaneado, assinado: !!t.assinado }
    })
    var av = todosAvisos(docs, nFotos).map(function (a) { return { nivel: a.nivel, codigo: a.codigo, msg: a.msg, arquivo: a.arquivo || null } })
    return db.rpc('fn_triagem_registrar', { p_entrega: entregaId, p_avisos: av, p_justificativa: reg.just || null, p_impressoes: imp, p_ficha: reg.ficha && reg.ficha.id || null })
  }
  // depois do envio: pede o parecer em segundo plano (quem enviou não vê; quem avalia encontra pronto)
  function pedirParecer(entregaId) { chamar({ acao: 'parecer', entrega_id: entregaId }).catch(function () {}) }

  // ── 3. Parecer de aderência ────────────────────────────────────────────────
  async function blocoParecer(el, entregaId, produtoId, silencioso) {
    if (!el) return
    clearTimeout(parTimer)
    par = { el: el, entrega: entregaId, produto: produtoId, d: null, gerando: false, discordando: null }
    el.className = 'pr-conf-bloco pr-ad-par'
    if (!silencioso) el.innerHTML = '<div class="pr-conf-cab">' + ic('busca') + '<b>Leitura da entrega</b></div><p class="pr-conf-txt"><span class="pr-spin pr-spin-p"></span> Carregando…</p>'
    var r = await db.rpc('fn_parecer_entrega', { p_entrega: entregaId })
    if (r.error || !r.data) { el.hidden = true; return }
    par.d = r.data; el.hidden = false; desenharParecer()
    // leitura pedida pela rotina do banco (entrega recém-enviada ou arquivo novo): olha de novo a cada 15 s, por até 15 min
    var fila = r.data.leitura_fila
    if (fila && Date.now() - Date.parse(fila.criado_em) < 15 * 60000) {
      var alvo = par
      parTimer = setTimeout(function () { if (par === alvo && !par.gerando && el.isConnected) blocoParecer(el, entregaId, produtoId, true) }, 15000)
    }
  }
  function contar(itens) { var c = {}; itens.forEach(function (i) { c[i.veredito] = (c[i.veredito] || 0) + 1 }); return c }
  function desenharParecer() {
    var d = par.d, p = d.permissoes || {}, pr = d.parecer, h = '<div class="pr-conf-cab">' + ic('busca') + '<b>Leitura da entrega</b><span class="pr-conf-motivo">contrato e TDR × arquivos entregues</span>'
    if (pr && pr.situacao === 'concluido') {
      var c = contar(pr.itens || [])
      h += '<span class="pr-ad-cont">' + pilulaDevolucao(pr.devolucao) + Object.keys(VER).filter(function (k) { return c[k] }).map(function (k) { return '<span class="pr-pill ' + VER[k][1] + '">' + ic(VER[k][2]) + c[k] + ' ' + VER[k][0].toLowerCase() + '</span>' }).join('') + pilulaMatriz(pr.matriz) + '</span>'
    }
    h += '</div>'
    var fila = d.leitura_fila
    if (!par.gerando && fila) h += '<p class="pr-conf-txt pr-ad-esp"><span class="pr-spin pr-spin-p"></span> '
      + (fila.situacao === 'processando' ? 'A IA está lendo os arquivos desta entrega' : 'A leitura desta entrega está na fila e começa em até dois minutos')
      + (pr ? '; a leitura abaixo é a anterior' : '') + '. Esta janela se atualiza sozinha.</p>'
    else if (!par.gerando && pr && pr.em_dia === false) h += '<p class="pr-cf-aviso">' + ic('alerta') + '<span>Os arquivos desta entrega mudaram depois desta leitura. Uma nova leitura é pedida sozinha em até dois minutos; até lá, confira os arquivos novos.</span></p>'
    if (par.gerando) h += '<p class="pr-conf-txt pr-ad-esp"><span class="pr-spin pr-spin-p"></span> A IA está lendo os arquivos e comparando com a ficha do produto e com a contribuição à Matriz. Isso leva até três minutos; deixe esta janela aberta.</p>'
    else if (!pr) {
      if (!d.ficha_vigente && !d.tem_matriz) h += '<p class="pr-conf-txt">Este produto não tem ficha confirmada nem contribuição à Matriz declarada, então a IA não tem com o que comparar. ' + (p.refazer_parecer ? 'Monte a ficha (botão “Ficha” no topo desta janela) e depois peça a leitura.' : '') + '</p>'
      else if (!d.ficha_vigente) h += '<p class="pr-conf-txt">Este produto não tem ficha confirmada: a leitura confere só o objeto e o número declarado à Matriz de Resultados.</p>'
      else if (!fila) h += '<p class="pr-conf-txt">A leitura desta entrega ainda não foi feita. Ela é pedida sozinha poucos minutos depois do envio; se não aparecer, use “Ler a entrega agora”.</p>'
    } else if (pr.situacao === 'erro') h += '<p class="pr-cf-aviso er">' + ic('alerta') + '<span>A leitura não terminou: ' + esc(pr.erro || 'erro') + '</span></p>'
    else {
      if (pr.calibracao) h += '<p class="pr-conf-motivo">Parecer do teste com o histórico, feito com a ficha proposta pela IA (ainda não confirmada).</p>'
      var o = pr.objeto || {}, ob = OBJ[o.veredito]
      if (ob) h += '<div class="pr-ad-obj n-' + ob[1] + '">' + ic(ob[1] === 'ok' ? 'check' : 'alerta') + '<div class="min0"><b>' + ob[0] + '.</b> ' + esc(o.motivo || '') + htmlTrecho(o) + '</div></div>'
      if (pr.resumo) h += '<p class="pr-conf-txt">' + esc(pr.resumo) + '</p>'
      h += htmlDevolucao(pr.devolucao)
      if (!pr.ficha && !(pr.itens || []).length) h += '<p class="pr-conf-motivo">Sem ficha confirmada: esta leitura conferiu só o objeto e a contribuição à Matriz.</p>'
    }
    var verif = pr && pr.verificacoes || []
    if (verif.length) h += '<div class="pr-ad-bloco"><h4>Conferências automáticas</h4>' + verif.map(htmlAviso).join('') + '</div>'
    if (pr && pr.situacao === 'concluido') {
      var avs = {}; (d.avaliacoes || []).forEach(function (a) { avs[a.item_id] = a })
      if ((pr.itens || []).length) h += '<ol class="pr-ad-pitens">' + (pr.itens || []).map(function (it) { return htmlItemParecer(it, avs[it.item_id], p) }).join('') + '</ol>'
      h += htmlMatrizParecer(pr.matriz)
      if ((pr.pontos_atencao || []).length) h += '<div class="pr-ad-bloco"><h4>Para quem avalia olhar</h4><ul class="pr-ad-lista">' + pr.pontos_atencao.map(function (x) { return '<li>' + esc(x) + '</li>' }).join('') + '</ul></div>'
      if ((pr.nao_lidos || []).length) h += '<p class="pr-conf-motivo">Não lido: ' + pr.nao_lidos.map(function (x) { return esc(x.nome) + ' (' + esc(x.motivo) + ')' }).join('; ') + '</p>'
    }
    var tri = d.triagem
    var ae = avisosEnvio(tri, d)
    if (tri && ((tri.avisos || []).length || tri.justificativa)) h += '<details class="pr-ad-hist"><summary>' + ae.titulo + ' (' + ([ae.ativos ? ae.ativos : '', ae.resolvidos ? ae.resolvidos + ' resolvido' + (ae.resolvidos === 1 ? '' : 's') : ''].filter(Boolean).join(' · ') || '0') + ')</summary>' + ae.html
      + (tri.justificativa ? '<p class="pr-conf-txt"><b>Justificativa de ' + esc(tri.por || 'quem enviou') + ':</b> ' + esc(tri.justificativa) + '</p>' : '') + '</details>'
    var ac = ''
    if (!par.gerando && !fila) {
      var podeLer = d.ficha_vigente || d.tem_matriz
      if (podeLer && p.gerar_parecer && (!pr || pr.calibracao)) ac += '<button type="button" class="btn btn-sm btn-primary" onclick="Aderencia.gerar(false)">' + ic('ia') + 'Ler a entrega agora</button>'
      else if (pr && p.refazer_parecer && podeLer) ac += '<button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.gerar(true)">' + ic('ia') + 'Ler de novo</button>'
      if (pr && pr.situacao === 'concluido' && document.getElementById('f-despacho')) {
        ac += '<button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.usarNoDespacho()">' + ic('despacho') + 'Usar no despacho de devolução</button>'
        if (linhasRessalvas(pr).length) ac += '<button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.usarComoRessalvas()">' + ic('despacho') + 'Usar como ressalvas da aprovação</button>'
      }
    }
    if (pr && pr.situacao === 'concluido') ac += '<span class="pr-conf-motivo pr-ad-meta">' + fmtData(String(pr.criado_em).slice(0, 10)) + (pr.ficha ? ' · ficha v' + pr.ficha.versao : '') + (pr.custo_usd != null ? ' · US$ ' + Number(pr.custo_usd).toFixed(2) : '') + '</span>'
    if (ac) h += '<div class="pr-ad-acoes">' + ac + '</div>'
    h += '<p class="pr-conf-motivo">A leitura só recomenda: quem decide é quem avalia. Trecho “conferido” = achado no arquivo; a IA pode errar.</p>'
    par.el.innerHTML = h
  }
  // ── Reentrega: pontos da devolução anterior, justificativa conferida e o que mudou ──
  function pilulaDevolucao(dv) {
    var ps = dv && dv.pontos || []
    if (!ps.length) return ''
    var ok = ps.filter(function (p) { return p.situacao === 'corrigido' }).length
    return '<span class="pr-pill ' + (ok === ps.length ? 'pr-p-ok' : 'pr-p-al') + '">' + ic('despacho') + 'Devolução: ' + ok + ' de ' + ps.length + ' corrigido' + (ps.length === 1 ? '' : 's') + '</span>'
  }
  function htmlDevolucao(dv) {
    if (!dv) return ''
    var ps = dv.pontos || [], js = dv.justificativa || []
    var h = '<div class="pr-ad-bloco pr-ad-dev"><h4>Pontos da devolução da entrega ' + esc(String(dv.entrega_anterior || ''))
      + (dv.despacho_numero ? ' · ' + esc(dv.despacho_numero) : '') + (dv.devolvida_em ? ' · ' + fmtData(String(dv.devolvida_em).slice(0, 10)) : '') + '</h4>'
    if (!ps.length) h += '<p class="pr-conf-motivo">A leitura não separou os pontos do despacho de devolução; leia o despacho no histórico do produto.</p>'
    else h += '<ol class="pr-ad-pitens">' + ps.map(function (p) {
      var v = DEV[p.situacao] || DEV.humano
      return '<li class="pr-ad-pitem"><div class="pr-ad-pitem-cab"><span class="pr-pill ' + v[1] + '">' + ic(v[2]) + v[0] + '</span><span class="min0"><b>' + esc(p.ponto) + '</b></span></div>'
        + (p.motivo ? '<p class="pr-conf-txt">' + esc(p.motivo) + '</p>' : '') + htmlTrecho(p) + '</li>'
    }).join('') + '</ol>'
    if (js.length) h += '<h4>Justificativa de quem enviou, conferida nos arquivos</h4><ul class="pr-ad-just">' + js.map(function (j) {
      var v = JUS[j.confere] || JUS.nao_verificavel
      return '<li><div class="pr-ad-pitem-cab"><span class="pr-pill ' + v[1] + '">' + ic(v[2]) + v[0] + '</span><span class="min0">' + esc(j.afirmacao) + '</span></div>'
        + (j.motivo ? '<p class="pr-conf-motivo">' + esc(j.motivo) + '</p>' : '') + htmlTrecho(j) + '</li>'
    }).join('') + '</ul>'
    return h + htmlMudancas(dv.mudancas) + '</div>'
  }
  function htmlMudancas(m) {
    if (!m) return ''
    var t = []
    var pags = function (a) {
      var arqs = {}; a.forEach(function (x) { arqs[x.arquivo] = 1 })
      var varios = Object.keys(arqs).length > 1
      return a.slice(0, 15).map(function (x) { return (varios ? x.arquivo + ' ' : '') + 'p. ' + x.pagina }).join(', ') + (a.length > 15 ? ' e mais ' + (a.length - 15) : '')
    }
    if (m.semelhanca != null) t.push('o arquivo é ' + Math.round(m.semelhanca * 100) + '% parecido com o da entrega anterior')
    if (m.comparado) {
      if ((m.novas || []).length) t.push('texto novo em ' + pags(m.novas))
      if ((m.alteradas || []).length) t.push('texto alterado em ' + pags(m.alteradas))
      if (m.retiradas) t.push(m.retiradas + ' página(s) da versão anterior não aparecem mais')
      if (!(m.novas || []).length && !(m.alteradas || []).length) t.push('nenhuma página com texto diferente')
    }
    return t.length ? '<p class="pr-conf-motivo pr-ad-mud">' + ic('busca') + '<span>O que mudou: ' + esc(t.join('; ')) + '.</span></p>' : ''
  }
  // Contribuição à Matriz conferida nos arquivos (entrega_pareceres.matriz); o texto de cada resultado é de MatrizEnt.htmlEvidencia
  function pilulaMatriz(m) {
    var cs = m && m.contribuicoes || []
    if (!cs.length) return ''
    var n = cs.filter(function (c) { return c.veredito !== 'comprova' }).length
    return n ? '<span class="pr-pill pr-p-al">' + ic('alvo') + 'Matriz: ' + n + ' a conferir</span>' : '<span class="pr-pill pr-p-ok">' + ic('alvo') + 'Matriz comprovada</span>'
  }
  function htmlMatrizParecer(m) {
    if (!m || !window.MatrizEnt) return ''
    var cs = m.contribuicoes || [], sg = m.sugeridos || []
    if (!cs.length && !sg.length) return ''
    var fmtN = function (v) { return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) }
    var h = '<div class="pr-ad-bloco pr-mz-par"><h4>Contribuição à Matriz de Resultados</h4>'
    if (!cs.length) h += '<p class="pr-conf-motivo">Nenhuma contribuição à Matriz foi declarada nesta entrega.</p>'
    cs.forEach(function (c) {
      h += '<div class="pr-mz-par-it"><div class="pr-mz-par-cab"><b>' + esc(c.indicador || 'Indicador') + '</b><span class="pr-conf-motivo">declarado: <span class="mono">'
        + fmtN(c.valor_declarado) + '</span>' + (c.unidade ? ' ' + esc(c.unidade) : '') + (c.fora_atividade ? ' · fora da atividade do contrato' : '') + '</span></div>'
        + MatrizEnt.htmlEvidencia(c) + '</div>'
    })
    if (sg.length) {
      h += '<p class="pr-conf-motivo">Indicadores da atividade que o produto parece alimentar e não foram declarados (quem decide é a conferente da Matriz):</p>'
      sg.forEach(function (x) { h += '<div class="pr-mz-par-it"><div class="pr-mz-par-cab"><b>' + esc((x.codigo ? x.codigo + ' · ' : '') + (x.indicador || '')) + '</b></div>' + MatrizEnt.htmlEvidencia(x, true) + '</div>' })
    }
    return h + '</div>'
  }
  function htmlTrecho(x) {
    if (!x || !x.trecho) return ''
    var conf = x.trecho_conferido
    return '<blockquote class="pr-ad-trecho">“' + esc(x.trecho) + '”<small>' + esc(x.arquivo || '') + (x.pagina ? ', p. ' + x.pagina : '')
      + (conf === 'visual' ? ' · leitura da imagem, não conferido' : conf ? ' · trecho conferido no arquivo' : ' · trecho não localizado') + '</small></blockquote>'
  }
  function htmlItemParecer(it, av, p) {
    var v = VER[it.veredito] || VER.humano, h = '<li class="pr-ad-pitem"><div class="pr-ad-pitem-cab"><span class="pr-pill ' + v[1] + '">' + ic(v[2]) + v[0] + '</span>'
      + '<span class="min0"><b>' + esc(it.texto) + '</b>' + (it.obrigatorio === false ? ' <span class="pr-ad-opc">(desejável)</span>' : '') + '</span></div>'
    if (it.motivo) h += '<p class="pr-conf-txt">' + esc(it.motivo) + '</p>'
    h += htmlTrecho(it)
    if (av) h += '<p class="pr-ad-aval ' + (av.concorda ? 'ok' : 'al') + '">' + ic(av.concorda ? 'check' : 'alerta') + '<span>' + esc(av.por || '') + (av.concorda ? ' concorda' : ' discorda') + (av.nota ? ': ' + esc(av.nota) : '') + '</span></p>'
    if ((p.avaliar || p.refazer_parecer) && !par.d.parecer.calibracao) {
      if (par.discordando === it.item_id) h += '<div class="pr-ad-disc"><textarea class="form-control" rows="2" id="ad-nota" placeholder="Por que discorda? (mínimo 10 caracteres)"></textarea>'
        + '<div class="pr-ad-acoes"><button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.discordar(null)">Cancelar</button><button type="button" class="btn btn-sm btn-primary" onclick="Aderencia.avaliar(\'' + esc(it.item_id) + '\',false)">Registrar</button></div></div>'
      else h += '<div class="pr-ad-acoes"><button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.avaliar(\'' + esc(it.item_id) + '\',true)">' + ic('check') + 'Concordo</button>'
        + '<button type="button" class="btn btn-sm btn-secondary" onclick="Aderencia.discordar(\'' + esc(it.item_id) + '\')">' + ic('x') + 'Discordo</button></div>'
    }
    return h + '</li>'
  }
  async function gerar(refazer) {
    par.gerando = true; desenharParecer()
    var r = await resultadoDe(await chamar({ acao: 'parecer', entrega_id: par.entrega, refazer: !!refazer }))
    par.gerando = false
    if (!r.ok && r.codigo !== 'SEM_FICHA') toast(r.erro || 'A leitura não terminou.', 'error', 8000)
    else if (r.codigo === 'SEM_FICHA') toast(r.erro, 'warning', 8000)
    await blocoParecer(par.el, par.entrega, par.produto)
  }
  function discordar(itemId) { par.discordando = itemId; desenharParecer(); var t = document.getElementById('ad-nota'); if (t) t.focus() }
  async function avaliar(itemId, concorda) {
    var nota = concorda ? null : (document.getElementById('ad-nota') || {}).value || ''
    if (!concorda && nota.trim().length < 10) { toast('Explique em pelo menos 10 caracteres por que discorda.', 'error'); return }
    var r = await db.rpc('fn_parecer_avaliar', { p_parecer: par.d.parecer.id, p_item: itemId, p_concorda: concorda, p_nota: nota || null })
    if (r.error) { toast(erroTxt(r.error), 'error'); return }
    par.discordando = null
    await blocoParecer(par.el, par.entrega, par.produto)
  }
  function usarNoDespacho() {
    var pr = par.d.parecer, linhas = []
    // a conclusão sobre o objeto vem primeiro: arquivo que não é este produto é o motivo principal da devolução
    var ob = pr.objeto || {}
    if (ob.veredito === 'fora') linhas.push('A entrega não corresponde ao objeto deste produto' + (ob.motivo ? ': ' + ob.motivo : '.'))
    else if (ob.veredito === 'duvida') linhas.push('Não ficou claro se a entrega corresponde ao objeto deste produto' + (ob.motivo ? ': ' + ob.motivo : '.'))
    ;(pr.verificacoes || []).filter(function (v) { return v.nivel === 'forte' }).forEach(function (v) { linhas.push(v.msg) })
    ;(pr.devolucao && pr.devolucao.pontos || []).filter(function (p) { return p.situacao === 'nao_corrigido' || p.situacao === 'parcial' }).forEach(function (p) {
      linhas.push('Ponto da devolução anterior ' + (p.situacao === 'parcial' ? 'corrigido só em parte' : 'ainda não corrigido') + ': ' + p.ponto + (p.motivo ? ' (' + p.motivo + ')' : '.'))
    })
    ;(pr.itens || []).filter(function (it) { return it.veredito === 'nao_atende' || it.veredito === 'nao_encontrado' || it.veredito === 'parcial' }).forEach(function (it) {
      linhas.push(it.texto + ' — ' + (VER[it.veredito] || VER.humano)[0].toLowerCase() + (it.motivo ? ': ' + it.motivo : '.'))
    })
    ;(pr.matriz && pr.matriz.contribuicoes || []).filter(function (c) { return c.veredito === 'outro_valor' || c.veredito === 'nao_encontrado' }).forEach(function (c) {
      linhas.push('Contribuição à Matriz "' + c.indicador + '": declarado ' + c.valor_declarado + (c.veredito === 'outro_valor' ? ', mas os arquivos trazem ' + c.valor_comprovado : ', sem comprovação nos arquivos') + '.')
    })
    if (!linhas.length) { toast('A leitura não apontou item a corrigir.', 'info'); return }
    var txt = 'Devolvo o produto para ajustes. Pontos a corrigir, conforme o Termo de Referência:\n' + linhas.map(function (l, i) { return (i + 1) + ') ' + l }).join('\n')
    var td = document.getElementById('f-despacho'); if (!td) return
    td.value = td.value.trim() ? td.value.trim() + '\n\n' + txt : txt
    td.scrollIntoView({ block: 'center', behavior: 'smooth' }); td.focus()
    toast('Texto colocado no despacho. Revise e escolha “Devolução” para enviar.', 'info', 6000)
  }

  // Aprovar com ressalvas: o que ficou em parte (pontos da devolução e itens da ficha) vira ressalva para o próximo produto
  function linhasRessalvas(pr) {
    var l = []
    ;(pr.devolucao && pr.devolucao.pontos || []).filter(function (p) { return p.situacao === 'parcial' || p.situacao === 'nao_corrigido' }).forEach(function (p) {
      l.push(p.ponto + (p.motivo ? ' (' + p.motivo + ')' : ''))
    })
    ;(pr.itens || []).filter(function (it) { return it.obrigatorio !== false && (it.veredito === 'parcial' || it.veredito === 'nao_atende' || it.veredito === 'nao_encontrado') }).forEach(function (it) {
      if (!l.some(function (x) { return x.indexOf(it.texto) === 0 })) l.push(it.texto + (it.motivo ? ' (' + it.motivo + ')' : ''))
    })
    return l
  }
  function usarComoRessalvas() {
    var linhas = linhasRessalvas(par.d.parecer)
    if (!linhas.length) { toast('A leitura não apontou nada em parte.', 'info'); return }
    var txt = 'Aprovo o produto com as ressalvas abaixo, que deverão ser atendidas no próximo produto:\n'
      + linhas.map(function (l, i) { return String.fromCharCode(97 + (i % 26)) + ') ' + l }).join('\n')
    var td = document.getElementById('f-despacho'); if (!td) return
    td.value = td.value.trim() ? td.value.trim() + '\n\n' + txt : txt
    td.scrollIntoView({ block: 'center', behavior: 'smooth' }); td.focus()
    toast('Ressalvas colocadas no despacho. Revise o texto antes de decidir.', 'info', 6000)
  }

  // ── 4. Histórico do produto: a leitura e os avisos de CADA entrega, só leitura ──
  // renderLinhaTempo (js/produtos.js) põe <div data-ad-hist="<entrega>" hidden>; aqui cada um é preenchido.
  // Sem permissão de ver o parecer (fornecedor), fn_parecer_entrega recusa e o espaço fica escondido.
  async function historico(raiz) {
    var els = [].slice.call((raiz || document).querySelectorAll('[data-ad-hist]'))
    await Promise.all(els.map(async function (el) {
      var r = await db.rpc('fn_parecer_entrega', { p_entrega: el.getAttribute('data-ad-hist') })
      var h = !r.error && r.data ? htmlHistorico(r.data) : ''
      el.innerHTML = h; el.hidden = !h
    }))
  }
  function htmlHistorico(d) {
    var pr = d.parecer, tri = d.triagem, h = ''
    var verEsc = '<span class="pr-ad-hent-ver"><span class="v">Ver</span><span class="e">Esconder</span></span>'
    if (pr && pr.situacao === 'concluido') {
      var c = contar(pr.itens || []), o = pr.objeto || {}, ob = OBJ[o.veredito], avs = {}, corpo = ''
      ;(d.avaliacoes || []).forEach(function (a) { avs[a.item_id] = a })
      if (pr.calibracao) corpo += '<p class="pr-conf-motivo">Parecer do teste com o histórico, feito com a ficha proposta pela IA (ainda não confirmada).</p>'
      if (ob) corpo += '<div class="pr-ad-obj n-' + ob[1] + '">' + ic(ob[1] === 'ok' ? 'check' : 'alerta') + '<div class="min0"><b>' + ob[0] + '.</b> ' + esc(o.motivo || '') + htmlTrecho(o) + '</div></div>'
      if (pr.resumo) corpo += '<p class="pr-conf-txt">' + esc(pr.resumo) + '</p>'
      corpo += htmlDevolucao(pr.devolucao)
      if ((pr.verificacoes || []).length) corpo += '<div class="pr-ad-bloco"><h4>Conferências automáticas</h4>' + pr.verificacoes.map(htmlAviso).join('') + '</div>'
      if ((pr.itens || []).length) corpo += '<ol class="pr-ad-pitens">' + (pr.itens || []).map(function (it) { return htmlItemParecer(it, avs[it.item_id], {}) }).join('') + '</ol>'
      corpo += htmlMatrizParecer(pr.matriz)
      if ((pr.pontos_atencao || []).length) corpo += '<div class="pr-ad-bloco"><h4>Para quem avalia olhar</h4><ul class="pr-ad-lista">' + pr.pontos_atencao.map(function (x) { return '<li>' + esc(x) + '</li>' }).join('') + '</ul></div>'
      if ((pr.nao_lidos || []).length) corpo += '<p class="pr-conf-motivo">Não lido: ' + pr.nao_lidos.map(function (x) { return esc(x.nome) + ' (' + esc(x.motivo) + ')' }).join('; ') + '</p>'
      corpo += '<p class="pr-conf-motivo">Lida em ' + fmtData(String(pr.criado_em).slice(0, 10)) + (pr.ficha ? ' · ficha v' + pr.ficha.versao : '') + (pr.custo_usd != null ? ' · US$ ' + Number(pr.custo_usd).toFixed(2) : '')
        + '. A leitura só recomenda: quem decidiu foi quem avaliou.</p>'
      var nDisc = (d.avaliacoes || []).filter(function (a) { return !a.concorda }).length
      h += '<details class="pr-ad-hent"><summary><span class="pr-ad-hent-tit">' + ic('busca') + 'Leitura da entrega</span>'
        + (ob ? '<span class="pr-pill pr-p-' + ob[1] + '">' + ob[0] + '</span>' : '')
        + pilulaDevolucao(pr.devolucao)
        + Object.keys(VER).filter(function (k) { return c[k] }).map(function (k) { return '<span class="pr-pill ' + VER[k][1] + '">' + c[k] + ' ' + VER[k][0].toLowerCase() + '</span>' }).join('')
        + pilulaMatriz(pr.matriz)
        + (nDisc ? '<span class="pr-pill pr-p-al">avaliador discordou de ' + nDisc + '</span>' : '')
        + verEsc + '</summary><div class="pr-ad-hent-corpo">' + corpo + '</div></details>'
    } else if (pr && pr.situacao === 'erro') h += '<p class="pr-ad-hent-l">' + ic('alerta') + 'A leitura desta entrega não terminou.</p>'
    var avisos = tri && tri.avisos || []
    if (avisos.length || (tri && tri.justificativa)) {
      var ae = avisosEnvio(tri, d)
      h += '<details class="pr-ad-hent"><summary><span class="pr-ad-hent-tit">' + ic('alerta') + ae.titulo + '</span>'
        + (ae.ativos ? '<span class="pr-pill ' + (ae.fortes ? 'pr-p-er' : 'pr-p-al') + '">' + ae.ativos + ' aviso' + (ae.ativos === 1 ? '' : 's') + '</span>' : '')
        + (ae.resolvidos ? '<span class="pr-pill pr-p-ne">' + ae.resolvidos + ' resolvido' + (ae.resolvidos === 1 ? '' : 's') + '</span>' : '')
        + (tri.justificativa ? '<span class="pr-pill pr-p-in">com justificativa</span>' : '') + verEsc + '</summary><div class="pr-ad-hent-corpo">'
        + ae.html
        + (tri.justificativa ? '<p class="pr-conf-txt"><b>Justificativa de ' + esc(tri.por || 'quem enviou') + ':</b> ' + esc(tri.justificativa) + '</p>' : '')
        + '</div></details>'
    }
    return h
  }

  return {
    blocoFicha: blocoFicha, abrirFicha: abrirFicha, editar: function () { editar() }, salvar: salvar, montarIA: montarIA,
    cancelarEdicao: function () { fx.modo = 'ver'; desenharFicha() },
    ed: function (k, v) { fx.ed[k] = v },
    edItem: function (i, k, v) { fx.ed.itens[i][k] = v },
    edMais: function () { fx.ed.itens.push({ texto: '', tipo: 'conteudo', obrigatorio: true, fonte: null }); desenharEdicao(); var t = document.querySelectorAll('.pr-ad-ed-item textarea'); if (t.length) t[t.length - 1].focus() },
    edTirar: function (i) { fx.ed.itens.splice(i, 1); desenharEdicao() },
    edFormato: function (f, on) { var a = fx.ed.formatos.filter(function (x) { return x !== f }); if (on) a.push(f); fx.ed.formatos = a },
    edAnexo: function (t, on) { fx.ed.anexos = fx.ed.anexos.filter(function (x) { return x.tipo !== t }); if (on) fx.ed.anexos.push({ tipo: t, descricao: '' }); desenharEdicao() },
    edAnexoDesc: function (t, v) { var x = fx.ed.anexos.find(function (y) { return y.tipo === t }); if (x) x.descricao = v },
    iniciarRegistro: iniciarRegistro, analisar: analisar, htmlDoc: htmlDoc, renderResumo: renderResumo, validar: validar, registrar: registrar,
    justificar: function (v) { reg.just = v }, pedirParecer: pedirParecer,
    blocoParecer: blocoParecer, gerar: gerar, discordar: discordar, avaliar: avaliar, usarNoDespacho: usarNoDespacho, usarComoRessalvas: usarComoRessalvas,
    historico: historico, pdfjs: pdfjs, jszip: jszip,
    _reg: function () { return reg },
  }
})()
