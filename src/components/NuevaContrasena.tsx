import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ENTRADA_INICIAL, TOKEN_INICIAL, limpiarDireccion, traducirErrorRecuperacion, type EntradaRecuperacion } from '../lib/recuperar'
import { useReaccionPibbi } from '../lib/reaccion-pibbi'
import { Icono } from './ui'

/**
 * Ventana para poner la contraseña nueva al llegar desde el enlace del correo,
 * o para avisar que el enlace ya venció o ya se usó. Va encima de todo.
 */
export default function NuevaContrasena() {
  const [entrada, setEntrada] = useState<EntradaRecuperacion | 'verificando'>(TOKEN_INICIAL ? 'verificando' : ENTRADA_INICIAL)
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { reaccionar } = useReaccionPibbi()

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setEntrada('nueva')
    })
    return () => subscription.unsubscribe()
  }, [])

  // Enlace del correo: se canjea una sola vez; si venció o ya se usó, se avisa.
  useEffect(() => {
    if (!TOKEN_INICIAL) return
    void supabase.auth.verifyOtp({ token_hash: TOKEN_INICIAL, type: 'recovery' }).then(({ error: e }) => {
      setEntrada(e ? 'vencido' : 'nueva')
    })
  }, [])

  // Llegó con el enlace pero no hay sesión: el enlace no sirvió.
  useEffect(() => {
    if (entrada !== 'nueva' || TOKEN_INICIAL) return
    const t = window.setTimeout(() => {
      void supabase.auth.getSession().then(({ data }) => { if (!data.session) setEntrada('vencido') })
    }, 1500)
    return () => window.clearTimeout(t)
  }, [entrada])

  function cerrar() {
    try { window.history.replaceState(null, '', limpiarDireccion(window.location.href)) } catch { /* nada */ }
    setEntrada(null); setClave(''); setClave2(''); setError(null)
  }

  /** Lleva a "Recupera tu contraseña" (el registro lo abre con ?recuperar=1). */
  function pedirOtro() {
    setEntrada(null)
    window.location.replace('/onboarding?recuperar=1')
  }

  async function guardar() {
    if (clave.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return }
    if (clave !== clave2) { setError('Las contraseñas no coinciden. Revísalas y vuelve a intentarlo.'); return }
    setBusy(true); setError(null)
    const { error: e } = await supabase.auth.updateUser({ password: clave })
    setBusy(false)
    if (e) { setError(traducirErrorRecuperacion(e.message) ?? 'No se pudo guardar. Inténtalo de nuevo.'); return }
    // Se cierran las sesiones de otros celulares; esta sigue abierta.
    await supabase.auth.signOut({ scope: 'others' })
    cerrar()
    reaccionar('¡Listo! Ya tienes tu contraseña nueva.', 'baile')
  }

  if (!entrada) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={entrada === 'vencido' ? 'El enlace ya no sirve' : 'Tu contraseña nueva'}>
      <div className="w-full max-w-sm animate-hoja-subir rounded-t-[28px] bg-tarjeta p-5 shadow-elevado sm:rounded-[28px]" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        {entrada === 'verificando' ? (
          <p role="status" className="py-4 text-center text-[15px] text-humo">Revisando tu enlace…</p>
        ) : entrada === 'vencido' ? (
          <>
            <h2 className="text-lg font-bold">Ese enlace ya no sirve</h2>
            <p className="mt-1 text-sm text-humo">Ya venció o ya se usó. Puedes pedir otro en un momento.</p>
            <button onClick={pedirOtro} className="btn-primario mt-4 w-full">Pedir otro enlace</button>
            <button onClick={cerrar} className="mt-2 w-full py-2 text-sm font-semibold text-humo">Ahora no</button>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold">Pon tu contraseña nueva</h2>
            <p className="mb-3 mt-1 text-sm text-humo">Con ella vas a entrar de ahora en adelante.</p>
            <div className="relative mb-2">
              <input value={clave} onChange={(e) => setClave(e.target.value)} placeholder="Contraseña nueva (mín. 6 caracteres)" aria-label="Contraseña nueva" type={ver ? 'text' : 'password'} autoComplete="new-password" className="campo w-full pr-12" />
              <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="btn-icono absolute right-2 top-1/2 -translate-y-1/2">
                <Icono nombre={ver ? 'ojoCerrado' : 'ojo'} className="h-5 w-5" />
              </button>
            </div>
            <input value={clave2} onChange={(e) => setClave2(e.target.value)} placeholder="Escríbela otra vez" aria-label="Confirmar contraseña nueva" type={ver ? 'text' : 'password'} autoComplete="new-password" className="campo mb-3 w-full" />
            {error && <p role="alert" className="mb-3 rounded-[14px] bg-rojosuave/10 p-2.5 text-sm text-rojosuave">{error}</p>}
            <button onClick={() => void guardar()} disabled={busy} className="btn-primario w-full">{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
          </>
        )}
      </div>
    </div>
  )
}
