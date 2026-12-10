import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import * as Q from './requetes';
import { RESERVATION_DEMO, chargerPaquetEmbarqueSiVide, synchroniser, type ResultatSynchro } from './synchro';
import type { Cabine, CarteEmbarquement, EtatSynchro, Garage, Liaison, Lieu, Notification, ParkingMemo, Pont } from './types';

export type Donnees = {
  etat: 'chargement' | 'pret' | 'erreur';
  erreur: string | null;
  reservation: Q.Reservation | null;
  cabines: Cabine[];
  /** Première cabine du passager (la démo n'en a qu'une). */
  cabine: Cabine | null;
  carte: CarteEmbarquement | null;
  navire: { code: string; nom: string; avertissement: string | null } | null;
  ponts: Pont[];
  lieux: Lieu[];
  garages: Garage[];
  liaisons: Liaison[];
  parking: ParkingMemo | null;
  synchro: EtatSynchro | null;
  dernierResultat: ResultatSynchro | null;
  synchroEnCours: boolean;
  notifications: Notification[];
  actualiser: () => Promise<void>;
  enregistrerParking: (m: Omit<ParkingMemo, 'reservationId' | 'enregistreLe'>) => Promise<void>;
  effacerParking: () => Promise<void>;
  marquerLue: (id: string) => Promise<void>;
  ajouterNotification: (n: Omit<Notification, 'lue'>) => Promise<void>;
};

const Contexte = createContext<Donnees | null>(null);

type Instantane = Pick<
  Donnees,
  'reservation' | 'cabines' | 'cabine' | 'carte' | 'navire' | 'ponts' | 'lieux' | 'garages' | 'liaisons' | 'parking' | 'synchro' | 'notifications'
>;

const VIDE: Instantane = {
  reservation: null, cabines: [], cabine: null, carte: null, navire: null, ponts: [], lieux: [], garages: [], liaisons: [],
  parking: null, synchro: null, notifications: [],
};

/**
 * Fournit à tous les écrans les données hors ligne lues dans SQLite.
 * Au démarrage : paquet embarqué si la base est vide, lecture locale, puis vérification auprès du back en arrière-plan.
 */
export function DonneesProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [etat, setEtat] = useState<Donnees['etat']>('chargement');
  const [erreur, setErreur] = useState<string | null>(null);
  const [donnees, setDonnees] = useState<Instantane>(VIDE);
  const [dernierResultat, setDernierResultat] = useState<ResultatSynchro | null>(null);
  const [synchroEnCours, setSynchroEnCours] = useState(false);
  const reservationId = useRef<string>(RESERVATION_DEMO);

  const relire = useCallback(async () => {
    const id = (await Q.lireReservationActive(db)) ?? RESERVATION_DEMO;
    reservationId.current = id;
    const reservation = await Q.lireReservation(db, id);
    const code = reservation?.navireCode ?? 'MSE';
    const cabines = reservation ? await Q.lireCabinesReservation(db, id, code) : [];
    setDonnees({
      reservation,
      cabines,
      cabine: cabines[0] ?? null,
      carte: await Q.lireCarte(db, id),
      navire: await Q.lireNavire(db, code),
      ponts: await Q.lirePonts(db, code),
      lieux: await Q.lireLieux(db, code),
      garages: await Q.lireGarages(db, code),
      liaisons: await Q.lireLiaisons(db, code),
      parking: await Q.lireParking(db, id),
      synchro: await Q.lireEtatSynchro(db, id),
      notifications: await Q.lireNotifications(db),
    });
  }, [db]);

  const actualiser = useCallback(async () => {
    setSynchroEnCours(true);
    try {
      const resultat = await synchroniser(db, reservationId.current);
      setDernierResultat(resultat);
      if (resultat.etat === 'mis-a-jour' || resultat.etat === 'a-jour') await relire();
    } catch (e) {
      setDernierResultat({ etat: 'erreur', message: String(e) });
    } finally {
      setSynchroEnCours(false);
    }
  }, [db, relire]);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const premierLancement = await chargerPaquetEmbarqueSiVide(db);
        if (premierLancement) {
          await Q.ajouterNotification(db, {
            id: 'paquet-embarque',
            titre: 'Votre traversée est disponible hors ligne',
            corps: 'Carte d’embarquement, plan du navire et itinéraires sont enregistrés sur ce téléphone.',
            recueLe: new Date().toISOString(),
            lien: '/',
            demo: false,
          });
        }
        await relire();
        if (annule) return;
        setEtat('pret');
        // Vérification auprès du back sans bloquer l'affichage.
        actualiser();
      } catch (e) {
        if (annule) return;
        setErreur(String(e));
        setEtat('erreur');
      }
    })();
    return () => {
      annule = true;
    };
  }, [db, relire, actualiser]);

  const enregistrerParking = useCallback<Donnees['enregistrerParking']>(
    async (m) => {
      await Q.ecrireParking(db, { ...m, reservationId: reservationId.current, enregistreLe: new Date().toISOString() });
      await relire();
    },
    [db, relire],
  );

  const effacerParking = useCallback(async () => {
    await Q.effacerParking(db, reservationId.current);
    await relire();
  }, [db, relire]);

  const marquerLue = useCallback(
    async (id: string) => {
      await Q.marquerNotificationLue(db, id);
      setDonnees((d) => ({ ...d, notifications: d.notifications.map((n) => (n.id === id ? { ...n, lue: true } : n)) }));
    },
    [db],
  );

  const ajouterNotification = useCallback(
    async (n: Omit<Notification, 'lue'>) => {
      await Q.ajouterNotification(db, n);
      const notifications = await Q.lireNotifications(db);
      setDonnees((d) => ({ ...d, notifications }));
    },
    [db],
  );

  const valeur = useMemo<Donnees>(
    () => ({
      ...donnees,
      etat,
      erreur,
      dernierResultat,
      synchroEnCours,
      actualiser,
      enregistrerParking,
      effacerParking,
      marquerLue,
      ajouterNotification,
    }),
    [donnees, etat, erreur, dernierResultat, synchroEnCours, actualiser, enregistrerParking, effacerParking, marquerLue, ajouterNotification],
  );

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useDonnees(): Donnees {
  const v = useContext(Contexte);
  if (!v) throw new Error('useDonnees doit être appelé sous <DonneesProvider>.');
  return v;
}
