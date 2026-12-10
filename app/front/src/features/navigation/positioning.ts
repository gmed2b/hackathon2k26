import type { ShipConfig, PlanCabin, Zone, Side } from '../../types/ship';
import type { OnboardService } from '../../types/services';
import { findPlanCabin } from '../../data/ships';

/** Position du passager : un pont, et si possible une cabine repère présente sur le plan. */
export interface Position {
  deck: number;
  cabin?: string;
  source: 'qr' | 'saisie' | 'reservation';
}

export type Destination =
  | { kind: 'cabine'; deck: number; numero: string }
  | { kind: 'service'; service: OnboardService };

/**
 * Format des QR codes de localisation (proposition) :
 *   URL du module avec ?ship=MSE&at=cabin:7348   (ouvre directement le module depuis l'appareil photo)
 *   ou texte court  FP1:MSE:D7:C7348  /  FP1:MSE:D9
 */
export function parseLocationCode(text: string, ship: ShipConfig): { ok: true; position: Position } | { ok: false; message: string } {
  const raw = text.trim();
  let shipCode: string | null = null;
  let deck: number | null = null;
  let cabin: string | undefined;
  const short = /^FP1:([A-Z0-9]{2,6}):D(\d{1,2})(?::C(\d{3,5}))?$/i.exec(raw);
  if (short) {
    shipCode = short[1].toUpperCase();
    deck = Number(short[2]);
    cabin = short[3];
  } else {
    try {
      const url = new URL(raw);
      const at = url.searchParams.get('at') ?? '';
      shipCode = (url.searchParams.get('ship') ?? ship.code).toUpperCase();
      const m = /^cabin:(\d{3,5})$|^deck:(\d{1,2})$/.exec(at);
      if (!m) return { ok: false, message: 'QR code non reconnu : repère absent.' };
      cabin = m[1];
      deck = m[2] ? Number(m[2]) : null;
    } catch {
      return { ok: false, message: 'QR code non reconnu par le module de navigation.' };
    }
  }
  if (shipCode !== ship.code) return { ok: false, message: `Ce repère appartient à un autre navire (${shipCode}).` };
  if (cabin) {
    const found = Object.values(ship.plan.decks).find(d => d.cabins.some(c => c.id === cabin));
    if (!found || (deck !== null && found.deck !== deck)) return { ok: false, message: `Repère cabine ${cabin} absent des plans fournis.` };
    return { ok: true, position: { deck: found.deck, cabin, source: 'qr' } };
  }
  if (deck === null || !ship.decks.some(d => d.number === deck)) return { ok: false, message: 'Pont inconnu pour ce navire.' };
  return { ok: true, position: { deck, source: 'qr' } };
}

/*
 * Libellés indépendants de l'orientation d'affichage. Convention : les plans de pont sont des vues
 * de dessus, proue en haut ; « gauche » = à gauche en regardant vers la proue. Les termes bâbord /
 * tribord ne sont pas employés tant que cette convention n'est pas confirmée par Corsica Ferries.
 */
const ZONE_LABEL: Record<Zone, string> = { avant: 'vers l’avant du navire', centre: 'au milieu du navire', arriere: 'vers l’arrière du navire', inconnue: 'zone inconnue' };
const SIDE_LABEL: Record<Side, string> = { gauche: 'côté gauche en regardant vers la proue', droite: 'côté droit en regardant vers la proue', centre: 'dans l’axe du navire', inconnu: '' };

export function describePlace(cabin: PlanCabin): string {
  return [ZONE_LABEL[cabin.zone], SIDE_LABEL[cabin.side]].filter(Boolean).join(', ');
}

export interface Guidance {
  /** Un itinéraire pas à pas est-il calculable ? (non tant que le graphe manque) */
  routeAvailable: false;
  facts: string[];
  /** Cabines à marquer sur le plan (départ / arrivée), jamais reliées par un trait. */
  markers: { deck: number; cabin: string; role: 'depart' | 'arrivee' }[];
}

/**
 * Indications factuelles quand le graphe de circulation manque : uniquement ce que
 * les plans et la signalétique permettent d'affirmer. Aucun trajet n'est dessiné.
 */
export function factualGuidance(ship: ShipConfig, from: Position | null, to: Destination | null): Guidance {
  const facts: string[] = [];
  const markers: Guidance['markers'] = [];
  const toDeck = to ? (to.kind === 'cabine' ? to.deck : to.service.deck) : null;

  const start = from?.cabin ? findPlanCabin(ship, from.deck, from.cabin) : undefined;
  if (from) {
    facts.push(start
      ? `Vous êtes près de la cabine ${from.cabin}, pont ${from.deck}, ${describePlace(start)}.`
      : `Vous êtes au pont ${from.deck}.`);
    if (start) markers.push({ deck: from.deck, cabin: start.id, role: 'depart' });
  }

  if (to?.kind === 'cabine') {
    const target = findPlanCabin(ship, to.deck, to.numero);
    if (target) {
      facts.push(`Destination : cabine ${to.numero}, pont ${to.deck}, ${describePlace(target)}.`);
      markers.push({ deck: to.deck, cabin: target.id, role: 'arrivee' });
    } else {
      facts.push(`Destination : cabine ${to.numero}, pont ${to.deck}. Son emplacement ne figure pas sur les plans fournis.`);
    }
    const range = ship.signageCabinRanges[to.deck];
    if (range) facts.push(`À bord, suivez la signalétique « Cabins ${range[0]} – ${range[1]} » (pont ${to.deck}).`);
  } else if (to?.kind === 'service') {
    facts.push(`Destination : ${to.service.name}, pont ${to.service.deck} (d’après la signalétique). Emplacement précis sur le pont non fourni.`);
  }

  if (from && toDeck !== null) {
    const diff = toDeck - from.deck;
    if (diff === 0) facts.push('Vous êtes déjà sur le bon pont.');
    else facts.push(`${diff > 0 ? 'Montez' : 'Descendez'} de ${Math.abs(diff)} pont${Math.abs(diff) > 1 ? 's' : ''} (pont ${from.deck} → pont ${toDeck}). L’emplacement des escaliers et ascenseurs n’est pas fourni : repérez-les sur les panneaux « Vous êtes ici ».`);
  }

  if (start && to?.kind === 'cabine' && to.deck === from?.deck) {
    const target = findPlanCabin(ship, to.deck, to.numero);
    if (target) {
      const dy = target.center[1] - start.center[1];
      const dx = target.center[0] - start.center[0];
      const along = Math.abs(dy) < 40 ? 'à la même hauteur du navire' : dy < 0 ? 'vers l’avant' : 'vers l’arrière';
      const across = Math.abs(dx) < 60 ? '' : dx < 0 ? ', sur le côté gauche en regardant vers la proue' : ', sur le côté droit en regardant vers la proue';
      facts.push(`Repère à vol d’oiseau (pas un itinéraire) : la destination est ${along}${across}, à environ ${Math.round(Math.hypot(dx, dy) / 40)} largeurs de cabine.`);
    }
  }
  return { routeAvailable: false, facts, markers };
}
