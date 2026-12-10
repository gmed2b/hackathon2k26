"""Mobilier et équipements des ponts extérieurs du Mega Serena (pont soleil, piscine, promenades).

Objets :
- transat : bain de soleil réglable, cadre en profilés d'aluminium, toile tendue (textilène), béquille sur
  crémaillère, roues à la tête, matelas en option ;
- chaise_longue_bois : bain de soleil en teck massif à lattes, dossier réglable sur crémaillère, roues ;
- table_exterieure : table de terrasse ronde (ou ovale) ou carrée en aluminium, pied central à croisillon ou
  quatre pieds, plateau plein ou à lames ;
- chaise_exterieure : chaise de terrasse empilable, tube d'aluminium Ø 22 mm et lames de résine, accoudoirs en option ;
- parasol : mât central, toile à 8 pans avec lambrequin et cheminée, baleines et jambes de force, ouvert ou
  fermé (toile plissée et sanglée), sur dalle lestée ;
- banc_pont : banc de pont à lattes de teck sur piètements en plat d'inox, longueur libre de 0,6 à 12 m ;
- jardiniere : bac habillé de teck (ou de métal), terre et végétation stylisée (buis, haie taillée, graminées, olivier) ;
- piscine : bassin carrelé posé sur le pont (une piscine de navire ne peut pas être creusée dans le pont),
  margelle en pierre à nez arrondi, plage en teck calfaté, escalier d'accès, garde-corps vitré, échelles inox,
  eau 0,15 m sous la margelle ;
- jacuzzi : spa circulaire habillé de teck, coque acrylique à banquette, buses, marches et main courante, eau ;
- douche_exterieure : colonne de douche inox, pomme de pluie, douche de pieds, caillebotis en teck ou receveur ;
- poubelle_tri : borne de tri sélectif à 1 à 4 flux (bandeaux de couleur, ouverture adaptée à chaque flux) ;
- abri_fumeurs : abri ouvert sur l'avant, poteaux, toit en verre fumé, parois vitrées, banc en teck, cendriers.

Conventions : origine au centre de l'empreinte au sol, Z = 0 au sol, face avant (où l'on s'assoit, où l'on se
présente) vers -Y, mètres. Tout tient dans [-largeur/2, largeur/2] x [-profondeur/2, profondeur/2] : le
constructeur passe des paramètres, il ne met jamais à l'échelle. Les bains de soleil ont la tête (dossier) en +Y
et les pieds en -Y.

Cotes de référence : bain de soleil 1,95 à 2,00 x 0,66 à 0,70 m, couchage à 0,34 à 0,36 m, dossier de 0,80 m ;
assise 0,45 m, profondeur d'assise 0,40 à 0,45 m ; plateau de table 0,74 m ; parasol Ø 3 m, 2,70 m hors tout,
lambrequin à 1,85 m ; garde-corps 1,05 m (main courante) ; marche 0,18 m / giron 0,28 m ; eau 0,15 m sous la
margelle ; spa de 0,90 m de haut, banquette 0,45 m sous le bord ; colonne de douche 2,30 m.
Budgets : sièges et bains de soleil <= 1 500 triangles, mobilier moyen <= 4 000, piscine, jacuzzi et abri <= 15 000.
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import math
import random
from mathutils import Matrix, Vector
from construction import Piece, rot_x, rot_z, translation

ANGLE_LISSE = 40.0  # les chanfreins à 45° restent vifs (lattes nettes), les cylindres à 16 pans sont lissés


# ------------------------------------------------------------------ géométrie 2D
def _v(p):
    return Vector((p[0], p[1]))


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


def _coudes(pts, rayons, seg=3):
    """Polyligne 3D dont chaque sommet intérieur devient un coude cintré (courbe de Bézier du second degré) :
    rayons = recul du coude de part et d'autre du sommet (un nombre ou une liste par sommet)."""
    P = [Vector(q) for q in pts]
    if not isinstance(rayons, (list, tuple)):
        rayons = [rayons] * len(P)
    res = [P[0]]
    for i in range(1, len(P) - 1):
        A, B, C = P[i - 1], P[i], P[i + 1]
        d1, d2 = A - B, C - B
        t = min(rayons[i], 0.45 * d1.length, 0.45 * d2.length)
        if t <= 1e-4:
            res.append(B)
            continue
        T1, T2 = B + d1.normalized() * t, B + d2.normalized() * t
        for k in range(seg + 1):
            u = k / seg
            res.append((1 - u) ** 2 * T1 + 2 * (1 - u) * u * B + u ** 2 * T2)
    res.append(P[-1])
    return [tuple(q) for q in res]


def _tube(p, points, r, mat, n=10, capuchons=True):
    """Tube ouvert le long d'une polyligne 3D, repère transporté d'un anneau à l'autre (aucune torsion, même quand
    le tube passe de la verticale à l'horizontale) ; n = 10 pans pour rester lisse."""
    P = []
    for q in points:
        q = Vector(q)
        if not P or (q - P[-1]).length > 1e-5:
            P.append(q)
    if len(P) < 2:
        return
    T = []
    for i in range(len(P)):
        if i == 0:
            t = P[1] - P[0]
        elif i == len(P) - 1:
            t = P[-1] - P[-2]
        else:
            t = (P[i] - P[i - 1]).normalized() + (P[i + 1] - P[i]).normalized()
            if t.length < 1e-6:
                t = P[i + 1] - P[i]
        T.append(t.normalized())
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    u = T[0].cross(ref).normalized()
    sections = []
    for i in range(len(P)):
        if i > 0:
            u = T[i - 1].rotation_difference(T[i]) @ u
            u = (u - u.dot(T[i]) * T[i]).normalized()
        v = T[i].cross(u).normalized()
        sections.append([P[i] + r * (math.cos(2 * math.pi * j / n) * u + math.sin(2 * math.pi * j / n) * v) for j in range(n)])
    p.loft(sections, mat, ferme=True, capuchons=capuchons)


def _arc(cy, cz, r, a0, a1, n):
    """Points (y, z) d'un arc de cercle de a0 à a1 degrés."""
    return [(cy + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * k / n)))
            for k in range(n + 1)]


# ------------------------------------------------------------------ éléments de construction
def _profil_latte(y0, y1, z0, z1, c, tout):
    c = max(0.0, min(c, 0.45 * (y1 - y0), 0.45 * (z1 - z0)))
    if c <= 0:
        return [(y0, z0), (y1, z0), (y1, z1), (y0, z1)]
    if tout:
        return [(y0 + c, z0), (y1 - c, z0), (y1, z0 + c), (y1, z1 - c), (y1 - c, z1), (y0 + c, z1), (y0, z1 - c), (y0, z0 + c)]
    return [(y0, z0), (y1, z0), (y1, z1 - c), (y1 - c, z1), (y0 + c, z1), (y0, z1 - c)]


def _latte_x(p, x0, x1, y0, y1, z0, z1, mat, c=0.004, tout=False, transfo=None):
    """Latte (bois, résine, plat) couchée le long de X, arêtes du dessus chanfreinées (toutes si tout=True).
    20 à 28 triangles quelle que soit sa longueur."""
    p.extrusion_profil(_profil_latte(y0, y1, z0, z1, c, tout), x0, x1, mat, transfo=transfo)


def _latte_y(p, y0, y1, x0, x1, z0, z1, mat, c=0.004, tout=False, transfo=None):
    """Même latte couchée le long de Y."""
    prof = [(-u, z) for u, z in _profil_latte(x0, x1, z0, z1, c, tout)]
    t = rot_z(90) if transfo is None else transfo @ rot_z(90)
    p.extrusion_profil(prof, y0, y1, mat, transfo=t)


def _barre(p, a, b, e, x0, x1, mat, biseau=0.0, transfo=None):
    """Plat de section rectangulaire dans le plan YZ, de a = (y, z) à b = (y, z), largeur e, de x0 à x1."""
    A, B = Vector(a), Vector(b)
    t = (B - A).normalized()
    n = Vector((-t.y, t.x)) * (e / 2)
    p.extrusion_profil([tuple(A - n), tuple(B - n), tuple(B + n), tuple(A + n)], x0, x1, mat, biseau=biseau,
                       segments=1, transfo=transfo)


