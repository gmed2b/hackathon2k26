"""Registre des domaines de données : d'où vient chaque domaine, réel ou fictif.

C'est le seul endroit du back qui choisit entre données réelles et fictives (voir
DONNEES-FICTIVES.md, section 6). Le reste du code lit la base, où chaque élément porte
son étiquette : `source`, `aVerifier`, `champsFictifs`.

Règles de fusion, champ par champ, pour un même élément (même identifiant) :
1. un champ réel l'emporte toujours ;
2. un champ que le réel déclare `inconnu` (ou n'a pas du tout) est pris dans le fictif,
   si le fictif est allumé pour ce domaine : il est alors listé dans `champsFictifs` ;
3. à défaut, une hypothèse tirée des données réelles (`hypotheses`) le remplit : il est
   alors listé dans `aVerifier` ;
4. sinon, le champ reste vide.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from app.config import DOSSIER_DATA

# Champs qui décrivent l'origine d'un élément : jamais repris du fictif.
CHAMPS_META = {"source", "sources", "aVerifier", "inconnu", "champsFictifs", "hypotheses", "remarque"}


@dataclass(frozen=True)
class Domaine:
    nom: str
    description: str
    reel: str | None  # chemin dans data/ (motif glob accepté), None si aucune source réelle
    fictif: str | None  # chemin dans data/, None si le domaine n'a pas de version fictive
    cle: str = "id"  # champ qui identifie un élément, pour la fusion


DOMAINES: dict[str, Domaine] = {
    d.nom: d
    for d in [
        Domaine("navire", "Identité et chiffres du navire", "reel/navire.json", None),
        Domaine("ponts", "Les ponts et leur usage", "reel/ponts.json", "fictif/ponts.json", cle="numero"),
        Domaine(
            "cabines",
            "Cabines : position (plans SVG) et attributs (type, capacité, PMR, animaux, serrure)",
            "plans/*-DECK-*.svg",
            "fictif/cabines-attributs.json",
            cle="numero",
        ),
        Domaine("lieux", "Lieux à bord et fiches identité", "reel/lieux.json", "fictif/lieux.json"),
        Domaine("garages", "Zones de garage", "reel/garages.json", "fictif/garages.json"),
        Domaine("liaisons", "Escaliers, ascenseurs et parcours", "reel/liaisons.json", "fictif/liaisons.json"),
        Domaine("qr-codes", "Points repérés à bord, probablement les QR codes", "reel/qr-codes.json", "fictif/qr-codes.json"),
        Domaine("traversees", "Traversées : vrais départs, navire affecté", "reel/traversees.json", "fictif/traversees.json"),
        Domaine("reservations", "Réservations à enregistrer (API simulée)", None, "fictif/reservations.json"),
        Domaine("occupation", "Cabines déjà prises par d'autres passagers", None, "fictif/occupation.json", cle="traversee"),
        Domaine("affluence", "Fréquentation des zones", None, "fictif/affluence.json"),
    ]
}


def domaines_fictifs_actifs(valeur: str | None = None) -> set[str]:
    """Lit l'interrupteur DONNEES_FICTIVES : « toutes » (par défaut), « aucune » ou une liste."""
    if valeur is None:
        valeur = os.environ.get("DONNEES_FICTIVES", "toutes")
    valeur = valeur.strip().lower()
    if valeur in ("", "toutes"):
        return set(DOMAINES)
    if valeur == "aucune":
        return set()
    noms = {nom.strip() for nom in valeur.split(",") if nom.strip()}
    inconnus = noms - DOMAINES.keys()
    if inconnus:
        raise ValueError(
            f"DONNEES_FICTIVES : domaine(s) inconnu(s) {', '.join(sorted(inconnus))}. "
            f"Domaines possibles : {', '.join(DOMAINES)}."
        )
    return noms


def fichiers_reels(domaine: Domaine, dossier: Path = DOSSIER_DATA) -> list[Path]:
    return sorted(dossier.glob(domaine.reel)) if domaine.reel else []


def fichier_fictif(domaine: Domaine, dossier: Path = DOSSIER_DATA) -> Path | None:
    if not domaine.fictif:
        return None
    chemin = dossier / domaine.fictif
    return chemin if chemin.exists() else None


