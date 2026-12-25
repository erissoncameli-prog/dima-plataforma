// enviar-email-tarefa — notifica responsáveis/observadores/criador internos e,
// opcionalmente, o fornecedor vinculado (parte externa). Reaproveita o wrapper
// visual de enviar-email-viagem. verify_jwt = true (chamada pelo frontend após a RPC).
// Eventos: atribuicao | prazo_alterado | concluida | comentario | subtarefa |
//          reuniao_atualizada | cancelada | revisao | devolvida | reaberta.
// Fluxo de conclusão: "revisao" pede aprovação ao criador; "devolvida" e
// "reaberta" avisam os responsáveis; "concluida" vai a todos os envolvidos.
// Nesses eventos, comentario_id aponta a nota/motivo (e os anexos ligados a ela).
// Tarefa do tipo "reuniao" leva convite de agenda (.ics, METHOD REQUEST/CANCEL)
// com UID fixo por tarefa e SEQUENCE = tarefas.ics_sequencia.
// Quem precisa agir (25/12/2026): todo e-mail começa com "Sua ação: …" ou "Nenhuma ação sua: …" (acaoDe).
// Eventos que só o banco põe na fila (dados jsonb = comentario_id, checklist_id, autor_id, resultado, pendentes):
// subtarefa_concluida (a quem toca a tarefa) e resposta_registrada (a quem respondeu por e-mail).
// "revisao" também confirma a entrega a quem entregou (autor_id).
// "subtarefa" avisa o responsável da subtarefa; se for fornecedor, envia os
// anexos da subtarefa e Reply-To com o token da subtarefa (resposta → comentário).
// {acao:"drenar"} (cron tarefas-emails): envia a fila tarefa_email_fila (tarefas criadas pelo sistema).
// Reunião (02/12/2026): convidados SEM CADASTRO (tarefa_convidados_sem_cadastro) recebem convite, atualização e
// cancelamento pelos eventos externo_convite | externo_atualizar | externo_cancelar (destinatarios = ids dos
// convidados) e os lembretes lembrete_24h | lembrete_1h (todos os envolvidos). Esses eventos só vêm da fila (banco),
// nunca da tela. O e-mail deles não tem link do painel; "Responder" vai para quem criou a reunião; o .ics de cada
// um lista só o organizador e a própria pessoa (os e-mails da equipe não vão para fora).
// "edital" (com rodada_id, sem tarefa_id): aviso do edital publicado de uma rodada de licitação a
// responsável/substituto da atividade, coordenação e super_admin (fn_lic_destinatarios) e, a quem é
// responsável, a tarefa "Contatar as empresas da lista curta" com as subtarefas. Só envia o que o banco
// acabou de registrar (notificado_em < 15 min, ainda sem e-mail; tarefa de contato ainda sem e-mail).
// Comunicados (03/12/2026, tarefa tipo 'comunicado'): um e-mail por destinatário, com os anexos (até 15 MB) e o link
// pessoal de ciência (pages/comunicado.html?c=<token>). Saem só pela fila do banco no {acao:'drenar'}
// (fn_comunicado_email_reservar/_marcar). Da tela só vem 'comunicado_teste' (vai só para quem pediu, sem link de ciência).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { logosEmail } from '../_shared/logos-email.ts'
import { emailDeTexto, moldeEmail } from '../_shared/email-modelo.ts'
import { PREFIXO, PROGRAMA, PROGRAMA_CURTO, REMETENTE } from '../_shared/projeto.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const SITE_URL  = 'https://fundobrasilonu-plataforma.vercel.app'

const PRIORIDADE_LABEL: Record<string, string> = {
  baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente',
}
const fmtData = (d: string | null) =>
  d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—'
const esc = (s: unknown) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function wrapHtml(corpo: string, linkBtn: { url: string; label: string } | undefined, logos: any, assunto = '', extra: any = {}): string {
  return emailDeTexto(corpo, { logos, assunto, botao: linkBtn, sobre: 'Painel de Tarefas', motivo: `Você recebe este e-mail porque participa de uma tarefa no Painel de Tarefas do ${PROGRAMA}.`, ...extra })
}

// caminho no bucket a partir da URL "portadora" (/object/public/tarefas-anexos/<path>)
const pathAnexo = (url: string) => {
  const rel = (url || '').split('/tarefas-anexos/')[1]
  return rel ? decodeURIComponent(rel.split('?')[0]) : null
}
const LIMITE_ANEXOS = 15 * 1024 * 1024 // Gmail aceita 25 MB; margem p/ base64

