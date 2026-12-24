import { DICT } from '@/data/dict'
import { MARKETS } from '@/lib/markets'
import { getIndexConstituents } from '@/lib/index-constituents'

const DAY = 24 * 3600 * 1000
// Las cuentas se descargan una vez por trimestre: hasta 120 días sin tocar es lo normal
const OUTDATED_DAYS = 120

// Campos críticos (proxies escalares de revenue/fcf/net income/total debt)
const CRITICAL = [
  { key: 'current_price',  label: 'Precio' },
  { key: 'dps',            label: 'DPS' },
  { key: 'revenue_cagr5',  label: 'Ingresos' },
  { key: 'fcf_per_share',  label: 'FCF' },
  { key: 'eps_trailing',   label: 'Bº neto' },
  { key: 'net_debt',       label: 'Deuda' },
]

// Campos críticos que faltan, IGNORANDO el DPS cuando la empresa no reparte
// dividendo (pays_dividend === false): para esas empresas no tener DPS es
// correcto, no un dato incompleto.
function missingCriticalFields(f) {
  return CRITICAL.filter(c => {
    if (f[c.key] != null) return false
    if (c.key === 'dps' && f.pays_dividend === false) return false
    return true
  }).map(c => c.label)
}

// Estado de dividendo de una empresa (para el dashboard de datos):
//   'falta_dps'     → paga dividendo pero falta el importe (incompleto real)
//   'no_reparte'    → no reparte dividendo (correcto, no es un error)
//   'por_verificar' → el script aún no la ha procesado
//   'ok'            → reparte y tenemos el DPS
export function dividendStatus(f) {
  if (!f) return null
  if (f.pays_dividend === false) return 'no_reparte'
  if (f.pays_dividend == null)   return 'por_verificar'
  if (f.dps == null || Number(f.dps) === 0) return 'falta_dps'
  return 'ok'
}

// ── Auth users (service role) ──────────────────────────────────────────────

export async function listAllAuthUsers(sc) {
  const all = []
  try {
    for (let page = 1; page <= 10; page++) {
      const { data, error } = await sc.auth.admin.listUsers({ page, perPage: 1000 })
      if (error || !data?.users?.length) break
      all.push(...data.users)
      if (data.users.length < 1000) break
    }
  } catch {}
  return all
}

// ── Fundamentals coverage ──────────────────────────────────────────────────

export async function getFundamentalsLite(sc) {
  // PostgREST limita a 1000 filas por petición → paginar con .range()
  const all = []
  const PAGE = 1000
  try {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await sc
        .from('company_fundamentals')
        .select('ticker, current_price, dps, revenue_cagr5, fcf_per_share, eps_trailing, net_debt, pays_dividend, no_dividend_confirmed_at, updated_at')
        .range(from, from + PAGE - 1)
      if (error || !data?.length) break
      all.push(...data)
      if (data.length < PAGE) break
    }
  } catch {}
  return all
}

export function computeDataStats(fundamentals) {
  const fundByTicker = Object.fromEntries(fundamentals.map(f => [f.ticker, f]))
  const dictTickers  = DICT.map(d => d[1])

  const missing = dictTickers.filter(t => !fundByTicker[t])
  const now = Date.now()

  const outdated = fundamentals.filter(f => f.updated_at && (now - new Date(f.updated_at).getTime()) > OUTDATED_DAYS * DAY)
  // Incompletos REALES: les falta algún dato crítico. No cuentan las empresas
  // que no reparten dividendo y solo "les falta" el DPS (eso es correcto).
  const incomplete = fundamentals.filter(f => missingCriticalFields(f).length > 0)
  const noDividend  = fundamentals.filter(f => f.pays_dividend === false)
  const unverified  = fundamentals.filter(f => f.pays_dividend == null)

  return {
    totalFundamentals: fundamentals.length,
    missingCount:      missing.length,
    outdatedCount:     outdated.length,
    incompleteCount:   incomplete.length,
    noDividendCount:   noDividend.length,
    unverifiedCount:   unverified.length,
  }
}

export function getMissingCompanies(fundamentals) {
  const have = new Set(fundamentals.map(f => f.ticker))
  return DICT
    .filter(d => !have.has(d[1]))
    .map(d => ({ ticker: d[1], name: d[0], country: d[2], sector: d[4] }))
    .sort((a, b) => (a.sector || '').localeCompare(b.sector || ''))
}

