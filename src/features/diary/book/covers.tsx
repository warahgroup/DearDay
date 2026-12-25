import { useMemo, type CSSProperties } from 'react';
import { cx } from '@/components/ui';
import type { Book } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { artUrl } from '@/lib/artwork';
import { luminance, mix, readable } from '@/lib/theme';

/** title: where the name is stamped, as percentages of the cover: top, height, side margin. */
export const COVERS: { id: string; name: string; title: [number, number, number]; label?: boolean }[] = [
  { id: 'wildflowers', name: 'Wildflowers', title: [9, 26, 13] },
  { id: 'fern', name: 'Fern house', title: [37, 25, 22], label: true },
  { id: 'laurel', name: 'Laurel', title: [35, 28, 24] },
  { id: 'moon', name: 'Moon and stars', title: [66, 22, 13] },
  { id: 'swallows', name: 'Swallows', title: [57, 21, 13] },
  { id: 'compass', name: 'Far away', title: [63, 22, 13] },
  { id: 'moth', name: 'Night moth', title: [61, 20, 13] },
  { id: 'waves', name: 'The sea', title: [8, 22, 13] },
  { id: 'poppies', name: 'Poppy field', title: [7, 20, 13] },
  { id: 'sunburst', name: 'Good morning', title: [64, 21, 13] },
  { id: 'rose', name: 'Rose garden', title: [38, 22, 19], label: true },
  { id: 'marbled', name: 'Marbled paper', title: [22, 23, 22], label: true },
  { id: 'plain', name: 'Plain cloth', title: [18, 24, 18], label: true },
];
export const CLOTHS = [
  ['Moss', '#37462f'], ['Fern', '#5a7359'], ['Peacock', '#1f5a5e'], ['Midnight', '#1f3350'], ['Ink', '#2b2b45'], ['Plum', '#5b3a5e'], ['Burgundy', '#6f2a35'], ['Rosewood', '#8a3b4c'],
  ['Rust', '#9a3d1f'], ['Chestnut', '#5f3524'], ['Honey', '#c08a35'], ['Sand', '#d9b98a'], ['Cream', '#e8dab8'], ['Blossom', '#e3b5ac'], ['Mist', '#a9bcc2'], ['Charcoal', '#2b2a29'],
] as const;
export const FOILS = [['Gold', '#e2c587'], ['Rose gold', '#eab9a0'], ['Silver', '#dcdcd8'], ['Cream', '#fbf1d3'], ['Copper', '#c9713f'], ['Black', '#2a2320']] as const;
export const RIBBONS = ['#b4503f', '#c98a1e', '#5a7359', '#1f5a5e', '#4c5fa8', '#5b3a5e', '#8a3b4c', '#e8dab8'];

export type Binding = Pick<Book, 'name' | 'color' | 'stickerId' | 'cover' | 'foil' | 'ribbon'>;
/** Pages that are not in any diary are kept together under this plain cover. */
export const LOOSE: Binding = { name: 'Loose pages', color: '#8c7355', cover: 'plain', foil: null, stickerId: null, ribbon: null };
/** Books made before there were covers get one that suits them, always the same one. */
const spread = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
export const coverOf = (b: Binding) => COVERS.find((c) => c.id === b.cover) ?? COVERS[spread(b.name) % 11];
export const foilOf = (b: Binding) => readable(b.foil ?? (luminance(b.color) > 0.36 ? '#5f3a20' : '#e2c587'), b.color, 2.6);
const gilt = (f: string) => `linear-gradient(128deg, ${mix(f, '#000000', 0.1)}, ${mix(f, '#ffffff', 0.34)} 22%, ${f} 40%, ${mix(f, '#000000', 0.16)} 62%, ${mix(f, '#ffffff', 0.26)} 80%, ${f})`;

/** The front of a diary: cloth, hinge, foil stamping and its name. It fills whatever box it is put in. */
export function CoverFace({ book, className }: { book: Binding; className?: string }) {
  const c = coverOf(book);
  const foil = foilOf(book);
  const stamped = useMemo(() => gilt(foil), [foil]);
  const name = book.name || 'Untitled';
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  const size = Math.min(14, 98 / Math.max(longest, 5), 39 / Math.sqrt(name.length)) * ((100 - 2 * c.title[2]) / 74);
  const [top, height, side] = c.title;
  const label = c.label;
  return (
    <span className={cx('cover-face', className)} style={{ '--c': book.color, '--f': foil } as CSSProperties}>
      {c.id === 'marbled' ? (
        <>
          <span className="stamp" style={{ background: mix(book.color, '#f7ecd6', 0.62), maskImage: 'none' }} />
          <span className="stamp" style={{ background: book.color, maskImage: artUrl('covers/marbled') }} />
          <span className="stamp" style={{ background: stamped, maskImage: artUrl('covers/marbled-2') }} />
          <span className="cover-corner top-0" /><span className="cover-corner bottom-0 -scale-y-100" /><span className="cover-quarter" />
        </>
      ) : <span className="stamp" style={{ background: stamped, maskImage: artUrl(`covers/${c.id}`) }} />}
      <span className="cover-hinge" />
      <span className={cx('cover-title', label && 'is-label')} style={{ top: `${top}%`, height: `${height}%`, left: `${side}%`, right: `${side}%`, fontSize: `${label ? Math.min(size, 9.6) : size}cqw`, backgroundImage: label ? undefined : stamped }}><span>{name}</span></span>
      {book.stickerId && <Sticker id={book.stickerId} alt="" size="" className="absolute right-[9%] bottom-[6%] w-[30%]" style={{ rotate: '-6deg' }} />}
    </span>
  );
}

/** A diary standing up, with its spine, its pages and its ribbon. Sizes come from --bw on a parent. */
export function StandingBook({ book, pages = 0, className }: { book: Binding; pages?: number; className?: string }) {
  const foil = foilOf(book);
  return (
    <span className={cx('standing', className)} style={{ '--c': book.color, '--f': foil, '--bd': `${Math.round(18 + Math.min(16, Math.sqrt(pages) * 3.2))}px` } as CSSProperties}>
      <span className="standing-shadow" />
      <span className="standing-back" />
      <span className="standing-pages" />
      <span className="standing-top" />
      <span className="standing-spine" aria-hidden><i /><b>{book.name}</b><i /></span>
      <span className="standing-front"><CoverFace book={book} /></span>
      {book.ribbon && <span className="standing-ribbon" style={{ background: book.ribbon }} />}
    </span>
  );
}
