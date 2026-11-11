import { useEffect, useMemo, useState } from 'react'
import { Download, FileDown } from 'lucide-react'
import { supabase } from '../data/supabaseClient'
import { fetchAll } from '../utils/fetchAll'
import { fechaES } from '../utils/formato'
import { downloadCSV } from '../utils/csvExport'
import { useExplotacion } from '../utils/explotacion'
import { construirCuaderno, EFICACIAS } from '../utils/cuadernoOficial'
import { descargarCuadernoPDF } from '../utils/pdfCuaderno'
import { esFertilizante } from '../utils/fertilizacion'
import { Avisos, Cargando, Vacio, Cabecera } from './ui'
import DatosCuaderno from './DatosCuaderno'

// Cuaderno de explotación con la estructura del modelo oficial (RD 1311/2012 art. 16 y anexo III; RD 1051/2022).
// Se rellena solo con lo apuntado en Tratamientos, Labores y Cosechas; aquí se revisa lo que falta.
const TABS = [
  { id: 'revision', texto: 'Revisión' },
  { id: 'fito', texto: 'Fitosanitarios' },
  { id: 'fert', texto: 'Fertilización' },
  { id: 'cosecha', texto: 'Cosecha' },
  { id: 'datos', texto: 'Datos fijos' },
]
const SECCION = { '1.1': 'Explotación', '1.2': 'Personas', '1.3': 'Equipos', '1.4': 'Asesor', '2.1': 'Parcelas', '3.1': 'Tratamientos', '5': 'Cosecha', '6': 'Fertilización' }

