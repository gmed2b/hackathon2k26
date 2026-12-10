import { Alert, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { Bandeau, Bloc, LigneListe, TitreSection } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { couleurs, espace, police, rayons } from '../../theme';

/**
 * Compte affiché, repris de la capture de l'app officielle avec l'accord de son titulaire (le capitaine de l'équipe).
 * Rien n'est relié à un vrai compte : toutes les rubriques sont inactives pour l'instant.
 */
const COMPTE = { nom: 'MEHDI GHOULAM', numero: '2865753', niveau: 'Yellow', nautics: 4 };

const nonDisponible = (titre: string) => () => Alert.alert(titre, 'Cette rubrique n’est pas encore disponible dans l’app.');

/** Mon compte : version simplifiée de l'écran officiel, sans le badge ni la photo de la compagnie. */
export default function Compte() {
  return (
    <Ecran titre="Mon compte" sansMarge>
      <View style={styles.bandeau}>
        <View style={styles.identite} accessible accessibilityLabel={`${COMPTE.nom}, compte numéro ${COMPTE.numero}, niveau ${COMPTE.niveau}`}>
          <View style={styles.flex}>
            <Text style={styles.nom}>{COMPTE.nom}</Text>
            <Text style={styles.numero}>
              Compte N° <Text style={styles.numeroFort}>{COMPTE.numero}</Text>
            </Text>
          </View>
          {/* Pastille générique : pas le badge Corsica Club */}
          <View style={styles.niveau}>
            <Icone nom="ribbon" taille={26} couleur={couleurs.marine} />
            <Text style={styles.niveauTexte}>{COMPTE.niveau}</Text>
          </View>
        </View>
      </View>

      <View style={styles.contenu}>
        <TitreSection>Votre fidélité</TitreSection>
        <Bloc style={styles.liste}>
          <LigneListe
            icone="trophy"
            titre="Mes Corsica Nautics"
            sousTitre={`${COMPTE.nautics} Corsica Nautics · Niveau ${COMPTE.niveau}`}
            onPress={nonDisponible('Mes Corsica Nautics')}
            separateur={false}
          />
          <LigneListe icone="gift-outline" titre="Mes avantages" onPress={nonDisponible('Mes avantages')} separateur={false} />
        </Bloc>

        <TitreSection>Mes informations</TitreSection>
        <Bloc style={styles.liste}>
          <LigneListe icone="information-circle-outline" titre="Modifier mes informations" onPress={nonDisponible('Modifier mes informations')} />
          <LigneListe icone="lock-closed-outline" titre="Modifier mon mot de passe" onPress={nonDisponible('Modifier mon mot de passe')} />
          <LigneListe icone="map-outline" titre="Mes traversées passées" onPress={nonDisponible('Mes traversées passées')} />
          <LigneListe icone="log-out-outline" titre="Déconnexion" onPress={nonDisponible('Déconnexion')} separateur={false} />
        </Bloc>

        <Bandeau icone="information-circle-outline">
          Démonstration : ce compte n’est relié à aucun service en ligne.
        </Bandeau>
      </View>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bandeau: { backgroundColor: couleurs.marine, paddingHorizontal: espace.l, paddingVertical: espace.xxl, marginTop: espace.l },
  identite: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: rayons.l,
    padding: espace.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.m,
  },
  nom: { fontFamily: police, fontSize: 24, fontWeight: '800', color: couleurs.marine },
  numero: { fontFamily: police, fontSize: 18, color: couleurs.texteSecondaire, marginTop: espace.xs },
  numeroFort: { fontWeight: '800', color: couleurs.marine },
  niveau: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: couleurs.jaune,
    borderWidth: 3,
    borderColor: couleurs.marine,
    alignItems: 'center',
    justifyContent: 'center',
  },
  niveauTexte: { fontFamily: police, fontSize: 13, fontWeight: '800', color: couleurs.marine },
  contenu: { padding: espace.l, gap: espace.m },
  liste: { padding: 0, paddingVertical: espace.s, overflow: 'hidden' },
});
