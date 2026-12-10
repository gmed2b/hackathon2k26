import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bloc } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { libelleDestination } from '../../../lieux';
import { espace, police, texte } from '../../../theme';

/**
 * Navigation vers une destination : ÉCRAN PROVISOIRE, le guidage pas à pas sera construit en phase 2.
 *
 * Paramètres :
 * - `vers`   : destination au format du back, « cabine:7243 », « garage:3A-3B », « lieu:dolce-vita », « type:toilettes » ;
 * - `depuis` : départ facultatif au même format (par défaut : la cabine du passager ou le repère scanné).
 *
 * Les itinéraires calculés d'avance sont déjà dans la base locale (table itineraires, lireItineraire()).
 */
export default function Naviguer() {
  const { vers } = useLocalSearchParams<{ vers?: string; depuis?: string }>();
  const { lieux } = useDonnees();
  const destination = vers ? libelleDestination(vers, lieux) : null;

  return (
    <Ecran titre="Navigation" retour={{ libelle: 'À bord' }}>
      <Bloc style={styles.bloc}>
        <Icone nom="navigate-outline" taille={48} />
        {destination ? (
          <Text style={styles.destination} accessibilityRole="header">
            Vers : {destination}
          </Text>
        ) : null}
        <Text style={styles.titre}>Bientôt</Text>
        <Text style={styles.texte}>Le guidage pas à pas, escalier par escalier, arrive dans une prochaine version.</Text>
      </Bloc>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  bloc: { alignItems: 'center', gap: espace.m, paddingVertical: espace.xxl },
  destination: { ...texte.sousTitre, textAlign: 'center', fontFamily: police, fontSize: 20 },
  titre: { ...texte.titre },
  texte: { ...texte.corps, textAlign: 'center' },
});
