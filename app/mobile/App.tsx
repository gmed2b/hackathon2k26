import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ComponentType, type Ref } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView as WebViewNatif, type WebViewMessageEvent } from 'react-native-webview';
import type { IOSWebViewProps } from 'react-native-webview/lib/WebViewTypes';

import CapteursBord, {
  CapteursBordView,
  GuidageARView,
  type EtatSuiviAR,
  type MessagePont,
  type PositionAR,
} from './modules/capteurs-bord';
import { MODULE_WEB_HTML } from './src/web/module-web';

/**
 * App hôte de démonstration. Elle joue le rôle de l'app mobile existante de la compagnie :
 * une WebView qui affiche le module « navire interactif », et un module natif qui lui
 * transmet les capteurs (contrat : docs/contrat-pont-natif.md).
 *
 * Le module web est embarqué dans l'app (fonctionne sans réseau). Pour développer,
 * EXPO_PUBLIC_MODULE_WEB_URL=http://<ip-du-mac>:5180 charge le serveur Vite à la place.
 */
const URL_DEV = process.env.EXPO_PUBLIC_MODULE_WEB_URL;

// Les types publiés croisent les props iOS, Android et Windows, ce qui les rend inutilisables
// avec TypeScript récent. L'app de démo ne vise qu'iOS : on garde les props iOS.
const WebView = WebViewNatif as unknown as ComponentType<IOSWebViewProps & { ref?: Ref<WebViewNatif> }>;
const VERSION = '0.1.0';

/** Consigne de guidage calculée par le module web (itinéraire), affichée en haut de l'écran AR. */
type Consigne = { type?: string; distance?: string; texte: string; meta?: string };

