// Mapa Interativo · quem pode usar os servidores de imagem (/api/sentinel, /api/planet).
// O prefixo `_` faz a Vercel não transformar este arquivo em função.
//
// Os tiles são pedidos por <img> (o navegador manda o Referer da página) e as listas
// por fetch (manda Origin). Só a própria plataforma passa — assim outro site não
// gasta a cota do Copernicus/Planet usando o nosso servidor (no SIGUC os servidores
// aceitavam qualquer site: achado de 28/11/2026). O Referer pode ser forjado por quem
// chama de fora do navegador; o cache da Vercel e a cota do próprio Copernicus limitam
// o resto. Domínio novo da plataforma ⇒ acrescentar em DIMA_ORIGENS (ou na variável
// DIMA_ORIGENS_EXTRA da Vercel, separado por vírgula).

const DIMA_ORIGENS = [
  'https://fundobrasilonu-plataforma.vercel.app',
]

function _hostPermitido(url) {
  try {
    const u = new URL(url)
    const extra = String(process.env.DIMA_ORIGENS_EXTRA || '').split(',').map(s => s.trim()).filter(Boolean)
    if ([...DIMA_ORIGENS, ...extra].includes(u.origin)) return true
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true          // desenvolvimento
    if (/^fundobrasilonu-plataforma-[a-z0-9-]+\.vercel\.app$/.test(u.hostname)) return true   // prévias da Vercel
    return false
  } catch (_) { return false }
}

// true = pedido veio de uma página da plataforma
function origemPermitida(req) {
  const o = req.headers.origin || req.headers.referer || req.headers.referrer || ''
  return !!o && _hostPermitido(o)
}

// CORS só para a origem permitida (fetch das listas); tiles por <img> não precisam de CORS.
function cabecalhosCors(req, res) {
  const o = req.headers.origin
  if (o && _hostPermitido(o)) { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Vary', 'Origin') }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
}

module.exports = { origemPermitida, cabecalhosCors }
