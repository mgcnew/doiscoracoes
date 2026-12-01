import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta no build de produção (`vite preview`).
 * Os dados são os mocks do design: cada teste abre uma página nova, então o
 * estado em memória começa sempre igual.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'pt-BR',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /toque\.spec/ },
    { name: 'pixel7', use: { ...devices['Pixel 7'] }, testMatch: /toque\.spec/ },
  ],
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
