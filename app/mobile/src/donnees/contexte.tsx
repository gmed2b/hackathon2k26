import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useDemoFac } from '../explorer/reglages';
import { garagesDuPlan, type Garage } from '../garages';
import { niveauDe, type LieuPlan, type Plan } from '../navigation/modele';
import { chargerNavire } from './navires';
import * as Q from './requetes';
import { RESERVATION_DEMO, RESERVATION_DEMO_FAC, chargerEmbarqueSiVide, synchroniser, type ResultatSynchro } from './synchro';
import type { Cabine, CarteEmbarquement, EtatSynchro, Notification, ParkingMemo } from './types';

/** Cabine de la réservation, située sur le modèle du navire. */
export type CabineBord = Cabine & {
  /** Niveau du modèle (« MSE:level:pont-8 »), si la cabine est sur le plan. */
  niveau: string | null;
  /** « pont 8 », ou dans le bâtiment de démonstration « 2e étage ». */
  nomPont: string;
};

export type Donnees = {
  etat: 'chargement' | 'pret' | 'erreur';
  erreur: string | null;
  reservation: Q.Reservation | null;
  cabines: CabineBord[];
  /** Première cabine du passager (la démo n'en a qu'une). */
  cabine: CabineBord | null;
  carte: CarteEmbarquement | null;
  /**
   * Le navire de la traversée (code de la réservation), au format du guidage : plan, ponts, lieux, cabines, QR.
   * Null si son paquet n'est pas encore sur le téléphone.
   */
  navire: Plan | null;
  /** Lieux du navire (restaurants, bars, toilettes, ponts extérieurs…), sans les zones de garage. */
  lieux: LieuPlan[];
  garages: Garage[];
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

/**
 * Vérification automatique auprès du back tant que l'app est au premier plan. Chaque requête porte l'ETag du
 * paquet déjà reçu : sans changement, le serveur répond 304 sans corps. Un choix de cabine fait sur le site
 * arrive donc sur le téléphone en quelques secondes, sans geste du passager.
 */
const INTERVALLE_VERIFICATION_MS = 10_000;

type Instantane = Pick<
  Donnees,
  'reservation' | 'cabines' | 'cabine' | 'carte' | 'navire' | 'lieux' | 'garages' | 'parking' | 'synchro' | 'notifications'
>;

const VIDE: Instantane = {
  reservation: null, cabines: [], cabine: null, carte: null, navire: null, lieux: [], garages: [], parking: null, synchro: null,
  notifications: [],
};

/**
 * Fournit à tous les écrans les données hors ligne : la réservation (SQLite) et le modèle de son navire
 * (paquet reçu du serveur, sinon paquet embarqué). Au démarrage : paquets embarqués si la base est vide,
 * lecture locale, puis vérification auprès du back en arrière-plan.
 *
 * Réglage « Démo dans le bâtiment de la fac » : la réservation affichée devient DEMO-FAC-001, dont le
 * « navire » est le bâtiment de la fac (code FAC).
 */
export function DonneesProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const demoFac = useDemoFac();
  const [etat, setEtat] = useState<Donnees['etat']>('chargement');
  const [erreur, setErreur] = useState<string | null>(null);
  const [pretBase, setPretBase] = useState(false);
  const [donnees, setDonnees] = useState<Instantane>(VIDE);
  const [dernierResultat, setDernierResultat] = useState<ResultatSynchro | null>(null);
  const [synchroEnCours, setSynchroEnCours] = useState(false);
  const courant = useRef<{ reservation: string; navire: string | null }>({ reservation: RESERVATION_DEMO, navire: null });

  const relire = useCallback(async () => {
    const id = demoFac ? RESERVATION_DEMO_FAC : ((await Q.lireReservationActive(db)) ?? RESERVATION_DEMO);
    const reservation = await Q.lireReservation(db, id);
    const code = reservation?.navireCode ?? null;
    courant.current = { reservation: id, navire: code };
    let local: Awaited<ReturnType<typeof chargerNavire>> = null;
    try {
      local = code ? await chargerNavire(db, code) : null;
    } catch (e) {
      console.warn(`Paquet du navire ${code} illisible :`, e);
    }
    const plan = local?.plan ?? null;
    const cabines: CabineBord[] = (await Q.lireCabinesReservation(db, id)).map((c) => {
      const sur = plan?.cabines.get(c.numero);
      return { ...c, niveau: sur?.niveau ?? null, nomPont: sur && plan ? niveauDe(plan, sur.niveau).nom : `pont ${c.pont}` };
    });
    setDonnees({
      reservation,
      cabines,
      cabine: cabines[0] ?? null,
      carte: await Q.lireCarte(db, id),
      navire: plan,
      lieux: plan ? plan.lieux.filter((l) => l.categorie !== 'garage') : [],
      garages: garagesDuPlan(plan),
      parking: await Q.lireParking(db, id),
      synchro: await Q.lireEtatSynchro(db, id, plan && code ? { code, version: plan.version, origine: local!.origine } : null),
      notifications: await Q.lireNotifications(db),
    });
  }, [db, demoFac]);

  const enCours = useRef(false);

  /**
   * Demande au back si la réservation ou son navire ont changé. `silencieux` : vérification automatique,
   * sans l'indicateur « tirer pour actualiser ». Si la cabine a changé (choix fait sur le site), une
   * notification le dit.
   */
  const verifier = useCallback(
    async (silencieux: boolean) => {
      if (enCours.current) return;
      enCours.current = true;
      if (!silencieux) setSynchroEnCours(true);
      try {
        const id = courant.current.reservation;
        const avant = (await Q.lireCabinesReservation(db, id)).map((c) => c.numero).join(', ');
        const resultat = await synchroniser(db, id, courant.current.navire);
        if (!silencieux || resultat.etat !== 'a-jour') setDernierResultat(resultat);
        if (resultat.etat === 'mis-a-jour') {
          const apres = await Q.lireCabinesReservation(db, id);
          const numeros = apres.map((c) => c.numero).join(', ');
          if (avant && numeros && numeros !== avant) {
            await Q.ajouterNotification(db, {
              id: `cabine:${id}:${numeros}:${Date.now()}`,
              titre: apres.length > 1 ? 'Vos cabines ont changé' : 'Votre cabine a changé',
              corps: `${apres.length > 1 ? 'Cabines' : 'Cabine'} ${numeros} (au lieu de ${avant}) : votre choix sur le site est enregistré sur ce téléphone.`,
              recueLe: new Date().toISOString(),
              lien: '/a-bord',
              demo: false,
            });
          }
        }
        if (resultat.etat === 'mis-a-jour' || (!silencieux && resultat.etat !== 'sans-api')) await relire();
      } catch (e) {
        setDernierResultat({ etat: 'erreur', message: String(e) });
      } finally {
        enCours.current = false;
        if (!silencieux) setSynchroEnCours(false);
      }
    },
    [db, relire],
  );

  const actualiser = useCallback(() => verifier(false), [verifier]);

  // Retour au premier plan, puis toutes les 10 s tant que l'app est ouverte : vérification silencieuse.
  useEffect(() => {
    if (etat !== 'pret') return;
    let minuterie: ReturnType<typeof setInterval> | null = null;
    const demarrer = () => {
      if (!minuterie) minuterie = setInterval(() => verifier(true), INTERVALLE_VERIFICATION_MS);
    };
    const arreter = () => {
      if (minuterie) clearInterval(minuterie);
      minuterie = null;
    };
    if (AppState.currentState === 'active') demarrer();
    const abonnement = AppState.addEventListener('change', (etatApp) => {
      if (etatApp === 'active') {
        verifier(true);
        demarrer();
      } else arreter();
    });
    return () => {
      arreter();
      abonnement.remove();
    };
  }, [etat, verifier]);

  // Premier lancement : les paquets embarqués entrent dans la base.
  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const premierLancement = await chargerEmbarqueSiVide(db);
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
        if (!annule) setPretBase(true);
      } catch (e) {
        if (annule) return;
        setErreur(String(e));
        setEtat('erreur');
      }
    })();
    return () => {
      annule = true;
    };
  }, [db]);

  // Lecture locale (et à chaque changement de réservation affichée), puis vérification auprès du back sans bloquer.
  useEffect(() => {
    if (!pretBase) return;
    let annule = false;
    (async () => {
      try {
        await relire();
        if (annule) return;
        setEtat('pret');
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
  }, [pretBase, relire, actualiser]);

  const enregistrerParking = useCallback<Donnees['enregistrerParking']>(
    async (m) => {
      await Q.ecrireParking(db, { ...m, reservationId: courant.current.reservation, enregistreLe: new Date().toISOString() });
      await relire();
    },
    [db, relire],
  );

  const effacerParking = useCallback(async () => {
    await Q.effacerParking(db, courant.current.reservation);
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
