/** Foil stamping for the book covers, and the endpaper patterns. Fills become foil, ink lines let the cloth show. */
import { BLOOMS, SPECIES, rng, stem, svg } from './botanica';
const INK = '#4a3830', W = 360, H = 520, F = '#ffffff';
const rad = (d: number) => (d * Math.PI) / 180;
const at = (x: number, y: number, rot: number, s: number, inner: string) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inner}</g>`;
const line = (d: string, w = 2, c = F) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d: string) => `<path d="${d}" fill="${F}"/>`;
const star = (x: number, y: number, r: number) => shape(`M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z`);
const dot = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${F}"/>`;
const rect = (i: number, w: number, r = 0) => `<rect x="${i}" y="${i}" width="${W - i * 2}" height="${H - i * 2}" rx="${r}" fill="none" stroke="${F}" stroke-width="${w}"/>`;
const corners = (f: string, i: number) => [[i, i, 0], [W - i, i, 90], [W - i, H - i, 180], [i, H - i, 270]].map(([x, y, a]) => at(x, y, a, 1, f)).join('');
const grow = (id: string, x: number, y: number, a: number, l: number, c: number, seed: number) => SPECIES[id].grow(x, y, a, l, c, rng(seed), '#f4f0e8', '#e6e2d8');
const bloom = (id: string, x: number, y: number, s: number, rot = 0) => at(x, y, rot, s, BLOOMS[id]('#f4f0e8', rng(5)));

const inside = (inner: string) => `<clipPath id="f"><rect x="24" y="24" width="312" height="472"/></clipPath><g clip-path="url(#f)">${inner}</g>`;
const double = rect(15, 2.6) + rect(22, 1);
const notched = (i: number, n: number, w: number) => line(`M${i + n} ${i}H${W - i - n}Q${W - i - n} ${i + n} ${W - i} ${i + n}V${H - i - n}Q${W - i - n} ${H - i - n} ${W - i - n} ${H - i}H${i + n}Q${i + n} ${H - i - n} ${i} ${H - i - n}V${i + n}Q${i + n} ${i + n} ${i + n} ${i}Z`, w);
const leafy = corners(`${line('M6 46C6 22 22 6 46 6', 1.6)}${[18, 34, 52, 70].map((a) => at(6 + 40 * (1 - Math.cos(rad(90 - a))), 6 + 40 * (1 - Math.sin(rad(90 - a))), a - 10, 1, shape('M0 0C-5 4 -5 10 0 15C5 10 5 4 0 0Z'))).join('')}${dot(10, 10, 3)}`, 20);

const swallow = 'M0 0C20 -6 36 4 44 18C52 0 68 -12 86 -12C76 2 72 16 68 28C64 42 52 48 40 46L14 68L26 44L4 56C12 42 22 34 32 28C24 16 10 6 0 0Z';
const moth = () => {
  const w = 'M0 -20C-26 -62 -92 -88 -128 -70C-124 -34 -96 -2 -40 4C-72 12 -96 34 -88 66C-70 92 -30 78 0 26Z';
  const inner = line('M-6 -14C-40 -44 -82 -62 -112 -58M-8 -6C-44 -22 -76 -32 -104 -40M-6 22C-34 34 -58 50 -76 64', 2.4, INK) + `<circle cx="-74" cy="-44" r="11" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="-74" cy="-44" r="4" fill="${INK}"/><circle cx="-58" cy="46" r="8" fill="none" stroke="${INK}" stroke-width="2.6"/>` + line('M-120 -66C-112 -38 -88 -12 -52 -2M-84 62C-66 80 -36 70 -10 38', 2, INK);
  const half = shape(w) + inner;
  return half + `<g transform="scale(-1 1)">${half}</g>` + `<ellipse cx="0" cy="8" rx="11" ry="44" fill="${F}" stroke="${INK}" stroke-width="2.5"/>` + line('M-10 -6H10M-10 6H10M-9 18H9M-8 30H8M-6 41H6', 2, INK) + line('M-4 -36C-12 -58 -26 -70 -42 -74M4 -36C12 -58 26 -70 42 -74', 2.2) + dot(0, -40, 8);
};

