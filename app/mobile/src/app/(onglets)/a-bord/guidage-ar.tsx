import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuidageARView, type EstimationGuidage, type PointGuidage } from '../../../../modules/capteurs-bord';
import { useDonnees } from '../../../donnees';
import {
  calculerItineraire,
  exporterPlanLocalisation,
  genererConsignes,
  lePlusProche,
  noeudLePlusProche,
  pointDansEspace,
  resoudre,
  suivre,
  type EtatSuivi,
  type Itineraire,
  type Plan,
} from '../../../navigation';
import { Icone } from '../../../composants/Icone';
import { useLecteurEcran } from '../../../navigation/ui/useGuidage';
import { parler, taire, useVoix } from '../../../navigation/voix';
import { CIBLE_MIN, couleurs, espace, ombre, police, rayons, texte } from '../../../theme';

/** Hauteur de la bande du bas (voix, retour au plan), posée sur la vue de réalité augmentée. */
const HAUTEUR_BANDE = 52;

/**
 * Orientation des affiches QR relevée sur place, en degrés dans le repère du guidage
 * (0 = vers +x ; 90 = vers +y, le sud du plan de la fac) : la direction vers laquelle l'affiche regarde,
 * c'est-à-dire vers la personne qui la lit. Clé : identifiant du repère, complet ou court (« QR-RDC-ENTREE »).
 * VIDE tant qu'elle n'est pas mesurée (le modèle la laisse à null) : le QR donne alors la position seule,
 * et le cap se déduit des premiers mètres de marche. Exemple : `'QR-RDC-ENTREE': -90` pour une affiche tournée vers le nord.
 */
const ORIENTATIONS_RELEVEES: Record<string, number> = {};

/** JSON du plan pour le localisateur natif, préparé une fois par version du modèle. */
const jsonParPlan = new WeakMap<Plan, string>();
function jsonLocalisation(plan: Plan): string {
  let j = jsonParPlan.get(plan);
  if (!j) {
    j = exporterPlanLocalisation(plan, ORIENTATIONS_RELEVEES);
    jsonParPlan.set(plan, j);
  }
  return j;
}

/** Nœud du graphe le plus proche d'une position, de préférence dans le même espace du plan. */
function noeudDeLaPosition(plan: Plan, x: number, y: number, niveau: string): string | null {
  const p = { x, y };
  const espace = plan.espaces.find((e) => e.niveau === niveau && pointDansEspace(p, e));
  const memeEspace = espace ? noeudLePlusProche(plan, niveau, p, (n) => n.espace === espace.id) : null;
  return (memeEspace ?? noeudLePlusProche(plan, niveau, p))?.id ?? null;
}

function pointsDe(it: Itineraire): PointGuidage[] {
  if (!it.troncons.length) return [{ x: it.cible.x, y: it.cible.y, niveau: it.cible.niveau }];
  const t0 = it.troncons[0].de;
  return [{ x: t0.x, y: t0.y, niveau: t0.niveau }, ...it.troncons.map((t) => ({ x: t.a.x, y: t.a.y, niveau: t.a.niveau }))];
}

/**
 * Guidage en réalité augmentée vers une destination : `/a-bord/guidage-ar?vers=cabine:7213`.
 *
 * - `vers`   : destination (`cabine`, `cabine:7213`, `lieu:…`, `type:toilettes`, `repere:…`…),
 *              résolue par `resoudre()` de src/navigation ;
 * - `depuis` : départ facultatif au même format (par défaut votre voiture : le Garage 3A, sortie de l'ascenseur du R+1 de la fac) ;
 * - `pmr=1`  : itinéraire sans marches.
 *
 * Plan : le navire de la réservation (paquet-navire/2), exporté pour le localisateur natif
 * (cloisons déduites des espaces). Avec DEMO-FAC-001, le bâtiment de la fac, où l'on peut marcher.
 * L'itinéraire est recalculé depuis la position réelle dès que le localisateur natif est sûr de lui,
 * et quand on s'écarte de plus de 5 m de l'itinéraire.
 *
 * La voix dit chaque nouvelle consigne, avec le même réglage que sur le plan (src/navigation/voix.ts) ;
 * avec VoiceOver, c'est VoiceOver qui l'annonce.
 */
