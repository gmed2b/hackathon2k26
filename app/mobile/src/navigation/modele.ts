/**
 * Modèle interne du guidage, commun au navire (paquet du back) et au bâtiment de la fac (cf-plan/2).
 *
 * Repère : x vers l'est (ou vers tribord), y vers le sud (ou vers l'arrière), en mètres.
 * Comme y descend, un angle positif (atan2(dy, dx)) tourne dans le sens des aiguilles d'une montre vu de dessus :
 * un virage d'angle positif est un virage à DROITE.
 * Le cap d'une personne s'exprime dans ce même repère : atan2 du vecteur de marche, en radians.
 */

export type Point = { x: number; y: number };

export type Niveau = {
  id: string;
  /** « rez-de-chaussée », « R+1 », « pont 7 » : se lit après « au » ou « jusqu'au ». */
  nom: string;
  /** Étiquette courte pour le sélecteur du plan : « RDC », « R+1 », « Pont 7 ». */
  court: string;
  ordre: number;
};

export type TypeNoeud = 'porte' | 'passage' | 'lieu' | 'ascenseur' | 'escalier' | 'garage' | 'cabine' | string;

export type Noeud = Point & {
  id: string;
  niveau: string;
  type: TypeNoeud;
  espace: string | null;
  /** Nom lisible quand le nœud est un repère connu (« l’escalier bleu (hippocampe) »). */
  libelle?: string;
};

export type Mode = 'marche' | 'escalier' | 'ascenseur';

export type Arete = {
  de: string;
  a: string;
  mode: Mode;
  /** Longueur en mètres (pour un escalier ou un ascenseur : coût équivalent, estimé). */
  longueur: number;
  /** Faux s'il y a au moins une marche : interdit en mode PMR. */
  sansMarche: boolean;
  /** Nom du moyen de changer d'étage : « l’escalier en colimaçon », « l’escalier bleu (hippocampe) ». */
  nom?: string;
};

export type Espace = {
  id: string;
  niveau: string;
  type: string;
  nom: string;
  polygone: [number, number][];
};

export type Mur = { niveau: string; polygone: [number, number][] };

export type Porte = {
  id: string;
  niveau: string;
  milieu: Point;
  largeur: number | null;
  /** « porte », « baie » (ouverture sans porte), « cabine ». */
  nature: string;
  espaces: string[];
  /** Nœuds du graphe de part et d'autre de la porte. */
  noeuds: string[];
};

export type Repere = { id: string; noeud: string | null; niveau: string; x: number; y: number };

/** Destination connue du plan : lieu, cabine, zone de garage. */
export type LieuPlan = {
  id: string;
  nom: string;
  noeud: string;
  categorie: string;
  /** Sur le plan de la fac : le rôle joué pendant la démo (« Cabine 7213 »). */
  role?: string | null;
};

export type Plan = {
  id: string;
  source: 'navire' | 'fac';
  nom: string;
  niveaux: Niveau[];
  noeuds: Map<string, Noeud>;
  aretes: Arete[];
  voisins: Map<string, { vers: string; arete: Arete }[]>;
  espaces: Espace[];
  murs: Mur[];
  portes: Porte[];
  /** Porte franchie par l'arête a–b (clé triée « a|b »). */
  portesParArete: Map<string, Porte>;
  reperes: Repere[];
  lieux: LieuPlan[];
  /** Niveaux dessinés seulement par le graphe (pas de murs connus). */
  niveauxSansPlan: string[];
  avertissement: string | null;
};

export const cleArete = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function construireIndex(
  base: Omit<Plan, 'voisins' | 'portesParArete'>,
): Plan {
  const voisins = new Map<string, { vers: string; arete: Arete }[]>();
  for (const ar of base.aretes) {
    if (!base.noeuds.has(ar.de) || !base.noeuds.has(ar.a)) continue;
    if (!voisins.has(ar.de)) voisins.set(ar.de, []);
    if (!voisins.has(ar.a)) voisins.set(ar.a, []);
    voisins.get(ar.de)!.push({ vers: ar.a, arete: ar });
    voisins.get(ar.a)!.push({ vers: ar.de, arete: ar });
  }
  const portesParArete = new Map<string, Porte>();
  for (const p of base.portes) if (p.noeuds.length === 2) portesParArete.set(cleArete(p.noeuds[0], p.noeuds[1]), p);
  return { ...base, voisins, portesParArete };
}

export function niveauDe(plan: Plan, id: string): Niveau {
  return plan.niveaux.find((n) => n.id === id) ?? { id, nom: id, court: id, ordre: 0 };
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
