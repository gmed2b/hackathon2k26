import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** Tests unitaires du module (les tests node:test du prototype restent dans tests/*.test.ts). */
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    globals: false,
    restoreMocks: true,
  },
});
