/**
 * Épingles de la maquette 3D de Mehdi (`src/three/maquette/accueil3d.ts`) pour le choix de cabine, tirées du modèle
 * du navire (cf-navire/1, `GET /flotte/{code}`).
 *
 * - Lieux : occupants, équipements et zones de garage du modèle, en mètres. Le repère du modèle du Mega Serena est
 *   celui de la maquette (plan général : x vers l'avant depuis la perpendiculaire arrière, y vers bâbord).
 * - Cabines : point d'affichage de la cabine dans le modèle. Rapprochement strict : même pont ET même numéro.
 *   Position présentée comme approximative quand le modèle l'a estimée (interpolée, convertie, saisie).
 *
 * Aucun fichier de la maquette n'est modifié : on lui passe des épingles.
 */
import type { LieuAccueil } from '../../three/maquette/accueil3d';
import type { ShipConfig } from '../../types/ship';
import type { OnboardService } from '../../types/services';
import { findPlanCabin } from '../../data/ships';
import type { VisualsByDeck } from './types';

export type CabinPinRole = 'selected' | 'recommended' | 'shown';
/** `focused` : la cabine affichée dans la fiche (mise en avant sur la maquette). */
export interface CabinToPin { numero: string; deck: number; role: CabinPinRole; focused: boolean }

const PREFIX = 'cabine-';
export const cabinPinId = (numero: string) => `${PREFIX}${numero}`;
export const cabinFromPinId = (id: string): string | null => (id.startsWith(PREFIX) ? id.slice(PREFIX.length) : null);

/** Couleurs des zones de garage (signalétique du modèle : bleu, rouge, vert), celles de l'app officielle. */
const GARAGE_COLORS: Record<string, string> = { vert: '#2E9E5B', rouge: '#E0452B', bleu: '#1C7CC4' };
/** Même bleu que les cabines conseillées sur le plan 2D. */
const RECOMMENDED_COLOR = '#1f5fbf';
/** Au-delà, les épingles se gênent : le conseiller n'en propose de toute façon que quelques-unes. */
const MAX_RECOMMENDED = 8;

/** Catégorie du lieu → pictogramme de la maquette (`three/maquette/pictos-lieux.ts`). */
function pictogram(s: OnboardService): string {
  switch (s.category) {
    case 'restaurant': return s.imdfCategory === 'cafeteria' ? 'self-service' : 'restaurant';
    case 'accueil': return 'info';
    case 'loisirs': return 'jeux';
    case 'bien-etre': return 'spa';
    case 'fauteuils': return 'fauteuil';
    case 'animaux': return 'chiens';
    case 'autre': return 'lieu';
    default: return s.category;
  }
}

/** Lieux du navire (services, équipements, garages) qui ont une position dans le modèle. */
export function placePins(services: OnboardService[]): LieuAccueil[] {
  return services.filter(s => s.meters).map(s => ({
    id: s.id, nom: s.name, categorie: pictogram(s), pont: s.deck, x: s.meters![0], y: s.meters![1],
    approximatif: !s.verified,
    couleur: s.category === 'garage' && s.color ? GARAGE_COLORS[s.color] : undefined,
  }));
}

/** Cabines à montrer sur la maquette : celle affichée, les cabines choisies et celles du conseiller. */
export function cabinsToPin(visuals: VisualsByDeck, focused: string | null): CabinToPin[] {
  const out: CabinToPin[] = [];
  let recommended = 0;
  for (const [deck, { states }] of visuals) {
    for (const [numero, state] of states) {
      const isFocused = numero === focused;
      if (state === 'selected') out.push({ numero, deck, role: 'selected', focused: isFocused });
      else if (state === 'recommended' && (isFocused || recommended < MAX_RECOMMENDED)) {
        if (!isFocused) recommended++;
        out.push({ numero, deck, role: 'recommended', focused: isFocused });
      } else if (isFocused) out.push({ numero, deck, role: 'shown', focused: true });
    }
  }
  return out;
}

const LABELS: Record<CabinPinRole, (n: string) => string> = {
  selected: n => `Votre cabine ${n}`,
  recommended: n => `Cabine ${n} · conseillée`,
  shown: n => `Cabine ${n}`,
};

/** Épingles des cabines présentes dans le modèle (même pont, même numéro), et numéros absents du modèle. */
export function cabinPins(ship: ShipConfig, cabins: CabinToPin[]): { pins: LieuAccueil[]; missing: string[] } {
  const pins: LieuAccueil[] = [];
  const missing: string[] = [];
  for (const c of cabins) {
    const m = findPlanCabin(ship, c.deck, c.numero);
    if (!m) { missing.push(c.numero); continue; }
    pins.push({
      id: cabinPinId(c.numero), nom: LABELS[c.role](c.numero), categorie: 'cabine', pont: c.deck,
      x: m.meters[0], y: m.meters[1], approximatif: m.approximate,
      couleur: c.role === 'recommended' ? RECOMMENDED_COLOR : undefined,
    });
  }
  return { pins, missing };
}
