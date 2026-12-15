import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { Buffer } from 'node:buffer'
import { logosEmail } from '../_shared/logos-email.ts'
import { emailDeTexto } from '../_shared/email-modelo.ts'
import { PLATAFORMA, PREFIXO, PROGRAMA, REMETENTE } from '../_shared/projeto.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function corsHeaders(_req: Request): Record<string, string> {
  return CORS
}

const UNESCO_EMAIL = 'm.lang@unesco.org'
const SITE_URL = 'https://fundobrasilonu-plataforma.vercel.app'

// Limite de tamanho total de anexos (20 MB, abaixo do limite de 25 MB do Gmail)
const MAX_TOTAL_BYTES = 20 * 1024 * 1024
// Timeout por arquivo: 20 segundos
const FILE_TIMEOUT_MS = 20_000
// Validade do link de arquivo que não coube no e-mail: 7 dias
const LINK_VALIDADE_S = 7 * 24 * 60 * 60
const LINK_VALIDADE_TXT = '7 dias'
// Trava contra envio em dobro (entre abas e pessoas): reserva enquanto envia e
// intervalo mínimo entre dois envios do mesmo protocolo.
// Banco: fn_viagem_conclusao_reservar/_liberar (migração 20261104_viagem_conclusao_trava_envio).
const TRAVA_ENVIO_S = 300
const INTERVALO_REENVIO_S = 120
// Quem pode mandar o e-mail de CONCLUSÃO à UNESCO (mesmo critério da tela de Viagens).
// O e-mail da DEVOLUÇÃO (acao 'devolucao') tem regra no banco: fn_viagem_dev_unesco_reservar
// (financeiro, coordenação ou super_admin fora do protocolo) — migração 20261226_viagem_devolucao_unesco.
// O comprovante das DIÁRIAS sai sozinho (acao 'drenar_devolucoes', chamada pela tela logo depois de o viajante
// gravar o comprovante e pelo cron viagem-devolucao-emails): fn_viagem_dev_unesco_auto_pendentes /
// fn_viagem_dev_unesco_reservar_auto / fn_viagem_dev_unesco_auto_falhou — migração 20261227_viagem_devolucao_unesco_auto.
const PERFIS_ENVIO = ['super_admin', 'coordenacao']
// O e-mail de conclusão só sai com o protocolo encerrado
const SITUACOES_CONCLUSAO = ['realizado', 'nao_realizado']

class Recusa extends Error {
  status: number
  constructor (msg: string, status: number) { super(msg); this.status = status }
}

const escH = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
// Texto escapado; endereços https viram link clicável
const linkar = (t: string) => escH(t).replace(/https:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#059669;word-break:break-all">${u}</a>`)

// ── Wrapper HTML com barra de logos (mesmo padrão dos demais e-mails do sistema) ──
function wrapHtml(corpo: string, linkBtn: { url: string; label: string } | undefined, logos: any, assunto = '', sobre = 'Viagens e diárias · Conclusão'): string {
  return emailDeTexto(corpo, { logos, assunto, botao: linkBtn, sobre, motivo: `Enviado à UNESCO pela ${PLATAFORMA}.` })
}

function fmtData(s: string | null): string {
  if (!s) return '—'
  const parts = s.split('T')[0].split('-')
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

function slugNome(nome: string): string {
  return (nome || 'beneficiario')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '')
    .substring(0, 30)
}

function extFromUrl(url: string): string {
  const clean = url.split('?')[0]
  const ext = clean.split('.').pop()?.toLowerCase() || ''
  return ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'eml', 'msg'].includes(ext) ? ext : 'jpg'
}

const MIME: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  eml: 'message/rfc822', msg: 'application/vnd.ms-outlook',
}

// Bucket e caminho a partir da URL "portadora" gravada na tabela
// (/storage/v1/object/public/<bucket>/<path>). O bucket viagens-arquivos é
// PRIVADO desde 20260727_lgpd_c1_01: essa URL não abre (400) — serve só
// para guardar o caminho.
function refStorage(url: string): { bucket: string; path: string } | null {
  const m = (url || '').split('?')[0].match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/)
  return m ? { bucket: m[1], path: decodeURIComponent(m[2]) } : null
}

function comTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))])
}

