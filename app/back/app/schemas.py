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
    """D'où vient l'élément : voir DONNEES-FICTIVES.md, section 2."""

    source: str = Field(description="reel, a_verifier ou fictif")
    a_verifier: list[str] = Field(default_factory=list, description="champs douteux, à afficher « À vérifier »")
    champs_fictifs: list[str] = Field(default_factory=list, description="champs inventés, à afficher « Donnée fictive »")


class NavireResume(Schema):
    code: str
    nom: str


class NavireDetail(NavireResume):
    details: dict


class PontLecture(Etiquettes):
    numero: int
    usage: str | None
    plan_svg: str | None = Field(description="fichier servi sous /plans/, s'il existe")
    largeur_plan: float | None
    hauteur_plan: float | None
    altitude_m: float | None = Field(description="hauteur du pont au-dessus de la ligne de base, en mètres")
    recalage: dict = Field(description="correction du plan SVG (pont 11), déjà incluse dans les coordonnées des cabines : dessiner ce pont à partir des cabines de l'API")
    sources: list[str]
    details: dict


class CabineLecture(Etiquettes):
    # Champs du contrat d'API
    numero: str
    pont: int
    type: str | None = Field(description="interieure, exterieure ou suite")
    capacite: int | None
    accessible_pmr: bool | None = Field(alias="accessiblePMR")
    animaux_acceptes: bool | None
    serrure_connectee: bool | None
    # Position sur le plan du pont (unités SVG, environ 10 par mètre, proue en haut)
    x: float
    y: float
    largeur: float
    hauteur: float
    forme: str = Field(description="rectangle, ou encoche pour les cabines le long de la coque")
    section_plan: str | None = Field(description="avant, centre ou arriere, comme sur le site d'enregistrement")


class LieuLecture(Etiquettes):
    id: str
    nom: str
    type: str | None
    pont: int
    zone: str | None = Field(description="avant, milieu ou arriere")
    description: str | None
    x: float | None
    y: float | None
    horaires: str | None
    sources: list[str]
    details: dict


class GarageLecture(Etiquettes):
    id: str
    pont: int
    couleur: str
    pictogramme: str
    zone: str
    escalier: str = Field(description="identifiant de l'escalier de même couleur, qui dessert cette zone")
    x: float | None
    y: float | None
    y_min: float | None = Field(description="étendue de la zone le long du navire")
    y_max: float | None
    sources: list[str]


class LiaisonLecture(Etiquettes):
    id: str
    type: str = Field(description="escalier, ascenseur ou parcours")
    nom: str
    couleur: str | None
    zone: str | None
    x: float | None
    y: float | None
    ponts: list[int] = Field(description="ponts desservis")
    sources: list[str]
    details: dict


class EtapeItineraire(Schema):
    type: str = Field(description="marche, escalier ou ascenseur")
    pont: int
    vers_pont: int | None = None
    texte: str
    distance_m: int | None = Field(None, description="arrondie à 5 m ; absente quand on ne sait pas où est garée la voiture")
    trace: list[list[float]] = Field(default_factory=list, description="points (x, y) du chemin sur le pont, à dessiner")
    liaison: str | None = None


class Itineraire(Schema):
    depart: str
    arrivee: str
    pmr: bool
    distance_m: int = Field(description="distance de marche, arrondie à 5 m")
    duree_min: int = Field(description="estimation, escaliers et attente d'ascenseur compris")
    etapes: list[EtapeItineraire]
    source: str = Field(description="deduit : calculé d'après les plans")
    a_verifier: list[str] = Field(description="escaliers, ascenseurs et garages dont la position est estimée")
    avertissement: str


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


class EnteteDePaquet(Schema):
    format: str = Field(description="nom et version du format, par exemple paquet-navire/1")
    empreinte: str = Field(description="SHA-256 abrégé du contenu, aussi dans l'en-tête ETag : renvoyer dans If-None-Match")
    genere_le: str = Field(description="date de préparation, hors empreinte")
    avertissement: str


class PaquetNavire(EnteteDePaquet):
    """Tout ce qu'il faut pour afficher le navire et s'y déplacer sans réseau."""

    navire: NavireDetail
    ponts: list[PontLecture]
    cabines: list[CabineLecture]
    lieux: list[LieuLecture]
    garages: list[GarageLecture]
    liaisons: list[LiaisonLecture]
    sources: list[EtatSource] = Field(description="origine de chaque domaine de données, comme GET /sources")
    graphe: dict = Field(
        description="graphe de circulation au format NavigationGraph du front (front/src/types/navigation.ts) : "
        "nodes { id, deck, x, y, kind, ref, label }, edges { from, to, kind, length, stepFree, ligneDroite }. "
        "Identifiants des points comme dans GET /itineraire : cabine:7233, lieu:dolce-vita, garage:5C-5D."
    )


class ReservationDuPaquet(Schema):
    """La réservation, sans aucune donnée nominative."""

    reservation_id: str
    source: str = Field(description="fictif : réservation simulée pour la démo")
    statut: str = Field(description="ATTRIBUEE_PAR_DEFAUT ou CONFIRMEE, comme dans GET /reservation/{id}/cabines")
    categorie: str
    places_par_cabine: int
    passagers: Passagers
    vehicule: str | None = Field(description="null : pas de véhicule, donc pas d'itinéraire vers le garage")
    traversee: TraverseeLecture
    cabines: list[CabineLecture] = Field(description="les cabines de la réservation : choisies, ou attribuées par défaut")


class PaquetPassager(EnteteDePaquet):
    """Le paquet à télécharger avant d'embarquer : un seul fichier pour tout le voyage."""

    reservation: ReservationDuPaquet
    itineraires: list[Itineraire] = Field(
        description="calculés d'avance, même forme que GET /itineraire, à retrouver par (depart, arrivee, pmr). "
        "De chaque cabine vers chaque zone de garage (avec un véhicule), chaque lieu et les autres cabines, et retour, "
        "avec et sans escalier"
    )
    plus_proches: dict[str, dict[str, dict[str, str]]] = Field(
        description="pour chaque cabine, le lieu le plus proche de chaque type, en mode normal et pmr "
        "(toilettes accessibles en pmr) : { \"cabine:7233\": { \"toilettes\": { \"normal\": \"lieu:…\", \"pmr\": \"lieu:…\" } } }"
    )
    navire: PaquetNavire
