"""API de l'atelier : l'outil où l'équipe Corsica Ferries tient à jour les navires de la flotte.

Cycle de travail : on modifie le **brouillon** (features GeoJSON une par une), on lance les **contrôles**, on
**publie** une version immuable. Les passagers ne voient que la dernière version publiée. L'**exploitation**
(fermetures temporaires) agit sur les itinéraires sans republier.

Accès : jeton `Authorization: Bearer …` égal à la variable d'environnement ATELIER_JETON. Si elle n'est pas
définie (démo sur un poste), seules les requêtes de la machine elle-même sont acceptées.
"""

from __future__ import annotations

import copy
import json
import mimetypes
import os
import re
import secrets
import shutil
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, Query, Request, Response

from app.erreurs import ErreurApi
from app.navires import compilation, depot, imdf, itineraire, service, validation
from app.navires.modele import COLLECTIONS, Navire, ident, libelle, texte, uuid_stable
from app.routes.flotte import pont, resume_ponts

LOCAUX = {"127.0.0.1", "::1", "localhost", "testclient"}


def verifier_acces(requete: Request, authorization: str | None = Header(default=None)) -> None:
    jeton = os.environ.get("ATELIER_JETON")
    if jeton:
        if not authorization or not secrets.compare_digest(authorization.removeprefix("Bearer ").strip(), jeton):
            raise ErreurApi(401, "ACCES_REFUSE", "Jeton de l'atelier manquant ou invalide.")
    elif (requete.client.host if requete.client else "") not in LOCAUX:
        raise ErreurApi(403, "ACCES_REFUSE", "Atelier accessible seulement depuis ce poste (ATELIER_JETON non défini).")


routeur = APIRouter(prefix="/atelier", tags=["Atelier"], dependencies=[Depends(verifier_acces)])


def auteur(requete: Request) -> str:
    return requete.headers.get("x-auteur", "atelier")[:80]


def brouillon(code: str) -> Navire:
    code = code.upper()
    if code not in depot.codes():
        raise ErreurApi(404, "NAVIRE_INCONNU", f"Aucun navire avec le code {code}.")
    return depot.lire_brouillon(code)


def version_ou_brouillon(code: str, version: str) -> Navire:
    n = service.navire(code, version)
    if n is None:
        raise ErreurApi(404, "VERSION_INCONNUE", f"Pas de version {version} pour {code}.")
    return n


def comptes(n: Navire) -> dict[str, int]:
    return {c: len(n.collections[c]) for c in COLLECTIONS} | {"cabines": len(n.cabines())}


# --- flotte -------------------------------------------------------------------------------------

@routeur.get("/navires", summary="Tous les navires, avec l'état du brouillon et la dernière version")
def navires() -> list[dict[str, Any]]:
    sortie = []
    for code in depot.codes():
        n = depot.lire_brouillon(code)
        versions = depot.versions(code)
        derniere = versions[-1] if versions else None
        problemes = validation.controler(n)
        sortie.append({"code": code, "nom": n.nom, "type": n.manifest["type"], "demo": n.manifest.get("demo", False),
                       "gabarit": n.manifest.get("gabarit"), "comptes": comptes(n), "ponts": resume_ponts(n),
                       "controles": validation.resume(problemes), "empreinte": n.empreinte(),
                       "derniereVersion": derniere, "aPublier": derniere is None or derniere["empreinte"] != n.empreinte(),
                       "fermetures": len(service.fermetures(code))})
    return sortie


