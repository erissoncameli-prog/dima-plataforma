// ── DIMA · Diagnóstico Socioambiental — fila de envio e sincronização ────
//
// Molde: SIGUC js/agua-sync.js / brigada-sync.js.
//   · teste REAL de conexão (navigator.onLine mente na WebView do APK);
//   · renova a sessão antes de enviar;
//   · envio idempotente: diag_enviar_ficha usa uuid_cliente — reenviar a
//     mesma ficha (app fechou no meio, rede caiu depois do servidor gravar)
//     atualiza, nunca duplica;
//   · ficha + moradores + identificação + fotos numa transação só no banco;
//   · fotos sobem ANTES da ficha para <uuid_cliente da ficha>/<uuid_foto>.jpg.
//     Foto que falhar NÃO segura a ficha: a ficha vai, a foto fica pendente
//     e a ficha é reenviada (com a foto) na próxima sincronização;
//   · erro de estrutura/permissão fica marcado NA FICHA e as outras seguem.
//
// Depende de: diagDb (cliente Supabase isolado do app), SUPABASE_URL,
// SUPABASE_ANON_KEY (js/config.js), js/diag-offline.js, js/diag-regras.js.

const DIAG_BUCKET = 'diagnostico-fotos'
const DIAG_BUCKET_AUDIO = 'diagnostico-audios'
let _dSyncRodando = false

async function dSyncTemConexao() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const r = await fetch(SUPABASE_URL + '/rest/v1/', {
      method: 'HEAD', headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store', signal: ctrl.signal,
    })
    clearTimeout(t)
    return r.status < 500
  } catch (e) { return false }
}

async function dSyncGarantirSessao() {
  try {
    // falha de rede ao renovar não é sessão encerrada: não mandar a pessoa entrar de novo por sinal fraco
    const rede = e => !!e && (e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500)
    const { data, error: erroSessao } = await diagDb.auth.getSession()
    const sessao = data && data.session
    if (!sessao) return rede(erroSessao) ? 'sem_conexao' : 'sem_sessao'
    if (Date.now() > (sessao.expires_at || 0) * 1000 - 5 * 60 * 1000) {
      const { error } = await diagDb.auth.refreshSession()
      if (error) return rede(error) ? 'sem_conexao' : 'sem_sessao'
    }
    return 'ok'
  } catch (e) { return 'sem_sessao' }
}

function _dCodigoErro(err) {
  const m = String((err && (err.message || err)) || '')
  const x = /^diag:([a-z_]+)/.exec(m)
  return x ? x[1] : null
}

function dUrlFoto(caminho) {
  // formato /object/public/<bucket>/<path>: só portador do caminho (regra de Storage do DIMA)
  return SUPABASE_URL + '/storage/v1/object/public/' + DIAG_BUCKET + '/' + caminho
}

// Sobe os BYTES (não Blob: no iPhone o Blob guardado volta vazio e o Storage
// recebia 0 byte). Foto vazia não é reenviada para sempre: vira "perdida".
async function _dSubirFotos(f) {
  const fotos = await dFotosDaFicha(f.uuid_cliente)
  let falhas = 0, perdidas = 0
  for (const ft of fotos) {
    if (ft.enviada) continue
    if (ft.perdida) { perdidas++; continue }
    let bytes = ft.bytes || null
    if (!bytes && ft.blob) { try { bytes = await ft.blob.arrayBuffer() } catch (e) { bytes = null } }
    if (!bytes || !bytes.byteLength) {
      ft.perdida = true; delete ft.blob; await dFotoSalvar(ft); perdidas++
      continue
    }
    const caminho = f.uuid_cliente + '/' + ft.uuid_cliente + '.jpg'
    const { error } = await diagDb.storage.from(DIAG_BUCKET)
      .upload(caminho, bytes, { contentType: ft.mime || 'image/jpeg', upsert: false })
    // reenvio de foto que já subiu: o servidor responde "já existe" — é sucesso
    if (!error || /exist|duplicate|409/i.test(String(error.message || error.statusCode || ''))) {
      ft.enviada = true
      ft.arquivo_url = dUrlFoto(caminho)
      await dFotoSalvar(ft)
    } else {
      falhas++
      console.warn('[diag-sync] foto não subiu (fica pendente):', error.message || error)
    }
  }
  const todas = await dFotosDaFicha(f.uuid_cliente)
  return { falhas, perdidas, registradas: todas.length, payload: todas.filter(ft => ft.enviada).map(ft => ({
    uuid_cliente: ft.uuid_cliente, tema: ft.tema, pergunta_chave: ft.pergunta_chave || null,
    legenda: ft.legenda || null, arquivo_url: ft.arquivo_url, tirada_em: ft.tirada_em,
    lat: ft.lat ?? null, lon: ft.lon ?? null, gps_precisao_m: ft.gps_precisao_m ?? null, gps_origem: ft.gps_origem || null,
  })) }
}

