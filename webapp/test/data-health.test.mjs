import test from 'node:test'
import assert from 'node:assert/strict'
import { BENCHMARKS, businessDaysBehind, evaluateHealth, shouldNotify } from '../lib/data-health.js'
import { cronToken, isCronAuthorized } from '../lib/cron-auth.js'

const NOW = new Date('2026-12-24T07:00:00Z')   // jueves; el último cierre exigible es el del miércoles 23
const log = (d, x = {}) => ({ created_at: `${d}T05:00:00Z`, status: 'ok', details: {}, ...x })
const sano = (x = {}) => ({
  pricesDate: '2026-12-23', fxDate: '2026-12-23', scoresRun: log('2026-12-23'),
  pricesRun: log('2026-12-23', { details: { coverage: 98.2 } }), fundamentalsRun: log('2026-12-24'),
  marketRun: log('2026-12-19'), fundsRun: log('2026-12-20'),
  benchmarks: Object.fromEntries(BENCHMARKS.map(t => [t, '2026-12-23'])), ...x,
})
const src = (h, k) => h.sources.find(s => s.key === k)

test('días hábiles de retraso', () => {
  assert.equal(businessDaysBehind('2026-12-23', NOW), 0)
  assert.equal(businessDaysBehind('2026-12-18', NOW), 3)                               // viernes → miércoles
  assert.equal(businessDaysBehind('2026-12-18', new Date('2026-12-21T07:00:00Z')), 0)  // lunes por la mañana
  assert.equal(businessDaysBehind(null, NOW), null)
})

test('todo al día', () => assert.equal(evaluateHealth(sano(), NOW).worst, 'ok'))

test('cobertura baja es un fallo aunque la fecha sea de hoy', () => {
  const h = evaluateHealth(sano({ pricesRun: log('2026-12-23', { details: { coverage: 60 } }) }), NOW)
  assert.equal(src(h, 'daily_prices').status, 'stale')
  assert.match(src(h, 'daily_prices').note, /60%/)
})

test('un índice congelado se detecta aunque el resto vaya bien', () => {
  const s = sano()
  s.benchmarks['^GSPC'] = '2025-11-20'
  const h = evaluateHealth(s, NOW)
  assert.equal(h.worst, 'stale')
  assert.deepEqual(h.benchmarks.filter(b => b.status !== 'ok').map(b => b.ticker), ['^GSPC'])
})

test('GitHub parado: fundamentales y repaso semanal en rojo', () => {
  const h = evaluateHealth(sano({ fundamentalsRun: log('2026-12-10'), marketRun: null }), NOW)
  assert.equal(src(h, 'fundamentals').status, 'stale')
  assert.equal(src(h, 'market').status, 'stale')
})

test('un cálculo de notas fallido sale en rojo aunque sea de hoy', () => {
  const h = evaluateHealth(sano({ scoresRun: log('2026-12-24', { status: 'error' }) }), NOW)
  assert.equal(src(h, 'scores').status, 'stale')
})

test('avisa de lo nuevo y recuerda cada 3 días', () => {
  const prev = { red: ['daily_prices'], notified_at: '2026-12-23T07:00:00Z' }
  assert.equal(shouldNotify([], prev, NOW), false)
  assert.equal(shouldNotify(['daily_prices'], null, NOW), true)
  assert.equal(shouldNotify(['daily_prices'], prev, NOW), false)
  assert.equal(shouldNotify(['daily_prices', 'market'], prev, NOW), true)
  assert.equal(shouldNotify(['daily_prices'], { ...prev, notified_at: '2026-12-21T07:00:05Z' }, NOW), true)
})

test('autorización de los crons', () => {
  const env = { CRON_SECRET: 'abc', SUPABASE_SERVICE_ROLE_KEY: 'clave\n' }
  assert.equal(isCronAuthorized('Bearer abc', env), true)
  assert.equal(isCronAuthorized(`Bearer ${cronToken('clave')}`, env), true)
  assert.equal(isCronAuthorized('Bearer clave', env), false)
  assert.equal(isCronAuthorized(null, env), false)
  assert.equal(isCronAuthorized(`Bearer ${cronToken('')}`, { CRON_SECRET: 'abc' }), false)
})
