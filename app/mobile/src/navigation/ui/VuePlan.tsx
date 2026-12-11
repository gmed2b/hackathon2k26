import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { Icone } from '../../composants/Icone';
import { CIBLE_MIN, couleurs, couleursGarage, espace, police, rayons, texte } from '../../theme';
import type { Consignes } from '../consignes';
import type { Itineraire } from '../itineraire';
import { boite, niveauDe, type Plan, type Point } from '../modele';
import type { Position } from '../progression';

type Props = {
  plan: Plan;
  itineraire: Itineraire;
  consignes: Consignes;
  etape: number;
  /** Position du localisateur natif ou de la simulation. */
  position?: Position | null;
  /** La position vient de la simulation : on l'écrit en toutes lettres. */
  simulation?: boolean;
  hauteur?: number;
  /** Prévient l'écran qu'un geste est en cours sur le plan (pour bloquer le défilement de la page). */
  onGeste?: (actif: boolean) => void;
};

const BLEU_POSITION = '#1769A8';
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 10;

const pts = (p: Point[]) => p.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(' ');
/** Chemin SVG de tous les anneaux d'un espace (les trous se remplissent en pair-impair). */
const chemin = (anneaux: [number, number][][]) =>
  anneaux.map((a) => `M${a.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`).join('');

const CIRCULATION = '#FFFFFF';
const FOND_ESPACE: Record<string, string> = {
  coursive: CIRCULATION,
  couloir: CIRCULATION,
  hall: CIRCULATION,
  palier: CIRCULATION,
  amphi: '#F4F5FA',
  garage: '#EDEFF5',
  'pont-exterieur': '#DCEAF5',
  escalier: '#D3D8E8',
  ascenseur: '#D3D8E8',
  cabine: '#E4E8F3',
  'zone-equipage': '#D9DBE3',
  local: '#D9DBE3',
};

/** Fond du plan d'un niveau (espaces, ouvertures des portes) : ne change pas quand on zoome. */
const Fond = memo(function Fond({ plan, niveau }: { plan: Plan; niveau: string }) {
  const espaces = plan.espaces.filter((e) => e.niveau === niveau && e.anneaux.length);
  const portes = plan.portes.filter((p) => p.niveau === niveau);
  return (
    <G>
      {espaces.map((e) => (
        <Path
          key={e.id}
          d={chemin(e.anneaux)}
          fillRule="evenodd"
          fill={e.restreint ? '#D9DBE3' : (FOND_ESPACE[e.type] ?? '#EEF0F6')}
          stroke="#4A4F68"
          strokeWidth={0.12}
          strokeLinejoin="round"
        />
      ))}
      {/* Les portes ouvrent le trait des cloisons. */}
      {portes.map((p) => (
        <Line key={p.id} x1={p.a.x} y1={p.a.y} x2={p.b.x} y2={p.b.y} stroke={CIRCULATION} strokeWidth={0.22} strokeLinecap="butt" />
      ))}
    </G>
  );
});

/**
 * Mode B « Plan » : plan 2D du niveau, itinéraire en jaune cerné de marine, départ, arrivée, étape en cours.
 * Pincer pour zoomer, glisser pour déplacer ; boutons +, − et « Centrer » pour qui ne peut pas faire ces gestes (WCAG 2.5.1, 2.5.7).
 */
