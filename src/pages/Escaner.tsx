import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { Cargando, inputClass } from '../components/ui'
import { useCanalEscaner } from '../hooks/useCanalEscaner'

const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

const MAX_LECTURAS = 10
const DURACION_DESTELLO_MS = 600

type EstadoLectura = 'enviando' | 'ok' | 'error' | 'neutro'

type Lectura = {
  key: string
  codigo: string
  estado: EstadoLectura
  mensaje: string
}

const COLOR_TEXTO: Record<EstadoLectura, string> = {
  enviando: 'text-slate-500',
  ok: 'text-green-700',
  error: 'text-red-700',
  neutro: 'text-slate-500',
}

const COLOR_DESTELLO: Record<Exclude<EstadoLectura, 'enviando'>, string> = {
  ok: 'border-green-500',
  error: 'border-red-500',
  neutro: 'border-slate-400',
}

const FRECUENCIA_PITIDO: Record<Exclude<EstadoLectura, 'enviando'>, number> = {
  ok: 1200,
  error: 300,
  neutro: 600,
}

export default function Escaner() {
  const { perfil, session, signOut } = useAuth()
  const { estado, otroLadoConectado, enviarCodigo } = useCanalEscaner()
  const [lecturas, setLecturas] = useState<Lectura[]>([])
  const [manual, setManual] = useState('')
  const [destello, setDestello] = useState<Exclude<EstadoLectura, 'enviando'> | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const temporizadorDestello = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (temporizadorDestello.current) clearTimeout(temporizadorDestello.current)
      void audioRef.current?.close()
    },
    [],
  )

  // El navegador solo permite audio tras un gesto: se crea o reanuda en el primer toque
  function prepararAudio() {
    if (!audioRef.current) audioRef.current = new AudioContext()
    if (audioRef.current.state === 'suspended') void audioRef.current.resume()
  }

  // iPhone no vibra: pitido corto y destello de color en el borde como respaldo
  function avisar(tipo: Exclude<EstadoLectura, 'enviando'>) {
    navigator.vibrate?.(tipo === 'ok' ? 120 : [100, 60, 100, 60, 100])
    const audio = audioRef.current
    if (audio && audio.state === 'running') {
      const osc = audio.createOscillator()
      const ganancia = audio.createGain()
      osc.frequency.value = FRECUENCIA_PITIDO[tipo]
      ganancia.gain.value = 0.15
      osc.connect(ganancia).connect(audio.destination)
      osc.start()
      osc.stop(audio.currentTime + 0.15)
    }
    setDestello(tipo)
    if (temporizadorDestello.current) clearTimeout(temporizadorDestello.current)
    temporizadorDestello.current = setTimeout(() => setDestello(null), DURACION_DESTELLO_MS)
  }

  function actualizar(key: string, estadoNuevo: Exclude<EstadoLectura, 'enviando'>, mensaje: string) {
    setLecturas((l) => l.map((x) => (x.key === key ? { ...x, estado: estadoNuevo, mensaje } : x)))
    avisar(estadoNuevo)
  }

  async function enviar(texto: string) {
    const codigo = texto.trim()
    if (!codigo) return
    const key = crypto.randomUUID()
    setLecturas((l) => [{ key, codigo, estado: 'enviando' as const, mensaje: 'Enviando…' }, ...l].slice(0, MAX_LECTURAS))
    const r = await enviarCodigo(codigo, (tarde) => actualizar(key, tarde.ok ? 'ok' : 'error', tarde.mensaje))
    actualizar(key, r.sinConfirmar ? 'neutro' : r.ok ? 'ok' : 'error', r.mensaje)
  }

  function onSubmitManual(e: FormEvent) {
    e.preventDefault()
    void enviar(manual)
    setManual('')
  }

  const conectado = estado === 'conectado' && otroLadoConectado
  const textoConexion =
    estado === 'error'
      ? 'Sin conexión. Reintentando…'
      : estado === 'conectando'
        ? 'Conectando…'
        : otroLadoConectado
          ? 'PC conectado ✓'
          : 'Esperando al PC…'

  return (
    <div
      onPointerDown={prepararAudio}
      className="mx-auto flex min-h-dvh max-w-md flex-col gap-3 bg-slate-50 p-3 text-slate-900"
    >
      {destello && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-50 border-8 ${COLOR_DESTELLO[destello]}`}
        />
      )}
      <header className="space-y-0.5">
        <div
          className={`rounded-lg px-3 py-2 text-center text-base font-semibold ${
            conectado ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {textoConexion}
        </div>
        {estado === 'conectado' && !otroLadoConectado && (
          <p className="text-center text-xs text-slate-500">Abre la app en el computador con la misma cuenta</p>
        )}
        <p className="truncate text-center text-xs text-slate-500">
          {perfil?.nombre ?? perfil?.email ?? session?.user.email}
        </p>
      </header>

      <Suspense fallback={<Cargando />}>
        <EscanerCamara onCodigo={(c) => void enviar(c)} autoIniciar etiqueta="Iniciar cámara" />
      </Suspense>

      <form onSubmit={onSubmitManual}>
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="O escribe el código y pulsa Enter"
          inputMode="numeric"
          enterKeyHint="send"
          aria-label="Código manual"
          className={inputClass}
        />
      </form>

      <section aria-label="Lecturas recientes" className="flex-1">
        <h2 className="mb-1 text-sm font-semibold text-slate-600">Lecturas recientes</h2>
        {lecturas.length === 0 ? (
          <p className="text-sm text-slate-500">Aún no has escaneado nada.</p>
        ) : (
          <ul className="space-y-1">
            {lecturas.map((l, i) => (
              <li key={l.key} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <div className="break-all font-mono text-xs text-slate-500">{l.codigo}</div>
                <div className={`break-words ${COLOR_TEXTO[l.estado]}`}>
                  {l.estado === 'ok' ? '✓ ' : l.estado === 'error' ? '✗ ' : ''}
                  {l.mensaje}
                </div>
                {i === 0 && l.estado === 'ok' && (
                  <button
                    type="button"
                    onClick={() => void enviar(l.codigo)}
                    className="mt-1 min-h-11 rounded-lg border border-indigo-600 px-3 text-sm font-medium text-indigo-700"
                  >
                    +1 (enviar de nuevo)
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="flex items-center justify-between text-sm">
        <Link to="/vender" className="inline-flex min-h-11 items-center text-indigo-700 underline">
          Abrir app completa
        </Link>
        <button type="button" onClick={() => void signOut()} className="min-h-11 px-2 text-slate-600 underline">
          Salir
        </button>
      </footer>
    </div>
  )
}
