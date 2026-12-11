import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { LigneListe } from '../../composants/elements';
import { ecrireDemoFac, useDemoFac } from '../../explorer/reglages';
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
  const demoFac = useDemoFac();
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
      {/* Réglage de démonstration : l'app affiche la réservation DEMO-FAC-001, dont le « navire » est le bâtiment de la fac. */}
      <View style={styles.reglage}>
        <View style={styles.reglageTextes}>
          <Text style={styles.reglageTitre}>Démo dans le bâtiment de la fac</Text>
          <Text style={styles.reglageAide}>Affiche la réservation de démonstration où la fac joue le navire : plan, guidage et 3D.</Text>
        </View>
        <Switch
          value={demoFac}
          onValueChange={ecrireDemoFac}
          trackColor={{ true: couleurs.marine }}
          accessibilityLabel="Démo dans le bâtiment de la fac"
        />
      </View>
      <View style={styles.pied}>
        <Text style={styles.version}>Version {version}</Text>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  liste: { marginTop: espace.xl },
  reglage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.l,
    marginTop: espace.xl,
    paddingHorizontal: espace.xl,
    paddingVertical: espace.m,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: couleurs.separateur,
  },
  reglageTextes: { flex: 1, gap: 2 },
  reglageTitre: { ...texte.corpsFort, color: couleurs.marine },
  reglageAide: { ...texte.petit },
  pied: { padding: espace.xl, gap: espace.l, marginTop: espace.xxl },
  version: { ...texte.corpsFort, color: couleurs.marine, textAlign: 'center' },
});
