import type { SQLiteDatabase } from 'expo-sqlite';

/** Nom du fichier de la base locale (dans le dossier de l'app, conservé entre les lancements). */
export const NOM_BASE = 'navire.db';

/**
 * 2 : le navire n'est plus éclaté en tables (ponts, cabines, lieux, garages, liaisons) ; on garde le paquet
 * `paquet-navire/2` tel que le back le publie, et la réservation `paquet-passager/2`.
 */
const VERSION_SCHEMA = 2;

/** Tables du format 1, remplacées par le paquet navire entier. */
const TABLES_V1 = ['navire', 'ponts', 'cabines', 'lieux', 'garages', 'liaisons', 'itineraires', 'plus_proches', 'reservation', 'reservation_cabine', 'carte_embarquement'];

/**
 * Crée ou met à jour les tables de la base locale. Appelée une fois au démarrage par SQLiteProvider.
 * Le parking mémo et les notifications (données du passager) passent d'une version à l'autre.
 */
export async function migrer(db: SQLiteDatabase): Promise<void> {
  const ligne = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = ligne?.user_version ?? 0;
  if (version >= VERSION_SCHEMA) return;

  if (version === 1) {
    // Données du serveur au format 1 : on les oublie, les paquets embarqués et la synchronisation les remplacent.
    await db.execAsync(`${TABLES_V1.map((t) => `DROP TABLE IF EXISTS ${t};`).join('\n')}\nDELETE FROM meta;`);
  }

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS meta (
      cle TEXT PRIMARY KEY NOT NULL,
      valeur TEXT
    );

    CREATE TABLE IF NOT EXISTS reservation (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      statut TEXT,
      categorie TEXT,
      places_par_cabine INTEGER,
      adultes INTEGER NOT NULL,
      enfants INTEGER NOT NULL,
      animaux INTEGER NOT NULL,
      mobilite_reduite INTEGER NOT NULL,
      vehicule TEXT,
      navire_code TEXT NOT NULL,
      traversee_json TEXT NOT NULL,
      avertissement TEXT,
      empreinte TEXT NOT NULL,
      genere_le TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservation_cabine (
      reservation_id TEXT NOT NULL,
      numero TEXT NOT NULL,
      contenu_json TEXT NOT NULL,
      PRIMARY KEY (reservation_id, numero)
    );

    CREATE TABLE IF NOT EXISTS carte_embarquement (
      reservation_id TEXT PRIMARY KEY NOT NULL,
      code TEXT NOT NULL,
      immatriculation TEXT,
      heure_limite TEXT NOT NULL,
      champs_fictifs_json TEXT NOT NULL
    );

    -- Paquet navire reçu du serveur (paquet-navire/2, tel quel). Sans ligne, l'app lit le paquet embarqué.
    CREATE TABLE IF NOT EXISTS paquet_navire (
      code TEXT PRIMARY KEY NOT NULL,
      version INTEGER,
      empreinte TEXT NOT NULL,
      etag TEXT,
      contenu_json TEXT NOT NULL,
      recu_le TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS parking_memo (
      reservation_id TEXT PRIMARY KEY NOT NULL,
      pont INTEGER NOT NULL,
      zone TEXT NOT NULL,
      garage_id TEXT NOT NULL,
      photo_uri TEXT,
      note TEXT,
      enregistre_le TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY NOT NULL,
      titre TEXT NOT NULL,
      corps TEXT NOT NULL,
      recue_le TEXT NOT NULL,
      lue INTEGER NOT NULL DEFAULT 0,
      lien TEXT,
      demo INTEGER NOT NULL DEFAULT 0
    );

    PRAGMA user_version = ${VERSION_SCHEMA};
  `);
}

export async function lireMeta(db: SQLiteDatabase, cle: string): Promise<string | null> {
  const ligne = await db.getFirstAsync<{ valeur: string | null }>('SELECT valeur FROM meta WHERE cle = ?', cle);
  return ligne?.valeur ?? null;
}

export async function ecrireMeta(db: SQLiteDatabase, cle: string, valeur: string | null): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO meta (cle, valeur) VALUES (?, ?)', cle, valeur);
}
