import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { rutaInicial } from '../lib/dispositivo'
import { useAuth } from '../auth/useAuth'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'

export default function Login() {
  const { session, cargando, signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (cargando) return <Cargando />
  if (session) return <Navigate to={rutaInicial()} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    const msg = await signIn(email.trim(), password)
    setEnviando(false)
    if (msg) {
      setError(
        msg === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : msg,
      )
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm space-y-3">
        <h1 className="text-center text-2xl font-bold text-indigo-700">Inventario Demo</h1>
        <Tarjeta>
          <form onSubmit={onSubmit} className="space-y-4">
            <Campo etiqueta="Correo electrónico">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </Campo>
            <Campo etiqueta="Contraseña">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </Campo>
            {error && <Mensaje tipo="error">{error}</Mensaje>}
            <button type="submit" disabled={enviando} className={`${buttonClass} w-full`}>
              {enviando ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>
        </Tarjeta>
        <p className="text-center text-xs text-slate-500">Demo · datos ficticios</p>
      </div>
    </div>
  )
}
