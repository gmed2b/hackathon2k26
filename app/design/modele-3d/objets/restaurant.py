"""Mobilier de restauration du Mega Serena : restaurant à la carte, self-service, cafétéria et bar.

Objets (une fonction creer_<nom>(**params) par objet, dimensions en mètres) :
- chaise_restaurant : chaise en hêtre teinté, ceinture et entretoises, assise et dossier garnis de tissu ;
- chaise_bistrot : chaise de terrasse en tube métallique cintré, assise et dossier à lattes ;
- fauteuil_restaurant : fauteuil bridge garni (caisse, accoudoirs et dossier enveloppants) sur pieds fuselés ;
- table_restaurant_carree : plateau carré de 0,70 à 0,90 m sur pied central en croix ou quatre pieds ;
- table_restaurant_ronde : plateau de Ø 0,60 à 1,40 m sur pied central (disque lesté ou croix) ;
- table_rectangulaire : largeur et profondeur libres (0,6 à 12 m), pieds en T répétés ou pieds et ceinture ;
- table_haute : mange-debout de bar, pied colonne sur disque lesté, repose-pieds en option ;
- tabouret_bar : assise ronde garnie, vérin chromé, repose-pieds annulaire, dossier bas en option ;
- banquette_box : banquettes de box dos à dos (ou adossée à une cloison), une place de 0,60 m par module ;
- ensemble_table_2 / ensemble_table_4 / ensemble_table_6 : table et chaises disposées autour, prêtes à poser
  dans l'empreinte dessinée sur le plan (ronde=True ou False, chaise="restaurant", "bistrot" ou "fauteuil").

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face avant (où l'on s'assoit) vers -Y,
mètres. Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le constructeur passe des
paramètres, il ne met jamais à l'échelle. Les objets longs répètent des modules au lieu de s'étirer.

Cotes de référence : assise 0,45 à 0,47 m (coussin compris), profondeur d'assise 0,42 à 0,48 m, dossier incliné
de 10°, accoudoirs à 0,64 m, dessus de table à 0,75 m (plateau de 30 mm, dessous à 0,72 m), mange-debout à 1,10 m,
assise de tabouret de bar à 0,76 m (comptoir à 1,10 m), repose-pieds à 0,30 m, nappe tombant de 0,26 m,
banquette : assise 0,45 m, dossier 1,15 m, 0,60 m par convive. Une chaise se range de 0,10 m sous le plateau.
Budget : chaises, fauteuils et tabourets au plus 1 500 triangles ; tables et banquettes au plus 4 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Vector
from construction import Piece, rot_z, translation

ANGLE_LISSE = 50.0   # les congés à 45° restent lissés, les angles droits restent vifs
Z_TABLE = 0.75       # dessus d'une table de restaurant
EP_PLATEAU = 0.03    # épaisseur des plateaux


# ------------------------------------------------------------------ géométrie 2D
def _v(p):
    return Vector((p[0], p[1]))


def _aire(poly):
    n = len(poly)
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))


def _ccw(poly):
    """Polygone remis dans le sens trigonométrique."""
    return list(poly) if _aire(poly) > 0 else list(reversed(poly))


def _sans_doublons(pts, ferme=True):
    res = []
    for q in pts:
        if not res or (_v(q) - _v(res[-1])).length > 1e-5:
            res.append(q)
    if ferme and len(res) > 2 and (_v(res[0]) - _v(res[-1])).length <= 1e-5:
        res.pop()
    return res


def _arrondir(poly, rayons, seg=2, ferme=True):
    """Remplace chaque sommet par un congé en arc de cercle ; rayons = un nombre ou une liste par sommet."""
    n = len(poly)
    if not isinstance(rayons, (list, tuple)):
        rayons = [rayons] * n
    res = []
    for i in range(n):
        P = _v(poly[i])
        r = rayons[i]
        if r <= 0 or (not ferme and i in (0, n - 1)):
            res.append((P.x, P.y))
            continue
        A, B = _v(poly[i - 1]), _v(poly[(i + 1) % n])
        d1, d2 = A - P, B - P
        l1, l2 = d1.length, d2.length
        d1.normalize(); d2.normalize()
        phi = math.acos(max(-1.0, min(1.0, d1.dot(d2))))
        if phi < 1e-3 or phi > math.pi - 1e-3:
            res.append((P.x, P.y))
            continue
        t = r / math.tan(phi / 2)
        if t > 0.48 * min(l1, l2):  # deux congés voisins ne se chevauchent jamais
            t = 0.48 * min(l1, l2)
            r = t * math.tan(phi / 2)
        C = P + (d1 + d2).normalized() * (r / math.sin(phi / 2))
        T1, T2 = P + d1 * t, P + d2 * t
        a1 = math.atan2(T1.y - C.y, T1.x - C.x)
        a2 = math.atan2(T2.y - C.y, T2.x - C.x)
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for k in range(seg + 1):
            a = a1 + da * k / seg
            res.append((C.x + r * math.cos(a), C.y + r * math.sin(a)))
    return _sans_doublons(res, ferme)


def _rect_arrondi(lx, ly, r, seg=2, cx=0.0, cy=0.0):
    """Rectangle lx x ly centré en (cx, cy), coins arrondis de rayon r, sens trigonométrique."""
    r = max(0.0, min(r, 0.5 * min(lx, ly) - 1e-4))
    if r < 1e-4:
        return [(cx - lx / 2, cy - ly / 2), (cx + lx / 2, cy - ly / 2), (cx + lx / 2, cy + ly / 2), (cx - lx / 2, cy + ly / 2)]
    pts = []
    for ux, uy, a0 in ((lx / 2 - r, -ly / 2 + r, -90), (lx / 2 - r, ly / 2 - r, 0),
                       (-lx / 2 + r, ly / 2 - r, 90), (-lx / 2 + r, -ly / 2 + r, 180)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90.0 * k / seg)
            pts.append((cx + ux + r * math.cos(a), cy + uy + r * math.sin(a)))
    return pts


def _cercle(r, n=32, cx=0.0, cy=0.0):
    return [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def _decaler(poly, d):
    """Polygone (sens trigonométrique) rétréci de d vers l'intérieur (d < 0 : agrandi), le long des bissectrices ;
    d peut être une liste (un retrait par sommet)."""
    if not isinstance(d, (list, tuple)):
        if abs(d) < 1e-9:
            return list(poly)
        d = [d] * len(poly)
    n = len(poly)
    res = []
    for i in range(n):
        A, P, B = _v(poly[i - 1]), _v(poly[i]), _v(poly[(i + 1) % n])
        t1, t2 = (P - A).normalized(), (B - P).normalized()
        n1, n2 = Vector((-t1.y, t1.x)), Vector((-t2.y, t2.x))
        m = n1 + n2
        m = m.normalized() if m.length > 1e-6 else n1
        Q = P + m * (d[i] / max(0.35, m.dot(n1)))
        res.append((Q.x, Q.y))
    return res


def _abscisses(ligne):
    s = [0.0]
    for a, b in zip(ligne, ligne[1:]):
        s.append(s[-1] + (_v(b) - _v(a)).length)
    return s


def _sur_chemin(ligne, s_cum, s):
    """Point et tangente unitaire de la ligne (2D) à l'abscisse curviligne s ; tangente moyenne aux sommets."""
    n = len(ligne)
    s = max(0.0, min(s_cum[-1], s))
    for i in range(n - 1):
        if s <= s_cum[i + 1] + 1e-9 or i == n - 2:
            a, b = _v(ligne[i]), _v(ligne[i + 1])
            l = s_cum[i + 1] - s_cum[i]
            f = 0.0 if l < 1e-9 else (s - s_cum[i]) / l
            T = (b - a).normalized()
            if f > 1 - 1e-6 and i + 2 < n:
                T = (T + (_v(ligne[i + 2]) - b).normalized()).normalized()
            elif f < 1e-6 and i > 0:
                T = (T + (a - _v(ligne[i - 1])).normalized()).normalized()
            return a.lerp(b, f), T


def _etapes(a0, a1, r0, r1, seg=2):
    """Abscisses et retraits d'un volume extrudé de a0 à a1 dont les deux bords sont arrondis (rayons r0 et r1)."""
    L = a1 - a0
    r0, r1 = max(0.0, min(r0, 0.45 * L)), max(0.0, min(r1, 0.45 * L))
    th = [0.5 * math.pi * k / seg for k in range(seg + 1)]
    res = [(a0 + r0 * (1 - math.cos(t)), r0 * (1 - math.sin(t))) for t in th] if r0 > 1e-4 else [(a0, 0.0)]
    res += [(a1 - r1 * (1 - math.cos(t)), r1 * (1 - math.sin(t))) for t in reversed(th)] if r1 > 1e-4 else [(a1, 0.0)]
    return res


def _lisse(u):
    """Transition douce de 0 à 1 (smoothstep)."""
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


