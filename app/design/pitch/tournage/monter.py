"""Montage de la démo de l'atelier : vitesses par séquence, caméra (zoom/recadrage) interpolée, titres d'étape.
Entrée : prise/brut.mp4 (1920×1080, 30 i/s). Sortie : atelier-demo.mp4."""
import math, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1920, 1080, 30
SRC = 'prise/brut.mp4'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'atelier-demo.mp4'
FONTE = '/Users/med/Developer/university/hackathon2k26/app/design/pitch/web/assets/fonts/Montserrat-800.ttf'
FONTE2 = '/Users/med/Developer/university/hackathon2k26/app/design/pitch/web/assets/fonts/Montserrat-600.ttf'

# (début, fin, vitesse, titre) en temps source
SEQ = [
    (0.6, 5.5, 1.3, '1  La flotte'),
    (6.7, 12.6, 1.5, '2  Un pont, une cabine'),
    (12.6, 18.7, 1.2, '2  Un pont, une cabine'),
    (18.7, 29.0, 1.5, '3  Poser un repère QR'),
    (29.0, 32.7, 1.1, '4  Les contrôles'),
    (32.7, 44.9, 1.6, '5  Publier une version'),
    (44.9, 56.4, 1.5, '6  Fermer un ascenseur'),
    (56.4, 62.6, 1.6, '7  L’itinéraire recalculé'),
    (62.6, 71.0, 1.1, '7  L’itinéraire recalculé'),
]
# Caméra : (t source, cx, cy, zoom) ; entre deux clés, transition douce.
CAM = [
    (0.6, 960, 540, 1.0), (1.6, 960, 540, 1.0), (2.8, 965, 400, 1.5), (4.6, 965, 400, 1.5), (5.4, 960, 540, 1.0),
    (6.7, 960, 540, 1.0), (9.6, 960, 540, 1.0), (10.6, 420, 300, 1.7), (12.4, 420, 300, 1.7),
    (13.4, 1450, 560, 1.45), (18.3, 1450, 560, 1.45),
    (19.4, 1300, 600, 1.35), (28.6, 1300, 600, 1.35),
    (29.8, 520, 400, 1.6), (32.3, 520, 400, 1.6),
    (33.6, 420, 560, 1.6), (41.4, 420, 560, 1.6), (42.4, 960, 540, 1.0), (44.5, 960, 540, 1.0),
    (45.6, 420, 560, 1.6), (56.0, 420, 560, 1.6),
    (57.0, 420, 520, 1.75), (62.8, 420, 520, 1.75),
    (63.8, 360, 660, 1.75), (66.4, 360, 660, 1.75), (67.8, 900, 600, 1.6), (71.0, 900, 600, 1.6),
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
plan = []
for s0, s1, v, titre in SEQ:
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
