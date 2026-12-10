import { construireIndex, distance, type Arete, type Mode, type Niveau, type Noeud, type Plan } from './modele';

/** Ce qu'on lit d'un fichier cf-plan/2 (data/fac/batiment-v2.json) ; les autres champs sont ignorés. */
export type FichierCfPlan = {
  format: string;
  id: string;
  nom: string;
  niveaux: { id: string; nom: string; ordre: number }[];
  espaces: { id: string; niveau: string; type: string; nom: string; polygone: number[][] }[];
  noeuds: { id: string; niveau: string; x: number; y: number; type: string; espace?: string | null }[];
  liaisons: { de: string; a: string; mode: string; longueur: number; note?: string }[];
  reperes?: { id: string; noeud?: string | null; niveau: string; x: number; y: number }[];
  lieux?: { id: string; noeud: string; nom: string; categorie: string; role_demo?: string | null }[];
  murs?: { niveau: string; polygone: number[][] }[];
  portes?: { id: string; niveau: string; nature: string; milieu: number[]; largeur?: number; espaces: string[]; noeuds: string[] }[];
  precision?: string;
};

function nommerNiveau(n: { id: string; nom: string; ordre: number }): Niveau {
  if (n.ordre === 0) return { id: n.id, nom: 'rez-de-chaussée', court: 'RDC', ordre: 0 };
  if (n.ordre > 0) return { id: n.id, nom: `R+${n.ordre}`, court: `R+${n.ordre}`, ordre: n.ordre };
  return { id: n.id, nom: n.nom, court: n.id, ordre: n.ordre };
}

/** Nom d'un escalier pour les consignes : « l’escalier en colimaçon » si la note le dit, sinon le nom de sa cage. */
function nomEscalier(note: string | undefined, nomEspace: string | undefined): string {
  if (note && /h[ée]lico[ïi]dal|colima[çc]on/i.test(note)) return 'l’escalier en colimaçon';
  if (nomEspace && /^escalier/i.test(nomEspace)) return `l’${nomEspace.charAt(0).toLowerCase()}${nomEspace.slice(1)}`;
  return 'l’escalier';
}

/** Charge un plan au format cf-plan/2 dans le modèle interne. */
export function chargerPlanCf(f: FichierCfPlan): Plan {
  const niveaux = f.niveaux.map(nommerNiveau).sort((a, b) => a.ordre - b.ordre);
  const noeuds = new Map<string, Noeud>();
  for (const n of f.noeuds) noeuds.set(n.id, { id: n.id, niveau: n.niveau, x: n.x, y: n.y, type: n.type, espace: n.espace ?? null });
  const nomsEspaces = new Map(f.espaces.map((e) => [e.id, e.nom]));

  const aretes: Arete[] = [];
  for (const l of f.liaisons) {
    const de = noeuds.get(l.de);
    const a = noeuds.get(l.a);
    if (!de || !a) continue;
    const mode: Mode = l.mode === 'escalier' ? 'escalier' : l.mode === 'ascenseur' ? 'ascenseur' : 'marche';
    aretes.push({
      de: l.de,
      a: l.a,
      mode,
      longueur: mode === 'marche' ? Math.max(l.longueur, distance(de, a)) : l.longueur,
      sansMarche: mode !== 'escalier',
      nom:
        mode === 'escalier'
          ? nomEscalier(l.note, nomsEspaces.get(de.espace ?? ''))
          : mode === 'ascenseur'
            ? 'l’ascenseur'
            : undefined,
    });
  }

  return construireIndex({
    id: f.id,
    source: 'fac',
    nom: f.nom,
    niveaux,
    noeuds,
    aretes,
    espaces: f.espaces.map((e) => ({ ...e, polygone: e.polygone.map(([x, y]) => [x, y] as [number, number]) })),
    murs: (f.murs ?? []).map((m) => ({ niveau: m.niveau, polygone: m.polygone.map(([x, y]) => [x, y] as [number, number]) })),
    portes: (f.portes ?? []).map((p) => ({
      id: p.id,
      niveau: p.niveau,
      milieu: { x: p.milieu[0], y: p.milieu[1] },
      largeur: p.largeur ?? null,
      nature: p.nature,
      espaces: p.espaces,
      noeuds: p.noeuds,
    })),
    reperes: (f.reperes ?? []).map((r) => ({ id: r.id, noeud: r.noeud ?? null, niveau: r.niveau, x: r.x, y: r.y })),
    lieux: (f.lieux ?? []).map((l) => ({ id: l.id, nom: l.nom, noeud: l.noeud, categorie: l.categorie, role: l.role_demo ?? null })),
    niveauxSansPlan: [],
    avertissement: f.precision ?? null,
  });
}
