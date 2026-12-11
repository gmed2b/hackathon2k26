"""Export IMDF strict (OGC 20-094, version 1.0.0) : une archive ZIP lisible par Apple Maps et les outils IMDF.

Ce que l'export change par rapport au modèle de travail :
- les coordonnées passent du repère du navire (mètres) en WGS84, en posant le navire au point d'ancrage
  fictif du manifest (`geo`) : un navire bouge, l'IMDF suppose un lieu fixe ;
- les identifiants deviennent les UUID v4 (jamais réattribués) ;
- l'extension `cf` est retirée des features (elle reste dans le modèle) ; les repères QR, qui n'ont pas
  d'équivalent IMDF, ne sont pas exportés ;
- on ajoute ce qu'IMDF exige : une adresse, un bâtiment et son emprise.
"""

from __future__ import annotations

import io
import json
import math
import zipfile
from datetime import datetime, timezone
from typing import Any

from shapely.geometry import shape
from shapely.ops import unary_union

from .modele import Navire, uuid_stable

# IMDF n'a pas de catégorie de lieu pour un navire : on prend la plus proche.
CATEGORIE_VENUE = {"ferry": "transitstation", "university": "university", "unspecified": "businesscampus"}


def _projeteur(navire: Navire):
    geo = navire.manifest.get("geo") or {"lon": 5.93, "lat": 43.12, "cap": 0}
    lon0, lat0 = geo["lon"], geo["lat"]
    theta = math.radians(geo.get("cap", 0))  # cap de l'axe x, en degrés depuis le nord, sens horaire
    m_lat = 111_132.0
    m_lon = 111_320.0 * math.cos(math.radians(lat0))

    def proj(p: list[float]) -> list[float]:
        x, y = p[0], p[1]
        est = x * math.sin(theta) - y * math.cos(theta)
        nord = x * math.cos(theta) + y * math.sin(theta)
        return [round(lon0 + est / m_lon, 8), round(lat0 + nord / m_lat, 8)]

    return proj


def _geom(g: dict | None, proj) -> dict | None:
    if g is None:
        return None
    t = g["type"]
    c = g["coordinates"]
    if t == "Point":
        return {"type": t, "coordinates": proj(c)}
    if t == "LineString":
        return {"type": t, "coordinates": [proj(p) for p in c]}
    if t == "Polygon":
        return {"type": t, "coordinates": [[proj(p) for p in anneau] for anneau in c]}
    if t == "MultiPolygon":
        return {"type": t, "coordinates": [[[proj(p) for p in anneau] for anneau in poly] for poly in c]}
    raise ValueError(t)


