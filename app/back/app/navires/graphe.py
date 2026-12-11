"""Graphe de navigation calculé à partir du modèle (jamais dessiné à la main).

Principe, dans l'esprit d'IndoorGML (cellules d'espace + liens de connectivité) :

- chaque **porte** devient un nœud, au milieu de son ouverture ;
- dans chaque espace **traversable** (coursive, hall, restaurant…), on relie deux à deux ses portes par le plus
  court chemin *à l'intérieur* du polygone (graphe de visibilité sur ses sommets rentrants) : les distances
  suivent les vrais couloirs ;
- un espace de **destination** (cabine, salle, toilettes) a un nœud au point d'affichage, relié à ses portes ;
- les **liaisons verticales** (relationship) relient leurs espaces de pont en pont : escalier ou ascenseur ;
- les **points** (lieux, QR, zones de garage) sont rattachés à l'espace qui les contient.

Le résultat est un `networkx.Graph` dont chaque arête porte sa longueur en mètres, son mode (marche, escalier,
ascenseur) et `sans_marche`, plus sa trace (polyligne) pour l'affichage. Les fermetures temporaires (atelier,
onglet exploitation) retirent des espaces, des portes ou des liaisons sans toucher au modèle.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Iterable

import networkx as nx
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, shape

from .modele import TRAVERSABLES, Navire, texte

MARGE = 0.35          # on longe les murs à 35 cm, pas collé
ATTENTE_ASCENSEUR_M = 20.0  # pénalité d'attente, en mètres équivalents, hors PMR
FACTEUR_ESCALIER = 2.2      # longueur parcourue ≈ 2,2 × dénivelé quand l'escalier n'a pas de longueur mesurée


@dataclass
class Reseau:
    """Graphe d'un navire, avec de quoi retrouver les nœuds des points métiers."""

    graphe: nx.Graph
    noeud_de: dict[str, str] = field(default_factory=dict)   # id de feature → nœud du graphe
    pont_de_noeud: dict[str, str] = field(default_factory=dict)

    def en_dict(self) -> dict[str, Any]:
        """Forme sérialisable (paquet hors ligne, mobile)."""
        noeuds = [{"id": n, **{k: v for k, v in d.items()}} for n, d in self.graphe.nodes(data=True)]
        aretes = [{"de": a, "a": b, **{k: v for k, v in d.items()}} for a, b, d in self.graphe.edges(data=True)]
        return {"format": "cf-graphe/1", "noeuds": noeuds, "aretes": aretes, "points": self.noeud_de}


def _traversable(u: dict) -> bool:
    cf = u["properties"]["cf"]
    return cf.get("traversable", cf["type"] in TRAVERSABLES)


def _sommets(poly) -> list[tuple[float, float]]:
    """Coins où l'on peut tourner : sommets du polygone rétréci de la marge (trous compris)."""
    reduit = poly.buffer(-MARGE, join_style="mitre")
    if reduit.is_empty or reduit.area < 0.5:
        reduit = poly
    sommets: list[tuple[float, float]] = []
    for gp in getattr(reduit, "geoms", [reduit]):
        sommets += list(gp.exterior.coords)[:-1]
        for trou in gp.interiors:
            sommets += list(trou.coords)[:-1]
    return sommets


def _chemins_dans(poly, points: list[tuple[float, float]], paires: list[tuple[int, int]]) -> dict[tuple[int, int], list]:
    """Plus court chemin à l'intérieur du polygone pour chaque paire de points (graphe de visibilité).

    Les tests « ce segment reste-t-il dans l'espace ? » sont faits d'un bloc par shapely (vectorisé).
    """
    zone = poly.buffer(0.02)
    shapely.prepare(zone)
    coords = np.asarray(points, dtype=float)
    ia = np.array([a for a, _ in paires])
    ib = np.array([b for _, b in paires])
    directs = shapely.contains(zone, shapely.linestrings(np.stack([coords[ia], coords[ib]], axis=1)))
    resultat: dict[tuple[int, int], list] = {}
    restants = []
    for k, (a, b) in enumerate(paires):
        if directs[k]:
            resultat[(a, b)] = [points[a], points[b]]
        else:
            restants.append((a, b))
    if not restants:
        return resultat
    sommets = _sommets(poly)
    tous = np.vstack([coords, np.asarray(sommets, dtype=float)]) if sommets else coords
    k0 = len(points)
    I, J = np.triu_indices(len(tous), 1)
    garder = J >= k0  # au moins un coin : les liens directs entre points sont déjà connus
    I, J = I[garder], J[garder]
    visibles = shapely.contains(zone, shapely.linestrings(np.stack([tous[I], tous[J]], axis=1)))
    longueurs = np.hypot(tous[J, 0] - tous[I, 0], tous[J, 1] - tous[I, 1])
    vis = nx.Graph()
    vis.add_weighted_edges_from((int(a), int(b), float(l)) for a, b, l, ok in zip(I, J, longueurs, visibles) if ok)
    for k, (a, b) in enumerate(paires):
        if directs[k]:
            vis.add_edge(a, b, weight=math.dist(points[a], points[b]))
    par_depart: dict[int, list[int]] = {}
    for a, b in restants:
        par_depart.setdefault(a, []).append(b)
    for a, cibles in par_depart.items():
        chemins = nx.single_source_dijkstra_path(vis, a) if a in vis else {}
        for b in cibles:
            # pas de chemin intérieur (espace trop étroit) : ligne droite, que le contrôle signalera
            resultat[(a, b)] = [tuple(tous[t]) for t in chemins[b]] if b in chemins else [points[a], points[b]]
    return resultat


