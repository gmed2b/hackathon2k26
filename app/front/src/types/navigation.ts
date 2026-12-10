/**
 * Contrat du graphe de circulation à bord. Les plans fournis ne contiennent ni
 * couloirs, ni escaliers, ni ascenseurs : le graphe du Mega Serena est donc vide
 * (`status: 'manquant'`). Dès qu'un graphe validé par l'exploitant sera fourni
 * dans ce format, le calcul d'itinéraire et son affichage 2D/3D s'activeront.
 */

export type NodeKind = 'couloir' | 'porte-cabine' | 'escalier' | 'ascenseur' | 'service' | 'repere-qr';
export type EdgeKind = 'couloir' | 'escalier' | 'ascenseur' | 'porte';

export interface NavNode {
  id: string;
  deck: number;
  /** Coordonnées dans le repère du plan de pont (viewBox 0 0 330 1750). */
  x: number;
  y: number;
  kind: NodeKind;
  /** Cabine ou service desservi par ce nœud. */
  ref?: string;
  label?: string;
}

export interface NavEdge {
  from: string;
  to: string;
  kind: EdgeKind;
  /** Longueur en unités du plan (ou coût équivalent pour escaliers / ascenseurs). */
  length: number;
  /** Praticable sans marche (PMR). `undefined` = inconnu → jamais considéré accessible. */
  stepFree?: boolean;
  bidirectional?: boolean;
}

export interface NavigationGraph {
  ship: string;
  status: 'manquant' | 'brouillon' | 'valide';
  source: string | null;
  nodes: NavNode[];
  edges: NavEdge[];
}

export interface RouteStep {
  nodeId: string;
  deck: number;
  x: number;
  y: number;
  instruction: string;
}

export type RouteResult =
  | { ok: true; steps: RouteStep[]; length: number; decks: number[] }
  | { ok: false; reason: 'graphe-manquant' | 'noeud-inconnu' | 'aucun-chemin' | 'accessibilite-inconnue'; message: string };
