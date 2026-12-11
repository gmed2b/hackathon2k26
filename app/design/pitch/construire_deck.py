#!/usr/bin/env python3
"""Construit le deck du pitch (5 min) dans DeckCraft, aux couleurs de Corsica Ferries.

    python3 construire_deck.py            # écrit commandes.txt puis pitch-corsica-ferries.deckcraft / .pptx / .pdf

Déroulé (13 slides, 00 à 12) : titre neutre, le défi, l'existant (passager puis Corsica Ferries), notre réponse
(le référentiel IMDF et l'atelier), la web app, l'app mobile, la stack, le bilan, la démo en direct, la fin.

Système : diapo 960×540 pt, marges 48, grille 12 colonnes de 57,33 + gouttières 16 (brand-math grid).
Couleurs relevées dans le CSS de corsica-ferries (docs/recherche/entreprise-et-charte.md) :
marine #252B6A, jaune #FFED00, gris bleuté #DCE0EC, fond #F1F3F8 ; texte secondaire #5A5F8C (6,1:1 sur blanc).
Le jaune ne porte jamais de texte sur fond clair (1,2:1) : seulement sur marine (10,6:1) ou en aplat avec texte marine.
Échelle typographique 14 × 1,333 : 8 / 10,5 / 14 / 18,5 / 25 / 33 / 44. Police Montserrat (SIL OFL).

Captures facultatives, prises si elles existent :
- captures/mobile/{accueil-a-bord,guidage-plan,guidage-etapes,guidage-ar}.png : la nouvelle app mobile ;
- captures/07-meteo.png : la pastille « mer du jour » de la web app ;
- video/simulation-fac.mp4 : la vidéo de secours de la démo (slide 11).
"""
import json, os, re, subprocess, sys

ICI = os.path.dirname(os.path.abspath(__file__))
APP = os.path.abspath(os.path.join(ICI, '..', '..'))
CAP = os.path.join(ICI, 'captures')
MOB = os.path.join(CAP, 'mobile')
UX = os.path.join(APP, 'docs', 'etude-ux', 'captures')
VIDEO = os.path.join(ICI, 'video', 'simulation-fac.mp4')
LOGO = os.path.join(APP, 'front', 'src', 'assets', 'brand', 'corsica-ferries-logo.png')

MARINE, JAUNE, GRIS, FOND, BLANC, SECOND, NUIT = '#252B6A', '#FFED00', '#DCE0EC', '#F1F3F8', '#FFFFFF', '#5A5F8C', '#1A1F52'
M, W, H = 48, 960, 540
F, FB, FX = 'Montserrat', 'Montserrat', 'Montserrat ExtraBold'
TOTAL = 13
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
ECRANS_NEUFS = [('accueil-a-bord.png', 'Où êtes-vous garé ?\npuis « Aller à ma cabine »'),
                ('guidage-plan.png', 'Le vrai plan, le tracé,\nla consigne en grand'),
                ('guidage-etapes.png', 'Toutes les étapes,\net la voix qui guide'),
                ('guidage-ar.png', 'Réalité augmentée :\nla flèche dans la caméra')]
MOBILE_NEUF = all(os.path.exists(os.path.join(MOB, f)) for f, _ in ECRANS_NEUFS)
ECRANS = [(os.path.join(MOB, f), t) for f, t in ECRANS_NEUFS] if MOBILE_NEUF else \
         [(os.path.join(UX, f), t) for f, t in [('ma-traversee-apres.jpg', 'Carte d\'embarquement,\nhors ligne'),
                                                ('a-bord-apres.jpg', 'À bord : cabine\net voiture réunies'),
                                                ('itineraire-apres.jpg', 'Guidage pas à pas,\nmode sans marches'),
                                                ('voiture-memo-apres.jpg', 'Le matin, retour\nà la voiture')]]
METEO = os.path.join(CAP, '07-meteo.png')

# ---------------------------------------------------------------- 0 · Slide d'attente
diapo(MARINE, """[0:00 → 0:20] SLIDE D'ATTENTE, rien d'écrit : l'accroche se dit à l'oral.
« Bon… est-ce que vous avez tous réservé vos vacances au ski ?
Vous partez en bateau, vous prenez une cabine avec votre famille.
Et trois jours avant, vous recevez le mail d'enregistrement… »""")
boite(330, 150, 300, 112, JAUNE)
image(LOGO, 330 + 32, 150 + 14.8, 236, 82.6)
texte(M, 372, 864, 14, 'Défi Corsica Ferries', size=10.5, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True, align='center')
for i, (nom, niveau) in enumerate(EQUIPE):
    x = M + 24 + i * 204
    texte(x, 410, 200, 20, nom, size=14, color=BLANC, font=FB, bold=True, align='center')
    texte(x, 432, 200, 16, niveau, size=10.5, color=GRIS, align='center')
