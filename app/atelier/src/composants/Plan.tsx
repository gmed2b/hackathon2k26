/**
 * Plan SVG d'un pont, dessiné à partir du GeoJSON du modèle (mètres, repère du navire).
 *
 * - L'unité du SVG est le mètre ; l'axe y est retourné (proue à droite, bâbord en haut).
 * - Molette : zoom autour du pointeur. Glisser : déplacer la vue (ou un point, s'il est déplaçable).
 * - Les pictogrammes et repères gardent une taille fixe à l'écran (échelle inverse du zoom).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ajusterCadre, cadreSurface, centreSurface, centrerSur, cheminSurface, deplacer, depuisSvg, pointsLigne, tailleEtiquette,
  unirCadres, versSvg, viewBox, zoomer, type BoiteVue, type Cadre,
} from '../geo';
import { COULEURS, COULEURS_SIGNALETIQUE, etatSource, positionDe, sourceDe, texte, type IndexModele } from '../modele';
import type { Feature, Gravite, Position, Surface } from '../types';

export interface Calques {
  etiquettes: boolean;
  portes: boolean;
  zones: boolean;
  reperes: boolean;
  lieux: boolean;
  fond: boolean;
  provenance: boolean;
}

export const CALQUES_DEFAUT: Calques = {
  etiquettes: true, portes: true, zones: true, reperes: true, lieux: true, fond: false, provenance: false,
};

export interface TraceItineraire {
  traces: Position[][];
  reperes: { position: Position; type: 'depart' | 'arrivee' | 'liaison'; texte: string }[];
}

export interface Apercu {
  surface?: Surface;
  ligne?: Position[];
  point?: Position;
}

export interface Fond {
  url: string;
  matrice: string;
  largeur: number;
  hauteur: number;
}

interface Props {
  idx: IndexModele;
  pontId: string;
  selection: string | null;
  fermes: Set<string>;
  marques?: Map<string, Gravite>;
  surbrillance?: string[];
  calques: Calques;
  itineraire?: TraceItineraire | null;
  apercu?: Apercu | null;
  modeDessin?: 'rectangle' | null;
  deplacable?: boolean;
  focus?: { position: Position; nonce: number } | null;
  fond?: Fond | null;
  curseur?: string;
  enTete?: ReactNode;
  onClic: (cible: { id: string | null; position: Position }) => void;
  onRectangle?: (a: Position, b: Position) => void;
  onDeplacer?: (id: string, p: Position) => void;
}

const COULEURS_PROVENANCE: Record<string, string> = {
  verifie: '#bfe5b3', 'a-verifier': '#fff5a8', estime: '#ffd59a', fictif: '#f6b3b3', inconnu: '#e0e0e0',
};

const SANS_ETIQUETTE = new Set(['coursive', 'vide', 'local', 'zone-equipage']);

function cadrePont(idx: IndexModele, pontId: string): Cadre | null {
  const pont = idx.parId.get(pontId);
  const unites = idx.parPont.get(pontId)?.unit ?? [];
  const surfaces = [pont?.geometry, ...unites.map(u => u.geometry)].filter(
    (g): g is Surface => !!g && (g.type === 'Polygon' || g.type === 'MultiPolygon'),
  );
  return unirCadres(surfaces.map(cadreSurface));
}

/** Ajuste la boîte au rapport largeur/hauteur de l'écran, autour du même centre. */
function auFormat(b: BoiteVue, l: number, h: number, couvrir = true): BoiteVue {
  if (!l || !h) return b;
  const ratio = h / l;
  const cx = b.x + b.l / 2;
  const cy = b.y + b.h / 2;
  let nl = b.l;
  let nh = b.l * ratio;
  if (couvrir && nh < b.h) {
    nh = b.h;
    nl = b.h / ratio;
  }
  return { x: cx - nl / 2, y: cy - nh / 2, l: nl, h: nh };
}

