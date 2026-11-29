import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { logosEmail } from '../_shared/logos-email.ts'
import { emailDeTexto } from '../_shared/email-modelo.ts'

// Avisos diários de prestação de contas de viagem (cron cron-prestacao-diario).
// Regra por VIAJANTE, igual à da tela e do banco (vw_viagem_prestacao_viajante, migração
// 20261204_viagem_prestacao_viajante): cada viajante fica em dia quando entrega a parte dele,
// sem esperar os colegas do protocolo.
//   prazo  = retorno + 5 dias  → aviso "prazo vencido" (uma vez)
//   prazo + 15 dias de atraso  → aviso "bloqueado para novas viagens" (uma vez)
// Quem já está em dia não recebe nada. Quem não viajou e falta só a devolução recebe o aviso da
// devolução (não o pedido de relatório).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const REMETENTE = '"Projeto DIMA – UNESCO/SEMA-AC" <fundobrasilonuacre@gmail.com>'
const SITE_URL = 'https://fundobrasilonu-plataforma.vercel.app'
const ATRASO_MAX = 15   // mesmo número de fn_viagem_bloqueio_calc

const FALTA: Record<string, string> = {
  relatorio: 'Relatório de viagem (PDF assinado)',
  cartoes: 'Cartões de embarque (ida e volta)',
  devolucao_diarias: 'Comprovante de devolução das diárias (depósito na conta da UNESCO)',
}

// ── Wrapper HTML com barra de logos (mesmo padrão dos demais e-mails do sistema) ──
function wrapHtml(corpo: string, linkBtn: { url: string; label: string } | undefined, logos: any, assunto = ''): string {
  return emailDeTexto(corpo, { logos, assunto, botao: linkBtn, sobre: 'Viagens e diárias · Prestação de contas', motivo: 'Você recebe este e-mail porque tem uma prestação de contas de viagem pendente.' })
}

async function gerarTokenPrestacao(supabase: any, viajante_id: string, protocolo_id: string): Promise<string> {
  const { data: existing } = await supabase
    .from('prestacao_tokens')
    .select('token')
    .eq('viajante_id', viajante_id)
    .gt('expires_at', new Date().toISOString())
    .order('criado_em', { ascending: false })
    .limit(1)
    .single()

  if (existing?.token) return existing.token

  const token = crypto.randomUUID()
  const expires_at = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
  await supabase.from('prestacao_tokens').insert({ token, viajante_id, protocolo_id, expires_at })
  return token
}