// ── Campos do tipo e convite de agenda ─────────────────────────────────
// Datas/horas de reunião são gravadas em hora local do Acre ('YYYY-MM-DDTHH:mm'),
// que é UTC-5 fixo (sem horário de verão).
const ACRE_UTC_OFFSET_H = 5
const fmtDataHora = (v: string) => {
  const [d, h] = String(v).split('T'); const [y, m, dd] = d.split('-')
  return `${dd}/${m}/${y}${h ? ' ' + h.slice(0, 5) : ''}`
}
function valorCampo (c: any, v: any): string {
  if (v === undefined || v === null || v === '') return ''
  if (c.tipo === 'datetime') return fmtDataHora(v)
  if (c.tipo === 'date') return fmtData(v)
  if (c.tipo === 'boolean') return v === true || v === 'true' ? 'Sim' : 'Não'
  if (c.tipo === 'url') return `<a href="${esc(v)}" style="color:#059669">${esc(v)}</a>`
  return esc(v)
}
function linhasTipo (tipo: any, dados: any): string {
  const campos: any[] = tipo?.campos || []
  return campos.map(c => {
    const v = valorCampo(c, dados?.[c.chave]); if (!v) return ''
    const rot = String(c.rotulo || c.chave).toUpperCase().replace(/[^A-ZÇÁÉÍÓÚÃÕÂÊÔÀ\s]/g, '').slice(0, 22)
    return `${rot}: ${c.tipo === 'textarea' ? v.replace(/\n/g, '<br>') : v}\n`
  }).join('')
}
function localParaUtc (local: string, somaMin = 0): Date {
  const [d, h] = local.split('T'); const [Y, M, D] = d.split('-').map(Number)
  const [hh, mm] = (h || '00:00').split(':').map(Number)
  return new Date(Date.UTC(Y, M - 1, D, hh + ACRE_UTC_OFFSET_H, mm + somaMin))
}
const icsData = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsTxt = (s: unknown) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
// RFC 5545: linhas com mais de 75 octetos são dobradas (CRLF + espaço)
function dobrar (linha: string): string {
  const enc = new TextEncoder()
  if (enc.encode(linha).length <= 75) return linha
  const partes: string[] = []; let cur = '', n = 0
  for (const ch of linha) {
    const b = enc.encode(ch).length
    if (n + b > (partes.length ? 74 : 75)) { partes.push(cur); cur = ''; n = 0 }
    cur += ch; n += b
  }
  partes.push(cur)
  return partes.join('\r\n ')
}
function montarIcs (metodo: 'REQUEST' | 'CANCEL', t: any, participantes: { email: string; nome: string }[], comPainel = true): string {
  const d = t.dados_tipo || {}
  const ini = localParaUtc(d.inicio)
  const fim = d.fim && d.fim > d.inicio ? localParaUtc(d.fim) : localParaUtc(d.inicio, 60)
  const link = d.link || ''
  const desc = [d.pauta ? 'Pauta:\n' + d.pauta : '', link ? 'Link: ' + link : '',
    comPainel ? `Painel: ${SITE_URL}/pages/tarefas.html?tarefa=${t.id}` : ''].filter(Boolean).join('\n\n')
  const linhas = [
    'BEGIN:VCALENDAR', `PRODID:-//${PROGRAMA}//Painel de Tarefas//PT`, 'VERSION:2.0', 'CALSCALE:GREGORIAN',
    `METHOD:${metodo}`, 'BEGIN:VEVENT',
    `UID:${t.id}@dima-plataforma`, `SEQUENCE:${t.ics_sequencia || 0}`,
    `DTSTAMP:${icsData(new Date())}`, `DTSTART:${icsData(ini)}`, `DTEND:${icsData(fim)}`,
    `SUMMARY:${icsTxt(t.titulo)}`,
    (d.local || link) ? `LOCATION:${icsTxt(d.local || link)}` : '',
    `DESCRIPTION:${icsTxt(desc)}`,
    link ? `URL:${icsTxt(link)}` : '',
    `ORGANIZER;CN="${PROGRAMA_CURTO}":mailto:fundobrasilonuacre@gmail.com`,
    ...participantes.map(p => `ATTENDEE;CN="${String(p.nome || p.email).replace(/"/g, '')}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${p.email}`),
    `STATUS:${metodo === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean)
  return linhas.map(dobrar).join('\r\n') + '\r\n'
}

const EVENTOS_EXTERNOS = ['externo_convite', 'externo_atualizar', 'externo_cancelar']
const EVENTOS_LEMBRETE = ['lembrete_24h', 'lembrete_1h']
const primeiroNomeDe = (n: unknown) => String(n || '').trim().split(/\s+/)[0] || ''
// "hoje às 14:00" / "amanhã às 09:30" / "em 05/12 às 10:00" (hora local do Acre)
function quandoRelativo (inicio: string): string {
  const hojeAcre = new Date(Date.now() - ACRE_UTC_OFFSET_H * 3600e3).toISOString().slice(0, 10)
  const amanha = new Date(Date.parse(hojeAcre + 'T12:00:00Z') + 86400e3).toISOString().slice(0, 10)
  const dia = inicio.slice(0, 10), hora = inicio.slice(11, 16)
  if (dia === hojeAcre) return `hoje às ${hora}`
  if (dia === amanha) return `amanhã às ${hora}`
  return `em ${fmtDataHora(inicio).slice(0, 5)} às ${hora}`
}
// linhas da reunião para quem é de fora (só o que é da reunião)
function linhasReuniao (t: any): string {
  const d = t.dados_tipo || {}
  const quando = fmtDataHora(d.inicio) + (d.fim ? ' – ' + (d.fim.slice(0, 10) === d.inicio.slice(0, 10) ? d.fim.slice(11, 16) : fmtDataHora(d.fim)) : '')
  return `REUNIÃO: ${esc(t.titulo)}\n` +
    `QUANDO: ${esc(quando)} (horário do Acre)\n` +
    (d.formato ? `FORMATO: ${esc(d.formato)}\n` : '') +
    (d.local ? `LOCAL: ${esc(d.local)}\n` : '') +
    (d.link ? `LINK: <a href="${esc(d.link)}" style="color:#059669">${esc(d.link)}</a>\n` : '') +
    (d.pauta ? `PAUTA: ${esc(d.pauta).replace(/\n/g, '<br>')}\n` : '') +
    (t.criador?.nome_completo ? `ORGANIZAÇÃO: ${esc(t.criador.nome_completo)}\n` : '')
}
// e-mail de um convidado sem cadastro (convite, atualização, cancelamento ou lembrete)
// deno-lint-ignore no-explicit-any
function envioExterno (t: any, c: any, evento: string, logos: any): any {
  const d = t.dados_tipo || {}
  const quando = fmtDataHora(d.inicio)
  const frn = c.fornecedor?.nome ? ` (${esc(c.fornecedor.nome)})` : ''
  const saud = c.nome ? `Olá, ${esc(primeiroNomeDe(c.nome))}${frn}.` : (frn ? `Olá${frn}.` : 'Olá.')
  const retirado = evento === 'externo_cancelar' && !c.ativo
  const abertura: Record<string, string> = {
    externo_convite: `Você foi convidado(a) para uma reunião do ${PROGRAMA}. O convite de agenda segue anexo: use <b>Sim / Não / Talvez</b> no seu e-mail ou agenda para responder.`,
    externo_atualizar: 'Os dados da reunião abaixo mudaram. O convite na sua agenda será atualizado.',
    externo_cancelar: retirado
      ? 'O seu convite para a reunião abaixo foi retirado. O evento será removido da sua agenda.'
      : 'A reunião abaixo foi <b>cancelada</b>. O evento será removido da sua agenda.',
    lembrete_24h: `Lembrete: a reunião abaixo é <b>${esc(quandoRelativo(d.inicio))}</b>.`,
    lembrete_1h: `Lembrete: a reunião abaixo começa <b>${esc(quandoRelativo(d.inicio))}</b>.`,
  }
  const assunto: Record<string, string> = {
    externo_convite: `📅 Convite: ${t.titulo} — ${quando}`,
    externo_atualizar: `📅 Reunião atualizada: ${t.titulo} — ${quando}`,
    externo_cancelar: retirado ? `Convite retirado: ${t.titulo} — ${quando}` : `❌ Reunião cancelada: ${t.titulo} — ${quando}`,
    lembrete_24h: `⏰ Lembrete: ${t.titulo} — ${quandoRelativo(d.inicio)}`,
    lembrete_1h: `⏰ Lembrete: ${t.titulo} — ${quandoRelativo(d.inicio)}`,
  }
  const corpo = `${saud}\n\n${abertura[evento]}\n\n${linhasReuniao(t)}`
  const responder = t.criador?.ativo && t.criador?.email ? t.criador.email : undefined
  const metodo = evento === 'externo_cancelar' ? 'CANCEL' : (evento === 'externo_convite' || evento === 'externo_atualizar') ? 'REQUEST' : null
  return {
    to: c.email,
    assunto: assunto[evento],
    html: wrapHtml(corpo, undefined, logos, assunto[evento], {
      sobre: PROGRAMA_CURTO,
      motivo: `Você recebe este e-mail porque foi convidado(a) para uma reunião do ${PROGRAMA}.` +
        (responder ? ' Para falar com quem organizou, responda a este e-mail.' : ''),
    }),
    replyTo: responder,
    icalEvent: metodo ? { method: metodo, filename: metodo === 'CANCEL' ? 'cancelamento.ics' : 'convite.ics',
      content: montarIcs(metodo as 'REQUEST' | 'CANCEL', t, [{ email: c.email, nome: c.nome || c.fornecedor?.nome || '' }], false) } : undefined,
    convidado: evento === 'externo_convite' || evento === 'externo_atualizar' ? c.id : undefined,
  }
}

// ── evento 'edital': aviso do edital publicado + tarefa de contato da lista curta ──────────
const fmtDataHoraTz = (v: string | null) => v
  ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Rio_Branco', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : ''
// deno-lint-ignore no-explicit-any
async function enviarEdital (req: Request, rodadaId: string): Promise<any> {
  if (!rodadaId) throw new Error('rodada_id obrigatório')
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  })
  const { data: r } = await supabase.from('tdr_licitacao_rodadas')
    .select('id,tdr_id,rodada,modalidade,numero_processo,dt_abertura,prazo_em,prazo_original,edital_url,situacao,' +
            'notificado_em,email_edital_em,tarefa_contato_id,email_contato_em')
    .eq('id', rodadaId).maybeSingle()
  if (!r) throw new Error('rodada não encontrada')
  // só quem opera a licitação dispara o e-mail
  const { data: pode } = await userClient.rpc('fn_lic_pode', { p_tdr: r.tdr_id })
  if (pode !== true) throw new Error('sem acesso a esta licitação')
  const { data: { user } } = await userClient.auth.getUser()
  const autor = user?.id || null

  const recente = !!r.notificado_em && Date.now() - new Date(r.notificado_em).getTime() < 15 * 60_000
  const mandaEdital = recente && (!r.email_edital_em || new Date(r.email_edital_em) < new Date(r.notificado_em))
  const mandaTarefa = !!r.tarefa_contato_id && !r.email_contato_em
  if (!mandaEdital && !mandaTarefa) return { ok: true, enviados: 0, aviso: 'nada novo para enviar' }

  const { data: t } = await supabase.from('tdrs')
    .select('id,numero,objeto_pt,atividade:atividades(codigo,nome_pt)').eq('id', r.tdr_id).single()
  // destinatários: e-mail → { nome, edital, tarefa }
  const rec = new Map<string, { nome: string; edital: boolean; tarefa: boolean }>()
  const add = (u: any, campo: 'edital' | 'tarefa') => {
    if (!u?.email || u.id === autor) return
    const x = rec.get(u.email) || { nome: u.nome_completo || '', edital: false, tarefa: false }
    x[campo] = true; rec.set(u.email, x)
  }
  if (mandaEdital) {
    const { data: ids } = await supabase.rpc('fn_lic_destinatarios', { p_rodada: r.id })
    if (Array.isArray(ids) && ids.length) {
      const { data: us } = await supabase.from('usuarios').select('id,nome_completo,email').in('id', ids).eq('ativo', true)
      ;(us || []).forEach((u: any) => add(u, 'edital'))
    }
  }
  let tar: any = null, subs: any[] = []
  if (mandaTarefa) {
    const { data } = await supabase.from('tarefas').select('id,codigo,titulo,dt_prazo').eq('id', r.tarefa_contato_id).maybeSingle()
    tar = data
    const { data: sb } = await supabase.from('tarefa_checklist').select('descricao').eq('tarefa_id', r.tarefa_contato_id).order('ordem')
    subs = sb || []
    const { data: parts } = await supabase.from('tarefa_participantes')
      .select('papel, usuario:usuarios(id,nome_completo,email)').eq('tarefa_id', r.tarefa_contato_id).eq('papel', 'responsavel')
    ;(parts || []).forEach((p: any) => add(p.usuario, 'tarefa'))
  }

  const prorrogado = r.prazo_original && r.prazo_em && r.prazo_original !== r.prazo_em
  const fichaEdital =
    `TDR: ${esc(t?.numero)}\n` +
    `OBJETO: ${esc(t?.objeto_pt || '—')}\n` +
    (t?.atividade ? `ATIVIDADE: ${esc(t.atividade.codigo)} — ${esc(t.atividade.nome_pt || '')}\n` : '') +
    `MODALIDADE: ${esc(r.modalidade)}${r.numero_processo ? ' · processo ' + esc(r.numero_processo) : ''} · ${r.rodada}ª rodada\n` +
    `ABERTURA: ${r.dt_abertura ? fmtData(r.dt_abertura) : 'não informada'}\n` +
    `ENCERRAMENTO: ${r.prazo_em ? fmtDataHoraTz(r.prazo_em) + (prorrogado ? ' (prorrogado; era ' + fmtDataHoraTz(r.prazo_original) + ')' : '') : 'não informado'}\n` +
    `EDITAL: ${r.edital_url && /^https?:\/\//i.test(r.edital_url) ? `<a href="${esc(r.edital_url)}" style="color:#1F6F45">${esc(r.edital_url)}</a>` : 'link não informado'}\n`
  const blocoTarefa = tar
    ? `\nFoi criada para você a tarefa <b>${esc(tar.codigo)} — ${esc(tar.titulo)}</b>, com prazo em ${fmtData(tar.dt_prazo)}. ` +
      `Há uma subtarefa por empresa da lista curta; ao falar com cada uma, marque a subtarefa e registre o contato como comentário.\n` +
      subs.map((x: any) => `• ${esc(x.descricao)}`).join('\n') + '\n'
    : ''
  const logos = await logosEmail(supabase)
  const linkTdr = `${SITE_URL}/pages/tdrs.html?tdr=${r.tdr_id}`
  const envios: any[] = []
  for (const [email, x] of rec) {
    const comTarefa = x.tarefa && !!tar
    const assunto = x.edital ? `Edital publicado — TDR ${t?.numero}` : `Nova tarefa ${tar?.codigo}: ${tar?.titulo}`
    const abertura = x.edital
      ? `Uma licitação do ${PROGRAMA} está com o edital em andamento. Acompanhe os dados abaixo.`
      : `Uma tarefa de licitação foi atribuída a você no Painel de Tarefas do ${PROGRAMA}.`
    const corpo = `Olá, ${esc((x.nome || '').split(' ')[0])}.\n\n${abertura}\n\n${fichaEdital}${comTarefa ? blocoTarefa : ''}`
    envios.push({
      to: email, assunto,
      html: emailDeTexto(corpo, {
        logos, assunto, sobre: `Licitação · TDR ${t?.numero || ''}`,
        botao: comTarefa ? { url: `${SITE_URL}/pages/tarefas.html?tarefa=${tar.id}`, label: 'Abrir a tarefa' } : { url: linkTdr, label: 'Abrir o TDR' },
        destaques: [
          { rotulo: 'Encerramento', valor: r.prazo_em ? fmtDataHoraTz(r.prazo_em) : 'não informado' },
          { rotulo: 'Modalidade', valor: r.modalidade },
        ],
        motivo: x.edital
          ? 'Você recebe este e-mail por ser responsável/substituto da atividade, da coordenação ou super_admin.'
          : `Você recebe este e-mail porque é responsável por uma tarefa no Painel de Tarefas do ${PROGRAMA}.`,
      }),
      replyTo: comTarefa ? `fundobrasilonuacre+${tar.id}@gmail.com` : undefined,
    })
  }
  // marca o que já saiu (mesmo sem destinatário com e-mail, para não repetir)
  const marca: Record<string, string> = {}
  if (mandaEdital) marca.email_edital_em = new Date().toISOString()
  if (mandaTarefa) marca.email_contato_em = new Date().toISOString()
  await supabase.from('tdr_licitacao_rodadas').update(marca).eq('id', r.id)
  if (!envios.length) return { ok: true, enviados: 0, aviso: 'nenhum destinatário com e-mail' }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
  })
  const results = await Promise.allSettled(envios.map(e => transporter.sendMail({
    from: REMETENTE, to: e.to, subject: e.assunto, html: e.html, replyTo: e.replyTo,
  })))
  const enviados = results.filter(x => x.status === 'fulfilled').length
  results.forEach(x => { if (x.status === 'rejected') console.error('sendMail edital:', (x.reason as Error)?.message) })
  return { ok: enviados > 0, enviados, falhas: results.length - enviados }
}

