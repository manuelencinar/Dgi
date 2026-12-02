import { authFromRequest, json } from '@/lib/mobile-auth'

export const dynamic = 'force-dynamic'

// Sesión de la app: ¿hay usuario válido y qué plan tiene?
export async function GET(request) {
  const { user, plan, isPremium } = await authFromRequest(request)
  return json({ authed: !!user, email: user?.email ?? null, plan, isPremium })
}
