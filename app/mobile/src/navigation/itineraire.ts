import { distance, type Mode, type Noeud, type Plan, type Point, type Porte, cleArete } from './modele';

/**
 * Vitesses retenues pour estimer la durée : HYPOTHÈSES, aucune mesure à bord.
 * Marche prudente en intérieur (couloirs, bagages, roulis), escalier plus lent, ascenseur au forfait (attente comprise).
 */
export const VITESSE_MARCHE = 1.0; // m/s
export const VITESSE_ESCALIER = 0.5; // m/s le long de la volée
export const FORFAIT_ASCENSEUR = 45; // s par trajet
/** Hors PMR, l'attente de l'ascenseur compte comme 25 m de marche : l'escalier l'emporte quand il est proche. */
export const PENALITE_ASCENSEUR = 25; // m équivalents
/** Espaces où l'on arrive sans passer de porte : la destination est le point lui-même. */
const ESPACES_OUVERTS = new Set(['hall', 'couloir', 'palier', 'passage', 'escalier', 'ascenseur']);

export type Troncon = {
  de: Noeud;
  a: Noeud;
  mode: Mode;
  longueur: number;
  /** Distance cumulée depuis le départ au début du tronçon (m). */
  abscisse: number;
  nom?: string;
  /** Porte franchie par ce tronçon, s'il y en a une. */
  porte?: Porte;
};

export type PorteCible = {
  porte: Porte;
  /** Nœud devant la porte, côté couloir : fin du guidage. */
  exterieur: Noeud;
  /** Vecteur unitaire de l'extérieur vers l'intérieur (normale de la porte, orientée vers la destination). */
  normale: Point;
};

export type Itineraire = {
  planId: string;
  depart: string;
  arrivee: string;
  pmr: boolean;
  /** Tous les nœuds du plus court chemin, jusqu'au centre de la destination. */
  noeuds: string[];
  /** Tronçons du guidage, arrêtés devant la porte de la destination quand elle est connue. */
  troncons: Troncon[];
  /** Longueur guidée (m). */
  longueur: number;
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

/** Tas binaire minimal pour A*. */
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

/** Plus court chemin A* (heuristique : distance à vol d'oiseau dans le plan, admissible). */
export function plusCourtChemin(plan: Plan, depart: string, arrivee: string, opt: OptionsItineraire = {}): string[] | null {
  const but = plan.noeuds.get(arrivee);
  if (!plan.noeuds.has(depart) || !but) return null;
  const g = new Map<string, number>([[depart, 0]]);
  const prec = new Map<string, string>();
  const fermes = new Set<string>();
  const tas = new Tas();
  const h = (id: string) => distance(plan.noeuds.get(id)!, but);
  tas.pousser(depart, h(depart));
  while (tas.taille) {
    const n = tas.extraire();
    if (fermes.has(n)) continue;
    if (n === arrivee) break;
    fermes.add(n);
    const gn = g.get(n)!;
    for (const { vers, arete } of plan.voisins.get(n) ?? []) {
      if (fermes.has(vers)) continue;
      if (opt.pmr && !arete.sansMarche) continue;
      const d = gn + arete.longueur + (!opt.pmr && arete.mode === 'ascenseur' ? PENALITE_ASCENSEUR : 0);
      if (d < (g.get(vers) ?? Infinity)) {
        g.set(vers, d);
        prec.set(vers, n);
        tas.pousser(vers, d + h(vers));
      }
    }
  }
  if (!g.has(arrivee)) return null;
  const chemin = [arrivee];
  while (chemin[0] !== depart) chemin.unshift(prec.get(chemin[0])!);
  return chemin;
}

function areteEntre(plan: Plan, a: string, b: string, pmr: boolean) {
  let meilleure = null;
  for (const v of plan.voisins.get(a) ?? []) {
    if (v.vers !== b || (pmr && !v.arete.sansMarche)) continue;
    if (!meilleure || v.arete.longueur < meilleure.longueur) meilleure = v.arete;
  }
  return meilleure!;
}

/** Calcule l'itinéraire guidé entre deux nœuds du plan. */
export function calculerItineraire(plan: Plan, depart: string, arrivee: string, opt: OptionsItineraire = {}): Itineraire | null {
  const pmr = !!opt.pmr;
  const chemin = plusCourtChemin(plan, depart, arrivee, { pmr });
  if (!chemin) return null;

  const tous: Troncon[] = [];
  let s = 0;
  for (let i = 0; i + 1 < chemin.length; i++) {
    const ar = areteEntre(plan, chemin[i], chemin[i + 1], pmr);
    const de = plan.noeuds.get(chemin[i])!;
    const a = plan.noeuds.get(chemin[i + 1])!;
    const longueur = ar.mode === 'marche' ? distance(de, a) : ar.longueur;
    tous.push({ de, a, mode: ar.mode, longueur, abscisse: s, nom: ar.nom, porte: plan.portesParArete.get(cleArete(de.id, a.id)) });
    s += longueur;
  }

  // Porte de la destination : la dernière porte franchie qui ouvre sur l'espace de la destination.
  const fin = plan.noeuds.get(arrivee)!;
  let porteCible: PorteCible | null = null;
  let coupe = tous.length;
  const typeEspace = plan.espaces.find((e) => e.id === fin.espace)?.type;
  if (fin.espace && !(typeEspace && ESPACES_OUVERTS.has(typeEspace))) {
    for (let i = tous.length - 1; i >= 0; i--) {
      const t = tous[i];
      if (t.mode !== 'marche') break;
      if (t.porte && t.porte.espaces.includes(fin.espace) && t.de.espace !== fin.espace) {
        const l = distance(t.de, t.a) || 1;
        porteCible = { porte: t.porte, exterieur: t.de, normale: { x: (t.a.x - t.de.x) / l, y: (t.a.y - t.de.y) / l } };
        coupe = i;
        break;
      }
    }
  }
  const troncons = tous.slice(0, coupe);
  const longueur = troncons.length ? troncons[troncons.length - 1].abscisse + troncons[troncons.length - 1].longueur : 0;
  const cible = porteCible
    ? { ...porteCible.porte.milieu, niveau: porteCible.porte.niveau }
    : { x: fin.x, y: fin.y, niveau: fin.niveau };

  let dureeS = 0;
  for (let i = 0; i < troncons.length; i++) {
    const t = troncons[i];
    if (t.mode === 'marche') dureeS += t.longueur / VITESSE_MARCHE;
    else if (t.mode === 'escalier') dureeS += t.longueur / VITESSE_ESCALIER;
    else if (i === 0 || troncons[i - 1].mode !== 'ascenseur') dureeS += FORFAIT_ASCENSEUR;
  }

  return { planId: plan.id, depart, arrivee, pmr, noeuds: chemin, troncons, longueur, porteCible, cible, dureeS };
}

/** Nœud du graphe le plus proche d'un point, sur un niveau (pour repartir d'une position ou d'un QR). */
export function noeudLePlusProche(plan: Plan, niveau: string, p: Point, filtre?: (n: Noeud) => boolean): Noeud | null {
  let meilleur: Noeud | null = null;
  let dm = Infinity;
  for (const n of plan.noeuds.values()) {
    if (n.niveau !== niveau || !plan.voisins.has(n.id) || (filtre && !filtre(n))) continue;
    const d = distance(n, p);
    if (d < dm) [meilleur, dm] = [n, d];
  }
  return meilleur;
}
