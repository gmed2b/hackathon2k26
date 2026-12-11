/**
 * L'adaptateur unique : paquet `paquet-navire/2` (modèle cf-navire/1 + graphe cf-graphe/1) → modèle du guidage.
 *
 * Tout ce que l'app sait d'un navire passe par ici : ponts, espaces à dessiner, portes, QR codes, lieux,
 * zones de garage, cabines par numéro, graphe de circulation. Aucun autre fichier ne lit le format cf-navire.
 *
 * Repère : le modèle est en mètres, x vers l'avant (l'est pour un bâtiment), y vers bâbord (le nord).
 * Le guidage retourne l'axe y (voir modele.ts) : (x, y) interne = (x, −y) du modèle.
 */
import {
  FORMAT_PAQUET_NAVIRE,
  texteLibelle,
  type GeometrieSurface,
  type PaquetNavire,
  type Position,
  type Relation,
  type Unite,
} from './cf-navire';
import {
  construireIndex,
  distance,
  type Arete,
  type CabinePlan,
  type Espace,
  type LiaisonPlan,
  type LieuPlan,
  type Niveau,
  type Noeud,
  type Plan,
  type Point,
  type Porte,
  type Repere,
} from './modele';

const versInterne = ([x, y]: Position): [number, number] => [x, -y];
const pointInterne = (p: Position): Point => ({ x: p[0], y: -p[1] });

/** Dernier morceau d'un identifiant « CODE:type:cle ». */
export const cleCourte = (id: string) => id.split(':').slice(2).join(':') || id;

function anneaux(g: GeometrieSurface | null | undefined): [number, number][][] {
  if (!g) return [];
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.flatMap((p) => p.map((anneau) => anneau.map(versInterne)));
}

/** Catégorie IMDF d'un lieu → catégorie de l'app (écran « Que faire à bord », pictogrammes). */
const CATEGORIES_IMDF: Record<string, string> = {
  restaurant: 'restaurant',
  foodservice: 'restaurant',
  cafeteria: 'self-service',
  cafe: 'cafe',
  bar: 'bar',
  shopping: 'boutique',
  retail: 'boutique',
  kidsplay: 'enfants',
  entertainment: 'enfants',
  restroom: 'toilettes',
  'restroom.family': 'toilettes',
  'restroom.male': 'toilettes',
  'restroom.female': 'toilettes',
  'restroom.unisex': 'toilettes',
  'restroom.wheelchair': 'toilettes',
  animalreliefarea: 'animaux',
  pets: 'animaux',
  guestservices: 'information',
  information: 'information',
  seating: 'fauteuils',
  unspecified: 'detente',
};

/** Nom par défaut d'un lieu sans nom, d'après sa catégorie. */
const NOMS_CATEGORIE: Record<string, string> = {
  toilettes: 'Toilettes',
  animaux: 'Zone animaux',
  information: 'Information',
  fauteuils: 'Fauteuils',
};

