import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'block' },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/pt/', reuseExistingServer: true },
  projects: (['Chrome', 'Firefox', 'Safari'] as const).map(b => ({
    name: { Chrome: 'chromium', Firefox: 'firefox', Safari: 'webkit' }[b],
    use: { ...devices[`Desktop ${b}`], viewport: { width: 1440, height: 900 } },
  })),
});
