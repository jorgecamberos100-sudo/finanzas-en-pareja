import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { AppData } from '../App'
import { supabase, MODO_DEMO } from '../lib/supabase'
import { defPlan, esCortesia } from '../lib/planes'
import { aplicarPreferenciaTema, leerPreferenciaTema, type PreferenciaTema } from '../lib/tema'
import { Confirmar, Icono } from '../components/ui'
import { Icono3D } from '../components/muse/Icono3D'
import CambiarContrasena from '../components/CambiarContrasena'
import InstalarApp, { useInstalar } from '../components/InstalarApp'

interface Props {
  data: AppData
  onSignOut: () => void
}

const OPCIONES_TEMA: Array<{ valor: PreferenciaTema; etiqueta: string }> = [
  { valor: 'auto', etiqueta: 'Automático' },
  { valor: 'dia', etiqueta: 'Claro' },
  { valor: 'noche', etiqueta: 'Oscuro' },
]

/** Enlace de invitación a la pareja (el mismo que usa el registro). */
export function enlaceInvitacion(codigo: string): string {
  return `${window.location.origin}/onboarding?codigo=${codigo}`
}

/** Texto para mandar por WhatsApp a la pareja. */
export function textoInvitacion(codigo: string): string {
  return `Te invito a nuestro hogar en Finanzas en Pareja para llevar juntos las cuentas. Entra aquí: ${enlaceInvitacion(codigo)} (código ${codigo})`
}

/**
 * Ajustes: tu hogar y tu plan, invitar a tu pareja, tema, aviso de
 * privacidad, cerrar sesión y borrar tu cuenta (estándar base, punto 1).
 */
