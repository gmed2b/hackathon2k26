import type { ReactNode } from 'react';
import Svg, { Circle, G, Path, Polygon, Rect } from 'react-native-svg';

import { couleurs } from '../../theme';
import type { Picto } from '../consignes';

/** Pointe de flèche (triangle plein) au point (x, y), dirigée selon l'angle a (radians, y vers le bas). */
function pointe(x: number, y: number, a: number, t = 16): string {
  const p = (dx: number, dy: number) => `${x + dx * Math.cos(a) - dy * Math.sin(a)},${y + dx * Math.sin(a) + dy * Math.cos(a)}`;
  return [p(t * 0.4, 0), p(-t * 0.9, -t), p(-t * 0.9, t)].join(' ');
}

const HAUT = -Math.PI / 2;

/**
 * Grand pictogramme d'une étape, dessiné pour l'app (aucun pictogramme propriétaire).
 * Décoratif pour VoiceOver : la consigne écrite et lue dit la même chose.
 */
export function PictoEtape({ picto, taille = 120, couleur = couleurs.marine }: { picto: Picto; taille?: number; couleur?: string }) {
  const trait = { stroke: couleur, strokeWidth: 10, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  let contenu: ReactNode;
  switch (picto) {
    case 'tout-droit':
      contenu = (
        <>
          <Path d="M50 90 V28" {...trait} />
          <Polygon points={pointe(50, 18, HAUT)} fill={couleur} />
        </>
      );
      break;
    case 'droite':
    case 'gauche': {
      const s = picto === 'droite' ? 1 : -1;
      contenu = (
        <G transform={s === -1 ? 'translate(100 0) scale(-1 1)' : undefined}>
          <Path d="M38 90 V52 Q38 36 54 36 H72" {...trait} />
          <Polygon points={pointe(84, 36, 0)} fill={couleur} />
        </G>
      );
      break;
    }
    case 'legerement-droite':
    case 'legerement-gauche': {
      const s = picto === 'legerement-droite' ? 1 : -1;
      contenu = (
        <G transform={s === -1 ? 'translate(100 0) scale(-1 1)' : undefined}>
          <Path d="M42 90 V58 L66 32" {...trait} />
          <Polygon points={pointe(73, 24, -Math.PI / 4)} fill={couleur} />
        </G>
      );
      break;
    }
    case 'demi-tour':
      contenu = (
        <>
          <Path d="M66 90 V44 A16 16 0 0 0 34 44 V62" {...trait} />
          <Polygon points={pointe(34, 74, Math.PI / 2)} fill={couleur} />
        </>
      );
      break;
    case 'monter':
    case 'descendre':
      contenu = (
        <>
          <Path d="M12 86 H32 V68 H50 V50 H68 V32 H88" {...trait} strokeWidth={8} />
          {picto === 'monter' ? (
            <>
              <Path d="M20 54 L44 30" {...trait} strokeWidth={7} />
              <Polygon points={pointe(50, 24, -Math.PI / 4, 13)} fill={couleur} />
            </>
          ) : (
            <>
              <Path d="M46 26 L24 48" {...trait} strokeWidth={7} />
              <Polygon points={pointe(18, 54, (3 * Math.PI) / 4, 13)} fill={couleur} />
            </>
          )}
        </>
      );
      break;
    case 'ascenseur':
      contenu = (
        <>
          <Rect x={20} y={12} width={60} height={78} rx={8} {...trait} strokeWidth={7} />
          <Polygon points="50,24 64,42 36,42" fill={couleur} />
          <Polygon points="50,78 64,60 36,60" fill={couleur} />
        </>
      );
      break;
    case 'porte-gauche':
    case 'porte-droite':
    case 'porte-devant': {
      const x = picto === 'porte-gauche' ? 10 : picto === 'porte-droite' ? 54 : 32;
      contenu = (
        <>
          <Rect x={x} y={14} width={36} height={72} rx={3} {...trait} strokeWidth={7} />
          <Circle cx={x + (picto === 'porte-gauche' ? 27 : 9)} cy={52} r={4} fill={couleur} />
          {picto !== 'porte-devant' ? (
            <Path d={picto === 'porte-gauche' ? 'M88 90 V58' : 'M12 90 V58'} {...trait} strokeWidth={7} />
          ) : null}
        </>
      );
      break;
    }
    case 'arrivee':
      contenu = (
        <>
          <Path d="M50 92 C50 92 22 62 22 42 A28 28 0 0 1 78 42 C78 62 50 92 50 92 Z" fill={couleur} />
          <Path d="M37 42 L47 52 L64 34" stroke={couleurs.jaune} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
      break;
  }
  return (
    <Svg width={taille} height={taille} viewBox="0 0 100 100" accessible={false} importantForAccessibility="no-hide-descendants">
      {contenu}
    </Svg>
  );
}
