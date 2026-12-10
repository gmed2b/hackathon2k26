"""Salons fauteuils (pullman) et sièges d'attente du Mega Serena.

Objets :
- siege_pullman : fauteuil inclinable type ferry (coque, coussins, appui-tête avec têtière, accoudoirs à tablette
  escamotable, repose-jambes replié, poignée de maintien au dos, piétement en fonte d'aluminium sur poutre) ;
- rangee_pullman : 1 à 8 fauteuils côte à côte sur une poutre commune, accoudoirs partagés ;
- rangee_pullman_dos_a_dos : deux rangées adossées sur des pieds communs ;
- rangee_attente : sièges coques moulés sur poutre (hall d'embarquement, points de rassemblement).

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, assise tournée vers -Y, mètres.
Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le constructeur passe des
paramètres, il ne met jamais à l'échelle. Une largeur imposée fixe le nombre de places (on répète le
fauteuil au pas de 0,52 à 0,66 m, on ne l'étire pas) ; une profondeur trop courte redresse le dossier.

Cotes de référence : assise 0,45 m, manchettes 0,645 m (0,20 au-dessus de l'assise), profondeur d'assise
0,46 à 0,50 m, dossier incliné de 18° (pullman) ou 13° (attente), pas de 0,55 à 0,60 m par place,
hauteur hors tout 1,15 m (pullman) et 0,82 m (attente).
Budget : au plus 1 500 triangles par place.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
from mathutils import Vector
from construction import Piece, rot_x, rot_z, translation

ANGLE_LISSE = 50.0  # les congés à 2 segments (45°) restent lissés, les angles vifs du piétement non


# ------------------------------------------------------------------ géométrie 2D (profils en (y, z))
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
    """Remplace chaque sommet par un congé (arc de cercle) ; rayons et seg = un nombre ou une liste par sommet."""
    n = len(poly)
    if not isinstance(rayons, (list, tuple)):
        rayons = [rayons] * n
    segs = list(seg) if isinstance(seg, (list, tuple)) else [seg] * n
    res = []
    for i in range(n):
        P = _v(poly[i])
        r = rayons[i]
        seg = segs[i]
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


def _point_a(ligne, s_cum, s):
    """Point de la ligne à l'abscisse curviligne s."""
    s = max(0.0, min(s_cum[-1], s))
    for i in range(len(ligne) - 1):
        if s <= s_cum[i + 1] or i == len(ligne) - 2:
            l = s_cum[i + 1] - s_cum[i]
            t = 0.0 if l < 1e-9 else (s - s_cum[i]) / l
            a, b = _v(ligne[i]), _v(ligne[i + 1])
            q = a.lerp(b, t)
            return (q.x, q.y)


def _sous_ligne(ligne, s0, s1):
    """Morceau de ligne entre les abscisses s0 et s1."""
    s_cum = _abscisses(ligne)
    pts = [_point_a(ligne, s_cum, s0)]
    pts += [ligne[i] for i in range(len(ligne)) if s0 < s_cum[i] < s1]
    pts.append(_point_a(ligne, s_cum, s1))
    return _sans_doublons(pts, ferme=False)


def _etapes_arrondi(x0, x1, rayon, seg):
    """Sections (x, retrait) d'une extrusion selon X dont les deux bouts sont arrondis au rayon donné."""
    r = max(0.0, min(rayon, 0.45 * (x1 - x0)))
    if r < 1e-4:
        return [(x0, 0.0), (x1, 0.0)]
    th = [0.5 * math.pi * k / seg for k in range(seg + 1)]
    etapes = [(x0 + r * (1 - math.cos(t)), r * (1 - math.sin(t))) for t in th]
    etapes += [(x1 - r * (1 - math.cos(t)), r * (1 - math.sin(t))) for t in reversed(th)]
    return etapes


# ------------------------------------------------------------------ volumes
def _coussin(p, profil, x0, x1, rayon, mat, seg=2, transfo=None):
    """Profil fermé (y, z) extrudé selon X avec les deux bouts arrondis : coussins, manchettes, coques épaisses.
    Le rayon ne doit pas dépasser le plus petit congé convexe du profil."""
    prof = _ccw(profil)
    sections = [[(x, y, z) for y, z in _decaler(prof, d)] for x, d in _etapes_arrondi(x0, x1, rayon, seg)]
    p.loft(sections, mat, ferme=True, capuchons=True, transfo=transfo)


