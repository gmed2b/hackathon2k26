import * as Notifications from 'expo-notifications';
import { Stack, router } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { DonneesProvider, NOM_BASE, migrer, useDonnees } from '../donnees';
import { configurerNotifications } from '../notifications';
import { couleurs, espace, police } from '../theme';

configurerNotifications();

// L'écran de lancement (tête de Maure sur jaune, voir app.json) reste affiché jusqu'à ce que la base locale soit prête.
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 300, fade: true });

/** Ouvre l'écran indiqué par une notification touchée (champ data.url). */
function useOuvertureNotifications() {
  useEffect(() => {
    const ouvrir = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as never);
    };
    ouvrir(Notifications.getLastNotificationResponse());
    const abonnement = Notifications.addNotificationResponseReceivedListener(ouvrir);
    return () => abonnement.remove();
  }, []);
}

function Navigation() {
  const { etat, erreur } = useDonnees();
  useOuvertureNotifications();

  useEffect(() => {
    if (etat !== 'chargement') SplashScreen.hide();
  }, [etat]);

  if (etat === 'chargement') {
    return (
      <View style={styles.centre} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={couleurs.marine} accessibilityLabel="Chargement de vos données" />
      </View>
    );
  }
  if (etat === 'erreur') {
    return (
      <View style={styles.centre} accessibilityLiveRegion="assertive">
        <Text style={styles.erreur}>Vos données n’ont pas pu être ouvertes.</Text>
        <Text style={styles.detail}>{erreur}</Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }}>
      <Stack.Screen name="(onglets)" />
      <Stack.Screen name="menu/index" />
      <Stack.Screen name="menu/[page]" />
    </Stack>
  );
}

export default function Racine() {
  return (
    <SQLiteProvider databaseName={NOM_BASE} onInit={migrer}>
      <DonneesProvider>
        <StatusBar style="dark" />
        <Navigation />
      </DonneesProvider>
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: couleurs.fond, padding: espace.xl, gap: espace.m },
  erreur: { fontFamily: police, fontSize: 18, fontWeight: '700', color: couleurs.erreur, textAlign: 'center' },
  detail: { fontFamily: police, fontSize: 14, color: couleurs.texteSecondaire, textAlign: 'center' },
});
