// ── DIMA · Mapa Interativo — Relatório do CAR (etapa 4) ──────────────────
// Folha A4 padrão (js/folha-a4.js) com mapas desenhados por js/mapa-carta.js.
// Escopo: o imóvel aberto, os marcados ou os visíveis no mapa (até CR_MAX).
// Modo: sintético (uma folha por imóvel) ou detalhado (mais tabelas).
// Fundo: imagem de satélite ou sem fundo. Responsável técnico que assina (opcional).
// Nome do titular: só se a pessoa escolher; vem de fn_car_dados_imovel, que
// registra cada consulta (mapa_dados_pessoais_acessos).
// Código Florestal (D7) e embargos (D9) com dados LIDOS DO SIGUC (monApi →
// Edge Function siguc-dados): ASV do SINAFLOR (sem CPF/CNPJ nem detentor),
// embargos IBAMA/IMAC e focos de calor por ano dentro do imóvel. Ver _crFlorestal.

const CR_MAX = 150
const CR_COR = {
  car: { sat: '#FACC15', sem: '#14532d' },
  area: { sat: '#ffffff', sem: '#0f172a' },
  prodesAnual: '#dc2626',
  prodesHist: '#ea580c',
}
const _crSit = { AT: 'Ativo', PE: 'Pendente', SU: 'Suspenso', CA: 'Cancelado' }
const _crEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const _crN = (v, c = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const _crPct = (v, t) => (t > 0 ? _crN(v / t * 100, 1) + '%' : '—')
const _crData = v => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleDateString('pt-BR') }

function _crSituacao(p) {
  const cod = String(p.status_imovel || '').trim().toUpperCase()
  return _crSit[cod] || p.condicao || '—'
}
function _crClasseMF(mf) {
  if (!mf && mf !== 0) return '—'
  return mf < 1 ? 'Minifúndio (menos de 1 módulo fiscal)' : mf <= 4 ? 'Pequena propriedade (até 4 módulos fiscais)'
    : mf <= 15 ? 'Média propriedade (de 4 a 15 módulos fiscais)' : 'Grande propriedade (mais de 15 módulos fiscais)'
}

// ── Janela de opções ─────────────────────────────────────────────────────
function carRelatorioAbrir(escopo) {
  document.getElementById('cr-opcoes')?.remove()
  const nMarc = _carMarcados.size, nVis = (_carVisiveis || []).length
  const aberto = _carAbertoFeat?.properties?.cod_imovel
  const esc0 = escopo || (aberto ? 'aberto' : nMarc ? 'marcados' : 'visiveis')
  const nome = appState?.usuario?.nome_completo || ''
  const el = document.createElement('div')
  el.id = 'cr-opcoes'
  el.className = 'modal-overlay car-ov'
  el.style.display = 'flex'
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'cr-tit')
  const opc = (v, rot, n, dis) => `<label class="cr-opc${dis ? ' cr-dis' : ''}"><input type="radio" name="cr-escopo" value="${v}" ${v === esc0 && !dis ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${rot}${n != null ? ` <b>${n.toLocaleString('pt-BR')}</b>` : ''}</label>`
  el.innerHTML = `<div class="car-prog-caixa cr-caixa">
    <h3 id="cr-tit">Relatório do CAR</h3>
    <p>Folha A4 com mapa de cada imóvel (grade UTM, escala e localização), PRODES e ZEE. Abre em outra aba para imprimir ou salvar em PDF.</p>
    <fieldset><legend>Quais imóveis</legend>
      ${opc('aberto', 'Imóvel aberto', null, !aberto)}
      ${opc('marcados', 'Marcados', nMarc, !nMarc)}
      ${opc('visiveis', 'Visíveis no mapa', nVis, !nVis)}
      ${nVis > CR_MAX || nMarc > CR_MAX ? `<div class="cr-nota">Até ${CR_MAX} imóveis por relatório.</div>` : ''}
    </fieldset>
    <fieldset><legend>Conteúdo</legend>
      <label class="cr-opc"><input type="radio" name="cr-modo" value="sintetico" checked> Sintético (uma folha por imóvel)</label>
      <label class="cr-opc"><input type="radio" name="cr-modo" value="detalhado"> Detalhado (série do PRODES, diagnóstico e camadas)</label>
      <label class="cr-opc"><input type="radio" name="cr-fundo" value="satelite" checked> Mapa com imagem de satélite</label>
      <label class="cr-opc"><input type="radio" name="cr-fundo" value="sem"> Mapa sem imagem (imprime mais claro)</label>
      <label class="cr-opc"><input type="checkbox" id="cr-titular"> Incluir o titular (nome e CPF/CNPJ mascarado; a consulta fica registrada)</label>
    </fieldset>
    <fieldset><legend>Responsável técnico (opcional)</legend>
      <input type="text" id="cr-resp-nome" placeholder="Nome" value="${_crEsc(nome)}" autocomplete="name">
      <input type="text" id="cr-resp-reg" placeholder="Cargo e registro (ex.: Analista Ambiental · CREA-AC 0000)">
    </fieldset>
    <div class="car-prog-rod" style="justify-content:flex-end;gap:8px">
      <button type="button" class="btn btn-outline btn-close car-btn-txt" onclick="document.getElementById('cr-opcoes').remove()">Cancelar</button>
      <button type="button" class="btn btn-primary" onclick="carRelatorioGerar()">Gerar relatório</button>
    </div></div>`
  document.body.appendChild(el)
  el.querySelector('input[name="cr-escopo"]:checked')?.focus()
}

