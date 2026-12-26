import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AppData } from '../App'
import { formatDateEs, formatMoney, monthKey, todayIso } from '../lib/format'
import { computeMutualBalance, monthTotals } from '../lib/split'
import { upcomingRecurring } from '../lib/recurring'
import { reminderStatus } from '../lib/reminders'
import { supabase } from '../lib/supabase'
import Mascota from '../components/Mascota'
import PibbiHeader from '../components/PibbiHeader'
import { PAGE_PIBBI_POSES } from '../lib/pibbi-poses'
import PibbiDresser from '../components/PibbiDresser'
import { usePibbi } from '../lib/pibbi'
import { Icono, IconoCategoria } from '../components/ui'
import { textoInvitacion } from './Ajustes'

interface Props { data: AppData; onRefresh: () => void }

export default function Dashboard({ data, onRefresh }: Props) {
  const { name: mascotName } = usePibbi()
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [liquidando, setLiquidando] = useState(false)
  const [liquidarError, setLiquidarError] = useState<string | null>(null)
  const currency = data.household?.currency ?? 'MXN'
  const month = monthKey()

  // Patrimonio = activos − deudas. Tarjetas/deudas restan.
  const patrimonio = useMemo(() => data.accounts.reduce((acc, a) => acc + (a.type === 'deuda' || a.type === 'tarjeta' ? -a.balance : a.balance), 0), [data.accounts])
  const { ingresos, gastos } = useMemo(() => monthTotals(data.transactions, month), [data.transactions, month])
  const disponible = ingresos - gastos

  const spentByCategory = useMemo(() => {
    const m = new Map<string, number>()
    for (const tx of data.transactions) {
      if (tx.type === 'gasto' && tx.date.startsWith(month) && tx.category_id) {
        m.set(tx.category_id, (m.get(tx.category_id) ?? 0) + tx.amount)
      }
    }
    return m
  }, [data.transactions, month])
  const totalBudget = data.categories.reduce((s, c) => s + c.monthly_limit, 0)
  const porAsignar = Math.max(0, disponible - totalBudget)

  const mutual = useMemo(
    () => (data.me && data.partner ? computeMutualBalance(data.transactions, data.me.id, data.partner.id, data.settlements) : null),
    [data.transactions, data.me, data.partner, data.settlements],
  )
  const debtorName = mutual?.debtor_id === data.me?.id ? 'Tú' : data.partner?.name ?? 'Tu pareja'
  const creditorName = mutual?.creditor_id === data.me?.id ? 'ti' : data.partner?.name ?? 'tu pareja'

  // Próximos vencimientos: este mes o el siguiente, ordenados por cercanía.
  const upcoming = useMemo(() => upcomingRecurring(data.recurring), [data.recurring])

  // Recordatorios de los próximos 14 días que no son de hoy ni mañana
  // (esos ya salen arriba, en "Vence pronto").
  const nextReminders = useMemo(() => {
    const hoy = todayIso()
    const limite = new Date()
    limite.setDate(limite.getDate() + 14)
    const lim = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, '0')}-${String(limite.getDate()).padStart(2, '0')}`
    return (data.reminders ?? [])
      .filter((r) => !r.is_done && r.due_date >= hoy && r.due_date <= lim && !['overdue', 'today', 'tomorrow'].includes(reminderStatus(r)))
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 4)
  }, [data.reminders])

  // Recordatorios que vencen hoy, mañana o ya vencieron (sin hacer).
  const dueReminders = useMemo(
    () =>
      (data.reminders ?? [])
        .filter((r) => !r.is_done && ['overdue', 'today', 'tomorrow'].includes(reminderStatus(r)))
        .sort((a, b) => a.due_date.localeCompare(b.due_date)),
    [data.reminders],
  )

  async function liquidar() {
    if (!mutual || !data.me || !data.household || liquidando) return
    if (!confirm(`¿Confirmas que ${debtorName} le pagó ${formatMoney(mutual.amount, currency)} a ${creditorName}? Se registrará la liquidación.`)) return
    setLiquidando(true)
    setLiquidarError(null)
    // La liquidación es una transferencia entre personas: se registra como
    // money_date (revisión) y como transferencia, que NO cuenta como gasto.
    // El saldo mutuo resta estas liquidaciones (computeMutualBalance), así
    // que tras liquidar la deuda queda en cero y no reaparece al recargar.
    const { error } = await supabase.from('money_dates').insert({
      household_id: data.household.id, date: todayIso(),
      notes: `Liquidación de deuda mutua: ${formatMoney(mutual.amount, currency)}`, settled_amount: mutual.amount,
    })
    setLiquidando(false)
    if (error) { setLiquidarError(`No se pudo registrar la liquidación: ${error.message}`); return }
    onRefresh()
  }

  async function copyInvite() {
    const code = data.household?.invite_code ?? ''
    const link = `${window.location.origin}/onboarding?codigo=${code}`
    setCopyFailed(false)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('sin portapapeles')
      await navigator.clipboard.writeText(`Únete a mi hogar en Finanzas en Pareja. Código: ${code} · Enlace: ${link}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 3000)
    } catch {
      // Sin portapapeles: el código y el enlace se ven en la tarjeta; avisar para copiarlos a mano.
      setCopyFailed(true)
    }
  }

  return (
    <main className="space-y-4 p-4">
      <PibbiHeader
        pose={PAGE_PIBBI_POSES.dashboard}
        title={<>Hola, {data.me?.name ?? 'pareja'}</>}
        subtitle={<>{data.household?.name} · {currency} · {new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</>}
      >
        {/* Ajustes: tema, invitar a la pareja, privacidad, cerrar sesión y borrar cuenta. */}
        <Link
          to="/ajustes"
          title="Ajustes"
          aria-label="Ajustes"
          className="btn-icono h-11 w-11 shrink-0 rounded-full"
        >
          <Icono nombre="ajustes" className="h-5 w-5" />
        </Link>
      </PibbiHeader>

      <section className="tarjeta border border-borde p-5">
        <p className="text-sm text-doradotexto">Patrimonio total</p>
        <p className="nums mt-1 text-[40px] font-black leading-tight text-crema">{formatMoney(patrimonio, currency)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-borde pt-3 text-sm">
          <div>
            <p className="text-humo">Ingresos del mes</p>
            <p className="font-bold text-verde">+{formatMoney(ingresos, currency)}</p>
          </div>
          <div>
            <p className="text-humo">Gastos del mes</p>
            <p className="font-bold text-crema">−{formatMoney(gastos, currency)}</p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3">
        <div className="tarjeta border border-borde p-4">
          <p className="text-sm text-humo">Disponible</p>
          <p className="nums mt-1 text-xl font-bold text-crema">{formatMoney(disponible, currency)}</p>
        </div>
        <div className="tarjeta border border-borde p-4">
          <p className="text-sm text-humo">Por asignar</p>
          <p className="nums mt-1 text-xl font-bold text-crema">{formatMoney(porAsignar, currency)}</p>
        </div>
      </section>

      {data.transactions.length === 0 && (
        <section className="tarjeta flex items-start gap-3 border border-borde p-4">
          <Mascota className="h-16 w-16 shrink-0" />
          <div>
            <p className="font-bold">Aún no hay movimientos</p>
            <p className="text-sm text-humo">Toca el botón + o escríbele a {mascotName} en el Chat: un gasto, la foto de un ticket o una nota de voz.</p>
          </div>
        </section>
      )}

      {/* La deuda mutua solo existe cuando hay pareja en el hogar. */}
      {data.partner && (mutual ? (
        <section className="tarjeta border border-dorado/40 bg-dorado/5 p-4">
          <div className="flex items-center gap-2">
            <Icono nombre="usuarios" className="h-5 w-5 text-doradotexto" />
            <p className="font-bold">Deuda mutua</p>
          </div>
          <p className="mt-1 text-sm">{debtorName} le debe <strong>{formatMoney(mutual.amount, currency)}</strong> a {creditorName}.</p>
          <button onClick={liquidar} disabled={liquidando} className="btn-primario-chico mt-3 w-full">
            {liquidando ? 'Registrando liquidación…' : 'Liquidar ahora'}
          </button>
          {liquidarError && <p role="alert" className="mt-2 text-sm text-rojosuave">{liquidarError}</p>}
        </section>
      ) : (
        <section className="tarjeta border border-verde/40 bg-verde/10 p-4">
          <p className="flex items-center gap-2 font-bold">
            <Icono nombre="check" className="h-5 w-5 text-verde" />
            Están a mano
          </p>
          <p className="text-sm text-humo">No hay deuda mutua pendiente.</p>
        </section>
      ))}

      {dueReminders.length > 0 && (
        <section className="tarjeta border border-borde p-4">
          <p className="mb-2 flex items-center gap-2 font-bold">
            <Icono nombre="avisos" className="h-5 w-5 text-doradotexto" />
            Recordatorios de pago
          </p>
          {dueReminders.map((r) => (
            <div key={r.id} className="mt-2 flex items-center justify-between gap-2 border-t border-borde pt-2 text-sm">
              <span>
                {r.title} · {reminderStatus(r) === 'overdue' ? `vencido (${formatDateEs(r.due_date)})` : reminderStatus(r) === 'today' ? 'hoy' : 'mañana'}
                {r.amount !== null ? ` · ${formatMoney(r.amount, currency)}` : ''}
              </span>
              <Link to="/recordatorios" className="btn-primario-chico shrink-0">Ver</Link>
            </div>
          ))}
        </section>
      )}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Metas</h2>
          {data.goals.length > 0 && (
            <Link to="/plan" className="text-xs font-semibold text-doradotexto hover:underline">Ver todas</Link>
          )}
        </div>
        {data.goals.length === 0 && <p className="text-sm text-humo">Aún no hay metas. Créalas en la pestaña Plan.</p>}
        {data.goals.slice(0, 3).map((g) => {
          const pct = g.target > 0 ? Math.min(100, (g.current / g.target) * 100) : 0
          return (
            <Link key={g.id} to="/plan" className="tarjeta mb-2 block border border-borde p-3 transition hover:border-foco/60">
              <div className="flex justify-between gap-2 text-sm">
                <span className="font-semibold">{g.name}</span>
                <span className="text-right text-xs text-humo">{formatMoney(g.current, currency)} / {formatMoney(g.target, currency)} ({pct.toFixed(0)}%)</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progreso de meta ${g.name}`}
                className="mt-2 h-2 overflow-hidden rounded-full bg-borde"
              >
                <div className="h-full bg-dorado transition-all" style={{ width: `${pct}%` }} />
              </div>
            </Link>
          )
        })}
      </section>

      <section className="tarjeta border border-borde p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">Presupuesto del mes</h2>
          {data.categories.some((c) => c.monthly_limit > 0) && (
            <Link to="/presupuesto" className="text-xs font-semibold text-doradotexto hover:underline">Ver sobres</Link>
          )}
        </div>
        {data.categories.filter((c) => c.monthly_limit > 0).slice(0, 5).map((c) => {
          const spent = spentByCategory.get(c.id) ?? 0
          const pct = Math.min(100, (spent / c.monthly_limit) * 100)
          const excedido = spent >= c.monthly_limit
          return (
            <div key={c.id} className="mb-3 text-sm last:mb-0">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <IconoCategoria nombre={c.name} group={c.group} className="h-4 w-4 shrink-0 text-humo" />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="nums shrink-0 text-xs text-humo">{formatMoney(spent, currency)} / {formatMoney(c.monthly_limit, currency)}</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Gasto en ${c.name}`}
                className="mt-1 h-2 overflow-hidden rounded-full bg-borde"
              >
                <div className={`h-full transition-all ${excedido ? 'bg-rojosuave' : 'bg-dorado'}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </section>

      <section>
        <h2 className="mb-2 font-bold">Próximos vencimientos</h2>
        {upcoming.length === 0 && nextReminders.length === 0 && (
          <p className="text-sm text-humo">Nada por pagar en las próximas dos semanas. Agrega tus pagos en <Link to="/recordatorios" className="font-semibold text-doradotexto">Avisos</Link>.</p>
        )}
        {nextReminders.map((r) => (
          <Link key={r.id} to="/recordatorios" className="tarjeta mb-2 flex items-center justify-between gap-2 border border-borde p-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <Icono nombre="avisos" className="h-4 w-4 shrink-0 text-humo" />
              <span className="truncate">{formatDateEs(r.due_date)} · {r.title}</span>
            </span>
            {r.amount !== null && <strong className="nums shrink-0">{formatMoney(r.amount, currency)}</strong>}
          </Link>
        ))}
        {upcoming.map(({ recurring: r, nextMonth }) => (
          <div key={r.id} className="tarjeta mb-2 flex items-center justify-between gap-2 border border-borde p-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <Icono nombre="repetir" className="h-4 w-4 shrink-0 text-humo" />
              <span className="truncate">Día {r.due_day}{nextMonth ? ' · próx. mes' : ''} · {r.title}</span>
            </span>
            <strong className="nums shrink-0">{formatMoney(r.amount, currency)}</strong>
          </div>
        ))}
      </section>

      {/* Hogar de 1 persona: invitar a la pareja es una opción, no un requisito. */}
      {!data.partner && data.household && (
        <section className="tarjeta border border-borde p-4">
          <p className="flex items-center gap-2 font-bold">
            <Icono nombre="usuarios" className="h-5 w-5 text-doradotexto" />
            Invita a tu pareja (opcional)
          </p>
          <p className="mb-3 text-sm text-humo">Usas la app solo por ahora. Cuando quieras, tu pareja crea su cuenta y se une con este código.</p>
          <div className="mb-3 rounded-[20px] bg-elevado p-3 text-center">
            <p className="nums text-2xl font-extrabold tracking-widest text-crema">{data.household.invite_code}</p>
            <p className="mt-1 break-all text-xs text-humo">{`${window.location.origin}/onboarding?codigo=${data.household.invite_code}`}</p>
          </div>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(textoInvitacion(data.household.invite_code))}`}
            target="_blank"
            rel="noreferrer"
            className="btn-primario flex w-full items-center justify-center gap-2"
          >
            <Icono nombre="compartir" className="h-5 w-5" />
            Mandar por WhatsApp
          </a>
          <button onClick={copyInvite} className="btn-secundario mt-2 w-full">
            {copied ? '¡Copiado!' : 'Copiar código y enlace'}
          </button>
          {copyFailed && <p role="alert" className="mt-2 text-center text-xs text-rojosuave">No se pudo copiar automáticamente: copia el código y el enlace de la tarjeta.</p>}
        </section>
      )}

      <section className="tarjeta border border-borde p-4">
        <PibbiDresser />
      </section>
    </main>
  )
}
