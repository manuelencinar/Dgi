import { createClient } from '@supabase/supabase-js'
import { buildWatchlistRows, sortByProximity } from '@/lib/watchlist-enrich'
import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

const svc = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

// Watchlist del usuario enriquecida (precio, Score, yield, distancia al objetivo). RLS por su token.
export async function GET(request) {
  try {
    const { user, db } = await authFromRequest(request)
    if (!user || !db) return json({ error: 'Inicia sesión para ver tu watchlist' }, { status: 401 })
    const { data: rows, error } = await db.from('watchlist').select('*').eq('user_id', user.id)
    if (error) throw error
    const items = sortByProximity(await buildWatchlistRows(svc(), rows || []))
    return json({ items, count: items.length })
  } catch (e) {
    return json({ error: 'No se pudo cargar la watchlist' }, { status: 500 })
  }
}
