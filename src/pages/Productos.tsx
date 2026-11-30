import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import FormularioProducto from '../components/FormularioProducto'
import { buttonClass, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { formatoMoneda, normalizar } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'

export default function Productos() {
  const { perfil } = useAuth()
  const esAdmin = perfil?.rol === 'admin'

  const [productos, setLista] = useState<Tables<'productos'>[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')

  const [locales, setLocales] = useState<Tables<'locales'>[]>([])
  const [recarga, setRecarga] = useState(0)
  const [params] = useSearchParams()
  const codigoUrl = params.get('codigo')?.trim() ?? ''

  useEffect(() => {
    if (!esAdmin) return
    supabase
      .from('locales')
      .select('*')
      .order('nombre')
      .then(({ data }) => {
        if (data) setLocales(data)
      })
  }, [esAdmin])

  useEffect(() => {
    let cancelado = false
    supabase
      .from('productos')
      .select('*')
      .order('nombre')
      .then(({ data, error }) => {
        if (cancelado) return
        if (error) setErrorLista(error.message)
        else {
          setErrorLista(null)
          setLista(data)
        }
        setCargando(false)
      })
    return () => {
      cancelado = true
    }
  }, [recarga])

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda)
    if (!q) return productos
    return productos.filter((p) => normalizar(p.nombre).includes(q) || p.codigo_barras.toLowerCase().includes(q))
  }, [productos, busqueda])

  return (
    <>
      <h1 className="text-xl font-bold">Productos</h1>

      {esAdmin && (
        <div id="nuevo-producto">
          <FormularioProducto
            productos={productos}
            locales={locales}
            codigoInicial={codigoUrl}
            cargando={cargando}
            onCreado={() => setRecarga((r) => r + 1)}
          />
        </div>
      )}

      <Tarjeta titulo="Catálogo">
        <input
          type="search"
          placeholder="Buscar por nombre o código de barras"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className={`${inputClass} mb-3`}
        />
        {cargando ? (
          <Cargando />
        ) : errorLista ? (
          <Mensaje tipo="error">{errorLista}</Mensaje>
        ) : productos.length === 0 ? (
          esAdmin ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Aún no hay productos. Escanea el código de un producto para registrarlo.
              </p>
              <button
                type="button"
                onClick={() => document.getElementById('nuevo-producto')?.scrollIntoView({ behavior: 'smooth' })}
                className={`${buttonClass} min-h-11`}
              >
                Ir al formulario
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-600">Aún no hay productos registrados.</p>
          )
        ) : filtrados.length === 0 ? (
          <p className="text-sm text-slate-500">No hay productos que mostrar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Nombre</th>
                  <th className="py-2 pr-3">Código</th>
                  <th className="py-2 text-right">Precio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtrados.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-medium">{p.nombre}</td>
                    <td className="py-2 pr-3 font-mono text-slate-600">{p.codigo_barras}</td>
                    <td className="whitespace-nowrap py-2 text-right">{formatoMoneda(p.precio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </>
  )
}