export default function Ajustes({ data, onSignOut }: Props) {
  const [tema, setTema] = useState<PreferenciaTema>(() => leerPreferenciaTema())
  const instalar = useInstalar()
  const [confirmarSalir, setConfirmarSalir] = useState(false)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const [textoBorrar, setTextoBorrar] = useState('')
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [privacidad, setPrivacidad] = useState(false)

  const location = useLocation()
  // Desde la pastilla de arriba o el menú (#pareja): baja hasta la pareja.
  useEffect(() => {
    if (location.hash === '#pareja') document.getElementById('pareja')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])
  const codigo = data.household?.invite_code ?? ''
  const plan = defPlan(data.plan)

  function elegirTema(valor: PreferenciaTema) {
    setTema(valor)
    aplicarPreferenciaTema(valor)
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoInvitacion(codigo))
      setCopiado(true)
      window.setTimeout(() => setCopiado(false), 2500)
    } catch {
      setError('No se pudo copiar. Mantén presionado el código para copiarlo.')
    }
  }

  async function borrarCuenta() {
    if (MODO_DEMO) { setError('En la demo no hay cuenta que borrar.'); setConfirmarBorrar(false); return }
    setBorrando(true)
    setError(null)
    const { error: err } = await supabase.rpc('delete_my_account')
    setBorrando(false)
    if (err) {
      setConfirmarBorrar(false)
      setError('No se pudo borrar tu cuenta en este momento. Inténtalo más tarde; tus datos siguen intactos.')
      return
    }
    onSignOut()
  }

  return (
    <main className="px-4">
      <h1 className="titulo-pantalla">Ajustes</h1>

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <Icono nombre="alerta" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <p id="pareja" className="etiqueta-grupo scroll-mt-40">Su hogar</p>
      <div className="grupo">
        <div className="renglon">
          <Icono3D nombre="house" className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-crema">{data.household?.name}</p>
            <p className="text-[13px] text-humo">Plan {plan.nombre}{esCortesia(data.plan) ? ' · sin costo' : ''}</p>
          </div>
        </div>
        {[data.me, data.partner].filter(Boolean).map((u) => (
          <div key={u!.id} className="renglon">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-burbuja text-[15px] font-bold text-crema">{u!.name.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold text-crema">{u!.name}{u!.id === data.me?.id ? ' (tú)' : ''}</p>
              <p className="truncate text-[13px] text-humo">{u!.email}</p>
            </div>
          </div>
        ))}
      </div>

      {!data.partner && codigo && (
        <section className="tarjeta mt-3 p-4">
          <div className="flex items-center gap-3">
            <Icono3D nombre="handshake" className="h-10 w-10" />
            <div>
              <p className="text-[15px] font-semibold text-crema">Invita a tu pareja</p>
              <p className="text-[13px] text-humo">Crea su cuenta con tu enlace y desde ese momento los dos ven y anotan todo al instante.</p>
            </div>
          </div>
          <p className="nums mt-3 rounded-[16px] bg-elevado py-3 text-center text-[26px] font-bold tracking-[0.2em] text-crema" aria-label={`Código ${codigo}`}>{codigo}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={copiar} className="btn-secundario h-11 text-[14px]">{copiado ? 'Copiado' : 'Copiar'}</button>
            <a href={`https://wa.me/?text=${encodeURIComponent(textoInvitacion(codigo))}`} target="_blank" rel="noreferrer" className="btn-primario h-11 text-[14px]">Por WhatsApp</a>
          </div>
        </section>
      )}

      <p className="etiqueta-grupo">Cómo se ve</p>
      <div role="radiogroup" aria-label="Tema" className="segmentado">
        {OPCIONES_TEMA.map((o) => (
          <button key={o.valor} role="radio" aria-checked={tema === o.valor} onClick={() => elegirTema(o.valor)} className={tema === o.valor ? 'segmento-activo' : 'segmento'}>
            {o.etiqueta}
          </button>
        ))}
      </div>
      <p className="mt-2 px-1 text-[13px] text-humo">En automático cambia solo con el modo claro u oscuro de tu celular.</p>

      {instalar.mostrar && (
        <>
          <p className="etiqueta-grupo">Tu celular</p>
          <div className="grupo">
            <InstalarApp variante="renglon" />
          </div>
        </>
      )}

      <p className="etiqueta-grupo">Tu cuenta</p>
      <div className="grupo">
        <button onClick={() => setPrivacidad((v) => !v)} aria-expanded={privacidad} className="renglon w-full text-left">
          <Icono3D nombre="locked" className="h-9 w-9" />
          <span className="flex-1 text-[15px] font-medium text-crema">Aviso de privacidad</span>
          <Icono nombre="flechaDer" className={`h-4 w-4 text-humo transition ${privacidad ? 'rotate-90' : ''}`} />
        </button>
        {privacidad && (
          <div className="space-y-2 px-4 pb-4 text-[14px] text-humo">
            <p>Tus datos son tuyos. Solo tú y la persona que invites a tu hogar pueden verlos.</p>
            <p>No nos conectamos a tu banco. Lo que anotas se guarda en la nube para que no lo pierdas si cambias de celular.</p>
            <p>Las fotos y notas de voz de la plática solo se usan para leer el movimiento y no se guardan ni se usan para entrenar a nadie.</p>
            <p>No vendemos ni compartimos tu información. Puedes borrar tu cuenta y todo lo tuyo cuando quieras, aquí abajo.</p>
          </div>
        )}
        <CambiarContrasena />
        <button onClick={() => setConfirmarSalir(true)} className="renglon w-full text-left">
          <Icono3D nombre="globe-with-meridians" className="h-9 w-9" />
          <span className="flex-1 text-[15px] font-medium text-crema">{MODO_DEMO ? 'Salir de la demo' : 'Cerrar sesión'}</span>
        </button>
        {!MODO_DEMO && (
          <button onClick={() => { setTextoBorrar(''); setConfirmarBorrar(true) }} className="renglon w-full text-left">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rojosuave/10 text-rojosuave"><Icono nombre="basura" className="h-5 w-5" /></span>
            <span className="flex-1 text-[15px] font-medium text-rojosuave">Borrar mi cuenta</span>
          </button>
        )}
      </div>

      <Confirmar
        abierto={confirmarSalir}
        titulo={MODO_DEMO ? '¿Salir de la demo?' : '¿Cerrar sesión?'}
        mensaje={MODO_DEMO ? 'Vuelves a la pantalla de entrada para crear tu cuenta.' : 'Tus datos se quedan guardados. Para volver, entra con tu misma cuenta.'}
        textoConfirmar={MODO_DEMO ? 'Salir' : 'Cerrar sesión'}
        onConfirmar={() => { setConfirmarSalir(false); onSignOut() }}
        onCancelar={() => setConfirmarSalir(false)}
      />

      {confirmarBorrar && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Borrar mi cuenta">
          <div className="w-full max-w-lg animate-hoja-subir rounded-t-[28px] bg-tarjeta p-5 shadow-elevado sm:rounded-[28px]" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
            <h2 className="text-xl font-bold">¿Borrar tu cuenta?</h2>
            <p className="mt-2 text-sm text-humo">
              {data.partner
                ? `Tu cuenta se borra para siempre. El hogar y los movimientos se quedan con ${data.partner.name}.`
                : 'Tu cuenta, tu hogar y todos tus movimientos se borran para siempre. No se puede deshacer.'}
            </p>
            <label className="mt-4 block text-sm font-semibold" htmlFor="confirmar-borrar">Escribe BORRAR para confirmar</label>
            <input
              id="confirmar-borrar"
              value={textoBorrar}
              onChange={(e) => setTextoBorrar(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              className="campo mt-2 w-full"
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmarBorrar(false)} className="btn-secundario">Cancelar</button>
              <button
                onClick={borrarCuenta}
                disabled={textoBorrar.trim().toUpperCase() !== 'BORRAR' || borrando}
                className="h-12 rounded-full bg-rojosuave px-4 font-semibold text-white disabled:opacity-40"
              >
                {borrando ? 'Borrando…' : 'Borrar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