const minusculeInitiale = (s: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** Article défini devant un nom : « l’escalier B », « les ascenseurs avant », « le palier ». */
export function avecArticle(nom: string): string {
  const n = minusculeInitiale(nom);
  const premier = n.split(/\s/)[0];
  if (/s$/.test(premier) && premier.length > 3) return `les ${n}`;
  return /^[aeéèêiîoôuûh]/i.test(n) ? `l’${n}` : `le ${n}`;
}

/** Nom affiché d'une liaison, avec sa couleur et son pictogramme s'ils n'y sont pas déjà (comme le back). */
function nomLiaison(r: Relation | undefined, mode: 'escalier' | 'ascenseur'): string {
  if (!r) return mode === 'escalier' ? 'Escalier' : 'Ascenseur';
  let nom = texteLibelle(r.properties.name) ?? (mode === 'escalier' ? 'Escalier' : 'Ascenseur');
  const { couleur, pictogramme } = r.properties.cf;
  if (couleur && !nom.toLowerCase().includes(couleur.toLowerCase())) nom += ` ${couleur}`;
  if (pictogramme && !nom.toLowerCase().includes(pictogramme.toLowerCase())) nom += ` (${pictogramme})`;
  return nom;
}

function typeLiaison(r: Relation): LiaisonPlan['type'] {
  const c = r.properties.category;
  return c === 'elevator' ? 'ascenseur' : c === 'ramp' ? 'rampe' : 'escalier';
}

/** Nom d'un niveau tel qu'il se lit après « au » : « pont 7 », « rez-de-chaussée », « 1er étage ». */
function nomNiveau(nom: string): string {
  return minusculeInitiale(nom);
}

/** Erreur claire si ce n'est pas un paquet que l'app sait lire. */
export function verifierPaquet(p: unknown): asserts p is PaquetNavire {
  const f = (p as { format?: string } | null)?.format;
  if (f !== FORMAT_PAQUET_NAVIRE) throw new Error(`Paquet navire illisible : format « ${f ?? '?'} », attendu « ${FORMAT_PAQUET_NAVIRE} ».`);
}

/** Paquet du back → plan du guidage (une seule passe, quelques dizaines de millisecondes pour le Mega Serena). */
export function adapterPaquetNavire(paquet: PaquetNavire, langue = 'fr'): Plan {
  verifierPaquet(paquet);
  const m = paquet.modele;
  const g = paquet.graphe;
  const ferme = new Set(paquet.fermetures ?? []);
  const nom = (l: Parameters<typeof texteLibelle>[0]) => texteLibelle(l, langue);
  const batiment = paquet.navire.type === 'batiment';

  // ——— Niveaux ———
  const niveaux: Niveau[] = [...m.level.features]
    .sort((a, b) => a.properties.ordinal - b.properties.ordinal)
    .map((l) => {
      const long = nom(l.properties.name) ?? l.id;
      const court = nom(l.properties.short_name) ?? long;
      return {
        id: l.id,
        nom: nomNiveau(long),
        court: /^\d+$/.test(court) ? `Pont ${court}` : court,
        ordre: l.properties.ordinal,
        altitude: l.properties.cf.altitude_m,
        parking: l.properties.category === 'parking',
      };
    });

  // ——— Espaces ———
  const unites = new Map<string, Unite>(m.unit.features.map((u) => [u.id, u]));
  // Traversable : le back en décide (type de l'espace, ou drapeau du modèle) et le dit sur le nœud du centre.
  const traverses = new Set(g.noeuds.filter((n) => n.passage && n.id.endsWith('#centre')).map((n) => n.ref));
  const espaces: Espace[] = m.unit.features
    .filter((u) => !ferme.has(u.id))
    .map((u) => ({
      id: u.id,
      niveau: u.properties.level_id,
      type: u.properties.cf.type,
      nom: nom(u.properties.name) ?? u.properties.cf.type,
      anneaux: anneaux(u.geometry),
      traversable: u.properties.cf.traversable ?? traverses.has(u.id),
      numero: u.properties.cf.numero ?? null,
      role: u.properties.cf.role_demo ?? null,
      restreint: !!u.properties.restriction,
    }));
  const nomEspace = (id: string | null | undefined) => (id ? (nom(unites.get(id)?.properties.name) ?? null) : null);

  // ——— Liaisons verticales ———
  const relations = new Map<string, Relation>(m.relationship.features.map((r) => [r.id, r]));
  const liaisons: LiaisonPlan[] = m.relationship.features
    .filter((r) => ['elevator', 'stairs', 'escalator', 'ramp'].includes(r.properties.category))
    .map((r) => ({
      id: r.id,
      type: typeLiaison(r),
      nom: nomLiaison(r, typeLiaison(r) === 'ascenseur' ? 'ascenseur' : 'escalier'),
      couleur: r.properties.cf.couleur ?? null,
      pictogramme: r.properties.cf.pictogramme ?? null,
      niveaux: [...new Set(r.properties.intermediary.map((i) => unites.get(i.id)?.properties.level_id).filter((x): x is string => !!x))],
    }));

  // ——— Graphe ———
  const noeuds = new Map<string, Noeud>();
  for (const n of g.noeuds) {
    if (ferme.has(n.ref ?? '')) continue;
    const espace = n.id.endsWith('#centre') ? n.ref : null;
    noeuds.set(n.id, { id: n.id, niveau: n.pont, x: n.x, y: -n.y, type: n.type, espace, ref: n.ref, nom: n.nom, passage: n.passage });
  }
  const aretes: Arete[] = [];
  for (const a of g.aretes) {
    const de = noeuds.get(a.de);
    const vers = noeuds.get(a.a);
    if (!de || !vers || ferme.has(a.espace ?? '') || ferme.has(a.liaison ?? '')) continue;
    let trace = a.trace.map(pointInterne);
    if (trace.length >= 2 && distance(trace[0], de) > distance(trace[trace.length - 1], de)) trace = trace.reverse();
    const r = a.liaison ? relations.get(a.liaison) : undefined;
    const transport = a.mode !== 'marche';
    aretes.push({
      de: a.de,
      a: a.a,
      mode: a.mode,
      longueur: a.longueur,
      sansMarche: a.sans_marche,
      trace: a.mode === 'marche' ? trace : [],
      espace: a.espace ?? null,
      liaison: a.liaison ?? null,
      ...(transport
        ? {
            nom: avecArticle(nomLiaison(r, a.mode === 'ascenseur' ? 'ascenseur' : 'escalier')),
            couleur: r?.properties.cf.couleur ?? null,
            pictogramme: r?.properties.cf.pictogramme ?? null,
          }
        : {}),
    });
    // Un point rattaché (lieu, QR, zone) prend l'espace de ses arêtes de marche.
    if (a.mode === 'marche' && a.espace) {
      for (const n of [de, vers]) if (!n.espace && n.type !== 'porte') n.espace = a.espace;
    }
  }

  // ——— Portes ———
  const portes: Porte[] = m.opening.features
    .filter((o) => !ferme.has(o.id) && o.geometry.coordinates.length >= 2)
    .map((o) => {
      const c = o.geometry.coordinates;
      const a = pointInterne(c[0]);
      const b = pointInterne(c[c.length - 1]);
      const noeud = g.points[o.id] ?? (noeuds.has(o.id) ? o.id : null);
      return {
        id: o.id,
        niveau: o.properties.level_id,
        a,
        b,
        milieu: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        largeur: distance(a, b),
        nature: o.properties.door?.type === 'open' ? 'baie' : 'porte',
        espaces: o.properties.cf.unites,
        noeud: noeud && noeuds.has(noeud) ? noeud : null,
      };
    });

  // ——— Repères (QR codes) ———
  const reperes: Repere[] = m.repere.features.map((r) => ({
    id: r.id,
    code: r.properties.code ?? null,
    contenu: r.properties.contenu,
    type: r.properties.type,
    noeud: g.points[r.id] ?? null,
    niveau: r.properties.level_id,
    espace: r.properties.unit_id,
    nom: nomEspace(r.properties.unit_id),
    ...pointInterne(r.geometry.coordinates),
    // Angle mesuré dans le repère du modèle (y vers le nord) : il change de signe avec l'axe y.
    orientation: r.properties.orientation_deg == null ? null : -r.properties.orientation_deg,
    taille: r.properties.taille_m ?? null,
  }));

  // ——— Lieux ———
  const lieux: LieuPlan[] = [];
  const surUnite = (uid: string | null | undefined) => {
    const u = uid ? unites.get(uid) : undefined;
    return {
      espace: u?.id ?? null,
      role: u?.properties.cf.role_demo ?? null,
      espaceNom: nom(u?.properties.name) ?? null,
      tranche: u?.properties.cf.tranche ?? null,
    };
  };
  const ajouter = (l: Omit<LieuPlan, 'x' | 'y' | 'niveau'> & { niveau?: string }) => {
    const n = noeuds.get(l.noeud);
    if (!n) return;
    lieux.push({ ...l, niveau: l.niveau ?? n.niveau, x: n.x, y: n.y });
  };
  const ancres = new Map(m.anchor.features.map((a) => [a.id, a]));
  for (const o of m.occupant.features) {
    const ancre = ancres.get(o.properties.anchor_id);
    const noeud = g.points[o.id] ?? g.points[o.properties.anchor_id];
    if (!noeud) continue;
    const categorie = CATEGORIES_IMDF[o.properties.category] ?? 'lieu';
    ajouter({
      id: cleCourte(o.id),
      ref: o.id,
      nom: nom(o.properties.name) ?? NOMS_CATEGORIE[categorie] ?? 'Lieu',
      noeud,
      categorie,
      ...surUnite(ancre?.properties.unit_id),
      description: o.properties.cf?.description ?? null,
      horaires: o.properties.hours ?? null,
      verifie: o.properties.cf?.source?.verifie ?? false,
    });
  }
  for (const a of m.amenity.features) {
    const noeud = g.points[a.id];
    if (!noeud) continue;
    const categorie = CATEGORIES_IMDF[a.properties.category] ?? 'lieu';
    ajouter({
      id: cleCourte(a.id),
      ref: a.id,
      nom: nom(a.properties.name) ?? NOMS_CATEGORIE[categorie] ?? 'Lieu',
      noeud,
      categorie,
      ...surUnite(a.properties.unit_ids[0]),
      description: a.properties.cf?.description ?? null,
      horaires: a.properties.hours ?? null,
      verifie: a.properties.cf?.source?.verifie ?? false,
    });
  }
  for (const s of m.section.features) {
    const noeud = g.points[s.id];
    if (!noeud || s.properties.category !== 'parking') continue;
    const n = noeuds.get(noeud);
    ajouter({
      id: cleCourte(s.id).replace(/^garage-/, ''),
      ref: s.id,
      nom: nom(s.properties.name) ?? 'Garage',
      noeud,
      categorie: 'garage',
      ...surUnite(n?.espace),
      description: null,
      horaires: null,
      verifie: s.properties.cf?.source?.verifie ?? false,
      couleur: s.properties.cf?.couleur ?? null,
      pictogramme: s.properties.cf?.pictogramme ?? null,
      liaisons: s.properties.cf?.liaisons ?? [],
    });
  }
  for (const u of m.unit.features) {
    if (u.properties.cf.type !== 'pont-exterieur' || ferme.has(u.id) || u.properties.restriction) continue;
    const noeud = g.points[u.id];
    if (!noeud) continue;
    ajouter({
      id: cleCourte(u.id),
      ref: u.id,
      nom: nom(u.properties.name) ?? 'Pont extérieur',
      noeud,
      categorie: 'pont-exterieur',
      ...surUnite(u.id),
      description: null,
      horaires: null,
      verifie: u.properties.cf.source?.verifie ?? false,
    });
  }

  // ——— Cabines ———
  const cabines = new Map<string, CabinePlan>();
  for (const u of m.unit.features) {
    const numero = u.properties.cf.numero;
    if (!numero) continue;
    const noeud = g.points[u.id] ?? `${u.id}#centre`;
    const n = noeuds.get(noeud);
    if (!n) continue;
    cabines.set(numero, {
      numero,
      espace: u.id,
      noeud,
      niveau: u.properties.level_id,
      x: n.x,
      y: n.y,
      nom: nom(u.properties.name) ?? `Cabine ${numero}`,
      role: u.properties.cf.role_demo ?? null,
      cote: u.properties.cf.cote ?? null,
      tranche: u.properties.cf.tranche ?? null,
    });
  }

  const avecEspaces = new Set(espaces.filter((e) => e.anneaux.length).map((e) => e.niveau));
  return construireIndex({
    id: paquet.navire.code,
    type: batiment ? 'batiment' : 'navire',
    demo: paquet.navire.demo,
    nom: paquet.navire.nom,
    version: paquet.navire.version,
    empreinte: paquet.navire.empreinte,
    niveaux,
    noeuds,
    aretes,
    espaces,
    portes,
    reperes,
    lieux,
    cabines,
    liaisons,
    points: new Map(Object.entries(g.points)),
    niveauxSansPlan: niveaux.filter((n) => !avecEspaces.has(n.id)).map((n) => n.id),
    avertissement: paquet.navire.avertissement,
    avertissementCatalogue: paquet.catalogue?._avertissement ?? null,
  });
}

/**
 * Repère lu sur un QR code ou donné par son identifiant. Accepte l'identifiant du modèle
 * (« FAC:repere:QR-RDC-ENTREE »), le contenu du QR (« cfnav://fac-demo/repere/QR-RDC-ENTREE »),
 * son code (« RDC-ENTREE ») ou le dernier morceau de l'identifiant (« QR-RDC-ENTREE »).
 */
export function trouverRepere(plan: Plan, cle: string): Repere | null {
  const c = cle.trim();
  const exact = plan.reperes.find((r) => r.id === c || r.contenu === c);
  if (exact) return exact;
  const fin = decodeURIComponent(c.split(/[/?#]/).filter(Boolean).pop() ?? c);
  const casse = (s: string | null) => (s ?? '').toUpperCase();
  return (
    plan.reperes.find((r) => casse(cleCourte(r.id)) === casse(fin) || casse(r.code) === casse(fin) || casse(r.code) === casse(fin.replace(/^QR-/i, ''))) ??
    null
  );
}

/** Espaces de circulation : une porte de cabine qui y donne porte le numéro de la cabine. */
const CIRCULATIONS = new Set(['coursive', 'hall', 'palier', 'escalier', 'ascenseur', 'pont-exterieur']);

/**
 * Numéro affiché sur chaque porte de cabine, déduit du modèle : la porte qui relie une cabine numérotée à une
 * circulation (coursive, hall, palier, escalier…) porte le numéro de la cabine. Une porte vers une autre salle ou
 * vers l'extérieur n'en porte pas. À bord, c'est la porte de la cabine ; à la fac, l'entrée de la salle qui joue
 * la cabine, où l'on colle le numéro imprimé. Le localisateur natif lit ces numéros à la caméra (LecturePortes.swift).
 */
export function numerosDesPortes(plan: Plan): Map<string, string> {
  const espaces = new Map(plan.espaces.map((e) => [e.id, e]));
  const numeros = new Map<string, string>();
  for (const p of plan.portes) {
    const cabine = p.espaces.map((id) => espaces.get(id)).find((e) => e?.numero);
    if (!cabine?.numero) continue;
    const autre = p.espaces.filter((id) => id !== cabine.id).map((id) => espaces.get(id));
    if (autre.length && autre.every((e) => e && CIRCULATIONS.has(e.type))) numeros.set(p.id, cabine.numero);
  }
  return numeros;
}

/**
 * Plan au format attendu par le localisateur natif (modules/capteurs-bord, PlanLocalisation.swift, lecture tolérante
 * des plans cf-plan) : niveaux, espaces, nœuds et liaisons du graphe, QR codes, portes. Même repère que le guidage
 * (y retourné). Le modèle n'a pas de murs : le localisateur les déduit des frontières entre espaces et ouvre
 * les portes et les liaisons.
 *
 * `orientations` : orientation des affiches relevée sur place (degrés, repère interne), par identifiant de repère.
 */
export function exporterPlanLocalisation(plan: Plan, orientations: Record<string, number> = {}): string {
  const r2 = (v: number) => Math.round(v * 1000) / 1000;
  const numeros = numerosDesPortes(plan);
  const noeuds: Record<string, unknown>[] = [];
  const liaisons: Record<string, unknown>[] = [];
  for (const n of plan.noeuds.values()) noeuds.push({ id: n.id, niveau: n.niveau, x: r2(n.x), y: r2(n.y), type: n.type, espace: n.espace });
  plan.aretes.forEach((a, i) => {
    if (a.mode !== 'marche' || a.trace.length <= 2) {
      const d = a.mode === 'marche' ? undefined : niveauAltitude(plan, a.a) - niveauAltitude(plan, a.de);
      liaisons.push({ de: a.de, a: a.a, mode: a.mode, ...(d !== undefined ? { denivele: r2(d) } : {}) });
      return;
    }
    // Une marche qui suit un couloir : ses sommets deviennent des nœuds, pour ne pas couper les cloisons.
    const niveau = plan.noeuds.get(a.de)!.niveau;
    let prec = a.de;
    for (let k = 1; k < a.trace.length - 1; k++) {
      const id = `trace:${i}:${k}`;
      noeuds.push({ id, niveau, x: r2(a.trace[k].x), y: r2(a.trace[k].y), type: 'passage', espace: a.espace });
      liaisons.push({ de: prec, a: id, mode: 'marche' });
      prec = id;
    }
    liaisons.push({ de: prec, a: a.a, mode: 'marche' });
  });
  return JSON.stringify({
    format: 'cf-plan/2',
    id: plan.id,
    nom: plan.nom,
    niveaux: plan.niveaux.map((n) => ({ id: n.id, nom: n.nom, ordre: n.ordre, altitude: n.altitude })),
    espaces: plan.espaces
      .filter((e) => e.anneaux.length)
      .map((e) => ({
        id: e.id,
        niveau: e.niveau,
        type: e.type,
        nom: e.nom,
        polygone: e.anneaux[0].map(([x, y]) => [r2(x), r2(y)]),
        ...(e.restreint ? { public: false } : {}),
      })),
    noeuds,
    liaisons,
    reperes: plan.reperes.map((r) => {
      const o = orientations[r.id] ?? orientations[cleCourte(r.id)] ?? r.orientation;
      return {
        id: r.id,
        type: r.type,
        niveau: r.niveau,
        x: r2(r.x),
        y: r2(r.y),
        contenu: r.contenu,
        ...(r.taille ? { taille: r.taille } : {}),
        ...(o != null ? { orientation_deg: o } : {}),
      };
    }),
    portes: plan.portes.map((p) => {
      const numero = numeros.get(p.id);
      return {
        id: p.id,
        niveau: p.niveau,
        axe: [
          [r2(p.a.x), r2(p.a.y)],
          [r2(p.b.x), r2(p.b.y)],
        ],
        largeur: r2(p.largeur),
        nature: p.nature,
        ...(numero ? { numero } : {}),
      };
    }),
  });
}

function niveauAltitude(plan: Plan, noeud: string): number {
  const n = plan.noeuds.get(noeud);
  return plan.niveaux.find((x) => x.id === n?.niveau)?.altitude ?? 0;
}
