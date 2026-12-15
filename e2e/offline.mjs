// Offline, reconnecting, two devices editing one page, backup files, signing out and the owner's studio.
// Needs the built app: npm run build, npm run preview, then: npm run test:offline
import { readFileSync } from 'node:fs';

// The shared helpers read this too, so it is set before they load.
process.env.E2E_URL ??= 'http://localhost:4173';
const { DESKTOP, launch, onboard, open, OUT, PHONE, shot, signIn, URL, verifyPhone } = await import('./kit.mjs');
const browser = await launch();
const stamp = Date.now();
const email = `offline${stamp}@dearday.test`;
let failed = 0;
const a = await open(browser);
const { page, ctx } = a;
const step = async (name, fn) => {
  try { await fn(); console.log(`ok    ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); await shot(page, `fail-${name.replace(/\W+/g, '-')}`); }
};
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const write = async (p, title, text) => { await p.goto(`${URL}/diary/new`); await p.waitForURL(/edit/); await p.getByLabel('Title').fill(title); await p.getByLabel('Diary page').click(); await p.keyboard.type(text); await p.getByRole('button', { name: 'Done' }).click(); await p.getByText(text).first().waitFor(); };
const saved = (p) => p.getByText('Saved on this PC').first().waitFor({ timeout: 20000 });

await step('install the offline copy', async () => {
  await signIn(page, email); await verifyPhone(page); await onboard(page); await page.getByRole('heading', { name: /Mira/ }).waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(800);
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the service worker is not in charge of the page');
});
await step('everything opens with no connection', async () => {
  await ctx.setOffline(true);
  for (const r of ['/', '/diary', '/calendar', '/plan', '/create', '/create/notebook', '/create/stickers/new', '/memories', '/shop', '/space/appearance', '/space/storage']) {
    await page.goto(URL + r); await page.locator('h1').first().waitFor();
  }
  await page.goto(URL); await page.waitForTimeout(500); await shot(page, '80-offline-home');
});
await step('write, plan and brainstorm offline', async () => {
  await write(page, 'Power cut evening', 'Candles and carrom.');
  await page.goto(`${URL}/create`); await page.getByRole('button', { name: /New mind map/ }).click(); await page.getByRole('dialog').getByLabel('Central topic').fill('Offline idea'); await page.getByRole('dialog').getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByText('Offline idea').first().waitFor(); await page.waitForTimeout(800);
  await page.reload(); await page.getByText('Offline idea').first().waitFor();
  await page.goto(`${URL}/diary`); await page.getByText('Power cut evening').waitFor();
  await page.goto(`${URL}/diary/new`); await page.waitForURL(/edit/); await page.getByLabel('Title').fill('Closed mid-sentence'); await page.goto(`${URL}/diary`); await page.getByText('Closed mid-sentence').waitFor(); await shot(page, '81-offline-diary');
});
const two = await open(browser, PHONE);
await step('reconnect, then see it on another device', async () => {
  await ctx.setOffline(false); await saved(page);
  await signIn(two.page, email); await two.page.getByRole('heading', { name: /Mira/ }).waitFor({ timeout: 15000 });
  await two.page.getByText('Power cut evening').first().waitFor({ timeout: 15000 });
});
await step('two edits to one page ask which to keep', async () => {
  const edit = async (p, title) => { await p.goto(`${URL}/diary`); await p.getByText('Power cut').first().click(); await p.getByRole('link', { name: 'Edit' }).click(); await p.getByLabel('Title').fill(title); await p.getByRole('button', { name: 'Done' }).click(); await p.waitForTimeout(500); };
  await ctx.setOffline(true); await edit(page, 'Power cut, my laptop words');
  await edit(two.page, 'Power cut, my phone words'); await two.page.waitForTimeout(4000);
  await ctx.setOffline(false); await page.waitForTimeout(4000);
  await page.goto(`${URL}/space/storage`); await page.getByText('Choose what to keep').waitFor(); await page.waitForTimeout(400); await shot(page, '82-conflict', true);
  await page.getByRole('button', { name: /Keep both/ }).click(); await page.waitForTimeout(3000);
  await page.goto(`${URL}/diary`); await page.getByText('my laptop words').first().waitFor(); await page.getByText('my phone words').first().waitFor();
});
await step('export, then import into a new account', async () => {
  await page.goto(`${URL}/space/storage`);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export everything' }).click()]);
  await dl.saveAs(`${OUT}/backup.json`); expect(readFileSync(`${OUT}/backup.json`, 'utf8').includes('Candles and carrom'), 'the export is missing a page');
  const b = await open(browser); await signIn(b.page, `import${stamp}@dearday.test`); await verifyPhone(b.page); await onboard(b.page); await b.page.getByRole('heading', { name: /Mira/ }).waitFor();
  await b.page.goto(`${URL}/diary`); await b.page.waitForTimeout(600); expect(!(await b.page.getByText('Power cut').count()), 'one account can see another’s pages');
  await b.page.goto(`${URL}/space/storage`);
  const [ch] = await Promise.all([b.page.waitForEvent('filechooser'), b.page.getByRole('button', { name: 'Import a backup' }).click()]);
  await ch.setFiles(`${OUT}/backup.json`); await b.page.waitForTimeout(1000); await shot(b.page, '83-import');
  if (await b.page.getByRole('dialog').count()) await b.page.getByRole('dialog').getByRole('button').last().click();
  await b.page.waitForTimeout(1200);
  await b.page.goto(`${URL}/diary`); await b.page.getByText('my laptop words').first().waitFor(); await b.ctx.close();
});
await step('the studio is for the owner only', async () => {
  await page.goto(`${URL}/space/studio`); await page.waitForTimeout(700); expect(!(await page.getByRole('button', { name: /New pack/ }).count()), 'a normal person can open the studio');
  const o = await open(browser); await signIn(o.page, 'owner@dearday.test'); await o.page.waitForTimeout(2500);
  if (await o.page.getByLabel('Phone number').count()) await verifyPhone(o.page);
  await o.page.waitForTimeout(800);
  if (await o.page.getByText('Choose your stationery').count()) await onboard(o.page);
  await o.page.getByRole('heading', { name: /Mira/ }).waitFor();
  await o.page.goto(`${URL}/space/studio`); await o.page.waitForTimeout(900); await shot(o.page, '84-studio');
  await o.page.getByRole('button', { name: /New pack/ }).first().click(); const d = o.page.getByRole('dialog').last();
  await d.getByLabel('Title').fill(`Test pack ${stamp}`); await d.getByLabel('Price in rupees').fill('49');
  const [ch] = await Promise.all([o.page.waitForEvent('filechooser'), d.getByRole('button', { name: /picture|upload|add/i }).first().click()]);
  await ch.setFiles('public/icon-512.png'); await o.page.waitForTimeout(700);
  await d.getByRole('switch').last().click(); await o.page.waitForTimeout(200); await shot(o.page, '85-pack-form');
  await d.getByRole('button', { name: /save|create|add pack/i }).last().click(); await o.page.waitForTimeout(1500); await shot(o.page, '86-studio-after');
  await page.goto(`${URL}/shop`); await page.getByText(`Test pack ${stamp}`).waitFor(); await page.getByText('₹49').first().waitFor();
  await o.page.getByText(`Test pack ${stamp}`).first().click(); await o.page.waitForTimeout(400);
  await o.page.getByRole('button', { name: 'Delete pack' }).click(); await o.page.waitForTimeout(300); await o.page.getByRole('dialog').last().getByRole('button').last().click(); await o.page.waitForTimeout(800); await o.ctx.close();
});
await step('draw on a board by touch', async () => {
  const p = two.page; await p.goto(`${URL}/create`); await p.getByRole('button', { name: /New canvas/ }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Create', exact: true }).click();
  const s = p.getByTestId('surface'); await s.waitFor(); await p.waitForTimeout(500); await shot(p, '86b-board'); await p.getByRole('button', { name: 'Pen', exact: true }).click(); const r = await s.boundingBox();
  const cdp = await two.ctx.newCDPSession(p); const at = (i) => [{ x: r.x + 80 + i * 10, y: r.y + 200 + Math.sin(i / 2) * 40 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) }); for (let i = 1; i < 18; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(900); await shot(p, '87-touch'); expect(await p.getByRole('button', { name: 'Undo' }).isEnabled(), 'the stroke was not kept');
});
await step('sign out and back in', async () => {
  await page.goto(`${URL}/space/privacy`); await page.getByRole('button', { name: 'Sign out' }).click(); await page.waitForTimeout(700); await shot(page, '88-signout');
  if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button').last().click();
  await page.getByRole('button', { name: /Google/ }).waitFor();
  await signIn(page, email); await page.getByRole('heading', { name: /Mira/ }).waitFor({ timeout: 15000 });
});
await step('delete the account', async () => {
  await page.goto(`${URL}/space/privacy`); await page.getByRole('button', { name: 'Delete my account' }).click(); await page.waitForTimeout(400); await shot(page, '89-delete');
  const d = page.getByRole('dialog').last(); if (await d.getByRole('textbox').count()) await d.getByRole('textbox').fill('DELETE');
  await d.getByRole('button').last().click(); await page.getByRole('button', { name: /Google/ }).waitFor({ timeout: 15000 });
});
const errs = [...a.problems, ...two.problems].filter((p) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(p));
if (errs.length) { failed++; console.log('page errors:', errs.join('\n')); }
await browser.close();
console.log(failed ? `\n${failed} problem(s)` : '\nEverything passed');
process.exit(failed ? 1 : 0);
