"""Équipement de pont et de passerelle du Mega Serena : apparaux d'amarrage et de mouillage, mâture et antennes,
ventilation, sécurité incendie, mobilier de la timonerie.

Objets :
- bitte_amarrage : bitte double (deux fûts à chapeau débordant sur une semelle soudée) ;
- guindeau : guindeau d'ancre complet (bâti, carter, moteur hydraulique, poupée, barbotin à 5 empreintes, frein à
  bande et volant, levier d'embrayage, stoppeur à guillotine, manchon d'écubier, puits à chaîne, chaîne à étais) ;
- cabestan : cabestan à axe vertical (embase boulonnée, cloche à nervures) et pédale de commande protégée ;
- chaumard : chaumard fermé type Panama (anneau à lèvres arrondies sur piédestal à goussets) ou à 4 rouleaux ;
- treuil_amarrage : treuil d'amarrage à tambour divisé (stockage + travail) garni d'aussière, poupée, frein ;
- radar : antenne radar en barre (bande X ou S) sur boîtier d'entraînement et chaise ;
- dome_satellite : radôme VSAT sur fût à goussets ;
- antenne_fouet : antenne fouet VHF / MF sur support tubulaire et rotule ;
- projecteur_pont : projecteur de recherche orientable sur fût (lyre, tourelle, poignée) ;
- manche_a_air : champignon de ventilation à volant de fermeture (ou col de cygne) ;
- prise_air : caisson de prise d'air à ventelles avec auvent (ou grille murale) ;
- armoire_incendie : armoire incendie rouge vitrée (dévidoir, lance, robinet d'incendie armé) ;
- extincteur : extincteur portatif à poudre ou CO2, au sol ou sur support mural ;
- coffre_pont : coffre de pont en acier peint (ou en teck) ;
- pupitre_passerelle : console de navigation en arc (modules, écrans, claviers, barre, manettes, main courante) ;
- fauteuil_commandant : fauteuil de passerelle sur rail (fût, repose-pieds, accoudoirs à commandes) ;
- table_cartes : table à cartes à tiroirs plats, plan cerné d'un rebord, carte, règle et lampe col de cygne ;
- mat_signaux : mât de signaux (vergue, drisses, échelons, feux de tête de mât et tous horizons, paratonnerre) ;
- feu_navigation : feu de navigation à lentille de Fresnel (tête de mât, bâbord, tribord, poupe, tous horizons),
  simple ou doublé, avec écran de feu de côté.

Conventions : mètres, Z vers le haut, origine au centre de l'empreinte au sol (Z = 0), face « avant » (où l'on se
présente, où l'on s'assoit, côté vers lequel portent la lampe et les écrans, avant du navire pour les feux) vers -Y.
Tout objet tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] ; Z de 0 au sommet (hauteur quand
le paramètre existe ; la lampe de la table à cartes dépasse du plan).

Cotes de référence : chaîne d'ancre à étais Ø 64 mm (maillon 6 d x 3,6 d, pas 4 d), barbotin à 5 empreintes (rayon
primitif 6,5 d), poupée Ø 0,6 m, bitte Ø 0,32 m, radar bande X 2,6 m / bande S 3,9 m, radôme VSAT Ø 1,3 m,
pupitre : plan à 0,88-0,93 m, écrans inclinés de 25°, fauteuil de passerelle : assise à 0,80 m, table à cartes à
1,00 m, extincteur 6 kg Ø 0,17 x 0,60 m, armoire incendie 0,80 x 0,32 x 1,45 m.
Budget : objets répétés (extincteur, feu) <= 1 500 à 2 500 triangles, mobilier moyen <= 4 000, objets héros
(guindeau, treuil, pupitre, mât) <= 15 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import bmesh
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_y, rot_z, translation

ANGLE_LISSE = 40.0


# ================================================================== outils 2D
def _cercle(r, n=16, cx=0.0, cy=0.0, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * k / n), cy + r * math.sin(a0 + 2 * math.pi * k / n))
            for k in range(n)]


def _rect_arrondi(lx, ly, r, seg=3, cx=0.0, cy=0.0):
    """Contour (sens trigonométrique) d'un rectangle centré lx x ly aux coins arrondis de rayon r."""
    r = min(r, 0.499 * min(lx, ly))
    if r < 1e-4:
        return [(cx + lx / 2, cy + ly / 2), (cx - lx / 2, cy + ly / 2), (cx - lx / 2, cy - ly / 2),
                (cx + lx / 2, cy - ly / 2)]
    pts = []
    for qx, qy, a0 in ((lx / 2 - r, ly / 2 - r, 0), (-lx / 2 + r, ly / 2 - r, 90),
                       (-lx / 2 + r, -ly / 2 + r, 180), (lx / 2 - r, -ly / 2 + r, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + qx + r * math.cos(a), cy + qy + r * math.sin(a)))
    return pts


# ================================================================== outils 3D
def _vers_axe(axe, sens=1):
    """Matrice qui envoie l'axe +Z sur l'axe demandé (x, y ou z), dans le sens +1 ou -1."""
    if axe == "x":
        return rot_y(90 if sens > 0 else -90)
    if axe == "y":
        return rot_x(-90 if sens > 0 else 90)
    return Matrix.Identity(4) if sens > 0 else rot_x(180)


def _revolution_axe(p, profil, mat, centre, axe="x", sens=1, n=24, fermer_haut=True, fermer_bas=True):
    """Pièce de révolution d'axe X, Y ou Z : profil [(rayon, abscisse le long de l'axe), ...] depuis « centre »."""
    p.revolution(profil, mat, n=n, transfo=translation(*centre) @ _vers_axe(axe, sens),
                 fermer_haut=fermer_haut, fermer_bas=fermer_bas)


def _anneau(p, centre, axe, r0, r1, s0, s1, mat, n=24, sens=1):
    """Couronne (bague, bande de frein, collerette) : rayons r0 à r1, de s0 à s1 le long de l'axe."""
    prof = [(r0, s0), (r1, s0), (r1, s1), (r0, s1), (r0, s0)]
    _revolution_axe(p, prof, mat, centre, axe, sens, n, fermer_haut=False, fermer_bas=False)


def _plaque_xz(p, poly, y0, y1, mat, biseau=0.0, segments=2):
    """Profil [(x, z), ...] extrudé selon Y de y0 à y1 (goussets, joues, flasques)."""
    p.extrusion_profil(poly, -y1, -y0, mat, biseau=biseau, segments=segments, transfo=rot_z(-90))


def _tuyau(p, points, r, mat, n=8, ferme=False):
    """Tube le long d'une polyligne 3D à repère transporté (pas de torsion quand la tangente devient verticale)."""
    P = []
    for q in points:
        q = Vector(q)
        if not P or (q - P[-1]).length > 1e-6:
            P.append(q)
    if ferme and (P[0] - P[-1]).length < 1e-6:
        P.pop()
    N = len(P)
    if N < 2:
        return
    T = []
    for i in range(N):
        t = (P[(i + 1) % N] - P[i - 1]) if ferme else (P[min(N - 1, i + 1)] - P[max(0, i - 1)])
        T.append(t.normalized())
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    U = [T[0].cross(ref).normalized()]
    for i in range(1, N + (1 if ferme else 0)):
        t0, t1 = T[i - 1], T[i % N]
        u = t0.rotation_difference(t1) @ U[-1]
        U.append((u - t1 * u.dot(t1)).normalized())
    derive = 0.0
    if ferme:  # on répartit l'écart de repère accumulé pour que la boucle se referme exactement
        u0, uN = U[0], U[N]
        derive = math.atan2(T[0].dot(u0.cross(uN)), u0.dot(uN))
    anneaux = []
    for i in range(N):
        t, u = T[i], U[i]
        v = t.cross(u)
        dec = -derive * i / N
        anneaux.append([P[i] + r * (math.cos(2 * math.pi * k / n + dec) * u + math.sin(2 * math.pi * k / n + dec) * v)
                        for k in range(n)])
    if ferme:
        anneaux.append(list(anneaux[0]))
    p.loft(anneaux, mat, ferme=True, capuchons=not ferme)


def _reperes(axe):
    if axe == "x":
        return Vector((0, 1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0))
    if axe == "y":
        return Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))
    return Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def _tore(p, centre, R, r, mat, axe="z", n=24, m=8, ech=(1.0, 1.0), transfo=None):
    """Tore de rayon moyen R et de section r (section aplatie avec ech = (radial, axial)) ; transfo optionnelle."""
    c = Vector(centre)
    u, v, w = _reperes(axe)
    sections = []
    for k in range(n):
        a = 2 * math.pi * k / n
        rd = u * math.cos(a) + v * math.sin(a)
        cc = c + rd * R
        sec = [cc + rd * (r * ech[0] * math.cos(2 * math.pi * j / m + math.pi / m))
               + w * (r * ech[1] * math.sin(2 * math.pi * j / m + math.pi / m)) for j in range(m)]
        if transfo is not None:
            sec = [transfo @ q for q in sec]
        sections.append(sec)
    sections.append(list(sections[0]))
    p.loft(sections, mat, ferme=True, capuchons=False)


def _volant(p, centre, R, mat, axe="z", rayons=4, mat_moyeu=None, transfo=None):
    """Volant de manœuvre : jante torique, rayons et moyeu (axe local X, Y ou Z, transfo optionnelle)."""
    rj = max(0.008, 0.075 * R)
    _tore(p, centre, R, rj, mat, axe=axe, n=20, m=6, transfo=transfo)
    c = Vector(centre)
    u, v, w = _reperes(axe)
    T = transfo if transfo is not None else Matrix.Identity(4)
    rm = max(0.018, 0.16 * R)
    for k in range(rayons):
        a = 2 * math.pi * k / rayons + math.pi / 4
        dr = u * math.cos(a) + v * math.sin(a)
        p.cylindre_axe(T @ (c + dr * rm * 0.8), T @ (c + dr * (R - rj * 0.5)), rj * 0.6, mat, n=6)
    p.cylindre_axe(T @ (c - w * 0.025), T @ (c + w * 0.02), rm, mat_moyeu or mat, n=10)


def _secteur(p, profil, mat, a0, a1, cx=0.0, cy=0.0, pas=12.0, lisse=True):
    """Profil fermé [(r, z), ...] (r > 0) balayé autour de l'axe vertical de a0 à a1 degrés (lentille, carter)."""
    plein = a1 - a0 >= 359.99
    n = max(2, int(math.ceil((a1 - a0) / pas)))
    sections = []
    for k in range(n + (0 if plein else 1)):
        a = math.radians(a0 + (a1 - a0) * k / n)
        c, s = math.cos(a), math.sin(a)
        sections.append([(cx + r * c, cy + r * s, z) for r, z in profil])
    if plein:
        sections.append(list(sections[0]))
    p.loft(sections, mat, ferme=True, capuchons=not plein, lisse=lisse)


def _miroir_x(p):
    """Retourne toute la géométrie de la pièce par rapport au plan X = 0 (version bâbord / tribord)."""
    bmesh.ops.scale(p.bm, vec=(-1, 1, 1), verts=p.bm.verts)
    bmesh.ops.reverse_faces(p.bm, faces=p.bm.faces)


def _boulons(p, pts, z0, h, r, mat, n=6):
    for x, y in pts:
        p.cylindre(x, y, z0, z0 + h, r, mat, n=n)


# ------------------------------------------------------------------ chaîne d'ancre
def _maillon(p, c, t, nrm, d, mat, n=10, m=5):
    """Maillon à étai de fil d : longueur 6 d, largeur 3,6 d, dans le plan (t, nrm), centré en c."""
    a, b = 2.5 * d, 1.3 * d
    h = n // 2
    pts = []
    for k in range(h + 1):
        ang = -math.pi / 2 + math.pi * k / h
        pts.append(c + t * ((a - b) + b * math.cos(ang)) + nrm * (b * math.sin(ang)))
    for k in range(h + 1):
        ang = math.pi / 2 + math.pi * k / h
        pts.append(c + t * (-(a - b) + b * math.cos(ang)) + nrm * (b * math.sin(ang)))
    _tuyau(p, pts, d / 2, mat, n=m, ferme=True)
    p.cylindre_axe(c - nrm * (b - 0.3 * d), c + nrm * (b - 0.3 * d), 0.28 * d, mat, n=6)  # étai


def _point_sur(P, L, s):
    for i in range(1, len(P)):
        if s <= L[i] or i == len(P) - 1:
            seg = L[i] - L[i - 1]
            t = 0.0 if seg < 1e-9 else (s - L[i - 1]) / seg
            return P[i - 1].lerp(P[i], max(0.0, min(1.0, t)))
    return P[-1]


def _chaine(p, chemin, d, axe, mat, depart=3.5):
    """Chaîne à maillons alternés (à plat / debout) le long d'une polyligne ; axe = axe du barbotin."""
    P = [Vector(q) for q in chemin]
    L = [0.0]
    for a, b in zip(P, P[1:]):
        L.append(L[-1] + (b - a).length)
    total = L[-1]
    axe = Vector(axe).normalized()
    s, k = depart * d, 0
    while s <= total - 3.0 * d + 1e-6:
        c = _point_sur(P, L, s)
        t = (_point_sur(P, L, min(total, s + 2 * d)) - _point_sur(P, L, max(0.0, s - 2 * d))).normalized()
        nrm = axe if k % 2 == 0 else t.cross(axe)
        nrm = (nrm - t * nrm.dot(t)).normalized()
        _maillon(p, c, t, nrm, d, mat)
        s += 4.0 * d
        k += 1


# ------------------------------------------------------------------ organes de machines de pont
def _bati(p, x0, x1, y0, y1, h, mat):
    """Massif soudé : caisson à raidisseurs extérieurs, plaque supérieure débordante, boulons de fondation."""
    p.boite(x0 + 0.03, y0 + 0.03, 0.0, x1 - 0.03, y1 - 0.03, h - 0.03, mat, biseau=0.006)
    p.boite(x0, y0, h - 0.03, x1, y1, h, mat, biseau=0.008)
    nb = max(2, int((x1 - x0) / 0.45))
    for k in range(nb + 1):
        x = x0 + 0.06 + (x1 - x0 - 0.12) * k / nb
        for y, s in ((y0 + 0.03, -1), (y1 - 0.03, 1)):
            _plaque_xz(p, [(x - 0.012, 0.0), (x + 0.012, 0.0), (x + 0.012, h - 0.03), (x - 0.012, h - 0.03)],
                       min(y, y + s * 0.03), max(y, y + s * 0.03), mat)
    pts = []
    for k in range(nb + 1):
        x = x0 + 0.06 + (x1 - x0 - 0.12) * (k + 0.5) / (nb + 1)
        pts += [(x, y0 + 0.022), (x, y1 - 0.022)]
    _boulons(p, pts, h, 0.018, 0.014, "metal_noir")


