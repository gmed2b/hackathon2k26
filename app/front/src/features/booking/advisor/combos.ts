import type { Cabin, Passengers } from '../../../types/api';
import type { PlanCabin, Zone } from '../../../types/ship';
import type { OnboardService } from '../../../types/services';
import { MOTION_WHY, motionFacts, type PreferenceId, type Verdict } from '../recommendation';
import { restaurantDecks, typePhrase } from './questions';

/**
 * Le conseiller propose des COMBINAISONS de cabines (autant que la réservation en demande),
 * pas seulement des cabines isolées : la capacité, l'animal, la mobilité réduite et la
 * proximité se jugent sur l'ensemble. Chaque critère est justifié ou déclaré non évaluable.
 */

export type ComboCriterionId = 'capacity' | 'type' | Exclude<PreferenceId, 'family'>;

export interface ComboCriterion {
  id: ComboCriterionId;
  label: string;
  verdict: Verdict;
  reason: string;
  points: number;
  max: number;
  /** Mal de mer : où sont les cabines (« au milieu du navire, loin des bords, sur le pont le plus bas proposé (7) »). */
  place?: string;
}

export interface Combo {
  cabins: Cabin[];
  criteria: ComboCriterion[];
  score: number;
  max: number;
  /** Ponts concernés, du plus bas au plus haut. */
  decks: number[];
  /** Résumé court de l'emplacement (« Pont 7 · milieu du navire »). */
  where: string;
}

export interface ComboContext {
  passengers: Passengers;
  required: number;
  locate: (cabin: Cabin) => PlanCabin | undefined;
  services: OnboardService[];
  planLength: number;
  /** Largeur du plan (roulis) ; sans elle, la distance aux bords n'est pas évaluée. */
  planWidth?: number;
  /** 2 si le passager est sujet au mal de mer, 1 s'il l'est un peu. */
  motionWeight?: number;
  /** Type de cabine voulu (« exterieure », « interieure », « suite »), s'il y en a un. */
  cabinType?: string;
  /** Nom des niveaux du modèle (« Pont 7 », « 1er étage ») ; « Pont N » par défaut. */
  deckTitle?: (deck: number) => string;
}

export interface ComboResult {
  combos: Combo[];
  /** Exigences qu'aucune combinaison ne peut satisfaire (dites au passager, jamais cachées). */
  unmet: string[];
}

export const COMBO_LABELS: Record<ComboCriterionId, string> = {
  capacity: 'Places pour tout le monde',
  type: 'Type de cabine',
  pmr: 'Accessibilité',
  pet: 'Votre animal',
  together: 'Cabines proches',
  motion: 'Mal de mer',
  outside: 'Hublot',
  food: 'Restaurants',
  smartlock: 'Ouverture par téléphone',
  quiet: 'Calme',
  lifts: 'Ascenseurs',
};

const ZONE_SHORT: Record<Zone, string> = { avant: 'avant du navire', centre: 'milieu du navire', arriere: 'arrière du navire', inconnue: 'zone inconnue' };
/** 40 unités de plan ≈ largeur d'une cabine (mesure sur les SVG fournis). */
const CABIN_WIDTH = 40;
const MAX_ENUMERATION = 60_000;

const list = (cabins: Cabin[]) => cabins.map(c => c.numero).join(', ');
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

function combinations<T>(items: T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (start: number, acc: T[]) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i <= items.length - (k - acc.length); i++) { acc.push(items[i]); pick(i + 1, acc); acc.pop(); }
  };
  pick(0, []);
  return out;
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