// Áudios: mesmo transporte das fotos (bytes; reenvio de arquivo que já subiu
// = sucesso). Caminho <uuid_cliente da ficha>/<uuid do áudio>.<ext>.
async function _dSubirAudios(f) {
  const audios = await dAudiosDaFicha(f.uuid_cliente)
  let falhas = 0
  for (const a of audios) {
    if (a.enviada) continue
    if (!a.bytes || !a.bytes.byteLength) { a.perdida = true; await dAudioSalvar(a); continue }
    const caminho = f.uuid_cliente + '/' + a.uuid_cliente + '.' + DiagAudio.extensao(a.mime)
    const { error } = await diagDb.storage.from(DIAG_BUCKET_AUDIO)
      .upload(caminho, a.bytes, { contentType: DiagAudio.tipoBase(a.mime), upsert: false })
    if (!error || /exist|duplicate|409/i.test(String(error.message || error.statusCode || ''))) {
      a.enviada = true
      a.arquivo_url = SUPABASE_URL + '/storage/v1/object/public/' + DIAG_BUCKET_AUDIO + '/' + caminho
      await dAudioSalvar(a)
    } else {
      falhas++
      console.warn('[diag-sync] áudio não subiu (fica pendente):', error.message || error)
    }
  }
  const todas = await dAudiosDaFicha(f.uuid_cliente)
  return { falhas, payload: todas.filter(a => a.enviada && a.arquivo_url).map(a => ({
    uuid_cliente: a.uuid_cliente, pergunta_chave: a.pergunta_chave, arquivo_url: a.arquivo_url,
    mime: DiagAudio.tipoBase(a.mime), duracao_s: a.duracao_s ?? null, bytes: a.tamanho ?? null, gravado_em: a.gravado_em || null,
  })) }
}

function _dPayloadFicha(f) {
  return {
    uuid_cliente: f.uuid_cliente, codigo: f.codigo, questionario_id: f.questionario_id,
    municipio_ibge: f.municipio_ibge, comunidade_id: f.comunidade_id || null,
    comunidade_nova: f.comunidade_nova || null,
    localidade_id: f.localidade_id || null, localidade_nova: f.localidade_nova || null, dt_entrevista: f.dt_entrevista,
    iniciada_em: f.iniciada_em, finalizada_em: f.finalizada_em,
    aviso_lido: !!f.aviso_lido, aceitou_participar: !!f.aceitou_participar,
    respostas: f.aceitou_participar ? (f.respostas || {}) : {},
    entrevistado_nome: f.entrevistado_nome || null, obs_localizacao: f.obs_localizacao || null,
    lat: f.lat ?? null, lon: f.lon ?? null, gps_precisao_m: f.gps_precisao_m ?? null, gps_em: f.gps_em || null,
    app_versao: DIAG_APP_VERSAO, dispositivo_id: f.dispositivo_id || null, treino: !!f.treino,
    fotos_registradas: f.aceitou_participar ? (f._fotos_registradas || 0) : 0,
    fotos_autorizadas: f.aceitou_participar && typeof f.fotos_autorizadas === 'boolean' ? f.fotos_autorizadas : null,
    audio_autorizado: f.aceitou_participar && typeof f.audio_autorizado === 'boolean' ? f.audio_autorizado : null,
    // área designada (diag_21): o servidor confere designação, número, GPS e quadrícula
    designacao_id: f.designacao_id || null, numero_designado: f.numero_designado ?? null,
    gps_ini_lat: f.gps_ini_lat ?? null, gps_ini_lon: f.gps_ini_lon ?? null,
    gps_ini_precisao_m: f.gps_ini_precisao_m ?? null, gps_ini_em: f.gps_ini_em || null,
    gps_fim_lat: f.gps_fim_lat ?? null, gps_fim_lon: f.gps_fim_lon ?? null,
    gps_fim_precisao_m: f.gps_fim_precisao_m ?? null, gps_fim_em: f.gps_fim_em || null,
    justificativa_campo: f.justificativa_campo || null, justificativa_concentracao: f.justificativa_concentracao || null,
  }
}

