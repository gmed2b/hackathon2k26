import { defineConfig, devices } from '@playwright/test';

/**
 * Tests navigateur du module (Chromium). Le serveur testé est le BUILD de production
 * (`npm run build` puis `vite preview`), sur un port dédié pour ne gêner aucun autre serveur.
 * E2E_SKIP_BUILD=1 réutilise le dernier build.
 */
const PORT = Number(process.env.E2E_PORT ?? 4180);
const build = process.env.E2E_SKIP_BUILD ? '' : 'npm run build && ';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  reporter: [['list'], ['html', { outputFolder: 'artifacts/playwright-report', open: 'never' }]],
  outputDir: 'artifacts/test-results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 1440, height: 900 },
      // WebGL logiciel (SwiftShader) pour la vue 3D en mode sans écran.
      launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
    },
  }],
  webServer: {
    command: `${build}npx vite preview --config vite.module.config.ts --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/module/`,
    timeout: 240_000,
    reuseExistingServer: false,
  },
});
