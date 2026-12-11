import type { SQLiteDatabase } from 'expo-sqlite';

import type { PaquetNavire } from '../navigation/cf-navire';
import { carteDeDemonstration } from './carte-demo';
import { ecrireMeta } from './schema';
import type { Origine, PaquetPassager } from './types';

const bool = (b: boolean) => (b ? 1 : 0);

/**
 * Range un paquet passager (`paquet-passager/2`) dans la base locale, en une seule transaction :
 * soit tout est remplacé, soit rien ne change (pas de base à moitié écrite si l'app est coupée).
 *
 * Le parking mémo et les notifications ne sont pas touchés : ce sont les données du passager.
 */
export async function importerReservation(db: SQLiteDatabase, paquet: PaquetPassager, origine: Origine, etag: string | null): Promise<void> {
  if (paquet.format !== 'paquet-passager/2') throw new Error(`Paquet passager illisible : format « ${paquet.format} ».`);
  const r = paquet.reservation;
  const code = paquet.navire?.code ?? r.traversee.navireCode;

  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM reservation WHERE id = ?', r.reservationId);
    await tx.runAsync(
      `INSERT INTO reservation (id, source, statut, categorie, places_par_cabine, adultes, enfants, animaux, mobilite_reduite, vehicule,
        navire_code, traversee_json, avertissement, empreinte, genere_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.reservationId, r.source, r.statut ?? null, r.categorie, r.placesParCabine, r.passagers.adultes, r.passagers.enfants,
      r.passagers.animaux, bool(r.passagers.mobiliteReduite), r.vehicule, code, JSON.stringify(r.traversee), paquet.avertissement,
      paquet.empreinte, paquet.genereLe,
    );

    await tx.runAsync('DELETE FROM reservation_cabine WHERE reservation_id = ?', r.reservationId);
    for (const c of r.cabines) {
      await tx.runAsync('INSERT INTO reservation_cabine (reservation_id, numero, contenu_json) VALUES (?, ?, ?)', r.reservationId, c.numero, JSON.stringify(c));
    }

    const carte = carteDeDemonstration(r);
    await tx.runAsync(
      `INSERT OR REPLACE INTO carte_embarquement (reservation_id, code, immatriculation, heure_limite, champs_fictifs_json)
       VALUES (?, ?, ?, ?, ?)`,
      carte.reservationId, carte.code, carte.immatriculation, carte.heureLimite, JSON.stringify(carte.champsFictifs),
    );

    await ecrireMeta(tx, `origine:${r.reservationId}`, origine);
    await ecrireMeta(tx, `etag:${r.reservationId}`, etag);
  });
}

/** Garde le paquet navire reçu du serveur, tel quel (il remplace le paquet embarqué). */
export async function enregistrerPaquetNavire(db: SQLiteDatabase, texte: string, paquet: PaquetNavire, etag: string | null): Promise<void> {
  await db.runAsync(
    'INSERT OR REPLACE INTO paquet_navire (code, version, empreinte, etag, contenu_json, recu_le) VALUES (?, ?, ?, ?, ?, ?)',
    paquet.navire.code, paquet.navire.version, paquet.navire.empreinte, etag, texte, new Date().toISOString(),
  );
}
