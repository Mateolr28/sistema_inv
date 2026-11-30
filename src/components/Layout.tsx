import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { esTactil } from '../lib/dispositivo'
import IndicadorCelular from './IndicadorCelular'

export default function Layout() {
  const { perfil, session, signOut } = useAuth()
  const esAdmin = perfil?.rol === 'admin'
  const tactil = esTactil()

  const enlaces = [
    { to: '/vender', texto: 'Vender' },
    { to: '/existencias', texto: 'Existencias' },
    { to: '/historial', texto: 'Historial' },
    { to: '/productos', texto: 'Productos' },
    ...(esAdmin ? [{ to: '/locales', texto: 'Locales' }] : []),
    ...(tactil ? [{ to: '/escaner', texto: 'Modo escáner' }] : []),
  ]

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-indigo-700">Inventario</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
              Demo · datos ficticios
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <div className="max-w-[10rem] truncate font-medium sm:max-w-xs">
                {perfil?.nombre ?? perfil?.email ?? session?.user.email}
              </div>
              <div className="text-xs capitalize text-slate-500">{perfil?.rol}</div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100"
            >
              Salir
            </button>
          </div>
        </div>
        <nav aria-label="Principal" className="mx-auto grid max-w-5xl grid-cols-3 gap-1 px-4 pb-2 sm:flex">
          {enlaces.map((e) => (
            <NavLink
              key={e.to}
              to={e.to}
              className={({ isActive }) =>
                `flex min-h-11 items-center justify-center rounded-lg px-1 text-sm sm:px-3 font-medium ${
                  isActive ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              {e.texto}
            </NavLink>
          ))}
        </nav>
        {!tactil && <IndicadorCelular />}
      </header>
      <main className="mx-auto max-w-5xl space-y-4 px-4 py-4">
        <Outlet />
      </main>
    </div>
  )
}
