import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { AppData } from '../App'
import { formatMoney, todayIso } from '../lib/format'
import { defPlan, esCortesia, esMovimientoAntiguo, puedeExportarCsv } from '../lib/planes'
import { supabase } from '../lib/supabase'
import CsvImport from '../components/CsvImport'
import Paywall from '../components/Paywall'
import { Icono3D, icono3DCategoria } from '../components/muse/Icono3D'
import { Alerta, Confirmar, Icono } from '../components/ui'
import type { Category, Transaction } from '../types'

interface Props { data: AppData; onRefresh: () => void; onAgregar?: () => void }

/** "Hoy", "Ayer" o "martes 23" para agrupar la lista por día. */
function etiquetaDia(iso: string, hoy: string): string {
  if (iso === hoy) return 'Hoy'
  const d = new Date(`${iso}T12:00:00`)
  const h = new Date(`${hoy}T12:00:00`)
  const dias = Math.round((h.getTime() - d.getTime()) / 86400000)
  if (dias === 1) return 'Ayer'
  const texto = d.toLocaleDateString('es-MX', dias < 7 && dias > 0 ? { weekday: 'long', day: 'numeric' } : { day: 'numeric', month: 'long', year: d.getFullYear() === h.getFullYear() ? undefined : 'numeric' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export default function Movimientos({ data, onRefresh, onAgregar }: Props) {
  const [porBorrar, setPorBorrar] = useState<Transaction | null>(null)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [verFiltros, setVerFiltros] = useState(false)
  const [search, setSearch] = useState('')
  const [filterPerson, setFilterPerson] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterAccount, setFilterAccount] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [txError, setTxError] = useState<string | null>(null)
  // Motivo del paywall (null = cerrado).
  const [paywall, setPaywall] = useState<string | null>(null)

  const currency = data.household?.currency ?? 'MXN'
  const categoryById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories])
  const accountById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts])
  const userById = useMemo(() => {
    const m = new Map<string, string>()
    if (data.me) m.set(data.me.id, data.me.name)
    if (data.partner) m.set(data.partner.id, data.partner.name)
    return m
  }, [data.me, data.partner])

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase()
    return data.transactions.filter((tx) => {
      if (filterPerson && tx.paid_by !== filterPerson) return false
      if (filterCategory && tx.category_id !== filterCategory) return false
      if (filterAccount && tx.account_id !== filterAccount) return false
      if (s) {
        const merchantMatch = (tx.merchant ?? '').toLowerCase().includes(s)
        const noteMatch = (tx.note ?? '').toLowerCase().includes(s)
        const amountMatch = String(tx.amount).includes(s)
        if (!merchantMatch && !noteMatch && !amountMatch) return false
      }
      return true
    })
  }, [data.transactions, filterPerson, filterCategory, filterAccount, search])

  const pending = useMemo(() => filtered.filter((tx) => tx.review_status === 'pendiente'), [filtered])
  const approved = useMemo(() => filtered.filter((tx) => tx.review_status !== 'pendiente'), [filtered])

  // Historial: en Free solo se ven los últimos 90 días; lo más viejo queda
  // bloqueado con la oferta de Plus (no se borra nada, solo no se muestra).
  // En Plus/Fundadores el historial es completo.
  const hoy = todayIso()
  const recientes = useMemo(
    () => approved.filter((tx) => !esMovimientoAntiguo(data.plan, tx.date, hoy)),
    [approved, data.plan, hoy],
  )
  const antiguos = useMemo(
    () => approved.filter((tx) => esMovimientoAntiguo(data.plan, tx.date, hoy)),
    [approved, data.plan, hoy],
  )

  const hasActiveFilters = Boolean(filterPerson || filterCategory || filterAccount || search.trim())
  function clearFilters() {
    setFilterPerson('')
    setFilterCategory('')
    setFilterAccount('')
    setSearch('')
  }

  async function approve(id: string) {
    if (approvingId) return
    setApprovingId(id)
    setTxError(null)
    const { error } = await supabase.from('transactions').update({ review_status: 'aprobado' }).eq('id', id)
    setApprovingId(null)
    if (error) {
      setTxError(`No se pudo aprobar: ${error.message}`)
      return
    }
    onRefresh()
  }

  async function deleteTx(id: string) {
    if (deletingId) return
    setPorBorrar(null)
    setDeletingId(id)
    setTxError(null)
    const { error } = await supabase.from('transactions').delete().eq('id', id)
    setDeletingId(null)
    if (error) {
      setTxError(`No se pudo eliminar el movimiento: ${error.message}`)
      return
    }
    onRefresh()
  }

  function exportCsv() {
    // Exportar CSV es función Plus: en Free abre el paywall en vez de descargar.
    if (!puedeExportarCsv(data.plan)) {
      setPaywall(`Exportar el CSV es una función Plus. El plan ${defPlan(data.plan).nombre} no lo incluye.`)
      return
    }
    const header = 'fecha,comercio,monto,tipo,categoria,cuenta,quien_pago,nota\n'
    const escapeCsv = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`
    const body = data.transactions.map((tx) =>
      [
        tx.date,
        escapeCsv(tx.merchant ?? ''),
        tx.amount,
        tx.type,
        escapeCsv(categoryById.get(tx.category_id ?? '')?.name ?? ''),
        escapeCsv(accountById.get(tx.account_id)?.name ?? ''),
        escapeCsv(userById.get(tx.paid_by) ?? ''),
        escapeCsv(tx.note ?? ''),
      ].join(','),
    ).join('\n')
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `finanzas-en-pareja-${todayIso()}.csv`
    a.click()
    // No revocar de inmediato: algunos navegadores cancelan la descarga
    // si la URL se libera antes de que arranque.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Historial agrupado por día, como las listas de Muse.
  const porDia = useMemo(() => {
    const grupos: { dia: string; txs: Transaction[] }[] = []
    for (const tx of recientes) {
      const ultimo = grupos[grupos.length - 1]
      if (ultimo && ultimo.dia === tx.date) ultimo.txs.push(tx)
      else grupos.push({ dia: tx.date, txs: [tx] })
    }
    return grupos
  }, [recientes])

  const personas = [data.me, data.partner].filter((u): u is NonNullable<typeof u> => Boolean(u))
  const filaProps = (tx: Transaction) => ({
    tx, currency, categoryById, userById, conPareja: Boolean(data.partner),
    abierto: abierto === tx.id,
    onTocar: () => setAbierto((v) => (v === tx.id ? null : tx.id)),
    isDeleting: deletingId === tx.id,
    onDelete: () => setPorBorrar(tx),
  })

  return (
    <main className="px-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="titulo-pantalla">Movimientos</h1>
        {onAgregar && (
          <button onClick={onAgregar} className="btn-primario-chico"><Icono nombre="mas" className="h-4 w-4" />Agregar</button>
        )}
      </div>

      <div className="barra-campo mt-3 flex h-11 items-center gap-2 rounded-full border border-borde bg-tarjeta px-4 transition-[box-shadow,border-color] duration-150">
        <Icono nombre="buscar" className="h-5 w-5 shrink-0 text-humo" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar movimientos"
          aria-label="Buscar movimientos"
          className="campo-monto min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] text-crema outline-none placeholder:text-humo focus-visible:ring-0"
        />
        {search && (
          <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda" className="btn-icono h-8 w-8">
            <Icono nombre="cerrar" className="h-4 w-4" />
          </button>
        )}
      </div>

      {personas.length > 1 && (
        <div className="segmentado mt-3" role="group" aria-label="De quién">
          <button onClick={() => setFilterPerson('')} className={filterPerson === '' ? 'segmento-activo' : 'segmento'}>Todos</button>
          {personas.map((u) => (
            <button key={u.id} onClick={() => setFilterPerson(u.id)} className={filterPerson === u.id ? 'segmento-activo' : 'segmento'}>{u.name}</button>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between px-1">
        <button onClick={() => setVerFiltros((v) => !v)} className="text-[14px] font-semibold text-doradotexto" aria-expanded={verFiltros}>
          {verFiltros ? 'Ocultar filtros' : 'Más filtros'}
        </button>
        {hasActiveFilters && <button onClick={clearFilters} className="text-[14px] font-semibold text-humo">Quitar filtros ({filtered.length})</button>}
      </div>
      {verFiltros && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} aria-label="Filtrar por categoría" className="campo-chico min-w-0 truncate rounded-full">
            <option value="">Todas las categorías</option>
            {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={filterAccount} onChange={(e) => setFilterAccount(e.target.value)} aria-label="Filtrar por cuenta" className="campo-chico min-w-0 truncate rounded-full">
            <option value="">Todas las cuentas</option>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}

      {txError && <div className="mt-3"><Alerta>{txError}</Alerta></div>}

      {pending.length > 0 && (
        <>
          <p className="etiqueta-grupo">Por revisar</p>
          <div className="grupo">
            {pending.map((tx) => (
              <TxRow key={tx.id} {...filaProps(tx)} action={(
                <button onClick={(e) => { e.stopPropagation(); void approve(tx.id) }} disabled={approvingId === tx.id} className="text-[14px] font-semibold text-doradotexto">
                  {approvingId === tx.id ? 'Guardando…' : 'Está bien'}
                </button>
              )} />
            ))}
          </div>
        </>
      )}

      {approved.length === 0 && pending.length === 0 && (
        hasActiveFilters ? (
          <div className="tarjeta mt-5 p-6 text-center">
            <p className="font-semibold text-crema">No hay movimientos con esos filtros</p>
            <button onClick={clearFilters} className="btn-fantasma mt-2">Quitar filtros</button>
          </div>
        ) : (
          <div className="mt-8 flex flex-col items-center text-center">
            <Icono3D nombre="receipt" className="h-20 w-20" />
            <p className="mt-4 text-[17px] font-semibold text-crema">Aún no hay movimientos</p>
            <p className="mt-1 max-w-[30ch] text-[14px] text-humo">Cuéntale a PIBBI un gasto en la plática o toca Agregar.</p>
          </div>
        )
      )}

      {porDia.map((g) => (
        <section key={g.dia}>
          <p className="etiqueta-grupo">{etiquetaDia(g.dia, hoy)}</p>
          <div className="grupo">
            {g.txs.map((tx) => <TxRow key={tx.id} {...filaProps(tx)} />)}
          </div>
        </section>
      ))}

      {antiguos.length > 0 && (
        <div className="tarjeta mt-5 p-4">
          <p className="font-semibold text-crema">{antiguos.length} movimientos de hace más de 90 días</p>
          <p className="mt-1 text-[14px] text-humo">El plan {defPlan(data.plan).nombre} muestra los últimos 90 días. Con Plus ven todo su historial.</p>
          <button onClick={() => setPaywall(`Tienes ${antiguos.length} movimientos de hace más de 90 días. Con Plus ves todo tu historial, sin límite.`)} className="btn-primario mt-3 w-full">
            Ver todo con Plus
          </button>
        </div>
      )}

      <p className="etiqueta-grupo">Sus datos</p>
      <div className="grupo">
        <button onClick={() => setShowImport((v) => !v)} className="renglon w-full text-left">
          <Icono3D nombre="clipboard" className="h-8 w-8" />
          <span className="flex-1 text-[15px] font-medium text-crema">{showImport ? 'Cerrar importación' : 'Traer movimientos de un archivo'}</span>
          <Icono nombre="flechaDer" className="h-4 w-4 text-humo" />
        </button>
        <button onClick={exportCsv} className="renglon w-full text-left">
          <Icono3D nombre="package" className="h-8 w-8" />
          <span className="flex-1 text-[15px] font-medium text-crema">Descargar todo en un archivo</span>
          <Icono nombre="flechaDer" className="h-4 w-4 text-humo" />
        </button>
      </div>
      {showImport && <div className="mt-3"><CsvImport data={data} onDone={onRefresh} /></div>}

      <Confirmar
        abierto={porBorrar !== null}
        titulo="¿Borrar este movimiento?"
        mensaje={porBorrar ? `${porBorrar.merchant ?? 'Movimiento'} por ${formatMoney(porBorrar.amount, currency)}. Se borra para los dos.` : ''}
        textoConfirmar="Borrar"
        textoCancelar="Cancelar"
        peligro
        onConfirmar={() => porBorrar && void deleteTx(porBorrar.id)}
        onCancelar={() => setPorBorrar(null)}
      />
      {paywall && <Paywall motivo={paywall} cortesia={esCortesia(data.plan)} onClose={() => setPaywall(null)} />}
    </main>
  )
}

function TxRow({ tx, currency, categoryById, userById, conPareja, abierto, onTocar, action, onDelete, isDeleting }: {
  tx: Transaction
  currency: string
  categoryById: Map<string, Category>
  userById: Map<string, string>
  conPareja: boolean
  abierto: boolean
  onTocar: () => void
  action?: ReactNode
  onDelete?: () => void
  isDeleting?: boolean
}) {
  const cat = tx.category_id ? categoryById.get(tx.category_id) : undefined
  const sign = tx.type === 'ingreso' ? '+' : tx.type === 'gasto' ? '−' : ''
  const color = tx.type === 'ingreso' ? 'text-verde' : 'text-crema'
  const quien = userById.get(tx.paid_by) ?? ''
  const titulo = tx.merchant || (cat ? cat.name : tx.type === 'transferencia' ? 'Entre cuentas' : 'Sin categoría')
  const reparto = tx.type === 'gasto' && conPareja
    ? tx.split_pct === 50 ? 'mitad y mitad' : tx.split_pct >= 100 ? `solo de ${quien}` : `${tx.split_pct}% ${quien}`
    : null
  const detalle = [
    tx.type === 'ingreso' ? 'Ingreso' : tx.type === 'transferencia' ? 'Entre cuentas' : cat?.name ?? 'Sin categoría',
    conPareja && quien ? `pagó ${quien}` : null,
    reparto,
  ].filter(Boolean).join(' · ')
  const icono = tx.type === 'ingreso' ? 'money-bag' : tx.type === 'transferencia' ? 'bank' : icono3DCategoria(cat?.name ?? tx.merchant ?? '', cat?.group)
  return (
    <div className="renglon flex-col items-stretch gap-0 p-0">
      <button onClick={onTocar} aria-expanded={abierto} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Icono3D nombre={icono} className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-crema">{titulo}</p>
          <p className="truncate text-[13px] text-humo">{detalle}</p>
        </div>
        <span className={`nums shrink-0 text-[15px] font-semibold ${color}`}>{sign}{formatMoney(tx.amount, currency)}</span>
      </button>
      {(abierto || action) && (
        <div className="flex items-center justify-end gap-4 px-4 pb-3">
          {abierto && tx.note && <p className="mr-auto min-w-0 truncate text-[13px] text-humo">{tx.note}</p>}
          {action}
          {abierto && onDelete && (
            <button onClick={onDelete} disabled={isDeleting} className="text-[14px] font-semibold text-rojosuave disabled:opacity-50">
              {isDeleting ? 'Borrando…' : 'Borrar'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
