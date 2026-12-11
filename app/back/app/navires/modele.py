"""Le modèle d'un navire au format cf-navire/1 : lecture, écriture, index.

Un navire est un dossier `app/navires/<CODE>/` :

    modele/            le brouillon, édité par l'atelier (un fichier GeoJSON par type IMDF)
      manifest.json
      venue.geojson level.geojson unit.geojson opening.geojson relationship.geojson
      amenity.geojson anchor.geojson occupant.geojson section.geojson repere.geojson
    catalogue.json     attributs commerciaux des cabines (catégorie, capacité, PMR…), hors plan
    versions/          les versions publiées, immuables : v0001.json, v0002.json…
    sources/           documents d'origine (plan général, SVG GWT), jamais modifiés

Le format est décrit dans app/navires/README.md et validé par
app/navires/schema/cf-navire-1.schema.json.
"""

from __future__ import annotations

import copy
import hashlib
import json
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterator

COLLECTIONS = ["venue", "level", "unit", "opening", "relationship", "amenity", "anchor", "occupant", "section", "repere"]
FORMAT = "cf-navire/1"

# Catégorie IMDF par défaut pour chaque type d'espace du métier.
CATEGORIE_IMDF = {
    "cabine": "room", "coursive": "walkway", "hall": "lobby", "palier": "lobby", "escalier": "stairs",
    "ascenseur": "elevator", "restaurant": "foodservice", "bar": "foodservice", "self": "foodservice",
    "salon": "lounge", "boutique": "room", "chenil": "room", "espace-enfants": "recreation",
    "reception": "lobby", "sanitaires": "restroom", "garage": "parking", "pont-exterieur": "terrace",
    "salle": "classroom", "amphi": "auditorium", "local": "storage", "zone-equipage": "nonpublic",
    "vide": "opentobelow", "autre": "unspecified",
}

# Espaces que l'on peut traverser pour aller ailleurs. Les autres ne servent que de destination.
TRAVERSABLES = {"coursive", "hall", "palier", "escalier", "ascenseur", "restaurant", "bar", "self", "salon",
                "reception", "garage", "pont-exterieur", "amphi"}


def uuid_stable(identifiant: str) -> str:
    """UUID au format v4, dérivé de l'identifiant lisible : il ne change jamais (règle IMDF)."""
    octets = bytearray(hashlib.sha256(identifiant.encode()).digest()[:16])
    octets[6] = (octets[6] & 0x0F) | 0x40
    octets[8] = (octets[8] & 0x3F) | 0x80
    return str(uuid.UUID(bytes=bytes(octets)))


def ident(code: str, type_: str, cle: str) -> str:
    """Identifiant lisible et stable : CODE:type:clé."""
    return f"{code}:{type_}:{cle}"


def libelle(fr: str | None, **autres: str) -> dict[str, str] | None:
    if not fr:
        return None
    return {"fr": fr, **{k: v for k, v in autres.items() if v}}


def texte(labels: dict[str, str] | None, langue: str = "fr") -> str | None:
    if not labels:
        return None
    return labels.get(langue) or next(iter(labels.values()))


