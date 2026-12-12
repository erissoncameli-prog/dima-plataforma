// senha-confirmar — confirmação por senha das telas que ainda conferiam a senha no navegador
// (12/12/2026, limite de tentativas; migração 20261224_seg_senha_tentativa). verify_jwt = true.
//
// { senha, origem }   (JWT do usuário)
//   origem = 'pagamento' | 'viagem_cancelar' | 'atividade' | 'tdr' (só para o registro da tentativa)
//   1. quem chama = o JWT (nunca um id ou e-mail vindo do corpo);
//   2. a senha é conferida no banco com o mesmo bloqueio das assinaturas (_shared/senha.ts →
//      fn_senha_tentativa: 5 erros em 30 min ⇒ 30 min bloqueado), sem abrir sessão nova;
//   3. responde { ok: true } | 401 SENHA_INVALIDA | 429 SENHA_BLOQUEADA (com bloqueado_ate).
//
// Antes, Financeiro (pagamento), Viagens (cancelar protocolo), Atividades e TDRs faziam
// signInWithPassword no navegador: sem limite por conta e incompatível com o captcha do Supabase.
// A senha nunca é gravada nem devolvida.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { conferirSenhaComBloqueio } from '../_shared/senha.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const ORIGENS = ['pagamento', 'viagem_cancelar', 'atividade', 'tdr']

const resp = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false, erro: 'Use POST.' }, 405)
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  let corpo: Record<string, unknown> = {}
  try { corpo = await req.json() } catch { /* vazio */ }

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  const { data: u, error: eU } = await admin.auth.getUser(token)
  if (eU || !u?.user?.email) return resp({ ok: false, erro: 'Sessão inválida. Entre de novo.' }, 401)

  const senha = corpo.senha
  if (typeof senha !== 'string' || !senha || senha.length > 200) return resp({ ok: false, erro: 'Digite sua senha.' }, 400)
  const origem = ORIGENS.includes(String(corpo.origem)) ? String(corpo.origem) : 'outra'

  const sen = await conferirSenhaComBloqueio(admin, u.user.id, u.user.email, senha, 'confirmar:' + origem)
  if (sen.bloqueado_ate) return resp({ ok: false, erro: 'SENHA_BLOQUEADA', bloqueado_ate: sen.bloqueado_ate }, 429)
  if (!sen.ok) return resp({ ok: false, erro: 'SENHA_INVALIDA' }, 401)
  return resp({ ok: true })
})
