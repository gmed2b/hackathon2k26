/**
 * Le métier du modèle cf-navire/1 côté atelier : identifiants, ponts, libellés, sources, couleurs, index.
 * Logique pure (testée dans tests/modele.test.ts).
 */
import { aireSurface, centreSurface, pointDansSurface } from './geo';
import type { Feature, Libelles, ModeleBrut, Position, Source, Surface, TypeFeature } from './types';
import { COLLECTIONS } from './types';

// --- identifiants -------------------------------------------------------------------------------

/** Clé d'identifiant : minuscules, sans accents, mots séparés par des tirets. */
export function cle(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '-')
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
}

/** Identifiant lisible et stable : CODE:type:clé (comme le back, app/navires/modele.py). */
export function identifiant(code: string, type: TypeFeature, base: string): string {
  return `${code.toUpperCase()}:${type}:${cle(base) || type}`;
}

/** Identifiant libre : ajoute -2, -3… si la clé est déjà prise. */
export function identifiantLibre(code: string, type: TypeFeature, base: string, pris: { has(id: string): boolean }): string {
  const premier = identifiant(code, type, base);
  if (!pris.has(premier)) return premier;
  for (let i = 2; ; i++) {
    const essai = `${premier}-${i}`;
    if (!pris.has(essai)) return essai;
  }
}

export const ID_VALIDE = /^[A-Z0-9]{2,8}:[a-z]+:[A-Za-z0-9._-]+$/;

export const cleDe = (id: string): string => id.split(':').slice(2).join(':');
export const typeDe = (id: string): string => id.split(':')[1] ?? '';

// --- libellés -----------------------------------------------------------------------------------

export function texte(libelles: Libelles | null | undefined, langue = 'fr'): string | null {
  if (!libelles) return null;
  return libelles[langue] ?? Object.values(libelles)[0] ?? null;
}

/** Remplace le libellé français ; un texte vide retire le libellé (null). */
export function avecLibelle(libelles: Libelles | null | undefined, valeur: string, langue = 'fr'): Libelles | null {
  const suite = { ...(libelles ?? {}) };
  if (valeur.trim()) suite[langue] = valeur.trim();
  else delete suite[langue];
  return Object.keys(suite).length ? suite : null;
}

// --- ponts --------------------------------------------------------------------------------------

/** Ponts du bas vers le haut (ordinal IMDF), puis par identifiant. */
export function trierPonts<T extends { id: string; properties: { ordinal: number } }>(ponts: T[]): T[] {
  return [...ponts].sort((a, b) => a.properties.ordinal - b.properties.ordinal || a.id.localeCompare(b.id));
}

/** Pont d'une feature (les ancres et aménités le prennent de leur espace). */
export function pontDe(f: Feature, index: Map<string, Feature>): string | null {
  const p = f.properties;
  if (typeof p.level_id === 'string') return p.level_id;
  if (f.feature_type === 'anchor') return (index.get(p.unit_id)?.properties.level_id as string) ?? null;
  if (f.feature_type === 'amenity') return (index.get(p.unit_ids?.[0])?.properties.level_id as string) ?? null;
  if (f.feature_type === 'occupant') {
    const ancre = index.get(p.anchor_id);
    return ancre ? pontDe(ancre, index) : null;
  }
  if (f.feature_type === 'relationship') {
    const premier = p.intermediary?.[0]?.id;
    return (premier && (index.get(premier)?.properties.level_id as string)) ?? null;
  }
  return null;
}

// --- métier -------------------------------------------------------------------------------------

export const TYPES_ESPACE = [
  'cabine', 'coursive', 'hall', 'palier', 'escalier', 'ascenseur', 'restaurant', 'bar', 'self', 'salon', 'boutique',
  'chenil', 'espace-enfants', 'reception', 'sanitaires', 'garage', 'pont-exterieur', 'salle', 'amphi', 'local',
  'zone-equipage', 'vide', 'autre',
] as const;

