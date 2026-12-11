#!/usr/bin/env python3
"""Construit le deck du pitch (5 min) dans DeckCraft, aux couleurs de Corsica Ferries.

    python3 construire_deck.py            # écrit commandes.txt puis pitch-corsica-ferries.deckcraft / .pptx / .pdf

Déroulé (8 slides, 00 à 07) : slide d'attente (logos), l'accroche du ski, aujourd'hui (trois images), notre réponse
(le référentiel IMDF), démo 1 (l'atelier), démo 2 (du mail à la cabine), la stack, le sketch « Libérez les cabines ! ».
Un second PDF, pitch-captures-secours, garde les captures de l'atelier, de la web app et du mobile si une démo ne passe pas.
Icônes : emojis rendus en PNG par icones.py (captures/icones/).

Système : diapo 960×540 pt, marges 48, grille 12 colonnes de 57,33 + gouttières 16 (brand-math grid).
Couleurs relevées dans le CSS de corsica-ferries (docs/recherche/entreprise-et-charte.md) :
marine #252B6A, jaune #FFED00, gris bleuté #DCE0EC, fond #F1F3F8 ; texte secondaire #5A5F8C (6,1:1 sur blanc).
Le jaune ne porte jamais de texte sur fond clair (1,2:1) : seulement sur marine (10,6:1) ou en aplat avec texte marine.
Échelle typographique 14 × 1,333 : 8 / 10,5 / 14 / 18,5 / 25 / 33 / 44. Police Montserrat (SIL OFL).

Captures facultatives, prises si elles existent :
- captures/mobile/{accueil-a-bord,guidage-plan,guidage-etapes,guidage-ar}.png : la nouvelle app mobile ;
- captures/07-meteo.png : la pastille « mer du jour » de la web app ;
- video/atelier.mp4 : la vidéo de secours de la démo de l'atelier (slide 4) ;
- video/simulation-fac.mp4 : la vidéo de secours du parcours passager (slide 5).
"""
import json, os, re, subprocess, sys

ICI = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(ICI, '..', '..'))
CAP = os.path.join(ICI, 'captures')
MOB = os.path.join(CAP, 'mobile')
UX = os.path.join(APP, 'docs', 'etude-ux', 'captures')
VIDEO = os.path.join(ICI, 'video', 'simulation-fac.mp4')
VIDEO_ATELIER = os.path.join(ICI, 'video', 'atelier.mp4')
LOGO = os.path.join(APP, 'front', 'src', 'assets', 'brand', 'corsica-ferries-logo.png')

MARINE, JAUNE, GRIS, FOND, BLANC, SECOND, NUIT = '#252B6A', '#FFED00', '#DCE0EC', '#F1F3F8', '#FFFFFF', '#5A5F8C', '#1A1F52'
M, W, H = 48, 960, 540
F, FB, FX = 'Montserrat', 'Montserrat', 'Montserrat ExtraBold'
TOTAL = 7
EQUIPE = [('Lysandre-Ange', 'Licence 3'), ('Mohamed', 'Master 1'), ('Mélissa', 'Master 2'), ('Mehdi', 'Master 1')]

cmds = []
def c(cid, **p):
    cmds.append(cid + ('=' + json.dumps(p, ensure_ascii=False) if p else ''))

def fr(t):
    """Typographie française : espace insécable avant : ; ? ! et dans les guillemets, apostrophe courbe."""
    t = re.sub(r' ([:;?!])', '\u00a0\\1', t)
    return t.replace('« ', '«\u00a0').replace(' »', '\u00a0»').replace("'", '\u2019')

