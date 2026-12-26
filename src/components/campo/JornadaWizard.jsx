// Apuntar la jornada en 5 toques: día → finca(s) → trabajo → quién y cuántas horas → máquina
import { useState } from 'react'
import { Asistente, Chips, Stepper, SelectorFecha, SelectorFincas, PantallaHecho, Resumen, hoy, fechaLarga, nombreFinca } from './Asistente'
import { leerRecientes, recordar, recordarUso } from '../../utils/copiaLocal'
import { laborDesdeSecciones, costesSecciones } from '../../utils/costesLabor'
import { guardarConCola } from '../../utils/offline'
import { getParamValue } from '../../utils/params'
import { eur } from '../../utils/formato'

export const TIPOS_TRABAJO = ['Poda', 'Descogollo', 'Despiojo', 'Limpia', 'Chupones', 'Trabajos con tractor', 'Tratamiento fitosanitario', 'Abonado', 'Vendimia', 'Cogida de aceitunas', 'Otros']
const PASOS_BASE = ['fecha', 'fincas', 'trabajo', 'peones', 'maquina', 'resumen']
const r2 = (v) => Math.round(v * 100) / 100
const hTxt = (h) => `${String(r2(parseFloat(h) || 0)).replace('.', ',')} h`

export const nombreEquipo = (m) => [m.tipo, m.marca_modelo].filter(Boolean).join(' · ') || String(m.id_equipo)

function estadoInicial(yo) {
  const rec = leerRecientes()
  const horas = rec.horasJornada || 8
  // Un trabajador solo apunta sus propias horas
  if (yo) return { fecha: hoy(), fincas: [], tipo: rec.ultimoTrabajo || '', otroTipo: '', peones: { [String(yo)]: horas }, reparto: {}, horasPorDefecto: horas, maquinas: {}, gasoil: true, notas: '' }
  return {
    fecha: hoy(),
    fincas: [],
    tipo: rec.ultimoTrabajo || '',
    otroTipo: '',
    peones: Object.fromEntries((rec.ultimoEquipo || []).map(id => [id, horas])), // el mismo equipo que la última vez
    reparto: {}, // «finca|operario» → horas exactas en esa finca (si no está, a partes iguales)
    horasPorDefecto: horas,
    maquinas: {}, // id_equipo → horas (se pueden marcar varias)
    gasoil: true,
    notas: '',
  }
}

