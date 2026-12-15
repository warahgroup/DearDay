// Takes pictures of any screen with a lived-in diary. Needs the dev server.
// E2E_URL=http://localhost:5199 node e2e/look.mjs [desktop|tablet|phone] [theme] /route /route#name ...
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { DESKTOP, onboard, OUT, PHONE, shot, signIn, URL, verifyPhone } from './kit.mjs';
const [size = 'desktop', theme = 'botanical', ...routes] = process.argv.slice(2);
const SIZES = { desktop: DESKTOP, phone: PHONE, tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true } };
const dir = `${OUT}/profile`, fresh = !existsSync(dir);
export const ctx = await chromium.launchPersistentContext(dir, { channel: process.env.E2E_CHANNEL ?? 'msedge', locale: 'en-IN', timezoneId: 'Asia/Kolkata', ...SIZES[size] });
export const page = ctx.pages()[0] ?? (await ctx.newPage());
page.setDefaultTimeout(8000);
page.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text()));
page.on('pageerror', (e) => console.log('PAGEERR', e.message, e.stack?.split('\n').slice(1, 4).join('\n')));
if (fresh) {
  await signIn(page, `look${Date.now()}@dearday.test`); await verifyPhone(page); await onboard(page);
  await page.evaluate(async () => {
    const { create, patch } = await import('/src/db/repo.ts'); const { addMedia } = await import('/src/lib/media.ts'); const { setSettings } = await import('/src/db/hooks.ts'); const { db } = await import('/src/db/db.ts');
    await setSettings({ onboardedAt: new Date().toISOString() });
    for (const b of await db().books.toArray()) await db().books.delete(b.id);
    const B = {};
    for (const [i, [name, color, cover, foil, ribbon]] of [['My Daily Diary', '#37462f', 'wildflowers', '#e2c587', '#b4503f'], ['Travel Journal', '#1f4a63', 'compass', '#ecd7a4', '#c5623a'], ['Gratitude Journal', '#8a3b4c', 'rose', '#f0d3a6', null], ['Personal Thoughts', '#2b2b45', 'moon', '#e6cf9a', '#a9b4d8'], ['Memories', '#d9b98a', 'laurel', '#5f3524', '#8a3b4c'], ['Special Moments', '#9a3d1f', 'sunburst', '#ffdf94', null]].entries()) B[name] = (await create('books', { name, color, cover, foil, ribbon, stickerId: null, order: i })).id;
    const day = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toLocaleDateString('en-CA'); };
    const long = 'The rain stopped just after four and the whole lane smelled of wet earth. We took the long way to the lake because Amma wanted to see the new bakery, and then we stood at the window far too long choosing between the lemon cake and the one with figs.';
    const E = [['My Daily Diary', 0, 'After the rain', `<p>${long}</p><p>We bought both.</p><h2>Things I want to keep</h2><ul><li>The light on the water</li><li>Her laugh at the five ducks</li><li>A leaf shaped like a heart</li></ul>`, 'good', ['family', 'lake'], [{ key: 'a', stickerId: 'pack:par-avion:swallow', x: 0.8, y: 60, size: 0.2, rotation: 8 }]],
      ['My Daily Diary', 2, 'A slow Saturday', `<p>${long}</p><p>${long}</p><blockquote>Nothing needed doing, and so nothing was done.</blockquote><p>${long}</p><p>${long}</p><p>${long}</p>`, 'calm', ['home']],
      ['My Daily Diary', 5, 'First day at the studio', `<p>${long}</p><p>I was early. The kettle takes nine minutes.</p>`, 'great', ['work']],
      ['Travel Journal', 40, 'Kochi, by ferry', `<p>${long}</p>`, 'great', ['travel', 'family']], ['Gratitude Journal', 3, 'Three good things', '<ol><li>Warm bread</li><li>The window seat</li><li>A letter from Ravi</li></ol>', 'good', []], ['Memories', 365, 'The old house', `<p>${long}</p>`, 'calm', ['family']]];
    for (const [book, ago, title, html, mood, tags, stickers = []] of E) await create('entries', { bookId: B[book], title, html, text: html.replace(/<[^>]+>/g, ' '), date: day(ago), mood, tags, isFavorite: ago === 0, isDraft: false, font: null, paper: null, border: null, stickers, music: [] });
    const at = (n, h) => { const d = new Date(Date.now() + n * 864e5); d.setHours(h, 0, 0, 0); return d.toISOString(); };
    for (const [title, n, h, category, sticker] of [['Pottery class', 0, 17, 'personal', null], ['Lunch with Ravi', 1, 13, 'personal', 'free:coffee'], ["Asha's birthday", 3, null, 'birthday', null], ['Dentist', 6, 10, 'appointment', null], ['Train to Munnar', 9, 7, 'travel', 'pack:par-avion:ticket'], ['Design review', -4, 11, 'meeting', null], ['Harvest holiday', 12, null, 'holiday', null]]) await create('events', { title, description: '', notes: '', location: '', category, color: null, allDay: h === null, startDate: day(-n), endDate: day(-n), startAt: h === null ? null : at(n, h), endAt: h === null ? null : at(n, h + 1), repeat: null, exdates: [], seriesId: null, reminders: [], stickerId: sticker });
    for (const [title, due, done] of [['Water the ferns', 0, false], ['Post the letter', 0, true], ['Book train seats', -2, false]]) await create('tasks', { title, notes: '', dueDate: day(due), dueTime: null, priority: 'normal', category: 'Home', repeat: null, remind: false, doneAt: done ? new Date().toISOString() : null, doneDates: [] });
    await create('notes', { folderId: null, title: 'Names for the shop', body: 'Little Fern. The Paper Boat. Saltwater & Ink.', tags: ['shop'], checklist: [], isFavorite: true, color: null });
    await create('notes', { folderId: null, title: 'Birthday ideas', body: 'Pressed flower frame, concert tickets, a recipe book we write together.', tags: [], checklist: [], isFavorite: false, color: null });
    await create('memories', { title: 'Learned to swim', note: 'Forty years old and finally floating.', date: day(90), kind: 'milestone', stickerId: 'free:star', isFavorite: true });
    const photo = async (n, hue, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `hsl(${hue} 45% 78%)`); g.addColorStop(0.55, `hsl(${hue + 20} 40% 62%)`); g.addColorStop(0.56, `hsl(${hue + 150} 26% 40%)`); g.addColorStop(1, `hsl(${hue + 140} 30% 26%)`); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = `hsl(${hue - 10} 70% 92%)`; x.beginPath(); x.arc(w * 0.7, h * 0.28, w * 0.07, 0, 7); x.fill(); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); };
    const entries = await db().entries.toArray();
    for (const [title, hue, w, h, cap] of [['After the rain', 30, 1200, 800, 'The lake at five'], ['Kochi, by ferry', 200, 900, 1200, 'From the top deck'], ['Kochi, by ferry', 16, 1200, 900, 'Sunset crossing'], ['The old house', 60, 1200, 900, '']]) { const e = entries.find((q) => q.title === title); const b = await photo(0, hue, w, h); const m = await addMedia(b, { type: 'entry', id: e.id, date: e.date }, { name: 'photo.jpg' }); await patch('media', m.id, { caption: cap }); }
  });
}
await page.goto(URL);
await page.evaluate(async (t) => { const { setSettings } = await import('/src/db/hooks.ts'); await new Promise((r) => setTimeout(r, 600)); const dark = t.endsWith('-dark'); await setSettings({ paletteId: t.replace('-dark', ''), appearance: dark ? 'dark' : 'light' }); }, theme);
for (const r of routes) {
  const [path, name] = r.split('#');
  await page.goto(URL + path); await page.waitForTimeout(1300);
  await shot(page, name ?? `${size}${path.replace(/\W+/g, '-')}`, process.env.FULL === '1');
}
if (!process.env.KEEP) await ctx.close();
