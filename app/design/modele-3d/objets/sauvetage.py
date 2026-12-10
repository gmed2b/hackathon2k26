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


def _tore(p, centre, R, r, mat, axe="y", n=24, m=8, arc=None, transfo=None):
    """Anneau (tore) de rayon moyen R et de section r, d'axe X, Y ou Z ; arc=(a0, a1) en degrés pour un arc ;
    transfo = matrice appliquée ensuite (anneau incliné)."""
    c = Vector(centre)
    if arc is None:
        angles = [2 * math.pi * k / n for k in range(n)]
    else:
        a0, a1 = math.radians(arc[0]), math.radians(arc[1])
        angles = [a0 + (a1 - a0) * k / n for k in range(n + 1)]
    pts = []
    for a in angles:
        u, v = R * math.cos(a), R * math.sin(a)
        if axe == "x":
            pts.append(c + Vector((0, u, v)))
        elif axe == "y":
            pts.append(c + Vector((u, 0, v)))
        else:
            pts.append(c + Vector((u, v, 0)))
    if transfo is not None:
        pts = [transfo @ q for q in pts]
    p.tube(pts, r, mat, n=m, ferme=arc is None)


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
    p.tube(points, r, mat, n=6)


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
    p.tube(boucle, r, "caoutchouc_noir", n=10, ferme=True)
    if ligne_de_vie:
        xs = [g.x_tr + 0.7 + k * 0.78 for k in range(int((g.x_be - 1.1 - g.x_tr - 0.7) / 0.78) + 1)]
        for cote in (1, -1):
            pts = [(x, cote * (g.B(x) + 0.03), g.Hs(x) - 0.11) for x in xs]
            for x, y, z in pts:  # pattes d'attache
                p.boite_c(x, y - cote * 0.012, z + 0.03, 0.05, 0.02, 0.07, "caoutchouc_noir")
            p.tube(_guirlande(pts, 0.16), 0.011, "tissu_gris_clair", n=6)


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
    t = g.t_hauteur(x, 0.54, cote)
    c = _rect_arrondi(0.84, 0.96, 0.2, 4)
    g.plaque_toit(p, x, t, c, -0.03, 0.014, "caoutchouc_noir")
    place = g.plaque_toit(p, x, t, [(u * 0.93, v * 0.94) for u, v in c], -0.01, 0.036, mat_toit, anneaux=2,
                          retrait=0.012)
    hub = _cercle(0.1, 14, 0.0, 0.2)
    g.plaque_toit(p, x, t, hub, 0.02, 0.046, "caoutchouc_noir")
    g.plaque_toit(p, x, t, [(u * 0.8, (v - 0.2) * 0.8 + 0.2) for u, v in hub], 0.03, 0.05, "vitrage_exterieur")
    av = 0.43 * (1 if cote > 0 else 1)
    for dv in (-0.3, 0.3):  # charnières côté avant
        p.cylindre_axe(place(av, dv - 0.08, 0.05), place(av, dv + 0.08, 0.05), 0.022, "inox_brosse", n=10)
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
    p.tube(pts, 0.03, "acier_galva", n=10)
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
    # échappement du moteur sur l'arrière du dôme
    p.tube([(x0 - ax * 0.8, 0.25, zb + 0.1), (x0 - ax - 0.1, 0.25, zb + 0.18), (x0 - ax - 0.12, 0.25, zg1)],
           0.04, "inox_brosse", n=10)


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
        p.tube(tops, 0.016, "inox_brosse", n=8)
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
    z = g.crete - 0.05 * ((g.x_croc[1] - g.x_m) / (g.L / 2)) ** 2 + 0.06 + 0.275
    return {"x_crocs": g.x_croc, "z_accroche": z}


def creer_canot_sauvetage(largeur=10.4, profondeur=3.6, hauteur=3.1, ligne_de_vie=True,
                          coque="polyester_orange", toit="polyester_blanc"):
    """Canot de sauvetage totalement fermé (SOLAS) : largeur = longueur hors tout, profondeur = bau hors liston."""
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
    return p.objet()


