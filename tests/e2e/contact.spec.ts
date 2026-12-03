import { createServer, type Server } from 'node:http';

import { expect, test } from '@playwright/test';

// The server posts to DISCORD_WEBHOOK itself, so the browser can't intercept
// it. Point that variable at a loopback port and this file listens there.
const webhook = process.env.DISCORD_WEBHOOK
  ? new URL(process.env.DISCORD_WEBHOOK)
  : undefined;
const stubbable = webhook?.hostname === '127.0.0.1';

test.describe('contact form delivery', () => {
  test.describe.configure({ mode: 'serial' });
  test.skip(!stubbable, 'set DISCORD_WEBHOOK to an http://127.0.0.1 URL');
  // One dev server shares one webhook port, so one browser owns the stub.
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'the webhook stub serves one browser project'
  );

  let server: Server | undefined;
  let received: string[] = [];

  test.beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        received.push(body);
        res.writeHead(204).end();
      });
    });
    await new Promise<void>((resolve) =>
      server!.listen(Number(webhook!.port), '127.0.0.1', resolve)
    );
  });

  test.afterAll(() => {
    server?.close();
  });

  test.beforeEach(async ({ page }) => {
    received = [];
    await page.goto('/contact');
    await page.waitForSelector(
      'astro-island[component-url*="ContactForm"]:not([ssr])'
    );
  });

  test('a person who takes their time reaches the hosts', async ({ page }) => {
    await page.getByLabel('Name').fill('Human Listener');
    await page.getByLabel('Email').fill('listener@example.com');
    await page.getByLabel('Message').fill('Loved the episode on whiskey.');
    await page.waitForTimeout(2200);
    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.getByText('Message sent')).toBeVisible();
    expect(received).toHaveLength(1);
    expect(received[0]).toContain('Human Listener');
  });

  test('a bot that fills every field at once is told it worked and goes nowhere', async ({
    page
  }) => {
    for (const input of await page
      .locator('form[data-props-for="form-state"]')
      .locator('input, textarea')
      .all()) {
      await input.fill('bot@spam.example');
    }
    await page
      .locator('form[data-props-for="form-state"]')
      .evaluate((form: HTMLFormElement) => form.requestSubmit());

    await expect(page.getByText('Message sent')).toBeVisible();
    expect(received).toHaveLength(0);
  });
});
