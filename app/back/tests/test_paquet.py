"""Paquets hors ligne : ce que le téléphone télécharge avant d'embarquer."""

import math
import random

import networkx as nx
import pytest

from app.config import DOSSIER_DATA
from app.itineraires import UNITES_PAR_METRE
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
