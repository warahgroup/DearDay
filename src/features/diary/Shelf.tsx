import { BookPlus, MoreHorizontal, Pencil, PenLine, Printer, Trash2 } from 'lucide-react';
import { useState, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { choose } from '@/app/ui';
import { PrintPages } from './PrintPage';
import { Button, cx, Field, IconButton, Input, Menu, MenuItem, Sheet } from '@/components/ui';
import { create, patch, remove } from '@/db/repo';
import type { Book, Entry } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { relativeDay } from '@/lib/dates';
import { CLOTHS, coverOf, COVERS, CoverFace, FOILS, foilOf, LOOSE, RIBBONS, StandingBook, type Binding } from './book/covers';
import { takeFromShelf } from './book/OpenBook';

export const inOrder = (books: Book[]) => [...books].sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));

/** Opens a diary from wherever its cover is on the screen. */
export function useOpenBook() {
  const go = useNavigate();
  return (id: string) => (e: MouseEvent<HTMLElement>) => {
    const front = e.currentTarget.querySelector('.standing-front, .cover-face');
    if (front) takeFromShelf(front.getBoundingClientRect());
    void go(`/diary/book/${id}`);
  };
}

export function Shelf({ books, entries }: { books: Book[]; entries: Entry[] }) {
  const [edit, setEdit] = useState<Book | 'new' | null>(null);
  const [printing, setPrinting] = useState<{ title: string; list: Entry[] } | null>(null);
  const open = useOpenBook();
  const loose = entries.filter((e) => !e.bookId || !books.some((b) => b.id === e.bookId));
  const drop = async (b: Book) => {
    const inside = entries.filter((e) => e.bookId === b.id);
    const answer = await choose({ title: `Remove “${b.name}”?`, confirm: 'Remove', choices: [{ id: 'keep', label: 'Remove the diary, keep its pages', hint: `${inside.length} ${inside.length === 1 ? 'page moves' : 'pages move'} to Loose pages.` }] });
    if (!answer) return;
    await Promise.all(inside.map((e) => patch('entries', e.id, { bookId: null })));
    await remove('books', b.id);
  };
  const about = (list: Entry[]) => {
    const latest = list.reduce((m, e) => (e.date > m ? e.date : m), '');
    return <>{list.length === 0 ? 'Empty for now' : `${list.length} ${list.length === 1 ? 'page' : 'pages'}`}{latest && <span className="block truncate text-muted">{relativeDay(latest)}</span>}</>;
  };
  const bay = (id: string, b: Binding, list: Entry[], options?: Book) => (
    <li key={id} className="shelf-bay-wrap">
      <div className="shelf-bay">
        <button type="button" className="shelf-book" onClick={open(id)}><span className="sr-only">Open </span><StandingBook book={b} pages={list.length} /></button>
        <span className="ledge" aria-hidden />
      </div>
      <div className="flex items-start justify-between gap-1 px-2 pt-2 pb-1 pl-4">
        <p className="min-w-0 text-[0.97rem] leading-snug">{about(list)}</p>
        {options && (
          <Menu up trigger={(p) => <IconButton small label={`Options for ${b.name}`} className="-mt-1 -mr-1 shrink-0" {...p}><MoreHorizontal size={18} /></IconButton>}>
            {(close) => (
              <>
                <Link role="menuitem" className="menu-item" to={`/diary/new?book=${id}`}><PenLine size={17} />Write in it</Link>
                <MenuItem icon={<Pencil size={17} />} onClick={() => { close(); setEdit(options); }}>Change its cover</MenuItem>
                {list.length > 0 && <MenuItem icon={<Printer size={17} />} onClick={() => { close(); setPrinting({ title: b.name, list: list.filter((e) => !e.isDraft) }); }}>Print or save as PDF</MenuItem>}
                <MenuItem danger icon={<Trash2 size={17} />} onClick={() => { close(); void drop(options); }}>Remove diary</MenuItem>
              </>
            )}
          </Menu>
        )}
      </div>
    </li>
  );
  return (
    <>
      <div className="bookcase">
        <ul className="bookcase-grid">
          {inOrder(books).map((b) => bay(b.id, b, entries.filter((e) => e.bookId === b.id), b))}
          {loose.length > 0 && bay('loose', LOOSE, loose)}
          <li className="shelf-bay-wrap">
            <div className="shelf-bay">
              <button type="button" onClick={() => setEdit('new')} className="new-book"><BookPlus size={26} strokeWidth={1.4} />New diary</button>
              <span className="ledge" aria-hidden />
            </div>
          </li>
        </ul>
      </div>
      {printing && <PrintPages entries={printing.list} title={printing.title} onDone={() => setPrinting(null)} />}
      {edit && <BookSheet book={edit === 'new' ? null : edit} order={books.length} onClose={() => setEdit(null)} />}
    </>
  );
}

const IDEAS: [string, string, string][] = [
  ['Travel Journal', 'compass', '#1f5a5e'], ['Memories', 'laurel', '#6f2a35'], ['Personal Thoughts', 'moon', '#1f3350'],
  ['Gratitude Journal', 'sunburst', '#c08a35'], ['Special Moments', 'rose', '#e3b5ac'], ['Letters', 'swallows', '#a9bcc2'],
];

