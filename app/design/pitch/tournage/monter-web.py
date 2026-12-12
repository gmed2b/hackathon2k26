"""Montage de la démo de l'atelier : vitesses par séquence, caméra (zoom/recadrage) interpolée, titres d'étape.
Entrée : prise/brut.mp4 (1920×1080, 30 i/s). Sortie : atelier-demo.mp4."""
import math, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1920, 1080, 30
SRC = 'prise-web/brut.mp4'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'atelier-demo.mp4'
FONTE = '/Users/med/Developer/university/hackathon2k26/app/design/pitch/web/assets/fonts/Montserrat-800.ttf'
FONTE2 = '/Users/med/Developer/university/hackathon2k26/app/design/pitch/web/assets/fonts/Montserrat-600.ttf'

# (début, fin, vitesse, titre) en temps source
SEQ = [
    (0.5, 7.0, 2.2, '1  Le mail'),
    (7.0, 11.5, 1.5, '2  La mer du jour'),
    (11.5, 26.9, 2.0, '3  Le conseiller cabine'),
    (26.9, 42.9, 2.2, '4  Les photos de la cabine'),
    (42.9, 46.6, 2.2, '5  Le choix'),
    (46.6, 55.0, 2.0, '6  La validation'),
    (55.0, 62.6, 1.3, '6  La validation'),
]
CAM = [
    (0.5, 900, 470, 1.6), (6.6, 900, 470, 1.6),
    (7.0, 960, 540, 1.0), (7.8, 960, 540, 1.0), (8.8, 1180, 230, 2.1), (11.0, 1180, 230, 2.1),
    (12.2, 950, 560, 1.5), (26.4, 950, 560, 1.5),
    (27.6, 890, 510, 1.75), (42.4, 890, 510, 1.75),
    (43.2, 760, 560, 1.45), (46.4, 760, 560, 1.45),
    (47.4, 960, 520, 1.35), (54.6, 960, 520, 1.35),
    (55.8, 900, 540, 1.3), (62.6, 900, 540, 1.3),
]

def douce(k):
    return 0.5 - 0.5 * math.cos(math.pi * max(0, min(1, k)))

def camera(t):
    if t <= CAM[0][0]: return CAM[0][1:]
    for a, b in zip(CAM, CAM[1:]):
        if a[0] <= t <= b[0]:
            k = douce((t - a[0]) / (b[0] - a[0]))
            # interpolation du zoom en logarithme : vitesse apparente régulière
            z = math.exp(math.log(a[3]) + (math.log(b[3]) - math.log(a[3])) * k)
            return a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, z
    return CAM[-1][1:]

# Plan de sortie : pour chaque image, le temps source et le titre
import os
MULT = float(os.environ.get('VITESSE', '1'))
plan = []
for s0, s1, v, titre in SEQ:
    v = v * MULT
    n = round((s1 - s0) / v * FPS)
    for i in range(n):
        plan.append((s0 + i * v / FPS, titre, s0))
print('durée de sortie', len(plan) / FPS, 's', file=sys.stderr)

f1 = ImageFont.truetype(FONTE, 34)
debut_titre = {}

def titrer(img, titre, age):
    if age > 3.2: return img
    a = min(1, age / 0.35) * (1 if age < 2.7 else max(0, (3.2 - age) / 0.5))
    num, texte = titre.split('  ', 1)
    calque = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(calque)
    x, y = 56, H - 120
    tw = d.textlength(texte, font=f1)
    d.rounded_rectangle((x, y, x + 64 + 24 + tw + 30, y + 64), radius=14, fill=(37, 43, 106, int(235 * a)))
    d.rounded_rectangle((x + 8, y + 8, x + 56, y + 56), radius=10, fill=(255, 237, 0, int(255 * a)))
    d.text((x + 32, y + 32), num, font=f1, fill=(37, 43, 106, int(255 * a)), anchor='mm')
    d.text((x + 76, y + 32), texte, font=f1, fill=(255, 255, 255, int(255 * a)), anchor='lm')
    return Image.alpha_composite(img.convert('RGBA'), calque).convert('RGB')

dec = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                        '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], stdin=subprocess.PIPE)
idx, cur = -1, None
titre_prec, t_titre = None, 0
for k, (ts, titre, s0) in enumerate(plan):
    cible = round(ts * FPS)
    while idx < cible:
        buf = dec.stdout.read(W * H * 3)
        if len(buf) < W * H * 3: break
        cur = Image.frombytes('RGB', (W, H), buf); idx += 1
    cx, cy, z = camera(ts)
    w, h = W / z, H / z
    cx = min(max(cx, w / 2), W - w / 2); cy = min(max(cy, h / 2), H - h / 2)
    img = cur if z <= 1.001 else cur.transform((W, H), Image.EXTENT, (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2), Image.BICUBIC)
    if titre != titre_prec: t_titre, titre_prec = k / FPS, titre
    img = titrer(img, titre, k / FPS - t_titre)
    enc.stdin.write(img.tobytes())
enc.stdin.close(); enc.wait(); dec.kill()
print('ok', OUT, file=sys.stderr)
