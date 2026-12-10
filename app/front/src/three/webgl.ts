/**
 * Détection WebGL sans charger three.js : la vue 3D n'est proposée que si le
 * navigateur (ou la WebView) peut créer un contexte. Sinon, le plan 2D reste la vue principale.
 */
let cached: boolean | undefined;

export function hasWebGL(): boolean {
  if (cached !== undefined) return cached;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    cached = !!gl;
    (gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}
