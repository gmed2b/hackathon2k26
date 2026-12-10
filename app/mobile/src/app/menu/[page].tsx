import { useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../composants/Ecran';
import { Bloc, Bouton } from '../../composants/elements';
import { Icone } from '../../composants/Icone';
import { couleurs, espace, texte } from '../../theme';

const SITE = 'https://www.corsica-ferries.fr';

type Page = { titre: string; paragraphes: string[]; lienSite?: boolean };

/**
 * Pages du menu. Les documents de la compagnie (CGV, CGU…) ne sont pas recopiés :
 * on renvoie vers son site, et on décrit honnêtement ce que fait l'app elle-même.
 */
const PAGES: Record<string, Page> = {
  'infos-pratiques': {
    titre: 'Infos pratiques',
    paragraphes: [
      'Votre carte d’embarquement, le plan du navire et les itinéraires à bord sont enregistrés sur ce téléphone : ils restent disponibles sans réseau.',
      'En sortant de votre voiture, notez votre zone de garage dans À bord, « Retrouver ma voiture ». Les zones ont une couleur et un pictogramme, comme l’escalier à prendre.',
      'Les horaires, bagages et formalités sont ceux de la compagnie : consultez son site.',
    ],
    lienSite: true,
  },
  langue: {
    titre: 'Changer la langue',
    paragraphes: ['Français : langue actuelle.', 'Les autres langues ne sont pas encore disponibles.'],
  },
  aide: {
    titre: 'Besoin d’aide ?',
    paragraphes: [
      'À bord, la réception se trouve au pont 7. Le personnel peut vous orienter.',
      'Pour une question sur votre réservation, contactez la compagnie depuis son site.',
    ],
    lienSite: true,
  },
  cgv: {
    titre: 'Conditions générales de vente',
    paragraphes: ['Les conditions générales de vente sont publiées sur le site de Corsica Ferries.'],
    lienSite: true,
  },
  cgu: {
    titre: 'Conditions générales d’utilisation',
    paragraphes: [
      'Les conditions générales d’utilisation sont publiées sur le site de Corsica Ferries.',
      'Les itinéraires à bord sont indicatifs : les positions des escaliers, ascenseurs et zones de garage sont estimées et restent à vérifier à bord.',
    ],
    lienSite: true,
  },
  donnees: {
    titre: 'Protection des données personnelles',
    paragraphes: [
      'Tout reste sur ce téléphone : la réservation de démonstration, le plan du navire, votre zone de garage, sa photo et votre note.',
      'La seule connexion réseau sert à vérifier si le paquet de votre traversée a changé, auprès du serveur de l’application. Aucune position, photo ni note n’est envoyée.',
      'Supprimer l’app efface toutes ces données.',
    ],
  },
};

export default function PageMenu() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const contenu = PAGES[page ?? ''];

  if (!contenu) {
    return (
      <Ecran titre="Page introuvable" retour menu={false} sousOnglets={false}>
        <Text style={texte.corps}>Cette page n’existe pas.</Text>
      </Ecran>
    );
  }

  return (
    <Ecran titre={contenu.titre} retour menu={false} sousOnglets={false}>
      <Bloc style={styles.bloc}>
        {contenu.paragraphes.map((p) => (
          <View key={p} style={styles.paragraphe}>
            <Icone nom="chevron-forward" taille={18} couleur={couleurs.marine} />
            <Text style={styles.texte}>{p}</Text>
          </View>
        ))}
      </Bloc>
      {contenu.lienSite ? (
        <Bouton titre="Ouvrir le site de la compagnie" variante="contour" icone="globe-outline" onPress={() => Linking.openURL(SITE)} />
      ) : null}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: espace.m },
  paragraphe: { flexDirection: 'row', gap: espace.s, alignItems: 'flex-start' },
  texte: { ...texte.corps, flex: 1, lineHeight: 23 },
});
