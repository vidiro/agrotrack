// Cuaderno de explotación con la estructura del modelo oficial
// (RD 1311/2012, art. 16 y anexo III; RD 1051/2022 para la fertilización).
//  1.1 Datos generales · 1.2 Personas que aplican · 1.3 Equipos · 1.4 Asesor
//  2.1 Parcelas (SIGPAC) · 3.1 Actuaciones fitosanitarias · 5 Cosecha comercializada · 6 Fertilización
// Además devuelve la lista de datos que faltan, para completarlos antes de una inspección.
import { laborFincaIds } from './labores'
import { cosechaFincaId } from './cosecha'
import { esFertilizante, aportes, textoNPK } from './fertilizacion'

export const TIPOS_GIP = [
  { valor: 'AE', texto: 'Agricultura ecológica' },
  { valor: 'PI', texto: 'Producción integrada' },
  { valor: 'CP', texto: 'Certificación privada (GIP)' },
  { valor: 'ATRIA', texto: 'ATRIA / agrupación' },
  { valor: 'AS', texto: 'Asesor contratado' },
  { valor: 'NO', texto: 'Sin obligación de asesor en GIP' },
]
export const TIPOS_CARNE = ['Básico', 'Cualificado', 'Fumigador', 'Piloto']
export const EFICACIAS = ['Buena', 'Regular', 'Mala']
export const TIPOS_ABONADO = [
  { valor: 'AF', texto: 'Abonado de fondo' },
  { valor: 'AC', texto: 'Abonado de cobertera' },
  { valor: 'F', texto: 'Fertirrigación' },
]
export const CODIGOS_ORGANICOS = [
  { valor: 'EB', texto: 'Estiércol de bovino' },
  { valor: 'EP', texto: 'Estiércol de porcino' },
  { valor: 'PP', texto: 'Purín de porcino' },
  { valor: 'G', texto: 'Gallinaza' },
  { valor: 'L', texto: 'Lodos de depuradora' },
  { valor: 'EA', texto: 'Efluentes de almazara' },
  { valor: 'O', texto: 'Otros' },
]
// Documentación que hay que guardar con el cuaderno al menos 3 años (RD 1311/2012, art. 16.3; modelo oficial)
export const DOCUMENTOS_A_CONSERVAR = [
  'Facturas de compra de los productos fitosanitarios y fertilizantes',
  'Contratos con empresas o personas que hayan hecho tratamientos',
  'Certificados de inspección de los equipos de aplicación',
  'Justificantes de entrega de envases vacíos en el punto de recogida',
  'Boletines de análisis de residuos (y de agua de riego, en su caso)',
  'Documentación del asesoramiento recibido',
  'Albaranes de entrega o facturas de venta de la cosecha',
]

const txt = (v) => (v == null ? '' : String(v).trim())
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
const iso = (f) => (f ? String(f).substring(0, 10) : '')
const unicos = (arr) => [...new Set(arr.filter(Boolean))]
const normal = (s) => txt(s).toLowerCase()
const diasDesde = (f, hoy) => (f ? Math.floor((hoy - new Date(`${iso(f)}T00:00:00`)) / 86400000) : 0)

/** Referencia SIGPAC corta: prov/mun/agr/zona/pol/par/rec */
export function refSigpac(f) {
  if (!f) return ''
  const partes = [f.provincia, f.termino_municipal, f.agregado, f.zona, f.poligono, f.parcela, f.recinto].map(txt)
  return partes.some(Boolean) ? partes.map(p => p || '–').join('/') : ''
}

/**
 * @returns {{ parcelas, personas, equipos, tratamientos, fertilizacion, cosechaVendida, faltan }}
 *  faltan: [{ seccion, texto, nivel: 'obligatorio'|'recomendado', donde }]
 */