def _coque_mince(p, ligne, epaisseur, x0, x1, mat, rayon=0.0, seg=2, galbe=None, n_milieu=0, transfo=None):
    """Plaque mince (coque moulée, garniture, têtière) : ligne médiane ouverte [(y, z), ...] épaissie,
    extrudée selon X, coins arrondis dans le plan de la plaque.
    galbe(xr, y, z) -> (dy, dz) déforme les sections (xr de -1 à 1 sur la largeur)."""
    s_cum = _abscisses(ligne)
    L = s_cum[-1]
    etapes = _etapes_arrondi(x0, x1, min(rayon, 0.3 * L), seg)
    if n_milieu:
        g, d = etapes[:len(etapes) // 2], etapes[len(etapes) // 2:]
        xa, xb = g[-1][0], d[0][0]
        etapes = g + [(xa + (xb - xa) * k / (n_milieu + 1), 0.0) for k in range(1, n_milieu + 1)] + d
    sections = []
    for x, rogne in etapes:
        # même nombre de points partout : abscisses proportionnelles sur la ligne rognée aux deux bouts
        c = [_point_a(ligne, s_cum, rogne + si * (L - 2 * rogne) / L) for si in s_cum]
        if galbe:
            xr = 2 * (x - x0) / (x1 - x0) - 1
            c = [(y + dy, z + dz) for (y, z), (dy, dz) in zip(c, [galbe(xr, y, z) for y, z in c])]
        ext, inte = [], []
        n = len(c)
        for i in range(n):
            t = (_v(c[min(n - 1, i + 1)]) - _v(c[max(0, i - 1)])).normalized()
            nrm = Vector((-t.y, t.x)) * (epaisseur / 2)
            ext.append((x, c[i][0] + nrm.x, c[i][1] + nrm.y))
            inte.append((x, c[i][0] - nrm.x, c[i][1] - nrm.y))
        sections.append(ext + list(reversed(inte)))
    p.loft(sections, mat, ferme=True, capuchons=True, transfo=transfo)


def _indices_pieds(n):
    """Accoudoirs (0 à n) sous lesquels on pose un pied : jamais plus de trois places entre deux pieds."""
    if n == 1:
        return [0, 1]
    if n % 2 == 0:
        return list(range(0, n + 1, 2))
    return [0] + list(range(3, n + 1, 2))


def _disposition(places, largeur, marge, pas_nominal, pas_min, pas_max, fixe=False):
    """Nombre de places et pas pour une largeur imposée (marge = ce qui dépasse des places : accoudoirs d'about).
    On répète le module au lieu de l'étirer : si le pas sort de [pas_min, pas_max], on ajoute ou on retire des
    places ; s'il reste trop grand (une seule place dans une large empreinte), la rangée est centrée.
    places=None : 3 places sans largeur imposée, sinon autant que la largeur en contient au pas nominal ;
    un nombre de places donné (compté sur le plan) est tenu jusqu'à 0,06 m sous le pas mini (sièges plus serrés).
    Renvoie (places, pas, largeur réellement occupée)."""
    if largeur is None:
        n = max(1, int(places or 3))
        return n, pas_nominal, n * pas_nominal + marge
    utile = largeur - marge
    n = max(1, int(places)) if places else max(1, round(utile / pas_nominal))
    if not fixe:
        mini = pas_min - 0.06 if places else pas_min
        if utile / n > pas_max:
            n = math.ceil(utile / pas_max - 1e-9)
        if n > 1 and utile / n < mini:
            n = max(1, math.floor(utile / pas_min + 1e-9))
    pas = min(pas_max, utile / n)
    return n, pas, n * pas + marge


# ------------------------------------------------------------------ fauteuil pullman
AW = 0.056            # largeur d'un accoudoir (coffre à tablette + manchette)
Z_ASSISE = 0.45       # dessus du coussin d'assise, à l'avant
E_ASSISE = 0.10       # épaisseur du coussin d'assise
PENTE_ASSISE = 5.0    # degrés, l'arrière de l'assise plus bas que l'avant
Z_POUTRE = 0.21       # axe de la poutre porteuse
R_POUTRE = 0.032
Z_PIVOT = 0.37        # base du dossier (origine du repère local du dossier)
Z_ACCOUDOIR = 0.645   # dessus des manchettes
INCL_REF = 18.0       # inclinaison qui fixe la longueur du dossier (incliner ne l'allonge pas)
H_TETE = 0.25         # hauteur de l'appui-tête


def _pied_pullman(p, x, yb, y_min, y_max, mat):
    """Pied en fonte d'aluminium : semelle avant-arrière et collier qui enserre la poutre."""
    ya, yr = max(yb - 0.26, y_min), min(yb + 0.23, y_max)
    zc = Z_POUTRE + R_POUTRE + 0.01
    profil = _arrondir([(ya, 0.0), (yr, 0.0), (yr, 0.025), (yb + 0.042, 0.12), (yb + 0.042, zc),
                        (yb - 0.042, zc), (yb - 0.042, 0.12), (ya, 0.025)],
                       [0, 0, 0, 0.09, 0.025, 0.025, 0.09, 0], seg=2)
    p.extrusion_profil(profil, x - 0.016, x + 0.016, mat)


def _pied_double(p, x, ya, yb, y_min, y_max, mat):
    """Pied commun à deux rangées adossées (poutres en ya < yb) : deux semelles reliées par une arche."""
    pa, pb = max(ya - 0.25, y_min), min(yb + 0.25, y_max)
    zc = Z_POUTRE + R_POUTRE + 0.01
    profil = _arrondir([(pa, 0.0), (ya + 0.07, 0.0), (ya + 0.12, 0.08), (yb - 0.12, 0.08), (yb - 0.07, 0.0),
                        (pb, 0.0), (pb, 0.025), (yb + 0.042, 0.12), (yb + 0.042, zc), (yb - 0.042, zc),
                        (yb - 0.10, 0.165), (ya + 0.10, 0.165), (ya + 0.042, zc), (ya - 0.042, zc),
                        (ya - 0.042, 0.12), (pa, 0.025)],
                       [0, 0, 0.05, 0.05, 0, 0, 0, 0.08, 0.025, 0.02, 0.04, 0.04, 0.02, 0.025, 0.08, 0], seg=2)
    p.extrusion_profil(profil, x - 0.016, x + 0.016, mat)


def _dossier(H, inclinaison, poignee):
    """Longueur du dossier (repère local) et son débord vers l'arrière depuis le pivot, pour une inclinaison."""
    a = math.radians(inclinaison)

    def longueur(ang):
        return (H - Z_PIVOT - 0.10 * math.sin(ang)) / math.cos(ang)
    Ld = min(longueur(math.radians(INCL_REF)), longueur(a))
    arriere = [(0.035, Ld), (0.056, 0.35 * Ld), (0.068, 0.36)] + ([(0.082, Ld - 0.062)] if poignee else [])
    return Ld, max(yl * math.cos(a) + zl * math.sin(a) for yl, zl in arriere)


def _rangee_pullman(p, n, pas, profondeur, hauteur, inclinaison, repose_jambes, tablette_ouverte,
                    tissu, coque, accoudoir, manchette, structure, tetiere, poignee, pieds=True):
    """Ajoute à la Piece une rangée de n fauteuils pullman au pas donné, centrée en X ;
    renvoie les cotes utiles (poutre, accoudoirs)."""
    L, P = n * pas + AW, profondeur
    H = max(0.95, hauteur)
    x_acc = [-L / 2 + AW / 2 + i * pas for i in range(n + 1)]
    x_sie = [(x_acc[i] + x_acc[i + 1]) / 2 for i in range(n)]

    # ---- dossier : repère local (y_l vers l'arrière de la coque, z_l le long du dossier) tourné de l'inclinaison ;
    # si l'empreinte est trop courte pour l'inclinaison demandée (assise d'au moins 0,30 m), on redresse le dossier
    while inclinaison > 8 and P - 0.003 - _dossier(H, inclinaison, poignee)[1] - 0.03 - 0.05 < 0.30:
        inclinaison -= 1.0
    a = math.radians(inclinaison)
    sa, ca = math.sin(a), math.cos(a)
    Ld, debord = _dossier(H, inclinaison, poignee)
    h_tete = min(H_TETE, 0.32 * Ld)
    Lc = Ld - h_tete
    y_piv = P / 2 - 0.003 - debord
    M_dos = translation(0, y_piv, Z_PIVOT) @ rot_x(-inclinaison)

    def y_coque(z, yl=-0.03):
        """Ordonnée de la face avant de la coque de dossier à la hauteur z."""
        zl = (z - Z_PIVOT + yl * sa) / ca
        return y_piv + yl * ca + zl * sa

    # ---- assise
    y_ar = y_piv - 0.03
    prof_assise = max(0.30, min(0.50, y_ar - (-P / 2 + 0.05)))
    y_av = y_ar - prof_assise
    z_base = Z_ASSISE - E_ASSISE
    T_ass = rot_x(-PENTE_ASSISE, (0, y_av, z_base))
    profil_assise = _arrondir([(y_av, z_base), (y_ar, z_base), (y_ar, Z_ASSISE - 0.012),
                               ((y_av + y_ar) / 2, Z_ASSISE + 0.004), (y_av, Z_ASSISE)],
                              [0.03, 0.03, 0.035, 0.25, 0.05], seg=[1, 1, 2, 2, 2])
    yb = (y_av + y_ar) / 2 + 0.02  # poutre sous le centre de gravité

    # ---- repose-jambes : charnière sous le nez de l'assise ; 0 = replié (légèrement rentré), jusqu'à 75° = déplié
    hy, hz = y_av + 0.03, z_base - 0.005
    th = float(repose_jambes) if repose_jambes > 0 else -5.0
    while th > 0 and hy - 0.052 * math.cos(math.radians(th)) - 0.275 * math.sin(math.radians(th)) < -P / 2 + 0.004:
        th -= 1.0  # on n'ouvre pas plus que l'empreinte ne le permet
    M_rj = translation(0, hy, hz) @ rot_x(-th)
    profil_rj = _arrondir([(-0.052, -0.275), (-0.012, -0.275), (-0.012, -0.012), (-0.052, -0.012)], 0.016,
                          seg=[2, 1, 1, 2])

    # ---- profils du dossier (repère local)
    profil_coque = _arrondir([(-0.03, -0.03), (0.03, -0.03), (0.056, 0.35 * Ld), (0.05, 0.72 * Ld),
                              (0.035, Ld), (-0.03, Ld)], [0.02, 0.02, 0, 0, 0.05, 0.02], seg=2)
    # coussin de dossier : soutien lombaire au tiers bas, puis creux des omoplates (cotes proportionnelles)
    profil_dos = _arrondir([(-0.025, 0.01), (-0.06, 0.02), (-0.118, 0.335 * Lc), (-0.10, 0.67 * Lc),
                            (-0.088, Lc - 0.01), (-0.025, Lc)], [0.02, 0.03, 0.12, 0.15, 0.035, 0.02],
                           seg=[1, 1, 2, 2, 2, 1])
    tete = [(-0.115, Lc + 0.012), (-0.128, Ld - 0.06), (-0.10, Ld - 0.004), (-0.025, Ld - 0.004), (-0.025, Lc + 0.008)]
    profil_tete = _arrondir(tete, [0.03, 0.05, 0.04, 0.02, 0.02], seg=[2, 2, 2, 1, 1])
    # têtière : housse blanche posée sur l'avant et le dessus de l'appui-tête
    f = (0.07 - 0.012) / (Ld - 0.06 - Lc - 0.012)
    debut = (tete[0][0] + f * (tete[1][0] - tete[0][0]), Lc + 0.07)
    ligne_tetiere = _decaler_ligne(_arrondir([debut, tete[1], tete[2], (-0.05, Ld - 0.004)],
                                             [0, 0.05, 0.04, 0], seg=2, ferme=False), 0.0045)
    # poignée de maintien (mer formée) : anse chromée en haut du dos
    anse = _arrondir([(-0.075, 0.02), (-0.075, 0.07), (0.075, 0.07), (0.075, 0.02)], 0.022, seg=1, ferme=False)

    largeur_coque = pas - 0.012
    largeur_coussin = pas - AW - 0.008
    for i, xs in enumerate(x_sie):
        # assise : coussin galbé, plateau porteur
        _coussin(p, profil_assise, xs - largeur_coussin / 2, xs + largeur_coussin / 2, 0.03, tissu, transfo=T_ass)
        p.boite(xs - pas / 2 + 0.011, y_av + 0.03, z_base - 0.022, xs + pas / 2 - 0.011, y_ar - 0.01, z_base - 0.002,
                accoudoir, transfo=T_ass)
        # repose-jambes : garniture + dos de coque
        _coussin(p, profil_rj, xs - largeur_coussin / 2 + 0.015, xs + largeur_coussin / 2 - 0.015, 0.016, tissu,
                 seg=1, transfo=M_rj)
        p.boite(xs - largeur_coussin / 2 + 0.03, -0.014, -0.262, xs + largeur_coussin / 2 - 0.03, -0.004, -0.025,
                coque, transfo=M_rj)
        # dossier : coque, coussin galbé, appui-tête, têtière
        _coussin(p, profil_coque, xs - largeur_coque / 2, xs + largeur_coque / 2, 0.02, coque, seg=1, transfo=M_dos)
        lc = largeur_coque - 0.044
        _coussin(p, profil_dos, xs - lc / 2, xs + lc / 2, 0.02, tissu, transfo=M_dos)
        _coussin(p, profil_tete, xs - lc / 2, xs + lc / 2, 0.02, tissu, transfo=M_dos)
        if tetiere:
            lt = min(0.36, lc - 0.06)
            _coque_mince(p, ligne_tetiere, 0.004, xs - lt / 2, xs + lt / 2, "literie_blanche", transfo=M_dos)
        # dos : vide-poche et poignée
        p.boite(xs - 0.36 * largeur_coque, 0.03, 0.10, xs + 0.36 * largeur_coque, 0.068, min(0.36, 0.67 * Lc),
                accoudoir, biseau=0.008, segments=1, transfo=M_dos)
        if poignee:
            pts = [(xs + u, v, Ld - 0.062 - (0.07 - v) * 0.3) for u, v in anse]
            p.tube(pts, 0.011, "chrome", n=6, transfo=M_dos)
        # tablette sortie de l'accoudoir droit (côté -X pour la personne assise)
        if tablette_ouverte:
            xa = x_acc[i] + AW / 2 + 0.012
            xt = min(0.38, pas - AW - 0.04)
            p.boite(xa, y_av - 0.03, 0.70, xa + xt, y_av + 0.22, 0.716, "stratifie_gris", biseau=0.005, segments=1)
            p.boite(x_acc[i] - 0.01, y_av + 0.05, Z_ACCOUDOIR - 0.01, x_acc[i] + 0.01, y_av + 0.07, 0.70, "aluminium")
            p.boite(x_acc[i] - 0.01, y_av + 0.05, 0.686, xa + 0.06, y_av + 0.07, 0.70, "aluminium")

    # ---- accoudoirs partagés : joue porteuse, coffre à tablette, manchette rembourrée
    y_cof = min(y_coque(0.475) - 0.006, y_ar)
    y_man = y_coque(Z_ACCOUDOIR) - 0.006
    joue = _arrondir([(yb - 0.05, Z_POUTRE - 0.035), (yb + 0.05, Z_POUTRE - 0.035), (y_cof, 0.40), (y_cof, 0.475),
                      (y_av + 0.06, 0.475), (y_av + 0.09, 0.40), (yb - 0.05, Z_POUTRE + 0.08)],
                     [0.015, 0.015, 0, 0, 0, 0, 0.05], seg=2)
    # manchette : congés à 2 segments sur le dessus (visibles), à 1 segment dessous
    profil_man = _arrondir([(y_av + 0.02, Z_ACCOUDOIR - 0.042), (y_man, Z_ACCOUDOIR - 0.042),
                            (y_man, Z_ACCOUDOIR), (y_av + 0.02, Z_ACCOUDOIR)], 0.016, seg=[1, 1, 2, 2])
    for xa in x_acc:
        p.extrusion_profil(joue, xa - 0.012, xa + 0.012, accoudoir)
        p.boite(xa - AW / 2 + 0.003, y_av + 0.035, 0.475, xa + AW / 2 - 0.003, y_cof, Z_ACCOUDOIR - 0.04, accoudoir,
                biseau=0.006, segments=1)
        p.boite(xa - 0.012, y_av + 0.03, 0.55, xa + 0.012, y_av + 0.036, 0.585, "aluminium")  # tirette de tablette
        _coussin(p, profil_man, xa - AW / 2, xa + AW / 2, 0.014, manchette, seg=1)

    # ---- poutre porteuse et pieds
    p.cylindre_axe((x_acc[0], yb, Z_POUTRE), (x_acc[-1], yb, Z_POUTRE), R_POUTRE, structure, n=10)
    if pieds:
        for i in _indices_pieds(n):
            _pied_pullman(p, x_acc[i], yb, -P / 2 + 0.004, P / 2 - 0.004, structure)
    return {"yb": yb, "x_acc": x_acc}


PAS_PULLMAN = (0.58, 0.52, 0.66)  # pas par place : nominal, mini, maxi (m)


def creer_rangee_pullman(places=None, largeur=None, profondeur=0.88, hauteur=1.15, inclinaison=18.0,
                         repose_jambes=0.0, tablette_ouverte=False, tissu="tissu_bleu_marine",
                         coque="plastique_gris", accoudoir="plastique_noir", manchette="cuir_noir",
                         structure="aluminium", tetiere=True, poignee=True):
    """Rangée de fauteuils pullman sur poutre commune, accoudoirs partagés.
    places : 1 à 8 en usage courant (None : 3, ou autant que la largeur imposée en contient au pas de 0,58 m) ;
    largeur : totale imposée (défaut 0,58 m par place + un accoudoir). Le pas reste entre 0,52 et 0,66 m :
    une largeur incompatible avec places ajoute ou retire des fauteuils, elle ne les étire jamais ;
    profondeur : empreinte d'une rangée, dossier compris (0,80 à 0,95 m ; 1,25 m pour déplier le repose-jambes) ;
    hauteur : hors tout, 0,95 m au moins ; inclinaison : dossier en degrés depuis la verticale (18 à 35,
    redressé si la profondeur ne suffit pas) ; repose_jambes : 0 replié, jusqu'à 75 déplié (limité par la
    profondeur) ; tablette_ouverte : tablettes sorties des accoudoirs."""
    n, pas, _ = _disposition(places, largeur, AW, *PAS_PULLMAN)
    p = Piece(f"Rangée pullman {n} places" if n > 1 else "Siège pullman", angle_lisse=ANGLE_LISSE)
    _rangee_pullman(p, n, pas, profondeur, hauteur, inclinaison, repose_jambes, tablette_ouverte,
                    tissu, coque, accoudoir, manchette, structure, tetiere, poignee)
    return p.objet()


def creer_siege_pullman(largeur=0.64, profondeur=0.88, hauteur=1.15, inclinaison=18.0, repose_jambes=0.0,
                        tablette_ouverte=False, tissu="tissu_bleu_marine", coque="plastique_gris",
                        accoudoir="plastique_noir", manchette="cuir_noir", structure="aluminium", tetiere=True,
                        poignee=True):
    """Fauteuil pullman seul : coque, coussins, appui-tête à têtière, deux accoudoirs à tablette, repose-jambes,
    deux pieds. Au-delà de 0,72 m de largeur, le fauteuil garde sa taille et se centre dans l'empreinte.
    Mêmes réglages que rangee_pullman."""
    n, pas, _ = _disposition(1, largeur, AW, PAS_PULLMAN[0], PAS_PULLMAN[1], PAS_PULLMAN[2], fixe=True)
    p = Piece("Siège pullman", angle_lisse=ANGLE_LISSE)
    _rangee_pullman(p, 1, pas, profondeur, hauteur, inclinaison, repose_jambes, tablette_ouverte,
                    tissu, coque, accoudoir, manchette, structure, tetiere, poignee)
    return p.objet()


def creer_rangee_pullman_dos_a_dos(places=None, largeur=None, profondeur=1.74, hauteur=1.15, jeu=0.03,
                                   inclinaison=18.0, tissu="tissu_bleu_marine", coque="plastique_gris",
                                   accoudoir="plastique_noir", manchette="cuir_noir", structure="aluminium",
                                   tetiere=True, poignee=False):
    """Deux rangées pullman adossées (îlot central d'un salon) sur des pieds communs à double semelle.
    places : par rangée (même règle que rangee_pullman) ; profondeur : empreinte totale des deux rangées ;
    jeu : espace entre les sommets des deux dossiers. La rangée tournée vers -Y est la « face avant »."""
    n, pas, _ = _disposition(places, largeur, AW, *PAS_PULLMAN)
    pr = (profondeur - jeu) / 2
    p = Piece(f"Rangées pullman dos à dos 2 x {n} places", angle_lisse=ANGLE_LISSE)
    rangee = Piece("rangée", angle_lisse=ANGLE_LISSE)
    info = _rangee_pullman(rangee, n, pas, pr, hauteur, inclinaison, 0.0, False, tissu, coque, accoudoir,
                           manchette, structure, tetiere, poignee, pieds=False)
    dy = jeu / 2 + pr / 2
    p.ajouter(rangee, translation(0, -dy, 0))
    p.ajouter(rangee, translation(0, dy, 0) @ rot_z(180))
    rangee.bm.free()
    ya = -dy + info["yb"]
    for i in _indices_pieds(n):
        _pied_double(p, info["x_acc"][i], ya, -ya, -profondeur / 2 + 0.004, profondeur / 2 - 0.004, structure)
    return p.objet()


# ------------------------------------------------------------------ sièges d'attente sur poutre
PAS_ATTENTE = (0.60, 0.50, 0.68)  # pas par place : nominal, mini, maxi (m)


def creer_rangee_attente(places=None, largeur=None, profondeur=0.64, hauteur=0.82, coque="plastique_gris",
                         coussins=False, tissu="tissu_bleu_marine", accoudoirs=True, structure="inox_brosse"):
    """Sièges coques moulés (polypropylène 9 mm) sur poutre, pieds en T, accoudoirs entre les places.
    places : None = 4, ou autant que la largeur imposée en contient au pas de 0,60 m ;
    largeur : totale (défaut 0,60 m par place ; le pas reste entre 0,50 et 0,68 m, on ajoute des places
    plutôt que d'étirer) ; hauteur : hors tout, 0,70 m au moins ; coussins : garniture tissu sur l'assise
    et le dossier."""
    m = 0.026 if accoudoirs else 0.035
    if largeur is None:
        largeur = PAS_ATTENTE[0] * max(1, int(places or 4))
    n, pas, L = _disposition(places, largeur, 2 * m, *PAS_ATTENTE)
    P, H = profondeur, max(0.70, hauteur)
    x_lim = [-L / 2 + m + i * pas for i in range(n + 1)]
    x_sie = [(x_lim[i] + x_lim[i + 1]) / 2 for i in range(n)]
    ws = pas - (0.075 if accoudoirs else 0.03)
    p = Piece(f"Rangée attente {n} places" if n > 1 else "Siège d'attente", angle_lisse=ANGLE_LISSE)

    # ---- coque : ligne médiane du profil, du nez d'assise au haut du dossier ;
    # l'encombrement en Y compte l'épaisseur et le galbe du dossier (0,018 m vers l'arrière)
    a = math.radians(13.0)
    e = 0.009
    z_creux = 0.425
    recul = (H - z_creux) * math.tan(a)
    prof = max(0.30, min(0.46, P - 0.006 - e - 0.018 - recul))
    yf = -(prof + recul + 0.018) / 2
    ys = yf + prof
    ligne = _arrondir([(yf + 0.015, 0.40), (yf, 0.442), (yf + 0.07, 0.455), (ys, z_creux),
                       (ys + (0.60 - z_creux) * math.tan(a) - 0.012, 0.60), (ys + recul, H - 0.004)],
                      [0, 0.02, 0.06, 0.10, 0.15, 0], seg=[2, 2, 2, 3, 3, 2], ferme=False)

    def galbe(xr, y, z):
        k = 1 - xr * xr
        dos = max(0.0, min(1.0, (z - 0.48) / 0.12))
        assise = max(0.0, min(1.0, (y - yf - 0.04) / 0.06)) * (1 - dos)
        return (0.018 * k * dos, -0.008 * k * assise)

    # hauteur du dessous de l'assise (au milieu de la largeur) pour caler la console
    def z_dessous(y):
        y0, z0, y1, z1 = yf + 0.07, 0.455, ys, z_creux
        return z0 + (z1 - z0) * (y - y0) / (y1 - y0) - e / 2 - 0.008

    yb = (yf + ys) / 2 + 0.04
    z_pt = 0.35  # dessus de la poutre
    s_lim = _abscisses(ligne)
    garniture = None
    if coussins:
        # la garniture commence juste derrière le nez d'assise (fin du congé avant) et s'arrête sous le haut du dossier
        s_nez = next(s for s, q in zip(s_lim, ligne) if q[0] >= yf + 0.02 and q[1] >= 0.44)
        garniture = _decaler_ligne(_sous_ligne(ligne, s_nez + 0.012, s_lim[-1] - 0.045), e / 2 + 0.014)
        rg = (ws - 0.05) / ws  # la garniture suit le galbe de la coque sous elle

        def galbe_garniture(xr, y, z):
            return galbe(xr * rg, y, z)
    for xs in x_sie:
        _coque_mince(p, ligne, e, xs - ws / 2, xs + ws / 2, coque, rayon=0.05, galbe=galbe, n_milieu=3)
        if coussins:
            _coque_mince(p, garniture, 0.028, xs - ws / 2 + 0.025, xs + ws / 2 - 0.025, tissu, rayon=0.035,
                         galbe=galbe_garniture, n_milieu=1)
        # console d'assise : relie la poutre au dessous de la coque
        y0, y1 = yb - 0.07, yb + 0.07
        p.extrusion_profil([(y0, z_pt - 0.005), (y1, z_pt - 0.005), (y1, z_dessous(y1)), (y0, z_dessous(y0))],
                           xs - 0.09, xs + 0.09, "metal_noir")

    # ---- poutre rectangulaire 100 x 50
    p.boite(x_lim[0] - 0.02 if not accoudoirs else x_lim[0], yb - 0.05, z_pt - 0.05,
            x_lim[-1] + 0.02 if not accoudoirs else x_lim[-1], yb + 0.05, z_pt, structure, biseau=0.008, segments=2)

    # ---- accoudoirs : bras cintré en métal et manchette noire
    if accoudoirs:
        bras = _arrondir([(yb - 0.03, z_pt - 0.01), (yb + 0.03, z_pt - 0.01), (yb + 0.035, 0.47),
                          (yf + 0.20, 0.607), (yf + 0.12, 0.607), (yb - 0.025, 0.46)],
                         [0, 0, 0.12, 0.02, 0.02, 0.12], seg=2)
        manchette = _arrondir([(yf + 0.05, 0.605), (ys + 0.01, 0.605), (ys + 0.01, 0.635), (yf + 0.05, 0.635)],
                              0.014, seg=[1, 1, 2, 2])
        for xa in x_lim:
            p.extrusion_profil(bras, xa - 0.012, xa + 0.012, structure)
            _coussin(p, manchette, xa - 0.025, xa + 0.025, 0.012, "plastique_noir", seg=1)

    # ---- pieds en T : semelle avec patins, fût jusqu'à la poutre
    ya, yr = max(yb - 0.25, -P / 2 + 0.005), min(yb + 0.25, P / 2 - 0.005)
    semelle = _arrondir([(ya, 0.008), (yr, 0.008), (yr, 0.03), (yb + 0.05, 0.065), (yb - 0.05, 0.065), (ya, 0.03)],
                        [0, 0, 0.012, 0.06, 0.06, 0.012], seg=2)
    for i in _indices_pieds(n):
        x = max(-L / 2 + 0.031, min(L / 2 - 0.031, x_lim[i]))
        p.extrusion_profil(semelle, x - 0.03, x + 0.03, structure)
        p.boite(x - 0.024, yb - 0.035, 0.06, x + 0.024, yb + 0.035, z_pt - 0.05, structure)
        for y0 in (ya + 0.005, yr - 0.065):
            p.boite(x - 0.026, y0, 0.0, x + 0.026, y0 + 0.06, 0.008, "caoutchouc_noir")
    return p.objet()


CATALOGUE = {
    "siege_pullman": creer_siege_pullman,
    "rangee_pullman": creer_rangee_pullman,
    "rangee_pullman_dos_a_dos": creer_rangee_pullman_dos_a_dos,
    "rangee_attente": creer_rangee_attente,
}

VARIANTES = [
    ("siege_pullman", {}),
    ("siege_pullman", {"inclinaison": 32.0, "repose_jambes": 70.0, "tablette_ouverte": True, "profondeur": 1.25,
                       "tissu": "tissu_gris"}),
    ("rangee_pullman", {"places": 3}),
    ("rangee_pullman", {"largeur": 2.95, "tissu": "tissu_bleu", "coque": "plastique_blanc"}),  # 5 places déduites
    ("rangee_pullman_dos_a_dos", {"places": 3}),
    ("rangee_attente", {"places": 4}),
    ("rangee_attente", {"places": 3, "coussins": True, "coque": "plastique_noir"}),
    ("rangee_attente", {"places": 5, "accoudoirs": False, "coque": "plastique_blanc", "structure": "aluminium"}),
]
