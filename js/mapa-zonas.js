// ── Mapa Interativo — Zonas de manejo das UCs (prefixo zona) ──────────
// Vindo do Mapa das UCs do SIGUC-AC (mesmo autor; no SIGUC fica dentro de pages/mapa.html),
// separado em módulo em 28/11/2026. Dado: data/uc_zonas_acre.geojson (90 zonas de 11 tipos),
// campos uc_nome, zona_codigo, zona_nome, zoneamento, hectares. ZONA_META (o que cada tipo
// permite, restringe e a base legal) é a mesma tabela do SIGUC — mudou lá, mudar aqui.
// Janela sem emoji nem caixa colorida (regra do DIMA). A análise de PRODES por zona fica
// para a etapa do CAR (docs/mapa/inventario-siguc.md).

const ZONA_META = {
  ZI: { nome: 'Zona Intangível', cor: '#7f1d1d',
    descricao: 'Área de máxima proteção, onde os recursos naturais devem permanecer intocados.',
    atividades: ['Pesquisa científica não manipulativa', 'Monitoramento ambiental'],
    restricoes: ['Qualquer uso direto dos recursos naturais', 'Acesso humano, exceto para pesquisa autorizada'],
    base_legal: 'Art. 9º, SNUC (Lei 9.985/2000) — corresponde ao núcleo irredutível da UC' },
  ZP: { nome: 'Zona Primitiva', cor: '#14532d',
    descricao: 'Área com pouca ou nenhuma alteração humana, contendo espécies raras ou ameaçadas.',
    atividades: ['Pesquisa científica', 'Educação ambiental', 'Turismo de baixo impacto', 'Manejo para recuperação'],
    restricoes: ['Obras e instalações permanentes', 'Uso de recursos naturais para fins econômicos'],
    base_legal: "Art. 9º, SNUC — Art. 3º, Lei 12.651/2012 (Código Florestal): área de preservação permanente quando em beira de cursos d'água" },
  ZOA: { nome: 'Zona de Amortecimento', cor: '#fbbf24',
    descricao: 'Entorno da UC onde atividades são reguladas para minimizar impactos negativos.',
    atividades: ['Uso sustentável de recursos', 'Agropecuária compatível com a conservação', 'Recuperação de APPs e Reserva Legal'],
    restricoes: ['Desmatamento fora de Reserva Legal (mínimo 80% em Amazônia — art. 12, Lei 12.651/2012)', 'Supressão de APPs sem autorização (art. 8º, Lei 12.651/2012)'],
    base_legal: 'Art. 25, SNUC — Art. 8º e 12, Lei 12.651/2012 (Código Florestal)' },
  ZOC: { nome: 'Zona de Conservação', cor: '#166534',
    descricao: 'Área com alteração antrópica, mas com potencial de recuperação e conservação dos recursos.',
    atividades: ['Recuperação ambiental', 'Pesquisa', 'Educação ambiental', 'Manejo florestal sustentável'],
    restricoes: ['Exploração econômica intensiva', 'Novos desmatamentos'],
    base_legal: 'Plano de Manejo da UC — Art. 3º, II, Lei 12.651/2012 (área de uso restrito)' },
  ZEX: { nome: 'Zona de Extrativismo', cor: '#15803d',
    descricao: 'Área destinada às populações tradicionais com uso sustentável dos recursos naturais.',
    atividades: ['Extrativismo vegetal (castanha, borracha, açaí)', 'Pesca artesanal', 'Agricultura de subsistência', 'Manejo florestal comunitário'],
    restricoes: ['Exploração madeireira sem plano de manejo aprovado', 'Uso comercial em escala industrial'],
    base_legal: 'Art. 18, SNUC — Art. 3º, II e Art. 56, Lei 12.651/2012 (Código Florestal)' },
  ZPR: { nome: 'Zona de Produção', cor: '#0891b2',
    descricao: 'Área com potencial para exploração de recursos naturais de forma ordenada e sustentável.',
    atividades: ['Manejo florestal sustentável', 'PFNM (Produtos Florestais Não Madeireiros)', 'Piscicultura e pesca', 'Agroflorestas'],
    restricoes: ['Corte raso', 'Atividades sem plano de manejo aprovado pelo órgão gestor'],
    base_legal: 'Plano de Manejo da UC — Art. 31, Lei 12.651/2012 (manejo florestal sustentável)' },
  ZPO: { nome: 'Zona Populacional', cor: '#7c3aed',
    descricao: 'Área com presença de populações tradicionais residentes dentro dos limites da UC.',
    atividades: ['Moradia das populações tradicionais', 'Agricultura familiar', 'Criação de animais domésticos', 'Pequenas obras de infraestrutura comunitária'],
    restricoes: ['Expansão de área construída sem anuência do órgão gestor', 'Atividades que comprometam a qualidade de vida e o ambiente'],
    base_legal: 'Art. 42, SNUC — Art. 3º, XI, Lei 12.651/2012 (comunidades tradicionais)' },
  ZUE: { nome: 'Zona de Uso Especial', cor: '#db2777',
    descricao: 'Área destinada à infraestrutura administrativa e de apoio às operações da UC.',
    atividades: ['Sede administrativa', 'Alojamento para servidores e pesquisadores', 'Estações de monitoramento', 'Guaritas e cancelas'],
    restricoes: ['Expansão de infraestrutura sem aprovação', 'Uso residencial não relacionado à gestão da UC'],
    base_legal: 'Plano de Manejo da UC — Art. 8º, §1º, Lei 12.651/2012 (utilidade pública)' },
  ZUP: { nome: 'Zona de Uso Público', cor: '#ea580c',
    descricao: 'Área destinada ao turismo ecológico, recreação e educação ambiental.',
    atividades: ['Visitação turística', 'Trilhas e mirantes', 'Educação ambiental', 'Infraestrutura de visitação (área de camping, centro de visitantes)'],
    restricoes: ['Visitação acima da capacidade de carga definida no Plano de Manejo', 'Coleta de flora e fauna'],
    base_legal: 'Art. 11, SNUC — Art. 8º, §1º, Lei 12.651/2012 (utilidade pública e interesse social)' },
  ZUC: { nome: 'Zona de Uso Conflitante', cor: '#dc2626',
    descricao: 'Área com usos incompatíveis com os objetivos da UC, tolerados temporariamente por obrigações legais preexistentes.',
    atividades: ['Passagem de linhas de transmissão autorizadas', 'Rodovias e hidrelétricas preexistentes'],
    restricoes: ['Novos empreendimentos incompatíveis', 'Ampliação dos impactos existentes sem compensação ambiental'],
    base_legal: 'Art. 36, SNUC — Art. 8º, §1º, Lei 12.651/2012 — Resolução CONAMA 428/2010' },
  ZOT: { nome: 'Zona de Ocupação Temporária', cor: '#9333ea',
    descricao: 'Área com população não tradicional a ser realocada conforme prazo do Plano de Manejo.',
    atividades: ['Atividades de subsistência enquanto durar o prazo de realocação', 'Negociações e indenizações'],
    restricoes: ['Novas construções ou benfeitorias permanentes', 'Ampliação da área ocupada'],
    base_legal: 'Art. 42, SNUC — Prazo de reassentamento definido no Plano de Manejo' },
}

