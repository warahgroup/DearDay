import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, type CSSProperties } from 'react';
import { db } from '@/db/db';
import { setSettings, useAll, useBlobUrl } from '@/db/hooks';
import { art } from '@/lib/artwork';
import { cx } from '@/components/ui';
import { FREE_ART, PREMIUM_PACKS, TRIM_ART } from './art';

/**
 * Sticker ids say where a sticker comes from:
 *   free:sun            the 30 free stickers
 *   trim:wax-seal        free tape, bows, labels and seals
 *   pack:monsoon:frog   built-in premium packs
 *   owner:<pack>:<id>   packs made in the owner's studio
 *   mine:<id>           stickers the person made
 */
export interface StickerInfo { id: string; name: string; category: string }
const built = new Map<string, { name: string; category: string; url: string }>();
const add = (id: string, file: string, s: { name: string; category: string }) => built.set(id, { name: s.name, category: s.category, url: art(`stickers/${file}`) ?? '' });
for (const s of FREE_ART) add(`free:${s.id}`, `free/${s.id}`, s);
for (const s of TRIM_ART) add(`trim:${s.id}`, `trim/${s.id}`, s);
for (const p of PREMIUM_PACKS) for (const s of p.stickers) add(`pack:${p.id}:${s.id}`, `${p.id}/${s.id}`, s);

export const FREE_STICKERS: StickerInfo[] = FREE_ART.map((s) => ({ id: `free:${s.id}`, name: s.name, category: s.category }));
export const TRIMMINGS: StickerInfo[] = TRIM_ART.map((s) => ({ id: `trim:${s.id}`, name: s.name, category: s.category }));

const builtIn = (id: string) => built.get(id);
/** Keeps the last few stickers used within reach. */
export const usedSticker = (id: string, recent: string[]) => void setSettings({ recentStickers: [id, ...recent.filter((x) => x !== id)].slice(0, 16) });
export const stickerUrl = (id: string) => builtIn(id)?.url ?? null;

interface Props { id: string; size?: number | string; className?: string; style?: CSSProperties; alt?: string }

export function Sticker({ id, size = 64, className, style, alt }: Props) {
  const b = builtIn(id);
  const box = { width: size, ...(size === '100%' ? { aspectRatio: '1' } : { height: size }), ...style };
  if (b) return <img src={b.url} loading="lazy" decoding="async" alt={alt ?? b.name} draggable={false} className={cx('select-none object-contain', className)} style={box} />;
  if (id.startsWith('mine:')) return <MineSticker id={id.slice(5)} className={className} style={box} alt={alt} />;
  return <OwnerSticker id={id} className={className} style={box} alt={alt} />;
}
function MineSticker({ id, className, style, alt }: Omit<Props, 'size'>) {
  const url = useBlobUrl(id);
  const name = useLiveQuery(async () => (await db().customStickers.get(id))?.name, [id]);
  if (!url) return <span role="img" aria-label={url === null ? 'Sticker not on this device yet' : 'Loading sticker'} className={cx('inline-block rounded-[3px] border border-dashed border-border', className)} style={style} />;
  return <img src={url} alt={alt ?? name ?? 'My sticker'} draggable={false} className={cx('select-none object-contain', className)} style={style} />;
}
function OwnerSticker({ id, className, style, alt }: Omit<Props, 'size'>) {
  const found = useLiveQuery(async () => {
    const [, packId, stickerId] = id.split(':');
    return (await db().packs.get(packId))?.stickers.find((s) => s.id === stickerId) ?? null;
  }, [id]);
  if (!found) return <span className={cx('inline-block', className)} style={style} />;
  return <img src={found.data} alt={alt ?? found.name} draggable={false} className={cx('select-none object-contain', className)} style={style} />;
}

export interface ShopPack { id: string; title: string; description: string; category: string; price: number; published: boolean; cover: string | null; stickers: StickerInfo[]; owned: boolean; builtIn: boolean }

/** Packs in the shop, with what this account owns. Entitlements come from the server and are cached for offline use. */
export function usePacks(): ShopPack[] | undefined {
  return useLiveQuery(async () => {
    const owned = new Set((await db().purchases.toArray()).map((p) => p.packId));
    const mine = await db().packs.toArray();
    return [
      ...PREMIUM_PACKS.map((p) => ({ ...p, price: 8900, published: true, cover: null, builtIn: true, owned: owned.has(p.id), stickers: p.stickers.map((s) => ({ id: `pack:${p.id}:${s.id}`, name: s.name, category: s.category })) })),
      ...mine.map((p) => ({ ...p, builtIn: false, owned: owned.has(p.id), stickers: p.stickers.map((s) => ({ id: `owner:${p.id}:${s.id}`, name: s.name, category: s.category })) })),
    ];
  }, []);
}

/** Every sticker this person may place. */
export function useMyStickers() {
  const packs = usePacks();
  const mine = useAll('customStickers');
  return useMemo(() => {
    const own: StickerInfo[] = (mine ?? []).map((s) => ({ id: `mine:${s.id}`, name: s.name, category: s.category }));
    const bought = (packs ?? []).filter((p) => p.owned);
    return { free: FREE_STICKERS, trim: TRIMMINGS, mine: own, bought, all: [...own, ...FREE_STICKERS, ...TRIMMINGS, ...bought.flatMap((p) => p.stickers)] };
  }, [packs, mine]);
}
export const rupees = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100);