// Envia UMA ficha. Devolve 'ok' | 'rede' (parar a fila) | 'recusada' (seguir a fila)
async function dSyncEnviarFicha(f) {
  f.estado = 'enviando'
  await dFichaSalvar(f)
  let fotos, audios
  try {
    fotos = await _dSubirFotos(f)
    audios = f.aceitou_participar && f.audio_autorizado === true ? await _dSubirAudios(f) : { falhas: 0, payload: [] }
  } catch (e) {
    f.estado = 'pronta'; await dFichaSalvar(f)
    return 'rede'
  }
  f._fotos_registradas = fotos.registradas
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    let resp
    try {
      resp = await diagDb.rpc('diag_enviar_ficha', {
        p_ficha: Object.assign(_dPayloadFicha(f), { audios: audios.payload }), p_moradores: f.aceitou_participar ? (f.moradores || []) : [], p_fotos: fotos.payload,
      })
    } catch (e) {
      resp = { error: e }
    }
    if (!resp.error) {
      f.estado = 'enviada'
      f.status_servidor = 'enviada'
      f.servidor_id = resp.data && resp.data.id
      f.alertas = (resp.data && resp.data.alertas) || []
      const campo = resp.data && resp.data.campo
      if (campo && campo.situacao) {
        f.campo_situacao = campo.situacao
        // o servidor tem a última palavra no número (dois aparelhos, número repetido)
        if (f.aceitou_participar && 'numero' in campo) f.numero_designado = campo.numero
      }
      f.enviada_em = new Date().toISOString()
      f.fotos_pendentes = fotos.falhas > 0
      f.fotos_nao_enviadas = fotos.falhas
      f.fotos_perdidas = fotos.perdidas
      f.audios_pendentes = audios.falhas > 0
      f.erro_msg = null
      f.motivo_devolucao = null
      await dFichaSalvar(f)
      return 'ok'
    }
    const cod = _dCodigoErro(resp.error)
    if (cod === 'codigo_duplicado' && tentativa === 0) {
      // colisão do código legível (reinstalação etc.): gera outro e reenvia
      const mun = ((await dCacheGet('municipios')) || []).find(m => m.ibge === f.municipio_ibge)
      f.codigo = DiagRegras.gerarCodigo(mun ? mun.sigla : 'XXX', f.dt_entrevista, await dDispositivoId(),
                                         await dProximoSeq(f.dt_entrevista), f.treino ? 'TRE' : 'DSA')
      continue
    }
    if (!cod) {                        // rede, 503 do SW, timeout: tenta de novo depois
      f.estado = 'pronta'; await dFichaSalvar(f)
      return 'rede'
    }
    if (cod === 'sem_sessao') { f.estado = 'pronta'; await dFichaSalvar(f); return 'sessao' }
    f.estado = cod === 'sem_permissao' || cod === 'sem_permissao_treino' ? 'aguardando_permissao'
             : /^ja_/.test(cod) ? 'conflito' : 'erro'
    f.erro_msg = String(resp.error.message || resp.error).replace(/^diag:[a-z_]+:\s*/, '')
    await dFichaSalvar(f)
    return 'recusada'
  }
  return 'recusada'
}

// ── Referências para trabalhar offline ─────────────────────────────────
const _D_COLS_Q = 'id,codigo,versao,titulo,estrutura,aviso_entrevistado,status,hash_sha256'

// Ficha devolvida (ou começada) numa versão que não é mais a vigente — ex.:
// treino na v1 já arquivada, ou ficha reconstruída de outro aparelho — precisa
// da estrutura DAQUELA versão para abrir. Baixa as que faltam no aparelho.
async function dSyncGarantirVersoes(usuarioId) {
  const todas = (await dCacheGet('questionarios')) || {}
  const faltam = [...new Set((await dFichasDoUsuario(usuarioId)).map(f => f.questionario_id))]
    .filter(id => id && !todas[id])
  if (!faltam.length || !diagDb) return 0
  const { data, error } = await diagDb.from('diag_questionarios').select(_D_COLS_Q).in('id', faltam)
  if (error || !data) return 0
  data.forEach(q => { todas[q.id] = q })
  await dCacheSet('questionarios', todas)
  return data.length
}