export function construirCuaderno({
  explotacion = {}, fincas = [], personal = [], maquinaria = [], aplicaciones = [], labores = [],
  cosechas = [], destinos = [], anio = '', hoy = new Date(),
}) {
  const faltan = []
  const falta = (seccion, texto, nivel = 'obligatorio', donde = 'datos') => faltan.push({ seccion, texto, nivel, donde })
  const porLabor = new Map(labores.map(l => [String(l.id_labor), l]))
  const fechaDe = (a) => iso(a.fecha_aplicacion || porLabor.get(String(a.id_labor))?.fecha)
  const delAnio = (f) => !anio || String(f).startsWith(String(anio))

  // 2.1 Parcelas: todas las fincas, numeradas por orden alfabético
  const parcelas = [...fincas]
    .sort((a, b) => txt(a.nombre).localeCompare(txt(b.nombre), 'es'))
    .map((f, i) => ({ orden: i + 1, finca: f, sigpac: refSigpac(f) }))
  const ordenFinca = new Map(parcelas.map(p => [String(p.finca.id_finca), p.orden]))
  const fincaDe = (id) => parcelas.find(p => String(p.finca.id_finca) === String(id))?.finca

  const fitos = aplicaciones.filter(a => !esFertilizante(a) && delAnio(fechaDe(a)))
  const abonos = aplicaciones.filter(a => esFertilizante(a) && delAnio(fechaDe(a)))
  const idsDe = (a) => {
    const l = porLabor.get(String(a.id_labor))
    return l ? unicos(laborFincaIds(l).map(String)) : []
  }

  // 1.2 Personas: las que han aplicado (o tienen carné), con su nº de orden
  const personas = []
  const ordenPersona = (nombre, carnet) => {
    const n = normal(nombre)
    if (!n) return null
    let p = personas.find(x => normal(x.nombre) === n)
    if (!p) {
      const op = personal.find(x => normal(x.nombre) === n)
      p = { orden: personas.length + 1, nombre: txt(nombre), nif: txt(op?.nif), ropo: txt(op?.ropo) || txt(carnet), tipo_carne: txt(op?.tipo_carne), enPersonal: !!op }
      personas.push(p)
    } else if (!p.ropo && carnet) p.ropo = txt(carnet)
    return p.orden
  }
  personal.filter(p => txt(p.ropo)).forEach(p => ordenPersona(p.nombre, p.ropo))

  // 1.3 Equipos: los usados en tratamientos (o inscritos en el ROMA)
  const equipos = []
  const ordenEquipo = (id) => {
    if (id == null || id === '') return null
    let e = equipos.find(x => String(x.id) === String(id))
    if (!e) {
      const m = maquinaria.find(x => String(x.id_equipo) === String(id))
      if (!m) return null
      e = { orden: equipos.length + 1, id: m.id_equipo, descripcion: [m.tipo, m.marca_modelo].filter(Boolean).join(' · '), roma: txt(m.roma), fecha_adquisicion: iso(m.fecha_adquisicion), fecha_inspeccion: iso(m.fecha_inspeccion) }
      equipos.push(e)
    }
    return e.orden
  }
  maquinaria.filter(m => txt(m.roma)).forEach(m => ordenEquipo(m.id_equipo))

  // 3.1 Actuaciones fitosanitarias: una línea por producto (en una mezcla, una línea por cada producto del caldo)
  const tratamientos = fitos
    .map(a => {
      const ids = idsDe(a)
      const fs = ids.map(fincaDe).filter(Boolean)
      const fecha = fechaDe(a)
      const otros = a.id_labor ? fitos.filter(x => x !== a && String(x.id_labor) === String(a.id_labor)).map(x => x.producto) : []
      const obs = [txt(a.observaciones), otros.length ? `En mezcla con: ${otros.join(', ')}` : ''].filter(Boolean).join(' · ')
      return {
        id: a.id_aplicacion,
        a,
        fecha,
        fechaFin: iso(a.fecha_fin),
        parcelas: ids.map(id => ordenFinca.get(id)).filter(Boolean).sort((x, y) => x - y),
        nombresFincas: fs.map(f => f.nombre).join(', '),
        especie: txt(a.cultivo) || unicos(fs.map(f => f.cultivo)).join(', '),
        variedad: unicos(fs.map(f => txt(f.variedad))).join(', '),
        superficie: a.superficie_ha != null && a.superficie_ha !== '' ? num(a.superficie_ha) : Math.round(fs.reduce((s, f) => s + num(f.superficie_total_ha), 0) * 100) / 100,
        problema: txt(a.justificacion),
        aplicador: ordenPersona(a.aplicador, a.carnet_aplicador),
        aplicadorNombre: txt(a.aplicador),
        equipo: ordenEquipo(a.id_equipo),
        producto: [txt(a.producto), txt(a.materia_activa)].filter(Boolean).join(' / '),
        registro: txt(a.num_registro),
        dosis: a.dosis != null && a.dosis !== '' ? `${String(a.dosis).replace('.', ',')} ${txt(a.unidad_dosis) || ''}`.trim() : '',
        eficacia: txt(a.eficacia),
        observaciones: obs,
      }
    })
    .sort((x, y) => x.fecha.localeCompare(y.fecha))

  // 6 Fertilización
  const fertilizacion = abonos
    .map(a => {
      const ids = idsDe(a)
      const fs = ids.map(fincaDe).filter(Boolean)
      const fecha = fechaDe(a)
      const ha = a.superficie_ha != null && a.superficie_ha !== '' ? num(a.superficie_ha) : fs.reduce((s, f) => s + num(f.superficie_total_ha), 0)
      const ap = aportes(a, ha)
      // Producción final: lo cosechado en esas fincas en los 12 meses siguientes al abonado
      const desde = fecha ? new Date(`${fecha}T00:00:00`) : null
      const hasta = desde ? new Date(desde.getTime() + 365 * 86400000) : null
      const kgFinal = desde ? cosechas
        .filter(c => ids.includes(cosechaFincaId(c) || '') && c.fecha && new Date(`${iso(c.fecha)}T00:00:00`) >= desde && new Date(`${iso(c.fecha)}T00:00:00`) < hasta)
        .reduce((s, c) => s + num(c.kg), 0) : 0
      const haFincas = fs.reduce((s, f) => s + num(f.superficie_total_ha), 0)
      const organico = CODIGOS_ORGANICOS.find(o => o.valor === a.codigo_organico)
      return {
        id: a.id_aplicacion,
        a,
        fecha,
        fechaFin: iso(a.fecha_fin),
        parcelas: ids.map(id => ordenFinca.get(id)).filter(Boolean).sort((x, y) => x - y),
        sigpac: fs.map(refSigpac).filter(Boolean).join('; '),
        nombresFincas: fs.map(f => f.nombre).join(', '),
        superficie: Math.round(ha * 100) / 100,
        regadio: unicos(fs.map(f => (normal(f.regadio).startsWith('r') ? 'R' : 'S'))).join('/') || 'S',
        especie: txt(a.cultivo) || unicos(fs.map(f => f.cultivo)).join(', '),
        variedad: unicos(fs.map(f => txt(f.variedad))).join(', '),
        prodEstimada: a.produccion_estimada != null && a.produccion_estimada !== '' ? num(a.produccion_estimada) : null,
        prodFinal: kgFinal && haFincas ? Math.round(kgFinal / haFincas) : null,
        tipoAbono: [txt(a.producto), txt(a.tipo_fertilizante), organico ? `${organico.valor} (${organico.texto})` : ''].filter(Boolean).join(' · '),
        albaran: txt(a.num_albaran),
        riqueza: textoNPK(a),
        dosisProducto: a.dosis != null && a.dosis !== '' ? `${String(a.dosis).replace('.', ',')} ${txt(a.unidad_dosis) || 'kg/ha'}` : '',
        dosisN: ap.n,
        aporte: ap,
        tipoFertilizacion: txt(a.tipo_abonado),
        observaciones: [txt(a.metodo_aplicacion), txt(a.justificacion), txt(a.observaciones)].filter(Boolean).join(' · '),
      }
    })
    .sort((x, y) => x.fecha.localeCompare(y.fecha))

  // 5 Cosecha comercializada
  const cosechaVendida = cosechas
    .filter(c => delAnio(iso(c.fecha)))
    .map(c => {
      const id = cosechaFincaId(c)
      const dest = destinos.find(d => normal(d.nombre) === normal(c.destino))
      return {
        id: c.id_cosecha,
        c,
        fecha: iso(c.fecha),
        producto: [txt(c.cultivo), txt(c.variedad)].filter(Boolean).join(' '),
        kg: num(c.kg),
        parcela: id ? ordenFinca.get(id) || null : null,
        albaran: txt(c.num_albaran),
        lote: txt(c.num_lote),
        cliente: txt(c.destino),
        clienteNif: txt(dest?.nif),
        clienteDireccion: txt(dest?.direccion),
      }
    })
    .sort((x, y) => x.fecha.localeCompare(y.fecha))

  // ---------- Datos que faltan ----------
  const e = explotacion || {}
  if (!txt(e.nombre_titular)) falta('1.1', 'Nombre o razón social del titular')
  if (!txt(e.nif_titular)) falta('1.1', 'NIF del titular')
  if (!txt(e.rega)) falta('1.1', 'Nº de registro de la explotación (REA)')
  if (!txt(e.direccion) || !txt(e.localidad)) falta('1.1', 'Dirección y localidad de la explotación')
  if (!txt(e.tipo_gip)) falta('1.4', 'Tipo de gestión integrada de plagas (o «sin obligación de asesor»)')
  if (txt(e.tipo_gip) && txt(e.tipo_gip) !== 'NO' && !txt(e.asesor_nombre)) falta('1.4', 'Nombre y nº de inscripción del asesor')

  for (const p of personas) {
    if (!p.ropo) falta('1.2', `${p.nombre}: nº de inscripción ROPO / carné de aplicador`)
    if (!p.tipo_carne) falta('1.2', `${p.nombre}: tipo de carné (básico, cualificado…)`, 'recomendado')
    if (!p.nif && p.enPersonal) falta('1.2', `${p.nombre}: NIF`, 'recomendado')
  }
  for (const eq of equipos) {
    if (!eq.roma) falta('1.3', `${eq.descripcion}: nº de inscripción en el ROMA`)
    if (!eq.fecha_inspeccion) falta('1.3', `${eq.descripcion}: fecha de la última inspección del equipo`)
  }
  const usadas = new Set([...tratamientos, ...fertilizacion].flatMap(t => t.parcelas))
  for (const p of parcelas) {
    if (!usadas.has(p.orden) && parcelas.length > 0 && (tratamientos.length || fertilizacion.length)) continue
    const f = p.finca
    const sinSigpac = ['provincia', 'termino_municipal', 'poligono', 'parcela', 'recinto'].filter(k => !txt(f[k]))
    if (sinSigpac.length) falta('2.1', `${f.nombre}: referencia SIGPAC incompleta (falta ${sinSigpac.map(k => ({ termino_municipal: 'municipio' }[k] || k)).join(', ')})`)
    if (!txt(f.variedad)) falta('2.1', `${f.nombre}: variedad`, 'recomendado')
    if (!txt(f.regadio)) falta('2.1', `${f.nombre}: secano o regadío`, 'recomendado')
  }
  for (const t of tratamientos) {
    const que = `Tratamiento del ${t.fecha.split('-').reverse().join('/')} (${t.a.producto || 'sin producto'})`
    if (!t.parcelas.length) falta('3.1', `${que}: sin parcela`, 'obligatorio', 'tratamientos')
    if (!t.registro) falta('3.1', `${que}: nº de registro del producto`, 'obligatorio', 'tratamientos')
    if (!t.dosis) falta('3.1', `${que}: dosis`, 'obligatorio', 'tratamientos')
    if (!t.problema) falta('3.1', `${que}: plaga o problema`, 'obligatorio', 'tratamientos')
    if (!t.aplicador) falta('3.1', `${que}: quién lo aplicó`, 'obligatorio', 'tratamientos')
    if (!t.eficacia && diasDesde(t.fecha, hoy) >= 7) falta('3.1', `${que}: eficacia (buena, regular o mala)`, 'obligatorio', 'tratamientos')
  }
  for (const f of fertilizacion) {
    const que = `Abonado del ${f.fecha.split('-').reverse().join('/')} (${f.a.producto || ''})`
    if (!f.parcelas.length) falta('6', `${que}: sin parcela`, 'obligatorio', 'abonados')
    if (!f.riqueza) falta('6', `${que}: riqueza N-P-K`, 'obligatorio', 'abonados')
    if (!f.tipoFertilizacion) falta('6', `${que}: fondo, cobertera o fertirrigación`, 'obligatorio', 'abonados')
    if (!f.albaran) falta('6', `${que}: nº de albarán`, 'recomendado', 'abonados')
  }
  for (const c of cosechaVendida) {
    if (!c.cliente) falta('5', `Cosecha del ${c.fecha.split('-').reverse().join('/')}: cliente (bodega, almazara…)`, 'recomendado', 'cosechas')
    else if (!c.clienteNif) falta('5', `${c.cliente}: NIF del cliente`, 'recomendado', 'datos')
  }

  return { parcelas, personas, equipos, tratamientos, fertilizacion, cosechaVendida, faltan: dedupe(faltan) }
}

function dedupe(lista) {
  const vistos = new Set()
  return lista.filter(f => { const k = `${f.seccion}|${f.texto}`; if (vistos.has(k)) return false; vistos.add(k); return true })
}
