import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { EnTete } from '../../../composants/EnTete';
import { useDonnees } from '../../../donnees';
import { Explorateur } from '../../../explorer/Explorateur';
import { useDemoFac } from '../../../explorer/reglages';
import { sourceFac, sourceNavire } from '../../../explorer/sources';
import { couleurs } from '../../../theme';

/**
 * Explorer le navire : vue 3D native (three.js sur WebGPU), vue éclatée, vue pont, fiche lieu.
 * Paramètres facultatifs : `pont` (ouvre directement ce pont, « 7 » ou « R1 »), `lieu` (ouvre la fiche
 * d'un lieu, « dolce-vita » ou « cabine:7243 »), `repere`
 * (QR code scanné ; le « Vous êtes ici » viendra avec le guidage).
 * Source : le Mega Serena, ou le bâtiment de la fac si le réglage « Démo dans le bâtiment de la fac » est actif.
 */
export default function Explorer() {
  const { pont, lieu } = useLocalSearchParams<{ repere?: string; pont?: string; lieu?: string }>();
  const { lieux, garages, cabine, parking, etat } = useDonnees();
  const demoFac = useDemoFac();

  const source = useMemo(
    () => (demoFac ? sourceFac() : sourceNavire({ lieux, garages, cabine, parking })),
    [demoFac, lieux, garages, cabine, parking],
  );

  return (
    <GestureHandlerRootView style={styles.racine}>
      <EnTete titre={demoFac ? 'Explorer (démo)' : 'Explorer le navire'} retour={{ libelle: 'À bord' }} />
      <View style={styles.racine}>{etat === 'pret' || demoFac ? <Explorateur key={source.id} source={source} niveauInitial={pont ?? null} lieuInitial={lieu ?? null} /> : null}</View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: couleurs.fond },
});
