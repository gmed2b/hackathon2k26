import * as Speech from 'expo-speech';
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * Guidage vocal (expo-speech, voix française du téléphone) : un seul réglage pour le plan et la réalité augmentée,
 * gardé sur le téléphone. Activé par défaut ; le bouton haut-parleur des deux écrans le coupe ou le rallume.
 * Avec VoiceOver, c'est VoiceOver qui annonce les consignes (voir useGuidage) : la synthèse se tait pour ne pas
 * parler par-dessus.
 */
const CLE = 'guidage.voix';
const abonnes = new Set<() => void>();

export function lireVoix(): boolean {
  try {
    return Storage.getItemSync(CLE) !== '0';
  } catch {
    return true;
  }
}

export function ecrireVoix(active: boolean) {
  try {
    Storage.setItemSync(CLE, active ? '1' : '0');
  } catch {
    // Sans stockage, le réglage vaut pour cette ouverture seulement.
  }
  if (!active) taire();
  for (const f of abonnes) f();
}

function abonner(f: () => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}

/** Voix activée ? Se met à jour quand l'un des écrans de guidage change le réglage. */
export function useVoix(): [boolean, (active: boolean) => void] {
  const active = useSyncExternalStore(abonner, lireVoix, lireVoix);
  return [active, ecrireVoix];
}

/** Dit une consigne en français, en coupant la précédente. */
export function parler(texte: string) {
  Speech.stop().catch(() => {});
  Speech.speak(texte, { language: 'fr-FR', rate: 1 });
}

export function taire() {
  Speech.stop().catch(() => {});
}
