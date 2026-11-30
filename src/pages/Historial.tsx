import { useCallback, useEffect, useRef, useState } from 'react'
import BotonFactura from '../components/BotonFactura'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { useLocalActivo } from '../hooks/useLocalActivo'
import { supabase } from '../lib/supabase'
import type { Database } from '../types/db'

type Movimiento = Database['public']['Functions']['listar_movimientos']['Returns'][number]

const PAGINA = 50

const TIPOS = [
  { valor: '', texto: 'Todos' },
  { valor: 'entrada', texto: 'Entradas' },
  { valor: 'venta', texto: 'Ventas' },
  { valor: 'salida', texto: 'Salidas' },
]

const INSIGNIA: Record<string, { texto: string; clase: string }> = {
  entrada: { texto: 'Entrada', clase: 'bg-green-100 text-green-800' },
  venta: { texto: 'Venta', clase: 'bg-indigo-100 text-indigo-800' },
  salida: { texto: 'Salida', clase: 'bg-amber-100 text-amber-800' },
}

/** 'YYYY-MM-DD' -> Date a las 00:00 en la zona horaria del navegador, desplazado `dias` días. */
function medianocheLocal(dia: string, dias = 0): string {
  const [y, m, d] = dia.split('-').map(Number)
  return new Date(y, m - 1, d + dias).toISOString()
}

interface Estado {
  clave: string
  filas: Movimiento[]
  error: string | null
  hayMas: boolean
}

