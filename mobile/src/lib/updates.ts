import { Linking, Platform } from 'react-native'
import * as Application from 'expo-application'
import * as FileSystem from 'expo-file-system/legacy'
import * as IntentLauncher from 'expo-intent-launcher'
import { api } from './api'

// Actualizador interno para la distribución por APK (fuera de Google Play): consulta si hay versión nueva,
// la descarga con progreso y abre el instalador del sistema (Android exige que el usuario confirme).
// En una compilación para Play se desactiva con EXPO_PUBLIC_SELF_UPDATE=0 (Play actualiza por su cuenta).

export type UpdateInfo = { versionCode: number; versionName: string; apkUrl: string; notes: string[]; sizeBytes: number | null }
export type UpdateCheck = { update: UpdateInfo | null; force: boolean }

export const updatesSupported = Platform.OS === 'android' && process.env.EXPO_PUBLIC_SELF_UPDATE !== '0'
export const currentVersionCode = () => Number(Application.nativeBuildVersion) || 0
export const currentVersionName = () => Application.nativeApplicationVersion ?? ''

export async function checkForUpdate(): Promise<UpdateCheck> {
  if (!updatesSupported) return { update: null, force: false }
  return api<UpdateCheck>(`/api/mobile/v1/app-version?v=${currentVersionCode()}`)
}

// Descarga el APK a la caché y lanza el instalador. Lanza Error con mensaje legible si algo falla.
export async function downloadAndInstall(info: UpdateInfo, onProgress: (fraction: number) => void): Promise<void> {
  const dest = `${FileSystem.cacheDirectory}everdiv-${info.versionCode}.apk`
  // Evita acumular APKs viejos (~30 MB cada uno)
  try {
    const dir = FileSystem.cacheDirectory!
    for (const f of await FileSystem.readDirectoryAsync(dir)) {
      if (/^everdiv-\d+\.apk$/.test(f) && `${dir}${f}` !== dest) await FileSystem.deleteAsync(`${dir}${f}`, { idempotent: true })
    }
  } catch {}

  const dl = FileSystem.createDownloadResumable(info.apkUrl, dest, {}, p => {
    const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : info.sizeBytes ?? 0
    if (total > 0) onProgress(Math.min(1, p.totalBytesWritten / total))
  })
  const res = await dl.downloadAsync()
  if (!res || res.status !== 200) throw new Error('La descarga no se completó. Comprueba tu conexión e inténtalo de nuevo.')
  onProgress(1)

  const uri = await FileSystem.getContentUriAsync(res.uri)
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: uri,
    flags: 1,                                   // FLAG_GRANT_READ_URI_PERMISSION
    type: 'application/vnd.android.package-archive',
  })
}

// Plan B si el instalador interno falla (p. ej. permiso de "instalar apps desconocidas" denegado).
export const openApkInBrowser = (info: UpdateInfo) => Linking.openURL(info.apkUrl)
