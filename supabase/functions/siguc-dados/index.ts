// siguc-dados — Mapa Interativo, etapa 5 (28/11/2026, migração 20261128_mapa_etapa5_siguc).
// Ponte de LEITURA para a API de dados ambientais do SIGUC (Edge Function
// api-dados-ambientais, migration 369 do SIGUC): alertas DETER, focos de calor,
// séries anuais (linha do tempo), embargos e ASV. O DIMA não coleta nada disso.
//
//   GET  /siguc-dados/v1/<rota>?…      (JWT do usuário)
//   POST /siguc-dados/v1/focos-poligono {geojson}
//
// 1. quem chama = o JWT; só usuário ATIVO com o módulo Mapa (fn_usuario_modulo);
// 2. a chave do SIGUC fica em integracao_chaves (só service_role) e nunca sai daqui;
// 3. só as rotas da lista passam; a resposta do SIGUC volta como veio (dado público,
//    sem dado pessoal: a ASV vem sem CPF/CNPJ e sem detentor);
// 4. respostas GET ficam 60 s em memória (várias pessoas abrindo o mapa = 1 pedido ao SIGUC).
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const SIGUC = 'https://atqtybcsvepdabsvgaly.supabase.co/functions/v1/api-dados-ambientais'
const ROTAS = new Set(['/v1/alertas', '/v1/focos', '/v1/resumo-anual', '/v1/focos-ano', '/v1/focos-poligono', '/v1/embargos', '/v1/asv', '/v1/coletas'])
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const resp = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', ...extra } })

let chave: string | null = null
const cache = new Map<string, { em: number; status: number; corpo: string }>()

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  const { data: u, error: eU } = await admin.auth.getUser(token)
  if (eU || !u?.user) return resp({ erro: 'Sessão inválida. Entre de novo.' }, 401)
  const { data: pode } = await admin.rpc('fn_usuario_modulo', { p_uid: u.user.id, p_modulo: 'mapa' })
  if (!pode) return resp({ erro: 'Sem acesso ao Mapa Interativo.' }, 403)

  const url = new URL(req.url)
  const rota = url.pathname.replace(/^.*\/siguc-dados/, '')
  if (!ROTAS.has(rota)) return resp({ erro: 'rota inexistente' }, 404)
  if ((rota === '/v1/focos-poligono') !== (req.method === 'POST')) return resp({ erro: 'método não aceito' }, 405)

  if (!chave) {
    const { data } = await admin.from('integracao_chaves').select('chave').eq('nome', 'siguc_api').maybeSingle()
    chave = data?.chave || null
    if (!chave) return resp({ erro: 'Integração com o SIGUC não configurada.' }, 503)
  }

  const alvo = SIGUC + rota + url.search
  if (req.method === 'GET') {
    const c = cache.get(alvo)
    if (c && Date.now() - c.em < 60000) return resp(c.corpo, c.status, { 'X-Cache': 'hit' })
  }
  try {
    const r = await fetch(alvo, {
      method: req.method,
      headers: { 'x-api-key': chave, 'Content-Type': 'application/json' },
      body: req.method === 'POST' ? await req.text() : undefined,
      signal: AbortSignal.timeout(25000),
    })
    const corpo = await r.text()
    if (req.method === 'GET' && r.ok) {
      cache.set(alvo, { em: Date.now(), status: r.status, corpo })
      if (cache.size > 200) cache.delete(cache.keys().next().value!)
    }
    if (r.status === 401) chave = null   // chave trocada: relê na próxima
    return resp(corpo, r.status)
  } catch (e) {
    return resp({ erro: 'O SIGUC não respondeu: ' + String((e as Error).message || e).slice(0, 120) }, 502)
  }
})
