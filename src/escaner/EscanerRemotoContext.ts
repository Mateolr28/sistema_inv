import { createContext } from 'react'

export type RolEscaner = 'celular' | 'pc'
export type EstadoCanal = 'conectando' | 'conectado' | 'error'
export type ResultadoCodigo = { ok: boolean; mensaje: string }
/** `sinConfirmar`: venció la espera sin respuesta del PC; la acción pudo haberse aplicado. */
export type EnvioResultado = ResultadoCodigo & { sinConfirmar?: boolean }
export type ReceptorCodigo = (codigo: string) => ResultadoCodigo

export type EscanerRemotoValue = {
  rol: RolEscaner
  estado: EstadoCanal
  /** PC: hay un celular conectado. Celular: hay un PC conectado. */
  otroLadoConectado: boolean
  /**
   * Celular: envía un código al PC activo y espera su resultado. A los 7 s resuelve con
   * `sinConfirmar`; si la respuesta llega después (hasta 30 s) se avisa con `alTardar`.
   */
  enviarCodigo: (codigo: string, alTardar?: (r: ResultadoCodigo) => void) => Promise<EnvioResultado>
  /** PC: registra un receptor (el último registrado recibe). Devuelve la función para quitarlo. */
  registrarReceptor: (receptor: ReceptorCodigo) => () => void
}

export const EscanerRemotoContext = createContext<EscanerRemotoValue | null>(null)