export default function App() {
  useKeepAwake();
  const web = useRef<WebViewNatif>(null);
  const pret = useRef(false);
  const capacites = useRef<string[]>([]);
  const scanOuvert = useRef(false);
  const [scan, setScan] = useState(false);
  // Guidage en réalité augmentée : ouvert par le module web (message « ouvrir-ar »)
  const [guidage, setGuidage] = useState<string | null>(null);
  const guidageOuvert = useRef(false);
  const [estimation, setEstimation] = useState('');
  const [consigne, setConsigne] = useState<Consigne | null>(null);
  const [suivi, setSuivi] = useState<EtatSuiviAR>({ etat: 'normal' });
  const [position, setPosition] = useState<PositionAR | null>(null);
  const [annonce, setAnnonce] = useState<string | null>(null);

  const envoyer = useCallback((messages: MessagePont[]) => {
    if (!pret.current || messages.length === 0) return;
    web.current?.injectJavaScript(`window.cfNavPont&&window.cfNavPont.recevoir(${JSON.stringify(messages)});true;`);
  }, []);

  const fermerScan = useCallback(() => {
    if (!scanOuvert.current) return;
    scanOuvert.current = false;
    setScan(false);
    CapteursBord.scannerQr(false).catch(() => {});
  }, []);

  const ouvrirScan = useCallback(() => {
    scanOuvert.current = true;
    setScan(true);
    CapteursBord.scannerQr(true).catch(() => {});
  }, []);

  const fermerGuidage = useCallback(() => {
    guidageOuvert.current = false;
    setGuidage(null);
    setPosition(null);
    setConsigne(null);
    envoyer([{ t: 'ar-ferme' }]);
  }, [envoyer]);

  useEffect(() => {
    if (!annonce) return;
    const minuterie = setTimeout(() => setAnnonce(null), 2800);
    return () => clearTimeout(minuterie);
  }, [annonce]);

  useEffect(() => {
    try {
      capacites.current = CapteursBord.capacites();
    } catch {
      capacites.current = [];
    }
    const abonnement = CapteursBord.addListener('onMesures', ({ messages }) => {
      envoyer(messages);
      if (messages.some((m) => m.t === 'qr')) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        fermerScan();
      }
    });
    return () => {
      abonnement.remove();
      CapteursBord.arreter().catch(() => {});
    };
  }, [envoyer, fermerScan]);

  const surMessage = useCallback(
    (e: WebViewMessageEvent) => {
      let m: MessagePont;
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      switch (m.t) {
        case 'pret':
          pret.current = true;
          envoyer([{ t: 'bonjour', hote: 'app-ios', version: VERSION, capacites: [...capacites.current, 'haptique', 'voix'] }]);
          break;
        case 'demarrer':
          CapteursBord.demarrer({ ar: !!m.ar, foule: !!m.foule, balises: !!m.balises }).catch((err) =>
            envoyer([{ t: 'erreur', message: `Capteurs indisponibles : ${String(err)}` }]),
          );
          break;
        case 'arreter':
          CapteursBord.arreter().catch(() => {});
          break;
        case 'scanner-qr':
          ouvrirScan();
          break;
        case 'zone':
          if (typeof m.zone === 'string') CapteursBord.definirZone(m.zone);
          break;
        case 'haptique':
          if (m.style === 'arrivee' || m.style === 'etage') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          else Haptics.impactAsync(m.style === 'virage' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          break;
        case 'ouvrir-ar':
          // Ouvre l'écran AR, ou remplace son tracé s'il est déjà ouvert (itinéraire recalculé)
          if (m.donnees && typeof m.donnees === 'object') {
            if (!guidageOuvert.current) {
              setEstimation('');
              setConsigne(null);
              setPosition(null);
            }
            guidageOuvert.current = true;
            setGuidage(JSON.stringify(m.donnees));
          }
          break;
        case 'estimation':
          setEstimation(JSON.stringify(m));
          break;
        case 'consigne':
          if (typeof m.texte === 'string') setConsigne(m as unknown as Consigne);
          break;
        case 'fermer-ar':
          guidageOuvert.current = false;
          setGuidage(null);
          break;
        case 'parler':
          if (typeof m.texte === 'string') {
            Speech.stop();
            Speech.speak(m.texte, { language: 'fr-FR' });
          }
          break;
      }
    },
    [envoyer, ouvrirScan],
  );

  return (
    <View style={styles.racine}>
      <StatusBar style="light" />
      <WebView
        ref={web}
        style={styles.web}
        source={URL_DEV ? { uri: URL_DEV } : { html: MODULE_WEB_HTML, baseUrl: 'https://module.local/' }}
        originWhitelist={['*']}
        onMessage={surMessage}
        onLoadStart={() => (pret.current = false)}
        onContentProcessDidTerminate={() => web.current?.reload()}
        javaScriptEnabled
        allowsInlineMediaPlayback
        bounces={false}
        scrollEnabled={false}
        contentInsetAdjustmentBehavior="never"
        webviewDebuggingEnabled={__DEV__}
      />
      <Modal visible={guidage !== null} animationType="fade" presentationStyle="fullScreen" onRequestClose={fermerGuidage}>
        {guidage !== null && (
          <View style={styles.ar}>
            <GuidageARView
              style={StyleSheet.absoluteFill}
              donnees={guidage}
              estimation={estimation}
              margeBas={150}
              onPosition={(e) => {
                setPosition(e.nativeEvent);
                envoyer([{ t: 'position-ar', ...e.nativeEvent }]);
              }}
              onEtat={(e) => setSuivi(e.nativeEvent)}
              onRepere={(e) => setAnnonce(`Position recalée sur le panneau ${e.nativeEvent.id}`)}
            />
            <View style={styles.bandeau} accessibilityLiveRegion="polite">
              {consigne?.distance ? <Text style={styles.bandeauDistance}>{consigne.distance}</Text> : null}
              <Text style={styles.bandeauTexte}>{consigne?.texte ?? 'Suivez les flèches au sol'}</Text>
              {consigne?.meta ? <Text style={styles.bandeauMeta}>{consigne.meta}</Text> : null}
            </View>
            {annonce ? <Text style={styles.annonce}>{annonce}</Text> : null}
            <View style={styles.basAr}>
              <Text style={styles.etatAr}>{texteEtat(suivi, position)}</Text>
              <Pressable style={styles.boutonAr} onPress={fermerGuidage} accessibilityRole="button">
                <Text style={styles.boutonArTexte}>Revenir au plan</Text>
              </Pressable>
            </View>
          </View>
        )}
      </Modal>
      <Modal visible={scan} animationType="slide" presentationStyle="fullScreen" onRequestClose={fermerScan}>
        <View style={styles.scan}>
          <CapteursBordView style={StyleSheet.absoluteFill} />
          <View style={styles.cadre} />
          <Text style={styles.aide}>Visez le QR code du panneau le plus proche</Text>
          <Pressable style={styles.annuler} onPress={fermerScan} accessibilityRole="button">
            <Text style={styles.annulerTexte}>Annuler</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

/** Ce que l'on sait de sa position, en mots simples, sous l'image de la caméra. */
function texteEtat(suivi: EtatSuiviAR, p: PositionAR | null): string {
  if (suivi.etat === 'indisponible') return 'La réalité augmentée n’est pas disponible. Revenez au plan pour continuer.';
  if (suivi.etat === 'limite') {
    return suivi.raison === 'pas assez de détails visibles'
      ? 'Visez le sol ou les murs : la caméra manque de repères.'
      : 'Bougez le téléphone lentement, la caméra se repère.';
  }
  if (!p) return 'Scannez le QR code d’un panneau « Vous êtes ici » pour démarrer.';
  if (!p.fleches) {
    return p.precisionCap > 25
      ? 'Marchez quelques pas, ou visez un QR code, pour orienter les flèches.'
      : 'Position encore imprécise : visez un QR code pour la préciser.';
  }
  const m = Math.max(1, Math.round(2 * p.precision));
  return p.source === 'qr' ? `Position précise grâce au QR code (± ${m} m)` : `Position estimée (± ${m} m) : un QR code la rendra précise`;
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: '#F5F6FB' },
  web: { flex: 1, backgroundColor: '#F5F6FB' },
  scan: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  cadre: { width: 240, height: 240, borderWidth: 4, borderColor: '#FFED00', borderRadius: 24 },
  aide: {
    position: 'absolute',
    top: 90,
    left: 24,
    right: 24,
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  annuler: { position: 'absolute', bottom: 60, backgroundColor: '#FFED00', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 16 },
  annulerTexte: { color: '#252B6A', fontSize: 17, fontWeight: '700' },
  ar: { flex: 1, backgroundColor: '#000' },
  bandeau: {
    position: 'absolute',
    top: 64,
    left: 16,
    right: 16,
    backgroundColor: '#252B6A',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderLeftWidth: 8,
    borderLeftColor: '#FFED00',
  },
  bandeauDistance: { color: '#FFED00', fontSize: 15, fontWeight: '700', marginBottom: 2 },
  bandeauTexte: { color: '#fff', fontSize: 22, fontWeight: '700' },
  bandeauMeta: { color: '#C9CCE8', fontSize: 14, fontWeight: '500', marginTop: 6 },
  annonce: {
    position: 'absolute',
    top: 200,
    alignSelf: 'center',
    backgroundColor: '#1F7A47',
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },
  basAr: { position: 'absolute', left: 16, right: 16, bottom: 40, gap: 12 },
  etatAr: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    color: '#252B6A',
    fontSize: 15,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    overflow: 'hidden',
  },
  boutonAr: { backgroundColor: '#FFED00', paddingVertical: 16, borderRadius: 16, alignItems: 'center' },
  boutonArTexte: { color: '#252B6A', fontSize: 17, fontWeight: '700' },
});
