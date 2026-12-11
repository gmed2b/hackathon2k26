import { distance, type Arete, type Mode, type Noeud, type Plan, type Point, type Porte } from './modele';

/**
 * Vitesses retenues pour estimer la durée : HYPOTHÈSES, aucune mesure à bord.
 * Marche prudente en intérieur (couloirs, bagages, roulis), escalier plus lent, ascenseur au forfait (attente comprise).
 */
export const VITESSE_MARCHE = 1.0; // m/s
export const VITESSE_ESCALIER = 0.5; // m/s le long de la volée
export const FORFAIT_ASCENSEUR = 45; // s par trajet
/**
 * Hors PMR, chaque arête d'ascenseur coûte 20 m de plus (attente) : l'escalier l'emporte quand il est proche.
 * Même règle que le back (app/back/app/navires/graphe.py, ATTENTE_ASCENSEUR_M), pour trouver le même chemin.
 */
export const ATTENTE_ASCENSEUR = 20; // m équivalents

export type Troncon = {
  de: Noeud;
  a: Noeud;
  mode: Mode;
  longueur: number;
  /** Distance cumulée depuis le départ au début du tronçon (m). */
  abscisse: number;
  /** Espace traversé à pied. */
  espace: string | null;
  /** Liaison verticale empruntée (escalier, ascenseur). */
  liaison: string | null;
  /** « l’escalier bleu (hippocampe) » */
  nom?: string;
  couleur?: string | null;
  pictogramme?: string | null;
  /** Porte franchie au bout de ce tronçon, s'il y en a une. */
  porte?: Porte;
};

export type PorteCible = {
  porte: Porte;
  /** Point devant la porte, côté couloir : fin du guidage. */
  exterieur: Noeud;
  /** Vecteur unitaire de l'extérieur vers l'intérieur (normale de la porte, orientée vers la destination). */
  normale: Point;
};

export type Itineraire = {
  planId: string;
  depart: string;
  arrivee: string;
  pmr: boolean;
  /** Nœuds du graphe du plus court chemin, jusqu'au nœud de destination. */
  noeuds: string[];
  /** Tronçons du guidage (traces des couloirs comprises), arrêtés à la porte de la destination quand elle est connue. */
  troncons: Troncon[];
  /** Longueur guidée (m), jusqu'à la porte. */
  longueur: number;
  /** Longueur du chemin jusqu'au nœud de destination (m), comme le back. */
  longueurTotale: number;
  porteCible: PorteCible | null;
  /** Point d'arrivée : milieu de la porte, ou le nœud de destination. */
  cible: Point & { niveau: string };
  /** Durée estimée (s), voir les hypothèses ci-dessus. */
  dureeS: number;
};

export type OptionsItineraire = {
  /** Mobilité réduite : aucune marche, donc ascenseurs seulement pour changer d'étage. */
  pmr?: boolean;
};

/** Tas binaire minimal. */
class Tas {
  private t: { id: string; f: number }[] = [];
  get taille() {
    return this.t.length;
  }
  pousser(id: string, f: number) {
    const t = this.t;
    t.push({ id, f });
    let i = t.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (t[p].f <= t[i].f) break;
      [t[p], t[i]] = [t[i], t[p]];
      i = p;
    }
  }
  extraire(): string {
    const t = this.t;
    const haut = t[0];
    const fin = t.pop()!;
    if (t.length) {
      t[0] = fin;
      let i = 0;
      for (;;) {
        const g = 2 * i + 1;
        const d = g + 1;
        let m = i;
        if (g < t.length && t[g].f < t[m].f) m = g;
        if (d < t.length && t[d].f < t[m].f) m = d;
        if (m === i) break;
        [t[m], t[i]] = [t[i], t[m]];
        i = m;
      }
    }
    return haut.id;
  }
}

const cout = (a: Arete, pmr: boolean) => a.longueur + (!pmr && a.mode === 'ascenseur' ? ATTENTE_ASCENSEUR : 0);

