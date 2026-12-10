"""Itinéraires à bord : de la voiture à la cabine, et retour."""

import pytest

from app.config import DOSSIER_DATA
from app.sources import lire_donnees

GARAGES = lire_donnees(DOSSIER_DATA / "reel" / "garages.json")


def itineraire(client, depart, arrivee, pmr=False):
    return client.get("/navires/MSE/itineraire", params={"depart": depart, "arrivee": arrivee, "pmr": pmr})


def test_de_la_voiture_a_la_cabine(client):
    reponse = itineraire(client, "garage:5C-5D", "cabine:7233")
    assert reponse.status_code == 200
    resultat = reponse.json()
    premiere, montee, derniere = resultat["etapes"]
    assert "escalier rouge" in premiere["texte"] and "même couleur que votre zone" in premiere["texte"]
    assert premiere["distanceM"] is None  # on ne sait pas où est garée la voiture dans la zone
    assert (montee["type"], montee["liaison"], montee["pont"], montee["versPont"]) == ("escalier", "escalier-rouge", 5, 7)
    assert derniere["pont"] == 7 and "cabine 7233" in derniere["texte"]
    assert len(derniere["trace"]) >= 2
    assert {"escalier-rouge", "garage:5C-5D"} <= set(resultat["aVerifier"])
    assert resultat["source"] == "deduit" and resultat["avertissement"]


@pytest.mark.parametrize("garage", GARAGES, ids=[g["id"] for g in GARAGES])
@pytest.mark.parametrize("cabine", ["7101", "7233", "8466", "1163"])
@pytest.mark.parametrize("pmr", [False, True])
def test_on_quitte_le_garage_par_la_couleur_de_sa_zone(client, garage, cabine, pmr):
    """Aller et retour : on ne traverse jamais le garage vers un escalier d'une autre couleur."""
    couleurs = {l["id"]: l["couleur"] for l in client.get("/navires/MSE/liaisons").json()}
    aller = itineraire(client, f"garage:{garage['id']}", f"cabine:{cabine}", pmr).json()["etapes"]
    assert couleurs[next(e for e in aller if e["type"] != "marche")["liaison"]] == garage["couleur"]
    retour = itineraire(client, f"cabine:{cabine}", f"garage:{garage['id']}", pmr).json()["etapes"]
    assert couleurs[next(e for e in reversed(retour) if e["type"] != "marche")["liaison"]] == garage["couleur"]
    assert retour[-1]["texte"].endswith(f"rejoignez votre zone, le garage {garage['id']}.")


def test_mode_pmr_sans_escalier(client):
    etapes = itineraire(client, "garage:5C-5D", "cabine:7233", pmr=True).json()["etapes"]
    assert all(e["type"] != "escalier" for e in etapes)
    assert any(e["type"] == "ascenseur" for e in etapes)


def test_retour_a_la_voiture(client):
    etapes = itineraire(client, "cabine:7233", "garage:5C-5D").json()["etapes"]
    assert etapes[0]["texte"].startswith("Depuis la cabine 7233")
    assert etapes[-1]["texte"] == "Au pont 5, rejoignez votre zone, le garage 5C-5D."


def test_pont_11_en_pmr(client):
    etapes = itineraire(client, "garage:3E-3F", "cabine:1163", pmr=True).json()["etapes"]
    assert any(e["type"] == "ascenseur" and e["versPont"] == 11 for e in etapes)


def test_le_chemin_ne_traverse_aucune_cabine(client):
    cabines = client.get("/navires/MSE/cabines", params={"pont": 7}).json()
    etapes = itineraire(client, "cabine:7101", "cabine:7466").json()["etapes"]
    assert len(etapes) == 1
    points = etapes[0]["trace"][1:-1]  # le premier et le dernier sont les centres des deux cabines
    assert points
    for x, y in points:
        for c in cabines:
            assert not (c["x"] < x < c["x"] + c["largeur"] and c["y"] < y < c["y"] + c["hauteur"]), (x, y, c["numero"])


@pytest.mark.parametrize(
    ("depart", "code", "statut"),
    [("salon:3", "POINT_INVALIDE", 400), ("cabine:9999", "POINT_INCONNU", 404), ("garage:4A-4B", "POINT_INCONNU", 404)],
)
def test_points_refuses(client, depart, code, statut):
    reponse = itineraire(client, depart, "cabine:7233")
    assert reponse.status_code == statut
    assert reponse.json()["erreur"]["code"] == code


def test_pont_11_recale(client):
    pont_11 = next(p for p in client.get("/navires/MSE/ponts").json() if p["numero"] == 11)
    assert pont_11["decalageY"] == -610
    cabines = client.get("/navires/MSE/cabines", params={"pont": 11}).json()
    assert 540 < min(c["y"] for c in cabines) and max(c["y"] + c["hauteur"] for c in cabines) < 930
    assert all("position" in c["aVerifier"] for c in cabines)


def test_liaisons(client):
    liaisons = {l["id"]: l for l in client.get("/navires/MSE/liaisons").json()}
    assert {"escalier-bleu", "escalier-rouge", "escalier-vert", "ascenseur-avant", "ascenseur-milieu", "ascenseur-arriere"} <= set(liaisons)
    assert 11 in liaisons["ascenseur-milieu"]["ponts"]
    assert 4 not in liaisons["escalier-rouge"]["ponts"]
