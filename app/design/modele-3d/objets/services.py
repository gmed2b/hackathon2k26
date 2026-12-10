"""Services du Mega Serena : cuisine professionnelle, boutique, espace enfants, chenil, toilettes publiques,
consigne à bagages, jeux et distributeurs.

Objets (fonctions creer_<nom>, paramètres en mots-clés, mètres) :
- cuisine :
  - plan_travail_inox : table adossée de 0,6 à 12 m, plateau 40 mm à bord tombé, dosseret, piétement sur vérins
    répété tous les ~1,5 m, soubassement « etagere », « portes » (placards) ou « ouvert » ;
  - fourneau_pro : fourneau gaz 2 à 8 feux vifs, grilles en fonte, bandeau de manettes, four en soubassement ;
  - four_mixte : four mixte 6 ou 10 niveaux GN 1/1 (porte vitrée, colonne de commande) sur support à glissières ;
  - hotte : hotte murale ou centrale suspendue, filtres à chicanes inclinés, gouttière, hublots, gaine et tiges ;
  - plonge : plonge inox à 1, 2 ou 3 bacs emboutis, égouttoir rainuré, douchette de prélavage à ressort ;
  - chambre_froide : chambre froide positive en panneaux sandwich, porte pivotante isolée, thermomètre ;
  - etagere_inox : rayonnage inox 4 niveaux par travées de 1,2 m, garni de bacs GN, boîtes et cartons ;
- boutique :
  - gondole : gondole double face (modules de ~1 m), étagères à porte-étiquettes, produits en boîtes colorées ;
  - rayonnage_mural : rayonnage simple face adossé, fronton éclairé ;
  - presentoir_rond : table présentoir ronde à trois plateaux étagés, ou tourniquet à cartes postales ;
  - comptoir_caisse_boutique : comptoir de caisse, vitrines éclairées côté clients, caisse tactile, TPE ;
- enfants :
  - aire_jeux : aire de jeux souple (tour à filets, escalier en mousse, toboggan, piscine à balles, formes) ;
  - table_enfant, chaise_enfant : mobilier 3-6 ans (plateau à 0,52 m, assise à 0,30 m) ;
- animaux : chenil : rangée de 1 à 8 cages inox pour chiens, sur un ou deux niveaux ;
- toilettes publiques :
  - cabine_wc : 1 à n cabines en stratifié compact (cloisons, pilastres, porte, WC suspendu, accessoires) ;
  - rangee_lavabos : plan vasque suspendu, vasques à poser, robinets électroniques, miroir et bandeau lumineux ;
  - urinoir : urinoir suspendu en céramique, robinet de chasse temporisé, écran séparateur en option ;
- divers : casier_consigne (consigne à bagages), machine_a_sous (vidéo ou à rouleaux), borne_arcade,
  distributeur_snack (spirales).

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face « avant » (clients, utilisateur, porte)
vers -Y, mètres. Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le constructeur passe
des paramètres, il ne met jamais à l'échelle. Les objets longs répètent des modules au lieu de s'étirer.
Objets adossés (plan de travail, plonge, rayonnage mural, lavabos, urinoir, casiers…) : le mur est en +Y.
La hotte garde Z = 0 au sol de la cuisine : son caisson est entre z_bas et z_bas + 0,50 m, sa gaine et ses tiges
montent jusqu'à « hauteur » (le plafond).

Cotes de référence : plan de travail et plonge 0,90 m, profondeur 0,70 m, dosseret 0,10 m ; fourneau 0,90 m
(plan de cuisson), 0,40 m par paire de feux ; four mixte 6 niveaux 0,85 x 0,80 x 0,75 m sur support de 0,75 m ;
hotte à 2,00 m ; bac de plonge 0,50 x 0,50 x 0,30 m ; porte de chambre froide 0,80 x 1,90 m ; étagère 1,80 m ;
gondole 1,40 m, rayonnage mural 2,00 m, étagères de 0,30 à 0,42 m ; comptoir de caisse 1,00 m ;
table enfant 0,52 m, chaise enfant assise 0,30 m ; cage de chenil 0,85 x 0,90 x 0,80 m ; cabine WC 0,90 x 1,50 m,
cloisons 13 mm de 0,15 à 2,00 m, porte 0,60 m, cuvette à 0,42 m ; plan vasque 0,85 m, entraxe 0,70 m,
miroir de 1,05 à 1,90 m ; urinoir lèvre à 0,60 m ; casier 0,30 m de large ; machine à sous 0,70 x 0,75 x 1,90 m ;
borne d'arcade 0,70 x 0,85 x 1,80 m ; distributeur 0,95 x 0,85 x 1,83 m.
Budgets : objets répétés (chaise et table enfant, urinoir) ≤ 1 500 triangles, mobilier moyen ≤ 4 000, objets
« héros » (aire de jeux, comptoir, chenil, rangées longues) ≤ 15 000 à la taille par défaut.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import random
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_y, rot_z, translation

ANGLE_LISSE = 50.0  # congés biseautés lissés, angles vifs des caissons conservés

# couleurs des produits stylisés (boutique, étagères)
COULEURS_PRODUITS = ["plastique_rouge", "peinture_bleue", "peinture_jaune", "peinture_verte", "polyester_orange",
                     "plastique_blanc", "tissu_bleu_clair", "peinture_rouge", "polyester_blanc", "tissu_bleu",
                     "cuir_brun", "tissu_vert"]


# ------------------------------------------------------------------ outils
def _modules(a, b, cible):
    """Bornes d'un découpage de [a, b] en modules égaux proches de la longueur cible."""
    n = max(1, round((b - a) / cible))
    return [a + (b - a) * k / n for k in range(n + 1)]


def _conge(poly, rayons, seg=2):
    """Arrondit les sommets d'un polygone 2D fermé ; rayons = nombre ou liste par sommet (0 = angle vif)."""
    n = len(poly)
    if not isinstance(rayons, (list, tuple)):
        rayons = [rayons] * n
    res = []
    for i in range(n):
        P = Vector(poly[i])
        r = rayons[i]
        if r <= 0:
            res.append((P.x, P.y))
            continue
        A, B = Vector(poly[i - 1]), Vector(poly[(i + 1) % n])
        d1, d2 = A - P, B - P
        l1, l2 = d1.length, d2.length
        d1.normalize(); d2.normalize()
        phi = math.acos(max(-1.0, min(1.0, d1.dot(d2))))
        if phi < 1e-3 or phi > math.pi - 1e-3:
            res.append((P.x, P.y))
            continue
        t = r / math.tan(phi / 2)
        if t > 0.49 * min(l1, l2):
            t = 0.49 * min(l1, l2)
            r = t * math.tan(phi / 2)
        C = P + (d1 + d2).normalized() * (r / math.sin(phi / 2))
        T1, T2 = P + d1 * t, P + d2 * t
        a1 = math.atan2(T1.y - C.y, T1.x - C.x)
        a2 = math.atan2(T2.y - C.y, T2.x - C.x)
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for k in range(seg + 1):
            a = a1 + da * k / seg
            res.append((C.x + r * math.cos(a), C.y + r * math.sin(a)))
    return res


