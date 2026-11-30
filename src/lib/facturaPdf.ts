import { GState, jsPDF } from 'jspdf'
// Extensión .ts explícita para que Node pueda ejecutar este módulo (scripts/ejemplo-factura.ts).
import { formatoMoneda } from './formato.ts'

export interface DatosFactura {
  numero: number
  /** Fecha ISO */
  fecha: string
  localNombre: string
  localDireccion: string | null
  items: { linea: number; nombre: string; codigo: string; cantidad: number; precioUnitario: number }[]
  total: number
}

const LEYENDA = 'DOCUMENTO DE PRUEBA, SIN VALIDEZ FISCAL'

// Carta en mm
const ANCHO = 215.9
const ALTO = 279.4
const MARGEN = 15
const DERECHA = ANCHO - MARGEN
const LIMITE_Y = 258 // por debajo va el pie

// Columnas de la tabla: x de inicio (texto alineado a la izquierda) o x final (alineado a la derecha)
const COL_NUM = MARGEN + 2
const COL_PROD = MARGEN + 12
const ANCHO_PROD = 88
const COL_CANT = MARGEN + 122 // borde derecho
const COL_PRECIO = MARGEN + 152 // borde derecho
const COL_SUBTOTAL = DERECHA - 2 // borde derecho

const ALTO_LINEA = 4.6 // mm por línea de texto de 10 pt

/** Jspdf con helvetica solo soporta WinAnsi: se normalizan espacios especiales y se descarta lo que no sea Latin-1. */
function limpiar(texto: string): string {
  return texto
    .replace(/\s+/g, ' ')
    .replace(/[\u2000-\u200B\u202F\u205F]/g, ' ')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/gu, '?')
    .trim()
}

const ELIPSIS = '…' // está en WinAnsi (0x85)

/** Parte el texto en líneas de `ancho` mm y deja como máximo `max`; si corta, la última termina en elipsis. */
function lineasLimitadas(doc: jsPDF, texto: string, ancho: number, max: number): string[] {
  const lineas = doc.splitTextToSize(texto, ancho) as string[]
  if (lineas.length <= max) return lineas
  const res = lineas.slice(0, max)
  let ultima = res[max - 1].trimEnd()
  while (ultima.length > 0 && doc.getTextWidth(ultima + ELIPSIS) > ancho) ultima = ultima.slice(0, -1).trimEnd()
  res[max - 1] = ultima + ELIPSIS
  return res
}

/** Recorta una sola línea a `ancho` mm (sin elipsis). */
function recortarAncho(doc: jsPDF, texto: string, ancho: number): string {
  let t = texto
  while (t.length > 0 && doc.getTextWidth(t) > ancho) t = t.slice(0, -1)
  return t
}

function moneda(valor: number): string {
  return limpiar(formatoMoneda(valor))
}

function fechaHora(iso: string): string {
  return limpiar(
    new Date(iso).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Bogota' }),
  )
}