export function getIncompleteCompanies(fundamentals) {
  const dictByTicker = Object.fromEntries(DICT.map(d => [d[1], d]))
  return fundamentals
    .map(f => {
      const missingFields = missingCriticalFields(f)
      if (!missingFields.length) return null
      const d = dictByTicker[f.ticker]
      return { ticker: f.ticker, name: d?.[0] ?? f.ticker, missingFields, updated_at: f.updated_at }
    })
    .filter(Boolean)
}

export function getOutdatedCompanies(fundamentals) {
  const dictByTicker = Object.fromEntries(DICT.map(d => [d[1], d]))
  const now = Date.now()
  return fundamentals
    .filter(f => f.updated_at && (now - new Date(f.updated_at).getTime()) > OUTDATED_DAYS * DAY)
    .map(f => ({ ticker: f.ticker, name: dictByTicker[f.ticker]?.[0] ?? f.ticker, updated_at: f.updated_at }))
    .sort((a, b) => new Date(a.updated_at) - new Date(b.updated_at))
}

// ── User metrics ───────────────────────────────────────────────────────────

export async function getUserMetrics(sc) {
  const users = await listAllAuthUsers(sc)
  const now = Date.now()

  let premiumMonthly = 0, premiumAnnual = 0, premiumTotal = 0
  try {
    const { data: settings } = await sc.from('user_settings').select('user_id, plan, premium_until')
    const active = (settings || []).filter(s => {
      if (s.plan !== 'premium') return false
      if (s.premium_until && new Date(s.premium_until) < new Date()) return false
      return true
    })
    premiumTotal = active.length
    // Sin distinción fiable mensual/anual → estimar todo mensual salvo marca
    premiumMonthly = active.length
  } catch {}

  const total      = users.length
  const new7d      = users.filter(u => u.created_at && (now - new Date(u.created_at).getTime()) <= 7 * DAY).length
  const new30d     = users.filter(u => u.created_at && (now - new Date(u.created_at).getTime()) <= 30 * DAY).length
  const active30d  = users.filter(u => u.last_sign_in_at && (now - new Date(u.last_sign_in_at).getTime()) <= 30 * DAY).length
  const conversion = total > 0 ? premiumTotal / total * 100 : 0
  const mrr        = premiumMonthly * 9.99 + (premiumAnnual * 59.90 / 12)

  // Registros por semana, últimos 3 meses
  const weeks = {}
  users.forEach(u => {
    if (!u.created_at) return
    const d = new Date(u.created_at)
    if (now - d.getTime() > 92 * DAY) return
    const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7))
    const key = monday.toISOString().slice(0, 10)
    weeks[key] = (weeks[key] || 0) + 1
  })
  const weekly = Object.entries(weeks).sort().map(([week, count]) => ({ week: week.slice(5), count }))

  return { total, new7d, new30d, active30d, premiumTotal, conversion, mrr, weekly, users }
}

// ── Retención y cancelaciones ───────────────────────────────────────────────

const REASON_LABELS = {
  precio: 'Precio alto', no_uso: 'Poco uso', faltan_funciones: 'Faltan funciones',
  otra_herramienta: 'Otra herramienta', gasto_temporal: 'Gasto temporal',
  ya_conseguido: 'Ya conseguido', otro: 'Otro', no_especificado: 'Sin especificar',
}
const MONTHLY_PRICE = 9.99

