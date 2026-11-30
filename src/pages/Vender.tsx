import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import BotonFactura from '../components/BotonFactura'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { useLocalActivo } from '../hooks/useLocalActivo'
import { useCodigoRemoto } from '../hooks/useCodigoRemoto'
import { esTactil } from '../lib/dispositivo'
import { normalizarCodigo } from '../lib/codigo'
import { formatoMoneda } from '../lib/formato'
import { supabase } from '../lib/supabase'

// La librería de escaneo pesa ~500 kB: se carga solo cuando se muestra el escáner.
const EscanerCamara = lazy(() => import('../components/EscanerCamara'))

type Linea = { productoId: string; cantidad: number }

export default function Vender() {
  const {
    esAdmin,
    locales,
    productos,
    localId,
    setLocalId,
    localActual,
    sinLocal,
    cantidades,
    cargandoBase,
    cargandoStock,
    error,
    recargarStock,
  } = useLocalActivo()

  const [carrito, setCarrito] = useState<Linea[]>([])
  const [codigo, setCodigo] = useState('')
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null)
  const [codigoDesconocido, setCodigoDesconocido] = useState<string | null>(null)
  const [errorVenta, setErrorVenta] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const [ventaFacturaId, setVentaFacturaId] = useState<string | null>(null)
  const [procesando, setProcesando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Clave de idempotencia: la misma mientras el carrito no cambie, así un reintento tras un
  // fallo de red no duplica la venta. Cambia con cualquier modificación del carrito o del local.
  const claveVenta = useRef<string>(crypto.randomUUID())
  useEffect(() => {
    claveVenta.current = crypto.randomUUID()
  }, [carrito, localId])

  // Re-enfoque automático solo en escritorio: en táctiles abriría el teclado sin querer.
  function enfocar() {
    if (!esTactil()) inputRef.current?.focus()
  }

  // Foco inicial en escritorio cuando el input ya está en pantalla
  const inputVisible = !cargandoBase && !sinLocal
  useEffect(() => {
    if (inputVisible && !esTactil()) inputRef.current?.focus()
  }, [inputVisible])

  function agregarPorCodigo(texto: string): { ok: boolean; mensaje: string } {
    const c = normalizarCodigo(texto)
    if (!c) return { ok: false, mensaje: 'Código vacío' }
    setErrorCodigo(null)
    setCodigoDesconocido(null)
    setErrorVenta(null)
    setExito(null)
    setVentaFacturaId(null)
    const p = productos.find((x) => x.codigo_barras === c)
    if (!p) {
      setErrorCodigo(`No hay ningún producto con el código ${c}`)
      setCodigoDesconocido(c)
      return { ok: false, mensaje: `No hay ningún producto con el código ${c}` }
    }
    setCarrito((actual) =>
      actual.some((l) => l.productoId === p.id)
        ? actual.map((l) => (l.productoId === p.id ? { ...l, cantidad: l.cantidad + 1 } : l))
        : [...actual, { productoId: p.id, cantidad: 1 }],
    )
    return { ok: true, mensaje: `${p.nombre} agregada al carrito` }
  }

  // Código enviado desde el celular: pasa por la misma función que el Enter local
  useCodigoRemoto((c) => {
    if (cargandoBase) return { ok: false, mensaje: 'Cargando datos, vuelve a escanear' }
    if (sinLocal) return { ok: false, mensaje: 'Tu usuario no tiene un local asignado' }
    const r = agregarPorCodigo(c)
    enfocar()
    return r
  })

  function onEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    agregarPorCodigo(codigo)
    setCodigo('')
    enfocar()
  }

  function cambiarCantidad(productoId: string, cantidad: number) {
    const n = Math.max(1, Math.floor(cantidad) || 1)
    setCarrito((actual) => actual.map((l) => (l.productoId === productoId ? { ...l, cantidad: n } : l)))
    enfocar()
  }

  function quitar(productoId: string) {
    setCarrito((actual) => actual.filter((l) => l.productoId !== productoId))
    enfocar()
  }

  function vaciar() {
    setCarrito([])
    setErrorVenta(null)
    enfocar()
  }

  function cambiarLocal(id: string) {
    setLocalId(id)
    setCarrito([])
    setErrorCodigo(null)
    setErrorVenta(null)
    setExito(null)
    setVentaFacturaId(null)
  }

  const lineas = carrito.flatMap((l) => {
    const producto = productos.find((p) => p.id === l.productoId)
    if (!producto) return []
    const stock = cantidades?.[l.productoId] ?? 0
    return [{ ...l, producto, stock, excede: cantidades !== null && l.cantidad > stock }]
  })
  const total = lineas.reduce((suma, l) => suma + l.producto.precio * l.cantidad, 0)
  const hayExceso = lineas.some((l) => l.excede)

  async function confirmar() {
    if (procesando || !localId || lineas.length === 0) return
    setProcesando(true)
    setErrorVenta(null)
    setErrorCodigo(null)
    setExito(null)
    setVentaFacturaId(null)
    const { data, error: err } = await supabase.rpc('registrar_venta', {
      p_local: localId,
      p_items: lineas.map((l) => ({ producto_id: l.productoId, cantidad: l.cantidad })),
      p_idempotencia: claveVenta.current,
    })
    if (err) {
      setErrorVenta(err.message)
      setProcesando(false)
      return
    }
    const r = data as { venta_id: string; numero: number; total: number } | null
    setExito(`Venta #${r?.numero ?? '?'} registrada · Total ${formatoMoneda(r?.total ?? 0)}`)
    setVentaFacturaId(r?.venta_id ?? null)
    setCarrito([])
    await recargarStock()
    setProcesando(false)
    enfocar()
  }

  if (cargandoBase) return <Cargando />

  return (
    <>
      <h1 className="text-xl font-bold">Vender</h1>

      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {sinLocal ? (
        <Mensaje tipo="info">
          Tu usuario no tiene un local asignado. Pide a un administrador que te asigne uno para poder vender.
        </Mensaje>
      ) : (
        <>
          {productos.length === 0 && (
            <Mensaje tipo="info">
              {esAdmin ? (
                <>
                  Aún no hay productos. Escanea el código de un producto para registrarlo.{' '}
                  <Link to="/productos" className="inline-flex min-h-11 items-center font-semibold underline">
                    Ir a Productos
                  </Link>
                </>
              ) : (
                'Aún no hay productos registrados.'
              )}
            </Mensaje>
          )}
          <Tarjeta>
            {esAdmin ? (
              <Campo etiqueta="Local">
                <select value={localId} onChange={(e) => cambiarLocal(e.target.value)} className={inputClass}>
                  {locales.length === 0 && <option value="">No hay locales</option>}
                  {locales.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : (
              <p className="text-sm">
                Local: <span className="font-semibold">{localActual?.nombre ?? '...'}</span>
              </p>
            )}
          </Tarjeta>

          <Tarjeta titulo="Escanear producto">
            <div className="space-y-3">
              <Campo etiqueta="Código de barras (Enter para agregar)">
                <input
                  ref={inputRef}
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  onKeyDown={onEnter}
                  placeholder="Escanea o escribe el código"
                  inputMode="numeric"
                  autoComplete="off"
                  className={`${inputClass} py-3 text-xl`}
                />
              </Campo>
              <Suspense fallback={<Cargando texto="Cargando escáner..." />}>
                <EscanerCamara onCodigo={agregarPorCodigo} />
              </Suspense>
              {errorCodigo && (
                <Mensaje tipo="error">
                  {errorCodigo}
                  {esAdmin && codigoDesconocido && (
                    <>
                      {' '}
                      <Link
                        to={`/productos?codigo=${encodeURIComponent(codigoDesconocido)}`}
                        className="inline-flex min-h-11 items-center font-semibold underline"
                      >
                        Crear producto con este código
                      </Link>
                    </>
                  )}
                </Mensaje>
              )}
            </div>
          </Tarjeta>

          <Tarjeta titulo="Carrito">
            {exito && (
              <div className="mb-3">
                <Mensaje tipo="exito">{exito}</Mensaje>
                {ventaFacturaId && (
                  <div className="mt-2">
                    <BotonFactura key={ventaFacturaId} ventaId={ventaFacturaId} texto="Descargar factura de prueba (PDF)" />
                  </div>
                )}
              </div>
            )}
            {cargandoStock && <Cargando texto="Cargando existencias..." />}
            {lineas.length === 0 ? (
              <p className="text-sm text-slate-500">El carrito está vacío. Escanea un producto para empezar.</p>
            ) : (
              <>
                <ul className="divide-y divide-slate-100">
                  {lineas.map((l) => (
                    <li key={l.productoId} className="space-y-2 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium">{l.producto.nombre}</div>
                          <div className="font-mono text-xs text-slate-600">{l.producto.codigo_barras}</div>
                          <div className="text-sm text-slate-600">{formatoMoneda(l.producto.precio)} c/u</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => quitar(l.productoId)}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-sm text-red-700 hover:bg-red-50"
                        >
                          Quitar
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Restar uno"
                            disabled={l.cantidad <= 1}
                            onClick={() => cambiarCantidad(l.productoId, l.cantidad - 1)}
                            className="h-10 w-10 rounded-lg border border-slate-300 text-lg hover:bg-slate-100 disabled:opacity-40"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            aria-label="Cantidad"
                            value={l.cantidad}
                            onChange={(e) => cambiarCantidad(l.productoId, Number(e.target.value))}
                            className={`${inputClass} w-20 text-center ${l.excede ? 'border-red-500 text-red-700' : ''}`}
                          />
                          <button
                            type="button"
                            aria-label="Sumar uno"
                            onClick={() => cambiarCantidad(l.productoId, l.cantidad + 1)}
                            className="h-10 w-10 rounded-lg border border-slate-300 text-lg hover:bg-slate-100"
                          >
                            +
                          </button>
                        </div>
                        <div className="text-right">
                          <div className={`text-xs ${l.excede ? 'font-semibold text-red-600' : 'text-slate-500'}`}>
                            {l.excede ? `Supera el stock: disponible ${l.stock}` : `Disponible: ${l.stock}`}
                          </div>
                          <div className="font-semibold">{formatoMoneda(l.producto.precio * l.cantidad)}</div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                  <span className="text-lg font-semibold">Total</span>
                  <span className="text-3xl font-bold text-indigo-700">{formatoMoneda(total)}</span>
                </div>
                <p className="text-xs text-slate-500">El total definitivo lo calcula el servidor al confirmar.</p>

                {errorVenta && (
                  <div className="mt-3">
                    <Mensaje tipo="error">{errorVenta}</Mensaje>
                  </div>
                )}

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={vaciar}
                    disabled={procesando}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-base hover:bg-slate-100 disabled:opacity-50"
                  >
                    Vaciar
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmar()}
                    disabled={procesando || hayExceso || cargandoStock || !localId}
                    className={`${buttonClass} flex-1`}
                  >
                    {procesando ? 'Registrando...' : 'Confirmar venta'}
                  </button>
                </div>
              </>
            )}
          </Tarjeta>
        </>
      )}
    </>
  )
}
