"""Construit la base des réservations à partir des navires publiés (format cf-navire/1).

La base ne garde que ce qui bouge pendant un enregistrement : traversées, réservations, cabines attribuées.
Les cabines (numéro, pont, position, attributs) sont recopiées de la **dernière version publiée** de chaque
navire (modèle + catalogue) : l'atelier reste la seule source de vérité sur les navires.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from shapely.geometry import shape
from sqlmodel import Session, SQLModel, create_engine

from app.config import DOSSIER_DATA
from app.modeles import Affectation, Cabine, Navire, Pont, Reservation, Traversee
from app.navires import depot
from app.navires.modele import texte
from app.sources import charger_domaine

TRANCHES = {"avant": "avant", "milieu": "centre", "arriere": "arriere"}
# Attribut du catalogue → nom du champ dans l'API (GET /reservation/{id}/cabines), tel que listé dans `champsFictifs`.
ATTRIBUTS = {"categorie": "type", "capacite": "capacite", "accessiblePMR": "accessiblePMR",
             "animauxAcceptes": "animauxAcceptes", "serrureConnectee": "serrureConnectee"}


@dataclass
class Rapport:
    navires: dict[str, int] = field(default_factory=dict)  # code → version publiée
    cabines_par_navire: dict[str, dict[int, int]] = field(default_factory=dict)
    traversees: int = 0
    reservations: int = 0
    cabines_prises: int = 0
    domaines_fictifs_utilises: list[str] = field(default_factory=list)
    anomalies: list[str] = field(default_factory=list)


def _cabines(code: str) -> tuple[Navire, list[Pont], list[Cabine]]:
    n = depot.lire_version(code)
    ponts = {p["id"]: p for p in n.collections["level"]}
    navire = Navire(code=code, nom=n.nom, details={"version": n.manifest["version"], "empreinte": n.empreinte(),
                                                   "type": n.manifest["type"], "demo": n.manifest.get("demo", False)})
    lignes_ponts = [Pont(navire_code=code, numero=p["properties"]["ordinal"], usage=p["properties"]["cf"].get("usage"),
                         altitude_m=p["properties"]["cf"]["altitude_m"], source="reel" if p["properties"]["cf"].get("source", {}).get("methode") != "estimee" else "a_verifier",
                         details={"id": p["id"], "nom": texte(p["properties"]["name"])}) for p in ponts.values()]
    cabines = []
    for numero, u in sorted(n.cabines().items()):
        cf = u["properties"]["cf"]
        minx, miny, maxx, maxy = shape(u["geometry"]).bounds
        centre = u["properties"].get("display_point", {}).get("coordinates") or [(minx + maxx) / 2, (miny + maxy) / 2]
        attributs = n.catalogue.get("cabines", {}).get(numero, {})
        fictifs = [ATTRIBUTS[k] for k in ATTRIBUTS if k in attributs] if attributs.get("source") == "fictif" else []
        methode = cf.get("source", {}).get("methode")
        cabines.append(Cabine(
            navire_code=code, numero=numero, pont=ponts[u["properties"]["level_id"]]["properties"]["ordinal"],
            x=round(centre[0], 2), y=round(centre[1], 2), largeur=round(maxx - minx, 2), hauteur=round(maxy - miny, 2),
            forme="polygone", section_plan=TRANCHES.get(cf.get("tranche") or ""),
            type=attributs.get("categorie"), capacite=attributs.get("capacite"), accessible_pmr=attributs.get("accessiblePMR"),
            animaux_acceptes=attributs.get("animauxAcceptes"), serrure_connectee=attributs.get("serrureConnectee"),
            source="reel", a_verifier=["position"] if methode in ("estimee", "interpolee") else [],
            champs_fictifs=fictifs))
    return navire, lignes_ponts, cabines


def importer(chemin_base: Path, actifs: set[str], dossier: Path = DOSSIER_DATA) -> Rapport:
    rapport = Rapport()
    navires, ponts, cabines = [], [], []
    for code in depot.codes():
        if depot.lire_version(code) is None:
            rapport.anomalies.append(f"{code} n'a aucune version publiée : publiez-le depuis l'atelier")
            continue
        nav, pts, cabs = _cabines(code)
        navires.append(nav)
        ponts += pts
        cabines += cabs
        rapport.navires[code] = nav.details["version"]
        rapport.cabines_par_navire[code] = dict(sorted(Counter(c.pont for c in cabs).items()))

    traversees = charger_domaine("traversees", actifs, dossier)
    reservations = charger_domaine("reservations", actifs, dossier)
    occupation = charger_domaine("occupation", actifs, dossier)
    for nom, elements in {"traversees": traversees, "reservations": reservations, "occupation": occupation}.items():
        if any(e["source"] == "fictif" or e["champsFictifs"] for e in elements):
            rapport.domaines_fictifs_utilises.append(nom)

    codes = {n.code for n in navires}
    navire_de = {t["id"]: t.get("navire") for t in traversees}
    numeros = {(c.navire_code, c.numero) for c in cabines}
    traversees = [t for t in traversees if t.get("navire") in codes]
    for r in reservations:
        if navire_de.get(r["traversee"]) not in codes:
            rapport.anomalies.append(f"réservation {r['id']} : la traversée {r['traversee']} n'a pas de navire publié")
    reservations = [r for r in reservations if navire_de.get(r["traversee"]) in codes]

    chemin_base.parent.mkdir(parents=True, exist_ok=True)
    chemin_base.unlink(missing_ok=True)
    moteur = create_engine(f"sqlite:///{chemin_base}")
    SQLModel.metadata.create_all(moteur)
    with Session(moteur) as session:
        session.add_all(navires + ponts + cabines)
        for t in traversees:
            session.add(Traversee(id=t["id"], navire_code=t["navire"], depart=t["depart"], arrivee=t["arrivee"],
                                  date_depart=t["dateDepart"], date_arrivee=t["dateArrivee"], source=t.get("source", "reel"),
                                  sources=t.get("sources", []), a_verifier=t.get("aVerifier", []), champs_fictifs=t.get("champsFictifs", [])))
        for r in reservations:
            session.add(Reservation(
                id=r["id"], traversee_id=r["traversee"], adultes=r["passagers"]["adultes"], enfants=r["passagers"]["enfants"],
                animaux=r["passagers"]["animaux"], mobilite_reduite=r["passagers"]["mobiliteReduite"],
                categorie=r["cabines"]["categorie"], places_par_cabine=r["cabines"]["placesParCabine"], nb_cabines=r["cabines"]["nombre"],
                source=r["source"], details={"persona": r.get("persona"), "vehicule": r.get("vehicule")}))
        prises: dict[str, set[str]] = {}
        for o in occupation:
            code = navire_de.get(o["traversee"])
            for numero in sorted(set(o["cabinesPrises"])):
                if (code, numero) not in numeros:
                    rapport.anomalies.append(f"occupation {o['traversee']} : cabine {numero} absente du navire {code}")
                    continue
                session.add(Affectation(traversee_id=o["traversee"], numero=numero))
                prises.setdefault(o["traversee"], set()).add(numero)
                rapport.cabines_prises += 1
        # Cabines attribuées par défaut : le passager peut les garder ou en choisir d'autres.
        for r in reservations:
            code = navire_de[r["traversee"]]
            for numero in r["cabines"].get("parDefaut", []):
                deja = prises.setdefault(r["traversee"], set())
                if (code, numero) not in numeros or numero in deja:
                    rapport.anomalies.append(f"réservation {r['id']} : cabine par défaut {numero} inconnue ou déjà prise")
                    continue
                session.add(Affectation(traversee_id=r["traversee"], numero=numero, reservation_id=r["id"], par_defaut=True))
                deja.add(numero)
        session.commit()
    moteur.dispose()
    rapport.traversees = len(traversees)
    rapport.reservations = len(reservations)
    return rapport