let _zonasGeojson = null, _zonasLayer = null, _zonasAtivo = false, _zonasOpacity = 0.35, _zonasFiltroUC = 'todas'

function _zonaEsc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) }
function _zonaMeta(cod) { return ZONA_META[cod] || { nome: cod, cor: '#6b7280' } }

async function _zonasCarregar() {
  if (_zonasGeojson) return _zonasGeojson
  const st = document.getElementById('zonas-stat')
  if (st) st.textContent = 'Carregando…'
  try {
    const r = await fetch('../data/uc_zonas_acre.geojson')
    if (!r.ok) throw new Error('HTTP ' + r.status)
    _zonasGeojson = await r.json()
  } catch (e) {
    if (st) st.textContent = 'Não foi possível carregar as zonas: ' + e.message
    return null
  }
  _zonasConstruirPainel()
  return _zonasGeojson
}

async function toggleZonas(ativo) {
  _zonasAtivo = !!ativo
  const t = document.getElementById('zonas-toggle'); if (t) t.checked = _zonasAtivo
  if (_zonasAtivo) await _zonasCarregar()
  zonasRenderizar()
}

// Liga as zonas já filtradas por uma UC (botão da janela da UC)
async function zonasDaUC(uc) {
  await _zonasCarregar()
  _zonasFiltroUC = uc
  const sel = document.getElementById('zonas-sel-uc'); if (sel) sel.value = uc
  await toggleZonas(true)
  if (_zonasLayer && _zonasLayer.getLayers().length && typeof mapaL !== 'undefined') mapaL.fitBounds(_zonasLayer.getBounds(), { padding: [30, 30] })
}

