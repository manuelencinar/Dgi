import { getEffectiveDict } from '@/lib/dict'
import { buildScreenerCompanies, selectFreeSample } from '@/lib/screener-companies'
import { resolveDestWHT } from '@/lib/fiscal-es'
import { dividendTier } from '@/lib/helpers'
import { sectorInfo } from '@/lib/supersectors'
import { buyZoneReason, netYieldOf } from '@/lib/screener'
import {
  FILTER_GROUPS, INIT_FILTERS, MODES, SORTS, MODE_DEFAULT, ALL_SORT_KEYS,
  applyFilters, sanitizeFilters, sortCompanies, activeFilterLabels, projectCompany,
} from '@/lib/screener-query'
import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

const sectorEs = s => sectorInfo(s)?.es || s
const num = (v, d = null) => { const n = Number(v); return v != null && v !== '' && isFinite(n) ? n : d }

// Screener de la app: MISMOS filtros, modos de ranking y ordenaciones que la web (lib/screener-query.js).
// Filtra, ordena y pagina EN EL SERVIDOR (la app no recibe las ~2.100 empresas).
// Gating como en la web: todos los filtros para todos; el usuario free solo ve la muestra de 50, premium todo.
//
//   ?mode=calidad|renta  &sort=score|profit|cheap|dividend|renta|netyield|payback
//   &q=texto  &f={json parcial de filtros}  &limit=30&offset=0  &schema=1 (incluye el esquema de filtros)
export async function GET(request) {
  try {
    const { user, plan, isPremium, db } = await authFromRequest(request)
    const sp = new URL(request.url).searchParams

    let destWHT = 19, whtOverrides = null
    if (user && db) {
      const { data } = await db.from('user_settings').select('*').eq('user_id', user.id).maybeSingle()
      destWHT = resolveDestWHT(data)
      whtOverrides = data?.wht_overrides && typeof data.wht_overrides === 'object' ? data.wht_overrides : null
    }

    const dict = await getEffectiveDict()
    const all = await buildScreenerCompanies(destWHT, dict)
    const pool = isPremium ? all : selectFreeSample(all)

    let rawFilters = null
    try { rawFilters = sp.get('f') ? JSON.parse(sp.get('f')) : null } catch {}
    const filters = sanitizeFilters(rawFilters)
    const mode = sp.get('mode') === 'renta' ? 'renta' : 'calidad'
    const sortKey = ALL_SORT_KEYS.includes(sp.get('sort')) ? sp.get('sort') : MODE_DEFAULT[mode]

    const filtered = applyFilters(pool, filters, sp.get('q') || '')
    const sorted = sortCompanies(filtered, sortKey, destWHT, whtOverrides)
    const buyZoneCount = filtered.reduce((n, c) => n + (buyZoneReason(c) ? 1 : 0), 0)

    const limit = Math.min(100, Math.max(1, num(sp.get('limit'), 30)))
    const offset = Math.max(0, num(sp.get('offset'), 0))
    const items = sorted.slice(offset, offset + limit).map(c => {
      const proj = projectCompany(c, destWHT, whtOverrides)
      return {
        t: c.t, n: c.n, c: c.c, s: c.s, cur: c.cur, px: c.px,
        y: c.y, sc: c.sc, mos: c.mosUnreliable ? null : c.mos, streak: c.streak,
        tier: dividendTier(c.streak), moat: c.moat, pays: c.pays,
        cagr: c.cagrWarn ? null : c.cagr, payout: c.payout, safety: c.safety,
        roic: c.roicNA ? null : (c.roicWarn ? null : c.roic), roe: c.roicNA ? c.roe : null,
        debt: c.debt, pe: c.pe, dq: c.dq, r1010: !!c.r1010, ero: !!c.ero,
        buy: buyZoneReason(c) || null,
        ny: netYieldOf(c, destWHT, whtOverrides) ?? null,
        proj: proj ? { y1: proj.y1, cum10: proj.cum10, payback: proj.payback ?? null } : null,
      }
    })

    const body = {
      items, total: sorted.length, offset, limit, poolSize: pool.length,
      plan, isSample: !isPremium, universe: all.length, buyZoneCount,
      mode, sort: sortKey,
      active: activeFilterLabels(filters).map(a => (a.k === 'sector' ? { ...a, label: sectorEs(filters.sector) } : a)),
    }
    if (sp.get('schema') === '1') {
      const sectors = [...new Set(pool.map(c => c.s))].filter(Boolean).sort()
      body.schema = {
        groups: FILTER_GROUPS.map(g => ({
          ...g,
          filters: g.filters.map(f => f.key === 'sector'
            ? { ...f, options: [{ v: 'all', l: 'Todos los sectores' }, ...sectors.map(s => ({ v: s, l: sectorEs(s) }))] }
            : f),
        })),
        init: INIT_FILTERS, modes: MODES, sorts: SORTS, modeDefault: MODE_DEFAULT,
      }
    }
    return json(body)
  } catch (e) {
    return json({ error: 'No se pudo cargar el screener' }, { status: 500 })
  }
}
