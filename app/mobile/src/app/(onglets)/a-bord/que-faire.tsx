import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { CATEGORIES, situation, type Categorie } from '../../../lieux';
import { arrondirDistance, distancesDepuis, type LieuPlan, type Plan } from '../../../navigation';
import { couleurs, espace, police, rayons, texte } from '../../../theme';

/**
 * Que faire à bord : les lieux du navire par catégorie, le plus proche de la cabine en premier.
 * Les distances sont calculées sur le téléphone, sur le graphe du modèle (pas de réseau).
 */
export default function QueFaire() {
  const { lieux, cabine, navire, reservation } = useDonnees();
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const pmr = !!reservation?.passagers.mobiliteReduite;

  // Longueur à pied depuis la cabine vers chaque nœud du navire.
  const distances = useMemo(() => {
    const depart = cabine && navire ? navire.cabines.get(cabine.numero)?.noeud : undefined;
    return depart && navire ? distancesDepuis(navire, depart, { pmr }) : new Map<string, number>();
  }, [cabine, navire, pmr]);
  const distance = (l: LieuPlan) => distances.get(l.noeud);

  if (categorie) {
    const lieuxCategorie = lieux.filter(categorie.correspond).sort((a, b) => (distance(a) ?? 1e9) - (distance(b) ?? 1e9));
    const plusProche = lieuxCategorie.length > 1 && distance(lieuxCategorie[0]) !== undefined ? lieuxCategorie[0].id : undefined;
    return (
      <Ecran titre={categorie.titre} retour={{ libelle: 'À bord' }} key={categorie.id}>
        <Pressable
          onPress={() => setCategorie(null)}
          accessibilityRole="button"
          accessibilityLabel="Revenir aux catégories"
          style={styles.retourCategories}
        >
          <Icone nom="chevron-back" taille={20} />
          <Text style={styles.retourTexte}>Toutes les catégories</Text>
        </Pressable>
        {lieuxCategorie.length === 0 ? (
          <Bandeau icone="information-circle-outline">Aucun lieu de ce type dans le plan pour l’instant.</Bandeau>
        ) : (
          lieuxCategorie.map((l) => (
            <CarteLieu key={l.id} plan={navire!} lieu={l} distance={distance(l)} plusProche={plusProche === l.id} />
          ))
        )}
        {cabine ? (
          <Text style={styles.petit}>Distances à pied depuis votre cabine {cabine.numero}, indicatives (arrondies).</Text>
        ) : null}
      </Ecran>
    );
  }

  return (
    <Ecran titre="Que faire à bord" retour={{ libelle: 'À bord' }}>
      <View style={styles.grille}>
        {CATEGORIES.map((c) => {
          const n = lieux.filter(c.correspond).length;
          return (
            <Pressable
              key={c.id}
              onPress={() => setCategorie(c)}
              accessibilityRole="button"
              accessibilityLabel={`${c.titre}, ${n} lieu${n > 1 ? 'x' : ''}`}
              style={({ pressed }) => [styles.tuile, pressed && styles.appui]}
            >
              <View style={styles.rond}>
                <Icone nom={c.icone} taille={30} />
              </View>
              <Text style={styles.tuileTitre}>{c.titre}</Text>
              <Text style={styles.petit}>
                {n} lieu{n > 1 ? 'x' : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Ecran>
  );

}

/** Un lieu : nom, pont, distance depuis la cabine, description, bouton « Y aller ». */
function CarteLieu({ plan, lieu, distance, plusProche }: { plan: Plan; lieu: LieuPlan; distance?: number; plusProche: boolean }) {
  return (
    <Bloc style={styles.lieu}>
      <View style={styles.lieuTete}>
        <Text style={styles.lieuNom} accessibilityRole="header">
          {lieu.nom}
        </Text>
        {plusProche ? (
          <View style={styles.proche}>
            <Text style={styles.procheTexte}>Le plus proche</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.situation}>
        {situation(plan, lieu)}
        {distance !== undefined ? ` · environ ${arrondirDistance(distance)} m` : ''}
      </Text>
      {lieu.description ? <Text style={texte.corps}>{lieu.description}</Text> : null}
      {lieu.horaires ? <Text style={texte.petit}>Horaires : {lieu.horaires}</Text> : null}
      {!lieu.verifie && plan.type === 'navire' ? <Text style={texte.petit}>Informations à confirmer à bord.</Text> : null}
      <Bouton titre="Y aller" variante="marine" icone="navigate-outline" onPress={() => router.push(`/a-bord/naviguer?vers=lieu:${lieu.id}`)} />
    </Bloc>
  );
}

const styles = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.m },
  tuile: {
    flexBasis: '46%',
    flexGrow: 1,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    padding: espace.l,
    minHeight: 132,
    gap: espace.s,
  },
  appui: { opacity: 0.7 },
  rond: { width: 52, height: 52, borderRadius: 26, backgroundColor: couleurs.grisBleuClair, alignItems: 'center', justifyContent: 'center' },
  tuileTitre: { fontFamily: police, fontSize: 18, fontWeight: '700', color: couleurs.marine },
  petit: { ...texte.petit },
  retourCategories: { flexDirection: 'row', alignItems: 'center', gap: espace.xs, minHeight: 44, alignSelf: 'flex-start' },
  retourTexte: { fontFamily: police, fontSize: 16, fontWeight: '600', color: couleurs.marine },
  lieu: { gap: espace.s },
  lieuTete: { flexDirection: 'row', alignItems: 'center', gap: espace.s, flexWrap: 'wrap' },
  lieuNom: { ...texte.sousTitre, fontFamily: police, fontSize: 20 },
  situation: { fontFamily: police, fontSize: 15, fontWeight: '600', color: couleurs.texteSecondaire },
  proche: { backgroundColor: couleurs.jaune, borderRadius: rayons.pilule, paddingHorizontal: espace.s, paddingVertical: 2 },
  procheTexte: { fontFamily: police, fontSize: 13, fontWeight: '700', color: couleurs.marine },
});