// Monta e envia os e-mails de um evento da tarefa. Quem chama já conferiu o acesso
// (handler: fn_pode_ver_tarefa do usuário; drenar: o banco pôs a tarefa na fila).
// deno-lint-ignore no-explicit-any
async function processar (supabase: any, p: any): Promise<any> {
  const {
    tarefa_id, evento = 'atribuicao', autor_id = null,
    destinatarios = null, checklist_id = null, comentario_id = null, resultado = '', pendentes = 0,
  } = p
  const { data: t, error: eT } = await supabase
    .from('tarefas')
    .select('id,codigo,titulo,descricao,status,prioridade,dt_prazo,criado_por,fornecedor_id,notificar_fornecedor,entidade_tipo,' +
            'tipo,dados_tipo,ics_sequencia,tipo_info:tarefa_tipos(nome,icone,campos),' +
            'fornecedor:fornecedores(nome,email,responsavel_nome),' +
            'criador:usuarios(nome_completo,email,ativo)')
    .eq('id', tarefa_id).single()
  if (eT || !t) throw new Error('tarefa não encontrada')

  const { data: parts } = await supabase
    .from('tarefa_participantes')
    .select('papel, usuario_id, usuario:usuarios(nome_completo,email)')
    .eq('tarefa_id', tarefa_id)
  const responsaveis = (parts || []).filter((p: any) => p.papel === 'responsavel')
  const observadores = (parts || []).filter((p: any) => p.papel === 'observador')

  // Reunião com data: leva convite de agenda. Nesse caso quem originou a ação
  // também recebe (precisa do evento na própria agenda).
  const reuniao = t.tipo === 'reuniao' && !!t.dados_tipo?.inicio
  if ((evento === 'reuniao_atualizada' || evento === 'cancelada') && !reuniao) {
    return { ok: true, enviados: 0, aviso: 'não é reunião' }
  }
  // convidados sem cadastro (só e-mail; nunca acessam a plataforma)
  const { data: convs } = await supabase.from('tarefa_convidados_sem_cadastro')
    .select('id,email,nome,ativo,fornecedor:fornecedores(nome)').eq('tarefa_id', tarefa_id)
  const convAtivos = (convs || []).filter((c: any) => c.ativo)
  const temData = !!t.dados_tipo?.inicio
  if (EVENTOS_EXTERNOS.includes(evento)) {
    if (!temData) return { ok: true, enviados: 0, aviso: 'reunião sem data' }
    if (evento !== 'externo_cancelar' && (t.tipo !== 'reuniao' || t.status === 'cancelada')) return { ok: true, enviados: 0, aviso: 'reunião cancelada' }
    const ids: string[] = Array.isArray(destinatarios) ? destinatarios : []
    // convite/atualização só a quem segue convidado; cancelamento a quem foi indicado (inclusive quem saiu)
    const alvo = (convs || []).filter((c: any) => ids.includes(c.id) && (evento === 'externo_cancelar' || c.ativo))
    const logosX = await logosEmail(supabase)
    return await enviarTodos(supabase, alvo.map((c: any) => envioExterno(t, c, evento, logosX)))
  }

  // destinatários internos (dedup por e-mail, excluindo quem originou a ação)
  const filtro: string[] | null = Array.isArray(destinatarios) ? destinatarios : null
  const rec = new Map<string, { id: string | null; nome: string; papel: string }>()
  const add = (id: string | null, email?: string, nome?: string, papel = '') => {
    if (!email || (id === autor_id && !reuniao)) return
    if (filtro && (!id || !filtro.includes(id))) return
    if (!rec.has(email)) rec.set(email, { id, nome: nome || '', papel })
  }
  const addP = (p: any) => add(p.usuario_id, p.usuario?.email, p.usuario?.nome_completo, p.papel)

  // subtarefa (evento 'subtarefa')
  let sub: any = null
  if (evento === 'subtarefa' || evento === 'subtarefa_concluida' || (evento === 'resposta_registrada' && checklist_id)) {
    if (!checklist_id) throw new Error('checklist_id obrigatório')
    const { data } = await supabase.from('tarefa_checklist')
      .select('id,tarefa_id,descricao,dt_prazo,concluida,responsavel_usuario_id,responsavel_fornecedor_id,' +
              'usuario:usuarios!tarefa_checklist_responsavel_usuario_id_fkey(nome_completo,email),' +
              'fornecedor:fornecedores!tarefa_checklist_responsavel_fornecedor_id_fkey(nome,email,responsavel_nome)')
      .eq('id', checklist_id).maybeSingle()
    if (!data || data.tarefa_id !== tarefa_id) throw new Error('subtarefa não encontrada')
    sub = data
  }

  if (EVENTOS_LEMBRETE.includes(evento)) {
    if (!reuniao || t.status === 'cancelada' || t.status === 'concluida') return { ok: true, enviados: 0, aviso: 'sem reunião a lembrar' }
    add(t.criado_por, t.criador?.email, t.criador?.nome_completo)
    for (const p of (parts || []) as any[]) add(p.usuario_id, p.usuario?.email, p.usuario?.nome_completo)
  } else if (evento === 'concluida') {
    add(t.criado_por, t.criador?.email, t.criador?.nome_completo)
    responsaveis.forEach(addP)
    observadores.forEach(addP)
  } else if (evento === 'revisao') {
    // criador valida; observadores só acompanham (avisados do envio para revisão); quem entregou recebe a confirmação
    if (t.criador?.ativo) add(t.criado_por, t.criador.email, t.criador.nome_completo, 'validador')
    else {
      // quem criou não tem mais acesso: validam os super_admins
      const { data: sas } = await supabase.from('usuarios').select('id,nome_completo,email').eq('perfil', 'super_admin').eq('ativo', true)
      for (const u of (sas || []) as any[]) add(u.id, u.email, u.nome_completo, 'validador')
    }
    observadores.forEach(addP)
    const autor = (parts || []).find((x: any) => x.usuario_id === autor_id)
    if (autor?.usuario?.email && autor_id !== t.criado_por && !rec.has(autor.usuario.email)) {
      rec.set(autor.usuario.email, { id: autor_id, nome: autor.usuario.nome_completo || '', papel: 'entregou' })
    }
  } else if (evento === 'subtarefa_concluida') {
    responsaveis.forEach(addP)
  } else if (evento === 'resposta_registrada') {
    const { data: u } = await supabase.from('usuarios').select('id,nome_completo,email').eq('id', autor_id).eq('ativo', true).maybeSingle()
    if (u?.email) rec.set(u.email, { id: u.id, nome: u.nome_completo || '', papel: 'respondeu' })
  } else if (evento === 'devolvida' || evento === 'reaberta') {
    responsaveis.forEach(addP)
  } else if (evento === 'comentario') {
    // mesma regra do sino (fn_tarefa_alvo_comentario): criador + responsáveis com a tarefa
    // nas mãos + responsável de subtarefa pendente. Observador não recebe comentário.
    const { data: alvo } = await supabase.rpc('fn_tarefa_alvo_comentario', { p_tarefa_id: tarefa_id, p_checklist_id: null })
    const ids = new Set<string>(alvo || [])
    if (ids.has(t.criado_por)) add(t.criado_por, t.criador?.email, t.criador?.nome_completo,
      responsaveis.some((p: any) => p.usuario_id === t.criado_por) ? 'responsavel' : 'criador')
    for (const p of (parts || []) as any[]) {
      if (!ids.has(p.usuario_id)) continue
      add(p.usuario_id, p.usuario?.email, p.usuario?.nome_completo, p.papel === 'responsavel' ? 'responsavel' : 'subtarefa')
    }
  } else if (evento === 'prazo_alterado') {
    responsaveis.forEach(addP)  // observador só é avisado do início, da revisão e da conclusão
  } else if (evento === 'reuniao_atualizada' || evento === 'cancelada') {
    add(t.criado_por, t.criador?.email, t.criador?.nome_completo)
    responsaveis.forEach(addP)
    observadores.forEach(addP)
  } else if (evento === 'subtarefa') {
    if (sub.responsavel_usuario_id) {
      const p = (parts || []).find((x: any) => x.usuario_id === sub.responsavel_usuario_id)
      add(sub.responsavel_usuario_id, sub.usuario?.email, sub.usuario?.nome_completo, p?.papel === 'responsavel' ? 'responsavel' : 'subtarefa')
    }
  } else {
    // atribuicao: responsáveis e observadores (texto próprio para cada papel)
    responsaveis.forEach(addP)
    observadores.forEach(addP)
  }

  const prazoTxt = fmtData(t.dt_prazo)
  const prioTxt  = PRIORIDADE_LABEL[t.prioridade] || t.prioridade
  const linkApp  = { url: `${SITE_URL}/pages/tarefas.html?tarefa=${t.id}`, label: 'Abrir no painel' }

  // comentário (o indicado, ou o último) + nomes dos anexos ligados a ele
  let comentTxt = '', comentAnexos: string[] = []
  if (evento === 'comentario' || (comentario_id && ['revisao', 'devolvida', 'reaberta', 'concluida', 'subtarefa_concluida'].includes(evento))) {
    let q = supabase.from('tarefa_comentarios').select('id,corpo').eq('tarefa_id', tarefa_id)
    q = comentario_id ? q.eq('id', comentario_id) : q.order('criado_em', { ascending: false }).limit(1)
    const { data: c } = await q.maybeSingle()
    comentTxt = c?.corpo || ''
    if (c?.id) {
      const { data: ax } = await supabase.from('tarefa_anexos').select('arquivo_nome').eq('comentario_id', c.id)
      comentAnexos = (ax || []).map((a: any) => a.arquivo_nome)
    }
  }

  const assunto: Record<string, string> = {
    atribuicao:     `Nova tarefa ${t.codigo}: ${t.titulo}`,
    prazo_alterado: `Prazo alterado — ${t.codigo}: ${t.titulo}`,
    subtarefa_concluida: pendentes > 0 ? `Subtarefa concluída — ${t.codigo}: ${t.titulo}` : `Pronta para enviar — ${t.codigo}: ${t.titulo}`,
    resposta_registrada: `Resposta registrada — ${t.codigo}: ${t.titulo}`,
    concluida:      `Tarefa concluída — ${t.codigo}: ${t.titulo}`,
    comentario:     `Novo comentário — ${t.codigo}: ${t.titulo}`,
    subtarefa:      `Subtarefa atribuída — ${t.codigo}: ${t.titulo}`,
    revisao:        `Para validar — ${t.codigo}: ${t.titulo}`,
    devolvida:      `Entrega devolvida — ${t.codigo}: ${t.titulo}`,
    reaberta:       `Tarefa reaberta — ${t.codigo}: ${t.titulo}`,
  }
  if (reuniao) {
    const quando = fmtDataHora(t.dados_tipo.inicio)
    assunto.atribuicao = `📅 Convite: ${t.titulo} — ${quando}`
    assunto.reuniao_atualizada = `📅 Reunião atualizada: ${t.titulo} — ${quando}`
    assunto.cancelada = `❌ Reunião cancelada: ${t.titulo} — ${quando}`
    assunto.lembrete_24h = assunto.lembrete_1h = `⏰ Lembrete: ${t.titulo} — ${quandoRelativo(t.dados_tipo.inicio)}`
  } else if (t.tipo_info && t.tipo !== 'outras') {
    assunto.atribuicao = `${t.tipo_info.icone} ${t.tipo_info.nome} — ${t.codigo}: ${t.titulo}`
  }
  const assuntoDe = (papel: string): string => {
    if (evento === 'revisao' && papel === 'entregou') return `Entrega registrada — ${t.codigo}: ${t.titulo}`
    if (evento === 'revisao' && papel === 'observador') return `Para conhecimento: entregue — ${t.codigo}: ${t.titulo}`
    return assunto[evento] || assunto.atribuicao
  }

  // ── De quem é a vez ───────────────────────────────────────────────────
  const nomeCriador = (t.criador?.nome_completo || 'quem criou a tarefa').split(' ').slice(0, 2).join(' ')
  const doSistema = !!t.entidade_tipo && t.entidade_tipo !== 'auditoria_proposta' // mesma regra de fn_tarefa_do_sistema
  const aberta = ['a_fazer', 'em_andamento', 'bloqueada'].includes(t.status)
  const { data: subsPend } = await supabase.from('tarefa_checklist').select('id').eq('tarefa_id', tarefa_id).eq('concluida', false)
  const nPend = (subsPend || []).length
  const quemEntregou = ((parts || []).find((x: any) => x.usuario_id === autor_id)?.usuario?.nome_completo || 'o responsável').split(' ').slice(0, 2).join(' ')
  const acaoDe = (papel: string, id: string | null): string => {
    if (papel === 'observador') return 'Nenhuma ação sua: você só acompanha.'
    if (evento === 'concluida') return 'Nenhuma ação sua: a tarefa está encerrada.'
    if (evento === 'revisao') return papel === 'entregou'
      ? `Nenhuma ação sua: agora é com ${nomeCriador}, que vai validar. A tarefa só volta para você se for devolvida.`
      : `Sua ação: validar a entrega de ${quemEntregou}. Abra a tarefa e escolha Aprovar ou Devolver.`
    if (evento === 'resposta_registrada') return resultado === 'subtarefa_concluida'
      ? 'Nenhuma ação sua: sua subtarefa foi concluída com esta resposta.'
      : resultado === 'falta_subtarefa'
        ? `Sua ação: ${pendentes === 1 ? 'falta 1 subtarefa' : `faltam ${pendentes} subtarefas`} para a tarefa ir para validação. Sua resposta ficou como comentário.`
        : 'Sua ação: faça o que a tarefa pede na plataforma; ela fecha sozinha. Sua resposta ficou como comentário.'
    if (evento === 'subtarefa_concluida') return pendentes > 0
      ? `Nenhuma ação sua por esta subtarefa. ${pendentes === 1 ? 'Ainda falta 1' : `Ainda faltam ${pendentes}`} para a tarefa ficar pronta.`
      : id === t.criado_por ? 'Sua ação: todas as subtarefas estão prontas. Confira e conclua a tarefa.'
        : 'Sua ação: todas as subtarefas estão prontas. Confira e envie a tarefa para validação.'
    if (evento === 'subtarefa') return `Sua ação: fazer a subtarefa${sub?.dt_prazo ? ' até ' + fmtData(sub.dt_prazo) : ''}.`
    if (reuniao) return ''
    if (evento === 'comentario') {
      if (id === t.criado_por && t.status === 'em_revisao') return 'Sua ação: a entrega continua aguardando a sua validação.'
      if (papel === 'criador') return 'Nenhuma ação obrigatória: a tarefa segue com os responsáveis.'
      return papel === 'subtarefa' ? 'Sua ação: concluir a sua subtarefa.' : 'Sua ação: ler o comentário e seguir com a tarefa.'
    }
    if (doSistema) return 'Sua ação: fazer o que a tarefa pede na plataforma. Ela fecha sozinha.'
    if (id === t.criado_por) return `Sua ação: fazer e concluir${t.dt_prazo ? ' até ' + fmtData(t.dt_prazo) : ''}.`
    if (evento === 'devolvida') return 'Sua ação: corrigir o que foi pedido e enviar de novo para validação.'
    return `Sua ação: fazer${t.dt_prazo ? ' até ' + fmtData(t.dt_prazo) : ''} e enviar para validação de ${nomeCriador}.`
  }
  // O que acontece se a pessoa responder a este e-mail (a regra é a de fn_tarefa_resposta_email)
  const respostaDe = (papel: string, id: string | null): string => {
    if (evento === 'subtarefa') return doSistema ? '' : '<b>Responder a este e-mail conclui a subtarefa</b>, com o texto e os anexos da resposta. Para só tirar uma dúvida, comente no painel.'
    if (papel !== 'responsavel' || id === t.criado_por || reuniao || t.tipo === 'reuniao' || doSistema || !aberta) return ''
    return nPend > 0
      ? 'Esta tarefa tem subtarefa pendente: responder a este e-mail só registra um comentário.'
      : `<b>Responder a este e-mail entrega a tarefa</b>: o texto e os anexos vão para validação de ${esc(nomeCriador)}. Para só tirar uma dúvida, comente no painel.`
  }

  const abertura = (papel: string): string => {
    if (evento === 'revisao' && papel === 'entregou')
      return 'Sua entrega foi registrada e enviada para validação. Você não será cobrado(a) enquanto ela estiver em análise.'
    if (evento === 'resposta_registrada') return 'Recebemos a sua resposta por e-mail.'
    if (evento === 'subtarefa_concluida') return 'Uma subtarefa de uma tarefa sua foi concluída.'
    if (EVENTOS_LEMBRETE.includes(evento))
      return `Lembrete: a reunião abaixo ${evento === 'lembrete_1h' ? 'começa' : 'é'} <b>${esc(quandoRelativo(t.dados_tipo.inicio))}</b>.`
    if (reuniao && evento === 'atribuicao')
      return `Você foi convidado(a) para uma reunião registrada no Painel de Tarefas do ${PROGRAMA}. ` +
             'O convite de agenda segue anexo — use <b>Sim / Não / Talvez</b> no seu e-mail ou agenda para responder.'
    if (evento === 'reuniao_atualizada')
      return 'Os dados de uma reunião da qual você participa foram alterados. O convite na sua agenda será atualizado.'
    if (evento === 'cancelada')
      return 'A reunião abaixo foi <b>cancelada</b>. O evento será removido da sua agenda.'
    if (evento === 'atribuicao' && papel === 'observador')
      return `Você foi incluído(a) como <b>observador(a)</b> de uma tarefa no Painel de Tarefas do ${PROGRAMA}. ` +
             'Você será avisado(a) só quando a tarefa for enviada para revisão e quando for concluída.'
    if (evento === 'revisao' && papel === 'observador')
      return 'Uma tarefa que você acompanha foi <b>entregue para revisão</b> e aguarda a aprovação de quem a criou.'
    if (evento === 'subtarefa')
      return `Uma subtarefa foi atribuída a você no Painel de Tarefas do ${PROGRAMA}. ` +
             'No painel, você também pode concluir a subtarefa e anexar arquivos.'
    if (evento === 'comentario' && papel === 'subtarefa')
      return 'Há um novo comentário na tarefa em que você tem uma subtarefa pendente.'
    return ({
      atribuicao:     `Uma tarefa foi atribuída a você no Painel de Tarefas do ${PROGRAMA}.`,
      prazo_alterado: 'O prazo de uma tarefa que você acompanha mudou.',
      concluida:      'Uma tarefa que você acompanha foi concluída.',
      revisao:        'Uma tarefa que você criou foi <b>entregue para revisão</b>. Confira a entrega, os comentários e os anexos no painel.',
      devolvida:      'A entrega de uma tarefa sob sua responsabilidade foi <b>devolvida</b> por quem a criou. Veja o motivo abaixo.',
      reaberta:       'Uma tarefa sob sua responsabilidade foi <b>reaberta</b> por quem a criou. Veja o motivo abaixo.',
      comentario:     'Há um novo comentário em uma tarefa que você acompanha.',
    } as Record<string, string>)[evento] || `Atualização em uma tarefa do Painel de Tarefas do ${PROGRAMA}.`
  }

  const AVISO_OBS = '<b>Você é observador(a): só acompanha. Não precisa fazer nada nem responder a este e-mail.</b>'
  const PAPEL_TXT: Record<string, string> = { observador: 'Observador(a) — nada a fazer', responsavel: 'Responsável', subtarefa: 'Responsável pela subtarefa', criador: 'Criou a tarefa', validador: 'Valida a entrega', entregou: 'Entregou a tarefa', respondeu: 'Respondeu por e-mail' }
  const corpoInterno = (papel: string, id: string | null) =>
    (papel === 'observador' ? `${AVISO_OBS}\n\n` : acaoDe(papel, id) ? `<b>${esc(acaoDe(papel, id))}</b>\n\n` : '') +
    `${abertura(papel)}\n\n` +
    (respostaDe(papel, id) ? `${respostaDe(papel, id)}\n\n` : '') +
    `TAREFA: ${esc(t.codigo)} — ${esc(t.titulo)}\n` +
    (t.tipo_info && t.tipo !== 'outras' ? `TIPO: ${esc(t.tipo_info.icone)} ${esc(t.tipo_info.nome)}\n` : '') +
    linhasTipo(t.tipo_info, t.dados_tipo) +
    (sub ? `SUBTAREFA: ${esc(sub.descricao)}\n` : '') +
    (sub ? `PRAZO: ${fmtData(sub.dt_prazo)}\n` : '') +
    (!sub && t.descricao ? `DESCRIÇÃO: ${esc(t.descricao)}\n` : '') +
    `PRIORIDADE: ${esc(prioTxt)}\n` +
    (t.criador?.nome_completo ? `CRIADA POR: ${esc(t.criador.nome_completo)}\n` : '') +
    (sub ? `PRAZO DA TAREFA: ${prazoTxt}\n` : reuniao ? '' : `PRAZO: ${prazoTxt}\n`) +
    (papel ? `SEU PAPEL: ${PAPEL_TXT[papel] || 'Responsável'}\n` : '') +
    (comentTxt ? `${evento === 'comentario' ? 'COMENTÁRIO' : evento === 'revisao' ? 'ENTREGA' : evento === 'concluida' ? 'NOTA' : evento === 'subtarefa_concluida' ? 'RESPOSTA' : 'MOTIVO'}: ${esc(comentTxt.replace(/^(Entrega para revisão|Entrega aprovada|Conclusão|Devolvida|Reaberta):\s*/, ''))}\n` : '') +
    (comentAnexos.length ? `ANEXOS: ${comentAnexos.map(esc).join(', ')}\n` : '') +
    (t.fornecedor ? `FORNECEDOR: ${esc(t.fornecedor.nome)}\n` : '')

  const logos = await logosEmail(supabase)
  // linha de destaque do e-mail: código, prazo, quem criou (prioridade alta/urgente em laranja)
  const destaquesTarefa = {
    sobre: `Painel de Tarefas${t.codigo ? ' · ' + t.codigo : ''}`,
    destaques: [
      { rotulo: 'Prazo', valor: sub ? fmtData(sub.dt_prazo) : reuniao ? '' : prazoTxt },
      { rotulo: 'Criada por', valor: (t.criador?.nome_completo || '').split(' ').slice(0, 2).join(' ') },
      { rotulo: 'Prioridade', valor: prioTxt, cor: ['alta', 'urgente'].includes(t.prioridade) ? '#C25E00' : undefined },
    ],
  }
  const envios: any[] = []
  // Reply-To com token da tarefa: a resposta do e-mail vira comentário
  // (recebido por receber-email-tarefa).
  const replyTo = `fundobrasilonuacre+${t.id}@gmail.com`
  // convite: todos os envolvidos como convidados, mesmo quem não recebe este e-mail
  let ics: any = null
  if (reuniao && ['atribuicao', 'reuniao_atualizada', 'cancelada'].includes(evento)) {
    const conv = new Map<string, string>()
    if (t.criador?.email) conv.set(t.criador.email, t.criador.nome_completo || '')
    for (const p of (parts || []) as any[]) if (p.usuario?.email) conv.set(p.usuario.email, p.usuario.nome_completo || '')
    for (const c of convAtivos as any[]) conv.set(c.email, c.nome || c.fornecedor?.nome || '')
    const metodo = evento === 'cancelada' ? 'CANCEL' : 'REQUEST'
    ics = { method: metodo, filename: metodo === 'CANCEL' ? 'cancelamento.ics' : 'convite.ics',
            content: montarIcs(metodo, t, [...conv].map(([email, nome]) => ({ email, nome }))) }
  }
  for (const [email, r] of rec) {
    envios.push({
      to: email,
      assunto: assuntoDe(r.papel),
      html: wrapHtml(`Olá, ${esc((r.nome || '').split(' ')[0])}.\n\n${corpoInterno(r.papel, r.id)}`,
        { ...linkApp, label: evento === 'revisao' && r.papel === 'validador' ? 'Validar a entrega' : linkApp.label }, logos, assuntoDe(r.papel), destaquesTarefa),
      // resposta de quem tem a subtarefa fica ligada à subtarefa (com os anexos)
      replyTo: evento === 'subtarefa' && sub ? `fundobrasilonuacre+${sub.id}@gmail.com` : replyTo,
      icalEvent: ics || undefined,
    })
  }

  // lembrete: convidados sem cadastro também
  if (EVENTOS_LEMBRETE.includes(evento)) for (const c of convAtivos as any[]) envios.push(envioExterno(t, c, evento, logos))

  // fornecedor da tarefa (parte externa) — só em atribuição / prazo, sem link de login
  if ((evento === 'atribuicao' || evento === 'prazo_alterado') && !filtro &&
      t.notificar_fornecedor && t.fornecedor?.email) {
    const saud = t.fornecedor.responsavel_nome
      ? `Prezado(a) ${esc(t.fornecedor.responsavel_nome)}`
      : `Prezados(as), ${esc(t.fornecedor.nome)}`
    const corpoExt =
      `${saud},\n\n` +
      `Registramos no ${PROGRAMA} uma pendência sob sua responsabilidade:\n\n` +
      `ITEM: ${esc(t.titulo)}\n` +
      (t.descricao ? `DETALHE: ${esc(t.descricao)}\n` : '') +
      `PRAZO: ${prazoTxt}\n\n` +
      `<b>Para responder, basta responder a este e-mail.</b> Sua mensagem e os arquivos que anexar ` +
      `serão registrados automaticamente junto a esta pendência.`
    envios.push({
      to: t.fornecedor.email,
      assunto: `${PROGRAMA_CURTO} — pendência: ${t.titulo}`,
      html: wrapHtml(corpoExt, undefined, logos, `Pendência: ${t.titulo}`, { sobre: PROGRAMA_CURTO, motivo: 'Para responder, basta responder a este e-mail.' }),
      replyTo,  // token da tarefa: a resposta do fornecedor vira comentário (receber-email-tarefa)
    })
  }

  // fornecedor responsável pela subtarefa — recebe a subtarefa com os anexos
  // e responde por e-mail (Reply-To com o token da subtarefa → comentário).
  if (evento === 'subtarefa' && sub.responsavel_fornecedor_id && sub.fornecedor?.email) {
    const f = sub.fornecedor
    const { data: axs } = await supabase.from('tarefa_anexos')
      .select('arquivo_url,arquivo_nome,mime,tamanho').eq('checklist_id', sub.id).order('criado_em')
    const attachments: any[] = [], soNome: string[] = []
    let total = 0
    for (const a of axs || []) {
      const p = pathAnexo(a.arquivo_url)
      if (!p || total + (a.tamanho || 0) > LIMITE_ANEXOS) { soNome.push(a.arquivo_nome); continue }
      const dl = await supabase.storage.from('tarefas-anexos').download(p)
      if (dl.error || !dl.data) { soNome.push(a.arquivo_nome); continue }
      const bytes = new Uint8Array(await dl.data.arrayBuffer())
      if (total + bytes.length > LIMITE_ANEXOS) { soNome.push(a.arquivo_nome); continue }
      total += bytes.length
      attachments.push({ filename: a.arquivo_nome, content: bytes, contentType: a.mime || undefined })
    }
    const saud = f.responsavel_nome ? `Prezado(a) ${esc(f.responsavel_nome)}` : `Prezados(as), ${esc(f.nome)}`
    const corpoExt =
      `${saud},\n\n` +
      `A equipe do ${PROGRAMA} registrou uma atividade sob sua responsabilidade:\n\n` +
      `ATIVIDADE: ${esc(sub.descricao)}\n` +
      `REFERENTE A: ${esc(t.titulo)}\n` +
      `PRAZO: ${fmtData(sub.dt_prazo)}\n` +
      (attachments.length ? `ANEXOS: ${attachments.map(a => esc(a.filename)).join(', ')}\n` : '') +
      (soNome.length ? `NÃO ANEXADOS: ${soNome.map(esc).join(', ')} (grandes demais; solicite à equipe)\n` : '') +
      `\n<b>Para responder, basta responder a este e-mail.</b> Sua mensagem e os arquivos que anexar ` +
      `serão registrados automaticamente junto a esta atividade.`
    envios.push({
      to: f.email,
      assunto: `${PROGRAMA_CURTO} — ${sub.descricao.slice(0, 80)}`,
      html: wrapHtml(corpoExt, undefined, logos, sub.descricao.slice(0, 80), { sobre: PROGRAMA_CURTO, motivo: 'Para responder, basta responder a este e-mail.' }),
      replyTo: `fundobrasilonuacre+${sub.id}@gmail.com`,
      attachments,
    })
  }

  return await enviarTodos(supabase, envios)
}

