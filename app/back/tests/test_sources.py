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
    assert domaines_fictifs_actifs(" Reservations , occupation ") == {"reservations", "occupation"}
    with pytest.raises(ValueError, match="chenil"):
        domaines_fictifs_actifs("reservations,chenil")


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
