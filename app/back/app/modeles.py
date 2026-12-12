"""Tables SQLite. Chaque élément porte son étiquette d'origine : `source`, `a_verifier`, `champs_fictifs`.

La base ne garde que l'état de l'enregistrement (traversées, réservations, cabines attribuées) et une copie
des cabines de la dernière version publiée de chaque navire (app/navires/, format cf-navire/1). Les
coordonnées des cabines sont en mètres dans le repère du navire (x vers l'avant, y vers bâbord).
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import JSON, Column
from sqlmodel import Field, SQLModel


def _liste() -> Any:
    return Field(default_factory=list, sa_column=Column(JSON, nullable=False))


def _objet() -> Any:
    return Field(default_factory=dict, sa_column=Column(JSON, nullable=False))


class Navire(SQLModel, table=True):
    code: str = Field(primary_key=True)  # code des plans, par exemple « MSE »
    nom: str
    details: dict = _objet()  # version publiée, empreinte, type et drapeau démo du navire (importation)


class Pont(SQLModel, table=True):
    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    numero: int = Field(primary_key=True)
    usage: str | None = None
    altitude_m: float | None = None  # hauteur du pont au-dessus de la ligne de base
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()
    details: dict = _objet()


class Cabine(SQLModel, table=True):
    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    numero: str = Field(primary_key=True)
    pont: int = Field(index=True)
    x: float
    y: float
    largeur: float
    hauteur: float
    forme: str  # toujours « polygone » : la forme exacte est dans le modèle (GET /flotte/{code})
    section_plan: str | None = None  # avant, centre ou arriere, comme sur le site d'enregistrement
    type: str | None = None  # interieure, exterieure ou suite (valeurs du contrat d'API)
    capacite: int | None = None
    accessible_pmr: bool | None = None
    animaux_acceptes: bool | None = None
    serrure_connectee: bool | None = None
    source: str = "reel"
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()


class Traversee(SQLModel, table=True):
    id: str = Field(primary_key=True)  # par exemple « TLN-BIA-2026-12-12 »
    navire_code: str | None = Field(default=None, foreign_key="navire.code")
    depart: str
    arrivee: str
    date_depart: str  # date et heure locales, format ISO
    date_arrivee: str
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()


class Reservation(SQLModel, table=True):
    """Une réservation à enregistrer. Simulée : les vraies restent dans les systèmes de Corsica Ferries."""

    id: str = Field(primary_key=True)
    traversee_id: str = Field(foreign_key="traversee.id")
    adultes: int
    enfants: int
    animaux: int
    mobilite_reduite: bool
    categorie: str  # type de cabine payé : le passager ne choisit que parmi celui-ci
    places_par_cabine: int
    nb_cabines: int
    source: str = "fictif"
    details: dict = _objet()  # persona, véhicule


class Affectation(SQLModel, table=True):
    """Une cabine prise sur une traversée.

    La clé (traversée, cabine) interdit à la base elle-même de donner deux fois la même cabine
    sur la même traversée : si deux passagers la valident en même temps, le second est refusé.
    `reservation_id` vide : cabine prise par un autre passager (occupation simulée).
    `par_defaut` : attribuée d'office à la réservation, pas encore validée par le passager.
    """

    traversee_id: str = Field(primary_key=True, foreign_key="traversee.id")
    numero: str = Field(primary_key=True)
    reservation_id: str | None = Field(default=None, index=True, foreign_key="reservation.id")
    par_defaut: bool = False
