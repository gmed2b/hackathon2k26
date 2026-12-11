"""API passagers : les navires publiés de la flotte, au format cf-navire/1.

Tout ce qui est servi ici vient de la **dernière version publiée** par l'atelier, avec les fermetures du jour
appliquées aux itinéraires. Le brouillon n'est jamais visible des passagers.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

from fastapi import APIRouter, Query, Request, Response

from app.erreurs import ErreurApi
from app.navires import compilation, depot, itineraire, service
from app.navires.modele import Navire, texte

routeur = APIRouter(prefix="/flotte", tags=["Flotte"])


def publie(code: str) -> Navire:
    n = service.navire(code)
    if n is None:
        raise ErreurApi(404, "NAVIRE_INCONNU", f"Aucun navire publié avec le code {code}.")
    return n


def pont(n: Navire, cle: str) -> dict:
    """Un pont par son identifiant complet (MSE:level:pont-7) ou sa fin (pont-7)."""
    for p in n.collections["level"]:
        if p["id"] == cle or p["id"].rsplit(":", 1)[-1] == cle:
            return p
    raise ErreurApi(404, "PONT_INCONNU", f"Pas de pont {cle} sur {n.nom}.")


def resume_ponts(n: Navire) -> list[dict[str, Any]]:
    return [{"id": p["id"], "nom": texte(p["properties"]["name"]), "court": texte(p["properties"]["short_name"]),
             "ordinal": p["properties"]["ordinal"], "altitude_m": p["properties"]["cf"]["altitude_m"],
             "parking": p["properties"].get("category") == "parking"} for p in n.ponts()]


def avec_etag(requete: Request, reponse: Response, contenu: Any, graine: str) -> Any:
    etag = f'"{hashlib.sha256(graine.encode()).hexdigest()[:20]}"'
    if requete.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    reponse.headers["ETag"] = etag
    reponse.headers["Cache-Control"] = "no-cache"
    return contenu


@routeur.get("", summary="Navires publiés")
def liste() -> list[dict[str, Any]]:
    sortie = []
    for code in depot.codes():
        n = depot.lire_version(code)
        if n is None:
            continue
        sortie.append({"code": code, "nom": n.nom, "type": n.manifest["type"], "demo": n.manifest.get("demo", False),
                       "version": n.manifest["version"], "ponts": resume_ponts(n), "cabines": len(n.cabines())})
    return sortie


@routeur.get("/{code}", summary="Modèle publié d'un navire (cf-navire/1)")
def modele(code: str, requete: Request, reponse: Response) -> Any:
    n = publie(code)
    contenu = {"version": n.manifest["version"], "empreinte": n.empreinte(), "modele": n.en_dict(), "catalogue": n.catalogue}
    return avec_etag(requete, reponse, contenu, n.empreinte())


@routeur.get("/{code}/plans/{cle_pont}", summary="Plan SVG d'un pont (compatible GWT : data-name = numéro de cabine)",
             response_class=Response, responses={200: {"content": {"image/svg+xml": {}}}})
def plan(code: str, cle_pont: str) -> Response:
    n = publie(code)
    p = pont(n, cle_pont.removesuffix(".svg"))
    svg = compilation.svg_pont(n, p["id"], service.ids_fermes(code))
    return Response(svg, media_type="image/svg+xml")


@routeur.get("/{code}/itineraire", summary="Itinéraire avec consignes, fermetures du jour comprises")
def chemin(code: str, de: str = Query(..., description="Départ : id, numéro de cabine, code de repère ou pos:<pont>:<x>:<y>"),
           a: str = Query(..., description="Arrivée"), pmr: bool = False) -> dict[str, Any]:
    n = publie(code)
    fermes = service.ids_fermes(code)
    try:
        return itineraire.calculer(n, service.reseau(n, fermes), de, a, pmr)
    except itineraire.Introuvable as e:
        raise ErreurApi(404, "POINT_INCONNU", str(e))


@routeur.get("/{code}/paquet", summary="Paquet hors ligne (paquet-navire/2) : modèle, graphe, catalogue")
def paquet(code: str, requete: Request, reponse: Response) -> Any:
    n = publie(code)
    fermes = service.ids_fermes(code)
    graine = n.empreinte() + json.dumps(sorted(fermes))
    if requete.headers.get("if-none-match") == f'"{hashlib.sha256(graine.encode()).hexdigest()[:20]}"':
        return avec_etag(requete, reponse, None, graine)
    return avec_etag(requete, reponse, compilation.paquet(n, n.manifest["version"], fermes), graine)


@routeur.get("/{code}/reperes/{cle}", summary="Ce que désigne un QR scanné ou une plaque lue")
def repere(code: str, cle: str) -> dict[str, Any]:
    n = publie(code)
    for r in n.collections["repere"]:
        p = r["properties"]
        if cle in (p.get("code"), r["id"], r["id"].rsplit(":", 1)[-1], p.get("contenu")):
            unite = n.get(p["unit_id"])
            return {"id": r["id"], "code": p.get("code"), "type": p["type"], "pont": p["level_id"],
                    "position": r["geometry"]["coordinates"], "orientation_deg": p.get("orientation_deg"),
                    "lieu": texte(unite["properties"].get("name")) if unite else None}
    raise ErreurApi(404, "REPERE_INCONNU", f"Repère {cle} inconnu sur {n.nom}.")


@routeur.get("/{code}/cabines/{numero}", summary="Une cabine : où elle est et ce qu'elle offre")
def cabine(code: str, numero: str) -> dict[str, Any]:
    n = publie(code)
    u = n.cabines().get(numero)
    if u is None:
        raise ErreurApi(404, "CABINE_INCONNUE", f"Pas de cabine {numero} sur {n.nom}.")
    return {"numero": numero, "id": u["id"], "pont": u["properties"]["level_id"], "geometrie": u["geometry"],
            "centre": u["properties"].get("display_point", {}).get("coordinates"),
            "cote": u["properties"]["cf"].get("cote"), "tranche": u["properties"]["cf"].get("tranche"),
            "catalogue": n.catalogue.get("cabines", {}).get(numero)}