@dataclass
class Navire:
    """Un navire en mémoire : manifest + une liste de features par type IMDF."""

    manifest: dict[str, Any]
    collections: dict[str, list[dict[str, Any]]] = field(default_factory=lambda: {c: [] for c in COLLECTIONS})
    catalogue: dict[str, Any] = field(default_factory=dict)

    # --- identité ---------------------------------------------------------------------------
    @property
    def code(self) -> str:
        return self.manifest["code"]

    @property
    def nom(self) -> str:
        return self.manifest["nom"]

    # --- accès ------------------------------------------------------------------------------
    def __iter__(self) -> Iterator[dict[str, Any]]:
        for c in COLLECTIONS:
            yield from self.collections[c]

    def index(self) -> dict[str, dict[str, Any]]:
        return {f["id"]: f for f in self}

    def get(self, identifiant: str) -> dict[str, Any] | None:
        return self.index().get(identifiant)

    def ponts(self) -> list[dict[str, Any]]:
        return sorted(self.collections["level"], key=lambda f: f["properties"]["ordinal"])

    def espaces(self, level_id: str | None = None, type_: str | None = None) -> list[dict[str, Any]]:
        return [u for u in self.collections["unit"]
                if (level_id is None or u["properties"]["level_id"] == level_id)
                and (type_ is None or u["properties"]["cf"]["type"] == type_)]

    def cabines(self) -> dict[str, dict[str, Any]]:
        """Cabines par numéro."""
        return {u["properties"]["cf"]["numero"]: u for u in self.espaces(type_="cabine") if u["properties"]["cf"].get("numero")}

    def pont_de(self, feature: dict[str, Any]) -> dict[str, Any] | None:
        level_id = feature["properties"].get("level_id")
        if feature["feature_type"] == "amenity":
            unite = self.get(feature["properties"]["unit_ids"][0])
            level_id = unite and unite["properties"]["level_id"]
        if feature["feature_type"] == "anchor":
            unite = self.get(feature["properties"]["unit_id"])
            level_id = unite and unite["properties"]["level_id"]
        return self.get(level_id) if level_id else None

    # --- édition ----------------------------------------------------------------------------
    def poser(self, feature: dict[str, Any]) -> None:
        """Ajoute ou remplace une feature (par son id)."""
        liste = self.collections[feature["feature_type"]]
        feature["properties"].setdefault("uuid", uuid_stable(feature["id"]))
        for i, f in enumerate(liste):
            if f["id"] == feature["id"]:
                liste[i] = feature
                return
        liste.append(feature)

    def retirer(self, identifiant: str) -> bool:
        for c in COLLECTIONS:
            avant = len(self.collections[c])
            self.collections[c] = [f for f in self.collections[c] if f["id"] != identifiant]
            if len(self.collections[c]) != avant:
                return True
        return False

    def copie(self) -> "Navire":
        return Navire(copy.deepcopy(self.manifest), copy.deepcopy(self.collections), copy.deepcopy(self.catalogue))

    # --- sérialisation ----------------------------------------------------------------------
    def en_dict(self) -> dict[str, Any]:
        """Le navire complet en un seul objet (forme validée par le JSON Schema)."""
        return {"manifest": self.manifest,
                **{c: {"type": "FeatureCollection", "features": self.collections[c]} for c in COLLECTIONS}}

    @classmethod
    def depuis_dict(cls, donnees: dict[str, Any], catalogue: dict[str, Any] | None = None) -> "Navire":
        return cls(donnees["manifest"], {c: list(donnees.get(c, {}).get("features", [])) for c in COLLECTIONS}, catalogue or {})

    def empreinte(self) -> str:
        brut = json.dumps({"modele": self.en_dict(), "catalogue": self.catalogue}, sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(brut.encode()).hexdigest()[:16]


# --- fichiers ----------------------------------------------------------------------------------

def _ecrire_json(chemin: Path, donnees: Any) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    texte_json = json.dumps(donnees, ensure_ascii=False, indent=1)
    chemin.write_text(texte_json + "\n", encoding="utf-8")


def lire_dossier(dossier: Path) -> Navire:
    """Lit le brouillon d'un navire (dossier modele/ + catalogue.json à côté)."""
    manifest = json.loads((dossier / "manifest.json").read_text(encoding="utf-8"))
    collections = {}
    for c in COLLECTIONS:
        chemin = dossier / f"{c}.geojson"
        collections[c] = json.loads(chemin.read_text(encoding="utf-8"))["features"] if chemin.exists() else []
    chemin_catalogue = dossier.parent / "catalogue.json"
    catalogue = json.loads(chemin_catalogue.read_text(encoding="utf-8")) if chemin_catalogue.exists() else {}
    return Navire(manifest, collections, catalogue)


def ecrire_dossier(navire: Navire, dossier: Path) -> None:
    """Écrit le brouillon : un fichier par type, triés par id pour des différences git lisibles."""
    _ecrire_json(dossier / "manifest.json", navire.manifest)
    for c in COLLECTIONS:
        features = sorted(navire.collections[c], key=lambda f: f["id"])
        for f in features:
            f["properties"].setdefault("uuid", uuid_stable(f["id"]))
        _ecrire_json(dossier / f"{c}.geojson", {"type": "FeatureCollection", "name": c, "features": features})
    if navire.catalogue:
        _ecrire_json(dossier.parent / "catalogue.json", navire.catalogue)
