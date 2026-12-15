import type { Box } from '@/components/TransformBox';
import { shapePath } from '@/lib/shapes';

export const SIZE = 512;
type Pt = [number, number];
/** Points are fractions of the layer, so they follow it when it moves, grows or turns. */
export interface Stroke { points: Pt[]; width: number; color: string }
export interface Layer extends Box {
  id: string;
  type: 'image' | 'text' | 'emoji' | 'shape' | 'draw';
  erased: Stroke[];
  /** A key into the picture store. */
  image?: string;
  cut?: string | null;
  frame?: { color: string; width: number } | null;
  text?: string;
  font?: string;
  color?: string;
  strokes?: Stroke[];
}
export type EdgeStyle = 'plain' | 'double' | 'stitched' | 'scalloped';
export const EDGES: { id: EdgeStyle; name: string }[] = [{ id: 'plain', name: 'Plain' }, { id: 'double', name: 'Double' }, { id: 'stitched', name: 'Stitched' }, { id: 'scalloped', name: 'Lace' }];
export interface Sticker { layers: Layer[]; outline: { width: number; color: string; style?: EdgeStyle; accent?: string } }
export type Pictures = Map<string, HTMLCanvasElement>;

const sheet = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
export const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const FONT = 100;

/** How wide and tall text is when its letters are 100 units tall. */
export function measure(text: string, font: string) {
  const ctx = sheet(1).getContext('2d')!;
  ctx.font = `${FONT}px ${font}`;
  const lines = text.split('\n');
  return { w: Math.max(40, ...lines.map((l) => ctx.measureText(l).width)) + 24, h: lines.length * FONT * 1.28 };
}

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, w: number, h: number) {
  ctx.strokeStyle = ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = ctx.lineJoin = 'round';
  const at = s.points.map(([x, y]) => [x * w, y * h]);
  ctx.beginPath();
  if (at.length < 3) {
    ctx.arc(at[0][0], at[0][1], s.width / 2, 0, 7);
    return ctx.fill();
  }
  ctx.moveTo(at[0][0], at[0][1]);
  for (let i = 1; i < at.length - 1; i++) ctx.quadraticCurveTo(at[i][0], at[i][1], (at[i][0] + at[i + 1][0]) / 2, (at[i][1] + at[i + 1][1]) / 2);
  ctx.lineTo(at.at(-1)![0], at.at(-1)![1]);
  ctx.stroke();
}

