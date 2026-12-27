import { useEffect, useState, type ReactNode } from 'react'
import { instalarApp, leerEstadoInstalar, suscribirInstalar, type EstadoInstalar, type Navegador } from '../lib/instalar'
import { useReaccionPibbi } from '../lib/reaccion-pibbi'
import { Icono, IconoMenu } from './ui'
import { Icono3D } from './muse/Icono3D'

/** Estado de instalación que se actualiza cuando el navegador avisa o se instala. */
export function useInstalar(): EstadoInstalar {
  const [estado, setEstado] = useState<EstadoInstalar>(() => leerEstadoInstalar())
  useEffect(() => {
    const actualizar = () => setEstado(leerEstadoInstalar())
    const quitar = suscribirInstalar(actualizar)
    const mq = window.matchMedia?.('(display-mode: standalone)')
    mq?.addEventListener?.('change', actualizar)
    return () => { quitar(); mq?.removeEventListener?.('change', actualizar) }
  }, [])
  return estado
}

interface Props {
  /** entrada: tarjeta de la primera pantalla; renglon: renglón de Ajustes; aviso: tarjeta de Inicio que se puede cerrar. */
  variante: 'entrada' | 'renglon' | 'aviso'
  /** Código de invitación, para recordárselo a quien instala en iPhone. */
  codigo?: string
  onCerrar?: () => void
  className?: string
}

/**
 * Botón "Instalar app". En Android instala con un toque; en iPhone, o donde
 * el navegador no deja instalar directo, abre la guía con dibujo de los
 * toques. Ya instalada, no se muestra.
 */
export default function InstalarApp({ variante, codigo, onCerrar, className = '' }: Props) {
  const estado = useInstalar()
  const { reaccionar } = useReaccionPibbi()
  const [guia, setGuia] = useState(false)
  const [lista, setLista] = useState(false)

  if (lista && variante !== 'renglon') {
    return (
      <p role="status" className={`tarjeta flex items-center gap-3 p-3.5 text-[14px] text-crema ${variante === 'entrada' ? 'mb-5' : ''} ${className}`}>
        <Icono3D nombre="party-popper" className="h-9 w-9" />
        Listo, ya está en tu pantalla de inicio. Ábrela desde su icono.
      </p>
    )
  }
  if (!estado.mostrar) return null

  async function instalar() {
    const r = await instalarApp()
    if (r === 'guia') { setGuia(true); return }
    if (r === 'instalada') { setLista(true); reaccionar('¡Ya estoy en tu celular!', 'baile') }
  }

  const titulo = estado.plataforma === 'iphone' ? 'Ten la app en tu iPhone' : 'Ten la app en tu celular'
  const texto = 'Se instala gratis, sin tienda de apps, y se abre desde su icono.'

  return (
    <>
      {variante === 'renglon' ? (
        <button onClick={() => void instalar()} className="renglon w-full text-left">
          <Icono3D nombre="mobile-phone" className="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium text-crema">Instalar la app</span>
            <span className="block text-[13px] text-humo">{texto}</span>
          </span>
          <span className="btn-primario-chico">Instalar</span>
        </button>
      ) : (
        <section className={`tarjeta relative flex items-center gap-3 p-3.5 ${variante === 'entrada' ? 'mb-5' : ''} ${className}`} aria-label="Instalar la app">
          <Icono3D nombre="mobile-phone" className="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-tight text-crema">{titulo}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-humo">{texto}</p>
          </div>
          <button onClick={() => void instalar()} className="btn-primario-chico">Instalar</button>
          {onCerrar && (
            <button onClick={onCerrar} aria-label="Ahora no" className="absolute -right-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-borde bg-tarjeta text-humo shadow-tarjeta">
              <Icono nombre="cerrar" className="h-3.5 w-3.5" />
            </button>
          )}
        </section>
      )}
      {guia && <GuiaInstalar navegador={estado.navegador} codigo={codigo} onCerrar={() => setGuia(false)} />}
    </>
  )
}

/** Cuadrito con flecha de Compartir, como lo dibuja el iPhone. */
function IconoCompartirIos({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 14.5V3.5m0 0L8.5 7M12 3.5 15.5 7" />
      <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 17.5 10H16" />
    </svg>
  )
}

function IconoAgregarIos({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className={className} aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M12 8.5v7M8.5 12h7" />
    </svg>
  )
}

