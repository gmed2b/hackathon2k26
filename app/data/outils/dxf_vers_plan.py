# /// script
# requires-python = ">=3.10"
# dependencies = ["ezdxf>=1.1", "shapely>=2.0"]
# ///
"""Dessin CAO du bâtiment de la fac (batiment-fac.dxf) → plan de navigation cf-plan/2.

    uv run app/data/outils/dxf_vers_plan.py
    → app/navires/FAC/sources/batiment-v2.json (puis : importeur cf-navire, atelier, publication)

cf-plan/2 est un sur-ensemble de cf-plan/1 (niveaux, espaces, noeuds, liaisons, reperes, lieux
gardent leur forme) : le front peut le lire tel quel. S'y ajoutent murs, portes, escaliers, vides,
l'échelle et les hauteurs, avec leur source et leur fiabilité.

Le graphe de circulation est généré, pas dessiné à la main :
  - un nœud de chaque côté de chaque porte (à APPROCHE_PORTE du mur), reliés à travers la baie ;
  - l'axe des couloirs et du hall (axe médian du polygone), échantillonné, plus la projection
    de chaque porte sur cet axe ;
  - un nœud en retrait de chaque angle rentrant (espaces en L ou en U) ;
  - les lieux, les paliers d'escalier, la cabine d'ascenseur ;
  - dans chaque espace, toutes les paires de nœuds qui se voient (segment dans l'espace, loin
    des murs), sans les doublons presque alignés ;
  - les liaisons verticales (escaliers, ascenseur) entre étages.
Chaque liaison est ensuite testée contre les murs : le script échoue si une seule en traverse un.

Calques lus : <NIV>-MURS (polylignes fermées), <NIV>-PORTES (lignes + texte « id|fiabilité »),
<NIV>-ESPACES (polylignes + texte « id|type|nom|fiabilité »), <NIV>-ESCALIERS (« repère|fiabilité »),
<NIV>-ASCENSEUR, <NIV>-REPERES (cercles + texte « QR-… »). <NIV>-COTES est ignoré.
"""
from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import ezdxf
import shapely
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, polylabel, unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from releve_cao_fac import METRES_PAR_PIXEL, ORIGINE_PX, SOURCE, vers_m  # noqa: E402

ICI = Path(__file__).resolve().parent
FAC = ICI.parent / "fac"
DXF = FAC / "cao" / "batiment-fac.dxf"
SORTIE = ICI.parent.parent / "navires" / "FAC" / "sources" / "batiment-v2.json"

# --- Paramètres (tous ESTIMÉS : aucune cote n'a été mesurée sur place) ---------------------------
ECHELLE_CORRECTION = 1.0   # multiplie toutes les longueurs : = cote mesurée / cote du dessin
HAUTEUR_RDC_R1 = 5.0       # m, estimée : l'escalier hélicoïdal monte toute la hauteur de l'amphi
HAUTEUR_R1_R2 = 3.6        # m, estimée (hauteur d'étage courante)
DEMI_NIVEAU_R2 = 1.2       # m, estimée : petite volée de l'escalier A (7 marches comptées × 17 cm)
HAUTEUR_MARCHE = 0.17      # m, norme ERP (16-17 cm)
GIRON = 0.28               # m, norme ERP (28-30 cm)
COUT_ASCENSEUR = 15.0      # « longueur » conventionnelle d'un trajet d'ascenseur (attente), reprise de cf-plan/1
APPROCHE_PORTE = 0.5       # m, nœud de part et d'autre d'une porte
RETRAIT_COIN = 0.7         # m, retrait des nœuds d'angle rentrant
PAS_AXE = 4.0              # m, échantillonnage de l'axe des couloirs
MARGE_MUR = 0.05           # m, distance minimale entre une liaison et un mur (passage sous l'ascenseur du R+1 étroit au relevé)

