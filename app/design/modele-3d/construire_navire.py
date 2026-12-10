"""Construit le modèle 3D du Mega Serena dans Blender, à partir du plan général officiel (GA Forship / Tekno Consulting).

Lancer :
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python construire_navire.py -- mega-serena.blend

Repère (mètres) : X le long du navire depuis le couple 0 (perpendiculaire arrière), vers l'avant ;
Y vers bâbord ; Z depuis la ligne de base (quille). Flottaison à 6,80 m (tirant d'eau maxi du cartouche).

Sources et fiabilité (voir README.md) :
- cotes principales, altitudes des ponts 6 à 12, profil, cheminée, mât, canots : plan GA (cartouche + vue longitudinale) ;
- cabines des ponts 7, 8 et 11 : numéros lus par OCR sur le GA, positions mesurées (donnees/cabines-ga.json) ;
- formes de carène sous la flottaison et altitudes des ponts 3 et 5 : reconstruction plausible, PAS relevée sur un plan de formes ;
- zones de garage : relevées sur l'app (approximatives).
"""
import bpy, bmesh, json, math, sys
from pathlib import Path
from mathutils import Vector

ICI = Path(__file__).resolve().parent
SORTIE = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else ICI / "mega-serena.blend"
if not SORTIE.is_absolute():
    SORTIE = ICI / SORTIE

# ------------------------------------------------------------------ cotes (cartouche du GA)
LOA, B_MOULE, TIRANT_EAU, TIRANT_AIR = 175.48, 30.30, 6.80, 43.00
B2 = B_MOULE / 2
DEMI_SUPER = 14.25           # demi-largeur des ponts 7 à 11 mesurée sur le GA (539 px / 18,93 px/m)
PONTS = {3: 8.8, 5: 14.0, 6: 16.5, 7: 19.8, 8: 22.025, 9: 24.75, 10: 27.75, 11: 30.5, 12: 34.15}
X_ARRIERE_SUPER, X_AVANT_SUPER = -10.3, 143.5
X_ETRAVE = 162.8

def lerp(a, b, t): return a + (b - a) * t
def clamp(v, a=0.0, b=1.0): return max(a, min(b, v))
def smooth(t): t = clamp(t); return t * t * (3 - 2 * t)
def interp(pts, x):
    """Interpolation linéaire dans une liste triée de (x, y)."""
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1: return lerp(y0, y1, (x - x0) / (x1 - x0))
    return pts[-1][1]

# ------------------------------------------------------------------ scène propre
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"

def collection(nom, parent=None):
    c = bpy.data.collections.new(nom)
    (parent or scene.collection).children.link(c)
    return c

C = {n: collection(n) for n in ("Coque", "Superstructure", "Ponts", "Interieur", "Calques_plan", "Equipements", "Environnement")}

# ------------------------------------------------------------------ matériaux
def mat(nom, couleur, rough=0.5, metal=0.0, coat=0.0, emission=None, alpha=1.0, bruit=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*couleur, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if coat:
        p.inputs["Coat Weight"].default_value = coat
    if emission:
        p.inputs["Emission Color"].default_value = (*emission[0], 1)
        p.inputs["Emission Strength"].default_value = emission[1]
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
    if bruit:  # micro-relief de tôle peinte : bruit sur la rugosité et en bump
        n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 18; n.inputs["Detail"].default_value = 6
        r = nt.nodes.new("ShaderNodeMapRange"); r.inputs["To Min"].default_value = rough * 0.75; r.inputs["To Max"].default_value = rough * 1.3
        nt.links.new(n.outputs["Fac"], r.inputs["Value"]); nt.links.new(r.outputs["Result"], p.inputs["Roughness"])
        b = nt.nodes.new("ShaderNodeBump"); b.inputs["Strength"].default_value = bruit; b.inputs["Distance"].default_value = 0.002
        nt.links.new(n.outputs["Fac"], b.inputs["Height"]); nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    return m

def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)

