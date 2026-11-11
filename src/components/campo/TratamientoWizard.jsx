// Apuntar un tratamiento en el campo (uno o varios productos en el mismo caldo): queda en Labores y en el Cuaderno
import { useState } from 'react'
import { Asistente, Chips, Stepper, SelectorFecha, SelectorFincas, PantallaHecho, Resumen, hoy, fechaLarga, nombreFinca, haDeFincas } from './Asistente'
import { nombreEquipo } from './JornadaWizard'
import { leerRecientes, recordar, recordarUso } from '../../utils/copiaLocal'
import { laborDesdeSecciones } from '../../utils/costesLabor'
import { guardarConCola } from '../../utils/offline'
import { getParamValue } from '../../utils/params'
import { getIcon } from '../../utils/lucideIcons'

const PASOS = ['tipo', 'fecha', 'fincas', 'producto', 'dosis', 'aplicador', 'resumen']
const productoVacio = () => ({ producto: '', materia_activa: '', num_registro: '', dosis: '', unidad_dosis: 'l/ha', carencia_dias: '' })
const num = (v) => parseFloat(String(v).replace(',', '.')) || 0

function estadoInicial() {
  const rec = leerRecientes()
  return {
    fecha: hoy(), fincas: [],
    mezcla: [productoVacio()], volumen_caldo: '', justificacion: '', // mezcla = uno o varios productos en el mismo caldo
    aplicador: rec.aplicador || '', carnet_aplicador: rec.carnet || '', id_operario: rec.aplicadorId || '',
    id_equipo: rec.equipoTratamiento || '', horas: rec.horasTratamiento || 4, superficie_ha: '',
  }
}

const campoGrande = { minHeight: 52, fontSize: '1rem' }