def _palier(p, x, y, zc, ra, z0, mat, w=0.16):
    """Palier à semelle : semelle boulonnée, corps trapézoïdal, chapeau demi-rond, graisseur."""
    rc = ra + 0.06
    L = 2 * rc + 0.20
    prof = [(y - L / 2, z0), (y + L / 2, z0), (y + L / 2, z0 + 0.045), (y + rc + 0.02, z0 + 0.075)]
    for k in range(9):
        a = math.pi * k / 8
        prof.append((y + rc * math.cos(a), zc + rc * math.sin(a)))
    prof += [(y - rc - 0.02, z0 + 0.075), (y - L / 2, z0 + 0.045)]
    p.extrusion_profil(prof, x - w / 2, x + w / 2, mat, biseau=0.008)
    _boulons(p, [(x + sx * (w / 2 - 0.04), y + sy * (L / 2 - 0.045)) for sx in (-1, 1) for sy in (-1, 1)],
             z0 + 0.045, 0.02, 0.016, "metal_noir")
    p.cylindre(x, y, zc + rc - 0.01, zc + rc + 0.03, 0.009, "laiton", n=6)


def _poupee(p, x_int, y, zc, R, L, mat, sens=-1):
    """Poupée (tête de touage) concave, collerette extérieure arrondie ; part de x_int vers l'extérieur."""
    prof = [(0.0, 0.0), (0.80 * R, 0.0), (0.84 * R, 0.025 * L), (0.78 * R, 0.10 * L), (0.66 * R, 0.33 * L),
            (0.64 * R, 0.55 * L), (0.70 * R, 0.76 * L), (0.86 * R, 0.88 * L), (R, 0.94 * L), (0.97 * R, L),
            (0.55 * R, L), (0.3 * R, 1.01 * L), (0.0, 1.01 * L)]
    _revolution_axe(p, prof, mat, (x_int, y, zc), "x", sens, n=28)


def _carter(p, x0, x1, y0, y1, z0, zc, z1, mat):
    """Carter de réducteur : caisson arrondi, plan de joint boulonné, nervures, trappe de visite, reniflard."""
    p.boite(x0, y0, z0, x1, y1, z1, mat, biseau=0.05, segments=3)
    p.boite(x0 - 0.012, y0 - 0.012, zc - 0.012, x1 + 0.012, y1 + 0.012, zc + 0.012, mat, biseau=0.006)
    nb = max(2, int((x1 - x0) / 0.16))
    _boulons(p, [(x0 + 0.03 + (x1 - x0 - 0.06) * k / nb, y) for k in range(nb + 1) for y in (y0 - 0.004, y1 + 0.004)],
             zc + 0.012, 0.016, 0.012, "metal_noir")
    for k in range(3):  # nervures verticales de la face avant
        x = x0 + (x1 - x0) * (k + 1) / 4
        p.boite(x - 0.012, y0 - 0.025, z0 + 0.02, x + 0.012, y0 + 0.01, zc - 0.03, mat, biseau=0.005)
    xm = (x0 + x1) / 2
    lt = min(0.4, (x1 - x0) * 0.5)
    p.boite(xm - lt / 2, (y0 + y1) / 2 - 0.18, z1 - 0.01, xm + lt / 2, (y0 + y1) / 2 + 0.18, z1 + 0.018, mat,
            biseau=0.006)
    _boulons(p, [(xm + sx * (lt / 2 - 0.025), (y0 + y1) / 2 + sy * 0.155) for sx in (-1, 0, 1) for sy in (-1, 1)],
             z1 + 0.018, 0.01, 0.01, "metal_noir")
    p.cylindre(x1 - 0.12, y1 - 0.12, z1 - 0.01, z1 + 0.06, 0.018, "metal_noir", n=8)
    p.cylindre(x1 - 0.12, y1 - 0.12, z1 + 0.06, z1 + 0.085, 0.032, "metal_noir", n=10, biseau=0.006)


def _moteur_hydraulique(p, x, y0, zc, mat, y_fond):
    """Moteur hydraulique d'axe Y sur la face arrière du carter, deux flexibles plongeant vers une traversée de pont."""
    _revolution_axe(p, [(0.0, 0.0), (0.19, 0.0), (0.19, 0.035), (0.16, 0.04), (0.16, 0.26), (0.13, 0.3),
                        (0.07, 0.31), (0.0, 0.31)], mat, (x, y0, zc), "y", 1, n=24)
    for dx in (-0.06, 0.06):
        p.cylindre(x + dx, y0 + 0.16, zc + 0.15, zc + 0.2, 0.028, "laiton", n=8)
        _tuyau(p, [(x + dx, y0 + 0.16, zc + 0.19), (x + dx, y0 + 0.17, zc + 0.27),
                   (x + dx * 1.5, y_fond - 0.06, zc + 0.24), (x + dx * 1.6, y_fond - 0.04, zc * 0.5),
                   (x + dx * 1.6, y_fond - 0.04, 0.06)], 0.02, "caoutchouc_noir", n=8)
    p.boite(x - 0.17, y_fond - 0.1, 0.0, x + 0.17, y_fond + 0.02, 0.07, mat, biseau=0.01)


def _frein_bande(p, x0, x1, y, zc, R, mat_bande, mat_volant, z_volant, z_bati, mat_support):
    """Tambour de frein, bande à garniture, tirant, broche verticale et volant de serrage à l'avant."""
    _revolution_axe(p, [(0.0, 0.0), (R - 0.01, 0.0), (R, 0.012), (R, x1 - x0 - 0.012), (R - 0.01, x1 - x0),
                        (0.0, x1 - x0)], "acier_galva", (x0, y, zc), "x", 1, n=32)
    _anneau(p, (x0, y, zc), "x", R - 0.002, R + 0.016, 0.02, x1 - x0 - 0.02, mat_bande, n=32)
    xm = (x0 + x1) / 2
    ys = y - R - 0.07
    p.boite_c(xm, y - R - 0.035, zc - 0.06, 0.1, 0.07, 0.1, mat_bande, biseau=0.01)
    p.boite_c(xm, ys + 0.01, (z_bati + zc - 0.1) / 2, 0.12, 0.12, zc - 0.1 - z_bati, mat_support, biseau=0.012)
    p.cylindre(xm, ys, zc - 0.11, z_volant, 0.022, "acier_galva", n=10)
    p.cylindre(xm, ys, zc - 0.11, zc - 0.03, 0.04, mat_support, n=12, biseau=0.008)
    _volant(p, (xm, ys, z_volant), 0.2, mat_volant, axe="z", rayons=4, mat_moyeu="metal_noir")


# ================================================================== bitte d'amarrage
def creer_bitte_amarrage(largeur=1.30, profondeur=0.50, hauteur=0.62, diametre=0.32, peinture="metal_noir",
                         tete=None):
    """Bitte double : deux fûts creux à chapeau débordant, cordon de soudure, semelle arrondie ; tete = couleur
    optionnelle du chapeau (ex. « peinture_blanche »)."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Bitte d'amarrage double", angle_lisse=ANGLE_LISSE)
    e = 0.04
    R = min(diametre / 2, (P / 2 - 0.02) / 1.3, (W / 4 - 0.02) / 1.3)
    Rc = 1.2 * R
    xb = W / 2 - 1.3 * R - 0.03
    p.prisme(_rect_arrondi(W, P, min(0.09, P * 0.22)), 0.0, e, peinture, biseau=0.008)
    fut = [(1.30 * R, e), (1.14 * R, e + 0.018), (1.04 * R, e + 0.045), (R, e + 0.09), (0.965 * R, (e + H) * 0.5),
           (R, H - 0.11), (1.08 * R, H - 0.08)]
    chapeau = [(1.08 * R, H - 0.08), (Rc, H - 0.058), (Rc, H - 0.022), (Rc - 0.012, H - 0.004), (Rc - 0.035, H),
               (0.0, H)]
    for x in (-xb, xb):
        p.revolution(fut, peinture, cx=x, n=28, fermer_haut=False)
        p.revolution(chapeau, tete or peinture, cx=x, n=28, fermer_bas=False)
    return p.objet()


# ================================================================== chaumard
def creer_chaumard(largeur=0.90, profondeur=0.40, hauteur=0.62, type="ferme", peinture="metal_noir"):
    """Chaumard d'amarrage. type « ferme » : chaumard Panama (anneau ovale à lèvres arrondies, axe de passage selon Y,
    sur piédestal à goussets) ; type « rouleaux » : chaumard universel à 2 rouleaux verticaux et 2 horizontaux."""
    W, P, H = largeur, profondeur, hauteur
    if type == "rouleaux":
        return _chaumard_rouleaux(W, P, H, peinture)
    p = Piece("Chaumard fermé", angle_lisse=ANGLE_LISSE)
    e = 0.03
    p.prisme(_rect_arrondi(W, P, 0.05), 0.0, e, peinture, biseau=0.006)
    t = min(0.13, 0.16 * W, 0.22 * H)          # épaisseur radiale de l'anneau
    D = P * 0.84                               # longueur de passage (selon Y)
    hs = 0.22 * H                              # hauteur du piédestal
    zr0 = hs - 0.3 * t
    Bo, Ao = (H - zr0) / 2, W / 2 - 0.01
    zc = (H + zr0) / 2
    a, b = Ao - t / 2, Bo - t / 2
    rc = min(a, b)
    # ligne moyenne (rectangle à coins arrondis / stade) dans le plan XZ, avec normale extérieure
    chemin = []
    for cx, cz, a0 in ((a - rc, b - rc, 0), (-a + rc, b - rc, 90), (-a + rc, -b + rc, 180), (a - rc, -b + rc, 270)):
        for k in range(6):
            ang = math.radians(a0 + 90 * k / 5)
            nx, nz = math.cos(ang), math.sin(ang)
            chemin.append((cx + rc * nx, zc + cz + rc * nz, nx, nz))
    # section : lèvre intérieure largement arrondie (évite de cisailler l'aussière), arêtes extérieures adoucies
    ri, ro = 0.45 * t, 0.015
    sec = []
    for (cu, cv, a0, r) in ((t / 2 - ro, D / 2 - ro, 0, ro), (-t / 2 + ri, D / 2 - ri, 90, ri),
                            (-t / 2 + ri, -D / 2 + ri, 180, ri), (t / 2 - ro, -D / 2 + ro, 270, ro)):
        for k in range(4):
            ang = math.radians(a0 + 90 * k / 3)
            sec.append((cu + r * math.cos(ang), cv + r * math.sin(ang)))
    sections = [[(x + u * nx, v, z + u * nz) for u, v in sec] for x, z, nx, nz in chemin]
    sections.append(list(sections[0]))
    p.loft(sections, peinture, ferme=True, capuchons=False)
    # piédestal et goussets latéraux
    wp = 2 * (a - rc) + 0.6 * t if a > rc else 0.5 * W
    wp = max(0.35 * W, min(wp, 0.7 * W))
    p.boite(-wp / 2, -D / 2 + 0.01, e, wp / 2, D / 2 - 0.01, zr0 + 0.35 * t, peinture, biseau=0.012)
    for s in (-1, 1):
        for y in (-D * 0.3, D * 0.3):
            xa, xb = s * wp / 2, s * (W / 2 - 0.03)
            poly = [(xa, e), (xb, e), (xb, e + 0.02), (xa, hs)]
            _plaque_xz(p, poly if s > 0 else list(reversed(poly)), y - 0.012, y + 0.012, peinture)
    return p.objet()


def _chaumard_rouleaux(W, P, H, peinture):
    p = Piece("Chaumard à rouleaux", angle_lisse=ANGLE_LISSE)
    e = 0.03
    p.prisme(_rect_arrondi(W, P, 0.05), 0.0, e, peinture, biseau=0.006)
    jw = 0.07                                          # épaisseur des joues
    p.boite(-W / 2 + 0.01, -P / 2 + 0.02, e, -W / 2 + 0.01 + jw, P / 2 - 0.02, H, peinture, biseau=0.012)
    p.boite(W / 2 - 0.01 - jw, -P / 2 + 0.02, e, W / 2 - 0.01, P / 2 - 0.02, H, peinture, biseau=0.012)
    p.boite(-W / 2 + 0.01, -P / 2 + 0.02, H - 0.07, W / 2 - 0.01, P / 2 - 0.02, H, peinture, biseau=0.012)
    p.boite(-W / 2 + 0.01, -P / 2 + 0.02, e, W / 2 - 0.01, P / 2 - 0.02, e + 0.08, peinture, biseau=0.01)
    xi = W / 2 - 0.01 - jw
    rv = min(0.085, 0.12 * W)
    rh = min(0.075, (H - 0.15) * 0.18)
    yv, yh = -P / 2 + 0.03 + rv, P / 2 - 0.03 - rh
    # rouleaux verticaux (avant) et horizontaux (arrière), axes dans les joues
    for s in (-1, 1):
        x = s * (xi - rv - 0.005)
        p.cylindre(x, yv, e + 0.08, H - 0.07, rv, "acier_galva", n=20)
        for z in (e + 0.1, H - 0.09):
            p.cylindre(x, yv, z - 0.012, z + 0.012, rv + 0.012, "acier_galva", n=20, biseau=0.004)
        p.cylindre(x, yv, H, H + 0.0, 0.03, peinture, n=8) if False else None
    for z in (e + 0.08 + rh + 0.005, H - 0.07 - rh - 0.005):
        p.cylindre_axe((-xi, yh, z), (xi, yh, z), rh, "acier_galva", n=20)
        for s in (-1, 1):
            p.cylindre_axe((s * (xi - 0.03), yh, z), (s * xi, yh, z), rh + 0.012, "acier_galva", n=20)
    for s in (-1, 1):  # chapeaux de paliers sur les joues
        for z in (e + 0.08 + rh + 0.005, H - 0.07 - rh - 0.005):
            p.cylindre_axe((s * (W / 2 - 0.01), yh, z), (s * (W / 2 - 0.0), yh, z), 0.04, "metal_noir", n=10)
    return p.objet()


# ================================================================== cabestan
def creer_cabestan(largeur=0.90, profondeur=1.20, hauteur=1.00, peinture="peinture_grise", poupee="acier_galva",
                   pedale=True):
    """Cabestan électrique à axe vertical : embase boulonnée, carter conique, cloche concave à 8 nervures, chapeau ;
    pédale de commande sous arceau à l'avant (-Y) si pedale."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Cabestan", angle_lisse=ANGLE_LISSE)
    Rb = min(W / 2, ((P - 0.30) / 2) if pedale else P / 2)
    yc = P / 2 - Rb if pedale else 0.0
    zd0, zd1 = 0.26 * H, 0.86 * H                         # cloche
    Rd = 0.52 * Rb
    p.revolution([(Rb, 0.0), (Rb, 0.03), (Rb - 0.01, 0.04), (0.74 * Rb, 0.045), (0.72 * Rb, 0.07),
                  (0.62 * Rb, zd0 - 0.04), (0.58 * Rb, zd0 - 0.02), (0.0, zd0 - 0.02)], peinture, cy=yc, n=32)
    _boulons(p, [(yc * 0 + (Rb - 0.045) * math.cos(2 * math.pi * k / 12),
                  yc + (Rb - 0.045) * math.sin(2 * math.pi * k / 12)) for k in range(12)], 0.03, 0.018, 0.016,
             "metal_noir")
    hd = zd1 - zd0
    cloche = [(0.0, zd0 - 0.02), (0.68 * Rb, zd0 - 0.02), (0.68 * Rb, zd0 + 0.015), (Rd * 1.05, zd0 + 0.05),
              (Rd * 0.92, zd0 + 0.35 * hd), (Rd * 0.88, zd0 + 0.55 * hd), (Rd * 0.94, zd0 + 0.85 * hd),
              (Rd * 1.08, zd1 - 0.02), (0.62 * Rb, zd1), (0.62 * Rb, zd1 + 0.025), (0.5 * Rb, H - 0.04),
              (0.3 * Rb, H - 0.01), (0.0, H)]
    p.revolution(cloche, poupee, cy=yc, n=32)
    # nervures (empreintes de touage) qui suivent le profil de la cloche
    prof_n = [(Rd * 1.05 - 0.01, zd0 + 0.05), (Rd * 1.05 + 0.03, zd0 + 0.06), (Rd * 0.92 + 0.028, zd0 + 0.35 * hd),
              (Rd * 0.88 + 0.026, zd0 + 0.55 * hd), (Rd * 0.94 + 0.028, zd0 + 0.85 * hd),
              (Rd * 1.08 + 0.01, zd1 - 0.03), (Rd * 1.08 - 0.02, zd1 - 0.03), (Rd * 0.94 - 0.02, zd0 + 0.85 * hd),
              (Rd * 0.88 - 0.02, zd0 + 0.55 * hd), (Rd * 0.92 - 0.02, zd0 + 0.35 * hd)]
    for k in range(8):
        p.extrusion_profil(prof_n, -0.014, 0.014, poupee, biseau=0.004,
                           transfo=translation(0, yc, 0) @ rot_z(45 * k + 22.5) @ rot_z(-90))
    if pedale:
        yp = -P / 2 + 0.13
        p.boite(-0.17, yp - 0.12, 0.0, 0.17, yp + 0.12, 0.02, peinture, biseau=0.005)
        p.boite(-0.09, yp - 0.09, 0.02, 0.09, yp + 0.09, 0.06, "metal_noir", biseau=0.01)
        p.boite(-0.075, yp - 0.08, 0.055, 0.075, yp + 0.08, 0.075, "caoutchouc_noir", biseau=0.008,
                transfo=rot_x(-6, (0, yp + 0.08, 0.06)))
        _tuyau(p, [(-0.15, yp + 0.1, 0.02), (-0.15, yp + 0.1, 0.17), (-0.15, yp - 0.06, 0.2), (-0.15, yp - 0.11, 0.17),
                   (-0.15, yp - 0.11, 0.02)], 0.012, "peinture_jaune", n=8)
        _tuyau(p, [(0.15, yp + 0.1, 0.02), (0.15, yp + 0.1, 0.17), (0.15, yp - 0.06, 0.2), (0.15, yp - 0.11, 0.17),
                   (0.15, yp - 0.11, 0.02)], 0.012, "peinture_jaune", n=8)
        p.cylindre_axe((-0.15, yp - 0.06, 0.2), (0.15, yp - 0.06, 0.2), 0.012, "peinture_jaune", n=8)
        _tuyau(p, [(0.0, yp + 0.09, 0.03), (0.0, yp + 0.2, 0.025), (0.0, yc - Rb + 0.02, 0.02)], 0.012,
               "caoutchouc_noir", n=6)
    return p.objet()


