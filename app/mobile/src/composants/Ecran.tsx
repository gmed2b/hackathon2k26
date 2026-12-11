import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HAUTEUR_ACTION, HAUTEUR_BARRE_ONGLETS, basBarreOnglets, couleurs, espace } from '../theme';
import { BarreAction } from './BarreAction';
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
  /** Action principale de l'écran, ancrée en bas dans la zone du pouce (voir BarreAction). */
  action?: ReactNode;
  /** Un contenu plus court que l'écran descend vers le bas, près du pouce (un élément `flex: 1` sert de ressort). */
  versLeBas?: boolean;
};

/** Gabarit d'écran : en-tête de l'app, contenu qui défile, action principale en bas, place réservée sous la barre d'onglets. */
export function Ecran({ titre, children, retour, menu, sousOnglets = true, fondBlanc, sansMarge, defilement = true, refreshControl, action, versLeBas }: Props) {
  const insets = useSafeAreaInsets();
  const [hauteurAction, setHauteurAction] = useState<number | null>(null);
  // Avant la première mesure de la barre d'action, une estimation suffit (elle est remplacée au rendu suivant).
  const estimationAction = (sousOnglets ? basBarreOnglets(insets.bottom) + HAUTEUR_BARRE_ONGLETS : insets.bottom) + 2 * espace.m + HAUTEUR_ACTION;
  const bas = action
    ? (hauteurAction ?? estimationAction) + espace.l
    : (sousOnglets ? HAUTEUR_BARRE_ONGLETS + espace.xl : 0) + insets.bottom + espace.l;
  const fond = { backgroundColor: fondBlanc ? couleurs.blanc : couleurs.fond };
  const marge = sansMarge ? null : styles.marge;

  return (
    <View style={[styles.racine, fond]}>
      <EnTete titre={titre} retour={retour} menu={menu} />
      {defilement ? (
        <ScrollView
          style={fond}
          contentContainerStyle={[marge, versLeBas && styles.versLeBas, { paddingBottom: bas }]}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.racine, marge, { paddingBottom: bas }]}>{children}</View>
      )}
      {action ? (
        <BarreAction sousOnglets={sousOnglets} onHauteur={setHauteurAction}>
          {action}
        </BarreAction>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1 },
  marge: { padding: espace.l, gap: espace.l },
  versLeBas: { flexGrow: 1 },
});