// Envia a lista; convite/atualização de convidado sem cadastro registra o resultado na linha dele.
// deno-lint-ignore no-explicit-any
async function enviarTodos (supabase: any, envios: any[]): Promise<any> {
  if (!envios.length) {
    return { ok: true, enviados: 0, falhas: 0, aviso: 'nenhum destinatário com e-mail' }
  }
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
  })
  const results = await Promise.allSettled(
    envios.map(e => transporter.sendMail({
      from: REMETENTE, to: e.to, subject: e.assunto, html: e.html, replyTo: e.replyTo,
      attachments: e.attachments, icalEvent: e.icalEvent,
    })),
  )
  const enviados = results.filter(r => r.status === 'fulfilled').length
  const falhas   = results.length - enviados
  const erros: string[] = []
  for (let i = 0; i < results.length; i++) {
    const r = results[i], e = envios[i]
    if (r.status === 'rejected') { erros.push((r.reason as Error)?.message); console.error('sendMail:', (r.reason as Error)?.message) }
    if (e.convidado) {
      await supabase.from('tarefa_convidados_sem_cadastro').update(r.status === 'fulfilled'
        ? { convite_enviado_em: new Date().toISOString(), convite_erro: null }
        : { convite_erro: String((r.reason as Error)?.message || 'falha no envio').slice(0, 300) }).eq('id', e.convidado)
    }
  }
  return { ok: enviados > 0, enviados, falhas, erros }
}