M = {
    "coque_jaune": mat("Coque jaune", srgb("#FFD200"), 0.32, coat=0.35, bruit=0.08),   # jaune de coque : à confirmer (charte web : #FFED00)
    "antifouling": mat("Carène antifouling", srgb("#7A2A22"), 0.7, bruit=0.1),        # couleur de carène : non vérifiée
    "blanc": mat("Peinture blanche", srgb("#F2F3F2"), 0.38, coat=0.2, bruit=0.05),
    "pont_ext": mat("Pont extérieur", srgb("#5E7D6E"), 0.8, bruit=0.25),
    "dalle": mat("Dalle de pont", srgb("#C9CCCF"), 0.7),
    "vitre": mat("Vitrage", srgb("#1D2A3A"), 0.04, metal=0.6),
    "hublot": mat("Hublot", srgb("#111820"), 0.05, metal=0.7),
    "cheminee": mat("Cheminée", srgb("#FFD200"), 0.35, coat=0.3),
    "noir": mat("Noir mat", srgb("#1A1A1A"), 0.6),
    "acier": mat("Acier gris", srgb("#7D8288"), 0.45, metal=0.8),
    "canot": mat("Canot orange", srgb("#F26A1B"), 0.35, coat=0.4),
    "cloison": mat("Cloison cabine", srgb("#E9E2D6"), 0.6),
    "moquette": mat("Moquette", srgb("#252B6A"), 0.95),
    "literie": mat("Literie", srgb("#F4F2EE"), 0.85),
    "couverture": mat("Couverture", srgb("#3B5BA9"), 0.9),
    "sanitaire": mat("Bloc sanitaire", srgb("#FAFAFA"), 0.25),
    "hall": mat("Hall et escalier", srgb("#E9B97F"), 0.6),
    "public": mat("Espace public", srgb("#9CCB9C"), 0.7),
    "garage_vert": mat("Garage poisson", srgb("#12A74A"), 0.6),
    "garage_orange": mat("Garage étoile", srgb("#F07322"), 0.6),
    "garage_bleu": mat("Garage hippocampe", srgb("#00AEDB"), 0.6),
    "rambarde": mat("Rambarde", srgb("#E8E8E8"), 0.3, metal=0.4),
}

# ------------------------------------------------------------------ constructeur de maillage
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
    def prisme(self, poly, z0, z1, m_haut=0, m_cote=0, m_bas=None):
        """Extrusion verticale d'un polygone (liste de (x, y) dans le sens trigonométrique)."""
        n = len(poly); b = len(self.v)
        self.v += [(x, y, z0) for x, y in poly] + [(x, y, z1) for x, y in poly]
        self.face(list(range(b + n, b + 2 * n)), m_haut)
        self.face(list(range(b + n - 1, b - 1, -1)), m_bas if m_bas is not None else m_haut)
        for i in range(n):
            j = (i + 1) % n
            self.face([b + i, b + j, b + n + j, b + n + i], m_cote)
    def objet(self, nom, coll, mats, lisse=False, props=None, parent=None):
        me = bpy.data.meshes.new(nom)
        me.from_pydata(self.v, [], self.f)
        me.update()
        for m in mats:
            me.materials.append(m)
        if self.mi:
            me.polygons.foreach_set("material_index", self.mi)
        if lisse:
            me.shade_smooth()
        o = bpy.data.objects.new(nom, me)
        coll.objects.link(o)
        for k, v in (props or {}).items():
            o[k] = v
        if parent:
            o.parent = parent
        return o

# Un empty par pont : la vue éclatée déplace simplement ces empties.
PIVOT = {}
for p, z in PONTS.items():
    e = bpy.data.objects.new(f"Pont_{p}", None)
    e.empty_display_type = "PLAIN_AXES"; e["pont"] = p; e["altitude_m"] = z
    C["Ponts"].objects.link(e); PIVOT[p] = e

# ------------------------------------------------------------------ carène (lignes d'eau lissées)
# Profil d'étrave et de voûte relevés sur la vue longitudinale du GA (m) ; sous la flottaison : forme plausible.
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

def carene():
    Z = [0.0, 0.25, 0.6, 1.1, 1.7, 2.4, 3.2, 4.1, 5.0, 5.9, 6.8, 7.6, 8.6, 9.8, 11.2, 12.6, 14.0, 15.4, 16.8, 18.3, 19.8]
    N = 160
    mb = Maillage()
    idx = {}
    for i, z in enumerate(Z):
        xa, xf = x_arriere(z), x_avant(z)
        for j in range(N + 1):
            u = 0.5 - 0.5 * math.cos(math.pi * j / N)
            x = lerp(xa, xf, u)
            y = 0.0 if j == N else demi_largeur(x, z)
            for s, sg in ((0, 1), (1, -1)):
                idx[(i, j, s)] = len(mb.v); mb.v.append((x, sg * y, z))
    for i in range(len(Z) - 1):
        zc = (Z[i] + Z[i + 1]) / 2
        m = 1 if zc < TIRANT_EAU else 0
        for j in range(N):
            mb.face([idx[(i, j, 0)], idx[(i, j + 1, 0)], idx[(i + 1, j + 1, 0)], idx[(i + 1, j, 0)]], m)
            mb.face([idx[(i, j, 1)], idx[(i + 1, j, 1)], idx[(i + 1, j + 1, 1)], idx[(i, j + 1, 1)]], m)
        # tableau arrière
        mb.face([idx[(i, 0, 0)], idx[(i + 1, 0, 0)], idx[(i + 1, 0, 1)], idx[(i, 0, 1)]], m)
    for j in range(N):  # fond plat
        mb.face([idx[(0, j, 0)], idx[(0, j, 1)], idx[(0, j + 1, 1)], idx[(0, j + 1, 0)]], 1)
    o = mb.objet("Carene", C["Coque"], [M["coque_jaune"], M["antifouling"]], lisse=True,
                 props={"source": "profil GA ; formes sous flottaison reconstruites"})
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.remove_doubles(threshold=0.01); bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    o.modifiers.new("Lissage", "SUBSURF").levels = 1
    o.modifiers["Lissage"].render_levels = 2
    o.modifiers.new("Normales", "WEIGHTED_NORMAL")
    return o

