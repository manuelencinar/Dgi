import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getEffectiveDict } from '@/lib/dict'
import { isCronAuthorized } from '@/lib/cron-auth'
import { scoreCompany } from '@/lib/company-score'
import { SCORES_BUCKET, SCORES_PATH, snapshotEntry } from '@/lib/score-store'
import { clearMemo } from '@/lib/memo'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Calcula la nota y la valoración de todas las empresas y las deja en un JSON que leen los listados.
// Lo lanza trigger_alerts.py tras cada carga de datos (el cron de Vercel es el respaldo). Además guarda
// un punto semanal en score_history. Vive como API route porque las libs usan el alias @/.

const HISTORY_EVERY_DAYS = 7
const MIN_SCORED = 1000   // hoy ~2.000: por debajo, algo ha fallado y no se publica

async function readAll(query, size = 1000) {
  const all = []
  for (let from = 0; ; from += size) {
    const { data, error } = await query().range(from, from + size - 1)
    if (error) throw new Error(error.message)
    all.push(...data)
    if (data.length < size) return all
  }
}

const groupBy = rows => {
  const m = {}
  for (const r of rows) (m[r.ticker] ||= []).push(r)
  return m
}

async function snapshot(client, today) {
  // Las tablas manuales pueden no existir en un entorno nuevo: sin ellas se usa solo lo calculado.
  const manual = table => readAll(() => client.from(table).select('*').order('ticker')).catch(() => []).then(groupBy)
  const [dict, quarters, bank, insurer, reit] = await Promise.all([
    getEffectiveDict(),
    readAll(() => client.from('financial_history_quarterly').select('ticker, period, revenue')
      .order('ticker').order('period').order('source')).then(groupBy),
    manual('bank_metrics_manual'), manual('insurer_metrics_manual'), manual('reit_manual'),
  ])
  const dictOf = new Map(dict.map(d => [d[1], d]))

  const scores = {}, history = []
  let scanned = 0, failed = 0
  // Bloques pequeños: las filas traen los estados financieros completos.
  for (let from = 0; ; from += 100) {
    const { data, error } = await client.from('company_fundamentals').select('*').order('ticker').range(from, from + 99)
    if (error) throw new Error(error.message)
    scanned += data.length
    for (const f of data) {
      const t = f.ticker, d = dictOf.get(t)
      if (!d) continue                              // fuera del DICT (ETFs/fondos): no se puntúan
      try {
        const e = snapshotEntry(scoreCompany(f, {
          type: d[6] || 'general', currency: d[3] || 'USD', quarterly: quarters[t],
          manual: { bank: bank[t], insurer: insurer[t], reit: reit[t]?.[0] },
        }))
        scores[t] = e
        if (e.total != null) history.push({ ticker: t, date: today, score: e.total, prepenalty: e.prepenalty, sector_type: e.sectorType })
      } catch { failed++ }
    }
    if (data.length < 100) break
  }
  if (history.length < MIN_SCORED) throw new Error(`solo ${history.length} empresas con nota: no se publica`)

  await client.storage.createBucket(SCORES_BUCKET, { public: false })   // si ya existe devuelve error, sin lanzar
  const { error: upErr } = await client.storage.from(SCORES_BUCKET).upload(
    SCORES_PATH, JSON.stringify({ at: new Date().toISOString(), scores }),
    { contentType: 'application/json', upsert: true, cacheControl: '0' })
  if (upErr) throw new Error(upErr.message)
  clearMemo('scores:')
  clearMemo('screener:')

  const { data: last } = await client.from('score_history').select('date').order('date', { ascending: false }).limit(1).maybeSingle()
  const due = !last?.date || (new Date(today) - new Date(last.date)) / 86400000 >= HISTORY_EVERY_DAYS
  for (let i = 0; due && i < history.length; i += 500) {
    const { error } = await client.from('score_history').upsert(history.slice(i, i + 500), { onConflict: 'ticker,date' })
    if (error) throw new Error(error.message)
  }
  return { date: today, scanned, scored: history.length, failed, history: due }
}

export async function GET(request) {
  if (!isCronAuthorized(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const log = (description, details, status) => client.from('admin_logs').insert({ event_type: 'scores_snapshot', description, details, status })
  try {
    const res = await snapshot(client, new Date().toISOString().slice(0, 10))
    await log(`Notas de ${res.scored} empresas`, res, 'ok')
    return NextResponse.json(res)
  } catch (e) {
    await log('Cálculo de notas fallido', { error: e.message }, 'error')
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
