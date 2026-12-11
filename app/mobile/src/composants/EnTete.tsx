import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../theme';
import { Icone } from './Icone';

type Props = {
  titre: string;
  /** Bouton retour à gauche ; `libelle` l'affiche en pilule (« ‹ À bord »), comme dans l'app officielle. */
  retour?: boolean | { libelle: string };
  /** Bouton menu rond (burger) à droite. */
  menu?: boolean;
};

/**
 * En-tête commun : titre centré, retour rond à gauche, menu rond à droite, filet gris en bas.
 * Volontairement bas (le haut de l'écran est la zone la moins accessible au pouce) : rien d'essentiel
 * n'y vit seul. Le retour se fait aussi d'un glissement depuis le bord gauche (geste natif d'iOS).
 */
export function EnTete({ titre, retour = false, menu = true }: Props) {
  const insets = useSafeAreaInsets();
  const libelleRetour = typeof retour === 'object' ? retour.libelle : null;

  return (
    <View style={[styles.conteneur, { paddingTop: insets.top + espace.xs }]}>
      <View style={styles.ligne}>
        <View style={styles.cote}>
          {retour ? (
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              accessibilityRole="button"
              accessibilityLabel={libelleRetour ? `Retour à ${libelleRetour}` : 'Retour'}
              hitSlop={8}
              style={({ pressed }) => [styles.rond, libelleRetour && styles.pilule, pressed && styles.appui]}
            >
              <Icone nom="chevron-back" taille={26} couleur={couleurs.texte} />
              {libelleRetour ? (
                <Text style={styles.libelleRetour} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  {libelleRetour}
                </Text>
              ) : null}
            </Pressable>
          ) : null}
        </View>
        <Text style={styles.titre} accessibilityRole="header" numberOfLines={2} maxFontSizeMultiplier={1.6}>
          {titre}
        </Text>
        <View style={[styles.cote, styles.droite]}>
          {menu ? (
            <Pressable
              onPress={() => router.push('/menu')}
              accessibilityRole="button"
              accessibilityLabel="Ouvrir le menu"
              hitSlop={8}
              style={({ pressed }) => [styles.rond, pressed && styles.appui]}
            >
              <Icone nom="menu" taille={30} couleur={couleurs.marine} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: {
    backgroundColor: couleurs.blanc,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#B9BAC0',
    paddingBottom: espace.xs,
    zIndex: 2,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: espace.m, minHeight: 52 },
  cote: { minWidth: CIBLE_MIN + 8, flexDirection: 'row' },
  droite: { justifyContent: 'flex-end' },
  titre: { ...texte.enTete, flex: 1, textAlign: 'center', marginHorizontal: espace.s },
  rond: {
    minWidth: CIBLE_MIN + 4,
    height: CIBLE_MIN + 4,
    borderRadius: rayons.pilule,
    backgroundColor: couleurs.blanc,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    ...ombre,
    shadowOpacity: 0.08,
  },
  pilule: { paddingLeft: espace.s, paddingRight: espace.l, gap: 2 },
  libelleRetour: { fontFamily: police, fontSize: 17, fontWeight: '500', color: couleurs.texte, flexShrink: 1 },
  appui: { opacity: 0.6 },
});
