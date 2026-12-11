import { router, type Href } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Icone } from '../../../composants/Icone';
import { PictogrammeZone } from '../../../composants/Pictogramme';
import { useDonnees } from '../../../donnees';
import { couleurGarage, nomPictogramme } from '../../../garages';
import { CIBLE_MIN, couleurs, espace, ombre, police, rayons } from '../../../theme';

/**
 * Accueil « À bord » : pensé pour une famille fatiguée qui sort du garage, téléphone dans une main.
 * Tout tient sur un écran de 6,1 pouces, sans défiler, dans l'ordre des gestes à bord :
 * 1. « Où êtes-vous garé ? » : la première chose à faire en quittant la voiture (le mémo du parking), et à retrouver
 *    au débarquement ;
 * 2. « Aller à ma cabine », avec le numéro en grand : l'action principale, au milieu de l'écran, sous le pouce ;
 * 3. « Explorer le navire » et « Scanner un QR », en gros boutons ;
 * 4. « Que faire à bord » et « Ouvrir ma cabine », plus ponctuels.
 */
export default function ABord() {
  const { cabine, parking, garages, navire, synchroEnCours, actualiser } = useDonnees();
  const garage = parking ? garages.find((g) => g.id === parking.garageId) : undefined;
  const batiment = navire?.type === 'batiment';
  const aller = (href: Href) => () => router.push(href);

  return (
    <Ecran titre="À bord" refreshControl={<RefreshControl refreshing={synchroEnCours} onRefresh={actualiser} tintColor={couleurs.marine} />}>
      {navire?.demo ? (
        <View style={styles.demo} accessibilityRole="text">
          <Icone nom="school" taille={16} couleur={couleurs.demoTexte} />
          <Text style={styles.demoTexte} maxFontSizeMultiplier={1.5}>
            Démonstration : la fac joue le navire
          </Text>
        </View>
      ) : null}

      {/* 1. Le parking : en tête, en grand. */}
      {garage && parking ? (
        <Pressable
          onPress={aller('/a-bord/voiture')}
          accessibilityRole="button"
          accessibilityLabel={`Où êtes-vous garé ? Pont ${parking.pont}, zone ${parking.zone}${garage.pictogramme ? `, ${nomPictogramme(garage.pictogramme)}` : ''} ${couleurGarage(garage).nom}`.trimEnd()}
          accessibilityHint="Ouvre Retrouver ma voiture"
          style={({ pressed }) => [styles.parking, { backgroundColor: couleurGarage(garage).fond }, pressed && styles.appui]}
        >
          <View style={styles.parkingPicto}>
            {garage.pictogramme ? <PictogrammeZone nom={garage.pictogramme} taille={44} /> : <Icone nom="car" taille={36} couleur={couleurs.blanc} />}
          </View>
          <View style={styles.flex}>
            <Text style={styles.parkingQuestion} maxFontSizeMultiplier={1.4}>
              Où êtes-vous garé ?
            </Text>
            <Text style={styles.parkingValeur} maxFontSizeMultiplier={1.4}>
              Pont {parking.pont} · Zone {parking.zone}
            </Text>
            {garage.pictogramme || garage.couleur ? (
              <Text style={styles.parkingDetail} maxFontSizeMultiplier={1.4}>
                {`${nomPictogramme(garage.pictogramme)} ${couleurGarage(garage).nom}`.trim()}
              </Text>
            ) : null}
          </View>
          <Icone nom="chevron-forward" taille={24} couleur={couleurs.blanc} />
        </Pressable>
      ) : (
        <Pressable
          onPress={aller('/a-bord/voiture')}
          accessibilityRole="button"
          accessibilityLabel="Où êtes-vous garé ? Pas encore noté"
          accessibilityHint="Notez le pont et la zone de votre voiture"
          style={({ pressed }) => [styles.parking, styles.parkingVide, pressed && styles.appui]}
        >
          <View style={[styles.parkingPicto, styles.parkingPictoVide]}>
            <Icone nom="car" taille={30} couleur={couleurs.jaune} />
          </View>
          <View style={styles.flex}>
            <Text style={[styles.parkingValeur, styles.texteMarine]} maxFontSizeMultiplier={1.4}>
              Où êtes-vous garé ?
            </Text>
            <Text style={[styles.parkingDetail, styles.texteMarine]} maxFontSizeMultiplier={1.4}>
              Notez votre pont et votre zone avant de monter
            </Text>
          </View>
          <Icone nom="chevron-forward" taille={24} couleur={couleurs.marine} />
        </Pressable>
      )}

      {/* 2. Aller à ma cabine : l'action principale, avec le numéro bien lisible. */}
      {cabine ? (
        <Pressable
          onPress={aller(`/a-bord/naviguer?vers=cabine:${cabine.numero}`)}
          accessibilityRole="button"
          accessibilityLabel={`Aller à ma cabine : cabine ${cabine.numero}, ${cabine.nomPont}`}
          accessibilityHint="Ouvre le guidage pas à pas sur le plan"
          style={({ pressed }) => [styles.cabine, pressed && styles.appui]}
        >
          <View style={styles.flex}>
            <Text style={styles.cabineAction} maxFontSizeMultiplier={1.4}>
              Aller à ma cabine
            </Text>
            <View style={styles.cabineLigne}>
              <Text style={styles.cabineNumero} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit numberOfLines={1}>
                {cabine.numero}
              </Text>
              <Text style={styles.cabinePont} maxFontSizeMultiplier={1.4}>
                {cabine.nomPont.charAt(0).toUpperCase() + cabine.nomPont.slice(1)}
              </Text>
            </View>
          </View>
          <View style={styles.cabineRond}>
            <Icone nom="navigate" taille={32} couleur={couleurs.marine} />
          </View>
        </Pressable>
      ) : (
        <View style={[styles.cabine, styles.cabineAbsente]} accessible accessibilityLabel="Cabine pas encore choisie. Choisissez-la lors de l’enregistrement en ligne.">
          <View style={styles.flex}>
            <Text style={styles.cabineAction}>Votre cabine</Text>
            <Text style={styles.cabinePont}>Pas encore choisie : choisissez-la lors de l’enregistrement en ligne.</Text>
          </View>
        </View>
      )}

      {/* 3. Les gros boutons. */}
      <View style={styles.rangee}>
        <GrosBouton
          icone="map"
          titre={batiment ? 'Explorer le bâtiment' : 'Explorer le navire'}
          aide={batiment ? 'Étages et lieux' : 'Ponts et lieux'}
          onPress={aller('/a-bord/explorer')}
        />
        <GrosBouton icone="qr-code" titre="Scanner un QR" aide="Panneaux « Vous êtes ici »" onPress={aller('/a-bord/scanner')} />
      </View>

      {/* 4. Le reste, plus ponctuel. */}
      <View style={styles.rangee}>
        <PetitBouton icone="restaurant-outline" titre="Que faire à bord" onPress={aller('/a-bord/que-faire')} />
        <PetitBouton icone="key-outline" titre="Ouvrir ma cabine" aide="Démonstration" onPress={aller('/a-bord/ouvrir-cabine')} />
      </View>
    </Ecran>
  );
}

