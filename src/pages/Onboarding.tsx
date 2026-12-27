import { useEffect, useRef, useState } from 'react'
import { supabase, setHouseholdId, getHouseholdId, findMyHouseholdId } from '../lib/supabase'
import { traducirErrorAuth, esCorreoYaRegistrado } from '../lib/auth'
import { crearHogar } from '../lib/household'
import { resolverSesionExistente } from '../lib/google-auth'
import GoogleSignInButton from '../components/GoogleSignInButton'
import { useReaccionPibbi } from '../lib/reaccion-pibbi'
import { mensajeEnvio } from '../lib/recuperar'
import { Icono, PasoBarra } from '../components/ui'
import { entrarDemo } from '../lib/demo'
import InstalarApp from '../components/InstalarApp'

interface Props {
  onDone: () => void
  /** Abierto desde dentro de la app: la cabecera ya deja el espacio de PIBBI. */
  enApp?: boolean
}

/** Código de invitación pendiente, para que sobreviva a la vuelta de Google. */
const CLAVE_CODIGO = 'fp-codigo-invitacion'

const SEED_CATEGORIES = [
  { group: 'Vivienda', name: 'Renta / Hipoteca', icon: '🏠', monthly_limit: 8000, rollover: false },
  { group: 'Servicios', name: 'Luz, agua e internet', icon: '💡', monthly_limit: 1500, rollover: false },
  { group: 'Despensa', name: 'Súper y mercado', icon: '🛒', monthly_limit: 6000, rollover: true },
  { group: 'Transporte', name: 'Gasolina y transporte', icon: '🚗', monthly_limit: 2500, rollover: true },
  { group: 'Salud', name: 'Salud y farmacia', icon: '💊', monthly_limit: 1200, rollover: true },
  { group: 'Restaurantes', name: 'Comer fuera', icon: '🍽️', monthly_limit: 2000, rollover: false },
  { group: 'Ocio', name: 'Ocio y entretenimiento', icon: '🎬', monthly_limit: 1200, rollover: false },
  { group: 'Suscripciones', name: 'Suscripciones', icon: '📺', monthly_limit: 600, rollover: false },
  { group: 'Educación', name: 'Educación', icon: '📚', monthly_limit: 1000, rollover: true },
  { group: 'Ropa', name: 'Ropa', icon: '👕', monthly_limit: 800, rollover: true },
  { group: 'Imprevistos', name: 'Imprevistos', icon: '🆘', monthly_limit: 1000, rollover: true },
  { group: 'Metas', name: 'Ahorro para metas', icon: '🎯', monthly_limit: 2000, rollover: true },
  { group: 'Ingresos', name: 'Sueldo', icon: '💼', monthly_limit: 0, rollover: false },
]

