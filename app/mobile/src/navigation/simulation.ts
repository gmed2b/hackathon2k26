import type { Itineraire } from './itineraire';
import type { Position } from './progression';

/**
 * SIMULATION : positions fabriquées le long de l'itinéraire, pour rejouer le parcours sans capteur.
 * Elles ne viennent d'aucune mesure ; l'écran l'affiche en toutes lettres (« SIMULATION »).
 */
export const INCERTITUDE_SIMULEE = 0.5;

/** Position simulée à l'abscisse s (m) : sur le tronçon, cap dans le sens de la marche. */
export function positionSimulee(it: Itineraire, s: number): Position {
  const T = it.troncons;
  if (!T.length) return { x: it.cible.x, y: it.cible.y, niveau: it.cible.niveau, cap: null, incertitude: INCERTITUDE_SIMULEE };
  const borne = Math.max(0, Math.min(s, it.longueur));
  const t = T.find((x) => borne <= x.abscisse + x.longueur) ?? T[T.length - 1];
  const u = t.longueur ? (borne - t.abscisse) / t.longueur : 1;
  const niveau = t.mode === 'marche' || u < 0.5 ? t.de.niveau : t.a.niveau;
  const cap = t.mode === 'marche' && t.longueur > 0 ? Math.atan2(t.a.y - t.de.y, t.a.x - t.de.x) : null;
  return { x: t.de.x + (t.a.x - t.de.x) * u, y: t.de.y + (t.a.y - t.de.y) * u, niveau, cap, incertitude: INCERTITUDE_SIMULEE };
}
