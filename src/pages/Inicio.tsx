import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AppData } from '../App'
import type { Reminder, Transaction } from '../types'
import { formatDateEs, formatMoney, monthKey, todayIso } from '../lib/format'
import { computeMutualBalance, monthTotals } from '../lib/split'
import { nextDueDate, reminderStatus } from '../lib/reminders'
import { supabase } from '../lib/supabase'
import { useReaccionPibbi } from '../lib/reaccion-pibbi'
import ChatCapture from '../components/ChatCapture'
import { Confirmar, Icono } from '../components/ui'
import { Icono3D, icono3DCategoria } from '../components/muse/Icono3D'
import { textoInvitacion } from './Ajustes'
import InstalarApp from '../components/InstalarApp'

/** Si cerró la tarjeta de instalar en Inicio, no se vuelve a mostrar ahí (sigue en Ajustes). */
const CLAVE_INSTALAR_CERRADO = 'fp-instalar-cerrado'

interface Props {
  data: AppData
  onSave: (tx: Omit<Transaction, 'id' | 'created_at' | 'household_id' | 'dedupe_hash'> & { dedupe_hash?: string | null }) => Promise<void>
  onRefresh: () => void
  onAnotarAMano: () => void
}

function saludo(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

/** Cifra grande con los centavos chiquitos, como en las imágenes aprobadas. */
function CifraGrande({ valor, moneda }: { valor: number; moneda: string }) {
  const texto = formatMoney(valor, moneda)
  const m = texto.match(/^(.*?)([.,]\d{2})$/)
  return (
    <p className="nums mt-1 text-[36px] font-bold leading-none tracking-tight text-crema">
      {m ? m[1] : texto}
      {m && <span className="text-[18px] font-semibold text-humo">{m[2]}</span>}
    </p>
  )
}

function cuandoToca(r: Reminder): string {
  const st = reminderStatus(r)
  if (st === 'overdue') return `Se pasó el ${formatDateEs(r.due_date)}`
  if (st === 'today') return 'Toca pagar hoy'
  if (st === 'tomorrow') return 'Toca pagar mañana'
  const d = new Date(`${r.due_date}T12:00:00`)
  const dias = Math.round((d.getTime() - Date.now()) / 86400000)
  if (dias <= 6) return `Toca pagar el ${d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' })}`
  return `Toca pagar el ${formatDateEs(r.due_date)}`
}

/**
 * Pantalla principal (estándar Muse, dic 2026): una plática con PIBBI.
 * Lo primero que se ve, sin preguntar, es cuánto les queda del mes, quién
 * le debe a quién y lo próximo por pagar. Debajo sigue la plática, donde
 * se anota todo escribiendo, con foto o hablando.
 */
export default function Inicio({ data, onSave, onRefresh, onAnotarAMano }: Props) {
  const { reaccionar } = useReaccionPibbi()
  const currency = data.household?.currency ?? 'MXN'
  const month = monthKey()
  const [saldando, setSaldando] = useState(false)
  const [confirmarSaldo, setConfirmarSaldo] = useState(false)
  const [pagando, setPagando] = useState<string | null>(null)
  const [despues, setDespues] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [instalarCerrado, setInstalarCerrado] = useState(() => {
    try { return localStorage.getItem(CLAVE_INSTALAR_CERRADO) === '1' } catch { return false }
  })
  function cerrarInstalar() {
    setInstalarCerrado(true)
    try { localStorage.setItem(CLAVE_INSTALAR_CERRADO, '1') } catch { /* nada */ }
  }

  const { ingresos, gastos } = useMemo(() => monthTotals(data.transactions, month), [data.transactions, month])
  const disponible = ingresos - gastos
  const planeado = data.categories.reduce((s, c) => s + (c.group === 'Ingresos' ? 0 : c.monthly_limit), 0)
  const pct = planeado > 0 ? Math.min(100, (gastos / planeado) * 100) : 0

  const mutual = useMemo(
    () => (data.me && data.partner ? computeMutualBalance(data.transactions, data.me.id, data.partner.id, data.settlements) : null),
    [data.transactions, data.me, data.partner, data.settlements],
  )
  const yoDebo = mutual?.debtor_id === data.me?.id
  const pareja = data.partner?.name || 'Tu pareja'

  // Lo próximo por pagar: vencidos, hoy, mañana y los de los siguientes 7 días.
  const porPagar = useMemo(() => {
    const lim = new Date(); lim.setDate(lim.getDate() + 7)
    const limite = `${lim.getFullYear()}-${String(lim.getMonth() + 1).padStart(2, '0')}-${String(lim.getDate()).padStart(2, '0')}`
    return (data.reminders ?? [])
      .filter((r) => !r.is_done && r.due_date <= limite && !despues.includes(r.id))
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 1)
  }, [data.reminders, despues])

  async function saldar() {
    if (!mutual || !data.household || saldando) return
    setConfirmarSaldo(false)
    setSaldando(true)
    setError(null)
    const { error: err } = await supabase.from('money_dates').insert({
      household_id: data.household.id, date: todayIso(),
      notes: `Liquidación de deuda mutua: ${formatMoney(mutual.amount, currency)}`, settled_amount: mutual.amount,
    })
    setSaldando(false)
    if (err) { setError(`No se pudo registrar que ya quedaron a mano: ${err.message}`); return }
    reaccionar('¡Quedaron a mano!', 'baile')
    onRefresh()
  }

  async function yaPague(r: Reminder) {
    if (pagando) return
    setPagando(r.id)
    setError(null)
    const next = r.recurrence !== 'once' ? nextDueDate(r.due_date, r.recurrence) : null
    const { error: err } = await supabase
      .from('reminders')
      .update(next ? { due_date: next, done_at: new Date().toISOString() } : { is_done: true, done_at: new Date().toISOString() })
      .eq('id', r.id)
    setPagando(null)
    if (err) { setError(`No se pudo marcar como pagado: ${err.message}`); return }
    reaccionar('¡Pagado!', 'baile')
    onRefresh()
  }

  const sinMovimientos = data.transactions.length === 0
  const invitar = !data.partner && data.household

  const intro = (
    <>
      <div className="burbuja-pibbi">
        {sinMovimientos
          ? <>{saludo()}, {data.me?.name ?? 'pareja'}. Soy PIBBI. Cuéntame un gasto, mándame la foto de un ticket o háblame, y yo hago las cuentas de los dos.</>
          : <>{saludo()}, {data.me?.name ?? 'pareja'}. Así van este mes:</>}
      </div>

      <section className="tarjeta w-[94%] self-start p-4" aria-label="Lo que les queda este mes">
        <p className="text-[13px] text-humo">Les queda este mes</p>
        <CifraGrande valor={disponible} moneda={currency} />
        {planeado > 0 && (
          <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Gastado de lo planeado"
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-elevado">
            <div className={`h-full rounded-full transition-all duration-700 ${pct >= 100 ? 'bg-rojosuave' : 'bg-dorado'}`} style={{ width: `${pct}%` }} />
          </div>
        )}
        <p className="mt-2 text-[13px] text-humo">
          {planeado > 0
            ? <>Llevan {formatMoney(gastos, currency)} gastados de {formatMoney(planeado, currency)} que planearon</>
            : <>Entró {formatMoney(ingresos, currency)} y salió {formatMoney(gastos, currency)}</>}
        </p>
        {data.partner && (
          <>
            <div className="-mx-4 my-3 h-px bg-borde" />
            {mutual ? (
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-crema">{yoDebo ? `Le debes ${formatMoney(mutual.amount, currency)} a ${pareja}` : `${pareja} te debe ${formatMoney(mutual.amount, currency)}`}</p>
                  <p className="text-[13px] text-humo">por gastos compartidos</p>
                </div>
                <button onClick={() => setConfirmarSaldo(true)} disabled={saldando} className="btn-secundario-chico">{saldando ? 'Guardando…' : 'Saldar'}</button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-[15px] font-semibold text-crema"><Icono nombre="check" className="h-5 w-5 text-verde" />Están a mano</p>
            )}
          </>
        )}
      </section>

      {porPagar.map((r) => {
        const cat = data.categories.find((c) => c.id === r.category_id)
        const icono = cat ? icono3DCategoria(cat.name, cat.group) : icono3DCategoria(r.title)
        return (
          <section key={r.id} className="tarjeta w-[94%] self-start p-4" aria-label={`Por pagar: ${r.title}`}>
            <div className="flex items-center gap-3">
              <Icono3D nombre={icono === 'receipt' ? 'credit-card' : icono} className="h-9 w-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold text-crema">{r.title}</p>
                <p className={`text-[13px] ${reminderStatus(r) === 'overdue' ? 'text-rojosuave' : 'text-humo'}`}>{cuandoToca(r)}</p>
              </div>
              {r.amount !== null && <p className="nums shrink-0 text-[16px] font-bold text-crema">{formatMoney(r.amount, currency)}</p>}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setDespues((d) => [...d, r.id])} className="btn-secundario h-10 px-3 text-[14px]">Después</button>
              <button onClick={() => void yaPague(r)} disabled={pagando === r.id} className="btn-primario h-10 px-3 text-[14px]">{pagando === r.id ? 'Guardando…' : 'Ya lo pagué'}</button>
            </div>
          </section>
        )
      })}

      {invitar && data.household && (
        <section className="tarjeta w-[94%] self-start p-4" aria-label="Invitar a tu pareja">
          <div className="flex items-center gap-3">
            <Icono3D nombre="handshake" className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-crema">Invita a tu pareja</p>
              <p className="text-[13px] text-humo">Así los dos anotan y ven lo mismo al instante.</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Link to="/ajustes#pareja" className="btn-secundario h-10 px-3 text-[14px]">Ver código</Link>
            <a href={`https://wa.me/?text=${encodeURIComponent(textoInvitacion(data.household.invite_code))}`} target="_blank" rel="noreferrer" className="btn-primario h-10 px-3 text-[14px]">Por WhatsApp</a>
          </div>
        </section>
      )}

      {!instalarCerrado && (
        <InstalarApp variante="aviso" className="w-[94%] self-start" onCerrar={cerrarInstalar} />
      )}

      {error && <p role="alert" className="rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">{error}</p>}
    </>
  )

  return (
    <main>
      <ChatCapture data={data} onSave={onSave} onRefresh={onRefresh} intro={intro} onAnotarAMano={onAnotarAMano} />
      <Confirmar
        abierto={confirmarSaldo}
        titulo="¿Ya quedaron a mano?"
        mensaje={mutual ? `Se guarda que ${yoDebo ? `le pagaste ${formatMoney(mutual.amount, currency)} a ${pareja}` : `${pareja} te pagó ${formatMoney(mutual.amount, currency)}`}. La cuenta entre ustedes queda en cero.` : ''}
        textoConfirmar="Sí, ya quedamos"
        textoCancelar="Todavía no"
        onConfirmar={() => void saldar()}
        onCancelar={() => setConfirmarSaldo(false)}
      />
    </main>
  )
}
