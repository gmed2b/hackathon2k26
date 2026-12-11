import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type HostInstance } from 'react-native';
import Svg, { G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { Icone } from '../../composants/Icone';
import { CATEGORIES } from '../../lieux';
import { CIBLE_MIN, couleurs, couleursGarage, espace, ombre, police, rayons } from '../../theme';
import type { Consignes, Etape } from '../consignes';
import type { Itineraire } from '../itineraire';
import { angleNormalise, boite, niveauDe, type Espace, type Plan, type Point } from '../modele';
import { capItineraire, type Position } from '../progression';
import { positionSimulee } from '../simulation';
import { PictoEtape } from './PictoEtape';

/**
 * Le plan du guidage, en plein écran, dessiné à partir du modèle cf-navire du navire (paquet embarqué ou `/flotte/{code}`) :
 * ses espaces (couloirs, halls, cabines, escaliers…), ses portes, les numéros de cabine et les noms des lieux, comme le plan
 * du site (front/src/features/viewer/svgCompose.ts). Dessus : l'itinéraire calculé sur le graphe, la flèche, les escaliers
 * et ascenseurs du trajet, les QR codes des paliers, la destination.
 *
 * Comme un GPS : en mode « suivi », la flèche est en bas de l'écran et le plan tourne pour que la marche aille vers le haut.
 * Un doigt déplace, deux doigts zooment ; les boutons +, − et « Recentrer » font de même sans geste (WCAG 2.5.1, 2.5.7).
 * La flèche est la position mesurée (ou simulée, signalée par l'écran) ; sans mesure, elle marque le début de l'étape en cours.
 */

type Props = {
  plan: Plan;
  itineraire: Itineraire;
  consignes: Consignes;
  etape: number;
  /** Position du localisateur ou de la simulation. */
  position?: Position | null;
  /** Abscisse atteinte sur l'itinéraire (position, ou début de l'étape) : ce qui est derrière passe en gris. */
  abscisse: number;
  /** Place occupée en haut (barre de consigne) et en bas (panneau) : le plan se cadre entre les deux. */
  marges: { haut: number; bas: number };
};

/** Vue : point du plan placé à l'ancre de l'écran, échelle (px par m), rotation (rad), hauteur de l'ancre (0 haut, 1 bas). */
type Vue = { cx: number; cy: number; k: number; r: number; ay: number };
type Mode = 'suivi' | 'apercu' | 'libre';

const K_MAX = 70;
/** En mode suivi : la flèche aux trois quarts bas, une vingtaine de mètres visibles devant. */
const ANCRE_SUIVI = 0.74;
const METRES_DEVANT = 22;
const DUREE_ANIMATION = 380;

const FOND_MER = '#DCE4EF';
const TRAIT = '#5A6180';
const ENCRE = '#363C5C';
const CIRCULATION = '#FFFFFF';
const FOND_ESPACE: Record<string, string> = {
  coursive: CIRCULATION,
  couloir: CIRCULATION,
  hall: CIRCULATION,
  palier: CIRCULATION,
  garage: '#ECEEF3',
  'pont-exterieur': '#CFE6F2',
  escalier: '#C7CFE5',
  ascenseur: '#C7CFE5',
  cabine: '#E4E8F3',
  restaurant: '#F3EFE4',
  self: '#F3EFE4',
  bar: '#F3EFE4',
  salon: '#F3EFE4',
  amphi: '#F3EFE4',
  salle: '#EEF0F6',
  sanitaires: '#E2EAF3',
  'zone-equipage': '#D6D8E0',
  local: '#D6D8E0',
  vide: '#D0D3DC',
};
/** Espaces dont le nom n'est pas écrit (circulations, locaux, équipage), comme sur le plan du site. */
const SANS_NOM = new Set(['coursive', 'couloir', 'zone-equipage', 'vide', 'local', 'palier']);

const chemin = (anneaux: [number, number][][]) => anneaux.map((a) => `M${a.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`).join('');
const pts = (p: Point[]) => p.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(' ');
const borner = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Fond d'un niveau : espaces colorés par type, portes ouvertes dans les cloisons, destination en jaune. */
const Fond = memo(function Fond({ plan, niveau, destination }: { plan: Plan; niveau: string; destination: string | null }) {
  const espaces = plan.espaces.filter((e) => e.niveau === niveau && e.anneaux.length);
  const portes = plan.portes.filter((p) => p.niveau === niveau);
  return (
    <G>
      {espaces.map((e) => {
        const dest = e.id === destination;
        return (
          <Path
            key={e.id}
            d={chemin(e.anneaux)}
            fillRule="evenodd"
            fill={dest ? couleurs.jaune : e.restreint ? '#D6D8E0' : (FOND_ESPACE[e.type] ?? '#EEF0F6')}
            stroke={dest ? couleurs.marine : TRAIT}
            strokeWidth={dest ? 0.22 : 0.1}
            strokeLinejoin="round"
          />
        );
      })}
      {portes.map((p) => (
        <Line key={p.id} x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke={CIRCULATION} strokeWidth={0.2} strokeLinecap="butt" />
      ))}
    </G>
  );
});

type Etiquette = { x: number; y: number; textes: string[]; cote: number; cabine: boolean; sousPicto: boolean };

/** Espaces où le plan pose le pictogramme d'un lieu (restaurant, toilettes…) : leur nom s'écrit dessous. */
function espacesAvecPicto(plan: Plan, niveau: string): Set<string> {
  const r = new Set<string>();
  for (const l of plan.lieux) if (l.niveau === niveau && l.espace && l.categorie !== 'garage' && CATEGORIES.some((c) => c.correspond(l))) r.add(l.espace);
  return r;
}

/** Ce qu'on écrit sur un espace : numéro de cabine, ou nom du lieu (à la fac, le rôle qu'il joue). */
function etiquettesDu(plan: Plan, niveau: string): Etiquette[] {
  const r: Etiquette[] = [];
  const pictos = espacesAvecPicto(plan, niveau);
  const centres = new Map<string, Point>();
  for (const c of plan.cabines.values()) if (c.niveau === niveau) centres.set(c.espace, c);
  for (const e of plan.espaces) {
    if (e.niveau !== niveau || !e.anneaux[0]?.length || SANS_NOM.has(e.type)) continue;
    const [x0, y0, x1, y1] = boite(e.anneaux[0].map(([x, y]) => ({ x, y })));
    const centre = centres.get(e.id) ?? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const cote = Math.min(x1 - x0, y1 - y0);
    if (e.numero) {
      r.push({ ...centre, textes: plan.demo ? [`Cabine ${e.numero}`, e.numero] : [e.numero], cote, cabine: true, sousPicto: false });
      continue;
    }
    const nom = e.role ?? e.nom;
    if (!nom || /hors check-in/i.test(nom)) continue;
    const court = nom.replace(/\s*\(.*\)$/, '');
    const lieu = pictos.has(e.id) ? plan.lieux.find((l) => l.espace === e.id && l.niveau === niveau) : null;
    r.push({ ...(lieu ?? centre), textes: court !== nom ? [nom, court] : [nom], cote, cabine: false, sousPicto: !!lieu });
  }
  return r;
}

/** Numéros de cabine et noms des lieux, toujours à l'endroit à l'écran, seulement s'ils tiennent dans l'espace. */
const Etiquettes = memo(function Etiquettes({ etiquettes, k, r }: { etiquettes: Etiquette[]; k: number; r: number }) {
  const deg = (-r * 180) / Math.PI;
  return (
    <G>
      {etiquettes.map((e, i) => {
        const px = e.cabine ? 11 : 11.5;
        const texte = e.textes.find((t) => t.length * 0.6 * px <= e.cote * k * 0.92);
        if (!texte) return null;
        return (
          <SvgText
            key={i}
            x={e.x}
            y={e.y}
            fontSize={px / k}
            fontFamily={police}
            fontWeight={e.cabine ? '700' : '600'}
            fill={ENCRE}
            textAnchor="middle"
            alignmentBaseline="central"
            dy={e.sousPicto ? 24 / k : 0}
            transform={`rotate(${deg.toFixed(2)} ${e.x.toFixed(2)} ${e.y.toFixed(2)})`}
          >
            {texte}
          </SvgText>
        );
      })}
    </G>
  );
});

/** L'itinéraire du niveau, en morceaux continus, coupé à l'abscisse atteinte : derrière en gris, devant en jaune. */
function morceauxDuTrace(it: Itineraire, niveau: string, s: number): { fait: Point[][]; reste: Point[][] } {
  const fait: Point[][] = [];
  const reste: Point[][] = [];
  let f: Point[] = [];
  let rr: Point[] = [];
  const clore = () => {
    if (f.length > 1) fait.push(f);
    if (rr.length > 1) reste.push(rr);
    f = [];
    rr = [];
  };
  for (const t of it.troncons) {
    if (t.mode !== 'marche' || t.de.niveau !== niveau) {
      clore();
      continue;
    }
    const fin = t.abscisse + t.longueur;
    if (fin <= s) {
      if (!f.length) f.push(t.de);
      f.push(t.a);
    } else if (t.abscisse >= s) {
      if (!rr.length) rr.push(t.de);
      rr.push(t.a);
    } else {
      const u = (s - t.abscisse) / (t.longueur || 1);
      const m = { x: t.de.x + (t.a.x - t.de.x) * u, y: t.de.y + (t.a.y - t.de.y) * u };
      if (!f.length) f.push(t.de);
      f.push(m);
      rr.push(m, t.a);
    }
  }
  clore();
  return { fait, reste };
}

const Trace = memo(function Trace({ fait, reste, k }: { fait: Point[][]; reste: Point[][]; k: number }) {
  const l = (px: number) => px / k;
  return (
    <G>
      {fait.map((m, i) => (
        <Polyline key={`f${i}`} points={pts(m)} fill="none" stroke="#9097B0" strokeWidth={l(7)} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {reste.map((m, i) => (
        <G key={`r${i}`}>
          <Polyline points={pts(m)} fill="none" stroke={couleurs.marine} strokeWidth={l(12)} strokeLinejoin="round" strokeLinecap="round" />
          <Polyline points={pts(m)} fill="none" stroke={couleurs.jaune} strokeWidth={l(6.5)} strokeLinejoin="round" strokeLinecap="round" />
        </G>
      ))}
    </G>
  );
});

/** Début de la course à pied qui contient l'abscisse s sur un niveau. */
function debutDeJambe(it: Itineraire, niveau: string, s: number): number {
  let debut = 0;
  let enCours = false;
  for (const t of it.troncons) {
    const marche = t.mode === 'marche' && t.de.niveau === niveau;
    if (marche && !enCours) debut = t.abscisse;
    enCours = marche;
    if (marche && t.abscisse + t.longueur >= s) return Math.min(debut, s);
  }
  return s;
}

/** Où se place la flèche pour une étape, et vers où elle pointe (cap du plan, rad). */
type Ancrage = { p: Point; cap: number | null; mesure: boolean; centre: boolean };

function ancrageEtape(it: Itineraire, e: Etape, niveau: string, position: Position | null | undefined, abscisse: number): Ancrage | null {
  if (position && position.niveau === niveau) return { p: position, cap: position.cap ?? capItineraire(it, niveau, abscisse), mesure: true, centre: false };
  if (e.niveau !== niveau) return null;
  if (e.type === 'arrivee') return { p: it.cible, cap: capItineraire(it, niveau, it.longueur - 0.5), mesure: false, centre: true };
  // Escalier, ascenseur : le palier au centre de l'écran, son pictogramme mis en avant.
  if (e.type === 'escalier' || e.type === 'ascenseur') return { p: e.trace[0] ?? it.cible, cap: capItineraire(it, niveau, e.debut - 1), mesure: false, centre: true };
  // Quelques mètres avant le début de l'étape : on voit le virage arriver.
  const s = Math.max(debutDeJambe(it, niveau, e.debut), e.debut - 3);
  const p = positionSimulee(it, s);
  return { p, cap: capItineraire(it, niveau, s + 0.5), mesure: false, centre: false };
}

/** Matrice écran ← plan d'une vue. */
function matrice(v: Vue, l: number, h: number, marges: Props['marges']) {
  const ax = l / 2;
  const ay = marges.haut + (h - marges.haut - marges.bas) * v.ay;
  const a = Math.cos(v.r) * v.k;
  const b = Math.sin(v.r) * v.k;
  const e = ax - (a * v.cx - b * v.cy);
  const f = ay - (b * v.cx + a * v.cy);
  return {
    texte: `matrix(${a} ${b} ${-b} ${a} ${e} ${f})`,
    ecran: (p: Point) => ({ x: a * p.x - b * p.y + e, y: b * p.x + a * p.y + f }),
    plan: (q: Point) => {
      const dx = q.x - e;
      const dy = q.y - f;
      const d = a * a + b * b;
      return { x: (a * dx + b * dy) / d, y: (-b * dx + a * dy) / d };
    },
  };
}

/** Vue qui encadre des points dans la zone visible, plan tourné de r. */
function cadrer(points: Point[], r: number, l: number, h: number, marges: Props['marges']): Vue {
  const c = Math.cos(r);
  const s = Math.sin(r);
  const tournes = points.map((p) => ({ x: c * p.x - s * p.y, y: s * p.x + c * p.y }));
  const [x0, y0, x1, y1] = boite(tournes);
  const visible = Math.max(1, h - marges.haut - marges.bas);
  const k = Math.min((l * 0.84) / Math.max(4, x1 - x0), (visible * 0.84) / Math.max(4, y1 - y0));
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  return { cx: c * mx + s * my, cy: -s * mx + c * my, k, r, ay: 0.5 };
}

export function VuePlan({ plan, itineraire: it, consignes, etape, position, abscisse, marges }: Props) {
  const e = consignes.etapes[etape];
  const [taille, setTaille] = useState({ l: 0, h: 0 });
  const [origine, setOrigine] = useState({ x: 0, y: 0 });
  const cadre = useRef<HostInstance>(null);

  const niveauxTrajet = useMemo(() => {
    const ids = new Set<string>();
    for (const t of it.troncons) {
      ids.add(t.de.niveau);
      ids.add(t.a.niveau);
    }
    ids.add(it.cible.niveau);
    return plan.niveaux.filter((n) => ids.has(n.id)).sort((a, b) => b.ordre - a.ordre);
  }, [plan, it]);

  // Niveau affiché : celui de la position ou de l'étape, sauf si la personne en a choisi un autre depuis.
  const niveauSuivi = position?.niveau ?? e.niveau;
  const [choixNiveau, setChoixNiveau] = useState<{ pour: string; niveau: string } | null>(null);
  const niveau = choixNiveau?.pour === niveauSuivi ? choixNiveau.niveau : niveauSuivi;
  const [mode, setMode] = useState<Mode>('suivi');

  // Une nouvelle étape recentre le plan, sauf en vue d'ensemble choisie.
  const [etapeVue, setEtapeVue] = useState(etape);
  if (etapeVue !== etape) {
    setEtapeVue(etape);
    if (mode === 'libre') setMode('suivi');
  }

  const espaceDestination = useMemo(() => {
    const n = it.porteCible ? null : it.arrivee;
    if (it.porteCible) return it.porteCible.porte.espaces.find((id) => plan.espaces.find((x) => x.id === id && !x.traversable)) ?? null;
    return n ? (plan.noeuds.get(n)?.espace ?? null) : null;
  }, [plan, it]);
  const espacesNiveau = useMemo(() => plan.espaces.filter((x: Espace) => x.niveau === niveau), [plan, niveau]);
  const etiquettes = useMemo(() => etiquettesDu(plan, niveau), [plan, niveau]);
  const { fait, reste } = useMemo(() => morceauxDuTrace(it, niveau, abscisse), [it, niveau, abscisse]);

  const ancre = useMemo(() => ancrageEtape(it, e, niveau, position, abscisse), [it, e, niveau, position, abscisse]);
  const orientationApercu = plan.type === 'navire' ? -Math.PI / 2 : 0;

  // Vues cibles : suivi (flèche en bas, marche vers le haut) et vue d'ensemble du trajet sur ce niveau.
  const { l, h } = taille;
  const kMin = useMemo(() => {
    if (!l) return 0.5;
    const p: Point[] = [];
    for (const s of espacesNiveau) for (const [x, y] of s.anneaux[0] ?? []) p.push({ x, y });
    if (!p.length) return 0.5;
    return cadrer(p, orientationApercu, l, h, marges).k * 0.7;
  }, [espacesNiveau, l, h, marges, orientationApercu]);
  const apercu = useMemo<Vue | null>(() => {
    if (!l) return null;
    const p: Point[] = [];
    for (const t of it.troncons) if (t.mode === 'marche' && t.de.niveau === niveau) p.push(t.de, t.a);
    if (it.cible.niveau === niveau) p.push(it.cible);
    if (p.length < 2) for (const s of espacesNiveau) for (const [x, y] of s.anneaux[0] ?? []) p.push({ x, y });
    if (!p.length) return null;
    const v = cadrer(p, orientationApercu, l, h, marges);
    return { ...v, k: borner(v.k, kMin, K_MAX) };
  }, [it, niveau, espacesNiveau, l, h, marges, orientationApercu, kMin]);
  const [rSuivi, setRSuivi] = useState(orientationApercu);
  const capAncre = ancre?.cap ?? null;
  if (capAncre != null && Math.abs(angleNormalise(-Math.PI / 2 - capAncre - rSuivi)) > 1e-3) setRSuivi(-Math.PI / 2 - capAncre);
  const suivi = useMemo<Vue | null>(() => {
    if (!l || !ancre) return apercu;
    const visible = h - marges.haut - marges.bas;
    return { cx: ancre.p.x, cy: ancre.p.y, k: borner((visible * ANCRE_SUIVI) / METRES_DEVANT, kMin, K_MAX), r: rSuivi, ay: ancre.centre ? 0.5 : ANCRE_SUIVI };
  }, [l, h, marges, ancre, apercu, kMin, rSuivi]);
  const cible = mode === 'suivi' ? suivi : mode === 'apercu' ? apercu : null;

  // Vue affichée : elle glisse vers la vue cible (sauf « Réduire les animations »), ou suit les doigts.
  const [vue, setVue] = useState<Vue | null>(null);
  const vueRef = useRef<Vue | null>(vue);
  vueRef.current = vue;
  const [sobre, setSobre] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setSobre).catch(() => {});
    const abo = AccessibilityInfo.addEventListener('reduceMotionChanged', setSobre);
    return () => abo.remove();
  }, []);
  const animation = useRef<number | null>(null);
  const arreterAnimation = () => {
    if (animation.current != null) cancelAnimationFrame(animation.current);
    animation.current = null;
  };
  useEffect(() => {
    if (!cible) return;
    const de = vueRef.current;
    if (!de || sobre) {
      setVue(cible);
      return;
    }
    const t0 = Date.now();
    const dr = angleNormalise(cible.r - de.r);
    const pas = () => {
      const u = Math.min(1, (Date.now() - t0) / DUREE_ANIMATION);
      const q = 1 - Math.pow(1 - u, 3);
      setVue({
        cx: de.cx + (cible.cx - de.cx) * q,
        cy: de.cy + (cible.cy - de.cy) * q,
        k: de.k * Math.pow(cible.k / de.k, q),
        r: de.r + dr * q,
        ay: de.ay + (cible.ay - de.ay) * q,
      });
      animation.current = u < 1 ? requestAnimationFrame(pas) : null;
    };
    arreterAnimation();
    animation.current = requestAnimationFrame(pas);
    return arreterAnimation;
  }, [cible, sobre]);

  // Gestes : un doigt déplace, deux doigts zooment autour du point pincé.
  const geste = useRef<{ v: Vue; g: Point; d: number; n: number } | null>(null);
  const lire = (ev: GestureResponderEvent) => {
    const t = ev.nativeEvent.touches;
    const n = t.length;
    const g = { x: t.reduce((s, q) => s + q.pageX, 0) / n - origine.x, y: t.reduce((s, q) => s + q.pageY, 0) / n - origine.y };
    const d = n >= 2 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0;
    return { n, g, d };
  };
  const commencer = (ev: GestureResponderEvent) => {
    const v = vueRef.current;
    if (!v) return;
    const { n, g, d } = lire(ev);
    geste.current = { v, g, d, n };
  };
  const gestes = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (ev: GestureResponderEvent) => {
      arreterAnimation();
      commencer(ev);
    },
    onResponderMove: (ev: GestureResponderEvent) => {
      if (!ev.nativeEvent.touches.length) return;
      const { n, g, d } = lire(ev);
      if (!geste.current || n !== geste.current.n) commencer(ev);
      const g0 = geste.current;
      if (!g0) return;
      const bouge = Math.hypot(g.x - g0.g.x, g.y - g0.g.y) > 4 || (n >= 2 && Math.abs(d - g0.d) > 4);
      if (!bouge) return;
      if (mode !== 'libre') setMode('libre');
      const k = n >= 2 && g0.d > 0 ? borner((g0.v.k * d) / g0.d, kMin, K_MAX) : g0.v.k;
      const m0 = matrice(g0.v, l, h, marges);
      const P = m0.plan(g0.g);
      const v1 = { ...g0.v, k };
      const m1 = matrice(v1, l, h, marges);
      const Q = m1.plan(g);
      setVue({ ...v1, cx: v1.cx + (P.x - Q.x), cy: v1.cy + (P.y - Q.y) });
    },
    onResponderRelease: () => {
      geste.current = null;
    },
    onResponderTerminate: () => {
      geste.current = null;
    },
  };

  const zoomer = useCallback(
    (f: number) => {
      const v = vueRef.current;
      if (!v) return;
      arreterAnimation();
      setMode('libre');
      setVue({ ...v, k: borner(v.k * f, kMin, K_MAX) });
    },
    [kMin],
  );

  const m = vue && l ? matrice(vue, l, h, marges) : null;

  // Repères posés sur le plan (vues natives : nettes, avec les pictogrammes de l'app).
  const marqueurs = useMemo(() => {
    const r: { cle: string; p: Point; genre: 'depart' | 'transport' | 'qr' | 'lieu'; couleur?: string; picto?: 'monter' | 'descendre' | 'ascenseur'; icone?: string; actif?: boolean }[] = [];
    const palier = (e.type === 'escalier' || e.type === 'ascenseur') && e.trace[0] ? e.trace[0] : null;
    const t0 = it.troncons[0];
    if (t0 && t0.de.niveau === niveau) r.push({ cle: 'depart', p: t0.de, genre: 'depart' });
    it.troncons.forEach((t, i) => {
      if (t.mode === 'marche') return;
      const couleur = (t.couleur && couleursGarage[t.couleur]?.fond) || couleurs.marine;
      const depuis = niveauDe(plan, t.de.niveau);
      const vers = niveauDe(plan, t.a.niveau);
      const picto = t.mode === 'ascenseur' ? 'ascenseur' : vers.ordre > depuis.ordre ? 'monter' : 'descendre';
      if (t.de.niveau === niveau && it.troncons[i - 1]?.mode === 'marche')
        r.push({ cle: `t${i}`, p: t.de, genre: 'transport', couleur, picto, actif: !!palier && Math.hypot(palier.x - t.de.x, palier.y - t.de.y) < 0.5 });
      if (t.a.niveau === niveau && it.troncons[i + 1]?.mode === 'marche') r.push({ cle: `u${i}`, p: t.a, genre: 'transport', couleur, picto: t.mode === 'ascenseur' ? 'ascenseur' : picto });
    });
    for (const q of plan.reperes) if (q.niveau === niveau) r.push({ cle: q.id, p: q, genre: 'qr' });
    for (const lieu of plan.lieux) {
      if (lieu.niveau !== niveau || lieu.categorie === 'garage') continue;
      const icone = CATEGORIES.find((c) => c.correspond(lieu))?.icone;
      if (icone) r.push({ cle: lieu.ref, p: lieu, genre: 'lieu', icone: icone.replace('-outline', '') });
    }
    return r;
  }, [plan, it, niveau, e]);

  const n = niveauDe(plan, niveau);
  const resume = `Plan du ${n.nom}, tracé à partir du modèle du navire. Itinéraire en jaune.${position ? ' La flèche pleine est votre position.' : ' La flèche creuse marque le début de l’étape en cours.'}${e.niveau === niveau ? ` Étape en cours : ${e.texte}.` : ''}${
    it.cible.niveau === niveau ? ' La destination est marquée en jaune.' : ''
  }`;

  const fleche = m && ancre && (ancre.mesure || !ancre.centre) ? { q: m.ecran(ancre.p), deg: (((ancre.cap ?? -Math.PI / 2) + (vue?.r ?? 0)) * 180) / Math.PI + 90, mesure: ancre.mesure } : null;
  const destination = m && it.cible.niveau === niveau ? m.ecran(it.cible) : null;

  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        ref={cadre}
        style={[StyleSheet.absoluteFill, { backgroundColor: FOND_MER }]}
        onLayout={(ev) => {
          setTaille({ l: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height });
          cadre.current?.measureInWindow((x, y) => setOrigine({ x, y }));
        }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={resume}
        {...gestes}
      >
        {m && vue ? (
          <Svg width={l} height={h}>
            <Rect x={0} y={0} width={l} height={h} fill={FOND_MER} />
            <G transform={m.texte}>
              <Fond plan={plan} niveau={niveau} destination={espaceDestination} />
              <Trace fait={fait} reste={reste} k={vue.k} />
              <Etiquettes etiquettes={etiquettes} k={vue.k} r={vue.r} />
            </G>
          </Svg>
        ) : null}

        {m && vue
          ? marqueurs.map((q) => {
              const s = m.ecran(q.p);
              if (s.x < -30 || s.y < -30 || s.x > l + 30 || s.y > h + 30) return null;
              if (q.genre === 'lieu' && vue.k < 5) return null;
              if (q.genre === 'qr' && vue.k < 4) return null;
              const t = q.actif ? 56 : q.genre === 'transport' ? 34 : q.genre === 'depart' ? 18 : 24;
              return (
                <View
                  key={q.cle}
                  pointerEvents="none"
                  style={[
                    styles.marqueur,
                    { left: s.x - t / 2, top: s.y - t / 2, width: t, height: t, borderRadius: q.genre === 'qr' ? 5 : t / 2 },
                    STYLE_MARQUEUR[q.genre],
                    q.couleur ? { backgroundColor: q.couleur } : null,
                    q.actif ? styles.marqueurActif : null,
                  ]}
                >
                  {q.genre === 'transport' && q.picto ? <PictoEtape picto={q.picto} taille={q.actif ? 40 : 24} couleur={couleurs.blanc} /> : null}
                  {q.genre === 'qr' ? <Icone nom="qr-code" taille={16} couleur={couleurs.blanc} /> : null}
                  {q.genre === 'lieu' && q.icone ? <Icone nom={q.icone} taille={14} couleur={couleurs.marine} /> : null}
                </View>
              );
            })
          : null}

        {destination ? (
          <View pointerEvents="none" style={[styles.epingle, { left: destination.x - 20, top: destination.y - 46 }]}>
            <Icone nom="location" taille={40} couleur={couleurs.marine} />
            <View style={styles.epingleCoeur} />
          </View>
        ) : null}

        {fleche ? (
          <View pointerEvents="none" style={[styles.fleche, { left: fleche.q.x - 24, top: fleche.q.y - 24, transform: [{ rotate: `${fleche.deg}deg` }] }]}>
            {fleche.mesure ? (
              <Svg width={48} height={48} viewBox="0 0 48 48">
                <Path d="M24 4 L41 42 L24 33 L7 42 Z" fill={couleurs.marine} stroke={couleurs.blanc} strokeWidth={3.5} strokeLinejoin="round" />
                <Path d="M24 13 L34 36 L24 30.5 Z" fill={couleurs.jaune} />
              </Svg>
            ) : (
              // Sans mesure : flèche creuse, au début de l'étape (ce n'est pas votre position).
              <Svg width={48} height={48} viewBox="0 0 48 48">
                <Path d="M24 4 L41 42 L24 33 L7 42 Z" fill={couleurs.blanc} stroke={couleurs.marine} strokeWidth={4} strokeLinejoin="round" />
              </Svg>
            )}
          </View>
        ) : null}

        {plan.niveauxSansPlan.includes(niveau) ? (
          <View style={[styles.sansPlan, { bottom: marges.bas + espace.m }]} pointerEvents="none">
            <Text style={styles.sansPlanTexte}>Pas de plan détaillé de ce pont : trajet indicatif.</Text>
          </View>
        ) : null}
      </View>

      {niveauxTrajet.length > 1 ? (
        <View style={[styles.niveaux, { top: marges.haut + espace.m }]} accessibilityRole="tablist">
          {niveauxTrajet.map((x) => {
            const actif = x.id === niveau;
            return (
              <Pressable
                key={x.id}
                onPress={() => {
                  setChoixNiveau({ pour: niveauSuivi, niveau: x.id });
                  setMode(x.id === niveauSuivi ? 'suivi' : 'apercu');
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: actif }}
                accessibilityLabel={`Voir le plan du ${x.nom}`}
                style={({ pressed }) => [styles.niveau, actif && styles.niveauActif, pressed && styles.appui]}
              >
                <Text style={[styles.niveauTexte, actif && styles.niveauTexteActif]} maxFontSizeMultiplier={1.3}>
                  {x.court}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={[styles.commandes, { bottom: marges.bas + espace.m }]}>
        <BoutonRond icone="add" libelle="Zoomer" onPress={() => zoomer(1.5)} />
        <BoutonRond icone="remove" libelle="Dézoomer" onPress={() => zoomer(1 / 1.5)} />
        {mode === 'suivi' ? (
          <BoutonRond icone="scan-outline" libelle="Vue d’ensemble du trajet" onPress={() => setMode('apercu')} />
        ) : (
          <Pressable
            onPress={() => {
              setChoixNiveau(null);
              setMode('suivi');
            }}
            accessibilityRole="button"
            accessibilityLabel="Recentrer sur l’étape en cours"
            style={({ pressed }) => [styles.recentrer, pressed && styles.appui]}
          >
            <Icone nom="navigate" taille={20} couleur={couleurs.blanc} />
            <Text style={styles.recentrerTexte} maxFontSizeMultiplier={1.3}>
              Recentrer
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const STYLE_MARQUEUR = StyleSheet.create({
  depart: { backgroundColor: couleurs.blanc, borderWidth: 4, borderColor: couleurs.marine },
  transport: { backgroundColor: couleurs.marine, borderWidth: 2.5, borderColor: couleurs.blanc },
  qr: { backgroundColor: couleurs.marine, borderWidth: 2, borderColor: couleurs.blanc },
  lieu: { backgroundColor: couleurs.blanc, borderWidth: 1.5, borderColor: couleurs.marine },
});

export function BoutonRond({ icone, libelle, onPress, actif, couleurIcone }: { icone: string; libelle: string; onPress: () => void; actif?: boolean; couleurIcone?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={libelle}
      style={({ pressed }) => [styles.rond, actif && styles.rondActif, pressed && styles.appui]}
    >
      <Icone nom={icone} taille={24} couleur={couleurIcone ?? (actif ? couleurs.blanc : couleurs.marine)} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  marqueur: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  marqueurActif: { borderWidth: 4, borderColor: couleurs.jaune, ...ombre, shadowOpacity: 0.3 },
  epingle: { position: 'absolute', width: 40, height: 46, alignItems: 'center' },
  epingleCoeur: { position: 'absolute', top: 10, width: 12, height: 12, borderRadius: 6, backgroundColor: couleurs.jaune },
  fleche: { position: 'absolute', width: 48, height: 48, ...ombre, shadowOpacity: 0.3 },
  sansPlan: { position: 'absolute', left: espace.l, right: espace.l + 64, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: rayons.s, padding: espace.s },
  sansPlanTexte: { fontFamily: police, fontSize: 14, color: couleurs.texte },
  niveaux: { position: 'absolute', left: espace.m, gap: espace.s },
  niveau: {
    minWidth: CIBLE_MIN + 8,
    minHeight: CIBLE_MIN,
    paddingHorizontal: espace.s,
    borderRadius: rayons.m,
    backgroundColor: couleurs.blanc,
    borderWidth: 2,
    borderColor: couleurs.marine,
    alignItems: 'center',
    justifyContent: 'center',
    ...ombre,
    shadowOpacity: 0.15,
  },
  niveauActif: { backgroundColor: couleurs.marine },
  niveauTexte: { fontFamily: police, fontSize: 15, fontWeight: '800', color: couleurs.marine },
  niveauTexteActif: { color: couleurs.blanc },
  commandes: { position: 'absolute', right: espace.m, alignItems: 'flex-end', gap: espace.s },
  rond: {
    width: CIBLE_MIN + 8,
    height: CIBLE_MIN + 8,
    borderRadius: (CIBLE_MIN + 8) / 2,
    backgroundColor: couleurs.blanc,
    alignItems: 'center',
    justifyContent: 'center',
    ...ombre,
    shadowOpacity: 0.18,
  },
  rondActif: { backgroundColor: couleurs.marine },
  recentrer: {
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
  recentrerTexte: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.blanc },
  appui: { opacity: 0.7 },
});
