/* DearDay's paintbox. Runs in a browser page while the artwork is being made, never in the app. */
(() => {
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hex = (h) => { const n = parseInt(h.slice(1, 7), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`;
  const mix = (a, b, t) => { const x = typeof a === 'string' ? hex(a) : a, y = typeof b === 'string' ? hex(b) : b; return x.map((v, i) => v + (y[i] - v) * t); };

  /* Smooth value noise, tiled at 512. Low frequencies make blooms, high ones make pigment grain. */
  const N = 512;
  function noise(freq, octaves, seed) {
    const r = rng(seed), out = new Float32Array(N * N);
    let amp = 1, total = 0, f = freq;
    for (let o = 0; o < octaves; o++) {
      const g = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, x1 = (x0 + 1) % f, y1 = (y0 + 1) % f;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        out[y * N + x] += amp * ((g[y0 * f + x0] * (1 - sx) + g[y0 * f + x1] * sx) * (1 - sy) + (g[y1 * f + x0] * (1 - sx) + g[y1 * f + x1] * sx) * sy);
      }
      total += amp; amp *= 0.5; f *= 2;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }
  const bloom = noise(5, 4, 7), grain = noise(128, 2, 11), wob = noise(9, 3, 23), wob2 = noise(9, 3, 29), dry = noise(40, 3, 31);
  const at = (n, x, y) => n[(((y | 0) % N) + N) % N * N + (((x | 0) % N) + N) % N];

  function blurred(src, w, h, r) {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length), k = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[y * w + x] = s * k; s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s * k; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
    return out;
  }

  /**
   * Turns a flat drawing into ink and watercolour. Strong colour edges become pen lines,
   * soft ones melt into each other, pigment pools at the edges and shadows are hatched.
   */
  function inkAndWash(flat, { seed = 1, ink = [58, 42, 38], line = 1, hatch = 1, wobble = 1, tone = 1, u: unit } = {}) {
    const w = flat.width, h = flat.height, src = flat.getContext('2d').getImageData(0, 0, w, h).data, u = unit ?? w / 800;
    const ox = (seed * 97) % N, oy = (seed * 57) % N;
    const R = new Float32Array(w * h), G = new Float32Array(w * h), B = new Float32Array(w * h), A = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dx = (at(wob, x / u / 1.6 + ox, y / u / 1.6 + oy) - 0.5) * 15 * u * wobble, dy = (at(wob2, x / u / 1.6 + oy, y / u / 1.6 + ox) - 0.5) * 15 * u * wobble;
      const sx = clamp((x + dx) | 0, 0, w - 1), sy = clamp((y + dy) | 0, 0, h - 1), j = (sy * w + sx) * 4;
      R[i] = src[j]; G[i] = src[j + 1]; B[i] = src[j + 2]; A[i] = src[j + 3] / 255;
    }
    // How different neighbouring colours are. Two tones of one colour count for little.
    const edge = new Float32Array(w * h), s = Math.max(1, Math.round(1.6 * u));
    const diff = (i, j) => { if (A[i] < 0.5 && A[j] < 0.5) return 0; if (Math.abs(A[i] - A[j]) > 0.4) return 1; const r = R[i] - R[j], g = G[i] - G[j], b = B[i] - B[j], l = (r * 0.3 + g * 0.59 + b * 0.11), c = Math.hypot(r - l, g - l, b - l); return smooth(58, 108, c * 1.15 + Math.abs(l) * 0.72); };
    for (let y = s; y < h - s; y++) for (let x = s; x < w - s; x++) { const i = y * w + x; edge[i] = Math.max(diff(i - s, i + s), diff(i - s * w, i + s * w), diff(i - s * w - s, i + s * w + s), diff(i - s * w + s, i + s * w - s)); }
    // Wet-in-wet: let colour flow everywhere except across a pen line.
    for (let pass = 0; pass < 46 * u; pass++) for (const C of [R, G, B]) {
      const next = C.slice();
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (A[i] < 0.5) continue; let sum = C[i], n = 1; for (const j of [i - 1, i + 1, i - w, i + w]) if (A[j] > 0.5) { const k = Math.exp(-Math.abs(C[j] - C[i]) / 16) * (1 - edge[j] * 0.9); sum += C[j] * k; n += k; } next[i] = sum / n; }
      C.set(next);
    }
    const rim = blurred(edge, w, h, Math.round(9 * u)), soft = blurred(edge, w, h, Math.round(26 * u)), lineMap = blurred(edge, w, h, Math.max(1, Math.round(1 * u)));
    const out = canvas(w, h), o = out.getContext('2d'), img = o.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = A[i]; if (a < 0.02) continue;
      let r = R[i], g = G[i], b = B[i]; const px = x / u, py = y / u;
      const l = r * 0.3 + g * 0.59 + b * 0.11;
      // Earthy pigments: less neon, a little warm paper showing through.
      const sat = 0.94; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
      const pool = (at(bloom, px * 0.8 + ox, py * 0.8 + oy) - 0.5) * 2.2, gr = at(grain, px * 1.1 + oy, py * 1.1 + ox) - 0.5;
      const light = clamp(0.2 + pool * 0.34 - rim[i] * 0.5, 0, 0.5) * tone, dark = clamp(-pool * 0.18 + rim[i] * 0.42 + soft[i] * 0.16 + gr * 0.16, 0, 0.46) * tone;
      const paper = [255, 251, 240], deep = [r * 0.6, g * 0.56, b * 0.62];
      [r, g, b] = [r, g, b].map((v, k) => { v += (paper[k] - v) * light; return v + (deep[k] - v) * dark; });
      // Pen hatching on the side away from the light.
      let sh = 0; for (let k = 3; k < 30; k += 5) { const q = i + ((k * u) | 0) * (w + 1); if (q < edge.length) sh = Math.max(sh, (A[q] < 0.5 ? 1 : edge[q]) * (1 - k / 34)); }
      const stripe = Math.abs((((px + py * 0.55 + at(wob, px, py) * 12) % 7.5) + 7.5) % 7.5 - 3.75) / 3.75, hl = smooth(0.42, 0.9, sh) * smooth(0.6, 0.93, stripe) * smooth(0.3, 0.6, at(dry, px * 1.3, py * 1.3)) * 0.42 * hatch;
      const ln = smooth(0.3, 0.72, lineMap[i] + (at(dry, px + 90, py + 30) - 0.5) * 0.5) * 0.9 * line, k = clamp(Math.max(ln, hl));
      d[i * 4] = r + (ink[0] - r) * k; d[i * 4 + 1] = g + (ink[1] - g) * k; d[i * 4 + 2] = b + (ink[2] - b) * k; d[i * 4 + 3] = 255 * smooth(0.2, 0.7, a);
    }
    o.putImageData(img, 0, 0);
    return out;
  }

  /** The white border a printed sticker is cut with, and the thin shadow it throws. */
  function dieCut(art, size, edge = 0.024) {
    const c = canvas(size), g = c.getContext('2d'), pad = size * (edge + 0.016), n = size - pad * 2, m = canvas(size), mg = m.getContext('2d');
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; mg.drawImage(art, pad + Math.cos(a) * size * edge, pad + Math.sin(a) * size * edge, n, n); }
    mg.drawImage(art, pad, pad, n, n);
    // Fill any pinholes, then flood the silhouette with paper white.
    mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fffdf7'; mg.fillRect(0, 0, size, size);
    g.save(); g.shadowColor = 'rgba(40,28,20,.38)'; g.shadowBlur = size * 0.012; g.shadowOffsetY = size * 0.006; g.drawImage(m, 0, 0); g.restore(); g.drawImage(m, 0, 0); g.drawImage(m, 0, 0);
    g.drawImage(art, pad, pad, n, n);
    return c;
  }
  const fit = (src, size) => { const c = canvas(size, Math.round((src.height / src.width) * size)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c; };
  function trim(c, pad = 6) { const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data; let a = w, b = h, e = 0, f = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; } a = Math.max(0, a - pad); b = Math.max(0, b - pad); e = Math.min(w, e + pad); f = Math.min(h, f + pad); const o = canvas(e - a, f - b); o.getContext('2d').drawImage(c, -a, -b); return o; }
  const webp = (c, q = 0.9) => c.toDataURL('image/webp', q);
  async function rasterAt(svg, w, h) { const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await img.decode(); const c = canvas(w, h); c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, h); return c; }
  async function raster(svg, size, pad = 0) {
    const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await img.decode();
    const c = canvas(size), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, pad, pad, size - pad * 2, size - pad * 2); return c;
  }
  window.Paint = { rng, hash, canvas, clamp, smooth, hex, css, mix, at, bloom, grain, wob, wob2, dry, inkAndWash, dieCut, fit, trim, webp, raster, rasterAt, blurred, N };
})();
