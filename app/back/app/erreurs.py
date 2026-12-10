"""Erreurs au format du contrat d'API : { "erreur": { "code", "message", "details" } }."""

from fastapi import Request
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
