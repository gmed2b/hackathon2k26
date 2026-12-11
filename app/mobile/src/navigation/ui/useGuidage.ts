import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ecouterReperes } from '../bus';
import type { Consignes, Etape } from '../consignes';
import type { Itineraire } from '../itineraire';
import type { Plan } from '../modele';
import { etapePourRepere, restant, suivre, type EtatSuivi, type Position, type Suivi } from '../progression';
import { parler, taire, useVoix } from '../voix';

/** Le lecteur d'écran est-il actif ? (VoiceOver, TalkBack) */
export function useLecteurEcran(): boolean {
  const [actif, setActif] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setActif).catch(() => {});
    const abo = AccessibilityInfo.addEventListener('screenReaderChanged', setActif);
    return () => abo.remove();
  }, []);
  return actif;
}

/** Vibration propre à chaque type d'étape : deux temps différents pour gauche et droite (comme l'Apple Watch). */
function vibrer(e: Etape) {
  const I = Haptics.ImpactFeedbackStyle;
  const deux = (a: Haptics.ImpactFeedbackStyle, b: Haptics.ImpactFeedbackStyle) => {
    Haptics.impactAsync(a).catch(() => {});
    setTimeout(() => Haptics.impactAsync(b).catch(() => {}), 140);
  };
  if (e.type === 'arrivee') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (e.picto.includes('gauche')) deux(I.Light, I.Heavy);
  else if (e.picto.includes('droite')) deux(I.Heavy, I.Light);
  else Haptics.impactAsync(I.Medium).catch(() => {});
}

/** Identité d'un itinéraire : quand elle change, le guidage repart de la première étape. */
export const cleItineraire = (it: Itineraire | null) => (it ? `${it.planId}|${it.depart}|${it.arrivee}|${it.pmr ? 'pmr' : ''}` : '');

type Options = {
  plan: Plan | null;
  itineraire: Itineraire | null;
  consignes: Consignes | null;
  /** Appelé quand la position s'écarte de plus de 5 m de l'itinéraire. */
  onRecalcul?: (position: Position) => void;
};

type Etat = { cle: string; etape: number; suivi: Suivi | null; position: Position | null };

/**
 * État du guidage : étape courante, suivi de la position, annonces (voix, VoiceOver), vibrations,
 * validation d'une étape par le QR code d'un palier.
 *
 * La position arrive par `positionner(p)` : le localisateur natif l'appellera à chaque mesure, la simulation aussi.
 * La voix suit le réglage partagé du guidage (src/navigation/voix.ts), le même qu'en réalité augmentée.
 */
export function useGuidage({ plan, itineraire, consignes, onRecalcul }: Options) {
  const [voix, setVoix] = useVoix();
  const cle = cleItineraire(itineraire);
  const [brut, setBrut] = useState<Etat>({ cle, etape: 0, suivi: null, position: null });
  const etat: Etat = brut.cle === cle ? brut : { cle, etape: 0, suivi: null, position: null };
  const suiviRef = useRef<EtatSuivi & { cle: string }>({ cle, abscisse: 0, etape: 0 });
  const lecteur = useLecteurEcran();

  const options = useRef({ voix, lecteur, onRecalcul });
  useEffect(() => {
    options.current = { voix, lecteur, onRecalcul };
  });

  const dire = useCallback((texte: string) => {
    if (options.current.lecteur) {
      AccessibilityInfo.announceForAccessibility(texte);
      return;
    }
    if (!options.current.voix) return;
    parler(texte);
  }, []);

  // En quittant l'écran, on se tait.
  useEffect(() => () => taire(), []);

  // Annonce et vibration à chaque nouvelle étape.
  const derniereAnnonce = useRef<string | null>(null);
  useEffect(() => {
    const e = consignes?.etapes[etat.etape];
    if (!e) return;
    const id = `${cle}#${etat.etape}`;
    if (derniereAnnonce.current === id) return;
    derniereAnnonce.current = id;
    vibrer(e);
    dire(e.annonce);
  }, [consignes, etat.etape, cle, dire]);

  const aller = useCallback(
    (i: number) => {
      if (!consignes) return;
      const j = Math.max(0, Math.min(consignes.etapes.length - 1, i));
      suiviRef.current = { cle, abscisse: consignes.etapes[j].debut, etape: j };
      setBrut((b) => ({ cle, etape: j, suivi: null, position: b.cle === cle ? b.position : null }));
    },
    [consignes, cle],
  );

  /** Nouvelle position (localisateur ou simulation) ; null pour l'effacer. */
  const dernierMessage = useRef<string | null>(null);
  const positionner = useCallback(
    (p: Position | null) => {
      if (!p || !itineraire || !consignes) {
        setBrut((b) => ({ ...(b.cle === cle ? b : { cle, etape: 0, suivi: null }), position: null }));
        return;
      }
      const prec = suiviRef.current.cle === cle ? suiviRef.current : { abscisse: 0, etape: 0 };
      const s = suivre(itineraire, consignes, p, prec);
      suiviRef.current = { cle, abscisse: s.abscisse, etape: s.etape };
      setBrut({ cle, etape: s.etape, suivi: s, position: p });
      if (s.message && s.message !== dernierMessage.current && s.etat !== 'arrive') dire(s.message);
      dernierMessage.current = s.message;
      if (s.recalculer) options.current.onRecalcul?.(p);
    },
    [itineraire, consignes, cle, dire],
  );

  // Un QR scanné au palier valide l'étape.
  useEffect(() => {
    if (!plan || !itineraire || !consignes) return;
    return ecouterReperes((id) => {
      const r = etapePourRepere(plan, itineraire, consignes, id);
      if (!r) return false;
      suiviRef.current = { cle, abscisse: r.abscisse, etape: r.etape };
      setBrut({ cle, etape: r.etape, suivi: null, position: null });
      return true;
    });
  }, [plan, itineraire, consignes, cle]);

  const derniere = (consignes?.etapes.length ?? 1) - 1;
  // Abscisse atteinte : celle de la position suivie, sinon le début de l'étape en cours.
  const abscisse = etat.suivi?.abscisse ?? consignes?.etapes[etat.etape]?.debut ?? 0;
  return {
    etape: etat.etape,
    suivi: etat.suivi,
    position: etat.position,
    abscisse,
    /** Distance (m) et durée (s) qui restent jusqu'à la destination. */
    reste: itineraire ? restant(itineraire, abscisse) : null,
    arrive: etat.etape === derniere && derniere > 0,
    lecteurEcran: lecteur,
    voix,
    /** Allume ou coupe la voix ; en la rallumant, on redit la consigne en cours. */
    basculerVoix: () => {
      const active = !voix;
      setVoix(active);
      const e = consignes?.etapes[etat.etape];
      if (active && e && !lecteur) parler(e.annonce);
    },
    aller,
    positionner,
    suivante: () => aller(etat.etape + 1),
    precedente: () => aller(etat.etape - 1),
    jySuis: () => aller(derniere),
    repeter: () => {
      const e = consignes?.etapes[etat.etape];
      if (e) dire(e.annonce);
    },
  };
}