@routeur.post("/navires", status_code=201, summary="Créer un navire, vide ou à partir d'un navire jumeau")
def creer(donnees: dict = Body(..., examples=[{"code": "MVI", "nom": "Mega Victoria", "type": "navire", "modele_de": "MSE"}])) -> dict:
    code = str(donnees.get("code", "")).upper()
    if not re.fullmatch(r"[A-Z0-9]{2,8}", code):
        raise ErreurApi(400, "CODE_INVALIDE", "Le code fait 2 à 8 lettres majuscules ou chiffres.")
    if code in depot.codes():
        raise ErreurApi(409, "NAVIRE_EXISTANT", f"Le navire {code} existe déjà.")
    nom = str(donnees.get("nom") or code)
    jumeau = donnees.get("modele_de")
    if jumeau:
        source = brouillon(jumeau)
        texte_json = json.dumps(source.en_dict(), ensure_ascii=False).replace(f'"{source.code}:', f'"{code}:')
        n = Navire.depuis_dict(json.loads(texte_json), copy.deepcopy(source.catalogue))
        for f in n:
            f["properties"]["uuid"] = uuid_stable(f["id"])
        n.manifest.update({"code": code, "nom": nom, "gabarit": source.code, "demo": False})
        n.collections["venue"][0]["properties"]["name"] = libelle(nom)
        for r in n.collections["repere"]:
            r["properties"]["contenu"] = r["properties"]["contenu"].replace(f"cfnav://{source.code}/", f"cfnav://{code}/")
    else:
        type_ = donnees.get("type", "navire")
        n = Navire({"format": "cf-navire/1", "imdf": "1.0.0", "code": code, "nom": nom, "type": type_, "langue": "fr", "langues": ["fr"],
                    "repere": {"description": "x vers l'avant, y vers bâbord, z vers le haut (mètres)", "unite": "m"},
                    "sources": [], "geo": {"lon": 5.93, "lat": 43.12, "cap": 0}})
        n.poser({"type": "Feature", "id": ident(code, "venue", code.lower()), "feature_type": "venue",
                 "geometry": {"type": "Polygon", "coordinates": [[[0, -10], [100, -10], [100, 10], [0, 10], [0, -10]]]},
                 "properties": {"category": "ferry" if type_ == "navire" else "unspecified", "name": libelle(nom),
                                "cf": {"source": {"document": "atelier", "methode": "saisie", "verifie": False}}}})
    depot.ecrire_brouillon(n)
    return {"code": code, "nom": nom, "comptes": comptes(n)}


@routeur.delete("/navires/{code}", summary="Supprimer un navire qui n'a jamais été publié (navire d'essai)")
def supprimer(code: str) -> dict:
    n = brouillon(code)
    if depot.versions(n.code):
        raise ErreurApi(409, "NAVIRE_PUBLIE", f"{n.code} a des versions publiées : on ne le supprime pas.")
    shutil.rmtree(depot.dossier_navire(n.code))
    return {"supprime": n.code}


# --- brouillon ----------------------------------------------------------------------------------

@routeur.get("/navires/{code}/empreinte", summary="Empreinte du brouillon, pour voir si quelqu'un d'autre l'a modifié")
def empreinte(code: str) -> dict:
    return {"empreinte": brouillon(code).empreinte()}


@routeur.get("/navires/{code}/brouillon", summary="Le brouillon complet (modèle + catalogue)")
def lire(code: str) -> dict[str, Any]:
    n = brouillon(code)
    return {"empreinte": n.empreinte(), "modele": n.en_dict(), "catalogue": n.catalogue}


@routeur.put("/navires/{code}/manifest", summary="Modifier l'identité du navire")
def manifest(code: str, donnees: dict = Body(...)) -> dict:
    n = brouillon(code)
    donnees["code"] = n.code  # le code ne change pas
    n.manifest = donnees
    depot.ecrire_brouillon(n)
    return {"empreinte": n.empreinte(), "controles": validation.resume(validation.controler_schema(n))}


@routeur.put("/navires/{code}/features/{fid}", summary="Créer ou remplacer une feature du brouillon")
def poser(code: str, fid: str, feature: dict = Body(...)) -> dict:
    n = brouillon(code)
    if feature.get("id") != fid:
        raise ErreurApi(400, "ID_INCOHERENT", "L'id de la feature doit être celui de l'adresse.")
    if feature.get("feature_type") not in COLLECTIONS:
        raise ErreurApi(400, "TYPE_INCONNU", f"feature_type doit être l'un de : {', '.join(COLLECTIONS)}.")
    if not fid.startswith(f"{n.code}:{feature['feature_type']}:"):
        raise ErreurApi(400, "ID_INVALIDE", f"L'id doit commencer par {n.code}:{feature['feature_type']}:")
    existant = n.get(fid)
    if existant and existant["feature_type"] != feature["feature_type"]:
        raise ErreurApi(409, "ID_PRIS", f"{fid} est déjà un {existant['feature_type']}.")
    feature.setdefault("type", "Feature")
    n.poser(feature)
    problemes = [p.en_dict() for p in validation.controler_schema(n) if p.feature == fid]
    depot.ecrire_brouillon(n)
    return {"empreinte": n.empreinte(), "problemes": problemes}


