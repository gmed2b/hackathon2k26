import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarreAction } from '../../../composants/BarreAction';
import { EnTete } from '../../../composants/EnTete';
import { ecrireDemoFac } from '../../../explorer/reglages';
import { Bandeau, Bloc, Bouton } from '../../../composants/elements';
import { Icone } from '../../../composants/Icone';
import { useDonnees } from '../../../donnees';
import { CIBLE_MIN, HAUTEUR_ACTION, HAUTEUR_BARRE_ONGLETS, basBarreOnglets, couleurs, espace, police, rayons, texte } from '../../../theme';
import { trouverRepere } from '../../../navigation/adaptateur';
import { ecouterReperes } from '../../../navigation/bus';
import { genererConsignes } from '../../../navigation/consignes';
import { lePlusProche, lieuxDeDepart, resoudre, type Cible, type ContexteDestinations } from '../../../navigation/destinations';
import { calculerItineraire, noeudLePlusProche } from '../../../navigation/itineraire';
import { niveauDe, type Plan } from '../../../navigation/modele';
import { positionSimulee } from '../../../navigation/simulation';
import { ecrireDerniereArrivee, lireDerniereArrivee } from '../../../navigation/memoire';
import { ChoixDepart } from '../../../navigation/ui/ChoixDepart';
import { PasAPas } from '../../../navigation/ui/PasAPas';
import { cleItineraire, useGuidage } from '../../../navigation/ui/useGuidage';
import { VuePlan } from '../../../navigation/ui/VuePlan';

/** SIMULATION « Rejouer le parcours » : marche à 1,4 m/s, accélérée 3 fois. Aucune mesure. */
const SIMULATION = { vitesse: 1.4, acceleration: 3, pasMs: 200 };

type ModeGuidage = 'pas' | 'plan';

const estVoiture = (cle: string) => cle === 'voiture' || cle.startsWith('garage:');

/**
 * Se faire guider vers une destination, sans réalité augmentée (plan A/B/C, docs/plan-app-mobile.md § 4).
 *
 * Paramètres :
 * - `vers`   : `cabine`, `cabine:7243`, `voiture`, `garage:3A-3B`, `lieu:dolce-vita`, `type:toilettes` ou l'id d'un lieu du plan ;
 * - `depuis` : départ facultatif au même format (par défaut : la dernière destination atteinte, sinon votre voiture si elle est notée).
 *
 * Plan : le navire de la réservation (paquet-navire/2 hors ligne, adapté par src/navigation/adaptateur.ts) ;
 * avec la réservation DEMO-FAC-001, le bâtiment de la fac qui joue le navire.
 * La position viendra du localisateur natif (modules/capteurs-bord) ; en attendant : étapes à la main, QR des paliers, simulation.
 */
