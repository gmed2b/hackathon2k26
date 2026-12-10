"""Salons et bars lounge du Mega Serena : fauteuils, canapés, banquettes, poufs, tables basses et d'appoint.

Objets :
- fauteuil_club : fauteuil club en cuir, accoudoirs pleins à manchette roulée, dossier enveloppant à boudin,
  coussin d'assise séparé, pieds tournés en bois ;
- fauteuil_cabriolet : fauteuil « tonneau » (tub chair) dont la coque en fer à cheval descend en pente douce
  du dossier vers les accoudoirs, coussin galbé, pieds fuselés évasés à sabots en laiton ;
- fauteuil_lounge : fauteuil bas à dossier incliné, coque moulée (assise et dossier d'un seul tenant) garnie de
  deux coussins, piétement luge en tube d'acier, manchettes en bois ;
- canape : 2 à 4 places, accoudoirs droits, dossier fixe incliné, coussins d'assise et de dossier par place ;
- banquette_murale : banquette adossée à la cloison (0,6 à 12 m), répétée par modules : plinthe en retrait,
  caisson à façade bois, coussins d'assise, dossier capitonné en losanges à boutons (ou à côtes, ou lisse),
  main courante en bois, joues aux extrémités ;
- pouf : rond (ou ovale) ou carré, galette supérieure cousue, bouton central, socle en retrait ;
- table_basse : ronde ou rectangulaire, plateau verre, bois ou marbre, cadre métallique, tablette basse ;
- table_appoint : guéridon rond sur pied central, ou petite table carrée à tablette ;
- chauffeuse : module droit (sans accoudoir) de canapé modulaire ;
- chauffeuse_angle : module d'angle du même canapé (dossier sur l'arrière et sur un côté).

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face avant (assise) tournée vers -Y, mètres.
Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le constructeur passe des paramètres,
il ne met jamais à l'échelle. La banquette et le canapé répètent leurs modules au lieu de s'étirer.

Cotes de référence : assise 0,44-0,45 m (lounge 0,40, chauffeuse 0,42), accoudoirs 0,19-0,20 m au-dessus de
l'assise, profondeur d'assise utile 0,48-0,55 m, 0,62 m par place de canapé, dossier de canapé 0,80 m,
banquette 0,68 x 1,05 m, pouf 0,43 m, table basse 0,42 m, table d'appoint 0,55 m.
Budget : fauteuils, chauffeuses et poufs <= 1 500 triangles ; canapé, tables, banquette de 3 m <= 4 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_z, translation

ANGLE_LISSE = 50.0  # les congés à 2 segments (45°) restent lissés ; les angles vifs restent nets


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
    """Remplace chaque sommet par un congé (arc de cercle) ; rayons = un nombre ou une liste par sommet."""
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


def _decaler(poly, d):
    """Polygone (sens trigonométrique) rétréci de d vers l'intérieur, sommet par sommet (bissectrices)."""
    if d <= 0:
        return list(poly)
    n = len(poly)
    res = []
    for i in range(n):
        A, P, B = _v(poly[i - 1]), _v(poly[i]), _v(poly[(i + 1) % n])
        t1, t2 = (P - A).normalized(), (B - P).normalized()
        n1, n2 = Vector((-t1.y, t1.x)), Vector((-t2.y, t2.x))
        m = n1 + n2
        m = m.normalized() if m.length > 1e-6 else n1
        Q = P + m * (d / max(0.35, m.dot(n1)))
        res.append((Q.x, Q.y))
    return res


def _decaler_ligne(ligne, d):
    """Ligne ouverte décalée de d vers sa gauche (sens de parcours), d < 0 vers sa droite."""
    res = []
    n = len(ligne)
    for i in range(n):
        A = _v(ligne[max(0, i - 1)]); B = _v(ligne[min(n - 1, i + 1)])
        t = (B - A).normalized()
        q = _v(ligne[i]) + Vector((-t.y, t.x)) * d
        res.append((q.x, q.y))
    return res


def _abscisses(ligne):
    s = [0.0]
    for a, b in zip(ligne, ligne[1:]):
        s.append(s[-1] + (_v(b) - _v(a)).length)
    return s


def _rect_arrondi(x0, y0, x1, y1, r, seg=3):
    """Rectangle aux coins arrondis (sens trigonométrique)."""
    r = max(0.0, min(r, 0.5 * (x1 - x0) - 1e-4, 0.5 * (y1 - y0) - 1e-4))
    if r < 1e-4:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def _ellipse(cx, cy, rx, ry, n=32):
    return [(cx + rx * math.cos(2 * math.pi * k / n), cy + ry * math.sin(2 * math.pi * k / n)) for k in range(n)]


def _etapes_arrondi(x0, x1, rayon, seg, appui=0.0):
    """Sections (x, retrait) d'une extrusion selon X dont les deux bouts sont arrondis au rayon donné.
    appui > 0 ajoute une boucle de maintien sur chaque face d'extrémité (elle reste plane à l'ombrage)."""
    r = max(0.0, min(rayon, 0.45 * (x1 - x0)))
    if r < 1e-4:
        etapes = [(x0, 0.0), (x1, 0.0)]
    else:
        th = [0.5 * math.pi * k / seg for k in range(seg + 1)]
        etapes = [(x0 + r * (1 - math.cos(t)), r * (1 - math.sin(t))) for t in th]
        etapes += [(x1 - r * (1 - math.cos(t)), r * (1 - math.sin(t))) for t in reversed(th)]
    if appui > 0:
        etapes = [(x0, r + appui)] + etapes + [(x1, r + appui)]
    return etapes


# ------------------------------------------------------------------ volumes
def _coussin(p, profil, x0, x1, rayon, mat, seg=2, appui=0.004, transfo=None, lisse=True):
    """Profil fermé (y, z) extrudé selon X, les deux bouts arrondis : accoudoirs, dossiers, coussins de dossier.
    Les congés du profil doivent être nuls ou au moins égaux à rayon + appui."""
    prof = _ccw(profil)
    sections = [[(x, y, z) for y, z in _decaler(prof, d)] for x, d in _etapes_arrondi(x0, x1, rayon, seg, appui)]
    p.loft(sections, mat, ferme=True, capuchons=True, transfo=transfo, lisse=lisse)


