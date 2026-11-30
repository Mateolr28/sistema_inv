import type { ReactNode } from 'react'

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:bg-slate-100'

export const buttonClass =
  'inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-base font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50'

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
    </label>
  )
}

export function Tarjeta({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {titulo && <h2 className="mb-3 text-lg font-semibold text-slate-900">{titulo}</h2>}
      {children}
    </section>
  )
}

export function Mensaje({ tipo, children }: { tipo: 'error' | 'exito' | 'info'; children: ReactNode }) {
  const colores = {
    error: 'border-red-200 bg-red-50 text-red-800',
    exito: 'border-green-200 bg-green-50 text-green-800',
    info: 'border-amber-200 bg-amber-50 text-amber-800',
  }[tipo]
  return (
    <p role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${colores}`}>
      {children}
    </p>
  )
}

export function Cargando({ texto = 'Cargando...' }: { texto?: string }) {
  return <p className="py-6 text-center text-sm text-slate-500">{texto}</p>
}
