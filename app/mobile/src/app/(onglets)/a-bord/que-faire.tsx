import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { lireDistancesDepuis, lirePlusProches, useDonnees, type Lieu } from '../../../donnees';
import { CATEGORIES, situation, type Categorie } from '../../../lieux';
import { couleurs, espace, police, rayons, texte } from '../../../theme';

/** Que faire à bord : les lieux du navire par catégorie, le plus proche de la cabine en premier. */
export default function QueFaire() {
  const db = useSQLiteContext();
  const { lieux, cabine, reservation } = useDonnees();
  const [categorie, setCategorie] = useState<Categorie | null>(null);
  const [distances, setDistances] = useState<Map<string, number>>(new Map());
  const [proches, setProches] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (!cabine || !reservation) return;
    const depart = `cabine:${cabine.numero}`;
    lireDistancesDepuis(db, reservation.id, depart).then(setDistances);
    lirePlusProches(db, reservation.id, depart).then(setProches);
  }, [db, cabine, reservation]);

  if (categorie) {
    const lieuxCategorie = lieux
      .filter(categorie.correspond)
      .sort((a, b) => (distances.get(`lieu:${a.id}`) ?? 1e9) - (distances.get(`lieu:${b.id}`) ?? 1e9));
    const plusProche = categorie.typeProche ? proches.get(categorie.typeProche) : undefined;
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
          <Bandeau icone="information-circle-outline">Aucun lieu de ce type dans les données du navire pour l’instant.</Bandeau>
        ) : (
          lieuxCategorie.map((l) => (
            <CarteLieu key={l.id} lieu={l} distance={distances.get(`lieu:${l.id}`)} plusProche={plusProche === `lieu:${l.id}`} />
          ))
        )}
        {cabine ? (
          <Text style={styles.petit}>Distances à pied depuis votre cabine {cabine.numero}, indicatives (arrondies à 5 m).</Text>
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
function CarteLieu({ lieu, distance, plusProche }: { lieu: Lieu; distance?: number; plusProche: boolean }) {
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
        {situation(lieu)}
        {distance !== undefined ? ` · environ ${distance} m` : ''}
      </Text>
      {lieu.description ? <Text style={texte.corps}>{lieu.description}</Text> : null}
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