def exporter(navire: Navire) -> bytes:
    proj = _projeteur(navire)
    uid = lambda i: uuid_stable(i)  # noqa: E731
    adresse_id = uuid_stable(f"{navire.code}:address:principale")
    batiment_id = uuid_stable(f"{navire.code}:building:principal")
    collections: dict[str, list[dict[str, Any]]] = {}

    def feature(fid: str, ftype: str, geometry: dict | None, props: dict) -> dict:
        return {"type": "Feature", "id": fid, "feature_type": ftype, "geometry": geometry, "properties": props}

    def ref(i: str | None) -> str | None:
        return uid(i) if i else None

    def dp(p: dict) -> dict | None:
        return _geom(p.get("display_point"), proj) if p.get("display_point") else None

    collections["address"] = [feature(adresse_id, "address", None, {
        "address": navire.nom, "unit": None, "locality": "Toulon", "province": "FR-83", "country": "FR",
        "postal_code": None, "postal_code_ext": None, "postal_code_vanity": None})]

    v = navire.collections["venue"][0]
    pv = v["properties"]
    collections["venue"] = [feature(uid(v["id"]), "venue", _geom(v["geometry"], proj), {
        "category": CATEGORIE_VENUE.get(pv.get("category", "unspecified"), "businesscampus"), "restriction": None,
        "name": pv["name"], "alt_name": pv.get("alt_name"), "hours": None, "phone": None, "website": None,
        "display_point": dp(pv) or _geom({"type": "Point", "coordinates": list(shape(v["geometry"]).representative_point().coords[0])}, proj),
        "address_id": adresse_id})]

    emprise = unary_union([shape(u["geometry"]) for u in navire.collections["unit"]]).convex_hull
    collections["building"] = [feature(batiment_id, "building", None, {
        "name": pv["name"], "alt_name": None, "category": "unspecified", "restriction": None,
        "display_point": _geom({"type": "Point", "coordinates": list(emprise.representative_point().coords[0])}, proj),
        "address_id": None})]
    collections["footprint"] = [feature(uuid_stable(f"{navire.code}:footprint:sol"), "footprint",
                                        _geom(json.loads(json.dumps(emprise.__geo_interface__)), proj),
                                        {"category": "ground", "name": None, "building_ids": [batiment_id]})]

    collections["level"] = []
    for l in navire.collections["level"]:
        p = l["properties"]
        geom = l["geometry"] or json.loads(json.dumps(unary_union([shape(u["geometry"]) for u in navire.collections["unit"]
                                                                   if u["properties"]["level_id"] == l["id"]]).convex_hull.__geo_interface__))
        collections["level"].append(feature(uid(l["id"]), "level", _geom(geom, proj), {
            "category": p.get("category", "unspecified"), "restriction": p.get("restriction"), "outdoor": p.get("outdoor", False),
            "ordinal": p["ordinal"], "name": p["name"], "short_name": p["short_name"], "display_point": dp(p),
            "address_id": None, "building_ids": [batiment_id]}))

    collections["unit"] = [feature(uid(u["id"]), "unit", _geom(u["geometry"], proj), {
        "category": u["properties"]["category"], "restriction": u["properties"].get("restriction"),
        "accessibility": u["properties"].get("accessibility"), "name": u["properties"].get("name"),
        "alt_name": u["properties"].get("alt_name"), "level_id": uid(u["properties"]["level_id"]), "display_point": dp(u["properties"])})
        for u in navire.collections["unit"]]

    collections["opening"] = [feature(uid(o["id"]), "opening", _geom(o["geometry"], proj), {
        "category": o["properties"]["category"], "accessibility": o["properties"].get("accessibility"),
        "access_control": None, "door": o["properties"].get("door"), "name": o["properties"].get("name"), "alt_name": None,
        "display_point": None, "level_id": uid(o["properties"]["level_id"])}) for o in navire.collections["opening"]]

    def lien(r: dict | None) -> dict | None:
        return {"id": uid(r["id"]), "feature_type": r["feature_type"]} if r else None

    collections["relationship"] = [feature(uid(r["id"]), "relationship", None, {
        "category": r["properties"]["category"], "direction": r["properties"]["direction"],
        "origin": lien(r["properties"].get("origin")), "intermediary": [lien(i) for i in r["properties"]["intermediary"]],
        "destination": lien(r["properties"].get("destination")), "hours": r["properties"].get("hours")})
        for r in navire.collections["relationship"]]

    collections["amenity"] = [feature(uid(a["id"]), "amenity", _geom(a["geometry"], proj), {
        "category": a["properties"]["category"], "accessibility": a["properties"].get("accessibility"),
        "name": a["properties"].get("name"), "alt_name": a["properties"].get("alt_name"), "hours": a["properties"].get("hours"),
        "phone": None, "website": None, "unit_ids": [uid(i) for i in a["properties"]["unit_ids"]], "address_id": None,
        "correlation_id": None}) for a in navire.collections["amenity"]]

    collections["anchor"] = [feature(uid(a["id"]), "anchor", _geom(a["geometry"], proj), {
        "address_id": None, "unit_id": uid(a["properties"]["unit_id"])}) for a in navire.collections["anchor"]]

    collections["occupant"] = [feature(uid(o["id"]), "occupant", None, {
        "category": o["properties"]["category"], "name": o["properties"]["name"], "phone": o["properties"].get("phone"),
        "website": o["properties"].get("website"), "hours": o["properties"].get("hours"), "validity": None,
        "anchor_id": uid(o["properties"]["anchor_id"]), "correlation_id": None}) for o in navire.collections["occupant"]]

    collections["section"] = [feature(uid(s["id"]), "section", _geom(s["geometry"], proj), {
        "category": s["properties"]["category"], "restriction": None, "accessibility": None, "name": s["properties"].get("name"),
        "alt_name": None, "display_point": dp(s["properties"]), "level_id": uid(s["properties"]["level_id"]),
        "address_id": None, "correlation_id": None, "parents": None}) for s in navire.collections["section"]]

    manifest = {"version": "1.0.0", "created": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "generated_by": "Atelier de la flotte (hackathon Corsica Ferries)", "language": navire.manifest.get("langue", "fr"),
                "extensions": None}
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=1))
        for nom, features in collections.items():
            z.writestr(f"{nom}.geojson", json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False))
    return tampon.getvalue()
