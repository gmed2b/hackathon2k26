import type { CabineBord } from '../donnees/contexte';
import type { ParkingMemo } from '../donnees/types';
import { couleurGarage, type Garage } from '../garages';
import type { LieuPlan, Plan } from '../navigation/modele';

/**
 * Source de l'explorateur, tirée du modèle du navire de la réservation (paquet-navire/2, adapté par
 * src/navigation/adaptateur.ts) : le modèle 3D à charger, la façon de ranger ses nœuds par niveau, les
 * niveaux et les lieux, en coordonnées three.js (Y en haut). Plus aucune position recalée à la main :
 * les lieux sont à leur place dans le modèle, en mètres.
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
  /** Niveaux connus d'avance (noms du modèle) ; null : ceux du GLB. */
  niveaux: NiveauExplo[] | null;
  lieux: LieuExplo[];
  mention: string;
};

/** Catégorie de lieu du modèle → [pictogramme, libellé]. */
const CATEGORIES: Record<string, [string, string]> = {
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
  'pont-exterieur': ['spa', 'Pont extérieur'],
  sortie: ['sortie', 'Sortie'],
  garage: ['garage', 'Garage'],
};

/** Modèle 3D de chaque navire, et passage du repère du guidage (x, y vers le bas du plan) au repère three.js. */
const MODELES_3D: Record<string, { source: SourceExplo['id']; modele: () => number; decalage: { x: number; z: number } }> = {
  // GLB construit dans le repère du modèle cf-navire : X = x (vers l'avant), Z = y du guidage (vers tribord).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  MSE: { source: 'navire', modele: () => require('../../assets/modeles/navire-mse.glb'), decalage: { x: 0, z: 0 } },
  // GLB batiment-v2, centré sur le bâtiment : X = x − 17,49, Z = y − 19,602.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  FAC: { source: 'fac', modele: () => require('../../assets/modeles/fac.glb'), decalage: { x: -17.49, z: -19.602 } },
};

/** L'explorateur a-t-il un modèle 3D pour ce navire ? */
export function explorable(plan: Plan | null): boolean {
  return !!plan && plan.id in MODELES_3D;
}

/** Clé de niveau de l'explorateur : « 9 » sur le navire (numéro du pont), « R1 » à la fac. */
export function cleNiveauExplo(plan: Plan, niveau: string): string {
  if (plan.type === 'navire') return String(plan.niveaux.find((n) => n.id === niveau)?.ordre ?? niveau);
  return niveau.slice(niveau.lastIndexOf(':') + 1);
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function sourceDuPlan(
  plan: Plan,
  d: { garages: Garage[]; cabine: CabineBord | null; parking: ParkingMemo | null },
): SourceExplo | null {
  const m3d = MODELES_3D[plan.id];
  if (!m3d) return null;
  const { decalage } = m3d;
  const navire = plan.type === 'navire';
  const pos = (p: { x: number; y: number }) => ({ x: p.x + decalage.x, z: p.y + decalage.z });
  const cle = (niveau: string) => cleNiveauExplo(plan, niveau);
  // Données reconstituées d'après les plans du navire : positions à vérifier à bord, sauf lieu vérifié.
  const approximatif = (l: Pick<LieuPlan, 'verifie'>) => navire && !l.verifie;
  const numeroCabine = d.cabine?.numero ?? null;

  const lieux: LieuExplo[] = [];
  for (const l of plan.lieux) {
    if (l.categorie === 'garage') continue;
    const [categorie, libelle] = CATEGORIES[l.categorie] ?? ['lieu', 'Lieu'];
    lieux.push({
      id: `lieu:${l.id}`,
      nom: l.nom,
      categorie,
      libelleCategorie: plan.demo && l.role ? `${libelle} (démonstration)` : libelle,
      niveau: cle(l.niveau),
      ...pos(l),
      vers: `lieu:${l.id}`,
      approximatif: approximatif(l),
      detail: plan.demo && l.espaceNom ? `Dans le bâtiment : ${l.espaceNom}` : l.horaires,
    });
  }
  for (const g of d.garages) {
    const c = couleurGarage(g);
    lieux.push({
      id: `garage:${g.id}`,
      nom: g.nom,
      categorie: 'garage',
      libelleCategorie: g.couleur ? `Garage, zone ${c.nom}` : plan.demo ? 'Garage (démonstration)' : 'Garage',
      niveau: cle(g.niveau),
      ...pos(g),
      vers: `garage:${g.id}`,
      approximatif: navire,
      couleur: g.couleur ? c.fond : undefined,
    });
  }
  // Toutes les cabines ne sont pas des lieux : seule celle du passager a un marqueur.
  const cabine = numeroCabine ? plan.cabines.get(numeroCabine) : undefined;
  if (cabine) {
    lieux.push({
      id: `cabine:${cabine.numero}`,
      nom: 'Votre cabine',
      categorie: 'cabine',
      libelleCategorie: plan.demo ? `Cabine ${cabine.numero} (démonstration)` : `Cabine ${cabine.numero}`,
      niveau: cle(cabine.niveau),
      ...pos(cabine),
      vers: `cabine:${cabine.numero}`,
      approximatif: false,
      marqueur: 'cabine',
      detail: plan.demo ? `Dans le bâtiment : ${cabine.nom}` : null,
    });
  }
  // La voiture : la zone notée dans le parking mémo ; dans le bâtiment de démonstration, le Garage 3A.
  const garageVoiture = d.parking ? d.garages.find((g) => g.id === d.parking!.garageId) : plan.demo ? d.garages[0] : undefined;
  if (garageVoiture) {
    lieux.push({
      id: `voiture:${garageVoiture.id}`,
      nom: 'Votre voiture',
      categorie: 'voiture',
      libelleCategorie: d.parking ? `Pont ${d.parking.pont}, zone ${d.parking.zone}` : `${garageVoiture.nom} (démonstration)`,
      niveau: cle(garageVoiture.niveau),
      ...pos({ x: garageVoiture.x, y: garageVoiture.y + 3 }),
      vers: `garage:${garageVoiture.id}`,
      approximatif: navire,
      marqueur: 'voiture',
      detail: d.parking?.note ?? null,
    });
  }

  return {
    id: m3d.source,
    titre: plan.nom,
    modele: m3d.modele(),
    niveauDuNoeud: navire
      ? (nom, extras) => {
          if (nom === 'Coque') return 'coque';
          const m = /^Pont_(\d+)$/.exec(nom);
          return m ? String(extras.pont ?? m[1]) : null;
        }
      : (nom) => {
          const m = /(?:^|-)(rdc|r1|r2)(?:-|$)/i.exec(nom);
          return m ? m[1].toUpperCase() : null;
        },
    // Navire : les ponts du GLB (le pont 12, sans lieu, n'est pas dans le modèle de guidage), nommés « Pont N ».
    niveaux: navire ? null : plan.niveaux.map((n) => ({ id: cle(n.id), court: n.court, nom: majuscule(n.nom) })),
    lieux,
    mention: plan.demo
      ? 'Démonstration : le bâtiment de la fac joue le navire.'
      : 'Maquette reconstituée d’après le plan du navire. Emplacements à vérifier à bord.',
  };
}