def _galette(p, plan, z0, z1, mat, r_bas=0.0, r_haut=0.02, bombe=0.0, seg=2, appui=0.0, transfo=None, lisse=True):
    """Volume défini par son contour en plan [(x, y), ...] de z0 à z1 : arêtes du bas et du haut arrondies
    (r_bas, r_haut), dessus bombé de « bombe » (coussins, poufs) ou plan avec boucle de maintien (plateaux)."""
    plan = _ccw(plan)
    zt = z1 - bombe
    h = zt - z0
    r_bas = max(0.0, min(r_bas, 0.5 * h))
    r_haut = max(0.0, min(r_haut, h - r_bas))

    def anneau(d, z):
        return [(x, y, z) for x, y in _decaler(plan, d)]

    secs = []
    if r_bas > 1e-4:
        if appui > 0:
            secs.append(anneau(r_bas + appui, z0))
        for k in range(seg + 1):
            t = 0.5 * math.pi * k / seg
            secs.append(anneau(r_bas * (1 - math.sin(t)), z0 + r_bas * (1 - math.cos(t))))
    else:
        if appui > 0:
            secs.append(anneau(appui, z0))
        secs.append(anneau(0.0, z0))
    if zt - r_haut - secs[-1][0][2] < 1e-3:
        secs.pop()  # pas de bande verticale de hauteur nulle
    if r_haut > 1e-4:
        for k in range(seg + 1):
            t = 0.5 * math.pi * k / seg
            secs.append(anneau(r_haut * (1 - math.cos(t)), zt - r_haut + r_haut * math.sin(t)))
    else:
        secs.append(anneau(0.0, zt))
    if bombe > 1e-4:
        dernier = secs[-1]
        cx = sum(q[0] for q in dernier) / len(dernier)
        cy = sum(q[1] for q in dernier) / len(dernier)
        for s, f in ((0.78, 0.62), (0.42, 1.0)):
            secs.append([(cx + (x - cx) * s, cy + (y - cy) * s, zt + bombe * f) for x, y, _ in dernier])
    elif appui > 0:
        secs.append(anneau(r_haut + appui, zt))
    p.loft(secs, mat, ferme=True, capuchons=True, transfo=transfo, lisse=lisse)


def _balayage(p, chemin, profil, mat, rayon_bout=0.0, seg=2, transfo=None):
    """Profil fermé (d, z) balayé le long d'une ligne plane ouverte [(x, y), ...] (coques en fer à cheval).
    d est compté vers la gauche du sens de parcours ; profil est une liste ou une fonction t -> liste
    (t de 0 à 1 le long du chemin, même nombre de points). Les deux bouts sont prolongés d'un arrondi."""
    pf = profil if callable(profil) else (lambda t: profil)
    s = _abscisses(chemin)
    n = len(chemin)
    T = [(_v(chemin[min(n - 1, i + 1)]) - _v(chemin[max(0, i - 1)])).normalized() for i in range(n)]

    def section(P, t, prof):
        N = Vector((-t.y, t.x))
        return [(P.x + N.x * d, P.y + N.y * d, z) for d, z in prof]

    sections = []
    r = rayon_bout
    if r > 0:
        prof0, P0 = _ccw(pf(0.0)), _v(chemin[0])
        for k in range(seg):
            th = 0.5 * math.pi * k / seg
            sections.append(section(P0 - T[0] * r * math.cos(th), T[0], _decaler(prof0, r * (1 - math.sin(th)))))
    for i in range(n):
        sections.append(section(_v(chemin[i]), T[i], _ccw(pf(s[i] / s[-1]))))
    if r > 0:
        prof1, P1 = _ccw(pf(1.0)), _v(chemin[-1])
        for k in reversed(range(seg)):
            th = 0.5 * math.pi * k / seg
            sections.append(section(P1 + T[-1] * r * math.cos(th), T[-1], _decaler(prof1, r * (1 - math.sin(th)))))
    p.loft(sections, mat, ferme=True, capuchons=True, transfo=transfo)


def _champ(p, us, vs, hauteur, mat, diagonale=None, transfo=None):
    """Surface en relief dans le repère local (u, v, w) : w = hauteur(i, j) aux nœuds de la grille us x vs.
    diagonale(i, j) -> True : la case (i, j) est coupée selon (i, j)-(i+1, j+1), sinon selon l'autre diagonale
    (on aligne ainsi les plis du capitonnage sur les arêtes des triangles)."""
    pts = [[(u, v, hauteur(i, j)) for j, v in enumerate(vs)] for i, u in enumerate(us)]
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            a, b, c, d = pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1]
            if diagonale is None or diagonale(i, j):
                p.quad([a, b, c], mat, transfo=transfo, lisse=True)
                p.quad([a, c, d], mat, transfo=transfo, lisse=True)
            else:
                p.quad([a, b, d], mat, transfo=transfo, lisse=True)
                p.quad([b, c, d], mat, transfo=transfo, lisse=True)