function _crOpcoes() {
  const v = n => document.querySelector(`input[name="${n}"]:checked`)?.value
  return {
    escopo: v('cr-escopo'), modo: v('cr-modo') || 'sintetico', fundo: v('cr-fundo') || 'satelite',
    titular: !!document.getElementById('cr-titular')?.checked,
    respNome: (document.getElementById('cr-resp-nome')?.value || '').trim(),
    respReg: (document.getElementById('cr-resp-reg')?.value || '').trim(),
  }
}

// ── Gerar ────────────────────────────────────────────────────────────────
let _crCancelar = false

async function carRelatorioGerar() {
  const o = _crOpcoes()
  if (!o.escopo) { toast('Escolha quais imóveis entram no relatório.', 'warning'); return }
  const win = FolhaA4.janela()            // antes de qualquer await (senão o navegador bloqueia)
  if (!win) return
  document.getElementById('cr-opcoes')?.remove()

  let feats = []
  try {
    if (o.escopo === 'aberto' && _carAbertoFeat) feats = [_carAbertoFeat]
    else if (o.escopo === 'visiveis') feats = (_carVisiveis || []).slice(0, CR_MAX)
    else if (o.escopo === 'marcados') {
      const cods = [..._carMarcados.keys()].slice(0, CR_MAX)
      const tem = new Map((_carFeatures || []).map(f => [f.properties?.cod_imovel, f]))
      const faltam = cods.filter(c => !tem.has(c))
      if (faltam.length) (await carBuscarPorCodigos(faltam)).forEach(f => tem.set(f.properties.cod_imovel, f))
      feats = cods.map(c => tem.get(c)).filter(Boolean)
    }
  } catch (e) { toast('Não foi possível buscar os imóveis: ' + e.message, 'error'); try { win.close() } catch (_) {} return }
  feats = feats.filter(f => f?.geometry && f.properties?.cod_imovel)
  if (!feats.length) { toast('Nenhum imóvel para o relatório.', 'warning'); try { win.close() } catch (_) {} return }

  _crCancelar = false
  const ov = _carProgressoAbrir(feats.length)
  ov.querySelector('h3').textContent = 'Montando o relatório do CAR'
  ov.querySelector('p').textContent = 'Mapa, PRODES e ZEE de cada imóvel. Fica pronto em outra aba.'
  ov.querySelector('.btn-close').onclick = function () { _crCancelar = true; this.disabled = true; this.textContent = 'Interrompendo…' }

  // ZEE: recorta uma vez pelo retângulo de todos os imóveis
  let zeePrep = null, zeeFalha = null
  try {
    const gj = typeof zimCarregar === 'function' ? await zimCarregar() : null
    if (!gj) zeeFalha = 'o arquivo do ZEE não carregou'
    else zeePrep = zimPreparar(gj, turf.bbox({ type: 'FeatureCollection', features: feats }))
  } catch (e) { zeeFalha = e.message || String(e) }

  const dados = new Array(feats.length)
  let i = 0, n = 0
  const trabalhador = async () => {
    while (i < feats.length && !_crCancelar) {
      const k = i++
      dados[k] = await _crMontar(feats[k], o, zeePrep, zeeFalha)
      n++; _carProgresso(ov, n, feats.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, feats.length) }, trabalhador))
  ov.remove()
  const prontos = dados.filter(Boolean)
  if (!prontos.length) { try { win.close() } catch (_) {} return }

  const corpo = _crCapa(prontos, o) + prontos.map((d, k) => _crFicha(d, o, k, prontos.length)).join('') + _crAssinatura(o)
  FolhaA4.escrever(win, {
    titulo: prontos.length === 1 ? 'Relatório do imóvel rural (CAR)' : 'Relatório de imóveis rurais (CAR)',
    selo: 'CAR · Mapa Interativo', tema: 'atividades',
    periodo: _carArea ? `${CAR_AREA_ROTULO[_carArea.modo] || 'Área'}: ${_carArea.rotulo}` : '',
    corpo, css: Carta.css + _crCss, nomeArquivo: 'relatorio-car',
  })
  if (_crCancelar) toast(`Relatório com ${prontos.length} de ${feats.length} imóveis (interrompido).`, 'warning')
}

