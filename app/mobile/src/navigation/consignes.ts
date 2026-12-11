import type { Itineraire, Troncon } from './itineraire';
import {
  angleNormalise,
  cap,
  distance,
  niveauDe,
  simplifier,
  vectoriel,
  type Noeud,
  type Plan,
  type Point,
} from './modele';

export type Picto =
  | 'tout-droit'
  | 'gauche'
  | 'droite'
  | 'legerement-gauche'
  | 'legerement-droite'
  | 'demi-tour'
  | 'monter'
  | 'descendre'
  | 'ascenseur'
  | 'porte-gauche'
  | 'porte-droite'
  | 'porte-devant'
  | 'arrivee';

export type Etape = {
  index: number;
  type: 'marche' | 'virage' | 'escalier' | 'ascenseur' | 'porte' | 'arrivee';
  picto: Picto;
  /** Consigne courte, affichée en grand. */
  texte: string;
  /** Précision affichée sous la consigne. */
  detail: string | null;
  /** Phrase lue par la synthèse vocale et annoncée à VoiceOver (nombres écrits en toutes lettres si besoin). */
  annonce: string;
  /** Distance arrondie à parcourir pendant l'étape (m), ou null. */
  distance: number | null;
  niveau: string;
  /** Niveau d'arrivée d'un escalier ou d'un ascenseur. */
  versNiveau: string | null;
  /** Abscisses (m le long de l'itinéraire) du début et de la fin de l'étape. */
  debut: number;
  fin: number;
  /** Portion du tracé à mettre en évidence sur le plan (même niveau). */
  trace: Point[];
  /** Escalier ou ascenseur : couleur et pictogramme de sa signalétique (« bleu », « hippocampe »), s'ils sont connus. */
  couleur?: string | null;
  pictogramme?: string | null;
};

export type Consignes = {
  etapes: Etape[];
  /** Distance arrondie (m). */
  distance: number;
  /** Durée estimée arrondie (min), au moins 1. */
  dureeMin: number;
  /** « Environ 3 min · 120 m » */
  resume: string;
};

export type OptionsConsignes = {
  nomDestination: string;
  nomDepart?: string;
};

/** Seuils d'angle des virages (NavCog3 : léger 22,5–60°, normal 60–120°, grand au-delà). */
export const SEUIL_TOUT_DROIT = (30 * Math.PI) / 180;
export const SEUIL_LEGER = (60 * Math.PI) / 180;
export const SEUIL_DEMI_TOUR = (150 * Math.PI) / 180;
/**
 * En passant d'un lieu à un autre (d'un hall à une coursive), un changement de direction de moins de 40° ne se dit pas :
 * on « continue ». Les coudes d'un couloir ou les détours dans un hall ne se disent jamais : le lieu guide.
 */
export const SEUIL_DECISION = (40 * Math.PI) / 180;
/** Tolérance de simplification du tracé (m) : absorbe le décalage des nœuds de porte. */
const TOLERANCE_TRACE = { batiment: 0.8, navire: 1.5 };
/** Un lieu plus court (palier, sas, passage, intérieur d'une cage d'escalier) se fond dans ses voisins. */
const LIEU_COURT = 3;
/** On ne donne la distance que d'un lieu assez long pour qu'elle aide (longue coursive, garage). */
const DISTANCE_UTILE = 20;
/** Au départ, on ne sait pas dans quel sens le passager regarde : un demi-tour avant ces mètres-là ne veut rien dire. */
const DEPART_SANS_SENS = 15;
/** Fenêtres de mesure du changement de direction à l'entrée d'un lieu (m) : avant et après la limite. */
const FENETRE_AVANT = 2.5;
const FENETRE_APRES = 3;
/** Dernier tronçon droit qui sert à situer la porte de la destination (m). */
const TRONCON_REFERENCE = 3;
/** Distance latérale maximale d'une porte comptée le long d'un couloir (m). */
const LATERAL_PORTE = 4;
/** Longueur maximale d'une consigne affichée (caractères) : au-delà, la fin passe dans la précision. */
const LONGUEUR_TEXTE = 60;

// ——— Textes ———