K = ECHELLE_CORRECTION
ALTITUDES = {"RDC": 0.0, "R1": HAUTEUR_RDC_R1, "R2": HAUTEUR_RDC_R1 + HAUTEUR_R1_R2}
NOMS_NIVEAUX = {"RDC": "Rez-de-chaussée", "R1": "1er étage", "R2": "2e étage"}
TYPES_HORS_GRAPHE = {"vide"}
TYPES_AXE = {"couloir", "hall"}
TYPES_LIEU = {"salle", "amphi", "sanitaires"}
NOTE_ECHELLE = (f"échelle estimée d'après les normes (portes d'ERP 0,90 / 1,40 m, giron 28-30 cm) : "
                f"{METRES_PAR_PIXEL * K:.4f} m par pixel de la photo redressée du RDC, ±6 % ; "
                f"à confirmer par une cote mesurée")


def px(niv: str, x: float, y: float) -> tuple[float, float]:
    """Pixel de la photo redressée d'un étage → plan (m, y vers le sud)."""
    return P(*vers_m(niv, x, y))


def P(x: float, y: float) -> tuple[float, float]:
    """Dessin CAO (m, y vers le nord) → plan cf-plan (m, y vers le sud)."""
    return (round(x * K, 3), round(-y * K, 3))


# Demi-niveau du R+2 : le couloir, l'ascenseur, les salles nord-est, le palier de l'escalier A et la salle
# de cours sud sont en haut de la petite volée ; la salle nord est au pied, au niveau de la grande volée.
ESPACES_HAUT_R2 = {"r2-couloir", "r2-ascenseur", "r2-bureau-1", "r2-bureau-2", "r2-palier-a", "r2-salle-1"}

# Nœuds placés par configuration : id → (niveau, espace, type, position ou None = centre de l'espace)
NOEUDS_FIXES = {
    "rdc-entree": ("RDC", "rdc-hall", "lieu", "QR-RDC-ENTREE"),  # point bleu « Vous êtes ici »
    "rdc-asc": ("RDC", "rdc-ascenseur", "ascenseur", None),
    "r1-asc": ("R1", "r1-ascenseur", "ascenseur", None),
    "r2-asc": ("R2", "r2-ascenseur", "ascenseur", None),
    # pied et arrivée des volées placés aux extrémités opposées de la cage : la liaison garde un sens
    "rdc-esc-b": ("RDC", "rdc-escalier-b", "palier", px("RDC", 1895, 2850)),
    "r1-esc-b": ("R1", "r1-escalier-b", "palier", px("R1", 1870, 2625)),
    "r1-esc-a": ("R1", "r1-escalier-a", "palier", px("R1", 760, 1760)),
    "r2-esc-a": ("R2", "r2-escalier-a", "palier", px("R2", 968, 1828)),        # haut de la grande volée
    "r2-palier-haut": ("R2", "r2-palier-a", "palier", px("R2", 1165, 1712)),   # haut de la petite volée
}
# Liaisons verticales : (de, à, mode, note)
VERTICALES = [
    ("rdc-asc", "r1-asc", "ascenseur", "ascenseur : dessert RDC, R+1 et R+2 (capitaine)"),
    ("r1-asc", "r2-asc", "ascenseur", "au R+2, l'ascenseur ouvre sur le demi-niveau du couloir"),
    ("rdc-esc-b", "r1-esc-b", "escalier",
     "escalier B, hélicoïdal : monte toute la hauteur de l'amphi, arrive au R+1 dans la zone de la flèche verte"),
    ("r1-esc-a", "r2-esc-a", "escalier", "escalier A (au nord de l'amphi) : grande volée du R+1 à la salle nord du R+2"),
    ("r2-esc-a", "r2-palier-haut", "escalier",
     "escalier A, petite volée (7 marches) : de la salle nord au palier de la porte du couloir"),
]
# Lieux : (id, nœud, espace du nœud, nom, catégorie, rôle dans la démo)
LIEUX = [
    ("lieu-rdc-entree", "rdc-entree", "rdc-hall", "Entrée principale", "garage", "Garage 3A (départ du passager)"),
    ("lieu-rdc-amphi", "rdc-amphi", "rdc-amphi", "Amphithéâtre", "restaurant", "Restaurant Dolce Vita"),
    ("lieu-rdc-sanitaires", "rdc-sanitaires", "rdc-sanitaires", "Toilettes RDC", "sanitaires", "Toilettes"),
    ("lieu-rdc-salle-1", "rdc-salle-1", "rdc-salle-1", "Salle de cours RDC", "salle", None),
    ("lieu-r1-salle-1", "r1-salle-1", "r1-salle-1", "Salle de cours R+1 (nord-ouest)", "cabine", "Cabine 7213"),
    ("lieu-r1-salle-conseil", "r1-salle-conseil", "r1-salle-conseil", "Salle du conseil", "salle", None),
    ("lieu-r1-salle-nord", "r1-salle-nord", "r1-salle-nord", "Salle nord R+1", "salle", None),
    ("lieu-r1-amphi-haut", "r1-amphi-haut", "r1-amphi-haut", "Amphithéâtre (haut)", "salle", None),
    ("lieu-r1-sanitaires", "r1-wc-ne", "r1-wc-ne", "Toilettes R+1", "sanitaires", None),
    ("lieu-r2-salle-1", "r2-salle-1", "r2-salle-1", "Salle de cours R+2 sud", "cabine", "Cabine 8014"),
    # la salle du fond n'a pas de porte vers l'intérieur sur le plan : le bar passe dans la salle nord
    ("lieu-r2-salle-nord", "r2-salle-nord", "r2-salle-nord", "Salle de cours R+2 nord", "pont-exterieur", "Lido Beach Bar"),
]
ESCALIERS_EXTERIEURS = {"ESC-EXT-NE"}
ESCALIERS_DANS_GRAPHE = {"ESC-A", "ESC-A-PETITE", "ESC-B"}


