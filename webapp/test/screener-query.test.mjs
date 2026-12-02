import { test } from 'node:test'
import assert from 'node:assert/strict'
import { INIT_FILTERS, FILTER_GROUPS, applyFilters, sanitizeFilters, sortCompanies, activeFilterLabels, SORTS, MODE_DEFAULT } from '../lib/screener-query.js'

const co = (o) => ({ n: 'X', t: 'X', c: 'US', cont: 'América', cur: 'USD', s: 'Tech', sc: 7, y: 3, streak: 12, cagr: 6, payout: 50, safety: 80,
  roic: 18, opm: 25, rev: 6, moat: 'wide', debt: 1.5, icov: 6, mos: 10, pe: 18, ev: 11, mcap: 50000, pays: true, bonus: 0, ...o })

test('filtros por defecto no excluyen a nadie', () => {
  const list = [co({ t: 'A', n: 'Alfa' }), co({ t: 'B', n: 'Beta', y: null, sc: null })]
  assert.equal(applyFilters(list, INIT_FILTERS).length, 2)
})

test('búsqueda por nombre o ticker', () => {
  const list = [co({ t: 'KO', n: 'Coca-Cola' }), co({ t: 'PEP', n: 'PepsiCo' })]
  assert.deepEqual(applyFilters(list, INIT_FILTERS, 'pep').map(c => c.t), ['PEP'])
  assert.deepEqual(applyFilters(list, INIT_FILTERS, 'cola').map(c => c.t), ['KO'])
})

test('filtros numéricos y de dividendo (excluye las que no pagan)', () => {
  const list = [co({ t: 'A', y: 4 }), co({ t: 'B', y: 1 }), co({ t: 'C', y: null, pays: false })]
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, yield: 3 }).map(c => c.t), ['A'])
  // con un filtro de dividendo activo, las que no reparten quedan fuera aunque el filtro no las mencione
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, streak: 5 }).map(c => c.t), ['A', 'B'])
})

test('filtros de valoración: PER, MoS y capitalización', () => {
  const list = [co({ t: 'A', pe: 12, mos: 25, mcap: 1000 }), co({ t: 'B', pe: 30, mos: -5, mcap: 150000 }), co({ t: 'C', pe: -4, mos: null, mcap: null })]
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, pe: 20 }).map(c => c.t), ['A'])
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, mos: 20 }).map(c => c.t), ['A'])
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, cap: 'blue' }).map(c => c.t), ['B'])
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, cap: 'small' }).map(c => c.t), ['A'])
})

test('empresas mejorando según el tipo', () => {
  const list = [co({ t: 'A', bonus: 0.4, bRoic: 0.3 }), co({ t: 'B', bonus: 0.2, bFcf: 0.2 }), co({ t: 'C' })]
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, improving: true }).map(c => c.t), ['A', 'B'])
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, improving: true, improvingType: 'roic' }).map(c => c.t), ['A'])
  assert.deepEqual(applyFilters(list, { ...INIT_FILTERS, improving: true, improvingType: 'fcf' }).map(c => c.t), ['B'])
})

test('sanitizeFilters — solo claves conocidas y tipos correctos', () => {
  const f = sanitizeFilters({ yield: '4', streak: 'abc', rule1010: 'yes', hack: 1, zona: 'Europa', score: 7, sector: 5 })
  assert.equal(f.yield, 4)
  assert.equal(f.streak, 0)            // no numérico → defecto
  assert.equal(f.rule1010, false)      // solo true booleano
  assert.equal(f.hack, undefined)
  assert.equal(f.zona, 'Europa')
  assert.equal(f.score, 7)
  assert.equal(f.sector, 'all')        // tipo erróneo → defecto
  assert.deepEqual(sanitizeFilters(null), INIT_FILTERS)
})

test('sortCompanies — nota, baratas (no fiables al fondo) y dividendo', () => {
  const list = [co({ t: 'A', sc: 6, mos: 30, mosUnreliable: true, dq: 5 }), co({ t: 'B', sc: 8, mos: 10, dq: 7 }), co({ t: 'C', sc: 7, mos: 20, dq: 9 })]
  assert.deepEqual(sortCompanies(list, 'score').map(c => c.t), ['B', 'C', 'A'])
  assert.deepEqual(sortCompanies(list, 'cheap').map(c => c.t), ['C', 'B', 'A'])
  assert.deepEqual(sortCompanies(list, 'dividend').map(c => c.t), ['C', 'B', 'A'])
})

test('esquema: cada filtro tiene valor por defecto y la opción por defecto existe', () => {
  for (const g of FILTER_GROUPS) for (const f of g.filters) {
    assert.ok(f.key in INIT_FILTERS, `${f.key} sin valor por defecto`)
    if (f.type === 'chips') assert.ok(f.options.some(o => o.v === INIT_FILTERS[f.key]), `${f.key}: la opción por defecto no está en la lista`)
  }
})

test('modos y orden por defecto coherentes; etiquetas de filtros activos', () => {
  assert.ok(SORTS.calidad.some(s => s.k === MODE_DEFAULT.calidad))
  assert.ok(SORTS.renta.some(s => s.k === MODE_DEFAULT.renta))
  assert.deepEqual(activeFilterLabels({ ...INIT_FILTERS, yield: 3, mos: 0, rule1010: true }).map(c => c.k), ['yield', 'rule1010', 'mos'])
})
