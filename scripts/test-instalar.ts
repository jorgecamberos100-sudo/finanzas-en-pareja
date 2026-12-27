// Prueba de la detección para el botón "Instalar app": TZ=America/Tijuana bun scripts/test-instalar.ts
import { detectarNavegador, detectarPlataforma } from '../src/lib/instalar'
let ok = 0, mal = 0
function es(n: string, a: unknown, b: unknown) { if (a === b) ok++; else { mal++; console.log('FALLA', n, a, '≠', b) } }
const iphoneSafari = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const iphoneChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
const iphoneInsta = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0'
const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const androidChrome = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
const androidWebview = 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36'
const samsung = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'
const fb = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FBAN/EMA;FBAV/400.0]'
const pc = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
es('iphone safari plataforma', detectarPlataforma(iphoneSafari, 'iPhone', 5), 'iphone')
es('iphone safari', detectarNavegador(iphoneSafari, 'iPhone', 5), 'safari')
es('iphone chrome', detectarNavegador(iphoneChrome, 'iPhone', 5), 'chrome-ios')
es('iphone instagram', detectarNavegador(iphoneInsta, 'iPhone', 5), 'dentro-de-app')
es('ipad como mac', detectarPlataforma(ipad, 'MacIntel', 5), 'iphone')
es('ipad safari', detectarNavegador(ipad, 'MacIntel', 5), 'safari')
es('mac de verdad', detectarPlataforma(ipad, 'MacIntel', 0), 'computadora')
es('android plataforma', detectarPlataforma(androidChrome, 'Linux armv8l', 5), 'android')
es('android chrome', detectarNavegador(androidChrome, 'Linux armv8l', 5), 'chrome')
es('android dentro de app', detectarNavegador(androidWebview, 'Linux armv8l', 5), 'dentro-de-app')
es('samsung', detectarNavegador(samsung, 'Linux armv8l', 5), 'samsung')
es('facebook', detectarNavegador(fb, 'Linux armv8l', 5), 'dentro-de-app')
es('pc', detectarPlataforma(pc, 'Win32', 0), 'computadora')
console.log(`${ok} bien, ${mal} mal`); if (mal) process.exit(1)
