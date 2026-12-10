"""Graphe de circulation compact, au format attendu par le front (front/src/types/navigation.ts).

Le graphe d'itinéraire du back compte environ 24 000 nœuds : une case tous les 50 cm sur les ponts
dessinés. C'est trop pour un téléphone hors ligne. Le paquet n'en garde que les couloirs empruntés :

1. Sur chaque pont dessiné, on relie chaque escalier, ascenseur et lieu, plus une cabine sur huit,
   à toutes les cabines et à tous les autres points, par le plus court chemin. Un couloir déjà
   retenu coûte moins cher (facteur REUTILISATION) : les chemins se regroupent dans les mêmes
   couloirs au lieu de tisser un maillage dans les grands espaces. Mesuré sur 400 paires de points :
   1,4 % de marche en plus en moyenne par rapport au graphe complet, 14 % au pire.
2. Entre deux carrefours, la suite de cases devient le moins de segments droits possible, chacun
   restant dans l'espace libre : jamais à travers une cabine.
3. Les ponts sans plan, les garages, les escaliers et les ascenseurs sont repris tels quels.

Les longueurs sont en unités du plan (environ 10,4 par mètre), comme le prévoit le front. Pour un
escalier ou un ascenseur, c'est un coût équivalent en marche.
"""

from __future__ import annotations

import math

import networkx as nx

from app.itineraires import AVERTISSEMENT, CASE, UNITES_PAR_METRE, Grille, Reseau

REUTILISATION = 0.6  # coût d'un couloir déjà retenu, pour regrouper les chemins
ECHANTILLON = 8  # une cabine sur ECHANTILLON sert aussi de point de départ
PAS_DE_VISEE = 0.5  # pas de vérification d'un segment droit, en unités du plan


def _couloirs(reseau: Reseau) -> nx.Graph:
    """Étape 1 : l'union des plus courts chemins entre les points utiles de chaque pont dessiné."""
    graphe = reseau.graphe
    retenus = nx.Graph()

    def cout(u, v, donnees) -> float:
        return donnees["weight"] * (REUTILISATION if retenus.has_edge(u, v) else 1.0)

    for pont in sorted(reseau.grilles):
        noeuds = [n for n, d in graphe.nodes(data=True) if d["pont"] == pont]
        sous_graphe = graphe.subgraph(noeuds)  # sans les escaliers et ascenseurs, qui mènent à d'autres ponts
        cibles = sorted((n for n in noeuds if n[0] != "case"), key=str)
        cabines = sorted((n for n in cibles if n[0] == "cabine"), key=lambda n: graphe.nodes[n]["pos"][::-1])
        sources = [n for n in cibles if n[0] in ("palier", "lieu")] + cabines[::ECHANTILLON]
        for source in sources:
            predecesseurs, _ = nx.dijkstra_predecessor_and_distance(sous_graphe, source, weight=cout)
            for cible in cibles:
                if cible not in predecesseurs:
                    continue
                noeud = cible
                while noeud != source:
                    precedent = predecesseurs[noeud][0]
                    retenus.add_edge(precedent, noeud)
                    noeud = precedent
    return retenus


