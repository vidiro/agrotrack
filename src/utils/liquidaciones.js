// Cobros de cosecha por destino: lo que paga la almazara, el molino o la bodega por un producto
// (perdigón, manzanilla, uva…) de una campaña, sumando todas las entregas de ese producto.
// El cobro se reparte entre las cosechas (y sus fincas) según los kilos de cada una.

/** Texto comparable: sin mayúsculas, tildes ni espacios sobrantes */
export const normal = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ')
const num = (v) => parseFloat(v) || 0

const esOlivar = (c) => /olivar/i.test(c?.cultivo || '')
const esVina = (c) => /vi[ñn]a/i.test(c?.cultivo || '')

/**
 * Productos de una cosecha con sus kilos. Olivar: el perdigón aparte de la aceituna (por variedad).
 * Viña: la uva por variedad.
 * @returns {Array<{ producto: string, kg: number }>}
 */
export function partesCosecha(c) {
  const partes = []
  const variedad = String(c?.variedad || '').trim()
  if (esOlivar(c) && num(c.kg_perdigon) > 0) partes.push({ producto: 'Perdigón', kg: num(c.kg_perdigon) })
  if (num(c?.kg) > 0) {
    const base = esVina(c) && !esOlivar(c) ? (variedad ? `Uva ${variedad}` : 'Uva') : (variedad || 'Aceituna')
    partes.push({ producto: base.charAt(0).toUpperCase() + base.slice(1), kg: num(c.kg) })
  }
  return partes
}

/** ¿Es un cobro por destino (y no uno antiguo atado a una sola cosecha)? */
export const esCobroPorDestino = (i) => !!(i && i.destino && i.producto && !i.id_cosecha)

/**
 * Entregas de una campaña agrupadas por destino y producto.
 * @param {Function} campanaDe - fecha → número de campaña
 * @returns {Array<{ destino, producto, kg, entregas: Array<{ c, kg }> }>} ordenado por destino y kilos
 */
export function entregasPorDestino(cosechas = [], campana, campanaDe) {
  const grupos = new Map()
  for (const c of cosechas) {
    if (!c?.destino) continue
    if (campana != null && campanaDe(c.fecha) !== Number(campana)) continue
    for (const p of partesCosecha(c)) {
      const k = `${normal(c.destino)}|${normal(p.producto)}`
      if (!grupos.has(k)) grupos.set(k, { destino: c.destino, producto: p.producto, kg: 0, entregas: [] })
      const g = grupos.get(k)
      g.kg += p.kg
      g.entregas.push({ c, kg: p.kg })
    }
  }
  return [...grupos.values()].sort((a, b) => a.destino.localeCompare(b.destino, 'es') || b.kg - a.kg)
}

/** Entregas que paga un cobro por destino */
export function entregasDeCobro(ing, cosechas = [], campanaDe) {
  if (!esCobroPorDestino(ing)) return []
  const camp = ing.campana != null && ing.campana !== '' ? Number(ing.campana) : campanaDe(ing.fecha)
  const k = `${normal(ing.destino)}|${normal(ing.producto)}`
  const g = entregasPorDestino(cosechas, camp, campanaDe).find(x => `${normal(x.destino)}|${normal(x.producto)}` === k)
  return g ? g.entregas : []
}

/**
 * Lo cobrado por cada cosecha, juntando los cobros antiguos (atados a una cosecha) y los cobros por destino
 * (repartidos por kilos). kgCubiertos dice cuántos kilos de la cosecha tienen ya cobro.
 * @returns {Map<string, { euros: number, kgCubiertos: number }>}
 */
export function cobrosPorCosecha(ingresos = [], cosechas = [], campanaDe) {
  const mapa = new Map()
  const sumar = (id, euros, kg) => {
    const k = String(id)
    const v = mapa.get(k) || { euros: 0, kgCubiertos: 0 }
    v.euros += euros
    v.kgCubiertos += kg
    mapa.set(k, v)
  }
  // Para no contar dos veces los kilos de una misma parte con varios pagos (anticipo + liquidación)
  const cubiertas = new Set()
  for (const i of ingresos) {
    if (i.id_cosecha) {
      const c = cosechas.find(x => String(x.id_cosecha) === String(i.id_cosecha))
      const kg = c ? partesCosecha(c).reduce((s, p) => s + p.kg, 0) : 0
      const clave = `${i.id_cosecha}|todo`
      sumar(i.id_cosecha, num(i.cantidad), cubiertas.has(clave) ? 0 : kg)
      cubiertas.add(clave)
      continue
    }
    const entregas = entregasDeCobro(i, cosechas, campanaDe)
    const total = entregas.reduce((s, e) => s + e.kg, 0)
    if (!total) continue
    for (const e of entregas) {
      const clave = `${e.c.id_cosecha}|${normal(i.producto)}`
      sumar(e.c.id_cosecha, num(i.cantidad) * e.kg / total, cubiertas.has(clave) ? 0 : e.kg)
      cubiertas.add(clave)
    }
  }
  return mapa
}

/** «0,67 €/kg» */
export function precioKg(euros, kg) {
  const e = num(euros); const k = num(kg)
  if (!e || !k) return ''
  return `${(e / k).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} €/kg`
}

/** Campaña de un ingreso: la que se eligió al apuntarlo (cobro de cosecha) o, si no, la de su fecha */
export function campanaIngreso(i, campanaDe) {
  const n = parseInt(i?.campana, 10)
  return Number.isFinite(n) && n > 0 ? n : campanaDe(i?.fecha)
}