texte(M, 478, 864, 14, 'Équipe PNJ · Hackathon de l\'Université de Corse 2026', size=10.5, color=GRIS, align='center')
texte(M, 514, 864, 12, 'Projet étudiant, pas une application officielle de Corsica Ferries.', size=7.5, color=GRIS, align='center')

# ---------------------------------------------------------------- 1 · Le défi
diapo(FOND, """[0:10 → 0:30] LE DÉFI.
« Corsica Ferries nous a posé deux problèmes. À J-7, au check-in, le passager choisit sa cabine sur un plan pont par pont, sans se représenter où elle se trouve.
Une fois à bord, il a du mal à la trouver, comme les restaurants, la zone chiens ou son garage.
On nous demandait de partir des plans pour construire une base exploitable, une API, et une app qui s'intègre à l'existant sans le reconstruire. »""")
entete('Le défi', 'Choisir sa cabine en connaissance de cause,\npuis la trouver à bord.')
moments = [('1 · Au check-in, à J-7', 'Choisir sans se représenter', 'Un plan en 2D, pont par pont. Près des escaliers ? Loin du bruit ? Proche du restaurant ? On ne le voit pas.'),
           ('2 · À bord', 'Se repérer', 'Trouver sa cabine, les restaurants, la zone chiens, son garage. Sans repère clair, on demande son chemin.')]
for i, (k, t, b) in enumerate(moments):
    x = M + i * (424 + 16)
    boite(x, 150, 424, 150, BLANC)
    boite(x, 150, 5, 150, JAUNE)
    texte(x + 24, 166, 380, 14, k, size=8.5, color=SECOND, font=FB, bold=True, spacing=1.2, caps=True)
    texte(x + 24, 188, 380, 26, t, size=18.5, color=MARINE, font=FX)
    texte(x + 24, 222, 380, 70, b, size=11, color=MARINE, ls=1.35)
texte(M, 322, 864, 14, 'Ce qui nous est demandé', size=8.5, color=SECOND, font=FB, bold=True, spacing=1.5, caps=True)
demandes = ['Une base de données tirée des plans du navire', 'Une API, avec une API simulée des cabines', 'Visualiser le navire : 2D ou 3D, à justifier',
            'Choisir sa cabine, seul ou avec une aide', 'Se repérer à bord, par exemple avec des QR codes', 'S\'intégrer au moteur GWT et à l\'app, sans les reconstruire']
