import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { normalizarCodigo } from '../lib/codigo'
import { supabase } from '../lib/supabase'
import {
  EscanerRemotoContext,
  type EnvioResultado,
  type EscanerRemotoValue,
  type EstadoCanal,
  type ReceptorCodigo,
  type ResultadoCodigo,
  type RolEscaner,
} from './EscanerRemotoContext'

const ESPERA_RESPUESTA_MS = 7000
const VIGENCIA_PENDIENTE_MS = 30000
const DURACION_AVISO_MS = 3000
const REINTENTO_MS = 2000
const MAX_IDS = 100
const MAX_MENSAJE = 200

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CODIGO_VALIDO = /^[\x20-\x7E]+$/

type Meta = { tipo: RolEscaner; activo?: number }

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null
}

/**
 * Un solo canal Realtime por pestaña, compartido por todos los componentes.
 * Rol: la ruta /escaner es el celular (emisor); cualquier otra pantalla es PC (receptor).
 * Con varios PCs solo responde el "activo": el que tuvo el foco más recientemente.
 */
export function EscanerRemotoProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const rol: RolEscaner = useLocation().pathname === '/escaner' ? 'celular' : 'pc'

  const [estadoCanal, setEstadoCanal] = useState<EstadoCanal>('conectando')
  const [otroLado, setOtroLado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  const canalRef = useRef<RealtimeChannel | null>(null)
  const destinoRef = useRef<string | null>(null)
  const receptoresRef = useRef<ReceptorCodigo[]>([])
  const pendientesRef = useRef(new Map<string, (r: ResultadoCodigo) => void>())
  const idsVistosRef = useRef(new Set<string>())
  const temporizadorAviso = useRef<ReturnType<typeof setTimeout> | null>(null)

  const mostrarAviso = useCallback((texto: string) => {
    setAviso(texto)
    if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current)
    temporizadorAviso.current = setTimeout(() => setAviso(null), DURACION_AVISO_MS)
  }, [])

  useEffect(
    () => () => {
      if (temporizadorAviso.current) clearTimeout(temporizadorAviso.current)
    },
    [],
  )

  useEffect(() => {
    if (!userId) return
    let cancelado = false
    let conectado = false
    let canal: RealtimeChannel | null = null
    let reintento: ReturnType<typeof setTimeout> | null = null
    const topic = `escaner:${userId}`
    const miClave = crypto.randomUUID()
    const opuesto: RolEscaner = rol === 'pc' ? 'celular' : 'pc'

    function programarReintento() {
      if (cancelado || reintento) return
      reintento = setTimeout(() => setIntento((i) => i + 1), REINTENTO_MS)
    }

    function publicarActividad(activo: number) {
      if (rol === 'pc' && canal && conectado) void canal.track({ tipo: 'pc', activo } satisfies Meta)
    }

    function alVisibilidad() {
      if (document.visibilityState === 'visible') {
        if (!conectado) setIntento((i) => i + 1)
        else publicarActividad(Date.now())
      } else {
        publicarActividad(0)
      }
    }

    function alEnfocar() {
      if (document.visibilityState === 'visible') publicarActividad(Date.now())
    }

    function recibirCodigo(payload: unknown) {
      if (rol !== 'pc' || !canal || !esObjeto(payload)) return
      const { id, codigo, destino } = payload
      if (typeof id !== 'string' || !UUID.test(id)) return
      if (typeof codigo !== 'string' || codigo.length > 64 || !CODIGO_VALIDO.test(codigo)) return
      if (typeof destino !== 'string') return
      // Solo responde el PC elegido por el celular
      if (destino !== miClave) return
      const vistos = idsVistosRef.current
      if (vistos.has(id)) return
      vistos.add(id)
      if (vistos.size > MAX_IDS) {
        const primero = vistos.values().next()
        if (!primero.done) vistos.delete(primero.value)
      }

      const limpio = normalizarCodigo(codigo)
      mostrarAviso(`Código recibido del celular: ${limpio || codigo}`)
      let resultado: ResultadoCodigo
      const receptor = receptoresRef.current[receptoresRef.current.length - 1]
      if (!receptor) {
        resultado = { ok: false, mensaje: 'Abre Vender, Existencias o Productos en el PC' }
      } else if (!limpio) {
        resultado = { ok: false, mensaje: 'Código vacío' }
      } else {
        try {
          resultado = receptor(limpio)
        } catch {
          resultado = { ok: false, mensaje: 'Error al procesar el código en el computador' }
        }
      }
      void canal.send({ type: 'broadcast', event: 'resultado', payload: { id, ...resultado } })
    }

    function recibirResultado(payload: unknown) {
      if (rol !== 'celular' || !esObjeto(payload)) return
      const { id, ok, mensaje } = payload
      if (typeof id !== 'string' || typeof ok !== 'boolean' || typeof mensaje !== 'string') return
      pendientesRef.current.get(id)?.({ ok, mensaje: mensaje.slice(0, MAX_MENSAJE) })
    }

    function sincronizarPresencia(actual: RealtimeChannel) {
      const estado = actual.presenceState<Meta>()
      const entradas = Object.entries(estado)
      if (rol === 'pc') {
        setOtroLado(entradas.some(([, metas]) => metas.some((m) => m.tipo === opuesto)))
        return
      }
      // Celular: el PC con actividad más reciente (activo > 0 = pestaña visible)
      let mejor = 0
      let clave: string | null = null
      for (const [k, metas] of entradas) {
        for (const m of metas) {
          if (m.tipo === 'pc' && typeof m.activo === 'number' && m.activo > mejor) {
            mejor = m.activo
            clave = k
          }
        }
      }
      destinoRef.current = clave
      setOtroLado(clave !== null)
    }

    void (async () => {
      try {
        // El canal privado necesita el JWT de la sesión antes de unirse
        await supabase.realtime.setAuth()
        // Un canal anterior con el mismo topic (recarga rápida, StrictMode) haría que
        // supabase.channel() devolviera el canal viejo ya suscrito
        const viejo = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`)
        if (viejo) await supabase.removeChannel(viejo)
      } catch {
        if (!cancelado) {
          setEstadoCanal('error')
          programarReintento()
        }
        return
      }
      if (cancelado) return
      setEstadoCanal('conectando')
      const nuevo = supabase.channel(topic, {
        config: { private: true, broadcast: { self: false, ack: true }, presence: { key: miClave } },
      })
      canal = nuevo
      nuevo
        .on('broadcast', { event: 'codigo' }, ({ payload }) => recibirCodigo(payload))
        .on('broadcast', { event: 'resultado' }, ({ payload }) => recibirResultado(payload))
        .on('presence', { event: 'sync' }, () => sincronizarPresencia(nuevo))
        .subscribe((status) => {
          if (cancelado) return
          if (status === 'SUBSCRIBED') {
            conectado = true
            setEstadoCanal('conectado')
            // También tras cada reconexión automática: la presencia se pierde al caerse el socket
            if (rol === 'pc') {
              void nuevo.track({
                tipo: 'pc',
                activo: document.visibilityState === 'visible' ? Date.now() : 0,
              } satisfies Meta)
            } else {
              void nuevo.track({ tipo: 'celular' } satisfies Meta)
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            conectado = false
            setEstadoCanal('error')
            setOtroLado(false)
            destinoRef.current = null
          } else {
            conectado = false
            setEstadoCanal('conectando')
            setOtroLado(false)
            destinoRef.current = null
            if (status === 'CLOSED') programarReintento()
          }
        })
      canalRef.current = nuevo
    })()

    document.addEventListener('visibilitychange', alVisibilidad)
    window.addEventListener('focus', alEnfocar)

    return () => {
      cancelado = true
      conectado = false
      document.removeEventListener('visibilitychange', alVisibilidad)
      window.removeEventListener('focus', alEnfocar)
      if (reintento) clearTimeout(reintento)
      canalRef.current = null
      destinoRef.current = null
      setOtroLado(false)
      setEstadoCanal('conectando')
      if (canal) void supabase.removeChannel(canal)
    }
  }, [userId, rol, intento, mostrarAviso])

  const registrarReceptor = useCallback((receptor: ReceptorCodigo) => {
    receptoresRef.current.push(receptor)
    return () => {
      receptoresRef.current = receptoresRef.current.filter((r) => r !== receptor)
    }
  }, [])

  const enviarCodigo = useCallback(
    async (codigo: string, alTardar?: (r: ResultadoCodigo) => void): Promise<EnvioResultado> => {
      const canal = canalRef.current
      const destino = destinoRef.current
      if (!canal) return { ok: false, mensaje: 'Sin conexión con el servidor' }
      if (!destino) return { ok: false, mensaje: 'Abre la app en el computador' }
      const id = crypto.randomUUID()
      const pendientes = pendientesRef.current
      let vencido = false
      const respuesta = new Promise<EnvioResultado>((resolve) => {
        const alVencer = setTimeout(() => {
          vencido = true
          resolve({ ok: false, mensaje: 'Sin confirmación del PC (puede haberse aplicado)', sinConfirmar: true })
        }, ESPERA_RESPUESTA_MS)
        const alLimpiar = setTimeout(() => pendientes.delete(id), VIGENCIA_PENDIENTE_MS)
        pendientes.set(id, (r) => {
          pendientes.delete(id)
          clearTimeout(alLimpiar)
          if (vencido) {
            alTardar?.(r)
          } else {
            clearTimeout(alVencer)
            resolve(r)
          }
        })
      })
      const envio = await canal.send({ type: 'broadcast', event: 'codigo', payload: { id, codigo, destino } })
      if (envio !== 'ok') pendientes.get(id)?.({ ok: false, mensaje: 'No se pudo enviar el código' })
      return respuesta
    },
    [],
  )

  const value = useMemo<EscanerRemotoValue>(
    () => ({
      rol,
      estado: userId ? estadoCanal : 'conectando',
      otroLadoConectado: userId ? otroLado : false,
      enviarCodigo,
      registrarReceptor,
    }),
    [rol, userId, estadoCanal, otroLado, enviarCodigo, registrarReceptor],
  )

  return (
    <EscanerRemotoContext.Provider value={value}>
      {children}
      {aviso && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 break-all rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg"
        >
          {aviso}
        </div>
      )}
    </EscanerRemotoContext.Provider>
  )
}