export function generarFacturaPdf(datos: DatosFactura): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const numero = String(datos.numero).padStart(6, '0')

  doc.setProperties({
    title: `Factura de prueba ${numero}`,
    subject: LEYENDA,
    creator: 'Inventario Demo',
  })

  let y = MARGEN

  // Recuadro de aviso (solo primera página)
  doc.setDrawColor(200, 30, 30)
  doc.setFillColor(254, 242, 242)
  doc.setLineWidth(0.8)
  doc.roundedRect(MARGEN, y, DERECHA - MARGEN, 20, 2, 2, 'FD')
  doc.setTextColor(200, 30, 30)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text(LEYENDA, ANCHO / 2, y + 9, { align: 'center' })
  doc.setFontSize(11)
  doc.text('No es una factura electrónica DIAN', ANCHO / 2, y + 16, { align: 'center' })
  y += 30

  // Encabezado
  doc.setTextColor(30, 41, 59)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text('Inventario Demo', MARGEN, y)
  doc.setFontSize(13)
  doc.text(`Factura de prueba N.º ${numero}`, DERECHA, y, { align: 'right' })
  y += 8

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  doc.text(`Fecha: ${fechaHora(datos.fecha)}`, MARGEN, y)
  y += 5.5
  const local = lineasLimitadas(doc, `Local: ${limpiar(datos.localNombre)}`, DERECHA - MARGEN, 2)
  doc.text(local, MARGEN, y)
  y += local.length * ALTO_LINEA + 1
  if (datos.localDireccion) {
    const dir = lineasLimitadas(doc, `Dirección: ${limpiar(datos.localDireccion)}`, DERECHA - MARGEN, 3)
    doc.text(dir, MARGEN, y)
    y += dir.length * ALTO_LINEA + 1
  }
  y += 5

  function encabezadoTabla() {
    doc.setFillColor(226, 232, 240)
    doc.rect(MARGEN, y, DERECHA - MARGEN, 8, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(30, 41, 59)
    doc.text('#', COL_NUM, y + 5.4)
    doc.text('Producto', COL_PROD, y + 5.4)
    doc.text('Cant.', COL_CANT, y + 5.4, { align: 'right' })
    doc.text('Precio unitario', COL_PRECIO, y + 5.4, { align: 'right' })
    doc.text('Subtotal', COL_SUBTOTAL, y + 5.4, { align: 'right' })
    y += 8
  }

  encabezadoTabla()

  const ESPACIO_TOTAL = 16 // alto que ocupa el total bajo la última fila

  if (datos.items.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(120, 130, 145)
    doc.text('Sin productos', COL_PROD, y + 6)
    y += 10
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.2)
    doc.line(MARGEN, y, DERECHA, y)
  }

  datos.items.forEach((it, idx) => {
    const esUltima = idx === datos.items.length - 1
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const nombre = lineasLimitadas(doc, limpiar(it.nombre), ANCHO_PROD, 3)
    const alto = nombre.length * ALTO_LINEA + 4.2 + 2.4 // nombre + línea del código + relleno

    // La última fila debe quedar en la misma página que el total
    if (y + alto + (esUltima ? ESPACIO_TOTAL : 0) > LIMITE_Y) {
      doc.addPage()
      y = MARGEN
      encabezadoTabla()
    }

    // Restablece el estado tipográfico: el encabezado repetido deja la fuente en negrita
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    const base = y + 5
    doc.setTextColor(30, 41, 59)
    doc.text(String(it.linea), COL_NUM, base)
    doc.text(nombre, COL_PROD, base)
    doc.text(String(it.cantidad), COL_CANT, base, { align: 'right' })
    doc.text(moneda(it.precioUnitario), COL_PRECIO, base, { align: 'right' })
    doc.text(moneda(it.precioUnitario * it.cantidad), COL_SUBTOTAL, base, { align: 'right' })

    doc.setFontSize(8)
    doc.setTextColor(120, 130, 145)
    doc.text(recortarAncho(doc, limpiar(it.codigo), ANCHO_PROD), COL_PROD, base + (nombre.length - 1) * ALTO_LINEA + 3.6)

    y += alto
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.2)
    doc.line(MARGEN, y, DERECHA, y)
  })

  y += 8
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(30, 41, 59)
  doc.text('Total', COL_PRECIO - 30, y)
  doc.text(moneda(datos.total), COL_SUBTOTAL, y, { align: 'right' })

  // Marca de agua y pie en cada página (ya se conoce el total de páginas)
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)

    doc.saveGraphicsState()
    doc.setGState(new GState({ opacity: 0.15 }))
    doc.setTextColor(220, 38, 38)
    doc.setFont('helvetica', 'bold')
    const lineas = ['DOCUMENTO DE PRUEBA', 'SIN VALIDEZ FISCAL']
    const ang = 40 // grados, sentido antihorario
    const rad = (ang * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    // Tamaño de fuente: el recuadro girado (línea más ancha + 2 líneas de alto) debe caber con margen
    doc.setFontSize(100)
    const ancho100 = Math.max(...lineas.map((l) => doc.getTextWidth(l)))
    const mmPorPt = 25.4 / 72
    const maxAncho = ANCHO - 2 * 22
    const fuente = Math.min(60, maxAncho / ((ancho100 / 100) * cos + mmPorPt * 2.4 * sin))
    doc.setFontSize(fuente)
    const interlineado = fuente * mmPorPt * 1.2
    const mitadMayuscula = fuente * mmPorPt * 0.36
    lineas.forEach((linea, i) => {
      // desplazamiento perpendicular al texto (positivo = hacia arriba de la línea) y centrado vertical
      const desp = ((lineas.length - 1) / 2 - i) * interlineado - mitadMayuscula
      const w = doc.getTextWidth(linea)
      // jsPDF rota desde el inicio del texto: se calcula el inicio para que el centro caiga en el de la hoja
      const x = ANCHO / 2 - (w / 2) * cos - desp * sin
      const y = ALTO / 2 + (w / 2) * sin - desp * cos
      doc.text(linea, x, y, { angle: ang })
    })
    doc.restoreGraphicsState()

    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.2)
    doc.line(MARGEN, 266, DERECHA, 266)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text('Documento generado por una aplicación de demostración con datos ficticios.', MARGEN, 271)
    doc.text(`Página ${p} de ${paginas}`, DERECHA, 271, { align: 'right' })
  }

  return doc
}
