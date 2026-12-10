"""Réglages du back, lus dans les variables d'environnement."""

import os
from pathlib import Path

DOSSIER_BACK = Path(__file__).resolve().parent.parent
DOSSIER_DATA = DOSSIER_BACK / "data"


def chemin_base() -> Path:
    """Fichier SQLite construit par l'import (variable BASE_DE_DONNEES)."""
    return Path(os.environ.get("BASE_DE_DONNEES", DOSSIER_BACK / "navire.db"))


def regex_origines() -> str:
    """Origines autorisées à appeler l'API depuis un navigateur (variable ORIGINES_AUTORISEES).

    Par défaut : le front en développement, sur n'importe quel port de la machine.
    """
    return os.environ.get("ORIGINES_AUTORISEES", r"http://(localhost|127\.0\.0\.1)(:\d+)?")