def _visible(grille: Grille, a: tuple[float, float], b: tuple[float, float]) -> bool:
    """Le segment [a, b] reste-t-il dans l'espace libre du pont ?"""
    n = max(1, math.ceil(math.dist(a, b) / PAS_DE_VISEE))
    for k in range(n + 1):
        x = a[0] + (b[0] - a[0]) * k / n
        y = a[1] + (b[1] - a[1]) * k / n
        if (int((x - grille.x0) // CASE), int((y - grille.y0) // CASE)) not in grille.libres:
            return False
    return True


def _chaines(couloirs: nx.Graph, carrefours: set) -> list[list]:
    """Les suites de cases entre deux carrefours (ou points utiles)."""
    vues: set[frozenset] = set()
    chaines = []
    for depart in sorted(carrefours, key=str):
        for voisin in sorted(couloirs.neighbors(depart), key=str):
            if frozenset((depart, voisin)) in vues:
                continue
            vues.add(frozenset((depart, voisin)))
            chaine = [depart, voisin]
            while chaine[-1] not in carrefours:
                suivant = next(w for w in couloirs.neighbors(chaine[-1]) if w != chaine[-2])
                vues.add(frozenset((chaine[-1], suivant)))
                chaine.append(suivant)
            chaines.append(chaine)
    return chaines


def _redresser(reseau: Reseau, chaine: list) -> list:
    """Étape 2 : garde le moins de points possible, chaque segment restant dans l'espace libre.

    On ne raccourcit qu'entre deux cases de la grille : le lien d'une cabine, d'un lieu ou d'un
    palier à sa case la plus proche reste tel quel.
    """
    graphe = reseau.graphe
    pos = [graphe.nodes[n]["pos"] for n in chaine]
    grille = reseau.grilles[graphe.nodes[chaine[0]]["pont"]]
    gardes = [0]
    i = 0
    while i < len(chaine) - 1:
        j = i + 1
        while (
            j + 1 < len(chaine)
            and chaine[i][0] == "case"
            and chaine[j + 1][0] == "case"
            and chaine[j + 1] != chaine[i]  # une boucle revient à son point de départ : jamais de segment nul
            and _visible(grille, pos[i], pos[j + 1])
        ):
            j += 1
        gardes.append(j)
        i = j
    return [chaine[k] for k in gardes]


def graphe_de_circulation(reseau: Reseau, code: str) -> dict:
    """Le graphe au format NavigationGraph du front, avec les mêmes identifiants que l'API d'itinéraire."""
    graphe = reseau.graphe
    couloirs = _couloirs(reseau)

    carrefours = {n for n in couloirs if n[0] != "case" or couloirs.degree(n) != 2}
    segments: dict[tuple, float] = {}
    for chaine in _chaines(couloirs, carrefours):
        points = _redresser(reseau, chaine)
        for a, b in zip(points, points[1:]):
            cle = (a, b) if str(a) <= str(b) else (b, a)
            longueur = math.dist(graphe.nodes[a]["pos"], graphe.nodes[b]["pos"])
            segments[cle] = min(longueur, segments.get(cle, math.inf))  # deux couloirs parallèles : le plus court

    # Identifiants lisibles : ceux de l'API pour les points utiles, « couloir:PONT:N » pour les autres.
    cases = sorted(
        {n for cle in segments for n in cle if n[0] == "case"},
        key=lambda n: (graphe.nodes[n]["pont"], graphe.nodes[n]["pos"][1], graphe.nodes[n]["pos"][0]),
    )
    ids = {n: f"couloir:{graphe.nodes[n]['pont']}:{k}" for k, n in enumerate(cases)}

    def ident(noeud: tuple) -> str:
        return ids.get(noeud) or ":".join(str(p) for p in noeud)

    noeuds = []
    for noeud, d in graphe.nodes(data=True):
        if noeud[0] == "case" and noeud not in ids:
            continue
        x, y = d["pos"]
        sortie = {"id": ident(noeud), "deck": d["pont"], "x": round(x, 1), "y": round(y, 1)}
        if noeud[0] == "case":
            sortie["kind"] = "couloir"
        elif noeud[0] == "cabine":
            sortie |= {"kind": "porte-cabine", "ref": noeud[1], "label": f"Cabine {noeud[1]}"}
        elif noeud[0] == "palier":
            liaison = reseau.liaisons[noeud[1]]
            sortie |= {"kind": liaison.type, "ref": liaison.id, "label": liaison.nom}
        elif noeud[0] == "lieu":
            sortie |= {"kind": "service", "ref": noeud[1], "label": d["libelle"]}
        elif noeud[0] == "garage":
            sortie |= {"kind": "garage", "ref": noeud[1], "label": f"Garage {noeud[1]} ({d['couleur']})"}
        noeuds.append(sortie)

    aretes = []
    for (a, b), longueur in segments.items():
        type_ = "porte" if "cabine" in (a[0], b[0]) else "couloir"
        aretes.append({"from": ident(a), "to": ident(b), "kind": type_, "length": round(longueur, 1), "stepFree": True})
    # Étape 3 : tout ce qui ne passe pas par la grille (ponts sans plan, garages, escaliers, ascenseurs).
    for a, b, d in graphe.edges(data=True):
        if a[0] == "case" or b[0] == "case":
            continue
        arete = {
            "from": ident(a),
            "to": ident(b),
            "kind": "couloir" if d["type"] == "marche" else d["type"],
            "length": round(d["weight"] * UNITES_PAR_METRE, 1),
            "stepFree": d["type"] != "escalier",
        }
        if d["type"] == "marche":
            arete["ligneDroite"] = True  # pont sans plan : en ligne droite d'un point connu à l'autre
        aretes.append(arete)
    noeuds.sort(key=lambda n: (n["deck"], n["id"]))
    aretes.sort(key=lambda a: (a["from"], a["to"]))

    return {
        "ship": code,
        "status": "brouillon",
        "source": "deduit",
        "description": (
            "Calculé par l'API du prototype : couloirs entre les cabines des plans SVG (ponts 7, 8 et 11), "
            "escaliers, ascenseurs, lieux et zones de garage placés d'après le plan de l'application et le plan "
            "du chantier. Sur les ponts sans plan, en ligne droite d'un point connu à l'autre (ligneDroite)."
        ),
        "avertissement": AVERTISSEMENT
        + " « stepFree » veut dire sans escalier : l'accessibilité réelle (seuils, portes) n'est pas vérifiée.",
        "unitesParMetre": UNITES_PAR_METRE,
        "pontsSansPlan": sorted({n["deck"] for n in noeuds} - set(reseau.grilles)),
        "nodes": noeuds,
        "edges": aretes,
    }