/** Catégorie IMDF par défaut pour chaque type métier (identique à CATEGORIE_IMDF du back). */
export const CATEGORIE_IMDF: Record<string, string> = {
  cabine: 'room', coursive: 'walkway', hall: 'lobby', palier: 'lobby', escalier: 'stairs', ascenseur: 'elevator',
  restaurant: 'foodservice', bar: 'foodservice', self: 'foodservice', salon: 'lounge', boutique: 'room', chenil: 'room',
  'espace-enfants': 'recreation', reception: 'lobby', sanitaires: 'restroom', garage: 'parking', 'pont-exterieur': 'terrace',
  salle: 'classroom', amphi: 'auditorium', local: 'storage', 'zone-equipage': 'nonpublic', vide: 'opentobelow', autre: 'unspecified',
};

/** Espaces traversables par défaut (identique à TRAVERSABLES du back). */
export const TRAVERSABLES = new Set([
  'coursive', 'hall', 'palier', 'escalier', 'ascenseur', 'restaurant', 'bar', 'self', 'salon', 'reception', 'garage',
  'pont-exterieur', 'amphi',
]);

/** Couleurs des espaces, reprises du SVG compilé par le back (app/navires/compilation.py). */
export const COULEURS: Record<string, string> = {
  cabine: '#dfe9f5', coursive: '#ffffff', hall: '#f3efe6', palier: '#f3efe6', escalier: '#f6d9a8', ascenseur: '#cfe3c7',
  restaurant: '#f8d7d0', bar: '#f8d7d0', self: '#f8d7d0', salon: '#efe0f2', boutique: '#e6e0f8', chenil: '#e8f0d8',
  'espace-enfants': '#fff1c2', reception: '#f3efe6', sanitaires: '#dcecef', garage: '#e5e5e5', 'pont-exterieur': '#d9eef7',
  salle: '#dfe9f5', amphi: '#efe0f2', local: '#ececec', 'zone-equipage': '#ececec', vide: 'none', autre: '#f2f2f2',
};

/** Couleurs de la signalétique (escaliers, garages) écrites en français dans le modèle. */
export const COULEURS_SIGNALETIQUE: Record<string, string> = {
  rouge: '#d8000c', bleu: '#1f5fbf', vert: '#2e9b3e', jaune: '#ffed00', orange: '#f08a00', violet: '#7b3fa0',
};

export const CATEGORIES_UNIT = [
  'auditorium', 'classroom', 'elevator', 'foodservice', 'lobby', 'lounge', 'nonpublic', 'opentobelow', 'parking', 'recreation',
  'restroom', 'restroom.wheelchair', 'room', 'stairs', 'storage', 'terrace', 'unenclosedarea', 'unspecified', 'walkway', 'waitingroom',
];
/** Catégories commerciales du catalogue des cabines (catalogue.json). */
export const CATEGORIES_CABINE = [
  { valeur: 'interieure', libelle: 'Intérieure' },
  { valeur: 'exterieure', libelle: 'Extérieure' },
  { valeur: 'suite', libelle: 'Suite' },
];

export const CATEGORIES_OPENING = ['pedestrian', 'pedestrian.principal', 'emergencyexit', 'automobile', 'service'];
export const CATEGORIES_RELATIONSHIP = ['elevator', 'stairs', 'escalator', 'ramp', 'traversal'];
export const CATEGORIES_AMENITY = [
  'restroom', 'restroom.wheelchair', 'restroom.family', 'information', 'guestservices', 'firstaid', 'defibrillator', 'babychanging',
  'animalreliefarea', 'seating', 'shower', 'smokingarea', 'drinkingfountain', 'vendingmachine', 'atm', 'wifi',
  'powerchargingstation', 'lostandfound', 'elevator', 'stairs', 'parking', 'cabin', 'service',
];
export const CATEGORIES_OCCUPANT = [
  'restaurant', 'bar', 'cafe', 'cafeteria', 'foodcourt', 'shopping', 'giftshops', 'dutyfree', 'conveniencestore', 'pets',
  'pets.boarding', 'entertainment', 'kidsplay', 'unspecified',
];
export const CATEGORIES_SECTION = ['parking', 'eatingdrinking', 'retail', 'seating', 'walkway', 'private', 'recreation', 'servicearea', 'unspecified'];
export const METHODES: { valeur: string; libelle: string }[] = [
  { valeur: 'releve', libelle: 'Relevé' },
  { valeur: 'ocr', libelle: 'Lu par OCR' },
  { valeur: 'vectorisation', libelle: 'Vectorisé' },
  { valeur: 'saisie', libelle: 'Saisi à la main' },
  { valeur: 'conversion', libelle: 'Converti' },
  { valeur: 'interpolee', libelle: 'Interpolé' },
  { valeur: 'estimee', libelle: 'Estimé' },
  { valeur: 'fictive', libelle: 'Fictif' },
];

