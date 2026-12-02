// ── DIMA · Mapa Interativo — camadas registradas no catálogo (WebGIS, etapa A) ──
// Liga cada tema do mapa ao catálogo único (js/mapa-catalogo.js). Nada aqui guarda
// estado: cada definição lê as variáveis do tema e chama as funções que o próprio
// painel do tema chama, marcando a caixa do painel junto.
// A ordem de registro é a ordem da legenda. Camada nova no mapa ⇒ registrar aqui;
// sem isso ela fica fora da legenda (e, na etapa B, do painel de camadas ativas).

function mapaCatalogoRegistrar(mapa) {
  const C = MapaCatalogo
  const noMapa = l => !!l && mapa.hasLayer(l)
  const caixa = (id, on) => { const el = document.getElementById(id); if (el) el.checked = !!on; return el }
  const faixa = (id, v100) => { const el = document.getElementById(id); if (el) el.value = String(Math.round(v100)) }

  // ── Projeto ──
  C.registrar({
    id: 'projeto:pontos', grupo: 'projeto', nome: 'Pontos de entrega', fonte: 'Plataforma de gestão do Programa', tipo: 'pontos',
    ligada: () => noMapa(clusters),
    ligar: on => { if (!clusters) return; on ? mapa.addLayer(clusters) : mapa.removeLayer(clusters) },
    camadas: () => [clusters],
    legenda: () => {
      const it = []
      const tiposVis = new Map()
      ;(pontos || []).filter(p => (!p.geometry_type || p.geometry_type === 'ponto') && pontoVisivel(p)).forEach(p => {
        const t = p.tipo_atividade || 'Sem tipo'
        if (!tiposVis.has(t)) tiposVis.set(t, corIcone(p))
      })
      ;[...tiposVis.entries()].slice(0, 10).forEach(([t, cor]) => it.push({ simbolo: 'circle', cor, label: t }))
      if (tiposVis.size > 10) it.push({ simbolo: 'circle', cor: '#9ca3af', label: `mais ${tiposVis.size - 10} tipo(s) de entrega` })
      return it
    },
  })
  C.registrar({
    id: 'projeto:geometrias', grupo: 'projeto', nome: 'Áreas e trilhas de entrega', fonte: 'Plataforma de gestão do Programa',
    ligada: () => (geometryLayers || []).some(noMapa),
    ligar: on => (geometryLayers || []).forEach(l => on ? mapa.addLayer(l) : mapa.removeLayer(l)),
    camadas: () => geometryLayers || [],
  })

  // ── Imagens e cobertura vegetal (VEG_LAYERS) ──
  // O id da caixa e da barra de opacidade usa hífen no PRODES até 2007 (veg-prodes-hist-…).
  const veg = (k, nome, fonte, legenda) => C.registrar({
    id: 'veg:' + k, grupo: 'imagens', nome, fonte, tipo: 'imagem',
    ligada: () => noMapa(VEG_LAYERS[k] && VEG_LAYERS[k].layer),
    ligar: on => { caixa(_vegId(k, 'toggle'), on); toggleCamadaVeg(k, on) },
    opacidade: _vegId(k, 'opacity') && document.getElementById(_vegId(k, 'opacity')) ? {
      ler: () => { const l = VEG_LAYERS[k].layer; return l ? (l.options.opacity ?? 1) : Number(document.getElementById(_vegId(k, 'opacity')).value) / 100 },
      gravar: v => { faixa(_vegId(k, 'opacity'), v * 100); setOpacidadeVeg(k, Math.round(v * 100)) },
    } : null,
    camadas: () => [VEG_LAYERS[k] && VEG_LAYERS[k].layer],
    legenda: legenda || (() => []),
  })
  veg('prodes', 'PRODES anual', 'INPE · TerraBrasilis',
    () => [{ simbolo: 'rect', cor: '#e53e3e', label: 'PRODES — desmatamento recente' }, { simbolo: 'rect', cor: '#f6ad55', label: 'PRODES — anos anteriores' }])
  veg('prodes_hist', 'PRODES até 2007', 'INPE · TerraBrasilis',
    () => [{ simbolo: 'rect', cor: '#c2410c', label: 'PRODES — acumulado até 2007' }])
  veg('mapbiomas', 'MapBiomas', 'MapBiomas', () => {
    const ano = document.getElementById('mb-ano')?.value || ''
    const gr = (typeof _mapaMb !== 'undefined' && _mapaMb && _mapaMb.grupos) || []
    return gr.map(g => ({ simbolo: 'rect', cor: g.cor, label: `MapBiomas ${ano} — ${g.nome}`.replace('  ', ' '), opacidade: 0.9 }))
  })
  veg('sentinel', 'Sentinel-2', 'ESA · Copernicus',
    () => [{ simbolo: 'rect', cor: '#64748b', label: 'Sentinel-2 (foto de satélite)', opacidade: 0.3 }])
  veg('hidro_ibge', 'Rios e lagos (IBGE)', 'IBGE',
    () => [{ simbolo: 'line', cor: '#2b6cb0', label: 'Rios e massas d’água (IBGE)' }])
  veg('planet', 'Planet (mensal)', 'Planet')
  veg('gibs', 'Imagem do dia (NASA)', 'NASA · GIBS')

  // ── Camadas de delimitação enviadas (apa_demarcacoes) ──
  C.registrarFamilia('enviadas', () => (camadas || []).map(c => ({
    id: 'cam:' + c.id, grupo: 'enviadas', nome: c.nome || 'Camada sem nome', fonte: 'Enviada à plataforma', tipo: 'vetor',
    ligada: () => !!c.visivel && noMapa(c.layer),
    ligar: on => { toggleCamadaVisivel(c.id, on); if (typeof renderCamadasHtml === 'function') renderCamadasHtml() },
    opacidade: {
      ler: () => c.style_config?.fillOpacity ?? 0.22,
      gravar: v => _onCamadaStyle(c.id, 'fillOpacity', v),
    },
    camadas: () => [c.layer],
    legenda: () => _mapaCatLegendaEnviada(c),
  })))

  // ── Território ──
  C.registrar({
    id: 'uc', grupo: 'territorio', nome: 'Unidades de Conservação', fonte: 'Arquivo da plataforma (SIGUC)',
    ligada: () => noMapa(_ucLayer),
    ligar: on => { caixa('uc-toggle', on); toggleCamadaUC(on) },
    opacidade: { ler: () => _ucOpacity, gravar: v => { faixa('uc-opacity', v * 100); setOpacidadeUC(Math.round(v * 100)) } },
    camadas: () => [_ucLayer],
    legenda: () => {
      const it = [], ucs = new Map()
      _ucLayer.eachLayer(l => { const p = l.feature?.properties; if (p && !ucs.has(p.nome)) ucs.set(p.nome, { cor: _ucCorNome(p.nome, p.cor), sigla: p.sigla }) })
      if (ucs.size <= 12) ucs.forEach((v, n) => it.push({ simbolo: 'rect', cor: v.cor, label: (v.sigla ? v.sigla + ' — ' : '') + n, opacidade: _ucOpacity }))
      else it.push({ simbolo: 'rect', cor: '#059669', label: `Unidades de Conservação (${ucs.size})`, opacidade: _ucOpacity })
      return it
    },
  })
  C.registrar({
    id: 'ti', grupo: 'territorio', nome: 'Terras Indígenas', fonte: 'Arquivo da plataforma (FUNAI)',
    ligada: () => noMapa(_tiLayer),
    ligar: on => { caixa('ti-toggle', on); toggleCamadaTI(on) },
    opacidade: { ler: () => _tiOpacity, gravar: v => { faixa('ti-opacity', v * 100); setOpacidadeTI(Math.round(v * 100)) } },
    camadas: () => [_tiLayer],
    legenda: () => {
      const fases = new Map()
      _tiLayer.eachLayer(l => { const f = l.feature?.properties?.fase_ti || 'Sem informação'; if (!fases.has(f)) fases.set(f, _tiCorFase(f)) })
      return [...fases].map(([f, cor]) => ({ simbolo: 'rect', cor, label: 'Terra Indígena — ' + f, opacidade: _tiOpacity }))
    },
  })
  C.registrar({
    id: 'car', grupo: 'car', nome: 'CAR — imóveis rurais', fonte: 'SICAR',
    ligada: () => noMapa(_carLayer),
    ligar: on => { const el = caixa('car-toggle', on); if (el) return toggleCamadaCAR(el) },
    camadas: () => [_carLayer],
    legenda: () => [['ativo', 'Ativo'], ['aguardando', 'Aguardando'], ['analise', 'Em análise'], ['outro', 'Outros']]
      .map(([k, l]) => ({ simbolo: 'rect', cor: _carCor(k), label: 'CAR — ' + l, opacidade: 0.2 })),
  })
  if (typeof cpjLigar === 'function') C.registrar({
    id: 'car:projeto', grupo: 'car', nome: 'CAR analisado pelo projeto', fonte: 'Produtos da atividade 1.5.5',
    ligada: () => cpjLigado(),
    ligar: on => cpjLigar(on),
    camadas: () => [_cpjLayer],
    legenda: () => cpjLegenda(),
  })
  if (typeof togglePA === 'function') C.registrar({
    id: 'pa', grupo: 'territorio', nome: 'Projetos de Assentamento', fonte: 'INCRA',
    ligada: () => !!_paAtivo,
    ligar: on => { caixa('pa-toggle', on); return togglePA(on) },
    camadas: () => [_paLayer],
    legenda: () => paItensLegenda(),
  })
  if (typeof toggleZonas === 'function') C.registrar({
    id: 'zonas', grupo: 'territorio', nome: 'Zonas de manejo das UCs', fonte: 'Planos de manejo',
    ligada: () => !!_zonasAtivo,
    ligar: on => toggleZonas(on),
    opacidade: { ler: () => _zonasOpacity, gravar: v => { faixa('zonas-opacity', v * 100); zonasAlterarOpacidade(Math.round(v * 100)) } },
    camadas: () => [_zonasLayer],
    legenda: () => zonasItensLegenda(),
  })

  // ── Monitoramento (dados do SIGUC) ──
  if (typeof monLigar === 'function') {
    const mon = (qual, id, nome, fonte, camada) => C.registrar({
      id, grupo: 'monitoramento', nome, fonte, tipo: 'pontos',
      ligada: () => !!(qual === 'al' ? _mon.alOn : _mon.foOn),
      ligar: on => { caixa(qual === 'al' ? 'mon-al' : 'mon-fo', on); return monLigar(qual, on) },
      camadas: () => [camada()],
      legenda: () => monItensLegenda(qual),
    })
    mon('al', 'mon:alertas', 'Alertas de desmatamento (DETER)', 'INPE · via SIGUC', () => _mon.layerAl)
    mon('fo', 'mon:focos', 'Focos de calor', 'NASA FIRMS e INPE · via SIGUC', () => _mon.layerFo)
  }
  if (typeof tlAbrir === 'function') C.registrar({
    id: 'tempo', grupo: 'monitoramento', nome: 'Linha do tempo', tipo: 'temporaria',
    ligada: () => tlAberta(),
    ligar: on => on ? tlAbrir() : tlFechar(),
    camadas: () => [_tl.lImg, _tl.lProdes, _tl.lFocos, _tl.lDeter],
    legenda: () => tlItensLegenda(),
  })

  // ── ZEE (uma fase por vez) e camadas complementares ──
  if (typeof zeeAlternar === 'function') {
    Object.keys(ZEE_CAMADAS).forEach(k => C.registrar({
      id: 'zee:' + k, grupo: 'zee', nome: ZEE_CAMADAS[k].rotulo, fonte: 'Governo do Acre · ZEE',
      ligada: () => zeeAtiva() === k,
      ligar: on => zeeAlternar(k, on),
      opacidade: { ler: () => _zee.pref.opacidade, gravar: v => zeeDefinirOpacidade(v) },
      camadas: () => [zeeAtiva() === k ? _zee.layer : null],
      legenda: () => _zeeItensLegendaFase(),
    }))
    Object.keys(ZEE_COMPLEMENTARES).forEach(k => C.registrar({
      id: 'zee:' + k, grupo: 'zee', nome: ZEE_COMPLEMENTARES[k].rotulo, fonte: 'Governo do Acre · ZEE',
      ligada: () => zeeComplementaresAtivas().includes(k),
      ligar: on => zeeComplementar(k, on),
      camadas: () => [_zee.comp[k]],
      legenda: () => _zeeItensLegendaComp(k),
    }))
  }

  // ── Meio físico ──
  if (typeof mfAlternar === 'function') {
    Object.keys(MF_TEMAS).forEach(t => C.registrar({
      id: 'mf:' + t, grupo: 'meio', nome: MF_TEMAS[t].rotulo, fonte: MF_TEMAS[t].fonte || null,
      ligada: () => mfAtivos().includes(t),
      ligar: on => {
        const chk = document.querySelector(`[data-mf-tema="${t}"] [data-mf-acao="ligar"]`); if (chk) chk.checked = !!on
        return mfAlternar(t, on)
      },
      opacidade: { ler: () => mfOpacidade(t), gravar: v => mfDefinirOpacidade(t, v) },
      camadas: () => [_mf.camadas[t] && _mf.camadas[t].layer],
      legenda: () => mfItensLegenda(t),
    }))
  }

  // ── Referência ──
  C.registrar({
    id: 'municipios', grupo: 'referencia', nome: 'Limites municipais', fonte: 'IBGE',
    ligada: () => noMapa(_munLayer),
    ligar: on => { caixa('mun-toggle', on); toggleCamadaMun(on) },
    opacidade: { ler: () => _munOpacity, gravar: v => { faixa('mun-opacity', v * 100); setOpacidadeMun(Math.round(v * 100)) } },
    camadas: () => [_munLayer],
    legenda: () => [{ simbolo: 'line', cor: _munCor, label: 'Limites municipais', dash: true }],
  })
  C.registrar({
    id: 'acre', grupo: 'referencia', nome: 'Limite do Acre', fonte: 'IBGE',
    ligada: () => noMapa(_acreLayer),
    ligar: on => { if (_acreLayer) on ? mapa.addLayer(_acreLayer) : mapa.removeLayer(_acreLayer) },
    camadas: () => [_acreLayer],
    legenda: () => [{ simbolo: 'line', cor: '#FACC15', label: 'Limite do Acre' }],
  })

  C.observar(mapa)
}

