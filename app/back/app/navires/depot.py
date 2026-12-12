"""Où vivent les navires sur disque, et le cycle brouillon → version publiée.

- `app/navires/<CODE>/modele/` : le brouillon, que l'atelier modifie ;
- `app/navires/<CODE>/versions/vNNNN.json` : chaque publication, un fichier immuable (modèle + catalogue + note) ;
- la dernière version publiée est celle que lisent l'API passagers, le front et le mobile.

Le dossier des navires se change avec la variable NAVIRES (tests, déploiement).
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .modele import Navire, ecrire_dossier, lire_dossier

RACINE_DEFAUT = Path(__file__).resolve().parents[3] / "navires"


def racine() -> Path:
    return Path(os.environ.get("NAVIRES", RACINE_DEFAUT))


def dossier_navire(code: str) -> Path:
    if not re.fullmatch(r"[A-Z0-9]{2,8}", code):
        raise ValueError(f"Code de navire invalide : {code}")
    return racine() / code


def codes() -> list[str]:
    """Navires connus : tout dossier qui contient un brouillon."""
    if not racine().exists():
        return []
    return sorted(p.name for p in racine().iterdir() if (p / "modele" / "manifest.json").exists())


def lire_brouillon(code: str) -> Navire:
    return lire_dossier(dossier_navire(code) / "modele")


def ecrire_brouillon(navire: Navire) -> None:
    ecrire_dossier(navire, dossier_navire(navire.code) / "modele")


# --- versions publiées -------------------------------------------------------------------------

def _dossier_versions(code: str) -> Path:
    return dossier_navire(code) / "versions"


def versions(code: str) -> list[dict[str, Any]]:
    """Résumé des versions publiées, de la plus ancienne à la plus récente."""
    dossier = _dossier_versions(code)
    if not dossier.exists():
        return []
    resultat = []
    for chemin in sorted(dossier.glob("v*.json")):
        donnees = json.loads(chemin.read_text(encoding="utf-8"))
        resultat.append({k: donnees[k] for k in ("numero", "publieeLe", "note", "auteur", "empreinte", "controles")})
    return resultat


def lire_version(code: str, numero: int | None = None) -> Navire | None:
    """Une version publiée (la dernière si numero est None), ou None s'il n'y en a pas."""
    dossier = _dossier_versions(code)
    fichiers = sorted(dossier.glob("v*.json")) if dossier.exists() else []
    if not fichiers:
        return None
    chemin = fichiers[-1] if numero is None else dossier / f"v{numero:04d}.json"
    if not chemin.exists():
        return None
    donnees = json.loads(chemin.read_text(encoding="utf-8"))
    navire = Navire.depuis_dict(donnees["modele"], donnees.get("catalogue"))
    navire.manifest["version"] = donnees["numero"]
    return navire


def publier(navire: Navire, note: str, auteur: str, controles: dict[str, int]) -> dict[str, Any]:
    """Fige le brouillon en une nouvelle version. Une version publiée n'est jamais modifiée."""
    dossier = _dossier_versions(navire.code)
    dossier.mkdir(parents=True, exist_ok=True)
    # Numéro suivant le plus grand publié (un trou dans la suite n'écrase rien). La création exclusive ("x")
    # fait échouer une seconde publication simultanée au lieu d'écraser la première.
    numeros = [int(f.stem[1:]) for f in dossier.glob("v*.json") if f.stem[1:].isdigit()]
    numero = max(numeros, default=0) + 1
    entree = {
        "numero": numero,
        "publieeLe": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "note": note,
        "auteur": auteur,
        "empreinte": navire.empreinte(),
        "controles": controles,
        "modele": navire.en_dict(),
        "catalogue": navire.catalogue,
    }
    with open(dossier / f"v{numero:04d}.json", "x", encoding="utf-8") as f:
        f.write(json.dumps(entree, ensure_ascii=False) + "\n")
    return {k: entree[k] for k in ("numero", "publieeLe", "note", "auteur", "empreinte", "controles")}


__all__ = ["racine", "dossier_navire", "codes", "lire_brouillon", "ecrire_brouillon", "versions", "lire_version",
           "publier", "ecrire_dossier"]