export default function GuidageAR() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const donnees = useDonnees();
  const { vers, depuis, pmr: pmrParam } = useLocalSearchParams<{ vers?: string; depuis?: string; pmr?: string }>();
  const pmr = pmrParam === '1';
  const plan = donnees.navire;
  const json = useMemo(() => (plan ? jsonLocalisation(plan) : null), [plan]);
  const ctx = useMemo(
    () => ({ cabine: donnees.cabine?.numero ?? null, garageVoiture: donnees.parking?.garageId ?? null }),
    [donnees.cabine, donnees.parking],
  );

  const departInitial = useMemo(() => {
    if (!plan) return null;
    return resoudre(plan, depuis ?? 'voiture', ctx)[0]?.noeud ?? resoudre(plan, 'type:garage', ctx)[0]?.noeud ?? null;
  }, [plan, depuis, ctx]);
  const [depart, setDepart] = useState<string | null>(departInitial);

  const cible = useMemo(() => {
    if (!plan) return null;
    const candidats = resoudre(plan, vers ?? 'cabine', ctx);
    if (candidats.length <= 1 || !depart) return candidats[0] ?? null;
    return lePlusProche(plan, depart, candidats, pmr);
  }, [plan, vers, ctx, depart, pmr]);

  const itineraire = useMemo(
    () => (plan && depart && cible ? calculerItineraire(plan, depart, cible.noeud, { pmr }) : null),
    [plan, depart, cible, pmr],
  );
  const consignes = useMemo(
    () => (plan && itineraire && cible ? genererConsignes(plan, itineraire, { nomDestination: cible.nom }) : null),
    [plan, itineraire, cible],
  );
  const points = useMemo(() => (itineraire ? pointsDe(itineraire) : []), [itineraire]);
  const destination = useMemo(
    () =>
      itineraire && cible
        ? {
            nom: cible.nom,
            x: itineraire.cible.x,
            y: itineraire.cible.y,
            niveau: itineraire.cible.niveau,
            porte: itineraire.porteCible ? { x: itineraire.porteCible.porte.milieu.x, y: itineraire.porteCible.porte.milieu.y } : null,
          }
        : null,
    [itineraire, cible],
  );

  const [consigne, setConsigne] = useState<string | null>(null);
  // Phrase à dire : la consigne de l'étape en entier, le message du suivi (« Vous avez dépassé… »), ou l'arrivée.
  const [parole, setParole] = useState<string | null>(null);
  const [voix, setVoix] = useVoix();
  const lecteur = useLecteurEcran();
  useEffect(() => {
    if (!parole) return;
    if (lecteur) AccessibilityInfo.announceForAccessibility(parole);
    else if (voix) parler(parole);
    // On ne redit pas la consigne quand seule la voix change : le bouton s'en charge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parole]);
  useEffect(() => () => taire(), []);
  const suiviRef = useRef<EtatSuivi | undefined>(undefined);
  const dejaRecale = useRef(false);
  const dernierRecalcul = useRef(0);

  const surEstimation = useCallback(
    (ev: { nativeEvent: EstimationGuidage }) => {
      const e = ev.nativeEvent;
      if (e.etat !== 'converge' || e.x == null || e.y == null || !e.niveau || !plan || !itineraire || !consignes) {
        setConsigne((c) => (c === null ? c : null));
        return;
      }
      const pos = { x: e.x, y: e.y, niveau: e.niveau, cap: e.cap ?? null, incertitude: e.rayon ?? null };
      const s = suivre(itineraire, consignes, pos, suiviRef.current);
      suiviRef.current = { abscisse: s.abscisse, etape: s.etape };
      // Première position sûre loin du départ supposé, ou écart de plus de 5 m : on repart d'ici.
      const maintenant = Date.now();
      if ((!dejaRecale.current && s.ecart > 3) || (s.recalculer && maintenant - dernierRecalcul.current > 4000)) {
        dejaRecale.current = true;
        dernierRecalcul.current = maintenant;
        const n = noeudDeLaPosition(plan, e.x, e.y, e.niveau);
        if (n && n !== depart) {
          suiviRef.current = undefined;
          setDepart(n);
          return;
        }
      }
      dejaRecale.current = true;
      const etape = consignes.etapes[s.etape];
      const texteEtape = s.etat === 'en-route' ? (s.message ?? etape?.texte ?? null) : null;
      setConsigne((c) => (c === texteEtape ? c : texteEtape));
      const dire = s.etat === 'en-route' ? (s.message ?? etape?.annonce ?? null) : s.etat === 'arrive' ? (consignes.etapes[consignes.etapes.length - 1]?.annonce ?? s.message) : s.message;
      setParole((p) => (p === dire ? p : dire));
    },
    [plan, itineraire, consignes, depart],
  );

  if (!plan || !json || !cible || !itineraire) {
    return (
      <View style={[styles.erreur, { paddingTop: insets.top + espace.xl }]}>
        <Text style={styles.titre}>Destination introuvable</Text>
        <Text style={texte.corps}>
          {!plan
            ? 'Le plan du navire n’est pas encore sur ce téléphone.'
            : cible
              ? 'Aucun itinéraire ne mène à cette destination sur ce plan.'
              : `« ${vers ?? ''} » n’existe pas sur ce plan.`}
        </Text>
        <Text style={styles.lien} accessibilityRole="button" onPress={() => router.back()}>
          Revenir
        </Text>
      </View>
    );
  }

  const basBande = Math.max(insets.bottom, espace.m);
  const fermer = () => (router.canGoBack() ? router.back() : router.replace('/a-bord'));
  const basculerVoix = () => {
    const active = !voix;
    setVoix(active);
    if (active && parole && !lecteur) parler(parole);
  };

  return (
    <View style={styles.racine}>
      <GuidageARView
        style={StyleSheet.absoluteFill}
        plan={json}
        itineraire={points}
        destination={destination}
        consigne={consigne}
        margeBas={basBande + HAUTEUR_BANDE + espace.s}
        onEstimation={surEstimation}
        onFermer={fermer}
      />
      <View style={[styles.bande, { bottom: basBande }]} pointerEvents="box-none">
        <Pressable
          onPress={basculerVoix}
          accessibilityRole="switch"
          accessibilityState={{ checked: voix }}
          accessibilityLabel="Guidage vocal"
          style={({ pressed }) => [styles.pilule, voix && styles.piluleActive, pressed && styles.appui]}
        >
          <Icone nom={voix ? 'volume-high' : 'volume-mute'} taille={22} couleur={voix ? couleurs.blanc : couleurs.marine} />
          <Text style={[styles.piluleTexte, voix && styles.piluleTexteActive]} maxFontSizeMultiplier={1.3}>
            {voix ? 'Voix activée' : 'Voix coupée'}
          </Text>
        </Pressable>
        <Pressable onPress={fermer} accessibilityRole="button" accessibilityLabel="Revenir au plan" style={({ pressed }) => [styles.pilule, pressed && styles.appui]}>
          <Icone nom="map" taille={22} couleur={couleurs.marine} />
          <Text style={styles.piluleTexte} maxFontSizeMultiplier={1.3}>
            Plan
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: '#000' },
  bande: { position: 'absolute', left: espace.m, right: espace.m, flexDirection: 'row', gap: espace.s },
  pilule: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espace.s,
    minHeight: Math.max(CIBLE_MIN, HAUTEUR_BANDE),
    borderRadius: rayons.pilule,
    backgroundColor: couleurs.blanc,
    ...ombre,
    shadowOpacity: 0.25,
  },
  piluleActive: { backgroundColor: couleurs.marine },
  piluleTexte: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.marine },
  piluleTexteActive: { color: couleurs.blanc },
  appui: { opacity: 0.7 },
  erreur: { flex: 1, backgroundColor: couleurs.fond, paddingHorizontal: espace.xl, gap: espace.m },
  titre: { ...texte.titre, fontFamily: police },
  lien: { ...texte.corps, color: couleurs.marine, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: espace.m },
});
