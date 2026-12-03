// comunicado-ciente.js — página pública de ciência dos comunicados (pages/comunicado.html?c=<link pessoal>).
// Abrir mostra o comunicado e registra a leitura (fn_publico_comunicado); o botão registra a ciência
// (fn_publico_comunicado_ciente). O link é assinado no banco; nada é decidido aqui.
;(function () {
  const $ = id => document.getElementById(id)
  const ic = n => `<svg class="ic" aria-hidden="true"><use href="#pa-${n}"/></svg>`
  const anunciar = t => { const a = $('pa-anuncio'); a.textContent = ''; setTimeout(() => { a.textContent = t }, 30) }
  const TZ = { timeZone: 'America/Rio_Branco' }
  const dh = ts => new Date(ts).toLocaleString('pt-BR', { ...TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const textoHtml = t => esc(t || '').replace(/(https?:\/\/[^\s<]+)/g, m => `<a href="${m}" target="_blank" rel="noopener">${m}</a>`)

  ;(function () {
    const pinta = L => { const m = $('pa-marca'); if (!m) return; const it = DimaLogos.lista(L.topo, 'escuro', { altura: 22, tamanho: false }); m.innerHTML = it.join(''); m.style.display = it.length ? '' : 'none' }
    pinta(DimaLogos.agora()); DimaLogos.carregar(db).then(pinta)
  })()

  // o link sai do endereço (histórico, prints de tela, compartilhamento)
  const token = new URLSearchParams(location.search).get('c') || ''
  if (token) { try { history.replaceState(null, '', location.pathname) } catch (e) {} }

  let D = null
  function mensagem (titulo, texto, tipo) {
    $('pa').innerHTML = `<section class="cartao entra"><div class="ok"><div class="marcador">${ic(tipo === 'ok' ? 'ok' : 'alerta')}</div>
      <h2>${esc(titulo)}</h2><p class="suave">${texto}</p></div></section>`
    anunciar(titulo)
  }

  function desenhar () {
    const ax = (D.anexos || [])
    $('pa').innerHTML = `<section class="cartao comunicado entra">
        ${D.codigo ? `<div class="cod">${esc(D.codigo)}</div>` : ''}
        <h2>${esc(D.titulo)}</h2>
        <div class="de">${D.remetente ? 'Enviado por ' + esc(D.remetente) + ' em ' : 'Enviado em '}${esc(dh(D.enviado_em))}</div>
        ${D.retificado ? `<div class="retificado">Este comunicado foi retificado pelo ${esc(D.retificado)}. Confira o novo e-mail.</div>` : ''}
        <div class="msg">${textoHtml(D.mensagem)}</div>
        ${ax.length ? `<ul class="anexos"><li class="suave">Anexos (seguiram no e-mail):</li>${ax.map(n => `<li>${ic('doc')}${esc(n)}</li>`).join('')}</ul>` : ''}
      </section>
      <section class="cartao entra" id="pa-acao">${D.ciente_em
        ? `<div class="ok"><div class="marcador">${ic('ok')}</div><h2>Ciência registrada</h2><p class="suave">Você confirmou a ciência em ${esc(dh(D.ciente_em))}. Não precisa fazer mais nada.</p></div>`
        : `<h2>${D.destinatario ? esc(D.destinatario) + ', confirme' : 'Confirme'} a sua ciência</h2>
           <p class="suave">Ao clicar, fica registrado que você leu e está ciente deste comunicado.</p>
           <button type="button" class="btn" id="pa-ciente">${ic('ok')}Estou ciente</button>
           <div id="pa-erro"></div>`}</section>`
    const b = $('pa-ciente'); if (b) b.addEventListener('click', ciente)
  }

  async function ciente () {
    const b = $('pa-ciente'); b.disabled = true; b.textContent = 'Registrando…'
    const { data, error } = await db.rpc('fn_publico_comunicado_ciente', { p_token: token })
    if (error || !data || data.erro) {
      b.disabled = false; b.innerHTML = ic('ok') + 'Estou ciente'
      $('pa-erro').innerHTML = `<div class="erro">${ic('alerta')}<span>Não foi possível registrar agora. Verifique a internet e tente de novo.</span></div>`
      return
    }
    D.ciente_em = data.ciente_em; desenhar(); anunciar('Ciência registrada')
  }

  async function iniciar () {
    if (!token) return mensagem('Link incompleto', 'Abra o link pelo botão "Confirmar ciência" do e-mail que você recebeu.')
    const { data, error } = await db.rpc('fn_publico_comunicado', { p_token: token })
    if (error) return mensagem('Não foi possível abrir', 'Verifique a internet e tente de novo.')
    if (data && data.erro === 'link_invalido') return mensagem('Link inválido', 'Este link não é válido. Use o botão do e-mail que você recebeu.')
    if (!data || data.erro) return mensagem('Comunicado indisponível', 'Este comunicado não está mais disponível para você.')
    D = data; desenhar()
  }
  iniciar()
})()
