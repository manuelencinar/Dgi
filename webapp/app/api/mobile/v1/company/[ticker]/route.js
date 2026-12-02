import { createClient } from '@supabase/supabase-js'
import { primaryOf } from '@/lib/listings'
import { findDictEntry } from '@/lib/dict'
import { getCompanyQuote } from '@/lib/company-quote'
import { getProfile } from '@/data/profiles'
import { sectorInfo, SUPERSECTORS } from '@/lib/supersectors'
import { dividendTierInfo } from '@/lib/helpers'
import { dividendSafety } from '@/lib/dividend-safety'
import { detectSectorType } from '@/lib/dgi-score'
import { getCompanyDetail, computeMoat, computeValuation, computeDGIScore, computeBadges } from '@/lib/company-detail'
import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const svc = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// Ficha de empresa para la app. Gratis: cabecera, precio, yield, rango 52 s, racha y dividendo.
// Premium (o Rey del dividendo, racha ≥ 50, que es gratis como en la web): Score DGI con sus 4
// dimensiones, valoración (valor intrínseco / margen de seguridad), foso y seguridad del dividendo.
// Los datos premium NO se envían al usuario free (no basta con ocultarlos en la app).
export async function GET(request, { params }) {
  try {
    const { ticker } = await params
    let t = decodeURIComponent(ticker)
    const primary = primaryOf(t)
    if (primary !== t) t = primary

    const entry = await findDictEntry(t)
    if (!entry) return json({ error: 'Empresa no encontrada' }, { status: 404 })
    const [name, , country, currency, , , type] = entry

    const { isPremium: planPremium, user, db } = await authFromRequest(request)
    const [detail, quote, dailyRow] = await Promise.all([
      getCompanyDetail(t),
      getCompanyQuote(t).catch(() => null),
      svc().from('daily_prices').select('close_price, date').eq('ticker', t).order('date', { ascending: false }).limit(1).maybeSingle().then(r => r.data).catch(() => null),
    ])
    if (!detail) return json({ error: 'Sin datos de esta empresa todavía' }, { status: 404 })

    const streak = detail.div_streak ?? 0
    const isKingFree = streak >= 50
    const isPremium = planPremium || isKingFree

    const price = quote?.price ?? (dailyRow ? Number(dailyRow.close_price) : null) ?? detail.current_price ?? null
    if (price != null) detail.current_price = price
    const dps = detail.dps ?? null
    const yld = price > 0 && dps != null ? dps / price : null
    const low52 = detail.week52_low != null ? (price != null ? Math.min(detail.week52_low, price) : detail.week52_low) : null
    const high52 = detail.week52_high != null ? (price != null ? Math.max(detail.week52_high, price) : detail.week52_high) : null
    const sinfo = sectorInfo(detail.sector ?? null)
    const tier = dividendTierInfo(streak)

    const out = {
      ticker: t, name, country, currency, type,
      sector: detail.sector ? sinfo.es : null,
      superSector: detail.sector ? (SUPERSECTORS[sinfo.sup]?.label ?? null) : null,
      industry: detail.industry ?? null,
      price, change: quote?.change ?? null, changePct: quote?.pct ?? null,
      yield: yld, dps, low52, high52,
      streak, tier: tier ? { id: tier.id, name: tier.name, emoji: tier.emoji, color: tier.color } : null,
      cagr5: detail.div_cagr5 ?? null,
      pays: detail.pays_dividend ?? null,
      nextExDate: detail.next_ex_date ?? null, nextPayDate: detail.next_pay_date ?? null,
      nextEarnings: detail.next_earnings_date ?? null,
      description: getProfile(t) ?? null,
      divHistory: (detail.divHistory || []).filter(h => h.dps != null).slice(-12).map(h => ({ year: h.year, dps: h.dps, growth: h.growth ?? null, partial: !!h.isPartial })),
      plan: planPremium ? 'premium' : 'free', locked: !isPremium, kingFree: isKingFree && !planPremium,
      inWatchlist: false, position: null,
    }

    // Estado del usuario con esta empresa (RLS: solo lo suyo)
    if (user && db) {
      const [w, p] = await Promise.all([
        db.from('watchlist').select('id').eq('user_id', user.id).eq('ticker', t).maybeSingle().then(r => r.data).catch(() => null),
        db.from('positions').select('shares, avg_cost').eq('user_id', user.id).eq('ticker', t).maybeSingle().then(r => r.data).catch(() => null),
      ])
      out.inWatchlist = !!w
      out.position = p ? { shares: Number(p.shares), avgCost: Number(p.avg_cost) } : null
    }

    if (isPremium) {
      const cagr = detail.div_cagr5 != null ? detail.div_cagr5 / 100 : null
      const paysDividend = detail.pays_dividend ?? null
      const moat = computeMoat(detail, streak)
      const dcf = computeValuation(detail, moat?.width ?? 'none', type, currency)
      const score = computeDGIScore(detail, streak, cagr, dcf, type, paysDividend, null, null, null)
      const safety = (paysDividend) ? dividendSafety(detail, detectSectorType(type, detail.sector, detail.industry)) : null
      const badges = computeBadges(detail, streak, cagr, moat, price)
      out.score = score?.hasData ? {
        total: score.total,
        categories: score.categories.map(c => ({ key: c.key, name: c.name, score: c.score })),
        penalties: (score.penalties || []).map(p => p.reason || p.label || p.name).filter(Boolean),
        bonuses: (score.bonuses || []).map(b => b.reason || b.label || b.name).filter(Boolean),
      } : null
      out.valuation = dcf?.available ? {
        intrinsic: dcf.intrinsicValue ?? null,
        marginOfSafety: dcf.mos ?? null,
        method: dcf.methodLabel ?? null,
      } : null
      out.moat = moat?.width ?? null
      out.safety = safety?.available ? { score: safety.score, grade: safety.grade, color: safety.color } : null
      out.badges = (badges || []).map(b => (typeof b === 'string' ? b : b.label || b.text || b.name)).filter(Boolean).slice(0, 8)
    }

    return json(out)
  } catch (e) {
    return json({ error: 'No se pudo cargar la ficha' }, { status: 500 })
  }
}
