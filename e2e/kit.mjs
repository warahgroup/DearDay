import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

export const URL = process.env.E2E_URL ?? 'http://localhost:5173';
export const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
export const launch = () => chromium.launch({ channel: process.env.E2E_CHANNEL ?? 'msedge', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
export const DESKTOP = { viewport: { width: 1440, height: 900 } };
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };

/** Opens a page that records every console error and failed request. */
export async function open(browser, options = DESKTOP) {
  const ctx = await browser.newContext({ permissions: ['microphone', 'notifications'], locale: 'en-IN', timezoneId: 'Asia/Kolkata', ...options });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(`${e.message}\n${e.stack?.split('\n').slice(1, 4).join('\n')}`));
  page.setDefaultTimeout(8000);
  return { ctx, page, problems };
}
export const shot = (page, name, full = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full });

export async function signIn(page, email) {
  await page.goto(URL);
  await page.getByRole('button', { name: /Google/ }).click();
  await page.getByLabel('Name').fill('Mira Sen');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('dialog').getByRole('button').last().click();
}
export async function verifyPhone(page) {
  await page.getByLabel('Country').selectOption('IN');
  await page.getByLabel('Phone number').fill('9876543210');
  await page.getByRole('button', { name: 'Send code' }).click();
  const code = await page.getByTestId('practice-code').textContent();
  await page.getByLabel(/Code for/).fill(code);
  await page.getByRole('button', { name: 'Verify number' }).click();
}
export async function onboard(page) {
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Open my diary' }).click();
  await page.getByText('How are you today?').waitFor(); // Not just the greeting: that also appears in the last step's preview.
}
