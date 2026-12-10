"""Lecture des données du navire : ponts, cabines, lieux, garages."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlmodel import Session, select

from app.db import session
from app.erreurs import ErreurApi
from app.modeles import Cabine, Garage, Lieu, Navire, Pont, Traversee
from app.schemas import (
    CabineLecture,
    GarageLecture,
    LieuLecture,
    NavireDetail,
    NavireResume,
    PontLecture,
    TraverseeLecture,
)

routeur = APIRouter(prefix="/navires", tags=["Navire"])
SessionDep = Annotated[Session, Depends(session)]


def _navire(s: Session, code: str) -> Navire:
    navire = s.get(Navire, code.upper())
    if navire is None:
        raise ErreurApi(404, "NAVIRE_INCONNU", f"Le navire « {code} » est inconnu.", {"code": code})
    return navire


@routeur.get("", response_model=list[NavireResume], summary="Liste des navires")
def lister_navires(s: SessionDep):
    return [NavireResume.model_validate(n) for n in s.exec(select(Navire))]


@routeur.get("/{code}", response_model=NavireDetail, summary="Identité et chiffres d'un navire, avec leurs sources")
def lire_navire(code: str, s: SessionDep):
    return NavireDetail.model_validate(_navire(s, code))


@routeur.get("/{code}/ponts", response_model=list[PontLecture], summary="Les ponts et leur usage")
def lister_ponts(code: str, s: SessionDep):
    navire = _navire(s, code)
    requete = select(Pont).where(Pont.navire_code == navire.code).order_by(Pont.numero)
    return [PontLecture.model_validate(p) for p in s.exec(requete)]


@routeur.get("/{code}/cabines", response_model=list[CabineLecture], summary="Cabines, avec leur position sur le plan")
def lister_cabines(code: str, s: SessionDep, pont: Annotated[int | None, Query(description="filtrer par pont")] = None):
    navire = _navire(s, code)
    requete = select(Cabine).where(Cabine.navire_code == navire.code)
    if pont is not None:
        requete = requete.where(Cabine.pont == pont)
    return [CabineLecture.model_validate(c) for c in s.exec(requete.order_by(Cabine.numero))]


@routeur.get("/{code}/cabines/{numero}", response_model=CabineLecture, summary="Une cabine")
def lire_cabine(code: str, numero: str, s: SessionDep):
    navire = _navire(s, code)
    cabine = s.get(Cabine, (navire.code, numero))
    if cabine is None:
        raise ErreurApi(404, "CABINE_INCONNUE", f"La cabine {numero} n'existe pas sur ce navire.", {"numero": numero})
    return CabineLecture.model_validate(cabine)


@routeur.get("/{code}/lieux", response_model=list[LieuLecture], summary="Lieux à bord et fiches identité")
def lister_lieux(
    code: str,
    s: SessionDep,
    pont: Annotated[int | None, Query(description="filtrer par pont")] = None,
    type: Annotated[str | None, Query(description="filtrer par type : bar, restaurant, toilettes…")] = None,
):
    navire = _navire(s, code)
    requete = select(Lieu).where(Lieu.navire_code == navire.code)
    if pont is not None:
        requete = requete.where(Lieu.pont == pont)
    if type is not None:
        requete = requete.where(Lieu.type == type)
    return [LieuLecture.model_validate(l) for l in s.exec(requete.order_by(Lieu.pont.desc(), Lieu.id))]


@routeur.get("/{code}/traversees", response_model=list[TraverseeLecture], summary="Traversées assurées par le navire")
def lister_traversees(code: str, s: SessionDep):
    navire = _navire(s, code)
    requete = select(Traversee).where(Traversee.navire_code == navire.code).order_by(Traversee.date_depart)
    return [TraverseeLecture.model_validate(t) for t in s.exec(requete)]


@routeur.get("/{code}/garages", response_model=list[GarageLecture], summary="Zones de garage et escalier de même couleur")
def lister_garages(code: str, s: SessionDep):
    navire = _navire(s, code)
    requete = select(Garage).where(Garage.navire_code == navire.code).order_by(Garage.pont, Garage.id)
    return [GarageLecture.model_validate(g) for g in s.exec(requete)]
