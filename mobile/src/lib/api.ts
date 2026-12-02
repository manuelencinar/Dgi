import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://www.everdiv.com'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const res = await fetch(BASE + path, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError((body && body.error) || `Error ${res.status}`, res.status)
  return body as T
}

// ── Caché en memoria (stale-while-revalidate) ────────────────────────────────────────────
// Al volver a una pantalla se pinta al instante lo último que se vio y se refresca detrás:
// esa es la sensación de fluidez de una app nativa frente a una web que recarga cada vez.
type Entry = { at: number; data: unknown }
const cache = new Map<string, Entry>()
const STALE_MS = 60_000

export function clearApiCache() {
  cache.clear()
}

export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(() => (path ? ((cache.get(path)?.data as T) ?? null) : null))
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState<boolean>(() => !!path && !cache.has(path))
  const [refreshing, setRefreshing] = useState(false)
  const seq = useRef(0)

  const load = useCallback(
    async (manual = false) => {
      if (!path) return
      const id = ++seq.current
      const hit = cache.get(path)
      if (!manual && hit && Date.now() - hit.at < STALE_MS) {
        setData(hit.data as T)
        setLoading(false)
        return
      }
      manual ? setRefreshing(true) : !hit && setLoading(true)
      try {
        const d = await api<T>(path)
        if (id !== seq.current) return
        cache.set(path, { at: Date.now(), data: d })
        setData(d)
        setError(null)
      } catch (e) {
        if (id !== seq.current) return
        setError(e instanceof Error ? e.message : 'No se pudo cargar')
      } finally {
        if (id === seq.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, ...deps],
  )

  useEffect(() => {
    if (path) {
      const hit = cache.get(path)
      setData(hit ? (hit.data as T) : null)
      setLoading(!hit)
    } else {
      setData(null)
      setLoading(false)
    }
    setError(null)
    load()
  }, [load, path])

  const refresh = useCallback(() => load(true), [load])
  return { data, error, loading, refreshing, refresh }
}
