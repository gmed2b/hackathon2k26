"""Accès aux navires pour l'API : cache des modèles et des graphes, fermetures temporaires.

Les graphes sont gardés en mémoire par (navire, version, empreinte, fermetures) : un modèle modifié ou une
fermeture ajoutée change la clé, le graphe est recalculé (moins d'une seconde pour le Mega Serena).

Les **fermetures** (ascenseur en panne, coursive en travaux) sont l'état d'exploitation du jour : elles ne
changent pas le modèle publié, elles retirent des espaces, portes ou liaisons du calcul d'itinéraire. Elles
vivent dans `navires/<CODE>/exploitation.json`, hors git.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

from . import depot
from .graphe import Reseau, construire
from .modele import Navire

_reseaux: dict[tuple, Reseau] = {}


def navire(code: str, version: str | int | None = None) -> Navire | None:
    """Le brouillon (version='brouillon') ou une version publiée (None = la dernière)."""
    code = code.upper()
    if code not in depot.codes():
        return None
    if version == "brouillon":
        return depot.lire_brouillon(code)
    return depot.lire_version(code, int(version) if version is not None else None)


def reseau(n: Navire, fermetures: set[str] | None = None) -> Reseau:
    fermes = frozenset(fermetures or ())
    cle = (n.code, n.manifest.get("version", "brouillon"), n.empreinte(), fermes)
    if cle not in _reseaux:
        if len(_reseaux) > 32:
            _reseaux.clear()
        _reseaux[cle] = construire(n, fermes)
    return _reseaux[cle]


# --- exploitation : fermetures temporaires --------------------------------------------------

def _fichier_exploitation(code: str):
    return depot.dossier_navire(code.upper()) / "exploitation.json"


def fermetures(code: str) -> list[dict[str, Any]]:
    chemin = _fichier_exploitation(code)
    if not chemin.exists():
        return []
    return json.loads(chemin.read_text(encoding="utf-8")).get("fermetures", [])


def ids_fermes(code: str) -> set[str]:
    return {f["id"] for f in fermetures(code)}


def fermer(code: str, identifiant: str, motif: str, auteur: str) -> dict[str, Any]:
    liste = [f for f in fermetures(code) if f["id"] != identifiant]
    entree = {"id": identifiant, "motif": motif, "auteur": auteur,
              "depuis": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    liste.append(entree)
    _fichier_exploitation(code).write_text(json.dumps({"fermetures": liste}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return entree


def rouvrir(code: str, identifiant: str) -> bool:
    avant = fermetures(code)
    apres = [f for f in avant if f["id"] != identifiant]
    _fichier_exploitation(code).write_text(json.dumps({"fermetures": apres}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return len(apres) != len(avant)
