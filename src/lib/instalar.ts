/**
 * Instalar la app en el celular desde la misma liga, sin buscar en el menú
 * del navegador.
 *
 * - Android (Chrome, Edge, Samsung): el navegador avisa con el evento
 *   `beforeinstallprompt` que se puede instalar; se guarda y el botón
 *   "Instalar app" lo usa para instalar con un toque.
 * - iPhone y iPad: Apple no deja instalar con un toque desde una página. El
 *   botón abre una guía con dibujo de los dos toques (Compartir y luego
 *   "Agregar a inicio").
 * - Dentro de WhatsApp, Instagram o Facebook no se puede instalar: la guía
 *   explica cómo abrir la liga en el navegador.
 * - Ya instalada (abierta desde su icono): el botón no se muestra.
 *
 * Este archivo se importa en main.tsx antes que todo, para no perder el
 * aviso del navegador, que llega una sola vez al cargar.
 */

export type Plataforma = 'iphone' | 'android' | 'computadora'
export type Navegador = 'safari' | 'chrome-ios' | 'otro-ios' | 'chrome' | 'samsung' | 'firefox' | 'dentro-de-app' | 'otro'

interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let aviso: EventoInstalar | null = null
let recienInstalada = false
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Sin esto Chrome muestra su propia barrita; el botón de la app la sustituye.
    e.preventDefault()
    aviso = e as EventoInstalar
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    aviso = null
    recienInstalada = true
    avisar()
  })
}

export function suscribirInstalar(f: () => void): () => void {
  oyentes.add(f)
  return () => { oyentes.delete(f) }
}

/** Abierta desde el icono del celular (ya instalada). */
export function abiertaComoApp(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true
    || window.matchMedia?.('(display-mode: standalone)').matches === true
    || window.matchMedia?.('(display-mode: minimal-ui)').matches === true
}

export function detectarPlataforma(ua = navigator.userAgent, plataforma = navigator.platform, toques = navigator.maxTouchPoints): Plataforma {
  if (/iPhone|iPad|iPod/i.test(ua) || (plataforma === 'MacIntel' && toques > 1)) return 'iphone'
  if (/Android/i.test(ua)) return 'android'
  return 'computadora'
}

export function detectarNavegador(ua = navigator.userAgent, plataforma = navigator.platform, toques = navigator.maxTouchPoints): Navegador {
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|TikTok|musical_ly|Snapchat|; wv\)/i.test(ua)) return 'dentro-de-app'
  if (detectarPlataforma(ua, plataforma, toques) === 'iphone') {
    if (/CriOS/i.test(ua)) return 'chrome-ios'
    if (/FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua)) return 'otro-ios'
    return 'safari'
  }
  if (/SamsungBrowser/i.test(ua)) return 'samsung'
  if (/Firefox/i.test(ua)) return 'firefox'
  if (/Chrome|Chromium|EdgA/i.test(ua)) return 'chrome'
  return 'otro'
}

export interface EstadoInstalar {
  /** Ya está instalada o se acaba de instalar: no mostrar el botón. */
  instalada: boolean
  /** Se puede instalar con un toque (el navegador ya dio su aviso). */
  directo: boolean
  plataforma: Plataforma
  navegador: Navegador
  /** Mostrar el botón: en celular siempre; en computadora solo si instala directo. */
  mostrar: boolean
}

/**
 * ?instalar=iphone o ?instalar=android en la liga muestra el botón y la guía
 * de ese celular desde cualquier lado (para revisarla o enseñarla).
 */
const FORZADO: { plataforma: Plataforma; navegador: Navegador } | null = (() => {
  if (typeof window === 'undefined') return null
  const v = new URLSearchParams(window.location.search).get('instalar')
  if (v === 'iphone') return { plataforma: 'iphone', navegador: 'safari' }
  if (v === 'android') return { plataforma: 'android', navegador: 'chrome' }
  if (v === 'whatsapp') return { plataforma: 'android', navegador: 'dentro-de-app' }
  return null
})()

export function leerEstadoInstalar(): EstadoInstalar {
  const instalada = recienInstalada || abiertaComoApp()
  const plataforma = FORZADO?.plataforma ?? detectarPlataforma()
  const navegador = FORZADO?.navegador ?? detectarNavegador()
  const directo = !!aviso
  return { instalada, directo, plataforma, navegador, mostrar: !instalada && (plataforma !== 'computadora' || directo) }
}

/**
 * Instala con un toque si el navegador lo permite. Devuelve 'guia' cuando
 * hay que enseñar los pasos (iPhone, o un navegador que no avisa).
 */
export async function instalarApp(): Promise<'instalada' | 'cancelada' | 'guia'> {
  if (!aviso) return 'guia'
  const e = aviso
  try {
    await e.prompt()
    const { outcome } = await e.userChoice
    aviso = null
    if (outcome === 'accepted') recienInstalada = true
    avisar()
    return outcome === 'accepted' ? 'instalada' : 'cancelada'
  } catch {
    return 'guia'
  }
}
