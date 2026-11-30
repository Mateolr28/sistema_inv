import { useEffect, useRef } from 'react'
import type { ReceptorCodigo } from '../escaner/EscanerRemotoContext'
import { useCanalEscaner } from './useCanalEscaner'

/**
 * Registra este componente como receptor de códigos enviados desde el celular mientras esté
 * montado. Si hay varios, recibe el último registrado. El handler siempre es la versión más
 * reciente (ve el estado actual sin volver a registrarse).
 */
export function useCodigoRemoto(handler: ReceptorCodigo) {
  const { registrarReceptor } = useCanalEscaner()
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => registrarReceptor((codigo) => ref.current(codigo)), [registrarReceptor])
}
