"""Générateur de données fictives : reproductible, étiqueté, cohérent avec l'API."""

import json
import shutil

import pytest

from app.config import DOSSIER_DATA
from app.importation.importer import hypothese_type
from app.importation.svg import lire_plan
from scripts.generer_fictif import AVERTISSEMENT, LIBRES_MINIMUM, compatible, generer

FICHIERS = ("cabines-attributs.json", "traversees.json", "reservations.json", "occupation.json")


@pytest.fixture
def dossier(tmp_path):
    d = tmp_path / "data"
    shutil.copytree(DOSSIER_DATA / "plans", d / "plans")
    shutil.copytree(DOSSIER_DATA / "reel", d / "reel")
    return d


def lire(dossier, nom):
    return json.loads((dossier / "fictif" / nom).read_text(encoding="utf-8"))


def test_deux_generations_identiques_et_identiques_au_depot(dossier):
    generer(dossier)
    premiere = {f: (dossier / "fictif" / f).read_bytes() for f in FICHIERS}
    generer(dossier)
    assert premiere == {f: (dossier / "fictif" / f).read_bytes() for f in FICHIERS}
    # Les fichiers versionnés sont bien ceux du générateur : personne ne les a retouchés à la main.
    assert premiere == {f: (DOSSIER_DATA / "fictif" / f).read_bytes() for f in FICHIERS}


def test_chaque_fichier_est_etiquete(dossier):
    generer(dossier)
    for f in FICHIERS:
        assert lire(dossier, f)["_avertissement"] == AVERTISSEMENT


def test_chaque_reservation_a_le_choix(dossier):
    generer(dossier)
    cabines = [c for p in (lire_plan(f) for f in (dossier / "plans").glob("*-DECK-*.svg")) for c in p.cabines]
    types = {c.numero: hypothese_type(c.forme, c.largeur, c.hauteur) for c in cabines}
    attributs = {a["numero"]: a for a in lire(dossier, "cabines-attributs.json")["donnees"]}
    assert set(attributs) == set(types)
    prises = {o["traversee"]: set(o["cabinesPrises"]) for o in lire(dossier, "occupation.json")["donnees"]}
    for r in lire(dossier, "reservations.json")["donnees"]:
        libres = [n for n, a in attributs.items() if compatible(r, a, types[n]) and n not in prises[r["traversee"]]]
        assert len(libres) >= LIBRES_MINIMUM, r["id"]


def test_cabines_attribuees_par_defaut(dossier):
    """Compatibles, libres, et jamais la même pour deux réservations : comme si le passager l'avait choisie."""
    generer(dossier)
    cabines = [c for p in (lire_plan(f) for f in (dossier / "plans").glob("*-DECK-*.svg")) for c in p.cabines]
    types = {c.numero: hypothese_type(c.forme, c.largeur, c.hauteur) for c in cabines}
    attributs = {a["numero"]: a for a in lire(dossier, "cabines-attributs.json")["donnees"]}
    prises = {o["traversee"]: set(o["cabinesPrises"]) for o in lire(dossier, "occupation.json")["donnees"]}
    resas = lire(dossier, "reservations.json")["donnees"]
    toutes = [n for r in resas for n in r["cabines"]["parDefaut"]]
    assert len(toutes) == len(set(toutes))
    for r in resas:
        assert len(r["cabines"]["parDefaut"]) == r["cabines"]["nombre"], r["id"]
        for n in r["cabines"]["parDefaut"]:
            assert compatible(r, attributs[n], types[n]) and n not in prises[r["traversee"]], (r["id"], n)
        autres = set(toutes) - set(r["cabines"]["parDefaut"])
        libres = [n for n, a in attributs.items() if compatible(r, a, types[n]) and n not in prises[r["traversee"]] | autres]
        assert len(libres) >= LIBRES_MINIMUM, r["id"]  # il reste le choix, même après les attributions des autres
