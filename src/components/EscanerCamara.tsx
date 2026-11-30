import { BrowserMultiFormatReader } from '@zxing/browser'
import { useEffect, useRef, useState } from 'react'
import { Mensaje } from './ui'

const ESPERA_REPETIDO_MS = 1500

function mensajeError(err: unknown): string {
  const nombre = err instanceof Error ? err.name : ''
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') return 'Permiso de cámara denegado'
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'No se encontró una cámara'
  return err instanceof Error && err.message ? `No se pudo iniciar la cámara: ${err.message}` : 'No se pudo iniciar la cámara'
}

export default function EscanerCamara({ onCodigo }: { onCodigo: (codigo: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  // Siempre la última versión de onCodigo, sin reiniciar la cámara en cada render
  const onCodigoRef = useRef(onCodigo)
  useEffect(() => {
    onCodigoRef.current = onCodigo
  }, [onCodigo])

  useEffect(() => {
    if (!abierto) return
    const video = videoRef.current
    if (!video) return
    if (!window.isSecureContext || !navigator.mediaDevices) {
      // diferido para no hacer setState síncrono dentro del efecto
      const t = setTimeout(() => {
        setError('La cámara requiere HTTPS')
        setAbierto(false)
      }, 0)
      return () => clearTimeout(t)
    }

    // `cancelado` evita que un arranque asíncrono pendiente deje la cámara abierta
    // si el efecto se limpia antes (cierre rápido o doble efecto de StrictMode).
    let cancelado = false
    let detener: (() => void) | null = null
    let ultimo = { codigo: '', t: 0 }

    const lector = new BrowserMultiFormatReader()
    lector
      .decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video, (resultado) => {
        if (cancelado || !resultado) return
        const codigo = resultado.getText().trim()
        const ahora = Date.now()
        if (!codigo || (codigo === ultimo.codigo && ahora - ultimo.t < ESPERA_REPETIDO_MS)) return
        ultimo = { codigo, t: ahora }
        navigator.vibrate?.(80)
        onCodigoRef.current(codigo)
      })
      .then((controls) => {
        if (cancelado) controls.stop()
        else detener = () => controls.stop()
      })
      .catch((err: unknown) => {
        if (cancelado) return
        setError(mensajeError(err))
        setAbierto(false)
      })

    return () => {
      cancelado = true
      detener?.()
    }
  }, [abierto])

  function alternar() {
    setError(null)
    setAbierto((a) => !a)
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={alternar}
        className="inline-flex w-full items-center justify-center rounded-lg border border-indigo-600 px-4 py-2 text-base font-medium text-indigo-700 hover:bg-indigo-50"
      >
        {abierto ? 'Cerrar cámara' : 'Escanear con cámara'}
      </button>
      {error && <Mensaje tipo="error">{error}</Mensaje>}
      {abierto && (
        <video
          ref={videoRef}
          playsInline
          muted
          className="aspect-video w-full rounded-lg bg-black object-cover"
        />
      )}
    </div>
  )
}
