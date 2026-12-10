"""État du service et origine des données."""

from fastapi import APIRouter

from app.schemas import EtatSource
from app.sources import domaines_fictifs_actifs, etat_des_sources

routeur = APIRouter(tags=["État"])


@routeur.get("/sante", summary="Le service répond")
def sante() -> dict:
    return {"statut": "ok"}


@routeur.get(
    "/sources",
    response_model=list[EtatSource],
    summary="Origine de chaque domaine de données : réel, fictif ou vide",
)
def sources():
    return [EtatSource.model_validate(e) for e in etat_des_sources(domaines_fictifs_actifs())]
