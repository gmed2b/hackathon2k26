import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../theme';
import { Icone } from './Icone';

type VarianteBouton = 'principal' | 'secondaire' | 'marine' | 'contour';

const VARIANTES: Record<VarianteBouton, { fond: string; texte: string; bord?: string }> = {
  principal: { fond: couleurs.jaune, texte: couleurs.marine },
  secondaire: { fond: couleurs.grisBleu, texte: couleurs.marine },
  marine: { fond: couleurs.marine, texte: couleurs.blanc },
  contour: { fond: 'transparent', texte: couleurs.marine, bord: couleurs.marine },
};

/** Bouton plein largeur, texte en capitales comme les boutons du site et de l'app de la compagnie. */
export function Bouton({
  titre,
  onPress,
  variante = 'principal',
  icone,
  iconeFin,
  indication,
  desactive,
  style,
}: {
  titre: string;
  onPress: () => void;
  variante?: VarianteBouton;
  icone?: string;
  /** L'icône après le texte (« Étape suivante › ») au lieu d'avant. */
  iconeFin?: boolean;
  indication?: string;
  desactive?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const v = VARIANTES[variante];
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="button"
      accessibilityLabel={titre}
      accessibilityHint={indication}
      accessibilityState={{ disabled: !!desactive }}
      style={({ pressed }) => [
        styles.bouton,
        { backgroundColor: v.fond, borderColor: v.bord ?? v.fond },
        pressed && styles.appui,
        desactive && styles.desactive,
        style,
      ]}
    >
      {icone && !iconeFin ? <Icone nom={icone} taille={22} couleur={v.texte} /> : null}
      <Text style={[styles.boutonTexte, { color: v.texte }]}>{titre.toLocaleUpperCase('fr-FR')}</Text>
      {icone && iconeFin ? <Icone nom={icone} taille={22} couleur={v.texte} /> : null}
    </Pressable>
  );
}

/** Bloc blanc arrondi. */
export function Bloc({ children, style, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  return (
    <View style={[styles.bloc, style]} accessibilityLabel={accessibilityLabel}>
      {children}
    </View>
  );
}

/** Titre de section en petites capitales espacées (« VOTRE FIDÉLITÉ »). */
export function TitreSection({ children }: { children: string }) {
  return (
    <Text style={styles.titreSection} accessibilityRole="header">
      {children.toLocaleUpperCase('fr-FR')}
    </Text>
  );
}

/** Ligne de liste : icône dans un carré gris, titre, sous-titre, chevron. */
export function LigneListe({
  titre,
  sousTitre,
  icone,
  onPress,
  separateur = true,
  iconeCarree = true,
  couleurTitre = couleurs.texte,
}: {
  titre: string;
  sousTitre?: string;
  icone: string;
  onPress: () => void;
  separateur?: boolean;
  iconeCarree?: boolean;
  couleurTitre?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={sousTitre ? `${titre}, ${sousTitre}` : titre}
      style={({ pressed }) => [styles.ligne, pressed && styles.ligneAppui]}
    >
      <View style={iconeCarree ? styles.carreIcone : styles.iconeSimple}>
        <Icone nom={icone} taille={24} />
      </View>
      <View style={[styles.ligneTextes, separateur && styles.ligneSeparee]}>
        <View style={styles.flex}>
          <Text style={[styles.ligneTitre, { color: couleurTitre }]}>{titre}</Text>
          {sousTitre ? <Text style={styles.ligneSousTitre}>{sousTitre}</Text> : null}
        </View>
        <Icone nom="chevron-forward" taille={20} couleur="#8A8D94" />
      </View>
    </Pressable>
  );
}

/** Pastille « Donnée de démonstration » posée à côté d'une valeur inventée. */
export function EtiquetteDemo({ texte: libelle = 'Donnée de démonstration' }: { texte?: string }) {
  return (
    <View style={styles.demo} accessibilityLabel={libelle}>
      <Text style={styles.demoTexte}>{libelle}</Text>
    </View>
  );
}

/** Bandeau d'information (hors ligne, démonstration, avertissement). */
export function Bandeau({ icone, children, ton = 'info' }: { icone: string; children: ReactNode; ton?: 'info' | 'demo' | 'alerte' }) {
  const t = ton === 'demo' ? styles.bandeauDemo : ton === 'alerte' ? styles.bandeauAlerte : styles.bandeauInfo;
  const c = ton === 'demo' ? couleurs.demoTexte : ton === 'alerte' ? couleurs.erreur : couleurs.marine;
  return (
    <View style={[styles.bandeau, t]} accessibilityRole="text">
      <Icone nom={icone} taille={22} couleur={c} />
      <Text style={[styles.bandeauTexte, { color: c }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bouton: {
    minHeight: CIBLE_MIN + 12,
    borderRadius: rayons.m,
    borderWidth: 2,
    paddingHorizontal: espace.l,
    paddingVertical: espace.m,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: espace.s,
  },
  boutonTexte: { ...texte.bouton, textAlign: 'center', flexShrink: 1 },
  appui: { opacity: 0.75 },
  desactive: { opacity: 0.45 },
  bloc: { backgroundColor: couleurs.blanc, borderRadius: rayons.l, padding: espace.l, ...ombre, shadowOpacity: 0.06 },
  titreSection: { ...texte.libelle, marginTop: espace.s, marginLeft: espace.s },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: CIBLE_MIN + 28, paddingLeft: espace.l },
  ligneAppui: { backgroundColor: couleurs.grisBleuClair },
  carreIcone: {
    width: 52,
    height: 52,
    borderRadius: rayons.m,
    backgroundColor: couleurs.grisBleuClair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconeSimple: { width: 32, alignItems: 'center' },
  ligneTextes: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: espace.l,
    paddingVertical: espace.l,
    paddingRight: espace.l,
    gap: espace.s,
  },
  ligneSeparee: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: couleurs.bordure },
  ligneTitre: { fontFamily: police, fontSize: 18, fontWeight: '500' },
  ligneSousTitre: { fontFamily: police, fontSize: 15, fontWeight: '600', color: couleurs.marine, marginTop: 2 },
  demo: {
    alignSelf: 'flex-start',
    backgroundColor: couleurs.demoFond,
    borderRadius: rayons.pilule,
    paddingHorizontal: espace.s,
    paddingVertical: 2,
    marginTop: 2,
  },
  demoTexte: { fontFamily: police, fontSize: 12, fontWeight: '600', color: couleurs.demoTexte },
  bandeau: { flexDirection: 'row', gap: espace.m, alignItems: 'flex-start', borderRadius: rayons.m, padding: espace.m },
  bandeauInfo: { backgroundColor: couleurs.grisBleuClair, borderWidth: 1, borderColor: couleurs.grisBleu },
  bandeauDemo: { backgroundColor: couleurs.demoFond },
  bandeauAlerte: { backgroundColor: '#FDECEC' },
  bandeauTexte: { flex: 1, fontFamily: police, fontSize: 15, lineHeight: 21 },
});
