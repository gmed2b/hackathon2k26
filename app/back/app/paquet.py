"""Paquets hors ligne : ce que le téléphone télécharge avant d'embarquer, car on ne compte pas sur le
réseau à bord (règle 4 de CLAUDE.md).

- Le paquet du navire : identité, ponts, cabines, lieux, garages, escaliers et ascenseurs, origine des
  données, et le graphe de circulation au format du front.

Chaque paquet porte une empreinte de son contenu, aussi envoyée dans l'en-tête ETag : le téléphone la
renvoie dans If-None-Match et reçoit 304 si rien n'a changé, sans tout retélécharger.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime

from fastapi import Request, Response
from sqlmodel import Session, select

from app import circulation, itineraires
from app.modeles import Cabine, Garage, GrapheCirculation, Liaison, Lieu, Navire, Pont
from app.schemas import (
    CabineLecture,
    EtatSource,
    GarageLecture,
    LiaisonLecture,
    LieuLecture,
    NavireDetail,
    PontLecture,
)
from app.sources import domaines_fictifs_actifs, etat_des_sources

FORMAT_NAVIRE = "paquet-navire/1"

AVERTISSEMENT = (
    "Projet étudiant du hackathon de l'Université de Corse, pas une application officielle de Corsica Ferries. "
    "Chaque élément dit d'où il vient (source, aVerifier, champsFictifs) : voir « sources »."
)


def _json(objet) -> dict:
    return objet.model_dump(mode="json", by_alias=True)


def empreinte(contenu: dict) -> str:
    texte = json.dumps(contenu, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(texte.encode("utf-8")).hexdigest()[:16]


def _signer(format_: str, contenu: dict, a_hacher: dict | None = None) -> dict:
    """Ajoute l'en-tête du paquet. La date de préparation n'entre pas dans l'empreinte : un paquet
    reconstruit à l'identique garde la même, et le téléphone ne le retélécharge pas."""
    return {
        "format": format_,
        "empreinte": empreinte({"format": format_, **(a_hacher or contenu)}),
        "genereLe": datetime.now().astimezone().isoformat(timespec="seconds"),
        "avertissement": AVERTISSEMENT,
        **contenu,
    }


def graphe(etat, s: Session, code: str) -> dict:
    """Le graphe compact : celui calculé à l'import, sinon calculé ici une fois (une dizaine de secondes)."""
    enregistre = s.get(GrapheCirculation, code)
    if enregistre is not None:
        return enregistre.graphe
    reseau = itineraires.reseau_du_navire(etat.reseaux, s, code)
    return circulation.graphe_de_circulation(reseau, code)


def paquet_navire(etat, s: Session, navire: Navire) -> dict:
    """Le paquet du navire, préparé une fois puis gardé en mémoire : il est le même pour tous les passagers."""
    if navire.code in etat.paquets:
        return etat.paquets[navire.code]
    code = navire.code

    def lister(modele, schema, *ordre):
        requete = select(modele).where(modele.navire_code == code).order_by(*ordre)
        return [_json(schema.model_validate(x)) for x in s.exec(requete)]

    contenu = {
        "navire": _json(NavireDetail.model_validate(navire)),
        "ponts": lister(Pont, PontLecture, Pont.numero),
        "cabines": lister(Cabine, CabineLecture, Cabine.numero),
        "lieux": lister(Lieu, LieuLecture, Lieu.pont.desc(), Lieu.id),
        "garages": lister(Garage, GarageLecture, Garage.pont, Garage.id),
        "liaisons": lister(Liaison, LiaisonLecture, Liaison.type, Liaison.id),
        "sources": [_json(EtatSource.model_validate(e)) for e in etat_des_sources(domaines_fictifs_actifs())],
        "graphe": graphe(etat, s, code),
    }
    etat.paquets[code] = _signer(FORMAT_NAVIRE, contenu)
    return etat.paquets[code]


def reponse(requete: Request, paquet: dict) -> Response:
    """Le paquet en JSON avec son ETag, ou 304 si le téléphone a déjà cette version."""
    etag = f'"{paquet["empreinte"]}"'
    entetes = {"ETag": etag, "Cache-Control": "no-cache"}
    connues = [e.strip().removeprefix("W/") for e in requete.headers.get("if-none-match", "").split(",")]
    if etag in connues:
        return Response(status_code=304, headers=entetes)
    corps = json.dumps(paquet, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return Response(corps, media_type="application/json", headers=entetes)
