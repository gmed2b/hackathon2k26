import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, PixelRatio, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
  useTapGesture,
  useExclusiveGestures,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas, useCanvasRef, useDevice } from 'react-native-webgpu';

import { Icone } from '../composants/Icone';
import { CIBLE_MIN, HAUTEUR_BARRE_ONGLETS, couleurs, espace, ombre, police, rayons, texte } from '../theme';
import { deplacer, incliner, tournerAutour, zoomerVers } from './camera';
import { Picto } from './pictos';
import { SceneExplorateur, type Vue } from './scene';
import type { LieuExplo, NiveauExplo, SourceExplo } from './sources';

/**
 * Explorer le navire : une seule scène, trois façons de la regarder (plan-app-mobile.md §3).
 *  1. vue éclatée (ouverture) : ponts écartés, pictogrammes des lieux, votre cabine, votre voiture ;
 *  2. vue pont : toucher un pont (ou le sélecteur à droite), vue de dessus, noms selon le zoom ;
 *  3. fiche lieu : toucher un pictogramme, bouton « Y aller » vers le guidage.
 * Gestes de carte : glisser, pincer vers les doigts, tourner et incliner à deux doigts, double tap.
 */

const LARGEUR_SELECTEUR = 56;
const TAILLE_PICTO = 30;
/** En dessous de ce nombre de mètres par point d'écran, les noms des lieux s'affichent (vue pont). */
const SEUIL_NOMS = { navire: 0.34, fac: 0.16 };

type Etiquettes = { visibles: string; noms: string };

