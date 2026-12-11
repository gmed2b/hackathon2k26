import type { Cabin, Passengers } from '../../../types/api';
import type { OnboardService } from '../../../types/services';
import type { PreferenceId } from '../recommendation';
import { typeLabel } from '../filters';

/**
 * Conseiller cabine — script de la conversation.
 * Agent conversationnel local (aucun appel réseau, fonctionne hors connexion) : il pose
 * des questions fermées, une à la fois, comprend quelques formulations libres (mots-clés) et
 * traduit les réponses en critères explicables pour `recommendCombos`. Aucune donnée n'est
 * inventée : quand un souhait ne peut pas être évalué (calme, ascenseurs), l'agent le dit.
 * Ce que la réservation sait déjà n'est pas redemandé : la mobilité réduite (`passagers.mobiliteReduite`)
 * applique d'office le critère « cabine accessible ».
 */

export type QuestionId = 'type' | 'together' | 'pet' | 'seasick' | 'priorities';
export type Answers = Partial<Record<QuestionId, string[]>>;
export type IconName = 'users' | 'waves' | 'sun' | 'bed' | 'star' | 'accessibility' | 'paw' | 'utensils' | 'key' | 'check' | 'x' | 'minus';

export interface QuestionOption {
  value: string;
  label: string;
  /** Précision courte sous le libellé (ex. « 14 disponibles »). */
  hint?: string;
  icon?: IconName;
}

export interface Question {
  id: QuestionId;
  ask: string;
  /** Pourquoi la question est posée (affiché en petit sous la question). */
  why?: string;
  options: QuestionOption[];
  /** Réponse suggérée d'après la réservation (mise en avant, jamais validée à la place du passager). */
  suggested?: string;
}

export interface AdvisorContext {
  passengers: Passengers;
  required: number;
  cabins: Cabin[];
  services: OnboardService[];
}

const plural = (n: number, word: string, pluralWord = `${word}s`) => `${n} ${n > 1 ? pluralWord : word}`;

/** Libellés de la question « type de cabine » : ce que le passager voit, pas le jargon. */
const TYPE_CHOICE: Record<string, { label: string; icon: IconName }> = {
  exterieure: { label: 'Avec hublot', icon: 'sun' },
  interieure: { label: 'Sans hublot', icon: 'bed' },
  suite: { label: 'Suite', icon: 'star' },
};
const TYPE_ORDER = ['exterieure', 'interieure', 'suite'];

const TYPE_PHRASE: Record<string, string> = { exterieure: 'avec hublot', interieure: 'sans hublot', suite: 'de type suite' };
/** Nom court d'un type, pour les phrases (« toutes avec hublot »). */
export const typePhrase = (type: string) => TYPE_PHRASE[type] ?? `de type ${typeLabel(type).toLowerCase()}`;

export function restaurantDecks(services: OnboardService[]): number[] {
  return [...new Set(services.filter(s => s.category === 'restaurant').map(s => s.deck))].sort((a, b) => a - b);
}

export interface QuestionOrder {
  /**
   * La mer prévue pour la traversée justifie de parler d'abord du mal de mer (voir `seasickFirst`
   * dans seaForecastText.ts) : la question passe en tête. Sinon, elle garde sa place.
   */
  seasickFirst?: boolean;
}

/** Questions utiles pour CETTE réservation (une question sans enjeu n'est pas posée). */
export function buildQuestions(ctx: AdvisorContext, order: QuestionOrder = {}): Question[] {
  const { passengers: p, required, cabins } = ctx;
  const questions: Question[] = [];
  const seasick: Question = {
    id: 'seasick',
    ask: 'Êtes-vous sensible au mal de mer ?',
    why: order.seasickFirst
      ? 'Si oui, je vous propose une cabine où l’on sent en général moins les mouvements du navire.'
      : 'Le navire bouge en général moins au milieu, loin des bords et sur les ponts bas.',
    options: [
      { value: 'oui', label: 'Oui', icon: 'waves' },
      { value: 'peu', label: 'Un peu', icon: 'waves' },
      { value: 'non', label: 'Non', icon: 'check' },
    ],
  };
  if (order.seasickFirst) questions.push(seasick);

  const byType = new Map<string, number>();
  for (const c of cabins) byType.set(c.type, (byType.get(c.type) ?? 0) + 1);
  if (byType.size > 1) {
    const types = [...byType.keys()].sort((a, b) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99));
    questions.push({
      id: 'type',
      ask: order.seasickFirst ? 'Quel type de cabine préférez-vous ?' : 'Pour commencer, quel type de cabine préférez-vous ?',
      options: [
        ...types.map(t => ({
          value: t, label: TYPE_CHOICE[t]?.label ?? typeLabel(t), icon: TYPE_CHOICE[t]?.icon ?? 'bed',
          hint: plural(byType.get(t)!, 'disponible'),
        })),
        { value: 'egal', label: 'Peu importe', icon: 'minus' as const },
      ],
    });
  }

  if (required > 1) questions.push({
    id: 'together',
    ask: `Vous avez ${plural(required, 'cabine')} à choisir. Les voulez-vous proches les unes des autres ?`,
    why: p.enfants > 0 ? 'Pratique avec des enfants : vous restez à quelques portes.' : undefined,
    options: [
      { value: 'oui', label: 'Oui, côte à côte si possible', icon: 'users' },
      { value: 'egal', label: 'Peu importe', icon: 'minus' },
    ],
    suggested: p.enfants > 0 ? 'oui' : undefined,
  });

  if (p.animaux > 0) questions.push({
    id: 'pet',
    ask: p.animaux > 1 ? `Vos ${p.animaux} animaux dorment-ils avec vous en cabine ?` : 'Votre animal dort-il avec vous en cabine ?',
    options: [
      { value: 'oui', label: 'Oui, avec nous', icon: 'paw' },
      { value: 'non', label: 'Non', icon: 'x' },
    ],
    suggested: 'oui',
  });

  if (!order.seasickFirst) questions.push(seasick);

  questions.push({
    id: 'priorities',
    ask: 'Dernière question : autre chose d’important pour vous ?',
    options: [
      { value: 'food', label: 'Être près des restaurants', icon: 'utensils' },
      { value: 'smartlock', label: 'Ouvrir la cabine avec mon téléphone', icon: 'key' },
      { value: 'none', label: 'Non, c’est tout', icon: 'check' },
    ],
  });

  return questions;
}

