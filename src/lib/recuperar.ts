/**
 * Recuperar contraseña (dic 2026).
 *
 * 1. En "Inicia sesión", "¿Olvidaste tu contraseña?" pide el correo y llama a
 *    `resetPasswordForEmail` con `direccionRegreso()`. Siempre se muestra el
 *    mismo aviso, exista o no la cuenta, para no revelar qué correos tienen cuenta.
 * 2. El enlace del correo abre la app con `#...type=recovery` (o con el
 *    marcador `?nueva-contrasena=1`). La entrada se lee al cargar, antes de que
 *    Supabase limpie la dirección, y la app abre la ventana para poner la nueva.
 * 3. Si el enlace venció o ya se usó, Supabase regresa `error_code` y la
 *    ventana lo explica y ofrece pedir otro.
 */

export type EntradaRecuperacion = 'nueva' | 'vencido' | null

export const MARCADOR_NUEVA = 'nueva-contrasena'

/** A dónde regresa el enlace del correo: la app publicada, con el marcador. */
export function direccionRegreso(origen: string): string {
  return `${origen}/?${MARCADOR_NUEVA}=1`
}

/** Lee de la dirección si se llegó desde un enlace de recuperación. */
export function leerEntradaRecuperacion(href: string): EntradaRecuperacion {
  let u: URL
  try { u = new URL(href) } catch { return null }
  const hash = new URLSearchParams(u.hash.replace(/^#/, ''))
  const query = u.searchParams
  const conMarcador = query.has(MARCADOR_NUEVA)
  const codigoError = hash.get('error_code') ?? query.get('error_code') ?? hash.get('error') ?? query.get('error')
  if (codigoError && (conMarcador || hash.get('type') === 'recovery' || /otp|expired|access_denied/i.test(codigoError))) return 'vencido'
  if (hash.get('type') === 'recovery' || conMarcador) return 'nueva'
  return null
}

/** Quita de la dirección el marcador y lo que dejó Supabase, sin recargar. */
export function limpiarDireccion(href: string): string {
  const u = new URL(href)
  u.searchParams.delete(MARCADOR_NUEVA)
  u.hash = ''
  return u.pathname + (u.search ? u.search : '')
}

/** Errores al pedir el enlace o guardar la nueva contraseña, en español. */
export function traducirErrorRecuperacion(message: string): string | null {
  const m = message.toLowerCase()
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) {
    return 'Ya pediste un enlace hace poco. Espera unos minutos e inténtalo otra vez.'
  }
  if (m.includes('invalid email') || m.includes('unable to validate email')) {
    return 'Ese correo no es válido. Revisa que esté bien escrito.'
  }
  if (m.includes('different from the old') || m.includes('same password') || m.includes('should be different')) {
    return 'Usa una contraseña distinta a la anterior.'
  }
  if (m.includes('password should be at least')) return 'La contraseña debe tener al menos 6 caracteres.'
  if (m.includes('weak')) return 'Esa contraseña es muy fácil de adivinar. Usa al menos 6 caracteres con letras y números.'
  if (m.includes('session') || m.includes('jwt') || m.includes('expired')) {
    return 'El enlace ya venció. Pide uno nuevo desde "¿Olvidaste tu contraseña?".'
  }
  return null
}

/** Se lee una sola vez al cargar la app, antes de que Supabase limpie la dirección. */
export const ENTRADA_INICIAL: EntradaRecuperacion =
  typeof window !== 'undefined' ? leerEntradaRecuperacion(window.location.href) : null
