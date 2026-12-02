import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moneyUnit, fmtTick, fmtMoney, fmtPct, xTickInterval } from '../lib/chart-format.js'

test('moneyUnit — elige una unidad común por magnitud máxima', () => {
  assert.equal(moneyUnit([4.7e10, 1e9]).pill, 'mil M')
  assert.equal(moneyUnit([3.2e8, -9e7]).pill, 'M')
  assert.equal(moneyUnit([1.2e13]).div, 1e12)
  assert.equal(moneyUnit([4500]).pill, 'mil')
  assert.equal(moneyUnit([]).div, 1)
  assert.equal(moneyUnit([null, NaN, 12]).div, 1)
})

test('fmtTick — solo número escalado, sin sufijo (cabe en el eje)', () => {
  const u = moneyUnit([4.7e10])
  assert.equal(fmtTick(0, u), '0')
  assert.equal(fmtTick(2e10, u), '20')
  assert.equal(fmtTick(5e9, u), '5')
  assert.equal(fmtTick(2.5e9, u), '2,5')
  assert.equal(fmtTick(1.05e10, u), '10,5')   // no redondear 10,5 a 11
  assert.equal(fmtTick(1.4e10, u), '14')
  assert.equal(fmtTick(null, u), '')
})

test('fmtMoney — legible y no ambiguo (mil M, no "B")', () => {
  assert.equal(fmtMoney(4.71e10), '47,1 mil M')
  assert.equal(fmtMoney(1.3e8), '130 M')
  assert.equal(fmtMoney(-2.5e9), '-2,5 mil M')
  assert.equal(fmtMoney(1.2e12), '1,2 billones')
  assert.equal(fmtMoney(null), '—')
  assert.equal(fmtMoney(4.71e10, 'USD'), '47,1 mil M USD')
})

test('fmtPct', () => {
  assert.equal(fmtPct(7.4, 1, true), '+7,4%')
  assert.equal(fmtPct(-3.25, 1), '-3,3%')
  assert.equal(fmtPct(undefined), '—')
})

test('xTickInterval — en móvil se espacian las etiquetas', () => {
  assert.equal(xTickInterval(4, true), 0)
  assert.equal(xTickInterval(8, true), 1)
  assert.equal(xTickInterval(20, true), 3)
  assert.equal(xTickInterval(8, false), 0)
})
