"""Cabines passagers et équipage du Mega Serena : couchages, rangements, salle d'eau préfabriquée, fenêtre,
et aménagement complet d'une cabine type.

Objets (fonctions creer_<nom>, paramètres en mots-clés, mètres) :
- lit_simple : couchette basse 0,80 x 1,95 sur coffre à tiroirs, tête de lit capitonnée, liseuse ;
- lit_double : lit 1,40 x 2,00 des cabines « luxe », tête de lit à côtes capitonnées, deux liseuses ;
- lit_superpose : deux couchettes sur cadre bois, garde-corps haut, échelle en aluminium ;
- couchette_rabattable : couchette haute murale (type Pullman), relevée contre la cloison ou ouverte ;
- armoire : penderie 1 ou 2 portes, grille de ventilation ; étagère à gilets de sauvetage et tringle visibles
  quand on l'ouvre ;
- bureau_cabine : tablette murale, caisson à tiroir, miroir éclairé, tabouret (télévision en option) ;
- table_chevet : chevet à tiroir et niche ouverte ;
- salle_eau : module sanitaire préfabriqué complet (cloisons, porte, WC suspendu, lavabo, miroir, douche vitrée) ;
- hublot_cabine : fenêtre de cabine vue de l'intérieur (habillage, vitrage, tablette, rideaux) ;
- cabine_type : aménagement complet d'une cabine pour une empreinte donnée, SANS ses cloisons (elles viennent
  du plan).

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face avant vers -Y, mètres.
Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le constructeur passe des paramètres,
il ne met jamais à l'échelle.
- lit_simple, lit_double : la longueur du lit suit Y, tête contre la cloison en +Y, pied vers -Y.
- lit_superpose, couchette_rabattable : la longueur suit X, côté cloison en +Y, accès (échelle) en -Y.
- hublot_cabine, couchette_rabattable : objets muraux, la cloison est le plan Y = +profondeur/2 ; leur Z garde
  l'origine au sol (le bas de l'objet est donc au-dessus de Z = 0).
- cabine_type : largeur x profondeur = surface intérieure entre les cloisons du plan.

Cotes de référence : couchage 0,45 m (dessus du matelas), matelas 0,78 x 1,90 m, couchette haute 0,68 m de large
à 1,40 m, échelon tous les 0,28 m, tablette 0,75 m, assise de tabouret 0,45 m, penderie 0,58 m de profondeur et
2,00 m de haut, porte de cabine 0,80 m de passage, porte de salle d'eau 0,60 m, cuvette suspendue à 0,40 m,
lavabo à 0,86 m, receveur de douche 0,70 à 0,90 m, fenêtre de cabine 0,95 x 0,75 m centrée à 1,15 m (comme
dans construire_navire.py).
Budgets : lits et couchettes 1 500 triangles au plus, mobilier 4 000, cabine complète environ 10 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_z, translation

ANGLE_LISSE = 50.0   # les congés biseautés restent lissés, les angles vifs non
JEU = 0.01           # jeu entre le mobilier et les cloisons de la cabine

LONGUEUR_LIT = 1.95      # lit simple, tête de lit comprise
LARGEUR_LIT = 0.80
LONGUEUR_COUCHETTE = 1.90
LARGEUR_COUCHETTE = 0.68
PASSAGE_PORTE = 0.80     # largeur à garder libre devant la porte de la cabine


def _piece(nom):
    return Piece(nom, angle_lisse=ANGLE_LISSE)


def _poser(dest, piece, x=0.0, y=0.0, rz=0.0, z=0.0):
    """Ajoute une sous-pièce construite autour de l'origine, tournée de rz degrés puis placée en (x, y, z)."""
    dest.ajouter(piece, translation(x, y, z) @ rot_z(rz))


# ------------------------------------------------------------------ géométrie
def _rect_arrondi(cx, cy, lx, ly, r, seg=3):
    """Rectangle aux coins arrondis, sens trigonométrique, toujours 4 x (seg + 1) points."""
    r = max(0.002, min(r, 0.5 * min(lx, ly) - 0.001))
    pts = []
    for sx, sy, a0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        ccx, ccy = cx + sx * (lx / 2 - r), cy + sy * (ly / 2 - r)
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a)))
    return pts


