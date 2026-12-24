import { expectedCloseDate } from '@/lib/market-days'

// Salud de los datos: una única vara de medir para el panel de Sistema y para el aviso diario por email.
// `evaluateHealth` es pura; `loadHealth` hace las lecturas.

export const BENCHMARKS = ['^GSPC', '^STOXX', 'URTH', '^NDX', '^FTSE', '^GDAXI', '^N225']

// Los mismos umbrales que scripts/update_prices.py
const MIN_COVERAGE = 90
const GOOD_COVERAGE = 97

const DAY = 86400000
const dayOf = v => v ? String(v).slice(0, 10) : null

// Días hábiles entre el último dato y el último cierre que ya debería existir.
export function businessDaysBehind(date, now = new Date()) {
  if (!date) return null
  const end = new Date(`${expectedCloseDate(now)}T00:00:00Z`)
  let n = 0
  for (const d = new Date(`${dayOf(date)}T00:00:00Z`); d < end;) {
    d.setUTCDate(d.getUTCDate() + 1)
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++
    if (n > 400) break
  }
  return n
}

const grade = (v, warn, stale) => v == null || v >= stale ? 'stale' : v >= warn ? 'warn' : 'ok'
const RANK = { ok: 0, warn: 1, stale: 2 }
const worse = (a, b) => RANK[a] >= RANK[b] ? a : b

export function evaluateHealth(raw, now = new Date()) {
  const age = d => d ? Math.max(0, Math.floor((now - new Date(`${dayOf(d)}T00:00:00Z`)) / DAY)) : null
  const item = (key, label, date, status, note = null) => ({ key, label, date: dayOf(date), age: age(date), status, note })
  // Los festivos dejan 1-3 días hábiles sin cierre: eso es "con retraso", no una avería.
  const market = (key, label, date) => item(key, label, date, grade(businessDaysBehind(date, now), 2, 5))

  const prices = market('daily_prices', 'Precios diarios', raw.pricesDate)
  const cov = raw.pricesRun?.details?.coverage
  if (cov != null) {
    prices.status = worse(prices.status, cov < MIN_COVERAGE ? 'stale' : cov < GOOD_COVERAGE ? 'warn' : 'ok')
    prices.note = `cobertura ${cov}%`
  }

  const run = raw.fundamentalsRun
  const fundamentals = item('fundamentals', 'Fundamentales', run?.created_at, grade(age(run?.created_at), 3, 5))
  if (run?.status === 'error') {
    fundamentals.status = worse(fundamentals.status, 'warn')
    fundamentals.note = 'el último run falló'
  } else if (run?.details?.pending > 0) fundamentals.note = `${run.details.pending} pendientes`

  const snap = raw.scoresRun
  const scores = item('scores', 'Notas y valoración', snap?.created_at, grade(age(snap?.created_at), 2, 4))
  if (snap?.status === 'error') {
    scores.status = 'stale'
    scores.note = 'el último cálculo falló'
  }

  const sources = [
    prices,
    market('exchange_rates', 'Tipos de cambio', raw.fxDate),
    fundamentals,
    item('market', 'Repaso semanal de cotización', raw.marketRun?.created_at, grade(age(raw.marketRun?.created_at), 9, 16)),
    item('funds', 'ETFs y fondos', raw.fundsRun?.created_at, grade(age(raw.fundsRun?.created_at), 9, 16)),
    scores,
  ]
  const benchmarks = BENCHMARKS.map(t => ({ ...market(t, t, raw.benchmarks?.[t]), ticker: t }))
  const worst = [...sources, ...benchmarks].reduce((w, s) => worse(w, s.status), 'ok')
  return { sources, benchmarks, worst }
}

// Avisar cuando aparece un problema nuevo, y recordarlo cada 3 días mientras siga.
export function shouldNotify(redKeys, prev, now = new Date()) {
  if (!redKeys.length) return false
  const before = new Set(prev?.red || [])
  if (redKeys.some(k => !before.has(k))) return true
  return !prev?.notified_at || now - new Date(prev.notified_at) >= 3 * DAY - 3600000
}

export async function loadHealth(client, now = new Date()) {
  const maxDate = async (table, ticker) => {
    let q = client.from(table).select('date').order('date', { ascending: false }).limit(1)
    if (ticker) q = q.eq('ticker', ticker)
    return (await q.maybeSingle()).data?.date ?? null
  }
  const lastLog = async type => (await client.from('admin_logs').select('created_at, status, details')
    .eq('event_type', type).order('created_at', { ascending: false }).limit(1).maybeSingle()).data ?? null

  const [pricesDate, fxDate, pricesRun, fundamentalsRun, marketRun, fundsRun, scoresRun, ...bench] = await Promise.all([
    maxDate('daily_prices'), maxDate('exchange_rates'),
    ...['prices_update', 'yfinance_run', 'market_update', 'funds_update', 'scores_snapshot'].map(lastLog),
    ...BENCHMARKS.map(t => maxDate('daily_prices', t)),
  ])
  return evaluateHealth({
    pricesDate, fxDate, pricesRun, fundamentalsRun, marketRun, fundsRun, scoresRun,
    benchmarks: Object.fromEntries(BENCHMARKS.map((t, i) => [t, bench[i]])),
  }, now)
}
