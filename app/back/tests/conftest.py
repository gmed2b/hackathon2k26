from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.importation.importer import importer
from app.main import creer_app
from app.sources import DOMAINES


@pytest.fixture(scope="session")
def base_importee(tmp_path_factory) -> Path:
    """Base construite depuis les sources du dépôt, avec le fictif allumé et le graphe du paquet hors ligne."""
    chemin = tmp_path_factory.mktemp("base") / "navire.db"
    importer(chemin, set(DOMAINES), graphe_de_circulation=True)
    return chemin


@pytest.fixture(scope="session")
def client(base_importee) -> TestClient:
    with TestClient(creer_app(base_importee)) as c:
        yield c
