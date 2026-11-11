// Borrado con «Deshacer»: en lugar de una ventana de «¿Seguro?», se avisa de que se va a borrar
// y hay unos segundos para arrepentirse. Si no se toca nada, se borra.
const EVENTO = 'agrotrack-deshacer'
export const SEGUNDOS_DESHACER = 6

/**
 * @param {string} texto - qué se borra, p. ej. «el gasto de 45 €»
 * @returns {Promise<boolean>} true si hay que borrar; false si se pulsó «Deshacer»
 */
export function confirmarBorrado(texto) {
  if (typeof window === 'undefined') return Promise.resolve(true)
  return new Promise(resolve => {
    window.dispatchEvent(new CustomEvent(EVENTO, { detail: { texto: limpiar(texto), resolve } }))
  })
}

// «¿Eliminar este gasto?» → «este gasto»
function limpiar(t) {
  return String(t || '')
    .replace(/^¿\s*(Eliminar|Borrar|Quitar)\s+/i, '')
    .replace(/\?.*$/s, '')
    .trim()
}

export function escucharDeshacer(fn) {
  const h = (e) => fn(e.detail)
  window.addEventListener(EVENTO, h)
  return () => window.removeEventListener(EVENTO, h)
}
