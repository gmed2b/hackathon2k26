"""Contrôles d'un navire avant publication.

Deux niveaux :
1. le **schéma** (JSON Schema cf-navire/1) : forme des données, catégories IMDF, références bien écrites ;
2. les **règles du métier**, que le schéma ne sait pas dire : références qui existent, géométries valides,
   espaces qui ne se chevauchent pas, portes posées sur leurs deux espaces, navire d'un seul tenant,
   chemin sans marche pour chaque cabine PMR, QR orientés, cabines du système de réservation présentes.

Chaque problème a une gravité : `erreur` bloque la publication, `alerte` et `info` non.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator
from shapely.geometry import LineString, Point, shape
from shapely.validation import explain_validity

from .modele import Navire, texte

SCHEMA = Path(__file__).resolve().parents[3] / "navires" / "schema" / "cf-navire-1.schema.json"


@dataclass
class Probleme:
    gravite: str  # erreur | alerte | info
    regle: str
    message: str
    feature: str | None = None

    def en_dict(self) -> dict[str, Any]:
        return asdict(self)


@lru_cache(maxsize=1)
def _validateur() -> Draft202012Validator:
    return Draft202012Validator(json.loads(SCHEMA.read_text(encoding="utf-8")))


def controler_schema(navire: Navire) -> list[Probleme]:
    problemes = []
    donnees = navire.en_dict()
    for err in sorted(_validateur().iter_errors(donnees), key=lambda e: list(e.absolute_path)):
        chemin = list(err.absolute_path)
        feature = None
        if len(chemin) >= 3 and chemin[1] == "features":
            try:
                feature = donnees[chemin[0]]["features"][chemin[2]]["id"]
            except (KeyError, IndexError, TypeError):
                pass
        message = err.message if len(err.message) < 300 else err.message[:300] + "…"
        problemes.append(Probleme("erreur", "schema", f"{'/'.join(map(str, chemin))} : {message}", feature))
    return problemes


def _references(navire: Navire) -> list[Probleme]:
    ids = navire.index()
    problemes = []

    def verifier(f: dict, cle: str, valeur: str | None, attendu: str) -> None:
        if valeur is None or valeur == "exterieur":
            return
        cible = ids.get(valeur)
        if cible is None:
            problemes.append(Probleme("erreur", "reference", f"{cle} pointe vers {valeur}, qui n'existe pas", f["id"]))
        elif cible["feature_type"] != attendu:
            problemes.append(Probleme("erreur", "reference", f"{cle} doit viser un {attendu}, pas un {cible['feature_type']}", f["id"]))

    for f in navire:
        p = f["properties"]
        if "level_id" in p:
            verifier(f, "level_id", p["level_id"], "level")
        if f["feature_type"] == "opening":
            for u in p["cf"]["unites"]:
                verifier(f, "unites", u, "unit")
        if f["feature_type"] == "relationship":
            for ref in p["intermediary"] + [r for r in (p.get("origin"), p.get("destination")) if r]:
                verifier(f, "intermediary", ref["id"], ref["feature_type"])
        if f["feature_type"] == "amenity":
            for u in p["unit_ids"]:
                verifier(f, "unit_ids", u, "unit")
        if f["feature_type"] in ("anchor", "repere"):
            verifier(f, "unit_id", p["unit_id"], "unit")
        if f["feature_type"] == "occupant":
            verifier(f, "anchor_id", p["anchor_id"], "anchor")
        if f["feature_type"] == "section":
            for l in p["cf"].get("liaisons", []):
                verifier(f, "liaisons", l, "relationship")
    return problemes


def _geometrie(navire: Navire) -> list[Probleme]:
    problemes = []
    formes = {}
    for f in navire:
        if not f.get("geometry"):
            continue
        g = shape(f["geometry"])
        formes[f["id"]] = g
        if not g.is_valid:
            problemes.append(Probleme("erreur", "geometrie", f"géométrie invalide : {explain_validity(g)}", f["id"]))
    # Espaces qui se chevauchent sur un même pont (hors « vide » et zones de garage).
    par_pont: dict[str, list[tuple[str, Any]]] = {}
    for u in navire.collections["unit"]:
        if u["properties"]["cf"]["type"] == "vide" or not formes.get(u["id"]) or not formes[u["id"]].is_valid:
            continue
        par_pont.setdefault(u["properties"]["level_id"], []).append((u["id"], formes[u["id"]]))
    for liste in par_pont.values():
        for i, (ida, a) in enumerate(liste):
            for idb, b in liste[i + 1:]:
                if a.intersects(b):
                    aire = a.intersection(b).area
                    if aire > 0.05:
                        problemes.append(Probleme("alerte", "chevauchement", f"chevauche {idb} sur {aire:.2f} m²", ida))
    # Une porte doit toucher chacun de ses espaces.
    for o in navire.collections["opening"]:
        ligne = formes.get(o["id"])
        for u in o["properties"]["cf"]["unites"]:
            if u == "exterieur" or u not in formes:
                continue
            if ligne is not None and ligne.distance(formes[u]) > 0.3:
                problemes.append(Probleme("alerte", "porte", f"la porte est à {ligne.distance(formes[u]):.2f} m de {u}", o["id"]))
    # Points (lieux, QR, ancres) dans leur espace.
    for f in navire.collections["repere"] + navire.collections["anchor"]:
        u = f["properties"]["unit_id"]
        if u in formes and f["id"] in formes and formes[u].distance(formes[f["id"]]) > 0.5:
            problemes.append(Probleme("alerte", "position", f"le point est à {formes[u].distance(formes[f['id']]):.1f} m hors de {u}", f["id"]))
    return problemes


def _metier(navire: Navire, numeros_reservation: set[str] | None) -> list[Probleme]:
    problemes = []
    for r in navire.collections["repere"]:
        if r["properties"]["type"] == "qr" and r["properties"].get("orientation_deg") is None:
            problemes.append(Probleme("info", "qr-orientation", "orientation de l'affiche non relevée : le QR donne la position, pas le cap", r["id"]))
    cabines = navire.cabines()
    for numero, u in cabines.items():
        if not navire.catalogue.get("cabines", {}).get(numero) and not navire.manifest.get("demo"):
            problemes.append(Probleme("alerte", "catalogue", f"cabine {numero} absente du catalogue (catégorie, capacité…)", u["id"]))
    if numeros_reservation is not None:
        for numero in sorted(numeros_reservation - set(cabines)):
            problemes.append(Probleme("erreur", "reservation", f"la cabine {numero} est vendue par le système de réservation mais absente du plan"))
    sans_ouverture = {u["id"] for u in navire.collections["unit"]} - {x for o in navire.collections["opening"] for x in o["properties"]["cf"]["unites"]}
    for u in navire.collections["unit"]:
        if u["id"] in sans_ouverture and u["properties"]["cf"]["type"] not in ("vide", "zone-equipage", "local", "escalier", "ascenseur"):
            problemes.append(Probleme("alerte", "acces", f"{texte(u['properties'].get('name')) or u['id']} n'a aucune porte", u["id"]))
    return problemes


def controler(navire: Navire, numeros_reservation: set[str] | None = None, avec_graphe: bool = True) -> list[Probleme]:
    """Tous les contrôles. Les règles du métier ne tournent que si le schéma passe."""
    problemes = controler_schema(navire)
    if problemes:
        return problemes
    problemes += _references(navire)
    problemes += _geometrie(navire)
    problemes += _metier(navire, numeros_reservation)
    if avec_graphe and not any(p.gravite == "erreur" for p in problemes):
        from .graphe import controler_graphe
        problemes += controler_graphe(navire)
    return problemes


def resume(problemes: list[Probleme]) -> dict[str, int]:
    return {g: sum(p.gravite == g for p in problemes) for g in ("erreur", "alerte", "info")}
