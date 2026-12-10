import { Stack } from 'expo-router';

import { couleurs } from '../../../theme';

/** Pile de l'onglet À bord : le hub, puis ses écrans (la barre d'onglets reste visible, comme dans l'app officielle). */
export default function PileABord() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond } }} />;
}
