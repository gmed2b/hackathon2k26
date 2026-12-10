"""Choix de cabine à l'enregistrement : quelles cabines proposer, et valider un choix.

Règles (briefing du mentor et règles du prototype) :
- le passager ne choisit que parmi la catégorie de cabine payée à la réservation ;
- une cabine doit avoir assez de places, être accessible si un passager est à mobilité réduite,
  accepter les animaux si la réservation en compte ;
- une cabine prise par un autre passager sur la même traversée n'est jamais proposée ;
- la base elle-même refuse deux fois la même cabine sur une traversée (clé de la table Affectation) ;
- comme sur le site réel, une cabine est attribuée par défaut (vidéo d'enregistrement) : le passager
  la garde, ou en choisit une autre. Un choix validé remplace l'attribution par défaut.
"""

from __future__ import annotations

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, delete, or_, select

from app.erreurs import ErreurApi
from app.modeles import Affectation, Cabine, Reservation, Traversee


def charger(s: Session, reservation_id: str) -> tuple[Reservation, Traversee]:
    reservation = s.get(Reservation, reservation_id)
    if reservation is None:
        raise ErreurApi(
            404,
            "RESERVATION_INCONNUE",
            f"La réservation {reservation_id} est introuvable.",
            {"reservationId": reservation_id},
        )
    return reservation, s.get(Traversee, reservation.traversee_id)


def _prises_par_d_autres(reservation: Reservation):
    return select(Affectation.numero).where(
        Affectation.traversee_id == reservation.traversee_id,
        or_(Affectation.reservation_id.is_(None), Affectation.reservation_id != reservation.id),
    )


def cabines_disponibles(s: Session, reservation: Reservation, traversee: Traversee) -> list[Cabine]:
    requete = select(Cabine).where(
        Cabine.navire_code == traversee.navire_code,
        Cabine.type == reservation.categorie,
        Cabine.capacite >= reservation.places_par_cabine,
        Cabine.numero.not_in(_prises_par_d_autres(reservation)),
    )
    if reservation.mobilite_reduite:
        requete = requete.where(Cabine.accessible_pmr.is_(True))
    if reservation.animaux > 0:
        requete = requete.where(Cabine.animaux_acceptes.is_(True))
    return list(s.exec(requete.order_by(Cabine.numero)))


def cabines_choisies(s: Session, reservation: Reservation, traversee: Traversee) -> list[Cabine]:
    numeros = select(Affectation.numero).where(
        Affectation.traversee_id == reservation.traversee_id, Affectation.reservation_id == reservation.id
    )
    requete = select(Cabine).where(Cabine.navire_code == traversee.navire_code, Cabine.numero.in_(numeros))
    return list(s.exec(requete.order_by(Cabine.numero)))


def statut(s: Session, reservation: Reservation) -> str:
    """A_CHOISIR, ATTRIBUEE_PAR_DEFAUT (cabine attribuée d'office) ou CONFIRMEE (choix validé)."""
    attributions = list(
        s.exec(
            select(Affectation.par_defaut).where(
                Affectation.traversee_id == reservation.traversee_id, Affectation.reservation_id == reservation.id
            )
        )
    )
    if not attributions:
        return "A_CHOISIR"
    return "ATTRIBUEE_PAR_DEFAUT" if all(attributions) else "CONFIRMEE"


def _indisponibles(numeros: list[str]) -> ErreurApi:
    if len(numeros) == 1:
        message = f"La cabine {numeros[0]} n'est pas disponible pour cette réservation."
    else:
        message = f"Les cabines {', '.join(numeros)} ne sont pas disponibles pour cette réservation."
    return ErreurApi(409, "CABINE_INDISPONIBLE", message, {"cabines": numeros})


def choisir(s: Session, reservation: Reservation, traversee: Traversee, numeros: list[str]) -> list[Cabine]:
    """Enregistre le choix de cabines (il remplace un choix précédent) et renvoie les cabines choisies."""
    doublons = sorted({n for n in numeros if numeros.count(n) > 1})
    if doublons:
        raise ErreurApi(400, "CABINE_EN_DOUBLE", "Une même cabine est choisie plusieurs fois.", {"cabines": doublons})
    if len(numeros) != reservation.nb_cabines:
        raise ErreurApi(
            400,
            "NOMBRE_CABINES_INCORRECT",
            f"Cette réservation demande {reservation.nb_cabines} cabine(s), {len(numeros)} reçue(s).",
            {"attendu": reservation.nb_cabines, "recu": len(numeros)},
        )

    proposees = {c.numero for c in cabines_disponibles(s, reservation, traversee)}
    refusees = [n for n in numeros if n not in proposees]
    if refusees:
        raise _indisponibles(refusees)

    s.exec(
        delete(Affectation).where(
            Affectation.traversee_id == reservation.traversee_id, Affectation.reservation_id == reservation.id
        )
    )
    for numero in numeros:
        s.add(Affectation(traversee_id=reservation.traversee_id, numero=numero, reservation_id=reservation.id))
    try:
        s.commit()
    except IntegrityError:
        # Un autre passager a validé une de ces cabines entre la vérification et l'écriture.
        s.rollback()
        prises = set(s.exec(_prises_par_d_autres(reservation)))
        raise _indisponibles([n for n in numeros if n in prises] or numeros) from None

    return cabines_choisies(s, reservation, traversee)
