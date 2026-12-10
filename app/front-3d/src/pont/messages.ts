/**
 * Contrat du pont entre l'app mobile hôte (React Native) et le module web (WebView).
 * Source de vérité : docs/contrat-pont-natif.md. Toute modification se fait des deux côtés.
 *
 * Repère « capteurs » : plan horizontal, sens trigonométrique vu de dessus, orientation
 * arbitraire fixée au démarrage des capteurs. Le module web en déduit le plan (filtre).
 */

export type Capacite = 'pas' | 'cap' | 'altimetre' | 'ar' | 'qr' | 'ar-guidage' | 'foule' | 'balises' | 'haptique' | 'voix'

/**
 * Pose de la caméra vue depuis un panneau QR, pour un QR de 1 m de côté : multiplier les
 * longueurs par la taille imprimée (Repere.taille). L'angle ne dépend pas de la taille.
 */
export interface PoseQr {
  /** Distance devant le panneau, le long de sa normale. */
  devant: number
  /** Décalage vers la droite d'une personne qui regarde le panneau. */
  lateral: number
  /** Hauteur du centre du QR au-dessus de la caméra. */
  hauteur: number
  /** Cap de la caméra moins le cap « face au panneau » (rad, positif vers la droite). */
  angle: number
}

/** Position précise calculée par l'écran de réalité augmentée de l'hôte (repère du plan). */
export interface PositionAr {
  x: number
  y: number
  niveau: string
  /** Cap du plan vers lequel pointe la caméra (rad), s'il est connu. */
  cap?: number
  /** Écart type de la position (m) et du cap (degrés). */
  precision: number
  precisionCap: number
  source: 'qr' | 'estime' | 'aucun'
  /** Les flèches au sol sont affichées. */
  fleches: boolean
  repere?: string
}

/** Ce que le module web confie à l'écran de réalité augmentée (voir guidage-ar.ts). */
export interface DonneesGuidageAr {
  destination: { nom: string; x: number; y: number; niveau: string }
  /** Itinéraire découpé par niveau, dans l'ordre du parcours. */
  trace: { niveau: string; points: [number, number][] }[]
  reperes: { id: string; contenu: string; x: number; y: number; niveau: string; orientation?: number | null; taille?: number | null }[]
  niveaux: { id: string; nom: string; altitude: number }[]
  /** Espaces des niveaux traversés, pour le mini-plan. */
  espaces: { niveau: string; polygone: [number, number][] }[]
  /** Orientation dominante des murs (rad, à 90° près), si le plan est à angles droits. */
  manhattan: number | null
}

/** Messages de l'hôte vers le module web. */
export type MessageHote =
  | { t: 'bonjour'; hote: string; version: string; capacites: Capacite[]; appareil?: string }
  /** Pas détecté : cap de marche (rad, repère capteurs) et longueur estimée (m). */
  | { t: 'pas'; ts: number; cap: number; longueur: number }
  /** Cap de l'appareil (direction de l'écran vers l'avant), 10 à 20 fois par seconde. */
  | { t: 'cap'; ts: number; cap: number }
  /** Déplacement mesuré par l'odométrie visuelle-inertielle (ARKit), repère capteurs (m). */
  | { t: 'deplacement'; ts: number; du: number; dv: number; dz: number }
  /** Altitude relative (m) depuis le démarrage, baromètre ou ARKit. */
  | { t: 'altitude'; ts: number; relative: number; source: 'barometre' | 'ar'; pression?: number }
  /** QR code lu ; `pose` si la caméra a pu mesurer sa position par rapport au panneau. */
  | { t: 'qr'; ts: number; contenu: string; pose?: PoseQr }
  | { t: 'suivi-ar'; etat: 'normal' | 'limite' | 'indisponible'; raison?: string }
  /** Longueur de foulée calibrée par le podomètre du système (m). */
  | { t: 'foulee'; longueur: number }
  /** Téléphones à proximité qui utilisent le module (Bluetooth, anonymes). */
  | { t: 'foule'; ts: number; appareils: { id: string; rssi: number; zone?: string }[] }
  | { t: 'balises'; ts: number; balises: { major: number; minor: number; rssi: number; distance: number }[] }
  /** Écran de réalité augmentée : position précise, dix fois par seconde. */
  | ({ t: 'position-ar' } & PositionAr)
  /** L'écran de réalité augmentée a été fermé par l'utilisateur. */
  | { t: 'ar-ferme' }
  | { t: 'erreur'; message: string }

/** Messages du module web vers l'hôte. */
export type MessageWeb =
  | { t: 'pret'; version: string }
  | { t: 'demarrer'; ar: boolean; foule: boolean; balises: boolean }
  | { t: 'arreter' }
  | { t: 'scanner-qr' }
  | { t: 'zone'; zone: string }
  | { t: 'haptique'; style: 'virage' | 'arrivee' | 'etage' | 'qr' }
  | { t: 'parler'; texte: string }
  /** Ouvre l'écran de guidage en réalité augmentée (capacité « ar-guidage »). */
  | { t: 'ouvrir-ar'; donnees: DonneesGuidageAr }
  /** Estimation du filtre, environ quatre fois par seconde pendant le guidage AR. */
  | { t: 'estimation'; x: number; y: number; niveau: string; rayon: number; phi: number | null; dispersionPhi: number | null; certitudeNiveau: number }
  /** Consigne à afficher en haut de l'écran AR. */
  | { t: 'consigne'; type: string; distance: string; texte: string; meta: string }
  | { t: 'fermer-ar' }
