// Perfil de quien ha entrado: «titular» (ve todo) o «trabajador» (solo apunta y ve sus horas).
// Se lee de la tabla usuarios_app (migración v2.2). Si la tabla no existe o el correo no está, es titular.
// El perfil se guarda en el móvil para que funcione sin cobertura.
import { useEffect, useState } from 'react'
import { supabase } from '../data/supabaseClient'
import { isMissingTable } from './fetchAll'

const CLAVE = 'agrotrack-rol'
const leer = (email) => { try { const g = JSON.parse(localStorage.getItem(CLAVE)); return g && g.email === email ? g : null } catch { return null } }

export function useRol(session) {
  const email = String(session?.user?.email || '').toLowerCase()
  const [estado, setEstado] = useState(() => leer(email) || { email, rol: null, id_operario: null, nombre: '' })

  useEffect(() => {
    if (!email) return undefined
    let vivo = true
    const guardado = leer(email)
    if (guardado) setEstado(guardado)
    ;(async () => {
      const { data, error } = await supabase.from('usuarios_app').select('*').eq('email', email).limit(1)
      if (!vivo) return
      if (error) {
        // Sin cobertura: vale lo guardado. Sin la tabla: todos son titulares.
        if (isMissingTable(error) || !guardado) setEstado({ email, rol: guardado?.rol || 'titular', id_operario: guardado?.id_operario || null, nombre: guardado?.nombre || '' })
        return
      }
      const fila = data?.[0]
      const nuevo = { email, rol: fila?.rol === 'trabajador' ? 'trabajador' : 'titular', id_operario: fila?.id_operario || null, nombre: fila?.nombre || '' }
      setEstado(nuevo)
      try { localStorage.setItem(CLAVE, JSON.stringify(nuevo)) } catch { /* sin almacenamiento */ }
    })()
    return () => { vivo = false }
  }, [email])

  return estado.email === email ? estado : { email, rol: null, id_operario: null, nombre: '' }
}