def _roue(p, x0, x1, y, r, pneu="caoutchouc_noir", moyeu="plastique_gris", n=12):
    """Roue d'axe X entre x0 et x1, posée au sol (centre à z = r), moyeu en relief."""
    p.cylindre_axe((x0, y, r), (x1, y, r), r, pneu, n=n)
    d = 0.15 * abs(x1 - x0)
    p.cylindre_axe((min(x0, x1) - d, y, r), (max(x0, x1) + d, y, r), 0.42 * r, moyeu, n=n // 2)


def _touffe(p, cx, cy, cz, rx, ry, rz, mat, rnd, n=10, anneaux=6, relief=0.12, lisse=True):
    """Masse végétale stylisée : ellipsoïde bosselé à facettes (feuillage taillé, buisson, houppier)."""
    phis = [0.06] + [j / anneaux for j in range(1, anneaux)] + [0.94]
    sections = []
    for j, ph in enumerate(phis):
        phi = math.pi * ph
        anneau = []
        for k in range(n):
            th = 2 * math.pi * (k + 0.5 * (j % 2)) / n
            f = 1.0 + relief * (2 * rnd.random() - 1)
            anneau.append((cx + rx * math.sin(phi) * math.cos(th) * f, cy + ry * math.sin(phi) * math.sin(th) * f,
                           cz + rz * math.cos(phi) * (1.0 + 0.5 * relief * (2 * rnd.random() - 1))))
        sections.append(anneau)
    p.loft(sections, mat, lisse=lisse)


def _haie(p, x0, y0, z0, x1, y1, z1, mat, graine=1, cellule=0.08, arrondi=0.06, relief=0.018, max_faces=1200):
    """Haie taillée : pavé aux arêtes arrondies, maillé en grille (dessus et quatre côtés), chaque sommet décalé d'un
    relief aléatoire déterministe ; facettes plates = feuillage taillé."""
    hx, hy, hz = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    aire = 4 * hx * hy + 8 * hz * (hx + hy)
    cellule = max(cellule, math.sqrt(aire / max_faces))
    nx, ny, nz = (max(2, round(2 * h / cellule)) for h in (hx, hy, hz))
    rr = min(arrondi, 0.45 * min(hx, hy, hz))
    h_in = Vector((hx - rr, hy - rr, hz - rr))

    def sommet(x, y, z):
        v = Vector((x, y, z)) - c
        q = Vector((max(-h_in.x, min(h_in.x, v.x)), max(-h_in.y, min(h_in.y, v.y)), max(-h_in.z, min(h_in.z, v.z))))
        d = v - q
        if d.length > 1e-9:
            v = q + d.normalized() * rr
        if z > z0 + 1e-6:  # le pied de la haie reste dans la terre
            r = random.Random(f"{round(x, 4)}|{round(y, 4)}|{round(z, 4)}|{graine}")
            v += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * relief
        return tuple(c + v)

    X = [x0 + (x1 - x0) * i / nx for i in range(nx + 1)]
    Y = [y0 + (y1 - y0) * j / ny for j in range(ny + 1)]
    Z = [z0 + (z1 - z0) * k / nz for k in range(nz + 1)]
    for i in range(nx):
        for j in range(ny):
            p.quad([sommet(X[i], Y[j], z1), sommet(X[i + 1], Y[j], z1), sommet(X[i + 1], Y[j + 1], z1), sommet(X[i], Y[j + 1], z1)], mat)
    for i in range(nx):
        for k in range(nz):
            p.quad([sommet(X[i], y0, Z[k]), sommet(X[i + 1], y0, Z[k]), sommet(X[i + 1], y0, Z[k + 1]), sommet(X[i], y0, Z[k + 1])], mat)
            p.quad([sommet(X[i], y1, Z[k]), sommet(X[i], y1, Z[k + 1]), sommet(X[i + 1], y1, Z[k + 1]), sommet(X[i + 1], y1, Z[k])], mat)
    for j in range(ny):
        for k in range(nz):
            p.quad([sommet(x0, Y[j], Z[k]), sommet(x0, Y[j], Z[k + 1]), sommet(x0, Y[j + 1], Z[k + 1]), sommet(x0, Y[j + 1], Z[k])], mat)
            p.quad([sommet(x1, Y[j], Z[k]), sommet(x1, Y[j + 1], Z[k]), sommet(x1, Y[j + 1], Z[k + 1]), sommet(x1, Y[j], Z[k + 1])], mat)


def _anneau_revolution(p, profil, mat, n=40, cx=0.0, cy=0.0):
    """Révolution d'un profil (r, z) fermé : tores, margelles, joncs."""
    p.revolution(list(profil) + [profil[0]], mat, cx=cx, cy=cy, n=n, fermer_haut=False, fermer_bas=False)


# ------------------------------------------------------------------ bains de soleil
def creer_transat(largeur=0.66, profondeur=1.95, hauteur_assise=0.36, inclinaison=40.0, toile="tissu_bleu_marine",
                  structure="aluminium", roues=True, matelas=False, tissu_matelas="tissu_beige"):
    """Bain de soleil en aluminium et textilène.
    hauteur_assise : dessus des longerons ; inclinaison : dossier en degrés depuis l'horizontale (0 = à plat,
    80 = assis droit) ; roues : deux roues côté tête (+Y) ; matelas : coussins de 5,5 cm posés sur la toile."""
    L, P, hs = largeur, profondeur, hauteur_assise
    a = max(0.0, min(80.0, float(inclinaison)))
    p = Piece("Transat", angle_lisse=ANGLE_LISSE)
    y0, y1 = -P / 2, P / 2

    # ---- cadre : longerons en profilé 45 x 25 mm, traverses rondes en tête et en pied
    er, hr = 0.025, 0.045
    xr = L / 2 - 0.005 - er / 2          # axe des longerons
    xi = xr - er / 2                     # face intérieure
    for s in (-1, 1):
        p.boite_c(s * xr, 0.0, hs - hr / 2, er, P - 0.004, hr, structure, biseau=0.008, segments=2)
        for y in (y0 + 0.0015, y1 - 0.0015):  # embouts plastique
            p.boite_c(s * xr, y, hs - hr / 2, er - 0.004, 0.003, hr - 0.004, "plastique_noir")
    for y in (y0 + 0.02, y1 - 0.02):
        p.cylindre_axe((-xi, y, hs - 0.022), (xi, y, hs - 0.022), 0.013, structure, n=10)

    # ---- pieds : tubes 40 x 25 sous les longerons, patins en pied, roues en tête
    y_pied, y_tete, r_roue = y0 + 0.16, y1 - 0.14, 0.075
    for s in (-1, 1):
        p.boite(s * xr - er / 2, y_pied - 0.02, 0.012, s * xr + er / 2, y_pied + 0.02, hs - hr + 0.002, structure,
                biseau=0.005, segments=1)
        p.boite_c(s * xr, y_pied, 0.007, er + 0.006, 0.046, 0.014, "plastique_noir", biseau=0.003, segments=1)
        z_bas = r_roue - 0.03 if roues else 0.012
        p.boite(s * xr - er / 2, y_tete - 0.02, z_bas, s * xr + er / 2, y_tete + 0.02, hs - hr + 0.002, structure,
                biseau=0.005, segments=1)
        if roues:
            _roue(p, s * (xi - 0.006), s * (xi - 0.036), y_tete, r_roue)
        else:
            p.boite_c(s * xr, y_tete, 0.007, er + 0.006, 0.046, 0.014, "plastique_noir", biseau=0.003, segments=1)
    p.cylindre_axe((-xi, y_pied, 0.13), (xi, y_pied, 0.13), 0.011, structure, n=8)
    if roues:
        p.cylindre_axe((-xr, y_tete, r_roue), (xr, y_tete, r_roue), 0.007, "inox_brosse", n=8)
    else:
        p.cylindre_axe((-xi, y_tete, 0.13), (xi, y_tete, 0.13), 0.011, structure, n=8)

    # ---- toile de l'assise, tendue entre les longerons
    Ld = min(0.80, 0.42 * P)             # longueur du dossier
    y_piv = y1 - 0.04 - Ld
    z_piv = hs - 0.0175
    z_toile = hs - 0.01
    p.boite(-xi + 0.001, y0 + 0.04, z_toile - 0.006, xi - 0.001, y_piv - 0.025, z_toile, toile, biseau=0.002, segments=1)

    # ---- dossier : cadre en U (profilé 35 x 22) articulé sur deux rivets, toile, tourné de l'inclinaison
    M = translation(0, y_piv, z_piv) @ rot_x(a)
    eb, hb = 0.022, 0.035
    xb = xi - 0.003 - eb / 2
    for s in (-1, 1):
        p.boite(s * xb - eb / 2, 0.0, -hb / 2, s * xb + eb / 2, Ld, hb / 2, structure, biseau=0.006, segments=1, transfo=M)
        p.cylindre_axe((s * (xb - eb / 2 - 0.002), y_piv, z_piv), (s * (L / 2 - 0.002), y_piv, z_piv), 0.009,
                       "inox_brosse", n=8)
    p.boite(-xb + eb / 2, Ld - 0.03, -hb / 2, xb - eb / 2, Ld, hb / 2, structure, biseau=0.006, segments=1, transfo=M)
    p.boite(-xb + eb / 2 + 0.001, 0.015, z_toile - z_piv - 0.006, xb - eb / 2 - 0.001, Ld - 0.03, z_toile - z_piv, toile,
            biseau=0.002, segments=1, transfo=M)

    # ---- béquille en U sous le dossier, posée sur deux crémaillères vissées sur les longerons
    for s in (-1, 1):
        for k in range(4):  # crans de la crémaillère
            yk = y_piv + 0.14 + k * (Ld - 0.24) / 3
            p.boite(s * xr - er / 2 + 0.003, yk - 0.014, hs, s * xr + er / 2 - 0.003, yk + 0.014, hs + 0.008, "plastique_noir")
    if a >= 8.0:
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        ls, da = 0.40, 0.40
        A = Vector((y_piv + da * ca + (hb / 2) * sa, z_piv + da * sa - (hb / 2) * ca))
        zB = hs + 0.008 + 0.009
        dz = A.y - zB
        yB = min(A.x + math.sqrt(max(0.0, ls * ls - dz * dz)), y1 - 0.07)
        for s in (-1, 1):
            p.cylindre_axe((s * xb, A.x, A.y), (s * xb, yB, zB), 0.009, structure, n=8)
        p.cylindre_axe((-xr, yB, zB), (xr, yB, zB), 0.009, structure, n=8)

    # ---- matelas
    if matelas:
        em = 0.055
        p.boite(-L / 2 + 0.02, y0 + 0.025, hs, L / 2 - 0.02, y_piv - 0.008, hs + em, tissu_matelas, biseau=0.02, segments=2)
        p.boite(-L / 2 + 0.02, 0.008, hb / 2, L / 2 - 0.02, Ld - 0.005, hb / 2 + em, tissu_matelas, biseau=0.02,
                segments=2, transfo=M)
    return p.objet()


def creer_chaise_longue_bois(largeur=0.70, profondeur=2.00, hauteur_assise=0.34, inclinaison=35.0, bois="bois_teck",
                             roues=True, matelas=False, tissu_matelas="tissu_bleu_marine"):
    """Bain de soleil en teck massif : longerons 35 x 95, lattes de 60 mm espacées de 18 mm, dossier réglable posé
    sur une béquille et deux crémaillères, roues côté tête (+Y).
    inclinaison : dossier en degrés depuis l'horizontale (0 à 80) ; matelas : coussins de 6 cm."""
    L, P, hs = largeur, profondeur, hauteur_assise
    a = max(0.0, min(80.0, float(inclinaison)))
    p = Piece("Chaise longue en teck", angle_lisse=ANGLE_LISSE)
    y0, y1 = -P / 2, P / 2
    el, hl = 0.035, 0.095
    xl = L / 2 - 0.005 - el / 2
    xi = xl - el / 2

    # ---- longerons, bouts arrondis
    prof_long = _arrondir([(y0 + 0.002, hs - hl), (y1 - 0.002, hs - hl), (y1 - 0.002, hs + 0.004), (y0 + 0.002, hs + 0.004)],
                          [0.045, 0.03, 0.012, 0.012], seg=3)
    for s in (-1, 1):
        p.extrusion_profil(prof_long, s * xl - el / 2, s * xl + el / 2, bois)

    # ---- pieds 45 x 55 contre la face intérieure des longerons, roues en tête
    r_roue = 0.07
    yp = (y0 + 0.075, y0 + 0.13)
    yt = (y1 - 0.13, y1 - 0.075)
    for s in (-1, 1):
        x0, x1 = sorted((s * xi, s * (xi - 0.045)))
        p.boite(x0, yp[0], 0.0, x1, yp[1], hs - 0.02, bois, biseau=0.005, segments=1)
        p.boite(x0, yt[0], 0.025 if roues else 0.0, x1, yt[1], hs - 0.055, bois, biseau=0.005, segments=1)
        if roues:
            _roue(p, s * (xi - 0.049), s * (xi - 0.077), (yt[0] + yt[1]) / 2, r_roue)
    if roues:
        p.cylindre_axe((-xi + 0.045, (yt[0] + yt[1]) / 2, r_roue), (xi - 0.045, (yt[0] + yt[1]) / 2, r_roue), 0.008,
                       "inox_brosse", n=8)
    _latte_x(p, -xi + 0.045, xi - 0.045, yp[0] + 0.01, yp[1] - 0.01, 0.10, 0.16, bois, c=0.004, tout=True)  # entretoise

    # ---- crémaillères (tasseaux) dans la zone du dossier
    Ld = min(0.82, 0.41 * P)
    y_piv = y1 - 0.04 - Ld
    for s in (-1, 1):
        x0, x1 = sorted((s * xi, s * (xi - 0.02)))
        p.boite(x0, y_piv + 0.12, hs - 0.085, x1, yt[0] - 0.005, hs - 0.06, bois)
    # tabliers de pied et de tête
    _latte_x(p, -xi, xi, y0 + 0.006, y0 + 0.03, hs - hl + 0.012, hs - 0.004, bois, c=0.004, tout=True)
    _latte_x(p, -xi, xi, y1 - 0.03, y1 - 0.006, hs - hl + 0.012, hs - 0.06, bois, c=0.004, tout=True)

    # ---- lattes d'assise
    lw, g0 = 0.06, 0.018
    ys, ye = y0 + 0.04, y_piv - 0.012
    n = max(1, round((ye - ys + g0) / (lw + g0)))
    g = (ye - ys - n * lw) / (n - 1) if n > 1 else 0.0
    for i in range(n):
        yy = ys + i * (lw + g)
        _latte_x(p, -xi + 0.001, xi - 0.001, yy, yy + lw, hs - 0.02, hs, bois, c=0.005)

    # ---- dossier : montants 30 x 50, traverse haute, lattes, tourné de l'inclinaison autour de son axe
    z_piv = hs - 0.025
    M = translation(0, y_piv, z_piv) @ rot_x(a)
    eb = 0.03
    xb = xi - 0.003 - eb / 2
    for s in (-1, 1):
        p.boite(s * xb - eb / 2, 0.0, -0.025, s * xb + eb / 2, Ld, 0.025, bois, biseau=0.004, segments=1, transfo=M)
        p.cylindre_axe((s * (xb - eb / 2 - 0.002), y_piv, z_piv), (s * (L / 2 - 0.003), y_piv, z_piv), 0.01,
                       "inox_brosse", n=8)
    _latte_x(p, -xb + eb / 2, xb - eb / 2, Ld - 0.07, Ld, -0.025, 0.025, bois, c=0.006, tout=True, transfo=M)
    ns = max(1, round((Ld - 0.09 + g0) / (lw + g0)))
    gs = (Ld - 0.09 - ns * lw) / (ns - 1) if ns > 1 else 0.0
    for i in range(ns):
        yy = 0.012 + i * (lw + gs)
        _latte_x(p, -xb + eb / 2, xb - eb / 2, yy, yy + lw, 0.005, 0.025, bois, c=0.005, transfo=M)

    # ---- béquille : deux bras sous les montants, barre d'appui sur les crémaillères
    if a >= 8.0:
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        ls, da = 0.42, 0.42
        A = (y_piv + da * ca + 0.025 * sa, z_piv + da * sa - 0.025 * ca)
        zB = hs - 0.06 + 0.012
        dz = A[1] - zB
        yB = min(A[0] + math.sqrt(max(0.0, ls * ls - dz * dz)), yt[0] - 0.04)
        for s in (-1, 1):
            _barre(p, A, (yB, zB), 0.032, s * xb - 0.009, s * xb + 0.009, bois)
        _latte_x(p, -xi + 0.001, xi - 0.001, yB - 0.016, yB + 0.016, zB - 0.012, zB + 0.012, bois, c=0.004, tout=True)

    if matelas:
        em = 0.06
        p.boite(-xi, y0 + 0.03, hs + 0.004, xi, y_piv - 0.006, hs + 0.004 + em, tissu_matelas, biseau=0.02, segments=2)
        p.boite(-xi, 0.006, 0.026, xi, Ld - 0.004, 0.026 + em, tissu_matelas, biseau=0.02, segments=2, transfo=M)
    return p.objet()


# ------------------------------------------------------------------ tables et chaises
def creer_table_exterieure(forme="ronde", largeur=0.70, profondeur=0.70, hauteur=0.74, plateau="aluminium",
                           structure="aluminium", pied="central", lames=False):
    """Table de terrasse. forme : "ronde" (ovale si largeur != profondeur) ou "carree" (rectangulaire) ;
    pied : "central" (fût et croisillon, fixé au pont) ou "quatre" ; lames : plateau carré à lames d'aluminium."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Table extérieure", angle_lisse=ANGLE_LISSE)
    e = 0.028  # épaisseur apparente du plateau (tôle pliée)
    ronde = forme.startswith("ronde")
    R = min(L, P) / 2
    zp = H - e  # dessous du plateau

    # ---- plateau
    if ronde:
        bord = _arrondir([(R - 0.03, zp), (R, zp), (R, H), (R - 0.03, H)], [0, 0.006, 0.008, 0], seg=2, ferme=False)
        echelle = Matrix.Diagonal((L / (2 * R), P / (2 * R), 1.0, 1.0))
        p.revolution([(0.0, zp)] + bord + [(0.0, H)], plateau, n=48, transfo=echelle)
    elif lames:
        c = 0.045
        _latte_x(p, -L / 2, L / 2, -P / 2, -P / 2 + c, zp, H, plateau, c=0.004, tout=True)
        _latte_x(p, -L / 2, L / 2, P / 2 - c, P / 2, zp, H, plateau, c=0.004, tout=True)
        _latte_y(p, -P / 2 + c, P / 2 - c, -L / 2, -L / 2 + c, zp, H, plateau, c=0.004, tout=True)
        _latte_y(p, -P / 2 + c, P / 2 - c, L / 2 - c, L / 2, zp, H, plateau, c=0.004, tout=True)
        nl = max(2, round((P - 2 * c + 0.008) / 0.078))
        lw = (P - 2 * c - (nl + 1) * 0.008) / nl
        for i in range(nl):
            yy = -P / 2 + c + 0.008 + i * (lw + 0.008)
            _latte_x(p, -L / 2 + c, L / 2 - c, yy, yy + lw, H - 0.02, H - 0.002, plateau, c=0.003)
        p.boite(-L / 2 + c, -0.02, zp, L / 2 - c, 0.02, H - 0.02, structure)  # traverse sous les lames
    else:
        p.boite(-L / 2, -P / 2, zp, L / 2, P / 2, H, plateau, biseau=0.008, segments=2)

    # ---- piétement
    if pied == "central":
        r_bras = 0.45 * R if ronde else 0.42 * min(L, P)
        for k in range(4):
            p.boite(0.0, -0.012, zp - 0.022, r_bras, 0.012, zp, structure, transfo=rot_z(45 + 90 * k))
        p.cylindre(0, 0, zp - 0.035, zp, 0.05, structure, n=16)
        p.cylindre(0, 0, 0.06, zp - 0.03, 0.032, structure, n=16)
        r_p = min(0.34, 1.414 * (min(L, P) / 2 - 0.035))
        for k in range(4):
            T = rot_z(45 + 90 * k)
            p.extrusion_profil([(0.0, 0.012), (r_p - 0.012, 0.012), (r_p - 0.012, 0.03), (0.0, 0.075)],
                               -0.016, 0.016, structure, transfo=T)
            p.cylindre(0.0, r_p - 0.026, 0.0, 0.012, 0.022, "caoutchouc_noir", n=12, transfo=T)
        p.cylindre(0, 0, 0.012, 0.09, 0.055, structure, n=16, biseau=0.008, segments=1)
    else:
        c = 0.038
        if ronde:
            px, py = 0.62 * 0.707 * L / 2, 0.62 * 0.707 * P / 2
        else:
            px, py = L / 2 - 0.05 - c / 2, P / 2 - 0.05 - c / 2
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.boite_c(sx * px, sy * py, (0.012 + zp) / 2, c, c, zp - 0.012, structure, biseau=0.004, segments=1)
                p.boite_c(sx * px, sy * py, 0.006, c - 0.004, c - 0.004, 0.012, "caoutchouc_noir")
        for sy in (-1, 1):
            p.boite(-px + c / 2, sy * py - 0.01, zp - 0.07, px - c / 2, sy * py + 0.01, zp, structure)
        for sx in (-1, 1):
            p.boite(sx * px - 0.01, -py + c / 2, zp - 0.07, sx * px + 0.01, py - c / 2, zp, structure)
    return p.objet()


def creer_chaise_exterieure(largeur=None, profondeur=0.56, hauteur=0.84, accoudoirs=False, structure="aluminium",
                            lames="plastique_gris"):
    """Chaise de terrasse empilable : tube d'aluminium Ø 22 mm, pieds évasés, assise et dossier à lames de résine.
    largeur : 0,48 m (0,56 m avec accoudoirs) ; assise à 0,45 m ; dossier incliné de 12°."""
    L = largeur or (0.56 if accoudoirs else 0.48)
    P, H = profondeur, hauteur
    p = Piece("Chaise extérieure", angle_lisse=ANGLE_LISSE)
    rt = 0.011
    zs = 0.45                      # dessus des lames d'assise
    zf = zs - 0.012 - rt           # axe du cadre d'assise
    inc = math.radians(12.0)
    xa = L / 2 - rt - 0.003        # pieds au sol
    xh = xa - 0.018                # haut des pieds
    yav_sol = -P / 2 + rt + 0.003
    yar_sol = P / 2 - rt - 0.003
    y_av = yav_sol + 0.035
    y_haut = yar_sol - 0.002       # haut du dossier
    z_haut = H - rt
    y_ar = y_haut - (z_haut - zf) * math.tan(inc)  # pied du dossier, au niveau du cadre

    def y_dos(z):
        return y_ar + (z - zf) * math.tan(inc)

    # ---- cadre d'assise (boucle fermée), pieds avant (prolongés en accoudoirs), pieds arrière cintrés en dossier en U
    boucle = _arrondir([(-xh, y_av), (xh, y_av), (xh, y_ar), (-xh, y_ar)], 0.035, seg=2)
    p.tube([(x, y, zf) for x, y in boucle], rt, structure, n=10, ferme=True)
    for s in (-1, 1):
        if accoudoirs:
            za = 0.655
            bras = [(s * xa, yav_sol, 0.012), (s * xh, y_av, zf), (s * xh, y_av + 0.012, za), (s * xh, y_dos(za), za)]
            _tube(p, _coudes(bras, [0, 0.03, 0.05, 0], seg=3), rt, structure)
            _latte_y(p, y_av - 0.01, y_dos(za) - 0.012, s * xh - 0.022, s * xh + 0.022, za + rt - 0.002, za + rt + 0.014,
                     lames, c=0.004, tout=True)
        else:
            _tube(p, [(s * xa, yav_sol, 0.012), (s * xh, y_av, zf)], rt, structure)
    dos = [(-xa, yar_sol, 0.012), (-xh, y_ar, zf), (-xh, y_haut, z_haut), (xh, y_haut, z_haut), (xh, y_ar, zf),
           (xa, yar_sol, 0.012)]
    _tube(p, _coudes(dos, [0, 0.03, 0.055, 0.055, 0.03, 0], seg=3), rt, structure)
    # patins
    for x, y in ((-xa, yav_sol), (xa, yav_sol), (-xa, yar_sol), (xa, yar_sol)):
        p.cylindre(x, y, 0.0, 0.014, rt + 0.002, "plastique_noir", n=8)

    # ---- lames d'assise (résine, 60 mm)
    lw, g = 0.062, 0.01
    d = y_ar - y_av + 0.03
    n = max(3, round((d + g) / (lw + g)))
    lw = (d - (n - 1) * g) / n
    for i in range(n):
        yy = y_av - 0.02 + i * (lw + g)
        _latte_x(p, -xh - rt * 0.6, xh + rt * 0.6, yy, yy + lw, zs - 0.012, zs, lames, c=0.004, tout=True)

    # ---- lames de dossier, vissées devant les montants
    M = translation(0, y_ar, zf) @ rot_x(-12.0)
    lon = (z_haut - 0.065 - zf) / math.cos(inc)
    for k in range(3):
        v1 = lon - 0.005 - k * 0.075
        _latte_x(p, -xh - rt * 0.6, xh + rt * 0.6, -rt - 0.012, -rt, v1 - 0.062, v1, lames, c=0.004, tout=True, transfo=M)
    return p.objet()


# ------------------------------------------------------------------ parasol
def _canopee(p, R, z_haut, chute, creux, lambrequin, mat, pans=8, ts=(0.03, 0.12, 0.3, 0.5, 0.7, 0.87, 1.0)):
    """Toile de parasol à pans (coque fermée de 6 mm) : dessus, lambrequin, dessous. Ombrage plat : chaque pan
    tendu reste net et le pli marque chaque baleine. Renvoie la fonction z(r) du dessus de la toile sur les baleines."""
    e = 0.006

    def zb(r):
        return z_haut - chute * (r / R) ** 1.12

    def anneau(t, dz, retrait=0.0):
        r = R * t
        pts = []
        for k in range(2 * pans):
            ang = math.pi * k / pans
            if k % 2 == 0:
                rr, zz = r - retrait, zb(r)
            else:
                rr, zz = (r - retrait) * math.cos(math.pi / (2 * pans)), zb(r) - creux * t
            pts.append((rr * math.cos(ang), rr * math.sin(ang), zz + dz))
        return pts

    sections = [anneau(t, 0.0) for t in ts]
    if lambrequin > 0:
        sections += [anneau(1.0, -lambrequin), anneau(1.0, -lambrequin, retrait=0.004), anneau(1.0, -e, retrait=0.004)]
    else:
        sections += [anneau(1.0, -e, retrait=0.002)]
    sections += [anneau(t, -e) for t in reversed(ts[:-1])]
    p.loft(sections, mat, lisse=False)
    return zb


def creer_parasol(largeur=3.0, profondeur=3.0, hauteur=2.70, ouvert=True, toile="tissu_beige", mat="aluminium",
                  lest="granit_noir"):
    """Parasol à mât central, toile à 8 pans avec lambrequin et cheminée d'aération.
    largeur, profondeur : emprise de la toile ouverte (diamètre = la plus petite) ; ouvert=False : toile plissée
    et sanglée le long du mât ; mat : "aluminium", "bois_teck"… ; lest : dalle de 0,50 m."""
    D = min(largeur, profondeur)
    R = D / 2
    H = hauteur
    p = Piece("Parasol", angle_lisse=ANGLE_LISSE)
    r_mat = 0.026 if mat.startswith("bois") else 0.022
    zc = H - 0.24                      # couronne (haut de la toile principale)
    chute = 0.34 * R

    # ---- dalle lestée et fourreau
    b = min(0.50, D - 0.01)
    p.boite(-b / 2, -b / 2, 0.0, b / 2, b / 2, 0.07, lest, biseau=0.012, segments=2)
    p.cylindre(0, 0, 0.07, 0.36, r_mat + 0.014, "inox_brosse", n=16)
    p.cylindre(0, 0, 0.34, 0.37, r_mat + 0.02, "inox_brosse", n=16, biseau=0.004, segments=1)  # bague de serrage
    p.cylindre(0, 0, 0.30, zc + 0.14, r_mat, mat, n=16)
    # épi
    p.cylindre(0, 0, zc + 0.13, H - 0.04, 0.014, "plastique_noir", n=10)
    p.sphere(0, 0, H - 0.028, 0.028, "plastique_noir", segments=12, anneaux=6)

    if ouvert:
        zb = _canopee(p, R, zc, chute, 0.0, 0.12, toile, ts=(0.03, 0.15, 0.4, 0.7, 1.0))
        _canopee(p, min(0.32, 0.22 * R), zc + 0.12, 0.08, 0.0, 0.04, toile, ts=(0.08, 0.5, 1.0))
        # moyeu de couronne, baleines, coulisse et jambes de force
        p.cylindre(0, 0, zc - 0.075, zc - 0.006, 0.042, "plastique_gris", n=16, biseau=0.006, segments=1)
        r_b = 0.0065
        z_cou = zb(0.45 * R) - 0.55 * 0.45 * R
        p.cylindre(0, 0, z_cou - 0.06, z_cou + 0.06, 0.04, "plastique_gris", n=16, biseau=0.006, segments=1)
        for k in range(8):
            ang = math.radians(45 * k)
            c, s = math.cos(ang), math.sin(ang)
            pts = [(r * c, r * s, zb(r) - 0.006 - r_b - 0.001) for r in (0.035, 0.2 * R, 0.45 * R, 0.7 * R, R - 0.015)]
            _tube(p, pts, r_b, mat if not mat.startswith("bois") else "bois_teck", n=6)
            rj = 0.45 * R
            _tube(p, [(0.036 * c, 0.036 * s, z_cou + 0.04), (rj * c, rj * s, zb(rj) - 0.006 - 2 * r_b)], 0.0055,
                   "aluminium", n=6)
    else:
        # toile plissée autour du mât (8 plis entre les baleines), sangle, coulisse descendue
        Lb = math.hypot(R, chute) * 1.02
        sections = []
        for s_ in (0.0, 0.05, 0.16, 0.3, 0.45, 0.6, 0.75, 0.88, 0.97, 1.0):
            z = zc - 0.02 - s_ * Lb
            r = r_mat + 0.012 + 0.07 * math.sin(math.pi * min(1.0, 0.1 + 0.9 * s_)) ** 0.6 * (1.0 - 0.45 * s_)
            pli = 1.0 + 0.45 * math.sin(math.pi * min(1.0, 0.15 + 0.85 * s_)) ** 0.5
            anneau = []
            for k in range(16):
                ang = math.pi * k / 8 + 0.15 * s_
                rr = r if k % 2 == 0 else r * pli
                anneau.append((rr * math.cos(ang), rr * math.sin(ang), z))
            sections.append(anneau)
        p.loft(sections, toile)
        zs = zc - 0.02 - 0.5 * Lb
        r_s = (r_mat + 0.012 + 0.07 * math.sin(math.pi * 0.55) ** 0.6 * 0.775) * 1.35
        p.cylindre(0, 0, zs - 0.02, zs + 0.02, r_s, toile, n=16)
        p.cylindre(0, 0, zc - 0.07, zc - 0.006, 0.04, "plastique_gris", n=16, biseau=0.006, segments=1)
        z_cou = zc - Lb - 0.18
        p.cylindre(0, 0, z_cou - 0.06, z_cou + 0.06, 0.04, "plastique_gris", n=16, biseau=0.006, segments=1)
    return p.objet()


# ------------------------------------------------------------------ banc de pont
def creer_banc_pont(largeur=1.80, profondeur=None, hauteur=None, dossier=True, accoudoirs=False,
                    structure="inox_brosse", lattes="bois_teck"):
    """Banc de pont : lattes de teck de 30 mm sur piètements en plat d'inox 50 x 25 boulonnés au pont, un
    piètement au plus tous les 1,5 m, lattes aboutées sur un piètement tous les 3 m au plus.
    largeur : longueur du banc (0,6 à 12 m) ; profondeur : 0,62 (0,42 sans dossier) ; hauteur : haut du dossier
    (0,82) ou de l'assise (0,45 sans dossier)."""
    L = max(0.6, largeur)
    P = profondeur or (0.62 if dossier else 0.42)
    H = hauteur or (0.82 if dossier else 0.45)
    zs = min(0.45, H) if dossier else H
    p = Piece(f"Banc de pont {L:.1f} m", angle_lisse=ANGLE_LISSE)
    e, ef = 0.05, 0.025               # plat 50 x 25
    t = 0.03                          # épaisseur des lattes
    zO = zs - t                       # dessus des consoles d'assise
    y_av = -P / 2 + 0.004
    inc = 15.0
    tb = 0.025
    if dossier:
        v_haut = (H - 0.004 - zO) / math.cos(math.radians(inc))
        yO = P / 2 - 0.004 - (tb + e) * math.cos(math.radians(inc)) - v_haut * math.sin(math.radians(inc))
        y_ar = yO - 0.004
        M = translation(0, yO, zO) @ rot_x(-inc)
    else:
        y_ar = P / 2 - 0.004
        yO = y_ar

    # ---- position des piètements
    if accoudoirs:
        xa, xb = -L / 2 + 0.042, L / 2 - 0.042
    else:
        xa, xb = -L / 2 + min(0.12, 0.15 * L), L / 2 - min(0.12, 0.15 * L)
    nf = max(2, math.ceil((xb - xa) / 1.5) + 1)
    xf = [xa + (xb - xa) * i / (nf - 1) for i in range(nf)]
    y_pav = y_av + 0.06
    y_par = min(y_ar - 0.04, P / 2 - 0.035) if not dossier else yO + 0.02

    # ---- lattes, aboutées sur un piètement quand le banc dépasse 3 m
    nsec = max(1, math.ceil((L - 0.01) / 3.0))
    joints = sorted({min(xf[1:-1], key=lambda x: abs(x - (-L / 2 + L * k / nsec))) for k in range(1, nsec)}) if nf > 2 else []
    x_deb = xf[0] - ef / 2 if accoudoirs else -L / 2 + 0.004
    x_fin = xf[-1] + ef / 2 if accoudoirs else L / 2 - 0.004
    bornes = [x_deb] + [j for x in joints for j in (x - 0.002, x + 0.002)] + [x_fin]
    troncons = list(zip(bornes[0::2], bornes[1::2]))
    g = 0.012
    ns = max(3, round((y_ar - y_av + g) / (0.07 + g)))
    lw = (y_ar - y_av - (ns - 1) * g) / ns
    for x0, x1 in troncons:
        for i in range(ns):
            yy = y_av + i * (lw + g)
            _latte_x(p, x0, x1, yy, yy + lw, zO, zs, lattes, c=0.005, tout=True)
        if dossier:
            nb = max(2, round((v_haut - 0.07 + 0.015) / (0.085 + 0.015)))
            hb = (v_haut - 0.07 - (nb - 1) * 0.015) / nb
            for k in range(nb):
                v0 = 0.07 + k * (hb + 0.015)
                _latte_x(p, x0, x1, 0.0, tb, v0, v0 + hb, lattes, c=0.005, tout=True, transfo=M)

    # ---- piètements : chaque plat a une épaisseur un peu différente (aucune face coplanaire aux assemblages)
    for i, x in enumerate(xf):
        def ep(k):
            return x - ef / 2 + 0.001 * k, x + ef / 2 - 0.001 * k
        _barre(p, (y_av + 0.03, zO - e / 2), (y_ar if not dossier else yO + 0.01, zO - e / 2), e, *ep(0), structure, biseau=0.004)
        _barre(p, (y_pav, 0.008), (y_pav, zO - e + 0.002), e, *ep(1), structure, biseau=0.004)
        _barre(p, (y_par + (0.05 if dossier else 0.0), 0.008), (y_par - 0.02, zO - e + 0.002), e, *ep(1), structure, biseau=0.004)
        if dossier:
            _barre(p, (tb + e / 2, -0.02), (tb + e / 2, v_haut - 0.03), e, *ep(2), structure, biseau=0.004, transfo=M)
        for yy in (y_pav, y_par + (0.05 if dossier else 0.0)):
            p.boite(x - 0.04, yy - 0.045, 0.0, x + 0.04, yy + 0.045, 0.008, structure, biseau=0.002, segments=1)
        if accoudoirs and i in (0, nf - 1):
            za = zs + 0.22
            y_bras = (yO + (za - zO) * math.tan(math.radians(inc)) + 0.005) if dossier else y_ar - 0.02
            _barre(p, (y_pav, zO - e), (y_pav, za), e * 0.8, *ep(3), structure, biseau=0.004)
            _barre(p, (y_pav - 0.02, za - 0.02), (y_bras, za - 0.02), 0.04, *ep(4), structure, biseau=0.004)
            xc = max(-L / 2 + 0.03, min(L / 2 - 0.03, x))
            _latte_y(p, y_pav - 0.05, y_bras - 0.005, xc - 0.03, xc + 0.03, za, za + 0.03, lattes, c=0.006, tout=True)
    # lisse longitudinale
    p.cylindre_axe((xf[0], (y_pav + y_par) / 2, 0.16), (xf[-1], (y_pav + y_par) / 2, 0.16), 0.016, structure, n=10)
    return p.objet()


# ------------------------------------------------------------------ jardinière
def creer_jardiniere(largeur=1.20, profondeur=0.50, hauteur=0.55, bac="bois_teck", vegetation="buis",
                     hauteur_vegetation=None, graine=1):
    """Jardinière : bac de hauteur `hauteur` (habillage de lames de teck si bac commence par "bois", tôle sinon),
    terre, végétation stylisée qui reste dans l'emprise.
    vegetation : "buis" (boules), "haie" (haie taillée), "graminees" (touffes et épis), "olivier" (1 à 3 arbres) ;
    hauteur_vegetation : au-dessus de la terre (défauts 0,40 / 0,55 / 0,60 / 1,50 m)."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Jardinière", angle_lisse=ANGLE_LISSE)
    rnd = random.Random(graine)

    # ---- bac
    if bac.startswith("bois"):
        c = 0.05
        for sx in (-1, 1):
            for sy in (-1, 1):
                p.boite_c(sx * (L / 2 - c / 2 - 0.006), sy * (P / 2 - c / 2 - 0.006), (H - 0.03) / 2, c, c, H - 0.03, bac,
                          biseau=0.004, segments=1)
        nb = max(2, round((H - 0.09) / 0.13))
        hp = (H - 0.09 - (nb - 1) * 0.008) / nb
        for i in range(nb):
            z0 = 0.05 + i * (hp + 0.008)
            for sy in (-1, 1):
                y0, y1 = sorted((sy * (P / 2 - 0.016), sy * (P / 2 - 0.038)))
                _latte_x(p, -L / 2 + c, L / 2 - c, y0, y1, z0, z0 + hp, bac, c=0.004)
            for sx in (-1, 1):
                x0, x1 = sorted((sx * (L / 2 - 0.016), sx * (L / 2 - 0.038)))
                _latte_y(p, -P / 2 + c, P / 2 - c, x0, x1, z0, z0 + hp, bac, c=0.004)
        # couvre-chant
        b = 0.07
        _latte_x(p, -L / 2, L / 2, -P / 2, -P / 2 + b, H - 0.03, H, bac, c=0.006, tout=True)
        _latte_x(p, -L / 2, L / 2, P / 2 - b, P / 2, H - 0.03, H, bac, c=0.006, tout=True)
        _latte_y(p, -P / 2 + b, P / 2 - b, -L / 2, -L / 2 + b, H - 0.03, H, bac, c=0.006, tout=True)
        _latte_y(p, -P / 2 + b, P / 2 - b, L / 2 - b, L / 2, H - 0.03, H, bac, c=0.006, tout=True)
        bord = b
    else:
        ep = 0.02
        p.boite(-L / 2 + 0.03, -P / 2 + 0.03, 0.0, L / 2 - 0.03, P / 2 - 0.03, 0.04, "plastique_noir")  # socle en retrait
        for sy in (-1, 1):
            y0, y1 = sorted((sy * (P / 2 - 0.006), sy * (P / 2 - 0.006 - ep)))
            p.boite(-L / 2 + 0.006, y0, 0.04, L / 2 - 0.006, y1, H - 0.03, bac, biseau=0.003, segments=1)
        for sx in (-1, 1):
            x0, x1 = sorted((sx * (L / 2 - 0.006), sx * (L / 2 - 0.006 - ep)))
            p.boite(x0, -P / 2 + 0.006 + ep, 0.04, x1, P / 2 - 0.006 - ep, H - 0.03, bac, biseau=0.003, segments=1)
        b = 0.045
        p.boite(-L / 2, -P / 2, H - 0.035, L / 2, -P / 2 + b, H, bac, biseau=0.006, segments=2)
        p.boite(-L / 2, P / 2 - b, H - 0.035, L / 2, P / 2, H, bac, biseau=0.006, segments=2)
        p.boite(-L / 2, -P / 2 + b - 0.002, H - 0.035, -L / 2 + b, P / 2 - b + 0.002, H, bac, biseau=0.006, segments=2)
        p.boite(L / 2 - b, -P / 2 + b - 0.002, H - 0.035, L / 2, P / 2 - b + 0.002, H, bac, biseau=0.006, segments=2)
        bord = b
    zt = H - 0.07
    p.boite(-L / 2 + bord - 0.01, -P / 2 + bord - 0.01, 0.05, L / 2 - bord + 0.01, P / 2 - bord + 0.01, zt, "terre")

    # ---- végétation (toujours dans l'emprise)
    xi, yi = L / 2 - 0.012, P / 2 - 0.012       # limites de l'emprise, à 12 mm du bord
    if vegetation == "haie":
        hv = hauteur_vegetation or 0.55
        m = 0.045
        _haie(p, -L / 2 + m, -P / 2 + m, zt - 0.02, L / 2 - m, P / 2 - m, zt + hv, "vegetal_fonce", graine=graine,
              arrondi=min(0.08, 0.25 * (P - 2 * m)), relief=0.014)
    elif vegetation == "graminees":
        hv = hauteur_vegetation or 0.60
        rangs = 1 if P < 0.45 else 2
        nt = max(1, min(26 // rangs, round((L - 0.1) / 0.24)))
        for j in range(rangs):
            yc = 0.0 if rangs == 1 else (-1 + 2 * j) * (P / 2 - bord) / 2.2
            for i in range(nt):
                xc = -L / 2 + bord + (L - 2 * bord) * (i + 0.5) / nt + rnd.uniform(-0.02, 0.02)
                for k in range(9):
                    ang = 2 * math.pi * k / 9 + rnd.uniform(-0.3, 0.3)
                    pen = rnd.uniform(0.15, 0.45) * hv
                    h = hv * rnd.uniform(0.7, 1.0)
                    xt = max(-xi, min(xi, xc + pen * math.cos(ang)))
                    yt = max(-yi, min(yi, yc + pen * math.sin(ang)))
                    p.cylindre_axe((xc + 0.02 * math.cos(ang), yc + 0.02 * math.sin(ang), zt - 0.01), (xt, yt, zt + h),
                                   0.011, "vegetal_vert" if k % 3 else "vegetal_fonce", n=3, r1=0.0012)
                for k in range(2):  # épis
                    ang = rnd.uniform(0, 2 * math.pi)
                    xt = max(-xi + 0.02, min(xi - 0.02, xc + 0.1 * hv * math.cos(ang)))
                    yt = max(-yi + 0.02, min(yi - 0.02, yc + 0.1 * hv * math.sin(ang)))
                    zt1 = zt + hv * rnd.uniform(1.0, 1.15)
                    p.cylindre_axe((xc, yc, zt), (xt, yt, zt1 - 0.1), 0.0025, "vegetal_vert", n=3)
                    p.cylindre_axe((xt, yt, zt1 - 0.11), (xt, yt, zt1), 0.012, "tissu_beige", n=5, r1=0.004)
    elif vegetation == "olivier":
        hv = hauteur_vegetation or 1.50
        nt = max(1, min(3, round(L / 1.8)))
        lx = L / nt
        for i in range(nt):
            xc = -L / 2 + lx * (i + 0.5)
            rcx, rcy = min(0.75, lx / 2 - 0.012), min(0.75, P / 2 - 0.012)
            zc = zt + 0.70 * hv
            # tronc noueux (trois tronçons coniques) et quatre charpentières
            tronc = [(xc, 0.0, zt - 0.03), (xc + 0.035, 0.015, zt + 0.22 * hv), (xc - 0.01, -0.02, zt + 0.42 * hv)]
            rayons = [0.065, 0.05, 0.04]
            for k in range(2):
                p.cylindre_axe(tronc[k], tronc[k + 1], rayons[k], "bois_fonce", n=8, r1=rayons[k + 1])
            p.sphere(*tronc[1], 0.05, "bois_fonce", segments=8, anneaux=4)
            p.sphere(*tronc[2], 0.04, "bois_fonce", segments=8, anneaux=4)
            bouts = []
            for k in range(4):
                ang = math.pi / 4 + math.pi / 2 * k + rnd.uniform(-0.3, 0.3)
                bout = (xc + 0.6 * rcx * math.cos(ang), 0.6 * rcy * math.sin(ang), zc + rnd.uniform(-0.06, 0.04) * hv)
                p.cylindre_axe(tronc[2], bout, 0.032, "bois_fonce", n=6, r1=0.014)
                bouts.append(bout)
            # houppier : masses aplaties autour des charpentières, plus une au sommet, toutes dans l'emprise
            rr = 0.42 * min(rcx, rcy)
            centres = [(b[0], b[1], b[2] + 0.4 * rr) for b in bouts]
            for k in range(2):
                ang = math.pi * k + rnd.uniform(-0.3, 0.3)
                centres.append((xc + 0.35 * rcx * math.cos(ang), 0.35 * rcy * math.sin(ang), zc + 0.55 * rr + rnd.uniform(0, 0.25) * rr))
            centres.append((xc, 0.0, zc + 1.1 * rr))
            for k, (cx_, cy_, cz_) in enumerate(centres):
                r = rr * rnd.uniform(0.85, 1.05)
                rx = min(r * 1.15, xi - abs(cx_), lx / 2 - abs(cx_ - xc) - 0.005)
                ry = min(r * 1.15, yi - abs(cy_))
                _touffe(p, cx_, cy_, cz_, max(0.05, rx), max(0.05, ry), r * 0.72, "vegetal_vert" if k % 3 == 0 else "vegetal_fonce",
                        rnd, n=8, anneaux=4, relief=0.16)
        # couvre-sol au pied des arbres
        nc = min(6 * nt, int((L - 2 * bord) / 0.45))
        for i in range(nc):
            x = -L / 2 + bord + (L - 2 * bord) * (i + 0.5) / max(1, nc)
            r = min(0.14, P / 2 - bord)
            _touffe(p, x, rnd.uniform(-0.03, 0.03), zt, r, r, 0.07, "vegetal_fonce", rnd, n=6, anneaux=3, relief=0.2)
    else:  # buis
        hv = hauteur_vegetation or 0.36
        rb = max(0.06, min(hv / 2, P / 2 - bord + 0.01))
        nb = max(1, int((L - 2 * bord + 0.1) / (2 * rb)))
        pas = (L - 2 * rb - 0.04) / max(1, nb - 1) if nb > 1 else 0.0
        for i in range(nb):
            x = (-L / 2 + rb + 0.02 + i * pas) if nb > 1 else 0.0
            r = rb * rnd.uniform(0.92, 1.0)
            n_, a_ = (12, 7) if nb <= 10 else (10, 6) if nb <= 16 else (8, 5)
            _touffe(p, x, 0.0, zt + 0.92 * r, min(r, xi - abs(x)), min(r, yi), r, "vegetal_fonce", rnd, n=n_, anneaux=a_,
                    relief=0.06, lisse=False)
    return p.objet()


# ------------------------------------------------------------------ piscine
def creer_piscine(largeur=7.0, profondeur=12.0, profondeur_eau=1.20, plage=1.0, escalier=True, garde_corps=True,
                  echelles=2, longueur=None):
    """Piscine de pont : bac posé sur le pont, plage en teck au niveau de la margelle, escalier d'accès sur toute la
    largeur côté -Y, garde-corps vitré sur les trois autres côtés, échelles inox côté +Y.
    largeur x profondeur : emprise totale (bassin + plage + escalier) ; longueur : synonyme de profondeur ;
    profondeur_eau : hauteur d'eau (plan d'eau 0,15 m sous la margelle) ; plage : largeur de plage autour du bassin."""
    L = largeur
    P = longueur or profondeur
    pe = max(0.6, float(profondeur_eau))
    p = Piece("Piscine", angle_lisse=ANGLE_LISSE)
    z_f = 0.10                      # dessus du carrelage du fond
    z_w = z_f + pe                  # plan d'eau
    z_m = z_w + 0.15                # dessus de la margelle
    h = z_m - 0.02                  # plage en teck
    giron = 0.28
    n_m = max(2, math.ceil(h / 0.18)) if escalier else 0
    hm = h / n_m if escalier else 0.0
    y_p0 = -P / 2 + (n_m - 1) * giron if escalier else -P / 2
    m = max(0.45, min(plage, (L - 2.0) / 2, (P / 2 - y_p0 - 2.0) / 2))
    bx0, bx1 = -L / 2 + m, L / 2 - m
    by0, by1 = y_p0 + m, P / 2 - m
    marg = 0.30                     # largeur de margelle
    ep_c = 0.02                     # épaisseur du carrelage
    blanc = "peinture_blanche"

    # ---- structure de la plage (tôlerie peinte) et platelage en teck
    bandes = [(-L / 2, y_p0, L / 2, by0), (-L / 2, by1, L / 2, P / 2), (-L / 2, by0, bx0, by1), (bx1, by0, L / 2, by1)]
    for x0, y0, x1, y1 in bandes:
        p.boite(x0, y0, 0.0, x1, y1, h - 0.03, blanc)
        p.boite(x0, y0, h - 0.03, x1, y1, h, "sol_teck")
    p.boite(bx0, by0, 0.0, bx1, by1, z_f - ep_c, blanc)
    # joints de calfatage (lignes noires tous les 14 cm, dans le sens Y)
    zj = h + 0.0015
    pas_j = 0.14
    nj = int((L - 0.1) / pas_j)
    for i in range(1, nj + 1):
        x = -L / 2 + 0.05 + i * pas_j - pas_j / 2
        if x > L / 2 - 0.05:
            break
        if x < bx0 - marg - 0.01 or x > bx1 + marg + 0.01:
            segs = [(y_p0 + 0.004, P / 2 - 0.004)]
        else:
            segs = [(y_p0 + 0.004, by0 - marg - 0.004), (by1 + marg + 0.004, P / 2 - 0.004)]
        for ya, yb in segs:
            if yb - ya > 0.05:
                p.quad([(x - 0.003, ya, zj), (x + 0.003, ya, zj), (x + 0.003, yb, zj), (x - 0.003, yb, zj)], "caoutchouc_noir")

    # ---- margelle en pierre, nez arrondi débordant de 3 cm sur le bassin
    zb0 = h - 0.035

    def profil_nez(y_int, y_ext):
        s = 1 if y_ext > y_int else -1
        base = [(y_int, z_m - 0.025), (y_int + s * 0.006, zb0 + 0.004), (y_int + s * 0.025, zb0), (y_ext, zb0),
                (y_ext, z_m), (y_int + s * 0.022, z_m), (y_int + s * 0.004, z_m - 0.008)]
        return base

    p.extrusion_profil(profil_nez(by0 + 0.03, by0 - marg), bx0 - 0.03, bx1 + 0.03, "marbre_blanc")
    p.extrusion_profil(profil_nez(by1 - 0.03, by1 + marg), bx0 - 0.03, bx1 + 0.03, "marbre_blanc")
    for sx, xint in ((-1, bx0 + 0.03), (1, bx1 - 0.03)):
        prof = [(-u, z) for u, z in profil_nez(xint, xint + sx * marg)]
        p.extrusion_profil(prof, by0 - 0.03, by1 + 0.03, "marbre_blanc", transfo=rot_z(90))
    for x0, x1 in ((bx0 - marg, bx0 - 0.03), (bx1 + 0.03, bx1 + marg)):
        for y0, y1 in ((by0 - marg, by0 - 0.03), (by1 + 0.03, by1 + marg)):
            p.boite(x0, y0, zb0, x1, y1, z_m, "marbre_blanc")

    # ---- bassin carrelé, frise à la ligne d'eau, ligne de nage, skimmers, projecteurs
    zc1 = zb0
    p.boite(bx0, by0, z_f - ep_c, bx1, by1, z_f, "carrelage_blanc")
    p.boite(bx0, by0, z_f, bx1, by0 + ep_c, zc1, "carrelage_blanc")
    p.boite(bx0, by1 - ep_c, z_f, bx1, by1, zc1, "carrelage_blanc")
    p.boite(bx0, by0 + ep_c, z_f, bx0 + ep_c, by1 - ep_c, zc1, "carrelage_blanc")
    p.boite(bx1 - ep_c, by0 + ep_c, z_f, bx1, by1 - ep_c, zc1, "carrelage_blanc")
    zf0, zf1 = z_w - 0.08, zc1
    d = ep_c + 0.003
    p.boite(bx0 + ep_c, by0 + ep_c, zf0, bx1 - ep_c, by0 + d, zf1, "peinture_bleue")
    p.boite(bx0 + ep_c, by1 - d, zf0, bx1 - ep_c, by1 - ep_c, zf1, "peinture_bleue")
    p.boite(bx0 + ep_c, by0 + d, zf0, bx0 + d, by1 - d, zf1, "peinture_bleue")
    p.boite(bx1 - d, by0 + d, zf0, bx1 - ep_c, by1 - d, zf1, "peinture_bleue")
    zl = z_f + 0.002
    ly0, ly1 = by0 + min(1.0, 0.2 * (by1 - by0)), by1 - min(1.0, 0.2 * (by1 - by0))
    nlg = max(1, round((bx1 - bx0) / 2.5))
    for i in range(nlg):
        x = bx0 + (bx1 - bx0) * (i + 0.5) / nlg
        p.quad([(x - 0.125, ly0, zl), (x + 0.125, ly0, zl), (x + 0.125, ly1, zl), (x - 0.125, ly1, zl)], "peinture_bleue")
        for yy in (ly0, ly1 - 0.25):
            p.quad([(x - 0.5, yy, zl), (x + 0.5, yy, zl), (x + 0.5, yy + 0.25, zl), (x - 0.5, yy + 0.25, zl)], "peinture_bleue")
    for sx, xw in ((-1, bx0 + ep_c), (1, bx1 - ep_c)):
        yk = by0 + 0.75 * (by1 - by0)
        x0, x1 = sorted((xw, xw - sx * 0.006))
        p.boite(x0, yk - 0.12, z_w - 0.07, x1, yk + 0.12, z_w + 0.06, "plastique_blanc", biseau=0.002, segments=1)
        x0, x1 = sorted((xw - sx * 0.006, xw - sx * 0.007))
        p.boite(x0, yk - 0.1, z_w - 0.05, x1, yk + 0.1, z_w + 0.04, "plastique_noir")
        for f in (0.3, 0.7):
            yl = by0 + f * (by1 - by0)
            zl2 = max(z_f + 0.3, z_w - 0.55)
            p.cylindre_axe((xw, yl, zl2), (xw - sx * 0.012, yl, zl2), 0.12, "inox_brosse", n=20)
            p.cylindre_axe((xw - sx * 0.01, yl, zl2), (xw - sx * 0.016, yl, zl2), 0.095, "verre", n=20)

    # ---- eau
    de = ep_c + 0.005
    p.boite(bx0 + de, by0 + de, z_f + 0.002, bx1 - de, by1 - de, z_w, "eau_piscine", lisse=False)

    # ---- échelles inox côté +Y
    ne = max(0, int(echelles))
    for k in range(ne):
        xe = (bx0 + bx1) / 2 if ne == 1 else bx0 + 0.9 + (bx1 - bx0 - 1.8) * k / (ne - 1)
        yw = by1 - ep_c            # face du carrelage
        z_bas = z_w - min(0.9, pe - 0.12)
        arc = _arc(0.15, h + 0.55, 0.27, 0, 180, 10)
        ligne = [(0.42, h)] + arc + [(-0.12, z_bas + 0.1), (-0.11, z_bas + 0.02), (-0.03, z_bas - 0.02)]
        for sx in (-1, 1):
            xr = xe + sx * 0.25
            _tube(p, [(xr, yw + u, z) for u, z in ligne], 0.021, "inox_brosse", n=10)
            p.cylindre(xr, yw + 0.42, h, h + 0.012, 0.04, "inox_brosse", n=12)
            p.cylindre_axe((xr, yw - 0.035, z_bas - 0.02), (xr, yw - 0.001, z_bas - 0.02), 0.025, "caoutchouc_noir", n=10)
        zm_ = z_m - 0.35
        while zm_ > z_bas + 0.05:
            p.boite(xe - 0.24, yw - 0.18, zm_ - 0.02, xe + 0.24, yw - 0.06, zm_, "inox_brosse", biseau=0.004, segments=1)
            zm_ -= 0.3

    # ---- escalier d'accès (structure blanche, marches en teck, nez inox)
    if escalier:
        for k in range(n_m - 1):  # une colonne par marche, jointives (pas de faces superposées)
            yk = -P / 2 + k * giron
            zk = (k + 1) * hm
            p.boite(-L / 2, yk, 0.0, L / 2, yk + giron, zk - 0.03, blanc)
            p.boite(-L / 2, yk - 0.0, zk - 0.03, L / 2, yk + giron, zk, "sol_teck", biseau=0.004, segments=1)
            p.boite(-L / 2 + 0.002, yk, zk - 0.004, L / 2 - 0.002, yk + 0.05, zk + 0.002, "inox_brosse")

    # ---- garde-corps vitré (main courante à 1,05 m) et rampes de l'escalier
    if garde_corps:
        rg = 0.024
        xg, yg = L / 2 - 0.05, P / 2 - 0.05     # axe des poteaux (platines de 4 cm de rayon dans l'emprise)
        chemin = [(-xg, y_p0 + 0.04), (-xg, yg), (xg, yg), (xg, y_p0 + 0.04)]
        zr = h + 1.05
        _tube(p, [(x, y, zr) for x, y in _arrondir(chemin, 0.12, seg=3, ferme=False)], rg, "inox_brosse", n=10)
        for (xa, ya), (xb, yb) in zip(chemin, chemin[1:]):
            lg = math.hypot(xb - xa, yb - ya)
            nb = max(1, math.ceil(lg / 1.5))
            for i in range(nb + 1):
                f = i / nb
                x, y = xa + (xb - xa) * f, ya + (yb - ya) * f
                p.cylindre(x, y, h, zr, 0.025, "inox_brosse", n=12)
                p.cylindre(x, y, h, h + 0.01, 0.04, "inox_brosse", n=12)
            for i in range(nb):
                f0, f1 = (i + 0.04) / nb, (i + 0.96) / nb
                if abs(xb - xa) > abs(yb - ya):
                    p.boite(xa + (xb - xa) * f0, ya - 0.006, h + 0.06, xa + (xb - xa) * f1, ya + 0.006, h + 0.98, "verre")
                else:
                    y0_, y1_ = sorted((ya + (yb - ya) * f0, ya + (yb - ya) * f1))
                    p.boite(xa - 0.006, y0_, h + 0.06, xa + 0.006, y1_, h + 0.98, "verre")
        if escalier:
            for sx in (-1, 1):
                x = sx * xg
                y_b = -P / 2 + giron / 2
                z_b = hm
                pts = [(x, y_b, z_b + 0.9), (x, y_p0 + 0.04, h + 1.05)]
                _tube(p, [(x, y_b, z_b + 0.9 - 0.06), (x, y_b, z_b + 0.9)] + [pts[1]], rg, "inox_brosse", n=10)
                nposts = max(1, math.ceil((y_p0 - y_b) / 1.2))
                for i in range(nposts):
                    f = i / nposts
                    yy = y_b + (y_p0 + 0.04 - y_b) * f
                    kk = min(n_m - 2, max(0, int((yy + P / 2) / giron)))
                    zz = (kk + 1) * hm
                    ztop = z_b + 0.9 + (h + 1.05 - z_b - 0.9) * f
                    p.cylindre(x, yy, zz, ztop, 0.022, "inox_brosse", n=12)
                for frac in (0.36, 0.68):
                    _tube(p, [(x, y_b, hm + frac * 0.9), (x, y_p0 + 0.04, h + frac * 1.05)], 0.008, "inox_brosse", n=8)
    return p.objet()


# ------------------------------------------------------------------ jacuzzi
def creer_jacuzzi(diametre=2.20, largeur=None, profondeur=None, hauteur=0.90, marches=True, habillage="bois_teck",
                  coque="plastique_blanc"):
    """Spa circulaire posé sur le pont : habillage en douelles de teck, margelle et coque acryliques, banquette
    circulaire 0,45 m sous le bord, buses, eau 0,15 m sous le bord, trois marches et main courante côté -Y.
    diametre : de la cuve ; largeur, profondeur : emprise imposée (la cuve et les marches s'y logent)."""
    giron, n_m = 0.28, 3
    avance = n_m * giron - 0.15 if marches else 0.0
    D = diametre
    if largeur:
        D = min(D, largeur)
    if profondeur:
        D = min(D, profondeur - avance)
    R, H = D / 2, hauteur
    q = Piece("cuve", angle_lisse=ANGLE_LISSE)
    n = 48
    r_i = R - 0.18                 # bord intérieur de la margelle
    z_s = H - 0.45                 # dessus de la banquette
    z_f = max(0.05, H - 0.85)      # fond
    r_s = r_i - 0.44               # bord de la banquette
    z_w = H - 0.15

    # ---- socle en retrait et habillage en douelles (facettes vives)
    q.cylindre(0, 0, 0.0, 0.05, R - 0.045, "plastique_noir", n=n)
    q.cylindre(0, 0, 0.05, H - 0.045, R - 0.012, habillage, n=n, lisse=False, capuchons=False)
    q.cylindre(0, 0, 0.05, 0.075, R - 0.008, "inox_brosse", n=n)
    # ---- margelle (bord) à nez arrondi
    bord = _arrondir([(r_i - 0.02, H - 0.05), (R, H - 0.05), (R, H), (r_i - 0.02, H)], [0.008, 0.0, 0.012, 0.02], seg=2)
    _anneau_revolution(q, bord, coque, n=n)
    # ---- coque : solide de révolution (dessous, paroi extérieure cachée, dossier, banquette, puits, fond)
    interieur = _arrondir([(r_i + 0.005, H - 0.05), (r_i - 0.06, z_s), (r_s, z_s), (r_s - 0.03, z_f), (0.0, z_f)],
                          [0, 0.05, 0.03, 0.05, 0], seg=2, ferme=False)
    q.revolution([(0.0, z_f - 0.04), (R - 0.03, z_f - 0.04), (R - 0.03, H - 0.05)] + interieur, coque, n=n)
    # ---- eau

    def r_paroi(z):
        return r_i - 0.06 + 0.065 * (z - z_s) / (H - 0.05 - z_s)
    eau = [(0.0, z_f + 0.004), (r_s - 0.034, z_f + 0.004), (r_s - 0.004, z_s + 0.004), (r_paroi(z_s) - 0.004, z_s + 0.004),
           (r_paroi(z_w) - 0.004, z_w), (0.0, z_w)]
    q.revolution(eau, "eau_piscine", n=n)
    # ---- buses de massage dans le dossier
    zb = z_s + 0.17
    for k in range(9):
        ang = math.radians(-90 + 360 * (k + 0.5) / 9)
        if abs(math.degrees(ang) + 90) < 30:
            continue
        rp = r_paroi(zb)
        c, s = math.cos(ang), math.sin(ang)
        q.cylindre_axe((c * (rp + 0.01), s * (rp + 0.01), zb), (c * (rp - 0.008), s * (rp - 0.008), zb), 0.028, "chrome", n=12)
        q.cylindre_axe((c * (rp - 0.006), s * (rp - 0.006), zb), (c * (rp - 0.011), s * (rp - 0.011), zb), 0.012,
                       "plastique_noir", n=8)
    # ---- marches et main courante
    if marches:
        W = min(1.1, 0.6 * D)
        hk = H / (n_m + 1)
        y_s0 = -R + 0.15 - n_m * giron
        for k in range(n_m):  # colonnes jointives, la dernière s'engage sous l'habillage
            y_fin = y_s0 + (k + 1) * giron if k < n_m - 1 else -R + 0.15
            q.boite(-W / 2, y_s0 + k * giron, 0.0, W / 2, y_fin, (k + 1) * hk, habillage, biseau=0.006, segments=1)
        xm = W / 2 - 0.09
        yb = y_s0 + (n_m - 1) * giron + 0.07
        y_seat = -math.sqrt(max(0.01, (r_i - 0.2) ** 2 - xm ** 2))
        ligne = _arrondir([(yb, n_m * hk), (yb, H + 0.5), (y_seat, H + 0.5), (y_seat, z_s)], [0, 0.14, 0.14, 0], seg=4,
                          ferme=False)
        _tube(q, [(xm, y, z) for y, z in ligne], 0.02, "inox_brosse", n=10)
        q.cylindre(xm, yb, n_m * hk, n_m * hk + 0.01, 0.04, "inox_brosse", n=12)
        q.cylindre(xm, y_seat, z_s, z_s + 0.01, 0.035, "inox_brosse", n=12)
    p = Piece("Jacuzzi", angle_lisse=ANGLE_LISSE)
    p.ajouter(q, translation(0, avance / 2, 0))
    q.bm.free()
    return p.objet()


# ------------------------------------------------------------------ douche
def creer_douche_exterieure(largeur=0.90, profondeur=0.90, hauteur=2.30, base="caillebotis", finition="inox_brosse"):
    """Douche de plage : colonne inox 100 x 100 au fond (+Y), col de cygne et pomme de pluie Ø 0,26 m,
    bouton poussoir temporisé à 1,10 m, douche de pieds à 0,45 m.
    base : "caillebotis" (teck), "bac" (receveur en résine) ou "aucune"."""
    L, P, H = largeur, profondeur, hauteur
    p = Piece("Douche extérieure", angle_lisse=ANGLE_LISSE)
    c = 0.10
    yc = P / 2 - 0.02 - c / 2
    yf = yc - c / 2                    # face avant de la colonne
    # ---- platine et colonne
    p.boite(-0.1, yc - 0.085, 0.0, 0.1, P / 2 - 0.004, 0.012, finition, biseau=0.003, segments=1)
    p.boite(-c / 2, yc - c / 2, 0.012, c / 2, yc + c / 2, H - 0.13, finition, biseau=0.012, segments=2)
    p.boite(-c / 2 - 0.004, yc - c / 2 - 0.004, H - 0.14, c / 2 + 0.004, yc + c / 2 + 0.004, H - 0.12, finition,
            biseau=0.006, segments=2)
    # ---- col de cygne et pomme de pluie
    r_h = min(0.13, L / 2 - 0.02)
    y_h = max(yc - 0.46, -P / 2 + 0.01 + r_h)
    col = _arrondir([(yc, H - 0.15), (yc, H - 0.03), (y_h, H - 0.03), (y_h, H - 0.06)], [0, 0.1, 0.03, 0], seg=4, ferme=False)
    _tube(p, [(0.0, y, z) for y, z in col], 0.016, "chrome", n=10)
    p.cylindre(0, y_h, H - 0.085, H - 0.06, r_h, "chrome", n=32, biseau=0.006, segments=2)
    p.cylindre(0, y_h, H - 0.088, H - 0.083, r_h - 0.015, "plastique_noir", n=32)
    # ---- commandes
    for z, r in ((1.10, 0.034), (0.62, 0.026)):
        p.cylindre_axe((0, yf + 0.002, z), (0, yf - 0.012, z), r, "chrome", n=16)
        p.cylindre_axe((0, yf - 0.012, z), (0, yf - 0.02, z), r * 0.6, "inox_brosse", n=12)
    lavepieds = _arrondir([(yf, 0.45), (yf - 0.09, 0.45), (yf - 0.09, 0.40)], [0, 0.03, 0], seg=3, ferme=False)
    _tube(p, [(0.0, y, z) for y, z in lavepieds], 0.011, "chrome", n=8)
    p.cylindre(0, yf - 0.09, 0.385, 0.405, 0.016, "chrome", n=10)
    # ---- sol
    y_av, y_ar = -P / 2 + 0.004, yc - 0.09
    if base == "caillebotis":
        for x in (-L / 2 + 0.07, 0.0, L / 2 - 0.07):
            _latte_y(p, y_av + 0.02, y_ar - 0.02, x - 0.02, x + 0.02, 0.0, 0.022, "bois_teck", c=0.003, tout=True)
        lw, g = 0.045, 0.012
        n = max(2, round((y_ar - y_av + g) / (lw + g)))
        lw = (y_ar - y_av - (n - 1) * g) / n
        for i in range(n):
            yy = y_av + i * (lw + g)
            _latte_x(p, -L / 2 + 0.004, L / 2 - 0.004, yy, yy + lw, 0.022, 0.044, "bois_teck", c=0.004, tout=True)
    elif base == "bac":
        b = 0.05
        p.boite(-L / 2 + 0.004, y_av, 0.0, L / 2 - 0.004, y_ar, 0.025, "plastique_gris")
        p.boite(-L / 2 + 0.004, y_av, 0.025, L / 2 - 0.004, y_av + b, 0.06, "plastique_gris", biseau=0.01, segments=2)
        p.boite(-L / 2 + 0.004, y_ar - b, 0.025, L / 2 - 0.004, y_ar, 0.06, "plastique_gris", biseau=0.01, segments=2)
        p.boite(-L / 2 + 0.004, y_av + b - 0.01, 0.025, -L / 2 + 0.004 + b, y_ar - b + 0.01, 0.06, "plastique_gris",
                biseau=0.01, segments=2)
        p.boite(L / 2 - 0.004 - b, y_av + b - 0.01, 0.025, L / 2 - 0.004, y_ar - b + 0.01, 0.06, "plastique_gris",
                biseau=0.01, segments=2)
        p.boite(-L / 2 + b + 0.03, y_ar - b - 0.07, 0.025, L / 2 - b - 0.03, y_ar - b - 0.01, 0.029, finition)
        for i in range(12):
            x = -L / 2 + b + 0.05 + i * (L - 2 * b - 0.1) / 11
            p.boite(x - 0.003, y_ar - b - 0.065, 0.029, x + 0.003, y_ar - b - 0.015, 0.0295, "plastique_noir")
    return p.objet()


# ------------------------------------------------------------------ poubelle de tri
COULEURS_TRI = {"jaune": "peinture_jaune", "vert": "peinture_verte", "bleu": "peinture_bleue", "gris": "peinture_grise",
                "rouge": "peinture_rouge", "blanc": "peinture_blanche"}


def creer_poubelle_tri(largeur=1.20, profondeur=0.45, hauteur=1.00, flux=("gris", "jaune", "vert"), corps="inox_brosse"):
    """Borne de tri sélectif : un module par flux, bandeau de couleur et ouverture adaptée (vert = verre : trou rond,
    bleu = papier : fente, jaune = emballages : rectangle, autres = trappe basculante), porte d'accès au conteneur,
    toit incliné vers l'avant, socle en retrait."""
    L, P, H = largeur, profondeur, hauteur
    flux = list(flux)[:4] or ["gris"]
    nf = len(flux)
    w = L / nf
    p = Piece("Borne de tri", angle_lisse=ANGLE_LISSE)
    yA = -P / 2
    p.boite(-L / 2 + 0.03, yA + 0.04, 0.0, L / 2 - 0.03, P / 2 - 0.03, 0.07, "metal_noir")
    p.boite(-L / 2 + 0.004, yA + 0.012, 0.07, L / 2 - 0.004, P / 2, H - 0.06, corps, biseau=0.008, segments=2)
    p.extrusion_profil([(yA, H - 0.075), (P / 2, H - 0.075), (P / 2, H), (yA, H - 0.035)], -L / 2, L / 2, corps,
                       biseau=0.006, segments=1)
    for i, f in enumerate(flux):
        x0, x1 = -L / 2 + i * w, -L / 2 + (i + 1) * w
        xm = (x0 + x1) / 2
        coul = COULEURS_TRI.get(f, "peinture_grise")
        # bandeau de couleur et ouverture
        zb0, zb1 = H - 0.34, H - 0.09
        p.boite(x0 + 0.014, yA + 0.004, zb0, x1 - 0.014, yA + 0.014, zb1, coul, biseau=0.004, segments=1)
        zc = (zb0 + zb1) / 2
        if f == "vert":
            r = min(0.075, 0.3 * w)
            p.cylindre_axe((xm, yA + 0.006, zc), (xm, yA + 0.0005, zc), r + 0.012, "caoutchouc_noir", n=24)
            p.cylindre_axe((xm, yA + 0.007, zc), (xm, yA + 0.0002, zc), r, "plastique_noir", n=24)
        elif f == "bleu":
            lo = min(0.28, w - 0.12)
            p.boite(xm - lo / 2 - 0.012, yA + 0.001, zc - 0.03, xm + lo / 2 + 0.012, yA + 0.006, zc + 0.03, "caoutchouc_noir",
                    biseau=0.004, segments=1)
            p.boite(xm - lo / 2, yA + 0.0002, zc - 0.016, xm + lo / 2, yA + 0.007, zc + 0.016, "plastique_noir")
        elif f == "jaune":
            lo = min(0.24, w - 0.14)
            p.boite(xm - lo / 2 - 0.012, yA + 0.001, zc - 0.085, xm + lo / 2 + 0.012, yA + 0.006, zc + 0.085,
                    "caoutchouc_noir", biseau=0.004, segments=1)
            p.boite(xm - lo / 2, yA + 0.0002, zc - 0.07, xm + lo / 2, yA + 0.007, zc + 0.07, "plastique_noir")
        else:
            lo = min(0.27, w - 0.12)
            p.boite(xm - lo / 2 - 0.01, yA + 0.002, zc - 0.095, xm + lo / 2 + 0.01, yA + 0.006, zc + 0.095, "plastique_noir")
            p.boite(xm - lo / 2, yA + 0.0005, zc - 0.085, xm + lo / 2, yA + 0.003, zc + 0.085, corps, biseau=0.003, segments=1)
            p.boite(xm - 0.06, yA + 0.0001, zc + 0.05, xm + 0.06, yA + 0.0009, zc + 0.065, "plastique_noir")
        # porte d'accès au conteneur
        p.boite(x0 + 0.014, yA + 0.006, 0.10, x1 - 0.014, yA + 0.014, H - 0.37, corps, biseau=0.004, segments=1)
        p.boite(xm - 0.07, yA + 0.0015, H - 0.43, xm + 0.07, yA + 0.007, H - 0.41, "plastique_noir", biseau=0.003, segments=1)
        p.cylindre_axe((x1 - 0.06, yA + 0.007, H - 0.42), (x1 - 0.06, yA + 0.0015, H - 0.42), 0.011, "chrome", n=10)
        p.boite(xm - 0.05, yA + 0.003, 0.16, xm + 0.05, yA + 0.007, 0.21, coul)  # rappel de couleur
    return p.objet()


# ------------------------------------------------------------------ abri fumeurs
def creer_abri_fumeurs(largeur=3.0, profondeur=1.8, hauteur=2.5, structure="metal_peint_blanc", toit="verre_fume",
                       banc=True, cendriers=None):
    """Abri fumeurs de pont : ouvert côté -Y, poteaux 80 x 80 (un tous les 2,4 m au fond), toit en verre fumé
    incliné vers l'arrière sur chevrons, parois vitrées au fond et sur les côtés (jour de ventilation de 0,25 m
    sous le toit), banc en teck sur consoles, cendriers sur pied.
    largeur : 1,2 à 12 m ; cendriers : nombre (défaut : un tous les 2,5 m)."""
    L, P, H = max(1.2, largeur), profondeur, hauteur
    p = Piece("Abri fumeurs", angle_lisse=ANGLE_LISSE)
    c = 0.08
    nb = max(1, math.ceil((L - 0.13) / 2.4))
    m = 0.065                                      # axe des poteaux : la platine (13 cm) reste dans l'emprise
    xp = [-L / 2 + m + i * (L - 2 * m) / nb for i in range(nb + 1)]
    yav, yar = -P / 2 + m, P / 2 - m
    z_av, z_ar = H, H - 0.14                       # dessus du toit à l'avant et à l'arrière

    def z_toit(y):
        return z_av + (z_ar - z_av) * (y + P / 2) / P

    hp = 0.14                                       # hauteur des poutres
    # ---- poteaux et platines
    poteaux = [(x, yar) for x in xp] + [(xp[0], yav), (xp[-1], yav)]
    if L > 6:
        poteaux += [(x, yav) for x in xp[2:-2:2]]
    for x, y in poteaux:
        zt = z_toit(y) - 0.012 - hp
        p.boite_c(x, y, zt / 2, c, c, zt, structure, biseau=0.006, segments=1)
        p.boite_c(x, y, 0.005, 2 * m - 0.002, 2 * m - 0.002, 0.01, structure, biseau=0.002, segments=1)
    # ---- poutres de rive (avant, arrière) et chevrons inclinés
    for y in (yav, yar):
        zt = z_toit(y) - 0.012
        p.boite(-L / 2, y - c / 2, zt - hp, L / 2, y + c / 2, zt, structure, biseau=0.005, segments=1)
    dy = hp / 2 * math.sin(math.atan2(z_av - z_ar, P)) + 0.001  # débord des angles d'un plat incliné
    for x in xp:
        _barre(p, (-P / 2 + dy, z_toit(-P / 2 + dy) - 0.012 - hp / 2), (P / 2 - dy, z_toit(P / 2 - dy) - 0.012 - hp / 2), hp,
               x - 0.03, x + 0.03, structure)
    # ---- couverture en verre
    p.extrusion_profil([(-P / 2, z_toit(-P / 2) - 0.012), (P / 2, z_toit(P / 2) - 0.012), (P / 2, z_toit(P / 2)),
                        (-P / 2, z_toit(-P / 2))], -L / 2, L / 2, toit)
    # ---- parois vitrées : lisses basse et haute, verre
    z0, z1 = 0.12, z_ar - 0.012 - hp - 0.25
    for i in range(nb):
        xa, xb = xp[i] + c / 2, xp[i + 1] - c / 2
        p.boite(xa, yar - 0.02, z0 - 0.05, xb, yar + 0.02, z0, structure)
        p.boite(xa, yar - 0.02, z1, xb, yar + 0.02, z1 + 0.05, structure)
        p.boite(xa, yar - 0.005, z0, xb, yar + 0.005, z1, "verre")
    for x in (xp[0], xp[-1]):
        ya, yb = yav + c / 2, yar - c / 2
        p.boite(x - 0.02, ya, z0 - 0.05, x + 0.02, yb, z0, structure)
        p.boite(x - 0.02, ya, z1, x + 0.02, yb, z1 + 0.05, structure)
        p.boite(x - 0.005, ya, z0, x + 0.005, yb, z1, "verre")
    # ---- banc en teck sur consoles fixées aux poteaux du fond
    if banc:
        zs = 0.45
        y1 = yar - c / 2 - 0.03
        y0 = y1 - 0.40
        for x in xp:
            _barre(p, (y0 + 0.03, zs - 0.045), (yar - c / 2, zs - 0.045), 0.05, x - 0.012, x + 0.012, structure)
            _barre(p, (yar - c / 2, 0.15), (y0 + 0.08, zs - 0.06), 0.04, x - 0.012, x + 0.012, structure)
        for k in range(4):
            ya = y0 + k * 0.102
            _latte_x(p, xp[0] + c / 2 + 0.01, xp[-1] - c / 2 - 0.01, ya, ya + 0.09, zs - 0.03, zs, "bois_teck", c=0.005,
                     tout=True)
    # ---- cendriers sur pied
    nc = cendriers if cendriers is not None else max(1, round(L / 2.5))
    for i in range(int(nc)):
        x = -L / 2 + L * (i + 0.5) / nc
        y = yav + 0.30
        p.cylindre(x, y, 0.0, 0.015, 0.16, "inox_brosse", n=24, biseau=0.004, segments=1)
        p.cylindre(x, y, 0.015, 0.86, 0.10, "inox_brosse", n=24)
        p.cylindre(x, y, 0.86, 0.90, 0.115, "inox_brosse", n=24, biseau=0.006, segments=1)
        p.cylindre(x, y, 0.895, 0.902, 0.09, "metal_noir", n=24)
        p.cylindre(x, y, 0.70, 0.74, 0.101, "plastique_noir", n=24)
    return p.objet()


CATALOGUE = {
    "transat": creer_transat,
    "chaise_longue_bois": creer_chaise_longue_bois,
    "table_exterieure": creer_table_exterieure,
    "chaise_exterieure": creer_chaise_exterieure,
    "parasol": creer_parasol,
    "banc_pont": creer_banc_pont,
    "jardiniere": creer_jardiniere,
    "piscine": creer_piscine,
    "jacuzzi": creer_jacuzzi,
    "douche_exterieure": creer_douche_exterieure,
    "poubelle_tri": creer_poubelle_tri,
    "abri_fumeurs": creer_abri_fumeurs,
}

VARIANTES = [
    ("transat", {}),
    ("transat", {"inclinaison": 70.0, "toile": "tissu_gris", "matelas": True}),
    ("transat", {"inclinaison": 0.0, "toile": "tissu_beige", "structure": "metal_peint_blanc", "roues": False}),
    ("chaise_longue_bois", {}),
    ("chaise_longue_bois", {"inclinaison": 60.0, "matelas": True}),
    ("chaise_longue_bois", {"inclinaison": 0.0, "roues": False}),
    ("table_exterieure", {}),
    ("table_exterieure", {"forme": "carree", "plateau": "bois_teck", "structure": "metal_noir"}),
    ("table_exterieure", {"forme": "carree", "largeur": 0.80, "profondeur": 0.80, "pied": "quatre", "lames": True}),
    ("table_exterieure", {"forme": "ronde", "largeur": 1.20, "profondeur": 0.80, "pied": "quatre",
                          "plateau": "stratifie_blanc", "structure": "metal_noir"}),
    ("chaise_exterieure", {}),
    ("chaise_exterieure", {"accoudoirs": True, "lames": "bois_teck", "structure": "metal_noir"}),
    ("parasol", {}),
    ("parasol", {"largeur": 2.5, "profondeur": 2.5, "toile": "tissu_bleu_marine", "mat": "bois_teck"}),
    ("parasol", {"ouvert": False}),
    ("banc_pont", {}),
    ("banc_pont", {"largeur": 3.6, "dossier": False}),
    ("banc_pont", {"largeur": 1.2, "accoudoirs": True, "structure": "metal_noir"}),
    ("jardiniere", {}),
    ("jardiniere", {"largeur": 1.0, "profondeur": 1.0, "hauteur": 0.70, "vegetation": "olivier"}),
    ("jardiniere", {"largeur": 2.4, "profondeur": 0.45, "vegetation": "graminees", "bac": "metal_peint_blanc"}),
    ("jardiniere", {"largeur": 1.8, "profondeur": 0.5, "vegetation": "haie", "bac": "metal_noir"}),
    ("piscine", {}),
    ("jacuzzi", {}),
    ("douche_exterieure", {}),
    ("douche_exterieure", {"base": "bac"}),
    ("poubelle_tri", {}),
    ("poubelle_tri", {"largeur": 1.2, "flux": ("bleu", "jaune", "vert")}),
    ("poubelle_tri", {"largeur": 0.45, "flux": ("gris",)}),
    ("abri_fumeurs", {}),
]
