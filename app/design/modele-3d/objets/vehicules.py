"""Véhicules des garages du Mega Serena (illustratifs, sans marque ni logo).

Objets :
- voiture : citadine, compacte, berline, break ou SUV ; carrosserie lissée par loft de sections avec passages de roue
  découpés, pavillon vitré posé sur la ceinture, 4 roues (pneu + jante à 5 branches), phares et feux qui épousent
  les coins, calandre, plaques vierges, rétroviseurs (dépliés ou rabattus), poignées, barres de toit (break, SUV) ;
- camionnette : fourgon utilitaire tôlé (type L2H2), porte latérale coulissante, portes arrière battantes ;
- camping_car : profilé sur base fourgon, cellule blanche, baies teintées, porte d'entrée, store banne, lanterneaux,
  échelle arrière ;
- tracteur_routier : tracteur 4x2 à cabine avancée haute, châssis, réservoir, sellette, roues arrière jumelées ;
- semi_remorque : remorque bâchée 13,60 m (rideaux coulissants, essieux tridem, béquilles) attelée à un tracteur
  ou seule sur ses béquilles ;
- moto : routière (cadre, fourche, réservoir, selle, moteur, échappement, disques de frein), droite comme sanglée
  sur le pont garage ;
- autocar : car de tourisme 12 m (2 essieux) ou 13 m et plus (3 essieux), bandeau vitré continu, soutes à bagages,
  rétroviseurs « oreilles de lapin ».

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, avant du véhicule vers -Y, mètres.
Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2], rétroviseurs compris : le constructeur
passe des paramètres, il ne met jamais à l'échelle. Une empreinte étroite rabat d'abord les rétroviseurs.
Gauche du véhicule (côté conducteur) = +X, droite (portes de service, porte d'entrée) = -X.

Cotes de référence (hors rétroviseurs) : citadine 3,70 x 1,70 x 1,50 ; compacte 4,30 x 1,80 x 1,46 ;
berline 4,70 x 1,85 x 1,45 ; break 4,75 x 1,85 x 1,50 ; SUV 4,60 x 1,90 x 1,70 ; fourgon 5,40 x 2,05 x 2,52 ;
camping-car 7,00 x 2,30 x 2,95 ; tracteur 5,80 x 2,49 x 3,90 ; ensemble articulé 16,50 x 2,55 x 4,00 ;
moto 2,15 x 0,82 x 1,20 ; autocar 12,20 x 2,55 x 3,70. Pneus : 185/65 R15 (citadine) à 385/65 R22.5 (remorque).
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import bmesh
from mathutils import Vector
from construction import Piece, rot_x, rot_y, rot_z, translation
from materiaux import CARROSSERIES

ANGLE_LISSE = 40.0


# ================================================================== profils et stations
def _pchip(pts, x):
    """Interpolation cubique monotone (sans dépassement) d'une suite de points (d, valeur)."""
    n = len(pts)
    xs = [q[0] for q in pts]
    ys = [q[1] for q in pts]
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    k = 0
    while k < n - 2 and x > xs[k + 1]:
        k += 1
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    dl = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]

    def pente(i):
        if i == 0:
            return dl[0]
        if i == n - 1:
            return dl[-1]
        if dl[i - 1] * dl[i] <= 0:
            return 0.0
        w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
        return (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i])

    m0, m1 = pente(k), pente(k + 1)
    t = (x - xs[k]) / h[k]
    t2, t3 = t * t, t * t * t
    return ((2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * h[k] * m0
            + (-2 * t3 + 3 * t2) * ys[k + 1] + (t3 - t2) * h[k] * m1)


def _profil(*troncons):
    """Courbe lisse par tronçons : chaque tronçon [(d, valeur), ...] est interpolé sans dépassement ;
    la jonction de deux tronçons reste un angle vif (pied de pare-brise, arête de pavillon)."""
    def f(d):
        for t in troncons:
            if d <= t[-1][0] + 1e-9:
                return _pchip(t, d)
        return _pchip(troncons[-1], d)
    return f


def _echelle(troncons, sx, sz):
    return [[(d * sx, z * sz) for d, z in t] for t in troncons]


def _plan(d, L, demi, coin_av, coin_ar):
    """Demi-largeur vue de dessus : flancs droits, coins avant et arrière en quart d'ellipse (rx en X, ry en Y)."""
    rx, ry = coin_av
    if d < ry:
        e = (ry - d) / ry
        return demi - rx + rx * math.sqrt(max(0.0, 1 - e * e))
    rx, ry = coin_ar
    if L - d < ry:
        e = (ry - (L - d)) / ry
        return demi - rx + rx * math.sqrt(max(0.0, 1 - e * e))
    return demi


def _st_coin(ry, depart, sens, n=4):
    """Stations qui échantillonnent un coin arrondi en plan (pas angulaire régulier)."""
    return [depart + sens * ry * (1 - math.cos(0.5 * math.pi * k / n)) for k in range(n + 1)]


def _st_passage(ya, Ra, n=8, zc=None, z_min=None):
    """Stations d'un passage de roue (axe en ya, rayon Ra, centre à la hauteur zc) : arc échantillonné à pas
    angulaire régulier + bords verticaux. Si le bas de caisse z_min est plus haut que l'axe, l'arc est coupé là."""
    t0 = math.asin(min(0.95, (z_min - zc) / Ra)) if (z_min is not None and z_min > zc) else 0.0
    st = [ya - Ra * math.cos(t0 + (math.pi - 2 * t0) * k / n) for k in range(n + 1)]
    e = Ra * math.cos(t0) + 0.012
    return st + [ya - e, ya + e]


def _h_passage(d, roues, zb):
    """Hauteur du passage de roue à la station d (None hors passage) ; roues = [(ya, Ra, zc), ...]."""
    for ya, Ra, zc in roues:
        dy = d - ya
        if abs(dy) <= Ra + 1e-6:
            ha = zc + math.sqrt(max(0.0, Ra * Ra - dy * dy))
            if ha >= zb + 0.03:
                return ha
    return None


def _stations(obligatoires, souhaitees=(), pas_max=0.4, ecart=0.06):
    """Stations triées : les obligatoires toujours, les souhaitées si elles ne serrent pas les autres,
    puis des stations intermédiaires pour qu'aucun intervalle ne dépasse pas_max."""
    st = []
    for s in sorted(obligatoires):
        if not st or s - st[-1] > 0.004:
            st.append(s)
    for s in sorted(souhaitees):
        if all(abs(s - t) >= ecart for t in st):
            st.append(s)
            st.sort()
    res = [st[0]]
    for s in st[1:]:
        g = s - res[-1]
        if g > pas_max:
            k = math.ceil(g / pas_max)
            a = res[-1]
            res += [a + g * i / k for i in range(1, k)]
        res.append(s)
    return res


def _dans(d, plages):
    return any(a <= d <= b for a, b in plages)


# ================================================================== coque (loft de sections)
def _borner(niv, lo, hi):
    """Niveaux de flanc ramenés strictement dans ]lo, hi[, dans l'ordre."""
    n = len(niv)
    if n == 0:
        return []
    eps = min(0.012, (hi - lo) / (n + 1))
    res = [min(max(z, lo + (k + 1) * eps), hi - (n - k) * eps) for k, z in enumerate(niv)]
    for k in range(1, n):
        res[k] = max(res[k], res[k - 1] + 0.5 * eps)
    return res


def _anneau(hw, zb, zt, r_b, r_t, bombe, niveaux, xi=None, ha=None):
    """Demi-section droite (x >= 0) d'une coque, du milieu du dessous au milieu du dessus.
    hw(z) : demi-largeur à la hauteur z ; zb, zt : bas et haut (arête du dessus) ; r_b, r_t : congés bas et haut ;
    bombe : flèche du dessus au milieu ; niveaux : hauteurs des lignes de flanc (vitrages, feux, baguettes) ;
    xi : paroi intérieure des passages de roue (None = pas de passage) ; ha : hauteur du passage à cette station.
    Renvoie les points (x, z) et l'étiquette de chaque segment (fond, passage, coin_bas, cote0..n, coin, dessus)."""
    pts = [(0.0, zb)]
    lab = []
    if xi is None:
        if r_b > 0:
            pts += [(hw(zb) - r_b, zb), (hw(zb + r_b), zb + r_b)]
            lab += ["fond", "coin_bas"]
        else:
            pts.append((hw(zb), zb))
            lab.append("fond")
    else:
        xb = hw(zb)
        xi = min(xi, 0.55 * xb)
        if ha is None:
            pts += [(xi, zb), (xi + 0.4 * (xb - r_b - xi), zb), (xb - r_b, zb), (hw(zb + r_b), zb + r_b)]
        else:
            ha = min(ha, zt - r_t - 0.06)
            xa = hw(ha)
            pts += [(xi, zb), (xi, ha), (xa - 0.02, ha), (xa, ha + 0.02)]
        lab += ["fond", "passage", "passage", "coin_bas"]
    z_bas = pts[-1][1]
    r_t = max(0.004, min(r_t, 0.4 * (zt - z_bas)))
    z0 = zt - r_t
    nv = _borner(niveaux, z_bas, z0)
    for k, z in enumerate(nv):
        pts.append((hw(z), z))
        lab.append(f"cote{k}")
    lab.append(f"cote{len(nv)}")
    x0 = hw(z0)
    c = math.sqrt(0.5)
    pts += [(x0, z0), (x0 - r_t * (1 - c), z0 + r_t * c), (x0 - r_t, zt)]
    lab += ["coin", "coin"]
    pts.append((0.0, zt + bombe))
    lab.append("dessus")
    return pts, lab


def _coque(p, stations, section, matiere, mat_avant, mat_arriere, lisse=True):
    """Loft fermé de sections symétriques le long de Y, un matériau par face.
    section(y) -> (demi-section droite, étiquettes) ; matiere(étiquette, y, x, z) -> nom de matériau.
    Les deux bouts sont fermés par des faces planes (bouclier avant, face arrière), en ombrage plat."""
    anneaux, labs = [], None
    for y in stations:
        pts, lab = section(y)
        ring = pts + [(-x, z) for x, z in reversed(pts[1:-1])]
        if labs is None:
            labs = lab + lab[::-1]
        anneaux.append([Vector((x, y, z)) for x, z in ring])
    tmp = bmesh.new()
    mats = []

    def im(m):
        if m not in mats:
            mats.append(m)
        return mats.index(m)

    V = [[tmp.verts.new(q) for q in a] for a in anneaux]
    n = len(V[0])
    for i in range(len(V) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            quad = [V[i][j], V[i][j2], V[i + 1][j2], V[i + 1][j]]
            c = sum((v.co for v in quad), Vector()) / 4
            try:
                f = tmp.faces.new(quad)
            except ValueError:
                continue
            f.material_index = im(matiere(labs[j], c.y, c.x, c.z))
            f.smooth = lisse
    for ring, m in ((V[0], mat_avant), (V[-1], mat_arriere)):
        if m:
            f = tmp.faces.new(ring)
            f.material_index = im(m)
            f.smooth = False
    bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
    vm = {v: p.bm.verts.new(v.co) for v in tmp.verts}
    for f in tmp.faces:
        nf = p.bm.faces.new([vm[v] for v in f.verts])
        nf.material_index = p._index(mats[f.material_index])
        nf.smooth = f.smooth
    tmp.free()


# ================================================================== roues
def _tore(p, profil, mat, n, transfo):
    """Profil fermé (r, z) tourné autour de l'axe local Z (pneus, jantes, enjoliveurs)."""
    sections = []
    for k in range(n + 1):
        a = 2 * math.pi * k / n
        sections.append([(r * math.cos(a), r * math.sin(a), z) for r, z in profil])
    p.loft(sections, mat, ferme=True, capuchons=False, transfo=transfo)


def _disque(p, r, z, mat, n, transfo):
    """Disque plein tourné vers +Z local."""
    p.quad([(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z) for k in range(n)], mat,
           transfo=transfo, lisse=False)


def _pneu(p, R, l, rj, T, n):
    h = l / 2
    e = min(0.045, 0.14 * l)
    # côté intérieur simplifié (jamais vu), flanc extérieur bombé avec épaulement
    _tore(p, [(rj, -h + 0.012), (R - 0.01, -h), (R, h - 2 * e), (R - 0.006, h - 0.8 * e), (R - 0.045, h),
              (rj, h - 0.012)], "pneu", n, T)


def _roue(p, cx, cy, R, l, cote, jante="alliage", n=14, rj=None, jumelee=False, couleur_jante=None):
    """Roue complète, axe selon X, face extérieure du côté `cote` (+1 : +X, -1 : -X), posée sur Z = 0.
    jante : alliage (5 branches), acier (voile embouti + enjoliveur), poids_lourd (voile à trous, moyeu saillant)."""
    rj = rj or 0.68 * R
    h = l / 2
    if jumelee:  # deux pneus côte à côte, l = largeur d'un pneu
        ecart = l + 0.03
        _pneu(p, R, l, rj, translation(cx - cote * ecart / 2, cy, R) @ rot_y(90 * cote), n)
        cx = cx + cote * ecart / 2
    T = translation(cx, cy, R) @ rot_y(90 * cote)
    _pneu(p, R, l, rj, T, n)
    if jante == "alliage":
        _disque(p, rj + 0.003, h - 0.045, "metal_noir", n, T)
        _tore(p, [(rj - 0.03, h - 0.035), (rj + 0.004, h - 0.035), (rj + 0.004, h - 0.006)], "jante", n, T)
        for k in range(5):
            p.boite(0.045, -0.017, h - 0.045, rj - 0.02, 0.017, h - 0.014, "jante", transfo=T @ rot_z(72 * k + 18))
        p.cylindre(0, 0, h - 0.045, h - 0.008, 0.06, "jante", n=10, transfo=T)
    elif jante == "acier":
        mat = couleur_jante or "plastique_gris"
        _disque(p, rj + 0.003, h - 0.035, "metal_peint_gris", n, T)
        _tore(p, [(0.05, h - 0.03), (rj + 0.004, h - 0.03), (rj + 0.004, h - 0.008), (rj - 0.035, h - 0.004),
                  (0.06, h + 0.008)], mat, n, T)
        p.cylindre(0, 0, h - 0.01, h + 0.014, 0.06, mat, n=10, transfo=T)
    else:  # poids lourd : voile peint, moyeu et écrous
        mat = couleur_jante or "aluminium"
        _disque(p, rj + 0.003, h - 0.06, "metal_noir", n, T)
        _tore(p, [(rj - 0.06, h - 0.05), (rj + 0.004, h - 0.05), (rj + 0.004, h - 0.012), (rj - 0.05, h - 0.03)],
              mat, n, T)
        _tore(p, [(0.10, h - 0.06), (rj - 0.06, h - 0.06), (rj - 0.06, h - 0.03), (0.10, h - 0.02)], mat, n, T)
        p.cylindre(0, 0, h - 0.06, h + 0.005, 0.10, "metal_noir", n=10, transfo=T)
        p.cylindre(0, 0, h + 0.005, h + 0.03, 0.065, mat, n=10, r_haut=0.05, transfo=T)


# ================================================================== ajustement à l'empreinte
def _facteurs(brut):
    """Facteurs d'échelle par axe à partir des rapports empreinte / cotes réelles : on réduit d'abord tout
    d'un même facteur (le plus contraignant), puis chaque axe peut s'étirer de 5 % au plus pour mieux remplir
    l'empreinte. Les proportions du gabarit sont donc conservées à quelques pour cent près."""
    k = min(1.0, *brut)
    return [k * min(r / k, 1.05) for r in brut]


def _objet_ajuste(p, largeur, profondeur, hauteur):
    """Filet de sécurité : si un véhicule dépasse encore son empreinte, réduction uniforme (sans déformation)
    autour de l'origine au sol, puis création de l'objet."""
    xs = [abs(v.co.x) for v in p.bm.verts]
    ys = [abs(v.co.y) for v in p.bm.verts]
    zs = [v.co.z for v in p.bm.verts]
    k = min(1.0, largeur / (2 * max(xs)), profondeur / (2 * max(ys)), hauteur / max(zs))
    if k < 0.9999:
        bmesh.ops.scale(p.bm, vec=(k, k, k), verts=p.bm.verts)
    return p.objet()


# ================================================================== petits équipements
def _materiau_carrosserie(couleur):
    if couleur not in CARROSSERIES:
        raise ValueError(f"couleur inconnue : {couleur} (choisir parmi {sorted(CARROSSERIES)})")
    return f"carrosserie_{couleur}"


def _retro(p, x_pivot, y, z, cote, longueur, haut, coque, rabattu, prof=0.09, bras=0.05):
    """Rétroviseur : bras court, coque biseautée, miroir à l'arrière (+Y). cote = +1 à gauche (+X), -1 à droite."""
    s = cote
    t = rot_z(75 * s if rabattu else 0, (x_pivot, y, z))
    xa, xb = sorted((x_pivot - 0.01 * s, x_pivot + bras * s))
    p.boite(xa, y - 0.025, z - 0.02, xb, y + 0.025, z + 0.02, "plastique_noir", transfo=t)
    x0, x1 = sorted((x_pivot + bras * s, x_pivot + (bras + longueur) * s))
    p.boite(x0, y - prof / 2, z - 0.35 * haut, x1, y + prof / 2, z + 0.65 * haut, coque, biseau=0.02, segments=1,
            transfo=t)
    ym, zm0, zm1 = y + prof / 2 + 0.002, z - 0.35 * haut + 0.012, z + 0.65 * haut - 0.012
    p.quad([(x1 - 0.012, ym, zm0), (x0 + 0.012, ym, zm0), (x0 + 0.012, ym, zm1), (x1 - 0.012, ym, zm1)], "miroir",
           transfo=t)


def _plaque(p, x, y, z, face, l=0.52, h=0.11):
    """Plaque d'immatriculation vierge (520 x 110 mm) ; face = -1 tournée vers -Y (avant), +1 vers +Y (arrière)."""
    y0, y1 = sorted((y - face * 0.01, y + face * 0.012))
    p.boite(x - l / 2, y0, z - h / 2, x + l / 2, y1, z + h / 2, "plastique_blanc")


def _ligne_flanc(p, hw, y, z0, z1, cote, r=0.006, mat="plastique_noir", n=4, k=4):
    """Joint d'ouvrant vertical posé sur un flanc (x = hw(d, z), y = Y0 + d) entre z0 et z1."""
    pts = [(cote * (hw(y, z) + 0.001), y, z) for z in (z0 + (z1 - z0) * i / k for i in range(k + 1))]
    p.tube(pts, r, mat, n=n)


# ================================================================== voitures
VOITURES = {
    # L, W, H : longueur, largeur hors rétroviseurs, hauteur ; R, lp : rayon et largeur du pneu ; garde : garde au sol
    # d_af, emp : position de l'essieu avant depuis le bouclier, empattement ; coins : (rx, ry) des coins en plan
    # haut : profil de la ceinture (dessus de caisse) en tronçons, bas : profil du dessous
    # serre : pied de pare-brise, haut de pare-brise, fin de pavillon, pied de lunette, montant B, fin de vitre
    #         arrière de porte, vitre de custode (break, SUV), rentré des vitres
    "citadine": dict(
        L=3.70, W=1.70, H=1.50, R=0.300, lp=0.185, rj=0.195, d_af=0.68, emp=2.44, coin_av=(0.40, 0.45),
        coin_ar=(0.30, 0.30),
        haut=[[(0, .62), (.04, .67), (.16, .71), (.42, .75), (.75, .81), (1.05, .87)],
              [(1.05, .87), (2.0, .91), (3.0, .95), (3.40, .97), (3.62, .96), (3.70, .90)]],
        bas=[[(0, .27), (.07, .22), (.20, .17), (.40, .14), (3.30, .14), (3.56, .22), (3.70, .32)]],
        serre=dict(ws0=1.05, ws1=1.82, r1=3.28, rw0=3.60, B=2.18, C=2.92, Q=None, rentre=0.14),
        hayon=True, rails=False, bas_noir=False, joint="plastique_noir"),
    "compacte": dict(
        L=4.30, W=1.80, H=1.46, R=0.316, lp=0.205, rj=0.205, d_af=0.88, emp=2.63, coin_av=(0.42, 0.50),
        coin_ar=(0.32, 0.32),
        haut=[[(0, .63), (.04, .68), (.16, .73), (.45, .77), (.90, .84), (1.30, .90)],
              [(1.30, .90), (2.3, .93), (3.40, .97), (3.98, .99), (4.22, .98), (4.30, .91)]],
        bas=[[(0, .27), (.07, .22), (.22, .17), (.45, .14), (3.85, .14), (4.15, .23), (4.30, .33)]],
        serre=dict(ws0=1.30, ws1=2.12, r1=3.72, rw0=4.20, B=2.58, C=3.40, Q=None, rentre=0.14),
        hayon=True, rails=False, bas_noir=False, joint="plastique_noir"),
    "berline": dict(
        L=4.70, W=1.85, H=1.45, R=0.330, lp=0.225, rj=0.220, d_af=0.90, emp=2.82, coin_av=(0.45, 0.52),
        coin_ar=(0.35, 0.38),
        haut=[[(0, .63), (.04, .68), (.16, .73), (.50, .78), (1.0, .86), (1.45, .92)],
              [(1.45, .92), (2.4, .95), (3.40, .98), (3.88, 1.01), (4.30, 1.03), (4.60, 1.02), (4.68, .97),
               (4.70, .90)]],
        bas=[[(0, .27), (.07, .22), (.22, .17), (.45, .14), (4.25, .14), (4.55, .24), (4.70, .34)]],
        serre=dict(ws0=1.45, ws1=2.32, r1=3.30, rw0=3.92, B=2.78, C=3.48, Q=None, rentre=0.15),
        hayon=False, rails=False, bas_noir=False, joint="chrome"),
    "break": dict(
        L=4.75, W=1.85, H=1.50, R=0.330, lp=0.225, rj=0.220, d_af=0.90, emp=2.82, coin_av=(0.45, 0.52),
        coin_ar=(0.32, 0.30),
        haut=[[(0, .63), (.04, .68), (.16, .73), (.50, .78), (1.0, .86), (1.45, .92)],
              [(1.45, .92), (2.4, .95), (3.40, .98), (4.30, 1.00), (4.66, .99), (4.73, .94), (4.75, .88)]],
        bas=[[(0, .27), (.07, .22), (.22, .17), (.45, .14), (4.30, .14), (4.58, .24), (4.75, .34)]],
        serre=dict(ws0=1.45, ws1=2.32, r1=4.42, rw0=4.68, B=2.78, C=3.48, Q=(3.56, 4.28), rentre=0.14),
        hayon=True, rails=True, bas_noir=False, joint="chrome"),
    "suv": dict(
        L=4.60, W=1.90, H=1.70, R=0.358, lp=0.235, rj=0.235, d_af=0.92, emp=2.70, coin_av=(0.45, 0.50),
        coin_ar=(0.34, 0.32),
        haut=[[(0, .80), (.04, .86), (.16, .91), (.50, .96), (1.0, 1.03), (1.38, 1.08)],
              [(1.38, 1.08), (2.3, 1.10), (3.60, 1.13), (4.30, 1.14), (4.52, 1.12), (4.60, 1.04)]],
        bas=[[(0, .36), (.08, .30), (.25, .24), (.50, .20), (4.10, .20), (4.42, .30), (4.60, .40)]],
        serre=dict(ws0=1.38, ws1=2.18, r1=4.18, rw0=4.48, B=2.62, C=3.40, Q=(3.48, 3.98), rentre=0.13),
        hayon=True, rails=True, bas_noir=True, joint="plastique_noir"),
}


def creer_voiture(gabarit="berline", couleur="gris", largeur=None, profondeur=None, hauteur=None,
                  retroviseurs="auto"):
    """Voiture particulière. largeur / profondeur / hauteur = encombrement total, rétroviseurs et barres de toit
    compris (None = cotes réelles du gabarit). retroviseurs : auto (rabattus si l'empreinte est étroite),
    deplies ou rabattus."""
    G = VOITURES[gabarit]
    carro = _materiau_carrosserie(couleur)
    S_DEP, S_RAB = 0.11, 0.07  # saillie latérale d'un rétroviseur déplié, rabattu
    largeur = largeur or G["W"] + 2 * S_DEP
    profondeur = profondeur or G["L"]
    hauteur = hauteur or G["H"]
    rabattu = retroviseurs == "rabattus" or (retroviseurs == "auto" and largeur < G["W"] + 2 * S_DEP - 1e-6)
    saillie = S_RAB if rabattu else S_DEP
    # caisse : les plaques dépassent de 13 mm à chaque bout
    sx, sw, sz = _facteurs([profondeur / G["L"], (largeur - 2 * saillie) / G["W"], hauteur / G["H"]])
    L, W, H = (G["L"] - 0.026) * sx, G["W"] * sw, G["H"] * sz
    sx = L / G["L"]
    rails = G["rails"]
    p = Piece(f"Voiture {gabarit}", angle_lisse=ANGLE_LISSE)
    Y0 = -L / 2  # y = Y0 + d, d mesuré depuis le bouclier avant

    zt = _profil(*_echelle(G["haut"], sx, sz))
    zb = _profil(*_echelle(G["bas"], sx, sz))
    coin_av = (G["coin_av"][0] * sw, G["coin_av"][1] * sx)
    coin_ar = (G["coin_ar"][0] * sw, G["coin_ar"][1] * sx)
    R = G["R"] * min(1.0, sx, sz, sw)
    lp = G["lp"] * min(1.0, sw)
    rj = G["rj"] * R / G["R"]
    d_af = G["d_af"] * sx
    d_ar = d_af + G["emp"] * sx
    Ra = R + 0.045
    xi = W / 2 - lp - 0.07
    R_T, R_B, BOMBE, Z_LARGE, H_FEU = 0.05, 0.04, 0.03, 0.55 * sz, 0.10

    def hw_corps(d, z):
        base = _plan(d, L, W / 2, coin_av, coin_ar)
        haut, bas = zt(d), zb(d)
        if z >= Z_LARGE:
            t = (z - Z_LARGE) / max(0.05, haut - Z_LARGE)
            return base - 0.04 * t * t
        t = (Z_LARGE - z) / max(0.05, Z_LARGE - bas)
        return base - 0.03 * t * t

    def niveaux(d):
        haut = zt(d)
        return [zb(d) + 0.45 * (haut - zb(d)) if G["bas_noir"] else Z_LARGE - 0.02, haut - R_T - H_FEU]

    def section(y):
        d = y - Y0
        ha = None
        for ya in (d_af, d_ar):
            if abs(d - ya) <= Ra + 1e-6:
                ha = R + math.sqrt(max(0.0, Ra * Ra - (d - ya) ** 2))
        return _anneau(lambda z: hw_corps(d, z), zb(d), zt(d), R_B, R_T, BOMBE, niveaux(d), xi=xi, ha=ha)

    d_phare, d_feu = 0.24 * sx, 0.20 * sx

    def mat_corps(lab, y, x, z):
        d = y - Y0
        if lab in ("fond", "passage"):
            return "plastique_noir"
        if G["bas_noir"] and lab in ("coin_bas", "cote0"):
            return "plastique_noir"
        if lab == "cote2" and d < d_phare:
            return "feu_avant"
        if lab == "cote2" and d > L - d_feu:
            return "feu_arriere"
        return carro

    obl = [0.0, L] + _st_coin(coin_av[1], 0.0, 1) + _st_coin(coin_ar[1], L, -1)
    obl += _st_passage(d_af, Ra) + _st_passage(d_ar, Ra)
    obl += [d_phare - 0.001, L - d_feu + 0.001]
    souh = [d for t in G["haut"] for d, _ in t]
    st = _stations(obl, [d * sx for d in souh], pas_max=0.6, ecart=0.07)
    _coque(p, [Y0 + d for d in st], section, mat_corps, carro, carro)

    # ---------------------------------------------------------------- pavillon vitré
    Sg = {k: (v * sx if isinstance(v, (int, float)) and k != "rentre" else v) for k, v in G["serre"].items()}
    ws0, ws1, r1, rw0, B, C = Sg["ws0"], Sg["ws1"], Sg["r1"], Sg["rw0"], Sg["B"], Sg["C"]
    Q = tuple(q * sx for q in Sg["Q"]) if Sg["Q"] else None
    rentre = Sg["rentre"]
    BOMBE_G, H0 = 0.035, 0.035

    def zb_g(d):
        return zt(d) - 0.006

    z_pav = H - BOMBE_G  # arête de pavillon au plus haut
    z_av = zb_g(ws0) + H0
    z_ar = zb_g(rw0) + H0
    z_rf = z_pav - 0.03
    z_rr = z_pav - (0.035 if G["hayon"] else 0.06)
    dm = ws1 + 0.45 * (r1 - ws1)
    toit = _profil(
        [(ws0, z_av), (0.5 * (ws0 + ws1), 0.5 * (z_av + z_rf) + 0.025), (ws1, z_rf)],
        [(ws1, z_rf), (dm, z_pav), (r1, z_rr)],
        [(r1, z_rr), (0.5 * (r1 + rw0), 0.5 * (z_rr + z_ar) + 0.02), (rw0, z_ar)])

    def hw_g(d, z):
        base = hw_corps(d, zt(d) - R_T) - R_T - 0.012
        return base - rentre * (z - zb_g(d)) / max(0.2, z_pav - zb_g(d))

    def section_g(y):
        d = y - Y0
        return _anneau(lambda z: hw_g(d, z), zb_g(d), toit(d), 0.0, 0.07, BOMBE_G, [zb_g(d) + 0.03])

    vitres = [(ws0 + 0.14 * sx, B - 0.04), (B + 0.04, C)] + ([(Q[0], Q[1])] if Q else [])

    def mat_serre(lab, y, x, z):
        d = y - Y0
        if lab == "fond":
            return "plastique_noir"
        if lab == "cote0":
            return G["joint"]
        if lab == "cote1":
            if _dans(d, vitres):
                return "vitre_vehicule"
            if B - 0.04 <= d <= B + 0.04:
                return "plastique_noir"
            return carro
        if lab == "dessus" and (d < ws1 or d > r1):
            return "vitre_vehicule"
        return carro

    obl_g = [ws0, ws1, r1, rw0, B - 0.04, B + 0.04, C] + [v[0] for v in vitres] + ([Q[0], Q[1]] if Q else [])
    souh_g = [0.5 * (ws0 + ws1), dm, 0.5 * (r1 + rw0), ws0 + 0.3 * (ws1 - ws0), ws0 + 0.7 * (ws1 - ws0)]
    st_g = _stations(obl_g, souh_g, pas_max=0.5, ecart=0.08)
    _coque(p, [Y0 + d for d in st_g], section_g, mat_serre, "plastique_noir", "plastique_noir")

    # ---------------------------------------------------------------- roues
    xr = W / 2 - lp / 2 - 0.025
    for ya in (d_af, d_ar):
        for s in (1, -1):
            _roue(p, s * xr, Y0 + ya, R, lp, s, "alliage", rj=rj)

    # ---------------------------------------------------------------- bouclier avant : calandre, plaque, phares
    z0, z1 = zb(0), zt(0)
    hw0 = _plan(0, L, W / 2, coin_av, coin_ar)
    zf = z1 - R_T - H_FEU
    # calandre haute entre les phares, entrée d'air basse derrière la plaque
    p.boite(-0.56 * hw0, Y0 - 0.008, zf + 0.012, 0.56 * hw0, Y0 + 0.02, z1 - R_T - 0.005, "plastique_noir")
    p.boite(-0.78 * hw0, Y0 - 0.006, z0 + 0.025, 0.78 * hw0, Y0 + 0.02, z0 + 0.10, "plastique_noir")
    _plaque(p, 0, Y0, z0 + 0.12, -1)
    for s in (1, -1):
        xa, xb = sorted((s * 0.60 * hw0, s * (hw_corps(0, zf) - 0.003)))
        p.boite(xa, Y0 - 0.006, zf, xb, Y0 + 0.02, z1 - R_T, "feu_avant")
    # face arrière : plaque, feux, diffuseur
    z0r, z1r = zb(L), zt(L)
    hwr = _plan(L, L, W / 2, coin_av, coin_ar)
    _plaque(p, 0, Y0 + L, z0r + 0.17, 1)
    zf = z1r - R_T - H_FEU
    for s in (1, -1):
        xa, xb = sorted((s * 0.50 * hwr, s * (hw_corps(L, zf) - 0.003)))
        p.boite(xa, Y0 + L - 0.02, zf, xb, Y0 + L + 0.008, z1r - R_T, "feu_arriere")
    p.boite(-0.8 * hwr, Y0 + L - 0.03, z0r, 0.8 * hwr, Y0 + L + 0.01, z0r + 0.06, "plastique_noir", biseau=0.01,
            segments=1)

    # ---------------------------------------------------------------- rétroviseurs, poignées, barres de toit
    d_m = ws0 + 0.08 * sx
    z_m = zb_g(d_m) + 0.07
    x_p = hw_g(d_m, z_m) - 0.01
    for s in (1, -1):
        _retro(p, s * x_p, Y0 + d_m, z_m, s, W / 2 + S_DEP - x_p - 0.05, 0.12, carro, rabattu)
    # joints de portes : avant de la porte avant, montant B, arrière de la porte arrière
    for d_j in (d_af + Ra + 0.10 * sx, B, C + 0.05 * sx):
        z_j0 = max(zb(d_j) + 0.07, (R + Ra + 0.04) if abs(d_j - d_ar) < Ra + 0.05 else 0.0)
        for s in (1, -1):
            _ligne_flanc(p, lambda y, z: hw_corps(y - Y0, z), Y0 + d_j, z_j0, zb_g(d_j) - 0.01, s, r=0.0045, n=3)
    mat_poignee = "chrome" if G["joint"] == "chrome" else carro
    for d_h in (B - 0.26 * sx, C - 0.22 * sx):
        z_h = zb_g(d_h) - 0.075
        for s in (1, -1):
            xh = hw_corps(d_h, z_h)
            xa, xb = sorted((s * (xh - 0.012), s * (xh + 0.014)))
            p.boite(xa, Y0 + d_h - 0.085, z_h - 0.015, xb, Y0 + d_h + 0.085, z_h + 0.015, mat_poignee)
    if rails:  # barres de toit longitudinales sur pieds
        a, b = ws1 + 0.12 * sx, r1 - 0.05 * sx
        for s in (1, -1):
            pts = []
            for k in range(6):
                d = a + (b - a) * k / 5
                zr = toit(d)
                pts.append((s * (hw_g(d, zr - 0.04) - 0.06), Y0 + d, zr + 0.016))
            p.tube(pts, 0.015, "aluminium", n=4)
            for d in (a, b):
                zr = toit(d)
                xr_ = s * (hw_g(d, zr - 0.04) - 0.06)
                p.boite(xr_ - 0.02, Y0 + d - 0.05, zr - 0.02, xr_ + 0.02, Y0 + d + 0.05, zr + 0.03, "plastique_noir")
    return _objet_ajuste(p, largeur, profondeur, hauteur)


# ================================================================== fourgons (utilitaire, cabine de camping-car)
FOURGON = dict(
    L=5.40, W=2.05, H=2.52, R=0.350, lp=0.225, rj=0.205, d_af=0.93, emp=3.45, coin_av=(0.30, 0.40),
    coin_ar=(0.06, 0.06),
    # face avant verticale (bouclier, calandre, phares) puis capot, pare-brise et pavillon haut (H2)
    haut=[[(0, 1.02), (.04, 1.07), (.25, 1.13), (.80, 1.18)], [(.80, 1.18), (1.18, 1.76), (1.55, 2.24)],
          [(1.55, 2.24), (1.85, 2.44), (2.40, 2.49), (5.30, 2.49), (5.37, 2.46), (5.40, 2.40)]],
    bas=[[(0, .38), (.10, .31), (.30, .24), (.60, .22), (4.90, .25), (5.18, .34), (5.40, .40)]],
    ws0=0.80, ws1=1.55, B=1.90)


def _fourgon(p, Y0, L, W, sx, sz, carro, haut, bas, roues, ws0, ws1, B, d_fin=None, mat_arriere=None,
             r_toit=0.14, rentre=0.07):
    """Caisse de fourgon (face avant verticale, capot court, pare-brise incliné, flancs droits) en un loft.
    roues = [(d_axe, R)] ; d_fin coupe la caisse (cabine de camping-car) ; renvoie zt, zb, hw(d, z)."""
    zt = _profil(*_echelle(haut, sx, sz))
    zb = _profil(*_echelle(bas, sx, sz))
    L_tot = L if d_fin is None else d_fin
    coin_av, coin_ar = (0.30 * W / 2.05, 0.40 * sx), (0.06, 0.06)
    xi = W / 2 - 0.225 - 0.09
    pass_ = [(d, R + 0.055, R) for d, R in roues]
    z_ceint, z_vitre = 1.15 * sz, 1.86 * sz

    def hw(d, z):
        base = _plan(d, L, W / 2, coin_av, coin_ar)
        if z > z_ceint:
            return base - rentre * ((z - z_ceint) / max(0.3, zt(d) - z_ceint)) ** 2
        if z < 0.6:
            return base - 0.015 * ((0.6 - z) / max(0.1, 0.6 - zb(d))) ** 2
        return base

    def r_t(d):  # congé de 7 cm sur le capot, 14 cm au pavillon
        return 0.07 + (r_toit - 0.07) * min(1.0, max(0.0, (d - ws0) / max(0.1, ws1 - ws0)))

    d_avant = 0.36 * sx

    def niveaux(d):
        if d < d_avant:  # coins avant : bouclier noir puis bandeau de phare
            h = zt(d) - r_t(d)
            return [zb(d) + 0.10, zb(d) + 0.24, h - 0.16, h - 0.02]
        return [0.50 * sz, 0.64 * sz, z_ceint, z_vitre]

    def section(y):
        d = y - Y0
        ha = _h_passage(d, pass_, zb(d))
        return _anneau(lambda z: hw(d, z), zb(d), zt(d), 0.05, r_t(d), 0.03, niveaux(d), xi=xi, ha=ha)

    vitre_porte = (ws0 + 0.16 * sx, B - 0.06)

    def matiere(lab, y, x, z):
        d = y - Y0
        if lab in ("fond", "passage"):
            return "plastique_noir"
        if lab == "cote1":
            return "plastique_noir"  # baguette de protection / bouclier
        if d < d_avant and lab in ("coin_bas", "cote0"):
            return "plastique_noir"
        if d > L - 0.30 and lab in ("coin_bas", "cote0"):
            return "plastique_noir"
        if lab == "cote3":
            if d < 0.22 * sx:
                return "feu_avant"
            if vitre_porte[0] <= d <= vitre_porte[1]:
                return "vitre_vehicule"
        if lab == "cote2" and d > L - 0.07 and d_fin is None:
            return "feu_arriere"
        if lab == "dessus" and ws0 <= d <= ws1:
            return "vitre_vehicule"
        if lab == "coin" and ws0 <= d <= ws1:
            return "plastique_noir"
        return carro

    obl = [0.0, L_tot, ws0, ws1, B - 0.06, vitre_porte[0], 0.22 * sx, d_avant] + _st_coin(coin_av[1], 0.0, 1, 3)
    if d_fin is None:
        obl += _st_coin(coin_ar[1], L, -1, 2) + [L - 0.30]
    for d, R in roues:
        obl += _st_passage(d, R + 0.055, 8, R, zb(d) + 0.035)
    souh = [d * sx for t in haut for d, _ in t]
    st = [d for d in _stations(obl, souh, pas_max=0.7, ecart=0.08) if d <= L_tot + 1e-6]
    _coque(p, [Y0 + d for d in st], section, matiere, "plastique_noir", mat_arriere or carro)
    return zt, zb, hw


def _face_avant_fourgon(p, Y0, zt, zb, hw, L, W, sx):
    """Bouclier noir, calandre, phares, plaque avant d'un fourgon."""
    z0, z1 = zb(0), zt(0)
    hw0 = _plan(0, L, W / 2, (0.30 * W / 2.05, 0.40 * sx), (0.06, 0.06))
    p.boite(-hw0 + 0.01, Y0 - 0.022, z0 + 0.02, hw0 - 0.01, Y0 + 0.03, z0 + 0.26, "plastique_noir", biseau=0.02,
            segments=1)
    p.boite(-0.58 * hw0, Y0 - 0.012, z0 + 0.30, 0.58 * hw0, Y0 + 0.02, z1 - 0.10, "plastique_noir")
    for k in range(3):  # lames de calandre
        zk = z0 + 0.33 + k * (z1 - 0.13 - z0 - 0.33) / 2
        p.boite(-0.56 * hw0, Y0 - 0.02, zk - 0.012, 0.56 * hw0, Y0 - 0.008, zk + 0.012, "metal_peint_gris")
    zf = z1 - 0.07 - 0.16
    for s in (1, -1):
        xa, xb = sorted((s * 0.60 * hw0, s * (hw(0, zf) - 0.003)))
        p.boite(xa, Y0 - 0.008, zf, xb, Y0 + 0.02, z1 - 0.09, "feu_avant")
    _plaque(p, 0, Y0 - 0.023, z0 + 0.14, -1)


def _retro_utilitaire(p, x0, y, z, cote, saillie, rabattu, haut=0.30, angle=70):
    """Grand rétroviseur d'utilitaire ou de poids lourd : bras tubulaire, coque noire, miroir.
    saillie : longueur dépliée depuis le pivot (x0) ; rabattu : tourné de `angle` degrés vers l'arrière."""
    s = cote
    t = rot_z(angle * s if rabattu else 0, (x0, y, z))
    xe = x0 + s * saillie
    p.tube([(x0, y, z), (x0 + s * 0.6 * (saillie - 0.06), y - 0.03, z + 0.02), (xe - s * 0.09, y - 0.03, z + 0.02)],
           0.014, "metal_noir", n=6, transfo=t)
    xa, xb = sorted((xe - s * 0.19, xe))
    p.boite(xa, y - 0.06, z - 0.05, xb, y + 0.02, z + haut - 0.05, "plastique_noir", biseau=0.015, segments=1,
            transfo=t)
    p.quad([(xb - 0.015, y + 0.022, z - 0.035), (xa + 0.015, y + 0.022, z - 0.035),
            (xa + 0.015, y + 0.022, z + haut - 0.065), (xb - 0.015, y + 0.022, z + haut - 0.065)], "miroir", transfo=t)


def creer_camionnette(couleur="blanc", largeur=None, profondeur=5.50, hauteur=2.52, vitres_arriere=True,
                      retroviseurs="auto"):
    """Fourgon utilitaire tôlé (type L2H2) : cabine 3 places, porte latérale coulissante à droite (-X),
    portes arrière battantes, pare-chocs noirs, jantes acier et enjoliveurs. largeur : rétroviseurs compris."""
    G = FOURGON
    carro = _materiau_carrosserie(couleur)
    S_DEP, S_RAB = 0.22, 0.12  # saillie d'un rétroviseur déplié, rabattu (bras de 25 cm tourné de 70°)
    if largeur is None:
        largeur = G["W"] + 2 * S_DEP
    rabattu = retroviseurs == "rabattus" or (retroviseurs == "auto" and largeur < G["W"] + 2 * S_DEP - 1e-6)
    saillie = S_RAB if rabattu else S_DEP
    W = min(G["W"], largeur - 2 * saillie)
    # longueurs L1 à L3 (4,9 à 6,4 m) et hauteurs H1 à H3 : au-delà, le fourgon reste à la cote maximale
    L = min(max(profondeur - 0.10, 0.90 * G["L"]), 1.20 * G["L"])  # pare-chocs : 3,5 cm devant, 6,5 derrière
    sx, sz = L / G["L"], min(max(hauteur / G["H"], 0.88), 1.12)
    Y0 = -(L + 0.10) / 2 + 0.035
    R = G["R"] * min(1.0, sx, sz)
    lp = G["lp"]
    d_af, d_ar = G["d_af"] * sx, (G["d_af"] + G["emp"]) * sx
    ws0, ws1, B = G["ws0"] * sx, G["ws1"] * sx, G["B"] * sx
    p = Piece("Camionnette", angle_lisse=ANGLE_LISSE)
    zt, zb, hw = _fourgon(p, Y0, L, W, sx, sz, carro, G["haut"], G["bas"], [(d_af, R), (d_ar, R)], ws0, ws1, B)
    xr = W / 2 - lp / 2 - 0.03
    for ya in (d_af, d_ar):
        for s in (1, -1):
            _roue(p, s * xr, Y0 + ya, R, lp, s, "acier", rj=G["rj"] * R / G["R"])
    _face_avant_fourgon(p, Y0, zt, zb, hw, L, W, sx)
    hwy = lambda y, z: hw(y - Y0, z)
    # ouvrants : portes de cabine, porte latérale coulissante (droite), rail, poignées
    z_haut = 1.90 * sz
    for s in (1, -1):
        _ligne_flanc(p, hwy, Y0 + d_af + R + 0.10, 0.70 * sz, z_haut, s, r=0.005, n=3)
        _ligne_flanc(p, hwy, Y0 + B, 0.30 * sz, z_haut, s, r=0.005, n=3)
        z_p = 1.06 * sz
        xh = hw(B - 0.22, z_p)
        xa, xb = sorted((s * (xh - 0.01), s * (xh + 0.018)))
        p.boite(xa, Y0 + B - 0.30, z_p - 0.02, xb, Y0 + B - 0.14, z_p + 0.02, "plastique_noir")
    d_c0, d_c1 = B + 0.10, B + 0.10 + 1.25 * sx
    for d_c in (d_c0, d_c1):
        _ligne_flanc(p, hwy, Y0 + d_c, 0.30 * sz, z_haut, -1, r=0.005, n=3)
    z_rail = 1.96 * sz
    p.tube([(-(hw(d, z_rail) + 0.004), Y0 + d, z_rail) for d in (d_c1, L - 0.12)], 0.012, "plastique_noir", n=4)
    xh = hw(d_c0 + 0.18, 1.06 * sz)
    p.boite(-(xh + 0.018), Y0 + d_c0 + 0.12, 1.04 * sz, -(xh - 0.01), Y0 + d_c0 + 0.28, 1.08 * sz, "plastique_noir")
    # face arrière : portes battantes, vitres, feux verticaux, pare-chocs marchepied, plaque
    yA = Y0 + L
    z0r, z1r = zb(L), zt(L)
    hwr = hw(L, 1.2) - 0.02
    p.boite(-0.006, yA - 0.01, z0r + 0.18, 0.006, yA + 0.004, z1r - 0.10, "plastique_noir")
    if vitres_arriere:
        for s in (1, -1):
            xa, xb = sorted((s * 0.07, s * (hwr - 0.20)))
            p.boite(xa, yA - 0.01, 1.42 * sz, xb, yA + 0.006, 2.02 * sz, "vitre_vehicule")
    for s in (1, -1):
        xa, xb = sorted((s * (hwr - 0.14), s * (hwr + 0.015)))
        p.boite(xa, yA - 0.02, 0.72 * sz, xb, yA + 0.012, 1.28 * sz, "feu_arriere")
        p.boite(s * 0.05 - 0.07, yA, 1.08 * sz, s * 0.05 + 0.07, yA + 0.02, 1.12 * sz, "plastique_noir")
    p.boite(-hwr, yA - 0.04, z0r - 0.02, hwr, yA + 0.065, z0r + 0.17, "plastique_noir", biseau=0.015, segments=1)
    _plaque(p, 0, yA + 0.004, z0r + 0.29, 1)
    # rétroviseurs
    d_m = ws0 + 0.20 * sx
    for s in (1, -1):
        x0 = hw(d_m, 1.40 * sz) - 0.01
        _retro_utilitaire(p, s * x0, Y0 + d_m, 1.40 * sz, s, W / 2 + S_DEP - x0, rabattu)
    return _objet_ajuste(p, largeur, profondeur, hauteur)


# ================================================================== camping-car profilé
def creer_camping_car(couleur="blanc", largeur=2.55, profondeur=7.00, hauteur=3.05, retroviseurs="auto"):
    """Camping-car profilé sur base fourgon : cabine (couleur), capucine profilée et cellule en polyester blanc,
    jupes grises, baies à cadre noir, porte d'entrée et store banne à droite (-X), coffre garage, lanterneaux,
    climatiseur, échelle arrière. largeur : rétroviseurs de cabine compris ; hauteur : climatiseur compris."""
    carro = _materiau_carrosserie(couleur)
    S_DEP, S_RAB = 0.25, 0.13
    rabattu = retroviseurs == "rabattus" or (retroviseurs == "auto" and largeur < 2.05 + 2 * S_DEP - 1e-6)
    W_cab = min(2.05, largeur - 2 * (S_RAB if rabattu else S_DEP))
    W_cel = min(2.30, largeur - 0.25)
    L = min(max(profondeur - 0.06, 6.0), 7.6)  # profilés de 6,0 à 7,6 m
    Y0 = -(L + 0.06) / 2 + 0.035
    sx = L / 6.94
    z_clim = 0.16  # climatiseur de toit
    H_cel = hauteur - z_clim  # faîte de la cellule
    sz_cab = 1.0
    R, lp = 0.360, 0.215
    d_af, d_ar = 0.93 * sx, (0.93 + 4.04) * sx
    ws0, ws1, B = 0.80 * sx, 1.50 * sx, 1.90 * sx
    d_cab = 2.70 * sx  # la cabine s'enfonce dans la cellule
    p = Piece("Camping-car", angle_lisse=ANGLE_LISSE)
    haut_cab = [[(0, 1.02), (.04, 1.07), (.25, 1.13), (.80, 1.18)], [(.80, 1.18), (1.16, 1.72), (1.50, 2.12)],
                [(1.50, 2.12), (1.70, 2.17), (2.70, 2.18)]]
    bas_cab = [[(0, .38), (.10, .31), (.30, .24), (.60, .22), (2.70, .24)]]
    zt, zb, hw = _fourgon(p, Y0, L, W_cab, sx, sz_cab, carro, haut_cab, bas_cab, [(d_af, R)], ws0, ws1, B,
                          d_fin=d_cab, mat_arriere="plastique_noir", r_toit=0.10)
    _face_avant_fourgon(p, Y0, zt, zb, hw, L, W_cab, sx)

    # ---------------------------------------------------------------- capucine profilée + cellule
    d_c0, d_mur = ws1 - 0.02, B + 0.12  # début de la capucine (haut du pare-brise), mur avant de la cellule
    Z_JUPE = 0.50
    toit_cel = _profil([(d_c0, 2.13), (d_c0 + 0.35, 2.42), (d_c0 + 0.95, 2.72), (d_c0 + 1.7, H_cel - 0.04),
                        (L - 0.12, H_cel - 0.04), (L, H_cel - 0.12)])
    pass_cel = [(d_ar, R + 0.07, R)]

    def zb_cel(d):
        return 2.08 if d < d_mur - 0.001 else Z_JUPE

    def hw_cel(d, z):
        t = min(1.0, max(0.0, (d - d_c0) / (d_mur + 0.4 - d_c0)))
        base = W_cab / 2 - 0.01 + (W_cel - W_cab + 0.02) / 2 * t * t * (3 - 2 * t)
        return _plan(d, L, base, (0.05, 0.05), (0.07, 0.07))

    def section_cel(y):
        d = y - Y0
        ha = _h_passage(d, pass_cel, zb_cel(d))
        return _anneau(lambda z: hw_cel(d, z), zb_cel(d), toit_cel(d), 0.03, 0.10, 0.04, [0.82, 1.06],
                       xi=hw_cel(d, 1.0) - 0.40, ha=ha)

    def mat_cel(lab, y, x, z):
        d = y - Y0
        if lab in ("fond", "passage"):
            return "plastique_noir" if d > d_mur else "polyester_blanc"
        if lab in ("coin_bas", "cote0") and d >= d_mur:
            return "plastique_gris"
        if lab == "cote1" and d >= d_mur:
            return "peinture_grise"  # filet décoratif
        if lab == "dessus" and d_c0 + 0.18 < d < d_c0 + 0.62:
            return "verre_fume"  # baie panoramique de capucine
        return "polyester_blanc"

    obl = [d_c0, d_mur - 0.002, d_mur, L, d_mur + 0.4, d_c0 + 0.18, d_c0 + 0.62] + _st_coin(0.07, L, -1, 2)
    obl += _st_passage(d_ar, R + 0.07, 8, R, Z_JUPE + 0.035)
    st = _stations(obl, [d_c0 + 0.35, d_c0 + 0.95, d_c0 + 1.7], pas_max=0.8, ecart=0.1)
    _coque(p, [Y0 + d for d in st], section_cel, mat_cel, "polyester_blanc", "polyester_blanc")

    # ---------------------------------------------------------------- roues, châssis
    for s in (1, -1):
        _roue(p, s * (W_cab / 2 - lp / 2 - 0.03), Y0 + d_af, R, lp, s, "acier", rj=0.203)
        _roue(p, s * (W_cab / 2 - lp / 2 - 0.03), Y0 + d_ar, R, lp, s, "acier", rj=0.203)
        p.boite(s * 0.40 - 0.04, Y0 + d_cab - 0.1, 0.32, s * 0.40 + 0.04, Y0 + L - 0.5, Z_JUPE + 0.02, "metal_noir")

    # ---------------------------------------------------------------- baies, porte, coffre (boîtes sur flancs plats)
    def baie(s, d0, d1, z0, z1):
        x = s * hw_cel(0.5 * (d0 + d1), 1.4)
        xa, xb = sorted((x - s * 0.01, x + s * 0.012))
        p.boite(xa, Y0 + d0, z0, xb, Y0 + d1, z1, "plastique_noir", biseau=0.02, segments=1)
        xa, xb = sorted((x, x + s * 0.02))
        p.boite(xa, Y0 + d0 + 0.035, z0 + 0.035, xb, Y0 + d1 - 0.035, z1 - 0.035, "vitre_vehicule", biseau=0.015,
                segments=1)

    def contour(s, d0, d1, z0, z1, r=0.006):
        x = s * (hw_cel(0.5 * (d0 + d1), 1.4) + 0.001)
        p.tube([(x, Y0 + d0, z0), (x, Y0 + d1, z0), (x, Y0 + d1, z1), (x, Y0 + d0, z1)], r, "plastique_gris", n=4,
               ferme=True)

    baie(1, d_mur + 1.05 * sx, d_mur + 1.95 * sx, 1.30, 1.88)   # cuisine (gauche)
    baie(1, L - 1.75 * sx, L - 0.75 * sx, 1.25, 1.88)            # chambre (gauche)
    baie(-1, d_mur + 0.15, d_mur + 1.10 * sx, 1.25, 1.88)       # dînette (droite)
    baie(-1, L - 1.55 * sx, L - 0.70 * sx, 1.25, 1.88)           # chambre (droite)
    d_p0, d_p1 = d_mur + 1.30 * sx, d_mur + 1.30 * sx + 0.62   # porte d'entrée (droite)
    contour(-1, d_p0, d_p1, Z_JUPE + 0.08, 2.32)
    baie(-1, d_p0 + 0.12, d_p1 - 0.12, 1.55, 2.12)
    xp = -hw_cel(d_p0, 1.2)
    p.boite(xp - 0.025, Y0 + d_p1 - 0.12, 1.12, xp + 0.01, Y0 + d_p1 - 0.06, 1.24, "plastique_noir")
    p.boite(xp - 0.10, Y0 + d_p0 + 0.02, 0.30, xp + 0.05, Y0 + d_p1 - 0.02, 0.36, "aluminium")  # marchepied
    contour(-1, L - 1.95 * sx, L - 0.85 * sx + 0.25, Z_JUPE + 0.10, 1.02)   # coffre garage
    contour(1, L - 1.95 * sx, L - 0.85 * sx + 0.25, Z_JUPE + 0.10, 1.02)
    # store banne (boîtier alu sous la gouttière, côté droit)
    xs = -hw_cel(L / 2, 2.6)
    p.boite(xs - min(0.11, largeur / 2 - W_cel / 2 - 0.001), Y0 + d_mur + 0.35, 2.58, xs + 0.01, Y0 + L - 0.45, 2.72,
            "aluminium", biseau=0.03, segments=2)
    # toit : lanterneaux, climatiseur
    zt_c = H_cel
    for d0, l in ((d_mur + 0.9, 0.55), (L - 1.55, 0.42)):
        p.boite(-0.32, Y0 + d0, zt_c - 0.05, 0.32, Y0 + d0 + l, zt_c + 0.04, "plastique_blanc", biseau=0.02, segments=1)
        p.boite(-0.27, Y0 + d0 + 0.05, zt_c + 0.03, 0.27, Y0 + d0 + l - 0.05, zt_c + 0.07, "verre_fume", biseau=0.02,
                segments=1)
    p.boite(-0.36, Y0 + L - 2.9, zt_c - 0.05, 0.36, Y0 + L - 2.05, hauteur, "plastique_blanc", biseau=0.05, segments=2)
    # face arrière : feux, pare-chocs, plaque, échelle
    yA = Y0 + L
    hwr = W_cel / 2 - 0.02
    for s in (1, -1):
        xa, xb = sorted((s * (hwr - 0.16), s * (hwr - 0.01)))
        p.boite(xa, yA - 0.02, 0.62, xb, yA + 0.012, 1.08, "feu_arriere")
    p.boite(-hwr + 0.02, yA - 0.05, 0.40, hwr - 0.02, yA + 0.025, 0.58, "plastique_gris", biseau=0.015, segments=1)
    _plaque(p, 0, yA + 0.008, 0.70, 1)
    xe = -hwr + 0.35
    for xm in (xe - 0.18, xe + 0.18):
        p.tube([(xm, yA, 0.95), (xm, yA + 0.008, 1.0), (xm, yA + 0.008, H_cel - 0.18), (xm, yA - 0.02, H_cel - 0.10)],
               0.014, "aluminium", n=6)
    for k in range(6):
        zk = 1.15 + k * (H_cel - 1.45) / 5
        p.cylindre_axe((xe - 0.18, yA + 0.008, zk), (xe + 0.18, yA + 0.008, zk), 0.012, "aluminium", n=6)
    # rétroviseurs de cabine
    d_m = ws0 + 0.20 * sx
    for s in (1, -1):
        x0 = hw(d_m, 1.40) - 0.01
        _retro_utilitaire(p, s * x0, Y0 + d_m, 1.40, s, W_cab / 2 + S_DEP - x0, rabattu)
    return _objet_ajuste(p, largeur, profondeur, hauteur)


# ================================================================== autocar
def creer_autocar(couleur="blanc", largeur=2.95, profondeur=12.45, hauteur=3.70, porte_centrale=True):
    """Car de tourisme : 12 m à 2 essieux (profondeur < 12,9 m) ou 13 m et plus à 3 essieux (essieu suiveur),
    pare-brise panoramique, bandeau vitré continu, soutes à bagages, porte avant (et centrale) à droite (-X),
    rétroviseurs « oreilles de lapin » en avant de la face (27 cm compris dans la profondeur).
    largeur : rétroviseurs compris (2,55 m de caisse) ; hauteur : climatisation de toit comprise."""
    carro = _materiau_carrosserie(couleur)
    W = min(2.55, largeur - 0.10)
    saillie = min(0.20, (largeur - W) / 2)
    L = min(max(profondeur - 0.285, 10.5), 15.0)  # caisse de 10,5 à 15 m
    Y0 = -(L + 0.285) / 2 + 0.27
    sz = hauteur / 3.70
    R, lp = 0.525, 0.295
    d_af = 2.70
    trois = L >= 12.9
    d_ar = L - (4.45 if trois else 3.42)
    essieux = [(d_af, False), (d_ar, True)] + ([(d_ar + 1.35, False)] if trois else [])
    z_toit = hauteur - 0.07
    p = Piece("Autocar", angle_lisse=ANGLE_LISSE)

    haut = [[(0, 1.02), (.05, 1.12), (.12, 1.30)], [(.12, 1.30), (.27, 2.30), (.42, 3.26)],
            [(.42, 3.26), (.62, 3.48), (1.1, 3.58), (L - .5, 3.60), (L - .12, 3.55), (L, 3.42)]]
    zt = _profil(*[[(d, z * sz) for d, z in t] for t in haut])
    zb = _profil([(0, .42), (.25, .34), (1.0, .32), (L - 1.2, .32), (L - .3, .40), (L, .48)])
    coin_av, coin_ar = (0.28, 0.38), (0.20, 0.22)
    z_app, z_hv = 1.80 * sz, 3.28 * sz
    pass_ = [(d, R + 0.07, R) for d, _ in essieux]
    xi = W / 2 - 2 * lp - 0.12

    def hw(d, z):
        base = _plan(d, L, W / 2, coin_av, coin_ar)
        if z > z_app:
            return base - 0.06 * (z - z_app) / max(0.5, zt(d) - z_app)
        return base

    def r_t(d):
        return 0.06 + 0.12 * min(1.0, max(0.0, (d - 0.12) / 0.5))

    def section(y):
        d = y - Y0
        ha = _h_passage(d, pass_, zb(d))
        return _anneau(lambda z: hw(d, z), zb(d), zt(d), 0.05, r_t(d), 0.04, [0.62, 1.42, z_app, z_hv],
                       xi=xi, ha=ha)

    d_v0, d_v1 = 0.46, L - 0.80
    portes = [(0.55, 1.50)] + ([(d_ar - R - 0.95, d_ar - R - 0.12)] if porte_centrale else [])

    def matiere(lab, y, x, z):
        d = y - Y0
        if lab in ("fond", "passage"):
            return "plastique_noir"
        if lab in ("coin_bas", "cote0"):
            return "plastique_gris"
        if lab == "cote3" and d_v0 <= d <= d_v1:
            return "vitre_vehicule"
        if lab == "dessus" and 0.12 <= d <= 0.42:
            return "vitre_vehicule"
        if lab == "coin" and 0.12 <= d <= 0.46:
            return "plastique_noir"
        return carro

    obl = [0.0, L, 0.05, 0.12, 0.27, 0.42, d_v0, d_v1] + _st_coin(coin_av[1], 0, 1, 4) + _st_coin(coin_ar[1], L, -1, 3)
    for d, _ in essieux:
        obl += _st_passage(d, R + 0.07, 8, R, zb(d) + 0.035)
    st = _stations(obl, [0.62, 1.1], pas_max=1.2, ecart=0.1)
    _coque(p, [Y0 + d for d in st], section, matiere, "plastique_gris", carro)

    for d, jum in essieux:
        for s in (1, -1):
            if jum:
                _roue(p, s * (W / 2 - 0.045 - lp - 0.015), Y0 + d, R, lp, s, "poids_lourd", rj=0.29, jumelee=True)
            else:
                _roue(p, s * (W / 2 - lp / 2 - 0.045), Y0 + d, R, lp, s, "poids_lourd", rj=0.29)
    hwy = lambda y, z: hw(y - Y0, z)
    # portes (droite), soutes à bagages (deux côtés)
    for d0, d1 in portes:
        for d_j in (d0, d1):
            _ligne_flanc(p, hwy, Y0 + d_j, zb(d_j) + 0.04, z_hv, -1, r=0.006, n=3)
        _ligne_flanc(p, hwy, Y0 + 0.5 * (d0 + d1), zb(d0) + 0.04, z_hv, -1, r=0.005, n=3)
    a, b = d_af + R + 0.25, d_ar - R - (1.10 if porte_centrale else 0.25)
    nb = max(1, round((b - a) / 1.35))
    for s in (1, -1):
        for k in range(nb + 1):
            dk = a + (b - a) * k / nb
            _ligne_flanc(p, hwy, Y0 + dk, 0.40, 1.40, s, r=0.006, n=3, k=2)
        p.tube([(s * (hw(d, 1.40) + 0.002), Y0 + d, 1.40) for d in (a, b)], 0.006, "plastique_noir", n=3)
        for k in range(nb):
            dk = a + (b - a) * (k + 0.5) / nb
            xh = s * (hw(dk, 1.25) + 0.004)
            p.boite(xh - 0.012, Y0 + dk - 0.10, 1.22, xh + 0.012, Y0 + dk + 0.10, 1.26, "aluminium")
    # face avant : bouclier, calandre, phares, plaque
    z0, z1 = zb(0), zt(0)
    hw0 = _plan(0, L, W / 2, coin_av, coin_ar)
    p.boite(-hw0 + 0.02, Y0 - 0.03, z0 + 0.01, hw0 - 0.02, Y0 + 0.03, z0 + 0.17, "plastique_noir", biseau=0.02,
            segments=1)
    p.boite(-0.45 * hw0, Y0 - 0.01, z0 + 0.24, 0.45 * hw0, Y0 + 0.02, z1 - 0.06, "plastique_noir")
    for s in (1, -1):
        xa, xb = sorted((s * 0.55 * hw0, s * (hw(0, 0.75) - 0.01)))
        p.boite(xa, Y0 - 0.008, z0 + 0.22, xb, Y0 + 0.02, z0 + 0.42, "feu_avant")
    _plaque(p, 0, Y0 - 0.026, z0 + 0.09, -1)
    # face arrière : lunette, grille moteur, feux, pare-chocs, plaque
    yA = Y0 + L
    hwr = _plan(L, L, W / 2, coin_av, coin_ar) - 0.04
    p.boite(-0.80 * hwr, yA - 0.02, 2.35 * sz, 0.80 * hwr, yA + 0.006, 3.15 * sz, "vitre_vehicule")
    p.boite(-0.78 * hwr, yA - 0.02, 0.78, 0.78 * hwr, yA + 0.008, 1.55, "plastique_noir")
    for k in range(5):
        zk = 0.86 + k * 0.16
        p.boite(-0.76 * hwr, yA, zk - 0.015, 0.76 * hwr, yA + 0.012, zk + 0.015, "metal_peint_gris")
    for s in (1, -1):
        xa, xb = sorted((s * (hwr - 0.16), s * (hwr + 0.03)))
        p.boite(xa, yA - 0.02, 0.72, xb, yA + 0.01, 1.62, "feu_arriere")
    p.boite(-hwr - 0.02, yA - 0.04, zb(L) + 0.01, hwr + 0.02, yA + 0.003, zb(L) + 0.20, "plastique_noir", biseau=0.02,
            segments=1)
    _plaque(p, 0, yA + 0.003, 0.68, 1)
    # toit : climatisation, trappes
    p.boite(-0.85, Y0 + 0.40 * L, z_toit - 0.04, 0.85, Y0 + 0.66 * L, hauteur, "plastique_blanc", biseau=0.05,
            segments=2)
    for d in (0.18 * L, 0.80 * L):
        p.boite(-0.30, Y0 + d, z_toit - 0.03, 0.30, Y0 + d + 0.55, z_toit + 0.025, "plastique_gris", biseau=0.015,
                segments=1)
    # rétroviseurs « oreilles de lapin » : bras depuis l'arête de pavillon, tête devant le pare-brise
    for s in (1, -1):
        xr = W / 2 + saillie - 0.10
        z_bras = zt(0.55) - 0.10
        p.tube([(s * (hw(0.55, z_bras) - 0.05), Y0 + 0.55, z_bras), (s * (xr + 0.02), Y0 + 0.30, z_bras + 0.02),
                (s * (xr + 0.03), Y0 - 0.10, z_bras - 0.12), (s * xr, Y0 - 0.17, 2.98 * sz)], 0.02, "metal_noir", n=6)
        xa, xb = sorted((s * (xr - 0.10), s * (xr + 0.10)))
        p.boite(xa, Y0 - 0.27, 2.40 * sz, xb, Y0 - 0.17, 3.00 * sz, "plastique_noir", biseau=0.03, segments=1)
        p.quad([(xb - 0.02, Y0 - 0.168, 2.43 * sz), (xa + 0.02, Y0 - 0.168, 2.43 * sz),
                (xa + 0.02, Y0 - 0.168, 2.97 * sz), (xb - 0.02, Y0 - 0.168, 2.97 * sz)], "miroir")
    return _objet_ajuste(p, largeur, profondeur, hauteur)


# ================================================================== poids lourds
def _tracteur(p, Y0, W, sz, carro, saillie, rabattu, attele, d_fw=4.50):
    """Tracteur routier 4x2 à cabine avancée haute, posé à partir de Y0 (pare-chocs, plaque comprise).
    d_fw : position de la sellette depuis l'avant (4,50 m pour un ensemble de 16,50 m) ; l'empattement
    (3,20 à 4,20 m) et le porte-à-faux arrière en découlent. Renvoie la longueur du tracteur et la position
    réelle de la sellette (depuis Y0)."""
    R, lp = 0.507, 0.315
    Y0 += 0.012  # la plaque avant dépasse de 12 mm
    d_af = 1.42
    d_ar = d_af + min(4.20, max(3.20, d_fw - 0.012 + 0.52 - d_af))
    d_fw = d_ar - 0.52
    L = d_ar + 0.765
    d_cab = 2.30
    haut = [[(0, 0.98), (.03, 1.30), (.10, 1.96)], [(.10, 1.96), (.24, 2.48), (.40, 2.98)],
            [(.40, 2.98), (.62, 3.42), (1.0, 3.74), (1.6, 3.84), (2.25, 3.86), (2.30, 3.80)]]
    zt = _profil(*[[(d, z * sz) for d, z in t] for t in haut])
    zb = _profil([(0, 0.40), (0.25, 0.42), (d_cab, 0.45)])
    coin_av, coin_ar = (0.16, 0.22), (0.05, 0.05)
    pass_ = [(d_af, R + 0.06, R)]
    xi = W / 2 - lp - 0.10

    def hw(d, z):
        base = _plan(d, d_cab, W / 2, coin_av, coin_ar)
        if z > 2.0 * sz:
            return base - 0.05 * ((z - 2.0 * sz) / max(0.5, zt(d) - 2.0 * sz)) ** 2
        return base

    def r_t(d):
        return 0.07 + 0.09 * min(1.0, max(0.0, (d - 0.10) / 0.5))

    def section(y):
        d = y - Y0
        ha = _h_passage(d, pass_, zb(d))
        return _anneau(lambda z: hw(d, z), zb(d), zt(d), 0.04, r_t(d), 0.04,
                       [1.10 * sz, 1.42 * sz, 2.02 * sz, 2.88 * sz], xi=xi, ha=ha)

    def matiere(lab, y, x, z):
        d = y - Y0
        if lab in ("fond", "passage"):
            return "plastique_noir"
        if lab in ("coin_bas", "cote0"):
            return "plastique_gris"
        if lab == "cote3" and 0.50 <= d <= 1.40:
            return "vitre_vehicule"
        if lab == "dessus" and 0.008 <= d <= 0.075:
            return "plastique_noir"
        if lab == "dessus" and 0.10 <= d <= 0.40:
            return "vitre_vehicule"
        if lab == "coin" and 0.10 <= d <= 0.42:
            return "plastique_noir"
        return carro

    obl = [0.0, 0.008, 0.03, 0.075, 0.10, 0.24, 0.40, 0.50, 1.40, d_cab] + _st_coin(coin_av[1], 0, 1, 3)
    obl += _st_coin(coin_ar[1], d_cab, -1, 2) + _st_passage(d_af, R + 0.06, 8, R, zb(d_af) + 0.035)
    st = _stations(obl, [0.62, 1.0, 1.6], pas_max=0.6, ecart=0.08)
    _coque(p, [Y0 + d for d in st], section, matiere, "plastique_gris", carro)

    # roues : avant simples, arrière jumelées
    for s in (1, -1):
        _roue(p, s * (W / 2 - lp / 2 - 0.04), Y0 + d_af, R, lp, s, "poids_lourd", rj=0.286)
        _roue(p, s * (W / 2 - 0.03 - lp - 0.015), Y0 + d_ar, R, lp, s, "poids_lourd", rj=0.286, jumelee=True)
    # face avant : feux, antibrouillards, plaque, marche
    z0, z1 = zb(0), zt(0)
    hw0 = _plan(0, d_cab, W / 2, coin_av, coin_ar)
    for s in (1, -1):
        xa, xb = sorted((s * 0.62 * hw0, s * (hw(0, 0.7) - 0.01)))
        p.boite(xa, Y0 - 0.01, 0.64 * sz, xb, Y0 + 0.02, 0.84 * sz, "feu_avant")
        xa, xb = sorted((s * 0.70 * hw0, s * 0.85 * hw0))
        p.boite(xa, Y0 - 0.008, 0.47 * sz, xb, Y0 + 0.02, 0.55 * sz, "feu_avant")
    p.boite(-0.45 * hw0, Y0 - 0.01, 0.62 * sz, 0.45 * hw0, Y0 + 0.02, 0.88 * sz, "plastique_noir")
    _plaque(p, 0, Y0, 0.52 * sz, -1)
    for k in range(4):  # lames de calandre (couleur cabine) sur la grille noire
        zk = (1.10 + k * 0.24) * sz
        dk = 0.008 + (zk / sz - 0.98) / 0.98 * 0.067
        p.boite(-0.62 * hw0, Y0 + dk - 0.015, zk - 0.03, 0.62 * hw0, Y0 + dk + 0.015, zk + 0.03, carro)
    hwy = lambda y, z: hw(y - Y0, z)
    for s in (1, -1):
        # joint de porte, poignée, marchepieds derrière la roue avant, déflecteurs latéraux
        for d_j in (0.46, 1.48):
            _ligne_flanc(p, hwy, Y0 + d_j, 1.12 * sz, 2.95 * sz, s, r=0.007, n=3)
        xh = hw(1.35, 1.70)
        xa, xb = sorted((s * (xh - 0.01), s * (xh + 0.02)))
        p.boite(xa, Y0 + 1.20, 1.66 * sz, xb, Y0 + 1.36, 1.72 * sz, "plastique_noir")
        for zk in (0.66, 0.98):
            xa, xb = sorted((s * (W / 2 - 0.26), s * (W / 2 - 0.01)))
            p.boite(xa, Y0 + 1.98, zk * sz - 0.02, xb, Y0 + 2.26, zk * sz + 0.02, "aluminium")
        xa, xb = sorted((s * (W / 2 - 0.045), s * (W / 2 - 0.005)))
        p.boite(xa, Y0 + d_cab - 0.02, 1.55 * sz, xb, Y0 + d_cab + 0.40, 3.72 * sz, carro, biseau=0.015, segments=1)
        # rétroviseur principal + grand angle
        x0 = s * (hw(0.48, 2.55 * sz) - 0.01)
        _retro_utilitaire(p, x0, Y0 + 0.48, 2.40 * sz, s, W / 2 + saillie - abs(x0), rabattu, haut=0.44, angle=80)
        xg = s * (W / 2 + saillie - 0.10)
        p.boite(xg - 0.09, Y0 + 0.40, 2.08 * sz, xg + 0.09, Y0 + 0.46, 2.30 * sz, "plastique_noir", transfo=rot_z(
            80 * s if rabattu else 0, (x0, Y0 + 0.48, 2.40 * sz)))
    # châssis
    for s in (1, -1):
        p.boite(s * 0.43 - 0.04, Y0 + 0.40, 0.80, s * 0.43 + 0.04, Y0 + L - 0.03, 1.08, "metal_noir")
    p.boite(-1.10, Y0 + L - 0.10, 0.70, 1.10, Y0 + L, 0.86, "metal_noir")
    for s in (1, -1):
        xa, xb = sorted((s * 0.78, s * 1.08))
        p.boite(xa, Y0 + L - 0.03, 0.73, xb, Y0 + L - 0.002, 0.83, "feu_arriere")
    # réservoir (gauche), coffre batteries et AdBlue (droite), réservoirs d'air
    p.boite(0.50, Y0 + 2.62, 0.48, W / 2 - 0.08, Y0 + 3.95, 1.06, "aluminium", biseau=0.10, segments=2)
    for d in (2.90, 3.68):
        p.boite(0.49, Y0 + d - 0.03, 0.46, W / 2 - 0.07, Y0 + d + 0.03, 1.08, "metal_noir")
    p.boite(-(W / 2 - 0.10), Y0 + 2.62, 0.55, -0.50, Y0 + 3.25, 1.02, "metal_noir", biseau=0.02, segments=1)
    p.boite(-(W / 2 - 0.12), Y0 + 3.35, 0.55, -0.50, Y0 + 3.85, 1.00, "plastique_blanc", biseau=0.06, segments=2)
    for s in (1, -1):
        p.cylindre_axe((s * 0.22, Y0 + 2.55, 0.62), (s * 0.22, Y0 + 3.90, 0.62), 0.11, "metal_noir", n=10)
    # ailes arrière, bavettes
    xo, xin = W / 2 - 0.02, W / 2 - 0.08 - 2 * lp - 0.03
    arc_ext = [(Y0 + d_ar + (R + 0.10) * math.cos(math.radians(a)), R + (R + 0.10) * math.sin(math.radians(a)))
               for a in range(15, 166, 15)]
    arc_int = [(Y0 + d_ar + (R + 0.07) * math.cos(math.radians(a)), R + (R + 0.07) * math.sin(math.radians(a)))
               for a in range(165, 14, -15)]
    for s in (1, -1):
        x0_, x1_ = sorted((s * xin, s * xo))
        p.extrusion_profil(arc_ext + arc_int, x0_, x1_, "plastique_noir")
        p.boite(x0_, Y0 + d_ar + R + 0.12, 0.22, x1_, Y0 + d_ar + R + 0.14, 0.78, "plastique_noir")
    # sellette d'attelage
    p.boite(-0.42, Y0 + d_fw - 0.42, 1.06, 0.42, Y0 + d_fw + 0.42, 1.10, "metal_noir")
    v = 0.04
    poly = [(-0.45, -0.46), (0.45, -0.46), (0.45, 0.48), (0.22, 0.48), (v, 0.06), (-v, 0.06), (-0.22, 0.48),
            (-0.45, 0.48)]
    p.prisme([(x, Y0 + d_fw + y) for x, y in poly], 1.10, 1.18, "acier_galva" if not attele else "metal_noir")
    return L + 0.012, d_fw + 0.012


def _remorque(p, Y0, Wt, bache, attelee):
    """Semi-remorque bâchée (rideaux coulissants) 13,60 m, posée à partir de Y0 (face avant), hauteur 4,00 m."""
    Lt, zf, H = 13.60, 1.18, 4.00
    R, lp = 0.535, 0.385
    hw = Wt / 2
    # plancher, ridelles, rideaux, longeron de toit, fronton
    p.boite(-hw, Y0 + 0.02, zf, hw, Y0 + Lt - 0.06, zf + 0.20, "aluminium", biseau=0.01, segments=1)
    p.boite(-hw + 0.012, Y0 + 0.07, zf + 0.20, hw - 0.012, Y0 + Lt - 0.10, H - 0.15, bache)
    p.boite(-hw, Y0 + 0.02, H - 0.15, hw, Y0 + Lt - 0.06, H, "aluminium", biseau=0.01, segments=1)
    p.boite(-hw, Y0, zf, hw, Y0 + 0.07, H, "metal_peint_blanc", biseau=0.02, segments=1)
    # sangles de tension (pied de rideau) tous les 60 cm
    n = int((Lt - 0.4) / 0.6)
    for k in range(n + 1):
        y = Y0 + 0.20 + k * (Lt - 0.40) / n
        for s in (1, -1):
            xa, xb = sorted((s * (hw - 0.014), s * (hw - 0.002)))
            p.boite(xa, y - 0.022, zf + 0.20, xb, y + 0.022, zf + 0.52, "metal_noir")
    # portique et portes arrière
    yA = Y0 + Lt
    for s in (1, -1):
        p.boite(s * hw - (0.12 if s > 0 else 0), yA - 0.10, zf, s * hw + (0.12 if s < 0 else 0), yA, H, "aluminium")
    p.boite(-hw, yA - 0.10, H - 0.18, hw, yA, H, "aluminium")
    p.boite(-hw + 0.12, yA - 0.06, zf + 0.12, hw - 0.12, yA - 0.01, H - 0.18, "metal_peint_gris")
    p.boite(-0.006, yA - 0.012, zf + 0.12, 0.006, yA + 0.0, H - 0.18, "plastique_noir")
    for x in (-0.80, -0.35, 0.35, 0.80):
        p.cylindre_axe((x, yA - 0.02, zf + 0.15), (x, yA - 0.02, H - 0.22), 0.018, "inox_brosse", n=6)
    # longerons, col de cygne, pare-cycliste, pare-choc arrière, feux
    for s in (1, -1):
        p.boite(s * 0.50 - 0.05, Y0 + 0.30, zf - 0.10, s * 0.50 + 0.05, Y0 + 3.00, zf, "metal_noir")
        p.boite(s * 0.50 - 0.05, Y0 + 3.00, zf - 0.42, s * 0.50 + 0.05, Y0 + Lt - 0.30, zf, "metal_noir")
        for zr in (0.58, 0.88):
            p.boite(s * hw - (0.04 if s > 0 else 0), Y0 + 3.10, zr - 0.05, s * hw + (0.04 if s < 0 else 0),
                    Y0 + 7.55, zr + 0.05, "aluminium")
        for yk in (3.15, 5.30, 7.50):
            p.boite(s * 0.55 - 0.03, Y0 + yk - 0.03, 0.55, s * (hw - 0.03) + 0.03 * s, Y0 + yk + 0.03, zf, "metal_noir")
    p.boite(-1.18, yA - 0.22, 0.42, 1.18, yA - 0.08, 0.56, "metal_peint_gris")
    for s in (1, -1):
        p.boite(s * 0.60 - 0.04, yA - 0.22, 0.56, s * 0.60 + 0.04, yA - 0.14, zf - 0.40, "metal_noir")
        xa, xb = sorted((s * 0.78, s * 1.15))
        p.boite(xa, yA - 0.09, 0.62, xb, yA - 0.06, 0.74, "feu_arriere")
    # pivot d'attelage et béquilles (rentrées si attelée, au sol sinon)
    p.cylindre(0, Y0 + 1.60, zf - 0.08, zf, 0.045, "metal_noir", n=10)
    z_pied = 0.30 if attelee else 0.0
    for s in (1, -1):
        x = s * 0.95
        p.boite(x - 0.06, Y0 + 2.34, 0.62, x + 0.06, Y0 + 2.46, zf, "metal_peint_gris")
        p.boite(x - 0.045, Y0 + 2.355, z_pied + 0.03, x + 0.045, Y0 + 2.445, 0.66, "metal_noir")
        p.boite(x - 0.12, Y0 + 2.28, z_pied, x + 0.12, Y0 + 2.52, z_pied + 0.03, "metal_noir")
    p.cylindre_axe((-0.95, Y0 + 2.40, 0.85), (0.95, Y0 + 2.40, 0.85), 0.025, "metal_noir", n=6)
    p.cylindre_axe((-1.0, Y0 + 2.40, 0.95), (-1.24, Y0 + 2.40, 0.95), 0.018, "metal_noir", n=6)
    # essieux tridem, roues simples larges, bavettes
    for d in (8.37, 9.68, 10.99):
        for s in (1, -1):
            _roue(p, s * (hw - lp / 2 - 0.04), Y0 + d, R, lp, s, "poids_lourd", rj=0.286)
        p.cylindre_axe((-(hw - lp - 0.05), Y0 + d, R), (hw - lp - 0.05, Y0 + d, R), 0.06, "metal_noir", n=8)
    for s in (1, -1):
        xa, xb = sorted((s * (hw - lp - 0.06), s * (hw - 0.02)))
        p.boite(xa, Y0 + 10.99 + R + 0.12, 0.25, xb, Y0 + 10.99 + R + 0.14, zf - 0.02, "plastique_noir")
        p.boite(xa, Y0 + 8.37 - R - 0.08, zf - 0.08, xb, Y0 + 10.99 + R + 0.08, zf - 0.04, "plastique_noir")


def _attelage(largeur, W_cab=2.49):
    """Rétroviseurs d'un tracteur pour une largeur hors tout donnée : (longueur de bras, rabattus ?, largeur cabine).
    Dépliés ils ajoutent 25 cm par côté ; rabattus (80°) environ 12 cm, la cabine se resserre si nécessaire."""
    if largeur >= W_cab + 2 * 0.25 - 1e-6:
        return 0.25, False, W_cab
    return 0.25, True, min(W_cab, largeur - 0.24)


def creer_tracteur_routier(couleur="blanc", largeur=2.99, profondeur=5.80, hauteur=3.90):
    """Tracteur routier 4x2 à cabine avancée haute (couchette, déflecteur de toit intégré), châssis noir,
    réservoir alu à gauche, coffre batteries et AdBlue à droite, sellette d'attelage, roues arrière jumelées.
    largeur : rétroviseurs compris (cabine 2,49 m) ; une largeur < 2,99 m rabat les rétroviseurs."""
    carro = _materiau_carrosserie(couleur)
    saillie, rabattu, W = _attelage(largeur)
    p = Piece("Tracteur routier", angle_lisse=ANGLE_LISSE)
    Lt, _ = _tracteur(p, -profondeur / 2, W, min(1.0, hauteur / 3.90), carro, saillie, rabattu, False,
                      d_fw=profondeur - 1.285)
    bmesh.ops.translate(p.bm, vec=(0, (profondeur - Lt) / 2, 0), verts=p.bm.verts)  # empattement plafonné : on centre
    return _objet_ajuste(p, largeur, profondeur, hauteur)


def creer_semi_remorque(avec_tracteur=True, bache="bleue", couleur="blanc", largeur=None, profondeur=None,
                        hauteur=4.00):
    """Semi-remorque bâchée 13,60 x 2,55 x 4,00 m, attelée à un tracteur (ensemble de 16,50 m, rétroviseurs du
    tracteur compris dans la largeur) ou seule, posée sur ses béquilles. bache : bleue ou grise."""
    mat_bache = {"bleue": "bache_bleue", "grise": "bache_grise"}[bache]
    p = Piece("Semi-remorque" + (" et tracteur" if avec_tracteur else ""), angle_lisse=ANGLE_LISSE)
    if avec_tracteur:
        largeur = largeur or 2.99
        profondeur = profondeur or 16.50
        saillie, rabattu, W = _attelage(largeur)
        Y0 = -profondeur / 2
        # pivot à 12,00 m de l'arrière de la remorque ; l'empattement du tracteur s'adapte (3,20 à 4,20 m)
        _, d_fw = _tracteur(p, Y0, W, min(1.0, hauteur / 4.00), _materiau_carrosserie(couleur), saillie, rabattu,
                            True, profondeur - 12.0)
        _remorque(p, Y0 + d_fw - 1.60, min(2.55, largeur), mat_bache, True)
        bmesh.ops.translate(p.bm, vec=(0, (profondeur - (d_fw + 12.0)) / 2, 0), verts=p.bm.verts)
    else:
        largeur = largeur or 2.55
        profondeur = profondeur or 13.60
        _remorque(p, -13.60 / 2, min(2.55, largeur), mat_bache, False)
    return _objet_ajuste(p, largeur, profondeur, hauteur)


# ================================================================== moto
def _ovale(y, demi_l, z_bas, z_haut, n=10, carre=2.6, x0=0.0):
    """Section transversale arrondie (superellipse) d'un réservoir, d'une selle ou d'une coque, à la station y."""
    zc, rz = 0.5 * (z_bas + z_haut), 0.5 * (z_haut - z_bas)
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s_ = math.cos(a), math.sin(a)
        pts.append((x0 + demi_l * math.copysign(abs(c) ** (2 / carre), c), y,
                    zc + rz * math.copysign(abs(s_) ** (2 / carre), s_)))
    return pts


def _roue_moto(p, y, R, w, rj, disques, r_disque, couleur_jante="metal_noir", n=18):
    """Roue de moto (axe selon X) : pneu à section ronde, jante à 5 branches, moyeu, disques de frein."""
    T = translation(0, y, R) @ rot_y(90)
    h = w / 2
    _tore(p, [(rj, -0.42 * h), (R - 0.55 * w, -h), (R - 0.16 * w, -0.78 * h), (R, 0), (R - 0.16 * w, 0.78 * h),
              (R - 0.55 * w, h), (rj, 0.42 * h)], "pneu", n, T)
    _tore(p, [(rj - 0.018, -0.032), (rj + 0.004, -0.032), (rj + 0.004, 0.032), (rj - 0.018, 0.032)], couleur_jante,
          n, T)
    for k in range(5):
        p.boite(0.05, -0.014, -0.012, rj - 0.012, 0.014, 0.012, couleur_jante, transfo=T @ rot_z(72 * k + 90))
    p.cylindre(0, 0, -0.07, 0.07, 0.05, "aluminium", n=10, transfo=T)
    for x in disques:
        p.cylindre(0, 0, x - 0.003, x + 0.003, r_disque, "inox_brosse", n=n, transfo=T)


def creer_moto(couleur="rouge", largeur=0.82, profondeur=2.15, hauteur=1.20):
    """Moto routière (roadster de 2,15 m, empattement 1,45 m, selle à 0,82 m) tenue droite comme sanglée sur le
    pont garage : fourche télescopique, cadre périmétrique alu, réservoir et coque arrière (couleur), selle biplace,
    moteur bicylindre, échappement à droite (-X), disques de frein. L'empreinte réduit la moto sans la déformer."""
    carro = _materiau_carrosserie(couleur)
    p = Piece("Moto", angle_lisse=ANGLE_LISSE)
    Y0 = -1.098  # pneu avant à -1,03 m, plaque arrière à +1,03 m
    yf, yr = Y0 + 0.37, Y0 + 1.82  # axes des roues
    Rf, Rr = 0.300, 0.315
    _roue_moto(p, yf, Rf, 0.12, 0.216, (-0.072, 0.072), 0.155)
    _roue_moto(p, yr, Rr, 0.18, 0.216, (0.105,), 0.12)
    # fourche : axe de direction incliné de 25°, déport de 3 cm
    u = Vector((0, math.sin(math.radians(25)), math.cos(math.radians(25))))
    nrm = Vector((0, math.cos(math.radians(25)), -math.sin(math.radians(25))))
    axe = Vector((0, yf, Rf))
    for x in (-0.085, 0.085):
        b = axe + Vector((x, 0, 0))
        p.cylindre_axe(b - u * 0.03, b + u * 0.34, 0.034, "metal_noir", n=10)         # fourreaux
        p.cylindre_axe(b + u * 0.30, b + u * 0.74, 0.026, "chrome", n=10)             # tubes plongeurs
        p.boite(x - 0.03, yf - 0.03, Rf - 0.07, x + 0.03, yf + 0.06, Rf + 0.04, "metal_noir")  # étrier
    for t in (0.58, 0.74):  # tés de fourche
        c = axe + u * t + nrm * 0.02
        p.boite_c(c.x, c.y, c.z, 0.24, 0.10, 0.035, "aluminium", transfo=rot_x(-25, tuple(c)))
    tete = axe + u * 0.66 + nrm * 0.055
    p.cylindre_axe(tete - u * 0.12, tete + u * 0.10, 0.04, "metal_noir", n=10)          # colonne de direction
    # guidon, poignées, leviers, rétroviseurs
    g = axe + u * 0.80 + nrm * 0.02
    zg = g.z + 0.06
    p.cylindre_axe(tuple(g), (0, g.y + 0.01, zg), 0.016, "metal_noir", n=6)
    p.tube([(-0.30, g.y + 0.07, zg + 0.02), (-0.12, g.y + 0.01, zg), (0.12, g.y + 0.01, zg), (0.30, g.y + 0.07, zg + 0.02)],
           0.012, "metal_noir", n=6)
    for s in (1, -1):
        p.cylindre_axe((s * 0.28, g.y + 0.064, zg + 0.018), (s * 0.405, g.y + 0.075, zg + 0.022), 0.019,
                       "caoutchouc_noir", n=8)
        p.tube([(s * 0.24, g.y + 0.045, zg + 0.01), (s * 0.33, g.y + 0.015, zg - 0.01)], 0.007, "aluminium", n=4)
        p.tube([(s * 0.22, g.y + 0.04, zg + 0.01), (s * 0.26, g.y + 0.02, zg + 0.06), (s * 0.29, g.y + 0.02, zg + 0.08)],
               0.006, "metal_noir", n=4)
        p.boite(s * 0.30 - 0.06, g.y + 0.005, zg + 0.065, s * 0.30 + 0.06, g.y + 0.035, zg + 0.12, "plastique_noir",
                biseau=0.012, segments=1)
    # phare rond, compteur, garde-boue avant
    cph = Vector((0, yf + 0.16, 0.92))
    p.cylindre_axe((0, cph.y + 0.08, cph.z), (0, cph.y - 0.02, cph.z), 0.095, "metal_noir", n=14, r1=0.09)
    p.cylindre_axe((0, cph.y - 0.02, cph.z), (0, cph.y - 0.035, cph.z), 0.083, "feu_avant", n=14)
    p.boite_c(0, cph.y + 0.10, cph.z + 0.13, 0.13, 0.05, 0.08, "ecran_noir", biseau=0.01, segments=1)
    arc_e = [(yf + (Rf + 0.05) * math.cos(math.radians(a)), Rf + (Rf + 0.05) * math.sin(math.radians(a)))
             for a in range(30, 151, 15)]
    arc_i = [(yf + (Rf + 0.035) * math.cos(math.radians(a)), Rf + (Rf + 0.035) * math.sin(math.radians(a)))
             for a in range(150, 29, -15)]
    p.extrusion_profil(arc_e + arc_i, -0.075, 0.075, carro)
    # cadre périmétrique et bras oscillant en aluminium
    pivot = Vector((0, Y0 + 1.20, 0.50))
    for s in (1, -1):
        p.tube([(s * 0.05, tete.y + 0.02, tete.z - 0.06), (s * 0.15, tete.y + 0.22, 0.78), (s * 0.15, pivot.y - 0.10, 0.68),
                (s * 0.13, pivot.y, pivot.z)], 0.032, "aluminium", n=4)
        p.tube([(s * 0.12, pivot.y, pivot.z), (s * 0.125, yr, Rr)], 0.028, "aluminium", n=4)
        p.tube([(s * 0.13, pivot.y - 0.02, 0.80), (s * 0.09, Y0 + 1.62, 0.84), (s * 0.06, Y0 + 1.98, 0.88)], 0.014,
               "metal_noir", n=4)
    p.cylindre_axe((-0.16, pivot.y, pivot.z), (0.16, pivot.y, pivot.z), 0.03, "metal_noir", n=8)
    p.cylindre_axe((0, Y0 + 1.30, 0.52), (0, Y0 + 1.40, 0.80), 0.032, "peinture_jaune", n=8)  # amortisseur
    # moteur bicylindre, radiateur, échappement à droite
    p.boite(-0.13, Y0 + 0.80, 0.24, 0.13, Y0 + 1.18, 0.54, "metal_noir", biseau=0.04, segments=1)
    for k in range(4):  # cylindres inclinés, ailettes de refroidissement
        p.boite_c(0, Y0 + 0.80, 0.58 + 0.055 * k, 0.32 - 0.02 * (k % 2), 0.22 - 0.02 * (k % 2), 0.04, "aluminium" if k % 2 == 0 else "metal_noir",
                  transfo=rot_x(-22, (0, Y0 + 0.80, 0.54)))
    for s in (1, -1):
        p.cylindre_axe((s * 0.12, Y0 + 1.0, 0.40), (s * 0.155, Y0 + 1.0, 0.40), 0.11, "aluminium", n=12)
        p.cylindre_axe((s * 0.20, Y0 + 1.23, 0.36), (s * 0.09, Y0 + 1.23, 0.36), 0.013, "metal_noir", n=6)  # repose-pieds
        p.cylindre_axe((s * 0.19, Y0 + 1.47, 0.50), (s * 0.09, Y0 + 1.47, 0.50), 0.012, "metal_noir", n=6)
    p.boite(-0.21, Y0 + 0.60, 0.42, 0.21, Y0 + 0.66, 0.80, "metal_noir", biseau=0.015, segments=1)
    p.tube([(0.05, Y0 + 0.72, 0.62), (0.04, Y0 + 0.64, 0.42), (0.0, Y0 + 0.72, 0.20), (-0.08, Y0 + 1.05, 0.19),
            (-0.16, Y0 + 1.34, 0.36)], 0.025, "inox_brosse", n=8)
    p.cylindre_axe((-0.16, Y0 + 1.30, 0.34), (-0.18, Y0 + 1.80, 0.54), 0.068, "inox_brosse", n=12, r1=0.06)
    p.cylindre_axe((-0.18, Y0 + 1.80, 0.54), (-0.18, Y0 + 1.83, 0.55), 0.06, "metal_noir", n=12)
    # réservoir, selle biplace, coque arrière, feu, support de plaque
    sec = [_ovale(Y0 + d, l, zb, zh) for d, l, zb, zh in
           ((0.70, 0.10, 0.84, 0.96), (0.76, 0.155, 0.80, 1.03), (0.92, 0.175, 0.78, 1.05), (1.06, 0.165, 0.78, 1.01),
            (1.16, 0.13, 0.79, 0.93))]
    p.loft(sec, carro)
    sec = [_ovale(Y0 + d, l, zb, zh, carre=3.2) for d, l, zb, zh in
           ((1.12, 0.10, 0.76, 0.84), (1.20, 0.155, 0.74, 0.84), (1.40, 0.15, 0.75, 0.83), (1.48, 0.12, 0.78, 0.89),
            (1.66, 0.10, 0.80, 0.90), (1.74, 0.06, 0.82, 0.89))]
    p.loft(sec, "cuir_noir")
    sec = [_ovale(Y0 + d, l, zb, zh) for d, l, zb, zh in
           ((1.46, 0.13, 0.74, 0.84), (1.68, 0.11, 0.78, 0.86), (1.90, 0.075, 0.83, 0.90), (2.02, 0.045, 0.86, 0.91))]
    p.loft(sec, carro)
    p.boite(-0.05, Y0 + 2.00, 0.855, 0.05, Y0 + 2.035, 0.895, "feu_arriere")
    p.boite(-0.03, Y0 + 1.94, 0.66, 0.03, Y0 + 2.00, 0.84, "plastique_noir", transfo=rot_x(-20, (0, Y0 + 1.97, 0.84)))
    p.boite(-0.105, Y0 + 2.07, 0.62, 0.105, Y0 + 2.08, 0.75, "plastique_blanc", transfo=rot_x(-12, (0, Y0 + 2.08, 0.75)))
    for s in (1, -1):  # clignotants arrière
        p.cylindre_axe((s * 0.04, Y0 + 2.02, 0.79), (s * 0.13, Y0 + 2.03, 0.79), 0.012, "metal_noir", n=6)
        p.sphere(s * 0.135, Y0 + 2.03, 0.79, 0.022, "feu_arriere", segments=8, anneaux=5)
    # garde-boue arrière (lèche-roue)
    arc_e = [(yr + (Rr + 0.04) * math.cos(math.radians(a)), Rr + (Rr + 0.04) * math.sin(math.radians(a)))
             for a in range(95, 156, 15)]
    arc_i = [(yr + (Rr + 0.025) * math.cos(math.radians(a)), Rr + (Rr + 0.025) * math.sin(math.radians(a)))
             for a in range(155, 94, -15)]
    p.extrusion_profil(arc_e + arc_i, -0.08, 0.08, "plastique_noir")
    return _objet_ajuste(p, largeur, profondeur, hauteur)


CATALOGUE = {
    "voiture": creer_voiture,
    "camionnette": creer_camionnette,
    "camping_car": creer_camping_car,
    "autocar": creer_autocar,
    "tracteur_routier": creer_tracteur_routier,
    "semi_remorque": creer_semi_remorque,
    "moto": creer_moto,
}

VARIANTES = [
    ("voiture", {"gabarit": "citadine", "couleur": "rouge"}),
    ("voiture", {"gabarit": "compacte", "couleur": "blanc"}),
    ("voiture", {"gabarit": "berline", "couleur": "gris"}),
    ("voiture", {"gabarit": "break", "couleur": "bleu"}),
    ("voiture", {"gabarit": "suv", "couleur": "noir"}),
    ("camionnette", {}),
    ("camionnette", {"couleur": "gris", "vitres_arriere": False}),
    ("camping_car", {}),
    ("autocar", {}),
    ("tracteur_routier", {"couleur": "rouge"}),
    ("semi_remorque", {}),
    ("semi_remorque", {"avec_tracteur": False, "bache": "grise"}),
    ("moto", {}),
    ("moto", {"couleur": "noir"}),
]
