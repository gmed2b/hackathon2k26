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
    """Le SVG du pont 11 est un schéma : l'import le recale sur le plan du chantier."""
    pont_11 = next(p for p in client.get("/navires/MSE/ponts").json() if p["numero"] == 11)
    assert pont_11["recalage"]["y"]["echelle"] < 1  # bloc trop long dans le SVG
    cabines = {c["numero"]: c for c in client.get("/navires/MSE/cabines", params={"pont": 11}).json()}
    assert 560 < min(c["y"] for c in cabines.values()) and max(c["y"] + c["hauteur"] for c in cabines.values()) < 905
    assert all("position" in c["aVerifier"] for c in cabines.values())
    # cabines intérieures placées une par une, au milieu du bloc
    assert (cabines["1169"]["x"], cabines["1169"]["y"]) == (112.6, 775.5)
    # aucune cabine n'en chevauche une autre
    liste = list(cabines.values())
    for i, a in enumerate(liste):
        for b in liste[i + 1:]:
            assert not (a["x"] + 0.5 < b["x"] + b["largeur"] and b["x"] + 0.5 < a["x"] + a["largeur"]
                        and a["y"] + 0.5 < b["y"] + b["hauteur"] and b["y"] + 0.5 < a["y"] + a["hauteur"]), (a["numero"], b["numero"])


def test_altitude_des_ponts(client):
    ponts = {p["numero"]: p for p in client.get("/navires/MSE/ponts").json()}
    assert ponts[7]["altitudeM"] == 19.8 and ponts[11]["altitudeM"] == 30.5
    altitudes = [ponts[n]["altitudeM"] for n in sorted(ponts)]
    assert altitudes == sorted(altitudes)


def test_liaisons(client):
    liaisons = {l["id"]: l for l in client.get("/navires/MSE/liaisons").json()}
    assert {"escalier-bleu", "escalier-rouge", "escalier-vert", "ascenseur-avant", "ascenseur-milieu", "ascenseur-arriere"} <= set(liaisons)
    assert 11 in liaisons["ascenseur-milieu"]["ponts"]
    assert 4 not in liaisons["escalier-rouge"]["ponts"]


# --- Vers un lieu ---

LIEUX = lire_donnees(DOSSIER_DATA / "reel" / "lieux.json")


@pytest.mark.parametrize("pmr", [False, True])
@pytest.mark.parametrize("lieu", LIEUX, ids=[l["id"] for l in LIEUX])
def test_chaque_lieu_est_joignable(client, lieu, pmr):
    reponse = itineraire(client, "cabine:7233", f"lieu:{lieu['id']}", pmr)
    assert reponse.status_code == 200, reponse.json()
    resultat = reponse.json()
    assert resultat["arrivee"] == f"lieu:{lieu['id']}"
    assert resultat["etapes"][-1]["pont"] == lieu["pont"] or resultat["etapes"][-1].get("versPont") == lieu["pont"]
    assert f"lieu:{lieu['id']}" in resultat["aVerifier"]  # position lue sur le plan de l'application
    if pmr:
        assert all(e["type"] != "escalier" for e in resultat["etapes"])


def test_vers_un_restaurant(client):
    etapes = itineraire(client, "cabine:7233", "lieu:dolce-vita").json()["etapes"]
    assert etapes[-1]["texte"].startswith("Au pont 9, rejoignez le Dolce Vita (environ")
    assert any(e["type"] != "marche" and e.get("versPont") == 9 for e in etapes)


def test_le_plus_proche_d_un_type(client):
    choisi = itineraire(client, "cabine:7233", "type:toilettes").json()
    assert choisi["arrivee"].startswith("lieu:toilettes")
    toilettes = [l["id"] for l in LIEUX if l["type"] == "toilettes"]
    durees = {t: itineraire(client, "cabine:7233", f"lieu:{t}").json()["distanceM"] for t in toilettes}
    assert choisi["distanceM"] == min(durees.values())


def test_toilettes_accessibles_en_pmr(client):
    accessibles = {f"lieu:{l['id']}" for l in LIEUX if l["type"] == "toilettes" and l.get("accessibles")}
    for cabine in ("1163", "7101", "8466"):
        resultat = itineraire(client, f"cabine:{cabine}", "type:toilettes", pmr=True).json()
        assert resultat["arrivee"] in accessibles
        assert all(e["type"] != "escalier" for e in resultat["etapes"])


def test_la_sortie_du_garage_par_sa_zone(client):
    """La sortie est à l'arrière du pont 3 : on y descend par le noyau vert, sans traverser le garage."""
    zones = {l["id"]: l["zone"] for l in client.get("/navires/MSE/liaisons").json()}
    for cabine in ("7101", "8466", "1163"):
        etapes = itineraire(client, f"cabine:{cabine}", "lieu:sortie-pont-3").json()["etapes"]
        derniere_descente = next(e for e in reversed(etapes) if e["type"] != "marche")
        assert zones[derniere_descente["liaison"]] == "arriere"


@pytest.mark.parametrize(
    ("depart", "arrivee", "code", "statut"),
    [
        ("type:toilettes", "cabine:7233", "POINT_INVALIDE", 400),  # « le plus proche » n'a de sens qu'à l'arrivée
        ("cabine:7233", "type:piscine", "POINT_INCONNU", 404),
        ("cabine:7233", "lieu:casino", "POINT_INCONNU", 404),
    ],
)
def test_lieux_refuses(client, depart, arrivee, code, statut):
    reponse = itineraire(client, depart, arrivee)
    assert reponse.status_code == statut
    assert reponse.json()["erreur"]["code"] == code


# --- Depuis un point repéré (QR code) ---

QR = lire_donnees(DOSSIER_DATA / "reel" / "qr-codes.json")


def test_points_reperes(client):
    points = client.get("/navires/MSE/qr-codes").json()
    assert len(points) == len(QR) == 34
    assert {p["pont"] for p in points} == {7, 8, 9, 10, 11}
    assert all(p["source"] == "a_verifier" and "nature" in p["aVerifier"] for p in points)
    assert [p["id"] for p in client.get("/navires/MSE/qr-codes", params={"pont": 9}).json()] == ["9A", "9B", "9C", "9D", "9E", "9F"]


@pytest.mark.parametrize("pmr", [False, True])
@pytest.mark.parametrize("point", QR, ids=[q["id"] for q in QR])
def test_depuis_chaque_point(client, point, pmr):
    reponse = itineraire(client, f"qr:{point['id']}", "garage:5C-5D", pmr)
    assert reponse.status_code == 200, reponse.json()
    resultat = reponse.json()
    assert resultat["etapes"][0]["texte"].startswith(f"Depuis le point {point['id']}")
    assert f"qr:{point['id']}" in resultat["aVerifier"]


def test_du_point_scanne_a_la_cabine(client):
    etapes = itineraire(client, "qr:7B", "cabine:7233").json()["etapes"]
    assert len(etapes) == 1 and etapes[0]["pont"] == 7  # même pont : on marche
