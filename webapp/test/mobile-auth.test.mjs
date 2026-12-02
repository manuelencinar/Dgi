import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolvePlan, bearerToken } from '../lib/mobile-auth.js'

test('resolvePlan — premium vigente, caducado, free y sin fila', () => {
  const now = new Date('2026-12-02T12:00:00Z')
  assert.equal(resolvePlan({ plan: 'premium', premium_until: '2027-01-01' }, now), 'premium')
  assert.equal(resolvePlan({ plan: 'premium', premium_until: null }, now), 'premium')          // sin caducidad
  assert.equal(resolvePlan({ plan: 'premium', premium_until: '2026-11-30' }, now), 'free')     // caducado
  assert.equal(resolvePlan({ plan: 'free' }, now), 'free')
  assert.equal(resolvePlan(null, now), 'free')
  assert.equal(resolvePlan({}, now), 'free')
})

test('bearerToken — extrae el token o null', () => {
  const req = h => ({ headers: { get: k => (k === 'authorization' ? h : null) } })
  assert.equal(bearerToken(req('Bearer abc.def')), 'abc.def')
  assert.equal(bearerToken(req('bearer  xyz ')), 'xyz')
  assert.equal(bearerToken(req('Basic zzz')), null)
  assert.equal(bearerToken(req('')), null)
  assert.equal(bearerToken(req(null)), null)
})
