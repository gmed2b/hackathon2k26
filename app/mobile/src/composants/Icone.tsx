import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { couleurs } from '../theme';

export type NomIcone = ComponentProps<typeof Ionicons>['name'];

/** Icône générique (Ionicons, licence MIT) : aucun pictogramme propriétaire de la compagnie. Décorative pour les lecteurs d'écran. */
export function Icone({ nom, taille = 24, couleur = couleurs.marine }: { nom: string; taille?: number; couleur?: string }) {
  return (
    <Ionicons
      name={nom as NomIcone}
      size={taille}
      color={couleur}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