// Id dos controles de uma camada de imagem (o PRODES até 2007 usa hífen no HTML).
function _vegId(k, sufixo) {
  const a = `veg-${k}-${sufixo}`
  if (document.getElementById(a)) return a
  const b = `veg-${k.replace(/_/g, '-')}-${sufixo}`
  return document.getElementById(b) ? b : a
}

// Legenda de uma camada enviada: por atributo configurado, por feição com nome (até 12) ou uma linha só.
function _mapaCatLegendaEnviada(c) {
  const fo = c.style_config?.fillOpacity ?? 0.22
  const cc = typeof ccfItensLegenda === 'function' ? ccfItensLegenda(c, fo) : null
  if (cc && cc.length) return cc
  const simb = _simboloGeom(c.geojson)
  const feats = c.geojson?.features || []
  const nomes = feats.map(f => f.properties?.name || f.properties?.Name || f.properties?.NAME || '').filter(Boolean)
  if (nomes.length > 1 && nomes.length <= 12) {
    const ocultos = new Set(c.style_config?.hiddenFeatures || [])
    return nomes.map((n, i) => ocultos.has(n) ? null
      : { simbolo: simb, cor: c.feature_colors?.[n] || SUBBACIA_PALETTE[i % SUBBACIA_PALETTE.length], label: c.nome + ' — ' + n, dash: simb === 'rect', opacidade: fo })
      .filter(Boolean)
  }
  return [{ simbolo: simb, cor: simb === 'circle' ? '#38bdf8' : c.cor, label: c.nome, dash: simb === 'rect', opacidade: fo }]
}
