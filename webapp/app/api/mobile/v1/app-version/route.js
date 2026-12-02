import { decideUpdate, LATEST_URL } from '@/lib/app-update'
import { memoAsync } from '@/lib/memo'
import { json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

async function loadLatest() {
  const res = await fetch(LATEST_URL, { cache: 'no-store', redirect: 'follow' })
  if (!res.ok) throw new Error(`latest.json ${res.status}`)
  return res.json()
}

// ¿Hay una versión nueva de la app? La app envía su versionCode (?v=123).
export async function GET(request) {
  const v = new URL(request.url).searchParams.get('v')
  try {
    const latest = await memoAsync('app:latest', 5 * 60 * 1000, loadLatest)
    return json(decideUpdate(latest, v))
  } catch {
    // Sin información de versiones → la app sigue como está (nunca bloquea al usuario por un fallo nuestro).
    return json({ update: null, force: false })
  }
}
