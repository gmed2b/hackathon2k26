import type { SQLiteDatabase } from 'expo-sqlite';

import { lireMeta } from './schema';
import type {
  Cabine,
  CarteEmbarquement,
  EtatSynchro,
  Garage,
  Itineraire,
  Liaison,
  Lieu,
  Notification,
  ParkingMemo,
  Pont,
  Provenance,
  Traversee,
} from './types';

/** Réservation telle que l'app la lit dans la base locale. */
export type Reservation = {
  id: string;
  source: string;
  categorie: string | null;
  placesParCabine: number | null;
  passagers: { adultes: number; enfants: number; animaux: number; mobiliteReduite: boolean };
  vehicule: string | null;
  navireCode: string;
  traversee: Traversee;
};

const lireProvenance = (json: string): Provenance => JSON.parse(json) as Provenance;

export async function lireReservationActive(db: SQLiteDatabase): Promise<string | null> {
  return lireMeta(db, 'reservation_active');
}

export async function lireReservation(db: SQLiteDatabase, id: string): Promise<Reservation | null> {
  const r = await db.getFirstAsync<{
    id: string; source: string; categorie: string | null; places_par_cabine: number | null; adultes: number; enfants: number;
    animaux: number; mobilite_reduite: number; vehicule: string | null; navire_code: string; traversee_json: string;
  }>('SELECT * FROM reservation WHERE id = ?', id);
  if (!r) return null;
  return {
    id: r.id,
    source: r.source,
    categorie: r.categorie,
    placesParCabine: r.places_par_cabine,
    passagers: { adultes: r.adultes, enfants: r.enfants, animaux: r.animaux, mobiliteReduite: r.mobilite_reduite === 1 },
    vehicule: r.vehicule,
    navireCode: r.navire_code,
    traversee: JSON.parse(r.traversee_json) as Traversee,
  };
}

type LigneCabine = {
  numero: string; pont: number; type: string; capacite: number; accessible_pmr: number; animaux_acceptes: number;
  serrure_connectee: number; x: number; y: number; largeur: number; hauteur: number; forme: string; provenance_json: string;
};

const versCabine = (c: LigneCabine): Cabine => ({
  ...lireProvenance(c.provenance_json),
  numero: c.numero,
  pont: c.pont,
  type: c.type,
  capacite: c.capacite,
  accessiblePMR: c.accessible_pmr === 1,
  animauxAcceptes: c.animaux_acceptes === 1,
  serrureConnectee: c.serrure_connectee === 1,
  x: c.x,
  y: c.y,
  largeur: c.largeur,
  hauteur: c.hauteur,
  forme: c.forme,
});

