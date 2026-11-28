// ── DIMA · Mapa Interativo — CAR por área (etapa 4) ──────────────────────
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
//
// De onde vêm os imóveis: WFS público do SICAR (sicar:sicar_imoveis_ac), lido
// direto do navegador (o servidor responde com CORS para o site do DIMA).
//   • UC e assentamento: pede o retângulo da área e fica só com o que TOCA o
//     polígono (turf.booleanIntersects). "Incluir o entorno" = o retângulo inteiro.
//   • Município: pelo município do cadastro (cod_municipio_ibge), que é o dado
//     oficial do SICAR. "Incluir o entorno" = retângulo do município (pega
//     também imóveis cadastrados no vizinho que entram nele).
//   • Marcados de outra área: busca pelo código (CQL cod_imovel IN (...)).
// A tela (pages/mapa.html) guarda os imóveis em _carFeatures e desenha com
// _aplicarCamadaCAR(); este módulo só busca e entrega.

const CAR_AREA_ROTULO = { uc: 'Unidade de Conservação', municipio: 'Município', pa: 'Assentamento' }

let _carModo = 'uc'          // 'uc' | 'municipio' | 'pa'
let _carEntorno = false      // true = retângulo inteiro da área
let _carArea = null          // { modo, chave, rotulo, feat }
let _carMunGeo = null        // municípios do Acre (data/municipios_acre.geojson)
let _carAnaliseCancelar = false

const _carCacheArea = new Map() // chave da busca → features[]

function _carEsc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// ── WFS do SICAR ─────────────────────────────────────────────────────────
function _carWfsUrl(extra, inicio, qtd) {
  return `${CAR_WFS_BASE}?service=WFS&version=2.0.0&request=GetFeature`
    + `&typeNames=sicar:sicar_imoveis_ac&outputFormat=application/json`
    + `&count=${qtd}&startIndex=${inicio}&${extra}`
}

async function _carWfsJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(90000) })
  const t = await r.text()
  if (t.trim().startsWith('<')) {
    const m = t.match(/<ows:ExceptionText>([\s\S]*?)<\/ows:ExceptionText>/)
    throw new Error('SICAR: ' + (m ? m[1].trim().slice(0, 160) : 'resposta inesperada (HTTP ' + r.status + ')'))
  }
  if (!r.ok) throw new Error('SICAR respondeu HTTP ' + r.status)
  return JSON.parse(t)
}

// Busca todas as páginas de um filtro (BBOX=… ou CQL_FILTER=…). Páginas em
// paralelo, de 4 em 4; o resultado sai sem repetição (o SICAR não garante a
// ordem entre páginas).
async function carBuscarSICAR(filtro, aoAvancar) {
  const p0 = await _carWfsJson(_carWfsUrl(filtro, 0, CAR_PAGE))
  const total = p0.numberMatched || p0.totalFeatures || (p0.features || []).length
  const feats = [...(p0.features || [])]
  const paginas = Math.ceil(total / CAR_PAGE)
  if (aoAvancar) aoAvancar(1, paginas, total)
  for (let i = 1; i < paginas; i += 4) {
    const lote = []
    for (let k = i; k < Math.min(i + 4, paginas); k++) lote.push(_carWfsJson(_carWfsUrl(filtro, k * CAR_PAGE, CAR_PAGE)))
    const rs = await Promise.all(lote)
    rs.forEach(pg => feats.push(...(pg.features || [])))
    if (aoAvancar) aoAvancar(Math.min(i + 4, paginas), paginas, total)
  }
  const vistos = new Set()
  return feats.filter(f => {
    const c = f.properties?.cod_imovel
    if (!c || !f.geometry || vistos.has(c)) return false
    vistos.add(c); return true
  })
}

// Imóveis pelo código (marcados de outra área). De 40 em 40 (limite da URL).
async function carBuscarPorCodigos(codigos) {
  const lista = [...new Set((codigos || []).filter(c => /^[A-Z]{2}-\d{7}-[0-9A-F]{32}$/i.test(c)))]
  const out = []
  for (let i = 0; i < lista.length; i += 40) {
    const parte = lista.slice(i, i + 40).map(c => `'${c}'`).join(',')
    const j = await _carWfsJson(_carWfsUrl('CQL_FILTER=' + encodeURIComponent(`cod_imovel IN (${parte})`), 0, 100))
    out.push(...(j.features || []))
  }
  return out
}

// ── Áreas ────────────────────────────────────────────────────────────────
async function _carMunicipios() {
  if (_carMunGeo) return _carMunGeo
  const r = await fetch('../data/municipios_acre.geojson')
  if (!r.ok) throw new Error('municípios: HTTP ' + r.status)
  _carMunGeo = await r.json()
  return _carMunGeo
}

