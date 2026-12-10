import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Pictogrammes des zones de garage (hippocampe, étoile de mer, poisson), dessinés pour l'app
 * d'après le principe de la signalétique du bord : ce ne sont pas les pictogrammes de la compagnie.
 */
export function PictogrammeZone({ nom, taille = 32, couleur = '#FFFFFF' }: { nom: string; taille?: number; couleur?: string }) {
  const n = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" accessible={false}>
      {n.includes('hippocampe') ? (
        <>
          <Path
            fill={couleur}
            d="M9.6 2.6c1.9-.9 4.2-.4 5.3 1.2l3.6.6-.4 1.7-3.2-.1c-.2 1.5-1.2 2.6-2.3 3.4 1.9 1 3 2.9 2.8 5.2-.2 2.9-2.4 5-4.6 5.6-1.6.4-2.8-.6-2.4-1.8.3-1 1.6-.9 2-.2.2-.9-.6-1.5-1.3-2.4-1.1-1.4-1.4-3.4-.5-5.1-.9-.9-1.4-2.2-1.3-3.7.1-1.9 1-3.6 2.3-4.4z"
          />
          <Path fill={couleur} d="M8.2 10.4 5.4 11.6l2.6 1.7z" />
          <Circle cx={12.4} cy={4.6} r={0.9} fill="#00000055" />
        </>
      ) : n.includes('etoile') ? (
        <Path
          fill={couleur}
          stroke={couleur}
          strokeWidth={1.6}
          strokeLinejoin="round"
          d="M12 2.5l2.6 6.3 6.8.5-5.2 4.4 1.7 6.6L12 16.7l-5.9 3.6 1.7-6.6-5.2-4.4 6.8-.5z"
        />
      ) : (
        <>
          <Path fill={couleur} d="M3 12c2.6-4 6.4-6 10.6-5.6 2.4.2 4.4 1.6 5.8 3.4L22 7v10l-2.6-2.8c-1.4 1.8-3.4 3.2-5.8 3.4C9.4 18 5.6 16 3 12z" />
          <Circle cx={7.6} cy={11.2} r={1.1} fill="#00000055" />
        </>
      )}
    </Svg>
  );
}
