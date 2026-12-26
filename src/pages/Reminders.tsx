import { useEffect, useMemo, useState } from 'react'
import type { AppData } from '../App'
import type { Reminder, ReminderRecurrence } from '../types'
import { deviceTimeZone, formatDateEs, formatMoney, parseAmount, todayIso } from '../lib/format'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_NOTIFICATION_TIME,
  RECURRENCE_LABELS,
  daysUntil,
  isPushSubscribed,
  lastDayOfMonth,
  nextDueDate,
  notificationPermission,
  notificationsSupported,
  pushSupported,
  reminderStatus,
  requestNotificationPermission,
  subscribePush,
  unsubscribePush,
} from '../lib/reminders'
import PibbiReaction, { type ReactionContext } from '../components/PibbiReaction'
import PibbiVivo from '../components/muse/PibbiVivo'
import { Icono3D, icono3DCategoria } from '../components/muse/Icono3D'
import { Confirmar, IconoAlerta, IconoCheck } from '../components/ui'

interface Props { data: AppData; onRefresh: () => void }

function nextRecurringDate(dueDay: number, today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const lastThis = lastDayOfMonth(y, m)
  if (dueDay >= d) return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(dueDay, lastThis)).padStart(2, '0')}`
  const nm = m === 12 ? 1 : m + 1
  const ny = m === 12 ? y + 1 : y
  const lastNext = lastDayOfMonth(ny, nm)
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(dueDay, lastNext)).padStart(2, '0')}`
}

