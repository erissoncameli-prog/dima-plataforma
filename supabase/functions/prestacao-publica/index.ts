import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { logosEmail } from '../_shared/logos-email.ts'
import { emailDeTexto } from '../_shared/email-modelo.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const REMETENTE = '"Projeto DIMA – UNESCO/SEMA-AC" <fundobrasilonuacre@gmail.com>'
const SITE_URL  = 'https://fundobrasilonu-plataforma.vercel.app'

function emailPrestacaoAdmin(proto: any, viajante: any, logos: any): string {
  const num  = proto?.numero || '—'
  const dest = proto?.destino_principal || '—'
  const nome = viajante?.nome || '—'
  const agora = new Date().toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco' })
  return emailDeTexto(
    `O viajante abaixo enviou os documentos de prestação de contas pelo link do e-mail e a submissão aguarda sua validação na plataforma.\n\n` +
    `VIAJANTE: ${esc(nome)}\nPROTOCOLO: ${esc(num)}\nDESTINO: ${esc(dest)}\nENVIADO EM: ${esc(agora)}`,
    { logos, titulo: 'Prestação de contas enviada — aguarda validação', sobre: `Viagens e diárias · ${num}`,
      botao: { url: `${SITE_URL}/pages/viagens.html`, label: 'Validar na plataforma' },
      motivo: 'Você recebe este e-mail porque acompanha as viagens do Projeto DIMA.' })
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function erro(msg: string, status = 400) {
  return json({ ok: false, error: msg }, status)
}

async function validarToken(supabase: any, token: string) {
  const { data } = await supabase
    .from('prestacao_tokens')
    .select('viajante_id, protocolo_id')
    .eq('token', token)
    .gt('expires_at', new Date().toISOString())
    .single()
  return data as { viajante_id: string; protocolo_id: string } | null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const url = new URL(req.url)
  const action = url.searchParams.get('action') || 'info'

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // ── GET ?action=info&token=xxx ───────────────────────────────
  // Retorna dados do viajante e protocolo para exibir na página pública
  if (req.method === 'GET' && action === 'info') {
    const token = url.searchParams.get('token')
    if (!token) return erro('Token ausente')

    const { data: tk } = await supabase
      .from('prestacao_tokens')
      .select(`
        viajante_id, protocolo_id, expires_at,
        viajante:viagem_viajantes(id, nome, tem_passagem, sit_passagem, relatorio_url, relatorio_nome, cartoes_embarque_urls),
        protocolo:viagem_protocolos(numero, destino_principal, dt_saida, dt_retorno)
      `)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .single()

    if (!tk) return erro('Token inválido ou expirado', 404)

    // Cartões de embarque são obrigatórios quando houve passagem comprada (mesma regra de fn_viagem_prestacao_falta)
    const v: any = tk.viajante
    const viajante = v ? { ...v, exige_cartoes: !!v.tem_passagem && v.sit_passagem === 'aprovado' } : v
    return json({ ok: true, viajante, protocolo: tk.protocolo })
  }

  // ── POST ?action=signed-url ──────────────────────────────────
  // Gera URL assinada para upload direto ao Supabase Storage (evita limite de body da Edge Function)
  if (req.method === 'POST' && action === 'signed-url') {
    const body = await req.json().catch(() => null)
    if (!body) return erro('Corpo da requisição inválido')

    const { token, tipo, ext, index = 0 } = body
    if (!token || !tipo || !ext) return erro('token, tipo e ext são obrigatórios')
    if (!['relatorio', 'embarque'].includes(tipo)) return erro('tipo deve ser relatorio ou embarque')

    const tk = await validarToken(supabase, token)
    if (!tk) return erro('Token inválido ou expirado', 404)

    const ts = Date.now()
    const path = tipo === 'relatorio'
      ? `viagens/${tk.protocolo_id}/viajante-${tk.viajante_id}/relatorio-${ts}.${ext}`
      : `viagens/${tk.protocolo_id}/viajante-${tk.viajante_id}/embarque-${ts}-${index}.${ext}`

    const { data: signed, error: errSign } = await supabase.storage
      .from('viagens-arquivos')
      .createSignedUploadUrl(path)

    if (errSign || !signed) return erro('Erro ao gerar URL: ' + (errSign?.message || 'desconhecido'))

    const { data: pub } = supabase.storage.from('viagens-arquivos').getPublicUrl(path)

    return json({ ok: true, signed_url: signed.signedUrl, path, public_url: pub.publicUrl })
  }

  // ── POST ?action=finalizar ───────────────────────────────────
  // Após uploads, registra URLs no banco e notifica admins
  if (req.method === 'POST' && action === 'finalizar') {
    const body = await req.json().catch(() => null)
    if (!body) return erro('Corpo da requisição inválido')

    const { token, relatorio_url, relatorio_nome, cartoes_urls } = body
    if (!token) return erro('token é obrigatório')
    if (!relatorio_url && !cartoes_urls?.length) return erro('Nenhum arquivo informado')

    const tk = await validarToken(supabase, token)
    if (!tk) return erro('Token inválido ou expirado', 404)

    // Buscar cartões já existentes para não sobrescrever
    const { data: vAtual } = await supabase
      .from('viagem_viajantes')
      .select('relatorio_url, relatorio_nome, cartoes_embarque_urls, tem_passagem, sit_passagem')
      .eq('id', tk.viajante_id)
      .single()

    // Houve passagem comprada ⇒ cartões de embarque obrigatórios (regra de fn_viagem_prestacao_falta)
    if (vAtual?.tem_passagem && vAtual?.sit_passagem === 'aprovado'
        && !(vAtual?.cartoes_embarque_urls?.length) && !cartoes_urls?.length) {
      return erro('Houve compra de passagem: os cartões de embarque são obrigatórios. Anexe-os junto com o relatório.')
    }

    const updates: Record<string, unknown> = { relatorio_data: new Date().toISOString() }
    if (relatorio_url) {
      updates.relatorio_url = relatorio_url
      updates.relatorio_nome = relatorio_nome || 'relatorio.pdf'
    }
    if (cartoes_urls?.length) {
      updates.cartoes_embarque_urls = [
        ...(vAtual?.cartoes_embarque_urls || []),
        ...cartoes_urls,
      ]
    }

    await supabase.from('viagem_viajantes').update(updates).eq('id', tk.viajante_id)

    // Notificar super_admins
    const { data: proto } = await supabase
      .from('viagem_protocolos')
      .select('numero, destino_principal')
      .eq('id', tk.protocolo_id)
      .single()

    const { data: admins } = await supabase
      .from('usuarios')
      .select('id')
      .eq('perfil', 'super_admin')
      .eq('ativo', true)

    // Buscar dados do viajante para o e-mail
    const { data: viajante } = await supabase
      .from('viagem_viajantes')
      .select('nome')
      .eq('id', tk.viajante_id)
      .single()

    if (admins?.length) {
      // Notificação interna (sino da plataforma)
      await supabase.from('notificacoes').insert(
        admins.map((a: any) => ({
          usuario_id: a.id,
          tipo: 'viagem_prestacao',
          titulo: `Prestação via e-mail — ${proto?.numero || ''}`,
          mensagem: `Documentos enviados pelo link de e-mail — Protocolo ${proto?.numero || ''} (${proto?.destino_principal || '—'}).`,
          lida: false,
          link: 'viagens.html',
          entidade_tipo: 'viagem_protocolos',
          entidade_id: tk.protocolo_id,
        }))
      )

      // E-mail para cada super_admin
      try {
        const adminEmails: string[] = []
        for (const a of admins) {
          const { data: usr } = await supabase.auth.admin.getUserById(a.id)
          const email = usr?.user?.email
          if (email) adminEmails.push(email)
        }

        if (adminEmails.length) {
          const transporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 587,
            secure: false,
            auth: {
              user: 'fundobrasilonuacre@gmail.com',
              pass: Deno.env.get('GMAIL_APP_PASSWORD')!,
            },
          })

          const htmlEmail = emailPrestacaoAdmin(proto, viajante, await logosEmail(supabase))
          const assunto   = `[DIMA] 📋 Prestação de contas aguarda validação — Protocolo ${proto?.numero || ''}`

          await Promise.allSettled(
            adminEmails.map(to =>
              transporter.sendMail({
                from: REMETENTE,
                to,
                subject: assunto,
                html: htmlEmail,
              })
            )
          )
        }
      } catch (_) { /* e-mail não crítico — notificação interna já foi inserida */ }
    }

    // Expirar token imediatamente após envio bem-sucedido
    const agora = new Date().toISOString()
    await supabase
      .from('prestacao_tokens')
      .update({ usado_em: agora, expires_at: agora })
      .eq('token', token)

    return json({ ok: true })
  }

  // ── POST ?action=expirar ─────────────────────────────────────
  // Chamado pelo sistema (viagens.html) após envio via interface
  if (req.method === 'POST' && action === 'expirar') {
    const body = await req.json().catch(() => null)
    if (!body) return erro('Corpo da requisição inválido')

    const { viajante_ids } = body
    if (!Array.isArray(viajante_ids) || !viajante_ids.length) return erro('viajante_ids é obrigatório')

    const agora = new Date().toISOString()
    await supabase
      .from('prestacao_tokens')
      .update({ usado_em: agora, expires_at: agora })
      .in('viajante_id', viajante_ids)
      .gt('expires_at', agora)

    return json({ ok: true })
  }

  return erro('Ação inválida', 404)
})
