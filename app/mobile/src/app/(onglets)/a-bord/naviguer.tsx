import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { EnTete } from '../../../composants/EnTete';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { ecrireDemoFac } from '../../../explorer/reglages';
import { trouverRepere } from '../../../navigation/adaptateur';
import { ecouterReperes } from '../../../navigation/bus';
import { arrondirDistance, genererConsignes } from '../../../navigation/consignes';
import { lePlusProche, lieuxDeDepart, resoudre, type Cible, type ContexteDestinations } from '../../../navigation/destinations';
import { calculerItineraire, noeudLePlusProche } from '../../../navigation/itineraire';
import { ecrireDerniereArrivee, lireDerniereArrivee } from '../../../navigation/memoire';
import { niveauDe, type Plan } from '../../../navigation/modele';
import { positionSimulee } from '../../../navigation/simulation';
import { ChoixDepart } from '../../../navigation/ui/ChoixDepart';
import { BarreConsigne, ListeEtapes } from '../../../navigation/ui/PasAPas';
import { cleItineraire, useGuidage } from '../../../navigation/ui/useGuidage';
import { BoutonRond, VuePlan } from '../../../navigation/ui/VuePlan';
import { CIBLE_MIN, HAUTEUR_ACTION, couleurs, espace, ombre, police, rayons, texte } from '../../../theme';

/** SIMULATION « Rejouer le parcours » : marche à 1,4 m/s, accélérée 3 fois. Aucune mesure. */
const SIMULATION = { vitesse: 1.4, acceleration: 3, pasMs: 200 };

const estVoiture = (cle: string) => cle === 'voiture' || cle.startsWith('garage:');
const quitter = () => (router.canGoBack() ? router.back() : router.replace('/a-bord'));

/**
 * Se faire guider vers une destination, comme avec un GPS (mobile/README.md, « Le guidage ») :
 * le plan du navire en plein écran, la consigne en grand en haut, la destination et le temps restant dans un panneau
 * en bas qui se déplie sur la liste des étapes ; la réalité augmentée et la voix à portée de pouce.
 *
 * Paramètres :
 * - `vers`   : `cabine`, `cabine:7243`, `voiture`, `garage:3A-3B`, `lieu:dolce-vita`, `type:toilettes` ou l'id d'un lieu du plan ;
 * - `depuis` : départ facultatif au même format (par défaut : la dernière destination atteinte, sinon votre voiture si elle est notée).
 *
 * Plan : le navire de la réservation (paquet-navire/2 hors ligne, adapté par src/navigation/adaptateur.ts) ;
 * avec la réservation DEMO-FAC-001, le bâtiment de la fac qui joue le navire.
 * Ce plan ne reçoit pas de position mesurée (seul l'écran AR utilise le localisateur natif) : étapes à la main, QR des paliers, simulation.
 */