export default function Historial() {
  const { esAdmin, locales, localActual, sinLocal, cargandoBase, error: errorBase } = useLocalActivo()
  const [filtroLocal, setFiltroLocal] = useState('')
  const [tipo, setTipo] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [estado, setEstado] = useState<Estado | null>(null)
  const [cargandoMas, setCargandoMas] = useState(false)

  const local = esAdmin ? filtroLocal : ''
  const clave = JSON.stringify([local, tipo, desde, hasta])
  const claveActual = useRef(clave)
  const cargandoMasRef = useRef(false)

  const consultar = useCallback(
    (offset: number) =>
      supabase.rpc('listar_movimientos', {
        p_local: local || undefined,
        p_tipo: tipo || undefined,
        p_desde: desde ? medianocheLocal(desde) : undefined,
        p_hasta: hasta ? medianocheLocal(hasta, 1) : undefined,
        p_limite: PAGINA,
        p_offset: offset,
      }),
    [local, tipo, desde, hasta],
  )

  // Primera página: se reinicia al cambiar filtros; la respuesta vieja se descarta.
  useEffect(() => {
    if (sinLocal) return
    claveActual.current = clave
    let cancelado = false
    consultar(0).then(({ data, error }) => {
      if (cancelado) return
      setCargandoMas(false)
      cargandoMasRef.current = false
      setEstado({
        clave,
        filas: data ?? [],
        error: error ? error.message : null,
        hayMas: (data?.length ?? 0) >= PAGINA,
      })
    })
    return () => {
      cancelado = true
    }
  }, [clave, consultar, sinLocal])

  async function cargarMas() {
    if (!estado || cargandoMasRef.current) return
    const claveInicio = clave
    cargandoMasRef.current = true
    setCargandoMas(true)
    const { data, error } = await consultar(estado.filas.length)
    if (claveActual.current !== claveInicio) return // los filtros cambiaron mientras tanto
    cargandoMasRef.current = false
    setCargandoMas(false)
    setEstado((prev) => {
      if (!prev || prev.clave !== claveInicio) return prev
      return error
        ? { ...prev, error: error.message }
        : { ...prev, error: null, filas: [...prev.filas, ...data.filter((f) => !prev.filas.some((x) => x.id === f.id))], hayMas: data.length >= PAGINA }
    })
  }

  if (cargandoBase) return <Cargando />

  const cargando = estado === null || estado.clave !== clave
  const verLocal = esAdmin && !filtroLocal
  // Una venta con varias líneas genera varios movimientos: el botón va solo en el primero de cada venta_id.
  const primeraFilaVenta = new Set<string>()
  const vistas = new Set<string>()
  for (const m of estado?.filas ?? []) {
    if (m.tipo === 'venta' && m.venta_id && !vistas.has(m.venta_id)) {
      vistas.add(m.venta_id)
      primeraFilaVenta.add(m.id)
    }
  }

  return (
    <>
      <h1 className="text-xl font-bold">Historial</h1>

      {errorBase && <Mensaje tipo="error">{errorBase}</Mensaje>}

      {sinLocal ? (
        <Mensaje tipo="info">
          Tu usuario no tiene un local asignado. Pide a un administrador que te asigne uno para ver el historial.
        </Mensaje>
      ) : (
        <>
          <Tarjeta>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {esAdmin ? (
                <Campo etiqueta="Local">
                  <select value={filtroLocal} onChange={(e) => setFiltroLocal(e.target.value)} className={inputClass}>
                    <option value="">Todos los locales</option>
                    {locales.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.nombre}
                      </option>
                    ))}
                  </select>
                </Campo>
              ) : (
                <p className="self-end pb-2 text-sm">
                  Local: <span className="font-semibold">{localActual?.nombre ?? '...'}</span>
                </p>
              )}
              <Campo etiqueta="Tipo">
                <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={inputClass}>
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.texto}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Desde">
                <input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className={inputClass} />
              </Campo>
              <Campo etiqueta="Hasta">
                <input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className={inputClass} />
              </Campo>
            </div>
          </Tarjeta>

          {cargando ? (
            <Cargando />
          ) : estado.error && estado.filas.length === 0 ? (
            <Mensaje tipo="error">{estado.error}</Mensaje>
          ) : estado.filas.length === 0 ? (
            <Tarjeta>
              <p className="text-sm text-slate-500">No hay movimientos con estos filtros</p>
            </Tarjeta>
          ) : (
            <>
              {/* Tarjetas en celular */}
              <ul className="space-y-2 md:hidden">
                {estado.filas.map((m) => {
                  const ins = INSIGNIA[m.tipo] ?? { texto: m.tipo, clase: 'bg-slate-100 text-slate-700' }
                  return (
                    <li key={m.id} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ins.clase}`}>{ins.texto}</span>
                        <span className="text-xs text-slate-500">{fechaHora(m.fecha)}</span>
                      </div>
                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium">{m.producto_nombre}</p>
                          <p className="font-mono text-xs text-slate-500">{m.codigo_barras}</p>
                        </div>
                        <span className={`text-lg font-bold ${m.tipo === 'entrada' ? 'text-green-700' : 'text-red-700'}`}>
                          {cantidadConSigno(m)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {m.usuario}
                        {verLocal && ` · ${m.local_nombre}`}
                        {m.tipo === 'venta' && m.venta_numero !== null && ` · Venta #${m.venta_numero}`}
                      </p>
                      {m.nota && <p className="mt-1 text-sm text-slate-700">{m.nota}</p>}
                      {m.venta_id && primeraFilaVenta.has(m.id) && (
                        <div className="mt-2">
                          <BotonFactura ventaId={m.venta_id} texto="Factura PDF" compacto />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>

              {/* Tabla en escritorio */}
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Tipo</th>
                      <th className="px-3 py-2">Producto</th>
                      <th className="px-3 py-2 text-right">Cantidad</th>
                      <th className="px-3 py-2">Usuario</th>
                      {verLocal && <th className="px-3 py-2">Local</th>}
                      <th className="px-3 py-2">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {estado.filas.map((m) => {
                      const ins = INSIGNIA[m.tipo] ?? { texto: m.tipo, clase: 'bg-slate-100 text-slate-700' }
                      return (
                        <tr key={m.id}>
                          <td className="whitespace-nowrap px-3 py-2">{fechaHora(m.fecha)}</td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ins.clase}`}>{ins.texto}</span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{m.producto_nombre}</div>
                            <div className="font-mono text-xs text-slate-500">{m.codigo_barras}</div>
                          </td>
                          <td className={`px-3 py-2 text-right font-semibold ${m.tipo === 'entrada' ? 'text-green-700' : 'text-red-700'}`}>
                            {cantidadConSigno(m)}
                          </td>
                          <td className="px-3 py-2">{m.usuario}</td>
                          {verLocal && <td className="px-3 py-2">{m.local_nombre}</td>}
                          <td className="px-3 py-2 text-slate-700">
                            {m.tipo === 'venta' && m.venta_numero !== null && <div>Venta #{m.venta_numero}</div>}
                            {m.nota}
                            {m.venta_id && primeraFilaVenta.has(m.id) && (
                              <div className="mt-1">
                                <BotonFactura ventaId={m.venta_id} texto="Factura PDF" compacto />
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {estado.error && <Mensaje tipo="error">{estado.error}</Mensaje>}
              {estado.hayMas && (
                <div className="flex justify-center">
                  <button type="button" onClick={() => void cargarMas()} disabled={cargandoMas} className={buttonClass}>
                    {cargandoMas ? 'Cargando...' : 'Cargar más'}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })
}

function cantidadConSigno(m: Movimiento): string {
  return `${m.tipo === 'entrada' ? '+' : '−'}${Math.abs(m.cantidad)}`
}
