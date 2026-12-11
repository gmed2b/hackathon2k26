/** Ce que partagent les panneaux de l'espace d'un navire (plan, propriétés, contrôles, itinéraire…). */
import { createContext, useContext } from 'react';
import type { IndexModele } from '../modele';
import type { Onglet } from '../route';
import type { Brouillon, Controles, Feature, Fermeture, Position, Probleme, Version } from '../types';

export interface ContexteNavire {
  code: string;
  brouillon: Brouillon;
  idx: IndexModele;
  pontId: string;
  selection: string | null;
  fermetures: Fermeture[];
  /** Identifiants fermés, liaisons développées en leurs espaces. */
  fermes: Set<string>;
  controles: Controles | null;
  controlesEnCours: boolean;
  versions: Version[];
  changerPont: (id: string) => void;
  selectionner: (id: string | null, options?: { centrer?: boolean; pont?: string; onglet?: Onglet }) => void;
  centrer: (p: Position) => void;
  enregistrer: (f: Feature) => Promise<Probleme[]>;
  supprimer: (id: string) => Promise<void>;
  fermer: (id: string, motif: string) => Promise<void>;
  rouvrir: (id: string) => Promise<void>;
  rechargerControles: () => Promise<void>;
  rechargerVersions: () => Promise<void>;
  rechargerBrouillon: () => Promise<void>;
  mettreAJourCatalogue: (numero: string, attributs: Record<string, unknown>) => Promise<void>;
}

export const Contexte = createContext<ContexteNavire | null>(null);
export const useNavire = (): ContexteNavire => {
  const c = useContext(Contexte);
  if (!c) throw new Error('useNavire hors de l’espace d’un navire');
  return c;
};
