import { useEffect, useRef, useState } from 'react'
import { escucharDeshacer, SEGUNDOS_DESHACER } from '../utils/deshacer'

// Aviso inferior «Borrando… · Deshacer» (ver utils/deshacer.js)
function AvisoDeshacer() {
  const [aviso, setAviso] = useState(null) // { texto, resolve }
  const temporizador = useRef(null)

  useEffect(() => escucharDeshacer((nuevo) => {
    // Si había otro borrado esperando, se confirma ya
    setAviso(previo => { if (previo) previo.resolve(true); return nuevo })
  }), [])

  useEffect(() => {
    if (!aviso) return undefined
    temporizador.current = setTimeout(() => { aviso.resolve(true); setAviso(null) }, SEGUNDOS_DESHACER * 1000)
    return () => clearTimeout(temporizador.current)
  }, [aviso])

  if (!aviso) return null
  const deshacer = () => { clearTimeout(temporizador.current); aviso.resolve(false); setAviso(null) }

  return (
    <div className="aviso-deshacer" role="alert">
      <span className="aviso-deshacer-texto">Borrando {aviso.texto || 'el registro'}…</span>
      <button type="button" className="aviso-deshacer-btn" onClick={deshacer}>Deshacer</button>
      <span className="aviso-deshacer-barra" style={{ animationDuration: `${SEGUNDOS_DESHACER}s` }} aria-hidden="true" />
    </div>
  )
}

export default AvisoDeshacer
