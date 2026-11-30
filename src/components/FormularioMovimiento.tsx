import { lazy, Suspense, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { useCodigoRemoto } from '../hooks/useCodigoRemoto'
import { normalizarCodigo } from '../lib/codigo'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from './ui'

// La librería de escaneo pesa ~500 kB: se carga solo cuando se muestra el escáner.
const EscanerCamara = lazy(() => import('./EscanerCamara'))

type Producto = Tables<'productos'>
type Tipo = 'entrada' | 'salida'

const MOTIVOS_SUGERIDOS = ['Producto dañado', 'Vencido', 'Ajuste de inventario', 'Uso interno']

interface Props {
  productos: Producto[]
  localId: string
  cantidades: Record<string, number> | null
  recargarStock: () => Promise<void>
}

export default function FormularioMovimiento({ productos, localId, cantidades, recargarStock }: Props) {
  const { perfil } = useAuth()
  const esAdmin = perfil?.rol === 'admin'
  const [desconocido, setDesconocido] = useState<string | null>(null)
  const cantidadRef = useRef<HTMLInputElement>(null)
  const [tipo, setTipo] = useState<Tipo>('entrada')
  const [productoId, setProductoId] = useState('')
  const [codigo, setCodigo] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [nota, setNota] = useState('')
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const enviandoRef = useRef(false)

  const esSalida = tipo === 'salida'
  const stockActual = productoId ? (cantidades?.[productoId] ?? 0) : null
  const n = Number(cantidad)
  const excede = esSalida && stockActual !== null && Number.isInteger(n) && n > stockActual

  function cambiarTipo(t: Tipo) {
    setTipo(t)
    setDesconocido(null)
    setErrorForm(null)
    setExito(null)
  }

  function seleccionarCodigo(texto: string): { ok: boolean; mensaje: string } {
    setErrorForm(null)
    const c = normalizarCodigo(texto)
    if (!c) return { ok: false, mensaje: 'Código vacío' }
    // Siempre se limpia el campo: si no, la siguiente lectura del lector USB se concatena.
    setCodigo('')
    const p = productos.find((x) => x.codigo_barras === c)
    if (p) {
      setDesconocido(null)
      setProductoId(p.id)
      cantidadRef.current?.focus()
      return { ok: true, mensaje: `Seleccionado: ${p.nombre}` }
    }
    setDesconocido(c)
    return { ok: false, mensaje: `No hay ningún producto con el código ${c}` }
  }

  // Código enviado desde el celular: misma función que el Enter local
  useCodigoRemoto(seleccionarCodigo)

  function buscarPorCodigo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    seleccionarCodigo(codigo)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (enviandoRef.current) return
    setErrorForm(null)
    setExito(null)
    if (!localId) return setErrorForm('Selecciona un local')
    if (!productoId) return setErrorForm('Selecciona un producto')
    if (!Number.isInteger(n) || n <= 0) return setErrorForm('La cantidad debe ser un entero mayor que cero')
    const motivoLimpio = motivo.trim()
    if (esSalida) {
      if (!motivoLimpio) return setErrorForm('El motivo de la salida es obligatorio')
      if (motivoLimpio.length > 500) return setErrorForm('El motivo no puede superar 500 caracteres')
      if (excede) return setErrorForm(`La cantidad supera el stock actual (${stockActual})`)
    }
    enviandoRef.current = true
    setEnviando(true)
    try {
      const { data, error: err } = esSalida
        ? await supabase.rpc('registrar_salida', {
            p_producto: productoId,
            p_local: localId,
            p_cantidad: n,
            p_motivo: motivoLimpio,
          })
        : await supabase.rpc('registrar_entrada', {
            p_producto: productoId,
            p_local: localId,
            p_cantidad: n,
            p_nota: nota.trim() || undefined,
          })
      if (err) {
        setErrorForm(err.message)
        return
      }
      const nombreProd = productos.find((p) => p.id === productoId)?.nombre ?? 'producto'
      await recargarStock()
      setExito(`${esSalida ? 'Salida' : 'Entrada'} registrada: ${nombreProd} ahora tiene ${data} unidades`)
      setCantidad('')
      setNota('')
      setMotivo('')
      setProductoId('')
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  const tabClass = (activo: boolean) =>
    `flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${
      activo ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
    }`

  return (
    <Tarjeta titulo="Registrar movimiento">
      <form onSubmit={onSubmit} className="space-y-3">
        <div role="tablist" className="flex gap-1 rounded-lg bg-slate-100 p-1">
          <button type="button" role="tab" aria-selected={!esSalida} onClick={() => cambiarTipo('entrada')} className={tabClass(!esSalida)}>
            Entrada
          </button>
          <button type="button" role="tab" aria-selected={esSalida} onClick={() => cambiarTipo('salida')} className={tabClass(esSalida)}>
            Salida
          </button>
        </div>
        <Campo etiqueta="Código de barras (Enter para seleccionar)">
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            onKeyDown={buscarPorCodigo}
            placeholder="Escanea o escribe el código"
            inputMode="numeric"
            className={inputClass}
          />
        </Campo>
        <Suspense fallback={<Cargando texto="Cargando escáner..." />}>
          <EscanerCamara onCodigo={seleccionarCodigo} cerrarAlLeer etiqueta="Escanear" />
        </Suspense>
        {desconocido && (
          <Mensaje tipo="error">
            No hay ningún producto con el código {desconocido}.{' '}
            {esAdmin ? (
              <Link
                to={`/productos?codigo=${encodeURIComponent(desconocido)}`}
                className="inline-flex min-h-11 items-center font-semibold underline"
              >
                Crear producto con este código
              </Link>
            ) : (
              'Pide a un administrador que lo registre'
            )}
          </Mensaje>
        )}
        <Campo etiqueta="Producto">
          <select
            value={productoId}
            onChange={(e) => {
              setProductoId(e.target.value)
              setDesconocido(null)
            }} className={inputClass}>
            <option value="">Selecciona un producto</option>
            {productos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} ({p.codigo_barras})
              </option>
            ))}
          </select>
        </Campo>
        {stockActual !== null && (
          <p className="text-sm text-slate-600">
            Stock actual: <span className="font-semibold">{stockActual}</span>
          </p>
        )}
        <Campo etiqueta="Cantidad">
          <input
            ref={cantidadRef}
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className={inputClass}
          />
        </Campo>
        {excede && <Mensaje tipo="info">La cantidad supera el stock actual ({stockActual}).</Mensaje>}
        {esSalida ? (
          <>
            <Campo etiqueta="Motivo (obligatorio)">
              <input
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={500}
                className={inputClass}
              />
            </Campo>
            <div className="flex flex-wrap gap-2">
              {MOTIVOS_SUGERIDOS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMotivo(m)}
                  className="rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-100"
                >
                  {m}
                </button>
              ))}
            </div>
          </>
        ) : (
          <Campo etiqueta="Nota (opcional)">
            <input value={nota} onChange={(e) => setNota(e.target.value)} className={inputClass} />
          </Campo>
        )}
        {errorForm && <Mensaje tipo="error">{errorForm}</Mensaje>}
        {exito && <Mensaje tipo="exito">{exito}</Mensaje>}
        <button type="submit" disabled={enviando || !localId} className={buttonClass}>
          {enviando ? 'Registrando...' : esSalida ? 'Registrar salida' : 'Registrar entrada'}
        </button>
      </form>
    </Tarjeta>
  )
}