// Cache próprio: gravar em _ucGeojson faz a aba de UCs pular a montagem do painel
let _carUcGeo = null
async function _carUcs() {
  if (typeof _ucGeojson !== 'undefined' && _ucGeojson) return _ucGeojson
  if (!_carUcGeo) {
    const r = await fetch('../data/uc_acre.geojson')
    if (!r.ok) throw new Error('UCs: HTTP ' + r.status)
    _carUcGeo = await r.json()
  }
  return _carUcGeo
}
function carUcsCarregadas() { return (typeof _ucGeojson !== 'undefined' && _ucGeojson) || _carUcGeo }

const _carNomeUC = f => f.properties?.nome || f.properties?.name || f.properties?.NOME

async function _carAreaFeat(modo, chave) {
  if (modo === 'uc') {
    const f = ((await _carUcs()).features || []).find(x => _carNomeUC(x) === chave)
    return f ? { feat: f, rotulo: chave } : null
  }
  if (modo === 'municipio') {
    const f = ((await _carMunicipios()).features || []).find(x => String(x.properties?.codibge) === String(chave))
    return f ? { feat: f, rotulo: f.properties.nome } : null
  }
  if (modo === 'pa') {
    const gj = typeof paCarregar === 'function' ? await paCarregar() : null
    const f = (gj?.features || []).find(x => x.properties?.cd_sipra === chave)
    return f ? { feat: f, rotulo: f.properties.nome_completo || f.properties.nome || chave } : null
  }
  return null
}

// ── Seletores do painel ──────────────────────────────────────────────────
async function carPopularSeletor() {
  const sel = document.getElementById('car-sel-area')
  if (!sel) return
  const atual = _carArea && _carArea.modo === _carModo ? _carArea.chave : ''
  let html = ''
  try {
    if (_carModo === 'uc') {
      const nomes = ((await _carUcs()).features || []).map(_carNomeUC).filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'))
      html = '<option value="">Escolha uma UC…</option>' + nomes.map(n => `<option value="${_carEsc(n)}">${_carEsc(n)}</option>`).join('')
    } else if (_carModo === 'municipio') {
      const fs = ((await _carMunicipios()).features || []).slice().sort((a, b) => a.properties.nome.localeCompare(b.properties.nome, 'pt-BR'))
      html = '<option value="">Escolha um município…</option>' + fs.map(f => `<option value="${_carEsc(f.properties.codibge)}">${_carEsc(f.properties.nome)}</option>`).join('')
    } else {
      const gj = typeof paCarregar === 'function' ? await paCarregar() : null
      const grupos = {}
      ;(gj?.features || []).forEach(f => { const p = f.properties || {}; (grupos[p.modalidade || 'Outro'] ||= []).push(p) })
      html = '<option value="">Escolha um assentamento…</option>'
      for (const m of Object.keys(grupos).sort()) {
        const rot = typeof PA_MODALIDADES !== 'undefined' && PA_MODALIDADES[m] ? `${m} — ${PA_MODALIDADES[m]}` : m
        html += `<optgroup label="${_carEsc(rot)}">` + grupos[m].sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
          .map(p => `<option value="${_carEsc(p.cd_sipra || '')}">${_carEsc(p.nome_completo || p.nome)}${p.municipio ? ' · ' + _carEsc(p.municipio) : ''}</option>`).join('') + '</optgroup>'
      }
    }
  } catch (e) {
    html = '<option value="">Lista indisponível: ' + _carEsc(e.message) + '</option>'
  }
  sel.innerHTML = html
  sel.value = atual
  const ent = document.getElementById('car-entorno-txt')
  if (ent) ent.textContent = _carModo === 'municipio'
    ? 'Incluir imóveis de municípios vizinhos que entram no retângulo do município'
    : 'Incluir o entorno (retângulo inteiro da área, não só o que toca o limite)'
}

