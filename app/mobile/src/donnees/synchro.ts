import type { SQLiteDatabase } from 'expo-sqlite';

import { importerPaquet } from './importer';
import { ecrireMeta, lireMeta } from './schema';
import type { PaquetPassager } from './types';

/** Réservation de démonstration (persona : famille en voiture, traversée de nuit). */
export const RESERVATION_DEMO = 'FAMILLE-001';

/** Adresse de l'API du back, par exemple http://192.168.1.20:8000 (variable publique, lue à la construction). */
const URL_API = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || null;

const DELAI_MS = 10_000;

export type ResultatSynchro =
  | { etat: 'a-jour' }
  | { etat: 'mis-a-jour'; empreinte: string }
  | { etat: 'sans-api' }
  | { etat: 'hors-ligne'; message: string }
  | { etat: 'erreur'; message: string };

/**
 * Premier lancement : s'il n'y a encore aucune donnée, on charge le paquet embarqué dans l'app
 * (enregistré depuis le back, voir README). Ainsi la carte d'embarquement et le navire
 * s'affichent même si le téléphone n'a jamais eu de réseau.
 */
export async function chargerPaquetEmbarqueSiVide(db: SQLiteDatabase): Promise<boolean> {
  const existe = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM reservation');
  if ((existe?.n ?? 0) > 0) return false;
  // Chargé à la demande : le JSON (environ 700 Ko) n'est lu qu'au premier lancement.
  const paquet = require('./paquet-demo.json') as PaquetPassager;
  await importerPaquet(db, paquet, 'embarque', `"${paquet.empreinte}"`);
  return true;
}

/**
 * Demande au back si le paquet a changé : GET /reservation/{id}/paquet avec If-None-Match.
 * 304 : rien à faire. 200 : on remplace les données locales. Pas de réseau : on garde ce qu'on a.
 */
export async function synchroniser(db: SQLiteDatabase, reservationId: string): Promise<ResultatSynchro> {
  if (!URL_API) return { etat: 'sans-api' };

  const etag = await lireMeta(db, `etag:${reservationId}`);
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), DELAI_MS);

  let reponse: Response;
  try {
    reponse = await fetch(`${URL_API}/reservation/${encodeURIComponent(reservationId)}/paquet`, {
      headers: { Accept: 'application/json', ...(etag ? { 'If-None-Match': etag } : {}) },
      signal: controleur.signal,
    });
  } catch {
    return { etat: 'hors-ligne', message: 'Pas de connexion : vos données enregistrées restent disponibles.' };
  } finally {
    clearTimeout(minuterie);
  }

  const maintenant = new Date().toISOString();
  if (reponse.status === 304) {
    await ecrireMeta(db, `verifie:${reservationId}`, maintenant);
    return { etat: 'a-jour' };
  }
  if (!reponse.ok) {
    let message = `Le serveur a répondu ${reponse.status}.`;
    try {
      const corps = (await reponse.json()) as { erreur?: { message?: string } };
      if (corps.erreur?.message) message = corps.erreur.message;
    } catch {
      // corps illisible : on garde le message générique
    }
    return { etat: 'erreur', message };
  }

  const paquet = (await reponse.json()) as PaquetPassager;
  await importerPaquet(db, paquet, 'serveur', reponse.headers.get('ETag') ?? `"${paquet.empreinte}"`);
  await ecrireMeta(db, `verifie:${reservationId}`, maintenant);
  return { etat: 'mis-a-jour', empreinte: paquet.empreinte };
}

export const apiConfiguree = URL_API !== null;
