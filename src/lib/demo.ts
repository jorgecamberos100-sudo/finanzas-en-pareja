/**
 * Modo demo (dic 2026): la app completa con datos de ejemplo de una pareja
 * (Ana y Luis), sin cuenta y sin tocar la base de datos real.
 *
 * Sirve para dos cosas:
 *   1. Que un cliente nuevo vea cómo funciona antes de registrarse
 *      (botón "Ver cómo funciona" en la pantalla de entrada).
 *   2. Revisar todas las pantallas de adentro sin crear cuentas de prueba.
 *
 * Se activa con `?demo=1` en la dirección o con el botón de la entrada, y
 * se apaga con "Salir de la demo" (o `?demo=0`). Todo vive en memoria del
 * navegador (sessionStorage): al cerrar la pestaña, la demo se reinicia.
 *
 * Implementa solo la parte del cliente de Supabase que usa la app
 * (from/select/insert/update/delete/upsert/eq/order/limit/single/
 * maybeSingle, rpc, auth, channel, functions). Nada sale a internet.
 */

const DEMO_KEY = 'fp_demo'
const STORE_KEY = 'fp_demo_store'

export const DEMO_USER_ID = 'demo-ana'
export const DEMO_PARTNER_ID = 'demo-luis'
export const DEMO_HOUSEHOLD_ID = 'demo-hogar'

/** ¿La app está en modo demo? Lee y guarda `?demo=1` / `?demo=0`. */
export function leerModoDemo(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const params = new URLSearchParams(window.location.search)
    const q = params.get('demo')
    if (q === '1') sessionStorage.setItem(DEMO_KEY, '1')
    if (q === '0') salirDemoStorage()
    return sessionStorage.getItem(DEMO_KEY) === '1'
  } catch {
    return false
  }
}

function salirDemoStorage() {
  try {
    sessionStorage.removeItem(DEMO_KEY)
    sessionStorage.removeItem(STORE_KEY)
    if (localStorage.getItem('fp_household_id') === DEMO_HOUSEHOLD_ID) localStorage.removeItem('fp_household_id')
  } catch { /* sin storage */ }
}

/** Entra a la demo y recarga la app ya adentro. */
export function entrarDemo() {
  try {
    sessionStorage.setItem(DEMO_KEY, '1')
    sessionStorage.removeItem(STORE_KEY)
  } catch { /* sin storage */ }
  window.location.assign('/')
}

/** Sale de la demo y vuelve a la pantalla de entrada. */
export function salirDemo() {
  salirDemoStorage()
  window.location.assign('/')
}

// ================= Datos de ejemplo =================

type Row = Record<string, unknown>
type Store = Record<string, Row[]>

