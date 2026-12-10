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
    source: str = "reel"
    sources: list = _liste()
    a_verifier: list = _liste()
    champs_fictifs: list = _liste()
