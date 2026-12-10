"""Paquets hors ligne : ce que le téléphone télécharge avant d'embarquer."""

import math
import random

import networkx as nx
import pytest
from sqlmodel import Session

from app.config import DOSSIER_DATA
from app.itineraires import UNITES_PAR_METRE
from app.modeles import Reservation
from app.sources import lire_donnees

TYPES_DE_NOEUDS = {"couloir", "porte-cabine", "escalier", "ascenseur", "service", "garage"}
TYPES_D_ARETES = {"couloir", "porte", "escalier", "ascenseur"}


@pytest.fixture(scope="module")
def paquet_navire(client):
    reponse = client.get("/navires/MSE/paquet")
    assert reponse.status_code == 200
    return reponse


@pytest.fixture(scope="module")
def graphe(paquet_navire):
    return paquet_navire.json()["graphe"]


def test_paquet_du_navire(client, paquet_navire):
    paquet = paquet_navire.json()
    assert paquet["format"] == "paquet-navire/1"
    assert paquet_navire.headers["etag"] == f'"{paquet["empreinte"]}"'
    assert paquet_navire.headers["content-encoding"] == "gzip"
    assert len(paquet["cabines"]) == 432
    assert len(paquet["lieux"]) == len(lire_donnees(DOSSIER_DATA / "reel" / "lieux.json"))
    assert len(paquet["garages"]) == 9
    assert len(paquet["ponts"]) == 12
    assert paquet["sources"] == client.get("/sources").json()
    assert "pas une application officielle" in paquet["avertissement"]


def test_pas_de_retelechargement_si_rien_n_a_change(client, paquet_navire):
    etag = paquet_navire.headers["etag"]
    inchange = client.get("/navires/MSE/paquet", headers={"If-None-Match": etag})
    assert inchange.status_code == 304
    assert inchange.content == b""
    assert inchange.headers["etag"] == etag
    assert client.get("/navires/MSE/paquet", headers={"If-None-Match": '"autre"'}).status_code == 200


def test_navire_inconnu(client):
    assert client.get("/navires/XXX/paquet").json()["erreur"]["code"] == "NAVIRE_INCONNU"


def test_graphe_au_format_du_front(graphe, paquet_navire):
    assert graphe["ship"] == "MSE"
    assert graphe["status"] == "brouillon"  # calculé, pas validé par l'exploitant
    assert graphe["source"] == "deduit"
    ids = [n["id"] for n in graphe["nodes"]]
    assert len(ids) == len(set(ids))
    assert {n["kind"] for n in graphe["nodes"]} <= TYPES_DE_NOEUDS
    assert {a["kind"] for a in graphe["edges"]} <= TYPES_D_ARETES
    assert all({a["from"], a["to"]} <= set(ids) for a in graphe["edges"])
    assert all(a["length"] >= 0 for a in graphe["edges"])
    # Sans escalier : tout sauf les escaliers. L'accessibilité réelle (seuils, portes) reste à vérifier.
    assert all(a["stepFree"] == (a["kind"] != "escalier") for a in graphe["edges"])

    # Les points ont les identifiants de GET /itineraire, et tous y sont.
    paquet = paquet_navire.json()
    attendus = (
        {f"cabine:{c['numero']}" for c in paquet["cabines"]}
        | {f"lieu:{l['id']}" for l in paquet["lieux"] if l["x"] is not None}
        | {f"garage:{g['id']}" for g in paquet["garages"]}
    )
    assert attendus <= set(ids)

    reseau = nx.Graph([(a["from"], a["to"]) for a in graphe["edges"]])
    assert nx.is_connected(reseau)
    assert set(reseau) == set(ids)


def test_le_graphe_compact_suit_les_plus_courts_chemins(client, graphe):
    """Comparé au graphe complet (une case tous les 50 cm) : à peine plus long."""
    client.get("/navires/MSE/itineraire", params={"depart": "cabine:7101", "arrivee": "cabine:7102"})
    complet = client.app.state.reseaux["MSE"].graphe
    compact = nx.Graph()
    for a in graphe["edges"]:
        compact.add_edge(a["from"], a["to"], length=a["length"])

    points = sorted(n for n in complet if n[0] in ("cabine", "lieu", "palier", "garage"))
    hasard = random.Random(0)
    rapports = []
    for _ in range(150):
        a, b = hasard.sample(points, 2)
        reference = nx.shortest_path_length(complet, a, b, weight="weight") * UNITES_PAR_METRE
        mesure = nx.shortest_path_length(compact, ":".join(map(str, a)), ":".join(map(str, b)), weight="length")
        rapports.append(mesure / reference)
    assert max(rapports) < 1.2
    assert sum(rapports) / len(rapports) < 1.05


