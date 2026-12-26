// Datos fijos del cuaderno (se rellenan una vez): titular, asesor, personas con carné,
// equipos (ROMA e inspección), parcelas con referencia SIGPAC y clientes de la cosecha.
// Cada campo se guarda al salir de él.
import { useEffect, useState } from 'react'
import { supabase } from '../data/supabaseClient'
import { TIPOS_GIP, TIPOS_CARNE } from '../utils/cuadernoOficial'
import { limpiarNIF } from '../utils/facturas'
import ComprobarSigpac from './ComprobarSigpac'

const MIGRACION = 'Falta preparar la base de datos: ejecuta una vez docs/SQL_migracion_v2.1_cuaderno.sql en Supabase.'
const esFaltaColumna = (m) => /column|schema cache|could not find/i.test(m || '')

function CeldaEditable({ valor, onGuardar, tipo = 'text', opciones, ancho = 120, etiqueta, placeholder }) {
  const [v, setV] = useState(valor ?? '')
  useEffect(() => { setV(valor ?? '') }, [valor])
  const guardar = (nuevo) => { if (String(nuevo ?? '') !== String(valor ?? '')) onGuardar(nuevo === '' ? null : nuevo) }
  if (opciones) {
    return (
      <select className="form-select" style={{ minWidth: ancho, padding: '6px 8px', minHeight: 40 }} value={v} aria-label={etiqueta}
        onChange={e => { setV(e.target.value); guardar(e.target.value) }}>
        <option value="">—</option>
        {opciones.map(o => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.valor} value={o.valor}>{o.texto}</option>))}
      </select>
    )
  }
  return (
    <input className="form-input" type={tipo} style={{ minWidth: ancho, width: ancho, padding: '6px 8px', minHeight: 40 }} value={v} aria-label={etiqueta} placeholder={placeholder}
      onChange={e => setV(e.target.value)} onBlur={() => guardar(v)} />
  )
}

