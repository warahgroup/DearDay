// Films the diary opening and a page turning, as a strip of stills. KEEP=1 node e2e/frames.mjs desktop botanical
import { page, ctx } from './look.mjs';
import { OUT, URL } from './kit.mjs';
const size = process.argv[2];
const cdp = await ctx.newCDPSession(page);
const film = async (name, act, ms) => {
  const got = []; const on = (f) => { got.push([f.metadata.timestamp, f.data]); void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); };
  cdp.on('Page.screencastFrame', on);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 1000, maxHeight: 1000 });
  await act(); await page.waitForTimeout(ms);
  await cdp.send('Page.stopScreencast'); cdp.off('Page.screencastFrame', on);
  const { writeFileSync, mkdirSync } = await import('node:fs'); mkdirSync(`${OUT}/film`, { recursive: true });
  const span = got.at(-1)[0] - got[0][0]; const pick = 9; const t0 = got[0][0];
  const html = Array.from({ length: pick }, (_, i) => got.reduce((m, f) => (Math.abs(f[0] - t0 - (span * i) / (pick - 1)) < Math.abs(m[0] - t0 - (span * i) / (pick - 1)) ? f : m))).map((f) => `<img src="data:image/jpeg;base64,${f[1]}" style="width:${size === 'phone' ? 200 : 520}px">`).join('');
  const p2 = await ctx.newPage(); await p2.setViewportSize({ width: size === 'phone' ? 1850 : 1600, height: 900 }); await p2.setContent(`<body style="margin:4px;display:flex;flex-wrap:wrap;gap:4px;background:#222">${html}</body>`); await p2.waitForTimeout(300);
  await p2.screenshot({ path: `${OUT}/film-${name}.png`, fullPage: true }); await p2.close(); console.log(name, got.length, 'frames in', span.toFixed(2), 's');
};
await page.goto(URL + '/diary'); await page.waitForTimeout(1500);
await film(`${size}-open`, () => page.getByRole('button', { name: 'Open My Daily Diary' }).click(), 3000);
await page.screenshot({ path: `${OUT}/${size}-opened.png` });
await film(`${size}-turn`, () => page.getByRole('button', { name: 'Previous page' }).click(), 1000);
await page.screenshot({ path: `${OUT}/${size}-turned.png` });
await film(`${size}-close`, () => page.getByRole('button', { name: 'Back to the shelf' }).click(), 900);
await ctx.close();