def _longueur(trace: list[tuple[float, float]]) -> float:
    return sum(math.dist(trace[i], trace[i + 1]) for i in range(len(trace) - 1))


def construire(navire: Navire, fermetures: Iterable[str] = ()) -> Reseau:
    fermes = set(fermetures)
    g = nx.Graph()
    reseau = Reseau(g)
    ponts = {p["id"]: p for p in navire.collections["level"]}
    unites = {u["id"]: u for u in navire.collections["unit"] if u["properties"]["cf"]["type"] != "vide" and u["id"] not in fermes}
    formes = {i: shape(u["geometry"]).buffer(0) for i, u in unites.items()}
    portes_de: dict[str, list[str]] = {i: [] for i in unites}

    def ajouter_noeud(nid: str, pont: str, xy: tuple[float, float], type_: str, ref: str | None = None, nom: str | None = None,
                      passage: bool = True) -> None:
        # passage : un itinéraire peut traverser ce nœud (faux pour une cabine ou un point, qui ne sont que départ ou arrivée)
        g.add_node(nid, pont=pont, x=round(xy[0], 3), y=round(xy[1], 3), type=type_, ref=ref, nom=nom, passage=passage)
        reseau.pont_de_noeud[nid] = pont

    # Portes.
    for o in navire.collections["opening"]:
        if o["id"] in fermes:
            continue
        ligne = LineString(o["geometry"]["coordinates"])
        milieu = ligne.interpolate(0.5, normalized=True)
        ajouter_noeud(o["id"], o["properties"]["level_id"], (milieu.x, milieu.y), "porte", o["id"])
        for u in o["properties"]["cf"]["unites"]:
            if u in portes_de:
                portes_de[u].append(o["id"])
        reseau.noeud_de[o["id"]] = o["id"]

    # Points rattachés à un espace : ancres (occupants), lieux, QR, zones de garage. Ils sont reliés aux portes de
    # leur espace comme son centre : pas de détour par le milieu d'un grand hall.
    points_de: dict[str, list[str]] = {i: [] for i in unites}

    def rattacher(fid: str, xy: tuple[float, float], uid: str | None, type_: str, nom: str | None, pont: str | None = None) -> None:
        if uid is None or uid not in unites:
            uid = next((i for i, f in formes.items() if (pont is None or unites[i]["properties"]["level_id"] == pont)
                        and f.contains(Point(xy))), None)
        if uid is None:
            return
        nid = f"{fid}#point"
        ajouter_noeud(nid, unites[uid]["properties"]["level_id"], xy, type_, fid, nom, passage=False)
        points_de[uid].append(nid)
        reseau.noeud_de[fid] = nid

    for a in navire.collections["anchor"]:
        rattacher(a["id"], tuple(a["geometry"]["coordinates"]), a["properties"]["unit_id"], "ancre", None)
    for o in navire.collections["occupant"]:
        if o["properties"]["anchor_id"] in reseau.noeud_de:
            reseau.noeud_de[o["id"]] = reseau.noeud_de[o["properties"]["anchor_id"]]
    for a in navire.collections["amenity"]:
        rattacher(a["id"], tuple(a["geometry"]["coordinates"]), a["properties"]["unit_ids"][0], a["properties"]["category"],
                  texte(a["properties"].get("name")))
    for r in navire.collections["repere"]:
        rattacher(r["id"], tuple(r["geometry"]["coordinates"]), r["properties"]["unit_id"], "repere", r["properties"].get("code"))
    for s in navire.collections["section"]:
        point = s["properties"].get("display_point")
        if point:
            rattacher(s["id"], tuple(point["coordinates"]), None, "zone", texte(s["properties"].get("name")), s["properties"]["level_id"])

    # Intérieur de chaque espace : plus courts chemins dans le polygone.
    for uid, u in unites.items():
        poly = formes[uid]
        if poly.is_empty:
            continue
        pont = u["properties"]["level_id"]
        centre = u["properties"].get("display_point", {}).get("coordinates") or list(poly.representative_point().coords[0])
        noeud_centre = f"{uid}#centre"
        ajouter_noeud(noeud_centre, pont, tuple(centre), u["properties"]["cf"]["type"], uid, texte(u["properties"].get("name")), _traversable(u))
        reseau.noeud_de[uid] = noeud_centre
        acces = list(portes_de[uid]) + [noeud_centre]
        if _traversable(u):
            paires = [(a, b) for i, a in enumerate(acces) for b in acces[i + 1:]]
        else:
            paires = [(p, noeud_centre) for p in portes_de[uid]]
        paires += [(pt, a) for pt in points_de[uid] for a in acces]
        if not paires:
            continue
        noms = list(dict.fromkeys(n for paire in paires for n in paire))
        rang = {n: i for i, n in enumerate(noms)}
        traces = _chemins_dans(poly, [(g.nodes[n]["x"], g.nodes[n]["y"]) for n in noms], [(rang[a], rang[b]) for a, b in paires])
        for a, b in paires:
            trace = traces[(rang[a], rang[b])]
            g.add_edge(a, b, longueur=round(_longueur(trace), 2), mode="marche", sans_marche=True, espace=uid,
                       trace=[[round(x, 2), round(y, 2)] for x, y in trace])

    # Liaisons verticales.
    for r in navire.collections["relationship"]:
        if r["id"] in fermes:
            continue
        p = r["properties"]
        cages = [ref["id"] for ref in p["intermediary"] if ref["id"] in unites]
        cages.sort(key=lambda i: ponts[unites[i]["properties"]["level_id"]]["properties"]["ordinal"])
        mode = "ascenseur" if p["category"] == "elevator" else "escalier"
        for a, b in zip(cages, cages[1:]):
            za = ponts[unites[a]["properties"]["level_id"]]["properties"]["cf"]["altitude_m"]
            zb = ponts[unites[b]["properties"]["level_id"]]["properties"]["cf"]["altitude_m"]
            denivele = abs(zb - za)
            longueur = p["cf"].get("longueur_m") or (denivele * FACTEUR_ESCALIER if mode == "escalier" else denivele)
            g.add_edge(f"{a}#centre", f"{b}#centre", longueur=round(longueur, 2), mode=mode, denivele=round(denivele, 2),
                       sans_marche=bool(p["cf"].get("sans_marche", mode == "ascenseur")), liaison=r["id"], trace=[])
        for c in cages:
            reseau.noeud_de.setdefault(r["id"], f"{c}#centre")
            g.nodes[f"{c}#centre"]["passage"] = True  # une cage d'escalier ou d'ascenseur se traverse d'un pont à l'autre

    return reseau


