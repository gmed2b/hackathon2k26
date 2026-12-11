import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router, useSegments } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useDonnees } from '../donnees';
import { CIBLE_MIN, HAUTEUR_BARRE_ONGLETS, basBarreOnglets, couleurs, espace, ombre, police, rayons } from '../theme';
import { Icone } from './Icone';

/** Onglets dans l'ordre de l'app officielle. `nom` = nom de la route dans src/app/(onglets). */
const ONGLETS: { nom: string; titre: string; icone: string; iconeActive: string; href: string }[] = [
  { nom: 'index', titre: 'Ma traversée', icone: 'ticket-outline', iconeActive: 'ticket', href: '/' },
  { nom: 'reservation', titre: 'Réservation', icone: 'search-outline', iconeActive: 'search', href: '/reservation' },
  { nom: 'compte', titre: 'Mon compte', icone: 'person-outline', iconeActive: 'person', href: '/compte' },
  { nom: 'a-bord', titre: 'À bord', icone: 'boat-outline', iconeActive: 'boat', href: '/a-bord' },
  { nom: 'notifications', titre: 'Notifications', icone: 'notifications-outline', iconeActive: 'notifications', href: '/notifications' },
];

/** Écrans plein écran, sans barre d'onglets : le guidage sur le plan et en réalité augmentée (comme un GPS). */
const SANS_BARRE = new Set(['naviguer', 'guidage-ar']);

/** Barre d'onglets flottante en pilule, comme celle de l'app officielle. */
export function BarreOnglets({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { notifications } = useDonnees();
  const segments = useSegments();
  const nonLues = notifications.filter((n) => !n.lue).length;
  if (SANS_BARRE.has(segments[segments.length - 1] ?? '')) return null;

  return (
    <View
      style={[styles.position, { bottom: basBarreOnglets(insets.bottom) }]}
      pointerEvents="box-none"
    >
      <View style={styles.pilule} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const onglet = ONGLETS.find((o) => o.nom === route.name);
          if (!onglet) return null;
          const actif = index === state.index;
          const badge = onglet.nom === 'notifications' && nonLues > 0 ? nonLues : 0;
          const surAppui = () => {
            const evenement = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (evenement.defaultPrevented) return;
            if (actif) {
              // Onglet déjà ouvert : on revient à sa page d'accueil (par exemple depuis « Retrouver ma voiture »).
              router.navigate(onglet.href as never);
            } else {
              navigateToTab(route.key);
            }
          };
          return (
            <Pressable
              key={route.key}
              onPress={surAppui}
              accessibilityRole="tab"
              accessibilityState={{ selected: actif }}
              accessibilityLabel={badge ? `${onglet.titre}, ${badge} non lue${badge > 1 ? 's' : ''}` : onglet.titre}
              style={({ pressed }) => [styles.onglet, actif && styles.ongletActif, pressed && styles.appui]}
            >
              <View>
                <Icone nom={actif ? onglet.iconeActive : onglet.icone} taille={26} couleur={actif ? couleurs.marine : couleurs.texte} />
                {badge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeTexte} maxFontSizeMultiplier={1.2}>
                      {badge > 9 ? '9+' : badge}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text
                style={[styles.libelle, actif && styles.libelleActif]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.25}
              >
                {onglet.titre}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: espace.m, right: espace.m },
  pilule: {
    flexDirection: 'row',
    backgroundColor: '#FAFAFC',
    borderRadius: rayons.pilule,
    borderWidth: 1,
    borderColor: '#E4E5EA',
    minHeight: HAUTEUR_BARRE_ONGLETS,
    padding: 5,
    ...ombre,
  },
  onglet: {
    flex: 1,
    minHeight: CIBLE_MIN + 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: rayons.pilule,
    paddingHorizontal: 2,
    gap: 2,
  },
  ongletActif: { backgroundColor: couleurs.pastilleActive },
  appui: { opacity: 0.6 },
  libelle: { fontFamily: police, fontSize: 11.5, fontWeight: '500', color: couleurs.texte },
  libelleActif: { color: couleurs.marine, fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: couleurs.erreur,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTexte: { color: couleurs.blanc, fontFamily: police, fontSize: 11, fontWeight: '700' },
});
