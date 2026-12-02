import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decideUpdate } from '../lib/app-update.js'

const latest = { versionCode: 1010, versionName: '1.0.10', apkUrl: 'https://x/y.apk', notes: ['Nuevo screener', 'Arreglos'], sizeBytes: 31000000 }

test('hay actualización si la instalada es anterior', () => {
  const r = decideUpdate(latest, 1005)
  assert.equal(r.update.versionCode, 1010)
  assert.equal(r.update.versionName, '1.0.10')
  assert.deepEqual(r.update.notes, ['Nuevo screener', 'Arreglos'])
  assert.equal(r.force, false)
})

test('sin actualización si ya está al día o es más nueva', () => {
  assert.equal(decideUpdate(latest, 1010).update, null)
  assert.equal(decideUpdate(latest, 2000).update, null)
})

test('obligatoria solo si la instalada es anterior a la mínima soportada', () => {
  const l = { ...latest, minVersionCode: 1008 }
  assert.equal(decideUpdate(l, 1005).force, true)
  assert.equal(decideUpdate(l, 1008).force, false)
  assert.equal(decideUpdate(l, 1009).force, false)
})

test('datos inválidos nunca bloquean ni inventan actualizaciones', () => {
  assert.deepEqual(decideUpdate(null, 5), { update: null, force: false })
  assert.deepEqual(decideUpdate({ versionCode: 'x', apkUrl: 'u' }, 5), { update: null, force: false })
  assert.deepEqual(decideUpdate({ versionCode: 10 }, 5), { update: null, force: false })          // sin apkUrl
  assert.deepEqual(decideUpdate(latest, undefined), { update: null, force: false })               // versión actual desconocida
  assert.deepEqual(decideUpdate(latest, 'abc'), { update: null, force: false })
  assert.equal(decideUpdate({ ...latest, notes: 'no es lista' }, 1).update.notes.length, 0)
})
