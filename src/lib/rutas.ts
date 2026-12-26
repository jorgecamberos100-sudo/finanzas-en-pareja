/**
 * Organización de la app (estándar Muse, dic 2026):
 * - Plática con PIBBI (inicio): ahí se ve cuánto les queda, quién le debe
 *   a quién, qué toca pagar, y ahí se anota todo escribiendo, con foto o
 *   hablando.
 * - Movimientos, Sobres y Metas: pantallas de lista.
 * - Avisos (campana) y Ajustes (menú).
 * Las pantallas de lista usan el fondo gris muy claro de Muse.
 */
export interface Pestana {
  to: string
  etiqueta: string
  icono: 'chat' | 'movimientos' | 'presupuesto' | 'plan'
}

export const PESTANAS: Pestana[] = [
  { to: '/', etiqueta: 'Plática', icono: 'chat' },
  { to: '/movimientos', etiqueta: 'Movimientos', icono: 'movimientos' },
  { to: '/presupuesto', etiqueta: 'Sobres', icono: 'presupuesto' },
  { to: '/plan', etiqueta: 'Metas', icono: 'plan' },
]

/** Pantallas con fondo gris de lista (todas menos la plática). */
export function usaFondoSuperficie(pathname: string): boolean {
  return pathname !== '/' && pathname !== '/chat'
}
