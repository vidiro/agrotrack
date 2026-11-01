// PDF del cuaderno de explotación con la estructura del modelo oficial.
// Las fuentes estándar del PDF no tienen subíndices: se escribe P2O5 y K2O.
import { TIPOS_GIP, TIPOS_ABONADO, DOCUMENTOS_A_CONSERVAR } from './cuadernoOficial'

const f = (iso) => (iso ? String(iso).substring(0, 10).split('-').reverse().join('/') : '')
const n = (v, d = 2) => (v == null || v === '' ? '' : Number(v).toLocaleString('es-ES', { maximumFractionDigits: d }))
const fechas = (a, b) => (b && b !== a ? `${f(a)} – ${f(b)}` : f(a))

export async function descargarCuadernoPDF({ cuaderno, explotacion = {}, anio = '', nombreArchivo }) {
  const [{ jsPDF }, { applyPlugin }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  applyPlugin(jsPDF)
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const verde = [31, 77, 51]
  const estilo = {
    theme: 'grid',
    headStyles: { fillColor: verde, fontSize: 7, halign: 'center', valign: 'middle' },
    bodyStyles: { fontSize: 7, cellPadding: 1.3, overflow: 'linebreak', valign: 'top' },
    margin: { left: 10, right: 10, top: 18 },
  }
  const e = explotacion || {}
  let primera = true
  const seccion = (titulo, nota) => {
    if (!primera) doc.addPage()
    primera = false
    doc.setFontSize(12)
    doc.setTextColor(31, 77, 51)
    doc.text(titulo, 10, 13)
    doc.setTextColor(0, 0, 0)
    if (nota) { doc.setFontSize(7.5); doc.text(nota, W - 10, 13, { align: 'right' }) }
  }
  const vacio = (y, texto) => { doc.setFontSize(9); doc.setTextColor(110); doc.text(texto, 10, y); doc.setTextColor(0) }

  // ---------- Portada + 1.1 y 1.4 ----------
  doc.setFontSize(20)
  doc.setTextColor(...verde)
  doc.text('CUADERNO DE EXPLOTACIÓN', W / 2, 30, { align: 'center' })
  doc.setFontSize(11)
  doc.setTextColor(60)
  doc.text(`Registro de tratamientos fitosanitarios, fertilización y cosecha · ${anio ? `Año ${anio}` : 'Todos los años'}`, W / 2, 38, { align: 'center' })
  doc.text('RD 1311/2012 (art. 16 y anexo III) · RD 1051/2022', W / 2, 44, { align: 'center' })
  doc.setTextColor(0)
  primera = false
  doc.autoTable({
    ...estilo,
    startY: 54,
    head: [[{ content: '1.1 DATOS GENERALES DE LA EXPLOTACIÓN', colSpan: 2 }]],
    body: [
      ['Nombre y apellidos o razón social', e.nombre_titular || ''],
      ['NIF', e.nif_titular || ''],
      ['Nº de registro de la explotación (REA)', e.rega || ''],
      ['Dirección', e.direccion || ''],
      ['Localidad · C. postal · Provincia', [e.localidad, e.codigo_postal, e.provincia].filter(Boolean).join(' · ')],
      ['Teléfono · e-mail', [e.telefono, e.email].filter(Boolean).join(' · ')],
    ],
    columnStyles: { 0: { cellWidth: 80, fontStyle: 'bold' } },
    bodyStyles: { fontSize: 9, cellPadding: 2 },
    tableWidth: 200,
    margin: { left: (W - 200) / 2 },
  })
  const gip = TIPOS_GIP.find(t => t.valor === e.tipo_gip)
  doc.autoTable({
    ...estilo,
    startY: doc.lastAutoTable.finalY + 6,
    head: [[{ content: '1.4 ASESORAMIENTO EN GESTIÓN INTEGRADA DE PLAGAS', colSpan: 2 }]],
    body: [
      ['Tipo de explotación', gip ? `${gip.valor} · ${gip.texto}` : ''],
      ['Asesor (nombre o razón social)', e.asesor_nombre || ''],
      ['NIF del asesor · Nº de inscripción', [e.asesor_nif, e.asesor_num].filter(Boolean).join(' · ')],
    ],
    columnStyles: { 0: { cellWidth: 80, fontStyle: 'bold' } },
    bodyStyles: { fontSize: 9, cellPadding: 2 },
    tableWidth: 200,
    margin: { left: (W - 200) / 2 },
  })
  doc.setFontSize(9)
  doc.text(`Fecha de emisión: ${new Date().toLocaleDateString('es-ES')}`, (W - 200) / 2, doc.lastAutoTable.finalY + 12)
  doc.text('Firma del titular:', (W - 200) / 2 + 110, doc.lastAutoTable.finalY + 12)

  // ---------- 1.2 Personas y 1.3 Equipos ----------
  seccion('1.2 PERSONAS QUE REALIZAN LOS TRATAMIENTOS')
  if (cuaderno.personas.length) {
    doc.autoTable({
      ...estilo, startY: 18,
      head: [['Nº orden', 'Nombre y apellidos / Empresa de servicios', 'NIF', 'Nº inscripción ROPO / nº carné', 'Tipo de carné']],
      body: cuaderno.personas.map(p => [p.orden, p.nombre, p.nif, p.ropo, p.tipo_carne]),
      columnStyles: { 0: { cellWidth: 18, halign: 'center' } },
    })
  } else vacio(22, 'Sin personas registradas.')
  const yEq = (cuaderno.personas.length ? doc.lastAutoTable.finalY : 24) + 10
  doc.setFontSize(12); doc.setTextColor(...verde); doc.text('1.3 EQUIPOS DE APLICACIÓN', 10, yEq); doc.setTextColor(0)
  if (cuaderno.equipos.length) {
    doc.autoTable({
      ...estilo, startY: yEq + 4,
      head: [['Nº orden', 'Descripción del equipo', 'Nº inscripción ROMA', 'Fecha de adquisición', 'Fecha de la última inspección']],
      body: cuaderno.equipos.map(q => [q.orden, q.descripcion, q.roma, f(q.fecha_adquisicion), f(q.fecha_inspeccion)]),
      columnStyles: { 0: { cellWidth: 18, halign: 'center' } },
    })
  } else vacio(yEq + 8, 'Sin equipos registrados.')

  // ---------- 2.1 Parcelas ----------
  seccion('2.1 IDENTIFICACIÓN Y DATOS AGRONÓMICOS DE LAS PARCELAS')
  doc.autoTable({
    ...estilo, startY: 18,
    head: [['Nº', 'Nombre', 'Provincia', 'Municipio', 'Agreg.', 'Zona', 'Polígono', 'Parcela', 'Recinto', 'Uso SIGPAC', 'Sup. SIGPAC (ha)', 'Sup. cultivada (ha)', 'Especie', 'Variedad', 'Secano / Regadío']],
    body: cuaderno.parcelas.map(({ orden, finca: p }) => [orden, p.nombre, p.provincia || '', p.termino_municipal || '', p.agregado || '', p.zona || '', p.poligono || '', p.parcela || '', p.recinto || '', p.uso_sigpac || '', n(p.superficie_sigpac, 4), n(p.superficie_total_ha, 4), p.cultivo || '', p.variedad || '', p.regadio || '']),
    columnStyles: { 0: { cellWidth: 9, halign: 'center' } },
  })

  // ---------- 3.1 Actuaciones fitosanitarias ----------
  seccion('3.1 REGISTRO DE ACTUACIONES FITOSANITARIAS', 'Una línea por producto. Aplicador y equipo: nº de orden de 1.2 y 1.3. Parcelas: nº de orden de 2.1.')
  if (cuaderno.tratamientos.length) {
    doc.autoTable({
      ...estilo, startY: 18,
      head: [['Id. parcelas', 'Especie', 'Variedad', 'Fecha', 'Sup. tratada (ha)', 'Problema fitosanitario', 'Aplicador', 'Equipo', 'Nombre comercial / sustancia activa', 'Nº registro', 'Dosis (kg/ha o l/ha)', 'Eficacia', 'Observaciones']],
      body: cuaderno.tratamientos.map(t => [t.parcelas.join(', '), t.especie, t.variedad, fechas(t.fecha, t.fechaFin), n(t.superficie), t.problema, t.aplicador ?? '', t.equipo ?? '', t.producto, t.registro, t.dosis, t.eficacia, t.observaciones]),
      columnStyles: { 0: { cellWidth: 16 }, 3: { cellWidth: 18 }, 4: { cellWidth: 14 }, 6: { cellWidth: 15, halign: 'center' }, 7: { cellWidth: 13, halign: 'center' }, 8: { cellWidth: 40 }, 11: { cellWidth: 14 }, 12: { cellWidth: 38 } },
    })
  } else vacio(22, 'Sin tratamientos en este periodo.')

  // ---------- 5 Cosecha comercializada ----------
  seccion('5 REGISTRO DE COSECHA COMERCIALIZADA')
  if (cuaderno.cosechaVendida.length) {
    doc.autoTable({
      ...estilo, startY: 18,
      head: [['Fecha', 'Producto', 'Cantidad (kg)', 'Nº parcela de origen', 'Nº albarán o factura', 'Nº lote', 'Cliente', 'NIF cliente', 'Dirección cliente']],
      body: cuaderno.cosechaVendida.map(c => [f(c.fecha), c.producto, n(c.kg, 0), c.parcela ?? '', c.albaran, c.lote, c.cliente, c.clienteNif, c.clienteDireccion]),
    })
  } else vacio(22, 'Sin cosecha en este periodo.')

  // ---------- 6 Fertilización ----------
  seccion('6 REGISTRO DE FERTILIZACIÓN', 'Tipo: AF fondo · AC cobertera · F fertirrigación. Dosis N = kg de nitrógeno por hectárea.')
  if (cuaderno.fertilizacion.length) {
    doc.autoTable({
      ...estilo, startY: 18,
      head: [['Fecha', 'Id. parcelas', 'Ref. SIGPAC (prov/mun/agr/zona/pol/par/rec)', 'Sup. (ha)', 'S/R', 'Especie / variedad', 'Producción estimada / final (kg/ha)', 'Tipo de abono / producto', 'Nº albarán', 'Riqueza N/P2O5/K2O (%)', 'Dosis producto', 'Dosis N (kg/ha)', 'Tipo', 'Observaciones']],
      body: cuaderno.fertilizacion.map(x => [fechas(x.fecha, x.fechaFin), x.parcelas.join(', '), x.sigpac, n(x.superficie), x.regadio, [x.especie, x.variedad].filter(Boolean).join(' / '), [x.prodEstimada != null ? n(x.prodEstimada, 0) : '–', x.prodFinal != null ? n(x.prodFinal, 0) : '–'].join(' / '), x.tipoAbono, x.albaran, x.riqueza, x.dosisProducto, n(x.dosisN, 1), x.tipoFertilizacion, x.observaciones]),
      columnStyles: { 0: { cellWidth: 17 }, 2: { cellWidth: 34 }, 12: { cellWidth: 10, halign: 'center' } },
    })
    // Resumen por parcela
    const porParcela = new Map()
    for (const x of cuaderno.fertilizacion) for (const p of x.parcelas) {
      const r = porParcela.get(p) || { n: 0, p: 0, k: 0 }
      r.n += x.aporte.n; r.p += x.aporte.p; r.k += x.aporte.k
      porParcela.set(p, r)
    }
    doc.autoTable({
      ...estilo, startY: doc.lastAutoTable.finalY + 6,
      head: [['Nº parcela', 'Nombre', 'N (kg/ha)', 'P2O5 (kg/ha)', 'K2O (kg/ha)']],
      body: [...porParcela.entries()].sort((a, b) => a[0] - b[0]).map(([orden, r]) => [orden, cuaderno.parcelas.find(p => p.orden === orden)?.finca.nombre || '', n(r.n, 1), n(r.p, 1), n(r.k, 1)]),
      tableWidth: 140,
    })
  } else vacio(22, 'Sin abonados en este periodo.')
  const tiposTexto = TIPOS_ABONADO.map(t => `${t.valor}: ${t.texto}`).join(' · ')
  doc.setFontSize(7); doc.setTextColor(110); doc.text(tiposTexto, 10, H - 14); doc.setTextColor(0)

  // ---------- Documentación a conservar ----------
  seccion('DOCUMENTACIÓN QUE SE CONSERVA JUNTO AL CUADERNO (AL MENOS 3 AÑOS)')
  doc.autoTable({
    ...estilo, startY: 18,
    head: [['Documento', 'Sí / No / No procede']],
    body: DOCUMENTOS_A_CONSERVAR.map(d => [d, '']),
    columnStyles: { 1: { cellWidth: 45 } },
    bodyStyles: { fontSize: 9, cellPadding: 2.5 },
    tableWidth: 200,
  })

  // Pie con nº de página
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFontSize(7.5)
    doc.setTextColor(110)
    doc.text([e.nombre_titular, e.nif_titular && `NIF ${e.nif_titular}`, e.rega && `REA ${e.rega}`].filter(Boolean).join(' · '), 10, H - 7)
    doc.text(`Página ${i} de ${total}`, W - 10, H - 7, { align: 'right' })
  }
  doc.save(nombreArchivo || `cuaderno_explotacion_${anio || 'completo'}.pdf`)
}
