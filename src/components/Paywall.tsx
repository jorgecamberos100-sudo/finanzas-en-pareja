import { useEffect, useState } from 'react'
import { Icono, IconoCheck } from './ui'
import { PLANES, etiquetaPrecio, iniciarCheckout, type Periodo } from '../lib/planes'
import type { PlanVenta } from '../types'

interface Props {
  /** Por qué apareció el paywall (ej. "Ya usaste tus 10 capturas con IA de este mes."). */
  motivo: string
  onClose: () => void
  /** Hogar de cortesía (el del dueño): no se le vende nada, solo se explica el límite. */
  cortesia?: boolean
}

/**
 * Paywall de Plus: explica qué incluye el plan y su precio, y deja el
 * hueco del checkout. Hoy no hay Stripe conectado: los botones muestran
 * que el pago se activará pronto (ver iniciarCheckout en lib/planes.ts).
 * La captura manual con el botón + siempre es gratis y sin límite.
 */
export default function Paywall({ motivo, onClose, cortesia = false }: Props) {
  const [mensaje, setMensaje] = useState<string | null>(null)
  const plus = PLANES.plus
  const fundadores = PLANES.fundadores

  // Cerrar con Escape para accesibilidad de teclado
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // Hogar de cortesía: no hay planes que vender; solo se explica el límite.
  if (cortesia) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label="Límite del mes">
        <div className="w-full max-w-lg animate-hoja-subir rounded-t-[28px] bg-tarjeta p-5 shadow-elevado sm:rounded-[28px]">
          <p className="mb-4 text-[15px] text-crema">{motivo.split('Con Plus')[0].trim()}</p>
          <p className="mb-4 text-[13px] text-humo">La captura manual con el botón + sigue sin límite.</p>
          <button onClick={onClose} className="btn-primario w-full">Entendido</button>
        </div>
      </div>
    )
  }

  function elegir(plan: PlanVenta, periodo: Periodo = 'mensual') {
    const res = iniciarCheckout(plan, periodo)
    setMensaje(res.mensaje)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Plan Plus de Finanzas en Pareja"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto animate-hoja-subir rounded-t-[28px] bg-tarjeta p-5 shadow-elevado sm:rounded-[28px]">
        <div className="mb-2 flex items-start justify-between gap-2">
          <h2 className="text-[24px] font-bold">Pásate a Plus</h2>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="btn-icono"
          >
            <Icono nombre="cerrar" className="h-5 w-5" />
          </button>
        </div>
        <p className="mb-3 text-sm text-humo">{motivo}</p>

        <ul className="mb-3 space-y-1.5 text-sm">
          <li className="flex items-start gap-2"><IconoCheck className="mt-0.5 h-4 w-4 shrink-0 text-verde" />Capturas con IA ilimitadas (uso justo: {plus.capturasIaMes} al mes)</li>
          <li className="flex items-start gap-2"><IconoCheck className="mt-0.5 h-4 w-4 shrink-0 text-verde" />Sobres y metas sin límite</li>
          <li className="flex items-start gap-2"><IconoCheck className="mt-0.5 h-4 w-4 shrink-0 text-verde" />Historial completo, sin límite de 90 días</li>
          <li className="flex items-start gap-2"><IconoCheck className="mt-0.5 h-4 w-4 shrink-0 text-verde" />Exportar tus movimientos en CSV</li>
        </ul>

        <div className="mb-3 rounded-[20px] border border-dorado/40 bg-dorado/5 p-4">
          <p className="font-bold">Plus ({etiquetaPrecio(plus)})</p>
          <p className="text-xs text-humo">Por hogar, no por persona. Cancela cuando quieras.</p>
          <button
            onClick={() => elegir('plus')}
            className="btn-primario mt-2 w-full"
          >
            Quiero Plus ($59/mes)
          </button>
          <button
            onClick={() => elegir('plus', 'anual')}
            className="btn-secundario mt-2 w-full"
          >
            Plus anual ($399/año)
          </button>
        </div>

        <div className="tarjeta mb-3 p-4">
          <p className="font-bold">Fundadores ({etiquetaPrecio(fundadores)})</p>
          <p className="text-xs text-humo">Lo mismo que Plus, de por vida, por un solo pago. Solo para los primeros 100 hogares.</p>
          <button
            onClick={() => elegir('fundadores')}
            className="btn-secundario mt-2 w-full"
          >
            Ser Fundador ($699)
          </button>
        </div>

        {mensaje && (
          <p role="status" className="mb-3 rounded-[14px] bg-elevado p-3 text-[13px] text-doradotexto">
            {mensaje}
          </p>
        )}

        <p className="mb-3 text-center text-xs text-humo">
          La captura manual con el botón + siempre es gratis y sin límite, con cualquier plan.
        </p>
        <button
          onClick={onClose}
          className="btn-fantasma w-full"
        >
          Ahora no
        </button>
      </div>
    </div>
  )
}