carene()

# hublots de coque (ponts 5 et 6), panneaux de porte latérale et rampe arrière
mb = Maillage()
for z in (14.25, 16.55):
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
for sg in (1, -1):  # porte latérale et rampe (relevée sur le profil, vers x 0 à 8 m)
    y = sg * (demi_largeur(4, 15) + 0.02)
    mb.boite(-0.5, 8.0, y - 0.01, y + 0.01, 12.9, 17.1, 1)
mb.boite(-11.45, -11.35, -8.0, 8.0, 8.9, 15.6, 1)  # rampe arrière
mb.objet("Hublots_et_portes", C["Coque"], [M["hublot"], M["acier"]])

# ------------------------------------------------------------------ ponts : dalles et contours
def contour_super(x0, x1, demi, r_av=4.5, n=8):
    """Contour de superstructure : arrière droit, avant arrondi et légèrement bombé."""
    pts = [(x0, -demi), (x1 - r_av, -demi)]
    for k in range(n + 1):
        a = -math.pi / 2 + (math.pi / 2) * k / n
        pts.append((x1 - r_av + r_av * math.cos(a), -demi + r_av + r_av * math.sin(a) + 0))
    pts += [(x1 + 0.8, 0.0)]
    for k in range(n + 1):
        a = 0 + (math.pi / 2) * k / n
        pts.append((x1 - r_av + r_av * math.cos(a), demi - r_av + r_av * math.sin(a)))
    pts.append((x0, demi))
    return pts

def contour_coque(z, pas=1.5):
    xa, xf = x_arriere(z), x_avant(z)
    xs = [xa + k * pas for k in range(int((xf - xa) / pas))] + [xf]
    bas = [(x, -demi_largeur(x, z)) for x in xs]
    haut = [(x, demi_largeur(x, z)) for x in reversed(xs)]
    return bas + haut

EP = 0.25
for p in (3, 5, 6):
    mb = Maillage(); z = PONTS[p]
    mb.prisme(contour_coque(z), z - EP, z, 0, 0)
    mb.objet(f"Dalle_pont_{p}", C["Ponts"], [M["dalle"]], parent=PIVOT[p])
mb = Maillage(); mb.prisme(contour_coque(19.8), 19.8 - EP, 19.8, 0, 1)
mb.objet("Dalle_pont_7", C["Ponts"], [M["pont_ext"], M["blanc"]], parent=PIVOT[7])
for p in (8, 9, 10):
    mb = Maillage(); z = PONTS[p]
    mb.prisme(contour_super(X_ARRIERE_SUPER, X_AVANT_SUPER, DEMI_SUPER), z - EP, z, 0, 1)
    mb.objet(f"Dalle_pont_{p}", C["Ponts"], [M["dalle"], M["blanc"]], parent=PIVOT[p])
mb = Maillage(); mb.prisme(contour_super(-12.3, 146.5, DEMI_SUPER, r_av=6), 30.5 - EP, 30.5, 0, 1)
mb.objet("Dalle_pont_11", C["Ponts"], [M["pont_ext"], M["blanc"]], parent=PIVOT[11])
mb = Maillage(); mb.prisme(contour_super(-4.0, 140.0, 10.0, r_av=3), 34.15 - EP, 34.15, 0, 1)
mb.objet("Dalle_pont_12", C["Ponts"], [M["pont_ext"], M["blanc"]], parent=PIVOT[12])

