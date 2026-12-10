import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { LigneListe } from '../../composants/elements';
import { couleurs, espace, texte } from '../../theme';

const ENTREES: { titre: string; icone: string; href: Href }[] = [
  { titre: 'Accueil', icone: 'home-outline', href: '/' },
  { titre: 'Infos pratiques', icone: 'information-circle-outline', href: '/menu/infos-pratiques' },
  { titre: 'Changer la langue', icone: 'globe-outline', href: '/menu/langue' },
  { titre: 'Besoin d’aide ?', icone: 'help-circle-outline', href: '/menu/aide' },
  { titre: 'Conditions générales de vente', icone: 'document-text-outline', href: '/menu/cgv' },
  { titre: 'Conditions générales d’utilisation', icone: 'clipboard-outline', href: '/menu/cgu' },
  { titre: 'Protection des données personnelles', icone: 'shield-outline', href: '/menu/donnees' },
];

/** Menu (bouton rond en haut à droite de chaque écran). */
export default function Menu() {
  const version = Constants.expoConfig?.version ?? '0.0.0';
  return (
    <Ecran titre="Menu" retour menu={false} sousOnglets={false} fondBlanc sansMarge>
      <View style={styles.liste}>
        {ENTREES.map((e) => (
          <LigneListe
            key={e.titre}
            titre={e.titre}
            icone={e.icone}
            iconeCarree={false}
            couleurTitre={couleurs.marine}
            onPress={() => (e.href === '/' ? router.dismissTo('/') : router.push(e.href))}
          />
        ))}
      </View>
      <View style={styles.pied}>
        <Text style={styles.version}>Version {version}</Text>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  liste: { marginTop: espace.xl },
  pied: { padding: espace.xl, gap: espace.l, marginTop: espace.xxl },
  version: { ...texte.corpsFort, color: couleurs.marine, textAlign: 'center' },
});
