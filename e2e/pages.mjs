// The website version: it opens offline from its folder, keeps diaries apart and says plainly that there is no backup.
// Needs the built site served under its folder: E2E_URL=http://localhost:4180/DearDay node e2e/pages.mjs
import { launch, onboard, open, PHONE, shot, signIn, URL, verifyPhone } from './kit.mjs';
const browser = await launch();
const { page, ctx, problems } = await open(browser, PHONE);
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const email = `site${Date.now()}@dearday.test`;
await page.goto(URL); await page.getByText('is not backed up').waitFor(); await shot(page, 'site-welcome');
await signIn(page, email); await verifyPhone(page); await onboard(page);
await page.goto(`${URL}/diary/new`); await page.waitForURL(/edit/); await page.getByLabel('Title').fill('Kept here'); await page.getByLabel('Diary page').click(); await page.keyboard.type('Only in this browser.');
await page.getByRole('button', { name: 'Done' }).click(); await page.getByText('Only in this browser.').first().waitFor();
await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(3000); await page.reload();
await ctx.setOffline(true);
for (const r of ['/', '/diary', '/calendar', '/shop', '/space/storage']) { await page.goto(URL + r); await page.locator('h1:visible, h2:visible').first().waitFor(); }
console.log('ok    opens offline'); await page.waitForTimeout(500);
expect(await page.getByText('Saved in this browser').count(), 'the storage page does not say where the diary is'); await shot(page, 'site-storage');
await ctx.setOffline(false);
const leave = async (choice) => { await page.goto(`${URL}/space/privacy`); await page.getByRole('button', { name: 'Sign out' }).click(); await shot(page, 'site-leave'); await page.getByText(choice).click(); await page.getByRole('button', { name: /Google/ }).waitFor(); };
await leave('Sign out and keep my diary here'); await signIn(page, email); await page.getByRole('heading', { name: /Mira/ }).waitFor();
await page.goto(`${URL}/diary`); await page.getByRole('tab', { name: 'Timeline' }).click(); await page.getByText('Kept here').first().waitFor(); console.log('ok    sign out, keep, sign in');
const other = await open(browser); await signIn(other.page, email); await other.page.getByLabel('Phone number').waitFor(); console.log('ok    another browser sees nothing');
await leave('Sign out and erase my diary'); await signIn(page, email); await page.getByRole('button', { name: 'Continue' }).waitFor(); console.log('ok    sign out and erase');
const real = problems.filter((p) => !p.includes('404') && !p.includes('INTERNET_DISCONNECTED')); expect(!real.length, real.join('\n'));
await browser.close(); console.log('\nEverything passed');