/**
 * Dijkstra sur le graphe du paquet. Règles du back :
 * - un nœud `passage = false` (cabine, lieu, QR) n'est jamais traversé, seulement départ ou arrivée ;
 * - en PMR, seules les arêtes sans marche ;
 * - hors PMR, attente forfaitaire de l'ascenseur.
 * Sans `arrivee`, explore tout le graphe (distances depuis un point).
 */
function explorer(plan: Plan, depart: string, arrivee: string | null, pmr: boolean) {
  const g = new Map<string, number>([[depart, 0]]);
  const l = new Map<string, number>([[depart, 0]]);
  const prec = new Map<string, { de: string; arete: Arete }>();
  const fermes = new Set<string>();
  const tas = new Tas();
  tas.pousser(depart, 0);
  while (tas.taille) {
    const n = tas.extraire();
    if (fermes.has(n)) continue;
    fermes.add(n);
    if (n === arrivee) break;
    // On ne traverse pas un point d'arrivée possible (sauf le départ lui-même).
    if (n !== depart && plan.noeuds.get(n)?.passage === false) continue;
    const gn = g.get(n)!;
    for (const { vers, arete } of plan.voisins.get(n) ?? []) {
      if (fermes.has(vers) || (pmr && !arete.sansMarche)) continue;
      const d = gn + cout(arete, pmr);
      if (d < (g.get(vers) ?? Infinity)) {
        g.set(vers, d);
        l.set(vers, l.get(n)! + arete.longueur);
        prec.set(vers, { de: n, arete });
        tas.pousser(vers, d);
      }
    }
  }
  return { g, l, prec };
}

/** Plus court chemin entre deux nœuds : nœuds et arêtes empruntées, ou null. */
export function plusCourtChemin(
  plan: Plan,
  depart: string,
  arrivee: string,
  opt: OptionsItineraire = {},
): { noeuds: string[]; aretes: Arete[] } | null {
  if (!plan.noeuds.has(depart) || !plan.noeuds.has(arrivee)) return null;
  if (depart === arrivee) return { noeuds: [depart], aretes: [] };
  const { prec } = explorer(plan, depart, arrivee, !!opt.pmr);
  if (!prec.has(arrivee)) return null;
  const noeuds = [arrivee];
  const aretes: Arete[] = [];
  while (noeuds[0] !== depart) {
    const p = prec.get(noeuds[0])!;
    aretes.unshift(p.arete);
    noeuds.unshift(p.de);
  }
  return { noeuds, aretes };
}

/** Longueur du plus court chemin (m) depuis un nœud vers tous les nœuds atteignables. */
export function distancesDepuis(plan: Plan, depart: string, opt: OptionsItineraire = {}): Map<string, number> {
  if (!plan.noeuds.has(depart)) return new Map();
  return explorer(plan, depart, null, !!opt.pmr).l;
}

/** Points de la marche le long d'une arête, de `de` vers `a` (les extrémités sont les nœuds eux-mêmes). */
function sommetsArete(ar: Arete, de: Noeud, a: Noeud): Point[] {
  const sens = ar.de === de.id;
  const t = sens ? ar.trace : [...ar.trace].reverse();
  return [de, ...t.slice(1, -1), a];
}

