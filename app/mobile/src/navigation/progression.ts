import { trouverRepere } from './adaptateur';
import { arrondirDistance, type Consignes } from './consignes';
import { FORFAIT_ASCENSEUR, VITESSE_ESCALIER, VITESSE_MARCHE, type Itineraire, type Troncon } from './itineraire';
import { angleNormalise, distance, projeter, type Plan, type Point } from './modele';

/** Position fournie par le localisateur (ou la simulation), dans le repère du plan. */
export type Position = Point & {
  niveau: string;
  /** Cap de marche ou de l'appareil, en radians dans le repère du plan (atan2(dy, dx), y vers le bas). */
  cap?: number | null;
  /** Rayon d'incertitude (m). */
  incertitude?: number | null;
};

/** Seuils du suivi (docs/recherche/localisation-etat-de-l-art.md, § 5), à régler à la fac. */
export const SEUILS = {
  /** Arrivé à moins de 1,5 m de la porte… */
  arrivee: 1.5,
  /** … si l'incertitude est assez faible. */
  incertitudeArrivee: 2,
  /** Dépassé de plus de 3 m : demi-tour. */
  depasse: 3,
  /** Écart à l'itinéraire au-delà duquel on recalcule. */
  horsItineraire: 5,
  /** Recul toléré sur l'abscisse, pour ne pas sauter sur un tronçon parallèle déjà fait. */
  recul: 4,
  /** Distance à la porte en dessous de laquelle on dit de quel côté elle est. */
  annoncePorte: 5,
  /** On passe à l'étape suivante un peu avant le virage. */
  anticipation: 1,
} as const;

export type EtatSuivi = { abscisse: number; etape: number };

export type Suivi = {
  etat: 'en-route' | 'arrive' | 'depasse' | 'hors-itineraire';
  etape: number;
  abscisse: number;
  /** Distance entre la position et l'itinéraire (m). */
  ecart: number;
  /** Distance restante jusqu'à la destination (m, non arrondie). */
  restant: number;
  /** Distance jusqu'au début de l'étape suivante (m), ou null. */
  versProchaine: number | null;
  /** Côté de la porte de destination, quand on en est proche. */
  cotePorte: 'gauche' | 'droite' | 'devant' | 'derriere' | null;
  /** Phrase courte à afficher et à annoncer, ou null. */
  message: string | null;
  recalculer: boolean;
};

const marche = (it: Itineraire, niveau: string) => it.troncons.filter((t) => t.mode === 'marche' && t.de.niveau === niveau);

/** Point de l'itinéraire à une abscisse donnée, sur un niveau. */
function pointA(troncons: Troncon[], s: number): Point | null {
  for (const t of troncons) {
    if (s < t.abscisse - 1e-6 || s > t.abscisse + t.longueur + 1e-6) continue;
    const u = t.longueur ? (s - t.abscisse) / t.longueur : 0;
    return { x: t.de.x + (t.a.x - t.de.x) * u, y: t.de.y + (t.a.y - t.de.y) * u };
  }
  return null;
}

/** Cap de l'itinéraire autour d'une abscisse (sur 2 m), sur un niveau. */
export function capItineraire(it: Itineraire, niveau: string, s: number): number | null {
  const T = marche(it, niveau);
  if (!T.length) return null;
  const fin = T[T.length - 1].abscisse + T[T.length - 1].longueur;
  const a = pointA(T, Math.max(T[0].abscisse, Math.min(s, fin) - 1));
  const b = pointA(T, Math.min(fin, Math.max(s, T[0].abscisse) + 1));
  if (!a || !b || distance(a, b) < 1e-3) return null;
  return Math.atan2(b.y - a.y, b.x - a.x);
}

/**
 * Ce qu'il reste à parcourir depuis l'abscisse s : distance (m) et durée estimée (s), avec les mêmes hypothèses
 * de vitesse que l'itinéraire (marche, escalier, forfait d'ascenseur compté tant qu'on n'en est pas sorti).
 */