class Erreur(Exception):
    pass


# --- Lecture du DXF ------------------------------------------------------------------------------
def lire_dxf() -> dict:
    msp = ezdxf.readfile(DXF).modelspace()
    cal: dict = defaultdict(lambda: defaultdict(list))
    for e in msp:
        niv, _, nom = e.dxf.layer.partition("-")
        if niv in ALTITUDES:
            cal[niv][nom].append(e)

    def poly(e):
        return Polygon([P(x, y) for x, y in e.get_points("xy")])

    def textes(ents):
        return [(t.dxf.text, Point(P(t.dxf.insert.x, t.dxf.insert.y))) for t in ents if t.dxftype() == "TEXT"]

    def etiqueter(polys, txts, quoi, niv):
        """Chaque texte va au plus petit polygone qui contient son point d'insertion."""
        etiq = [[] for _ in polys]
        for s, p in txts:
            dedans = [i for i, g in enumerate(polys) if g.buffer(1e-6).contains(p)]
            if not dedans:
                raise Erreur(f"{niv} {quoi} : étiquette « {s} » hors de tout polygone")
            etiq[min(dedans, key=lambda i: polys[i].area)].append(s)
        for i, e in enumerate(etiq):
            if len(e) != 1:
                raise Erreur(f"{niv} {quoi} : polygone n°{i} avec {len(e)} étiquettes {e}")
        return [e[0] for e in etiq]

    etages = {}
    for niv in ALTITUDES:
        c = cal[niv]
        murs = [poly(e) for e in c["MURS"] if e.dxftype() == "LWPOLYLINE"]
        # espaces
        polys = [poly(e) for e in c["ESPACES"] if e.dxftype() == "LWPOLYLINE"]
        espaces = []
        for g, s in zip(polys, etiqueter(polys, textes(c["ESPACES"]), "ESPACES", niv)):
            eid, typ, nom, fiab = s.split("|")
            espaces.append({"id": eid, "type": typ, "nom": nom, "fiabilite": fiab, "geom": orient(g, 1)})
        # portes : ligne + texte le plus proche de son milieu
        lignes = [LineString([P(e.dxf.start.x, e.dxf.start.y), P(e.dxf.end.x, e.dxf.end.y)])
                  for e in c["PORTES"] if e.dxftype() == "LINE"]
        portes = []
        libres = textes(c["PORTES"])
        for ln in lignes:
            m = ln.interpolate(0.5, normalized=True)
            j = min(range(len(libres)), key=lambda k: libres[k][1].distance(m))
            if libres[j][1].distance(m) > 0.6:
                raise Erreur(f"{niv} PORTES : ligne sans étiquette près de {m}")
            pid, fiab = libres.pop(j)[0].split("|")
            portes.append({"id": pid, "fiabilite": fiab, "geom": ln})
        # escaliers
        pe = [poly(e) for e in c["ESCALIERS"] if e.dxftype() == "LWPOLYLINE"]
        escaliers = [{"id": s.split("|")[0], "fiabilite": s.split("|")[1], "geom": g}
                     for g, s in zip(pe, etiqueter(pe, textes(c["ESCALIERS"]), "ESCALIERS", niv))]
        asc = [poly(e) for e in c["ASCENSEUR"] if e.dxftype() == "LWPOLYLINE"]
        # repères QR : cercle + texte le plus proche
        reperes = []
        tq = textes(c["REPERES"])
        for e in c["REPERES"]:
            if e.dxftype() == "CIRCLE":
                ctr = Point(P(e.dxf.center.x, e.dxf.center.y))
                s, _ = min(tq, key=lambda t: t[1].distance(ctr))
                reperes.append({"id": s, "geom": ctr})
        etages[niv] = {"murs": murs, "espaces": espaces, "portes": portes, "escaliers": escaliers,
                       "ascenseur": asc, "reperes": reperes, "obstacle": unary_union(murs)}
    return etages


