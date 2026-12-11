import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { PictogrammeZone } from '../../../composants/Pictogramme';
import { useDonnees, type ParkingMemo } from '../../../donnees';
import { couleurGarage, nomPictogramme, pontsGarage, rappelEscalier, zonesDuPont, type Garage, type ZoneGarage } from '../../../garages';
import * as F from '../../../outils/format';
import { couleurs, espace, police, rayons, texte } from '../../../theme';

/**
 * Retrouver ma voiture (parking mémo) : le passager note son pont et sa zone en sortant du garage,
 * avec une photo et une note facultatives. Tout reste sur le téléphone (table parking_memo).
 *
 * Paramètres facultatifs `pont` et `zone` (« /a-bord/voiture?pont=3&zone=A ») : ouvrent le formulaire
 * prérempli, par exemple depuis un QR code collé dans le garage.
 */
export default function Voiture() {
  const { parking, garages } = useDonnees();
  const params = useLocalSearchParams<{ pont?: string; zone?: string }>();
  const prerempli = params.pont ? { pont: Number(params.pont), zone: params.zone?.toUpperCase() ?? null } : null;
  const [edition, setEdition] = useState(!parking || prerempli !== null);
  // Nouveau lien avec pont et zone alors que l'écran est déjà ouvert : on rouvre le formulaire prérempli
  // (mise à jour pendant le rendu, comme le recommande React, plutôt qu'un effet).
  const cle = `${params.pont ?? ''}-${params.zone ?? ''}`;
  const garageMemo = parking ? garages.find((g) => g.id === parking.garageId) : undefined;
  const [cleVue, setCleVue] = useState(cle);
  if (cle !== cleVue) {
    setCleVue(cle);
    if (params.pont) setEdition(true);
  }

  return (
    <Ecran
      titre="Retrouver ma voiture"
      retour={{ libelle: 'À bord' }}
      action={
        // Le mémo affiché, l'action attendue est le guidage : en bas, sous le pouce, en descendant au garage.
        parking && !edition && garageMemo ? (
          <Bouton
            titre="Me guider vers ma voiture"
            icone="navigate"
            onPress={() => router.push(`/a-bord/naviguer?vers=garage:${garageMemo.id}`)}
            style={styles.flex}
          />
        ) : undefined
      }
    >
      {parking && !edition ? (
        <Memo memo={parking} onModifier={() => setEdition(true)} />
      ) : (
        <Formulaire key={cle} initial={parking} prerempli={prerempli} onFini={() => setEdition(false)} />
      )}
    </Ecran>
  );
}

/** Le mémo enregistré, en grand : ce qu'on cherche des yeux en descendant au garage. */
function Memo({ memo, onModifier }: { memo: ParkingMemo; onModifier: () => void }) {
  const { garages, navire, effacerParking } = useDonnees();
  const liaisons = navire?.liaisons ?? [];
  const garage = garages.find((g) => g.id === memo.garageId);
  if (!garage) return <Bandeau icone="alert-circle-outline" ton="alerte">Zone inconnue sur le plan du navire.</Bandeau>;
  const c = couleurGarage(garage);

  return (
    <>
      <View
        style={[styles.memo, { backgroundColor: c.fond }]}
        accessible
        accessibilityLabel={`Votre voiture : pont ${memo.pont}, zone ${memo.zone}${garage.pictogramme ? `, ${garage.pictogramme}` : ''} ${c.nom}`.trimEnd()}
      >
        {garage.pictogramme ? <PictogrammeZone nom={garage.pictogramme} taille={72} /> : <Icone nom="car" taille={64} couleur={couleurs.blanc} />}
        <View style={styles.flex}>
          <Text style={styles.memoCode}>
            {memo.pont}
            {memo.zone}
          </Text>
          <Text style={styles.memoDetail}>
            Pont {memo.pont} · zone {memo.zone}
          </Text>
          <Text style={styles.memoDetail}>
            {nomPictogramme(garage.pictogramme)} {c.nom}
          </Text>
        </View>
      </View>

      <Bandeau icone="walk-outline">{rappelEscalier(garage, liaisons)}</Bandeau>

      {memo.photoUri ? (
        <Image source={{ uri: memo.photoUri }} style={styles.photo} accessibilityLabel="Votre photo de l’emplacement" />
      ) : null}
      {memo.note ? (
        <Bloc>
          <Text style={styles.libelle}>Votre note</Text>
          <Text style={texte.corps}>{memo.note}</Text>
        </Bloc>
      ) : null}
      <Text style={styles.petit}>Noté le {F.horodatage(memo.enregistreLe)}, sur ce téléphone uniquement.</Text>

      <Bouton titre="Modifier" variante="secondaire" icone="create-outline" onPress={onModifier} />
      <Bouton
        titre="Effacer"
        variante="contour"
        icone="trash-outline"
        onPress={() =>
          Alert.alert('Effacer le mémo ?', 'La zone, la photo et la note seront oubliées.', [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Effacer', style: 'destructive', onPress: effacerParking },
          ])
        }
      />
    </>
  );
}

