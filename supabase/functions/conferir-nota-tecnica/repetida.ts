// Regra "nota exclusiva deste produto" — decide, sem banco, se a nota já valeu em outra entrega.
// Testes: node tests/nota-tecnica/repetida.js
//
// · Entrega DEVOLVIDA do MESMO produto não conta: a nota anexada nela não aprovou nada, e a entrega nova do
//   produto costuma vir com a mesma nota (caso 4500572185 P3, 10/12/2026: nota corrigida recusada na 2ª entrega).
// · Exceção: a versão da nota que a conferência da coordenação devolveu não serve para outra entrega. Versão =
//   mesmo arquivo (SHA-256) ou mesmo código CRC do SEI; corrigida e assinada de novo no SEI, o CRC muda e ela passa.
// · Todo o resto conta: outro produto, ou entrega do mesmo produto aprovada, em conferência ou em avaliação.

export type ConferenciaAnterior = {
  entrega_id: string; origem: string; aprovada: boolean; caminho: string | null
  sha256: string | null; codigo_crc: string | null
  entrega: { produto_id: string; situacao: string; numero_entrega: number | null } | null
}
export type Repetida =
  | { tipo: 'usada'; entrega_id: string; mesmoProduto: boolean; numeroEntrega: number | null }
  | { tipo: 'devolvida'; entrega_id: string; numeroEntrega: number | null }
  | null

export const caminhoDaNota = (url: string | null | undefined): string | null => {
  const m = String(url || '').match(/\/(?:entregas-docs|tdrs-arquivos)\/(.+)$/)
  return m ? decodeURIComponent(m[1].split('?')[0]) : null
}

// `outras` = conferências de OUTRAS entregas com o mesmo arquivo ou o mesmo documento SEI (não retiradas)
// `devolvidas` = notas que sustentavam a aprovação que a conferência da coordenação devolveu
export function notaRepetida(
  outras: ConferenciaAnterior[],
  devolvidas: { entrega_id: string; caminho: string | null }[],
  nota: { produtoId: string; sha: string; crc: string | null },
): Repetida {
  const validas = outras.filter(c => c.aprovada || c.origem === 'calibracao')
  const livre = (c: ConferenciaAnterior) =>
    !!c.entrega && c.entrega.produto_id === nota.produtoId && c.entrega.situacao === 'devolvida'

  const usada = validas.find(c => !livre(c))
  if (usada) {
    return { tipo: 'usada', entrega_id: usada.entrega_id, numeroEntrega: usada.entrega?.numero_entrega ?? null,
      mesmoProduto: usada.entrega?.produto_id === nota.produtoId }
  }
  const dev = validas.find(c =>
    devolvidas.some(d => d.entrega_id === c.entrega_id && !!d.caminho && d.caminho === c.caminho)
    && (c.sha256 === nota.sha || (!!nota.crc && c.codigo_crc === nota.crc)))
  return dev ? { tipo: 'devolvida', entrega_id: dev.entrega_id, numeroEntrega: dev.entrega?.numero_entrega ?? null } : null
}
