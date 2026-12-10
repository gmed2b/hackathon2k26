"""Génère les données fictives de data/fictif/ (voir DONNEES-FICTIVES.md).

Lancer depuis app/back :  uv run python -m scripts.generer_fictif [--taux-occupation 0.6]
Puis reconstruire la base : uv run python -m app.importation

Tout est tiré avec une graine fixe : deux générations donnent exactement les mêmes fichiers,
et tout le monde travaille avec la même cabine 7023. Chaque fichier commence par un
avertissement et décrit les règles qui l'ont produit.
"""

from __future__ import annotations

import argparse
import json
import random
from collections import Counter
from pathlib import Path

from app.config import DOSSIER_DATA
from app.importation.importer import hypothese_type
from app.importation.svg import CabineSvg, lire_plan

GRAINE = 2026
NAVIRE = "MSE"
AVERTISSEMENT = "DONNÉES FICTIVES inventées pour la démo du hackathon. Elles ne décrivent pas le vrai Mega Serena."
TRAVERSEE_DEMO = "TLN-BIA-2026-12-12"  # Toulon 12/12 17:00 -> Bastia 13/12 09:00 : une traversée de nuit
LIBRES_MINIMUM = 4  # cabines compatibles laissées libres pour chaque réservation de démonstration
CABINES_CHIEN = 12


