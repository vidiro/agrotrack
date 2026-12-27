// Un préstamo o crédito no es un ingreso: es dinero que hay que devolver.
// Se apunta en Ingresos con origen «Préstamo» (o con «préstamo»/«crédito» en el concepto, para los apuntes antiguos)
// y queda fuera de ingresos, beneficios y recuperación; se informa aparte como financiación.
export const ORIGEN_PRESTAMO = 'Préstamo'

export function esFinanciacion(i) {
  if (!i) return false
  if (i.origen === ORIGEN_PRESTAMO) return true
  if (i.origen === 'Cosecha' || i.origen === 'Ayuda') return false
  return /\b(pr[eé]stamo|cr[eé]dito|hipoteca|financiaci[oó]n)\b/i.test(`${i.concepto || ''} ${i.observaciones || ''}`)
}

/** Solo los ingresos de verdad (sin préstamos) */
export const sinFinanciacion = (lista = []) => lista.filter(i => !esFinanciacion(i))