/** Binding a diary: its name, its cloth, what is stamped on it, and its ribbon. */
export function BookMaker({ value, onChange, ideas }: { value: Binding; onChange: (b: Binding) => void; ideas?: boolean }) {
  const [picking, setPicking] = useState(false);
  const set = (c: Partial<Binding>) => onChange({ ...value, ...c });
  const label = 'mb-2 font-heading text-lg text-primary-ink';
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-[190px_minmax(0,1fr)]">
      <div className="relative mx-auto w-[clamp(130px,44vw,180px)] self-start sm:sticky sm:top-0 sm:w-full">
        <div className="relative aspect-[360/520] drop-shadow-[0_10px_14px_rgb(40_20_5/0.35)]"><CoverFace book={{ ...value, name: value.name || 'Your diary' }} /></div>
        {value.ribbon && <span className="absolute -bottom-4 left-[18%] h-5 w-2.5" style={{ background: value.ribbon, clipPath: 'polygon(0 0,100% 0,100% 100%,50% 75%,0 100%)' }} />}
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-5">
        <Field label="Name">{(id) => <Input id={id} required maxLength={40} value={value.name} placeholder="Travel, gratitude, letters…" onChange={(e) => set({ name: e.target.value })} />}</Field>
        {ideas && (
          <div className="flex flex-wrap gap-1.5" aria-label="Ideas for a diary">
            {IDEAS.map(([name, cover, color]) => <button key={name} type="button" className="chip" aria-pressed={value.name === name} onClick={() => set({ name, cover, color, foil: null })}>{name}</button>)}
          </div>
        )}
        <div>
          <p className={label}>Cover</p>
          <div className="no-bar -mx-1.5 flex gap-2.5 overflow-x-auto p-1.5" role="group" aria-label="Cover design">
            {COVERS.map((c) => {
              const on = coverOf(value).id === c.id;
              return (
                <button key={c.id} type="button" aria-pressed={on} aria-label={c.name} title={c.name} onClick={() => set({ cover: c.id })} className={cx('relative aspect-[360/520] w-[66px] shrink-0 rounded-[3px] transition-transform duration-150 active:scale-95', on && 'outline-2 outline-offset-2 outline-primary-ink')}>
                  <CoverFace book={{ ...value, cover: c.id, name: ' ', stickerId: null }} />
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <p className={label}>Cloth</p>
          <div className="grid grid-cols-8 gap-2">
            {CLOTHS.map(([name, hex]) => <button key={hex} type="button" aria-label={name} title={name} aria-pressed={value.color === hex} onClick={() => set({ color: hex })} className="cloth-chip" style={{ '--c': hex } as CSSProperties} />)}
          </div>
          <label className="mt-3 flex items-center gap-2.5 text-[0.97rem]">
            <span className="cloth-chip relative !w-12 overflow-hidden" aria-pressed={!CLOTHS.some(([, hex]) => hex === value.color)} style={{ '--c': value.color } as CSSProperties}><input type="color" value={value.color} onChange={(e) => set({ color: e.target.value })} className="absolute -inset-3 size-20 cursor-pointer opacity-0" /></span>
            Or dye it any colour you like
          </label>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className={label}>Lettering</p>
            <div className="flex flex-wrap gap-2">
              {FOILS.map(([name, hex]) => <button key={hex} type="button" aria-label={name} title={name} aria-pressed={(value.foil ?? '') === hex || (!value.foil && foilOf(value) === hex)} onClick={() => set({ foil: hex })} className="cloth-chip !w-9 !rounded-full" style={{ '--c': hex, backgroundImage: 'linear-gradient(130deg, rgb(255 255 255 / .55), transparent 45%, rgb(0 0 0 / .2))' } as CSSProperties} />)}
            </div>
          </div>
          <div>
            <p className={label}>Ribbon</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="chip min-h-9" aria-pressed={!value.ribbon} onClick={() => set({ ribbon: null })}>None</button>
              {RIBBONS.map((hex) => <button key={hex} type="button" aria-label={`Ribbon ${hex}`} aria-pressed={value.ribbon === hex} onClick={() => set({ ribbon: hex })} className="cloth-chip !w-4" style={{ '--c': hex } as CSSProperties} />)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {value.stickerId && <Sticker id={value.stickerId} size={52} />}
          <Button variant="line" onClick={() => setPicking(true)}>{value.stickerId ? 'Change sticker' : 'Put a sticker on it'}</Button>
          {value.stickerId && <Button variant="ghost" onClick={() => set({ stickerId: null })}>Take it off</Button>}
        </div>
      </div>
      {picking && <StickerPicker onPick={(stickerId) => { set({ stickerId }); setPicking(false); }} onClose={() => setPicking(false)} />}
    </div>
  );
}

function BookSheet({ book, order, onClose }: { book: Book | null; order: number; onClose: () => void }) {
  const [v, setV] = useState<Binding>(book ? { name: book.name, color: book.color, stickerId: book.stickerId, cover: coverOf(book).id, foil: book.foil ?? null, ribbon: book.ribbon ?? null } : { name: '', color: '#1f5a5e', stickerId: null, cover: 'swallows', foil: null, ribbon: RIBBONS[0] });
  const submit = async () => {
    const next = { ...v, name: v.name.trim() };
    if (book) await patch('books', book.id, next); else await create('books', { ...next, order });
    onClose();
  };
  return (
    <Sheet title={book ? 'Rebind this diary' : 'Make a new diary'} onClose={onClose} width={720}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (v.name.trim()) void submit(); }}>
        <BookMaker value={v} onChange={setV} ideas={!book} />
        <div className="sheet-foot"><Button type="submit" disabled={!v.name.trim()}>{book ? 'Save' : 'Put it on the shelf'}</Button></div>
      </form>
    </Sheet>
  );
}
