// tdr-fase — mudança de fase do TDR com a senha conferida no servidor
// (docs/tdr/plano-construcao.md, Fase 0; migração 20261129_tdr_00_fluxo_fases).
//
// { tdr_id, para, motivo?, dt?, hash, senha }   (JWT do usuário)
//   para = 'submetido' | 'em_avaliacao' | 'pendente_correcao' | 'em_revisao_unesco' | 'aprovado' | 'contratado'
//   1. quem chama = o JWT (nunca um id vindo do corpo);
//   2 e 3. a senha de login é conferida no banco com o bloqueio por tentativas (_shared/senha.ts →
//      fn_senha_tentativa: 5 erros em 30 min ⇒ 30 min bloqueado; a senha nunca é gravada);
//   4. fn_tdr_mudar_fase (só service_role) confere quem pode cada passo, o motivo da devolução
//      (≥ 20) e o hash que a pessoa viu (mudou ⇒ DOCUMENTO_ALTERADO); grava tdr_acoes e avisa a
//      equipe do TDR no sino.
//
// Licitação (migração 20261211_lic_correcao_anulacao; só super_admin, conferido no banco):
// { acao: 'corrigir_licitacao', rodada_id, p: {campos que mudaram}, motivo, hash, senha } → fn_lic_corrigir
// { acao: 'anular_licitacao',   rodada_id, motivo, hash, senha }                          → fn_lic_anular
//   mesma senha e mesmo bloqueio; hash = fn_lic_hash(rodada) que a tela leu.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { conferirSenhaComBloqueio } from '../_shared/senha.ts'

const CORS = {
  'Access-Control-Allow-Origin': 'https://fundobrasilonu-plataforma.vercel.app',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const FASES = ['submetido', 'em_avaliacao', 'pendente_correcao', 'em_revisao_unesco', 'aprovado', 'contratado']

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

  const acao = typeof corpo.acao === 'string' ? corpo.acao : 'fase'
  if (acao === 'corrigir_licitacao' || acao === 'anular_licitacao') {
    const { rodada_id, motivo, hash, senha } = corpo as Record<string, string>
    const p = corpo.p
    if (!rodada_id || !hash || typeof senha !== 'string' || !senha || typeof motivo !== 'string'
        || (acao === 'corrigir_licitacao' && (!p || typeof p !== 'object' || Array.isArray(p)))) {
      return resp({ ok: false, erro: 'Dados incompletos (rodada, motivo, hash e senha).' }, 400)
    }
    { const falha = await falhaDeSenha(admin, usuarioId, u.user.email, senha); if (falha) return falha }
    const { data, error } = acao === 'corrigir_licitacao'
      ? await admin.rpc('fn_lic_corrigir', { p_usuario: usuarioId, p_rodada: rodada_id, p, p_motivo: motivo, p_hash: hash })
      : await admin.rpc('fn_lic_anular', { p_usuario: usuarioId, p_rodada: rodada_id, p_motivo: motivo, p_hash: hash })
    if (error) return resp({ ok: false, erro: error.message }, 409)
    return resp({ ok: true, resultado: data })
  }
  if (acao !== 'fase') return resp({ ok: false, erro: 'Ação desconhecida.' }, 400)

  const { tdr_id, para, motivo, dt, hash, senha } = corpo as Record<string, string>
  if (!tdr_id || !FASES.includes(para) || !hash || typeof senha !== 'string' || !senha) {
    return resp({ ok: false, erro: 'Dados incompletos (TDR, fase, hash e senha).' }, 400)
  }
  if (dt && !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return resp({ ok: false, erro: 'Data inválida.' }, 400)

  { const falha = await falhaDeSenha(admin, usuarioId, u.user.email, senha); if (falha) return falha }

  const { data, error } = await admin.rpc('fn_tdr_mudar_fase', {
    p_usuario: usuarioId, p_tdr: tdr_id, p_para: para, p_motivo: motivo ?? null, p_hash: hash, p_dt: dt || null,
  })
  if (error) return resp({ ok: false, erro: error.message }, 409)
  return resp({ ok: true, resultado: data })
})

// bloqueio por tentativas + senha; devolve a resposta de erro, ou null se a senha confere
async function falhaDeSenha(admin: ReturnType<typeof createClient>, usuarioId: string, email: string, senha: string) {
  const sen = await conferirSenhaComBloqueio(admin, usuarioId, email, senha, 'tdr-fase')
  if (sen.bloqueado_ate) return resp({ ok: false, erro: 'SENHA_BLOQUEADA', bloqueado_ate: sen.bloqueado_ate }, 429)
  return sen.ok ? null : resp({ ok: false, erro: 'SENHA_INVALIDA' }, 401)
}

