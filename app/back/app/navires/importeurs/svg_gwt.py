"""Lecture des plans SVG fournis par le mentor.

Dans ces fichiers, une cabine est un groupe `<g data-name="7101">` qui contient sa forme
(`<rect>` ou `<path>`) et son numéro (`<text>`). Sa position réelle s'obtient en composant
les `transform` de tous ses groupes parents, comme le ferait un navigateur.

Les éléments en commentaire (`<!-- -->`) sont ignorés par le lecteur XML lui-même : la
cabine « 6328 » du pont 8 et les escaliers non vérifiés ne sont donc jamais importés.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

from svgelements import Matrix, Path as CheminSvg, Rect

ESPACE_SVG = "{http://www.w3.org/2000/svg}"
MOTIF_FICHIER = re.compile(r"^(?P<navire>[A-Z]+)-DECK-(?P<pont>\d+)$", re.IGNORECASE)
MOTIF_NUMERO = re.compile(r"^\d{3,5}$")

# Groupes de section du plan, ceux du découpage « Avant / Centre / Arrière » du site d'enregistrement.
SECTIONS = {"AV": "avant", "AR": "arriere"}


@dataclass(frozen=True)
class CabineSvg:
    """Une cabine telle que dessinée dans le plan, en unités du plan."""

    numero: str
    pont: int
    x: float
    y: float
    largeur: float
    hauteur: float
    forme: str  # "rectangle", ou "encoche" pour les cabines dessinées le long de la coque
    section_plan: str | None  # "avant", "centre" ou "arriere"

    @property
    def centre(self) -> tuple[float, float]:
        return (self.x + self.largeur / 2, self.y + self.hauteur / 2)


@dataclass
class PlanPont:
    """Un pont lu dans son fichier SVG."""

    fichier: str
    navire: str
    pont: int
    largeur: float
    hauteur: float
    cabines: list[CabineSvg] = field(default_factory=list)


def _nom_local(element: ET.Element) -> str:
    return element.tag.removeprefix(ESPACE_SVG)


def _section(identifiant: str | None) -> str | None:
    if not identifiant:
        return None
    if identifiant in SECTIONS:
        return SECTIONS[identifiant]
    if re.fullmatch(r"CE\d*", identifiant):
        return "centre"
    return None


def _boite(forme: ET.Element, matrice: Matrix) -> tuple[float, float, float, float]:
    """Boîte englobante (xmin, ymin, xmax, ymax) d'une forme, transformations appliquées."""
    propre = Matrix(forme.get("transform", ""))
    if _nom_local(forme) == "rect":
        dessin = Rect(
            float(forme.get("x", 0)),
            float(forme.get("y", 0)),
            float(forme.get("width")),
            float(forme.get("height")),
        )
    else:
        dessin = CheminSvg(forme.get("d"))
    # svgelements applique « a * b » comme a puis b : la forme, puis ses parents.
    return (dessin * (propre * matrice)).bbox()


def lire_plan(chemin: Path) -> PlanPont:
    """Lit un fichier « MSE-DECK-7.svg » et renvoie ses cabines en coordonnées du plan."""
    correspondance = MOTIF_FICHIER.match(chemin.stem)
    if not correspondance:
        raise ValueError(f"Nom de plan inattendu : {chemin.name} (attendu : NAVIRE-DECK-N.svg)")

    racine = ET.parse(chemin).getroot()
    navire = racine.get("navire") or correspondance["navire"]
    _, _, largeur, hauteur = (float(v) for v in racine.get("viewBox").split())
    plan = PlanPont(
        fichier=chemin.name,
        navire=navire.upper(),
        pont=int(correspondance["pont"]),
        largeur=largeur,
        hauteur=hauteur,
    )

    def parcourir(element: ET.Element, matrice: Matrix, section: str | None) -> None:
        for enfant in element:
            nom = _nom_local(enfant)
            if nom == "defs":
                continue
            if nom != "g":
                continue
            matrice_enfant = Matrix(enfant.get("transform", "")) * matrice
            section_enfant = _section(enfant.get("id")) or section
            numero = enfant.get("data-name", "")
            if MOTIF_NUMERO.match(numero):
                forme = next((f for f in enfant if _nom_local(f) in ("rect", "path")), None)
                if forme is None:
                    continue
                xmin, ymin, xmax, ymax = _boite(forme, matrice_enfant)
                plan.cabines.append(
                    CabineSvg(
                        numero=numero,
                        pont=plan.pont,
                        x=round(xmin, 2),
                        y=round(ymin, 2),
                        largeur=round(xmax - xmin, 2),
                        hauteur=round(ymax - ymin, 2),
                        forme="rectangle" if _nom_local(forme) == "rect" else "encoche",
                        section_plan=section_enfant,
                    )
                )
            else:
                parcourir(enfant, matrice_enfant, section_enfant)

    parcourir(racine, Matrix(), None)
    return plan


def verifier_plan(plan: PlanPont) -> list[str]:
    """Contrôles de cohérence d'un plan importé. Renvoie la liste des anomalies, vide si tout va bien."""
    anomalies: list[str] = []

    vus: set[str] = set()
    for cabine in plan.cabines:
        if cabine.numero in vus:
            anomalies.append(f"pont {plan.pont} : cabine {cabine.numero} en double")
        vus.add(cabine.numero)
        if not (
            0 <= cabine.x
            and 0 <= cabine.y
            and cabine.x + cabine.largeur <= plan.largeur
            and cabine.y + cabine.hauteur <= plan.hauteur
        ):
            anomalies.append(f"pont {plan.pont} : cabine {cabine.numero} hors du cadre du plan")

    # Deux cabines ne se chevauchent jamais (tolérance : 1 unité² pour les bords communs).
    cabines = sorted(plan.cabines, key=lambda c: c.y)
    for i, a in enumerate(cabines):
        for b in cabines[i + 1 :]:
            if b.y >= a.y + a.hauteur:
                break
            recouvrement_x = min(a.x + a.largeur, b.x + b.largeur) - max(a.x, b.x)
            recouvrement_y = min(a.y + a.hauteur, b.y + b.hauteur) - max(a.y, b.y)
            if recouvrement_x > 0 and recouvrement_y > 0 and recouvrement_x * recouvrement_y > 1:
                anomalies.append(f"pont {plan.pont} : cabines {a.numero} et {b.numero} se chevauchent")

    return anomalies
