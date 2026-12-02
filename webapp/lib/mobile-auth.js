// Autenticación de la API móvil (/api/mobile/v1/*): la app nativa envía el access token de
// Supabase en `Authorization: Bearer <token>` (no hay cookies). Se valida el token en el
// servidor y se crea un cliente con ESE token, así las consultas respetan la RLS del usuario.
// El gating premium se aplica SIEMPRE aquí: el servidor no envía datos premium a usuarios free.
import { createClient } from '@supabase/supabase-js'

const ADMIN_EMAIL = 'vayaebookk@gmail.com'
const NO_PERSIST = { persistSession: false, autoRefreshToken: false }

// Plan efectivo a partir de la fila de user_settings (puro, testeado): premium solo si no ha caducado.
export function resolvePlan(row, now = new Date()) {
  if (!row) return 'free'
  if (row.plan === 'premium') {
    if (row.premium_until && new Date(row.premium_until) < now) return 'free'
    return 'premium'
  }
  return row.plan || 'free'
}

export function bearerToken(request) {
  const h = request.headers.get('authorization') || ''
  return h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() || null : null
}

// → { user, plan, isPremium, db }   (user=null si no hay sesión válida; db=null en ese caso)
export async function authFromRequest(request) {
  const anon = { user: null, plan: 'free', isPremium: false, db: null }
  const token = bearerToken(request)
  if (!token) return anon
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  try {
    const { data, error } = await createClient(url, key, { auth: NO_PERSIST }).auth.getUser(token)
    if (error || !data?.user) return anon
    const user = data.user
    const db = createClient(url, key, { auth: NO_PERSIST, global: { headers: { Authorization: `Bearer ${token}` } } })
    let plan = 'free'
    if (user.email === ADMIN_EMAIL) plan = 'premium'
    else {
      const { data: row } = await db.from('user_settings').select('plan, premium_until').eq('user_id', user.id).maybeSingle()
      plan = resolvePlan(row)
    }
    return { user, plan, isPremium: plan === 'premium', db }
  } catch {
    return anon
  }
}

export const json = (body, init = {}) => Response.json(body, {
  ...init,
  headers: { 'Cache-Control': 'private, no-store', ...(init.headers || {}) },
})