def controler_graphe(navire: Navire):
    """Contrôles qui demandent le graphe : navire d'un seul tenant, accès sans marche des cabines PMR."""
    from .validation import Probleme

    problemes = []
    reseau = construire(navire)
    g = reseau.graphe
    if g.number_of_nodes() == 0:
        return [Probleme("erreur", "graphe", "aucun chemin calculable : pas de portes ni d'espaces")]
    composantes = sorted(nx.connected_components(g), key=len, reverse=True)
    principale = composantes[0]
    for comp in composantes[1:]:
        refs = sorted({g.nodes[n].get("ref") for n in comp if g.nodes[n].get("ref")})
        nom = next((g.nodes[n].get("nom") for n in comp if g.nodes[n].get("nom")), None)
        unites = [navire.get(r) for r in refs if r and r.split(":")[1] == "unit"]
        reserve = bool(unites) and all(u and (u["properties"].get("restriction") == "employeesonly"
                                              or u["properties"]["cf"]["type"] in ("zone-equipage", "local")) for u in unites)
        problemes.append(Probleme("info" if reserve else "alerte", "isole", f"partie isolée du reste ({len(comp)} nœuds{', ' + nom if nom else ''}) : aucune porte ne la relie", refs[0] if refs else None))
    sans_marche = g.edge_subgraph([(a, b) for a, b, d in g.edges(data=True) if d["sans_marche"]])
    # Les cabines PMR (catalogue) doivent rejoindre un garage ou l'entrée sans marche.
    pmr = {n for n, c in navire.catalogue.get("cabines", {}).items() if c.get("accessiblePMR")}
    departs = [reseau.noeud_de[s["id"]] for s in navire.collections["section"] if s["id"] in reseau.noeud_de]
    for numero, u in navire.cabines().items():
        if numero not in pmr or not departs:
            continue
        n = reseau.noeud_de.get(u["id"])
        if n is None or n not in sans_marche or not any(d in sans_marche and nx.has_path(sans_marche, n, d) for d in departs):
            problemes.append(Probleme("erreur", "pmr", f"la cabine PMR {numero} n'a pas de chemin sans marche jusqu'au garage", u["id"]))
    return problemes