/** Libellé lisible d'une réponse (bulle « passager » de la conversation). */
export function answerLabel(question: Question, values: string[]): string {
  const labels = values.map(v => question.options.find(o => o.value === v)?.label ?? v);
  return labels.length ? labels.join(', ') : 'Passer';
}

/** Réaction de l'agent à une réponse : ce qu'il en fait, et ce qu'il ne peut pas évaluer. */
export function reactionTo(id: QuestionId, values: string[], ctx: AdvisorContext): string {
  const has = (v: string) => values.includes(v);
  const count = (f: (c: Cabin) => boolean) => ctx.cabins.filter(f).length;
  switch (id) {
    case 'type': {
      const type = values.find(v => v !== 'egal');
      return type
        ? `Bien noté : ${typePhrase(type)} (${plural(count(c => c.type === type), 'disponible')}).`
        : 'Très bien, tous les types de cabine vous conviennent.';
    }
    case 'together':
      return has('oui')
        ? 'Entendu : je cherche des cabines sur le même pont, le plus près possible.'
        : 'D’accord, la distance entre vos cabines ne comptera pas.';
    case 'pet': {
      if (!has('oui')) return 'D’accord.';
      const n = count(c => c.animauxAcceptes);
      return n
        ? `Je garde au moins une cabine où les animaux sont acceptés (${plural(n, 'disponible')}).`
        : 'Aucune cabine proposée n’accepte les animaux pour votre réservation.';
    }
    case 'seasick':
      return has('non')
        ? 'Parfait, toutes les positions vous conviennent.'
        : 'Noté : je privilégie le milieu du navire, loin des bords, sur un pont bas. C’est une indication générale, pas une garantie.';
    case 'priorities': {
      const parts: string[] = [];
      if (has('food')) {
        const decks = restaurantDecks(ctx.services);
        parts.push(decks.length ? `Les restaurants sont au pont ${decks.join(', ')} : je privilégie les ponts proches.` : 'Aucun restaurant n’est référencé.');
      }
      if (has('smartlock')) parts.push('Je privilégie les cabines qui s’ouvrent avec le téléphone.');
      if (has('quiet')) parts.push('Je n’ai aucune donnée sur le bruit à bord : je ne peux pas vous garantir le calme.');
      if (has('lifts')) parts.push('Je ne mesure pas encore la distance aux ascenseurs : regardez-les sur le plan.');
      return parts.length ? parts.join(' ') : 'Très bien.';
    }
  }
}

/** Type de cabine voulu (aucun si « peu importe » ou non répondu). */
export function cabinTypeFrom(answers: Answers): string | undefined {
  return answers.type?.find(v => v !== 'egal');
}

/**
 * Ce que le conseiller dit de la mobilité réduite, en tête de conversation : une phrase si la réservation
 * la signale (le critère s'applique d'office), rien sinon.
 */
export function pmrNotice(ctx: Pick<AdvisorContext, 'passengers' | 'cabins'>): string | null {
  if (!ctx.passengers.mobiliteReduite) return null;
  const n = ctx.cabins.filter(c => c.accessiblePMR).length;
  return n
    ? `Votre réservation signale une personne à mobilité réduite : chaque proposition comprend une cabine accessible (${plural(n, 'disponible')}).`
    : 'Votre réservation signale une personne à mobilité réduite, mais aucune cabine proposée n’est indiquée accessible : signalez-le à Corsica Ferries avant le départ.';
}

/**
 * Réponses → critères de l'assistant (les mêmes que pour une cabine seule). `passengers` : la réservation,
 * qui applique d'office « cabine accessible » quand elle signale une personne à mobilité réduite.
 */
