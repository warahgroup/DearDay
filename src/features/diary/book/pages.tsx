import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarHeart, FolderHeart, MoreHorizontal, PenLine, Printer, Star, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMotif } from '@/app/ThemeRoot';
import { IconButton, Menu, MenuItem, Ornament } from '@/components/ui';
import { db } from '@/db/db';
import { useProfile, useSettings } from '@/db/hooks';
import { alive, patch } from '@/db/repo';
import type { CalEvent, Entry, Media } from '@/db/types';
import { AddToCollection } from '@/features/memories/AddToCollection';
import { Sticker } from '@/features/stickers/library';
import { art, monthFlower } from '@/lib/artwork';
import { fmtDate, fmtLong, today } from '@/lib/dates';
import { deleteEntry } from '../entryActions';
import { PrintPage } from '../PrintPage';
import type { Binding } from './covers';
import { EntryFlow, PAD, RULE, writingStyle, type Geo } from './flow';

export interface Row { label: string; sub?: string; to: number }
export type P =
  | { k: 'end' | 'title' | 'write' | 'blank' }
  | { k: 'contents'; rows: Row[]; first: boolean }
  | { k: 'entry'; e: Entry; i: number; n: number };

interface SheetProps { p: P; index: number; side: 'left' | 'right'; geo: Geo; book: Binding; bookId: string | null; entries: Entry[]; media: Map<string, Media[]> | undefined; jump: (i: number) => void }

/** One side of one leaf. */
export function Sheet(props: SheetProps) {
  const { p, side } = props;
  switch (p.k) {
    case 'end': return <div className="pg endpaper" data-side={side} />;
    case 'blank': return <div className="pg" data-side={side} />;
    case 'title': return <TitlePage {...props} />;
    case 'contents': return <Contents {...props} p={p} />;
    case 'write': return <WritePage {...props} />;
    case 'entry': return <EntrySheet {...props} p={p} />;
  }
}

function TitlePage({ book, side, entries, geo }: SheetProps) {
  const { name } = useProfile();
  const motif = useMotif();
  const years = [entries[0]?.date, entries.at(-1)?.date].filter(Boolean) as string[];
  return (
    <div className="pg" data-side={side}>
      <div className="absolute inset-[24px] border border-border" /><div className="absolute inset-[29px] border border-line" />
      <div className="absolute inset-0 grid place-content-center justify-items-center text-center">
        <div className="relative grid aspect-square place-items-center" style={{ width: Math.min(geo.w - 76, 430) }}>
          <img src={motif.wreath} alt="" className="absolute inset-0 size-full" />
          <div className="px-[25%]"><h1 className="leading-[1.04] text-balance text-primary-ink" style={{ fontSize: `${Math.min(2.5, 13 / Math.max(5, ...book.name.split(/\s+/).map((w) => w.length)))}rem` }}>{book.name}</h1><Ornament className="mx-auto mt-4" width={92} /></div>
        </div>
        <p className="aside mt-5 text-xl">kept by</p>
        <p className="font-diary text-[2rem] leading-tight">{name}</p>
        {years[0] && <p className="mt-4 font-heading text-muted">{fmtDate(years[0])}{years[1] !== years[0] && ` to ${fmtDate(years[1])}`}</p>}
      </div>
    </div>
  );
}

