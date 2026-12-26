import { useMemo, useState } from 'react'
import type { AppData } from '../App'
import { formatMoney, parseAmount, todayIso } from '../lib/format'
import { defPlan, esCortesia, puedeCrearMeta } from '../lib/planes'
import { supabase } from '../lib/supabase'
import GoalCard from '../components/GoalCard'
import Paywall from '../components/Paywall'
import PibbiVivo from '../components/muse/PibbiVivo'
import { Icono3D } from '../components/muse/Icono3D'
import PibbiReaction, { type ReactionContext } from '../components/PibbiReaction'
import type { Account, Goal } from '../types'
import { Confirmar, IconoAlerta, IconoCheck } from '../components/ui'

interface Props { data: AppData; onRefresh: () => void }

export default function Plan({ data, onRefresh }: Props) {
  const currency = data.household?.currency ?? 'MXN'
  const [seccion, setSeccion] = useState<'metas' | 'cuentas' | 'revision'>('metas')
  const [goalName, setGoalName] = useState('')
  const [goalTarget, setGoalTarget] = useState('')
  const [goalDate, setGoalDate] = useState('')
  const [moneyNotes, setMoneyNotes] = useState('')
  const [editingAccount, setEditingAccount] = useState<Account | null>(null)
  const [accountBalance, setAccountBalance] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  // Motivo del paywall (null = cerrado).
  const [paywall, setPaywall] = useState<string | null>(null)
  // PIBBI reacciona al crear una meta, aportar y guardar la revisión.
  const [reaction, setReaction] = useState<ReactionContext | null>(null)
  const [metaAEliminar, setMetaAEliminar] = useState<Goal | null>(null)

  const patrimonio = useMemo(() => data.accounts.reduce((acc, a) => acc + (a.type === 'deuda' || a.type === 'tarjeta' ? -a.balance : a.balance), 0), [data.accounts])

  async function createGoal() {
    if (!data.household || !goalName.trim() || !goalTarget.trim() || busy) return
    const target = parseAmount(goalTarget)
    if (!target || target <= 0) {
      setError('El monto objetivo debe ser mayor a $0.');
      return
    }
    // En Free el límite es 1 meta: la 2.ª abre el paywall de Plus en vez
    // de crearla. Aportar a una meta que ya existe no está limitado.
    if (!puedeCrearMeta(data.plan, data.goals.length)) {
      const def = defPlan(data.plan)
      setPaywall(`El plan ${def.nombre} permite ${def.metasMax} meta y ya tienes ${data.goals.length}. Con Plus las metas son ilimitadas.`)
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('goals').insert({
      household_id: data.household.id,
      name: goalName.trim(),
      target,
      current: 0,
      due_date: goalDate || null,
    })
    setBusy(false)
    if (err) {
      setError(`No se pudo crear la meta: ${err.message}`);
      return
    }
    setGoalName(''); setGoalTarget(''); setGoalDate(''); setMessage('Meta creada')
    setReaction('ahorrando')
    onRefresh()
  }

  async function contribute(goal: Goal, amount: number) {
    if (!data.me || busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err1 } = await supabase.from('goal_contributions').insert({
      goal_id: goal.id,
      user_id: data.me.id,
      amount,
      date: todayIso()
    })
    if (err1) {
      setBusy(false); setError(`Error al registrar aportación: ${err1.message}`); return
    }
    const { error: err2 } = await supabase.from('goals').update({ current: goal.current + amount }).eq('id', goal.id)
    setBusy(false)
    if (err2) {
      setError(`Error al actualizar meta: ${err2.message}`); return
    }
    setMessage(`Aportaste ${formatMoney(amount, currency)} a “${goal.name}”.`)
    setReaction(goal.current + amount >= goal.target ? 'celebrando' : 'progreso')
    onRefresh()
  }

  async function deleteGoal(goal: Goal) {
    if (busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('goals').delete().eq('id', goal.id)
    setBusy(false)
    if (err) {
      setError(`No se pudo eliminar la meta: ${err.message}`); return
    }
    setMessage(`Meta “${goal.name}” eliminada.`)
    onRefresh()
  }

  async function updateAccountBalance() {
    if (!editingAccount || busy) return
    const balance = parseAmount(accountBalance)
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('accounts').update({ balance }).eq('id', editingAccount.id)
    setBusy(false)
    if (err) {
      setError(`No se pudo actualizar el saldo: ${err.message}`); return
    }
    setMessage(`Saldo de “${editingAccount.name}” actualizado a ${formatMoney(balance, currency)}.`)
    setEditingAccount(null)
    setAccountBalance('')
    onRefresh()
  }

  async function saveMoneyDate() {
    if (!data.household || busy) return
    setBusy(true)
    setError(null)
    setMessage(null)
    const { error: err } = await supabase.from('money_dates').insert({
      household_id: data.household.id,
      date: todayIso(),
      notes: moneyNotes || null,
      settled_amount: 0,
    })
    setBusy(false)
    if (err) {
      setError(`No se pudo guardar la revisión: ${err.message}`); return
    }
    setMoneyNotes(''); setMessage(data.partner ? 'Money date guardado. Recuerden exportar su CSV de respaldo en Movimientos.' : 'Revisión guardada. Recuerda exportar tu CSV de respaldo en Movimientos.')
    setReaction('pensando')
    onRefresh()
  }

  const tipoCuenta: Record<string, string> = { banco: 'Banco', efectivo: 'Efectivo', tarjeta: 'Tarjeta de crédito', deuda: 'Deuda' }
  return (
    <main className="px-4">
      <h1 className="titulo-pantalla">Metas</h1>
      <p className="mt-1 px-1 text-[15px] text-humo">{data.partner ? 'Lo que están juntando juntos' : 'Lo que estás juntando'}</p>

      <div role="tablist" aria-label="Secciones" className="segmentado mt-4">
        {([['metas', 'Metas'], ['cuentas', 'Cuentas'], ['revision', data.partner ? 'Su cita' : 'Revisión']] as const).map(([clave, etiqueta]) => (
          <button key={clave} type="button" role="tab" aria-selected={seccion === clave} onClick={() => setSeccion(clave)} className={seccion === clave ? 'segmento-activo' : 'segmento'}>
            {etiqueta}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" />{error}
        </div>
      )}
      {message && (
        <div role="status" className="mt-3 flex items-start gap-2 rounded-[16px] bg-verde/10 p-3 text-sm text-verde">
          <IconoCheck className="mt-0.5 h-4 w-4 shrink-0" />{message}
        </div>
      )}
      {reaction && <PibbiReaction contexto={reaction} />}

      {seccion === 'metas' && (
        <section className="mt-4 space-y-3">
          {data.goals.map((g) => (
            <GoalCard key={g.id} goal={g} currency={currency} onContribute={contribute} onDelete={(goal) => setMetaAEliminar(goal)} />
          ))}
          {data.goals.length === 0 && (
            <div className="flex flex-col items-center py-4 text-center">
              <PibbiVivo className="h-24" />
              <p className="mt-3 text-[17px] font-semibold text-crema">¿Para qué quieren juntar?</p>
              <p className="mt-1 max-w-[30ch] text-[14px] text-humo">Un viaje, un fondo para emergencias, algo para la casa. Pónganle nombre y monto.</p>
            </div>
          )}
          <div className="tarjeta p-4">
            <p className="text-[15px] font-semibold text-crema">Nueva meta</p>
            <input value={goalName} onChange={(e) => setGoalName(e.target.value)} placeholder="Nombre, ej. Viaje a Cancún" aria-label="Nombre de la meta" className="campo mt-3" />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} inputMode="decimal" placeholder="¿Cuánto?" aria-label="Monto de la meta" className="campo min-w-0" />
              <input value={goalDate} onChange={(e) => setGoalDate(e.target.value)} type="date" aria-label="Para cuándo" className="campo min-w-0" />
            </div>
            <button onClick={createGoal} disabled={busy} className="btn-primario mt-3 w-full">{busy ? 'Creando…' : 'Crear meta'}</button>
          </div>
        </section>
      )}

      {seccion === 'cuentas' && (
        <section className="mt-4">
          <div className="tarjeta p-4">
            <p className="text-[13px] text-humo">Lo que tienen (cuentas menos deudas)</p>
            <p className="nums mt-1 text-[28px] font-bold tracking-tight text-crema">{formatMoney(patrimonio, currency)}</p>
          </div>
          {editingAccount && (
            <div className="tarjeta mt-3 p-4">
              <p className="text-[15px] font-semibold text-crema">¿Cuánto hay hoy en {editingAccount.name}?</p>
              <input value={accountBalance} onChange={(e) => setAccountBalance(e.target.value)} inputMode="decimal" placeholder="Saldo de hoy" aria-label="Saldo de hoy" className="campo my-3" autoFocus />
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setEditingAccount(null)} className="btn-secundario h-10 text-[14px]">Cancelar</button>
                <button onClick={updateAccountBalance} disabled={busy} className="btn-primario h-10 text-[14px]">{busy ? 'Guardando…' : 'Guardar'}</button>
              </div>
            </div>
          )}
          <p className="etiqueta-grupo">Sus cuentas</p>
          <div className="grupo">
            {data.accounts.map((a) => {
              const debe = a.type === 'deuda' || a.type === 'tarjeta'
              return (
                <button key={a.id} onClick={() => { setEditingAccount(a); setAccountBalance(String(a.balance)); setError(null); setMessage(null) }} className="renglon w-full text-left" aria-label={`Cambiar el saldo de ${a.name}`}>
                  <Icono3D nombre={debe ? 'credit-card' : a.type === 'efectivo' ? 'dollar-banknote' : 'bank'} className="h-9 w-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-crema">{a.name}</p>
                    <p className="text-[13px] text-humo">{tipoCuenta[a.type] ?? a.type} · {a.visibility === 'privada' ? 'solo la ves tú' : a.visibility === 'solo_saldo' ? 'tu pareja ve el saldo' : 'compartida'}</p>
                  </div>
                  <p className={`nums text-[15px] font-semibold ${debe ? 'text-rojosuave' : 'text-crema'}`}>{formatMoney(a.balance, currency)}</p>
                </button>
              )
            })}
          </div>
          <p className="mt-2 px-1 text-[12px] text-humo">Toca una cuenta para poner su saldo de hoy.</p>
        </section>
      )}

      {seccion === 'revision' && (
        <section className="tarjeta mt-4 p-4">
          <div className="flex items-center gap-3">
            <PibbiVivo className="h-14" sinSombra />
            <div>
              <p className="text-[17px] font-semibold text-crema">{data.partner ? 'Su cita del mes' : 'Tu revisión del mes'}</p>
              <p className="text-[14px] text-humo">10 minutos para ver cómo les fue y qué acuerdan.</p>
            </div>
          </div>
          <textarea value={moneyNotes} onChange={(e) => setMoneyNotes(e.target.value)} placeholder="¿Qué acordaron hoy?" aria-label="Notas y acuerdos" rows={4} className="campo mt-3" />
          <button onClick={saveMoneyDate} disabled={busy} className="btn-primario mt-3 w-full">{busy ? 'Guardando…' : 'Guardar acuerdos'}</button>
        </section>
      )}

      {paywall && <Paywall motivo={paywall} cortesia={esCortesia(data.plan)} onClose={() => setPaywall(null)} />}

      {/* Confirmación dentro de la app (no el diálogo del navegador). */}
      <Confirmar
        abierto={metaAEliminar !== null}
        titulo="¿Eliminar esta meta?"
        mensaje={metaAEliminar ? `Se borrará la meta “${metaAEliminar.name}” y sus aportaciones.` : ''}
        textoConfirmar="Eliminar"
        peligro
        onCancelar={() => setMetaAEliminar(null)}
        onConfirmar={() => { const g = metaAEliminar; setMetaAEliminar(null); if (g) void deleteGoal(g) }}
      />
    </main>
  )
}