def taille(path):
    out = subprocess.run(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', path], capture_output=True, text=True).stdout
    v = [int(l.split(':')[1]) for l in out.splitlines() if 'pixel' in l]
    return v[0], v[1]

def texte(x, y, w, h, t, size=14, color=MARINE, font=F, bold=False, align='left', anchor='top', ls=None, spacing=None, caps=False):
    if anchor == 'middle':
        # Le rendu ignore le centrage vertical d'une zone de texte : on place le bloc nous-mêmes (lignes explicites).
        th = (t.count('\n') + 1) * size * 1.2 * (ls or 1)
        y, h, anchor = y + (h - th) / 2, th + 4, 'top'
    c('insert.textBox', rect=[x, y, w, h], text=fr(t))
    c('format.margins', left=0, top=0, right=0, bottom=0)
    c('format.autofit', mode='none')
    c('format.font', family=font)
    c('format.size', size=size)
    c('format.color', color=color)
    c('format.bold', on=bold)
    c('format.align', align=align)
    c('format.anchor', anchor=anchor)
    if ls: c('format.lineSpacing', lines=ls)
    if spacing is not None: c('format.spacing', pt=spacing)
    if caps: c('format.caps', caps='all')

def boite(x, y, w, h, fill, line=None, preset='rect', lw=1):
    c('shape.insert', preset=preset, rect=[x, y, w, h])
    c('shape.fill', color=fill) if fill else c('shape.fill', none=True)
    c('shape.line', color=line, width=lw) if line else c('shape.line', none=True)

def image(path, x, y, w, h, ombre=False, cadre=None, ancre='ctr', garder=0.5):
    """Image en mode « couvrir » : recadrée pour remplir exactement la boîte."""
    iw, ih = taille(path)
    c('insert.picture', path=path, rect=[x, y, w, h])
    ri, rb = iw / ih, w / h
    if abs(ri - rb) > 0.005:
        if ri > rb:  # trop large : on rogne les côtés
            k = 1 - rb / ri
            c('picture.crop', left=k * garder, right=k * (1 - garder))
        else:        # trop haute : on rogne le bas (ou haut et bas)
            k = 1 - ri / rb
            c('picture.crop', top=0 if ancre == 'haut' else k / 2, bottom=k if ancre == 'haut' else k / 2)
        c('shape.setBounds', x=x, y=y, w=w, h=h)
    if cadre: c('shape.line', color=cadre, width=1)
    if ombre: c('shape.effects', shadow={'color': '#0B1030', 'blur': 18, 'dist': 6, 'dir': 90}, shadowProps={'transparency': 0.72})

def forme_texte(x, y, w, h, t, fill, size, color, line=None, bold=True, font=FB, align='left', pad=12, spacing=None, caps=False):
    """Texte porté par la forme elle-même : centrage vertical fiable."""
    c('shape.insert', preset='rect', rect=[x, y, w, h], text=fr(t))
    c('shape.fill', color=fill)
    c('shape.line', color=line, width=1) if line else c('shape.line', none=True)
    c('format.margins', left=pad, top=0, right=pad, bottom=0)
    c('format.autofit', mode='none')
    c('format.font', family=font); c('format.size', size=size); c('format.color', color=color); c('format.bold', on=bold)
    c('format.align', align=align); c('format.anchor', anchor='middle')
    if spacing is not None: c('format.spacing', pt=spacing)
    if caps: c('format.caps', caps='all')

def cartouche(x, y, t, fond=JAUNE, encre=MARINE):
    w = round(20 + len(t) * 7.4)
    forme_texte(x, y, w, 18, t.upper(), fond, 8.5, encre, pad=10, spacing=1.2)
    return w

def entete(kicker, titre, sombre=False, titre_size=25):
    cartouche(M, 36, kicker)
    texte(M, 64, 864, 70, titre, size=titre_size, color=BLANC if sombre else MARINE, font=FB, bold=True, ls=1.05)

def pied(n, sombre=False):
    col = GRIS if sombre else SECOND
    texte(M, 514, 600, 12, 'Équipe PNJ · Hackathon Université de Corse 2026 · projet étudiant, non officiel', size=7.5, color=col)
    texte(W - M - 60, 514, 60, 12, f'{n:02d} / {TOTAL}', size=7.5, color=col, align='right', bold=True)

def diapo(fond, notes):
    c('slide.new', layout='blank')
    c('design.background', color=fond)
    c('slide.notes', text=notes)

def fleche(x1, y1, x2, y2, col=MARINE, w=1.5):
    c('shape.freeform', points=[[x1, y1], [x2, y2]])
    c('shape.line', color=col, width=w, tail='triangle')

def puce(x, y, n, t, b, w=190, tsize=12, bsize=10, bh=70):
    """Point numéroté : carré jaune, titre, explication."""
    boite(x, y, 22, 22, JAUNE)
    texte(x, y, 22, 22, str(n), size=11, color=MARINE, font=FX, align='center', anchor='middle')
    texte(x + 34, y + 2, w, 20, t, size=tsize, color=MARINE, font=FB, bold=True)
    texte(x + 34, y + 24, w, bh, b, size=bsize, color=SECOND, ls=1.35)

# Les nouvelles captures de l'app mobile (guidage façon GPS) remplacent celles de l'étude UX dès qu'elles existent.
NEUFS = [('accueil-a-bord.png', 'Où êtes-vous garé ?'), ('guidage-plan.png', 'Le plan, la consigne'), ('guidage-etapes.png', 'Toutes les étapes')]
TROIS_NEUFS = MOBILE_NEUF = all(os.path.exists(os.path.join(MOB, f)) for f, _ in NEUFS)
ECRANS = [(os.path.join(MOB, f), t) for f, t in NEUFS] if TROIS_NEUFS else \
         [(os.path.join(UX, f), t) for f, t in [('ma-traversee-apres.jpg', 'Carte d\'embarquement'), ('a-bord-apres.jpg', 'Cabine et voiture'),
                                                ('itineraire-apres.jpg', 'Guidage pas à pas'), ('voiture-memo-apres.jpg', 'Retour à la voiture')]]
ICONES = os.path.join(CAP, 'icones')

def icone(nom, x, y, s):
    """Emoji Apple rendu en PNG par icones.py (carré transparent)."""
    c('insert.picture', path=os.path.join(ICONES, nom + '.png'), rect=[x, y, s, s])

METEO = os.path.join(CAP, '07-meteo.png')

# ---------------------------------------------------------------- 0 · Slide d'attente
# Logos : Università di Corsica (site universita.corsica, logo 2025) et sa Fondation (brochure officielle de la Fundazione).
diapo(MARINE, """[0:00 → 0:20] SLIDE D'ATTENTE, rien d'écrit : l'accroche se dit à l'oral.
« Bon… est-ce que vous avez tous réservé vos vacances au ski ?
Vous partez en bateau, vous prenez une cabine avec votre famille.
Et trois jours avant, vous recevez le mail d'enregistrement… »""")

boite(330, 104, 300, 112, JAUNE)
image(LOGO, 330 + 32, 104 + 14.8, 236, 82.6)
texte(M, 262, 864, 14, 'Défi Corsica Ferries', size=10.5, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True, align='center')
for i, (nom, niveau) in enumerate(EQUIPE):
    x = M + 24 + i * 204
    texte(x, 300, 200, 20, nom, size=14, color=BLANC, font=FB, bold=True, align='center')
    texte(x, 322, 200, 16, niveau, size=10.5, color=GRIS, align='center')
texte(M, 372, 864, 14, 'Équipe PNJ · Hackathon de l\'Université de Corse 2026', size=10.5, color=GRIS, align='center')
boite(0, 424, W, 116, BLANC)
UNIV, FONDA = os.path.join(CAP, 'logos', 'universite-corse.png'), os.path.join(CAP, 'logos', 'fondation-universite-corse.png')
uw, uh = taille(UNIV); fw, fh = taille(FONDA)
hu, hf = 46, 62
wu, wf = round(hu * uw / uh, 1), round(hf * fw / fh, 1)
x0 = (W - (wu + 56 + wf)) / 2
image(UNIV, x0, 444 + (hf - hu) / 2, wu, hu)
boite(x0 + wu + 28, 446, 1, hf - 4, GRIS)
image(FONDA, x0 + wu + 56, 444, wf, hf)
texte(M, 518, 864, 12, 'Projet étudiant, pas une application officielle de Corsica Ferries.', size=7.5, color=SECOND, align='center')

# ---------------------------------------------------------------- 1 · L'accroche
diapo(BLANC, """[0:00 → 0:20] ACCROCHE (à l'oral, les icônes suivent).
« Bon… est-ce que vous avez tous réservé vos vacances au ski ?
Vous partez en bateau, avec la voiture. Vous prenez une cabine, en famille.
Et quelques jours avant, vous recevez le mail d'enregistrement… Quelle cabine choisir ? Et à bord, comment la trouver ? C'est le défi que nous a confié Corsica Ferries. »""")
texte(M, 52, 864, 44, "Cet hiver, direction le ski.", size=33, color=MARINE, font=FX)
recit = [('ski', 'Les vacances au ski'), ('ferry', 'En bateau, avec la voiture'), ('famille', 'Une cabine, en famille'), ('mail', "Quelques jours avant :\nle mail d'enregistrement")]
cw = 864 / 4
for i, (ic, t) in enumerate(recit):
    cx = M + cw * i + cw / 2
    icone(ic, cx - 52, 136, 104)
    texte(cx - cw / 2 + 6, 262, cw - 12, 44, t, size=13, color=MARINE, font=FB, bold=True, align='center', ls=1.2)
    if i < 3:
        fleche(cx + 70, 188, cx + cw - 70, 188, col=SECOND, w=2)
boite(M, 348, 864, 128, MARINE)
boite(M, 348, 6, 128, JAUNE)
icone('reflexion', M + 34, 378, 68)
texte(M + 126, 370, 720, 14, 'Le défi Corsica Ferries', size=9, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True)
texte(M + 126, 392, 720, 72, "Quelle cabine choisir ?\nEt à bord, comment la trouver ?", size=25, color=BLANC, font=FX, ls=1.15)
pied(1)

# ---------------------------------------------------------------- 2 · Aujourd'hui
diapo(FOND, """[0:20 → 0:50] AUJOURD'HUI, EN TROIS IMAGES.
« Chez Corsica Ferries, il n'existe pas d'outil dédié pour tenir à jour la représentation des navires : un plan par pont, retouché à la main.
Au check-in, le passager choisit sur une vue très simplifiée du navire, avec beaucoup de défilement.
À bord, les panneaux font leur travail. Mais le QR code relié à l'app ouvre la même vue de tous les ponts, un point rouge “vous êtes ici”… et rien d'autre.
Et au garage, on lit “Poisson 4”. »""")
entete('Aujourd\'hui', 'Du bureau jusqu\'à bord, une vue simplifiée du navire.')
existant = [(os.path.join(CAP, '03-svg-trois-ponts.png'), 'haut', 'outils', 'Chez Corsica Ferries', 'Pas d\'outil dédié pour tenir à jour le plan des navires.'),
            (os.path.join(CAP, '00-aujourdhui.png'), 'ctr', 'lit', 'Au check-in', 'Une vue très simplifiée du navire, beaucoup de défilement.'),
            (os.path.join(APP, 'docs', 'fournis', 'photo-panneau-mega-serena-pont-9.jpg'), 'ctr', 'qr', 'À bord', 'Les panneaux font le job. Le QR de l\'app : la même vue, « vous êtes ici », rien d\'autre.')]
for i, (img, a, ic, t, b) in enumerate(existant):
    x = M + i * (277.33 + 16)
    image(img, x, 124, 277.33, 214, cadre=GRIS, ancre=a)
    boite(x, 350, 277.33, 4, JAUNE)
    icone(ic, x, 368, 40)
    texte(x + 52, 368, 225, 40, t, size=15, color=MARINE, font=FX, anchor='middle')
    texte(x, 420, 270, 56, b, size=11.5, color=SECOND, ls=1.3)
texte(M, 486, 864, 12, 'Plans, vidéo du check-in et photo fournis pour le défi.', size=8, color=SECOND)
pied(2)

# ---------------------------------------------------------------- 3 · Notre réponse : le référentiel IMDF
diapo(FOND, """[0:50 → 1:15] NOTRE RÉPONSE : UN RÉFÉRENTIEL.
« Notre réponse, c'est d'abord un référentiel. Chaque navire est décrit dans un format normé : IMDF, l'Indoor Mapping Data Format.
Un standard ouvert de l'OGC, créé par Apple pour les plans intérieurs, et c'est simplement du JSON.
Ponts, cabines, coursives, portes, escaliers, lieux, zones de garage, QR de bord : un navire, un fichier. Et tout le reste en est calculé :
le plan 2D et 3D, les itinéraires, le paquet hors ligne, les affiches QR. »""")
entete('Notre réponse · un référentiel', 'IMDF : un standard, un fichier par navire.')
for i, (ic, s) in enumerate([('page', 'Les SVG du check-in'), ('regle', 'Le plan du chantier'), ('ecole', 'Le relevé de la fac')]):
    y = 136 + i * 66
    boite(M, y, 210, 52, BLANC)
    icone(ic, M + 12, y + 10, 32)
    texte(M + 54, y, 150, 52, s, size=11, color=MARINE, font=FB, bold=True, anchor='middle')
fleche(264, 233, 300, 233, w=2.5)
boite(306, 124, 348, 220, MARINE)
texte(330, 138, 300, 52, 'IMDF', size=44, color=JAUNE, font=FX)
for i, (ic, s) in enumerate([('globe', 'Standard ouvert (OGC)'), ('paquet', 'Du JSON : un fichier par navire'), ('loupe', 'Ponts, cabines, portes, escaliers')]):
    y = 206 + i * 42
    icone(ic, 330, y, 28)
    texte(372, y, 270, 28, s, size=12, color=BLANC, font=FB, bold=True, anchor='middle')
fleche(660, 233, 696, 233, w=2.5)
for i, (ic, s) in enumerate([('carte', 'Le plan 2D et 3D'), ('boussole', 'Les itinéraires'), ('horsligne', 'Le paquet hors ligne'), ('qr', 'Les affiches QR')]):
    y = 124 + i * 56
    boite(702, y, 210, 46, BLANC)
    boite(702, y, 4, 46, JAUNE)
    icone(ic, 716, y + 9, 28)
    texte(754, y, 150, 46, s, size=11, color=MARINE, font=FB, bold=True, anchor='middle')
texte(M, 374, 864, 14, 'Le Mega Serena, publié', size=8.5, color=SECOND, font=FB, bold=True, spacing=1.5, caps=True)
chiffres = [('8', 'ponts'), ('432', 'cabines'), ('619', 'espaces'), ('665', 'portes'), ('34', 'QR de bord')]
for i, (n, l) in enumerate(chiffres):
    x = M + i * (864 / 5)
    boite(x, 398, 1, 70, GRIS) if i else None
    texte(x + (16 if i else 0), 398, 150, 44, n, size=33, color=MARINE, font=FX)
    texte(x + (16 if i else 0), 444, 150, 16, l, size=11, color=SECOND)
pied(3)

# ---------------------------------------------------------------- 4 · Démo 1 : l'atelier de la flotte
diapo(NUIT, """[1:15 → 2:00] DÉMO 1 · L'ATELIER, EN DIRECT (ou la vidéo de secours, d'un clic sur l'image).
1. La flotte : le Mega Serena et la fac, chacun avec ses ponts, ses cabines, ses contrôles et sa dernière version.
2. Le plan d'un pont : cliquer une cabine, voir sa fiche (type, accessibilité, provenance). Ajouter un repère QR.
3. Les contrôles : une erreur bloque la publication ; un clic ouvre l'élément fautif.
4. Publier : les différences, une note, une nouvelle version. Le site et l'app la reçoivent.
5. Exploitation : fermer un ascenseur, l'itinéraire sans marches est recalculé.
Phrase clé : « Un nouveau navire, c'est un plan à saisir, pas une app à recoder. »""")
cartouche(M, 36, 'Démo 1 · en direct')
texte(M, 62, 864, 44, 'L\'atelier de la flotte.', size=33, color=BLANC, font=FX)
vx, vy, vw, vh = M, 124, 560, 315
if os.path.exists(VIDEO_ATELIER):
    c('insert.video', path=VIDEO_ATELIER, rect=[vx, vy, vw, vh])
    c('media.options', autoplay=False, fullScreen=False)
else:
    image(os.path.join(APP, 'atelier', 'captures', '2-plan-pont-7.png'), vx, vy, vw, vh, cadre='#3A4185', ancre='haut')
gestes = [('navire', 'La flotte', 'Le Mega Serena et la fac'), ('crayon', 'Éditer un pont', 'Cabines, portes, QR'),
          ('ok', 'Contrôler', 'Une erreur bloque'), ('paquet', 'Publier', 'Une version pour le site et l\'app'),
          ('ascenseur', 'Exploiter', 'Ascenseur fermé : itinéraire recalculé')]
for i, (ic, t, b) in enumerate(gestes):
    y = 124 + i * 64
    icone(ic, 640, y + 6, 40)
    texte(692, y + 4, 220, 20, t, size=14, color=BLANC, font=FB, bold=True)
    texte(692, y + 26, 220, 30, b, size=10.5, color=GRIS, ls=1.25)
boite(M, 454, 864, 42, JAUNE)
texte(M + 20, 454, 830, 42, 'Un nouveau navire : un plan à saisir, pas une app à recoder.', size=15, color=MARINE, font=FX, anchor='middle')
pied(4, sombre=True)

# ---------------------------------------------------------------- 5 · Démo 2 : du mail à la cabine
diapo(NUIT, """[2:00 → 4:05] DÉMO 2 · LE PARCOURS PASSAGER, EN DIRECT (pilote : la démo, Mehdi parle).
1. Le mail de la réservation FAMILLE-001 → la page du choix de cabine. Le conseiller est déjà ouvert : il annonce la mer prévue pour la traversée et demande « Êtes-vous sensible au mal de mer ? » (si la mer est calme ce jour-là, il le dit et pose la question plus loin). Répondre oui : le plan va sur une cabine au milieu du navire, loin des bords.
2. Dire pourquoi : la 2D pour choisir (tout le pont d'un coup d'œil), la 3D pour se représenter. Ouvrir les photos de la cabine. Continuer, valider.
3. L'iPhone en mode avion : « Où êtes-vous garé ? » → Garage 3A, puis « Aller à ma cabine ».
4. Le guidage comme un GPS : le plan, le tracé, la voix ; un QR au palier pour se recaler ; la réalité augmentée en option.
La fac joue le navire : l'écran l'indique. En cas de souci : le PDF « captures de secours ».""")
cartouche(M, 36, 'Démo 2 · en direct')
texte(M, 62, 864, 44, 'Du mail à la cabine.', size=33, color=BLANC, font=FX)
vx, vy, vw, vh = M, 124, 600, 337.5
if os.path.exists(VIDEO):
    c('insert.video', path=VIDEO, rect=[vx, vy, vw, vh])
    c('media.options', autoplay=False, fullScreen=False)
else:
    boite(vx, vy, vw, vh, MARINE, line='#3A4185')
    parcours = [('mail', 'Le mail, puis le choix de cabine', 'Le plan en 2D et en 3D, les photos.'),
                ('vague', 'Le conseiller et la mer du jour', 'Mal de mer ? Une cabine au milieu du navire.'),
                ('parking', 'À bord, l\'iPhone en mode avion', '« Où êtes-vous garé ? », puis la cabine.'),
                ('boussole', 'Le guidage, comme un GPS', 'Le plan, le tracé, la voix : cabine 8014.')]
    for i, (ic, t, b) in enumerate(parcours):
        y = vy + 26 + i * 76
        icone(ic, vx + 28, y, 48)
        texte(vx + 96, y + 1, 480, 22, t, size=15, color=BLANC, font=FB, bold=True)
        texte(vx + 96, y + 27, 480, 20, b, size=11, color=GRIS)
rx = 672
texte(rx, 124, 240, 16, 'Ce que joue la fac', size=9, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True)
roles = [('Entrée du bâtiment', 'Garage 3A'), ('Salle du R+2', 'Cabine 8014'), ('Amphithéâtre', 'Restaurant Dolce Vita'), ('Affiches aux paliers', 'QR « Scan & Go »')]
for i, (a, b) in enumerate(roles):
    y = 152 + i * 62
    boite(rx, y, 240, 1, '#3A4185')
    texte(rx, y + 10, 240, 14, a, size=10, color=GRIS)
    texte(rx, y + 27, 240, 20, '→ ' + b, size=13.5, color=BLANC, font=FB, bold=True)
texte(rx, 412, 240, 40, 'Un bandeau « Démonstration » le signale à l\'écran.', size=10, color=GRIS, ls=1.35)
pied(5, sombre=True)

# ---------------------------------------------------------------- 6 · Comment c'est fait
diapo(BLANC, """[4:05 → 4:30] LA STACK.
« Trois applis, une API, et le référentiel au milieu. La web app se branche dans votre tunnel. L'app mobile est en React Native, comme la vôtre, avec un module Swift pour ARKit et les capteurs.
Disponibilités et réservations restent chez vous : notre API simule votre contrat. La météo vient de l'open data. »""")
entete('Comment c\'est fait', 'Trois applis, une API, sur votre existant.')
def noeud(x, y, w, h, titre, sous, style):
    fill, line, ct, cs = {'existant': (FOND, SECOND, MARINE, SECOND), 'nous': (MARINE, None, BLANC, GRIS), 'api': (JAUNE, None, MARINE, MARINE), 'ouvert': (BLANC, MARINE, MARINE, SECOND)}[style]
    boite(x, y, w, h, fill, line=line)
    texte(x + 12, y + 10, w - 24, 16, titre, size=11.5, color=ct, font=FB, bold=True)
    texte(x + 12, y + 29, w - 24, h - 32, sous, size=8.5, color=cs, ls=1.25)
texte(M, 124, 200, 12, 'Existant Corsica Ferries', size=7.5, color=SECOND, font=FB, bold=True, spacing=1.2, caps=True)
texte(330, 124, 240, 12, 'Ce qu\'on a construit', size=7.5, color=SECOND, font=FB, bold=True, spacing=1.2, caps=True)
noeud(M, 142, 200, 56, 'Tunnel de réservation', 'Site + moteur GWT', 'existant')
noeud(M, 274, 200, 56, 'App Corsica Ferries', 'React Native', 'existant')
noeud(330, 142, 230, 56, 'Web app', 'React · TypeScript · Three.js', 'nous')
noeud(330, 274, 230, 56, 'App mobile', 'React Native · Swift (ARKit)', 'nous')
noeud(680, 208, 232, 56, 'API', 'FastAPI · SQLite', 'api')
noeud(680, 324, 232, 50, 'Atelier de la flotte', 'Back-office des navires', 'nous')
noeud(680, 124, 232, 50, 'Open-Meteo', 'Vagues et vent, open data', 'ouvert')
fleche(248, 170, 328, 170); texte(252, 154, 80, 12, 'iframe', size=7.5, color=SECOND)
fleche(248, 302, 328, 302); texte(250, 284, 80, 12, 'mêmes écrans', size=7.5, color=SECOND)
fleche(560, 180, 678, 228); texte(604, 178, 110, 12, 'cabines', size=7.5, color=SECOND)
fleche(560, 156, 678, 149); texte(590, 140, 80, 12, 'météo', size=7.5, color=SECOND)
fleche(560, 298, 678, 246); texte(590, 288, 120, 12, 'paquet hors ligne', size=7.5, color=SECOND)
fleche(796, 322, 796, 266); texte(804, 284, 100, 12, 'publie', size=7.5, color=SECOND)
for i, (ic, t) in enumerate([('carte', '2D d\'abord, 3D en option'), ('telephone', 'Natif : capteurs, hors ligne'), ('cle', 'Vos données restent chez vous')]):
    x = M + i * (277.33 + 16)
    boite(x, 410, 277.33, 60, FOND)
    icone(ic, x + 16, 422, 36)
    texte(x + 64, 410, 205, 60, t, size=12, color=MARINE, font=FB, bold=True, anchor='middle', ls=1.2)
pied(6)

# ---------------------------------------------------------------- 7 · Le sketch : « Libérez les cabines ! »
diapo(NUIT, """[4:30 → 4:50] SKETCH, ET ON FINIT ICI. Le pote dans l'amphi, au mégaphone : « LIBÉREZ LES CABINES ! »
On fait mine de sortir de la cabine, perdus : « Bon… on est garé où ? C'est où, Poisson 4 ?? »
Momo, sur scène : « Bah… ouvre l'application. Elle te guide. » Puis : « Merci ! »""")
texte(M, 192, 640, 160, '« Libérez\nles cabines ! »', size=66, color=JAUNE, font=FX, ls=0.98)
icone('megaphone', 700, 178, 190)

# ---------------------------------------------------------------- enregistrement
def enregistrer(base, titre):
    c('slide.delete', index=0)
    c('file.properties', title=titre, author='Équipe PNJ')
    os.chdir(ICI)
    with open('commandes.txt', 'w', encoding='utf-8') as f:
        f.write('\n'.join(cmds) + '\n')
    r = subprocess.run(['deckcraft-cli', 'run', '--cmd-file', 'commandes.txt', '--save', base + '.deckcraft'], capture_output=True, text=True)
    print(r.stdout[-400:], r.stderr[-2000:])
    if r.returncode: sys.exit(r.returncode)
    for ext in ('pptx', 'pdf'):
        subprocess.run(['deckcraft-cli', 'convert', base + '.deckcraft', base + '.' + ext], check=True)
    print('ok', base, len(cmds), 'commandes')

enregistrer('pitch-corsica-ferries', 'pitch de l\'équipe PNJ')

# ================================================================ Captures de secours (PDF à part)
# Si une démo ne passe pas : l'atelier, la web app et l'app mobile en captures réelles.
cmds.clear()
TOTAL = 4
# ---------------------------------------------------------------- secours 1 · L'atelier
diapo(FOND, """[1:30 → 1:50] LE BACK-OFFICE : L'ATELIER DE LA FLOTTE.
« Ce référentiel, vos équipes le gèrent dans l'atelier : tous les navires, pont par pont, pièce par pièce.
On amorce un navire depuis ses documents, on corrige, les contrôles bloquent les erreurs, on publie une version.
Un ascenseur en panne : on le ferme, les itinéraires l'évitent tout de suite.
La preuve que ça marche pour n'importe quel navire : le bâtiment de la fac est un navire de plus dans l'atelier. »""")
entete('Le back-office · l\'atelier de la flotte', 'Tous les navires, pont par pont, pièce par pièce.')
etapes = [('Amorcer', 'depuis les documents'), ('Corriger', 'espaces, portes, QR'), ('Contrôler', 'une erreur bloque'), ('Publier', 'une version'), ('Exploiter', 'fermer un ascenseur')]
ew = (864 - 4 * 8) / 5
for i, (t, s) in enumerate(etapes):
    x = M + i * (ew + 8)
    c('shape.insert', preset='chevron' if i else 'homePlate', rect=[x, 122, ew + 6, 40])
    c('shape.fill', color=MARINE if i != 4 else JAUNE); c('shape.line', none=True)
    tx = x + (14 if i == 0 else 30)
    texte(tx, 122, ew - 34, 22, t, size=11, color=BLANC if i != 4 else MARINE, font=FB, bold=True, anchor='bottom')
    texte(tx, 144, ew - 34, 14, s, size=8, color=GRIS if i != 4 else MARINE)
caps = [('1-flotte.png', 'La flotte'), ('2-plan-pont-7.png', 'Éditer un pont'), ('3-itineraire-pmr-fermeture.png', 'Ascenseur fermé : itinéraire recalculé')]
for i, (f, t) in enumerate(caps):
    x = M + i * (277.33 + 16)
    image(os.path.join(APP, 'atelier', 'captures', f), x, 180, 277.33, 173.3, ombre=True)
    texte(x, 364, 277, 18, t, size=11, color=MARINE, font=FB, bold=True)
boite(M, 412, 864, 64, MARINE)
boite(M, 412, 6, 64, JAUNE)
icone('outils', M + 28, 424, 40)
texte(M + 88, 412, 760, 64, 'Un nouveau navire : un plan à saisir, pas une app à recoder.', size=18.5, color=BLANC, font=FX, anchor='middle')
pied(1)

# ---------------------------------------------------------------- secours 2 · Web app : voir et choisir
diapo(FOND, """[1:50 → 2:10] WEB APP · LE CHOIX DE CABINE.
« Comme aujourd'hui, le mail d'enregistrement ouvre la réservation. Ce qui change : on voit tout le navire.
Pourquoi la 2D et la 3D ? La 2D pour choisir : tout le pont d'un coup d'œil, au doigt, rapide sur téléphone. La 3D pour se représenter où est la cabine dans le navire.
Et ça se glisse dans votre tunnel de réservation, en iframe : on ne touche pas au moteur. »""")
entete('Web app · depuis le mail', 'Tout le navire sous les yeux.')
image(os.path.join(CAP, '02-choix-plan.png'), M, 124, 424, 238.5, ombre=True)
image(os.path.join(CAP, '04-vue-3d.png'), 488, 124, 424, 238.5, ombre=True)
for x, ic, t, b in [(M, 'carte', 'La 2D pour choisir', 'Tout le pont d\'un coup d\'œil, au doigt.'), (488, 'navire', 'La 3D pour se représenter', 'Où est la cabine dans le navire.')]:
    icone(ic, x, 378, 40)
    texte(x + 54, 378, 360, 20, t, size=15, color=MARINE, font=FX)
    texte(x + 54, 400, 360, 16, b, size=11, color=SECOND)
boite(M, 446, 864, 46, MARINE)
icone('puzzle', M + 18, 453, 32)
texte(M + 66, 446, 780, 46, 'Se glisse dans votre tunnel de réservation, sans toucher au moteur.', size=12.5, color=BLANC, font=FB, bold=True, anchor='middle')
pied(2)

# ---------------------------------------------------------------- secours 3 · Web app : ce qu'on ajoute
diapo(FOND, """[2:10 → 2:30] WEB APP · CE QU'ON AJOUTE.
« Et on ajoute ce qui aide vraiment à choisir. Le conseiller : quelques questions, ou une phrase — “j'ai le mal de mer, on a un chien” — et le plan montre la cabine qui convient, en disant pourquoi.
La mer du jour : la vraie prévision de votre traversée, en open data. Mer agitée ? Le conseiller propose une cabine au milieu du navire.
Et les photos de la cabine, sur ordinateur comme sur téléphone. »""")
entete('Web app · ce qu\'on ajoute', 'Le plan montre la cabine qui vous va.')
ajouts = [(os.path.join(CAP, '03-conseiller.png'), 'bulle', 'Le conseiller', 'Quelques questions, et le plan\nmontre la bonne cabine.', 0.82),
          (METEO if os.path.exists(METEO) else None, 'vague', 'La mer du jour', 'Mer agitée ? Une cabine\nau milieu du navire.', 0.5),
          (os.path.join(CAP, '07-photos.png'), 'photo', 'Les photos', 'La cabine en grand,\navant de choisir.', 0.5)]
for i, (img, ic, t, b, g) in enumerate(ajouts):
    x = M + i * (277.33 + 16)
    if img and os.path.exists(img):
        image(img, x, 124, 277.33, 214, ombre=True, garder=g)
    else:
        boite(x, 124, 277.33, 214, BLANC, line=GRIS)
        texte(x, 124, 277.33, 214, 'Capture à venir', size=10, color=SECOND, align='center', anchor='middle')
    boite(x, 352, 277.33, 4, JAUNE)
    icone(ic, x, 372, 44)
    texte(x + 58, 372, 220, 22, t, size=16, color=MARINE, font=FX)
    texte(x + 58, 398, 220, 40, b, size=11, color=SECOND, ls=1.3)
pied(3)

# ---------------------------------------------------------------- secours 4 · App mobile : à bord
diapo(FOND, """[2:30 → 2:50] APP MOBILE · À BORD.
« Le jour J, la cabine choisie sur le site est déjà dans l'app, et elle marche sans réseau, en mode avion.
On arrive au garage : on note où on est garé, puis “Aller à ma cabine”. Le guidage s'ouvre comme un GPS : le vrai plan, le tracé, la consigne en grand, la voix.
Un QR au palier pour se recaler, la réalité augmentée si on veut, et le matin, retour à la voiture.
C'est du React Native, comme votre app : l'onglet “À bord” s'y intègre. »""")
entete('App mobile · à bord, sans réseau', 'Du garage à la cabine, comme un GPS.')
if TROIS_NEUFS:
    pw, ph = 170, 318
    gap = (560 - 3 * pw) / 2
    for i, (f, t) in enumerate(ECRANS):
        x = M + i * (pw + gap)
        image(f, x, 118, pw, ph, ombre=True, cadre=GRIS, ancre='haut')
        texte(x - 10, 446, pw + 20, 18, t, size=11, color=MARINE, font=FB, bold=True, align='center')
    for i, (ic, t) in enumerate([('parking', 'Où êtes-vous garé ?'), ('carte', 'Le vrai plan, le tracé'), ('voix', 'La voix qui guide'),
                                 ('qr', 'Un QR pour se recaler'), ('telephone', 'Réalité augmentée'), ('horsligne', 'En mode avion')]):
        y = 124 + i * 54
        icone(ic, 648, y, 36)
        texte(698, y, 214, 36, t, size=12.5, color=MARINE, font=FB, bold=True, anchor='middle')
else:
    pw, ph = 148, 300
    gap = (864 - 4 * pw) / 3
    for i, (f, t) in enumerate(ECRANS):
        x = M + i * (pw + gap)
        image(f, x, 118, pw, ph, ombre=True, cadre=GRIS, ancre='haut')
        texte(x - 22, 430, pw + 44, 18, t, size=11, color=MARINE, font=FB, bold=True, align='center')
texte(M, 482, 864, 14, 'React Native, comme votre app · module natif Swift : ARKit et capteurs', size=9, color=SECOND)
pied(4)

enregistrer('pitch-captures-secours', 'captures de secours de l\'équipe PNJ')
print('mobile neuf' if MOBILE_NEUF else 'captures mobiles de l\'étude UX', '· météo' if os.path.exists(METEO) else '· météo à capturer',
      '· vidéo atelier' if os.path.exists(VIDEO_ATELIER) else '', '· vidéo parcours' if os.path.exists(VIDEO) else '')