function Contents({ p, index, side, jump }: SheetProps & { p: Extract<P, { k: 'contents' }> }) {
  return (
    <div className="pg" data-side={side}>
      <div className="pg-window" style={{ bottom: PAD.bottom }}>
        {p.first && <><h2 className="text-center text-[2rem] leading-[44px] text-primary-ink">Contents</h2><Ornament className="mx-auto mt-2 mb-6" width={120} /></>}
        <ol>
          {p.rows.map((r) => (
            <li key={r.to} className="h-8">
              <button type="button" className="flex w-full items-baseline gap-2 text-left leading-8 hover:text-accent-ink" onClick={() => jump(r.to)}>
                {r.sub && <span className="w-[6.6rem] shrink-0 truncate font-heading text-muted italic">{r.sub}</span>}
                <span className="truncate font-heading text-[1.16rem]">{r.label}</span>
                <span aria-hidden className="min-w-4 flex-1 translate-y-[-4px] border-b-2 border-dotted border-border" />
                <span className="tnum font-heading">{r.to - 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="pg-foot"><span className="num">{index - 1}</span></div>
    </div>
  );
}

function WritePage({ side, geo, bookId }: SheetProps) {
  const settings = useSettings();
  const [flower, name] = monthFlower(today());
  return (
    <div className="pg" data-side={side} data-paper={settings.paper} style={writingStyle({ font: null }, settings.fonts)}>
      <div className="pg-rules" style={{ height: geo.lines * RULE }} />
      <div className="pg-window" style={{ height: geo.lines * RULE }}>
        <p className="h-8 font-heading text-[1.06rem] leading-8 text-accent-ink italic">{fmtLong(today())}</p>
        <p className="ink mt-8 text-muted">Dear day,</p>
        <Link to={`/diary/new${bookId ? `?book=${bookId}` : ''}`} className="btn btn-solid mt-8"><PenLine size={18} />Write today’s page</Link>
        <p className="mt-8 max-w-[26ch] font-heading text-[1.15rem] leading-8 text-muted italic">One line is enough. What would you like to remember?</p>
      </div>
      <figure className="absolute right-8 bottom-12 w-40 text-center"><img src={art(`stems/${flower}`)} alt="" className="mx-auto h-52 object-contain" style={{ rotate: '7deg' }} /><figcaption className="aside mt-1">{name}</figcaption></figure>
    </div>
  );
}

const EMPTY: Media[] = [];
function EntrySheet({ p, index, side, geo, book, media }: SheetProps & { p: Extract<P, { k: 'entry' }> }) {
  const settings = useSettings();
  const { e, i, n } = p;
  const room = geo.lines * RULE;
  const mine = media?.get(e.id) ?? EMPTY;
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  useLayoutEffect(() => { if (ref.current) setLeft(room * (i + 1) - ref.current.offsetHeight); }, [e.updatedAt, room, i, mine]);
  const stuck = e.stickers.filter((s) => Math.max(0, Math.min(n - 1, Math.floor((s.y + (s.size * geo.w) / 2 - PAD.top) / room))) === i);
  const tags = i === n - 1 && left > RULE * 2.5;
  // A flower of the month is pressed into the space the writing left over. Never where there are words or stickers.
  const free = left - (tags ? RULE * 2 : 0) - 10;
  const flower = i === n - 1 && free > 190 && !stuck.length ? monthFlower(e.date)[0] : null;
  return (
    <div className="pg" data-side={side} data-paper={e.paper ?? settings.paper} style={writingStyle(e, settings.fonts)}>
      <div className="pg-frame" data-border={e.border ?? settings.border} />
      <div className="pg-rules" style={{ height: room }} />
      <p className="pg-head">{i ? e.title || 'Untitled page' : book.name}</p>
      {flower && (
        <div className="pointer-events-none absolute" style={{ right: 34, bottom: PAD.bottom + (tags ? RULE * 2 : 2), height: Math.min(free, 270), rotate: `${e.id.charCodeAt(0) % 2 ? 6 : -5}deg` }}>
          <img src={art(`stems/${flower}`)} alt="" className="h-full max-w-[13rem] object-contain object-right-bottom" />
          <span className="tape bottom-[16%] left-1/2 !w-14 -translate-x-1/2 -rotate-6" />
        </div>
      )}
      <div className="pg-window" style={{ height: room + (i < n - 1 ? 3 : 0) }}>
        <div ref={ref} className="flow-root" style={{ marginTop: -i * room }}><EntryFlow entry={e} media={mine} geo={geo} /></div>
      </div>
      {tags && <PageTags entry={e} />}
      {stuck.map((s) => <Sticker key={s.key} id={s.stickerId} size={s.size * geo.w} className="pointer-events-none absolute z-10" style={{ left: s.x * geo.w, top: s.y - i * room, rotate: `${s.rotation}deg` }} />)}
      <PageFoot entry={e} number={index - 1} />
    </div>
  );
}

function PageTags({ entry }: { entry: Entry }) {
  const events = useLiveQuery(async () => {
    const links = alive(await db().links.where('entryId').equals(entry.id).toArray());
    const found = await db().events.bulkGet(links.map((l) => l.eventId));
    return found.flatMap((x, i) => (x && !x.deletedAt ? [{ ...(x as CalEvent), on: links[i].occurrenceDate }] : []));
  }, [entry.id]) ?? [];
  if (!entry.tags.length && !events.length) return null;
  return (
    <p className="absolute right-[43px] left-[43px] z-11 flex h-9 items-center gap-1.5 overflow-hidden" style={{ bottom: PAD.bottom + 5 }}>
      {events.map((x) => <Link key={x.id} to={`/event/${x.id}${x.on ? `?on=${x.on}` : ''}`} className="chip min-h-8 min-w-0 bg-page"><CalendarHeart size={15} className="shrink-0" /><span className="truncate">{x.title}</span></Link>)}
      {entry.tags.map((t) => <Link key={t} to={`/diary?view=timeline&tag=${encodeURIComponent(t)}`} className="tag hover:text-accent-ink">{t}</Link>)}
    </p>
  );
}

function PageFoot({ entry, number }: { entry: Entry; number: number }) {
  const [collect, setCollect] = useState(false);
  const [printing, setPrinting] = useState(false);
  return (
    <div className="pg-foot">
      <Link to={`/diary/${entry.id}/edit`} className="btn btn-ghost btn-sm"><PenLine size={15} />Edit</Link>
      <span className="num">{number}</span>
      <IconButton small label={entry.isFavorite ? 'Remove from favourites' : 'Add to favourites'} aria-pressed={entry.isFavorite} onClick={() => void patch('entries', entry.id, { isFavorite: !entry.isFavorite })}><Star size={17} className={entry.isFavorite ? 'fill-accent text-accent' : ''} /></IconButton>
      <Menu up trigger={(t) => <IconButton small label="More" {...t}><MoreHorizontal size={18} /></IconButton>}>
        {(close) => (
          <>
            <MenuItem icon={<FolderHeart size={18} />} onClick={() => { close(); setCollect(true); }}>Add to a collection</MenuItem>
            <MenuItem icon={<Printer size={18} />} onClick={() => { close(); setPrinting(true); }}>Print or save as PDF</MenuItem>
            <MenuItem danger icon={<Trash2 size={18} />} onClick={() => { close(); void deleteEntry(entry.id); }}>Delete page</MenuItem>
          </>
        )}
      </Menu>
      {collect && <AddToCollection item={{ type: 'entry', id: entry.id }} onClose={() => setCollect(false)} />}
      {printing && <PrintPage entry={entry} onDone={() => setPrinting(false)} />}
    </div>
  );
}
