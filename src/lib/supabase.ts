import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import './recuperar'
import { crearClienteDemo, leerModoDemo } from './demo'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anonKey) {
  console.warn(
    'Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY. Copia .env.example a .env y completa los valores de Supabase → Settings → API.',
  )
}

/** Modo demo (ver lib/demo.ts): datos de ejemplo, sin cuenta ni base de datos real. */
export const MODO_DEMO = leerModoDemo()

export const supabase: SupabaseClient = MODO_DEMO
  ? (crearClienteDemo() as unknown as SupabaseClient)
  : createClient(url ?? 'https://placeholder.supabase.co', anonKey ?? 'placeholder-anon-key')

/** Id del hogar activo (se guarda tras el onboarding / login). */
export const HOUSEHOLD_KEY = 'fp_household_id'
export function getHouseholdId(): string | null {
  return localStorage.getItem(HOUSEHOLD_KEY)
}
export function setHouseholdId(id: string) {
  localStorage.setItem(HOUSEHOLD_KEY, id)
}
export function clearHouseholdId() {
  localStorage.removeItem(HOUSEHOLD_KEY)
}

/**
 * Hogar del usuario desde la BD (household_members), no del localStorage.
 * Es lo que permite iniciar sesión en otro celular o tras borrar los datos
 * sin quedar atrapado registrándose de nuevo: el hogar vive en la BD.
 */
export async function findMyHouseholdId(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', userId)
    .limit(1)
  const row = (data ?? [])[0] as { household_id: string } | undefined
  return row?.household_id ?? null
}