def _rect_arrondi(x0, y0, x1, y1, r, seg=3):
    """Rectangle aux coins arrondis (toujours 4 x (seg + 1) points, sens trigonométrique)."""
    r = max(1e-4, min(r, 0.49 * abs(x1 - x0), 0.49 * abs(y1 - y0)))
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def _pied_inox(p, x, y, z_haut, r=0.02, mat="inox_brosse"):
    """Pied tube Ø 40 mm sur vérin réglable en forme d'obus (matériel de cuisine)."""
    p.revolution([(0.0, 0.0), (0.023, 0.0), (0.026, 0.012), (0.022, 0.045), (r, 0.06)], mat, cx=x, cy=y, n=10)
    if z_haut > 0.06:
        p.cylindre(x, y, 0.06, z_haut, r, mat, n=10)


def _manette(p, x, y, z, r=0.022, prof=0.032, mat="plastique_noir"):
    """Manette de commande sur une façade en y (axe vers -Y) : rosace inox, bouton, nervure de préhension."""
    p.cylindre_axe((x, y, z), (x, y - 0.004, z), r * 1.35, "inox_brosse", n=16)
    p.cylindre_axe((x, y - 0.004, z), (x, y - prof, z), r, mat, n=12, r1=r * 0.9)
    p.boite_c(x, y - prof - 0.005, z, 0.010, 0.012, r * 1.7, mat, biseau=0.003, segments=1)


def _poignee(p, a, b, recul=0.035, r=0.008, mat="inox_brosse", normale=(0, -1, 0), n=8):
    """Poignée barre entre deux points de fixation a et b d'une façade ; la barre est décalée de « recul »."""
    a, b = Vector(a), Vector(b)
    d = Vector(normale).normalized() * recul
    u = (b - a).normalized()
    p.cylindre_axe(a, a + d, r * 0.8, mat, n=n)
    p.cylindre_axe(b, b + d, r * 0.8, mat, n=n)
    p.cylindre_axe(a + d - u * r, b + d + u * r, r, mat, n=n)


def _boite_produit(p, rng, x0, x1, ya, yb, z, h, mat):
    """Produit stylisé : boîte colorée et bandeau d'étiquette plus clair sur sa face visible (côté ya)."""
    p.boite(x0, min(ya, yb), z, x1, max(ya, yb), z + h, mat)
    clair = "plastique_blanc" if mat not in ("plastique_blanc", "polyester_blanc") else "peinture_bleue"
    za, zb = z + h * rng.uniform(0.35, 0.5), z + h * rng.uniform(0.62, 0.8)
    m = 0.15 * (x1 - x0)
    if ya < yb:   # face visible vers -Y
        p.quad([(x0 + m, ya - 0.001, za), (x1 - m, ya - 0.001, za), (x1 - m, ya - 0.001, zb), (x0 + m, ya - 0.001, zb)], clair)
    else:         # face visible vers +Y
        p.quad([(x1 - m, ya + 0.001, za), (x0 + m, ya + 0.001, za), (x0 + m, ya + 0.001, zb), (x1 - m, ya + 0.001, zb)], clair)


def _garnir(p, rng, xa, xb, y_av, y_ar, z, h_dispo, densite=1.0):
    """Remplit une tablette de produits (boîtes, flacons, sachets) de xa à xb ; y_av = bord visible."""
    x = xa + 0.01
    sens = 1 if y_ar > y_av else -1
    prof = abs(y_ar - y_av)
    while x < xb - 0.04:
        w = rng.choice([0.06, 0.08, 0.10, 0.10, 0.12, 0.14, 0.18])
        if x + w > xb - 0.01:
            w = xb - 0.01 - x
            if w < 0.04:
                break
        if rng.random() > densite:      # trou dans le linéaire (produit vendu)
            x += w
            continue
        h = min(h_dispo - 0.03, rng.choice([0.10, 0.14, 0.18, 0.22, 0.26, 0.30]))
        if h < 0.04:
            break
        mat = rng.choice(COULEURS_PRODUITS)
        ya = y_av + sens * 0.01
        yb = y_av + sens * min(prof - 0.01, rng.uniform(0.6, 0.95) * prof)
        genre = rng.random()
        if genre < 0.72:
            _boite_produit(p, rng, x + 0.004, x + w - 0.004, ya, yb, z, h, mat)
        elif genre < 0.88:   # flacons alignés
            nb = max(1, int(w / 0.055))
            for k in range(nb):
                cx = x + w * (k + 0.5) / nb
                for cy in (ya + sens * 0.03, ya + sens * 0.09):
                    p.cylindre(cx, cy, z, z + h * 0.78, 0.024, mat, n=8)
                    p.cylindre(cx, cy, z + h * 0.78, z + h * 0.9, 0.011, "plastique_blanc", n=6)
        else:                # sachets inclinés
            hh = min(h, 0.2)
            p.boite(x + 0.006, ya, z, x + w - 0.006, ya + sens * 0.03, z + hh, mat, biseau=0.008, segments=1,
                    transfo=rot_x(-8 * sens, (x, ya, z)))
            p.boite(x + 0.006, ya + sens * 0.035, z, x + w - 0.006, ya + sens * 0.065, z + hh * 0.95, mat, biseau=0.008,
                    segments=1, transfo=rot_x(-8 * sens, (x, ya + sens * 0.035, z)))
        x += w


