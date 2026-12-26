/**
 * Temas de la interfaz: paleta "negro + azul" (estándar Muse).
 *
 * Dos temas: noche = fondo casi negro con acento azul brillante; día =
 * fondo casi blanco con el mismo acento azul. Los valores viven como
 * variables CSS en :root y los tokens de Tailwind son
 * `rgb(var(--X-rgb) / <alpha-value>)`, así el cambio de tema es solo
 * cambiar `data-theme` en <html>, sin recargar y sin duplicar clases
 * en los componentes. A PIBBI no le afecta: sus colores viven en sus
 * propias variables de párpados y sombra y en sus imágenes, y este
 * módulo no las toca.
 *
 * El azul es el acento (botones, foco, enlaces); el verde queda solo
 * para lo positivo (ingresos, "están a mano"). El rosa es solo de PIBBI.
 *
 * Por defecto: noche.
 *
 * Migración (nov 2026, al quedar solo dos temas): el valor guardado
 * 'esmeralda' de la época de los tres temas cae en día (era el tema
 * claro); 'noche' y 'dia' siguen siendo noche y día; cualquier valor
 * raro o ausente es noche.
 */

export type Tema = 'noche' | 'dia'

export const TEMAS: readonly Tema[] = ['noche', 'dia'] as const

export const TEMA_KEY = 'finanzas-tema'

/** Color del <meta name="theme-color"> (chrome del navegador/PWA) por tema. */
export const META_THEME_COLOR: Record<Tema, string> = {
  noche: '#0A0A0C',
  dia: '#FFFFFF',
}

/** Valor guardado -> tema. 'esmeralda' (tema viejo) migra a día;
 *  cualquier valor raro o ausente es noche. */
export function temaDesdeStorage(valor: string | null): Tema {
  return valor === 'dia' || valor === 'esmeralda' ? 'dia' : 'noche'
}

/** Siguiente tema en el ciclo del interruptor: noche <-> día. */
export function siguienteTema(tema: Tema): Tema {
  return tema === 'noche' ? 'dia' : 'noche'
}

/**
 * Preferencia (dic 2026, estándar base): 'auto' sigue el modo claro u
 * oscuro del celular; 'noche' y 'dia' son la elección manual en Ajustes.
 * Sin nada guardado es 'dia' (estilo claro aprobado, dic 2026). Un valor viejo guardado se respeta.
 */
export type PreferenciaTema = Tema | 'auto'

export function preferenciaDesdeStorage(valor: string | null): PreferenciaTema {
  // Sin nada guardado: día (el estilo claro tipo Muse que se aprobó,
  // dic 2026). 'auto' sigue al celular solo si la persona lo elige.
  if (valor === null || valor === '') return 'dia'
  if (valor === 'auto') return 'auto'
  return temaDesdeStorage(valor)
}

export function leerPreferenciaTema(): PreferenciaTema {
  try {
    return preferenciaDesdeStorage(window.localStorage.getItem(TEMA_KEY))
  } catch {
    return 'dia'
  }
}

/** Tema del celular (claro u oscuro). Sin dato, noche. */
export function temaDelSistema(): Tema {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'dia' : 'noche'
  } catch {
    return 'noche'
  }
}

/** Tema que se ve ahora en este dispositivo. */
export function leerTema(): Tema {
  const pref = leerPreferenciaTema()
  return pref === 'auto' ? temaDelSistema() : pref
}

function pintarTema(tema: Tema): void {
  document.documentElement.dataset.theme = tema
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', META_THEME_COLOR[tema])
}

/** Aplica la preferencia (automática o manual) y la guarda. */
export function aplicarPreferenciaTema(pref: PreferenciaTema): void {
  if (pref !== 'auto') { aplicarTema(pref); return }
  pintarTema(temaDelSistema())
  try { window.localStorage.setItem(TEMA_KEY, 'auto') } catch { /* sin storage */ }
}

let siguiendoSistema = false
/** En automático, cambia solo cuando el celular cambia de claro a oscuro. */
export function seguirTemaDelSistema(): void {
  if (siguiendoSistema) return
  siguiendoSistema = true
  try {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (leerPreferenciaTema() === 'auto') pintarTema(temaDelSistema())
    })
  } catch { /* navegador viejo: se queda el tema del arranque */ }
}

/** Aplica un tema manual: atributo en <html> (lo leen las variables CSS),
 *  meta theme-color y persistencia en localStorage. */
export function aplicarTema(tema: Tema): void {
  pintarTema(tema)
  try {
    window.localStorage.setItem(TEMA_KEY, tema)
  } catch {
    // Modo privado o almacenamiento bloqueado: el tema aplica igual
    // en esta sesión, solo no se recuerda para la próxima.
  }
}