/** Arrondi des distances annoncées : au mètre sous 10 m, à 5 m sous 50 m, à 10 m au-delà. */
export function arrondirDistance(m: number): number {
  if (m < 1.5) return 1;
  if (m < 10) return Math.round(m);
  if (m < 50) return Math.round(m / 5) * 5;
  return Math.round(m / 10) * 10;
}

const m = (d: number) => `${arrondirDistance(d)} m`;
const metresParles = (d: number) => {
  const r = arrondirDistance(d);
  return r === 1 ? '1 mètre' : `${r} mètres`;
};

export function ordinal(n: number): string {
  return n === 1 ? '1re' : `${n}e`;
}

const ORDINAUX = ['première', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'];
export function ordinalParle(n: number): string {
  return ORDINAUX[n - 1] ?? `${n}e`;
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** « au pont 8 », « au 1er étage », « à l’entresol » : préposition et article devant un nom de niveau. */
export function aLArticle(nomNiveau: string): string {
  return /^[aeéèêiîoôuûh]/i.test(nomNiveau) ? `à l’${nomNiveau}` : `au ${nomNiveau}`;
}

/** « jusqu’à l’escalier B », « jusqu’aux ascenseurs avant », « jusqu’au hall » */
function jusqua(nom: string): string {
  if (nom.startsWith('les ')) return `jusqu’aux ${nom.slice(4)}`;
  if (nom.startsWith('le ')) return `jusqu’au ${nom.slice(3)}`;
  return `jusqu’à ${nom}`;
}

/** « Suivez les panneaux bleus à l’hippocampe » : la signalétique d'un escalier, quand elle est connue. */
export function panneaux(couleur: string | null | undefined, pictogramme: string | null | undefined): string | null {
  if (!couleur && !pictogramme) return null;
  const c = couleur ? ` ${couleur}${couleur.endsWith('s') ? '' : 's'}` : '';
  const p = pictogramme ? ` ${/^[aeéèêiîoôuûh]/i.test(pictogramme) ? 'à l’' : 'au '}${pictogramme}` : '';
  return `Suivez les panneaux${c}${p}`;
}

export function formaterDuree(min: number): string {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

/**
 * Nom d'un escalier ou d'un ascenseur sans son pictogramme quand la signalétique est dite à part :
 * « l’escalier vert (poisson) » → « l’escalier vert » (les panneaux « verts au poisson » sont dans la précision).
 */
function nomTransport(t: Troncon): string {
  const nom = t.nom ?? (t.mode === 'ascenseur' ? 'l’ascenseur' : 'l’escalier');
  return t.pictogramme ? nom.replace(` (${t.pictogramme})`, '') : nom;
}

/** Première phrase qui tient dans la barre de consigne. */
function premiereQuiTient(...candidats: (string | null)[]): string {
  const ok = candidats.filter((c): c is string => !!c);
  return ok.find((c) => c.length <= LONGUEUR_TEXTE) ?? ok[ok.length - 1];
}

// ——— Découpage en jambes (à pied, sur un niveau) et changements d'étage ———

type PointJambe = Point & { s: number; noeud: Noeud; espace: string | null };
type Jambe = { niveau: string; points: PointJambe[]; troncons: Troncon[] };
type Groupe = { type: 'jambe'; jambe: Jambe } | { type: 'transport'; troncons: Troncon[] };

function grouper(troncons: Troncon[]): Groupe[] {
  const g: Groupe[] = [];
  for (const t of troncons) {
    const der = g[g.length - 1];
    if (t.mode === 'marche') {
      if (der?.type === 'jambe' && der.jambe.niveau === t.de.niveau) {
        der.jambe.troncons.push(t);
        der.jambe.points.push({ x: t.a.x, y: t.a.y, s: t.abscisse + t.longueur, noeud: t.a, espace: t.espace });
      } else {
        g.push({
          type: 'jambe',
          jambe: {
            niveau: t.de.niveau,
            troncons: [t],
            points: [
              { x: t.de.x, y: t.de.y, s: t.abscisse, noeud: t.de, espace: t.espace },
              { x: t.a.x, y: t.a.y, s: t.abscisse + t.longueur, noeud: t.a, espace: t.espace },
            ],
          },
        });
      }
    } else if (der?.type === 'transport' && der.troncons[0].mode === t.mode) der.troncons.push(t);
    else g.push({ type: 'transport', troncons: [t] });
  }
  return g;
}

/** Sommets utiles d'une jambe : simplification puis suppression des « virages » de moins de 30°. */
function sommets(j: Jambe, tolerance: number): PointJambe[] {
  let pts = simplifier(j.points, tolerance).map((i) => j.points[i]);
  let change = true;
  while (change && pts.length > 2) {
    change = false;
    for (let i = 1; i < pts.length - 1; i++) {
      const v = angleNormalise(cap(pts[i], pts[i + 1]) - cap(pts[i - 1], pts[i]));
      if (Math.abs(v) < SEUIL_TOUT_DROIT || distance(pts[i - 1], pts[i]) < 0.3) {
        pts = [...pts.slice(0, i), ...pts.slice(i + 1)];
        change = true;
        break;
      }
    }
  }
  return pts;
}

/** Point de la jambe à une abscisse (bornée aux extrémités de la jambe). */
function pointA(j: Jambe, s: number): Point {
  const P = j.points;
  if (s <= P[0].s) return P[0];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i];
    const b = P[i + 1];
    if (s > b.s) continue;
    const u = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }
  return P[P.length - 1];
}

/** Points de la jambe entre deux abscisses. */
function portion(j: Jambe, s0: number, s1: number): Point[] {
  const r: Point[] = [];
  const P = j.points;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i];
    const b = P[i + 1];
    if (b.s < s0 || a.s > s1) continue;
    const l = b.s - a.s || 1;
    const t0 = Math.max(0, (s0 - a.s) / l);
    const t1 = Math.min(1, (s1 - a.s) / l);
    if (!r.length) r.push({ x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 });
    r.push({ x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 });
  }
  return r;
}

