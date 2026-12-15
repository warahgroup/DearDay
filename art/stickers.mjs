// Paints every sticker and writes the list the app reads. Run: node art/stickers.mjs [part of a name]
import { writeFileSync } from 'node:fs';
import { load, OUT, sheet, studio, write } from './kit.mjs';
const only = process.argv[2];
const A = await load('art/all.ts');
const GARDEN = [['rose', 'Garden rose'], ['anemone', 'Anemone'], ['cosmos', 'Cosmos'], ['lavender', 'Lavender'], ['fern', 'Fern frond'], ['poppy', 'Field poppy'], ['violet', 'Violets'], ['daffodil', 'Daffodil'], ['hydrangea', 'Hydrangea'], ['delphinium', 'Delphinium'], ['eucalyptus', 'Eucalyptus'], ['mum', 'Chrysanthemum']];
const packs = [
  ...A.PREMIUM_PACKS,
  { id: 'pressed-garden', title: 'Pressed Garden', description: 'Twelve stems from a summer border, painted the way a botanist would keep them.', category: 'Flowers', stickers: GARDEN.map(([id, name]) => ({ id, name, category: 'Flowers', flower: A.specimen(id, 5) })) },
  { id: 'par-avion', title: 'Par Avion', description: 'Stamps, steamers and letters carried home by swallows.', category: 'Travel', stickers: A.PAR_AVION },
];
const groups = [['free', A.FREE_ART], ['trim', A.TRIMMINGS], ...packs.map((p) => [p.id, p.stickers])];
const bare = ({ id, name, category }) => ({ id, name, category });
writeFileSync('src/features/stickers/art.json', JSON.stringify({ free: A.FREE_ART.map(bare), trim: A.TRIMMINGS.map(bare), packs: packs.map((p) => ({ ...p, stickers: p.stickers.map(bare) })) }, null, 1));
const all = groups.flatMap(([g, l]) => l.map((s) => [g, s])).filter(([g, s]) => !only || only.split(',').some((o) => `${g}/${s.id}`.includes(o)));
const { browser, page } = await studio();
const shown = [];
let bytes = 0;
for (const [group, s] of all) {
  const url = await page.evaluate(async ({ art, flower, id }) => {
    const seed = Paint.hash(id) % 1000;
    if (flower) {
      const cut = Paint.trim(Paint.inkAndWash(await Paint.rasterAt(flower, 1200, 1200), { seed, u: 0.8, hatch: 0.6, line: 0.8 })), n = Math.max(cut.width, cut.height), c = Paint.canvas(n);
      c.getContext('2d').drawImage(cut, (n - cut.width) / 2, (n - cut.height) / 2);
      return Paint.webp(Paint.fit(Paint.dieCut(c, 800, 0.018), 440), 0.9);
    }
    const flat = await Paint.raster(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104" width="800" height="800"><g transform="translate(2 2)">${art}</g></svg>`, 800);
    return Paint.webp(Paint.fit(Paint.dieCut(Paint.inkAndWash(flat, { seed }), 800), 400), 0.9);
  }, s);
  bytes += write(`${OUT}/stickers/${group}/${s.id}.webp`, url);
  shown.push([s.name, url]);
}
await sheet(browser, process.env.SHEET ?? 'art/preview.png', shown);
await browser.close();
console.log(shown.length, 'stickers', Math.round(bytes / 1024), 'KB');