def test_aucun_couloir_ne_traverse_une_cabine(client, graphe):
    noeuds = {n["id"]: n for n in graphe["nodes"]}
    cabines: dict[int, list[dict]] = {}
    for c in client.get("/navires/MSE/cabines").json():
        cabines.setdefault(c["pont"], []).append(c)
    couloirs = [
        (noeuds[a["from"]], noeuds[a["to"]])
        for a in graphe["edges"]
        if noeuds[a["from"]]["kind"] == noeuds[a["to"]]["kind"] == "couloir"
    ]
    assert couloirs
    for a, b in couloirs:
        assert a["deck"] == b["deck"]
        n = max(1, math.ceil(math.dist((a["x"], a["y"]), (b["x"], b["y"]))))
        for k in range(n + 1):
            x, y = a["x"] + (b["x"] - a["x"]) * k / n, a["y"] + (b["y"] - a["y"]) * k / n
            for c in cabines[a["deck"]]:
                dedans = c["x"] + 0.6 < x < c["x"] + c["largeur"] - 0.6 and c["y"] + 0.6 < y < c["y"] + c["hauteur"] - 0.6
                assert not dedans, (a["id"], b["id"], c["numero"])


# --- Paquet du passager ---

GARAGES = [g["id"] for g in lire_donnees(DOSSIER_DATA / "reel" / "garages.json")]


def choisir(client, reservation_id, nombre=1) -> list[str]:
    disponibles = client.get(f"/reservation/{reservation_id}/cabines").json()["cabinesDisponibles"]
    numeros = [c["numero"] for c in disponibles[:nombre]]
    assert client.post(f"/reservation/{reservation_id}/cabines", json={"cabinesChoisies": numeros}).status_code == 200
    return numeros


def index(paquet) -> dict:
    return {(i["depart"], i["arrivee"], i["pmr"]): i for i in paquet["itineraires"]}


@pytest.fixture(scope="module")
def famille(client):
    (numero,) = choisir(client, "FAMILLE-001")
    reponse = client.get("/reservation/FAMILLE-001/paquet")
    assert reponse.status_code == 200
    return numero, reponse


def test_paquet_du_passager(client, famille, paquet_navire):
    numero, reponse = famille
    paquet = reponse.json()
    assert paquet["format"] == "paquet-passager/1"
    assert reponse.headers["etag"] == f'"{paquet["empreinte"]}"'
    assert [c["numero"] for c in paquet["reservation"]["cabines"]] == [numero]
    assert paquet["reservation"]["source"] == "fictif"
    assert paquet["reservation"]["vehicule"] == "voiture"
    assert paquet["navire"] == paquet_navire.json()  # un seul téléchargement pour tout le voyage
    assert "persona" not in reponse.text  # aucune donnée sur la personne


def test_de_la_voiture_a_la_cabine_et_retour_pour_chaque_zone(famille):
    numero, reponse = famille
    trajets = index(reponse.json())
    for garage in GARAGES:
        for pmr in (False, True):
            assert (f"garage:{garage}", f"cabine:{numero}", pmr) in trajets
            assert (f"cabine:{numero}", f"garage:{garage}", pmr) in trajets


def test_vers_chaque_lieu_et_retour(client, famille):
    numero, reponse = famille
    trajets = index(reponse.json())
    lieux = [l["id"] for l in client.get("/navires/MSE/lieux").json() if l["x"] is not None]
    for lieu in lieux:
        for pmr in (False, True):
            assert (f"cabine:{numero}", f"lieu:{lieu}", pmr) in trajets
            assert (f"lieu:{lieu}", f"cabine:{numero}", pmr) in trajets