# ------------------------------------------------------------------ façades des ponts 7 à 10 (murs + fenêtres)
CABINES = json.loads((ICI / "donnees" / "cabines-ga.json").read_text())

def facade(p, z0, z1, x0, x1, demi):
    mb = Maillage()
    pts = contour_super(x0, x1, demi)
    n = len(pts); e = 0.18
    for i in range(n - 1 if p == 7 else n):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
        dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1
        nx, ny = dy / L * e, -dx / L * e
        b = len(mb.v)
        mb.v += [(ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1),
                 (ax - nx, ay - ny, z0), (bx - nx, by - ny, z0), (bx - nx, by - ny, z1), (ax - nx, ay - ny, z1)]
        mb.face([b, b + 1, b + 2, b + 3], 0)
        mb.face([b + 5, b + 4, b + 7, b + 6], 0)
        mb.face([b + 3, b + 2, b + 6, b + 7], 0)
    return mb

vitres = Maillage()
def fenetre(x, cote, zc, l, h, saillie=0.03, demi=DEMI_SUPER, m=0):
    y = cote * (demi + saillie)
    vitres.boite(x - l / 2, x + l / 2, y - 0.02, y + 0.02, zc - h / 2, zc + h / 2, m)

for p, (z0, z1) in {7: (19.8, 22.025), 8: (22.025, 24.75), 9: (24.75, 27.75), 10: (27.75, 30.5)}.items():
    x_av = X_AVANT_SUPER - (0.0 if p <= 8 else 1.2 * (p - 8))
    mbf = facade(p, z0, z1 - EP, X_ARRIERE_SUPER, x_av, DEMI_SUPER)
    mbf.objet(f"Facade_pont_{p}", C["Superstructure"], [M["blanc"]], parent=PIVOT[p])
# fenêtres de cabines extérieures, une par cabine contre le bordé (ponts 7 et 8)
for c in CABINES:
    if c["pont"] in (7, 8) and (c["y_haut"] > DEMI_SUPER - 0.6 or c["y_bas"] < -DEMI_SUPER + 0.6):
        cote = 1 if c["y_haut"] > 0 else -1
        z0 = PONTS[c["pont"]]
        fenetre(c["x"], cote, z0 + 1.15, 0.95, 0.75)
# pont 9 : grandes baies panoramiques (pas de 4,15 m relevé sur le profil)
x = -6.0
while x < 139:
    for cote in (1, -1):
        fenetre(x, cote, 24.75 + 1.35, 3.3, 1.45)
    x += 4.15
# pont 10 : fenêtres d'équipage
x = 0.0
while x < 138:
    for cote in (1, -1):
        fenetre(x, cote, 27.75 + 1.3, 0.85, 0.7)
    x += 3.0
# façade avant : bandeaux vitrés des ponts 9 et 10 et de la passerelle
for z, h in ((26.1, 1.4), (29.0, 0.8)):
    vitres.boite(X_AVANT_SUPER - 2.1, X_AVANT_SUPER - 1.9, -9, 9, z - h / 2, z + h / 2)
vitres.objet("Vitrages", C["Superstructure"], [M["vitre"]])

# ------------------------------------------------------------------ pont 11 : rouf, passerelle, pont 12
mb = Maillage()
mb.prisme(contour_super(14.0, 131.0, 9.5, r_av=2.5), 30.5, 33.9, 1, 0)
mb.prisme(contour_super(-3.5, 13.2, 7.5, r_av=1.5), 30.5, 33.6, 1, 0)   # bloc arrière (bar Chiosco)
# passerelle de navigation avec ailerons sur toute la largeur
mb.prisme(contour_super(129.0, 145.5, DEMI_SUPER + 0.4, r_av=3.0), 30.5, 33.9, 1, 0)
mb.objet("Roufs_pont_11", C["Superstructure"], [M["blanc"], M["pont_ext"]], parent=PIVOT[11])
v = Maillage()
x = 16.0
while x < 128:
    for cote in (1, -1):
        y = cote * 9.53
        v.boite(x - 0.45, x + 0.45, y - 0.02, y + 0.02, 31.6, 32.5)
    x += 2.45
for k in range(9):  # vitrage incliné de la passerelle
    yy = -12 + k * 3
    v.boite(144.9, 145.7, yy - 1.3, yy + 1.3, 32.3, 33.5)
v.objet("Vitrages_pont_11", C["Superstructure"], [M["vitre"]], parent=PIVOT[11])

# ------------------------------------------------------------------ cheminée, mât, canots, rambardes
def loft_superellipse(nom, sections, coll, m_cote, m_haut, n=48, expo=4.0):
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
    o = mb.objet(nom, coll, [m_cote, m_haut], lisse=True)
    return o