async function dSyncBaixarReferencias(usuarioId) {
  const r = {}
  const COLS_Q = _D_COLS_Q
  const [q, mun, com, sug, treina, loc, painel] = await Promise.all([
    diagDb.from('diag_questionarios').select(COLS_Q)
      .eq('codigo', 'DSA').eq('status', 'publicado').order('versao', { ascending: false }).limit(1),
    diagDb.from('diag_municipios').select('ibge,nome,sigla').order('nome'),
    diagDb.from('diag_comunidades').select('id,municipio_ibge,nome').eq('ativo', true).order('nome'),
    diagDb.rpc('fn_diag_sugestoes'),
    diagDb.rpc('fn_diag_pode_treinar'),
    diagDb.from('diag_localidades').select('id,comunidade_id,nome').eq('ativo', true).order('nome'),
    // Meu painel: números SÓ das fichas deste entrevistador (o banco filtra por auth.uid())
    diagDb.rpc('diag_meu_painel'),
  ])
  if (q.data && q.data[0]) {
    await dCacheSet('questionario', q.data[0])
    // versões antigas continuam no aparelho: rascunho começado na v1 termina na v1
    const todas = (await dCacheGet('questionarios')) || {}
    todas[q.data[0].id] = q.data[0]
    await dCacheSet('questionarios', todas)
    r.questionario = q.data[0].versao
  }
  // modo treino: usa a versão mais nova, mesmo em rascunho (testar antes de publicar)
  if (!treina.error) {
    await dConfigSet('pode_treinar_' + usuarioId, !!treina.data)
    if (treina.data) {
      const qt = await diagDb.from('diag_questionarios').select(COLS_Q).eq('codigo', 'DSA')
        .in('status', ['rascunho', 'publicado']).order('versao', { ascending: false }).limit(1)
      if (qt.data && qt.data[0]) {
        await dCacheSet('questionario_treino', qt.data[0])
        const todas = (await dCacheGet('questionarios')) || {}
        todas[qt.data[0].id] = qt.data[0]
        await dCacheSet('questionarios', todas)
      }
    }
  }
  if (mun.data) await dCacheSet('municipios', mun.data)
  if (com.data) await dCacheSet('comunidades', com.data)
  if (loc.data) await dCacheSet('localidades', loc.data)
  if (painel && painel.data) await dConfigSet('painel_' + usuarioId, painel.data)
  // área designada: setores, minhas designações, ocupação das quadrículas (sem casas)
  try {
    const pk = await diagDb.rpc('diag_campo_pacote')
    if (!pk.error && pk.data) await dCacheSet('campo_pacote', pk.data)
  } catch (e) { console.warn('[diag-sync] pacote de campo:', e) }
  if (sug.data) {
    const porChave = {}
    sug.data.forEach(s => { (porChave[s.chave] = porChave[s.chave] || []).push(s.texto) })
    await dCacheSet('sugestoes', porChave)
  }
  await _dSyncStatusDoServidor(usuarioId)
  await dSyncGarantirVersoes(usuarioId)   // depois: a devolução pode ter trazido ficha de versão antiga
  return r
}

// Traz de volta as fichas DEVOLVIDAS pela coordenação (para corrigir) e
// atualiza o status das já enviadas (validada/descartada).
async function _dSyncStatusDoServidor(usuarioId) {
  const { data: minhas, error } = await diagDb.from('diag_fichas')
    .select('id,uuid_cliente,codigo,questionario_id,municipio_ibge,comunidade_id,comunidade_nova,localidade_id,localidade_nova,dt_entrevista,iniciada_em,finalizada_em,aviso_lido,aceitou_participar,fotos_autorizadas,audio_autorizado,respostas,status,motivo_devolucao,dispositivo_id,treino')
    .eq('entrevistador_id', usuarioId)
  if (error || !minhas) return
  for (const s of minhas) {
    let f = await dFichaObter(s.uuid_cliente)
    if (f && f.usuario_id !== usuarioId) continue
    if (s.status === 'devolvida') {
      if (f && (f.estado === 'rascunho' || f.estado === 'pronta') && f.status_servidor === 'devolvida') continue  // já está sendo corrigida
      if (!f) f = await _dSyncReconstruir(s, usuarioId)
      f.estado = 'rascunho'
      f.status_servidor = 'devolvida'
      f.motivo_devolucao = s.motivo_devolucao
      await dFichaSalvar(f)
    } else if (f && f.estado === 'enviada') {
      if (f.status_servidor !== s.status) { f.status_servidor = s.status; await dFichaSalvar(f) }
    }
  }
}