// ── Comunicados ─────────────────────────────────────────────────────────────────────────────────────
const P_ESTILO = 'margin:12px 0 0;font-size:15px;line-height:1.6;color:#424245'
// texto do comunicado → parágrafos (linha em branco separa; quebra simples vira <br>); links http(s) clicáveis
function paragrafos (txt: string): string {
  return String(txt || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b =>
    `<p style="${P_ESTILO}">${esc(b).replace(/\n/g, '<br>')
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#1F6F45">$1</a>')}</p>`).join('')
}
// deno-lint-ignore no-explicit-any
async function dadosComunicado (supabase: any, tarefaId: string): Promise<any> {
  const { data: t } = await supabase.from('tarefas').select('id,codigo,titulo,descricao,criado_por,tipo').eq('id', tarefaId).maybeSingle()
  if (!t || t.tipo !== 'comunicado') throw new Error('comunicado não encontrado')
  const { data: c } = await supabase.from('tarefa_comunicados').select('situacao,enviado_por,retifica_id').eq('tarefa_id', tarefaId).maybeSingle()
  const remId = c?.enviado_por || t.criado_por
  const { data: rem } = await supabase.from('usuarios').select('nome_completo,email,ativo').eq('id', remId).maybeSingle()
  let retifica = null
  if (c?.retifica_id) {
    const { data: o } = await supabase.from('tarefas').select('codigo,titulo').eq('id', c.retifica_id).maybeSingle()
    retifica = o
  }
  const { data: axs } = await supabase.from('tarefa_anexos').select('arquivo_url,arquivo_nome,mime,tamanho').eq('tarefa_id', tarefaId).order('criado_em')
  const anexos: any[] = [], soNome: string[] = []
  let total = 0
  for (const a of axs || []) {
    const p = pathAnexo(a.arquivo_url)
    if (!p) { soNome.push(a.arquivo_nome); continue }
    const dl = await supabase.storage.from('tarefas-anexos').download(p)
    if (dl.error || !dl.data) { soNome.push(a.arquivo_nome); continue }
    const bytes = new Uint8Array(await dl.data.arrayBuffer())
    if (total + bytes.length > LIMITE_ANEXOS) { soNome.push(a.arquivo_nome); continue }
    total += bytes.length
    anexos.push({ filename: a.arquivo_nome, content: bytes, contentType: a.mime || undefined })
  }
  return { t, c, rem, retifica, anexos, soNome, logos: await logosEmail(supabase) }
}
// deno-lint-ignore no-explicit-any
function emailComunicado (D: any, dest: { nome: string; email: string; tipo: string }, evento: string, link: string, teste = false): any {
  const { t, rem, retifica, anexos, soNome, logos } = D
  const nome = primeiroNomeDe(dest.nome)
  const saud = dest.tipo === 'fornecedor' ? `Prezados(as), ${esc(dest.nome)}.` : `Olá${nome ? ', ' + esc(nome) : ''}.`
  const intro = evento === 'lembrete'
    ? 'Ainda não recebemos a sua confirmação de ciência do comunicado abaixo. Leia e confirme pelo link no fim desta mensagem.'
    : `A equipe de gestão do ${esc(PROGRAMA)} enviou o comunicado abaixo.`
  const nomesAx = anexos.map((a: any) => esc(a.filename))
  const html =
    (teste ? `<p style="${P_ESTILO};color:#B45309"><b>Envio de teste:</b> só você recebeu. O link de ciência não vale no teste.</p>` : '') +
    `<p style="${P_ESTILO}">${saud}</p><p style="${P_ESTILO}">${intro}</p>` +
    (retifica ? `<p style="${P_ESTILO}"><b>Este comunicado retifica o ${esc(retifica.codigo || '')} — ${esc(retifica.titulo)}.</b></p>` : '') +
    `<div style="margin-top:18px;padding-top:6px;border-top:1px solid #E8E8ED">${paragrafos(t.descricao)}</div>` +
    (nomesAx.length ? `<p style="${P_ESTILO}"><b>Anexos:</b> ${nomesAx.join(', ')}</p>` : '') +
    (soNome.length ? `<p style="${P_ESTILO}"><b>Não anexados (grandes demais):</b> ${soNome.map(esc).join(', ')}. Peça a quem enviou.</p>` : '') +
    `<p style="${P_ESTILO}">Todo comunicado pede a sua <b>ciência</b>: clique no link abaixo para confirmar que leu. Leva um clique.</p>` +
    (rem?.nome_completo ? `<p style="${P_ESTILO};font-size:13px;color:#86868B">Enviado por ${esc(rem.nome_completo)}.</p>` : '')
  const base = evento === 'lembrete' ? `Lembrete: confirme a ciência — ${t.titulo}` : `Comunicado: ${t.titulo}`
  const assunto = `${teste ? '[TESTE] ' : ''}[${PREFIXO}] ${base}`
  const responder = rem?.ativo && rem?.email ? rem.email : undefined
  return {
    to: dest.email,
    assunto,
    html: moldeEmail({
      logos, titulo: t.titulo, sobre: `Comunicado${t.codigo ? ' · ' + t.codigo : ''}`, html,
      botao: { url: link, label: teste ? 'Abrir na plataforma' : 'Confirmar ciência' },
      motivo: `Você recebe este e-mail porque está entre os destinatários de um comunicado do ${PROGRAMA}.` +
        (responder ? ' Para falar com quem enviou, responda a este e-mail.' : ''),
    }),
    replyTo: responder,
    attachments: anexos,
  }
}
// deno-lint-ignore no-explicit-any
async function drenarComunicados (supabase: any): Promise<any> {
  const { data: itens, error } = await supabase.rpc('fn_comunicado_email_reservar', { p_lim: 15 })
  if (error) return { ok: false, erro: error.message }
  if (!itens?.length) return { ok: true, enviados: 0 }
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
  })
  const cache = new Map<string, any>()
  let enviados = 0, falhas = 0
  for (const it of itens as any[]) {
    try {
      if (!cache.has(it.tarefa_id)) cache.set(it.tarefa_id, await dadosComunicado(supabase, it.tarefa_id))
      const e = emailComunicado(cache.get(it.tarefa_id), it, it.evento, `${SITE_URL}/pages/comunicado.html?c=${it.token}`)
      await transporter.sendMail({ from: REMETENTE, to: e.to, subject: e.assunto, html: e.html, replyTo: e.replyTo, attachments: e.attachments })
      await supabase.rpc('fn_comunicado_email_marcar', { p_dest: it.dest_id, p_ok: true, p_erro: null })
      enviados++
    } catch (err) {
      falhas++
      console.error('comunicado:', (err as Error)?.message)
      await supabase.rpc('fn_comunicado_email_marcar', { p_dest: it.dest_id, p_ok: false, p_erro: String((err as Error)?.message || err) })
    }
  }
  return { ok: true, enviados, falhas }
}
// envio de teste: só para quem pediu (quem pode editar o rascunho/agendado)
// deno-lint-ignore no-explicit-any
async function enviarTesteComunicado (req: Request, tarefaId: string): Promise<any> {
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
  })
  const { data: pode } = await userClient.rpc('fn_comunicado_pode_editar', { p_tarefa: tarefaId })
  if (pode !== true) throw new Error('sem acesso a este comunicado')
  const { data: { user } } = await userClient.auth.getUser()
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: eu } = await supabase.from('usuarios').select('nome_completo,email').eq('id', user?.id).maybeSingle()
  if (!eu?.email) throw new Error('seu cadastro não tem e-mail')
  const D = await dadosComunicado(supabase, tarefaId)
  const e = emailComunicado(D, { nome: eu.nome_completo, email: eu.email, tipo: 'usuario' }, 'comunicado',
    `${SITE_URL}/pages/tarefas.html?aba=comunicados`, true)
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 587, secure: false,
    auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
  })
  await transporter.sendMail({ from: REMETENTE, to: e.to, subject: e.assunto, html: e.html, replyTo: e.replyTo, attachments: e.attachments })
  return { ok: true, enviados: 1, para: eu.email, nao_anexados: D.soNome }
}

