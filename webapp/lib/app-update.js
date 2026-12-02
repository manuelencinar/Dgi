// Actualizaciones de la app Android (distribución por APK). El workflow `mobile_android.yml` publica en la
// release `android-latest` el APK y un `latest.json`; el endpoint /api/mobile/v1/app-version lo lee y decide
// (aquí, en puro y testeado) si hay versión nueva y si es obligatoria. La app solo pregunta y obedece.

// latest: { versionCode:number, versionName:string, apkUrl:string, notes?:string[], minVersionCode?:number, sizeBytes?:number }
// current: versionCode instalado (entero). Devuelve { update: {...}|null, force: boolean }.
export function decideUpdate(latest, current) {
  const cur = Number(current)
  if (!latest || !isFinite(Number(latest.versionCode)) || !latest.apkUrl) return { update: null, force: false }
  const latestCode = Number(latest.versionCode)
  const hasCur = isFinite(cur) && cur > 0
  if (!hasCur || latestCode <= cur) return { update: null, force: false }
  const min = Number(latest.minVersionCode)
  return {
    update: {
      versionCode: latestCode,
      versionName: String(latest.versionName ?? ''),
      apkUrl: String(latest.apkUrl),
      notes: Array.isArray(latest.notes) ? latest.notes.map(String).slice(0, 8) : [],
      sizeBytes: isFinite(Number(latest.sizeBytes)) ? Number(latest.sizeBytes) : null,
    },
    // Obligatoria si la versión instalada es anterior a la mínima soportada (p. ej. cambio incompatible de API).
    force: isFinite(min) && min > 0 && cur < min,
  }
}

export const LATEST_URL = 'https://github.com/manuelencinar/Dgi/releases/download/android-latest/latest.json'
