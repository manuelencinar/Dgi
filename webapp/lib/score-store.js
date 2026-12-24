// Nota, valoración, foso y confianza de todas las empresas, calculadas una vez por el snapshot
// (/api/cron/snapshot-scores) con `scoreCompany` y guardadas en un JSON privado. Los listados leen de
// aquí en vez de recalcular: traer los estados financieros de 2.000 empresas en cada visita no es viable.
// SOLO server (service_role).
import { createClient } from '@supabase/supabase-js'
import { memoAsync } from '@/lib/memo'
import { isMoatEroding } from '@/lib/dgi-score'
import { dataConfidence } from '@/lib/data-confidence'

export const SCORES_BUCKET = 'derived'
export const SCORES_PATH = 'scores/latest.json'

// Resultado de `scoreCompany` → lo que necesitan los listados.
export function snapshotEntry({ detail, moat, dcf, score }, now = new Date()) {
  const valued = !!dcf?.available && dcf.intrinsicValue != null
  const conf = dataConfidence(detail, { coverage: score?.coverage ?? null, valued }, now)
  return {
    total: score?.total ?? null,
    prepenalty: score?.prepenalty ?? null,
    sectorType: score?.sectorType ?? null,
    categories: Object.fromEntries((score?.categories || []).map(c => [c.key, c.score ?? null])),
    intrinsic: valued ? dcf.intrinsicValue : null,
    moat: moat?.width ?? 'none',
    ero: isMoatEroding(detail, score?.sectorType),
    conf: conf.level,
    reasons: conf.reasons,
    period: conf.period,
  }
}

// { ticker: entrada }. Vacío si aún no hay snapshot: las notas salen con guion, la página no se rompe.
export async function getScores() {
  try {
    return await memoAsync('scores:latest', 10 * 60 * 1000, async () => {
      const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
      const { data, error } = await sb.storage.from(SCORES_BUCKET).download(SCORES_PATH)
      if (error) throw error
      return JSON.parse(await data.text()).scores
    })
  } catch (e) {
    console.error('scores:', e?.message)
    return {}
  }
}

// Fila de company_fundamentals con el valor intrínseco del snapshot (el de la columna sale de otro cálculo).
export function withScore(f, scores) {
  const s = scores?.[f.ticker] ?? null
  return { ...f, intrinsic_value: s?.intrinsic ?? null, _score: s }
}