# ================================================================== CUISINE
def creer_plan_travail_inox(largeur=1.60, profondeur=0.70, hauteur=0.90, dosseret=0.10, soubassement="etagere"):
    """Plan de travail inox adossé (mur en +Y) : plateau 40 mm à bord tombé, dosseret avec congé hygiénique
    (dosseret = hauteur, 0 = sans), pieds Ø 40 mm sur vérins tous les ~1,5 m, soubassement « etagere »
    (tablette basse à 0,20 m), « portes » (placards à portes battantes sur pieds de 0,15 m) ou « ouvert »."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    ep = 0.04
    zs = H - ep                      # dessous du plateau
    p = Piece("Plan de travail inox", ANGLE_LISSE)
    p.boite(x0, y0, zs, x1, y1, H, "inox_brosse", biseau=0.008, segments=2)
    if dosseret > 0:
        p.boite(x0, y1 - 0.018, H - 0.005, x1, y1, H + dosseret, "inox_brosse", biseau=0.006, segments=2)
        p.extrusion_profil([(y1 - 0.017, H), (y1 - 0.032, H), (y1 - 0.017, H + 0.015)], x0 + 0.004, x1 - 0.004, "inox_brosse")
    bornes = _modules(x0, x1, 1.5)
    xs = [min(max(b, x0 + 0.045), x1 - 0.045) for b in bornes]
    ya, yb = y0 + 0.06, y1 - 0.05
    if soubassement == "portes":
        zb = 0.15
        for x in xs:
            for y in (ya, yb):
                _pied_inox(p, x, y, zb)
        p.boite(x0 + 0.004, y0 + 0.055, zb, x1 - 0.004, y1 - 0.004, zs, "inox_brosse", biseau=0.003, segments=1)
        for a, b in zip(bornes, bornes[1:]):
            n = max(1, math.ceil((b - a - 0.02) / 0.6))
            for k in range(n):
                da = a + (b - a) * k / n + 0.004
                db = a + (b - a) * (k + 1) / n - 0.004
                p.boite(da, y0 + 0.038, zb + 0.02, db, y0 + 0.057, zs - 0.025, "inox_brosse", biseau=0.004, segments=1)
                xh = db - 0.05 if (k % 2 == 0 or n == 1) else da + 0.05
                _poignee(p, (xh, y0 + 0.038, zs - 0.30), (xh, y0 + 0.038, zs - 0.10), recul=0.028, r=0.007)
        # plinthe inox en retrait
        p.boite(x0 + 0.03, y0 + 0.09, 0.0, x1 - 0.03, y0 + 0.10, zb, "inox_brosse")
    else:
        for x in xs:
            for y in (ya, yb):
                _pied_inox(p, x, y, zs)
            p.boite(x - 0.015, ya, zs - 0.05, x + 0.015, yb, zs, "inox_brosse")        # traverse sous plateau
        p.boite(x0 + 0.03, ya - 0.015, zs - 0.06, x1 - 0.03, ya + 0.015, zs, "inox_brosse", biseau=0.003, segments=1)
        p.boite(x0 + 0.03, yb - 0.015, zs - 0.06, x1 - 0.03, yb + 0.015, zs, "inox_brosse")
        if soubassement == "etagere":
            p.boite(x0 + 0.015, ya - 0.035, 0.19, x1 - 0.015, yb + 0.035, 0.22, "inox_brosse", biseau=0.005, segments=1)
        else:
            for x in xs:
                p.cylindre_axe((x, ya, 0.22), (x, yb, 0.22), 0.013, "inox_brosse", n=8)
    return p.objet()


def creer_fourneau_pro(largeur=0.80, profondeur=0.90, hauteur=0.90, feux=None, four=True):
    """Fourneau gaz professionnel : plan de cuisson à « hauteur », feux vifs par paires (0,40 m par paire,
    feux = nombre total, par défaut selon la largeur), grilles en fonte jointives, bandeau de manettes, relevé
    arrière à fentes d'évacuation, four gaz en soubassement (ou placard si four=False), pieds de 0,15 m."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    nc = max(1, round(L / 0.40)) if feux is None else max(1, math.ceil(feux / 2))
    p = Piece("Fourneau professionnel", ANGLE_LISSE)
    zp = 0.15                    # dessous du bâti
    yk = y0 + 0.045              # nu du bandeau (les manettes dépassent devant)
    yf = yk + 0.07               # nu de la façade sous le bandeau
    zt = H - 0.035               # dessous du plan de cuisson
    yr = y1 - 0.07               # relevé arrière
    zb0 = zt - 0.15              # bas du bandeau
    for x in (x0 + 0.07, x1 - 0.07):
        for y in (yf + 0.07, y1 - 0.07):
            _pied_inox(p, x, y, zp + 0.01)
    p.boite(x0, yf, zp, x1, y1, zt, "inox_brosse", biseau=0.004, segments=1)
    p.boite(x0, yk, zb0, x1, yf + 0.01, zt, "inox_brosse", biseau=0.008, segments=2)               # bandeau
    p.boite(x0, yk - 0.006, zt, x1, yr + 0.01, H, "inox_brosse", biseau=0.008, segments=2)         # plan de cuisson
    p.boite(x0, yr, zt, x1, y1, H + 0.11, "inox_brosse", biseau=0.008, segments=2)                 # relevé
    for k in range(max(2, int((L - 0.1) / 0.05))):                                                  # fentes du relevé
        x = x0 + 0.06 + k * 0.05
        if x > x1 - 0.06:
            break
        p.boite(x, yr + 0.012, H + 0.11, x + 0.02, y1 - 0.012, H + 0.112, "metal_noir")
    # feux et grilles en fonte
    gx0, gx1, gy0, gy1 = x0 + 0.015, x1 - 0.015, yk + 0.012, yr - 0.005
    wx, wy = (gx1 - gx0) / nc, (gy1 - gy0) / 2
    g, zg0, zg1 = 0.016, H + 0.028, H + 0.048
    for i in range(nc):
        for j in range(2):
            cx, cy = gx0 + wx * (i + 0.5), gy0 + wy * (j + 0.5)
            rb = 0.05 if (i + j) % 2 == 0 else 0.04
            p.cylindre(cx, cy, H, H + 0.003, min(wx, wy) * 0.42, "acier_galva", n=20)               # cuvette
            p.cylindre(cx, cy, H, H + 0.02, rb, "laiton", n=16)                                     # couronne
            p.cylindre(cx, cy, H + 0.02, H + 0.028, rb * 0.82, "metal_noir", n=16, biseau=0.003, segments=1)
            a0, a1, b0, b1 = cx - wx / 2 + 0.003, cx + wx / 2 - 0.003, cy - wy / 2 + 0.003, cy + wy / 2 - 0.003
            p.boite(a0, b0, zg0, a1, b0 + g, zg1, "metal_noir")
            p.boite(a0, b1 - g, zg0, a1, b1, zg1, "metal_noir")
            p.boite(a0, b0 + g, zg0, a0 + g, b1 - g, zg1, "metal_noir")
            p.boite(a1 - g, b0 + g, zg0, a1, b1 - g, zg1, "metal_noir")
            ri = rb + 0.012
            p.boite(cx - 0.006, b0 + g, zg0 + 0.004, cx + 0.006, cy - ri, zg1, "metal_noir")
            p.boite(cx - 0.006, cy + ri, zg0 + 0.004, cx + 0.006, b1 - g, zg1, "metal_noir")
            p.boite(a0 + g, cy - 0.006, zg0 + 0.004, cx - ri, cy + 0.006, zg1, "metal_noir")
            p.boite(cx + ri, cy - 0.006, zg0 + 0.004, a1 - g, cy + 0.006, zg1, "metal_noir")
            for ax, by in ((a0, b0), (a1 - g, b0), (a0, b1 - g), (a1 - g, b1 - g)):
                p.boite(ax + 0.003, by + 0.003, H, ax + g - 0.003, by + g - 0.003, zg0, "metal_noir")
    # manettes : deux par colonne de feux, une pour le four ; voyant
    nk = 2 * nc + (1 if four else 0)
    zk = (zb0 + zt) / 2
    for k in range(nk):
        _manette(p, x0 + 0.06 + (L - 0.15) * (k + 0.5) / nk, yk, zk)
    p.cylindre_axe((x1 - 0.045, yk, zk), (x1 - 0.045, yk - 0.006, zk), 0.007, "emissif_chaud", n=10)
    # façade basse : four (porte à poignée tube) et placard
    zd0, zd1 = zp + 0.03, zb0 - 0.02
    if four:
        wf = min(L - 0.04, 0.72)
        xa, xb = x0 + 0.02, x0 + 0.02 + wf
        p.boite(xa, yf - 0.025, zd0, xb, yf + 0.002, zd1, "inox_brosse", biseau=0.006, segments=2)
        p.boite(xa + 0.04, yf - 0.027, zd0 + 0.05, xb - 0.04, yf - 0.024, zd1 - 0.09, "acier_galva")
        _poignee(p, (xa + 0.07, yf - 0.025, zd1 - 0.045), (xb - 0.07, yf - 0.025, zd1 - 0.045), recul=0.035, r=0.01)
        if x1 - xb > 0.25:
            p.boite(xb + 0.006, yf - 0.02, zd0, x1 - 0.02, yf + 0.002, zd1, "inox_brosse", biseau=0.005, segments=1)
            _poignee(p, (xb + 0.05, yf - 0.02, zd1 - 0.25), (xb + 0.05, yf - 0.02, zd1 - 0.06), recul=0.03, r=0.007)
    else:
        bornes = _modules(x0 + 0.02, x1 - 0.02, 0.5)
        for a, b in zip(bornes, bornes[1:]):
            p.boite(a + 0.003, yf - 0.02, zd0, b - 0.003, yf + 0.002, zd1, "inox_brosse", biseau=0.005, segments=1)
            _poignee(p, (b - 0.05, yf - 0.02, zd1 - 0.25), (b - 0.05, yf - 0.02, zd1 - 0.06), recul=0.03, r=0.007)
    p.boite(x0 + 0.02, yf - 0.006, zp, x1 - 0.02, yf + 0.002, zp + 0.025, "acier_galva")           # grille d'air
    return p.objet()


