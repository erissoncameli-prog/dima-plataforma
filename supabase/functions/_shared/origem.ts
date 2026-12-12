// Origem de um pedido sem login (achado C21 da auditoria de 08/12/2026), para limitar pedidos por origem
// sem guardar o IP: o banco recebe só o resumo HMAC-SHA-256 do endereço (fn_acesso_origem_registrar).
//
// Qual cabeçalho vale:
//   • cf-connecting-ip — a Cloudflare, na frente do Supabase, grava aqui o IP de quem conectou; o cliente não o forja.
//   • x-forwarded-for  — o cliente PODE mandar o seu; o Supabase guarda o valor enviado e acrescenta o IP real no fim
//     ("forjado, IP real"). Só é usado se o cf-connecting-ip faltar, e a linha fica marcada fonte='xff' (o Auditor avisa).
// IPv6: conta o prefixo /64 (um só aparelho recebe um /64 inteiro e trocaria de endereço a cada pedido).
// Resumo com chave secreta (HMAC): SHA-256 puro de um IPv4 se desfaz em segundos testando os 4 bilhões de endereços.
//
// ipDoPedido: o mesmo cabeçalho, com o IP inteiro, para o registro das assinaturas (assinar-remanejamento,
// patrimonio-termo, conferir-nota-tecnica).
//
// Sem dependência de Deno: o teste roda no Node (tests/conta-acesso-origem/conferir.js).

export type FonteOrigem = 'cf' | 'xff' | 'nenhuma'

// IPv4 com 4 números de 0 a 255
function ipv4 (s: string): string | null {
  const m = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return null
  const n = m.slice(1).map(Number)
  if (n.some(x => x > 255)) return null
  return n.join('.')
}

// IPv6 → os 4 primeiros grupos (o /64), por extenso e em minúsculas; IPv4 dentro do IPv6 (::ffff:1.2.3.4) → IPv4
function ipv6Prefixo (s: string): string | null {
  const t = s.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '')
  if (!/^[0-9a-f:.]+$/.test(t) || !t.includes(':')) return null
  const v4 = t.match(/^(?:::|(?:0{1,4}:){5})ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (v4) return ipv4(v4[1])
  if (t.includes('.')) return null
  const partes = t.split('::')
  if (partes.length > 2) return null
  const esq = partes[0] ? partes[0].split(':') : []
  const dir = partes.length === 2 && partes[1] ? partes[1].split(':') : []
  const falta = 8 - esq.length - dir.length
  if (partes.length === 1 ? falta !== 0 : falta < 1) return null
  const grupos = [...esq, ...Array(partes.length === 2 ? falta : 0).fill('0'), ...dir]
  if (grupos.length !== 8 || grupos.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null
  return grupos.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':') + '::/64'
}

// Endereço normalizado (IPv4 ou prefixo /64), ou null se não for um IP
export function normalizarIp (bruto: string | null | undefined): string | null {
  const s = String(bruto ?? '').trim()
  if (!s || s.length > 64) return null
  return ipv4(s) ?? ipv6Prefixo(s)
}

// Lê o IP do pedido: cf-connecting-ip primeiro; sem ele, o 1º do x-forwarded-for (forjável)
export function origemDoPedido (h: { get (n: string): string | null }): { ip: string | null, fonte: FonteOrigem } {
  const cf = normalizarIp(h.get('cf-connecting-ip'))
  if (cf) return { ip: cf, fonte: 'cf' }
  const xff = normalizarIp((h.get('x-forwarded-for') || '').split(',')[0])
  if (xff) return { ip: xff, fonte: 'xff' }
  return { ip: null, fonte: 'nenhuma' }
}

// IPv6 completo (sem prefixo), em minúsculas, sem colchetes nem zona; IPv4 dentro do IPv6 → IPv4. null se não for IPv6
function ipv6Completo (s: string): string | null {
  const t = s.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '')
  if (!ipv6Prefixo(t)) return null
  const v4 = t.match(/^(?:::|(?:0{1,4}:){5})ffff:(\d+\.\d+\.\d+\.\d+)$/)
  return v4 ? ipv4(v4[1]) : t
}

// Endereço completo validado (IPv4 ou IPv6 inteiro, sem cortar no /64), ou null se não for um IP
export function ipCompleto (bruto: string | null | undefined): string | null {
  const s = String(bruto ?? '').trim()
  if (!s || s.length > 64) return null
  return ipv4(s) ?? ipv6Completo(s)
}

// IP de quem assinou/aprovou (dado de prova da assinatura, gravado em p_ip): endereço COMPLETO — o /64 de
// origemDoPedido serve para limite, não para registro. cf-connecting-ip primeiro (o cliente não o forja); sem ele,
// o 1º do x-forwarded-for, como antes (forjável: o Supabase guarda em 1º o valor que o cliente mandou).
export function ipDoPedido (h: { get (n: string): string | null }): string | null {
  return ipCompleto(h.get('cf-connecting-ip')) ?? ipCompleto((h.get('x-forwarded-for') || '').split(',')[0])
}

// HMAC-SHA-256 em hexadecimal (64 caracteres), com chave que só o servidor tem
export async function resumoOrigem (ip: string, segredo: string): Promise<string> {
  const enc = new TextEncoder()
  const chave = await crypto.subtle.importKey('raw', enc.encode('dima-origem-pedido:' + segredo),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', chave, enc.encode(ip))
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('')
}
