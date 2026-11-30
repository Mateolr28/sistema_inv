import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { normalizar } from '../lib/formato'
import { useLocalActivo } from '../hooks/useLocalActivo'
import { supabase } from '../lib/supabase'

export default function Existencias() {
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
  const [busqueda, setBusqueda] = useState('')

  // formulario de entrada
  const [productoId, setProductoId] = useState('')
  const [codigo, setCodigo] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [nota, setNota] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda)
    if (!q) return productos
    return productos.filter((p) => normalizar(p.nombre).includes(q) || p.codigo_barras.toLowerCase().includes(q))
  }, [productos, busqueda])

  function buscarPorCodigo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    setErrorForm(null)
    const c = codigo.trim()
    if (!c) return
    const p = productos.find((x) => x.codigo_barras === c)
    if (p) {
      setProductoId(p.id)
      setCodigo('')
    } else {
      setErrorForm(`No hay un producto con el código ${c}`)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setExito(null)
    if (!localId) return setErrorForm('Selecciona un local')
    if (!productoId) return setErrorForm('Selecciona un producto')
    const n = Number(cantidad)
    if (!Number.isInteger(n) || n <= 0) return setErrorForm('La cantidad debe ser un entero mayor que cero')
    setEnviando(true)
    const { data, error: err } = await supabase.rpc('registrar_entrada', {
      p_producto: productoId,
      p_local: localId,
      p_cantidad: n,
      p_nota: nota.trim() || undefined,
    })
    if (err) {
      setEnviando(false)
      setErrorForm(err.message)
      return
    }
    const nombreProd = productos.find((p) => p.id === productoId)?.nombre ?? 'producto'
    await recargarStock()
    setEnviando(false)
    setExito(`Entrada registrada: ${nombreProd} ahora tiene ${data} unidades`)
    setCantidad('')
    setNota('')
    setProductoId('')
  }

  if (cargandoBase) return <Cargando />

  return (
    <>
      <h1 className="text-xl font-bold">Existencias</h1>

      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {sinLocal ? (
        <Mensaje tipo="info">
          Tu usuario no tiene un local asignado. Pide a un administrador que te asigne uno para ver
          existencias y registrar entradas.
        </Mensaje>
      ) : (
        <>
          <Tarjeta>
            {esAdmin ? (
              <Campo etiqueta="Local">
                <select value={localId} onChange={(e) => setLocalId(e.target.value)} className={inputClass}>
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

          <Tarjeta titulo="Registrar entrada">
            <form onSubmit={onSubmit} className="space-y-3">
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
              <Campo etiqueta="Producto">
                <select value={productoId} onChange={(e) => setProductoId(e.target.value)} className={inputClass}>
                  <option value="">Selecciona un producto</option>
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.codigo_barras})
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Cantidad">
                <input
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className={inputClass}
                />
              </Campo>
              <Campo etiqueta="Nota (opcional)">
                <input value={nota} onChange={(e) => setNota(e.target.value)} className={inputClass} />
              </Campo>
              {errorForm && <Mensaje tipo="error">{errorForm}</Mensaje>}
              {exito && <Mensaje tipo="exito">{exito}</Mensaje>}
              <button type="submit" disabled={enviando || !localId} className={buttonClass}>
                {enviando ? 'Registrando...' : 'Registrar entrada'}
              </button>
            </form>
          </Tarjeta>

          <Tarjeta titulo={`Stock${localActual ? ` · ${localActual.nombre}` : ''}`}>
            <input
              type="search"
              placeholder="Buscar por nombre o código de barras"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className={`${inputClass} mb-3`}
            />
            {cargandoStock ? (
              <Cargando />
            ) : filtrados.length === 0 ? (
              <p className="text-sm text-slate-500">No hay productos que mostrar.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Producto</th>
                      <th className="py-2 pr-3">Código</th>
                      <th className="py-2 text-right">Cantidad</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtrados.map((p) => {
                      const c = cantidades?.[p.id] ?? 0
                      return (
                        <tr key={p.id}>
                          <td className="py-2 pr-3 font-medium">{p.nombre}</td>
                          <td className="py-2 pr-3 font-mono text-slate-600">{p.codigo_barras}</td>
                          <td className={`py-2 text-right font-semibold ${c === 0 ? 'text-red-600' : ''}`}>{c}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </>
      )}
    </>
  )
}