@routeur.delete("/navires/{code}/features/{fid}", summary="Retirer une feature du brouillon")
def retirer(code: str, fid: str) -> dict:
    n = brouillon(code)
    if not n.retirer(fid):
        raise ErreurApi(404, "FEATURE_INCONNUE", f"{fid} n'existe pas.")
    depot.ecrire_brouillon(n)
    return {"empreinte": n.empreinte()}


@routeur.put("/navires/{code}/catalogue/cabines/{numero}", summary="Attributs commerciaux d'une cabine")
def catalogue(code: str, numero: str, attributs: dict = Body(..., examples=[{"categorie": "exterieure", "capacite": 2, "accessiblePMR": False,
                                                                             "animauxAcceptes": True, "serrureConnectee": False}])) -> dict:
    n = brouillon(code)
    n.catalogue.setdefault("cabines", {})[numero] = attributs
    depot.ecrire_brouillon(n)
    return {"empreinte": n.empreinte()}


@routeur.get("/navires/{code}/controles", summary="Contrôles du brouillon (schéma, références, géométrie, graphe, PMR)")
def controles(code: str) -> dict[str, Any]:
    n = brouillon(code)
    problemes = validation.controler(n)
    return {"resume": validation.resume(problemes), "problemes": [p.en_dict() for p in problemes]}


@routeur.get("/navires/{code}/differences", summary="Ce qui a changé entre le brouillon et une version publiée")
def differences(code: str, version: int | None = None) -> dict[str, Any]:
    n = brouillon(code)
    ancien = depot.lire_version(n.code, version)
    if ancien is None:
        return {"version": None, "ajoutes": sorted(f["id"] for f in n), "retires": [], "modifies": []}
    a, b = ancien.index(), n.index()
    modifies = sorted(i for i in a.keys() & b.keys() if json.dumps(a[i], sort_keys=True) != json.dumps(b[i], sort_keys=True))
    return {"version": ancien.manifest["version"], "ajoutes": sorted(b.keys() - a.keys()), "retires": sorted(a.keys() - b.keys()),
            "modifies": modifies, "catalogue_modifie": ancien.catalogue != n.catalogue}


@routeur.post("/navires/{code}/publier", summary="Publier le brouillon en une nouvelle version")
def publier(code: str, requete: Request, donnees: dict = Body(default={})) -> dict:
    n = brouillon(code)
    problemes = validation.controler(n)
    resume = validation.resume(problemes)
    if resume["erreur"]:
        raise ErreurApi(409, "CONTROLES_EN_ERREUR", f"{resume['erreur']} erreur(s) bloquent la publication.",
                        {"problemes": [p.en_dict() for p in problemes if p.gravite == "erreur"][:50]})
    versions = depot.versions(n.code)
    if versions and versions[-1]["empreinte"] == n.empreinte():
        raise ErreurApi(409, "RIEN_A_PUBLIER", "Le brouillon est identique à la dernière version.")
    try:
        return depot.publier(n, str(donnees.get("note") or ""), auteur(requete), resume)
    except FileExistsError:
        raise ErreurApi(409, "PUBLICATION_SIMULTANEE", "Une autre publication vient d'avoir lieu : rechargez et réessayez.") from None


@routeur.get("/navires/{code}/versions", summary="Historique des versions publiées")
def versions(code: str) -> list[dict]:
    brouillon(code)
    return depot.versions(code.upper())


# --- aperçus --------------------------------------------------------------------------------------

@routeur.get("/navires/{code}/plans/{cle_pont}", response_class=Response, summary="Plan SVG d'un pont (brouillon ou version)")
def plan(code: str, cle_pont: str, version: str = "brouillon") -> Response:
    n = version_ou_brouillon(code, version)
    p = pont(n, cle_pont.removesuffix(".svg"))
    return Response(compilation.svg_pont(n, p["id"], service.ids_fermes(code)), media_type="image/svg+xml")