// {acao:'drenar'} (cron tarefas-emails): envia a fila tarefa_email_fila, que só o banco preenche
// (tarefas criadas pelo sistema, ex.: devolução de viagem). Não recebe tarefa nem destinatário do
// chamador, então a chave anon do cron não consegue mandar nada além do que está na fila.
// deno-lint-ignore no-explicit-any
async function drenar (): Promise<any> {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: itens, error } = await supabase.rpc('fn_tarefa_email_reservar', { p_lim: 20 })
  if (error) throw new Error(error.message)
  const res: any[] = []
  for (const f of (itens || []) as any[]) {
    let r: any
    try {
      r = await processar(supabase, { ...(f.dados || {}), tarefa_id: f.tarefa_id, evento: f.evento, destinatarios: f.destinatarios })
    } catch (e) { r = { ok: false, error: (e as Error).message } }
    const sem = r.enviados === 0 && !r.falhas && !r.error   // ninguém com e-mail: nada a reenviar
    const ok = (r.enviados > 0 && !r.falhas) || sem
    await supabase.from('tarefa_email_fila').update({
      enviado_em: ok ? new Date().toISOString() : null,
      reservado_ate: null,
      erro: ok ? null : (r.error || (r.erros || []).join(' | ') || 'falha no envio'),
      resultado: r,
    }).eq('id', f.id)
    res.push({ id: f.id, tarefa_id: f.tarefa_id, ok, enviados: r.enviados || 0, falhas: r.falhas || 0 })
  }
  const comunicados = await drenarComunicados(supabase)
  return { ok: true, itens: res.length, res, comunicados }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  // deno-lint-ignore no-explicit-any
  const json = (o: any) => new Response(JSON.stringify(o), { headers: { ...CORS, 'Content-Type': 'application/json' } })
  try {
    const corpo = await req.json()
    if (corpo?.acao === 'drenar') return json(await drenar())
    const { tarefa_id, evento = 'atribuicao', rodada_id = null } = corpo
    if (evento === 'edital') return json(await enviarEdital(req, rodada_id))
    if (!tarefa_id) throw new Error('tarefa_id obrigatório')
    if (evento === 'comunicado_teste') return json(await enviarTesteComunicado(req, tarefa_id))
    // convites de quem não tem cadastro e lembretes só saem pela fila do banco
    if (EVENTOS_EXTERNOS.includes(evento) || EVENTOS_LEMBRETE.includes(evento) || ['subtarefa_concluida', 'resposta_registrada'].includes(evento)) throw new Error('evento só pelo sistema')

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    // O chamador precisa enxergar a tarefa (e editá-la, para disparar e-mail de
    // subtarefa — que pode levar anexos a um fornecedor externo).
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
    })
    const { data: pode } = await userClient.rpc(
      evento === 'subtarefa' ? 'fn_tarefa_pode_editar' : 'fn_pode_ver_tarefa', { p_id: tarefa_id })
    if (pode !== true) throw new Error('sem acesso a esta tarefa')
    // comunicado só envia pela fila do banco (ou o teste, acima)
    const { data: tp } = await supabase.from('tarefas').select('tipo').eq('id', tarefa_id).maybeSingle()
    if (tp?.tipo === 'comunicado') throw new Error('comunicado só envia pela fila do sistema')

    const r = await processar(supabase, corpo)
    delete r.erros
    return json(r)
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message }),
      { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } })
  }
})
