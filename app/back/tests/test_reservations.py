"""API simulée du choix de cabine : docs/contrat-api.md, sections 1 à 3."""

import json

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, create_engine

from app import reservations as logique
from app.config import DOSSIER_DATA
from app.importation.importer import importer
from app.main import creer_app
from app.modeles import Cabine, Reservation
from app.sources import DOMAINES

TRAVERSEE = "TLN-BIA-2026-12-12"


@pytest.fixture
def base(tmp_path):
    chemin = tmp_path / "navire.db"
    importer(chemin, set(DOMAINES))
    return chemin


@pytest.fixture
def client(base):
    with TestClient(creer_app(base)) as c:
        yield c


def prises_par_d_autres() -> set[str]:
    occupation = json.loads((DOSSIER_DATA / "fictif" / "occupation.json").read_text(encoding="utf-8"))["donnees"]
    return set(next(o["cabinesPrises"] for o in occupation if o["traversee"] == TRAVERSEE))


def par_defaut(reservation_id) -> list[str]:
    resas = json.loads((DOSSIER_DATA / "fictif" / "reservations.json").read_text(encoding="utf-8"))["donnees"]
    return next(r["cabines"]["parDefaut"] for r in resas if r["id"] == reservation_id)


def disponibles(client, reservation_id) -> list[dict]:
    return client.get(f"/reservation/{reservation_id}/cabines").json()["cabinesDisponibles"]


def choisir(client, reservation_id, numeros):
    return client.post(f"/reservation/{reservation_id}/cabines", json={"cabinesChoisies": numeros})


def test_lecture_au_format_du_contrat(client):
    reponse = client.get("/reservation/FAMILLE-001/cabines").json()
    assert reponse["reservationId"] == "FAMILLE-001"
    assert reponse["navire"] == "Mega Serena"
    assert reponse["passagers"] == {"adultes": 2, "enfants": 2, "animaux": 0, "mobiliteReduite": False}
    assert reponse["nbCabinesAChoisir"] == 1
    assert reponse["traversee"]["id"] == TRAVERSEE
    assert reponse["source"] == "fictif"
    assert reponse["vehicule"] == "voiture"
    assert client.get("/reservation/SUITE-001/cabines").json()["vehicule"] is None


def test_une_cabine_attribuee_par_defaut(client):
    """Comme sur le site réel : une cabine est attribuée d'office, le passager la garde ou la change."""
    (defaut,) = par_defaut("FAMILLE-001")
    lecture = client.get("/reservation/FAMILLE-001/cabines").json()
    assert lecture["statut"] == "ATTRIBUEE_PAR_DEFAUT"
    assert [c["numero"] for c in lecture["cabinesChoisies"]] == [defaut]
    assert defaut in {c["numero"] for c in lecture["cabinesDisponibles"]}  # il peut la garder

    assert choisir(client, "FAMILLE-001", [defaut]).status_code == 200
    lecture = client.get("/reservation/FAMILLE-001/cabines").json()
    assert lecture["statut"] == "CONFIRMEE"
    assert [c["numero"] for c in lecture["cabinesChoisies"]] == [defaut]


def test_la_cabine_par_defaut_d_un_autre_n_est_pas_proposee(client):
    for reservation_id in ("EXEMPLE-001", "PMR-001", "CHIEN-001", "SUITE-001"):
        assert not set(par_defaut("FAMILLE-001")) & {c["numero"] for c in disponibles(client, reservation_id)}


def test_seulement_la_categorie_payee_libre_et_assez_grande(client):
    cabines = disponibles(client, "FAMILLE-001")
    assert len(cabines) >= 4
    prises = prises_par_d_autres()
    for c in cabines:
        assert c["type"] == "exterieure"
        assert c["capacite"] >= 4
        assert c["numero"] not in prises


def test_pmr_et_chien(client):
    assert all(c["accessiblePMR"] for c in disponibles(client, "PMR-001"))
    assert all(c["animauxAcceptes"] for c in disponibles(client, "CHIEN-001"))


def test_reservation_inconnue(client):
    reponse = client.get("/reservation/XYZ-999/cabines")
    assert reponse.status_code == 404
    assert reponse.json()["erreur"]["code"] == "RESERVATION_INCONNUE"


