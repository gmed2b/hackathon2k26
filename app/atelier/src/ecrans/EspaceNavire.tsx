/**
 * L'espace de travail d'un navire : plan du pont au centre, un panneau par onglet à gauche, les propriétés de
 * l'élément choisi à droite. Le catalogue et les affiches occupent toute la largeur.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { Chargement, Erreur, useChargement, useNavigation, useNotifier } from '../commun';
import { CALQUES_DEFAUT, Plan, type Apercu, type Calques, type Fond, type TraceItineraire } from '../composants/Plan';
import { Proprietes, type Edition } from '../composants/Proprietes';
import { matriceFond, rectangle, segmentPorte, segmentSurBord, centreSurface, arrondir } from '../geo';
import {
  avecFeature, codeRepereSuivant, espaceContenant, indexer, nomDe, pontDe, positionDe, sansFeature, SOURCE_ATELIER, texte,
} from '../modele';
import type { Onglet } from '../route';
import type { Feature, Gravite, Position, Surface } from '../types';
import { Contexte, type ContexteNavire } from './contexte';
import { PanneauPlan, type Outil } from './PanneauPlan';
import { PanneauControles } from './PanneauControles';
import { ITINERAIRE_VIDE, PanneauItineraire, type EtatItineraire, type PointItineraire } from './PanneauItineraire';
import { PanneauExploitation } from './PanneauExploitation';
import { PanneauPublier } from './PanneauPublier';
import { Catalogue } from './Catalogue';
import { Affiches } from './Affiches';

const ONGLETS: { id: Onglet; libelle: string }[] = [
  { id: 'plan', libelle: 'Plan' },
  { id: 'controles', libelle: 'Contrôles' },
  { id: 'itineraire', libelle: 'Itinéraire de test' },
  { id: 'exploitation', libelle: 'Exploitation' },
  { id: 'publier', libelle: 'Publier' },
  { id: 'catalogue', libelle: 'Catalogue des cabines' },
  { id: 'affiches', libelle: 'Affiches QR' },
];

const GRAVITES: Gravite[] = ['erreur', 'alerte', 'info'];

export function EspaceNavire({ code }: { code: string }) {
  const { route, aller, remplacer } = useNavigation();
  const notifier = useNotifier();
  const charge = useChargement(() => api.brouillon(code), [code]);
  const fermeturesC = useChargement(() => api.fermetures(code), [code]);
  const controlesC = useChargement(() => api.controles(code), [code]);
  const versionsC = useChargement(() => api.versions(code), [code]);

  if (charge.erreur && !charge.donnees) return <Erreur erreur={charge.erreur} reessayer={charge.recharger} />;
  if (!charge.donnees) return <Chargement texte={`Chargement du brouillon de ${code}…`} />;
  if (route.ecran !== 'navire') return null;

  return (
    <Espace
      code={code}
      onglet={route.onglet}
      pontRoute={route.pont}
      selRoute={route.sel}
      aller={aller}
      remplacer={remplacer}
      notifier={notifier}
      charge={charge as Required<typeof charge> & { donnees: NonNullable<typeof charge.donnees> }}
      fermeturesC={fermeturesC}
      controlesC={controlesC}
      versionsC={versionsC}
    />
  );
}

type Charge<T> = ReturnType<typeof useChargement<T>>;

function Espace(props: {
  code: string;
  onglet: Onglet;
  pontRoute?: string;
  selRoute?: string;
  aller: ReturnType<typeof useNavigation>['aller'];
  remplacer: ReturnType<typeof useNavigation>['remplacer'];
  notifier: ReturnType<typeof useNotifier>;
  charge: Charge<Awaited<ReturnType<typeof api.brouillon>>> & { donnees: Awaited<ReturnType<typeof api.brouillon>> };
  fermeturesC: Charge<Awaited<ReturnType<typeof api.fermetures>>>;
  controlesC: Charge<Awaited<ReturnType<typeof api.controles>>>;
  versionsC: Charge<Awaited<ReturnType<typeof api.versions>>>;
}) {
  const { code, onglet, charge, fermeturesC, controlesC, versionsC, notifier } = props;
  const brouillon = charge.donnees;
  const modele = brouillon.modele;
  const idx = useMemo(() => indexer(modele), [modele]);

  const pontDefaut = useMemo(() => {
    const ponts = idx.ponts;
    return (ponts.find(p => p.properties.category !== 'parking' && (idx.parPont.get(p.id)?.unit.length ?? 0) > 0) ?? ponts[0])?.id ?? '';
  }, [idx]);
  const pontId = props.pontRoute && idx.parId.has(props.pontRoute) ? props.pontRoute : pontDefaut;
  const selection = props.selRoute && idx.parId.has(props.selRoute) ? props.selRoute : null;

  const [focus, setFocus] = useState<{ position: Position; nonce: number } | null>(null);
  const [calques, setCalques] = useState<Calques>(CALQUES_DEFAUT);
  const [outil, setOutil] = useState<Outil>('selection');
  const [edition, setEdition] = useState<Edition | null>(null);
  const [porteA, setPorteA] = useState<string | null>(null);
  const [etatItineraire, setEtatItineraire] = useState<EtatItineraire>(ITINERAIRE_VIDE);
  const itineraire = etatItineraire.resultat;
  const [choixPoint, setChoixPoint] = useState<'depart' | 'arrivee' | null>(null);

  const routeNavire = useCallback(
    (patch: { onglet?: Onglet; pont?: string; sel?: string | null }, historique = false) => {
      const r = {
        ecran: 'navire' as const,
        code,
        onglet: patch.onglet ?? onglet,
        pont: patch.pont ?? pontId,
        sel: patch.sel === null ? undefined : (patch.sel ?? selection ?? undefined),
      };
      (historique ? props.aller : props.remplacer)(r);
    },
    [code, onglet, pontId, selection, props.aller, props.remplacer],
  );

  // Contrôles relancés peu après chaque modification (le calcul du graphe prend une seconde).
  const minuteur = useRef<number>(0);
  const planifierControles = useCallback(() => {
    window.clearTimeout(minuteur.current);
    minuteur.current = window.setTimeout(() => void controlesC.recharger(), 1200);
  }, [controlesC]);
  useEffect(() => () => window.clearTimeout(minuteur.current), []);

  const fermetures = fermeturesC.donnees ?? [];
  const fermes = useMemo(() => {
    const s = new Set<string>();
    for (const f of fermetures) {
      s.add(f.id);
      const liaison = idx.parId.get(f.id);
      if (liaison?.feature_type === 'relationship') for (const r of liaison.properties.intermediary ?? []) s.add(r.id);
    }
    return s;
  }, [fermetures, idx]);

  const versions = versionsC.donnees ?? [];
  const derniere = versions[versions.length - 1];
  const aPublier = !derniere || derniere.empreinte !== brouillon.empreinte;

  const contexte: ContexteNavire = {
    code,
    brouillon,
    idx,
    pontId,
    selection,
    fermetures,
    fermes,
    controles: controlesC.donnees,
    controlesEnCours: controlesC.enCours,
    versions,
    changerPont: id => {
      setEdition(null);
      setPorteA(null);
      routeNavire({ pont: id, sel: selection && pontDe(idx.parId.get(selection)!, idx.parId) === id ? selection : null });
    },
    selectionner: (id, options) => {
      setEdition(null);
      if (!id) return routeNavire({ sel: null });
      const f = idx.parId.get(id);
      if (!f) {
        notifier(`${id} n’existe pas dans le brouillon.`, 'erreur');
        return;
      }
      let pont = options?.pont ?? pontDe(f, idx.parId) ?? pontId;
      if (f.feature_type === 'relationship' && (f.properties.intermediary ?? []).some((r: { id: string }) => idx.parId.get(r.id)?.properties.level_id === pontId))
        pont = pontId;
      routeNavire({ sel: id, pont, onglet: options?.onglet ?? (onglet === 'catalogue' || onglet === 'affiches' ? 'plan' : onglet) }, !!options?.onglet && options.onglet !== onglet);
      if (options?.centrer) {
        const p = f.feature_type === 'relationship'
          ? positionDe(idx.parId.get((f.properties.intermediary ?? []).find((r: { id: string }) => idx.parId.get(r.id)?.properties.level_id === pont)?.id) ?? f, idx.parId)
          : positionDe(f, idx.parId);
        if (p) setFocus({ position: p, nonce: Date.now() });
      }
    },
    centrer: p => setFocus({ position: p, nonce: Date.now() }),
    enregistrer: async f => {
      const r = await api.poser(code, f);
      charge.definir(d => d && { ...d, empreinte: r.empreinte, modele: avecFeature(d.modele, f) });
      planifierControles();
      return r.problemes;
    },
    supprimer: async id => {
      const r = await api.retirer(code, id);
      charge.definir(d => d && { ...d, empreinte: r.empreinte, modele: sansFeature(d.modele, id) });
      planifierControles();
    },
    fermer: async (id, motif) => {
      await api.fermer(code, id, motif);
      await fermeturesC.recharger();
      notifier(`${nomDe(idx.parId.get(id)!, idx.parId)} est fermé : les itinéraires l’évitent.`, 'succes');
    },
    rouvrir: async id => {
      await api.rouvrir(code, id);
      await fermeturesC.recharger();
      notifier('Rouvert.', 'succes');
    },
    rechargerControles: controlesC.recharger,
    rechargerVersions: versionsC.recharger,
    rechargerBrouillon: charge.recharger,
    mettreAJourCatalogue: async (numero, attributs) => {
      const r = await api.cabine(code, numero, attributs);
      charge.definir(d => d && { ...d, empreinte: r.empreinte, catalogue: { ...d.catalogue, cabines: { ...(d.catalogue.cabines ?? {}), [numero]: attributs } } });
      planifierControles();
    },
  };

  // Échap : on abandonne l'outil, le brouillon de création ou la sélection.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (choixPoint) setChoixPoint(null);
      else if (edition || porteA) {
        setEdition(null);
        setPorteA(null);
      } else if (outil !== 'selection') setOutil('selection');
      else contexte.selectionner(null);
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  // Calque du plan général (GET /atelier/navires/{code}/fonds/{pont}, avec le jeton : d'où le passage par un Blob).
  const [fond, setFond] = useState<Fond | null>(null);
  const planFond = idx.parId.get(pontId)?.properties.cf?.plan_fond as { fichier?: string; affine?: number[] } | null | undefined;
  useEffect(() => {
    setFond(null);
    if (!planFond?.fichier || !planFond.affine) return;
    let annule = false;
    let url: string | null = null;
    const img = new Image();
    api.fond(code, pontId).then(blob => {
      if (annule) return;
      url = URL.createObjectURL(blob);
      img.onload = () => !annule && setFond({ url: url!, matrice: matriceFond(planFond.affine!), largeur: img.naturalWidth, hauteur: img.naturalHeight });
      img.src = url;
    }).catch(() => { /* pas de fond : le plan reste lisible sans */ });
    return () => {
      annule = true;
      img.onload = null;
      if (url) URL.revokeObjectURL(url);
    };
  }, [code, pontId, planFond?.fichier, planFond?.affine?.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- création ------------------------------------------------------------------------------------
  const nouvelleSource = () => ({ ...SOURCE_ATELIER });

  const creerEspace = (a: Position, b: Position) => {
    const geometrie = rectangle(a, b);
    const centre = centreSurface(geometrie);
    setEdition({
      nouveau: true,
      feature: {
        type: 'Feature',
        id: '',
        feature_type: 'unit',
        geometry: geometrie,
        properties: {
          category: 'unspecified',
          level_id: pontId,
          accessibility: null,
          restriction: null,
          display_point: { type: 'Point', coordinates: [arrondir(centre[0], 2), arrondir(centre[1], 2)] },
          cf: { type: 'autre', numero: null, source: nouvelleSource() },
        },
      },
    });
  };

  const creerPorte = (a: string, b: string | 'exterieur', clic: Position) => {
    const ua = idx.parId.get(a)!;
    const ub = b === 'exterieur' ? null : idx.parId.get(b)!;
    const segment = ub ? segmentPorte(ua.geometry as Surface, ub.geometry as Surface) : segmentSurBord(ua.geometry as Surface, clic);
    setEdition({
      nouveau: true,
      feature: {
        type: 'Feature',
        id: '',
        feature_type: 'opening',
        geometry: { type: 'LineString', coordinates: segment },
        properties: {
          category: 'pedestrian',
          level_id: pontId,
          accessibility: null,
          door: { type: 'swinging', automatic: false, material: null },
          cf: { unites: ub ? [a, b] : [a, 'exterieur'], source: nouvelleSource() },
        },
      },
    });
    setPorteA(null);
  };

  const creerRepere = (p: Position, unite: Feature) => {
    const pont = idx.parId.get(pontId)!;
    const codeR = codeRepereSuivant(
      texte(pont.properties.short_name) ?? '',
      (idx.parPont.get(pontId)?.repere ?? []).map(r => String(r.properties.code ?? '')),
    );
    setEdition({
      nouveau: true,
      feature: {
        type: 'Feature',
        id: '',
        feature_type: 'repere',
        geometry: { type: 'Point', coordinates: [arrondir(p[0], 2), arrondir(p[1], 2)] },
        properties: {
          type: 'qr',
          code: codeR,
          level_id: pontId,
          unit_id: unite.id,
          contenu: `cfnav://${code}/repere/${codeR}`,
          orientation_deg: null,
          hauteur_m: null,
          taille_m: null,
          source: nouvelleSource(),
        },
      },
    });
  };

  const creerLieu = (p: Position, unite: Feature) => {
    const position: Position = [arrondir(p[0], 2), arrondir(p[1], 2)];
    setEdition({
      nouveau: true,
      feature: {
        type: 'Feature',
        id: '',
        feature_type: 'anchor',
        geometry: { type: 'Point', coordinates: position },
        properties: { unit_id: unite.id, address_id: null },
      },
      lie: {
        type: 'Feature',
        id: '',
        feature_type: 'occupant',
        geometry: null,
        properties: { category: 'restaurant', name: { fr: '' }, anchor_id: '', hours: null, cf: { description: null, source: nouvelleSource() } },
      },
    });
  };

  const creerEquipement = (p: Position, unite: Feature) => {
    setEdition({
      nouveau: true,
      feature: {
        type: 'Feature',
        id: '',
        feature_type: 'amenity',
        geometry: { type: 'Point', coordinates: [arrondir(p[0], 2), arrondir(p[1], 2)] },
        properties: { category: 'restroom', unit_ids: [unite.id], accessibility: null, hours: null, cf: { description: null, source: nouvelleSource() } },
      },
    });
  };

  // --- clics sur le plan ---------------------------------------------------------------------------
  const referenceDuClic = (id: string | null, p: Position): PointItineraire => {
    const f = id ? idx.parId.get(id) : undefined;
    const nomPont = texte(idx.parId.get(pontId)?.properties.short_name) ?? pontId;
    if (f?.feature_type === 'unit' && f.properties.cf?.numero) return { saisie: `Cabine ${f.properties.cf.numero}`, reference: String(f.properties.cf.numero) };
    if (f?.feature_type === 'repere') return { saisie: `Repère ${f.properties.code}`, reference: String(f.properties.code ?? f.id) };
    if (f?.feature_type === 'anchor' || f?.feature_type === 'amenity' || f?.feature_type === 'section') return { saisie: nomDe(f, idx.parId), reference: f.id };
    if (f?.feature_type === 'unit' && !(f.properties.cf?.traversable ?? ['coursive', 'hall', 'palier', 'garage', 'pont-exterieur', 'restaurant', 'bar', 'self', 'salon', 'reception', 'amphi', 'escalier', 'ascenseur'].includes(f.properties.cf?.type)))
      return { saisie: nomDe(f, idx.parId), reference: f.id };
    return { saisie: `Point du plan (pont ${nomPont}, x ${p[0].toFixed(1)}, y ${p[1].toFixed(1)})`, reference: `pos:${pontId}:${p[0].toFixed(2)}:${p[1].toFixed(2)}` };
  };

  const surClic = ({ id, position }: { id: string | null; position: Position }) => {
    if (choixPoint) {
      setEtatItineraire(e => ({ ...e, [choixPoint]: referenceDuClic(id, position) }));
      setChoixPoint(null);
      return;
    }
    const f = id ? idx.parId.get(id) : undefined;
    if (onglet === 'plan' && outil !== 'selection') {
      const unite = f?.feature_type === 'unit' ? f : espaceContenant(idx, pontId, position);
      if (outil === 'porte') {
        if (!unite) return notifier('Cliquez dans un espace.', 'info');
        if (!porteA) {
          setPorteA(unite.id);
          setEdition(null);
        } else if (unite.id !== porteA) creerPorte(porteA, unite.id, position);
        return;
      }
      if (outil === 'repere' || outil === 'lieu' || outil === 'equipement') {
        if (!unite) return notifier('Cliquez dans un espace : le point doit être rattaché à un espace.', 'info');
        if (outil === 'repere') return creerRepere(position, unite);
        return outil === 'lieu' ? creerLieu(position, unite) : creerEquipement(position, unite);
      }
      return; // espace : le rectangle se dessine en glissant
    }
    const choix = f?.feature_type === 'anchor' ? (idx.occupantDe.get(f.id)?.id ?? f.id) : (id ?? null);
    contexte.selectionner(choix);
  };

  const surDeplacer = async (id: string, p: Position) => {
    const f = idx.parId.get(id);
    if (!f) return;
    const suite: Feature = structuredClone(f);
    suite.geometry = { type: 'Point', coordinates: [arrondir(p[0], 2), arrondir(p[1], 2)] };
    const unite = espaceContenant(idx, pontId, p);
    if (unite) {
      if (f.feature_type === 'amenity') suite.properties.unit_ids = [unite.id, ...(f.properties.unit_ids ?? []).slice(1)];
      else suite.properties.unit_id = unite.id;
    }
    try {
      const problemes = await contexte.enregistrer(suite);
      notifier(problemes.length ? `Déplacé, avec ${problemes.length} problème(s) de schéma.` : `${nomDe(f, idx.parId)} déplacé${unite ? ` (${nomDe(unite)})` : ''}.`, problemes.length ? 'erreur' : 'succes');
    } catch (e) {
      notifier.erreur(e);
    }
  };

  // --- ce que montre le plan selon l'onglet -------------------------------------------------------------
  const marques = useMemo(() => {
    if (onglet !== 'controles' || !controlesC.donnees) return undefined;
    const m = new Map<string, Gravite>();
    for (const p of controlesC.donnees.problemes) {
      if (!p.feature) continue;
      const avant = m.get(p.feature);
      if (!avant || GRAVITES.indexOf(p.gravite) < GRAVITES.indexOf(avant)) m.set(p.feature, p.gravite);
    }
    return m;
  }, [onglet, controlesC.donnees]);

  const traceItineraire = useMemo<TraceItineraire | null>(() => {
    if (onglet !== 'itineraire' || !itineraire?.trouve || !itineraire.etapes) return null;
    const etapes = itineraire.etapes;
    const t: TraceItineraire = { traces: [], reperes: [] };
    const court = (id?: string) => texte(idx.parId.get(id ?? '')?.properties.short_name) ?? '';
    etapes.forEach((e, i) => {
      if (e.type === 'marche' && e.pont === pontId && e.trace) t.traces.push(e.trace);
      if ((e.type === 'depart' || e.type === 'arrivee') && e.pont === pontId && e.point) t.reperes.push({ position: e.point, type: e.type, texte: '' });
      if ((e.type === 'ascenseur' || e.type === 'escalier') && e.vers_pont) {
        const avant = etapes[i - 1];
        const apres = etapes[i + 1];
        const monte = (idx.parId.get(e.vers_pont)?.properties.ordinal ?? 0) > (idx.parId.get(e.pont)?.properties.ordinal ?? 0);
        if (e.pont === pontId && avant?.trace?.length) t.reperes.push({ position: avant.trace[avant.trace.length - 1]!, type: 'liaison', texte: `${monte ? '↑' : '↓'}${court(e.vers_pont)}` });
        if (e.vers_pont === pontId && apres?.trace?.length) t.reperes.push({ position: apres.trace[0]!, type: 'liaison', texte: `${monte ? '↓' : '↑'}${court(e.pont)}` });
      }
    });
    return t;
  }, [onglet, itineraire, pontId, idx]);

  const apercu = useMemo<Apercu | null>(() => {
    if (!edition) return null;
    const g = edition.feature.geometry;
    if (edition.nouveau && g?.type === 'Polygon') return { surface: g };
    if (edition.nouveau && g?.type === 'LineString') return { ligne: g.coordinates };
    if (edition.nouveau && g?.type === 'Point') return { point: g.coordinates };
    return null;
  }, [edition]);

  const surbrillance = useMemo(() => {
    const ids: string[] = [];
    if (porteA) ids.push(porteA);
    if (edition?.nouveau && edition.feature.feature_type === 'opening') ids.push(...(edition.feature.properties.cf.unites as string[]).filter(u => u !== 'exterieur'));
    return ids;
  }, [porteA, edition]);

  const editionDe = (f: Feature): Edition => {
    if (f.feature_type === 'occupant') {
      const ancre = idx.parId.get(f.properties.anchor_id);
      return ancre ? { nouveau: false, feature: ancre, lie: f } : { nouveau: false, feature: f };
    }
    if (f.feature_type === 'anchor') return { nouveau: false, feature: f, lie: idx.occupantDe.get(f.id) };
    return { nouveau: false, feature: f };
  };

  const pleinePage = onglet === 'catalogue' || onglet === 'affiches';
  const feature = selection ? idx.parId.get(selection) : undefined;
  const resume = controlesC.donnees?.resume;
  const pontsItineraire = new Set(onglet === 'itineraire' && itineraire?.trouve ? itineraire.ponts : []);
  const problemesParPont = useMemo(() => {
    const m = new Map<string, number>();
    if (onglet !== 'controles' || !controlesC.donnees) return m;
    for (const p of controlesC.donnees.problemes) {
      const f = p.feature ? idx.parId.get(p.feature) : undefined;
      const pont = f ? pontDe(f, idx.parId) : null;
      if (pont && p.gravite !== 'info') m.set(pont, (m.get(pont) ?? 0) + 1);
    }
    return m;
  }, [onglet, controlesC.donnees, idx]);

  const curseur = choixPoint || (onglet === 'plan' && outil !== 'selection') ? 'crosshair' : undefined;
  const manifest = modele.manifest;

  return (
    <Contexte.Provider value={contexte}>
      <div className="espace">
        <div className="espace-entete">
          <div className="espace-identite">
            <h1>{manifest.nom}</h1>
            <span className="code">{code}</span>
            <span className="discret">{manifest.type === 'navire' ? 'Navire' : 'Bâtiment de démonstration'}</span>
            {aPublier ? (
              <button className="pastille pastille-jaune" onClick={() => routeNavire({ onglet: 'publier' }, true)} title="Voir les différences et publier">
                Modifications non publiées
              </button>
            ) : (
              <span className="pastille pastille-gris">Brouillon identique à la version {derniere?.numero}</span>
            )}
            {manifest.avertissement && (
              <span className="avertissement-navire" title={manifest.avertissement}>
                {manifest.avertissement}
              </span>
            )}
          </div>
          <nav className="onglets" role="tablist">
            {ONGLETS.map(o => (
              <button
                key={o.id}
                role="tab"
                aria-selected={o.id === onglet}
                className={o.id === onglet ? 'onglet actif' : 'onglet'}
                onClick={() => {
                  setChoixPoint(null);
                  routeNavire({ onglet: o.id }, true);
                }}
              >
                {o.libelle}
                {o.id === 'controles' && resume && (
                  <span className={resume.erreur ? 'compteur compteur-erreur' : resume.alerte ? 'compteur compteur-alerte' : 'compteur'}>
                    {resume.erreur || resume.alerte || resume.info}
                  </span>
                )}
                {o.id === 'exploitation' && fermetures.length > 0 && <span className="compteur compteur-erreur">{fermetures.length}</span>}
              </button>
            ))}
          </nav>
        </div>
        {pleinePage ? (
          onglet === 'catalogue' ? <Catalogue /> : <Affiches />
        ) : (
          <div className={feature || edition ? 'espace-corps avec-proprietes' : 'espace-corps'}>
            <aside className="panneau panneau-gauche">
              {onglet === 'plan' && (
                <PanneauPlan
                  outil={outil}
                  changerOutil={o => {
                    setOutil(o);
                    setPorteA(null);
                    setEdition(null);
                  }}
                  porteA={porteA}
                  porteVersExterieur={() => porteA && creerPorte(porteA, 'exterieur', centreSurface(idx.parId.get(porteA)!.geometry as Surface))}
                  calques={calques}
                  changerCalques={setCalques}
                  fondDisponible={!!fond}
                  fondDeclare={!!planFond?.fichier}
                />
              )}
              {onglet === 'controles' && <PanneauControles />}
              {onglet === 'itineraire' && (
                <PanneauItineraire etat={etatItineraire} changer={setEtatItineraire} choixPoint={choixPoint} choisirSurPlan={setChoixPoint} />
              )}
              {onglet === 'exploitation' && <PanneauExploitation allerItineraire={() => routeNavire({ onglet: 'itineraire' }, true)} />}
              {onglet === 'publier' && <PanneauPublier aPublier={aPublier} />}
            </aside>
            <section className="zone-plan">
              <Plan
                idx={idx}
                pontId={pontId}
                selection={selection}
                fermes={fermes}
                marques={marques}
                surbrillance={surbrillance}
                calques={calques}
                itineraire={traceItineraire}
                apercu={apercu}
                modeDessin={onglet === 'plan' && outil === 'espace' && !choixPoint ? 'rectangle' : null}
                deplacable={onglet === 'plan' && outil === 'selection' && !choixPoint}
                focus={focus}
                fond={fond}
                curseur={curseur}
                onClic={surClic}
                onRectangle={creerEspace}
                onDeplacer={surDeplacer}
                enTete={
                  <>
                    <div className="selecteur-ponts" role="listbox" aria-label="Ponts">
                      {[...idx.ponts].reverse().map(p => {
                        const n = problemesParPont.get(p.id);
                        return (
                          <button
                            key={p.id}
                            role="option"
                            aria-selected={p.id === pontId}
                            className={[
                              'pont',
                              p.id === pontId ? 'actif' : '',
                              pontsItineraire.has(p.id) ? 'sur-trajet' : '',
                              p.properties.category === 'parking' ? 'garage' : '',
                            ].join(' ')}
                            title={`${texte(p.properties.name)} · ordinal ${p.properties.ordinal}`}
                            aria-label={`${texte(p.properties.name)}${n ? `, ${n} problème${n > 1 ? 's' : ''}` : ''}`}
                            onClick={() => contexte.changerPont(p.id)}
                          >
                            {texte(p.properties.short_name)}
                            {n ? <span className="pont-badge">{n}</span> : null}
                          </button>
                        );
                      })}
                    </div>
                    <div className="plan-legende-haut">
                      <strong>{texte(idx.parId.get(pontId)?.properties.name)}</strong>
                      {choixPoint && <span className="consigne">Cliquez sur le plan : {choixPoint === 'depart' ? 'point de départ' : 'arrivée'} (Échap pour annuler)</span>}
                      {!choixPoint && !edition && onglet === 'plan' && outil === 'espace' && <span className="consigne">Glissez pour tracer un espace rectangulaire.</span>}
                      {!choixPoint && !edition && onglet === 'plan' && outil === 'porte' && (
                        <span className="consigne">{porteA ? `Choisissez le second espace (premier : ${nomDe(idx.parId.get(porteA)!)}).` : 'Cliquez sur le premier espace.'}</span>
                      )}
                      {!choixPoint && !edition && onglet === 'plan' && outil === 'repere' && <span className="consigne">Cliquez où coller l’affiche QR.</span>}
                      {!choixPoint && !edition && onglet === 'plan' && (outil === 'lieu' || outil === 'equipement') && <span className="consigne">Cliquez où placer le point.</span>}
                    </div>
                  </>
                }
              />
            </section>
            {(feature || edition) && (
              <aside className="panneau panneau-droit">
                <Proprietes
                  key={edition ? `nouveau-${edition.feature.feature_type}-${JSON.stringify(edition.feature.geometry)}` : `${feature!.id}`}
                  edition={edition ?? editionDe(feature!)}
                  fermer={() => {
                    setEdition(null);
                    contexte.selectionner(null);
                  }}
                  apresCreation={id => {
                    // L'index n'a pas encore l'élément créé : on le sélectionne par l'adresse, sans vérifier.
                    setEdition(null);
                    setOutil('selection');
                    routeNavire({ sel: id });
                  }}
                />
              </aside>
            )}
          </div>
        )}
      </div>
    </Contexte.Provider>
  );
}
