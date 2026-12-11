import type { SQLiteDatabase } from 'expo-sqlite';

import { verifierPaquet } from '../navigation/adaptateur';
import { RESERVATIONS_EMBARQUEES } from './embarque';
import { enregistrerPaquetNavire, importerReservation } from './importer';
import { etagNavire } from './navires';
import { ecrireMeta, lireMeta } from './schema';
import type { PaquetPassager } from './types';

/** Réservation de démonstration (persona : famille en voiture, traversée de nuit sur le Mega Serena). */
export const RESERVATION_DEMO = 'FAMILLE-001';
/** Réservation de la démonstration à la fac (réglage « Démo dans le bâtiment de la fac » du Menu). */
export const RESERVATION_DEMO_FAC = 'DEMO-FAC-001';

/** Adresse de l'API du back, par exemple http://192.168.1.20:8000 (variable publique, lue à la construction). */
const URL_API = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || null;

const DELAI_MS = 15_000;

export type ResultatSynchro =
  | { etat: 'a-jour' }
  | { etat: 'mis-a-jour' }
  | { etat: 'sans-api' }
  | { etat: 'hors-ligne'; message: string }
  | { etat: 'erreur'; message: string };

/**
 * Premier lancement : les réservations de démonstration embarquées dans l'app sont rangées dans la base.
 * Ainsi la carte d'embarquement et le navire s'affichent même si le téléphone n'a jamais eu de réseau.
 * Après une mise à jour de l'app, une copie embarquée plus récente (autre ETag) remplace l'ancienne copie
 * embarquée ; une copie reçue du serveur n'est jamais remplacée. Renvoie vrai si quelque chose a changé.
 */
export async function chargerEmbarqueSiVide(db: SQLiteDatabase): Promise<boolean> {
  let ajoute = false;
  for (const [id, e] of Object.entries(RESERVATIONS_EMBARQUEES)) {
    const existe = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM reservation WHERE id = ?', id);
    if ((existe?.n ?? 0) > 0) {
      const [origine, etag] = await Promise.all([lireMeta(db, `origine:${id}`), lireMeta(db, `etag:${id}`)]);
      if (origine !== 'embarque' || etag === e.etag) continue;
    }
    await importerReservation(db, e.charger(), 'embarque', e.etag);
    ajoute = true;
  }
  if (!(await lireMeta(db, 'reservation_active'))) await ecrireMeta(db, 'reservation_active', RESERVATION_DEMO);
  return ajoute;
}

type Reponse = { statut: 304 } | { statut: 200; texte: string; etag: string | null } | { echec: ResultatSynchro };

async function demander(chemin: string, etag: string | null): Promise<Reponse> {
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), DELAI_MS);
  let reponse: Response;
  try {
    reponse = await fetch(`${URL_API}${chemin}`, {
      headers: { Accept: 'application/json', ...(etag ? { 'If-None-Match': etag } : {}) },
      signal: controleur.signal,
    });
    if (reponse.status === 304) return { statut: 304 };
    if (!reponse.ok) {
      let message = `Le serveur a répondu ${reponse.status}.`;
      try {
        const corps = (await reponse.json()) as { erreur?: { message?: string } };
        if (corps.erreur?.message) message = corps.erreur.message;
      } catch {
        // corps illisible : on garde le message générique
      }
      return { echec: { etat: 'erreur', message } };
    }
    return { statut: 200, texte: await reponse.text(), etag: reponse.headers.get('ETag') };
  } catch {
    return { echec: { etat: 'hors-ligne', message: 'Pas de connexion : vos données enregistrées restent disponibles.' } };
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Demande au back si la réservation ou son navire ont changé, avec If-None-Match :
 * 1. `GET /reservation/{id}/paquet` (paquet-passager/2) ;
 * 2. `GET /flotte/{code}/paquet` (paquet-navire/2) pour le navire de la réservation.
 * 304 : rien à faire. 200 : on remplace les données locales. Pas de réseau : on garde ce qu'on a.
 */
export async function synchroniser(db: SQLiteDatabase, reservationId: string, codeNavire: string | null): Promise<ResultatSynchro> {
  if (!URL_API) return { etat: 'sans-api' };
  let misAJour = false;
  let code = codeNavire;
  let cheminNavire: string | null = null;

  const r = await demander(`/reservation/${encodeURIComponent(reservationId)}/paquet`, await lireMeta(db, `etag:${reservationId}`));
  if ('echec' in r) return r.echec;
  if (r.statut === 200) {
    const paquet = JSON.parse(r.texte) as PaquetPassager;
    await importerReservation(db, paquet, 'serveur', r.etag ?? `"${paquet.empreinte}"`);
    code = paquet.navire?.code ?? paquet.reservation.traversee.navireCode;
    cheminNavire = paquet.navire?.paquet ?? null;
    misAJour = true;
  }
  await ecrireMeta(db, `verifie:${reservationId}`, new Date().toISOString());

  if (code) {
    const n = await demander(cheminNavire ?? `/flotte/${encodeURIComponent(code)}/paquet`, await etagNavire(db, code));
    if ('echec' in n) return misAJour ? { etat: 'mis-a-jour' } : n.echec;
    if (n.statut === 200) {
      const paquet: unknown = JSON.parse(n.texte);
      verifierPaquet(paquet);
      await enregistrerPaquetNavire(db, n.texte, paquet, n.etag);
      misAJour = true;
    }
    await ecrireMeta(db, `verifie-navire:${code}`, new Date().toISOString());
  }
  return misAJour ? { etat: 'mis-a-jour' } : { etat: 'a-jour' };
}

export const apiConfiguree = URL_API !== null;
