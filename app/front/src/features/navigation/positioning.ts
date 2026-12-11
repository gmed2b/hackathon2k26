import type { ShipConfig, PlanCabin, Zone, Side } from '../../types/ship';
import type { OnboardService } from '../../types/services';
import { deckName, findPlanCabin } from '../../data/ships';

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
 * Libellés indépendants de l'orientation d'affichage, tirés de la tranche et du côté que donne le modèle
 * (cf.tranche, cf.cote). « Gauche » = bâbord, à gauche en regardant vers la proue : on garde les mots
 * du passager plutôt que bâbord / tribord.
 */
const ZONE_LABEL: Record<Zone, string> = { avant: 'vers l’avant du navire', centre: 'au milieu du navire', arriere: 'vers l’arrière du navire', inconnue: '' };
const SIDE_LABEL: Record<Side, string> = { gauche: 'côté gauche en regardant vers la proue', droite: 'côté droit en regardant vers la proue', centre: 'dans l’axe du navire', inconnu: '' };

/** Emplacement en mots ; sans tranche ni côté dans le modèle (la fac de la démonstration), le nom de l'espace. */
export function describePlace(cabin: PlanCabin): string {
  const parts = [ZONE_LABEL[cabin.zone], SIDE_LABEL[cabin.side]].filter(Boolean);
  return parts.length ? parts.join(', ') : cabin.name.charAt(0).toLowerCase() + cabin.name.slice(1);
}

export interface Guidance {
  /** Un itinéraire pas à pas est-il calculable ? (non tant que le graphe manque) */
  routeAvailable: false;
  facts: string[];
  /** Cabines à marquer sur le plan (départ / arrivée), jamais reliées par un trait. */
  markers: { deck: number; cabin: string; role: 'depart' | 'arrivee' }[];
}

/**
 * Indications factuelles sans calcul de trajet : uniquement ce que le modèle du navire permet d'affirmer.
 * Aucun trajet n'est dessiné.
 */
export function factualGuidance(ship: ShipConfig, from: Position | null, to: Destination | null): Guidance {
  const facts: string[] = [];
  const deck = (n: number) => deckName(ship, n).toLowerCase();
  const markers: Guidance['markers'] = [];
  const toDeck = to ? (to.kind === 'cabine' ? to.deck : to.service.deck) : null;

  const start = from?.cabin ? findPlanCabin(ship, from.deck, from.cabin) : undefined;
  if (from) {
    facts.push(start
      ? `Vous êtes près de la cabine ${from.cabin}, ${deck(from.deck)}, ${describePlace(start)}.`
      : `Vous êtes : ${deck(from.deck)}.`);
    if (start) markers.push({ deck: from.deck, cabin: start.id, role: 'depart' });
  }

  if (to?.kind === 'cabine') {
    const target = findPlanCabin(ship, to.deck, to.numero);
    if (target) {
      facts.push(`Destination : cabine ${to.numero}, ${deck(to.deck)}, ${describePlace(target)}.`);
      markers.push({ deck: to.deck, cabin: target.id, role: 'arrivee' });
    } else {
      facts.push(`Destination : cabine ${to.numero}, ${deck(to.deck)}. Son emplacement ne figure pas sur le plan du navire.`);
    }
    const range = ship.cabinRanges[to.deck];
    if (range && range[0] !== range[1]) facts.push(`Cabines ${range[0]} à ${range[1]} sur ce niveau (${deck(to.deck)}) : suivez la signalétique des cabines.`);
  } else if (to?.kind === 'service') {
    const s = to.service;
    facts.push(s.place
      ? `Destination : ${s.name}, ${deck(s.deck)}, ${s.place.charAt(0).toLowerCase()}${s.place.slice(1)}${s.verified ? '' : ' (emplacement approximatif)'}.`
      : `Destination : ${s.name}, ${deck(s.deck)}. Emplacement précis sur le niveau non fourni.`);
  }

  if (from && toDeck !== null) {
    const diff = toDeck - from.deck;
    if (diff === 0) facts.push('Vous êtes déjà sur le bon pont.');
    else {
      const levels = Math.abs(diff);
      const unit = ship.kind === 'batiment' ? 'étage' : 'pont';
      facts.push(`${diff > 0 ? 'Montez' : 'Descendez'} de ${levels} ${unit}${levels > 1 ? 's' : ''} (${deck(from.deck)} → ${deck(toDeck)}). Escaliers et ascenseurs figurent sur le plan.`);
    }
  }

  if (start && to?.kind === 'cabine' && to.deck === from?.deck) {
    const target = findPlanCabin(ship, to.deck, to.numero);
    if (target) {
      const dy = target.center[1] - start.center[1];
      const dx = target.center[0] - start.center[0];
      // Repère du plan : 10 unités par mètre, proue en haut, gauche = bâbord.
      const navire = ship.kind === 'navire';
      const along = Math.abs(dy) < 40 ? (navire ? 'à la même hauteur du navire' : 'à la même hauteur') : dy < 0 ? (navire ? 'vers l’avant' : 'vers l’est') : (navire ? 'vers l’arrière' : 'vers l’ouest');
      const across = Math.abs(dx) < 60 ? '' : navire
        ? (dx < 0 ? ', sur le côté gauche en regardant vers la proue' : ', sur le côté droit en regardant vers la proue')
        : (dx < 0 ? ', côté nord' : ', côté sud');
      facts.push(`Repère à vol d’oiseau (pas un itinéraire) : la destination est ${along}${across}, à environ ${Math.round(Math.hypot(dx, dy) / ship.unitsPerMeter)} m.`);
    }
  }
  return { routeAvailable: false, facts, markers };
}