/**
 * Changement de direction en passant l'abscisse s : cap des derniers mètres avant, comparé au cap des premiers mètres
 * après. Les fenêtres lissent les petits zigzags (porte décalée, sas) : seul le vrai virage reste. Null si on ne sait pas.
 */
function virageA(j: Jambe, s: number): number | null {
  const debut = j.points[0].s;
  const fin = j.points[j.points.length - 1].s;
  const s0 = Math.max(debut, s - FENETRE_AVANT);
  const s1 = Math.min(fin, s + FENETRE_APRES);
  if (s - s0 < 0.4 || s1 - s < 0.4) return null;
  const a = pointA(j, s0);
  const b = pointA(j, s);
  const c = pointA(j, s1);
  if (distance(a, b) < 0.3 || distance(b, c) < 0.3) return null;
  return angleNormalise(cap(b, c) - cap(a, b));
}

type Direction = { picto: Picto; cote: string; demiTour: boolean };

/** Direction à dire pour un virage, ou null s'il est négligeable (on continue). */
function direction(angle: number | null): Direction | null {
  if (angle == null || Math.abs(angle) < SEUIL_DECISION) return null;
  const a = Math.abs(angle);
  const cote = angle > 0 ? 'droite' : 'gauche';
  if (a >= SEUIL_DEMI_TOUR) return { picto: 'demi-tour', cote: '', demiTour: true };
  if (a < SEUIL_LEGER) return { picto: angle > 0 ? 'legerement-droite' : 'legerement-gauche', cote: `légèrement à ${cote}`, demiTour: false };
  return { picto: angle > 0 ? 'droite' : 'gauche', cote: `à ${cote}`, demiTour: false };
}

// ——— Lieux traversés : couloirs, halls, paliers, escaliers ———

type Famille = 'couloir' | 'hall' | 'palier' | 'garage' | 'exterieur' | 'salle' | 'cabine' | 'transport' | 'autre';

/** Types d'espace du modèle cf-navire regroupés selon ce qu'on y fait à pied. */
const FAMILLES: Record<string, Famille> = {
  couloir: 'couloir',
  coursive: 'couloir',
  hall: 'hall',
  palier: 'palier',
  garage: 'garage',
  'pont-exterieur': 'exterieur',
  escalier: 'transport',
  ascenseur: 'transport',
  rampe: 'transport',
  cabine: 'cabine',
  amphi: 'salle',
  restaurant: 'salle',
  self: 'salle',
  bar: 'salle',
  salon: 'salle',
  salle: 'salle',
  boutique: 'salle',
  'espace-enfants': 'salle',
  sanitaires: 'salle',
};

