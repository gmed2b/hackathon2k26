/**
 * Configuration Vite du module (multi-pages) : reprend vite.config.ts tel quel
 * (plugins du prototype inclus) et ajoute l'entrée /module/ sans modifier le fichier d'origine.
 *
 *   npm run dev:module    → http://localhost:5173/module/
 *   npm run build         → dist/index.html (prototype) + dist/module/index.html (module)
 */
import { defineConfig, mergeConfig, type Connect, type Plugin } from 'vite';
import { resolve } from 'node:path';
import base from './vite.config';

const MODULE_ROUTES = /^\/module\/(booking|explore|navigation)\/?(\?.*)?$/;

/** Routes proposées /module/booking, /module/explore, /module/navigation → module/index.html. */
function moduleRoutes(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const match = req.url ? MODULE_ROUTES.exec(req.url) : null;
    if (match) req.url = `/module/index.html${match[2] ?? ''}`;
    next();
  };
  return {
    name: 'ferrypilot-module-routes',
    configureServer: server => { server.middlewares.use(rewrite); },
    configurePreviewServer: server => { server.middlewares.use(rewrite); },
  };
}

/** Liste des fichiers à précacher par public/module/sw.js. */
function modulePrecache(): Plugin {
  return {
    name: 'ferrypilot-module-precache',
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

export default mergeConfig(base, defineConfig({
  plugins: [moduleRoutes(), modulePrecache()],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        prototype: resolve(import.meta.dirname, 'index.html'),
        module: resolve(import.meta.dirname, 'module/index.html'),
      },
    },
  },
}));
