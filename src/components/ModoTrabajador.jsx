// Pantalla única para los trabajadores: apuntar su jornada, ver sus horas y los recordatorios.
// Sin dinero, sin menús y con letra grande. El titular decide quién entra así en Ajustes → Trabajadores.
import { useEffect, useMemo, useState } from 'react'
import { fetchAll } from '../utils/fetchAll'
import { parseSecciones } from '../utils/labores'
import { elementosEnCola, useColaPendiente } from '../utils/offline'
import { getIcon } from '../utils/lucideIcons'
import { Marca } from './TopBar'
import AccionesApuntar from './campo/AccionesApuntar'
import RecordatoriosCard from './RecordatoriosCard'

const horasDe = (labor, yo) => {
  let h = 0
  const fincas = new Set()
  const tipos = new Set()
  for (const sec of parseSecciones(labor)) {
    for (const f of sec.fincas || []) {
      for (const p of f.peones || []) {
        if (String(p.id_operario) === String(yo)) { h += parseFloat(p.horas) || 0; fincas.add(String(f.id_finca)); if (sec.tipo_trabajo) tipos.add(sec.tipo_trabajo) }
      }
    }
  }
  return { horas: Math.round(h * 100) / 100, fincas: [...fincas], tipos: [...tipos] }
}
const horasTxt = (h) => `${String(h).replace('.', ',')} h`

function ModoTrabajador({ rol, fincas, personal, maquinaria, params, letra, onLogout, onDataChange }) {
  const yo = rol.id_operario
  const persona = personal.find(p => String(p.id_operario) === String(yo))
  const nombre = (persona?.nombre || rol.nombre || '').split(/\s+/)[0]
  const [labores, setLabores] = useState([])
  const [cargado, setCargado] = useState(false)
  const { pendientes, enLinea } = useColaPendiente()

  const cargar = async () => {
    const { data } = await fetchAll('labores', q => q.order('fecha', { ascending: false }))
    if (data) setLabores(data)
    setCargado(true)
  }
  useEffect(() => {
    cargar()
    window.addEventListener('agrotrack-cola-enviada', cargar)
    return () => window.removeEventListener('agrotrack-cola-enviada', cargar)
  }, [])

  const mes = new Date().toISOString().substring(0, 7)
  const mias = useMemo(() => {
    const enCola = elementosEnCola().filter(e => e.tabla === 'labores').map(e => ({ ...e.datos, id_labor: `cola-${e.id}`, enCola: true }))
    return [...enCola, ...labores]
      .map(l => ({ l, ...horasDe(l, yo) }))
      .filter(x => x.horas > 0)
      .sort((a, b) => String(b.l.fecha).localeCompare(String(a.l.fecha)))
  }, [labores, yo, pendientes])
  const horasMes = mias.filter(x => String(x.l.fecha).startsWith(mes)).reduce((s, x) => s + x.horas, 0)
  const diasMes = new Set(mias.filter(x => String(x.l.fecha).startsWith(mes)).map(x => String(x.l.fecha).substring(0, 10))).size
  const nombreFinca = (id) => fincas.find(f => String(f.id_finca) === id)?.nombre || ''
  const fechaTxt = (f) => new Date(`${String(f).substring(0, 10)}T00:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <div className="app-container modo-trabajador">
      <header className="topbar">
        <div className="topbar-inner">
          <span className="marca" style={{ cursor: 'default' }}><Marca /><span className="marca-nombre">Tempero</span></span>
          <div className="topbar-acciones" style={{ marginLeft: 'auto' }}>
            {!enLinea && <span className="estado-pill sin-red" role="status">{getIcon('CloudOff', { size: 16 })}<span>Sin cobertura{pendientes ? ` · ${pendientes}` : ''}</span></span>}
            <button type="button" className="icono-btn boton-letra" onClick={letra.siguiente} aria-label={`Tamaño de letra: ${letra.texto}. Tocar para cambiar`}>
              <span aria-hidden="true">Aa</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        <div className="inicio">
          <header className="inicio-saludo">
            <p className="inicio-fecha">{new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())}</p>
            <h1>Hola{nombre ? `, ${nombre}` : ''}</h1>
          </header>

          {!yo && (
            <div className="alert alert-error" role="alert">
              Tu usuario todavía no está unido a tu ficha de trabajador. Pídele al titular que lo haga en Ajustes → Trabajadores.
            </div>
          )}

          <section className="inicio-bloque" aria-labelledby="t-apuntar">
            <h2 id="t-apuntar" className="bloque-titulo">¿Qué quieres apuntar?</h2>
            <AccionesApuntar modo="tiles" fincas={fincas} personal={personal} maquinaria={maquinaria} params={params}
              yo={yo} sinCostes solo={['jornada', 'tratamiento', 'nota']} onDataChange={() => { cargar(); onDataChange?.() }} />
          </section>

          <section className="panel" aria-labelledby="t-horas">
            <div className="panel-cabecera">
              <h2 id="t-horas">{getIcon('Clock', { size: 20 })} Mis horas</h2>
              <span className="panel-nota">Este mes</span>
            </div>
            <div className="cifras" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="cifra cifra-destacada" style={{ cursor: 'default' }}>
                <span className="cifra-etiqueta">Horas</span>
                <span className="cifra-valor">{horasTxt(Math.round(horasMes * 100) / 100)}</span>
              </div>
              <div className="cifra" style={{ cursor: 'default' }}>
                <span className="cifra-etiqueta">Días trabajados</span>
                <span className="cifra-valor">{diasMes}</span>
              </div>
            </div>
            {!cargado ? <p className="panel-vacio">Cargando…</p> : mias.length === 0 ? (
              <p className="panel-vacio" style={{ marginTop: 12 }}>Todavía no hay jornadas apuntadas a tu nombre.</p>
            ) : (
              <ul className="lista-recordatorios" style={{ marginTop: 12 }}>
                {mias.slice(0, 10).map(x => (
                  <li key={x.l.id_labor}>
                    <div className="recordatorio-texto">
                      <span style={{ textTransform: 'capitalize' }}>{fechaTxt(x.l.fecha)}</span> · <strong>{horasTxt(x.horas)}</strong>
                      <span className="recordatorio-meta">
                        <span>{[x.tipos.join(', '), x.fincas.map(nombreFinca).filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>
                        {x.l.enCola && <span className="etiqueta etiqueta-ambar">Se enviará con cobertura</span>}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="panel-pie">Si alguna está mal, díselo al titular: solo él puede corregirla.</p>
          </section>

          <RecordatoriosCard fincas={fincas} max={5} />

          <button type="button" className="btn btn-grande-sec" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={onLogout}>
            {getIcon('LogOut', { size: 20 })} Salir
          </button>
        </div>
      </main>
    </div>
  )
}

export default ModoTrabajador