export default function Naviguer() {
  useKeepAwake();
  const params = useLocalSearchParams<{ vers?: string; depuis?: string }>();
  const versCle = params.vers ?? 'cabine';
  const donnees = useDonnees();

  // ——— Plan : le navire de la réservation ———
  const plan: Plan | null = donnees.navire;
  const planIntrouvable = donnees.etat === 'pret' && !plan;

  const ctx = useMemo<ContexteDestinations>(
    () => ({ cabine: donnees.cabine?.numero ?? null, garageVoiture: donnees.parking?.garageId ?? null }),
    [donnees.cabine, donnees.parking],
  );

  // ——— Réglages du trajet ———
  const [pmr, setPmr] = useState(!!donnees.reservation?.passagers.mobiliteReduite);

  // ——— Départ ———
  // Dans le bâtiment de démonstration, la voiture est au Garage 3A (la sortie de l'ascenseur du R+1).
  const voitureConnue = !!plan?.demo || !!donnees.parking;
  const departParDefaut = useMemo(() => {
    if (params.depuis) return params.depuis;
    const derniere = plan ? lireDerniereArrivee(plan.id) : null;
    if (derniere && derniere !== versCle) return derniere;
    if (voitureConnue && !estVoiture(versCle)) return 'voiture';
    if (estVoiture(versCle) && donnees.cabine) return 'cabine';
    return null;
  }, [params.depuis, plan, versCle, voitureConnue, donnees.cabine]);
  const [departChoisi, setDepartChoisi] = useState<string | null>(null);
  const [choixOuvert, setChoixOuvert] = useState(false);
  const cleDepart = departChoisi ?? departParDefaut;

  const depart = useMemo<Cible | null>(() => (plan && cleDepart ? (resoudre(plan, cleDepart, ctx)[0] ?? null) : null), [plan, cleDepart, ctx]);
  const destination = useMemo<Cible | null>(() => {
    if (!plan) return null;
    const c = resoudre(plan, versCle, ctx);
    if (c.length <= 1 || !depart) return c[0] ?? null;
    return lePlusProche(plan, depart.noeud, c, pmr);
  }, [plan, versCle, ctx, depart, pmr]);
  const memeEndroit = !!depart && !!destination && depart.noeud === destination.noeud;
  const montrerChoix = !!plan && (choixOuvert || !depart || memeEndroit);

  // Un QR scanné pendant le choix du départ devient le départ.
  useEffect(() => {
    if (!plan || !montrerChoix) return;
    return ecouterReperes((cle) => {
      const r = trouverRepere(plan, cle);
      if (!r) return false;
      setDepartChoisi(`repere:${r.id}`);
      setChoixOuvert(false);
      return true;
    });
  }, [plan, montrerChoix]);

  // ——— Itinéraire et consignes ———
  const itineraire = useMemo(
    () => (plan && depart && destination && !memeEndroit ? calculerItineraire(plan, depart.noeud, destination.noeud, { pmr }) : null),
    [plan, depart, destination, memeEndroit, pmr],
  );
  const consignes = useMemo(
    () => (plan && itineraire && destination ? genererConsignes(plan, itineraire, { nomDestination: destination.nom, nomDepart: depart?.nom }) : null),
    [plan, itineraire, destination, depart],
  );

  // ——— Guidage ; la position viendra du localisateur natif par guidage.positionner() ———
  const guidage = useGuidage({
    plan,
    itineraire,
    consignes,
    // Écart de plus de 5 m : on recalcule depuis le nœud le plus proche de la position mesurée.
    onRecalcul: (p) => {
      if (!plan || simulation) return;
      const n = noeudLePlusProche(plan, p.niveau, p);
      if (n) setDepartChoisi(`noeud:${n.id}`);
    },
  });
  const { positionner } = guidage;

  // ——— SIMULATION « Rejouer le parcours » : une position fabriquée avance le long de l'itinéraire ———
  const cleIt = cleItineraire(itineraire);
  const [sim, setSim] = useState<{ cle: string; s: number } | null>(null);
  const simulation = sim?.cle === cleIt && !!itineraire;
  const simS = simulation ? sim!.s : null;
  useEffect(() => {
    if (simS == null || !itineraire) return;
    const t = setTimeout(() => {
      positionner(positionSimulee(itineraire, simS));
      if (simS >= itineraire.longueur) return;
      const pas = (SIMULATION.vitesse * SIMULATION.acceleration * SIMULATION.pasMs) / 1000;
      setSim({ cle: cleIt, s: Math.min(itineraire.longueur, simS + pas) });
    }, SIMULATION.pasMs);
    return () => clearTimeout(t);
  }, [simS, itineraire, cleIt, positionner]);
  const arreterSimulation = () => {
    setSim(null);
    positionner(null);
  };

  // Arrivée : on retient la destination, départ du prochain trajet.
  useEffect(() => {
    if (guidage.arrive && plan) ecrireDerniereArrivee(plan.id, versCle);
  }, [guidage.arrive, plan, versCle]);

  const nomNiveau = (id: string) => (plan ? niveauDe(plan, id).nom : id);

  if (!plan || !destination || montrerChoix || !itineraire || !consignes) {
    // Avant le guidage : chargement, destination inconnue, choix du départ, pas d'itinéraire.
    return (
      <EcranPreparation>
        {plan?.demo ? (
          <Bandeau icone="school-outline" ton="demo">
            Démonstration dans le bâtiment de la fac : il joue le navire.
          </Bandeau>
        ) : null}
        {!plan ? (
          planIntrouvable ? (
            <Bandeau icone="alert-circle-outline" ton="alerte">
              Le plan du navire n’est pas encore sur ce téléphone. Ouvrez « Ma traversée » avec une connexion pour le télécharger.
            </Bandeau>
          ) : (
            <ActivityIndicator color={couleurs.marine} accessibilityLabel="Chargement du plan" />
          )
        ) : !destination ? (
          <Bandeau icone="alert-circle-outline" ton="alerte">
            {estVoiture(versCle) && !plan.demo ? 'Notez d’abord où est garée votre voiture (Retrouver ma voiture).' : 'Cette destination n’est pas sur le plan.'}
          </Bandeau>
        ) : (
          <>
            <Bloc style={styles.blocDestination}>
              <Text style={texte.libelle}>DESTINATION</Text>
              <Text style={styles.destinationTitre} accessibilityRole="header">
                {destination.nom}
              </Text>
              {destination.precision ? <Text style={texte.petit}>{destination.precision}</Text> : null}
            </Bloc>
            {montrerChoix ? (
              <ChoixDepart
                voiture={voitureConnue && !estVoiture(versCle)}
                cabine={!!donnees.cabine && !versCle.startsWith('cabine')}
                lieux={lieuxDeDepart(plan).filter((l) => l.noeud !== destination.noeud)}
                onChoisir={(cle) => {
                  setDepartChoisi(cle);
                  setChoixOuvert(false);
                }}
                onScanner={() => router.push('/a-bord/scanner')}
              />
            ) : (
              <>
                <Bandeau icone="alert-circle-outline" ton="alerte">
                  {pmr ? 'Aucun itinéraire sans marches n’est connu vers cette destination.' : 'Aucun itinéraire n’est connu vers cette destination.'}
                </Bandeau>
                {pmr ? <Bouton titre="Accepter les escaliers" variante="secondaire" onPress={() => setPmr(false)} /> : null}
              </>
            )}
          </>
        )}
      </EcranPreparation>
    );
  }

  const e = consignes.etapes[guidage.etape];
  const ouvrirRealiteAugmentee = () => {
    if (plan.demo) {
      router.push(`/a-bord/guidage-ar?vers=${encodeURIComponent(versCle)}${cleDepart ? `&depuis=${encodeURIComponent(cleDepart)}` : ''}${pmr ? '&pmr=1' : ''}` as never);
      return;
    }
    // La réalité augmentée se teste là où l'on peut marcher pendant la démonstration : le bâtiment de la fac.
    Alert.alert('Réalité augmentée', 'Le guidage en réalité augmentée se fait pour l’instant dans le bâtiment de la fac, qui joue le navire. Passer en démo fac ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Passer en démo fac', onPress: () => ecrireDemoFac(true) },
    ]);
  };

  const reste = guidage.reste;
  const minutes = reste ? Math.max(1, Math.round(reste.dureeS / 60)) : consignes.dureeMin;
  const metres = reste ? arrondirDistance(reste.distance) : consignes.distance;
  const resume = guidage.arrive ? 'Vous êtes arrivé' : `${minutes} min · ${metres} m · étape ${guidage.etape + 1} sur ${consignes.etapes.length}`;

  return (
    <EcranGuidage
      carte={(marges) => (
        <VuePlan
          plan={plan}
          itineraire={itineraire}
          consignes={consignes}
          etape={guidage.etape}
          position={guidage.position}
          abscisse={guidage.abscisse}
          marges={marges}
        />
      )}
      barre={
        <BarreConsigne
          consignes={consignes}
          etape={guidage.etape}
          suivi={guidage.suivi}
          nomNiveau={nomNiveau}
          onRepeter={guidage.repeter}
        />
      }
      mentions={[...(plan.demo ? ['Démo : la fac joue le navire'] : []), ...(simulation ? ['Simulation : position fabriquée'] : [])]}
      ronds={
        <>
          <BoutonRond
            icone={guidage.voix ? 'volume-high' : 'volume-mute'}
            libelle={guidage.voix ? 'Guidage vocal activé. Touchez pour le couper' : 'Guidage vocal coupé. Touchez pour l’activer'}
            actif={guidage.voix}
            onPress={guidage.basculerVoix}
          />
          {plan.reperes.length ? <BoutonRond icone="qr-code-outline" libelle="Scanner le QR code d’un panneau" onPress={() => router.push('/a-bord/scanner')} /> : null}
        </>
      }
      flottants={
        <>
          {simulation ? (
            <Pressable onPress={arreterSimulation} accessibilityRole="button" accessibilityLabel="Arrêter la simulation" style={({ pressed }) => [styles.pilule, styles.piluleClaire, pressed && styles.appui]}>
              <Icone nom="stop" taille={18} couleur={couleurs.marine} />
              <Text style={[styles.piluleTexte, { color: couleurs.marine }]} maxFontSizeMultiplier={1.3}>
                Arrêter la simulation
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={ouvrirRealiteAugmentee}
            accessibilityRole="button"
            accessibilityLabel="Réalité augmentée"
            accessibilityHint="Ouvre la caméra : la flèche du trajet s’affiche dans le couloir"
            style={({ pressed }) => [styles.pilule, pressed && styles.appui]}
          >
            <Icone nom="camera" taille={20} couleur={couleurs.jaune} />
            <Text style={styles.piluleTexte} maxFontSizeMultiplier={1.3}>
              Réalité augmentée
            </Text>
          </Pressable>
        </>
      }
      entete={
        <View style={styles.entete}>
          <View style={styles.ligneEntete}>
            <View style={styles.flex} accessible accessibilityLabel={`Vers ${destination.nom}. ${resume}.`}>
              <Text style={styles.destination} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                {destination.nom}
              </Text>
              <Text style={[styles.resume, guidage.arrive && { color: couleurs.succes }]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                {resume}
              </Text>
            </View>
            <Pressable onPress={quitter} accessibilityRole="button" accessibilityLabel="Quitter l’itinéraire" style={({ pressed }) => [styles.quitter, pressed && styles.appui]}>
              <Icone nom="close" taille={22} couleur={couleurs.erreur} />
              <Text style={styles.quitterTexte} maxFontSizeMultiplier={1.3}>
                Quitter
              </Text>
            </Pressable>
          </View>
          <View style={styles.ligneEntete}>
            {guidage.arrive ? (
              <Bouton titre="Terminer" icone="checkmark-circle" onPress={quitter} style={styles.flex} />
            ) : (
              <>
                <Pressable
                  onPress={guidage.precedente}
                  disabled={guidage.etape === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Étape précédente"
                  accessibilityState={{ disabled: guidage.etape === 0 }}
                  style={({ pressed }) => [styles.precedente, guidage.etape === 0 && styles.inactif, pressed && styles.appui]}
                >
                  <Icone nom="chevron-back" taille={28} couleur={couleurs.marine} />
                </Pressable>
                <Bouton titre="Étape suivante" icone="chevron-forward" iconeFin indication="Passe à l’étape suivante" onPress={guidage.suivante} style={styles.flex} />
              </>
            )}
          </View>
        </View>
      }
      libelleEtapes={`${consignes.etapes.length} étapes`}
    >
      <ListeEtapes consignes={consignes} etape={guidage.etape} nomNiveau={nomNiveau} onChoisir={guidage.aller} />

      <Text style={styles.titreSection} accessibilityRole="header">
        TRAJET
      </Text>
      <Bloc style={styles.options}>
        <LigneOption
          icone={pmr ? 'checkmark-circle' : 'accessibility-outline'}
          titre="Sans marches"
          sousTitre={pmr ? 'Ascenseurs seulement' : 'Escaliers compris'}
          role="switch"
          coche={pmr}
          onPress={() => setPmr(!pmr)}
        />
        <LigneOption icone="flag-outline" titre={`Depuis : ${depart?.nom ?? '—'}`} sousTitre="Changer de point de départ" onPress={() => setChoixOuvert(true)} />
        {!guidage.arrive ? (
          <LigneOption icone="checkmark-done-outline" titre="J’y suis" sousTitre="Terminer : vous êtes arrivé" onPress={guidage.jySuis} />
        ) : null}
        {simulation ? (
          <LigneOption icone="stop-outline" titre="Arrêter la simulation" onPress={arreterSimulation} derniere />
        ) : (
          <LigneOption
            icone="play-outline"
            titre="Rejouer le parcours"
            sousTitre="Simulation : la flèche avance seule, trois fois plus vite qu’à pied"
            onPress={() => {
              guidage.aller(0);
              setSim({ cle: cleIt, s: 0 });
            }}
            derniere
          />
        )}
      </Bloc>
      <Text style={styles.note}>
        Sans capteur, la flèche marque le début de l’étape en cours. « Rejouer le parcours » est une simulation, pas votre position.
        {e.type !== 'arrivee' && plan.reperes.length ? ' Scannez le QR code d’un palier pour valider une étape.' : ''}
      </Text>
      {plan.avertissement ? <Text style={styles.note}>{plan.avertissement}</Text> : null}
    </EcranGuidage>
  );
}

/** Écran classique (en-tête, contenu qui défile) : avant que le guidage ne commence. */
function EcranPreparation({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.racine}>
      <EnTete titre="Itinéraire" retour={{ libelle: 'À bord' }} />
      <ScrollView contentContainerStyle={[styles.contenu, { paddingBottom: insets.bottom + espace.xxl }]}>{children}</ScrollView>
    </View>
  );
}

type Marges = { haut: number; bas: number };

/**
 * L'écran du guidage, à une main : le plan en plein écran ; en haut la consigne ; à droite la voix et le QR ;
 * en bas, au-dessus du panneau, la réalité augmentée ; le panneau du bas (destination, temps restant, étape suivante)
 * se tire vers le haut, ou se touche, pour montrer toutes les étapes.
 */
function EcranGuidage({
  carte,
  barre,
  mentions,
  ronds,
  flottants,
  entete,
  libelleEtapes,
  children,
}: {
  carte: (marges: Marges) => ReactNode;
  barre: ReactNode;
  /** Ce qui est simulé, gardé visible : « Démonstration : la fac joue le navire », « Simulation ». */
  mentions: string[];
  ronds: ReactNode;
  flottants: ReactNode;
  entete: ReactNode;
  libelleEtapes: string;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height: hauteurEcran } = useWindowDimensions();
  const [hautBarre, setHautBarre] = useState(insets.top + 120);
  const [hEntete, setHEntete] = useState(HAUTEUR_ACTION * 2 + 60);
  const [ouvert, setOuvert] = useState(false);

  const hRepliee = hEntete + insets.bottom;
  // Déplié, le panneau s'arrête sous la consigne : elle reste lisible.
  const hOuvert = Math.max(hRepliee + 160, hauteurEcran - hautBarre - espace.s);
  const decalage = Math.max(0, hOuvert - hRepliee);

  const y = useRef(new Animated.Value(decalage)).current;
  const departGeste = useRef(0);
  const [sobre, setSobre] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSobre).catch(() => {});
    const abo = AccessibilityInfo.addEventListener('reduceMotionChanged', setSobre);
    return () => abo.remove();
  }, []);

  const animer = (ouvrir: boolean) => {
    const cible = ouvrir ? 0 : decalage;
    if (sobre) y.setValue(cible);
    else Animated.spring(y, { toValue: cible, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  };
  const basculer = (ouvrir: boolean) => {
    setOuvert(ouvrir);
    animer(ouvrir);
  };
  // La hauteur repliée change (taille du texte, arrivée) : le panneau se recale.
  useEffect(() => {
    animer(ouvert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decalage]);

  const geste = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderGrant: () => {
          y.stopAnimation((v) => {
            departGeste.current = v;
          });
        },
        onPanResponderMove: (_, g) => y.setValue(Math.max(0, Math.min(decalage, departGeste.current + g.dy))),
        onPanResponderRelease: (_, g) => {
          const v = departGeste.current + g.dy;
          const ouvrir = g.vy < -0.4 ? true : g.vy > 0.4 ? false : v < decalage / 2;
          setOuvert(ouvrir);
          const cible = ouvrir ? 0 : decalage;
          Animated.spring(y, { toValue: cible, useNativeDriver: true, bounciness: 0, speed: 18, velocity: g.vy }).start();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [y, decalage],
  );

  const marges = { haut: hautBarre, bas: hRepliee };

  return (
    <View style={styles.racine}>
      {carte(marges)}

      <View style={[styles.haut, { paddingTop: insets.top + espace.s }]} pointerEvents="box-none" onLayout={(ev) => setHautBarre(ev.nativeEvent.layout.height)}>
        {barre}
      </View>
      <View style={[styles.ronds, { top: hautBarre + espace.m }]} pointerEvents="box-none">
        {ronds}
      </View>
      {mentions.length ? (
        <View style={[styles.mentions, { top: hautBarre + espace.s }]} pointerEvents="none">
          {mentions.map((m) => (
            <View key={m} style={styles.mention}>
              <Text style={styles.mentionTexte} maxFontSizeMultiplier={1.3}>
                {m}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={[styles.flottants, { bottom: hRepliee + espace.m }]} pointerEvents="box-none">
        {flottants}
      </View>

      <Animated.View style={[styles.panneau, { height: hOuvert, transform: [{ translateY: y }] }]}>
        <View {...geste.panHandlers} onLayout={(ev) => setHEntete(Math.round(ev.nativeEvent.layout.height))}>
          <Pressable
            onPress={() => basculer(!ouvert)}
            accessibilityRole="button"
            accessibilityLabel={ouvert ? 'Masquer les étapes' : `Afficher les étapes, ${libelleEtapes}`}
            style={styles.poignee}
            hitSlop={{ top: 8, bottom: 0, left: 0, right: 0 }}
          >
            <View style={styles.poigneeTrait} />
          </Pressable>
          {entete}
        </View>
        <Animated.ScrollView
          style={[styles.flex, { opacity: y.interpolate({ inputRange: [0, Math.max(1, decalage)], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
          contentContainerStyle={[styles.contenuPanneau, { paddingBottom: insets.bottom + espace.xl }]}
          accessibilityElementsHidden={!ouvert}
          importantForAccessibility={ouvert ? 'auto' : 'no-hide-descendants'}
          scrollEnabled={ouvert}
        >
          {children}
        </Animated.ScrollView>
      </Animated.View>
    </View>
  );
}

function LigneOption({
  icone,
  titre,
  sousTitre,
  onPress,
  role = 'button',
  coche,
  derniere,
}: {
  icone: string;
  titre: string;
  sousTitre?: string;
  onPress: () => void;
  role?: 'button' | 'switch';
  coche?: boolean;
  derniere?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'switch' ? { checked: !!coche } : undefined}
      accessibilityLabel={sousTitre ? `${titre}, ${sousTitre}` : titre}
      style={({ pressed }) => [styles.option, !derniere && styles.optionSeparee, pressed && styles.appui]}
    >
      <View style={[styles.optionIcone, coche && styles.optionIconeCochee]}>
        <Icone nom={icone} taille={22} couleur={coche ? couleurs.blanc : couleurs.marine} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.optionTitre} maxFontSizeMultiplier={1.6}>
          {titre}
        </Text>
        {sousTitre ? (
          <Text style={styles.optionSousTitre} maxFontSizeMultiplier={1.6}>
            {sousTitre}
          </Text>
        ) : null}
      </View>
      {role === 'switch' ? (
        <View style={[styles.interrupteur, coche && styles.interrupteurActif]}>
          <View style={[styles.interrupteurRond, coche && styles.interrupteurRondActif]} />
        </View>
      ) : (
        <Icone nom="chevron-forward" taille={20} couleur={couleurs.texteSecondaire} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: couleurs.fond },
  contenu: { padding: espace.l, gap: espace.l },
  flex: { flex: 1 },
  appui: { opacity: 0.7 },
  blocDestination: { gap: espace.xs },
  destinationTitre: { ...texte.titre, fontSize: 26 },
  haut: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: espace.s },
  ronds: { position: 'absolute', right: espace.m, gap: espace.s, alignItems: 'flex-end' },
  mentions: { position: 'absolute', left: 84, right: 84, alignItems: 'center', gap: espace.xs },
  mention: { backgroundColor: couleurs.demoFond, borderRadius: rayons.m, paddingHorizontal: espace.s, paddingVertical: 3, ...ombre, shadowOpacity: 0.12 },
  mentionTexte: { fontFamily: police, fontSize: 12, fontWeight: '700', color: couleurs.demoTexte, textAlign: 'center' },
  flottants: { position: 'absolute', left: espace.m, gap: espace.s, alignItems: 'flex-start' },
  pilule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    minHeight: CIBLE_MIN + 8,
    paddingHorizontal: espace.l,
    borderRadius: rayons.pilule,
    backgroundColor: couleurs.marine,
    ...ombre,
    shadowOpacity: 0.25,
  },
  piluleClaire: { backgroundColor: couleurs.blanc },
  piluleTexte: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.blanc },
  panneau: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: couleurs.blanc,
    borderTopLeftRadius: rayons.l + 4,
    borderTopRightRadius: rayons.l + 4,
    ...ombre,
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: -2 },
  },
  poignee: { height: 22, alignItems: 'center', justifyContent: 'center' },
  poigneeTrait: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#B9BED0' },
  entete: { paddingHorizontal: espace.l, paddingBottom: espace.m, gap: espace.m },
  ligneEntete: { flexDirection: 'row', alignItems: 'center', gap: espace.m },
  destination: { fontFamily: police, fontSize: 20, fontWeight: '700', color: couleurs.marine },
  resume: { fontFamily: police, fontSize: 15, fontWeight: '600', color: couleurs.texteSecondaire, marginTop: 2 },
  quitter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: CIBLE_MIN,
    paddingHorizontal: espace.m,
    borderRadius: rayons.pilule,
    borderWidth: 2,
    borderColor: couleurs.erreur,
  },
  quitterTexte: { fontFamily: police, fontSize: 15, fontWeight: '700', color: couleurs.erreur },
  precedente: {
    width: HAUTEUR_ACTION,
    minHeight: HAUTEUR_ACTION,
    borderRadius: rayons.m,
    borderWidth: 2,
    borderColor: couleurs.marine,
    backgroundColor: couleurs.blanc,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactif: { opacity: 0.4 },
  contenuPanneau: { paddingHorizontal: espace.l, paddingTop: espace.xs, gap: espace.m },
  titreSection: { ...texte.libelle, marginTop: espace.s },
  options: { paddingVertical: 0, paddingHorizontal: 0, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: espace.m, minHeight: 60, paddingHorizontal: espace.l, paddingVertical: espace.s },
  optionSeparee: { borderBottomWidth: 1, borderBottomColor: couleurs.separateur },
  optionIcone: { width: 40, height: 40, borderRadius: rayons.s, backgroundColor: couleurs.grisBleuClair, alignItems: 'center', justifyContent: 'center' },
  optionIconeCochee: { backgroundColor: couleurs.marine },
  optionTitre: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.texte },
  optionSousTitre: { fontFamily: police, fontSize: 14, color: couleurs.texteSecondaire },
  interrupteur: { width: 52, height: 32, borderRadius: 16, backgroundColor: couleurs.bordure, padding: 3, justifyContent: 'center' },
  interrupteurActif: { backgroundColor: couleurs.succes },
  interrupteurRond: { width: 26, height: 26, borderRadius: 13, backgroundColor: couleurs.blanc },
  interrupteurRondActif: { alignSelf: 'flex-end' },
  note: { ...texte.petit },
});
