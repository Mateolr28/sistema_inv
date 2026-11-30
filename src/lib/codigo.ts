/**
 * Normaliza un código de barras leído por cámara, lector USB o teclado.
 * Debe coincidir con privado.normalizar_codigo en la base de datos (migración 0010):
 *  - quita espacios y caracteres de control de los extremos (lectores USB envían \r o \t);
 *  - un UPC-A de 12 dígitos se convierte a EAN-13 anteponiendo '0', porque la cámara (ZXing)
 *    entrega 12 dígitos y muchos lectores USB entregan 13 para el mismo producto.
 */
export function normalizarCodigo(texto: string): string {
  // eslint-disable-next-line no-control-regex
  const limpio = texto.replace(/^[\s\x00-\x1F\x7F]+|[\s\x00-\x1F\x7F]+$/g, '')
  return /^\d{12}$/.test(limpio) ? `0${limpio}` : limpio
}