# --- Graphe --------------------------------------------------------------------------------------
def fusion(geoms) -> list[LineString]:
    """Fusionne des segments en polylignes continues."""
    u = unary_union(geoms)
    if u.is_empty:
        return []
    if u.geom_type == "LineString":
        return [u]
    m = linemerge(u)
    return list(getattr(m, "geoms", [m]))


def axe_median(g: Polygon) -> list[LineString]:
    """Axe médian approché (diagramme de Voronoï du contour densifié), sans les branches vers les angles."""
    contour = shapely.segmentize(g.exterior, 0.2)
    vor = shapely.voronoi_polygons(MultiPoint(list(contour.coords)), only_edges=True)
    dedans = g.buffer(-0.05)
    aretes = [a for a in getattr(vor, "geoms", [vor]) if dedans.contains(a)]
    if not aretes:
        return []
    d = {}
    for a in aretes:
        for xy in a.coords:
            d[xy] = g.exterior.distance(Point(xy))
    seuil = 0.7 * max(d.values())
    garde = [a for a in aretes if all(d[xy] >= seuil for xy in a.coords)]
    lignes = fusion(garde)
    if not lignes:
        return []
    # élague les moignons courts (restes des branches d'angle)
    for _ in range(3):
        ext = defaultdict(int)
        for ln in lignes:
            for xy in (ln.coords[0], ln.coords[-1]):
                ext[(round(xy[0], 3), round(xy[1], 3))] += 1
        def pendante(ln):
            a, b = ln.coords[0], ln.coords[-1]
            return ext[(round(a[0], 3), round(a[1], 3))] == 1 or ext[(round(b[0], 3), round(b[1], 3))] == 1
        nouv = [ln for ln in lignes if not (pendante(ln) and ln.length < 1.5 and len(lignes) > 1)]
        lignes = fusion(nouv)
    return [ln.simplify(0.25) for ln in lignes if ln.length > 0.3]