export async function getRetentionMetrics(sc) {
  let cancels = [], settings = []
  try {
    const { data } = await sc.from('cancellations').select('user_id, reason, retention_offer_shown, retention_offer_accepted, created_at')
    cancels = data || []
  } catch {}
  try {
    const { data } = await sc.from('user_settings').select('user_id, plan, premium_until, subscription_paused, retention_discount_used')
    settings = data || []
  } catch {}

  const now = Date.now()
  const cancelsLastMonth = cancels.filter(c => c.created_at && (now - new Date(c.created_at).getTime()) <= 30 * DAY).length

  // Motivos más frecuentes
  const reasonMap = {}
  cancels.forEach(c => {
    const label = REASON_LABELS[c.reason] || c.reason || 'Sin especificar'
    reasonMap[label] = (reasonMap[label] || 0) + 1
  })
  const reasons = Object.entries(reasonMap).map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count)

  // Ofertas aceptadas (desde user_settings: estado real)
  const pausedNow    = settings.filter(s => s.subscription_paused).length
  const discountUsed = settings.filter(s => s.retention_discount_used).length

  // Ofertas mostradas (de cancellations) vs aceptadas → tasa de éxito por tipo
  const shownPause    = cancels.filter(c => c.retention_offer_shown === 'pausa').length
  const shownDiscount = cancels.filter(c => c.retention_offer_shown === 'descuento').length
  const pauseSuccess    = (shownPause + pausedNow)    > 0 ? pausedNow    / (shownPause + pausedNow) * 100 : null
  const discountSuccess = (shownDiscount + discountUsed) > 0 ? discountUsed / (shownDiscount + discountUsed) * 100 : null

  // MRR recuperado estimado: descuentos activos (mitad de precio) + pausas (valor retenido)
  const mrrRecovered = discountUsed * (MONTHLY_PRICE / 2) + pausedNow * MONTHLY_PRICE

  // Tasa de recuperación a 30 días: cancelaciones de hace >30 días cuyo usuario vuelve a ser premium
  const settingsByUser = Object.fromEntries(settings.map(s => [s.user_id, s]))
  const oldCancels = cancels.filter(c => c.created_at && (now - new Date(c.created_at).getTime()) > 30 * DAY)
  const recovered = oldCancels.filter(c => {
    const s = settingsByUser[c.user_id]
    return s?.plan === 'premium' && (!s.premium_until || new Date(s.premium_until) >= new Date())
  }).length
  const recoveryRate = oldCancels.length ? recovered / oldCancels.length * 100 : null

  return {
    totalCancellations: cancels.length,
    cancelsLastMonth,
    reasons,
    pausedNow,
    discountUsed,
    pauseSuccess,
    discountSuccess,
    mrrRecovered,
    recoveryRate,
    recoveredCount: recovered,
    oldCancelsCount: oldCancels.length,
  }
}

// ── Onboarding ───────────────────────────────────────────────────────────────

export async function getOnboardingStats(sc) {
  let logs = []
  try {
    const { data } = await sc.from('admin_logs')
      .select('event_type, details, created_at')
      .in('event_type', ['onboarding_completed', 'onboarding_skipped'])
    logs = data || []
  } catch {}

  const completed = logs.filter(l => l.event_type === 'onboarding_completed').length
  const skipped   = logs.filter(l => l.event_type === 'onboarding_skipped').length
  const total     = completed + skipped
  const completionRate = total > 0 ? completed / total * 100 : null

  // Paso donde más se abandona (de los saltados)
  const stepCounts = {}
  logs.filter(l => l.event_type === 'onboarding_skipped').forEach(l => {
    let step = null
    try { step = (typeof l.details === 'string' ? JSON.parse(l.details) : l.details)?.step } catch {}
    const key = step == null ? '?' : String(step)
    stepCounts[key] = (stepCounts[key] || 0) + 1
  })
  let topAbandonStep = null, topCount = 0
  for (const [k, v] of Object.entries(stepCounts)) if (v > topCount) { topCount = v; topAbandonStep = k }

  return { completed, skipped, total, completionRate, topAbandonStep, topAbandonCount: topCount }
}

// ── Index coverage ─────────────────────────────────────────────────────────

export function getIndexCoverage(fundamentals) {
  const fundData = Object.fromEntries(fundamentals.map(f => [f.ticker, f]))
  const isComplete = f => f && CRITICAL.every(c => f[c.key] != null)

  return MARKETS.map(m => {
    const companies = getIndexConstituents(m.symbol)
    const total = companies.length
    let complete = 0, missing = 0
    const missingList = []
    let latest = null
    companies.forEach(c => {
      const f = fundData[c.ticker]
      if (!f) { missing++; missingList.push(c); return }
      if (isComplete(f)) complete++
      if (f.updated_at && (!latest || new Date(f.updated_at) > new Date(latest))) latest = f.updated_at
    })
    const coverage = total > 0 ? complete / total * 100 : 0
    return {
      symbol: m.symbol, name: m.name, country: m.country, flag: m.flag, region: m.region,
      total, complete, missing, coverage, latest, missingList,
    }
  })
}