// ficha devolvida que não está mais no aparelho (limpeza de 7 dias, outro celular)
async function _dSyncReconstruir(s, usuarioId) {
  const [mor, ident, fotos, auds] = await Promise.all([
    diagDb.from('diag_moradores').select('id,ordem,idade,sexo_genero,sexo_genero_outro,parentesco,escolaridade,atividade_principal,e_entrevistado').eq('ficha_id', s.id).order('ordem'),
    diagDb.from('diag_fichas_identificacao').select('entrevistado_nome,lat,lon,gps_precisao_m,gps_em,obs_localizacao').eq('ficha_id', s.id).maybeSingle(),
    diagDb.from('diag_fotos').select('uuid_cliente,tema,pergunta_chave,legenda,arquivo_url,tirada_em').eq('ficha_id', s.id),
    diagDb.from('diag_audios').select('uuid_cliente,pergunta_chave,arquivo_url,mime,duracao_s,bytes,gravado_em').eq('ficha_id', s.id),
  ])
  const ids = (mor.data || []).map(m => m.id)
  const nomes = ids.length
    ? ((await diagDb.from('diag_moradores_identificacao').select('morador_id,nome').in('morador_id', ids)).data || [])
    : []
  const nomePor = {}; nomes.forEach(n => { nomePor[n.morador_id] = n.nome })
  const id = ident.data || {}
  for (const ft of fotos.data || []) {
    await dFotoSalvar(Object.assign({}, ft, { ficha_uuid: s.uuid_cliente, enviada: true, blob: null }))
  }
  // áudio já no servidor: só o registro (sem bytes); a pergunta não volta como "em branco"
  for (const a of auds.data || []) {
    await dAudioSalvar(Object.assign({}, a, { ficha_uuid: s.uuid_cliente, enviada: true, bytes: null, tamanho: a.bytes }))
  }
  return {
    uuid_cliente: s.uuid_cliente, usuario_id: usuarioId, codigo: s.codigo, questionario_id: s.questionario_id,
    municipio_ibge: s.municipio_ibge, comunidade_id: s.comunidade_id, comunidade_nova: s.comunidade_nova,
    localidade_id: s.localidade_id, localidade_nova: s.localidade_nova,
    dt_entrevista: s.dt_entrevista, iniciada_em: s.iniciada_em, finalizada_em: s.finalizada_em,
    aviso_lido: s.aviso_lido, aceitou_participar: s.aceitou_participar, fotos_autorizadas: s.fotos_autorizadas, audio_autorizado: s.audio_autorizado, respostas: s.respostas || {},
    moradores: (mor.data || []).map(m => { const o = Object.assign({}, m, { nome: nomePor[m.id] || '' }); delete o.id; return o }),
    entrevistado_nome: id.entrevistado_nome || '', obs_localizacao: id.obs_localizacao || '',
    lat: id.lat ?? null, lon: id.lon ?? null, gps_precisao_m: id.gps_precisao_m ?? null, gps_em: id.gps_em || null,
    dispositivo_id: s.dispositivo_id, servidor_id: s.id, treino: !!s.treino,
  }
}

// ── Ponto de entrada ────────────────────────────────────────────────────
// Devolve { situacao: 'ok'|'sem_conexao'|'sem_sessao'|'ocupado', enviadas, recusadas, restantes }
async function dSyncRodar(usuarioId, aoProgredir) {
  if (_dSyncRodando) return { situacao: 'ocupado' }
  _dSyncRodando = true
  const res = { situacao: 'ok', enviadas: 0, recusadas: 0, restantes: 0 }
  try {
    if (!diagDb || !(await dSyncTemConexao())) { res.situacao = 'sem_conexao'; return res }
    const sessao = await dSyncGarantirSessao()
    if (sessao !== 'ok') { res.situacao = sessao; return res }

    // pedidos de autorização feitos sem internet
    if (typeof DiagCampo !== 'undefined') {
      try { await DiagCampo.enviarPedidos(usuarioId, diagDb) } catch (e) { console.warn('[diag-sync] pedidos de área:', e) }
    }
    const fila = (await dFichasDoUsuario(usuarioId)).filter(f =>
      f.estado === 'pronta' || f.estado === 'enviando' || f.estado === 'aguardando_permissao' ||
      (f.estado === 'enviada' && (f.fotos_pendentes || f.audios_pendentes) && f.status_servidor !== 'validada' && f.status_servidor !== 'descartada'))
    for (let i = 0; i < fila.length; i++) {
      if (aoProgredir) aoProgredir({ atual: i + 1, total: fila.length, codigo: fila[i].codigo })
      const r = await dSyncEnviarFicha(fila[i])
      if (r === 'ok') res.enviadas++
      else if (r === 'recusada') res.recusadas++
      else { res.situacao = r === 'sessao' ? 'sem_sessao' : 'sem_conexao'; break }
    }
    if (res.situacao === 'ok') {
      await dSyncBaixarReferencias(usuarioId)
      await dConfigSet('ultima_sync_' + usuarioId, new Date().toISOString())
      await dLimparConfirmadas()
    }
    res.restantes = (await dFichasPendentes(usuarioId)).length
    return res
  } finally {
    _dSyncRodando = false
  }
}
