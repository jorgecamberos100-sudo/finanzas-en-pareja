import { HUELLAS_CORTESIA, conCortesia, normalizarCorreo } from './planes'

export { conCortesia }

/** Huella SHA-256 (hex) de un texto, con la criptografía del navegador. */
export async function huella(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * ¿Alguno de los correos del hogar es de cortesía? (ver PLAN_CORTESIA en
 * lib/planes.ts). Compara huellas, nunca correos: la lista vive en la
 * variable VITE_CORTESIA de Vercel. Nunca lanza.
 */
export async function hogarEsCortesia(
  correos: Array<string | null | undefined>,
  huellas: string[] = HUELLAS_CORTESIA,
): Promise<boolean> {
  if (huellas.length === 0) return false
  try {
    for (const c of correos) {
      if (!c) continue
      if (huellas.includes(await huella(normalizarCorreo(c)))) return true
    }
  } catch {
    // Sin criptografía (navegador muy viejo): el hogar sigue con su plan.
  }
  return false
}