# ================================================================== guindeau
def creer_guindeau(largeur=3.2, profondeur=3.0, chaine=0.064, peinture="peinture_grise", miroir=False):
    """Guindeau d'ancre : poupée, palier, carter de réducteur et moteur hydraulique, palier, barbotin à 5 empreintes,
    tambour de frein à bande et volant, palier ; levier d'embrayage ; chaîne à étais venant du manchon d'écubier
    (avant, -Y) par le stoppeur à guillotine et plongeant dans le puits à chaîne. Arbre selon X (largeur >= 2,6 m,
    profondeur >= 2,4 m) ; miroir=True place le barbotin du côté -X."""
    W, P, d = largeur, profondeur, chaine
    p = Piece("Guindeau", angle_lisse=ANGLE_LISSE)
    Rp = 6.5 * d                      # rayon primitif du barbotin
    Rf = Rp + 1.3 * d                 # joues
    hb = 0.22                         # massif
    zc = hb + Rf + 0.07               # axe de l'arbre
    ra = 0.075
    Lp, Rpo = 0.48, 0.30
    wp = 0.16
    jw = 0.07
    lw = 2 * jw + 3.6 * d + 0.04
    lf, Rfr = 0.16, Rf - 0.02
    fixe = Lp + 0.05 + wp + 0.05 + 0.05 + wp + 0.06 + lw + 0.04 + lf + 0.04 + wp
    wc = max(0.6, min(1.3, W - fixe - 0.06))
    x = -(fixe + wc) / 2
    x_pou = x; x += Lp + 0.05
    x_pA = x + wp / 2; x += wp + 0.05
    x_c0 = x; x += wc
    x_c1 = x; x += 0.05
    x_pB = x + wp / 2; x += wp + 0.06
    x_w0 = x; x += lw
    x_w1 = x; x += 0.04
    x_f0 = x; x += lf
    x_f1 = x; x += 0.04
    x_pC = x + wp / 2
    xw = (x_w0 + x_w1) / 2
    yw = P / 2 - 0.95
    # massif, paliers, arbre, poupée
    _bati(p, x_pA - 0.13, x_pC + 0.13, yw - 0.6, yw + 0.62, hb, peinture)
    for xp in (x_pA, x_pB, x_pC):
        _palier(p, xp, yw, zc, ra, hb, peinture, wp)
    p.cylindre_axe((x_pou + Lp - 0.02, yw, zc), (x_pC + wp / 2 + 0.025, yw, zc), ra, "acier_galva", n=16)
    _revolution_axe(p, [(0.0, 0.0), (ra + 0.02, 0.0), (ra + 0.02, 0.03), (0.0, 0.045)], "acier_galva",
                    (x_pC + wp / 2 + 0.01, yw, zc), "x", 1, n=16)
    _poupee(p, x_pou + Lp, yw, zc, Rpo, Lp, "acier_galva", sens=-1)
    # carter et moteur
    _carter(p, x_c0, x_c1, yw - 0.45, yw + 0.45, hb, zc, zc + 0.4, peinture)
    _moteur_hydraulique(p, (x_c0 + x_c1) / 2, yw + 0.45, zc - 0.05, peinture, P / 2 - 0.08)
    # barbotin : joues, noyau, dents (empreintes)
    joue = [(0.0, 0.0), (Rf - 0.02, 0.0), (Rf, 0.015), (Rf, jw - 0.015), (Rf - 0.02, jw), (0.0, jw)]
    _revolution_axe(p, joue, "metal_noir", (x_w0, yw, zc), "x", 1, n=32)
    _revolution_axe(p, joue, "metal_noir", (x_w1, yw, zc), "x", -1, n=32)
    p.cylindre_axe((x_w0 + jw - 0.01, yw, zc), (x_w1 - jw + 0.01, yw, zc), Rp - 1.0 * d, "metal_noir", n=24)
    for k in range(5):
        ang = 72 * k + 18
        for x0, x1 in ((x_w0 + jw - 0.005, x_w0 + jw + 0.035), (x_w1 - jw - 0.035, x_w1 - jw + 0.005)):
            p.boite(x0, yw - 0.6 * d, zc + Rp - 1.05 * d, x1, yw + 0.6 * d, zc + Rf - 0.03, "metal_noir",
                    biseau=0.006, transfo=rot_x(ang, (0, yw, zc)))
    # frein et embrayage
    _frein_bande(p, x_f0, x_f1, yw, zc, Rfr, "metal_noir", "peinture_jaune", zc + 0.38, hb, peinture)
    xl = (x_pB + wp / 2 + x_w0) / 2
    _anneau(p, (xl - 0.025, yw, zc), "x", ra, ra + 0.035, 0.0, 0.05, "metal_noir", n=16)
    p.cylindre_axe((xl, yw, zc + ra), (xl, yw - 0.28, zc + 0.5), 0.018, "metal_noir", n=8)
    p.sphere(xl, yw - 0.28, zc + 0.5, 0.035, "plastique_rouge", segments=12, anneaux=6)
    # chemin de la chaîne : manchon d'écubier -> stoppeur -> dessus du barbotin -> puits à chaîne
    yh = -P / 2 + 0.25
    S = Vector((0.0, yh, 0.14))
    O = Vector((0.0, yw, zc))
    so = S - O
    dist = math.hypot(so.y, so.z)
    th_s = math.atan2(so.z, so.y)
    th_t = th_s - math.acos(Rp / dist)
    chemin = [(xw, S.y, S.z)]
    nb = 14
    for k in range(nb + 1):
        th = th_t + (0.0 - th_t) * k / nb
        chemin.append((xw, yw + Rp * math.cos(th), zc + Rp * math.sin(th)))
    chemin.append((xw, yw + Rp, hb + 0.04))
    _chaine(p, chemin, d, (1, 0, 0), "metal_noir")
    # manchon d'écubier (pont) et puits à chaîne (sur le massif)
    _revolution_axe(p, [(0.13, 0.0), (0.25, 0.0), (0.25, 0.02), (0.21, 0.04), (0.18, 0.1), (0.19, 0.13),
                        (0.17, 0.145), (0.14, 0.13), (0.13, 0.03), (0.13, 0.0)], peinture, (xw, yh, 0.0), "z",
                    n=28, fermer_haut=False, fermer_bas=False)
    p.cylindre(xw, yh, 0.0, 0.03, 0.135, "caoutchouc_noir", n=20)
    _revolution_axe(p, [(0.12, hb), (0.2, hb), (0.2, hb + 0.02), (0.15, hb + 0.04), (0.12, hb + 0.03),
                        (0.12, hb)], peinture, (xw, yw + Rp, 0.0), "z", n=24, fermer_haut=False, fermer_bas=False)
    p.cylindre(xw, yw + Rp, hb, hb + 0.012, 0.125, "caoutchouc_noir", n=20)
    # stoppeur à guillotine posé sur le trajet de la chaîne
    T = Vector((0.0, yw + Rp * math.cos(th_t), zc + Rp * math.sin(th_t)))
    def z_ch(y):
        return S.z + (T.z - S.z) * (y - S.y) / (T.y - S.y)
    ys0, ys1 = S.y + 0.32, S.y + 0.82
    p.boite(xw - 0.28, ys0 - 0.04, 0.0, xw + 0.28, ys1 + 0.04, 0.03, peinture, biseau=0.006)
    ec = 2.0 * d + 0.03
    for s in (-1, 1):
        prof = [(ys0, 0.03), (ys1, 0.03), (ys1, z_ch(ys1) + 0.8 * d), (ys0 + 0.08, z_ch(ys0 + 0.08) + 0.8 * d),
                (ys0, z_ch(ys0) - 0.4 * d)]
        p.extrusion_profil(prof, xw + s * ec, xw + s * (ec + 0.045), peinture, biseau=0.008)
    yr = ys0 + 0.12
    p.cylindre_axe((xw - ec, yr, z_ch(yr) - 2.0 * d - 0.045), (xw + ec, yr, z_ch(yr) - 2.0 * d - 0.045), 0.045,
                   "acier_galva", n=14)
    yg = (ys0 + ys1) / 2 + 0.1
    zg = z_ch(yg) + 2.0 * d + 0.07
    p.cylindre_axe((xw - ec - 0.06, yg + 0.12, zg - 0.03), (xw + ec + 0.06, yg + 0.12, zg - 0.03), 0.028,
                   "acier_galva", n=10)
    p.boite(xw - ec + 0.01, yg - 0.04, zg - 0.05, xw + ec - 0.01, yg + 0.14, zg + 0.0, "peinture_jaune",
            biseau=0.008)
    p.boite(xw - 0.035, yg - 0.04, zg - 0.02, xw + 0.035, yg + 0.02, zg + 0.22, "peinture_jaune", biseau=0.008)
    _tuyau(p, [(xw - 0.09, yg - 0.01, zg + 0.18), (xw - 0.09, yg - 0.01, zg + 0.3), (xw + 0.09, yg - 0.01, zg + 0.3),
               (xw + 0.09, yg - 0.01, zg + 0.18)], 0.014, "metal_noir", n=8)
    if miroir:
        _miroir_x(p)
    return p.objet()


