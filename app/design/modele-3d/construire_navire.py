"""Construit le modèle 3D complet du Mega Serena dans Blender (v2 : tous les ponts, toutes les pièces, tout le mobilier).

Lancer :
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python construire_navire.py -- mega-serena.blend

Repère (mètres) : X le long du navire depuis le couple 0 (perpendiculaire arrière), vers l'avant ;
Y vers bâbord ; Z depuis la ligne de base (quille). Flottaison à 6,80 m (tirant d'eau maxi du cartouche).

Organisation pour la vue éclatée : tout ce qui appartient à un pont est rattaché à l'objet vide « Pont_N »
(N = 3, 5, 6 … 12). Écarter les ponts = déplacer ces vides en Z. Chaque vide porte « altitude_m ».

Sources et fiabilité (voir README.md) :
- ponts 6 à 12 : plan général officiel (GA Forship / Tekno Consulting) vectorisé (outils/vectoriser.py) : contour,
  cloisons, portes, salles, mobilier dessiné ; noms et types des salles, zones de mobilier, escaliers, ascenseurs,
  comptoirs, canots… lus sur le plan (donnees/semantique-pont-N.json) ;
- cabines 7xxx, 8xxx, 11xx : numéros lus par OCR sur le GA (donnees/cabines-ga.json) ;
- ponts 3 et 5 (garages) : RECONSTRUITS, la feuille 3/3 du GA manque (voir garages.py) ; véhicules illustratifs ;
- formes de carène sous la flottaison : reconstruction plausible, pas un plan de formes.
(La v1, maquette simplifiée, est dans l'historique git : commit f86c9a9.)
"""
import bpy, bmesh, json, math, sys
from pathlib import Path
from mathutils import Vector

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
SORTIE = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else ICI / "mega-serena.blend"
if not SORTIE.is_absolute():
    SORTIE = ICI / SORTIE

# ------------------------------------------------------------------ cotes (cartouche du GA)
LOA, B_MOULE, TIRANT_EAU, TIRANT_AIR = 175.48, 30.30, 6.80, 43.00
B2 = B_MOULE / 2
PONTS = {3: 8.8, 5: 14.0, 6: 16.5, 7: 19.8, 8: 22.025, 9: 24.75, 10: 27.75, 11: 30.5, 12: 34.15}
SUIVANT = {3: 14.0, 5: 16.5, 6: 19.8, 7: 22.025, 8: 24.75, 9: 27.75, 10: 30.5, 11: 34.15, 12: None}
ECART_ECLATE = 7.0      # écart supplémentaire entre deux ponts en vue éclatée (m), repris par la visionneuse


def lerp(a, b, t): return a + (b - a) * t
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def interp(pts, x):
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1: return lerp(y0, y1, (x - x0) / (x1 - x0))
    return pts[-1][1]


# ------------------------------------------------------------------ scène propre
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
import interieur, garages  # noqa: E402  (après la remise à zéro : le cache de maillages en dépend)
from materiaux import materiau, srgb  # noqa: E402


def collection(nom, parent=None):
    c = bpy.data.collections.new(nom)
    (parent or scene.collection).children.link(c)
    return c


NOMS_COLL = ("Coque", "Ponts", "Facades", "Cloisons", "Cabines", "Mobilier", "Equipements_ponts", "Garages", "Vehicules",
             "Salles", "Equipements", "Calques_plan", "Environnement")
C = {n: collection(n) for n in NOMS_COLL}


# ------------------------------------------------------------------ constructeur de maillage simple (coque, cheminée)
class Maillage:
    def __init__(self):
        self.v, self.f, self.mi = [], [], []

    def face(self, idx, m=0):
        self.f.append(idx); self.mi.append(m)

    def boite(self, x0, x1, y0, y1, z0, z1, m=0):
        b = len(self.v)
        self.v += [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.face([b + i for i in q], m)

    def objet(self, nom, coll, mats, lisse=False, props=None, parent=None, souder=False):
        me = bpy.data.meshes.new(nom)
        me.from_pydata(self.v, [], self.f)
        if self.mi:
            me.polygons.foreach_set("material_index", self.mi)
        me.update()
        if souder:
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me); bm.free()
        for m in mats:
            me.materials.append(materiau(m) if isinstance(m, str) else m)
        if lisse:
            me.shade_smooth()
        o = bpy.data.objects.new(nom, me)
        coll.objects.link(o)
        for k, v in (props or {}).items():
            o[k] = v
        if parent:
            o.parent = parent
        return o


