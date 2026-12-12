// patrimonio-termo — aceite ou recusa do termo de responsabilidade/empréstimo do Patrimônio
// (docs/patrimonio/plano.md, Fase 2; migração 20261116_pat_02_guarda).
//
// { termo_id, decisao: 'aceitar'|'recusar', motivo?, hash, senha }   (JWT do usuário)
//   1. quem chama = o JWT (nunca um id vindo do corpo);
//   2 e 3. a senha de login é conferida no banco com o bloqueio por tentativas (_shared/senha.ts →
//      fn_senha_tentativa: 5 erros em 30 min ⇒ 30 min bloqueado; a senha nunca é gravada);
//   4. fn_pat_termo_decidir (só service_role) confere que a pessoa é a indicada no termo e que
//      o hash que ela viu é o do termo + bens ao vivo (mudou ⇒ DOCUMENTO_ALTERADO).
//
// { acao: 'decidir_baixa', baixa_id, decisao: 'aprovar'|'devolver', motivo?, hash, senha }
//   mesma porta para o PEDIDO DE BAIXA (migração 20261117_pat_03_ocorrencias): super_admin/coordenação
//   que não pediu aprova ou devolve; chama fn_pat_baixa_decidir (só service_role; hash do pedido + bem).
//
// { acao: 'assinar_inventario', inventario_id, hash, senha }
//   ASSINATURA DO INVENTÁRIO (migração 20261118_pat_04_inventario): membro da comissão assina o resultado;
//   fn_pat_inv_assinar (só service_role) confere o hash; a última assinatura efetiva o inventário.
//
// { acao: 'assinar_devolucao', devolucao: { local_id, data?, observacao?, itens: [{ bem_id, condicao, responsavel_id }] }, senha }
//   TERMO DE DEVOLUÇÃO (migração 20261208_pat_08_devolucao_assinada): quem recebe os bens de volta
//   (gestor patrimonial ou coordenação, nunca quem devolve) assina com a senha; fn_pat_devolucao_assinar
//   (só service_role) confere que cada bem ainda está com quem a tela mostrou (mudou ⇒ DOCUMENTO_ALTERADO)
//   e grava um TD-AAAA-NNNN por pessoa que devolve.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { conferirSenhaComBloqueio } from '../_shared/senha.ts'
import { ipDoPedido } from '../_shared/origem.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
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

  const { acao, termo_id, baixa_id, inventario_id, decisao, motivo, hash, senha } = corpo as Record<string, string>
  const ehBaixa = acao === 'decidir_baixa'
  const ehInv = acao === 'assinar_inventario'
  const ehDev = acao === 'assinar_devolucao'
  const devolucao = corpo.devolucao as Record<string, unknown> | undefined
  if (ehDev) {
    const itens = devolucao?.itens
    if (!devolucao || typeof devolucao !== 'object' || !Array.isArray(itens) || !itens.length || typeof senha !== 'string' || !senha) {
      return resp({ ok: false, erro: 'Dados incompletos (bens devolvidos, local e senha).' }, 400)
    }
  } else {
    const alvo = ehInv ? inventario_id : ehBaixa ? baixa_id : termo_id
    const decisoes = ehBaixa ? ['aprovar', 'devolver'] : ['aceitar', 'recusar']
    const decisaoOk = ehInv || decisoes.includes(decisao)
    if (!alvo || !decisaoOk || !hash || typeof senha !== 'string' || !senha) {
      return resp({ ok: false, erro: 'Dados incompletos (documento, decisão, hash e senha).' }, 400)
    }
  }

  const sen = await conferirSenhaComBloqueio(admin, usuarioId, u.user.email, senha, 'patrimonio:' + String(corpo.acao || 'termo'))
  if (sen.bloqueado_ate) return resp({ ok: false, erro: 'SENHA_BLOQUEADA', bloqueado_ate: sen.bloqueado_ate }, 429)
  if (!sen.ok) return resp({ ok: false, erro: 'SENHA_INVALIDA' }, 401)

  const ip = ipDoPedido(req.headers)  // cf-connecting-ip, IP completo (_shared/origem.ts)
  const ua = req.headers.get('user-agent')
  const { data, error } = ehDev
    ? await admin.rpc('fn_pat_devolucao_assinar', {
        p_usuario_id: usuarioId, p: devolucao, p_ip: ip, p_user_agent: ua,
      })
    : ehInv
    ? await admin.rpc('fn_pat_inv_assinar', {
        p_usuario_id: usuarioId, p_inv: inventario_id, p_hash: hash, p_ip: ip, p_user_agent: ua,
      })
    : ehBaixa
    ? await admin.rpc('fn_pat_baixa_decidir', {
        p_usuario_id: usuarioId, p_baixa: baixa_id, p_decisao: decisao, p_parecer: motivo ?? null,
        p_hash: hash, p_ip: ip, p_user_agent: ua,
      })
    : await admin.rpc('fn_pat_termo_decidir', {
        p_usuario_id: usuarioId, p_termo: termo_id, p_decisao: decisao, p_motivo: motivo ?? null,
        p_hash: hash, p_ip: ip, p_user_agent: ua,
      })
  if (error) return resp({ ok: false, erro: error.message }, 409)
  return resp({ ok: true, resultado: data })
})