# ================================================================== treuil d'amarrage
def creer_treuil_amarrage(largeur=3.0, profondeur=2.0, cordage="tissu_beige", peinture="peinture_grise",
                          diametre_cordage=0.064, miroir=False):
    """Treuil d'amarrage : poupée, carter et moteur hydraulique, tambour divisé (stockage + travail) garni d'aussière
    en spires jointives, frein à bande et volant, trois paliers sur massif. Arbre selon X ; miroir=True inverse."""
    W, P, dc = largeur, profondeur, diametre_cordage
    p = Piece("Treuil d'amarrage", angle_lisse=ANGLE_LISSE)
    hb, Rj, rb, ra = 0.22, 0.55, 0.24, 0.08
    zc = hb + Rj + 0.07
    Lp, Rpo, wp, jw = 0.46, 0.29, 0.16, 0.045
    ls, lt, lf = 0.72, 0.36, 0.15
    ltamb = jw + ls + jw + lt + jw
    fixe = Lp + 0.05 + wp + 0.05 + 0.05 + wp + 0.05 + ltamb + 0.02 + lf + 0.04 + wp
    wc = max(0.55, min(1.1, W - fixe - 0.06))
    x = -(fixe + wc) / 2
    x_pou = x; x += Lp + 0.05
    x_pA = x + wp / 2; x += wp + 0.05
    x_c0 = x; x += wc
    x_c1 = x; x += 0.05
    x_pB = x + wp / 2; x += wp + 0.05
    x_t0 = x; x += ltamb
    x_t1 = x; x += 0.02
    x_f0 = x; x += lf
    x_f1 = x; x += 0.04
    x_pC = x + wp / 2
    yw = P / 2 - 0.95
    _bati(p, x_pA - 0.13, x_pC + 0.13, yw - 0.55, yw + 0.55, hb, peinture)
    for xp in (x_pA, x_pB, x_pC):
        _palier(p, xp, yw, zc, ra, hb, peinture, wp)
    p.cylindre_axe((x_pou + Lp - 0.02, yw, zc), (x_pC + wp / 2 + 0.025, yw, zc), ra, "acier_galva", n=16)
    _poupee(p, x_pou + Lp, yw, zc, Rpo, Lp, "acier_galva", sens=-1)
    _carter(p, x_c0, x_c1, yw - 0.42, yw + 0.42, hb, zc, zc + 0.36, peinture)
    _moteur_hydraulique(p, (x_c0 + x_c1) / 2, yw + 0.42, zc - 0.05, peinture, P / 2 - 0.08)
    # tambour divisé : joues, fûts, aussière
    joue = [(0.0, 0.0), (Rj - 0.015, 0.0), (Rj, 0.012), (Rj, jw - 0.012), (Rj - 0.015, jw), (0.0, jw)]
    xs0 = x_t0 + jw
    xs1 = xs0 + ls
    xt0 = xs1 + jw
    xt1 = xt0 + lt
    for xj in (x_t0, xs1, xt1):
        _revolution_axe(p, joue, peinture, (xj, yw, zc), "x", 1, n=36)
    for k in range(8):  # raidisseurs des joues extrêmes
        for xj, s in ((x_t0, -1), (xt1 + jw, 1)):
            p.boite(xj + (s * 0.03 if s > 0 else -0.03), yw - 0.012, zc + rb, xj, yw + 0.012, zc + Rj - 0.05, peinture,
                    transfo=rot_x(45 * k, (0, yw, zc)))
    rr = dc / 2
    for x0, x1, rc in ((xs0, xs1, Rj - 0.13), (xt0, xt1, 0.36)):
        p.cylindre_axe((x0 - 0.002, yw, zc), (x1 + 0.002, yw, zc), rb, peinture, n=24)
        p.cylindre_axe((x0, yw, zc), (x1, yw, zc), rc - rr * 0.7, cordage, n=28)
        tours = max(1, int((x1 - x0 - 2 * rr) / (2 * rr)))
        pas = (x1 - x0 - 2 * rr) / tours
        pts = []
        nseg = 18
        for k in range(tours * nseg + 1):
            th = 2 * math.pi * k / nseg
            pts.append((x0 + rr + pas * k / nseg, yw - rc * math.sin(th), zc + rc * math.cos(th)))
        _tuyau(p, pts, rr, cordage, n=6)
    # frein sur la joue extérieure
    _frein_bande(p, x_f0, x_f1, yw, zc, Rj - 0.04, "metal_noir", "peinture_jaune", zc + 0.32, hb, peinture)
    if miroir:
        _miroir_x(p)
    return p.objet()


# ================================================================== radar
def creer_radar(largeur=2.60, profondeur=0.70, hauteur=1.25, socle=True, coque="polyester_blanc",
                chaise="metal_peint_blanc"):
    """Antenne radar à réseau en barre (largeur = longueur de la barre : 2,6 m bande X, 3,9 m bande S) sur boîtier
    d'entraînement et joint tournant, posée sur une chaise (socle) ; face rayonnante vers -Y."""
    W, P = largeur, profondeur
    p = Piece("Radar", angle_lisse=35.0)
    hb = 0.30 if W < 3.2 else 0.34                       # hauteur de la barre
    H = max(hauteur, hb + 0.47 + (0.12 if socle else 0.0)) if socle else hb + 0.47
    zb = H - hb
    z1 = zb - 0.05                                      # haut du boîtier
    z0 = z1 - 0.40                                      # bas du boîtier
    if socle:
        ls = min(0.5, P - 0.02, W)
        p.boite(-ls / 2, -ls / 2, 0.0, ls / 2, ls / 2, 0.025, chaise, biseau=0.006)
        p.boite(-0.12, -0.12, 0.025, 0.12, 0.12, z0 - 0.02, chaise, biseau=0.01)
        p.boite(-0.24, -min(0.3, P / 2 - 0.01), z0 - 0.025, 0.24, min(0.3, P / 2 - 0.01), z0, chaise, biseau=0.006)
        for ang in (0, 90, 180, 270):
            poly = [(0.12, 0.025), (ls / 2 - 0.02, 0.025), (ls / 2 - 0.02, 0.045), (0.12, min(0.3, z0 - 0.05))]
            p.extrusion_profil([(y, z) for y, z in poly], -0.008, 0.008, chaise, transfo=rot_z(ang) @ rot_z(90))
    # boîtier d'entraînement (loft de rectangles arrondis)
    secs = []
    for z, lx, ly in ((z0, 0.42, 0.56), (z0 + 0.03, 0.44, 0.58), (z0 + 0.27, 0.42, 0.54), (z0 + 0.34, 0.34, 0.42),
                      (z0 + 0.38, 0.22, 0.24), (z1, 0.17, 0.17)):
        ly = min(ly, P - 0.02)
        secs.append([(x, y, z) for x, y in _rect_arrondi(lx, ly, min(lx, ly) * 0.25, seg=3)])
    p.loft(secs, coque, ferme=True, capuchons=True)
    p.boite(-0.15, -min(0.28, P / 2 - 0.005), z0 + 0.06, 0.15, -min(0.27, P / 2 - 0.015), z0 + 0.24, coque,
            biseau=0.008)
    p.cylindre(0.0, 0.0, z1 - 0.01, zb + 0.01, 0.075, "plastique_gris", n=20)
    p.cylindre(0.0, 0.0, zb - 0.03, zb + 0.005, 0.09, coque, n=20, biseau=0.006)
    # barre rayonnante : face avant plane, dos incliné, extrémités arrondies
    prof = [(-0.075, 0.0), (0.06, 0.0), (0.075, 0.03), (0.055, hb * 0.62), (0.03, hb - 0.015), (-0.02, hb),
            (-0.075, hb - 0.02)]
    p.extrusion_profil([(y, zb + z) for y, z in prof], -W / 2, W / 2, coque, biseau=0.03, segments=3)
    p.extrusion_profil([(y, zb + z) for y, z in ((-0.077, 0.03), (-0.074, 0.03), (-0.074, hb - 0.04),
                                                 (-0.077, hb - 0.04))], -W / 2 + 0.08, W / 2 - 0.08, "plastique_gris")
    return p.objet()


# ================================================================== dôme satellite
def creer_dome_satellite(largeur=1.30, profondeur=1.30, hauteur=1.75, socle=True, radome="polyester_blanc",
                         fut="metal_peint_blanc"):
    """Radôme VSAT (sphère tronquée sur embase) monté sur un fût à brides et goussets."""
    D = min(largeur, profondeur)
    H = hauteur
    p = Piece("Dôme satellite", angle_lisse=35.0)
    Rs = min(D / 2, (H - (0.15 if socle else 0.0) - 0.1) / 1.52)
    c25 = math.cos(math.radians(25))
    Rb = Rs * c25
    h_dome = Rs * (1 + math.sin(math.radians(25)))
    z0 = H - h_dome - 0.1 if socle else 0.0
    if socle:
        rf = min(Rb, 0.45)
        p.cylindre(0.0, 0.0, 0.0, 0.025, rf * 0.75, fut, n=24, biseau=0.006)
        p.cylindre(0.0, 0.0, 0.025, z0 - 0.025, 0.11, fut, n=20)
        p.cylindre(0.0, 0.0, z0 - 0.025, z0, rf * 0.8, fut, n=24, biseau=0.006)
        for k in range(4):
            poly = [(0.11, 0.025), (rf * 0.72, 0.025), (rf * 0.72, 0.045), (0.11, min(0.35, z0 * 0.5))]
            p.extrusion_profil(poly, -0.008, 0.008, fut, transfo=rot_z(90 * k + 45) @ rot_z(90))
            poly = [(0.11, z0 - 0.025), (rf * 0.76, z0 - 0.025), (rf * 0.76, z0 - 0.045), (0.11, z0 - 0.2)]
            p.extrusion_profil(poly, -0.008, 0.008, fut, transfo=rot_z(90 * k + 45) @ rot_z(90))
    # embase du radôme (plateau gris) puis dôme
    p.revolution([(0.0, z0), (Rb - 0.02, z0), (Rb, z0 + 0.02), (Rb, z0 + 0.08), (Rb - 0.01, z0 + 0.095),
                  (0.0, z0 + 0.095)], "plastique_gris", n=40)
    dome = []
    for k in range(16):
        th = math.radians(-25 + 115 * k / 15)
        dome.append((Rs * math.cos(th) if k < 15 else 0.0, z0 + 0.1 + Rs * (math.sin(th) + math.sin(math.radians(25)))))
    dome[0] = (Rb - 0.005, z0 + 0.1)
    dome = [(Rb - 0.01, z0 + 0.09)] + dome
    p.revolution(dome, radome, n=40)
    return p.objet()


# ================================================================== antenne fouet
def creer_antenne_fouet(largeur=0.22, profondeur=0.22, hauteur=2.60, fouet="polyester_blanc"):
    """Antenne fouet (VHF 2,6 m, MF/HF 6 m) : platine, tube support, rotule rabattable, embase d'adaptation,
    brin conique en fibre de verre à bagues et embout ; câble coaxial le long du support."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Antenne fouet", angle_lisse=ANGLE_LISSE)
    rp = min(W, P) / 2
    p.cylindre(0.0, 0.0, 0.0, 0.018, rp * 0.9, "inox_brosse", n=16, biseau=0.004)
    _boulons(p, _cercle(rp * 0.7, 4, a0=math.pi / 4), 0.018, 0.012, 0.011, "inox_brosse")
    zt = min(0.35, 0.12 * H)
    p.cylindre(0.0, 0.0, 0.018, zt, 0.03, "inox_brosse", n=12)
    p.cylindre(0.0, 0.0, zt, zt + 0.05, 0.038, "inox_brosse", n=12, biseau=0.006)   # rotule
    p.cylindre_axe((-0.045, 0.0, zt + 0.025), (0.045, 0.0, zt + 0.025), 0.012, "inox_brosse", n=8)
    ze = zt + 0.05
    he = min(0.3, 0.12 * H)
    p.revolution([(0.0, ze), (0.034, ze), (0.034, ze + 0.04), (0.03, ze + 0.06), (0.028, ze + he - 0.02),
                  (0.02, ze + he), (0.0, ze + he)], fouet, n=14)
    p.cylindre(0.0, 0.0, ze + 0.04, ze + 0.07, 0.036, "caoutchouc_noir", n=14)
    zf = ze + he
    p.cylindre(0.0, 0.0, zf, H - 0.02, 0.016, fouet, n=10, r_haut=0.0065)
    for f in (0.3, 0.62):  # bagues de raccordement des brins
        z = zf + f * (H - zf)
        r = 0.016 + (0.0065 - 0.016) * f
        p.cylindre(0.0, 0.0, z - 0.02, z + 0.02, r + 0.003, "chrome", n=10)
    p.sphere(0.0, 0.0, H - 0.012, 0.012, "plastique_noir", segments=10, anneaux=5)
    _tuyau(p, [(0.0, 0.034, 0.018), (0.0, 0.036, zt - 0.02), (0.0, 0.04, ze + 0.02)], 0.006, "caoutchouc_noir", n=6)
    return p.objet()


# ================================================================== projecteur
def creer_projecteur_pont(largeur=0.50, profondeur=0.62, hauteur=1.30, diametre=0.32, pied=True, allume=False,
                          corps="metal_peint_blanc"):
    """Projecteur de recherche orientable : corps cylindrique, réflecteur, glace, lyre et tourelle, poignée arrière ;
    sur fût boulonné si pied (sinon sur embase basse). Faisceau vers -Y."""
    W, P = largeur, profondeur
    p = Piece("Projecteur de pont", angle_lisse=ANGLE_LISSE)
    R = min(diametre / 2, (W - 0.12) / 2 / 1.06)
    Lb = min(0.5, P - 0.12)
    H = hauteur if pied else 0.25 + 2.2 * R
    zl = H - 1.06 * R
    y_ar = P / 2 - 0.09                                 # arrière du corps (la poignée dépasse)
    y_av = y_ar - Lb
    yc = (y_ar + y_av) / 2
    # corps : profil de l'arrière (0) vers l'avant (Lb), puis cuvette du réflecteur
    corps_prof = [(0.0, 0.0), (0.55 * R, 0.0), (0.82 * R, 0.04), (0.97 * R, 0.11), (R, 0.16), (R, Lb - 0.035),
                  (1.06 * R, Lb - 0.03), (1.06 * R, Lb), (0.9 * R, Lb), (0.9 * R, Lb - 0.04)]
    _revolution_axe(p, corps_prof, corps, (0.0, y_ar, zl), "y", -1, n=28, fermer_haut=False)
    refl = [(0.9 * R, Lb - 0.04), (0.7 * R, Lb - 0.075), (0.4 * R, Lb - 0.11), (0.12 * R, Lb - 0.125), (0.0, Lb - 0.128)]
    _revolution_axe(p, refl, "chrome", (0.0, y_ar, zl), "y", -1, n=28, fermer_bas=False)
    p.sphere(0.0, y_ar - (Lb - 0.1), zl, 0.03, "emissif_blanc" if allume else "verre", segments=12, anneaux=6)
    _revolution_axe(p, [(0.0, 0.0), (0.9 * R, 0.0), (0.9 * R, 0.006), (0.0, 0.006)],
                    "emissif_blanc" if allume else "verre", (0.0, y_av + 0.018, zl), "y", -1, n=28)
    for k in range(6):  # ailettes de refroidissement arrière
        a = 2 * math.pi * k / 6
        p.boite_c(0.0, y_ar - 0.12, zl, 0.008, 0.12, 0.05, corps,
                  transfo=rot_y(math.degrees(a), (0, y_ar - 0.12, zl)) @ translation(0, 0, R * 0.95))
    _tuyau(p, [(-0.08, y_ar - 0.04, zl + 0.5 * R), (-0.08, y_ar + 0.05, zl + 0.45 * R), (0.08, y_ar + 0.05, zl + 0.45 * R),
               (0.08, y_ar - 0.04, zl + 0.5 * R)], 0.012, "metal_noir", n=8)
    # lyre et tourelle
    xa = R + 0.035
    zt = zl - R - 0.08
    for s in (-1, 1):
        p.boite(s * xa - 0.012, yc - 0.035, zt, s * xa + 0.012, yc + 0.035, zl + 0.03, corps, biseau=0.008)
        p.cylindre_axe((s * (xa + 0.012), yc, zl), (s * (xa + 0.04), yc, zl), 0.035, "metal_noir", n=12)
        p.cylindre_axe((s * R * 0.99, yc, zl), (s * (xa - 0.012), yc, zl), 0.025, corps, n=10)
    p.boite(-xa - 0.012, yc - 0.035, zt, xa + 0.012, yc + 0.035, zt + 0.025, corps, biseau=0.008)
    p.cylindre(0.0, yc, zt - 0.07, zt, 0.09, corps, n=20, biseau=0.01)
    p.cylindre(0.0, yc, zt - 0.075, zt - 0.06, 0.1, "metal_noir", n=20)
    rb = min(W, P) / 2 - 0.01
    if pied:
        p.cylindre(0.0, yc, 0.0, 0.025, min(rb, 0.2), corps, n=24, biseau=0.006)
        _boulons(p, _cercle(min(rb, 0.2) - 0.035, 6, 0.0, yc), 0.025, 0.014, 0.012, "metal_noir")
        p.cylindre(0.0, yc, 0.025, zt - 0.075, 0.055, corps, n=16)
        p.cylindre(0.0, yc, 0.025, 0.1, 0.075, corps, n=16, r_haut=0.055)
    else:
        p.cylindre(0.0, yc, 0.0, zt - 0.075, min(rb, 0.16), corps, n=24, biseau=0.01)
    return p.objet()


# ================================================================== ventilation
def creer_manche_a_air(largeur=0.70, profondeur=0.70, hauteur=0.95, diametre=0.40, type="champignon",
                       peinture="peinture_blanche"):
    """Manche à air. type « champignon » : conduit, toile pare-flammes sous un chapeau bombé, volant de fermeture ;
    type « col_de_cygne » : conduit recourbé vers le bas (selon X) terminé par une bouche grillagée."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Manche à air", angle_lisse=ANGLE_LISSE)
    if type == "col_de_cygne":
        Rt = min(diametre / 2, (P / 2 - 0.06), W / 5)
        Rb = W / 2 - Rt - 0.06
        zb = H - Rb - Rt
        xa, xd = -Rb, Rb
        p.revolution([(Rt + 0.06, 0.0), (Rt + 0.06, 0.02), (Rt + 0.015, 0.035), (Rt, 0.06), (0.0, 0.06)], peinture,
                     cx=xa, n=24)
        chemin = [(xa, 0.0, 0.05), (xa, 0.0, zb)]
        for k in range(1, 12):
            a = math.pi * k / 12
            chemin.append((-Rb * math.cos(a), 0.0, zb + Rb * math.sin(a)))
        zm = max(0.3, zb - max(0.25, 0.5 * zb))
        chemin += [(xd, 0.0, zb), (xd, 0.0, zm + 0.05)]
        _tuyau(p, chemin, Rt, peinture, n=20)
        p.revolution([(0.0, zm), (Rt + 0.035, zm), (Rt + 0.035, zm + 0.05), (Rt - 0.005, zm + 0.06), (0.0, zm + 0.06)],
                     peinture, cx=xd, n=24)
        p.cylindre(xd, 0.0, zm - 0.002, zm + 0.004, Rt, "metal_noir", n=24)
        for k in range(3):
            a = 2 * math.pi * k / 3
            p.cylindre_axe((xd, 0.0, zm + 0.004), (xd + Rt * math.cos(a), Rt * math.sin(a), zm + 0.004), 0.006,
                           peinture, n=6)
        return p.objet()
    Rc = min(W, P) / 2
    Rt = min(diametre / 2, Rc - 0.1)
    zu = H - 0.2                                        # dessous du chapeau
    zt = zu - 0.12                                      # haut du conduit
    p.revolution([(Rt + 0.07, 0.0), (Rt + 0.07, 0.018), (Rt + 0.02, 0.03), (Rt, 0.06), (Rt, zt),
                  (Rt + 0.018, zt), (Rt + 0.018, zt + 0.02), (0.0, zt + 0.02)], peinture, n=32)
    _boulons(p, _cercle(Rt + 0.045, 8, a0=math.pi / 8), 0.018, 0.012, 0.01, "metal_noir")
    p.cylindre(0.0, 0.0, zt + 0.02, zu, Rt + 0.004, "metal_noir", n=32, capuchons=False)
    for k in range(4):  # entretoises du chapeau
        a = 2 * math.pi * k / 4 + math.pi / 4
        p.boite_c((Rt + 0.016) * math.cos(a), (Rt + 0.016) * math.sin(a), (zt + zu) / 2 + 0.01, 0.024, 0.024,
                  zu - zt, peinture, rz=math.degrees(a))
    chapeau = [(Rt * 0.5, zu), (Rc - 0.025, zu), (Rc, zu + 0.02), (Rc, zu + 0.05), (Rc * 0.93, zu + 0.09),
               (Rc * 0.72, zu + 0.135), (Rc * 0.4, zu + 0.16), (0.0, zu + 0.165)]
    p.revolution(chapeau, peinture, n=36)
    p.cylindre(0.0, 0.0, zu + 0.16, H - 0.025, 0.016, "acier_galva", n=10)
    _volant(p, (0.0, 0.0, H - 0.016), min(0.11, Rc * 0.35), "metal_noir", axe="z", rayons=3)
    return p.objet()


