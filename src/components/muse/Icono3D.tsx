/**
 * Iconos 3D chicos (estándar Muse, dic 2026), como los objetos de la
 * lista "Ideas" de Muse. Son de Fluent Emoji de Microsoft (licencia MIT,
 * ver public/iconos3d/LICENCIA.txt) y viven dentro de la app.
 */
export type NombreIcono3D =
  | 'shopping-cart' | 'fork-and-knife-with-plate' | 'dress' | 't-shirt' | 'money-bag' | 'fuel-pump'
  | 'light-bulb' | 'video-game' | 'credit-card' | 'house' | 'convenience-store' | 'automobile'
  | 'pill' | 'hospital' | 'graduation-cap' | 'books' | 'airplane' | 'bus' | 'dollar-banknote' | 'bank'
  | 'mobile-phone' | 'package' | 'teddy-bear' | 'baby-bottle' | 'paw-prints' | 'hot-beverage'
  | 'hamburger' | 'popcorn' | 'bell' | 'bullseye' | 'envelope' | 'spiral-calendar'
  | 'chart-increasing' | 'coin' | 'handshake' | 'party-popper' | 'wrapped-gift' | 'shield' | 'gear'
  | 'locked' | 'clipboard' | 'ticket' | 'wrench' | 'droplet' | 'high-voltage' | 'globe-with-meridians'
  | 'receipt' | 'pushpin' | 'sparkles' | 'camera' | 'microphone' | 'pig-face'

export function Icono3D({ nombre, className = 'h-9 w-9' }: { nombre: NombreIcono3D; className?: string }) {
  return <img src={`/iconos3d/${nombre}.png`} alt="" aria-hidden="true" draggable={false} className={`shrink-0 select-none object-contain ${className}`} />
}

/** Icono 3D según el nombre o el grupo de la categoría (en español). */
export function icono3DCategoria(nombre: string, group?: string | null): NombreIcono3D {
  const n = `${group ?? ''} ${nombre}`.toLowerCase()
  const tiene = (...p: string[]) => p.some((x) => n.includes(x))
  if (tiene('renta', 'vivienda', 'hipoteca', 'casa', 'hogar')) return 'house'
  if (tiene('luz', 'electric')) return 'light-bulb'
  if (tiene('agua')) return 'droplet'
  if (tiene('internet', 'teléfono', 'telefono', 'celular')) return 'mobile-phone'
  if (tiene('servicio')) return 'high-voltage'
  if (tiene('súper', 'super', 'despensa', 'mercado', 'abarrote')) return 'shopping-cart'
  if (tiene('gasolina', 'combustible')) return 'fuel-pump'
  if (tiene('transporte', 'uber', 'camión', 'camion', 'taxi')) return 'bus'
  if (tiene('auto', 'carro', 'coche', 'mantenimiento')) return 'automobile'
  if (tiene('farmacia', 'medic')) return 'pill'
  if (tiene('salud', 'doctor', 'hospital', 'seguro médico')) return 'hospital'
  if (tiene('café', 'cafe')) return 'hot-beverage'
  if (tiene('comer', 'restaurante', 'comida')) return 'fork-and-knife-with-plate'
  if (tiene('antojo', 'snack')) return 'hamburger'
  if (tiene('cine', 'streaming')) return 'popcorn'
  if (tiene('ocio', 'entretenimiento', 'diversión', 'diversion', 'juego')) return 'video-game'
  if (tiene('suscrip')) return 'ticket'
  if (tiene('educación', 'educacion', 'escuela', 'colegiatura', 'curso')) return 'graduation-cap'
  if (tiene('libro')) return 'books'
  if (tiene('ropa', 'calzado', 'zapato')) return 'dress'
  if (tiene('bebé', 'bebe', 'pañal')) return 'baby-bottle'
  if (tiene('hijo', 'niño', 'nino', 'juguete')) return 'teddy-bear'
  if (tiene('mascota', 'perro', 'gato', 'veterin')) return 'paw-prints'
  if (tiene('viaje', 'vacacion', 'vuelo')) return 'airplane'
  if (tiene('regalo')) return 'wrapped-gift'
  if (tiene('tarjeta', 'deuda', 'crédito', 'credito', 'préstamo', 'prestamo')) return 'credit-card'
  if (tiene('seguro', 'imprevist', 'emergencia')) return 'shield'
  if (tiene('banco', 'comisi')) return 'bank'
  if (tiene('sueldo', 'quincena', 'nómina', 'nomina', 'ingreso', 'salario')) return 'money-bag'
  if (tiene('venta', 'negocio', 'freelance')) return 'dollar-banknote'
  if (tiene('inversi')) return 'chart-increasing'
  if (tiene('meta', 'ahorro', 'emergencia')) return 'coin'
  if (tiene('oxxo', 'tienda')) return 'convenience-store'
  if (tiene('paquete', 'envío', 'envio', 'amazon')) return 'package'
  if (tiene('casa', 'reparación', 'reparacion', 'plomero')) return 'wrench'
  return 'receipt'
}

export function Icono3DCategoria({ nombre, group, className }: { nombre: string; group?: string | null; className?: string }) {
  return <Icono3D nombre={icono3DCategoria(nombre, group)} className={className} />
}
