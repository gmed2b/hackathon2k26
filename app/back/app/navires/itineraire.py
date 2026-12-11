"""Itinéraire d'un point à un autre, avec des consignes lisibles.

Le départ et l'arrivée s'écrivent de plusieurs façons, pour coller aux usages :

- un identifiant du modèle : `MSE:unit:cabine-7457`, `MSE:occupant:dolce-vita`, `MSE:section:garage-5C-5D` ;
- un numéro de cabine : `7457` ou `cabine:7457` ;
- un repère scanné : son code affiché (`7A`) ou le contenu du QR (`cfnav://MSE/repere/7A`) ;
- une position touchée sur le plan : `pos:<id du pont>:<x>:<y>` (« je suis ici »).

En PMR, seules les arêtes sans marche sont permises (ascenseurs, pas d'escalier). Sinon l'ascenseur coûte une
attente forfaitaire, pour ne pas le proposer pour un seul pont quand l'escalier est à côté.
"""

from __future__ import annotations

import math
import re
from typing import Any

import networkx as nx

from .graphe import ATTENTE_ASCENSEUR_M, Reseau
from .modele import Navire, texte

VITESSE_M_S = 1.2       # marche à pied, estimation
VITESSE_PMR_M_S = 0.8   # fauteuil ou marche lente, estimation
VIRAGE_DEG = 35         # en dessous, on considère qu'on continue tout droit


class Introuvable(ValueError):
    """Le point demandé n'existe pas dans le modèle."""


def _niveaux(navire: Navire) -> dict[str, dict]:
    return {p["id"]: p for p in navire.collections["level"]}


def nom_pont(navire: Navire, level_id: str) -> str:
    p = _niveaux(navire).get(level_id)
    if not p:
        return level_id
    return texte(p["properties"].get("name")) or texte(p["properties"].get("short_name")) or level_id


def resoudre(navire: Navire, reseau: Reseau, ref: str) -> tuple[str, list[float] | None]:
    """Nœud du graphe pour une référence. Renvoie aussi le point exact si c'est une position touchée."""
    ref = ref.strip()
    g = reseau.graphe
    if ref in reseau.noeud_de:
        return reseau.noeud_de[ref], None
    m = re.fullmatch(r"pos:(.+):(-?[\d.]+):(-?[\d.]+)", ref)
    if m:
        pont, x, y = m.group(1), float(m.group(2)), float(m.group(3))
        candidats = [n for n, d in g.nodes(data=True) if d["pont"] == pont and d.get("passage", True)]
        if not candidats:
            raise Introuvable(f"aucun passage connu sur {pont}")
        proche = min(candidats, key=lambda n: math.dist((x, y), (g.nodes[n]["x"], g.nodes[n]["y"])))
        return proche, [x, y]
    numero = ref.removeprefix("cabine:")
    cabine = navire.cabines().get(numero)
    if cabine and cabine["id"] in reseau.noeud_de:
        return reseau.noeud_de[cabine["id"]], None
    code = ref.rsplit("/", 1)[-1]
    for r in navire.collections["repere"]:
        p = r["properties"]
        if code in (p.get("code"), r["id"].rsplit(":", 1)[-1]) or ref == p.get("contenu"):
            if r["id"] in reseau.noeud_de:
                return reseau.noeud_de[r["id"]], None
    raise Introuvable(f"point inconnu : {ref}")


def _cap(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))


def _virage(cap1: float, cap2: float) -> float:
    """Angle signé de cap1 vers cap2, en degrés : positif = à gauche (repère direct, y vers la gauche du sens x)."""
    return (cap2 - cap1 + 180) % 360 - 180