/** « le restaurant », « du restaurant » : le nom d'un lieu avec ses articles. */
const NOMS: Record<string, { le: string; du: string }> = {
  hall: { le: 'le hall', du: 'du hall' },
  palier: { le: 'le palier', du: 'du palier' },
  garage: { le: 'le garage', du: 'du garage' },
  'pont-exterieur': { le: 'le pont extérieur', du: 'du pont extérieur' },
  cabine: { le: 'la cabine', du: 'de la cabine' },
  amphi: { le: 'l’amphithéâtre', du: 'de l’amphithéâtre' },
  restaurant: { le: 'le restaurant', du: 'du restaurant' },
  self: { le: 'le self', du: 'du self' },
  bar: { le: 'le bar', du: 'du bar' },
  salon: { le: 'le salon', du: 'du salon' },
  salle: { le: 'la salle', du: 'de la salle' },
  boutique: { le: 'la boutique', du: 'de la boutique' },
  'espace-enfants': { le: 'l’espace enfants', du: 'de l’espace enfants' },
  sanitaires: { le: 'les toilettes', du: 'des toilettes' },
};

/** Un espace du modèle traversé à pied (ou plusieurs, après fusion), entre deux abscisses de l'itinéraire. */
type Lieu = { espace: string | null; type: string | null; famille: Famille; s0: number; s1: number };

const longueur = (l: Lieu) => l.s1 - l.s0;

function nomLieu(plan: Plan, l: Lieu): { le: string; du: string } {
  if (l.famille === 'couloir') return plan.type === 'navire' ? { le: 'la coursive', du: 'de la coursive' } : { le: 'le couloir', du: 'du couloir' };
  return (l.type && NOMS[l.type]) || { le: 'le passage', du: 'du passage' };
}

/** Les espaces traversés par une jambe, dans l'ordre. */
function lieuxDe(plan: Plan, j: Jambe): Lieu[] {
  const r: Lieu[] = [];
  for (const t of j.troncons) {
    const fin = t.abscisse + t.longueur;
    const der = r[r.length - 1];
    if (der && der.espace === t.espace) {
      der.s1 = fin;
      continue;
    }
    const e = t.espace ? plan.espaces.find((x) => x.id === t.espace) : undefined;
    r.push({ espace: t.espace, type: e?.type ?? null, famille: e ? (FAMILLES[e.type] ?? 'autre') : 'autre', s0: t.abscisse, s1: fin });
  }
  return r;
}

/** Ce qu'on fait dans un lieu, selon la direction prise en y entrant (minuscule initiale). */
function actionLieu(plan: Plan, l: Lieu, d: Direction | null, estDestination: boolean): string {
  const n = nomLieu(plan, l);
  if (d?.demiTour) return `faites demi-tour, puis ${actionLieu(plan, l, null, estDestination)}`;
  const c = d?.cote;
  switch (l.famille) {
    case 'couloir':
      return c ? `prenez ${n.le} ${c}` : `suivez ${n.le}`;
    case 'hall':
    case 'palier':
    case 'garage':
      return c ? `allez ${c} dans ${n.le}` : `traversez ${n.le}`;
    case 'exterieur':
      return c ? `passez ${c} sur le pont extérieur` : 'passez par le pont extérieur';
    case 'salle':
    case 'cabine':
      if (estDestination) return c ? `entrez ${c} dans ${n.le}` : `entrez dans ${n.le}`;
      return c ? `entrez ${c} dans ${n.le} et traversez-le` : `traversez ${n.le}`;
    default:
      return c ? `tournez ${c}` : 'continuez tout droit';
  }
}

/** « au bout du couloir », « au fond du hall » : là où l'on arrive en suivant un lieu jusqu'au bout. */
function auBoutDe(plan: Plan, l: Lieu | null): string {
  if (!l) return 'au bout';
  const n = nomLieu(plan, l);
  if (l.famille === 'couloir') return `au bout ${n.du}`;
  if (l.famille === 'hall' || l.famille === 'garage' || l.famille === 'salle') return `au fond ${n.du}`;
  return 'au bout';
}

