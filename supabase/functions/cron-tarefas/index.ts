// cron-tarefas — resumo do dia do Painel de Tarefas: um e-mail por pessoa, só com o que depende DELA.
// Quem precisa agir é decidido no banco (fn_tarefa_digest, migração 20261230): quem já entregou não é
// cobrado; a validação vai a quem criou (a cada 3 dias úteis) e, depois de 10, também aos super_admins.
// O banco devolve vazio em fim de semana e feriado nacional. Agendada via pg_cron (cron-tarefas-digest).
// Não cria aviso no sino (esses nascem com o evento).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { logosEmail } from '../_shared/logos-email.ts'
import { moldeEmail } from '../_shared/email-modelo.ts'
import { REMETENTE } from '../_shared/projeto.ts'

const SITE_URL = 'https://fundobrasilonu-plataforma.vercel.app'
const TZ = 'America/Rio_Branco' // Acre, UTC-5
const hojeLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ }) // YYYY-MM-DD
const esc = (s: unknown) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

type Item = { usuario_id: string; nome: string; email: string; grupo: string; tarefa_id: string; codigo: string; titulo: string; dt_prazo: string | null; detalhe: string }
const GRUPOS: [string, string][] = [
  ['validar', 'Para você validar'],
  ['fazer', 'Para você fazer'],
  ['subtarefa', 'Subtarefas suas'],
  ['conferir', 'Subtarefas respondidas, para você conferir'],
  ['bloqueada', 'Bloqueadas que você criou'],
]

function prazo (d: string | null, hoje: string): string {
  if (!d) return ''
  const [y, m, dd] = d.split('-')
  const n = Math.round((Date.parse(d) - Date.parse(hoje)) / 864e5)
  const cor = n < 0 ? '#B42318' : '#6B7280'
  const rel = n < 0 ? `atrasada há ${-n} dia${n === -1 ? '' : 's'}` : n === 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : 'a vencer'
  return `<span style="color:${cor}">${dd}/${m}/${y} · ${rel}</span>`
}

function bloco (titulo: string, itens: Item[], hoje: string): string {
  if (!itens.length) return ''
  const linhas = itens.map(t => `<tr><td style="padding:10px 0;border-top:1px solid #F0F0F3;font-size:15px;line-height:1.45;color:#1D1D1F">
      <a href="${SITE_URL}/pages/tarefas.html?tarefa=${t.tarefa_id}" style="color:#1F6F45;text-decoration:none"><b>${esc(t.codigo)}</b> ${esc(t.titulo)}</a>
      <div style="font-size:13px;color:#424245">${esc(t.detalhe)}</div>
      ${t.dt_prazo && !['validar', 'bloqueada'].includes(t.grupo) ? `<div style="font-size:13px">${prazo(t.dt_prazo, hoje)}</div>` : ''}</td></tr>`).join('')
  return `<p style="margin:24px 0 6px;font-size:16px;font-weight:700;color:#1D1D1F">${titulo} (${itens.length})</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${linhas}</table>`
}

Deno.serve(async () => {
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const hoje = hojeLocal()
    const { data, error } = await supabase.rpc('fn_tarefa_digest', { p_dia: hoje })
    if (error) throw new Error(error.message)

    const pessoas = new Map<string, Item[]>()
    for (const i of (data || []) as Item[]) {
      if (!pessoas.has(i.usuario_id)) pessoas.set(i.usuario_id, [])
      pessoas.get(i.usuario_id)!.push(i)
    }
    if (!pessoas.size) return json({ ok: true, usuarios: 0, enviados: 0, data: hoje })

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com', port: 587, secure: false,
      auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
    })
    const logos = await logosEmail(supabase)
    const results = await Promise.allSettled([...pessoas.values()].map(itens => {
      const validar = itens.filter(i => i.grupo === 'validar').length
      const resto = itens.length - validar
      const partes = [validar ? `${validar} para validar` : '', resto ? `${resto} para fazer` : ''].filter(Boolean)
      const nome = (itens[0].nome || '').split(' ')[0]
      return transporter.sendMail({
        from: REMETENTE, to: itens[0].email,
        subject: `Suas tarefas: ${partes.join(', ')}`,
        html: moldeEmail({ logos, sobre: 'Painel de Tarefas · Resumo do dia', titulo: `Bom dia, ${nome}.`,
          html: '<p style="margin:10px 0 0;font-size:15px;line-height:1.6;color:#424245">Estes itens dependem de você. O que você já entregou não aparece aqui.</p>' +
            GRUPOS.map(([g, tit]) => bloco(tit, itens.filter(i => i.grupo === g), hoje)).join('') +
            '<p style="margin:20px 0 0;font-size:13px;line-height:1.6;color:#6E6E73">Não responda a este resumo: a resposta não fica registrada. Clique na tarefa para entregar, validar ou comentar.</p>',
          botao: { url: `${SITE_URL}/pages/tarefas.html`, label: 'Abrir minhas tarefas' },
          motivo: 'Resumo automático dos dias úteis, só com o que depende de você.' }),
      })
    }))
    results.forEach(r => { if (r.status === 'rejected') console.error('sendMail:', (r.reason as Error)?.message) })
    return json({ ok: true, usuarios: pessoas.size, enviados: results.filter(r => r.status === 'fulfilled').length, data: hoje })
  } catch (e) {
    return json({ ok: false, error: (e as Error).message }, 400)
  }
})
