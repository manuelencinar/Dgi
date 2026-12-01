import test from 'node:test'
import assert from 'node:assert/strict'
import { memoAsync, clearMemo } from '../lib/memo.js'

test('memoAsync cachea dentro del TTL y recalcula al expirar', async () => {
  clearMemo()
  let n = 0
  const fn = async () => ++n
  assert.equal(await memoAsync('a', 1000, fn), 1)
  assert.equal(await memoAsync('a', 1000, fn), 1)
  await new Promise(r => setTimeout(r, 15))
  assert.equal(await memoAsync('a', 10, fn), 2)
})

test('memoAsync deduplica llamadas simultáneas', async () => {
  clearMemo()
  let n = 0
  const fn = async () => { n++; await new Promise(r => setTimeout(r, 20)); return 'ok' }
  const r = await Promise.all([memoAsync('b', 1000, fn), memoAsync('b', 1000, fn), memoAsync('b', 1000, fn)])
  assert.deepEqual(r, ['ok', 'ok', 'ok'])
  assert.equal(n, 1)
})

test('memoAsync sirve el valor viejo si el refresco falla', async () => {
  clearMemo()
  assert.equal(await memoAsync('c', 5, async () => 'viejo'), 'viejo')
  await new Promise(r => setTimeout(r, 15))
  assert.equal(await memoAsync('c', 5, async () => { throw new Error('boom') }), 'viejo')
})

test('memoAsync propaga el error si no hay valor previo', async () => {
  clearMemo()
  await assert.rejects(() => memoAsync('d', 5, async () => { throw new Error('boom') }), /boom/)
})