# Cheminée : base 40,0–62,8 m au pont 12, sommet 45,5–60,4 m à 44 m (vue longitudinale), largeur 9,5 m (pont 12)
loft_superellipse("Cheminee", [(34.15, 51.4, 11.4, 4.75), (39.0, 52.2, 9.8, 4.4), (42.6, 52.8, 7.9, 3.95), (44.0, 52.95, 7.45, 3.8)],
                  C["Equipements"], M["cheminee"], M["noir"])
loft_superellipse("Cheminee_coiffe", [(42.6, 52.8, 7.95, 4.0), (44.05, 52.95, 7.5, 3.85)], C["Equipements"], M["noir"], M["noir"])
mb = Maillage()  # treillis d'échappement au sommet (jusqu'à environ 48 m)
for xx in (46.0, 50.0, 54.0, 58.0, 60.0):
    for yy in (-3.2, 3.2):
        mb.boite(xx - 0.15, xx + 0.15, yy - 0.15, yy + 0.15, 44.0, 47.8, 0)
for yy in (-3.2, 3.2):
    mb.boite(45.6, 60.4, yy - 0.18, yy + 0.18, 47.6, 47.9, 0)
    for xa, xb in ((46, 50), (50, 54), (54, 58), (58, 60)):
        for za, zb in ((44.0, 47.8), (47.8, 44.0)):
            L = math.hypot(xb - xa, zb - za); n = 6
            for k in range(n):
                t0, t1 = k / n, (k + 1) / n
                mb.boite(lerp(xa, xb, t0) - 0.08, lerp(xa, xb, t1) + 0.08, yy - 0.08, yy + 0.08,
                         min(lerp(za, zb, t0), lerp(za, zb, t1)) - 0.05, max(lerp(za, zb, t0), lerp(za, zb, t1)) + 0.05, 0)
for xx in (46.0, 52.0, 60.0):
    mb.boite(xx - 0.12, xx + 0.12, -3.2, 3.2, 47.6, 47.85, 0)
mb.objet("Cheminee_treillis", C["Equipements"], [M["acier"]])

# Mât (x ≈ 119,5 m, jusqu'à ≈ 45,5 m) et radars
mb = Maillage()
for k in range(12):
    z0 = 34.15 + k * 0.95; r = lerp(0.45, 0.22, k / 12)
    mb.boite(119.5 - r, 119.5 + r, -r, r, z0, z0 + 0.95, 0)
for z, l in ((40.0, 3.6), (42.1, 2.6)):
    mb.boite(117.8, 121.2, -l / 2, l / 2, z, z + 0.12, 0)
    mb.boite(119.3, 119.7, -l * 0.7, l * 0.7, z + 0.35, z + 0.5, 1)
mb.boite(116.0, 121.0, -0.06, 0.06, 43.0, 43.12, 0)
mb.objet("Mat_et_radars", C["Equipements"], [M["blanc"], M["noir"]])

# Canots de sauvetage : 3 par bord sur le pont 11 (positions relevées sur le plan du pont 11)
def canot(nom, xc, yc, zc, L=10.2, l=3.6, h=3.0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=(xc, yc, zc))
    o = bpy.context.active_object
    o.name = nom; o.scale = (L / 2, l / 2, h / 2)
    bpy.ops.object.transform_apply(scale=True)
    for c in o.users_collection: c.objects.unlink(o)
    C["Equipements"].objects.link(o)
    o.data.materials.append(M["canot"]); o.data.materials.append(M["blanc"])
    for poly in o.data.polygons:
        if poly.center.z > zc + 0.15: poly.material_index = 1   # toit blanc
    o.data.shade_smooth()
    return o
davits = Maillage()
for i, (x0, x1) in enumerate(((33.3, 43.4), (46.8, 56.9), (109.8, 119.9))):
    for cote in (1, -1):
        xc = (x0 + x1) / 2
        canot(f"Canot_{i + 1}_{'babord' if cote > 0 else 'tribord'}", xc, cote * 12.3, 32.4)
        for xd in (x0 + 1.2, x1 - 1.2):
            davits.boite(xd - 0.2, xd + 0.2, cote * 10.2 - 0.2, cote * 10.2 + 0.2, 30.5, 34.4, 0)
            davits.boite(xd - 0.18, xd + 0.18, min(cote * 10.2, cote * 13.0), max(cote * 10.2, cote * 13.0), 34.2, 34.5, 0)