export default function Reminders({ data, onRefresh }: Props) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const [verForm, setVerForm] = useState(false)
  const [porBorrar, setPorBorrar] = useState<Reminder | null>(null)
  const currency = data.household?.currency ?? 'MXN'
  const reminders = data.reminders ?? []
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(todayIso())
  const [dueTime, setDueTime] = useState(DEFAULT_NOTIFICATION_TIME)
  const [recurrence, setRecurrence] = useState<ReminderRecurrence>('once')
  const [categoryId, setCategoryId] = useState('')
  const [note, setNote] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // PIBBI reacciona al crear un aviso y al marcarlo como pagado.
  const [reaction, setReaction] = useState<ReactionContext | null>(null)
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(notificationPermission())
  const [pushOn, setPushOn] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)

  useEffect(() => {
    void isPushSubscribed().then(setPushOn)
  }, [])

  const sorted = useMemo(
    () => [...reminders].sort((a, b) => a.due_date.localeCompare(b.due_date) || (a.due_time ?? '').localeCompare(b.due_time ?? '')),
    [reminders],
  )
  const pending = sorted.filter((r) => !r.is_done)
  const urgent = pending.filter((r) => reminderStatus(r) === 'overdue' || reminderStatus(r) === 'today' || reminderStatus(r) === 'tomorrow')
  const upcoming = pending.filter((r) => reminderStatus(r) === 'upcoming')
  const done = sorted.filter((r) => r.is_done).slice(0, 10)

  function resetForm() {
    setTitle('')
    setAmount('')
    setDueDate(todayIso())
    setDueTime(DEFAULT_NOTIFICATION_TIME)
    setRecurrence('once')
    setCategoryId('')
    setNote('')
    setEditingId(null)
    setError(null)
    setMessage(null)
  }

  function startEdit(r: Reminder) {
    setVerForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setTitle(r.title)
    setAmount(r.amount != null ? String(r.amount) : '')
    setDueDate(r.due_date)
    setDueTime(r.due_time ?? DEFAULT_NOTIFICATION_TIME)
    setRecurrence(r.recurrence)
    setCategoryId(r.category_id ?? '')
    setNote(r.note ?? '')
    setEditingId(r.id)
    setError(null)
    setMessage(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveReminder() {
    if (!data.household || !data.me || busy) return
    if (!title.trim()) { setError('Escribe el título del recordatorio (ej. Renta).'); return }
    if (!dueDate) { setError('Elige la fecha en que vence.'); return }
    const amountNum = amount.trim() ? parseAmount(amount) : null
    if (amount.trim() && (!amountNum || amountNum <= 0)) { setError('El monto debe ser mayor a $0.'); return }
    setBusy(true)
    setError(null)
    setMessage(null)
    const payload = {
      household_id: data.household.id,
      created_by: data.me.id,
      title: title.trim().slice(0, 200),
      amount: amountNum,
      due_date: dueDate,
      due_time: dueTime || null,
      recurrence,
      category_id: categoryId || null,
      note: note.trim() || null,
      timezone: deviceTimeZone(),
    }
    const { error: err } = editingId
      ? await supabase.from('reminders').update(payload).eq('id', editingId)
      : await supabase.from('reminders').insert(payload)
    setBusy(false)
    if (err) { setError(`No se pudo guardar el recordatorio: ${err.message}`); return }
    setMessage(editingId ? 'Aviso cambiado' : 'Listo, les aviso ese día.')
    if (!editingId) setReaction('apuntando')
    resetForm()
    setVerForm(false)
    onRefresh()
  }

  async function markDone(r: Reminder) {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const next = r.recurrence !== 'once' ? nextDueDate(r.due_date, r.recurrence) : null
    const { error: err } = await supabase
      .from('reminders')
      .update(next ? { due_date: next, done_at: new Date().toISOString() } : { is_done: true, done_at: new Date().toISOString() })
      .eq('id', r.id)
    setBusy(false)
    if (err) { setError(`No se pudo marcar como pagado: ${err.message}`); return }
    setMessage(next ? `Pagado. El siguiente quedó para el ${formatDateEs(next)}.` : 'Marcado como pagado')
    setReaction('celebrando')
    onRefresh()
  }

  async function reactivate(r: Reminder) {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('reminders').update({ is_done: false, done_at: null }).eq('id', r.id)
    setBusy(false)
    if (err) { setError(`No se pudo reactivar: ${err.message}`); return }
    setMessage('Recordatorio reactivado')
    onRefresh()
  }

  async function deleteReminder(r: Reminder) {
    if (busy) return
    setPorBorrar(null)
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('reminders').delete().eq('id', r.id)
    setBusy(false)
    if (err) { setError(`No se pudo eliminar: ${err.message}`); return }
    setMessage(`Recordatorio “${r.title}” eliminado.`)
    onRefresh()
  }

  async function createFromRecurring(recurringId: string) {
    const rec = data.recurring.find((x) => x.id === recurringId)
    if (!rec || !data.household || !data.me || busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error } = await supabase.from('reminders').insert({
      household_id: data.household.id,
      created_by: data.me.id,
      title: rec.title,
      amount: rec.amount,
      due_date: nextRecurringDate(rec.due_day, todayIso()),
      due_time: DEFAULT_NOTIFICATION_TIME,
      recurrence: 'monthly',
      category_id: rec.category_id,
      recurring_id: rec.id,
      timezone: deviceTimeZone(),
    })
    setBusy(false)
    if (error) { setMessage(error.message); return }
    setMessage(`Recordatorio mensual de “${rec.title}” creado`)
    onRefresh()
  }

  async function enableNotifications() {
    const p = await requestNotificationPermission()
    setPerm(p)
    if (p !== 'granted') { setMessage('Activa el permiso de notificaciones para este sitio en los ajustes del navegador.'); return }
    if (!data.household || !data.me) return
    setPushBusy(true)
    const res = await subscribePush(supabase, data.household.id, data.me.id)
    setPushBusy(false)
    if (!res.ok) {
      // Sin push, las notificaciones locales (app abierta) ya funcionan con el permiso.
      setMessage(`Notificación local activada. Push en este celular: ${res.error}`)
      return
    }
    setPushOn(true)
    setMessage('Notificaciones activadas en este celular. También te avisaré aunque la app esté cerrada.')
  }

  async function disablePush() {
    if (!data.me) return
    setPushBusy(true)
    await unsubscribePush(supabase, data.me.id)
    setPushBusy(false)
    setPushOn(false)
    setMessage('Push desactivado en este celular. Las notificaciones locales (app abierta) siguen con el permiso de notificaciones.')
  }

  function card(r: Reminder) {
    const d = daysUntil(r.due_date)
    const status = reminderStatus(r)
    const cuando =
      status === 'overdue' ? `Se pasó hace ${-d} día${-d === 1 ? '' : 's'}` :
      status === 'today' ? 'Hoy' :
      status === 'tomorrow' ? 'Mañana' :
      `${formatDateEs(r.due_date)} · en ${d} días`
    const cat = data.categories.find((c) => c.id === r.category_id)
    const icono = icono3DCategoria(cat?.name ?? r.title, cat?.group)
    const abiertoEste = abierto === r.id
    return (
      <div key={r.id} className="renglon flex-col items-stretch gap-0 p-0">
        <button onClick={() => setAbierto((v) => (v === r.id ? null : r.id))} aria-expanded={abiertoEste} className="flex w-full items-center gap-3 px-4 py-3 text-left">
          <Icono3D nombre={icono === 'receipt' ? 'bell' : icono} className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-crema">{r.title}</p>
            <p className={`text-[13px] ${status === 'overdue' ? 'text-rojosuave' : 'text-humo'}`}>
              {cuando}{r.due_time ? ` · ${r.due_time} h` : ''}{r.recurrence !== 'once' ? ` · ${RECURRENCE_LABELS[r.recurrence].toLowerCase()}` : ''}
            </p>
          </div>
          {r.amount != null && <p className="nums shrink-0 text-[15px] font-semibold text-crema">{formatMoney(r.amount, currency)}</p>}
        </button>
        {abiertoEste && !r.is_done && (
          <div className="px-4 pb-3">
            {r.note && <p className="mb-2 text-[13px] text-humo">{r.note}</p>}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => startEdit(r)} className="btn-secundario h-10 text-[14px]">Cambiar</button>
              <button onClick={() => void markDone(r)} disabled={busy} className="btn-primario h-10 text-[14px]">Ya lo pagué</button>
            </div>
            <button onClick={() => setPorBorrar(r)} className="mt-2 text-[13px] font-medium text-humo hover:text-rojosuave">Borrar aviso</button>
          </div>
        )}
      </div>
    )
  }

  const estadoAvisos = perm === 'granted' ? (pushOn || !pushSupported() ? 'Te aviso aunque la app esté cerrada' : 'Te aviso con la app abierta') : perm === 'denied' ? 'Están bloqueados en el navegador' : perm === 'unsupported' ? 'Este navegador no los permite' : 'Todavía no están activados'

  return (
    <main className="px-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="titulo-pantalla">Avisos de pago</h1>
        {!verForm && <button onClick={() => { resetForm(); setVerForm(true) }} className="btn-primario-chico">Agregar</button>}
      </div>
      <p className="mt-1 px-1 text-[15px] text-humo">Lo que toca pagar, para los dos. También puedes decirle a PIBBI “recuérdame pagar la renta el 1ro”.</p>

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave"><IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>
      )}
      {message && (
        <div role="status" className="mt-3 flex items-start gap-2 rounded-[16px] bg-verde/10 p-3 text-sm text-verde"><IconoCheck className="mt-0.5 h-4 w-4 shrink-0" />{message}</div>
      )}
      {reaction && <PibbiReaction contexto={reaction} />}

      {verForm && (
        <section className="tarjeta mt-4 p-4">
          <p className="text-[15px] font-semibold text-crema">{editingId ? 'Cambiar aviso' : 'Nuevo aviso'}</p>
          <input value={title} onChange={(e) => { setTitle(e.target.value); setError(null) }} placeholder="¿Qué hay que pagar? Ej. Renta" aria-label="Qué hay que pagar" className="campo mt-3" />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <input value={amount} onChange={(e) => { setAmount(e.target.value); setError(null) }} inputMode="decimal" placeholder="¿Cuánto? (opcional)" aria-label="Monto" className="campo min-w-0" />
            <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setError(null) }} aria-label="Categoría" className="campo min-w-0">
              <option value="">Sin categoría</option>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block min-w-0"><span className="mb-1 block px-1 text-[12px] text-humo">¿Qué día?</span>
              <input id="reminder-due-date" type="date" value={dueDate} onChange={(e) => { setDueDate(e.target.value); setError(null) }} className="campo" /></label>
            <label className="block min-w-0"><span className="mb-1 block px-1 text-[12px] text-humo">¿A qué hora aviso?</span>
              <input id="reminder-due-time" type="time" value={dueTime} onChange={(e) => { setDueTime(e.target.value); setError(null) }} className="campo" /></label>
          </div>
          <label className="mt-2 block"><span className="mb-1 block px-1 text-[12px] text-humo">¿Se repite?</span>
            <select id="reminder-recurrence" value={recurrence} onChange={(e) => { setRecurrence(e.target.value as ReminderRecurrence) }} className="campo">
              {(Object.keys(RECURRENCE_LABELS) as ReminderRecurrence[]).map((k) => <option key={k} value={k}>{RECURRENCE_LABELS[k]}</option>)}
            </select></label>
          <input value={note} onChange={(e) => { setNote(e.target.value); setError(null) }} placeholder="Nota (opcional)" aria-label="Nota" className="campo mt-2" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => { resetForm(); setVerForm(false) }} className="btn-secundario h-11 text-[14px]">Cancelar</button>
            <button onClick={() => void saveReminder()} disabled={busy} className="btn-primario h-11 text-[14px]">{busy ? 'Guardando…' : editingId ? 'Guardar' : 'Crear aviso'}</button>
          </div>
        </section>
      )}

      {urgent.length > 0 && (<><p className="etiqueta-grupo">Ya toca</p><div className="grupo">{urgent.map(card)}</div></>)}
      {upcoming.length > 0 && (<><p className="etiqueta-grupo">Lo que viene</p><div className="grupo">{upcoming.map(card)}</div></>)}
      {urgent.length === 0 && upcoming.length === 0 && !verForm && (
        <div className="mt-8 flex flex-col items-center text-center">
          <PibbiVivo className="h-24" />
          <p className="mt-3 text-[17px] font-semibold text-crema">Nada por pagar</p>
          <p className="mt-1 max-w-[30ch] text-[14px] text-humo">Agrega la renta, la luz o el internet y PIBBI les avisa a los dos.</p>
        </div>
      )}

      <p className="etiqueta-grupo">Avisos en este celular</p>
      <div className="grupo">
        <div className="renglon">
          <Icono3D nombre="bell" className="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-crema">Notificaciones</p>
            <p className="text-[13px] text-humo">{estadoAvisos}</p>
          </div>
          {notificationsSupported() && perm !== 'granted' && perm !== 'denied' && (
            <button onClick={() => void enableNotifications()} disabled={pushBusy} className="btn-primario-chico">Activar</button>
          )}
          {perm === 'granted' && pushSupported() && !pushOn && (
            <button onClick={() => void enableNotifications()} disabled={pushBusy} className="btn-primario-chico">{pushBusy ? 'Activando…' : 'También cerrada'}</button>
          )}
          {pushOn && (
            <button onClick={() => void disablePush()} disabled={pushBusy} className="text-[14px] font-semibold text-humo">Apagar</button>
          )}
        </div>
      </div>

      {data.recurring.length > 0 && (
        <>
          <p className="etiqueta-grupo">Sus pagos fijos</p>
          <div className="grupo">
            {data.recurring.map((rec) => {
              const has = reminders.some((r) => r.recurring_id === rec.id && !r.is_done)
              return (
                <div key={rec.id} className="renglon">
                  <Icono3D nombre="spiral-calendar" className="h-9 w-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-crema">{rec.title}</p>
                    <p className="text-[13px] text-humo">Día {rec.due_day} · {formatMoney(rec.amount, currency)}</p>
                  </div>
                  {has
                    ? <span className="text-[13px] font-semibold text-verde">Ya tiene aviso</span>
                    : <button onClick={() => void createFromRecurring(rec.id)} className="text-[14px] font-semibold text-doradotexto">Avisar cada mes</button>}
                </div>
              )
            })}
          </div>
        </>
      )}

      {done.length > 0 && (
        <>
          <p className="etiqueta-grupo">Ya pagados</p>
          <div className="grupo">
            {done.map((r) => (
              <div key={r.id} className="renglon">
                <Icono3D nombre="party-popper" className="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-crema">{r.title}</p>
                  <p className="text-[13px] text-humo">{formatDateEs(r.due_date)}{r.amount !== null ? ` · ${formatMoney(r.amount, currency)}` : ''}</p>
                </div>
                <button onClick={() => void reactivate(r)} className="text-[14px] font-semibold text-doradotexto">Volver a activar</button>
              </div>
            ))}
          </div>
        </>
      )}

      <Confirmar
        abierto={porBorrar !== null}
        titulo="¿Borrar este aviso?"
        mensaje={porBorrar ? `“${porBorrar.title}” deja de avisarles a los dos.` : ''}
        textoConfirmar="Borrar"
        peligro
        onConfirmar={() => porBorrar && void deleteReminder(porBorrar)}
        onCancelar={() => setPorBorrar(null)}
      />
    </main>
  )
}
