import { createHmac, timingSafeEqual } from 'node:crypto'

// Autorización de los endpoints de cron. Vale el CRON_SECRET (lo manda Vercel) o un token derivado de
// la clave de servicio, que GitHub Actions ya tiene: así la carga de precios puede disparar las alertas
// al terminar sin dar de alta otro secreto. La clave en sí nunca viaja.

const LABEL = 'everdiv-cron'

export function cronToken(serviceKey) {
  return createHmac('sha256', String(serviceKey).trim()).update(LABEL).digest('hex')
}

const same = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function isCronAuthorized(authorization, env = process.env) {
  if (!env.CRON_SECRET) return true            // local: sin secreto configurado no se exige
  const given = String(authorization || '')
  if (same(given, `Bearer ${env.CRON_SECRET}`)) return true
  return !!env.SUPABASE_SERVICE_ROLE_KEY && same(given, `Bearer ${cronToken(env.SUPABASE_SERVICE_ROLE_KEY)}`)
}