function IconoTresPuntos({ vertical, className = 'h-5 w-5' }: { vertical?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      {vertical
        ? (<><circle cx="12" cy="5.5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="18.5" r="1.7" /></>)
        : (<><circle cx="5.5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="18.5" cy="12" r="1.7" /></>)}
    </svg>
  )
}

/** Lo que se ve en pantalla en cada toque: una pastilla como la del celular. */
function Pastilla({ icono, children }: { icono?: ReactNode; children: ReactNode }) {
  return (
    <span className="mt-2 inline-flex items-center gap-2 rounded-[14px] border border-borde bg-elevado px-3 py-2 text-[14px] font-semibold text-crema">
      {icono && <span className="text-doradotexto">{icono}</span>}
      {children}
    </span>
  )
}

interface Paso { texto: ReactNode; pastilla?: ReactNode }

function pasosPara(navegador: Navegador): { titulo: string; intro?: string; pasos: Paso[]; copiar?: boolean } {
  switch (navegador) {
    case 'safari':
      return {
        titulo: 'Instálala en tu iPhone',
        intro: 'Apple no deja instalar con un solo toque. Son tres toques aquí mismo, en Safari:',
        pasos: [
          { texto: 'Toca Compartir, el cuadrito con flecha de la barra de Safari. Si no lo ves, toca primero los tres puntitos.', pastilla: <Pastilla icono={<IconoCompartirIos />}>Compartir</Pastilla> },
          { texto: 'Baja un poco en la lista y toca:', pastilla: <Pastilla icono={<IconoAgregarIos />}>Agregar a inicio</Pastilla> },
          { texto: 'Arriba a la derecha toca Agregar. Ya queda su icono junto a tus otras apps.', pastilla: <Pastilla>Agregar</Pastilla> },
        ],
      }
    case 'chrome-ios':
      return {
        titulo: 'Instálala en tu iPhone',
        intro: 'Apple no deja instalar con un solo toque. Son tres toques aquí mismo, en Chrome:',
        pasos: [
          { texto: 'Toca Compartir, el cuadrito con flecha de arriba a la derecha, junto a la dirección.', pastilla: <Pastilla icono={<IconoCompartirIos />}>Compartir</Pastilla> },
          { texto: 'Baja en la lista y toca:', pastilla: <Pastilla icono={<IconoAgregarIos />}>Agregar a pantalla de inicio</Pastilla> },
          { texto: 'Toca Agregar. Ya queda su icono junto a tus otras apps.', pastilla: <Pastilla>Agregar</Pastilla> },
        ],
      }
    case 'otro-ios':
      return {
        titulo: 'Ábrela en Safari para instalarla',
        intro: 'En este navegador el iPhone no deja instalarla. Copia la liga y pégala en Safari; ahí vuelve a tocar Instalar.',
        pasos: [],
        copiar: true,
      }
    case 'dentro-de-app':
      return {
        titulo: 'Ábrela en tu navegador',
        intro: 'Ahorita la liga está abierta dentro de otra app, como WhatsApp, y desde ahí no se puede instalar.',
        pasos: [
          { texto: 'Toca los tres puntitos de arriba y elige abrir en el navegador (Chrome o Safari).', pastilla: <Pastilla icono={<IconoTresPuntos />}>Abrir en el navegador</Pastilla> },
          { texto: 'Ya en el navegador, toca otra vez Instalar.' },
        ],
        copiar: true,
      }
    case 'samsung':
      return {
        titulo: 'Instálala en tu celular',
        pasos: [
          { texto: 'Toca el menú de abajo a la derecha, las tres rayitas.', pastilla: <Pastilla icono={<IconoMenu className="h-5 w-5" />}>Menú</Pastilla> },
          { texto: 'Toca Agregar página a y luego Pantalla de inicio.', pastilla: <Pastilla icono={<IconoAgregarIos />}>Pantalla de inicio</Pastilla> },
        ],
      }
    default:
      return {
        titulo: 'Instálala en tu celular',
        pasos: [
          { texto: 'Toca los tres puntitos de arriba a la derecha.', pastilla: <Pastilla icono={<IconoTresPuntos vertical />}>Menú</Pastilla> },
          { texto: 'Toca Instalar app. En algunos celulares dice Agregar a la pantalla principal.', pastilla: <Pastilla icono={<IconoAgregarIos />}>Instalar app</Pastilla> },
          { texto: 'Confirma con Instalar. Ya queda su icono junto a tus otras apps.' },
        ],
      }
  }
}

/** Guía corta con dibujo de cada toque, en una hoja desde abajo. */
export function GuiaInstalar({ navegador, codigo, onCerrar }: { navegador: Navegador; codigo?: string; onCerrar: () => void }) {
  const { titulo, intro, pasos, copiar } = pasosPara(navegador)
  const [copiada, setCopiada] = useState(false)
  const iphone = navegador === 'safari' || navegador === 'chrome-ios' || navegador === 'otro-ios'

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onCerrar])

  async function copiarLiga() {
    const liga = codigo ? `${window.location.origin}/onboarding?codigo=${codigo}` : window.location.origin + '/'
    try { await navigator.clipboard.writeText(liga); setCopiada(true) } catch { setCopiada(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-label={titulo} onClick={onCerrar}>
      <div className="max-h-[92vh] w-full max-w-sm animate-hoja-subir overflow-y-auto rounded-t-[28px] bg-tarjeta p-5 shadow-elevado sm:rounded-[28px]" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <Icono3D nombre="mobile-phone" className="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight">{titulo}</h2>
            {intro && <p className="mt-1 text-[14px] text-humo">{intro}</p>}
          </div>
        </div>

        {pasos.length > 0 && (
          <ol className="mt-4 space-y-3">
            {pasos.map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-dorado text-[14px] font-bold text-tinta">{i + 1}</span>
                <div className="min-w-0 flex-1 text-[15px] leading-snug text-crema">
                  {p.texto}
                  {p.pastilla && <div>{p.pastilla}</div>}
                </div>
              </li>
            ))}
          </ol>
        )}

        {iphone && codigo && (
          <p className="mt-4 rounded-[16px] bg-doradotenue p-3 text-[14px] text-doradotexto">
            Al abrir la app desde su icono, entra o crea tu cuenta y, si te lo pide, pon este código para unirte al hogar de tu pareja: <span className="nums font-bold tracking-[0.15em]">{codigo}</span>
          </p>
        )}

        <div className="mt-5 flex gap-2">
          {copiar && (
            <button onClick={() => void copiarLiga()} className="btn-secundario flex-1">{copiada ? 'Liga copiada' : 'Copiar la liga'}</button>
          )}
          <button onClick={onCerrar} className="btn-primario flex-1">Entendido</button>
        </div>
      </div>
    </div>
  )
}