def construire(etages: dict) -> dict:
    noeuds: dict[str, dict] = {}
    liaisons: list[dict] = []
    portes_sortie: list[dict] = []
    vides: list[dict] = []
    esp_index: dict[str, tuple[str, dict]] = {}

    for niv, e in etages.items():
        for s in e["espaces"]:
            esp_index[s["id"]] = (niv, s)

    def espace_en(niv, p: Point):
        cands = [s for s in etages[niv]["espaces"] if s["type"] not in TYPES_HORS_GRAPHE and s["geom"].contains(p)]
        return min(cands, key=lambda s: s["geom"].area)["id"] if cands else None

    def sous_niveau(niv, esp, p: Point):
        if niv == "R2" and esp in ESPACES_HAUT_R2:
            return "haut"
        return None

    def ajoute(nid, niv, p, typ, esp):
        if nid in noeuds:
            raise Erreur(f"nœud en double : {nid}")
        p = Point(p)
        sn = sous_niveau(niv, esp, p)
        n = {"id": nid, "niveau": niv, "x": round(p.x, 3), "y": round(p.y, 3), "type": typ, "espace": esp}
        if sn:
            n["sous_niveau"] = f"{niv}-{sn}"
            n["altitude"] = round(ALTITUDES[niv] + DEMI_NIVEAU_R2, 2)
        noeuds[nid] = n
        return n

    def altitude(n):
        return n.get("altitude", ALTITUDES[n["niveau"]])

    def dist(a, b):
        return math.hypot(a["x"] - b["x"], a["y"] - b["y"])

    def lier(a, b, mode="marche", note=None):
        na, nb = noeuds[a], noeuds[b]
        dz = round(abs(altitude(na) - altitude(nb)), 2)
        if mode == "marche":
            lg = dist(na, nb)
        elif mode == "escalier":
            lg = math.hypot(round(dz / HAUTEUR_MARCHE) * GIRON, dz) + dist(na, nb) * 0  # volée(s) estimée(s)
        else:
            lg = max(COUT_ASCENSEUR, dz)
        l = {"de": a, "a": b, "mode": mode, "longueur": round(lg, 2)}
        if mode != "marche":
            l["denivele"] = dz
            l["estime"] = True
            if note:
                l["note"] = note
        liaisons.append(l)

    portes_out = []
    # 1. portes
    for niv, e in etages.items():
        for d in e["portes"]:
            ln = d["geom"]
            (ax, ay), (bx, by) = ln.coords
            L = ln.length
            ux, uy = (bx - ax) / L, (by - ay) / L
            nx, ny = -uy, ux
            mx, my = (ax + bx) / 2, (ay + by) / 2
            cotes = [Point(mx + nx * APPROCHE_PORTE, my + ny * APPROCHE_PORTE),
                     Point(mx - nx * APPROCHE_PORTE, my - ny * APPROCHE_PORTE)]
            esps = [espace_en(niv, p) for p in cotes]
            ids = []
            if all(esps):
                if esps[0] == esps[1]:
                    raise Erreur(f"{d['id']} : les deux côtés tombent dans {esps[0]}")
                for k, (p, s) in enumerate(zip(cotes, esps), 1):
                    ajoute(f"{d['id']}-{k}", niv, p, "porte", s)
                    ids.append(f"{d['id']}-{k}")
                lier(ids[0], ids[1])
            portes_out.append({
                "id": d["id"], "niveau": niv, "nature": "baie" if d["id"].split("-")[1] == "o" else "porte",
                "milieu": [round(mx, 3), round(my, 3)], "largeur": round(L, 2),
                "axe": [[round(ax, 3), round(ay, 3)], [round(bx, 3), round(by, 3)]],
                "orientation": round(math.atan2(ny, nx), 4),
                "espaces": [s or "exterieur" for s in esps], "noeuds": ids,
                "source": SOURCE, "fiabilite": d["fiabilite"],
            })

    # 2. nœuds fixes (lieux particuliers, paliers, ascenseur)
    reperes_pos = {r["id"]: r["geom"] for e in etages.values() for r in e["reperes"]}
    for nid, (niv, esp, typ, pos) in NOEUDS_FIXES.items():
        g = esp_index[esp][1]["geom"]
        if pos is None:
            p = polylabel(g, 0.05)
        elif isinstance(pos, str):
            p = reperes_pos[pos]
        else:
            p = Point(pos)
        if not g.contains(p):
            raise Erreur(f"{nid} hors de {esp}")
        ajoute(nid, niv, p, typ, esp)

    # 3. par espace : lieux, angles rentrants, axe des couloirs
    for niv, e in etages.items():
        for s in e["espaces"]:
            g = s["geom"]
            if s["type"] in TYPES_HORS_GRAPHE:
                vides.append(s)
                continue
            if not any(n["espace"] == s["id"] for n in noeuds.values()):
                continue  # espace sans porte relevée : hors graphe
            lieu = next((l for l in LIEUX if l[2] == s["id"]), None)
            if lieu and lieu[1] not in noeuds:
                ajoute(lieu[1], niv, polylabel(g, 0.05), "lieu", s["id"])
            elif not lieu and s["type"] in TYPES_LIEU:
                ajoute(s["id"], niv, polylabel(g, 0.05), "lieu", s["id"])
            # angles rentrants
            co = list(g.exterior.coords)[:-1]
            for i, v in enumerate(co):
                a, b = co[i - 1], co[(i + 1) % len(co)]
                cross = (v[0] - a[0]) * (b[1] - v[1]) - (v[1] - a[1]) * (b[0] - v[0])
                if cross >= -1e-9:
                    continue  # angle saillant (polygone orienté dans le sens direct)
                da = math.hypot(a[0] - v[0], a[1] - v[1])
                db = math.hypot(b[0] - v[0], b[1] - v[1])
                bx_, by_ = -((a[0] - v[0]) / da + (b[0] - v[0]) / db), -((a[1] - v[1]) / da + (b[1] - v[1]) / db)
                nb = math.hypot(bx_, by_) or 1
                for r in (RETRAIT_COIN * 1.41, RETRAIT_COIN):
                    p = Point(v[0] + bx_ / nb * r, v[1] + by_ / nb * r)
                    if g.contains(p) and p.distance(e["obstacle"]) > 0.3:
                        ajoute(f"{s['id']}-coin-{i}", niv, p, "passage", s["id"])
                        break
            # axe des couloirs et du hall
            if s["type"] in TYPES_AXE:
                axes = axe_median(g)
                k = 0
                pts = []
                for ln in axes:
                    n = max(1, round(ln.length / PAS_AXE))
                    pts += [ln.interpolate(t / n, normalized=True) for t in range(n + 1)]
                    pts += [Point(xy) for xy in ln.coords]
                    for n_ in [n_ for n_ in noeuds.values() if n_["espace"] == s["id"] and n_["type"] == "porte"]:
                        pts.append(ln.interpolate(ln.project(Point(n_["x"], n_["y"]))))
                for p in pts:
                    if p.distance(e["obstacle"]) < 0.3 or not g.contains(p):
                        continue
                    if any(math.hypot(p.x - n_["x"], p.y - n_["y"]) < 0.8
                           for n_ in noeuds.values() if n_["niveau"] == niv):
                        continue
                    ajoute(f"{s['id']}-axe-{k}", niv, p, "passage", s["id"])
                    k += 1

    # 4. visibilité dans chaque espace
    for niv, e in etages.items():
        obst = e["obstacle"]
        for s in e["espaces"]:
            g = s["geom"].buffer(1e-3)
            ns = [n for n in noeuds.values() if n["espace"] == s["id"]]
            vis = []
            for i in range(len(ns)):
                for j in range(i + 1, len(ns)):
                    a, b = ns[i], ns[j]
                    if a.get("sous_niveau") != b.get("sous_niveau"):
                        continue
                    seg = LineString([(a["x"], a["y"]), (b["x"], b["y"])])
                    if g.contains(seg) and seg.distance(obst) >= MARGE_MUR:
                        vis.append((dist(a, b), a, b))
            vis.sort(key=lambda t: t[0])
            for d_ab, a, b in vis:
                if any(dist(a, w) + dist(w, b) <= 1.06 * d_ab for w in ns if w is not a and w is not b):
                    continue  # un autre nœud est presque sur le chemin : on passe par lui
                lier(a["id"], b["id"])

    # 5. liaisons verticales
    for a, b, mode, note in VERTICALES:
        lier(a, b, mode, note)

    return {"noeuds": noeuds, "liaisons": liaisons, "portes": portes_out, "vides": vides}