def _cercle(cx, cy, r, n=24):
    return [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def _face(p, pts, normale, mat):
    """Face plane dont on impose le sens de la normale (méthode de Newell) : les faces isolées ne sont pas
    réorientées par la suite, et three.js n'affiche que le recto."""
    P = [Vector(q) for q in pts]
    n = Vector((0.0, 0.0, 0.0))
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    if n.dot(Vector(normale)) < 0:
        P.reverse()
    p.quad([tuple(v) for v in P], mat, lisse=True)


def _cadre_xz(p, ext, inte, y0, y1, mat):
    """Cadre (anneau plein) dans un plan vertical XZ : contours extérieur et intérieur [(x, z), ...] de même
    nombre de points ; face avant en y0, face arrière en y1 (y0 < y1)."""
    n = len(ext)
    cx = sum(q[0] for q in ext) / n
    cz = sum(q[1] for q in ext) / n
    for i in range(n):
        j = (i + 1) % n
        (ax, az), (bx, bz) = ext[i], ext[j]
        (ix, iz), (kx, kz) = inte[i], inte[j]
        _face(p, [(ax, y0, az), (bx, y0, bz), (kx, y0, kz), (ix, y0, iz)], (0, -1, 0), mat)
        _face(p, [(ax, y1, az), (bx, y1, bz), (kx, y1, kz), (ix, y1, iz)], (0, 1, 0), mat)
        _face(p, [(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], ((ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz), mat)
        _face(p, [(ix, y0, iz), (kx, y0, kz), (kx, y1, kz), (ix, y1, iz)], (cx - (ix + kx) / 2, 0, cz - (iz + kz) / 2), mat)


def _plaque_xz(p, contour, y0, y1, mat, biseau=0.0, segments=2):
    """Contour [(x, z), ...] extrudé selon Y de y0 à y1 (vitrages, panneaux découpés)."""
    p.prisme(contour, -y1, -y0, mat, biseau=biseau, segments=segments, transfo=rot_x(90))


def _section_rideau(x0, x1, y_dos, amplitude, nb_plis, epaisseur, n=4):
    """Section horizontale (x, y) d'un pan de rideau plissé entre x0 et x1, plaqué vers y_dos (côté cloison)."""
    x0, x1 = min(x0, x1), max(x0, x1)
    N = nb_plis * n
    milieu = []
    for k in range(N + 1):
        t = k / N
        onde = 0.5 * (1 - math.cos(2 * math.pi * nb_plis * t))
        milieu.append((x0 + (x1 - x0) * t, y_dos - epaisseur / 2 - amplitude * onde))
    avant = [(x, y - epaisseur / 2) for x, y in milieu]
    arriere = [(x, y + epaisseur / 2) for x, y in reversed(milieu)]
    return avant + arriere


# ------------------------------------------------------------------ literie
def _oreiller(p, cx, cy, z0, lx, ly, hz, mat, rz=0.0, n=7, m=10):
    """Oreiller : sections en lentille le long de X, pincées aux deux bouts, posé à z0, tourné de rz."""
    sections = []
    for k in range(n):
        u = 2 * k / (n - 1) - 1
        f = max(0.2, (1 - abs(u) ** 3) ** 0.5)
        a = ly / 2 * (0.78 + 0.22 * f)
        b = hz / 2 * f
        sec = []
        for i in range(m):
            t = 2 * math.pi * i / m
            c, s = math.cos(t), math.sin(t)
            sec.append((cx + u * lx / 2, cy + a * math.copysign(abs(c) ** 0.55, c), z0 + b + b * math.copysign(abs(s) ** 0.8, s)))
        sections.append(sec)
    p.loft(sections, mat, transfo=rot_z(rz, (cx, cy, 0)) if rz else None)


def _literie(p, u0, u1, v0, v1, z_som, z_mat, axe, couverture, places=1, oreillers=True, rabat=0.52, leger=False):
    """Matelas, couverture avec rabat de drap et oreillers d'un couchage allant du pied (u0) à la tête (u1)
    selon l'axe 'Y' ou 'X' ; v0..v1 = largeur hors tout de la couverture. leger : moins de segments de biseau."""
    def bt(ua, ub, va, vb, za, zb, mat, biseau, seg):
        if axe == "Y":
            p.boite(va, ua, za, vb, ub, zb, mat, biseau=biseau, segments=seg)
        else:
            p.boite(ua, va, za, ub, vb, zb, mat, biseau=biseau, segments=seg)

    ep = z_mat - z_som
    bt(u0 + 0.012, u1, v0 + 0.012, v1 - 0.012, z_som, z_mat, "literie_blanche", min(0.045, 0.4 * ep), 2 if leger else 3)
    ur = u1 - rabat
    bas = z_mat - min(0.11, ep - 0.01)        # la couverture retombe sur les flancs du matelas
    bt(u0, ur, v0 + 0.004, v1 - 0.004, bas, z_mat + 0.025, couverture, 0.03, 2)
    bt(ur - 0.15, ur + 0.02, v0, v1, bas + 0.01, z_mat + 0.034, "literie_blanche", 0.025, 1 if leger else 2)  # drap rabattu
    if oreillers:
        lv = (v1 - v0) / places
        for k in range(places):
            vc, uc = v0 + lv * (k + 0.5), u1 - 0.03 - 0.19
            lo = min(0.62, lv - 0.12)
            if axe == "Y":
                _oreiller(p, vc, uc, z_mat - 0.005, lo, 0.38, 0.12, "literie_blanche", n=6 if leger else 7)
            else:
                _oreiller(p, uc, vc, z_mat - 0.005, lo, 0.38, 0.12, "literie_blanche", rz=90, n=6 if leger else 7)


def _liseuse(p, x, y_mur, z):
    """Liseuse murale : platine, bras court, tête conique inclinée vers l'oreiller, diffuseur allumé."""
    p.cylindre_axe((x, y_mur, z), (x, y_mur - 0.012, z), 0.028, "chrome", n=12)
    p.cylindre_axe((x, y_mur - 0.012, z), (x, y_mur - 0.07, z + 0.03), 0.007, "chrome", n=8)
    a, b = Vector((x, y_mur - 0.068, z + 0.05)), Vector((x, y_mur - 0.11, z + 0.005))
    p.cylindre_axe(a, b, 0.016, "chrome", n=12, r1=0.026)
    p.cylindre_axe(b, b + (b - a).normalized() * 0.003, 0.023, "emissif_chaud", n=12)


# ------------------------------------------------------------------ lits
def _piece_lit(nom, largeur, profondeur, hauteur, hauteur_couchage, places, couverture, cadre, tete, tiroirs, liseuse):
    L, P, H, zc = largeur, profondeur, hauteur, hauteur_couchage
    p = _piece(nom)
    ep_t = 0.04                                   # panneau de tête de lit
    y_t = P / 2 - ep_t
    ep_mat = 0.18 if places == 2 else 0.16
    z_som = zc - ep_mat
    socle = 0.07
    # tête de lit : panneau du sol au sommet, coussins capitonnés au-dessus du matelas
    p.boite(-L / 2, y_t, 0.0, L / 2, P / 2, H, cadre, biseau=0.006, segments=2)
    y_c = y_t
    if H - zc > 0.22:
        z0c, z1c = zc + 0.03, H - 0.04
        if places == 1:
            p.boite(-L / 2 + 0.04, y_t - 0.035, z0c, L / 2 - 0.04, y_t, z1c, tete, biseau=0.015, segments=2)
        else:  # côtes verticales, coutures marquées par le biseau
            n = max(3, round((L - 0.08) / 0.24))
            w = (L - 0.08) / n
            for i in range(n):
                x0 = -L / 2 + 0.04 + i * w
                p.boite(x0 + 0.003, y_t - 0.04, z0c, x0 + w - 0.003, y_t, z1c, tete, biseau=0.016, segments=1)
        y_c = y_t - 0.04
    # coffre sur socle en retrait ; les façades de tiroirs côté allée prennent 16 mm sur la largeur
    d0 = 0.016 if tiroirs == "-X" else 0.0
    d1 = 0.016 if tiroirs == "+X" else 0.0
    p.boite(-L / 2 + d0, -P / 2, socle, L / 2 - d1, y_t, z_som, cadre, biseau=0.008, segments=2)
    p.boite(-L / 2 + 0.05, -P / 2 + 0.05, 0.0, L / 2 - 0.05, y_t - 0.05, socle, "plastique_noir")
    if tiroirs in ("-X", "+X"):
        sx = -1 if tiroirs == "-X" else 1
        xa, xb = (-L / 2 + 0.004, -L / 2 + 0.016) if sx < 0 else (L / 2 - 0.016, L / 2 - 0.004)
        xp0, xp1 = (-L / 2, -L / 2 + 0.004) if sx < 0 else (L / 2 - 0.004, L / 2)
        w = (y_t + P / 2 - 0.06) / 2
        for i in range(2):
            y0 = -P / 2 + 0.03 + i * w
            p.boite(xa, y0 + 0.003, socle + 0.012, xb, y0 + w - 0.003, z_som - 0.012, cadre, biseau=0.004, segments=1)
            ym = y0 + w / 2
            p.boite(xp0, ym - 0.08, z_som - 0.045, xp1, ym + 0.08, z_som - 0.03, "inox_brosse")  # prise de main
    _literie(p, -P / 2, y_c - 0.003, -L / 2, L / 2, z_som, zc, "Y", couverture, places)
    if liseuse and H - zc > 0.32:
        cotes = [-1, 1] if places == 2 else [1 if tiroirs != "+X" else -1]
        for c in cotes:
            _liseuse(p, c * (L / 2 - 0.13), y_c, H - 0.10)
    return p


def creer_lit_simple(largeur=0.80, profondeur=1.95, hauteur=0.90, hauteur_couchage=0.45, couverture="couverture_bleue",
                     cadre="bois_clair", tete="tissu_bleu_marine", tiroirs="-X", liseuse=True):
    """Couchette basse de cabine : coffre à deux tiroirs (côté tiroirs = '-X', '+X' ou None), matelas 0,16 m,
    couverture bleue et drap rabattu, oreiller, tête de lit capitonnée, liseuse côté cloison.
    Longueur selon Y, tête en +Y. hauteur = haut de la tête de lit (sous 0,77 m, pas de capiton ni de liseuse)."""
    return _piece_lit("Lit simple", largeur, profondeur, hauteur, hauteur_couchage, 1, couverture, cadre, tete,
                      tiroirs, liseuse).objet()


def creer_lit_double(largeur=1.40, profondeur=2.00, hauteur=1.05, hauteur_couchage=0.50, couverture="couverture_bleue",
                     cadre="bois_moyen", tete="tissu_bleu_marine", tiroirs=None, liseuse=True):
    """Lit double des cabines « luxe » : matelas 0,18 m, deux oreillers, tête de lit à côtes capitonnées,
    deux liseuses. Longueur selon Y, tête en +Y."""
    return _piece_lit("Lit double", largeur, profondeur, hauteur, hauteur_couchage, 2, couverture, cadre, tete,
                      tiroirs, liseuse).objet()


def creer_lit_superpose(largeur=2.00, profondeur=0.95, hauteur=1.72, hauteur_basse=0.40, hauteur_haute=1.40,
                        couverture="couverture_bleue", cadre="bois_clair", metal="aluminium"):
    """Lits superposés : quatre montants, joues de tête et de pied, couchettes 0,80 x 1,90 (dessus des matelas à
    hauteur_basse et hauteur_haute), garde-corps haut sur les deux faces, échelle inclinée côté -X.
    Longueur selon X, accès en -Y (les 0,11 m avant de l'empreinte reçoivent le pied de l'échelle)."""
    L, P, H = largeur, profondeur, hauteur
    p = _piece("Lits superposés")
    e_ech = 0.11
    yf, yb = -P / 2 + e_ech, P / 2               # cadre : face avant, face arrière
    c = 0.05                                      # section des montants
    ep_m = 0.13
    for x in (-L / 2 + c / 2, L / 2 - c / 2):
        for y in (yf + c / 2, yb - c / 2):
            p.boite(x - c / 2, y - c / 2, 0.0, x + c / 2, y + c / 2, H, cadre)
    x_g = -L / 2 + c + 0.46                       # fin de l'ouverture du garde-corps (passage de l'échelle)
    for zc in (hauteur_basse, hauteur_haute):
        haut = zc == hauteur_haute
        z_som = zc - ep_m
        for y0 in (yf, yb - 0.025):               # longerons sous le bord du matelas
            p.boite(-L / 2 + c, y0, z_som - 0.12, L / 2 - c, y0 + 0.025, z_som + 0.02, cadre)
        p.boite(-L / 2 + c, yf + 0.025, z_som - 0.03, L / 2 - c, yb - 0.025, z_som, "stratifie_blanc")  # fond
        z_joue = H - 0.04 if haut else zc + 0.24
        for x0 in (-L / 2 + 0.012, L / 2 - 0.032):  # joues de tête et de pied
            p.boite(x0, yf + c, z_som - 0.12, x0 + 0.02, yb - c, z_joue, cadre)
        _literie(p, -L / 2 + 0.034, L / 2 - 0.034, yf + 0.025, yb - 0.025, z_som, zc, "X", couverture, rabat=0.5, leger=True)
        if haut:  # garde-corps : planche arrière complète, planche avant interrompue pour l'échelle
            zg0, zg1 = zc + 0.07, zc + 0.22
            p.boite(-L / 2 + c, yb - 0.022, zg0, L / 2 - c, yb, zg1, cadre, biseau=0.006, segments=1)
            p.boite(x_g, yf, zg0, L / 2 - c, yf + 0.022, zg1, cadre, biseau=0.006, segments=1)
            p.boite(x_g, yf, z_som + 0.02, x_g + 0.035, yf + 0.022, zg0, cadre)   # potelet
    # échelle : deux limons en tube, échelons tous les 0,28 m, crochets sur le longeron haut
    zt = hauteur_haute
    y_bas, y_haut = -P / 2 + 0.016, yf - 0.016
    x_e = (-L / 2 + c + x_g) / 2
    for dx in (-0.17, 0.17):
        x = x_e + dx
        p.tube([(x, y_bas, 0.02), (x, y_haut, zt + 0.16)], 0.014, metal, n=6)
        p.tube([(x, y_haut + 0.002, zt - 0.06), (x, yf + 0.012, zt - 0.06), (x, yf + 0.012, zt - ep_m - 0.08)], 0.008, metal, n=6)
        p.cylindre_axe((x, y_bas, 0.0), (x, y_bas, 0.025), 0.017, "caoutchouc_noir", n=6)
    z = 0.28
    while z < zt - 0.15:
        y = y_bas + (y_haut - y_bas) * z / (zt + 0.16)
        p.cylindre_axe((x_e - 0.17, y, z), (x_e + 0.17, y, z), 0.013, metal, n=8)
        z += 0.28
    return p.objet()


def _piece_couchette(largeur=1.95, profondeur=None, hauteur_couchage=1.40, largeur_couchette=LARGEUR_COUCHETTE,
                     ouverte=False, echelle=True, cote_echelle="-X", montants=True, couverture="couverture_bleue",
                     cadre="stratifie_blanc", metal="aluminium"):
    """Couchette haute murale (type Pullman). Relevée (défaut) : caisson plaqué contre la cloison, matelas côté
    mur, verrous en haut, poignée pour l'abaisser. Ouverte : caisson à plat, dessus du matelas à hauteur_couchage,
    sangles de maintien, garde-corps, échelle crochetée côté cote_echelle ('-X' ou '+X').
    montants=True : deux profilés muraux du sol au sommet ; False : simples platines (couchette au-dessus d'un lit).
    Longueur selon X, cloison en +Y. profondeur par défaut : 0,24 m relevée, 0,87 m ouverte avec échelle."""
    L, W, zc = largeur, largeur_couchette, hauteur_couchage
    recul, t_mat, t_cais = 0.04, 0.11, 0.05      # platines murales, matelas, caisson
    e_ech = 0.15 if (ouverte and echelle) else 0.0
    if profondeur is None:
        profondeur = recul + W + e_ech if ouverte else recul + t_mat + t_cais + 0.04  # + poignée
    elif ouverte:
        W = profondeur - recul - e_ech
    P = profondeur
    y_b = P / 2 - recul                            # bord arrière du caisson (côté mur)
    y_f = y_b - W                                  # bord avant
    s_e = -1 if cote_echelle == "-X" else 1
    xc = L / 2 - 0.045                             # le caisson s'arrête entre les profilés muraux
    p = _piece("Couchette rabattable")

    # le plateau est construit ouvert, puis tourné de 90° autour de l'arête haute arrière du matelas s'il est relevé
    pl = _piece("Plateau")
    z_cais = zc - t_mat
    pl.boite(-xc, y_f, z_cais - t_cais, xc, y_b, z_cais, cadre, biseau=0.006, segments=2)
    pl.boite(-xc, y_f, z_cais, xc, y_f + 0.02, z_cais + 0.05, cadre, biseau=0.004, segments=1)   # rebord avant
    for x0 in (-xc, xc - 0.02):                                                                  # rebords d'extrémité
        pl.boite(x0, y_f + 0.02, z_cais, x0 + 0.02, y_b, z_cais + 0.05, cadre, biseau=0.004, segments=1)
    lit = _piece("Literie")
    lu, lv = 2 * xc - 0.04, W - 0.02
    _literie(lit, -lu / 2, lu / 2, -lv / 2, lv / 2, z_cais, zc, "X", couverture, oreillers=ouverte, rabat=0.5, leger=True)
    _poser(pl, lit, 0.0, (y_f + 0.02 + y_b) / 2, 180.0 if s_e > 0 else 0.0)   # tête à l'opposé de l'échelle
    if ouverte:
        # garde-corps : deux potelets et une main courante, ouvert côté échelle
        xg0, xg1 = -s_e * (xc - 0.06), s_e * (xc - 0.55)
        yg = y_f + 0.012
        for x in (xg0, xg1):
            pl.cylindre_axe((x, yg, z_cais + 0.05), (x, yg, zc + 0.24), 0.011, metal, n=8)
        pl.cylindre_axe((xg0, yg, zc + 0.24), (xg1, yg, zc + 0.24), 0.013, metal, n=8)
        pl.cylindre_axe((xg0, yg, zc + 0.12), (xg1, yg, zc + 0.12), 0.009, metal, n=8)
        # sangles de maintien, des coins avant aux platines murales
        for x in (-xc + 0.01, xc - 0.01):
            pl.cylindre_axe((x, y_f + 0.01, z_cais + 0.03), (x, P / 2 - 0.01, zc + 0.55), 0.005, "inox_brosse", n=6)
        p.ajouter(pl)
    else:
        # verrous (en haut une fois relevé) et poignée de manœuvre sur la face visible
        for x in (-xc + 0.08, xc - 0.08):
            pl.boite(x - 0.03, y_f - 0.0, z_cais - t_cais - 0.012, x + 0.03, y_f + 0.05, z_cais - t_cais, "inox_brosse")
        pl.cylindre_axe((-0.12, y_f + 0.09, z_cais - t_cais - 0.03), (0.12, y_f + 0.09, z_cais - t_cais - 0.03), 0.009, "inox_brosse", n=8)
        for x in (-0.12, 0.12):
            pl.cylindre_axe((x, y_f + 0.09, z_cais - t_cais), (x, y_f + 0.09, z_cais - t_cais - 0.03), 0.006, "inox_brosse", n=6)
        p.ajouter(pl, rot_x(-90, (0, y_b, zc)))
    # fixations murales et charnières
    z_haut = zc + W + 0.02 if not ouverte else zc + 0.58
    for sx in (-1, 1):
        x0, x1 = sx * (L / 2 - 0.04), sx * L / 2
        x0, x1 = min(x0, x1), max(x0, x1)
        if montants:
            p.boite(x0, P / 2 - recul, 0.0, x1, P / 2, z_haut, metal, biseau=0.004, segments=1)
        else:
            p.boite(x0, P / 2 - recul, z_cais - t_cais - 0.1, x1, P / 2, zc + 0.6 if ouverte else zc + W, metal, biseau=0.004, segments=1)
        p.cylindre_axe((sx * xc, y_b - 0.012, zc - 0.012), (sx * (L / 2 - 0.04), y_b - 0.012, zc - 0.012), 0.012, metal, n=8)
    if ouverte and echelle:
        x_e = s_e * (xc - 0.27)
        y_bas, y_haut = -P / 2 + 0.016, y_f - 0.016
        z_crochet = z_cais + 0.03
        for dx in (-0.16, 0.16):
            x = x_e + dx
            p.tube([(x, y_bas, 0.02), (x, y_haut, z_crochet), (x, y_haut, zc + 0.16)], 0.013, metal, n=8)
            p.tube([(x, y_haut + 0.004, z_crochet + 0.03), (x, y_f + 0.01, z_crochet + 0.03), (x, y_f + 0.01, z_cais + 0.045)], 0.007, metal, n=6)
            p.cylindre_axe((x, y_bas, 0.0), (x, y_bas, 0.025), 0.016, "caoutchouc_noir", n=8)
        z = 0.28
        while z < z_crochet - 0.12:
            y = y_bas + (y_haut - y_bas) * z / z_crochet
            p.cylindre_axe((x_e - 0.16, y, z), (x_e + 0.16, y, z), 0.012, metal, n=8)
            z += 0.28
    return p


def creer_couchette_rabattable(largeur=1.95, profondeur=None, hauteur_couchage=1.40, largeur_couchette=LARGEUR_COUCHETTE,
                               ouverte=False, echelle=True, cote_echelle="-X", montants=True,
                               couverture="couverture_bleue", cadre="stratifie_blanc", metal="aluminium"):
    """Couchette haute murale (type Pullman), relevée contre la cloison (défaut) ou ouverte avec garde-corps,
    sangles et échelle. Longueur selon X, cloison en +Y. Voir _piece_couchette."""
    return _piece_couchette(largeur, profondeur, hauteur_couchage, largeur_couchette, ouverte, echelle, cote_echelle,
                            montants, couverture, cadre, metal).objet()


# ------------------------------------------------------------------ rangements et bureau
def _piece_armoire(largeur=None, profondeur=0.58, hauteur=2.00, portes=1, ouverture=0.0, bois="bois_clair",
                   poignee="inox_brosse", gilets=True):
    portes = 2 if portes >= 2 else 1
    L = largeur if largeur is not None else (0.60 if portes == 1 else 1.00)
    P, H = profondeur, hauteur
    p = _piece("Armoire")
    e, socle = 0.019, 0.07
    yp = -P / 2 + 0.035                           # face avant des portes (devant : place des poignées)
    yc = yp + e                                   # face avant du caisson
    p.boite(-L / 2 + 0.02, yc + 0.03, 0.0, L / 2 - 0.02, P / 2 - 0.02, socle, "plastique_noir")
    if ouverture <= 0:
        p.boite(-L / 2, yc, socle, L / 2, P / 2, H, bois, biseau=0.004, segments=1)
    else:  # caisson en panneaux pour voir l'intérieur
        for x0 in (-L / 2, L / 2 - e):
            p.boite(x0, yc, socle, x0 + e, P / 2, H, bois, biseau=0.003, segments=1)
        p.boite(-L / 2 + e, yc, H - e, L / 2 - e, P / 2, H, bois)
        p.boite(-L / 2 + e, yc, socle, L / 2 - e, P / 2, socle + e, bois)
        p.boite(-L / 2 + e, P / 2 - 0.008, socle + e, L / 2 - e, P / 2, H - e, "stratifie_blanc")
        z_et = H - 0.33
        p.boite(-L / 2 + e, yc + 0.01, z_et - e, L / 2 - e, P / 2 - 0.008, z_et, bois)          # étagère
        y_tr = (yc + P / 2) / 2
        p.cylindre_axe((-L / 2 + e, y_tr, z_et - 0.07), (L / 2 - e, y_tr, z_et - 0.07), 0.012, "chrome", n=10)
        for k in range(3 if L > 0.8 else 2):     # cintres
            x = -L / 2 + 0.18 + k * 0.16
            zt = z_et - 0.07
            p.tube([(x, y_tr, zt + 0.02), (x, y_tr, zt - 0.03), (x - 0.0, y_tr - 0.19, zt - 0.20),
                    (x, y_tr + 0.19, zt - 0.20), (x, y_tr, zt - 0.03)], 0.005, "bois_moyen", n=6)
        if gilets:                                 # gilets de sauvetage pliés sur l'étagère
            n = 2 if L > 0.8 else 1
            for k in range(n):
                x = -L / 2 + (k + 0.5) * L / n
                p.boite(x - 0.17, yc + 0.06, z_et, x + 0.17, yc + 0.36, z_et + 0.10, "tissu_orange", biseau=0.03, segments=2)
                p.boite(x - 0.172, yc + 0.17, z_et + 0.002, x + 0.172, yc + 0.21, z_et + 0.103, "marquage_blanc")  # bande réfléchissante
    w = (L - 0.004 * (portes + 1)) / portes
    for i in range(portes):
        x0 = -L / 2 + 0.004 + i * (w + 0.004)
        x1 = x0 + w
        charniere_droite = (portes == 1) or i == 1
        xh = x1 if charniere_droite else x0      # axe de rotation de la porte
        xm = x0 + 0.05 if charniere_droite else x1 - 0.05   # poignée côté ouverture
        porte = _piece("Porte")
        porte.boite(x0, yp, socle + 0.003, x1, yc, H - 0.003, bois, biseau=0.003, segments=1)
        # grille de ventilation en haut de porte
        gx = min(0.30, w - 0.12) / 2
        xg = (x0 + x1) / 2
        zg = H - 0.17
        porte.boite(xg - gx, yp - 0.0015, zg - 0.05, xg + gx, yp, zg + 0.05, "plastique_noir")
        for dz in (-0.03, 0.0, 0.03):
            porte.boite(xg - gx + 0.01, yp - 0.004, zg + dz - 0.006, xg + gx - 0.01, yp - 0.0015, zg + dz + 0.006, "plastique_gris")
        # poignée barre verticale sur deux plots
        for z in (0.98, 1.20):
            porte.cylindre_axe((xm, yp, z), (xm, -P / 2 + 0.008, z), 0.006, poignee, n=8)
        porte.cylindre_axe((xm, -P / 2 + 0.008, 0.95), (xm, -P / 2 + 0.008, 1.23), 0.008, poignee, n=10)
        angle = ouverture if charniere_droite else -ouverture
        p.ajouter(porte, rot_z(angle, (xh, yc, 0)) if ouverture > 0 else None)
    return p


def creer_armoire(largeur=None, profondeur=0.58, hauteur=2.00, portes=1, ouverture=0.0, bois="bois_clair",
                  poignee="inox_brosse", gilets=True):
    """Penderie de cabine, 1 porte (0,60 m) ou 2 portes (1,00 m) : socle en retrait, grille de ventilation,
    poignées barres. ouverture (degrés) > 0 montre l'intérieur (tringle, cintres, étagère et gilets de sauvetage) ;
    les portes ouvertes dépassent alors de l'empreinte vers -Y (aperçus seulement)."""
    return _piece_armoire(largeur, profondeur, hauteur, portes, ouverture, bois, poignee, gilets).objet()


def _piece_bureau(largeur=1.00, profondeur=0.50, hauteur=1.85, hauteur_plateau=0.75, tabouret=True, miroir=True,
                  television=False, bois="bois_clair", assise="tissu_bleu_marine"):
    L, P, H, hp = largeur, profondeur, hauteur, hauteur_plateau
    p = _piece("Bureau de cabine")
    pd = min(0.45, P)
    y0 = P / 2 - pd                               # chant avant de la tablette
    p.boite(-L / 2, y0, hp - 0.03, L / 2, P / 2, hp, bois, biseau=0.008, segments=2)
    p.boite(-L / 2 + 0.005, y0 + 0.03, 0.0, -L / 2 + 0.03, P / 2, hp - 0.03, bois, biseau=0.004, segments=1)
    x_libre = L / 2 - 0.03                        # bord droit de l'espace pour les jambes
    if L >= 0.75:  # caisson suspendu à tiroir
        xc0 = L / 2 - min(0.40, 0.4 * L)
        zc0 = hp - 0.03 - 0.17
        p.boite(xc0, y0 + 0.03, zc0, L / 2 - 0.005, P / 2, hp - 0.03, bois, biseau=0.004, segments=1)
        p.boite(xc0 + 0.004, y0 + 0.012, zc0 + 0.004, L / 2 - 0.009, y0 + 0.03, hp - 0.034, bois, biseau=0.003, segments=1)
        xm = (xc0 + L / 2) / 2
        p.boite(xm - 0.07, y0 + 0.004, zc0 + 0.11, xm + 0.07, y0 + 0.012, zc0 + 0.125, "inox_brosse")
        x_libre = xc0
    else:
        p.boite(L / 2 - 0.03, y0 + 0.03, 0.0, L / 2 - 0.005, P / 2, hp - 0.03, bois, biseau=0.004, segments=1)
    # miroir encadré et applique lumineuse au mur
    if miroir:
        mw = min(0.60, L - 0.10) if not television else min(0.45, L / 2 - 0.08)
        xm = 0.0 if not television else -L / 4
        zm0, zm1 = hp + 0.22, min(hp + 0.92, H - 0.10)
        p.boite(xm - mw / 2 - 0.02, P / 2 - 0.016, zm0 - 0.02, xm + mw / 2 + 0.02, P / 2, zm1 + 0.02, bois, biseau=0.004, segments=1)
        p.boite(xm - mw / 2, P / 2 - 0.020, zm0, xm + mw / 2, P / 2 - 0.016, zm1, "miroir")
        p.boite(xm - mw / 2, P / 2 - 0.07, H - 0.045, xm + mw / 2, P / 2, H, "aluminium", biseau=0.006, segments=2)
        p.boite(xm - mw / 2 + 0.02, P / 2 - 0.065, H - 0.049, xm + mw / 2 - 0.02, P / 2 - 0.02, H - 0.045, "emissif_blanc")
    if television:
        tw = min(0.55, L / 2 - 0.06)
        th = tw * 0.58
        xt, zt = L / 4, hp + 0.30 + th / 2
        p.boite(xt - 0.06, P / 2 - 0.03, zt - 0.06, xt + 0.06, P / 2, zt + 0.06, "metal_noir")
        p.boite(xt - tw / 2, P / 2 - 0.058, zt - th / 2, xt + tw / 2, P / 2 - 0.03, zt + th / 2, "plastique_noir", biseau=0.004, segments=1)
        p.boite(xt - tw / 2 + 0.012, P / 2 - 0.060, zt - th / 2 + 0.012, xt + tw / 2 - 0.012, P / 2 - 0.058, zt + th / 2 - 0.012, "ecran_noir")
    if tabouret:  # tabouret rangé sous la tablette, assise à 0,45 m
        r = 0.17
        cx, cy = (-L / 2 + 0.03 + x_libre) / 2, -P / 2 + r
        p.cylindre(cx, cy, 0.405, 0.45, r, assise, n=20, biseau=0.018, segments=2)
        p.cylindre(cx, cy, 0.385, 0.405, r - 0.015, bois, n=20)
        for k in range(4):
            a = math.radians(45 + 90 * k)
            p.cylindre(cx + 0.145 * math.cos(a), cy + 0.145 * math.sin(a), 0.0, 0.006, 0.014, "plastique_noir", n=8)  # patin
            p.cylindre_axe((cx + 0.145 * math.cos(a), cy + 0.145 * math.sin(a), 0.006),
                           (cx + 0.10 * math.cos(a), cy + 0.10 * math.sin(a), 0.39), 0.012, bois, n=8, r1=0.016)
        for k in range(4):  # entretoises
            a0, a1 = math.radians(45 + 90 * k), math.radians(135 + 90 * k)
            rr = 0.135
            p.cylindre_axe((cx + rr * math.cos(a0), cy + rr * math.sin(a0), 0.14), (cx + rr * math.cos(a1), cy + rr * math.sin(a1), 0.14), 0.008, bois, n=6)
    return p


def creer_bureau_cabine(largeur=1.00, profondeur=0.50, hauteur=1.85, hauteur_plateau=0.75, tabouret=True, miroir=True,
                        television=False, bois="bois_clair", assise="tissu_bleu_marine"):
    """Coiffeuse-bureau de cabine : tablette murale à 0,75 m sur joue et caisson à tiroir, miroir encadré et
    applique lumineuse, tabouret (assise 0,45 m) rangé dessous ; télévision murale en option (cabines luxe).
    Cloison en +Y."""
    return _piece_bureau(largeur, profondeur, hauteur, hauteur_plateau, tabouret, miroir, television, bois, assise).objet()


def _piece_chevet(largeur=0.40, profondeur=0.35, hauteur=0.50, bois="bois_clair", tiroir=True):
    L, P, H = largeur, profondeur, hauteur
    p = _piece("Table de chevet")
    e, socle = 0.018, 0.05
    yf = -P / 2 + 0.012 + e                       # façade du caisson ; devant : façade de tiroir puis poignée
    p.boite(-L / 2 + 0.03, yf + 0.03, 0.0, L / 2 - 0.03, P / 2 - 0.02, socle, "plastique_noir")
    for x0 in (-L / 2, L / 2 - e):
        p.boite(x0, yf, socle, x0 + e, P / 2, H - e, bois, biseau=0.003, segments=1)
    p.boite(-L / 2, yf - e, H - e, L / 2, P / 2, H, bois, biseau=0.005, segments=2)
    p.boite(-L / 2 + e, yf, socle, L / 2 - e, P / 2, socle + e, bois)
    p.boite(-L / 2 + e, P / 2 - 0.008, socle + e, L / 2 - e, P / 2, H - e, "stratifie_blanc")
    if tiroir:
        zt = H - e - 0.15
        p.boite(-L / 2 + e, yf, zt - e, L / 2 - e, P / 2 - 0.008, zt, bois)
        p.boite(-L / 2 + 0.003, yf - e, zt - e + 0.003, L / 2 - 0.003, yf, H - e - 0.003, bois, biseau=0.003, segments=1)
        zm = (zt + H - e) / 2
        yb = -P / 2 + 0.005
        p.cylindre_axe((-0.06, yb, zm), (0.06, yb, zm), 0.005, "inox_brosse", n=8)
        for x in (-0.05, 0.05):
            p.cylindre_axe((x, yf - e, zm), (x, yb, zm), 0.004, "inox_brosse", n=6)
    return p


def creer_table_chevet(largeur=0.40, profondeur=0.35, hauteur=0.50, bois="bois_clair", tiroir=True):
    """Chevet de cabine : dessus à 0,50 m (au-dessus du matelas), tiroir à poignée barrette, niche ouverte, socle."""
    return _piece_chevet(largeur, profondeur, hauteur, bois, tiroir).objet()


# ------------------------------------------------------------------ salle d'eau préfabriquée
def _piece_wc():
    """WC suspendu dans le repère du mur : mur au plan y = 0, cuvette vers -Y, sol à z = 0."""
    p = _piece("WC")

    def section(z, avancee, demi_l, y_dos=0.0, n=12):
        pts = [(demi_l, y_dos, z)]
        for i in range(n + 1):
            a = math.pi * i / n
            c, s = math.cos(a), math.sin(a)
            pts.append((demi_l * math.copysign(abs(c) ** 0.7, c), y_dos - 0.02 - avancee * abs(s) ** 0.85, z))
        pts.append((-demi_l, y_dos, z))
        return pts

    p.loft([section(0.18, 0.28, 0.12), section(0.24, 0.42, 0.165), section(0.32, 0.48, 0.18), section(0.385, 0.50, 0.18)],
           "ceramique_blanche")
    abattant = [(x, y) for x, y, _ in section(0.0, 0.43, 0.175, y_dos=-0.07)]
    p.prisme(abattant, 0.385, 0.425, "plastique_blanc", biseau=0.008, segments=2)
    p.cylindre_axe((-0.08, -0.06, 0.40), (0.08, -0.06, 0.40), 0.012, "chrome", n=8)
    # plaque de commande de chasse d'eau
    p.boite(-0.12, -0.010, 0.95, 0.12, 0.0, 1.11, "plastique_blanc", biseau=0.003, segments=1)
    for x0 in (-0.105, 0.005):
        p.boite(x0, -0.014, 0.97, x0 + 0.10, -0.010, 1.09, "chrome", biseau=0.002, segments=1)
    return p


def _piece_lavabo(saillie=0.36, largeur=0.46, hauteur_miroir=0.60, largeur_miroir=0.46):
    """Lavabo dans le repère du mur : plan suspendu, vasque ovale à poser, mitigeur, siphon, miroir éclairé."""
    p = _piece("Lavabo")
    p.boite(-largeur / 2, -saillie, 0.71, largeur / 2, 0.0, 0.74, "stratifie_blanc", biseau=0.008, segments=2)
    R = max(0.12, min(0.18, largeur / 2 - 0.03))
    k = max(0.6, min(1.0, (saillie - 0.075) / (2 * R)))
    yv = -saillie + 0.015 + k * R
    profil = [(0.0, 0.74), (0.55 * R, 0.74), (0.86 * R, 0.756), (0.98 * R, 0.80), (R, 0.86), (0.93 * R, 0.86),
              (0.86 * R, 0.82), (0.62 * R, 0.792), (0.0, 0.782)]
    p.revolution(profil, "ceramique_blanche", n=20, transfo=translation(0, yv, 0) @ Matrix.Diagonal((1, k, 1, 1)),
                 fermer_haut=False, fermer_bas=False)
    p.cylindre(0, yv, 0.782, 0.786, 0.02, "chrome", n=12)                     # bonde
    ym = max(-0.03, yv + k * R + 0.022)
    p.cylindre(0, ym, 0.74, 0.86, 0.019, "chrome", n=12, biseau=0.004)        # mitigeur
    p.cylindre_axe((0, ym, 0.845), (0, ym - 0.11, 0.845), 0.01, "chrome", n=8)
    p.cylindre_axe((0, ym - 0.11, 0.852), (0, ym - 0.11, 0.825), 0.011, "chrome", n=8)
    p.cylindre_axe((0, ym, 0.86), (0, ym - 0.06, 0.885), 0.006, "chrome", n=6)
    p.tube([(0, yv, 0.71), (0, yv, 0.56), (0, -0.03, 0.50), (0, 0.0, 0.50)], 0.016, "chrome", n=8)  # siphon
    zm0, zm1 = 0.98, 0.98 + hauteur_miroir
    p.boite(-largeur_miroir / 2, -0.006, zm0, largeur_miroir / 2, 0.0, zm1, "miroir")
    p.boite(-largeur_miroir / 2, -0.05, zm1 + 0.03, largeur_miroir / 2, 0.0, zm1 + 0.07, "aluminium", biseau=0.005, segments=2)
    p.boite(-largeur_miroir / 2 + 0.01, -0.045, zm1 + 0.026, largeur_miroir / 2 - 0.01, -0.005, zm1 + 0.03, "emissif_blanc")
    return p


def _piece_robinetterie_douche(z_max):
    """Douche dans le repère du mur : mitigeur thermostatique, barre de douche, douchette sur coulisseau, flexible."""
    p = _piece("Robinetterie de douche")
    p.cylindre_axe((-0.13, -0.05, 1.0), (0.13, -0.05, 1.0), 0.026, "chrome", n=14)
    for sx in (-1, 1):
        p.cylindre_axe((sx * 0.13, -0.05, 1.0), (sx * 0.17, -0.05, 1.0), 0.032, "chrome", n=14)
        p.cylindre_axe((sx * 0.09, 0.0, 1.0), (sx * 0.09, -0.04, 1.0), 0.013, "chrome", n=8)
    z1 = min(1.90, z_max - 0.06)
    p.cylindre_axe((0.0, -0.045, 1.12), (0.0, -0.045, z1), 0.011, "chrome", n=10)
    for z in (1.12, z1):
        p.cylindre_axe((0.0, 0.0, z), (0.0, -0.045, z), 0.009, "chrome", n=8)
    zh = z1 - 0.18                                 # coulisseau et douchette
    p.cylindre_axe((0.0, -0.045, zh - 0.02), (0.0, -0.045, zh + 0.02), 0.02, "chrome", n=10)
    a, b = Vector((0.0, -0.07, zh - 0.08)), Vector((0.0, -0.095, zh + 0.08))
    p.cylindre_axe(a, b, 0.014, "chrome", n=10)
    d = Vector((0.0, -0.55, -0.83)).normalized()
    p.cylindre_axe(b, b + d * 0.03, 0.045, "chrome", n=16)
    p.tube([(0.0, -0.05, 0.975), (0.0, -0.09, 0.72), (0.05, -0.10, 0.58), (0.10, -0.09, 0.72),
            (0.04, -0.075, zh - 0.20), (0.0, -0.07, zh - 0.09)], 0.007, "chrome", n=6)
    return p


def _piece_salle_eau(largeur=1.20, profondeur=1.50, hauteur=2.05, plafond=False, murs="cloison_creme",
                     interieur="stratifie_blanc", sol="lino_gris", porte_x=None, cote_douche="+X"):
    L, P, H = largeur, profondeur, hauteur
    p = _piece("Salle d'eau")
    e = 0.04                                      # panneaux sandwich
    yf = -P / 2 + 0.045                           # façade en retrait : place de la béquille
    zs = 0.12                                     # sol fini intérieur (bac de sol surélevé)
    lin = 0.006                                   # parement intérieur
    xi0, xi1 = -L / 2 + e + lin, L / 2 - e - lin
    yi0, yi1 = yf + e + lin, P / 2 - e - lin
    Wi, Di = xi1 - xi0, yi1 - yi0
    hm = H - (0.03 if plafond else 0.0)           # haut des cloisons
    z_par = min(zs + 1.95, hm - 0.05)             # haut de la paroi de douche
    h_lav = min(0.60, hm - zs - 1.12)             # hauteur du miroir du lavabo

    def profil_vertical(x0, x1, y0, y1):
        p.boite(x0, y0, zs + 0.03, x1, y1, z_par, "aluminium")

    if Di >= 1.0 and Di >= 0.95 * Wi:
        # douche au fond sur toute la largeur, WC et lavabo face à face dans l'avant
        ds = min(0.90, max(0.70, 0.55 * Di))
        y_sc = yi1 - ds
        p.boite(xi0, y_sc, zs, xi1, yi1, zs + 0.03, "ceramique_blanche", biseau=0.006, segments=1)
        p.cylindre((xi0 + xi1) / 2, (y_sc + yi1) / 2, zs + 0.03, zs + 0.033, 0.045, "inox_brosse", n=16)
        xm = xi0 + 0.02 + 0.45 * (Wi - 0.04)      # joint entre panneau fixe et porte de douche
        profil_vertical(xi0, xi0 + 0.02, y_sc - 0.012, y_sc + 0.012)
        profil_vertical(xi1 - 0.02, xi1, y_sc - 0.012, y_sc + 0.012)
        p.boite(xi0, y_sc - 0.012, z_par, xi1, y_sc + 0.012, z_par + 0.025, "aluminium")
        p.boite(xi0 + 0.02, y_sc - 0.004, zs + 0.035, xm - 0.003, y_sc + 0.004, z_par, "verre")
        p.boite(xm + 0.003, y_sc - 0.004, zs + 0.035, xi1 - 0.02, y_sc + 0.004, z_par, "verre")
        profil_vertical(xm - 0.003, xm + 0.003, y_sc - 0.006, y_sc + 0.006)
        p.cylindre_axe((xm + 0.06, y_sc - 0.035, zs + 0.9), (xm + 0.06, y_sc - 0.035, zs + 1.2), 0.009, "chrome", n=8)
        for z in (zs + 0.92, zs + 1.18):
            p.cylindre_axe((xm + 0.06, y_sc - 0.004, z), (xm + 0.06, y_sc - 0.035, z), 0.006, "chrome", n=6)
        _poser(p, _piece_robinetterie_douche(hm - zs), (xi0 + xi1) / 2 + 0.12, yi1, 0.0, zs)
        p.prisme([(xi0, yi1), (xi0 + 0.2, yi1), (xi0, yi1 - 0.2)], zs + 1.25, zs + 1.27, "plastique_blanc")
        y_wc = max(yi0 + 0.19, min((yi0 + y_sc) / 2, y_sc - 0.20))
        _poser(p, _piece_wc(), xi0, y_wc, 90.0, zs)
        lm = min(0.46, y_sc - yi0 - 0.04)
        _poser(p, _piece_lavabo(0.36 if Wi >= 1.05 else 0.30, lm, h_lav, lm), xi1, y_wc, -90.0, zs)
        x_libre = (xi0, xi1)
    else:
        # douche sur un côté (cote_douche) sur toute la profondeur, WC contre le fond à côté, lavabo au-delà
        sd = 1 if cote_douche == "+X" else -1
        ds = min(0.90, max(0.70, 0.55 * Wi))
        x_mur = xi1 if sd > 0 else xi0            # cloison de la douche
        x_sc = x_mur - sd * ds                    # paroi vitrée
        p.boite(min(x_sc, x_mur), yi0, zs, max(x_sc, x_mur), yi1, zs + 0.03, "ceramique_blanche", biseau=0.006, segments=1)
        p.cylindre((x_sc + x_mur) / 2, (yi0 + yi1) / 2, zs + 0.03, zs + 0.033, 0.045, "inox_brosse", n=16)
        ym = yi0 + 0.02 + 0.45 * (Di - 0.04)
        profil_vertical(x_sc - 0.012, x_sc + 0.012, yi0, yi0 + 0.02)
        profil_vertical(x_sc - 0.012, x_sc + 0.012, yi1 - 0.02, yi1)
        p.boite(x_sc - 0.012, yi0, z_par, x_sc + 0.012, yi1, z_par + 0.025, "aluminium")
        p.boite(x_sc - 0.004, yi0 + 0.02, zs + 0.035, x_sc + 0.004, ym - 0.003, z_par, "verre")
        p.boite(x_sc - 0.004, ym + 0.003, zs + 0.035, x_sc + 0.004, yi1 - 0.02, z_par, "verre")
        profil_vertical(x_sc - 0.006, x_sc + 0.006, ym - 0.003, ym + 0.003)
        xp = x_sc - sd * 0.035                    # poignée côté pièce
        p.cylindre_axe((xp, ym - 0.06, zs + 0.9), (xp, ym - 0.06, zs + 1.2), 0.009, "chrome", n=8)
        for z in (zs + 0.92, zs + 1.18):
            p.cylindre_axe((x_sc - sd * 0.004, ym - 0.06, z), (xp, ym - 0.06, z), 0.006, "chrome", n=6)
        _poser(p, _piece_robinetterie_douche(hm - zs), x_mur, (yi0 + yi1) / 2, -90.0 * sd, zs)
        p.prisme([(x_mur, yi1), (x_mur - sd * 0.2, yi1), (x_mur, yi1 - 0.2)], zs + 1.25, zs + 1.27, "plastique_blanc")
        x_wc = x_sc - sd * (0.03 + 0.19)
        _poser(p, _piece_wc(), x_wc, yi1, 0.0, zs)
        x_autre = xi0 if sd > 0 else xi1          # cloison opposée à la douche
        libre = abs((x_wc - sd * 0.19) - x_autre)
        if libre >= 0.42:  # lavabo contre le fond
            lw = min(0.46, libre - 0.02)
            _poser(p, _piece_lavabo(min(0.36, Di - 0.45), lw, h_lav, lw), x_autre + sd * (0.01 + lw / 2), yi1, 0.0, zs)
        else:              # lavabo contre la cloison opposée, près de la façade
            lw = max(0.30, min(0.46, Di - 0.55))
            _poser(p, _piece_lavabo(0.30, lw, h_lav, lw), x_autre, yi0 + 0.02 + lw / 2, 90.0 * sd, zs)
        x_libre = (xi0, x_sc) if sd > 0 else (x_sc, xi1)

    # porte : 0,60 m de passage, de préférence hors de la zone de douche
    wd = min(0.60, Wi - 0.04)
    hd = min(1.90, hm - zs - 0.08)
    if porte_x is None:
        porte_x = (x_libre[0] + x_libre[1]) / 2
    xd = max(xi0 + wd / 2 - lin, min(xi1 - wd / 2 + lin, porte_x))
    xd0, xd1 = xd - wd / 2, xd + wd / 2

    # cloisons (teinte cabine dehors) et parements blancs dedans
    p.boite(-L / 2, yf, 0.0, -L / 2 + e, P / 2, hm, murs)
    p.boite(L / 2 - e, yf, 0.0, L / 2, P / 2, hm, murs)
    p.boite(-L / 2 + e, P / 2 - e, 0.0, L / 2 - e, P / 2, hm, murs)
    if xd0 > -L / 2 + e + 0.004:
        p.boite(-L / 2 + e, yf, 0.0, xd0, yf + e, hm, murs)
    if xd1 < L / 2 - e - 0.004:
        p.boite(xd1, yf, 0.0, L / 2 - e, yf + e, hm, murs)
    p.boite(xd0, yf, zs + hd, xd1, yf + e, hm, murs)
    p.boite(xd0, yf, 0.0, xd1, yf + e, zs, "aluminium")                       # seuil
    p.boite(-L / 2 + e, yf + e, zs, xi0, yi1, hm, interieur)
    p.boite(xi1, yf + e, zs, L / 2 - e, yi1, hm, interieur)
    p.boite(-L / 2 + e, yi1, zs, L / 2 - e, P / 2 - e, hm, interieur)
    if xd0 - lin > xi0:
        p.boite(xi0, yf + e, zs, xd0 - lin, yi0, hm, interieur)
    if xd1 + lin < xi1:
        p.boite(xd1 + lin, yf + e, zs, xi1, yi0, hm, interieur)
    p.boite(-L / 2 + e, yf + e, 0.0, L / 2 - e, P / 2 - e, zs, sol)
    # vantail, chambranle, grille de ventilation basse, béquille, voyant libre / occupé
    p.boite(xd0 + 0.004, yf + 0.004, zs + 0.006, xd1 - 0.004, yf + e - 0.004, zs + hd - 0.004, "stratifie_blanc", biseau=0.003, segments=1)
    for x0, x1, z1 in ((xd0 - 0.045, xd0, zs + hd + 0.045), (xd1, xd1 + 0.045, zs + hd + 0.045)):
        p.boite(max(-L / 2, x0), yf - 0.01, 0.0, min(L / 2, x1), yf, z1, "aluminium", biseau=0.003, segments=1)
    p.boite(xd0, yf - 0.01, zs + hd, xd1, yf, zs + hd + 0.045, "aluminium", biseau=0.003, segments=1)
    p.boite(xd0 + 0.08, yf + 0.0025, zs + 0.06, xd1 - 0.08, yf + 0.004, zs + 0.20, "plastique_gris")
    for z in (zs + 0.085, zs + 0.115, zs + 0.145, zs + 0.175):
        p.boite(xd0 + 0.09, yf + 0.0015, z - 0.006, xd1 - 0.09, yf + 0.0025, z + 0.006, "plastique_noir")
    xh, zp = xd1 - 0.07, zs + 0.98
    p.cylindre_axe((xh, yf + 0.004, zp), (xh, yf - 0.006, zp), 0.026, "chrome", n=12)
    p.cylindre_axe((xh, yf - 0.006, zp), (xh, yf - 0.034, zp), 0.009, "chrome", n=8)
    p.cylindre_axe((xh, yf - 0.034, zp), (xh - 0.12, yf - 0.034, zp), 0.009, "chrome", n=8)
    p.cylindre_axe((xh, yf + 0.004, zp + 0.09), (xh, yf - 0.002, zp + 0.09), 0.016, "plastique_rouge", n=10)
    if plafond:
        p.boite(-L / 2, yf, hm, L / 2, P / 2, H, murs)
        p.cylindre(0.0, (yi0 + yi1) / 2, hm - 0.012, hm, 0.10, "emissif_blanc", n=20)
    return p, xd


def creer_salle_eau(largeur=1.20, profondeur=1.50, hauteur=2.05, plafond=False, murs="cloison_creme",
                    interieur="stratifie_blanc", sol="lino_gris", porte_x=None, cote_douche="+X"):
    """Module sanitaire préfabriqué de cabine (≈ 1,0 x 1,2 à 1,4 x 1,8 m) : panneaux sandwich (teinte cabine dehors,
    stratifié blanc dedans), sol surélevé de 0,12 m, porte de 0,60 m en façade -Y (béquille, voyant, grille de
    ventilation, chambranle), WC suspendu, lavabo à vasque et mitigeur, miroir éclairé, douche vitrée à receveur
    et barre de douche. Disposition automatique : douche au fond si le module est profond, sinon sur le côté
    cote_douche ('+X' ou '-X'). porte_x : position de la porte (par défaut hors douche), recopiée dans la propriété
    « porte_x ». plafond=False laisse voir l'intérieur d'en haut (vue éclatée des ponts)."""
    p, xd = _piece_salle_eau(largeur, profondeur, hauteur, plafond, murs, interieur, sol, porte_x, cote_douche)
    o = p.objet()
    o["porte_x"] = round(xd, 3)
    return o


# ------------------------------------------------------------------ fenêtre
def _piece_hublot(largeur=1.40, profondeur=0.14, largeur_vitre=0.95, hauteur_vitre=0.75, hauteur_centre=1.15,
                  forme="rectangulaire", rideaux="ouverts", tissu="tissu_bleu_marine", habillage="stratifie_blanc",
                  tablette=True):
    L, P, zc = largeur, profondeur, hauteur_centre
    p = _piece("Hublot de cabine")
    ym = P / 2                                    # plan de la cloison (bordé)
    b = 0.06                                      # largeur de l'habillage
    if forme == "rond":
        r = min(largeur_vitre, hauteur_vitre) / 2
        ouv = _cercle(0, zc, r, 32)
        ext = _cercle(0, zc, r + b, 32)
        dormant = _cercle(0, zc, r - 0.002, 32)
        jour = _cercle(0, zc, r - 0.035, 32)
        vitre = _cercle(0, zc, r - 0.02, 32)
        demi_l = demi_h = r
    else:
        lv, hv = largeur_vitre, hauteur_vitre
        rr = min(0.12, 0.3 * min(lv, hv))
        ouv = _rect_arrondi(0, zc, lv, hv, rr, 4)
        ext = _rect_arrondi(0, zc, lv + 2 * b, hv + 2 * b, rr + b, 4)
        dormant = _rect_arrondi(0, zc, lv - 0.004, hv - 0.004, rr - 0.002, 4)
        jour = _rect_arrondi(0, zc, lv - 0.07, hv - 0.07, rr - 0.035, 4)
        vitre = _rect_arrondi(0, zc, lv - 0.04, hv - 0.04, rr - 0.02, 4)
        demi_l, demi_h = lv / 2, hv / 2
    _cadre_xz(p, ext, ouv, ym - 0.025, ym, habillage)
    _cadre_xz(p, dormant, jour, ym - 0.016, ym - 0.002, "aluminium")
    _plaque_xz(p, vitre, ym - 0.011, ym - 0.005, "verre")
    z_bas = zc - demi_h - b
    if forme == "rond":  # papillons de serrage
        for k in range(4):
            a = math.radians(45 + 90 * k)
            x, z = (r + b / 2) * math.cos(a), zc + (r + b / 2) * math.sin(a)
            p.cylindre_axe((x, ym - 0.025, z), (x, ym - 0.05, z), 0.010, "chrome", n=8)
            p.boite_c(x, ym - 0.05, z, 0.05, 0.012, 0.014, "chrome", biseau=0.004, segments=1, rz=0.0)
        z_bas -= 0.08
    elif tablette:
        lt = min(L / 2, demi_l + b + 0.03)
        p.boite(-lt, ym - 0.12, z_bas - 0.025, lt, ym, z_bas, "bois_clair", biseau=0.008, segments=2)
    if rideaux in ("ouverts", "fermes"):
        z_rail = zc + demi_h + b + 0.08
        p.boite(-L / 2 + 0.01, ym - 0.085, z_rail, L / 2 - 0.01, ym - 0.06, z_rail + 0.025, "aluminium", biseau=0.004, segments=1)
        for sx in (-1, 1):
            x = sx * (L / 2 - 0.07)
            p.boite(x - 0.012, ym - 0.06, z_rail + 0.003, x + 0.012, ym, z_rail + 0.022, "aluminium")
        z0, z1 = z_bas + 0.005, z_rail - 0.004
        y_dos = ym - 0.04
        if rideaux == "ouverts":
            wb = max(0.14, min(0.32, (L - 2 * demi_l) / 2 + 0.06))
            for sx in (-1, 1):
                p.prisme(_section_rideau(sx * (L / 2 - 0.015), sx * (L / 2 - 0.015 - wb), y_dos, 0.045, 4, 0.012), z0, z1, tissu)
        else:
            for sx in (-1, 1):
                w = L / 2 - 0.02
                p.prisme(_section_rideau(sx * 0.004, sx * (L / 2 - 0.015), y_dos, 0.03, max(3, round(w / 0.09)), 0.010), z0, z1, tissu)
    return p


def creer_hublot_cabine(largeur=1.40, profondeur=0.14, largeur_vitre=0.95, hauteur_vitre=0.75, hauteur_centre=1.15,
                        forme="rectangulaire", rideaux="ouverts", tissu="tissu_bleu_marine", habillage="stratifie_blanc",
                        tablette=True):
    """Fenêtre de cabine vue de l'intérieur, contre la cloison en +Y : habillage moulé à coins arrondis, dormant
    aluminium, vitrage, tablette d'appui, tringle et rideaux plissés ('ouverts', 'fermes' ou 'aucun').
    Par défaut la baie de 0,95 x 0,75 m centrée à 1,15 m des fenêtres du bordé (construire_navire.py) ;
    forme='rond' : hublot circulaire de diamètre min(largeur_vitre, hauteur_vitre) à papillons de serrage."""
    return _piece_hublot(largeur, profondeur, largeur_vitre, hauteur_vitre, hauteur_centre, forme, rideaux, tissu,
                         habillage, tablette).objet()


# ------------------------------------------------------------------ cabine complète
def creer_cabine_type(largeur=2.40, profondeur=3.40, hauteur=2.10, couchettes=2, exterieure=False, cote_porte="-Y",
                      cote_salle_eau="+X", lit_double=False, couverture="couverture_bleue", bois="bois_clair"):
    """Aménagement d'une cabine pour une surface intérieure largeur x profondeur (entre les cloisons du plan ;
    hauteur = hauteur libre sous plafond). La porte de la cabine est dans la cloison cote_porte ('-Y' ou '+Y') ;
    la salle d'eau occupe l'angle côté porte et côté cote_salle_eau ('+X' ou '-X') ; les lits suivent les cloisons.
    Disposition choisie selon la place (propriété « disposition » de l'objet) :
    - deux_murs (profondeur >= 3,0 m environ) : deux lits le long des cloisons latérales, couchettes hautes
      rabattables au-dessus si couchettes > 2, armoire dans l'entrée face à la salle d'eau (entre les têtes de lit
      si l'entrée est trop étroite), coiffeuse entre les têtes de lit (chevet sous la fenêtre si extérieure) ;
    - un_mur (2,7 à 3,0 m) : un lit le long d'une cloison, couchette haute au-dessus, armoire et bureau en face ;
    - transversale (moins de 2,7 m) : lit le long de la cloison du fond, couchette haute au-dessus, armoire
      dos à la cloison de la porte ou contre la cloison latérale au-delà de la porte ;
    - double (lit_double=True, couchettes <= 2, profondeur >= 3,1 m) : lit double tête au fond, chevets.
    exterieure=True ajoute la fenêtre au centre de la cloison du fond (opposée à la porte), comme sur le bordé.
    Propriétés de l'objet : porte_x (centre de la baie de porte à ouvrir dans la cloison cote_porte, repère de
    l'objet), porte_largeur, cote_porte, disposition, couchettes_placees, notes (ce qui n'a pas trouvé sa place)."""
    s_final = 1 if cote_salle_eau == "+X" else -1
    s = s_final if cote_porte == "-Y" else -s_final      # côté de la salle d'eau, porte ramenée en -Y
    j = JEU
    xb, ya, yb = largeur / 2 - j, -profondeur / 2 + j, profondeur / 2 - j
    LU, PU = 2 * xb, yb - ya                              # dimensions utiles
    cab = _piece("Cabine type")
    notes = []
    z_haute = min(1.40, hauteur - 0.55)                   # dessus du matelas des couchettes hautes
    p_couchette = 0.04 + LARGEUR_COUCHETTE + 0.15         # profondeur avec le pied de l'échelle
    t_tete = 0.62 if exterieure else 0.90                 # tête de lit sous l'appui de fenêtre
    h_sdb, h_arm, h_bur = min(2.05, hauteur - 0.02), min(2.00, hauteur - 0.05), min(1.85, hauteur - 0.10)
    douche = "+X" if s > 0 else "-X"                      # douche côté cloison de la porte une fois tournée
    retrait = 0.13 if exterieure else 0.0                 # couchettes hautes écartées de la fenêtre
    hublot = dict(largeur=min(1.40, LU), rideaux="ouverts", tablette=True)

    def lit_simple(x, y, rz, tiroirs, larg=LARGEUR_LIT, longueur=LONGUEUR_LIT):
        _poser(cab, _piece_lit("Lit", larg, longueur, t_tete, 0.45, 1, couverture, bois, "tissu_bleu_marine",
                               tiroirs, True), x, y, rz)

    def couchette_haute(x, y, rz, cote_echelle, longueur=LONGUEUR_COUCHETTE):
        _poser(cab, _piece_couchette(longueur, None, z_haute, LARGEUR_COUCHETTE, True, True, cote_echelle, False,
                                     couverture), x, y, rz)

    def salle_eau(sx, sy):
        """Salle d'eau dans l'angle porte / côté s, sa porte donnant sur l'entrée (vers -s)."""
        sdb, _ = _piece_salle_eau(sy, sx, h_sdb, cote_douche=douche)
        _poser(cab, sdb, s * (xb - sx / 2), ya + sy / 2, -90.0 * s)
        return s * (xb - sx)                              # abscisse de sa façade

    double = lit_double and couchettes <= 2
    if double and not (PU - 2.00 >= 1.05 and LU >= 1.40 + 0.60):
        double = False
        notes.append("lit double impossible ici : lits simples")
    vd = PU - LONGUEUR_LIT                                # profondeur libre devant le pied des lits
    if double:
        disposition = "double"
    elif vd >= 1.05 and LU >= 2 * 0.70 + 0.55:
        disposition = "deux_murs"
    elif vd >= 0.75 and LU >= 0.70 + 0.60 + 1.0:
        disposition = "un_mur"
    else:
        disposition = "transversale"
    places = 0

    if disposition in ("deux_murs", "double"):
        wb = max(0.70, min(LARGEUR_LIT, (LU - 0.60) / 2))
        haut = disposition == "deux_murs" and couchettes > 2
        fond = yb - (2.00 if double else LONGUEUR_LIT)    # pied du ou des lits
        if haut:
            fond = min(fond, yb - retrait - LONGUEUR_COUCHETTE)
        vest = fond - 0.02 - ya                           # profondeur de l'entrée
        ad = min(0.58, LU - 1.0 - PASSAGE_PORTE)          # profondeur d'armoire possible
        sx = max(1.0, min(1.30, LU - PASSAGE_PORTE - (ad if ad >= 0.45 else 0.0)))
        x_sdb = salle_eau(sx, max(1.0, min(1.45, vest)))
        x_arm = -s * xb
        armoire_au_fond = False
        if ad >= 0.45 and vest >= 0.62:                    # armoire contre la cloison latérale opposée
            aw = 1.00 if (couchettes > 2 and vest >= 1.02) else 0.60
            _poser(cab, _piece_armoire(aw, ad, h_arm, 2 if aw > 0.9 else 1, bois=bois), -s * (xb - ad / 2), ya + aw / 2, 90.0 * s)
            x_arm = -s * (xb - ad)
        elif not exterieure and not double and LU - 2 * wb >= 0.52:
            armoire_au_fond = True                         # entre les têtes de lit, à la place de la coiffeuse
        else:
            notes.append("armoire omise : entrée trop étroite")
        porte_x = (x_arm + x_sdb) / 2
        if double:
            ld = 1.40
            xl = 0.0 if (LU - ld) / 2 >= 0.42 else -s * (xb - ld / 2)
            _poser(cab, _piece_lit("Lit double", ld, 2.00, t_tete if exterieure else 1.05, 0.50, 2, couverture,
                                   "bois_moyen", "tissu_bleu_marine", None, True), xl, yb - 1.00)
            for c in (-1, 1):
                libre = xb - c * xl - ld / 2               # entre le flanc du lit et la cloison
                if libre >= 0.38:
                    tw = min(0.45, libre - 0.02)
                    _poser(cab, _piece_chevet(tw, 0.35, 0.55, bois), c * (xb - tw / 2), yb - 0.175)
            places = 2
        else:
            for c in (-s, s)[:min(2, couchettes)]:
                lit_simple(c * (xb - wb / 2), yb - LONGUEUR_LIT / 2, 0.0, "-X" if c > 0 else "+X", wb)
                places += 1
            if haut:
                for c in (-s, s)[:couchettes - 2]:
                    couchette_haute(c * (xb - p_couchette / 2), yb - retrait - LONGUEUR_COUCHETTE / 2, -90.0 * c,
                                    "+X" if c > 0 else "-X")
                    places += 1
            gap = LU - 2 * wb                              # entre les têtes de lit
            if armoire_au_fond:
                aw = min(0.60, gap - 0.02)
                _poser(cab, _piece_armoire(aw, 0.58, h_arm, 1, bois=bois), 0.0, yb - 0.29)
            elif exterieure and gap >= 0.36:
                _poser(cab, _piece_chevet(min(0.50, gap - 0.04), 0.35, 0.55, bois), 0.0, yb - 0.175)
            elif not exterieure and gap >= 0.55:
                _poser(cab, _piece_bureau(gap - 0.02, 0.42, h_bur, 0.75, False, True, False, bois), 0.0, yb - 0.21)

    elif disposition == "un_mur":
        wb = max(0.70, min(LARGEUR_LIT, LU - 0.60 - 1.0))
        lit_simple(-s * (xb - wb / 2), yb - LONGUEUR_LIT / 2, 0.0, "+X" if s > 0 else "-X", wb)
        places = 1
        if couchettes > 1:
            couchette_haute(-s * (xb - p_couchette / 2), yb - retrait - LONGUEUR_COUCHETTE / 2, 90.0 * s,
                            "-X" if s > 0 else "+X")
            places = 2
        sx = max(1.0, min(1.25, LU - wb - 0.60))
        sy = max(1.0, min(1.45, PU - 1.30))
        x_sdb = salle_eau(sx, sy)
        porte_x = (-s * xb + x_sdb) / 2
        # armoire puis bureau contre la cloison côté salle d'eau, au-delà de celle-ci
        prof = min(0.58, LU - wb - 0.60)
        y0 = ya + sy + 0.02
        if prof >= 0.45 and yb - y0 >= 0.62:
            _poser(cab, _piece_armoire(0.60, prof, h_arm, 1, bois=bois), s * (xb - prof / 2), y0 + 0.30, -90.0 * s)
            y0 += 0.62
        else:
            notes.append("armoire omise : place insuffisante")
        if yb - y0 >= 0.60:
            bw, bp = min(1.00, yb - y0), min(0.48, prof)
            _poser(cab, _piece_bureau(bw, bp, h_bur, 0.75, True, True, False, bois), s * (xb - bp / 2), yb - bw / 2, -90.0 * s)
            hublot["largeur"] = min(hublot["largeur"], 2 * (xb - bp) - 0.02)

    else:  # transversale : lit le long de la cloison du fond, tête côté opposé à la salle d'eau
        wb = LARGEUR_LIT
        lb = min(LONGUEUR_LIT, LU)
        if lb < LONGUEUR_LIT:
            notes.append("cabine plus étroite qu'un lit : lit raccourci")
        xl = -s * (xb - lb / 2)
        lit_simple(xl, yb - wb / 2, 90.0 * s, "-X" if s > 0 else "+X", wb, lb)
        places = 1
        avant = yb - wb                                    # devant du lit
        if couchettes > 1:
            couchette_haute(xl, yb - p_couchette / 2, 0.0, "+X" if s > 0 else "-X", min(LONGUEUR_COUCHETTE, lb))
            places = 2
            avant = yb - p_couchette                       # pied de l'échelle
            hublot.update(rideaux="aucun", tablette=False)  # la couchette passe devant la fenêtre
        # armoire dos à la cloison de la porte (A) ou contre la cloison latérale au-delà de la porte (B)
        arm_a = LU - 1.0 - PASSAGE_PORTE >= 0.45 and avant - ya - 0.60 >= 0.40
        arm_b = not arm_a and LU - 1.0 - 0.60 >= 0.45 and avant - 0.02 - ya >= PASSAGE_PORTE + 0.62
        reserve = 0.45 if arm_a else (min(0.58, LU - 1.0 - 0.60) if arm_b else 0.0)
        sx = max(1.0, min(1.25, LU - (PASSAGE_PORTE if arm_a or not arm_b else 0.60) - reserve))
        sy = max(1.0, min(1.45, avant - 0.02 - ya))
        x_sdb = salle_eau(sx, sy)
        porte_x = (-s * xb + x_sdb) / 2
        if arm_a:
            aw, ad = min(0.60, LU - sx - PASSAGE_PORTE), min(0.58, avant - ya - 0.60)
            _poser(cab, _piece_armoire(aw, ad, h_arm, 1, bois=bois), -s * (xb - aw / 2), ya + ad / 2, 180.0)
            porte_x = (-s * (xb - aw) + x_sdb) / 2
        elif arm_b:
            ad = min(0.58, LU - sx - 0.60)
            _poser(cab, _piece_armoire(0.60, ad, h_arm, 1, bois=bois), -s * (xb - ad / 2), avant - 0.02 - 0.30, 90.0 * s)
        else:
            notes.append("armoire omise : place insuffisante")
        if LU - lb >= 0.38:                                # chevet au pied du lit, contre le fond
            tw = min(0.45, LU - lb - 0.02)
            _poser(cab, _piece_chevet(tw, 0.35, 0.55, bois), s * (xb - tw / 2), yb - 0.175)

    if exterieure:
        _poser(cab, _piece_hublot(hublot["largeur"], 0.14, 0.95, 0.75, 1.15, "rectangulaire", hublot["rideaux"],
                                  "tissu_bleu_marine", "stratifie_blanc", hublot["tablette"]), 0.0, yb - 0.07)
    if places < couchettes:
        notes.append(f"{couchettes - places} couchette(s) non placée(s) : place insuffisante")

    if cote_porte == "+Y":
        final = _piece("Cabine type")
        final.ajouter(cab, rot_z(180.0))
        cab, porte_x = final, -porte_x
    o = cab.objet()
    o["porte_x"] = round(porte_x, 3)
    o["porte_largeur"] = PASSAGE_PORTE
    o["cote_porte"] = cote_porte
    o["disposition"] = disposition
    o["couchettes_placees"] = places
    o["notes"] = " ; ".join(notes)
    return o


CATALOGUE = {
    "lit_simple": creer_lit_simple,
    "lit_double": creer_lit_double,
    "lit_superpose": creer_lit_superpose,
    "couchette_rabattable": creer_couchette_rabattable,
    "armoire": creer_armoire,
    "bureau_cabine": creer_bureau_cabine,
    "table_chevet": creer_table_chevet,
    "salle_eau": creer_salle_eau,
    "hublot_cabine": creer_hublot_cabine,
    "cabine_type": creer_cabine_type,
}

VARIANTES = [
    ("lit_simple", {}),
    ("lit_simple", {"largeur": 0.90, "profondeur": 2.00, "tiroirs": None, "couverture": "tissu_gris", "tete": "tissu_gris_clair"}),
    ("lit_double", {}),
    ("lit_double", {"largeur": 1.60, "profondeur": 2.05, "tete": "cuir_brun"}),
    ("lit_superpose", {}),
    ("couchette_rabattable", {}),
    ("couchette_rabattable", {"ouverte": True}),
    ("armoire", {}),
    ("armoire", {"portes": 2}),
    ("armoire", {"portes": 2, "ouverture": 105.0}),
    ("bureau_cabine", {}),
    ("bureau_cabine", {"largeur": 1.20, "television": True}),
    ("table_chevet", {}),
    ("salle_eau", {}),
    ("salle_eau", {"largeur": 1.0, "profondeur": 1.2}),
    ("salle_eau", {"largeur": 1.45, "profondeur": 1.05}),
    ("salle_eau", {"largeur": 1.40, "profondeur": 1.80, "plafond": True}),
    ("hublot_cabine", {}),
    ("hublot_cabine", {"rideaux": "fermes"}),
    ("hublot_cabine", {"forme": "rond", "largeur_vitre": 0.45, "hauteur_vitre": 0.45, "rideaux": "aucun", "largeur": 0.62}),
    ("cabine_type", {}),
    ("cabine_type", {"largeur": 2.40, "profondeur": 4.10, "couchettes": 4, "exterieure": True}),
    ("cabine_type", {"largeur": 2.40, "profondeur": 2.75}),
    ("cabine_type", {"largeur": 2.40, "profondeur": 2.30, "exterieure": True, "cote_porte": "+Y"}),
    ("cabine_type", {"largeur": 3.20, "profondeur": 3.70, "exterieure": True, "lit_double": True}),
]
