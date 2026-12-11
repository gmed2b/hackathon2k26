"""Commande d'import : uv run python -m app.importation [--base chemin.db]

À relancer après chaque publication d'un navire dans l'atelier (les cabines viennent de la version publiée),
puis redémarrer l'API.
"""

import argparse
import sys
from pathlib import Path

from app.config import chemin_base
from app.importation.importer import importer
from app.sources import domaines_fictifs_actifs


def main() -> int:
    analyseur = argparse.ArgumentParser(description="Reconstruit la base des réservations depuis les navires publiés.")
    analyseur.add_argument("--base", type=Path, default=None, help="fichier SQLite à créer (défaut : BASE_DE_DONNEES ou back/navire.db)")
    arguments = analyseur.parse_args()

    base = arguments.base or chemin_base()
    rapport = importer(base, domaines_fictifs_actifs())
    print(f"Base reconstruite : {base}")
    for code, version in rapport.navires.items():
        ponts = ", ".join(f"pont {p} : {n}" for p, n in rapport.cabines_par_navire[code].items())
        print(f"Navire {code}, version {version} : {ponts}")
    print(f"Traversées : {rapport.traversees}, réservations : {rapport.reservations}, cabines déjà prises : {rapport.cabines_prises}")
    if rapport.domaines_fictifs_utilises:
        print(f"Données fictives utilisées : {', '.join(rapport.domaines_fictifs_utilises)}")
    if rapport.anomalies:
        print(f"{len(rapport.anomalies)} anomalie(s) :")
        for anomalie in rapport.anomalies:
            print(f"  - {anomalie}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
