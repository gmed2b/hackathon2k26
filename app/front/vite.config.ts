import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

function offlineAssets(): Plugin {
  return {
    name: 'corsicaferries-offline-assets',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        this.emitFile({
          type: 'asset',
          fileName: 'offline-assets.json',
          source: JSON.stringify(Object.keys(bundle).filter(file => file.startsWith('assets/'))),
        });
      },
    },
  };
}

export default defineConfig({ base: './', plugins: [react(), tailwind(), offlineAssets()] });

