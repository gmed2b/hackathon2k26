import { Stack } from 'expo-router';

import { couleurs } from '../../../theme';

/**
 * Pile de l'onglet À bord : le hub, puis ses écrans (la barre d'onglets reste visible, comme dans l'app officielle).
 * Retour d'une main : sur les écrans sans geste horizontal, glisser vers la droite n'importe où sur l'écran
 * ramène à À bord (iOS), sans aller chercher le bouton du coin haut gauche. Les écrans qui se manipulent au doigt
 * (vue 3D, plan du guidage, caméra) gardent le geste depuis le bord seulement.
 */
export default function PileABord() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: couleurs.fond }, fullScreenGestureEnabled: true }}>
      <Stack.Screen name="explorer" options={{ fullScreenGestureEnabled: false }} />
      <Stack.Screen name="naviguer" options={{ fullScreenGestureEnabled: false }} />
      <Stack.Screen name="guidage-ar" options={{ fullScreenGestureEnabled: false }} />
      <Stack.Screen name="scanner" options={{ fullScreenGestureEnabled: false }} />
    </Stack>
  );
}