/** Rang de la porte cible parmi les portes du même côté le long du dernier tronçon droit. */
export function compterPortes(
  plan: Plan,
  it: Itineraire,
  A: Point,
  B: Point,
  sectionNoeuds: Set<string>,
  sectionEspaces: Set<string>,
): { rang: number; cote: 'gauche' | 'droite' | 'devant'; distance: number } | null {
  const pc = it.porteCible;
  if (!pc) return null;
  const longueurAB = distance(A, B);
  if (longueurAB < 0.5) return null;
  const dx = (B.x - A.x) / longueurAB;
  const dy = (B.y - A.y) / longueurAB;
  const situer = (p: Point) => {
    const s = (p.x - A.x) * dx + (p.y - A.y) * dy;
    const lat = vectoriel(dx, dy, p.x - A.x, p.y - A.y);
    return { s, lat };
  };
  const c = situer(pc.porte.milieu);
  // Le chemin du graphe mène au milieu de la porte : son côté se lit sur la normale de la porte (vers la pièce),
  // comparée au sens de la marche. Normale dans l'axe de la marche : la porte est devant.
  const n = pc.normale;
  if (n.x * dx + n.y * dy > Math.cos((50 * Math.PI) / 180)) return { rang: 1, cote: 'devant', distance: Math.max(0, c.s) };
  const droite = vectoriel(dx, dy, n.x, n.y) > 0;
  const cote = droite ? 'droite' : 'gauche';
  const franchies = new Set(it.troncons.filter((t) => t.porte).map((t) => t.porte!.id));
  let avant = 0;
  for (const p of plan.portes) {
    if (p.niveau !== pc.porte.niveau || p.id === pc.porte.id || p.nature === 'baie' || franchies.has(p.id)) continue;
    const pertinente = p.espaces.some((e) => sectionEspaces.has(e)) || (!!p.noeud && sectionNoeuds.has(p.noeud));
    if (!pertinente) continue;
    // Une porte du même côté, plus près que la nôtre le long du couloir ; pas celle du coin où l'on vient de tourner.
    const q = situer(p.milieu);
    if (q.s < 1 || q.s > c.s - 0.3 || Math.abs(q.lat - c.lat) > LATERAL_PORTE) continue;
    if (q.lat - c.lat > 0.2 === droite || (Math.abs(q.lat - c.lat) <= 0.2 && Math.abs(q.lat) > 0.2 && q.lat > 0 === droite)) avant++;
  }
  return { rang: avant + 1, cote, distance: Math.max(0, c.s) };
}

/**
 * Transforme un itinéraire en étapes lisibles, en français, qui parlent des lieux du bord :
 * « Sortez de la cabine, puis prenez la coursive à gauche », « Au bout du couloir, montez l’escalier A… »,
 * « Traversez le garage jusqu’à l’escalier vert ».
 *
 * - Une étape par lieu où l'on entre en changeant de direction (au moins 40°) ; on continue tout droit d'un lieu à
 *   l'autre sans nouvelle étape. Les coudes d'un couloir et les détours dans un hall ne font pas d'étape : le lieu guide.
 * - Paliers, sas, intérieur des cages d'escalier et passages de moins de 3 m se fondent dans leurs voisins.
 * - Les mètres ne sont donnés que pour un lieu d'au moins 20 m (longue coursive, garage).
 * - Escaliers et ascenseurs : une étape, avec leur signalétique ; la porte de la destination : comptée, ou « au bout ».
 */
