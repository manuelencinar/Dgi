import { getMarketQuotes } from '@/lib/market-quotes'
import { getAndComputeAllScores } from '@/lib/market-scores'
import { getEffectiveMarkets } from '@/lib/markets-overrides'
import { memoAsync } from '@/lib/memo'
import { json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

// Lista de mercados con cotización, variación, Score DGI y yield real. Contenido gratuito
// en la web (el nº de oportunidades se muestra sin revelar cuáles) → igual aquí.
async function build() {
  const [quotesRes, scoresRes, marketsRes] = await Promise.allSettled([
    getMarketQuotes(), getAndComputeAllScores(), getEffectiveMarkets(),
  ])
  const quotes = quotesRes.status === 'fulfilled' ? quotesRes.value.quotes : {}
  const ts     = quotesRes.status === 'fulfilled' ? quotesRes.value.ts : 0
  const scores = scoresRes.status === 'fulfilled' ? scoresRes.value : {}
  const markets = marketsRes.status === 'fulfilled' ? marketsRes.value : []
  const items = markets.map(m => {
    const q = quotes[m.symbol], d = scores[m.symbol]
    return {
      symbol: m.symbol, name: m.name, country: m.country, flag: m.flag, region: m.region,
      price: q?.price ?? null, changePct: q?.pct ?? null, state: q?.state ?? null, currency: q?.cur ?? null,
      score: d?.score ?? null, avgYield: d?.avgYield ?? null, opportunities: d?.opportunityCount ?? null,
    }
  })
  return { items, quotesAt: ts || null, count: items.length }
}

export async function GET() {
  try {
    const data = await memoAsync('mobile:markets', 60 * 1000, build)
    return json(data, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
  } catch (e) {
    return json({ error: 'No se pudieron cargar los mercados' }, { status: 500 })
  }
}
