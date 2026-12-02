import { getEffectiveDict } from '@/lib/dict'
import { buildScreenerCompanies, selectFreeSample } from '@/lib/screener-companies'
import { resolveDestWHT } from '@/lib/fiscal-es'
import { dividendTier } from '@/lib/helpers'
import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

const SORTS = {
  sc:     (a, b) => (b.sc ?? -1) - (a.sc ?? -1),
  y:      (a, b) => (b.y ?? -1) - (a.y ?? -1),
  mos:    (a, b) => (b.mos ?? -1e9) - (a.mos ?? -1e9),
  streak: (a, b) => (b.streak ?? -1) - (a.streak ?? -1),
  safety: (a, b) => (b.safety ?? -1) - (a.safety ?? -1),
  name:   (a, b) => String(a.n).localeCompare(String(b.n), 'es'),
}

const num = (v, d = null) => { const n = Number(v); return v != null && v !== '' && isFinite(n) ? n : d }

// Lista paginada del screener. Filtra, ordena y pagina EN EL SERVIDOR (la app no recibe las
// ~2.100 empresas). Gating: usuario free → solo la muestra determinista de 50 (todos los datos),
// premium → todo el universo. Mismo modelo que la web.
export async function GET(request) {
  try {
    const { user, plan, isPremium, db } = await authFromRequest(request)
    const sp = new URL(request.url).searchParams

    let destWHT = 19
    if (user && db) {
      const { data } = await db.from('user_settings').select('*').eq('user_id', user.id).maybeSingle()
      destWHT = resolveDestWHT(data)
    }

    const dict = await getEffectiveDict()
    const all = await buildScreenerCompanies(destWHT, dict)
    const pool = isPremium ? all : selectFreeSample(all)

    const q = (sp.get('q') || '').trim().toLowerCase()
    const sector = sp.get('sector') || ''
    const tier = sp.get('tier') || ''
    const minYield = num(sp.get('minYield')), minScore = num(sp.get('minScore'))
    const buyZone = sp.get('mos') != null ? num(sp.get('mos')) : null   // margen de seguridad mínimo (%)

    let rows = pool.filter(c => {
      if (q && !(c.n.toLowerCase().includes(q) || c.t.toLowerCase().includes(q))) return false
      if (sector && c.s !== sector) return false
      if (tier && dividendTier(c.streak) !== tier) return false
      if (minYield != null && !(c.y != null && c.y >= minYield)) return false
      if (minScore != null && !(c.sc != null && c.sc >= minScore)) return false
      if (buyZone != null && !(c.mos != null && !c.mosUnreliable && c.mos >= buyZone)) return false
      return true
    })
    rows.sort(SORTS[sp.get('sort')] || SORTS.sc)

    const limit = Math.min(100, Math.max(1, num(sp.get('limit'), 30)))
    const offset = Math.max(0, num(sp.get('offset'), 0))
    const items = rows.slice(offset, offset + limit).map(c => ({
      t: c.t, n: c.n, c: c.c, s: c.s, cur: c.cur, px: c.px,
      y: c.y, sc: c.sc, mos: c.mosUnreliable ? null : c.mos, streak: c.streak,
      cagr: c.cagrWarn ? null : c.cagr, payout: c.payout, safety: c.safety,
      tier: dividendTier(c.streak), moat: c.moat, pays: c.pays,
    }))

    return json({
      items, total: rows.length, offset, limit,
      plan, isSample: !isPremium, universe: all.length,
      sectors: isPremium || true ? [...new Set(pool.map(c => c.s))].filter(Boolean).sort() : [],
    })
  } catch (e) {
    return json({ error: 'No se pudo cargar el screener' }, { status: 500 })
  }
}
