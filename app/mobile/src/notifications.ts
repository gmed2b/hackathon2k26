import * as Notifications from 'expo-notifications';

import type { Notification } from './donnees/types';

/** Affiche les notifications même quand l'app est ouverte. */
export function configurerNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

async function autorisees(): Promise<boolean> {
  const actuel = await Notifications.getPermissionsAsync();
  if (actuel.granted) return true;
  if (!actuel.canAskAgain) return false;
  const demande = await Notifications.requestPermissionsAsync();
  return demande.granted;
}

/**
 * DÉMONSTRATION : programme dans quelques secondes le rappel « Débarquement dans 30 min ».
 * En vrai, l'heure viendrait de l'arrivée prévue de la traversée ; ici on la déclenche à la demande pour la démo.
 * Renvoie la notification à ranger dans la liste, et si le téléphone l'affichera (notifications autorisées).
 */
export async function programmerRappelDebarquement(
  delaiSecondes = 5,
): Promise<{ notification: Omit<Notification, 'lue'>; affichee: boolean }> {
  const titre = 'Débarquement dans 30 min';
  const corps = 'Retour à votre voiture : ouvrez « Retrouver ma voiture » pour retrouver votre zone et l’escalier à prendre.';
  const lien = '/a-bord/voiture';
  const permis = await autorisees();
  if (permis) {
    await Notifications.scheduleNotificationAsync({
      content: { title: titre, body: corps, data: { url: lien } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: delaiSecondes },
    });
  }
  return {
    notification: {
      id: `debarquement-${Date.now()}`,
      titre,
      corps,
      recueLe: new Date(Date.now() + delaiSecondes * 1000).toISOString(),
      lien,
      demo: true,
    },
    affichee: permis,
  };
}