export default function Naviguer() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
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
  const [voix, setVoix] = useState(true);
  const [mode, setMode] = useState<ModeGuidage>('pas');
  const [geste, setGeste] = useState(false);

  // ——— Départ ———
  // Dans le bâtiment de démonstration, la voiture est au Garage 3A (le hall d'entrée).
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
    voix,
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
  // Pendant le guidage, « Précédente » / « Suivante » sont ancrées en bas (zone du pouce) : on avance en marchant,
  // téléphone dans une main, sans faire défiler. Le contenu garde la place de cette barre.
  const guidageAffiche = !!(plan && destination && !montrerChoix && itineraire && consignes);
  const [hauteurAction, setHauteurAction] = useState<number | null>(null);
  const bas = guidageAffiche
    ? (hauteurAction ?? basBarreOnglets(insets.bottom) + HAUTEUR_BARRE_ONGLETS + 2 * espace.m + HAUTEUR_ACTION) + espace.l
    : HAUTEUR_BARRE_ONGLETS + espace.xl + insets.bottom + espace.l;

  return (
    <View style={styles.racine}>
      <EnTete titre="Itinéraire" retour={{ libelle: 'À bord' }} />
      <ScrollView scrollEnabled={!geste} contentContainerStyle={[styles.contenu, { paddingBottom: bas }]}>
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
            {estVoiture(versCle) && !plan.demo
              ? 'Notez d’abord où est garée votre voiture (Retrouver ma voiture).'
              : 'Cette destination n’est pas sur le plan.'}
          </Bandeau>
        ) : (
          <>
            <EnTeteGuidage
              destination={destination}
              depart={montrerChoix ? null : depart}
              resume={consignes?.resume ?? null}
              pmr={pmr}
              onPmr={setPmr}
              voix={voix}
              onVoix={() => setVoix((v) => !v)}
              onChangerDepart={() => setChoixOuvert(true)}
            />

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
            ) : !itineraire || !consignes ? (
              <Bandeau icone="alert-circle-outline" ton="alerte">
                {pmr ? 'Aucun itinéraire sans marches n’est connu vers cette destination.' : 'Aucun itinéraire n’est connu vers cette destination.'}
              </Bandeau>
            ) : (
              <>
                <SelecteurMode
                  mode={mode}
                  onMode={setMode}
                  onRealiteAugmentee={
                    plan.demo
                      ? () =>
                          router.push(
                            `/a-bord/guidage-ar?vers=${encodeURIComponent(versCle)}${cleDepart ? `&depuis=${encodeURIComponent(cleDepart)}` : ''}${pmr ? '&pmr=1' : ''}` as never,
                          )
                      : () =>
                          // La réalité augmentée se teste là où l'on peut marcher pendant la démonstration : le bâtiment de la fac.
                          Alert.alert(
                            'Réalité augmentée',
                            'Le guidage en réalité augmentée se fait pour l’instant dans le bâtiment de la fac, qui joue le navire. Passer en démonstration fac ?',
                            [
                              { text: 'Annuler', style: 'cancel' },
                              { text: 'Passer en démo fac', onPress: () => ecrireDemoFac(true) },
                            ],
                          )
                  }
                />

                {mode === 'pas' ? (
                  <PasAPas
                    consignes={consignes}
                    etape={guidage.etape}
                    suivi={guidage.suivi}
                    nomNiveau={nomNiveau}
                    onJySuis={guidage.jySuis}
                    onScanner={plan.reperes.length ? () => router.push('/a-bord/scanner') : null}
                    onRepeter={guidage.repeter}
                  />
                ) : (
                  <View style={styles.modePlan}>
                    <EtapeCompacte
                      texte={consignes.etapes[guidage.etape].texte}
                      detail={guidage.suivi?.message ?? consignes.etapes[guidage.etape].detail}
                      numero={guidage.etape + 1}
                      total={consignes.etapes.length}
                    />
                    <VuePlan
                      plan={plan}
                      itineraire={itineraire}
                      consignes={consignes}
                      etape={guidage.etape}
                      position={guidage.position}
                      simulation={simulation}
                      onGeste={setGeste}
                    />
                    {!simulation ? (
                      <Bouton
                        titre="Rejouer le parcours"
                        icone="play-outline"
                        variante="secondaire"
                        indication="Simulation : un point avance seul le long de l’itinéraire, sans capteur"
                        onPress={() => {
                          guidage.aller(0);
                          setSim({ cle: cleIt, s: 0 });
                        }}
                      />
                    ) : (
                      <Bouton titre="Arrêter la simulation" icone="stop-outline" variante="secondaire" onPress={arreterSimulation} />
                    )}
                    <Text style={styles.note}>
                      « Rejouer le parcours » est une simulation : le point bleu avance seul, trois fois plus vite qu’à pied. Votre vraie position arrivera avec les capteurs du téléphone.
                    </Text>
                  </View>
                )}

                {plan.avertissement ? <Text style={styles.note}>{plan.avertissement}</Text> : null}
              </>
            )}
          </>
        )}
      </ScrollView>
      {guidageAffiche ? (
        <BarreAction onHauteur={setHauteurAction}>
          {guidage.arrive ? (
            <Bouton titre="Retour à bord" icone="boat" onPress={() => router.back()} style={styles.flex} />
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
              <Bouton
                titre="Étape suivante"
                icone="chevron-forward"
                iconeFin
                indication="Passe à l’étape suivante"
                onPress={guidage.suivante}
                style={styles.flex}
              />
            </>
          )}
        </BarreAction>
      ) : null}
    </View>
  );
}

