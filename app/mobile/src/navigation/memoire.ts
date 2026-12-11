import Storage from 'expo-sqlite/kv-store';

/**
 * Dernière destination atteinte, par navire (« cabine », « lieu:dolce-vita »…) : c'est le départ proposé
 * pour le trajet suivant (garage → cabine → restaurant → voiture). Reste sur le téléphone.
 */
const CLE_ARRIVEE = 'navigation.derniere-arrivee';

export function lireDerniereArrivee(navire: string): string | null {
  try {
    const v = JSON.parse(Storage.getItemSync(CLE_ARRIVEE) ?? '{}') as Record<string, string>;
    return v[navire] ?? null;
  } catch {
    return null;
  }
}

export function ecrireDerniereArrivee(navire: string, cle: string) {
  try {
    const v = JSON.parse(Storage.getItemSync(CLE_ARRIVEE) ?? '{}') as Record<string, string>;
    Storage.setItemSync(CLE_ARRIVEE, JSON.stringify({ ...v, [navire]: cle }));
  } catch {
    // Sans mémoire, on redemandera le départ : rien de grave.
  }
}
