import { create } from 'qrcode';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** QR code dessiné en SVG, calculé sur le téléphone (aucun réseau). */
export function CodeQr({ valeur, taille = 200, libelle }: { valeur: string; taille?: number; libelle: string }) {
  const { chemin, n } = useMemo(() => {
    const qr = create(valeur, { errorCorrectionLevel: 'M' });
    const cote = qr.modules.size;
    let d = '';
    for (let y = 0; y < cote; y++) {
      for (let x = 0; x < cote; x++) {
        if (qr.modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { chemin: d, n: cote };
  }, [valeur]);

  const marge = 4; // zone de silence réglementaire : 4 modules
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={libelle}>
      <Svg width={taille} height={taille} viewBox={`${-marge} ${-marge} ${n + 2 * marge} ${n + 2 * marge}`}>
        <Rect x={-marge} y={-marge} width={n + 2 * marge} height={n + 2 * marge} fill="#FFFFFF" />
        <Path d={chemin} fill="#000000" />
      </Svg>
    </View>
  );
}