function CuadernoPage({ fincas = [], personal = [], maquinaria = [], destinos = [], onNavigate, onDataChange }) {
  const [aplicaciones, setAplicaciones] = useState([])
  const [labores, setLabores] = useState([])
  const [cosechas, setCosechas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [anio, setAnio] = useState(String(new Date().getFullYear()))
  const [tab, setTab] = useState('revision')
  const [generando, setGenerando] = useState(false)
  const { explotacion, guardar } = useExplotacion()

  const cargar = async () => {
    const [a, l, c] = await Promise.all([fetchAll('aplicaciones'), fetchAll('labores'), fetchAll('cosechas')])
    const err = a.error || l.error || c.error
    if (err) setError(err.message)
    setAplicaciones(a.data || [])
    setLabores(l.data || [])
    setCosechas(c.data || [])
    setLoading(false)
  }
  useEffect(() => { cargar() }, [])

  const cuaderno = useMemo(
    () => construirCuaderno({ explotacion, fincas, personal, maquinaria, aplicaciones, labores, cosechas, destinos, anio }),
    [explotacion, fincas, personal, maquinaria, aplicaciones, labores, cosechas, destinos, anio],
  )
  const obligatorios = cuaderno.faltan.filter(f => f.nivel === 'obligatorio')
  const recomendados = cuaderno.faltan.filter(f => f.nivel !== 'obligatorio')

  const anios = [...new Set([String(new Date().getFullYear()), ...aplicaciones.map(a => String(a.fecha_aplicacion || labores.find(l => String(l.id_labor) === String(a.id_labor))?.fecha || '').substring(0, 4)), ...cosechas.map(c => String(c.fecha || '').substring(0, 4))].filter(Boolean))].sort().reverse()

  // Cambios rápidos desde el cuaderno (eficacia, tipo de abonado, albaranes)
  const actualizar = async (tabla, campoId, id, cambios) => {
    const { error: err } = await supabase.from(tabla).update(cambios).eq(campoId, id)
    if (err) { setError(/column|schema/i.test(err.message) ? 'Falta ejecutar docs/SQL_migracion_v2.1_cuaderno.sql en Supabase.' : err.message); return }
    cargar()
  }

  const pdf = async () => {
    setGenerando(true)
    try { await descargarCuadernoPDF({ cuaderno, explotacion, anio }) } catch (e) { setError(e.message) } finally { setGenerando(false) }
  }

  const csvFito = () => downloadCSV(`registro_fitosanitarios_${anio || 'todo'}`,
    ['fecha', 'fecha_fin', 'id_parcelas', 'fincas', 'especie', 'variedad', 'superficie_ha', 'problema', 'aplicador', 'equipo', 'producto_sustancia', 'num_registro', 'dosis', 'eficacia', 'observaciones'],
    cuaderno.tratamientos.map(t => ({ fecha: fechaES(t.fecha), fecha_fin: t.fechaFin ? fechaES(t.fechaFin) : '', id_parcelas: t.parcelas.join(' '), fincas: t.nombresFincas, especie: t.especie, variedad: t.variedad, superficie_ha: t.superficie, problema: t.problema, aplicador: t.aplicadorNombre, equipo: t.equipo ?? '', producto_sustancia: t.producto, num_registro: t.registro, dosis: t.dosis, eficacia: t.eficacia, observaciones: t.observaciones })))
  const csvFert = () => downloadCSV(`registro_fertilizacion_${anio || 'todo'}`,
    ['fecha', 'id_parcelas', 'ref_sigpac', 'superficie_ha', 'secano_regadio', 'especie', 'variedad', 'produccion_estimada_kg_ha', 'produccion_final_kg_ha', 'tipo_abono', 'num_albaran', 'riqueza_npk', 'dosis_producto', 'dosis_n_kg_ha', 'tipo_fertilizacion', 'observaciones'],
    cuaderno.fertilizacion.map(x => ({ fecha: fechaES(x.fecha), id_parcelas: x.parcelas.join(' '), ref_sigpac: x.sigpac, superficie_ha: x.superficie, secano_regadio: x.regadio, especie: x.especie, variedad: x.variedad, produccion_estimada_kg_ha: x.prodEstimada ?? '', produccion_final_kg_ha: x.prodFinal ?? '', tipo_abono: x.tipoAbono, num_albaran: x.albaran, riqueza_npk: x.riqueza, dosis_producto: x.dosisProducto, dosis_n_kg_ha: x.dosisN, tipo_fertilizacion: x.tipoFertilizacion, observaciones: x.observaciones })))

  if (loading) return <Cargando texto="Preparando el cuaderno…" />

  const irA = (donde) => setTab({ datos: 'datos', tratamientos: 'fito', abonados: 'fert', cosechas: 'cosecha' }[donde] || 'revision')

  return (
    <div>
      <Avisos error={error} />
      <Cabecera titulo="Cuaderno de explotación" descripcion="Con la estructura del modelo oficial. Se rellena solo con lo que apuntas; aquí revisas lo que falta y lo descargas.">
        <select className="form-select" style={{ width: 'auto' }} value={anio} onChange={e => setAnio(e.target.value)} aria-label="Año">
          <option value="">Todos los años</option>
          {anios.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <button type="button" className="btn btn-primary" onClick={pdf} disabled={generando}><FileDown size={16} aria-hidden="true" /> {generando ? 'Generando…' : 'Cuaderno completo (PDF)'}</button>
      </Cabecera>

      <div className="alert alert-info" role="note" style={{ fontSize: '0.95rem' }}>
        <span>
          <strong>Plazos:</strong> cada tratamiento se anota antes de que pase <b>un mes</b> (RD 1311/2012, art. 16) y cada abonado nitrogenado en <b>15 días</b>.
          {' '}En papel solo vale <b>hasta el 31 de diciembre de 2026</b>: después el registro de tratamientos debe ser electrónico en la aplicación oficial.
          {' '}Guarda <b>3 años</b> las facturas, los certificados de inspección de los equipos, los justificantes de envases y los albaranes de venta.
        </span>
      </div>

      <div className="chips" role="tablist" aria-label="Apartados del cuaderno" style={{ margin: '12px 0 16px' }}>
        {TABS.map(t => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`chip${tab === t.id ? ' sel' : ''}`} onClick={() => setTab(t.id)}>
            {t.texto}
            {t.id === 'revision' && obligatorios.length > 0 && <span className="contador" style={{ marginLeft: 6 }}>{obligatorios.length}</span>}
            {t.id === 'fito' && <small style={{ display: 'inline', marginLeft: 4 }}>({cuaderno.tratamientos.length})</small>}
            {t.id === 'fert' && <small style={{ display: 'inline', marginLeft: 4 }}>({cuaderno.fertilizacion.length})</small>}
          </button>
        ))}
      </div>

      {tab === 'revision' && (
        <>
          {cuaderno.faltan.length === 0 ? (
            <div className="alert alert-success">El cuaderno de {anio || 'todos los años'} tiene todos los datos. Puedes descargarlo en PDF.</div>
          ) : (
            <>
              {obligatorios.length > 0 && (
                <div className="card">
                  <div className="card-title" style={{ color: 'var(--error)' }}>Falta para que esté completo ({obligatorios.length})</div>
                  <ul className="pendientes">
                    {obligatorios.map((f, i) => (
                      <li key={i}>
                        <button type="button" className="pendiente urgente" onClick={() => irA(f.donde)}>
                          <span className="pendiente-texto">{f.texto}<span className="pendiente-detalle">{f.seccion} · {SECCION[f.seccion] || ''}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {recomendados.length > 0 && (
                <div className="card">
                  <div className="card-title">Recomendable completar ({recomendados.length})</div>
                  <ul className="pendientes">
                    {recomendados.map((f, i) => (
                      <li key={i}>
                        <button type="button" className="pendiente info" onClick={() => irA(f.donde)}>
                          <span className="pendiente-texto">{f.texto}<span className="pendiente-detalle">{f.seccion} · {SECCION[f.seccion] || ''}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
          <p className="text-muted text-sm">Los datos fijos (titular, carnés, equipos, SIGPAC) se rellenan una vez en «Datos fijos». Los productos, la dosis y la plaga, en Tratamientos.</p>
        </>
      )}

      {tab === 'fito' && (
        <div className="card">
          <div className="card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>3.1 Actuaciones fitosanitarias ({cuaderno.tratamientos.length})</span>
            <button type="button" className="btn btn-small btn-accent" onClick={csvFito} disabled={!cuaderno.tratamientos.length}><Download size={14} aria-hidden="true" /> CSV</button>
          </div>
          {cuaderno.tratamientos.length === 0 ? <Vacio texto="No hay tratamientos en este año." /> : (
            <div className="table-container">
              <table className="data-table">
                <thead><tr><th>Fecha</th><th>Parcelas</th><th>Producto / sustancia</th><th>Nº registro</th><th>Dosis</th><th>Problema</th><th>Aplicador</th><th>Eficacia</th></tr></thead>
                <tbody>
                  {cuaderno.tratamientos.map(t => (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{fechaES(t.fecha)}</td>
                      <td style={{ fontSize: '0.9rem' }}>{t.parcelas.join(', ') || <span style={{ color: 'var(--error)' }}>Falta</span>}<div className="text-muted" style={{ fontSize: '0.875rem' }}>{t.nombresFincas}</div></td>
                      <td>{t.producto}{t.observaciones.includes('mezcla') && <div className="text-muted" style={{ fontSize: '0.875rem' }}>{t.observaciones}</div>}</td>
                      <td style={{ color: t.registro ? undefined : 'var(--error)' }}>{t.registro || 'Falta'}</td>
                      <td style={{ color: t.dosis ? undefined : 'var(--error)' }}>{t.dosis || 'Falta'}</td>
                      <td style={{ color: t.problema ? undefined : 'var(--error)' }}>{t.problema || 'Falta'}</td>
                      <td style={{ color: t.aplicadorNombre ? undefined : 'var(--error)' }}>{t.aplicadorNombre || 'Falta'}</td>
                      <td>
                        <select className="form-select" style={{ minHeight: 40, padding: '6px 8px', minWidth: 110 }} value={t.eficacia} aria-label={`Eficacia de ${t.a.producto}`}
                          onChange={e => actualizar('aplicaciones', 'id_aplicacion', t.id, { eficacia: e.target.value || null })}>
                          <option value="">—</option>
                          {EFICACIAS.map(x => <option key={x} value={x}>{x}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-muted text-sm" style={{ marginTop: 10 }}>En una mezcla va una línea por producto, con la misma fecha, parcela y aplicador. Para corregir un tratamiento, ve a <button type="button" className="enlace" onClick={() => onNavigate?.('aplicaciones')}>Tratamientos</button>.</p>
        </div>
      )}

      {tab === 'fert' && (
        <div className="card">
          <div className="card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>6 Fertilización ({cuaderno.fertilizacion.length})</span>
            <button type="button" className="btn btn-small btn-accent" onClick={csvFert} disabled={!cuaderno.fertilizacion.length}><Download size={14} aria-hidden="true" /> CSV</button>
          </div>
          {cuaderno.fertilizacion.length === 0 ? <Vacio texto="No hay abonados en este año." /> : (
            <div className="table-container">
              <table className="data-table">
                <thead><tr><th>Fecha</th><th>Parcelas</th><th>Abono</th><th>Riqueza N-P-K</th><th>Dosis</th><th>N kg/ha</th><th>Tipo</th><th>Nº albarán</th></tr></thead>
                <tbody>
                  {cuaderno.fertilizacion.map(x => (
                    <tr key={x.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{fechaES(x.fecha)}</td>
                      <td style={{ fontSize: '0.9rem' }}>{x.parcelas.join(', ')}<div className="text-muted" style={{ fontSize: '0.875rem' }}>{x.nombresFincas}</div></td>
                      <td>{x.tipoAbono}</td>
                      <td style={{ color: x.riqueza ? undefined : 'var(--error)' }}>{x.riqueza || 'Falta'}</td>
                      <td>{x.dosisProducto}</td>
                      <td><strong>{x.dosisN}</strong></td>
                      <td>
                        <select className="form-select" style={{ minHeight: 40, padding: '6px 8px', minWidth: 100 }} value={x.tipoFertilizacion} aria-label="Tipo de abonado"
                          onChange={e => actualizar('aplicaciones', 'id_aplicacion', x.id, { tipo_abonado: e.target.value || null })}>
                          <option value="">—</option>
                          <option value="AF">Fondo</option>
                          <option value="AC">Cobertera</option>
                          <option value="F">Fertirrigación</option>
                        </select>
                      </td>
                      <td>
                        <input className="form-input" style={{ minHeight: 40, padding: '6px 8px', width: 120 }} defaultValue={x.albaran} aria-label="Nº de albarán"
                          onBlur={e => { if (e.target.value !== x.albaran) actualizar('aplicaciones', 'id_aplicacion', x.id, { num_albaran: e.target.value || null }) }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'cosecha' && (
        <div className="card">
          <div className="card-title">5 Cosecha comercializada ({cuaderno.cosechaVendida.length})</div>
          {cuaderno.cosechaVendida.length === 0 ? <Vacio texto="No hay cosechas en este año." /> : (
            <div className="table-container">
              <table className="data-table">
                <thead><tr><th>Fecha</th><th>Producto</th><th>Kg</th><th>Parcela</th><th>Cliente</th><th>Nº albarán / factura</th><th>Nº lote</th></tr></thead>
                <tbody>
                  {cuaderno.cosechaVendida.map(c => (
                    <tr key={c.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{fechaES(c.fecha)}</td>
                      <td>{c.producto}</td>
                      <td>{Math.round(c.kg).toLocaleString('es-ES')}</td>
                      <td>{c.parcela ?? '—'}</td>
                      <td>{c.cliente || '—'}{c.cliente && !c.clienteNif && <div className="text-muted" style={{ fontSize: '0.875rem' }}>Falta su NIF (Datos fijos)</div>}</td>
                      <td><input className="form-input" style={{ minHeight: 40, padding: '6px 8px', width: 130 }} defaultValue={c.albaran} aria-label="Nº de albarán" onBlur={e => { if (e.target.value !== c.albaran) actualizar('cosechas', 'id_cosecha', c.id, { num_albaran: e.target.value || null }) }} /></td>
                      <td><input className="form-input" style={{ minHeight: 40, padding: '6px 8px', width: 100 }} defaultValue={c.lote} aria-label="Nº de lote" onBlur={e => { if (e.target.value !== c.lote) actualizar('cosechas', 'id_cosecha', c.id, { num_lote: e.target.value || null }) }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-muted text-sm" style={{ marginTop: 10 }}>El nº de albarán y el lote son voluntarios en el modelo, pero ayudan si te piden la trazabilidad.</p>
        </div>
      )}

      {tab === 'datos' && (
        <DatosCuaderno
          explotacion={explotacion}
          guardarExplotacion={guardar}
          fincas={fincas}
          personal={personal}
          maquinaria={maquinaria}
          destinos={destinos}
          personasUsadas={aplicaciones.filter(a => !esFertilizante(a)).map(a => a.aplicador).filter(Boolean)}
          equiposUsados={aplicaciones.map(a => a.id_equipo).filter(Boolean)}
          onDataChange={onDataChange}
        />
      )}
    </div>
  )
}

export default CuadernoPage