davits.objet("Bossoirs", C["Equipements"], [M["acier"]])
canot("Canot_secours_tribord", 104.0, -11.6, 31.4, L=6.2, l=2.4, h=1.6)

def rambarde(nom, pts, z, ferme=True, h=1.1, pas=1.6):
    mb = Maillage()
    seq = pts + ([pts[0]] if ferme else [])
    for (ax, ay), (bx, by) in zip(seq, seq[1:]):
        L = math.hypot(bx - ax, by - ay)
        if L < 0.01: continue
        n = max(1, int(L / pas))
        for k in range(n):
            t = k / n; x, y = lerp(ax, bx, t), lerp(ay, by, t)
            mb.boite(x - 0.03, x + 0.03, y - 0.03, y + 0.03, z, z + h, 0)
        # main courante : segments fins le long du contour
        ux, uy = (bx - ax) / L, (by - ay) / L
        px_, py_ = -uy * 0.03, ux * 0.03
        for zz, ep in ((z + h, 0.035), (z + h * 0.5, 0.02)):
            b = len(mb.v)
            mb.v += [(ax + px_, ay + py_, zz - ep), (bx + px_, by + py_, zz - ep), (bx + px_, by + py_, zz + ep), (ax + px_, ay + py_, zz + ep),
                     (ax - px_, ay - py_, zz - ep), (bx - px_, by - py_, zz - ep), (bx - px_, by - py_, zz + ep), (ax - px_, ay - py_, zz + ep)]
            for q in ((0, 1, 2, 3), (5, 4, 7, 6), (3, 2, 6, 7), (4, 5, 1, 0)):
                mb.face([b + i for i in q], 0)
    return mb.objet(nom, C["Equipements"], [M["rambarde"]])

rambarde("Rambarde_pont_11", contour_super(-12.3, 146.5, DEMI_SUPER - 0.1, r_av=6), 30.5)
rambarde("Rambarde_pont_12", contour_super(-4.0, 140.0, 9.9, r_av=3), 34.15)
gaillard = [(X_AVANT_SUPER + 0.5, -demi_largeur(X_AVANT_SUPER, 19.8))] + \
           [(x, -demi_largeur(x, 19.8) + 0.1) for x in range(146, 162, 2)] + [(X_ETRAVE - 0.6, 0.0)] + \
           [(x, demi_largeur(x, 19.8) - 0.1) for x in range(160, 145, -2)] + [(X_AVANT_SUPER + 0.5, demi_largeur(X_AVANT_SUPER, 19.8))]
rambarde("Rambarde_gaillard", gaillard, 19.8, ferme=False)
mb = Maillage()  # treuils et bittes d'amarrage du gaillard d'avant
for x, y in ((150, 5.5), (150, -5.5), (155, 2.5), (155, -2.5)):
    mb.boite(x - 0.9, x + 0.9, y - 0.7, y + 0.7, 19.8, 20.9, 0)
mb.objet("Apparaux_mouillage", C["Equipements"], [M["acier"]])

# ------------------------------------------------------------------ intérieur : cabines (ponts 7, 8, 11)
HAUTEUR_LIBRE = {7: 2.225 - 0.25, 8: 2.725 - 0.25, 11: 3.3}

def porte_cote(c, toutes):
    """La porte donne sur le côté libre (couloir) : on teste 1,2 m de chaque côté."""
    def libre(y_test):
        for o in toutes:
            if o is c: continue
            if abs(o["x"] - c["x"]) < (o["l"] + c["l"]) / 2 - 0.2 and o["y_bas"] < y_test < o["y_haut"]:
                return False
        return abs(y_test) < DEMI_SUPER
    vers_axe = -1 if c["y"] > 0 else 1
    bord_axe = c["y_bas"] if c["y"] > 0 else c["y_haut"]
    bord_ext = c["y_haut"] if c["y"] > 0 else c["y_bas"]
    if libre(bord_axe + vers_axe * 1.2): return bord_axe, vers_axe
    if libre(bord_ext - vers_axe * 1.2): return bord_ext, -vers_axe
    return bord_axe, vers_axe

par_pont = {}
for c in CABINES:
    par_pont.setdefault(c["pont"], []).append(c)

