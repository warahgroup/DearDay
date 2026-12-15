/** Every flower in DearDay is grown here: original drawings, built petal by petal, then painted by painter.js. */
type Rnd = () => number;
export const rng = (seed: number): Rnd => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const n = (v: number) => v.toFixed(1);
const INK = '#4a3830';
const rad = (d: number) => (d * Math.PI) / 180;
const hx = (h: string) => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
export const mix = (a: string, b: string, t: number) => { const x = hx(a), y = hx(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const dk = (c: string, t = 0.28) => mix(c, '#2c2a3a', t), lt = (c: string, t = 0.35) => mix(c, '#fffaf0', t);
const path = (d: string, fill: string, sw = 1.1, stroke = INK) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw * 1.75}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>`;
const line = (d: string, c = INK, w = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const at = (x: number, y: number, rot: number, s: number, inner: string) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) scale(${s.toFixed(3)})">${inner}</g>`;
const dot = (x: number, y: number, r: number, f: string, sw = 0.8) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" stroke="${INK}" stroke-width="${sw}"/>`;

/* ---- parts. Each points up from 0,0 ---- */
/** belly: where the widest point sits. tip: 0 round, 1 pointed. */
const petal = (len: number, w: number, fill: string, { belly = 0.62, tip = 0.2, base = 0.16, notch = 0, sw = 1.1 } = {}) => {
  const b = -len * belly, t = -len;
  const top = notch
    ? `${n(-w * 0.3)} ${n(t)} ${n(-w * 0.16)} ${n(t - len * 0.02)}Q0 ${n(t + len * notch)} ${n(w * 0.16)} ${n(t - len * 0.02)}C${n(w * 0.3)} ${n(t)}`
    : `${n(-w * 0.5 * (1 - tip))} ${n(t)} 0 ${n(t)}C${n(w * 0.5 * (1 - tip))} ${n(t)}`;
  return path(`M0 0C${n(-w * base)} ${n(b * 0.3)} ${n(-w * 0.5)} ${n(b * 0.62)} ${n(-w * 0.5)} ${n(b)}C${n(-w * 0.5)} ${n(b - len * 0.24)} ${top} ${n(w * 0.5)} ${n(b - len * 0.24)} ${n(w * 0.5)} ${n(b)}C${n(w * 0.5)} ${n(b * 0.62)} ${n(w * base)} ${n(b * 0.3)} 0 0Z`, fill, sw);
};
const leaf = (len: number, w: number, fill: string, veins = true, bend = 0) => {
  const k = bend * len;
  let s = path(`M0 0C${n(-w * 0.55 + k * 0.2)} ${n(-len * 0.22)} ${n(-w * 0.55 + k)} ${n(-len * 0.66)} ${n(k)} ${n(-len)}C${n(w * 0.55 + k)} ${n(-len * 0.66)} ${n(w * 0.55 + k * 0.2)} ${n(-len * 0.22)} 0 0Z`, fill);
  s += `<path d="M0 0Q${n(k * 0.3)} ${n(-len * 0.5)} ${n(k)} ${n(-len)}C${n(w * 0.55 + k)} ${n(-len * 0.66)} ${n(w * 0.55 + k * 0.2)} ${n(-len * 0.22)} 0 0Z" fill="${dk(fill, 0.2)}"/>`;
  s += line(`M0 0Q${n(k * 0.3)} ${n(-len * 0.5)} ${n(k * 0.96)} ${n(-len * 0.94)}`, dk(fill, 0.6), 1);
  if (veins) for (let i = 1; i < 5; i++) {
    const y = -len * (0.14 + i * 0.15), q = k * (0.14 + i * 0.15) ** 2;
    s += line(`M${n(q)} ${n(y)}L${n(q - w * 0.26)} ${n(y - len * 0.1)}M${n(q)} ${n(y)}L${n(q + w * 0.26)} ${n(y - len * 0.1)}`, dk(fill, 0.5), 0.6);
  }
  return s;
};
const ring = (count: number, f: (i: number) => string, start = 0) => Array.from({ length: count }, (_, i) => `<g transform="rotate(${n(start + (360 / count) * i)})">${f(i)}</g>`).join('');
const seeds = (count: number, spread: number, size: number, a: string, b: string) => Array.from({ length: count }, (_, i) => dot(Math.cos(i * 2.4) * Math.sqrt(i) * spread, Math.sin(i * 2.4) * Math.sqrt(i) * spread, size, i % 2 ? a : b, 0.3)).join('');

/* ---- a stem that bends, and knows where it is ---- */
export interface Stem { pts: [number, number, number][]; draw: string }
export function stem(x: number, y: number, ang: number, len: number, curve: number, w: number, c: string): Stem {
  const pts: [number, number, number][] = [];
  const N = 40;
  let a = ang, px = x, py = y;
  for (let i = 0; i <= N; i++) { pts.push([px, py, a]); a += curve / N; px += Math.cos(rad(a)) * (len / N); py += Math.sin(rad(a)) * (len / N); }
  const side = (s: number) => pts.map(([qx, qy, qa], i) => { const t = (w / 2) * (1 - (i / N) * 0.6); return `${n(qx + Math.cos(rad(qa + 90)) * t * s)} ${n(qy + Math.sin(rad(qa + 90)) * t * s)}`; });
  return { pts, draw: path(`M${side(1).join('L')}L${side(-1).reverse().join('L')}Z`, c, 0.9) };
}
const on = (s: Stem, t: number) => s.pts[Math.min(40, Math.max(0, Math.round(t * 40)))];

/* ---- blooms, radius about 50 ---- */
type Bloom = (c: string, r: Rnd) => string;
const stamens = (count: number, len: number, c: string, tip: string, r: Rnd) => ring(count, () => { const l = len * (0.75 + r() * 0.4); return line(`M0 0L0 ${n(-l)}`, c, 1) + dot(0, -l, 1.9, tip, 0.5); });
const DARK = '#3a3046';
export const BLOOMS: Record<string, Bloom> = {
  rose: (c) =>
    ring(6, (i) => petal(50, 52, i % 2 ? c : dk(c, 0.08), { belly: 0.66, base: 0.3 }), 10)
    + ring(5, (i) => petal(38, 42, i % 2 ? lt(c, 0.14) : c, { belly: 0.64, base: 0.3 }), 36)
    + ring(5, (i) => petal(27, 32, i % 2 ? dk(c, 0.1) : lt(c, 0.06), { belly: 0.62, base: 0.3 }), 4)
    + ring(4, () => petal(17, 23, dk(c, 0.16), { base: 0.3 }), 24) + dot(0, 0, 8, dk(c, 0.26))
    + line('M-5 1C-4 -6 5 -6 5 0C5 5 -2 5 -1.5 1C-1 -1.5 2 -1 1.5 0.5', dk(c, 0.7), 1.2),
  anemone: (c, r) =>
    ring(7, (i) => petal(50, 41, i % 2 ? c : dk(c, 0.07), { belly: 0.6, base: 0.3 }))
    + ring(7, (i) => petal(39, 34, i % 2 ? lt(c, 0.2) : lt(c, 0.1), { belly: 0.6, base: 0.3 }) + line('M0 -12L0 -27M-3 -12L-6 -25M3 -12L6 -25', dk(c, 0.45), 0.6), 24)
    + stamens(22, 16, DARK, DARK, r) + dot(0, 0, 8, DARK),
  cosmos: (c) =>
    ring(8, (i) => petal(50, 30, i % 2 ? c : lt(c, 0.14), { belly: 0.72, notch: 0.06, base: 0.22 }) + line('M0 -14L0 -42M-4 -18L-7 -40M4 -18L7 -40', dk(c, 0.36), 0.6))
    + dot(0, 0, 10, '#d8942c') + seeds(16, 2.1, 1.5, '#f0c04a', '#a86a22'),
  marigold: (c) =>
    [[50, 24, 15], [42, 22, 13], [33, 20, 12], [24, 17, 10], [15, 13, 8]].map(([l, w, k], i) => ring(k, (j) => petal(l, w, (i + j) % 2 ? lt(c, 0.04 + i * 0.03) : dk(c, 0.1 - i * 0.015), { belly: 0.78, notch: 0.09, base: 0.3, sw: 0.9 }), i * 13)).join('') + dot(0, 0, 5, dk(c, 0.2)),
  poppy: (c, r) =>
    [[-18, 1], [162, 1], [72, 0.96], [252, 0.96]].map(([a, k], i) => `<g transform="rotate(${a}) scale(${k})">${petal(50, 74, i < 2 ? dk(c, 0.08) : c, { belly: 0.66, base: 0.34 })}${line('M0 -12L0 -40M-9 -14L-17 -40M9 -14L17 -40', dk(c, 0.4), 0.6)}</g>`).join('')
    + ring(4, () => path('M-6 0C-8 -10 -5 -17 0 -19C5 -17 8 -10 6 0Z', DARK, 0), 27)
    + stamens(20, 17, '#2f2838', '#57495f', r) + dot(0, 0, 7.5, '#8fa36a') + line('M-5 0L5 0M0 -5L0 5M-3.5 -3.5L3.5 3.5M-3.5 3.5L3.5 -3.5', INK, 0.8),
  daisy: (c) => ring(17, (i) => petal(50, 12, i % 2 ? c : dk(c, 0.06), { belly: 0.68, base: 0.3, sw: 0.9 })) + dot(0, 0, 13, '#e3a52f') + seeds(22, 2.4, 1.2, '#b97a1d', '#f3c658'),
  aster: (c) =>
    ring(24, (i) => petal(50, 8.5, i % 2 ? c : dk(c, 0.1), { belly: 0.66, tip: 0.5, base: 0.4, sw: 0.8 }))
    + ring(19, (i) => petal(37, 7.5, i % 2 ? lt(c, 0.18) : c, { belly: 0.66, tip: 0.5, base: 0.4, sw: 0.8 }), 8)
    + dot(0, 0, 11, '#dba233') + seeds(16, 2.3, 1.1, '#a86a22', '#f0c658'),
  mum: (c) => [[50, 11, 22], [43, 10, 20], [35, 9.5, 17], [27, 9, 14], [19, 8, 11], [11, 7, 7]].map(([l, w, k], i) => ring(k, (j) => petal(l, w, (i + j) % 2 ? lt(c, i * 0.05) : dk(c, 0.14 - i * 0.02), { belly: 0.76, tip: 0.2, base: 0.36, sw: 0.8 }), i * 9)).join(''),
  violet: (c) =>
    [[-38, 40, 34], [38, 40, 34]].map(([a, l, w]) => `<g transform="rotate(${a})">${petal(l, w, dk(c, 0.14), { base: 0.3 })}</g>`).join('')
    + [[-104, 37, 30], [104, 37, 30]].map(([a, l, w]) => `<g transform="rotate(${a})">${petal(l, w, c, { base: 0.3 })}${line('M0 -8L0 -22M-3 -8L-5 -20M3 -8L5 -20', dk(c, 0.6), 0.7)}</g>`).join('')
    + `<g transform="rotate(180)">${petal(44, 40, lt(c, 0.1), { base: 0.3, notch: 0.06 })}${line('M0 -8L0 -30M-4 -8L-9 -27M4 -8L9 -27', dk(c, 0.65), 0.8)}</g>` + dot(0, 1, 5, '#e8b23b'),
  daffodil: (c) =>
    ring(6, (i) => petal(50, 31, i % 2 ? lt(c, 0.5) : lt(c, 0.38), { belly: 0.55, tip: 0.7, base: 0.34 }) + line('M0 -14L0 -42', dk(c, 0.3), 0.6))
    + ring(11, (i) => petal(24, 15, i % 2 ? c : mix(c, '#d9701f', 0.3), { belly: 0.8, base: 0.4, notch: 0.1 })) + dot(0, 0, 13, mix(c, '#b9540f', 0.5))
    + ring(6, () => line('M0 0L0 -7', '#f6dd8e', 1.6) + dot(0, -8, 1.6, '#f6dd8e', 0.4)),
  hydrangea: (c, r) => {
    const f = (k: string) => ring(4, (i) => petal(13, 13, i % 2 ? k : lt(k, 0.15), { belly: 0.6, tip: 0.3, base: 0.3, sw: 0.8 }), 45) + dot(0, 0, 2, '#f1e7c0', 0.5);
    let s = '';
    for (let i = 0; i < 44; i++) { const a = i * 2.4, q = 7.2 * Math.sqrt(43 - i); s += at(Math.cos(a) * q, Math.sin(a) * q * 0.86, r() * 90, 0.86 + r() * 0.3, f(mix(c, r() > 0.5 ? '#9c86c9' : '#8fc0cf', r() * 0.5))); }
    return s;
  },
  moonflower: (c) =>
    ring(5, () => petal(50, 50, lt(c, 0.28), { belly: 0.74, tip: 0.1, base: 0.3 })) + ring(5, () => path('M0 0L-5 -24L0 -46L5 -24Z', lt(c, 0.62), 0.8))
    + dot(0, 0, 8, mix(c, '#b58a3a', 0.5)) + ring(5, () => line('M0 0L0 -12', '#f7ecc6', 1.4) + dot(0, -13, 1.8, '#e0b455', 0.5), 36),
  seaholly: (c) =>
    ring(11, (i) => path('M0 0L-5 -16L-11 -24L-4.5 -27L-6 -38L0 -50L6 -38L4.5 -27L11 -24L5 -16Z', i % 2 ? c : lt(c, 0.2), 0.9))
    + path('M-14 4C-16 -16 -7 -28 0 -28C7 -28 16 -16 14 4C8 11 -8 11 -14 4Z', dk(c, 0.2))
    + [-18, -10, -2, 5].map((y, i) => line(`M${-9 - i} ${y}L${9 + i} ${y + 5}M${9 + i} ${y}L${-9 - i} ${y + 5}`, lt(c, 0.5), 1)).join(''),
  sweetpea: (c) =>
    path('M0 6C-34 8 -48 -12 -38 -32C-26 -50 -6 -42 0 -30C6 -42 26 -50 38 -32C48 -12 34 8 0 6Z', c) + line('M0 -30L0 0M-12 -2L-26 -28M12 -2L26 -28M-6 -2L-12 -30M6 -2L12 -30', dk(c, 0.36), 0.6)
    + path('M0 10C-20 8 -24 -8 -14 -18C-6 -22 -2 -16 0 -11C2 -16 6 -22 14 -18C24 -8 20 8 0 10Z', lt(c, 0.5)) + path('M0 11C-7 6 -6 -6 0 -9C6 -6 7 6 0 11Z', lt(c, 0.72)),
};
const bud = (c: string, g: string) => petal(26, 17, c, { belly: 0.5, tip: 0.6, base: 0.5 }) + petal(20, 9, dk(c, 0.12), { belly: 0.5, tip: 0.6, base: 0.5 }) + path('M0 3C-9 1 -10 -8 -7 -15L-3 -7L0 -14L3 -7L7 -15C10 -8 9 1 0 3Z', g);

/* ---- whole stems ---- */
type Grow = (x: number, y: number, ang: number, len: number, curve: number, r: Rnd, c: string, g: string) => string;
export interface Species { color: string; leaf: string; grow: Grow }
const leafy = (s: Stem, g: string, r: Rnd, from: number, to: number, count: number, len: number, w: number, spread = 48) =>
  Array.from({ length: count }, (_, i) => {
    const t = from + ((to - from) * i) / Math.max(1, count - 1), [x, y, a] = on(s, t), sd = i % 2 ? 1 : -1;
    return at(x, y, a + 90 + sd * (spread + r() * 12), (1 - t * 0.35) * (0.85 + r() * 0.3), leaf(len, w, r() > 0.5 ? g : dk(g, 0.12), true, sd * 0.1));
  }).join('');
const topped = (bloom: string, size = 1, leafLen = 60, leafW = 24, leaves = 5): Grow => (x, y, ang, len, curve, r, c, g) => {
  const s = stem(x, y, ang, len, curve, 6, g), [tx, ty, ta] = on(s, 1);
  return leafy(s, g, r, 0.16, 0.72, leaves, leafLen, leafW) + s.draw + at(tx, ty, ta + 90 + (r() - 0.5) * 30, size, BLOOMS[bloom](c, r));
};
const spike = (floret: (c: string, r: Rnd, t: number) => string, rows: number, from = 0.36, gap = 9): Grow => (x, y, ang, len, curve, r, c, g) => {
  const s = stem(x, y, ang, len, curve, 5, g);
  let out = leafy(s, g, r, 0.06, from - 0.06, 4, 58, 11, 26) + s.draw;
  for (let i = 0; i < rows; i++) {
    const t = from + ((1 - from) * i) / (rows - 1), [px, py, a] = on(s, t), k = 1 - ((t - from) / (1 - from)) * 0.62;
    for (const sd of [-1, 1, 0]) out += at(px + Math.cos(rad(a + 90)) * sd * gap * k, py + Math.sin(rad(a + 90)) * sd * gap * k, a + 90 + sd * 42 + (r() - 0.5) * 14, k, floret(c, r, t));
  }
  return out;
};
/** Several stems from one root: turn, length and flower size for each. */
const cluster = (bloom: string, parts: number[][], leaves: [number, number, number, number]): Grow => (x, y, ang, len, curve, r, c, g) => parts.map(([d, k, z]) => {
  const s = stem(x, y, ang + d, len * k, curve + d * 0.45, 4.5, g);
  return leafy(s, g, r, 0.12, leaves[0], leaves[1], leaves[2], leaves[3], 42) + s.draw + at(on(s, 1)[0], on(s, 1)[1], r() * 30, z, BLOOMS[bloom](z < 0.9 ? lt(c, 0.1) : c, r));
}).join('');

export const SPECIES: Record<string, Species> = {
  rose: {
    color: '#d98a8e', leaf: '#5e7d57', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 7, g), [bx, by, ba] = on(s, 0.5), b = stem(bx, by, ba + 42, len * 0.34, -24, 4, g), e = on(b, 1);
      return leafy(s, g, r, 0.14, 0.74, 6, 58, 34) + b.draw + s.draw + at(e[0], e[1], e[2] + 90, 1.15, bud(c, g)) + at(on(s, 1)[0], on(s, 1)[1], r() * 40, 1.1, BLOOMS.rose(c, r));
    },
  },
  anemone: {
    color: '#b24a48', leaf: '#66855a', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 6, g), [mx, my, ma] = on(s, 0.62);
      return s.draw + [-70, -30, 24, 64].map((d) => at(mx, my, ma + 90 + d, 1, leaf(62, 15, g, false) + at(0, -18, -34, 0.55, leaf(50, 13, g, false)) + at(0, -18, 34, 0.55, leaf(50, 13, g, false)))).join('') + at(on(s, 1)[0], on(s, 1)[1], on(s, 1)[2] + 90, 1.15, BLOOMS.anemone(c, r));
    },
  },
  cosmos: {
    color: '#e0a3b4', leaf: '#7b9462', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 4, g), m = on(s, 0.46), b = stem(m[0], m[1], m[2] - 34, len * 0.4, 20, 3, g);
      const thread = (t: number, sd: number) => at(on(s, t)[0], on(s, t)[1], on(s, t)[2] + 90 + sd * 50, 1, [0, 1, 2, 3].map((i) => line(`M0 0Q${n(sd * 4)} -26 0 -54M0 ${-12 - i * 11}L-13 ${-26 - i * 11}M0 ${-12 - i * 11}L13 ${-26 - i * 11}`, g, 2.2)).join(''));
      return thread(0.18, 1) + thread(0.3, -1) + thread(0.55, 1) + b.draw + s.draw + at(on(b, 1)[0], on(b, 1)[1], 20, 0.72, BLOOMS.cosmos(lt(c, 0.3), r)) + at(on(s, 1)[0], on(s, 1)[1], r() * 40, 1.1, BLOOMS.cosmos(c, r));
    },
  },
  lavender: { color: '#8d7cc0', leaf: '#8ea07c', grow: spike((c, r) => petal(22, 12, r() > 0.5 ? c : dk(c, 0.16), { belly: 0.55, base: 0.4, sw: 0.9 }) + at(0, -18, 0, 0.5, ring(4, () => petal(13, 11, lt(c, 0.3), { sw: 1 }), 45)), 11, 0.42, 6) },
  fern: {
    color: '#6d8c58', leaf: '#6d8c58', grow: (x, y, ang, len, curve, r, _c, g) => {
      const s = stem(x, y, ang, len, curve, 4.5, dk(g, 0.2));
      let o = '';
      for (let i = 0; i < 24; i++) {
        const t = 0.1 + (i / 24) * 0.9, [px, py, a] = on(s, t), k = Math.sin(Math.min(1, (1 - t) * 1.25 + 0.06) * Math.PI * 0.5) * (t < 0.22 ? 0.55 + t * 2 : 1), L = len * 0.23 * k;
        // A leaflet with rounded teeth down both sides.
        const left = Array.from({ length: 5 }, (_, j) => `Q${n(-L * 0.17 * (1 - j / 6))} ${n(-L * (j * 0.2 + 0.08))} ${n(-L * 0.035)} ${n(-L * (j + 1) * 0.2)}`).join('');
        const right = Array.from({ length: 5 }, (_, j) => `Q${n(L * 0.17 * (0.2 + j / 6))} ${n(-L * (0.92 - j * 0.2))} ${n(j === 4 ? 0 : L * 0.035)} ${n(-L * (0.8 - j * 0.2))}`).join('');
        for (const sd of [-1, 1]) o += at(px, py, a + 90 + sd * (62 - t * 14), 1, path(`M0 0${left}${right}Z`, r() > 0.5 ? g : lt(g, 0.12), 0.8));
      }
      return o + s.draw;
    },
  },
  eucalyptus: {
    color: '#93aa9b', leaf: '#93aa9b', grow: (x, y, ang, len, curve, r, _c, g) => {
      const s = stem(x, y, ang, len, curve, 4.5, '#9a7b62');
      let o = '';
      for (let i = 0; i < 11; i++) {
        const t = 0.08 + i * 0.085, [px, py, a] = on(s, t), R = 25 * (1 - t * 0.52);
        for (const sd of [-1, 1]) {
          const f = mix(g, r() > 0.5 ? dk(g, 0.2) : lt(g, 0.4), r() * 0.8);
          o += at(px, py, a + 90 + sd * (58 + r() * 16), 1, path(`M0 0C${n(-R * 0.4)} ${n(-R * 0.3)} ${n(-R)} ${n(-R * 0.6)} ${n(-R * 0.9)} ${n(-R * 1.3)}C${n(-R * 0.7)} ${n(-R * 2.1)} ${n(R * 0.7)} ${n(-R * 2.1)} ${n(R * 0.9)} ${n(-R * 1.3)}C${n(R)} ${n(-R * 0.6)} ${n(R * 0.4)} ${n(-R * 0.3)} 0 0Z`, f) + line(`M0 0L0 ${n(-R * 1.6)}M0 ${n(-R * 0.6)}L${n(-R * 0.5)} ${n(-R * 1.1)}M0 ${n(-R * 0.6)}L${n(R * 0.5)} ${n(-R * 1.1)}`, lt(f, 0.5), 1));
        }
      }
      return o + s.draw + at(on(s, 1)[0], on(s, 1)[1], on(s, 1)[2] + 90, 0.5, leaf(50, 30, g));
    },
  },
  marigold: {
    color: '#e08a2c', leaf: '#5f7f4c', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 7, g), small = leaf(44, 15, g, false);
      const pinn = (t: number, sd: number) => at(on(s, t)[0], on(s, t)[1], on(s, t)[2] + 90 + sd * 52, 1, line('M0 0L0 -58', g, 2.4) + [12, 24, 36, 48].map((d) => at(0, -d, -52, 0.5, small) + at(0, -d, 52, 0.5, small)).join('') + at(0, -56, 0, 0.5, small));
      return pinn(0.2, 1) + pinn(0.34, -1) + pinn(0.52, 1) + s.draw + at(on(s, 1)[0], on(s, 1)[1], on(s, 1)[2] + 90, 1.05, path('M-14 8C-18 24 -6 40 0 44C6 40 18 24 14 8Z', g) + BLOOMS.marigold(c, r));
    },
  },
  poppy: {
    color: '#cf5140', leaf: '#7a9168', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 4.5, g), m = on(s, 0.3), b = stem(m[0], m[1], m[2] + 24, len * 0.5, 150, 3.2, g), e = on(b, 1);
      const l = (t: number, sd: number) => at(on(s, t)[0], on(s, t)[1], on(s, t)[2] + 90 + sd * 46, 1, path('M0 0L-9 -16L-22 -18L-11 -27L-21 -42L-7 -40L-4 -62L0 -74L5 -60L8 -40L22 -42L11 -27L22 -18L9 -16Z', g) + line('M0 0L0 -64M0 -20L-14 -20M0 -20L14 -20M0 -38L-12 -40M0 -38L12 -40', dk(g, 0.4), 0.7));
      return l(0.14, -1) + l(0.26, 1) + l(0.42, -1) + b.draw + s.draw + at(e[0], e[1], e[2] + 90, 1, path('M0 4C-11 0 -13 -18 0 -30C13 -18 11 0 0 4Z', g) + line('M0 2L0 -28', dk(c, 0.1), 2)) + at(on(s, 1)[0], on(s, 1)[1], r() * 30, 1.25, BLOOMS.poppy(c, r));
    },
  },
  snowdrop: {
    color: '#f5f4ea', leaf: '#6b8a63', grow: (x, y, ang, len, curve, r, c, g) => [[0, 1, 1], [-26, 0.84, -1], [22, 0.7, 1]].map(([dx, k, sd]) => {
      const s = stem(x + dx, y, ang + dx * 0.5, len * k, curve * 0.4 + sd * 18, 4, g), [tx, ty, ta] = on(s, 1), h = stem(tx, ty, ta, 34, sd * 130, 2.6, g), [ex, ey] = on(h, 1), side = petal(48, 24, dk(c, 0.05), { belly: 0.66, base: 0.3 });
      const flower = path('M-6 4C-8 -6 8 -6 6 4Z', g) + at(-5, -2, -24, 1, side) + at(5, -2, 24, 1, side) + petal(40, 22, lt('#b9cf98', 0.4), { base: 0.3 }) + path('M-6 -34Q0 -26 6 -34L4 -39Q0 -33 -4 -39Z', '#6f9a4e', 0.6) + petal(48, 23, c, { belly: 0.66, base: 0.3 }) + line('M0 -8L0 -38M-5 -12L-6 -34M5 -12L6 -34', '#b7b9a4', 0.7);
      return at(x + dx + sd * 10, y, sd * 14 + dx * 0.2, 1, leaf(len * 0.62 * k, 17, g, false, sd * 0.08)) + s.draw + h.draw + at(ex, ey, 180 + (r() - 0.5) * 14, 1, flower);
    }).join(''),
  },
  violet: {
    color: '#7a5aa6', leaf: '#55794f', grow: (x, y, ang, len, curve, r, c, g) => {
      const heart = () => path('M0 0C-30 -4 -46 -30 -28 -52C-16 -66 -6 -70 0 -78C6 -70 16 -66 28 -52C46 -30 30 -4 0 0Z', r() > 0.5 ? g : dk(g, 0.1)) + line('M0 0L0 -68M0 -14L-24 -34M0 -14L24 -34M0 -32L-18 -52M0 -32L18 -52', dk(g, 0.45), 0.8);
      return [-58, 52, -24, 26].map((d, i) => { const s = stem(x, y, ang + d, len * (i < 2 ? 0.3 : 0.42), d * 0.3, 4, g), e = on(s, 1); return s.draw + at(e[0], e[1], e[2] + 90, 0.95, heart()); }).join('')
        + [[-20, 0.78], [4, 1], [24, 0.7]].map(([d, k]) => { const s = stem(x, y, ang + d, len * k, curve, 4, g), [tx, ty] = on(s, 1); return s.draw + at(tx, ty, d * 0.6, 0.86, BLOOMS.violet(c, r)); }).join('');
    },
  },
  daffodil: {
    color: '#eeb52f', leaf: '#6e9160', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 7, g);
      return [-13, 15, -5].map((d, i) => at(x + d * 1.4, y, ang + 90 + d * 0.9, 1, leaf(len * [0.78, 0.86, 0.62][i], 19, i % 2 ? g : dk(g, 0.1), false, d * 0.006))).join('') + s.draw + at(on(s, 1)[0], on(s, 1)[1], r() * 30 - 15, 1.28, BLOOMS.daffodil(c, r));
    },
  },
  daisy: { color: '#f8f5ea', leaf: '#69895a', grow: cluster('daisy', [[-17, 0.72, 0.72], [16, 0.6, 0.62], [0, 1, 1]], [0.5, 3, 40, 15]) },
  lily: {
    color: '#f7f4e6', leaf: '#5c8158', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang - 10, len, 46, 4, g);
      let o = s.draw;
      for (let i = 0; i < 9; i++) {
        const [px, py] = on(s, 0.42 + i * 0.07), k = 1 - i * 0.05, sx = px + (i % 2 ? 16 : 5) * k, sy = py + 15 * k;
        o += line(`M${n(px)} ${n(py)}Q${n(sx)} ${n(py)} ${n(sx)} ${n(sy)}`, g, 2) + at(sx, sy, (r() - 0.5) * 16, k, path('M0 0C-15 1 -17 16 -16 25C-13 22 -11 27 -8 29C-5 25 -2 29 0 31C2 29 5 25 8 29C11 27 13 22 16 25C17 16 15 1 0 0Z', c) + line('M-7 6Q-10 14 -9 22M6 5Q9 13 9 21', '#b9b99c', 0.8));
      }
      const veins = [-18, -9, 9, 18].map((v) => line(`M0 -6Q${v * 1.3} ${n(-len * 0.45)} ${n(-len * 0.09)} ${n(-len * 0.86)}`, dk(g, 0.35), 0.7)).join('');
      return at(x - 12, y, ang + 68, 1, leaf(len * 0.92, 74, g, false, -0.1) + veins) + o + at(x + 14, y, ang + 112, 1, leaf(len * 0.6, 56, dk(g, 0.1), false, 0.1));
    },
  },
  delphinium: { color: '#5f7fbe', leaf: '#6b8c63', grow: spike((c, r, t) => (t > 0.9 ? petal(16, 12, dk(c, 0.1)) : at(0, -13, r() * 60, 1, ring(5, (i) => petal(17, 15, i % 2 ? c : mix(c, '#8a73c4', 0.35), { base: 0.3, sw: 0.9 })) + dot(0, 0, 3.4, '#f6f0dc', 0.6))), 13, 0.28, 9) },
  aster: { color: '#8a7cc2', leaf: '#6a8a5c', grow: cluster('aster', [[-20, 0.74, 0.68], [19, 0.66, 0.6], [0, 1, 1]], [0.72, 5, 42, 10]) },
  mum: { color: '#b9603a', leaf: '#5d7a4d', grow: topped('mum', 1.15, 62, 38, 5) },
  holly: {
    color: '#b63a34', leaf: '#3f6b4c', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 6, '#8a6a50');
      const right = 'C7 -62 11 -54 21 -53C13 -42 15 -34 24 -30C13 -22 14 -16 20 -12C14 -6 6 -6 0 0Z';
      const prickly = (k: string) => path(`M0 0C-6 -6 -14 -6 -20 -12C-14 -16 -13 -22 -24 -30C-15 -34 -13 -42 -21 -53C-11 -54 -7 -62 0 -76${right}`, k) + path(`M0 0L0 -76${right}`, dk(k, 0.2), 0) + line('M0 0L0 -68M0 -14L-14 -13M0 -14L14 -13M0 -32L-16 -31M0 -32L16 -31M0 -50L-13 -52M0 -50L13 -52', lt(k, 0.5), 0.9);
      let o = s.draw;
      for (let i = 0; i < 7; i++) { const t = 0.16 + i * 0.125, [px, py, a] = on(s, t); o += at(px, py, a + 90 + (i % 2 ? 56 : -56), 1.05 - t * 0.3, prickly(r() > 0.5 ? g : lt(g, 0.1))); }
      const [tx, ty, ta] = on(s, 1);
      o += at(tx, ty, ta + 90, 0.9, prickly(g));
      for (const t of [0.3, 0.58, 0.9]) { const [px, py] = on(s, t); for (const [dx, dy] of [[-9, 2], [9, 0], [0, -11], [2, 10]]) o += dot(px + dx, py + dy, 8.5, r() > 0.4 ? c : dk(c, 0.16), 1) + `<circle cx="${n(px + dx - 2.6)}" cy="${n(py + dy - 2.8)}" r="2" fill="#f6d2c4"/>`; }
      return o;
    },
  },
  wheat: {
    color: '#d3a85c', leaf: '#c0a468', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 3.4, g);
      let o = s.draw;
      for (let i = 0; i < 12; i++) {
        const [px, py, a] = on(s, 0.56 + i * 0.037);
        for (const sd of [-1, 1]) o += line(`M${n(px)} ${n(py)}L${n(px + Math.cos(rad(a + sd * 20)) * 58)} ${n(py + Math.sin(rad(a + sd * 20)) * 58)}`, dk(c, 0.25), 0.9) + at(px, py, a + 90 + sd * 26, 1 - i * 0.02, petal(25, 11, r() > 0.5 ? c : dk(c, 0.1), { belly: 0.5, tip: 0.8, base: 0.4 }));
      }
      return o;
    },
  },
  hydrangea: {
    color: '#86a3cc', leaf: '#5f8460', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 7, '#8b8a5c');
      return leafy(s, g, r, 0.3, 0.86, 4, 88, 56, 56) + s.draw + at(on(s, 1)[0], on(s, 1)[1], 0, 1.45, BLOOMS.hydrangea(c, r));
    },
  },
  moonflower: { color: '#d9bd7c', leaf: '#7d93a2', grow: topped('moonflower', 1.2, 60, 40, 5) },
  seaholly: { color: '#6f97ad', leaf: '#7da0a4', grow: topped('seaholly', 1.15, 66, 20, 6) },
  sweetpea: {
    color: '#e39a86', leaf: '#86a878', grow: (x, y, ang, len, curve, r, c, g) => {
      const s = stem(x, y, ang, len, curve, 4, g), cs = [c, '#b9a0d6', '#f0c27a', '#8fb8d8'], [cx, cy] = on(s, 0.5);
      return leafy(s, g, r, 0.1, 0.46, 4, 56, 26, 50) + line(`M${n(cx)} ${n(cy)}c24 -14 40 -2 34 10s-20 6 -14 -4s22 -8 34 -18`, g, 2) + s.draw
        + [0.62, 0.74, 0.87, 1].map((t, i) => at(on(s, t)[0] + (i % 2 ? 22 : -22) * (1 - i * 0.2), on(s, t)[1], i % 2 ? 24 : -24, 0.78 - i * 0.1, BLOOMS.sweetpea(cs[i], r))).join('');
    },
  },
  coral: {
    color: '#d98468', leaf: '#d98468', grow: (x, y, ang, len, _curve, r, c) => {
      const branch = (px: number, py: number, a: number, l: number, w: number, d: number): string => {
        const s = stem(px, py, a, l, (r() - 0.5) * 30, w, c), [tx, ty, ta] = on(s, 1);
        return (d ? branch(tx, ty, ta - 14 - r() * 20, l * (0.72 + r() * 0.14), w * 0.68, d - 1) + branch(tx, ty, ta + 14 + r() * 20, l * (0.7 + r() * 0.14), w * 0.68, d - 1) : dot(tx, ty, w * 0.5, lt(c, 0.3))) + s.draw;
      };
      return branch(x, y, ang, len * 0.28, 15, 5);
    },
  },
  clover: {
    color: '#b9d0a0', leaf: '#6f9a62', grow: (x, y, ang, len, curve, r, c, g) => [[-20, 0.7], [18, 0.82], [0, 1]].map(([d, k], i) => {
      const s = stem(x, y, ang + d, len * k, curve + d, 3.6, g);
      return s.draw + at(on(s, 1)[0], on(s, 1)[1], r() * 60, 0.9, ring(3, () => path('M0 0C-10 -8 -28 -12 -26 -28C-24 -42 -6 -42 0 -32C6 -42 24 -42 26 -28C28 -12 10 -8 0 0Z', i % 2 ? g : lt(g, 0.1)) + line('M0 -2L0 -30M-16 -24L0 -15L16 -24', c, 1.6)));
    }).join(''),
  },
};
export const svg = (w: number, h: number, inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`;

const HEIGHT: Record<string, number> = { violet: 250, lily: 360, fern: 480, eucalyptus: 480, holly: 440, wheat: 440, coral: 420, lavender: 430, delphinium: 440, clover: 200, snowdrop: 270, daffodil: 330, hydrangea: 320 };
/** One specimen, upright, the way it would be pressed on a page. */
export function specimen(id: string, seed = 3) {
  const s = SPECIES[id], r = rng(seed * 31 + id.length * 7);
  return svg(700, 700, s.grow(350, 660, -90 + (r() - 0.5) * 8, HEIGHT[id] ?? 300, (r() - 0.5) * 34, r, s.color, s.leaf));
}

export interface FlowerSet { focal: string[]; small: string[]; green: string[]; tint?: Record<string, string> }
const tones = (tint: Record<string, string>) => ({ col: (id: string) => tint[id] ?? SPECIES[id].color, lf: (id: string) => tint[`${id}:leaf`] ?? tint.leaf ?? SPECIES[id].leaf });
const bloomOf = (id: string) => BLOOMS[id] ?? BLOOMS.rose;

/** Grows out of the lower left corner. 900 by 900. */
export function corner({ focal, small, green, tint = {} }: FlowerSet, seed: number) {
  const r = rng(seed), { col, lf } = tones(tint);
  let back = '', mid = '', front = '';
  for (let i = 0; i < 11; i++) {
    const t = i / 10, edge = Math.abs(t - 0.5) * 2, id = green[i % green.length];
    back += SPECIES[id].grow(20 + t * 60, 880 - (1 - t) * 60, -90 + t * 90, (300 + edge * 360 + r() * 70) * (id === 'coral' ? 0.9 : 1), (t < 0.5 ? 1 : -1) * (8 + r() * 26), r, col(id), lf(id));
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6, edge = Math.abs(t - 0.5) * 2, id = small[i % small.length];
    mid += SPECIES[id].grow(30 + t * 70, 870 - (1 - t) * 70, -86 + t * 82, 270 + edge * 270 + r() * 50, (t < 0.5 ? 1 : -1) * (6 + r() * 24), r, col(id), lf(id));
  }
  for (const [x, y] of [[150, 560], [330, 740], [110, 720], [250, 640], [390, 840], [40, 590]]) front += at(x, y, r() * 360, 1.3, leaf(96, 48, lf(focal[0]), true, 0.06));
  [[78, 640, 1.2], [268, 820, 1.25], [60, 800, 1.45], [196, 690, 1.7], [330, 862, 0.9], [52, 500, 0.86]].forEach(([x, y, k], i) => { const id = focal[i % focal.length]; front += at(x, y, r() * 50 - 25, k * 1.2, bloomOf(id)(i % 3 === 1 ? lt(col(id), 0.16) : col(id), r)); });
  return svg(900, 900, back + mid + front);
}
/** A loose horizontal spray. 1100 by 350. */
export function garland({ focal, small, green, tint = {} }: FlowerSet, seed: number) {
  const r = rng(seed + 50), { col, lf } = tones(tint);
  let s = '';
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const id = green[i % green.length]; s += SPECIES[id].grow(550, 178, sd < 0 ? 180 + (i - 1) * 13 : (1 - i) * 13, (430 - Math.abs(i - 1) * 110) * (id === 'coral' ? 0.8 : 1), sd * (i - 1) * 12, r, col(id), lf(id)); }
    for (let i = 0; i < 2; i++) { const id = small[i % small.length]; s += at(550, 178, 0, 0.8, SPECIES[id].grow(0, 0, sd < 0 ? 180 + (i ? 12 : -10) : i ? -12 : 10, 330 - i * 60, sd * 14, r, col(id), lf(id))); }
  }
  [[470, 178, 0.95], [630, 178, 0.95], [550, 172, 1.3]].forEach(([x, y, k], i) => { const id = focal[i % focal.length]; s += at(x, y, r() * 40, k * 1.15, bloomOf(id)(i === 2 ? col(id) : lt(col(id), 0.14), r)); });
  return svg(1100, 350, s);
}
/** A ring of stems. 800 by 800. */
export function wreath({ focal, small, green, tint = {} }: FlowerSet, seed: number) {
  const r = rng(seed + 90), { col, lf } = tones(tint), R = 285, mixd = [...green, ...small];
  let s = '';
  for (let i = 0; i < 12; i++) { const a = i * 30, id = mixd[i % mixd.length]; s += SPECIES[id].grow(400 + Math.cos(rad(a)) * R, 400 + Math.sin(rad(a)) * R, a + 82, 205 * (id === 'coral' ? 0.9 : 1), 34, r, col(id), lf(id)); }
  for (const [a, k] of [[118, 1.15], [142, 0.85], [94, 0.82], [-52, 0.9], [-74, 0.66]]) s += at(400 + Math.cos(rad(a)) * R, 400 + Math.sin(rad(a)) * R, r() * 60, k * 1.1, bloomOf(focal[0])(col(focal[0]), r));
  return svg(800, 800, s);
}

/* ---- one arrangement for each stationery collection ---- */
export const SETS: Record<string, FlowerSet> = {
  botanical: { focal: ['anemone'], small: ['fern', 'daisy'], green: ['fern', 'eucalyptus'], tint: { anemone: '#b4503f' } },
  neutral: { focal: ['mum', 'rose'], small: ['wheat'], green: ['wheat', 'eucalyptus'], tint: { mum: '#b5683f', rose: '#dcae93', eucalyptus: '#a89d7c', 'eucalyptus:leaf': '#a89d7c', leaf: '#8f8a5e', wheat: '#cda35c' } },
  cream: { focal: ['anemone', 'cosmos'], small: ['daisy'], green: ['eucalyptus', 'wheat'], tint: { anemone: '#f2e6cd', cosmos: '#e7c7a8', 'eucalyptus:leaf': '#9fae86' } },
  lavender: { focal: ['aster', 'anemone'], small: ['lavender'], green: ['lavender', 'eucalyptus'], tint: { anemone: '#d9cdec', aster: '#8876bd' } },
  rose: { focal: ['rose'], small: ['cosmos'], green: ['eucalyptus', 'rose'], tint: { rose: '#d58b90', cosmos: '#ecc4c4' } },
  sage: { focal: ['daisy', 'anemone'], small: ['clover', 'lily'], green: ['eucalyptus', 'fern'], tint: { anemone: '#f1ecd9', 'fern:leaf': '#8aa47c' } },
  ocean: { focal: ['seaholly', 'hydrangea'], small: ['delphinium'], green: ['fern', 'eucalyptus'], tint: { 'eucalyptus:leaf': '#8fb0ab', 'fern:leaf': '#5f9497' } },
  pastel: { focal: ['cosmos', 'daisy', 'sweetpea'], small: ['sweetpea'], green: ['clover', 'eucalyptus'], tint: { cosmos: '#f2b5a7', 'eucalyptus:leaf': '#a9c9a8' } },
  mono: { focal: ['anemone', 'mum'], small: ['fern'], green: ['fern', 'eucalyptus'], tint: { anemone: '#f0eee9', mum: '#b9b5ae', leaf: '#8c8a84', fern: '#77756f', 'fern:leaf': '#77756f', 'eucalyptus:leaf': '#a5a39c', eucalyptus: '#a5a39c' } },
  marigold: { focal: ['marigold'], small: ['poppy', 'wheat'], green: ['marigold', 'fern'], tint: { marigold: '#e39a2d', poppy: '#c9472f' } },
  elegant: { focal: ['moonflower'], small: ['lavender'], green: ['eucalyptus', 'fern'], tint: { moonflower: '#dcc084', leaf: '#8196a0', 'eucalyptus:leaf': '#8ea3a8', 'fern:leaf': '#b79c62', lavender: '#9aa3cf' } },
};
