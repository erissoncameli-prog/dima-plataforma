// mapa-confirmar — confirmação por senha das gravações do Mapa Interativo (28/11/2026,
// migração 20261128_mapa_etapa1_a). Antes a tela conferia a senha no navegador
// (signInWithPassword), sem bloqueio por tentativas.
//
// { acao: 'criar'|'editar'|'excluir', senha }   (JWT do usuário)
//   1. quem chama = o JWT (nunca um id vindo do corpo);
//   2. bloqueio por tentativas: o mesmo da assinatura de remanejamento
//      (fn_rem_senha_bloqueada_ate / fn_rem_registrar_tentativa: 5 erros em 30 min ⇒ 30 min bloqueado);
//   3. a senha é reconfirmada no servidor; a sessão criada para conferir é encerrada na hora e a
//      senha nunca é gravada;
//   4. devolve uma confirmação de uso único (5 min, fn_mapa_confirmacao_emitir, só service_role),
//      que a função de gravação do mapa consome (fn_mapa_ponto_salvar etc.). Quem pode gravar
//      continua decidido pelo banco (fn_mapa_pode_editar).
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const resp = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false, erro: 'Use POST.' }, 405)
  const admin = createClient(SUPABASE_URL, SERVICE_KEY)
  let corpo: Record<string, unknown> = {}
  try { corpo = await req.json() } catch { /* vazio */ }

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  const { data: u, error: eU } = await admin.auth.getUser(token)
  if (eU || !u?.user?.email) return resp({ ok: false, erro: 'Sessão inválida. Entre de novo.' }, 401)
  const usuarioId = u.user.id

  const { acao, senha } = corpo as Record<string, string>
  if (!['criar', 'editar', 'excluir'].includes(acao) || typeof senha !== 'string' || !senha) {
    return resp({ ok: false, erro: 'Dados incompletos (ação e senha).' }, 400)
  }

  const { data: bloqueadoAte } = await admin.rpc('fn_rem_senha_bloqueada_ate', { p_usuario_id: usuarioId })
  if (bloqueadoAte) return resp({ ok: false, erro: 'SENHA_BLOQUEADA', bloqueado_ate: bloqueadoAte }, 429)

  const ok = await conferirSenha(u.user.email, senha)
  await admin.rpc('fn_rem_registrar_tentativa', { p_usuario_id: usuarioId, p_sucesso: ok })
  if (!ok) return resp({ ok: false, erro: 'SENHA_INVALIDA' }, 401)

  const { data, error } = await admin.rpc('fn_mapa_confirmacao_emitir', { p_usuario_id: usuarioId, p_acao: acao })
  if (error) return resp({ ok: false, erro: error.message }, 409)
  return resp({ ok: true, confirmacao: data })
})

async function conferirSenha(email: string, senha: string): Promise<boolean> {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: senha }),
  })
  if (!r.ok) return false
  const j = await r.json().catch(() => null)
  if (j?.access_token) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: 'POST', headers: { apikey: ANON_KEY, Authorization: `Bearer ${j.access_token}` },
    }).catch(() => {})
  }
  return !!j?.access_token
}
