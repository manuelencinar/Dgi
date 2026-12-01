// Caché en memoria con TTL para datos GLOBALES (no por usuario) caros de calcular.
// Fluid Compute reutiliza la instancia entre peticiones, así que la 2ª visita al screener
// no vuelve a leer 2.500 filas ni recalcular los scores. Deduplica llamadas en vuelo.
// NO usar para datos de un usuario concreto ni para nada con premium/gating.
const store = new Map()   // key → { at, value } | { promise }

export async function memoAsync(key, ttlMs, fn) {
  const hit = store.get(key)
  const now = Date.now()
  if (hit?.promise) return hit.promise
  if (hit && now - hit.at < ttlMs) return hit.value

  const promise = (async () => {
    try {
      const value = await fn()
      store.set(key, { at: Date.now(), value })
      return value
    } catch (e) {
      // Si falla y hay un valor viejo, sirve el viejo antes que romper la página.
      if (hit && hit.value !== undefined) { store.set(key, hit); return hit.value }
      store.delete(key)
      throw e
    }
  })()
  store.set(key, { ...(hit || {}), promise })
  return promise
}

export function clearMemo(prefix = '') {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k)
}