function DatosCuaderno({ explotacion = {}, guardarExplotacion, fincas = [], personal = [], maquinaria = [], destinos = [], personasUsadas = [], equiposUsados = [], onDataChange }) {
  const [aviso, setAviso] = useState(null) // { tipo, texto }
  const [titular, setTitular] = useState({})
  useEffect(() => {
    const e = explotacion || {}
    setTitular({
      nombre_titular: e.nombre_titular || '', nif_titular: e.nif_titular || '', rega: e.rega || '', direccion: e.direccion || '',
      localidad: e.localidad || '', codigo_postal: e.codigo_postal || '', provincia: e.provincia || '', telefono: e.telefono || '', email: e.email || '',
      tipo_gip: e.tipo_gip || '', asesor_nombre: e.asesor_nombre || '', asesor_nif: e.asesor_nif || '', asesor_num: e.asesor_num || '',
    })
  }, [explotacion])

  const fallo = (err) => setAviso({ tipo: 'error', texto: esFaltaColumna(err?.message) ? MIGRACION : (err?.message || 'No se pudo guardar') })
  const ok = () => { setAviso({ tipo: 'ok', texto: 'Guardado' }); setTimeout(() => setAviso(null), 1500) }

  const guardarCampo = async (tabla, campoId, id, cambios) => {
    const { error } = await supabase.from(tabla).update(cambios).eq(campoId, id)
    if (error) { fallo(error); return }
    ok()
    onDataChange?.()
  }

  const guardarTitular = async (e) => {
    e.preventDefault()
    try {
      await guardarExplotacion({ ...titular, nif_titular: limpiarNIF(titular.nif_titular) || null, asesor_nif: limpiarNIF(titular.asesor_nif) || null })
      ok()
    } catch (err) { fallo(err) }
  }
  const campoT = (k, label, extra = {}) => (
    <div className="form-group" style={{ marginBottom: 10 }}>
      <label className="form-label" htmlFor={`dc-${k}`}>{label}</label>
      <input id={`dc-${k}`} className="form-input" value={titular[k] ?? ''} onChange={e => setTitular({ ...titular, [k]: e.target.value })} {...extra} />
    </div>
  )

  // Personas: primero las que han aplicado productos
  const usadas = new Set(personasUsadas.map(p => String(p).toLowerCase()))
  const personasOrden = [...personal].sort((a, b) => Number(usadas.has(String(b.nombre).toLowerCase())) - Number(usadas.has(String(a.nombre).toLowerCase())))
  const eqUsados = new Set(equiposUsados.map(String))
  const equiposOrden = [...maquinaria].sort((a, b) => Number(eqUsados.has(String(b.id_equipo))) - Number(eqUsados.has(String(a.id_equipo))))
  const fincasOrden = [...fincas].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))

  return (
    <div>
      {aviso && <div className={`alert ${aviso.tipo === 'error' ? 'alert-error' : 'alert-success'}`} role="status" style={{ position: 'sticky', top: 80, zIndex: 5 }}>{aviso.texto}</div>}

      <form className="card" onSubmit={guardarTitular}>
        <div className="card-title">1.1 Datos de la explotación y 1.4 asesoramiento</div>
        <div className="form-row">
          {campoT('nombre_titular', 'Nombre y apellidos o razón social')}
          {campoT('nif_titular', 'NIF', { autoCapitalize: 'characters' })}
          {campoT('rega', 'Nº de registro de la explotación (REA)')}
        </div>
        <div className="form-row">
          {campoT('direccion', 'Dirección')}
          {campoT('localidad', 'Localidad')}
          {campoT('codigo_postal', 'C. postal', { inputMode: 'numeric' })}
          {campoT('provincia', 'Provincia')}
        </div>
        <div className="form-row">
          {campoT('telefono', 'Teléfono', { inputMode: 'tel' })}
          {campoT('email', 'E-mail', { type: 'email' })}
        </div>
        <div className="form-row">
          <div className="form-group" style={{ marginBottom: 10 }}>
            <label className="form-label" htmlFor="dc-gip">Gestión integrada de plagas</label>
            <select id="dc-gip" className="form-select" value={titular.tipo_gip || ''} onChange={e => setTitular({ ...titular, tipo_gip: e.target.value })}>
              <option value="">— Elegir —</option>
              {TIPOS_GIP.map(t => <option key={t.valor} value={t.valor}>{t.valor} · {t.texto}</option>)}
            </select>
          </div>
          {campoT('asesor_nombre', 'Asesor (nombre o empresa)')}
          {campoT('asesor_nif', 'NIF del asesor', { autoCapitalize: 'characters' })}
          {campoT('asesor_num', 'Nº de inscripción del asesor (ROPO)')}
        </div>
        <button type="submit" className="btn btn-primary">Guardar datos de la explotación</button>
      </form>

      <div className="card">
        <div className="card-title">1.2 Personas que aplican productos</div>
        <p className="text-muted text-sm" style={{ marginTop: -8 }}>El nº ROPO viene en el carné de manipulador de productos fitosanitarios.</p>
        <div className="table-container">
          <table className="data-table">
            <thead><tr><th>Nombre</th><th>NIF</th><th>Nº ROPO / carné</th><th>Tipo de carné</th></tr></thead>
            <tbody>
              {personasOrden.map(p => (
                <tr key={p.id_operario}>
                  <td><strong>{p.nombre}</strong>{usadas.has(String(p.nombre).toLowerCase()) && <span className="badge badge-blue" style={{ marginLeft: 6 }}>Aplica</span>}</td>
                  <td><CeldaEditable etiqueta={`NIF de ${p.nombre}`} valor={p.nif} onGuardar={v => guardarCampo('personal', 'id_operario', p.id_operario, { nif: v ? limpiarNIF(v) : null })} /></td>
                  <td><CeldaEditable etiqueta={`ROPO de ${p.nombre}`} valor={p.ropo} ancho={150} onGuardar={v => guardarCampo('personal', 'id_operario', p.id_operario, { ropo: v })} /></td>
                  <td><CeldaEditable etiqueta={`Tipo de carné de ${p.nombre}`} valor={p.tipo_carne} opciones={TIPOS_CARNE} onGuardar={v => guardarCampo('personal', 'id_operario', p.id_operario, { tipo_carne: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-muted text-sm" style={{ marginTop: 8 }}>Si trata una empresa de servicios, escríbela como aplicador en el tratamiento con su nº de carné.</p>
      </div>

      <div className="card">
        <div className="card-title">1.3 Equipos de aplicación</div>
        <p className="text-muted text-sm" style={{ marginTop: -8 }}>Nº ROMA: registro de maquinaria agrícola. La fecha de inspección está en el certificado de la ITEAF.</p>
        <div className="table-container">
          <table className="data-table">
            <thead><tr><th>Equipo</th><th>Nº ROMA</th><th>Fecha de adquisición</th><th>Última inspección</th></tr></thead>
            <tbody>
              {equiposOrden.map(m => (
                <tr key={m.id_equipo}>
                  <td><strong>{[m.tipo, m.marca_modelo].filter(Boolean).join(' · ')}</strong>{eqUsados.has(String(m.id_equipo)) && <span className="badge badge-blue" style={{ marginLeft: 6 }}>Usado</span>}</td>
                  <td><CeldaEditable etiqueta={`ROMA de ${m.tipo}`} valor={m.roma} ancho={140} onGuardar={v => guardarCampo('maquinaria', 'id_equipo', m.id_equipo, { roma: v })} /></td>
                  <td><CeldaEditable etiqueta={`Fecha de adquisición de ${m.tipo}`} tipo="date" valor={m.fecha_adquisicion ? String(m.fecha_adquisicion).substring(0, 10) : ''} ancho={160} onGuardar={v => guardarCampo('maquinaria', 'id_equipo', m.id_equipo, { fecha_adquisicion: v })} /></td>
                  <td><CeldaEditable etiqueta={`Última inspección de ${m.tipo}`} tipo="date" valor={m.fecha_inspeccion ? String(m.fecha_inspeccion).substring(0, 10) : ''} ancho={160} onGuardar={v => guardarCampo('maquinaria', 'id_equipo', m.id_equipo, { fecha_inspeccion: v })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-title">2.1 Parcelas (referencia SIGPAC)</div>
        <p className="text-muted text-sm" style={{ marginTop: -8 }}>Cópiala de la declaración de la PAC o del visor SIGPAC. Si una finca tiene varios recintos, ponlos separados por comas.</p>
        <div className="table-container">
          <table className="data-table">
            <thead><tr><th>Finca</th><th>Provincia</th><th>Municipio</th><th>Agreg.</th><th>Zona</th><th>Polígono</th><th>Parcela</th><th>Recinto</th><th>Uso</th><th>Sup. SIGPAC</th><th>Variedad</th><th>Secano/Regadío</th></tr></thead>
            <tbody>
              {fincasOrden.map(f => {
                const g = (campo) => (v) => guardarCampo('fincas', 'id_finca', f.id_finca, { [campo]: v })
                return (
                  <tr key={f.id_finca}>
                    <td style={{ whiteSpace: 'nowrap' }}><strong>{f.nombre}</strong><div className="text-muted" style={{ fontSize: '0.875rem' }}>{f.cultivo} · {f.superficie_total_ha} ha</div></td>
                    <td><CeldaEditable etiqueta={`Provincia de ${f.nombre}`} valor={f.provincia} ancho={70} placeholder="06" onGuardar={g('provincia')} /></td>
                    <td><CeldaEditable etiqueta={`Municipio de ${f.nombre}`} valor={f.termino_municipal} ancho={130} onGuardar={g('termino_municipal')} /></td>
                    <td><CeldaEditable etiqueta={`Agregado de ${f.nombre}`} valor={f.agregado} ancho={56} placeholder="0" onGuardar={g('agregado')} /></td>
                    <td><CeldaEditable etiqueta={`Zona de ${f.nombre}`} valor={f.zona} ancho={56} placeholder="0" onGuardar={g('zona')} /></td>
                    <td><CeldaEditable etiqueta={`Polígono de ${f.nombre}`} valor={f.poligono} ancho={70} onGuardar={g('poligono')} /></td>
                    <td><CeldaEditable etiqueta={`Parcela de ${f.nombre}`} valor={f.parcela} ancho={70} onGuardar={g('parcela')} /></td>
                    <td><CeldaEditable etiqueta={`Recinto de ${f.nombre}`} valor={f.recinto} ancho={70} onGuardar={g('recinto')} /></td>
                    <td><CeldaEditable etiqueta={`Uso SIGPAC de ${f.nombre}`} valor={f.uso_sigpac} ancho={60} placeholder="VI" onGuardar={g('uso_sigpac')} /></td>
                    <td><CeldaEditable etiqueta={`Superficie SIGPAC de ${f.nombre}`} valor={f.superficie_sigpac} ancho={90} placeholder="ha" onGuardar={v => g('superficie_sigpac')(v ? parseFloat(String(v).replace(',', '.')) : null)} /></td>
                    <td><CeldaEditable etiqueta={`Variedad de ${f.nombre}`} valor={f.variedad} ancho={120} onGuardar={g('variedad')} /></td>
                    <td><CeldaEditable etiqueta={`Secano o regadío de ${f.nombre}`} valor={f.regadio} opciones={['Secano', 'Regadío']} ancho={110} onGuardar={g('regadio')} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-muted text-sm" style={{ marginTop: 8 }}>Usos SIGPAC habituales: VI viñedo, OV olivar, VO viñedo-olivar, TA tierra arable.</p>
      </div>

      <ComprobarSigpac fincas={fincasOrden} guardarCampo={guardarCampo} />

      {destinos.length > 0 && (
        <div className="card">
          <div className="card-title">Clientes de la cosecha (registro 5)</div>
          <div className="table-container">
            <table className="data-table">
              <thead><tr><th>Bodega / almazara / cliente</th><th>NIF</th><th>Dirección</th></tr></thead>
              <tbody>
                {destinos.map(d => (
                  <tr key={d.id_destino}>
                    <td><strong>{d.nombre}</strong></td>
                    <td><CeldaEditable etiqueta={`NIF de ${d.nombre}`} valor={d.nif} onGuardar={v => guardarCampo('destinos', 'id_destino', d.id_destino, { nif: v ? limpiarNIF(v) : null })} /></td>
                    <td><CeldaEditable etiqueta={`Dirección de ${d.nombre}`} valor={d.direccion} ancho={260} onGuardar={v => guardarCampo('destinos', 'id_destino', d.id_destino, { direccion: v })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default DatosCuaderno