# Un vide par pont : la vue éclatée déplace simplement ces vides.
PIVOT = {}
for i, (p, z) in enumerate(PONTS.items()):
    e = bpy.data.objects.new(f"Pont_{p}", None)
    e.empty_display_type = "PLAIN_AXES"; e["pont"] = p; e["altitude_m"] = z
    e["ecart_eclate_m"] = i * ECART_ECLATE
    C["Ponts"].objects.link(e); PIVOT[p] = e

# ------------------------------------------------------------------ carène (lignes d'eau), découpée par tranche de pont
ETRAVE = [(0.0, 146.0), (0.8, 152.6), (2.2, 156.9), (4.2, 158.2), (5.6, 157.0), (6.5, 154.6), (8.0, 155.2),
          (11.0, 157.1), (14.0, 159.2), (17.6, 161.7), (19.8, 162.8)]
VOUTE = [(0.0, 13.0), (1.2, 8.0), (3.2, 3.0), (4.6, -2.0), (5.6, -8.0), (6.5, -11.0), (19.8, -11.3)]


def x_arriere(z): return interp(VOUTE, z)
def x_avant(z): return interp(ETRAVE, z)


def demi_largeur(x, z):
    xa, xf = x_arriere(z), x_avant(z)
    xm_a, xm_f = 22.0, 108.0
    y = B2
    if x > xm_f:
        s = clamp((x - xm_f) / max(xf - xm_f, 1e-3))
        if z <= 6.8:
            t = clamp((z - 2.0) / 4.8); p, q = lerp(2.0, 1.7, t), lerp(0.55, 0.8, t)
        else:
            t = clamp((z - 6.8) / 9.0); p, q = lerp(1.7, 2.4, t), lerp(0.8, 0.55, t)
        y = B2 * max(0.0, 1 - s ** p) ** q
        if x > 146 and z < 7.0:  # bulbe d'étrave
            bulbe = 2.4 * math.sqrt(max(0.0, 1 - ((z - 3.3) / 3.5) ** 2))
            y = min(y, lerp(y, bulbe, smooth((x - 140) / 8)))
    elif x < xm_a:
        r = clamp((x - xa) / max(xm_a - xa, 1e-3))
        w0 = 0.93 if z >= 7.5 else lerp(0.22, 0.93, clamp((z - 2.5) / 5.0))
        y = B2 * lerp(w0, 1.0, smooth(r) ** 0.8)
    R = 2.6  # rayon de bouchain
    if z < R:
        y -= R * (1 - math.sqrt(max(0.0, 1 - (1 - z / R) ** 2)))
    return max(0.02, y)


def contour_coque(z, pas=1.0):
    xa, xf = x_arriere(z), x_avant(z)
    xs = [xa + k * pas for k in range(int((xf - xa) / pas))] + [xf]
    bas = [(x, -demi_largeur(x, z)) for x in xs]
    haut = [(x, demi_largeur(x, z)) for x in reversed(xs)]
    return bas + haut


# Livrée : textures de outils/livree.py, projetées de côté (mêmes bornes que LIVREE dans ce script-là)
LIVREE = (-15.0, 167.0, 6.0, 20.0)   # x0, x1, z0, z1


