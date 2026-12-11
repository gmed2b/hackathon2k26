import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { EnTete } from '../../../composants/EnTete';
import { Bandeau } from '../../../composants/elements';
import { useDonnees } from '../../../donnees';
import { Explorateur } from '../../../explorer/Explorateur';
import { sourceDuPlan } from '../../../explorer/sources';
import { couleurs, espace } from '../../../theme';

/**
 * Explorer le navire : vue 3D native (three.js sur WebGPU), vue éclatée, vue pont, fiche lieu.
 * Paramètres facultatifs : `pont` (ouvre directement ce pont, « 7 » ou « R1 »), `lieu` (ouvre la fiche
 * d'un lieu, « dolce-vita » ou « cabine:7243 »).
 * Source : le navire de la réservation (avec DEMO-FAC-001, le bâtiment de la fac qui joue le navire).
 */
export default function Explorer() {
  const { pont, lieu } = useLocalSearchParams<{ pont?: string; lieu?: string }>();
  const { navire, garages, cabine, parking, etat } = useDonnees();

  const source = useMemo(
    () => (navire ? sourceDuPlan(navire, { garages, cabine, parking }) : null),
    [navire, garages, cabine, parking],
  );

  return (
    <GestureHandlerRootView style={styles.racine}>
      <EnTete titre={navire?.demo ? 'Explorer (démo)' : 'Explorer le navire'} retour={{ libelle: 'À bord' }} />
      <View style={styles.racine}>
        {source ? (
          <Explorateur key={source.id} source={source} niveauInitial={pont ?? null} lieuInitial={lieu ?? null} />
        ) : etat === 'pret' ? (
          <View style={styles.message}>
            <Bandeau icone="information-circle-outline">
              {navire ? 'Pas encore de vue 3D pour ce navire.' : 'Le plan du navire n’est pas encore sur ce téléphone.'}
            </Bandeau>
          </View>
        ) : null}
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: couleurs.fond },
  message: { padding: espace.l },
});
