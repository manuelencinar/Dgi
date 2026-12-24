import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scoreCompany } from '../lib/company-score.js'
import { isMoatEroding, MIN_COVERAGE } from '../lib/dgi-score.js'
import { dataConfidence } from '../lib/data-confidence.js'
import { snapshotEntry, withScore } from '../lib/score-store.js'

const NOW = new Date('2026-12-24T10:00:00Z')
const CUENTAS = { columns: ['2025-12-31'], data: { 'Total Revenue': [1000] } }

test('erosión del foso: en banca, seguros y REIT solo cuentan los ingresos', () => {
  assert.equal(isMoatEroding({ roic_display: 1, revenue_cagr5: 3 }, 'bank'), false)
  assert.equal(isMoatEroding({ revenue_cagr5: -5 }, 'bank'), true)
  assert.equal(isMoatEroding({ revenue_cagr5: -5, roic_display: 20 }, 'general'), true)
})

test('sin datos suficientes no hay nota, en vez de una nota inflada', () => {
  const { score } = scoreCompany({ ticker: 'X', current_price: 10, dps: 0.4, div_streak: 30, div_cagr5: 8 })
  assert.equal(score.total, null)
  assert.ok(score.coverage < MIN_COVERAGE)
})

test('país de inflación alta: sin valor intrínseco', () => {
  const { dcf, detail } = scoreCompany({ ticker: 'X.IS', current_price: 10, dps: 1 }, { currency: 'TRY' })
  assert.equal(detail._highInflation, true)
  assert.ok(!dcf?.available)
})

test('confianza: alta con todo al día, baja sin cobertura o con cuentas viejas', () => {
  const f = { current_price: 100, week52_high: 110, week52_low: 80, income_statement_annual: CUENTAS }
  const ok = { coverage: 0.95, valued: true }
  assert.equal(dataConfidence(f, ok, NOW).level, 'alta')
  assert.equal(dataConfidence(f, { ...ok, coverage: 0.4 }, NOW).level, 'baja')
  assert.equal(dataConfidence(f, { ...ok, valued: false }, NOW).level, 'media')
  assert.equal(dataConfidence({ ...f, current_price: 400 }, ok, NOW).level, 'baja')
  assert.equal(dataConfidence({ ...f, income_statement_annual: { ...CUENTAS, columns: ['2024-03-31'] } }, ok, NOW).level, 'baja')
})

test('snapshot: guarda el valor intrínseco solo si la ficha lo da por bueno', () => {
  const base = { detail: { ticker: 'X' }, moat: { width: 'wide' }, score: { total: 7, coverage: 0.9, sectorType: 'general', categories: [{ key: 'quality', score: 8 }] } }
  assert.equal(snapshotEntry({ ...base, dcf: { available: true, intrinsicValue: 50 } }, NOW).intrinsic, 50)
  const e = snapshotEntry({ ...base, dcf: { available: false, intrinsicValue: 999 } }, NOW)
  assert.equal(e.intrinsic, null)
  assert.deepEqual([e.total, e.moat, e.categories.quality], [7, 'wide', 8])
})

test('withScore: el valor intrínseco de la columna nunca se cuela', () => {
  assert.equal(withScore({ ticker: 'X', intrinsic_value: 80 }, {}).intrinsic_value, null)
  assert.equal(withScore({ ticker: 'X', intrinsic_value: 80 }, { X: { intrinsic: 60 } }).intrinsic_value, 60)
})
