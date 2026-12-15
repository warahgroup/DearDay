import { Plus, Search, ShoppingBag, Star, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cx, Empty, IconButton, Input, Sheet } from '@/components/ui';
import { setSettings, useSettings } from '@/db/hooks';
import { art } from '@/lib/artwork';
import { Sticker, useMyStickers, usedSticker, type StickerInfo } from './library';

interface Group { id: string; label: string; stickers: StickerInfo[] }

/** Everything this person has, sorted into drawers: recent, favourites, their own collections, then the painted sets. */
export function useDrawers(): { groups: Group[]; all: StickerInfo[] } {
  const { all, mine, bought, free, trim } = useMyStickers();
  const { favoriteStickers, recentStickers = [] } = useSettings();
  const byId = new Map(all.map((s) => [s.id, s]));
  const find = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  const groups = [
    { id: 'recent', label: 'Recent', stickers: find(recentStickers) },
    { id: 'fav', label: 'Favourites', stickers: find(favoriteStickers) },
    ...[...new Set(mine.map((s) => s.category))].sort().map((c) => ({ id: `mine-${c}`, label: `My ${c.toLowerCase()}`, stickers: mine.filter((s) => s.category === c) })),
    ...bought.map((p) => ({ id: `pack-${p.id}`, label: p.title, stickers: p.stickers })),
    { id: 'free', label: 'DearDay classics', stickers: free },
    { id: 'trim', label: 'Tape, bows and labels', stickers: trim },
  ];
  return { groups: groups.filter((g) => g.stickers.length > 0), all };
}

function Tray({ onPick, head }: { onPick: (id: string) => void; head?: ReactNode }) {
  const { groups, all } = useDrawers();
  const { favoriteStickers, recentStickers = [] } = useSettings();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(false);
  // The recent row stays as it was when the tray opened, so nothing moves under a finger.
  const [firstRecent] = useState(recentStickers);
  const words = q.trim().toLowerCase();
  const shown: Group[] = words
    ? [{ id: 'found', label: 'Found', stickers: all.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(words)) }]
    : groups.filter((g) => tab === 'all' || g.id === tab).map((g) => (g.id === 'recent' ? { ...g, stickers: firstRecent.flatMap((id) => all.find((s) => s.id === id) ?? []).slice(0, tab === 'all' ? 8 : 16) } : g)).filter((g) => g.stickers.length);
  const toggle = (id: string) => void setSettings({ favoriteStickers: favoriteStickers.includes(id) ? favoriteStickers.filter((x) => x !== id) : [...favoriteStickers, id] });
  return (
    <>
      <div className="grid gap-2.5 pb-2.5">
        <div className="flex items-center gap-1.5">
          <label className="relative min-w-0 flex-1">
            <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <Input aria-label="Search stickers" placeholder="Search stickers" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
          </label>
          <IconButton label={editing ? 'Done choosing favourites' : 'Choose favourites'} aria-pressed={editing} onClick={() => setEditing(!editing)}><Star size={19} /></IconButton>
          {head}
        </div>
        <div role="tablist" aria-label="Sticker drawers" className="no-bar flex gap-1.5 overflow-x-auto">
          {[{ id: 'all', label: 'All' }, ...groups].map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id && !words} className="chip" onClick={() => { setTab(t.id); setQ(''); }}>{t.label}</button>)}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {editing && <p className="aside mb-2">Tap a sticker to keep it in your favourites, or to take it out.</p>}
        {shown.every((g) => !g.stickers.length) && <Empty picture={art('stickers/par-avion/envelope') ?? art('stickers/free/pencil')} title="Nothing by that name">Try another word, or look in another drawer.</Empty>}
        {shown.map((g) => (
          <section key={g.id} className="mb-5">
            {(tab === 'all' || words) && <h3 className="mb-1 font-heading text-[1.12rem] text-primary-ink">{g.label}</h3>}
            <div className="tray-grid">
              {g.stickers.map((s) => {
                const fav = favoriteStickers.includes(s.id);
                return (
                  <button key={s.id} type="button" title={s.name} aria-pressed={editing ? fav : undefined} className="sticker-btn" onClick={() => { if (editing) toggle(s.id); else { usedSticker(s.id, recentStickers); onPick(s.id); } }}>
                    <Sticker id={s.id} size="100%" />
                    {editing && <Star size={15} className={cx('absolute top-1 right-1', fav ? 'fill-accent text-accent' : 'text-muted')} />}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Link className="btn btn-line btn-sm" to="/create/stickers/new"><Plus size={16} />Make your own</Link>
          <Link className="btn btn-ghost btn-sm" to="/shop"><ShoppingBag size={16} />Sticker shop</Link>
        </div>
      </div>
    </>
  );
}

/** Choose one sticker in a dialog. */
export function StickerPicker({ onPick, onClose, title = 'Stickers', children }: { onPick: (id: string) => void; onClose: () => void; title?: string; children?: ReactNode }) {
  return <Sheet title={title} onClose={onClose} width={620} bare><div className="tray h-[min(66dvh,620px)] px-5"><Tray onPick={(id) => { onPick(id); onClose(); }} /></div>{children && <div className="px-5 pb-5">{children}</div>}</Sheet>;
}

/** An open tray beside the page. It stays open while stickers are placed, and never covers the writing. */
export function StickerDock({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div ref={ref} role="dialog" aria-label="Stickers" className="tray px-4 pt-3 sm:px-8 sm:pt-6">
      <Tray onPick={onPick} head={<IconButton label="Close stickers" onClick={onClose}><X size={20} /></IconButton>} />
    </div>
  );
}