export function genererConsignes(plan: Plan, it: Itineraire, opt: OptionsConsignes): Consignes {
  const etapes: Omit<Etape, 'index'>[] = [];
  const groupes = grouper(it.troncons);
  const nomDest = opt.nomDestination;
  const espaceDestination = plan.noeuds.get(it.arrivee)?.espace ?? null;
  /** Dernier lieu décrit avant un escalier ou un ascenseur : « Au bout du couloir, montez… ». */
  let lieuAvant: Lieu | null = null;

  groupes.forEach((g, gi) => {
    if (g.type === 'transport') {
      const t0 = g.troncons[0];
      const tn = g.troncons[g.troncons.length - 1];
      const dest = niveauDe(plan, tn.a.niveau);
      const depuis = niveauDe(plan, t0.de.niveau);
      const monte = dest.ordre > depuis.ordre;
      const nom = nomTransport(t0);
      const signaletique = panneaux(t0.couleur, t0.pictogramme);
      const verbe = t0.mode === 'ascenseur' ? 'Prenez' : monte ? 'Montez' : 'Descendez';
      const base = `${verbe} ${nom} jusqu’${aLArticle(dest.nom)}`;
      const auBout = lieuAvant?.famille === 'couloir' ? auBoutDe(plan, lieuAvant) : null;
      const avecBout = auBout ? `${majuscule(auBout)}, ${minuscule(base)}` : null;
      const texte = premiereQuiTient(avecBout, base);
      const detail = [texte === base && auBout ? majuscule(auBout) : null, signaletique].filter(Boolean).join(' · ') || null;
      etapes.push({
        type: t0.mode === 'ascenseur' ? 'ascenseur' : 'escalier',
        picto: t0.mode === 'ascenseur' ? 'ascenseur' : monte ? 'monter' : 'descendre',
        texte,
        detail,
        annonce: `${avecBout ?? base}.${signaletique ? ` ${signaletique}.` : ''}`,
        distance: null,
        niveau: t0.de.niveau,
        versNiveau: tn.a.niveau,
        debut: t0.abscisse,
        fin: tn.abscisse + tn.longueur,
        trace: [t0.de],
        couleur: t0.couleur ?? null,
        pictogramme: t0.pictogramme ?? null,
      });
      lieuAvant = null;
      return;
    }

    const j = g.jambe;
    const debutJambe = j.points[0].s;
    const finJambe = j.points[j.points.length - 1].s;
    const precedent = groupes[gi - 1];
    const suivant = groupes[gi + 1];
    const transportSuivant = suivant?.type === 'transport' ? suivant.troncons[0] : null;
    const derniere = gi === groupes.length - 1;
    let lieux = lieuxDe(plan, j);

    // Ce qu'on quitte en commençant la jambe : l'escalier, l'ascenseur, la cabine ou la salle du départ.
    let sortie: string | null = null;
    if (precedent?.type === 'transport') {
      sortie = precedent.troncons[0].mode === 'ascenseur' ? 'Sortez de l’ascenseur' : 'Sortez de l’escalier';
      while (lieux.length && (lieux[0].famille === 'transport' || lieux[0].famille === 'palier' || longueur(lieux[0]) < LIEU_COURT)) lieux.shift();
    } else if (gi === 0 && lieux.length > 1 && (lieux[0].famille === 'cabine' || lieux[0].famille === 'salle')) {
      sortie = `Sortez ${nomLieu(plan, lieux[0]).du}`;
      lieux.shift();
    }
    // Avant un escalier ou un ascenseur : son palier et sa cage font partie de l'étape suivante.
    if (transportSuivant) {
      while (lieux.length && (lieux[lieux.length - 1].famille === 'transport' || lieux[lieux.length - 1].famille === 'palier' || longueur(lieux[lieux.length - 1]) < LIEU_COURT))
        lieux.pop();
    }
    // Paliers, sas et passages trop courts pour qu'on les nomme.
    lieux = lieux.filter((l) => longueur(l) >= LIEU_COURT);

    // Étapes : un nouveau lieu commence une étape quand on y entre en tournant ; sinon il prolonge l'étape en cours.
    type Bloc = { lieux: Lieu[]; dir: Direction | null };
    const blocs: Bloc[] = [];
    // Au départ d'un garage (la voiture), on ne connaît pas l'orientation du passager et le garage est ouvert :
    // ses allées, et les passages entre deux (dont le palier d'un ascenseur qu'on longe sans le prendre), ne font qu'un
    // lieu jusqu'à ce qu'on en sorte (« Traversez le garage jusqu'à l'escalier vert » ; les panneaux font le reste).
    // Sinon le graphe des allées donnerait des virages parasites.
    if (gi === 0 && !sortie && lieux[0]?.famille === 'garage') {
      const ouvert = (l: Lieu) => l.famille === 'garage' || l.famille === 'autre' || l.famille === 'transport' || l.famille === 'palier';
      let k = 1;
      while (k < lieux.length && ouvert(lieux[k])) k++;
      lieux = [{ ...lieux[0], s1: lieux[k - 1].s1 }, ...lieux.slice(k)];
    }
    lieux.forEach((l, i) => {
      const angle = i === 0 && !sortie ? null : virageA(j, l.s0);
      let d = direction(angle);
      if (d?.demiTour && gi === 0 && !sortie && l.s0 - debutJambe < DEPART_SANS_SENS) d = null;
      if (i > 0 && !d) {
        // Tout droit : même étape. Deux garages ou deux coursives à la suite ne font qu'un lieu (« sur 100 m »).
        const enCours = blocs[blocs.length - 1].lieux;
        const der = enCours[enCours.length - 1];
        if (der.famille === l.famille) enCours[enCours.length - 1] = { ...der, s1: l.s1 };
        else enCours.push(l);
      } else blocs.push({ lieux: [l], dir: d });
    });

    blocs.forEach((b, bi) => {
      const premier = b.lieux[0];
      const dernier = b.lieux[b.lieux.length - 1];
      const principal = b.lieux.reduce((x, y) => (longueur(y) > longueur(x) ? y : x));
      const debut = bi === 0 ? debutJambe : premier.s0;
      const fin = bi === blocs.length - 1 ? (transportSuivant || derniere ? finJambe : dernier.s1) : blocs[bi + 1].lieux[0].s0;
      const estDest = (l: Lieu) => derniere && !it.porteCible && l.espace === espaceDestination;
      const prefixe = bi === 0 ? sortie : null;

      // En sortant d'une cabine, la porte donne de face sur la coursive : on tourne franchement, pas « légèrement ».
      const dir = prefixe && gi === 0 && b.dir && !b.dir.demiTour ? { ...b.dir, picto: b.dir.picto.replace('legerement-', '') as Picto, cote: b.dir.cote.replace('légèrement ', '') } : b.dir;
      const a1 = actionLieu(plan, premier, dir, estDest(premier));
      const a2 = principal !== premier && principal.famille !== premier.famille && longueur(principal) >= 6 ? actionLieu(plan, principal, null, estDest(principal)) : null;
      // Vers un escalier ou un ascenseur, depuis un hall ou un garage : « … jusqu’à l’escalier vert ».
      const v = bi === blocs.length - 1 && transportSuivant && dernier.famille !== 'couloir' ? jusqua(nomTransport(transportSuivant)) : null;
      const long = longueur(principal) >= DISTANCE_UTILE ? principal : null;
      const surLong = long ? `sur ${m(longueur(long))}` : null;

      // La phrase complète est lue ; la consigne affichée garde ce qui tient, dans l'ordre : la sortie, le premier lieu,
      // le lieu principal, l'escalier visé. Ce qui ne tient pas passe dans la précision.
      const phrase = (p: boolean, avec2: boolean, avecV: boolean, puis: boolean) => {
        const actions = `${a1}${avec2 && a2 ? `, puis ${a2}` : ''}${avecV && v ? ` ${v}` : ''}`;
        return p && prefixe ? `${prefixe}, ${puis && !(avec2 && a2) ? 'puis ' : ''}${actions}` : majuscule(actions);
      };
      const essais: [boolean, boolean, boolean][] = prefixe
        ? [[true, true, true], [true, true, false], [true, false, true], [true, false, false], [false, true, true], [false, false, true], [false, false, false]]
        : [[false, true, true], [false, true, false], [false, false, true], [false, false, false]];
      let choix = essais[essais.length - 1];
      let texte = phrase(...choix, false);
      for (const e of essais) {
        const t = [phrase(...e, true), phrase(...e, false)].find((x) => x.length <= LONGUEUR_TEXTE);
        if (t) {
          choix = e;
          texte = t;
          break;
        }
      }
      const [avecP, avec2, avecV] = choix;
      const complet = phrase(true, true, true, true);

      const signaletique = bi === blocs.length - 1 && transportSuivant ? panneaux(transportSuivant.couleur, transportSuivant.pictogramme) : null;
      const detail =
        [
          prefixe && !avecP ? prefixe : null,
          a2 && !avec2 ? `Puis ${a2}${long === principal && surLong ? ` ${surLong}` : ''}` : null,
          v && !avecV ? majuscule(v) : null,
          surLong && !(a2 && !avec2 && long === principal) ? majuscule(surLong) : null,
          signaletique,
        ]
          .filter(Boolean)
          .join(' · ') || null;
      etapes.push({
        type: dir ? 'virage' : 'marche',
        picto: dir?.picto ?? 'tout-droit',
        texte,
        detail,
        annonce: `${complet}${long ? `, sur ${metresParles(longueur(long))}` : ''}.${signaletique ? ` ${signaletique}.` : ''}`,
        distance: arrondirDistance(fin - debut),
        niveau: j.niveau,
        versNiveau: null,
        debut,
        fin,
        trace: portion(j, debut, fin),
      });
    });
    lieuAvant = lieux[lieux.length - 1] ?? null;

    if (!derniere) return;

    // La porte de la destination, située sur le dernier tronçon droit d'au moins 3 m : comptée parmi les portes
    // du même côté, ou « au bout du couloir, à gauche » quand elle est juste après le dernier coin.
    const S = sommets(j, TOLERANCE_TRACE[plan.type]);
    let k = S.length - 1;
    while (k > 1 && S[k].s - S[k - 1].s < TRONCON_REFERENCE) k--;
    const A = S[k - 1];
    const B = S[k];
    const auBout = k < S.length - 1;
    const sectionNoeuds = new Set<string>();
    const sectionEspaces = new Set<string>();
    for (const p of j.points) {
      if (p.s < A.s - 0.01) continue;
      sectionNoeuds.add(p.noeud.id);
      if (p.espace) sectionEspaces.add(p.espace);
    }
    const r = compterPortes(plan, it, A, B, sectionNoeuds, sectionEspaces);
    if (r) {
      const lieuRef = lieuxDe(plan, j).find((l) => l.s0 <= (A.s + B.s) / 2 && l.s1 >= (A.s + B.s) / 2) ?? null;
      let texte: string;
      let annonce: string;
      let detail: string | null = null;
      if (auBout) {
        const bout = auBoutDe(plan, lieuRef);
        texte = r.cote === 'devant' ? `${nomDest} : ${bout}` : `${nomDest} : ${bout}, à ${r.cote}`;
        annonce = r.cote === 'devant' ? `${nomDest} : ${bout}, la porte devant vous.` : `${nomDest} : ${bout}, la porte est à ${r.cote}.`;
      } else if (r.cote === 'devant') {
        texte = `${nomDest} : la porte devant vous`;
        annonce = `${nomDest} : la porte est devant vous.`;
      } else if (r.rang <= ORDINAUX.length) {
        texte = `${nomDest} : ${ordinal(r.rang)} porte à ${r.cote}`;
        annonce = `${nomDest} : ${ordinalParle(r.rang)} porte à ${r.cote}.`;
        detail = r.rang > 1 ? `Comptez les portes à ${r.cote}` : null;
      } else {
        texte = `${nomDest} : porte à ${r.cote}`;
        annonce = `${nomDest} : la porte est à ${r.cote}.`;
      }
      etapes.push({
        type: 'porte',
        picto: r.cote === 'devant' ? 'porte-devant' : r.cote === 'gauche' ? 'porte-gauche' : 'porte-droite',
        texte,
        detail,
        annonce,
        distance: null,
        niveau: j.niveau,
        versNiveau: null,
        debut: Math.max(A.s + 0.5, it.longueur - 4),
        fin: it.longueur,
        trace: portion(j, A.s, it.longueur),
      });
    }
  });

  const finNiveau = it.cible.niveau;
  etapes.push({
    type: 'arrivee',
    picto: 'arrivee',
    texte: 'Vous y êtes',
    detail: nomDest,
    annonce: `Vous y êtes : ${nomDest}.`,
    distance: null,
    niveau: finNiveau,
    versNiveau: null,
    debut: it.longueur,
    fin: it.longueur,
    trace: [it.cible],
  });

  // Les débuts doivent croître : une étape « porte » ne commence jamais avant l'étape qui la précède.
  for (let i = 1; i < etapes.length; i++) if (etapes[i].debut < etapes[i - 1].debut) etapes[i].debut = etapes[i - 1].debut;

  const dureeMin = Math.max(1, Math.round(it.dureeS / 60));
  const distanceTotale = arrondirDistance(it.longueur);
  return {
    etapes: etapes.map((e, index) => ({ ...e, index })),
    distance: distanceTotale,
    dureeMin,
    resume: `Environ ${formaterDuree(dureeMin)} · ${distanceTotale} m`,
  };
}
