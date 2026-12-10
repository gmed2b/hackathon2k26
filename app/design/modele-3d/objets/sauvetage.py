"""Engins et équipements de sauvetage du Mega Serena (objets « héros », très visibles sur les ponts extérieurs).

Objets :
- canot_sauvetage : embarcation totalement fermée SOLAS (10,4 x 3,6 x 3,1 m), coque polyester orange obtenue par loft
  de sections (étrave à brion arrondi, voûte arrière, quille et massif d'étambot), toit blanc arrondi, portes
  latérales, écoutille avant, poste de barre vitré, hublots, crochets de levage avant et arrière, gouvernail,
  hélice sous tuyère, liston de protection et ligne de vie en guirlande ;
- canot_secours : embarcation rapide semi-rigide (6,0 x 2,4 m) : coque en V, boudins orange à liston gris, console,
  siège jockey, moteur hors-bord relevé, élingues de levage en option ;
- bossoir : bossoir à gravité pour un canot de 10 m : deux bras cintrés roulant sur des rails inclinés, palans,
  treuil électrique ; le canot peut être ajouté (avec_canot=True) ;
- bossoir_pivotant : bossoir à flèche pivotante du canot de secours (fût, flèche, vérin, treuil, croc) ;
- conteneur_radeau : 1 à 6 conteneurs de radeau de survie sur berceau galvanisé, sangles et largueur hydrostatique ;
- mes : système d'évacuation marine (coffre blanc et orange sur rails) ;
- bouee_couronne : bouée couronne sur pied (ou murale), feu à retournement ;
- coffre_gilets : coffre de pont pour gilets de sauvetage.

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, mètres, face « avant » (côté où l'on se
présente : côté pont pour les bossoirs, porte d'embarquement pour le canot) vers -Y. Les embarcations ont leur
longueur selon X, étrave vers +X. Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2].

Cotes de référence : canot fermé de 10,4 m (franc-bord 1,22 m, toit à 2,52 m, poste de barre à 2,92 m),
bouée couronne SOLAS 0,75 / 0,44 m, conteneur de radeau 25 places Ø 0,68 x 1,45 m, canot de secours 6,0 x 2,4 m.
Budget : objets héros (canots, bossoirs, MES, rangée de radeaux) au plus 15 000 triangles, bouée et coffre 4 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Vector
from construction import Piece, rot_x, rot_y, rot_z, translation

ANGLE_LISSE = 40.0


# ------------------------------------------------------------------ outils 2D
def _rect_arrondi(lx, ly, r, seg=3):
    """Contour (sens trigonométrique) d'un rectangle centré lx x ly aux coins arrondis de rayon r."""
    r = min(r, 0.499 * min(lx, ly))
    if r < 1e-4:
        return [(lx / 2, ly / 2), (-lx / 2, ly / 2), (-lx / 2, -ly / 2), (lx / 2, -ly / 2)]
    pts = []
    for cx, cy, a0 in ((lx / 2 - r, ly / 2 - r, 0), (-lx / 2 + r, ly / 2 - r, 90),
                       (-lx / 2 + r, -ly / 2 + r, 180), (lx / 2 - r, -ly / 2 + r, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def _cercle(r, n=16, cx=0.0, cy=0.0):
    return [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def _superellipse(ax, ay, e=2.5, n=24):
    """Contour d'une superellipse (rectangle très arrondi pour e > 2)."""
    pts = []
    for k in range(n):
        t = 2 * math.pi * k / n
        c, s = math.cos(t), math.sin(t)
        pts.append((ax * math.copysign(abs(c) ** (2 / e), c), ay * math.copysign(abs(s) ** (2 / e), s)))
    return pts


def _sgn_pow(v, e):
    return math.copysign(abs(v) ** e, v)


# ------------------------------------------------------------------ outils 3D
def _plaque_xz(p, poly, y0, y1, mat, biseau=0.0, segments=2):
    """Profil [(x, z), ...] extrudé selon Y de y0 à y1 (quilles, safrans, flasques, joues de poulie)."""
    p.extrusion_profil(poly, -y1, -y0, mat, biseau=biseau, segments=segments, transfo=rot_z(-90))


def _tuyau(p, points, r, mat, n=8, ferme=False):
    """Tube le long d'une polyligne 3D, repère transporté d'un point au suivant : pas de torsion ni de pincement
    quand la tangente devient verticale (crocs, anneaux dans un plan vertical, câbles)."""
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
        if ferme:
            t = P[(i + 1) % N] - P[i - 1]
        else:
            t = P[min(N - 1, i + 1)] - P[max(0, i - 1)]
        T.append(t.normalized())
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    U = [T[0].cross(ref).normalized()]
    for i in range(1, N + (1 if ferme else 0)):
        t0, t1 = T[i - 1], T[i % N]
        u = t0.rotation_difference(t1) @ U[-1]
        U.append((u - t1 * u.dot(t1)).normalized())
    derive = 0.0
    if ferme:  # on répartit l'écart de repère accumulé sur la boucle pour qu'elle se referme exactement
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


def _tore(p, centre, R, r, mat, axe="y", n=24, m=8, arc=None, transfo=None):
    """Anneau (tore) de rayon moyen R et de section r, d'axe X, Y ou Z ; arc=(a0, a1) en degrés pour un arc ;
    transfo = matrice appliquée ensuite (anneau incliné)."""
    c = Vector(centre)
    if axe == "x":
        u, v, w = Vector((0, 1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0))
    elif axe == "y":
        u, v, w = Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, 1, 0))
    else:
        u, v, w = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    if arc is None:
        angles = [2 * math.pi * k / n for k in range(n + 1)]
    else:
        a0, a1 = math.radians(arc[0]), math.radians(arc[1])
        angles = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    sections = []
    for a in angles:
        rd = u * math.cos(a) + v * math.sin(a)
        cc = c + rd * R
        sec = [cc + (rd * math.cos(2 * math.pi * k / m) + w * math.sin(2 * math.pi * k / m)) * r for k in range(m)]
        if transfo is not None:
            sec = [transfo @ q for q in sec]
        sections.append(sec)
    p.loft(sections, mat, ferme=True, capuchons=arc is not None)


def _anneau_axe(p, profil, mat, centre, axe="x", n=24):
    """Pièce de révolution d'axe X ou Y : profil [(rayon, abscisse le long de l'axe), ...]."""
    m = rot_y(90) if axe == "x" else rot_x(-90)
    p.revolution(profil, mat, n=n, transfo=translation(*centre) @ m)


def _guirlande(points, fleche, n=5):
    """Ligne de vie en festons : entre deux points d'attache successifs la corde pend de « fleche » mètres."""
    res = []
    for a, b in zip(points, points[1:]):
        a, b = Vector(a), Vector(b)
        for k in range(n):
            t = k / n
            q = a.lerp(b, t)
            q.z -= fleche * 4 * t * (1 - t)
            res.append(q)
    res.append(Vector(points[-1]))
    return res


def _cable(p, points, mat="acier_galva", r=0.009):
    _tuyau(p, points, r, mat, n=6)


# ================================================================== canot de sauvetage fermé
class _Canot:
    """Géométrie d'un canot totalement fermé : formes de coque et de toit, repères des équipements.
    x de -L/2 (safran) à +L/2 (étrave), y sur le bau, z depuis le dessous de la quille."""

    def __init__(self, L=10.4, P=3.6, H=3.1):
        self.L, self.P, self.H = L, P, H
        self.Bm = P / 2 - 0.075               # demi-bau au livet (le liston déborde de 0,075)
        self.x_tr = -L / 2 + 0.20             # tableau arrière
        self.x_s = L / 2 - 0.06               # étrave au livet
        self.x_be = self.x_s - 0.10           # fin du corps de coque (la lame d'étrave dépasse)
        self.x_m = -0.04 * L                  # maître-bau
        self.x_c = L / 2 - 0.19 * L           # début du brion
        self.x_0 = -L / 2 + 0.31 * L          # début du relevé de voûte
        self.Hs_mid = 0.42 * H                # livet au milieu (franc-bord)
        self.crete = H - 0.58                 # faîte du toit
        self.z_bas = 0.10                     # fond de carène au-dessus du dessous de quille
        self.z_voute = 0.82                   # fond de carène au tableau
        self.q = 2.7                          # exposant de la section du toit (carré arrondi)
        self.x_cs = self.x_tr + 0.30          # début et fin du toit
        self.x_cb = self.x_be - 0.35
        self.l_ar, self.l_av = 0.75, 1.9      # longueurs des arrondis de toit
        self.x_croc = (-L / 2 + 1.75, L / 2 - 1.95)
        self.x_poste = -L / 2 + 2.75
        self.x_porte = 0.04 * L

    # ---------------- formes de coque
    def Hs(self, x):
        h = self.Hs_mid
        if x > self.x_m:
            h += 0.22 * ((x - self.x_m) / (self.x_s - self.x_m)) ** 2.2
        else:
            h += 0.06 * ((self.x_m - x) / (self.x_m - self.x_tr)) ** 2
        return h

    def B(self, x):
        if x >= self.x_m:
            s = min(1.0, (x - self.x_m) / (self.x_be - self.x_m))
            return max(0.04, self.Bm * (1 - s ** 1.9) ** 0.9)
        s = min(1.0, (self.x_m - x) / (self.x_m - self.x_tr))
        return self.Bm * (1 - 0.56 * s ** 2.4)

    def Zc(self, x):
        """Fond de carène sur l'axe (au-dessus du dessous de quille)."""
        z = self.z_bas
        if x > self.x_c:
            hb = self.Hs(self.x_s)
            d = min(1.0, (x - self.x_c) / (self.x_be - self.x_c))
            z = hb - (hb - self.z_bas) * math.sqrt(max(0.0, 1 - d * d))
        elif x < self.x_0:
            s = (self.x_0 - x) / (self.x_0 - self.x_tr)
            z = self.z_bas + (self.z_voute - self.z_bas) * s ** 1.4
        return min(z, self.Hs(x) - 0.10)

    def exposant(self, x):
        if x > self.x_m:
            s = (x - self.x_m) / (self.x_be - self.x_m)
            return 2.5 - 1.1 * s ** 1.5
        s = (self.x_m - x) / (self.x_m - self.x_tr)
        return 2.5 - 0.5 * s

    def section_coque(self, x, n=11):
        B, Hs, Zc, p = self.B(x), self.Hs(x), self.Zc(x), self.exposant(x)
        D = Hs - Zc
        droite = []
        for k in range(1, n + 1):
            u = 0.5 * math.pi * (k / n) ** 0.9
            droite.append((B * math.sin(u) ** (2 / p), Hs - D * math.cos(u) ** (2 / p)))
        pts = [(0.0, Zc)] + droite + [(-y, z) for y, z in reversed(droite)]
        return [(x, y, z) for y, z in pts]

    # ---------------- toit
    def h_toit(self, x):
        """Hauteur du toit au-dessus de sa base (base = livet - 0,05)."""
        crete = self.crete - 0.05 * ((x - self.x_m) / (self.L / 2)) ** 2
        plein = crete - (self.Hs(x) - 0.05)
        a_ar, a_av = self.x_cs + self.l_ar, self.x_cb - self.l_av
        f = 1.0
        if x > a_av:
            d = min(1.0, (x - a_av) / self.l_av)
            f = (1 - d * d) ** 0.62
        elif x < a_ar:
            d = min(1.0, (a_ar - x) / self.l_ar)
            f = (1 - d * d) ** 0.5
        return max(0.07, plein * f)

    def pt_toit(self, x, t):
        """Point du toit : t = 0 base tribord (+Y), pi/2 faîte, pi base bâbord (-Y)."""
        a = self.B(x) - 0.06
        b = self.h_toit(x)
        c, s = math.cos(t), math.sin(t)
        return Vector((x, a * _sgn_pow(c, 2 / self.q), self.Hs(x) - 0.05 + b * abs(s) ** (2 / self.q)))

    def n_toit(self, x, t):
        e = 1e-3
        dx = self.pt_toit(x + e, t) - self.pt_toit(x - e, t)
        dt = self.pt_toit(x, t + e) - self.pt_toit(x, t - e)
        n = dt.cross(dx).normalized()
        P = self.pt_toit(x, t)
        if n.dot(Vector((0, P.y, P.z - self.Hs(x) + 0.05))) < 0:
            n = -n
        return n

    def section_toit(self, x, n=26):
        return [self.pt_toit(x, math.pi * k / n) for k in range(n + 1)]

    def t_hauteur(self, x, dz, cote):
        """Paramètre t du point du toit situé dz au-dessus du livet, côté +1 (tribord) ou -1 (bâbord)."""
        b = self.h_toit(x)
        r = min(1.0, max(0.0, (dz + 0.05) / b))
        t = math.asin(r ** (self.q / 2))
        return t if cote > 0 else math.pi - t

    def plaque_toit(self, p, xc, tc, contour, e0, e1, mat, anneaux=0, retrait=0.0):
        """Plaque épousant le toit (hublot, porte, écoutille) : contour [(du, dv)] en mètres autour de (xc, tc),
        du selon X, dv vers le haut le long du toit ; épaisseur de e0 à e1 selon la normale ; anneaux = rangs
        concentriques sur la face extérieure pour qu'elle suive la courbure (retrait = arrondi du bord)."""
        e = 1e-3
        dsdt = (self.pt_toit(xc, tc + e) - self.pt_toit(xc, tc - e)).length / (2 * e)
        sens = 1 if tc <= math.pi / 2 else -1

        def place(du, dv, h):
            x, t = xc + du, tc + sens * dv / dsdt
            return self.pt_toit(x, t) + self.n_toit(x, t) * h

        sections = [[place(u, v, e0) for u, v in contour], [place(u, v, e1 - retrait) for u, v in contour]]
        if retrait > 0:
            sections.append([place(u * 0.93, v * 0.93, e1) for u, v in contour])
        for k in range(1, anneaux + 1):
            s = (0.93 if retrait > 0 else 1.0) * (1 - k / (anneaux + 1))
            sections.append([place(u * s, v * s, e1) for u, v in contour])
        p.loft(sections, mat)
        return place


def _coque_canot(p, g, mat_coque, mat_toit):
    L = g.L
    # corps de coque : loft de sections du tableau à l'étrave, resserrées aux extrémités
    N = 40
    xs = [g.x_tr + (g.x_be - g.x_tr) * (1 - math.cos(math.pi * k / N)) / 2 for k in range(N + 1)]
    p.loft([g.section_coque(x) for x in xs], mat_coque)

    # quille et massif d'étambot (plaque dans le plan XZ)
    x_dw = -L / 2 + 1.02
    haut = [(x, g.Zc(x) + 0.08) for x in [x_dw + (g.x_0 - x_dw) * k / 8 for k in range(9)]]
    quille = [(x_dw, 0.0), (g.x_c + 0.25, 0.0), (g.x_c + 0.45, 0.03), (g.x_c + 0.45, 0.2)] + \
             [(g.x_0, 0.2)] + list(reversed(haut))
    _plaque_xz(p, quille, -0.07, 0.07, mat_coque, biseau=0.025)
    # lame d'étrave : arc d'ellipse extérieur et intérieur (noyé dans la coque)
    hb = g.Hs(g.x_s)
    ax, az = g.x_s - g.x_c, hb
    ext = [(g.x_c + ax * math.sin(a), hb - az * math.cos(a)) for a in [0.5 * math.pi * k / 12 for k in range(13)]]
    inte = [(g.x_c + (ax - 0.17) * math.sin(a), hb - (az - 0.17) * math.cos(a)) for a in
            [0.5 * math.pi * k / 12 for k in range(12, -1, -1)]]
    _plaque_xz(p, ext + inte, -0.035, 0.035, mat_coque, biseau=0.015)

    # toit : loft de sections en carré arrondi, arrondi en plan vers l'avant et l'arrière
    N = 34
    xs = [g.x_cs + (g.x_cb - g.x_cs) * (1 - math.cos(math.pi * k / N)) / 2 for k in range(N + 1)]
    p.loft([g.section_toit(x) for x in xs], mat_toit)


def _liston_canot(p, g, ligne_de_vie):
    """Liston de protection en caoutchouc au livet et ligne de vie en festons (SOLAS)."""
    r = 0.055
    N = 40
    xs = [g.x_tr + (g.x_be - 0.02 - g.x_tr) * (1 - math.cos(math.pi * k / N)) / 2 for k in range(N + 1)]
    tri = [(x, g.B(x) + 0.015, g.Hs(x) - 0.04) for x in xs]
    zb = g.Hs(g.x_s) - 0.04
    nez = [(g.x_be + 0.03, 0.05, zb), (g.x_s - 0.01, 0.025, zb), (g.x_s + 0.005, 0.0, zb)]
    bab = [(x, -y, z) for x, y, z in reversed(tri + nez[:-1])]
    yt = g.B(g.x_tr) + 0.015
    zt = g.Hs(g.x_tr) - 0.04
    tableau = [(g.x_tr - 0.02, -yt * 0.6, zt), (g.x_tr - 0.02, 0.0, zt), (g.x_tr - 0.02, yt * 0.6, zt)]
    boucle = [tableau[1], tableau[2]] + tri + nez + bab + [tableau[0]]
    _tuyau(p, boucle, r, "caoutchouc_noir", n=10, ferme=True)
    if ligne_de_vie:
        xs = [g.x_tr + 0.7 + k * 0.78 for k in range(int((g.x_be - 1.1 - g.x_tr - 0.7) / 0.78) + 1)]
        for cote in (1, -1):
            pts = [(x, cote * (g.B(x) + 0.03), g.Hs(x) - 0.11) for x in xs]
            for x, y, z in pts:  # pattes d'attache
                p.boite_c(x, y - cote * 0.012, z + 0.03, 0.05, 0.02, 0.07, "caoutchouc_noir")
            _tuyau(p, _guirlande(pts, 0.16), 0.011, "tissu_gris_clair", n=6)


def _propulsion_canot(p, g, mat_coque):
    L = g.L
    za, rt = 0.28, 0.26               # axe d'hélice, rayon extérieur de tuyère
    xp = -L / 2 + 0.78
    x_dw = -L / 2 + 1.02
    # semelle de quille qui porte la tuyère et le talon du safran
    p.boite(-L / 2 + 0.36, -0.045, 0.0, x_dw + 0.05, 0.045, 0.06, "acier_galva", biseau=0.012)
    # arbre, moyeu et trois pales
    p.cylindre_axe((x_dw - 0.01, 0, za), (xp + 0.06, 0, za), 0.035, "inox_brosse", n=12)
    p.cylindre_axe((xp + 0.07, 0, za), (xp - 0.08, 0, za), 0.06, "laiton", n=14, r1=0.035)
    pale = [(0.0, 0.04), (0.06, 0.07), (0.075, 0.14), (0.05, 0.2), (0.0, 0.215), (-0.045, 0.19), (-0.06, 0.12),
            (-0.04, 0.06)]
    for k in range(3):
        m = rot_x(120 * k, (0, 0, za)) @ translation(xp, 0, za) @ rot_z(28) @ translation(-0.008, 0, 0)
        p.extrusion_profil(pale, 0.0, 0.016, "laiton", transfo=m)
    # tuyère (anneau de protection) et ses deux bras sur la semelle
    prof = [(rt - 0.045, -0.13), (rt, -0.11), (rt + 0.005, 0.10), (rt - 0.03, 0.13), (rt - 0.045, -0.13)]
    _anneau_axe(p, prof, "acier_galva", (xp, 0, za), "x", n=28)
    p.boite(xp - 0.08, -0.03, 0.04, xp + 0.08, 0.03, za - rt + 0.03, "acier_galva", biseau=0.01)
    # safran compensé : profil d'aile en plan, extrudé en hauteur
    xa, xf = -L / 2 + 0.57, -L / 2 + 0.03
    corde = xa - xf
    profil = []
    for k in range(9):
        s = k / 8
        e = 0.03 * 5 * (0.2969 * math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1015 * s ** 4) / 0.1
        profil.append((xa - s * corde, e * 0.42))
    profil = profil + [(x, -y) for x, y in reversed(profil[1:-1])]
    z_haut = g.Zc(xa) - 0.03
    p.prisme(profil, 0.085, z_haut, mat_coque, biseau=0.01)
    x_meche = xa - 0.25 * corde
    p.cylindre(x_meche, 0, z_haut - 0.02, g.Zc(x_meche) + 0.12, 0.03, "inox_brosse", n=10)
    p.cylindre(x_meche, 0, 0.055, 0.1, 0.022, "inox_brosse", n=8)


def _hublots_canot(p, g, x_list, dz=0.66):
    c = _rect_arrondi(0.36, 0.24, 0.08, 2)
    for cote in (1, -1):
        for x in x_list:
            t = g.t_hauteur(x, dz, cote)
            g.plaque_toit(p, x, t, c, -0.03, 0.012, "caoutchouc_noir")
            g.plaque_toit(p, x, t, [(u * 0.84, v * 0.8) for u, v in c], -0.01, 0.017, "vitrage_exterieur")


def _porte_canot(p, g, cote, mat_toit):
    """Porte d'embarquement latérale : joint noir, battant galbé, hublot, charnières et poignée."""
    x = g.x_porte
    t = g.t_hauteur(x, 0.6, cote)
    c = _rect_arrondi(0.84, 0.9, 0.2, 4)
    g.plaque_toit(p, x, t, c, -0.03, 0.014, "caoutchouc_noir")
    place = g.plaque_toit(p, x, t, [(u * 0.93, v * 0.94) for u, v in c], -0.01, 0.036, mat_toit, anneaux=2,
                          retrait=0.012)
    hub = _cercle(0.1, 14, 0.0, 0.2)
    g.plaque_toit(p, x, t, hub, 0.02, 0.046, "caoutchouc_noir")
    g.plaque_toit(p, x, t, [(u * 0.8, (v - 0.2) * 0.8 + 0.2) for u, v in hub], 0.03, 0.05, "vitrage_exterieur")
    for dv in (-0.3, 0.3):  # charnières côté avant
        p.cylindre_axe(place(0.43, dv - 0.08, 0.05), place(0.43, dv + 0.08, 0.05), 0.022, "inox_brosse", n=10)
    a, b = place(-0.36, -0.1, 0.04), place(-0.36, 0.1, 0.04)
    p.cylindre_axe(a, b, 0.014, "inox_brosse", n=8)
    for q in (place(-0.36, -0.1, 0.0), place(-0.36, 0.1, 0.0)):
        p.cylindre_axe(q, q + g.n_toit(x - 0.36, t) * 0.045, 0.01, "inox_brosse", n=6)


def _croc_canot(p, g, x):
    """Croc de levage à largage en charge sortant d'un caisson sur le toit (point d'accroche du palan)."""
    t = math.pi / 2
    g.plaque_toit(p, x, t, _rect_arrondi(0.52, 0.42, 0.08, 2), -0.05, 0.06, "polyester_blanc", retrait=0.02)
    g.plaque_toit(p, x, t, _rect_arrondi(0.26, 0.18, 0.04, 2), 0.0, 0.068, "plastique_noir")
    z0 = g.pt_toit(x, t).z + 0.06
    sens = 1 if x < 0 else -1  # le bec regarde vers le milieu du canot
    p.boite_c(x, 0, z0 + 0.06, 0.1, 0.07, 0.14, "acier_galva", biseau=0.012)
    pts = [(x, 0, z0 + 0.1), (x, 0, z0 + 0.17), (x + sens * 0.03, 0, z0 + 0.225), (x + sens * 0.09, 0, z0 + 0.245),
           (x + sens * 0.145, 0, z0 + 0.215), (x + sens * 0.165, 0, z0 + 0.16), (x + sens * 0.155, 0, z0 + 0.115)]
    _tuyau(p, pts, 0.03, "acier_galva", n=10)
    return Vector((x + sens * 0.09, 0, z0 + 0.245 + 0.03))


def _poste_de_barre(p, g, mat_toit):
    """Dôme du barreur : jupe blanche, bandeau vitré tout autour, toit bombé, feu de mât et projecteur."""
    x0 = g.x_poste
    zb, zg0 = g.crete - 0.14, g.crete + 0.08
    zg1, zh = g.crete + 0.27, g.H - 0.18
    ax, ay = 0.62, 0.56

    def sec(sx, sy, z, n=24):
        return [(x0 + u, v, z) for u, v in _superellipse(ax * sx, ay * sy, 3.2, n)]

    p.loft([sec(1, 1, zb), sec(1, 1, zg0)], mat_toit)
    p.loft([sec(1, 1, zg0), sec(0.97, 0.97, zg0 + 0.01), sec(0.95, 0.95, zg1 - 0.01), sec(0.95, 0.95, zg1)],
           "vitrage_exterieur")
    dome = [sec(0.95, 0.95, zg1), sec(0.97, 0.97, zg1 + 0.01)]
    for k in range(1, 5):
        a = 0.5 * math.pi * k / 5
        dome.append(sec(0.97 * math.cos(a), 0.97 * math.cos(a), zg1 + 0.01 + (zh - zg1 - 0.01) * math.sin(a)))
    p.loft(dome, mat_toit)
    # montants de vitrage
    for k in range(8):
        a = 2 * math.pi * (k + 0.5) / 8
        c, s = math.cos(a), math.sin(a)
        u, v = 0.955 * ax * _sgn_pow(c, 2 / 3.2), 0.955 * ay * _sgn_pow(s, 2 / 3.2)
        p.boite_c(x0 + u, v, (zg0 + zg1) / 2, 0.05, 0.05, zg1 - zg0, mat_toit, rz=math.degrees(math.atan2(v, u)))
    # feu de mât (feu blanc visible sur tout l'horizon) et projecteur orientable
    p.cylindre(x0 - 0.15, 0, zh - 0.03, g.H - 0.1, 0.035, mat_toit, n=12)
    p.cylindre(x0 - 0.15, 0, g.H - 0.1, g.H - 0.03, 0.045, "verre", n=14)
    p.cylindre(x0 - 0.15, 0, g.H - 0.03, g.H, 0.05, "plastique_noir", n=14, biseau=0.01)
    p.cylindre(x0 + 0.25, 0, zh - 0.04, zh + 0.06, 0.03, "plastique_noir", n=10)
    p.cylindre_axe((x0 + 0.17, 0, zh + 0.11), (x0 + 0.36, 0, zh + 0.11), 0.065, "plastique_noir", n=16)
    p.cylindre_axe((x0 + 0.355, 0, zh + 0.11), (x0 + 0.37, 0, zh + 0.11), 0.055, "verre", n=16)
    # échappement du moteur le long du flanc tribord du dôme, col de cygne vers l'arrière
    _tuyau(p, [(x0 - 0.5, 0.5, zb + 0.02), (x0 - 0.5, 0.5, zg1 + 0.06), (x0 - 0.55, 0.5, zg1 + 0.13),
               (x0 - 0.64, 0.5, zg1 + 0.12)], 0.035, "inox_brosse", n=10)


def _accessoires_toit(p, g, mat_toit):
    # écoutille avant (dans l'arrondi d'étrave) et sa charnière
    xe = g.x_croc[1] - 0.85
    place = g.plaque_toit(p, xe, math.pi / 2, _rect_arrondi(0.78, 0.66, 0.16, 3), -0.03, 0.012, "caoutchouc_noir")
    place = g.plaque_toit(p, xe, math.pi / 2, _rect_arrondi(0.72, 0.6, 0.14, 3), -0.01, 0.05, mat_toit,
                          anneaux=2, retrait=0.015)
    p.cylindre_axe(place(-0.37, -0.22, 0.03), place(-0.37, 0.22, 0.03), 0.025, "inox_brosse", n=10)
    p.cylindre_axe(place(0.25, -0.12, 0.08), place(0.25, 0.12, 0.08), 0.013, "inox_brosse", n=8)
    # mains courantes sur le toit (tenue des naufragés) : tube inox sur chandeliers
    for cote in (1, -1):
        xs = [g.x_croc[0] + 0.45 + k * (g.x_croc[1] - g.x_croc[0] - 0.9) / 8 for k in range(9)]
        tops = []
        for x in xs:
            t = g.t_hauteur(x, g.crete - g.Hs(x) - 0.1, cote)
            base = g.pt_toit(x, t)
            n = g.n_toit(x, t)
            tops.append(base + n * 0.1)
            p.cylindre_axe(base - n * 0.02, base + n * 0.1, 0.012, "inox_brosse", n=6)
        _tuyau(p, tops, 0.016, "inox_brosse", n=8)
    # bandes rétroréfléchissantes (SOLAS) sur le toit et les flancs
    for x in (g.x_croc[0] + 0.9, g.x_porte + 1.3, g.x_croc[1] - 0.25):
        g.plaque_toit(p, x, math.pi / 2, _rect_arrondi(0.3, 0.05, 0.0), -0.005, 0.004, "marquage_blanc")
    # bitte d'amarrage sur le pont avant
    xb = (g.x_cb + g.x_be) / 2
    p.cylindre(xb, 0, g.Hs(xb) - 0.02, g.Hs(xb) + 0.1, 0.035, "inox_brosse", n=10, biseau=0.01)
    # aérateurs champignons
    for x in (g.x_porte - 1.3, g.x_porte + 1.6):
        t = g.t_hauteur(x, g.crete - g.Hs(x) - 0.06, 1)
        b = g.pt_toit(x, t)
        p.cylindre(b.x, b.y, b.z - 0.03, b.z + 0.08, 0.03, "plastique_gris", n=10)
        p.cylindre(b.x, b.y, b.z + 0.08, b.z + 0.12, 0.07, "plastique_gris", n=14, r_haut=0.05)


def geometrie_canot(largeur=10.4, profondeur=3.6, hauteur=3.1):
    """Repères utiles au constructeur : abscisses des crocs et hauteur de leur point d'accroche."""
    g = _Canot(largeur, profondeur, hauteur)
    z = [g.pt_toit(x, math.pi / 2).z + 0.06 + 0.275 for x in g.x_croc]
    return {"x_crocs": g.x_croc, "z_accroche": z}


def creer_canot_sauvetage(largeur=10.4, profondeur=3.6, hauteur=3.1, ligne_de_vie=True,
                          coque="polyester_orange", toit="polyester_blanc"):
    """Canot de sauvetage totalement fermé (SOLAS) : largeur = longueur hors tout, profondeur = bau hors liston."""
    return _piece_canot(largeur, profondeur, hauteur, ligne_de_vie, coque, toit).objet()


def _piece_canot(largeur=10.4, profondeur=3.6, hauteur=3.1, ligne_de_vie=True, coque="polyester_orange",
                 toit="polyester_blanc"):
    g = _Canot(largeur, profondeur, hauteur)
    p = Piece("Canot de sauvetage", angle_lisse=ANGLE_LISSE)
    _coque_canot(p, g, coque, toit)
    _liston_canot(p, g, ligne_de_vie)
    _propulsion_canot(p, g, coque)
    L = g.L
    pas = 0.8
    x_ar = [g.x_croc[0] - 0.15 + k * pas for k in range(int((g.x_porte - 0.68 - g.x_croc[0] + 0.15) / pas) + 1)]
    x_av = [g.x_porte + 0.85 + k * pas for k in range(int((g.x_croc[1] - 0.45 - g.x_porte - 0.85) / pas) + 1)]
    _hublots_canot(p, g, x_ar + x_av)
    for cote in (1, -1):
        _porte_canot(p, g, cote, toit)
    for x in g.x_croc:
        _croc_canot(p, g, x)
    _poste_de_barre(p, g, toit)
    _accessoires_toit(p, g, toit)
    return p


# ================================================================== canot de secours semi-rigide
Z_QUILLE_SECOURS = 0.30   # dessous de quille au-dessus du sol (le canot repose sur son berceau)


class _Secours:
    """Formes d'un semi-rigide : boudin (ligne d'axe en plan), coque en V, pont ; étrave vers +X."""

    def __init__(self, L=6.0, P=2.4):
        self.L, self.P = L, P
        self.rt = min(0.25, 0.105 * P)        # rayon du boudin (Ø 0,50 m)
        self.yt = P / 2 - self.rt - 0.04      # demi-écartement de l'axe des boudins (liston compris)
        self.x_t0 = -L / 2 + 0.36             # fin des boudins (cônes au-delà)
        self.x_tip = L / 2 - self.rt - 0.04   # nez du boudin (liston compris)
        self.x_b0 = L / 2 - 0.40 * L          # début de l'ogive d'étrave
        self.x_h0 = -L / 2 + 0.66             # tableau arrière de la coque (le moteur déborde derrière)
        self.x_h1 = self.x_tip - 0.26         # étrave de la coque (sous le nez du boudin)
        self.zq = Z_QUILLE_SECOURS
        self.z_t0, self.z_t1 = self.zq + 0.66, self.zq + 0.95

    def y_boudin(self, x):
        if x <= self.x_b0:
            return self.yt
        d = min(1.0, (x - self.x_b0) / (self.x_tip - self.x_b0))
        return self.yt * math.sqrt(max(0.0, 1 - d * d))

    def z_boudin(self, x):
        x0 = self.x_b0 - 0.9
        d = max(0.0, min(1.0, (x - x0) / (self.x_tip - x0)))
        return self.z_t0 + (self.z_t1 - self.z_t0) * d * d

    def ligne_boudin(self, n_droit=10, n_arc=14):
        tri = [self.x_t0 + (self.x_b0 - self.x_t0) * k / n_droit for k in range(n_droit)]
        pts = [(x, self.yt) for x in tri]
        for k in range(n_arc):
            a = 0.5 * math.pi * k / n_arc
            pts.append((self.x_b0 + (self.x_tip - self.x_b0) * math.sin(a), self.yt * math.cos(a)))
        nez = (self.x_tip, 0.0)
        ligne = pts + [nez] + [(x, -y) for x, y in reversed(pts)]
        return [Vector((x, y, self.z_boudin(x))) for x, y in ligne]

    def z_pont(self, x):
        d = max(0.0, (x - self.x_b0) / (self.x_h1 - self.x_b0))
        return self.zq + 0.55 + 0.16 * d * d

    def section_coque(self, x):
        Bh = max(0.03, self.y_boudin(x + 0.05) - 0.13)
        x0 = self.x_b0 - 0.3
        d = max(0.0, (x - x0) / (self.x_h1 - x0))
        zk = self.zq + 0.42 * d ** 1.8
        zd = self.z_pont(x)
        rel = math.radians(21 + 16 * d)
        bc = 0.74 * Bh
        zc = min(zk + bc * math.tan(rel), zd - 0.12)
        demi = [(0.05, zk + 0.02), (bc, zc), (bc + 0.045, zc + 0.004), (Bh - 0.012, (zc + zd) / 2 + 0.02), (Bh, zd)]
        pts = [(0.0, zk)] + demi + [(-y, z) for y, z in reversed(demi)]
        return [(x, y, z) for y, z in pts]


def _boudins(p, g, mat_boudin, mat_liston):
    ligne = g.ligne_boudin()
    _tuyau(p, ligne, g.rt, mat_boudin, n=18)
    # cônes arrière et leurs embouts
    for c in (1, -1):
        a = Vector((g.x_t0 + 0.02, c * g.yt, g.z_t0))
        b = Vector((-g.L / 2 + 0.06, c * g.yt, g.z_t0 + 0.04))
        p.cylindre_axe(a, b, g.rt, mat_boudin, n=18, r1=0.14)
        p.sphere(b.x, b.y, b.z, 0.14, mat_boudin, segments=14, anneaux=6, echelle=(0.4, 1, 1))
    # liston gris sur le flanc extérieur et bande d'usure basse
    ext, bas = [], []
    for i, q in enumerate(ligne):
        a, b = ligne[max(0, i - 1)], ligne[min(len(ligne) - 1, i + 1)]
        t = Vector((b.x - a.x, b.y - a.y, 0)).normalized()
        nrm = Vector((t.y, -t.x, 0))
        if nrm.dot(Vector((q.x - g.x_b0 + 2.0, q.y, 0))) < 0:
            nrm = -nrm
        ext.append(q + nrm * (g.rt + 0.004) + Vector((0, 0, -0.02)))
        bas.append(q + nrm * (g.rt * 0.72) + Vector((0, 0, -g.rt * 0.72)))
    _tuyau(p, ext, 0.034, mat_liston, n=8)
    _tuyau(p, bas, 0.022, mat_liston, n=6)
    # lignes de vie en festons sur le flanc des boudins, pattes collées
    for c in (1, -1):
        xs = [g.x_t0 + 0.25 + k * 0.62 for k in range(int((g.x_b0 + 1.2 - g.x_t0 - 0.25) / 0.62) + 1)]
        att = []
        for x in xs:
            y = c * g.y_boudin(x)
            nrm = Vector((0, c, 0))
            if x > g.x_b0:
                d = (x - g.x_b0) / (g.x_tip - g.x_b0)
                nrm = Vector((d * 0.8, c * (1 - d * 0.6), 0)).normalized()
            q = Vector((x, y, g.z_boudin(x))) + nrm * (g.rt * 0.9) + Vector((0, 0, g.rt * 0.4))
            att.append((q, nrm))
            p.boite_c(q.x, q.y, q.z, 0.07, 0.07, 0.05, mat_liston, rz=math.degrees(math.atan2(nrm.y, nrm.x)))
        corde = []
        for (a, na), (b, nb) in zip(att, att[1:]):
            for k in range(5):
                t = k / 5
                f = 4 * t * (1 - t)
                corde.append(a.lerp(b, t) + na.lerp(nb, t) * (0.035 * f) - Vector((0, 0, 0.11 * f)))
        corde.append(att[-1][0])
        _tuyau(p, corde, 0.009, "tissu_gris_clair", n=6)


def _console_secours(p, g, hauteur):
    zd = g.z_pont(0.0)
    xc = 0.05 * g.L
    profil = [(xc + 0.3, zd), (xc + 0.27, zd + 0.62), (xc + 0.16, zd + 0.70), (xc - 0.2, zd + 0.5),
              (xc - 0.27, zd + 0.42), (xc - 0.29, zd)]
    _plaque_xz(p, profil, -0.36, 0.36, "polyester_blanc", biseau=0.03)
    # pare-brise fumé et main courante inox
    pb = [(xc + 0.25, -0.38, zd + 0.62), (xc + 0.25, 0.38, zd + 0.62), (xc + 0.13, 0.38, zd + 0.97),
          (xc + 0.125, -0.38, zd + 0.97)]
    p.loft([[Vector(q) + Vector((dx, 0, 0)) for q in pb] for dx in (0.0, 0.012)], "verre_fume")
    rail = [(xc - 0.25, -0.42, zd + 0.35), (xc - 0.05, -0.42, zd + 0.9), (xc + 0.1, -0.42, zd + 1.02),
            (xc + 0.1, 0.42, zd + 1.02), (xc - 0.05, 0.42, zd + 0.9), (xc - 0.25, 0.42, zd + 0.35)]
    _tuyau(p, rail, 0.016, "inox_brosse", n=8)
    for y in (-0.38, 0.38):
        p.cylindre_axe((xc - 0.25, y * 1.1, zd + 0.35), (xc - 0.25, y * 0.95, zd + 0.35), 0.02, "inox_brosse", n=8)
    # tableau de bord : écran, compas, volant, manette des gaz
    m = translation(xc - 0.03, 0, zd + 0.6) @ rot_y(-30)
    p.boite_c(0, 0, 0, 0.012, 0.28, 0.16, "ecran_noir", transfo=m)
    p.sphere(xc + 0.12, 0.2, zd + 0.7, 0.06, "verre_fume", segments=12, anneaux=6, echelle=(1, 1, 0.7))
    mv = translation(xc - 0.16, -0.05, zd + 0.5) @ rot_y(-55)
    _tore(p, (0, 0, 0), 0.16, 0.014, "plastique_noir", axe="z", n=20, m=6, transfo=mv)
    for k in range(3):
        a = 2 * math.pi * k / 3
        p.cylindre_axe(mv @ Vector((0, 0, 0)), mv @ Vector((0.15 * math.cos(a), 0.15 * math.sin(a), 0)), 0.012,
                       "plastique_noir", n=6)
    p.cylindre_axe(mv @ Vector((0, 0, -0.1)), mv @ Vector((0, 0, 0.02)), 0.03, "plastique_noir", n=10)
    p.boite_c(xc - 0.1, 0.39, zd + 0.42, 0.16, 0.05, 0.12, "plastique_noir", biseau=0.01)
    p.cylindre_axe((xc - 0.1, 0.4, zd + 0.48), (xc - 0.16, 0.4, zd + 0.62), 0.012, "inox_brosse", n=6)
    p.sphere(xc - 0.165, 0.4, zd + 0.635, 0.025, "plastique_noir", segments=10, anneaux=5)
    # mât de feux (feu blanc sur tout l'horizon) jusqu'à la hauteur demandée
    zt = max(zd + 1.1, hauteur)
    p.cylindre(xc + 0.2, 0, zd + 0.66, zt - 0.08, 0.025, "inox_brosse", n=10)
    p.cylindre(xc + 0.2, 0, zt - 0.08, zt - 0.02, 0.04, "verre", n=12)
    p.cylindre(xc + 0.2, 0, zt - 0.02, zt, 0.045, "plastique_noir", n=12)
    # siège jockey pour deux, poignée de maintien
    xs = xc - 0.82
    p.boite(xs - 0.3, -0.2, zd, xs + 0.3, 0.2, zd + 0.1, "polyester_blanc", biseau=0.03)
    p.boite(xs - 0.22, -0.13, zd + 0.1, xs + 0.22, 0.13, zd + 0.66, "polyester_blanc", biseau=0.04)
    selle = [(xs - 0.36, zd + 0.66), (xs + 0.33, zd + 0.66), (xs + 0.36, zd + 0.76), (xs + 0.15, zd + 0.8),
             (xs - 0.1, zd + 0.76), (xs - 0.3, zd + 0.84), (xs - 0.38, zd + 0.8)]
    _plaque_xz(p, selle, -0.2, 0.2, "cuir_noir", biseau=0.04)
    _tuyau(p, [(xs + 0.2, -0.17, zd + 0.66), (xs + 0.3, -0.17, zd + 0.9), (xs + 0.3, 0.17, zd + 0.9),
            (xs + 0.2, 0.17, zd + 0.66)], 0.015, "inox_brosse", n=8)
    return xc


def _hors_bord(p, g):
    """Moteur hors-bord en position de marche sur le tableau arrière."""
    xt, zt = g.x_h0, g.z_pont(g.x_h0)
    p.boite(xt - 0.16, -0.1, zt - 0.28, xt + 0.03, 0.1, zt + 0.05, "metal_noir", biseau=0.015)
    p.boite(xt - 0.6, -0.21, zt - 0.04, xt - 0.1, 0.21, zt + 0.2, "plastique_gris", biseau=0.05)
    p.boite(xt - 0.63, -0.24, zt + 0.17, xt - 0.08, 0.24, zt + 0.62, "plastique_noir", biseau=0.11, segments=3)
    p.boite(xt - 0.64, -0.03, zt + 0.32, xt - 0.6, 0.03, zt + 0.4, "plastique_gris")
    foil = [(xt - 0.2, 0.0), (xt - 0.26, 0.06), (xt - 0.4, 0.07), (xt - 0.48, 0.03), (xt - 0.5, 0.0),
            (xt - 0.48, -0.03), (xt - 0.4, -0.07), (xt - 0.26, -0.06)]
    zp = g.zq - 0.08                       # axe d'hélice
    p.prisme(foil, zp, zt - 0.03, "plastique_gris", biseau=0.01)
    p.boite(xt - 0.56, -0.13, g.zq + 0.02, xt - 0.17, 0.13, g.zq + 0.04, "plastique_gris", biseau=0.008)
    p.cylindre_axe((xt - 0.56, 0, zp), (xt - 0.14, 0, zp), 0.058, "plastique_gris", n=14, r1=0.035)
    p.prisme([(xt - 0.42, 0.0), (xt - 0.3, 0.012), (xt - 0.22, 0.0), (xt - 0.3, -0.012)], 0.02, zp, "plastique_gris")
    pale = [(0.0, 0.03), (0.05, 0.06), (0.06, 0.12), (0.03, 0.165), (-0.02, 0.16), (-0.045, 0.1), (-0.03, 0.05)]
    for k in range(3):
        m = rot_x(120 * k + 30, (0, 0, zp)) @ translation(xt - 0.59, 0, zp) @ rot_z(30) @ translation(-0.006, 0, 0)
        p.extrusion_profil(pale, 0.0, 0.012, "inox_brosse", transfo=m)
    p.cylindre_axe((xt - 0.56, 0, zp), (xt - 0.63, 0, zp), 0.035, "inox_brosse", n=10, r1=0.02)


def _berceau_secours(p, g):
    """Berceau de pont : deux cadres galvanisés, tins de quille et patins caoutchouc sous les bouchains."""
    for x in (-0.24 * g.L, 0.2 * g.L):
        sec = g.section_coque(x)
        yb = 0.55 * g.y_boudin(x)
        zb = min(z for xx, y, z in sec if abs(y) >= yb - 0.08 and abs(y) <= yb + 0.12) - 0.01
        p.boite(x - 0.06, -g.yt - 0.05, 0.0, x + 0.06, g.yt + 0.05, 0.1, "acier_galva", biseau=0.01)
        p.boite(x - 0.07, -0.08, 0.1, x + 0.07, 0.08, g.zq - 0.03, "acier_galva", biseau=0.01)
        p.boite(x - 0.09, -0.07, g.zq - 0.03, x + 0.09, 0.07, g.zq + 0.005, "caoutchouc_noir")
        for c in (1, -1):
            p.boite(x - 0.05, c * yb - 0.05, 0.1, x + 0.05, c * yb + 0.05, zb - 0.05, "acier_galva", biseau=0.01)
            ang = math.degrees(math.atan2(zb - g.zq, yb))
            p.boite_c(x, c * yb, zb - 0.025, 0.16, 0.24, 0.05, "caoutchouc_noir",
                      transfo=rot_x(c * ang, (x, c * yb, zb - 0.025)))
            p.cylindre_axe((x, c * (g.yt + 0.02), 0.1), (x, c * yb, zb - 0.06), 0.025, "acier_galva", n=8)


def creer_canot_secours(largeur=6.0, profondeur=2.4, hauteur=2.1, berceau=True, elingues=False,
                        boudins="pneumatique_orange", liston="pneumatique_gris", coque="polyester_blanc"):
    """Canot de secours semi-rigide sur son berceau de pont (quille à 0,30 m du sol) ; largeur = longueur hors tout.
    elingues=True ajoute la patte d'oie de levage (quatre brins vers une manille au-dessus de la console)."""
    return _piece_secours(largeur, profondeur, hauteur, berceau, elingues, boudins, liston, coque).objet()


def _piece_secours(largeur=6.0, profondeur=2.4, hauteur=2.1, berceau=True, elingues=False,
                   boudins="pneumatique_orange", liston="pneumatique_gris", coque="polyester_blanc"):
    g = _Secours(largeur, profondeur)
    p = Piece("Canot de secours", angle_lisse=ANGLE_LISSE)
    N = 30
    xs = [g.x_h0 + (g.x_h1 - g.x_h0) * (1 - math.cos(math.pi * k / N)) / 2 for k in range(N + 1)]
    p.loft([g.section_coque(x) for x in xs], coque)
    # pont antidérapant
    xs = [g.x_h0 + (g.x_h1 - 0.15 - g.x_h0) * k / 16 for k in range(17)]
    bord = [(x, max(0.05, g.y_boudin(x) - g.rt + 0.03)) for x in xs]
    poly = bord + [(x, -y) for x, y in reversed(bord)]
    zd = g.z_pont(0.0)
    p.prisme(poly, zd - 0.02, zd + 0.012, "lino_gris")
    _boudins(p, g, boudins, liston)
    xc = _console_secours(p, g, hauteur)
    _hors_bord(p, g)
    # bitte de remorquage arrière, anneau d'étrave, pagaies saisies le long des boudins
    p.cylindre(g.x_h0 + 0.12, 0, zd, zd + 0.22, 0.04, "inox_brosse", n=10, biseau=0.01)
    p.cylindre_axe((g.x_h0 + 0.12, -0.08, zd + 0.17), (g.x_h0 + 0.12, 0.08, zd + 0.17), 0.018, "inox_brosse", n=8)
    _tore(p, (g.x_tip + g.rt - 0.07, 0, g.z_t1 - 0.2), 0.04, 0.01, "inox_brosse", axe="y", n=12, m=6)
    for c in (1, -1):
        y = c * (g.yt - g.rt - 0.06)
        p.cylindre_axe((xc - 1.5, y, zd + 0.04), (xc + 0.5, y, zd + 0.04), 0.017, "bois_teck", n=8)
        p.boite_c(xc + 0.62, y, zd + 0.04, 0.26, 0.14, 0.012, "plastique_noir", biseau=0.004)
    if berceau:
        _berceau_secours(p, g)
    if elingues:
        anneau = Vector((xc - 0.35, 0, zd + 2.05))
        for x, c in ((g.x_h0 + 0.3, 1), (g.x_h0 + 0.3, -1), (g.x_b0 + 0.2, 1), (g.x_b0 + 0.2, -1)):
            pied = Vector((x, c * (g.yt - g.rt - 0.02), zd + 0.04))
            p.boite_c(pied.x, pied.y, zd + 0.02, 0.1, 0.06, 0.04, "inox_brosse")
            _tuyau(p, [pied, anneau + (pied - anneau).normalized() * 0.012], 0.008, "acier_galva", n=6)
        _tore(p, anneau + Vector((0, 0, 0.05)), 0.07, 0.016, "acier_galva", axe="y", n=14, m=6)
    return p


def point_levage_secours(largeur=6.0, profondeur=2.4):
    """Position (x, y, z) de la manille de levage du canot de secours (elingues=True) dans son repère."""
    g = _Secours(largeur, profondeur)
    return Vector((0.05 * g.L - 0.35, 0, g.z_pont(0.0) + 2.05 + 0.12))


# ================================================================== bossoir à gravité
def _bezier(a, b, c, t):
    return a * (1 - t) ** 2 + b * (2 * t * (1 - t)) + c * t * t


def _profil_bras(F, K, H, e0, e1, n=14):
    """Contour (y, z) d'un bras cintré de F à H (courbe de Bézier passant près de K), hauteur d'âme e0 -> e1,
    tête arrondie."""
    F, K, H = Vector(F), Vector(K), Vector(H)
    pts = [_bezier(F, K, H, k / n) for k in range(n + 1)]
    ext, inte = [], []
    for i, q in enumerate(pts):
        t = (pts[min(n, i + 1)] - pts[max(0, i - 1)]).normalized()
        nrm = Vector((-t.y, t.x))
        e = (e0 + (e1 - e0) * i / n) / 2
        ext.append(q + nrm * e)
        inte.append(q - nrm * e)
    t = (pts[-1] - pts[-2]).normalized()
    nrm = Vector((-t.y, t.x))
    tete = []
    for k in range(1, 6):
        a = math.pi * k / 6
        tete.append(pts[-1] + nrm * (e1 / 2 * math.cos(a)) + t * (e1 / 2 * math.sin(a)))
    return [(q.x, q.y) for q in ext + tete + list(reversed(inte))], pts


class _Bossoir:
    """Implantation d'un bossoir à gravité servant un canot de longueur L (crocs du canot = axes des bossoirs)."""

    def __init__(self, L=10.4, P=6.2, H=5.0, bau=3.6, h_canot=3.1):
        geo = geometrie_canot(L, bau, h_canot)
        self.L, self.P, self.H = L, P, H
        self.x_bras = geo["x_crocs"]
        self.y_c = P / 2 - bau / 2 - 0.02          # axe du canot à poste
        self.z_tete = H - 0.22                     # axe du réa de tête
        self.z_poulie_basse = self.z_tete - 1.05   # dessous de la poulie mobile
        self.z_k = self.z_poulie_basse - 0.124 - max(geo["z_accroche"])  # quille du canot à poste
        self.z_poulies = [self.z_k + z + 0.124 for z in geo["z_accroche"]]  # poulie mobile de chaque palan
        self.alpha = math.radians(30)
        self.y1, self.y2 = -P / 2 + 0.35, self.y_c - bau / 2 - 0.15
        self.z2 = 0.78
        self.z1 = self.z2 + (self.y2 - self.y1) * math.tan(self.alpha)
        self.d = Vector((math.cos(self.alpha), -math.sin(self.alpha)))   # sens de descente du rail (y, z)
        self.n = Vector((math.sin(self.alpha), math.cos(self.alpha)))    # normale au rail, vers le haut
        self.y_treuil = -P / 2 + 0.7

    def rail(self, s):
        """Point (y, z) du dessus du rail à l'abscisse s depuis le haut."""
        return Vector((self.y1, self.z1)) + self.d * s


def _unite_bossoir(p, b, xd, mat_bras, mat_rail):
    ang = -math.degrees(b.alpha)
    longueur = (b.y2 - b.y1) / math.cos(b.alpha)
    # deux rails en I inclinés, semelles de pont, poteaux et entretoises
    for c in (-1, 1):
        x = xd + c * 0.3
        m = b.rail(longueur / 2) - b.n * 0.13
        p.boite_c(x, m.x, m.y, 0.14, longueur + 0.2, 0.26, mat_rail, transfo=rot_x(ang, (x, m.x, m.y)))
        p.boite(x - 0.08, b.y1 - 0.15, 0.0, x + 0.08, b.y2 + 0.25, 0.14, mat_rail, biseau=0.01)
        for s in (0.1, longueur * 0.55):
            q = b.rail(s)
            p.boite(x - 0.06, q.x - 0.07, 0.14, x + 0.06, q.x + 0.07, q.y - 0.26 / math.cos(b.alpha) + 0.02,
                    mat_rail)
        q = b.rail(longueur - 0.15)
        p.boite(x - 0.09, q.x - 0.12, 0.14, x + 0.09, q.x + 0.18, q.y - 0.24, mat_rail, biseau=0.01)
        q = b.rail(longueur - 0.05)  # butée caoutchouc en bout de course
        p.boite_c(x, q.x, q.y + 0.08, 0.13, 0.12, 0.16, "caoutchouc_noir", transfo=rot_x(ang, (x, q.x, q.y + 0.08)))
        for y in (b.y1 - 0.1, b.y2 + 0.2):  # platines boulonnées
            p.boite(x - 0.13, y - 0.1, 0.0, x + 0.13, y + 0.1, 0.02, mat_rail)
        p.cylindre_axe((x, b.y1 + 0.05, 0.14), (x, b.rail(longueur * 0.55).x - 0.07, b.rail(longueur * 0.55).y - 0.5),
                       0.035, mat_rail, n=8)
    for s in (0.25, longueur * 0.55, longueur - 0.3):
        q = b.rail(s) - b.n * 0.2
        p.cylindre_axe((xd - 0.3, q.x, q.y), (xd + 0.3, q.x, q.y), 0.04, mat_rail, n=8)
    p.cylindre_axe((xd - 0.3, b.y2, 0.07), (xd + 0.3, b.y2, 0.07), 0.04, mat_rail, n=8)

    # chariot à galets et bras cintré
    s0 = 0.35
    pied = b.rail(s0 + 0.35) + b.n * 0.24
    for s in (s0, s0 + 0.75):
        q = b.rail(s) + b.n * 0.11
        p.cylindre_axe((xd - 0.37, q.x, q.y), (xd + 0.37, q.x, q.y), 0.035, "acier_galva", n=10)
        for c in (-1, 1):
            p.cylindre_axe((xd + c * 0.25, q.x, q.y), (xd + c * 0.35, q.x, q.y), 0.11, "metal_noir", n=16)
    q = b.rail(s0 + 0.375) + b.n * 0.17
    p.boite_c(xd, q.x, q.y, 0.36, 1.05, 0.14, mat_bras, biseau=0.02, transfo=rot_x(ang, (xd, q.x, q.y)))
    F = pied
    H = Vector((b.y_c, b.z_tete))
    K = Vector((F.x + 0.2, b.z_tete + 0.25))
    profil, ligne = _profil_bras(F, K, H, 0.62, 0.36)
    p.extrusion_profil(profil, xd - 0.17, xd + 0.17, mat_bras, biseau=0.015)
    # gousset entre bras et chariot
    g1 = b.rail(s0 + 0.85) + b.n * 0.22
    p.extrusion_profil([(F.x - 0.05, F.y), (g1.x, g1.y), (ligne[3].x + 0.1, ligne[3].y)], xd - 0.1, xd + 0.1,
                       mat_bras)
    # bras de calage : jambe vers le liston du canot, patin caoutchouc
    a = ligne[4]
    patin = Vector((b.y_c - 3.6 / 2 - 0.02, b.z_k + 1.27))
    p.cylindre_axe((xd, a.x, a.y), (xd, patin.x - 0.06, patin.y + 0.03), 0.055, mat_bras, n=10)
    p.boite_c(xd, patin.x - 0.07, patin.y, 0.34, 0.08, 0.3, "caoutchouc_noir", biseau=0.02)
    # tête : flasques et réa
    p.cylindre_axe((xd - 0.2, H.x, H.y), (xd + 0.2, H.x, H.y), 0.08, "acier_galva", n=14)
    return F, H, ligne


def _palan(p, x, y, z_haut, z_bas_poulie, x_anneau):
    """Palan à deux brins : poulie fixe sous la tête, poulie mobile et maillon de levage."""
    p.cylindre_axe((x, y, z_haut + 0.04), (x, y, z_haut - 0.12), 0.025, "acier_galva", n=8)
    p.boite_c(x, y, z_haut - 0.26, 0.16, 0.24, 0.3, "peinture_jaune", biseau=0.04)
    zb = z_bas_poulie
    for dy in (-0.05, 0.05):
        _cable(p, [(x, y + dy, z_haut - 0.4), (x, y + dy, zb + 0.28)], r=0.011)
    p.boite_c(x, y, zb + 0.16, 0.15, 0.22, 0.26, "peinture_jaune", biseau=0.04)
    p.cylindre_axe((x, y - 0.035, zb + 0.05), (x, y - 0.035, zb - 0.0), 0.02, "acier_galva", n=8)
    p.boite(min(x, x_anneau) - 0.02, y - 0.05, zb - 0.03, max(x, x_anneau) + 0.02, y - 0.02, zb + 0.03,
            "acier_galva")
    _tore(p, (x_anneau, y, zb - 0.07), 0.07, 0.016, "acier_galva", axe="x", n=16, m=6)


def _treuil(p, b, mat):
    """Treuil électrique de bossoir : tambour, moteur, frein centrifuge et levier de frein à contrepoids."""
    y, zt = b.y_treuil, 0.5
    p.boite(-1.05, y - 0.35, 0.0, 1.0, y + 0.35, 0.1, mat, biseau=0.01)
    for x in (-0.48, 0.48):
        prof = [(y - 0.3, 0.1), (y + 0.3, 0.1), (y + 0.22, zt + 0.12), (y, zt + 0.28), (y - 0.22, zt + 0.12)]
        p.extrusion_profil(prof, x - 0.03, x + 0.03, mat, biseau=0.008)
    p.cylindre_axe((-0.45, y, zt), (0.45, y, zt), 0.2, mat, n=24)
    p.cylindre_axe((-0.4, y, zt), (0.4, y, zt), 0.215, "acier_galva", n=24)
    for x in (-0.45, 0.45):
        p.cylindre_axe((x - 0.02, y, zt), (x + 0.02, y, zt), 0.27, mat, n=24)
    p.boite(0.52, y - 0.2, 0.1, 0.7, y + 0.2, zt + 0.22, mat, biseau=0.02)
    p.cylindre_axe((0.7, y, zt), (1.0, y, zt), 0.16, "peinture_bleue", n=20)
    p.cylindre_axe((1.0, y, zt), (1.0, y, zt), 0.16, "peinture_bleue", n=4)
    for k in range(6):
        a = 2 * math.pi * k / 6
        p.boite_c(0.85, y + 0.165 * math.cos(a), zt + 0.165 * math.sin(a), 0.26, 0.02, 0.02, "peinture_bleue")
    p.cylindre_axe((-0.52, y, zt), (-0.78, y, zt), 0.17, mat, n=20)
    p.cylindre_axe((-0.78, y, zt), (-0.84, y, zt), 0.09, mat, n=14)
    # levier de frein à contrepoids (on le soulève pour laisser descendre le canot par gravité)
    _tuyau(p, [(-0.84, y, zt), (-0.92, y - 0.15, zt + 0.3), (-0.92, y - 0.48, zt + 0.5)], 0.022, "peinture_rouge", n=8)
    p.sphere(-0.92, y - 0.52, zt + 0.53, 0.07, "peinture_rouge", segments=14, anneaux=7)
    p.boite(-0.9, y + 0.3, 0.1, -0.6, y + 0.36, 0.9, mat)
    p.boite(-0.9, y + 0.2, 0.75, -0.6, y + 0.31, 1.0, "plastique_gris", biseau=0.01)
    return y, zt


def position_canot(largeur=10.4, profondeur=6.2, hauteur=5.0):
    """Origine (x, y, z) du canot de sauvetage à poste sous le bossoir, dans le repère du bossoir."""
    b = _Bossoir(largeur, profondeur, hauteur)
    return Vector((0.0, b.y_c, b.z_k))


def creer_bossoir(largeur=10.4, profondeur=6.2, hauteur=5.0, avec_canot=False):
    """Paire de bossoirs à gravité et treuil pour un canot fermé de « largeur » mètres (largeur = longueur du canot).
    Côté pont (rails, treuil) vers -Y, canot à poste côté mer (+Y), suspendu aux palans."""
    b = _Bossoir(largeur, profondeur, hauteur)
    p = Piece("Bossoir à gravité", angle_lisse=ANGLE_LISSE)
    yt, zt = _treuil(p, b, "metal_peint_gris")
    for xd, sens, zp in zip(b.x_bras, (1, -1), b.z_poulies):
        F, H, ligne = _unite_bossoir(p, b, xd, "metal_peint_blanc", "metal_peint_gris")
        x_anneau = xd + sens * 0.09
        _palan(p, xd, b.y_c, H.y - 0.08, zp, x_anneau)
        # garant : du tambour au pied du bras, puis le long du bras jusqu'au réa de tête
        xc = xd - math.copysign(0.2, xd)
        cote = math.copysign(1, xd)
        brin = [(cote * 0.3, yt, zt + 0.2), (cote * 0.3, yt + 0.25, zt + 0.25), (xc, F.x - 0.25, F.y - 0.1)]
        brin += [(xc, q.x, min(q.y + 0.2, b.H - 0.03)) for q in ligne[1:-1]]
        brin += [(xc, H.x, H.y + 0.1), (xd, H.x + 0.02, H.y + 0.1)]
        _cable(p, brin, r=0.011)
        p.cylindre_axe((xc - 0.04, F.x - 0.25, F.y - 0.1), (xc + 0.04, F.x - 0.25, F.y - 0.1), 0.09, "acier_galva", n=14)
    if avec_canot:
        p.ajouter(_piece_canot(largeur), translation(0, b.y_c, b.z_k))
    return p.objet()


# ================================================================== bossoir pivotant du canot de secours
def _croc_emerillon(p, x, y, z_fond, z_haut, mat_moufle="peinture_jaune"):
    """Moufle à émerillon et croc de sécurité ; le fond du croc (dans le plan YZ) est à z_fond."""
    p.boite_c(x, y, z_haut - 0.17, 0.18, 0.2, 0.34, mat_moufle, biseau=0.05)
    p.cylindre(x, y, z_fond + 0.26, z_haut - 0.34, 0.035, "acier_galva", n=10)
    p.cylindre(x, y, z_fond + 0.2, z_fond + 0.27, 0.05, "acier_galva", n=12, biseau=0.01)
    pts = [(x, y, z_fond + 0.21), (x, y, z_fond + 0.1), (x, y - 0.02, z_fond + 0.03), (x, y - 0.07, z_fond),
           (x, y - 0.12, z_fond + 0.03), (x, y - 0.135, z_fond + 0.09), (x, y - 0.12, z_fond + 0.13)]
    _tuyau(p, pts, 0.026, "acier_galva", n=10)
    p.cylindre_axe((x, y - 0.005, z_fond + 0.16), (x, y - 0.115, z_fond + 0.13), 0.008, "inox_brosse", n=6)


def creer_bossoir_pivotant(largeur=1.6, profondeur=4.4, hauteur=5.2, avec_canot=False):
    """Bossoir à flèche pivotante (hydraulique) du canot de secours : fût boulonné côté pont (-Y), flèche vers la mer
    (+Y), croc au-dessus du point de levage du canot à poste. avec_canot=True ajoute le canot de secours sur son
    berceau (passer alors largeur=6.0, la longueur du canot)."""
    P, H = profondeur, hauteur
    p = Piece("Bossoir pivotant", angle_lisse=ANGLE_LISSE)
    yp = -P / 2 + 0.5                      # axe du fût
    yh = P / 2 - 1.2                       # axe du croc = axe du canot à poste
    x0 = point_levage_secours(largeur).x if avec_canot else 0.0
    blanc, gris = "metal_peint_blanc", "metal_peint_gris"
    # fût : platine boulonnée, colonne, couronne d'orientation et motoréducteur
    p.boite(x0 - 0.42, yp - 0.42, 0.0, x0 + 0.42, yp + 0.42, 0.04, gris, biseau=0.01)
    for dx, dy in ((-0.34, -0.34), (0.34, -0.34), (-0.34, 0.34), (0.34, 0.34)):
        p.cylindre(x0 + dx, yp + dy, 0.04, 0.07, 0.025, "acier_galva", n=6)
    p.revolution([(0.32, 0.04), (0.32, 0.08), (0.24, 0.12), (0.22, 1.42), (0.3, 1.44), (0.3, 1.56), (0.0, 1.56)],
                 blanc, cx=x0, cy=yp, n=28)
    p.cylindre_axe((x0 + 0.22, yp - 0.12, 1.5), (x0 + 0.22, yp - 0.12, 1.18), 0.09, gris, n=14)
    # tourelle : deux flasques portant l'axe de la flèche
    zc = 1.56
    piv = Vector((yp + 0.12, zc + 0.42))
    for c in (-1, 1):
        prof = [(yp - 0.28, zc), (yp + 0.3, zc), (piv.x + 0.14, piv.y - 0.05), (piv.x, piv.y + 0.14),
                (piv.x - 0.2, piv.y + 0.1), (yp - 0.28, zc + 0.25)]
        p.extrusion_profil(prof, x0 + c * 0.17 - 0.02, x0 + c * 0.17 + 0.02, blanc, biseau=0.008)
    p.cylindre_axe((x0 - 0.22, piv.x, piv.y), (x0 + 0.22, piv.x, piv.y), 0.05, "acier_galva", n=12)
    # flèche caisson effilée, réa de tête
    y_croc = yh + 0.07                     # le fond du croc (décalé de -0,07 en Y) passe dans la manille
    tete = Vector((y_croc - 0.17, H - 0.2))
    prof, ligne = _profil_bras(piv, (piv + tete) / 2 + Vector((-0.08, 0.12)), tete, 0.38, 0.26, n=8)
    p.extrusion_profil(prof, x0 - 0.13, x0 + 0.13, blanc, biseau=0.012)
    p.cylindre_axe((x0 - 0.16, tete.x, tete.y), (x0 + 0.16, tete.x, tete.y), 0.07, "acier_galva", n=14)
    p.cylindre_axe((x0 - 0.05, tete.x, tete.y), (x0 + 0.05, tete.x, tete.y), 0.17, gris, n=20)
    # vérin de relevage : corps peint, tige chromée, chapes
    a = Vector((yp + 0.3, 0.85))
    q = ligne[4]
    t = (ligne[5] - ligne[3]).normalized()
    b = q - Vector((-t.y, t.x)) * 0.19
    p.boite_c(x0, a.x - 0.05, a.y, 0.16, 0.18, 0.16, blanc, biseau=0.02)
    mid = a.lerp(b, 0.55)
    p.cylindre_axe((x0, a.x, a.y), (x0, mid.x, mid.y), 0.075, gris, n=14)
    p.cylindre_axe((x0, mid.x, mid.y), (x0, b.x, b.y), 0.04, "chrome", n=12)
    p.cylindre_axe((x0 - 0.06, b.x, b.y), (x0 + 0.06, b.x, b.y), 0.05, gris, n=10)
    # treuil hydraulique sur la tourelle (côté pont), câble sur la flèche jusqu'au réa
    zt = zc + 0.3
    p.cylindre_axe((x0 - 0.2, yp - 0.2, zt), (x0 + 0.2, yp - 0.2, zt), 0.13, gris, n=18)
    p.cylindre_axe((x0 - 0.17, yp - 0.2, zt), (x0 + 0.17, yp - 0.2, zt), 0.14, "acier_galva", n=18)
    p.cylindre_axe((x0 + 0.2, yp - 0.2, zt), (x0 + 0.36, yp - 0.2, zt), 0.09, "peinture_bleue", n=14)
    nrm = [Vector((-(ligne[min(8, i + 1)] - ligne[max(0, i - 1)]).normalized().y,
                   (ligne[min(8, i + 1)] - ligne[max(0, i - 1)]).normalized().x)) for i in range(9)]
    cable = [(x0, yp - 0.2, zt + 0.14)] + [(x0, q.x + n.x * 0.22, q.y + n.y * 0.22) for q, n in zip(ligne[1:-1], nrm[1:-1])]
    cable.append((x0, tete.x + 0.05, tete.y + 0.17))
    _cable(p, cable, r=0.009)
    # croc : au-dessus de la manille du canot à poste, ou à hauteur d'homme sans canot
    if avec_canot:
        z_fond = point_levage_secours(largeur).z - 0.03
    else:
        z_fond = 2.3
    _cable(p, [(x0, y_croc, tete.y), (x0, y_croc, z_fond + 0.68)], r=0.009)
    _croc_emerillon(p, x0, y_croc, z_fond, z_fond + 0.68)
    # groupe hydraulique et pupitre de commande (leviers face au pont)
    xg = x0 + (0.45 if x0 >= 0 else -0.45)
    p.boite_c(xg, yp - 0.05, 0.38, 0.4, 0.5, 0.76, gris, biseau=0.02)
    p.boite_c(xg, yp - 0.31, 0.9, 0.34, 0.06, 0.3, "peinture_bleue", biseau=0.01)
    for k in range(2):
        xl = xg - 0.07 + 0.14 * k
        p.cylindre_axe((xl, yp - 0.34, 0.82), (xl, yp - 0.42, 0.98), 0.012, "inox_brosse", n=6)
        p.sphere(xl, yp - 0.425, 0.99, 0.025, "peinture_rouge", segments=10, anneaux=5)
    if avec_canot:
        p.ajouter(_piece_secours(largeur, 2.4, 2.1, True, True), translation(0, yh, 0))
    return p.objet()


# ================================================================== radeaux de survie
def _sangle(p, pts, largeur, epaisseur, mat, axe=Vector((0, 1, 0))):
    """Sangle plate le long d'une polyligne 3D, sa largeur portée par « axe » (cerclages, sangles d'arrimage)."""
    P = [Vector(q) for q in pts]
    secs = []
    for i, q in enumerate(P):
        t = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]).normalized()
        n = t.cross(axe).normalized()
        a, b = axe * (largeur / 2), n * (epaisseur / 2)
        secs.append([q + a + b, q - a + b, q - a - b, q + a - b])
    p.loft(secs, mat)


