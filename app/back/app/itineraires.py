"""Itinéraires à bord : de la voiture à la cabine, et retour ; vers un lieu, ou le plus proche d'un type.

Le navire devient un graphe :
- sur les ponts dessinés (7, 8, 11), on marche dans l'espace libre entre les cabines, découpé
  en cases de 5 unités (environ 0,5 m) ;
- sur les ponts sans plan (garages 3, 5, 6, ponts publics 9 et 10), on va en ligne droite d'un
  point connu à un autre, avec un détour forfaitaire ;
- d'un pont à l'autre, on prend un escalier ou un ascenseur. En mode PMR, jamais d'escalier.

Les positions des escaliers, des ascenseurs et des zones de garage sont estimées d'après le plan
de l'application officielle : un itinéraire est un guide, et la réponse le dit.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field
from itertools import combinations

import networkx as nx
from sqlmodel import Session, select

from app.erreurs import ErreurApi
from app.modeles import Cabine, Garage, Liaison, Lieu

UNITES_PAR_METRE = 10.4  # la coque fait environ 321 unités de large sur les plans, pour 30,80 m
CASE = 5.0  # côté d'une case de la grille de marche, en unités
MARGE = 2.0  # les cabines voisines se touchent : on les épaissit pour qu'aucun chemin ne passe entre elles
DETOUR = 1.2  # sur un pont sans plan, on ne marche jamais tout à fait en ligne droite
ESCALIER_PAR_PONT = 8.0  # mètres de marche équivalents pour monter ou descendre un pont à pied
ASCENSEUR_ATTENTE = 20.0  # mètres équivalents pour l'attente de l'ascenseur
ASCENSEUR_PAR_PONT = 2.0
VITESSE = 1.0  # mètres par seconde, à bord, avec des bagages

AVERTISSEMENT = (
    "Itinéraire indicatif : les positions des escaliers, des ascenseurs et des zones de garage sont "
    "estimées d'après le plan de l'application Corsica Ferries, et restent à vérifier à bord."
)


@dataclass
class Grille:
    """L'espace où l'on peut marcher sur un pont dessiné."""

    pont: int
    x0: float
    y0: float
    libres: set[tuple[int, int]] = field(default_factory=set)

    def centre(self, i: int, j: int) -> tuple[float, float]:
        return (self.x0 + (i + 0.5) * CASE, self.y0 + (j + 0.5) * CASE)

    def case_proche(self, x: float, y: float) -> tuple[int, int]:
        """Case libre la plus proche d'un point, cherchée par anneaux de plus en plus larges."""
        i0, j0 = int((x - self.x0) // CASE), int((y - self.y0) // CASE)
        for rayon in range(0, 400):
            anneau = [
                (i, j)
                for i in range(i0 - rayon, i0 + rayon + 1)
                for j in range(j0 - rayon, j0 + rayon + 1)
                if max(abs(i - i0), abs(j - j0)) == rayon and (i, j) in self.libres
            ]
            if anneau:
                return min(anneau, key=lambda c: math.dist(self.centre(*c), (x, y)))
        raise ValueError(f"pont {self.pont} : aucune case libre près de ({x}, {y})")


def _grille(pont: int, cabines: list[Cabine]) -> Grille:
    """Grille du pont : l'emprise des cabines, moins les cabines elles-mêmes."""
    xmin = min(c.x for c in cabines)
    ymin = min(c.y for c in cabines)
    xmax = max(c.x + c.largeur for c in cabines)
    ymax = max(c.y + c.hauteur for c in cabines)
    grille = Grille(pont, xmin, ymin)
    nb_i, nb_j = math.ceil((xmax - xmin) / CASE), math.ceil((ymax - ymin) / CASE)
    for i in range(nb_i):
        for j in range(nb_j):
            cx, cy = grille.centre(i, j)
            if not any(
                c.x - MARGE <= cx <= c.x + c.largeur + MARGE and c.y - MARGE <= cy <= c.y + c.hauteur + MARGE
                for c in cabines
                if abs(c.y + c.hauteur / 2 - cy) < 60
            ):
                grille.libres.add((i, j))
    return grille


@dataclass
class Reseau:
    graphe: nx.Graph
    liaisons: dict[str, Liaison]
    grilles: dict[int, Grille]


def _distance(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.dist(a, b) / UNITES_PAR_METRE


def construire_reseau(s: Session, code: str) -> Reseau:
    graphe = nx.Graph()
    cabines = list(s.exec(select(Cabine).where(Cabine.navire_code == code)))
    liaisons = {
        l.id: l
        for l in s.exec(select(Liaison).where(Liaison.navire_code == code))
        if l.type in ("escalier", "ascenseur") and l.x is not None
    }
    garages = list(s.exec(select(Garage).where(Garage.navire_code == code)))
    lieux = list(s.exec(select(Lieu).where(Lieu.navire_code == code)))

    par_pont: dict[int, list[Cabine]] = defaultdict(list)
    for c in cabines:
        par_pont[c.pont].append(c)
    grilles = {pont: _grille(pont, liste) for pont, liste in par_pont.items()}

    # Marche sur les ponts dessinés : 8 voisins, sans couper les angles des cabines.
    for pont, grille in grilles.items():
        for i, j in grille.libres:
            graphe.add_node(("case", pont, i, j), pont=pont, pos=grille.centre(i, j))
            for di, dj in ((1, 0), (0, 1), (1, 1), (1, -1)):
                voisin = (i + di, j + dj)
                if voisin not in grille.libres:
                    continue
                if di and dj and ((i + di, j) not in grille.libres or (i, j + dj) not in grille.libres):
                    continue
                pas = CASE * (math.sqrt(2) if di and dj else 1) / UNITES_PAR_METRE
                graphe.add_edge(("case", pont, i, j), ("case", pont, *voisin), weight=pas, type="marche")

    def relier_a_la_grille(noeud: tuple, pont: int, pos: tuple[float, float]) -> None:
        case = grilles[pont].case_proche(*pos)
        graphe.add_edge(noeud, ("case", pont, *case), weight=_distance(pos, grilles[pont].centre(*case)), type="marche")

    for c in cabines:
        pos = (c.x + c.largeur / 2, c.y + c.hauteur / 2)
        graphe.add_node(("cabine", c.numero), pont=c.pont, pos=pos)
        relier_a_la_grille(("cabine", c.numero), c.pont, pos)

    paliers: dict[int, list[tuple]] = defaultdict(list)
    for l in liaisons.values():
        for pont in l.ponts:
            noeud = ("palier", l.id, pont)
            graphe.add_node(noeud, pont=pont, pos=(l.x, l.y))
            paliers[pont].append(noeud)
            if pont in grilles:
                relier_a_la_grille(noeud, pont, (l.x, l.y))
        for a, b in combinations(sorted(l.ponts), 2):
            nb = b - a
            poids = ESCALIER_PAR_PONT * nb if l.type == "escalier" else ASCENSEUR_ATTENTE + ASCENSEUR_PAR_PONT * nb
            graphe.add_edge(("palier", l.id, a), ("palier", l.id, b), weight=poids, type=l.type, liaison=l.id)

    # Lieux : sur un pont dessiné, reliés à la grille ; ailleurs, en ligne droite (juste après).
    lieux_hors_grille: dict[int, list[tuple]] = defaultdict(list)
    for l in lieux:
        if l.x is None:
            continue
        noeud = ("lieu", l.id)
        graphe.add_node(
            noeud,
            pont=l.pont,
            pos=(l.x, l.y),
            libelle=l.details.get("libelle") or l.nom,
            type_lieu=l.type,
            zone=l.zone,
            accessible=bool(l.details.get("accessibles")),
            position_a_verifier="position" in (l.a_verifier or []),
        )
        if l.pont in grilles:
            relier_a_la_grille(noeud, l.pont, (l.x, l.y))
        else:
            lieux_hors_grille[l.pont].append(noeud)

    def ligne_droite(a: tuple, b: tuple) -> None:
        poids = _distance(graphe.nodes[a]["pos"], graphe.nodes[b]["pos"]) * DETOUR
        graphe.add_edge(a, b, weight=poids, type="marche")

    # Ponts publics sans plan : en ligne droite entre paliers et lieux. Dans les garages, on ne
    # traverse pas le pont entre les véhicules : on quitte la zone par l'escalier ou l'ascenseur de sa
    # couleur, comme l'indique la signalétique. Un lieu du garage (la sortie) suit la même règle.
    ponts_garages = {g.pont for g in garages}
    for pont in set(paliers) | set(lieux_hors_grille):
        if pont in grilles:
            continue
        if pont in ponts_garages:
            for lieu in lieux_hors_grille.get(pont, []):
                for palier in paliers.get(pont, []):
                    if liaisons[palier[1]].zone == graphe.nodes[lieu]["zone"]:
                        ligne_droite(lieu, palier)
            continue
        for a, b in combinations(paliers.get(pont, []) + lieux_hors_grille.get(pont, []), 2):
            ligne_droite(a, b)

    for g in garages:
        if g.x is None:
            continue
        noeud = ("garage", g.id)
        graphe.add_node(noeud, pont=g.pont, pos=(g.x, g.y), couleur=g.couleur)
        for palier in paliers.get(g.pont, []):
            if liaisons[palier[1]].couleur == g.couleur:
                poids = _distance((g.x, g.y), graphe.nodes[palier]["pos"]) * DETOUR
                graphe.add_edge(noeud, palier, weight=poids, type="marche")

    return Reseau(graphe=graphe, liaisons=liaisons, grilles=grilles)


def reseau_du_navire(cache: dict, s: Session, code: str) -> Reseau:
    """Le réseau du navire, construit à la première demande (quelques secondes), puis gardé en mémoire."""
    if code not in cache:
        cache[code] = construire_reseau(s, code)
    return cache[code]


# --- Calcul et description d'un itinéraire ---

TYPES_DE_POINT = {"cabine": "la cabine", "garage": "le garage", "lieu": "le lieu"}


def lire_point(texte: str, arrivee: bool = False) -> tuple[str, str]:
    """« cabine:7233 », « garage:5C-5D », « lieu:dolce-vita » -> nœud du graphe.

    À l'arrivée seulement, « type:toilettes » demande le lieu de ce type le plus proche.
    """
    type_, _, identifiant = texte.partition(":")
    permis = [*TYPES_DE_POINT, "type"] if arrivee else list(TYPES_DE_POINT)
    if type_ not in permis or not identifiant:
        attendu = "cabine:NUMERO, garage:ZONE, lieu:ID" + (" ou type:TYPE" if arrivee else "")
        raise ErreurApi(400, "POINT_INVALIDE", f"Point « {texte} » invalide : attendu {attendu}.", {"point": texte})
    return (type_, identifiant)


def _arrondi(metres: float) -> int:
    return max(5, 5 * round(metres / 5))


def _simplifier(points: list[tuple[float, float]]) -> list[list[float]]:
    """Garde seulement les points où le chemin change de direction."""
    if len(points) <= 2:
        return [[round(x, 1), round(y, 1)] for x, y in points]
    gardes = [points[0]]
    for precedent, point, suivant in zip(points, points[1:], points[2:]):
        d1 = (point[0] - precedent[0], point[1] - precedent[1])
        d2 = (suivant[0] - point[0], suivant[1] - point[1])
        if abs(d1[0] * d2[1] - d1[1] * d2[0]) > 1e-6:
            gardes.append(point)
    gardes.append(points[-1])
    return [[round(x, 1), round(y, 1)] for x, y in gardes]


def _nom(graphe: nx.Graph, noeud: tuple) -> str:
    if noeud[0] == "lieu" and noeud in graphe:
        return graphe.nodes[noeud]["libelle"]
    return f"{TYPES_DE_POINT[noeud[0]]} {noeud[1]}"


def _vue(reseau: Reseau, pmr: bool) -> nx.Graph:
    """Le graphe, sans les escaliers en mode PMR."""
    graphe = reseau.graphe
    return nx.subgraph_view(graphe, filter_edge=lambda a, b: graphe[a][b]["type"] != "escalier") if pmr else graphe


def calculer(reseau: Reseau, depart: tuple[str, str], arrivee: tuple[str, str], pmr: bool) -> dict:
    graphe = reseau.graphe

    def inconnu(point: tuple) -> ErreurApi:
        nom = _nom(graphe, point)
        return ErreurApi(404, "POINT_INCONNU", f"{nom[0].upper()}{nom[1:]} n'existe pas sur ce navire.", {"point": ":".join(point)})

    if depart not in graphe:
        raise inconnu(depart)
    if arrivee[0] == "type":
        # Le plus proche d'un type ; en mode PMR, des toilettes accessibles seulement.
        cibles = {
            n
            for n, d in graphe.nodes(data=True)
            if n[0] == "lieu" and d["type_lieu"] == arrivee[1] and (not pmr or arrivee[1] != "toilettes" or d["accessible"])
        }
        if not cibles:
            raise ErreurApi(
                404,
                "POINT_INCONNU",
                f"Aucun lieu de type « {arrivee[1]} »" + (" accessible" if pmr and arrivee[1] == "toilettes" else "") + " sur ce navire.",
                {"point": ":".join(arrivee)},
            )
    elif arrivee not in graphe:
        raise inconnu(arrivee)
    else:
        cibles = {arrivee}

    try:
        # Graphe non orienté : partir des cibles vers le départ donne la cible la plus proche.
        _, chemin = nx.multi_source_dijkstra(_vue(reseau, pmr), cibles, target=depart, weight="weight")
    except nx.NetworkXNoPath:
        raise ErreurApi(
            404,
            "ITINERAIRE_IMPOSSIBLE",
            "Aucun itinéraire trouvé" + (" sans escalier." if pmr else "."),
            {"depart": ":".join(depart), "arrivee": ":".join(arrivee), "pmr": pmr},
        ) from None
    chemin.reverse()
    return decrire(reseau, chemin, pmr)


def depuis(reseau: Reseau, depart: tuple, arrivees: list[tuple], pmr: bool) -> tuple[dict[tuple, list], dict[tuple, float]]:
    """Plus courts chemins d'un point vers plusieurs autres, en un seul calcul (pour le paquet hors ligne).

    Renvoie les chemins et leur coût ; une arrivée injoignable est absente. Le graphe n'est pas
    orienté : le chemin retourné est aussi le plus court pour revenir.
    """
    predecesseurs, couts = nx.dijkstra_predecessor_and_distance(_vue(reseau, pmr), depart, weight="weight")
    chemins = {}
    for arrivee in arrivees:
        if arrivee == depart or arrivee not in predecesseurs:
            continue
        chemin = [arrivee]
        while chemin[-1] != depart:
            chemin.append(predecesseurs[chemin[-1]][0])
        chemins[arrivee] = chemin[::-1]
    return chemins, {a: couts[a] for a in chemins}


def decrire(reseau: Reseau, chemin: list[tuple], pmr: bool) -> dict:
    """Un chemin du graphe, en étapes à lire et à dessiner."""
    graphe = reseau.graphe
    depart, arrivee = chemin[0], chemin[-1]

    def nom(noeud: tuple) -> str:
        return _nom(graphe, noeud)

    # Découpe en tronçons : marche sur un pont, ou trajet vertical par une même liaison.
    troncons: list[dict] = []
    for a, b in zip(chemin, chemin[1:]):
        arete = graphe[a][b]
        if arete["type"] == "marche":
            pont = graphe.nodes[a]["pont"]
            if troncons and troncons[-1]["type"] == "marche" and troncons[-1]["pont"] == pont:
                troncons[-1]["points"].append(graphe.nodes[b]["pos"])
                troncons[-1]["distance"] += arete["weight"]
                troncons[-1]["fin"] = b
            else:
                troncons.append(
                    {
                        "type": "marche",
                        "pont": pont,
                        "points": [graphe.nodes[a]["pos"], graphe.nodes[b]["pos"]],
                        "distance": arete["weight"],
                        "debut": a,
                        "fin": b,
                    }
                )
        else:
            liaison = arete["liaison"]
            if troncons and troncons[-1].get("liaison") == liaison:
                troncons[-1]["vers"] = graphe.nodes[b]["pont"]
            else:
                troncons.append({"type": arete["type"], "liaison": liaison, "pont": graphe.nodes[a]["pont"], "vers": graphe.nodes[b]["pont"]})
    # Passer de l'escalier à l'ascenseur d'un même noyau ne fait pas une étape. Le premier et le
    # dernier tronçon restent toujours : ils disent où aller depuis le départ, et où arriver.
    troncons = [
        t for n, t in enumerate(troncons) if t["type"] != "marche" or t["distance"] >= 1 or n in (0, len(troncons) - 1)
    ]

    def meme_couleur(garage: tuple, palier: tuple) -> bool:
        """Un garage et l'escalier ou l'ascenseur de sa couleur : on ne sait pas où est garée la voiture
        dans la zone, donc pas de distance, mais la couleur, comme la signalétique du bord."""
        return (
            garage[0] == "garage"
            and palier[0] == "palier"
            and graphe.nodes[garage]["couleur"] == reseau.liaisons[palier[1]].couleur
        )

    etapes = []
    for n, t in enumerate(troncons):
        suivant = troncons[n + 1] if n + 1 < len(troncons) else None
        if t["type"] == "marche":
            distance: int | None = _arrondi(t["distance"])
            but = reseau.liaisons[suivant["liaison"]].nom if suivant else nom(arrivee)
            if meme_couleur(t["debut"], t["fin"]):
                distance = None
                texte = f"Depuis {nom(depart)}, rejoignez {but} : même couleur que votre zone."
            elif meme_couleur(t["fin"], t["debut"]):
                distance = None
                texte = f"Au pont {t['pont']}, rejoignez votre zone, {nom(arrivee)}."
            elif n == 0:
                texte = f"Depuis {nom(depart)}, rejoignez {but} (environ {distance} m)."
            else:
                texte = f"Au pont {t['pont']}, rejoignez {but} (environ {distance} m)."
            etapes.append({"type": "marche", "pont": t["pont"], "texte": texte, "distanceM": distance, "trace": _simplifier(t["points"])})
        else:
            liaison = reseau.liaisons[t["liaison"]]
            sens = "montez" if t["vers"] > t["pont"] else "descendez"
            texte = f"Prenez {liaison.nom} et {sens} au pont {t['vers']}."
            etapes.append({"type": liaison.type, "pont": t["pont"], "versPont": t["vers"], "texte": texte, "liaison": liaison.id})

    marche = sum(t["distance"] for t in troncons if t["type"] == "marche")
    cout_total = nx.path_weight(graphe, chemin, weight="weight")
    a_verifier = sorted(
        {t["liaison"] for t in troncons if t["type"] != "marche"}
        | {":".join(p) for p in (depart, arrivee) if p[0] == "garage" or (p[0] == "lieu" and graphe.nodes[p]["position_a_verifier"])}
    )
    return {
        "depart": ":".join(depart),
        "arrivee": ":".join(arrivee),
        "pmr": pmr,
        "distanceM": _arrondi(marche),
        "dureeMin": max(1, math.ceil(cout_total / VITESSE / 60)),
        "etapes": etapes,
        "source": "deduit",
        "aVerifier": a_verifier,
        "avertissement": AVERTISSEMENT,
    }