# ================================================================== canot de secours semi-rigide
Z_QUILLE_SECOURS = 0.30   # dessous de quille au-dessus du sol (le canot repose sur son berceau)


class _Secours:
    """Formes d'un semi-rigide : boudin (ligne d'axe en plan), coque en V, pont ; étrave vers +X."""

    def __init__(self, L=6.0, P=2.4):
        self.L, self.P = L, P
        self.rt = min(0.25, 0.105 * P)        # rayon du boudin (Ø 0,50 m)
        self.yt = P / 2 - self.rt             # demi-écartement de l'axe des boudins
        self.x_t0 = -L / 2 + 0.36             # fin des boudins (cônes au-delà)
        self.x_tip = L / 2 - self.rt          # nez du boudin
        self.x_b0 = L / 2 - 0.40 * L          # début de l'ogive d'étrave
        self.x_h0 = -L / 2 + 0.42             # tableau arrière de la coque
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
    p.tube(ligne, g.rt, mat_boudin, n=18)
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
    p.tube(ext, 0.034, mat_liston, n=8)
    p.tube(bas, 0.022, mat_liston, n=6)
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
            q = Vector((x, y, g.z_boudin(x))) + nrm * (g.rt * 0.93) + Vector((0, 0, g.rt * 0.36))
            att.append((q, nrm))
            p.boite_c(q.x, q.y, q.z, 0.07, 0.07, 0.05, mat_liston, rz=math.degrees(math.atan2(nrm.y, nrm.x)))
        corde = []
        for (a, na), (b, nb) in zip(att, att[1:]):
            for k in range(5):
                t = k / 5
                f = 4 * t * (1 - t)
                corde.append(a.lerp(b, t) + na.lerp(nb, t) * (0.05 * f) - Vector((0, 0, 0.11 * f)))
        corde.append(att[-1][0])
        p.tube(corde, 0.009, "tissu_gris_clair", n=6)


def _console_secours(p, g, hauteur):
    zd = g.z_pont(0.0)
    xc = 0.05 * g.L
    profil = [(xc + 0.3, zd), (xc + 0.27, zd + 0.62), (xc + 0.16, zd + 0.70), (xc - 0.2, zd + 0.5),
              (xc - 0.27, zd + 0.42), (xc - 0.29, zd)]
    _plaque_xz(p, profil, -0.36, 0.36, "polyester_blanc", biseau=0.03)
    # pare-brise fumé et main courante inox
    p.extrusion_profil([(0.0, 0.0), (0.012, 0.0), (-0.1, 0.36), (-0.112, 0.36)], -0.38, 0.38, "verre_fume",
                       transfo=translation(0, 0, 0))
    pb = [(xc + 0.25, -0.38, zd + 0.62), (xc + 0.25, 0.38, zd + 0.62), (xc + 0.13, 0.38, zd + 0.97),
          (xc + 0.125, -0.38, zd + 0.97)]
    p.loft([[Vector(q) + Vector((dx, 0, 0)) for q in pb] for dx in (0.0, 0.012)], "verre_fume")
    rail = [(xc - 0.25, -0.42, zd + 0.35), (xc - 0.05, -0.42, zd + 0.9), (xc + 0.1, -0.42, zd + 1.02),
            (xc + 0.1, 0.42, zd + 1.02), (xc - 0.05, 0.42, zd + 0.9), (xc - 0.25, 0.42, zd + 0.35)]
    p.tube(rail, 0.016, "inox_brosse", n=8)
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
    p.cylindre(xc - 0.22, 0, zd + 0.42, zt - 0.08, 0.025, "inox_brosse", n=10)
    p.cylindre(xc - 0.22, 0, zt - 0.08, zt - 0.02, 0.04, "verre", n=12)
    p.cylindre(xc - 0.22, 0, zt - 0.02, zt, 0.045, "plastique_noir", n=12)
    # siège jockey pour deux, poignée de maintien
    xs = xc - 0.85
    p.boite(xs - 0.32, -0.24, zd, xs + 0.32, 0.24, zd + 0.68, "polyester_blanc", biseau=0.04)
    p.boite(xs - 0.36, -0.27, zd + 0.68, xs + 0.36, 0.27, zd + 0.8, "cuir_noir", biseau=0.05, segments=3)
    p.tube([(xs + 0.3, -0.2, zd + 0.8), (xs + 0.36, -0.2, zd + 0.95), (xs + 0.36, 0.2, zd + 0.95),
            (xs + 0.3, 0.2, zd + 0.8)], 0.015, "inox_brosse", n=8)
    return xc


