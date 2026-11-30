import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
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

  const [nombre, setNombre] = useState('')
  const [codigo, setCodigo] = useState('')
  const [precio, setPrecio] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const [recarga, setRecarga] = useState(0)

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

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setExito(null)
    const n = nombre.trim()
    const c = codigo.trim()
    const p = Number(precio)
    if (!n) return setErrorForm('El nombre es obligatorio')
    if (!c) return setErrorForm('El código de barras es obligatorio')
    if (n.length > 120) return setErrorForm('El nombre no puede superar los 120 caracteres')
    if (c.length > 64) return setErrorForm('El código de barras no puede superar los 64 caracteres')
    if (precio.trim() === '' || !Number.isFinite(p) || p < 0) {
      return setErrorForm('El precio debe ser un número mayor o igual a 0')
    }
    if (!Number.isInteger(p)) return setErrorForm('El precio debe ser en pesos enteros, sin centavos')
    setGuardando(true)
    const { error } = await supabase.from('productos').insert({ nombre: n, codigo_barras: c, precio: p })
    setGuardando(false)
    if (error) {
      setErrorForm(
        error.code === '23505'
          ? 'Ya existe un producto con ese código de barras'
          : error.code === '23514'
            ? 'Algún dato supera los límites permitidos'
            : error.message,
      )
      return
    }
    setNombre('')
    setCodigo('')
    setPrecio('')
    setExito(`Producto "${n}" creado`)
    setRecarga((r) => r + 1)
  }

  return (
    <>
      <h1 className="text-xl font-bold">Productos</h1>

      {esAdmin && (
        <Tarjeta titulo="Nuevo producto">
          <form onSubmit={onSubmit} className="space-y-3">
            <Campo etiqueta="Nombre *">
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} className={inputClass} />
            </Campo>
            <Campo etiqueta="Código de barras *">
              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                inputMode="numeric"
                maxLength={64}
                className={inputClass}
              />
            </Campo>
            <Campo etiqueta="Precio (COP) *">
              <input
                type="number"
                min={0}
                step="1"
                inputMode="numeric"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                className={inputClass}
              />
            </Campo>
            {errorForm && <Mensaje tipo="error">{errorForm}</Mensaje>}
            {exito && <Mensaje tipo="exito">{exito}</Mensaje>}
            <button type="submit" disabled={guardando} className={buttonClass}>
              {guardando ? 'Guardando...' : 'Crear producto'}
            </button>
          </form>
        </Tarjeta>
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
