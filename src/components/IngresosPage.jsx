import { useState, useEffect, useMemo } from 'react'
import { confirmarBorrado } from '../utils/deshacer'
import { eur } from '../utils/formato'
import { Inbox, Pencil, Search, Trash2, X } from 'lucide-react'
import { supabase } from '../data/supabaseClient'
import { fetchAll } from '../utils/fetchAll'
import { cosechaFincaId } from '../utils/cosecha'
import { calendarioCampanas } from '../utils/campanas'
import { entregasPorDestino, esCobroPorDestino, normal, partesCosecha, precioKg } from '../utils/liquidaciones'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { downloadCSV } from '../utils/csvExport'
import { esFinanciacion, sinFinanciacion } from '../utils/ingresos'

function IngresosPage({ fincas, params, onDataChange }) {
  const [ingresos, setIngresos] = useState([])
  const [cosechas, setCosechas] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [editandoConDestino, setEditandoConDestino] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterMonth, setFilterMonth] = useState(format(new Date(), 'yyyy-MM'))

  const [form, setForm] = useState({
    fecha: format(new Date(), 'yyyy-MM-dd'),
    origen: 'Otro',
    id_cosecha: '',
    destino: '',
    producto: '',
    campana: '',
    kg: '',
    concepto: '',
    cantidad: '',
    observaciones: ''
  })
  const [conceptoAuto, setConceptoAuto] = useState(true)

  // Campañas y entregas por destino (para cobrar lo que paga cada molino, almazara o bodega)
  const cal = useMemo(() => calendarioCampanas(params), [params])
  const campanasConEntregas = useMemo(() => [...new Set(cosechas.filter(c => c.destino && c.fecha).map(c => cal.campanaDe(c.fecha)).filter(Boolean))].sort((a, b) => b - a), [cosechas, cal])
  const grupos = useMemo(() => (form.campana ? entregasPorDestino(cosechas, form.campana, cal.campanaDe) : []), [cosechas, form.campana, cal])
  const destinosCampana = [...new Map(grupos.map(g => [normal(g.destino), g.destino])).values()]
  const productosDestino = grupos.filter(g => normal(g.destino) === normal(form.destino))
  const grupoElegido = productosDestino.find(g => normal(g.producto) === normal(form.producto))
  const kgTxt = (kg) => `${Math.round(parseFloat(kg) || 0).toLocaleString('es-ES')} kg`
  const nombreFincaDe = (c) => fincas.find(f => String(f.id_finca) === cosechaFincaId(c))?.nombre || 'Sin finca'
  const campanaPorDefecto = (fecha) => {
    const n = cal.campanaDe(fecha)
    return campanasConEntregas.includes(n) ? n : (campanasConEntregas[0] || n || '')
  }
  const textoConcepto = (producto, destino) => [producto, destino].filter(Boolean).join(' · ')

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [ingRes, cosechRes] = await Promise.all([
        fetchAll('ingresos', q => q.order('fecha', { ascending: false })),
        fetchAll('cosechas', q => q.order('fecha', { ascending: false }))
      ])
      if (ingRes.error) throw ingRes.error
      if (cosechRes.error) throw cosechRes.error
      setIngresos(ingRes.data || [])
      setCosechas(cosechRes.data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [filterMonth])

  const handleChange = (e) => {
    const { name, value } = e.target
    const newForm = { ...form, [name]: value }

    if (name === 'origen' && value !== 'Cosecha') {
      newForm.id_cosecha = ''
    }
    if (name === 'origen' && value === 'Cosecha' && !form.campana) newForm.campana = campanaPorDefecto(form.fecha)
    if (name === 'campana') { newForm.destino = ''; newForm.producto = ''; newForm.kg = '' }
    if (name === 'destino') {
      // Si el destino solo recibe un producto, se elige solo
      const prods = grupos.filter(g => normal(g.destino) === normal(value))
      const unico = prods.length === 1 ? prods[0] : null
      newForm.producto = unico ? unico.producto : ''
      newForm.kg = unico ? String(Math.round(unico.kg)) : ''
      if (conceptoAuto) newForm.concepto = textoConcepto(unico?.producto, value)
    }
    if (name === 'producto') {
      const g = productosDestino.find(x => normal(x.producto) === normal(value))
      newForm.kg = g ? String(Math.round(g.kg)) : ''
      if (conceptoAuto) newForm.concepto = textoConcepto(value, form.destino)
    }
    if (name === 'concepto') setConceptoAuto(false)

    setForm(newForm)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)

    const datos = {
      fecha: form.fecha || format(new Date(), 'yyyy-MM-dd'),
      origen: form.origen || null,
      id_cosecha: null,
      concepto: form.concepto || null,
      cantidad: form.cantidad ? parseFloat(form.cantidad) : null,
      observaciones: form.observaciones || null
    }
    // Cobro de cosecha: lo que paga un destino por un producto de una campaña (todas sus entregas)
    const esCosecha = form.origen === 'Cosecha'
    if (esCosecha || editandoConDestino) {
      datos.destino = esCosecha ? form.destino || null : null
      datos.producto = esCosecha ? form.producto || null : null
      datos.campana = esCosecha && form.campana ? Number(form.campana) : null
      datos.kg = esCosecha && form.kg ? parseFloat(String(form.kg).replace(',', '.')) : null
    }

    const traducir = (err) => (/destino|producto|campana|\bkg\b|schema cache/i.test(err.message || '')
      ? new Error('Falta preparar la base de datos para cobrar por destino: ejecuta una vez docs/SQL_migracion_v2.3_cobros_destino.sql en Supabase.')
      : new Error(err.message))
    try {
      if (editingId) {
        const { error: err } = await supabase.from('ingresos').update(datos).eq('id_ingreso', editingId)
        if (err) throw traducir(err)
        setSuccess('Ingreso actualizado')
      } else {
        const { error: err } = await supabase.from('ingresos').insert([datos])
        if (err) throw traducir(err)
        setSuccess('Ingreso registrado')
      }

      await loadData()
      onDataChange?.()
      setForm({
        fecha: format(new Date(), 'yyyy-MM-dd'),
        origen: 'Otro', id_cosecha: '', destino: '', producto: '', campana: '', kg: '', concepto: '',
        cantidad: '', observaciones: ''
      })
      setConceptoAuto(true)
      setEditingId(null)
      setShowForm(false)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setError(err.message)
      // NO cerramos el formulario si falla
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (ing) => {
    // Un cobro antiguo atado a una sola cosecha pasa a su destino y producto
    let destino = ing.destino || ''
    let producto = ing.producto || ''
    let campana = ing.campana || ''
    let kg = ing.kg ?? ''
    if (!destino && ing.id_cosecha) {
      const c = cosechas.find(x => String(x.id_cosecha) === String(ing.id_cosecha))
      if (c) {
        destino = c.destino || ''
        const partes = partesCosecha(c)
        const principal = partes.find(p => p.producto !== 'Perdigón') || partes[0]
        producto = principal?.producto || ''
        campana = cal.campanaDe(c.fecha) || ''
        kg = principal ? String(Math.round(principal.kg)) : ''
      }
    }
    setConceptoAuto(!ing.concepto)
    setForm({
      fecha: ing.fecha ? format(new Date(ing.fecha), 'yyyy-MM-dd') : '',
      origen: ing.origen || 'Otro',
      id_cosecha: '',
      destino, producto, campana, kg,
      concepto: ing.concepto || '',
      cantidad: ing.cantidad || '',
      observaciones: ing.observaciones || ''
    })
    setEditingId(ing.id_ingreso)
    setEditandoConDestino('destino' in ing)
    setShowForm(true)
  }

  const handleDelete = async (id) => {
    if (!(await confirmarBorrado('¿Eliminar este ingreso?'))) return
    try {
      const { error: err } = await supabase.from('ingresos').delete().eq('id_ingreso', id)
      if (err) throw err
      await loadData()
      onDataChange?.()
    } catch (err) {
      setError(err.message)
    }
  }

  const totalMes = sinFinanciacion(ingresos)
    .filter(i => i.fecha && i.fecha.startsWith(filterMonth))
    .reduce((sum, i) => sum + (i.cantidad || 0), 0)

  // Filtrar por búsqueda
  const filteredIngresos = ingresos.filter(i => {
    if (!searchTerm.trim()) return true
    const term = searchTerm.toLowerCase()
    return (i.concepto || '').toLowerCase().includes(term) ||
           (i.origen || '').toLowerCase().includes(term)
  })

  const infoCobro = (i) => {
    if (esCobroPorDestino(i)) {
      return [i.producto, i.destino, i.campana ? `campaña ${i.campana}` : '', i.kg ? kgTxt(i.kg) : '', precioKg(i.cantidad, i.kg)].filter(Boolean).join(' · ')
    }
    return i.id_cosecha ? getCosechaInfo(i.id_cosecha) : '-'
  }

  const getCosechaInfo = (id) => {
    const c = cosechas.find(c => String(c.id_cosecha) === String(id))
    if (!c) return '-'
    const finca = fincas.find(f => String(f.id_finca) === cosechaFincaId(c))
    return `${c.fecha ? format(new Date(c.fecha), 'dd/MM/yyyy') : '-'} - ${finca?.nombre || 'Sin finca'} - ${c.kg ? c.kg.toFixed(0) + ' kg' : ''} ${c.variedad || ''}`
  }

  if (loading) {
    return (
      <div className="empty-state" aria-busy="true">
        <div className="spinner"></div>
        <p className="mt-16">Cargando ingresos...</p>
      </div>
    )
  }

  return (
    <div>
      {success && <div className="alert alert-success" role="alert"> {success}</div>}
      {error && (
        <div className="alert alert-error" role="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span> {error}</span>
          <button className="btn btn-small btn-primary" onClick={loadData} aria-label="Reintentar"> Reintentar</button>
        </div>
      )}

      <div className="summary-grid" style={{ marginBottom: 16 }}>
        <div className="summary-card">
          <div className="summary-value">{ingresos.filter(i => i.fecha && i.fecha.startsWith(filterMonth)).length}</div>
          <div className="summary-label">Ingresos este mes</div>
        </div>
        <div className="summary-card success">
          <div className="summary-value">{eur(totalMes)}</div>
          <div className="summary-label">Total este mes</div>
        </div>
      </div>

      {/* Barra de búsqueda y exportar */}
      <div className="fincas-toolbar mb-16" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
          <span className="search-icon" aria-hidden="true"><Search size={18} /></span>
          <input
            type="text"
            className="search-input"
            placeholder="Buscar por concepto, origen..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            aria-label="Buscar ingresos"
          />
          {searchTerm && (
            <button className="clear-search" onClick={() => setSearchTerm('')} aria-label="Limpiar búsqueda"><X size={18} aria-hidden="true" /></button>
          )}
        </div>
        <button className="btn btn-small btn-accent" onClick={() => {
          const headers = ['fecha', 'origen', 'concepto', 'cantidad', 'observaciones']
          const rows = filteredIngresos.map(i => ({
            fecha: i.fecha ? format(new Date(i.fecha), 'dd/MM/yyyy') : '',
            origen: i.origen || '',
            concepto: i.concepto || '',
            cantidad: i.cantidad ?? 0,
            observaciones: i.observaciones || ''
          }))
          downloadCSV('ingresos_agrotrack', headers, rows)
        }} aria-label="Exportar ingresos como CSV">
           Exportar CSV
        </button>
      </div>

      <div className="flex gap-16 mb-16 flex-wrap">
        <select className="form-select" style={{ width: 'auto' }} value={filterMonth} onChange={e => setFilterMonth(e.target.value)} aria-label="Filtrar por mes">
          {Array.from({ length: 12 }, (_, i) => {
            const d = new Date()
            d.setMonth(d.getMonth() - i)
            return format(d, 'yyyy-MM')
          }).map(m => (
            <option key={m} value={m}>{format(new Date(m + '-01'), 'MMMM yyyy', { locale: es })}</option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={() => { setShowForm(!showForm); setEditingId(null); setEditandoConDestino(false); setConceptoAuto(true) }}>
          {showForm ? ' Cancelar' : '+ Nuevo Ingreso'}
        </button>
      </div>

      {showForm && (
        <div className="card">
          <div className="card-title"> {editingId ? 'Editar Ingreso' : 'Nuevo Ingreso'}</div>
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Fecha *</label>
                <input type="date" name="fecha" className="form-input" value={form.fecha} onChange={handleChange} required />
              </div>
              <div className="form-group">
                <label className="form-label">Origen *</label>
                <select name="origen" className="form-select" value={form.origen} onChange={handleChange} required>
                  <option value="Cosecha"> Cosecha</option>
                  <option value="Ayuda"> Ayuda / Subvención</option>
                  <option value="Venta"> Venta</option>
                  <option value="Préstamo">Préstamo / crédito (no es ingreso)</option>
                  <option value="Otro"> Otro</option>
                </select>
              </div>
            </div>

            {form.origen === 'Cosecha' && (
              <fieldset className="cobro-destino">
                <legend className="form-label">¿Qué te han pagado?</legend>
                {campanasConEntregas.length === 0 ? (
                  <div className="alert alert-info" role="status">
                    No hay cosechas con destino. En Cosechas, indica a qué molino, almazara o bodega llevaste cada entrega.
                  </div>
                ) : (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="i-campana">Campaña *</label>
                        <select id="i-campana" name="campana" className="form-select" value={form.campana} onChange={handleChange} required>
                          <option value="">Elegir campaña…</option>
                          {[...new Set([...campanasConEntregas, ...(form.campana ? [Number(form.campana)] : [])])].sort((a, b) => b - a).map(n => <option key={n} value={n}>{cal.etiqueta(n)}</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="i-destino">Destino *</label>
                        <select id="i-destino" name="destino" className="form-select" value={form.destino} onChange={handleChange} required>
                          <option value="">Elegir destino…</option>
                          {destinosCampana.map(d => <option key={d} value={d}>{d}</option>)}
                          {form.destino && !destinosCampana.some(d => normal(d) === normal(form.destino)) && <option value={form.destino}>{form.destino}</option>}
                        </select>
                      </div>
                    </div>
                    {form.destino && (
                      <div className="form-group">
                        <span className="form-label" id="i-producto-et">Producto *</span>
                        <div className="chips-producto" role="radiogroup" aria-labelledby="i-producto-et">
                          {productosDestino.map(g => (
                            <label key={g.producto} className={`chip${normal(form.producto) === normal(g.producto) ? ' sel' : ''}`}>
                              <input type="radio" name="producto" value={g.producto} checked={normal(form.producto) === normal(g.producto)} onChange={handleChange} required />
                              <span><strong>{g.producto}</strong> · {kgTxt(g.kg)}</span>
                            </label>
                          ))}
                          {productosDestino.length === 0 && <p className="text-muted">No hay entregas a este destino en esta campaña.</p>}
                        </div>
                      </div>
                    )}
                    {grupoElegido && (
                      <div className="resumen-entregas" role="status">
                        <strong>{grupoElegido.entregas.length === 1 ? '1 entrega' : `${grupoElegido.entregas.length} entregas`} de {grupoElegido.producto.toLowerCase()} a {grupoElegido.destino}: {kgTxt(grupoElegido.kg)}</strong>
                        <ul>
                          {grupoElegido.entregas.map(e => (
                            <li key={e.c.id_cosecha}>{e.c.fecha ? format(new Date(e.c.fecha), 'dd/MM/yyyy') : '-'} · {nombreFincaDe(e.c)} · {kgTxt(e.kg)}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {form.producto && (
                      <div className="form-group">
                        <label className="form-label" htmlFor="i-kg">Kilos que te pagan</label>
                        <input id="i-kg" name="kg" className="form-input" inputMode="decimal" value={form.kg} onChange={handleChange} />
                        <div className="text-muted text-sm" style={{ marginTop: 4 }}>Puesto el total entregado. Cámbialo si la liquidación trae otros kilos (merma, humedad…).</div>
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            )}

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Concepto</label>
                <input type="text" name="concepto" className="form-input" value={form.concepto} onChange={handleChange} placeholder="Descripción del ingreso" />
              </div>
              <div className="form-group">
                <label className="form-label">Cantidad (€) *</label>
                <input type="number" name="cantidad" className="form-input" value={form.cantidad} onChange={handleChange} step="0.01" min="0" required />
                {form.origen === 'Cosecha' && precioKg(form.cantidad, form.kg) && <div className="text-muted text-sm" style={{ marginTop: 4 }} role="status">Sale a {precioKg(form.cantidad, form.kg)}</div>}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Observaciones</label>
              <textarea name="observaciones" className="form-textarea" value={form.observaciones} onChange={handleChange} />
            </div>

            <button type="submit" className={`btn btn-primary btn-full ${saving ? 'btn-loading' : ''}`} disabled={saving}>
              {saving ? 'Guardando...' : editingId ? ' Guardar cambios' : ' Registrar ingreso'}
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-title"> Ingresos registrados ({filteredIngresos.length})</div>
        {filteredIngresos.length > 0 ? (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Origen</th>
                  <th>Concepto</th>
                  <th>Producción</th>
                  <th>Cantidad</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredIngresos.map(i => (
                  <tr key={i.id_ingreso}>
                    <td>{i.fecha ? format(new Date(i.fecha), 'dd/MM/yyyy') : '-'}</td>
                    <td>
                      {esFinanciacion(i) && <span className="badge" style={{ marginRight: 6 }} title="No cuenta como ingreso">Préstamo</span>}
                      <span className={`badge badge-${i.origen === 'Ayuda' ? 'blue' : i.origen === 'Cosecha' ? 'green' : 'yellow'}`}>
                        {i.origen === 'Cosecha' ? '' : i.origen === 'Ayuda' ? '' : i.origen === 'Venta' ? '' : ''} {i.origen || '-'}
                      </span>
                    </td>
                    <td>{i.concepto || '-'}</td>
                    <td>{i.origen === 'Cosecha' ? infoCobro(i) : '-'}</td>
                    <td><strong style={{ color: 'var(--color-success)' }}>{i.cantidad ? `${eur(i.cantidad)}` : '-'}</strong></td>
                    <td>
                      <button className="btn btn-small btn-accent" onClick={() => handleEdit(i)} aria-label={`Editar ingreso ${i.concepto || i.origen}`}><Pencil size={16} aria-hidden="true" /> Editar</button>
                      <button className="btn btn-small btn-danger btn-borrar" onClick={() => handleDelete(i.id_ingreso)} aria-label={`Eliminar ingreso ${i.concepto || i.origen}`}><Trash2 size={16} aria-hidden="true" /> Borrar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon" aria-hidden="true"><Inbox size={40} strokeWidth={1.5} /></div>
            <div className="empty-state-text">No hay ingresos registrados</div>
          </div>
        )}
      </div>
    </div>
  )
}

export default IngresosPage
