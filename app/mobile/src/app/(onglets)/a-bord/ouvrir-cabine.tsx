import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { couleurs, espace, ombre, police, texte } from '../../../theme';

/**
 * Ouvrir ma cabine : DÉMONSTRATION. L'app officielle ouvre la porte en Bluetooth ;
 * ici, aucune serrure n'est contactée, on montre seulement le geste.
 * Le cadenas est posé bas, dans la zone du pouce : on l'ouvre d'une main, devant la porte, bagage dans l'autre.
 */
export default function OuvrirCabine() {
  const { cabine } = useDonnees();
  const [ouverte, setOuverte] = useState(false);

  useEffect(() => {
    if (!ouverte) return;
    const t = setTimeout(() => setOuverte(false), 4000);
    return () => clearTimeout(t);
  }, [ouverte]);

  const ouvrir = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setOuverte(true);
  };

  return (
    <Ecran titre="Ouvrir ma cabine" retour={{ libelle: 'À bord' }} versLeBas>
      <Bandeau icone="alert-circle-outline" ton="demo">
        Démonstration : l’app ne contacte aucune serrure.
      </Bandeau>
      <View style={styles.ressort} />
      <View style={styles.centre}>
        <Text style={styles.cabine}>{cabine ? `Cabine ${cabine.numero}` : 'Aucune cabine'}</Text>
        {cabine ? <Text style={texte.petit}>{cabine.nomPont.charAt(0).toUpperCase() + cabine.nomPont.slice(1)}</Text> : null}
        <Pressable
          onPress={ouvrir}
          disabled={!cabine}
          accessibilityRole="button"
          accessibilityLabel={ouverte ? 'Porte ouverte (démonstration)' : 'Ouvrir la porte (démonstration)'}
          style={({ pressed }) => [styles.bouton, ouverte && styles.boutonOuvert, pressed && styles.appui]}
        >
          <Icone nom={ouverte ? 'lock-open-outline' : 'lock-closed-outline'} taille={64} couleur={ouverte ? couleurs.blanc : couleurs.marine} />
        </Pressable>
        <Text style={styles.etat} accessibilityLiveRegion="polite">
          {ouverte ? 'Porte ouverte (simulation)' : 'Approchez-vous de la porte, puis touchez le cadenas'}
        </Text>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  ressort: { flex: 1 },
  centre: { alignItems: 'center', gap: espace.m, paddingTop: espace.l },
  cabine: { ...texte.titre, fontFamily: police, fontSize: 30 },
  bouton: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: couleurs.jaune,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: espace.m,
    ...ombre,
  },
  boutonOuvert: { backgroundColor: couleurs.succes },
  appui: { opacity: 0.8 },
  etat: { ...texte.corpsFort, textAlign: 'center' },
});
