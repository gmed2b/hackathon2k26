"""Routes de lecture de l'API."""

from app.config import DOSSIER_DATA
from app.sources import lire_donnees


def test_sante(client):
    assert client.get("/sante").json() == {"statut": "ok"}


def test_navire(client):
    assert client.get("/navires").json() == [{"code": "MSE", "nom": "Mega Serena"}]
    navire = client.get("/navires/mse").json()  # le code n'est pas sensible à la casse
    assert navire["details"]["imo"] == "7907659"


def test_navire_inconnu_au_format_du_contrat(client):
    reponse = client.get("/navires/XYZ")
    assert reponse.status_code == 404
    assert reponse.json()["erreur"]["code"] == "NAVIRE_INCONNU"


def test_ponts(client):
    ponts = client.get("/navires/MSE/ponts").json()
    assert [p["numero"] for p in ponts] == list(range(1, 13))
    avec_plan = {p["numero"]: p["planSvg"] for p in ponts if p["planSvg"]}
    assert avec_plan == {7: "MSE-DECK-7.svg", 8: "MSE-DECK-8.svg", 11: "MSE-DECK-11.svg"}


def test_cabines_d_un_pont_avec_les_cles_du_contrat(client):
    cabines = client.get("/navires/MSE/cabines", params={"pont": 11}).json()
    assert len(cabines) == 42
    cabine = cabines[0]
    for cle in ("numero", "pont", "type", "capacite", "accessiblePMR", "animauxAcceptes", "serrureConnectee"):
        assert cle in cabine
    assert cabine["source"] == "reel"
    assert "type" in cabine["aVerifier"]  # type supposé d'après la forme


def test_cabine_inconnue(client):
    reponse = client.get("/navires/MSE/cabines/6328")
    assert reponse.status_code == 404
    assert reponse.json()["erreur"]["code"] == "CABINE_INCONNUE"


def test_lieux_et_garages(client):
    lieux = client.get("/navires/MSE/lieux").json()
    assert len(lieux) == len(lire_donnees(DOSSIER_DATA / "reel" / "lieux.json"))
    assert all(l["x"] is not None and "position" in l["aVerifier"] for l in lieux)  # placés d'après l'application
    assert {l["details"]["libelle"] for l in lieux if l["id"] == "dolce-vita"} == {"le Dolce Vita"}
    pont_9 = client.get("/navires/MSE/lieux", params={"pont": 9}).json()
    assert "dolce-vita" in {l["id"] for l in pont_9}
    garages = {g["id"]: g for g in client.get("/navires/MSE/garages").json()}
    assert garages["5C-5D"]["escalier"] == "escalier-rouge"


def test_sources(client):
    etats = {e["domaine"]: e for e in client.get("/sources").json()}
    assert etats["cabines"]["statut"] == "reel+fictif"
    assert etats["traversees"]["statut"] == "reel+fictif"
    assert etats["reservations"]["statut"] == "fictif"
    assert etats["affluence"]["statut"] == "vide"


def test_traversees(client):
    traversees = client.get("/navires/MSE/traversees").json()
    assert len(traversees) == 4
    assert all(t["source"] == "reel" and t["champsFictifs"] == ["navire"] for t in traversees)


def test_plans_servis(client):
    reponse = client.get("/plans/MSE-DECK-11.svg")
    assert reponse.status_code == 200
    assert "MSE-DECK-11" in reponse.text


def test_cors_pour_le_front_en_local(client):
    reponse = client.get("/sante", headers={"Origin": "http://localhost:5173"})
    assert reponse.headers["access-control-allow-origin"] == "http://localhost:5173"
    reponse = client.get("/sante", headers={"Origin": "https://exemple.com"})
    assert "access-control-allow-origin" not in reponse.headers