def creer_conteneur_radeau(nombre=1, largeur=None, profondeur=1.7, hauteur=None, diametre=0.68):
    """Conteneurs de radeau de survie (1 à 6) couchés côte à côte sur un berceau galvanisé, axe selon Y ;
    sangles d'arrimage, largueur hydrostatique et bosse côté pont (-Y). largeur=None : 0,84 m par conteneur."""
    n = max(1, min(6, int(nombre)))
    if largeur is None:
        largeur = n * (diametre + 0.16) + 0.1
    pas = (largeur - 0.1) / n
    R = min(diametre, pas - 0.14) / 2
    Lc = min(1.45, profondeur - 0.2)
    e = Lc / 2
    z_rail = 0.14 if hauteur is None else max(0.1, hauteur - 0.012 - 2 * R - 0.1)
    za = z_rail + 0.1 + R
    p = Piece("Conteneurs de radeau", angle_lisse=ANGLE_LISSE)
    ys = (-0.3 * Lc, 0.3 * Lc)
    W = largeur
    # berceau commun : longerons en cornière, pieds, traverses, platines
    for y in ys:
        p.boite(-W / 2 + 0.02, y - 0.04, z_rail - 0.06, W / 2 - 0.02, y + 0.04, z_rail, "acier_galva")
    xs_pieds = [-W / 2 + 0.06 + k * (W - 0.12) / max(1, (n + 1) // 2) for k in range((n + 1) // 2 + 1)]
    for x in xs_pieds:
        for y in ys:
            p.boite(x - 0.03, y - 0.03, 0.01, x + 0.03, y + 0.03, z_rail - 0.06, "acier_galva")
            p.boite(x - 0.06, y - 0.06, 0.0, x + 0.06, y + 0.06, 0.012, "acier_galva")
        p.boite(x - 0.025, ys[0], z_rail - 0.1, x + 0.025, ys[1], z_rail - 0.06, "acier_galva")
    # fond bombé, cerclage de renfort, puis demi-coque jusqu'au joint central
    profil = [(0.0, -e), (R * 0.45, -e + 0.012), (R * 0.75, -e + 0.035), (R * 0.93, -e + 0.08), (R, -e + 0.15),
              (R, -e + 0.3), (R + 0.008, -e + 0.31), (R + 0.008, -e + 0.34), (R, -e + 0.35),
              (R, -0.045), (R + 0.022, -0.035)]
    profil = profil + [(r, -z) for r, z in reversed(profil)]
    for i in range(n):
        x = -W / 2 + 0.05 + pas * (i + 0.5)
        # conteneur en deux demi-coques, joint central
        _anneau_axe(p, profil, "polyester_blanc", (x, 0, za), "y", n=24)
        _tore(p, (x, 0, za), R + 0.02, 0.007, "caoutchouc_noir", axe="y", n=24, m=4)
        p.cylindre_axe((x, -e - 0.03, za), (x, -e + 0.02, za), 0.035, "plastique_gris", n=10)
        p.cylindre_axe((x + 0.12, e - 0.01, za - 0.12), (x + 0.12, e + 0.02, za - 0.12), 0.03, "plastique_gris", n=8)
        for y in ys:
            # berceau : selle cintrée et patin caoutchouc
            rs = R + 0.012
            arc = [(x + rs * math.cos(math.radians(a)), za + rs * math.sin(math.radians(a))) for a in range(305, 234, -10)]
            selle = [(x - 0.8 * R, z_rail), (x + 0.8 * R, z_rail)] + arc
            _plaque_xz(p, selle, y - 0.03, y + 0.03, "acier_galva")
            _sangle(p, [(x + (R + 0.004) * math.cos(math.radians(a)), y, za + (R + 0.004) * math.sin(math.radians(a)))
                        for a in range(300, 239, -12)], 0.09, 0.012, "caoutchouc_noir")
            # sangle d'arrimage sur le dessus, tendeur d'un côté
            rr = R + 0.008
            arc = [(x + rr * math.cos(math.radians(a)), y, za + rr * math.sin(math.radians(a))) for a in range(-25, 206, 11)]
            pts = [(x + 0.78 * R, y, z_rail + 0.01)] + arc + [(x - 0.78 * R, y, z_rail + 0.01)]
            _sangle(p, pts, 0.045, 0.006, "tissu_gris_clair")
            p.boite_c(x + 0.86 * R, y, z_rail + 0.12, 0.03, 0.05, 0.12, "inox_brosse")
        # largueur hydrostatique sur la traverse côté pont, bosse vers le conteneur
        yh = -e - 0.05
        p.boite(x - 0.04, yh - 0.03, z_rail - 0.06, x + 0.04, ys[0], z_rail - 0.02, "acier_galva")
        p.cylindre_axe((x, yh - 0.02, z_rail + 0.02), (x, yh + 0.02, z_rail + 0.02), 0.055, "plastique_blanc", n=14)
        p.cylindre_axe((x, yh - 0.025, z_rail + 0.02), (x, yh - 0.02, z_rail + 0.02), 0.04, "peinture_bleue", n=14)
        p.boite(x - 0.012, yh - 0.01, z_rail - 0.06, x + 0.012, yh + 0.01, z_rail - 0.03, "inox_brosse")
        _tuyau(p, [(x, -e - 0.03, za), (x + 0.04, -e - 0.06, za - 0.15), (x + 0.05, yh, z_rail + 0.1),
                (x + 0.02, yh, z_rail + 0.06)], 0.007, "tissu_beige", n=5)
    return p.objet()


# ================================================================== système d'évacuation marine
def creer_mes(largeur=3.0, profondeur=2.6, hauteur=2.7):
    """Système d'évacuation marine (toboggan et radeaux) : coffre en acier blanc à toit orange sur rails, porte de
    largage orange côté mer (+Y), armoire de déclenchement et consignes côté pont (-Y)."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("MES", angle_lisse=ANGLE_LISSE)
    xr = W / 2 - 0.35
    for c in (-1, 1):
        x = c * xr
        # rail : semelle, âme, champignon ; butées caoutchouc et boulons
        p.boite(x - 0.1, -P / 2, 0.0, x + 0.1, P / 2, 0.02, "metal_peint_gris")
        p.boite(x - 0.015, -P / 2, 0.02, x + 0.015, P / 2, 0.14, "metal_peint_gris")
        p.boite(x - 0.04, -P / 2, 0.14, x + 0.04, P / 2, 0.18, "metal_peint_gris", biseau=0.008)
        for y in (-P / 2 + 0.06, P / 2 - 0.06):
            p.boite_c(x, y, 0.26, 0.14, 0.12, 0.16, "caoutchouc_noir", biseau=0.02)
            p.boite_c(x, y, 0.1, 0.2, 0.12, 0.2, "metal_peint_gris")
        for k in range(int(P / 0.5)):
            y = -P / 2 + 0.25 + k * 0.5
            for dx in (-0.07, 0.07):
                p.cylindre(x + dx, y, 0.02, 0.04, 0.014, "acier_galva", n=6)
        # patin à galets
        p.boite(x - 0.09, -P / 2 + 0.2, 0.3, x + 0.09, P / 2 - 0.14, 0.38, "metal_peint_gris", biseau=0.01)
        for k in range(4):
            y = -P / 2 + 0.35 + k * (P - 0.6) / 3
            p.cylindre_axe((x - 0.05, y, 0.24), (x + 0.05, y, 0.24), 0.06, "metal_noir", n=14)
            p.boite_c(x - 0.075, y, 0.27, 0.03, 0.16, 0.1, "metal_peint_gris")
            p.boite_c(x + 0.075, y, 0.27, 0.03, 0.16, 0.1, "metal_peint_gris")
    # coffre
    y0, y1 = -P / 2 + 0.3, P / 2 - 0.12
    p.boite(-W / 2 + 0.05, y0, 0.38, W / 2 - 0.05, y1, H - 0.2, "metal_peint_blanc", biseau=0.04)
    p.boite(-W / 2 + 0.03, y0 - 0.02, H - 0.23, W / 2 - 0.03, y1 + 0.01, H, "polyester_orange", biseau=0.05, segments=3)
    for c in (-1, 1):  # raidisseurs verticaux des flancs
        for k in range(int((y1 - y0 - 0.2) / 0.42) + 1):
            y = y0 + 0.15 + k * 0.42
            p.boite_c(c * (W / 2 - 0.035), y, (0.42 + H - 0.24) / 2, 0.04, 0.07, H - 0.68, "metal_peint_blanc",
                      biseau=0.01)
    for y in (y0 + 0.1, y1 - 0.1):  # oreilles de levage
        for c in (-1, 1):
            _tore(p, (c * (W / 2 - 0.2), y, H - 0.08), 0.05, 0.014, "acier_galva", axe="x", n=10, m=6, arc=(0, 180))
    # porte de largage côté mer : panneau orange, charnières basses, crabots
    p.boite(-W / 2 + 0.18, y1 - 0.01, 0.5, W / 2 - 0.18, y1 + 0.05, H - 0.34, "polyester_orange", biseau=0.025)
    p.boite(-W / 2 + 0.3, y1 + 0.04, H - 0.75, W / 2 - 0.3, y1 + 0.06, H - 0.67, "marquage_blanc")
    for x in (-W / 3, 0.0, W / 3):
        p.cylindre_axe((x - 0.12, y1 + 0.06, 0.5), (x + 0.12, y1 + 0.06, 0.5), 0.025, "acier_galva", n=10)
        p.boite_c(x, y1 + 0.065, H - 0.36, 0.1, 0.05, 0.08, "acier_galva", biseau=0.01)
    # côté pont : armoire de déclenchement rouge à hublot, poignée jaune, plaque de consignes
    xa = W / 4
    p.boite(xa - 0.25, y0 - 0.12, 0.95, xa + 0.25, y0 + 0.01, 1.7, "peinture_rouge", biseau=0.02)
    p.boite(xa - 0.18, y0 - 0.13, 1.3, xa + 0.18, y0 - 0.11, 1.6, "verre_fume")
    p.boite_c(xa, y0 - 0.15, 1.12, 0.22, 0.05, 0.05, "peinture_jaune", biseau=0.015)
    p.boite_c(xa, y0 - 0.13, 1.12, 0.04, 0.03, 0.1, "inox_brosse")
    p.boite(-W / 4 - 0.33, y0 - 0.012, 1.05, -W / 4 + 0.33, y0 + 0.01, 1.55, "peinture_verte")
    p.boite(-W / 4 - 0.29, y0 - 0.016, 1.09, -W / 4 + 0.29, y0 - 0.008, 1.51, "plastique_blanc")
    for k in range(5):
        z = 1.42 - k * 0.07
        p.boite(-W / 4 - 0.24, y0 - 0.019, z, -W / 4 + 0.24 - 0.12 * (k % 2), y0 - 0.014, z + 0.025, "plastique_gris")
    return p.objet()


# ================================================================== bouée couronne
def creer_bouee_couronne(largeur=0.8, profondeur=0.3, hauteur=1.45, support="pied", feu=True):
    """Bouée couronne SOLAS (Ø 0,75 / 0,44 m, bandes rétroréfléchissantes, ligne de saisie) accrochée à un poteau
    inox sur platine (support="pied") ou à une console murale (support="mural", mur côté +Y) ; feu à retournement."""
    D = min(0.75, largeur - 0.04)
    a = 0.155 * D / 0.75 / 2                # demi-épaisseur du boudin
    R = D / 2 - a
    yb = -profondeur / 2 + a + 0.05         # plan de la bouée (les crocs passent devant)
    zc = hauteur - 0.06 - D / 2
    p = Piece("Bouée couronne", angle_lisse=ANGLE_LISSE)
    # anneau orange et quatre bandes rétroréfléchissantes
    bandes = [45 + 90 * k for k in range(4)]
    bornes = []
    for b in bandes:
        bornes += [b - 7, b + 7]
    bornes = bornes[1:] + [bornes[0] + 360]
    for k in range(0, 8, 2):
        a0, a1 = bornes[k], bornes[k + 1]
        _tore(p, (0, yb, zc), R, a, "pneumatique_orange", axe="y", n=8, m=12, arc=(a0, a1))
    for b in bandes:
        _tore(p, (0, yb, zc), R, a + 0.0015, "marquage_blanc", axe="y", n=3, m=12, arc=(b - 7.5, b + 7.5))
    # ligne de saisie en festons, fixée en quatre points
    corde = []
    for k in range(73):
        ang = math.radians(5 * k)
        r = R + a + 0.006 + 0.02 * math.sin(2 * ang) ** 2
        corde.append((r * math.cos(ang), yb, zc + r * math.sin(ang)))
    _tuyau(p, corde, 0.006, "tissu_gris_clair", n=6, ferme=True)
    for k in range(4):
        ang = math.radians(90 * k)
        _tore(p, (R * math.cos(ang), yb, zc + R * math.sin(ang)), a + 0.006, 0.008, "tissu_gris_clair",
              axe="z" if k % 2 == 0 else "x", n=12, m=5)
    # support : deux crochets passés dans l'anneau
    yp = profondeur / 2 - 0.055
    z_crochet = zc + R - a - 0.012
    for x in (-0.07, 0.07):
        _tuyau(p, [(x, yp, z_crochet), (x, yb - a - 0.02, z_crochet), (x, yb - a - 0.03, z_crochet + 0.05)], 0.011,
               "inox_brosse", n=8)
    if support == "mural":
        p.boite(-0.11, yp, z_crochet - 0.12, 0.11, profondeur / 2, z_crochet + 0.1, "inox_brosse", biseau=0.008)
        x_feu, y_feu = 0.0, yp - 0.03
        z_feu = z_crochet - 0.45
        if feu:
            p.boite(-0.06, yp, z_feu - 0.05, 0.06, profondeur / 2, z_feu + 0.14, "inox_brosse")
    else:
        p.boite(-0.14, yp - 0.12, 0.0, 0.14, profondeur / 2, 0.012, "inox_brosse", biseau=0.004)
        for dx in (-0.1, 0.1):
            p.cylindre(dx, yp - 0.04, 0.012, 0.025, 0.012, "inox_brosse", n=6)
        p.revolution([(0.05, 0.012), (0.03, 0.05), (0.025, 0.06), (0.025, hauteur - 0.02), (0.028, hauteur - 0.01),
                      (0.0, hauteur)], "inox_brosse", cx=0.0, cy=yp, n=14)
        p.cylindre_axe((-0.09, yp, z_crochet), (0.09, yp, z_crochet), 0.014, "inox_brosse", n=8)
        x_feu, y_feu, z_feu = 0.16, yp, 0.3
        _tuyau(p, [(0.0, yp, z_feu + 0.12), (x_feu - 0.03, yp, z_feu + 0.12)], 0.01, "inox_brosse", n=6)
    if feu:
        # feu à retournement rangé tête en bas dans son étrier, relié à la bouée par une aiguillette
        p.cylindre(x_feu, y_feu - 0.06, z_feu - 0.04, z_feu + 0.2, 0.042, "peinture_jaune", n=14, biseau=0.01)
        p.sphere(x_feu, y_feu - 0.06, z_feu - 0.04, 0.035, "verre", segments=12, anneaux=6)
        _tore(p, (x_feu, y_feu - 0.06, z_feu + 0.12), 0.048, 0.008, "inox_brosse", axe="z", n=14, m=5)
        bas = Vector((0.0, yb, zc - R - a - 0.01))
        _tuyau(p, [(x_feu, y_feu - 0.06, z_feu + 0.2), (x_feu - 0.05, y_feu - 0.08, z_feu + 0.26),
                (bas.x + 0.08, bas.y - 0.02, bas.z - 0.08), tuple(bas)], 0.004, "tissu_orange", n=4)
    return p.objet()


# ================================================================== coffre à gilets de sauvetage
def _gilet_symbole(p, xc, y, zc, taille):
    """Pictogramme OMI « gilet de sauvetage » : gilet blanc sur fond vert."""
    p.boite(xc - taille / 2, y - 0.004, zc - taille / 2, xc + taille / 2, y, zc + taille / 2, "peinture_verte")
    s = taille * 0.82
    gilet = [(-0.36, -0.42), (0.36, -0.42), (0.38, 0.02), (0.28, 0.14), (0.28, 0.42), (0.14, 0.42), (0.0, 0.08),
             (-0.14, 0.42), (-0.28, 0.42), (-0.28, 0.14), (-0.38, 0.02)]
    _plaque_xz(p, [(xc + u * s, zc + v * s) for u, v in gilet], y - 0.007, y - 0.003, "marquage_blanc")
    # ouverture du gilet et sangle de taille
    p.boite(xc - 0.012 * s, y - 0.009, zc - 0.42 * s, xc + 0.012 * s, y - 0.006, zc + 0.08 * s, "peinture_verte")
    p.boite(xc - 0.36 * s, y - 0.009, zc - 0.2 * s, xc + 0.36 * s, y - 0.006, zc - 0.16 * s, "peinture_verte")


def creer_coffre_gilets(largeur=1.2, profondeur=0.62, hauteur=0.75, corps="polyester_blanc",
                        couvercle="polyester_orange"):
    """Coffre de pont en polyester pour gilets de sauvetage : socle, corps nervuré, couvercle bombé sur charnière
    piano, moraillons, poignées latérales, ouïes d'aération, pictogramme OMI ; face avant vers -Y."""
    W, P, H = largeur, profondeur, hauteur
    p = Piece("Coffre à gilets", angle_lisse=ANGLE_LISSE)
    xb = W / 2 - 0.065                      # demi-largeur du corps (les poignées latérales débordent)
    yf = -P / 2 + 0.035                     # face avant du corps
    p.boite(-xb + 0.03, yf + 0.03, 0.0, xb - 0.03, P / 2 - 0.05, 0.06, "plastique_gris", biseau=0.01)
    p.boite(-xb, yf, 0.06, xb, P / 2 - 0.02, H - 0.1, corps, biseau=0.03)
    for z in (0.2, H - 0.26):  # nervures moulées
        p.boite(-xb + 0.05, yf - 0.012, z, xb - 0.05, P / 2 - 0.03, z + 0.035, corps, biseau=0.01)
    p.boite(-xb - 0.015, yf - 0.023, H - 0.105, xb + 0.015, P / 2 - 0.005, H - 0.035, couvercle, biseau=0.03,
            segments=3)
    p.boite(-xb + 0.025, yf + 0.015, H - 0.06, xb - 0.025, P / 2 - 0.045, H, couvercle, biseau=0.03, segments=3)
    p.cylindre_axe((-xb + 0.03, P / 2 - 0.012, H - 0.1), (xb - 0.03, P / 2 - 0.012, H - 0.1), 0.011,
                   "inox_brosse", n=8)
    n = max(2, round(W / 0.6))
    for k in range(n):
        x = -xb + 2 * xb * (k + 0.5) / n
        p.boite_c(x, yf - 0.009, H - 0.15, 0.07, 0.02, 0.07, "inox_brosse", biseau=0.005)
        p.boite_c(x, yf - 0.026, H - 0.1, 0.05, 0.016, 0.08, "inox_brosse", biseau=0.005)
        _tore(p, (x, yf - 0.021, H - 0.17), 0.018, 0.004, "inox_brosse", axe="y", n=10, m=4)
    for c in (-1, 1):
        xf = c * xb
        _tuyau(p, [(xf, -0.12, H * 0.62), (xf + c * 0.05, -0.1, H * 0.62), (xf + c * 0.05, 0.1, H * 0.62),
                (xf, 0.12, H * 0.62)], 0.012, "inox_brosse", n=8)
        for k in range(4):  # ouïes d'aération
            p.boite_c(xf + c * 0.003, 0.0, H * 0.32 + k * 0.03, 0.006, 0.18, 0.012, "plastique_noir")
    taille = min(0.22, H - 0.53)
    _gilet_symbole(p, 0.0, yf, (0.235 + H - 0.26) / 2, taille)
    return p.objet()


# ================================================================== catalogue
CATALOGUE = {
    "canot_sauvetage": creer_canot_sauvetage,
    "canot_secours": creer_canot_secours,
    "bossoir": creer_bossoir,
    "bossoir_pivotant": creer_bossoir_pivotant,
    "conteneur_radeau": creer_conteneur_radeau,
    "mes": creer_mes,
    "bouee_couronne": creer_bouee_couronne,
    "coffre_gilets": creer_coffre_gilets,
}

VARIANTES = [
    ("canot_sauvetage", {}),
    ("canot_secours", {}),
    ("canot_secours", {"elingues": True, "berceau": False}),
    ("bossoir", {}),
    ("bossoir", {"avec_canot": True}),
    ("bossoir_pivotant", {}),
    ("bossoir_pivotant", {"avec_canot": True, "largeur": 6.0}),
    ("conteneur_radeau", {}),
    ("conteneur_radeau", {"nombre": 4}),
    ("mes", {}),
    ("bouee_couronne", {}),
    ("bouee_couronne", {"support": "mural", "feu": False}),
    ("coffre_gilets", {}),
    ("coffre_gilets", {"largeur": 1.8, "corps": "polyester_orange", "couvercle": "polyester_blanc"}),
]
