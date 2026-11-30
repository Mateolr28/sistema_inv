// Genera un PDF de ejemplo para revisar la factura de prueba sin navegador.
// Uso: node --experimental-strip-types scripts/ejemplo-factura.ts [ruta-salida.pdf]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generarFacturaPdf, type DatosFactura } from '../src/lib/facturaPdf.ts'

const salida = process.argv[2] ?? path.join(os.tmpdir(), 'claude', 'factura-ejemplo.pdf')

const nombres = [
  'Máscara de pestañas resistente al agua efecto volumen extremo y curvatura duradera 24 horas',
  'Sérum vitamina C',
  'Desmaquillante bifásico',
  'Crema hidratante facial con ácido hialurónico',
  'Labial mate larga duración',
]

// Casos límite: nombre de 120 caracteres, emoji + tabulador
const nombre120 = 'Paleta de sombras profesional con pigmentos de alta fijación acabado satinado y metálico para ojos sensibles edición '.padEnd(120, 'x')
const especiales: Record<number, string> = {
  4: nombre120,
  9: 'Bálsamo labial 🍓 con\ttabulador y fresa',
}

const items: DatosFactura['items'] = Array.from({ length: 45 }, (_, i) => ({
  linea: i + 1,
  nombre: especiales[i] ?? `${nombres[i % nombres.length]}${i % 7 === 0 ? ' edición especial' : ''}`,
  codigo: String(7701000000000 + i * 37),
  cantidad: (i % 4) + 1,
  precioUnitario: 8900 + i * 1350,
}))

const total = items.reduce((s, it) => s + it.cantidad * it.precioUnitario, 0)

const doc = generarFacturaPdf({
  numero: 123,
  fecha: new Date().toISOString(),
  localNombre: 'Sucursal Chapinero Norte, centro comercial de la zona rosa con parqueadero, cafetería y mucho más para toda la familia'.slice(0, 120).padEnd(120, '.'),
  localDireccion: 'Carrera 13 # 63-20, Bogotá, Colombia. Edificio con fachada de ladrillo, torre B, piso 4, oficina 402, frente al parque, junto a la droguería, cerca de la estación de transporte, entrada por el costado norte'.slice(0, 200),
  items,
  total,
})

fs.mkdirSync(path.dirname(salida), { recursive: true })
fs.writeFileSync(salida, Buffer.from(doc.output('arraybuffer')))
console.log(`PDF escrito en ${salida} (${doc.getNumberOfPages()} páginas)`)
