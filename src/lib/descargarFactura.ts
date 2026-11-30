import { supabase } from './supabase'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MENSAJE_NO_ENCONTRADA = 'No se encontró la venta o no tienes acceso'

/**
 * Consulta la venta, genera la factura de prueba en PDF y la descarga. jsPDF se carga solo al usarla.
 * Si `signal` se aborta (p. ej. el componente se desmontó), no se guarda el archivo.
 */
export async function descargarFactura(ventaId: string, signal?: AbortSignal): Promise<void> {
  if (!UUID.test(ventaId)) throw new Error(MENSAJE_NO_ENCONTRADA)

  const { data, error } = await supabase
    .from('ventas')
    .select(
      'id, numero, fecha, total, local_nombre, local_direccion, venta_items(linea, cantidad, precio_unitario, nombre_producto, codigo_barras)',
    )
    .eq('id', ventaId)
    .maybeSingle()

  if (error || !data) {
    if (error) console.error('Error al consultar la venta para la factura:', error)
    throw new Error(MENSAJE_NO_ENCONTRADA)
  }
  if (signal?.aborted) return

  const { generarFacturaPdf } = await import('./facturaPdf.ts')
  if (signal?.aborted) return
  const items = [...data.venta_items].sort((a, b) => a.linea - b.linea)
  const doc = generarFacturaPdf({
    numero: data.numero,
    fecha: data.fecha,
    localNombre: data.local_nombre,
    localDireccion: data.local_direccion,
    items: items.map((i) => ({
      linea: i.linea,
      nombre: i.nombre_producto,
      codigo: i.codigo_barras,
      cantidad: i.cantidad,
      precioUnitario: i.precio_unitario,
    })),
    total: data.total,
  })
  if (signal?.aborted) return
  doc.save(`factura-prueba-${String(data.numero).padStart(6, '0')}.pdf`)
}