def _ecrire(chemin: Path, regles: list[str], donnees: list[dict]) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    contenu = {"_avertissement": AVERTISSEMENT, "_regles": regles, "donnees": donnees}
    chemin.write_text(json.dumps(contenu, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def attributs_cabines(cabines: list[CabineSvg], hauteur_plan: float, rng: random.Random) -> list[dict]:
    types = {c.numero: hypothese_type(c.forme, c.largeur, c.hauteur) for c in cabines}
    milieu = hauteur_plan / 2

    # PMR : les cabines intérieures les plus proches du milieu du navire (escalier rouge, réception).
    pmr: set[str] = set()
    for pont in sorted({c.pont for c in cabines}):
        interieures = [c for c in cabines if c.pont == pont and types[c.numero] == "interieure"]
        interieures.sort(key=lambda c: (abs(c.centre[1] - milieu), c.numero))
        pmr |= {c.numero for c in interieures[: 2 if pont == 11 else 3]}

    # Chien : un bloc de cabines à l'arrière du pont 7, qui a une zone hygiène animaux.
    arriere_pont_7 = sorted((c.numero for c in cabines if c.numero.startswith("74")), reverse=True)
    chiens = set(arriere_pont_7[:CABINES_CHIEN])

    attributs = []
    for c in sorted(cabines, key=lambda c: c.numero):
        type_ = types[c.numero]
        if type_ == "suite":
            capacite = 3
        elif c.numero in pmr:
            capacite = 2
        else:
            capacite = 4 if rng.random() < 0.7 else 2
        attributs.append(
            {
                "numero": c.numero,
                "capacite": capacite,
                "accessiblePMR": c.numero in pmr,
                "animauxAcceptes": c.numero in chiens,
                "serrureConnectee": c.pont == 11 or type_ == "suite",
            }
        )
    return attributs


def reservations(attributs: list[dict], types: dict[str, str]) -> list[dict]:
    chiens = [a["numero"] for a in attributs if a["animauxAcceptes"]]
    categorie_chien = Counter(types[n] for n in chiens).most_common(1)[0][0]

    def reservation(id_, persona, adultes, enfants, categorie, places, nombre, animaux=0, pmr=False, vehicule="voiture"):
        return {
            "id": id_,
            "persona": persona,
            "traversee": TRAVERSEE_DEMO,
            "passagers": {"adultes": adultes, "enfants": enfants, "animaux": animaux, "mobiliteReduite": pmr},
            "cabines": {"categorie": categorie, "placesParCabine": places, "nombre": nombre},
            "vehicule": vehicule,
        }

    return [
        reservation("EXEMPLE-001", "Groupe de l'exemple du contrat d'API : deux cabines à choisir", 4, 2, "interieure", 4, 2),
        reservation("FAMILLE-001", "Famille en voiture, traversée de nuit (persona principal)", 2, 2, "exterieure", 4, 1),
        reservation("PMR-001", "Couple dont une personne à mobilité réduite", 2, 0, "interieure", 2, 1, pmr=True),
        reservation("CHIEN-001", "Couple qui voyage avec son chien", 2, 0, categorie_chien, 2, 1, animaux=1),
        reservation("SUITE-001", "Couple en suite, sans véhicule", 2, 0, "suite", 2, 1, vehicule=None),
    ]


def compatible(reservation: dict, attribut: dict, type_: str) -> bool:
    """Même règle que l'API : catégorie payée, assez de places, PMR et chien si besoin."""
    passagers, cabines = reservation["passagers"], reservation["cabines"]
    return (
        type_ == cabines["categorie"]
        and attribut["capacite"] >= cabines["placesParCabine"]
        and (not passagers["mobiliteReduite"] or attribut["accessiblePMR"])
        and (passagers["animaux"] == 0 or attribut["animauxAcceptes"])
    )


def occupation(
    traversees: list[str], attributs: list[dict], types: dict[str, str], resas: list[dict], taux: float, rng: random.Random
) -> list[dict]:
    numeros = [a["numero"] for a in attributs]
    index = {a["numero"]: a for a in attributs}
    resultat = []
    for traversee in traversees:
        prises = {n for n in numeros if rng.random() < taux}
        for r in (r for r in resas if r["traversee"] == traversee):
            compatibles = [n for n in numeros if compatible(r, index[n], types[n])]
            libres = sum(1 for n in compatibles if n not in prises)
            minimum = max(LIBRES_MINIMUM, 2 * r["cabines"]["nombre"])
            a_liberer = [n for n in compatibles if n in prises][: max(0, minimum - libres)]
            prises.difference_update(a_liberer)
        resultat.append({"traversee": traversee, "cabinesPrises": sorted(prises)})
    return resultat


def attribuer_par_defaut(
    resas: list[dict], attributs: list[dict], types: dict[str, str], occupees: list[dict], rng: random.Random
) -> None:
    """Ajoute à chaque réservation ses cabines attribuées par défaut, compatibles et libres sur sa traversée.

    Deux réservations n'ont jamais la même : une cabine attribuée est prise pour les autres.
    """
    index = {a["numero"]: a for a in attributs}
    prises = {o["traversee"]: set(o["cabinesPrises"]) for o in occupees}
    for r in resas:
        deja_prises = prises[r["traversee"]]
        libres = [n for n in index if compatible(r, index[n], types[n]) and n not in deja_prises]
        r["cabines"]["parDefaut"] = sorted(rng.sample(libres, r["cabines"]["nombre"]))
        deja_prises.update(r["cabines"]["parDefaut"])


def generer(dossier: Path = DOSSIER_DATA, taux_occupation: float = 0.6, graine: int = GRAINE) -> dict[str, int]:
    rng = random.Random(graine)
    plans = [lire_plan(f) for f in sorted((dossier / "plans").glob(f"{NAVIRE}-DECK-*.svg"))]
    cabines = [c for p in plans for c in p.cabines]
    hauteur_plan = plans[0].hauteur
    types = {c.numero: hypothese_type(c.forme, c.largeur, c.hauteur) for c in cabines}

    attributs = attributs_cabines(cabines, hauteur_plan, rng)
    _ecrire(
        dossier / "fictif" / "cabines-attributs.json",
        [
            f"Graine {graine}. Le type n'est pas ici : il reste l'hypothèse tirée du dessin (statut à vérifier).",
            "Capacité : 3 pour les suites, 2 pour les cabines PMR, sinon 4 (7 fois sur 10) ou 2. La page officielle Cabines annonce 2 ou 4 lits, 2 ou 3 couchages en luxe.",
            "PMR : sur chaque pont, les 3 cabines intérieures les plus proches du milieu du navire (2 sur le pont 11).",
            f"Animaux acceptés : les {CABINES_CHIEN} derniers numéros du bloc arrière du pont 7 (74xx), pont qui a une zone hygiène animaux.",
            "Serrure connectée : tout le pont 11 et les suites.",
        ],
        attributs,
    )

    traversees = [t["id"] for t in json.loads((dossier / "reel" / "traversees.json").read_text(encoding="utf-8"))["donnees"]]
    _ecrire(
        dossier / "fictif" / "traversees.json",
        ["Les départs sont réels (data/reel/traversees.json) ; seul le navire affecté est inventé."],
        [{"id": t, "navire": NAVIRE} for t in traversees],
    )

    resas = reservations(attributs, types)
    occupees = occupation(traversees, attributs, types, resas, taux_occupation, rng)
    # Tirées après l'occupation : ajouter les cabines par défaut n'a pas changé occupation.json.
    attribuer_par_defaut(resas, attributs, types, occupees, rng)
    _ecrire(
        dossier / "fictif" / "reservations.json",
        [
            f"Une réservation par persona, toutes sur la traversée {TRAVERSEE_DEMO}.",
            "La catégorie de cabine est celle payée à la réservation : le passager ne choisit que parmi elle (briefing du mentor).",
            "Cabines attribuées par défaut (cabines.parDefaut) : le site réel en attribue une que le passager peut changer "
            f"(vidéo d'enregistrement). Sa règle n'est pas connue : tirées au hasard parmi les cabines compatibles et libres, graine {graine}.",
            "Identifiants lisibles pour la démo ; en production, l'accès passerait par la session du site de réservation.",
        ],
        resas,
    )
    _ecrire(
        dossier / "fictif" / "occupation.json",
        [
            f"Graine {graine}. Environ {round(taux_occupation * 100)} % des cabines déjà prises par d'autres passagers sur chaque traversée.",
            f"Pour chaque réservation de démo, au moins {LIBRES_MINIMUM} cabines compatibles restent libres.",
        ],
        occupees,
    )

    return {
        "cabines": len(attributs),
        "traversees": len(traversees),
        "reservations": len(resas),
        "cabinesPrises": sum(len(o["cabinesPrises"]) for o in occupees),
    }


def main() -> None:
    analyseur = argparse.ArgumentParser(description="Génère les données fictives de data/fictif/.")
    analyseur.add_argument("--taux-occupation", type=float, default=0.6, help="part des cabines déjà prises (défaut 0,6)")
    arguments = analyseur.parse_args()
    bilan = generer(taux_occupation=arguments.taux_occupation)
    print(f"Données fictives écrites dans {DOSSIER_DATA / 'fictif'} :")
    for cle, valeur in bilan.items():
        print(f"  {cle} : {valeur}")


if __name__ == "__main__":
    main()
