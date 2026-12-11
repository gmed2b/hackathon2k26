/**
 * Modèle interne du guidage, rempli par l'adaptateur unique (adaptateur.ts) à partir d'un paquet cf-navire.
 *
 * Repère : celui du navire avec l'axe y retourné, en mètres. Sur un navire, x vers l'avant et y vers TRIBORD ;
 * dans un bâtiment, x vers l'est et y vers le SUD. L'axe y descend comme sur un écran : un angle positif
 * (atan2(dy, dx)) tourne dans le sens des aiguilles d'une montre vu de dessus, donc un virage d'angle positif
 * est un virage à DROITE. Le cap d'une personne s'exprime dans ce même repère : atan2 du vecteur de marche.
 */

export type Point = { x: number; y: number };

export type Niveau = {
  id: string;
  /** « pont 7 », « rez-de-chaussée », « 1er étage » : se lit après « au » ou « jusqu'au ». */
  nom: string;
  /** Étiquette courte du sélecteur : « Pont 7 », « RDC », « R+1 ». */
  court: string;
  /** Ordinal IMDF : numéro du pont sur un navire, étage dans un bâtiment. */
  ordre: number;
  /** Altitude du plancher (m). */
  altitude: number;
  /** Pont garage. */
  parking: boolean;
};

export type Noeud = Point & {
  id: string;
  niveau: string;
  /** Type du graphe : « porte », type d'espace (« coursive », « cabine »…), « repere », « ancre », « zone »… */
  type: string;
  /** Espace où se trouve le nœud, s'il est connu. */
  espace: string | null;
  /** Feature du modèle que le nœud représente. */
  ref: string | null;
  nom: string | null;
  /** Faux : ce nœud n'est jamais traversé, seulement départ ou arrivée (cabine, lieu, QR). */
  passage: boolean;
  /** Point intermédiaire d'une trace de marche (n'existe pas dans le graphe). */
  intermediaire?: boolean;
};

export type Mode = 'marche' | 'escalier' | 'ascenseur';

export type Arete = {
  de: string;
  a: string;
  mode: Mode;
  /** Longueur en mètres, telle que calculée par le back (le long de la trace, ou de la volée d'escalier). */
  longueur: number;
  /** Faux s'il y a au moins une marche : interdit en mode PMR. */
  sansMarche: boolean;
  /** Polyligne de la marche, orientée de `de` vers `a`. Vide pour un escalier ou un ascenseur. */
  trace: Point[];
  /** Espace traversé (marche). */
  espace: string | null;
  /** Liaison verticale (escalier, ascenseur). */
  liaison: string | null;
  /** « l’escalier bleu (hippocampe) », « l’ascenseur ». */
  nom?: string;
  /** Signalétique de l'escalier ou de l'ascenseur : « bleu », « hippocampe ». */
  couleur?: string | null;
  pictogramme?: string | null;
};

export type Espace = {
  id: string;
  niveau: string;
  /** Type du métier : « cabine », « coursive », « hall », « escalier »… */
  type: string;
  nom: string;
  /** Anneaux du contour (extérieurs et trous), à remplir en pair-impair. */
  anneaux: [number, number][][];
  traversable: boolean;
  /** Numéro de cabine. */
  numero: string | null;
  /** Bâtiment de démonstration : rôle joué (« Cabine 7213 »). */
  role: string | null;
  /** Réservé à l'équipage. */
  restreint: boolean;
};

export type Porte = {
  id: string;
  niveau: string;
  milieu: Point;
  /** Extrémités de l'ouverture. */
  a: Point;
  b: Point;
  largeur: number;
  /** « porte », ou « baie » (ouverture sans battant). */
  nature: 'porte' | 'baie';
  /** Espaces que la porte relie. */
  espaces: string[];
  /** Nœud du graphe au milieu de la porte (null si la porte est fermée ce jour). */
  noeud: string | null;
};

export type Repere = Point & {
  /** Identifiant du modèle : « FAC:repere:QR-RDC-ENTREE ». */
  id: string;
  /** Code affiché : « RDC-ENTREE », « 7A ». */
  code: string | null;
  /** Ce que lit le téléphone : « cfnav://fac-demo/repere/QR-RDC-ENTREE ». */
  contenu: string;
  type: string;
  noeud: string | null;
  niveau: string;
  espace: string | null;
  /** Nom de l'espace où est collée l'affiche. */
  nom: string | null;
  /** Direction vers laquelle regarde l'affiche (degrés, repère interne), si elle a été relevée. */
  orientation: number | null;
  taille: number | null;
};

/** Destination connue du plan : lieu (restaurant, bar, toilettes…), zone de garage, pont extérieur. */
export type LieuPlan = Point & {
  /** Clé courte (« dolce-vita », « 3A-3B ») : `lieu:<id>`, `garage:<id>`. */
  id: string;
  /** Feature du modèle (« MSE:occupant:dolce-vita »). */
  ref: string;
  nom: string;
  noeud: string;
  niveau: string;
  /** Catégorie de l'app : « restaurant », « bar », « toilettes », « garage », « pont-exterieur »… */
  categorie: string;
  /** Espace qui contient le lieu. */
  espace: string | null;
  /** Bâtiment de démonstration : rôle joué par l'espace (« Restaurant Dolce Vita »). */
  role: string | null;
  /** Nom réel de l'espace (bâtiment de démonstration : « Amphithéâtre »). */
  espaceNom: string | null;
  /** Tranche du navire : « avant », « milieu », « arriere ». */
  tranche: string | null;
  description: string | null;
  horaires: string | null;
  /** Position vérifiée sur place (sinon saisie ou estimée : on l'écrit « approximative »). */
  verifie: boolean;
  /** Zone de garage : couleur et pictogramme des panneaux, liaisons qui la desservent. */
  couleur?: string | null;
  pictogramme?: string | null;
  liaisons?: string[];
};

