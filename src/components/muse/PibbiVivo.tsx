import { useId } from 'react'
import type { TipoReaccion } from '../../lib/reaccion-pibbi'

/**
 * PIBBI siempre igual (dic 2026): el cerdito de peluche recortado, sin
 * fondo, sin prendas y sin cambios de nombre ni tamaño. Se mueve como el
 * personaje de Muse: flota, respira, parpadea y reacciona (brinquito al
 * anotar, baile al celebrar, se mece cuando piensa). Todo con CSS; con
 * "reducir movimiento" del celular se queda quieto.
 *
 * Ojos medidos en el recorte (279×330): centros a 30.9% / 68.0% de ancho
 * y 29.1% de alto; cada ojo mide ~10% × ~10%.
 */
interface Props {
  className?: string
  alt?: string
  /** Cambia el id para volver a disparar la reacción. */
  reaccion?: { tipo: TipoReaccion; id: number } | null
  /** Sin sombra de suelo (por ejemplo, dentro de un renglón). */
  sinSombra?: boolean
}

const OJOS = [
  { left: 24.6, top: 23.6 },
  { left: 61.7, top: 23.6 },
]

export default function PibbiVivo({ className = 'h-24', alt = 'PIBBI, el cerdito de sus ahorros', reaccion = null, sinSombra = false }: Props) {
  const uid = useId()
  const seed = [...uid].reduce((s, c) => s + c.charCodeAt(0), 0)
  const estilo = {
    '--pibbi-float-delay': `${-((seed % 48) / 10)}s`,
    '--pibbi-breathe-delay': `${-((seed % 36) / 10)}s`,
    '--pibbi-blink-delay': `${-((seed % 42) / 10)}s`,
    aspectRatio: '279 / 330',
  } as React.CSSProperties
  const claseReaccion = reaccion
    ? reaccion.tipo === 'baile' ? 'pibbi-baila-una' : reaccion.tipo === 'pensando' ? 'pibbi-piensa' : 'pibbi-salta'
    : ''
  return (
    <div className={`relative shrink-0 select-none ${className}`} style={estilo}>
      <div key={reaccion?.id ?? 0} className={`h-full w-full ${claseReaccion}`}>
        <div className="pibbi-vivo h-full w-full">
          <div className="pibbi-respira">
            <img src="/pibbi/pibbi.webp" alt={alt} draggable={false} className="pibbi-recorte h-full w-full object-contain" />
            {OJOS.map((o, i) => (
              <span key={i} aria-hidden="true" className="pibbi-parpado pibbi-parpado-recorte" style={{ left: `${o.left}%`, top: `${o.top}%` }} />
            ))}
          </div>
        </div>
      </div>
      {!sinSombra && <span aria-hidden="true" className="pibbi-sombra pibbi-sombra-recorte" />}
    </div>
  )
}