def creer_prise_air(largeur=1.20, profondeur=0.60, hauteur=1.10, type="caisson", peinture="peinture_blanche"):
    """Prise d'air. type « caisson » : caisson posé au pont, ventelles inclinées sur la face avant (-Y), grillage,
    auvent débordant ; type « grille » : grille murale à ventelles (profondeur ~0,08 m)."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Prise d'air", angle_lisse=ANGLE_LISSE)
    if type == "grille":
        P = min(P, 0.1)
        y0 = -P / 2
        c = 0.05
        p.boite(-W / 2, y0, 0.0, W / 2, y0 + 0.03, c, peinture, biseau=0.006)
        p.boite(-W / 2, y0, H - c, W / 2, y0 + 0.03, H, peinture, biseau=0.006)
        p.boite(-W / 2, y0, 0.0, -W / 2 + c, y0 + 0.03, H, peinture, biseau=0.006)
        p.boite(W / 2 - c, y0, 0.0, W / 2, y0 + 0.03, H, peinture, biseau=0.006)
        p.boite(-W / 2 + c, y0 + 0.03, c, W / 2 - c, P / 2, H - c, peinture)
        p.boite(-W / 2 + c, y0 + 0.055, c, W / 2 - c, y0 + 0.06, H - c, "metal_noir")
        x0, x1, za, zb_, yv = -W / 2 + c, W / 2 - c, c, H - c, y0 + 0.022
    else:
        e = 0.03
        p.boite(-W / 2 + 0.02, -P / 2 + 0.06, 0.0, W / 2 - 0.02, P / 2 - 0.02, 0.05, "metal_noir", biseau=0.006)
        p.boite(-W / 2 + 0.03, -P / 2 + 0.07, 0.05, W / 2 - 0.03, P / 2 - 0.03, H - 0.08, peinture, biseau=0.012)
        # auvent : toit incliné vers l'avant, débordant
        p.extrusion_profil([(-P / 2, H - 0.09), (P / 2, H - 0.03), (P / 2, H), (-P / 2, H - 0.06)], -W / 2, W / 2,
                           peinture, biseau=0.008)
        p.boite(-W / 2, -P / 2, H - 0.13, W / 2, -P / 2 + 0.015, H - 0.07, peinture, biseau=0.004)
        # cadre de la face avant
        c = 0.06
        y0 = -P / 2 + 0.03
        p.boite(-W / 2 + 0.03, y0, 0.05, W / 2 - 0.03, -P / 2 + 0.07, 0.05 + c, peinture, biseau=0.006)
        p.boite(-W / 2 + 0.03, y0, H - 0.14 - c, W / 2 - 0.03, -P / 2 + 0.07, H - 0.14, peinture, biseau=0.006)
        p.boite(-W / 2 + 0.03, y0, 0.05, -W / 2 + 0.03 + c, -P / 2 + 0.07, H - 0.14, peinture, biseau=0.006)
        p.boite(W / 2 - 0.03 - c, y0, 0.05, W / 2 - 0.03, -P / 2 + 0.07, H - 0.14, peinture, biseau=0.006)
        x0, x1, za, zb_ = -W / 2 + 0.03 + c, W / 2 - 0.03 - c, 0.05 + c, H - 0.14 - c
        yv = y0 + 0.022
        p.boite(x0, y0 + 0.05, za, x1, y0 + 0.052, zb_, "metal_noir")       # grillage anti-volatiles
        for s in (-1, 1):  # charnières de la porte de visite latérale
            pass
        p.boite(W / 2 - 0.031, -0.12, 0.2, W / 2 - 0.02, 0.12, H - 0.3, peinture, biseau=0.004)
        p.boite(W / 2 - 0.022, -0.02, (H - 0.1) / 2 - 0.05, W / 2 - 0.003, 0.02, (H - 0.1) / 2 + 0.05, "metal_noir",
                biseau=0.004)
    # ventelles inclinées à 40°
    nb = max(3, int((zb_ - za) / 0.05))
    pas = (zb_ - za) / nb
    for k in range(nb):
        z = za + pas * (k + 0.5)
        p.boite(x0, -0.022, -0.0035, x1, 0.022, 0.0035, peinture, transfo=translation(0, yv, z) @ rot_x(-40))
    # meneau central si la grille est large
    if x1 - x0 > 1.0:
        p.boite(-0.02, yv - 0.022, za, 0.02, yv + 0.022, zb_, peinture, biseau=0.004)
    return p.objet()


# ================================================================== sécurité incendie
def creer_armoire_incendie(largeur=0.80, profondeur=0.32, hauteur=1.45, socle=True, peinture="peinture_rouge",
                           tuyau="tissu_beige"):
    """Armoire incendie : caisson rouge ouvert derrière une porte vitrée (charnières à gauche, poignée à droite),
    dévidoir à tuyau plat, lance en laiton, robinet d'incendie à volant, plaque de signalisation ; sur socle."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Armoire incendie", angle_lisse=ANGLE_LISSE)
    zp = 0.1 if socle else 0.0
    if socle:
        p.boite(-W / 2 + 0.03, -P / 2 + 0.08, 0.0, W / 2 - 0.03, P / 2 - 0.02, zp, "metal_noir", biseau=0.004)
    e = 0.015
    yf = -P / 2 + 0.06                                  # plan d'ouverture du caisson
    p.boite(-W / 2, P / 2 - e, zp, W / 2, P / 2, H - 0.02, peinture, biseau=0.003)
    p.boite(-W / 2, yf, zp, -W / 2 + e, P / 2, H - 0.02, peinture, biseau=0.003)
    p.boite(W / 2 - e, yf, zp, W / 2, P / 2, H - 0.02, peinture, biseau=0.003)
    p.boite(-W / 2, yf, zp, W / 2, P / 2, zp + e, peinture, biseau=0.003)
    p.boite(-W / 2, -P / 2 + 0.03, H - 0.025, W / 2, P / 2, H, peinture, biseau=0.006)
    # porte : montants, traverses, panneau bas, vitrage
    yd0, yd1 = -P / 2 + 0.035, yf
    zd0, zd1 = zp + 0.004, H - 0.03
    m = 0.07
    zv0 = zd0 + 0.34
    p.boite(-W / 2 + 0.004, yd0, zd0, -W / 2 + 0.004 + m, yd1, zd1, peinture, biseau=0.006)
    p.boite(W / 2 - 0.004 - m, yd0, zd0, W / 2 - 0.004, yd1, zd1, peinture, biseau=0.006)
    p.boite(-W / 2 + 0.004, yd0, zd1 - m, W / 2 - 0.004, yd1, zd1, peinture, biseau=0.006)
    p.boite(-W / 2 + 0.004, yd0, zd0, W / 2 - 0.004, yd1, zv0, peinture, biseau=0.006)
    p.boite(-W / 2 + 0.004 + m, (yd0 + yd1) / 2 - 0.002, zv0, W / 2 - 0.004 - m, (yd0 + yd1) / 2 + 0.002, zd1 - m,
            "verre")
    for z in (zd0 + 0.12, zd1 - 0.12):  # charnières
        p.cylindre(-W / 2 + 0.006, yd0 - 0.004, z - 0.05, z + 0.05, 0.009, "chrome", n=8)
    xh = W / 2 - 0.004 - m / 2
    p.boite_c(xh, yd0 - 0.004, zv0 - 0.12, 0.035, 0.008, 0.12, "chrome", biseau=0.003)
    p.boite_c(xh, yd0 - 0.024, zv0 - 0.11, 0.02, 0.026, 0.02, "chrome", biseau=0.003)
    p.boite_c(xh - 0.04, yd0 - 0.03, zv0 - 0.11, 0.1, 0.018, 0.022, "chrome", biseau=0.006)
    # plaque de signalisation (fond blanc, pictogramme rouge)
    p.boite_c(0.0, yd0 - 0.002, zd0 + 0.17, 0.2, 0.004, 0.2, "stratifie_blanc", biseau=0.002)
    p.boite_c(0.0, yd0 - 0.0045, zd0 + 0.17, 0.15, 0.002, 0.15, peinture)
    _tore(p, (0.0, yd0 - 0.006, zd0 + 0.17), 0.045, 0.008, "stratifie_blanc", axe="y", n=16, m=4)
    # intérieur : dévidoir, tuyau, lance, robinet
    yr = (yf + P / 2) / 2
    zr = (zv0 + zd1 - m) / 2 + 0.02
    Rr = min((W - 2 * m) / 2 - 0.02, (zd1 - m - zv0) / 2 - 0.01, 0.3)
    _revolution_axe(p, [(0.0, 0.0), (Rr, 0.0), (Rr, 0.012), (0.0, 0.012)], peinture, (0.0, P / 2 - e - 0.04, zr),
                    "y", 1, n=28)
    p.cylindre_axe((0.0, yr - 0.07, zr), (0.0, P / 2 - e - 0.03, zr), 0.08, peinture, n=20)
    p.cylindre_axe((0.0, P / 2 - e, zr), (0.0, P / 2 - e - 0.05, zr), 0.03, "acier_galva", n=10)
    rt = 0.022
    nb = max(2, int((Rr - 0.1) / (2 * rt + 0.003)))
    for k in range(nb):
        _tore(p, (0.0, yr - 0.01, zr), 0.08 + rt + k * (2 * rt + 0.003), rt, tuyau, axe="y", n=24, m=6,
              ech=(1.0, 1.9))
    xl = Rr * 0.55
    p.cylindre_axe((xl, yr - 0.06, zr - Rr * 0.3), (xl, yr - 0.06, zr - Rr * 0.3 - 0.22), 0.022, "laiton", n=10)
    p.cylindre_axe((xl, yr - 0.06, zr - Rr * 0.3 - 0.22), (xl, yr - 0.06, zr - Rr * 0.3 - 0.29), 0.02, "laiton",
                   n=10, r1=0.009)
    xv = -W / 2 + m + 0.08
    zv = zp + 0.17
    p.cylindre_axe((xv, P / 2 - e, zv), (xv, yr, zv), 0.03, peinture, n=10)
    p.sphere(xv, yr, zv, 0.05, "laiton", segments=14, anneaux=7)
    p.cylindre(xv, yr, zv, zv + 0.1, 0.012, "laiton", n=8)
    _volant(p, (xv, yr, zv + 0.1), 0.06, "metal_noir", axe="z", rayons=3)
    p.cylindre(xv, yr, zp + e, zv - 0.03, 0.03, peinture, n=10)
    return p.objet()


