// Tamaño de letra de la app: normal, grande o muy grande.
// En el móvil se empieza en «grande» (vista cansada, sol); cada uno lo cambia con el botón «Aa».
import { useEffect, useState } from 'react'

const CLAVE = 'agrotrack-letra'
export const TAMANOS = [
  { id: 'normal', texto: 'Normal' },
  { id: 'grande', texto: 'Grande' },
  { id: 'muy-grande', texto: 'Muy grande' },
]

function inicial() {
  try {
    const g = localStorage.getItem(CLAVE)
    if (TAMANOS.some(t => t.id === g)) return g
  } catch { /* sin almacenamiento */ }
  return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 768px)').matches ? 'grande' : 'normal'
}

export function useLetra() {
  const [letra, setLetra] = useState(inicial)
  useEffect(() => {
    const cl = document.documentElement.classList
    cl.toggle('letra-grande', letra === 'grande')
    cl.toggle('letra-muy-grande', letra === 'muy-grande')
    try { localStorage.setItem(CLAVE, letra) } catch { /* sin almacenamiento */ }
  }, [letra])
  const siguiente = () => setLetra(l => TAMANOS[(TAMANOS.findIndex(t => t.id === l) + 1) % TAMANOS.length].id)
  return { letra, setLetra, siguiente, texto: TAMANOS.find(t => t.id === letra)?.texto }
}
