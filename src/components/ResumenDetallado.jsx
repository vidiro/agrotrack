// Números del mes y gráficos (antes en Inicio; ahora se abren desde «Ver números y gráficos»)
import { useState } from 'react'
import { eur } from '../utils/formato'
import { gastosCorrientes } from '../utils/gastos'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts'
import { format, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { cosechaKilogrados, cosechaAceite } from '../utils/cosecha'
import { sinFinanciacion } from '../utils/ingresos'

function ResumenDetallado({ fincas, personal, maquinaria, labores, cosechas, gastos, ingresos }) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'))

  const meses = Array.from({ length: 6 }, (_, i) => {
    const d = subMonths(new Date(), i)
    return format(d, 'yyyy-MM')
  })

  const laboresMes = labores.filter(l => l.fecha && l.fecha.startsWith(selectedMonth))
  const cosechasMes = cosechas.filter(c => c.fecha && c.fecha.startsWith(selectedMonth))
  const gastosMes = gastosCorrientes(gastos).filter(g => g.fecha && g.fecha.startsWith(selectedMonth))
  const ingresosMes = sinFinanciacion(ingresos).filter(i => i.fecha && i.fecha.startsWith(selectedMonth))

  const totalCostesLabores = laboresMes.reduce((s, l) => s + (l.coste_total || 0), 0)
  const totalCostePeones = laboresMes.reduce((s, l) => s + (l.coste_peones || 0), 0)
  const totalCosteMaquinaria = laboresMes.reduce((s, l) => s + (l.coste_maquinaria || 0), 0)
  const totalCosteGasoil = laboresMes.reduce((s, l) => s + (l.coste_gasoil || 0), 0)
  const totalGastos = gastosMes.reduce((s, g) => s + (g.importe || 0), 0)
  const totalIngresos = ingresosMes.reduce((s, i) => s + (i.cantidad || 0), 0)
  const totalProduccion = cosechasMes.reduce((s, c) => s + (c.kg || 0), 0)
  const totalKilogrados = cosechasMes.reduce((s, c) => s + (cosechaKilogrados(c) || 0), 0)
  const totalAceite = cosechasMes.reduce((s, c) => s + (cosechaAceite(c) || 0), 0)
  const numLabores = laboresMes.length
  const numCosechas = cosechasMes.length
  const balanceContable = totalIngresos - totalGastos - totalCostesLabores
  const balanceSinSalarios = totalIngresos - totalGastos - totalCosteMaquinaria - totalCosteGasoil
  const balanceCaja = totalIngresos - totalGastos

  // Gastos por categoría
  const gastosPorCategoria = {}
  gastosMes.forEach(g => {
    const cat = g.categoria || 'Gastos directos'
    gastosPorCategoria[cat] = (gastosPorCategoria[cat] || 0) + (g.importe || 0)
  })
  if (totalCostePeones > 0) gastosPorCategoria['Salarios'] = (gastosPorCategoria['Salarios'] || 0) + totalCostePeones
  if (totalCosteMaquinaria > 0) gastosPorCategoria['Maquinaria'] = (gastosPorCategoria['Maquinaria'] || 0) + totalCosteMaquinaria
  if (totalCosteGasoil > 0) gastosPorCategoria['Gasóleo'] = (gastosPorCategoria['Gasóleo'] || 0) + totalCosteGasoil
  const datosGraficoGastos = Object.entries(gastosPorCategoria).map(([nombre, valor]) => ({ nombre, valor }))

  // Producción anual por cultivo
  const anosUnicos = [...new Set(cosechas.filter(c => c.fecha).map(c => c.fecha.substring(0, 4)))].sort()
  const tiposCultivo = [...new Set(cosechas.map(c => c.cultivo).filter(Boolean))]
  const datosProduccionAnual = anosUnicos.map(anio => {
    const row = { año: anio }
    tiposCultivo.forEach(cultivo => {
      const kg = cosechas.filter(c => c.fecha && c.fecha.startsWith(anio) && c.cultivo === cultivo).reduce((s, c) => s + (c.kg || 0), 0)
      row[cultivo] = kg
    })
    return row
  })

  // Ingresos vs Gastos anuales
  const datosAnuales = anosUnicos.map(anio => {
    const gastosAnio = gastosCorrientes(gastos).filter(g => g.fecha && g.fecha.startsWith(anio)).reduce((s, g) => s + (g.importe || 0), 0)
    const laboresAnio = labores.filter(l => l.fecha && l.fecha.startsWith(anio)).reduce((s, l) => s + (l.coste_total || 0), 0)
    const ingresosAnio = sinFinanciacion(ingresos).filter(i => i.fecha && i.fecha.startsWith(anio)).reduce((s, i) => s + (i.cantidad || 0), 0)
    return { año: anio, gastos: gastosAnio + laboresAnio, ingresos: ingresosAnio }
  })

  // Colores del tema CSS
  const verdeCampo = '#1f4d33'
  const trigo = '#e9b949'
  const rojo = '#a63a2b'
  const tierra = '#7a4a1f'
  const vina = '#6b2f6b'
  const olivar = '#5d8a3f'

  return (
    <div>
      {/* Selector de mes */}
      <div className="flex items-center gap-12 mb-24 flex-wrap" style={{ justifyContent: 'flex-end' }}>
        <label className="form-label mb-0">Mes:</label>
        <select
          className="form-select"
          style={{ width: 'auto' }}
          value={selectedMonth}
          onChange={e => setSelectedMonth(e.target.value)}
          aria-label="Seleccionar mes"
        >
          {meses.map(m => (
            <option key={m} value={m}>{format(new Date(m + '-01'), 'MMMM yyyy', { locale: es })}</option>
          ))}
        </select>
      </div>

      {/* Tarjetas de resumen */}
      <div className="summary-grid">
        <div className="summary-card">
          <div className="summary-value">{numLabores}</div>
          <div className="summary-label">Labores registradas</div>
        </div>
        <div className="summary-card accent">
          <div className="summary-value">{totalProduccion.toFixed(0)} kg</div>
          <div className="summary-label">Producción total</div>
        </div>
        <div className="summary-card danger">
          <div className="summary-value">{eur(totalGastos)}</div>
          <div className="summary-label">Gastos directos</div>
        </div>
        <div className="summary-card success">
          <div className="summary-value">{eur(totalIngresos)}</div>
          <div className="summary-label">Ingresos mes</div>
        </div>
      </div>

      {/* Balance del mes */}
      <div className="card" style={{ borderColor: balanceContable >= 0 ? 'var(--exito)' : 'var(--error)' }}>
        <div className="card-title" style={{ gap: 8 }}>
          Balance del mes
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 16 }}>
          <div style={{ textAlign: 'center', padding: 12, background: 'var(--fondo)', borderRadius: 'var(--radio-campo)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--texto-suave)' }}>Caja</div>
            <div style={{ fontFamily: 'var(--fuente-titulo)', fontSize: '1.25rem', fontWeight: 700, color: balanceCaja >= 0 ? 'var(--exito)' : 'var(--error)' }}>
              {balanceCaja >= 0 ? '+' : '−'}{eur(Math.abs(balanceCaja), 0)}
            </div>
          </div>
          <div style={{ textAlign: 'center', padding: 12, background: 'var(--fondo)', borderRadius: 'var(--radio-campo)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--texto-suave)' }}>Sin salarios</div>
            <div style={{ fontFamily: 'var(--fuente-titulo)', fontSize: '1.25rem', fontWeight: 700, color: balanceSinSalarios >= 0 ? 'var(--exito)' : 'var(--error)' }}>
              {balanceSinSalarios >= 0 ? '+' : '−'}{eur(Math.abs(balanceSinSalarios), 0)}
            </div>
          </div>
          <div style={{ textAlign: 'center', padding: 12, background: 'var(--fondo)', borderRadius: 'var(--radio-campo)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--texto-suave)' }}>Contable</div>
            <div style={{ fontFamily: 'var(--fuente-titulo)', fontSize: '1.25rem', fontWeight: 700, color: balanceContable >= 0 ? 'var(--exito)' : 'var(--error)' }}>
              {balanceContable >= 0 ? '+' : '−'}{eur(Math.abs(balanceContable), 0)}
            </div>
          </div>
        </div>
        <div style={{ fontSize: '0.875rem', color: 'var(--texto-suave)', borderTop: '1px solid var(--borde)', paddingTop: 12, marginTop: 12 }}>
          Ingresos: <strong>{eur(totalIngresos)}</strong> · Gastos directos: <strong>{eur(totalGastos)}</strong> · Costes labores: <strong>{eur(totalCostesLabores)}</strong>
        </div>
      </div>

      {/* Gráficos - Barras horizontales */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 16 }}>
        {/* Gastos por categoría */}
        <div className="card">
          <div className="card-title">Gastos por Categoría</div>
          {datosGraficoGastos.length > 0 ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={datosGraficoGastos} layout="vertical" margin={{ right: 60 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="nombre" width={80} fontSize={12} tick={{ fill: 'var(--tinta)' }} />
                <Tooltip formatter={(v) => eur(v)} />
                <Bar dataKey="valor" radius={[0, 4, 4, 0]}>
                  {datosGraficoGastos.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={[verdeCampo, trigo, rojo, '#2980b9', vina, olivar, '#e67e22', '#16a085'][index % 8]} />
                  ))}
                </Bar>
                <Legend />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state">
              <div className="empty-state-text">Sin gastos este mes</div>
            </div>
          )}
        </div>

        {/* Producción anual por cultivo */}
        <div className="card">
          <div className="card-title">Producción Anual por Cultivo</div>
          {datosProduccionAnual.length > 0 && tiposCultivo.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={datosProduccionAnual}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="año" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v) => v.toFixed(0) + ' kg'} />
                {tiposCultivo.map((cultivo, i) => (
                  <Bar key={cultivo} dataKey={cultivo} fill={i === 0 ? vina : olivar} name={cultivo} radius={[4, 4, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state">
              <div className="empty-state-text">Sin datos de producción</div>
            </div>
          )}
        </div>

        {/* Ingresos vs Gastos anuales */}
        <div className="card">
          <div className="card-title">Ingresos vs Gastos Anual</div>
          {datosAnuales.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={datosAnuales}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="año" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v) => eur(v)} />
                <Bar dataKey="ingresos" fill={verdeCampo} name="Ingresos (€)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="gastos" fill={rojo} name="Gastos (€)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty-state">
              <div className="empty-state-text">Sin datos anuales</div>
            </div>
          )}
        </div>
      </div>

      {/* Resumen rápido */}
      <div className="card mt-24">
        <div className="card-title">Resumen Rápido</div>
        <div className="table-container">
          <table className="data-table">
            <thead><tr><th>Concepto</th><th>Valor</th></tr></thead>
            <tbody>
              <tr><td>Total fincas</td><td><strong>{fincas.length}</strong></td></tr>
              <tr><td>Personal</td><td><strong>{personal.length}</strong></td></tr>
              <tr><td>Maquinaria</td><td><strong>{maquinaria.length}</strong></td></tr>
              <tr><td>Labores este mes</td><td><strong>{numLabores}</strong></td></tr>
              <tr><td>Cosechas este mes</td><td><strong>{numCosechas}</strong></td></tr>
              <tr><td>Producción</td><td><strong>{totalProduccion.toFixed(0)} kg</strong></td></tr>
              {totalKilogrados > 0 && <tr><td>Kilogrados (viña)</td><td><strong>{totalKilogrados.toFixed(0)} kg°</strong></td></tr>}
              {totalAceite > 0 && <tr><td>Aceite potencial</td><td><strong>{totalAceite.toFixed(0)} kg</strong></td></tr>}
              <tr><td>Costes labores</td><td><strong>{eur(totalCostesLabores)}</strong></td></tr>
              <tr><td>Gastos manuales</td><td><strong>{eur(totalGastos)}</strong></td></tr>
              <tr><td>Ingresos</td><td><strong style={{ color: 'var(--exito)' }}>{eur(totalIngresos)}</strong></td></tr>
              <tr style={{ background: balanceContable >= 0 ? 'var(--exito-fondo)' : 'var(--error-fondo)' }}>
                <td><strong>{balanceContable >= 0 ? 'Superávit' : 'Déficit'} (contable)</strong></td>
                <td><strong style={{ color: balanceContable >= 0 ? 'var(--exito)' : 'var(--error)' }}>
                  {balanceContable >= 0 ? '+' : '−'}{eur(Math.abs(balanceContable))}
                </strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default ResumenDetallado
