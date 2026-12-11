import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { Bouton, EtiquetteDemo } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { useDonnees, type Notification } from '../../donnees';
import { programmerRappelDebarquement } from '../../notifications';
import * as F from '../../outils/format';
import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../../theme';

type Filtre = 'toutes' | 'lues' | 'non-lues';
const FILTRES: { id: Filtre; titre: string }[] = [
  { id: 'toutes', titre: 'Toutes' },
  { id: 'lues', titre: 'Lues' },
  { id: 'non-lues', titre: 'Non lues' },
];

export default function Notifications() {
  const { notifications, marquerLue, ajouterNotification } = useDonnees();
  const [filtre, setFiltre] = useState<Filtre>('toutes');
  const liste = notifications.filter((n) => (filtre === 'lues' ? n.lue : filtre === 'non-lues' ? !n.lue : true));

  const ouvrir = async (n: Notification) => {
    await marquerLue(n.id);
    if (n.lien) router.navigate(n.lien as never);
  };

  const programmer = async () => {
    const { notification, affichee } = await programmerRappelDebarquement(5);
    await ajouterNotification(notification);
    Alert.alert(
      affichee ? 'Notification programmée' : 'Notifications désactivées',
      affichee
        ? 'Elle arrivera dans 5 secondes. Vous pouvez quitter l’app pour la voir sur l’écran verrouillé.'
        : 'Le rappel est ajouté à la liste, mais le téléphone ne l’affichera pas : autorisez les notifications dans les Réglages.',
    );
  };

  return (
    <Ecran
      titre="Notifications"
      action={
        <Bouton
          titre="Recevoir le rappel"
          variante="marine"
          icone="notifications-outline"
          indication="Démonstration : programme le rappel de débarquement dans 5 secondes"
          onPress={programmer}
          style={styles.flex}
        />
      }
    >
      <View style={styles.segments} accessibilityRole="tablist">
        {FILTRES.map((f) => {
          const actif = f.id === filtre;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFiltre(f.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: actif }}
              style={[styles.segment, actif && styles.segmentActif]}
            >
              <Text style={[styles.segmentTexte, actif && styles.segmentTexteActif]} numberOfLines={1}>
                {f.titre}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {liste.length === 0 ? (
        <Text style={styles.vide}>
          {filtre === 'toutes' ? 'Vous n’avez pas encore de notifications' : filtre === 'lues' ? 'Aucune notification lue' : 'Aucune notification non lue'}
        </Text>
      ) : (
        <View style={styles.liste}>
          {liste.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => ouvrir(n)}
              accessibilityRole="button"
              accessibilityLabel={`${n.lue ? '' : 'Non lue. '}${n.titre}. ${n.corps}`}
              accessibilityHint={n.lien ? 'Ouvre l’écran concerné' : undefined}
              style={({ pressed }) => [styles.notif, pressed && styles.appui]}
            >
              <View style={[styles.point, n.lue && styles.pointLu]} />
              <View style={styles.flex}>
                <Text style={[styles.titre, !n.lue && styles.titreNonLu]}>{n.titre}</Text>
                <Text style={styles.corps}>{n.corps}</Text>
                <Text style={styles.date}>{F.horodatage(n.recueLe)}</Text>
                {n.demo ? <EtiquetteDemo texte="Notification de démonstration" /> : null}
              </View>
              {n.lien ? <Icone nom="chevron-forward" taille={20} couleur="#8A8D94" /> : null}
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.demo}>
        <Text style={styles.demoTitre}>Démonstration</Text>
        <Text style={styles.demoTexte}>
          À bord, l’app vous préviendra avant l’arrivée pour retourner à votre voiture. « Recevoir le rappel », en bas,
          le déclenche maintenant pour le voir.
        </Text>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  segments: { flexDirection: 'row', backgroundColor: '#E2E2E5', borderRadius: rayons.pilule, padding: 4 },
  segment: { flex: 1, minHeight: CIBLE_MIN, borderRadius: rayons.pilule, alignItems: 'center', justifyContent: 'center' },
  segmentActif: { backgroundColor: couleurs.blanc, ...ombre, shadowOpacity: 0.08 },
  segmentTexte: { fontFamily: police, fontSize: 17, color: couleurs.texte },
  segmentTexteActif: { fontWeight: '600' },
  vide: { ...texte.sousTitre, textAlign: 'center', marginVertical: 80 },
  liste: { gap: espace.s },
  notif: {
    flexDirection: 'row',
    gap: espace.m,
    alignItems: 'center',
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    padding: espace.l,
    minHeight: CIBLE_MIN,
  },
  appui: { opacity: 0.7 },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.marine, alignSelf: 'flex-start', marginTop: 7 },
  pointLu: { backgroundColor: 'transparent' },
  titre: { fontFamily: police, fontSize: 17, color: couleurs.texte },
  titreNonLu: { fontWeight: '700', color: couleurs.marine },
  corps: { ...texte.corps, fontFamily: police, fontSize: 15, marginTop: 2 },
  date: { ...texte.petit, fontFamily: police, fontSize: 13, marginTop: espace.xs },
  demo: { gap: espace.s, marginTop: espace.l, borderTopWidth: 1, borderTopColor: couleurs.bordure, paddingTop: espace.l },
  demoTitre: { ...texte.libelle },
  demoTexte: { ...texte.petit },
});
