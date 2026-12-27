import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Icono, type NombreIcono } from '../ui'
import PibbiClip from './PibbiClip'
import { accionPorReaccion, accionPorVentana } from '../../lib/pibbi-clips'
import { Icono3D } from './Icono3D'
import { useReaccionPibbi } from '../../lib/reaccion-pibbi'
import { PESTANAS } from '../../lib/rutas'

/**
 * Marco de la app (estándar Muse, dic 2026): arriba, el botón redondo de
 * menú a la izquierda, PIBBI al centro con su nombre en una pastilla
 * blanca y, a la derecha, una pastilla blanca con dos iconos (pareja y
 * avisos). Abajo, la barra de pestañas en pastilla, solo con iconos; la
 * pestaña activa muestra su nombre para que siempre se sepa dónde estás.
 */

/**
 * PIBBI flotante (dic 2026, pedido de Metra): uno solo, en su propia capa
 * por encima de la app, siempre del mismo tamaño y en el mismo punto. No
 * se vuelve a crear al cambiar de página: la página cambia debajo de él.
 * No recibe toques, así que nunca bloquea botones.
 */
export const ALTO_PIBBI = 92

export function PibbiFlotante() {
  const { estado } = useReaccionPibbi()
  const { pathname } = useLocation()
  // Primero lo que PIBBI hace por ti; si no, lo de la ventana (una vuelta); si no, reposo.
  const porTarea = accionPorReaccion(estado)
  const porVentana = accionPorVentana(pathname)
  const accion = porTarea ?? porVentana ?? 'reposo'
  return (
    <div className="pibbi-flotante pointer-events-none fixed inset-x-0 top-0 z-[35] flex justify-center" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))' }}>
      <div className="flex flex-col items-center">
        <PibbiClip className="h-[92px]" accion={accion} unaVuelta={!porTarea && !!porVentana} reaccion={estado} />
        <div className="relative z-10 -mt-3 max-w-[210px] rounded-[10px] bg-tarjeta px-2.5 py-[3px] text-center shadow-flotante" aria-live="polite">
          <p className="text-[12px] font-semibold leading-tight text-crema">PIBBI</p>
          {estado && <p key={estado.id} className="animate-aparecer truncate text-[11px] leading-tight text-humo">{estado.texto}</p>}
        </div>
      </div>
    </div>
  )
}

/** Espacio que deja libre arriba cualquier pantalla para que PIBBI no tape nada. */
export function EspacioPibbi() {
  return <div aria-hidden="true" className="h-[66px]" />
}

