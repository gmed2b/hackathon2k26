import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Mode « embarque » : un seul fichier HTML autonome (JS, CSS et plans inclus),
// embarqué dans l'app mobile pour fonctionner sans réseau à bord.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'embarque' ? [viteSingleFile()] : [],
  server: { fs: { allow: ['..'] } },
  build: { outDir: mode === 'embarque' ? 'dist-embarque' : 'dist', chunkSizeWarningLimit: 2000 },
}))