# ------------------------------------------------------------------ volumes
def _galette(p, poly, z0, z1, mat, r_bas=0.0, r_haut=0.0, seg=2, plat=False, transfo=None):
    """Polygone horizontal extrudé de z0 à z1, arêtes du bas et du haut arrondies (plateaux, coussins, caisses).
    plat : ajoute un anneau coplanaire au dessus et au dessous pour que les grandes faces restent bien planes à
    l'ombrage. Les congés du polygone doivent être au moins aussi grands que les arrondis des arêtes."""
    prof = _ccw(poly)
    etapes = _etapes(z0, z1, r_bas, r_haut, seg)
    if plat and r_haut > 1e-4:
        etapes.append((z1, etapes[-1][1] + 0.012))
    if plat and r_bas > 1e-4:
        etapes.insert(0, (z0, etapes[0][1] + 0.012))
    sections = [[(x, y, z) for x, y in _decaler(prof, d)] for z, d in etapes]
    p.loft(sections, mat, transfo=transfo)


def _coussin(p, profil, x0, x1, mat, rayon=0.02, seg=2, galbe=None, n_milieu=0, plat=False, transfo=None):
    """Profil fermé (y, z) extrudé selon X de x0 à x1, bouts arrondis (coussins, traverses, joues).
    galbe(u) -> décalage en y, u allant de -1 à 1 sur la largeur (dossier cintré en plan).
    plat : anneau coplanaire sur les deux faces d'extrémité pour qu'elles restent planes à l'ombrage (joues)."""
    prof = _ccw(profil)
    etapes = _etapes(x0, x1, rayon, rayon, seg)
    if plat and rayon > 1e-4:
        etapes = [(x0, etapes[0][1] + 0.012)] + etapes + [(x1, etapes[-1][1] + 0.012)]
    if n_milieu:
        g, d = etapes[:len(etapes) // 2], etapes[len(etapes) // 2:]
        xa, xb = g[-1][0], d[0][0]
        etapes = g + [(xa + (xb - xa) * k / (n_milieu + 1), 0.0) for k in range(1, n_milieu + 1)] + d
    sections = []
    for x, d in etapes:
        dy = galbe(2 * (x - x0) / (x1 - x0) - 1) if galbe else 0.0
        sections.append([(x, y + dy, z) for y, z in _decaler(prof, d)])
    p.loft(sections, mat, transfo=transfo)


def _barre(p, sections, mat, r=0.004, seg=2):
    """Montant à sections horizontales rectangulaires arrondies [(x, y, z, lx, ly), ...] de bas en haut
    (pieds fuselés, pieds arrière cintrés qui deviennent montants de dossier)."""
    secs = [[(x + u, y + v, z) for u, v in _rect_arrondi(lx, ly, r, seg)] for x, y, z, lx, ly in sections]
    p.loft(secs, mat)


def _fuseau(p, sections, mat, n=12, bouts=True):
    """Montant à sections horizontales circulaires [(x, y, z, r), ...] de bas en haut (pieds ronds, fûts).
    bouts=False : sans fonds, quand les deux extrémités sont noyées dans d'autres pièces."""
    secs = [[(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
            for x, y, z, r in sections]
    p.loft(secs, mat, capuchons=bouts)


def _poutre(p, a, b, lx, lz, mat, r=0.003, seg=1, lx1=None, lz1=None, lisse=True):
    """Barre droite de a à b, section rectangulaire arrondie lx (horizontale) x lz (verticale), éventuellement
    effilée jusqu'à lx1 x lz1 (traverses, entretoises, lattes, bras de piètement)."""
    a, b = Vector(a), Vector(b)
    t = (b - a).normalized()
    u = t.cross(Vector((0, 0, 1)))
    u = u.normalized() if u.length > 1e-6 else Vector((1, 0, 0))
    v = u.cross(t).normalized()
    secs = [[tuple(c + x * u + y * v) for x, y in _rect_arrondi(sx, sz, r, seg)]
            for c, sx, sz in ((a, lx, lz), (b, lx1 or lx, lz1 or lz))]
    p.loft(secs, mat, lisse=lisse)


def _arrondir3d(pts, r, seg=3):
    """Polyligne 3D dont les sommets intérieurs sont remplacés par des arcs de rayon r (tubes cintrés)."""
    P = [Vector(q) for q in pts]
    res = [P[0]]
    for i in range(1, len(P) - 1):
        A, B, C = P[i - 1], P[i], P[i + 1]
        d1, d2 = A - B, C - B
        l1, l2 = d1.length, d2.length
        d1.normalize(); d2.normalize()
        phi = d1.angle(d2)
        if phi < 1e-3 or phi > math.pi - 1e-3:
            res.append(B)
            continue
        t = r / math.tan(phi / 2)
        rr = r
        if t > 0.48 * min(l1, l2):
            t = 0.48 * min(l1, l2)
            rr = t * math.tan(phi / 2)
        Cc = B + (d1 + d2).normalized() * (rr / math.sin(phi / 2))
        v1, v2 = B + d1 * t - Cc, B + d2 * t - Cc
        ang = v1.angle(v2)
        for k in range(seg + 1):
            f = k / seg
            res.append(Cc + (math.sin((1 - f) * ang) * v1 + math.sin(f * ang) * v2) / math.sin(ang))
    res.append(P[-1])
    return [tuple(q) for q in res]


def _tube(p, points, r, mat, n=8, ferme=False):
    """Tube de rayon r le long d'une polyligne 3D, repère transporté parallèlement (pas de vrille dans les
    cintrages). ferme : boucle fermée (repose-pieds annulaire, cadre)."""
    P = [Vector(q) for q in points]
    m = len(P)
    T = []
    for i in range(m):
        if ferme:
            t = (P[i] - P[i - 1]).normalized() + (P[(i + 1) % m] - P[i]).normalized()
        elif i == 0:
            t = P[1] - P[0]
        elif i == m - 1:
            t = P[-1] - P[-2]
        else:
            t = (P[i] - P[i - 1]).normalized() + (P[i + 1] - P[i]).normalized()
        T.append(t.normalized())
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    u = T[0].cross(ref).normalized()
    anneaux = []
    for i in range(m):
        if i > 0:
            u = T[i - 1].rotation_difference(T[i]) @ u
            u = (u - T[i] * u.dot(T[i])).normalized()
        w = T[i].cross(u)
        anneaux.append([tuple(P[i] + r * (math.cos(2 * math.pi * k / n) * u + math.sin(2 * math.pi * k / n) * w))
                        for k in range(n)])
    if ferme:
        anneaux.append(anneaux[0])  # les sommets en double sont soudés à la création du maillage
    p.loft(anneaux, mat, ferme=True, capuchons=not ferme)


def _bande(p, chemin, t, z_bas, z_haut, mat, r_bout=0.02, pas=0.06, decalage=None, seg_haut=6):
    """Bande épaisse qui suit un chemin en plan [(x, y), ...] : accoudoirs et dossier enveloppants d'un fauteuil,
    dossier de tabouret. Section rectangulaire d'épaisseur t au dessus en demi-cercle ; z_haut(x, y) donne la
    hauteur le long du chemin ; bouts arrondis de rayon r_bout ; decalage(x, y, z) -> dy (inclinaison)."""
    s_cum = _abscisses(chemin)
    S = s_cum[-1]
    rb = max(0.0, min(r_bout, 0.25 * S, 0.45 * t))
    th = [0.25 * math.pi * k for k in range(3)]
    if rb > 1e-4:
        debut = [(rb * (1 - math.cos(a)), rb * (1 - math.sin(a))) for a in th]
        fin = [(S - rb * (1 - math.cos(a)), rb * (1 - math.sin(a))) for a in reversed(th)]
    else:
        debut, fin = [(0.0, 0.0)], [(S, 0.0)]
    a0, a1 = debut[-1][0], fin[0][0]
    m = max(1, math.ceil((a1 - a0) / pas))
    milieu = sorted([s for s in s_cum if a0 + 0.004 < s < a1 - 0.004] + [a0 + (a1 - a0) * i / m for i in range(1, m)])
    propres = []
    for s in milieu:
        if not propres or s - propres[-1] > 0.006:
            propres.append(s)
    sections = []
    for s, d in debut + [(s, 0.0) for s in propres] + fin:
        P, T = _sur_chemin(chemin, s_cum, s)
        N = Vector((-T.y, T.x))
        zt = z_haut(P.x, P.y) if callable(z_haut) else z_haut
        rx = t / 2 - d
        zc = zt - t / 2
        zb = z_bas + d
        loc = [(rx, zb)] + [(rx * math.cos(math.pi * k / seg_haut), zc + rx * math.sin(math.pi * k / seg_haut))
                            for k in range(seg_haut + 1)] + [(-rx, zb)]
        sec = []
        for n_, z in loc:
            x, y = P.x + n_ * N.x, P.y + n_ * N.y
            if decalage:
                y += decalage(P.x, P.y, z)
            sec.append((x, y, z))
        sections.append(sec)
    p.loft(sections, mat)


# ------------------------------------------------------------------ chaise de restaurant (bois + tissu)
def _chaise_restaurant(largeur=0.46, profondeur=0.54, hauteur=0.86, hauteur_assise=0.47,
                       tissu="tissu_bleu_marine", bois="bois_moyen", dossier_garni=True):
    W, D, H, Za = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Chaise de restaurant", angle_lisse=ANGLE_LISSE)
    e, e_sol, e_haut = 0.036, 0.028, 0.030   # sections des pieds : sous la ceinture, au sol, en haut du dossier
    ep = 0.055                               # épaisseur du coussin d'assise
    zc = Za - ep                             # dessus de la ceinture
    k = math.tan(math.radians(10.0))         # inclinaison du dossier
    recul_bas = 0.03                         # les pieds arrière s'évasent vers l'arrière
    xr = W / 2 - e / 2 - 0.004               # axe des pieds au niveau de la ceinture
    x_sol = xr + 0.004                       # pieds légèrement évasés au sol
    xr_haut = xr - 0.012                     # le dossier se resserre vers le haut
    yr = D / 2 - max((H - zc) * k + e_haut / 2, recul_bas + e_sol / 2) - 0.001   # pieds arrière à la ceinture
    yf = -D / 2 + 0.018 + e / 2              # pieds avant

    def y_dos(z):
        return yr + (z - zc) * k

    def x_dos(z):
        return xr + (xr_haut - xr) * (z - zc) / (H - zc)

    def e_dos(z):
        return e + (e_haut - e) * (z - zc) / (H - zc)

    # pieds avant fuselés ; pieds arrière cintrés qui deviennent les montants du dossier
    for s in (-1, 1):
        _barre(p, [(s * x_sol, yf - 0.008, 0.0, e_sol, e_sol), (s * xr, yf, zc, e, e)], bois, r=0.005)
        _barre(p, [(s * x_sol, yr + recul_bas, 0.0, e_sol, e_sol), (s * xr, yr, zc, e, e),
                   (s * xr_haut, y_dos(H), H, e_haut, e_haut)], bois, r=0.005)

    # ceinture (70 x 22 mm), en retrait de 3 mm des faces des pieds
    hc, ec = 0.07, 0.022
    xi = xr - e / 2
    p.boite(-xi - 0.003, yf - e / 2 + 0.003, zc - hc, xi + 0.003, yf - e / 2 + 0.003 + ec, zc, bois, biseau=0.003, segments=1)
    p.boite(-xi - 0.003, yr + e / 2 - 0.003 - ec, zc - hc, xi + 0.003, yr + e / 2 - 0.003, zc, bois, biseau=0.003, segments=1)
    for s in (-1, 1):
        xa, xb = s * (xr + e / 2 - 0.003 - ec), s * (xr + e / 2 - 0.003)
        p.boite(min(xa, xb), yf, zc - hc, max(xa, xb), yr, zc, bois, biseau=0.003, segments=1)

    # entretoises latérales
    zt = 0.15
    f = zt / zc
    for s in (-1, 1):
        x = s * (x_sol + (xr - x_sol) * f)
        _poutre(p, (x, yf - 0.008 * (1 - f), zt), (x, yr + recul_bas * (1 - f), zt), 0.016, 0.022, bois, r=0.004)

    # coussin d'assise : nez arrondi, dessus bombé, posé sur la ceinture devant les montants
    y0, y1 = -D / 2 + 0.004, yr - e / 2 - 0.002
    prof = _arrondir([(y0, zc + 0.006), (y1, zc), (y1, Za - 0.01), ((y0 + y1) / 2 + 0.03, Za + 0.004), (y0, Za - 0.006)],
                     [0.012, 0.012, 0.025, 0.4, 0.03], seg=2)
    _coussin(p, prof, -W / 2 + 0.006, W / 2 - 0.006, tissu, rayon=0.012)

    def pt(z, dy):
        return (y_dos(z) + dy, z)

    def cintre(u):
        return 0.012 * (1 - u * u)

    # dossier : traverse haute cintrée et galette garnie (ou barrettes de bois)
    z0, z1 = (H - 0.07, H - 0.008) if dossier_garni else (H - 0.11, H - 0.008)
    xt = x_dos(z1) - e_dos(z1) / 2 + 0.003
    _coussin(p, _arrondir([pt(z0, -0.012), pt(z0, 0.008), pt(z1, 0.008), pt(z1, -0.012)], 0.005, seg=1),
             -xt, xt, bois, rayon=0.0, galbe=lambda u: 0.007 * (1 - u * u), n_milieu=4)
    if dossier_garni:
        za, zb = zc + 0.14, H - 0.085
        xi_dos = min(x_dos(z) - e_dos(z) / 2 for z in (za, zb)) - 0.002
        prof = _arrondir([pt(za, -0.026), pt(za, 0.008), pt(zb, 0.008), pt(zb, -0.024), pt(za + 0.4 * (zb - za), -0.036)],
                         [0.012, 0.008, 0.008, 0.014, 0.3], seg=2)
        _coussin(p, prof, -xi_dos, xi_dos, tissu, rayon=0.01, galbe=cintre, n_milieu=3)
    else:
        za, zb = zc + 0.17, zc + 0.23
        xb = x_dos(zb) - e_dos(zb) / 2 + 0.003
        _coussin(p, _arrondir([pt(za, -0.012), pt(za, 0.008), pt(zb, 0.008), pt(zb, -0.012)], 0.004, seg=1),
                 -xb, xb, bois, rayon=0.0, galbe=lambda u: 0.007 * (1 - u * u), n_milieu=4)
    return p


# ------------------------------------------------------------------ chaise bistrot (tube métallique, lattes)
def _chaise_bistrot(largeur=0.44, profondeur=0.53, hauteur=0.82, hauteur_assise=0.46,
                    structure="metal_noir", lattes="metal_noir"):
    W, D, H, Za = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Chaise bistrot", angle_lisse=ANGLE_LISSE)
    rt = 0.011                    # tube Ø 22 mm
    rp, zp = 0.012, 0.012         # patins
    el = 0.012                    # épaisseur des lattes
    zr = Za - el - rt             # axe des tubes sous l'assise
    k = math.tan(math.radians(12.0))
    ev = 0.02                     # évasement latéral des pieds
    xs = W / 2 - rp - ev - 0.001  # axe des tubes au niveau de l'assise
    xt = xs - 0.018               # montants du dossier en haut
    fleche = 0.035                # cintrage du dossier en plan
    zh = H - rt                   # axe du tube haut du dossier
    y_fl = -D / 2 + rp + 0.031    # traverse avant
    y_rl = min(D / 2 - rp - 0.071, D / 2 - rt - fleche - (zh - zr) * k - 0.001)  # montants à l'assise
    y_top = y_rl + (zh - zr) * k

    def montant(z):
        f = (z - zr) / (zh - zr)
        return xs + (xt - xs) * f, y_rl + (z - zr) * k

    # pieds avant et traverse avant : un seul tube cintré
    _tube(p, _arrondir3d([(-xs - ev, y_fl - 0.03, zp), (-xs, y_fl, zr), (xs, y_fl, zr), (xs + ev, y_fl - 0.03, zp)],
                         0.04, seg=3), rt, structure)
    # pieds arrière, montants et arc du dossier : un seul tube cintré
    arc = [(x, y_top + fleche * (1 - (x / xt) ** 2), zh) for x in [-xt + 2 * xt * i / 6 for i in range(7)]]
    chemin = [(-xs - ev, y_rl + 0.07, zp), (-xs, y_rl, zr)] + arc + [(xs, y_rl, zr), (xs + ev, y_rl + 0.07, zp)]
    _tube(p, _arrondir3d(chemin, 0.05, seg=3), rt, structure)
    # longerons sous l'assise et entretoises
    for s in (-1, 1):
        _tube(p, [(s * xs, y_fl, zr), (s * xs, y_rl, zr)], rt, structure)
        z = 0.17
        f = (z - zp) / (zr - zp)
        xa, ya = s * (xs + ev * (1 - f)), y_fl - 0.03 * (1 - f)
        xb, yb = s * (xs + ev * (1 - f)), y_rl + 0.07 * (1 - f)
        _tube(p, [(xa, ya, z), (xb, yb, z)], 0.008, structure, n=6)
    # patins
    for x, y in ((-xs - ev, y_fl - 0.03), (xs + ev, y_fl - 0.03), (-xs - ev, y_rl + 0.07), (xs + ev, y_rl + 0.07)):
        p.cylindre(x, y, 0.0, zp + 0.003, rp, "plastique_noir", n=8)
    # assise : six lattes à arêtes adoucies posées sur les longerons
    ya, yb = y_fl - rt - 0.012, y_rl - rt - 0.004
    n, g = 6, 0.008
    w = (yb - ya - (n - 1) * g) / n
    zl = zr + rt + el / 2
    for i in range(n):
        yc = ya + w / 2 + i * (w + g)
        _poutre(p, (-xs - rt - 0.004, yc, zl), (xs + rt + 0.004, yc, zl), w, el, lattes, r=0.003, lisse=False)
    # dossier : deux lattes cintrées entre les montants
    h, th = 0.045, 0.008
    for zc in (zh - 0.11, zh - 0.20):
        xm, ym = montant(zc)
        secs = []
        for i in range(9):
            x = -xm + 2 * xm * i / 8
            yc = ym + fleche * (1 - (x / xm) ** 2)
            secs.append([(x, yc + dy + dz * k, zc + dz) for dy, dz in
                         ((-th / 2, -h / 2), (th / 2, -h / 2), (th / 2, h / 2), (-th / 2, h / 2))])
        p.loft(secs, lattes)
    return p


# ------------------------------------------------------------------ fauteuil bridge
def _fauteuil_restaurant(largeur=0.58, profondeur=0.58, hauteur=0.80, hauteur_assise=0.46, hauteur_accoudoirs=0.64,
                         tissu="tissu_bleu_marine", bois="bois_fonce", sabots="laiton"):
    W, D, H = largeur, profondeur, hauteur
    p = Piece("Fauteuil bridge", angle_lisse=ANGLE_LISSE)
    zp, zk = 0.20, 0.34               # dessous et dessus de la caisse
    t = 0.09                          # épaisseur des accoudoirs et du dossier
    k = math.tan(math.radians(9.0))   # inclinaison du dossier
    xa = W / 2 - t / 2 - 0.003        # axe des accoudoirs (l'enveloppe est en retrait de 3 mm sur la caisse)
    yb = D / 2 - t / 2 - (H - zk) * k - 0.003  # axe du dossier, au pied
    ya = -D / 2 + 0.05                # nez des accoudoirs
    rc = min(0.14, 0.45 * (yb - ya), 0.45 * W)
    y_tr = yb - rc - 0.10             # l'enveloppe commence à monter vers le dossier

    def poids(y):
        return _lisse((y - y_tr) / (yb - y_tr))

    # enveloppe : accoudoirs et dossier d'un seul tenant, le dossier incliné
    chemin = _arrondir([(-xa, ya), (-xa, yb), (xa, yb), (xa, ya)], [0, rc, rc, 0], seg=8, ferme=False)
    _bande(p, chemin, t, zk - 0.03, lambda x, y: hauteur_accoudoirs + (H - hauteur_accoudoirs) * poids(y), tissu,
           r_bout=0.03, pas=0.055, decalage=lambda x, y, z: poids(y) * max(0.0, z - zk) * k, seg_haut=4)
    # caisse garnie
    yc = yb + t / 2 + 0.003
    caisse = _arrondir([(-W / 2, -D / 2), (W / 2, -D / 2), (W / 2, yc), (-W / 2, yc)],
                       [0.035, 0.035, rc + t / 2 + 0.003, rc + t / 2 + 0.003], seg=4)
    _galette(p, caisse, zp, zk, tissu, r_bas=0.012, r_haut=0.015, seg=2)
    # coussin d'assise logé dans l'enveloppe
    xi, yi = xa - t / 2 - 0.003, yb - t / 2 - 0.003
    coussin = _arrondir([(-xi, -D / 2 + 0.004), (xi, -D / 2 + 0.004), (xi, yi), (-xi, yi)],
                        [0.04, 0.04, rc - t / 2, rc - t / 2], seg=3)
    _galette(p, coussin, zk, hauteur_assise, tissu, r_bas=0.012, r_haut=0.035, seg=2)
    # pieds fuselés en bois, légèrement évasés, sabots en laiton
    for sx in (-1, 1):
        for y_haut, dy in ((-D / 2 + 0.075, -0.012), (yb + t / 2 - 0.085, 0.012)):
            x_haut = sx * (W / 2 - 0.08)
            xb, yb_ = x_haut + sx * 0.012, y_haut + dy
            f = 0.03 / (zp + 0.005)
            xm, ym = xb + (x_haut - xb) * f, yb_ + (y_haut - yb_) * f
            _fuseau(p, [(xm, ym, 0.028, 0.0142), (x_haut, y_haut, zp + 0.005, 0.021)], bois, n=12)
            if sabots:
                _fuseau(p, [(xb, yb_, 0.0, 0.0138), (xm, ym, 0.032, 0.0152)], sabots, n=12)
            else:
                _fuseau(p, [(xb, yb_, 0.0, 0.0135), (xm, ym, 0.03, 0.0142)], bois, n=12)
    return p


# ------------------------------------------------------------------ tables : plateaux, nappes, piètements
def _plateau(p, poly, z_haut, mat, ep=EP_PLATEAU):
    _galette(p, poly, z_haut - ep, z_haut, mat, r_bas=0.003, r_haut=0.007, seg=2, plat=True)


def _nappe(p, poly, z_haut, mat="literie_blanche", tombee=0.26, ep=EP_PLATEAU, pli=0.18):
    """Nappe posée sur le plateau (poly = contour du plateau) : dessus tendu, retombée à plis réguliers (un tous les
    `pli` mètres) qui s'ouvrent vers l'ourlet ; l'intérieur remonte jusque sous le plateau. Déborde de 20 mm au plus."""
    ferme = _ccw(poly)
    s_cum = _abscisses(ferme + [ferme[0]])
    nplis = max(6, round(s_cum[-1] / pli))
    n = 4 * nplis
    contour = [tuple(_sur_chemin(ferme + [ferme[0]], s_cum, s_cum[-1] * i / n)[0]) for i in range(n)]
    ondes = [0.5 - 0.5 * math.cos(2 * math.pi * i / 4) for i in range(n)]
    A = 0.012  # profondeur des plis à l'ourlet
    # (altitude, retrait, force des plis)
    etapes = [(z_haut + 0.002, 0.014, 0.0), (z_haut + 0.002, 0.004, 0.0), (z_haut - 0.004, -0.005, 0.0),
              (z_haut - 0.03, -0.006, 0.15), (z_haut - 0.55 * tombee, -0.007, 0.6), (z_haut - tombee, -0.008, 1.0),
              (z_haut - tombee - 0.003, -0.006, 1.0), (z_haut - tombee, -0.004, 1.0), (z_haut - 0.03, -0.002, 0.15),
              (z_haut - ep, 0.002, 0.0)]
    p.loft([[(x, y, z) for x, y in _decaler(contour, [d - f * A * o for o in ondes])] for z, d, f in etapes], mat)


def _platine(p, cx, cy, zd, longueur, mat, angle=0.0, croix=True):
    """Platine sous le plateau : disque et croisillon de fers plats."""
    p.cylindre(cx, cy, zd - 0.012, zd, 0.075, mat, n=16)
    for a in ((angle, angle + 90.0) if croix else (angle,)):
        p.boite_c(cx, cy, zd - 0.008, longueur, 0.04, 0.016, mat, rz=a)


def _pied_croix(p, cx, cy, zd, rayon, base, fut, angle=45.0, croisillon=0.5):
    """Pied central : croix de quatre bras effilés sur patins, moyeu, fût Ø 64 mm, platine sous le plateau."""
    zb = 0.012
    for i in range(4):
        a = math.radians(angle + 90.0 * i)
        c, s = math.cos(a), math.sin(a)
        rp = rayon - 0.022
        _poutre(p, (cx, cy, zb + 0.026), (cx + c * (rp + 0.012), cy + s * (rp + 0.012), zb + 0.013), 0.055, 0.05, base,
                r=0.006, seg=2, lx1=0.036, lz1=0.024)
        p.cylindre(cx + c * rp, cy + s * rp, 0.0, zb + 0.004, 0.02, "plastique_noir", n=10)
    p.cylindre(cx, cy, zb, zb + 0.075, 0.048, base, n=12)
    _fuseau(p, [(cx, cy, zb + 0.07, 0.032), (cx, cy, zd - 0.011, 0.032)], fut, n=16)
    _platine(p, cx, cy, zd, croisillon, base, angle)


def _pied_disque(p, cx, cy, zd, rayon, base, fut, croisillon=0.45, r_fut=0.035):
    """Pied central sur disque lesté (fonte), fût et platine."""
    p.revolution([(0.0, 0.0), (rayon - 0.004, 0.0), (rayon, 0.004), (rayon, 0.010), (rayon - 0.012, 0.017),
                  (0.11, 0.034), (0.06, 0.042), (0.0, 0.042)], base, cx, cy, n=40)
    _fuseau(p, [(cx, cy, 0.035, r_fut), (cx, cy, zd - 0.011, r_fut)], fut, n=16)
    _platine(p, cx, cy, zd, croisillon, base, 45.0)


def _pied_t(p, cx, cy, zd, longueur, base, fut):
    """Pied en T pour table rectangulaire : semelle effilée selon Y sur patins, fût, traverse sous le plateau."""
    zb = 0.012
    for s in (-1, 1):
        _poutre(p, (cx, cy, zb + 0.022), (cx, cy + s * (longueur / 2 - 0.01), zb + 0.013), 0.06, 0.042, base,
                r=0.006, seg=2, lx1=0.045, lz1=0.024)
        p.cylindre(cx, cy + s * (longueur / 2 - 0.022), 0.0, zb + 0.004, 0.02, "plastique_noir", n=10)
    p.cylindre(cx, cy, zb, zb + 0.06, 0.045, base, n=12)
    _fuseau(p, [(cx, cy, zb + 0.055, 0.032), (cx, cy, zd - 0.011, 0.032)], fut, n=16)
    p.cylindre(cx, cy, zd - 0.012, zd, 0.06, base, n=16)
    p.boite_c(cx, cy, zd - 0.009, 0.05, longueur * 0.95, 0.018, base, biseau=0.003, segments=1)


def _pieds_ceinture(p, lx, ly, zd, mat, e=0.045):
    """Quatre pieds fuselés et ceinture ; une paire de pieds de plus tous les 2 m sur les grandes longueurs."""
    X, Y = lx / 2 - 0.05 - e / 2, ly / 2 - 0.05 - e / 2
    nx = max(2, math.ceil(2 * X / 2.0) + 1)
    for i in range(nx):
        x = -X + 2 * X * i / (nx - 1)
        for y in (-Y, Y):
            _barre(p, [(x, y, 0.0, 0.034, 0.034), (x, y, zd, e, e)], mat, r=0.005)
    hc, ec = 0.08, 0.02
    for s in (-1, 1):
        ya, yb = s * (Y + e / 2 - 0.005), s * (Y + e / 2 - 0.005 - ec)
        p.boite(-X, min(ya, yb), zd - hc, X, max(ya, yb), zd, mat, biseau=0.003, segments=1)
        xa, xb = s * (X + e / 2 - 0.005), s * (X + e / 2 - 0.005 - ec)
        p.boite(min(xa, xb), -Y, zd - hc, max(xa, xb), Y, zd, mat, biseau=0.003, segments=1)


def _dessus(p, poly, hauteur, plateau, nappe):
    if nappe:
        _nappe(p, poly, hauteur - 0.002, nappe if isinstance(nappe, str) else "literie_blanche")
    else:
        _plateau(p, poly, hauteur, plateau)


def _table_carree(largeur=0.80, profondeur=None, hauteur=Z_TABLE, plateau="bois_moyen", structure="metal_noir",
                  pietement="central", nappe=False):
    W, D = largeur, profondeur or largeur
    p = Piece("Table carrée", angle_lisse=ANGLE_LISSE)
    m = 0.021 if nappe else 0.0
    lx, ly = W - 2 * m, D - 2 * m
    _dessus(p, _rect_arrondi(lx, ly, 0.025, seg=3), hauteur, plateau, nappe)
    zd = hauteur - EP_PLATEAU
    c = min(lx, ly)
    if pietement == "pieds":
        _pieds_ceinture(p, lx, ly, zd, structure)
    else:
        _pied_croix(p, 0, 0, zd, min(0.42 * c, (c / 2 - 0.06) * math.sqrt(2)), structure, structure, 45.0, 0.6 * c)
    return p


def _table_ronde(largeur=0.90, profondeur=None, hauteur=Z_TABLE, plateau="bois_moyen", structure="metal_noir",
                 pied="auto", nappe=False, rayon_pied_max=None):
    d = min(largeur, profondeur or largeur)
    p = Piece("Table ronde", angle_lisse=ANGLE_LISSE)
    R = d / 2 - (0.021 if nappe else 0.0)
    _dessus(p, _cercle(R, 48 if R <= 0.46 else 64), hauteur, plateau, nappe)
    zd = hauteur - EP_PLATEAU
    if pied == "auto":
        pied = "disque" if d <= 0.8 else "croix"
    rmax = rayon_pied_max or 1.0  # (ensembles : le piètement reste hors de portée des pieds de chaise)
    if pied == "disque":
        _pied_disque(p, 0, 0, zd, max(0.11, min(0.26, 0.33 * d, rmax)), structure, structure, 0.55 * d)
    else:
        _pied_croix(p, 0, 0, zd, max(0.11, min(0.48, 0.33 * d, rmax)), structure, structure, 45.0, 0.55 * d)
    return p


def _table_rectangulaire(largeur=1.20, profondeur=0.80, hauteur=Z_TABLE, plateau="bois_moyen", structure="metal_noir",
                         pietement="central", nappe=False):
    L, P = largeur, profondeur
    p = Piece("Table rectangulaire", angle_lisse=ANGLE_LISSE)
    if P > L + 1e-6:
        # plus profonde que large : même table construite selon X, puis tournée d'un quart de tour
        t = _table_rectangulaire(P, L, hauteur, plateau, structure, pietement, nappe)
        p.ajouter(t, rot_z(90))
        t.bm.free()
        return p
    m = 0.021 if nappe else 0.0
    lx, ly = L - 2 * m, P - 2 * m
    # au-delà de 2 m, plateaux aboutés (joints de 4 mm), chaque joint repose sur un pied
    nseg = max(1, math.ceil(lx / 2.0 - 1e-6))
    joints = [-lx / 2 + lx * i / nseg for i in range(1, nseg)]
    if nappe:
        _nappe(p, _rect_arrondi(lx, ly, 0.025, seg=3), hauteur - 0.002, nappe if isinstance(nappe, str) else "literie_blanche")
    else:
        for i in range(nseg):
            x0 = -lx / 2 + lx * i / nseg + (0.002 if i else 0.0)
            x1 = -lx / 2 + lx * (i + 1) / nseg - (0.002 if i < nseg - 1 else 0.0)
            rg, rd = (0.025 if i == 0 else 0.0), (0.025 if i == nseg - 1 else 0.0)
            _plateau(p, _arrondir([(x0, -ly / 2), (x1, -ly / 2), (x1, ly / 2), (x0, ly / 2)], [rg, rd, rd, rg], seg=3),
                     hauteur, plateau)
    zd = hauteur - EP_PLATEAU
    if pietement == "pieds":
        _pieds_ceinture(p, lx, ly, zd, structure)
    elif lx <= 1.0 + 1e-6:
        c = min(lx, ly)
        _pied_croix(p, 0, 0, zd, min(0.42 * c, (c / 2 - 0.06) * math.sqrt(2)), structure, structure, 45.0, 0.6 * c)
    else:
        # pieds en T : un à chaque bout (à 0,30 m du chant), un sous chaque joint, jamais plus de 2 m entre deux
        a = min(0.30, lx / 4)
        cles = [-(lx / 2 - a)] + joints + [lx / 2 - a]
        xs = [cles[0]]
        for x0, x1 in zip(cles, cles[1:]):
            m = max(1, math.ceil((x1 - x0) / 2.0 - 1e-6))
            xs += [x0 + (x1 - x0) * j / m for j in range(1, m + 1)]
        lt = min(0.75 * ly, ly - 0.10)
        for x in xs:
            _pied_t(p, x, 0.0, zd, lt, structure, structure)
    return p


def _table_haute(largeur=0.70, profondeur=None, hauteur=1.10, ronde=True, plateau="bois_fonce",
                 structure="inox_brosse", repose_pieds=False):
    W, D = largeur, profondeur or largeur
    c = min(W, D)
    p = Piece("Mange-debout", angle_lisse=ANGLE_LISSE)
    _plateau(p, _cercle(c / 2, 48) if ronde else _rect_arrondi(W, D, 0.025, seg=3), hauteur, plateau)
    rb = min(0.25, 0.4 * c)
    _pied_disque(p, 0, 0, hauteur - EP_PLATEAU, rb, structure, structure, 0.5 * c, r_fut=0.038)
    if repose_pieds:
        rr, z = min(0.20, rb - 0.03), 0.30
        _tube(p, [(x, y, z) for x, y in _cercle(rr, 32)], 0.01, structure, ferme=True)
        for i in range(3):
            a = math.radians(90 + 120 * i)
            _tube(p, [(0.03 * math.cos(a), 0.03 * math.sin(a), z), ((rr - 0.005) * math.cos(a), (rr - 0.005) * math.sin(a), z)],
                  0.007, structure, n=6)
    return p


# ------------------------------------------------------------------ tabouret de bar
def _tabouret_bar(largeur=0.45, profondeur=0.45, hauteur=None, hauteur_assise=0.76, dossier=False,
                  assise="cuir_noir", structure="chrome"):
    R = min(largeur, profondeur) / 2
    Za = hauteur_assise
    H = hauteur or (Za + 0.26 if dossier else Za)
    p = Piece("Tabouret de bar", angle_lisse=ANGLE_LISSE)
    rb = R - 0.005
    # disque de base bombé, corps de vérin, collerette, tige
    # (les faces cachées, sous le disque ou noyées dans une autre pièce, ne sont pas modélisées)
    p.revolution([(rb - 0.003, 0.0), (rb, 0.007), (rb - 0.016, 0.015), (0.065, 0.031), (0.0, 0.036)],
                 structure, n=26, fermer_bas=False)
    _fuseau(p, [(0, 0, 0.03, 0.03), (0, 0, 0.50, 0.03)], structure, n=14, bouts=False)
    p.cylindre(0, 0, 0.50, 0.525, 0.034, "plastique_noir", n=14)
    _fuseau(p, [(0, 0, 0.52, 0.02), (0, 0, Za - 0.10, 0.02)], structure, n=12, bouts=False)
    p.boite_c(0, 0, Za - 0.098, 0.15, 0.15, 0.026, "metal_noir", biseau=0.004, segments=1)
    # coque et garniture
    rs = min(0.19, R - 0.01)
    p.revolution([(0.0, Za - 0.085), (rs - 0.035, Za - 0.085), (rs - 0.004, Za - 0.07), (rs - 0.006, Za - 0.058)],
                 "plastique_noir", n=28, fermer_haut=False)
    p.revolution([(rs - 0.01, Za - 0.064), (rs, Za - 0.05), (rs, Za - 0.024), (rs - 0.014, Za - 0.003),
                  (rs - 0.06, Za), (0.0, Za - 0.006)], assise, n=28, fermer_bas=False)
    # repose-pieds annulaire sur trois rayons
    rr, z = min(0.18, R - 0.035), 0.30
    _tube(p, [(x, y, z) for x, y in _cercle(rr, 22)], 0.011, structure, n=8, ferme=True)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        _tube(p, [(0.028 * math.cos(a), 0.028 * math.sin(a), z), ((rr - 0.006) * math.cos(a), (rr - 0.006) * math.sin(a), z)],
              0.008, structure, n=6)
    if dossier:
        # dossier bas cintré, garni, tenu par un fer plat chromé
        rd, t = rs - 0.02, 0.04
        arc = [(rd * math.cos(math.radians(a)), rd * math.sin(math.radians(a))) for a in range(30, 151, 15)]
        _bande(p, list(reversed(arc)), t, Za + 0.08, H, assise, r_bout=0.015, pas=0.06, seg_haut=4)
        yb = rd + t / 2 + 0.004
        _poutre(p, (0, 0.06, Za - 0.092), (0, yb + 0.004, Za - 0.092), 0.03, 0.008, structure, r=0.002)
        _poutre(p, (0, yb, Za - 0.096), (0, yb, Za + 0.20), 0.03, 0.008, structure, r=0.002)
    return p


# ------------------------------------------------------------------ banquette de box
def _cote_banquette(p, L, ej, yF, yB, H, Za, tissu, bois, socle):
    """Un côté de banquette tourné vers -Y entre yF (nez d'assise) et yB (face de la cloison de dossier)."""
    x0, x1 = -L / 2 + ej, L / 2 - ej
    yB -= 0.001             # 1 mm de jeu contre la cloison (pas de faces confondues)
    zk = Za - 0.10          # dessus du caisson
    tb = 0.15               # épaisseur du coussin de dossier en bas
    p.boite(x0, yF + 0.07, 0.0, x1, yB, 0.08, socle)                                  # socle en retrait
    p.boite(x0, yF + 0.02, 0.08, x1, yB, zk, bois, biseau=0.004, segments=1)          # caisson, façade bois
    ys = yB - tb - 0.004
    prof_assise = _arrondir([(yF, zk + 0.004), (ys, zk), (ys, Za - 0.008), ((yF + ys) / 2, Za + 0.006), (yF, Za - 0.004)],
                            [0.015, 0.015, 0.03, 0.5, 0.04], seg=2)
    zt = H - 0.075
    prof_dos = _arrondir([(yB - tb, zk), (yB, zk), (yB, zt), (yB - 0.06, zt), (yB - tb - 0.012, zk + 0.26)],
                         [0.015, 0.01, 0.02, 0.035, 0.4], seg=2)
    n = max(1, round((x1 - x0) / 0.62))
    g = 0.004
    for i in range(n):
        xa, xb = x0 + (x1 - x0) * i / n + g / 2, x0 + (x1 - x0) * (i + 1) / n - g / 2
        _coussin(p, prof_assise, xa, xb, tissu, rayon=0.015)
        _coussin(p, prof_dos, xa, xb, tissu, rayon=0.015)


def _banquette_box(largeur=1.80, profondeur=None, hauteur=1.15, double=True, hauteur_assise=0.45,
                   tissu="tissu_bleu_marine", bois="bois_fonce", socle="metal_noir"):
    L, H, Za = largeur, hauteur, hauteur_assise
    P = profondeur or (1.30 if double else 0.68)
    ej = 0.03                         # joues d'extrémité
    ec = 0.06 if double else 0.04     # cloison du dossier
    lc = ec + 0.05                    # cimaise
    p = Piece("Banquette de box" + (" dos à dos" if double else ""), angle_lisse=ANGLE_LISSE)
    cote = Piece("côté", angle_lisse=ANGLE_LISSE)
    yB = -ec / 2 if double else P / 2 - ec
    _cote_banquette(cote, L, ej, -P / 2, yB, H, Za, tissu, bois, socle)
    p.ajouter(cote)
    if double:
        p.ajouter(cote, rot_z(180))
    cote.bm.free()
    # cloison, cimaise
    yc0, yc1 = (-ec / 2, ec / 2) if double else (P / 2 - ec, P / 2)
    p.boite(-L / 2 + ej, yc0, 0.0, L / 2 - ej, yc1, H - 0.035, bois)
    yc0, yc1 = (-lc / 2, lc / 2) if double else (P / 2 - lc + 0.02, P / 2)
    p.boite(-L / 2, yc0, H - 0.035, L / 2, yc1, H, bois, biseau=0.008, segments=2)
    # joues d'extrémité : basses à l'avant, montant vers la cimaise
    z_acc = Za + 0.20
    ym = ec / 2 + 0.15 + 0.12
    if double:
        prof = [(-P / 2, 0.0), (P / 2, 0.0), (P / 2, z_acc), (ym, z_acc), (lc / 2, H - 0.035), (-lc / 2, H - 0.035),
                (-ym, z_acc), (-P / 2, z_acc)]
        rayons = [0, 0, 0.04, 0.15, 0.05, 0.05, 0.15, 0.04]
    else:
        yh = P / 2 - lc + 0.02
        prof = [(-P / 2, 0.0), (P / 2, 0.0), (P / 2, H - 0.035), (yh, H - 0.035), (yB - 0.27, z_acc), (-P / 2, z_acc)]
        rayons = [0, 0, 0, 0.05, 0.15, 0.04]
    prof = _arrondir(prof, rayons, seg=3)
    for s in (-1, 1):
        _coussin(p, prof, min(s * L / 2, s * (L / 2 - ej)), max(s * L / 2, s * (L / 2 - ej)), bois, rayon=0.005, seg=1,
                 plat=True)
    return p


# ------------------------------------------------------------------ ensembles table + chaises
# fabrique, largeur, profondeur, rentrée sous le plateau
_CHAISES = {
    "restaurant": (_chaise_restaurant, 0.46, 0.54, 0.10),
    "bistrot": (_chaise_bistrot, 0.44, 0.53, 0.10),
    "fauteuil": (_fauteuil_restaurant, 0.58, 0.58, 0.06),
}


def _encombrement(wc, dc, theta):
    """Demi-encombrements en x et en y d'une chaise wc x dc placée à l'angle theta, tournée vers le centre."""
    phi = theta - math.pi / 2
    c, s = abs(math.cos(phi)), abs(math.sin(phi))
    return c * wc / 2 + s * dc / 2, s * wc / 2 + c * dc / 2


F_MIN = 0.12  # distance minimale du nez d'assise à l'axe de la table : les pieds de chaise restent hors du piètement


def _rect_chaise(x, y, a, wc, dc):
    """Les quatre coins de l'emprise au sol d'une chaise posée en (x, y), dos vers l'angle a (degrés)."""
    t = math.radians(a)
    ux, uy, vx, vy = math.cos(t), math.sin(t), -math.sin(t), math.cos(t)
    return [(x + i * dc / 2 * ux + j * wc / 2 * vx, y + i * dc / 2 * uy + j * wc / 2 * vy)
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def _chevauchent(r1, r2, jeu=0.01):
    """Vrai si deux rectangles (listes de coins) sont à moins de `jeu` l'un de l'autre (axes séparateurs)."""
    for poly in (r1, r2):
        for i in range(4):
            (ax, ay), (bx, by) = poly[i], poly[(i + 1) % 4]
            nx, ny = by - ay, ax - bx
            n = math.hypot(nx, ny)
            p1 = [(x * nx + y * ny) / n for x, y in r1]
            p2 = [(x * nx + y * ny) / n for x, y in r2]
            if max(p1) + jeu <= min(p2) or max(p2) + jeu <= min(p1):
                return False
    return True


def _ecarter(places, wc, dc, W, D, wc_min):
    """Chaises voisines qui se touchent : on les recule d'abord dans l'empreinte, puis on les décale toutes dans le
    même sens (en moulinet), puis on réduit leur largeur (jusqu'à wc_min), enfin on les recule hors de l'empreinte
    (empreinte trop petite pour le nombre de places)."""
    places = [list(q) for q in places]

    def en_conflit():
        rs = [_rect_chaise(x, y, a, wc, dc) for x, y, a in places]
        return sorted({k for i in range(len(rs)) for j in range(i + 1, len(rs)) if _chevauchent(rs[i], rs[j])
                       for k in (i, j)})

    for etape in ("reculer", "decaler", "affiner", "deborder"):
        avant = [list(q) for q in places]
        for _ in range(80):
            conflit = en_conflit()
            if not conflit:
                return places, wc
            if etape == "affiner":
                if wc - 0.01 < wc_min:
                    break
                wc -= 0.01
                continue
            bouge = False
            for i in conflit:
                x, y, a = places[i]
                t = math.radians(a)
                if etape == "decaler":
                    nx, ny = x - 0.01 * math.sin(t), y + 0.01 * math.cos(t)
                else:
                    nx, ny = x + 0.01 * math.cos(t), y + 0.01 * math.sin(t)
                ex, ey = _encombrement(wc, dc, t)
                if etape == "deborder" or (abs(nx) + ex <= W / 2 + 1e-9 and abs(ny) + ey <= D / 2 + 1e-9):
                    places[i] = [nx, ny, a]
                    bouge = True
            if not bouge:
                break
        if etape == "decaler" and en_conflit():
            places = avant  # le moulinet seul ne suffit pas : on le défait
    return places, wc


def _deborde(places, wc, dc, W, D):
    """Vrai si une chaise sort de l'empreinte W x D."""
    for x, y, a in places:
        ex, ey = _encombrement(wc, dc, math.radians(a))
        if abs(x) + ex > W / 2 + 1e-4 or abs(y) + ey > D / 2 + 1e-4:
            return True
    return False


def _disposer(nb, W, D, ronde, wc, dc, rentre, wc_min):
    """Place nb chaises wc x dc autour d'une table dans l'empreinte W x D.
    Renvoie (places [(x, y, angle vers le centre)], largeur de chaise retenue, table) ;
    table = ("carree" | "rect", lx, ly) ou ("ronde", diamètre, rayon maximal du piètement)."""
    places = []  # (x, y, angle en degrés vers le centre)
    long_x = W >= D

    if ronde:
        if nb == 2:
            angles = [0.0, 180.0] if long_x else [90.0, 270.0]
        elif nb == 4:
            angles = [0.0, 90.0, 180.0, 270.0]
        else:
            angles = [60.0 * i + (0.0 if long_x else 90.0) for i in range(6)]
        # rayon de chaque place : la chaise touche au plus le bord de l'empreinte (une empreinte allongée laisse
        # reculer les chaises du grand axe)
        rcs = []
        for a in angles:
            t = math.radians(a)
            ex, ey = _encombrement(wc, dc, t)
            ca, sa = abs(math.cos(t)), abs(math.sin(t))
            rcs.append(min((W / 2 - ex) / ca if ca > 1e-6 else 1e9, (D / 2 - ey) / sa if sa > 1e-6 else 1e9))
        r_max = {2: 0.40, 4: 0.55, 6: 0.70}[nb]
        R = max(0.30, min(r_max, min(rcs) - dc / 2 + rentre, min(W, D) / 2))
        places = [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), a)
                  for a, r in zip(angles, (min(r, R - rentre + dc / 2) for r in rcs))]
        table = None  # construite une fois les chaises placées
    else:
        L, C = (W, D) if long_x else (D, W)        # grande et petite dimension de l'empreinte
        saillie = dc - rentre
        # lt x ct : table (lt selon la grande dimension) ; wc est réduit si les chaises ne tiennent pas côte à côte
        if nb == 2:
            # chaises face à face aux deux bouts de la grande dimension
            lt = min(L, max(0.55, min(0.80, L - 2 * saillie)))
            ct = min(C, max(0.55, min(0.80, C)))
            wc = min(wc, C)
            xs = [(lt / 2 - rentre + dc / 2, 0.0, 0.0), (-(lt / 2 - rentre + dc / 2), 0.0, 180.0)]
        elif nb == 4 and L / C < 1.3:
            # une chaise par côté
            lt = min(L, max(0.60, min(1.00, L - 2 * saillie)))
            ct = min(C, max(0.60, min(1.00, C - 2 * saillie)))
            dx, dy = lt / 2 - rentre + dc / 2, ct / 2 - rentre + dc / 2
            xs = [(dx, 0.0, 0.0), (0.0, dy, 90.0), (-dx, 0.0, 180.0), (0.0, -dy, 270.0)]
        elif nb == 6 and L / C < 1.25:
            # deux chaises sur chaque grand côté, une à chaque bout
            lt = min(L, max(1.10, min(1.60, L - 2 * saillie)))
            ct = min(C, max(0.70, min(1.00, C - 2 * saillie)))
            wc = min(wc, lt / 2 - 0.03, ct - 2 * rentre - 0.01)
            dx, dy = lt / 2 - rentre + dc / 2, ct / 2 - rentre + dc / 2
            xs = [(dx, 0.0, 0.0), (-dx, 0.0, 180.0)] + [(sx * lt / 4, sy * dy, 90.0 if sy > 0 else 270.0)
                                                         for sx in (-1, 1) for sy in (-1, 1)]
        else:
            # chaises sur les deux grands côtés uniquement
            par_cote = nb // 2
            lt = min(L, max(par_cote * (wc + 0.10), min(0.60 * par_cote + 0.20, L)))
            ct = min(C, max(0.60, min(1.00, C - 2 * saillie)))
            wc = min(wc, lt / par_cote - 0.03)
            dy = ct / 2 - rentre + dc / 2
            xs = [(-lt / 2 + lt * (i + 0.5) / par_cote, sy * dy, 90.0 if sy > 0 else 270.0)
                  for i in range(par_cote) for sy in (-1, 1)]
        # les chaises ne débordent jamais de l'empreinte
        if long_x:
            lx, ly = lt, ct
            places = xs
        else:
            lx, ly = ct, lt
            places = [(-y, x, a + 90.0) for x, y, a in xs]
        table = ("carree" if nb == 4 and L / C < 1.3 else "rect", lx, ly)
    # recadrage dans l'empreinte (table plus grande que la place disponible) : la chaise se glisse sous la table,
    # mais son nez d'assise reste à F_MIN au moins de l'axe (piètement) ; puis chaises voisines écartées
    recadre = []
    for x, y, a in places:
        t = math.radians(a)
        ex, ey = _encombrement(wc, dc, t)
        x, y = max(-W / 2 + ex, min(W / 2 - ex, x)), max(-D / 2 + ey, min(D / 2 - ey, y))
        manque = F_MIN + dc / 2 - (x * math.cos(t) + y * math.sin(t))
        if manque > 0:
            x, y = x + manque * math.cos(t), y + manque * math.sin(t)
        recadre.append((x, y, a))
    places, wc = _ecarter(recadre, wc, dc, W, D, wc_min)
    if table is None:
        f = min(math.hypot(x, y) for x, y, _ in places) - dc / 2
        table = ("ronde", 2 * R, f - 0.01)
    return places, wc, table


def _ensemble(nb, largeur, profondeur, ronde, chaise, hauteur, plateau, structure, nappe, tissu, bois, pietement):
    W, D = largeur, profondeur
    fab, wc0, dc0, rentre = _CHAISES[chaise]
    if nappe and chaise == "fauteuil":
        rentre = 0.02  # les accoudoirs (0,64 m) ne passent pas sous l'ourlet de la nappe (0,49 m)
    p = Piece(f"Ensemble table {nb} places" + (" ronde" if ronde else ""), angle_lisse=ANGLE_LISSE)
    # empreinte serrée : chaises d'abord plus étroites (dans _ecarter), puis moins profondes (jusqu'à 85 %) ;
    # si rien ne tient, la dernière disposition est gardée (les chaises débordent plutôt que de se heurter)
    for f in (1.0, 0.95, 0.90, 0.85):
        dc = round(dc0 * f, 4)
        places, wc, table = _disposer(nb, W, D, ronde, wc0, dc, rentre, 0.85 * wc0)
        if not _deborde(places, wc, dc, W, D):
            break
    if table[0] == "carree":
        t = _table_carree(table[1], table[2], hauteur, plateau, structure, pietement, nappe)
    elif table[0] == "rect":
        t = _table_rectangulaire(table[1], table[2], hauteur, plateau, structure, pietement, nappe)
    else:
        t = _table_ronde(table[1], None, hauteur, plateau, structure, "auto", nappe, table[2])
    p.ajouter(t)
    t.bm.free()

    kw = {"largeur": round(wc, 4)} if wc < wc0 else {}
    if dc < dc0:
        kw["profondeur"] = dc
    if chaise != "bistrot":
        kw["tissu"] = tissu
    if chaise == "bistrot":
        kw["structure"] = structure   # chaises bistrot assorties au piètement de la table
    else:
        kw["bois"] = bois
    modele = fab(**kw)
    for x, y, a in places:
        p.ajouter(modele, translation(x, y, 0) @ rot_z(a - 90.0))
    modele.bm.free()
    return p


def _dims_ensemble(nb, ronde, chaise, largeur, profondeur):
    """Empreinte par défaut d'un ensemble (table standard, chaises rentrées)."""
    _, wc, dc, rentre = _CHAISES[chaise]
    s = 2 * (dc - rentre)
    if ronde:
        d = {2: 0.70, 4: 0.90, 6: 1.20}[nb]
        return largeur or (d if nb == 2 else d + s), profondeur or d + s
    if nb == 2:
        return largeur or 0.70, profondeur or 0.70 + s
    if nb == 4:
        return largeur or 0.80 + s, profondeur or 0.80 + s
    return largeur or 1.80, profondeur or 0.80 + s


# ------------------------------------------------------------------ fonctions publiques
def creer_chaise_restaurant(largeur=0.46, profondeur=0.54, hauteur=0.86, hauteur_assise=0.47,
                            tissu="tissu_bleu_marine", bois="bois_moyen", dossier_garni=True):
    """Chaise de salle à manger : hêtre teinté, assise garnie amovible, dossier garni cintré (ou à barrettes)."""
    return _chaise_restaurant(largeur, profondeur, hauteur, hauteur_assise, tissu, bois, dossier_garni).objet()


def creer_chaise_bistrot(largeur=0.44, profondeur=0.53, hauteur=0.82, hauteur_assise=0.46,
                         structure="metal_noir", lattes="metal_noir"):
    """Chaise bistrot de terrasse : tube d'acier Ø 22 mm cintré, assise à six lattes, dossier à deux lattes."""
    return _chaise_bistrot(largeur, profondeur, hauteur, hauteur_assise, structure, lattes).objet()


def creer_fauteuil_restaurant(largeur=0.58, profondeur=0.58, hauteur=0.80, hauteur_assise=0.46,
                              hauteur_accoudoirs=0.64, tissu="tissu_bleu_marine", bois="bois_fonce", sabots="laiton"):
    """Fauteuil bridge : enveloppe garnie (accoudoirs et dossier incliné de 9°), caisse, coussin, pieds fuselés."""
    return _fauteuil_restaurant(largeur, profondeur, hauteur, hauteur_assise, hauteur_accoudoirs, tissu, bois,
                                sabots).objet()


def creer_table_restaurant_carree(largeur=0.80, profondeur=None, hauteur=Z_TABLE, plateau="bois_moyen",
                                  structure="metal_noir", pietement="central", nappe=False):
    """Table carrée (0,70 à 0,90 m) ; pietement = "central" (croix en fonte) ou "pieds" (quatre pieds et ceinture) ;
    nappe = True ou nom de matériau (le plateau rentre alors de 21 mm pour que la nappe tienne dans l'empreinte)."""
    return _table_carree(largeur, profondeur, hauteur, plateau, structure, pietement, nappe).objet()


def creer_table_restaurant_ronde(largeur=0.90, profondeur=None, hauteur=Z_TABLE, plateau="bois_moyen",
                                 structure="metal_noir", pied="auto", nappe=False):
    """Table ronde de Ø min(largeur, profondeur) (0,60 à 1,40 m) ; pied = "disque", "croix" ou "auto"."""
    return _table_ronde(largeur, profondeur, hauteur, plateau, structure, pied, nappe).objet()


def creer_table_rectangulaire(largeur=1.20, profondeur=0.80, hauteur=Z_TABLE, plateau="bois_moyen",
                              structure="metal_noir", pietement="central", nappe=False):
    """Table rectangulaire de 0,6 à 12 m : pieds en T à chaque bout et sous chaque joint, 2 m au plus entre deux (pied
    en croix jusqu'à 1 m), ou pietement="pieds" (pieds et ceinture, une paire tous les 2 m) ; plateaux aboutés
    au-delà de 2 m."""
    return _table_rectangulaire(largeur, profondeur, hauteur, plateau, structure, pietement, nappe).objet()


def creer_table_haute(largeur=0.70, profondeur=None, hauteur=1.10, ronde=True, plateau="bois_fonce",
                      structure="inox_brosse", repose_pieds=False):
    """Mange-debout : plateau rond ou carré à 1,10 m, fût Ø 76 mm sur disque lesté, repose-pieds en option."""
    return _table_haute(largeur, profondeur, hauteur, ronde, plateau, structure, repose_pieds).objet()


def creer_tabouret_bar(largeur=0.45, profondeur=0.45, hauteur=None, hauteur_assise=0.76, dossier=False,
                       assise="cuir_noir", structure="chrome"):
    """Tabouret de bar : assise garnie Ø 0,38 m à 0,76 m, vérin chromé, repose-pieds à 0,30 m, dossier bas en option
    (hauteur hors tout par défaut : assise + 0,26 m)."""
    return _tabouret_bar(largeur, profondeur, hauteur, hauteur_assise, dossier, assise, structure).objet()


def creer_banquette_box(largeur=1.80, profondeur=None, hauteur=1.15, double=True, hauteur_assise=0.45,
                        tissu="tissu_bleu_marine", bois="bois_fonce", socle="metal_noir"):
    """Banquette de box : double=True, deux banquettes adossées à une cloison commune (profondeur 1,30 m),
    sinon une seule adossée (0,68 m). Un coussin d'assise et de dossier par place de 0,60 m environ."""
    return _banquette_box(largeur, profondeur, hauteur, double, hauteur_assise, tissu, bois, socle).objet()


def creer_ensemble_table_2(largeur=None, profondeur=None, ronde=False, chaise="restaurant", hauteur=Z_TABLE,
                           plateau="bois_moyen", structure="metal_noir", nappe=False, tissu="tissu_bleu_marine",
                           bois="bois_moyen", pietement="central"):
    """Table de 2 : deux chaises face à face sur la grande dimension de l'empreinte (défaut 0,70 x 1,58 m).
    Empreinte serrée : chaises glissées sous le plateau, puis rétrécies (largeur, puis profondeur, jusqu'à 85 %).
    Empreinte minimale 0,60 x 1,16 m (bistrot 1,14 ; fauteuil 1,22) : en dessous, les chaises débordent plutôt que
    de heurter le piètement."""
    W, D = _dims_ensemble(2, ronde, chaise, largeur, profondeur)
    return _ensemble(2, W, D, ronde, chaise, hauteur, plateau, structure, nappe, tissu, bois, pietement).objet()


def creer_ensemble_table_4(largeur=None, profondeur=None, ronde=False, chaise="restaurant", hauteur=Z_TABLE,
                           plateau="bois_moyen", structure="metal_noir", nappe=False, tissu="tissu_bleu_marine",
                           bois="bois_moyen", pietement="central"):
    """Table de 4 : empreinte carrée -> une chaise par côté (ou table ronde) ; empreinte allongée -> table
    rectangulaire et deux chaises sur chaque grand côté (défaut 1,68 x 1,68 m). Dans une empreinte serrée, les
    chaises se glissent sous la table, se décalent en moulinet, puis rétrécissent (jusqu'à 85 %). Empreinte minimale
    1,16 x 1,16 m (fauteuil 1,24) : en dessous, les chaises débordent plutôt que de se chevaucher."""
    W, D = _dims_ensemble(4, ronde, chaise, largeur, profondeur)
    return _ensemble(4, W, D, ronde, chaise, hauteur, plateau, structure, nappe, tissu, bois, pietement).objet()


def creer_ensemble_table_6(largeur=None, profondeur=None, ronde=False, chaise="restaurant", hauteur=Z_TABLE,
                           plateau="bois_moyen", structure="metal_noir", nappe=False, tissu="tissu_bleu_marine",
                           bois="bois_moyen", pietement="central"):
    """Table de 6 : trois chaises sur chaque grand côté (empreinte allongée, défaut 1,80 x 1,68 m), deux par côté et
    une à chaque bout (empreinte presque carrée), ou table ronde Ø 1,20 m et six chaises à 60° (défaut 2,08 m).
    Empreinte minimale 1,34 x 1,34 m en rectangle (bistrot 1,32 ; fauteuil 1,50) et 1,66 x 1,66 m en rond (bistrot
    1,60 ; fauteuil 1,88) : en dessous, les chaises débordent plutôt que de se chevaucher."""
    W, D = _dims_ensemble(6, ronde, chaise, largeur, profondeur)
    return _ensemble(6, W, D, ronde, chaise, hauteur, plateau, structure, nappe, tissu, bois, pietement).objet()


CATALOGUE = {
    "chaise_restaurant": creer_chaise_restaurant,
    "chaise_bistrot": creer_chaise_bistrot,
    "fauteuil_restaurant": creer_fauteuil_restaurant,
    "table_restaurant_carree": creer_table_restaurant_carree,
    "table_restaurant_ronde": creer_table_restaurant_ronde,
    "table_rectangulaire": creer_table_rectangulaire,
    "table_haute": creer_table_haute,
    "tabouret_bar": creer_tabouret_bar,
    "banquette_box": creer_banquette_box,
    "ensemble_table_2": creer_ensemble_table_2,
    "ensemble_table_4": creer_ensemble_table_4,
    "ensemble_table_6": creer_ensemble_table_6,
}

VARIANTES = [
    ("chaise_restaurant", {}),
    ("chaise_restaurant", {"dossier_garni": False, "tissu": "tissu_gris", "bois": "bois_clair"}),
    ("chaise_bistrot", {}),
    ("chaise_bistrot", {"structure": "aluminium", "lattes": "bois_teck"}),
    ("fauteuil_restaurant", {}),
    ("fauteuil_restaurant", {"tissu": "cuir_brun", "bois": "bois_moyen", "sabots": None}),
    ("table_restaurant_carree", {}),
    ("table_restaurant_carree", {"largeur": 0.70, "pietement": "pieds", "structure": "bois_moyen", "plateau": "stratifie_blanc"}),
    ("table_restaurant_carree", {"largeur": 0.90, "nappe": True}),
    ("table_restaurant_ronde", {}),
    ("table_restaurant_ronde", {"largeur": 0.60, "plateau": "marbre_blanc"}),
    ("table_restaurant_ronde", {"largeur": 1.40, "nappe": True}),
    ("table_rectangulaire", {}),
    ("table_rectangulaire", {"largeur": 2.40, "profondeur": 0.90, "pietement": "pieds", "structure": "bois_fonce"}),
    ("table_rectangulaire", {"largeur": 5.00, "profondeur": 0.90}),
    ("table_haute", {}),
    ("table_haute", {"ronde": False, "largeur": 0.65, "plateau": "granit_noir", "structure": "metal_noir", "repose_pieds": True}),
    ("tabouret_bar", {}),
    ("tabouret_bar", {"dossier": True, "assise": "tissu_bleu_marine", "structure": "inox_brosse"}),
    ("banquette_box", {}),
    ("banquette_box", {"largeur": 1.20, "double": False, "tissu": "cuir_brun"}),
    ("ensemble_table_2", {}),
    ("ensemble_table_2", {"ronde": True, "chaise": "bistrot"}),
    ("ensemble_table_4", {}),
    ("ensemble_table_4", {"ronde": True, "chaise": "fauteuil", "nappe": True, "bois": "bois_fonce"}),
    ("ensemble_table_4", {"largeur": 1.40, "profondeur": 1.90}),
    ("ensemble_table_6", {}),
    ("ensemble_table_6", {"ronde": True, "nappe": True}),
]
