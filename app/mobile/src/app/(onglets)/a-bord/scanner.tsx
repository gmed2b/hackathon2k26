import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { validerParRepere } from '../../../navigation/bus';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { couleurs, espace, police, rayons, texte } from '../../../theme';

/** Contenu des QR codes de bord : cfnav://<plan>/repere/<id> (docs/contrat-pont-natif.md). */
function lireRepere(contenu: string): { plan: string; id: string } | null {
  const m = /^cfnav:\/\/([^/]+)\/repere\/([^/?#]+)/i.exec(contenu.trim());
  return m ? { plan: decodeURIComponent(m[1]), id: decodeURIComponent(m[2]) } : null;
}

/** Scanner le QR code d'un panneau « Vous êtes ici » (SCAN & GO) pour se situer sur le plan. */
export default function Scanner() {
  const [permission, demander] = useCameraPermissions();
  const [actif, setActif] = useState(false);
  const [lu, setLu] = useState<string | null>(null);
  const verrou = useRef(false);

  // Une seule caméra à la fois : on l'éteint dès que l'écran n'est plus affiché.
  useFocusEffect(
    useCallback(() => {
      setActif(true);
      return () => setActif(false);
    }, []),
  );

  const surLecture = useCallback((r: BarcodeScanningResult) => {
    if (verrou.current) return;
    verrou.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Un guidage en cours valide l'étape (ou prend le panneau comme départ) : on y revient tout de suite.
    const repere = lireRepere(r.data);
    if (repere && validerParRepere(repere.id) && router.canGoBack()) {
      router.back();
      return;
    }
    setLu(r.data);
  }, []);

  const recommencer = () => {
    verrou.current = false;
    setLu(null);
  };

  const repere = lu ? lireRepere(lu) : null;

  return (
    <Ecran titre="Scanner un QR code" retour={{ libelle: 'À bord' }}>
      {lu ? (
        <Bloc style={styles.resultat}>
          {repere ? (
            <>
              <Text style={styles.titre} accessibilityRole="header">
                Panneau reconnu
              </Text>
              <Text style={texte.corps}>Repère : {repere.id}</Text>
              <Bouton
                titre="Voir où je suis"
                icone="map-outline"
                onPress={() => router.push(`/a-bord/explorer?repere=${encodeURIComponent(repere.id)}`)}
              />
            </>
          ) : (
            <>
              <Text style={styles.titre} accessibilityRole="header">
                Ce QR code n’est pas un panneau du navire
              </Text>
              <Text style={styles.contenu} selectable>
                {lu}
              </Text>
            </>
          )}
          <Bouton titre="Scanner un autre QR code" variante="secondaire" icone="qr-code-outline" onPress={recommencer} />
        </Bloc>
      ) : !permission ? null : !permission.granted ? (
        <Bloc style={styles.resultat}>
          <Text style={texte.corps}>Pour lire les QR codes des panneaux, l’app a besoin de l’appareil photo.</Text>
          <Bouton titre="Autoriser l’appareil photo" icone="camera-outline" onPress={demander} />
        </Bloc>
      ) : (
        <>
          <View style={styles.camera} accessible accessibilityLabel="Image de l’appareil photo, visez le QR code du panneau">
            {actif ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={surLecture}
              />
            ) : null}
            <View style={styles.cadre} pointerEvents="none" />
          </View>
          <Text style={styles.aide}>Visez le QR code « SCAN & GO » du panneau le plus proche, en général près des escaliers.</Text>
          <Bandeau icone="information-circle-outline">
            Sur le simulateur iOS, il n’y a pas d’appareil photo : l’image reste noire.
          </Bandeau>
        </>
      )}
    </Ecran>
  );
}

const styles = StyleSheet.create({
  resultat: { gap: espace.m },
  titre: { ...texte.sousTitre, fontFamily: police, fontSize: 20 },
  contenu: { ...texte.petit, fontFamily: 'Menlo' },
  camera: {
    height: 360,
    borderRadius: rayons.l,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadre: { width: 220, height: 220, borderWidth: 4, borderColor: couleurs.jaune, borderRadius: rayons.l },
  aide: { ...texte.corps, textAlign: 'center' },
});
