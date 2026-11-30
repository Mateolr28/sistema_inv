/** Dispositivo táctil como principal (celular o tableta): puntero "grueso". */
export function esTactil(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

/** Pantalla de inicio según el dispositivo: el celular va directo al modo escáner. */
export function rutaInicial(): string {
  return esTactil() ? '/escaner' : '/vender'
}