for p, cabs in par_pont.items():
    z0 = PONTS[p]; H = HAUTEUR_LIBRE[p]
    for c in cabs:
        mb = Maillage()
        x0, x1 = c["x"] - c["l"] / 2 + 0.03, c["x"] + c["l"] / 2 - 0.03
        y0, y1 = c["y_bas"] + 0.03, c["y_haut"] - 0.03
        e = 0.06
        y_porte, sens = porte_cote(c, cabs)
        mb.boite(x0, x1, y0, y1, z0, z0 + 0.045, 1)                      # moquette (au-dessus du calque du plan)
        mb.boite(x0, x0 + e, y0, y1, z0, z0 + H, 0)                      # cloisons transversales
        mb.boite(x1 - e, x1, y0, y1, z0, z0 + H, 0)
        for yb, est_porte in ((y0, y_porte <= c["y"]), (y1, y_porte > c["y"])):
            ya, yb2 = (yb, yb + e) if yb == y0 else (yb - e, yb)
            if est_porte:  # cloison côté couloir avec baie de porte de 0,8 m
                xp = x0 + 0.25
                mb.boite(x0, xp, ya, yb2, z0, z0 + H, 0)
                mb.boite(xp + 0.8, x1, ya, yb2, z0, z0 + H, 0)
                mb.boite(xp, xp + 0.8, ya, yb2, z0 + 2.0 if H > 2.1 else z0 + H - 0.05, z0 + H, 0)
            else:
                mb.boite(x0, x1, ya, yb2, z0, z0 + H, 0)
        # bloc sanitaire dans l'angle côté porte, couchettes le long des cloisons transversales
        prof = y1 - y0
        sd0, sd1 = (y0 + e, y0 + e + 1.2) if y_porte <= c["y"] else (y1 - e - 1.2, y1 - e)
        mb.boite(x1 - e - 1.05, x1 - e, sd0, sd1, z0, z0 + min(2.05, H - 0.05), 4)
        lit0, lit1 = (sd1 + 0.05, min(sd1 + 1.95, y1 - e)) if y_porte <= c["y"] else (max(sd0 - 1.95, y0 + e), sd0 - 0.05)
        if prof < 2.6:
            lit0, lit1 = y0 + e, y1 - e
        for bx0, bx1 in ((x0 + e, x0 + e + 0.75), (x1 - e - 0.75, x1 - e)):
            if bx1 - bx0 > 0.5:
                mb.boite(bx0, bx1, lit0, lit1, z0 + 0.0, z0 + 0.38, 0)           # sommier
                mb.boite(bx0 + 0.02, bx1 - 0.02, lit0 + 0.02, lit1 - 0.02, z0 + 0.38, z0 + 0.52, 2)  # matelas
                mb.boite(bx0 + 0.04, bx1 - 0.04, lit0 + 0.45, lit1 - 0.04, z0 + 0.52, z0 + 0.56, 3)  # couverture
        ext = c["y_haut"] > DEMI_SUPER - 0.6 or c["y_bas"] < -DEMI_SUPER + 0.6
        o = mb.objet(f"Cabine_{c['numero']}", C["Interieur"],
                     [M["cloison"], M["moquette"], M["literie"], M["couverture"], M["sanitaire"]],
                     props={"numero": c["numero"], "pont": p, "exterieure": ext, "proposee_checkin": c.get("checkin", True),
                            "source_position": c["source"], "x_m": c["x"], "y_m": c["y"],
                            "surface_m2": round((c["x"] + c["l"] / 2 - (c["x"] - c["l"] / 2)) * (c["y_haut"] - c["y_bas"]), 1)},
                     parent=PIVOT[p])

# ------------------------------------------------------------------ halls d'escalier, espaces publics, escaliers
ZONES = json.loads((ICI / "donnees" / "zones-ga.json").read_text())
for p, zs in ZONES.items():
    p = int(p)
    if p not in PONTS or p == 12: continue
    z0 = PONTS[p]
    for k, zn in enumerate(zs):
        mb = Maillage()
        m = 0 if zn["type"] == "hall_escalier" else 1
        mb.boite(zn["x0"], zn["x1"], zn["y0"], zn["y1"], z0 + 0.005, z0 + 0.025, m)
        if zn["type"] == "hall_escalier" and zn["surface_m2"] > 25 and p < 11:
            # volée d'escalier stylisée dans le hall, jusqu'au pont supérieur
            haut = min(v for v in PONTS.values() if v > z0)
            n = int((haut - z0) / 0.18)
            larg = min(1.4, (zn["y1"] - zn["y0"]) / 3)
            ya = (zn["y0"] + zn["y1"]) / 2 - larg / 2
            xa = zn["x0"] + 0.6
            for s in range(n):
                mb.boite(xa + s * 0.27, xa + s * 0.27 + 0.29, ya, ya + larg, z0, z0 + (s + 1) * 0.18, 2)
        mb.objet(f"Zone_{p}_{zn['type']}_{k + 1}", C["Interieur"], [M["hall"], M["public"], M["acier"]],
                 props={"type": zn["type"], "pont": p, "surface_m2": zn["surface_m2"], "source": "couleurs du GA"},
                 parent=PIVOT[p])