/** Une cabine du plan, retrouvée par son numéro. */
export type CabinePlan = Point & {
  numero: string;
  /** Espace (unit) de la cabine. */
  espace: string;
  noeud: string;
  niveau: string;
  /** Nom de l'espace (« Cabine 8466 », ou à la fac « Salle de cours R+1 »). */
  nom: string;
  /** Bâtiment de démonstration : rôle joué (« Cabine 7213 »). */
  role: string | null;
  cote: string | null;
  tranche: string | null;
};

/** Liaison verticale : escalier ou ascenseur, avec sa signalétique. */
export type LiaisonPlan = {
  id: string;
  type: 'escalier' | 'ascenseur' | 'rampe';
  /** « Escalier bleu (hippocampe) », « Ascenseur ». */
  nom: string;
  couleur: string | null;
  pictogramme: string | null;
  niveaux: string[];
};

export type Plan = {
  /** Code du navire (« MSE », « FAC »). */
  id: string;
  type: 'navire' | 'batiment';
  /** Bâtiment qui joue le navire pendant la démonstration. */
  demo: boolean;
  nom: string;
  /** Version publiée et empreinte du paquet (cf-navire/1). */
  version: number | null;
  empreinte: string;
  niveaux: Niveau[];
  noeuds: Map<string, Noeud>;
  aretes: Arete[];
  voisins: Map<string, { vers: string; arete: Arete }[]>;
  espaces: Espace[];
  portes: Porte[];
  /** Porte au milieu de laquelle se trouve un nœud du graphe. */
  portesParNoeud: Map<string, Porte>;
  reperes: Repere[];
  lieux: LieuPlan[];
  cabines: Map<string, CabinePlan>;
  liaisons: LiaisonPlan[];
  /** Identifiant d'une feature du modèle → nœud du graphe (portes, espaces, lieux, QR, zones, liaisons). */
  points: Map<string, string>;
  /** Niveaux sans aucun espace dessiné (trajet seulement). */
  niveauxSansPlan: string[];
  /** Ce qui est estimé ou fictif dans le modèle, à afficher. */
  avertissement: string | null;
  /** Avertissement du catalogue (attributs commerciaux des cabines fictifs). */
  avertissementCatalogue: string | null;
};

export function construireIndex(base: Omit<Plan, 'voisins' | 'portesParNoeud'>): Plan {
  const voisins = new Map<string, { vers: string; arete: Arete }[]>();
  for (const ar of base.aretes) {
    if (!base.noeuds.has(ar.de) || !base.noeuds.has(ar.a)) continue;
    if (!voisins.has(ar.de)) voisins.set(ar.de, []);
    if (!voisins.has(ar.a)) voisins.set(ar.a, []);
    voisins.get(ar.de)!.push({ vers: ar.a, arete: ar });
    voisins.get(ar.a)!.push({ vers: ar.de, arete: ar });
  }
  const portesParNoeud = new Map<string, Porte>();
  for (const p of base.portes) if (p.noeud) portesParNoeud.set(p.noeud, p);
  return { ...base, voisins, portesParNoeud };
}

export function niveauDe(plan: Plan, id: string): Niveau {
  return plan.niveaux.find((n) => n.id === id) ?? { id, nom: id, court: id, ordre: 0, altitude: 0, parking: false };
}

// ——— Géométrie ———

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Angle ramené dans ]-π, π]. */
export function angleNormalise(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r <= -Math.PI) r += 2 * Math.PI;
  return r;
}

export const cap = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);

/** Produit vectoriel 2D : positif si b est à DROITE de a (y vers le bas). */
export const vectoriel = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

/** Projection d'un point sur un segment : distance, paramètre t non borné et t borné à [0, 1]. */
export function projeter(p: Point, a: Point, b: Point): { d: number; t: number; tBrut: number; x: number; y: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const tBrut = l2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  const t = Math.max(0, Math.min(1, tBrut));
  const x = a.x + t * dx;
  const y = a.y + t * dy;
  return { d: Math.hypot(p.x - x, p.y - y), t, tBrut, x, y };
}

export function pointDansPolygone(p: Point, poly: [number, number][]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Point dans un espace (règle pair-impair sur tous ses anneaux : les trous sont exclus). */
export function pointDansEspace(p: Point, e: Pick<Espace, 'anneaux'>): boolean {
  let dedans = false;
  for (const anneau of e.anneaux) if (pointDansPolygone(p, anneau)) dedans = !dedans;
  return dedans;
}

/** Simplification de Douglas-Peucker : garde les indices des sommets utiles. */
export function simplifier(points: Point[], tolerance: number): number[] {
  if (points.length <= 2) return points.map((_, i) => i);
  const garder = new Array(points.length).fill(false);
  garder[0] = garder[points.length - 1] = true;
  const pile: [number, number][] = [[0, points.length - 1]];
  while (pile.length) {
    const [i, j] = pile.pop()!;
    let max = 0;
    let k = -1;
    for (let m = i + 1; m < j; m++) {
      const d = projeter(points[m], points[i], points[j]).d;
      if (d > max) [max, k] = [d, m];
    }
    if (k >= 0 && max > tolerance) {
      garder[k] = true;
      pile.push([i, k], [k, j]);
    }
  }
  return garder.flatMap((g, i) => (g ? [i] : []));
}

/** Boîte englobante [xmin, ymin, xmax, ymax]. */
export function boite(points: Iterable<Point>): [number, number, number, number] {
  let b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) b = [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)];
  return b;
}