function carMudarModo(modo) {
  _carModo = modo
  document.querySelectorAll('[data-car-modo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.carModo === modo ? 'true' : 'false'))
  carPopularSeletor()
}

function carMudarEntorno(v) {
  _carEntorno = !!v
  if (_carArea) carCarregarArea(_carArea.modo, _carArea.chave)
}

function carEscolherArea(chave) {
  if (!chave) return
  carCarregarArea(_carModo, chave)
}

function _carStatus(html) {
  const el = document.getElementById('car-status-txt')
  if (el) { el.innerHTML = html; el.style.display = html ? '' : 'none' }
}

// Contagem por tipo do cadastro: em assentamento é comum um CAR do
// assentamento inteiro (AST) com os lotes (IRU) por cima.
function _carTiposHTML(feats) {
  const cont = {}
  feats.forEach(f => { const t = String(f.properties?.tipo_imovel || '—').trim().toUpperCase() || '—'; cont[t] = (cont[t] || 0) + 1 })
  const NOME = { IRU: 'imóvel rural', AST: 'assentamento', PCT: 'povos e comunidades tradicionais' }
  const itens = Object.keys(cont).sort().map(k => `<span class="car-tipo"><b>${cont[k]}</b> ${_carEsc(k)}${NOME[k] ? ' (' + NOME[k] + ')' : ''}</span>`).join('')
  const nota = cont.AST && cont.IRU ? '<div class="car-tipo-nota">AST é o cadastro do assentamento inteiro; os IRU são lotes inscritos dentro dele, por isso se sobrepõem.</div>' : ''
  return itens + nota
}

// ── Carga ────────────────────────────────────────────────────────────────
async function carCarregarArea(modo, chave) {
  if (_carCarregando) return
  const area = await _carAreaFeat(modo, chave)
  if (!area?.feat?.geometry) { _carStatus('Área não encontrada.'); return }
  const chaveCache = `${modo}:${chave}:${_carEntorno ? 'ret' : 'lim'}`
  const tiposEl = document.getElementById('car-tipos')
  const load = document.getElementById('car-loading')

  const fim = (feats, cache) => {
    _carFeatures = feats
    _carArea = { modo, chave, rotulo: area.rotulo, feat: area.feat }
    _carUCAtual = modo === 'uc' ? chave : null
    _carCarregado = true
    _computarAtributosCAR()
    _popularFiltroSubbacia()
    _aplicarCamadaCAR()
    _atualizarContadorPins?.()
    const n = feats.length
    _carStatus(n
      ? `<b>${n.toLocaleString('pt-BR')}</b> imóvel(is) em ${_carEsc(area.rotulo)}${_carEntorno ? ' e entorno' : ''}${cache ? ' (já carregados)' : ''}.`
      : `Nenhum imóvel do CAR em ${_carEsc(area.rotulo)}.${_carEntorno ? '' : ' Experimente incluir o entorno.'}`)
    if (tiposEl) { tiposEl.innerHTML = n && modo === 'pa' ? _carTiposHTML(feats) : ''; tiposEl.style.display = n && modo === 'pa' ? '' : 'none' }
    if (n && _carLayer) { try { mapaL.fitBounds(_carLayer.getBounds(), { padding: [20, 20] }) } catch (e) {} }
    carAtualizarBotaoAnalise()
  }

  if (_carCacheArea.has(chaveCache)) { fim(_carCacheArea.get(chaveCache), true); return }

  _carCarregando = true
  if (load) load.style.display = 'flex'
  _carStatus(`Buscando imóveis em ${_carEsc(area.rotulo)}…`)
  try {
    let filtro
    if (modo === 'municipio' && !_carEntorno) {
      filtro = 'CQL_FILTER=' + encodeURIComponent('cod_municipio_ibge=' + Number(chave))
    } else {
      const [x0, y0, x1, y1] = turf.bbox(area.feat)
      filtro = `BBOX=${x0},${y0},${x1},${y1},EPSG:4326`
    }
    let feats = await carBuscarSICAR(filtro, (p, t, n) => {
      if (t > 1) _carStatus(`Buscando ${n.toLocaleString('pt-BR')} imóveis em ${_carEsc(area.rotulo)}… página ${p} de ${t}`)
    })
    if (modo !== 'municipio' && !_carEntorno) {
      feats = feats.filter(f => { try { return turf.booleanIntersects(f, area.feat) } catch (e) { return false } })
    }
    if (feats.length) _carCacheArea.set(chaveCache, feats)
    await _carregarMarcados()
    fim(feats, false)
  } catch (e) {
    _carStatus('Não foi possível buscar no SICAR: ' + _carEsc(String(e.message || e).slice(0, 160)))
  } finally {
    _carCarregando = false
    if (load) load.style.display = 'none'
  }
}

// Atalho da janela do assentamento ("Ver CARs deste assentamento").
async function carAbrirAssentamento(cdSipra) {
  try { mapaL?.closePopup() } catch (e) {}
  if (typeof toggleLayerBar === 'function' && document.getElementById('mlb-panel-car')?.style.display === 'none') {
    try { toggleLayerBar('car') } catch (e) {}
  }
  const tg = document.getElementById('car-toggle')
  if (tg && !tg.checked) { tg.checked = true; await toggleCamadaCAR(tg) }
  carMudarModo('pa')
  await carPopularSeletor()
  const sel = document.getElementById('car-sel-area'); if (sel) sel.value = cdSipra
  await carCarregarArea('pa', cdSipra)
}

// ── Analisar e marcar todos os carregados ────────────────────────────────
// Diagnóstico (local) + PRODES (rede) de cada imóvel, 3 por vez, e marca
// todos — para o relatório sair completo.
function carAtualizarBotaoAnalise() {
  const b = document.getElementById('car-analisar-todos')
  if (!b) return
  const n = (_carVisiveis || []).length
  b.disabled = !n
  b.querySelector('span').textContent = n ? `Analisar e marcar os ${n.toLocaleString('pt-BR')} visíveis` : 'Analisar e marcar os visíveis'
}

async function carAnalisarMarcarTodos() {
  const feats = (_carVisiveis || []).filter(f => f?.properties?.cod_imovel && f.geometry)
  if (!feats.length) { toast('Nenhum imóvel visível para analisar.', 'warning'); return }
  if (feats.length > 30) {
    const ok = await _carConfirmar(`Analisar e marcar ${feats.length.toLocaleString('pt-BR')} imóveis?`,
      'Cada imóvel consulta o PRODES no INPE. Com muitos imóveis isso leva alguns minutos; dá para interromper e os já analisados ficam marcados.')
    if (!ok) return
  }
  _carAnaliseCancelar = false
  const ov = _carProgressoAbrir(feats.length)
  const feitos = []
  let i = 0, n = 0
  const trabalhador = async () => {
    while (i < feats.length && !_carAnaliseCancelar) {
      const f = feats[i++]
      try { await _iniciarDiagnosticoCAR(f); await _iniciarProdesCAR(f) } catch (e) { /* um imóvel não para o lote */ }
      feitos.push(f); n++
      _carProgresso(ov, n, feats.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, feats.length) }, trabalhador))
  await _carMarcarVarios(feitos)
  ov.remove()
  toast(_carAnaliseCancelar
    ? `Análise interrompida em ${n} de ${feats.length}. Os analisados ficaram marcados.`
    : `${feats.length} imóveis analisados e marcados.`, _carAnaliseCancelar ? 'warning' : 'success')
}

