import { useContext } from 'react'
import { EscanerRemotoContext, type EscanerRemotoValue } from '../escaner/EscanerRemotoContext'

/** Acceso al canal compartido del escáner remoto (un solo canal por pestaña). */
export function useCanalEscaner(): EscanerRemotoValue {
  const ctx = useContext(EscanerRemotoContext)
  if (!ctx) throw new Error('useCanalEscaner debe usarse dentro de EscanerRemotoProvider')
  return ctx
}