def creer_four_mixte(largeur=0.85, profondeur=0.80, hauteur=1.50, niveaux=6, support=True):
    """Four mixte vapeur 6 niveaux (0,75 m) ou 10 niveaux (1,01 m) GN 1/1 : porte vitrée à cadre noir et
    poignée, enceinte inox et échelles visibles derrière la vitre, colonne de commande (écran, molette,
    douchette), cheminées ; posé sur un support inox à glissières garni de bacs GN (support=True, le four
    est alors en haut à « hauteur »), sinon Z = 0 au plan de pose."""
    L, P = largeur, profondeur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    hf = 0.754 if niveaux <= 6 else 1.014
    zf = max(0.40, hauteur - hf - 0.07) if support else 0.0     # « hauteur » = hors tout, cheminées comprises
    p = Piece("Four mixte", ANGLE_LISSE)
    yf = y0 + 0.09               # nu du caisson (la porte est devant)
    zb, zh = zf + 0.045, zf + hf
    xc = x1 - 0.21               # colonne de commande
    for x in (x0 + 0.05, xc - 0.05, x1 - 0.05):
        for y in (yf + 0.05, y1 - 0.06):
            p.cylindre(x, y, zf, zb, 0.018, "plastique_noir", n=10)
    # enceinte : parois, colonne pleine à droite
    p.boite(x0, yf, zb, x0 + 0.03, y1, zh, "inox_brosse", biseau=0.006, segments=2)
    p.boite(xc, yf - 0.04, zb, x1, y1, zh, "inox_brosse", biseau=0.006, segments=2)
    p.boite(x0 + 0.02, yf, zh - 0.07, xc + 0.01, y1, zh, "inox_brosse", biseau=0.006, segments=2)
    p.boite(x0 + 0.02, yf, zb, xc + 0.01, y1, zb + 0.09, "inox_brosse", biseau=0.004, segments=1)
    p.boite(x0 + 0.02, y1 - 0.05, zb, xc + 0.01, y1, zh, "inox_brosse")
    # fond de l'enceinte : tôle déflectrice et ventilateur
    zc0, zc1 = zb + 0.09, zh - 0.07
    p.boite(x0 + 0.06, y1 - 0.12, zc0 + 0.02, xc - 0.03, y1 - 0.05, zc1 - 0.02, "acier_galva")
    p.cylindre_axe(((x0 + xc) / 2, y1 - 0.12, (zc0 + zc1) / 2), ((x0 + xc) / 2, y1 - 0.125, (zc0 + zc1) / 2), 0.11, "metal_noir", n=20)
    # échelles (porte-grilles) des deux côtés
    for xr in (x0 + 0.05, xc - 0.03):
        for y in (yf + 0.06, y1 - 0.15):
            p.cylindre(xr, y, zc0, zc1, 0.006, "inox_brosse", n=6)
        for k in range(niveaux):
            z = zc0 + 0.04 + (zc1 - zc0 - 0.08) * k / max(1, niveaux - 1)
            p.cylindre_axe((xr, yf + 0.06, z), (xr, y1 - 0.15, z), 0.005, "inox_brosse", n=6)
    # porte : cadre noir, double vitrage fumé, poignée verticale
    dz0, dz1 = zb + 0.035, zh - 0.006
    da, db = x0 + 0.005, xc - 0.006
    yp0, yp1 = yf - 0.045, yf - 0.002
    c = 0.05
    for bx0, bz0, bx1, bz1 in ((da, dz0, da + c, dz1), (db - c, dz0, db, dz1), (da + c, dz0, db - c, dz0 + c),
                               (da + c, dz1 - c, db - c, dz1)):
        p.boite(bx0, yp0, bz0, bx1, yp1, bz1, "plastique_noir", biseau=0.004, segments=1)
    p.boite(da + c, yp0 + 0.004, dz0 + c, db - c, yp0 + 0.012, dz1 - c, "verre_fume")
    p.boite(da + c, yp1 - 0.01, dz0 + c, db - c, yp1 - 0.004, dz1 - c, "verre")
    zm = (dz0 + dz1) / 2
    _poignee(p, (db - 0.025, yp0, zm - 0.12), (db - 0.025, yp0, zm + 0.12), recul=0.03, r=0.012, mat="plastique_noir")
    p.boite(da + 0.02, yf - 0.06, zb + 0.002, db - 0.02, yf, zb + 0.03, "inox_brosse", biseau=0.004, segments=1)  # récupérateur
    # colonne de commande
    yc = yf - 0.04
    cxm = (xc + x1) / 2
    p.boite(xc + 0.03, yc - 0.006, zh - 0.31, x1 - 0.03, yc, zh - 0.08, "plastique_noir", biseau=0.004, segments=1)
    p.boite(xc + 0.04, yc - 0.007, zh - 0.30, x1 - 0.04, yc - 0.006, zh - 0.09, "ecran_bleu")
    p.cylindre_axe((cxm, yc, zh - 0.39), (cxm, yc - 0.008, zh - 0.39), 0.042, "chrome", n=20)
    p.cylindre_axe((cxm, yc - 0.008, zh - 0.39), (cxm, yc - 0.03, zh - 0.39), 0.032, "plastique_noir", n=20)
    p.cylindre_axe((cxm, yc, zb + 0.30), (cxm, yc - 0.012, zb + 0.30), 0.035, "plastique_gris", n=16)   # douchette
    for k in range(6):
        z = zb + 0.06 + k * 0.022
        p.boite(xc + 0.05, yc - 0.002, z, x1 - 0.05, yc, z + 0.01, "metal_noir")
    # cheminées sur le toit
    p.cylindre(x0 + 0.12, y1 - 0.12, zh, zh + 0.07, 0.03, "inox_brosse", n=12)
    p.cylindre(x0 + 0.22, y1 - 0.12, zh, zh + 0.05, 0.022, "inox_brosse", n=12)
    # support à glissières
    if support:
        ys0, ys1 = yf + 0.01, y1 - 0.02
        xl0, xl1 = x0 + 0.03, x1 - 0.03
        for x in (xl0, xl1):
            for y in (ys0 + 0.02, ys1 - 0.02):
                _pied_inox(p, x, y, zf - 0.04)
        p.boite(x0 + 0.005, ys0, zf - 0.045, x1 - 0.005, ys1, zf, "inox_brosse", biseau=0.004, segments=1)
        p.boite(x0 + 0.01, ys0, 0.16, x1 - 0.01, ys1, 0.19, "inox_brosse", biseau=0.004, segments=1)
        ng = max(2, int((zf - 0.32) / 0.07))
        for x, s in ((xl0, 1), (xl1, -1)):
            p.boite(x - 0.015, ys0 + 0.005, 0.19, x + 0.015, ys0 + 0.035, zf - 0.045, "inox_brosse")
            p.boite(x - 0.015, ys1 - 0.035, 0.19, x + 0.015, ys1 - 0.005, zf - 0.045, "inox_brosse")
            for k in range(ng):
                z = 0.27 + k * (zf - 0.36) / max(1, ng - 1)
                p.boite(x + s * 0.02 - 0.0, ys0 + 0.02, z - 0.003, x + s * 0.045, ys1 - 0.02, z, "inox_brosse")
        # bacs GN 1/1 sur les glissières
        for k in (0, 2, 3):
            if k >= ng:
                continue
            z = 0.27 + k * (zf - 0.36) / max(1, ng - 1)
            p.boite(-0.265, ys0 + 0.05, z, 0.265, ys0 + 0.375, z + 0.065, "inox_brosse", biseau=0.008, segments=1)
            p.boite(-0.275, ys0 + 0.04, z + 0.06, 0.275, ys0 + 0.385, z + 0.068, "inox_brosse", biseau=0.003, segments=1)
    return p.objet()


