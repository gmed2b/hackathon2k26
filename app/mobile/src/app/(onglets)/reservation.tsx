import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { Bandeau, Bouton } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { CIBLE_MIN, couleurs, espace, police } from '../../theme';

const SITE = 'https://www.corsica-ferries.fr';

/**
 * Réservation : le formulaire de recherche, simplifié et NON fonctionnel.
 * L'app ne réserve rien : elle renvoie vers le site de la compagnie.
 * « Rechercher » est ancré en bas, sous le pouce, comme sur les moteurs de réservation mobiles.
 */
export default function Reservation() {
  const [sens, setSens] = useState<'aller' | 'retour'>('aller');
  const [message, setMessage] = useState(false);
  const traversee = sens === 'aller' ? 'Continent → Corse' : 'Corse → Continent';

  return (
    <Ecran
      titre="Réservation"
      sansMarge
      action={
        <Bouton
          titre="Rechercher"
          icone="search"
          onPress={() => setMessage(true)}
          indication="La réservation se fait sur le site de la compagnie"
          style={styles.flex}
        />
      }
    >
      <View style={styles.formulaire}>
        <Text style={styles.libelle}>Traversée</Text>
        <View style={styles.ligne}>
          <ChampFactice valeur={traversee} fort libelle="Traversée" />
          <Pressable
            onPress={() => setSens((s) => (s === 'aller' ? 'retour' : 'aller'))}
            accessibilityRole="button"
            accessibilityLabel="Inverser le sens de la traversée"
            style={({ pressed }) => [styles.inverser, pressed && styles.appui]}
          >
            <Icone nom="swap-horizontal" taille={26} />
          </Pressable>
        </View>

        <View style={styles.ligne}>
          <View style={styles.flex}>
            <Text style={styles.libelle}>Aller</Text>
            <ChampFactice valeur="Aller" icone="calendar-outline" libelle="Date aller" />
          </View>
          <View style={styles.flex}>
            <Text style={styles.libelle}>Retour</Text>
            <ChampFactice valeur="Retour" icone="calendar-outline" libelle="Date retour" />
          </View>
        </View>

        <Text style={styles.libelle}>Prestations</Text>
        <View style={styles.prestations} accessible accessibilityLabel="Prestations : 1 passager, 1 véhicule, 0 cabine">
          <Prestation icone="person-outline" nombre={1} />
          <Prestation icone="car-outline" nombre={1} />
          <Prestation icone="bed-outline" nombre={0} />
        </View>
      </View>

      <View style={styles.bas}>
        {message ? (
          <Bandeau icone="information-circle-outline">
            Pour réserver une traversée, rendez-vous sur le site de Corsica Ferries.
          </Bandeau>
        ) : (
          <Bandeau icone="information-circle-outline">
            Formulaire de démonstration : la réservation se fait sur le site de Corsica Ferries.
          </Bandeau>
        )}
        <Bouton titre="Ouvrir le site de la compagnie" variante="contour" icone="globe-outline" onPress={() => Linking.openURL(SITE)} />
      </View>
    </Ecran>
  );
}

function ChampFactice({ valeur, icone, fort, libelle }: { valeur: string; icone?: string; fort?: boolean; libelle: string }) {
  return (
    <View style={[styles.champ, styles.flex]} accessible accessibilityLabel={`${libelle} : ${valeur}, non modifiable ici`}>
      {icone ? <Icone nom={icone} taille={24} /> : null}
      <Text style={[styles.champTexte, fort && styles.champFort]} numberOfLines={1}>
        {valeur}
      </Text>
      <Icone nom="chevron-down" taille={24} />
    </View>
  );
}

function Prestation({ icone, nombre }: { icone: string; nombre: number }) {
  return (
    <View style={styles.prestation}>
      <Icone nom={icone} taille={28} couleur={couleurs.blanc} />
      <View style={styles.pastille}>
        <Text style={styles.pastilleTexte}>{nombre}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formulaire: { backgroundColor: couleurs.marine, padding: espace.l, paddingVertical: espace.xl, gap: espace.m },
  libelle: { color: couleurs.texteSurMarine, fontFamily: police, fontSize: 18, marginBottom: espace.xs },
  ligne: { flexDirection: 'row', gap: espace.m, alignItems: 'center' },
  champ: {
    backgroundColor: couleurs.blanc,
    borderRadius: 4,
    minHeight: CIBLE_MIN + 12,
    paddingHorizontal: espace.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
  },
  champTexte: { flex: 1, fontFamily: police, fontSize: 17, color: couleurs.marine },
  champFort: { fontWeight: '700', fontFamily: police, fontSize: 19 },
  inverser: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: couleurs.blanc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appui: { opacity: 0.7 },
  prestations: { flexDirection: 'row', gap: espace.xxl },
  prestation: { flexDirection: 'row', alignItems: 'flex-end' },
  pastille: {
    marginLeft: -6,
    backgroundColor: couleurs.blanc,
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastilleTexte: { color: couleurs.marine, fontWeight: '700', fontFamily: police, fontSize: 14 },
  bas: { padding: espace.l, gap: espace.m },
});
