// ── DIMA · Mapa Interativo — preferências do mapa na conta (etapa 6, A9) ──
// Adaptado do Mapa das UCs do SIGUC-AC (mesmo autor; NOTICE seção 4).
// As preferências continuam no aparelho (cada módulo lê e grava as suas chaves no
// localStorage, como sempre). Este módulo só copia essas chaves para a conta
// (tabela mapa_preferencias, cada pessoa a sua) e, ao abrir o mapa em outro
// aparelho, traz a cópia da conta ANTES de o mapa montar.
//   • Ao abrir: se a conta tem versão mais nova que a última sincronizada neste
//     aparelho, ela vale (escreve as chaves no aparelho).
//   • Depois: a cada 30 s e ao sair da aba, se algo mudou, grava na conta.
//   • Falhou a leitura (sem rede)? Não grava nada nessa visita: evita apagar a
//     cópia da conta com o estado vazio de um aparelho novo.
// Chave nova de preferência do mapa ⇒ acrescentar em MPF_CHAVES.

const MPF_CHAVES = ['dima_camadas_vis', 'dima_mapa_base', 'dima_uc_cores', 'dima_pa_estilo', 'dima_meio_fisico',
  'dima_zee', 'dima_mapa_legenda', 'dima_car_panel_width', 'dima_mapa_vista', 'dima_mapa_ordem', 'dima_mapa_vistas']
const MPF_SINC = 'dima_mapa_pref_sinc'   // { em, foto } da última sincronização neste aparelho
const _mpf = { pronto: false, salvando: false, timer: null }

function _mpfLer(k) { try { return localStorage.getItem(k) } catch (e) { return null } }
function _mpfFoto() { const o = {}; MPF_CHAVES.forEach(k => { const v = _mpfLer(k); if (v != null) o[k] = v }); return o }
function _mpfTexto(o) { return JSON.stringify(Object.keys(o || {}).sort().reduce((a, k) => (a[k] = o[k], a), {})) }
function _mpfSinc() { try { return JSON.parse(_mpfLer(MPF_SINC) || 'null') || {} } catch (e) { return {} } }
function _mpfMarcar(em, foto) { try { localStorage.setItem(MPF_SINC, JSON.stringify({ em, foto: _mpfTexto(foto) })) } catch (e) {} }

// Antes de montar o mapa. Devolve true se trouxe preferências da conta.
async function mapaPrefCarregar() {
  const uid = appState?.usuario?.id
  if (!uid) return false
  try {
    const consulta = db.from('mapa_preferencias').select('dados, atualizado_em').eq('usuario_id', uid).maybeSingle()
    const { data, error } = await Promise.race([consulta, new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 4000))])
    if (error) throw error
    _mpf.pronto = true
    if (!data) return false
    const sinc = _mpfSinc()
    const remoto = data.dados || {}
    if (sinc.em && new Date(sinc.em) >= new Date(data.atualizado_em)) return false   // este aparelho já está em dia
    if (_mpfTexto(remoto) === _mpfTexto(_mpfFoto())) { _mpfMarcar(data.atualizado_em, remoto); return false }
    MPF_CHAVES.forEach(k => {
      try { if (k in remoto) localStorage.setItem(k, String(remoto[k])); else localStorage.removeItem(k) } catch (e) {}
    })
    _mpfMarcar(data.atualizado_em, remoto)
    return true
  } catch (e) {
    console.warn('[mapa] preferências da conta não lidas:', e.message || e)
    return false
  }
}

async function mapaPrefSalvar() {
  const uid = appState?.usuario?.id
  if (!_mpf.pronto || _mpf.salvando || !uid) return
  const foto = _mpfFoto()
  if (_mpfTexto(foto) === (_mpfSinc().foto || _mpfTexto({}))) return
  _mpf.salvando = true
  try {
    const { data, error } = await db.from('mapa_preferencias').upsert({ usuario_id: uid, dados: foto }, { onConflict: 'usuario_id' })
      .select('atualizado_em').single()
    if (error) throw error
    _mpfMarcar(data.atualizado_em, foto)
  } catch (e) {
    console.warn('[mapa] preferências não gravadas na conta:', e.message || e)
  } finally {
    _mpf.salvando = false
  }
}

function mapaPrefVigiar() {
  clearInterval(_mpf.timer)
  _mpf.timer = setInterval(mapaPrefSalvar, 30000)
  document.addEventListener('visibilitychange', () => { if (document.hidden) mapaPrefSalvar() })
  window.addEventListener('pagehide', () => { mapaPrefSalvar() })
}
