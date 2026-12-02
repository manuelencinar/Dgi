import { createClient } from '@supabase/supabase-js'
import { enrichPositions, calcSummary, calcFiscal } from '@/lib/portfolio'
import { resolveDestWHT } from '@/lib/fiscal-es'
import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const svc = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const COLS = 'ticker, current_price, updated_at, dps, payout_fcf, payout_eps, debt_ebitda, interest_coverage, fcf_cagr5, div_cagr5, sector, industry, country'

// Cartera del usuario (RLS por su token): posiciones enriquecidas + resumen. Reutiliza las MISMAS
// funciones puras que la web (enrichPositions/calcSummary/calcFiscal) → las cifras cuadran.
export async function GET(request) {
  try {
    const { user, db } = await authFromRequest(request)
    if (!user || !db) return json({ error: 'Inicia sesión para ver tu cartera' }, { status: 401 })

    const [{ data: positions, error }, { data: settings }] = await Promise.all([
      db.from('positions').select('*').eq('user_id', user.id),
      db.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
    ])
    if (error) throw error
    if (!positions?.length) return json({ empty: true, positions: [], summary: null })

    const stockTickers = [...new Set(positions.filter(p => (p.asset_type || 'stock') === 'stock').map(p => p.ticker))]
    const fundTickers = [...new Set(positions.filter(p => (p.asset_type || 'stock') !== 'stock').map(p => p.ticker))]
    const all = [...stockTickers, ...fundTickers]
    const sb = svc()
    const cutoff = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10)

    const [{ data: funds }, { data: fundsData }, { data: prices }] = await Promise.all([
      stockTickers.length ? sb.from('company_fundamentals').select(COLS).in('ticker', stockTickers) : { data: [] },
      fundTickers.length ? sb.from('funds').select('*').in('ticker', fundTickers) : { data: [] },
      sb.from('daily_prices').select('ticker, close_price, date').in('ticker', all).gte('date', cutoff).order('date', { ascending: false }),
    ])
    const fundMap = Object.fromEntries((funds || []).map(f => [f.ticker, f]))
    const fundsMap = Object.fromEntries((fundsData || []).map(f => [f.ticker, f]))

    // Precio más reciente de daily_prices si es igual de nuevo o más que el del scrape.
    const latest = {}
    for (const p of prices || []) if (!latest[p.ticker]) latest[p.ticker] = p
    for (const t of Object.keys(latest)) {
      const dp = latest[t]
      for (const map of [fundMap, fundsMap]) {
        const row = map[t]
        if (row && String(dp.date) >= String(row.updated_at || '').slice(0, 10)) map[t] = { ...row, current_price: Number(dp.close_price) }
      }
    }

    const enriched = enrichPositions(positions, fundMap, fundsMap)
    const summary = calcSummary(enriched)
    const destWHT = resolveDestWHT(settings)
    const wht = settings?.wht_overrides && typeof settings.wht_overrides === 'object' ? settings.wht_overrides : null
    const netAnnual = (calcFiscal(enriched, wht, destWHT) || []).reduce((s, r) => s + (r.net || 0), 0)
    const total = summary.totalValueEUR || 1

    const items = enriched
      .map(p => ({
        ticker: p.ticker, name: p.name, isFund: !!p.isFund, currency: p.currency,
        shares: Number(p.shares), avgCost: Number(p.avg_cost), price: p.currentPrice ?? null,
        valueEUR: p.valueEUR ?? null, gainEUR: p.gainEUR ?? null, gainPct: p.gainPct ?? null,
        weightPct: p.valueEUR != null ? (p.valueEUR / total) * 100 : null,
        yieldOnCost: p.yieldOnCost ?? null, currentYield: p.currentYield ?? null,
        annualIncomeEUR: p.annualIncomeEUR ?? null, sector: p.sector ?? null,
      }))
      .sort((a, b) => (b.valueEUR ?? 0) - (a.valueEUR ?? 0))

    return json({
      empty: false, positions: items,
      summary: { ...summary, netAnnualIncomeEUR: netAnnual, count: items.length },
    })
  } catch (e) {
    return json({ error: 'No se pudo cargar la cartera' }, { status: 500 })
  }
}
