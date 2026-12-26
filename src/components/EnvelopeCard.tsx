import type { Category } from '../types'
import { formatMoney } from '../lib/format'
import { Icono3DCategoria } from './muse/Icono3D'

interface Props {
  category: Category
  spent: number
  rolloverBalance?: number
  currency?: string
  abierto?: boolean
  onTocar?: () => void
  onTransfer: (category: Category) => void
  onEditLimit?: (category: Category) => void
}

/**
 * Sobre de presupuesto como renglón de lista (estándar Muse, dic 2026):
 * icono 3D, nombre, "Quedan $X de $Y" y una barra delgada (azul; coral
 * cuando ya va al 80% o se pasó). Al tocarlo aparecen sus acciones.
 */
export default function EnvelopeCard({ category, spent, rolloverBalance = 0, currency = 'MXN', abierto = false, onTocar, onTransfer, onEditLimit }: Props) {
  const limit = category.monthly_limit + (category.rollover ? rolloverBalance : 0)
  const available = Math.round((limit - spent) * 100) / 100
  const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0
  const cerca = pct >= 80
  return (
    <div className="renglon flex-col items-stretch gap-0 p-0">
      <button onClick={onTocar} aria-expanded={abierto} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <Icono3DCategoria nombre={category.name} group={category.group} className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold text-crema">{category.name}</p>
          <p className="text-[13px] text-humo">
            {available < 0
              ? <>Se pasaron <strong className="font-semibold text-rojosuave">{formatMoney(-available, currency)}</strong> de {formatMoney(limit, currency)}</>
              : <>Quedan <strong className={`font-semibold ${cerca ? 'text-rojosuave' : 'text-crema'}`}>{formatMoney(available, currency)}</strong> de {formatMoney(limit, currency)}</>}
          </p>
          <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`Gastado en ${category.name}`}
            className="mt-2 h-[5px] overflow-hidden rounded-full bg-elevado">
            <div className={`h-full w-full origin-left rounded-full transition-transform duration-500 ${cerca ? 'bg-rojosuave' : 'bg-dorado'}`} style={{ transform: `scaleX(${pct / 100})` }} />
          </div>
        </div>
      </button>
      {abierto && (
        <div className="grid grid-cols-2 gap-2 px-4 pb-3">
          <button onClick={() => onTransfer(category)} className="btn-secundario h-10 px-3 text-[14px]">Pasar a otro sobre</button>
          {onEditLimit && <button onClick={() => onEditLimit(category)} className="btn-secundario h-10 px-3 text-[14px]">Cambiar monto</button>}
          {category.rollover && <p className="col-span-2 text-[12px] text-humo">Lo que sobre de este sobre pasa al otro mes.</p>}
        </div>
      )}
    </div>
  )
}