export function describeWhere(cabins: Cabin[], locate: ComboContext['locate'], deckTitle?: ComboContext['deckTitle']): { decks: number[]; where: string } {
  const decks = [...new Set(cabins.map(c => c.pont))].sort((a, b) => a - b);
  const zones = [...new Set(cabins.map(c => locate(c)?.zone ?? 'inconnue'))];
  const names = decks.map(d => deckTitle?.(d) ?? `Pont ${d}`);
  const deckText = names.length === 1 ? names[0]
    : names.every((n, i) => n === `Pont ${decks[i]}`) ? `Ponts ${decks.slice(0, -1).join(', ')} et ${decks[decks.length - 1]}`
    : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`;
  const zoneText = zones.length === 1 && zones[0] !== 'inconnue' ? ` · ${ZONE_SHORT[zones[0]]}` : '';
  return { decks, where: deckText + zoneText };
}

function evaluate(cabins: Cabin[], prefs: Set<PreferenceId>, ctx: ComboContext, lowestDeck: number): ComboCriterion[] {
  const out: ComboCriterion[] = [];
  const add = (id: ComboCriterionId, verdict: Verdict, points: number, max: number, reason: string) =>
    out.push({ id, label: COMBO_LABELS[id], verdict, points, max, reason });
  const n = cabins.length;

  const people = ctx.passengers.adultes + ctx.passengers.enfants;
  const capacity = cabins.reduce((s, c) => s + c.capacite, 0);
  if (people > 0) {
    capacity >= people
      ? add('capacity', 'oui', 3, 3, `${capacity} places pour ${plural(people, 'passager')}.`)
      : add('capacity', 'non', 0, 3, `${capacity} places pour ${plural(people, 'passager')} : il en manque ${people - capacity}.`);
  }

  if (ctx.cabinType) {
    const ok = cabins.filter(c => c.type === ctx.cabinType);
    const name = typePhrase(ctx.cabinType);
    if (ok.length === n) add('type', 'oui', 3, 3, n > 1 ? `Toutes ${name}.` : `Cabine ${name}.`);
    else if (ok.length) add('type', 'partiel', 1, 3, `Cabine ${list(ok)} ${name}, pas les autres.`);
    else add('type', 'non', 0, 3, `Aucune ${name}.`);
  }

  if (prefs.has('pmr')) {
    const ok = cabins.filter(c => c.accessiblePMR);
    ok.length
      ? add('pmr', 'oui', 3, 3, `Cabine ${list(ok)} indiquée accessible par la réservation.`)
      : add('pmr', 'non', 0, 3, 'Aucune de ces cabines n’est indiquée accessible.');
  }

  if (prefs.has('pet')) {
    const ok = cabins.filter(c => c.animauxAcceptes);
    ok.length
      ? add('pet', 'oui', 3, 3, `Animaux acceptés en cabine ${list(ok)}.`)
      : add('pet', 'non', 0, 3, 'Aucune de ces cabines n’accepte les animaux.');
  }

  if (prefs.has('together') && n > 1) {
    const plans = cabins.map(c => ctx.locate(c));
    if (plans.some(p => !p)) add('together', 'non-evaluable', 0, 0, 'Emplacement d’une cabine absent des plans fournis.');
    else if (new Set(cabins.map(c => c.pont)).size > 1) add('together', 'non', 0, 2, `Sur des ponts différents (${[...new Set(cabins.map(c => c.pont))].join(' et ')}).`);
    else {
      let far = 0;
      for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length; j++) {
        far = Math.max(far, Math.hypot(plans[i]!.center[0] - plans[j]!.center[0], plans[i]!.center[1] - plans[j]!.center[1]));
      }
      const away = Math.max(1, Math.round(far / CABIN_WIDTH));
      if (away <= 2) add('together', 'oui', 2, 2, `Même pont, à ${away === 1 ? 'environ une largeur' : 'environ 2 largeurs'} de cabine l’une de l’autre sur le plan.`);
      else if (away <= 6) add('together', 'partiel', 1, 2, `Même pont, à environ ${away} largeurs de cabine sur le plan.`);
      else add('together', 'non', 0, 2, `Même pont mais éloignées (environ ${away} largeurs de cabine).`);
    }
  }

  if (prefs.has('motion')) {
    // Tangage (milieu de la longueur), roulis (loin des bords) et hauteur (pont bas) : voir motionFacts.
    const w = ctx.motionWeight ?? 1;
    const facts = cabins.map(c => { const p = ctx.locate(c); return p ? motionFacts(c, p, { planLength: ctx.planLength, planWidth: ctx.planWidth, lowestDeck }) : null; });
    if (facts.some(f => !f)) add('motion', 'non-evaluable', 0, 0, 'Emplacement d’une cabine absent des plans fournis.');
    else {
      const withSides = facts.every(f => f!.lateral !== null);
      const per = withSides ? 3 : 2;
      const avg = facts.reduce((s, f) => s + Number(f!.central) + Number(f!.axis) + Number(f!.low), 0) / n;
      const count = (k: 'central' | 'axis' | 'low') => facts.filter(f => f![k]).length;
      const [central, axis, low] = [count('central'), count('axis'), count('low')];
      const parts = [
        central === n ? 'au milieu du navire' : central ? `${central} sur ${n} au milieu du navire` : 'loin du milieu du navire',
        withSides ? (axis === n ? 'loin des bords' : axis ? `${axis} sur ${n} loin des bords` : 'côté bord') : null,
        low === n ? `sur le pont le plus bas proposé (${lowestDeck})` : low ? `${low} sur ${n} sur le pont le plus bas (${lowestDeck})` : `au-dessus du pont ${lowestDeck}`,
      ].filter(Boolean).join(', ');
      add('motion', avg >= per - 0.5 ? 'oui' : avg >= 1 ? 'partiel' : 'non', avg * w, per * w,
        `${parts[0].toUpperCase()}${parts.slice(1)}. ${MOTION_WHY}`);
      out[out.length - 1].place = parts;
    }
  }

  if (prefs.has('outside') && !ctx.cabinType) {
    const ok = cabins.filter(c => c.type === 'exterieure');
    if (ok.length === n) add('outside', 'oui', 2, 2, n > 1 ? 'Toutes avec hublot.' : 'Avec hublot.');
    else if (ok.length) add('outside', 'partiel', 1, 2, `Hublot en cabine ${list(ok)} seulement.`);
    else add('outside', 'non', 0, 2, n > 1 ? 'Sans hublot.' : 'Sans hublot.');
  }

  if (prefs.has('food')) {
    const decks = restaurantDecks(ctx.services);
    if (!decks.length) add('food', 'non-evaluable', 0, 0, 'Aucun restaurant référencé.');
    else {
      const gaps = cabins.map(c => Math.min(...decks.map(d => Math.abs(d - c.pont))));
      const avg = gaps.reduce((s, g) => s + (g === 0 ? 2 : g === 1 ? 1 : 0), 0) / n;
      const worst = Math.max(...gaps);
      add('food', avg >= 2 ? 'oui' : avg >= 1 ? 'partiel' : 'non', avg, 2,
        `Restaurants au pont ${decks.join(', ')} : ${worst === 0 ? 'même pont' : worst === 1 ? 'un pont d’écart' : `jusqu’à ${worst} ponts d’écart`}. Distance sur le pont non évaluable.`);
    }
  }

  if (prefs.has('smartlock')) {
    const ok = cabins.filter(c => c.serrureConnectee);
    if (ok.length === n) add('smartlock', 'oui', 1, 1, n > 1 ? 'Toutes s’ouvrent avec l’application mobile.' : 'S’ouvre avec l’application mobile.');
    else if (ok.length) add('smartlock', 'partiel', 0.5, 1, `Serrure connectée en cabine ${list(ok)} seulement.`);
    else add('smartlock', 'non', 0, 1, 'Serrures classiques.');
  }

  if (prefs.has('quiet')) add('quiet', 'non-evaluable', 0, 0, 'Aucune donnée sur le bruit à bord : impossible à garantir.');
  if (prefs.has('lifts')) add('lifts', 'non-evaluable', 0, 0, 'Distance aux ascenseurs pas encore prise en compte (ils figurent sur le plan).');
  return out;
}

const HARD: ComboCriterionId[] = ['capacity', 'type', 'pmr', 'pet'];

/**
 * Classe les combinaisons possibles et en retient `limit`, sans réutiliser une cabine d'une
 * proposition à l'autre quand c'est possible (de vraies alternatives, pas des variantes).
 */
export function recommendCombos(cabins: Cabin[], preferences: PreferenceId[], ctx: ComboContext, limit = 3): ComboResult {
  const k = Math.max(1, Math.min(ctx.required, cabins.length));
  if (!cabins.length) return { combos: [], unmet: [] };
  const prefs = new Set(preferences);
  const lowestDeck = Math.min(...cabins.map(c => c.pont));

  const candidates: Cabin[][] = binomial(cabins.length, k) <= MAX_ENUMERATION
    ? combinations(cabins, k)
    : greedySeeds(cabins, k, prefs, ctx, lowestDeck);

  // Les graines gloutonnes peuvent aboutir au même ensemble : une seule fois chacun.
  const seen = new Set<string>();
  const unique = candidates.filter(set => {
    const key = set.map(c => c.numero).sort().join('+');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let scored: Combo[] = unique.map(set => {
    const criteria = evaluate(set, prefs, ctx, lowestDeck);
    const { decks, where } = describeWhere(set, ctx.locate, ctx.deckTitle);
    return {
      cabins: [...set].sort((a, b) => a.numero.localeCompare(b.numero, 'fr', { numeric: true })),
      criteria,
      score: criteria.reduce((s, c) => s + c.points, 0),
      max: criteria.reduce((s, c) => s + c.max, 0),
      decks,
      where,
    };
  });

  // Exigences fortes : on écarte les combinaisons qui les ratent… sauf si aucune ne peut les tenir.
  const unmet: string[] = [];
  for (const id of HARD) {
    const ok = scored.filter(c => c.criteria.find(x => x.id === id)?.verdict !== 'non');
    if (ok.length) scored = ok;
    else if (scored.some(c => c.criteria.some(x => x.id === id))) unmet.push(COMBO_LABELS[id]);
  }

  scored.sort((a, b) => b.score / (b.max || 1) - a.score / (a.max || 1) || b.score - a.score
    || a.cabins[0].numero.localeCompare(b.cabins[0].numero, 'fr', { numeric: true }));

  const picked: Combo[] = [];
  const used = new Set<string>();
  for (const combo of scored) {
    if (picked.length >= limit) break;
    if (combo.cabins.some(c => used.has(c.numero))) continue;
    picked.push(combo);
    combo.cabins.forEach(c => used.add(c.numero));
  }
  for (const combo of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(combo)) picked.push(combo);
  }
  return { combos: picked, unmet };
}

/** Pour les grandes réservations : une graine par cabine, complétée au mieux cabine par cabine. */
function greedySeeds(cabins: Cabin[], k: number, prefs: Set<PreferenceId>, ctx: ComboContext, lowestDeck: number): Cabin[][] {
  const score = (set: Cabin[]) => evaluate(set, prefs, { ...ctx, required: set.length }, lowestDeck).reduce((s, c) => s + c.points, 0);
  return cabins.map(seed => {
    const set = [seed];
    while (set.length < k) {
      let best: Cabin | null = null;
      let bestScore = -Infinity;
      for (const c of cabins) {
        if (set.includes(c)) continue;
        const s = score([...set, c]);
        if (s > bestScore) { bestScore = s; best = c; }
      }
      if (!best) break;
      set.push(best);
    }
    return set;
  });
}

/** Nombre de critères satisfaits (pleinement) sur les critères évaluables. */
export function matchCount(combo: Combo): { met: number; total: number } {
  const evaluable = combo.criteria.filter(c => c.verdict !== 'non-evaluable');
  return { met: evaluable.filter(c => c.verdict === 'oui').length, total: evaluable.length };
}
