import { useState } from 'react';
import { Alert, Image, Modal, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CodeQr } from '../../composants/CodeQr';
import { Ecran } from '../../composants/Ecran';
import { Bandeau, Bloc, Bouton, EtiquetteDemo } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { apiConfiguree, useDonnees } from '../../donnees';
import * as F from '../../outils/format';
import { couleurs, espace, police, rayons, texte } from '../../theme';

/**
 * Ma traversée : la prochaine traversée et sa carte d'embarquement, lues dans la base locale (sans réseau).
 * Le geste du jour J, présenter le QR code à l'embarquement, est l'action du bas (zone du pouce) :
 * il ouvre le code en grand, sans avoir à faire défiler la carte d'une main, valise dans l'autre.
 */
export default function MaTraversee() {
  const d = useDonnees();
  const { reservation, cabine, carte, navire } = d;
  const [qrOuvert, setQrOuvert] = useState(false);

  return (
    <Ecran
      titre="Ma traversée"
      refreshControl={<RefreshControl refreshing={d.synchroEnCours} onRefresh={d.actualiser} tintColor={couleurs.marine} />}
      action={
        reservation && carte ? (
          <Bouton
            titre="Présenter mon QR code"
            icone="qr-code-outline"
            indication="Affiche le QR code d’embarquement en grand"
            onPress={() => setQrOuvert(true)}
            style={styles.flex}
          />
        ) : undefined
      }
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
            <View
              style={styles.trajet}
              accessible
              accessibilityLabel={`Départ de ${reservation.traversee.depart} à ${F.heure(reservation.traversee.dateDepart)}, ${F.dateLongue(reservation.traversee.dateDepart)}. Arrivée à ${reservation.traversee.arrivee} à ${F.heure(reservation.traversee.dateArrivee)}, ${F.dateLongue(reservation.traversee.dateArrivee)}.`}
            >
              <Escale
                heure={F.heure(reservation.traversee.dateDepart)}
                port={reservation.traversee.depart}
                date={F.dateCourte(reservation.traversee.dateDepart)}
                suite
              />
              <Escale
                heure={F.heure(reservation.traversee.dateArrivee)}
                port={reservation.traversee.arrivee}
                date={F.dateCourte(reservation.traversee.dateArrivee)}
                arrivee
              />
            </View>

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
        variante="contour"
        onPress={() => Alert.alert('Mes traversées passées', 'Cette rubrique n’est pas encore disponible dans l’app.')}
      />

      <Modal visible={qrOuvert} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setQrOuvert(false)}>
        <QrPleinEcran onFermer={() => setQrOuvert(false)} />
      </Modal>
    </Ecran>
  );
}

/**
 * Le trajet en frise verticale (heure, point, port) : un nom de port long, comme « Corte (démonstration) »,
 * passe à la ligne entre les mots au lieu d'être coupé au milieu.
 */
function Escale({ heure, port, date, suite, arrivee }: { heure: string; port: string; date: string; suite?: boolean; arrivee?: boolean }) {
  return (
    <View style={styles.escale}>
      <Text style={styles.heure} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}>
        {heure}
      </Text>
      <View style={styles.rail}>
        <View style={[styles.point, arrivee && styles.pointArrivee]} />
        {suite ? <View style={styles.trait} /> : null}
      </View>
      <View style={styles.flex}>
        <Text style={styles.port}>{port}</Text>
        <Text style={styles.date}>{date}</Text>
      </View>
    </View>
  );
}

/**
 * Le QR code en plein écran, pour le tendre à l'agent : grand, sur fond blanc, et « Fermer » en bas, sous le pouce.
 * Les mêmes avertissements que sur la carte : le code est une donnée de démonstration.
 */
function QrPleinEcran({ onFermer }: { onFermer: () => void }) {
  const { reservation, cabine, carte } = useDonnees();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!reservation || !carte) return null;
  const taille = Math.min(width - 2 * espace.xxl, 340);
  const t = reservation.traversee;

  return (
    <View style={[styles.plein, { paddingTop: insets.top + espace.m, paddingBottom: insets.bottom + espace.m }]}>
      <ScrollView contentContainerStyle={styles.pleinContenu}>
        <Image
          source={require('../../../assets/marque/logotype.png')}
          style={styles.logotype}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="Corsica Ferries"
        />
        <Text style={styles.pleinTitre} accessibilityRole="header">
          Carte d’embarquement
        </Text>
        <Text style={styles.pleinTrajet}>
          {t.depart} → {t.arrivee}
        </Text>
        <Text style={styles.pleinDetail}>
          {F.dateLongue(t.dateDepart)} à {F.heure(t.dateDepart)} · {F.passagers(reservation.passagers)}
          {cabine ? ` · cabine ${cabine.numero}` : ''}
        </Text>
        <View style={styles.pleinQr}>
          <CodeQr valeur={carte.code} taille={taille} libelle="QR code d’embarquement de démonstration" />
        </View>
        <Text style={styles.code} selectable>
          {carte.code}
        </Text>
        <Bandeau icone="alert-circle-outline" ton="demo">
          Donnée de démonstration : ce QR code n’ouvre aucun embarquement.
        </Bandeau>
      </ScrollView>
      <View style={styles.pleinBas}>
        <Bouton titre="Fermer" variante="marine" icone="close" onPress={onFermer} />
      </View>
    </View>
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
  trajet: { gap: espace.l, paddingVertical: espace.xs },
  escale: { flexDirection: 'row', alignItems: 'flex-start', gap: espace.m },
  heure: { width: 92, fontFamily: police, fontSize: 22, lineHeight: 28, fontWeight: '800', color: couleurs.marine, fontVariant: ['tabular-nums'] },
  rail: { width: 16, alignSelf: 'stretch', alignItems: 'center' },
  point: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: couleurs.marine, backgroundColor: couleurs.blanc, marginTop: 6 },
  pointArrivee: { backgroundColor: couleurs.marine },
  // Le trait descend jusqu'au point suivant (écart entre escales + marge du point).
  trait: { flex: 1, width: 2, backgroundColor: couleurs.grisBleu, marginBottom: -(espace.l + 6) },
  port: { fontFamily: police, fontSize: 19, lineHeight: 25, fontWeight: '700', color: couleurs.marine },
  date: { ...texte.petit },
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
  plein: { flex: 1, backgroundColor: couleurs.blanc },
  pleinContenu: { alignItems: 'center', gap: espace.m, paddingHorizontal: espace.xl, paddingBottom: espace.l },
  pleinTitre: { ...texte.titre },
  pleinTrajet: { fontFamily: police, fontSize: 19, fontWeight: '700', color: couleurs.texte, textAlign: 'center' },
  pleinDetail: { ...texte.petit, textAlign: 'center' },
  pleinQr: { padding: espace.m, backgroundColor: couleurs.blanc, borderRadius: rayons.m, borderWidth: 2, borderColor: couleurs.grisBleu, marginTop: espace.s },
  pleinBas: { paddingHorizontal: espace.l, paddingTop: espace.m, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: couleurs.bordure },
});