# zones de garage (ponts 3, 5, 6) : positions relevées sur l'app, approximatives
GARAGES = {6: [(15.6, 58.3, "garage_vert", "EF"), (58.3, 96.8, "garage_orange", "CD"), (96.8, 122.0, "garage_bleu", "AB")],
           5: [(-1.0, 52.5, "garage_vert", "EF"), (52.5, 92.5, "garage_orange", "CD"), (92.5, 139.3, "garage_bleu", "AB")],
           3: [(-4.1, 36.5, "garage_vert", "EF"), (36.5, 92.5, "garage_orange", "CD"), (92.5, 148.7, "garage_bleu", "AB")]}
for p, zs in GARAGES.items():
    z0 = PONTS[p]
    for x0, x1, m, lettres in zs:
        for cote, lettre in ((1, lettres[0]), (-1, lettres[1])):
            mb = Maillage()
            ya = min(demi_largeur(x0 + 1, z0), demi_largeur(x1 - 1, z0)) - 1.0
            mb.boite(x0, x1, cote * 1.8 if cote > 0 else -ya, ya if cote > 0 else -1.8, z0 + 0.005, z0 + 0.02, 0)
            mb.objet(f"Garage_{p}{lettre}", C["Interieur"], [M[m]],
                     props={"zone": f"{p}{lettre}", "pont": p, "source": "app officielle, approx."}, parent=PIVOT[p])

# ------------------------------------------------------------------ calques du plan officiel sur chaque pont
for p in (7, 8, 9, 10, 11, 12):
    tex = ICI / "textures" / f"plan-pont-{p}.jpg"
    m = bpy.data.materials.new(f"Plan GA pont {p}"); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]
    img = nt.nodes.new("ShaderNodeTexImage"); img.image = bpy.data.images.load(str(tex))
    nt.links.new(img.outputs["Color"], bsdf.inputs["Base Color"]); bsdf.inputs["Roughness"].default_value = 0.9
    me = bpy.data.meshes.new(f"Calque_plan_{p}")
    x0, x1, y0, y1 = -14.0, 166.0, -16.0, 16.0
    z = PONTS[p] + 0.03
    # le calque suit le contour du pont (pas de papier blanc autour du navire)
    contour = {7: contour_coque(19.8), 11: contour_super(-12.3, 146.5, DEMI_SUPER, r_av=6),
               12: contour_super(-4.0, 140.0, 10.0, r_av=3)}.get(p, contour_super(X_ARRIERE_SUPER, X_AVANT_SUPER, DEMI_SUPER))
    me.from_pydata([(x, y, z) for x, y in contour], [], [list(range(len(contour)))])
    uv = me.uv_layers.new(name="UV")
    for poly in me.polygons:
        for li in poly.loop_indices:
            vx, vy, _ = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((vx - x0) / (x1 - x0), (vy - y0) / (y1 - y0))
    me.materials.append(m)
    o = bpy.data.objects.new(f"Calque_plan_{p}", me); C["Calques_plan"].objects.link(o); o.parent = PIVOT[p]
    o["source"] = "plan général officiel (GA), cadré en mètres"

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
pe.inputs["Base Color"].default_value = (*srgb("#0A2E44"), 1); pe.inputs["Roughness"].default_value = 0.14
pe.inputs["Transmission Weight"].default_value = 0.0; pe.inputs["Specular IOR Level"].default_value = 0.4
mer.data.materials.append(eau)
# plan d'eau lointain jusqu'à l'horizon (même matériau), sous la houle détaillée
bpy.ops.mesh.primitive_plane_add(size=30000, location=(75, 0, TIRANT_EAU - 0.35))
large = bpy.context.active_object; large.name = "Mer_lointaine"
for c in large.users_collection: c.objects.unlink(large)
C["Environnement"].objects.link(large); large.data.materials.append(eau)
mer.location = (75, 0, TIRANT_EAU)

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
so.rotation_euler = (math.radians(56), 0, math.radians(-28))  # soleil côté tribord avant, cohérent avec le ciel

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

bpy.ops.wm.save_as_mainfile(filepath=str(SORTIE))
nb_cab = sum(1 for o in bpy.data.objects if o.name.startswith("Cabine_"))
print(f"OK {SORTIE.name} : {len(bpy.data.objects)} objets, {nb_cab} cabines")