function EnTeteGuidage({
  destination,
  depart,
  resume,
  pmr,
  onPmr,
  voix,
  onVoix,
  onChangerDepart,
}: {
  destination: Cible;
  depart: Cible | null;
  resume: string | null;
  pmr: boolean;
  onPmr: (v: boolean) => void;
  voix: boolean;
  onVoix: () => void;
  onChangerDepart: () => void;
}) {
  return (
    <Bloc style={styles.entete}>
      <Text style={texte.libelle}>DESTINATION</Text>
      <Text style={styles.destination} accessibilityRole="header">
        {destination.nom}
      </Text>
      {destination.precision ? <Text style={texte.petit}>{destination.precision}</Text> : null}
      {resume ? <Text style={styles.resume}>{resume}</Text> : null}
      {depart ? (
        <View style={styles.depart}>
          <Text style={[texte.corps, styles.flex]}>
            Depuis : <Text style={texte.corpsFort}>{depart.nom}</Text>
          </Text>
          <Pressable onPress={onChangerDepart} accessibilityRole="button" accessibilityLabel="Changer le point de départ" style={styles.lien}>
            <Text style={styles.lienTexte}>Changer</Text>
          </Pressable>
        </View>
      ) : null}
      {/* Deux réglages en pastilles côte à côte : l'étape du guidage remonte d'autant dans l'écran. */}
      <View style={styles.reglages}>
        <Pressable
          onPress={() => onPmr(!pmr)}
          accessibilityRole="switch"
          accessibilityState={{ checked: pmr }}
          accessibilityLabel="Itinéraire sans marches, ascenseurs seulement"
          style={({ pressed }) => [styles.pastille, pmr && styles.pastilleActive, pressed && styles.appui]}
        >
          <Icone nom={pmr ? 'checkmark-circle' : 'accessibility-outline'} taille={20} couleur={pmr ? couleurs.blanc : couleurs.marine} />
          <Text style={[styles.pastilleTexte, pmr && styles.pastilleTexteActive]} numberOfLines={2}>
            Sans marches
          </Text>
        </Pressable>
        <Pressable
          onPress={onVoix}
          accessibilityRole="switch"
          accessibilityState={{ checked: voix }}
          accessibilityLabel="Guidage vocal"
          style={({ pressed }) => [styles.pastille, voix && styles.pastilleActive, pressed && styles.appui]}
        >
          <Icone nom={voix ? 'volume-high' : 'volume-mute-outline'} taille={20} couleur={voix ? couleurs.blanc : couleurs.marine} />
          <Text style={[styles.pastilleTexte, voix && styles.pastilleTexteActive]} numberOfLines={2}>
            {voix ? 'Voix activée' : 'Voix coupée'}
          </Text>
        </Pressable>
      </View>
    </Bloc>
  );
}

function SelecteurMode({
  mode,
  onMode,
  onRealiteAugmentee,
}: {
  mode: ModeGuidage;
  onMode: (m: ModeGuidage) => void;
  /** Ouvre l'écran de réalité augmentée (plan de la fac seulement) ; absent : bouton « Bientôt ». */
  onRealiteAugmentee?: () => void;
}) {
  const onglet = (m: ModeGuidage, titre: string, icone: string) => {
    const actif = mode === m;
    return (
      <Pressable
        onPress={() => onMode(m)}
        accessibilityRole="tab"
        accessibilityState={{ selected: actif }}
        accessibilityLabel={titre}
        style={[styles.onglet, actif && styles.ongletActif]}
      >
        <Icone nom={icone} taille={22} couleur={actif ? couleurs.blanc : couleurs.marine} />
        <Text style={[styles.ongletTexte, actif && styles.ongletTexteActif]}>{titre}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.onglets} accessibilityRole="tablist">
      {onglet('pas', 'Pas à pas', 'footsteps-outline')}
      {onglet('plan', 'Plan', 'map-outline')}
      {onRealiteAugmentee ? (
        <Pressable
          onPress={onRealiteAugmentee}
          accessibilityRole="button"
          accessibilityLabel="Réalité augmentée : ouvrir la caméra"
          style={({ pressed }) => [styles.onglet, pressed && { opacity: 0.7 }]}
        >
          <Icone nom="scan-outline" taille={22} couleur={couleurs.marine} />
          <Text style={styles.ongletTexte}>Réalité augmentée</Text>
        </Pressable>
      ) : (
        <Pressable
          disabled
          accessibilityRole="tab"
          accessibilityState={{ disabled: true, selected: false }}
          accessibilityLabel="Réalité augmentée, bientôt disponible"
          style={[styles.onglet, styles.ongletInactif]}
        >
          <Icone nom="scan-outline" taille={22} couleur={couleurs.texteSecondaire} />
          <Text style={[styles.ongletTexte, { color: couleurs.texteSecondaire }]}>Réalité augmentée</Text>
          <Text style={styles.bientot}>Bientôt</Text>
        </Pressable>
      )}
    </View>
  );
}