/** Draws one layer on its own sheet, so the eraser only touches that layer. Extra room keeps thick lines whole. */
function drawLayer(l: Layer, pictures: Pictures) {
  const pad = 40;
  const c = sheet(l.w + pad * 2, l.h + pad * 2);
  const ctx = c.getContext('2d')!;
  ctx.translate(pad, pad);
  const outline = (id: string) => { const p = new Path2D(); p.addPath(new Path2D(shapePath(id)), new DOMMatrix([l.w / 100, 0, 0, l.h / 100, 0, 0])); return p; };
  if (l.type === 'image') {
    const pic = pictures.get(l.image!);
    const path = l.cut ? outline(l.cut) : null;
    ctx.save();
    if (path) ctx.clip(path);
    if (pic) {
      // A cut shape is filled like a photo in a frame, without stretching.
      const k = Math.max(l.w / pic.width, l.h / pic.height);
      ctx.drawImage(pic, (l.w - pic.width * k) / 2, (l.h - pic.height * k) / 2, pic.width * k, pic.height * k);
    }
    ctx.restore();
    if (l.frame) {
      ctx.strokeStyle = l.frame.color;
      ctx.lineWidth = l.frame.width;
      ctx.lineJoin = 'round';
      if (path) ctx.stroke(path); else ctx.strokeRect(0, 0, l.w, l.h);
    }
  } else if (l.type === 'shape') {
    const path = outline(l.cut!);
    ctx.fillStyle = l.color!;
    ctx.fill(path);
    if (l.frame) { ctx.strokeStyle = l.frame.color; ctx.lineWidth = l.frame.width; ctx.lineJoin = 'round'; ctx.stroke(path); }
  } else if (l.type === 'draw') {
    for (const s of l.strokes!) drawStroke(ctx, s, l.w, l.h);
  } else {
    const natural = measure(l.text!, l.font!);
    ctx.save();
    ctx.scale(l.w / natural.w, l.h / natural.h);
    ctx.font = `${FONT}px ${l.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    l.text!.split('\n').forEach((line, i) => {
      const y = (i + 0.5) * FONT * 1.28;
      if (l.frame) { ctx.strokeStyle = l.frame.color; ctx.lineWidth = l.frame.width * 2; ctx.lineJoin = 'round'; ctx.strokeText(line, natural.w / 2, y); }
      ctx.fillStyle = l.color ?? '#000';
      ctx.fillText(line, natural.w / 2, y);
    });
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (const s of l.erased) drawStroke(ctx, { ...s, color: '#000' }, l.w, l.h);
  return { canvas: c, pad };
}

/** Everything flattened, with the outline around the edge. */
export function render(s: Sticker, pictures: Pictures): HTMLCanvasElement {
  const art = sheet(SIZE);
  const a = art.getContext('2d')!;
  for (const l of s.layers) {
    const { canvas, pad } = drawLayer(l, pictures);
    a.save();
    a.translate(l.x + l.w / 2, l.y + l.h / 2);
    a.rotate((l.r * Math.PI) / 180);
    a.drawImage(canvas, -l.w / 2 - pad, -l.h / 2 - pad);
    a.restore();
  }
  const { width, color, style = 'plain', accent = '#b4503f' } = s.outline;
  if (!width) return art;
  const out = sheet(SIZE);
  const o = out.getContext('2d')!;
  const flat = tint(art, color);
  if (style === 'double') o.drawImage(grow(tint(art, accent), width + 6), 0, 0);
  if (style === 'scalloped') {
    o.fillStyle = color;
    const r = Math.max(5, width * 0.62);
    for (const line of contours(grow(flat, width))) for (const [x, y] of evenly(line, r * 1.55)) { o.beginPath(); o.arc(x, y, r, 0, 7); o.fill(); }
  }
  o.drawImage(grow(flat, style === 'stitched' ? width + 5 : width), 0, 0);
  if (style === 'stitched') {
    o.strokeStyle = accent;
    o.lineWidth = 2.8;
    o.lineCap = 'round';
    for (const line of contours(grow(flat, width * 0.62 + 2))) {
      o.setLineDash([9, 8]);
      o.beginPath();
      line.forEach(([x, y], i) => (i ? o.lineTo(x, y) : o.moveTo(x, y)));
      o.closePath();
      o.stroke();
    }
  }
  o.drawImage(art, 0, 0);
  return out;
}

/** The silhouette of a drawing in one colour. */
function tint(art: HTMLCanvasElement, color: string) {
  const c = sheet(SIZE);
  const x = c.getContext('2d')!;
  x.drawImage(art, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, SIZE, SIZE);
  return c;
}
/** The silhouette, made wider all round. */
function grow(flat: HTMLCanvasElement, by: number) {
  const c = sheet(SIZE);
  const x = c.getContext('2d')!;
  for (let r = by; r > 0; r -= 5) for (let i = 0; i < 36; i++) { const t = (i / 36) * Math.PI * 2; x.drawImage(flat, r * Math.cos(t), r * Math.sin(t)); }
  x.drawImage(flat, 0, 0);
  return c;
}
/** Walks around the outside of a silhouette. Looks at every second point, which is plenty for a border. */
function contours(shape: HTMLCanvasElement): Pt[][] {
  const N = SIZE / 2;
  const small = sheet(N);
  const x = small.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(shape, 0, 0, N, N);
  const { data } = x.getImageData(0, 0, N, N);
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < N && j < N && data[(j * N + i) * 4 + 3] > 127;
  // Every edge between inside and outside, pointing so that the shape is on its right.
  const next = new Map<number, number[]>();
  const key = (i: number, j: number) => j * (N + 1) + i;
  const edge = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!inside(i, j)) continue;
    if (!inside(i, j - 1)) edge(key(i, j), key(i + 1, j));
    if (!inside(i + 1, j)) edge(key(i + 1, j), key(i + 1, j + 1));
    if (!inside(i, j + 1)) edge(key(i + 1, j + 1), key(i, j + 1));
    if (!inside(i - 1, j)) edge(key(i, j + 1), key(i, j));
  }
  const loops: Pt[][] = [];
  for (const start of next.keys()) {
    const raw: Pt[] = [];
    for (let at: number | undefined = start; at !== undefined; at = next.get(at)?.pop()) raw.push([(at % (N + 1)) * 2, Math.floor(at / (N + 1)) * 2]);
    // Small holes and specks are left alone. Stairs are smoothed into a line.
    if (raw.length < 60) continue;
    const n = raw.length - 1;
    loops.push(Array.from({ length: n }, (_, i) => { let a = 0, b = 0; for (let k = -4; k <= 4; k++) { const p = raw[(i + k + n) % n]; a += p[0]; b += p[1]; } return [a / 9, b / 9]; }));
  }
  return loops;
}
/** Points the same distance apart along a closed line, with no gap where it meets itself. */
function evenly(line: Pt[], gap: number): Pt[] {
  let length = 0;
  for (let i = 0; i < line.length; i++) { const b = line[(i + 1) % line.length]; length += Math.hypot(b[0] - line[i][0], b[1] - line[i][1]); }
  const step = length / Math.max(6, Math.round(length / gap));
  const out: Pt[] = [];
  let left = 0;
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (; left <= d && d > 0; left += step) out.push([a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d]);
    left -= d;
  }
  return out;
}

/** Trims empty space, so every saved sticker fills its square. Null when there is nothing to save. */
export async function exportSticker(s: Sticker, pictures: Pictures): Promise<Blob | null> {
  const c = render(s, pictures);
  const { data } = c.getContext('2d')!.getImageData(0, 0, SIZE, SIZE);
  let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (data[(y * SIZE + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const side = Math.max(x1 - x0, y1 - y0) + 9;
  const out = sheet(SIZE);
  out.getContext('2d')!.drawImage(c, (x0 + x1) / 2 - side / 2, (y0 + y1) / 2 - side / 2, side, side, 0, 0, SIZE, SIZE);
  return new Promise((r) => out.toBlob(r, 'image/png'));
}

/** Opens a photo at a workable size. */
export async function openPicture(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = sheet(bmp.width * k, bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}
export function crop(pic: HTMLCanvasElement, r: { x: number; y: number; w: number; h: number }) {
  const c = sheet(r.w * pic.width, r.h * pic.height);
  c.getContext('2d')!.drawImage(pic, -r.x * pic.width, -r.y * pic.height);
  return c;
}
/** Keeps only what is inside the line the person drew. */
export function lasso(pic: HTMLCanvasElement, points: Pt[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const r = { x: Math.max(0, Math.min(...xs)), y: Math.max(0, Math.min(...ys)), w: 0, h: 0 };
  r.w = Math.min(1, Math.max(...xs)) - r.x;
  r.h = Math.min(1, Math.max(...ys)) - r.y;
  const c = sheet(pic.width, pic.height);
  const ctx = c.getContext('2d')!;
  const at = points.map(([x, y]) => [x * pic.width, y * pic.height]);
  ctx.beginPath();
  at.forEach((p, i) => { const n = at[(i + 1) % at.length]; const m = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2]; if (i) ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]); else ctx.moveTo(m[0], m[1]); });
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(pic, 0, 0);
  return crop(c, r);
}
/** Works out where a screen point falls inside a turned layer, as fractions. */
export function toLocal(l: Box, x: number, y: number): Pt {
  const a = (-l.r * Math.PI) / 180;
  const dx = x - (l.x + l.w / 2);
  const dy = y - (l.y + l.h / 2);
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / l.w + 0.5, (dx * Math.sin(a) + dy * Math.cos(a)) / l.h + 0.5];
}
