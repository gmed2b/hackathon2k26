"""Intérieur du Mega Serena, pont par pont, à partir du plan général vectorisé et de sa lecture sémantique.

Appelé par construire_navire.py (dans Blender). Données :
- donnees/plan-pont-N.json : contour du pont, cloisons (traits classés « cloison » / « interieur »), portes
  (charnière, vantail, jambage), cellules dessinées (assises, tables…), îlots, salles (régions fermées) ;
- donnees/semantique-pont-N.json : salles nommées et typées, zones de mobilier, équipements, repères manuscrits ;
- donnees/cabines-ga.json : cabines numérotées (ponts 7, 8, 11) ;
- objets/*.py : bibliothèque d'objets (CATALOGUE de fonctions creer_*).

Tout ce qui appartient à un pont est rattaché à l'objet vide « Pont_N » : la vue éclatée déplace ces vides.
Les meubles identiques partagent le même maillage (instances) : export glTF avec EXT_mesh_gpu_instancing.
"""
import bpy, bmesh, json, math, importlib.util, sys, hashlib
from pathlib import Path
from mathutils import Matrix, Vector

ICI = Path(__file__).resolve().parent
DONNEES = ICI / "donnees"
OBJETS = ICI / "objets"
sys.path.insert(0, str(OBJETS))
from materiaux import materiau  # noqa: E402

FAMILLES = ["salons", "restaurant", "bars", "pullman", "exterieur", "cabine", "circulation", "sauvetage",
            "vehicules", "services", "equipement", "decor"]
CATALOGUE = {}
for fam in FAMILLES:
    f = OBJETS / f"{fam}.py"
    if not f.exists():
        print(f"[objets] famille absente : {fam}")
        continue
    try:
        spec = importlib.util.spec_from_file_location(f"obj_{fam}", f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        CATALOGUE.update(mod.CATALOGUE)
    except Exception as ex:  # une famille cassée ne doit pas bloquer tout le navire
        print(f"[objets] famille {fam} illisible : {ex}")
print(f"[objets] {len(CATALOGUE)} objets disponibles")

# ------------------------------------------------------------------ outils géométriques
def dans_poly(x, y, poly):
    c = False
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
            c = not c
    return c


def aire(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def dist_segment(pt, a, b):
    ax, ay = a; bx, by = b; px, py = pt
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy
    t = 0 if L2 == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L2))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def dans_boite(x, y, b, marge=0.0):
    x0, y0, x1, y1 = min(b[0], b[2]), min(b[1], b[3]), max(b[0], b[2]), max(b[1], b[3])
    return x0 - marge <= x <= x1 + marge and y0 - marge <= y <= y1 + marge


