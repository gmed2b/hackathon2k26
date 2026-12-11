"""API simulée du choix de cabine (docs/contrat-api.md, sections 1 à 3).

Les vraies réservations restent dans les systèmes de Corsica Ferries : ces routes les imitent,
à partir des réservations fictives de data/fictif/reservations.json.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlmodel import Session

from app import paquet, reservations
from app.db import session
from app.modeles import Navire
from app.schemas import (
    CabineLecture,
    CabinesDeLaReservation,
    ChoixDeCabines,
    ConfirmationDuChoix,
    PaquetPassager,
    Passagers,
    TraverseeLecture,
)

routeur = APIRouter(prefix="/reservation", tags=["Réservation (API simulée)"])
SessionDep = Annotated[Session, Depends(session)]

ERREURS = {
    400: {"description": "NOMBRE_CABINES_INCORRECT ou CABINE_EN_DOUBLE"},
    404: {"description": "RESERVATION_INCONNUE"},
    409: {"description": "CABINE_INDISPONIBLE : déjà prise, ou hors de la catégorie payée"},
}


@routeur.get(
    "/{reservation_id}/cabines",
    response_model=CabinesDeLaReservation,
    responses={404: ERREURS[404]},
    summary="Cabines proposées à une réservation, et cabines déjà choisies",
)
def lire_cabines(reservation_id: str, s: SessionDep):
    reservation, traversee = reservations.charger(s, reservation_id)
    return CabinesDeLaReservation(
        reservation_id=reservation.id,
        navire=s.get(Navire, traversee.navire_code).nom,
        navire_code=traversee.navire_code,
        passagers=Passagers(
            adultes=reservation.adultes,
            enfants=reservation.enfants,
            animaux=reservation.animaux,
            mobilite_reduite=reservation.mobilite_reduite,
        ),
        nb_cabines_a_choisir=reservation.nb_cabines,
        cabines_disponibles=[CabineLecture.model_validate(c) for c in reservations.cabines_disponibles(s, reservation, traversee)],
        cabines_choisies=[CabineLecture.model_validate(c) for c in reservations.cabines_choisies(s, reservation, traversee)],
        statut=reservations.statut(s, reservation),
        vehicule=reservation.details.get("vehicule"),
        categorie=reservation.categorie,
        places_par_cabine=reservation.places_par_cabine,
        traversee=TraverseeLecture.model_validate(traversee),
        source=reservation.source,
    )


@routeur.post(
    "/{reservation_id}/cabines",
    response_model=ConfirmationDuChoix,
    responses=ERREURS,
    summary="Valider le choix de cabines (remplace un choix précédent)",
)
def choisir_cabines(reservation_id: str, choix: ChoixDeCabines, s: SessionDep):
    reservation, traversee = reservations.charger(s, reservation_id)
    choisies = reservations.choisir(s, reservation, traversee, choix.cabines_choisies)
    return ConfirmationDuChoix(
        reservation_id=reservation.id,
        statut="CONFIRMEE",
        cabines_choisies=[CabineLecture.model_validate(c) for c in choisies],
    )


@routeur.get(
    "/{reservation_id}/paquet",
    response_model=PaquetPassager,
    responses={
        304: {"description": "Le paquet n'a pas changé depuis l'empreinte envoyée dans If-None-Match"},
        404: ERREURS[404],
        409: {"description": "CABINES_NON_CHOISIES : aucune cabine attribuée à la réservation, ni par défaut ni choisie"},
    },
    summary="Paquet hors ligne du passager : ses cabines et ses trajets calculés d'avance (le navire : GET /flotte/{code}/paquet)",
)
def lire_paquet(reservation_id: str, requete: Request, s: SessionDep):
    return paquet.reponse(requete, paquet.paquet_passager(s, reservation_id))
