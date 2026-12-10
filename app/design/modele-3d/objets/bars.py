"""Bars, self-service et accueil du Mega Serena.

Objets :
- comptoir_bar : comptoir de bar droit, longueur libre (0,6 à 12 m). Côté clients : façade en tasseaux de bois
  (ou panneaux) rythmée de joints inox, plateau granit débordant avec ruban LED dessous, repose-pieds en laiton sur
  consoles. Côté barman : muret, plan de travail inox à 0,90 m, portes et tiroirs de froid, évier, colonne à bière ;
- comptoir_courbe : le même comptoir sur un arc (rayon, angle balayé), clients du côté convexe ;
- arriere_bar : meuble bas (portes bois et armoires à bouteilles vitrées réfrigérées), miroir, étagères en verre
  éclairées garnies de bouteilles, montants et corniche lumineuse ;
- vitrine_refrigeree : vitrine de présentation à vitre bombée (ou droite), étagères éclairées, pâtisseries,
  sandwichs et jus ; portes coulissantes côté personnel ;
- buffet_self : ligne (ou îlot double face) de self-service, bacs gastronormes GN 1/1 encastrés, cloches,
  pare-haleine vitré incliné, tablette haute éclairée, glissière à plateaux ;
- caisse : comptoir de caisse (tablette clients 1,05 m et plan caissier 0,90 m, ou un seul niveau à 0,90 m avec
  glissière à plateaux en fin de self), terminal tactile avec afficheur client, tiroir-caisse, imprimante, TPE ;
- comptoir_reception : banque d'accueil droite ou en arc, tablette haute, bureau assis, 1 à 4 postes (écran, clavier,
  souris, caisson), partie abaissée accessible (PMR) ;
- machine_cafe : machine à expresso professionnelle de 1 à 3 groupes, posée sur un comptoir ;
- distributeur_boissons : distributeur automatique vitré (bouteilles et canettes) ou à façade lumineuse.

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol (au plan de pose pour la machine à café),
face « avant » (clients) vers -Y, mètres. Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] :
le constructeur passe des paramètres, il ne met jamais à l'échelle. Les objets longs répètent des modules
(panneaux, portes, consoles, bacs) au lieu de s'étirer.

Cotes de référence : comptoir de bar 1,10 m côté clients, plan de travail barman 0,90 m, débord du plateau 0,24 m
(genoux), repose-pieds Ø 50 mm à 0,20 m du sol et 0,17 m devant la façade ; arrière-bar 0,90 m, étagères à 0,44 m
d'intervalle ; banque d'accueil 1,10 m debout, bureau 0,75 m, tablette PMR à 0,75 m avec 0,72 m de dégagement ;
self : plan 0,90 m, glissière 0,30 m à 0,86 m, bacs GN 1/1 530 x 325 mm, pare-haleine 1,45 m ;
distributeur 0,90 x 0,85 x 1,83 m ; machine 2 groupes 0,78 x 0,56 x 0,53 m (0,58 m avec les tasses).
Budget : comptoirs, arrière-bar, self et accueil (objets « héros ») ≤ 15 000 triangles jusqu'à 12 m (environ
1 000 à 1 300 triangles par mètre de façade ; un comptoir courbe presque circulaire de 6 m le dépasse) ;
mobilier moyen (vitrine, caisse, machine, distributeur) ≤ 4 000. L'arrière-bar plafonne à 72 bouteilles et
3 armoires froides : sur une grande longueur, les bouteilles se regroupent au centre de chaque travée.
Les tubes dont le tracé est vertical sont construits à plat puis basculés (_tube_yz, _tube_xz) : le repère de
construction.tube se retournerait sinon quand la tangente change de sens.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import random
import bmesh
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_y, rot_z, translation

ANGLE_LISSE = 50.0  # congés à 2-3 segments lissés, angles vifs des caissons conservés


# ------------------------------------------------------------------ outils 2D
def _rect(d0, d1, z0, z1):
    return [(d0, z0), (d1, z0), (d1, z1), (d0, z1)]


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


def _rect_arrondi(d0, d1, z0, z1, r_av=0.0, r_ar=0.0, seg=2):
    """Rectangle (d, z) dont les deux coins côté d0 (avant) et côté d1 (arrière) sont arrondis."""
    return _conge(_rect(d0, d1, z0, z1), [r_av, r_ar, r_ar, r_av], seg)


def _modules(a, b, cible):
    """Bornes d'un découpage de [a, b] en modules égaux proches de la longueur cible."""
    n = max(1, round((b - a) / cible))
    return [a + (b - a) * k / n for k in range(n + 1)]