async function _crMontar(f, o, zeePrep, zeeFalha) {
  const p = f.properties || {}, cod = p.cod_imovel
  const area = turf.area(f) / 10000
  let local = null, diag = null, prodes = null
  try { local = await _buscarDadosLocais(cod) } catch (e) {}
  try { diag = _carDiagCache.get(cod) || await _calcularDiagnosticoCAR(f); if (diag && !diag.erro) _carDiagCache.set(cod, diag) } catch (e) {}
  try { prodes = _carProdesCache.get(cod) || await _fetchProdesCAR(f); if (prodes && !prodes.erro) _carProdesCache.set(cod, prodes) } catch (e) {}
  const zee = zeeFalha ? { lista: [], falhou: zeeFalha } : { lista: zimDoImovel(f, zeePrep), falhou: null }
  const siguc = await _crSiguc(f, cod)

  const sat = o.fundo !== 'sem'
  const camadas = []
  const leg = []
  if (_carArea?.feat && _carArea.modo !== 'municipio') {
    camadas.push({ feature: _carArea.feat, tipo: 'linha', cor: sat ? CR_COR.area.sat : CR_COR.area.sem, espessura: 2, tracejado: '8 5' })
    leg.push({ tipo: 'linha', cor: sat ? CR_COR.area.sat : CR_COR.area.sem, tracejado: '6 3', rotulo: `Limite: ${_carArea.rotulo}` })
  }
  if (prodes && !prodes.erro) {
    const h = prodes.historico?.geojsonFeatures || [], a = prodes.anual?.geojsonFeatures || []
    if (h.length) { camadas.push({ features: h, preenchimento: CR_COR.prodesHist, cor: CR_COR.prodesHist, opacidade: 0.5, espessura: 1 }); leg.push({ preenchimento: CR_COR.prodesHist, cor: CR_COR.prodesHist, opacidade: 0.5, rotulo: 'PRODES até 2007' }) }
    if (a.length) { camadas.push({ features: a, preenchimento: CR_COR.prodesAnual, cor: CR_COR.prodesAnual, opacidade: 0.55, espessura: 1 }); leg.push({ preenchimento: CR_COR.prodesAnual, cor: CR_COR.prodesAnual, opacidade: 0.55, rotulo: 'PRODES 2008 em diante' }) }
  }
  const corCar = sat ? CR_COR.car.sat : CR_COR.car.sem
  camadas.push({ feature: f, preenchimento: 'none', cor: corCar, espessura: 3 })
  leg.unshift({ preenchimento: 'none', cor: corCar, rotulo: 'Imóvel (perímetro declarado no CAR)' })

  let mapa = null
  try { mapa = await Carta.mapa({ bbox: turf.bbox(f), larguraMm: 190, alturaMm: o.modo === 'detalhado' ? 115 : 125, fundo: o.fundo, camadas, titulo: 'Mapa do imóvel ' + cod }) } catch (e) { console.warn('carta', e) }
  const d = { f, p, cod, area, local, diag, prodes, zee, mapa, leg, siguc }
  d.florestal = _crFlorestal(d)
  return d
}