function _zonasConstruirPainel() {
  const feats = (_zonasGeojson && _zonasGeojson.features) || []
  const sel = document.getElementById('zonas-sel-uc')
  if (sel) {
    const ucs = [...new Set(feats.map(f => f.properties.uc_nome).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    sel.innerHTML = '<option value="todas">Todas as UCs com zoneamento</option>' + ucs.map(u => `<option value="${_zonaEsc(u)}">${_zonaEsc(u)}</option>`).join('')
    sel.value = _zonasFiltroUC
  }
  const lista = document.getElementById('zonas-tipos-lista')
  if (lista) {
    const cods = [...new Set(feats.map(f => f.properties.zona_codigo).filter(Boolean))]
    lista.innerHTML = cods.map(cod => {
      const m = _zonaMeta(cod), n = feats.filter(f => f.properties.zona_codigo === cod).length
      return `<label class="uc-filtro-label" title="${_zonaEsc(m.descricao || '')}">
        <input type="checkbox" checked data-zona-tipo="${_zonaEsc(cod)}" style="accent-color:${m.cor};width:12px;height:12px;cursor:pointer" onchange="zonasRenderizar()">
        <span style="width:12px;height:12px;border-radius:2px;background:${m.cor};flex-shrink:0"></span>
        <span style="flex:1">${_zonaEsc(cod)} — ${_zonaEsc(m.nome)}</span>
        <span style="font-size:9px;color:var(--cinza-400)">${n}</span></label>`
    }).join('')
  }
  const ctrl = document.getElementById('zonas-controles'); if (ctrl) ctrl.style.display = 'flex'
}

function zonasFiltrarUC(uc) { _zonasFiltroUC = uc; zonasRenderizar() }
function zonasAlterarOpacidade(v) {
  _zonasOpacity = v / 100
  const ov = document.getElementById('zonas-opacity-val'); if (ov) ov.textContent = v + '%'
  if (_zonasLayer) _zonasLayer.setStyle({ fillOpacity: _zonasOpacity })
}

function _zonaPopupHTML(p) {
  const m = _zonaMeta(p.zona_codigo)
  const ha = p.hectares ? Number(String(p.hectares).replace(',', '.')).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : null
  const lista = (tit, itens, cor) => itens && itens.length ? `<div class="zona-pop-sec"><div class="zona-pop-tit" style="color:${cor}">${tit}</div><ul>${itens.map(i => `<li>${_zonaEsc(i)}</li>`).join('')}</ul></div>` : ''
  return `<div class="camada-popup"><div class="cp-layer">
    <div class="cp-layer-nome"><span class="zona-pop-cor" style="background:${m.cor}"></span>${_zonaEsc(p.zona_codigo)} — ${_zonaEsc(p.zona_nome || m.nome)}</div>
    <div class="cp-row"><strong>UC:</strong><span>${_zonaEsc(p.uc_nome)}</span></div>
    ${ha ? `<div class="cp-row"><strong>Área:</strong><span>${ha} ha</span></div>` : ''}
    ${p.zoneamento && p.zoneamento !== p.zona_codigo ? `<div class="cp-row"><strong>Identificador:</strong><span>${_zonaEsc(p.zoneamento)}</span></div>` : ''}
    ${m.descricao ? `<div class="zona-pop-desc">${_zonaEsc(m.descricao)}</div>` : ''}
    ${lista('Atividades permitidas', m.atividades, '#047857')}
    ${lista('Restrições', m.restricoes, '#B91C1C')}
    ${m.base_legal ? `<div class="zona-pop-lei"><strong>Base legal:</strong> ${_zonaEsc(m.base_legal)}</div>` : ''}
    <div class="zona-pop-lei">Resumo do zoneamento: o que vale é o Plano de Manejo da UC.</div>
  </div></div>`
}

function zonasRenderizar() {
  if (typeof mapaL === 'undefined' || !mapaL) return
  if (_zonasLayer) { mapaL.removeLayer(_zonasLayer); _zonasLayer = null }
  const st = document.getElementById('zonas-stat'), badge = document.getElementById('zonas-count-badge')
  if (!_zonasAtivo || !_zonasGeojson) { if (st) st.textContent = ''; if (badge) badge.style.display = 'none'; return }
  const tipos = new Set([...document.querySelectorAll('[data-zona-tipo]:checked')].map(e => e.dataset.zonaTipo))
  let n = 0
  _zonasLayer = L.geoJSON(_zonasGeojson, {
    filter: f => {
      const p = f.properties || {}
      if (_zonasFiltroUC !== 'todas' && p.uc_nome !== _zonasFiltroUC) return false
      if (document.querySelector('[data-zona-tipo]') && !tipos.has(p.zona_codigo)) return false
      n++; return true
    },
    style: f => { const m = _zonaMeta(f.properties.zona_codigo); return { color: m.cor, weight: 1.5, opacity: .9, fillColor: m.cor, fillOpacity: _zonasOpacity, dashArray: '4 3' } },
    onEachFeature: (f, layer) => {
      layer.bindPopup(_zonaPopupHTML(f.properties || {}), { className: 'camada-popup-wrap', maxWidth: 340 })
      layer.on('mouseover', () => layer.setStyle({ weight: 2.5, fillOpacity: Math.min(_zonasOpacity + 0.2, 1) }))
      layer.on('mouseout', () => layer.setStyle({ weight: 1.5, fillOpacity: _zonasOpacity }))
    },
  }).addTo(mapaL)
  if (st) st.textContent = `${n} zona${n !== 1 ? 's' : ''} exibida${n !== 1 ? 's' : ''}`
  if (badge) { badge.textContent = n; badge.style.display = n ? '' : 'none' }
}

// Itens da legenda: um por tipo que está no mapa
function zonasItensLegenda() {
  if (!_zonasAtivo || !_zonasLayer) return []
  const vistos = new Map()
  _zonasLayer.eachLayer(l => { const c = l.feature?.properties?.zona_codigo; if (c && !vistos.has(c)) vistos.set(c, _zonaMeta(c)) })
  return [...vistos.entries()].map(([c, m]) => ({ simbolo: 'rect', cor: m.cor, opacidade: _zonasOpacity, dash: true, label: `Zona ${c} — ${m.nome}` }))
}

// Zonas de uma UC (resumo para a janela da UC)
function zonasDaUCLista(uc) {
  return ((_zonasGeojson && _zonasGeojson.features) || []).filter(f => f.properties.uc_nome === uc)
}

function zonasEstilos() {
  if (document.getElementById('zonas-estilos')) return
  const st = document.createElement('style')
  st.id = 'zonas-estilos'
  st.textContent = `
.zona-pop-cor{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:middle;border:1px solid rgba(0,0,0,.2);}
.zona-pop-desc{font-size:11px;line-height:1.45;color:#374151;margin:6px 0;}
.zona-pop-sec{margin-top:6px;}
.zona-pop-tit{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px;}
.zona-pop-sec ul{margin:0;padding-left:16px;font-size:11px;line-height:1.45;color:#374151;}
.zona-pop-lei{font-size:10px;color:#6b7280;margin-top:6px;line-height:1.4;}
`
  document.head.appendChild(st)
}
