import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { direccionRegreso, leerEntradaRecuperacion, limpiarDireccion, traducirErrorRecuperacion } from '../src/lib/recuperar'

let ok = 0, mal = 0
function check(n: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log('  ✓', n) } else { mal++; console.log('  ✗', n, 'got', got, 'want', want) }
}
const app = 'https://finanzas-en-pareja-ten.vercel.app'
check('regreso: la app publicada con marcador', direccionRegreso(app), `${app}/?nueva-contrasena=1`)
check('enlace bueno (hash de Supabase)', leerEntradaRecuperacion(`${app}/?nueva-contrasena=1#access_token=x&refresh_token=y&type=recovery`), 'nueva')
check('enlace bueno sin marcador (cayó en la página principal)', leerEntradaRecuperacion(`${app}/#access_token=x&type=recovery`), 'nueva')
check('enlace vencido', leerEntradaRecuperacion(`${app}/?nueva-contrasena=1#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`), 'vencido')
check('enlace vencido sin marcador', leerEntradaRecuperacion(`${app}/#error=access_denied&error_code=otp_expired`), 'vencido')
check('entrada normal: nada', leerEntradaRecuperacion(`${app}/movimientos`), null)
check('invitación: nada', leerEntradaRecuperacion(`${app}/onboarding?codigo=K7X2Q9`), null)
check('limpia la dirección', limpiarDireccion(`${app}/?nueva-contrasena=1#access_token=x&type=recovery`), '/')
check('limpia y deja otros datos', limpiarDireccion(`${app}/?demo=1&nueva-contrasena=1`), '/?demo=1')
check('límite de envíos en español', traducirErrorRecuperacion('For security purposes, you can only request this after 45 seconds.'), 'Ya pediste un enlace hace poco. Espera unos minutos e inténtalo otra vez.')
check('misma contraseña', traducirErrorRecuperacion('New password should be different from the old password.'), 'Usa una contraseña distinta a la anterior.')
check('usuario inexistente no se revela', traducirErrorRecuperacion('User not found'), null)

const root = join(import.meta.dir, '..')
const onb = readFileSync(join(root, 'src/pages/Onboarding.tsx'), 'utf8')
const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8')
const sb = readFileSync(join(root, 'src/lib/supabase.ts'), 'utf8')
check('entrar ofrece "¿Olvidaste tu contraseña?"', onb.includes('¿Olvidaste tu contraseña?') && onb.includes("setMode('recuperar')"), true)
check('pide el enlace con la dirección de regreso', onb.includes('resetPasswordForEmail(email.trim(), { redirectTo: direccionRegreso(window.location.origin) })'), true)
check('mismo aviso exista o no la cuenta', onb.includes('Si ese correo tiene cuenta'), true)
check('la ventana de contraseña nueva va sobre toda la app', appSrc.includes('<NuevaContrasena />'), true)
check('la dirección se lee antes de crear el cliente', sb.indexOf("import './recuperar'") > -1 && sb.indexOf("import './recuperar'") < sb.indexOf('createClient('), true)
const nc = readFileSync(join(root, 'src/components/NuevaContrasena.tsx'), 'utf8')
check('enlace vencido: lleva a pedir otro', nc.includes("/onboarding?recuperar=1") && onb.includes("has('recuperar')) setMode('recuperar')"), true)
console.log(`test-recuperar: ${ok} pasaron, ${mal} fallaron`)
if (mal) process.exit(1)