def _filtre_chicanes(p, cx, cy, cz, l, h, angle):
    """Filtre à chicanes (0,5 x 0,5 m) incliné de « angle » degrés autour de X, centré en (cx, cy, cz)."""
    t = translation(cx, cy, cz) @ rot_x(angle)
    p.boite(-l / 2, -0.012, -h / 2, l / 2, 0.012, h / 2, "inox_brosse", biseau=0.004, segments=1, transfo=t)
    nb = max(3, int(l / 0.045))
    for k in range(nb):
        x = -l / 2 + 0.03 + (l - 0.06) * (k + 0.5) / nb
        p.boite(x - 0.008, -0.014, -h / 2 + 0.03, x + 0.008, -0.012, h / 2 - 0.03, "metal_noir", transfo=t)
    p.boite(-0.05, -0.02, -0.02, 0.05, -0.012, 0.0, "inox_brosse", transfo=t @ translation(0, 0, h / 2 - 0.05))


def creer_hotte(largeur=2.00, profondeur=1.10, hauteur=2.60, z_bas=2.00, modele="murale"):
    """Hotte de cuisine professionnelle suspendue : caisson inox de 0,50 m (bas à z_bas), gouttière
    périphérique, filtres à chicanes inclinés (à l'arrière pour « murale », en V pour « centrale »),
    hublots étanches, gaine d'extraction et tiges filetées jusqu'au plafond (« hauteur »)."""
    L, P = largeur, profondeur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    zh = z_bas + 0.50
    hp = max(zh + 0.02, hauteur)
    e = 0.012
    p = Piece("Hotte", ANGLE_LISSE)
    # caisson : enveloppe pliée (façade à pan coupé, toit, dos) et joues pleines
    ch_av = 0.16
    ch_ar = 0.16 if modele == "centrale" else 0.0
    k = 0.41 * e
    ext = [(y0, z_bas), (y1, z_bas), (y1, zh - ch_ar), (y1 - ch_ar, zh), (y0 + ch_av, zh), (y0, zh - ch_av)]
    tole = [(y0, z_bas), (y0, zh - ch_av), (y0 + ch_av, zh), (y1 - ch_ar, zh), (y1, zh - ch_ar), (y1, z_bas),
            (y1 - e, z_bas), (y1 - e, zh - ch_ar - k), (y1 - ch_ar - k, zh - e), (y0 + ch_av + k, zh - e),
            (y0 + e, zh - ch_av - k), (y0 + e, z_bas)]

    def _sans_doublons(pts):
        res = []
        for q in pts:
            if not res or (abs(q[0] - res[-1][0]) > 1e-6 or abs(q[1] - res[-1][1]) > 1e-6):
                res.append(q)
        if abs(res[0][0] - res[-1][0]) < 1e-6 and abs(res[0][1] - res[-1][1]) < 1e-6:
            res.pop()
        return res

    p.extrusion_profil(_sans_doublons(tole), x0 + e, x1 - e, "inox_brosse")
    for xa, xb in ((x0, x0 + e), (x1 - e, x1)):
        p.extrusion_profil(_sans_doublons(ext), xa, xb, "inox_brosse", biseau=0.003, segments=1)
    # couvre-joints des modules sur le toit
    for xj in _modules(x0, x1, 1.25)[1:-1]:
        p.boite(xj - 0.012, y0 + ch_av, zh, xj + 0.012, y1 - ch_ar - 0.002, zh + 0.008, "inox_brosse")
    # gouttière périphérique (U) au bas du caisson
    g = 0.06
    for bx0, by0, bx1, by1 in ((x0 + e, y0 + e, x1 - e, y0 + e + g), (x0 + e, y1 - e - g, x1 - e, y1 - e),
                               (x0 + e, y0 + e + g, x0 + e + g, y1 - e - g), (x1 - e - g, y0 + e + g, x1 - e, y1 - e - g)):
        p.boite(bx0, by0, z_bas, bx1, by1, z_bas + 0.006, "inox_brosse")
    p.boite(x0 + e + g - 0.006, y0 + e + g - 0.006, z_bas, x1 - e - g + 0.006, y0 + e + g, z_bas + 0.04, "inox_brosse")
    p.boite(x0 + e + g - 0.006, y1 - e - g, z_bas, x1 - e - g + 0.006, y1 - e - g + 0.006, z_bas + 0.04, "inox_brosse")
    # filtres à chicanes : rangées inclinées
    lf = 0.50
    nf = max(1, int((L - 2 * e - 0.10) / lf))
    xs = [(-nf / 2 + k + 0.5) * lf for k in range(nf)]
    hf = 0.42
    if modele == "centrale":
        rangs = [(-1, 45.0), (1, -45.0)]
    else:
        rangs = [(1, -45.0)]
    for s, a in rangs:
        ym = (y1 - e - 0.16) if s > 0 else (y0 + e + 0.16)
        if modele == "centrale":
            ym = s * 0.16
        zm = zh - 0.22
        for x in xs:
            _filtre_chicanes(p, x, ym, zm, lf - 0.01, hf, a)
        # tôle de support des filtres (plénum)
        p.boite(x0 + e, ym + s * 0.10 - 0.006, zh - 0.06, x1 - e, ym + s * 0.10 + 0.006, zh - e, "inox_brosse")
    if modele == "centrale":
        p.boite(x0 + e, -0.012, zh - 0.08, x1 - e, 0.012, zh - e, "inox_brosse")
    # hublots étanches au plafond du caisson
    nh = max(1, round(L / 1.2))
    for k in range(nh):
        x = x0 + L * (k + 0.5) / nh
        yh = y0 + 0.32
        for yy in ([yh] if modele == "murale" else [yh, -yh]):
            p.boite(x - 0.17, yy - 0.06, zh - e - 0.03, x + 0.17, yy + 0.06, zh - e, "plastique_blanc", biseau=0.008, segments=1)
            p.boite(x - 0.15, yy - 0.045, zh - e - 0.032, x + 0.15, yy + 0.045, zh - e - 0.03, "emissif_blanc")
    # gaine d'extraction et suspentes
    if hp > zh + 0.02:
        yg = (y1 - 0.30) if modele == "murale" else 0.0
        p.boite(-0.25, yg - 0.15, zh, 0.25, yg + 0.15, hp, "acier_galva", biseau=0.004, segments=1)
        p.boite(-0.27, yg - 0.17, zh, 0.27, yg + 0.17, zh + 0.04, "acier_galva")
        for x in (x0 + 0.08, x1 - 0.08):
            for y in (y0 + 0.08, y1 - 0.08):
                p.cylindre(x, y, zh, hp, 0.005, "acier_galva", n=6)
                p.cylindre(x, y, zh, zh + 0.012, 0.018, "acier_galva", n=8)
    return p.objet()