function GrosBouton({ icone, titre, aide, onPress }: { icone: string; titre: string; aide: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${titre}. ${aide}`} style={({ pressed }) => [styles.gros, pressed && styles.appui]}>
      <View style={styles.grosRond}>
        <Icone nom={icone} taille={28} couleur={couleurs.marine} />
      </View>
      <Text style={styles.grosTitre} maxFontSizeMultiplier={1.4}>
        {titre}
      </Text>
      <Text style={styles.grosAide} numberOfLines={2} maxFontSizeMultiplier={1.4}>
        {aide}
      </Text>
    </Pressable>
  );
}

function PetitBouton({ icone, titre, aide, onPress }: { icone: string; titre: string; aide?: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={aide ? `${titre}, ${aide}` : titre}
      style={({ pressed }) => [styles.petit, pressed && styles.appui]}
    >
      <Icone nom={icone} taille={22} couleur={couleurs.marine} />
      <View style={styles.flex}>
        <Text style={styles.petitTitre} numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {titre}
        </Text>
        {aide ? (
          <Text style={styles.petitAide} maxFontSizeMultiplier={1.4}>
            {aide}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  appui: { opacity: 0.75 },
  texteMarine: { color: couleurs.marine },
  demo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    alignSelf: 'flex-start',
    backgroundColor: couleurs.demoFond,
    borderRadius: rayons.pilule,
    paddingHorizontal: espace.m,
    paddingVertical: espace.xs,
    marginBottom: -espace.xs,
  },
  demoTexte: { flexShrink: 1, fontFamily: police, fontSize: 13, fontWeight: '700', color: couleurs.demoTexte },
  parking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.m,
    minHeight: 96,
    borderRadius: rayons.l,
    paddingVertical: espace.m,
    paddingHorizontal: espace.l,
    ...ombre,
  },
  parkingVide: { backgroundColor: couleurs.jaune },
  parkingPicto: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  parkingPictoVide: { backgroundColor: couleurs.marine },
  parkingQuestion: { fontFamily: police, fontSize: 14, fontWeight: '700', color: couleurs.blanc, letterSpacing: 0.3 },
  parkingValeur: { fontFamily: police, fontSize: 22, lineHeight: 28, fontWeight: '800', color: couleurs.blanc },
  parkingDetail: { fontFamily: police, fontSize: 15, fontWeight: '600', color: couleurs.blanc },
  cabine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.m,
    minHeight: 124,
    borderRadius: rayons.l,
    backgroundColor: couleurs.marine,
    paddingVertical: espace.l,
    paddingHorizontal: espace.l,
    ...ombre,
    shadowOpacity: 0.22,
  },
  cabineAbsente: { minHeight: 0 },
  cabineAction: { fontFamily: police, fontSize: 20, fontWeight: '800', color: couleurs.jaune },
  cabineLigne: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: espace.m, marginTop: 2 },
  cabineNumero: { fontFamily: police, fontSize: 46, lineHeight: 54, fontWeight: '800', color: couleurs.blanc, letterSpacing: 1 },
  cabinePont: { fontFamily: police, fontSize: 17, fontWeight: '600', color: couleurs.texteSurMarineDoux },
  cabineRond: { width: 68, height: 68, borderRadius: 34, backgroundColor: couleurs.jaune, alignItems: 'center', justifyContent: 'center' },
  rangee: { flexDirection: 'row', gap: espace.m },
  gros: {
    flex: 1,
    minHeight: 120,
    gap: 2,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.l,
    padding: espace.l,
    borderWidth: 2,
    borderColor: couleurs.grisBleu,
  },
  grosRond: { width: 48, height: 48, borderRadius: 24, backgroundColor: couleurs.grisBleuClair, alignItems: 'center', justifyContent: 'center', marginBottom: espace.s },
  grosTitre: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '800', color: couleurs.marine },
  grosAide: { fontFamily: police, fontSize: 14, color: couleurs.texteSecondaire },
  petit: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    minHeight: Math.max(CIBLE_MIN, 60),
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    paddingHorizontal: espace.m,
    paddingVertical: espace.s,
  },
  petitTitre: { fontFamily: police, fontSize: 15, fontWeight: '700', color: couleurs.marine },
  petitAide: { fontFamily: police, fontSize: 13, fontWeight: '600', color: couleurs.demoTexte },
});
