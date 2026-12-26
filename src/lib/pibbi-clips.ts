/**
 * PIBBI en video (dic 2026, en preparación): clips cortos hechos en Muse a
 * partir de la imagen original de PIBBI, ya sin el fondo verde, guardados
 * como WebP animado con transparencia (se ve igual en Android y iPhone,
 * en claro y oscuro). Cada clip empieza y termina en la postura base, así
 * que PIBBI cambia de uno a otro sin brincos: se espera a que el clip
 * vuelva a la postura base y ahí entra el siguiente.
 *
 * Lógica pura, sin React ni DOM, para poder probarla.
 */
export type AccionPibbi =
  | 'reposo' | 'anotar' | 'cuentas' | 'leer' | 'sobres' | 'metas' | 'avisos'
  | 'escuchar' | 'foto' | 'pensar' | 'error' | 'festejo'

export interface ClipPibbi {
  /** Ruta pública del WebP animado, ej. /pibbi/clips/anotar-1.webp */
  src: string
  /** Duración de una vuelta completa del clip, en milisegundos. */
  ms: number
  /**
   * Tramos (inicio y fin en ms) en los que PIBBI está en la postura base.
   * El reposo los trae porque a media vuelta voltea a un lado; ahí no se
   * cambia de clip, se espera al siguiente tramo.
   */
  bases?: [number, number][]
}

/** clips.json: cada acción puede tener varias versiones. */
export type ManifiestoClips = Partial<Record<AccionPibbi, ClipPibbi[]>>

export interface ReaccionParaClip {
  tipo: 'salto' | 'baile' | 'pensando'
  texto: string
}

/** La ventana en la que estás decide qué hace PIBBI al llegar (una vuelta). */
export function accionPorVentana(pathname: string): AccionPibbi | null {
  if (pathname.startsWith('/movimientos')) return 'leer'
  if (pathname.startsWith('/presupuesto')) return 'sobres'
  if (pathname.startsWith('/plan')) return 'metas'
  if (pathname.startsWith('/recordatorios')) return 'avisos'
  return null
}

/** Lo que PIBBI está haciendo por ti manda sobre la ventana. */
export function accionPorReaccion(r: ReaccionParaClip | null): AccionPibbi | null {
  if (!r) return null
  if (r.tipo === 'baile') return 'festejo'
  if (r.tipo === 'pensando') {
    const t = r.texto.toLowerCase()
    if (t.includes('escucho')) return 'escuchar'
    if (t.includes('foto') || t.includes('ticket')) return 'foto'
    if (t.includes('cuentas')) return 'cuentas'
    if (t.includes('pens')) return 'pensar'
    return 'anotar'
  }
  return null
}

/**
 * Elige el clip de la acción; si esa acción aún no tiene clip, usa la
 * acción de respaldo (cuentas ↔ anotar, etc.) y al final el reposo.
 */
const RESPALDO: Partial<Record<AccionPibbi, AccionPibbi[]>> = {
  sobres: ['cuentas', 'anotar'],
  metas: ['cuentas'],
  avisos: ['leer'],
  cuentas: ['anotar'],
  pensar: ['leer'],
  foto: ['anotar'],
  escuchar: ['reposo'],
  festejo: ['reposo'],
  error: ['reposo'],
}
export function elegirClip(accion: AccionPibbi, m: ManifiestoClips | null, azar = Math.random()): { accion: AccionPibbi; clip: ClipPibbi } | null {
  if (!m) return null
  for (const a of [accion, ...(RESPALDO[accion] ?? []), 'reposo' as AccionPibbi]) {
    const lista = m[a]
    if (lista && lista.length) return { accion: a, clip: lista[Math.min(lista.length - 1, Math.floor(azar * lista.length))] }
  }
  return null
}

/**
 * Milisegundos que faltan para que el clip vuelva a la postura base.
 * Con tramos base: si ya está en uno entra ya; si no, espera al siguiente,
 * y si eso pasa de maxMs mejor entra ya (con un fundido) para no hacer
 * esperar a quien está usando la app.
 */
export function esperaHastaBase(inicioMs: number, ahoraMs: number, durMs: number, bases?: [number, number][], maxMs = Infinity): number {
  if (durMs <= 0) return 0
  const fase = (((ahoraMs - inicioMs) % durMs) + durMs) % durMs
  if (bases && bases.length) {
    if (bases.some(([a, b]) => fase >= a && fase <= b)) return 0
    const proximos = bases.map(([a]) => (a > fase ? a - fase : a + durMs - fase))
    const w = Math.min(...proximos)
    return w <= maxMs ? w : 0
  }
  // justo en la postura base (o recién empezando la vuelta): entra ya
  if (fase < 60) return 0
  const w = durMs - fase
  return w <= maxMs ? w : 0
}

/** Revisa que clips.json venga bien formado antes de usarlo. */
export function validarManifiesto(x: unknown): ManifiestoClips | null {
  if (!x || typeof x !== 'object') return null
  const out: ManifiestoClips = {}
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (!Array.isArray(v)) continue
    const lista = v.filter((c): c is ClipPibbi => !!c && typeof (c as ClipPibbi).src === 'string' && (c as ClipPibbi).src.startsWith('/pibbi/clips/') && typeof (c as ClipPibbi).ms === 'number' && (c as ClipPibbi).ms > 300)
    for (const c of lista) {
      const b = (c as { bases?: unknown }).bases
      if (b !== undefined && !(Array.isArray(b) && b.every((t) => Array.isArray(t) && t.length === 2 && t.every((n) => typeof n === 'number')))) delete (c as { bases?: unknown }).bases
    }
    if (lista.length) out[k as AccionPibbi] = lista
  }
  return out.reposo ? out : null
}
