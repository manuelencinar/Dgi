// Digital Asset Links: vincula el dominio con la app Android (TWA) para que abra a pantalla
// completa sin barra del navegador. La huella SHA-256 es la de la clave de FIRMA DE PLAY
// (Play Console → Integridad de la app → Firma de apps). Vacía → lista vacía (sin vínculo).
// Varias huellas (subida + firma de Play) se separan por comas.
export const dynamic = 'force-static'

export function GET() {
  const pkg = process.env.ANDROID_PACKAGE_NAME || 'com.everdiv.app'
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  const body = fingerprints.length
    ? [{
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fingerprints },
      }]
    : []

  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
