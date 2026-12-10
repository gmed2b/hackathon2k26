import { construireIndex, type Arete, type Espace, type LieuPlan, type Niveau, type Noeud, type Plan, type Porte } from './modele';

/** Graphe de circulation du paquet navire (format NavigationGraph du back, `navire.graphe`). */
export type GrapheNavire = {
  ship: string;
  avertissement?: string;
  /** Unités du plan SVG par mètre (10,4 pour le Mega Serena). */
  unitesParMetre?: number;
  pontsSansPlan?: number[];
  nodes: { id: string; deck: number; x: number; y: number; kind: string; ref?: string; label?: string }[];
  edges: { from: string; to: string; kind: string; length: number; stepFree: boolean; ligneDroite?: boolean }[];
};

/** Compléments facultatifs lus dans le paquet : rectangles des cabines et noms des lieux. */
export type ComplementsNavire = {
  nom?: string;
  cabines?: { numero: string; pont: number; x: number; y: number; largeur: number; hauteur: number }[];
  lieux?: { id: string; nom: string; type: string | null }[];
};

const TYPES: Record<string, string> = {
  couloir: 'passage',
  'porte-cabine': 'cabine',
  service: 'lieu',
  escalier: 'escalier',
  ascenseur: 'ascenseur',
  garage: 'garage',
};

const typo = (s: string) => s.replace(/'/g, '’');

/**
 * Adapte le graphe du navire au modèle interne : coordonnées converties en mètres,
 * cabines dessinées comme espaces, une porte par cabine (pour compter les portes le long des coursives).
 */
export function adapterGrapheNavire(g: GrapheNavire, c: ComplementsNavire = {}): Plan {
  const k = g.unitesParMetre && g.unitesParMetre > 0 ? g.unitesParMetre : 1;
  const ponts = [...new Set(g.nodes.map((n) => n.deck))].sort((a, b) => a - b);
  const niveaux: Niveau[] = ponts.map((p) => ({ id: String(p), nom: `pont ${p}`, court: `Pont ${p}`, ordre: p }));

  const noeuds = new Map<string, Noeud>();
  for (const n of g.nodes) {
    noeuds.set(n.id, {
      id: n.id,
      niveau: String(n.deck),
      x: n.x / k,
      y: n.y / k,
      type: TYPES[n.kind] ?? n.kind,
      espace: n.kind === 'porte-cabine' && n.ref ? `cabine-${n.ref}` : null,
      libelle: n.label ? typo(n.label) : undefined,
    });
  }

  const aretes: Arete[] = [];
  for (const e of g.edges) {
    const de = noeuds.get(e.from);
    const a = noeuds.get(e.to);
    if (!de || !a) continue;
    const mode = e.kind === 'escalier' ? 'escalier' : e.kind === 'ascenseur' ? 'ascenseur' : 'marche';
    aretes.push({
      de: e.from,
      a: e.to,
      mode,
      longueur: mode === 'marche' ? Math.max(e.length / k, Math.hypot(a.x - de.x, a.y - de.y)) : e.length / k,
      sansMarche: e.stepFree,
      nom: mode === 'marche' ? undefined : (de.libelle ?? (mode === 'ascenseur' ? 'l’ascenseur' : 'l’escalier')),
    });
  }

  // Cabines : rectangles du plan (coin haut-gauche, mêmes unités que le graphe).
  const rect = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  const espaces: Espace[] = [];
  for (const cab of c.cabines ?? []) {
    const r = { x0: cab.x / k, y0: cab.y / k, x1: (cab.x + cab.largeur) / k, y1: (cab.y + cab.hauteur) / k };
    rect.set(cab.numero, r);
    espaces.push({
      id: `cabine-${cab.numero}`,
      niveau: String(cab.pont),
      type: 'cabine',
      nom: `Cabine ${cab.numero}`,
      polygone: [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]],
    });
  }

  // Une porte par cabine : sur le bord du rectangle, du côté de la coursive.
  const portes: Porte[] = [];
  for (const e of g.edges) {
    if (e.kind !== 'porte') continue;
    const [idCab, idCouloir] = noeuds.get(e.from)?.type === 'cabine' ? [e.from, e.to] : [e.to, e.from];
    const cab = noeuds.get(idCab);
    const cou = noeuds.get(idCouloir);
    if (!cab || !cou) continue;
    const ref = idCab.split(':')[1] ?? '';
    const r = rect.get(ref);
    let milieu = { x: (cab.x + cou.x) / 2, y: (cab.y + cou.y) / 2 };
    if (r) {
      const vx = cou.x - cab.x;
      const vy = cou.y - cab.y;
      const t = Math.min(
        vx === 0 ? Infinity : (r.x1 - r.x0) / 2 / Math.abs(vx),
        vy === 0 ? Infinity : (r.y1 - r.y0) / 2 / Math.abs(vy),
        1,
      );
      milieu = { x: cab.x + vx * t, y: cab.y + vy * t };
    }
    portes.push({ id: `porte-${idCab}`, niveau: cab.niveau, milieu, largeur: null, nature: 'cabine', espaces: [`cabine-${ref}`], noeuds: [idCouloir, idCab] });
  }

  const nomsLieux = new Map((c.lieux ?? []).map((l) => [`lieu:${l.id}`, l]));
  const lieux: LieuPlan[] = [];
  for (const n of g.nodes) {
    if (n.kind === 'porte-cabine') lieux.push({ id: n.id, nom: `Cabine ${n.ref}`, noeud: n.id, categorie: 'cabine' });
    else if (n.kind === 'service') {
      const l = nomsLieux.get(n.id);
      lieux.push({ id: n.id, nom: l?.nom ?? typo(n.label ?? n.id), noeud: n.id, categorie: l?.type ?? 'lieu' });
    } else if (n.kind === 'garage') lieux.push({ id: n.id, nom: `Garage ${n.ref}`, noeud: n.id, categorie: 'garage' });
  }

  const pontsAvecCabines = new Set((c.cabines ?? []).map((x) => String(x.pont)));
  return construireIndex({
    id: g.ship,
    source: 'navire',
    nom: c.nom ?? g.ship,
    niveaux,
    noeuds,
    aretes,
    espaces,
    murs: [],
    portes,
    reperes: [],
    lieux,
    niveauxSansPlan: niveaux.map((n) => n.id).filter((id) => !pontsAvecCabines.has(id)),
    avertissement: g.avertissement ? typo(g.avertissement) : null,
  });
}
