// Pruebas de PIBBI en video: qué clip toca según la tarea y la ventana.
import { accionPorReaccion, accionPorVentana, elegirClip, esperaHastaBase, validarManifiesto } from '../src/lib/pibbi-clips'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const clip = readFileSync(join(import.meta.dir, '../src/components/muse/PibbiClip.tsx'), 'utf8')
let ok = 0, mal = 0
function check(nombre: string, real: unknown, esperado: unknown) {
  const bien = JSON.stringify(real) === JSON.stringify(esperado)
  if (bien) { ok++; console.log('  ✓', nombre) } else { mal++; console.log('  ✗', nombre, 'got', JSON.stringify(real), 'want', JSON.stringify(esperado)) }
}
check('Movimientos: lee', accionPorVentana('/movimientos'), 'leer')
check('Sobres: acomoda sobres', accionPorVentana('/presupuesto'), 'sobres')
check('Metas: ahorra', accionPorVentana('/plan'), 'metas')
check('Avisos: revisa pagos', accionPorVentana('/recordatorios'), 'avisos')
check('Plática: nada especial', accionPorVentana('/'), null)
check('anotando un gasto', accionPorReaccion({ tipo: 'pensando', texto: 'Anotando…' }), 'anotar')
check('escuchando', accionPorReaccion({ tipo: 'pensando', texto: 'Te escucho…' }), 'escuchar')
check('festejo', accionPorReaccion({ tipo: 'baile', texto: '¡Lo lograron!' }), 'festejo')
check('brinquito no cambia el clip', accionPorReaccion({ tipo: 'salto', texto: '¡Anotado!' }), null)
const m = validarManifiesto({ reposo: [{ src: '/pibbi/clips/reposo-1.webp', ms: 3000 }], anotar: [{ src: '/pibbi/clips/anotar-1.webp', ms: 4000 }, { src: '/pibbi/clips/anotar-2.webp', ms: 4200 }], malo: [{ src: 'https://otro.sitio/x.webp', ms: 3000 }] })
check('manifiesto: acepta reposo y anotar', Object.keys(m ?? {}).sort(), ['anotar', 'reposo'])
check('manifiesto: rechaza clips de otro sitio', validarManifiesto({ reposo: [{ src: 'https://x.com/a.webp', ms: 3000 }] }), null)
check('manifiesto sin reposo no sirve', validarManifiesto({ anotar: [{ src: '/pibbi/clips/a.webp', ms: 3000 }] }), null)
check('elige la segunda versión con azar alto', elegirClip('anotar', m, 0.9)?.clip.src, '/pibbi/clips/anotar-2.webp')
check('sobres sin clip usa anotar', elegirClip('sobres', m, 0)?.accion, 'anotar')
check('festejo sin clip usa reposo', elegirClip('festejo', m, 0)?.accion, 'reposo')
check('sin manifiesto no hay clip', elegirClip('anotar', null), null)
check('espera a la postura base', esperaHastaBase(0, 2500, 4000), 1500)
check('justo en la postura base entra ya', esperaHastaBase(0, 4000, 4000), 0)
const bases: [number, number][] = [[0, 2600], [7100, 7900]]
check('reposo de frente: entra ya', esperaHastaBase(0, 1000, 7900, bases, 1200), 0)
check('reposo volteado, falta poco: espera', esperaHastaBase(0, 6300, 7900, bases, 1200), 800)
check('reposo volteado, falta mucho: entra ya con fundido', esperaHastaBase(0, 3000, 7900, bases, 1200), 0)
check('manifiesto: guarda los tramos base', validarManifiesto({ reposo: [{ src: '/pibbi/clips/r.webp', ms: 7900, bases }] })?.reposo?.[0].bases, bases)
check('manifiesto: tira tramos mal hechos', validarManifiesto({ reposo: [{ src: '/pibbi/clips/r.webp', ms: 7900, bases: 'x' }] })?.reposo?.[0].bases, undefined)
check('una tarea rápida se ve completa (saca la libreta aunque se anote en un instante)', clip.includes('volver.current = true') && clip.includes('pendienteAccion'), true)
check('cada vez que entra un clip empieza desde el primer cuadro', clip.includes('createObjectURL') && clip.includes('revokeObjectURL'), true)
const marco = readFileSync(join(import.meta.dir, '../src/components/muse/Marco.tsx'), 'utf8')
check('la cabecera usa PIBBI en video con respaldo', marco.includes('<PibbiClip'), true)
check('reducir movimiento: imagen fija', clip.includes('prefers-reduced-motion') && clip.includes('<PibbiVivo'), true)
check('la imagen fija mide y pisa igual que el cuerpo en los videos', clip.includes("top: '7.08%', height: '86.67%'") && clip.includes("aspectRatio: '1 / 1'"), true)
console.log(`test-pibbi-clips: ${ok} pasaron, ${mal} fallaron`)
if (mal) process.exit(1)