def verifier(etages: dict, graphe: dict) -> dict:
    """Aucune liaison à plat ne traverse un mur ; tout le graphe est relié au départ."""
    noeuds, liaisons = graphe["noeuds"], graphe["liaisons"]
    fautes = []
    for l in liaisons:
        a, b = noeuds[l["de"]], noeuds[l["a"]]
        if l["mode"] != "marche":
            continue
        if a["niveau"] != b["niveau"]:
            fautes.append(f"{l['de']} → {l['a']} : marche entre deux niveaux")
            continue
        seg = LineString([(a["x"], a["y"]), (b["x"], b["y"])])
        inter = seg.intersection(etages[a["niveau"]]["obstacle"]).length
        if inter > 0.01:
            fautes.append(f"{l['de']} → {l['a']} : traverse un mur sur {inter:.2f} m")
    # connexité depuis le départ
    voisins = defaultdict(set)
    for l in liaisons:
        voisins[l["de"]].add(l["a"])
        voisins[l["a"]].add(l["de"])
    vus, pile = {"rdc-entree"}, ["rdc-entree"]
    while pile:
        for v in voisins[pile.pop()]:
            if v not in vus:
                vus.add(v)
                pile.append(v)
    isoles = sorted(set(noeuds) - vus)
    for _, nid, *_ in LIEUX:
        if nid not in vus:
            fautes.append(f"lieu {nid} injoignable depuis rdc-entree")
    if fautes:
        raise Erreur("test des liaisons : " + " ; ".join(fautes))
    return {"liaisons_testees": sum(1 for l in liaisons if l["mode"] == "marche"),
            "traversees_de_mur": 0, "noeuds_isoles_retires": isoles}


