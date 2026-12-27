import { useState } from 'react'
import { supabase, MODO_DEMO } from '../lib/supabase'
import { traducirErrorContrasena } from '../lib/contrasena'
import { Icono } from './ui'
import { Icono3D } from './muse/Icono3D'

/**
 * Cambiar la contraseña estando dentro (Ajustes > Tu cuenta). Al guardar se
 * cierran las sesiones de los otros celulares donde estaba abierta la cuenta.
 * Quien entra con Google también puede ponerse una para entrar con su correo.
 */
export default function CambiarContrasena() {
  const [abierto, setAbierto] = useState(false)
  const [clave, setClave] = useState('')
  const [clave2, setClave2] = useState('')
  const [ver, setVer] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  async function guardar() {
    if (clave.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return }
    if (clave !== clave2) { setError('Las contraseñas no coinciden. Revísalas y vuelve a intentarlo.'); return }
    setBusy(true); setError(null)
    if (MODO_DEMO) { setBusy(false); setListo(true); setClave(''); setClave2(''); return }
    const { error: e } = await supabase.auth.updateUser({ password: clave })
    if (e) { setBusy(false); setError(traducirErrorContrasena(e.message)); return }
    // Las otras sesiones (otros celulares) se cierran; esta sigue abierta.
    await supabase.auth.signOut({ scope: 'others' })
    setBusy(false); setListo(true); setClave(''); setClave2('')
  }

  return (
    <>
      <button onClick={() => { setAbierto((v) => !v); setError(null); setListo(false) }} aria-expanded={abierto} className="renglon w-full text-left">
        <Icono3D nombre="shield" className="h-9 w-9" />
        <span className="flex-1 text-[15px] font-medium text-crema">Cambiar mi contraseña</span>
        <Icono nombre="flechaDer" className={`h-4 w-4 text-humo transition ${abierto ? 'rotate-90' : ''}`} />
      </button>
      {abierto && (
        <div className="px-4 pb-4">
          {listo ? (
            <p role="status" className="rounded-[14px] bg-verde/10 p-3 text-[14px] text-verde">
              Listo, ya tienes tu contraseña nueva. Si tenías la app abierta en otro celular, ahí te pedirá entrar otra vez.
            </p>
          ) : (
            <>
              <p className="mb-2 text-[14px] text-humo">Escribe tu contraseña nueva dos veces.</p>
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
      )}
    </>
  )
}
