/**
 * Format de plan « cf-plan/1 » : le même pour un navire et pour le bâtiment de démonstration.
 * Coordonnées en mètres : x vers l'est (ou vers l'avant du navire), y vers le sud (ou tribord),
 * altitude en mètres au-dessus du niveau le plus bas.
 */
export type Point = [number, number]

export interface Niveau {
  id: string
  nom: string
  ordre: number
  altitude: number
}

export type TypeEspace = 'salle' | 'hall' | 'amphi' | 'couloir' | 'sanitaires' | 'escalier' | 'ascenseur' | 'cabine' | 'garage' | string

export interface Espace {
  id: string
  niveau: string
  type: TypeEspace
  nom: string
  polygone: Point[]
}

export type TypeNoeud = 'lieu' | 'passage' | 'porte' | 'palier' | 'ascenseur'

export interface Noeud {
  id: string
  niveau: string
  x: number
  y: number
  type: TypeNoeud
  espace: string
}

export type ModeLiaison = 'marche' | 'escalier' | 'ascenseur'

export interface Liaison {
  de: string
  a: string
  mode: ModeLiaison
  longueur: number
  denivele?: number
}

export interface Repere {
  id: string
  type: 'qr' | 'balise'
  noeud: string
  niveau: string
  x: number
  y: number
  contenu: string
  /** Direction vers laquelle le QR code est tourné (radians, repère du plan), si connue. */
  orientation?: number | null
  /**
   * Côté du QR code imprimé, sans la marge blanche (m). Avec lui, la caméra mesure la distance
   * au panneau ; avec `orientation` en plus, elle donne aussi le cap.
   */
  taille?: number | null
}

export interface Lieu {
  id: string
  noeud: string
  nom: string
  categorie: string
  /** Rôle joué dans la démonstration « navire » (ex. « Cabine 7213 »). */
  role_demo?: string | null
}

export interface Plan {
  format: 'cf-plan/1'
  id: string
  nom: string
  type: 'navire' | 'batiment'
  unite: 'm'
  niveaux: Niveau[]
  espaces: Espace[]
  noeuds: Noeud[]
  liaisons: Liaison[]
  reperes: Repere[]
  lieux: Lieu[]
}
