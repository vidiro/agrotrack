import { describe, it, expect } from 'vitest'
import { esFinanciacion, sinFinanciacion } from './ingresos'

describe('préstamos', () => {
  it('no cuentan como ingreso', () => {
    expect(esFinanciacion({ origen: 'Préstamo', cantidad: 90000 })).toBe(true)
    expect(esFinanciacion({ origen: 'Otro', concepto: 'Préstamo Caja Rural finca' })).toBe(true)
    expect(esFinanciacion({ origen: 'Otro', concepto: 'Devolución Agencia tributaria' })).toBe(false)
    expect(esFinanciacion({ origen: 'Ayuda', concepto: 'Ayuda a préstamos jóvenes agricultores' })).toBe(false)
    expect(sinFinanciacion([{ origen: 'Préstamo', cantidad: 90000 }, { origen: 'Cosecha', cantidad: 827 }])).toHaveLength(1)
  })
})
