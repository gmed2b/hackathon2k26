import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/** Tests unitaires de la web app (Vitest, jsdom). */
export default defineConfig({
  plugins: [react()],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    globals: false,
    restoreMocks: true,
  },
});