/** Wizard de 5 pasos: cuenta → modo (solo o en pareja) → invitación opcional → preparar cuentas → listo. */
export default function Onboarding({ onDone, enApp = false }: Props) {
  const [step, setStep] = useState(1)
  const { reaccionar } = useReaccionPibbi()
  // Al terminar, el PIBBI flotante baila.
  useEffect(() => { if (step === 5) reaccionar('¡Listo!', 'baile') }, [step, reaccionar])
  /** Paso 1 tiene dos modos: registrarse (nuevo) o iniciar sesión (ya tiene cuenta). */
  const [mode, setMode] = useState<'registro' | 'login' | 'recuperar'>('registro')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [householdName, setHouseholdName] = useState('Nuestro hogar')
  const [inviteCode, setInviteCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [joinExpanded, setJoinExpanded] = useState(false)
  /** Llegó con la invitación de su pareja (código en la liga o guardado). */
  const [invitado, setInvitado] = useState(false)
  /** Ya se pidió el enlace para recuperar la contraseña. */
  const [enlacePedido, setEnlacePedido] = useState(false)
  /** "¿Olvidaste tu contraseña?" solo aparece cuando el envío del correo ya está conectado. */
  const [recuperarListo, setRecuperarListo] = useState(false)
  useEffect(() => {
    void supabase.functions.invoke('olvide-contrasena', { method: 'GET' }).then(({ data }) => {
      setRecuperarListo(!!(data as { listo?: boolean } | null)?.listo)
    })
  }, [])
  /** null = aún no elige; true = solo por ahora; false = en pareja. */
  const [soloMode, setSoloMode] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // El enlace de invitación del paso 3 es /onboarding?codigo=XXXXXX: prellenar
  // el código y desplegar la sección de unirse, para que el enlace funcione.
  // El código se guarda en el teléfono: si la pareja entra con Google, al
  // volver la dirección ya no trae el ?codigo= y sin esto lo perdería.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('recuperar')) setMode('recuperar')
    let codigo = new URLSearchParams(window.location.search).get('codigo')
    try {
      if (codigo) localStorage.setItem(CLAVE_CODIGO, codigo.trim().toUpperCase())
      else codigo = localStorage.getItem(CLAVE_CODIGO)
    } catch { /* sin almacenamiento: solo se usa el de la dirección */ }
    if (codigo) {
      setJoinCode(codigo.trim().toUpperCase())
      setJoinExpanded(true)
      setInvitado(true)
    }
  }, [])

  /** La persona invitada prefiere hacer su propio hogar: se olvida la invitación. */
  function noUsarInvitacion() {
    try { localStorage.removeItem(CLAVE_CODIGO) } catch { /* nada */ }
    setInvitado(false); setJoinCode(''); setJoinExpanded(false); setError(null)
  }

  /**
   * Al volver de Google la sesión ya existe: no pedir correo/contraseña.
   * Si el usuario ya tiene hogar, entra directo al Dashboard; si no,
   * sigue al paso 2 a crear o unirse a uno (la misma regla del login).
   * El `getSession` cubre el regreso con la sesión ya canjeada y el
   * `SIGNED_IN` cubre el canje que termina después de montar.
   */
  const sesionResuelta = useRef(false)
  useEffect(() => {
    async function resolver(userId: string) {
      if (sesionResuelta.current) return
      sesionResuelta.current = true
      await resolverSesionExistente(findMyHouseholdId, userId, {
        setHouseholdId,
        irDashboard: onDone,
        irPaso2: () => setStep(2),
      })
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) void resolver(data.session.user.id)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) void resolver(session.user.id)
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [])

  async function step1() {
    if (password.length < 6) { setError('La contraseña debe tener al menos 6 caracteres.'); return }
    if (password !== confirmPassword) { setError('Las contraseñas no coinciden. Revísalas y vuelve a intentarlo.'); return }
    setBusy(true); setError(null)
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) {
      // Si el correo ya existe, no lo dejamos atorado: lo mandamos al login.
      if (esCorreoYaRegistrado(error.message)) {
        setError('Ese correo ya tiene cuenta. Inicia sesión con tu contraseña.')
        setMode('login')
      } else {
        setError(traducirErrorAuth(error.message))
      }
      setBusy(false); return
    }
    const user = data.user
    if (user) await supabase.from('users').upsert({ id: user.id, name: name || email.split('@')[0], email })
    setBusy(false); setStep(2)
  }

  /**
   * Iniciar sesión con correo y contraseña. Si el usuario ya tiene hogar,
   * lo recupera desde la BD y entra directo al Dashboard; si no tiene,
   * sigue al paso 2 a crear o unirse a uno. Nunca manda al registro a fuerza.
   */
  /**
   * Pide el enlace para poner una contraseña nueva. Siempre muestra el mismo
   * aviso, exista o no la cuenta (no se revela qué correos tienen cuenta).
   */
  async function pedirEnlace() {
    if (!email.trim()) { setError('Escribe el correo de tu cuenta.'); return }
    setBusy(true); setError(null)
    const { error } = await supabase.functions.invoke('olvide-contrasena', { body: { correo: email.trim() } })
    setBusy(false)
    const status = error ? ((error as { context?: { status?: number } }).context?.status ?? 500) : 200
    const m = mensajeEnvio(status)
    if (m) { setError(m); return }
    setEnlacePedido(true)
  }

  async function login() {
    setBusy(true); setError(null)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) { setError(traducirErrorAuth(error.message)); setBusy(false); return }
    const user = data.user
    if (!user) { setError('No se pudo iniciar sesión. Inténtalo de nuevo.'); setBusy(false); return }
    const householdId = await findMyHouseholdId(user.id)
    setBusy(false)
    if (householdId) {
      setHouseholdId(householdId)
      onDone()
    } else {
      setStep(2)
    }
  }

  /**
   * Crea el hogar. Solo (1 persona): el reparto es 100% para quien lo crea
   * y la invitación queda como opción para después. En pareja: 50/50.
   *
   * Se crea vía la RPC SECURITY DEFINER `create_household` (migración 006):
   * el INSERT directo con `.select()` NO funciona — la política INSERT de
   * `households` es `with check (true)` pero el RETURNING se evalúa contra
   * la política SELECT (`is_member(id)`) y el usuario aún no es miembro
   * (la fila en `household_members` se insertaba después). La RPC crea el
   * hogar y agrega al creador como admin en una sola transacción, y
   * devuelve el id y el código de invitación (que genera el servidor).
   */
  async function createHousehold(solo: boolean) {
    setBusy(true); setError(null)
    const { data: session } = await supabase.auth.getSession()
    const user = session.session?.user
    if (!user) { setError('Primero crea tu cuenta.'); setBusy(false); return }
    const res = await crearHogar(supabase, {
      name: solo ? 'Mi hogar' : householdName,
      defaultSplit: solo ? 100 : 50,
    })
    if (!res.ok) { setError(res.error); setBusy(false); return }
    setSoloMode(solo)
    setInviteCode(res.hogar.invite_code)
    setHouseholdId(res.hogar.id)
    setBusy(false); setStep(3)
  }

  async function joinHousehold() {
    setBusy(true); setError(null)
    const { data: session } = await supabase.auth.getSession()
    const user = session.session?.user
    // El hogar NO se busca con un SELECT directo: RLS solo deja ver el hogar a
    // sus miembros y la pareja aún no lo es. Se usa la función SECURITY DEFINER
    // find_household_by_code (migración 004), que solo devuelve el id.
    const { data: householdId, error: hError } = await supabase.rpc('find_household_by_code', { p_code: joinCode.trim().toUpperCase() })
    if (!user) { setError('Primero crea tu cuenta.'); setBusy(false); return }
    if (hError || !householdId) { setError('Código inválido. Pídele a tu pareja el código de invitación.'); setBusy(false); return }
    // Quien entró con Google aún no tiene su perfil: sin él, unirse fallaría.
    // Se crea solo si falta (no pisa el nombre de quien ya lo tiene).
    const nombre = (user.user_metadata?.full_name as string | undefined) ?? (user.user_metadata?.name as string | undefined) ?? (user.email ?? '').split('@')[0]
    await supabase.from('users').upsert({ id: user.id, name: nombre || 'Pareja', email: user.email ?? '' }, { onConflict: 'id', ignoreDuplicates: true })
    // OJO: sin `.select()` a propósito — si se pidiera RETURNING, la
    // política SELECT de household_members (`is_member`) se evaluaría con
    // el snapshot previo al insert y Postgres rechazaría con 42501
    // (el mismo bug que tenía crear el hogar).
    const { error: joinError } = await supabase.from('household_members').insert({ household_id: householdId, user_id: user.id, role: 'miembro' })
    if (joinError) {
      // Si ya era miembro de este hogar, proceder directamente al Dashboard
      if (joinError.code === '23505' || joinError.message.includes('unique') || joinError.message.includes('duplicate')) {
        setHouseholdId(householdId)
        try { localStorage.removeItem(CLAVE_CODIGO) } catch { /* nada */ }
        setBusy(false)
        onDone()
        return
      }
      setError(joinError.message)
      setBusy(false)
      return
    }
    setHouseholdId(householdId)
    try { localStorage.removeItem(CLAVE_CODIGO) } catch { /* nada */ }
    setBusy(false); onDone()
  }

  async function seedAccountsAndCategories() {
    setBusy(true); setError(null)
    const householdId = getHouseholdId()
    const { data: session } = await supabase.auth.getSession()
    const user = session.session?.user
    if (!householdId || !user) { setError('Falta el hogar.'); setBusy(false); return }
    const { error: eAcc } = await supabase.from('accounts').insert([
      { household_id: householdId, owner_id: user.id, name: 'Efectivo', type: 'efectivo', visibility: 'compartida', balance: 0 },
      { household_id: householdId, owner_id: user.id, name: 'Cuenta principal', type: 'banco', visibility: 'compartida', balance: 0 },
      { household_id: householdId, owner_id: user.id, name: 'Tarjeta de crédito', type: 'tarjeta', visibility: 'solo_saldo', balance: 0 },
    ])
    const { error: eCat } = await supabase.from('categories').insert(SEED_CATEGORIES.map((c) => ({ ...c, household_id: householdId })))
    if (eAcc || eCat) {
      setError(eAcc?.message ?? eCat?.message ?? 'No se pudieron crear las cuentas y categorías iniciales.')
      setBusy(false)
      return
    }
    setBusy(false); setStep(5)
  }

  return (
    <div className="mx-auto max-w-lg px-5 pb-10" style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top))' }}>
      {/* PIBBI flota arriba al centro, el mismo de toda la app; aquí solo se deja su espacio. */}
      {!enApp && <div aria-hidden="true" style={{ height: 'calc(44px + 66px - 0.5rem)' }} />}
      {step > 1 && step < 5 && <PasoBarra paso={step} total={5} className="mx-auto mt-5 max-w-[240px]" />}

      {step === 1 && (
        <section>
          <p className="burbuja-pibbi mx-auto mb-6 mt-5 block w-fit max-w-[90%] text-center">
            {invitado
              ? 'Hola, soy PIBBI. Tu pareja te invitó a su hogar para llevar juntos las cuentas.'
              : 'Hola, soy PIBBI. Les ayudo a llevar las cuentas de los dos, sin hojas de cálculo.'}
          </p>
          {/* Instalar desde la misma liga, antes de crear la cuenta (también en la invitación). */}
          <InstalarApp variante="entrada" codigo={invitado ? joinCode.trim().toUpperCase() || undefined : undefined} />
          {mode === 'recuperar' ? (
            <>
              <h1 className="text-[26px] font-bold tracking-tight">Recupera tu contraseña</h1>
              {enlacePedido ? (
                <>
                  <p className="mb-4 text-humo">Listo. Si ese correo tiene cuenta, en unos minutos te llega un correo de Finanzas en pareja con un enlace para poner una contraseña nueva. Si no lo ves, revisa también la carpeta de correo no deseado.</p>
                  <button onClick={() => { setMode('login'); setEnlacePedido(false); setError(null) }} className="btn-primario w-full">Volver a entrar</button>
                </>
              ) : (
                <>
                  <p className="mb-4 text-humo">Escribe el correo de tu cuenta y te mandamos un enlace para poner una contraseña nueva.</p>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Correo electrónico"
                    aria-label="Correo electrónico"
                    type="email"
                    autoComplete="email"
                    className="campo mb-4 w-full"
                  />
                  <button onClick={() => void pedirEnlace()} disabled={busy} className="btn-primario w-full">
                    {busy ? 'Mandando…' : 'Mandarme el enlace'}
                  </button>
                  <button onClick={() => { setMode('login'); setError(null) }} className="mt-3 w-full py-2 text-sm font-semibold text-doradotexto">
                    Volver a entrar
                  </button>
                </>
              )}
            </>
          ) : mode === 'login' ? (
            <>
              <h1 className="text-[26px] font-bold tracking-tight">Inicia sesión</h1>
              <p className="mb-4 text-humo">Entra con el correo y la contraseña con los que creaste tu cuenta.</p>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Correo electrónico"
                aria-label="Correo electrónico"
                type="email"
                className="campo mb-2 w-full"
              />
              <div className="relative mb-4">
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Contraseña"
                  aria-label="Contraseña"
                  type={showPassword ? 'text' : 'password'}
                  className="campo w-full pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="btn-icono absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <Icono nombre={showPassword ? 'ojoCerrado' : 'ojo'} className="h-5 w-5" />
                </button>
              </div>
              <button onClick={login} disabled={busy} className="btn-primario w-full">
                {busy ? 'Entrando…' : 'Entrar'}
              </button>
              {recuperarListo && (
                <button
                  type="button"
                  onClick={() => { setMode('recuperar'); setEnlacePedido(false); setError(null) }}
                  className="mt-2 w-full py-2 text-sm font-semibold text-doradotexto"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              )}
              <GoogleSignInButton disabled={busy} onError={setError} />
              <p className="mt-2 text-center text-[13px] text-humo">
                ¿Tu correo es de Google, como Gmail? También puedes entrar con Google y llegas a tu misma cuenta, aunque no recuerdes la contraseña.
              </p>
              <button
                onClick={() => { setMode('registro'); setError(null) }}
                className="mt-3 w-full whitespace-nowrap py-2 text-sm font-semibold text-doradotexto"
              >
                ¿No tienes cuenta? Crea una
              </button>
            </>
          ) : (
            <>
              <h1 className="text-[26px] font-bold tracking-tight">{invitado ? 'Únete al hogar de tu pareja' : 'Crea tu cuenta'}</h1>
              <p className="mb-4 text-humo">
                {invitado
                  ? 'Crea tu cuenta y en un momento verán los dos las mismas cuentas y los mismos gastos. Cada quien entra con su propio correo.'
                  : 'Si luego invitas a tu pareja, tendrá su propia cuenta y los dos verán todo al mismo tiempo.'}
              </p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre"
                aria-label="Tu nombre"
                className="campo mb-2 w-full"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Correo electrónico"
                aria-label="Correo electrónico"
                type="email"
                className="campo mb-2 w-full"
              />
              <div className="relative mb-2">
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Contraseña (mín. 6 caracteres)"
                  aria-label="Contraseña"
                  type={showPassword ? 'text' : 'password'}
                  className="campo w-full pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="btn-icono absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <Icono nombre={showPassword ? 'ojoCerrado' : 'ojo'} className="h-5 w-5" />
                </button>
              </div>
              <div className="relative mb-4">
                <input
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirmar contraseña"
                  aria-label="Confirmar contraseña"
                  type={showPassword ? 'text' : 'password'}
                  className="campo w-full pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  title={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="btn-icono absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <Icono nombre={showPassword ? 'ojoCerrado' : 'ojo'} className="h-5 w-5" />
                </button>
              </div>
              <button onClick={step1} disabled={busy} className="btn-primario w-full">
                {busy ? 'Guardando…' : 'Continuar'}
              </button>
              <GoogleSignInButton disabled={busy} onError={setError} />
              <button
                onClick={() => { setMode('login'); setError(null) }}
                className="mt-3 w-full whitespace-nowrap py-2 text-sm font-semibold text-doradotexto"
              >
                ¿Ya tienes cuenta? Inicia sesión
              </button>
            </>
          )}
          <div className="mt-6 border-t border-borde pt-5 text-center">
            <p className="text-[13px] text-humo">¿Quieres verla antes de crear tu cuenta?</p>
            <button onClick={entrarDemo} className="btn-secundario mt-2 w-full">
              Ver cómo funciona
            </button>
          </div>
        </section>
      )}

      {step === 2 && invitado && (
        <section>
          <h1 className="mt-5 text-[26px] font-bold tracking-tight">Únete al hogar de tu pareja</h1>
          <p className="mb-4 mt-1 text-[15px] text-humo">Ya traes el código de su invitación. Al unirte verán los dos las mismas cuentas y los mismos gastos.</p>
          <div className="tarjeta p-4">
            <label htmlFor="codigo-invitacion" className="mb-1 block text-sm text-humo">Código de la invitación</label>
            <input
              id="codigo-invitacion"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Código (ej. K7X2Q9)"
              className="campo mb-3 w-full text-center text-lg font-semibold uppercase tracking-[0.2em]"
            />
            <button onClick={joinHousehold} disabled={busy || !joinCode.trim()} className="btn-primario w-full">
              {busy ? 'Uniéndote…' : 'Unirme al hogar'}
            </button>
          </div>
          <div className="mt-5 text-center">
            <button type="button" onClick={noUsarInvitacion} className="text-sm text-humo underline hover:text-crema">
              No, quiero hacer mi propio hogar
            </button>
          </div>
        </section>
      )}

      {step === 2 && !invitado && (
        <section>
          <h1 className="mt-5 text-[26px] font-bold tracking-tight">¿Cómo la van a usar?</h1>
          <p className="mb-4 mt-1 text-[15px] text-humo">Puedes usarla solo por ahora e invitar a tu pareja después, o en pareja desde el inicio.</p>

          {/* Modo individual: hogar de 1 persona, sin código ni invitación obligatoria. */}
          <div className="tarjeta mb-4 p-4">
            <p className="text-lg font-bold">Solo yo por ahora</p>
            <p className="mb-3 text-sm text-humo">Tu hogar es solo tuyo. Sin códigos y sin invitar a nadie por ahora; podrás invitar a tu pareja cuando quieras desde Inicio.</p>
            <button onClick={() => void createHousehold(true)} disabled={busy} className="btn-primario w-full">
              {busy ? 'Creando hogar…' : 'Usar solo por ahora'}
            </button>
          </div>

          <div className="mb-4 flex items-center gap-3 text-sm text-humo">
            <span className="h-px flex-1 bg-borde" />
            <span>o en pareja</span>
            <span className="h-px flex-1 bg-borde" />
          </div>

          {/* Ruta principal en pareja: el primero crea el hogar. No necesita ningún código. */}
          <div className="tarjeta mb-4 p-4">
            <p className="text-lg font-bold">Soy el primero: crear nuestro hogar</p>
            <p className="mb-3 text-sm text-humo">Tú creas el hogar y la app te da un código para compartir con tu pareja. No necesitas ningún código para esto.</p>
            <input
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder="Nombre del hogar"
              className="campo mb-2 w-full"
            />
            <button onClick={() => void createHousehold(false)} disabled={busy} className="btn-primario w-full">
              {busy ? 'Creando hogar…' : 'Crear hogar'}
            </button>
          </div>

          <div className="mb-4 flex items-center gap-3 text-sm text-humo">
            <span className="h-px flex-1 bg-borde" />
            <span>o</span>
            <span className="h-px flex-1 bg-borde" />
          </div>

          {/* Ruta secundaria: solo para quien ya recibió un código de su pareja. */}
          <div className="tarjeta p-4">
            <p className="text-lg font-bold">Mi pareja ya creó el hogar</p>
            <p className="mb-3 text-sm text-humo">Solo si tu pareja ya creó el hogar y te pasó su código.</p>
            {joinExpanded ? (
              <>
                {joinCode && (
                  <p className="mb-2 rounded-[14px] bg-doradotenue p-2 text-sm text-doradotexto">
                    Código recibido del enlace de invitación. Revisa que sea el correcto y pulsa “Unirme”.
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Código (ej. K7X2Q9)"
                    aria-label="Código de invitación"
                    className="campo min-w-0 flex-1 uppercase"
                  />
                  <button onClick={joinHousehold} disabled={busy} className="btn-secundario">
                    {busy ? 'Uniendo…' : 'Unirme'}
                  </button>
                </div>
              </>
            ) : (
              <button onClick={() => setJoinExpanded(true)} className="btn-secundario w-full">
                Tengo un código de invitación
              </button>
            )}
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={async () => { await supabase.auth.signOut(); setStep(1); setMode('login'); setError(null) }}
              className="text-xs text-humo underline hover:text-crema"
            >
              ¿Quieres usar otra cuenta? Cerrar sesión
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section>
          <h1 className="mt-5 text-[26px] font-bold tracking-tight">{soloMode ? 'Invita a tu pareja cuando quieras' : 'Invita a tu pareja'}</h1>
          <p className="mb-4 mt-1 text-[15px] text-humo">{soloMode
            ? 'Si algún día quieres compartir la app, este es tu código. No es obligatorio: puedes seguir usándola solo.'
            : 'Mándale este código o enlace. Tu pareja crea su cuenta y se une con él.'}</p>
          <div className="tarjeta mb-4 p-4 text-center">
            <p className="nums text-3xl font-extrabold tracking-widest text-crema">{inviteCode}</p>
            <p className="mt-1 break-all text-sm text-humo">{`${window.location.origin}/onboarding?codigo=${inviteCode}`}</p>
          </div>
          <button onClick={() => setStep(4)} disabled={busy} className="btn-primario w-full">
            {soloMode ? 'Lo haré después' : 'Continuar (se une después)'}
          </button>
        </section>
      )}

      {step === 4 && (
        <section>
          <h1 className="mt-5 text-[26px] font-bold tracking-tight">Preparo sus cuentas</h1>
          <p className="mb-4 mt-1 text-[15px] text-humo">Les creo 3 cuentas (efectivo, banco y tarjeta) y 13 sobres con montos de ejemplo en pesos. Después pueden cambiar todo.</p>
          <button onClick={seedAccountsAndCategories} disabled={busy} className="btn-primario w-full">
            {busy ? 'Preparando…' : 'Listo, prepáralas'}
          </button>
        </section>
      )}

      {step === 5 && (
        <section className="mt-5 text-center">
          <h1 className="text-[26px] font-bold tracking-tight">¡Su hogar está listo!</h1>
          <p className="mb-5 mt-1 text-[15px] text-humo">Cuéntenle a PIBBI su primer gasto, escribiendo, con foto o hablando.</p>
          <button onClick={onDone} className="btn-primario w-full">Empezar</button>
        </section>
      )}

      {error && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <Icono nombre="alerta" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
