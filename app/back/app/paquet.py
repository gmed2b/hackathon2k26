"""Paquet hors ligne du passager (paquet-passager/2) : sa réservation, ses cabines et ses trajets calculés d'avance.

Le navire lui-même (modèle, graphe, catalogue) est dans un paquet à part, GET /flotte/{code}/paquet, partagé
par tous les passagers et mis en cache par son empreinte. Ici, seulement ce qui est propre au passager.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

from fastapi import Request, Response
from sqlmodel import Session

from app import reservations
from app.erreurs import ErreurApi
from app.navires import itineraire, service
from app.schemas import CabineLecture, NavireDuPaquet, Passagers, ReservationDuPaquet, TraverseeLecture

FORMAT_PASSAGER = "paquet-passager/2"
AVERTISSEMENT = "Réservation simulée pour la démonstration (données fictives). Itinéraires calculés sur la version publiée du navire."


def _json(modele) -> dict:
    return json.loads(modele.model_dump_json(by_alias=True))


def paquet_passager(s: Session, reservation_id: str) -> dict:
    reservation, traversee = reservations.charger(s, reservation_id)
    cabines = reservations.cabines_choisies(s, reservation, traversee)
    if not cabines:
        raise ErreurApi(409, "CABINES_NON_CHOISIES", "Aucune cabine n'est attribuée à cette réservation.")
    n = service.navire(traversee.navire_code)
    if n is None:
        raise ErreurApi(404, "NAVIRE_INCONNU", f"Le navire {traversee.navire_code} n'a pas de version publiée.")
    reseau = service.reseau(n, service.ids_fermes(n.code))

    vehicule = reservation.details.get("vehicule")
    garages = [z["id"] for z in n.collections["section"] if z["properties"]["cf"].get("type") == "zone-garage"] if vehicule else []
    trajets = []
    for c in cabines:
        for garage in garages:
            for pmr in (False, True):
                for de, a in ((garage, c.numero), (c.numero, garage)):
                    t = itineraire.calculer(n, reseau, de, a, pmr)
                    if t.get("trouve"):
                        trajets.append({"de": de, "a": a, **t})

    contenu = {
        "format": FORMAT_PASSAGER,
        "avertissement": AVERTISSEMENT,
        "reservation": _json(ReservationDuPaquet(
            reservation_id=reservation.id, source=reservation.source, statut=reservations.statut(s, reservation),
            categorie=reservation.categorie, places_par_cabine=reservation.places_par_cabine,
            passagers=Passagers(adultes=reservation.adultes, enfants=reservation.enfants, animaux=reservation.animaux,
                                mobilite_reduite=reservation.mobilite_reduite),
            vehicule=vehicule, traversee=TraverseeLecture.model_validate(traversee),
            cabines=[CabineLecture.model_validate(c) for c in cabines])),
        "navire": _json(NavireDuPaquet(code=n.code, nom=n.nom, version=n.manifest["version"], empreinte=n.empreinte(),
                                       paquet=f"/flotte/{n.code}/paquet")),
        "itineraires": trajets,
    }
    contenu["empreinte"] = hashlib.sha256(json.dumps(contenu, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
    contenu["genereLe"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return contenu


def reponse(requete: Request, paquet: dict) -> Response:
    """Le paquet en JSON avec son ETag, ou 304 si le téléphone a déjà cette version."""
    etag = f'"{paquet["empreinte"]}"'
    entetes = {"ETag": etag, "Cache-Control": "no-cache"}
    connues = [e.strip().removeprefix("W/") for e in requete.headers.get("if-none-match", "").split(",")]
    if etag in connues:
        return Response(status_code=304, headers=entetes)
    corps = json.dumps(paquet, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return Response(corps, media_type="application/json", headers=entetes)
