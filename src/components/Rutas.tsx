import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Cargando, Mensaje } from './ui'

export function RutaProtegida() {
  const { session, perfil, cargando, errorPerfil, signOut } = useAuth()
  if (cargando) return <Cargando />
  if (!session) return <Navigate to="/login" replace />
  if (!perfil) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-4">
        <Mensaje tipo="error">{errorPerfil ?? 'No se pudo cargar tu perfil.'}</Mensaje>
        <button type="button" onClick={() => void signOut()} className="text-sm text-indigo-700 underline">
          Salir
        </button>
      </div>
    )
  }
  return <Outlet />
}

export function RutaAdmin() {
  const { perfil } = useAuth()
  if (perfil?.rol !== 'admin') return <Navigate to="/existencias" replace />
  return <Outlet />
}
