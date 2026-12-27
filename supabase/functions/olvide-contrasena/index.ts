// olvide-contrasena — Supabase Edge Function (Deno).
// "Olvidé mi contraseña": manda por correo un enlace para poner una contraseña nueva.
//
// Seguridad:
// * Siempre responde lo mismo exista o no la cuenta (no revela qué correos tienen cuenta).
// * Límite: 3 envíos por correo y 10 por origen en una hora (tabla envios_recuperacion,
//   que guarda solo huellas sha256, nunca el correo ni la dirección).
// * El enlace solo viaja dentro del correo: nunca vuelve en la respuesta ni se escribe
//   en los registros. Lleva a la app publicada (dirección fija, no la del que pide),
//   sirve una sola vez y vence (lo que diga Supabase para los enlaces, 1 hora por omisión).
// * El correo sale del Gmail elegido por el dueño, por smtp.gmail.com puerto 465
//   (las funciones no pueden usar 25 ni 587). Usuario y clave de aplicación son
//   secretos del proyecto (GMAIL_USER, GMAIL_APP_PASSWORD), no están en el código.
// * La llave de servicio solo existe aquí, en el servidor; la app nunca la ve.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import nodemailer from 'npm:nodemailer@6.9.16'

const APP = 'https://finanzas-en-pareja-ten.vercel.app'
// Correo que envía. En el repositorio va vacío (el repositorio es público); al subir la
// función se pone el Gmail elegido por el dueño, o se usa el secreto GMAIL_USER.
const REMITENTE_DESPLIEGUE = ''
const MAX_POR_CORREO = 3
const MAX_POR_ORIGEN = 10

const CABECERAS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
function respuesta(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: CABECERAS })
}

async function huella(texto: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function escaparHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return respuesta({ ok: true })
  // ¿Ya se puede mandar el correo? La app solo muestra "¿Olvidaste tu contraseña?"
  // cuando sí, para no ofrecer un botón que todavía no sirve. No revela nada más.
  if (req.method === 'GET') {
    return respuesta({ listo: !!(Deno.env.get('GMAIL_USER') || REMITENTE_DESPLIEGUE) && !!Deno.env.get('GMAIL_APP_PASSWORD') })
  }
  if (req.method !== 'POST') return respuesta({ ok: false }, 405)

  let correo = ''
  try {
    const body = (await req.json()) as { correo?: unknown }
    correo = typeof body.correo === 'string' ? body.correo.trim().toLowerCase() : ''
  } catch { /* cuerpo inválido: se trata como correo vacío */ }
  // Correo con forma rara: misma respuesta que si no tuviera cuenta.
  if (!correo || correo.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return respuesta({ ok: true })

  const usuario = Deno.env.get('GMAIL_USER') || REMITENTE_DESPLIEGUE
  const clave = Deno.env.get('GMAIL_APP_PASSWORD') ?? ''
  if (!usuario || !clave) {
    console.error('olvide-contrasena: falta configurar el correo que envía')
    return respuesta({ ok: false, error: 'envio' }, 502)
  }

  const origen = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || ''
  const admin = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Límite de intentos (cuenta también los correos que no tienen cuenta).
  const [hCorreo, hOrigen] = await Promise.all([huella(correo), huella(origen)])
  const haceUnaHora = new Date(Date.now() - 3600_000).toISOString()
  const [porCorreo, porOrigen] = await Promise.all([
    admin.from('envios_recuperacion').select('id', { count: 'exact', head: true }).eq('correo_huella', hCorreo).gte('creado_en', haceUnaHora),
    admin.from('envios_recuperacion').select('id', { count: 'exact', head: true }).eq('origen_huella', hOrigen).gte('creado_en', haceUnaHora),
  ])
  if (porCorreo.error || porOrigen.error) {
    console.error('olvide-contrasena: no se pudo revisar el límite')
    return respuesta({ ok: false, error: 'servidor' }, 500)
  }
  if ((porCorreo.count ?? 0) >= MAX_POR_CORREO || (porOrigen.count ?? 0) >= MAX_POR_ORIGEN) {
    return respuesta({ ok: false, error: 'limite' }, 429)
  }
  await admin.from('envios_recuperacion').insert({ correo_huella: hCorreo, origen_huella: hOrigen })
  await admin.from('envios_recuperacion').delete().lt('creado_en', new Date(Date.now() - 86_400_000).toISOString())

  // Enlace de un solo uso. Si la cuenta no existe, se responde igual que si existiera.
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email: correo })
  const token = data?.properties?.hashed_token
  const destino = data?.user?.email
  if (error || !token || !destino) return respuesta({ ok: true })

  const enlace = `${APP}/?nueva-contrasena=1&type=recovery&token_hash=${encodeURIComponent(token)}`

  try {
    const transporte = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: usuario, pass: clave } })
    await transporte.sendMail({
      from: `"Finanzas en pareja" <${usuario}>`,
      to: destino,
      subject: 'Pon una contraseña nueva en Finanzas en pareja',
      text: [
        'Hola.',
        '',
        'Pediste poner una contraseña nueva en Finanzas en pareja. Abre este enlace desde tu celular:',
        enlace,
        '',
        'Sirve una sola vez y vence en una hora. Si tú no lo pediste, ignora este correo: tu contraseña sigue igual.',
        '',
        'PIBBI, de Finanzas en pareja',
      ].join('\n'),
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#1c1c1e;max-width:480px">
<p>Hola.</p>
<p>Pediste poner una contraseña nueva en <strong>Finanzas en pareja</strong>.</p>
<p><a href="${escaparHtml(enlace)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">Poner mi contraseña nueva</a></p>
<p style="color:#6b7280;font-size:14px">Sirve una sola vez y vence en una hora. Si tú no lo pediste, ignora este correo: tu contraseña sigue igual.</p>
<p style="color:#6b7280;font-size:14px">PIBBI, de Finanzas en pareja</p>
</div>`,
    })
  } catch (e) {
    // Sin el enlace ni el correo en el registro: solo el tipo de falla.
    console.error('olvide-contrasena: no se pudo mandar el correo', e instanceof Error ? e.name : 'error')
    return respuesta({ ok: false, error: 'envio' }, 502)
  }
  return respuesta({ ok: true })
})
