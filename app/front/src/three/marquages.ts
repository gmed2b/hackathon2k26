import * as THREE from 'three';

/**
 * Marquages de la compagnie pour la maquette du Mega Serena : l'inscription
 * « corsica ferries · tête de Maure · sardinia ferries » sur la coque et la tête de Maure sur la cheminée.
 * Ajoutés avec l'accord de l'équipe (10/12/2026). La tête de Maure est un dessin simplifié, pas le
 * fichier officiel du logo ; la police est une serif grasse du système, pas celle de la compagnie.
 *
 * Emplacements mesurés sur deux photos du navire (côté bâbord), à environ 10 pixels par mètre,
 * dans le repère de la maquette de l'équipe (mètres, X vers la proue, Y depuis la quille).
 */
export const ZONE_INSCRIPTION = { x: [39.5, 133.3], y: [10.3, 16.16] } as const;
export const ZONE_LOGO_CHEMINEE = { x: [50.2, 54.2], y: [36.1, 40.1] } as const;

const MARINE = '#15244a';
const NOIR = '#101216';

/** Tête de Maure tournée vers la gauche, dans un carré de 100 × 100 (tracés SVG). */
const TETE = 'M60 10 C44 8 31 16 28 30 C27 34 27 37 26 39 C24 42 20 46 17 51 C16 53 17 55 20 56 '
  + 'C21 57 22 58 21 60 C20 61 21 62 22 63 C21 64 21 66 23 67 C22 70 23 73 27 75 '
  + 'C31 77 35 76 37 78 L36 95 L74 95 C73 84 76 74 82 66 C90 56 90 30 82 19 C76 12 68 10 60 10 Z';
const BANDEAU = 'M28 25 C46 19 70 19 87 25 L86 34 C70 29 47 30 27 34 Z';
const NOEUD = 'M85 26 C92 22 97 20 99 23 C97 27 93 30 86 32 Z M85 31 C92 34 96 40 95 45 C91 43 88 38 84 34 Z';

/** Dessine la tête de Maure (tête noire, bandeau blanc) dans le carré (x, y, taille). */
export function dessinerTeteDeMaure(ctx: CanvasRenderingContext2D, x: number, y: number, taille: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(taille / 100, taille / 100);
  ctx.fillStyle = NOIR;
  ctx.fill(new Path2D(TETE));
  ctx.fillStyle = '#ffffff';
  ctx.fill(new Path2D(BANDEAU));
  ctx.fill(new Path2D(NOEUD));
  ctx.restore();
}

function toile(largeur: number, hauteur: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = largeur;
  canvas.height = hauteur;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

function texture(ctx: CanvasRenderingContext2D): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/**
 * Inscription de la coque, 4096 × 256 pixels pour 93,8 × 5,9 m. Chaque mot est placé et étiré
 * à sa largeur mesurée sur la photo (pixels de la texture).
 */
export function textureInscription(): THREE.CanvasTexture | null {
  const ctx = toile(4096, 256);
  if (!ctx) return null;
  const ligneDeBase = 228;
  ctx.fillStyle = MARINE;
  ctx.font = 'bold 250px Georgia, "Times New Roman", serif';
  ctx.textBaseline = 'alphabetic';
  const mots: [string, number, number][] = [
    ['corsica', 17, 739],
    ['ferries', 900, 1596],
    ['sardinia', 2100, 3082],
    ['ferries', 3265, 4078],
  ];
  for (const [mot, debut, fin] of mots) {
    const largeur = ctx.measureText(mot).width;
    ctx.save();
    ctx.translate(debut, ligneDeBase);
    ctx.scale((fin - debut) / largeur, 1);
    ctx.fillText(mot, 0, 0);
    ctx.restore();
  }
  dessinerTeteDeMaure(ctx, 1716, 0, 256);
  return texture(ctx);
}

/** Tête de Maure de la cheminée, sur la bande jaune. */
export function textureLogoCheminee(): THREE.CanvasTexture | null {
  const ctx = toile(256, 256);
  if (!ctx) return null;
  dessinerTeteDeMaure(ctx, 0, 0, 256);
  return texture(ctx);
}
