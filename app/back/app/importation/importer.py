"""Construit la base SQLite à partir des sources : plans SVG, data/reel/ et data/fictif/.

La base est reconstruite de zéro à chaque import : elle ne contient rien qui ne soit
dans les fichiers sources, et deux imports des mêmes fichiers donnent la même base.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

from sqlmodel import Session, SQLModel, create_engine

from app import circulation, itineraires
from app.config import DOSSIER_DATA
from app.importation.svg import PlanPont, lire_plan, verifier_plan
from app.modeles import (
    Affectation,
    Cabine,
    Garage,
    GrapheCirculation,
    Liaison,
    Lieu,
    Navire,
    Pont,
    Reservation,
    Traversee,
)
from app.sources import (
    DOMAINES,
    charger_domaine,
    fichier_fictif,
    fichiers_reels,
    fusionner_listes,
    lire_donnees,
)

# Surface d'une cabine standard sur les plans (40 × 30 unités).
SURFACE_STANDARD = 40 * 30


@dataclass
class Rapport:
    """Ce que l'import a fait, pour l'afficher et pour les tests."""

    navire: str = ""
    cabines_par_pont: dict[int, int] = field(default_factory=dict)
    lieux: int = 0
    garages: int = 0
    traversees_du_navire: int = 0
    reservations: int = 0
    cabines_prises: int = 0
    domaines_fictifs_utilises: list[str] = field(default_factory=list)
    anomalies: list[str] = field(default_factory=list)
    graphe: tuple[int, int] | None = None  # nœuds et arêtes du graphe de circulation, s'il a été calculé


def hypothese_type(forme: str, largeur: float, hauteur: float) -> str:
    """Type de cabine supposé d'après son dessin, en attendant la vraie liste (statut « à vérifier »).

    - les plus grandes cabines (au moins deux fois la surface standard), aux deux coins avant
      des ponts 7 et 8, sont supposées être des suites ;
    - les cabines dessinées avec une encoche le long de la coque sont supposées avoir un hublot ;
    - les autres sont supposées intérieures.
    """
    if largeur * hauteur >= 2 * SURFACE_STANDARD:
        return "suite"
    return "exterieure" if forme == "encoche" else "interieure"


def recaler(c, recalage: dict | None) -> dict:
    """Rectangle d'une cabine du SVG, corrigé si le plan de son pont l'exige (pont 11).

    `recalage` : une échelle et une origine par axe, et des cabines placées une par une.
    """
    if not recalage:
        return {"x": c.x, "y": c.y, "largeur": c.largeur, "hauteur": c.hauteur}
    if c.numero in recalage.get("cabines", {}):
        return dict(recalage["cabines"][c.numero])
    ax, ay = recalage["x"], recalage["y"]
    return {
        "x": round(ax["origine"] + ax["echelle"] * c.x, 2),
        "y": round(ay["origine"] + ay["echelle"] * c.y, 2),
        "largeur": round(ax["echelle"] * c.largeur, 2),
        "hauteur": round(ay["echelle"] * c.hauteur, 2),
    }


def _cabines_reelles(plan: PlanPont, recalage: dict | None = None) -> list[dict]:
    """Cabines du plan, recalées si le plan du pont l'exige (pont 11)."""
    return [
        {
            "numero": c.numero,
            "pont": c.pont,
            **recaler(c, recalage),
            "forme": c.forme,
            "sectionPlan": c.section_plan,
            "source": "reel",
            "sources": ["plans-svg-mentor"] + (["plan-ga-chantier"] if recalage else []),
            "aVerifier": ["position"] if recalage else [],
            "inconnu": ["type", "capacite", "accessiblePMR", "animauxAcceptes", "serrureConnectee"],
            "hypotheses": {"type": hypothese_type(c.forme, c.largeur, c.hauteur)},
        }
        for c in plan.cabines
    ]


def _position(element: dict) -> tuple[float | None, float | None]:
    position = element.get("position") or {}
    return position.get("x"), position.get("y")


def _etiquettes(element: dict) -> dict:
    return {
        "source": element.get("source", "reel"),
        "sources": element.get("sources", []),
        "a_verifier": element.get("aVerifier", []),
        "champs_fictifs": element.get("champsFictifs", []),
    }