// ── Capa / resumo ────────────────────────────────────────────────────────
function _crCapa(ds, o) {
  if (ds.length === 1) return ''
  const areaT = ds.reduce((s, d) => s + (parseFloat(d.p.area) || 0), 0)
  const prodT = ds.reduce((s, d) => s + (d.prodes && !d.prodes.erro ? d.prodes.totalGeral : 0), 0)
  const conta = fn => { const m = {}; ds.forEach(d => { const k = fn(d) || '—'; m[k] = (m[k] || 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1]) }
  const tab = (tit, linhas) => `<div><div class="rep-secao-titulo">${tit}</div><table class="rep-tbl"><thead><tr><th>${tit}</th><th class="c-min" style="text-align:right">Imóveis</th></tr></thead><tbody>
    ${linhas.map(([k, v]) => `<tr><td>${_crEsc(k)}</td><td class="mono" style="text-align:right">${v}</td></tr>`).join('')}</tbody></table></div>`
  return `<div class="rep-secao">
    <div class="rep-stats">
      <div class="rep-stat"><div class="rep-stat-lbl">Imóveis</div><div class="rep-stat-val">${ds.length}</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Área declarada</div><div class="rep-stat-val">${_crN(areaT)} ha</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Desmatamento PRODES nos imóveis</div><div class="rep-stat-val">${_crN(prodT)} ha</div></div>
      <div class="rep-stat"><div class="rep-stat-lbl">Conteúdo</div><div class="rep-stat-val" style="font-size:11pt">${o.modo === 'detalhado' ? 'Detalhado' : 'Sintético'}</div></div>
    </div>
    <div class="cr-3col">
      ${tab('Situação no SICAR', conta(d => _crSituacao(d.p)))}
      ${tab('Município', conta(d => d.p.municipio))}
      ${tab('Tamanho', conta(d => _crClasseMF(parseFloat(d.p.m_fiscal)).split(' (')[0]))}
    </div>
    <div class="rep-secao-titulo">Imóveis do relatório</div>
    <table class="rep-tbl"><thead><tr><th class="c-min">#</th><th>Código do imóvel</th><th>Município</th><th>Situação</th><th class="c-min" style="text-align:right">Área (ha)</th><th class="c-min" style="text-align:right">PRODES (ha)</th></tr></thead><tbody>
      ${ds.map((d, k) => `<tr><td class="mono">${k + 1}</td><td><span class="mono rep-quebra">${_crEsc(d.cod)}</span></td><td>${_crEsc(d.p.municipio || '—')}</td><td>${_crEsc(_crSituacao(d.p))}</td>
        <td class="mono" style="text-align:right">${_crN(d.p.area)}</td><td class="mono" style="text-align:right">${d.prodes && !d.prodes.erro ? _crN(d.prodes.totalGeral) : '—'}</td></tr>`).join('')}
    </tbody></table>
  </div>`
}

// ── Ficha de um imóvel ───────────────────────────────────────────────────
function _crFicha(d, o, k, total) {
  const { p, local } = d
  const l = local || {}
  const mf = parseFloat(p.m_fiscal)
  const linha = (r, v) => v == null || v === '' ? '' : `<tr><th>${r}</th><td>${v}</td></tr>`
  const sicar = `https://consultapublica.car.gov.br/publico/imoveis/index?idImovel=${encodeURIComponent(d.cod)}`
  const ucTxt = p._uc || (_carArea?.modo === 'uc' ? _carArea.rotulo : null)
  const dados = `<table class="rep-tbl cr-dados"><tbody>
    ${linha('Código do imóvel', `<span class="mono rep-quebra">${_crEsc(d.cod)}</span>`)}
    ${linha('Nome do imóvel', l.nom_imovel ? _crEsc(l.nom_imovel) : '')}
    ${o.titular ? linha('Titular', l.nome_compl ? _crEsc(l.nome_compl) + (l.cpf_cnpj_mascara ? ` · <span class="mono">${_crEsc(l.cpf_cnpj_mascara)}</span>` : '') : 'Sem registro local') : ''}
    ${linha('Município', _crEsc(p.municipio || l.nom_munici || '—') + ' / AC')}
    ${linha('Situação no SICAR', `${_crEsc(_crSituacao(p))}${p.condicao && _crSituacao(p) !== p.condicao ? ` — ${_crEsc(p.condicao)}` : ''}`)}
    ${linha('Tipo', _crEsc(p.tipo_imovel || '—'))}
    ${linha('Área declarada', `${_crN(p.area)} ha · polígono ${_crN(d.area)} ha`)}
    ${linha('Módulos fiscais', isNaN(mf) ? '—' : `${_crN(mf, 2)} · ${_crClasseMF(mf)}`)}
    ${linha('Classificação ambiental', l.nome_class ? _crEsc(l.nome_class) : '')}
    ${linha('Unidade de Conservação', ucTxt ? _crEsc(ucTxt) : 'Fora de UC')}
    ${linha('Sub-bacia', p._subbacia ? _crEsc(p._subbacia) : '')}
    ${linha('Inscrição / atualização', `${_crData(p.dat_criacao)} · ${_crData(p.data_atualizacao)}`)}
    ${linha('Consulta pública', `<a href="${sicar}" class="rep-quebra">${_crEsc(sicar)}</a>`)}
  </tbody></table>`

  const mapa = d.mapa ? `<figure class="carta-fig">${d.mapa.svg}${Carta.legendaHTML(d.leg)}
      <figcaption class="carta-fonte">${_crEsc(Carta.fonteTexto(d.mapa.fundoOk ? o.fundo : 'sem', d.mapa.zona))}${d.mapa.fundoOk ? '' : ' A imagem de satélite não carregou; mapa sem fundo.'}</figcaption></figure>`
    : '<p class="cr-aviso">Não foi possível desenhar o mapa deste imóvel.</p>'

  return `<section class="cr-ficha">
    <div class="rep-secao-titulo">Imóvel ${total > 1 ? `${k + 1} de ${total}` : ''} — ${_crEsc(l.nom_imovel || p.municipio || '')}</div>
    ${mapa}
    <div class="cr-2col">${dados}<div>${_crProdesResumo(d)}${o.modo !== 'detalhado' ? _crZeeHTML(d.zee, true) : ''}</div></div>
    ${o.modo === 'detalhado' ? _crZeeHTML(d.zee, false) : ''}
    ${_crFlorestalHTML(d, o.modo === 'detalhado')}
    ${o.modo === 'detalhado' ? _crDetalhes(d) : ''}
    <div class="rep-secao-titulo">Leitura</div>
    <p class="cr-texto">${_crTexto(d)}</p>
  </section>`
}

function _crProdesResumo(d) {
  const pr = d.prodes
  const tit = '<div class="rep-secao-titulo">Desmatamento (PRODES/INPE)</div>'
  if (!pr || pr.erro) return `${tit}<p class="cr-aviso">PRODES não consultado${pr?.erro ? ': ' + _crEsc(pr.erro) : ''}. A falta do dado não significa ausência de desmatamento.</p>`
  const ref = d.area   // o PRODES é medido no polígono: a porcentagem é do polígono, não da área declarada
  const ultimo = pr.anosAnual[pr.anosAnual.length - 1]
  return `${tit}<table class="rep-tbl"><tbody>
    <tr><th>Total no imóvel</th><td class="mono" style="text-align:right">${_crN(pr.totalGeral)} ha · ${_crPct(pr.totalGeral, ref)}</td></tr>
    <tr><th>Até 2007 (acumulado)</th><td class="mono" style="text-align:right">${_crN(pr.historico.totalHa)} ha</td></tr>
    <tr><th>De 2008 em diante</th><td class="mono" style="text-align:right">${_crN(pr.anual.totalHa)} ha</td></tr>
    <tr><th>Último ano com registro</th><td class="mono" style="text-align:right">${ultimo || 'nenhum'}</td></tr>
  </tbody></table>`
}

function _crZeeHTML(z, compacto) {
  const tit = '<div class="rep-secao-titulo">Zoneamento Ecológico-Econômico (ZEE Fase III)</div>'
  const nota = `<p class="cr-nota">${_crEsc(typeof ZIM_SITUACAO !== 'undefined' ? ZIM_SITUACAO : 'ZEE Fase III')}. Área da interseção com o polígono do CAR; orienta, não substitui a análise do imóvel.</p>`
  if (z.falhou) return `${tit}<p class="cr-aviso">ZEE não conferido (${_crEsc(z.falhou)}). Isso não quer dizer que o imóvel esteja fora do ZEE.</p>`
  if (!z.lista.length) return `${tit}<p>O imóvel não cai em nenhuma classe do ZEE.</p>${nota}`
  if (compacto) return `${tit}<table class="rep-tbl"><tbody>${z.lista.slice(0, 4).map(c => `<tr><td>${_crEsc(zimRotulo(c))}</td><td class="mono" style="text-align:right">${_crN(c.ha)} ha · ${c.pct != null ? _crN(c.pct, 1) + '%' : '—'}</td></tr>`).join('')}
    ${z.lista.length > 4 ? `<tr><td colspan="2">e mais ${z.lista.length - 4} classe(s)</td></tr>` : ''}</tbody></table>${nota}`
  return `${tit}<table class="rep-tbl"><thead><tr><th>Zona</th><th>Subzona</th><th>Unidade de manejo</th><th class="c-min" style="text-align:right">Área</th><th class="c-min" style="text-align:right">% do imóvel</th></tr></thead><tbody>
    ${z.lista.map(c => `<tr><td>${_crEsc(c.zona || 'Zona ' + c.zona_cod)}</td><td>${_crEsc(c.subzona ? c.subzona + (c.subzona_nome ? ' — ' + c.subzona_nome : '') : '—')}</td>
      <td>${_crEsc(c.unidade ? c.unidade + (c.unidade_nome ? ' — ' + c.unidade_nome : '') : '—')}</td><td class="mono" style="text-align:right">${_crN(c.ha)} ha</td><td class="mono" style="text-align:right">${c.pct != null ? _crN(c.pct, 1) + '%' : '—'}</td></tr>`).join('')}
  </tbody></table>${nota}`
}

function _crDetalhes(d) {
  let h = ''
  const pr = d.prodes
  if (pr && !pr.erro && pr.anosAnual.length) {
    h += `<div class="rep-secao-titulo">PRODES por ano (2008 em diante)</div><table class="rep-tbl"><thead><tr><th class="c-min">Ano</th><th class="c-min" style="text-align:right">Área (ha)</th><th>Proporção</th></tr></thead><tbody>
      ${(() => { const mx = Math.max(...pr.anosAnual.map(a => pr.anual.porAno[a]), 0.01); return pr.anosAnual.map(a => `<tr><td class="mono">${a}</td><td class="mono" style="text-align:right">${_crN(pr.anual.porAno[a])}</td><td><div class="rep-barra"><div class="rep-barra-fill crit" style="width:${(pr.anual.porAno[a] / mx * 100).toFixed(1)}%"></div></div></td></tr>`).join('') })()}
    </tbody></table>`
  }
  const g = d.diag
  if (g && !g.erro) {
    h += `<div class="rep-secao-titulo">Diagnóstico espacial (camadas do mapa)</div><table class="rep-tbl"><tbody>
      <tr><th>Floresta</th><td class="mono" style="text-align:right">${_crN(g.floresta, 1)} ha · ${_crN(g.pctFloresta, 1)}%</td></tr>
      <tr><th>APP degradada</th><td class="mono" style="text-align:right">${_crN(g.appA, 1)} ha · ${_crN(g.pctAppDeg, 1)}% da APP</td></tr>
      <tr><th>APP preservada</th><td class="mono" style="text-align:right">${_crN(g.appV, 1)} ha</td></tr>
      <tr><th>Hidrografia interna</th><td class="mono" style="text-align:right">${g.hidro?.total || 0} trecho(s) · ${_crN(g.hidro?.comprimento, 1)} km</td></tr>
      <tr><th>Nascentes</th><td class="mono" style="text-align:right">${g.nascentes || 0}</td></tr>
      <tr><th>Restauração proposta</th><td class="mono" style="text-align:right">${_crN(g.restaur, 1)} ha</td></tr>
    </tbody></table>`
    if (g.camadasAdicionais?.length) {
      h += `<div class="rep-secao-titulo">Outras camadas sobre o imóvel</div><table class="rep-tbl"><thead><tr><th>Camada</th><th class="c-min">Tipo</th><th class="c-min" style="text-align:right">Valor</th><th>Classes</th></tr></thead><tbody>
        ${g.camadasAdicionais.map(c => `<tr><td>${_crEsc(c.nome)}</td><td>${c.tipo === 'poligono' ? 'Área' : c.tipo === 'linha' ? 'Linha' : 'Ponto'}</td>
          <td class="mono" style="text-align:right">${c.tipo === 'poligono' ? `${_crN(c.areaHa)} ha` : c.tipo === 'linha' ? `${_crN(c.comprKm)} km` : c.contagem}</td><td>${_crEsc((c.valores || []).join(', ') || '—')}</td></tr>`).join('')}
      </tbody></table>`
    }
  }
  return h
}

function _crTexto(d) {
  const { p } = d
  const mf = parseFloat(p.m_fiscal), area = parseFloat(p.area) || d.area
  const partes = []
  partes.push(`Imóvel ${_crEsc(p.tipo_imovel === 'AST' ? 'de assentamento' : 'rural')} de ${_crN(area)} ha declarados${isNaN(mf) ? '' : ` (${_crN(mf, 2)} módulo(s) fiscal(is), ${_crClasseMF(mf).split(' (')[0].toLowerCase()})`}, em ${_crEsc(p.municipio || 'município não informado')}/AC, com situação <b>${_crEsc(_crSituacao(p))}</b> no SICAR.`)
  const uc = p._uc || (_carArea?.modo === 'uc' ? _carArea.rotulo : null)
  if (uc) partes.push(`Está em ${_crEsc(uc)} ou na divisa dela.`)
  const pr = d.prodes
  if (pr && !pr.erro) {
    partes.push(pr.totalGeral > 0
      ? `O PRODES registra ${_crN(pr.totalGeral)} ha desmatados no polígono (${_crPct(pr.totalGeral, d.area)} do polígono): ${_crN(pr.historico.totalHa)} ha até 2007 e ${_crN(pr.anual.totalHa)} ha de 2008 em diante${pr.anosAnual.length ? ` (último registro em ${pr.anosAnual[pr.anosAnual.length - 1]})` : ''}.`
      : 'O PRODES não registra desmatamento no polígono.')
  }
  if (d.zee.lista.length) partes.push(`No ZEE Fase III, a maior parte está em ${_crEsc(zimRotulo(d.zee.lista[0]))} (${_crN(d.zee.lista[0].pct || 0, 1)}%).`)
  if (d.florestal?.texto) partes.push(d.florestal.texto)
  partes.push('Análise automática e orientativa, feita com o perímetro declarado no CAR e bases públicas; não substitui a análise do órgão ambiental nem vistoria.')
  return partes.join(' ')
}

function _crAssinatura(o) {
  if (!o.respNome) return ''
  return `<div class="cr-assin">
    <div class="cr-assin-linha"></div>
    <div><b>${_crEsc(o.respNome)}</b></div>
    ${o.respReg ? `<div>${_crEsc(o.respReg)}</div>` : ''}
    <div>Responsável técnico · ${new Date().toLocaleDateString('pt-BR')}</div>
  </div>`
}

// ── Dados do SIGUC para o imóvel (ASV, embargos, focos por ano) ──────────
async function _crSiguc(f, cod) {
  if (typeof monApi !== 'function') return { falhou: 'integração com o SIGUC indisponível nesta tela' }
  const bb = turf.bbox(f).map((v, i) => v + (i < 2 ? -0.005 : 0.005))
  const bbox = bb.map(v => v.toFixed(5)).join(',')
  const [asv, emb, fo] = await Promise.allSettled([
    monApi('/v1/asv', { params: { bbox, car: cod } }),
    monApi('/v1/embargos', { params: { bbox } }),
    monApi('/v1/focos-poligono', { corpo: { geojson: f.geometry } }),
  ])
  const ok = r => (r.status === 'fulfilled' ? r.value : null), erro = r => (r.status === 'rejected' ? (r.reason?.message || 'falha') : null)
  // ASV: ligada pelo código do CAR ou com o ponto dentro do imóvel (as ASV do SIGUC não têm polígono)
  const asvs = (ok(asv) || []).filter(a => {
    if (String(a.cod_imovel || '').toUpperCase() === String(cod).toUpperCase()) return (a._vinculo = 'código do CAR', true)
    try { if (a.lon != null && turf.booleanPointInPolygon([a.lon, a.lat], f)) return (a._vinculo = 'ponto dentro do imóvel', true) } catch (e) {}
    return false
  })
  // Embargo: sobreposição com o perímetro ou o mesmo código do CAR
  const embs = (ok(emb) || []).map(e => {
    const peloCar = String(e.cod_car || '').toUpperCase() === String(cod).toUpperCase()
    let ha = null, sobre = false
    try {
      if (e.geojson?.type === 'Point') sobre = turf.booleanPointInPolygon(e.geojson.coordinates, f)
      else if (e.geojson) { const i = turf.intersect(f, { type: 'Feature', properties: {}, geometry: e.geojson }); ha = i ? turf.area(i) / 10000 : 0; sobre = ha >= 0.01 }
    } catch (x) {}
    return { ...e, geojson: undefined, ha: sobre ? ha : null, vinculo: peloCar && sobre ? 'código do CAR e sobreposição' : peloCar ? 'código do CAR' : sobre ? 'sobreposição' : null }
  }).filter(e => e.vinculo)
  embs.sort((x, y) => (x.situacao === 'vigente' ? 0 : 1) - (y.situacao === 'vigente' ? 0 : 1) || String(y.data_embargo || '').localeCompare(String(x.data_embargo || '')))
  return { asv: asvs, asvFalhou: erro(asv), embargos: embs, embFalhou: erro(emb), focos: ok(fo) || [], focosFalhou: erro(fo) }
}

// Leitura pelo Código Florestal (Lei 12.651/2012). Números do PRODES no polígono do CAR.
function _crFlorestal(d) {
  const pr = d.prodes, s = d.siguc || {}
  const area = d.area   // base = área do polígono (onde o PRODES foi medido)
  const mf = parseFloat(d.p.m_fiscal)
  const pequena = mf > 0 && mf <= 4
  const temPr = pr && !pr.erro
  const consolidado = temPr ? pr.historico.totalHa : null
  const pos2008 = temPr ? pr.anual.totalHa : null
  const autorizado = (s.asv || []).reduce((t, a) => t + (Number(a.area_ha) || 0), 0)
  const aVerificar = temPr ? Math.max(0, pos2008 - autorizado) : null
  const remanescente = temPr ? Math.max(0, area - pr.totalGeral) : null
  const exigRL = pequena ? null : area * 0.8
  const deficit = temPr && !pequena ? Math.max(0, exigRL - remanescente) : null
  const focos = s.focos || []
  const focosTot = focos.reduce((t, x) => t + Number(x.focos || 0), 0)
  const anosPr = temPr ? new Set(pr.anosAnual.filter(a => pr.anual.porAno[a] > 0).map(Number)) : new Set()
  const correl = focos.filter(x => anosPr.has(Number(x.ano))).map(x => x.ano)
  const vigentes = (s.embargos || []).filter(e => e.situacao === 'vigente').length
  const t = []
  if (temPr) {
    t.push(pr.totalGeral > 0
      ? `Do desmatamento registrado (${_crN(pr.totalGeral)} ha), ${_crN(consolidado)} ha são de até 2007 (área rural consolidada se a ocupação for anterior a 22/07/2008, art. 3º, IV) e ${_crN(pos2008)} ha de 2008 em diante.`
      : 'O PRODES não registra desmatamento no perímetro.')
    if (pos2008 > 0) t.push(s.asvFalhou ? `As autorizações de supressão (SINAFLOR) não foram consultadas (${_crEsc(s.asvFalhou)}).`
      : autorizado > 0 ? `Há ${s.asv.length} autorização(ões) de supressão ligada(s) ao imóvel, somando ${_crN(autorizado)} ha; ${_crN(aVerificar)} ha de 2008 em diante ficam sem autorização localizada (art. 26).`
      : `Nenhuma autorização de supressão (SINAFLOR) foi localizada para o imóvel: os ${_crN(pos2008)} ha de 2008 em diante devem ser verificados (art. 26).`)
    t.push(pequena
      ? 'Com até 4 módulos fiscais, a Reserva Legal é a vegetação nativa existente em 22/07/2008, sem exigência de recompor até 80% (art. 67).'
      : deficit > 0 ? `Reserva Legal exigida de 80% (${_crN(exigRL)} ha, art. 12, I, a): a vegetação remanescente estimada (${_crN(remanescente)} ha) deixa um déficit de ${_crN(deficit)} ha, sujeito a recomposição (art. 66).`
      : `A vegetação remanescente estimada (${_crN(remanescente)} ha) atende aos 80% de Reserva Legal (art. 12, I, a).`)
  }
  if (!s.focosFalhou) t.push(focosTot ? `Há ${_crN(focosTot, 0)} foco(s) de calor no imóvel na série das temporadas de fogo${correl.length ? `, ${correl.length} ano(s) com foco e desmatamento juntos (${correl.join(', ')})` : ''}.` : 'Não há focos de calor no imóvel na série das temporadas de fogo.')
  if (!s.embFalhou) t.push(s.embargos.length ? `Há ${s.embargos.length} embargo(s) ligado(s) ao imóvel, ${vigentes} vigente(s).` : 'Nenhum embargo IBAMA/IMAC ligado ao imóvel.')
  let rec = ''
  if (vigentes) rec = 'Há embargo vigente: conferir o cumprimento antes de qualquer autorização ou crédito.'
  else if (aVerificar > 0 && correl.length) rec = 'Priorizar a verificação no SINAFLOR e a fiscalização: desmatamento de 2008 em diante sem autorização localizada, com focos nos mesmos anos.'
  else if (aVerificar > 0) rec = 'Verificar no SINAFLOR se há autorização para o desmatamento de 2008 em diante; sem ela, avaliar a adesão ao PRA (art. 59).'
  else if (deficit > 0) rec = 'Recompor a Reserva Legal (art. 66) ou compensar; orientar a adesão ao PRA.'
  else if (temPr) rec = 'Sem pendência identificada nas bases consultadas: manter o monitoramento.'
  return { pequena, consolidado, pos2008, autorizado, aVerificar, remanescente, exigRL, deficit, focosTot, correl, vigentes, rec,
    texto: t.join(' ') + (rec ? ' Recomendação: ' + rec : '') }
}

function _crFlorestalHTML(d, det) {
  const fl = d.florestal, s = d.siguc || {}
  const tit = '<div class="rep-secao-titulo">Código Florestal, autorizações e embargos</div>'
  if (s.falhou) return `${tit}<p class="cr-aviso">${_crEsc(s.falhou)}.</p>`
  const v = x => (x == null ? '—' : _crN(x) + ' ha')
  let h = `${tit}<table class="rep-tbl"><tbody>
    <tr><th>Desmatado até 2007</th><td class="mono" style="text-align:right">${v(fl.consolidado)}</td><th>De 2008 em diante</th><td class="mono" style="text-align:right">${v(fl.pos2008)}</td></tr>
    <tr><th>Com autorização (ASV)</th><td class="mono" style="text-align:right">${s.asvFalhou ? 'não consultado' : v(fl.autorizado)}</td><th>Sem autorização localizada</th><td class="mono" style="text-align:right">${v(fl.aVerificar)}</td></tr>
    <tr><th>Reserva Legal</th><td colspan="3">${fl.pequena ? 'Até 4 módulos fiscais: vegetação existente em 22/07/2008 (art. 67)' : fl.exigRL == null ? '—' : `Exigência de 80% = ${v(fl.exigRL)}; remanescente estimado ${v(fl.remanescente)}${fl.deficit > 0 ? `; déficit ${v(fl.deficit)}` : ''}`}</td></tr>
    <tr><th>Focos de calor no imóvel</th><td class="mono" style="text-align:right">${s.focosFalhou ? 'não consultado' : _crN(fl.focosTot, 0)}</td><th>Embargos (vigentes)</th><td class="mono" style="text-align:right">${s.embFalhou ? 'não consultado' : `${s.embargos.length} (${fl.vigentes})`}</td></tr>
  </tbody></table>`
  if (fl.rec) h += `<p class="cr-texto"><b>Recomendação:</b> ${_crEsc(fl.rec)}</p>`
  if (det && s.embargos?.length) h += `<div class="rep-secao-titulo">Embargos ligados ao imóvel</div><table class="rep-tbl"><thead><tr><th class="c-min">Órgão</th><th>Termo / auto</th><th class="c-min">Data</th><th class="c-min">Situação</th><th class="c-min" style="text-align:right">Área no imóvel</th><th>Vínculo</th></tr></thead><tbody>
    ${s.embargos.map(e => `<tr><td>${_crEsc(String(e.fonte || '').toUpperCase())}</td><td>${_crEsc([e.num_termo, e.num_auto].filter(Boolean).join(' · ') || '—')}</td><td class="mono">${_crData(e.data_embargo)}</td><td>${_crEsc(e.situacao || '—')}</td><td class="mono" style="text-align:right">${e.ha != null ? _crN(e.ha) + ' ha' : '—'}</td><td>${_crEsc(e.vinculo)}</td></tr>`).join('')}</tbody></table>`
  if (det && s.asv?.length) h += `<div class="rep-secao-titulo">Autorizações de supressão (SINAFLOR)</div><table class="rep-tbl"><thead><tr><th>Número</th><th class="c-min">Emissão</th><th class="c-min">Validade</th><th class="c-min" style="text-align:right">Área</th><th>Situação</th><th>Vínculo</th></tr></thead><tbody>
    ${s.asv.map(a => `<tr><td>${_crEsc(a.numero || '—')}</td><td class="mono">${_crData(a.data_emissao)}</td><td class="mono">${_crData(a.data_validade)}</td><td class="mono" style="text-align:right">${a.area_ha != null ? _crN(a.area_ha) + ' ha' : '—'}</td><td>${_crEsc(a.situacao || '—')}</td><td>${_crEsc(a._vinculo)}</td></tr>`).join('')}</tbody></table>`
  if (det && (s.focos || []).length) {
    const mx = Math.max(...s.focos.map(x => x.focos), 1)
    h += `<div class="rep-secao-titulo">Focos de calor por ano no imóvel (temporada de fogo, 1º/jul a 4/nov)</div><table class="rep-tbl"><thead><tr><th class="c-min">Ano</th><th class="c-min" style="text-align:right">Focos</th><th>Proporção</th></tr></thead><tbody>
      ${s.focos.map(x => `<tr><td class="mono">${x.ano}</td><td class="mono" style="text-align:right">${x.focos}</td><td><div class="rep-barra"><div class="rep-barra-fill warn" style="width:${(x.focos / mx * 100).toFixed(1)}%"></div></div></td></tr>`).join('')}</tbody></table>`
  }
  h += '<p class="cr-nota">Bases: PRODES/INPE no perímetro do CAR; ASV do SINAFLOR, embargos IBAMA/IMAC e focos (MODIS + VIIRS) lidos do SIGUC. As ASV não têm polígono: conta a área declarada na autorização ligada ao imóvel pelo código do CAR ou pelo ponto. Lei 12.651/2012 (Código Florestal).</p>'
  return h
}

const _crCss = `.cr-ficha{break-before:page}
.cr-ficha:first-child{break-before:auto}
.cr-2col{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:4mm;align-items:start}
.cr-3col{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4mm;align-items:start}
.cr-dados th{width:34%;text-align:left;font-weight:600;color:#374151}
.rep-quebra{overflow-wrap:anywhere;word-break:break-all}
.cr-texto{font-size:9.5pt;line-height:1.55;color:#1f2937;margin:0}
.cr-nota{font-size:7.5pt;color:#6b7280;margin:1mm 0 0}
.cr-aviso{font-size:9pt;color:#92400e;margin:1mm 0}
.cr-assin{margin-top:14mm;text-align:center;font-size:9.5pt;line-height:1.5;break-inside:avoid}
.cr-assin-linha{width:70mm;border-top:1px solid #111;margin:0 auto 2mm}`