def creer_extincteur(largeur=0.26, profondeur=0.20, hauteur=0.60, type="poudre", support="sol",
                     corps="peinture_rouge"):
    """Extincteur portatif. type « poudre » (6 kg, manomètre, lance) ou « co2 » (5 kg, diffuseur en cornet) ;
    support « sol » (pied plastique) ou « mural » (étrier et sangle au dos, +Y). Étiquette blanche vers -Y."""
    W, P, H = largeur, profondeur, hauteur
    co2 = type == "co2"
    p = Piece("Extincteur", angle_lisse=ANGLE_LISSE)
    R = min(0.07 if co2 else 0.085, P / 2 - 0.012, (W - 0.075) / 2)
    xc = -W / 2 + R + 0.006
    yc = (P / 2 - 0.014 - R) if support == "mural" else 0.0
    zs = H - 0.16                                       # haut de la partie cylindrique
    zo = zs + 0.07                                      # sommet du dôme (col)
    n = 20
    p.revolution([(0.0, 0.02), (R * 0.96, 0.02), (R, 0.04), (R, zs), (R * 0.93, zs + 0.035), (R * 0.72, zs + 0.06),
                  (R * 0.3, zo), (0.0, zo)], corps, cx=xc, cy=yc, n=n)
    if support == "sol" and not co2:
        p.revolution([(0.0, 0.0), (R + 0.004, 0.0), (R + 0.004, 0.05), (R - 0.004, 0.055), (0.0, 0.055)],
                     "plastique_noir", cx=xc, cy=yc, n=n)
    else:
        p.revolution([(0.0, 0.0), (R * 0.9, 0.0), (R * 0.97, 0.02), (0.0, 0.02)], corps, cx=xc, cy=yc, n=n)
    _secteur(p, [(R + 0.0006, zs * 0.3), (R + 0.0016, zs * 0.3), (R + 0.0016, zs * 0.78), (R + 0.0006, zs * 0.78)],
             "stratifie_blanc", -125, -55, xc, yc, pas=10, lisse=True)
    # robinetterie
    zv = zo + 0.035
    p.cylindre(xc, yc, zo - 0.005, zo + 0.02, 0.022, "laiton" if not co2 else "chrome", n=10)
    p.boite_c(xc, yc + 0.01, zv, 0.045, 0.06, 0.035, "laiton" if not co2 else "chrome", biseau=0.006)
    yl = min(yc + R + 0.012, P / 2 - 0.006)
    p.boite(xc - 0.015, yc + 0.02, zv - 0.012, xc + 0.015, yl, zv + 0.002, "metal_noir", biseau=0.004)   # poignée
    p.boite(xc - 0.016, yc + 0.0, zv + 0.02, xc + 0.016, yl, zv + 0.03, "metal_noir", biseau=0.004,
            transfo=rot_x(-10, (xc, yc, zv + 0.025)))                                              # levier
    p.cylindre(xc - 0.03, yc + 0.03, zv - 0.004, zv + 0.004, 0.0, "metal_noir", n=4) if False else None
    _tore(p, (xc - 0.028, yc + 0.03, zv + 0.008), 0.012, 0.0025, "peinture_jaune", axe="x", n=10, m=4)  # goupille
    if not co2:
        p.cylindre_axe((xc, yc - 0.02, zv + 0.005), (xc, yc - 0.03, zv + 0.005), 0.018, "chrome", n=12)   # manomètre
        p.cylindre_axe((xc, yc - 0.03, zv + 0.005), (xc, yc - 0.0315, zv + 0.005), 0.014, "stratifie_blanc", n=12)
    # flexible et lance (ou cornet) le long du flanc +X
    xh = xc + R + 0.022
    zf = max(0.12, zs * 0.42)
    _tuyau(p, [(xc + 0.022, yc, zv), (xc + 0.05, yc - 0.005, zv - 0.005), (xh, yc - 0.012, zv - 0.05),
               (xh, yc - 0.018, zv - 0.15), (xh, yc - 0.02, zf + 0.06)], 0.009 if not co2 else 0.011,
           "caoutchouc_noir", n=8)
    p.boite_c(xc + R + 0.004, yc - 0.02, zf + 0.02, 0.018, 0.02, 0.03, "plastique_noir", biseau=0.004)
    if co2:
        p.revolution([(0.012, zf + 0.06), (0.016, zf + 0.04), (0.04, zf - 0.08), (0.042, zf - 0.09), (0.0, zf - 0.09)],
                     "plastique_noir", cx=xh, cy=yc - 0.02, n=14)
    else:
        p.cylindre(xh, yc - 0.02, zf - 0.02, zf + 0.065, 0.012, "plastique_noir", n=8, r_haut=0.01)
    if support == "mural":
        p.boite(xc - 0.045, P / 2 - 0.01, 0.2 * H, xc + 0.045, P / 2, 0.75 * H, "metal_noir", biseau=0.003)
        p.boite(xc - 0.03, yc + R * 0.5, zs - 0.01, xc + 0.03, P / 2 - 0.01, zs + 0.03, "metal_noir", biseau=0.003)
        _tore(p, (xc, yc, 0.45 * H), R + 0.004, 0.004, "metal_noir", axe="z", n=n, m=4, ech=(1.0, 3.0))
    return p.objet()


