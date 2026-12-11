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
/** Tolérance de simplification du tracé (m) : absorbe le décalage des nœuds de porte. */
const TOLERANCE_TRACE = { batiment: 0.8, navire: 1.5 };
/** Un tronçon plus court est fusionné avec le virage suivant (« Tournez à droite, puis à gauche »). */
const SEGMENT_COURT = 2;
/** Distance latérale maximale d'une porte comptée le long d'un couloir (m). */
const LATERAL_PORTE = 4;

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

/** « au pont 8 », « au 1er étage », « à l’entresol » : préposition et article devant un nom de niveau. */
export function aLArticle(nomNiveau: string): string {
  return /^[aeéèêiîoôuûh]/i.test(nomNiveau) ? `à l’${nomNiveau}` : `au ${nomNiveau}`;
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

// ——— Découpage ———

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

function virage(angle: number): { picto: Picto; texte: string; parle: string } {
  const a = Math.abs(angle);
  const cote = angle > 0 ? 'droite' : 'gauche';
  if (a >= SEUIL_DEMI_TOUR) return { picto: 'demi-tour', texte: 'Faites demi-tour', parle: 'Faites demi-tour' };
  if (a < SEUIL_LEGER)
    return { picto: angle > 0 ? 'legerement-droite' : 'legerement-gauche', texte: `Tournez légèrement à ${cote}`, parle: `Tournez légèrement à ${cote}` };
  return { picto: angle > 0 ? 'droite' : 'gauche', texte: `Tournez à ${cote}`, parle: `Tournez à ${cote}` };
}

/** Verbe du tronçon selon l'espace le plus long à traverser : « Longez la coursive », « Traversez le hall ». */
function verbe(plan: Plan, j: Jambe, s0: number, s1: number): string {
  if (plan.niveauxSansPlan.includes(j.niveau)) return 'Avancez';
  const longueurs = new Map<string, number>();
  for (const t of j.troncons) {
    const a = Math.max(s0, t.abscisse);
    const b = Math.min(s1, t.abscisse + t.longueur);
    if (b <= a) continue;
    const e = t.espace ?? '';
    longueurs.set(e, (longueurs.get(e) ?? 0) + (b - a));
  }
  const id = [...longueurs.entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
  const type = plan.espaces.find((e) => e.id === id)?.type;
  switch (type) {
    case 'coursive':
    case 'couloir':
      return plan.type === 'navire' ? 'Longez la coursive' : 'Longez le couloir';
    case 'hall':
      return 'Traversez le hall';
    case 'palier':
      return 'Traversez le palier';
    case 'garage':
      return 'Traversez le garage';
    case 'pont-exterieur':
      return 'Longez le pont extérieur';
    case 'amphi':
      return 'Traversez l’amphithéâtre';
    case 'restaurant':
    case 'self':
    case 'bar':
    case 'salon':
    case 'salle':
      return 'Traversez la salle';
    default:
      return 'Avancez';
  }
}

/** Ce qu'on fait sur un tronçon droit : « longez le couloir sur 15 m » ou « rejoignez l’ascenseur, à 5 m ». */
function action(plan: Plan, j: Jambe, s0: number, s1: number, versTransport: string | null) {
  const d = s1 - s0;
  if (versTransport)
    return { texte: `Rejoignez ${versTransport}, à ${m(d)}`, parle: `rejoignez ${versTransport}, à ${metresParles(d)}` };
  const v = verbe(plan, j, s0, s1);
  return { texte: `${v} sur ${m(d)}`, parle: `${v.charAt(0).toLowerCase()}${v.slice(1)} sur ${metresParles(d)}` };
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
  const longueur = distance(A, B);
  if (longueur < 0.5) return null;
  const dx = (B.x - A.x) / longueur;
  const dy = (B.y - A.y) / longueur;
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

/** Transforme un itinéraire en étapes lisibles, en français. */
export function genererConsignes(plan: Plan, it: Itineraire, opt: OptionsConsignes): Consignes {
  const etapes: Omit<Etape, 'index'>[] = [];
  const groupes = grouper(it.troncons);
  const nomDest = opt.nomDestination;

  groupes.forEach((g, gi) => {
    if (g.type === 'transport') {
      const t0 = g.troncons[0];
      const tn = g.troncons[g.troncons.length - 1];
      const dest = niveauDe(plan, tn.a.niveau);
      const depuis = niveauDe(plan, t0.de.niveau);
      const monte = dest.ordre > depuis.ordre;
      const nom = t0.nom ?? (t0.mode === 'ascenseur' ? 'l’ascenseur' : 'l’escalier');
      const signaletique = panneaux(t0.couleur, t0.pictogramme);
      const base = {
        niveau: t0.de.niveau,
        versNiveau: tn.a.niveau,
        debut: t0.abscisse,
        fin: tn.abscisse + tn.longueur,
        distance: null,
        trace: [t0.de],
        detail: signaletique,
        couleur: t0.couleur ?? null,
        pictogramme: t0.pictogramme ?? null,
      };
      const jusqua = `jusqu’${aLArticle(dest.nom)}`;
      const texte = t0.mode === 'ascenseur' ? `Prenez ${nom} ${jusqua}` : `${monte ? 'Montez' : 'Descendez'} ${nom} ${jusqua}`;
      const annonce = `${texte}.${signaletique ? ` ${signaletique}.` : ''}`;
      if (t0.mode === 'ascenseur') etapes.push({ ...base, type: 'ascenseur', picto: 'ascenseur', texte, annonce });
      else etapes.push({ ...base, type: 'escalier', picto: monte ? 'monter' : 'descendre', texte, annonce });
      return;
    }

    const j = g.jambe;
    const S = sommets(j, TOLERANCE_TRACE[plan.type]);
    const suivant = groupes[gi + 1];
    const versTransport = suivant?.type === 'transport' ? (suivant.troncons[0].nom ?? 'l’escalier') : null;
    const derniere = gi === groupes.length - 1;
    const precedent = groupes[gi - 1];

    const sortie = precedent?.type === 'transport' ? (precedent.troncons[0].mode === 'ascenseur' ? 'Sortez de l’ascenseur' : 'Quittez l’escalier') : null;
    // En sortant d'un ascenseur ou d'un escalier, un premier tronçon très court se fond dans le virage qui suit.
    const sortieFusionnee = !!sortie && S.length > 2 && S[1].s - S[0].s < 3;

    // Première étape de la jambe : le premier tronçon droit.
    if (!sortieFusionnee) {
      const fin = S.length > 2 ? S[1] : S[S.length - 1];
      const a = action(plan, j, S[0].s, fin.s, S.length === 2 ? versTransport : null);
      let texte = a.texte;
      let detail: string | null = opt.nomDepart && gi === 0 ? `Départ : ${opt.nomDepart}` : null;
      let annonce = `${majuscule(a.parle)}.`;
      if (sortie) {
        detail = texte;
        texte = sortie;
        annonce = `${sortie}, puis ${a.parle}.`;
      }
      etapes.push({
        type: 'marche',
        picto: 'tout-droit',
        texte,
        detail,
        annonce,
        distance: arrondirDistance(fin.s - S[0].s),
        niveau: j.niveau,
        versNiveau: null,
        debut: S[0].s,
        fin: fin.s,
        trace: portion(j, S[0].s, fin.s),
      });
    }

    // Un virage par sommet, suivi du tronçon droit qui le suit.
    for (let k = 1; k < S.length - 1; k++) {
      const kDebut = k;
      const v = virage(angleNormalise(cap(S[k], S[k + 1]) - cap(S[k - 1], S[k])));
      let texte = v.texte;
      let parle = v.parle;
      if (k === 1 && sortieFusionnee) {
        const suite = v.texte.charAt(0).toLowerCase() + v.texte.slice(1);
        texte = `En sortant, ${suite}`;
        parle = `${sortie}, puis ${suite}`;
      }
      let kFin = k + 1;
      // Tronçon très court entre deux virages : une seule consigne.
      if (kFin < S.length - 1 && S[kFin].s - S[k].s < SEGMENT_COURT) {
        const v2 = virage(angleNormalise(cap(S[kFin], S[kFin + 1]) - cap(S[kFin - 1], S[kFin])));
        const suite = v2.texte.replace(/^Tournez /, '').replace(/^Faites /, 'faites ');
        texte = `${v.texte}, puis ${suite}`;
        parle = `${v.parle}, puis ${suite}`;
        kFin++;
        k++;
      }
      const dernierTroncon = kFin === S.length - 1;
      const a = action(plan, j, S[kFin - 1].s, S[kFin].s, dernierTroncon ? versTransport : null);
      etapes.push({
        type: 'virage',
        picto: v.picto,
        texte,
        detail: `Puis ${a.texte.charAt(0).toLowerCase()}${a.texte.slice(1)}`,
        annonce: `${parle}, puis ${a.parle}.`,
        distance: arrondirDistance(S[kFin].s - S[kFin - 1].s),
        niveau: j.niveau,
        versNiveau: null,
        debut: kDebut === 1 && sortieFusionnee ? S[0].s : S[kDebut].s,
        fin: S[kFin].s,
        trace: portion(j, kDebut === 1 && sortieFusionnee ? S[0].s : S[kDebut].s, S[kFin].s),
      });
    }

    if (!derniere) return;

    // La porte de la destination, comptée le long du dernier tronçon droit.
    const A = S[S.length - 2];
    const B = S[S.length - 1];
    const sectionNoeuds = new Set<string>();
    const sectionEspaces = new Set<string>();
    for (const p of j.points) {
      if (p.s < A.s - 0.01) continue;
      sectionNoeuds.add(p.noeud.id);
      if (p.espace) sectionEspaces.add(p.espace);
    }
    const r = compterPortes(plan, it, A, B, sectionNoeuds, sectionEspaces);
    if (r) {
      let texte: string;
      let annonce: string;
      if (r.cote === 'devant') {
        texte = `${nomDest} : la porte devant vous`;
        annonce = `${nomDest} : la porte est devant vous.`;
      } else if (r.rang <= ORDINAUX.length) {
        texte = `${nomDest} : ${ordinal(r.rang)} porte à ${r.cote}`;
        annonce = `${nomDest} : ${ordinalParle(r.rang)} porte à ${r.cote}.`;
      } else {
        texte = `${nomDest} : porte à ${r.cote}`;
        annonce = `${nomDest} : la porte est à ${r.cote}.`;
      }
      etapes.push({
        type: 'porte',
        picto: r.cote === 'devant' ? 'porte-devant' : r.cote === 'gauche' ? 'porte-gauche' : 'porte-droite',
        texte,
        detail: r.rang <= ORDINAUX.length && r.cote !== 'devant' ? `Comptez les portes à ${r.cote} depuis le dernier virage` : null,
        annonce,
        distance: null,
        niveau: j.niveau,
        versNiveau: null,
        debut: Math.max(A.s + 0.5, it.longueur - 4),
        fin: it.longueur,
        trace: portion(j, A.s, B.s),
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
