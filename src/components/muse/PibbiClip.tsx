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

// Cada clip se baja una sola vez y se guarda en memoria. Para que empiece
// siempre desde el primer cuadro (la postura base), cada vez que entra se
// le da una dirección nueva: el navegador lo toma como imagen nueva y no
// lo continúa donde se quedó la vez anterior.
const bajados = new Map<string, Promise<Blob | null>>()
function baja(src: string): Promise<Blob | null> {
  let p = bajados.get(src)
  if (!p) {
    p = fetch(src).then((r) => (r.ok ? r.blob() : null)).catch(() => null)
    bajados.set(src, p)
  }
  return p
}
async function preparaImagen(src: string): Promise<string> {
  const blob = await baja(src)
  const url = blob && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : src
  await new Promise<void>((ok) => {
    const img = new Image()
    img.onload = () => { if ('decode' in img) img.decode().then(() => ok(), () => ok()); else ok() }
    img.onerror = () => ok()
    img.src = url
  })
  return url
}
function suelta(url: string | undefined) {
  if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
}

interface Capa { src: string; inicio: number; ms: number; bases?: [number, number][]; accion: AccionPibbi; key: number }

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
  // Una tarea que empieza (anotar, cuentas…) se ve completa aunque termine
  // en un instante: si la app ya volvió al reposo, PIBBI termina su vuelta
  // (saca la libreta, escribe y la guarda) y luego regresa al reposo.
  const pendienteAccion = useRef<AccionPibbi | null>(null)
  const volver = useRef(false)
  const activaRef = useRef<0 | 1>(0)
  const capasRef = useRef<[Capa | null, Capa | null]>([null, null])
  const pon = (i: 0 | 1, capa: Capa) => {
    const n: [Capa | null, Capa | null] = [capasRef.current[0], capasRef.current[1]]
    const vieja = n[i]; if (vieja && vieja.src !== capa.src) window.setTimeout(() => suelta(vieja.src), 400)
    n[i] = capa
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
    if (elegido.accion === 'reposo' && pendienteAccion.current && pendienteAccion.current !== 'reposo') { volver.current = true; return }
    if (actual && actual.accion === elegido.accion) { volver.current = false; return }
    volver.current = false
    const yo = ++pedido.current
    pendienteAccion.current = elegido.accion
    if (pendiente.current) window.clearTimeout(pendiente.current)
    if (vuelta.current) window.clearTimeout(vuelta.current)
    void preparaImagen(elegido.clip.src).then((url) => {
      if (yo !== pedido.current) { suelta(url); return }
      const ahora = performance.now()
      // Desde el reposo entra en cuanto PIBBI está de frente (máximo 1.2 s);
      // desde una acción termina su vuelta (guarda la libreta) y luego entra.
      const espera = !actual ? 0 : actual.accion === 'reposo'
        ? esperaHastaBase(actual.inicio, ahora, actual.ms, actual.bases, 1200)
        : esperaHastaBase(actual.inicio, ahora, actual.ms, actual.bases)
      pendiente.current = window.setTimeout(() => entra(elegido.accion, elegido.clip, url), espera)
    })
    function entra(a: AccionPibbi, clip: ClipPibbi, url: string) {
      const otra = (activaRef.current === 0 ? 1 : 0) as 0 | 1
      pendienteAccion.current = null
      pon(otra, { src: url, inicio: performance.now(), ms: clip.ms, bases: clip.bases, accion: a, key: Date.now() })
      const deUnaVuelta = unaVuelta || volver.current
      volver.current = false
      if (deUnaVuelta && a !== 'reposo') {
        const r = elegirClip('reposo', m)
        if (r) vuelta.current = window.setTimeout(() => {
          if (yo !== pedido.current) return
          void preparaImagen(r.clip.src).then((u) => { if (yo === pedido.current) entra('reposo', r.clip, u); else suelta(u) })
        }, Math.max(0, clip.ms - 120))
      }
    }
  }, [accion, m, reducir, unaVuelta])

  useEffect(() => () => { if (pendiente.current) window.clearTimeout(pendiente.current); if (vuelta.current) window.clearTimeout(vuelta.current) }, [])

  // Sin video (cargando, sin manifiesto o movimiento reducido): la imagen fija
  // va en el mismo cuadro y a la misma escala que el cuerpo en los videos
  // (alto 208/240 desde 17/240), para que PIBBI no cambie de tamaño al
  // pasar de la imagen al video.
  if (!m || reducir || (!capas[0] && !capas[1])) return (
    <div className={`relative shrink-0 select-none ${className}`} style={{ aspectRatio: '1 / 1' }}>
      <div className="absolute inset-x-0 flex justify-center" style={{ top: '7.08%', height: '86.67%' }}>
        <PibbiVivo className="h-full" alt={alt} reaccion={reaccion} />
      </div>
    </div>
  )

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
