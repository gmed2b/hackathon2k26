import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudMoonRain, CloudRain, CloudSnow, CloudSun, CloudSunRain,
  Moon, Navigation2, Sun, Wind, type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';

/**
 * Icônes de la météo de la traversée, animées en CSS (parcours.css, « fp-wx- ») et figées avec prefers-reduced-motion.
 * Elles ne montrent que ce que dit la prévision : la hauteur des lignes de vagues suit l'état de la mer (Douglas),
 * la flèche du vent pointe là où il souffle, le soleil ou la lune suit le jour ou la nuit d'Open-Meteo.
 */

/** Amplitude des vagues dessinées (unités du dessin 48 × 48) selon le degré de Douglas. */
const AMPLITUDE = [0.6, 1, 1.6, 2.6, 3.6, 4.6, 5.4, 6, 6, 6];

/** Une ligne de vagues de période 12, assez longue pour défiler d'une période sans laisser de vide. */
function wavePath(y: number, amplitude: number): string {
  let d = `M-12 ${y}`;
  for (let x = -12; x < 60; x += 12) d += ` q3 ${-amplitude} 6 0 t6 0`;
  return d;
}

/** La mer : trois lignes de vagues qui défilent, plus hautes et plus rapides quand la mer se creuse. */
export function SeaGlyph({ code }: { code: number }) {
  const amplitude = AMPLITUDE[Math.max(0, Math.min(9, code))];
  const style = { '--fp-wx-pace': `${Math.max(1.1, 3.4 - code * 0.45)}s` } as CSSProperties;
  return <svg className="fp-wx__glyph fp-wx-sea" viewBox="0 0 48 48" aria-hidden="true" focusable="false" style={style}>
    {[15, 25, 35].map((y, i) => <path key={y} className={`fp-wx-sea__line fp-wx-sea__line--${i + 1}`} d={wavePath(y, amplitude)} />)}
  </svg>;
}

/** Le vent : les trois traits de l'icône défilent comme un souffle. */
export function WindGlyph() {
  return <Wind className="fp-wx__glyph fp-wx-wind" aria-hidden="true" focusable="false" strokeWidth={1.75} />;
}

/**
 * Flèche du vent : la direction météo dit d'où il vient (293° : de l'ouest-nord-ouest) ; la flèche montre où il va,
 * comme sur une carte (nord en haut).
 */
export function WindArrow({ from }: { from: number }) {
  return <Navigation2 className="fp-wx__dir" aria-hidden="true" focusable="false" style={{ transform: `rotate(${(from + 180) % 360}deg)` }} />;
}

/** Icône du ciel pour un code de temps de l'OMM ; soleil ou lune selon le jour ou la nuit. */
export function skyIcon(code: number, isDay: boolean | null): { Icon: LucideIcon; kind: 'sun' | 'moon' | 'cloud' | 'rain' } {
  const night = isDay === false;
  if (code <= 1) return night ? { Icon: Moon, kind: 'moon' } : { Icon: Sun, kind: 'sun' };
  if (code === 2) return { Icon: night ? CloudMoon : CloudSun, kind: 'cloud' };
  if (code === 45 || code === 48) return { Icon: CloudFog, kind: 'cloud' };
  if (code >= 51 && code <= 57) return { Icon: CloudDrizzle, kind: 'rain' };
  if (code >= 80 && code <= 82) return { Icon: night ? CloudMoonRain : CloudSunRain, kind: 'rain' };
  if (code >= 61 && code <= 67) return { Icon: CloudRain, kind: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { Icon: CloudSnow, kind: 'rain' };
  if (code >= 95) return { Icon: CloudLightning, kind: 'rain' };
  return { Icon: Cloud, kind: 'cloud' };
}

export function SkyGlyph({ code, isDay }: { code: number; isDay: boolean | null }) {
  const { Icon, kind } = skyIcon(code, isDay);
  return <Icon className="fp-wx-sky" data-kind={kind} aria-hidden="true" focusable="false" strokeWidth={1.75} />;
}
