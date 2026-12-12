"""Formes des réponses de l'API. Les clés JSON sont en camelCase, comme dans docs/contrat-api.md."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class Schema(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
        from_attributes=True,
    )


class Etiquettes(Schema):
    """D'où vient l'élément : voir back/README.md, section « D'où viennent les données »."""

    source: str = Field(description="reel, a_verifier ou fictif")
    a_verifier: list[str] = Field(default_factory=list, description="champs douteux, à afficher « À vérifier »")
    champs_fictifs: list[str] = Field(default_factory=list, description="champs inventés, à afficher « Donnée fictive »")


class NavireResume(Schema):
    code: str
    nom: str


class CabineLecture(Etiquettes):
    # Champs du contrat d'API
    numero: str
    pont: int
    type: str | None = Field(description="interieure, exterieure ou suite")
    capacite: int | None
    accessible_pmr: bool | None = Field(alias="accessiblePMR")
    animaux_acceptes: bool | None
    serrure_connectee: bool | None
    # Position dans le modèle du navire (cf-navire/1) : mètres, x vers l'avant, y vers bâbord
    x: float = Field(description="centre de la cabine, en mètres dans le repère du navire")
    y: float
    largeur: float = Field(description="emprise de la cabine le long de x, en mètres")
    hauteur: float = Field(description="emprise de la cabine le long de y, en mètres")
    forme: str = Field(description="polygone : la forme exacte est dans le modèle publié (GET /flotte/{code})")
    section_plan: str | None = Field(description="avant, centre ou arriere, comme sur le site d'enregistrement")


class TraverseeLecture(Etiquettes):
    id: str
    navire_code: str | None
    depart: str
    arrivee: str
    date_depart: str
    date_arrivee: str


class Passagers(Schema):
    adultes: int
    enfants: int
    animaux: int
    mobilite_reduite: bool


class CabinesDeLaReservation(Schema):
    """Réponse de GET /reservation/{reservationId}/cabines (contrat d'API, section 1)."""

    reservation_id: str
    navire: str
    navire_code: str = Field(description="code du navire : son modèle publié est sous GET /flotte/{navireCode}")
    passagers: Passagers
    nb_cabines_a_choisir: int
    cabines_disponibles: list[CabineLecture]
    cabines_choisies: list[CabineLecture]
    # Ajouts au contrat, utiles à l'écran « Votre réservation »
    statut: str = Field(
        description="ATTRIBUEE_PAR_DEFAUT : cabinesChoisies contient la cabine attribuée d'office, que le passager "
        "peut garder ou changer ; CONFIRMEE : choix validé ; A_CHOISIR : aucune cabine"
    )
    vehicule: str | None = Field(description="voiture, ou null sans véhicule")
    categorie: str = Field(description="type de cabine payé : les cabines proposées sont toutes de ce type")
    places_par_cabine: int
    traversee: TraverseeLecture
    source: str = Field(description="fictif : réservation simulée pour la démo")


class ChoixDeCabines(Schema):
    """Corps de POST /reservation/{reservationId}/cabines (contrat d'API, section 2)."""

    cabines_choisies: list[str] = Field(examples=[["7233"]])


class ConfirmationDuChoix(Schema):
    reservation_id: str
    statut: str
    cabines_choisies: list[CabineLecture]


class EtatSource(Schema):
    domaine: str
    description: str
    fichiers_reels: list[str]
    fichier_fictif: str | None
    fictif_actif: bool
    statut: str = Field(description="reel, reel+fictif, fictif ou vide")


class NavireDuPaquet(Schema):
    code: str
    nom: str
    version: int = Field(description="version publiée du modèle du navire")
    empreinte: str
    paquet: str = Field(description="adresse du paquet hors ligne du navire (modèle, graphe, catalogue)")


class ReservationDuPaquet(Schema):
    """La réservation, sans aucune donnée nominative."""

    reservation_id: str
    source: str = Field(description="fictif : réservation simulée pour la démo")
    statut: str = Field(description="ATTRIBUEE_PAR_DEFAUT ou CONFIRMEE, comme dans GET /reservation/{id}/cabines")
    categorie: str
    places_par_cabine: int
    passagers: Passagers
    vehicule: str | None = Field(description="null : pas de véhicule, donc pas d'itinéraire depuis le garage")
    traversee: TraverseeLecture
    cabines: list[CabineLecture] = Field(description="les cabines de la réservation : choisies, ou attribuées par défaut")


class PaquetPassager(Schema):
    """Le paquet à télécharger avant d'embarquer, avec celui du navire (GET /flotte/{code}/paquet)."""

    format: str = Field(description="paquet-passager/2")
    empreinte: str = Field(description="SHA-256 abrégé du contenu, aussi dans l'en-tête ETag : renvoyer dans If-None-Match")
    genere_le: str = Field(description="date de préparation, hors empreinte")
    avertissement: str
    reservation: ReservationDuPaquet
    navire: NavireDuPaquet
    itineraires: list[dict] = Field(
        description="calculés d'avance, même forme que GET /flotte/{code}/itineraire : de la zone de garage du véhicule "
        "vers chaque cabine de la réservation et retour, avec et sans escalier"
    )
