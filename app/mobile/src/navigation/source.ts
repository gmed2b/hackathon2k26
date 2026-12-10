import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';

import { lireDemoFac, useDemoFac } from '../explorer/reglages';
import type { Lieu } from '../donnees/types';
import type { Plan } from './modele';
import { chargerPlanCf, type FichierCfPlan } from './plan-cf';
import { adapterGrapheNavire, type GrapheNavire } from './plan-navire';

/**
 * D'où vient le plan du guidage : le Mega Serena (paquet hors ligne, par défaut) ou le bâtiment de la fac,
 * qui joue le navire pendant la démonstration filmée (réglage « Démo dans le bâtiment de la fac » du Menu,
 * tenu par src/explorer/reglages.ts).
 */
export type SourcePlan = 'navire' | 'fac';

/** Lecture immédiate du réglage ; « navire » si le réglage n'est pas lisible. */
export function lireSourcePlan(): SourcePlan {
  try {
    return lireDemoFac() ? 'fac' : 'navire';
  } catch {
    return 'navire';
  }
}

/** Source du plan, mise à jour quand le réglage change. */
export function useSourcePlan(): SourcePlan {
  return useDemoFac() ? 'fac' : 'navire';
}

let planFac: Plan | null = null;

/** Plan de la fac (copie de data/fac/batiment-v2.json, format cf-plan/2), chargé une fois. */
export function planDeLaFac(): Plan {
  if (!planFac) planFac = chargerPlanCf(require('./plans/fac-demo.json') as FichierCfPlan);
  return planFac;
}

const plansNavire = new Map<string, Plan>();

/** Plan du navire depuis la base locale : graphe de circulation, rectangles des cabines, noms des lieux. */
export async function planDuNavire(db: SQLiteDatabase, code: string, nom: string, lieux: Lieu[]): Promise<Plan | null> {
  const ligne = await db.getFirstAsync<{ graphe_json: string | null }>(
    'SELECT graphe_json FROM navire WHERE code = ?',
    code,
  );
  if (!ligne?.graphe_json) return null;
  const cle = `${code}:${ligne.graphe_json.length}`;
  const deja = plansNavire.get(cle);
  if (deja) return deja;
  const cabines = await db.getAllAsync<{ numero: string; pont: number; x: number; y: number; largeur: number; hauteur: number }>(
    'SELECT numero, pont, x, y, largeur, hauteur FROM cabines WHERE navire_code = ? AND x IS NOT NULL',
    code,
  );
  const plan = adapterGrapheNavire(JSON.parse(ligne.graphe_json) as GrapheNavire, {
    nom,
    cabines,
    lieux: lieux.map((l) => ({ id: l.id, nom: l.nom, type: l.type })),
  });
  plansNavire.set(cle, plan);
  return plan;
}

/**
 * Dernière destination atteinte, par source (« cabine », « lieu:dolce-vita »…) : c'est le départ proposé
 * pour le trajet suivant (garage → cabine → restaurant → voiture). Reste sur le téléphone.
 */
const CLE_ARRIVEE = 'navigation.derniere-arrivee';

export function lireDerniereArrivee(source: SourcePlan): string | null {
  try {
    const v = JSON.parse(Storage.getItemSync(CLE_ARRIVEE) ?? '{}') as Record<string, string>;
    return v[source] ?? null;
  } catch {
    return null;
  }
}

export function ecrireDerniereArrivee(source: SourcePlan, cle: string) {
  try {
    const v = JSON.parse(Storage.getItemSync(CLE_ARRIVEE) ?? '{}') as Record<string, string>;
    Storage.setItemSync(CLE_ARRIVEE, JSON.stringify({ ...v, [source]: cle }));
  } catch {
    // Sans mémoire, on redemandera le départ : rien de grave.
  }
}