function TratamientoWizard({ fincas, personal, maquinaria, params, catalogos, onCerrar, onGuardado, onAbono, yo = null }) {
  const [paso, setPaso] = useState(0)
  // Un trabajador se pone a sí mismo como aplicador
  const inicial = () => {
    const e = estadoInicial()
    const p = yo ? personal.find(x => String(x.id_operario) === String(yo)) : null
    return p ? { ...e, id_operario: String(yo), aplicador: p.nombre, carnet_aplicador: p.ropo || e.carnet_aplicador } : e
  }
  const [d, setD] = useState(inicial)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(null)
  const [supManual, setSupManual] = useState(false) // si se cambia a mano, ya no se recalcula al marcar fincas
  const [activo, setActivo] = useState(0) // producto de la mezcla que se está editando
  const set = (c) => setD(prev => ({ ...prev, ...c }))
  const productos = catalogos?.productos || []
  const plagas = catalogos?.plagas || []
  const aplicadores = catalogos?.aplicadores || []

  const haFincas = d.fincas.reduce((s, id) => s + num(fincas.find(f => String(f.id_finca) === id)?.superficie_total_ha), 0)
  const cultivo = [...new Set(d.fincas.map(id => fincas.find(f => String(f.id_finca) === id)?.cultivo).filter(Boolean))].join(', ')

  const conNombre = d.mezcla.filter(p => p.producto.trim())
  const nombres = conNombre.map(p => p.producto.trim())
  const carenciaMax = conNombre.reduce((m, p) => (p.carencia_dias !== '' ? Math.max(m, parseInt(p.carencia_dias, 10) || 0) : m), -1)

  const cambiarProducto = (i, cambios) => setD(prev => ({ ...prev, mezcla: prev.mezcla.map((p, k) => (k === i ? { ...p, ...cambios } : p)) }))
  const elegirProducto = (i, nombre) => {
    const p = productos.find(x => x.producto === nombre)
    cambiarProducto(i, p ? {
      producto: p.producto, materia_activa: p.materia_activa || '', num_registro: p.num_registro || '',
      dosis: p.dosis ?? '', unidad_dosis: p.unidad_dosis || 'l/ha', carencia_dias: p.carencia_dias ?? '',
    } : { producto: nombre })
    if (p && p.volumen_caldo != null && d.volumen_caldo === '') set({ volumen_caldo: p.volumen_caldo })
  }
  const anadirProducto = () => {
    setD(prev => ({ ...prev, mezcla: [...prev.mezcla.filter(p => p.producto.trim()), productoVacio()] }))
    setActivo(conNombre.length)
  }
  const quitarProducto = (i) => {
    setD(prev => {
      const m = prev.mezcla.filter((_, k) => k !== i)
      return { ...prev, mezcla: m.length ? m : [productoVacio()] }
    })
    setActivo(0)
  }

  const elegirAplicador = (id) => {
    const p = personal.find(x => String(x.id_operario) === String(id))
    if (!p) { set({ id_operario: '' }); return }
    const previo = aplicadores.find(a => String(a.aplicador || '').toLowerCase() === String(p.nombre).toLowerCase())
    set({ id_operario: String(id), aplicador: p.nombre, carnet_aplicador: p.ropo || previo?.carnet_aplicador || (d.aplicador === p.nombre ? d.carnet_aplicador : '') })
  }

  const puedeSeguir = {
    tipo: true, fecha: !!d.fecha, fincas: d.fincas.length > 0, producto: conNombre.length > 0, dosis: !!d.justificacion.trim(), aplicador: true, resumen: true,
  }[PASOS[paso]]

  const guardar = async () => {
    setGuardando(true)
    setError('')
    try {
      const n = d.fincas.length || 1
      const horas = num(d.horas)
      const secciones = [{
        tipo_trabajo: 'Tratamiento fitosanitario',
        fincas: d.fincas.map(id => ({
          id_finca: id,
          peones: d.id_operario ? [{ id_operario: d.id_operario, horas: Math.round((horas / n) * 100) / 100 }] : [],
        })),
        maquinaria: d.id_equipo ? [{ id_equipo: d.id_equipo, horas }] : [],
        include_gasoil: true,
      }]
      const precioGasoil = getParamValue(params, ['precio_gasoil_l', 'coste_gasoleo'], 0)
      const labor = laborDesdeSecciones({ fecha: d.fecha, secciones, notas: `Tratamiento: ${nombres.join(' + ')}` }, { personal, maquinaria, precioGasoil })
      // Una fila por producto de la mezcla (así lo pide el cuaderno), todas ligadas a la misma labor
      const comunes = {
        volumen_caldo: d.volumen_caldo !== '' ? num(d.volumen_caldo) : null,
        justificacion: d.justificacion.trim() || null,
        fecha_aplicacion: d.fecha,
        cultivo: cultivo || null,
        superficie_ha: d.superficie_ha !== '' ? num(d.superficie_ha) : (haFincas || null),
        aplicador: d.aplicador.trim() || null,
        carnet_aplicador: d.carnet_aplicador.trim() || null,
        id_equipo: d.id_equipo || null,
      }
      const aplicaciones = conNombre.map(p => ({
        ...comunes,
        producto: p.producto.trim(),
        materia_activa: p.materia_activa.trim() || null,
        num_registro: p.num_registro.trim() || null,
        dosis: p.dosis !== '' ? num(p.dosis) : null,
        unidad_dosis: p.dosis !== '' ? (p.unidad_dosis || 'l/ha') : null,
        carencia_dias: p.carencia_dias !== '' ? parseInt(p.carencia_dias, 10) || 0 : null,
      }))
      const { error: err, encolado } = await guardarConCola({ tabla: '__tratamiento', datos: { labor, aplicaciones } })
      if (err) throw err
      d.fincas.forEach(id => recordarUso('fincas', id))
      nombres.forEach(n => recordarUso('productos', n))
      recordar('aplicador', d.aplicador)
      recordar('carnet', d.carnet_aplicador)
      recordar('aplicadorId', d.id_operario)
      recordar('equipoTratamiento', d.id_equipo)
      recordar('horasTratamiento', d.horas)
      setHecho({ encolado })
      onGuardado?.()
    } catch (err) {
      setError(err.message || 'No se pudo guardar')
    } finally {
      setGuardando(false)
    }
  }

  if (hecho) {
    return (
      <Asistente titulo="Tratamiento" onCerrar={onCerrar}>
        <PantallaHecho
          encolado={hecho.encolado}
          texto="Guardado en Labores y en el Cuaderno de tratamientos."
          onOtra={() => { setD(inicial()); setPaso(0); setHecho(null); setSupManual(false); setActivo(0) }}
          onCerrar={onCerrar}
        />
      </Asistente>
    )
  }

  // Productos: los últimos usados primero
  const recProd = leerRecientes().productos || []
  const opcionesProducto = [...productos].sort((a, b) => {
    const pa = recProd.indexOf(a.producto); const pb = recProd.indexOf(b.producto)
    return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb)
  }).slice(0, 12)

  return (
    <Asistente
      titulo="Tratamiento"
      total={PASOS.length}
      paso={paso}
      onCerrar={onCerrar}
      onAtras={() => setPaso(paso - 1)}
      pie={PASOS[paso] === 'tipo' ? null : (
        <button type="button" className="btn btn-primary" disabled={!puedeSeguir || guardando} onClick={() => (paso === PASOS.length - 1 ? guardar() : setPaso(paso + 1))}>
          {paso === PASOS.length - 1 ? (guardando ? 'Guardando…' : 'Guardar tratamiento') : 'Siguiente'}
        </button>
      )}
    >
      {PASOS[paso] === 'tipo' && (
        <>
          <h3 className="asistente-pregunta">¿Qué has echado?</h3>
          <div className="acciones-grid" style={{ gridTemplateColumns: '1fr' }}>
            <button type="button" className="accion accion-vina" style={{ minHeight: 0, flexDirection: 'row', alignItems: 'center' }} onClick={() => setPaso(1)}>
              <span className="accion-icono">{getIcon('SprayCan', { size: 28 })}</span>
              <span className="accion-texto"><strong>Fitosanitario</strong><span>Contra plagas o enfermedades (lleva plazo de seguridad)</span></span>
            </button>
            <button type="button" className="accion accion-verde" style={{ minHeight: 0, flexDirection: 'row', alignItems: 'center' }} onClick={() => onAbono?.()}>
              <span className="accion-icono">{getIcon('Sprout', { size: 28 })}</span>
              <span className="accion-texto"><strong>Abono</strong><span>Fertilizante, estiércol, foliar…</span></span>
            </button>
          </div>
        </>
      )}

      {PASOS[paso] === 'fecha' && (
        <>
          <h3 className="asistente-pregunta">¿Qué día se trató?</h3>
          <SelectorFecha valor={d.fecha} onChange={v => set({ fecha: v })} onRapido={() => setTimeout(() => setPaso(2), 150)} />
        </>
      )}

      {PASOS[paso] === 'fincas' && (
        <>
          <h3 className="asistente-pregunta">¿Qué fincas?</h3>
          <SelectorFincas fincas={fincas} valor={d.fincas} onChange={v => set(supManual ? { fincas: v } : { fincas: v, superficie_ha: haDeFincas(fincas, v) })} />
        </>
      )}

      {PASOS[paso] === 'producto' && (
        <>
          <h3 className="asistente-pregunta">{d.mezcla.length > 1 ? 'Productos de la mezcla' : '¿Qué producto?'}</h3>
          {d.mezcla.map((p, i) => (i === activo ? (
            <div key={i} className="panel" style={{ padding: 14, marginBottom: 12 }}>
              {d.mezcla.length > 1 && (
                <div className="panel-cabecera" style={{ marginBottom: 8 }}>
                  <strong>Producto {i + 1}</strong>
                  <button type="button" className="enlace" onClick={() => quitarProducto(i)}>Quitar</button>
                </div>
              )}
              {opcionesProducto.filter(o => !nombres.includes(o.producto) || o.producto === p.producto).length > 0 && (
                <Chips
                  lista
                  etiqueta="Producto"
                  opciones={opcionesProducto.filter(o => !nombres.includes(o.producto) || o.producto === p.producto).slice(0, 8).map(o => ({ valor: o.producto, texto: o.producto, sub: [o.materia_activa, o.dosis && `${o.dosis} dosis`].filter(Boolean).join(' · ') }))}
                  valor={p.producto}
                  onChange={v => elegirProducto(i, v)}
                />
              )}
              <div className="asistente-sub">Nombre del producto</div>
              <input className="form-input" style={campoGrande} value={p.producto} onChange={e => elegirProducto(i, e.target.value)} placeholder="Ej.: Azufre mojable" aria-label={`Producto ${i + 1}`} list="productos-campo" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <div className="asistente-sub">Dosis</div>
                  <input className="form-input" style={campoGrande} inputMode="decimal" value={p.dosis} onChange={e => cambiarProducto(i, { dosis: e.target.value })} placeholder="por hectárea" aria-label={`Dosis del producto ${i + 1}`} />
                  <div className="chips" style={{ marginTop: 6 }}>
                    {['l/ha', 'kg/ha'].map(u => <button key={u} type="button" className={`chip${(p.unidad_dosis || 'l/ha') === u ? ' sel' : ''}`} style={{ minHeight: 40, padding: '6px 12px' }} aria-pressed={(p.unidad_dosis || 'l/ha') === u} onClick={() => cambiarProducto(i, { unidad_dosis: u })}>{u}</button>)}
                  </div>
                </div>
                <div>
                  <div className="asistente-sub">Plazo seg. (días)</div>
                  <input className="form-input" style={campoGrande} inputMode="numeric" value={p.carencia_dias} onChange={e => cambiarProducto(i, { carencia_dias: e.target.value })} aria-label={`Plazo de seguridad del producto ${i + 1}`} />
                </div>
              </div>
              <div className="asistente-sub">Materia activa</div>
              <input className="form-input" style={campoGrande} value={p.materia_activa} onChange={e => cambiarProducto(i, { materia_activa: e.target.value })} aria-label={`Materia activa del producto ${i + 1}`} />
              <div className="asistente-sub">Nº de registro</div>
              <input className="form-input" style={campoGrande} value={p.num_registro} onChange={e => cambiarProducto(i, { num_registro: e.target.value })} aria-label={`Número de registro del producto ${i + 1}`} />
            </div>
          ) : (
            <button key={i} type="button" className="chip" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }} onClick={() => setActivo(i)}>
              <span>{p.producto || `Producto ${i + 1}`}<small>{[p.dosis && `Dosis ${p.dosis}`, p.carencia_dias !== '' && `${p.carencia_dias} días`].filter(Boolean).join(' · ') || 'Toca para completar'}</small></span>
              <span aria-hidden="true">{getIcon('Pencil', { size: 18 })}</span>
            </button>
          )))}
          <datalist id="productos-campo">{productos.map(p => <option key={p.producto} value={p.producto} />)}</datalist>
          {conNombre.length > 0 && (
            <button type="button" className="chip" style={{ width: '100%', justifyContent: 'center', borderStyle: 'dashed', marginTop: 4 }} onClick={anadirProducto}>
              {getIcon('Plus', { size: 20 })} Añadir otro producto a la mezcla
            </button>
          )}
        </>
      )}

      {PASOS[paso] === 'dosis' && (
        <>
          <h3 className="asistente-pregunta">Caldo y motivo</h3>
          <div className="form-group">
            <label className="form-label" htmlFor="t-caldo">Caldo (litros de agua por ha)</label>
            <input id="t-caldo" className="form-input" style={campoGrande} inputMode="decimal" value={d.volumen_caldo} onChange={e => set({ volumen_caldo: e.target.value })} />
          </div>
          <div className="asistente-sub">¿Contra qué? (plaga o enfermedad, obligatorio en el cuaderno)</div>
          {plagas.length > 0 && (
            <Chips etiqueta="Plaga" opciones={plagas.slice(0, 10).map(p => ({ valor: p, texto: p }))} valor={d.justificacion} onChange={v => set({ justificacion: v })} />
          )}
          <input className="form-input" style={{ ...campoGrande, marginTop: 10 }} value={d.justificacion} onChange={e => set({ justificacion: e.target.value })} placeholder={nombres.length > 1 ? 'Ej.: Mildiu y oídio' : 'Ej.: Oídio, mildiu, polilla…'} aria-label="Plaga o enfermedad" />
        </>
      )}

      {PASOS[paso] === 'aplicador' && (
        <>
          <h3 className="asistente-pregunta">¿Quién lo aplicó?</h3>
          <Chips
            etiqueta="Aplicador"
            opciones={personal.map(p => ({ valor: String(p.id_operario), texto: p.nombre }))}
            valor={d.id_operario}
            onChange={elegirAplicador}
          />
          <div className="asistente-sub">Nombre del aplicador</div>
          <input className="form-input" style={campoGrande} value={d.aplicador} onChange={e => set({ aplicador: e.target.value, id_operario: '' })} aria-label="Nombre del aplicador" />
          <div className="asistente-sub">Nº de carné de aplicador</div>
          <input className="form-input" style={campoGrande} value={d.carnet_aplicador} onChange={e => set({ carnet_aplicador: e.target.value })} aria-label="Carné de aplicador" />
          <div className="asistente-sub">Equipo</div>
          <Chips
            etiqueta="Equipo"
            opciones={[{ valor: '', texto: 'Ninguno' }, ...maquinaria.map(m => ({ valor: String(m.id_equipo), texto: nombreEquipo(m) }))]}
            valor={d.id_equipo}
            onChange={v => set({ id_equipo: v })}
          />
          <div className="asistente-sub">Horas</div>
          <Stepper valor={d.horas} onChange={v => set({ horas: v })} />
          <div className="asistente-sub">Superficie tratada (ha)</div>
          <input className="form-input" style={campoGrande} inputMode="decimal" value={d.superficie_ha} onChange={e => { setSupManual(true); set({ superficie_ha: e.target.value }) }} aria-label="Superficie tratada" />
          <p className="text-muted text-sm" style={{ marginTop: 6 }}>
            {!supManual && d.superficie_ha ? 'Es la superficie de las fincas que has marcado. Cámbiala solo si no has tratado la finca entera.' : 'Pon solo la parte que has tratado.'}
          </p>
        </>
      )}

      {PASOS[paso] === 'resumen' && (
        <>
          <h3 className="asistente-pregunta">¿Está bien?</h3>
          <Resumen filas={[
            ['Día', fechaLarga(d.fecha)],
            ['Finca', d.fincas.map(id => nombreFinca(fincas, id)).join(', ')],
            ...conNombre.map((p, i) => [conNombre.length > 1 ? `Producto ${i + 1}` : 'Producto', [p.producto, p.dosis && `${p.dosis} ${p.unidad_dosis || 'l/ha'}`].filter(Boolean).join(' · ')]),
            ['Caldo', d.volumen_caldo && `${d.volumen_caldo} l/ha`],
            ['Plazo de seguridad', carenciaMax >= 0 && `${carenciaMax} días${conNombre.length > 1 ? ' (el más largo)' : ''}`],
            ['Contra', d.justificacion],
            ['Aplicador', [d.aplicador, d.carnet_aplicador && `carné ${d.carnet_aplicador}`].filter(Boolean).join(' · ')],
            ['Superficie', `${d.superficie_ha || Math.round(haFincas * 100) / 100} ha`],
          ]} />
          {error && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
        </>
      )}
    </Asistente>
  )
}

export default TratamientoWizard
