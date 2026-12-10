import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HAUTEUR_BARRE_ONGLETS, couleurs, espace } from '../theme';
import { EnTete } from './EnTete';

type Props = {
  titre: string;
  children: ReactNode;
  retour?: boolean | { libelle: string };
  menu?: boolean;
  /** L'écran est sous la barre d'onglets flottante : on laisse la place en bas. */
  sousOnglets?: boolean;
  /** Fond blanc (menu) au lieu du gris clair. */
  fondBlanc?: boolean;
  /** Pas de marge autour du contenu (bandeaux pleine largeur). */
  sansMarge?: boolean;
  defilement?: boolean;
  refreshControl?: ScrollViewProps['refreshControl'];
};

/** Gabarit d'écran : en-tête de l'app, contenu qui défile, place réservée sous la barre d'onglets. */
export function Ecran({ titre, children, retour, menu, sousOnglets = true, fondBlanc, sansMarge, defilement = true, refreshControl }: Props) {
  const insets = useSafeAreaInsets();
  const bas = (sousOnglets ? HAUTEUR_BARRE_ONGLETS + espace.xl : 0) + insets.bottom + espace.l;
  const fond = { backgroundColor: fondBlanc ? couleurs.blanc : couleurs.fond };
  const marge = sansMarge ? null : styles.marge;

  return (
    <View style={[styles.racine, fond]}>
      <EnTete titre={titre} retour={retour} menu={menu} />
      {defilement ? (
        <ScrollView
          style={fond}
          contentContainerStyle={[marge, { paddingBottom: bas }]}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.racine, marge, { paddingBottom: bas }]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1 },
  marge: { padding: espace.l, gap: espace.l },
});
