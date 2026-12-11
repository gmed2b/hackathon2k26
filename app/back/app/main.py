"""Point d'entrée de l'API.

Lancer : uv run fastapi dev app/main.py   (documentation interactive sur /docs)
La base doit exister : uv run python -m app.importation
"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlmodel import create_engine

from app import config
from app.erreurs import ErreurApi, gerer_erreur_api, gerer_requete_invalide
from app.routes import atelier, etat, flotte, navires, reservations

DESCRIPTION = """
API du prototype Corsica Ferries (hackathon Université de Corse, défi Corsica Ferries).
Projet étudiant : ce n'est pas une application officielle de Corsica Ferries.

Chaque élément indique d'où il vient : `source` (reel, a_verifier, fictif), `aVerifier`
(champs douteux) et `champsFictifs` (champs inventés pour la démo). Voir `/sources`.
"""


def creer_app(chemin_base: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def cycle_de_vie(app: FastAPI):
        chemin = chemin_base or config.chemin_base()
        if not chemin.exists():
            raise RuntimeError(f"Base introuvable : {chemin}. Lancez d'abord : uv run python -m app.importation")
        app.state.moteur = create_engine(f"sqlite:///{chemin}", connect_args={"check_same_thread": False})
        app.state.reseaux = {}  # graphes d'itinéraire, un par navire, construits au premier appel
        app.state.paquets = {}  # paquets hors ligne des navires, préparés au premier appel
        yield
        app.state.moteur.dispose()

    app = FastAPI(title="Corsica Ferries", description=DESCRIPTION, version="0.1.0", lifespan=cycle_de_vie)
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=config.regex_origines(),
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type", "If-None-Match", "Authorization", "X-Auteur"],
        expose_headers=["ETag"],
    )
    app.add_middleware(GZipMiddleware, minimum_size=1000)  # un paquet hors ligne pèse environ 5 fois moins
    app.add_exception_handler(ErreurApi, gerer_erreur_api)
    app.add_exception_handler(RequestValidationError, gerer_requete_invalide)
    app.include_router(etat.routeur)
    app.include_router(navires.routeur)
    app.include_router(reservations.routeur)
    app.include_router(flotte.routeur)
    app.include_router(atelier.routeur)
    app.mount("/plans", StaticFiles(directory=config.DOSSIER_DATA / "plans"), name="plans")
    return app


app = creer_app()
