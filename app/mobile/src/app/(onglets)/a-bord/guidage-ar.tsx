import { router, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuidageARView, type EstimationGuidage, type PointGuidage } from '../../../../modules/capteurs-bord';
import {
  calculerItineraire,
  chargerPlanCf,
  genererConsignes,
  lePlusProche,
  noeudLePlusProche,
  pointDansPolygone,
  resoudre,
  suivre,
  type EtatSuivi,
  type FichierCfPlan,
  type Itineraire,
  type Plan,
} from '../../../navigation';
import { HAUTEUR_BARRE_ONGLETS, couleurs, espace, police, texte } from '../../../theme';

/**
 * Orientation des affiches QR relevée sur place, en degrés dans le repère du plan
 * (0 = vers +x, l'est du plan ; 90 = vers +y, le sud du plan) : la direction vers laquelle
 * l'affiche regarde, c'est-à-dire vers la personne qui la lit.
 * VIDE tant qu'elle n'est pas mesurée : le QR donne alors la position seule, et le cap se déduit
 * des premiers mètres de marche. Exemple : `'QR-RDC-ENTREE': -90` pour une affiche tournée vers le nord.
 */
const ORIENTATIONS_RELEVEES: Record<string, number> = {};

/** Plan de la fac (cf-plan/2) : modèle du guidage et JSON pour le localisateur natif, préparés une fois. */
let donnees: { plan: Plan; json: string } | null = null;
function donneesPlan() {
  if (!donnees) {
    const fichier = require('../../../navigation/plans/fac-demo.json') as FichierCfPlan & {
      reperes?: Record<string, unknown>[];
    };
    const reperes = (fichier.reperes ?? []).map((r) => {
      const o = ORIENTATIONS_RELEVEES[String(r.id)];
      return o === undefined ? r : { ...r, orientation_deg: o };
    });
    donnees = { plan: chargerPlanCf(fichier), json: JSON.stringify({ ...fichier, reperes }) };
  }
  return donnees;
}

/** Nœud de départ par défaut : le garage de la démo (hall d'entrée du RDC). */
function departParDefaut(plan: Plan): string | null {
  return plan.lieux.find((l) => l.categorie === 'garage')?.noeud ?? plan.lieux[0]?.noeud ?? null;
}

/** Nœud du graphe le plus proche d'une position, de préférence dans le même espace du plan. */
function noeudDeLaPosition(plan: Plan, x: number, y: number, niveau: string): string | null {
  const p = { x, y };
  const espace = plan.espaces.find((e) => e.niveau === niveau && pointDansPolygone(p, e.polygone));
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
 * - `vers`   : destination (`cabine`, `cabine:7213`, `lieu:…`, `type:toilettes`, identifiant d'un lieu du plan…),
 *              résolue par `resoudre()` de src/navigation ;
 * - `depuis` : départ facultatif au même format (par défaut le garage de la démo, le hall d'entrée).
 *
 * Plan : le bâtiment de la fac (cf-plan/2), le seul où l'on peut marcher pendant la démonstration.
 * L'itinéraire est recalculé depuis la position réelle dès que le localisateur natif est sûr de lui,
 * et quand on s'écarte de plus de 5 m de l'itinéraire.
 */
export default function GuidageAR() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { vers, depuis } = useLocalSearchParams<{ vers?: string; depuis?: string }>();
  const { plan, json } = donneesPlan();

  const departInitial = useMemo(() => {
    const d = depuis ? resoudre(plan, depuis)[0]?.noeud : null;
    return d ?? departParDefaut(plan);
  }, [plan, depuis]);
  const [depart, setDepart] = useState<string | null>(departInitial);

  const cible = useMemo(() => {
    const candidats = resoudre(plan, vers ?? 'cabine');
    if (candidats.length <= 1 || !depart) return candidats[0] ?? null;
    return lePlusProche(plan, depart, candidats, false);
  }, [plan, vers, depart]);

  const itineraire = useMemo(
    () => (depart && cible ? calculerItineraire(plan, depart, cible.noeud) : null),
    [plan, depart, cible],
  );
  const consignes = useMemo(
    () => (itineraire && cible ? genererConsignes(plan, itineraire, { nomDestination: cible.nom }) : null),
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
  const suiviRef = useRef<EtatSuivi | undefined>(undefined);
  const dejaRecale = useRef(false);
  const dernierRecalcul = useRef(0);

  const surEstimation = useCallback(
    (ev: { nativeEvent: EstimationGuidage }) => {
      const e = ev.nativeEvent;
      if (e.etat !== 'converge' || e.x == null || e.y == null || !e.niveau || !itineraire || !consignes) {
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
      const texteEtape = s.etat === 'en-route' ? (s.message ?? consignes.etapes[s.etape]?.texte ?? null) : null;
      setConsigne((c) => (c === texteEtape ? c : texteEtape));
    },
    [plan, itineraire, consignes, depart],
  );

  if (!cible || !itineraire) {
    return (
      <View style={[styles.erreur, { paddingTop: insets.top + espace.xl }]}>
        <Text style={styles.titre}>Destination introuvable</Text>
        <Text style={texte.corps}>
          {cible ? 'Aucun itinéraire ne mène à cette destination sur ce plan.' : `« ${vers ?? ''} » n'existe pas sur ce plan.`}
        </Text>
        <Text style={styles.lien} accessibilityRole="button" onPress={() => router.back()}>
          Revenir
        </Text>
      </View>
    );
  }

  return (
    <GuidageARView
      style={StyleSheet.absoluteFill}
      plan={json}
      itineraire={points}
      destination={destination}
      consigne={consigne}
      margeBas={Math.max(insets.bottom - 6, espace.m) + HAUTEUR_BARRE_ONGLETS + espace.s}
      onEstimation={surEstimation}
      onFermer={() => (router.canGoBack() ? router.back() : router.replace('/a-bord'))}
    />
  );
}

const styles = StyleSheet.create({
  erreur: { flex: 1, backgroundColor: couleurs.fond, paddingHorizontal: espace.xl, gap: espace.m },
  titre: { ...texte.titre, fontFamily: police },
  lien: { ...texte.corps, color: couleurs.marine, fontWeight: '700', textDecorationLine: 'underline', paddingVertical: espace.m },
});
