"""Icônes du pitch : emojis Apple Color Emoji rendus en PNG transparents (captures/icones/).

    uv run --with pillow python icones.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, 'captures', 'icones')
EMOJIS = {
    'ski': '⛷️', 'voiture': '\U0001f697', 'ferry': '⛴️', 'famille': '\U0001f46a',
    'lit': '\U0001f6cf️', 'mail': '\U0001f4e9', 'reflexion': '\U0001f914', 'boussole': '\U0001f9ed', 'poisson': '\U0001f41f',
    'page': '\U0001f4c4', 'regle': '\U0001f4d0', 'ecole': '\U0001f3eb', 'feu': '\U0001f525', 'interdit': '\U0001f6ab', 'crayon': '✏️',
    'carre': '⬛', 'carte': '\U0001f5fa️', 'navire': '\U0001f6a2', 'puzzle': '\U0001f9e9', 'bulle': '\U0001f4ac', 'vague': '\U0001f30a',
    'photo': '\U0001f4f8', 'parking': '\U0001f17f️', 'voix': '\U0001f50a', 'telephone': '\U0001f4f1', 'ok': '✅', 'masque': '\U0001f3ad',
    'fusee': '\U0001f680', 'clap': '\U0001f3ac', 'megaphone': '\U0001f4e2', 'outils': '\U0001f6e0️', 'prise': '\U0001f50c', 'base': '\U0001f5c4️',
    'qr': '\U0001f533', 'horsligne': '\U0001f4f4', 'cube': '\U0001f9ca', 'pin': '\U0001f4cd', 'globe': '\U0001f30d', 'paquet': '\U0001f4e6',
    'loupe': '\U0001f50d', 'cle': '\U0001f511', 'meteo': '\U0001f326️', 'ascenseur': '\U0001f6d7', 'coche': '✔️',
}
police = ImageFont.truetype('/System/Library/Fonts/Apple Color Emoji.ttc', 160)
os.makedirs(SORTIE, exist_ok=True)
for nom, e in EMOJIS.items():
    im = Image.new('RGBA', (320, 220), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((10, 10), e, font=police, embedded_color=True)
    bb = im.getbbox()
    im = im.crop(bb)
    cote = max(im.size)
    carre = Image.new('RGBA', (cote, cote), (0, 0, 0, 0))
    carre.paste(im, ((cote - im.size[0]) // 2, (cote - im.size[1]) // 2))
    carre.save(os.path.join(SORTIE, nom + '.png'))

# La famille : quatre emojis côte à côte (la séquence ZWJ n'est pas assemblée par Pillow).
membres = []
for e in ['\U0001f469', '\U0001f468', '\U0001f467', '\U0001f466']:
    im = Image.new('RGBA', (200, 200), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((10, 10), e, font=police, embedded_color=True)
    membres.append(im.crop(im.getbbox()))
grands, petits = [m.resize((150, 150)) for m in membres[:2]], [m.resize((110, 110)) for m in membres[2:]]
fam = Image.new('RGBA', (300, 300), (0, 0, 0, 0))
fam.paste(grands[0], (10, 40), grands[0]); fam.paste(grands[1], (140, 40), grands[1])
fam.paste(petits[0], (45, 170), petits[0]); fam.paste(petits[1], (150, 170), petits[1])
fam.crop(fam.getbbox()).save(os.path.join(SORTIE, 'famille.png'))

# Le QR : un pictogramme dessiné (motif fixe, pas un vrai code), marine sur blanc arrondi.
import random
random.seed(7)
n, k = 21, 12
qr = Image.new('RGBA', (n * k + 40, n * k + 40), (0, 0, 0, 0))
d = ImageDraw.Draw(qr)
d.rounded_rectangle([0, 0, n * k + 39, n * k + 39], radius=28, fill=(255, 255, 255, 255), outline=(220, 224, 236, 255), width=4)
def mod(i, j): d.rectangle([20 + j * k, 20 + i * k, 20 + j * k + k - 1, 20 + i * k + k - 1], fill=(37, 43, 106, 255))
oeil = lambda i, j: [mod(i + a, j + b) for a in range(7) for b in range(7) if a in (0, 6) or b in (0, 6) or (2 <= a <= 4 and 2 <= b <= 4)]
for i, j in [(0, 0), (0, 14), (14, 0)]: oeil(i, j)
for i in range(n):
    for j in range(n):
        if (i < 8 and j < 8) or (i < 8 and j > 12) or (i > 12 and j < 8): continue
        if random.random() < 0.45: mod(i, j)
qr.save(os.path.join(SORTIE, 'qr.png'))
print(len(EMOJIS), 'icônes')
