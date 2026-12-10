"""Lecture des plans SVG du mentor."""

from statistics import mean

import pytest

from app.config import DOSSIER_DATA
from app.importation.importer import hypothese_type
from app.importation.svg import lire_plan, verifier_plan

PLANS = DOSSIER_DATA / "plans"


@pytest.fixture(scope="module")
def plans():
    return {p.pont: p for p in (lire_plan(f) for f in PLANS.glob("MSE-DECK-*.svg"))}


def test_nombre_et_plage_des_cabines(plans):
    attendu = {7: (218, "7101", "7466"), 8: (172, "8101", "8466"), 11: (42, "1151", "1192")}
    for pont, (nombre, premier, dernier) in attendu.items():
        numeros = sorted(c.numero for c in plans[pont].cabines)
        assert (len(numeros), numeros[0], numeros[-1]) == (nombre, premier, dernier)


def test_les_elements_en_commentaire_sont_ignores(plans):
    # La cabine « 6328 » du pont 8 est en commentaire, hors du plan : un reste d'un autre fichier.
    assert "6328" not in {c.numero for c in plans[8].cabines}


def test_aucune_anomalie(plans):
    for plan in plans.values():
        assert plan.navire == "MSE"
        assert verifier_plan(plan) == []


def test_la_centaine_situe_la_cabine_de_l_avant_vers_l_arriere(plans):
    # Recoupé avec le panneau de bord : 71xx à l'avant, 74xx à l'arrière (proue en haut, y croissant).
    for pont in (7, 8):
        y_moyen = {}
        for c in plans[pont].cabines:
            y_moyen.setdefault(c.numero[:2], []).append(c.centre[1])
        centaines = sorted(y_moyen)
        moyennes = [mean(y_moyen[k]) for k in centaines]
        assert moyennes == sorted(moyennes), f"pont {pont} : {dict(zip(centaines, moyennes))}"


def test_cabines_le_long_de_la_coque(plans):
    # Sur le pont 11, les cabines à encoche sont contre la coque, à gauche ou à droite du plan.
    for c in plans[11].cabines:
        contre_la_coque = c.x < 50 or c.x + c.largeur > 280
        assert (c.forme == "encoche") == contre_la_coque, c


def test_hypothese_de_type():
    assert hypothese_type("rectangle", 40, 30) == "interieure"
    assert hypothese_type("encoche", 40, 30) == "exterieure"
    assert hypothese_type("encoche", 67, 50) == "suite"