def main() -> int:
    try:
        etages = lire_dxf()
        graphe = construire(etages)
        bilan = verifier(etages, graphe)
    except Erreur as err:
        print(f"ÉCHEC : {err}", file=sys.stderr)
        return 1
    noeuds = {k: v for k, v in graphe["noeuds"].items() if k not in bilan["noeuds_isoles_retires"]}
    liaisons = [l for l in graphe["liaisons"] if l["de"] in noeuds and l["a"] in noeuds]
    bilan["liaisons_testees"] = sum(1 for l in liaisons if l["mode"] == "marche")

    def coords(g):
        return [[round(x, 3), round(y, 3)] for x, y in list(g.exterior.coords)[:-1]]

    def poly_n(x, y, niv):  # plus proche nœud, de préférence dans le même espace
        p = Point(x, y)
        esp = [s for s in etages[niv]["espaces"] if s["type"] not in TYPES_HORS_GRAPHE and s["geom"].contains(p)]
        esp = min(esp, key=lambda s: s["geom"].area)["id"] if esp else None
        cands = [n for n in noeuds.values() if n["niveau"] == niv and (esp is None or n["espace"] == esp)] or \
                [n for n in noeuds.values() if n["niveau"] == niv]
        return min(cands, key=lambda n: math.hypot(n["x"] - x, n["y"] - y))["id"]

    espaces, murs, escaliers, reperes = [], [], [], []
    for niv, e in etages.items():
        for s in e["espaces"]:
            if s["type"] in TYPES_HORS_GRAPHE:
                continue
            d = {"id": s["id"], "niveau": niv, "type": s["type"], "nom": s["nom"], "polygone": coords(s["geom"]),
                 "source": SOURCE, "fiabilite": s["fiabilite"]}
            if niv == "R2" and s["id"] in ESPACES_HAUT_R2:
                d["sous_niveau"] = "R2-haut"
                d["altitude"] = round(ALTITUDES[niv] + DEMI_NIVEAU_R2, 2)
            espaces.append(d)
        for i, m in enumerate(e["murs"]):
            r = m.minimum_rotated_rectangle
            c = list(r.exterior.coords)
            cotes_ = sorted([math.dist(c[0], c[1]), math.dist(c[1], c[2])])
            murs.append({"id": f"{niv.lower()}-mur-{i}", "niveau": niv, "polygone": coords(m),
                         "epaisseur": round(cotes_[0], 3), "longueur": round(cotes_[1], 3), "source": SOURCE})
        for s in e["escaliers"]:
            ext = s["id"] in ESCALIERS_EXTERIEURS
            escaliers.append({"id": f"{niv.lower()}-{s['id'].lower()}", "repere": s["id"], "niveau": niv,
                              "polygone": coords(s["geom"]), "exterieur": ext,
                              "dans_graphe": s["id"] in ESCALIERS_DANS_GRAPHE,
                              "source": SOURCE, "fiabilite": s["fiabilite"]})
        for r in e["reperes"]:
            x, y = round(r["geom"].x, 3), round(r["geom"].y, 3)
            reperes.append({"id": r["id"], "type": "qr", "noeud": poly_n(x, y, niv), "niveau": niv, "x": x, "y": y,
                            "contenu": f"cfnav://fac-demo/repere/{r['id']}", "taille": 0.125, "source": SOURCE})
    for n in noeuds.values():
        n["source"] = SOURCE
    lieux = [{"id": lid, "noeud": nid, "nom": nom, "categorie": cat, "role_demo": role, "source": SOURCE}
             for lid, nid, _, nom, cat, role in LIEUX]

    plan = {
        "format": "cf-plan/2",
        "compatible": "cf-plan/1",
        "id": "fac-demo",
        "nom": "Bâtiment de la fac (démonstration du repérage)",
        "type": "batiment",
        "unite": "m",
        "repere": ("x vers l'est, y vers le sud, origine au coin nord-ouest du relevé "
                   f"(pixel {ORIGINE_PX} de la photo redressée du RDC) ; altitude en mètres au-dessus du RDC"),
        "precision": NOTE_ECHELLE + " ; hauteurs d'étage estimées",
        "source": SOURCE,
        "echelle": {"metres_par_pixel": round(METRES_PAR_PIXEL * K, 5), "correction": K,
                    "methode": "médiane d'indices normalisés : portes d'ERP (1 UP 0,90 m, 2 UP 1,40 m), giron d'escalier 28-30 cm, tables de cours",
                    "incertitude": "±6 % (estimée)", "statut": "à confirmer par une cote mesurée"},
        "hauteurs": {"RDC-R1": HAUTEUR_RDC_R1, "R1-R2": HAUTEUR_R1_R2, "demi_niveau_R2": DEMI_NIVEAU_R2,
                     "statut": "estimées, aucune mesure sur place"},
        "niveaux": [{"id": n, "nom": NOMS_NIVEAUX[n], "ordre": i, "altitude": ALTITUDES[n], "estime": n != "RDC"}
                    for i, n in enumerate(ALTITUDES)],
        "espaces": espaces,
        "noeuds": list(noeuds.values()),
        "liaisons": liaisons,
        "reperes": reperes,
        "lieux": lieux,
        "murs": murs,
        "portes": graphe["portes"],
        "escaliers": escaliers,
        "vides": [{"id": s["id"], "niveau": "R2", "nom": s["nom"], "polygone": coords(s["geom"]),
                   "source": SOURCE, "fiabilite": s["fiabilite"]} for s in graphe["vides"]],
        "controle": {**bilan, "test": "aucune liaison à plat ne coupe un mur (shapely, tolérance 1 cm)"},
    }
    SORTIE.write_text(json.dumps(plan, ensure_ascii=False, indent=1) + "\n")
    print(f"{SORTIE.relative_to(ICI.parent.parent)} : {len(espaces)} espaces, {len(plan['noeuds'])} nœuds, "
          f"{len(liaisons)} liaisons, {len(murs)} murs, {len(plan['portes'])} portes, {len(reperes)} repères, "
          f"{len(lieux)} lieux")
    print(f"test des murs : {bilan['liaisons_testees']} liaisons à plat, 0 traversée ; "
          f"nœuds isolés retirés : {bilan['noeuds_isoles_retires'] or 'aucun'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
