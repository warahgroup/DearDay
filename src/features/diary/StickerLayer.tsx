import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TransformBox } from '@/components/TransformBox';
import type { PlacedSticker } from '@/db/types';
import { Sticker } from '@/features/stickers/library';

/** Stickers sit above the writing. Sizes follow the page width, so a page looks the same on a phone. */
export function StickerLayer({ stickers, onChange }: { stickers: PlacedSticker[]; onChange?: (s: PlacedSticker[], done: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const read = () => setWidth(el.clientWidth);
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!onChange) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setSelected(null); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [onChange]);

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-10">
      {width > 0 && stickers.map((s) => {
        const px = s.size * width;
        const box = { x: s.x * width, y: s.y, w: px, h: px, r: s.rotation };
        if (!onChange) return <Sticker key={s.key} id={s.stickerId} size={px} className="absolute" style={{ left: box.x, top: box.y, rotate: `${s.rotation}deg` }} />;
        return (
          <TransformBox
            key={s.key} box={box} uniform min={28} label="Sticker" selected={selected === s.key} onSelect={() => setSelected(s.key)}
            onDelete={() => onChange(stickers.filter((x) => x.key !== s.key), true)}
            onChange={(b, done) => onChange(stickers.map((x) => (x.key !== s.key ? x : {
              ...x, size: Math.min(0.9, b.w / width), rotation: b.r, y: Math.max(-b.w * 0.4, b.y),
              x: Math.min(1 - (b.w / width) * 0.4, Math.max((-b.w / width) * 0.6, b.x / width)),
            })), done)}
          >
            <Sticker id={s.stickerId} size="100%" />
          </TransformBox>
        );
      })}
    </div>
  );
}
/** Room a page needs so stickers near the bottom are never cut off. */
export const stickerDepth = (stickers: PlacedSticker[], width = 700) => stickers.reduce((m, s) => Math.max(m, s.y + s.size * width), 0);