export function preferencesFrom(answers: Answers, passengers?: Pick<Passengers, 'mobiliteReduite'>): PreferenceId[] {
  // Pas de critère « famille » cabine par cabine : la capacité se juge sur l'ensemble des cabines
  // (propositions du conseiller, récapitulatif), sinon la fiche contredirait la proposition.
  const prefs = new Set<PreferenceId>();
  const has = (id: QuestionId, v: string) => answers[id]?.includes(v) ?? false;
  if (cabinTypeFrom(answers) === 'exterieure') prefs.add('outside');
  if (has('together', 'oui')) prefs.add('together');
  if (has('pet', 'oui')) prefs.add('pet');
  if (passengers?.mobiliteReduite) prefs.add('pmr');
  if (has('seasick', 'oui') || has('seasick', 'peu')) prefs.add('motion');
  for (const p of ['food', 'smartlock', 'quiet', 'lifts'] as const) if (has('priorities', p)) prefs.add(p);
  return [...prefs];
}

/* ---------- Compréhension de phrases libres (mots-clés, en français) ---------- */

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');

const NO_PMR = /(pas|aucun|sans|ni)( de| d un| besoin (de|d un))? (fauteuil|pmr|handicap|mobilite reduite|cabine accessible)/;
const PMR = /fauteuil|pmr|mobilite|handicap|bequille|deambulateur|accessible|marche difficilement/;
const NO_WINDOW_NEEDED = /pas (besoin )?(de|d un) hublot|hublot.{0,12}(pas|peu) important/;
const RULES: { id: QuestionId; value: string; test: RegExp; not?: RegExp; label: string }[] = [
  { id: 'type', value: 'egal', test: NO_WINDOW_NEEDED, label: 'hublot pas nécessaire' },
  { id: 'type', value: 'suite', test: /\bsuite\b/, not: /(tout|de|par la|a la) suite/, label: 'une suite' },
  { id: 'type', value: 'interieure', test: /interieure|sans hublot/, not: NO_WINDOW_NEEDED, label: 'sans hublot' },
  { id: 'type', value: 'exterieure', test: /hublot|fenetre|vue (sur )?(la )?mer|lumiere du jour|exterieure/, not: /sans hublot|pas (besoin )?(de|d un) hublot/, label: 'avec hublot' },
  { id: 'seasick', value: 'non', test: /(pas|jamais|aucun)( le| de)? mal de mer|pas malade/, label: 'pas de mal de mer' },
  { id: 'seasick', value: 'oui', test: /mal de mer|nausee|vomi|barbouill|tangage|roulis|malade en bateau|mouvements? du (bateau|navire)/, not: /(pas|jamais|aucun)( le| de)? mal de mer|pas malade/, label: 'sensible au mal de mer' },
  { id: 'pet', value: 'oui', test: /chien|chat\b|chiot|animal|animaux|toutou/, label: 'animal en cabine' },
  { id: 'together', value: 'oui', test: /ensemble|cote a cote|voisin|les unes? (des autres|a cote|pres)|proches? l(es|a) une?s?|regroup|meme couloir/, label: 'cabines proches' },
  { id: 'priorities', value: 'food', test: /restaurant|manger|repas|\bbars?\b|diner|dejeuner|petit[ -]?dej|self/, label: 'près des restaurants' },
  { id: 'priorities', value: 'smartlock', test: /telephone|smartphone|portable|serrure|appli|sans cle/, label: 'ouverture avec le téléphone' },
  { id: 'priorities', value: 'quiet', test: /calme|bruit|silenc|tranquil|sommeil|dormir|bebe/, label: 'le calme' },
  { id: 'priorities', value: 'lifts', test: /ascenseur|escalier/, label: 'près des ascenseurs' },
];

export interface Interpretation {
  answers: Answers;
  understood: string[];
  /** La phrase parle d'un besoin d'accessibilité : ce n'est pas une question, la réservation le dit (voir pmrNotice). */
  mentionsPmr: boolean;
}

/**
 * Comprend une phrase libre (« j’ai le mal de mer et on voyage avec notre chien »).
 * Volontairement simple et prévisible : seuls les mots-clés listés sont reconnus,
 * et l'agent répète ce qu'il a compris pour que le passager puisse corriger.
 */
export function interpret(text: string, questions: Question[]): Interpretation {
  const t = normalize(text);
  const asked = new Map(questions.map(q => [q.id, q]));
  const answers: Answers = {};
  const understood: string[] = [];
  for (const rule of RULES) {
    const question = asked.get(rule.id);
    if (!question || !rule.test.test(t) || rule.not?.test(t)) continue;
    // Un type de cabine non proposé pour cette réservation n'est pas retenu.
    if (rule.id === 'type' && !question.options.some(o => o.value === rule.value)) continue;
    const current = answers[rule.id] ?? [];
    if (rule.id === 'priorities') answers.priorities = [...current, rule.value];
    else if (!current.length) answers[rule.id] = [rule.value];
    else continue;
    understood.push(rule.label);
  }
  return { answers, understood, mentionsPmr: PMR.test(t) && !NO_PMR.test(t) };
}
