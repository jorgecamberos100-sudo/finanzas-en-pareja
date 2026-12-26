import { useEffect, useRef, useState } from 'react'
import PibbiVivo from './PibbiVivo'
import type { TipoReaccion } from '../../lib/reaccion-pibbi'
import { elegirClip, esperaHastaBase, validarManifiesto, type AccionPibbi, type ClipPibbi, type ManifiestoClips } from '../../lib/pibbi-clips'

/**
 * PIBBI en video: si hay clips en /pibbi/clips/clips.json, PIBBI se mueve
 * con ellos según la tarea y la ventana; si no hay, si fallan o si el
 * celular pide "reducir movimiento", se queda el PIBBI de imagen de
 * siempre (PibbiVivo). Dos capas encimadas: el clip nuevo se carga por
 * detrás y entra con un fundido corto justo cuando el actual vuelve a la
 * postura base, así no brinca.
 */
let manifiesto: Promise<ManifiestoClips | null> | null = null
function cargarManifiesto(): Promise<ManifiestoClips | null> {
  if (!manifiesto) {
    manifiesto = fetch('/pibbi/clips/clips.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then(validarManifiesto)
      .catch(() => null)
  }
  return manifiesto
}

function precarga(src: string): Promise<void> {
  return new Promise((ok) => {
    const img = new Image()
    img.onload = () => { const d = (img as HTMLImageElement & { decode?: () => Promise<void> }).decode; if (d) img.decode().then(() => ok(), () => ok()); else ok() }
    img.onerror = () => ok()
    img.src = src
  })
}

interface Capa { src: string; inicio: number; ms: number; accion: AccionPibbi; key: number }

interface Props {
  className?: string
  /** Lo que PIBBI está haciendo ahora (tarea o ventana). */
  accion: AccionPibbi
  /** Si la acción es de una sola vuelta (al entrar a una ventana). */
  unaVuelta?: boolean
  reaccion?: { tipo: TipoReaccion; id: number } | null
  alt?: string
}

export default function PibbiClip({ className = 'h-24', accion, unaVuelta = false, reaccion = null, alt = 'PIBBI, el cerdito de sus ahorros' }: Props) {
  const [m, setM] = useState<ManifiestoClips | null>(null)
  const [reducir, setReducir] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [capas, setCapas] = useState<[Capa | null, Capa | null]>([null, null])
  const [activa, setActiva] = useState<0 | 1>(0)
  const pendiente = useRef<number | null>(null)
  const vuelta = useRef<number | null>(null)
  const pedido = useRef(0)
  const activaRef = useRef<0 | 1>(0)
  const capasRef = useRef<[Capa | null, Capa | null]>([null, null])
  const pon = (i: 0 | 1, capa: Capa) => {
    const n: [Capa | null, Capa | null] = [capasRef.current[0], capasRef.current[1]]; n[i] = capa
    capasRef.current = n; activaRef.current = i; setCapas(n); setActiva(i)
  }

  useEffect(() => { let vivo = true; cargarManifiesto().then((x) => vivo && setM(x)); return () => { vivo = false } }, [])
  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const q = matchMedia('(prefers-reduced-motion: reduce)'); const f = () => setReducir(q.matches)
    q.addEventListener?.('change', f); return () => q.removeEventListener?.('change', f)
  }, [])

  // Cambia de clip cuando cambia la acción
  useEffect(() => {
    if (!m || reducir) return
    const elegido = elegirClip(accion, m)
    if (!elegido) return
    const actual = capasRef.current[activaRef.current]
    if (actual && actual.accion === elegido.accion) return
    const yo = ++pedido.current
    if (pendiente.current) window.clearTimeout(pendiente.current)
    if (vuelta.current) window.clearTimeout(vuelta.current)
    void precarga(elegido.clip.src).then(() => {
      if (yo !== pedido.current) return
      const ahora = performance.now()
      // Desde el reposo entra de inmediato; desde una acción espera a la postura base
      const espera = !actual || actual.accion === 'reposo' ? 0 : esperaHastaBase(actual.inicio, ahora, actual.ms)
      pendiente.current = window.setTimeout(() => entra(elegido.accion, elegido.clip), espera)
    })
    function entra(a: AccionPibbi, clip: ClipPibbi) {
      const otra = (activaRef.current === 0 ? 1 : 0) as 0 | 1
      pon(otra, { src: clip.src, inicio: performance.now(), ms: clip.ms, accion: a, key: Date.now() })
      if (unaVuelta && a !== 'reposo') {
        const r = elegirClip('reposo', m)
        if (r) vuelta.current = window.setTimeout(() => { if (yo === pedido.current) entra('reposo', r.clip) }, clip.ms)
      }
    }
  }, [accion, m, reducir, unaVuelta])

  useEffect(() => () => { if (pendiente.current) window.clearTimeout(pendiente.current); if (vuelta.current) window.clearTimeout(vuelta.current) }, [])

  if (!m || reducir || (!capas[0] && !capas[1])) return <PibbiVivo className={className} alt={alt} reaccion={reaccion} />

  const claseReaccion = reaccion?.tipo === 'salto' ? 'pibbi-salta' : ''
  return (
    <div className={`relative shrink-0 select-none ${className}`} style={{ aspectRatio: '1 / 1' }} role="img" aria-label={alt}>
      <div key={reaccion?.id ?? 0} className={`relative h-full w-full ${claseReaccion}`}>
        {capas.map((c, i) => c && (
          <img
            key={c.key}
            src={c.src}
            alt=""
            aria-hidden="true"
            draggable={false}
            onLoad={() => { c.inicio = performance.now() }}
            className="absolute inset-0 h-full w-full object-contain transition-opacity duration-200 ease-out"
            style={{ opacity: i === activa ? 1 : 0 }}
          />
        ))}
      </div>
    </div>
  )
}
