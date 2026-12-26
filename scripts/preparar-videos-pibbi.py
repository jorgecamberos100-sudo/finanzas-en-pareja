#!/usr/bin/env python3
"""Prepara los videos de PIBBI hechos en Muse para la app.

Uso: python3 scripts/preparar-videos-pibbi.py CARPETA_DE_VIDEOS

- Quita el fondo verde (#00FF00) y deja a PIBBI con transparencia.
- Recorta todos los clips con el MISMO cuadro (para que PIBBI no cambie de
  tamaño ni de lugar al pasar de un clip a otro), con los pies abajo.
- Guarda cada clip como WebP animado de 276×276 (3 veces los 92 px de la
  app), 20 cuadros por segundo, en public/pibbi/clips/<accion>-<n>.webp
- Escribe public/pibbi/clips/clips.json con la duración de cada clip.
- Avisa si un clip no empieza o no termina en la postura base (para que
  el cambio entre clips no brinque).

El nombre del archivo decide la acción: reposo, anotar, cuentas, leer,
sobres, metas, avisos, escuchar, foto, pensar, error o festejo.
"""
import json, os, re, shutil, subprocess, sys, tempfile, unicodedata
from PIL import Image, ImageChops

ACCIONES = ['reposo', 'anotar', 'cuentas', 'leer', 'sobres', 'metas', 'avisos', 'escuchar', 'foto', 'pensar', 'error', 'festejo']
SINONIMOS = {'idle': 'reposo', 'espera': 'reposo', 'registrar': 'anotar', 'libreta': 'anotar', 'ipad': 'cuentas', 'lentes': 'leer', 'libro': 'leer'}
LADO, FPS = 276, 16
LLAVE = 'chromakey=0x00FF00:0.17:0.07,despill=type=green:mix=0.6:expand=0.1'
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'public', 'pibbi', 'clips')

def sin_acentos(t):
    return ''.join(c for c in unicodedata.normalize('NFD', t.lower()) if unicodedata.category(c) != 'Mn')

def accion_de(nombre):
    n = sin_acentos(nombre)
    for a in ACCIONES:
        if a in n: return a
    for k, a in SINONIMOS.items():
        if k in n: return a
    return None

def correr(args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode != 0: raise SystemExit(f'ffmpeg falló en {args[-1]}:\n{r.stderr[-800:]}')
    return r.stdout

def cuadros_sin_fondo(video, carpeta, fps):
    os.makedirs(carpeta, exist_ok=True)
    correr(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'fps={fps},{LLAVE},format=rgba', os.path.join(carpeta, 'c%04d.png')])
    return sorted(os.path.join(carpeta, f) for f in os.listdir(carpeta))

def caja(png):
    a = Image.open(png).getchannel('A').point(lambda v: 255 if v > 40 else 0)
    return a.getbbox()

def main():
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    carpeta = sys.argv[1]
    videos = sorted(f for f in os.listdir(carpeta) if re.search(r'\.(mp4|mov|webm|m4v)$', f, re.I))
    if not videos: raise SystemExit('No hay videos en ' + carpeta)
    tmp = tempfile.mkdtemp()
    clips = []
    for v in videos:
        a = accion_de(v)
        if not a: print('  ? no sé qué acción es', v, '(lo salto)'); continue
        frames = cuadros_sin_fondo(os.path.join(carpeta, v), os.path.join(tmp, v), FPS)
        clips.append((a, v, frames))
    if not clips: raise SystemExit('Ningún video tiene nombre de acción')
    # Un solo cuadro para todos: la unión de donde aparece PIBBI en todos los clips
    x0 = y0 = 10**9; x1 = y1 = 0
    for _, _, frames in clips:
        for f in frames:
            b = caja(f)
            if b: x0, y0, x1, y1 = min(x0, b[0]), min(y0, b[1]), max(x1, b[2]), max(y1, b[3])
    ancho, alto = x1 - x0, y1 - y0
    lado = int(max(ancho, alto) * 1.1)
    cx = (x0 + x1) // 2
    izq, arriba = cx - lado // 2, y1 - lado + int(lado * 0.02)  # pies abajo
    os.makedirs(SALIDA, exist_ok=True)
    for f in os.listdir(SALIDA):
        if f.endswith('.webp') or f == 'clips.json': os.remove(os.path.join(SALIDA, f))
    manifiesto, cuenta = {}, {}
    for a, v, frames in clips:
        cuenta[a] = cuenta.get(a, 0) + 1
        nombre = f'{a}-{cuenta[a]}.webp'
        lista = []
        for f in frames:
            im = Image.open(f).convert('RGBA')
            lienzo = Image.new('RGBA', (lado, lado), (0, 0, 0, 0))
            lienzo.paste(im, (-izq, -arriba))
            lista.append(lienzo.resize((LADO, LADO), Image.LANCZOS))
        # ¿empieza y termina en la postura base? (compara el primer y último cuadro)
        dif = ImageChops.difference(lista[0], lista[-1]).getchannel('A').point(lambda v: 255 if v > 60 else 0)
        borde = (dif.histogram()[255] / (LADO * LADO)) * 100
        lista[0].save(os.path.join(SALIDA, nombre), save_all=True, append_images=lista[1:], duration=int(1000 / FPS), loop=0, quality=68, method=6, lossless=False)
        ms = len(lista) * int(1000 / FPS)
        manifiesto.setdefault(a, []).append({'src': f'/pibbi/clips/{nombre}', 'ms': ms})
        kb = os.path.getsize(os.path.join(SALIDA, nombre)) // 1024
        aviso = '' if borde < 1.5 else f'  ← el final no coincide con el inicio ({borde:.1f}% distinto); puede brincar al cambiar'
        print(f'  {nombre}: {ms / 1000:.1f} s, {kb} KB{aviso}')
    if 'reposo' not in manifiesto: print('  ! falta un clip de reposo: sin él la app sigue con la imagen fija')
    with open(os.path.join(SALIDA, 'clips.json'), 'w') as fh: json.dump(manifiesto, fh, ensure_ascii=False, indent=1)
    shutil.rmtree(tmp)
    print('Listo:', ', '.join(f'{k} ({len(v)})' for k, v in manifiesto.items()))

if __name__ == '__main__':
    main()