def _plan_yz(x0):
    """Envoie le plan local XY dans le plan vertical YZ placé en X = x0 (x local -> Y, y local -> Z).
    Les tubes cintrés dans un plan vertical sont construits à plat puis redressés : leur repère reste continu."""
    return Matrix(((0, 0, 1, x0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def _boucle_tube(p, poly_yz, rayon_coude, r, x0, mat, n=8, seg=3):
    """Tube cintré fermé dans le plan vertical X = x0 (piétement luge) ; poly_yz = sommets (y, z) avant cintrage."""
    pts = _arrondir(poly_yz, rayon_coude, seg=seg)
    k = seg + 1  # chaque coude donne seg + 1 points : on démarre au milieu du premier tronçon droit
    debut = ((pts[k - 1][0] + pts[k][0]) / 2, (pts[k - 1][1] + pts[k][1]) / 2)
    boucle = [debut] + pts[k:] + pts[:k]
    p.tube([(y, z, 0.0) for y, z in boucle], r, mat, n=n, ferme=True, transfo=_plan_yz(x0))


_PLATEAUX = {"verre": "verre", "verre_fume": "verre_fume", "bois": "bois_moyen", "bois_clair": "bois_clair",
             "bois_fonce": "bois_fonce", "marbre": "marbre_blanc", "granit": "granit_noir"}
_EPAISSEURS = {"verre": 0.010, "verre_fume": 0.010, "marbre_blanc": 0.02, "granit_noir": 0.02}


def _plateau(nom):
    """Nom court (verre, bois, marbre…) ou nom de matériau -> (matériau, épaisseur du plateau)."""
    mat = _PLATEAUX.get(nom, nom)
    return mat, _EPAISSEURS.get(mat, 0.03)


# ------------------------------------------------------------------ fauteuil club
def creer_fauteuil_club(largeur=0.80, profondeur=0.82, hauteur=0.78, hauteur_assise=0.44,
                        revetement="cuir_brun", pieds="bois_fonce"):
    """Fauteuil club : accoudoirs pleins à manchette roulée, dossier enveloppant incliné de 10°, coussin
    d'assise séparé posé sur une ceinture rembourrée, quatre pieds tournés (7,5 cm)."""
    L, P, H, zs = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Fauteuil club", angle_lisse=ANGLE_LISSE)
    zp = 0.075                              # dessous de la caisse
    wa = max(0.10, min(0.17, 0.21 * L))     # largeur d'un accoudoir
    za = min(H - 0.10, zs + 0.19)           # dessus des accoudoirs à l'avant

    # pieds tournés en toupie
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.revolution([(0.019, 0.0), (0.025, 0.012), (0.033, 0.045), (0.03, zp + 0.01)], pieds,
                         cx=sx * (L / 2 - 0.08), cy=sy * (P / 2 - 0.08), n=10, fermer_haut=False)

    # dossier enveloppant : face intérieure inclinée, gros boudin sur le dessus
    incl = math.radians(10.0)
    y_dh = P / 2 - 0.20
    z_e = zs - 0.10
    y_db = y_dh - (H - z_e) * math.tan(incl)
    dos = _arrondir([(y_db, zp), (P / 2, zp), (P / 2 - 0.02, H), (y_dh, H), (y_db, z_e)],
                    [0, 0, 0.06, 0.09, 0], seg=3)
    _coussin(p, dos, -L / 2 + 0.012, L / 2 - 0.012, 0.05, revetement, seg=3)

    # accoudoirs pleins : manchette roulée vers l'avant, plastron rapporté sur la face avant
    y_ar = P / 2 - 0.025
    bras = _arrondir([(-P / 2 + 0.022, zp), (y_ar, zp), (y_ar, za + 0.02), (-P / 2 + 0.022, za)],
                     [0, 0, 0, 0.075], seg=3)
    face = _arrondir([(-0.0, zp + 0.004), (wa, zp + 0.004), (wa, za - 0.004), (0.0, za - 0.004)],
                     [0, 0, 0.07, 0.07], seg=3)
    for gauche in (True, False):
        x0, x1 = (-L / 2, -L / 2 + wa) if gauche else (L / 2 - wa, L / 2)
        _coussin(p, bras, x0, x1, 0.05, revetement, seg=3)
        # plastron : profil (−x, z) extrudé selon Y grâce à une rotation de 90° autour de Z
        prof = [(-(x0 + u), z) for u, z in face]
        _coussin(p, prof, -P / 2, -P / 2 + 0.03, 0.012, revetement, seg=1, appui=0.0, transfo=rot_z(90))

    # ceinture d'assise et coussin séparé
    xi = L / 2 - wa
    _galette(p, _rect_arrondi(-xi - 0.01, -P / 2 + 0.03, xi + 0.01, y_db + 0.02, 0.0), zp, zs - 0.12,
             revetement, r_haut=0.02)
    _galette(p, _rect_arrondi(-xi + 0.004, -P / 2 + 0.006, xi - 0.004, y_db - 0.003, 0.05), zs - 0.12, zs,
             revetement, r_bas=0.025, r_haut=0.045, bombe=0.012)
    return p.objet()


# ------------------------------------------------------------------ fauteuil cabriolet
def creer_fauteuil_cabriolet(largeur=0.70, profondeur=0.68, hauteur=0.74, hauteur_assise=0.45,
                             tissu="tissu_bleu_marine", pieds="bois_fonce", sabots="laiton"):
    """Fauteuil tonneau : coque en fer à cheval (dossier 0,74 m descendant vers des accoudoirs à 0,62 m),
    galette d'assise épousant la coque, ceinture rembourrée, quatre pieds fuselés évasés à sabots."""
    L, P, H, zs = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Fauteuil cabriolet", angle_lisse=ANGLE_LISSE)
    e = 0.09                               # épaisseur de la coque
    zb = 0.17                              # dessous de la coque (hauteur des pieds)
    ha = min(H - 0.06, zs + 0.17)          # dessus des accoudoirs
    rb = 0.03                              # arrondi au bout des accoudoirs
    rx = L / 2 - e / 2
    ry = min(rx, P - e - 0.30)
    yc = P / 2 - e / 2 - ry
    y_av = -P / 2 + 0.07                   # nez des accoudoirs
    n_arc = 16
    arc = [(rx * math.cos(math.pi * (1 - k / n_arc)), yc + ry * math.sin(math.pi * (1 - k / n_arc)))
           for k in range(n_arc + 1)]
    ym = (y_av + rb + yc) / 2
    chemin = [(-rx, y_av + rb), (-rx, ym)] + arc + [(rx, ym), (rx, y_av + rb)]
    s = _abscisses(chemin)
    ta, tb = s[2] / s[-1], s[2 + n_arc] / s[-1]
    rt = (e - 0.02) / 2                    # rayon du boudin supérieur

    def profil(t):
        f = math.sin(math.pi * (t - ta) / (tb - ta)) ** 2 if ta < t < tb else 0.0
        h = ha + (H - ha) * f
        pts = [(-e / 2, zb)]
        pts += [(e / 2 - 0.035 + 0.035 * math.cos(a), zb + 0.035 + 0.035 * math.sin(a))
                for a in (-math.pi / 2, -math.pi / 4, 0.0)]
        cx, cz = e / 2 - rt, h - rt
        pts += [(cx + rt * math.cos(math.pi * k / 6), cz + rt * math.sin(math.pi * k / 6)) for k in range(7)]
        return pts

    _balayage(p, chemin, profil, tissu, rayon_bout=rb, seg=2)

    # ceinture (sous la coque, visible à l'avant) et galette d'assise
    def contour(d, y_front):
        ligne = _decaler_ligne(chemin, d)
        return [(ligne[0][0], y_front)] + ligne + [(ligne[-1][0], y_front)]

    _galette(p, contour(e / 2 - 0.012, -P / 2 + 0.02), zb + 0.004, zs - 0.12, tissu, r_bas=0.01, r_haut=0.02)
    _galette(p, contour(-e / 2 + 0.004, -P / 2 + 0.004), zs - 0.12, zs, tissu, r_bas=0.025, r_haut=0.045,
             bombe=0.014)

    # pieds fuselés évasés, sabots en laiton
    for sx in (-1, 1):
        for sy in (-1, 1):
            haut = Vector((sx * (L / 2 - 0.13), sy * (P / 2 - 0.14), zb + 0.01))
            bas = Vector((haut.x + sx * 0.03, haut.y + sy * 0.03, 0.0))
            axe = (haut - bas).normalized()
            bas.z = 0.0125 * math.sqrt(1 - axe.z ** 2)  # le bord du sabot incliné affleure le sol
            p.cylindre_axe(bas + axe * 0.028, haut, 0.0135, pieds, n=8, r1=0.021)
            p.cylindre_axe(bas, bas + axe * 0.03, 0.0125, sabots, n=8, r1=0.0142)
    return p.objet()


# ------------------------------------------------------------------ fauteuil lounge
def creer_fauteuil_lounge(largeur=0.76, profondeur=0.82, hauteur=0.78, hauteur_assise=0.40, inclinaison=22.0,
                          tissu="tissu_gris", structure="metal_noir", manchettes="bois_fonce", coque="bois_fonce"):
    """Fauteuil bas : coque moulée (assise inclinée de 6°, dossier de « inclinaison » degrés) garnie d'un coussin
    d'assise et d'un coussin de dossier, posée sur un piétement luge en tube d'acier Ø 22 à manchettes en bois."""
    L, P, H, zs = largeur, profondeur, hauteur, hauteur_assise
    p = Piece("Fauteuil lounge", angle_lisse=ANGLE_LISSE)
    i = math.radians(inclinaison)
    pente = math.radians(6.0)
    rt = 0.011                             # rayon du tube
    xt = L / 2 - 0.025                     # axe des luges
    xc = L / 2 - 0.042                     # demi-largeur de la coque
    za = zs + 0.17                         # axe du tube supérieur (accoudoir)
    e_c, e_d, e_sh = 0.10, 0.10, 0.016     # coussin d'assise, coussin de dossier, coque

    # ---- coque : ligne médiane (y, z) du nez d'assise au haut du dossier
    y_s0 = -P / 2 + 0.045
    z_s0 = zs - e_c - e_sh / 2
    # profondeur d'assise limitée pour que le haut du dossier reste dans l'empreinte
    D = 0.56
    for _ in range(3):
        z_j = z_s0 - D * math.sin(pente)
        L_b = (H - 0.03 - z_j) / math.cos(i)
        y_max = y_s0 + D * math.cos(pente) + L_b * math.sin(i) + e_sh
        D = min(0.56, D - max(0.0, y_max - (P / 2 - 0.004)))
    J = Vector((y_s0 + D * math.cos(pente), z_s0 - D * math.sin(pente)))
    dv = Vector((math.sin(i), math.cos(i)))          # le long du dossier, vers le haut
    nv = Vector((-math.cos(i), math.sin(i)))         # normale du dossier, vers l'avant
    L_b = (H - 0.03 - J.y) / math.cos(i)
    T = J + dv * L_b
    ligne = _arrondir([(y_s0 - 0.012, z_s0 - 0.045), (y_s0 + 0.02, z_s0 - 0.002), tuple(J), tuple(T)],
                      [0, 0.03, 0.11, 0], seg=3, ferme=False)
    ext, inte = _decaler_ligne(ligne, e_sh / 2), _decaler_ligne(ligne, -e_sh / 2)
    _coussin(p, ext + list(reversed(inte)), -xc, xc, 0.007, coque, seg=1, appui=0.0)

    # ---- coussins (modélisés à plat puis posés sur la coque)
    wc = xc - 0.006
    M_ass = translation(0, y_s0 + 0.002, z_s0 + e_sh / 2) @ rot_x(-6.0)
    _galette(p, _rect_arrondi(-wc, 0.0, wc, D - 0.035, 0.05), 0.0, e_c, tissu, r_bas=0.02, r_haut=0.04,
             bombe=0.012, transfo=M_ass)
    s0 = (e_c + 0.01) / math.cos(i) + 0.02
    O = J + dv * s0 + nv * (e_sh / 2)
    r_h, z_t = 0.04, e_d - 0.012                     # congé et dessus (hors bombé) du coussin
    L_c = (H - O.y - r_h - (z_t - r_h) * math.sin(i)) / math.cos(i) + r_h
    M_dos = translation(0, O.x, O.y) @ rot_x(90.0 - inclinaison)
    _galette(p, _rect_arrondi(-wc, 0.0, wc, L_c, 0.05), 0.0, e_d, tissu, r_bas=0.02, r_haut=0.04,
             bombe=0.012, transfo=M_dos)

    # ---- piétement luge : boucle trapézoïdale de chaque côté, deux traverses
    yf1 = -P / 2 + 0.07
    z_tr = za - 0.07                                  # traverse arrière, derrière le dossier
    y_tr = J.x + (z_tr - J.y) * math.tan(i) + (e_sh / 2) / math.cos(i) + rt + 0.001
    r_coude = 0.055

    def luge(yf0, yr0):
        yr1 = yr0 + (y_tr - yr0) * (za - rt) / (z_tr - rt)
        return [(yf0, rt), (yr0, rt), (yr1, za), (yf1, za)]

    yf0, yr0 = -P / 2 + rt, P / 2 - rt
    for _ in range(4):  # les coudes arrondis rognent l'empreinte : on allonge le patin jusqu'à la remplir
        pts = _arrondir(luge(yf0, yr0), r_coude, seg=3)
        yf0 += (-P / 2 + rt) - min(q[0] for q in pts)
        yr0 += (P / 2 - rt) - max(q[0] for q in pts)
    boucle = luge(yf0, yr0)
    yr1 = boucle[2][0]
    for sx in (-1, 1):
        _boucle_tube(p, boucle, r_coude, rt, sx * xt, structure, n=8)
        # manchette en bois posée sur le tube supérieur
        p.boite(sx * xt - 0.025, yf1 - 0.012, za + rt - 0.002,
                sx * xt + 0.025, yr1 + 0.01, za + rt + 0.022, manchettes, biseau=0.007, segments=2)
    z_tf = z_s0 - e_sh / 2 - rt - 0.004
    y_tf = yf0 + (yf1 - yf0) * (z_tf - rt) / (za - rt)
    p.cylindre_axe((-xt, y_tf, z_tf), (xt, y_tf, z_tf), rt, structure, n=8)
    p.cylindre_axe((-xt, y_tr, z_tr), (xt, y_tr, z_tr), rt, structure, n=8)
    return p.objet()


# ------------------------------------------------------------------ canapé
def _profil_coussin_dossier(y_ar, z_bas, z_haut, ep_bas, ep_haut, incl, ventre=0.02):
    """Profil (y, z) d'un coussin de dossier appuyé sur une face inclinée (incl depuis la verticale) passant par
    (y_ar, z_bas), épais de ep_bas en bas et ep_haut en haut ; son sommet arrondi atteint exactement z_haut."""
    R0 = Vector((y_ar, z_bas))
    dv = Vector((math.sin(incl), math.cos(incl)))
    nv = Vector((-math.cos(incl), math.sin(incl)))
    cible = z_haut
    for _ in range(3):  # les congés abaissent le sommet : on relève la cible d'autant
        Lc = (cible - z_bas - ep_haut * math.sin(incl)) / math.cos(incl)
        R1 = R0 + dv * Lc
        F1 = R1 + nv * ep_haut
        F0 = Vector((y_ar - ep_bas, z_bas))
        M = (F0 + F1) / 2 + nv * ventre
        prof = _arrondir([tuple(F0), tuple(R0), tuple(R1), tuple(F1), tuple(M)], [0.05, 0.05, 0.05, 0.07, 0.3], seg=2)
        cible += z_haut - max(z for _, z in prof)
    return prof


def creer_canape(places=3, largeur=None, profondeur=0.92, hauteur=0.80, hauteur_assise=0.44,
                 tissu="tissu_bleu_marine", pieds="metal_noir", inclinaison=14.0):
    """Canapé 2 à 4 places : accoudoirs droits (17 cm), dossier fixe incliné, un coussin d'assise et un coussin
    de dossier par place, pieds fuselés (11 cm). largeur : imposée, ou 0,62 m par place + accoudoirs."""
    n = max(2, min(4, int(places)))
    L = largeur or round(2 * 0.17 + 0.62 * n, 3)
    wa = max(0.10, min(0.17, (L - 0.50 * n) / 2))
    P, H, zs = profondeur, hauteur, hauteur_assise
    p = Piece(f"Canapé {n} places", angle_lisse=ANGLE_LISSE)
    zf = 0.11                              # hauteur des pieds
    za = min(H - 0.12, zs + 0.20)          # dessus des accoudoirs
    e_ass = 0.14                           # épaisseur des coussins d'assise
    i = math.radians(inclinaison)
    y_df = P / 2 - 0.17                    # face avant du dossier fixe au niveau de l'assise
    z_dos = H - 0.08                       # haut du dossier fixe
    xi = L / 2 - wa
    sp = 2 * xi / n

    # accoudoirs
    bras = _arrondir([(-P / 2, zf), (P / 2, zf), (P / 2, za), (-P / 2, za)], [0, 0, 0.05, 0.06], seg=3)
    _coussin(p, bras, -L / 2, -xi, 0.04, tissu, seg=2)
    _coussin(p, bras, xi, L / 2, 0.04, tissu, seg=2)
    # dossier fixe
    y_dh = y_df + (z_dos - zs) * math.tan(i)
    dos = _arrondir([(y_df, zf), (P / 2, zf), (P / 2, z_dos), (y_dh, z_dos), (y_df, zs)], [0, 0, 0.04, 0.05, 0], seg=3)
    _coussin(p, dos, -xi, xi, 0.035, tissu, seg=2)
    # ceinture sous les coussins
    _galette(p, _rect_arrondi(-xi + 0.002, -P / 2 + 0.02, xi - 0.002, y_df + 0.01, 0.0), zf, zs - e_ass,
             tissu, r_haut=0.02)
    # coussins par place
    cd = _profil_coussin_dossier(y_df, zs + 0.004, H, 0.19, 0.14, i)
    for k in range(n):
        x0 = -xi + k * sp
        _galette(p, _rect_arrondi(x0 + 0.003, -P / 2 + 0.004, x0 + sp - 0.003, y_df - 0.003, 0.05), zs - e_ass, zs,
                 tissu, r_bas=0.03, r_haut=0.045, bombe=0.012)
        _coussin(p, cd, x0 + 0.005, x0 + sp - 0.005, 0.045, tissu, seg=2)
    # pieds
    xs = [-L / 2 + 0.07, L / 2 - 0.07] + ([0.0] if L > 1.9 else [])
    for x in xs:
        for y in (-P / 2 + 0.07, P / 2 - 0.07):
            p.cylindre(x, y, 0.0, zf + 0.01, 0.013, pieds, n=8, r_haut=0.019)
    return p.objet()


# ------------------------------------------------------------------ chauffeuses modulaires
def _chauffeuse(nom, angle, cote, L, P, H, zs, tissu, socle):
    p = Piece(nom, angle_lisse=ANGLE_LISSE)
    zp = 0.05                              # socle en retrait
    e_ass = 0.14
    ep = 0.16                              # épaisseur du dossier fixe
    z_dos = H - 0.08
    gauche = cote != "droite"
    i = math.radians(12.0)
    xg = -L / 2 + ep if (angle and gauche) else -L / 2      # limites de l'assise
    xd = L / 2 - ep if (angle and not gauche) else L / 2
    y_df = P / 2 - ep

    p.boite(-L / 2 + 0.03, -P / 2 + 0.04, 0.0, L / 2 - 0.03, P / 2 - 0.03, zp, socle, biseau=0.003, segments=1)
    _galette(p, _rect_arrondi(xg, -P / 2 + 0.01, xd, y_df, 0.0), zp, zs - e_ass, tissu, r_haut=0.015)
    # dossier arrière
    dos = _arrondir([(y_df, zp), (P / 2, zp), (P / 2, z_dos), (y_df, z_dos)], [0, 0, 0.03, 0.045], seg=3)
    _coussin(p, dos, xg, xd, 0.02, tissu, seg=2)
    _galette(p, _rect_arrondi(xg + 0.003, -P / 2 + 0.005, xd - 0.003, y_df - 0.003, 0.05), zs - e_ass, zs, tissu,
             r_bas=0.03, r_haut=0.045, bombe=0.012)
    # coussin de dossier en coin (plus épais en bas : il donne l'inclinaison)
    cdi = _profil_coussin_dossier(y_df, zs + 0.004, H, 0.20, 0.12, 0.0, ventre=0.025)
    _coussin(p, cdi, xg + 0.004, xd - 0.004, 0.045, tissu, seg=2)
    if angle:
        # dossier latéral : même profil, construit selon Y puis tourné de 90° (L/2 joue le rôle de P/2)
        y_lf = L / 2 - ep
        lat = _arrondir([(y_lf, zp), (L / 2, zp), (L / 2, z_dos), (y_lf, z_dos)], [0, 0, 0.03, 0.045], seg=3)
        cdl = _profil_coussin_dossier(y_lf, zs + 0.004, H, 0.20, 0.12, 0.0, ventre=0.025)
        fin = y_df - 0.16                   # le coussin latéral bute contre le coussin arrière
        if gauche:
            t = rot_z(90)                   # (x, y) local -> (-y, x) : le dos local (+Y) part vers -X
            _coussin(p, lat, -P / 2 + 0.01, P / 2, 0.02, tissu, seg=2, transfo=t)
            _coussin(p, cdl, -P / 2 + 0.03, fin, 0.045, tissu, seg=2, transfo=t)
        else:
            t = rot_z(-90)                  # (x, y) local -> (y, -x) : le dos local (+Y) part vers +X
            _coussin(p, lat, -P / 2, P / 2 - 0.01, 0.02, tissu, seg=2, transfo=t)
            _coussin(p, cdl, -fin, P / 2 - 0.03, 0.045, tissu, seg=2, transfo=t)
    return p.objet()


def creer_chauffeuse(largeur=0.80, profondeur=0.92, hauteur=0.74, hauteur_assise=0.42,
                     tissu="tissu_gris", socle="plastique_noir"):
    """Module droit de canapé modulaire, sans accoudoir : socle en retrait, caisson, dossier fixe, coussin
    d'assise et coussin de dossier en coin. Les extrémités sont plates pour se juxtaposer à un autre module."""
    return _chauffeuse("Chauffeuse", False, "gauche", largeur, profondeur, hauteur, hauteur_assise, tissu, socle)


def creer_chauffeuse_angle(largeur=0.92, profondeur=0.92, hauteur=0.74, hauteur_assise=0.42, cote="gauche",
                           tissu="tissu_gris", socle="plastique_noir"):
    """Module d'angle du canapé modulaire : dossier à l'arrière et sur un côté (cote « gauche » = -X,
    « droite » = +X), coussins de dossier qui se rejoignent dans l'angle."""
    return _chauffeuse("Chauffeuse d'angle", True, cote, largeur, profondeur, hauteur, hauteur_assise, tissu, socle)


# ------------------------------------------------------------------ banquette murale
def creer_banquette_murale(largeur=3.0, profondeur=0.68, hauteur=1.05, hauteur_assise=0.45,
                           tissu="tissu_bleu_marine", bois="bois_fonce", capitonnage="losanges",
                           boutons=True, joues=True, module_max=1.6, finesse=None):
    """Banquette adossée à la cloison (+Y), longueur « largeur » de 0,6 à 12 m découpée en modules d'au plus
    module_max : plinthe en retrait, caisson à façade bois, coussins d'assise, dossier incliné de 8° garni de
    panneaux capitonnés (« losanges » à boutons, « cotes » verticales ou « lisse »), main courante en bois,
    joues aux deux bouts. finesse : 2 (fin, par défaut) ou 1 (allégé : 4 triangles par losange).
    Au-delà de 6 m les boutons passent de 6 à 4 pans."""
    L, P, H, zs = largeur, profondeur, hauteur, hauteur_assise
    p = Piece(f"Banquette murale {L:.2f} m", angle_lisse=ANGLE_LISSE)
    fin = finesse or 2
    ej = 0.045 if joues else 0.0
    xi0, xi1 = -L / 2 + ej, L / 2 - ej
    n_mod = max(1, math.ceil((xi1 - xi0) / module_max - 1e-6))
    wm = (xi1 - xi0) / n_mod
    z_pl = 0.10                            # plinthe
    e_cous = 0.11
    z_ca = zs - e_cous                     # dessus du caisson
    incl = 8.0
    ti = math.tan(math.radians(incl))
    e_haut = 0.06                          # épaisseur du dossier fixe sous la main courante
    z_mc = H - 0.035                       # dessous de la main courante

    def y_bf(z):
        """Face avant inclinée du dossier fixe à la hauteur z."""
        return P / 2 - e_haut - (z_mc - z) * ti

    # plinthe, caisson à façade bois, dossier fixe, main courante
    p.boite(xi0 + 0.01, -P / 2 + 0.07, 0.0, xi1 - 0.01, P / 2 - 0.01, z_pl, "plastique_noir")
    p.boite(xi0, -P / 2 + 0.012, z_pl, xi1, y_bf(z_ca) + 0.03, z_ca, bois, biseau=0.004, segments=2, lisse=False)
    dossier = [(y_bf(z_ca) + 0.03, z_pl), (P / 2, z_pl), (P / 2, z_mc), (P / 2 - e_haut, z_mc), (y_bf(z_ca), z_ca)]
    _coussin(p, dossier, xi0, xi1, 0.0, tissu, appui=0.0)
    p.boite(xi0, P / 2 - e_haut - 0.035, z_mc, xi1, P / 2, H, bois, biseau=0.006, segments=2, lisse=False)

    # panneaux de dossier : repère local (u = x, v le long de la pente, w normal vers l'avant)
    z_p0 = zs - 0.015
    Lp = (z_mc - 0.012 - z_p0) / math.cos(math.radians(incl))
    M = translation(0, y_bf(z_p0), z_p0) @ rot_x(90.0 - incl)
    e_pl = 0.03 if capitonnage != "lisse" else 0.05
    hp = 0.045                             # gonflant du capitonnage
    for m in range(n_mod):
        xm0 = xi0 + m * wm
        xm1 = xm0 + wm
        # coussin d'assise du module
        _galette(p, _rect_arrondi(xm0 + 0.003, -P / 2, xm1 - 0.003, y_bf(z_ca) - 0.002, 0.04), z_ca, zs, tissu,
                 r_bas=0.02, r_haut=0.04, bombe=0.01)
        # plaque rembourrée
        u0, u1 = xm0 + 0.004, xm1 - 0.004
        if capitonnage == "lisse":
            _galette(p, _rect_arrondi(u0, 0.0, u1, Lp, 0.03), 0.0, e_pl, tissu, r_haut=0.025, bombe=0.012, transfo=M)
            continue
        _galette(p, _rect_arrondi(u0, 0.0, u1, Lp, 0.02, seg=2), 0.0, e_pl, tissu, r_haut=0.015, transfo=M)
        fu0, fu1, fv0, fv1 = u0 + 0.02, u1 - 0.02, 0.02, Lp - 0.02
        if capitonnage == "cotes":
            n_c = max(1, round((fu1 - fu0) / 0.15))
            us = [fu0 + (fu1 - fu0) * k / (4 * n_c) for k in range(4 * n_c + 1)]
            vs = [fv0, fv0 + 0.03, fv0 + 0.07, fv1 - 0.07, fv1 - 0.03, fv1]
            prof_u = (0.1, 0.65, 1.0, 0.65)
            prof_v = (0.0, 0.75, 1.0, 1.0, 0.75, 0.0)

            def h_cotes(i, j):
                return e_pl + hp * 0.8 * prof_u[i % 4] * prof_v[j] if 0 < i < len(us) - 1 else e_pl

            _champ(p, us, vs, h_cotes, tissu, diagonale=lambda i, j: i % 2 == 0, transfo=M)
            continue
        # capitonnage en losanges : boutons aux nœuds pairs du réseau, gonflants au centre des losanges
        n_c = max(1, round((fu1 - fu0) / 0.20))
        n_r = max(1, round((fv1 - fv0) / 0.18))
        ni, nj = 2 * fin * n_c, 2 * fin * n_r
        us = [fu0 + (fu1 - fu0) * k / ni for k in range(ni + 1)]
        vs = [fv0 + (fv1 - fv0) * k / nj for k in range(nj + 1)]
        amorti = 0.5 * min((fu1 - fu0) / n_c, (fv1 - fv0) / n_r)

        def h_losange(i, j, ni=ni, nj=nj, amorti=amorti):
            if fin == 1 or (i % 2 == 0 and j % 2 == 0):
                U, V = (i, j) if fin == 1 else (i // 2, j // 2)
                h = 0.0 if (U + V) % 2 == 0 else hp        # bouton ou centre du losange
            elif i % 2 == 1 and j % 2 == 1:
                h = 0.36 * hp                              # milieu d'un pli, entre deux boutons
            else:
                h = 0.70 * hp                              # flanc du gonflant
            # le rembourrage s'aplatit en approchant du bord du panneau
            t = min(1.0, min(us[i] - fu0, fu1 - us[i], vs[j] - fv0, fv1 - vs[j]) / amorti)
            return e_pl + h * t * t * (3 - 2 * t)

        if fin == 1:
            diag = lambda i, j: (i + j) % 2 == 0           # la diagonale passe par les boutons
        else:
            diag = lambda i, j: (i % 2 == 0) == (j % 2 == 0)  # passe par le nœud pair-pair de la case
        _champ(p, us, vs, h_losange, tissu, diagonale=diag, transfo=M)
        if boutons:
            pas = fin
            for i in range(pas, ni, pas):
                for j in range(pas, nj, pas):
                    if ((i // pas) + (j // pas)) % 2 == 0:
                        w = e_pl - 0.002
                        p.revolution([(0.012, w), (0.0095, w + 0.007), (0.0, w + 0.0095)], tissu, cx=us[i], cy=vs[j],
                                     n=6 if (fin == 2 and L <= 6.0) else 4, transfo=M, fermer_bas=False)

    # joues en bois aux deux bouts : accoudoir bas à l'avant, remontant jusqu'au haut du dossier
    if joues:
        z_j = zs + 0.20
        joue = _arrondir([(-P / 2, 0.0), (P / 2, 0.0), (P / 2, H), (P / 2 - e_haut - 0.06, H),
                          (y_bf(z_j) - 0.10, z_j), (-P / 2, z_j)], [0, 0, 0.02, 0.06, 0.14, 0.03], seg=3)
        _coussin(p, joue, -L / 2, -L / 2 + ej, 0.008, bois, seg=1, appui=0.003)
        _coussin(p, joue, L / 2 - ej, L / 2, 0.008, bois, seg=1, appui=0.003)
    return p.objet()


# ------------------------------------------------------------------ pouf
def creer_pouf(forme="rond", largeur=0.48, profondeur=None, hauteur=0.43, tissu="tissu_bleu",
               socle="metal_noir", bouton=True):
    """Pouf rond (ovale si profondeur != largeur) ou carré : corps rembourré, galette supérieure cousue et bombée,
    bouton central, socle en retrait de 3 cm."""
    L = largeur
    P = profondeur or largeur
    H = hauteur
    p = Piece("Pouf " + ("rond" if forme == "rond" else "carré"), angle_lisse=ANGLE_LISSE)
    if forme == "rond":
        plan = _ellipse(0.0, 0.0, L / 2, P / 2, 32)
    else:
        plan = _rect_arrondi(-L / 2, -P / 2, L / 2, P / 2, 0.07, seg=3)
    zs = 0.03
    z_couture = H - 0.085
    h_bouton = 0.008 if bouton else 0.0
    _galette(p, _decaler(_ccw(plan), 0.04), 0.0, zs + 0.005, socle, r_haut=0.0)
    _galette(p, plan, zs, z_couture, tissu, r_bas=0.035, r_haut=0.012)
    _galette(p, plan, z_couture, H - h_bouton * 0.6, tissu, r_bas=0.012, r_haut=0.04, bombe=0.014)
    if bouton:
        z = H - h_bouton * 0.6 - 0.003
        p.revolution([(0.014, z), (0.011, z + 0.0055), (0.0, H)], tissu, n=8, fermer_bas=False)
    return p.objet()


# ------------------------------------------------------------------ tables
def creer_table_basse(forme="rectangulaire", largeur=None, profondeur=None, hauteur=0.42, plateau="verre",
                      structure="metal_noir", tablette=True, bois="bois_moyen"):
    """Table basse rectangulaire (1,10 x 0,60) ou ronde (Ø 0,80) : cadre métallique (tubes de 25 mm ou Ø 22),
    plateau en verre trempé de 10 mm, bois de 30 mm ou marbre de 20 mm, tablette basse en bois."""
    ronde = forme == "ronde"
    L = largeur or (0.80 if ronde else 1.10)
    P = profondeur or (L if ronde else 0.60)
    H = hauteur
    mat, ep = _plateau(plateau)
    p = Piece("Table basse " + ("ronde" if ronde else "rectangulaire"), angle_lisse=ANGLE_LISSE)
    z_cadre = H - ep
    z_tab = 0.11                           # dessus de la tablette basse
    if ronde:
        rx, ry = L / 2, P / 2
        _galette(p, _ellipse(0, 0, rx, ry, 48), z_cadre, H, mat, r_bas=0.003, r_haut=0.004 if ep < 0.02 else 0.008,
                 appui=0.003, seg=2)
        rt = 0.011
        kx, ky = rx - 0.07, ry - 0.07      # cercle des pieds
        anneau = lambda z: [(kx * math.cos(2 * math.pi * k / 36), ky * math.sin(2 * math.pi * k / 36), z)
                            for k in range(36)]
        p.tube(anneau(z_cadre - rt), rt, structure, n=6, ferme=True)
        if tablette:
            p.tube(anneau(z_tab - 0.018 - rt), rt, structure, n=6, ferme=True)
            _galette(p, _ellipse(0, 0, kx + 0.004, ky + 0.004, 40), z_tab - 0.018, z_tab, bois, r_bas=0.003,
                     r_haut=0.005, appui=0.003)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            x, y = kx * math.cos(a), ky * math.sin(a)
            p.cylindre(x, y, 0.0, z_cadre - 0.002, rt, structure, n=8)
    else:
        e = 0.025                          # section des tubes carrés
        _galette(p, _rect_arrondi(-L / 2, -P / 2, L / 2, P / 2, 0.006 if ep < 0.02 else 0.012, seg=2), z_cadre, H,
                 mat, r_bas=0.003, r_haut=0.004 if ep < 0.02 else 0.008, appui=0.003, seg=2)
        cx, cy = L / 2 - 0.03, P / 2 - 0.03  # le cadre est en retrait de 3 cm sous le plateau
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * (cx - e / 2), sy * (cy - e / 2)
                p.boite(x - e / 2, y - e / 2, 0.0, x + e / 2, y + e / 2, z_cadre, structure, biseau=0.002, segments=1)
        niveaux = [z_cadre - e] + ([z_tab - 0.018 - e] if tablette else [])
        for z in niveaux:
            p.boite(-cx + e, -cy, z, cx - e, -cy + e, z + e, structure, biseau=0.002, segments=1)
            p.boite(-cx + e, cy - e, z, cx - e, cy, z + e, structure, biseau=0.002, segments=1)
            p.boite(-cx, -cy + e, z, -cx + e, cy - e, z + e, structure, biseau=0.002, segments=1)
            p.boite(cx - e, -cy + e, z, cx, cy - e, z + e, structure, biseau=0.002, segments=1)
        if tablette:
            _galette(p, _rect_arrondi(-cx + e + 0.002, -cy + e + 0.002, cx - e - 0.002, cy - e - 0.002, 0.004, seg=1),
                     z_tab - 0.018, z_tab, bois, r_bas=0.002, r_haut=0.004, appui=0.003)
    return p.objet()


def creer_table_appoint(forme="ronde", largeur=0.45, profondeur=None, hauteur=0.55, plateau="marbre",
                        structure="laiton", bois="bois_fonce"):
    """Table d'appoint : guéridon rond (plateau Ø 0,45 sur fût central et socle lesté) ou petite table carrée
    à quatre pieds fins et tablette basse."""
    L = largeur
    P = profondeur or largeur
    H = hauteur
    mat, ep = _plateau(plateau)
    ep = min(ep, 0.025)
    p = Piece("Table d'appoint " + ("ronde" if forme == "ronde" else "carrée"), angle_lisse=ANGLE_LISSE)
    if forme == "ronde":
        _galette(p, _ellipse(0, 0, L / 2, P / 2, 40), H - ep, H, mat, r_bas=0.003, r_haut=0.005, appui=0.003)
        rb = 0.34 * min(L, P)              # socle
        p.revolution([(0.0, 0.0), (rb - 0.004, 0.0), (rb, 0.004), (rb, 0.010), (rb - 0.012, 0.017), (0.05, 0.022),
                      (0.024, 0.026), (0.0, 0.026)], structure, n=32)
        p.cylindre(0, 0, 0.024, H - ep - 0.008, 0.016, structure, n=16)
        p.revolution([(0.0, H - ep - 0.012), (0.03, H - ep - 0.012), (0.075, H - ep - 0.002), (0.0, H - ep - 0.002)],
                     structure, n=16)
    else:
        _galette(p, _rect_arrondi(-L / 2, -P / 2, L / 2, P / 2, 0.01, seg=2), H - ep, H, mat, r_bas=0.003,
                 r_haut=0.005, appui=0.003)
        e = 0.018
        cx, cy = L / 2 - 0.02, P / 2 - 0.02
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx * (cx - e / 2), sy * (cy - e / 2)
                p.boite(x - e / 2, y - e / 2, 0.0, x + e / 2, y + e / 2, H - ep, structure, biseau=0.0015, segments=1)
        for z in (H - ep - e, 0.12):
            p.boite(-cx + e, -cy, z, cx - e, -cy + e, z + e, structure, biseau=0.0015, segments=1)
            p.boite(-cx + e, cy - e, z, cx - e, cy, z + e, structure, biseau=0.0015, segments=1)
            p.boite(-cx, -cy + e, z, -cx + e, cy - e, z + e, structure, biseau=0.0015, segments=1)
            p.boite(cx - e, -cy + e, z, cx, cy - e, z + e, structure, biseau=0.0015, segments=1)
        _galette(p, _rect_arrondi(-cx + e, -cy + e, cx - e, cy - e, 0.0), 0.12 + e, 0.12 + e + 0.014, bois,
                 r_haut=0.003, appui=0.003)
    return p.objet()


CATALOGUE = {
    "fauteuil_club": creer_fauteuil_club,
    "fauteuil_cabriolet": creer_fauteuil_cabriolet,
    "fauteuil_lounge": creer_fauteuil_lounge,
    "canape": creer_canape,
    "banquette_murale": creer_banquette_murale,
    "pouf": creer_pouf,
    "table_basse": creer_table_basse,
    "table_appoint": creer_table_appoint,
    "chauffeuse": creer_chauffeuse,
    "chauffeuse_angle": creer_chauffeuse_angle,
}

VARIANTES = [
    ("fauteuil_club", {}),
    ("fauteuil_club", {"revetement": "cuir_noir", "pieds": "bois_moyen"}),
    ("fauteuil_cabriolet", {}),
    ("fauteuil_cabriolet", {"tissu": "tissu_beige", "pieds": "bois_clair"}),
    ("fauteuil_lounge", {}),
    ("fauteuil_lounge", {"tissu": "tissu_bleu_marine", "structure": "chrome", "inclinaison": 26.0}),
    ("canape", {"places": 2}),
    ("canape", {"places": 3, "tissu": "tissu_gris", "pieds": "bois_fonce"}),
    ("canape", {"places": 4, "largeur": 2.60}),
    ("banquette_murale", {"largeur": 3.0}),
    ("banquette_murale", {"largeur": 1.2, "capitonnage": "cotes", "tissu": "cuir_brun", "joues": False}),
    ("pouf", {}),
    ("pouf", {"forme": "carre", "largeur": 0.45, "tissu": "cuir_brun"}),
    ("table_basse", {}),
    ("table_basse", {"forme": "ronde", "plateau": "marbre", "structure": "laiton", "bois": "bois_fonce"}),
    ("table_appoint", {}),
    ("table_appoint", {"forme": "carree", "plateau": "bois_fonce", "structure": "metal_noir"}),
    ("chauffeuse", {}),
    ("chauffeuse_angle", {}),
    ("chauffeuse_angle", {"cote": "droite", "tissu": "tissu_bleu"}),
]
