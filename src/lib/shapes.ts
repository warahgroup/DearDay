import type { ShapeId } from '@/db/types';

/** Shapes drawn inside a 100 by 100 box. */
export const SHAPES: { id: ShapeId; name: string; d: string }[] = [
  { id: 'rect', name: 'Rectangle', d: 'M4 4H96V96H4Z' },
  { id: 'circle', name: 'Circle', d: 'M50 3A47 47 0 1 1 49.9 3Z' },
  { id: 'triangle', name: 'Triangle', d: 'M50 6L96 94H4Z' },
  { id: 'heart', name: 'Heart', d: 'M50 92C18 68 4 50 7 31C10 12 36 6 50 27C64 6 90 12 93 31C96 50 82 68 50 92Z' },
  { id: 'star', name: 'Star', d: 'M50 4L62 37L97 38L69 59L79 93L50 73L21 93L31 59L3 38L38 37Z' },
  { id: 'arrow', name: 'Arrow', d: 'M4 36H58V12L96 50L58 88V64H4Z' },
];
/** A postage stamp: a square with a row of small bites along each side. */
const stamp = () => {
  const n = 8, step = 92 / n, r = step * 0.3;
  const side = (dx: number, dy: number) => Array.from({ length: n }, () => `l${(dx * (step / 2 - r)).toFixed(2)} ${(dy * (step / 2 - r)).toFixed(2)}a${r.toFixed(2)} ${r.toFixed(2)} 0 0 0 ${(dx * r * 2).toFixed(2)} ${(dy * r * 2).toFixed(2)}l${(dx * (step / 2 - r)).toFixed(2)} ${(dy * (step / 2 - r)).toFixed(2)}`).join('');
  return `M4 4${side(1, 0)}${side(0, 1)}${side(-1, 0)}${side(0, -1)}Z`;
};
const petals = (n: number, reach: number) => {
  const r = (reach * Math.sin(Math.PI / n) * 1.04).toFixed(2);
  const at = (i: number) => `${(50 + reach * Math.cos((i / n) * Math.PI * 2 - 0.3)).toFixed(2)} ${(50 + reach * Math.sin((i / n) * Math.PI * 2 - 0.3)).toFixed(2)}`;
  return `M${at(0)}${Array.from({ length: n }, (_, i) => `A${r} ${r} 0 0 1 ${at(i + 1)}`).join('')}Z`;
};
const scallop = (n: number) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = (50 + 41 * Math.cos(a)).toFixed(2);
    const y = (50 + 41 * Math.sin(a)).toFixed(2);
    d += i ? `A8.200 8.200 0 0 1 ${x} ${y}` : `M${x} ${y}`;
  }
  return `${d}Z`;
};
/** Extra outlines for the sticker maker. */
export const CUTS: { id: string; name: string; d: string }[] = [
  { id: 'rounded', name: 'Rounded', d: 'M18 2H82A16 16 0 0 1 98 18V82A16 16 0 0 1 82 98H18A16 16 0 0 1 2 82V18A16 16 0 0 1 18 2Z' },
  ...SHAPES.filter((s) => s.id === 'circle' || s.id === 'heart' || s.id === 'star'),
  { id: 'scallop', name: 'Scalloped', d: scallop(18) },
  { id: 'stamp', name: 'Postage stamp', d: stamp() },
  { id: 'label', name: 'Label', d: 'M16 4H84A12 12 0 0 0 96 16V84A12 12 0 0 0 84 96H16A12 12 0 0 0 4 84V16A12 12 0 0 0 16 4Z' },
  { id: 'flower', name: 'Flower', d: petals(6, 31) },
  { id: 'arch', name: 'Arch', d: 'M8 98V46A42 43 0 0 1 92 46V98Z' },
  { id: 'cloud', name: 'Cloud', d: 'M25 82C6 82 0 60 16 51C12 32 32 21 45 30C54 12 82 17 82 38C100 42 102 78 78 82Z' },
  { id: 'bubble', name: 'Speech bubble', d: 'M16 8H84A13 13 0 0 1 97 21V61A13 13 0 0 1 84 74H46L26 94V74H16A13 13 0 0 1 3 61V21A13 13 0 0 1 16 8Z' },
];
export const STICKER_SHAPES = [...CUTS, ...SHAPES.filter((s) => !CUTS.some((c) => c.id === s.id))];
export const shapePath = (id: string) => STICKER_SHAPES.find((s) => s.id === id)?.d ?? SHAPES[0].d;