// Baixa o arquivo pelo client service_role (fetch na URL pública falha com 400).
// Retorna null se falhar ou exceder o tempo.
// deno-lint-ignore no-explicit-any
async function baixar(supabase: any, url: string): Promise<Uint8Array | null> {
  try {
    const ref = refStorage(url)
    if (!ref) return null
    const res = await comTimeout(supabase.storage.from(ref.bucket).download(ref.path), FILE_TIMEOUT_MS)
    // deno-lint-ignore no-explicit-any
    const { data, error } = (res || {}) as any
    if (error || !data) return null
    return new Uint8Array(await data.arrayBuffer())
  } catch {
    return null
  }
}

// Link assinado (validade limitada) só para o arquivo que não pôde ir como anexo.
// deno-lint-ignore no-explicit-any
async function linkAssinado(supabase: any, url: string): Promise<string | null> {
  const ref = refStorage(url)
  if (!ref) return null
  const { data, error } = await supabase.storage.from(ref.bucket).createSignedUrl(ref.path, LINK_VALIDADE_S)
  return error || !data?.signedUrl ? null : data.signedUrl
}

// ── peças comuns aos dois e-mails ────────────────────────────────────────
type FileJob = { url: string; filename: string; rotulo: string; viajante: string }
type Anexo = { filename: string; content: Buffer; contentType: string }

const fmtBRL = (v: unknown) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0)
const umaLinha = (t: unknown) => String(t ?? '').replace(/\s+/g, ' ').trim()
const semEsc = (t: unknown) => String(t ?? '')
const MOTIVO_DEV: Record<string, string> = {
  viagem_nao_realizada: 'Viagem não realizada', retorno_antecipado: 'Retorno antecipado', outro: 'Outro',
}
const FORMA_DEV: Record<string, string> = {
  deposito: 'depósito na conta da UNESCO', reembolso_dinheiro: 'reembolso em dinheiro',
  credito_companhia: 'crédito com a companhia aérea', sem_reembolso: 'sem reembolso',
}

// Baixa em paralelo e anexa até o limite; o que não couber ganha link assinado (7 dias).
// deno-lint-ignore no-explicit-any
async function montarAnexos(supabase: any, jobs: FileJob[]) {
  const buffers = await Promise.all(jobs.map(j => baixar(supabase, j.url)))
  const attachments: Anexo[] = []
  const skipped: FileJob[] = []
  let totalBytes = 0
  for (let i = 0; i < jobs.length; i++) {
    const buf = buffers[i]
    if (!buf || buf.byteLength === 0 || totalBytes + buf.byteLength > MAX_TOTAL_BYTES) { skipped.push(jobs[i]); continue }
    const ext = jobs[i].filename.split('.').pop() || ''
    attachments.push({ filename: jobs[i].filename, content: Buffer.from(buf), contentType: MIME[ext] || 'application/octet-stream' })
    totalBytes += buf.byteLength
  }
  // Só o que não foi anexado ganha link — assinado e com validade limitada
  // (cartão de embarque, relatório e comprovante trazem dado pessoal; e-mail é reencaminhado).
  const linhasLink: string[] = []
  const semLink: string[] = []
  for (const j of skipped) {
    const u = await linkAssinado(supabase, j.url)
    if (u) linhasLink.push(`  ${j.viajante} — ${j.rotulo}: ${u}`)
    else semLink.push(`${j.viajante} — ${j.rotulo}`)
  }
  return { attachments, linhasLink, semLink }
}

function rodapeAnexos(linhasLink: string[], semLink: string[], e: (t: unknown) => string): string {
  const links = linhasLink.length
    ? `\n${linhasLink.length} documento(s) não couberam no e-mail (limite de tamanho) ou não puderam ser anexados. Acesse pelos links abaixo, válidos por ${LINK_VALIDADE_TXT}:\n${linhasLink.map(e).join('\n')}`
    : ''
  const sem = semLink.length
    ? `\n\nObservação: não foi possível anexar nem gerar link para: ${semLink.map(e).join('; ')}. Responda este e-mail para recebê-los.`
    : ''
  return links + sem
}

