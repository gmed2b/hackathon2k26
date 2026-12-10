"""Paquets hors ligne : ce que le téléphone télécharge avant d'embarquer, car on ne compte pas sur le
réseau à bord (règle 4 de CLAUDE.md).

- Le paquet du navire : identité, ponts, cabines, lieux, garages, escaliers et ascenseurs, origine des
  données, et le graphe de circulation au format du front.
- Le paquet du passager, dès qu'une cabine lui est attribuée (par défaut ou choisie) : sa traversée, ses cabines, et ses
  itinéraires calculés d'avance, avec et sans escalier. De chaque cabine vers chaque zone de garage
  (s'il voyage avec un véhicule : on ne sait où il se garera qu'à l'embarquement), vers chaque lieu,
  vers ses autres cabines, et retour. Il contient aussi le paquet du navire : un seul téléchargement.

Aucune donnée nominative : la réservation n'est désignée que par son identifiant.

Chaque paquet porte une empreinte de son contenu, aussi envoyée dans l'en-tête ETag : le téléphone la
renvoie dans If-None-Match et reçoit 304 si rien n'a changé, sans tout retélécharger.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime

from fastapi import Request, Response
from sqlmodel import Session, select

from app import circulation, itineraires, reservations
from app.erreurs import ErreurApi
from app.modeles import Cabine, Garage, GrapheCirculation, Liaison, Lieu, Navire, Pont
from app.schemas import (
    CabineLecture,
    EtatSource,
    GarageLecture,
    Itineraire,
    LiaisonLecture,
    LieuLecture,
    NavireDetail,
    Passagers,
    PontLecture,
    ReservationDuPaquet,
    TraverseeLecture,
)
from app.sources import domaines_fictifs_actifs, etat_des_sources

FORMAT_NAVIRE = "paquet-navire/1"
FORMAT_PASSAGER = "paquet-passager/1"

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


def _point(noeud: tuple) -> str:
    return ":".join(noeud)


def paquet_passager(etat, s: Session, reservation_id: str) -> dict:
    reservation, traversee = reservations.charger(s, reservation_id)
    cabines = reservations.cabines_choisies(s, reservation, traversee)
    if not cabines:
        raise ErreurApi(
            409,
            "CABINES_NON_CHOISIES",
            "Le paquet hors ligne se prépare à partir des cabines de la réservation : aucune ne lui est attribuée.",
            {"reservationId": reservation.id},
        )
    navire = s.get(Navire, traversee.navire_code)
    du_navire = paquet_navire(etat, s, navire)
    reseau = itineraires.reseau_du_navire(etat.reseaux, s, navire.code)
    graphe = reseau.graphe

    vehicule = reservation.details.get("vehicule")
    garages = sorted(n for n in graphe if n[0] == "garage") if vehicule else []
    lieux = sorted(n for n in graphe if n[0] == "lieu")
    mes_cabines = [("cabine", c.numero) for c in cabines]

    trajets: dict[tuple, dict] = {}
    plus_proches: dict[str, dict] = {}
    for cabine in mes_cabines:
        proches: dict[str, dict[str, tuple]] = {}
        autres = [c for c in mes_cabines if c != cabine]
        for pmr in (False, True):
            chemins, couts = itineraires.depuis(reseau, cabine, garages + lieux + autres, pmr)
            for chemin in chemins.values():
                for sens in (chemin, chemin[::-1]):  # l'aller, et le retour par le même chemin
                    cle = (_point(sens[0]), _point(sens[-1]), pmr)
                    if cle not in trajets:
                        trajets[cle] = itineraires.decrire(reseau, sens, pmr)
            # Le lieu le plus proche de chaque type ; en mode PMR, des toilettes accessibles seulement.
            mode = "pmr" if pmr else "normal"
            for lieu in lieux:
                donnees = graphe.nodes[lieu]
                if lieu not in couts or not donnees["type_lieu"]:
                    continue
                if pmr and donnees["type_lieu"] == "toilettes" and not donnees["accessible"]:
                    continue
                actuel = proches.setdefault(donnees["type_lieu"], {}).get(mode)
                if actuel is None or couts[lieu] < couts[actuel]:
                    proches[donnees["type_lieu"]][mode] = lieu
        plus_proches[_point(cabine)] = {
            type_: {mode: _point(lieu) for mode, lieu in sorted(modes.items())} for type_, modes in sorted(proches.items())
        }

    contenu = {
        "reservation": _json(
            ReservationDuPaquet(
                reservation_id=reservation.id,
                source=reservation.source,
                statut=reservations.statut(s, reservation),
                categorie=reservation.categorie,
                places_par_cabine=reservation.places_par_cabine,
                passagers=Passagers(
                    adultes=reservation.adultes,
                    enfants=reservation.enfants,
                    animaux=reservation.animaux,
                    mobilite_reduite=reservation.mobilite_reduite,
                ),
                vehicule=vehicule,
                traversee=TraverseeLecture.model_validate(traversee),
                cabines=[CabineLecture.model_validate(c) for c in cabines],
            )
        ),
        "itineraires": [_json(Itineraire.model_validate(trajets[cle])) for cle in sorted(trajets)],
        "plusProches": plus_proches,
        "navire": du_navire,
    }
    # Le paquet du navire compte par son empreinte : sa date de préparation n'y entre pas.
    return _signer(FORMAT_PASSAGER, contenu, a_hacher={**contenu, "navire": du_navire["empreinte"]})


def reponse(requete: Request, paquet: dict) -> Response:
    """Le paquet en JSON avec son ETag, ou 304 si le téléphone a déjà cette version."""
    etag = f'"{paquet["empreinte"]}"'
    entetes = {"ETag": etag, "Cache-Control": "no-cache"}
    connues = [e.strip().removeprefix("W/") for e in requete.headers.get("if-none-match", "").split(",")]
    if etag in connues:
        return Response(status_code=304, headers=entetes)
    corps = json.dumps(paquet, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return Response(corps, media_type="application/json", headers=entetes)
