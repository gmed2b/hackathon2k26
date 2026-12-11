"""API passagers (/flotte), état du service, CORS."""

import io
import json
import zipfile


def test_sante(client):
    assert client.get("/sante").json() == {"statut": "ok"}


def test_flotte_liste_les_navires_publies(client):
    navires = {n["code"]: n for n in client.get("/flotte").json()}
    assert {"FAC", "MSE"} <= navires.keys()
    assert navires["MSE"]["cabines"] == 432
    assert navires["FAC"]["demo"] is True
    assert [p["ordinal"] for p in navires["MSE"]["ponts"]] == sorted(p["ordinal"] for p in navires["MSE"]["ponts"])


def test_navire_inconnu_au_format_du_contrat(client):
    reponse = client.get("/flotte/XYZ")
    assert reponse.status_code == 404
    assert reponse.json()["erreur"]["code"] == "NAVIRE_INCONNU"


def test_modele_publie_avec_etag(client):
    reponse = client.get("/flotte/FAC")
    assert reponse.status_code == 200
    assert reponse.json()["modele"]["manifest"]["format"] == "cf-navire/1"
    assert client.get("/flotte/FAC", headers={"If-None-Match": reponse.headers["etag"]}).status_code == 304


def test_plan_svg_compatible_gwt(client):
    svg = client.get("/flotte/MSE/plans/pont-7").text
    assert svg.count('data-name="') >= 218  # cabines vendues, plus les cabines numérotées hors vente
    assert 'data-name="7457"' in svg


def test_itineraire_de_la_demo_a_la_fac(client):
    # La démo se joue au R+1 : de la sortie de l'ascenseur (Garage 3A), le couloir jusqu'aux deux cabines voisines.
    for numero in ("8014", "7213"):
        demo = client.get("/flotte/FAC/itineraire", params={"de": "FAC:section:garage-3A", "a": numero}).json()
        assert demo["trouve"] and 15 < demo["longueur_m"] < 22, numero
        assert not any(e["type"] in ("escalier", "ascenseur") for e in demo["etapes"]), numero
    # Depuis le hall du rez-de-chaussée, il faut changer d'étage : l'escalier, ou l'ascenseur en PMR.
    trajet = client.get("/flotte/FAC/itineraire", params={"de": "FAC:repere:QR-RDC-ENTREE", "a": "7213"}).json()
    assert trajet["trouve"] and 50 < trajet["longueur_m"] < 65
    assert any(e["type"] == "escalier" for e in trajet["etapes"])
    pmr = client.get("/flotte/FAC/itineraire", params={"de": "FAC:repere:QR-RDC-ENTREE", "a": "7213", "pmr": True}).json()
    assert any(e["type"] == "ascenseur" for e in pmr["etapes"])
    assert not any(e["type"] == "escalier" for e in pmr["etapes"])


def test_itineraire_depuis_un_qr(client):
    trajet = client.get("/flotte/FAC/itineraire", params={"de": "cfnav://fac-demo/repere/QR-R2-ASC", "a": "8014"}).json()
    assert trajet["trouve"]
    assert trajet["etapes"][-1]["texte"].startswith("Vous êtes arrivé : cabine 8014")


def test_point_inconnu(client):
    assert client.get("/flotte/FAC/itineraire", params={"de": "9999", "a": "7213"}).status_code == 404


def test_paquet_hors_ligne(client):
    reponse = client.get("/flotte/FAC/paquet")
    paquet = reponse.json()
    assert paquet["format"] == "paquet-navire/2"
    assert paquet["graphe"]["format"] == "cf-graphe/1"
    assert client.get("/flotte/FAC/paquet", headers={"If-None-Match": reponse.headers["etag"]}).status_code == 304


def test_repere_et_cabine(client):
    assert client.get("/flotte/FAC/reperes/RDC-ENTREE").json()["lieu"] == "Hall d'accueil"
    cabine = client.get("/flotte/MSE/cabines/7457").json()
    assert cabine["catalogue"]["source"] == "fictif"


def test_export_imdf(client):
    archive = zipfile.ZipFile(io.BytesIO(client.get("/atelier/navires/FAC/export/imdf").content))
    assert {"manifest.json", "address.geojson", "venue.geojson", "level.geojson", "unit.geojson"} <= set(archive.namelist())
    assert json.loads(archive.read("manifest.json"))["version"] == "1.0.0"
    lon, lat = json.loads(archive.read("venue.geojson"))["features"][0]["properties"]["display_point"]["coordinates"]
    assert -180 < lon < 180 and -90 < lat < 90


def test_sources(client):
    etats = {e["domaine"]: e for e in client.get("/sources").json()}
    assert etats["traversees"]["statut"] == "reel+fictif"
    assert etats["reservations"]["statut"] == "fictif"


def test_cors_pour_le_front_en_local(client):
    reponse = client.get("/sante", headers={"Origin": "http://localhost:5173"})
    assert reponse.headers["access-control-allow-origin"] == "http://localhost:5173"
    reponse = client.get("/sante", headers={"Origin": "https://exemple.com"})
    assert "access-control-allow-origin" not in reponse.headers
