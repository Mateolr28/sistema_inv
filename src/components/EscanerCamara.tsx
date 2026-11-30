import { BrowserMultiFormatReader } from '@zxing/browser'
import { useEffect, useRef, useState } from 'react'
import { Mensaje } from './ui'

const ESPERA_REPETIDO_MS = 1500

// Se pide Full HD como "ideal" (no obligatorio): las cámaras que no lo soportan usan su
// mejor resolución cercana en vez de fallar. Más píxeles ayudan a leer códigos pequeños,
// sobre todo con cámaras web USB de foco fijo.
const RESTRICCIONES_VIDEO: MediaTrackConstraints = {
  facingMode: { ideal: 'environment' },
  width: { ideal: 1920 },
  height: { ideal: 1080 },
}

function mensajeError(err: unknown): string {
  const nombre = err instanceof Error ? err.name : ''
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') return 'Permiso de cámara denegado'
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'No se encontró una cámara'
  return err instanceof Error && err.message ? `No se pudo iniciar la cámara: ${err.message}` : 'No se pudo iniciar la cámara'
}

interface Props {
  onCodigo: (codigo: string) => void
  /** Cierra la cámara sola tras la primera lectura (por defecto sigue abierta). */
  cerrarAlLeer?: boolean
  /** Texto del botón cuando la cámara está cerrada. */
  etiqueta?: string
  /** Abre la cámara al montarse (por defecto empieza cerrada). */
  autoIniciar?: boolean
}

export default function EscanerCamara({ onCodigo, cerrarAlLeer = false, etiqueta = 'Escanear con cámara', autoIniciar = false }: Props) {
  const [abierto, setAbierto] = useState(autoIniciar)
  const [error, setError] = useState<string | null>(null)
  // Cambia para reiniciar la cámara (vuelta a primer plano o pista de video terminada)
  const [reinicio, setReinicio] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  // Siempre la última versión de onCodigo, sin reiniciar la cámara en cada render
  const onCodigoRef = useRef(onCodigo)
  useEffect(() => {
    onCodigoRef.current = onCodigo
  }, [onCodigo])
  const cerrarAlLeerRef = useRef(cerrarAlLeer)
  useEffect(() => {
    cerrarAlLeerRef.current = cerrarAlLeer
  }, [cerrarAlLeer])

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
      .decodeFromConstraints({ video: RESTRICCIONES_VIDEO }, video, (resultado) => {
        if (cancelado || !resultado) return
        const codigo = resultado.getText().trim()
        const ahora = Date.now()
        if (!codigo) return
        // Ventana deslizante: mientras el mismo código siga en cuadro no se repite;
        // solo se acepta de nuevo tras 1.5 s fuera de cuadro.
        const previo = ultimo
        ultimo = { codigo, t: ahora }
        if (codigo === previo.codigo && ahora - previo.t < ESPERA_REPETIDO_MS) return
        navigator.vibrate?.(80)
        if (cerrarAlLeerRef.current) {
          cancelado = true
          setAbierto(false)
        }
        onCodigoRef.current(codigo)
      })
      .then((controls) => {
        if (cancelado) {
          controls.stop()
          return
        }
        detener = () => controls.stop()
        const stream = video.srcObject
        if (stream instanceof MediaStream) {
          stream.getTracks().forEach((t) => t.addEventListener('ended', () => !cancelado && setReinicio((r) => r + 1)))
        }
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
  }, [abierto, reinicio])

  // Al volver a primer plano el navegador suele haber cortado la cámara: se reinicia
  useEffect(() => {
    if (!abierto) return
    const alVisible = () => {
      if (document.visibilityState === 'visible') setReinicio((r) => r + 1)
    }
    document.addEventListener('visibilitychange', alVisible)
    return () => document.removeEventListener('visibilitychange', alVisible)
  }, [abierto])

  // Mantiene la pantalla encendida mientras se escanea
  useEffect(() => {
    if (!abierto || !navigator.wakeLock) return
    let cancelado = false
    let candado: WakeLockSentinel | null = null
    const pedir = () => {
      navigator.wakeLock
        .request('screen')
        .then((c) => {
          if (cancelado) void c.release()
          else candado = c
        })
        .catch(() => undefined)
    }
    const alVisible = () => {
      if (document.visibilityState === 'visible') pedir()
    }
    pedir()
    document.addEventListener('visibilitychange', alVisible)
    return () => {
      cancelado = true
      document.removeEventListener('visibilitychange', alVisible)
      void candado?.release().catch(() => undefined)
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
        className="inline-flex w-full items-center justify-center rounded-lg border border-indigo-600 px-4 py-2 min-h-11 text-base font-medium text-indigo-700 hover:bg-indigo-50"
      >
        {abierto ? 'Cerrar cámara' : etiqueta}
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
