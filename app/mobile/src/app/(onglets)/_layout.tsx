import { Tabs } from 'expo-router/js-tabs';

import { BarreOnglets } from '../../composants/BarreOnglets';
import { couleurs } from '../../theme';

/** Les cinq onglets de l'app, avec la barre flottante en pilule. Chaque écran dessine son propre en-tête. */
export default function Onglets() {
  return (
    <Tabs
      tabBar={(props) => <BarreOnglets {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: couleurs.fond } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ma traversée' }} />
      <Tabs.Screen name="reservation" options={{ title: 'Réservation' }} />
      <Tabs.Screen name="compte" options={{ title: 'Mon compte' }} />
      <Tabs.Screen name="a-bord" options={{ title: 'À bord' }} />
      <Tabs.Screen name="notifications" options={{ title: 'Notifications' }} />
    </Tabs>
  );
}
