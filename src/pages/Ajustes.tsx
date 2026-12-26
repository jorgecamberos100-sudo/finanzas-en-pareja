import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AppData } from '../App'
import { supabase, MODO_DEMO } from '../lib/supabase'
import { defPlan, esCortesia } from '../lib/planes'
import { aplicarPreferenciaTema, leerPreferenciaTema, type PreferenciaTema } from '../lib/tema'
import { Confirmar, Icono } from '../components/ui'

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
  const [confirmarSalir, setConfirmarSalir] = useState(false)
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  const [textoBorrar, setTextoBorrar] = useState('')
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [privacidad, setPrivacidad] = useState(false)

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
    <main className="space-y-4 p-4">
      <header className="flex items-center gap-3">
        <Link to="/" aria-label="Volver a Inicio" className="btn-icono h-11 w-11 rounded-full">
          <Icono nombre="flechaIzq" className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-bold">Ajustes</h1>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-[14px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <Icono nombre="alerta" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <section className="tarjeta border border-borde p-4">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-humo">Tu hogar</p>
        <p className="mt-1 text-lg font-bold">{data.household?.name}</p>
        <div className="mt-3 space-y-2">
          {[data.me, data.partner].filter(Boolean).map((u) => (
            <div key={u!.id} className="flex items-center gap-3 rounded-[14px] bg-elevado p-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-dorado/15 text-sm font-bold text-doradotexto">
                {u!.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{u!.name}{u!.id === data.me?.id ? ' (tú)' : ''}</span>
                <span className="block truncate text-[13px] text-humo">{u!.email}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-[14px] border border-borde p-3">
          <span className="text-sm text-humo">Plan</span>
          <span className="text-sm font-semibold">
            {plan.nombre}{esCortesia(data.plan) ? ' · sin costo' : ''}
          </span>
        </div>
      </section>

      {!data.partner && codigo && (
        <section className="tarjeta border border-borde p-4">
          <p className="flex items-center gap-2 font-bold">
            <Icono nombre="usuarios" className="h-5 w-5 text-doradotexto" />
            Invita a tu pareja
          </p>
          <p className="mt-1 text-sm text-humo">Mándale el enlace. Crea su cuenta, entra a tu hogar y desde ese momento los dos ven y registran todo al instante.</p>
          <p className="nums mt-3 rounded-[14px] bg-elevado p-3 text-center text-2xl font-extrabold tracking-widest">{codigo}</p>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(textoInvitacion(codigo))}`}
            target="_blank"
            rel="noreferrer"
            className="btn-primario mt-3 flex w-full items-center justify-center gap-2"
          >
            Mandar por WhatsApp
          </a>
          <button onClick={copiar} className="btn-secundario mt-2 w-full">
            {copiado ? 'Copiado' : 'Copiar invitación'}
          </button>
        </section>
      )}

      <section className="tarjeta border border-borde p-4">
        <p className="mb-3 font-bold">Apariencia</p>
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-1 rounded-full bg-elevado p-1">
          {OPCIONES_TEMA.map((o) => (
            <button
              key={o.valor}
              role="radio"
              aria-checked={tema === o.valor}
              onClick={() => elegirTema(o.valor)}
              className={`min-h-[44px] rounded-full text-sm font-semibold transition ${tema === o.valor ? 'bg-tarjeta text-crema shadow-elevado' : 'text-humo'}`}
            >
              {o.etiqueta}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-humo">En automático cambia solo con el modo claro u oscuro de tu celular.</p>
      </section>

      <section className="tarjeta divide-y divide-borde border border-borde">
        <button onClick={() => setPrivacidad((v) => !v)} className="flex min-h-[52px] w-full items-center justify-between px-4 text-left">
          <span className="flex items-center gap-3"><Icono nombre="candado" className="h-5 w-5 text-humo" />Aviso de privacidad</span>
          <Icono nombre="flechaDer" className={`h-4 w-4 text-humo transition ${privacidad ? 'rotate-90' : ''}`} />
        </button>
        {privacidad && (
          <div className="space-y-2 px-4 py-3 text-sm text-humo">
            <p>Tus datos son tuyos. Solo tú y la persona que invites a tu hogar pueden verlos.</p>
            <p>No nos conectamos a tu banco. Lo que registras se guarda cifrado en la nube para que no lo pierdas si cambias de celular.</p>
            <p>Las fotos y notas de voz del chat solo se usan para leer el movimiento y no se guardan ni se usan para entrenar a nadie.</p>
            <p>No vendemos ni compartimos tu información. Puedes borrar tu cuenta y todo lo tuyo cuando quieras, aquí abajo.</p>
          </div>
        )}
        <button onClick={() => setConfirmarSalir(true)} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left">
          <Icono nombre="salir" className="h-5 w-5 text-humo" />
          {MODO_DEMO ? 'Salir de la demo' : 'Cerrar sesión'}
        </button>
        {!MODO_DEMO && (
          <button onClick={() => { setTextoBorrar(''); setConfirmarBorrar(true) }} className="flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-rojosuave">
            <Icono nombre="basura" className="h-5 w-5" />
            Borrar mi cuenta
          </button>
        )}
      </section>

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
                className="rounded-full bg-rojosuave px-4 py-3 font-semibold text-white disabled:opacity-40"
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
