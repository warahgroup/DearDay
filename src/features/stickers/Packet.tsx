import type { CSSProperties } from 'react';
import { artUrl } from '@/lib/artwork';
import { cx } from '@/components/ui';
import { rupees, Sticker, type ShopPack } from './library';

/** How each packet is printed: its card, its ink, the pattern behind the window and the stickers that show through. */
const PRINT: Record<string, { card: string; tint: string; pattern: string; show: string[]; line: string }> = {
  monsoon: { card: '#2f5d66', tint: '#d3e0dc', pattern: 'ocean', show: ['umbrella', 'frog', 'paper-boat', 'lotus', 'gumboots'], line: 'for wet afternoons' },
  'night-sky': { card: '#262c4d', tint: '#3b4370', pattern: 'elegant', show: ['telescope', 'planet', 'owl', 'tent', 'comet'], line: 'for late conversations' },
  'slow-sunday': { card: '#8d4b32', tint: '#f0dcc2', pattern: 'marigold', show: ['cat-nap', 'record', 'teapot', 'croissant', 'armchair'], line: 'for staying in' },
  'pressed-garden': { card: '#4c6247', tint: '#eee6cd', pattern: 'botanical', show: ['poppy', 'lavender', 'anemone', 'fern', 'cosmos'], line: 'from a summer border' },
  'par-avion': { card: '#3a4f6b', tint: '#f1e7d0', pattern: 'neutral', show: ['hot-air-balloon', 'swallow', 'stamp-swallow', 'compass', 'steamer'], line: 'for letters home' },
};
const PLAIN = [{ card: '#5b3a5e', tint: '#eadfe4', pattern: 'lavender' }, { card: '#7a3441', tint: '#f2dcd3', pattern: 'rose' }, { card: '#37462f', tint: '#e6e6cf', pattern: 'sage' }];
const printOf = (p: ShopPack) => PRINT[p.id] ?? { ...PLAIN[[...p.id].reduce((n, c) => n + c.charCodeAt(0), 0) % PLAIN.length], show: [], line: p.category.toLowerCase() };
/** Where the five stickers sit in the window: left, top, size (per cent) and turn. */
const PLACES: [number, number, number, number][] = [[23, 21, 54, -3], [1, 1, 37, -11], [63, 4, 35, 9], [1, 63, 37, 7], [38, 68, 31, -6]];

/** A packet of stickers the way a stationery shop hangs them: printed card on top, a window, and a price label. */
export function Packet({ pack: p, className, price = true }: { pack: ShopPack; className?: string; price?: boolean }) {
  const look = printOf(p);
  const shown = look.show.length ? look.show.map((id) => `pack:${p.id}:${id}`) : p.stickers.slice(0, 5).map((s) => s.id);
  return (
    <span className={cx('packet', className)} style={{ '--card': look.card, '--tint': look.tint } as CSSProperties}>
      <span className="packet-card">
        <span className="packet-hole" aria-hidden />
        <span className="packet-title">{p.title}</span>
        <span className="packet-line">{look.line}</span>
      </span>
      <span className={cx('packet-window', p.id === 'par-avion' && 'airmail')}>
        <span className="packet-print" style={{ maskImage: artUrl(`endpapers/${look.pattern}`) }} />
        {p.cover ? <img src={p.cover} alt="" className="absolute inset-[12%] size-[76%] object-contain" /> : shown.map((id, i) => {
          const [x, y, w, r] = PLACES[i];
          return <Sticker key={id} id={id} size="" alt="" className="absolute" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${w}%`, rotate: `${r}deg` }} />;
        })}
        <span className="packet-shine" aria-hidden />
      </span>
      {price && <span className={cx('packet-price', p.owned && 'owned')}>{p.owned ? 'Yours' : rupees(p.price)}</span>}
    </span>
  );
}