RACINE_DEPOT = Path(__file__).resolve().parents[4]  # le dossier qui contient app/


@routeur.get("/navires/{code}/fonds/{cle_pont}", response_class=Response, summary="Calque du plan général d'un pont (cf.plan_fond)")
def fond(code: str, cle_pont: str) -> Response:
    n = brouillon(code)
    plan_fond = pont(n, cle_pont)["properties"]["cf"].get("plan_fond") or {}
    if not plan_fond.get("fichier"):
        raise ErreurApi(404, "FOND_INCONNU", "Pas de calque de fond pour ce pont.")
    chemin = (RACINE_DEPOT / plan_fond["fichier"]).resolve()
    type_mime = mimetypes.guess_type(chemin.name)[0] or ""
    if not chemin.is_relative_to(RACINE_DEPOT) or not type_mime.startswith("image/") or not chemin.exists():
        raise ErreurApi(404, "FOND_INCONNU", "Calque de fond introuvable.")
    return Response(chemin.read_bytes(), media_type=type_mime, headers={"Cache-Control": "max-age=3600"})


@routeur.get("/navires/{code}/itineraire", summary="Tester un itinéraire sur le brouillon ou une version")
def chemin(code: str, de: str, a: str, pmr: bool = False, version: str = "brouillon", avec_fermetures: bool = True) -> dict:
    n = version_ou_brouillon(code, version)
    fermes = service.ids_fermes(code) if avec_fermetures else set()
    try:
        return itineraire.calculer(n, service.reseau(n, fermes), de, a, pmr)
    except itineraire.Introuvable as e:
        raise ErreurApi(404, "POINT_INCONNU", str(e))


@routeur.get("/navires/{code}/graphe", summary="Graphe de navigation calculé (pour l'affichage)")
def graphe(code: str, version: str = "brouillon") -> dict:
    n = version_ou_brouillon(code, version)
    return service.reseau(n, service.ids_fermes(code)).en_dict()


@routeur.get("/navires/{code}/affiches", summary="Affiches QR à imprimer")
def affiches(code: str, version: str = "brouillon") -> list[dict]:
    return compilation.affiches_qr(version_ou_brouillon(code, version))


@routeur.get("/navires/{code}/export/imdf", response_class=Response, summary="Archive IMDF (OGC 20-094) du navire")
def export_imdf(code: str, version: str = "brouillon") -> Response:
    n = version_ou_brouillon(code, version)
    nom = f"{n.code}-imdf-{version}.zip"
    return Response(imdf.exporter(n), media_type="application/zip", headers={"Content-Disposition": f'attachment; filename="{nom}"'})


# --- exploitation ---------------------------------------------------------------------------------

@routeur.get("/navires/{code}/fermetures", summary="Fermetures en cours (ascenseur en panne, coursive fermée…)")
def fermetures(code: str) -> list[dict]:
    n = brouillon(code)
    sortie = []
    for f in service.fermetures(n.code):
        cible = n.get(f["id"])
        sortie.append(f | {"nom": texte(cible["properties"].get("name")) if cible else None,
                           "type": cible["feature_type"] if cible else None})
    return sortie


@routeur.post("/navires/{code}/fermetures", status_code=201, summary="Fermer un espace, une porte ou une liaison")
def fermer(code: str, requete: Request, donnees: dict = Body(..., examples=[{"id": "MSE:relationship:ascenseur-rouge", "motif": "Panne"}])) -> dict:
    n = brouillon(code)
    fid = str(donnees.get("id", ""))
    if n.get(fid) is None:
        raise ErreurApi(404, "FEATURE_INCONNUE", f"{fid} n'existe pas.")
    return service.fermer(n.code, fid, str(donnees.get("motif") or ""), auteur(requete))


@routeur.delete("/navires/{code}/fermetures/{fid}", summary="Rouvrir")
def rouvrir(code: str, fid: str) -> dict:
    if not service.rouvrir(code.upper(), fid):
        raise ErreurApi(404, "FERMETURE_INCONNUE", f"{fid} n'est pas fermé.")
    return {"rouvert": fid}
