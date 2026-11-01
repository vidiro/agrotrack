import { describe, it, expect } from 'vitest'
import { construirCuaderno, refSigpac } from './cuadernoOficial'

const secc = (fincas) => JSON.stringify([{ tipo_trabajo: 'Tratamiento fitosanitario', fincas: fincas.map(id => ({ id_finca: id, peones: [] })), maquinaria: [] }])

const base = {
  explotacion: { nombre_titular: 'Vicente', nif_titular: '12345678Z', rega: 'ES06', direccion: 'C/ Real 1', localidad: 'Almendralejo', tipo_gip: 'NO' },
  fincas: [
    { id_finca: 'B', nombre: 'La Celipa', cultivo: 'Viña', variedad: 'Tempranillo', superficie_total_ha: 1.5, provincia: '06', termino_municipal: '011', poligono: '3', parcela: '44', recinto: '1', regadio: 'Secano' },
    { id_finca: 'A', nombre: 'Aquilino', cultivo: 'Olivar', variedad: 'Manzanilla', superficie_total_ha: 3, provincia: '06', termino_municipal: '011', poligono: '7', parcela: '12', recinto: '2', regadio: 'Secano' },
  ],
  personal: [{ id_operario: 1, nombre: 'Juan Pérez', nif: '1X', ropo: 'EX-1', tipo_carne: 'Cualificado' }],
  maquinaria: [{ id_equipo: 'P1', tipo: 'Atomizador', marca_modelo: 'Hardi', roma: 'R-9', fecha_inspeccion: '2024-05-01' }],
  labores: [{ id_labor: 10, fecha: '2026-05-10', asignaciones_fincas: secc(['A', 'B']) }],
  cosechas: [{ id_cosecha: 1, id_finca: 'A', fecha: '2026-11-20', cultivo: 'Olivar', variedad: 'Manzanilla', kg: 9000, destino: 'Almazara San Isidro' }],
  destinos: [{ nombre: 'Almazara San Isidro', nif: 'F06000000' }],
  hoy: new Date('2026-11-01T00:00:00'),
  anio: '2026',
}

describe('cuaderno oficial', () => {
  it('numera las parcelas y las personas y pone una línea por producto en las mezclas', () => {
    const c = construirCuaderno({
      ...base,
      aplicaciones: [
        { id_aplicacion: 1, id_labor: 10, producto: 'Cobre', num_registro: 'ES-1', dosis: 2, unidad_dosis: 'kg/ha', justificacion: 'Repilo', aplicador: 'Juan Pérez', id_equipo: 'P1', eficacia: 'Buena' },
        { id_aplicacion: 2, id_labor: 10, producto: 'Azufre', num_registro: 'ES-2', dosis: 3, unidad_dosis: 'kg/ha', justificacion: 'Repilo', aplicador: 'Juan Pérez', id_equipo: 'P1', eficacia: 'Buena' },
      ],
    })
    expect(c.parcelas.map(p => p.finca.nombre)).toEqual(['Aquilino', 'La Celipa'])
    expect(c.tratamientos).toHaveLength(2)
    expect(c.tratamientos[0].parcelas).toEqual([1, 2])
    expect(c.tratamientos[0].aplicador).toBe(1)
    expect(c.tratamientos[0].equipo).toBe(1)
    expect(c.tratamientos[0].observaciones).toContain('En mezcla con: Azufre')
    expect(c.tratamientos[0].dosis).toBe('2 kg/ha')
    expect(c.faltan.filter(f => f.nivel === 'obligatorio')).toEqual([])
  })

  it('avisa de lo que falta: ROPO, ROMA, inspección, SIGPAC, eficacia', () => {
    const c = construirCuaderno({
      ...base,
      personal: [{ id_operario: 2, nombre: 'Ana Gil' }],
      maquinaria: [{ id_equipo: 'T1', tipo: 'Tractor' }],
      fincas: [{ id_finca: 'A', nombre: 'Aquilino', superficie_total_ha: 3, poligono: '7', parcela: '12' }, base.fincas[0]],
      aplicaciones: [{ id_aplicacion: 3, id_labor: 10, producto: 'Cobre', dosis: 2, justificacion: 'Repilo', aplicador: 'Ana Gil', id_equipo: 'T1' }],
    })
    const textos = c.faltan.map(f => f.texto).join('\n')
    expect(textos).toContain('Ana Gil: nº de inscripción ROPO')
    expect(textos).toContain('nº de inscripción en el ROMA')
    expect(textos).toContain('última inspección')
    expect(textos).toContain('Aquilino: referencia SIGPAC incompleta')
    expect(textos).toContain('nº de registro del producto')
    expect(textos).toContain('eficacia')
  })

  it('registro de fertilización con kg de N y producción final', () => {
    const c = construirCuaderno({
      ...base,
      aplicaciones: [{ id_aplicacion: 4, id_labor: 10, tipo: 'fertilizante', producto: 'NPK 15-15-15', riqueza_n: 15, riqueza_p: 15, riqueza_k: 15, dosis: 300, unidad_dosis: 'kg/ha', tipo_abonado: 'AF', num_albaran: 'A-7' }],
    })
    expect(c.fertilizacion).toHaveLength(1)
    expect(c.fertilizacion[0].dosisN).toBe(45)
    expect(c.fertilizacion[0].prodFinal).toBe(2000) // 9.000 kg en 4,5 ha
    expect(c.cosechaVendida[0].clienteNif).toBe('F06000000')
    expect(refSigpac(base.fincas[0])).toBe('06/011/–/–/3/44/1')
  })
})
