import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'
import { AuthContext, type AuthValue } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setCargandoSesion(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nuevaSesion) => {
      setSession(nuevaSesion)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null
  const [resultado, setResultado] = useState<{
    userId: string
    perfil: Tables<'perfiles'> | null
    error: string | null
  } | null>(null)

  useEffect(() => {
    if (!userId) return
    let cancelado = false
    supabase
      .from('perfiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelado) return
        setResultado({
          userId,
          perfil: data,
          error: error ? error.message : data ? null : 'Tu usuario no tiene un perfil asignado.',
        })
      })
    return () => {
      cancelado = true
    }
  }, [userId])

  const actual = resultado && resultado.userId === userId ? resultado : null
  const perfil = actual?.perfil ?? null
  const errorPerfil = actual?.error ?? null

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      session,
      perfil,
      cargando: cargandoSesion || (session !== null && actual === null),
      errorPerfil,
      signIn,
      signOut,
    }),
    [session, perfil, actual, cargandoSesion, errorPerfil, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
