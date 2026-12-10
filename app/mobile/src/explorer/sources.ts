import type { Cabine, Garage, Lieu, ParkingMemo } from '../donnees/types';
import planFac from './plan-fac.json';

/**
 * Sources de l'explorateur : le Mega Serena (par défaut) ou le bâtiment de la fac (réglage
 * « Démo dans le bâtiment de la fac »). Une source donne le modèle 3D, la façon de ranger ses
 * nœuds par niveau, les niveaux et les lieux, en coordonnées three.js (Y en haut).
 */

export type NiveauExplo = {
  id: string;
  /** Texte du sélecteur latéral : « 9 », « RDC ». */
  court: string;
  /** « Pont 9 », « Rez-de-chaussée ». */
  nom: string;
};

export type LieuExplo = {
  id: string;
  nom: string;
  /** Clé de pictogramme (pictos.tsx). */
  categorie: string;
  /** Libellé de catégorie affiché dans la fiche. */
  libelleCategorie: string;
  niveau: string;
  /** Coordonnées three.js (mètres) : X le long du navire, Z vers tribord. */
  x: number;
  z: number;
  /** Destination du guidage (« lieu:dolce-vita »), ou null si on ne peut pas y aller. */
  vers: string | null;
  approximatif: boolean;
  /** Marqueur personnel (cabine du passager, voiture). */
  marqueur?: 'cabine' | 'voiture';
  /** Couleur du rond du pictogramme. */
  couleur?: string;
  /** Ligne d'information de la fiche (horaires, rôle dans la démo…). */
  detail?: string | null;
};

export type SourceExplo = {
  id: 'navire' | 'fac';
  titre: string;
  /** require() du GLB. */
  modele: number;
  /** Niveau d'un nœud racine du GLB, 'coque' pour la coque, null pour l'ignorer. */
  niveauDuNoeud: (nom: string, extras: Record<string, unknown>) => string | null;
  /** Niveaux connus d'avance (fac) ; pour le navire, ils viennent du GLB. */
  niveaux: NiveauExplo[] | null;
  lieux: LieuExplo[];
  mention: string;
};

// ------------------------------------------------------------------ navire

/**
 * Plan du check-in (unités des SVG du paquet, u, v) → mètres du modèle 3D (x vers l'avant,
 * y vers bâbord). Transformation affine ajustée par moindres carrés sur 357 des 432 cabines
 * communes au paquet et au plan général (design/modele-3d/donnees/cabines-ga.json), écart
 * moyen quadratique 1,6 m : les positions restent approximatives.
 */
const CONVERSION = { x: [-0.003922, -0.090961, 150.961945], y: [-0.086345, -0.000127, 14.192785] } as const;

export function planVersModele(u: number, v: number): { x: number; y: number } {
  return {
    x: CONVERSION.x[0] * u + CONVERSION.x[1] * v + CONVERSION.x[2],
    y: CONVERSION.y[0] * u + CONVERSION.y[1] * v + CONVERSION.y[2],
  };
}

/** Type de lieu du paquet → [pictogramme, libellé]. */
const CATEGORIES_PAQUET: Record<string, [string, string]> = {
  restaurant: ['restaurant', 'Restaurant'],
  'self-service': ['self-service', 'Self-service'],
  cafe: ['cafe', 'Café'],
  bar: ['bar', 'Bar'],
  boutique: ['boutique', 'Boutique'],
  enfants: ['enfants', 'Espace enfants'],
  toilettes: ['toilettes', 'Toilettes'],
  information: ['info', 'Information'],
  animaux: ['chiens', 'Chenil et animaux'],
  fauteuils: ['fauteuil', 'Fauteuils'],
  detente: ['spa', 'Détente'],
  sortie: ['sortie', 'Sortie'],
};

const COULEURS_GARAGE: Record<string, string> = { bleu: '#1769A8', rouge: '#C2410C', vert: '#2E7D32' };

