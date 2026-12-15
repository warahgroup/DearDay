// Paints the flowers. Run: node art/flora.mjs [stems|corners|garlands|wreaths]
import { load, OUT, sheet, studio, write } from './kit.mjs';
const only = process.argv[2] ?? '';
const B = await load('art/botanica.ts');
const { browser, page } = await studio();
const each = (folder, draw, w, h, width) => Object.entries(B.SETS).map(([id, s], i) => [`${folder}/${id}`, draw(s, i + 4), w, h, width]);
const jobs = [
  ...Object.keys(B.SPECIES).map((id) => [`stems/${id}`, B.specimen(id), 1400, 1400, 0]),
  ...each('corners', B.corner, 1400, 1400, 760), ...each('garlands', B.garland, 1500, 477, 900), ...each('wreaths', B.wreath, 1200, 1200, 640),
].filter(([n]) => n.includes(only));
const shown = [];
let bytes = 0;
for (const [name, svg, w, h, width] of jobs) {
  const url = await page.evaluate(async ({ svg, w, h, width, name }) => {
    const art = Paint.inkAndWash(await Paint.rasterAt(svg, w, h), { seed: Paint.hash(name) % 1000, u: 0.82, hatch: 0.6, line: 0.78, tone: 0.9, ink: name.includes('elegant') ? [88, 74, 58] : [74, 56, 46] });
    const cut = width ? art : Paint.trim(art);
    return Paint.webp(Paint.fit(cut, width || Math.round(Math.min(520, cut.width * Math.min(1, 620 / cut.height)))), 0.86);
  }, { svg, w, h, width, name });
  bytes += write(`${OUT}/${name}.webp`, url);
  shown.push([name, url]);
}
await sheet(browser, process.env.SHEET ?? 'node_modules/.art/flora.png', shown, only === 'stems' ? { cell: 190, cols: 7, height: 320 } : { cell: 380, cols: 4, height: only === 'garlands' ? 130 : 380 });
await browser.close();
console.log(shown.length, 'pieces', Math.round(bytes / 1024), 'KB');
