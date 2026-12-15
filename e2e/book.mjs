// Turns pages every way there is, and takes pictures. node e2e/book.mjs <size> <theme>
process.env.KEEP = '1';
const size = process.argv[2] ?? 'desktop'; process.argv = [process.argv[0], process.argv[1], size, process.argv[3] ?? 'botanical'];
const { page, ctx } = await import('./look.mjs');
const U = process.env.E2E_URL;
const info = await page.evaluate(async () => { const { db } = await import('/src/db/db.ts'); const b = (await db().books.toArray()).find((x) => x.name === 'My Daily Diary'); const e = (await db().entries.toArray()).filter((x) => x.bookId === b.id && !x.deletedAt); return { b: b.id, slow: e.find((x) => x.title === 'A slow Saturday').id, first: e.find((x) => x.title.startsWith('First')).id }; });
const label = () => page.getByText(/^Page [\d to–-]+ of \d+|^Cover|Page \d/).first().textContent().catch(() => '?');
const snap = (n) => page.screenshot({ path: `e2e/out/${size}-book-${n}.png` });
await page.evaluate(async (i) => { const { patch } = await import('/src/db/repo.ts'); await patch('entries', i.slow, { paper: 'kraft' }); await patch('entries', i.first, { paper: 'night' }); }, info);
await page.goto(`${U}/diary/${info.slow}`); await page.waitForTimeout(1600); console.log('slow', await label()); await snap('kraft');
await page.goto(`${U}/diary/${info.first}`); await page.waitForTimeout(1600); console.log('first', await label()); await snap('night');
const v = page.viewportSize();
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1100); console.log('key right', await label());
await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1100); console.log('key left', await label());
await page.getByRole('button', { name: /next page/i }).first().click(); await page.waitForTimeout(1100); console.log('next', await label());
await page.getByRole('button', { name: /previous page/i }).first().click(); await page.waitForTimeout(1100); console.log('prev', await label());
// A corner dragged with the mouse, a corner tapped, and a swipe with a finger.
const c = await page.locator('.corner-lift.r').boundingBox();
const x = c.x + c.width - 10, y = c.y + c.height - 10;
await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - v.width * 0.22, y - 40, { steps: 10 }); await page.waitForTimeout(80); await snap('drag');
await page.mouse.move(v.width * 0.15, y - 30, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(1000); console.log('corner drag', await label());
await page.locator('.corner-lift.l').click({ position: { x: 12, y: 62 } }).catch(() => page.keyboard.press('ArrowLeft')); await page.waitForTimeout(1100); console.log('corner tap back', await label());
if (size !== 'desktop') {
  const cdp = await ctx.newCDPSession(page); const t = (type, X) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: X, y: v.height * 0.5 }] });
  await t('touchStart', v.width * 0.8); for (let i = 1; i < 9; i++) { await t('touchMove', v.width * (0.8 - i * 0.07)); await page.waitForTimeout(16); } await t('touchEnd'); await page.waitForTimeout(1100); console.log('swipe', await label());
  await t('touchStart', v.width * 0.2); for (let i = 1; i < 9; i++) { await t('touchMove', v.width * (0.2 + i * 0.07)); await page.waitForTimeout(16); } await t('touchEnd'); await page.waitForTimeout(1100); console.log('swipe back', await label());
}
await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForTimeout(1200); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(120); await snap('reduced'); await page.waitForTimeout(700); console.log('reduced', await label());
await page.evaluate(async (i) => { const { patch } = await import('/src/db/repo.ts'); await patch('entries', i.slow, { paper: null }); await patch('entries', i.first, { paper: null }); }, info);
await ctx.close();
