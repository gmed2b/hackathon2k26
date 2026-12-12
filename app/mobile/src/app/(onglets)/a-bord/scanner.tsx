import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ecran } from '../../../composants/Ecran';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { useDonnees } from '../../../donnees';
import { cleNiveauExplo, explorable } from '../../../explorer/sources';
import { niveauDe, trouverRepere } from '../../../navigation';
import { validerParRepere } from '../../../navigation/bus';
import { couleurs, espace, police, rayons, texte } from '../../../theme';

/** Contenu des QR codes de bord : cfnav://<plan>/repere/<id> (docs/reperage-ar.md, « QR codes de bord »). */
const estQrDeBord = (contenu: string) => /^cfnav:\/\/[^/]+\/repere\/[^/?#]+/i.test(contenu.trim());

/**
 * Scanner le QR code d'un panneau « Vous êtes ici » (SCAN & GO) pour se situer sur le plan.
 * Le repère est cherché dans le modèle du navire de la réservation : il donne le pont et la position.
 * Paramètre facultatif `contenu` : un contenu de QR à lire sans caméra (simulateur, lien de démonstration).
 */
export default function Scanner() {
  const { navire, cabine } = useDonnees();
  const params = useLocalSearchParams<{ contenu?: string }>();
  const [permission, demander] = useCameraPermissions();
  const [actif, setActif] = useState(false);
  const [lu, setLu] = useState<string | null>(params.contenu ?? null);
  const verrou = useRef(!!params.contenu);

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
    if (estQrDeBord(r.data) && validerParRepere(r.data.trim()) && router.canGoBack()) {
      router.back();
      return;
    }
    setLu(r.data);
  }, []);

  const recommencer = () => {
    verrou.current = false;
    setLu(null);
  };

  const repere = lu && navire ? trouverRepere(navire, lu.trim()) : null;
  const niveau = repere && navire ? niveauDe(navire, repere.niveau) : null;
  const espaceNom = repere?.nom ?? (repere?.espace && navire ? navire.espaces.find((e) => e.id === repere.espace)?.nom : null);

  return (
    <Ecran titre="Scanner un QR code" retour={{ libelle: 'À bord' }}>
      {lu ? (
        <Bloc style={styles.resultat}>
          {repere ? (
            <>
              <Text style={styles.titre} accessibilityRole="header">
                Panneau reconnu
              </Text>
              <Text style={styles.ou}>
                Vous êtes {niveau ? `au ${niveau.nom}` : ''}
                {espaceNom ? `, ${espaceNom}` : ''}.
              </Text>
              {repere.code ? <Text style={texte.petit}>Panneau {repere.code}</Text> : null}
              {cabine ? (
                <Bouton
                  titre="Aller à ma cabine depuis ici"
                  icone="navigate-outline"
                  onPress={() =>
                    router.push(`/a-bord/naviguer?vers=${encodeURIComponent(`cabine:${cabine.numero}`)}&depuis=${encodeURIComponent(`repere:${repere.id}`)}`)
                  }
                />
              ) : null}
              {explorable(navire) && navire ? (
                <Bouton
                  titre={navire.type === 'batiment' ? 'Voir cet étage en 3D' : 'Voir ce pont en 3D'}
                  variante="secondaire"
                  icone="map-outline"
                  onPress={() => router.push(`/a-bord/explorer?pont=${encodeURIComponent(cleNiveauExplo(navire, repere.niveau))}`)}
                />
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.titre} accessibilityRole="header">
                {estQrDeBord(lu) ? 'Ce panneau n’est pas sur le plan de votre navire' : 'Ce QR code n’est pas un panneau du navire'}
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
  ou: { ...texte.corps, fontFamily: police, fontSize: 19, fontWeight: '600', color: couleurs.marine },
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
