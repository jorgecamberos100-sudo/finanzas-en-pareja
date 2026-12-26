import { useEffect } from 'react'
import type { ReactionContext } from '../lib/pibbi-poses'
import { textoReaccion } from '../lib/pibbi-identidad'
import { useReaccionPibbi } from '../lib/reaccion-pibbi'

export type { ReactionContext } from '../lib/pibbi-poses'

interface Props {
  contexto: ReactionContext
  /** Mensaje opcional que reemplaza el texto por defecto de la reacción. */
  mensaje?: string
  className?: string
}

/**
 * PIBBI reacciona sin bloquear nada (estándar Muse, dic 2026): ya no
 * aparece una píldora aparte; PIBBI, arriba al centro, da un brinquito
 * (o baila al celebrar: meta lograda, pago hecho) y su pastilla de
 * nombre muestra la frase. Este componente solo dispara la reacción.
 */
export default function PibbiReaction({ contexto, mensaje }: Props) {
  const { reaccionar } = useReaccionPibbi()
  useEffect(() => {
    reaccionar(mensaje ?? textoReaccion(contexto, 'alegre', 'PIBBI'), contexto === 'celebrando' ? 'baile' : 'salto')
  }, [contexto, mensaje, reaccionar])
  return null
}