function Formulaire({
  initial,
  prerempli,
  onFini,
}: {
  initial: ParkingMemo | null;
  prerempli: { pont: number; zone: string | null } | null;
  onFini: () => void;
}) {
  const { garages, navire, enregistrerParking } = useDonnees();
  const liaisons = navire?.liaisons ?? [];
  const ponts = pontsGarage(garages);
  const depart = prerempli && ponts.includes(prerempli.pont) ? prerempli : initial;
  const [pont, setPont] = useState<number | null>(depart?.pont ?? null);
  const [zone, setZone] = useState<ZoneGarage | null>(() =>
    depart ? zonesDuPont(garages, depart.pont).find((z) => z.lettre === depart.zone) ?? null : null,
  );
  const [photo, setPhoto] = useState<string | null>(initial?.photoUri ?? null);
  const [note, setNote] = useState(initial?.note ?? '');
  const [enCours, setEnCours] = useState(false);

  const choisirPhoto = async (source: 'camera' | 'galerie') => {
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Appareil photo refusé', 'Autorisez l’appareil photo dans les Réglages, ou choisissez une photo existante.');
          return;
        }
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
      const resultat = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (resultat.canceled || !resultat.assets?.[0]) return;
      // La photo est copiée dans le dossier de l'app : elle reste disponible hors ligne et après redémarrage.
      const destination = new File(Paths.document, `parking-${Date.now()}.jpg`);
      await new File(resultat.assets[0].uri).copy(destination);
      setPhoto(destination.uri);
    } catch (e) {
      Alert.alert('Photo indisponible', source === 'camera' ? 'L’appareil photo n’est pas disponible sur cet appareil.' : String(e));
    }
  };

  const enregistrer = async () => {
    // Le pont 0 (rez-de-chaussée du bâtiment de la fac) est un vrai pont : on teste l'absence, pas la valeur.
    if (pont === null || !zone) return;
    setEnCours(true);
    try {
      await enregistrerParking({ pont, zone: zone.lettre, garageId: zone.garage.id, photoUri: photo, note: note.trim() || null });
      onFini();
    } finally {
      setEnCours(false);
    }
  };

  return (
    <>
      <Text style={styles.intro}>En sortant de votre voiture, notez où elle est garée : vous la retrouverez au débarquement.</Text>

      <Text style={styles.etape} accessibilityRole="header">
        1. Votre pont
      </Text>
      <View style={styles.lignePonts}>
        {ponts.map((p) => {
          const actif = p === pont;
          return (
            <Pressable
              key={p}
              onPress={() => {
                setPont(p);
                if (zone?.pont !== p) setZone(null);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: actif }}
              accessibilityLabel={`Pont ${p}`}
              style={({ pressed }) => [styles.tuilePont, actif && styles.tuilePontActive, pressed && styles.appui]}
            >
              <Text style={[styles.pontLibelle, actif && styles.pontTexteActif]}>Pont</Text>
              <Text style={[styles.pontNumero, actif && styles.pontTexteActif]}>{p}</Text>
            </Pressable>
          );
        })}
      </View>

      {pont !== null ? (
        <>
          <Text style={styles.etape} accessibilityRole="header">
            2. Votre zone
          </Text>
          <Text style={styles.petit}>Lisez la lettre et le pictogramme sur les panneaux du garage. De l’avant vers l’arrière du navire :</Text>
          <View style={styles.grilleZones}>
            {zonesDuPont(garages, pont).map((z) => (
              <TuileZone key={z.code} zone={z} actif={zone?.code === z.code} onPress={() => setZone(z)} />
            ))}
          </View>
        </>
      ) : null}

      {zone ? (
        <>
          <Bandeau icone="walk-outline">{rappelEscalier(zone.garage, liaisons)}</Bandeau>

          <Text style={styles.etape} accessibilityRole="header">
            3. Une photo (facultatif)
          </Text>
          {photo ? (
            <View style={styles.apercu}>
              <Image source={{ uri: photo }} style={styles.photo} accessibilityLabel="Photo de l’emplacement" />
              <Bouton titre="Retirer la photo" variante="contour" icone="close" onPress={() => setPhoto(null)} />
            </View>
          ) : (
            <View style={styles.lignePhotos}>
              <Bouton titre="Prendre une photo" variante="secondaire" icone="camera-outline" onPress={() => choisirPhoto('camera')} style={styles.flex} />
              <Bouton titre="Choisir" variante="secondaire" icone="images-outline" onPress={() => choisirPhoto('galerie')} style={styles.flex} />
            </View>
          )}

          <Text style={styles.etape} accessibilityRole="header">
            4. Une note (facultatif)
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Par exemple : près du pilier, derrière la camionnette blanche"
            placeholderTextColor={couleurs.texteSecondaire}
            style={styles.note}
            multiline
            accessibilityLabel="Note sur l’emplacement de la voiture"
          />

          <Bouton titre={enCours ? 'Enregistrement…' : 'Enregistrer'} icone="checkmark-circle" onPress={enregistrer} desactive={enCours} />
        </>
      ) : null}
      {initial ? <Bouton titre="Annuler" variante="contour" onPress={onFini} /> : null}
    </>
  );
}