function fmtData(s: string | null): string {
  if (!s) return '—'
  const parts = s.split('T')[0].split('-')
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function maisDias(data: string, dias: number): string {
  const d = new Date(data.split('T')[0] + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

// O que fazer, conforme o que falta: documentos (link sem login) e/ou devolução (na plataforma)
function instrucoes(numero: string, falta: string[], link: string): string {
  const docs = falta.some((f) => f === 'relatorio' || f === 'cartoes')
  const dev = falta.includes('devolucao_diarias')
  const partes: string[] = []
  if (docs) {
    partes.push(link
      ? 'Envie os documentos agora, sem precisar de login, usando o botão abaixo. Ou acesse: Sistema DIMA → Viagens → Protocolo ' + numero + ' → "Prestação de contas".'
      : `Envie os documentos em: Sistema DIMA → Viagens → Protocolo ${numero} → "Prestação de contas".`)
  }
  if (dev) {
    partes.push(`Para a devolução das diárias: faça o depósito na conta da UNESCO e anexe o comprovante em Sistema DIMA → Viagens → Protocolo ${numero} → seu nome → "Informar devolução".`)
  }
  return partes.join('\n\n')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Viajantes com a parte deles pendente e o prazo (retorno + 5 dias) já vencido
    const { data: pend, error } = await supabase
      .from('vw_viagem_prestacao_viajante')
      .select('viajante_id, protocolo_id, numero, dt_retorno, prazo, nome, falta, dias_atraso, alerta_prestacao_em, bloqueio_prestacao_em')
      .eq('situacao', 'pendente')
      .gte('dias_atraso', 1)

    if (error) throw error

    // e-mail fica em viagem_viajantes (a view não expõe o endereço)
    const ids = (pend || []).map((v: any) => v.viajante_id)
    const emails = new Map<string, string>()
    if (ids.length) {
      const { data: vs } = await supabase.from('viagem_viajantes').select('id, email').in('id', ids)
      for (const v of vs || []) if (v.email) emails.set(v.id, v.email)
    }
    const viajantes = (pend || []).filter((v: any) => emails.has(v.viajante_id))

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: {
        user: 'fundobrasilonuacre@gmail.com',
        pass: Deno.env.get('GMAIL_APP_PASSWORD')!,
      },
    })

    const logos = await logosEmail(supabase)
    let alertas = 0, bloqueios = 0

    for (const v of viajantes as any[]) {
      const email = emails.get(v.viajante_id)!
      const falta: string[] = v.falta || []
      const listaFalta = falta.map((f) => `  • ${FALTA[f] || f}`).join('\n')
      const precisaLink = falta.some((f) => f === 'relatorio' || f === 'cartoes')
      const limiteBloqueio = fmtData(maisDias(v.prazo, ATRASO_MAX))
      const link = async () => {
        if (!precisaLink) return ''
        try {
          const tk = await gerarTokenPrestacao(supabase, v.viajante_id, v.protocolo_id)
          return `${SITE_URL}/pages/prestacao-publica.html?token=${tk}`
        } catch (_) { return '' }
      }

      // Alerta: prazo vencido e ainda não alertado
      if (v.dias_atraso >= 1 && v.dias_atraso <= ATRASO_MAX && !v.alerta_prestacao_em) {
        const linkAlerta = await link()
        try {
          const corpoAlerta = `Prezado(a) ${v.nome || 'beneficiário(a)'},

O prazo da sua prestação de contas do Protocolo ${v.numero} venceu em ${fmtData(v.prazo)} (retorno em ${fmtData(v.dt_retorno)} + 5 dias).

Ainda falta:
${listaFalta}

⚠ ATENÇÃO: se não regularizar até ${limiteBloqueio}, você ficará IMPEDIDO(A) de participar de novas viagens pelo Projeto DIMA. A pendência é só sua: o que os outros viajantes do protocolo fizerem não muda a sua situação.

${instrucoes(v.numero, falta, linkAlerta)}

Atenciosamente,
Equipe de Gestão – Projeto DIMA
UNESCO / SEMA-AC
fundobrasilonuacre@gmail.com`
          await transporter.sendMail({
            from: REMETENTE,
            to: email,
            subject: `[DIMA] ⚠ Prazo vencido — Prestação de contas obrigatória — ${v.numero}`,
            text: corpoAlerta,
            html: wrapHtml(corpoAlerta, linkAlerta ? { url: linkAlerta, label: 'Enviar os documentos' } : undefined, logos, 'Prazo vencido — prestação de contas obrigatória'),
          })
          alertas++
        } catch (_) { /* segue para o próximo */ }

        await supabase
          .from('viagem_viajantes')
          .update({ alerta_prestacao_em: new Date().toISOString() })
          .eq('id', v.viajante_id)
      }

      // Bloqueio: mais de 15 dias de atraso e ainda não avisado
      if (v.dias_atraso > ATRASO_MAX && !v.bloqueio_prestacao_em) {
        const linkBloqueio = await link()
        try {
          const corpoBloqueio = `Prezado(a) ${v.nome || 'beneficiário(a)'},

Informamos que você está BLOQUEADO(A) de participar de novas viagens pelo Projeto DIMA.

MOTIVO: a sua prestação de contas do Protocolo ${v.numero} está atrasada há ${v.dias_atraso} dias (prazo: ${fmtData(v.prazo)}; o limite é de ${ATRASO_MAX} dias depois do prazo).

Ainda falta:
${listaFalta}

${instrucoes(v.numero, falta, linkBloqueio)}

O bloqueio sai sozinho assim que a sua parte for entregue.

Atenciosamente,
Equipe de Gestão – Projeto DIMA
UNESCO / SEMA-AC
fundobrasilonuacre@gmail.com`
          await transporter.sendMail({
            from: REMETENTE,
            to: email,
            subject: `[DIMA] 🚫 Bloqueio ativado — Prestação de contas pendente — ${v.numero}`,
            text: corpoBloqueio,
            html: wrapHtml(corpoBloqueio, linkBloqueio ? { url: linkBloqueio, label: 'Enviar os documentos' } : undefined, logos, 'Bloqueio ativado — prestação de contas pendente'),
          })
          bloqueios++
        } catch (_) { /* segue para o próximo */ }

        await supabase
          .from('viagem_viajantes')
          .update({ bloqueio_prestacao_em: new Date().toISOString(), alerta_prestacao_em: v.alerta_prestacao_em || new Date().toISOString() })
          .eq('id', v.viajante_id)
      }
    }

    return new Response(
      JSON.stringify({ ok: true, verificados: viajantes.length, alertas, bloqueios }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    )
  } catch (e: any) {
    return new Response(
      JSON.stringify({ ok: false, error: e.message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } }
    )
  }
})
