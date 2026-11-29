// ════════════════════════════════════════════════════════════════════════════
// Impressão digital e sinais de um arquivo entregue — CÓPIA de js/impressao-texto.js (gerada).
// Mudou lá ⇒ gere de novo esta cópia e rode node tests/produtos-aderencia/impressao.js.
// ════════════════════════════════════════════════════════════════════════════
// deno-lint-ignore-file no-explicit-any
export const K = 128, JANELA = 5, MAX_PALAVRAS = 40000   // primeiras 40 mil palavras (limite de processamento do servidor)

export function normalizar(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\d+/g, '0').replace(/[^a-z0]+/g, ' ').trim()
}
export function fmix(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16
  return h >>> 0
}
export function fnv(s) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}
const SEMENTES = []
for (let k = 0; k < K; k++) SEMENTES.push(fmix(Math.imul(k + 1, 0x9e3779b9) >>> 0))

// null quando o texto é curto demais para comparar (menos de 20 palavras)
export function minhash(texto) {
  const w = normalizar(texto).split(' ').filter(Boolean).slice(0, MAX_PALAVRAS)
  if (w.length < 20) return null
  const min = new Array(K).fill(0xffffffff)
  for (let i = 0; i + JANELA <= w.length; i++) {
    const h = fnv(w.slice(i, i + JANELA).join(' '))
    for (let k = 0; k < K; k++) {
      const v = fmix((h ^ SEMENTES[k]) >>> 0)
      if (v < min[k]) min[k] = v
    }
  }
  return min.map(v => v | 0)
}
export function similaridade(a, b) {
  if (!a || !b || a.length !== K || b.length !== K) return null
  let n = 0
  for (let k = 0; k < K; k++) if (a[k] === b[k]) n++
  return Math.round(n / K * 1000) / 1000
}

export async function sha256Hex(bytes) {
  const d = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// Assinatura digital no PDF (dicionário /Sig com /ByteRange) — lê só os bytes, sem abrir o PDF
export function temAssinaturaDigital(bytes) {
  const max = Math.min(bytes.length, 40 * 1024 * 1024)
  let s = ''
  // o dicionário de assinatura costuma estar no fim do arquivo (atualização incremental); lê fim e começo
  const fim = bytes.subarray(Math.max(0, max - 2 * 1024 * 1024), max)
  const ini = bytes.subarray(0, Math.min(max, 2 * 1024 * 1024))
  for (const parte of [fim, ini]) {
    for (let i = 0; i < parte.length; i += 8192) s += String.fromCharCode.apply(null, Array.from(parte.subarray(i, i + 8192)))
    if (/\/ByteRange\s*\[/.test(s) && /\/(Type\s*\/Sig|SubFilter\s*\/(adbe|ETSI))/.test(s)) return true
    s = ''
  }
  return false
}
const RE_ASSIN = /(assinad[oa] (digital|eletronica)mente|assinatura (digital|eletronica)|documento assinado|gov\.?br|icp.?brasil|codigo verificador|assinado por|signed by|digitally signed)/
export function temTextoAssinatura(texto) { return RE_ASSIN.test(normalizar2(texto)) }
// normalização leve (mantém pontos) para expressões como gov.br
export function normalizar2(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ')
}

const ROMANOS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15 }
// Números de produto citados no texto (só o começo do documento: capa e sumário)
export function produtosCitados(texto, maxCar) {
  const t = normalizar2(String(texto || '').slice(0, maxCar || 6000))
  const n = {}
  const re = /\bproduto\s*(?:n[o.º°]*\s*)?(\d{1,2}|[ivx]{1,4})\b/g
  let m
  while ((m = re.exec(t))) {
    const v = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : ROMANOS[m[1]]
    if (v && v <= 60) n[v] = (n[v] || 0) + 1
  }
  return n
}

// Protocolo de e-mail ou recibo de envio no lugar do produto
export function pareceProtocolo(texto, paginas) {
  if ((paginas || 0) > 3) return false
  const t = normalizar2(texto)
  let pontos = 0
  if (/\b(de|from)\s*:/.test(t) && /\b(para|to)\s*:/.test(t)) pontos += 2
  if (/\b(assunto|subject)\s*:/.test(t)) pontos += 1
  if (/\b(enviad[ao]|sent)\s*(em|:)/.test(t)) pontos += 1
  if (/(protocolo de (envio|recebimento)|recibo eletronico|comprovante de (envio|protocolo)|e-?mail enviado)/.test(t)) pontos += 2
  if (/@[a-z0-9-]+\.[a-z]/.test(t)) pontos += 1
  return pontos >= 3
}

// Palavras do título que aparecem no texto (proporção)
export function proporcaoTitulo(titulo, texto) {
  const pal = normalizar(titulo).split(' ').filter(p => p.length >= 5)
  if (!pal.length) return null
  const t = ' ' + normalizar(String(texto || '').slice(0, 20000)) + ' '
  const ach = pal.filter(p => t.includes(' ' + p + ' ') || t.includes(' ' + p.slice(0, -1)))
  return Math.round(ach.length / pal.length * 100) / 100
}