def _bac_embouti(p, xa, ya, xb, yb, z_haut, prof, r=0.035):
    """Bac de plonge embouti : parois intérieures à angles rayonnés, fond, bonde et trop-plein."""
    n = 3
    s_haut = [(x, y, z_haut) for x, y in _rect_arrondi(xa, ya, xb, yb, 0.004, n)]
    s_mil = [(x, y, z_haut - prof + 0.04) for x, y in _rect_arrondi(xa, ya, xb, yb, r, n)]
    s_bas = [(x, y, z_haut - prof) for x, y in _rect_arrondi(xa + 0.02, ya + 0.02, xb - 0.02, yb - 0.02, r, n)]
    p.loft([s_haut, s_mil, s_bas], "inox_brosse", ferme=True, capuchons=False)
    p.prisme(_rect_arrondi(xa + 0.02, ya + 0.02, xb - 0.02, yb - 0.02, r, n), z_haut - prof - 0.004, z_haut - prof, "inox_brosse")
    cx, cy = (xa + xb) / 2, (ya + yb) / 2
    p.cylindre(cx, cy, z_haut - prof, z_haut - prof + 0.004, 0.045, "chrome", n=16)
    p.cylindre(cx, cy, z_haut - prof + 0.003, z_haut - prof + 0.005, 0.03, "metal_noir", n=12)
    p.cylindre_axe((cx, yb + 0.001, z_haut - 0.06), (cx, yb - 0.003, z_haut - 0.06), 0.02, "chrome", n=12)
    # pied du bac sous le plateau (caisson soudé)
    p.boite(xa - 0.01, ya - 0.01, z_haut - prof - 0.012, xb + 0.01, yb + 0.01, z_haut - prof - 0.004, "inox_brosse")
    p.boite(cx - 0.03, cy - 0.03, z_haut - prof - 0.12, cx + 0.03, cy + 0.03, z_haut - prof - 0.012, "plastique_gris")


def _ressort(p, cx, cy, z0, z1, r, fil, mat="chrome", tours=None, n=4):
    tours = tours or max(3, int((z1 - z0) / 0.035))
    pts = []
    m = tours * 8
    for k in range(m + 1):
        a = 2 * math.pi * k / 8
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a), z0 + (z1 - z0) * k / m))
    p.tube(pts, fil, mat, n=n)


