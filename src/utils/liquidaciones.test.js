import { describe, it, expect } from 'vitest'
import { partesCosecha, entregasPorDestino, cobrosPorCosecha, precioKg, campanaIngreso } from './liquidaciones'

// Campaña = año de la fecha + 1 si es de septiembre en adelante
const campanaDe = (f) => { const d = new Date(`${String(f).substring(0, 10)}T00:00:00`); return d.getMonth() >= 8 ? d.getFullYear() + 1 : d.getFullYear() }

const cosechas = [
  { id_cosecha: 1, id_finca: 'A', fecha: '2026-10-10', cultivo: 'Olivar', variedad: 'Manzanilla', kg: 6000, kg_perdigon: 1000, destino: 'Molino Paquino' },
  { id_cosecha: 2, id_finca: 'B', fecha: '2026-10-20', cultivo: 'Olivar', variedad: 'manzanilla', kg: 2000, kg_perdigon: 3000, destino: 'Molino  paquino' },
  { id_cosecha: 3, id_finca: 'B', fecha: '2026-10-21', cultivo: 'Olivar', variedad: 'Manzanilla', kg: 500, kg_perdigon: 500, destino: 'Almazara San Isidro' },
  { id_cosecha: 4, id_finca: 'A', fecha: '2025-10-10', cultivo: 'Olivar', variedad: 'Manzanilla', kg: 900, kg_perdigon: 900, destino: 'Molino Paquino' },
]

describe('cobros por destino', () => {
  it('separa el perdigón de la aceituna', () => {
    expect(partesCosecha(cosechas[0])).toEqual([{ producto: 'Perdigón', kg: 1000 }, { producto: 'Manzanilla', kg: 6000 }])
    expect(partesCosecha({ cultivo: 'Viña', variedad: 'Pardina', kg: 4000 })).toEqual([{ producto: 'Uva Pardina', kg: 4000 }])
  })
  it('suma los kilos de un producto en un destino y campaña, aunque el nombre esté escrito distinto', () => {
    const g = entregasPorDestino(cosechas, 2027, campanaDe)
    const perdigon = g.find(x => x.destino === 'Molino Paquino' && x.producto === 'Perdigón')
    expect(perdigon.kg).toBe(4000)
    expect(perdigon.entregas).toHaveLength(2)
  })
  it('reparte el cobro entre las cosechas por kilos y no mezcla campañas ni destinos', () => {
    const ingresos = [{ fecha: '2026-12-20', destino: 'Molino Paquino', producto: 'Perdigón', campana: 2027, cantidad: 2000 }]
    const m = cobrosPorCosecha(ingresos, cosechas, campanaDe)
    expect(m.get('1')).toEqual({ euros: 500, kgCubiertos: 1000 })
    expect(m.get('2')).toEqual({ euros: 1500, kgCubiertos: 3000 })
    expect(m.has('3')).toBe(false)
    expect(m.has('4')).toBe(false)
  })
  it('un anticipo y una liquidación del mismo producto no cuentan los kilos dos veces', () => {
    const ingresos = [
      { fecha: '2026-11-20', destino: 'Molino Paquino', producto: 'Perdigón', campana: 2027, cantidad: 1000 },
      { fecha: '2027-02-20', destino: 'Molino Paquino', producto: 'Perdigón', campana: 2027, cantidad: 1000 },
    ]
    expect(cobrosPorCosecha(ingresos, cosechas, campanaDe).get('2')).toEqual({ euros: 1500, kgCubiertos: 3000 })
  })
  it('respeta los cobros antiguos atados a una cosecha', () => {
    expect(cobrosPorCosecha([{ id_cosecha: 3, cantidad: 400 }], cosechas, campanaDe).get('3')).toEqual({ euros: 400, kgCubiertos: 1000 })
  })
  it('el cobro cuenta en la campaña elegida, no en la de su fecha', () => {
    expect(campanaIngreso({ fecha: '2026-12-26', campana: 2026 }, campanaDe)).toBe(2026)
    expect(campanaIngreso({ fecha: '2026-12-26' }, campanaDe)).toBe(2027)
  })
  it('precio por kilo', () => { expect(precioKg(2000, 4000)).toBe('0,50 €/kg') })
})