# ================================================================== coffre de pont
def creer_coffre_pont(largeur=1.20, profondeur=0.60, hauteur=0.70, style="acier", peinture="peinture_blanche"):
    """Coffre de pont. style « acier » : caisson peint sur patins, nervures embouties, couvercle à larmier sur
    charnière piano, moraillons, poignées latérales ; style « teck » : lames de teck, ferrures inox."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Coffre de pont", angle_lisse=ANGLE_LISSE)
    teck = style == "teck"
    mat = "bois_teck" if teck else peinture
    ferr = "inox_brosse" if teck else "metal_noir"
    zc = H - 0.07                                       # dessous du couvercle
    x0, y0 = W / 2 - 0.035, P / 2 - 0.035
    if teck:
        p.boite(-x0, -y0, 0.0, x0, y0, 0.04, "bois_fonce", biseau=0.006)
        nb = max(2, round((zc - 0.04) / 0.11))
        h = (zc - 0.04) / nb
        for k in range(nb):
            p.boite(-x0, -y0, 0.04 + k * h + 0.002, x0, y0, 0.04 + (k + 1) * h - 0.002, mat, biseau=0.008)
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.boite_c(sx * (x0 - 0.02), sy * (y0 - 0.02), (zc + 0.04) / 2, 0.05, 0.05, zc - 0.04, "bois_fonce",
                          biseau=0.006)
    else:
        for x in (-x0 + 0.08, x0 - 0.08):
            p.boite(x - 0.03, -y0 + 0.02, 0.0, x + 0.03, y0 - 0.02, 0.05, "metal_noir", biseau=0.006)
        p.boite(-x0, -y0, 0.05, x0, y0, zc, mat, biseau=0.012)
        nb = max(2, round(W / 0.3))
        for k in range(1, nb):
            x = -x0 + 2 * x0 * k / nb
            for ys, s in ((-y0, -1), (y0, 1)):
                p.boite(x - 0.025, ys + (s * 0.012 if s > 0 else -0.012), 0.1, x + 0.025, ys, zc - 0.07, mat,
                        biseau=0.006)
    # couvercle à larmier
    lid = "bois_teck" if teck else peinture
    p.boite(-W / 2 + 0.012, -P / 2, zc, W / 2 - 0.012, P / 2 - 0.03, H, lid, biseau=0.015, segments=3)
    if teck:
        nl = max(3, round(P / 0.1))
        for k in range(1, nl):
            y = -P / 2 + (P - 0.03) * k / nl
            p.boite(-W / 2 + 0.03, y - 0.003, H - 0.002, W / 2 - 0.03, y + 0.003, H + 0.0005, "bois_fonce")
    p.cylindre_axe((-W / 2 + 0.06, P / 2 - 0.016, zc + 0.005), (W / 2 - 0.06, P / 2 - 0.016, zc + 0.005), 0.012,
                   ferr if teck else "acier_galva", n=10)
    # moraillons
    for x in ((-W / 4, W / 4) if W > 0.9 else (0.0,)):
        p.boite_c(x, -P / 2 + 0.006, zc - 0.03, 0.05, 0.012, 0.1, ferr, biseau=0.004)
        _tore(p, (x, -P / 2 + 0.012, zc - 0.075), 0.016, 0.004, ferr, axe="y", n=10, m=4)
    # poignées latérales
    for s in (-1, 1):
        xf = s * x0
        _tuyau(p, [(xf, -0.13, zc - 0.12), (xf + s * 0.03, -0.11, zc - 0.12), (xf + s * 0.03, 0.11, zc - 0.12),
                   (xf, 0.13, zc - 0.12)], 0.011, ferr, n=8)
    return p.objet()


# ================================================================== pupitre de passerelle
def creer_pupitre_passerelle(largeur=4.0, profondeur=1.6, hauteur=1.25, modules=None, corps="stratifie_gris",
                             plan="plastique_noir", main_courante=True, commandes=True):
    """Console de navigation intégrée en arc (concave vers -Y, où se tient l'officier) : modules séparés par des
    joints, socle en retrait, plan de travail incliné, face d'écrans inclinée (écrans ecran_bleu sous cadre noir),
    claviers, boules de commande, boutons ; module central avec barre (petit volant) et deux manettes de propulsion ;
    main courante inox en façade. L'arc s'ajuste à la largeur et à la profondeur (droit si profondeur ~1 m)."""
    W, P, H = largeur, profondeur, max(1.05, hauteur)
    p = Piece("Pupitre de passerelle", angle_lisse=30.0)
    av = 0.075 if main_courante else 0.0
    d = max(0.6, min(0.95, P - av))
    dt = d + av

    def fleche(phi):
        s, c = math.sin(phi / 2), math.cos(phi / 2)
        return W / (2 * s) * (1 - c) + dt * c

    phi_max = math.radians(150)
    if P - dt < 0.01:
        phi = 0.0
    elif fleche(phi_max) <= P:
        phi = phi_max
    else:
        lo, hi = 1e-4, phi_max
        for _ in range(60):
            mid = (lo + hi) / 2
            if fleche(mid) < P:
                lo = mid
            else:
                hi = mid
        phi = lo
    arc = phi > 0.02
    if arc:
        Ro = W / (2 * math.sin(phi / 2))
        Ri = Ro - d
        yc = -P / 2 - (Ro - dt) * math.cos(phi / 2)
        n = modules or max(1, round(phi * (Ro - d / 2) / 0.9))
        bornes = [-phi / 2 + phi * k / n for k in range(n + 1)]
        jeu = 0.003 / Ri
    else:
        Ri, yc = 0.0, 0.0
        n = modules or max(1, round(W / 0.9))
        bornes = [-W / 2 + W * k / n for k in range(n + 1)]
        jeu = 0.003

    def pt(u, z, s):
        if arc:
            r = Ri + u
            return (r * math.sin(s), yc + r * math.cos(s), z)
        return (s, P / 2 - d + u, z)

    zb, zdf, zdb = 0.10, 0.88, 0.93                    # socle, bord avant et fond du plan
    ud, ue = d - 0.45, d - 0.32                         # pied et haut de la face d'écrans
    zeh = H - 0.03
    profil = [(0.07, zb), (d, zb), (d, H - 0.025), (d - 0.025, H), (ue + 0.02, H), (ue, zeh), (ud, zdb),
              (0.04, zdf), (0.0, zdf - 0.035), (0.0, 0.62)]
    socle = [(0.11, 0.0), (d - 0.015, 0.0), (d - 0.015, zb), (0.11, zb)]
    centre = n // 2
    for i in range(n):
        s0, s1 = bornes[i] + jeu, bornes[i + 1] - jeu
        p.loft([[pt(u, z, s0) for u, z in profil], [pt(u, z, s1) for u, z in profil]], corps)
        p.loft([[pt(u, z, s0) for u, z in socle], [pt(u, z, s1) for u, z in socle]], "metal_noir")
        sm = (s0 + s1) / 2
        if arc:
            k = math.cos((s1 - s0) / 2)
            M = translation(0, yc, 0) @ rot_z(-math.degrees(sm))
            def corde(u, s0=s0, s1=s1):
                return 2 * (Ri + u) * math.sin((s1 - s0) / 2)
        else:
            k = 1.0
            M = translation(sm, P / 2 - d, 0)
            def corde(u, s0=s0, s1=s1):
                return s1 - s0
        # face d'écrans
        dy, dz = (ue - ud) * k, zeh - zdb
        th = math.degrees(math.atan2(dy, dz))
        Lf = math.hypot(dy, dz)
        F = M @ translation(0, (Ri + (ud + ue) / 2) * k, (zdb + zeh) / 2) @ rot_x(-th)
        he = 0.84 * Lf
        cl = corde((ud + ue) / 2) * 0.9
        nb_e = max(1, int(cl / (1.75 * he + 0.06)))
        we = min(1.75 * he, cl / nb_e - 0.05)
        for j in range(nb_e):
            xe = -cl / 2 + cl * (j + 0.5) / nb_e
            p.boite(xe - we / 2 - 0.02, -0.014, -he / 2 - 0.02, xe + we / 2 + 0.02, 0.004, he / 2 + 0.02,
                    "plastique_noir", biseau=0.004, transfo=F)
            p.quad([(xe - we / 2, -0.0145, -he / 2), (xe + we / 2, -0.0145, -he / 2), (xe + we / 2, -0.0145, he / 2),
                    (xe - we / 2, -0.0145, he / 2)], "ecran_bleu", transfo=F)
        # plan de travail : insert noir et commandes
        dyp, dzp = (ud - 0.04) * k, zdb - zdf
        al = math.degrees(math.atan2(dzp, dyp))
        lp = math.hypot(dyp, dzp)
        D = M @ translation(0, (Ri + (0.04 + ud) / 2) * k, (zdf + zdb) / 2) @ rot_x(al)
        cp = corde(0.04) * 0.92
        p.boite(-cp / 2, -lp / 2 + 0.03, -0.002, cp / 2, lp / 2 - 0.015, 0.004, plan, biseau=0.002, transfo=D)
        if not commandes:
            continue
        if i == centre:
            # barre : petit volant incliné sur sa colonne
            p.cylindre_axe(D @ Vector((0, 0.07, 0.0)), D @ Vector((0, 0.03, 0.18)), 0.03, "metal_noir", n=12)
            V = D @ translation(0, 0.0, 0.2) @ rot_x(-35)
            _volant(p, (0, 0, 0), 0.14, "plastique_noir", axe="y", rayons=3, mat_moyeu="chrome", transfo=V)
            for sx in (-1, 1):  # manettes de propulsion
                xm = sx * min(0.27, cp / 2 - 0.08)
                p.boite(xm - 0.05, -0.09, 0.0, xm + 0.05, 0.09, 0.05, "plastique_noir", biseau=0.01, transfo=D)
                p.boite(xm - 0.006, -0.07, 0.049, xm + 0.006, 0.07, 0.052, "caoutchouc_noir", transfo=D)
                p.cylindre_axe(D @ Vector((xm, 0.0, 0.05)), D @ Vector((xm, -0.03, 0.15)), 0.011, "chrome", n=8)
                p.sphere(0, 0, 0, 0.028, "plastique_rouge" if sx > 0 else "plastique_noir", segments=12, anneaux=6,
                         transfo=D @ translation(xm, -0.03, 0.16) @ Matrix.Diagonal((1.4, 1.0, 0.8, 1.0)))
        else:
            kb = min(0.42, cp * 0.55)
            xk = -cp / 2 + 0.04 + kb / 2
            p.boite(xk - kb / 2, -0.12, 0.004, xk + kb / 2, 0.03, 0.024, "plastique_noir", biseau=0.006, transfo=D)
            p.boite(xk - kb / 2 + 0.015, -0.11, 0.024, xk + kb / 2 - 0.015, 0.02, 0.028, "plastique_gris",
                    transfo=D)
            xt = min(cp / 2 - 0.09, xk + kb / 2 + 0.11)
            p.boite(xt - 0.06, -0.11, 0.004, xt + 0.06, 0.02, 0.03, "plastique_noir", biseau=0.008, transfo=D)
            p.sphere(0, 0, 0, 0.026, "plastique_gris", segments=12, anneaux=6,
                     transfo=D @ translation(xt, -0.045, 0.03))
            for j in range(4):
                xb = xk - kb / 2 + 0.03 + j * 0.07
                p.cylindre(xb, 0.09, 0.004, 0.026, 0.014, "plastique_gris", n=10, transfo=D)
                p.cylindre(xb, 0.09, 0.026, 0.03, 0.006, "plastique_rouge" if j == 0 else "metal_noir", n=6,
                           transfo=D)
    # main courante inox sur toute la façade, avec ferrures
    if main_courante:
        ur, zr = -0.045, 0.80
        if arc:
            nbp = max(6, int(math.degrees(phi) / 4))
            ss = [-phi / 2 + 0.02 / Ri + (phi - 0.04 / Ri) * k / nbp for k in range(nbp + 1)]
        else:
            ss = [-W / 2 + 0.03 + (W - 0.06) * k / 8 for k in range(9)]
        chemin = [pt(0.01, zr, ss[0])] + [pt(ur, zr, s) for s in ss] + [pt(0.01, zr, ss[-1])]
        _tuyau(p, chemin, 0.016, "inox_brosse", n=10)
        for i in range(n + 1):
            s = bornes[i] if 0 < i < n else (ss[0] if i == 0 else ss[-1])
            if 0 < i < n:
                p.cylindre_axe(pt(ur, zr, s), pt(0.02, zr, s), 0.009, "inox_brosse", n=8)
        for i in range(n):
            s = (bornes[i] + bornes[i + 1]) / 2
            p.cylindre_axe(pt(ur, zr, s), pt(0.02, zr, s), 0.009, "inox_brosse", n=8)
    return p.objet()


# ================================================================== fauteuil de passerelle
def creer_fauteuil_commandant(largeur=0.72, profondeur=0.90, hauteur=1.65, hauteur_assise=0.80, rail=True,
                              garniture="cuir_noir", inclinaison=12.0):
    """Fauteuil de passerelle : rail de sol (ou embase ronde), fût télescopique, repose-pieds annulaire, assise à
    joues, dossier incliné et appui-tête, accoudoirs à pupitres (manette à droite, écran et touches à gauche)."""
    W, P, H, zs = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Fauteuil de passerelle", angle_lisse=ANGLE_LISSE)
    th = math.radians(inclinaison)
    ws, ds = min(0.54, W - 0.18), 0.50
    hd = (H - zs) / math.cos(th) - 0.012                # hauteur du dossier le long de son plan
    yb = P / 2 - 0.006 - (hd * math.sin(th) + 0.14 * math.cos(th))
    ys = yb - ds / 2 + 0.06                             # centre de l'assise et du fût
    if rail:
        p.boite(-0.09, -P / 2, 0.0, 0.09, P / 2, 0.04, "metal_noir", biseau=0.008)
        p.boite(-0.018, -P / 2 + 0.03, 0.039, 0.018, P / 2 - 0.03, 0.0415, "caoutchouc_noir")
        p.boite(-0.12, ys - 0.15, 0.04, 0.12, ys + 0.15, 0.08, "metal_noir", biseau=0.012)
        z0 = 0.08
    else:
        rb = min(0.3, W / 2, P / 2 - 0.01)
        p.revolution([(0.0, 0.0), (rb, 0.0), (rb, 0.015), (rb - 0.03, 0.03), (0.09, 0.05), (0.0, 0.05)], "metal_noir",
                     cy=ys, n=28)
        z0 = 0.05
    p.cylindre(0.0, ys, z0, 0.45, 0.068, "metal_noir", n=20)
    p.cylindre(0.0, ys, 0.45, zs - 0.12, 0.052, "chrome", n=20)
    p.cylindre(0.0, ys, 0.43, 0.47, 0.074, "plastique_noir", n=20, biseau=0.006)
    zr = max(0.28, zs - 0.48)
    Rr = min(0.23, P / 2 + ys - 0.02)
    _tore(p, (0.0, ys, zr), Rr, 0.014, "chrome", axe="z", n=28, m=8)
    for k in range(3):
        a = math.radians(90 + 120 * k)
        p.cylindre_axe((0.06 * math.cos(a), ys + 0.06 * math.sin(a), zr), (Rr * math.cos(a), ys + Rr * math.sin(a), zr),
                       0.011, "chrome", n=8)
    # assise : mécanisme, coque, coussin à joues
    p.boite(-0.15, ys - 0.15, zs - 0.13, 0.15, ys + 0.15, zs - 0.08, "metal_noir", biseau=0.01)
    p.boite(-ws / 2, ys - ds / 2, zs - 0.11, ws / 2, ys + ds / 2, zs - 0.075, "plastique_noir", biseau=0.015)
    p.boite(-ws / 2 + 0.01, ys - ds / 2 + 0.005, zs - 0.085, ws / 2 - 0.01, ys + ds / 2 - 0.01, zs - 0.01, garniture,
            biseau=0.035, segments=3)
    for s in (-1, 1):
        p.boite(s * (ws / 2 - 0.07) - 0.06, ys - ds / 2 + 0.01, zs - 0.05, s * (ws / 2 - 0.07) + 0.06,
                ys + ds / 2 - 0.02, zs, garniture, biseau=0.03, segments=3) if False else \
            p.boite(min(s * (ws / 2 - 0.005), s * (ws / 2 - 0.085)), ys - ds / 2 + 0.01, zs - 0.05,
                    max(s * (ws / 2 - 0.005), s * (ws / 2 - 0.085)), ys + ds / 2 - 0.02, zs + 0.012, garniture,
                    biseau=0.03, segments=3)
    # dossier incliné (pivot à l'arrière de l'assise) et appui-tête
    B = translation(0, yb, zs) @ rot_x(-inclinaison)
    p.boite(-ws / 2 + 0.01, 0.0, 0.04, ws / 2 - 0.01, 0.1, hd - 0.27, garniture, biseau=0.04, segments=3, transfo=B)
    p.boite(-ws / 2 + 0.03, 0.095, 0.06, ws / 2 - 0.03, 0.14, hd - 0.29, "plastique_noir", biseau=0.015, transfo=B)
    p.boite(-0.07, 0.02, -0.11, 0.07, 0.13, 0.08, "metal_noir", biseau=0.01, transfo=B)
    for x in (-0.09, 0.09):
        p.cylindre(x, 0.07, hd - 0.31, hd - 0.2, 0.009, "chrome", n=8, transfo=B)
    p.boite(-0.17, 0.0, hd - 0.21, 0.17, 0.11, hd, garniture, biseau=0.04, segments=3, transfo=B)
    # accoudoirs et pupitres
    xa = W / 2 - 0.045
    za = zs + 0.21
    for s in (-1, 1):
        x = s * xa
        p.boite(x - 0.012, ys + 0.06, zs - 0.11, x + 0.012, ys + 0.14, za - 0.03, "metal_noir", biseau=0.006)
        p.boite(min(x, s * (ws / 2 - 0.02)), ys + 0.06, zs - 0.11, max(x, s * (ws / 2 - 0.02)), ys + 0.14, zs - 0.08,
                "metal_noir", biseau=0.006)
        p.boite(x - 0.045, ys - 0.13, za - 0.035, x + 0.045, ys + 0.2, za + 0.025, garniture, biseau=0.022,
                segments=3)
        p.boite(x - 0.048, ys - 0.27, za - 0.045, x + 0.048, ys - 0.13, za + 0.03, "plastique_noir", biseau=0.012)
        if s > 0:
            p.cylindre(x, ys - 0.2, za + 0.03, za + 0.075, 0.009, "metal_noir", n=8)
            p.sphere(0, 0, 0, 0.022, "plastique_noir", segments=12, anneaux=6,
                     transfo=translation(x, ys - 0.2, za + 0.09) @ Matrix.Diagonal((1.0, 1.0, 1.3, 1.0)))
            p.cylindre(x + 0.028, ys - 0.25, za + 0.03, za + 0.036, 0.008, "plastique_rouge", n=8)
        else:
            p.quad([(x - 0.035, ys - 0.255, za + 0.031), (x + 0.035, ys - 0.255, za + 0.031),
                    (x + 0.035, ys - 0.175, za + 0.031), (x - 0.035, ys - 0.175, za + 0.031)], "ecran_bleu")
            for j in range(3):
                p.cylindre(x - 0.025 + 0.025 * j, ys - 0.15, za + 0.03, za + 0.036, 0.007, "plastique_gris", n=8)
    return p.objet()


# ================================================================== table à cartes
def creer_table_cartes(largeur=1.40, profondeur=0.95, hauteur=1.00, tiroirs=6, caisson="stratifie_gris",
                       plateau="lino_gris", carte=True, lampe=True):
    """Table à cartes (hauteur = plan de travail, debout) : plinthe, caisson à tiroirs plats pour cartes au format A0,
    poignées barres, plateau linoléum cerné d'un rebord en bois foncé, carte marine, règle Cras et lampe col de cygne
    (la lampe dépasse de 0,45 m au-dessus du plan)."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Table à cartes", angle_lisse=ANGLE_LISSE)
    p.boite(-W / 2 + 0.05, -P / 2 + 0.07, 0.0, W / 2 - 0.05, P / 2 - 0.03, 0.08, "metal_noir", biseau=0.004)
    yf = -P / 2 + 0.045                                 # façade du caisson
    zt = H - 0.045
    p.boite(-W / 2 + 0.01, yf, 0.08, W / 2 - 0.01, P / 2 - 0.01, zt, caisson, biseau=0.006)
    z0, z1 = 0.1, zt - 0.03
    h = (z1 - z0) / tiroirs
    lh = min(0.5, W * 0.4)
    for k in range(tiroirs):
        za, zb_ = z0 + k * h + 0.004, z0 + (k + 1) * h - 0.004
        p.boite(-W / 2 + 0.03, yf - 0.018, za, W / 2 - 0.03, yf + 0.002, zb_, caisson, biseau=0.006)
        zm = (za + zb_) / 2 + (h * 0.15 if h > 0.08 else 0.0)
        p.cylindre_axe((-lh / 2, -P / 2 + 0.008, zm), (lh / 2, -P / 2 + 0.008, zm), 0.007, "inox_brosse", n=8)
        for x in (-lh / 2 + 0.01, lh / 2 - 0.01):
            p.cylindre_axe((x, -P / 2 + 0.008, zm), (x, yf - 0.018, zm), 0.0055, "inox_brosse", n=6)
    # plateau et rebord
    p.boite(-W / 2, -P / 2 + 0.03, zt, W / 2, P / 2, H - 0.02, "bois_fonce", biseau=0.008)
    p.boite(-W / 2 + 0.03, -P / 2 + 0.05, H - 0.0205, W / 2 - 0.03, P / 2 - 0.03, H - 0.0195, plateau)
    p.boite(-W / 2, -P / 2 + 0.01, zt - 0.005, W / 2, -P / 2 + 0.05, H - 0.012, "bois_fonce", biseau=0.012,
            segments=3)
    for s in (-1, 1):
        p.boite(min(s * W / 2, s * (W / 2 - 0.03)), -P / 2 + 0.03, H - 0.025, max(s * W / 2, s * (W / 2 - 0.03)),
                P / 2, H, "bois_fonce", biseau=0.008)
    p.boite(-W / 2, P / 2 - 0.03, H - 0.025, W / 2, P / 2, H, "bois_fonce", biseau=0.008)
    zp = H - 0.0195
    if carte:
        p.boite_c(-0.05, 0.01, zp + 0.0006, min(0.84, W - 0.2), min(0.6, P - 0.2), 0.0012, "stratifie_blanc", rz=3)
        p.boite_c(-0.05, 0.01, zp + 0.0013, min(0.5, W * 0.35), min(0.3, P * 0.3), 0.0004, "tissu_bleu_clair", rz=3)
        p.boite_c(0.12, -0.12, zp + 0.003, 0.4, 0.05, 0.004, "verre_fume", rz=-18, biseau=0.0015)
        p.boite_c(0.135, -0.075, zp + 0.003, 0.4, 0.05, 0.004, "verre_fume", rz=-18, biseau=0.0015)
        p.cylindre_axe((-0.3, -0.2, zp + 0.004), (-0.18, -0.12, zp + 0.004), 0.004, "jante", n=6)
    if lampe:
        xl, yl = -W / 2 + 0.09, P / 2 - 0.09
        p.cylindre(xl, yl, H - 0.02, H - 0.005, 0.055, "metal_noir", n=16, biseau=0.004)
        tete = (xl + 0.22, yl - 0.2, H + 0.4)
        _tuyau(p, [(xl, yl, H - 0.005), (xl, yl, H + 0.15), (xl + 0.03, yl - 0.03, H + 0.32),
                   (xl + 0.12, yl - 0.11, H + 0.43), (tete[0] - 0.03, tete[1] + 0.03, tete[2] + 0.02)], 0.008,
               "metal_noir", n=8)
        p.revolution([(0.0, 0.07), (0.022, 0.07), (0.03, 0.055), (0.06, 0.0), (0.056, 0.0), (0.0, 0.02)], "metal_noir",
                     n=18, transfo=translation(*tete) @ translation(0, 0, -0.06) @ rot_y(25, (0, 0, 0.04)))
    return p.objet()