def materiau_image(nom, fichier, alpha=False):
    m = bpy.data.materials.get(nom)
    if m:
        return m
    m = bpy.data.materials.new(nom); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(str(ICI / "textures" / fichier))
    nt.links.new(t.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = 0.32
    p.inputs["Coat Weight"].default_value = 0.35
    if alpha:
        nt.links.new(t.outputs["Alpha"], p.inputs["Alpha"])
    m.diffuse_color = (*srgb("#FFD200"), 1)
    return m


def uv_livree(o):
    """UV par projection latérale : matériau 0 = tribord (avant à droite), 2 = bâbord (avant à gauche)."""
    x0, x1, z0, z1 = LIVREE
    me = o.data
    lay = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = (co.x - x0) / (x1 - x0)
            lay.data[li].uv = (1 - u if poly.material_index == 2 else u, (co.z - z0) / (z1 - z0))


def carene():
    Z = [0.0, 0.25, 0.6, 1.1, 1.7, 2.4, 3.2, 4.1, 5.0, 5.9, 6.8, 7.8, 8.8, 9.9, 11.2, 12.6, 14.0, 15.2, 16.5, 18.1, 19.8]
    TRANCHES = [(0.0, 8.8, 3, "Carene_oeuvres_vives"), (8.8, 14.0, 3, "Coque_pont_3"), (14.0, 16.5, 5, "Coque_pont_5"),
                (16.5, 19.8, 6, "Coque_pont_6")]
    N = 160
    pts = {}
    for i, z in enumerate(Z):
        xa, xf = x_arriere(z), x_avant(z)
        for j in range(N + 1):
            u = 0.5 - 0.5 * math.cos(math.pi * j / N)
            x = lerp(xa, xf, u)
            y = 0.0 if j == N else demi_largeur(x, z)
            pts[(i, j, 0)] = (x, y, z); pts[(i, j, 1)] = (x, -y, z)
    for z0, z1, p, nom in TRANCHES:
        mb = Maillage(); idx = {}

        def v(k):
            if k not in idx:
                idx[k] = len(mb.v); mb.v.append(pts[k])
            return idx[k]
        for i in range(len(Z) - 1):
            zc = (Z[i] + Z[i + 1]) / 2
            if not (z0 <= zc < z1):
                continue
            m = 1 if zc < TIRANT_EAU else 0
            for j in range(N):   # côté 0 : y > 0, bâbord (matériau 2) ; côté 1 : tribord (matériau 0)
                mb.face([v((i, j, 0)), v((i, j + 1, 0)), v((i + 1, j + 1, 0)), v((i + 1, j, 0))], m or 2)
                mb.face([v((i, j, 1)), v((i + 1, j, 1)), v((i + 1, j + 1, 1)), v((i, j + 1, 1))], m)
            mb.face([v((i, 0, 0)), v((i + 1, 0, 0)), v((i + 1, 0, 1)), v((i, 0, 1))], m)      # tableau arrière
        if z0 == 0.0:
            for j in range(N):
                mb.face([v((0, j, 0)), v((0, j, 1)), v((0, j + 1, 1)), v((0, j + 1, 0))], 1)    # fond plat
        o = mb.objet(nom, C["Coque"], [materiau_image("livree_tribord", "livree-tribord.png"), "antifouling",
                                       materiau_image("livree_babord", "livree-babord.png")],
                     lisse=True, parent=PIVOT[p], souder=True,
                     props={"pont": p, "source": "profil GA ; formes sous flottaison reconstruites",
                            "livree": "textures/livree-*.png (outils/livree.py)"})
        uv_livree(o)


carene()

# hublots de coque (ponts 5 et 6), porte latérale et rampe arrière (relevées sur le profil)
for z, p in ((14.25, 5), (16.55, 6)):
    mb = Maillage()
    x = 22.0
    while x < 136:
        if not (58 < x < 62 or 96 < x < 100):
            for sg in (1, -1):
                y = sg * (demi_largeur(x, z) + 0.01)
                r = 0.24; n = 10
                b = len(mb.v)
                mb.v += [(x + r * math.cos(2 * math.pi * k / n), y, z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
                mb.face(list(range(b, b + n)) if sg < 0 else list(range(b + n - 1, b - 1, -1)), 0)
        x += 2.35 if int(x) % 12 else 3.6
    mb.objet(f"Hublots_pont_{p}", C["Coque"], ["verre_fume"], parent=PIVOT[p])
mb = Maillage()
for sg in (1, -1):
    y = sg * (demi_largeur(4, 15) + 0.02)
    mb.boite(-0.5, 8.0, y - 0.01, y + 0.01, 12.9, 17.1, 0)
mb.boite(-11.45, -11.35, -8.0, 8.0, 8.9, 15.6, 0)
mb.objet("Rampe_arriere_et_porte_laterale", C["Coque"], ["metal_peint_gris"], parent=PIVOT[3],
         props={"fiabilite": "position relevée sur le profil du GA"})

# ------------------------------------------------------------------ ponts 6 à 12 : intérieur complet depuis le GA
CABINES = {}
for c in json.loads((ICI / "donnees" / "cabines-ga.json").read_text()):
    CABINES.setdefault(c["pont"], []).append(c)
# 8126 et 8127 (proposées au check-in, absentes de l'OCR) : l'interpolation de outils/cabines_m.py les a prolongées
# dans l'axe de la rangée 8120-8125, au-delà du pont. Sur le plan du check-in, elles forment avec 8125 une rangée
# transversale de trois cabines de même forme : on les pose à côté de 8125, vers l'axe (source « svg-relatif »,
# comme 8125 : position à vérifier).
_c8 = {c["numero"]: c for c in CABINES.get(8, [])}
for k, n in enumerate(("8126", "8127"), 1):
    c, ref = _c8.get(n), _c8.get("8125")
    if c and ref and c["source"] == "interpole" and c["x"] > ref["x"] + 5:
        h = ref["y_haut"] - ref["y_bas"]
        c.update(x=ref["x"], l=ref["l"], y=round(ref["y"] + k * h, 2), y_haut=round(ref["y_haut"] + k * h, 2),
                 y_bas=round(ref["y_bas"] + k * h, 2), source="svg-relatif")
COLLS = {k: C[k] for k in ("Ponts", "Facades", "Cloisons", "Cabines", "Mobilier", "Equipements_ponts", "Salles", "Garages", "Vehicules")}
# Cabines « vitrines » meublées (les autres n'ont que leur sol cliquable et leur porte) : sur les ponts 7 et 8,
# une extérieure et une intérieure vers le milieu du navire, plus la plus grande (suite probable).
VITRINES = set()
for p in (7, 8):
    cs = [c for c in CABINES.get(p, []) if c["source"] != "svg-relatif"]
    ext = lambda c: c["y_haut"] > 13.6 or c["y_bas"] < -13.6
    for groupe in ([c for c in cs if ext(c)], [c for c in cs if not ext(c)]):
        if groupe:
            VITRINES.add(min(groupe, key=lambda c: abs(c["x"] - 75))["numero"])
    if cs:
        VITRINES.add(max(cs, key=lambda c: c["l"] * (c["y_haut"] - c["y_bas"]))["numero"])
# Escaliers et ascenseurs lus sur le pont 8, prolongés vers les ponts 9 à 12 là où le plan dessine un hall
f8 = ICI / "donnees" / "semantique-pont-8.json"
CAGES = [dict(e) for e in json.loads(f8.read_text())["equipements"] if e["type"] in ("escalier", "ascenseur")] if f8.exists() else []
STATS = {}
for p in (6, 7, 8, 9, 10, 11, 12):
    STATS[p] = interieur.construire_pont(p, PONTS[p], SUIVANT[p], PIVOT[p], COLLS, CABINES,
                                         cages_sup=CAGES if p >= 9 else None, vitrines=VITRINES)
print("cabines vitrines :", sorted(VITRINES))

# ------------------------------------------------------------------ garages 3 et 5 (reconstruits), véhicules du pont 6
for p in (3, 5):
    garages.construire_garage(p, PONTS[p], SUIVANT[p], PIVOT[p], COLLS, contour_coque, demi_largeur)
plan6 = json.loads((ICI / "donnees" / "plan-pont-6.json").read_text())
boites6 = []
for mur in plan6["murs"]:
    if mur["type"] == "cloison":
        xs = [q[0] for q in mur["pts"]]; ys = [q[1] for q in mur["pts"]]
        if max(xs) - min(xs) > 6 and max(ys) - min(ys) < 0.3 and abs(ys[0]) > 2.5:
            continue          # long trait longitudinal : bord de plateforme ou de file, pas un obstacle
        boites6.append((min(xs), max(xs), min(ys), max(ys)))
f6 = ICI / "donnees" / "semantique-pont-6.json"
if f6.exists():
    for e in json.loads(f6.read_text())["equipements"]:
        if e["type"] not in ("rampe_voitures", "plateforme_voitures"):
            boites6.append((min(e["x0"], e["x1"]), max(e["x0"], e["x1"]), min(e["y0"], e["y1"]), max(e["y0"], e["y1"])))
xs6 = [z[0] for z in garages.ZONES[6]] + [z[1] for z in garages.ZONES[6]]
garages.stationner(6, PONTS[6], PIVOT[6], COLLS, demi_largeur, min(xs6) + 1, max(xs6) - 1, boites6, 2.6,
                   [("voiture", 4.4, 1.82, 1.5, 8), ("camionnette", 5.2, 2.0, 2.5, 1)], graine=6, exclure_y=(-2.2, 2.2))


# ------------------------------------------------------------------ cheminée, mât (pont 12)
def loft_superellipse(nom, sections, coll, m_cote, m_haut, n=48, expo=4.0, parent=None):
    """sections : (z, x_centre, demi_longueur, demi_largeur)."""
    mb = Maillage()
    rings = []
    for z, xc, a, b in sections:
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / n
            c, s = math.cos(t), math.sin(t)
            x = xc + a * math.copysign(abs(c) ** (2 / expo), c)
            y = b * math.copysign(abs(s) ** (2 / expo), s)
            ring.append(len(mb.v)); mb.v.append((x, y, z))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(n):
            mb.face([r0[k], r0[(k + 1) % n], r1[(k + 1) % n], r1[k]], 0)
    mb.face(rings[-1], 1)
    return mb.objet(nom, coll, [m_cote, m_haut], lisse=True, parent=parent)


# Cheminée : base 40,0–62,8 m au pont 12, sommet 45,5–60,4 m à 44 m (vue longitudinale), largeur 9,5 m (pont 12)
# Bandes relevées sur les photos du Mega Serena (front/src/three/livreeReelle.ts, Mohammed) : bleu marine jusqu'à
# 17 % de la hauteur, jaune jusqu'à 63 %, noir au-dessus.
SECTIONS_CHEMINEE = [(34.15, 51.4, 11.4, 4.75), (39.0, 52.2, 9.8, 4.4), (42.6, 52.8, 7.9, 3.95), (44.0, 52.95, 7.45, 3.8)]


def section_cheminee(z):
    for s0, s1 in zip(SECTIONS_CHEMINEE, SECTIONS_CHEMINEE[1:]):
        if z <= s1[0]:
            t = (z - s0[0]) / (s1[0] - s0[0])
            return tuple([z] + [lerp(s0[k], s1[k], t) for k in (1, 2, 3)])
    return SECTIONS_CHEMINEE[-1]


Z_MARINE, Z_NOIR = lerp(34.15, 44.0, 0.17), lerp(34.15, 44.0, 0.63)
for nom, za, zb, mat in (("Cheminee_base", 34.15, Z_MARINE, "peinture_marine"), ("Cheminee", Z_MARINE, Z_NOIR, "peinture_jaune"),
                         ("Cheminee_haut", Z_NOIR, 44.0, "metal_noir")):
    zs = [za] + [s[0] for s in SECTIONS_CHEMINEE if za < s[0] < zb] + [zb]
    loft_superellipse(nom, [section_cheminee(z) for z in zs], C["Equipements"], mat, "metal_noir", parent=PIVOT[12])
# Tête de Maure de chaque côté de la cheminée (sur les Corsica Ferries depuis 1989), 4 m de haut (zone relevée
# par Mohammed sur les photos), posée à 4 cm du flanc qui rentre de 4,61 m (z 36,1) à 4,26 m (z 40,1) de demi-largeur.
mb = Maillage()
for sg in (-1, 1):
    xa, xb, za, zb, ya, yb = 50.2, 54.2, 36.1, 40.1, 4.65, 4.30
    q = [(xa, sg * ya, za), (xb, sg * ya, za), (xb, sg * yb, zb), (xa, sg * yb, zb)]
    b0 = len(mb.v); mb.v += q
    mb.face([b0, b0 + 1, b0 + 2, b0 + 3] if sg < 0 else [b0 + 3, b0 + 2, b0 + 1, b0], 0)
o = mb.objet("Cheminee_tete_de_maure", C["Equipements"], [materiau_image("tete_de_maure", "tete-maure-cheminee.png", alpha=True)],
             parent=PIVOT[12], props={"source": "logo officiel (app/mobile/assets/marque) ; taille et place d'après photos"})
lay = o.data.uv_layers.new(name="UVMap")
for poly in o.data.polygons:
    for li in poly.loop_indices:
        co = o.data.vertices[o.data.loops[li].vertex_index].co
        u = (co.x - 50.2) / 4.0
        lay.data[li].uv = (u if co.y < 0 else 1 - u, (co.z - 36.1) / 4.0)
loft_superellipse("Cheminee_coiffe", [(42.6, 52.8, 7.95, 4.0), (44.05, 52.95, 7.5, 3.85)], C["Equipements"], "metal_noir", "metal_noir",
                  parent=PIVOT[12])
mb = Maillage()  # treillis d'échappement au sommet (jusqu'à environ 48 m)
for xx in (46.0, 50.0, 54.0, 58.0, 60.0):
    for yy in (-3.2, 3.2):
        mb.boite(xx - 0.15, xx + 0.15, yy - 0.15, yy + 0.15, 44.0, 47.8, 0)
for yy in (-3.2, 3.2):
    mb.boite(45.6, 60.4, yy - 0.18, yy + 0.18, 47.6, 47.9, 0)
for xx in (46.0, 52.0, 60.0):
    mb.boite(xx - 0.12, xx + 0.12, -3.2, 3.2, 47.6, 47.85, 0)
mb.objet("Cheminee_treillis", C["Equipements"], ["metal_peint_gris"], parent=PIVOT[12])
mb = Maillage()  # mât (x ≈ 119,5 m, jusqu'à ≈ 45,5 m) et radars
for k in range(12):
    z0 = 34.15 + k * 0.95; r = lerp(0.45, 0.22, k / 12)
    mb.boite(119.5 - r, 119.5 + r, -r, r, z0, z0 + 0.95, 0)
for z, l in ((40.0, 3.6), (42.1, 2.6)):
    mb.boite(117.8, 121.2, -l / 2, l / 2, z, z + 0.12, 0)
    mb.boite(119.3, 119.7, -l * 0.7, l * 0.7, z + 0.35, z + 0.5, 1)
mb.boite(116.0, 121.0, -0.06, 0.06, 43.0, 43.12, 0)
mb.objet("Mat_et_radars", C["Equipements"], ["peinture_blanche", "metal_noir"], parent=PIVOT[12])

# canots : posés par la lecture du pont 11 ; à défaut, positions relevées sur le plan du pont 11 (v1)
if not any(o.get("type") == "canot_sauvetage" for o in bpy.data.objects):
    for i, (x0, x1) in enumerate(((33.3, 43.4), (46.8, 56.9), (109.8, 119.9))):
        for cote in (1, -1):
            interieur.poser("canot_sauvetage", {"largeur": 3.6, "profondeur": 10.1}, (x0 + x1) / 2, cote * 12.3, 30.5 + 0.9, 90.0,
                            C["Equipements_ponts"], PIVOT[11], {"pont": 11, "type": "canot_sauvetage", "fiabilite": "plan du pont 11 (v1)"},
                            nom_objet=f"Canot_{i + 1}_{'babord' if cote > 0 else 'tribord'}")

# ------------------------------------------------------------------ calques du plan officiel (contrôle, non exportés)
for p in (7, 8, 9, 10, 11, 12):
    tex = ICI / "textures" / f"plan-pont-{p}.jpg"
    if not tex.exists():
        continue
    m = bpy.data.materials.new(f"Plan GA pont {p}"); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    img = nt.nodes.new("ShaderNodeTexImage"); img.image = bpy.data.images.load(str(tex))
    nt.links.new(img.outputs["Color"], bsdf.inputs["Base Color"])
    me = bpy.data.meshes.new(f"Calque_plan_{p}")
    x0, x1, y0, y1 = -14.0, 166.0, -16.0, 16.0
    z = PONTS[p] + 0.03
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [[0, 1, 2, 3]])
    uv = me.uv_layers.new(name="UV")
    for li, (u, v) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[li].uv = (u, v)
    me.materials.append(m)
    o = bpy.data.objects.new(f"Calque_plan_{p}", me); C["Calques_plan"].objects.link(o); o.parent = PIVOT[p]
    o.hide_render = True; o.hide_viewport = True

# ------------------------------------------------------------------ environnement : mer, ciel, soleil, caméras
bpy.ops.mesh.primitive_plane_add(size=2, location=(75, 0, TIRANT_EAU))
mer = bpy.context.active_object; mer.name = "Mer"
for c in mer.users_collection: c.objects.unlink(mer)
C["Environnement"].objects.link(mer)
oc = mer.modifiers.new("Ocean", "OCEAN")
oc.geometry_mode = "GENERATE"; oc.size = 1.0; oc.spatial_size = 1600; oc.resolution = 20
oc.wave_scale = 2.6; oc.choppiness = 1.4; oc.wind_velocity = 11.0; oc.wave_alignment = 0.4; oc.random_seed = 7
eau = bpy.data.materials.new("Eau de mer"); eau.use_nodes = True
pe = eau.node_tree.nodes["Principled BSDF"]
pe.inputs["Base Color"].default_value = (*srgb("#0A2E44"), 1)
pe.inputs["Roughness"].default_value = 0.14
mer.data.materials.append(eau)
bpy.ops.mesh.primitive_plane_add(size=30000, location=(75, 0, TIRANT_EAU - 0.35))
large = bpy.context.active_object; large.name = "Mer_lointaine"
for c in large.users_collection: c.objects.unlink(large)
C["Environnement"].objects.link(large); large.data.materials.append(eau)

w = bpy.data.worlds.new("Ciel"); scene.world = w; w.use_nodes = True
sky = w.node_tree.nodes.new("ShaderNodeTexSky")
for t in ("NISHITA", "MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "PREETHAM"):
    try:
        sky.sky_type = t; break
    except TypeError:
        continue
try:
    sky.sun_elevation = math.radians(34); sky.sun_rotation = math.radians(-62); sky.altitude = 20
except AttributeError:
    pass
bg = w.node_tree.nodes["Background"]; bg.inputs["Strength"].default_value = 0.35
w.node_tree.links.new(sky.outputs["Color"], bg.inputs["Color"])

soleil = bpy.data.lights.new("Soleil", "SUN"); soleil.energy = 3.2; soleil.angle = math.radians(0.6)
so = bpy.data.objects.new("Soleil", soleil); C["Environnement"].objects.link(so)
so.rotation_euler = (math.radians(56), 0, math.radians(-28))


def camera(nom, loc, cible, focale=50):
    cd = bpy.data.cameras.new(nom); cd.lens = focale; cd.clip_end = 3000
    o = bpy.data.objects.new(nom, cd); C["Environnement"].objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(cible) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


scene.camera = camera("Cam_trois_quarts_avant", (248, -118, 30), (78, 0, 17), 45)
camera("Cam_profil", (75, -330, 20), (75, 0, 22), 50)
camera("Cam_arriere", (-120, 95, 34), (40, 0, 18), 40)
camera("Cam_coupe", (70, -150, 115), (70, 0, 24), 35)
camera("Cam_eclatee", (215, -190, 120), (70, 0, 45), 40)

scene.render.engine = "CYCLES"
scene.cycles.samples = 128
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 2400, 1350
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
scene.view_settings.exposure = -0.9
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices: d.use = True
    scene.cycles.device = "GPU"
except Exception as ex:
    print("GPU non disponible, rendu CPU :", ex)

# métadonnées du modèle
scene["navire"] = "Mega Serena (IMO 7907659)"
scene["source"] = "Plan général Forship / Tekno Consulting, rév. 1, 11/12/2025"
scene["loa_m"] = LOA; scene["largeur_moulee_m"] = B_MOULE; scene["tirant_eau_m"] = TIRANT_EAU
scene["ecart_eclate_m"] = ECART_ECLATE
scene["objets_manquants"] = json.dumps(interieur.rapport_manquants(), ensure_ascii=False)

bpy.ops.wm.save_as_mainfile(filepath=str(SORTIE))
nb_cab = sum(1 for o in bpy.data.objects if o.name.startswith("Cabine_"))
nb_poses = sum(1 for o in bpy.data.objects if o.get("objet"))
faces = sum(len(me.polygons) for me in bpy.data.meshes)
print(f"OK {SORTIE.name} : {len(bpy.data.objects)} objets, {nb_cab} cabines, {nb_poses} objets posés, "
      f"{len(bpy.data.meshes)} maillages ({faces} faces uniques)")
print("objets manquants :", interieur.rapport_manquants())
