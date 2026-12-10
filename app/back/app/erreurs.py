"""Erreurs au format du contrat d'API : { "erreur": { "code", "message", "details" } }."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ErreurApi(Exception):
    def __init__(self, statut: int, code: str, message: str, details: dict | None = None):
        super().__init__(message)
        self.statut = statut
        self.code = code
        self.message = message
        self.details = details or {}


async def gerer_erreur_api(_requete: Request, erreur: ErreurApi) -> JSONResponse:
    return JSONResponse(
        status_code=erreur.statut,
        content={"erreur": {"code": erreur.code, "message": erreur.message, "details": erreur.details}},
    )


async def gerer_requete_invalide(_requete: Request, erreur: RequestValidationError) -> JSONResponse:
    """Corps ou paramètres mal formés : 400 au format du contrat, au lieu du 422 par défaut de FastAPI."""
    problemes = [
        {"champ": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"]} for e in erreur.errors()
    ]
    return JSONResponse(
        status_code=400,
        content={"erreur": {"code": "REQUETE_INVALIDE", "message": "La requête est mal formée.", "details": {"problemes": problemes}}},
    )
