import { Alert, Image, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { CodeQr } from '../../composants/CodeQr';
import { Ecran } from '../../composants/Ecran';
import { Bandeau, Bloc, Bouton, EtiquetteDemo } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { apiConfiguree, useDonnees } from '../../donnees';
import * as F from '../../outils/format';
import { couleurs, espace, police, rayons, texte } from '../../theme';

/** Ma traversée : la prochaine traversée et sa carte d'embarquement, lues dans la base locale (sans réseau). */
export default function MaTraversee() {
  const d = useDonnees();
  const { reservation, cabine, carte, navire } = d;

  return (
    <Ecran
      titre="Ma traversée"
      refreshControl={<RefreshControl refreshing={d.synchroEnCours} onRefresh={d.actualiser} tintColor={couleurs.marine} />}
    >
      <Text style={styles.prochainement} accessibilityRole="header">
        Prochainement
      </Text>

      {!reservation ? (
        <Text style={styles.vide}>Vous n’avez pas (encore) de réservation en cours ou à venir…</Text>
      ) : (
        <>
          <Bloc style={styles.carte} accessibilityLabel="Carte d’embarquement">
            <View style={styles.enteteCarte}>
              <Image
                source={require('../../../assets/marque/logotype.png')}
                style={styles.logotype}
                resizeMode="contain"
                accessibilityRole="image"
                accessibilityLabel="Corsica Ferries"
              />
              <Text style={styles.libelleCarte}>CARTE D’EMBARQUEMENT</Text>
            </View>
            <View style={styles.trajet}>
              <View style={styles.flex}>
                <Text style={styles.port}>{reservation.traversee.depart}</Text>
                <Text style={styles.heure}>{F.heure(reservation.traversee.dateDepart)}</Text>
                <Text style={styles.date}>{F.dateCourte(reservation.traversee.dateDepart)}</Text>
              </View>
              <View style={styles.fleche} accessible={false}>
                <Icone nom="boat" taille={26} couleur={couleurs.marine} />
                <View style={styles.trait} />
              </View>
              <View style={[styles.flex, styles.droite]}>
                <Text style={styles.port}>{reservation.traversee.arrivee}</Text>
                <Text style={styles.heure}>{F.heure(reservation.traversee.dateArrivee)}</Text>
                <Text style={styles.date}>{F.dateCourte(reservation.traversee.dateArrivee)}</Text>
              </View>
            </View>
            <Text style={styles.dateLongue}>
              Départ le {F.dateLongue(reservation.traversee.dateDepart)} à {F.heure(reservation.traversee.dateDepart)}
            </Text>

            <View style={styles.separateur} />

            <Champ icone="boat-outline" titre="Navire" valeur={navire?.nom ?? reservation.navireCode}>
              {navire?.demo ? (
                <EtiquetteDemo texte="Démonstration : le bâtiment de la fac joue le navire" />
              ) : reservation.traversee.champsFictifs.includes('navire') ? (
                <EtiquetteDemo texte="Navire affecté : donnée de démonstration" />
              ) : null}
            </Champ>
            <Champ icone="people-outline" titre="Passagers" valeur={F.passagers(reservation.passagers)} />
            <Champ
              icone="car-outline"
              titre="Véhicule"
              valeur={carte?.immatriculation ? `${F.vehicule(reservation.vehicule)} · ${carte.immatriculation}` : F.vehicule(reservation.vehicule)}
            >
              {carte?.champsFictifs.includes('immatriculation') && carte.immatriculation ? (
                <EtiquetteDemo texte="Immatriculation : donnée de démonstration" />
              ) : null}
            </Champ>
            {cabine ? (
              <Champ icone="bed-outline" titre="Cabine" valeur={`${cabine.numero} · ${cabine.nomPont}`}>
                <Text style={styles.detail}>
                  {F.typeCabine(cabine.type)}, {cabine.capacite} places
                </Text>
              </Champ>
            ) : (
              <Champ icone="bed-outline" titre="Cabine" valeur="Pas encore choisie" />
            )}

            {carte ? (
              <>
                <View style={styles.separateur} />
                <Text style={styles.titreCode}>À présenter à l’embarquement</Text>
                <View style={styles.qr}>
                  <CodeQr valeur={carte.code} taille={210} libelle="QR code d’embarquement de démonstration" />
                </View>
                <Text style={styles.code} selectable>
                  {carte.code}
                </Text>
                <View style={styles.limite}>
                  <Icone nom="time-outline" taille={22} />
                  <Text style={styles.limiteTexte}>
                    Enregistrement jusqu’à {F.heure(carte.heureLimite)}, le {F.dateLongue(carte.heureLimite)}
                  </Text>
                </View>
                <Bandeau icone="alert-circle-outline" ton="demo">
                  Code, immatriculation et heure limite sont des données de démonstration : ce QR code n’ouvre aucun
                  embarquement.
                </Bandeau>
              </>
            ) : null}
          </Bloc>

          <EtatHorsLigne />
        </>
      )}

      <Bouton
        titre="Mes traversées passées"
        onPress={() => Alert.alert('Mes traversées passées', 'Cette rubrique n’est pas encore disponible dans l’app.')}
      />
    </Ecran>
  );
}

function Champ({ icone, titre, valeur, children }: { icone: string; titre: string; valeur: string; children?: React.ReactNode }) {
  return (
    <View style={styles.champ} accessible accessibilityLabel={`${titre} : ${valeur}`}>
      <Icone nom={icone} taille={24} />
      <View style={styles.flex}>
        <Text style={styles.champTitre}>{titre}</Text>
        <Text style={styles.champValeur}>{valeur}</Text>
        {children}
      </View>
    </View>
  );
}

/** D'où viennent les données et quand elles ont été vérifiées. */
function EtatHorsLigne() {
  const { synchro, dernierResultat, synchroEnCours, actualiser } = useDonnees();
  if (!synchro) return null;
  const origine =
    synchro.origine === 'embarque'
      ? 'Données de démonstration intégrées à l’app.'
      : `Données reçues du serveur (préparées le ${F.horodatage(synchro.genereLe)}).`;
  const verification = synchro.derniereVerification ? ` Vérifiées le ${F.horodatage(synchro.derniereVerification)}.` : '';
  const plan = synchro.navire
    ? ` Plan du navire : version ${synchro.navire.version ?? '?'}, ${synchro.navire.origine === 'embarque' ? 'intégrée à l’app' : 'reçue du serveur'}.`
    : ' Plan du navire pas encore téléchargé.';
  let resultat = '';
  if (dernierResultat?.etat === 'hors-ligne' || dernierResultat?.etat === 'erreur') resultat = ` ${dernierResultat.message}`;
  if (dernierResultat?.etat === 'sans-api') resultat = ' Aucun serveur configuré : l’app fonctionne avec ses données intégrées.';

  return (
    <View style={styles.horsLigne}>
      <Bandeau icone="cloud-done-outline">
        {`Disponible sans réseau. ${origine}${verification}${plan}${resultat}`}
      </Bandeau>
      {apiConfiguree ? (
        <Bouton
          titre={synchroEnCours ? 'Vérification…' : 'Vérifier les mises à jour'}
          variante="secondaire"
          icone="refresh"
          desactive={synchroEnCours}
          onPress={actualiser}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /** Logotype officiel (237 × 83 px, basse définition) : affiché petit, à 110 pt de large. */
  enteteCarte: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espace.s, marginBottom: espace.m },
  logotype: { width: 110, height: (110 * 83) / 237 },
  libelleCarte: { ...texte.libelle, fontSize: 11, flexShrink: 1, textAlign: 'right' },
  flex: { flex: 1 },
  prochainement: { ...texte.titre, fontFamily: police, fontSize: 26 },
  vide: { ...texte.corps, textAlign: 'center', fontFamily: police, fontSize: 18, marginVertical: espace.xl },
  carte: { gap: espace.m, borderTopWidth: 6, borderTopColor: couleurs.jaune },
  trajet: { flexDirection: 'row', alignItems: 'center', gap: espace.s },
  droite: { alignItems: 'flex-end' },
  port: { fontFamily: police, fontSize: 22, fontWeight: '800', color: couleurs.marine },
  heure: { fontFamily: police, fontSize: 18, fontWeight: '600', color: couleurs.texte },
  date: { ...texte.petit },
  fleche: { alignItems: 'center', width: 64 },
  trait: { height: 2, alignSelf: 'stretch', backgroundColor: couleurs.grisBleu, marginTop: 4 },
  dateLongue: { ...texte.petit, color: couleurs.texte },
  separateur: { height: 1, backgroundColor: couleurs.separateur, marginVertical: espace.xs },
  champ: { flexDirection: 'row', gap: espace.m, alignItems: 'flex-start' },
  champTitre: { ...texte.petit },
  champValeur: { ...texte.corpsFort, fontFamily: police, fontSize: 17 },
  detail: { ...texte.petit },
  titreCode: { ...texte.sousTitre, textAlign: 'center' },
  qr: { alignItems: 'center', padding: espace.s, backgroundColor: couleurs.blanc, borderRadius: rayons.m },
  code: { textAlign: 'center', fontFamily: police, fontSize: 15, fontWeight: '700', color: couleurs.marine, letterSpacing: 0.5 },
  limite: {
    flexDirection: 'row',
    gap: espace.s,
    alignItems: 'center',
    backgroundColor: couleurs.grisBleuClair,
    borderRadius: rayons.m,
    padding: espace.m,
  },
  limiteTexte: { ...texte.corpsFort, flex: 1, color: couleurs.marine },
  horsLigne: { gap: espace.m },
});
