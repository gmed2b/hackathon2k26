import type { SQLiteDatabase } from 'expo-sqlite';

import { adapterPaquetNavire, verifierPaquet } from '../navigation/adaptateur';
import type { Plan } from '../navigation/modele';
import { NAVIRES_EMBARQUES } from './embarque';
import type { Origine } from './types';

export type NavireLocal = { plan: Plan; origine: Origine; etag: string | null };

type Ligne = { version: number | null; empreinte: string; etag: string | null };

/** Plans déjà adaptés, par code et empreinte : on ne relit et ne réadapte un paquet que s'il a changé. */
const plans = new Map<string, Plan>();

async function ligneServeur(db: SQLiteDatabase, code: string): Promise<Ligne | null> {
  const l = await db.getFirstAsync<Ligne>('SELECT version, empreinte, etag FROM paquet_navire WHERE code = ?', code);
  const embarque = NAVIRES_EMBARQUES[code];
  // Une version plus récente embarquée dans l'app (mise à jour de l'app) l'emporte sur une ancienne copie du serveur.
  if (l && embarque?.version != null && (l.version ?? 0) < embarque.version) return null;
  return l;
}

/** ETag du paquet navire que l'app a sous la main (serveur ou embarqué), pour `If-None-Match`. */
export async function etagNavire(db: SQLiteDatabase, code: string): Promise<string | null> {
  return (await ligneServeur(db, code))?.etag ?? NAVIRES_EMBARQUES[code]?.etag ?? null;
}

/**
 * Le navire de la traversée, prêt pour le guidage et l'explorateur : le paquet reçu du serveur s'il y en a un,
 * sinon le paquet embarqué dans l'app. Null si l'app ne connaît pas ce navire (pas encore téléchargé).
 */
export async function chargerNavire(db: SQLiteDatabase, code: string): Promise<NavireLocal | null> {
  const ligne = await ligneServeur(db, code);
  const embarque = NAVIRES_EMBARQUES[code];
  if (!ligne && !embarque) return null;
  const empreinte = ligne?.empreinte ?? embarque!.empreinte;
  const origine: Origine = ligne ? 'serveur' : 'embarque';
  const cle = `${code}:${empreinte}`;
  let plan = plans.get(cle);
  if (!plan) {
    let paquet: unknown;
    if (ligne) {
      const l = await db.getFirstAsync<{ contenu_json: string }>('SELECT contenu_json FROM paquet_navire WHERE code = ?', code);
      paquet = JSON.parse(l!.contenu_json);
    } else paquet = embarque!.charger();
    verifierPaquet(paquet);
    plan = adapterPaquetNavire(paquet);
    plans.set(cle, plan);
  }
  return { plan, origine, etag: ligne?.etag ?? embarque?.etag ?? null };
}
