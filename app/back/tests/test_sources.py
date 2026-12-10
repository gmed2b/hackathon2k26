"""Réel et fictif : l'interrupteur, la fusion champ par champ, et l'import de bout en bout."""

import json
import shutil
import sqlite3

import pytest

from app.config import DOSSIER_DATA
from app.importation.importer import importer
from app.sources import DOMAINES, domaines_fictifs_actifs, fusionner, fusionner_listes


def test_interrupteur():
    assert domaines_fictifs_actifs("toutes") == set(DOMAINES)
    assert domaines_fictifs_actifs("") == set(DOMAINES)
    assert domaines_fictifs_actifs("aucune") == set()
    assert domaines_fictifs_actifs(" Lieux , garages ") == {"lieux", "garages"}
    with pytest.raises(ValueError, match="chenil"):
        domaines_fictifs_actifs("lieux,chenil")


def test_le_reel_l_emporte_et_le_fictif_complete_l_inconnu():
    reel = {"id": "dolce-vita", "nom": "Dolce Vita", "zone": None, "source": "reel", "sources": ["s"], "inconnu": ["position", "horaires"]}
    fictif = {"id": "dolce-vita", "nom": "Faux nom", "position": {"x": 1, "y": 2}, "source": "fictif"}
    resultat = fusionner(reel, fictif)
    assert resultat["nom"] == "Dolce Vita"  # jamais écrasé
    assert resultat["position"] == {"x": 1, "y": 2}
    assert resultat["champsFictifs"] == ["position"]
    assert resultat["inconnu"] == ["horaires"]
    assert resultat["horaires"] is None
    assert resultat["source"] == "reel"


def test_l_hypothese_ne_sert_qu_en_dernier_recours():
    reel = {"numero": "7101", "source": "reel", "inconnu": ["type"], "hypotheses": {"type": "exterieure"}}
    sans_fictif = fusionner(reel, None)
    assert sans_fictif["type"] == "exterieure"
    assert sans_fictif["aVerifier"] == ["type"]
    avec_fictif = fusionner(reel, {"numero": "7101", "type": "suite"})
    assert avec_fictif["type"] == "suite"
    assert avec_fictif["champsFictifs"] == ["type"]
    assert avec_fictif["aVerifier"] == []


def test_element_seulement_fictif():
    resultats = fusionner_listes([], [{"id": "qr-1", "pont": 7}], "id")
    assert resultats[0]["source"] == "fictif"
    assert fusionner_listes([], [{"id": "qr-1"}], "id", garder_fictifs_seuls=False) == []


@pytest.fixture
def donnees_avec_fictif(tmp_path):
    """Copie de data/ avec un fichier fictif d'attributs de cabines."""
    dossier = tmp_path / "data"
    shutil.copytree(DOSSIER_DATA / "plans", dossier / "plans")
    shutil.copytree(DOSSIER_DATA / "reel", dossier / "reel")
    (dossier / "fictif").mkdir()
    (dossier / "fictif" / "cabines-attributs.json").write_text(
        json.dumps(
            {
                "_avertissement": "DONNÉES FICTIVES (test)",
                "donnees": [
                    {"numero": "7101", "capacite": 4, "accessiblePMR": True},
                    {"numero": "9999", "capacite": 2},  # absente des plans : ignorée
                ],
            }
        ),
        encoding="utf-8",
    )
    return dossier


def _cabine(chemin, numero):
    with sqlite3.connect(chemin) as base:
        return base.execute(
            "select capacite, accessible_pmr, source, champs_fictifs from cabine where numero = ?", (numero,)
        ).fetchone()


def test_import_avec_et_sans_fictif(tmp_path, donnees_avec_fictif):
    avec = tmp_path / "avec.db"
    rapport = importer(avec, {"cabines"}, donnees_avec_fictif)
    assert rapport.domaines_fictifs_utilises == ["cabines"]
    assert _cabine(avec, "7101") == (4, 1, "reel", '["capacite", "accessiblePMR"]')
    assert _cabine(avec, "9999") is None

    sans = tmp_path / "sans.db"
    rapport = importer(sans, set(), donnees_avec_fictif)
    assert rapport.domaines_fictifs_utilises == []
    assert _cabine(sans, "7101") == (None, None, "reel", "[]")