// deno-lint-ignore no-explicit-any
async function enviarUnesco(supabase: any, assunto: string, titulo: string, sobre: string, corpoTxt: string, corpoHtml: string, attachments: Anexo[]) {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: { user: 'fundobrasilonuacre@gmail.com', pass: Deno.env.get('GMAIL_APP_PASSWORD')! },
  })
  await transporter.sendMail({
    from: REMETENTE,
    to: UNESCO_EMAIL,
    subject: `[${PREFIXO}] ${assunto}`,
    text: corpoTxt,
    html: wrapHtml(corpoHtml, { url: `${SITE_URL}/pages/viagens.html`, label: 'Ver na plataforma' }, await logosEmail(supabase), titulo, sobre),
    attachments,
  })
}

// Erro do banco "CODIGO: texto" → recusa com o status certo e só o texto
function recusaDoBanco(msg: string): Recusa {
  const m = String(msg || '')
  const status = /^(SEM_PERMISSAO|SEGREGACAO)/.test(m) ? 403 : /^(ENVIO_EM_ANDAMENTO|DEVOLUCAO)/.test(m) ? 409 : 400
  return new Recusa(m.replace(/^[A-Z_]+:\s*/, ''), status)
}

// ── e-mail da DEVOLUÇÃO (diárias: comprovante; passagem: pedido de reembolso) ──
// deno-lint-ignore no-explicit-any
// usuario = null ⇒ envio automático (sem pessoa; só comprovante de diárias pendente, regra no banco)
async function enviarDevolucao(supabase: any, usuario: string | null, devolucaoId: string, cors: Record<string, string>) {
  const auto = usuario === null
  const { data: dev, error } = await supabase
    .from('viagem_devolucoes')
    .select('*, protocolo:viagem_protocolos(id, numero, destino_principal, dt_saida, dt_retorno), viajante:viagem_viajantes(id, nome, funcao)')
    .eq('id', devolucaoId)
    .maybeSingle()
  if (error || !dev) throw new Recusa('Devolução não encontrada.', 404)

  // Regra e trava no banco (quem pode, situação da devolução, envio em dobro)
  const { error: errRes } = auto
    ? await supabase.rpc('fn_viagem_dev_unesco_reservar_auto', { p_devolucao: devolucaoId, p_segundos: TRAVA_ENVIO_S })
    : await supabase.rpc('fn_viagem_dev_unesco_reservar', { p_usuario: usuario, p_devolucao: devolucaoId, p_segundos: TRAVA_ENVIO_S })
  if (errRes) throw recusaDoBanco(errRes.message)

  let enviado = false
  let nAnexos = 0
  let erroEnvio = ''
  try {
    const p = dev.protocolo || {}
    const v = dev.viajante || {}
    const num = p.numero || '—'
    const slug = slugNome(v.nome)
    const ehDiaria = dev.componente === 'diaria'
    const jobs: FileJob[] = []
    let bilhetes: any[] = []
    if (ehDiaria) {
      if (dev.comprovante_url) {
        jobs.push({ url: dev.comprovante_url, filename: `devolucao_diarias_${slug}.${extFromUrl(dev.comprovante_url)}`,
          rotulo: 'Comprovante de devolução das diárias', viajante: v.nome || '—' })
      }
    } else {
      const { data } = await supabase.from('viagem_comprovantes')
        .select('arquivo_url, localizador, bilhete, agencia, valor_brl, criado_em')
        .eq('viajante_id', dev.viajante_id).eq('tipo', 'bilhete').eq('ativo', true).order('criado_em')
      bilhetes = data || []
      bilhetes.forEach((b, i) => {
        if (b.arquivo_url) jobs.push({ url: b.arquivo_url, filename: `bilhete_${slug}${bilhetes.length > 1 ? '_' + (i + 1) : ''}.${extFromUrl(b.arquivo_url)}`,
          rotulo: `Bilhete${bilhetes.length > 1 ? ' ' + (i + 1) : ''}`, viajante: v.nome || '—' })
      })
    }
    const { attachments, linhasLink, semLink } = await montarAnexos(supabase, jobs)
    if (ehDiaria && !attachments.length && !linhasLink.length) {
      throw new Error('O comprovante de devolução não pôde ser anexado nem ter link gerado. O e-mail não foi enviado.')
    }
    nAnexos = attachments.length

    const motivo = MOTIVO_DEV[dev.motivo] || dev.motivo || '—'
    const montar = (e: (t: unknown) => string) => {
      const cab = `PROTOCOLO : ${e(num)}
DEVOLUÇÃO : ${e(dev.numero)}
VIAJANTE  : ${e(v.nome || '—')}
DESTINO   : ${e(p.destino_principal || '—')}
PERÍODO   : ${fmtData(p.dt_saida)} a ${fmtData(p.dt_retorno)}
MOTIVO    : ${e(motivo)}
JUSTIFICATIVA: ${e(umaLinha(dev.justificativa) || '—')}`
      if (ehDiaria) {
        return `Prezados,

Encaminhamos o comprovante de devolução de diárias referente ao Protocolo de Viagem ${e(num)}, registrado na ${PLATAFORMA}.

${cab}
DIÁRIAS PAGAS: ${fmtBRL(dev.valor_pago_brl)}
VALOR DEVOLVIDO: ${fmtBRL(dev.valor_informado_brl)}
DATA DO DEPÓSITO: ${fmtData(dev.dt_devolucao)}

Solicitamos, por gentileza, a confirmação do crédito na conta da UNESCO e o câmbio aplicado, para registrarmos a devolução no controle financeiro do Programa.

${attachments.length ? 'Segue em anexo o comprovante do depósito.' : 'O comprovante do depósito está disponível pelo link abaixo.'}${auto ? '\nEste e-mail foi enviado automaticamente pela plataforma quando o comprovante foi registrado.' : ''}
${rodapeAnexos(linhasLink, semLink, e)}

Atenciosamente,
Equipe de Gestão
${PROGRAMA}
UNESCO / SEMA-AC
fundobrasilonuacre@gmail.com`
      }
      const locs = bilhetes.map(b => umaLinha(b.localizador || b.bilhete)).filter(Boolean)
      return `Prezados,

Informamos que a passagem emitida para ${e(v.nome || '—')} no Protocolo de Viagem ${e(num)} não foi utilizada (${e(motivo.toLowerCase())}).

${cab}
VALOR DO BILHETE: ${fmtBRL(dev.valor_previsto_brl)}${locs.length ? `\nLOCALIZADOR: ${e(locs.join(', '))}` : ''}

Solicitamos, por gentileza, o pedido de reembolso (ou de crédito) junto à agência e que nos informem o resultado: valor reembolsado ou crédito com a companhia aérea, custo de cancelamento e câmbio aplicado.

${attachments.length ? `Segue(m) em anexo o(s) bilhete(s) (${attachments.length} arquivo(s)).` : jobs.length ? 'O(s) bilhete(s) está(ão) disponível(is) pelo link abaixo.' : 'O bilhete não foi anexado na plataforma.'}
${rodapeAnexos(linhasLink, semLink, e)}

Atenciosamente,
Equipe de Gestão
${PROGRAMA}
UNESCO / SEMA-AC
fundobrasilonuacre@gmail.com`
    }

    const assunto = ehDiaria
      ? `Protocolo ${num} — Devolução de diárias (${dev.numero})`
      : `Protocolo ${num} — Passagem não utilizada: pedido de reembolso (${dev.numero})`
    const titulo = ehDiaria ? `Protocolo ${num} — devolução de diárias` : `Protocolo ${num} — pedido de reembolso da passagem`
    await enviarUnesco(supabase, assunto, titulo, 'Viagens e diárias · Devolução', montar(semEsc), montar(escH), attachments)
    enviado = true
  } catch (e) {
    erroEnvio = e instanceof Error ? e.message : String(e)
    throw e
  } finally {
    // Sucesso: grava data, contagem, histórico e comentário na tarefa do financeiro. Falha: solta a trava.
    await supabase.rpc('fn_viagem_dev_unesco_registrar', {
      p_usuario: usuario, p_devolucao: devolucaoId, p_enviado: enviado, p_anexos: nAnexos,
    })
    // Envio automático que falhou: guarda o erro e espera 5 min (na 5ª tentativa avisa o financeiro)
    if (auto && !enviado) {
      await supabase.rpc('fn_viagem_dev_unesco_auto_falhou', { p_devolucao: devolucaoId, p_erro: erroEnvio || 'falha no envio' })
    }
  }
  return new Response(JSON.stringify({ ok: true, anexos: nAnexos }), { headers: { ...cors, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const { protocolo_id, acao, devolucao_id } = await req.json()

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Envio automático dos comprovantes de diárias: não depende de quem chama (tela do viajante ou cron);
    // só sai o que o banco lista como pendente, um por vez.
    if (acao === 'drenar_devolucoes') {
      const { data: pend, error: errP } = await supabase.rpc('fn_viagem_dev_unesco_auto_pendentes')
      if (errP) throw new Error(errP.message)
      const ids: string[] = (pend || []).map((r: any) => typeof r === 'string' ? r : r?.fn_viagem_dev_unesco_auto_pendentes).filter(Boolean)
      let enviados = 0
      const falhas: string[] = []
      for (const id of ids) {
        try { await enviarDevolucao(supabase, null, id, cors); enviados++ } catch (e) {
          falhas.push(e instanceof Error ? e.message : String(e))
        }
      }
      return new Response(JSON.stringify({ ok: true, pendentes: ids.length, enviados, falhas: falhas.length }),
        { headers: { ...cors, 'Content-Type': 'application/json' } })
    }

    // Quem chama: usuário logado. enviado_por vem do token, nunca do corpo da requisição.
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
    const { data: { user } } = await supabase.auth.getUser(jwt)
    if (!user) throw new Recusa('Sessão inválida. Entre de novo na plataforma.', 401)

    if (acao === 'devolucao') {
      if (!devolucao_id) throw new Error('devolucao_id é obrigatório')
      return await enviarDevolucao(supabase, user.id, devolucao_id, cors)
    }

    if (!protocolo_id) throw new Error('protocolo_id é obrigatório')
    const { data: quem } = await supabase.from('usuarios').select('perfil, ativo').eq('id', user.id).maybeSingle()
    if (!quem?.ativo || !PERFIS_ENVIO.includes(quem.perfil)) {
      throw new Recusa('Só super_admin ou coordenação enviam o e-mail de conclusão à UNESCO.', 403)
    }
    const enviado_por = user.id

    const { data: proto, error } = await supabase
      .from('viagem_protocolos')
      .select(`*, viajantes:viagem_viajantes(id, nome, funcao, desfecho, relatorio_url, relatorio_nome, cartoes_embarque_urls, comprovantes:viagem_comprovantes(tipo, arquivo_url, ativo, criado_em)),
        devolucoes:viagem_devolucoes(numero, viajante_id, componente, status, motivo, valor_pago_brl, valor_previsto_brl, valor_informado_brl, dt_devolucao,
          comprovante_url, forma, valor_creditado_brl, credito_companhia_brl, custo_cancelamento_brl, documento_url, criado_em)`)
      .eq('id', protocolo_id)
      .single()

    if (error || !proto) throw new Error('Protocolo não encontrado')
    if (!SITUACOES_CONCLUSAO.includes(proto.situacao)) {
      throw new Recusa('O e-mail de conclusão só sai com o protocolo realizado ou não realizado.', 409)
    }
    const naoRealizado = proto.situacao === 'nao_realizado'

    const num   = proto.numero || '—'
    const dest  = proto.destino_principal || '—'
    const saida = fmtData(proto.dt_saida)
    const ret   = fmtData(proto.dt_retorno)

    // Reserva atômica: outro envio do mesmo protocolo em andamento (ou feito há
    // menos de 2 minutos) é recusado — evita e-mail em dobro para a UNESCO.
    const { data: reserva, error: errReserva } = await supabase.rpc('fn_viagem_conclusao_reservar', {
      p_protocolo_id: protocolo_id, p_segundos: TRAVA_ENVIO_S,
    })
    if (errReserva) throw new Error('Não foi possível reservar o envio: ' + errReserva.message)
    if (!reserva?.ok) {
      throw new Recusa(`O e-mail de conclusão deste protocolo está sendo enviado ou acabou de ser enviado. Aguarde ${Math.round(INTERVALO_REENVIO_S / 60)} minutos antes de reenviar.`, 409)
    }
    let enviado = false
    try {

      // Montar lista de todos os arquivos a baixar em paralelo
      const jobs: FileJob[] = []
      const nomes: Record<string, string> = {}
      const beneficiarios: { nome: string; funcao: string; desfecho: string | null }[] = []

      for (const v of (proto.viajantes || [])) {
        const slug = slugNome(v.nome)
        nomes[v.id] = v.nome || '—'
        beneficiarios.push({ nome: v.nome || '—', funcao: v.funcao || '—', desfecho: v.desfecho || null })

        if (v.relatorio_url) {
          jobs.push({ url: v.relatorio_url, filename: `relatorio_${slug}.${extFromUrl(v.relatorio_url)}`, rotulo: 'Relatório', viajante: v.nome || '—' })
        }
        const cartoes: string[] = v.cartoes_embarque_urls || []
        for (let i = 0; i < cartoes.length; i++) {
          jobs.push({ url: cartoes[i], filename: `embarque_${slug}_${i + 1}.${extFromUrl(cartoes[i])}`, rotulo: `Cartão de embarque ${i + 1}`, viajante: v.nome || '—' })
        }
        // comprovantes da emissão (20261120_viagem_comprovantes): bilhetes e pagamento das diárias, só os ativos
        const comps = ((v.comprovantes || []) as any[]).filter(c => c.ativo)
          .sort((x, y) => String(x.criado_em).localeCompare(String(y.criado_em)))
        const nTipo: Record<string, number> = {}
        for (const c of comps) {
          const n = (nTipo[c.tipo] = (nTipo[c.tipo] || 0) + 1)
          const base = c.tipo === 'bilhete' ? 'bilhete' : 'comprovante_diarias'
          jobs.push({ url: c.arquivo_url, filename: `${base}_${slug}${n > 1 ? '_' + n : ''}.${extFromUrl(c.arquivo_url)}`,
            rotulo: c.tipo === 'bilhete' ? `Bilhete${n > 1 ? ' ' + n : ''}` : 'Comprovante de pagamento das diárias', viajante: v.nome || '—' })
        }
      }

      // Devoluções confirmadas (viagem não realizada ou retorno antecipado): comprovante e documento da UNESCO/agência
      const devs = ((proto.devolucoes || []) as any[]).filter(d => d.status === 'confirmado')
        .sort((x, y) => String(x.criado_em).localeCompare(String(y.criado_em)))
      for (const d of devs) {
        const nome = nomes[d.viajante_id] || '—'
        const slug = slugNome(nome)
        const comp = d.componente === 'diaria' ? 'diarias' : 'passagem'
        if (d.comprovante_url) {
          jobs.push({ url: d.comprovante_url, filename: `devolucao_${comp}_${slug}.${extFromUrl(d.comprovante_url)}`,
            rotulo: 'Comprovante de devolução das diárias', viajante: nome })
        }
        if (d.documento_url) {
          jobs.push({ url: d.documento_url, filename: `${d.numero || 'devolucao'}_${comp}_${slug}.${extFromUrl(d.documento_url)}`,
            rotulo: `Documento da UNESCO/agência (${d.componente === 'diaria' ? 'diárias' : 'passagem'})`, viajante: nome })
        }
      }

      const { attachments, linhasLink, semLink } = await montarAnexos(supabase, jobs)
      if (jobs.length && !attachments.length && !linhasLink.length) {
        throw new Error('Nenhum documento de prestação de contas pôde ser anexado nem ter link gerado. O e-mail não foi enviado.')
      }

      const linhaDev = (d: any, e: (t: unknown) => string) => {
        const nome = e(nomes[d.viajante_id] || '—')
        if (d.componente === 'diaria') {
          return `  • ${e(d.numero)} — ${nome} — diárias: devolvido ${fmtBRL(d.valor_informado_brl)} em ${fmtData(d.dt_devolucao)}; creditado ${fmtBRL(d.valor_creditado_brl)}`
        }
        const res = d.forma === 'credito_companhia' ? `crédito com a companhia aérea ${fmtBRL(d.credito_companhia_brl)}`
          : d.forma === 'reembolso_dinheiro' ? `reembolso em dinheiro ${fmtBRL(d.valor_creditado_brl)}`
          : FORMA_DEV[d.forma] || 'sem reembolso'
        return `  • ${e(d.numero)} — ${nome} — passagem de ${fmtBRL(d.valor_previsto_brl)}: ${res}; custo de cancelamento ${fmtBRL(d.custo_cancelamento_brl)}`
      }
      const rotDesfecho: Record<string, string> = { nao_realizada: 'viagem não realizada', parcial: 'retorno antecipado' }
      // Passagem ainda sem resultado: o reembolso fica a cargo da UNESCO/agência e não segura o protocolo
      // (migração 20261228_viagem_encerrar_sem_passagem); o e-mail lista para a UNESCO saber o que falta informar.
      const passPend = ((proto.devolucoes || []) as any[])
        .filter(d => d.componente === 'passagem' && d.status === 'aguardando_unesco')
        .sort((x, y) => String(x.criado_em).localeCompare(String(y.criado_em)))
      const linhaPass = (d: any, e: (t: unknown) => string) =>
        `  • ${e(d.numero)} — ${e(nomes[d.viajante_id] || '—')} — passagem de ${fmtBRL(d.valor_previsto_brl)}`

      const montar = (e: (t: unknown) => string) => `Prezados,

${naoRealizado
  ? `Informamos que o Protocolo de Viagem ${e(num)} não foi realizado e foi encerrado na ${PLATAFORMA}, com as devoluções ${passPend.length ? 'das diárias ' : ''}confirmadas.`
  : `Informamos que o Protocolo de Viagem ${e(num)} foi concluído e encerrado com sucesso na ${PLATAFORMA}.`}

PROTOCOLO : ${e(num)}
DESTINO   : ${e(dest)}
PERÍODO   : ${saida} a ${ret}
${naoRealizado ? 'SITUAÇÃO  : Viagem não realizada\n' : ''}
Beneficiários:
${beneficiarios.map(b => `  • ${e(b.nome)} (${e(b.funcao)})${b.desfecho ? ` — ${rotDesfecho[b.desfecho] || e(b.desfecho)}` : ''}`).join('\n') || '  —'}
${devs.length ? `\nDevoluções:\n${devs.map(d => linhaDev(d, e)).join('\n')}\n` : ''}${passPend.length ? `\nPassagens não utilizadas — reembolso a cargo da UNESCO/agência:\n${passPend.map(d => linhaPass(d, e)).join('\n')}\nSolicitamos, por gentileza, que nos informem o resultado (reembolso, crédito com a companhia aérea ou custo de cancelamento) para o registro no controle financeiro do Programa.\n` : ''}
${
  attachments.length > 0
    ? `Seguem em anexo os documentos de prestação de contas (${attachments.length} arquivo(s)${devs.length ? ', inclusive os comprovantes das devoluções' : ''}).`
    : jobs.length ? 'Os documentos de prestação de contas estão disponíveis pelos links abaixo.' : 'Não há documentos de prestação de contas cadastrados para este protocolo.'
}
${rodapeAnexos(linhasLink, semLink, e)}

Atenciosamente,
Equipe de Gestão
${PROGRAMA}
UNESCO / SEMA-AC
fundobrasilonuacre@gmail.com`

      const assunto = naoRealizado
        ? `Protocolo ${num} — Viagem não realizada: encerramento e devoluções`
        : `Protocolo ${num} — Conclusão e Prestação de Contas`
      const titulo = naoRealizado
        ? `Protocolo ${num} — viagem não realizada`
        : `Protocolo ${num} — conclusão e prestação de contas`
      await enviarUnesco(supabase, assunto, titulo, 'Viagens e diárias · Conclusão', montar(semEsc), montar(escH), attachments)
      enviado = true

      // Registrar data de envio no protocolo
      await supabase
        .from('viagem_protocolos')
        .update({ notificado_unesco_conclusao_em: new Date().toISOString() })
        .eq('id', protocolo_id)

      // Log para aparecer na timeline
      const logInsert: Record<string, unknown> = {
        protocolo_id,
        evento: 'conclusao_unesco',
        total_enviados: 1,
      }
      if (enviado_por) logInsert.enviado_por = enviado_por
      await supabase.from('viagem_notif_log').insert(logInsert)

      return new Response(
        JSON.stringify({ ok: true, anexos: attachments.length, links: linhasLink.length, ignorados: semLink.length }),
        { headers: { ...cors, 'Content-Type': 'application/json' } }
      )
    } finally {
      // Sucesso: mantém o intervalo mínimo antes de outro envio. Falha: solta a trava.
      await supabase.rpc('fn_viagem_conclusao_liberar', {
        p_protocolo_id: protocolo_id, p_segundos: enviado ? INTERVALO_REENVIO_S : 0,
      })
    }
  } catch (e: any) {
    return new Response(
      JSON.stringify({ ok: false, error: e.message }),
      { status: e instanceof Recusa ? e.status : 400, headers: { ...CORS, 'Content-Type': 'application/json' } }
    )
  }
})
