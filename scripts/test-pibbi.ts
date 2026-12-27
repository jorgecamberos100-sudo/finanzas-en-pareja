// Pruebas de PIBBI: accesorios válidos, poses de las reacciones y modo individual.
// Lógica pura (sin Supabase ni DOM): la personalización se guarda por usuario
// y el hogar de 1 persona reparte 100% (quien paga lo absorbe todo).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PIBBI_ACCESSORIES, isPibbiAccessory } from '../src/lib/pibbi-accessories.ts'
import { computeMutualBalance, splitPctFor } from '../src/lib/split.ts'
import {
  MASCOTA, MASCOTA_AHORRANDO, MASCOTA_CELEBRANDO,
} from '../src/lib/mascota-images.ts'
import { MASCOTA_SALUDANDO } from '../src/lib/mascota/saludando.ts'
import { MASCOTA_PENSATIVO } from '../src/lib/mascota/pensativo.ts'
import { MASCOTA_CONTAR } from '../src/lib/mascota/contar.ts'
import { MASCOTA_PROGRESO } from '../src/lib/mascota/progreso.ts'
import { MASCOTA_PERFIL_LAPIZ } from '../src/lib/mascota/perfil-lapiz.ts'
import { MASCOTA_CALCULADORA } from '../src/lib/mascota/calculadora.ts'
import { MASCOTA_AVATAR_CIRCULAR } from '../src/lib/mascota/avatar-circular.ts'
import { PIBBI_POSES, REACTION_POSES, PAGE_PIBBI_POSES, type PibbiPage } from '../src/lib/pibbi-poses.ts'
import {
  DEFAULT_MASCOT_NAME, HEADER_SIZE_CLASS, MASCOT_NAME_SUGGESTIONS,
  celebracionPibbi, isPibbiSize, isPibbiVibe, normalizarNombreMascota,
  saludoPibbi, textoReaccion,
} from '../src/lib/pibbi-identidad.ts'

