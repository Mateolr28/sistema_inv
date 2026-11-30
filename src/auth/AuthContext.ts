import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Tables } from '../types/db'

export type AuthValue = {
  session: Session | null
  perfil: Tables<'perfiles'> | null
  cargando: boolean
  errorPerfil: string | null
  signIn: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)