class Maille:
    """Accumulateur simple (boîtes orientées, polygones plats, prismes) vers un objet multi-matériaux."""

    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def _mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def segment(self, a, b, ep, z0, z1, m, prolonge=0.0):
        """Mur droit d'épaisseur ep entre les points a et b (plan), de z0 à z1."""
        (ax, ay), (bx, by) = a, b
        L = math.hypot(bx - ax, by - ay)
        if L < 1e-4:
            return
        ux, uy = (bx - ax) / L, (by - ay) / L
        ax, ay, bx, by = ax - ux * prolonge, ay - uy * prolonge, bx + ux * prolonge, by + uy * prolonge
        nx, ny = -uy * ep / 2, ux * ep / 2
        pts = [(ax - nx, ay - ny), (bx - nx, by - ny), (bx + nx, by + ny), (ax + nx, ay + ny)]
        self.prisme(pts, z0, z1, m)

    def prisme(self, pts, z0, z1, m, m_haut=None):
        if aire(pts) < 0:
            pts = list(reversed(pts))
        bas = [self.bm.verts.new((x, y, z0)) for x, y in pts]
        haut = [self.bm.verts.new((x, y, z1)) for x, y in pts]
        mi = self._mi(m)
        try:
            f = self.bm.faces.new(list(reversed(bas))); f.material_index = mi
            f = self.bm.faces.new(haut); f.material_index = self._mi(m_haut or m)
        except ValueError:
            pass
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            try:
                f = self.bm.faces.new([bas[i], bas[j], haut[j], haut[i]]); f.material_index = mi
            except ValueError:
                pass

    def plat(self, pts, z, m):
        if len(pts) < 3:
            return
        if aire(pts) < 0:
            pts = list(reversed(pts))
        vs = [self.bm.verts.new((x, y, z)) for x, y in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return
        f.material_index = self._mi(m)
        bmesh.ops.triangulate(self.bm, faces=[f])

    def boite(self, x0, y0, z0, x1, y1, z1, m):
        self.prisme([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, m)

    def objet(self, nom, coll, parent=None, props=None):
        if not self.bm.faces:
            self.bm.free()
            return None
        me = bpy.data.meshes.new(nom)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(materiau(m))
        o = bpy.data.objects.new(nom, me)
        coll.objects.link(o)
        if parent:
            o.parent = parent
        for k, v in (props or {}).items():
            o[k] = v
        return o


# ------------------------------------------------------------------ objets de la bibliothèque, instanciés
_CACHE = {}
_MANQUANTS = {}
_PROPS = {}          # propriétés posées par le constructeur de l'objet (porte_x de cabine_type…), par maillage


def _cle(nom, params):
    return nom + "|" + "|".join(f"{k}={round(v, 2) if isinstance(v, float) else v}" for k, v in sorted(params.items()))


def maillage_objet(nom, params):
    """Maillage d'un objet de la bibliothèque, mis en cache (mêmes paramètres → même maillage partagé)."""
    params = {k: (round(v / 0.05) * 0.05 if isinstance(v, float) else v) for k, v in params.items()}
    cle = _cle(nom, params)
    if cle in _CACHE:
        return _CACHE[cle]
    me = None
    if nom in CATALOGUE:
        essais = [params, {k: v for k, v in params.items() if k in ("largeur", "profondeur")}, {}]
        for p in essais:
            try:
                o = CATALOGUE[nom](**p)
                me = o.data
                me.name = f"{nom} {hashlib.md5(cle.encode()).hexdigest()[:6]}"
                _PROPS[me.name] = {k: o[k] for k in o.keys() if isinstance(o[k], (int, float, str))}
                bpy.data.objects.remove(o)
                break
            except Exception as ex:
                err = ex
                continue
        if me is None:
            _MANQUANTS[nom] = f"erreur : {err}"
    else:
        _MANQUANTS[nom] = "absent du catalogue"
    if me is None:  # repli visible et honnête : un bloc à l'empreinte demandée
        l, p_, h = params.get("largeur", 0.6), params.get("profondeur", 0.6), params.get("hauteur", 0.8)
        mm = Maille()
        mm.boite(-l / 2, -p_ / 2, 0, l / 2, p_ / 2, h, "plastique_gris")
        o = mm.objet(f"Bloc {nom}", bpy.context.scene.collection)
        me = o.data
        bpy.data.objects.remove(o)
    _CACHE[cle] = me
    return me


def poser(nom, params, x, y, z, rz_deg, coll, parent, props=None, nom_objet=None):
    me = maillage_objet(nom, params)
    o = bpy.data.objects.new(nom_objet or nom, me)
    coll.objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, math.radians(rz_deg))
    o.parent = parent
    o["objet"] = nom
    for k, v in {**_PROPS.get(me.name, {}), **(props or {})}.items():
        o[k] = v
    return o


def rapport_manquants():
    return dict(_MANQUANTS)


# ------------------------------------------------------------------ correspondances
SOL = {
    "cabine_passager": "moquette_bleue", "cabine_pmr": "moquette_bleue", "cabine_equipage": "moquette_grise",
    "cabine_officier": "moquette_grise", "coursive": "moquette_grise", "hall_escalier": "marbre_blanc",
    "salon_bar": "moquette_rouge", "restaurant": "parquet", "self_service": "carrelage_blanc", "cafe": "parquet",
    "boutique": "carrelage_blanc", "reception": "marbre_blanc", "salon_fauteuils": "moquette_bleue",
    "espace_enfants": "lino_bleu", "salle_jeux": "moquette_rouge", "casino": "moquette_rouge", "discotheque": "granit_noir",
    "toilettes_publiques": "carrelage_gris", "cuisine": "carrelage_gris", "office": "carrelage_gris", "stockage": "lino_gris",
    "local_technique": "lino_gris", "bureau": "moquette_grise", "infirmerie": "lino_bleu", "passerelle": "lino_gris",
    "chenil": "carrelage_gris", "pont_exterieur": "sol_resine_vert", "pont_soleil": "sol_teck", "piscine": "sol_teck",
    "garage": "sol_garage", "ascenseur": "inox_brosse", "local_equipage": "lino_gris", "mess_equipage": "lino_bleu",
    "autre": "lino_gris",
}
SOL_TEINTE = {"vert": "moquette_beige", "orange": "marbre_blanc", "blanc": "lino_gris", "violet": "carrelage_gris",
              "jaune": "lino_gris", "rose": "lino_gris", "autre": "lino_gris"}
EXTERIEUR = {"pont_exterieur", "pont_soleil", "piscine"}

# genre de zone de mobilier → règle de choix d'objet selon la taille de la cellule dessinée
def choisir_meuble(genre, l, p, rond):
    grand, petit = max(l, p), min(l, p)
    a = l * p
    if genre in ("ensembles_table_chaises", "tables_seules", "chaises_seules"):
        if a < 0.3 and genre != "tables_seules":
            return "chaise_restaurant", {"largeur": min(max(petit, 0.42), 0.55), "profondeur": min(max(petit, 0.45), 0.6)}
        if rond > 0.8:
            return "table_restaurant_ronde", {"largeur": min(max(grand, 0.6), 1.6), "profondeur": min(max(grand, 0.6), 1.6)}
        return "table_rectangulaire", {"largeur": min(max(grand, 0.6), 3.0), "profondeur": min(max(petit, 0.6), 1.2)}
    if genre == "fauteuils_salon":
        if grand / max(petit, 0.1) > 1.7 and grand > 1.1:
            return "canape", {"largeur": min(grand, 3.0), "profondeur": min(max(petit, 0.75), 1.0)}
        return "fauteuil_club", {"largeur": min(max(petit, 0.6), 0.95), "profondeur": min(max(petit, 0.6), 0.95)}
    if genre == "canapes":
        return "canape", {"largeur": min(max(grand, 1.2), 3.2), "profondeur": min(max(petit, 0.75), 1.0)}
    if genre == "banquettes":
        return "banquette_murale", {"largeur": min(max(grand, 0.8), 8.0), "profondeur": min(max(petit, 0.5), 0.75)}
    if genre == "tables_basses":
        if rond > 0.8:
            return "table_basse", {"largeur": min(max(grand, 0.5), 1.2), "profondeur": min(max(grand, 0.5), 1.2), "ronde": True}
        return "table_basse", {"largeur": min(max(grand, 0.5), 1.6), "profondeur": min(max(petit, 0.45), 1.0)}
    if genre == "tabourets_bar":
        return "tabouret_bar", {"largeur": 0.42, "profondeur": 0.42}
    if genre == "sieges_pullman":
        return "siege_pullman", {"largeur": min(max(petit, 0.5), 0.65), "profondeur": min(max(grand, 0.7), 0.95)}
    if genre == "transats":
        return "transat", {"largeur": min(max(petit, 0.6), 0.8), "profondeur": min(max(grand, 1.7), 2.0)}
    if genre == "tables_chaises_exterieures":
        if a < 0.3:
            return "chaise_exterieure", {"largeur": 0.48, "profondeur": 0.52}
        return "table_exterieure", {"largeur": min(max(grand, 0.6), 1.2), "profondeur": min(max(petit, 0.6), 1.2)}
    if genre == "lits":
        return "lit_simple", {"largeur": min(max(petit, 0.75), 1.6), "profondeur": min(max(grand, 1.9), 2.1)}
    if genre == "bureaux":
        return "bureau_cabine", {"largeur": min(max(grand, 0.8), 2.0), "profondeur": min(max(petit, 0.5), 0.8)}
    if genre == "plans_travail_cuisine":
        return "plan_travail_inox", {"largeur": min(max(grand, 0.6), 6.0), "profondeur": min(max(petit, 0.6), 0.9)}
    if genre == "rayonnages_boutique":
        return "gondole", {"largeur": min(max(grand, 0.9), 4.0), "profondeur": min(max(petit, 0.5), 1.2)}
    if genre == "jeux_enfants":
        return "aire_jeux", {"largeur": min(max(grand, 1.0), 6.0), "profondeur": min(max(petit, 1.0), 6.0)}
    if genre == "cages_chenil":
        return "chenil", {"largeur": min(max(grand, 0.8), 6.0), "profondeur": min(max(petit, 0.7), 1.2)}
    if genre == "wc_lavabos":
        return ("cabine_wc", {"largeur": min(max(petit, 0.8), 1.2), "profondeur": min(max(grand, 1.2), 1.8)}) if a > 0.7 else \
               ("rangee_lavabos", {"largeur": min(max(grand, 0.6), 4.0), "profondeur": 0.55})
    if genre == "casiers":
        return "casier_consigne", {"largeur": min(max(grand, 0.6), 3.0), "profondeur": min(max(petit, 0.45), 0.6)}
    if genre == "machines_jeux":
        return "machine_a_sous", {"largeur": 0.6, "profondeur": 0.6}
    if genre == "plantes":
        return "plante_pot", {"largeur": min(max(grand, 0.4), 1.0), "profondeur": min(max(grand, 0.4), 1.0)}
    return None, None


ORIENT = {"vers_avant": 90.0, "vers_arriere": -90.0, "vers_babord": 180.0, "vers_tribord": 0.0}


def lacet(face_vers):
    """Angle Z (degrés) qui tourne l'avant local (-Y) vers le vecteur (dx, dy)."""
    dx, dy = face_vers
    return math.degrees(math.atan2(dx, -dy))


# ------------------------------------------------------------------ construction d'un pont
def construire_pont(p, z0, z_suivant, pivot, colls, cabines, cages_sup=None, vitrines=None):
    """cages_sup : escaliers et ascenseurs lus sur un autre pont, posés ici s'ils tombent dans un hall d'escalier
    du plan (teinte orange) et que la lecture de ce pont n'en donne pas déjà un. vitrines : numéros des cabines
    meublées (quelques cabines par catégorie ; les autres n'ont que leur sol, cliquable)."""
    plan = json.loads((DONNEES / f"plan-pont-{p}.json").read_text())
    f_sem = DONNEES / f"semantique-pont-{p}.json"
    sem = json.loads(f_sem.read_text()) if f_sem.exists() else {"salles": [], "mobilier": [], "equipements": [], "reperes_manuscrits": []}
    hauteur = max(2.0, (z_suivant - z0) - 0.25) if z_suivant else 2.6
    regions = {r["id"]: r for r in plan["regions"]}
    contour = plan["contour"]
    stats = {"cloisons": 0, "portes": 0, "meubles": 0, "equipements": 0, "salles": 0}

    # types de salle par région (point repère de la lecture sémantique dans le polygone de la région)
    type_region = {}
    for s in sem["salles"]:
        rid = s.get("region")
        if isinstance(rid, str):
            rid = int(rid.strip("S")) if rid.strip("S").isdigit() else None
        if not rid or rid not in regions or not dans_poly(s["x"], s["y"], regions[rid]["poly"]):
            rid = next((r["id"] for r in plan["regions"] if dans_poly(s["x"], s["y"], r["poly"])), None)
        s["_region"] = rid
        if rid:
            type_region.setdefault(rid, s["type"])

    def type_au_point(x, y):
        for r in plan["regions"]:
            if dans_poly(x, y, r["poly"]):
                return type_region.get(r["id"]), r
        return None, None

    # 1. dalle au contour exact du pont
    m = Maille()
    m.prisme([tuple(q) for q in contour], z0 - 0.25, z0 - 0.002, "peinture_grise", "lino_gris")
    m.objet(f"Dalle_pont_{p}", colls["Ponts"], pivot, {"pont": p, "source": "contour du plan GA"})

    # 2. sols des salles
    sols = Maille()
    for r in plan["regions"]:
        if len(r["poly"]) < 3 or r["aire_m2"] < 0.8:
            continue
        t = type_region.get(r["id"])
        mat = SOL.get(t) if t else SOL_TEINTE.get(r["teinte"], "lino_gris")
        sols.plat([tuple(q) for q in r["poly"]], z0 + 0.008, mat)
    sols.objet(f"Sols_pont_{p}", colls["Ponts"], pivot, {"pont": p})

    aretes = list(zip(contour, contour[1:] + contour[:1]))

    def d_contour(pt):
        return min(dist_segment(pt, a_, b_) for a_, b_ in aretes)

    # 3. cloisons du plan (traits qui séparent deux salles), linteaux au-dessus des portes ;
    # les traits collés au bordé (embrasures de fenêtres) sont remplacés par la façade
    murs = Maille()
    for mur in plan["murs"]:
        if mur["type"] != "cloison":
            continue
        ep = min(max(mur.get("trait_m", 0.1), 0.07), 0.2)
        pts = mur["pts"]
        t_cotes = [(-1 if r_ == -1 else type_region.get(r_)) for r_ in mur.get("cotes", [0, 0])]
        # pas de mur entre deux espaces ouverts du même genre (bord de plateforme de garage, limite de pont extérieur)
        if t_cotes[0] == t_cotes[1] and t_cotes[0] in ("garage", "pont_exterieur", "pont_soleil"):
            continue
        ouvert = [t == -1 or t in EXTERIEUR for t in t_cotes]
        mat = "peinture_blanche" if any(ouvert) else "cloison_creme"     # paroi extérieure d'un rouf : blanche
        for a, b in zip(pts, pts[1:]):
            if d_contour(a) < 0.4 and d_contour(b) < 0.4:
                continue
            murs.segment(a, b, ep, z0, z0 + hauteur, mat, prolonge=ep / 2)
        stats["cloisons"] += 1
    portes = Maille()
    for d in plan["portes"]:
        h = d["charniere"]; v = d["vantail"]; j = d["jambage"]
        L = d["largeur"]
        if not (0.5 <= L <= 1.2):
            continue
        hp = min(2.05, hauteur - 0.05)
        murs.segment(h, j, 0.1, z0 + hp, z0 + hauteur, "cloison_creme")            # linteau
        dx, dy = v[0] - h[0], v[1] - h[1]
        n = math.hypot(dx, dy) or 1
        fin = (h[0] + dx / n * (L - 0.02), h[1] + dy / n * (L - 0.02))
        portes.segment(h, fin, 0.045, z0 + 0.01, z0 + hp - 0.01, "bois_moyen")        # vantail ouvert comme sur le plan
        # poignée
        px, py = h[0] + dx / n * (L - 0.1), h[1] + dy / n * (L - 0.1)
        portes.boite(px - 0.02, py - 0.02, z0 + 1.0, px + 0.02, py + 0.02, z0 + 1.08, "inox_brosse")
        stats["portes"] += 1
    murs.objet(f"Cloisons_pont_{p}", colls["Cloisons"], pivot, {"pont": p, "source": "traits du plan GA vectorisés"})
    portes.objet(f"Portes_pont_{p}", colls["Cloisons"], pivot, {"pont": p})

    # 4. façades et garde-corps sur le contour : façade vitrée si la salle intérieure est couverte, garde-corps sinon
    fac, gc, vit = Maille(), Maille(), Maille()
    # une fenêtre par cabine extérieure, centrée sur la cabine (projetée sur le contour le plus proche)
    fen_cabines = []
    for c in cabines.get(p, []):
        if not dans_poly(c["x"], c["y"], contour):
            continue
        cote = 1 if c["y"] > 0 else -1
        bord = c["y_haut"] if cote > 0 else c["y_bas"]
        cible = (c["x"], bord + cote * 0.4)
        a_, b_ = min(aretes, key=lambda e: dist_segment(cible, *e))
        if dist_segment(cible, a_, b_) > 1.2:
            continue                                   # cabine intérieure, sans hublot
        dx, dy = b_[0] - a_[0], b_[1] - a_[1]
        L2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((cible[0] - a_[0]) * dx + (cible[1] - a_[1]) * dy) / L2))
        px, py = a_[0] + t * dx, a_[1] + t * dy
        Ls = math.sqrt(L2); ux_, uy_ = dx / Ls, dy / Ls
        nx_, ny_ = (0.0, 1.0) if cote > 0 else (0.0, -1.0)
        cx, cy = px + nx_ * 0.09, py + ny_ * 0.09
        lf_ = min(0.95, c["l"] - 0.5)
        vit.segment((cx - ux_ * lf_ / 2, cy - uy_ * lf_ / 2), (cx + ux_ * lf_ / 2, cy + uy_ * lf_ / 2), 0.03,
                    z0 + 1.2 - 0.38, z0 + 1.2 + 0.38, "vitrage_exterieur")
        fen_cabines.append((px, py, c["l"]))
    n = len(contour)
    sens = 1 if aire(contour) > 0 else -1
    for i in range(n):
        a, b = contour[i], contour[(i + 1) % n]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 0.05:
            continue
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        ix, iy = -uy * sens, ux * sens                       # normale vers l'intérieur
        mx, my = (a[0] + b[0]) / 2 + ix * 0.6, (a[1] + b[1]) / 2 + iy * 0.6
        t, _ = type_au_point(mx, my)
        if t in EXTERIEUR or (t is None and p in (11, 12)):
            # garde-corps : poteaux + main courante + lisses
            k = max(1, int(L / 1.5))
            for s in range(k + 1):
                x, y = a[0] + ux * L * s / k, a[1] + uy * L * s / k
                gc.boite(x - 0.025, y - 0.025, z0, x + 0.025, y + 0.025, z0 + 1.1, "metal_peint_blanc")
            gc.segment(a, b, 0.06, z0 + 1.06, z0 + 1.12, "bois_teck", prolonge=0.03)
            for zz in (0.35, 0.7):
                gc.segment(a, b, 0.02, z0 + zz, z0 + zz + 0.02, "inox_brosse")
            continue
        fac.segment(a, b, 0.16, z0, z0 + hauteur + 0.25, "peinture_blanche", prolonge=0.08)
        if p in (7, 8, 9, 10, 11, 12) and L > 0.9:
            pas, lf, hf, zc = {9: (4.15, 3.3, 1.45, 1.35)}.get(p, (2.4, 0.95, 0.75, 1.2))
            k = max(1, int(L / pas))
            for s in range(k):
                c = (s + 0.5) / k
                cx, cy = a[0] + ux * L * c - ix * 0.09, a[1] + uy * L * c - iy * 0.09
                if any(abs(cx - xc) < lc / 2 + 0.2 and abs(cy - yc) < 2.0 for xc, yc, lc in fen_cabines):
                    continue          # la cabine a sa propre fenêtre, centrée
                lf_ = min(lf, L / k - 0.3)
                if lf_ < 0.4:
                    continue
                vit.segment((cx - ux * lf_ / 2, cy - uy * lf_ / 2), (cx + ux * lf_ / 2, cy + uy * lf_ / 2), 0.03,
                            z0 + zc - hf / 2, z0 + zc + hf / 2, "vitrage_exterieur")
    fac.objet(f"Facade_pont_{p}", colls["Facades"], pivot, {"pont": p})
    vit.objet(f"Vitrages_pont_{p}", colls["Facades"], pivot, {"pont": p})
    gc.objet(f"Garde_corps_pont_{p}", colls["Facades"], pivot, {"pont": p})

    # 5. mobilier : chaque cellule dessinée dans une zone de mobilier devient un meuble
    meubles_parent = bpy.data.objects.new(f"Mobilier_pont_{p}", None)
    colls["Mobilier"].objects.link(meubles_parent)
    meubles_parent.parent = pivot
    candidats = [dict(c, _src="cellule") for c in plan["cellules"]] + \
                [dict(cx=i["cx"], cy=i["cy"], l=i["l"], p=i["p"], angle=i["angle"], aire_m2=i["plein_m2"], rondeur=0.0, _src="ilot")
                 for i in plan["ilots"] if i["plein_m2"] > 0.12 and min(i["l"], i["p"]) > 0.3]
    zones = [dict(z) for z in sem["mobilier"]]
    # Repli sans lecture : dans les espaces publics du plan (teinte verte), les petites formes fermées dessinées
    # deviennent tables et chaises (rondes → tables rondes, petits carrés → chaises tournées vers la table voisine).
    for r in plan["regions"]:
        if r["teinte"] != "vert" or r["aire_m2"] < 4:
            continue
        xs_, ys_ = [q[0] for q in r["poly"]], [q[1] for q in r["poly"]]
        zones.append({"genre": "ensembles_table_chaises", "orientation": "vers_tables", "x0": min(xs_), "y0": min(ys_),
                      "x1": max(xs_), "y1": max(ys_), "_region": r["id"]})
    for z in zones:
        if z["genre"] in ("lits", "wc_lavabos"):
            continue   # intérieur des cabines : seules les cabines vitrines sont meublées (aménagement type)
        bz = (min(z["x0"], z["x1"]), min(z["y0"], z["y1"]), max(z["x0"], z["x1"]), max(z["y0"], z["y1"]))
        dedans = [c for c in candidats if dans_boite(c["cx"], c["cy"], bz, 0.1) and not c.get("_pris")]
        if "_region" in z:   # repli : seulement les cellules de cette salle, de taille de meuble
            dedans = [c for c in dedans if c["_src"] == "cellule" and c.get("salle") == z["_region"]
                      and 0.35 <= min(c["l"], c["p"]) and max(c["l"], c["p"]) <= 2.4]
        if not dedans:
            continue
        # cellules « tables » de la zone (les plus grandes) pour orienter les assises
        tables = [c for c in dedans if c["l"] * c["p"] >= 0.3]
        zcx, zcy = (z["x0"] + z["x1"]) / 2, (z["y0"] + z["y1"]) / 2
        for c in dedans:
            nom, params = choisir_meuble(z["genre"], c["l"], c["p"], c.get("rondeur", 0.0))
            if not nom:
                continue
            c["_pris"] = True
            ori = z.get("orientation", "libre")
            if ori in ORIENT:
                rz = ORIENT[ori]
            elif ori in ("vers_tables", "vers_centre") and nom not in ("table_restaurant_ronde", "table_rectangulaire", "table_basse", "table_exterieure"):
                cible = None
                if ori == "vers_tables" and tables:
                    t = min(tables, key=lambda t: (t["cx"] - c["cx"]) ** 2 + (t["cy"] - c["cy"]) ** 2)
                    if t is not c and math.hypot(t["cx"] - c["cx"], t["cy"] - c["cy"]) < 1.6:
                        cible = (t["cx"], t["cy"])
                if cible is None:
                    cible = (zcx, zcy)
                rz = lacet((cible[0] - c["cx"], cible[1] - c["cy"]))
                # on aligne sur l'axe du rectangle dessiné le plus proche
                base = -c["angle"]
                cand = [base + k * 90 for k in range(-4, 5)]
                rz = min(cand, key=lambda a: abs(((a - rz) + 180) % 360 - 180))
            else:
                rz = -c["angle"]
            # largeur / profondeur dans le bon sens : la largeur du meuble suit le côté du rectangle
            # dessiné qui est perpendiculaire à la direction dans laquelle il regarde
            if params.get("largeur", 0) > params.get("profondeur", 0) + 0.15:
                axe_long = -c["angle"] if c["l"] >= c["p"] else -c["angle"] + 90.0   # direction du grand côté dessiné
                cand = (axe_long, axe_long + 180.0)                                  # X local le long du grand côté
                rz = min(cand, key=lambda a: abs(((a - rz) + 180) % 360 - 180))
            elif params.get("profondeur", 0) > params.get("largeur", 0) + 0.15:
                axe_long = -c["angle"] if c["l"] >= c["p"] else -c["angle"] + 90.0
                cand = (axe_long + 90.0, axe_long - 90.0)                            # Y local le long du grand côté
                rz = min(cand, key=lambda a: abs(((a - rz) + 180) % 360 - 180))
            poser(nom, params, c["cx"], c["cy"], z0 + 0.01, rz, colls["Mobilier"], meubles_parent,
                  {"pont": p, "zone": z["genre"],
                   "source": "dessiné sur le plan GA" + (" ; nature supposée d'après la forme" if "_region" in z else "")})
            stats["meubles"] += 1

    # 6. équipements (escaliers, ascenseurs, comptoirs, piscine, canots…)
    halls = [r for r in plan["regions"] if r["teinte"] == "orange"]
    for q in cages_sup or []:
        cx_, cy_ = (q["x0"] + q["x1"]) / 2, (q["y0"] + q["y1"]) / 2
        deja = any(e["type"] == q["type"] and math.hypot((e["x0"] + e["x1"]) / 2 - cx_, (e["y0"] + e["y1"]) / 2 - cy_) < 2.5
                   for e in sem["equipements"])
        if not deja and any(dans_poly(cx_, cy_, r["poly"]) for r in halls):
            sem["equipements"].append(dict(q, notes="cage d'un autre pont prolongée : tombe dans un hall d'escalier du plan"))
    for e in sem["equipements"]:
        x0, x1 = sorted((e["x0"], e["x1"])); y0, y1 = sorted((e["y0"], e["y1"]))
        lx, ly = x1 - x0, y1 - y0
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        ori = e.get("orientation", "")
        t = e["type"]
        long_x = lx >= ly
        if t in ("escalier", "escalier_exterieur"):
            monte = ORIENT.get(ori)
            if monte is None:
                monte = 90.0 if long_x else 180.0
            # l'avant local (-Y) de l'escalier est le pied de la volée : il monte vers +Y local
            rz = monte + 180.0
            le_long = lx if abs(math.sin(math.radians(monte))) > 0.5 else ly
            le_large = ly if abs(math.sin(math.radians(monte))) > 0.5 else lx
            nom = "escalier_exterieur" if t == "escalier_exterieur" else ("escalier_deux_volees" if "demi" in e.get("forme", "") or "deux" in e.get("forme", "") else "escalier_droit")
            haut = (z_suivant - z0) if z_suivant else 2.8
            poser(nom, {"largeur": round(min(max(le_large, 0.9), 6.0), 2), "profondeur": round(min(max(le_long, 1.5), 12.0), 2), "hauteur": round(haut, 2)},
                  cx, cy, z0, rz, colls["Equipements_ponts"], pivot, {"pont": p, "type": t})
        elif t in ("ascenseur", "monte_charge"):
            haut = (z_suivant - z0) if z_suivant else 2.8
            poser("ascenseur", {"largeur": round(min(max(lx, 1.2), 3.0), 2), "profondeur": round(min(max(ly, 1.2), 3.0), 2), "hauteur": round(haut, 2)},
                  cx, cy, z0, 0.0, colls["Equipements_ponts"], pivot, {"pont": p, "type": t})
        else:
            table = {"comptoir_bar": "comptoir_bar", "comptoir_courbe": "comptoir_courbe", "buffet_self": "buffet_self",
                     "comptoir_reception": "comptoir_reception", "caisse": "caisse", "scene": "scene_estrade", "piano": "piano_queue",
                     "piscine": "piscine", "jacuzzi": "jacuzzi", "douche": "douche_exterieure", "canot_sauvetage": "canot_sauvetage",
                     "canot_secours": "canot_secours", "radeau": "conteneur_radeau", "mes": "mes", "bossoir": "bossoir",
                     "guindeau": "guindeau", "bitte_amarrage": "bitte_amarrage", "colonne": "colonne", "ecran": "ecran_tv",
                     "piste_danse": None, "cheminee": None, "mat": None, "zone_helico": None, "rampe_voitures": None,
                     "plateforme_voitures": None, "porte_etanche": "porte_etanche", "autre": None}
            nom = table.get(t)
            if not nom:
                continue
            # l'objet est modélisé avec sa longueur selon X : on le tourne si l'emprise est plus longue en Y
            cote = ORIENT.get(ori)
            if cote is not None:
                rz = cote
                large, prof = (ly, lx) if abs(math.sin(math.radians(rz))) > 0.5 else (lx, ly)
            else:
                rz = 0.0 if long_x else 90.0
                large, prof = (lx, ly) if long_x else (ly, lx)
            poser(nom, {"largeur": round(max(large, 0.4), 2), "profondeur": round(max(prof, 0.4), 2)}, cx, cy, z0, rz,
                  colls["Equipements_ponts"], pivot, {"pont": p, "type": t})
        stats["equipements"] += 1

    # 6 bis. îlots dessinés fermés (comptoirs, jardinières, blocs…) que la lecture n'a pas identifiés : bloc bas neutre,
    # à l'empreinte exacte du plan, pour ne pas laisser de vide là où le plan dessine quelque chose
    couverts = [(min(e["x0"], e["x1"]), min(e["y0"], e["y1"]), max(e["x0"], e["x1"]), max(e["y0"], e["y1"]))
                for e in sem["equipements"] + sem["mobilier"]]
    blocs = Maille()
    for r in plan["regions"]:
        if "enclave_dans" not in r or r["aire_m2"] > 25 or len(r["poly"]) < 3:
            continue
        x, y = r["repere"]
        if any(dans_boite(x, y, b, 0.2) for b in couverts):
            continue
        blocs.prisme([tuple(q) for q in r["poly"]], z0, z0 + 0.9, "stratifie_blanc", "stratifie_gris")
    blocs.objet(f"Ilots_dessines_pont_{p}", colls["Mobilier"], pivot,
                {"pont": p, "fiabilite": "forme exacte du plan, nature non identifiée (comptoir, jardinière, meuble…)"})

    # 7. salles nommées : un vide par salle avec ses métadonnées (étiquettes et recherche dans la visionneuse)
    for k, s in enumerate(sem["salles"]):
        if s["type"].startswith("cabine") and s["nom"].startswith("Cabine "):
            continue  # les cabines numérotées ont leur propre objet
        e = bpy.data.objects.new(f"Salle_{p}_{k:03d}", None)
        e.empty_display_type = "SPHERE"; e.empty_display_size = 0.3
        colls["Salles"].objects.link(e)
        e.location = (s["x"], s["y"], z0 + 1.6)
        e.parent = pivot
        e["nom"] = s["nom"]; e["type"] = s["type"]; e["pont"] = p
        e["nom_plan"] = s.get("nom_plan", "")
        e["emprise"] = [s["x0"], s["y0"], s["x1"], s["y1"]]
        stats["salles"] += 1
    for r in sem.get("reperes_manuscrits", []):
        e = bpy.data.objects.new(f"Repere_{r['code']}", None)
        e.empty_display_type = "CONE"; e.empty_display_size = 0.5
        colls["Salles"].objects.link(e)
        e.location = (r["x"], r["y"], z0 + 1.4)
        e.parent = pivot
        e["code"] = r["code"]; e["pont"] = p
        e["source"] = "annotation manuscrite du plan fourni (point de repère, probablement un QR code)"

    # 8. cabines numérotées : sol de la cabine (région du plan) nommé et renseigné, aménagement complet
    #    (objet cabine_type : lits, salle d'eau, armoire, fenêtre si extérieure) et porte côté coursive.
    #    Le plan ne montre pas l'aménagement réel ni la porte de chaque cabine (trop petits à cette échelle) :
    #    disposition type et position de porte supposées, marquées comme telles.
    murs_region = {}
    for mur in plan["murs"]:
        if mur["type"] != "cloison":
            continue
        g, d = mur.get("cotes", [0, 0])
        murs_region.setdefault(g, []).append((mur, d))
        murs_region.setdefault(d, []).append((mur, g))
    amenag = bpy.data.objects.new(f"Amenagement_cabines_pont_{p}", None)
    colls["Cabines"].objects.link(amenag)
    amenag.parent = pivot
    amenag["fiabilite"] = "aménagement type et porte supposés : le plan ne les montre pas cabine par cabine"
    portes_cab = Maille()
    for c in cabines.get(p, []):
        if not dans_poly(c["x"], c["y"], contour):
            print(f"  cabine {c['numero']} hors du pont {p} (position erronée dans la source) : ignorée")
            continue
        t, r = type_au_point(c["x"], c["y"] - 0.6 if c["y"] > 0 else c["y"] + 0.6)
        if r is None or r["aire_m2"] > 25:
            r = None
            poly = [(c["x"] - c["l"] / 2, c["y_bas"]), (c["x"] + c["l"] / 2, c["y_bas"]), (c["x"] + c["l"] / 2, c["y_haut"]), (c["x"] - c["l"] / 2, c["y_haut"])]
        else:
            poly = [tuple(q) for q in r["poly"]]
        m = Maille()
        m.plat(poly, z0 + 0.012, "moquette_bleue")
        ext = c["y_haut"] > 13.6 or c["y_bas"] < -13.6
        xs, ys = [q[0] for q in poly], [q[1] for q in poly]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        vitrine = c["numero"] in (vitrines or ())
        o = m.objet(f"Cabine_{c['numero']}", colls["Cabines"], pivot,
                    {"numero": c["numero"], "pont": p, "exterieure": ext, "proposee_checkin": c.get("checkin", True),
                     "vitrine": vitrine, "source_position": c["source"], "x_m": round(cx, 2), "y_m": round(cy, 2),
                     "largeur_m": round(x1 - x0, 2), "profondeur_m": round(y1 - y0, 2),
                     "surface_m2": round(abs(aire(poly)), 1)})
        # origine du nœud au centre du sol de la cabine : ancre des étiquettes et des travellings dans three.js
        o.data.transform(Matrix.Translation((-cx, -cy, -z0)))
        o.location = (cx, cy, z0)
        # côté de la porte : la cloison longitudinale qui sépare la cabine d'un grand espace (coursive, hall)
        long_cote = {"-Y": 0.0, "+Y": 0.0}
        ep_cote = {"-Y": 0.1, "+Y": 0.1}
        if r is not None:
            for mur, autre in murs_region.get(r["id"], []):
                ra = regions.get(autre)
                if ra is None or ra["aire_m2"] <= 25:
                    continue
                for a_, b_ in zip(mur["pts"], mur["pts"][1:]):
                    L_ = math.hypot(b_[0] - a_[0], b_[1] - a_[1])
                    if L_ < 0.4 or abs(b_[1] - a_[1]) > 0.25 * L_:
                        continue
                    if min(a_[0], b_[0]) > x1 + 0.2 or max(a_[0], b_[0]) < x0 - 0.2:
                        continue
                    k = "+Y" if (a_[1] + b_[1]) / 2 > cy else "-Y"
                    long_cote[k] += L_
                    ep_cote[k] = min(max(mur.get("trait_m", 0.1), 0.07), 0.2)
        if max(long_cote.values()) > 0.5:
            cote_porte = max(long_cote, key=long_cote.get)
            source_porte = "cloison commune avec la coursive (plan)"
        else:  # repli : porte vers l'axe du navire, côté opposé au bordé
            cote_porte = "-Y" if cy > 0 else "+Y"
            source_porte = "supposée vers l'axe du navire"
        larg, prof = x1 - x0, y1 - y0
        if larg < 1.5 or prof < 1.8 or larg > 5 or prof > 6:
            continue
        if not vitrine:   # porte seule : position déduite comme pour les vitrines, sans aménagement
            cab = {"porte_x": (1 if int(c["numero"]) % 2 else -1) * (larg / 2 - 0.55), "porte_largeur": 0.8}
        else:
            cab = None
        cab = cab or poser("cabine_type",
                    {"largeur": larg, "profondeur": prof, "hauteur": min(2.1, hauteur - 0.15), "couchettes": 2,
                     "exterieure": ext, "cote_porte": cote_porte,
                     "cote_salle_eau": "+X" if int(c["numero"]) % 2 else "-X"},
                    cx, cy, z0 + 0.012, 0.0, colls["Cabines"], amenag,
                    {"pont": p, "cabine": c["numero"], "fiabilite": "aménagement type supposé"},
                    nom_objet=f"Amenagement_{c['numero']}")
        stats["meubles"] += 1
        # porte : vantail fermé dans la cloison côté coursive, un peu plus épais qu'elle pour rester visible
        px = cx + float(cab.get("porte_x", 0.0))
        lp = float(cab.get("porte_largeur", 0.8))
        e = ep_cote[cote_porte] / 2 + 0.012
        yp = y0 - ep_cote[cote_porte] / 2 if cote_porte == "-Y" else y1 + ep_cote[cote_porte] / 2
        hp = min(2.0, hauteur - 0.1)
        portes_cab.boite(px - lp / 2, yp - e, z0 + 0.01, px + lp / 2, yp + e, z0 + hp, "bois_moyen")
        s_ = -1 if cote_porte == "-Y" else 1        # poignée côté coursive
        portes_cab.boite(px + lp / 2 - 0.12, yp + s_ * e - 0.02, z0 + 1.0, px + lp / 2 - 0.08, yp + s_ * (e + 0.03), z0 + 1.06,
                         "inox_brosse")
        o["cote_porte"] = cote_porte
        o["porte_source"] = source_porte
        stats["portes"] += 1
    portes_cab.objet(f"Portes_cabines_pont_{p}", colls["Cloisons"], pivot,
                     {"pont": p, "fiabilite": "porte de cabine supposée : côté coursive, à l'angle de la salle d'eau"})
    print(f"pont {p} : {stats}")
    return stats
