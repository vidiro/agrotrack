// Inversiones (tabla amortizaciones) y recuperación de la inversión por finca
import { repartoLabor } from './labores'
import { cosechaFincaId, valorEstimadoCosecha } from './cosecha'
import { esGastoInversion } from './gastos'
import { calendarioCampanas } from './campanas'
import { cobrosPorCosecha, partesCosecha } from './liquidaciones'

// === CATEGORÍAS DE INVERSIÓN ===
// El terreno no se amortiza: es patrimonio, no coste de ninguna campaña.
export const CATEGORIAS_INVERSION = [
  'Terreno', 'Plantación', 'Riego / pozo', 'Construcción', 'Maquinaria', 'Equipo', 'Vehículo', 'Herramienta', 'Otro',
]
export const CATEGORIAS_NO_AMORTIZABLES = ['Terreno']

export function esAmortizable(item) {
  return !CATEGORIAS_NO_AMORTIZABLES.includes(item?.categoria)
}

export function cuotaMensual(item) {
  if (!esAmortizable(item)) return 0
  const importe = parseFloat(item.importe_compra) || 0
  const residual = parseFloat(item.valor_residual) || 0
  const meses = parseInt(item.meses_amortizacion) || 12
  return (importe - residual) / meses
}

// === CAMPAÑAS ===
// La campaña "2025" va del día de inicio de 2024 al mismo día de 2025 (igual que en Informes).
export function campanaDeFecha(fecha, startMonth, startDay) {
  const d = new Date(String(fecha).substring(0, 10) + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return null
  const inicio = new Date(d.getFullYear(), startMonth - 1, startDay)
  return d >= inicio ? d.getFullYear() + 1 : d.getFullYear()
}

const num = (v) => parseFloat(v) || 0

/**
 * Calcula, para cada finca con inversión registrada, cuánto se ha recuperado campaña a campaña.
 *
 * Lo que deja cada campaña = ingresos − costes de labores − gastos.
 *  - Ingresos de cosecha: el cobro registrado en Ingresos; si la cosecha no tiene cobro, su valor estimado.
 *  - Ayudas/subvenciones y gastos sin finca: se reparten por hectáreas.
 *  - Labores con varias fincas: el coste se reparte como en Informes.
 *  - La amortización NO se resta (lo que se recupera es justo la inversión).
 *
 * @returns {Array<{ id_finca, nombre, inversion, items, campanaInicio, campanas, recuperado, pct, media, campanaPago, estado }>}
 */
const numero = (v) => parseFloat(v) || 0

/**
 * Todas las compras de inversión, sin contar dos veces la misma: lo registrado en Inversiones más los gastos
 * de categoría «Inversión» que no estén vinculados a una inversión ni repetidos (misma finca, mismo importe,
 * fechas a menos de un año: la escritura y el pago no siempre van el mismo día).
 */
export function todasLasInversiones({ inversiones = [], gastos = [] }) {
  const vinculados = new Set(inversiones.map(inv => inv.id_gasto).filter(Boolean).map(String))
  const mismaFinca = (a, b) => String(a ?? '') === String(b ?? '')
  const desdeGastos = gastos
    .filter(g => esGastoInversion(g) && !vinculados.has(String(g.id_gasto)))
    .filter(g => !inversiones.some(inv =>
      !inv.id_gasto && mismaFinca(inv.id_finca, g.id_finca) &&
      Math.abs(numero(inv.importe_compra) - numero(g.importe)) < 1 &&
      diasEntre(inv.fecha_compra, g.fecha) <= 366))
    .map(g => ({
      id_finca: g.id_finca, importe_compra: g.importe, fecha_compra: g.fecha,
      descripcion: g.concepto || 'Gasto de inversión', categoria: 'Inversión (Gastos)', origen: 'gasto',
    }))
  return [...inversiones, ...desdeGastos]
}

/**
 * Inversiones de un período: lo comprado (importe completo) y lo amortizado (la parte que corresponde
 * a esos días). El terreno no se amortiza.
 */
export function inversionesDelPeriodo({ inversiones = [], gastos = [] }, inicio, fin) {
  const d = (f) => new Date(`${String(f || '').substring(0, 10)}T00:00:00`)
  const todas = todasLasInversiones({ inversiones, gastos })
  const compradas = todas.filter(inv => { const x = d(inv.fecha_compra); return x >= inicio && x < fin })
  const diaMs = 86400000
  const mesDias = 365.25 / 12
  const amortizadas = []
  for (const inv of inversiones) { // solo lo de Inversiones tiene plazo de amortización
    if (!esAmortizable(inv)) continue
    const ini = d(inv.fecha_compra)
    if (Number.isNaN(ini.getTime())) continue
    const meses = parseInt(inv.meses_amortizacion) || 12
    const finAm = new Date(ini.getTime() + meses * mesDias * diaMs)
    const desde = Math.max(ini.getTime(), inicio.getTime())
    const hasta = Math.min(finAm.getTime(), fin.getTime())
    if (hasta <= desde) continue
    const importe = cuotaMensual(inv) * ((hasta - desde) / diaMs / mesDias)
    if (importe > 0.005) amortizadas.push({ ...inv, importe })
  }
  return {
    compradas,
    totalComprado: compradas.reduce((s, x) => s + numero(x.importe_compra), 0),
    amortizadas,
    totalAmortizado: Math.round(amortizadas.reduce((s, x) => s + x.importe, 0) * 100) / 100,
  }
}

const diasEntre = (a, b) => {
  const x = new Date(`${String(a || '').substring(0, 10)}T00:00:00`); const y = new Date(`${String(b || '').substring(0, 10)}T00:00:00`)
  if (Number.isNaN(x.getTime()) || Number.isNaN(y.getTime())) return 0 // sin fecha: basta con finca e importe
  return Math.abs(x - y) / 86400000
}

export function calcRecuperacion({
  fincas = [], inversiones = [], labores = [], cosechas = [], gastos = [], ingresos = [],
  params = [], destinos = [], preciosDestino = [], personal = [], maquinaria = [], precioGasoil = 0,
  startMonth = 9, startDay = 15, hoy = new Date(),
}) {
  // Fechas de inicio reales de cada campaña (Ajustes); si no hay, el día y mes por defecto
  const cal = calendarioCampanas([
    { clave: 'campana_mes_inicio', valor: startMonth },
    { clave: 'campana_dia_inicio', valor: startDay },
    ...(params || []).filter(p => String(p.clave || '').startsWith('campana_inicio_')),
  ])
  const campanaActual = cal.campanaDe(hoy)
  const campana = (fecha) => (fecha ? cal.campanaDe(fecha) : null)

  // Hectáreas para repartir lo que no es de ninguna finca
  const haTotal = fincas.reduce((s, f) => s + num(f.superficie_total_ha), 0)
  const cuotaHa = (idFinca) => {
    if (haTotal <= 0) return 0
    const f = fincas.find(x => String(x.id_finca) === String(idFinca))
    return num(f?.superficie_total_ha) / haTotal
  }

  // Cobros registrados por cosecha: los atados a una cosecha y los cobros por destino, repartidos por kilos
  const cobradoPorCosecha = cobrosPorCosecha(ingresos, cosechas, campana)

  // Inversiones de cada finca = lo registrado en Inversiones + gastos «Inversión» sin repetir
  const todas = todasLasInversiones({ inversiones, gastos }).filter(inv => inv.id_finca != null && inv.id_finca !== '')

  const fincasConInversion = fincas.filter(f => todas.some(inv => String(inv.id_finca) === String(f.id_finca)))

  return fincasConInversion.map(finca => {
    const id = String(finca.id_finca)
    const items = todas.filter(inv => String(inv.id_finca) === id)
    const inversion = items.reduce((s, inv) => s + num(inv.importe_compra), 0)
    const fechas = items.map(inv => inv.fecha_compra).filter(Boolean).sort()
    const campanaInicio = fechas.length ? campana(fechas[0]) : campanaActual

    const porCampana = new Map()
    const fila = (c) => {
      if (!porCampana.has(c)) porCampana.set(c, { campana: c, ingresos: 0, estimado: 0, ayudas: 0, costes: 0, gastos: 0 })
      return porCampana.get(c)
    }
    const dentro = (c) => c != null && c >= campanaInicio && c <= campanaActual

    // Cosechas de la finca: cobro real o valor estimado
    for (const c of cosechas) {
      if (cosechaFincaId(c) !== id) continue
      const camp = campana(c.fecha)
      if (!dentro(camp)) continue
      const cobro = cobradoPorCosecha.get(String(c.id_cosecha))
      const estimado = () => valorEstimadoCosecha(c, { params, destinos, preciosDestino })
      if (!cobro) { fila(camp).estimado += estimado(); continue }
      fila(camp).ingresos += cobro.euros
      // Si solo se ha cobrado una parte (p. ej. el perdigón), el resto sigue como estimado
      const kgTotal = partesCosecha(c).reduce((s, p) => s + p.kg, 0)
      const sinCobrar = kgTotal > 0 ? Math.max(0, 1 - cobro.kgCubiertos / kgTotal) : 0
      if (sinCobrar > 0.001) fila(camp).estimado += estimado() * sinCobrar
    }

    // Ayudas / subvenciones: por hectáreas
    for (const i of ingresos) {
      if (i.id_cosecha || i.origen !== 'Ayuda') continue
      const camp = campana(i.fecha)
      if (!dentro(camp)) continue
      fila(camp).ayudas += num(i.cantidad) * cuotaHa(id)
    }

    // Costes de labores
    for (const l of labores) {
      const r = repartoLabor(l, { personal, maquinaria, precioGasoil }).get(id)
      if (!r) continue
      const camp = campana(l.fecha)
      if (!dentro(camp)) continue
      fila(camp).costes += r.total
    }

    // Gastos: de la finca, o generales repartidos por hectáreas
    for (const g of gastos) {
      if (esGastoInversion(g)) continue // es inversión, no coste de la campaña
      const camp = campana(g.fecha)
      if (!dentro(camp)) continue
      if (g.id_finca != null && g.id_finca !== '') {
        if (String(g.id_finca) === id) fila(camp).gastos += num(g.importe)
      } else {
        fila(camp).gastos += num(g.importe) * cuotaHa(id)
      }
    }

    // Serie de campañas (incluye las que no tuvieron movimientos)
    // Recuperado = solo dinero real (cobros y ayudas menos costes y gastos).
    // Lo que falta por cobrar de las cosechas va aparte (pendiente) y solo se usa para la previsión.
    const campanas = []
    let acumulado = 0
    let acumuladoPrevisto = 0
    let pendiente = 0
    for (let c = campanaInicio; c <= campanaActual; c++) {
      const r = porCampana.get(c) || { campana: c, ingresos: 0, estimado: 0, ayudas: 0, costes: 0, gastos: 0 }
      const neto = r.ingresos + r.ayudas - r.costes - r.gastos
      acumulado += neto
      acumuladoPrevisto += neto + r.estimado
      pendiente += r.estimado
      campanas.push({ ...r, neto, netoPrevisto: neto + r.estimado, acumulado, acumuladoPrevisto, enCurso: c === campanaActual })
    }

    const recuperado = acumulado
    const pct = inversion > 0 ? Math.max(0, recuperado / inversion) : 0
    const totales = campanas.reduce((t, c) => ({
      cobrado: t.cobrado + c.ingresos, ayudas: t.ayudas + c.ayudas, costes: t.costes + c.costes, gastos: t.gastos + c.gastos,
    }), { cobrado: 0, ayudas: 0, costes: 0, gastos: 0 })

    // Previsión: media de las últimas 3 campañas cerradas (o la actual si no hay cerradas)
    const cerradas = campanas.filter(c => !c.enCurso)
    const base = (cerradas.length ? cerradas : campanas).slice(-3)
    const media = base.length ? base.reduce((s, c) => s + c.netoPrevisto, 0) / base.length : 0

    let estado, campanaPago = null
    if (inversion <= 0) {
      estado = 'sin_inversion'
    } else if (recuperado >= inversion) {
      estado = 'recuperada'
      campanaPago = campanas.find(c => c.acumulado >= inversion)?.campana ?? campanaActual
    } else if (media > 0) {
      estado = 'en_curso'
      // Se proyecta desde la última campaña cerrada: la actual cuenta como una campaña más de previsión
      const acumCerrado = cerradas.length ? cerradas[cerradas.length - 1].acumuladoPrevisto : 0
      campanaPago = Math.max(campanaActual, campanaActual - 1 + Math.ceil((inversion - acumCerrado) / media))
    } else {
      estado = 'no_recupera'
    }

    return {
      id_finca: finca.id_finca, nombre: finca.nombre, inversion, items, campanaInicio,
      campanas, recuperado, pendiente, totales, pct, media, campanaPago, estado,
    }
  })
}
