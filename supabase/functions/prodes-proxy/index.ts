// prodes-proxy — consulta o desmatamento PRODES (TerraBrasilis/INPE) num retângulo.
// Auditoria de segurança 13/11/2026: exige usuário logado (o Mapa Interativo é da
// plataforma) e valida o bbox como 4 números dentro do Brasil, com área máxima —
// antes o valor ia cru para a URL do WFS (dava para acrescentar parâmetros) e
// qualquer pessoa usava a função como repasse para o servidor do INPE.
//
// 28/11/2026: a aba PRODES do CAR ficava sempre vazia. O endereço antigo
// (workspace `prodes-amazonia-nb`) responde 404, e a função devolvia uma coleção
// só, enquanto a tela lê `{ anual, historico }`. Agora consulta as duas camadas no
// WFS geral do TerraBrasilis (mesma consulta do SIGUC) e devolve as duas; uma que
// falhar volta vazia com `_erro`, sem derrubar a outra.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { usuarioLogado, statusDoErro } from '../_shared/autorizacao.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PRODES_WFS        = 'https://terrabrasilis.dpi.inpe.br/geoserver/wfs'
const PRODES_TYPE_ANUAL = 'prodes-amazon-nb:yearly_deforestation_biome'
const PRODES_TYPE_HIST  = 'prodes-amazon-nb:accumulated_deforestation_2007_biome'
const PRODES_MAX_FEAT   = 2000

async function wfs(typeName: string, bbox: number[]) {
  const [x0, y0, x1, y1] = bbox
  const params = new URLSearchParams({
    service: 'WFS', version: '1.1.0', request: 'GetFeature', typeName,
    outputFormat: 'application/json', srsName: 'CRS:84',
    BBOX: `${x0},${y0},${x1},${y1},CRS:84`, maxFeatures: String(PRODES_MAX_FEAT),
  })
  const r = await fetch(`${PRODES_WFS}?${params}`, {
    headers: { 'Accept': 'application/json', 'User-Agent': 'DIMA-Plataforma/1.0' },
    signal: AbortSignal.timeout(25000),
  })
  const texto = await r.text()
  if (texto.trimStart().startsWith('<')) {
    const m = texto.match(/<ows:ExceptionText[^>]*>([\s\S]*?)<\/ows:ExceptionText>/)
    throw new Error(m ? m[1].trim().slice(0, 200) : `TerraBrasilis respondeu HTTP ${r.status}`)
  }
  const json = JSON.parse(texto)
  if (!Array.isArray(json.features)) throw new Error('Resposta sem lista de feições')
  return json
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    await usuarioLogado(req, admin)

    const { bbox } = await req.json().catch(() => ({}))
    // bbox: [minLon, minLat, maxLon, maxLat] — números finitos, dentro do Brasil, até ~4° x 4°
    const ok = Array.isArray(bbox) && bbox.length === 4 && bbox.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))
      && bbox[0] < bbox[2] && bbox[1] < bbox[3]
      && bbox[0] >= -75 && bbox[2] <= -28 && bbox[1] >= -35 && bbox[3] <= 6
      && (bbox[2] - bbox[0]) <= 4 && (bbox[3] - bbox[1]) <= 4
    if (!ok) {
      return new Response(JSON.stringify({ error: 'bbox inválido' }), {
        status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    const [a, h] = await Promise.allSettled([wfs(PRODES_TYPE_ANUAL, bbox), wfs(PRODES_TYPE_HIST, bbox)])
    const anual     = a.status === 'fulfilled' ? a.value : { type: 'FeatureCollection', features: [], _erro: String(a.reason?.message || a.reason) }
    const historico = h.status === 'fulfilled' ? h.value : { type: 'FeatureCollection', features: [], _erro: String(h.reason?.message || h.reason) }
    if (a.status === 'rejected' && h.status === 'rejected') {
      return new Response(JSON.stringify({ error: 'TerraBrasilis indisponível: ' + anual._erro }), {
        status: 502, headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }

    return new Response(JSON.stringify({ anual, historico }), {
      headers: { ...CORS, 'Content-Type': 'application/json' }
    })

  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return new Response(JSON.stringify({ error: msg }), {
      status: statusDoErro(e, 500), headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }
})
