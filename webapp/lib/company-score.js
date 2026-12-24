// ÚNICO sitio donde se calculan el Score DGI y la valoración de una empresa. La ficha, la app, el
// comparador, el PDF, la cartera y el snapshot que alimenta los listados pasan por aquí: misma
// empresa y mismo precio → misma nota en todas partes.
import { computeMoat, computeValuation, computeDGIScore } from '@/lib/company-detail'
import { isCreditRiskFinancial } from '@/lib/dgi-score'
import { computeBankMetrics, effectiveBankMetrics } from '@/lib/bank-metrics'
import { computeInsurerMetrics, effectiveInsurerMetrics } from '@/lib/insurer-metrics'
import { buildReitMetrics } from '@/lib/reit-metrics'
import { buildQuarterlyModel, fromHistoryRows } from '@/lib/quarterly'

const EQUITY_ROWS = ['Patrimonio Neto', 'Total Stockholder Equity', 'Stockholders Equity', 'Common Stock Equity']

function latestEquity(balance) {
  for (const k of EQUITY_ROWS) {
    const v = balance?.data?.[k]?.find(x => x != null && !isNaN(x))
    if (v != null) return Number(v)
  }
  return null
}

// Divisas con inflación tan alta que las cifras nominales (crecimiento, DCF) no son comparables.
const HIGH_INFLATION = new Set(['TRY', 'ARS'])

// Precio / valor contable derivado del balance cuando no viene informado.
export function priceToBook(f) {
  if (f.price_to_book != null) return f.price_to_book
  const equity = latestEquity(f.balance_sheet_annual)
  return equity > 0 && f.market_cap_m != null ? f.market_cap_m * 1e6 / equity : null
}

// Crecimiento interanual reciente de los ingresos (TTM si hay historia; si no, último trimestre).
export function recentRevenueYoY(quarterlyRows) {
  const m = buildQuarterlyModel(fromHistoryRows(quarterlyRows))
  return m.ttm?.revenueYoY ?? m.latest?.revenueYoY ?? null
}

// f: fila completa de company_fundamentals. manual: { bank, insurer, reit } (filas editadas a mano).
export function scoreCompany(f, { type = 'general', currency = 'USD', manual = {}, quarterly = [] } = {}) {
  const y = new Date().getFullYear()
  const divHistory = (Array.isArray(f.div_history) ? [...f.div_history] : [])
    .sort((a, b) => a.year - b.year).map(h => ({ ...h, isPartial: h.year === y }))
  const detail = { ...f, divHistory, price_to_book: priceToBook(f) }
  const recent = recentRevenueYoY(quarterly)
  if (recent != null) detail._recentRevYoY = recent

  if (HIGH_INFLATION.has(currency)) detail._highInflation = true

  const streak = detail.div_streak ?? 0
  const cagr = detail.div_cagr5 != null ? detail.div_cagr5 / 100 : null
  const bank = isCreditRiskFinancial(type, f.sector, f.industry) ? effectiveBankMetrics(computeBankMetrics(detail), manual.bank || []) : null
  const insurer = type === 'aseguradora' ? effectiveInsurerMetrics(computeInsurerMetrics(detail), manual.insurer || []) : null
  const reit = type === 'reit' || f.sector === 'Real Estate' ? buildReitMetrics(detail, manual.reit || null) : null

  const moat = computeMoat(detail, streak)
  let dcf = computeValuation(detail, moat?.width ?? 'none', type, currency)
  if (dcf?.available && detail._highInflation) {
    dcf = { ...dcf, available: false, intrinsicValue: null, mos: null, unavailableReason: 'La inflación del país distorsiona las cuentas: no se puede proyectar un valor intrínseco fiable.' }
  }
  const score = computeDGIScore(detail, streak, cagr, dcf, type, detail.pays_dividend ?? null, bank, insurer, reit)
  return { detail, streak, cagr, moat, dcf, score, bank, insurer, reit }
}