export const NOMS_TYPES: Record<TypeFeature, string> = {
  venue: 'Navire', level: 'Pont', unit: 'Espace', opening: 'Porte', relationship: 'Liaison verticale', amenity: 'Équipement',
  anchor: 'Lieu (ancre)', occupant: 'Lieu', section: 'Zone', repere: 'Repère',
};

/** Ce qu'on affiche de la provenance d'une donnée : la règle « pas de faux » du projet. */
export function etatSource(source: Source | null | undefined): { niveau: 'verifie' | 'a-verifier' | 'estime' | 'fictif' | 'inconnu'; libelle: string } {
  if (!source) return { niveau: 'inconnu', libelle: 'Provenance non indiquée' };
  if (source.methode === 'fictive') return { niveau: 'fictif', libelle: 'Fictif' };
  if (source.methode === 'estimee' || source.methode === 'interpolee') return { niveau: 'estime', libelle: source.methode === 'estimee' ? 'Estimé' : 'Interpolé' };
  if (source.verifie) return { niveau: 'verifie', libelle: 'Vérifié' };
  return { niveau: 'a-verifier', libelle: 'À vérifier' };
}

export function sourceDe(f: Feature): Source | null {
  return (f.properties.cf?.source as Source | undefined) ?? (f.properties.source as Source | undefined) ?? null;
}

