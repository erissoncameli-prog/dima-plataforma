/*!
 * Plataforma Inteligente de Gestão de Projetos
 * © 2025–2026 Erisson Cameli Santiago. Todos os direitos reservados.
 */
// ── Resumo da entrevista (com fotos) ao tocar no ponto do mapa ───────────
// Peça única da mesa (js/diagnostico-campo.js) e do app de campo
// (js/diag-app.js). Lê com a sessão da pessoa: o RLS decide quem vê
// (quem gere = todas; entrevistador = só as próprias). Nada fica guardado.
// Depende de: DiagRegras, esc (config.js).
;(function (raiz) {
  // chave no questionário → rótulo curto (só sai a que existe na versão e foi respondida)
  const PERGUNTAS = [['tempo_comunidade', 'Tempo na comunidade'], ['moradia_situacao', 'Moradia'], ['energia_fonte', 'Energia'], ['agua_fonte', 'Água'],
    ['renda_faixa', 'Renda da família'], ['producao_atividades', 'Produção'], ['terra_situacao', 'Terra'], ['prioridade_1', '1ª prioridade']]
  const FOTO_TEMA = { moradia: 'Moradia', agua: 'Água', esgoto: 'Esgoto', lixo: 'Lixo', producao: 'Produção', acesso: 'Acesso', ambiental: 'Ambiental', outro: 'Outra' }
  const SITUACAO = { enviada: 'Aguardando', devolvida: 'Devolvida', validada: 'Validada', descartada: 'Descartada' }
  const LOCAL = { dentro: 'dentro da área', borda: 'na divisa', impreciso: 'GPS impreciso', sem_gps: 'sem GPS', fora: 'fora da área', sem_designacao: 'sem designação' }
  const COLS = 'id,codigo,status,questionario_id,respostas,alertas,aceitou_participar,dt_entrevista,finalizada_em,entrevistador_id,localidade_id,localidade_nova,fotos_autorizadas,fotos_registradas'

  const data = d => d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR') : '—'
  const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Rio_Branco' })

  // resposta em texto (também usada na ficha aberta da Validação)
  function valor(p, resp) {
    const v = resp[p.chave]
    const outro = resp[p.chave + '_outro']
    const rot = x => { const o = (p.opcoes || []).find(o => o.v === x); return o ? o.r : x }
    if (v === '_nr') return { txt: 'Não respondeu', nr: true }
    if (p.tipo === 'unica') return { txt: rot(v) + (v === 'outro' && outro ? ': ' + outro : '') }
    if (p.tipo === 'multipla') return { txt: (v || []).map(x => rot(x) + (x === 'outro' && outro ? ': ' + outro : '')).join(' · ') }
    if (p.tipo === 'data') return { txt: data(v) }
    if (p.tipo === 'decimal' || p.tipo === 'inteiro') return { txt: String(v).replace('.', ',') + (p.unidade ? ' ' + p.unidade : '') }
    return { txt: String(v) }
  }

  // alvo: { id } ou { uuid_cliente }; questionario(id) → { estrutura }
  async function buscar(cli, alvo, questionario) {
    const pedido = cli.from('diag_fichas').select(COLS).eq(alvo.id ? 'id' : 'uuid_cliente', alvo.id || alvo.uuid_cliente).maybeSingle()
    let fic = null, id = alvo.id
    if (!id) {
      fic = await pedido
      if (fic.error) throw fic.error
      if (!fic.data) throw new Error('ficha não encontrada')
      id = fic.data.id
    }
    const [f1, ident, mor, fts, aud] = await Promise.all([
      fic || pedido,
      cli.from('diag_fichas_identificacao').select('entrevistado_nome').eq('ficha_id', id).maybeSingle(),
      cli.from('diag_moradores').select('id').eq('ficha_id', id),
      cli.from('diag_fotos').select('id,tema,legenda,arquivo_url,tirada_em').eq('ficha_id', id).order('tirada_em'),
      cli.from('diag_audios').select('pergunta_chave').eq('ficha_id', id),
    ])
    const erro = [f1, ident, mor, fts, aud].find(r => r.error)
    if (erro) throw erro.error
    const f = f1.data
    if (!f) throw new Error('ficha não encontrada')
    const [q, loc] = await Promise.all([
      questionario(f.questionario_id),
      f.localidade_id ? cli.from('diag_localidades').select('nome').eq('id', f.localidade_id).maybeSingle() : { data: null },
    ])
    return { f, q, nome: ident.data && ident.data.entrevistado_nome, nMoradores: (mor.data || []).length, fotos: fts.data || [],
      audios: aud.data || [], localidade: f.localidade_nova || (loc.data || {}).nome }
  }

  const linha = (r, v) => v ? '<dt>' + esc(r) + '</dt><dd>' + esc(v) + '</dd>' : ''
  const fotoTexto = ft => (FOTO_TEMA[ft.tema] || ft.tema) + (ft.legenda ? ' · ' + ft.legenda : '')

  function html(r) {
    const f = r.f
    if (!f.aceitou_participar) return '<p class="dgc-nota">A família não aceitou participar. Só local, data e entrevistador foram registrados.</p>'
    const resp = f.respostas || {}
    const porChave = r.q ? DiagRegras.porChave(r.q.estrutura) : {}
    const val = k => porChave[k] && resp[k] != null && resp[k] !== '' && !(Array.isArray(resp[k]) && !resp[k].length) ? valor(porChave[k], resp).txt : ''
    const idade = resp.idade != null && resp.idade !== '_nr' ? resp.idade + ' anos' : ''
    const quem = [r.nome, val('sexo_genero'), idade].filter(Boolean).join(' · ')
    const semTexto = r.audios.filter(a => { const v = resp[a.pergunta_chave]; return typeof v !== 'string' || !v.trim() || v === '_nr' }).length
    const respostas = PERGUNTAS.map(([k, t]) => linha(t, val(k))).join('')
    const nAvisos = (f.alertas || []).length
    const pend = [nAvisos ? nAvisos + (nAvisos === 1 ? ' aviso' : ' avisos') + ' da revisão' : '',
      semTexto ? semTexto + (semTexto === 1 ? ' áudio' : ' áudios') + ' sem transcrição' : ''].filter(Boolean).join(' · ')
    return '<dl>' + linha('Entrevistado(a)', quem) + linha('Localidade', r.localidade) + linha('Moradores', r.nMoradores ? String(r.nMoradores) : '') + '</dl>' +
      (pend ? '<p class="dgc-b-pend">' + esc(pend) + '</p>' : '') +
      '<h5>Fotos' + (r.fotos.length ? ' (' + r.fotos.length + ')' : '') + '</h5>' + htmlFotos(f, r.fotos) +
      (respostas ? '<h5>Respostas principais</h5><dl>' + respostas + '</dl>' : '')
  }
  // cada miniatura leva data-foto="i"; quem chama assina o endereço e abre a ampliação
  function htmlFotos(f, fotos) {
    const faltam = (f.fotos_registradas || 0) - fotos.length
    const nota = f.fotos_autorizadas === false ? 'A família não autorizou fotos.'
      : faltam > 0 ? 'O entrevistador registrou ' + f.fotos_registradas + '; ' + (fotos.length ? 'chegaram ' + fotos.length : 'nenhuma chegou') + ' até agora.'
      : fotos.length ? '' : 'Nenhuma foto nesta entrevista.'
    return (fotos.length ? '<div class="dgc-b-fotos">' + fotos.map((ft, i) =>
        '<button type="button" data-foto="' + i + '" aria-label="Ampliar foto ' + (i + 1) + ': ' + esc(fotoTexto(ft)) + '"><img data-arquivo-src="' + esc(ft.arquivo_url) + '" alt=""></button>').join('') + '</div>' : '') +
      (nota ? '<p class="dgc-nota">' + esc(nota) + '</p>' : '')
  }

  raiz.DiagResumo = { buscar, html, linha, valor, fotoTexto, data, hora, SITUACAO, LOCAL }
})(window)