def creer_plonge(largeur=1.40, profondeur=0.70, hauteur=0.90, bacs=2, egouttoir="gauche", douchette=True):
    """Plonge inox adossée : plateau 40 mm à bacs emboutis 0,50 x 0,50 x 0,30 m (1 à 3), égouttoir rainuré
    (« gauche », « droite » ou None), dosseret de 0,15 m, mitigeur mural et douchette de prélavage à ressort
    (colonne jusqu'à hauteur + 1,0 m), pieds sur vérins et tablette basse."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    p = Piece("Plonge", ANGLE_LISSE)
    ep = 0.04
    bacs = max(1, int(bacs))
    eg = 0.45 if egouttoir and L - 0.45 >= bacs * 0.40 + 0.10 else 0.0
    bw = min(0.50, (L - eg - 0.10 - 0.06 * (bacs - 1)) / bacs)
    bd = min(0.50, P - 0.22)
    pb = 0.30
    # position des bacs
    xa = (x0 + eg + 0.05) if egouttoir != "droite" else (x0 + 0.05)
    xb_tot = xa + bacs * bw + (bacs - 1) * 0.06
    if not eg:
        xa = -(bacs * bw + (bacs - 1) * 0.06) / 2
        xb_tot = -xa
    ya, yb = y0 + 0.07, y0 + 0.07 + bd
    bacs_x = [(xa + k * (bw + 0.06), xa + k * (bw + 0.06) + bw) for k in range(bacs)]
    # plateau découpé autour des bacs
    p.boite(x0, y0, H - ep, x1, ya, H, "inox_brosse", biseau=0.008, segments=2)
    p.boite(x0, yb, H - ep, x1, y1, H, "inox_brosse", biseau=0.006, segments=1)
    bords = [x0] + [v for b in bacs_x for v in b] + [x1]
    for k in range(0, len(bords), 2):
        if bords[k + 1] - bords[k] > 1e-4:
            p.boite(bords[k], ya - 0.001, H - ep, bords[k + 1], yb + 0.001, H, "inox_brosse")
    for a, b in bacs_x:
        _bac_embouti(p, a, ya, b, yb, H, pb)
    # égouttoir rainuré, légèrement en pente vers les bacs
    if eg:
        ea, eb = (x0 + 0.04, x0 + eg - 0.02) if egouttoir != "droite" else (x1 - eg + 0.02, x1 - 0.04)
        for k in range(7):
            y = ya + 0.03 + (bd - 0.06) * k / 6
            p.boite(ea, y - 0.007, H, eb, y + 0.007, H + 0.004, "inox_brosse", biseau=0.003, segments=1)
        p.boite(ea - 0.01, ya - 0.02, H, eb + 0.01, ya - 0.01, H + 0.012, "inox_brosse", biseau=0.003, segments=1)
    # dosseret
    p.boite(x0, y1 - 0.018, H - 0.005, x1, y1, H + 0.15, "inox_brosse", biseau=0.006, segments=2)
    p.extrusion_profil([(y1 - 0.017, H), (y1 - 0.032, H), (y1 - 0.017, H + 0.015)], x0 + 0.004, x1 - 0.004, "inox_brosse")
    # mitigeur mural et douchette de prélavage au-dessus du premier bac
    cx = (bacs_x[0][0] + bacs_x[0][1]) / 2
    yd = y1 - 0.018
    zm = H + 0.10
    p.cylindre_axe((cx - 0.10, yd, zm), (cx + 0.10, yd, zm), 0.016, "chrome", n=12)            # corps
    for s in (-1, 1):
        p.cylindre_axe((cx + s * 0.10, yd, zm), (cx + s * 0.10, yd - 0.03, zm), 0.018, "chrome", n=12)
        p.cylindre_axe((cx + s * 0.10, yd - 0.03, zm), (cx + s * 0.10, yd - 0.03, zm + 0.07), 0.007, "chrome", n=8)
        p.boite_c(cx + s * 0.10, yd - 0.03, zm + 0.075, 0.02, 0.02, 0.012, "plastique_rouge" if s < 0 else "peinture_bleue", biseau=0.004, segments=1)
    if douchette:
        yc = yd - 0.09
        zt = H + 1.00
        p.tube([(cx, yd, zm), (cx, yc + 0.02, zm), (cx, yc, zm + 0.02)], 0.012, "chrome", n=10)
        p.cylindre(cx, yc, zm + 0.02, zt, 0.012, "chrome", n=10)                                    # colonne
        p.cylindre_axe((cx, yc, zt - 0.05), (cx, y1, zt - 0.05), 0.008, "chrome", n=8)            # bras mural
        p.cylindre_axe((cx, y1 - 0.004, zt - 0.05), (cx, y1 - 0.012, zt - 0.05), 0.025, "chrome", n=12)
        p.tube([(cx, yc, zt), (cx, yc, zt + 0.04), (cx, yc - 0.06, zt + 0.06), (cx, yc - 0.13, zt + 0.03),
                (cx, yc - 0.15, zt - 0.02)], 0.009, "chrome", n=8)                                  # col de cygne
        _ressort(p, cx, yc - 0.15, H + 0.42, zt - 0.03, 0.03, 0.003)
        p.cylindre(cx, yc - 0.15, H + 0.40, zt - 0.02, 0.008, "plastique_noir", n=8)               # flexible
        p.cylindre(cx, yc - 0.15, H + 0.28, H + 0.40, 0.02, "chrome", n=12, r_haut=0.016)          # douchette
        p.cylindre(cx, yc - 0.15, H + 0.265, H + 0.28, 0.03, "plastique_gris", n=12)
        p.boite_c(cx, yc - 0.18, H + 0.37, 0.012, 0.04, 0.012, "chrome", rz=0)                      # gâchette
        p.tube([(cx, yc, zm + 0.20), (cx, yc - 0.10, zm + 0.20), (cx, yc - 0.20, zm + 0.17)], 0.011, "chrome", n=8)  # bec
    # piétement et tablette basse
    bornes = _modules(x0, x1, 1.4)
    py0, py1 = y0 + 0.07, y1 - 0.06
    for b in bornes:
        x = min(max(b, x0 + 0.045), x1 - 0.045)
        for y in (py0, py1):
            _pied_inox(p, x, y, H - ep - pb - 0.02 if (y == py0 and any(a - 0.03 < x < c + 0.03 for a, c in bacs_x)) else H - ep)
    p.boite(x0 + 0.015, py0 - 0.035, 0.19, x1 - 0.015, py1 + 0.035, 0.22, "inox_brosse", biseau=0.005, segments=1)
    p.boite(x0 + 0.02, py0 - 0.015, H - ep - 0.06, x1 - 0.02, py0 + 0.015, H - ep, "inox_brosse")
    return p.objet()


def creer_chambre_froide(largeur=2.40, profondeur=2.00, hauteur=2.30, porte="gauche", largeur_porte=0.80):
    """Chambre froide positive en panneaux sandwich 100 mm laqués blancs (joints tous les 1,2 m, angles
    arrondis, plinthe inox), porte pivotante isolée en applique (« gauche », « centre » ou « droite » de la
    façade) : paumelles, poignée à levier, plaque de propreté, thermomètre et hublot d'éclairage au-dessus."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    p = Piece("Chambre froide", ANGLE_LISSE)
    yf = y0 + 0.10                       # nu de la façade (porte et poignée devant)
    p.boite(x0, yf, 0.0, x1, y1, H, "metal_peint_blanc", biseau=0.035, segments=3)
    # joints des panneaux (façade, joues, toit)
    for x in _modules(x0, x1, 1.2)[1:-1]:
        p.boite(x - 0.003, yf - 0.002, 0.10, x + 0.003, yf + 0.002, H - 0.04, "metal_peint_gris")
        p.boite(x - 0.003, yf + 0.04, H - 0.002, x + 0.003, y1 - 0.04, H + 0.002, "metal_peint_gris")
    for y in _modules(yf, y1, 1.2)[1:-1]:
        for x in (x0, x1):
            p.boite(x - 0.002, y - 0.003, 0.10, x + 0.002, y + 0.003, H - 0.04, "metal_peint_gris")
    # plinthe inox en gorge
    p.boite(x0 - 0.0, yf - 0.012, 0.0, x1, yf + 0.01, 0.10, "inox_brosse", biseau=0.004, segments=1)
    p.boite(x0 - 0.0, yf + 0.01, 0.0, x0 + 0.012, y1, 0.10, "inox_brosse", biseau=0.004, segments=1)
    p.boite(x1 - 0.012, yf + 0.01, 0.0, x1, y1, 0.10, "inox_brosse", biseau=0.004, segments=1)
    # porte
    lp, hp = min(largeur_porte, L - 0.30), 1.90
    if porte == "droite":
        xd = x1 - 0.15 - lp
    elif porte == "centre":
        xd = -lp / 2
    else:
        xd = x0 + 0.15
    xe = xd + lp
    charniere_g = porte != "droite"
    p.boite(xd - 0.05, yf - 0.012, 0.0, xe + 0.05, yf + 0.002, hp + 0.06, "inox_brosse", biseau=0.004, segments=1)  # dormant
    p.boite(xd - 0.02, yf - 0.045, 0.02, xe + 0.02, yf - 0.012, hp + 0.03, "metal_peint_blanc", biseau=0.012, segments=2)
    p.boite(xd - 0.01, yf - 0.047, 0.04, xe + 0.01, yf - 0.044, 0.30, "inox_brosse")                 # plaque de propreté
    xg = xd - 0.035 if charniere_g else xe + 0.035
    for z in (0.30, hp - 0.20):
        p.cylindre(xg, yf - 0.03, z - 0.09, z + 0.09, 0.016, "chrome", n=12, biseau=0.004, segments=1)
        p.boite_c((xg + (0.07 if charniere_g else -0.07)), yf - 0.047, z, 0.14, 0.006, 0.06, "chrome", biseau=0.002, segments=1)
    # poignée à levier et serrure
    xp = xe - 0.08 if charniere_g else xd + 0.08
    sp = -1 if charniere_g else 1
    zp = 1.05
    p.boite_c(xp, yf - 0.06, zp, 0.07, 0.03, 0.26, "chrome", biseau=0.01, segments=2)
    p.boite_c(xp + sp * 0.11, yf - 0.085, zp + 0.02, 0.22, 0.022, 0.035, "chrome", biseau=0.008, segments=2)
    p.cylindre_axe((xp, yf - 0.075, zp - 0.09), (xp, yf - 0.08, zp - 0.09), 0.012, "laiton", n=10)
    # thermomètre, hublot, interrupteur
    p.boite(xd + lp / 2 - 0.10, yf - 0.03, hp + 0.12, xd + lp / 2 + 0.10, yf, hp + 0.22, "plastique_blanc", biseau=0.006, segments=1)
    p.boite(xd + lp / 2 - 0.06, yf - 0.031, hp + 0.15, xd + lp / 2 + 0.03, yf - 0.03, hp + 0.19, "ecran_noir")
    p.boite(xd + lp / 2 - 0.045, yf - 0.032, hp + 0.158, xd + lp / 2 + 0.015, yf - 0.031, hp + 0.182, "feu_arriere")
    p.boite(xd + lp / 2 + 0.05, yf - 0.033, hp + 0.16, xd + lp / 2 + 0.07, yf - 0.03, hp + 0.18, "peinture_verte")
    xi = xe + 0.20 if charniere_g else xd - 0.20
    if x0 + 0.1 < xi < x1 - 0.1:
        p.boite_c(xi, yf - 0.012, 1.10, 0.08, 0.024, 0.12, "plastique_blanc", biseau=0.006, segments=1)
        p.boite_c(xi, yf - 0.026, 1.10, 0.03, 0.006, 0.05, "plastique_rouge", biseau=0.002, segments=1)
    return p.objet()