export function restant(it: Itineraire, s: number): { distance: number; dureeS: number } {
  let dureeS = 0;
  let d = 0;
  for (let i = 0; i < it.troncons.length; i++) {
    const t = it.troncons[i];
    const fin = t.abscisse + t.longueur;
    if (fin <= s) continue;
    const reste = fin - Math.max(s, t.abscisse);
    d += reste;
    if (t.mode === 'marche') dureeS += reste / VITESSE_MARCHE;
    else if (t.mode === 'escalier') dureeS += reste / VITESSE_ESCALIER;
    else if (i === 0 || it.troncons[i - 1].mode !== 'ascenseur' || it.troncons[i - 1].abscisse + it.troncons[i - 1].longueur <= s) dureeS += FORFAIT_ASCENSEUR;
  }
  return { distance: d, dureeS };
}

function nomDestination(c: Consignes): string {
  return c.etapes[c.etapes.length - 1]?.detail ?? 'la destination';
}

/** Situe une position sur l'itinéraire et en déduit l'étape, l'arrivée, le côté de la porte ou le dépassement. */
export function suivre(it: Itineraire, c: Consignes, pos: Position, precedent?: EtatSuivi): Suivi {
  const derniere = c.etapes.length - 1;
  const prec = precedent ?? { abscisse: 0, etape: 0 };
  const T = marche(it, pos.niveau);
  const nom = nomDestination(c);

  if (!T.length) {
    // Niveau absent du trajet à pied (dans l'ascenseur, ou étage inattendu) : on garde l'étape en cours.
    return {
      etat: 'en-route', etape: prec.etape, abscisse: prec.abscisse, ecart: 0, restant: Math.max(0, it.longueur - prec.abscisse),
      versProchaine: null, cotePorte: null, message: null, recalculer: false,
    };
  }

  // Projection sur les tronçons du niveau, sans revenir en arrière de plus de `recul`.
  const chercher = (avecRecul: boolean) => {
    let m = { s: NaN, d: Infinity, score: Infinity };
    for (const t of T) {
      const r = projeter(pos, t.de, t.a);
      const s = t.abscisse + r.t * t.longueur;
      if (avecRecul && s < prec.abscisse - SEUILS.recul) continue;
      const score = r.d + Math.max(0, prec.abscisse - s) * 0.5;
      if (score < m.score) m = { s, d: r.d, score };
    }
    return m;
  };
  let p = chercher(!!precedent);
  if (!Number.isFinite(p.score)) p = chercher(false);
  let s = p.s;
  let ecart = p.d;

  // Au-delà de la fin : prolongement de la dernière direction de marche.
  const L = it.longueur;
  const surDernierNiveau = it.cible.niveau === pos.niveau;
  let depasse = 0;
  if (surDernierNiveau && s >= L - 0.5) {
    const a = pointA(T, Math.max(T[0].abscisse, L - 3));
    const b = pointA(T, L);
    if (a && b && distance(a, b) > 0.3) {
      const r = projeter(pos, a, b);
      const sExt = L - distance(a, b) + r.tBrut * distance(a, b);
      if (sExt > L) {
        depasse = sExt - L;
        s = sExt;
        // Écart mesuré au prolongement du couloir, pas au bout de l'itinéraire.
        const l = distance(a, b);
        ecart = Math.min(ecart, Math.abs(((b.x - a.x) * (pos.y - a.y) - (b.y - a.y) * (pos.x - a.x)) / l));
      }
    }
  }

  const restant = Math.max(0, L - s);
  const dCible = surDernierNiveau ? distance(pos, it.cible) : Infinity;
  const incertitude = pos.incertitude ?? 0;

  // Côté de la porte : cap (ou, à défaut, sens de l'itinéraire) comparé à la normale de la porte.
  let cotePorte: Suivi['cotePorte'] = null;
  if (it.porteCible && surDernierNiveau && L - s <= SEUILS.annoncePorte && L - s >= -SEUILS.depasse) {
    const h = pos.cap ?? capItineraire(it, pos.niveau, Math.min(s, L));
    if (h != null) {
      const n = it.porteCible.normale;
      const a = angleNormalise(Math.atan2(n.y, n.x) - h);
      const abs = Math.abs(a);
      cotePorte = abs < Math.PI / 4 ? 'devant' : abs > (3 * Math.PI) / 4 ? 'derriere' : a > 0 ? 'droite' : 'gauche';
    }
  }

  const etapeA = (abscisse: number) => {
    let e = 0;
    for (let i = 0; i < derniere; i++) if (c.etapes[i].debut <= abscisse + SEUILS.anticipation) e = i;
    // Jamais avant une étape déjà validée (QR, bouton), sauf si l'on a vraiment reculé.
    return abscisse >= prec.abscisse - SEUILS.recul ? Math.max(e, Math.min(prec.etape, derniere - 1)) : e;
  };

  const base = { abscisse: s, ecart, restant, cotePorte, recalculer: false };

  if (dCible <= SEUILS.arrivee && incertitude <= SEUILS.incertitudeArrivee) {
    return { ...base, etat: 'arrive', etape: derniere, restant: 0, versProchaine: null, message: `Vous y êtes : ${nom}.` };
  }
  if (depasse > SEUILS.depasse && ecart <= SEUILS.horsItineraire) {
    const recul = arrondirDistance(depasse);
    return {
      ...base,
      etat: 'depasse',
      etape: derniere - 1,
      versProchaine: null,
      message: `Vous avez dépassé ${nom}. Faites demi-tour : c’est à ${recul} m derrière vous.`,
    };
  }
  if (ecart > SEUILS.horsItineraire) {
    return {
      ...base,
      etat: 'hors-itineraire',
      etape: etapeA(s),
      versProchaine: null,
      message: 'Vous vous éloignez de l’itinéraire. Nouveau calcul.',
      recalculer: true,
    };
  }

  const etape = etapeA(s);
  const suivante = c.etapes[etape + 1];
  const versProchaine = suivante && etape + 1 < derniere ? Math.max(0, suivante.debut - s) : null;
  let message: string | null = null;
  if (cotePorte) {
    message =
      cotePorte === 'devant'
        ? `${nom} : la porte est devant vous.`
        : cotePorte === 'derriere'
          ? `${nom} : la porte est derrière vous.`
          : `${nom} : la porte est à votre ${cotePorte}.`;
  } else if (dCible <= SEUILS.arrivee) {
    message = `Vous approchez de ${nom}.`;
  }
  return { ...base, etat: 'en-route', etape, versProchaine, message };
}

