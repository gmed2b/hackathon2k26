import { router, type Href } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Icone } from '../../../composants/Icone';
import { PictogrammeZone } from '../../../composants/Pictogramme';
import { useDonnees } from '../../../donnees';
import { couleurGarage, nomPictogramme } from '../../../garages';
import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../../../theme';

type Entree = { titre: string; aide: string; icone: string; href: Href; demo?: boolean };

/**
 * Hub « À bord » : pensé pour une famille fatiguée qui sort du garage.
 * En haut, ce qu'il faut retenir (voiture, cabine) ; dessous, de gros boutons.
 */
export default function ABord() {
  const { cabine, parking, garages, navire, synchroEnCours, actualiser } = useDonnees();
  const garage = parking ? garages.find((g) => g.id === parking.garageId) : undefined;

  const entrees: Entree[] = [
    { titre: navire?.type === 'batiment' ? 'Explorer le bâtiment' : 'Explorer le navire', aide: navire?.type === 'batiment' ? 'Les étages et les lieux' : 'Les ponts et les lieux à bord', icone: 'map-outline', href: '/a-bord/explorer' },
    cabine
      ? { titre: 'Aller à ma cabine', aide: `Cabine ${cabine.numero}, ${cabine.nomPont}`, icone: 'bed-outline', href: `/a-bord/naviguer?vers=cabine:${cabine.numero}` }
      : { titre: 'Aller à ma cabine', aide: 'Aucune cabine choisie', icone: 'bed-outline', href: '/a-bord/explorer' },
    { titre: 'Retrouver ma voiture', aide: parking ? `Zone ${parking.pont}${parking.zone} notée` : 'Notez votre zone de garage', icone: 'car-outline', href: '/a-bord/voiture' },
    { titre: 'Que faire à bord', aide: 'Restaurants, bars, enfants, toilettes…', icone: 'restaurant-outline', href: '/a-bord/que-faire' },
    { titre: 'Scanner un QR code', aide: 'Panneaux « Vous êtes ici »', icone: 'qr-code-outline', href: '/a-bord/scanner' },
    { titre: 'Ouvrir ma cabine', aide: 'Démonstration', icone: 'key-outline', href: '/a-bord/ouvrir-cabine', demo: true },
  ];

  return (
    <Ecran titre="À bord" refreshControl={<RefreshControl refreshing={synchroEnCours} onRefresh={actualiser} tintColor={couleurs.marine} />}>
      <View style={styles.contexte}>
        <Pressable
          onPress={() => router.push('/a-bord/voiture')}
          style={styles.ligneContexte}
          accessibilityRole="button"
          accessibilityLabel={resumeVoiture(parking, garage)}
          accessibilityHint="Ouvre Retrouver ma voiture"
        >
          {garage && parking ? (
            <View style={[styles.pastilleZone, { backgroundColor: couleurGarage(garage).fond }]}>
              {garage.pictogramme ? <PictogrammeZone nom={garage.pictogramme} taille={26} /> : <Icone nom="car" taille={24} couleur={couleurs.blanc} />}
            </View>
          ) : (
            <View style={[styles.pastilleZone, styles.pastilleVide]}>
              <Icone nom="car-outline" taille={24} />
            </View>
          )}
          <View style={styles.flex}>
            <Text style={styles.contexteTitre}>Votre voiture</Text>
            <Text style={styles.contexteValeur}>
              {garage && parking
                ? `Pont ${parking.pont}, zone ${parking.zone}${garage.pictogramme || garage.couleur ? ` · ${nomPictogramme(garage.pictogramme)} ${couleurGarage(garage).nom}`.trimEnd() : ''}`
                : 'Pas encore notée'}
            </Text>
          </View>
        </Pressable>
        <View style={styles.filet} />
        <View
          style={styles.ligneContexte}
          accessible
          accessibilityLabel={cabine ? `Votre cabine : ${cabine.numero}, ${cabine.nomPont}` : 'Cabine pas encore choisie'}
        >
          <View style={[styles.pastilleZone, styles.pastilleCabine]}>
            <Icone nom="bed" taille={24} couleur={couleurs.marine} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.contexteTitre}>Votre cabine</Text>
            <Text style={styles.contexteValeur}>{cabine ? `${cabine.numero}, ${cabine.nomPont}` : 'Pas encore choisie'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.grille}>
        {entrees.map((e) => (
          <Pressable
            key={e.titre}
            onPress={() => router.push(e.href)}
            accessibilityRole="button"
            accessibilityLabel={`${e.titre}. ${e.aide}`}
            style={({ pressed }) => [styles.tuile, pressed && styles.appui]}
          >
            <View style={styles.rondIcone}>
              <Icone nom={e.icone} taille={30} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.tuileTitre}>{e.titre.toLocaleUpperCase('fr-FR')}</Text>
              <Text style={[styles.tuileAide, e.demo && styles.tuileDemo]}>{e.aide}</Text>
            </View>
            <Icone nom="arrow-forward-circle-outline" taille={34} />
          </Pressable>
        ))}
      </View>
    </Ecran>
  );
}

function resumeVoiture(parking: { pont: number; zone: string } | null, garage?: { pictogramme: string | null; couleur: string | null }) {
  return parking && garage
    ? `Votre voiture : pont ${parking.pont}, zone ${parking.zone}${garage.pictogramme ? `, ${garage.pictogramme}` : ''}${garage.couleur ? ` ${garage.couleur}` : ''}`
    : 'Votre voiture : pas encore notée';
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  contexte: { backgroundColor: couleurs.marine, borderRadius: rayons.l, padding: espace.l, gap: espace.m, ...ombre },
  ligneContexte: { flexDirection: 'row', alignItems: 'center', gap: espace.m, minHeight: CIBLE_MIN },
  pastilleZone: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pastilleVide: { backgroundColor: couleurs.grisBleu },
  pastilleCabine: { backgroundColor: couleurs.jaune },
  contexteTitre: { fontFamily: police, fontSize: 14, fontWeight: '600', color: couleurs.texteSurMarineDoux },
  contexteValeur: { fontFamily: police, fontSize: 19, fontWeight: '700', color: couleurs.texteSurMarine },
  filet: { height: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  grille: { gap: espace.m },
  tuile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.m,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    paddingVertical: espace.l,
    paddingHorizontal: espace.l,
    minHeight: 84,
    ...ombre,
    shadowOpacity: 0.06,
  },
  appui: { opacity: 0.7 },
  rondIcone: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: couleurs.grisBleuClair,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tuileTitre: { fontFamily: police, fontSize: 18, fontWeight: '700', color: couleurs.marine, letterSpacing: 0.3 },
  tuileAide: { ...texte.petit, marginTop: 2 },
  tuileDemo: { color: couleurs.demoTexte },
});
