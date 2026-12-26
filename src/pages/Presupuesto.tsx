import { useMemo, useState } from 'react'
import type { AppData } from '../App'
import { formatMoney, monthKey, parseAmount } from '../lib/format'
import { monthTotals } from '../lib/split'
import { defPlan, esCortesia, puedeCrearSobre } from '../lib/planes'
import { supabase } from '../lib/supabase'
import EnvelopeCard from '../components/EnvelopeCard'
import Paywall from '../components/Paywall'
import PibbiVivo from '../components/muse/PibbiVivo'
import { Icono3D, Icono3DCategoria } from '../components/muse/Icono3D'
import { IconoAlerta } from '../components/ui'
import type { Category } from '../types'

interface Props { data: AppData; onRefresh: () => void }

export default function Presupuesto({ data, onRefresh }: Props) {
  const currency = data.household?.currency ?? 'MXN'
  const month = monthKey()
  const [transferFrom, setTransferFrom] = useState<Category | null>(null)
  const [transferTo, setTransferTo] = useState('')
  const [transferAmount, setTransferAmount] = useState('')
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [newLimit, setNewLimit] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Motivo del paywall (null = cerrado).
  const [paywall, setPaywall] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [verOtras, setVerOtras] = useState(false)

  const { ingresos } = useMemo(() => monthTotals(data.transactions, month), [data.transactions, month])
  const spentByCategory = useMemo(() => {
    const m = new Map<string, number>()
    for (const tx of data.transactions) {
      if (tx.type === 'gasto' && tx.date.startsWith(month) && tx.category_id) {
        m.set(tx.category_id, (m.get(tx.category_id) ?? 0) + tx.amount)
      }
    }
    return m
  }, [data.transactions, month])

  const budgeted = data.categories.filter((c) => c.monthly_limit > 0)
  const unbudgeted = data.categories.filter((c) => c.monthly_limit === 0 && c.group !== 'Ingresos')
  const totalBudget = budgeted.reduce((s, c) => s + c.monthly_limit, 0)
  const totalSpent = budgeted.reduce((s, c) => s + (spentByCategory.get(c.id) ?? 0), 0)
  // Sobres que se pasaron de su límite este mes: PIBBI se preocupa, sin
  // juzgar (propuesta "Emerald Finance": gasto excesivo = expresión
  // preocupada, nunca un regaño).
  const pasados = budgeted.filter((c) => (spentByCategory.get(c.id) ?? 0) > c.monthly_limit)
  // Por asignar = ingresos del mes − lo ya presupuestado. Rollover: lo no gastado
  // de un sobre con rollover se suma a su límite del mes siguiente (aquí se
  // muestra como saldo acumulado; la migración guarda rollover por categoría).
  const porAsignar = Math.max(0, ingresos - totalBudget)
  const recurringTotal = data.recurring.reduce((s, r) => s + r.amount, 0)
  const disponibleReal = Math.max(0, porAsignar - recurringTotal)

  async function doTransfer() {
    if (!transferFrom || !transferTo || !transferAmount || busy) return
    const amount = parseAmount(transferAmount)
    if (!amount || amount <= 0) { setError('Escribe un monto válido mayor a $0.'); return }
    if (amount > transferFrom.monthly_limit) { setError(`El sobre solo tiene ${formatMoney(transferFrom.monthly_limit, currency)} para traspasar.`); return }
    const to = data.categories.find((c) => c.id === transferTo)
    if (!to) return
    setBusy(true)
    setError(null)
    // Traspaso entre sobres = mover límite, no un gasto.
    const { error: e1 } = await supabase.from('categories').update({ monthly_limit: transferFrom.monthly_limit - amount }).eq('id', transferFrom.id)
    if (e1) {
      setBusy(false)
      setError(`No se pudo descontar del sobre de origen: ${e1.message}`)
      return
    }
    const { error: e2 } = await supabase.from('categories').update({ monthly_limit: to.monthly_limit + amount }).eq('id', to.id)
    if (e2) {
      // Revertir descuento de origen si falló la acreditación
      await supabase.from('categories').update({ monthly_limit: transferFrom.monthly_limit }).eq('id', transferFrom.id)
      setBusy(false)
      setError(`No se pudo acreditar al sobre de destino: ${e2.message}`)
      return
    }
    setBusy(false)
    setTransferFrom(null); setTransferAmount(''); setTransferTo(''); setError(null)
    onRefresh()
  }

  async function saveCategoryLimit() {
    if (!editingCategory || busy) return
    const limit = parseAmount(newLimit)
    if (limit < 0) { setError('El límite debe ser mayor o igual a $0.'); return }
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.from('categories').update({ monthly_limit: limit }).eq('id', editingCategory.id)
    setBusy(false)
    if (err) { setError(`No se pudo actualizar el límite: ${err.message}`); return }
    setEditingCategory(null)
    setNewLimit('')
    onRefresh()
  }

  function startEditLimit(c: Category) {
    setEditingCategory(c)
    setNewLimit(String(c.monthly_limit || ''))
    setError(null)
  }

  /**
   * Crear un sobre = asignar presupuesto a una categoría sin presupuesto.
   * En Free el límite es 3 sobres: el 4.º abre el paywall de Plus en vez
   * del editor. Editar el límite de un sobre que ya existe no está limitado.
   */
  function intentarAsignarSobre(c: Category) {
    const def = defPlan(data.plan)
    if (!puedeCrearSobre(data.plan, budgeted.length)) {
      setPaywall(`El plan ${def.nombre} permite ${def.sobresMax} sobres y ya tienes ${budgeted.length}. Con Plus los sobres son ilimitados.`)
      return
    }
    startEditLimit(c)
  }

  const cercaDelLimite = budgeted.filter((c) => c.monthly_limit > 0 && (spentByCategory.get(c.id) ?? 0) / c.monthly_limit >= 0.8)
  const vanBien = budgeted.filter((c) => !cercaDelLimite.includes(c))
  const fila = (c: Category) => (
    <EnvelopeCard
      key={c.id}
      category={c}
      spent={spentByCategory.get(c.id) ?? 0}
      currency={currency}
      abierto={abierto === c.id}
      onTocar={() => setAbierto((v) => (v === c.id ? null : c.id))}
      onTransfer={(cat) => { setTransferFrom(cat); setEditingCategory(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
      onEditLimit={(cat) => { startEditLimit(cat); setTransferFrom(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
    />
  )

  return (
    <main className="px-4">
      <h1 className="titulo-pantalla">Sobres</h1>
      <p className="mt-1 px-1 text-[15px] text-humo">Cuánto le toca a cada cosa este mes</p>

      <section className="tarjeta mt-4 flex items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-humo">Sin repartir</p>
          <p className="nums text-[26px] font-bold leading-tight tracking-tight text-crema">{formatMoney(porAsignar, currency)}</p>
          <p className="text-[12px] text-humo">Entró {formatMoney(ingresos, currency)} · repartido {formatMoney(totalBudget, currency)}</p>
        </div>
        {unbudgeted.length > 0 && (
          <button onClick={() => setVerOtras(true)} className="btn-primario-chico">Repartir</button>
        )}
      </section>

      {recurringTotal > 0 && (
        <p className="mt-3 px-1 text-[13px] text-humo">
          Sus pagos fijos del mes suman {formatMoney(recurringTotal, currency)}; después de esos les quedan {formatMoney(disponibleReal, currency)} libres.
        </p>
      )}

      {pasados.length > 0 && (
        <div className="tarjeta mt-3 flex items-center gap-3 p-3">
          <PibbiVivo className="h-12" sinSombra />
          <p className="text-[14px] text-crema">Te pasaste un poco en {pasados.map((c) => c.name).join(', ')}, sin drama, lo ajustamos el próximo mes.</p>
        </div>
      )}

      {error && (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-[16px] bg-rojosuave/10 p-3 text-sm text-rojosuave">
          <IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" />{error}
        </div>
      )}

      {editingCategory && (
        <div className="tarjeta mt-3 p-4">
          <div className="flex items-center gap-3">
            <Icono3DCategoria nombre={editingCategory.name} group={editingCategory.group} className="h-9 w-9" />
            <div>
              <p className="text-[15px] font-semibold text-crema">{editingCategory.name}</p>
              <p className="text-[13px] text-humo">¿Cuánto le toca cada mes?</p>
            </div>
          </div>
          <input value={newLimit} onChange={(e) => setNewLimit(e.target.value)} inputMode="decimal" placeholder="Ej. 3500" aria-label="Monto del mes" className="campo my-3" autoFocus />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setEditingCategory(null); setError(null) }} className="btn-secundario h-10 text-[14px]">Cancelar</button>
            <button onClick={saveCategoryLimit} disabled={busy} className="btn-primario h-10 text-[14px]">{busy ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      )}

      {transferFrom && (
        <div className="tarjeta mt-3 p-4">
          <p className="text-[15px] font-semibold text-crema">Pasar dinero de {transferFrom.name}</p>
          <select value={transferTo} onChange={(e) => setTransferTo(e.target.value)} aria-label="Hacia qué sobre" className="campo mt-3">
            <option value="">¿A qué sobre?</option>
            {budgeted.filter((c) => c.id !== transferFrom.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} inputMode="decimal" placeholder="¿Cuánto?" aria-label="Monto" className="campo my-3" />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setTransferFrom(null); setError(null) }} className="btn-secundario h-10 text-[14px]">Cancelar</button>
            <button onClick={doTransfer} disabled={busy} className="btn-primario h-10 text-[14px]">{busy ? 'Pasando…' : 'Pasar'}</button>
          </div>
        </div>
      )}

      {cercaDelLimite.length > 0 && (<><p className="etiqueta-grupo">Cerca del límite</p><div className="grupo">{cercaDelLimite.map(fila)}</div></>)}
      {vanBien.length > 0 && (<><p className="etiqueta-grupo">Van bien</p><div className="grupo">{vanBien.map(fila)}</div></>)}

      {budgeted.length === 0 && (
        <div className="mt-8 flex flex-col items-center text-center">
          <PibbiVivo className="h-28" />
          <p className="mt-4 text-[17px] font-semibold text-crema">Aún no tienen sobres</p>
          <p className="mt-1 max-w-[32ch] text-[14px] text-humo">Un sobre es lo que le toca a cada cosa del mes, como el súper o la gasolina. Escojan uno abajo.</p>
        </div>
      )}

      {unbudgeted.length > 0 && (
        <>
          <button onClick={() => setVerOtras((v) => !v)} className="etiqueta-grupo flex w-full items-center justify-between" aria-expanded={verOtras || budgeted.length === 0}>
            <span>Cosas sin sobre ({unbudgeted.length})</span>
            <span className="text-doradotexto">{verOtras || budgeted.length === 0 ? 'Ocultar' : 'Ver'}</span>
          </button>
          {(verOtras || budgeted.length === 0) && (
            <div className="grupo">
              {unbudgeted.map((c) => (
                <div key={c.id} className="renglon">
                  <Icono3DCategoria nombre={c.name} group={c.group} className="h-9 w-9" />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-crema">{c.name}</span>
                  <button onClick={() => intentarAsignarSobre(c)} className="text-[14px] font-semibold text-doradotexto">Darle sobre</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {data.recurring.length > 0 && (
        <>
          <p className="etiqueta-grupo">Pagos fijos y suscripciones</p>
          <div className="grupo">
            {data.recurring.map((r) => (
              <div key={r.id} className="renglon">
                <Icono3D nombre="spiral-calendar" className="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-crema">{r.title}</p>
                  <p className="text-[13px] text-humo">Cada mes, el día {r.due_day}</p>
                </div>
                <p className="nums text-[15px] font-semibold text-crema">{formatMoney(r.amount, currency)}</p>
              </div>
            ))}
          </div>
        </>
      )}
      {budgeted.length > 0 && <p className="mt-4 px-1 text-[12px] text-humo">Este mes llevan {formatMoney(totalSpent, currency)} de {formatMoney(totalBudget, currency)} en sus sobres.</p>}

      {paywall && <Paywall motivo={paywall} cortesia={esCortesia(data.plan)} onClose={() => setPaywall(null)} />}
    </main>
  )
}
