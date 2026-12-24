import { NextResponse } from 'next/server'
import { ADMIN_EMAIL, serviceClient } from '@/lib/admin'
import { isCronAuthorized } from '@/lib/cron-auth'
import { loadHealth, shouldNotify } from '@/lib/data-health'
import { sendEmail, emailShell, emailButton, APP_URL } from '@/lib/email'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Vigilante diario: si alguna fuente está parada o incompleta, lo dice por email. Corre en Vercel a
// propósito: también detecta que GitHub Actions haya dejado de ejecutarse.
export async function GET(request) {
  if (!isCronAuthorized(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const client = serviceClient()
  const health = await loadHealth(client)
  const red = [...health.sources, ...health.benchmarks].filter(s => s.status === 'stale')
  const redKeys = red.map(s => s.key)

  const { data: prev } = await client.from('admin_logs').select('details').eq('event_type', 'data_watch')
    .order('created_at', { ascending: false }).limit(1).maybeSingle()

  let notified_at = redKeys.length ? prev?.details?.notified_at ?? null : null
  let mail = null
  if (shouldNotify(redKeys, prev?.details)) {
    const rows = red.map(s => `<tr>
      <td style="padding:6px 0">${s.label}</td>
      <td align="right" style="padding:6px 0;color:#f87171;font-weight:bold">${s.date ? `último dato ${s.date}` : 'sin datos'}${s.note ? ` · ${s.note}` : ''}</td>
    </tr>`).join('')
    mail = await sendEmail(ADMIN_EMAIL, `⚠️ EverDiv: ${red.length === 1 ? red[0].label : `${red.length} fuentes de datos`} sin actualizar`,
      emailShell('Vigilante de datos', `
        <p style="color:#c8d0e0;font-size:15px;margin:0 0 16px">Estos datos no se están actualizando bien:</p>
        <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#c8d0e0">${rows}</table>
        ${emailButton(`${APP_URL}/dashboard/sistema`, 'Ver el estado')}
        <p style="color:#4a5270;font-size:12px;margin:16px 0 0">Si sigue igual, te lo recordaré dentro de 3 días.</p>`))
    if (mail?.sent) notified_at = new Date().toISOString()
  }

  await client.from('admin_logs').insert({
    event_type: 'data_watch',
    description: redKeys.length ? `Con problemas: ${redKeys.join(', ')}` : 'Todas las fuentes al día',
    details: { red: redKeys, worst: health.worst, notified_at },
    status: redKeys.length ? 'error' : 'ok',
  })

  return NextResponse.json({ worst: health.worst, red: redKeys, emailed: !!mail?.sent })
}
