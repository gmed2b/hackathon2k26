import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau, Bloc } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { espace, texte } from '../../../theme';

/**
 * Explorer le navire : ÉCRAN PROVISOIRE. Le plan pont par pont sera construit en phase 2.
 * Paramètre facultatif : `repere` (identifiant du QR code scanné, pour centrer le plan sur « Vous êtes ici »).
 */
export default function Explorer() {
  const { repere } = useLocalSearchParams<{ repere?: string }>();
  const { navire, ponts } = useDonnees();

  return (
    <Ecran titre="Explorer le navire" retour={{ libelle: 'À bord' }}>
      <Bloc style={styles.bloc}>
        <Icone nom="map-outline" taille={48} />
        <Text style={styles.titre} accessibilityRole="header">
          Bientôt
        </Text>
        <Text style={styles.texte}>
          Le plan du {navire?.nom ?? 'navire'}, pont par pont, avec tous les lieux à bord, arrive dans une prochaine version.
        </Text>
        {repere ? <Bandeau icone="qr-code-outline">{`Repère scanné : ${repere}`}</Bandeau> : null}
      </Bloc>
      <View accessible accessibilityLabel={`${ponts.length} ponts enregistrés sur ce téléphone`}>
        <Text style={styles.petit}>{ponts.length} ponts déjà enregistrés sur ce téléphone, disponibles sans réseau.</Text>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  bloc: { alignItems: 'center', gap: espace.m, paddingVertical: espace.xxl },
  titre: { ...texte.titre },
  texte: { ...texte.corps, textAlign: 'center' },
  petit: { ...texte.petit, textAlign: 'center' },
});