for i, d in enumerate(demandes):
    x = M + (i % 3) * (277.33 + 16)
    y = 344 + (i // 3) * 64
    boite(x, y, 277.33, 52, BLANC, line=GRIS)
    boite(x, y, 4, 52, MARINE)
    texte(x + 18, y, 250, 52, d, size=10.5, color=MARINE, font=FB, bold=True, anchor='middle', ls=1.25)
texte(M, 478, 864, 14, 'Dossier du défi remis le 10/12/2026.', size=9, color=SECOND)
pied(1)

# ---------------------------------------------------------------- 2 · Aujourd'hui, côté passager
diapo(FOND, """[0:30 → 0:50] L'EXISTANT, CÔTÉ PASSAGER.
« Aujourd'hui, à J-7, on choisit sur une portion de pont à la fois : des numéros, aucun repère. C'est votre propre vidéo.
À bord, un panneau pour tous les ponts, et dans l'app, le même plan SVG. On arrive au garage, on voit “Poisson 4”… ça veut dire quoi ?
Qui ici s'est déjà perdu sur un ferry ? » (pause, mains levées)""")
entete('Aujourd\'hui, côté passager', 'On choisit sa cabine sur un numéro,\npuis on la cherche à bord.')
image(os.path.join(CAP, '00-aujourdhui.png'), M, 150, 424, 262, cadre=GRIS)
image(os.path.join(APP, 'docs', 'fournis', 'photo-panneau-mega-serena-pont-9.jpg'), 488, 150, 424, 262, cadre=GRIS)
texte(M, 422, 424, 40, 'À J-7 : une portion de pont à la fois, des numéros, aucun repère.', size=12, color=MARINE, font=FB, bold=True, ls=1.2)
texte(M, 456, 424, 14, 'Vidéo du choix de cabine actuel, fournie pour le défi.', size=9, color=SECOND)
texte(488, 422, 424, 40, 'À bord : un panneau pour tous les ponts.', size=12, color=MARINE, font=FB, bold=True, ls=1.2)
texte(488, 456, 424, 14, 'Mega Serena, pont 9. Photo fournie pour le défi.', size=9, color=SECOND)
texte(M, 482, 864, 22, '« Poisson 4 », ça veut dire quoi ?', size=18.5, color=MARINE, font=FX)
pied(2)

# ---------------------------------------------------------------- 3 · Aujourd'hui, côté Corsica Ferries
diapo(BLANC, """[0:50 → 1:10] L'EXISTANT, CÔTÉ CORSICA FERRIES.
« Ce qu'on nous a fourni : un SVG par pont, noir sur blanc, dessiné à la main. 432 rectangles, pas de type de cabine, les escaliers en commentaire, aucun restaurant, aucun garage.
Votre mentor nous l'a dit : c'est immaintenable. Gérer toutes les cabines du Mega Serena, votre dernier navire, c'est un enfer.
Le vrai problème n'est donc pas l'écran : ce sont les données. »""")
entete('Aujourd\'hui, côté Corsica Ferries', 'Des plans dessinés à la main,\nun fichier par pont.')
image(os.path.join(CAP, '03-svg-trois-ponts.png'), M, 144, 196, 333, cadre=GRIS)
texte(M, 484, 220, 14, 'Les SVG fournis : ponts 7, 8 et 11.', size=9, color=SECOND)
constats = [('432 cabines, des rectangles noirs', 'Aucun type : ni hublot, ni accès PMR, ni animaux acceptés dans le dessin.'),
            ('Le navire n\'y est pas', 'Escaliers et ascenseurs en commentaire. Aucun restaurant, aucune zone chiens, aucun garage.'),
            ('Trois ponts seulement', 'Les ponts 7, 8 et 11 du Mega Serena : le reste du navire n\'est décrit nulle part.'),
            ('Un changement = un dessin', 'Le check-in et l\'app reposent sur ces fichiers : tout passe par l\'éditeur de dessin.')]
for i, (t, b) in enumerate(constats):
    x = 276 + (i % 2) * (310 + 16)
    y = 144 + (i // 2) * 108
    boite(x, y, 310, 1, GRIS)
    texte(x, y + 14, 310, 20, t, size=12, color=MARINE, font=FB, bold=True)
    texte(x, y + 38, 300, 56, b, size=10, color=SECOND, ls=1.35)
boite(276, 372, 636, 105, MARINE)
boite(276, 372, 6, 105, JAUNE)
texte(300, 388, 300, 14, 'Ce que nous a dit votre mentor', size=8.5, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True)
texte(300, 410, 590, 60, 'Ces plans sont immaintenables. Gérer toutes les cabines du Mega Serena, le dernier navire de la flotte, est un enfer.', size=14, color=BLANC, font=FB, bold=True, ls=1.3)
pied(3)

# ---------------------------------------------------------------- 4 · Notre réponse : le référentiel IMDF
diapo(FOND, """[1:10 → 1:35] NOTRE RÉPONSE : UN RÉFÉRENTIEL.
« Notre réponse, c'est d'abord un référentiel. On décrit chaque navire dans un format normé : IMDF, l'Indoor Mapping Data Format.
C'est un standard ouvert de l'OGC, créé par Apple pour les plans intérieurs, et c'est simplement du JSON : du GeoJSON.
Ponts, cabines, coursives, portes, escaliers, lieux, zones de garage, QR de bord. Un navire égale un fichier, et tout le reste en est calculé :
le plan du site, vos SVG, les itinéraires, le paquet hors ligne, les affiches QR. »""")
entete('Notre réponse · un référentiel', 'Chaque navire décrit dans un standard :\nIMDF. Un fichier, tout le reste est calculé.')
texte(M, 150, 220, 12, 'Ce qu\'on avait', size=8, color=SECOND, font=FB, bold=True, spacing=1.5, caps=True)
for i, s in enumerate(['Les SVG du check-in actuel', 'Le plan général du chantier (PDF)', 'Le relevé CAO du bâtiment de la fac']):
    forme_texte(M, 170 + i * 62, 220, 48, s, BLANC, 10.5, MARINE, line=GRIS, pad=14)
fleche(272, 263, 306, 263, w=2)
boite(310, 150, 340, 312, MARINE)
texte(330, 166, 300, 40, 'IMDF', size=33, color=JAUNE, font=FX)
texte(330, 206, 300, 30, 'Indoor Mapping Data Format · standard ouvert\nde l\'OGC (20-094) · du JSON (GeoJSON)', size=9, color=GRIS, ls=1.3)
types = [('level', 'un pont'), ('unit', 'cabine, coursive, hall, escalier…'), ('opening', 'une porte'), ('relationship', 'escalier, ascenseur entre ponts'),
         ('occupant', 'restaurant, bar, boutique…'), ('section', 'zone de garage'), ('repere', 'QR « Scan & Go » (notre extension)')]
for i, (k, v) in enumerate(types):
    y = 246 + i * 29
    texte(330, y, 100, 16, k, size=10, color=JAUNE, font=FB, bold=True)
    texte(436, y, 200, 16, v, size=10, color=BLANC)
fleche(654, 306, 688, 306, w=2)
texte(692, 150, 220, 12, 'Calculé à chaque publication', size=8, color=SECOND, font=FB, bold=True, spacing=1.5, caps=True)
for i, s in enumerate(['Plan 2D du site et vos SVG', 'Itinéraires, dont sans marches', 'Paquet hors ligne du passager', 'Affiches QR des paliers', 'Export IMDF standard']):
    y = 170 + i * 58
    forme_texte(692, y, 220, 46, s, BLANC, 10.5, MARINE, line=GRIS, pad=16)
    boite(692, y, 4, 46, JAUNE)
texte(M, 478, 864, 20, 'Mega Serena publié : 8 ponts · 432 cabines · 619 espaces · 665 portes · 12 lieux · 34 QR de bord', size=11.5, color=MARINE, font=FB, bold=True)
pied(4)

# ---------------------------------------------------------------- 5 · L'atelier
diapo(FOND, """[1:35 → 1:55] LE BACK-OFFICE : L'ATELIER DE LA FLOTTE.
« Ce référentiel, vos équipes le gèrent dans l'atelier : tous les navires, pont par pont, pièce par pièce.
On amorce un navire depuis ses documents, on corrige, les contrôles bloquent les erreurs — une cabine PMR sans accès sans marche par exemple — et on publie une version.
En exploitation, un ascenseur en panne : on le ferme, les itinéraires l'évitent tout de suite.
La preuve que ça marche pour n'importe quel navire : le bâtiment de la fac est un navire de plus dans l'atelier. »""")
entete('Le back-office · l\'atelier de la flotte', 'Toute la flotte, pont par pont, pièce par pièce :\non corrige, on contrôle, on publie.')
etapes = [('Amorcer', 'depuis les documents'), ('Corriger', 'espaces, portes, QR'), ('Contrôler', 'une erreur bloque'), ('Publier', 'version immuable'), ('Exploiter', 'fermer un ascenseur')]
ew = (864 - 4 * 8) / 5
for i, (t, s) in enumerate(etapes):
    x = M + i * (ew + 8)
    c('shape.insert', preset='chevron' if i else 'homePlate', rect=[x, 146, ew + 6, 40])
    c('shape.fill', color=MARINE if i != 4 else JAUNE); c('shape.line', none=True)
    tx = x + (14 if i == 0 else 30)
    texte(tx, 146, ew - 34, 22, t, size=11, color=BLANC if i != 4 else MARINE, font=FB, bold=True, anchor='bottom')
    texte(tx, 168, ew - 34, 14, s, size=8, color=GRIS if i != 4 else MARINE)
caps = [('1-flotte.png', 'La flotte : le Mega Serena et la fac'), ('2-plan-pont-7.png', 'Éditer un pont : cabines, coursives, portes'), ('3-itineraire-pmr-fermeture.png', 'Ascenseur fermé : l\'itinéraire sans marches est recalculé')]
for i, (f, t) in enumerate(caps):
    x = M + i * (277.33 + 16)
    image(os.path.join(APP, 'atelier', 'captures', f), x, 204, 277.33, 173.3, ombre=True)
    texte(x, 386, 277, 30, t, size=9.5, color=MARINE, ls=1.3)
texte(M, 420, 864, 14, 'Ponts · cabines · coursives et halls · escaliers et ascenseurs · portes · lieux · zones de garage · QR de bord', size=10, color=SECOND, font=FB, bold=True)
boite(M, 448, 6, 46, JAUNE)
texte(M + 20, 448, 844, 46, 'Un nouveau navire : un plan à saisir, pas une app à recoder.', size=18.5, color=MARINE, font=FX, anchor='middle')
pied(5)

# ---------------------------------------------------------------- 6 · Web app : voir et choisir
diapo(FOND, """[1:55 → 2:15] WEB APP · LE CHOIX DE CABINE.
« Comme aujourd'hui, le mail d'enregistrement ouvre la réservation : trajet, passagers, catégorie payée. Rien de neuf là-dessus.
Ce qui change : on voit tout le pont, et les cabines de votre catégorie sont proposées sur le plan.
Pourquoi la 2D et la 3D ? La 2D pour choisir : tout le pont d'un coup d'œil, lisible au doigt, rapide sur téléphone. La 3D pour se représenter où est la cabine dans le navire.
Et ça se glisse dans votre tunnel GWT, en iframe : on ne touche pas au moteur. »""")
entete('Web app · à J-7, depuis le mail', 'Tout le navire sous les yeux,\npour choisir en connaissance de cause.')
image(os.path.join(CAP, '02-choix-plan.png'), M, 150, 424, 238.5, ombre=True)
image(os.path.join(CAP, '04-vue-3d.png'), 488, 150, 424, 238.5, ombre=True)
texte(M, 400, 424, 16, 'La 2D pour choisir', size=12, color=MARINE, font=FB, bold=True)
texte(M, 420, 424, 34, 'Tout le pont d\'un coup d\'œil, lisible au doigt, accessible, rapide sur téléphone.', size=10, color=SECOND, ls=1.3)
texte(488, 400, 424, 16, 'La 3D pour se représenter', size=12, color=MARINE, font=FB, bold=True)
texte(488, 420, 424, 34, 'Où est la cabine dans le navire, ponts écartés. Repli en 2D si l\'appareil ne suit pas.', size=10, color=SECOND, ls=1.3)
boite(M, 458, 864, 44, MARINE)
texte(M + 20, 458, 110, 44, 'INTÉGRATION', size=9, color=JAUNE, font=FB, bold=True, anchor='middle', spacing=1.5)
texte(M + 130, 458, 714, 44, 'Le mail ouvre la réservation, comme aujourd\'hui. Le module se glisse dans le tunnel GWT en iframe : le moteur n\'est pas touché.', size=10.5, color=BLANC, anchor='middle', ls=1.3)
pied(6)

# ---------------------------------------------------------------- 7 · Web app : ce qu'on ajoute
diapo(FOND, """[2:15 → 2:35] WEB APP · CE QU'ON AJOUTE.
« Et on ajoute ce qui aide vraiment à choisir. Le conseiller : “Besoin d'aide ?”, quelques questions ou une phrase — “j'ai le mal de mer, on a un chien” — et le plan montre les cabines qui conviennent, en disant pourquoi.
La mer du jour : la prévision réelle de votre traversée, en open data. Mer agitée ? Le conseiller propose une cabine au milieu du navire.
Et les photos de la cabine, sur ordinateur comme sur téléphone. »""")
entete('Web app · ce qu\'on ajoute', 'Un conseiller, la mer du jour, les photos :\nle plan montre la cabine qui vous va.')
ajouts = [(os.path.join(CAP, '03-conseiller.png'), 'Le conseiller', '« Besoin d\'aide ? » : des questions ou une phrase libre. Le plan met en avant les cabines qui conviennent, et dit pourquoi.', 0.82),
          (METEO if os.path.exists(METEO) else None, 'La mer du jour', 'Prévision Open-Meteo de votre traversée : vagues, vent, échelle de Douglas. Mer agitée ? Le conseiller propose le milieu du navire.', 0.5),
          (os.path.join(CAP, '07-photos.png'), 'Les photos de la cabine', 'Les photos du type de cabine, en grand, sur ordinateur comme sur téléphone, avant de choisir.', 0.5)]
for i, (img, t, b, g) in enumerate(ajouts):
    x = M + i * (277.33 + 16)
    if img and os.path.exists(img):
        image(img, x, 150, 277.33, 190, ombre=True, garder=g)
    else:
        boite(x, 150, 277.33, 190, BLANC, line=GRIS)
        texte(x, 150, 277.33, 190, 'Capture à venir', size=10, color=SECOND, align='center', anchor='middle')
    boite(x, 356, 277.33, 4, JAUNE)
    texte(x, 372, 277, 20, t, size=14, color=MARINE, font=FX)
    texte(x, 398, 270, 80, b, size=10, color=SECOND, ls=1.35)
pied(7)

# ---------------------------------------------------------------- 8 · App mobile : à bord
diapo(FOND, """[2:35 → 2:55] APP MOBILE · À BORD.
« Le jour J, la cabine choisie sur le site est déjà dans l'app, et elle marche sans réseau, en mode avion.
On arrive au garage : on note où on est garé, puis “Aller à ma cabine”. Le guidage s'ouvre comme sur un GPS : le vrai plan du navire, le tracé, la consigne en grand, la voix.
Un QR au palier pour se recaler, la réalité augmentée si on veut, et le matin, retour à la voiture.
C'est du React Native, comme votre app : l'onglet “À bord” s'y intègre. »""")
entete('App mobile · à bord, sans réseau', 'Du garage à la cabine, guidé comme\nsur un GPS, même sans réseau.')
pw, ph = 148, 300
gap = (864 - 4 * pw) / 3
for i, (f, t) in enumerate(ECRANS):
    x = M + i * (pw + gap)
    image(f, x, 140, pw, ph, ombre=True, cadre=GRIS, ancre='haut')
    texte(x - 22, 448, pw + 44, 30, t, size=9.5, color=MARINE, font=FB, bold=True, align='center', ls=1.2)
texte(M, 486, 864, 14, 'React Native, comme votre app · module natif Swift : ARKit, boussole, lecture des numéros de cabine · QR « Scan & Go » pour se recaler', size=9, color=SECOND, align='center')
pied(8)

# ---------------------------------------------------------------- 9 · Comment c'est fait
diapo(BLANC, """[2:55 → 3:15] LA STACK.
« Trois applis, une API, et le référentiel au milieu. La web app se branche dans votre tunnel GWT. L'app mobile est en React Native, comme la vôtre, avec un module Swift pour ARKit et les capteurs.
Disponibilités et réservations restent chez vous : notre API simule votre contrat, GET puis POST des cabines.
Le mobile reçoit un paquet hors ligne du navire et du passager. La météo vient de l'open data. »""")
entete('Comment c\'est fait', 'Trois applis, une API, branchées sur ce que\nCorsica Ferries a déjà.')
def noeud(x, y, w, h, titre, sous, style):
    fill, line, ct, cs = {'existant': (FOND, SECOND, MARINE, SECOND), 'nous': (MARINE, None, BLANC, GRIS), 'api': (JAUNE, None, MARINE, MARINE), 'ouvert': (BLANC, MARINE, MARINE, SECOND)}[style]
    boite(x, y, w, h, fill, line=line)
    texte(x + 12, y + 10, w - 24, 16, titre, size=11, color=ct, font=FB, bold=True)
    texte(x + 12, y + 28, w - 24, h - 32, sous, size=8.5, color=cs, ls=1.25)
texte(M, 140, 200, 12, 'Existant Corsica Ferries', size=7.5, color=SECOND, font=FB, bold=True, spacing=1.2, caps=True)
texte(330, 140, 240, 12, 'Ce qu\'on a construit', size=7.5, color=SECOND, font=FB, bold=True, spacing=1.2, caps=True)
noeud(M, 158, 200, 56, 'Tunnel de réservation', 'Site + moteur GWT (Java)', 'existant')
noeud(M, 290, 200, 56, 'App Corsica Ferries', 'React Native, onglet « À bord »', 'existant')
noeud(330, 158, 230, 56, 'Web app d\'enregistrement', 'React 19 · TypeScript · Vite · Three.js', 'nous')
noeud(330, 290, 230, 56, 'App mobile', 'Expo · React Native · module Swift (ARKit, capteurs)', 'nous')
noeud(680, 224, 232, 56, 'API', 'FastAPI · SQLite · contrat du choix de cabine', 'api')
noeud(680, 340, 232, 50, 'Atelier de la flotte', 'Back-office des navires (React)', 'nous')
noeud(680, 140, 232, 50, 'Open-Meteo (open data)', 'Prévision marine : vagues et vent', 'ouvert')
fleche(248, 186, 328, 186); texte(252, 170, 80, 12, 'iframe · postMessage', size=7, color=SECOND)
fleche(248, 318, 328, 318); texte(250, 300, 80, 12, 'mêmes écrans', size=7, color=SECOND)
fleche(560, 196, 678, 244); texte(604, 194, 110, 12, 'GET / POST cabines', size=7, color=SECOND)
fleche(560, 172, 678, 165); texte(590, 156, 80, 12, 'météo', size=7, color=SECOND)
fleche(560, 314, 678, 262); texte(590, 304, 120, 12, 'paquet hors ligne · ETag', size=7, color=SECOND)
fleche(796, 338, 796, 282); texte(804, 300, 100, 12, 'publie /flotte', size=7, color=SECOND)
boite(M, 412, 864, 1, GRIS)
pq = [('2D d\'abord, 3D en option', 'Lisible et rapide ; la 3D ne bloque jamais le choix.'),
      ('Natif sur mobile', 'Capteurs, ARKit et vrai hors ligne, qu\'une WebView ne donne pas.'),
      ('Vos données restent chez vous', 'L\'API simule votre contrat : disponibilités et réservations ne bougent pas.')]
for i, (t, b) in enumerate(pq):
    x = M + i * (277.33 + 16)
    texte(x, 426, 277, 16, t, size=11, color=MARINE, font=FB, bold=True)
    texte(x, 446, 270, 50, b, size=9.5, color=SECOND, ls=1.3)
pied(9)

# ---------------------------------------------------------------- 10 · Vrai, simulé, suite
diapo(BLANC, """[3:15 → 3:30] HONNÊTETÉ, EN UNE PHRASE PAR COLONNE.
« Ce qui marche, ce qui est simulé — on vous le dit — et ce qu'on ferait avec vous ensuite. Et maintenant, la démo. »""")
entete('Le bilan', 'Ce qui marche, ce qui est simulé, et la suite.')
marche = ['Mail → choix → confirmation, branché sur l\'API', 'Conseiller, photos et prévision marine réelle',
          'App mobile en mode avion : carte, parking, guidage' + (' vocal, réalité augmentée' if MOBILE_NEUF else ''),
          'Atelier : contrôles, versions publiées, fermetures']
colonnes = [('Ça marche', MARINE, marche),
            ('Simulé, et on le dit', SECOND, ['La fac joue le navire', 'Réservations et attributs des cabines : données fictives étiquetées', '« Ouvrir ma cabine » : aucune serrure contactée', 'Le moteur GWT : page hôte simulée']),
            ('La suite, avec vous', JAUNE, ['Saisir les autres navires de la flotte dans l\'atelier', 'Brancher vos réservations et les serrures Salto', 'Intégrer l\'onglet « À bord » à votre app', 'Mesurer à bord le temps pour trouver sa cabine'])]
for i, (t, col, items) in enumerate(colonnes):
    x = M + i * (277.33 + 16)
    boite(x, 150, 277.33, 6, col)
    texte(x, 168, 277, 22, t, size=14, color=MARINE, font=FX)
    for j, it in enumerate(items):
        y = 204 + j * 72
        boite(x, y, 277.33, 1, GRIS)
        texte(x, y + 12, 270, 52, it, size=11, color=MARINE, ls=1.3)
pied(10)

# ---------------------------------------------------------------- 11 · La démo
diapo(NUIT, """[3:30 → 4:45] DÉMO EN DIRECT (pilote : la démo, Mehdi parle).
1. Le mail → la web app, FAMILLE-001 : le plan, le conseiller, la mer du jour, on change de cabine, on confirme.
2. L'iPhone en mode avion : la carte d'embarquement, “Où êtes-vous garé ?”, “Aller à ma cabine”, le guidage avec la voix.
3. Si la démo à la fac est en vidéo : la lancer ici d'un clic. Dire que c'est une démonstration : l'écran l'indique.
En cas de souci technique : rester sur cette slide, les slides 6 à 8 montrent des captures réelles.""")
cartouche(M, 36, 'Démo en direct')
texte(M, 64, 864, 40, 'Place à la démo : du mail à la cabine.', size=25, color=BLANC, font=FB, bold=True)
vx, vy, vw, vh = M, 120, 600, 337.5
if os.path.exists(VIDEO):
    c('insert.video', path=VIDEO, rect=[vx, vy, vw, vh])
    c('media.options', autoplay=False, fullScreen=False)
else:
    boite(vx, vy, vw, vh, MARINE, line='#3A4185')
    etapes_demo = [('Le mail, puis la web app', 'Le plan, le conseiller, la mer du jour. On change de cabine, on confirme.'),
                   ('À bord, l\'iPhone en mode avion', 'Carte d\'embarquement, « Où êtes-vous garé ? », puis « Aller à ma cabine ».'),
                   ('Le guidage, comme un GPS', 'Le plan, le tracé, la voix. Un QR au palier, et la cabine 8014.')]
    for i, (t, b) in enumerate(etapes_demo):
        y = vy + 36 + i * 96
        boite(vx + 32, y, 30, 30, JAUNE)
        texte(vx + 32, y, 30, 30, str(i + 1), size=14, color=MARINE, font=FX, align='center', anchor='middle')
        texte(vx + 80, y + 2, 480, 20, t, size=14, color=BLANC, font=FB, bold=True)
        texte(vx + 80, y + 28, 480, 40, b, size=10.5, color=GRIS, ls=1.3)
rx = 672
texte(rx, 120, 240, 16, 'Ce que joue la fac', size=9, color=JAUNE, font=FB, bold=True, spacing=1.5, caps=True)
roles = [('Entrée du bâtiment', 'Garage 3A'), ('Salle de cours du R+2', 'Cabine 8014'), ('Amphithéâtre', 'Restaurant Dolce Vita'), ('Affiches QR aux paliers', '« Scan & Go » de bord')]
for i, (a, b) in enumerate(roles):
    y = 148 + i * 58
    boite(rx, y, 240, 1, '#3A4185')
    texte(rx, y + 10, 240, 14, a, size=10, color=GRIS)
    texte(rx, y + 26, 240, 18, '→ ' + b, size=13, color=BLANC, font=FB, bold=True)
texte(rx, 395, 240, 60, 'Le bâtiment de la fac joue le Mega Serena. Un bandeau « Démonstration » le signale à l\'écran.', size=10, color=GRIS, ls=1.35)
pied(11, sombre=True)

# ---------------------------------------------------------------- 12 · Le sketch
diapo(NUIT, """[4:30 → 4:50] SKETCH. Le pote dans l'amphi, au mégaphone : « LIBÉREZ LES CABINES ! »
On fait mine de sortir de la cabine, perdus : « Bon… on est garé où ? C'est où, Poisson 4 ?? »
Momo, sur scène : « Bah… ouvre l'application. Elle te guide. »""")
cartouche(M, 36, '7 h du matin · arrivée au port')
texte(M, 96, 864, 120, '« Libérez\nles cabines ! »', size=60, color=JAUNE, font=FX, ls=0.98)
texte(M, 262, 600, 18, 'L\'équipage, au mégaphone, dans toutes les coursives.', size=13, color=GRIS)
boite(M, 312, 4, 54, JAUNE)
texte(M + 18, 310, 820, 60, '« Bon… on est garé où ? C\'est où, Poisson 4 ? »', size=22, color=BLANC, font=FB, bold=True, anchor='middle')
boite(M, 394, 4, 54, JAUNE)
texte(M + 18, 392, 820, 60, '« Ouvre l\'application : elle te guide. »', size=22, color=JAUNE, font=FB, bold=True, anchor='middle')
pied(12, sombre=True)

# ---------------------------------------------------------------- 13 · Fin
diapo(MARINE, """[4:50 → 5:00] FIN ET ÉQUIPE. Lentement.
« De la voiture à la cabine, et retour, sans demander son chemin.
Nous sommes l'équipe PNJ : Lysandre-Ange, Mohamed, Mélissa et Mehdi. Merci. Vos questions ? »
Laisser cette slide pendant les questions.""")
iw, ih = taille(os.path.join(CAP, '12-maquette-3d.png'))
hi = round(W * ih / iw, 1)
image(os.path.join(CAP, '12-maquette-3d.png'), 0, H - hi, W, hi)
boite(0, H - hi - 4, W, 4, JAUNE)
cartouche(M, 24, 'Équipe PNJ · le prototype')
texte(M, 50, 560, 60, 'De la voiture à la cabine, et retour,\nsans demander son chemin.', size=22, color=BLANC, font=FX, ls=1.05)
for i, (nom, niveau) in enumerate(EQUIPE):
    x = M + i * 140
    texte(x, 116, 136, 16, nom, size=11.5, color=BLANC, font=FB, bold=True)
    texte(x, 133, 136, 14, niveau, size=8.5, color=GRIS)
texte(640, 44, 272, 50, 'Merci.\nVos questions ?', size=18.5, color=JAUNE, font=FB, bold=True, ls=1.25, align='right')
texte(600, 108, 312, 40, 'Hackathon de l\'Université de Corse 2026. Projet étudiant, pas une application officielle de Corsica Ferries. Maquette 3D réalisée par l\'équipe.', size=7, color=GRIS, align='right', ls=1.3)

# ---------------------------------------------------------------- finitions
c('slide.delete', index=0)
c('file.properties', title='pitch de l\'équipe PNJ', author='Équipe PNJ')

os.chdir(ICI)
with open('commandes.txt', 'w', encoding='utf-8') as f:
    f.write('\n'.join(cmds) + '\n')
base = 'pitch-corsica-ferries'
r = subprocess.run(['deckcraft-cli', 'run', '--cmd-file', 'commandes.txt', '--save', base + '.deckcraft'], capture_output=True, text=True)
print(r.stdout[-800:], r.stderr[-2000:])
if r.returncode: sys.exit(r.returncode)
for ext in ('pptx', 'pdf'):
    subprocess.run(['deckcraft-cli', 'convert', base + '.deckcraft', base + '.' + ext], check=True)
print('ok', len(cmds), 'commandes', '· mobile neuf' if MOBILE_NEUF else '· captures mobiles de l\'étude UX', '· météo' if os.path.exists(METEO) else '· météo à capturer')
