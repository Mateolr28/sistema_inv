import { useEffect, useRef, useState } from 'react'
import { descargarFactura } from '../lib/descargarFactura'
import { Mensaje } from './ui'

/** Botón que descarga la factura de prueba en PDF de una venta, con estado de carga y error visible. */
export default function BotonFactura({ ventaId, texto, compacto = false }: { ventaId: string; texto: string; compacto?: boolean }) {
  const [generando, setGenerando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ocupado = useRef(false) // cerrojo síncrono contra el doble clic
  const controlador = useRef<AbortController | null>(null)

  // Si el componente se desmonta, se aborta para no guardar el archivo después
  useEffect(() => {
    const c = new AbortController()
    controlador.current = c
    return () => c.abort()
  }, [])

  async function descargar() {
    if (ocupado.current) return
    ocupado.current = true
    setGenerando(true)
    setError(null)
    try {
      await descargarFactura(ventaId, controlador.current?.signal)
    } catch (e) {
      if (!controlador.current?.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo generar la factura')
    } finally {
      ocupado.current = false
      if (!controlador.current?.signal.aborted) setGenerando(false)
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void descargar()}
        disabled={generando}
        className={`inline-flex min-h-10 items-center justify-center rounded-lg border border-indigo-300 bg-white font-medium text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50 ${
          compacto ? 'px-3 py-1 text-sm' : 'px-4 py-2 text-base'
        }`}
      >
        {generando ? 'Generando...' : texto}
      </button>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
    </div>
  )
}