/** Calcule l'itinéraire guidé entre deux nœuds du plan. */
export function calculerItineraire(plan: Plan, depart: string, arrivee: string, opt: OptionsItineraire = {}): Itineraire | null {
  const pmr = !!opt.pmr;
  const chemin = plusCourtChemin(plan, depart, arrivee, { pmr });
  if (!chemin) return null;

  // Tronçons : une arête de marche se découpe le long de sa trace (coudes des couloirs).
  const tous: Troncon[] = [];
  let s = 0;
  chemin.aretes.forEach((ar, i) => {
    const de = plan.noeuds.get(chemin.noeuds[i])!;
    const a = plan.noeuds.get(chemin.noeuds[i + 1])!;
    const commun = { mode: ar.mode, espace: ar.espace, liaison: ar.liaison, nom: ar.nom, couleur: ar.couleur, pictogramme: ar.pictogramme };
    if (ar.mode !== 'marche') {
      tous.push({ ...commun, de, a, longueur: ar.longueur, abscisse: s });
      s += ar.longueur;
      return;
    }
    const pts = sommetsArete(ar, de, a);
    let prec: Noeud = de;
    for (let k = 1; k < pts.length; k++) {
      const suivant: Noeud =
        k === pts.length - 1
          ? a
          : { id: `${de.id}>${a.id}#${k}`, niveau: de.niveau, x: pts[k].x, y: pts[k].y, type: 'trace', espace: ar.espace, ref: null, nom: null, passage: true, intermediaire: true };
      const longueur = distance(prec, suivant);
      tous.push({ ...commun, de: prec, a: suivant, longueur, abscisse: s, porte: k === pts.length - 1 ? plan.portesParNoeud.get(a.id) : undefined });
      s += longueur;
      prec = suivant;
    }
  });
  const longueurTotale = s;

  // Porte de la destination : la dernière porte du chemin qui ouvre sur l'espace d'arrivée, quand on ne
  // traverse pas cet espace (cabine, salle, toilettes). On s'arrête devant, on ne guide pas dans la pièce.
  const fin = plan.noeuds.get(arrivee)!;
  const espaceFin = plan.espaces.find((e) => e.id === fin.espace);
  let porteCible: PorteCible | null = null;
  let coupe = tous.length;
  if (espaceFin && !espaceFin.traversable) {
    for (let i = tous.length - 1; i >= 0; i--) {
      const t = tous[i];
      if (t.mode !== 'marche') break;
      if (t.porte && t.porte.espaces.includes(espaceFin.id)) {
        porteCible = { porte: t.porte, exterieur: t.de, normale: normaleVers(t.porte, fin) };
        coupe = i + 1;
        break;
      }
    }
  }
  const troncons = tous.slice(0, coupe);
  const longueur = troncons.length ? troncons[troncons.length - 1].abscisse + troncons[troncons.length - 1].longueur : 0;
  const cible = porteCible ? { ...porteCible.porte.milieu, niveau: porteCible.porte.niveau } : { x: fin.x, y: fin.y, niveau: fin.niveau };

  let dureeS = 0;
  for (let i = 0; i < troncons.length; i++) {
    const t = troncons[i];
    if (t.mode === 'marche') dureeS += t.longueur / VITESSE_MARCHE;
    else if (t.mode === 'escalier') dureeS += t.longueur / VITESSE_ESCALIER;
    else if (i === 0 || troncons[i - 1].mode !== 'ascenseur') dureeS += FORFAIT_ASCENSEUR;
  }

  return { planId: plan.id, depart, arrivee, pmr, noeuds: chemin.noeuds, troncons, longueur, longueurTotale, porteCible, cible, dureeS };
}

/** Normale unitaire de la porte, tournée vers le point (l'intérieur de la destination). */
function normaleVers(p: Porte, vers: Point): Point {
  const dx = p.b.x - p.a.x;
  const dy = p.b.y - p.a.y;
  const l = Math.hypot(dx, dy) || 1;
  let n = { x: -dy / l, y: dx / l };
  if (n.x * (vers.x - p.milieu.x) + n.y * (vers.y - p.milieu.y) < 0) n = { x: -n.x, y: -n.y };
  return n;
}

/** Nœud de passage le plus proche d'un point, sur un niveau (pour repartir d'une position mesurée). */
export function noeudLePlusProche(plan: Plan, niveau: string, p: Point, filtre?: (n: Noeud) => boolean): Noeud | null {
  let meilleur: Noeud | null = null;
  let dm = Infinity;
  for (const n of plan.noeuds.values()) {
    if (n.niveau !== niveau || !n.passage || !plan.voisins.has(n.id) || (filtre && !filtre(n))) continue;
    const d = distance(n, p);
    if (d < dm) [meilleur, dm] = [n, d];
  }
  return meilleur;
}
