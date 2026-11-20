import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) {
  throw new Error(
    'Set E2E_BASE_URL to the running development preview before starting Clerk browser tests.',
  );
}

const target = new URL(baseURL);
const allowedDevelopmentHost =
  target.hostname === 'localhost' ||
  target.hostname === '127.0.0.1' ||
  target.hostname.endsWith('.replit.dev');
if (!allowedDevelopmentHost) {
  throw new Error('Clerk browser tests only run against localhost or a Replit development preview.');
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  reporter: 'line',
  timeout: 300_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    // Auth traces can include browser session cookies, so don't persist them.
    trace: 'off',
    ...devices['Desktop Chrome'],
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? '/repl/tools/bin/chromium',
      args: ['--no-sandbox'],
    },
  },
  projects: [
    {
      name: 'language',
      testMatch: /language\.spec\.ts/,
    },
    {
      name: 'clerk-setup',
      testMatch: /global\.setup\.ts/,
    },
    {
      name: 'chromium',
      testMatch: /.*\.spec\.ts/,
      dependencies: ['clerk-setup'],
    },
  ],
});
