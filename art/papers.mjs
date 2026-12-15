// Makes the cover stamps, endpapers, paper grain, cloth weave and marbling. Run: node art/papers.mjs
import { load, OUT, sheet, studio, write } from './kit.mjs';
const C = await load('art/covers.ts');
const { browser, page } = await studio();
const shown = [];
let bytes = 0;
const keep = (name, url) => { bytes += write(`${OUT}/${name}.webp`, url); shown.push([name, url]); };

/** Fills turn solid, ink lines turn clear. The colour is added later by the page. */
const stamp = (svg, w, h, q, floor) => page.evaluate(async ({ svg, w, h, q, floor }) => {
  const c = await Paint.rasterAt(svg, w, h), x = c.getContext('2d'), im = x.getImageData(0, 0, w, h), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const far = Math.hypot(d[i] - 74, d[i + 1] - 56, d[i + 2] - 48), t = Math.min(1, Math.max(0, (far - 40) / 130));
    d[i + 3] = d[i + 3] * (floor + (1 - floor) * t * t * (3 - 2 * t)); d[i] = d[i + 1] = d[i + 2] = 0;
  }
  x.putImageData(im, 0, 0);
  return Paint.webp(c, q);
}, { svg, w, h, q, floor });

for (const id of Object.keys(C.COVERS)) if (id !== 'marbled') keep(`covers/${id}`, await stamp(C.coverSvg(id), 720, 1040, 0.8, 0));
for (const id of Object.keys(C.ENDPAPERS)) keep(`endpapers/${id}`, await stamp(C.endpaper(id), 640, 640, 0.7, 0));

const made = await page.evaluate(() => {
  // Value noise that wraps, so every tile joins with itself.
  const noise = (seed, n) => {
    const r = Paint.rng(seed), g = Float32Array.from({ length: n * n }, () => r()), s = (t) => t * t * (3 - 2 * t);
    return (u, v) => { const x = (((u * n) % n) + n) % n, y = (((v * n) % n) + n) % n, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), I = (i + 1) % n, J = (j + 1) % n; return (g[j * n + i] * (1 - a) + g[j * n + I] * a) * (1 - b) + (g[J * n + i] * (1 - a) + g[J * n + I] * a) * b; };
  };
  const tile = (w, h, f, q) => { const c = Paint.canvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [l, a] = f(i / w, j / h, i, j), k = (j * w + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = l; im.data[k + 3] = Math.max(0, Math.min(255, a)); } x.putImageData(im, 0, 0); return [c, x, q]; };
  const r = Paint.rng(9), n1 = noise(1, 6), n2 = noise(2, 24), n3 = noise(3, 90), n4 = noise(4, 200);
  // Paper: soft mottling, tooth, and a few long fibres.
  const [pc, px] = tile(512, 512, (u, v) => { const t = (n1(u, v) - 0.5) * 0.28 + (n3(u, v) - 0.5) * 0.08 + (n4(u, v) - 0.5) * 0.5; return t > 0 ? [255, t * 80] : [96, -t * 38]; });
  px.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const x = r() * 512, y = r() * 512, a = r() * 6.3, l = 10 + r() * 26, b = (r() - 0.5) * 22; px.strokeStyle = r() > 0.5 ? 'rgba(90,66,40,.13)' : 'rgba(255,255,255,.3)'; px.lineWidth = 0.5 + r() * 0.5; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { px.beginPath(); px.moveTo(x + dx, y + dy); px.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5 + b, y + dy + Math.sin(a) * l * 0.5 - b, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); px.stroke(); } }
  // Book cloth: a close linen weave with uneven threads.
  const [cc] = tile(384, 384, (u, v, i, j) => { const p = 4, over = (Math.floor(i / p) + Math.floor(j / p)) % 2, a = (i % p) / p, b = (j % p) / p, across = over ? Math.sin(Math.PI * (b + 0.12)) : Math.sin(Math.PI * (a + 0.12)), thread = over ? n4(0.5, v) : n4(u, 0.5), t = across * 0.8 - 0.48 + (thread - 0.5) * 0.26 + (n2(u, v) - 0.5) * 0.12 + (n4(u + 0.3, v) - 0.5) * 0.5; return [t > 0 ? 255 : 0, Math.abs(t) * (t > 0 ? 50 : 105)]; });
  // Marbling: ink combed through water. Two files, so two colours can be laid.
  const q1 = noise(21, 3), q2 = noise(22, 6), q3 = noise(23, 14);
  const swirl = (u, v) => { const a = (q1(u, v) - 0.5) * 0.5, b = (q1(v + 0.3, u) - 0.5) * 0.5, x = u + a + (q2(u, v) - 0.5) * 0.16, y = v * 1.44 + b + (q2(v, u + 0.4) - 0.5) * 0.16; return q1(x, y) * 1.1 + q2(x * 0.7, y * 0.7) * 0.5 + q3(x, y) * 0.07; };
  const M = (every, thick, off) => tile(720, 1040, (u, v) => { const f = (((swirl(u, v) * every + off) % 1) + 1) % 1, d = Math.min(f, 1 - f); return [0, 255 * Math.min(1, Math.max(0, (thick - d) / 0.03))]; })[0];
  return { paper: Paint.webp(pc, 0.93), cloth: Paint.webp(cc, 0.75), 'covers/marbled': Paint.webp(M(9, 0.17, 0), 0.7), 'covers/marbled-2': Paint.webp(M(9, 0.05, 0.36), 0.7) };
});
for (const [k, v] of Object.entries(made)) keep(k, v);
await sheet(browser, 'art/preview.png', shown, { cell: 210, cols: 7, height: 290, bg: '#b9a27c' });
await browser.close();
console.log(shown.length, 'pieces', Math.round(bytes / 1024), 'KB');