# ================================================================== feux de navigation
# couleur, secteur (début, fin) en degrés ; 0° = +X, -90° = avant (-Y). L'avant du navire est vers -Y, donc
# bâbord (côté gauche en regardant vers l'avant) est du côté +X.
_FEUX = {
    "tete_de_mat": ("blanc", -202.5, 22.5),
    "babord": ("rouge", -90.0, 22.5),
    "tribord": ("vert", -202.5, -90.0),
    "poupe": ("blanc", 22.5, 157.5),
    "tous_horizons_blanc": ("blanc", 0.0, 360.0),
    "tous_horizons_rouge": ("rouge", 0.0, 360.0),
    "tous_horizons_vert": ("vert", 0.0, 360.0),
}
# lentille éteinte / allumée (pas de vert émissif dans la table : le vert reste non émissif)
_LENTILLES = {"blanc": ("verre", "emissif_blanc"), "rouge": ("plastique_rouge", "feu_arriere"),
              "vert": ("peinture_verte", "peinture_verte")}


def _feu(p, cx, cy, z0, type_feu, R=0.09, h=0.13, etages=2, allume=False, corps="metal_noir"):
    """Lanterne de feu de navigation à lentille de Fresnel (secteur réglementaire), simple ou doublée, posée en
    (cx, cy, z0) ; renvoie le z du sommet."""
    couleur, a0, a1 = _FEUX[type_feu]
    lent = _LENTILLES[couleur][1 if allume else 0]
    z = z0
    p.revolution([(0.0, z), (R * 1.02, z), (R * 1.02, z + 0.018), (R * 0.97, z + 0.026), (0.0, z + 0.026)], corps,
                 cx=cx, cy=cy, n=24)
    z += 0.026
    for e in range(etages):
        p.cylindre(cx, cy, z, z + h, 0.5 * R, corps, n=12, capuchons=False)
        prof = [(0.52 * R, z + h), (0.52 * R, z), (0.86 * R, z + 0.004)]
        for k in range(1, 6):
            prof.append((0.93 * R if k % 2 else 0.88 * R, z + h * k / 6))
        prof.append((0.86 * R, z + h - 0.004))
        _secteur(p, prof, lent, a0, a1, cx, cy, pas=15.0)
        if a1 - a0 < 359.9:
            _secteur(p, [(0.5 * R, z), (R, z), (R, z + h), (0.5 * R, z + h)], corps, a1, a0 + 360.0, cx, cy, pas=20.0,
                     lisse=False)
        z += h
        p.revolution([(0.0, z), (R * 1.02, z), (R * 1.02, z + 0.02), (0.0, z + 0.02)], corps, cx=cx, cy=cy, n=24)
        z += 0.02
    p.revolution([(0.0, z), (R * 1.04, z), (R * 1.04, z + 0.012), (R * 0.85, z + 0.03), (R * 0.45, z + 0.044),
                  (0.0, z + 0.047)], corps, cx=cx, cy=cy, n=24)
    return z + 0.047


def creer_feu_navigation(largeur=None, profondeur=None, hauteur=0.45, type="tete_de_mat", double=True,
                         allume=False, ecran=None, corps="metal_noir"):
    """Feu de navigation : lanterne à lentille de Fresnel sur platine et fût court. type : tete_de_mat (blanc 225°),
    babord (rouge 112,5°), tribord (vert 112,5°), poupe (blanc 135°), tous_horizons_blanc / _rouge / _vert.
    double : deux lanternes superposées (feux doublés SOLAS). ecran (par défaut pour les feux de côté) : écran
    noir mat côté intérieur prolongé vers l'avant, sur tablette. Empreinte par défaut 0,26 x 0,26 m (0,32 x 0,95 m
    avec écran)."""
    if ecran is None:
        ecran = type in ("babord", "tribord")
    W = largeur if largeur is not None else (0.32 if ecran else 0.26)
    P = profondeur if profondeur is not None else (0.95 if ecran else 0.26)
    H = hauteur
    p = Piece("Feu de navigation", angle_lisse=ANGLE_LISSE)
    etages = 2 if double else 1
    fixe = 0.06 + 0.026 + 0.047 + 0.02 * etages
    h = max(0.08, (H - fixe) / etages)
    if ecran:
        R = min(0.09, (W - 0.06) / 2 / 1.04, P / 2 - 0.02)
        s = -1 if type == "babord" else 1               # écran du côté intérieur (vers l'axe du navire)
        xe = s * (W / 2 - 0.006)
        cx = xe - s * (0.012 + R * 1.04 + 0.02)
        cy = P / 2 - R * 1.04 - 0.03
        p.boite(-W / 2, -P / 2, 0.0, W / 2, P / 2, 0.02, "plastique_noir", biseau=0.004)
        p.boite(xe - 0.006, -P / 2, 0.02, xe + 0.006, P / 2, H, "plastique_noir", biseau=0.003)
        for y in (-P / 2 + 0.1, P / 2 - 0.06):
            _plaque_xz(p, [(xe - s * 0.006, 0.02), (xe - s * 0.12, 0.02), (xe - s * 0.006, 0.14)] if s < 0 else
                       [(xe - s * 0.12, 0.02), (xe - s * 0.006, 0.02), (xe - s * 0.006, 0.14)], y - 0.004, y + 0.004,
                       "plastique_noir")
        zb = 0.02
    else:
        R = min(0.09, min(W, P) / 2 / 1.04 - 0.005)
        cx, cy = 0.0, 0.0
        lb = min(W, P) - 0.01
        p.boite(-lb / 2, -lb / 2, 0.0, lb / 2, lb / 2, 0.015, corps, biseau=0.004)
        _boulons(p, [(sx * (lb / 2 - 0.022), sy * (lb / 2 - 0.022)) for sx in (-1, 1) for sy in (-1, 1)], 0.015, 0.01,
                 0.009, "inox_brosse")
        zb = 0.015
    p.cylindre(cx, cy, zb, 0.06, 0.03, corps, n=12)
    p.cylindre(cx, cy, 0.045, 0.06, 0.06, corps, n=16)
    _feu(p, cx, cy, 0.06, type, R=R, h=h, etages=etages, allume=allume, corps=corps)
    return p.objet()


# ================================================================== mât de signaux
def creer_mat_signaux(largeur=2.4, profondeur=0.9, hauteur=6.0, peinture="metal_peint_blanc", feux=True,
                      allume=False):
    """Mât de signaux tubulaire conique : platine à goussets, vergue (selon X) haubanée avec poulies et drisses,
    échelons sur l'arrière (+Y), feu tous horizons rouge au sommet sous le paratonnerre, feu de tête de mât blanc et
    second feu rouge sur potences à l'avant (-Y)."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Mât de signaux", angle_lisse=ANGLE_LISSE)
    ls = min(0.6, P - 0.02, W)
    r0, r1 = 0.15, 0.085
    p.boite(-ls / 2, -ls / 2, 0.0, ls / 2, ls / 2, 0.025, peinture, biseau=0.006)
    _boulons(p, [(sx * (ls / 2 - 0.04), sy * (ls / 2 - 0.04)) for sx in (-1, 1) for sy in (-1, 1)], 0.025, 0.015,
             0.014, "acier_galva")
    for k in range(4):
        poly = [(r0 - 0.01, 0.025), (ls / 2 - 0.03, 0.025), (ls / 2 - 0.03, 0.05), (r0 - 0.01, 0.5)]
        p.extrusion_profil(poly, -0.009, 0.009, peinture, transfo=rot_z(90 * k + 45) @ rot_z(90))
    zt = H - 0.75                                       # sommet du tube
    def rayon(z):
        return r0 + (r1 - r0) * z / zt
    p.revolution([(r0 + 0.02, 0.025), (r0 + 0.02, 0.06), (r0, 0.08), (r1, zt), (r1 + 0.02, zt), (r1 + 0.02, zt + 0.02),
                  (0.0, zt + 0.02)], peinture, n=24)
    # vergue haubanée, poulies et drisses jusqu'aux taquets
    zy = 0.5 * H
    ry = rayon(zy)
    Lv = W / 2 - 0.02
    p.revolution([(0.0, 0.0), (0.045, 0.0), (0.045, 0.24), (0.0, 0.24)], peinture, n=16,
                 transfo=translation(0, 0, zy - 0.12))
    p.cylindre_axe((-Lv, 0.0, zy), (Lv, 0.0, zy), 0.035, peinture, n=14, r1=None)
    for s in (-1, 1):
        _revolution_axe(p, [(0.0, 0.0), (0.035, 0.0), (0.028, 0.02), (0.0, 0.025)], peinture, (s * Lv, 0.0, zy), "x",
                        s, n=14)
        p.cylindre_axe((s * ry, 0.0, zy - 0.7), (s * 0.75 * Lv, 0.0, zy - 0.02), 0.016, peinture, n=8)
        for xb in (0.55 * Lv, 0.9 * Lv):
            _tore(p, (s * xb, 0.0, zy - 0.06), 0.012, 0.004, "acier_galva", axe="y", n=8, m=4)
            p.boite_c(s * xb, 0.0, zy - 0.1, 0.022, 0.05, 0.065, "plastique_noir", biseau=0.008)
            _tuyau(p, [(s * xb, 0.022, zy - 0.13), (s * (ry + 0.04 + 0.2 * (xb / Lv - 0.5)), 0.02 + 0.03 * (xb / Lv),
                                                    1.25)], 0.003, "tissu_gris_clair", n=4)
        p.boite_c(s * (rayon(1.2) + 0.012), 0.04, 1.22, 0.03, 0.03, 0.2, "acier_galva", biseau=0.006)
    # échelons sur l'arrière
    z = 0.45
    while z < zt - 0.35:
        rz_ = rayon(z)
        _tuyau(p, [(-0.13, rz_ - 0.01, z), (-0.13, rz_ + 0.14, z), (0.13, rz_ + 0.14, z), (0.13, rz_ - 0.01, z)], 0.011,
               "acier_galva", n=6)
        z += 0.3
    # feux
    if feux:
        p.cylindre(0.0, 0.0, zt + 0.02, zt + 0.06, 0.12, peinture, n=20)
        zf = _feu(p, 0.0, 0.0, zt + 0.06, "tous_horizons_rouge", R=0.085, h=0.13, etages=1, allume=allume)
        p.cylindre(0.0, 0.0, zf, H - 0.2, 0.012, "laiton", n=8)
        p.cylindre(0.0, 0.0, H - 0.2, H, 0.012, "laiton", n=8, r_haut=0.002)
        for zc_, typ in ((zt - 1.0, "tete_de_mat"), (zt - 2.0, "tous_horizons_rouge")):
            rr = rayon(zc_)
            yl = -(rr + 0.16)
            p.boite(-0.03, yl, zc_ - 0.035, 0.03, -rr + 0.02, zc_ - 0.012, peinture, biseau=0.004)
            _plaque_xz(p, [(-0.008, zc_ - 0.035), (0.008, zc_ - 0.035), (0.008, zc_ - 0.2), (-0.008, zc_ - 0.2)],
                       -rr - 0.02, -rr + 0.01, peinture) if False else None
            p.cylindre_axe((0.0, -rr + 0.01, zc_ - 0.24), (0.0, yl + 0.03, zc_ - 0.04), 0.012, peinture, n=8)
            p.cylindre(0.0, yl, zc_ - 0.012, zc_, 0.1, peinture, n=20)
            _feu(p, 0.0, yl, zc_, typ, R=0.085, h=0.12, etages=1, allume=allume)
    else:
        p.cylindre(0.0, 0.0, zt + 0.02, H, 0.012, "laiton", n=8, r_haut=0.002)
    return p.objet()


# ================================================================== catalogue
CATALOGUE = {
    "bitte_amarrage": creer_bitte_amarrage,
    "guindeau": creer_guindeau,
    "cabestan": creer_cabestan,
    "chaumard": creer_chaumard,
    "treuil_amarrage": creer_treuil_amarrage,
    "radar": creer_radar,
    "dome_satellite": creer_dome_satellite,
    "antenne_fouet": creer_antenne_fouet,
    "projecteur_pont": creer_projecteur_pont,
    "manche_a_air": creer_manche_a_air,
    "prise_air": creer_prise_air,
    "armoire_incendie": creer_armoire_incendie,
    "extincteur": creer_extincteur,
    "coffre_pont": creer_coffre_pont,
    "pupitre_passerelle": creer_pupitre_passerelle,
    "fauteuil_commandant": creer_fauteuil_commandant,
    "table_cartes": creer_table_cartes,
    "mat_signaux": creer_mat_signaux,
    "mât_signaux": creer_mat_signaux,      # alias accentué
    "feu_navigation": creer_feu_navigation,
}

VARIANTES = [
    ("bitte_amarrage", {}),
    ("bitte_amarrage", {"largeur": 1.0, "profondeur": 0.4, "hauteur": 0.5, "diametre": 0.25,
                        "peinture": "peinture_grise", "tete": "peinture_blanche"}),
    ("guindeau", {}),
    ("guindeau", {"miroir": True}),
    ("cabestan", {}),
    ("cabestan", {"pedale": False, "profondeur": 0.9}),
    ("chaumard", {}),
    ("chaumard", {"type": "rouleaux", "largeur": 1.0, "profondeur": 0.5, "hauteur": 0.7}),
    ("treuil_amarrage", {}),
    ("radar", {}),
    ("radar", {"largeur": 3.9, "profondeur": 0.75, "hauteur": 1.4}),
    ("dome_satellite", {}),
    ("dome_satellite", {"largeur": 0.8, "profondeur": 0.8, "hauteur": 1.1}),
    ("antenne_fouet", {}),
    ("antenne_fouet", {"hauteur": 6.0}),
    ("projecteur_pont", {}),
    ("projecteur_pont", {"pied": False, "allume": True}),
    ("manche_a_air", {}),
    ("manche_a_air", {"type": "col_de_cygne", "largeur": 0.8, "profondeur": 0.4, "hauteur": 1.1, "diametre": 0.25}),
    ("prise_air", {}),
    ("prise_air", {"type": "grille", "largeur": 0.8, "profondeur": 0.08, "hauteur": 0.6}),
    ("armoire_incendie", {}),
    ("extincteur", {}),
    ("extincteur", {"type": "co2", "hauteur": 0.68}),
    ("extincteur", {"support": "mural"}),
    ("coffre_pont", {}),
    ("coffre_pont", {"style": "teck", "largeur": 1.0, "profondeur": 0.55, "hauteur": 0.6}),
    ("pupitre_passerelle", {}),
    ("pupitre_passerelle", {"largeur": 2.0, "profondeur": 1.0}),
    ("fauteuil_commandant", {}),
    ("fauteuil_commandant", {"rail": False, "garniture": "cuir_brun", "profondeur": 0.8}),
    ("table_cartes", {}),
    ("mat_signaux", {}),
    ("feu_navigation", {}),
    ("feu_navigation", {"type": "babord"}),
    ("feu_navigation", {"type": "tribord", "allume": True}),
    ("feu_navigation", {"type": "tous_horizons_blanc", "double": False, "hauteur": 0.3}),
]
