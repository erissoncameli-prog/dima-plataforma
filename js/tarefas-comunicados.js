// tarefas-comunicados.js — Comunicados no Painel de Tarefas (migração 20261213_tarefa_comunicados).
//   · aba "Comunicados": "Para mim" (o que recebi, com a minha ciência) e, para super_admin/coordenação,
//     "Enviados e rascunhos" (situação, quantos leram e deram ciência);
//   · janela do comunicado: mensagem, anexos, "Estou ciente" e, para quem gere, a lista de leitura/ciência,
//     lembrete a quem falta, retificação e a lista em CSV;
//   · editor: assunto, mensagem, anexos (até 15 MB), destinatários (padrão: usuários da plataforma; consultores
//     e fornecedores só se escolhidos), envio agora ou agendado, teste para mim.
// O banco decide tudo (fn_comunicado_*); a tela só desenha. Estilo em css/tarefas.css (prefixo cm-).
;(function (g) {
  const ic = (n, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`
  const TZ = { timeZone: 'America/Rio_Branco' }
  const dh = ts => ts ? new Date(ts).toLocaleString('pt-BR', { ...TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
  const dCurta = ts => ts ? new Date(ts).toLocaleString('pt-BR', { ...TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const mb = b => b < 1048576 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB'
  const LIMITE = 15 * 1024 * 1024
  const PERFIL = { super_admin: 'Super admin', coordenacao: 'Coordenação', tecnico: 'Técnico', financeiro: 'Financeiro',
    visualizador: 'Visualizador', consultor_externo: 'Consultor externo' }
  const TIPO = { usuario: 'Usuário', consultor: 'Consultor', fornecedor: 'Fornecedor' }
  const ERROS = {
    sem_permissao: 'Só super_admin e coordenação enviam comunicados.', sem_acesso: 'Você não tem acesso a este comunicado.',
    nao_editavel: 'Este comunicado não pode mais ser alterado (já foi enviado ou é de outra pessoa).',
    titulo_curto: 'Escreva o assunto (pelo menos 3 letras).', titulo_longo: 'O assunto passou de 200 caracteres.',
    mensagem_curta: 'Escreva a mensagem (pelo menos 10 caracteres).', mensagem_longa: 'A mensagem passou de 20 mil caracteres.',
    sem_destinatarios: 'Escolha pelo menos um destinatário.', destinatarios_demais: 'No máximo 500 destinatários por comunicado.',
    anexos_grandes: 'Os anexos passam de 15 MB no total. Tire algum ou envie o arquivo grande por outro meio.',
    agendamento_longe: 'O agendamento pode ser de até 90 dias.', nao_agendado: 'Este comunicado não está agendado.',
    motivo_curto: 'Explique o motivo (pelo menos 10 caracteres).', lembrete_recente: 'Já foi enviado um lembrete na última hora. Espere um pouco.',
    todos_cientes: 'Todos já deram ciência.', nao_enviado: 'O comunicado ainda não foi enviado.', nao_destinatario: 'Você não está entre os destinatários.',
    anexo_travado: 'Comunicado enviado não recebe nem perde anexos.', anexo_sem_tamanho: 'Não foi possível ler o tamanho do arquivo.',
    retifica_invalido: 'Só um comunicado já enviado pode ser retificado.',
  }
  function msgErro (e) {
    const m = String(e && e.message || e).match(/comunicado:([a-z_]+)(?::(.*))?/)
    if (m && m[1] === 'fornecedor_sem_email') return `O fornecedor ${m[2] || ''} não tem e-mail no cadastro.`
    return (m && ERROS[m[1]]) || 'Não foi possível concluir. Tente de novo.'
  }
  const semBanco = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /Could not find the function/i.test(e.message || ''))
  // texto → HTML seguro: escapa, quebra de linha, links http(s)
  const textoHtml = t => esc(t || '').replace(/(https?:\/\/[^\s<]+)/g, m => `<a href="${m}" target="_blank" rel="noopener">${m}</a>`)
  const pct = (a, b) => b ? Math.round(a * 100 / b) : 0

  const C = { el: null, dados: null, vista: 'recebidos', filtro: 'pendentes', usuarios: null, fornecedores: null,
    det: null, detFiltro: 'todos', E: null, onMudou: null }

  // ── Dados de apoio (pessoas e fornecedores) ─────────────────────────────────────────────────────────────────
  async function apoio () {
    if (!C.usuarios) {
      const [u, f] = await Promise.all([
        db.from('usuarios').select('id,nome_completo,perfil,email').eq('ativo', true).order('nome_completo'),
        db.rpc('fn_fornecedores_diretorio'),
      ])
      C.usuarios = u.data || []
      C.fornecedores = (f.data || []).filter(x => x.ativo && x.tem_email)
    }
  }

  // ── Lista / contador ────────────────────────────────────────────────────────────────────────────────────────
  async function carregar () {
    const { data, error } = await db.rpc('fn_comunicado_lista')
    if (error) { C.dados = null; C.erro = error; return null }
    C.erro = null; C.dados = data || { recebidos: [], gerir: [], pendentes: 0, pode_enviar: false }
    return C.dados
  }
  async function contador () { const d = await carregar(); return d ? (d.pendentes || 0) : 0 }

  async function painel (el, onMudou) {
    C.el = el; C.onMudou = onMudou || C.onMudou
    el.innerHTML = '<div class="cm-vazio">Carregando…</div>'
    await carregar()
    desenhar()
    if (C.onMudou && C.dados) C.onMudou(C.dados.pendentes || 0)
  }
  async function atualizar () {
    await carregar()
    if (C.el && document.body.contains(C.el)) desenhar()
    if (C.onMudou) C.onMudou(C.dados ? C.dados.pendentes || 0 : 0)
  }

  function situacaoG (r) {
    if (r.situacao === 'rascunho') return { cls: 'todo', txt: 'Rascunho' }
    if (r.situacao === 'agendado') return { cls: 'review', txt: 'Agendado · ' + dCurta(r.enviar_em) }
    if (r.situacao === 'cancelado') return { cls: 'block', txt: 'Cancelado' }
    return { cls: 'done', txt: 'Enviado · ' + dCurta(r.enviado_em) }
  }

  function desenhar () {
    const el = C.el; if (!el) return
    if (C.erro) {
      el.innerHTML = semBanco(C.erro)
        ? `<div class="cm-vazio">${ic('clock')}<b>Comunicados em instalação</b>Fica disponível assim que a atualização do banco for aplicada.</div>`
        : `<div class="cm-vazio cm-erro" role="alert">${ic('alert')}Não foi possível carregar os comunicados. ${esc(C.erro.message || '')}</div>`
      return
    }
    const d = C.dados
    if (!d.pode_enviar) C.vista = 'recebidos'
    const pend = d.pendentes || 0
    const seg = d.pode_enviar ? `<div class="seg" role="tablist">
        <button class="${C.vista === 'recebidos' ? 'on' : ''}" data-cm-vista="recebidos">${ic('mail', 's')}Para mim${pend ? ` <span class="cm-n">${pend}</span>` : ''}</button>
        <button class="${C.vista === 'gerir' ? 'on' : ''}" data-cm-vista="gerir">${ic('send', 's')}Enviados e rascunhos</button></div>` : ''
    el.innerHTML = `<div class="cm-painel">
      <div class="cm-topo">${seg}<span class="sp"></span>
        ${d.pode_enviar ? `<button class="btn btn-pri" data-cm-acao="novo">${ic('megafone', 's')}Novo comunicado</button>` : ''}</div>
      <div id="cm-corpo">${C.vista === 'gerir' ? listaGerir(d.gerir || []) : listaRecebidos(d.recebidos || [])}</div></div>`
  }

  function listaRecebidos (rs) {
    const vis = C.filtro === 'pendentes' ? rs.filter(r => !r.ciente_em) : rs
    const filtro = `<div class="cm-filtro"><label><input type="radio" name="cm-f" value="pendentes" ${C.filtro === 'pendentes' ? 'checked' : ''}> Aguardando minha ciência</label>
      <label><input type="radio" name="cm-f" value="todos" ${C.filtro === 'todos' ? 'checked' : ''}> Todos (${rs.length})</label></div>`
    if (!vis.length) return filtro + `<div class="cm-vazio">${ic('checks')}<b>${rs.length ? 'Tudo em dia' : 'Nenhum comunicado'}</b>${rs.length ? 'Você deu ciência de todos os comunicados.' : 'Os comunicados da gestão aparecem aqui.'}</div>`
    return filtro + `<div class="cm-lista">${vis.map(r => `
      <button class="cm-item ${r.ciente_em ? '' : 'cm-novo'}" data-cm-abrir="${r.id}">
        <span class="cm-ic">${ic('megafone')}</span>
        <span class="cm-txt"><b>${esc(r.titulo)}</b>
          <small><span class="mono">${esc(r.codigo || '')}</span> · ${esc(r.remetente || '')} · ${esc(dCurta(r.enviado_em))}${r.n_anexos ? ` · ${ic('attach', 's')}${r.n_anexos}` : ''}${r.retifica ? ` · retifica ${esc(r.retifica)}` : ''}${r.retificado ? ' · <span class="cm-aviso">retificado</span>' : ''}</small></span>
        ${r.ciente_em ? `<span class="status st-done">Ciente</span>` : `<span class="status st-review">Dar ciência</span>`}
      </button>`).join('')}</div>`
  }

  function listaGerir (rs) {
    if (!rs.length) return `<div class="cm-vazio">${ic('megafone')}<b>Nenhum comunicado ainda</b>Use "Novo comunicado" para escrever o primeiro.</div>`
    return `<div class="cm-tabela"><table><thead><tr><th>Comunicado</th><th>Situação</th><th>Ciência</th><th>E-mails</th></tr></thead><tbody>
      ${rs.map(r => { const s = situacaoG(r); const env = r.situacao === 'enviado'
        return `<tr tabindex="0" data-cm-abrir="${r.id}">
          <td><b>${esc(r.titulo)}</b><div class="fraco"><span class="mono">${esc(r.codigo || '')}</span> · ${esc(r.autor || '')}${r.retifica ? ' · retifica ' + esc(r.retifica) : ''}</div></td>
          <td><span class="status st-${s.cls}">${esc(s.txt)}</span></td>
          <td>${env ? `<div class="cm-cien"><b>${r.cientes}</b> de ${r.total}<span class="bar"><i style="width:${pct(r.cientes, r.total)}%"></i></span></div><div class="fraco">${r.lidos} leram</div>` : `<span class="fraco">${r.total} destinatário(s)</span>`}</td>
          <td>${env ? (r.fila ? `<span class="fraco">${r.fila} na fila</span>` : '') + (r.falhas ? ` <span class="cm-aviso">${r.falhas} com falha</span>` : '') + (!r.fila && !r.falhas ? '<span class="fraco">Enviados</span>' : '') : ''}</td></tr>` }).join('')}
      </tbody></table></div>`
  }

  // ── Janela ──────────────────────────────────────────────────────────────────────────────────────────────────
  let origemFoco = null
  function janela (html, largo) {
    let ov = document.getElementById('cm-ov')
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'cm-ov'; ov.className = 'tk-overlay cm-ov'
      ov.addEventListener('mousedown', e => { if (e.target === ov) fechar() })
      document.body.appendChild(ov)
    }
    if (!ov.classList.contains('on')) origemFoco = document.activeElement
    ov.innerHTML = `<div class="tk-dlg cm-dlg ${largo ? 'cm-largo' : ''}" role="dialog" aria-modal="true" aria-labelledby="cm-tit">${html}</div>`
    ov.classList.add('on')
    const f = ov.querySelector('[data-cm-foco]') || ov.querySelector('button,input,textarea,select,a[href]')
    if (f) setTimeout(() => f.focus(), 30)
    return ov
  }
  function fechar (forcar) {
    const ov = document.getElementById('cm-ov'); if (!ov || !ov.classList.contains('on')) return
    if (!forcar && C.E && C.E.sujo && !confirm('Fechar sem salvar as alterações?')) return
    ov.classList.remove('on'); ov.innerHTML = ''; C.E = null; C.det = null
    if (origemFoco && document.body.contains(origemFoco)) origemFoco.focus()
  }
  document.addEventListener('keydown', e => {
    const ov = document.getElementById('cm-ov'); if (!ov || !ov.classList.contains('on')) return
    if (document.querySelector('#tk-dlg.on')) return
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar() }
    if (e.key === 'Tab') {
      const fs = [...ov.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea,select,a[href],[tabindex="0"]')].filter(x => x.offsetParent)
      if (!fs.length) return
      const a = fs[0], z = fs[fs.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
  }, true)

  // ── Detalhe ─────────────────────────────────────────────────────────────────────────────────────────────────
  async function abrir (id) {
    const { data, error } = await db.rpc('fn_comunicado_detalhe', { p_tarefa: id })
    if (error) { toast(msgErro(error), 'error'); return }
    C.det = data; C.detFiltro = 'todos'
    if (data.eu && !data.eu.lido_em) db.rpc('fn_comunicado_marcar_lido', { p_tarefa: id }).then(() => atualizar())
    desenharDetalhe()
  }

  function desenharDetalhe () {
    const d = C.det; if (!d) return
    const s = situacaoG(d)
    const anexos = (d.anexos || []).map(a => `<a href="#" class="tag anexo" data-arquivo="${esc(a.url)}" title="${esc(a.nome)}">${ic('attach')}<span class="anexo-nm">${esc(a.nome)}</span>${a.tamanho ? `<small class="fraco">${mb(a.tamanho)}</small>` : ''}</a>`).join('')
    const minha = d.eu ? (d.eu.ciente_em
      ? `<div class="cm-ciente-ok">${ic('check')}Você deu ciência em ${esc(dh(d.eu.ciente_em))}.</div>`
      : `<div class="cm-ciente"><div><b>Este comunicado pede a sua ciência.</b><span class="fraco">Confirme que leu e está ciente do conteúdo.</span></div>
          <button class="btn btn-pri" data-cm-acao="ciente" data-cm-foco>${ic('check', 's')}Estou ciente</button></div>`) : ''
    const ret = d.retifica ? `<div class="cm-ref">${ic('info', 's')}Este comunicado retifica <a href="#" data-cm-abrir="${d.retifica.id}">${esc(d.retifica.codigo || '')} — ${esc(d.retifica.titulo)}</a>.</div>` : ''
    const retPor = (d.retificacoes || []).map(r => `<div class="cm-ref cm-aviso">${ic('alert', 's')}Retificado por <a href="#" data-cm-abrir="${r.id}">${esc(r.codigo || '')} — ${esc(r.titulo)}</a> em ${esc(dCurta(r.enviado_em))}.</div>`).join('')
    const quando = d.situacao === 'enviado' ? `Enviado por ${esc(d.remetente || '')} em ${esc(dh(d.enviado_em))}`
      : d.situacao === 'agendado' ? `Agendado para ${esc(dh(d.enviar_em))} · escrito por ${esc(d.autor || '')}`
        : d.situacao === 'cancelado' ? `Cancelado em ${esc(dh(d.cancelado_em))}` : `Rascunho de ${esc(d.autor || '')}`
    janela(`<div class="tk-dlg-h"><div><div class="cm-sobre">${ic('megafone', 's')}Comunicado <span class="mono">${esc(d.codigo || '')}</span>
        ${d.gestor ? `<span class="status st-${s.cls}">${esc(s.txt)}</span>` : ''}</div>
        <h3 id="cm-tit">${esc(d.titulo)}</h3><div class="cf-sub">${quando}</div></div>
        <button class="x" data-cm-acao="fechar" aria-label="Fechar">${ic('x')}</button></div>
      <div class="tk-dlg-b">
        ${minha}${ret}${retPor}
        ${d.situacao === 'cancelado' && d.cancelado_motivo ? `<div class="cm-ref cm-aviso">Motivo do cancelamento: ${esc(d.cancelado_motivo)}</div>` : ''}
        <div class="cm-msg">${textoHtml(d.mensagem)}</div>
        ${anexos ? `<div><div class="cm-rot">Anexos</div><div class="cm-anexos">${anexos}</div></div>` : ''}
        ${d.gestor ? blocoGestao(d) : ''}
      </div>
      <div class="cm-rod">${botoesDetalhe(d)}</div>`, !!d.gestor)
  }

  function blocoGestao (d) {
    const ds = d.destinatarios || []
    if (d.situacao !== 'enviado') {
      return `<div><div class="cm-rot">Destinatários (${ds.length})</div><div class="cm-chips">${ds.slice(0, 60).map(x => `<span class="tag">${esc(x.nome)}<small class="fraco">${esc(TIPO[x.tipo] || '')}</small></span>`).join('')}${ds.length > 60 ? `<span class="fraco">e mais ${ds.length - 60}</span>` : ''}</div></div>`
    }
    const cientes = ds.filter(x => x.ciente_em).length, lidos = ds.filter(x => x.lido_em).length
    const fila = ds.filter(x => x.email_pendente).length, falha = ds.filter(x => x.email_erro).length
    const vis = C.detFiltro === 'faltam' ? ds.filter(x => !x.ciente_em) : C.detFiltro === 'falha' ? ds.filter(x => x.email_erro) : ds
    const emailTxt = x => x.email_pendente ? '<span class="fraco">Na fila</span>'
      : x.email_erro ? `<span class="cm-aviso" title="${esc(x.email_erro)}">Falhou</span>`
        : x.email_enviado_em ? `<span class="fraco">${esc(dCurta(x.email_enviado_em))}${x.email_envios > 1 ? ` (${x.email_envios}×)` : ''}</span>` : '<span class="fraco">—</span>'
    return `<div class="cm-kpis">
        <div><b>${ds.length}</b><span>destinatários</span></div>
        <div><b>${lidos}</b><span>leram</span></div>
        <div><b class="cm-ok">${cientes}</b><span>deram ciência (${pct(cientes, ds.length)}%)</span></div>
        <div><b${ds.length - cientes ? ' class="cm-aviso"' : ''}>${ds.length - cientes}</b><span>faltam</span></div>
        <div><b>${fila}</b><span>e-mails na fila</span></div>
        <div><b${falha ? ' class="cm-aviso"' : ''}>${falha}</b><span>e-mails com falha</span></div>
      </div>
      <div class="cm-filtro">${[['todos', 'Todos'], ['faltam', `Sem ciência (${ds.length - cientes})`], ['falha', `E-mail com falha (${falha})`]].map(([k, r]) =>
        `<label><input type="radio" name="cm-df" value="${k}" ${C.detFiltro === k ? 'checked' : ''}> ${r}</label>`).join('')}</div>
      <div class="cm-tabela"><table><thead><tr><th>Pessoa</th><th>E-mail</th><th>Leu</th><th>Ciência</th></tr></thead><tbody>
        ${vis.map(x => `<tr><td><b>${esc(x.nome)}</b><div class="fraco">${esc(TIPO[x.tipo] || '')}${x.email ? ' · ' + esc(x.email) : ' · sem e-mail'}</div></td>
          <td>${emailTxt(x)}</td><td>${x.lido_em ? esc(dCurta(x.lido_em)) : '<span class="fraco">—</span>'}</td>
          <td>${x.ciente_em ? `<span class="cm-ok">${ic('check', 's')}${esc(dCurta(x.ciente_em))}</span><div class="fraco">${x.ciente_origem === 'link' ? 'pelo link do e-mail' : 'na plataforma'}</div>` : '<span class="cm-aviso">Aguardando</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="fraco">Ninguém neste filtro.</td></tr>'}
      </tbody></table></div>
      ${d.lembretes ? `<div class="fraco">${d.lembretes} lembrete(s) enviado(s); o último em ${esc(dh(d.ultimo_lembrete_em))}.</div>` : ''}`
  }

  function botoesDetalhe (d) {
    const b = []
    if (d.gestor && d.situacao === 'enviado') {
      const faltam = (d.destinatarios || []).filter(x => !x.ciente_em).length
      b.push(`<button class="btn btn-sec" data-cm-acao="csv">${ic('down', 's')}Lista (CSV)</button>`)
      if (faltam) b.push(`<button class="btn btn-sec" data-cm-acao="lembrar">${ic('mail', 's')}Lembrar quem falta (${faltam})</button>`)
      b.push(`<button class="btn btn-sec" data-cm-acao="retificar">${ic('pencil', 's')}Retificar</button>`)
    }
    if (d.pode_editar) {
      b.push(`<button class="btn btn-danger" data-cm-acao="cancelar">Cancelar comunicado</button>`)
      if (d.situacao === 'agendado') b.push(`<button class="btn btn-sec" data-cm-acao="desagendar">${ic('clock', 's')}Voltar para rascunho</button>`)
      b.push(`<button class="btn btn-pri" data-cm-acao="editar">${ic('pencil', 's')}Editar</button>`)
    }
    return `<span class="sp"></span>${b.join('')}<button class="btn btn-ghost" data-cm-acao="fechar">Fechar</button>`
  }

  function csv () {
    const d = C.det, ds = d.destinatarios || []
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'
    const linhas = [['Pessoa', 'Tipo', 'E-mail', 'E-mail enviado em', 'Leu em', 'Ciência em', 'Ciência por']]
      .concat(ds.map(x => [x.nome, TIPO[x.tipo] || '', x.email || '', x.email_enviado_em ? dh(x.email_enviado_em) : (x.email_erro ? 'falhou: ' + x.email_erro : ''),
        x.lido_em ? dh(x.lido_em) : '', x.ciente_em ? dh(x.ciente_em) : '', x.ciente_em ? (x.ciente_origem === 'link' ? 'link do e-mail' : 'plataforma') : '']))
    const blob = new Blob(['﻿' + linhas.map(l => l.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob)
    a.download = `comunicado-${(d.codigo || 'sem-codigo').toLowerCase()}-ciencia.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  async function acaoDetalhe (acao, btn) {
    const d = C.det
    if (acao === 'fechar') return fechar()
    if (acao === 'csv') return csv()
    if (acao === 'ciente') {
      btn.disabled = true
      const { error } = await db.rpc('fn_comunicado_ciente', { p_tarefa: d.id })
      if (error) { btn.disabled = false; toast(msgErro(error), 'error'); return }
      toast('Ciência registrada. Obrigado!', 'success'); await abrir(d.id); atualizar(); return
    }
    if (acao === 'lembrar') {
      btn.disabled = true
      const { data, error } = await db.rpc('fn_comunicado_lembrar', { p_tarefa: d.id })
      if (error) { btn.disabled = false; toast(msgErro(error), 'error'); return }
      toast(`Lembrete a caminho de ${data} pessoa(s).`, 'success'); await abrir(d.id); atualizar(); return
    }
    if (acao === 'desagendar') {
      const { error } = await db.rpc('fn_comunicado_voltar_rascunho', { p_tarefa: d.id })
      if (error) { toast(msgErro(error), 'error'); return }
      toast('Agendamento desfeito: voltou para rascunho.', 'success'); await abrir(d.id); atualizar(); return
    }
    if (acao === 'cancelar') {
      const motivo = prompt('Por que cancelar este comunicado? (pelo menos 10 caracteres)')
      if (motivo == null) return
      const { error } = await db.rpc('fn_comunicado_cancelar', { p_tarefa: d.id, p_motivo: motivo })
      if (error) { toast(msgErro(error), 'error'); return }
      toast('Comunicado cancelado.', 'success'); await abrir(d.id); atualizar(); return
    }
    if (acao === 'editar') return editar(d)
    if (acao === 'retificar') return editar(null, { retifica: d })
  }

  // ── Editor ──────────────────────────────────────────────────────────────────────────────────────────────────
  async function editar (det, opts = {}) {
    await apoio()
    const base = det || opts.retifica
    const ds = (base && base.destinatarios) || null
    const usuarios = new Set(ds ? ds.filter(x => x.usuario_id).map(x => x.usuario_id)
      : C.usuarios.filter(u => u.perfil !== 'consultor_externo').map(u => u.id))
    const fornecedores = new Set(ds ? ds.filter(x => x.fornecedor_id).map(x => x.fornecedor_id) : [])
    C.E = {
      id: det ? det.id : null, retifica: opts.retifica ? opts.retifica.id : null,
      titulo: det ? det.titulo : opts.retifica ? 'Retificação: ' + opts.retifica.titulo : '',
      mensagem: det ? (det.mensagem || '') : '',
      anexos: det ? (det.anexos || []) : [], usuarios, fornecedores,
      modo: det && det.situacao === 'agendado' ? 'agendar' : 'agora',
      quando: det && det.enviar_em ? localInput(det.enviar_em) : '',
      busca: '', buscaF: '', abertoU: false, abertoC: false, confirmar: false, sujo: false, ocupado: false,
    }
    desenharEditor()
  }
  // timestamptz → valor de <input type=datetime-local> no horário do aparelho
  function localInput (ts) { const d = new Date(ts); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }

  const internos = () => C.usuarios.filter(u => u.perfil !== 'consultor_externo')
  const consultores = () => C.usuarios.filter(u => u.perfil === 'consultor_externo')
  const totalDest = () => C.E.usuarios.size + C.E.fornecedores.size

  function grupoPessoas (chave, titulo, lista, aberto, dica) {
    const E = C.E, marcados = lista.filter(u => E.usuarios.has(u.id)).length
    const q = semAcento(E.busca)
    const vis = q ? lista.filter(u => semAcento(u.nome_completo + ' ' + (PERFIL[u.perfil] || '')).includes(q)) : lista
    const todos = marcados === lista.length && lista.length > 0
    return `<div class="cm-grupo">
      <div class="cm-grupo-h">
        <label class="cm-chk"><input type="checkbox" data-cm-todos="${chave}" ${todos ? 'checked' : ''} ${lista.length ? '' : 'disabled'}>
          <b>${titulo}</b></label><span class="fraco">${marcados} de ${lista.length}</span><span class="sp"></span>
        <button class="btn btn-ghost btn-sm" data-cm-abrirgrupo="${chave}" aria-expanded="${aberto}">${aberto ? 'Fechar a lista' : 'Escolher pessoas'}${ic('chev', 's')}</button></div>
      ${dica ? `<div class="dica">${dica}</div>` : ''}
      ${aberto ? `<div class="cm-pessoas">${vis.map(u => `<label class="cm-chk"><input type="checkbox" data-cm-u="${u.id}" ${E.usuarios.has(u.id) ? 'checked' : ''}>
          <span>${esc(u.nome_completo)} <small class="fraco">${esc(PERFIL[u.perfil] || u.perfil)}${u.email ? '' : ' · sem e-mail (só o sino)'}</small></span></label>`).join('') || '<span class="fraco">Ninguém com esse nome.</span>'}</div>` : ''}
    </div>`
  }

  function desenharEditor () {
    const E = C.E
    const tamanho = E.anexos.reduce((a, x) => a + (x.tamanho || 0), 0)
    const q = semAcento(E.buscaF)
    const fEsc = C.fornecedores.filter(f => E.fornecedores.has(f.id))
    const fSug = q.length >= 2 ? C.fornecedores.filter(f => !E.fornecedores.has(f.id) && semAcento(f.nome).includes(q)).slice(0, 8) : []
    const n = totalDest()
    const minimo = localInput(Date.now() + 5 * 60000)
    const tituloJ = E.id ? 'Editar comunicado' : E.retifica ? 'Retificar comunicado' : 'Novo comunicado'
    janela(`<div class="tk-dlg-h"><div><div class="cm-sobre">${ic('megafone', 's')}${tituloJ}</div>
        <h3 id="cm-tit">${esc(E.titulo || 'Sem assunto')}</h3>
        <div class="cf-sub">Todo comunicado pede ciência: cada pessoa confirma pela plataforma ou pelo link do e-mail.</div></div>
        <button class="x" data-cm-acao="fechar" aria-label="Fechar">${ic('x')}</button></div>
      <div class="tk-dlg-b">
        <div class="fld"><label for="cm-f-tit">Assunto</label><input type="text" id="cm-f-tit" maxlength="200" value="${esc(E.titulo)}" data-cm-foco placeholder="Ex.: Recesso de fim de ano"></div>
        <div class="fld"><label for="cm-f-msg">Mensagem</label><textarea id="cm-f-msg" rows="9" maxlength="20000" placeholder="Escreva o comunicado. Deixe uma linha em branco entre os parágrafos.">${esc(E.mensagem)}</textarea></div>
        <div class="fld"><label>Anexos <span class="opc">até 15 MB no total — vão junto no e-mail</span></label>
          <div class="cm-anexos">${E.anexos.map(a => `<span class="tag anexo"><a href="#" data-arquivo="${esc(a.url)}">${ic('attach')}<span class="anexo-nm">${esc(a.nome)}</span></a><small class="fraco">${mb(a.tamanho || 0)}</small>
            <button class="x" data-cm-tirar="${a.id}" aria-label="Tirar ${esc(a.nome)}">${ic('x', 's')}</button></span>`).join('')}
            <label class="btn btn-ghost btn-sm">${ic('attach', 's')}Anexar arquivo<input type="file" id="cm-f-arq" multiple hidden></label>
            <span class="fraco" id="cm-arq-st">${E.anexos.length ? mb(tamanho) + ' de 15 MB' : ''}</span></div></div>
        <div class="fld"><label>Destinatários</label>
          <label class="search cm-busca">${ic('search', 's')}<input id="cm-f-busca" placeholder="Procurar pessoa pelo nome" value="${esc(E.busca)}"></label>
          ${grupoPessoas('internos', 'Usuários da plataforma', internos(), E.abertoU || !!E.busca, '')}
          ${grupoPessoas('consultores', 'Consultores externos', consultores(), E.abertoC || !!E.busca, 'Ficam de fora, a não ser que você marque.')}
          <div class="cm-grupo"><div class="cm-grupo-h"><b>Fornecedores</b><span class="fraco">${fEsc.length} escolhido(s) · recebem no e-mail do cadastro</span></div>
            <div class="cm-chips">${fEsc.map(f => `<span class="tag">${esc(f.nome)}<button class="x" data-cm-tirarf="${f.id}" aria-label="Tirar ${esc(f.nome)}">${ic('x', 's')}</button></span>`).join('')}</div>
            <label class="search">${ic('search', 's')}<input id="cm-f-forn" placeholder="Procurar fornecedor (só os com e-mail)" value="${esc(E.buscaF)}"></label>
            ${fSug.length ? `<div class="cm-sug">${fSug.map(f => `<button class="btn btn-ghost btn-sm" data-cm-addf="${f.id}">${ic('plus', 's')}${esc(f.nome)}</button>`).join('')}</div>` : ''}</div>
        </div>
        <div class="fld"><label>Quando enviar</label>
          <div class="cm-filtro"><label><input type="radio" name="cm-quando" value="agora" ${E.modo === 'agora' ? 'checked' : ''}> Agora</label>
            <label><input type="radio" name="cm-quando" value="agendar" ${E.modo === 'agendar' ? 'checked' : ''}> Agendar</label>
            ${E.modo === 'agendar' ? `<input type="datetime-local" class="inp" id="cm-f-quando" min="${minimo}" value="${esc(E.quando)}">` : ''}</div>
          ${E.modo === 'agendar' ? '<div class="dica">Sai sozinho no horário escolhido (até 90 dias). Até lá dá para editar ou voltar para rascunho.</div>' : ''}</div>
      </div>
      <div class="cm-rod">${E.confirmar
        ? `<span class="cm-conf">${E.modo === 'agendar' ? `Agendar para <b>${esc(E.quando ? dh(new Date(E.quando).toISOString()) : '')}</b>` : 'Enviar <b>agora</b>'} para <b>${n} ${n === 1 ? 'pessoa' : 'pessoas'}</b>? Depois de enviado, o comunicado não muda.</span>
           <span class="sp"></span><button class="btn btn-ghost" data-cm-acao="voltar">Voltar</button>
           <button class="btn btn-pri" data-cm-acao="confirmar" ${E.ocupado ? 'disabled' : ''}>${ic('send', 's')}${E.modo === 'agendar' ? 'Confirmar agendamento' : 'Confirmar envio'}</button>`
        : `<span class="fraco">Vai para <b>${n}</b> ${n === 1 ? 'pessoa' : 'pessoas'}</span><span class="sp"></span>
           <button class="btn btn-ghost" data-cm-acao="fechar">Fechar</button>
           <button class="btn btn-sec" data-cm-acao="teste" ${E.ocupado ? 'disabled' : ''}>${ic('mail', 's')}Enviar teste para mim</button>
           <button class="btn btn-sec" data-cm-acao="salvar" ${E.ocupado ? 'disabled' : ''}>Salvar rascunho</button>
           <button class="btn btn-pri" data-cm-acao="enviar" ${E.ocupado ? 'disabled' : ''}>${ic('send', 's')}${E.modo === 'agendar' ? 'Agendar envio' : 'Enviar'}</button>`}</div>`, true)
    const ov = document.getElementById('cm-ov')
    const msg = ov.querySelector('#cm-f-msg'); if (msg) { msg.style.height = 'auto'; msg.style.height = Math.min(420, Math.max(180, msg.scrollHeight)) + 'px' }
  }

  // lê os campos digitados (sem redesenhar)
  function lerCampos () {
    const E = C.E, ov = document.getElementById('cm-ov'); if (!E || !ov) return
    const t = ov.querySelector('#cm-f-tit'); if (t) E.titulo = t.value
    const m = ov.querySelector('#cm-f-msg'); if (m) E.mensagem = m.value
    const w = ov.querySelector('#cm-f-quando'); if (w) E.quando = w.value
  }
  function redesenharMantendo (seletorFoco) {
    lerCampos(); desenharEditor()
    if (seletorFoco) { const el = document.querySelector('#cm-ov ' + seletorFoco); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length) } }
  }

  async function salvar (silencioso) {
    const E = C.E; lerCampos()
    const { data, error } = await db.rpc('fn_comunicado_salvar', {
      p_tarefa: E.id, p_titulo: E.titulo, p_mensagem: E.mensagem,
      p_usuarios: [...E.usuarios], p_fornecedores: [...E.fornecedores], p_retifica: E.id ? null : E.retifica,
    })
    if (error) { toast(msgErro(error), 'error'); return false }
    E.id = data; E.sujo = false
    if (!silencioso) toast('Rascunho salvo.', 'success')
    atualizar()
    return true
  }

  async function anexar (files) {
    const E = C.E
    if (!E.id) { lerCampos(); if ((E.titulo || '').trim().length < 3) { toast('Escreva o assunto antes de anexar (o rascunho é salvo junto).', 'warning'); return } if (!await salvar(true)) return }
    let total = E.anexos.reduce((a, x) => a + (x.tamanho || 0), 0)
    const st = document.getElementById('cm-arq-st')
    for (const f of [...files]) {
      if (!f.size) { toast(`${f.name}: arquivo vazio.`, 'error'); continue }
      if (total + f.size > LIMITE) { toast(`${f.name} passa do limite de 15 MB no total.`, 'error'); continue }
      if (st) st.textContent = 'Enviando ' + f.name + '…'
      const path = `${E.id}/${Date.now()}_${f.name.replace(/[^\w.\-]+/g, '_')}`
      const up = await db.storage.from('tarefas-anexos').upload(path, f, { upsert: false })
      if (up.error) { toast('Falha no envio de ' + f.name + ': ' + up.error.message, 'error'); continue }
      const url = db.storage.from('tarefas-anexos').getPublicUrl(path).data.publicUrl
      const { data, error } = await db.from('tarefa_anexos').insert({
        tarefa_id: E.id, arquivo_url: url, arquivo_nome: f.name, mime: f.type || null, tamanho: f.size, enviado_por: (appState.usuario || {}).id,
      }).select('id').single()
      if (error) { toast(msgErro(error), 'error'); try { await db.storage.from('tarefas-anexos').remove([path]) } catch (e) {} continue }
      E.anexos.push({ id: data.id, nome: f.name, url, tamanho: f.size }); total += f.size
    }
    redesenharMantendo()
  }
  async function tirarAnexo (id) {
    const E = C.E, a = E.anexos.find(x => x.id === id); if (!a) return
    const { error } = await db.from('tarefa_anexos').delete().eq('id', id)
    if (error) { toast(msgErro(error), 'error'); return }
    const rel = (a.url || '').split('/tarefas-anexos/')[1]
    if (rel) { try { await db.storage.from('tarefas-anexos').remove([decodeURIComponent(rel)]) } catch (e) {} }
    E.anexos = E.anexos.filter(x => x.id !== id); redesenharMantendo()
  }

  function validar () {
    const E = C.E; lerCampos()
    if ((E.titulo || '').trim().length < 3) return ERROS.titulo_curto
    if ((E.mensagem || '').trim().length < 10) return ERROS.mensagem_curta
    if (!totalDest()) return ERROS.sem_destinatarios
    if (E.modo === 'agendar') {
      if (!E.quando) return 'Escolha a data e a hora do envio.'
      const t = new Date(E.quando).getTime()
      if (!(t > Date.now() + 4 * 60000)) return 'O agendamento precisa ser pelo menos 5 minutos à frente.'
      if (t > Date.now() + 90 * 86400000) return ERROS.agendamento_longe
    }
    return null
  }

  async function acaoEditor (acao) {
    const E = C.E
    if (acao === 'fechar') return fechar()
    if (acao === 'salvar') { E.ocupado = true; await salvar(); E.ocupado = false; return redesenharMantendo() }
    if (acao === 'voltar') { E.confirmar = false; return redesenharMantendo() }
    if (acao === 'teste') {
      lerCampos()
      if ((E.titulo || '').trim().length < 3) { toast(ERROS.titulo_curto, 'warning'); return }
      E.ocupado = true; redesenharMantendo()
      if (await salvar(true)) {
        try {
          const { data: { session } } = await db.auth.getSession()
          const r = await fetch(SUPABASE_URL + '/functions/v1/enviar-email-tarefa', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || ''), apikey: SUPABASE_ANON_KEY },
            body: JSON.stringify({ tarefa_id: E.id, evento: 'comunicado_teste' }),
          })
          const j = await r.json().catch(() => ({}))
          if (j.ok) toast(`Teste enviado para ${j.para}.` + (j.nao_anexados && j.nao_anexados.length ? ' Algum anexo ficou de fora.' : ''), 'success')
          else toast('O teste não saiu: ' + (j.error || 'erro no envio'), 'error')
        } catch (e) { toast('O teste não saiu. Verifique a internet.', 'error') }
      }
      E.ocupado = false; return redesenharMantendo()
    }
    if (acao === 'enviar') {
      const erro = validar(); if (erro) { toast(erro, 'warning'); return }
      E.confirmar = true; return redesenharMantendo()
    }
    if (acao === 'confirmar') {
      const erro = validar(); if (erro) { toast(erro, 'warning'); E.confirmar = false; return redesenharMantendo() }
      E.ocupado = true; redesenharMantendo()
      if (!await salvar(true)) { E.ocupado = false; E.confirmar = false; return redesenharMantendo() }
      const quando = E.modo === 'agendar' ? new Date(E.quando).toISOString() : null
      const { data, error } = await db.rpc('fn_comunicado_enviar', { p_tarefa: E.id, p_enviar_em: quando })
      if (error) { toast(msgErro(error), 'error'); E.ocupado = false; E.confirmar = false; return redesenharMantendo() }
      toast(data.situacao === 'agendado' ? `Agendado para ${dh(data.enviar_em)}.` : `Enviado para ${data.destinatarios} pessoa(s). Os e-mails saem em instantes.`, 'success')
      const id = E.id; C.E = null; C.vista = 'gerir'
      await atualizar(); abrir(id)
    }
  }

  // ── Eventos (delegação) ─────────────────────────────────────────────────────────────────────────────────────
  document.addEventListener('click', async e => {
    const alvo = e.target.closest('[data-cm-vista],[data-cm-acao],[data-cm-abrir],[data-cm-abrirgrupo],[data-cm-tirar],[data-cm-tirarf],[data-cm-addf]')
    if (!alvo) return
    const ds = alvo.dataset
    if (ds.cmVista) { C.vista = ds.cmVista; return desenhar() }
    if (ds.cmAbrir) { e.preventDefault(); if (C.E && C.E.sujo && !confirm('Fechar sem salvar as alterações?')) return; C.E = null; return abrir(ds.cmAbrir) }
    if (ds.cmAcao === 'novo') return editar(null)
    if (ds.cmAbrirgrupo) { const E = C.E; if (ds.cmAbrirgrupo === 'internos') E.abertoU = !E.abertoU; else E.abertoC = !E.abertoC; return redesenharMantendo() }
    if (ds.cmTirar) return tirarAnexo(ds.cmTirar)
    if (ds.cmTirarf) { C.E.fornecedores.delete(ds.cmTirarf); C.E.sujo = true; return redesenharMantendo() }
    if (ds.cmAddf) { C.E.fornecedores.add(ds.cmAddf); C.E.buscaF = ''; C.E.sujo = true; return redesenharMantendo('#cm-f-forn') }
    if (ds.cmAcao) return C.E ? acaoEditor(ds.cmAcao) : acaoDetalhe(ds.cmAcao, alvo)
  })
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-cm-abrir]')) abrir(e.target.dataset.cmAbrir)
  })
  document.addEventListener('change', e => {
    const t = e.target
    if (t.name === 'cm-f') { C.filtro = t.value; return desenhar() }
    if (t.name === 'cm-df') { C.detFiltro = t.value; return desenharDetalhe() }
    if (!C.E) return
    if (t.name === 'cm-quando') { C.E.modo = t.value; C.E.sujo = true; return redesenharMantendo() }
    if (t.dataset.cmU) { t.checked ? C.E.usuarios.add(t.dataset.cmU) : C.E.usuarios.delete(t.dataset.cmU); C.E.sujo = true; return redesenharMantendo() }
    if (t.dataset.cmTodos) {
      const lista = t.dataset.cmTodos === 'internos' ? internos() : consultores()
      lista.forEach(u => t.checked ? C.E.usuarios.add(u.id) : C.E.usuarios.delete(u.id)); C.E.sujo = true; return redesenharMantendo()
    }
    if (t.id === 'cm-f-arq') { const fs = t.files; if (fs && fs.length) anexar(fs) }
  })
  document.addEventListener('input', e => {
    const t = e.target; if (!C.E) return
    if (t.id === 'cm-f-tit' || t.id === 'cm-f-msg' || t.id === 'cm-f-quando') { C.E.sujo = true; return }
    if (t.id === 'cm-f-busca') { C.E.busca = t.value; return redesenharMantendo('#cm-f-busca') }
    if (t.id === 'cm-f-forn') { C.E.buscaF = t.value; return redesenharMantendo('#cm-f-forn') }
  })

  g.Comunicados = { painel, abrir, contador, novo: () => editar(null) }
})(window)
