import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { supabase, getHouseholdId, setHouseholdId, clearHouseholdId, findMyHouseholdId } from './lib/supabase'
import { useReminderNotifications } from './lib/reminders'
import { cargarPlan } from './lib/planes-db'
import { conCortesia, hogarEsCortesia } from './lib/cortesia'
import { onUpdateAvailable, applyUpdate } from './lib/sw-update'
import { PibbiProvider } from './lib/pibbi'
import PibbiReaction, { type ReactionContext } from './components/PibbiReaction'
import NuevaContrasena from './components/NuevaContrasena'
import { BarraPestanas, CabeceraApp, EspacioPibbi, MenuLateral, PibbiFlotante } from './components/muse/Marco'
import { ReaccionPibbiProvider } from './lib/reaccion-pibbi'
import { usaFondoSuperficie } from './lib/rutas'
import { reminderStatus } from './lib/reminders'
import { Icono } from './components/ui'
import type { Account, Category, Goal, Household, HouseholdPlan, MoneyDate, Recurring, Reminder, Transaction, UserProfile } from './types'
import Onboarding from './pages/Onboarding'
import Inicio from './pages/Inicio'
import Movimientos from './pages/Movimientos'
import Presupuesto from './pages/Presupuesto'
import Plan from './pages/Plan'
import Reminders from './pages/Reminders'
import Ajustes from './pages/Ajustes'
import { MODO_DEMO } from './lib/supabase'
import { salirDemo } from './lib/demo'
import QuickAddModal from './components/QuickAddModal'

export interface AppData {
  household: Household | null
  me: UserProfile | null
  partner: UserProfile | null
  accounts: Account[]
  categories: Category[]
  transactions: Transaction[]
  goals: Goal[]
  recurring: Recurring[]
  reminders: Reminder[]
  /** Liquidaciones de deuda mutua (money_dates con settled_amount > 0). */
  settlements: MoneyDate[]
  /** Plan del hogar (Free / Plus / Fundadores, migración 005). null = Free. */
  plan: HouseholdPlan | null
}

const EMPTY: AppData = {
  household: null, me: null, partner: null,
  accounts: [], categories: [], transactions: [], goals: [], recurring: [], reminders: [], settlements: [], plan: null,
}

/**
 * Aviso de versión nueva (ver src/lib/sw-update.ts): cuando el SW nuevo
 * toma el control de la pestaña, aparece arriba con un botón para recargar
 * y traer la versión nueva. Se puede cerrar con la ✕; la recarga trae la
 * versión nueva de todos modos en la próxima navegación (NetworkFirst).
 */