/** Position représentative d'une feature (pour centrer la vue). */
export function positionDe(f: Feature, index: Map<string, Feature>): Position | null {
  const dp = f.properties.display_point?.coordinates as Position | undefined;
  if (dp) return dp;
  const g = f.geometry;
  if (g?.type === 'Point') return g.coordinates;
  if (g?.type === 'LineString') {
    const a = g.coordinates[0]!;
    const b = g.coordinates[g.coordinates.length - 1]!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  if (g?.type === 'Polygon' || g?.type === 'MultiPolygon') return centreSurface(g as Surface);
  if (f.feature_type === 'occupant') {
    const a = index.get(f.properties.anchor_id);
    return a ? positionDe(a, index) : null;
  }
  if (f.feature_type === 'relationship') {
    const u = index.get(f.properties.intermediary?.[0]?.id);
    return u ? positionDe(u, index) : null;
  }
  return null;
}

/** Nom lisible d'une feature (nom fr, numéro de cabine, code de repère, sinon l'identifiant). */
export function nomDe(f: Feature, index?: Map<string, Feature>): string {
  const p = f.properties;
  if (f.feature_type === 'unit' && p.cf?.numero) return `Cabine ${p.cf.numero}`;
  if (f.feature_type === 'repere') return `Repère ${p.code ?? cleDe(f.id)}`;
  if (f.feature_type === 'opening' && !texte(p.name) && index) {
    const noms = ((p.cf?.unites ?? []) as string[]).map(u => {
      const e = index.get(u);
      return e ? nomDe(e) : 'extérieur';
    });
    if (noms.length) return `Porte ${noms.join(' – ')}`;
  }
  if (f.feature_type === 'anchor' && index) {
    const occ = [...index.values()].find(o => o.feature_type === 'occupant' && o.properties.anchor_id === f.id);
    if (occ) return texte(occ.properties.name) ?? cleDe(f.id);
  }
  return texte(p.name) ?? cleDe(f.id);
}

// --- index du modèle ----------------------------------------------------------------------------

export interface IndexModele {
  parId: Map<string, Feature>;
  ponts: Feature[];
  /** Pour chaque pont : ses espaces, portes, zones, repères, aménités, ancres. */
  parPont: Map<string, { unit: Feature[]; opening: Feature[]; section: Feature[]; repere: Feature[]; amenity: Feature[]; anchor: Feature[] }>;
  /** Occupant de chaque ancre. */
  occupantDe: Map<string, Feature>;
  /** Liaison verticale de chaque espace d'escalier ou d'ascenseur. */
  liaisonDe: Map<string, Feature>;
  cabines: Map<string, Feature>;
}

export function indexer(modele: ModeleBrut): IndexModele {
  const parId = new Map<string, Feature>();
  for (const c of COLLECTIONS) for (const f of modele[c]?.features ?? []) parId.set(f.id, f);
  const ponts = trierPonts(modele.level.features as (Feature & { properties: { ordinal: number } })[]);
  const parPont: IndexModele['parPont'] = new Map();
  for (const p of ponts) parPont.set(p.id, { unit: [], opening: [], section: [], repere: [], amenity: [], anchor: [] });
  const ajouter = (type: 'unit' | 'opening' | 'section' | 'repere' | 'amenity' | 'anchor', f: Feature) => {
    const pont = pontDe(f, parId);
    if (pont) parPont.get(pont)?.[type].push(f);
  };
  for (const t of ['unit', 'opening', 'section', 'repere', 'amenity', 'anchor'] as const) for (const f of modele[t].features) ajouter(t, f);
  const occupantDe = new Map<string, Feature>();
  for (const o of modele.occupant.features) occupantDe.set(o.properties.anchor_id, o);
  const liaisonDe = new Map<string, Feature>();
  for (const r of modele.relationship.features) for (const ref of r.properties.intermediary ?? []) liaisonDe.set(ref.id, r);
  const cabines = new Map<string, Feature>();
  for (const u of modele.unit.features) if (u.properties.cf?.numero) cabines.set(String(u.properties.cf.numero), u);
  return { parId, ponts, parPont, occupantDe, liaisonDe, cabines };
}

/** Remplace (ou ajoute) une feature dans le modèle, sans muter l'original. */
export function avecFeature(modele: ModeleBrut, f: Feature): ModeleBrut {
  const liste = modele[f.feature_type].features;
  const i = liste.findIndex(x => x.id === f.id);
  const suite = i >= 0 ? liste.map((x, k) => (k === i ? f : x)) : [...liste, f];
  return { ...modele, [f.feature_type]: { ...modele[f.feature_type], features: suite } };
}

export function sansFeature(modele: ModeleBrut, id: string): ModeleBrut {
  const suite = { ...modele } as ModeleBrut;
  for (const c of COLLECTIONS) {
    const liste = modele[c].features;
    if (liste.some(f => f.id === id)) suite[c] = { ...modele[c], features: liste.filter(f => f.id !== id) };
  }
  return suite;
}

// --- recherche ----------------------------------------------------------------------------------

export interface Resultat {
  id: string;
  libelle: string;
  detail: string;
  /** Ce qu'on envoie à l'itinéraire pour désigner ce point. */
  reference: string;
}

const normaliser = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Recherche par numéro de cabine, code de repère ou nom de lieu. Les correspondances exactes d'abord. */
export function rechercher(idx: IndexModele, requete: string, max = 12): Resultat[] {
  const q = normaliser(requete);
  if (!q) return [];
  const nomPont = (id: string | null) => (id ? texte(idx.parId.get(id)?.properties.short_name) ?? id : '');
  const scores: { r: Resultat; score: number }[] = [];
  const noter = (cible: string, r: Resultat) => {
    const c = normaliser(cible);
    if (!c) return;
    const score = c === q ? 0 : c.startsWith(q) ? 1 : c.includes(q) ? 2 : -1;
    if (score >= 0) scores.push({ r, score });
  };
  for (const [numero, u] of idx.cabines) {
    noter(numero, { id: u.id, libelle: `Cabine ${numero}`, detail: `Pont ${nomPont(u.properties.level_id)}`, reference: numero });
  }
  for (const f of idx.parId.values()) {
    const p = f.properties;
    if (f.feature_type === 'repere' && p.code) {
      noter(p.code, { id: f.id, libelle: `Repère ${p.code}`, detail: `Pont ${nomPont(p.level_id)}`, reference: p.code });
    } else if (f.feature_type === 'occupant') {
      const ancre = idx.parId.get(p.anchor_id);
      noter(texte(p.name) ?? '', { id: ancre?.id ?? f.id, libelle: texte(p.name) ?? f.id, detail: `Lieu · pont ${nomPont(ancre ? pontDe(ancre, idx.parId) : null)}`, reference: f.id });
    } else if ((f.feature_type === 'amenity' || f.feature_type === 'section' || (f.feature_type === 'unit' && !p.cf?.numero)) && texte(p.name)) {
      noter(texte(p.name)!, { id: f.id, libelle: texte(p.name)!, detail: `${NOMS_TYPES[f.feature_type]} · pont ${nomPont(pontDe(f, idx.parId))}`, reference: f.id });
    }
  }
  const vus = new Set<string>();
  return scores
    .sort((a, b) => a.score - b.score || a.r.libelle.localeCompare(b.r.libelle, 'fr', { numeric: true }))
    .filter(({ r }) => (vus.has(r.id + r.libelle) ? false : (vus.add(r.id + r.libelle), true)))
    .slice(0, max)
    .map(({ r }) => r);
}

// --- aides à la création ------------------------------------------------------------------------

/** Préfixe court d'un pont pour les clés : « MSE:level:pont-7 » → « p7 », « FAC:level:R1 » → « r1 ». */
export function prefixePont(levelId: string): string {
  const c = cleDe(levelId);
  const m = /^pont-(\d+)$/i.exec(c);
  return m ? `p${m[1]}` : cle(c);
}

/** Code du prochain repère d'un pont : 7A, 7B… (d'après le nom court du pont et les codes déjà pris). */
export function codeRepereSuivant(nomCourt: string, pris: Iterable<string>): string {
  const base = nomCourt.replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'R';
  const deja = new Set([...pris].map(c => c.toUpperCase()));
  // Convention du pont : « 7A » sur le Mega Serena, « R1-ASC » à la fac (tiret dès qu'un code en a un).
  const tiret = !/\d$/.test(base) || [...deja].some(c => c.startsWith(`${base}-`));
  for (let i = 0; i < 26 * 27; i++) {
    const suffixe = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    const code = tiret ? `${base}-${suffixe}` : `${base}${suffixe}`;
    if (!deja.has(code)) return code;
  }
  return `${base}-${Date.now() % 1000}`;
}

/** Espace du pont qui contient le point (le plus petit, hors « vide »). */
export function espaceContenant(idx: IndexModele, pontId: string, p: Position): Feature | null {
  let meilleur: { f: Feature; a: number } | null = null;
  for (const u of idx.parPont.get(pontId)?.unit ?? []) {
    if (u.properties.cf?.type === 'vide' || !u.geometry) continue;
    const g = u.geometry as Surface;
    if (!pointDansSurface(p, g)) continue;
    const a = aireSurface(g);
    if (!meilleur || a < meilleur.a) meilleur = { f: u, a };
  }
  return meilleur?.f ?? null;
}

/** Features qui citent un identifiant (portes, repères, ancres, aménités, liaisons, occupants, zones). */
export function referencesA(idx: IndexModele, id: string): Feature[] {
  const sortie: Feature[] = [];
  for (const f of idx.parId.values()) {
    const p = f.properties;
    const cite =
      p.level_id === id ||
      p.unit_id === id ||
      p.anchor_id === id ||
      (Array.isArray(p.unit_ids) && p.unit_ids.includes(id)) ||
      (Array.isArray(p.cf?.unites) && p.cf.unites.includes(id)) ||
      (Array.isArray(p.cf?.liaisons) && p.cf.liaisons.includes(id)) ||
      (Array.isArray(p.intermediary) && p.intermediary.some((r: { id: string }) => r.id === id));
    if (cite && f.id !== id) sortie.push(f);
  }
  return sortie;
}

/** Source par défaut d'une donnée saisie dans l'atelier : saisie à la main, pas encore vérifiée. */
export const SOURCE_ATELIER: Source = { document: 'Atelier des plans', methode: 'saisie', verifie: false };