export function Explorateur({ source, niveauInitial, lieuInitial }: { source: SourceExplo; niveauInitial?: string | null; lieuInitial?: string | null }) {
  const insets = useSafeAreaInsets();
  const ref = useCanvasRef();
  const { device } = useDevice();
  const [taille, setTaille] = useState<{ l: number; h: number } | null>(null);
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [erreur, setErreur] = useState<string | null>(null);
  const [niveaux, setNiveaux] = useState<NiveauExplo[]>([]);
  const [vue, setVue] = useState<Vue>({ type: 'eclatee' });
  const [choisi, setChoisi] = useState<LieuExplo | null>(null);
  const [etiquettes, setEtiquettes] = useState<Etiquettes>({ visibles: '', noms: '' });
  const [ips, setIps] = useState(0);
  const scene = useRef<SceneExplorateur | null>(null);

  const lieux = source.lieux;
  // Positions à l'écran, mises à jour à chaque image sans repasser par React : [x, y, opacité] par lieu
  const positions = useSharedValue<number[]>([]);
  const positionsNiveaux = useSharedValue<number[]>([]);

  const margeBas = HAUTEUR_BARRE_ONGLETS + insets.bottom + espace.l;

  const surLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setTaille((t) => (t && Math.abs(t.l - width) < 1 && Math.abs(t.h - height) < 1 ? t : { l: width, h: height }));
  }, []);

  // ------------------------------------------------------------ démarrage de la scène
  useEffect(() => {
    if (!device || !taille || !ref.current) return;
    const contexte = ref.current.getContext('webgpu');
    if (!contexte) {
      setEtat('erreur');
      setErreur('WebGPU indisponible');
      return;
    }
    const s = new SceneExplorateur(contexte, device, taille.l, taille.h, PixelRatio.get());
    s.definirMarges({ haut: 8, bas: margeBas, gauche: source.id === 'navire' ? 70 : 60, droite: LARGEUR_SELECTEUR + 8 });
    scene.current = s;
    let annule = false;
    s.demarrer(source).then(
      () => {
        if (annule) return;
        setNiveaux(s.listeNiveaux);
        const lieu = lieuInitial ? source.lieux.find((l) => l.id === lieuInitial || l.id === `lieu:${lieuInitial}`) : undefined;
        const niveau = lieu?.niveau ?? niveauInitial;
        if (niveau && s.listeNiveaux.some((n) => n.id === niveau)) {
          s.definirVue({ type: 'pont', niveau }, false);
          setVue(s.vue);
        }
        if (lieu) setChoisi(lieu);
        setEtat('pret');
      },
      (e) => {
        if (annule) return;
        console.warn('Explorateur : échec du chargement', e);
        setErreur(String(e?.message ?? e));
        setEtat('erreur');
      },
    );
    return () => {
      annule = true;
      s.liberer();
      scene.current = null;
    };
    // La scène est recréée si la source ou la taille changent.
  }, [device, taille, source, ref, margeBas, niveauInitial, lieuInitial]);

  // ------------------------------------------------------------ étiquettes posées sur la scène
  useEffect(() => {
    const s = scene.current;
    if (!s || etat !== 'pret') return;
    const ancres = lieux.map((l) => ({ id: l.id, niveau: l.niveau, x: l.x, z: l.z }));
    let derniereIps = 0;
    s.apresImage = () => {
      const p = s.projeter(ancres);
      const vuePont = s.vue.type === 'pont';
      const montrerNoms = vuePont && s.metresParPoint < SEUIL_NOMS[source.id];
      const arr: number[] = new Array(p.length * 3);
      const visibles: string[] = [];
      const noms: string[] = [];
      const places: { x0: number; x1: number; y0: number; y1: number }[] = [];
      for (let i = 0; i < p.length; i++) {
        const q = p[i];
        const dansEcran = q.visible && q.x > -20 && q.x < s.ecran.largeur + 20 && q.y > -20 && q.y < s.ecran.hauteur + 20;
        arr[i * 3] = q.x;
        arr[i * 3 + 1] = q.y;
        arr[i * 3 + 2] = dansEcran ? 1 : 0;
        if (!dansEcran) continue;
        visibles.push(lieux[i].id);
        // Noms : marqueurs personnels toujours, les autres si la place est libre
        if (montrerNoms && !lieux[i].marqueur) {
          const r = { x0: q.x - 4, x1: q.x + 140, y0: q.y - 40, y1: q.y - 8 };
          if (r.x1 < s.ecran.largeur - LARGEUR_SELECTEUR && !places.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0)) {
            places.push(r);
            noms.push(lieux[i].id);
          }
        }
      }
      positions.value = arr;
      const pn = s.projeterNiveaux();
      const arrN: number[] = [];
      for (const q of pn) arrN.push(q.x, q.y, q.visible && s.vue.type === 'eclatee' ? 1 : 0);
      positionsNiveaux.value = arrN;
      const sig = { visibles: visibles.join('|'), noms: noms.join('|') };
      setEtiquettes((e) => (e.visibles === sig.visibles && e.noms === sig.noms ? e : sig));
      const maintenant = Date.now();
      if (maintenant - derniereIps > 1000) {
        derniereIps = maintenant;
        setIps(s.ips);
      }
    };
    return () => {
      s.apresImage = null;
    };
  }, [etat, lieux, positions, positionsNiveaux, source.id]);

  // ------------------------------------------------------------ actions
  const changerVue = useCallback((v: Vue) => {
    const s = scene.current;
    if (!s) return;
    s.definirVue(v);
    setVue(s.vue);
    if (v.type === 'pont') {
      const n = s.listeNiveaux.find((x) => x.id === v.niveau);
      if (n) AccessibilityInfo.announceForAccessibility(`${n.nom}, vue de dessus`);
    } else AccessibilityInfo.announceForAccessibility('Vue de tous les ponts');
  }, []);

  const ouvrirLieu = useCallback(
    (l: LieuExplo) => {
      setChoisi(l);
      const s = scene.current;
      if (s && (s.vue.type !== 'pont' || s.vue.niveau !== l.niveau)) changerVue({ type: 'pont', niveau: l.niveau });
    },
    [changerVue],
  );

  // ------------------------------------------------------------ gestes de carte
  const glisser = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    onUpdate: (e) => scene.current?.modifierEtat((c) => deplacer(c, scene.current!.ecran, e.changeX, e.changeY)),
  });
  const inclinerDeuxDoigts = usePanGesture({
    runOnJS: true,
    minPointers: 2,
    onUpdate: (e) => {
      const s = scene.current;
      if (!s) return;
      s.modifierEtat((c) => incliner(c, e.changeY, s.limites()));
    },
  });
  const pincer = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => {
      const s = scene.current;
      if (!s) return;
      const pivot = s.pointSol(e.focalX, e.focalY);
      s.modifierEtat((c) => zoomerVers(c, e.scaleChange, pivot, s.limites()));
    },
  });
  const tourner = useRotationGesture({
    runOnJS: true,
    onUpdate: (e) => {
      const s = scene.current;
      if (!s) return;
      const pivot = s.pointSol(e.anchorX, e.anchorY);
      s.modifierEtat((c) => tournerAutour(c, e.rotationChange, pivot));
    },
  });
  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    onActivate: (e) => {
      const s = scene.current;
      if (!s) return;
      const pivot = s.pointSol(e.x, e.y);
      s.modifierEtat((c) => zoomerVers(c, 2, pivot, s.limites()));
    },
  });
  const tapSimple = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      const s = scene.current;
      if (!s) return;
      if (s.vue.type === 'eclatee') {
        const n = s.niveauSous(e.x, e.y);
        if (n) changerVue({ type: 'pont', niveau: n });
      } else setChoisi(null);
    },
  });
  const taps = useExclusiveGestures(doubleTap, tapSimple);
  const gestes = useSimultaneousGestures(glisser, inclinerDeuxDoigts, pincer, tourner, taps);

  // ------------------------------------------------------------ rendu
  const visibles = useMemo(() => new Set(etiquettes.visibles.split('|')), [etiquettes.visibles]);
  const noms = useMemo(() => new Set(etiquettes.noms.split('|')), [etiquettes.noms]);
  const nomNiveau = (id: string) => niveaux.find((n) => n.id === id)?.nom ?? id;
  const niveauxHautEnBas = [...niveaux].reverse();
  const titreVue = vue.type === 'pont' ? nomNiveau(vue.niveau) : source.id === 'fac' ? 'Tous les étages' : 'Tous les ponts';

  return (
    <View style={styles.racine} onLayout={surLayout}>
      <GestureDetector gesture={gestes}>
        <View style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={`${source.titre} en 3D. ${titreVue}. Choisissez un pont dans la liste à droite ou un lieu.`}>
          <Canvas ref={ref} style={StyleSheet.absoluteFill} />
        </View>
      </GestureDetector>

      {/* Étiquettes des ponts (vue éclatée) : toucher un pont l'ouvre */}
      {etat === 'pret'
        ? niveaux.map((n, i) => (
            <EtiquetteNiveau
              key={n.id}
              index={i}
              niveau={n}
              positions={positionsNiveaux}
              actif={vue.type === 'eclatee'}
              onPress={() => changerVue({ type: 'pont', niveau: n.id })}
            />
          ))
        : null}

      {/* Pictogrammes des lieux */}
      {etat === 'pret'
        ? lieux.map((l, i) => (
            <Epingle
              key={l.id}
              index={i}
              lieu={l}
              niveau={nomNiveau(l.niveau)}
              positions={positions}
              visible={visibles.has(l.id)}
              nom={noms.has(l.id) || !!l.marqueur}
              grand={vue.type === 'pont'}
              choisi={choisi?.id === l.id}
              onPress={() => ouvrirLieu(l)}
            />
          ))
        : null}

      {/* En-tête de la vue */}
      <View style={styles.bandeau} pointerEvents="box-none">
        <View style={styles.titreVue} accessible accessibilityRole="header">
          <Text style={styles.titreVueTexte}>{titreVue}</Text>
          {source.id === 'fac' ? <Text style={styles.demo}>Démonstration dans le bâtiment de la fac</Text> : null}
        </View>
      </View>

      {/* Sélecteur de pont */}
      {niveaux.length ? (
        <View style={[styles.selecteur, { bottom: margeBas + 64 }]} accessibilityRole="tablist">
          <Pressable
            style={[styles.case, vue.type === 'eclatee' && styles.caseActive]}
            onPress={() => changerVue({ type: 'eclatee' })}
            accessibilityRole="tab"
            accessibilityState={{ selected: vue.type === 'eclatee' }}
            accessibilityLabel={source.id === 'fac' ? 'Tous les étages' : 'Tous les ponts'}
          >
            <Icone nom="layers-outline" taille={22} couleur={vue.type === 'eclatee' ? couleurs.marine : couleurs.blanc} />
          </Pressable>
          {niveauxHautEnBas.map((n) => {
            const actif = vue.type === 'pont' && vue.niveau === n.id;
            return (
              <Pressable
                key={n.id}
                style={[styles.case, actif && styles.caseActive]}
                onPress={() => changerVue({ type: 'pont', niveau: n.id })}
                accessibilityRole="tab"
                accessibilityState={{ selected: actif }}
                accessibilityLabel={n.nom}
              >
                <Text style={[styles.caseTexte, actif && styles.caseTexteActive]} maxFontSizeMultiplier={1.3}>
                  {n.court}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Recentrer */}
      {etat === 'pret' ? (
        <Pressable
          style={[styles.recentrer, { bottom: margeBas + 8 }]}
          onPress={() => scene.current?.recentrer()}
          accessibilityRole="button"
          accessibilityLabel="Recentrer la vue"
        >
          <Icone nom="locate-outline" taille={20} couleur={couleurs.marine} />
          <Text style={styles.recentrerTexte}>Recentrer</Text>
        </Pressable>
      ) : null}

      <Text style={[styles.mention, { bottom: margeBas - 18 }]} pointerEvents="none">
        {source.mention}
        {__DEV__ && ips ? `  ·  ${ips} i/s` : ''}
      </Text>

      {etat === 'chargement' ? (
        <View style={styles.centre} pointerEvents="none">
          <ActivityIndicator color={couleurs.marine} />
          <Text style={styles.chargement}>Chargement du plan…</Text>
        </View>
      ) : null}
      {etat === 'erreur' ? (
        <View style={styles.centre}>
          <Icone nom="alert-circle-outline" taille={36} couleur={couleurs.erreur} />
          <Text style={styles.chargement}>La vue 3D n’est pas disponible sur cet appareil.</Text>
          {__DEV__ && erreur ? <Text style={styles.petit}>{erreur}</Text> : null}
        </View>
      ) : null}

      {choisi ? <FicheLieu lieu={choisi} niveau={nomNiveau(choisi.niveau)} bas={margeBas} onFermer={() => setChoisi(null)} /> : null}
    </View>
  );
}

// ------------------------------------------------------------------ épingles

function Epingle({
  index,
  lieu,
  niveau,
  positions,
  visible,
  nom,
  grand,
  choisi,
  onPress,
}: {
  index: number;
  lieu: LieuExplo;
  niveau: string;
  positions: SharedValue<number[]>;
  visible: boolean;
  nom: boolean;
  grand: boolean;
  choisi: boolean;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const p = positions.value;
    const i = index * 3;
    return {
      opacity: p[i + 2] ?? 0,
      transform: [{ translateX: (p[i] ?? -999) - CIBLE_MIN / 2 }, { translateY: (p[i + 1] ?? -999) - CIBLE_MIN }],
    };
  });
  const perso = !!lieu.marqueur;
  const fond = choisi ? couleurs.jaune : perso ? couleurs.jaune : (lieu.couleur ?? couleurs.marine);
  const trait = choisi || perso ? couleurs.marine : couleurs.blanc;
  const taille = perso ? TAILLE_PICTO + 4 : grand ? TAILLE_PICTO : TAILLE_PICTO - 6;
  const libelle = `${lieu.nom}, ${niveau}, ${lieu.libelleCategorie}${lieu.approximatif ? ', position approximative' : ''}`;
  return (
    <Animated.View
      style={[styles.epingle, style, perso && { zIndex: 5 }, choisi && { zIndex: 10 }]}
      pointerEvents={visible ? 'box-none' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <Pressable onPress={onPress} style={styles.epingleCible} accessibilityRole="button" accessibilityLabel={libelle} hitSlop={4}>
        <View style={[styles.rond, { width: taille, height: taille, borderRadius: taille / 2, backgroundColor: fond }, perso && styles.rondPerso]}>
          <Picto categorie={lieu.categorie} taille={taille * 0.58} couleur={trait} />
        </View>
        <View style={[styles.queue, { backgroundColor: fond }]} />
      </Pressable>
      {nom ? (
        <View style={styles.nomBoite} pointerEvents="none">
          <View style={[styles.nom, perso && styles.nomPerso]}>
            <Text style={[styles.nomTexte, perso && styles.nomTextePerso]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {lieu.nom}
            </Text>
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}

function EtiquetteNiveau({
  index,
  niveau,
  positions,
  actif,
  onPress,
}: {
  index: number;
  niveau: NiveauExplo;
  positions: SharedValue<number[]>;
  actif: boolean;
  onPress: () => void;
}) {
  const style = useAnimatedStyle(() => {
    const p = positions.value;
    const i = index * 3;
    return {
      opacity: p[i + 2] ?? 0,
      transform: [{ translateX: Math.max(4, (p[i] ?? -999) - 84) }, { translateY: (p[i + 1] ?? -999) - CIBLE_MIN / 2 }],
    };
  });
  return (
    <Animated.View style={[styles.etiquetteNiveau, style]} pointerEvents={actif ? 'box-none' : 'none'} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Pressable onPress={onPress} style={styles.etiquetteNiveauCible} accessibilityRole="button" accessibilityLabel={niveau.nom}>
        <View style={styles.pastilleNiveau}>
          <Text style={styles.pastilleNiveauTexte} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {/^\d+$/.test(niveau.court) ? niveau.nom : niveau.court}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// ------------------------------------------------------------------ fiche

function FicheLieu({ lieu, niveau, bas, onFermer }: { lieu: LieuExplo; niveau: string; bas: number; onFermer: () => void }) {
  return (
    <View style={[styles.fiche, { bottom: bas }]} accessibilityViewIsModal={false}>
      <View style={styles.ficheTete}>
        <View style={[styles.rond, styles.ficheRond, { backgroundColor: lieu.marqueur ? couleurs.jaune : (lieu.couleur ?? couleurs.marine) }]}>
          <Picto categorie={lieu.categorie} taille={22} couleur={lieu.marqueur ? couleurs.marine : couleurs.blanc} />
        </View>
        <View style={styles.ficheTitres}>
          <Text style={styles.ficheNom} accessibilityRole="header">
            {lieu.nom}
          </Text>
          <Text style={styles.ficheSous}>
            {niveau} · {lieu.libelleCategorie}
          </Text>
        </View>
        <Pressable onPress={onFermer} style={styles.fermer} accessibilityRole="button" accessibilityLabel="Fermer la fiche">
          <Icone nom="close" taille={22} couleur={couleurs.texteSecondaire} />
        </Pressable>
      </View>
      {lieu.detail ? <Text style={styles.ficheDetail}>{lieu.detail}</Text> : null}
      {lieu.approximatif ? <Text style={styles.fichePetit}>Position approximative, d’après le plan du navire.</Text> : null}
      {lieu.vers ? (
        <Pressable
          style={styles.yAller}
          onPress={() => router.push(`/a-bord/naviguer?vers=${encodeURIComponent(lieu.vers!)}`)}
          accessibilityRole="button"
          accessibilityLabel={`Y aller : ${lieu.nom}`}
        >
          <Icone nom="navigate-outline" taille={20} couleur={couleurs.marine} />
          <Text style={styles.yAllerTexte}>Y aller</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: '#DFE3EF', overflow: 'hidden' },
  centre: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: espace.m, padding: espace.xl },
  chargement: { ...texte.corpsFort, color: couleurs.marine, textAlign: 'center' },
  petit: { ...texte.petit, textAlign: 'center' },
  bandeau: { position: 'absolute', top: espace.s, left: espace.l, right: LARGEUR_SELECTEUR + espace.l },
  titreVue: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: rayons.m, paddingHorizontal: espace.m, paddingVertical: espace.s, ...ombre },
  titreVueTexte: { ...texte.corpsFort, color: couleurs.marine },
  demo: { fontFamily: police, fontSize: 12, fontWeight: '600', color: couleurs.demoTexte, marginTop: 2 },
  selecteur: {
    position: 'absolute',
    right: espace.s,
    width: LARGEUR_SELECTEUR - 8,
    backgroundColor: couleurs.marine,
    borderRadius: rayons.l,
    paddingVertical: 4,
    alignItems: 'center',
    ...ombre,
  },
  case: { width: CIBLE_MIN, height: CIBLE_MIN, borderRadius: CIBLE_MIN / 2, alignItems: 'center', justifyContent: 'center', marginVertical: 1 },
  caseActive: { backgroundColor: couleurs.jaune },
  caseTexte: { fontFamily: police, fontSize: 15, fontWeight: '700', color: couleurs.blanc },
  caseTexteActive: { color: couleurs.marine },
  recentrer: {
    position: 'absolute',
    left: espace.l,
    minHeight: CIBLE_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    paddingHorizontal: espace.l,
    borderRadius: rayons.pilule,
    backgroundColor: couleurs.blanc,
    ...ombre,
  },
  recentrerTexte: { ...texte.corpsFort, color: couleurs.marine, fontSize: 15 },
  mention: { position: 'absolute', left: espace.l, right: espace.l, textAlign: 'center', fontFamily: police, fontSize: 10.5, color: 'rgba(37,43,106,0.6)' },
  epingle: { position: 'absolute', left: 0, top: 0, width: CIBLE_MIN, height: CIBLE_MIN, alignItems: 'center', justifyContent: 'flex-end', overflow: 'visible' },
  epingleCible: { width: CIBLE_MIN, height: CIBLE_MIN, alignItems: 'center', justifyContent: 'flex-end' },
  rond: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: couleurs.blanc, ...ombre, shadowOpacity: 0.3, shadowRadius: 4, elevation: 4 },
  rondPerso: { borderColor: couleurs.marine },
  queue: { width: 2, height: 6 },
  nomBoite: { position: 'absolute', left: CIBLE_MIN - 6, top: 2, width: 180, alignItems: 'flex-start' },
  nom: {
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.s,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 170,
    ...ombre,
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  nomPerso: { backgroundColor: couleurs.marine },
  nomTexte: { fontFamily: police, fontSize: 12.5, fontWeight: '700', color: couleurs.marine },
  nomTextePerso: { color: couleurs.blanc },
  etiquetteNiveau: { position: 'absolute', left: 0, top: 0 },
  etiquetteNiveauCible: { minHeight: CIBLE_MIN, justifyContent: 'center' },
  pastilleNiveau: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: rayons.pilule, paddingHorizontal: 10, paddingVertical: 5, ...ombre, shadowOpacity: 0.14, shadowRadius: 6 },
  pastilleNiveauTexte: { fontFamily: police, fontSize: 13, fontWeight: '700', color: couleurs.marine },
  fiche: {
    position: 'absolute',
    left: espace.s,
    right: espace.s,
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.l,
    padding: espace.l,
    gap: espace.s,
    ...ombre,
    shadowOpacity: 0.22,
    zIndex: 50,
  },
  ficheTete: { flexDirection: 'row', alignItems: 'center', gap: espace.m },
  ficheRond: { width: 40, height: 40, borderRadius: 20 },
  ficheTitres: { flex: 1 },
  ficheNom: { ...texte.sousTitre },
  ficheSous: { ...texte.petit },
  ficheDetail: { ...texte.corps },
  fichePetit: { ...texte.petit, fontSize: 12.5 },
  fermer: { width: CIBLE_MIN, height: CIBLE_MIN, alignItems: 'center', justifyContent: 'center' },
  yAller: {
    marginTop: espace.xs,
    minHeight: 48,
    borderRadius: rayons.pilule,
    backgroundColor: couleurs.jaune,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espace.s,
  },
  yAllerTexte: { ...texte.bouton, color: couleurs.marine },
});