def importer(
    chemin_base: Path, actifs: set[str], dossier: Path = DOSSIER_DATA, graphe_de_circulation: bool = False
) -> Rapport:
    """Reconstruit la base `chemin_base`. `actifs` : domaines dont le fictif est allumé.

    `graphe_de_circulation` : calcule aussi le graphe compact du paquet hors ligne (une dizaine de
    secondes). Sans lui, l'API le calcule à la première demande de paquet.
    """
    rapport = Rapport()

    navire_json = lire_donnees(dossier / "reel" / "navire.json")
    code = navire_json["codePlans"]
    rapport.navire = code

    plans = [lire_plan(chemin) for chemin in fichiers_reels(DOMAINES["cabines"], dossier)]
    for plan in plans:
        if plan.navire != code:
            rapport.anomalies.append(f"{plan.fichier} : navire « {plan.navire} », attendu « {code} »")
        rapport.anomalies += verifier_plan(plan)
    plans_par_pont = {plan.pont: plan for plan in plans}

    ponts = charger_domaine("ponts", actifs, dossier)
    recalages = {p["numero"]: p.get("recalage") for p in ponts}

    # Cabines : la position vient des plans, les attributs du fictif, le type par défaut de la forme.
    cabines_reelles = [c for plan in plans for c in _cabines_reelles(plan, recalages.get(plan.pont))]
    attributs_fictifs: list[dict] = []
    chemin_fictif = fichier_fictif(DOMAINES["cabines"], dossier)
    if "cabines" in actifs and chemin_fictif:
        attributs_fictifs = lire_donnees(chemin_fictif)
    cabines = fusionner_listes(cabines_reelles, attributs_fictifs, "numero", garder_fictifs_seuls=False)

    lieux = charger_domaine("lieux", actifs, dossier)
    garages = charger_domaine("garages", actifs, dossier)
    liaisons = charger_domaine("liaisons", actifs, dossier)
    traversees = charger_domaine("traversees", actifs, dossier)
    reservations = charger_domaine("reservations", actifs, dossier)
    occupation = charger_domaine("occupation", actifs, dossier)

    domaines = {
        "cabines": cabines, "ponts": ponts, "lieux": lieux, "garages": garages, "liaisons": liaisons,
        "traversees": traversees, "reservations": reservations, "occupation": occupation,
    }
    for nom, elements in domaines.items():
        if any(e["source"] == "fictif" or e["champsFictifs"] for e in elements):
            rapport.domaines_fictifs_utilises.append(nom)

    # Une réservation n'a de sens que sur une traversée de ce navire.
    traversees_du_navire = {t["id"] for t in traversees if t.get("navire") == code}
    numeros_cabines = {c["numero"] for c in cabines}
    for r in reservations:
        if r["traversee"] not in traversees_du_navire:
            rapport.anomalies.append(f"réservation {r['id']} : la traversée {r['traversee']} n'est pas assurée par {code}")
    reservations = [r for r in reservations if r["traversee"] in traversees_du_navire]
    occupation = [o for o in occupation if o["traversee"] in traversees_du_navire]
    for o in occupation:
        inconnues = sorted(set(o["cabinesPrises"]) - numeros_cabines)
        if inconnues:
            rapport.anomalies.append(f"occupation {o['traversee']} : cabines inconnues {', '.join(inconnues)}")

    chemin_base.parent.mkdir(parents=True, exist_ok=True)
    chemin_base.unlink(missing_ok=True)
    moteur = create_engine(f"sqlite:///{chemin_base}")
    SQLModel.metadata.create_all(moteur)

    with Session(moteur) as session:
        session.add(Navire(code=code, nom=navire_json["nom"], details=navire_json))

        for p in ponts:
            plan = plans_par_pont.get(p["numero"])
            session.add(
                Pont(
                    navire_code=code,
                    numero=p["numero"],
                    usage=p.get("usage"),
                    plan_svg=plan.fichier if plan else None,
                    largeur_plan=plan.largeur if plan else None,
                    hauteur_plan=plan.hauteur if plan else None,
                    altitude_m=p.get("altitudeM"),
                    recalage=p.get("recalage") or {},
                    details={
                        k: v
                        for k, v in p.items()
                        if k in ("cabines", "lieux", "garages", "remarque", "cabinesPassagersPlanChantier", "metresDeVoiesVoitures", "metresDeVoiesRemorques")
                    },
                    **_etiquettes(p),
                )
            )

        for c in cabines:
            session.add(
                Cabine(
                    navire_code=code,
                    numero=c["numero"],
                    pont=c["pont"],
                    x=c["x"],
                    y=c["y"],
                    largeur=c["largeur"],
                    hauteur=c["hauteur"],
                    forme=c["forme"],
                    section_plan=c.get("sectionPlan"),
                    type=c.get("type"),
                    capacite=c.get("capacite"),
                    accessible_pmr=c.get("accessiblePMR"),
                    animaux_acceptes=c.get("animauxAcceptes"),
                    serrure_connectee=c.get("serrureConnectee"),
                    source=c["source"],
                    a_verifier=c["aVerifier"],
                    champs_fictifs=c["champsFictifs"],
                )
            )

        colonnes_lieu = {"id", "nom", "type", "pont", "zone", "description", "position", "horaires"}
        for l in lieux:
            x, y = _position(l)
            session.add(
                Lieu(
                    navire_code=code,
                    id=l["id"],
                    nom=l["nom"],
                    type=l.get("type"),
                    pont=l["pont"],
                    zone=l.get("zone"),
                    description=l.get("description"),
                    x=x,
                    y=y,
                    horaires=l.get("horaires"),
                    details={k: v for k, v in l.items() if k not in colonnes_lieu and k not in ("source", "sources", "aVerifier", "champsFictifs", "inconnu")},
                    **_etiquettes(l),
                )
            )

        for g in garages:
            x, y = _position(g)
            etendue = g.get("etendue") or {}
            session.add(
                Garage(
                    navire_code=code,
                    id=g["id"],
                    pont=g["pont"],
                    couleur=g["couleur"],
                    pictogramme=g["pictogramme"],
                    zone=g["zone"],
                    escalier=g["escalier"],
                    x=x,
                    y=y,
                    y_min=etendue.get("yMin"),
                    y_max=etendue.get("yMax"),
                    **_etiquettes(g),
                )
            )

        colonnes_liaison = {"id", "type", "nom", "couleur", "zone", "position", "ponts"}
        for l in liaisons:
            x, y = _position(l)
            session.add(
                Liaison(
                    navire_code=code,
                    id=l["id"],
                    type=l["type"],
                    nom=l["nom"],
                    couleur=l.get("couleur"),
                    zone=l.get("zone"),
                    x=x,
                    y=y,
                    ponts=l.get("ponts") or [],
                    details={k: v for k, v in l.items() if k not in colonnes_liaison and k not in ("source", "sources", "aVerifier", "champsFictifs", "inconnu")},
                    **_etiquettes(l),
                )
            )

        for t in traversees:
            session.add(
                Traversee(
                    id=t["id"],
                    navire_code=t.get("navire"),
                    depart=t["depart"],
                    arrivee=t["arrivee"],
                    date_depart=t["dateDepart"],
                    date_arrivee=t["dateArrivee"],
                    **_etiquettes(t),
                )
            )

        for r in reservations:
            session.add(
                Reservation(
                    id=r["id"],
                    traversee_id=r["traversee"],
                    adultes=r["passagers"]["adultes"],
                    enfants=r["passagers"]["enfants"],
                    animaux=r["passagers"]["animaux"],
                    mobilite_reduite=r["passagers"]["mobiliteReduite"],
                    categorie=r["cabines"]["categorie"],
                    places_par_cabine=r["cabines"]["placesParCabine"],
                    nb_cabines=r["cabines"]["nombre"],
                    source=r["source"],
                    details={"persona": r.get("persona"), "vehicule": r.get("vehicule")},
                )
            )

        prises: dict[str, set[str]] = {}
        for o in occupation:
            for numero in sorted(set(o["cabinesPrises"]) & numeros_cabines):
                session.add(Affectation(traversee_id=o["traversee"], numero=numero))
                prises.setdefault(o["traversee"], set()).add(numero)
                rapport.cabines_prises += 1

        # Cabines attribuées par défaut : le passager peut les garder ou en choisir d'autres.
        for r in reservations:
            for numero in r["cabines"].get("parDefaut", []):
                deja = prises.setdefault(r["traversee"], set())
                if numero not in numeros_cabines or numero in deja:
                    rapport.anomalies.append(f"réservation {r['id']} : cabine par défaut {numero} inconnue ou déjà prise")
                    continue
                session.add(Affectation(traversee_id=r["traversee"], numero=numero, reservation_id=r["id"], par_defaut=True))
                deja.add(numero)

        session.commit()

    if graphe_de_circulation:
        with Session(moteur) as session:
            graphe = circulation.graphe_de_circulation(itineraires.construire_reseau(session, code), code)
            session.add(GrapheCirculation(navire_code=code, graphe=graphe))
            session.commit()
        rapport.graphe = (len(graphe["nodes"]), len(graphe["edges"]))

    moteur.dispose()
    rapport.cabines_par_pont = dict(sorted(Counter(c["pont"] for c in cabines).items()))
    rapport.lieux = len(lieux)
    rapport.garages = len(garages)
    rapport.traversees_du_navire = len(traversees_du_navire)
    rapport.reservations = len(reservations)
    return rapport