export function VuePlan({ plan, itineraire, consignes, etape, position, simulation, hauteur = 420, onGeste }: Props) {
  const e = consignes.etapes[etape];
  const niveauxTrajet = useMemo(() => {
    const ids = new Set<string>();
    for (const t of itineraire.troncons) {
      ids.add(t.de.niveau);
      ids.add(t.a.niveau);
    }
    ids.add(itineraire.cible.niveau);
    return plan.niveaux.filter((n) => ids.has(n.id));
  }, [plan, itineraire]);

  // Niveau affiché : celui de la position ou de l'étape, sauf si la personne en a choisi un autre depuis.
  const niveauSuivi = position?.niveau ?? e.niveau;
  const [choixNiveau, setChoixNiveau] = useState<{ pour: string; niveau: string } | null>(null);
  const niveau = choixNiveau?.pour === niveauSuivi ? choixNiveau.niveau : niveauSuivi;
  const setNiveau = (n: string) => setChoixNiveau({ pour: niveauSuivi, niveau: n });

  // Cadre du niveau, en mètres.
  const cadre = useMemo(() => {
    const p: Point[] = [];
    for (const s of plan.espaces) if (s.niveau === niveau) for (const [x, y] of s.anneaux[0] ?? []) p.push({ x, y });
    for (const t of itineraire.troncons) if (t.de.niveau === niveau) p.push(t.de, t.a);
    if (!p.length) for (const n of plan.noeuds.values()) if (n.niveau === niveau) p.push(n);
    const [x0, y0, x1, y1] = boite(p);
    return { x0: x0 - 2, y0: y0 - 2, x1: x1 + 2, y1: y1 + 2 };
  }, [plan, itineraire, niveau]);

  const [taille, setTaille] = useState({ l: 0, h: 0 });
  const uppBase = taille.l ? Math.max((cadre.x1 - cadre.x0) / taille.l, (cadre.y1 - cadre.y0) / taille.h) : 1;

  // Vue qui encadre une liste de points (l'étape en cours, par défaut).
  const encadrer = useCallback(
    (points: Point[]) => {
      if (!taille.l || !points.length) return { k: 1, cx: (cadre.x0 + cadre.x1) / 2, cy: (cadre.y0 + cadre.y1) / 2 };
      const [x0, y0, x1, y1] = boite(points);
      const marge = 6;
      const k = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, uppBase / Math.max((x1 - x0 + marge) / taille.l, (y1 - y0 + marge) / taille.h)));
      return { k, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    },
    [taille, uppBase, cadre],
  );
  const traceEtape = useMemo(() => (e.niveau === niveau ? e.trace : []), [e, niveau]);
  // Vue automatique (cadrée sur l'étape) tant que la personne n'a pas zoomé ou déplacé le plan pour cette étape.
  const cleVue = `${niveau}#${etape}#${taille.l}x${taille.h}`;
  const vueAuto = useMemo(() => encadrer(traceEtape), [encadrer, traceEtape]);
  const [vueManuelle, setVueManuelle] = useState<{ cle: string; k: number; cx: number; cy: number } | null>(null);
  const vue = vueManuelle?.cle === cleVue ? vueManuelle : vueAuto;
  const setVue = useCallback((v: { k: number; cx: number; cy: number }) => setVueManuelle({ ...v, cle: cleVue }), [cleVue]);
  const cadrer = (points: Point[]) => setVue(encadrer(points));
  const upp = uppBase / vue.k;

  // Gestes : un doigt déplace, deux doigts zooment.
  const depart = useRef({ k: 1, cx: 0, cy: 0, d0: 0, doigts: 0, x: 0, y: 0 });
  const noter = (ev: GestureResponderEvent) => {
    const t = ev.nativeEvent.touches;
    depart.current = {
      k: vue.k,
      cx: vue.cx,
      cy: vue.cy,
      doigts: t.length,
      d0: t.length >= 2 ? Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY) : 0,
      x: t.length ? t.reduce((s, q) => s + q.pageX, 0) / t.length : 0,
      y: t.length ? t.reduce((s, q) => s + q.pageY, 0) / t.length : 0,
    };
  };
  const gestes = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (ev: GestureResponderEvent) => {
      noter(ev);
      onGeste?.(true);
    },
    onResponderRelease: () => onGeste?.(false),
    onResponderTerminate: () => onGeste?.(false),
    onResponderMove: (ev: GestureResponderEvent) => {
      const t = ev.nativeEvent.touches;
      if (!t.length) return;
      if (t.length !== depart.current.doigts) noter(ev);
      const d = depart.current;
      const x = t.reduce((s, q) => s + q.pageX, 0) / t.length;
      const y = t.reduce((s, q) => s + q.pageY, 0) / t.length;
      let k = d.k;
      if (t.length >= 2 && d.d0 > 0) {
        const dist = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
        k = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, (d.k * dist) / d.d0));
      }
      const u = uppBase / k;
      setVue({ k, cx: d.cx - (x - d.x) * u, cy: d.cy - (y - d.y) * u });
    },
  };

  const zoomer = (f: number) => setVue({ ...vue, k: Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, vue.k * f)) });

  const viewBox = taille.l
    ? `${vue.cx - (taille.l * upp) / 2} ${vue.cy - (taille.h * upp) / 2} ${taille.l * upp} ${taille.h * upp}`
    : '0 0 1 1';

  // Itinéraire du niveau, en morceaux continus.
  const morceaux = useMemo(() => {
    const r: Point[][] = [];
    let cur: Point[] = [];
    for (const t of itineraire.troncons) {
      if (t.mode === 'marche' && t.de.niveau === niveau) {
        if (!cur.length) cur.push(t.de);
        cur.push(t.a);
      } else if (cur.length) {
        r.push(cur);
        cur = [];
      }
    }
    if (cur.length) r.push(cur);
    return r;
  }, [itineraire, niveau]);

  const transports = useMemo(
    () =>
      itineraire.troncons.flatMap((t, i) => {
        if (t.mode === 'marche') return [];
        const out: { p: Point; libelle: string; couleur: string }[] = [];
        const nom = t.mode === 'ascenseur' ? 'Ascenseur' : 'Escalier';
        // Couleur de la signalétique de l'escalier (bleu, rouge, vert), sinon blanc.
        const couleur = (t.couleur && couleursGarage[t.couleur]?.fond) || couleurs.blanc;
        if (t.de.niveau === niveau && itineraire.troncons[i - 1]?.mode === 'marche') out.push({ p: t.de, libelle: nom, couleur });
        if (t.a.niveau === niveau && itineraire.troncons[i + 1]?.mode !== t.mode) out.push({ p: t.a, libelle: nom, couleur });
        return out;
      }),
    [itineraire, niveau],
  );

  const px = (n: number) => n * upp;
  const premier = itineraire.troncons[0]?.de;
  const nomNiveau = niveauDe(plan, niveau);
  const sansPlan = plan.niveauxSansPlan.includes(niveau);

  const etiquette = (p: Point, mot: string, fond: string, encre: string, cle: string) => {
    const l = px(mot.length * 7.4 + 14);
    const h = px(22);
    return (
      <G key={cle}>
        <Rect x={p.x - l / 2} y={p.y - h - px(12)} width={l} height={h} rx={px(6)} fill={fond} stroke={couleurs.marine} strokeWidth={px(1.5)} />
        <SvgText x={p.x} y={p.y - px(18)} fontSize={px(13)} fontWeight="700" fill={encre} textAnchor="middle">
          {mot}
        </SvgText>
      </G>
    );
  };

  const resume = `Plan, ${nomNiveau.nom}. Itinéraire tracé en jaune cerné de marine.${e.niveau === niveau ? ` Étape en cours : ${e.texte}.` : ''}`;

  return (
    <View style={styles.racine}>
      {niveauxTrajet.length > 1 ? (
        <View style={styles.niveaux} accessibilityRole="tablist">
          {niveauxTrajet.map((n) => {
            const actif = n.id === niveau;
            return (
              <Pressable
                key={n.id}
                onPress={() => setNiveau(n.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: actif }}
                accessibilityLabel={`Plan du ${n.nom}`}
                style={[styles.puce, actif && styles.puceActive]}
              >
                <Text style={[styles.puceTexte, actif && styles.puceTexteActive]}>{n.court}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View
        style={[styles.cadre, { height: hauteur }]}
        onLayout={(ev: LayoutChangeEvent) => setTaille({ l: ev.nativeEvent.layout.width, h: ev.nativeEvent.layout.height })}
        accessible
        accessibilityRole="image"
        accessibilityLabel={resume}
        {...gestes}
      >
        {taille.l ? (
          <Svg width={taille.l} height={taille.h} viewBox={viewBox}>
            <Fond plan={plan} niveau={niveau} />
            {morceaux.map((m, i) => (
              <G key={i}>
                <Polyline points={pts(m)} fill="none" stroke={couleurs.marine} strokeWidth={px(11)} strokeLinejoin="round" strokeLinecap="round" />
                <Polyline points={pts(m)} fill="none" stroke={couleurs.jaune} strokeWidth={px(6)} strokeLinejoin="round" strokeLinecap="round" />
              </G>
            ))}
            {traceEtape.length > 1 ? (
              <G>
                <Polyline points={pts(traceEtape)} fill="none" stroke={couleurs.marine} strokeWidth={px(17)} strokeLinejoin="round" strokeLinecap="round" />
                <Polyline points={pts(traceEtape)} fill="none" stroke={couleurs.jaune} strokeWidth={px(11)} strokeLinejoin="round" strokeLinecap="round" />
                <Polyline points={pts(traceEtape)} fill="none" stroke={couleurs.marine} strokeWidth={px(2.5)} strokeDasharray={`${px(6)} ${px(6)}`} strokeLinecap="round" />
              </G>
            ) : null}
            {transports.map((t, i) => (
              <G key={`t${i}`}>
                <Circle cx={t.p.x} cy={t.p.y} r={px(7)} fill={t.couleur} stroke={couleurs.marine} strokeWidth={px(3)} />
                {etiquette(t.p, t.libelle, couleurs.blanc, couleurs.marine, `te${i}`)}
              </G>
            ))}
            {premier && premier.niveau === niveau ? (
              <G>
                <Circle cx={premier.x} cy={premier.y} r={px(9)} fill={couleurs.blanc} stroke={couleurs.marine} strokeWidth={px(4)} />
                {etiquette(premier, 'Départ', couleurs.blanc, couleurs.marine, 'dep')}
              </G>
            ) : null}
            {itineraire.cible.niveau === niveau ? (
              <G>
                <Circle cx={itineraire.cible.x} cy={itineraire.cible.y} r={px(10)} fill={couleurs.marine} stroke={couleurs.jaune} strokeWidth={px(4)} />
                {etiquette(itineraire.cible, 'Arrivée', couleurs.marine, couleurs.blanc, 'arr')}
              </G>
            ) : null}
            {position && position.niveau === niveau ? (
              <G>
                {position.incertitude ? (
                  <Circle cx={position.x} cy={position.y} r={Math.max(position.incertitude, px(12))} fill={BLEU_POSITION} fillOpacity={0.15} stroke={BLEU_POSITION} strokeOpacity={0.4} strokeWidth={px(1)} />
                ) : null}
                {position.cap != null ? (
                  <Path
                    d={`M ${position.x} ${position.y} L ${position.x + Math.cos(position.cap - 0.45) * px(30)} ${position.y + Math.sin(position.cap - 0.45) * px(30)} A ${px(30)} ${px(30)} 0 0 1 ${position.x + Math.cos(position.cap + 0.45) * px(30)} ${position.y + Math.sin(position.cap + 0.45) * px(30)} Z`}
                    fill={BLEU_POSITION}
                    fillOpacity={0.35}
                  />
                ) : null}
                <Circle cx={position.x} cy={position.y} r={px(8)} fill={BLEU_POSITION} stroke={couleurs.blanc} strokeWidth={px(3)} />
              </G>
            ) : null}
          </Svg>
        ) : null}

        {simulation ? (
          <View style={styles.simulation} pointerEvents="none">
            <Text style={styles.simulationTexte}>SIMULATION</Text>
          </View>
        ) : null}
        {sansPlan ? (
          <View style={styles.sansPlan} pointerEvents="none">
            <Text style={styles.sansPlanTexte}>Pas de plan détaillé de ce pont : trajet indicatif.</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.commandes}>
        <BoutonCarte icone="add" libelle="Zoomer" onPress={() => zoomer(1.5)} />
        <BoutonCarte icone="remove" libelle="Dézoomer" onPress={() => zoomer(1 / 1.5)} />
        <BoutonCarte icone="locate-outline" libelle="Centrer sur l’étape" texteVisible="Centrer" onPress={() => cadrer(traceEtape.length ? traceEtape : position && position.niveau === niveau ? [position] : [])} />
      </View>
    </View>
  );
}

function BoutonCarte({ icone, libelle, texteVisible, onPress }: { icone: string; libelle: string; texteVisible?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={libelle} style={({ pressed }) => [styles.boutonCarte, pressed && { opacity: 0.7 }]}>
      <Icone nom={icone} taille={24} />
      {texteVisible ? <Text style={styles.boutonCarteTexte}>{texteVisible}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  racine: { gap: espace.s },
  niveaux: { flexDirection: 'row', gap: espace.s, flexWrap: 'wrap' },
  puce: {
    minHeight: CIBLE_MIN,
    minWidth: CIBLE_MIN + 16,
    paddingHorizontal: espace.m,
    borderRadius: rayons.pilule,
    borderWidth: 2,
    borderColor: couleurs.marine,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.blanc,
  },
  puceActive: { backgroundColor: couleurs.marine },
  puceTexte: { fontFamily: police, fontSize: 16, fontWeight: '700', color: couleurs.marine },
  puceTexteActive: { color: couleurs.blanc },
  cadre: { borderRadius: rayons.l, overflow: 'hidden', backgroundColor: '#E6E9F2', borderWidth: 1, borderColor: couleurs.bordure },
  simulation: {
    position: 'absolute',
    top: espace.s,
    left: espace.s,
    backgroundColor: couleurs.demoFond,
    borderRadius: rayons.s,
    paddingHorizontal: espace.s,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: couleurs.demoTexte,
  },
  simulationTexte: { fontFamily: police, fontSize: 13, fontWeight: '800', letterSpacing: 1.2, color: couleurs.demoTexte },
  sansPlan: { position: 'absolute', bottom: espace.s, left: espace.s, right: espace.s, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: rayons.s, padding: espace.s },
  sansPlanTexte: { ...texte.petit, color: couleurs.texte },
  commandes: { flexDirection: 'row', gap: espace.s, justifyContent: 'flex-end' },
  boutonCarte: {
    minWidth: CIBLE_MIN + 4,
    minHeight: CIBLE_MIN + 4,
    paddingHorizontal: espace.m,
    borderRadius: rayons.m,
    backgroundColor: couleurs.blanc,
    borderWidth: 2,
    borderColor: couleurs.marine,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espace.xs,
  },
  boutonCarteTexte: { fontFamily: police, fontSize: 15, fontWeight: '700', color: couleurs.marine },
});