// yo: id del operario cuando la usa un trabajador (solo sus horas). sinCostes: no enseña dinero.
function JornadaWizard({ fincas, personal, maquinaria, params, onCerrar, onGuardado, yo = null, sinCostes = false }) {
  const [pasoPedido, setPaso] = useState(0)
  const [d, setD] = useState(() => estadoInicial(yo))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(null)
  const set = (c) => setD(prev => ({ ...prev, ...c }))
  const precioGasoil = getParamValue(params, ['precio_gasoil_l', 'coste_gasoleo'], 0)
  const rec = leerRecientes()

  // Personal: los que vinieron la última vez, primero
  const recPeones = rec.peones || []
  const personas = [...personal].sort((a, b) => {
    const pa = recPeones.indexOf(String(a.id_operario)); const pb = recPeones.indexOf(String(b.id_operario))
    return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb) || String(a.nombre).localeCompare(String(b.nombre), 'es')
  })
  const recMaq = rec.maquinas || []
  const maquinas = [...maquinaria].sort((a, b) => {
    const pa = recMaq.indexOf(String(a.id_equipo)); const pb = recMaq.indexOf(String(b.id_equipo))
    return (pa === -1 ? 999 : pa) - (pb === -1 ? 999 : pb)
  })

  const tipoFinal = d.tipo === 'Otros' && d.otroTipo.trim() ? d.otroTipo.trim() : d.tipo
  const idsPeones = Object.keys(d.peones).filter(id => personal.some(p => String(p.id_operario) === id))
  const idsMaquinas = Object.keys(d.maquinas).filter(id => maquinaria.some(m => String(m.id_equipo) === id))

  // Con varias fincas se pregunta cuántas horas ha echado cada persona en cada una.
  // Mientras no se toque, se propone el reparto a partes iguales.
  const varias = d.fincas.length > 1 && idsPeones.length > 0
  const PASOS = varias ? ['fecha', 'fincas', 'trabajo', 'peones', 'reparto', 'maquina', 'resumen'] : PASOS_BASE
  const paso = Math.min(pasoPedido, PASOS.length - 1)
  const horasEn = (finca, op) => {
    const v = d.reparto?.[`${finca}|${op}`]
    return v !== undefined ? v : r2((parseFloat(d.peones[op]) || 0) / (d.fincas.length || 1))
  }
  const totalDe = (op) => (varias ? r2(d.fincas.reduce((t, f) => t + (parseFloat(horasEn(f, op)) || 0), 0)) : (parseFloat(d.peones[op]) || 0))
  const nombreDe = (op) => personal.find(p => String(p.id_operario) === op)?.nombre || op
  const sinReparto = (op) => Object.fromEntries(Object.entries(d.reparto || {}).filter(([k]) => !k.endsWith(`|${op}`)))

  const secciones = () => {
    return [{
      tipo_trabajo: tipoFinal,
      fincas: d.fincas.map(id => ({
        id_finca: id,
        peones: idsPeones.map(op => ({ id_operario: op, horas: r2(parseFloat(horasEn(id, op)) || 0) })).filter(x => x.horas > 0 || !varias),
      })),
      maquinaria: idsMaquinas.map(id => ({ id_equipo: id, horas: parseFloat(d.maquinas[id]) || 0 })),
      include_gasoil: d.gasoil,
    }]
  }
  const ctx = { personal, maquinaria, precioGasoil }
  const costes = costesSecciones(secciones(), ctx)

  // Última jornada apuntada en este móvil: se puede repetir con un toque (solo se revisa el resumen)
  const ultima = (() => {
    const u = rec.ultimaJornada
    if (!u || !u.fincas?.length) return null
    const fs = u.fincas.filter(id => fincas.some(f => String(f.id_finca) === String(id)))
    if (!fs.length) return null
    const peones = yo ? { [String(yo)]: Object.values(u.peones || {})[0] ?? u.horasPorDefecto ?? 8 } : (u.peones || {})
    const trabajo = u.tipo === 'Otros' && u.otroTipo ? u.otroTipo : u.tipo
    const reparto = Object.fromEntries(Object.entries(u.reparto || {}).filter(([k]) => fs.length === u.fincas.length && k.split('|')[1] in peones))
    return { ...u, fincas: fs, peones, reparto, texto: [trabajo, fs.map(id => nombreFinca(fincas, id)).join(', ')].filter(Boolean).join(' · ') }
  })()
  const repetir = () => {
    setD(prev => ({ ...prev, fincas: ultima.fincas.map(String), tipo: ultima.tipo || '', otroTipo: ultima.otroTipo || '', peones: ultima.peones, reparto: ultima.reparto || {}, maquinas: ultima.maquinas || {}, gasoil: ultima.gasoil !== false, horasPorDefecto: ultima.horasPorDefecto || prev.horasPorDefecto }))
    setPaso(99) // al resumen
  }

  const puedeSeguir = {
    fecha: !!d.fecha,
    fincas: d.fincas.length > 0,
    trabajo: !!tipoFinal,
    peones: true,
    reparto: true,
    maquina: true,
    resumen: true,
  }[PASOS[paso]]

  const guardar = async () => {
    setGuardando(true)
    setError('')
    try {
      const datos = laborDesdeSecciones({ fecha: d.fecha, secciones: secciones(), notas: d.notas.trim() || null }, ctx)
      const { error: err, encolado } = await guardarConCola({ tabla: 'labores', datos })
      if (err) throw err
      d.fincas.forEach(id => recordarUso('fincas', id))
      idsPeones.forEach(id => recordarUso('peones', id))
      idsMaquinas.forEach(id => recordarUso('maquinas', id))
      recordar('ultimoTrabajo', d.tipo)
      recordar('ultimoEquipo', idsPeones)
      recordar('horasJornada', d.horasPorDefecto)
      // Para «Repetir la última jornada»
      recordar('ultimaJornada', { fincas: d.fincas, tipo: d.tipo, otroTipo: d.otroTipo, peones: Object.fromEntries(idsPeones.map(id => [id, d.peones[id]])), maquinas: Object.fromEntries(idsMaquinas.map(id => [id, d.maquinas[id]])), gasoil: d.gasoil, horasPorDefecto: d.horasPorDefecto, reparto: varias ? d.reparto : {} })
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
      <Asistente titulo="Jornada" onCerrar={onCerrar}>
        <PantallaHecho
          encolado={hecho.encolado}
          texto={`Jornada del ${fechaLarga(d.fecha)} guardada.`}
          onOtra={() => { setD(estadoInicial(yo)); setPaso(0); setHecho(null) }}
          onCerrar={onCerrar}
        />
      </Asistente>
    )
  }

  const siguiente = () => (paso === PASOS.length - 1 ? guardar() : setPaso(paso + 1))

  return (
    <Asistente
      titulo="Jornada"
      total={PASOS.length}
      paso={paso}
      onCerrar={onCerrar}
      onAtras={() => setPaso(paso - 1)}
      pie={(
        <button type="button" className="btn btn-primary" disabled={!puedeSeguir || guardando} onClick={siguiente}>
          {paso === PASOS.length - 1 ? (guardando ? 'Guardando…' : 'Guardar jornada') : (PASOS[paso] === 'maquina' && !idsMaquinas.length ? 'Sin máquina, seguir' : 'Siguiente')}
        </button>
      )}
    >
      {PASOS[paso] === 'fecha' && (
        <>
          <h3 className="asistente-pregunta">¿Qué día?</h3>
          <SelectorFecha valor={d.fecha} onChange={v => set({ fecha: v })} onRapido={() => setTimeout(() => setPaso(1), 150)} />
          {ultima && (
            <button type="button" className="accion accion-verde repetir-jornada" onClick={repetir}>
              <span className="accion-texto">
                <strong>Repetir la última jornada</strong>
                <span>{ultima.texto}</span>
              </span>
            </button>
          )}
        </>
      )}

      {PASOS[paso] === 'fincas' && (
        <>
          <h3 className="asistente-pregunta">¿En qué finca?</h3>
          <p className="text-muted" style={{ marginTop: -8 }}>Puedes marcar varias.</p>
          <SelectorFincas fincas={fincas} valor={d.fincas} onChange={v => set({ fincas: v, reparto: {} })} />
        </>
      )}

      {PASOS[paso] === 'trabajo' && (
        <>
          <h3 className="asistente-pregunta">¿Qué trabajo?</h3>
          <Chips
            etiqueta="Trabajo"
            opciones={TIPOS_TRABAJO.map(t => ({ valor: t, texto: t }))}
            valor={d.tipo}
            onChange={v => { set({ tipo: v }); if (v !== 'Otros') setTimeout(() => setPaso(paso + 1), 150) }}
          />
          {d.tipo === 'Otros' && (
            <input className="form-input" style={{ marginTop: 12, minHeight: 52, fontSize: '1rem' }} placeholder="¿Cuál?" value={d.otroTipo} onChange={e => set({ otroTipo: e.target.value })} aria-label="Otro trabajo" />
          )}
        </>
      )}

      {PASOS[paso] === 'peones' && (
        <>
          {yo ? (
            <>
              <h3 className="asistente-pregunta">¿Cuántas horas has trabajado?</h3>
              <Stepper etiqueta="Horas trabajadas" valor={d.peones[String(yo)] ?? d.horasPorDefecto} onChange={v => set({ horasPorDefecto: v, peones: { [String(yo)]: v }, reparto: {} })} />
              <p className="text-muted" style={{ marginTop: 12 }}>Toca − o + para cambiar de media en media hora.</p>
            </>
          ) : (
            <>
          <h3 className="asistente-pregunta">¿Quién ha trabajado?</h3>
          <div className="asistente-sub" style={{ marginTop: 0 }}>Horas por persona</div>
          <Stepper valor={d.horasPorDefecto} onChange={v => {
            // Cambiar las horas por defecto actualiza a todos los que tenían las anteriores
            set({ horasPorDefecto: v, reparto: {}, peones: Object.fromEntries(Object.entries(d.peones).map(([k, h]) => [k, String(h) === String(d.horasPorDefecto) ? v : h])) })
          }} />
          <div className="asistente-sub">Toca para marcar</div>
          {personas.length === 0 && <p className="text-muted">No hay personal guardado.</p>}
          {personas.map(p => {
            const id = String(p.id_operario)
            const marcado = id in d.peones
            return (
              <div key={id} className="fila-persona">
                <button
                  type="button"
                  className={`chip${marcado ? ' sel' : ''}`}
                  style={{ flex: 1 }}
                  role="checkbox"
                  aria-checked={marcado}
                  onClick={() => {
                    const n = { ...d.peones }
                    if (marcado) delete n[id]; else n[id] = d.horasPorDefecto
                    set({ peones: n, reparto: sinReparto(id) })
                  }}
                >
                  {p.nombre}
                </button>
                {marcado && <Stepper etiqueta={`Horas de ${p.nombre}`} valor={d.peones[id]} onChange={v => set({ peones: { ...d.peones, [id]: v }, reparto: sinReparto(id) })} />}
              </div>
            )
          })}
          {d.fincas.length > 1 && idsPeones.length > 0 && (
            <p className="text-muted text-sm" style={{ marginTop: 10 }}>En el paso siguiente dices cuántas horas en cada finca.</p>
          )}
            </>
          )}
        </>
      )}

      {PASOS[paso] === 'reparto' && (
        <>
          <h3 className="asistente-pregunta">¿Cuántas horas en cada finca?</h3>
          <p className="text-muted" style={{ marginTop: -8 }}>Pon las horas exactas. Si no las tocas, se reparten a partes iguales.</p>
          {d.fincas.map(f => {
            const finca = fincas.find(x => String(x.id_finca) === String(f))
            const detalle = [finca?.cultivo, finca?.poligono && finca?.parcela ? `Pol. ${finca.poligono} · Parc. ${finca.parcela}` : ''].filter(Boolean).join(' · ')
            return (
              <div key={f} className="reparto-finca">
                <div className="reparto-finca-titulo"><strong>{nombreFinca(fincas, f) || f}</strong>{detalle && <span>{detalle}</span>}</div>
                {idsPeones.map(op => (
                  <div key={op} className="fila-persona">
                    {idsPeones.length > 1 && <span className="reparto-nombre">{nombreDe(op)}</span>}
                    <Stepper etiqueta={`Horas de ${nombreDe(op)} en ${nombreFinca(fincas, f)}`} valor={horasEn(f, op)} onChange={v => set({ reparto: { ...d.reparto, [`${f}|${op}`]: v } })} />
                  </div>
                ))}
              </div>
            )
          })}
          <div className="reparto-total" role="status">
            {idsPeones.map(op => <div key={op}><span>{yo ? 'Total del día' : `Total de ${nombreDe(op)}`}</span><strong>{hTxt(totalDe(op))}</strong></div>)}
          </div>
        </>
      )}

      {PASOS[paso] === 'maquina' && (
        <>
          <h3 className="asistente-pregunta">¿Con qué máquinas?</h3>
          <p className="text-muted" style={{ marginTop: -8 }}>Puedes marcar varias. Si no hubo máquina, sigue sin marcar ninguna.</p>
          {maquinas.length === 0 && <p className="text-muted">No hay maquinaria guardada.</p>}
          {maquinas.map(m => {
            const id = String(m.id_equipo)
            const marcada = id in d.maquinas
            return (
              <div key={id} className="fila-persona">
                <button
                  type="button"
                  className={`chip${marcada ? ' sel' : ''}`}
                  style={{ flex: 1 }}
                  role="checkbox"
                  aria-checked={marcada}
                  onClick={() => {
                    const n = { ...d.maquinas }
                    if (marcada) delete n[id]; else n[id] = d.horasPorDefecto
                    set({ maquinas: n })
                  }}
                >
                  {nombreEquipo(m)}
                </button>
                {marcada && <Stepper etiqueta={`Horas de ${nombreEquipo(m)}`} valor={d.maquinas[id]} onChange={v => set({ maquinas: { ...d.maquinas, [id]: v } })} />}
              </div>
            )
          })}
          {idsMaquinas.length > 0 && (
            <>
              <label className="chip" style={{ marginTop: 14, width: '100%' }}>
                <input type="checkbox" checked={d.gasoil} onChange={e => set({ gasoil: e.target.checked })} style={{ width: 22, height: 22 }} />
                Contar el gasoil
              </label>
            </>
          )}
        </>
      )}

      {PASOS[paso] === 'resumen' && (
        <>
          <h3 className="asistente-pregunta">¿Está bien?</h3>
          <Resumen filas={[
            ['Día', fechaLarga(d.fecha)],
            ['Finca', d.fincas.map(id => nombreFinca(fincas, id)).join(', ')],
            ['Trabajo', tipoFinal],
            ['Personas', idsPeones.length ? idsPeones.map(id => `${nombreDe(id)} (${hTxt(totalDe(id))})`).join(', ') : 'Nadie'],
            varias && ['Horas en cada finca', (
              <span className="resumen-reparto">
                {d.fincas.map(f => <span key={f}>{nombreFinca(fincas, f)}: {idsPeones.map(op => (idsPeones.length > 1 ? `${nombreDe(op).split(' ')[0]} ${hTxt(horasEn(f, op))}` : hTxt(horasEn(f, op)))).join(' · ')}</span>)}
              </span>
            )],
            [idsMaquinas.length > 1 ? 'Máquinas' : 'Máquina', idsMaquinas.length ? idsMaquinas.map(id => `${nombreEquipo(maquinaria.find(m => String(m.id_equipo) === id) || { id_equipo: id })} (${d.maquinas[id]} h)`).join(', ') : 'No'],
            ...(sinCostes ? [] : [['Coste', eur(costes.total)]]),
          ]} />
          <div className="asistente-sub">Nota (opcional)</div>
          <textarea className="form-input" rows={2} style={{ fontSize: '1rem' }} placeholder="Puedes dictar con el micrófono del teclado" value={d.notas} onChange={e => set({ notas: e.target.value })} aria-label="Nota" />
          {error && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
        </>
      )}
    </Asistente>
  )
}

export default JornadaWizard
