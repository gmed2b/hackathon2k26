/**
 * Configuration Vite de l'atelier des plans.
 *
 *   npm run dev     → http://localhost:5180/  (API attendue sur http://127.0.0.1:8000, ou VITE_API_URL)
 *   npm run build   → dist/
 *   npm run test    → tests Vitest de la logique pure (tests/)
 */
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 5180, strictPort: true },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
