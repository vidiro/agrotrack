// Ajustes → Trabajadores: quién entra en la app en «modo trabajador» (solo apuntar y ver sus horas).
import { useEffect, useState } from 'react'
import { supabase } from '../data/supabaseClient'
import { isMissingTable } from '../utils/fetchAll'
import { confirmarBorrado } from '../utils/deshacer'
import { FaltaMigracion } from './ui'

function AccesoTrabajadores({ personal = [] }) {
  const [filas, setFilas] = useState([])
  const [falta, setFalta] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ email: '', id_operario: '' })
  const [guardando, setGuardando] = useState(false)

  const cargar = async () => {
    const { data, error: err } = await supabase.from('usuarios_app').select('*').order('email')
    if (err) { if (isMissingTable(err)) setFalta(true); else setError(err.message); return }
    setFalta(false)
    setFilas(data || [])
  }
  useEffect(() => { cargar() }, [])

  const anadir = async (e) => {
    e.preventDefault()
    setError('')
    const email = form.email.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setError('Escribe un correo válido.'); return }
    if (!form.id_operario) { setError('Elige a qué trabajador corresponde.'); return }
    setGuardando(true)
    const persona = personal.find(p => String(p.id_operario) === String(form.id_operario))
    const { error: err } = await supabase.from('usuarios_app').upsert([{ email, rol: 'trabajador', id_operario: String(form.id_operario), nombre: persona?.nombre || null }])
    setGuardando(false)
    if (err) { setError(err.message); return }
    setForm({ email: '', id_operario: '' })
    cargar()
  }

  const quitar = async (f) => {
    if (!(await confirmarBorrado(`¿Quitar el acceso de trabajador de ${f.email}?`))) return
    const { error: err } = await supabase.from('usuarios_app').delete().eq('email', f.email)
    if (err) setError(err.message)
    cargar()
  }

  const trabajadores = filas.filter(f => f.rol === 'trabajador')

  return (
    <div className="card">
      <div className="card-title">Trabajadores con acceso</div>
      <p className="text-muted" style={{ marginTop: -8, fontSize: '0.95rem' }}>
        Quien entre con uno de estos correos verá solo una pantalla sencilla: apuntar su jornada, sus horas y los recordatorios. No ve gastos, facturas ni informes.
      </p>
      {falta ? <FaltaMigracion archivo="docs/SQL_migracion_v2.2_trabajadores.sql" /> : (
        <>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {trabajadores.length > 0 && (
            <div className="table-container" style={{ marginBottom: 12 }}>
              <table className="data-table">
                <thead><tr><th>Correo</th><th>Trabajador</th><th></th></tr></thead>
                <tbody>
                  {trabajadores.map(f => (
                    <tr key={f.email}>
                      <td style={{ wordBreak: 'break-all' }}>{f.email}</td>
                      <td>{personal.find(p => String(p.id_operario) === String(f.id_operario))?.nombre || f.nombre || <span style={{ color: 'var(--error)' }}>Sin ficha</span>}</td>
                      <td><button type="button" className="btn btn-small btn-danger btn-borrar" onClick={() => quitar(f)}>Quitar</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <form onSubmit={anadir} className="form-row" style={{ alignItems: 'flex-end' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="at-email">Correo del trabajador</label>
              <input id="at-email" type="email" className="form-input" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="nombre@correo.com" autoCapitalize="none" />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="at-persona">Es este trabajador</label>
              <select id="at-persona" className="form-select" value={form.id_operario} onChange={e => setForm({ ...form, id_operario: e.target.value })}>
                <option value="">Elegir…</option>
                {personal.map(p => <option key={p.id_operario} value={p.id_operario}>{p.nombre}</option>)}
              </select>
            </div>
            <div className="form-group">
              <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Dar acceso'}</button>
            </div>
          </form>
          <p className="text-muted" style={{ fontSize: '0.9rem', marginBottom: 0 }}>
            Antes hay que crearle el usuario y la contraseña en Supabase (Authentication → Users → Add user) con ese mismo correo.
          </p>
        </>
      )}
    </div>
  )
}

export default AccesoTrabajadores
