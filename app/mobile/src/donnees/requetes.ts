import type { SQLiteDatabase } from 'expo-sqlite';

import { lireMeta } from './schema';
import type { Cabine, CarteEmbarquement, EtatSynchro, Notification, Origine, ParkingMemo, Traversee } from './types';

/** Réservation telle que l'app la lit dans la base locale. */
export type Reservation = {
  id: string;
  source: string;
  statut: string | null;
  categorie: string | null;
  placesParCabine: number | null;
  passagers: { adultes: number; enfants: number; animaux: number; mobiliteReduite: boolean };
  vehicule: string | null;
  /** Code du navire de la traversée (« MSE », « FAC ») : c'est lui qui choisit le plan. */
  navireCode: string;
  traversee: Traversee;
  /** Avertissement du paquet (réservation simulée, données fictives). */
  avertissement: string | null;
};

export async function lireReservationActive(db: SQLiteDatabase): Promise<string | null> {
  return lireMeta(db, 'reservation_active');
}

export async function lireReservation(db: SQLiteDatabase, id: string): Promise<Reservation | null> {
  const r = await db.getFirstAsync<{
    id: string; source: string; statut: string | null; categorie: string | null; places_par_cabine: number | null; adultes: number;
    enfants: number; animaux: number; mobilite_reduite: number; vehicule: string | null; navire_code: string; traversee_json: string;
    avertissement: string | null;
  }>('SELECT * FROM reservation WHERE id = ?', id);
  if (!r) return null;
  return {
    id: r.id,
    source: r.source,
    statut: r.statut,
    categorie: r.categorie,
    placesParCabine: r.places_par_cabine,
    passagers: { adultes: r.adultes, enfants: r.enfants, animaux: r.animaux, mobiliteReduite: r.mobilite_reduite === 1 },
    vehicule: r.vehicule,
    navireCode: r.navire_code,
    traversee: JSON.parse(r.traversee_json) as Traversee,
    avertissement: r.avertissement,
  };
}

export async function lireCabinesReservation(db: SQLiteDatabase, reservationId: string): Promise<Cabine[]> {
  const lignes = await db.getAllAsync<{ contenu_json: string }>(
    'SELECT contenu_json FROM reservation_cabine WHERE reservation_id = ? ORDER BY numero',
    reservationId,
  );
  return lignes.map((l) => JSON.parse(l.contenu_json) as Cabine);
}

export async function lireCarte(db: SQLiteDatabase, reservationId: string): Promise<CarteEmbarquement | null> {
  const c = await db.getFirstAsync<{
    reservation_id: string; code: string; immatriculation: string | null; heure_limite: string; champs_fictifs_json: string;
  }>('SELECT * FROM carte_embarquement WHERE reservation_id = ?', reservationId);
  if (!c) return null;
  return {
    reservationId: c.reservation_id,
    code: c.code,
    immatriculation: c.immatriculation,
    heureLimite: c.heure_limite,
    champsFictifs: JSON.parse(c.champs_fictifs_json) as string[],
  };
}

export async function lireParking(db: SQLiteDatabase, reservationId: string): Promise<ParkingMemo | null> {
  const p = await db.getFirstAsync<{
    reservation_id: string; pont: number; zone: string; garage_id: string; photo_uri: string | null; note: string | null; enregistre_le: string;
  }>('SELECT * FROM parking_memo WHERE reservation_id = ?', reservationId);
  if (!p) return null;
  return {
    reservationId: p.reservation_id,
    pont: p.pont,
    zone: p.zone,
    garageId: p.garage_id,
    photoUri: p.photo_uri,
    note: p.note,
    enregistreLe: p.enregistre_le,
  };
}

export async function ecrireParking(db: SQLiteDatabase, m: ParkingMemo): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO parking_memo (reservation_id, pont, zone, garage_id, photo_uri, note, enregistre_le)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    m.reservationId, m.pont, m.zone, m.garageId, m.photoUri, m.note, m.enregistreLe,
  );
}

export async function effacerParking(db: SQLiteDatabase, reservationId: string): Promise<void> {
  await db.runAsync('DELETE FROM parking_memo WHERE reservation_id = ?', reservationId);
}

export async function lireEtatSynchro(
  db: SQLiteDatabase,
  reservationId: string,
  navire: { code: string; version: number | null; origine: Origine } | null,
): Promise<EtatSynchro | null> {
  const r = await db.getFirstAsync<{ empreinte: string; genere_le: string }>(
    'SELECT empreinte, genere_le FROM reservation WHERE id = ?',
    reservationId,
  );
  if (!r) return null;
  const origine = (await lireMeta(db, `origine:${reservationId}`)) === 'serveur' ? 'serveur' : 'embarque';
  return {
    origine,
    empreinte: r.empreinte,
    genereLe: r.genere_le,
    derniereVerification: await lireMeta(db, `verifie:${reservationId}`),
    navire,
  };
}

// Notifications

export async function lireNotifications(db: SQLiteDatabase): Promise<Notification[]> {
  const lignes = await db.getAllAsync<{
    id: string; titre: string; corps: string; recue_le: string; lue: number; lien: string | null; demo: number;
  }>('SELECT * FROM notifications ORDER BY recue_le DESC');
  return lignes.map((n) => ({ ...n, recueLe: n.recue_le, lue: n.lue === 1, demo: n.demo === 1 }));
}

export async function ajouterNotification(db: SQLiteDatabase, n: Omit<Notification, 'lue'>): Promise<void> {
  await db.runAsync(
    'INSERT OR IGNORE INTO notifications (id, titre, corps, recue_le, lue, lien, demo) VALUES (?, ?, ?, ?, 0, ?, ?)',
    n.id, n.titre, n.corps, n.recueLe, n.lien, n.demo ? 1 : 0,
  );
}

export async function marquerNotificationLue(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('UPDATE notifications SET lue = 1 WHERE id = ?', id);
}
