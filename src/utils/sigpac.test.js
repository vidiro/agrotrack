import { describe, it, expect } from 'vitest'
import { anillosWKT, centro, recintosDe, resumenRecintos, usoEncaja } from './sigpac'

describe('SIGPAC', () => {
  it('lee los recintos pedidos', () => {
    expect(recintosDe({ recinto: '1, 3' })).toEqual([1, 3])
    expect(recintosDe({ recinto: '' })).toEqual([])
  })
  it('resume superficie, usos y regadío', () => {
    const r = resumenRecintos([{ superficie: 0.4702, uso_sigpac: 'VI', pendiente_media: 8.3, coef_regadio: 0 }, { superficie: 0.5, uso_sigpac: 'VI', pendiente_media: 4, coef_regadio: 0 }])
    expect(r).toEqual({ superficie: 0.9702, usos: ['VI'], pendiente: 6.1, regadio: 'Secano' })
  })
  it('comprueba si el uso encaja con el cultivo', () => {
    expect(usoEncaja('Viña', 'VI')).toBe(true)
    expect(usoEncaja('Olivar', 'VI')).toBe(false)
    expect(usoEncaja('Viña y olivar', 'OV')).toBe(true)
  })
  it('lee el contorno y su centro', () => {
    const wkt = 'POLYGON((-6.5 38.6, -6.4 38.6, -6.4 38.7, -6.5 38.7, -6.5 38.6))'
    expect(anillosWKT(wkt)[0]).toHaveLength(5)
    expect(centro([{ wkt }])).toEqual({ lat: 38.64, lon: -6.46 })
  })
})