def _hors_bord(p, g):
    """Moteur hors-bord en position de marche sur le tableau arrière."""
    xt, zt = g.x_h0, g.z_pont(g.x_h0)
    p.boite(xt - 0.16, -0.1, zt - 0.28, xt + 0.03, 0.1, zt + 0.05, "metal_noir", biseau=0.015)
    p.boite(xt - 0.66, -0.21, zt - 0.04, xt - 0.1, 0.21, zt + 0.2, "plastique_gris", biseau=0.05)
    p.boite(xt - 0.7, -0.24, zt + 0.17, xt - 0.08, 0.24, zt + 0.62, "plastique_noir", biseau=0.11, segments=3)
    p.boite(xt - 0.7, -0.03, zt + 0.32, xt - 0.66, 0.03, zt + 0.4, "plastique_gris")
    foil = [(xt - 0.2, 0.0), (xt - 0.26, 0.06), (xt - 0.4, 0.07), (xt - 0.48, 0.03), (xt - 0.5, 0.0),
            (xt - 0.48, -0.03), (xt - 0.4, -0.07), (xt - 0.26, -0.06)]
    zp = g.zq - 0.08                       # axe d'hélice
    p.prisme(foil, zp, zt - 0.03, "plastique_gris", biseau=0.01)
    p.boite(xt - 0.6, -0.13, g.zq + 0.02, xt - 0.17, 0.13, g.zq + 0.04, "plastique_gris", biseau=0.008)
    p.cylindre_axe((xt - 0.6, 0, zp), (xt - 0.16, 0, zp), 0.058, "plastique_gris", n=14, r1=0.035)
    p.prisme([(xt - 0.44, 0.0), (xt - 0.3, 0.012), (xt - 0.24, 0.0), (xt - 0.3, -0.012)], 0.02, zp, "plastique_gris")
    pale = [(0.0, 0.03), (0.05, 0.06), (0.06, 0.12), (0.03, 0.165), (-0.02, 0.16), (-0.045, 0.1), (-0.03, 0.05)]
    for k in range(3):
        m = rot_x(120 * k + 30, (0, 0, zp)) @ translation(xt - 0.64, 0, zp) @ rot_z(30) @ translation(-0.006, 0, 0)
        p.extrusion_profil(pale, 0.0, 0.012, "inox_brosse", transfo=m)
    p.cylindre_axe((xt - 0.6, 0, zp), (xt - 0.68, 0, zp), 0.035, "inox_brosse", n=10, r1=0.02)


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
    _tore(p, (g.x_tip + g.rt - 0.02, 0, g.z_t1 - 0.12), 0.04, 0.01, "inox_brosse", axe="y", n=12, m=6)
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
            p.tube([pied, anneau + (pied - anneau).normalized() * 0.08], 0.008, "acier_galva", n=6)
        _tore(p, anneau + Vector((0, 0, 0.05)), 0.07, 0.016, "acier_galva", axe="y", n=14, m=6)
    return p.objet()


def point_levage_secours(largeur=6.0, profondeur=2.4):
    """Position (x, y, z) de la manille de levage du canot de secours (elingues=True) dans son repère."""
    g = _Secours(largeur, profondeur)
    return Vector((0.05 * g.L - 0.35, 0, g.z_pont(0.0) + 2.05 + 0.12))


# ================================================================== catalogue
CATALOGUE = {
    "canot_sauvetage": creer_canot_sauvetage,
    "canot_secours": creer_canot_secours,
}

VARIANTES = [
    ("canot_sauvetage", {}),
    ("canot_secours", {}),
    ("canot_secours", {"elingues": True, "berceau": False}),
]
