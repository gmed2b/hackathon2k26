import { router, type Href } from 'expo-router';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bouton } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { PictogrammeZone } from '../../../composants/Pictogramme';
import { useDonnees } from '../../../donnees';
import { couleurGarage, nomPictogramme } from '../../../garages';
import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../../../theme';

type Entree = { titre: string; aide: string; icone: string; href: Href; demo?: boolean };

/**
 * Hub « À bord » : pensé pour une famille fatiguée qui sort du garage, téléphone dans une main.
 * En haut, ce qu'il faut retenir (voiture, cabine) : on le lit, on ne le touche presque pas.
 * Dessous, les actions, rangées de la moins fréquente (en haut, loin du pouce) à la plus fréquente (en bas) :
 * - action principale, ancrée en bas : aller à ma cabine, le premier geste en montant à bord (sans cabine : explorer) ;
 * - juste au-dessus, en pleine largeur : retrouver ma voiture, le geste du débarquement, qu'on ne doit pas rater ;
 * - deuxième rangée : que faire à bord et ouvrir ma cabine, plusieurs fois par traversée ;
 * - première rangée : explorer et scanner un QR code, plus ponctuels.
 */
export default function ABord() {
  const { cabine, parking, garages, navire, synchroEnCours, actualiser } = useDonnees();
  const garage = parking ? garages.find((g) => g.id === parking.garageId) : undefined;
  const batiment = navire?.type === 'batiment';

  const explorer: Entree = { titre: batiment ? 'Explorer le bâtiment' : 'Explorer le navire', aide: batiment ? 'Les étages et les lieux' : 'Les ponts et les lieux', icone: 'map-outline', href: '/a-bord/explorer' };
  const allerCabine: Entree | null = cabine
    ? { titre: 'Aller à ma cabine', aide: `Cabine ${cabine.numero}, ${cabine.nomPont}`, icone: 'bed-outline', href: `/a-bord/naviguer?vers=cabine:${cabine.numero}` }
    : null;
  const voiture: Entree = { titre: 'Retrouver ma voiture', aide: parking ? `Zone ${parking.zone} notée` : 'Notez votre zone de garage', icone: 'car-outline', href: '/a-bord/voiture' };
  const grille: Entree[] = [
    ...(allerCabine ? [explorer] : []),
    { titre: 'Scanner un QR code', aide: 'Panneaux « Vous êtes ici »', icone: 'qr-code-outline', href: '/a-bord/scanner' },
    { titre: 'Que faire à bord', aide: 'Restaurants, bars, enfants…', icone: 'restaurant-outline', href: '/a-bord/que-faire' },
    { titre: 'Ouvrir ma cabine', aide: 'Démonstration', icone: 'key-outline', href: '/a-bord/ouvrir-cabine', demo: true },
  ];
  const principale = allerCabine ?? explorer;

  return (
    <Ecran
      titre="À bord"
      refreshControl={<RefreshControl refreshing={synchroEnCours} onRefresh={actualiser} tintColor={couleurs.marine} />}
      action={<Bouton titre={principale.titre} icone={principale.icone.replace('-outline', '')} indication={principale.aide} onPress={() => router.push(principale.href)} style={styles.flex} />}
    >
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
        {grille.map((e) => (
          <Pressable
            key={e.titre}
            onPress={() => router.push(e.href)}
            accessibilityRole="button"
            accessibilityLabel={`${e.titre}. ${e.aide}`}
            style={({ pressed }) => [styles.tuile, pressed && styles.appui]}
          >
            <View style={styles.rondIcone}>
              <Icone nom={e.icone} taille={24} />
            </View>
            <Text style={styles.tuileTitre}>{e.titre}</Text>
            <Text style={[styles.tuileAide, e.demo && styles.tuileDemo]} numberOfLines={2}>
              {e.aide}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        onPress={() => router.push(voiture.href)}
        accessibilityRole="button"
        accessibilityLabel={`${voiture.titre}. ${voiture.aide}`}
        style={({ pressed }) => [styles.large, pressed && styles.appui]}
      >
        <View style={styles.rondIcone}>
          <Icone nom={voiture.icone} taille={24} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.tuileTitre}>{voiture.titre}</Text>
          <Text style={styles.tuileAide}>{voiture.aide}</Text>
        </View>
        <Icone nom="chevron-forward" taille={22} couleur={couleurs.marine} />
      </Pressable>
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
  contexte: { backgroundColor: couleurs.marine, borderRadius: rayons.l, paddingVertical: espace.m, paddingHorizontal: espace.l, gap: espace.s, ...ombre },
  ligneContexte: { flexDirection: 'row', alignItems: 'center', gap: espace.m, minHeight: CIBLE_MIN },
  pastilleZone: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pastilleVide: { backgroundColor: couleurs.grisBleu },
  pastilleCabine: { backgroundColor: couleurs.jaune },
  contexteTitre: { fontFamily: police, fontSize: 14, fontWeight: '600', color: couleurs.texteSurMarineDoux },
  contexteValeur: { fontFamily: police, fontSize: 18, fontWeight: '700', color: couleurs.texteSurMarine },
  filet: { height: 1, backgroundColor: 'rgba(255,255,255,0.2)' },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.m },
  tuile: {
    flexBasis: '46%',
    flexGrow: 1,
    minHeight: 112,
    gap: 2,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    padding: espace.m,
    ...ombre,
    shadowOpacity: 0.06,
  },
  large: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.m,
    minHeight: 68,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    paddingVertical: espace.s,
    paddingHorizontal: espace.l,
    ...ombre,
    shadowOpacity: 0.06,
  },
  appui: { opacity: 0.7 },
  rondIcone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: couleurs.grisBleuClair,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: espace.xs,
  },
  tuileTitre: { fontFamily: police, fontSize: 17, lineHeight: 22, fontWeight: '700', color: couleurs.marine },
  tuileAide: { ...texte.petit },
  tuileDemo: { color: couleurs.demoTexte },
});
