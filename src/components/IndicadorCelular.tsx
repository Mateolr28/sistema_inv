import { useState } from 'react'
import { useCanalEscaner } from '../hooks/useCanalEscaner'

/** Estado del celular como escáner y ayuda para conectarlo (solo en el PC). */
export default function IndicadorCelular() {
  const { estado, otroLadoConectado } = useCanalEscaner()
  const [ayuda, setAyuda] = useState(false)
  const conectado = estado === 'conectado' && otroLadoConectado

  return (
    <div className="mx-auto max-w-5xl px-4 pb-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${conectado ? 'bg-green-500' : 'bg-slate-300'}`} />
          {estado === 'error' ? 'Sin conexión con el escáner remoto' : conectado ? 'Celular conectado' : 'Celular desconectado'}
        </span>
        <button
          type="button"
          onClick={() => setAyuda((a) => !a)}
          aria-expanded={ayuda}
          className="text-indigo-700 underline"
        >
          Usar el celular como escáner
        </button>
      </div>
      {ayuda && (
        <ol className="mt-2 list-decimal space-y-1 rounded-lg bg-slate-100 py-2 pl-6 pr-3 text-slate-700">
          <li>Abre esta misma dirección web en el navegador del celular.</li>
          <li>Inicia sesión con la misma cuenta que usas aquí.</li>
          <li>Toca «Modo escáner» y apunta la cámara a los códigos: aparecerán en esta pantalla.</li>
        </ol>
      )}
    </div>
  )
}