def _recentrer(p):
    """Recentre la géométrie en X et Y sur l'origine ; renvoie (largeur, profondeur) hors tout."""
    xs = [v.co.x for v in p.bm.verts]
    ys = [v.co.y for v in p.bm.verts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    bmesh.ops.translate(p.bm, vec=(-cx, -cy, 0.0), verts=p.bm.verts)
    return max(xs) - min(xs), max(ys) - min(ys)


# ------------------------------------------------------------------ tracé de façade (droit ou en arc)
class Trace:
    """Ligne de façade d'un comptoir : droite selon X, ou arc de cercle (clients du côté convexe, vers -Y).

    Repère local : s = abscisse le long de la façade (croît vers +X), d = distance vers l'intérieur
    (côté personnel : +Y pour un comptoir droit, vers le centre de l'arc sinon), z = hauteur.
    """

    def __init__(self, y_ref=0.0, rayon=None, leger=False):
        self.y = y_ref        # comptoir droit : Y de la façade
        self.R = rayon        # comptoir courbe : rayon de la façade, centre à l'origine
        # mode léger (très grands arcs, pour tenir le budget de triangles) : arc plus grossier, lames sans chanfrein,
        # poignées et tubes à moins de facettes
        self.leger = leger
        # pas angulaire des balayages : flèche de corde ≤ 3 mm (8 mm en mode léger), entre 2 et 6° (9°)
        fleche, pas_max = (0.008, math.radians(9)) if leger else (0.003, math.radians(6))
        self.pas = 0.0 if rayon is None else max(math.radians(2), min(pas_max, 2 * math.acos(1 - fleche / rayon)))
        self.n_tube = 8 if leger else 12   # facettes du repose-pieds
        self.n_poignee = 6 if leger else 8

    def _t(self, s):
        return -math.pi / 2 + s / self.R

    def point(self, s, d=0.0, z=0.0):
        if self.R is None:
            return Vector((s, self.y + d, z))
        t = self._t(s)
        r = self.R - d
        return Vector((r * math.cos(t), r * math.sin(t), z))

    def repere(self, s):
        """Matrice du repère local en s : X = tangente, Y = vers l'intérieur, Z = haut."""
        o = self.point(s)
        if self.R is None:
            return Matrix.Translation(o)
        t = self._t(s)
        tx, ty = -math.sin(t), math.cos(t)
        nx, ny = -math.cos(t), -math.sin(t)
        return Matrix(((tx, nx, 0, o.x), (ty, ny, 0, o.y), (0, 0, 1, 0), (0, 0, 0, 1)))

    def pt(self, s, u, d, z):
        """Point d'une pièce rigide posée en s (u le long de la tangente)."""
        return self.repere(s) @ Vector((u, d, z))

    def facteur(self, d):
        """Rapport des longueurs le long de la ligne située à d de la façade."""
        return 1.0 if self.R is None else (self.R - d) / self.R

    def abscisses(self, s0, s1):
        if self.R is None:
            return [s0, s1]
        n = max(1, math.ceil(abs(s1 - s0) / self.R / self.pas))
        return [s0 + (s1 - s0) * k / n for k in range(n + 1)]

    def balayer(self, p, profil, s0, s1, mat, lisse=True):
        """Profil fermé [(d, z)] balayé le long de la façade de s0 à s1."""
        if s1 - s0 < 1e-4:
            return
        p.loft([[self.point(s, d, z) for d, z in profil] for s in self.abscisses(s0, s1)], mat, lisse=lisse)

    def boite(self, p, s, u0, u1, d0, d1, z0, z1, mat, biseau=0.0, seg=2):
        """Pavé rigide posé en s (petites pièces : joints, montants, cuve)."""
        p.boite(u0, d0, z0, u1, d1, z1, mat, biseau, seg, transfo=self.repere(s))

    def ligne(self, pts_sd, z):
        """Polyligne locale [(s, d)] vers le monde à la hauteur z, densifiée le long des arcs."""
        res = []
        for (sa, da), (sb, db) in zip(pts_sd, pts_sd[1:]):
            ss = self.abscisses(sa, sb) if abs(sb - sa) > 1e-6 else [sa, sb]
            n = len(ss) - 1
            for k in range(n):
                f = k / n
                res.append(self.point(sa + (sb - sa) * f, da + (db - da) * f, z))
        res.append(self.point(pts_sd[-1][0], pts_sd[-1][1], z))
        return res

    def peigne(self, p, s0, s1, z0, z1, mat, d_ar=0.03, rainure=0.012, lame=0.045, pas=0.062, ch=0.004):
        """Habillage en tasseaux verticaux (lames chanfreinées séparées par des rainures), d'un seul tenant."""
        L = s1 - s0
        n = max(2, round((L - lame) / pas) + 1)
        pr = (L - lame) / (n - 1)
        avant = []
        for i in range(n):
            a = s0 + i * pr
            b = a + lame
            if self.leger:
                avant += [(a, rainure), (a, 0.0), (b, 0.0), (b, rainure)]
            else:
                avant += [(a, rainure), (a, ch), (a + ch, 0.0), (b - ch, 0.0), (b, ch), (b, rainure)]
        dos = [(s, d_ar) for s in reversed(self.abscisses(s0, s1))]
        poly = [self.point(s, d) for s, d in avant + dos]
        p.prisme([(q.x, q.y) for q in poly], z0, z1, mat, lisse=False)  # lames nettes, chanfreins visibles


# ------------------------------------------------------------------ comptoirs en arc : rayon et angle
def _emprise_arc(R, A, e):
    """Largeur et profondeur hors tout d'un comptoir en arc (bord clients au rayon R, dos au rayon R - e)."""
    a = math.radians(A) / 2
    xs, ys = [], []
    for k in range(97):
        t = -math.pi / 2 - a + 2 * a * k / 96
        for r in (R, R - e):
            xs.append(r * math.cos(t)); ys.append(r * math.sin(t))
    return max(xs) - min(xs), max(ys) - min(ys)


def _resoudre_arc(rayon, angle, e, W=None, D=None):
    """Rayon et angle pour qu'un comptoir en arc d'épaisseur e remplisse une emprise W x D (si données)."""
    rmin = e + 0.4
    A = min(330.0, max(20.0, angle))
    R = max(rmin, rayon)

    def r_largeur(A):
        return max(rmin, W / (2 * math.sin(min(math.radians(A) / 2, math.pi / 2))))

    if W and D:
        lo, hi = 20.0, 330.0
        for _ in range(40):
            m = (lo + hi) / 2
            w, d = _emprise_arc(r_largeur(m), m, e)
            if d < D and w <= W + 1e-6:
                lo = m
            else:
                hi = m
        A = lo
        R = r_largeur(A)
    elif W:
        R = r_largeur(A)
    elif D:
        lo, hi = rmin, 60.0
        for _ in range(50):
            m = (lo + hi) / 2
            if _emprise_arc(m, A, e)[1] < D:
                lo = m
            else:
                hi = m
        R = lo
    return R, A


BUDGET_HEROS = 15000  # triangles d'un objet « héros » (comptoirs, self, accueil)


def _arc_ajuste(construire, rayon, angle, e, W=None, D=None):
    """Construit un comptoir en arc recentré ; s'il doit tenir dans W x D, corrige les petits dépassements.
    construire(R, A, leger) ; si le résultat dépasse le budget de triangles, il est reconstruit en mode léger."""
    p = _arc_ajuste_1(construire, rayon, angle, e, W, D, False)
    if p.triangles() > BUDGET_HEROS:
        p.bm.free()
        p = _arc_ajuste_1(construire, rayon, angle, e, W, D, True)
    return p


def _arc_ajuste_1(construire, rayon, angle, e, W, D, leger):
    cw, cd = W, D
    for essai in range(5):
        R, A = _resoudre_arc(rayon, angle, e, cw, cd)
        p = construire(R, A, leger)
        w, d = _recentrer(p)
        trop_w = W is not None and w > W + 1e-4
        trop_d = D is not None and d > D + 1e-4
        if not (trop_w or trop_d) or essai == 4:
            return p
        if trop_w:
            cw -= (w - W) + 2e-4
        if trop_d:
            cd -= (d - D) + 2e-4
        p.bm.free()
    return p


# ------------------------------------------------------------------ petites pièces communes
def _tube_yz(p, pts_yz, x, r, mat, n=8, ferme=False, transfo=None):
    """Tube dont le tracé [(y, z)] est dans le plan vertical X = x. Il est construit à plat (plan XY, où le repère
    de construction.tube reste continu) puis basculé, ce qui évite les vrilles quand la tangente change de sens."""
    M = Matrix(((0, 0, 1, x), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    p.tube([(a, b, 0.0) for a, b in pts_yz], r, mat, n=n, ferme=ferme, transfo=M if transfo is None else transfo @ M)


def _tube_xz(p, pts_xz, y, r, mat, n=8):
    """Tube dont le tracé [(x, z)] est dans le plan vertical Y = y (même principe que _tube_yz)."""
    p.tube([(a, b, 0.0) for a, b in pts_xz], r, mat, n=n, transfo=translation(0, y, 0) @ rot_x(90))


def _boucle(pts):
    """Boucle fermée commençant au milieu de son dernier côté, pour que le tube se referme sans couture."""
    a, b = pts[-1], pts[0]
    return [tuple((u + v) / 2 for u, v in zip(a, b))] + list(pts)


def _bouteille(p, x, y, z, genre, verre, bouchon, etiquette=None, n=8):
    """Bouteille tournée (vin, whisky, liqueur, bière, soda) avec capsule et étiquette."""
    if genre == "vin":
        r, h, prof = 0.037, 0.30, [(0.034, 0), (0.037, 0.006), (0.037, 0.19), (0.022, 0.225), (0.0145, 0.245), (0.0145, 0.30)]
    elif genre == "whisky":
        r, h, prof = 0.041, 0.27, [(0.038, 0), (0.041, 0.006), (0.041, 0.195), (0.031, 0.214), (0.016, 0.228), (0.016, 0.27)]
    elif genre == "liqueur":
        r, h, prof = 0.046, 0.24, [(0.042, 0), (0.046, 0.008), (0.046, 0.14), (0.026, 0.185), (0.015, 0.2), (0.015, 0.24)]
    elif genre == "biere":
        r, h, prof = 0.031, 0.23, [(0.028, 0), (0.031, 0.006), (0.031, 0.125), (0.017, 0.175), (0.0135, 0.2), (0.0135, 0.23)]
    else:  # soda en PET 50 cl
        r, h, prof = 0.033, 0.20, [(0.028, 0), (0.033, 0.01), (0.033, 0.12), (0.016, 0.165), (0.0135, 0.18), (0.0135, 0.20)]
    p.revolution([(a, z + b) for a, b in prof], verre, cx=x, cy=y, n=n)
    rc = prof[-1][0]
    p.cylindre(x, y, z + h - 0.022, z + h + 0.004, rc + 0.0025, bouchon, n=n)
    if etiquette:
        hb = prof[2][1]
        p.cylindre(x, y, z + 0.30 * hb, z + 0.80 * hb, r + 0.0012, etiquette, n=n, capuchons=False)


def _glissiere(p, x0, x1, y_av, y_ar, z=0.86, mat="inox_brosse", pas=0.9):
    """Glissière à plateaux : 4 tubes Ø 20 mm sur consoles plates, de y_av (bord clients) à y_ar (façade)."""
    r = 0.010
    for k in range(4):
        y = y_av + 0.012 + k * (y_ar - y_av - 0.07) / 3
        p.cylindre_axe((x0 + 0.01, y, z), (x1 - 0.01, y, z), r, mat, n=8)
    n = max(2, math.ceil((x1 - x0 - 0.2) / pas) + 1)
    for k in range(n):
        x = x0 + 0.1 + k * (x1 - x0 - 0.2) / (n - 1)
        p.boite(x - 0.02, y_av + 0.004, z - r - 0.022, x + 0.02, y_ar + 0.01, z - r, mat, biseau=0.003, segments=1)


# ------------------------------------------------------------------ comptoir de bar (droit ou courbe)
def _comptoir(p, tr, s0, s1, P, H, facade, style, plateau, accent, repose_pieds, eclairage, evier, tireuse):
    """Comptoir de bar le long d'un tracé, de s0 à s1 (corps), plateau débordant de 3 cm aux extrémités."""
    deb = min(0.24, 0.30 * P)      # débord du plateau côté clients (genoux)
    B = P - deb                    # bord du plan de travail côté barman, compté depuis la façade
    zt = 0.90                      # plan de travail barman
    zp = H - 0.04                  # dessous du plateau granit (4 cm)
    dm = 0.14                      # muret qui porte le plateau
    dl = min(0.30, B - 0.12)       # le plateau forme une tablette de service au-dessus du plan barman
    zh, zb = zp - 0.035, 0.13      # haut et bas des panneaux de façade

    # plateau granit : nez demi-rond côté clients, petit chanfrein côté barman
    tr.balayer(p, _rect_arrondi(-deb, dl, zp, H, 0.018, 0.004, 3), s0 - 0.03, s1 + 0.03, plateau)
    # bandeaux inox haut (sous le plateau) et bas, socle noir en retrait
    tr.balayer(p, _rect(-0.004, dm, zh, zp), s0, s1, accent)
    tr.balayer(p, _rect(-0.004, 0.03, 0.10, zb), s0, s1, accent)
    tr.balayer(p, _rect(0.045, B - 0.07, 0.0, 0.10), s0, s1, "metal_noir")
    if eclairage:  # ruban LED sous le débord, qui lèche la façade
        tr.balayer(p, _rect(-0.075, -0.055, zp - 0.008, zp), s0 + 0.02, s1 - 0.02, "emissif_chaud")

    # caisson (abaissé sous l'évier), muret, plan de travail
    e_s = s1 - 0.62 if (evier and tr.R is None and s1 - s0 >= 1.6) else None
    corps = _rect(0.03, B - 0.05, 0.10, 0.86)
    if e_s is None:
        tr.balayer(p, corps, s0, s1, "metal_noir")
    else:
        tr.balayer(p, corps, s0, e_s - 0.25, "metal_noir")
        tr.balayer(p, _rect(0.03, B - 0.05, 0.10, 0.72), e_s - 0.25, e_s + 0.25, "metal_noir")
        tr.balayer(p, corps, e_s + 0.25, s1, "metal_noir")
    tr.balayer(p, _rect(0.03, dm, 0.86, zh), s0, s1, accent)
    plan = _rect_arrondi(dm, B, zt - 0.04, zt, 0.0, 0.012, 2)
    if e_s is None:
        tr.balayer(p, plan, s0, s1, accent)
    else:
        a, b = e_s - 0.22, e_s + 0.22
        de0, de1 = dm + 0.06, B - 0.08
        tr.balayer(p, plan, s0, a, accent)
        tr.balayer(p, plan, b, s1, accent)
        tr.balayer(p, _rect(dm, de0, zt - 0.04, zt), a, b, accent)
        tr.balayer(p, _rect_arrondi(de1, B, zt - 0.04, zt, 0.0, 0.012, 2), a, b, accent)
        # cuve inox embouti, bonde, mitigeur col de cygne
        tr.boite(p, e_s, -0.22, 0.22, de0, de1, 0.735, 0.75, accent)
        for u0, u1, d0, d1 in [(-0.22, 0.22, de0, de0 + 0.004), (-0.22, 0.22, de1 - 0.004, de1),
                               (-0.22, -0.216, de0, de1), (0.216, 0.22, de0, de1)]:
            tr.boite(p, e_s, u0, u1, d0, d1, 0.75, zt - 0.001, accent)
        dc = (de0 + de1) / 2
        p.cylindre_axe(tr.pt(e_s, 0.0, dc, 0.749), tr.pt(e_s, 0.0, dc, 0.753), 0.032, "metal_noir", n=16)
        db = (de1 + B) / 2
        p.cylindre_axe(tr.pt(e_s, 0.0, db, zt), tr.pt(e_s, 0.0, db, zt + 0.03), 0.024, "chrome", n=16)
        bec = [(db, zt + 0.02), (db, 1.10), (db - 0.012, 1.145), (db - 0.045, 1.165), (db - 0.08, 1.15),
               (db - 0.10, 1.115), (db - 0.10, 1.075)]
        _tube_yz(p, bec, 0.0, 0.011, "chrome", n=10, transfo=tr.repere(e_s))
        p.cylindre_axe(tr.pt(e_s, 0.0, db, zt + 0.10), tr.pt(e_s, 0.07, db, zt + 0.12), 0.006, "chrome", n=8)

    # façade clients : modules de tasseaux (ou panneaux) séparés par des joints inox
    bf = _modules(s0, s1, 1.2 if style == "tasseaux" else 0.9)
    for i, (a, b) in enumerate(zip(bf, bf[1:])):
        a2 = a + (0.012 if i > 0 else 0.0)
        b2 = b - (0.012 if i < len(bf) - 2 else 0.0)
        if style == "tasseaux":
            tr.peigne(p, a2, b2, zb, zh, facade)
        else:
            tr.balayer(p, _rect_arrondi(0.0, 0.03, zb, zh, 0.006, 0.0, 2), a2, b2, facade)
    for s in bf[1:-1]:
        tr.boite(p, s, -0.012, 0.012, -0.004, 0.03, zb, zh, accent, biseau=0.002, seg=1)

    # joues d'extrémité en bois (pleine hauteur côté clients, hauteur de plan côté barman)
    joue = [(-0.004, 0.0), (B, 0.0), (B, zt), (dm, zt), (dm, zp), (-0.004, zp)]
    p.extrusion_profil(joue, -0.03, 0.0, facade, biseau=0.004, transfo=tr.repere(s0))
    p.extrusion_profil(joue, 0.0, 0.03, facade, biseau=0.004, transfo=tr.repere(s1))

    # côté barman : portes de froid et tiroirs inox, poignées barres
    bp = _modules(s0, s1, 0.60)
    for i, (a, b) in enumerate(zip(bp, bp[1:])):
        m = (a + b) / 2
        larg = (b - a) * tr.facteur(B)
        hw = max(0.05, min(0.15, larg / 2 - 0.07))
        tiroirs = (i % 3 == 2) and not (e_s is not None and a - 0.1 <= e_s <= b + 0.1)
        vantaux = [(0.12, 0.475), (0.485, 0.845)] if tiroirs else [(0.12, 0.845)]
        for z0, z1 in vantaux:
            tr.balayer(p, _rect_arrondi(B - 0.05, B - 0.03, z0, z1, 0.0, 0.004, 1), a + 0.003, b - 0.003, accent)
            zh_p = z1 - 0.05
            p.cylindre_axe(tr.pt(m, -hw, B - 0.012, zh_p), tr.pt(m, hw, B - 0.012, zh_p), 0.007, "chrome", n=tr.n_poignee)
            for u in (-hw + 0.02, hw - 0.02):
                p.cylindre_axe(tr.pt(m, u, B - 0.031, zh_p), tr.pt(m, u, B - 0.012, zh_p), 0.005, "chrome", n=6)

    # repose-pieds en laiton : retours arrondis vers la façade, consoles aux joints
    if repose_pieds:
        dr, zr, rc = -min(0.17, deb - 0.05), 0.20, 0.07
        sa, sb = s0 + 0.10, s1 - 0.10
        pts = [(sa, 0.02)]
        pts += [(sa + rc + rc * math.cos(math.radians(180 + 90 * k / 4)), dr + rc + rc * math.sin(math.radians(180 + 90 * k / 4))) for k in range(5)]
        pts += [(sb - rc + rc * math.cos(math.radians(270 + 90 * k / 4)), dr + rc + rc * math.sin(math.radians(270 + 90 * k / 4))) for k in range(5)]
        pts += [(sb, 0.02)]
        p.tube(tr.ligne(pts, zr), 0.025, "laiton", n=tr.n_tube)
        for s in (sa, sb):
            p.cylindre_axe(tr.pt(s, 0.0, -0.012, zr), tr.pt(s, 0.0, 0.0, zr), 0.042, "laiton", n=16)
        consoles = [s for s in bf[1:-1] if sa + 0.15 < s < sb - 0.15]
        if not consoles and sb - sa > 1.0:
            consoles = [(sa + sb) / 2]
        for s in consoles:
            p.cylindre_axe(tr.pt(s, 0.0, -0.004, zr), tr.pt(s, 0.0, dr, zr), 0.011, "laiton", n=10)
            p.cylindre_axe(tr.pt(s, 0.0, -0.016, zr), tr.pt(s, 0.0, -0.004, zr), 0.035, "laiton", n=16)

    # colonne à bière en T (trois becs) sur le plan barman, avec égouttoir
    if tireuse and s1 - s0 >= 1.2:
        dt = min(B - 0.15, dl + 0.075)
        q = Piece("tireuse")
        q.cylindre(0, dt, zt, zt + 0.02, 0.06, "chrome", n=16)
        q.cylindre(0, dt, zt + 0.02, 1.30, 0.032, "chrome", n=16)
        q.cylindre_axe((-0.17, dt, 1.32), (0.17, dt, 1.32), 0.034, "chrome", n=16)
        for u in (-0.11, 0.0, 0.11):
            q.cylindre_axe((u, dt, 1.32), (u, dt + 0.07, 1.32), 0.012, "chrome", n=10)
            q.cylindre_axe((u, dt + 0.065, 1.325), (u, dt + 0.065, 1.265), 0.009, "chrome", n=10)
            q.cylindre_axe((u, dt + 0.052, 1.335), (u, dt + 0.07, 1.46), 0.011, "plastique_noir", n=10, r1=0.016)
        q.boite(-0.20, dt + 0.02, zt, 0.20, dt + 0.14, zt + 0.015, accent, biseau=0.004, segments=1)
        q.boite(-0.19, dt + 0.03, zt + 0.015, 0.19, dt + 0.13, zt + 0.017, "metal_noir")
        p.ajouter(q, tr.repere(s0 + 0.55))
        q.bm.free()


def creer_comptoir_bar(largeur=3.0, profondeur=0.80, hauteur=1.10, facade="bois_moyen", style="tasseaux",
                       plateau="granit_noir", accent="inox_brosse", repose_pieds=True, eclairage=True,
                       evier=True, tireuse=True):
    """Comptoir de bar droit. largeur = longueur (0,6 à 12 m), profondeur = plateau compris (débord 0,24 m).
    style : « tasseaux » (lames verticales) ou « panneaux » (panneaux lisses à joints inox)."""
    P = max(0.55, profondeur)
    deb = min(0.24, 0.30 * P)
    tr = Trace(y_ref=-P / 2 + deb)
    p = Piece("Comptoir de bar", ANGLE_LISSE)
    _comptoir(p, tr, -largeur / 2 + 0.03, largeur / 2 - 0.03, P, hauteur, facade, style, plateau, accent,
              repose_pieds, eclairage, evier, tireuse)
    return p.objet()


def creer_comptoir_courbe(rayon=2.5, angle=90.0, epaisseur=0.80, hauteur=1.10, largeur=None, profondeur=None,
                          facade="bois_moyen", style="tasseaux", plateau="granit_noir", accent="inox_brosse",
                          repose_pieds=True, eclairage=True, tireuse=True):
    """Comptoir de bar en arc de cercle, clients du côté convexe (-Y), barman au centre.
    rayon = rayon du bord du plateau côté clients, angle = angle balayé (20 à 330°), epaisseur = profondeur du
    comptoir. Si largeur et/ou profondeur (emprise au sol) sont données, le rayon (et l'angle si les deux le sont)
    sont recalculés pour que le comptoir remplisse exactement cette emprise."""
    e = max(0.55, epaisseur)
    deb = min(0.24, 0.30 * e)

    def construire(R, A, leger):
        tr = Trace(rayon=R - deb, leger=leger)
        demi = (R - deb) * math.radians(A) / 2
        p = Piece("Comptoir de bar courbe", ANGLE_LISSE)
        _comptoir(p, tr, -demi + 0.03, demi - 0.03, e, hauteur, facade, style, plateau, accent,
                  repose_pieds, eclairage, False, tireuse)
        return p

    return _arc_ajuste(construire, rayon, angle, e, largeur, profondeur).objet()


# ------------------------------------------------------------------ arrière-bar
def _armoire_bouteilles(p, a, b, yp, y1, accent, garnir, rng):
    """Module bas réfrigéré : caisson noir éclairé, clayette, porte vitrée cadre inox, bouteilles de bière."""
    zb, zh = 0.10, 0.86
    noir = "plastique_noir"
    p.boite(a, yp + 0.022, zb, b, y1, zb + 0.04, noir)
    p.boite(a, yp + 0.022, zh - 0.04, b, y1, zh, noir)
    p.boite(a, y1 - 0.03, zb + 0.04, b, y1, zh - 0.04, noir)
    p.boite(a, yp + 0.022, zb + 0.04, a + 0.02, y1 - 0.03, zh - 0.04, noir)
    p.boite(b - 0.02, yp + 0.022, zb + 0.04, b, y1 - 0.03, zh - 0.04, noir)
    p.boite(a + 0.03, yp + 0.03, zh - 0.05, b - 0.03, yp + 0.05, zh - 0.04, "emissif_blanc")
    zc = 0.47
    p.boite(a + 0.02, yp + 0.03, zc - 0.008, b - 0.02, y1 - 0.03, zc, accent)
    # porte : cadre inox, vitrage
    f = 0.035
    for x0, x1, z0, z1 in [(a + 0.002, a + 0.002 + f, 0.105, 0.855), (b - 0.002 - f, b - 0.002, 0.105, 0.855),
                           (a + 0.002 + f, b - 0.002 - f, 0.105, 0.105 + f), (a + 0.002 + f, b - 0.002 - f, 0.855 - f, 0.855)]:
        p.boite(x0, yp, z0, x1, yp + 0.022, z1, accent, biseau=0.003, segments=1)
    p.boite(a + 0.002 + f, yp + 0.008, 0.105 + f, b - 0.002 - f, yp + 0.014, 0.855 - f, "verre")
    xh = b - 0.02
    p.cylindre_axe((xh, yp - 0.023, 0.50), (xh, yp - 0.023, 0.78), 0.007, "chrome", n=8)
    for z in (0.52, 0.76):
        p.cylindre_axe((xh, yp + 0.001, z), (xh, yp - 0.023, z), 0.005, "chrome", n=6)
    if garnir:
        n = max(1, int((b - a - 0.10) / 0.075))
        for z in (zb + 0.04, zc):
            for k in range(n):
                x = a + 0.05 + (b - a - 0.10) * (k + 0.5) / n
                _bouteille(p, x, yp + 0.09, z, "biere", rng.choice(["verre_fume", "verre_fume", "vegetal_fonce"]),
                           rng.choice(["laiton", "plastique_rouge", "chrome"]), rng.choice(["stratifie_blanc", "cloison_creme"]))


def creer_arriere_bar(largeur=3.0, profondeur=0.60, hauteur=2.40, facade="bois_fonce", plateau="granit_noir",
                      accent="inox_brosse", etageres=2, bouteilles=True, refrigere=True, eclairage=True):
    """Arrière-bar adossé à une cloison (+Y) : meuble bas de 0,90 m, miroir, étagères en verre éclairées.
    Sous 1,60 m de hauteur, seul le meuble bas est construit."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    zt = 0.90
    yp = y0 + 0.035  # nu des portes : le plateau déborde de 3,5 cm
    rng = random.Random(7)
    p = Piece("Arrière-bar", ANGLE_LISSE)
    p.extrusion_profil(_rect_arrondi(y0, y1, zt - 0.04, zt, 0.012, 0.0, 3), x0, x1, plateau)
    p.boite(x0 + 0.03, yp + 0.06, 0.0, x1 - 0.03, y1, 0.10, "metal_noir")
    p.boite(x0, yp, 0.0, x0 + 0.025, y1, zt - 0.04, facade, biseau=0.004)
    p.boite(x1 - 0.025, yp, 0.0, x1, y1, zt - 0.04, facade, biseau=0.004)
    bornes = _modules(x0 + 0.025, x1 - 0.025, 0.60)
    n = len(bornes) - 1
    # armoires à bouteilles un module sur deux, trois au plus réparties sur la longueur (budget de triangles)
    froids = [i for i in range(n) if i % 2 == 1] if (refrigere and n >= 2) else []
    if len(froids) > 3:
        froids = [froids[round(k * (len(froids) - 1) / 2)] for k in range(3)]
    for i, (a, b) in enumerate(zip(bornes, bornes[1:])):
        if i in froids:
            _armoire_bouteilles(p, a, b, yp, y1, accent, bouteilles, rng)
            continue
        p.boite(a, yp + 0.02, 0.10, b, y1, zt - 0.04, "metal_noir")
        p.boite(a + 0.002, yp, 0.105, b - 0.002, yp + 0.02, zt - 0.045, facade, biseau=0.003, segments=1)
        xh = b - 0.045 if i % 2 == 0 else a + 0.045
        p.cylindre_axe((xh, y0 + 0.012, 0.56), (xh, y0 + 0.012, 0.80), 0.007, "chrome", n=8)
        for z in (0.58, 0.78):
            p.cylindre_axe((xh, yp + 0.001, z), (xh, y0 + 0.012, z), 0.005, "chrome", n=6)

    if H >= 1.6:
        zc = H - 0.18  # dessous de la corniche
        p.boite(x0 + 0.025, y1 - 0.012, zt, x1 - 0.025, y1, zc, "miroir")
        nb = max(1, round(L / 1.0))
        lm = 0.05
        xs = [x0 + k * L / nb for k in range(nb + 1)]
        for k, xm in enumerate(xs):
            xa = x0 if k == 0 else (x1 - lm if k == nb else xm - lm / 2)
            p.boite(xa, y1 - 0.30, zt, xa + lm, y1 - 0.012, zc, facade, biseau=0.004)
        p.boite(x0, y1 - 0.34, zc, x1, y1, H, facade, biseau=0.006)
        if eclairage:
            p.boite(x0 + 0.05, y1 - 0.33, zc - 0.006, x1 - 0.05, y1 - 0.31, zc, "emissif_chaud")
        k_et = max(1, min(etageres, int((zc - zt - 0.10) / 0.34)))
        niveaux = [zt + (zc - zt) * (j + 1) / (k_et + 1) for j in range(k_et)]
        # au plus 72 bouteilles en tout (armoires froides comprises) : au-delà, celles des étagères se regroupent
        # au centre de chaque travée, au pas normal
        dans_froids = sum(2 * max(1, int((bornes[i + 1] - bornes[i] - 0.10) / 0.075)) for i in froids) if bouteilles else 0
        places = sum(max(1, int((xs[j + 1] - xs[j] - lm - 0.04) / 0.10)) for j in range(nb)) * k_et
        f_bt = min(1.0, max(0, 72 - dans_froids) / places)
        for j in range(nb):
            xa = xs[j] + (lm if j == 0 else lm / 2)
            xb = xs[j + 1] - (lm if j == nb - 1 else lm / 2)
            for z in niveaux:
                p.boite(xa, y1 - 0.28, z - 0.012, xb, y1 - 0.012, z, "verre")
                if eclairage:
                    p.boite(xa + 0.01, y1 - 0.275, z - 0.018, xb - 0.01, y1 - 0.26, z - 0.012, "emissif_chaud")
                if bouteilles:
                    nbt = max(1, int((xb - xa - 0.04) / 0.10))
                    pas_b = (xb - xa - 0.04) / nbt
                    nb_k = max(1, int(nbt * f_bt + 1e-6))
                    for k in range(nb_k):
                        x = (xa + xb) / 2 + (k - (nb_k - 1) / 2) * pas_b
                        _bouteille(p, x, y1 - 0.14 + rng.uniform(-0.03, 0.03), z,
                                   rng.choice(["vin", "whisky", "liqueur", "whisky", "vin"]),
                                   rng.choice(["verre_fume", "verre_fume", "verre", "vegetal_fonce"]),
                                   rng.choice(["laiton", "metal_noir", "bois_clair", "plastique_rouge", "chrome"]),
                                   rng.choice(["stratifie_blanc", "cloison_creme", "metal_noir", None]))
    return p.objet()


# ------------------------------------------------------------------ vitrine réfrigérée
def creer_vitrine_refrigeree(largeur=1.20, profondeur=0.85, hauteur=1.35, vitre="bombee", facade="bois_moyen",
                             accent="inox_brosse", produits=True):
    """Vitrine de présentation réfrigérée : soubassement habillé, sole inox à 0,88 m, vitre bombée (ou droite),
    deux étagères éclairées en gradins, portes coulissantes côté personnel (+Y)."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    zs = 0.88                       # sole d'exposition
    yv0 = y0 + 0.035                # pied de la vitre
    yv1 = yv0 + (0.30 if vitre == "bombee" else 0.17)   # haut de la vitre
    yr = y1 - 0.07                  # portes coulissantes arrière
    zv0, zv1 = zs + 0.02, H - 0.012
    e = 0.012                       # épaisseur des joues vitrées
    p = Piece("Vitrine réfrigérée", ANGLE_LISSE)

    # soubassement : socle, grille du groupe froid, panneau de façade, nez inox
    p.boite(x0 + 0.02, y0 + 0.05, 0.0, x1 - 0.02, y1 - 0.05, 0.10, "metal_noir")
    p.boite(x0, y0 + 0.02, 0.10, x1, y1 - 0.02, zs - 0.08, facade, biseau=0.004)
    p.boite(x0 + 0.03, y0 + 0.012, 0.10, x1 - 0.03, y0 + 0.02, 0.18, "plastique_noir")
    for k in range(3):
        z = 0.112 + 0.024 * k
        p.boite(x0 + 0.035, y0 + 0.004, z, x1 - 0.035, y0 + 0.016, z + 0.012, accent, biseau=0.003, segments=1)
    p.boite(x0, y0, 0.18, x1, y0 + 0.022, zs - 0.08, facade, biseau=0.004)
    # nez inox (pied de la vitre), sole, platines d'about qui ferment les deux extrémités
    p.extrusion_profil(_rect_arrondi(y0, y0 + 0.07, zs - 0.08, zs + 0.02, 0.012, 0.0, 2), x0 + e, x1 - e, accent)
    p.boite(x0 + e, y0 + 0.07, zs - 0.08, x1 - e, y1 - 0.02, zs, accent)
    about = _rect_arrondi(y0, y1 - 0.02, zs - 0.08, zs + 0.02, 0.012, 0.004, 2)
    p.extrusion_profil(about, x0, x0 + e, accent)
    p.extrusion_profil(about, x1 - e, x1, accent)
    # côté personnel : portes coulissantes inox du soubassement
    for k, (xa, xb) in enumerate([(x0 + 0.02, 0.015), (-0.015, x1 - 0.02)]):
        yy = y1 - 0.024 + 0.011 * k
        p.boite(xa, yy, 0.12, xb, yy + 0.010, zs - 0.085, accent, biseau=0.002, segments=1)
        xm = xa + 0.06 if k == 0 else xb - 0.06
        p.boite(xm - 0.04, yy + 0.008, 0.62, xm + 0.04, yy + 0.0115, 0.65, "plastique_noir")

    # vitre de façade (bombée ou inclinée)
    def courbe_vitre(m=10):
        if vitre == "bombee":
            return [(yv0 + (yv1 - yv0) * (1 - math.cos(t)), zv0 + (zv1 - zv0) * math.sin(t))
                    for t in (math.pi / 2 * k / m for k in range(m + 1))]
        return [(yv0, zv0), (yv1, zv1)]

    def y_vitre(z):
        f = max(0.0, min(1.0, (z - zv0) / (zv1 - zv0)))
        if vitre == "bombee":
            return yv0 + (yv1 - yv0) * (1 - math.cos(math.asin(f)))
        return yv0 + (yv1 - yv0) * f

    ext = courbe_vitre()
    inte = []
    for i, (y, z) in enumerate(ext):
        a, b = ext[max(0, i - 1)], ext[min(len(ext) - 1, i + 1)]
        t = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        inte.append((y + 0.008 * t.y, z - 0.008 * t.x))
    p.extrusion_profil(ext + list(reversed(inte)), x0 + e, x1 - e, "verre")
    # dessus vitré, profil inox de jonction, joues vitrées cerclées d'inox
    p.boite(x0 + e, yv1, H - 0.012, x1 - e, yr + 0.03, H, "verre")
    p.cylindre_axe((x0 + e, yv1, H - 0.008), (x1 - e, yv1, H - 0.008), 0.008, accent, n=10)
    contour = [(yv0 - 0.002, zv0)] + ext[1:] + [(yv1, H), (yr + 0.03, H), (yr + 0.03, zv0)]
    for xa, xb in ((x0, x0 + e), (x1 - e, x1)):
        p.extrusion_profil(contour, xa, xb, "verre")
        _tube_yz(p, _boucle([(y, min(z, H - 0.006)) for y, z in contour]), (xa + xb) / 2, 0.006, accent, n=6, ferme=True)
    # portes coulissantes vitrées côté personnel, rails haut et bas
    p.boite(x0 + e, yr - 0.008, zs, x1 - e, yr + 0.03, zs + 0.02, accent)
    p.boite(x0 + e, yr - 0.008, H - 0.045, x1 - e, yr + 0.03, H - 0.012, accent)
    for k, (xa, xb) in enumerate([(x0 + e, 0.02), (-0.02, x1 - e)]):
        yy = yr + 0.01 * k
        p.boite(xa, yy, zs + 0.02, xb, yy + 0.006, H - 0.045, "verre")
        xm = xa + 0.05 if k == 0 else xb - 0.05
        p.boite(xm - 0.012, yy + 0.006, 1.0, xm + 0.012, yy + 0.016, 1.12, "plastique_noir", biseau=0.003, segments=1)
    # étagères en gradins sur montants, éclairage LED
    montants = (x0 + 0.06, x1 - 0.06)
    for xm in montants:
        p.cylindre(xm, yr - 0.03, zs, H - 0.045, 0.008, accent, n=8)
    etg = [zs + 0.16, zs + 0.31] if H - zs > 0.40 else [zs + 0.16]
    for z in etg:
        ya = y_vitre(z) + 0.045
        p.boite(x0 + e + 0.008, ya, z - 0.008, x1 - e - 0.008, yr - 0.015, z, "verre")
        p.boite(x0 + e + 0.02, ya + 0.004, z - 0.014, x1 - e - 0.02, ya + 0.02, z - 0.008, "emissif_blanc")
    p.boite(x0 + e + 0.02, yv1 + 0.02, H - 0.02, x1 - e - 0.02, yv1 + 0.04, H - 0.012, "emissif_blanc")

    if produits:
        # nombre de produits plafonné (5 tartes, 10 sandwichs, 11 bouteilles) : budget de 4 000 triangles
        # sole : tartelettes sur assiettes (profils tournés : assiette à aile, fond de tarte, garniture)
        n = max(1, min(5, int((L - 0.10) / 0.24)))
        yy = (y_vitre(zs + 0.06) + yr) / 2 - 0.03
        for k in range(n):
            x = x0 + 0.05 + (L - 0.10) * (k + 0.5) / n
            p.revolution([(0.0, zs), (0.085, zs), (0.10, zs + 0.010), (0.095, zs + 0.012), (0.0, zs + 0.006)],
                         "ceramique_blanche", cx=x, cy=yy, n=12)
            p.revolution([(0.068, zs + 0.006), (0.075, zs + 0.012), (0.075, zs + 0.042), (0.069, zs + 0.048), (0.0, zs + 0.048)],
                         "tissu_beige", cx=x, cy=yy, n=12)
            p.cylindre(x, yy, zs + 0.046, zs + 0.054, 0.064, ["tissu_rouge", "bois_fonce", "tissu_jaune"][k % 3], n=12)
        # étagère basse : sandwichs triangulaires (pain, garniture, pain)
        z = etg[0]
        n = max(1, min(10, int((L - 0.12) / 0.15)))
        yy = y_vitre(z) + 0.11
        tri = [(-0.055, 0.0), (0.055, 0.0), (0.0, 0.10)]
        for k in range(n):
            x = x0 + 0.06 + (L - 0.12) * (k + 0.5) / n
            for (ya, yb, mat) in [(0.0, 0.012, "tissu_beige"), (0.012, 0.024, "vegetal_vert"), (0.024, 0.036, "tissu_beige")]:
                p.extrusion_profil(tri, yy + ya, yy + yb, mat, transfo=translation(x, 0, z) @ rot_z(90))
        # étagère haute : bouteilles de jus et d'eau
        if len(etg) > 1:
            z = etg[1]
            n = max(1, min(11, int((L - 0.12) / 0.09)))
            yy = y_vitre(z) + 0.09
            for k in range(n):
                x = x0 + 0.06 + (L - 0.12) * (k + 0.5) / n
                v = ["polyester_orange", "verre", "vegetal_vert"][k % 3]
                _bouteille_mini(p, x, yy, z, v)
    return p.objet()


def _bouteille_mini(p, x, y, z, mat):
    """Petite bouteille de jus 25 cl."""
    p.revolution([(0.024, z), (0.026, z + 0.006), (0.026, z + 0.08), (0.014, z + 0.105), (0.012, z + 0.115)],
                 mat, cx=x, cy=y, n=8)
    p.cylindre(x, y, z + 0.112, z + 0.125, 0.0145, "metal_peint_blanc", n=8)


# ------------------------------------------------------------------ self-service
def creer_buffet_self(largeur=3.0, profondeur=None, hauteur=1.45, double_face=False, facade="bois_moyen",
                      accent="inox_brosse", couvercles=True):
    """Ligne de self (clients côté -Y, personnel côté +Y) ou îlot double face. Bacs GN 1/1 encastrés dans le plan
    à 0,90 m, glissière à plateaux, pare-haleine vitré incliné sous une tablette haute éclairée.
    profondeur par défaut : 1,10 m (ligne) ou 1,60 m (îlot)."""
    L, H = largeur, hauteur
    P = profondeur or (1.60 if double_face else 1.10)
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    zt = 0.90
    g = 0.32                                   # glissière à plateaux
    yc = y0 + g                                 # façade côté clients
    yc2 = y1 - g if double_face else y1         # façade arrière
    p = Piece("Buffet self-service", ANGLE_LISSE)
    rng = random.Random(3)

    # caisson, socle, joues
    p.boite(x0 + 0.04, yc + 0.05, 0.0, x1 - 0.04, yc2 - 0.05, 0.10, "metal_noir")
    p.boite(x0 + 0.03, yc + 0.02, 0.10, x1 - 0.03, yc2 - (0.02 if double_face else 0.035), zt - 0.04, "stratifie_gris")
    for xa in (x0, x1 - 0.03):
        p.boite(xa, yc, 0.0, xa + 0.03, yc2, zt - 0.04, facade, biseau=0.005)

    # plan inox percé pour les bacs : une rangée par face de service
    if double_face:
        gx, gy = 0.53, 0.325
        rangees = [(yc + 0.10, yc + 0.10 + gy), (yc2 - 0.10 - gy, yc2 - 0.10)]
    else:
        gx, gy = 0.325, 0.53
        rangees = [(yc + 0.10, yc + 0.10 + gy)]
    nb = max(1, int((L - 0.40) / (gx + 0.006)))
    W = nb * (gx + 0.006)
    ys = [yc - 0.02] + [v for r in rangees for v in r] + [yc2 + 0.02 if double_face else y1]
    for k in range(0, len(ys), 2):  # bandes pleines entre les rangées
        ya, yb = ys[k], ys[k + 1]
        if k == 0 or k == len(ys) - 2:
            ra = 0.01 if k == 0 else 0.0
            rb = 0.01 if (k == len(ys) - 2 and double_face) else 0.0
            p.extrusion_profil(_conge(_rect(ya, yb, zt - 0.04, zt), [ra, rb, rb, ra], 2), x0, x1, accent)
        else:
            p.boite(x0, ya, zt - 0.04, x1, yb, zt, accent)
    for ya, yb in rangees:
        p.boite(x0, ya, zt - 0.04, -W / 2, yb, zt, accent)
        p.boite(W / 2, ya, zt - 0.04, x1, yb, zt, accent)
    aliments = ["tissu_orange", "vegetal_vert", "tissu_beige", "bois_moyen", "tissu_rouge", "tissu_jaune"]
    for r, (ya, yb) in enumerate(rangees):
        for j in range(nb):
            xa = -W / 2 + j * (gx + 0.006) + 0.003
            xb = xa + gx
            # garniture bombée (gratin, légumes, riz...) dans le bac
            p.boite(xa + 0.01, ya + 0.01, 0.74, xb - 0.01, yb - 0.01, zt - 0.006, aliments[(j + 2 * r) % len(aliments)],
                    biseau=0.03, segments=2)
            if not (couvercles and j % 3 == 1):  # cuillère de service posée sur le rebord côté clients
                cx_, sens = xa + 0.6 * gx, (1 if r == 0 else -1)
                y_bord = ya if r == 0 else yb
                bol = (cx_, y_bord + sens * 0.11, zt - 0.004)
                p.sphere(*bol, 0.032, "inox_brosse", segments=6, anneaux=4, echelle=(1.0, 1.25, 0.35))
                _tube_yz(p, [(bol[1] - sens * 0.03, bol[2] + 0.004), (y_bord + sens * 0.006, zt + 0.012),
                             (y_bord - sens * 0.004, zt + 0.02)], bol[0], 0.005, "inox_brosse", n=6)
            c = 0.012
            for bx0, by0, bx1, by1 in [(xa, ya, xb, ya + c), (xa, yb - c, xb, yb), (xa, ya + c, xa + c, yb - c), (xb - c, ya + c, xb, yb - c)]:
                p.boite(bx0, by0, zt - 0.04, bx1, by1, zt + 0.004, accent)
            if couvercles and j % 3 == 1:  # cloche roll-top sur le bac
                arc = [(-gy / 2 + 0.012 + (gy - 0.024) * k / 10, 0.0) for k in range(11)]
                prof = [(y, zt + 0.004 + 0.07 * math.sin(math.pi * k / 10)) for k, (y, _) in enumerate(arc)]
                p.extrusion_profil(prof, xa + 0.012, xb - 0.012, "chrome", transfo=translation(0, (ya + yb) / 2, 0))
                p.cylindre((xa + xb) / 2, (ya + yb) / 2, zt + 0.068, zt + 0.092, 0.012, "plastique_noir", n=10)

    # pare-haleine : montants inox, tablette haute en verre éclairée dessous
    np_ = max(2, round(L / 1.0) + 1)
    xs = [x0 + 0.15 + k * (L - 0.30) / (np_ - 1) for k in range(np_)]
    ym = 0.0 if double_face else yc + 0.045
    ta0, ta1 = (-0.28, 0.28) if double_face else (yc - 0.02, yc + 0.40)
    for x in xs:
        p.cylindre(x, ym, zt, H - 0.022, 0.015, accent, n=12)
        p.cylindre(x, ym, zt, zt + 0.006, 0.032, accent, n=12)
        p.boite(x - 0.012, ta0 + 0.03, H - 0.05, x + 0.012, ta1 - 0.03, H - 0.022, accent, biseau=0.004, segments=1)
    p.boite(x0 + 0.08, ta0, H - 0.022, x1 - 0.08, ta1, H - 0.01, "verre")
    for ya_l in ([ta0 + 0.08, ta1 - 0.10] if double_face else [ta0 + 0.16]):
        p.boite(x0 + 0.12, ya_l, H - 0.03, x1 - 0.12, ya_l + 0.02, H - 0.022, "emissif_blanc")

    # éléments propres à une face de service (glissière, façade, vitre inclinée), répétés en rotation pour l'îlot
    c = Piece("face")
    _glissiere(c, x0, x1, y0, yc, mat=accent)
    bf = _modules(x0 + 0.03, x1 - 0.03, 0.9)
    for i, (a, b) in enumerate(zip(bf, bf[1:])):
        c.boite(a + (0.01 if i else 0), yc, 0.13, b - (0.01 if i < len(bf) - 2 else 0), yc + 0.022, zt - 0.10, facade,
                biseau=0.004)
    for x in bf[1:-1]:
        c.boite(x - 0.01, yc - 0.002, 0.13, x + 0.01, yc + 0.022, zt - 0.10, accent)
    c.boite(x0 + 0.03, yc - 0.004, zt - 0.10, x1 - 0.03, yc + 0.022, zt - 0.04, accent)
    c.boite(x0 + 0.03, yc - 0.004, 0.10, x1 - 0.03, yc + 0.022, 0.13, accent)
    yh, zh = ta0 + 0.01, H - 0.03          # arête haute de la vitre inclinée
    yb_, zb_ = yc - 0.12, 1.13             # arête basse (au-dessus de la glissière)
    c.extrusion_profil([(yb_, zb_), (yb_ + 0.008, zb_ - 0.002), (yh + 0.008, zh), (yh, zh)], x0 + 0.10, x1 - 0.10, "verre")
    c.cylindre_axe((x0 + 0.10, yb_ + 0.004, zb_), (x1 - 0.10, yb_ + 0.004, zb_), 0.008, accent, n=10)
    for x in xs:
        c.cylindre_axe((x, ym, 1.32), (x, yh + (yb_ - yh) * 0.35 + 0.006, zh + (zb_ - zh) * 0.35), 0.008, accent, n=8)
    p.ajouter(c)
    if double_face:
        p.ajouter(c, rot_z(180))
    else:  # côté personnel : portes inox d'armoire chaude
        bp = _modules(x0 + 0.03, x1 - 0.03, 0.6)
        for a, b in zip(bp, bp[1:]):
            p.boite(a + 0.002, y1 - 0.035, 0.12, b - 0.002, y1 - 0.015, zt - 0.06, accent, biseau=0.003, segments=1)
            m, hw = (a + b) / 2, min(0.15, (b - a) / 2 - 0.08)
            p.cylindre_axe((m - hw, y1 - 0.007, zt - 0.11), (m + hw, y1 - 0.007, zt - 0.11), 0.006, "chrome", n=8)
            for u in (m - hw + 0.02, m + hw - 0.02):
                p.cylindre_axe((u, y1 - 0.016, zt - 0.11), (u, y1 - 0.007, zt - 0.11), 0.004, "chrome", n=6)
    c.bm.free()
    return p.objet()


# ------------------------------------------------------------------ caisse
def creer_caisse(largeur=1.40, profondeur=None, hauteur=None, glissiere=False, facade="bois_moyen",
                 style="tasseaux", plateau="granit_noir", plan="stratifie_gris", accent="inox_brosse"):
    """Comptoir de caisse. Par défaut (bar, boutique) : tablette clients à 1,05 m pour le TPE et plan caissier à
    0,90 m (terminal tactile, afficheur client, imprimante), tiroir-caisse côté caissier (+Y).
    Avec glissiere=True (fin de ligne de self) : une glissière à plateaux longe la façade et le comptoir est d'un
    seul niveau à 0,90 m, à hauteur des plateaux. Toute hauteur inférieure à 1,0 m donne un comptoir à un niveau.
    profondeur par défaut 0,70 m, ou 1,00 m avec la glissière."""
    L = largeur
    H = hauteur or (0.90 if glissiere else 1.05)
    P = profondeur or (1.00 if glissiere else 0.70)
    y0, y1 = -P / 2, P / 2
    g = 0.32 if glissiere else 0.0
    yf = y0 + g + 0.03          # façade : le plateau déborde de 3 cm
    B = y1 - yf
    deux = H >= 1.0             # tablette haute clients + plan caissier plus bas
    zt = 0.90 if deux else H    # plan de pose du terminal
    zp, dm, dl = H - 0.03, 0.12, 0.24
    s0, s1 = -L / 2 + 0.03, L / 2 - 0.03
    tr = Trace(y_ref=yf)
    p = Piece("Caisse", ANGLE_LISSE)
    tr.balayer(p, _rect(-0.003, 0.03, 0.10, 0.13), s0, s1, accent)
    tr.balayer(p, _rect(0.045, B - 0.06, 0.0, 0.10), s0, s1, "metal_noir")
    if deux:
        tr.balayer(p, _rect_arrondi(-0.03, dl, zp, H, 0.012, 0.004, 3), -L / 2, L / 2, plateau)
        tr.balayer(p, _rect(-0.003, dm, zp - 0.03, zp), s0, s1, accent)
        tr.balayer(p, _rect(0.03, B - 0.02, 0.10, zt - 0.04), s0, s1, "stratifie_gris")
        tr.balayer(p, _rect(0.03, dm, zt - 0.04, zp - 0.03), s0, s1, accent)
        tr.balayer(p, _rect_arrondi(dm, B, zt - 0.04, zt, 0.0, 0.012, 2), s0, s1, plan)
        joue = [(-0.003, 0.0), (B, 0.0), (B, zt), (dm, zt), (dm, zp), (-0.003, zp)]
        d_terminal = max(dl + 0.10, min(B - 0.20, dl + 0.12))
    else:
        tr.balayer(p, _rect_arrondi(-0.03, B, zp, H, 0.012, 0.012, 3), -L / 2, L / 2, plateau)
        tr.balayer(p, _rect(-0.003, 0.03, zp - 0.03, zp), s0, s1, accent)
        tr.balayer(p, _rect(0.03, B - 0.02, 0.10, zp), s0, s1, "stratifie_gris")
        joue = [(-0.003, 0.0), (B, 0.0), (B, zp), (-0.003, zp)]
        d_terminal = max(0.25, B - 0.32)
    if style == "tasseaux":
        tr.peigne(p, s0, s1, 0.13, zp - 0.03, facade)
    else:
        tr.balayer(p, _rect_arrondi(0.0, 0.03, 0.13, zp - 0.03, 0.006, 0.0, 2), s0, s1, facade)
    p.extrusion_profil(joue, -0.03, 0.0, facade, biseau=0.004, transfo=tr.repere(s0))
    p.extrusion_profil(joue, 0.0, 0.03, facade, biseau=0.004, transfo=tr.repere(s1))
    if glissiere:
        _glissiere(p, -L / 2, L / 2, y0, yf - 0.03, z=min(0.86, H - 0.04), mat=accent)

    # terminal de caisse tactile 15" (vers le caissier) et afficheur client (vers -Y)
    xt = -0.12 if L >= 1.0 else 0.0
    yt = yf + d_terminal
    q = Piece("terminal")
    q.boite(-0.11, -0.12, 0.0, 0.11, 0.10, 0.025, "plastique_noir", biseau=0.006)
    q.boite(-0.03, -0.045, 0.025, 0.03, -0.015, 0.20, "plastique_noir", biseau=0.004, segments=1)
    ec = Piece("écran")
    ec.boite(-0.19, -0.022, -0.15, 0.19, 0.022, 0.15, "plastique_noir", biseau=0.008)
    ec.boite(-0.175, 0.021, -0.135, 0.175, 0.024, 0.135, "ecran_bleu")
    q.ajouter(ec, translation(0, 0.0, 0.31) @ rot_x(20))
    ec.bm.free()
    q.cylindre(0, -0.10, 0.025, 0.47, 0.012, "plastique_noir", n=10)
    q.boite(-0.11, -0.12, 0.42, 0.11, -0.088, 0.53, "plastique_noir", biseau=0.005, segments=1)
    q.boite(-0.10, -0.123, 0.43, 0.10, -0.119, 0.52, "ecran_bleu")
    p.ajouter(q, translation(xt, yt, zt))
    q.bm.free()
    # imprimante de tickets
    xi = min(L / 2 - 0.15, xt + 0.32)
    p.boite(xi - 0.075, yt - 0.06, zt, xi + 0.075, yt + 0.13, zt + 0.13, "plastique_noir", biseau=0.012)
    p.boite(xi - 0.04, yt + 0.115, zt + 0.12, xi + 0.04, yt + 0.12, zt + 0.17, "stratifie_blanc")
    # tiroir-caisse sous le plan, côté caissier
    p.boite(xt - 0.205, y1 - 0.022, zt - 0.155, xt + 0.205, y1, zt - 0.045, "metal_noir", biseau=0.004, segments=1)
    p.boite(xt - 0.08, y1 - 0.001, zt - 0.075, xt + 0.08, y1, zt - 0.06, "plastique_gris")
    p.cylindre_axe((xt + 0.15, y1, zt - 0.10), (xt + 0.15, y1 - 0.002, zt - 0.10), 0.009, "chrome", n=10)
    # TPE sur la tablette (ou au bord du plateau), tourné vers le client
    xp = min(L / 2 - 0.12, 0.38 if deux else 0.45)
    yp = yf + 0.06
    p.cylindre(xp, yp, H, H + 0.015, 0.045, "plastique_noir", n=16)
    t = Piece("TPE")
    t.boite(-0.04, -0.02, -0.085, 0.04, 0.02, 0.085, "plastique_noir", biseau=0.008)
    t.boite(-0.03, -0.0215, 0.015, 0.03, -0.019, 0.07, "ecran_bleu")
    t.boite(-0.03, -0.0215, -0.075, 0.03, -0.019, 0.0, "plastique_gris")
    p.ajouter(t, translation(xp, yp, H + 0.015 + 0.075) @ rot_x(-25))
    t.bm.free()
    return p.objet()


# ------------------------------------------------------------------ banque d'accueil
def _poste_travail(dt, B, zb, mat_caisson, telephone, cote, cote_tel=-1):
    """Un poste d'accueil en repère local (u, d, z) : écran 24", clavier, souris, caisson, téléphone."""
    q = Piece("poste")
    dm = min(dt + 0.09, B - 0.30)
    q.boite(-0.11, dm - 0.07, zb, 0.11, dm + 0.09, zb + 0.008, "aluminium", biseau=0.003, segments=1)
    q.boite(-0.03, dm - 0.04, zb + 0.008, 0.03, dm - 0.018, zb + 0.27, "aluminium", biseau=0.004, segments=1)
    ze = zb + 0.11
    q.boite(-0.275, dm - 0.018, ze, 0.275, dm + 0.008, ze + 0.33, "plastique_noir", biseau=0.004, segments=1)
    q.boite(-0.265, dm + 0.007, ze + 0.012, 0.265, dm + 0.010, ze + 0.32, "ecran_bleu")
    q.boite(-0.22, B - 0.26, zb, 0.22, B - 0.12, zb + 0.012, "aluminium", biseau=0.003, segments=1)
    q.boite(-0.21, B - 0.25, zb + 0.012, 0.21, B - 0.13, zb + 0.017, "plastique_noir")
    q.sphere(0.30, B - 0.19, zb + 0.012, 0.03, "plastique_noir", segments=12, anneaux=6, echelle=(0.6, 1.0, 0.4))
    if telephone:
        k = cote_tel
        q.boite(min(0.32 * k, 0.50 * k), B - 0.32, zb, max(0.32 * k, 0.50 * k), B - 0.13, zb + 0.05, "plastique_noir", biseau=0.012)
        q.boite(min(0.445 * k, 0.495 * k), B - 0.31, zb + 0.05, max(0.445 * k, 0.495 * k), B - 0.14, zb + 0.075, "plastique_noir", biseau=0.01)
    if cote == 0:
        return q
    # caisson à trois tiroirs sous le bureau
    u0, u1 = (0.30, 0.70) if cote > 0 else (-0.70, -0.30)
    q.boite(u0, B - 0.44, 0.0, u1, B - 0.03, zb - 0.035, mat_caisson, biseau=0.004, segments=1)
    for z0, z1 in [(0.02, 0.22), (0.23, 0.45), (0.46, zb - 0.045)]:
        q.boite(u0 + 0.004, B - 0.03, z0, u1 - 0.004, B - 0.012, z1, mat_caisson, biseau=0.003, segments=1)
        q.boite((u0 + u1) / 2 - 0.06, B - 0.012, z1 - 0.04, (u0 + u1) / 2 + 0.06, B - 0.004, z1 - 0.028, "chrome")
    return q


def _reception(p, tr, s0, s1, P, H, facade, tablette, bureau, accent, postes, pmr, eclairage):
    deb = 0.06                     # débord de la tablette côté clients
    B = P - deb                    # bord du bureau côté personnel
    zp = H - 0.04
    dw = 0.05                      # paroi de façade (panneau + ossature)
    dt = min(0.34, B - 0.34)       # fond de la tablette haute
    zb = 0.75                      # dessus du bureau
    zh = zp - 0.03
    zg0, zg1 = 0.30, 0.316         # gorge lumineuse horizontale
    s_pmr = s1 - 0.90 if (pmr and s1 - s0 >= 2.2) else s1

    # partie haute : tablette, bandeau, ossature, socle, panneaux à gorge lumineuse
    tr.balayer(p, _rect_arrondi(-deb, dt, zp, H, 0.018, 0.004, 3), s0 - 0.03, s_pmr + 0.03, tablette)
    if eclairage:
        tr.balayer(p, _rect(-0.05, -0.03, zp - 0.008, zp), s0 + 0.02, s_pmr - 0.02, "emissif_chaud")
    tr.balayer(p, _rect(-0.003, dw, zh, zp), s0, s_pmr, accent)
    tr.balayer(p, _rect(0.025, dw, 0.10, zh), s0, s_pmr, bureau)
    tr.balayer(p, _rect(0.03, dw, 0.0, 0.10), s0, s_pmr, "metal_noir")
    tr.balayer(p, _rect(0.012, 0.025, zg0, zg1), s0, s_pmr, "emissif_chaud" if eclairage else accent)
    bf = _modules(s0, s_pmr, 0.9)
    for i, (a, b) in enumerate(zip(bf, bf[1:])):
        a2 = a + (0.008 if i > 0 else 0.0)
        b2 = b - (0.008 if i < len(bf) - 2 else 0.0)
        tr.balayer(p, _rect_arrondi(0.0, 0.025, 0.10, zg0, 0.005, 0.0, 2), a2, b2, facade)
        tr.balayer(p, _rect_arrondi(0.0, 0.025, zg1, zh, 0.005, 0.0, 2), a2, b2, facade)
    for s in bf[1:-1]:
        tr.boite(p, s, -0.008, 0.008, -0.002, 0.025, 0.10, zh, accent)
    # consoles triangulaires sous la tablette, côté personnel
    for s in [bf[0] + 0.12] + bf[1:-1] + [bf[-1] - 0.12]:
        p.extrusion_profil([(dw, zp), (dt - 0.04, zp), (dw, zp - 0.14)], -0.006, 0.006, accent, transfo=tr.repere(s))
    # bureau assis (et tablette PMR qui le prolonge jusqu'au bord clients)
    tr.balayer(p, _rect_arrondi(dw, B, zb - 0.03, zb, 0.0, 0.01, 2), s0, s_pmr, bureau)
    joue = [(-0.003, 0.0), (B, 0.0), (B, zb), (dw + 0.02, zb), (dw + 0.02, zp), (-0.003, zp)]
    p.extrusion_profil(joue, -0.03, 0.0, facade, biseau=0.004, transfo=tr.repere(s0))
    if s_pmr < s1:
        tr.balayer(p, _rect_arrondi(-deb, B, zb - 0.03, zb, 0.01, 0.01, 2), s_pmr, s1, bureau)
        tr.balayer(p, _rect(0.27, 0.29, 0.10, zb - 0.03), s_pmr, s1, facade)
        tr.balayer(p, _rect(0.275, 0.29, 0.0, 0.10), s_pmr, s1, "metal_noir")
        tr.boite(p, s_pmr, 0.0, 0.03, -0.003, dw + 0.02, zb, zp, facade, biseau=0.004)
        tr.boite(p, s_pmr, 0.0, 0.03, -0.003, dw + 0.02, 0.0, zb - 0.03, facade, biseau=0.004)
        p.extrusion_profil(_rect(-deb, B, 0.0, zb - 0.03), 0.0, 0.03, facade, biseau=0.004, transfo=tr.repere(s1))
    else:
        p.extrusion_profil(joue, 0.0, 0.03, facade, biseau=0.004, transfo=tr.repere(s1))

    # postes de travail
    n = max(1, postes)
    for k in range(n):
        sk = s0 + (k + 0.5) * (s_pmr - s0) / n
        # caisson à droite du poste (il peut passer sous la tablette PMR), sinon à gauche, sinon aucun
        cote = 1 if sk + 0.72 < s1 else (-1 if sk - 0.72 > s0 else 0)
        tel = k == 0 and (sk - 0.52 > s0 or sk + 0.52 < s1)
        q = _poste_travail(dt, B, zb, bureau, tel, cote, -1 if sk - 0.52 > s0 else 1)
        p.ajouter(q, tr.repere(sk))
        q.bm.free()


def creer_comptoir_reception(largeur=None, profondeur=None, hauteur=1.10, forme="droite", rayon=3.0, angle=70.0,
                             epaisseur=0.80, postes=2, pmr=True, facade="bois_clair", tablette="marbre_blanc",
                             bureau="stratifie_blanc", accent="inox_brosse", eclairage=True):
    """Banque d'accueil / information : tablette haute à 1,10 m côté clients, bureau à 0,75 m côté personnel (+Y),
    postes équipés, extrémité droite abaissée (PMR) si la banque fait au moins 2,3 m.
    forme « droite » : largeur (3,6 m) x profondeur (0,80 m) ; forme « arc » : rayon du bord clients, angle balayé,
    epaisseur, ou emprise largeur x profondeur si elle est donnée."""
    if forme == "arc":
        e = max(0.70, epaisseur)

        def construire(R, A, leger):
            tr = Trace(rayon=R - 0.06, leger=leger)
            demi = (R - 0.06) * math.radians(A) / 2
            p = Piece("Banque d'accueil en arc", ANGLE_LISSE)
            _reception(p, tr, -demi + 0.03, demi - 0.03, e, hauteur, facade, tablette, bureau, accent, postes, pmr, eclairage)
            return p

        return _arc_ajuste(construire, rayon, angle, e, largeur, profondeur).objet()
    L = largeur or 3.6
    P = max(0.70, profondeur or epaisseur)
    tr = Trace(y_ref=-P / 2 + 0.06)
    p = Piece("Banque d'accueil", ANGLE_LISSE)
    _reception(p, tr, -L / 2 + 0.03, L / 2 - 0.03, P, hauteur, facade, tablette, bureau, accent, postes, pmr, eclairage)
    return p.objet()


# ------------------------------------------------------------------ machine à café
def _tasse(p, x, y, z, soucoupe=False):
    """Tasse à expresso en porcelaine (paroi, fond, anse), éventuellement sur sa soucoupe."""
    if soucoupe:
        p.revolution([(0.05, z), (0.062, z + 0.008), (0.058, z + 0.01), (0.0, z + 0.006)], "ceramique_blanche",
                     cx=x, cy=y, n=10, fermer_haut=False)
        z += 0.006
    p.revolution([(0.021, z), (0.029, z + 0.008), (0.033, z + 0.05), (0.030, z + 0.05), (0.026, z + 0.012), (0.0, z + 0.012)],
                 "ceramique_blanche", cx=x, cy=y, n=10, fermer_haut=False)
    _tube_xz(p, [(x + 0.031, z + 0.040), (x + 0.044, z + 0.038), (x + 0.046, z + 0.026), (x + 0.029, z + 0.016)],
             y, 0.0035, "ceramique_blanche", n=6)


def creer_machine_cafe(largeur=None, profondeur=0.56, hauteur=0.58, groupes=2, carrosserie="inox_brosse",
                       habillage="bois_fonce", tasses=True):
    """Machine à expresso professionnelle posée sur un comptoir (Z = 0 au plan de pose), groupes vers -Y.
    largeur par défaut 0,30 + 0,24 m par groupe ; si la largeur imposée est trop courte, on retire des groupes.
    hauteur = hors tout, tasses du chauffe-tasses comprises (corps 0,53 m pour 0,58 m)."""
    g = max(1, min(3, groupes))
    if largeur:
        g = max(1, min(g, int((largeur - 0.30) / 0.24 + 1e-6)))
    L = largeur or (0.30 + 0.24 * g)
    P, H = profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    yb = y0 + 0.22                       # façade du corps (bac égouttoir et poignées devant)
    zr = H - (0.023 if tasses else 0.0)  # dessus de la galerie du chauffe-tasses (tasses de 5 cm dépassant de 23 mm)
    zc = zr - 0.03                       # dessus du corps
    p = Piece("Machine à café", ANGLE_LISSE)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.cylindre(sx * (L / 2 - 0.07), (y0 + 0.05 + y1) / 2 + sy * ((y1 - y0 - 0.05) / 2 - 0.06), 0.0, 0.03, 0.018,
                       "plastique_noir", n=10)
    # socle avec bac égouttoir et grille, corps, flancs habillés
    p.boite(x0 + 0.012, y0, 0.03, x1 - 0.012, y1, 0.09, carrosserie, biseau=0.01)
    p.boite(x0 + 0.05, y0 + 0.018, 0.085, x1 - 0.05, yb - 0.01, 0.092, "metal_noir")
    for k in range(7):
        y = y0 + 0.025 + k * (yb - y0 - 0.048) / 6
        p.boite(x0 + 0.055, y, 0.092, x1 - 0.055, y + 0.008, 0.096, carrosserie)
    p.boite(x0 + 0.012, yb, 0.09, x1 - 0.012, y1, zc, carrosserie, biseau=0.012)
    for xa in (x0, x1 - 0.012):
        p.boite(xa, yb, 0.03, xa + 0.012, y1, zc, habillage, biseau=0.004)
    # chauffe-tasses : grille et galerie tubulaire
    p.boite(x0 + 0.03, yb + 0.02, zc - 0.002, x1 - 0.03, y1 - 0.03, zc + 0.003, "metal_noir")
    gal = [(x0 + 0.03, yb + 0.02), (x1 - 0.03, yb + 0.02), (x1 - 0.03, y1 - 0.03), (x0 + 0.03, y1 - 0.03)]
    p.tube([(x, y, zr - 0.006) for x, y in _boucle(gal)], 0.006, "chrome", n=8, ferme=True)
    for x, y in gal:
        p.cylindre(x, y, zc, zr - 0.006, 0.005, "chrome", n=6)
    # groupes : col, cloche, porte-filtre, poignée, clavier de dosage
    xg = [(i - (g - 1) / 2) * 0.24 for i in range(g)]
    yg = yb - 0.075
    for i, x in enumerate(xg):
        p.boite(x - 0.035, yb - 0.05, 0.31, x + 0.035, yb + 0.002, 0.37, "chrome", biseau=0.01)
        p.cylindre(x, yg, 0.285, 0.37, 0.047, "chrome", n=16, biseau=0.006, segments=1)
        p.cylindre(x, yg, 0.245, 0.285, 0.040, "chrome", n=16, r_haut=0.043)
        p.cylindre(x, yg, 0.222, 0.245, 0.013, "chrome", n=8, r_haut=0.02)
        # poignée du porte-filtre, légèrement tournée vers l'extérieur comme une fois verrouillée
        dx = 0.035 if x >= 0 else -0.035
        p.cylindre_axe((x, yg - 0.035, 0.263), (x + 0.2 * dx, yg - 0.065, 0.259), 0.016, "chrome", n=10)
        p.cylindre_axe((x + 0.2 * dx, yg - 0.065, 0.259), (x + dx, y0 + 0.02, 0.236), 0.013, "plastique_noir", n=10, r1=0.017)
        p.boite(x - 0.05, yb - 0.006, 0.385, x + 0.05, yb + 0.001, 0.41, "plastique_noir", biseau=0.002, segments=1)
        for k in range(4):
            bx = x - 0.036 + 0.024 * k
            p.boite(bx - 0.007, yb - 0.008, 0.392, bx + 0.007, yb - 0.006, 0.403, "emissif_blanc")
        if tasses and i == 0:
            _tasse(p, x, yg, 0.096, soucoupe=True)
    # manomètres (chaudière, pompe)
    zm = min(zc - 0.05, 0.445)
    xm = {1: [0.0], 2: [-0.04, 0.04], 3: [-0.12, 0.12]}[g]
    for x in xm:
        p.cylindre_axe((x, yb + 0.001, zm), (x, yb - 0.016, zm), 0.028, "chrome", n=16)
        p.cylindre_axe((x, yb - 0.016, zm), (x, yb - 0.018, zm), 0.023, "ceramique_blanche", n=16)
        p.boite(x - 0.0015, yb - 0.021, zm, x + 0.0015, yb - 0.018, zm + 0.019, "plastique_rouge",
                transfo=rot_y(40, (x, yb, zm)))
    # lances vapeur sur rotule et robinets, bec d'eau chaude
    for xw in (x0 + 0.075, x1 - 0.075):
        _tube_yz(p, [(yb + 0.005, 0.37), (yb - 0.03, 0.37), (yb - 0.05, 0.35), (yb - 0.064, 0.20), (yb - 0.066, 0.16)],
                 xw, 0.0055, "chrome", n=8)
        p.sphere(xw, yb - 0.03, 0.37, 0.012, "chrome", segments=10, anneaux=6)
        p.cylindre_axe((xw, yb + 0.001, min(0.44, zc - 0.05)), (xw, yb - 0.028, min(0.44, zc - 0.05)), 0.016, "plastique_noir", n=12)
    xe = 0.0 if g == 2 else x0 + 0.15
    _tube_yz(p, [(yb + 0.005, 0.34), (yb - 0.04, 0.34), (yb - 0.046, 0.30)], xe, 0.006, "chrome", n=8)
    if tasses:  # tasses sur le chauffe-tasses
        nt = max(2, min(5, int((L - 0.16) / 0.115)))
        for k in range(nt):
            x = x0 + 0.08 + (L - 0.16) * (k + 0.5) / nt
            _tasse(p, x, (yb + y1) / 2 - 0.03, zc + 0.003)
    return p.objet()


# ------------------------------------------------------------------ distributeur automatique
def creer_distributeur_boissons(largeur=0.90, profondeur=0.85, hauteur=1.83, modele="vitre", caisse="metal_noir",
                                accent="aluminium"):
    """Distributeur automatique de boissons. modele « vitre » : vitrine éclairée à 5 plateaux (canettes et
    bouteilles), colonne de paiement à droite, trappe de distribution ; modele « canettes » : façade lumineuse
    et boutons de sélection."""
    L, P, H = largeur, profondeur, hauteur
    x0, x1, y0, y1 = -L / 2, L / 2, -P / 2, P / 2
    yb = y0 + 0.02          # nu de la caisse ; trappe, boutons et lecteurs dépassent devant
    zp = 0.06
    col = min(0.25, 0.30 * L)
    xc = x1 - col
    rng = random.Random(11)
    p = Piece("Distributeur de boissons", ANGLE_LISSE)
    for x in (x0 + 0.06, x1 - 0.06):
        for y in (y0 + 0.08, y1 - 0.06):
            p.cylindre(x, y, 0.0, zp, 0.025, "metal_noir", n=8)
            p.cylindre(x, y, 0.0, 0.008, 0.035, "caoutchouc_noir", n=8)

    if modele == "vitre":
        zv0, zv1 = 0.46, H - 0.20
        yi = y0 + 0.42
        p.boite(x0, yi, zp, x1, y1, H, caisse, biseau=0.006)
        p.boite(x0, yb, zp, x0 + 0.04, yi, H, caisse, biseau=0.004)
        p.boite(xc, yb, zp, x1, yi, H, caisse, biseau=0.004)
        p.boite(x0 + 0.04, yb, zp, xc, yi, zv0, caisse)
        p.boite(x0 + 0.04, yb, zv1, xc, yi, H, caisse)
        p.boite(x0 + 0.04, yi - 0.004, zv0, xc, yi, zv1, "metal_peint_blanc")
        for xa in (x0 + 0.04, xc - 0.01):
            p.boite(xa, yb + 0.03, zv0, xa + 0.01, yb + 0.045, zv1, "emissif_blanc")
        p.boite(x0 + 0.04, yb + 0.012, zv0, xc, yb + 0.018, zv1, "verre")
        for bx0, bz0, bx1, bz1 in [(x0 + 0.015, zv0 - 0.025, x0 + 0.04, zv1 + 0.025), (xc, zv0 - 0.025, xc + 0.025, zv1 + 0.025),
                                   (x0 + 0.04, zv0 - 0.025, xc, zv0), (x0 + 0.04, zv1, xc, zv1 + 0.025)]:
            p.boite(bx0, yb - 0.01, bz0, bx1, yb + 0.012, bz1, accent, biseau=0.003, segments=1)
        # plateaux, réglettes de prix, produits
        npl = 5
        esp = (zv1 - zv0 - 0.02) / npl
        nf = max(1, int((xc - x0 - 0.06) / 0.10))
        couleurs = ["plastique_rouge", "peinture_bleue", "aluminium", "peinture_jaune", "peinture_verte", "polyester_orange"]
        for k in range(npl):
            z = zv0 + 0.02 + k * esp
            p.boite(x0 + 0.04, yb + 0.03, z - 0.008, xc, yi, z, "metal_peint_gris")
            p.boite(x0 + 0.045, yb + 0.024, z - 0.03, xc - 0.005, yb + 0.031, z, "plastique_noir")
            canettes = k >= 2
            for j in range(nf):
                x = x0 + 0.04 + (xc - x0 - 0.04) * (j + 0.5) / nf
                p.boite(x - 0.02, yb + 0.022, z - 0.024, x + 0.02, yb + 0.024, z - 0.008, "stratifie_blanc")
                if canettes:
                    c = couleurs[(j + k) % len(couleurs)]
                    p.cylindre(x, yb + 0.08, z, z + 0.115, 0.033, c, n=10, r_haut=0.030)
                else:
                    v, b, e = rng.choice([("verre", "peinture_bleue", "tissu_bleu_clair"),
                                          ("polyester_orange", "plastique_blanc", "stratifie_blanc"),
                                          ("verre_fume", "plastique_rouge", "plastique_rouge"),
                                          ("verre", "peinture_verte", "vegetal_vert")])
                    _bouteille(p, x, yb + 0.08, z, "soda", v, b, e)
        # colonne de paiement : écran, clavier, lecteur sans contact, monnayeur, lecteur de billets, rendu monnaie
        cx = (xc + x1) / 2
        p.boite(xc + 0.03, yb - 0.008, 1.37, x1 - 0.03, yb, 1.46, "plastique_noir", biseau=0.003, segments=1)
        p.boite(xc + 0.04, yb - 0.009, 1.38, x1 - 0.04, yb - 0.008, 1.45, "ecran_bleu")
        for r in range(4):
            for c in range(3):
                bx = cx - 0.05 + 0.05 * c
                bz = 1.13 + 0.045 * (3 - r)
                p.boite(bx - 0.017, yb - 0.008, bz, bx + 0.017, yb, bz + 0.028, "aluminium")
        p.boite(cx - 0.06, yb - 0.018, 0.92, cx + 0.06, yb, 1.06, "plastique_noir", biseau=0.006)
        p.boite(cx - 0.045, yb - 0.019, 0.99, cx + 0.045, yb - 0.017, 1.045, "ecran_bleu")
        p.boite(cx - 0.035, yb - 0.01, 0.83, cx + 0.035, yb, 0.88, "chrome", biseau=0.004, segments=1)
        p.boite(cx - 0.003, yb - 0.011, 0.84, cx + 0.003, yb - 0.009, 0.87, "metal_noir")
        p.boite(cx - 0.07, yb - 0.012, 0.73, cx + 0.07, yb, 0.79, "plastique_noir", biseau=0.004, segments=1)
        p.boite(cx - 0.05, yb - 0.013, 0.755, cx + 0.05, yb - 0.011, 0.765, "emissif_blanc")
        p.boite(cx - 0.06, yb - 0.016, 0.52, cx + 0.06, yb, 0.60, "plastique_noir", biseau=0.008)
        # trappe de distribution, fronton lumineux
        p.boite(x0 + 0.10, yb - 0.014, 0.15, xc - 0.06, yb, 0.38, "plastique_noir", biseau=0.008)
        p.boite(x0 + 0.14, yb - 0.016, 0.30, xc - 0.10, yb - 0.012, 0.35, "plastique_gris")
        p.boite(x0 + 0.06, yb - 0.006, zv1 + 0.05, xc - 0.02, yb, H - 0.04, "ecran_bleu")
    else:
        p.boite(x0, yb, zp, x1, y1, H, caisse, biseau=0.008)
        p.boite(x0 + 0.03, yb - 0.012, 0.48, xc - 0.02, yb, H - 0.05, accent, biseau=0.004, segments=1)
        p.boite(x0 + 0.045, yb - 0.014, 0.495, xc - 0.035, yb - 0.012, H - 0.065, "ecran_bleu")
        nbt = 8
        for k in range(nbt):
            z = 1.02 + k * (H - 0.30 - 1.02) / (nbt - 1)
            p.boite(xc + 0.03, yb - 0.006, z, x1 - 0.09, yb, z + 0.05, "emissif_blanc")
            p.boite(x1 - 0.08, yb - 0.014, z + 0.005, x1 - 0.03, yb, z + 0.045, "plastique_gris", biseau=0.004, segments=1)
        cx = (xc + x1) / 2
        p.boite(xc + 0.03, yb - 0.008, 0.88, x1 - 0.03, yb, 0.95, "plastique_noir")
        p.boite(xc + 0.04, yb - 0.009, 0.89, x1 - 0.04, yb - 0.008, 0.94, "ecran_bleu")
        p.boite(cx - 0.035, yb - 0.01, 0.78, cx + 0.035, yb, 0.83, "chrome", biseau=0.004, segments=1)
        p.boite(cx - 0.06, yb - 0.016, 0.55, cx + 0.06, yb, 0.63, "plastique_noir", biseau=0.008)
        p.boite(x0 + 0.15, yb - 0.016, 0.16, xc - 0.10, yb, 0.36, "plastique_noir", biseau=0.01)
        p.boite(x0 + 0.18, yb - 0.018, 0.28, xc - 0.13, yb - 0.014, 0.33, "plastique_gris")
    return p.objet()


# ------------------------------------------------------------------ catalogue
CATALOGUE = {
    "comptoir_bar": creer_comptoir_bar,
    "comptoir_courbe": creer_comptoir_courbe,
    "arriere_bar": creer_arriere_bar,
    "vitrine_refrigeree": creer_vitrine_refrigeree,
    "buffet_self": creer_buffet_self,
    "caisse": creer_caisse,
    "comptoir_reception": creer_comptoir_reception,
    "machine_cafe": creer_machine_cafe,
    "distributeur_boissons": creer_distributeur_boissons,
}

VARIANTES = [
    ("comptoir_bar", {}),
    ("comptoir_bar", {"largeur": 1.2, "style": "panneaux", "facade": "bois_fonce", "plateau": "marbre_blanc"}),
    ("comptoir_bar", {"largeur": 0.6}),
    ("comptoir_courbe", {}),
    ("comptoir_courbe", {"largeur": 4.0, "profondeur": 2.2, "style": "panneaux", "facade": "bois_clair"}),
    ("arriere_bar", {}),
    ("arriere_bar", {"largeur": 1.4, "hauteur": 0.90, "refrigere": True}),
    ("vitrine_refrigeree", {}),
    ("vitrine_refrigeree", {"largeur": 0.90, "vitre": "droite", "facade": "stratifie_blanc"}),
    ("buffet_self", {}),
    ("buffet_self", {"largeur": 2.4, "double_face": True}),
    ("caisse", {}),
    ("caisse", {"glissiere": True, "largeur": 1.2}),
    ("comptoir_reception", {}),
    ("comptoir_reception", {"forme": "arc", "largeur": 4.2, "profondeur": 1.6}),
    ("machine_cafe", {}),
    ("machine_cafe", {"groupes": 3, "habillage": "inox_brosse"}),
    ("distributeur_boissons", {}),
    ("distributeur_boissons", {"modele": "canettes"}),
]
