import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import FormularioMovimiento from '../components/FormularioMovimiento'
import { Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { normalizar } from '../lib/formato'
import { useLocalActivo } from '../hooks/useLocalActivo'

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

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda)
    if (!q) return productos
    return productos.filter((p) => normalizar(p.nombre).includes(q) || p.codigo_barras.toLowerCase().includes(q))
  }, [productos, busqueda])

  if (cargandoBase) return <Cargando />

  return (
    <>
      <h1 className="text-xl font-bold">Existencias</h1>

      {error && <Mensaje tipo="error">{error}</Mensaje>}

      {sinLocal ? (
        <Mensaje tipo="info">
          Tu usuario no tiene un local asignado. Pide a un administrador que te asigne uno para ver
          existencias y registrar movimientos.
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

          {productos.length === 0 ? (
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
          ) : (
            <FormularioMovimiento
              key={localId}
              productos={productos}
              localId={localId}
              cantidades={cantidades}
              recargarStock={recargarStock}
            />
          )}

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
            ) : productos.length === 0 ? (
              <p className="text-sm text-slate-500">Sin productos todavía.</p>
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
