import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Reacciones de PIBBI (estándar Muse, dic 2026): PIBBI vive arriba al
 * centro en todas las pantallas. Cuando algo pasa (anotaron un gasto,
 * pagaron algo, lograron una meta), PIBBI da un brinquito o baila y su
 * pastilla de nombre muestra una frase corta, como el "Booking
 * reservation…" de Muse. Nada bloquea la pantalla.
 */
export type TipoReaccion = 'salto' | 'baile' | 'pensando'

export interface EstadoReaccion {
  texto: string
  tipo: TipoReaccion
  id: number
}

interface Valor {
  estado: EstadoReaccion | null
  reaccionar: (texto: string, tipo?: TipoReaccion, duracionMs?: number) => void
  /** Mientras PIBBI piensa (leyendo una foto, escuchando): sin límite de tiempo. */
  pensar: (texto: string | null) => void
}

const Contexto = createContext<Valor>({ estado: null, reaccionar: () => {}, pensar: () => {} })

export function ReaccionPibbiProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoReaccion | null>(null)
  const timer = useRef<number | null>(null)

  const reaccionar = useCallback((texto: string, tipo: TipoReaccion = 'salto', duracionMs = 4200) => {
    if (timer.current) window.clearTimeout(timer.current)
    setEstado({ texto, tipo, id: Date.now() })
    timer.current = window.setTimeout(() => setEstado(null), duracionMs)
  }, [])

  const pensar = useCallback((texto: string | null) => {
    if (timer.current) window.clearTimeout(timer.current)
    setEstado(texto ? { texto, tipo: 'pensando', id: Date.now() } : null)
  }, [])

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])

  return <Contexto.Provider value={{ estado, reaccionar, pensar }}>{children}</Contexto.Provider>
}

export function useReaccionPibbi(): Valor {
  return useContext(Contexto)
}
