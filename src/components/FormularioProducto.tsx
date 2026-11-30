import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useCodigoRemoto } from '../hooks/useCodigoRemoto'
import { esTactil } from '../lib/dispositivo'
import { normalizarCodigo } from '../lib/codigo'
import { supabase } from '../lib/supabase'
import type { Tables } from '../types/db'
import { buttonClass, Campo, Cargando, inputClass, Mensaje, Tarjeta } from './ui'

// La librería de escaneo pesa ~500 kB: se carga solo cuando se muestra el escáner.
const EscanerCamara = lazy(() => import('./EscanerCamara'))

interface Props {
  productos: Tables<'productos'>[]
  locales: Tables<'locales'>[]
  /** Código con el que se abre el formulario (por ejemplo desde `?codigo=`). */
  codigoInicial?: string
  /** Los productos aún se están cargando (el código remoto se rechaza hasta tenerlos). */
  cargando?: boolean
  /** Se llama tras crear el producto, para recargar la lista. */
  onCreado: () => void
}

const CANTIDAD_MAX = 100000


export default function FormularioProducto({ productos, locales, codigoInicial = '', cargando = false, onCreado }: Props) {
  const [codigo, setCodigo] = useState(normalizarCodigo(codigoInicial))
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  const [cantidad, setCantidad] = useState('0')
  const [localElegido, setLocalElegido] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const enviandoRef = useRef(false)
  const codigoRef = useRef<HTMLInputElement>(null)
  const nombreRef = useRef<HTMLInputElement>(null)

  // Por defecto el primer local; si la usuaria elige otro, se conserva.
  const localId = locales.some((l) => l.id === localElegido) ? localElegido : (locales[0]?.id ?? '')

  const c = normalizarCodigo(codigo)
  const existente = c ? productos.find((p) => p.codigo_barras === c) : undefined
  const cant = Number(cantidad)

  // Con ?codigo=XXXX el formulario abre con el foco en Nombre
  useEffect(() => {
    if (codigoInicial) nombreRef.current?.focus()
  }, [codigoInicial])

  // Un código nuevo en la URL (misma página) reemplaza el del campo
  const [codigoPrevio, setCodigoPrevio] = useState(codigoInicial)
  if (codigoInicial !== codigoPrevio) {
    setCodigoPrevio(codigoInicial)
    if (codigoInicial) setCodigo(normalizarCodigo(codigoInicial))
  }

  function alLeerCodigo(leido: string): { ok: boolean; mensaje: string } {
    const limpio = normalizarCodigo(leido)
    setCodigo(limpio)
    setErrorForm(null)
    setExito(null)
    nombreRef.current?.focus()
    const ya = productos.find((p) => p.codigo_barras === limpio)
    return ya
      ? { ok: false, mensaje: `Ya existe un producto con el código ${limpio}: ${ya.nombre}` }
      : { ok: true, mensaje: `Código ${limpio} cargado en el formulario` }
  }

  // Código enviado desde el celular: misma función que la cámara local
  useCodigoRemoto((c) =>
    cargando ? { ok: false, mensaje: 'Cargando datos, vuelve a escanear' } : alLeerCodigo(c),
  )

  function onKeyDownCodigo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    setCodigo(normalizarCodigo(codigo))
    nombreRef.current?.focus()
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (enviandoRef.current) return
    setErrorForm(null)
    setExito(null)
    const n = nombre.trim()
    const p = Number(precio)
    if (!c) return setErrorForm('El código de barras es obligatorio')
    if (existente) return setErrorForm(`Ya existe: ${existente.nombre}`)
    if (!n) return setErrorForm('El nombre es obligatorio')
    if (n.length > 120) return setErrorForm('El nombre no puede superar los 120 caracteres')
    if (c.length > 64) return setErrorForm('El código de barras no puede superar los 64 caracteres')
    if (!/^[!-~]+$/.test(c)) {
      return setErrorForm('El código de barras solo puede tener letras, números y símbolos, sin espacios')
    }
    if (precio.trim() === '' || !Number.isFinite(p) || p < 0) {
      return setErrorForm('El precio debe ser un número mayor o igual a 0')
    }
    if (!Number.isInteger(p)) return setErrorForm('El precio debe ser en pesos enteros, sin centavos')
    if (cantidad.trim() === '' || !Number.isInteger(cant) || cant < 0 || cant > CANTIDAD_MAX) {
      return setErrorForm(`La cantidad inicial debe ser un entero entre 0 y ${CANTIDAD_MAX}`)
    }
    if (cant > 0 && !localId) return setErrorForm('Selecciona el local del stock inicial')

    enviandoRef.current = true
    setGuardando(true)
    try {
      const { error } = await supabase.rpc('crear_producto', {
        p_nombre: n,
        p_codigo: c,
        p_precio: p,
        p_local: cant > 0 ? localId : undefined,
        p_cantidad: cant,
      })
      if (error) {
        setErrorForm(error.code === '23514' ? 'Algún dato supera los límites permitidos' : error.message)
        return
      }
      const nombreLocal = locales.find((l) => l.id === localId)?.nombre ?? ''
      setExito(`Producto creado: ${n}${cant > 0 ? ` · ${cant} unidades en ${nombreLocal}` : ''}`)
      setCodigo('')
      setNombre('')
      setPrecio('')
      setCantidad('0')
      setLocalElegido(localId)
      onCreado()
      // En táctiles enfocar abriría el teclado sin querer: ahí se usa el botón Escanear
      if (!esTactil()) codigoRef.current?.focus()
    } finally {
      enviandoRef.current = false
      setGuardando(false)
    }
  }

  return (
    <Tarjeta titulo="Nuevo producto">
      <form onSubmit={onSubmit} className="space-y-3">
        <Campo etiqueta="Código de barras *">
          <input
            ref={codigoRef}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            onKeyDown={onKeyDownCodigo}
            placeholder="Escanea o escribe el código"
            inputMode="numeric"
            autoComplete="off"
            maxLength={64}
            className={inputClass}
          />
        </Campo>
        <Suspense fallback={<Cargando texto="Cargando escáner..." />}>
          <EscanerCamara onCodigo={alLeerCodigo} cerrarAlLeer etiqueta="Escanear" />
        </Suspense>
        {c && !/^[!-~]+$/.test(c) && (
          <Mensaje tipo="error">El código de barras solo puede tener letras, números y símbolos, sin espacios</Mensaje>
        )}
        {existente && <Mensaje tipo="error">Ya existe: {existente.nombre}</Mensaje>}
        <Campo etiqueta="Nombre *">
          <input
            ref={nombreRef}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={120}
            autoComplete="off"
            className={inputClass}
          />
        </Campo>
        <Campo etiqueta="Precio (COP) *">
          <input
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            className={inputClass}
          />
        </Campo>
        <Campo etiqueta="Cantidad inicial">
          <input
            type="number"
            min={0}
            max={CANTIDAD_MAX}
            step={1}
            inputMode="numeric"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className={inputClass}
          />
        </Campo>
        <Campo etiqueta={cant > 0 ? 'Local del stock inicial *' : 'Local del stock inicial'}>
          <select value={localId} onChange={(e) => setLocalElegido(e.target.value)} className={inputClass}>
            {locales.length === 0 && <option value="">No hay locales</option>}
            {locales.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        </Campo>
        {errorForm && <Mensaje tipo="error">{errorForm}</Mensaje>}
        {exito && <Mensaje tipo="exito">{exito}</Mensaje>}
        <button type="submit" disabled={guardando || Boolean(existente)} className={`${buttonClass} min-h-11`}>
          {guardando ? 'Guardando...' : 'Crear producto'}
        </button>
      </form>
    </Tarjeta>
  )
}
