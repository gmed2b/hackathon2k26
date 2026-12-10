/**
 * Configuration Vite de la web app d'enregistrement (choix de cabine).
 *
 *   npm run dev       → http://localhost:5173/  (redirige vers /module/booking)
 *   npm run build     → dist/index.html (redirection) + dist/module/index.html (l'application)
 *
 * L'application vit sous /module/ : c'est l'adresse que la page hôte (GWT) charge en iframe
 * et celle du lien du mail d'enregistrement (/module/booking?reservationId=…).
 */
import { defineConfig, type Connect, type Plugin } from 'vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const MODULE_ROUTES = /^\/module\/(booking|explore|navigation)\/?(\?.*)?$/;

/** Routes /module/booking, /module/explore, /module/navigation → module/index.html. */
function moduleRoutes(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const match = req.url ? MODULE_ROUTES.exec(req.url) : null;
    if (match) req.url = `/module/index.html${match[2] ?? ''}`;
    next();
  };
  return {
    name: 'cf-module-routes',
    configureServer: server => { server.middlewares.use(rewrite); },
    configurePreviewServer: server => { server.middlewares.use(rewrite); },
  };
}

/** Liste des fichiers à précacher par public/module/sw.js (hors connexion). */
function modulePrecache(): Plugin {
  return {
    name: 'cf-module-precache',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const files = Object.keys(bundle).filter(f => f.startsWith('assets/') && !f.endsWith('.map'));
        this.emitFile({ type: 'asset', fileName: 'module/precache.json', source: JSON.stringify(files.map(f => `../${f}`)) });
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwind(), moduleRoutes(), modulePrecache()],
  // La vue 3D lit le modèle du navire dans app/data/navire/ : le serveur de développement
  // doit pouvoir lire ce dossier voisin, et une seule copie de three doit être chargée.
  resolve: { dedupe: ['three'] },
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        accueil: resolve(import.meta.dirname, 'index.html'),
        module: resolve(import.meta.dirname, 'module/index.html'),
      },
    },
  },
});
