import { defineConfig, devices } from '@playwright/test';

// The suite runs against the fixture site in tests/fixture-site, a small
// made-up show whose feed and media are answered from tests/fixture-site/feed
// (by MSW in the build, and by tests/e2e/fixture.ts in the browser), never the
// network. It has its own default port, so it never meets the whiskey.fm dev
// server on 4321.
const port = process.env.E2E_PORT || '4400';
const baseURL = `http://localhost:${port}`;
// CI's build job leaves the built site in tests/fixture-site/dist. Locally the
// suite builds it first; E2E_DEV=1 runs the dev server instead, for
// iterating. --ignore-lock keeps the dev server in the foreground, where
// Playwright can own it: Astro 7 backgrounds `astro dev` when an AI agent
// runs it.
const siteCommand = process.env.E2E_DEV
  ? `pnpm dev --port ${port} --ignore-lock`
  : `${process.env.CI ? '' : 'pnpm build:site && '}PORT=${port} pnpm start`;

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// require('dotenv').config();

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests/e2e',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* CI runs one browser per job; two workers fit its four cores beside the
     servers. */
  workers: process.env.CI ? 2 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry'
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] }
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] }
    }

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  webServer: {
    command: siteCommand,
    cwd: 'tests/fixture-site',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180 * 1000
  }
});
