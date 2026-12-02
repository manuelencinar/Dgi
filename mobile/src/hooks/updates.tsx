import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState, Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Haptics from 'expo-haptics'
import { Button, Txt } from '@/components/ui'
import { checkForUpdate, currentVersionName, downloadAndInstall, openApkInBrowser, updatesSupported, type UpdateCheck, type UpdateInfo } from '@/lib/updates'
import { colors, font, radius, space } from '@/lib/theme'

type Phase = 'idle' | 'downloading' | 'installing' | 'error'
type Ctx = {
  info: UpdateInfo | null
  checking: boolean
  lastChecked: number | null
  /** Busca ahora. Con `manual` ignora que el aviso se haya descartado. Devuelve true si hay versión nueva. */
  check: (manual?: boolean) => Promise<boolean>
}
const UpdatesCtx = createContext<Ctx | null>(null)
const RECHECK_MS = 6 * 60 * 60 * 1000

export function UpdatesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UpdateCheck>({ update: null, force: false })
  const [checking, setChecking] = useState(false)
  const [lastChecked, setLastChecked] = useState<number | null>(null)
  const [dismissed, setDismissed] = useState<number | null>(null)   // versionCode descartado en esta sesión
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const last = useRef(0)

  const check = useCallback(async (manual = false) => {
    if (!updatesSupported) return false
    setChecking(true)
    try {
      const r = await checkForUpdate()
      setState(r)
      setLastChecked(Date.now())
      last.current = Date.now()
      if (manual) setDismissed(null)
      return !!r.update
    } catch {
      return false           // sin red o servidor caído: se ignora, nunca molesta al usuario
    } finally {
      setChecking(false)
    }
  }, [])

  // Al abrir la app y al volver a ella (máx. cada 6 h).
  useEffect(() => {
    check()
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && Date.now() - last.current > RECHECK_MS) check()
    })
    return () => sub.remove()
  }, [check])

  const info = state.update
  const visible = !!info && (state.force || dismissed !== info.versionCode)

  const install = async () => {
    if (!info) return
    setError(null); setProgress(0); setPhase('downloading')
    try {
      await downloadAndInstall(info, setProgress)
      setPhase('installing')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo instalar la actualización')
      setPhase('error')
    }
  }

  const value = useMemo(() => ({ info, checking, lastChecked, check }), [info, checking, lastChecked, check])

  return (
    <UpdatesCtx.Provider value={value}>
      {children}
      {visible && info ? (
        <UpdateSheet
          info={info} force={state.force} phase={phase} progress={progress} error={error}
          onInstall={install}
          onLater={() => { setDismissed(info.versionCode); setPhase('idle') }}
        />
      ) : null}
    </UpdatesCtx.Provider>
  )
}

export function useUpdates(): Ctx {
  const v = useContext(UpdatesCtx)
  if (!v) throw new Error('useUpdates fuera de UpdatesProvider')
  return v
}

function mb(bytes: number | null) {
  return bytes ? `${(bytes / 1_000_000).toFixed(0)} MB` : null
}

function UpdateSheet({ info, force, phase, progress, error, onInstall, onLater }: {
  info: UpdateInfo; force: boolean; phase: Phase; progress: number; error: string | null; onInstall: () => void; onLater: () => void
}) {
  const insets = useSafeAreaInsets()
  const busy = phase === 'downloading'
  return (
    <Modal visible transparent animationType="slide" onRequestClose={() => { if (!force && !busy) onLater() }}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: colors.bgElev, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border, padding: space.xl, paddingBottom: insets.bottom + space.xl, gap: space.md }}>
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: 4 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: colors.accentBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 22 }}>⬆️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Txt v="heading" style={{ fontSize: 19 }}>Nueva versión disponible</Txt>
              <Txt v="small">
                {info.versionName ? `Versión ${info.versionName}` : 'Hay una actualización'}{mb(info.sizeBytes) ? ` · ${mb(info.sizeBytes)}` : ''}
                {currentVersionName() ? `  (tienes la ${currentVersionName()})` : ''}
              </Txt>
            </View>
          </View>

          {info.notes.length ? (
            <View style={{ gap: 6, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.md }}>
              <Txt v="label">Novedades</Txt>
              {info.notes.map((n, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                  <Text style={{ color: colors.accent, fontFamily: font.bold }}>•</Text>
                  <Txt v="body" style={{ flex: 1, fontSize: 14 }}>{n}</Txt>
                </View>
              ))}
            </View>
          ) : null}

          {force ? <Txt v="small" style={{ color: colors.warning }}>Esta actualización es necesaria para seguir usando la app.</Txt> : null}

          {busy ? (
            <View style={{ gap: 8 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surface2, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(progress * 100)}%`, height: '100%', backgroundColor: colors.accent }} />
              </View>
              <Txt v="small">Descargando… {Math.round(progress * 100)}%</Txt>
            </View>
          ) : phase === 'installing' ? (
            <Card2>Confirma la instalación en la ventana del sistema. Si Android te pide permiso para «instalar apps desconocidas», actívalo para EverDiv y vuelve a pulsar Actualizar.</Card2>
          ) : phase === 'error' ? (
            <View style={{ gap: 8 }}>
              <Txt v="small" style={{ color: colors.negative }}>{error}</Txt>
              <Pressable onPress={() => openApkInBrowser(info)}><Text style={{ fontFamily: font.bold, fontSize: 14, color: colors.accent }}>Descargar desde el navegador</Text></Pressable>
            </View>
          ) : null}

          <View style={{ gap: space.sm, marginTop: 4 }}>
            <Button label={phase === 'installing' || phase === 'error' ? 'Actualizar de nuevo' : 'Actualizar ahora'} onPress={onInstall} loading={busy} />
            {!force && !busy ? (
              <Pressable onPress={() => { Haptics.selectionAsync(); onLater() }} style={{ alignItems: 'center', paddingVertical: 10 }}>
                <Text style={{ fontFamily: font.bold, fontSize: 14.5, color: colors.muted }}>Más tarde</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  )
}

function Card2({ children }: { children: ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.accentBg, borderRadius: radius.md, padding: space.md }}>
      <Txt v="small" style={{ color: colors.text }}>{children}</Txt>
    </View>
  )
}
