// Consulta pública del SIGPAC (FEGA, sigpac-hubcloud.es): superficie, uso, pendiente, regadío y
// contorno de cada recinto a partir de provincia, municipio, polígono y parcela. No necesita claves.
// Solo funciona con cobertura; los nombres de municipio se guardan en el móvil para no pedirlos cada vez.
import { normal } from './liquidaciones'

const BASE = 'https://sigpac-hubcloud.es'

export const USOS_SIGPAC = {
  VI: 'Viñedo', OV: 'Olivar', VO: 'Viñedo-olivar', VF: 'Viñedo-frutal', FL: 'Frutos secos y olivar', FS: 'Frutos secos',
  FV: 'Frutos secos y viñedo', FY: 'Frutales', OF: 'Olivar-frutal', OC: 'Olivar-cítricos', CI: 'Cítricos', TA: 'Tierra arable',
  TH: 'Huerta', IV: 'Invernadero', PS: 'Pastizal', PR: 'Pasto arbustivo', PA: 'Pasto con arbolado', FO: 'Forestal',
  MT: 'Matorral', IM: 'Improductivo', CA: 'Viales', ED: 'Edificaciones', ZU: 'Zona urbana', AG: 'Agua', ZC: 'Zona concentrada',
}
export const textoUso = (u) => (u ? `${u}${USOS_SIGPAC[u] ? ` · ${USOS_SIGPAC[u]}` : ''}` : '')

// Usos que encajan con cada cultivo de la app
const USOS_CULTIVO = { vina: ['VI', 'VO', 'VF', 'FV'], olivar: ['OV', 'VO', 'FL', 'OF', 'OC'] }
export function usoEncaja(cultivo, uso) {
  const c = normal(cultivo)
  const lista = [...(c.includes('vina') ? USOS_CULTIVO.vina : []), ...(c.includes('olivar') ? USOS_CULTIVO.olivar : [])]
  return !lista.length || lista.includes(uso)
}

async function pedir(ruta) {
  const r = await fetch(`${BASE}${ruta}`)
  if (!r.ok) throw new Error(`SIGPAC no responde (${r.status}). Prueba más tarde.`)
  return r.json()
}

const CACHE = 'agrotrack-sigpac-codigos'
const leerCache = () => { try { return JSON.parse(localStorage.getItem(CACHE)) || {} } catch { return {} } }
async function codigos(nombre) {
  const cache = leerCache()
  if (cache[nombre]) return cache[nombre]
  const d = await pedir(`/codigossigpac/${nombre}.json`)
  const lista = (d.codigos || []).map(c => ({ codigo: Number(c.codigo), nombre: String(c.descripcion || '') }))
  try { localStorage.setItem(CACHE, JSON.stringify({ ...cache, [nombre]: lista })) } catch { /* sin almacenamiento */ }
  return lista
}

// «ALBUERA (LA)» y «La Albuera» tienen que coincidir
const clave = (s) => {
  let t = normal(s).replace(/[^a-z0-9() ]/g, ' ')
  const art = t.match(/\((el|la|los|las|l)\)\s*$/)
  if (art) t = `${art[1]} ${t.replace(/\((el|la|los|las|l)\)\s*$/, '')}`
  return t.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Código SIGPAC de la provincia («06», «6» o «Badajoz») */
export async function codigoProvincia(valor) {
  const n = parseInt(valor, 10)
  if (n > 0) return n
  if (!valor) return null
  const p = (await codigos('provincia')).find(x => clave(x.nombre) === clave(valor))
  return p ? p.codigo : null
}

/** Municipios de una provincia, para elegir el correcto si el nombre no coincide */
export const municipiosDe = (prov) => codigos(`municipio${prov}`)

/** Código SIGPAC del municipio (número o nombre) */
export async function codigoMunicipio(prov, valor) {
  const n = parseInt(valor, 10)
  if (String(n) === String(valor).trim()) return n
  if (!valor) return null
  const lista = await municipiosDe(prov)
  const k = clave(valor)
  return (lista.find(m => clave(m.nombre) === k) || lista.find(m => clave(m.nombre).startsWith(k) || k.startsWith(clave(m.nombre))))?.codigo ?? null
}

const entero = (v, porDefecto = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : porDefecto }

/** Recintos pedidos en la finca («1, 3» → [1, 3]); vacío = todos */
export const recintosDe = (f) => String(f?.recinto ?? '').split(/[,;\s]+/).map(x => parseInt(x, 10)).filter(n => n > 0)

/**
 * Consulta una finca en el SIGPAC.
 * @returns {{ estado: 'ok'|'faltan'|'municipio'|'no-existe', faltan?, prov?, mun?, recintos?, todos? }}
 */
export async function consultarFinca(f) {
  const faltan = ['provincia', 'termino_municipal', 'poligono', 'parcela'].filter(k => !String(f?.[k] ?? '').trim())
  if (faltan.length) return { estado: 'faltan', faltan }
  const prov = await codigoProvincia(f.provincia)
  if (!prov) return { estado: 'faltan', faltan: ['provincia'] }
  const mun = await codigoMunicipio(prov, f.termino_municipal)
  if (!mun) return { estado: 'municipio', prov }
  const ruta = [prov, mun, entero(f.agregado), entero(f.zona), entero(f.poligono, -1), entero(f.parcela, -1)].join('/')
  const todos = await pedir(`/servicioconsultassigpac/query/recinfoparc/${ruta}.json`)
  if (!Array.isArray(todos) || !todos.length) return { estado: 'no-existe', prov, mun }
  const pedidos = recintosDe(f)
  const recintos = pedidos.length ? todos.filter(r => pedidos.includes(Number(r.recinto))) : todos
  return { estado: 'ok', prov, mun, recintos, todos, recintosNoEncontrados: pedidos.filter(n => !todos.some(r => Number(r.recinto) === n)) }
}

/** Resumen de varios recintos: superficie, usos, regadío, pendiente media ponderada */
export function resumenRecintos(recintos = []) {
  const sup = recintos.reduce((s, r) => s + (parseFloat(r.superficie) || 0), 0)
  const usos = [...new Set(recintos.map(r => r.uso_sigpac).filter(Boolean))]
  const pendiente = sup ? recintos.reduce((s, r) => s + (parseFloat(r.pendiente_media) || 0) * (parseFloat(r.superficie) || 0), 0) / sup : null
  const regadio = recintos.some(r => (parseFloat(r.coef_regadio) || 0) > 0) ? 'Regadío' : 'Secano'
  return { superficie: Math.round(sup * 10000) / 10000, usos, pendiente: pendiente == null ? null : Math.round(pendiente * 10) / 10, regadio }
}

/** Anillos de un WKT POLYGON/MULTIPOLYGON como listas de [lon, lat] */
export function anillosWKT(wkt) {
  return (String(wkt || '').match(/\(([-\d.\s,]+)\)/g) || [])
    .map(g => g.replace(/[()]/g, '').split(',').map(p => p.trim().split(/\s+/).map(Number)).filter(p => p.length >= 2 && p.every(Number.isFinite)))
    .filter(a => a.length > 2)
}

/** Punto central aproximado (para «Cómo llegar») */
export function centro(recintos = []) {
  const pts = recintos.flatMap(r => anillosWKT(r.wkt).flat())
  if (!pts.length) return null
  const lon = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const lat = pts.reduce((s, p) => s + p[1], 0) / pts.length
  return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 }
}
