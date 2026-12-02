// Convidados SEM CADASTRO de uma reunião (Painel de Tarefas) — migração 20261208_reuniao_convidados_lembretes.
// Pessoa de fora (ou fornecedor) entra só com o e-mail: recebe convite de agenda, atualização, cancelamento,
// lembretes (24 h e 1 h antes) e o link pessoal da lista de presença. Nunca recebe acesso à plataforma.
// "Responder" desses e-mails vai para quem criou a reunião. Regras no banco (fn_tarefa_convidados_salvar):
// e-mail de usuário ativo é recusado (entra como participante), até 30 por reunião, fornecedor sem e-mail digitado
// usa o do cadastro (que a tela não mostra). Carregado antes de js/tarefas.js.
;(function () {
  const LIMITE = 30
  const RE_EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const ic = (n, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>` // sprite de pages/tarefas.html
  const fmt = s => s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''

  // estado do formulário aberto
  const C = { tarefa: null, lista: [], ini: '[]', ctx: null, carregado: false }
  const chave = l => JSON.stringify(l.map(x => [x.id || null, (x.email || '').toLowerCase(), x.nome || '', x.fornecedor_id || null]))

  const MSG = {
    'tarefa:convidado_tem_conta': 'Este e-mail é de alguém com cadastro na plataforma: inclua a pessoa como responsável ou observador.',
    'tarefa:fornecedor_sem_email': 'O fornecedor não tem e-mail no cadastro: digite o e-mail de quem vai participar.',
    'tarefa:convidado_email_invalido': 'E-mail inválido',
    'tarefa:convidados_limite': `Limite de ${LIMITE} convidados sem cadastro por reunião.`,
    'tarefa:convidados_so_reuniao': 'Convidados sem cadastro só em tarefa do tipo Reunião.',
    'tarefa:reuniao_encerrada': 'Reunião cancelada ou concluída: os convidados não mudam mais.',
  }
  function traduzir (m) {
    m = String(m || '')
    for (const k of Object.keys(MSG)) if (m.includes(k)) return MSG[k] + (m.split(k + ':')[1] ? ' (' + m.split(k + ':')[1].trim() + ')' : '')
    return m
  }

  // ── formulário ─────────────────────────────────────────────────────────
  function formHtml (t, ctx) {
    C.ctx = ctx; C.tarefa = t ? t.id : null; C.lista = []; C.ini = '[]'; C.carregado = !t
    const mostrar = t && t.tipo === 'reuniao'
    const fornecedores = (ctx.fornecedores() || [])
    return `<div class="fld" id="f-conv-wrap" ${mostrar ? '' : 'hidden'}>
      <label>Convidados sem cadastro <span class="opc">opcional</span>
        <span class="info" title="Pessoas de fora da plataforma, por e-mail. Recebem o convite de agenda, as mudanças, os lembretes (1 dia e 1 hora antes) e o link da lista de presença. Não entram na plataforma. Se responderem ao e-mail, a resposta vai para quem criou a reunião.">${ic('info', 's')}</span></label>
      <div class="cv-chips" id="f-conv-chips"><span class="fraco">${t ? 'Carregando…' : ''}</span></div>
      <div class="cv-add" id="f-conv-add">
        <input type="email" id="f-conv-email" placeholder="e-mail" autocomplete="off" maxlength="160" onkeydown="if(event.key==='Enter'){event.preventDefault();TkConv.adicionar()}">
        <input type="text" id="f-conv-nome" placeholder="Nome (opcional)" maxlength="120" onkeydown="if(event.key==='Enter'){event.preventDefault();TkConv.adicionar()}">
        <select id="f-conv-frn" title="Se a pessoa representa um fornecedor"><option value="">Não é fornecedor</option>${
          fornecedores.map(f => `<option value="${f.id}" data-email="${f.tem_email ? 1 : 0}">Fornecedor: ${E(f.nome)}${f.tem_email ? '' : ' (sem e-mail)'}</option>`).join('')}</select>
        <button type="button" class="pp-add" onclick="TkConv.adicionar()">${ic('plus', 's')}Convidar</button>
      </div>
      <div class="cv-dica">Fornecedor sem e-mail digitado recebe no e-mail do cadastro dele. Quem tem cadastro na plataforma entra como responsável ou observador.</div>
      <div class="cv-erro" id="f-conv-erro" role="alert"></div>
    </div>`
  }

  async function carregar (tarefaId) {
    const { data, error } = await db.rpc('fn_tarefa_convidados_lista', { p_tarefa: tarefaId })
    if (error) throw error
    return (data || []).map(c => ({ id: c.id, email: c.email, nome: c.nome || '', fornecedor_id: c.fornecedor_id, fornecedor: c.fornecedor,
      email_do_cadastro: !!c.email_do_cadastro, convite_enviado_em: c.convite_enviado_em, convite_erro: c.convite_erro }))
  }

  async function iniciar () {
    if (C.tarefa) {
      try { C.lista = await carregar(C.tarefa) } catch (e) { C.lista = []; erro('Não foi possível ler os convidados: ' + e.message) }
      C.ini = chave(C.lista); C.carregado = true
    }
    desenhar()
  }

  function desenhar () {
    const el = document.getElementById('f-conv-chips'); if (!el) return
    el.innerHTML = C.lista.length ? C.lista.map((c, i) => `<span class="pill cv-pill" title="${E(c.email_do_cadastro ? 'E-mail do cadastro do fornecedor' : c.email)}">
        ${ic('mail', 's')}<span class="cv-n">${E(c.nome || (c.email_do_cadastro ? (c.fornecedor || 'Fornecedor') : c.email))}${
          c.nome && !c.email_do_cadastro ? ` <small>${E(c.email)}</small>` : ''}${c.email_do_cadastro ? ' <small class="cv-frn">Fornecedor · e-mail do cadastro</small>'
          : c.fornecedor ? ` <small class="cv-frn">Fornecedor: ${E(c.fornecedor)}</small>` : ''}</span>
        <button type="button" class="btn-icon x" onclick="TkConv.tirar(${i})" title="Retirar convite" aria-label="Retirar convite">${ic('x', 's')}</button></span>`).join('')
      : '<span class="fraco">Nenhum</span>'
  }

  function erro (m) { const e = document.getElementById('f-conv-erro'); if (e) e.textContent = m || '' }

  function adicionar () {
    erro('')
    const g = id => document.getElementById(id)
    const email = g('f-conv-email').value.trim().toLowerCase()
    const nome = g('f-conv-nome').value.trim()
    const sel = g('f-conv-frn'); const fid = sel.value || null
    const fornecedor = fid ? (C.ctx.fornecedores().find(f => f.id === fid) || {}).nome : null
    if (!email && !fid) return erro('Digite o e-mail (ou escolha o fornecedor).')
    if (!email && fid && sel.selectedOptions[0].dataset.email !== '1') return erro(MSG['tarefa:fornecedor_sem_email'])
    if (email && !RE_EMAIL.test(email)) return erro('E-mail inválido.')
    if (email && (C.ctx.usuarios() || []).some(u => (u.email || '').toLowerCase() === email)) return erro(MSG['tarefa:convidado_tem_conta'])
    if (email && C.lista.some(c => (c.email || '').toLowerCase() === email)) return erro('Este e-mail já está convidado.')
    if (!email && C.lista.some(c => c.email_do_cadastro && c.fornecedor_id === fid)) return erro('Este fornecedor já está convidado.')
    if (C.lista.length >= LIMITE) return erro(MSG['tarefa:convidados_limite'])
    C.lista.push({ email: email || null, nome, fornecedor_id: fid, fornecedor, email_do_cadastro: !email })
    g('f-conv-email').value = ''; g('f-conv-nome').value = ''; sel.value = ''
    desenhar(); g('f-conv-email').focus()
  }

  function tirar (i) { C.lista.splice(i, 1); erro(''); desenhar() }

  // tipo mudou no formulário
  function mostrar (tipo) { const w = document.getElementById('f-conv-wrap'); if (w) w.hidden = tipo !== 'reuniao' }

  // grava depois de criar/editar a tarefa; devolve null ou a mensagem de erro
  async function salvar (tarefaId, tipo) {
    if (!C.carregado) return null
    if (tipo !== 'reuniao') return null // trocar o tipo já cancela os convites no banco
    if (chave(C.lista) === C.ini) return null
    const lista = C.lista.map(c => c.id ? { id: c.id, nome: c.nome || null } : { email: c.email, nome: c.nome || null, fornecedor_id: c.fornecedor_id })
    const { error } = await db.rpc('fn_tarefa_convidados_salvar', { p_tarefa: tarefaId, p_lista: lista })
    if (error) return traduzir(error.message)
    return null
  }

  // ── ficha (leitura) ────────────────────────────────────────────────────
  function fichaHtml (t) { return t.tipo === 'reuniao' ? `<div class="grupo" data-conv-tarefa="${t.id}"></div>` : '' }

  async function preencher (el) {
    el.dataset.convFeito = '1'
    let lista = []
    try { lista = await carregar(el.dataset.convTarefa) } catch (_) { el.innerHTML = ''; return }
    if (!lista.length) { el.innerHTML = ''; return }
    el.innerHTML = `<h4>Convidados sem cadastro</h4><div class="lista">${lista.map(c => {
      const sit = c.convite_erro ? `<span class="cv-falha">${ic('alert', 's')}Convite não saiu</span>`
        : c.convite_enviado_em ? `<small>Convite enviado ${E(fmt(c.convite_enviado_em))}</small>` : '<small>Convite na fila de envio</small>'
      return `<div class="row"><span class="k">${ic('mail', 's')}</span><span class="v">
        <b>${E(c.nome || c.fornecedor || c.email)}</b>${c.email && c.nome ? ` <small>${E(c.email)}</small>` : ''}
        ${c.fornecedor ? `<br><small class="cv-frn">${c.nome ? 'Fornecedor: ' + E(c.fornecedor) : 'Fornecedor'}${c.email_do_cadastro ? ' · e-mail do cadastro' : ''}</small>` : ''}
        <br>${sit}</span><span></span></div>`
    }).join('')}<div class="cv-nota">Recebem convite, lembretes e o link da lista de presença por e-mail. Não acessam a plataforma.</div></div>`
  }
  const obs = new MutationObserver(() => document.querySelectorAll('[data-conv-tarefa]:not([data-conv-feito])').forEach(preencher))
  if (document.body) obs.observe(document.body, { childList: true, subtree: true })
  else document.addEventListener('DOMContentLoaded', () => obs.observe(document.body, { childList: true, subtree: true }))

  window.TkConv = { formHtml, iniciar, adicionar, tirar, mostrar, salvar, fichaHtml, traduzir }
})()
