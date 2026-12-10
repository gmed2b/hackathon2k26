import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  server: {
    port: 5183,
    // Le modèle (app/data/navire) et la fiche du navire (app/back/data/reel)
    // sont lus dans les dossiers voisins, sans copie.
    fs: { allow: [resolve(import.meta.dirname, '..')] },
  },
  // Les marquages viennent du front (app/front/src/three/marquages.ts) : une seule copie de three.
  resolve: { dedupe: ['three'] },
  preview: { port: 4183 },
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
