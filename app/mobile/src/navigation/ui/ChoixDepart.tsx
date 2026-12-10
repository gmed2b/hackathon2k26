import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Bloc, LigneListe } from '../../composants/elements';
import { espace, texte } from '../../theme';
import type { Cible } from '../destinations';

type Props = {
  /** « Votre voiture » proposé seulement si on sait où elle est. */
  voiture: boolean;
  cabine: boolean;
  lieux: (Cible & { cle: string })[];
  onChoisir: (cle: string) => void;
  onScanner: () => void;
};

/** « D'où partez-vous ? » : ma voiture, ma cabine, un lieu, ou le QR code d'un panneau. */
export function ChoixDepart({ voiture, cabine, lieux, onChoisir, onScanner }: Props) {
  const [liste, setListe] = useState(false);
  return (
    <View style={styles.racine}>
      <Text style={styles.titre} accessibilityRole="header">
        D’où partez-vous ?
      </Text>
      <Bloc style={styles.bloc}>
        {voiture ? <LigneListe titre="Ma voiture" sousTitre="Là où vous l’avez garée" icone="car-outline" onPress={() => onChoisir('voiture')} /> : null}
        {cabine ? <LigneListe titre="Ma cabine" icone="bed-outline" onPress={() => onChoisir('cabine')} /> : null}
        <LigneListe titre="Un lieu du navire" sousTitre={liste ? 'Choisissez ci-dessous' : undefined} icone="location-outline" onPress={() => setListe((v) => !v)} />
        <LigneListe titre="Scanner un QR code" sousTitre="Panneau « Vous êtes ici »" icone="qr-code-outline" onPress={onScanner} separateur={false} />
      </Bloc>
      {liste ? (
        <Bloc style={styles.bloc}>
          {lieux.map((l, i) => (
            <LigneListe
              key={l.noeud}
              titre={l.nom}
              sousTitre={l.precision ?? undefined}
              icone="navigate-circle-outline"
              iconeCarree={false}
              separateur={i < lieux.length - 1}
              onPress={() => onChoisir(l.cle)}
            />
          ))}
        </Bloc>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { gap: espace.m },
  titre: { ...texte.titre },
  bloc: { padding: 0, overflow: 'hidden' },
});