function TuileZone({ zone, actif, onPress }: { zone: ZoneGarage; actif: boolean; onPress: () => void }) {
  const g: Garage = zone.garage;
  const c = couleurGarage(g);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: actif }}
      accessibilityLabel={`Zone ${zone.code}${g.pictogramme ? `, ${g.pictogramme}` : ''} ${c.nom}`.trimEnd()}
      style={({ pressed }) => [styles.tuileZone, { backgroundColor: c.fond }, actif && styles.tuileZoneActive, pressed && styles.appui]}
    >
      {g.pictogramme ? <PictogrammeZone nom={g.pictogramme} taille={40} /> : <Icone nom="car" taille={36} couleur={couleurs.blanc} />}
      <View style={styles.flex}>
        <Text style={styles.zoneCode}>{zone.code}</Text>
        <Text style={styles.zoneNom} numberOfLines={2}>
          {nomPictogramme(g.pictogramme)}
        </Text>
      </View>
      {actif ? <Icone nom="checkmark-circle" taille={28} couleur={couleurs.jaune} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { ...texte.corps, fontFamily: police, fontSize: 17 },
  etape: { ...texte.sousTitre, marginTop: espace.s },
  petit: { ...texte.petit },
  libelle: { ...texte.libelle, marginBottom: espace.xs },
  appui: { opacity: 0.75 },
  lignePonts: { flexDirection: 'row', gap: espace.m },
  tuilePont: {
    flex: 1,
    minHeight: 88,
    borderRadius: rayons.m,
    backgroundColor: couleurs.blanc,
    borderWidth: 2,
    borderColor: couleurs.grisBleu,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tuilePontActive: { backgroundColor: couleurs.marine, borderColor: couleurs.marine },
  pontLibelle: { fontFamily: police, fontSize: 15, fontWeight: '600', color: couleurs.marine },
  pontNumero: { fontFamily: police, fontSize: 34, fontWeight: '800', color: couleurs.marine },
  pontTexteActif: { color: couleurs.blanc },
  grilleZones: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.m },
  tuileZone: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 84,
    borderRadius: rayons.m,
    padding: espace.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    borderWidth: 4,
    borderColor: 'transparent',
  },
  tuileZoneActive: { borderColor: couleurs.jaune },
  zoneCode: { fontFamily: police, fontSize: 28, fontWeight: '800', color: couleurs.blanc },
  zoneNom: { fontFamily: police, fontSize: 14, fontWeight: '600', color: couleurs.blanc },
  lignePhotos: { flexDirection: 'row', gap: espace.m },
  apercu: { gap: espace.m },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: rayons.m, backgroundColor: couleurs.grisBleu },
  note: {
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.m,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    padding: espace.m,
    minHeight: 88,
    fontFamily: police, fontSize: 16,
    color: couleurs.texte,
    textAlignVertical: 'top',
  },
  memo: { borderRadius: rayons.l, padding: espace.xl, flexDirection: 'row', alignItems: 'center', gap: espace.l },
  memoCode: { fontFamily: police, fontSize: 56, fontWeight: '900', color: couleurs.blanc, lineHeight: 60 },
  memoDetail: { fontFamily: police, fontSize: 18, fontWeight: '600', color: couleurs.blanc },
});