function isoDias(delta: number): string {
  const d = new Date()
  d.setDate(d.getDate() + delta)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Día `dia` del mes actual (sin pasar de hoy si es del pasado). */
function isoDelMes(dia: number): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const ultimo = new Date(y, d.getMonth() + 1, 0).getDate()
  return `${y}-${m}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

function semilla(): Store {
  const hoy = new Date().getDate()
  const ahora = new Date().toISOString()
  const H = DEMO_HOUSEHOLD_ID
  const A = DEMO_USER_ID
  const L = DEMO_PARTNER_ID
  const cats = [
    ['c-renta', 'Vivienda', 'Renta / Hipoteca', '🏠', 8000, false],
    ['c-serv', 'Servicios', 'Luz, agua e internet', '💡', 1500, false],
    ['c-super', 'Despensa', 'Súper y mercado', '🛒', 6000, true],
    ['c-gas', 'Transporte', 'Gasolina y transporte', '🚗', 2500, true],
    ['c-salud', 'Salud', 'Salud y farmacia', '💊', 1200, true],
    ['c-comer', 'Restaurantes', 'Comer fuera', '🍽️', 2000, false],
    ['c-ocio', 'Ocio', 'Ocio y entretenimiento', '🎬', 1200, false],
    ['c-subs', 'Suscripciones', 'Suscripciones', '📺', 600, false],
    ['c-ropa', 'Ropa', 'Ropa', '👕', 800, true],
    ['c-imprev', 'Imprevistos', 'Imprevistos', '🆘', 1000, true],
    ['c-metas', 'Metas', 'Ahorro para metas', '🎯', 2000, true],
    ['c-sueldo', 'Ingresos', 'Sueldo', '💼', 0, false],
  ] as const
  // Gastos del mes, solo con días que ya pasaron.
  const gastos: Array<[number, string, string, number, string, string, number]> = [
    // [día, cuenta, categoría, monto, comercio, pagó, % que asume quien pagó]
    [1, 'a-banco', 'c-renta', 8000, 'Renta del departamento', A, 50],
    [2, 'a-banco', 'c-serv', 640, 'CFE', L, 50],
    [3, 'a-tarjeta', 'c-super', 1480, 'Walmart', A, 50],
    [5, 'a-efectivo', 'c-gas', 900, 'Pemex', L, 50],
    [6, 'a-tarjeta', 'c-subs', 299, 'Netflix', A, 50],
    [8, 'a-banco', 'c-super', 2130, 'Costco', L, 50],
    [10, 'a-efectivo', 'c-comer', 560, 'Tacos El Franc', A, 50],
    [12, 'a-tarjeta', 'c-salud', 380, 'Farmacia Guadalajara', L, 100],
    [14, 'a-banco', 'c-serv', 499, 'Telmex internet', A, 50],
    [15, 'a-efectivo', 'c-gas', 850, 'Pemex', A, 50],
    [17, 'a-tarjeta', 'c-ocio', 420, 'Cinépolis', L, 50],
    [19, 'a-tarjeta', 'c-super', 1260, 'Calimax', A, 50],
    [21, 'a-efectivo', 'c-comer', 740, 'Mariscos Ruben', L, 50],
    [23, 'a-tarjeta', 'c-ropa', 690, 'Zara', A, 100],
  ]
  const tx: Row[] = []
  let n = 0
  for (const [dia, cuenta, cat, monto, comercio, pago, pct] of gastos) {
    if (dia > hoy) continue
    n += 1
    tx.push({
      id: `t-${n}`, household_id: H, account_id: cuenta, category_id: cat, created_by: pago, paid_by: pago,
      type: 'gasto', amount: monto, date: isoDelMes(dia), merchant: comercio, note: null, split_pct: pct,
      visibility: 'compartida', review_status: 'aprobado', dedupe_hash: null, created_at: ahora,
    })
  }
  // Ingresos: quincenas de los dos.
  for (const [dia, quien, monto] of [[1, A, 14500], [1, L, 13000], [15, A, 14500], [15, L, 13000]] as const) {
    if (dia > hoy) continue
    n += 1
    tx.push({
      id: `t-${n}`, household_id: H, account_id: 'a-banco', category_id: 'c-sueldo', created_by: quien, paid_by: quien,
      type: 'ingreso', amount: monto, date: isoDelMes(dia), merchant: quien === A ? 'Quincena de Ana' : 'Quincena de Luis',
      note: null, split_pct: 100, visibility: 'compartida', review_status: 'aprobado', dedupe_hash: null, created_at: ahora,
    })
  }
  // Uno por revisar, como si viniera de una foto del ticket.
  n += 1
  tx.push({
    id: `t-${n}`, household_id: H, account_id: 'a-tarjeta', category_id: 'c-super', created_by: L, paid_by: L,
    type: 'gasto', amount: 318.5, date: isoDias(0), merchant: 'OXXO', note: 'Leído de la foto del ticket', split_pct: 50,
    visibility: 'compartida', review_status: 'pendiente', dedupe_hash: null, created_at: ahora,
  })
  tx.sort((a, b) => String(b.date).localeCompare(String(a.date)))

  return {
    users: [
      { id: A, name: 'Ana', email: 'ana@ejemplo.com' },
      { id: L, name: 'Luis', email: 'luis@ejemplo.com' },
    ],
    households: [
      { id: H, name: 'Casa de Ana y Luis', currency: 'MXN', default_split: 50, invite_code: 'DEMO24', created_at: ahora },
    ],
    household_members: [
      { household_id: H, user_id: A, role: 'admin' },
      { household_id: H, user_id: L, role: 'miembro' },
    ],
    accounts: [
      { id: 'a-efectivo', household_id: H, owner_id: A, name: 'Efectivo', type: 'efectivo', visibility: 'compartida', balance: 2350, created_at: ahora },
      { id: 'a-banco', household_id: H, owner_id: A, name: 'Cuenta principal', type: 'banco', visibility: 'compartida', balance: 38420, created_at: ahora },
      { id: 'a-tarjeta', household_id: H, owner_id: L, name: 'Tarjeta de crédito', type: 'tarjeta', visibility: 'solo_saldo', balance: -6180, created_at: ahora },
    ],
    categories: cats.map(([id, group, name, icon, limit, rollover]) => ({
      id, household_id: H, group, name, icon, monthly_limit: limit, rollover,
    })),
    transactions: tx,
    goals: [
      { id: 'g-viaje', household_id: H, name: 'Viaje a Cancún', target: 30000, current: 18400, due_date: isoDias(150) },
      { id: 'g-fondo', household_id: H, name: 'Fondo de emergencia', target: 60000, current: 21500, due_date: isoDias(330) },
    ],
    goal_contributions: [],
    recurring: [],
    reminders: [
      {
        id: 'r-renta', household_id: H, created_by: A, title: 'Pagar la renta', amount: 8000, due_date: isoDias(6),
        due_time: '09:00', recurrence: 'monthly', category_id: 'c-renta', recurring_id: null, note: null,
        timezone: 'America/Tijuana', is_done: false, done_at: null, last_notified_at: null, created_at: ahora,
      },
      {
        id: 'r-tarjeta', household_id: H, created_by: L, title: 'Pago de la tarjeta', amount: 6180, due_date: isoDias(2),
        due_time: '10:00', recurrence: 'monthly', category_id: null, recurring_id: null, note: 'Pago para no generar intereses',
        timezone: 'America/Tijuana', is_done: false, done_at: null, last_notified_at: null, created_at: ahora,
      },
      {
        id: 'r-internet', household_id: H, created_by: A, title: 'Internet', amount: 499, due_date: isoDias(12),
        due_time: null, recurrence: 'monthly', category_id: 'c-serv', recurring_id: null, note: null,
        timezone: 'America/Tijuana', is_done: false, done_at: null, last_notified_at: null, created_at: ahora,
      },
    ],
    money_dates: [],
    rules: [],
    household_plan: [
      { household_id: H, plan: 'plus', started_at: ahora, ai_captures_month: 23, ai_captures_month_key: ahora.slice(0, 7), founders_number: null, created_at: ahora, updated_at: ahora },
    ],
    pibbi_customization: [],
  }
}

let memoria: Store | null = null

function store(): Store {
  if (memoria) return memoria
  try {
    const guardado = sessionStorage.getItem(STORE_KEY)
    if (guardado) {
      memoria = JSON.parse(guardado) as Store
      return memoria
    }
  } catch { /* sin storage */ }
  memoria = semilla()
  guardar()
  return memoria
}

function guardar() {
  try { if (memoria) sessionStorage.setItem(STORE_KEY, JSON.stringify(memoria)) } catch { /* sin storage */ }
}

let contador = 0
function nuevoId(tabla: string): string {
  contador += 1
  return `${tabla.slice(0, 3)}-${Date.now().toString(36)}-${contador}`
}

// ================= Cliente falso =================

type Filtro = (r: Row) => boolean
type Respuesta = { data: unknown; error: { message: string; code?: string } | null; count?: number | null }

const oyentes = new Set<() => void>()
function avisarCambios() {
  window.setTimeout(() => oyentes.forEach((f) => f()), 0)
}

class Consulta implements PromiseLike<Respuesta> {
  private filtros: Filtro[] = []
  private orden: Array<{ col: string; asc: boolean }> = []
  private limite: number | null = null
  private modo: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private payload: Row | Row[] | null = null
  private onConflict: string[] = []
  private unico: 'single' | 'maybe' | null = null
  private columnas = '*'

  constructor(private tabla: string) {}

  select(cols = '*') { if (this.modo === 'select') this.columnas = cols; return this }
  insert(p: Row | Row[]) { this.modo = 'insert'; this.payload = p; return this }
  update(p: Row) { this.modo = 'update'; this.payload = p; return this }
  delete() { this.modo = 'delete'; return this }
  upsert(p: Row | Row[], opts?: { onConflict?: string }) {
    this.modo = 'upsert'; this.payload = p
    this.onConflict = (opts?.onConflict ?? 'id').split(',').map((s) => s.trim())
    return this
  }
  eq(col: string, val: unknown) { this.filtros.push((r) => r[col] === val); return this }
  neq(col: string, val: unknown) { this.filtros.push((r) => r[col] !== val); return this }
  in(col: string, vals: unknown[]) { this.filtros.push((r) => vals.includes(r[col])); return this }
  gte(col: string, val: string | number) { this.filtros.push((r) => (r[col] as string | number) >= val); return this }
  lte(col: string, val: string | number) { this.filtros.push((r) => (r[col] as string | number) <= val); return this }
  match(obj: Row) { for (const [k, v] of Object.entries(obj)) this.eq(k, v); return this }
  order(col: string, opts?: { ascending?: boolean }) { this.orden.push({ col, asc: opts?.ascending !== false }); return this }
  limit(n: number) { this.limite = n; return this }
  single() { this.unico = 'single'; return this }
  maybeSingle() { this.unico = 'maybe'; return this }

  private ejecutar(): Respuesta {
    const s = store()
    if (!s[this.tabla]) s[this.tabla] = []
    const tabla = s[this.tabla]
    const pasa = (r: Row) => this.filtros.every((f) => f(r))
    let filas: Row[] = []

    if (this.modo === 'insert' || this.modo === 'upsert') {
      const lista = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}]
      for (const p of lista) {
        if (this.modo === 'upsert') {
          const existente = tabla.find((r) => this.onConflict.every((c) => r[c] === p[c]))
          if (existente) { Object.assign(existente, p); filas.push(existente); continue }
        }
        const fila: Row = { ...p }
        if (fila.id === undefined && this.tabla !== 'household_members' && this.tabla !== 'household_plan' && this.tabla !== 'pibbi_customization') fila.id = nuevoId(this.tabla)
        if (fila.created_at === undefined) fila.created_at = new Date().toISOString()
        if (this.tabla === 'reminders') {
          fila.is_done ??= false; fila.done_at ??= null; fila.last_notified_at ??= null
          fila.recurrence ??= 'once'; fila.timezone ??= 'America/Tijuana'
        }
        if (this.tabla === 'goal_contributions') {
          // Igual que en la BD real no pasa nada más: la app actualiza la meta.
        }
        tabla.push(fila)
        filas.push(fila)
      }
      guardar(); avisarCambios()
    } else if (this.modo === 'update') {
      filas = tabla.filter(pasa)
      for (const r of filas) Object.assign(r, this.payload)
      guardar(); avisarCambios()
    } else if (this.modo === 'delete') {
      filas = tabla.filter(pasa)
      s[this.tabla] = tabla.filter((r) => !pasa(r))
      guardar(); avisarCambios()
    } else {
      filas = tabla.filter(pasa).map((r) => ({ ...r }))
      for (const { col, asc } of [...this.orden].reverse()) {
        filas.sort((a, b) => {
          const va = a[col] as string | number | null
          const vb = b[col] as string | number | null
          if (va === vb) return 0
          if (va === null || va === undefined) return 1
          if (vb === null || vb === undefined) return -1
          const c = va < vb ? -1 : 1
          return asc ? c : -c
        })
      }
      if (this.limite !== null) filas = filas.slice(0, this.limite)
      // Unión que usa la app: household_members con su perfil.
      if (this.tabla === 'household_members' && this.columnas.includes('user:users')) {
        filas = filas.map((m) => ({ ...m, user: s.users.find((u) => u.id === m.user_id) ?? null }))
      }
    }

    if (this.unico) {
      const fila = filas[0] ?? null
      if (!fila && this.unico === 'single') return { data: null, error: { message: 'No se encontró el registro.' } }
      return { data: fila, error: null }
    }
    return { data: filas, error: null }
  }

  then<T1 = Respuesta, T2 = never>(
    ok?: ((v: Respuesta) => T1 | PromiseLike<T1>) | null,
    err?: ((e: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return new Promise<Respuesta>((resolve) => {
      // Un respiro corto, como si viniera de internet (se ven los esqueletos).
      window.setTimeout(() => resolve(this.ejecutar()), 120)
    }).then(ok, err)
  }
}

function sesionDemo() {
  const user = { id: DEMO_USER_ID, email: 'ana@ejemplo.com', user_metadata: { full_name: 'Ana' } }
  return { user, access_token: 'demo', refresh_token: 'demo', expires_in: 3600, token_type: 'bearer' }
}

/** Cliente de Supabase de mentira para la demo (misma forma que usa la app). */
export function crearClienteDemo() {
  try { localStorage.setItem('fp_household_id', DEMO_HOUSEHOLD_ID) } catch { /* sin storage */ }
  const canal = {
    on() { return canal },
    subscribe() { return canal },
    unsubscribe() { return Promise.resolve('ok') },
  }
  return {
    from: (tabla: string) => new Consulta(tabla),
    rpc: async (fn: string) => {
      if (fn === 'increment_ai_capture') return { data: [{ allowed: true, used: 1, limit_captures: 300, plan: 'plus' }], error: null }
      if (fn === 'find_household_by_code') return { data: DEMO_HOUSEHOLD_ID, error: null }
      if (fn === 'create_household') return { data: [{ id: DEMO_HOUSEHOLD_ID, invite_code: 'DEMO24' }], error: null }
      return { data: null, error: { message: 'En la demo esto no está disponible.' } }
    },
    auth: {
      getSession: async () => ({ data: { session: sesionDemo() }, error: null }),
      getUser: async () => ({ data: { user: sesionDemo().user }, error: null }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        const f = () => { /* la sesión de la demo no cambia */ }
        void cb
        oyentes.add(f)
        return { data: { subscription: { unsubscribe: () => oyentes.delete(f) } } }
      },
      signOut: async () => { salirDemo(); return { error: null } },
      signUp: async () => ({ data: { user: null, session: null }, error: { message: 'En la demo no se crean cuentas.' } }),
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'En la demo no se inicia sesión.' } }),
      signInWithOAuth: async () => ({ data: null, error: { message: 'En la demo no se inicia sesión.' } }),
      signInWithIdToken: async () => ({ data: null, error: { message: 'En la demo no se inicia sesión.' } }),
      resetPasswordForEmail: async () => ({ data: null, error: null }),
      updateUser: async () => ({ data: null, error: null }),
    },
    channel: () => canal,
    removeChannel: async () => 'ok',
    // Sin IA en la demo: el chat usa el lector local en español.
    functions: { invoke: async () => ({ data: null, error: { message: 'demo' } }) },
  }
}

/** Para que la app recargue los datos cuando la demo cambia algo. */
export function alCambiarDemo(f: () => void): () => void {
  oyentes.add(f)
  return () => { oyentes.delete(f) }
}
