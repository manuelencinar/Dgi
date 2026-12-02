import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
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

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    clearApiCache()
    setMe(ANON)
  }, [])

  const value = useMemo(() => ({ ready, session, me, signIn, signOut, refreshMe: loadMe }), [ready, session, me, signIn, signOut, loadMe])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth fuera de AuthProvider')
  return v
}