/**
 * Étape validée par un QR code scanné : on se place au repère ; s'il est au pied d'un escalier ou d'un ascenseur
 * du trajet, l'étape devient ce changement d'étage ; s'il est à l'arrivée d'un changement d'étage, l'étape qui suit.
 */
export function etapePourRepere(plan: Plan, it: Itineraire, c: Consignes, cleRepere: string): { etape: number; abscisse: number } | null {
  const r = trouverRepere(plan, cleRepere);
  if (!r) return null;
  const T = marche(it, r.niveau);
  if (!T.length) return null;
  let best = { s: 0, d: Infinity };
  for (const t of T) {
    const p = projeter(r, t.de, t.a);
    if (p.d < best.d) best = { s: t.abscisse + p.t * t.longueur, d: p.d };
  }
  if (best.d > 8) return null;
  const derniere = c.etapes.length - 1;
  let etape = 0;
  for (let i = 0; i < derniere; i++) if (c.etapes[i].debut <= best.s + SEUILS.anticipation) etape = i;
  // Un QR de palier, à quelques mètres d'un escalier ou d'un ascenseur du trajet : l'étape devient ce changement d'étage.
  const transport = c.etapes.findIndex(
    (e, i) => i > etape && (e.type === 'escalier' || e.type === 'ascenseur') && e.debut - best.s >= -0.5 && e.debut - best.s <= 6,
  );
  if (transport >= 0) etape = transport;
  return { etape, abscisse: best.s };
}
