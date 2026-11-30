import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'

type Local = Tables<'locales'>
type Producto = Tables<'productos'>

/**
 * Carga locales y productos, resuelve el local activo (admin: elegible;
 * vendedor: fijo a su local) y las existencias de ese local.
 */
export function useLocalActivo() {
  const { perfil } = useAuth()
  const esAdmin = perfil?.rol === 'admin'

  const [locales, setLocales] = useState<Local[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [stock, setStock] = useState<{ localId: string; cantidades: Record<string, number> } | null>(null)
  const [localId, setLocalId] = useState<string>(esAdmin ? '' : (perfil?.local_id ?? ''))
  const [cargandoBase, setCargandoBase] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      supabase.from('locales').select('*').order('nombre'),
      supabase.from('productos').select('*').order('nombre'),
    ]).then(([l, p]) => {
      if (cancelado) return
      if (l.error) setError(l.error.message)
      else if (p.error) setError(p.error.message)
      else {
        setError(null)
        setLocales(l.data)
        setProductos(p.data)
        if (esAdmin) setLocalId((actual) => actual || l.data[0]?.id || '')
      }
      setCargandoBase(false)
    })
    return () => {
      cancelado = true
    }
  }, [esAdmin])

  const consultarStock = useCallback(async (local: string) => {
    const { data, error: err } = await supabase
      .from('existencias')
      .select('producto_id, cantidad')
      .eq('local_id', local)
    if (err) return { error: err.message }
    return {
      error: null,
      stock: { localId: local, cantidades: Object.fromEntries(data.map((f) => [f.producto_id, f.cantidad])) },
    }
  }, [])

  useEffect(() => {
    if (!localId) return
    let cancelado = false
    consultarStock(localId).then((r) => {
      if (cancelado) return
      setError(r.error)
      if (r.stock) setStock(r.stock)
    })
    return () => {
      cancelado = true
    }
  }, [localId, consultarStock])

  /** Vuelve a consultar las existencias del local activo. */
  const recargarStock = useCallback(async () => {
    if (!localId) return
    const r = await consultarStock(localId)
    if (r.stock) setStock(r.stock)
    else setError(r.error)
  }, [localId, consultarStock])

  const cantidades = stock && stock.localId === localId ? stock.cantidades : null
  const cargandoStock = Boolean(localId) && cantidades === null
  const localActual = locales.find((l) => l.id === localId)
  const sinLocal = !esAdmin && !perfil?.local_id

  return {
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
  }
}