def test_choix_valide_puis_modifie(client):
    premiere, seconde = (c["numero"] for c in disponibles(client, "FAMILLE-001")[:2])

    reponse = choisir(client, "FAMILLE-001", [premiere])
    assert reponse.status_code == 200
    assert reponse.json()["statut"] == "CONFIRMEE"
    assert [c["numero"] for c in reponse.json()["cabinesChoisies"]] == [premiere]

    lecture = client.get("/reservation/FAMILLE-001/cabines").json()
    assert [c["numero"] for c in lecture["cabinesChoisies"]] == [premiere]
    assert premiere in {c["numero"] for c in lecture["cabinesDisponibles"]}  # son propre choix reste proposé

    assert choisir(client, "FAMILLE-001", [seconde]).status_code == 200
    lecture = client.get("/reservation/FAMILLE-001/cabines").json()
    assert [c["numero"] for c in lecture["cabinesChoisies"]] == [seconde]


def test_deux_cabines_pour_l_exemple_du_contrat(client):
    numeros = [c["numero"] for c in disponibles(client, "EXEMPLE-001")[:2]]
    assert choisir(client, "EXEMPLE-001", numeros).status_code == 200


@pytest.mark.parametrize(
    ("numeros", "code"),
    [
        ([], "NOMBRE_CABINES_INCORRECT"),
        (["A", "B"], "NOMBRE_CABINES_INCORRECT"),
        (["A", "A"], "CABINE_EN_DOUBLE"),
    ],
)
def test_erreurs_400(client, numeros, code):
    reponse = choisir(client, "FAMILLE-001", numeros)
    assert reponse.status_code == 400
    assert reponse.json()["erreur"]["code"] == code


def test_corps_mal_forme(client):
    reponse = client.post("/reservation/FAMILLE-001/cabines", json={"cabines": "7101"})
    assert reponse.status_code == 400
    assert reponse.json()["erreur"]["code"] == "REQUETE_INVALIDE"


def test_cabine_prise_par_un_autre_passager(client):
    deja_prise = sorted(prises_par_d_autres())[0]
    reponse = choisir(client, "FAMILLE-001", [deja_prise])
    assert reponse.status_code == 409
    assert reponse.json()["erreur"] == {
        "code": "CABINE_INDISPONIBLE",
        "message": f"La cabine {deja_prise} n'est pas disponible pour cette réservation.",
        "details": {"cabines": [deja_prise]},
    }


def test_cabine_hors_categorie(client):
    interieure = disponibles(client, "EXEMPLE-001")[0]["numero"]
    assert choisir(client, "FAMILLE-001", [interieure]).status_code == 409


def test_deux_familles_ne_peuvent_pas_avoir_la_meme_cabine(client, base):
    # Une seconde réservation identique à FAMILLE-001, sur la même traversée.
    with Session(create_engine(f"sqlite:///{base}")) as s:
        famille = s.get(Reservation, "FAMILLE-001")
        s.add(Reservation(**{**famille.model_dump(), "id": "FAMILLE-002"}))
        s.commit()

    seconde = client.get("/reservation/FAMILLE-002/cabines").json()
    assert (seconde["statut"], seconde["cabinesChoisies"]) == ("A_CHOISIR", [])
    assert par_defaut("FAMILLE-001")[0] not in {c["numero"] for c in seconde["cabinesDisponibles"]}

    cabine = disponibles(client, "FAMILLE-001")[0]["numero"]
    assert choisir(client, "FAMILLE-001", [cabine]).status_code == 200
    assert cabine not in {c["numero"] for c in disponibles(client, "FAMILLE-002")}
    assert choisir(client, "FAMILLE-002", [cabine]).status_code == 409


def test_la_base_refuse_meme_si_la_verification_est_depassee(client, monkeypatch):
    """Deux validations simultanées : la vérification passe pour les deux, la clé de la table tranche."""
    deja_prise = sorted(prises_par_d_autres())[0]

    def verification_perimee(s, reservation, traversee):
        return [s.get(Cabine, (traversee.navire_code, deja_prise))]

    monkeypatch.setattr(logique, "cabines_disponibles", verification_perimee)
    reponse = choisir(client, "FAMILLE-001", [deja_prise])
    assert reponse.status_code == 409
    assert reponse.json()["erreur"]["details"] == {"cabines": [deja_prise]}