def test_memes_itineraires_que_l_api(client, famille):
    numero, reponse = famille
    trajets = index(reponse.json())
    for depart, arrivee, pmr in [
        ("garage:5C-5D", f"cabine:{numero}", False),
        (f"cabine:{numero}", "garage:3A-3B", True),
        (f"cabine:{numero}", "lieu:dolce-vita", False),
    ]:
        en_ligne = client.get("/navires/MSE/itineraire", params={"depart": depart, "arrivee": arrivee, "pmr": pmr}).json()
        hors_ligne = trajets[(depart, arrivee, pmr)]
        assert (hors_ligne["distanceM"], hors_ligne["dureeMin"]) == (en_ligne["distanceM"], en_ligne["dureeMin"])
        assert hors_ligne.keys() == en_ligne.keys()  # même forme : le front les affiche de la même façon


def test_jamais_d_escalier_en_pmr(famille):
    _, reponse = famille
    for trajet in reponse.json()["itineraires"]:
        if trajet["pmr"]:
            assert all(e["type"] != "escalier" for e in trajet["etapes"]), (trajet["depart"], trajet["arrivee"])


def test_le_plus_proche_de_chaque_type(client, famille):
    numero, reponse = famille
    proches = reponse.json()["plusProches"][f"cabine:{numero}"]
    accessibles = {f"lieu:{l['id']}" for l in client.get("/navires/MSE/lieux", params={"type": "toilettes"}).json() if l["details"].get("accessibles")}
    assert proches["toilettes"]["pmr"] in accessibles
    attendu = client.get("/navires/MSE/itineraire", params={"depart": f"cabine:{numero}", "arrivee": "type:toilettes"}).json()
    assert proches["toilettes"]["normal"] == attendu["arrivee"]


def test_paquet_inchange_puis_change(client, famille):
    _, reponse = famille
    etag = reponse.headers["etag"]
    assert client.get("/reservation/FAMILLE-001/paquet", headers={"If-None-Match": etag}).status_code == 304
    # Recalculé à l'identique : même empreinte, le téléphone ne retélécharge rien.
    assert client.get("/reservation/FAMILLE-001/paquet").headers["etag"] == etag

    disponibles = client.get("/reservation/FAMILLE-001/cabines").json()["cabinesDisponibles"]
    autre = next(c["numero"] for c in disponibles if c["numero"] != famille[0])
    client.post("/reservation/FAMILLE-001/cabines", json={"cabinesChoisies": [autre]})
    try:
        assert client.get("/reservation/FAMILLE-001/paquet", headers={"If-None-Match": etag}).status_code == 200
    finally:
        client.post("/reservation/FAMILLE-001/cabines", json={"cabinesChoisies": [famille[0]]})


def test_sans_vehicule_pas_de_garage(client):
    (numero,) = choisir(client, "SUITE-001")
    paquet = client.get("/reservation/SUITE-001/paquet").json()
    assert paquet["reservation"]["vehicule"] is None
    assert not any("garage:" in i["depart"] + i["arrivee"] for i in paquet["itineraires"])
    assert (f"cabine:{numero}", "lieu:sortie-pont-3", False) in index(paquet)


def test_entre_les_cabines_d_un_groupe(client):
    a, b = choisir(client, "EXEMPLE-001", 2)
    trajets = index(client.get("/reservation/EXEMPLE-001/paquet").json())
    assert {(f"cabine:{a}", f"cabine:{b}", False), (f"cabine:{b}", f"cabine:{a}", True)} <= trajets.keys()


def test_paquet_des_l_attribution_par_defaut(client):
    """Pas besoin d'avoir changé de cabine : la cabine attribuée d'office suffit."""
    paquet = client.get("/reservation/PMR-001/paquet").json()
    assert paquet["reservation"]["statut"] == "ATTRIBUEE_PAR_DEFAUT"
    assert len(paquet["reservation"]["cabines"]) == 1


def test_paquet_sans_aucune_cabine(client):
    with Session(client.app.state.moteur) as s:
        chien = s.get(Reservation, "CHIEN-001")
        s.add(Reservation(**{**chien.model_dump(), "id": "SANS-CABINE-001"}))
        s.commit()
    erreur = client.get("/reservation/SANS-CABINE-001/paquet")
    assert erreur.status_code == 409
    assert erreur.json()["erreur"]["code"] == "CABINES_NON_CHOISIES"


def test_paquet_d_une_reservation_inconnue(client):
    assert client.get("/reservation/XYZ-999/paquet").json()["erreur"]["code"] == "RESERVATION_INCONNUE"