async function _carMarcarVarios(feats) {
  const agora = new Date().toISOString()
  const novos = feats.filter(f => !_carMarcados.has(f.properties.cod_imovel)).map(f => {
    const p = f.properties || {}
    return { cod_imovel: p.cod_imovel, area: parseFloat(p.area) || null, municipio: p.municipio || null, condicao: p.condicao || null, atualizado_em: agora }
  })
  for (let k = 0; k < novos.length; k += 200) {
    const parte = novos.slice(k, k + 200)
    const { error } = await db.from('car_marcados').upsert(parte, { onConflict: 'cod_imovel' })
    if (error) { toast('Erro ao marcar: ' + error.message, 'error'); break }
    parte.forEach(r => _carMarcados.set(r.cod_imovel, r))
  }
  if (_carLayer) _aplicarCamadaCAR()
  _atualizarContadorPins?.()
  _atualizarBtnMarcar?.()
  if (_carDetAba === 'marcados') _renderCarDetBody()
}

function _carProgressoAbrir(total) {
  document.getElementById('car-prog')?.remove()
  const el = document.createElement('div')
  el.id = 'car-prog'
  el.className = 'modal-overlay car-ov'
  el.style.display = 'flex'
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'car-prog-tit')
  el.innerHTML = `<div class="car-prog-caixa">
    <h3 id="car-prog-tit">Analisando imóveis do CAR</h3>
    <p>Diagnóstico e PRODES de cada imóvel. Os analisados ficam marcados.</p>
    <div class="car-prog-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0"><div></div></div>
    <div class="car-prog-rod"><span class="car-prog-txt">0 de ${total}</span>
      <button type="button" class="btn btn-outline btn-close car-btn-txt" onclick="_carAnaliseCancelar=true;this.disabled=true;this.textContent='Interrompendo…'">Interromper</button></div>
  </div>`
  document.body.appendChild(el)
  return el
}

function _carProgresso(el, n, total) {
  const b = el.querySelector('.car-prog-barra')
  b.firstElementChild.style.width = Math.round(n / total * 100) + '%'
  b.setAttribute('aria-valuenow', n)
  el.querySelector('.car-prog-txt').textContent = `${n} de ${total}`
}

// Confirmação em janela própria (sem confirm() do navegador)
function _carConfirmar(titulo, texto) {
  return new Promise(res => {
    const el = document.createElement('div')
    el.className = 'modal-overlay car-ov'
    el.style.display = 'flex'
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true')
    el.innerHTML = `<div class="car-prog-caixa"><h3>${_carEsc(titulo)}</h3><p>${_carEsc(texto)}</p>
      <div class="car-prog-rod" style="justify-content:flex-end;gap:8px">
        <button type="button" class="btn btn-outline btn-close car-btn-txt" data-r="0">Cancelar</button>
        <button type="button" class="btn btn-primary" data-r="1">Continuar</button></div></div>`
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-r]'); if (!b) return
      el.remove(); res(b.dataset.r === '1')
    })
    document.body.appendChild(el)
    el.querySelector('[data-r="1"]').focus()
  })
}