export function CabeceraApp({ avisosPendientes, onAbrirMenu }: { avisosPendientes: number; onAbrirMenu: () => void }) {
  return (
    <header className="cabecera-app sticky top-0 z-30 px-4 pb-3 pt-3" style={{ paddingTop: 'calc(0.75rem + env(safe-area-inset-top))' }}>
      <div className="relative mx-auto flex max-w-lg items-start justify-between">
        <button type="button" onClick={onAbrirMenu} aria-label="Abrir el menú" className="btn-flotante">
          <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" aria-hidden="true"><path d="M6 9.5h12M6 14.5h12" /></svg>
        </button>

        <div className="pildora-flotante">
          <Link to="/ajustes#pareja" aria-label="Su pareja y su hogar" className="btn-icono h-9 w-9">
            <Icono nombre="usuarios" className="h-[21px] w-[21px]" />
          </Link>
          <Link to="/recordatorios" aria-label={avisosPendientes > 0 ? `Avisos: ${avisosPendientes} por pagar pronto` : 'Avisos'} className="btn-icono relative h-9 w-9">
            <Icono nombre="avisos" className="h-[21px] w-[21px]" />
            {avisosPendientes > 0 && <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rojosuave ring-2 ring-tarjeta" />}
          </Link>
        </div>
      </div>
      {/* Espacio para que PIBBI y su pastilla no tapen el contenido. */}
      <EspacioPibbi />
    </header>
  )
}

export function BarraPestanas() {
  return (
    <nav aria-label="Navegación principal" className="fixed inset-x-0 z-40 mx-auto flex w-[min(88%,420px)] items-center justify-around rounded-full bg-tarjeta/95 px-2 shadow-flotante backdrop-blur" style={{ bottom: 'calc(0.9rem + env(safe-area-inset-bottom))', height: 60 }}>
      {PESTANAS.map((p) => (
        <NavLink key={p.to} to={p.to} end={p.to === '/'} aria-label={p.etiqueta}
          className={({ isActive }) => `flex h-11 items-center justify-center gap-1.5 rounded-full transition-all duration-200 ${isActive ? 'bg-elevado px-3.5 text-crema' : 'w-12 text-crema/80'}`}>
          {({ isActive }) => (
            <>
              <Icono nombre={p.icono} className="h-[22px] w-[22px]" />
              {isActive && <span className="text-[13px] font-semibold">{p.etiqueta}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

const OPCIONES_MENU: { to: string; etiqueta: string; icono: NombreIcono }[] = [
  { to: '/', etiqueta: 'Plática con PIBBI', icono: 'chat' },
  { to: '/movimientos', etiqueta: 'Movimientos', icono: 'movimientos' },
  { to: '/presupuesto', etiqueta: 'Sobres', icono: 'presupuesto' },
  { to: '/plan', etiqueta: 'Metas', icono: 'plan' },
  { to: '/recordatorios', etiqueta: 'Avisos de pago', icono: 'avisos' },
  { to: '/ajustes#pareja', etiqueta: 'Invitar a mi pareja', icono: 'usuarios' },
  { to: '/ajustes', etiqueta: 'Ajustes', icono: 'ajustes' },
]

export function MenuLateral({ abierto, onCerrar, hogar }: { abierto: boolean; onCerrar: () => void; hogar: string }) {
  const location = useLocation()
  const [visible, setVisible] = useState(abierto)
  useEffect(() => {
    if (abierto) setVisible(true)
    else { const t = window.setTimeout(() => setVisible(false), 220); return () => window.clearTimeout(t) }
  }, [abierto])
  useEffect(() => { if (abierto) onCerrar() }, [location.pathname, location.hash]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!abierto) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [abierto, onCerrar])
  if (!visible) return null
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menú">
      <button aria-label="Cerrar el menú" onClick={onCerrar} className={`absolute inset-0 bg-black/30 transition-opacity duration-200 ${abierto ? 'opacity-100' : 'opacity-0'}`} />
      <aside className={`absolute inset-y-0 left-0 flex w-[82%] max-w-[320px] flex-col bg-tarjeta shadow-elevado transition-transform duration-200 ease-out ${abierto ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ paddingTop: 'calc(1rem + env(safe-area-inset-top))', paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
        <div className="flex items-center gap-3 px-5 pb-4">
          <Icono3D nombre="house" className="h-12 w-12" />
          <div className="min-w-0">
            <p className="text-[17px] font-bold text-crema">Finanzas en pareja</p>
            <p className="truncate text-[13px] text-humo">{hogar}</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3">
          {OPCIONES_MENU.map((o) => {
            const activo = o.to === `${location.pathname}${location.hash}` || (o.to === location.pathname && !location.hash)
            return (
              <Link key={o.to} to={o.to} className={`flex items-center gap-3 rounded-[16px] px-3 py-3 text-[15px] font-medium text-crema transition ${activo ? 'bg-elevado font-semibold' : 'hover:bg-elevado/60'}`}>
                <Icono nombre={o.icono} className="h-[22px] w-[22px] text-crema/80" />
                {o.etiqueta}
              </Link>
            )
          })}
        </nav>
        <button onClick={onCerrar} className="btn-secundario mx-5 mt-2">Cerrar</button>
      </aside>
    </div>
  )
}
