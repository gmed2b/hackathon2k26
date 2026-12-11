import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HAUTEUR_BARRE_ONGLETS, basBarreOnglets, couleurs, espace } from '../theme';

type Props = {
  children: ReactNode;
  /** L'écran est sous la barre d'onglets flottante : la barre d'action se pose juste au-dessus. */
  sousOnglets?: boolean;
  /** Hauteur occupée en bas de l'écran (voile compris), pour que le contenu défile jusqu'au bout. */
  onHauteur?: (hauteur: number) => void;
};

/**
 * Barre d'action, dans la zone du pouce : l'action principale de l'écran, ancrée juste au-dessus de la
 * barre d'onglets. Le contenu défile dessous, derrière un voile couleur du fond.
 * Pourquoi en bas : tenu d'une main, le pouce atteint sans effort le tiers bas de l'écran ; le haut,
 * surtout le coin opposé à la main, oblige à changer de prise (valise, enfant ou rampe dans l'autre main).
 */
export function BarreAction({ children, sousOnglets = true, onHauteur }: Props) {
  const insets = useSafeAreaInsets();
  const bas = sousOnglets ? basBarreOnglets(insets.bottom) + HAUTEUR_BARRE_ONGLETS + espace.m : insets.bottom + espace.m;
  return (
    <View style={[styles.voile, { paddingBottom: bas }]} onLayout={(e) => onHauteur?.(Math.ceil(e.nativeEvent.layout.height))}>
      <View style={styles.rangee}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  voile: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: espace.m,
    paddingHorizontal: espace.l,
    backgroundColor: couleurs.voile,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: couleurs.bordure,
  },
  rangee: { flexDirection: 'row', alignItems: 'stretch', gap: espace.m },
});