def lire_donnees(chemin: Path) -> Any:
    """Lit la clé « donnees » d'un fichier JSON de data/reel ou data/fictif."""
    return json.loads(chemin.read_text(encoding="utf-8"))["donnees"]


def fusionner(reel: dict | None, fictif: dict | None) -> dict | None:
    """Fusionne un élément réel et son homologue fictif, champ par champ."""
    if reel is None and fictif is None:
        return None
    if reel is None:
        resultat = {k: v for k, v in fictif.items() if k not in CHAMPS_META}
        resultat.update(source="fictif", sources=[], aVerifier=[], champsFictifs=[], inconnu=[])
        return resultat

    resultat = {k: v for k, v in reel.items() if k not in ("inconnu", "hypotheses")}
    a_verifier = list(reel.get("aVerifier", []))
    champs_fictifs: list[str] = []
    a_completer = list(reel.get("inconnu", []))
    if fictif:
        a_completer += [k for k in fictif if k not in reel and k not in CHAMPS_META and k not in a_completer]

    restants = []
    for champ in a_completer:
        if fictif and fictif.get(champ) is not None:
            resultat[champ] = fictif[champ]
            champs_fictifs.append(champ)
        elif reel.get("hypotheses", {}).get(champ) is not None:
            resultat[champ] = reel["hypotheses"][champ]
            if champ not in a_verifier:
                a_verifier.append(champ)
        else:
            resultat.setdefault(champ, None)
            restants.append(champ)

    resultat.setdefault("source", "reel")
    resultat.setdefault("sources", [])
    resultat.update(aVerifier=a_verifier, champsFictifs=champs_fictifs, inconnu=restants)
    return resultat


def fusionner_listes(
    reels: list[dict], fictifs: list[dict], cle: str, garder_fictifs_seuls: bool = True
) -> list[dict]:
    """Fusionne deux listes d'éléments par leur identifiant.

    Un élément fictif sans homologue réel est gardé tel quel (étiqueté « fictif »), sauf si
    `garder_fictifs_seuls` est faux : par exemple, une cabine n'existe que si elle est sur un plan.
    """
    index_fictifs = {str(f[cle]): f for f in fictifs}
    resultat = [fusionner(r, index_fictifs.pop(str(r[cle]), None)) for r in reels]
    if garder_fictifs_seuls:
        resultat += [fusionner(None, f) for f in index_fictifs.values()]
    return resultat


def charger_domaine(nom: str, actifs: set[str], dossier: Path = DOSSIER_DATA) -> list[dict]:
    """Charge un domaine JSON (réel et/ou fictif) et le fusionne. Ne sert pas aux cabines, lues dans les SVG."""
    domaine = DOMAINES[nom]
    reels: list[dict] = []
    for chemin in fichiers_reels(domaine, dossier):
        reels += lire_donnees(chemin)
    fictifs: list[dict] = []
    chemin_fictif = fichier_fictif(domaine, dossier)
    if nom in actifs and chemin_fictif:
        fictifs = lire_donnees(chemin_fictif)
    return fusionner_listes(reels, fictifs, domaine.cle)


def etat_des_sources(actifs: set[str], dossier: Path = DOSSIER_DATA) -> list[dict]:
    """Pour chaque domaine : ses fichiers, si le fictif est allumé, et le statut qui en résulte."""
    etats = []
    for domaine in DOMAINES.values():
        reels = fichiers_reels(domaine, dossier)
        fictif = fichier_fictif(domaine, dossier)
        fictif_utilise = fictif is not None and domaine.nom in actifs
        if reels and fictif_utilise:
            statut = "reel+fictif"
        elif reels:
            statut = "reel"
        elif fictif_utilise:
            statut = "fictif"
        else:
            statut = "vide"
        etats.append(
            {
                "domaine": domaine.nom,
                "description": domaine.description,
                "fichiersReels": [str(p.relative_to(dossier)).replace("\\", "/") for p in reels],
                "fichierFictif": domaine.fictif if fictif else None,
                "fictifActif": domaine.nom in actifs,
                "statut": statut,
            }
        )
    return etats
