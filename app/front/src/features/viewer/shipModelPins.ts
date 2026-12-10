/**
 * Épingles de la maquette 3D de Mehdi (`src/three/maquette/accueil3d.ts`, reprise de l'ancien front-3d) pour le choix de cabine.
 *
 * - Lieux du navire : `LIEUX_MSE` (services et garages), repris tels quels de l'appli 3D.
 * - Cabines : positions relevées sur le plan général du navire (`app/design/modele-3d/donnees/cabines-ga.json`,
 *   en mètres dans le repère du modèle). Rapprochement strict : même pont ET même numéro, jamais d'approximation
 *   sur le numéro. Une cabine absente de ce relevé n'est pas épinglée : elle est signalée comme absente.
 *
 * Aucun fichier de l'appli 3D n'est modifié : on importe ses données et son composant.
 */
import cabinesGa from '../../../../design/modele-3d/donnees/cabines-ga.json';
import { LIEUX_MSE } from '../../three/maquette/navire-mse';
import type { LieuAccueil } from '../../three/maquette/accueil3d';
import type { VisualsByDeck } from './types';

/** Cabine du relevé du plan général. `source` : `ocr` (numéro et position lus sur le plan), sinon position estimée. */
interface ModelCabin { numero: string; pont: number; source: string; x: number; y: number }

const MODEL_CABINS = new Map((cabinesGa as ModelCabin[]).map(c => [`${c.pont}:${c.numero}`, c]));

export type CabinPinRole = 'selected' | 'recommended' | 'shown';
/** `focused` : la cabine affichée dans la fiche (mise en avant sur la maquette). */
export interface CabinToPin { numero: string; deck: number; role: CabinPinRole; focused: boolean }

const PREFIX = 'cabine-';
export const cabinPinId = (numero: string) => `${PREFIX}${numero}`;
export const cabinFromPinId = (id: string): string | null => (id.startsWith(PREFIX) ? id.slice(PREFIX.length) : null);

/** Couleurs des zones de garage, celles de la maquette (relevées sur l'app officielle par Mehdi). */
const GARAGE_COLORS: Record<string, string> = { poisson: '#2E9E5B', etoile: '#E0452B', hippocampe: '#1C7CC4' };
/** Même bleu que les cabines conseillées sur le plan 2D. */
const RECOMMENDED_COLOR = '#1f5fbf';
/** Au-delà, les épingles se gênent : le conseiller n'en propose de toute façon que quelques-unes. */
const MAX_RECOMMENDED = 8;

/** Services et garages du navire, comme dans l'appli 3D. */
export function placePins(): LieuAccueil[] {
  return LIEUX_MSE.map(l => ({
    id: l.id, nom: l.nom, categorie: l.categorie, pont: l.pont, x: l.x, y: l.y, approximatif: l.approximatif,
    couleur: l.categorie === 'garage' ? GARAGE_COLORS[l.id.split('-').pop() ?? ''] : undefined,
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

/** Épingles des cabines trouvées dans le relevé, et numéros absents du relevé. */
export function cabinPins(cabins: CabinToPin[]): { pins: LieuAccueil[]; missing: string[] } {
  const pins: LieuAccueil[] = [];
  const missing: string[] = [];
  for (const c of cabins) {
    const m = MODEL_CABINS.get(`${c.deck}:${c.numero}`);
    if (!m) { missing.push(c.numero); continue; }
    pins.push({
      id: cabinPinId(c.numero), nom: LABELS[c.role](c.numero), categorie: 'cabine', pont: c.deck, x: m.x, y: m.y,
      approximatif: m.source !== 'ocr',
      couleur: c.role === 'recommended' ? RECOMMENDED_COLOR : undefined,
    });
  }
  return { pins, missing };
}
