import { NextResponse } from 'next/server'
import { requireAdmin, serviceClient } from '@/lib/admin'
import { loadHealth } from '@/lib/data-health'

export const dynamic = 'force-dynamic'

// Salud de las fuentes de datos para el Dashboard: la misma evaluación que el aviso diario por email
// (/api/cron/data-watch).
export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  return NextResponse.json(await loadHealth(serviceClient()))
}
