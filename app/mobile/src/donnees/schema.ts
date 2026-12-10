import type { SQLiteDatabase } from 'expo-sqlite';

/** Nom du fichier de la base locale (dans le dossier de l'app, conservé entre les lancements). */
export const NOM_BASE = 'navire.db';

const VERSION_SCHEMA = 1;

/**
 * Crée ou met à jour les tables de la base locale. Appelée une fois au démarrage par SQLiteProvider.
 *
 * Les colonnes « *_json » gardent tel quel ce que l'app n'interroge pas par SQL
 * (étiquettes de provenance, détails, étapes d'itinéraire, graphe de circulation).
 */
export async function migrer(db: SQLiteDatabase): Promise<void> {
  const ligne = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = ligne?.user_version ?? 0;
  if (version >= VERSION_SCHEMA) return;

  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS meta (
      cle TEXT PRIMARY KEY NOT NULL,
      valeur TEXT
    );

    CREATE TABLE IF NOT EXISTS reservation (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      categorie TEXT,
      places_par_cabine INTEGER,
      adultes INTEGER NOT NULL,
      enfants INTEGER NOT NULL,
      animaux INTEGER NOT NULL,
      mobilite_reduite INTEGER NOT NULL,
      vehicule TEXT,
      navire_code TEXT NOT NULL,
      traversee_json TEXT NOT NULL,
      empreinte TEXT NOT NULL,
      genere_le TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservation_cabine (
      reservation_id TEXT NOT NULL,
      numero TEXT NOT NULL,
      PRIMARY KEY (reservation_id, numero)
    );

    CREATE TABLE IF NOT EXISTS carte_embarquement (
      reservation_id TEXT PRIMARY KEY NOT NULL,
      code TEXT NOT NULL,
      immatriculation TEXT,
      heure_limite TEXT NOT NULL,
      champs_fictifs_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS navire (
      code TEXT PRIMARY KEY NOT NULL,
      nom TEXT NOT NULL,
      details_json TEXT NOT NULL,
      empreinte TEXT NOT NULL,
      avertissement TEXT,
      sources_json TEXT,
      graphe_json TEXT
    );

    CREATE TABLE IF NOT EXISTS ponts (
      navire_code TEXT NOT NULL,
      numero INTEGER NOT NULL,
      usage TEXT,
      plan_svg TEXT,
      altitude_m REAL,
      provenance_json TEXT NOT NULL,
      details_json TEXT,
      PRIMARY KEY (navire_code, numero)
    );

    CREATE TABLE IF NOT EXISTS cabines (
      navire_code TEXT NOT NULL,
      numero TEXT NOT NULL,
      pont INTEGER NOT NULL,
      type TEXT,
      capacite INTEGER,
      accessible_pmr INTEGER NOT NULL,
      animaux_acceptes INTEGER NOT NULL,
      serrure_connectee INTEGER NOT NULL,
      x REAL, y REAL, largeur REAL, hauteur REAL,
      forme TEXT,
      provenance_json TEXT NOT NULL,
      PRIMARY KEY (navire_code, numero)
    );
    CREATE INDEX IF NOT EXISTS cabines_pont ON cabines (navire_code, pont);

    CREATE TABLE IF NOT EXISTS lieux (
      navire_code TEXT NOT NULL,
      id TEXT NOT NULL,
      nom TEXT NOT NULL,
      type TEXT,
      pont INTEGER NOT NULL,
      zone TEXT,
      description TEXT,
      x REAL, y REAL,
      horaires TEXT,
      provenance_json TEXT NOT NULL,
      details_json TEXT,
      PRIMARY KEY (navire_code, id)
    );

    CREATE TABLE IF NOT EXISTS garages (
      navire_code TEXT NOT NULL,
      id TEXT NOT NULL,
      pont INTEGER NOT NULL,
      couleur TEXT NOT NULL,
      pictogramme TEXT NOT NULL,
      zone TEXT,
      escalier TEXT,
      x REAL, y REAL, y_min REAL, y_max REAL,
      provenance_json TEXT NOT NULL,
      PRIMARY KEY (navire_code, id)
    );

    CREATE TABLE IF NOT EXISTS liaisons (
      navire_code TEXT NOT NULL,
      id TEXT NOT NULL,
      type TEXT NOT NULL,
      nom TEXT NOT NULL,
      couleur TEXT,
      zone TEXT,
      x REAL, y REAL,
      ponts_json TEXT NOT NULL,
      provenance_json TEXT NOT NULL,
      PRIMARY KEY (navire_code, id)
    );

    CREATE TABLE IF NOT EXISTS itineraires (
      reservation_id TEXT NOT NULL,
      depart TEXT NOT NULL,
      arrivee TEXT NOT NULL,
      pmr INTEGER NOT NULL,
      distance_m INTEGER,
      duree_min INTEGER,
      contenu_json TEXT NOT NULL,
      PRIMARY KEY (reservation_id, depart, arrivee, pmr)
    );

    CREATE TABLE IF NOT EXISTS plus_proches (
      reservation_id TEXT NOT NULL,
      depart TEXT NOT NULL,
      type TEXT NOT NULL,
      normal TEXT,
      pmr TEXT,
      PRIMARY KEY (reservation_id, depart, type)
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