export const Plan = memo(function Plan(props: Props) {
  const { idx, pontId, calques } = props;
  const conteneur = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [taille, setTaille] = useState({ l: 0, h: 0 });
  const tailleAvant = useRef({ l: 0, h: 0 });
  const pontAjuste = useRef<string | null>(null);
  const [boite, setBoite] = useState<BoiteVue>({ x: 0, y: -50, l: 100, h: 75 });
  const [rect, setRect] = useState<{ a: Position; b: Position } | null>(null);
  const [glisse, setGlisse] = useState<{ id: string; p: Position } | null>(null);
  const geste = useRef<
    | { type: 'vue'; x: number; y: number; cible: string | null; depart: BoiteVue; bouge: boolean }
    | { type: 'rect'; x: number; y: number; cible: string | null; a: Position; bouge: boolean }
    | { type: 'point'; x: number; y: number; cible: string | null; id: string; bouge: boolean }
    | null
  >(null);

  const contenu = idx.parPont.get(pontId);
  const cadre = useMemo(() => cadrePont(idx, pontId), [idx.ponts, pontId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Taille de l'écran.
  useLayoutEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const mesurer = () => setTaille({ l: el.clientWidth, h: el.clientHeight });
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ajuster = useCallback(() => {
    if (cadre) setBoite(ajusterCadre(cadre, taille.l, taille.h, { gauche: 64, haut: 44, droite: 52, bas: 34 }));
  }, [cadre, taille.l, taille.h]);

  // Redimensionnement (panneau qui s'ouvre, fenêtre) : rien ne bouge à l'écran, même coin et même échelle.
  useLayoutEffect(() => {
    const avant = tailleAvant.current;
    tailleAvant.current = taille;
    if (!avant.l || !avant.h || !taille.l || !taille.h) return;
    if (avant.l === taille.l && avant.h === taille.h) return;
    // Si le panneau qui s'ouvre cache l'élément sélectionné, on le ramène au centre.
    const choisi = props.selection ? idx.parId.get(props.selection) : undefined;
    const p = choisi ? positionDe(choisi, idx.parId) : null;
    setBoite(b => {
      const n = { x: b.x, y: b.y, l: (b.l * taille.l) / avant.l, h: (b.h * taille.h) / avant.h };
      if (!p) return n;
      const [X, Y] = versSvg(p);
      const m = Math.min(n.l, n.h) * 0.08;
      if (X > n.x + m && X < n.x + n.l - m && Y > n.y + m && Y < n.y + n.h - m) return n;
      return { ...n, x: X - n.l / 2, y: Y - n.h / 2 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taille]);

  // Nouveau pont : on montre tout le pont, une fois (une modification ne doit pas faire bouger la vue).
  useLayoutEffect(() => {
    if (!cadre || !taille.l || !taille.h || pontAjuste.current === pontId) return;
    pontAjuste.current = pontId;
    ajuster();
  }, [pontId, cadre, taille.l, taille.h, ajuster]);

  // Recentrage demandé (recherche, contrôle, étape d'itinéraire).
  useEffect(() => {
    if (props.focus) setBoite(b => auFormat(centrerSur(b, props.focus!.position, 45), taille.l, taille.h, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.focus?.nonce]);

  const versModele = useCallback((x: number, y: number): Position => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!s || !m) return [0, 0];
    const p = new DOMPoint(x, y).matrixTransform(m.inverse());
    return depuisSvg([p.x, p.y]);
  }, []);

  // Molette : zoom autour du pointeur (écouteur natif, non passif, pour empêcher le défilement de la page).
  useEffect(() => {
    const s = svg.current;
    if (!s) return;
    const roue = (e: WheelEvent) => {
      e.preventDefault();
      const m = s.getScreenCTM();
      if (!m) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      const intensite = e.ctrlKey ? 0.01 : 0.0015;
      setBoite(b => zoomer(b, Math.exp(e.deltaY * intensite), [p.x, p.y]));
    };
    s.addEventListener('wheel', roue, { passive: false });
    return () => s.removeEventListener('wheel', roue);
  }, []);

  const metresParPixel = boite.l / Math.max(taille.l, 1);
  const pixelsParMetre = 1 / metresParPixel;
  const niveauZoom = Math.round(Math.log2(pixelsParMetre) * 3) / 3;

  // --- gestes -----------------------------------------------------------------------------------
  const debut = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return;
    const cible = (e.target as Element).closest('[data-id]');
    const id = cible?.getAttribute('data-id') ?? null;
    const peutDeplacer = props.deplacable && cible?.getAttribute('data-deplacable') === 'oui' && e.button === 0 && !e.altKey;
    // La capture renvoie ensuite tous les événements au SVG : on retient ici l'élément visé.
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const base = { x: e.clientX, y: e.clientY, cible: id, bouge: false };
    if (peutDeplacer && id) {
      geste.current = { ...base, type: 'point', id };
    } else if (props.modeDessin === 'rectangle' && e.button === 0 && !e.altKey) {
      geste.current = { ...base, type: 'rect', a: versModele(e.clientX, e.clientY) };
    } else {
      geste.current = { ...base, type: 'vue', depart: boite };
    }
  };

  const mouvement = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = geste.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.bouge && Math.hypot(dx, dy) < 4) return;
    g.bouge = true;
    if (g.type === 'vue') setBoite(deplacer(g.depart, dx * metresParPixel, dy * metresParPixel));
    else if (g.type === 'rect') setRect({ a: g.a, b: versModele(e.clientX, e.clientY) });
    else setGlisse({ id: g.id, p: versModele(e.clientX, e.clientY) });
  };

  const fin = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = geste.current;
    geste.current = null;
    if (!g) return;
    const p = versModele(e.clientX, e.clientY);
    if (!g.bouge) {
      props.onClic({ id: g.cible, position: p });
      return;
    }
    if (g.type === 'rect') {
      setRect(null);
      if (Math.abs(p[0] - g.a[0]) >= 0.3 && Math.abs(p[1] - g.a[1]) >= 0.3) props.onRectangle?.(g.a, p);
    } else if (g.type === 'point') {
      setGlisse(null);
      props.onDeplacer?.(g.id, p);
    }
  };

  // --- couches mémorisées (ne changent pas pendant un déplacement de la vue) -----------------------
  const unites = useMemo(() => {
    const liste = [...(contenu?.unit ?? [])];
    const rang = (u: Feature) => (u.properties.cf?.type === 'coursive' ? 0 : u.properties.cf?.type === 'vide' ? 2 : 1);
    return liste.sort((a, b) => rang(a) - rang(b));
  }, [contenu?.unit]);

  const coucheUnites = useMemo(
    () => (
      <g className="couche-unites">
        {unites.map(u => {
          const type = u.properties.cf?.type ?? 'autre';
          const etat = etatSource(sourceDe(u)).niveau;
          const remplissage = calques.provenance ? COULEURS_PROVENANCE[etat] : COULEURS[type] ?? '#f2f2f2';
          const classes = ['u', `t-${type}`, `p-${etat}`];
          if (props.fermes.has(u.id)) classes.push('ferme');
          return (
            <path
              key={u.id}
              data-id={u.id}
              className={classes.join(' ')}
              d={cheminSurface(u.geometry as Surface)}
              fill={type === 'vide' && !calques.provenance ? 'none' : remplissage}
              fillRule="evenodd"
            >
              <title>{texte(u.properties.name) ?? u.properties.cf?.numero ?? u.id}</title>
            </path>
          );
        })}
      </g>
    ),
    [unites, props.fermes, calques.provenance],
  );

  const coucheEtiquettes = useMemo(() => {
    if (!calques.etiquettes) return null;
    // Un garage porte souvent le nom de sa zone : la zone l'affiche déjà.
    const nomsZones = new Set(calques.zones ? (contenu?.section ?? []).map(s => texte(s.properties.name)) : []);
    return (
      <g className="couche-etiquettes" aria-hidden>
        {unites.map(u => {
          const cf = u.properties.cf ?? {};
          const nom = texte(u.properties.name) ?? '';
          const etiquette: string = cf.numero ?? (SANS_ETIQUETTE.has(cf.type) || nomsZones.has(nom) ? '' : nom);
          if (!etiquette) return null;
          const g = u.geometry as Surface;
          const c = cadreSurface(g);
          const { taille: t, pivote } = tailleEtiquette(c.maxx - c.minx, c.maxy - c.miny, etiquette.length);
          if (t * pixelsParMetre < 6.5) return null; // trop petit pour être lu à ce zoom
          const dp = (u.properties.display_point?.coordinates as Position | undefined) ?? centreSurface(g);
          const [X, Y] = versSvg(dp);
          return (
            <text
              key={u.id}
              x={X}
              y={Y}
              fontSize={Math.min(t, 14 * metresParPixel)}
              className={cf.numero ? 'etiquette etiquette-numero' : 'etiquette'}
              transform={pivote ? `rotate(-90 ${X} ${Y})` : undefined}
            >
              {etiquette}
            </text>
          );
        })}
      </g>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unites, calques.etiquettes, calques.zones, contenu?.section, niveauZoom]);

  const couchePortes = useMemo(() => {
    if (!calques.portes) return null;
    return (
      <g className="couche-portes">
        {(contenu?.opening ?? []).map(o => {
          if (o.geometry?.type !== 'LineString') return null;
          const pts = pointsLigne(o.geometry.coordinates);
          return (
            <g key={o.id} data-id={o.id} className={props.fermes.has(o.id) ? 'porte ferme' : 'porte'}>
              <polyline className="porte-zone" points={pts} />
              <polyline className="porte-trait" points={pts} />
              <title>{texte(o.properties.name) ?? 'Porte'}</title>
            </g>
          );
        })}
      </g>
    );
  }, [contenu?.opening, calques.portes, props.fermes]);

  const coucheZones = useMemo(() => {
    if (!calques.zones) return null;
    return (
      <g className="couche-zones">
        {(contenu?.section ?? []).map(s => {
          const couleur = COULEURS_SIGNALETIQUE[String(s.properties.cf?.couleur ?? '').toLowerCase()] ?? '#252b6a';
          return (
            <path
              key={s.id}
              data-id={s.id}
              className="zone"
              d={cheminSurface(s.geometry as Surface)}
              stroke={couleur}
              fillRule="evenodd"
            >
              <title>{texte(s.properties.name) ?? s.id}</title>
            </path>
          );
        })}
      </g>
    );
  }, [contenu?.section, calques.zones]);

  const selection = props.selection ? idx.parId.get(props.selection) : undefined;
  const k = metresParPixel; // pour dessiner en pixels : scale(k)

  const contourSelection = (f: Feature | undefined, classe: string) => {
    if (!f) return null;
    const ids = f.feature_type === 'relationship' ? (f.properties.intermediary ?? []).map((r: { id: string }) => r.id) : [f.id];
    return ids.map((id: string) => {
      const g = idx.parId.get(id);
      if (!g?.geometry || pontDuTrace(idx, g) !== pontId) return null;
      if (g.geometry.type === 'Polygon' || g.geometry.type === 'MultiPolygon')
        return <path key={id + classe} className={classe} d={cheminSurface(g.geometry)} fillRule="evenodd" />;
      if (g.geometry.type === 'LineString') return <polyline key={id + classe} className={classe} points={pointsLigne(g.geometry.coordinates)} />;
      return null;
    });
  };

  const points: { f: Feature; type: 'repere' | 'amenity' | 'anchor' }[] = [
    ...(calques.lieux ? (contenu?.amenity ?? []).map(f => ({ f, type: 'amenity' as const })) : []),
    ...(calques.lieux ? (contenu?.anchor ?? []).map(f => ({ f, type: 'anchor' as const })) : []),
    ...(calques.reperes ? (contenu?.repere ?? []).map(f => ({ f, type: 'repere' as const })) : []),
  ];

  const apercuRect = rect ? cheminSurface({ type: 'Polygon', coordinates: [[rect.a, [rect.b[0], rect.a[1]], rect.b, [rect.a[0], rect.b[1]], rect.a]] }) : null;

  return (
    <div className="plan" ref={conteneur} style={{ cursor: props.curseur }}>
      {props.enTete}
      <svg
        ref={svg}
        className={props.fond && calques.fond ? 'plan-svg avec-fond' : 'plan-svg'}
        viewBox={viewBox(boite)}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={debut}
        onPointerMove={mouvement}
        onPointerUp={fin}
        onPointerCancel={() => {
          geste.current = null;
          setRect(null);
          setGlisse(null);
        }}
        onContextMenu={e => e.preventDefault()}
        role="img"
        aria-label={`Plan du ${texte(idx.parId.get(pontId)?.properties.name) ?? pontId}`}
      >
        <defs>
          <pattern id="hachures" width="0.8" height="0.8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="0.8" height="0.8" fill="#fde2e2" />
            <line x1="0" y1="0" x2="0" y2="0.8" stroke="#d8000c" strokeWidth="0.28" />
          </pattern>
          <marker id="fleche" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#252b6a" />
          </marker>
        </defs>
        {props.fond && calques.fond && (
          <image
            href={props.fond.url}
            width={props.fond.largeur}
            height={props.fond.hauteur}
            transform={props.fond.matrice}
            className="fond"
            preserveAspectRatio="none"
          />
        )}
        {coucheUnites}
        {coucheZones}
        {couchePortes}
        {coucheEtiquettes}
        {props.marques && (
          <g className="couche-marques">
            {[...props.marques].map(([id, gravite]) => {
              const f = idx.parId.get(id);
              return f ? contourSelection(f, `marque marque-${gravite}`) : null;
            })}
          </g>
        )}
        {props.surbrillance?.map(id => contourSelection(idx.parId.get(id), 'surbrillance'))}
        {contourSelection(selection, 'contour-selection')}
        {props.itineraire && (
          <g className="couche-itineraire">
            {props.itineraire.traces.map((t, i) => (
              <g key={i}>
                <polyline className="trajet-bord" points={pointsLigne(t)} />
                <polyline className="trajet" points={pointsLigne(t)} markerMid="url(#fleche)" />
              </g>
            ))}
          </g>
        )}
        {apercuRect && <path className="apercu" d={apercuRect} />}
        {props.apercu?.surface && <path className="apercu" d={cheminSurface(props.apercu.surface)} />}
        {props.apercu?.ligne && <polyline className="apercu-porte" points={pointsLigne(props.apercu.ligne)} />}
        <g className="couche-points">
          {points.map(({ f, type }) => {
            const pos = glisse?.id === f.id ? glisse.p : (f.geometry as { coordinates: Position }).coordinates;
            const [X, Y] = versSvg(pos);
            const choisi = props.selection === f.id || (type === 'anchor' && props.selection === idx.occupantDe.get(f.id)?.id);
            return (
              <g
                key={f.id}
                data-id={f.id}
                data-deplacable="oui"
                className={`point point-${type}${choisi ? ' point-choisi' : ''}${props.deplacable ? ' point-mobile' : ''}`}
                transform={`translate(${X} ${Y}) scale(${k})`}
              >
                <PictoPoint f={f} type={type} idx={idx} />
              </g>
            );
          })}
          {props.apercu?.point && (
            <g className="point point-apercu" transform={`translate(${versSvg(props.apercu.point).join(' ')}) scale(${k})`}>
              <circle r="7" />
            </g>
          )}
        </g>
        {calques.zones && (
          <g className="couche-noms-zones" aria-hidden>
            {(contenu?.section ?? []).map(s => {
              const dp = (s.properties.display_point?.coordinates as Position | undefined) ?? centreSurface(s.geometry as Surface);
              const [X, Y] = versSvg(dp);
              return (
                <g key={s.id} data-id={s.id} transform={`translate(${X} ${Y}) scale(${k})`} className="nom-zone">
                  <text y="-14">{texte(s.properties.name)}</text>
                </g>
              );
            })}
          </g>
        )}
        {props.itineraire && (
          <g className="couche-etapes">
            {props.itineraire.reperes.map((r, i) => {
              const [X, Y] = versSvg(r.position);
              return (
                <g key={i} transform={`translate(${X} ${Y}) scale(${k})`} className={`etape etape-${r.type}`}>
                  <circle r={r.type === 'liaison' ? 9 : 11} />
                  <text dy="0.35em">{r.type === 'depart' ? 'D' : r.type === 'arrivee' ? 'A' : r.texte}</text>
                </g>
              );
            })}
          </g>
        )}
      </svg>
      <div className="plan-zoom" role="group" aria-label="Zoom">
        <button
          type="button"
          title="Rapprocher"
          onClick={() => setBoite(b => zoomer(b, 0.7, [b.x + b.l / 2, b.y + b.h / 2]))}
        >
          +
        </button>
        <button type="button" title="Éloigner" onClick={() => setBoite(b => zoomer(b, 1 / 0.7, [b.x + b.l / 2, b.y + b.h / 2]))}>
          −
        </button>
        <button type="button" title="Tout le pont" onClick={ajuster}>
          ⤢
        </button>
      </div>
      <Echelle pixelsParMetre={pixelsParMetre} />
    </div>
  );
});

/** Pont sur lequel une feature est dessinée (unités, portes, zones, repères ; ancres et aménités par leur espace). */
function pontDuTrace(idx: IndexModele, f: Feature): string | null {
  if (typeof f.properties.level_id === 'string') return f.properties.level_id;
  const u = idx.parId.get(f.feature_type === 'anchor' ? f.properties.unit_id : f.properties.unit_ids?.[0]);
  return (u?.properties.level_id as string | undefined) ?? null;
}

function Echelle({ pixelsParMetre }: { pixelsParMetre: number }) {
  const choix = [1, 2, 5, 10, 20, 50, 100];
  const m = choix.find(c => c * pixelsParMetre >= 60) ?? 100;
  return (
    <div className="plan-echelle" aria-label={`Échelle : ${m} mètres`}>
      <span style={{ width: m * pixelsParMetre }} />
      {m} m
    </div>
  );
}

/** Pictogramme d'un point, dessiné en pixels autour de (0, 0). */
function PictoPoint({ f, type, idx }: { f: Feature; type: 'repere' | 'amenity' | 'anchor'; idx: IndexModele }) {
  if (type === 'repere') {
    const code = f.properties.code ?? '';
    return (
      <>
        <rect x="-7" y="-7" width="14" height="14" rx="2" className="qr-fond" />
        <path d="M-4.5 -4.5h3.5v3.5h-3.5zM1 -4.5h3.5v3.5h-3.5zM-4.5 1h3.5v3.5h-3.5zM1.5 1.5h1.5v1.5h-1.5zM3 3h1.5v1.5h-1.5z" className="qr-motif" />
        {code && (
          <text x="10" dy="0.35em" className="qr-code">
            {code}
          </text>
        )}
        <title>{`Repère ${code}`}</title>
      </>
    );
  }
  const occupant = type === 'anchor' ? idx.occupantDe.get(f.id) : undefined;
  const categorie: string = (occupant ?? f).properties.category ?? '';
  const nom = texte((occupant ?? f).properties.name) ?? '';
  return (
    <>
      <circle r="9" className={type === 'anchor' ? 'picto-fond picto-lieu' : 'picto-fond picto-equipement'} />
      <Glyphe categorie={categorie} />
      <title>{nom}</title>
    </>
  );
}

/** Glyphes simples, dessinés à la main en 12 × 12 px. */
function Glyphe({ categorie }: { categorie: string }) {
  const c = categorie.split('.')[0];
  switch (c) {
    case 'restaurant':
    case 'foodcourt':
    case 'cafeteria':
      return <path className="glyphe" d="M-3.5 -5v4M-2 -5v4M-0.5 -5v4M-3.5 -1h3v6M3 -5c-1.5 1-1.5 4 0 5v5" />;
    case 'bar':
      return <path className="glyphe" d="M-4 -4.5h8l-4 4.5v4.5M-2.5 4.5h5" />;
    case 'cafe':
      return <path className="glyphe" d="M-4.5 -2h7v3a3.5 3.5 0 0 1-7 0zM2.5 -1h1.5a1.5 1.5 0 0 1 0 3h-1.5M-3 5h5" />;
    case 'shopping':
    case 'giftshops':
    case 'dutyfree':
    case 'conveniencestore':
      return <path className="glyphe" d="M-4.5 -2h9l-1 7h-7zM-2 -2v-1.5a2 2 0 0 1 4 0v1.5" />;
    case 'kidsplay':
    case 'entertainment':
      return <path className="glyphe glyphe-plein" d="M0 -5.5l1.6 3.4 3.7.4-2.8 2.5.8 3.7L0 2.6l-3.3 1.9.8-3.7-2.8-2.5 3.7-.4z" />;
    case 'restroom':
      return (
        <text className="glyphe-texte" dy="0.35em">
          WC
        </text>
      );
    case 'information':
    case 'guestservices':
      return (
        <text className="glyphe-texte" dy="0.35em">
          i
        </text>
      );
    case 'seating':
      return <path className="glyphe" d="M-3 -5v6h6v4M-3 1v4M-3 1h-1" />;
    case 'animalreliefarea':
    case 'pets':
      return (
        <g className="glyphe-plein">
          <circle cx="-3" cy="-2" r="1.3" />
          <circle cx="-1" cy="-4.5" r="1.3" />
          <circle cx="1.8" cy="-4.5" r="1.3" />
          <circle cx="3.6" cy="-2" r="1.3" />
          <ellipse cx="0.3" cy="2" rx="3" ry="2.6" />
        </g>
      );
    case 'firstaid':
    case 'defibrillator':
      return <path className="glyphe glyphe-epais" d="M0 -4.5v9M-4.5 0h9" />;
    default:
      return <circle r="2.2" className="glyphe-plein" />;
  }
}