function EtapeCompacte({ texte: t, detail, numero, total }: { texte: string; detail: string | null; numero: number; total: number }) {
  return (
    <View style={styles.compacte} accessible accessibilityLabel={`Étape ${numero} sur ${total}. ${t}. ${detail ?? ''}`} accessibilityLiveRegion="polite">
      <Text style={texte.libelle}>
        ÉTAPE {numero} SUR {total}
      </Text>
      <Text style={styles.compacteTexte}>{t}</Text>
      {detail ? <Text style={texte.corps}>{detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { flex: 1, backgroundColor: couleurs.fond },
  contenu: { padding: espace.l, gap: espace.l },
  flex: { flex: 1 },
  entete: { gap: espace.s },
  destination: { ...texte.titre, fontSize: 26 },
  resume: { ...texte.corpsFort, color: couleurs.marine },
  depart: { flexDirection: 'row', alignItems: 'center', gap: espace.s, marginTop: espace.xs },
  lien: { minHeight: CIBLE_MIN, justifyContent: 'center', paddingHorizontal: espace.s },
  lienTexte: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.marine, textDecorationLine: 'underline' },
  reglages: { flexDirection: 'row', gap: espace.s, marginTop: espace.xs },
  pastille: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    minHeight: CIBLE_MIN + 4,
    paddingHorizontal: espace.s + 2,
    paddingVertical: espace.xs,
    borderRadius: rayons.pilule,
    borderWidth: 2,
    borderColor: couleurs.marine,
    backgroundColor: couleurs.blanc,
  },
  pastilleActive: { backgroundColor: couleurs.marine },
  pastilleTexte: { flexShrink: 1, fontFamily: police, fontSize: 14, fontWeight: '700', color: couleurs.marine },
  pastilleTexteActive: { color: couleurs.blanc },
  appui: { opacity: 0.7 },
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
  onglets: { flexDirection: 'row', gap: espace.s },
  onglet: {
    flex: 1,
    minHeight: CIBLE_MIN + 20,
    borderRadius: rayons.m,
    borderWidth: 2,
    borderColor: couleurs.marine,
    backgroundColor: couleurs.blanc,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: espace.s,
    paddingHorizontal: espace.xs,
    gap: 2,
  },
  ongletActif: { backgroundColor: couleurs.marine },
  ongletInactif: { borderColor: couleurs.bordure, backgroundColor: couleurs.grisBleuClair, borderStyle: 'dashed' },
  ongletTexte: { fontFamily: police, fontSize: 14, fontWeight: '700', color: couleurs.marine, textAlign: 'center' },
  ongletTexteActif: { color: couleurs.blanc },
  bientot: { fontFamily: police, fontSize: 12, fontWeight: '600', color: couleurs.texteSecondaire },
  modePlan: { gap: espace.m },
  compacte: { backgroundColor: couleurs.blanc, borderRadius: rayons.l, padding: espace.l, gap: espace.xs, borderWidth: 2, borderColor: couleurs.grisBleu },
  compacteTexte: { fontFamily: police, fontSize: 22, fontWeight: '700', color: couleurs.marine },
  note: { ...texte.petit },
});