export async function lireCabinesReservation(db: SQLiteDatabase, reservationId: string, navireCode: string): Promise<Cabine[]> {
  const lignes = await db.getAllAsync<LigneCabine>(
    `SELECT c.* FROM reservation_cabine rc JOIN cabines c ON c.numero = rc.numero AND c.navire_code = ?
     WHERE rc.reservation_id = ? ORDER BY c.numero`,
    navireCode,
    reservationId,
  );
  return lignes.map(versCabine);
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

export async function lireNavire(db: SQLiteDatabase, code: string): Promise<{ code: string; nom: string; avertissement: string | null } | null> {
  return db.getFirstAsync('SELECT code, nom, avertissement FROM navire WHERE code = ?', code);
}

export async function lirePonts(db: SQLiteDatabase, code: string): Promise<Pont[]> {
  const lignes = await db.getAllAsync<{
    numero: number; usage: string | null; plan_svg: string | null; altitude_m: number | null; provenance_json: string; details_json: string | null;
  }>('SELECT * FROM ponts WHERE navire_code = ? ORDER BY numero', code);
  return lignes.map((p) => ({
    ...lireProvenance(p.provenance_json),
    numero: p.numero,
    usage: p.usage,
    planSvg: p.plan_svg,
    largeurPlan: null,
    hauteurPlan: null,
    altitudeM: p.altitude_m,
    recalage: {},
    details: p.details_json ? (JSON.parse(p.details_json) as Record<string, unknown>) : {},
  }));
}

export async function lireLieux(db: SQLiteDatabase, code: string): Promise<Lieu[]> {
  const lignes = await db.getAllAsync<{
    id: string; nom: string; type: string | null; pont: number; zone: string | null; description: string | null;
    x: number | null; y: number | null; horaires: string | null; provenance_json: string; details_json: string | null;
  }>('SELECT * FROM lieux WHERE navire_code = ? ORDER BY pont DESC, nom', code);
  return lignes.map((l) => ({
    ...lireProvenance(l.provenance_json),
    id: l.id,
    nom: l.nom,
    type: l.type,
    pont: l.pont,
    zone: l.zone,
    description: l.description,
    x: l.x,
    y: l.y,
    horaires: l.horaires,
    details: l.details_json ? (JSON.parse(l.details_json) as Record<string, unknown> | null) : null,
  }));
}

export async function lireGarages(db: SQLiteDatabase, code: string): Promise<Garage[]> {
  const lignes = await db.getAllAsync<{
    id: string; pont: number; couleur: string; pictogramme: string; zone: string; escalier: string;
    x: number; y: number; y_min: number; y_max: number; provenance_json: string;
  }>('SELECT * FROM garages WHERE navire_code = ? ORDER BY pont, id', code);
  return lignes.map((g) => ({
    ...lireProvenance(g.provenance_json),
    id: g.id,
    pont: g.pont,
    couleur: g.couleur,
    pictogramme: g.pictogramme,
    zone: g.zone,
    escalier: g.escalier,
    x: g.x,
    y: g.y,
    yMin: g.y_min,
    yMax: g.y_max,
  }));
}

export async function lireLiaisons(db: SQLiteDatabase, code: string): Promise<Liaison[]> {
  const lignes = await db.getAllAsync<{
    id: string; type: string; nom: string; couleur: string | null; zone: string | null; x: number | null; y: number | null;
    ponts_json: string; provenance_json: string;
  }>('SELECT * FROM liaisons WHERE navire_code = ? ORDER BY type, id', code);
  return lignes.map((l) => ({
    ...lireProvenance(l.provenance_json),
    id: l.id,
    type: l.type,
    nom: l.nom,
    couleur: l.couleur,
    zone: l.zone,
    x: l.x,
    y: l.y,
    ponts: JSON.parse(l.ponts_json) as number[],
  }));
}

/** Graphe de circulation du navire (format NavigationGraph du front), pour calculer un itinéraire sur le téléphone. */
export async function lireGraphe(db: SQLiteDatabase, code: string): Promise<unknown | null> {
  const l = await db.getFirstAsync<{ graphe_json: string | null }>('SELECT graphe_json FROM navire WHERE code = ?', code);
  return l?.graphe_json ? JSON.parse(l.graphe_json) : null;
}

/** Itinéraire calculé d'avance par le back, retrouvé par (départ, arrivée, PMR). */
export async function lireItineraire(
  db: SQLiteDatabase,
  reservationId: string,
  depart: string,
  arrivee: string,
  pmr = false,
): Promise<Itineraire | null> {
  const l = await db.getFirstAsync<{ contenu_json: string }>(
    'SELECT contenu_json FROM itineraires WHERE reservation_id = ? AND depart = ? AND arrivee = ? AND pmr = ?',
    reservationId, depart, arrivee, pmr ? 1 : 0,
  );
  return l ? (JSON.parse(l.contenu_json) as Itineraire) : null;
}

/** Distance (m) de la cabine vers chaque destination, d'après les itinéraires du paquet. */
export async function lireDistancesDepuis(db: SQLiteDatabase, reservationId: string, depart: string): Promise<Map<string, number>> {
  const lignes = await db.getAllAsync<{ arrivee: string; distance_m: number | null }>(
    'SELECT arrivee, distance_m FROM itineraires WHERE reservation_id = ? AND depart = ? AND pmr = 0',
    reservationId, depart,
  );
  const m = new Map<string, number>();
  for (const l of lignes) if (l.distance_m !== null) m.set(l.arrivee, l.distance_m);
  return m;
}

/** Lieux les plus proches de la cabine, par type (« toilettes » → « lieu:toilettes-pont-7 »). */
export async function lirePlusProches(db: SQLiteDatabase, reservationId: string, depart: string): Promise<Map<string, string>> {
  const lignes = await db.getAllAsync<{ type: string; normal: string | null }>(
    'SELECT type, normal FROM plus_proches WHERE reservation_id = ? AND depart = ?',
    reservationId, depart,
  );
  const m = new Map<string, string>();
  for (const l of lignes) if (l.normal) m.set(l.type, l.normal);
  return m;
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

export async function lireEtatSynchro(db: SQLiteDatabase, reservationId: string): Promise<EtatSynchro | null> {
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