function UpdateBanner() {
  const [show, setShow] = useState(false)
  useEffect(() => onUpdateAvailable(() => setShow(true)), [])
  if (!show) return null
  return (
    <div className="fixed inset-x-0 top-0 z-50" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="mx-auto max-w-lg px-3 pt-3">
        <div role="alert" className="flex items-center gap-2 rounded-[14px] border border-borde bg-tarjeta p-3 shadow-elevado">
          <span className="flex-1 text-sm text-crema">Nueva versión disponible</span>
          <button onClick={applyUpdate} className="btn-primario-chico">
            Actualizar ahora
          </button>
          <button aria-label="Cerrar aviso" onClick={() => setShow(false)} className="btn-icono h-8 w-8">
            <Icono nombre="cerrar" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const [data, setData] = useState<AppData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [reaction, setReaction] = useState<{ ctx: ReactionContext; msg: string; key: number } | null>(null)
  const reactionTimer = useRef<number | null>(null)
  const navigate = useNavigate()
  const location = useLocation()

  // Pantallas de lista con el fondo gris muy claro de Muse.
  useEffect(() => {
    document.body.classList.toggle('fondo-superficie', usaFondoSuperficie(location.pathname))
    // Cada pantalla abre desde arriba (salvo los enlaces a una sección, #...).
    if (!location.hash) window.scrollTo({ top: 0 })
  }, [location.pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  /** PIBBI reacciona cada que se registra un dato, sin bloquear nada. */
  function showReaction(ctx: ReactionContext, msg: string) {
    if (reactionTimer.current) window.clearTimeout(reactionTimer.current)
    setReaction({ ctx, msg, key: Date.now() })
    reactionTimer.current = window.setTimeout(() => setReaction(null), 4500)
  }

  const householdId = getHouseholdId()

  /**
   * Carga todo el hogar. El try/finally garantiza que "Cargando…" siempre
   * se apaga: si una query de Promise.all falla (red caída),
   * setLoading(false) corre y muestra el mensaje amigable de error.
   */
  async function loadAll() {
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const user = sessionData.session?.user
      if (!user) {
        setLoading(false)
        return
      }

      // Si el localStorage está vacío (otro celular, datos borrados, app
      // reinstalada) pero hay sesión, recuperar el hogar desde la BD en vez
      // de mandar al usuario a registrarse de nuevo como si fuera nuevo.
      let hid: string | null = getHouseholdId()
      if (!hid) {
        hid = await findMyHouseholdId(user.id)
        if (hid) setHouseholdId(hid)
      }
      if (!hid) {
        setLoading(false)
        return
      }

      const [hh, members, accounts, categories, txs, goals, recurring, reminders, settlements] = await Promise.all([
        supabase.from('households').select('*').eq('id', hid).single(),
        supabase.from('household_members').select('*, user:users(*)').eq('household_id', hid),
        supabase.from('accounts').select('*').eq('household_id', hid).order('name'),
        supabase.from('categories').select('*').eq('household_id', hid).order('group').order('name'),
        supabase.from('transactions').select('*').eq('household_id', hid).order('date', { ascending: false }).limit(500),
        supabase.from('goals').select('*').eq('household_id', hid).order('due_date'),
        supabase.from('recurring').select('*').eq('household_id', hid).eq('active', true),
        supabase.from('reminders').select('*').eq('household_id', hid).order('due_date'),
        // Liquidaciones de deuda mutua: sin esto "Liquidar ahora" no servía,
        // la deuda reaparecía al recargar (ver computeMutualBalance).
        supabase.from('money_dates').select('*').eq('household_id', hid).order('date', { ascending: false }),
      ])
      if (hh.error) { setSyncError(hh.error.message); return }

      // Plan del hogar (migración 005). Se carga aparte y tolera que la
      // tabla aún no exista en producción: sin fila, el hogar es Free.
      let planRow = await cargarPlan(hid)

      const memberRows = (members.data ?? []) as Array<{ user_id: string; user: UserProfile }>
      const me = memberRows.find((m) => m.user_id === user.id)?.user ?? { id: user.id, name: user.email ?? 'Yo', email: user.email ?? '' }
      const partnerMember = memberRows.find((m) => m.user_id !== user.id)
      const partner = partnerMember?.user ?? (partnerMember ? { id: partnerMember.user_id, name: 'Pareja', email: '' } : null)

      // Hogar de cortesía (el del dueño): sin cobro ni pantalla de pago.
      if (planRow?.plan !== 'cortesia' && (await hogarEsCortesia([me.email, partner?.email]))) {
        planRow = conCortesia(planRow, hid, new Date().toISOString())
      }

      setData({
        household: hh.data as Household,
        me, partner,
        accounts: (accounts.data ?? []) as Account[],
        categories: (categories.data ?? []) as Category[],
        transactions: (txs.data ?? []) as Transaction[],
        goals: (goals.data ?? []) as Goal[],
        recurring: (recurring.data ?? []) as Recurring[],
        reminders: (reminders.data ?? []) as Reminder[],
        settlements: (settlements.data ?? []) as MoneyDate[],
        plan: planRow,
      })
      // Carga exitosa: limpiar cualquier error de sincronización anterior.
      setSyncError(null)
    } catch (e) {
      setSyncError(e instanceof Error ? `No se pudo cargar tus datos: ${e.message}` : 'No se pudo cargar tus datos. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  async function handleSignOut() {
    if (MODO_DEMO) { salirDemo(); return }
    await supabase.auth.signOut()
    clearHouseholdId()
    setData(EMPTY)
    navigate('/')
  }

  // Notificaciones locales: con el permiso de notificaciones, la app revisa cada
  // 30 s si hay un recordatorio que deba sonar en este celular.
  useReminderNotifications(data.reminders)

  // Escuchar cambios de sesión de Supabase (login, logout, refresh de token)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        clearHouseholdId()
        setData(EMPTY)
        setLoading(false)
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        void loadAll()
      }
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Carga inicial + Realtime: todo cambio se refleja al instante en ambos teléfonos.
  useEffect(() => {
    loadAll()
    if (!householdId) return
    const channel = supabase
      .channel(`household-${householdId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'accounts', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goals', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'goal_contributions' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reminders', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'money_dates', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_members', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_plan', filter: `household_id=eq.${householdId}` }, () => loadAll())
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [householdId])

  async function addTransaction(tx: Omit<Transaction, 'id' | 'created_at' | 'household_id' | 'dedupe_hash'> & { dedupe_hash?: string | null }) {
    if (!data.household || !data.me) return
    // Estado optimista: se ve al instante, aunque la red falle se muestra el error.
    const optimistic: Transaction = {
      ...tx, id: `tmp-${Date.now()}`, household_id: data.household.id,
      dedupe_hash: tx.dedupe_hash ?? null, created_at: new Date().toISOString(),
    }
    setData((d) => ({ ...d, transactions: [optimistic, ...d.transactions] }))
    const { error } = await supabase.from('transactions').insert({
      household_id: data.household.id, account_id: tx.account_id, category_id: tx.category_id,
      created_by: data.me.id, paid_by: tx.paid_by, type: tx.type, amount: tx.amount,
      date: tx.date, merchant: tx.merchant, note: tx.note, split_pct: tx.split_pct,
      visibility: tx.visibility, review_status: tx.review_status, dedupe_hash: tx.dedupe_hash ?? null,
    })
    if (error) {
      setSyncError(`No se pudo guardar el movimiento: ${error.message}`)
      setData((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== optimistic.id) }))
    } else {
      setSyncError(null)
      showReaction('apuntando', '¡Anotado!')
      await loadAll()
    }
  }

  const avisosPendientes = (data.reminders ?? []).filter((r) => !r.is_done && ['overdue', 'today', 'tomorrow'].includes(reminderStatus(r))).length

  // Un solo PIBBI flotante, siempre en el mismo lugar del árbol: así no se
  // vuelve a crear ni brinca al cargar, al entrar ni al cambiar de página.
  const conPibbi = (contenido: ReactNode) => (
    <ReaccionPibbiProvider>
    <PibbiProvider>
    <UpdateBanner />
    <PibbiFlotante />
    {contenido}
    <NuevaContrasena />
    </PibbiProvider>
    </ReaccionPibbiProvider>
  )

  if (loading) return conPibbi(
    <div className="mx-auto max-w-lg px-4" role="status" aria-label="Cargando" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))' }}>
      <div className="h-11" /><EspacioPibbi />
      <p className="mt-4 text-center text-[14px] text-humo">Un momento…</p>
    </div>
  )
  if (!householdId || !data.household) return conPibbi(<Onboarding onDone={() => { setLoading(true); loadAll(); navigate('/') }} />)

  const enPlatica = location.pathname === '/'

  return conPibbi(
    <div className="mx-auto min-h-screen max-w-lg" style={{ paddingBottom: enPlatica ? 'calc(10.5rem + env(safe-area-inset-bottom))' : 'calc(6.5rem + env(safe-area-inset-bottom))' }}>
      <CabeceraApp avisosPendientes={avisosPendientes} onAbrirMenu={() => setMenuAbierto(true)} />
      {MODO_DEMO && (
        <div className="px-4 pb-2">
          <div className="flex items-center gap-3 rounded-full bg-elevado py-1.5 pl-4 pr-1.5">
            <span className="flex-1 text-[13px] text-humo">Estás viendo la <strong className="text-crema">demo</strong> con datos de ejemplo</span>
            <button onClick={salirDemo} className="btn-primario-chico">Crear mi cuenta</button>
          </div>
        </div>
      )}
      {syncError && (
        <div role="alert" className="mx-4 mb-3 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <Icono nombre="alerta" className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{syncError}</span>
          <button onClick={() => { setSyncError(null); void loadAll() }} className="shrink-0 font-semibold underline">Reintentar</button>
        </div>
      )}
      {reaction && <PibbiReaction key={reaction.key} contexto={reaction.ctx} mensaje={reaction.msg} />}
      <Routes>
        <Route path="/" element={<Inicio data={data} onSave={addTransaction} onRefresh={loadAll} onAnotarAMano={() => setQuickAddOpen(true)} />} />
        <Route path="/chat" element={<Navigate to="/" replace />} />
        <Route path="/ajustes" element={<Ajustes data={data} onSignOut={handleSignOut} />} />
        <Route path="/movimientos" element={<Movimientos data={data} onRefresh={loadAll} onAgregar={() => setQuickAddOpen(true)} />} />
        <Route path="/presupuesto" element={<Presupuesto data={data} onRefresh={loadAll} />} />
        <Route path="/plan" element={<Plan data={data} onRefresh={loadAll} />} />
        <Route path="/recordatorios" element={<Reminders data={data} onRefresh={loadAll} />} />
        <Route path="/onboarding" element={<Onboarding enApp onDone={() => navigate('/')} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <BarraPestanas />
      <MenuLateral abierto={menuAbierto} onCerrar={() => setMenuAbierto(false)} hogar={data.household.name} />

      {quickAddOpen && (
        <QuickAddModal data={data} onClose={() => setQuickAddOpen(false)} onSave={async (tx) => { await addTransaction(tx); setQuickAddOpen(false) }} />
      )}
    </div>
  )
}
