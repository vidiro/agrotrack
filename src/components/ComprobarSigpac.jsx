// Comprueba cada finca contra el SIGPAC y propone rellenar uso, superficie, recintos y secano/regadío.
import { useState } from 'react'
import { anillosWKT, centro, consultarFinca, municipiosDe, recintosDe, resumenRecintos, textoUso, usoEncaja } from '../utils/sigpac'

const haTxt = (v) => `${(parseFloat(v) || 0).toLocaleString('es-ES', { maximumFractionDigits: 4 })} ha`
const SIN_CULTIVO = ['IM', 'CA', 'ED', 'AG', 'ZU']
const nombreBonito = (s) => String(s).toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|El|Y)\b/g, (w) => w.toLowerCase()).replace(/^./, c => c.toUpperCase())

function Contorno({ recintos, todos }) {
  const anillos = (todos || recintos).flatMap(r => anillosWKT(r.wkt).map(a => ({ a, sel: recintos.includes(r) })))
  if (!anillos.length) return null
  const lat0 = anillos[0].a[0][1] * Math.PI / 180
  const P = (p) => [p[0] * Math.cos(lat0), -p[1]]
  const pts = anillos.flatMap(x => x.a.map(P))
  const xs = pts.map(p => p[0]); const ys = pts.map(p => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const w = x1 - x0 || 1e-6; const h = y1 - y0 || 1e-6
  const m = Math.max(w, h) * 0.08
  return (
    <svg className="sigpac-contorno" viewBox={`${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Contorno de la parcela en el SIGPAC">
      {anillos.map((x, i) => (
        <polygon key={i} points={x.a.map(P).map(p => p.join(',')).join(' ')} className={x.sel ? 'sel' : ''} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  )
}

function Resultado({ f, r, guardarCampo, volver }) {
  const [municipios, setMunicipios] = useState(null)
  if (r.cargando) return <p className="text-muted">Consultando el SIGPAC…</p>
  if (r.error) return <p className="sigpac-mal">{r.error}</p>
  const res = r.res
  if (res.estado === 'faltan') return <p className="sigpac-aviso">Faltan datos para buscarla: {res.faltan.map(k => ({ termino_municipal: 'municipio', poligono: 'polígono' }[k] || k)).join(', ')}.</p>
  if (res.estado === 'no-existe') return <p className="sigpac-mal">Esa parcela no existe en el SIGPAC. Revisa polígono y parcela (agregado y zona suelen ser 0).</p>
  if (res.estado === 'municipio') {
    return (
      <div className="sigpac-aviso">
        <p>No encuentro el municipio «{f.termino_municipal}» en el SIGPAC. Elige el correcto:</p>
        {municipios
          ? (
            <select className="form-select" defaultValue="" aria-label={`Municipio SIGPAC de ${f.nombre}`} onChange={async e => { if (!e.target.value) return; await guardarCampo('fincas', 'id_finca', f.id_finca, { termino_municipal: nombreBonito(e.target.value) }); volver({ ...f, termino_municipal: e.target.value }) }}>
              <option value="">Elegir municipio…</option>
              {municipios.map(m => <option key={m.codigo} value={m.nombre}>{nombreBonito(m.nombre)}</option>)}
            </select>
          )
          : <button type="button" className="btn btn-small" onClick={() => municipiosDe(res.prov).then(setMunicipios)}>Ver municipios</button>}
      </div>
    )
  }

  const sel = res.recintos
  const pedidos = recintosDe(f)
  const propuestos = pedidos.length ? pedidos : res.todos.filter(x => !SIN_CULTIVO.includes(x.uso_sigpac) && usoEncaja(f.cultivo, x.uso_sigpac)).map(x => Number(x.recinto))
  const avisos = []
  if (!pedidos.length && res.todos.length > 1) avisos.push(`La parcela tiene ${res.todos.length} recintos. Propongo ${propuestos.length === 1 ? 'el' : 'los'} ${propuestos.join(', ') || '—'} por su uso.`)
  if (res.recintosNoEncontrados.length) avisos.push(`El recinto ${res.recintosNoEncontrados.join(', ')} no existe en esta parcela.`)
  const final = (pedidos.length ? sel : res.todos.filter(x => propuestos.includes(Number(x.recinto))))
  const sf = resumenRecintos(final.length ? final : sel)
  const usosMal = sf.usos.filter(u => !usoEncaja(f.cultivo, u) && !SIN_CULTIVO.includes(u))
  if (usosMal.length) avisos.push(`En el SIGPAC figura como ${usosMal.map(textoUso).join(', ')}, no como ${String(f.cultivo || '').toLowerCase()}. Si has plantado, hay que actualizarlo en la PAC.`)
  const supTempero = parseFloat(f.superficie_sigpac ?? f.superficie_total_ha)
  if (Number.isFinite(supTempero) && Math.abs(supTempero - sf.superficie) > 0.0005) avisos.push(`En Tempero pones ${haTxt(supTempero)}; en el SIGPAC son ${haTxt(sf.superficie)}.`)
  const coincide = !avisos.length && String(f.uso_sigpac || '') === sf.usos.join(', ') && (f.regadio || '') === sf.regadio && pedidos.length > 0
  const c = centro(final.length ? final : sel)

  const guardar = () => guardarCampo('fincas', 'id_finca', f.id_finca, {
    recinto: (final.length ? final : sel).map(x => x.recinto).join(', '),
    uso_sigpac: sf.usos.join(', ') || null,
    superficie_sigpac: sf.superficie || null,
    regadio: sf.regadio,
  })

  return (
    <div className="sigpac-ok">
      <Contorno recintos={final.length ? final : sel} todos={res.todos} />
      <div className="sigpac-datos">
        <p><strong>{haTxt(sf.superficie)}</strong> · {sf.usos.map(textoUso).join(', ')} · {sf.regadio}{sf.pendiente != null ? ` · pendiente ${String(sf.pendiente).replace('.', ',')} %` : ''}</p>
        <p className="text-muted text-sm">Recintos: {res.todos.map(x => `${x.recinto} (${x.uso_sigpac}, ${haTxt(x.superficie)})`).join(' · ')}</p>
        {avisos.map((a, i) => <p key={i} className="sigpac-aviso">{a}</p>)}
        <div className="sigpac-acciones">
          {coincide
            ? <span className="sigpac-bien">Coincide con el SIGPAC</span>
            : <button type="button" className="btn btn-small btn-primary" onClick={guardar}>Guardar los datos del SIGPAC</button>}
          {c && <a className="btn btn-small" href={`https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lon}`} target="_blank" rel="noopener noreferrer">Cómo llegar</a>}
        </div>
      </div>
    </div>
  )
}

function ComprobarSigpac({ fincas = [], guardarCampo }) {
  const [res, setRes] = useState({})
  const [trabajando, setTrabajando] = useState(false)

  const comprobar = async (f) => {
    setRes(prev => ({ ...prev, [f.id_finca]: { cargando: true } }))
    try {
      const r = await consultarFinca(f)
      setRes(prev => ({ ...prev, [f.id_finca]: { res: r } }))
    } catch (err) {
      setRes(prev => ({ ...prev, [f.id_finca]: { error: navigator.onLine ? (err.message || 'No se pudo consultar el SIGPAC') : 'Sin cobertura: el SIGPAC solo se puede consultar con conexión.' } }))
    }
  }
  const todas = async () => {
    setTrabajando(true)
    for (const f of fincas) await comprobar(f) // de una en una, para no saturar el servicio
    setTrabajando(false)
  }
  const hechas = Object.keys(res).length

  return (
    <div className="card">
      <div className="card-title">Comprobar con el SIGPAC</div>
      <p className="text-muted text-sm" style={{ marginTop: -8 }}>Con provincia, municipio, polígono y parcela, Tempero pregunta al SIGPAC (FEGA) la superficie, el uso, los recintos y si es secano o regadío, y te dice si algo no cuadra.</p>
      <button type="button" className="btn btn-primary" onClick={todas} disabled={trabajando || !fincas.length}>{trabajando ? 'Consultando…' : hechas ? 'Volver a comprobar todas' : 'Comprobar todas las fincas'}</button>
      {hechas > 0 && (
        <ul className="sigpac-lista">
          {fincas.filter(f => res[f.id_finca]).map(f => (
            <li key={f.id_finca}>
              <div className="sigpac-cab"><strong>{f.nombre}</strong><span className="text-muted text-sm">{[f.termino_municipal, f.poligono && `pol. ${f.poligono}`, f.parcela && `parc. ${f.parcela}`].filter(Boolean).join(' · ')}</span></div>
              <Resultado f={f} r={res[f.id_finca]} guardarCampo={guardarCampo} volver={comprobar} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ComprobarSigpac