def creer_etagere_inox(largeur=1.20, profondeur=0.50, hauteur=1.80, niveaux=4, garnie=True, graine=1):
    """Rayonnage de réserve inox : montants tubulaires Ø 25 mm sur patins, tablettes à bords tombés, travées
    de ~1,2 m (montants partagés) ; garnie = bacs GN inox empilés, boîtes alimentaires à couvercle, cartons,
    bidons."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    p = Piece("Étagère inox", ANGLE_LISSE)
    rng = random.Random(graine)
    bornes = _modules(x0, x1, 1.2)
    r = 0.0125
    for b in bornes:
        x = min(max(b, x0 + r), x1 - r)
        for y in (y0 + r, y1 - r):
            p.cylindre(x, y, 0.012, H, r, "inox_brosse", n=10)
            p.cylindre(x, y, 0.0, 0.012, r * 1.2, "plastique_noir", n=10)
            p.cylindre(x, y, H - 0.004, H, r * 1.05, "plastique_noir", n=10)
    niveaux = max(2, niveaux)
    zs = [0.15 + (H - 0.04 - 0.15) * k / (niveaux - 1) for k in range(niveaux)]
    for z in zs:
        p.boite(x0, y0, z - 0.03, x1, y1, z, "inox_brosse", biseau=0.004, segments=1)
    if garnie:
        for a, b in zip(bornes, bornes[1:]):
            for i, z in enumerate(zs[:-1]):
                h_dispo = zs[i + 1] - z - 0.04
                x = a + 0.04
                while x < b - 0.12:
                    genre = rng.random()
                    if genre < 0.3:        # pile de bacs GN 1/2 inox
                        w = 0.33
                        if x + w > b - 0.03:
                            break
                        nb = rng.randint(2, max(2, min(5, int(h_dispo / 0.07))))
                        for k in range(nb):
                            zk = z + k * 0.065
                            p.boite(x, y0 + 0.04, zk, x + w, y0 + 0.04 + 0.265, zk + 0.065, "inox_brosse", biseau=0.006, segments=1)
                    elif genre < 0.6:      # boîtes alimentaires blanches à couvercle de couleur
                        w = 0.22
                        if x + w > b - 0.03:
                            break
                        hh = min(h_dispo, rng.choice([0.15, 0.2, 0.25]))
                        p.boite(x + 0.01, y0 + 0.05, z, x + w - 0.01, y1 - 0.08, z + hh - 0.025, "plastique_blanc", biseau=0.01, segments=1)
                        p.boite(x, y0 + 0.04, z + hh - 0.025, x + w, y1 - 0.07, z + hh, rng.choice(["plastique_rouge", "peinture_bleue", "peinture_verte", "peinture_jaune"]), biseau=0.006, segments=1)
                    elif genre < 0.85:     # cartons
                        w = rng.choice([0.25, 0.30, 0.40])
                        if x + w > b - 0.03:
                            break
                        hh = min(h_dispo, rng.choice([0.2, 0.25, 0.3]))
                        p.boite(x, y0 + 0.03, z, x + w, y1 - 0.05, z + hh, "tissu_beige", biseau=0.004, segments=1)
                        p.boite(x + w / 2 - 0.025, y0 + 0.028, z + hh - 0.001, x + w / 2 + 0.025, y1 - 0.05, z + hh + 0.001, "tissu_gris_clair")
                    else:                  # bidons d'huile
                        w = 0.16
                        if x + w > b - 0.03 or h_dispo < 0.30:
                            x += 0.08
                            continue
                        p.boite(x + 0.01, y0 + 0.06, z, x + w - 0.01, y0 + 0.30, z + 0.28, "peinture_jaune", biseau=0.02, segments=2)
                        p.cylindre(x + w / 2, y0 + 0.12, z + 0.28, z + 0.31, 0.02, "peinture_verte", n=10)
                    x += w + 0.03
    return p.objet()


# ------------------------------------------------------------------ catalogue
CATALOGUE = {
    "plan_travail_inox": creer_plan_travail_inox,
    "fourneau_pro": creer_fourneau_pro,
    "four_mixte": creer_four_mixte,
    "hotte": creer_hotte,
    "plonge": creer_plonge,
    "chambre_froide": creer_chambre_froide,
    "etagere_inox": creer_etagere_inox,
}

VARIANTES = [
    ("plan_travail_inox", {}),
    ("plan_travail_inox", {"largeur": 2.4, "soubassement": "portes"}),
    ("plan_travail_inox", {"largeur": 0.6, "soubassement": "ouvert", "dosseret": 0.0}),
    ("fourneau_pro", {}),
    ("fourneau_pro", {"largeur": 1.2}),
    ("four_mixte", {}),
    ("four_mixte", {"niveaux": 10, "hauteur": 1.75}),
    ("hotte", {}),
    ("hotte", {"modele": "centrale", "largeur": 2.4, "profondeur": 2.0}),
    ("plonge", {}),
    ("plonge", {"largeur": 2.0, "bacs": 3, "egouttoir": "droite"}),
    ("chambre_froide", {}),
    ("etagere_inox", {}),
    ("etagere_inox", {"largeur": 2.4, "niveaux": 5}),
]
