import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  outputDir: '../test-results',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'block' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/pt/', reuseExistingServer: true, cwd: resolve(import.meta.dirname, '..') },
  projects: (['Chrome', 'Firefox', 'Safari'] as const).map(b => ({
    name: { Chrome: 'chromium', Firefox: 'firefox', Safari: 'webkit' }[b],
    use: { ...devices[`Desktop ${b}`], viewport: { width: 1440, height: 900 } },
  })),
});
