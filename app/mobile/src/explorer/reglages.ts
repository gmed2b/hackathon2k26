import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * Réglage local « Démo dans le bâtiment de la fac » (Menu) : l'app affiche alors la réservation
 * DEMO-FAC-001, dont le navire est le bâtiment de la fac (code FAC) ; plan, guidage et explorateur
 * suivent le navire de la réservation (src/donnees/contexte.tsx). Stocké sur le téléphone
 * (expo-sqlite/kv-store), jamais envoyé au back. Lisible avec useDemoFac().
 */
const CLE = 'reglage.demo-fac';
const abonnes = new Set<() => void>();

export function lireDemoFac(): boolean {
  try {
    return Storage.getItemSync(CLE) === '1';
  } catch {
    return false;
  }
}

export function ecrireDemoFac(actif: boolean) {
  Storage.setItemSync(CLE, actif ? '1' : '0');
  for (const f of abonnes) f();
}

function abonner(f: () => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}

/** Vrai si la démo se fait dans le bâtiment de la fac ; se met à jour quand le réglage change. */
export function useDemoFac(): boolean {
  return useSyncExternalStore(abonner, lireDemoFac, lireDemoFac);
}
