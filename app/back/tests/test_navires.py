"""Modèle cf-navire/1 : contrôles, graphe, itinéraires, cale (brouillon → publication → fermetures)."""

import shutil

import pytest
from fastapi.testclient import TestClient

from app.main import creer_app
from app.navires import depot, graphe, itineraire, validation


@pytest.mark.parametrize("code", ["FAC", "MSE"])
def test_les_brouillons_du_depot_passent_les_controles(code):
    resume = validation.resume(validation.controler(depot.lire_brouillon(code)))
    assert resume["erreur"] == 0


def test_le_graphe_se_calcule_vite_et_d_un_seul_tenant_pour_le_public():
    n = depot.lire_brouillon("MSE")
    reseau = graphe.construire(n)
    garage = reseau.noeud_de["MSE:section:garage-5C-5D"]
    for numero in ("7457", "8466", "1175"):
        trajet = itineraire.calculer(n, reseau, "MSE:section:garage-5C-5D", numero)
        assert trajet["trouve"], numero
    assert garage in reseau.graphe


def test_pmr_sans_escalier_et_panne_d_ascenseur():
    # Du hall du rez-de-chaussée à la cabine 7213 (R+1) : seul l'ascenseur est sans marche.
    n = depot.lire_brouillon("FAC")
    normal = itineraire.calculer(n, graphe.construire(n), "FAC:repere:QR-RDC-ENTREE", "7213", pmr=True)
    assert normal["trouve"]
    sans_ascenseur = itineraire.calculer(n, graphe.construire(n, {"FAC:relationship:ascenseur"}), "FAC:repere:QR-RDC-ENTREE", "7213", pmr=True)
    assert not sans_ascenseur["trouve"]


def test_controle_detecte_une_reference_cassee():
    n = depot.lire_brouillon("FAC")
    porte = n.collections["opening"][0]
    porte["properties"]["cf"]["unites"] = ["FAC:unit:nexiste-pas", "exterieur"]
    problemes = validation.controler(n, avec_graphe=False)
    assert any(p.regle == "reference" and p.feature == porte["id"] for p in problemes)


@pytest.fixture
def cale(tmp_path, monkeypatch, base_importee):
    """Un dossier de navires jetable (copie de la fac), pour écrire sans toucher au dépôt."""
    shutil.copytree(depot.racine() / "FAC", tmp_path / "FAC", ignore=shutil.ignore_patterns("exploitation.json"))
    shutil.copytree(depot.racine() / "schema", tmp_path / "schema")
    monkeypatch.setenv("NAVIRES", str(tmp_path))
    monkeypatch.delenv("CALE_JETON", raising=False)
    with TestClient(creer_app(base_importee)) as c:
        yield c


def test_cycle_brouillon_publication(cale):
    versions_avant = len(cale.get("/cale/navires/FAC/versions").json())
    feature = cale.get("/cale/navires/FAC/brouillon").json()["modele"]["unit"]["features"][0]
    feature["properties"]["name"] = {"fr": "Salle renommée"}
    assert cale.put(f"/cale/navires/FAC/features/{feature['id']}", json=feature).json()["problemes"] == []
    assert feature["id"] in cale.get("/cale/navires/FAC/differences").json()["modifies"]
    publication = cale.post("/cale/navires/FAC/publier", json={"note": "test"}, headers={"X-Auteur": "test"})
    assert publication.status_code == 200 and publication.json()["numero"] == versions_avant + 1
    assert cale.post("/cale/navires/FAC/publier", json={}).json()["erreur"]["code"] == "RIEN_A_PUBLIER"


def test_une_version_manquante_n_est_jamais_ecrasee(cale, tmp_path):
    """Avec un trou dans la suite (v0002 retirée), la publication prend le numéro suivant le plus grand."""
    dossier = tmp_path / "FAC" / "versions"
    fichiers = sorted(dossier.glob("v*.json"))
    assert len(fichiers) >= 2
    dernier = fichiers[-1].read_bytes()
    fichiers[0].unlink()
    feature = cale.get("/cale/navires/FAC/brouillon").json()["modele"]["unit"]["features"][0]
    feature["properties"]["name"] = {"fr": "Salle renommée"}
    cale.put(f"/cale/navires/FAC/features/{feature['id']}", json=feature)
    publication = cale.post("/cale/navires/FAC/publier", json={"note": "test"})
    assert publication.status_code == 200 and publication.json()["numero"] == int(fichiers[-1].stem[1:]) + 1
    assert fichiers[-1].read_bytes() == dernier


def test_une_erreur_bloque_la_publication(cale):
    porte = cale.get("/cale/navires/FAC/brouillon").json()["modele"]["opening"]["features"][0]
    porte["properties"]["level_id"] = "FAC:level:inconnu"
    cale.put(f"/cale/navires/FAC/features/{porte['id']}", json=porte)
    reponse = cale.post("/cale/navires/FAC/publier", json={})
    assert reponse.status_code == 409 and reponse.json()["erreur"]["code"] == "CONTROLES_EN_ERREUR"


def test_fermeture_change_l_itineraire(cale):
    assert cale.post("/cale/navires/FAC/fermetures", json={"id": "FAC:relationship:ascenseur", "motif": "Panne"}).status_code == 201
    pmr = cale.get("/flotte/FAC/itineraire", params={"de": "FAC:repere:QR-RDC-ENTREE", "a": "7213", "pmr": True}).json()
    assert pmr["trouve"] is False
    assert cale.delete("/cale/navires/FAC/fermetures/FAC:relationship:ascenseur").status_code == 200


def test_navire_jumeau(cale):
    reponse = cale.post("/cale/navires", json={"code": "FAB", "nom": "Fac bis", "modele_de": "FAC"})
    assert reponse.status_code == 201
    copie = cale.get("/cale/navires/FAB/brouillon").json()["modele"]
    assert all(f["id"].startswith("FAB:") for f in copie["unit"]["features"])
    assert cale.post("/cale/navires", json={"code": "FAB"}).status_code == 409


def test_jeton_obligatoire_quand_il_est_defini(cale, monkeypatch):
    monkeypatch.setenv("CALE_JETON", "secret-de-test")
    assert cale.get("/cale/navires").status_code == 401
    assert cale.get("/cale/navires", headers={"Authorization": "Bearer secret-de-test"}).status_code == 200
