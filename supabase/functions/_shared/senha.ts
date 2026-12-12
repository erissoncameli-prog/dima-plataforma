// Reconfirmação da senha de login no servidor, com o bloqueio por tentativas (12/12/2026,
// migração 20261224_seg_senha_tentativa).
//
// Caminho principal: fn_senha_tentativa (só service_role) confere a senha no banco (hash bcrypt de
// auth.users) e grava a tentativa sob uma trava por pessoa — tentativas simultâneas não furam o limite
// (5 erros em 30 min ⇒ 30 min bloqueado) e não há login no Auth (que sairia do IP do servidor e deixaria
// de funcionar com o captcha do Supabase ligado).
//
// Caminho de reserva (migração ainda não aplicada, ou hash que não é bcrypt): o fluxo antigo —
// fn_rem_senha_bloqueada_ate + login no Auth (a sessão criada é encerrada na hora) + fn_rem_registrar_tentativa.
// ⚠️ Com o captcha do Supabase ligado, o caminho de reserva recusa tudo: a migração tem de estar aplicada antes.
//
// A senha nunca é gravada nem devolvida.
// deno-lint-ignore-file no-explicit-any

export type ResultadoSenha = { ok: boolean, bloqueado_ate?: string | null }

export async function conferirSenhaComBloqueio (
  admin: any, usuarioId: string, email: string, senha: string, origem: string,
): Promise<ResultadoSenha> {
  const { data, error } = await admin.rpc('fn_senha_tentativa', {
    p_usuario_id: usuarioId, p_senha: senha, p_origem: origem,
  })
  if (!error && data && typeof data.ok === 'boolean') {
    if (data.ok) return { ok: true }
    return { ok: false, bloqueado_ate: data.bloqueado_ate || null }
  }
  if (error) console.warn('fn_senha_tentativa indisponível, caminho de reserva:', error.message)

  // ── reserva ──
  const { data: bloq } = await admin.rpc('fn_rem_senha_bloqueada_ate', { p_usuario_id: usuarioId })
  if (bloq) return { ok: false, bloqueado_ate: bloq }
  const ok = await loginNoAuth(email, senha)
  await admin.rpc('fn_rem_registrar_tentativa', { p_usuario_id: usuarioId, p_sucesso: ok })
  return { ok }
}

async function loginNoAuth (email: string, senha: string): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!
  if (!email || !senha) return false
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: senha }),
  })
  if (!r.ok) return false
  const j = await r.json().catch(() => null)
  // encerra a sessão criada só para conferir a senha
  if (j?.access_token) {
    await fetch(`${url}/auth/v1/logout?scope=local`, {
      method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${j.access_token}` },
    }).catch(() => {})
  }
  return !!j?.access_token
}