def _sens(navire: Navire, cap: float) -> str | None:
    """Sens de marche en mots du bord (navire) ou en points cardinaux (bâtiment, x vers l'est)."""
    c = cap % 360
    if navire.manifest["type"] == "navire":
        mots = ["vers l'avant", "vers bâbord", "vers l'arrière", "vers tribord"]
    else:
        mots = ["vers l'est", "vers le nord", "vers l'ouest", "vers le sud"]
    return mots[int(((c + 45) % 360) // 90)]


def _cote(virage: float) -> str:
    if abs(virage) < 30:
        return "devant vous"
    return "à votre gauche" if virage > 0 else "à votre droite"


def _nettoyer(points: list[list[float]]) -> list[list[float]]:
    sortie: list[list[float]] = []
    for p in points:
        if not sortie or math.dist(sortie[-1], p) > 0.05:
            sortie.append(p)
    return sortie


def _consigne_marche(navire: Navire, trace: list[list[float]], vers: str | None) -> tuple[str, list[dict]]:
    """Découpe une marche en manœuvres : « 12 m, tournez à gauche, 8 m… »."""
    manoeuvres = []
    depuis = 0.0
    for i in range(1, len(trace) - 1):
        depuis += math.dist(trace[i - 1], trace[i])
        v = _virage(_cap(trace[i - 1], trace[i]), _cap(trace[i], trace[i + 1]))
        suite = math.dist(trace[i], trace[i + 1])
        if abs(v) >= VIRAGE_DEG and depuis >= 2.0 and suite >= 1.5:
            manoeuvres.append({"apres_m": round(depuis), "virage": "gauche" if v > 0 else "droite", "point": trace[i]})
            depuis = 0.0
    depuis += math.dist(trace[-2], trace[-1]) if len(trace) >= 2 else 0
    morceaux = []
    if trace and len(trace) >= 2:
        sens = _sens(navire, _cap(trace[0], trace[1]))
        morceaux.append(f"Partez {sens}")
    for m in manoeuvres:
        morceaux.append(f"après {m['apres_m']} m, tournez à {m['virage']}")
    fin = f"continuez {max(round(depuis), 1)} m" + (f" jusqu'à {vers}" if vers else "")
    morceaux.append(fin)
    phrase = ", ".join(morceaux)
    return phrase[0].upper() + phrase[1:] + ".", manoeuvres


def calculer(navire: Navire, reseau: Reseau, de: str, a: str, pmr: bool = False) -> dict[str, Any]:
    g = reseau.graphe
    src, pos_depart = resoudre(navire, reseau, de)
    dst, _ = resoudre(navire, reseau, a)
    extremites = {src, dst}

    def poids(u: str, v: str, d: dict) -> float | None:
        if pmr and not d["sans_marche"]:
            return None
        for n in (u, v):
            if n not in extremites and not g.nodes[n].get("passage", True):
                return None
        cout = d["longueur"]
        if d["mode"] == "ascenseur" and not pmr:
            cout += ATTENTE_ASCENSEUR_M
        return cout

    try:
        chemin = nx.shortest_path(g, src, dst, weight=poids)
    except nx.NetworkXNoPath:
        return {"trouve": False, "pmr": pmr, "raison": "Aucun chemin" + (" sans marche" if pmr else "") + " entre ces deux points."}

    # Tronçons : on regroupe les arêtes de marche d'un même pont, on isole chaque escalier ou ascenseur.
    troncons: list[dict] = []
    for u, v in zip(chemin, chemin[1:]):
        d = g.edges[u, v]
        if d["mode"] == "marche":
            trace = d["trace"] if d["trace"] and math.dist(d["trace"][0], (g.nodes[u]["x"], g.nodes[u]["y"])) < 0.01 else list(reversed(d["trace"]))
            if troncons and troncons[-1]["mode"] == "marche":
                troncons[-1]["trace"] += trace[1:]
                troncons[-1]["longueur"] += d["longueur"]
                troncons[-1]["fin"] = v
            else:
                troncons.append({"mode": "marche", "pont": g.nodes[u]["pont"], "trace": list(trace), "longueur": d["longueur"], "debut": u, "fin": v})
        else:
            if troncons and troncons[-1]["mode"] == d["mode"] and troncons[-1]["liaison"] == d.get("liaison"):
                troncons[-1]["longueur"] += d["longueur"]
                troncons[-1]["fin"] = v
                troncons[-1]["denivele"] += d.get("denivele", 0)
            else:
                troncons.append({"mode": d["mode"], "liaison": d.get("liaison"), "longueur": d["longueur"], "debut": u, "fin": v,
                                 "denivele": d.get("denivele", 0)})

    if pos_depart is not None and troncons and troncons[0]["mode"] == "marche":
        troncons[0]["trace"].insert(0, pos_depart)
        troncons[0]["longueur"] += math.dist(pos_depart, troncons[0]["trace"][1])

    niveaux = _niveaux(navire)
    liaisons = {r["id"]: r for r in navire.collections["relationship"]}
    occupants = {o["properties"]["anchor_id"]: texte(o["properties"]["name"]) for o in navire.collections["occupant"]}

    def nom_noeud(n: str) -> str | None:
        d = g.nodes[n]
        ref = d.get("ref")
        if d["type"] == "cabine" and ref:
            return f"cabine {navire.get(ref)['properties']['cf']['numero']}"
        if d["type"] == "ancre" and ref in occupants:
            return occupants[ref]
        if d["type"] == "repere" and ref:
            r = navire.get(ref)
            unite = navire.get(r["properties"]["unit_id"])
            lieu = texte(unite["properties"].get("name")) if unite else None
            return f"repère {r['properties'].get('code')}" + (f" ({lieu})" if lieu else "")
        return d.get("nom")

    etapes: list[dict] = []
    nom_depart = "votre position" if pos_depart else (nom_noeud(src) or "le départ")
    etapes.append({"type": "depart", "pont": g.nodes[src]["pont"], "texte": f"Départ : {nom_depart}, {nom_pont(navire, g.nodes[src]['pont'])}.",
                   "point": pos_depart or [g.nodes[src]["x"], g.nodes[src]["y"]]})
    for i, t in enumerate(troncons):
        if t["mode"] == "marche":
            t["trace"] = _nettoyer(t["trace"])
            suivant = troncons[i + 1] if i + 1 < len(troncons) else None
            if suivant is None:
                vers = nom_noeud(dst)
                vers = f"la {vers}" if vers and g.nodes[dst]["type"] == "cabine" else vers
            else:
                r = liaisons.get(suivant["liaison"])
                vers = _article(_nom_liaison(r, suivant["mode"])) if r else None
            phrase, manoeuvres = _consigne_marche(navire, t["trace"], vers)
            etapes.append({"type": "marche", "pont": t["pont"], "texte": phrase, "distance_m": round(t["longueur"], 1),
                           "trace": t["trace"], "manoeuvres": manoeuvres})
        else:
            r = liaisons.get(t["liaison"])
            pont_fin = g.nodes[t["fin"]]["pont"]
            monte = niveaux[pont_fin]["properties"]["ordinal"] > niveaux[g.nodes[t["debut"]]["pont"]]["properties"]["ordinal"]
            verbe = "montez" if monte else "descendez"
            nom = _nom_liaison(r, t["mode"])
            etapes.append({"type": t["mode"], "pont": g.nodes[t["debut"]]["pont"], "vers_pont": pont_fin,
                           "texte": f"Prenez {_article(nom)} et {verbe} jusqu'au {nom_pont(navire, pont_fin)}." if navire.manifest["type"] == "navire"
                           else f"Prenez {_article(nom)} et {verbe} jusqu'à : {nom_pont(navire, pont_fin)}.",
                           "liaison": t["liaison"], "couleur": r and r["properties"]["cf"].get("couleur"),
                           "pictogramme": r and r["properties"]["cf"].get("pictogramme"), "distance_m": round(t["longueur"], 1)})

    # Arrivée : de quel côté se trouve la destination, vu depuis le dernier pas.
    derniere = next((e for e in reversed(etapes) if e["type"] == "marche"), None)
    cote = None
    if derniere and len(derniere["trace"]) >= 3:
        tr = derniere["trace"]
        cote = _cote(_virage(_cap(tr[-3], tr[-2]), _cap(tr[-2], tr[-1])))
    nom_arrivee = nom_noeud(dst) or "votre destination"
    etapes.append({"type": "arrivee", "pont": g.nodes[dst]["pont"],
                   "texte": f"Vous êtes arrivé : {nom_arrivee}" + (f", {cote}." if cote else "."),
                   "point": [g.nodes[dst]["x"], g.nodes[dst]["y"]]})

    longueur = sum(t["longueur"] for t in troncons)
    marche = sum(t["longueur"] for t in troncons if t["mode"] == "marche")
    duree = longueur / (VITESSE_PMR_M_S if pmr else VITESSE_M_S) + sum(30 for t in troncons if t["mode"] == "ascenseur")
    return {
        "trouve": True, "pmr": pmr,
        "depart": {"noeud": src, "ref": g.nodes[src].get("ref"), "nom": nom_depart, "pont": g.nodes[src]["pont"]},
        "arrivee": {"noeud": dst, "ref": g.nodes[dst].get("ref"), "nom": nom_arrivee, "pont": g.nodes[dst]["pont"]},
        "longueur_m": round(longueur, 1), "marche_m": round(marche, 1),
        "duree_s": round(duree), "duree_estimee": True,
        "ponts": list(dict.fromkeys(e["pont"] for e in etapes)),
        "etapes": etapes,
    }


def _nom_liaison(r: dict | None, mode: str) -> str:
    if r is None:
        return "l'escalier" if mode == "escalier" else "l'ascenseur"
    p = r["properties"]
    nom = texte(p.get("name")) or ("Escalier" if mode == "escalier" else "Ascenseur")
    couleur, picto = p["cf"].get("couleur"), p["cf"].get("pictogramme")
    if couleur and couleur.lower() not in nom.lower():
        nom += f" {couleur}"
    if picto and picto.lower() not in nom.lower():
        nom += f" ({picto})"
    return nom


def _article(nom: str) -> str:
    n = nom[0].lower() + nom[1:]
    return ("l'" if n[0] in "aeéiouh" else "le ") + n
