// Pictures of a first visit: the door, the phone check, choosing the stationery and binding the first diary.
// node e2e/door.mjs [desktop|tablet|phone]
import { DESKTOP, launch, open, PHONE, shot, URL } from './kit.mjs';
const size = process.argv[2] ?? 'desktop';
const b = await launch();
const { page, problems } = await open(b, { desktop: DESKTOP, phone: PHONE, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true } }[size]);
const snap = async (n, full) => { await page.waitForTimeout(900); await shot(page, `${size}-door-${n}`, full); };
await page.goto(URL); await snap('1-welcome', true);
await page.getByRole('button', { name: 'Rose', exact: true }).click();
await page.getByRole('button', { name: /Google/ }).click(); await snap('2-signin');
await page.getByLabel('Name').fill('Mira Sen'); await page.getByLabel('Email').fill(`door${Date.now()}@dearday.test`);
await page.getByRole('dialog').getByRole('button').last().click();
await page.waitForTimeout(430); await shot(page, `${size}-door-3-opening`);
await page.getByLabel('Phone number').waitFor(); await snap('4-phone');
await page.getByLabel('Country').selectOption('IN'); await page.getByLabel('Phone number').fill('9876543210'); await page.getByRole('button', { name: 'Send code' }).click();
const code = await page.getByTestId('practice-code').textContent(); await page.getByLabel(/Code for/).fill(code); await page.getByRole('button', { name: 'Verify number' }).click();
await page.getByRole('button', { name: 'Continue' }).waitFor(); await snap('5-stationery', true);
await page.getByRole('button', { name: 'Continue' }).click(); await snap('6-writing', true);
await page.getByRole('button', { name: 'Continue' }).click(); await snap('7-diary', true);
await page.getByRole('button', { name: 'Continue' }).click(); await snap('8-name');
await page.getByRole('button', { name: 'Open my diary' }).click(); await page.getByText('How are you today?').waitFor(); await snap('9-home', true);
console.log(problems.join('\n') || 'no console errors'); await b.close();
