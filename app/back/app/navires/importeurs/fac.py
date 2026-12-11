"""Import de la fac (bâtiment de démonstration) depuis son relevé CAO (format cf-plan/2).

Le relevé (`navires/FAC/sources/batiment-v2.json`) a été fait sur les plans d'évacuation :
espaces en polygones, portes, escaliers, ascenseur, QR déjà imprimés. On le traduit en cf-navire/1 :

- repère : le relevé a x vers l'est et y vers le sud ; le modèle veut un repère direct (y vers le haut),
  donc y est inversé ;
- les lieux qui « jouent » un rôle dans la démo (l'entrée = garage 3A, la salle R+1 = cabine 7213…)
  deviennent ce qu'ils jouent : une zone de garage, une cabine numérotée, un restaurant ;
- les QR gardent le contenu déjà imprimé sur les affiches.

    uv run python -m app.navires.importeurs.fac
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from shapely.geometry import MultiPoint, Polygon, mapping

from ..depot import dossier_navire
from ..modele import CATEGORIE_IMDF, COLLECTIONS, Navire, ecrire_dossier, ident, libelle, uuid_stable

CODE = "FAC"
TYPES = {"salle": "salle", "amphi": "amphi", "couloir": "coursive", "sanitaires": "sanitaires", "palier": "palier",
         "escalier": "escalier", "hall": "hall", "ascenseur": "ascenseur", "local": "local", "eas": "palier"}


def _pt(x: float, y: float) -> list[float]:
    return [round(x, 3), round(-y, 3)]


def _anneau(points: list[list[float]]) -> list[list[float]]:
    anneau = [_pt(x, y) for x, y in points]
    if anneau[0] != anneau[-1]:
        anneau.append(anneau[0])
    if Polygon(anneau).exterior.is_ccw is False:  # RFC 7946 : anneau extérieur dans le sens trigonométrique
        anneau.reverse()
    return anneau


def _polygone(points: list[list[float]]) -> dict:
    return {"type": "Polygon", "coordinates": [_anneau(points)]}


def _source(fiable: str | None = None) -> dict:
    return {"document": "Plans d'évacuation de la fac, relevé CAO (batiment-v2.json)", "methode": "releve",
            "verifie": fiable == "sûr"}


def importer(chemin_source: Path) -> Navire:
    s = json.loads(chemin_source.read_text(encoding="utf-8"))
    sha = hashlib.sha256(chemin_source.read_bytes()).hexdigest()
    noeuds = {n["id"]: n for n in s["noeuds"]}
    roles = {noeuds[l["noeud"]]["espace"]: l for l in s["lieux"]}

    manifest = {
        "format": "cf-navire/1", "imdf": "1.0.0", "code": CODE, "nom": "Fac (démonstration)", "type": "batiment",
        "langue": "fr", "langues": ["fr"], "demo": True,
        "repere": {"description": "x vers l'est, y vers le nord, z vers le haut ; origine au coin nord-ouest du relevé du RDC",
                   "unite": "m", "origine": "coin nord-ouest du relevé du RDC", "ecart_couples_m": None},
        "sources": [{"id": "releve-cao", "titre": s["nom"], "fichier": "sources/batiment-v2.json", "sha256": sha,
                     "note": f"{s['precision']}"}],
        "geo": {"lon": 9.1535, "lat": 42.3047, "cap": 0},
        "avertissement": "Bâtiment de l'université qui joue le rôle d'un navire pendant la démonstration. Échelle estimée à ±6 %, hauteurs d'étage estimées.",
    }
    n = Navire(manifest, {c: [] for c in COLLECTIONS})

    tous_points = [p for e in s["espaces"] for p in e["polygone"]]
    contour = MultiPoint([_pt(x, y) for x, y in tous_points]).convex_hull
    n.poser({"type": "Feature", "id": ident(CODE, "venue", "fac"), "feature_type": "venue",
             "geometry": mapping(contour), "properties": {
                 "category": "university", "name": libelle("Fac (démonstration)"),
                 "display_point": {"type": "Point", "coordinates": [round(contour.centroid.x, 3), round(contour.centroid.y, 3)]},
                 "cf": {"imo": None, "longueur_m": None, "largeur_m": None, "source": _source("sûr")}}})

    for niv in s["niveaux"]:
        pts = [p for e in s["espaces"] if e["niveau"] == niv["id"] for p in e["polygone"]]
        emprise = MultiPoint([_pt(x, y) for x, y in pts]).convex_hull
        n.poser({"type": "Feature", "id": ident(CODE, "level", niv["id"]), "feature_type": "level",
                 "geometry": mapping(emprise), "properties": {
                     "category": "unspecified", "outdoor": False, "ordinal": niv["ordre"],
                     "name": libelle(niv["nom"]), "short_name": libelle(niv["id"].replace("R", "R+") if niv["id"] != "RDC" else "RDC"),
                     "restriction": None,
                     "cf": {"altitude_m": niv["altitude"], "usage": None, "public": True, "plan_fond": None,
                            "source": {**_source(), "methode": "estimee" if niv["estime"] else "releve",
                                       "note": "hauteurs d'étage estimées" if niv["estime"] else ""}}}})

    for e in s["espaces"]:
        type_ = TYPES[e["type"]]
        role = roles.get(e["id"])
        numero = None
        nom = e["nom"]
        if role and role.get("categorie") == "cabine":
            type_ = "cabine"
            numero = re.search(r"\d{4}", role["role_demo"]).group(0)
        props = {
            "category": CATEGORIE_IMDF[type_], "level_id": ident(CODE, "level", e["niveau"]),
            "name": libelle(nom), "accessibility": None, "restriction": None,
            "cf": {"type": type_, "numero": numero, "role_demo": role["role_demo"] if role else None,
                   "source": _source(e.get("fiabilite"))},
        }
        if type_ == "ascenseur":
            props["accessibility"] = ["wheelchair"]
        poly = Polygon(_anneau(e["polygone"]))
        props["display_point"] = {"type": "Point", "coordinates": [round(c, 3) for c in poly.representative_point().coords[0]]}
        n.poser({"type": "Feature", "id": ident(CODE, "unit", e["id"]), "feature_type": "unit",
                 "geometry": _polygone(e["polygone"]), "properties": props})

    for v in s["vides"]:
        n.poser({"type": "Feature", "id": ident(CODE, "unit", v["id"]), "feature_type": "unit",
                 "geometry": _polygone(v["polygone"]), "properties": {
                     "category": "opentobelow", "level_id": ident(CODE, "level", v["niveau"]), "name": libelle(v["nom"]),
                     "cf": {"type": "vide", "traversable": False, "source": _source()}}})

    for p in s["portes"]:
        (x1, y1), (x2, y2) = p["axe"]
        unites = [u if u == "exterieur" else ident(CODE, "unit", u) for u in p["espaces"]]
        n.poser({"type": "Feature", "id": ident(CODE, "opening", p["id"]), "feature_type": "opening",
                 "geometry": {"type": "LineString", "coordinates": [_pt(x1, y1), _pt(x2, y2)]},
                 "properties": {"category": "pedestrian", "level_id": ident(CODE, "level", p["niveau"]),
                                "door": {"type": "open" if p["nature"] == "baie" else "swinging", "automatic": False, "material": None},
                                "accessibility": ["wheelchair"] if p["largeur"] >= 0.8 else None,
                                "cf": {"unites": unites, "sans_marche": True, "source": _source(p.get("fiabilite"))}}})

    # Liaisons verticales : on enchaîne les tronçons d'une même cage d'escalier ou d'ascenseur.
    cages: dict[str, dict] = {}
    for l in s["liaisons"]:
        if l["mode"] == "marche":
            continue
        a, b = noeuds[l["de"]]["espace"], noeuds[l["a"]]["espace"]
        if a == b:  # demi-palier à l'intérieur d'un même escalier
            continue
        cle = l["mode"] + ("" if l["mode"] == "ascenseur" else ("-b" if "-b" in a else "-a"))
        cage = cages.setdefault(cle, {"mode": l["mode"], "unites": [], "longueur": 0.0, "notes": []})
        for u in (a, b):
            if u not in cage["unites"]:
                cage["unites"].append(u)
        cage["longueur"] += l["longueur"]
        cage["notes"].append(l.get("note", ""))
    noms = {"ascenseur": "Ascenseur", "escalier-a": "Escalier A", "escalier-b": "Escalier B (hélicoïdal)"}
    for cle, cage in cages.items():
        franchis = max(len(cage["unites"]) - 1, 1)
        n.poser({"type": "Feature", "id": ident(CODE, "relationship", cle), "feature_type": "relationship",
                 "geometry": None, "properties": {
                     "category": "elevator" if cage["mode"] == "ascenseur" else "stairs", "direction": "undirected",
                     "origin": None, "destination": None,
                     "intermediary": [{"id": ident(CODE, "unit", u), "feature_type": "unit"} for u in cage["unites"]],
                     "name": libelle(noms[cle]),
                     "cf": {"couleur": None, "pictogramme": None, "sans_marche": cage["mode"] == "ascenseur",
                            "longueur_m": None if cage["mode"] == "ascenseur" else round(cage["longueur"] / franchis, 2),
                            "source": {**_source(), "methode": "estimee", "note": " ; ".join(x for x in cage["notes"] if x)}}}})

    for r in s["reperes"]:
        espace = noeuds[r["noeud"]]["espace"]
        code_affiche = r["id"].removeprefix("QR-")
        n.poser({"type": "Feature", "id": ident(CODE, "repere", r["id"]), "feature_type": "repere",
                 "geometry": {"type": "Point", "coordinates": _pt(r["x"], r["y"])},
                 "properties": {"type": "qr", "code": code_affiche, "level_id": ident(CODE, "level", r["niveau"]),
                                "unit_id": ident(CODE, "unit", espace), "contenu": r["contenu"],
                                "orientation_deg": None, "hauteur_m": 1.5, "taille_m": r.get("taille"),
                                "source": {**_source(), "note": "Affiche imprimée ; orientation et hauteur à relever sur place"}}})

    # Lieux de la démo : garage, restaurant, bar, toilettes.
    for l in s["lieux"]:
        nd = noeuds[l["noeud"]]
        unite = ident(CODE, "unit", nd["espace"])
        point = {"type": "Point", "coordinates": _pt(nd["x"], nd["y"])}
        cat, role = l["categorie"], l.get("role_demo") or ""
        if cat == "garage":
            zone = re.search(r"Garage (\w+)", role).group(1)
            hall = next(e for e in s["espaces"] if e["id"] == nd["espace"])
            n.poser({"type": "Feature", "id": ident(CODE, "section", f"garage-{zone}"), "feature_type": "section",
                     "geometry": _polygone(hall["polygone"]), "properties": {
                         "category": "parking", "level_id": ident(CODE, "level", nd["niveau"]),
                         "name": libelle(f"Garage {zone}"), "display_point": point,
                         "cf": {"type": "zone-garage", "couleur": None, "pictogramme": None,
                                "liaisons": [ident(CODE, "relationship", "escalier-b"), ident(CODE, "relationship", "ascenseur")],
                                "source": {**_source(), "methode": "saisie", "note": f"{l['nom']} : {role}"}}}})
        elif cat in ("restaurant", "pont-exterieur"):
            nom = re.sub(r"^Restaurant\s+", "", role) or l["nom"]
            categorie = "restaurant" if cat == "restaurant" else "bar"
            n.poser({"type": "Feature", "id": ident(CODE, "anchor", l["id"]), "feature_type": "anchor",
                     "geometry": point, "properties": {"unit_id": unite, "address_id": None}})
            n.poser({"type": "Feature", "id": ident(CODE, "occupant", l["id"]), "feature_type": "occupant",
                     "geometry": None, "properties": {
                         "category": categorie, "name": libelle(nom), "anchor_id": ident(CODE, "anchor", l["id"]),
                         "hours": None, "cf": {"description": f"{l['nom']} (rôle de démonstration)", "source": {**_source(), "methode": "saisie"}}}})
        elif cat == "sanitaires":
            n.poser({"type": "Feature", "id": ident(CODE, "amenity", l["id"]), "feature_type": "amenity",
                     "geometry": point, "properties": {
                         "category": "restroom", "unit_ids": [unite], "name": libelle(l["nom"]), "accessibility": None,
                         "hours": None, "cf": {"description": None, "source": _source()}}})

    for f in n:
        f["properties"].setdefault("uuid", uuid_stable(f["id"]))
    return n


def main() -> None:
    dossier = dossier_navire(CODE)
    source = dossier / "sources" / "batiment-v2.json"
    navire = importer(source)
    ecrire_dossier(navire, dossier / "modele")
    total = {c: len(navire.collections[c]) for c in COLLECTIONS}
    print(f"FAC écrit dans {dossier / 'modele'} : {total}")


if __name__ == "__main__":
    main()
