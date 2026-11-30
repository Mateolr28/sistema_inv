import { useEffect, useState, type FormEvent } from 'react'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from '../components/ui'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'

export default function Locales() {
  const [locales, setLista] = useState<Tables<'locales'>[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [direccion, setDireccion] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let cancelado = false
    supabase
      .from('locales')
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErrorForm(null)
    setExito(null)
    const n = nombre.trim()
    if (!n) {
      setErrorForm('El nombre es obligatorio')
      return
    }
    const d = direccion.trim()
    if (n.length > 120) {
      setErrorForm('El nombre no puede superar los 120 caracteres')
      return
    }
    if (d.length > 200) {
      setErrorForm('La dirección no puede superar los 200 caracteres')
      return
    }
    setGuardando(true)
    const { error } = await supabase
      .from('locales')
      .insert({ nombre: n, direccion: d || null })
    setGuardando(false)
    if (error) {
      setErrorForm(error.code === '23514' ? 'Algún dato supera los límites permitidos' : error.message)
      return
    }
    setNombre('')
    setDireccion('')
    setExito(`Local "${n}" creado`)
    setRecarga((r) => r + 1)
  }

  return (
    <>
      <h1 className="text-xl font-bold">Locales</h1>

      <Tarjeta titulo="Nuevo local">
        <form onSubmit={onSubmit} className="space-y-3">
          <Campo etiqueta="Nombre *">
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={120} className={inputClass} />
          </Campo>
          <Campo etiqueta="Dirección (opcional)">
            <input value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={200} className={inputClass} />
          </Campo>
          {errorForm && <Mensaje tipo="error">{errorForm}</Mensaje>}
          {exito && <Mensaje tipo="exito">{exito}</Mensaje>}
          <button type="submit" disabled={guardando} className={buttonClass}>
            {guardando ? 'Guardando...' : 'Crear local'}
          </button>
        </form>
      </Tarjeta>

      <Tarjeta titulo="Lista de locales">
        {cargando ? (
          <Cargando />
        ) : errorLista ? (
          <Mensaje tipo="error">{errorLista}</Mensaje>
        ) : locales.length === 0 ? (
          <p className="text-sm text-slate-500">Aún no hay locales.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {locales.map((l) => (
              <li key={l.id} className="py-2">
                <div className="font-medium">{l.nombre}</div>
                <div className="text-sm text-slate-500">{l.direccion ?? 'Sin dirección'}</div>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
    </>
  )
}