let pass = 0
let fail = 0
function check(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`) }
}

// 1. Accesorios: 5 opciones, ids únicos, todos válidos, y nada raro pasa el filtro.
check('5 accesorios', PIBBI_ACCESSORIES.length, 5)
check('ids únicos', new Set(PIBBI_ACCESSORIES.map((a) => a.id)).size, 5)
check('incluye lentes', PIBBI_ACCESSORIES.some((a) => a.id === 'lentes'), true)
check('incluye gorra', PIBBI_ACCESSORIES.some((a) => a.id === 'gorra'), true)
check('incluye moño', PIBBI_ACCESSORIES.some((a) => a.id === 'mono'), true)
check('incluye corona', PIBBI_ACCESSORIES.some((a) => a.id === 'corona'), true)
check('incluye ninguno', PIBBI_ACCESSORIES.some((a) => a.id === 'ninguno'), true)
check('lentes es válido', isPibbiAccessory('lentes'), true)
check('corona es válido', isPibbiAccessory('corona'), true)
check('ninguno es válido', isPibbiAccessory('ninguno'), true)
check('"sombrero" no es válido', isPibbiAccessory('sombrero'), false)
check('null no es válido', isPibbiAccessory(null), false)
check('vacío no es válido', isPibbiAccessory(''), false)

// 2. Poses de reacción: las 7 imágenes existen y son PNG data URI.
const poses = { MASCOTA, MASCOTA_AHORRANDO, MASCOTA_CELEBRANDO, MASCOTA_CONTAR, MASCOTA_PENSATIVO, MASCOTA_PROGRESO, MASCOTA_SALUDANDO }
for (const [name, uri] of Object.entries(poses)) {
  check(`pose ${name} es data URI PNG`, uri.startsWith('data:image/png;base64,'), true)
  check(`pose ${name} no está vacía`, uri.length > 10000, true)
}

// 3. Modo individual: hogar de 1 persona reparte 100% (absorbe_todo).
//    En pareja sigue el 50/50 de siempre.
check('solo: absorbe_todo = 100', splitPctFor('absorbe_todo', 50), 100)
check('pareja: 50/50 = 50', splitPctFor('50/50', 50), 50)
check('pareja: personalizado 30 = 30', splitPctFor('personalizado', 30), 30)
check('personalizado se limita a 100', splitPctFor('personalizado', 150), 100)
check('personalizado se limita a 0', splitPctFor('personalizado', -10), 0)

// 4. Deuda mutua y liquidaciones (auditoría Qwen, C): "Liquidar ahora"
//    registra settled_amount en money_dates; el saldo debe restarlo, si no
//    la deuda reaparece al recargar. A pagó $1,000 50/50 -> B le debe $500.
const txs = [{ amount: 1000, paid_by: 'A', split_pct: 50, type: 'gasto' }] as never
check('deuda sin liquidar: B debe 500 a A', computeMutualBalance(txs, 'A', 'B'), { debtor_id: 'B', creditor_id: 'A', amount: 500 })
check('liquidación total: a mano', computeMutualBalance(txs, 'A', 'B', [{ settled_amount: 500 }]), null)
check('liquidación parcial 200: quedan 300', computeMutualBalance(txs, 'A', 'B', [{ settled_amount: 200 }]), { debtor_id: 'B', creditor_id: 'A', amount: 300 })
check('money date de revisión (0) no afecta', computeMutualBalance(txs, 'A', 'B', [{ settled_amount: 0 }]), { debtor_id: 'B', creditor_id: 'A', amount: 500 })
check('liquidación de más no invierte la deuda', computeMutualBalance(txs, 'A', 'B', [{ settled_amount: 600 }]), null)
check('dos liquidaciones se suman', computeMutualBalance(txs, 'A', 'B', [{ settled_amount: 200 }, { settled_amount: 300 }]), null)

// 5. Poses nuevas con fondo circular negro (George, 17 nov): de perfil con
//    lápiz y libreta, con calculadora y avatar circular de frente. Son JPEG
//    (las anteriores son PNG) y cada pose trae sus párpados en su sitio,
//    si no el parpadeo caería fuera de los ojos.
const nuevas = { MASCOTA_PERFIL_LAPIZ, MASCOTA_CALCULADORA, MASCOTA_AVATAR_CIRCULAR }
for (const [name, uri] of Object.entries(nuevas)) {
  check(`pose ${name} es data URI JPEG`, uri.startsWith('data:image/jpeg;base64,'), true)
  check(`pose ${name} no está vacía`, uri.length > 10000, true)
}
check('apuntando usa perfil con lápiz', REACTION_POSES.apuntando, 'perfilLapiz')
check('calculando usa calculadora', REACTION_POSES.calculando, 'calculadora')
check('pensando sigue pensativo', REACTION_POSES.pensando, 'pensativo')
check('saludando sigue saludando', REACTION_POSES.saludando, 'saludando')
check('avatar circular es circular', PIBBI_POSES.avatarCircular.circular, true)
check('solo el avatar es circular', Object.entries(PIBBI_POSES).filter(([, c]) => c.circular).map(([p]) => p), ['avatarCircular'])
check('perfil con lápiz no lleva prendas', PIBBI_POSES.perfilLapiz.accessories, false)
check('calculadora no lleva prendas', PIBBI_POSES.calculadora.accessories, false)
check('perfil con lápiz tiene un solo ojo visible', PIBBI_POSES.perfilLapiz.eyelids.length, 1)
check('avatar tiene dos ojos', PIBBI_POSES.avatarCircular.eyelids.length, 2)
for (const [pose, cfg] of Object.entries(PIBBI_POSES)) {
  for (const e of cfg.eyelids) {
    check(`párpado de ${pose} dentro del marco`, e.left >= 0 && e.left + 18 <= 100 && e.top >= 0 && e.top + 15 <= 100, true)
  }
}

// 6. PIBBI siempre igual, arriba al centro (estándar Muse, dic 2026):
// una sola cabecera para toda la app, con PIBBI recortado y su nombre en
// una pastilla. Ya no se viste, no cambia de nombre ni de tamaño.
const root = process.cwd()
const marco = readFileSync(join(root, 'src/components/muse/Marco.tsx'), 'utf8')
const vivo = readFileSync(join(root, 'src/components/muse/PibbiVivo.tsx'), 'utf8')
const app = readFileSync(join(root, 'src/App.tsx'), 'utf8')
check('PIBBI flota al centro en su propia capa, siempre del mismo tamaño', marco.includes('export function PibbiFlotante') && marco.includes('fixed inset-x-0 top-0') && marco.includes('justify-center') && marco.includes('pointer-events-none') && (marco.match(/<PibbiClip/g) ?? []).length === 1 && marco.includes('className="h-[92px]"') && !marco.includes('grande'), true)
check('un solo PIBBI flotante en el mismo lugar para carga, registro y app', (app.match(/<PibbiFlotante \/>/g) ?? []).length === 1 && !app.includes('<PibbiVivo') && (app.match(/conPibbi\(/g) ?? []).length >= 3, true)
check('la cabecera muestra el nombre PIBBI fijo', marco.includes('>PIBBI<'), true)
check('la cabecera tiene botón de menú y pastilla con dos iconos', marco.includes('Abrir el menú') && marco.includes('pildora-flotante'), true)
check('la barra de abajo muestra el nombre de la pestaña activa', marco.includes('isActive && <span'), true)
check('App usa la cabecera y la barra en todas las pantallas', app.includes('<CabeceraApp') && app.includes('<BarraPestanas'), true)
check('la plática es la pantalla principal', app.includes('path="/" element={<Inicio'), true)
check('/chat lleva a la plática', app.includes('path="/chat" element={<Navigate to="/"'), true)
check('PIBBI usa el recorte sin fondo', vivo.includes('/pibbi/pibbi.webp'), true)
check('PIBBI flota, respira y parpadea', ['pibbi-vivo', 'pibbi-respira', 'pibbi-parpado'].every((c) => vivo.includes(c)), true)
check('PIBBI reacciona: brinco, baile y vaivén', ['pibbi-salta', 'pibbi-baila-una', 'pibbi-piensa'].every((c) => vivo.includes(c)), true)
for (const archivo of ['PibbiDresser.tsx', 'PibbiPanel.tsx', 'PibbiNameEditor.tsx', 'PibbiHeader.tsx']) {
  let existe = true
  try { readFileSync(join(root, 'src/components', archivo)) } catch { existe = false }
  check(`ya no existe ${archivo} (PIBBI no se personaliza)`, existe, false)
}

// 7. Sistema de mascota igualito al de Muse (George, 17 nov): nombre,
//    vibe, tamaño, panel y baile. Lógica pura + fuente.
check('nombre por defecto es PIBBI', DEFAULT_MASCOT_NAME, 'PIBBI')
check('2 sugerencias de nombre', MASCOT_NAME_SUGGESTIONS.length, 2)
check('sugerencias incluyen PIBBI', MASCOT_NAME_SUGGESTIONS.includes('PIBBI'), true)
check('normalizar: quita espacios', normalizarNombreMascota('  Chonchito  '), 'Chonchito')
check('normalizar: vacío vuelve a PIBBI', normalizarNombreMascota(''), 'PIBBI')
check('normalizar: null vuelve a PIBBI', normalizarNombreMascota(null), 'PIBBI')
check('normalizar: solo espacios vuelve a PIBBI', normalizarNombreMascota('   '), 'PIBBI')
check('normalizar: corta a 20 caracteres', normalizarNombreMascota('a'.repeat(30)).length, 20)
check('vibe alegre válida', isPibbiVibe('alegre'), true)
check('vibe bromista válida', isPibbiVibe('bromista'), true)
check('vibe enojado no válida', isPibbiVibe('enojado'), false)
check('vibe null no válida', isPibbiVibe(null), false)
check('tamaño grande válido', isPibbiSize('grande'), true)
check('tamaño enorme no válido', isPibbiSize('enorme'), false)
check('tamaño del encabezado: compacto 44 px', HEADER_SIZE_CLASS.compacto, 'h-11 w-11')
check('tamaño del encabezado: normal 56 px', HEADER_SIZE_CLASS.normal, 'h-14 w-14')
check('tamaño del encabezado: grande 72 px', HEADER_SIZE_CLASS.grande, 'h-[72px] w-[72px]')
for (const vibe of ['alegre', 'tranquilo', 'motivador', 'bromista'] as const) {
  check(`saludo ${vibe} usa el nombre`, saludoPibbi(vibe, 'Chonchito').includes('Chonchito'), true)
  check(`celebración ${vibe} no está vacía`, celebracionPibbi(vibe, 'Chonchito').length > 10, true)
}
check('saludo alegre por defecto dice PIBBI', saludoPibbi('alegre', 'PIBBI').includes('Soy PIBBI'), true)
check('celebración alegre usa el nombre', celebracionPibbi('alegre', 'Chonchito').includes('Chonchito'), true)
check('reacción celebrando usa el nombre', textoReaccion('celebrando', 'alegre', 'Chonchito').includes('Chonchito'), true)
check('reacción saludando no está vacía', textoReaccion('saludando', 'tranquilo', 'PIBBI').length > 0, true)
check('reacción apuntando sigue igual', textoReaccion('apuntando', 'alegre', 'PIBBI'), '¡Anotado!')

// Migración 007: la identidad vive en pibbi_customization.
const mig007 = readFileSync(join(root, 'supabase/migrations/007_mascota_identidad.sql'), 'utf8')
check('migración 007: extiende pibbi_customization', mig007.includes('alter table public.pibbi_customization'), true)
check('migración 007: mascot_name con default PIBBI', mig007.includes('mascot_name') && mig007.includes("default 'PIBBI'"), true)
check('migración 007: vibe con default alegre y sus 4 valores', mig007.includes("default 'alegre'") && ['alegre', 'tranquilo', 'motivador', 'bromista'].every((v) => mig007.includes(`'${v}'`)), true)
check('migración 007: size con default normal y sus 3 valores', mig007.includes("default 'normal'") && ['compacto', 'normal', 'grande'].every((s) => mig007.includes(`'${s}'`)), true)

// Fuente: el panel, el baile y el avatar del chat existen.
const cssSrc = readFileSync(join(root, 'src/index.css'), 'utf8')
check('CSS tiene animación de baile (giro + salto)', cssSrc.includes('@keyframes pibbi-baile') && cssSrc.includes('rotate(360deg)') && cssSrc.includes('translateY(-12px)'), true)
check('CSS tiene el brinquito al anotar', cssSrc.includes('@keyframes pibbi-salto'), true)
check('Las reacciones respetan "reducir movimiento"', cssSrc.includes('.pibbi-salta, .pibbi-baila-una, .pibbi-piensa') && cssSrc.includes('prefers-reduced-motion'), true)
const chatSrc = readFileSync(join(root, 'src/components/ChatCapture.tsx'), 'utf8')
check('Plática: burbujas gris (PIBBI) y azul (tú)', chatSrc.includes('burbuja-pibbi') && chatSrc.includes('burbuja-yo'), true)
check('Plática: PIBBI piensa arriba mientras lee', chatSrc.includes("busy || drafts.length > 0 ? 'Anotando…'"), true)
const onboardingSrc = readFileSync(join(root, 'src/pages/Onboarding.tsx'), 'utf8')
check('Registro: usa el PIBBI flotante (sin uno propio) y sin paso de vestirlo', !onboardingSrc.includes('<PibbiVivo') && !onboardingSrc.includes('<PibbiClip') && onboardingSrc.includes('!enApp') && !onboardingSrc.includes('PibbiDresser'), true)
const pibbiSrc = readFileSync(join(root, 'src/lib/pibbi.tsx'), 'utf8')
check('Provider tiene fallback localStorage sin sesión', pibbiSrc.includes('MASCOT_NAME_STORAGE_KEY'), true)
const reactionSrc = readFileSync(join(root, 'src/components/PibbiReaction.tsx'), 'utf8')
check('Reacción: PIBBI de arriba baila al celebrar', reactionSrc.includes("'baile'") && reactionSrc.includes('reaccionar('), true)
check('Reacción usa el texto de PIBBI', reactionSrc.includes('textoReaccion'), true)
const goalSrc = readFileSync(join(root, 'src/components/GoalCard.tsx'), 'utf8')
check('Meta lograda: festeja sin un segundo PIBBI (baila el de arriba)', goalSrc.includes('celebracionPibbi') && !goalSrc.includes('PibbiVivo'), true)
// Un solo PIBBI a la vez: dentro de la app solo lo dibuja la cabecera.
for (const pagina of ['src/pages/Movimientos.tsx', 'src/pages/Presupuesto.tsx', 'src/pages/Plan.tsx', 'src/pages/Reminders.tsx', 'src/pages/Inicio.tsx', 'src/pages/Ajustes.tsx', 'src/components/ChatCapture.tsx']) {
  check(`Un solo PIBBI: ${pagina} no dibuja otro`, readFileSync(join(root, pagina), 'utf8').includes('PibbiVivo'), false)
}
check('Un solo PIBBI: el menú no repite a PIBBI', (readFileSync(join(root, 'src/components/muse/Marco.tsx'), 'utf8').match(/<Pibbi(Vivo|Clip)/g) ?? []).length, 1)

console.log(`\n${pass} pasaron, ${fail} fallaron`)
if (fail > 0) process.exit(1)
