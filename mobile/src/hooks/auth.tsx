import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as WebBrowser from 'expo-web-browser'
import * as Linking from 'expo-linking'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { api, clearApiCache } from '@/lib/api'

type Me = { authed: boolean; email: string | null; plan: 'free' | 'premium'; isPremium: boolean }
const ANON: Me = { authed: false, email: null, plan: 'free', isPremium: false }

type AuthCtx = {
  ready: boolean
  session: Session | null
  me: Me
  signIn: (email: string, password: string) => Promise<string | null>
  signInWithGoogle: () => Promise<string | null>
  signOut: () => Promise<void>
  refreshMe: () => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [me, setMe] = useState<Me>(ANON)

  const loadMe = useCallback(async () => {
    try {
      setMe(await api<Me>('/api/mobile/v1/me'))
    } catch {
      setMe(ANON)
    }
  }, [])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      if (data.session) await loadMe()
      if (alive) setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (s) loadMe()
      else setMe(ANON)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [loadMe])

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) return error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : error.message
      clearApiCache()
      await loadMe()
      return null
    },
    [loadMe],
  )

  // Google: abre el navegador del sistema (Custom Tab) y vuelve a la app por el esquema everdiv://
  // con un código PKCE que se canjea por sesión. Requiere `everdiv://**` en las Redirect URLs de
  // Supabase (Authentication → URL Configuration).
  const signInWithGoogle = useCallback(async () => {
    try {
      const redirectTo = Linking.createURL('auth-callback')
      const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } })
      if (error || !data?.url) return error?.message ?? 'No se pudo iniciar el acceso con Google'
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo)
      if (res.type !== 'success') return null   // cancelado por el usuario
      const url = new URL(res.url)
      const code = url.searchParams.get('code')
      if (code) {
        const { error: e2 } = await supabase.auth.exchangeCodeForSession(code)
        if (e2) return e2.message
      } else {
        // Respaldo (flujo implícito): tokens en el fragmento
        const frag = new URLSearchParams(url.hash.replace(/^#/, ''))
        const access_token = frag.get('access_token'), refresh_token = frag.get('refresh_token')
        if (!access_token || !refresh_token) return 'Google no devolvió una sesión válida. Revisa la configuración de redirección.'
        const { error: e3 } = await supabase.auth.setSession({ access_token, refresh_token })
        if (e3) return e3.message
      }
      clearApiCache()
      await loadMe()
      return null
    } catch (e) {
      return e instanceof Error ? e.message : 'No se pudo iniciar sesión con Google'
    }
  }, [loadMe])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    clearApiCache()
    setMe(ANON)
  }, [])

  const value = useMemo(() => ({ ready, session, me, signIn, signInWithGoogle, signOut, refreshMe: loadMe }), [ready, session, me, signIn, signInWithGoogle, signOut, loadMe])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fuera de AuthProvider')
  return v
}
