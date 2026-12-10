"""Commande d'import : uv run python -m app.importation [--base chemin.db]"""

import argparse
import sys
from pathlib import Path

from app.config import chemin_base
from app.importation.importer import importer
from app.sources import domaines_fictifs_actifs


def main() -> int:
    analyseur = argparse.ArgumentParser(description="Reconstruit la base SQLite depuis les plans et les données.")
    analyseur.add_argument("--base", type=Path, default=None, help="fichier SQLite à créer (défaut : BASE_DE_DONNEES ou back/navire.db)")
    arguments = analyseur.parse_args()

    base = arguments.base or chemin_base()
    actifs = domaines_fictifs_actifs()
    rapport = importer(base, actifs, graphe_de_circulation=True)

    print(f"Base reconstruite : {base}")
    print(f"Navire : {rapport.navire}")
    for pont, nombre in rapport.cabines_par_pont.items():
        print(f"  pont {pont} : {nombre} cabines")
    print(f"Lieux : {rapport.lieux}, zones de garage : {rapport.garages}")
    if rapport.graphe:
        print(f"Graphe de circulation du paquet hors ligne : {rapport.graphe[0]} nœuds, {rapport.graphe[1]} arêtes")
    print(
        f"Traversées du navire : {rapport.traversees_du_navire}, réservations : {rapport.reservations}, "
        f"cabines déjà prises : {rapport.cabines_prises}"
    )
    if rapport.domaines_fictifs_utilises:
        print(f"Données fictives utilisées : {', '.join(rapport.domaines_fictifs_utilises)}")
    else:
        print("Aucune donnée fictive utilisée.")
    if rapport.anomalies:
        print(f"{len(rapport.anomalies)} anomalie(s) dans les plans :")
        for anomalie in rapport.anomalies:
            print(f"  - {anomalie}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
