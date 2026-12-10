"""Tables SQLite. Chaque élément porte son étiquette d'origine : `source`, `a_verifier`, `champs_fictifs`.

Les coordonnées (x, y, largeur, hauteur) sont en unités des plans SVG : environ 10 unités par
mètre, la proue en haut (y croît de la proue vers la poupe).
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
    details: dict = _objet()  # contenu de data/reel/navire.json, avec ses sources


class Pont(SQLModel, table=True):
    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    numero: int = Field(primary_key=True)
    usage: str | None = None
    plan_svg: str | None = None  # fichier servi sous /plans/
    largeur_plan: float | None = None
    hauteur_plan: float | None = None
    altitude_m: float | None = None  # hauteur du pont au-dessus de la ligne de base
    recalage: dict = _objet()  # correction du plan SVG, déjà appliquée aux coordonnées servies (pont 11)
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
    forme: str  # « rectangle », ou « encoche » le long de la coque
    section_plan: str | None = None  # avant, centre ou arriere, comme sur le site d'enregistrement
    type: str | None = None  # interieure, exterieure ou suite (valeurs du contrat d'API)
    capacite: int | None = None
    accessible_pmr: bool | None = None
    animaux_acceptes: bool | None = None
    serrure_connectee: bool | None = None
    source: str = "reel"
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()


class Lieu(SQLModel, table=True):
    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    id: str = Field(primary_key=True)
    nom: str
    type: str | None = None
    pont: int = Field(index=True)
    zone: str | None = None  # avant, milieu ou arrière
    description: str | None = None
    x: float | None = None
    y: float | None = None
    horaires: str | None = None
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()
    details: dict = _objet()  # nom sur le panneau, remarques…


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
    """

    traversee_id: str = Field(primary_key=True, foreign_key="traversee.id")
    numero: str = Field(primary_key=True)
    reservation_id: str | None = Field(default=None, index=True, foreign_key="reservation.id")


class Garage(SQLModel, table=True):
    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    id: str = Field(primary_key=True)  # par exemple « 5C-5D »
    pont: int
    couleur: str
    pictogramme: str
    zone: str
    escalier: str
    x: float | None = None
    y: float | None = None
    y_min: float | None = None  # étendue de la zone le long du navire
    y_max: float | None = None
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()


class QrCode(SQLModel, table=True):
    """Un point repéré à bord (7A, 8B…), très probablement un QR code : point de départ d'un itinéraire."""

    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    id: str = Field(primary_key=True)
    pont: int = Field(index=True)
    x: float
    y: float
    emplacement: str
    source: str = "a_verifier"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()
    details: dict = _objet()


class Liaison(SQLModel, table=True):
    """Un escalier ou un ascenseur, avec les ponts qu'il dessert."""

    navire_code: str = Field(primary_key=True, foreign_key="navire.code")
    id: str = Field(primary_key=True)  # par exemple « escalier-rouge »
    type: str  # escalier, ascenseur ou parcours
    nom: str
    couleur: str | None = None
    zone: str | None = None
    x: float | None = None
    y: float | None = None
    ponts: list = _liste()
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()
    details: dict = _objet()