export interface Cover { name: string; art: string; title: [top: number, height: number, inset: number] }
export const COVERS: Record<string, Cover> = {
  wildflowers: {
    name: 'Wildflowers', title: [11, 25, 14],
    art: double + inside([['cosmos', 120, 500, -98, 250, -8], ['lavender', 80, 505, -100, 250, 6], ['daisy', 196, 508, -88, 260, 8], ['lavender', 300, 505, -80, 250, -4], ['poppy', 250, 506, -86, 236, 6], ['wheat', 160, 505, -92, 300, 4], ['fern', 48, 502, -84, 160, -14], ['fern', 320, 502, -98, 160, 16]].map(([id, x, y, a, l, c], i) => grow(id as string, x as number, y as number, a as number, l as number, c as number, i + 3)).join('')),
  },
  fern: {
    name: 'Fern house', title: [36, 27, 25],
    art: notched(15, 18, 2.4) + notched(22, 18, 1) + grow('fern', 178, 490, -122, 410, 74, 2) + grow('fern', 182, 490, -58, 410, -74, 2) + grow('fern', 180, 488, -90, 120, 0, 4) + star(180, 74, 14) + dot(180, 100, 3) + dot(180, 48, 3),
  },
  laurel: {
    name: 'Laurel', title: [36, 27, 23],
    art: double + leafy + [-1, 1].map((sd) => { const s = stem(180, 404, -90 + sd * 88, 330, sd * -152, 3.4, F); return s.draw + [...Array(13)].map((_, i) => { const [x, y, a] = s.pts[3 + i * 3 > 40 ? 40 : 3 + i * 3]; return [-1, 1].map((k) => at(x, y, a + 90 + k * 40, 1 - i * 0.03, shape('M0 0C-11 -10 -11 -28 0 -42C11 -28 11 -10 0 0Z') + line('M0 -5V-34', 1.6, INK))).join('') + (i % 3 === 1 ? dot(x + sd * 9, y, 4) : ''); }).join(''); }).join('') + dot(180, 406, 6) + star(180, 82, 12) + star(180, 462, 12),
  },
  moon: {
    name: 'Moon and stars', title: [63, 22, 14],
    art: notched(15, 18, 2.4) + notched(22, 18, 1) + [...Array(36)].map((_, i) => at(180, 190, i * 10, 1, line(`M0 ${-104 - (i % 2) * 4}V${-118 - (i % 2 ? 4 : 18)}`, i % 2 ? 1.4 : 2.4))).join('') + shape('M180 104A86 86 0 1 0 256 230A70 70 0 1 1 180 104Z') + line('M166 122A72 72 0 0 0 126 230', 2, INK) + line('M156 138A60 60 0 0 0 130 208', 1.4, INK) + star(214, 168, 24) + star(246, 206, 11) + star(196, 222, 9) + [[58, 62], [302, 62], [52, 318], [308, 318], [96, 46], [264, 46]].map(([x, y], i) => star(x, y, i < 4 ? 13 : 7)).join('') + [[74, 100], [288, 98], [40, 200], [320, 200], [78, 300], [282, 300], [180, 336]].map(([x, y]) => dot(x, y, 2.6)).join(''),
  },
  swallows: {
    name: 'Swallows', title: [60, 24, 14],
    art: double + at(56, 92, -6, 1.35, shape(swallow) + line('M34 30C42 34 54 32 66 24', 2, INK)) + at(206, 60, 12, 0.92, shape(swallow) + line('M34 30C42 34 54 32 66 24', 2, INK)) + at(196, 196, -14, 1.05, shape(swallow) + line('M34 30C42 34 54 32 66 24', 2, INK)) + line('M40 270Q100 240 170 268T320 262', 1.4) + line('M60 284Q120 262 180 284T300 278', 1) + inside(grow('wheat', 40, 486, -38, 190, 40, 3) + grow('wheat', 320, 486, -142, 190, -40, 3) + grow('lavender', 30, 470, -62, 120, 30, 3) + grow('lavender', 330, 470, -118, 120, -30, 3)) + dot(70, 70, 2.4) + dot(172, 52, 2.4) + dot(318, 172, 2.4) + dot(70, 232, 2.4),
  },
  compass: {
    name: 'Far away', title: [64, 22, 14],
    art: double + leafy + `<g transform="translate(180 190)"><circle r="104" fill="none" stroke="${F}" stroke-width="3"/><circle r="96" fill="none" stroke="${F}" stroke-width="1.200"/><circle r="62" fill="none" stroke="${F}" stroke-width="1.200"/>${[...Array(72)].map((_, i) => at(0, 0, i * 5, 1, line(`M0 -96V${i % 6 ? -90 : -84}`, i % 6 ? 1 : 2))).join('')}${[45, 135, 225, 315].map((a) => at(0, 0, a, 1, shape('M0 -72L13 -13L0 0L-13 -13Z') + shape('M0 -72L0 0L-13 -13Z') + `<path d="M0 -66L10 -13L0 -3Z" fill="${INK}"/>`)).join('')}${[0, 90, 180, 270].map((a) => at(0, 0, a, 1, shape('M0 -118L19 -19L0 0L-19 -19Z') + `<path d="M0 -106L14 -19L0 -5Z" fill="${INK}"/>`)).join('')}<circle r="9" fill="${F}" stroke="${INK}" stroke-width="3"/></g>`,
  },
  moth: {
    name: 'Night moth', title: [61, 23, 14],
    art: notched(15, 18, 2.4) + notched(22, 18, 1) + at(180, 190, 0, 1.06, moth()) + star(180, 74, 13) + [[74, 84], [286, 84], [66, 302], [294, 302]].map(([x, y]) => star(x, y, 9)).join('') + grow('lavender', 40, 496, -62, 130, 50, 3) + grow('lavender', 320, 496, -118, 130, -50, 3),
  },
  waves: {
    name: 'The sea', title: [11, 20, 14],
    art: rect(15, 2.6) + rect(22, 1) + `<clipPath id="w"><rect x="22" y="262" width="316" height="236"/></clipPath><clipPath id="s"><rect x="0" y="0" width="360" height="262"/></clipPath><g clip-path="url(#s)"><circle cx="180" cy="262" r="52" fill="${F}"/>${[...Array(19)].map((_, i) => at(180, 262, -90 + i * 10, 1, line(`M0 -64V${i % 2 ? -82 : -100}`, i % 2 ? 1.6 : 2.8))).join('')}</g><g clip-path="url(#w)">${[...Array(9)].map((_, row) => [...Array(8)].map((_, i) => { const x = i * 53 + (row % 2 ? 26 : 0) - 6, y = 300 + row * 27; return `<circle cx="${x}" cy="${y}" r="38" fill="${INK}"/>` + [36, 27, 18, 9].map((r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${F}" stroke-width="2.600"/>`).join(''); }).join('')).join('')}</g>`,
  },
  poppies: {
    name: 'Poppy field', title: [10, 19, 14],
    art: double + inside([['poppy', 110, 508, -96, 255, 4], ['poppy', 238, 508, -88, 206, 6], ['poppy', 178, 508, -90, 150, -8], ['wheat', 60, 508, -96, 290, 8], ['wheat', 316, 508, -86, 300, -8], ['wheat', 206, 508, -86, 320, 4]].map(([id, x, y, a, l, c], i) => grow(id as string, x as number, y as number, a as number, l as number, c as number, i + 6)).join('')),
  },
  sunburst: {
    name: 'Good morning', title: [62, 23, 14],
    art: double + [...Array(32)].map((_, i) => at(180, 190, i * 11.25, 1, i % 2 ? line('M0 -76V-104', 2) + dot(0, -113, 2.4) : shape('M-7 -72Q-3 -102 0 -138Q3 -102 7 -72Z'))).join('') + `<circle cx="180" cy="190" r="62" fill="${F}"/><circle cx="180" cy="190" r="55" fill="none" stroke="${INK}" stroke-width="2"/>` + `<g opacity="1">${at(180, 190, 0, 0.94, BLOOMS.daisy(INK, rng(2)).replace(/#[0-9a-f]{6}/g, (m) => (m === INK ? F : INK)))}</g>` + leafy,
  },
  rose: {
    name: 'Rose garden', title: [36, 26, 25],
    art: notched(15, 18, 2.4) + grow('rose', 60, 300, -86, 130, 24, 3) + grow('rose', 300, 220, 94, 130, 24, 3) + inside(grow('fern', 70, 476, -8, 250, -20, 3) + grow('fern', 290, 48, 172, 250, -20, 3)) + bloom('rose', 78, 446, 1.15, 8) + bloom('rose', 158, 470, 0.72, 40) + bloom('rose', 60, 366, 0.7, 70) + bloom('rose', 282, 76, 1.15, 30) + bloom('rose', 202, 52, 0.72, 10) + bloom('rose', 300, 156, 0.7, 50),
  },
  marbled: { name: 'Marbled paper', title: [26, 21, 20], art: '' },
  plain: { name: 'Plain cloth', title: [24, 24, 20], art: rect(15, 1.6) + rect(20, 1) },
};
export const coverSvg = (id: string) => svg(W, H, COVERS[id].art);

/* ---- endpapers: small motifs that repeat across the desk ---- */
const sprig = (id: string, seed: number, len: number) => (x: number, y: number, rot: number, s: number) => at(x, y, rot, s, grow(id, 0, len / 2, -90, len, 10, seed));
const single = (id: string) => (x: number, y: number, rot: number, s: number) => at(x, y, rot, s * 0.8, BLOOMS[id]('#f4f0e8', rng(4)));
const spark = (x: number, y: number, _r: number, s: number) => star(x, y, 16 * s);
type Motif = (x: number, y: number, rot: number, s: number) => string;
export const ENDPAPERS: Record<string, Motif[]> = {
  botanical: [sprig('fern', 3, 210), sprig('eucalyptus', 5, 190), single('anemone')],
  neutral: [sprig('wheat', 3, 230), sprig('eucalyptus', 5, 170), single('mum')],
  cream: [sprig('daisy', 3, 170), sprig('wheat', 5, 200), single('cosmos')],
  lavender: [sprig('lavender', 3, 220), sprig('lavender', 8, 170), single('aster')],
  rose: [sprig('rose', 3, 180), sprig('eucalyptus', 5, 160), single('rose')],
  sage: [sprig('clover', 3, 120), sprig('lily', 5, 190), single('daisy')],
  ocean: [sprig('seaholly', 3, 180), sprig('coral', 5, 170), single('seaholly')],
  pastel: [sprig('sweetpea', 3, 180), sprig('clover', 5, 110), single('cosmos')],
  mono: [sprig('fern', 6, 200), sprig('anemone', 5, 170), single('anemone')],
  marigold: [sprig('marigold', 3, 170), sprig('poppy', 5, 180), single('marigold')],
  elegant: [sprig('moonflower', 3, 170), spark, single('moonflower')],
};
/** A 640 tile that joins with itself on every side. */
export function endpaper(id: string) {
  const S = 640, r = rng(id.length * 17), [a, b, c] = ENDPAPERS[id];
  const spots: [Motif, number, number][] = [[a, 130, 130], [b, 450, 110], [c, 290, 270], [a, 520, 330], [b, 110, 420], [c, 610, 560], [a, 320, 520]];
  let s = '';
  for (const [m, x, y] of spots) { const rot = r() * 70 - 35 + (r() > 0.5 ? 180 : 0), k = 0.85 + r() * 0.2; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) s += m(x + dx, y + dy, rot, k); }
  for (let i = 0; i < 16; i++) { const x = r() * S, y = r() * S; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) s = dot(x + dx, y + dy, 2.6) + s; }
  return svg(S, S, s);
}
