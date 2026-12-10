import type { SQLiteDatabase } from 'expo-sqlite';

import { carteDeDemonstration } from './carte-demo';
import { ecrireMeta } from './schema';
import type { PaquetPassager, Provenance } from './types';

const provenance = (p: Provenance) => JSON.stringify({ source: p.source, aVerifier: p.aVerifier, champsFictifs: p.champsFictifs });
const bool = (b: boolean) => (b ? 1 : 0);

/**
 * Range un paquet passager dans la base locale, en une seule transaction :
 * soit tout est remplacé, soit rien ne change (pas de base à moitié écrite si l'app est coupée).
 *
 * Le parking mémo et les notifications ne sont pas touchés : ce sont les données du passager.
 */
export async function importerPaquet(
  db: SQLiteDatabase,
  paquet: PaquetPassager,
  origine: 'embarque' | 'serveur',
  etag: string | null,
): Promise<void> {
  const { reservation: r, navire: n } = paquet;
  const code = n.navire.code;

  await db.withExclusiveTransactionAsync(async (tx) => {
    // Navire
    await tx.runAsync('DELETE FROM navire WHERE code = ?', code);
    await tx.runAsync(
      'INSERT INTO navire (code, nom, details_json, empreinte, avertissement, sources_json, graphe_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
      code,
      n.navire.nom,
      JSON.stringify(n.navire.details),
      n.empreinte,
      n.avertissement,
      JSON.stringify(n.sources),
      JSON.stringify(n.graphe),
    );

    for (const table of ['ponts', 'cabines', 'lieux', 'garages', 'liaisons']) {
      await tx.runAsync(`DELETE FROM ${table} WHERE navire_code = ?`, code);
    }

    for (const p of n.ponts) {
      await tx.runAsync(
        'INSERT INTO ponts (navire_code, numero, usage, plan_svg, altitude_m, provenance_json, details_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
        code, p.numero, p.usage, p.planSvg, p.altitudeM, provenance(p), JSON.stringify({ ...p.details, recalage: p.recalage }),
      );
    }

    const insCabine = await tx.prepareAsync(
      `INSERT INTO cabines (navire_code, numero, pont, type, capacite, accessible_pmr, animaux_acceptes, serrure_connectee,
        x, y, largeur, hauteur, forme, provenance_json) VALUES ($code, $numero, $pont, $type, $capacite, $pmr, $animaux, $serrure,
        $x, $y, $largeur, $hauteur, $forme, $provenance)`,
    );
    try {
      for (const c of n.cabines) {
        await insCabine.executeAsync({
          $code: code, $numero: c.numero, $pont: c.pont, $type: c.type, $capacite: c.capacite,
          $pmr: bool(c.accessiblePMR), $animaux: bool(c.animauxAcceptes), $serrure: bool(c.serrureConnectee),
          $x: c.x, $y: c.y, $largeur: c.largeur, $hauteur: c.hauteur, $forme: c.forme, $provenance: provenance(c),
        });
      }
    } finally {
      await insCabine.finalizeAsync();
    }

    for (const l of n.lieux) {
      await tx.runAsync(
        `INSERT INTO lieux (navire_code, id, nom, type, pont, zone, description, x, y, horaires, provenance_json, details_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        code, l.id, l.nom, l.type, l.pont, l.zone, l.description, l.x, l.y, l.horaires, provenance(l), JSON.stringify(l.details ?? null),
      );
    }

    for (const g of n.garages) {
      await tx.runAsync(
        `INSERT INTO garages (navire_code, id, pont, couleur, pictogramme, zone, escalier, x, y, y_min, y_max, provenance_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        code, g.id, g.pont, g.couleur, g.pictogramme, g.zone, g.escalier, g.x, g.y, g.yMin, g.yMax, provenance(g),
      );
    }

    for (const l of n.liaisons) {
      await tx.runAsync(
        `INSERT INTO liaisons (navire_code, id, type, nom, couleur, zone, x, y, ponts_json, provenance_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        code, l.id, l.type, l.nom, l.couleur, l.zone, l.x, l.y, JSON.stringify(l.ponts), provenance(l),
      );
    }

    // Réservation du passager
    await tx.runAsync('DELETE FROM reservation WHERE id = ?', r.reservationId);
    await tx.runAsync(
      `INSERT INTO reservation (id, source, categorie, places_par_cabine, adultes, enfants, animaux, mobilite_reduite, vehicule,
        navire_code, traversee_json, empreinte, genere_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.reservationId, r.source, r.categorie, r.placesParCabine, r.passagers.adultes, r.passagers.enfants, r.passagers.animaux,
      bool(r.passagers.mobiliteReduite), r.vehicule, code, JSON.stringify(r.traversee), paquet.empreinte, paquet.genereLe,
    );

    await tx.runAsync('DELETE FROM reservation_cabine WHERE reservation_id = ?', r.reservationId);
    for (const c of r.cabines) {
      await tx.runAsync('INSERT INTO reservation_cabine (reservation_id, numero) VALUES (?, ?)', r.reservationId, c.numero);
    }

    const carte = carteDeDemonstration(r);
    await tx.runAsync(
      `INSERT OR REPLACE INTO carte_embarquement (reservation_id, code, immatriculation, heure_limite, champs_fictifs_json)
       VALUES (?, ?, ?, ?, ?)`,
      carte.reservationId, carte.code, carte.immatriculation, carte.heureLimite, JSON.stringify(carte.champsFictifs),
    );

    await tx.runAsync('DELETE FROM itineraires WHERE reservation_id = ?', r.reservationId);
    const insIti = await tx.prepareAsync(
      `INSERT OR REPLACE INTO itineraires (reservation_id, depart, arrivee, pmr, distance_m, duree_min, contenu_json)
       VALUES ($id, $depart, $arrivee, $pmr, $distance, $duree, $contenu)`,
    );
    try {
      for (const i of paquet.itineraires) {
        await insIti.executeAsync({
          $id: r.reservationId, $depart: i.depart, $arrivee: i.arrivee, $pmr: bool(i.pmr),
          $distance: i.distanceM, $duree: i.dureeMin, $contenu: JSON.stringify(i),
        });
      }
    } finally {
      await insIti.finalizeAsync();
    }

    await tx.runAsync('DELETE FROM plus_proches WHERE reservation_id = ?', r.reservationId);
    for (const [depart, parType] of Object.entries(paquet.plusProches)) {
      for (const [type, v] of Object.entries(parType)) {
        await tx.runAsync(
          'INSERT INTO plus_proches (reservation_id, depart, type, normal, pmr) VALUES (?, ?, ?, ?, ?)',
          r.reservationId, depart, type, v.normal, v.pmr,
        );
      }
    }

    await ecrireMeta(tx, 'reservation_active', r.reservationId);
    await ecrireMeta(tx, `origine:${r.reservationId}`, origine);
    await ecrireMeta(tx, `etag:${r.reservationId}`, etag);
  });
}
