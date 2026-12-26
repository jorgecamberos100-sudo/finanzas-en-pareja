import { useState } from 'react'
import type { Goal } from '../types'
import { formatDateEs, formatMoney, parseAmount } from '../lib/format'
import { expectedProgress } from '../lib/split'
import { celebracionPibbi } from '../lib/pibbi-identidad'
import PibbiVivo from './muse/PibbiVivo'

interface Props {
  goal: Goal
  currency?: string
  onContribute: (goal: Goal, amount: number) => void
  onDelete?: (goal: Goal) => void
}

const COLORES = ['#F06B5B', '#2F6FEB', '#16804A', '#8B5CF6']

/**
 * Meta compartida (estándar Muse, dic 2026): anillo de avance con el
 * porcentaje al centro, cuánto llevan de cuánto y si van a tiempo. Abajo,
 * botones rápidos para abonar. Al lograrla, PIBBI celebra.
 */
export default function GoalCard({ goal, currency = 'MXN', onContribute, onDelete }: Props) {
  const [showCustom, setShowCustom] = useState(false)
  const [customAmount, setCustomAmount] = useState('')
  const pct = goal.target > 0 ? Math.min(100, (goal.current / goal.target) * 100) : 0
  const expected = expectedProgress(goal) * 100
  const remaining = Math.max(0, goal.target - goal.current)
  const color = COLORES[[...goal.id].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORES.length]
  const r = 26, circ = 2 * Math.PI * r

  function handleCustomSubmit() {
    const amt = parseAmount(customAmount)
    if (amt > 0) {
      onContribute(goal, amt)
      setCustomAmount('')
      setShowCustom(false)
    }
  }

  const ritmo = !goal.due_date
    ? `Faltan ${formatMoney(remaining, currency)}`
    : pct >= 100 ? '¡La lograron!'
      : pct >= expected ? `Van a tiempo para el ${formatDateEs(goal.due_date)}`
        : `Van un poco atrás para el ${formatDateEs(goal.due_date)}`

  return (
    <article className="tarjeta p-4">
      <div className="flex items-center gap-4">
        <div className="relative h-[76px] w-[76px] shrink-0" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`Avance de ${goal.name}`}>
          <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
            <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-elevado" />
            <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke={color}
              strokeDasharray={`${(pct / 100) * circ} ${circ}`} style={{ transition: 'stroke-dasharray 0.7s ease' }} />
          </svg>
          <span className="nums absolute inset-0 grid place-items-center text-[16px] font-bold text-crema">{pct.toFixed(0)}%</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold text-crema">{goal.name}</h3>
          <p className="nums text-[14px] text-crema">{formatMoney(goal.current, currency)} <span className="text-humo">de {formatMoney(goal.target, currency)}</span></p>
          <p className={`text-[13px] ${goal.due_date && pct < expected && pct < 100 ? 'text-rojosuave' : 'text-humo'}`}>{ritmo}</p>
        </div>
      </div>

      {pct >= 100 && (
        <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-elevado p-3">
          <PibbiVivo className="h-14" sinSombra reaccion={{ tipo: 'baile', id: 1 }} />
          <p className="text-[14px] font-semibold text-crema">{celebracionPibbi('alegre', 'PIBBI')}</p>
        </div>
      )}

      {pct < 100 && (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[200, 500, 1000].map((amt) => (
            <button key={amt} onClick={() => onContribute(goal, amt)} className="btn-secundario h-10 px-1 text-[14px]">
              +{formatMoney(amt, currency).replace('.00', '')}
            </button>
          ))}
          <button onClick={() => setShowCustom((v) => !v)} className="btn-secundario h-10 px-1 text-[14px]">{showCustom ? 'Cerrar' : 'Otro'}</button>
        </div>
      )}

      {showCustom && (
        <div className="mt-2 flex gap-2">
          <input value={customAmount} onChange={(e) => setCustomAmount(e.target.value)} inputMode="decimal" placeholder="¿Cuánto abonan?" aria-label="Monto a abonar" className="campo flex-1" />
          <button onClick={handleCustomSubmit} className="btn-primario h-12">Abonar</button>
        </div>
      )}

      {onDelete && (
        <button onClick={() => onDelete(goal)} className="mt-3 text-[13px] font-medium text-humo hover:text-rojosuave">Borrar meta</button>
      )}
    </article>
  )
}