export function sourceNavire(d: { lieux: Lieu[]; garages: Garage[]; cabine: Cabine | null; parking: ParkingMemo | null }): SourceExplo {
  const lieux: LieuExplo[] = [];
  for (const l of d.lieux) {
    if (l.x === null || l.y === null) continue;
    const m = planVersModele(l.x, l.y);
    const [categorie, libelle] = CATEGORIES_PAQUET[l.type ?? ''] ?? ['lieu', 'Lieu'];
    lieux.push({
      id: `lieu:${l.id}`,
      nom: l.nom,
      categorie,
      libelleCategorie: libelle,
      niveau: String(l.pont),
      x: m.x,
      z: -m.y,
      vers: `lieu:${l.id}`,
      approximatif: true,
      detail: l.horaires,
    });
  }
  for (const g of d.garages) {
    const m = planVersModele(g.x, g.y);
    lieux.push({
      id: `garage:${g.id}`,
      nom: `Garage ${g.id}`,
      categorie: 'garage',
      libelleCategorie: `Garage, zone ${COULEURS_GARAGE[g.couleur] ? g.couleur : ''}`.trim(),
      niveau: String(g.pont),
      x: m.x,
      z: -m.y,
      vers: `garage:${g.id}`,
      approximatif: true,
      couleur: COULEURS_GARAGE[g.couleur],
    });
  }
  if (d.cabine) {
    const c = d.cabine;
    const m = planVersModele(c.x + c.largeur / 2, c.y + c.hauteur / 2);
    lieux.push({
      id: `cabine:${c.numero}`,
      nom: 'Votre cabine',
      categorie: 'cabine',
      libelleCategorie: `Cabine ${c.numero}`,
      niveau: String(c.pont),
      x: m.x,
      z: -m.y,
      vers: `cabine:${c.numero}`,
      approximatif: true,
      marqueur: 'cabine',
    });
  }
  if (d.parking) {
    const g = d.garages.find((x) => x.id === d.parking!.garageId);
    if (g) {
      const m = planVersModele(g.x, g.y);
      lieux.push({
        id: `voiture:${g.id}`,
        nom: 'Votre voiture',
        categorie: 'voiture',
        libelleCategorie: `Pont ${d.parking.pont}, zone ${d.parking.zone}`,
        niveau: String(g.pont),
        x: m.x,
        z: -m.y + 3,
        vers: `garage:${g.id}`,
        approximatif: true,
        marqueur: 'voiture',
        detail: d.parking.note,
      });
    }
  }
  return {
    id: 'navire',
    titre: 'Mega Serena',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modele: require('../../assets/modeles/navire-mse.glb'),
    niveauDuNoeud: (nom, extras) => {
      if (nom === 'Coque') return 'coque';
      const m = /^Pont_(\d+)$/.exec(nom);
      return m ? String(extras.pont ?? m[1]) : null;
    },
    niveaux: null,
    lieux,
    mention: 'Maquette reconstituée d’après le plan du navire. Emplacements approximatifs.',
  };
}

// ------------------------------------------------------------------ fac

/** Plan de la fac (x vers l'est, y vers le sud) → GLB batiment-v2 (centré) : X = x − 17,49, Z = y − 19,602. */
const DECALAGE_FAC = { x: -17.49, z: -19.602 };

const CATEGORIES_FAC: Record<string, [string, string]> = {
  garage: ['garage', 'Garage (hall d’entrée)'],
  restaurant: ['restaurant', 'Restaurant (amphithéâtre)'],
  sanitaires: ['toilettes', 'Toilettes'],
  cabine: ['cabine', 'Cabine (salle de cours)'],
  'pont-exterieur': ['bar', 'Bar (salle)'],
  salle: ['lieu', 'Salle'],
};

type PlanFac = {
  niveaux: { id: string; nom: string; ordre: number; altitude: number }[];
  noeuds: { id: string; niveau: string; x: number; y: number; espace: string }[];
  lieux: { id: string; noeud: string; nom: string; categorie: string; role_demo: string | null }[];
};

/**
 * DÉMONSTRATION (simulé, voir SPEC.md) : le bâtiment de la fac joue le navire. Le hall d'entrée est
 * le garage, la salle nord-ouest du R+1 la cabine 7213, l'amphithéâtre le restaurant.
 */
export function sourceFac(): SourceExplo {
  const plan = planFac as PlanFac;
  const lieux: LieuExplo[] = [];
  for (const l of plan.lieux) {
    const n = plan.noeuds.find((x) => x.id === l.noeud);
    if (!n) continue;
    const [categorie, libelle] = CATEGORIES_FAC[l.categorie] ?? ['lieu', 'Lieu'];
    const base = {
      categorie,
      libelleCategorie: libelle,
      niveau: n.niveau,
      x: n.x + DECALAGE_FAC.x,
      z: n.y + DECALAGE_FAC.z,
      vers: `lieu:${l.id}`,
      approximatif: false,
      detail: l.role_demo ? `Dans la démo : ${l.role_demo}` : null,
    };
    // La salle qui joue la cabine 7213 n'a que le marqueur « Votre cabine »
    if (l.id === 'lieu-r1-salle-1') {
      lieux.push({ ...base, id: 'cabine:7213', nom: 'Votre cabine', libelleCategorie: 'Cabine 7213 (démonstration)', marqueur: 'cabine' });
      continue;
    }
    lieux.push({ ...base, id: `lieu:${l.id}`, nom: l.nom });
    if (l.id === 'lieu-rdc-entree') {
      lieux.push({ ...base, id: 'voiture:fac', nom: 'Votre voiture', categorie: 'voiture', libelleCategorie: 'Garage 3A (démonstration)', marqueur: 'voiture', x: base.x - 4 });
    }
  }
  const niveaux = [...plan.niveaux]
    .sort((a, b) => a.ordre - b.ordre)
    .map((n) => ({ id: n.id, court: n.id === 'RDC' ? 'RDC' : n.id.replace('R', 'R+'), nom: n.id === 'R2' ? `${n.nom} et demi-niveau` : n.nom }));
  return {
    id: 'fac',
    titre: 'Bâtiment de la fac',
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modele: require('../../assets/modeles/fac.glb'),
    niveauDuNoeud: (nom) => {
      const m = /(?:^|-)(rdc|r1|r2)(?:-|$)/i.exec(nom);
      return m ? m[1].toUpperCase() : null;
    },
    niveaux,
    lieux,
    mention: 'Démonstration : le bâtiment de la fac joue le navire.',
  };
}
