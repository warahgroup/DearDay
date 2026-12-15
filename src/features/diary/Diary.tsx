import { ChevronLeft, ChevronRight, Images, PenLine, Search, Star, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, cx, Empty, IconButton, Input, PageHead, Segmented, Skeletons } from '@/components/ui';
import { MOODS } from '@/db/defaults';
import { useAll, useSettings } from '@/db/hooks';
import type { Entry } from '@/db/types';
import { art, monthFlower } from '@/lib/artwork';
import { addMonths, fmtLong, fmtMonth, fmtWeekdayShort, monthGrid, relativeDay, startOfMonth, today } from '@/lib/dates';
import { EntryCard } from './EntryCard';
import { MoodIcon } from './Mood';
import { Shelf } from './Shelf';

type View = 'timeline' | 'shelf' | 'calendar';
const newestFirst = (a: Entry, b: Entry) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

export function Diary() {
  const entries = useAll('entries');
  const books = useAll('books');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const view = (params.get('view') as View) || (['mood', 'tag', 'book', 'fav'].some((k) => params.has(k)) ? 'timeline' : 'shelf');
  const mood = params.get('mood');
  const tag = params.get('tag');
  const bookId = params.get('book');
  const fav = params.get('fav') === '1';
  const set = (k: string, v: string | null) => setParams((p) => { if (v) p.set(k, v); else p.delete(k); return p; }, { replace: true });

  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (entries ?? []).filter((e) => {
      if (mood && e.mood !== mood) return false;
      if (tag && !e.tags.includes(tag)) return false;
      if (bookId && e.bookId !== bookId) return false;
      if (fav && !e.isFavorite) return false;
      const hay = `${e.title} ${e.text} ${e.tags.join(' ')} ${fmtLong(e.date)}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    }).sort(newestFirst);
  }, [entries, q, mood, tag, bookId, fav]);

  const tags = useMemo(() => {
    const n = new Map<string, number>();
    entries?.forEach((e) => e.tags.forEach((t) => n.set(t, (n.get(t) ?? 0) + 1)));
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t]) => t);
  }, [entries]);
  const book = books?.find((b) => b.id === bookId);
  const recent = [...entries ?? []].sort(newestFirst).slice(0, 3);
  const filtering = !!(q || mood || tag || fav);

  if (!entries || !books) return <Skeletons n={4} h={120} />;
  return (
    <>
      <PageHead title={book ? book.name : 'Your bookshelf'} sub={entries.length ? `${entries.length} ${entries.length === 1 ? 'page' : 'pages'} kept so far` : 'Take a diary from the shelf and begin'}>
        <Link to="/memories" className="btn btn-line"><Images size={18} />Memories</Link>
        <Link to={`/diary/new${bookId ? `?book=${bookId}` : ''}`} className="btn btn-solid"><PenLine size={18} />Write</Link>
      </PageHead>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Diary view" value={view} onChange={(v) => { setParams(v === 'shelf' ? {} : (p) => { p.set('view', v); return p; }, { replace: true }); }} options={[{ id: 'shelf', label: 'Bookshelf' }, { id: 'timeline', label: 'Timeline' }, { id: 'calendar', label: 'By date' }]} />
        {view !== 'shelf' && (
          <label className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <Input type="search" aria-label="Search your diary" placeholder="Search your diary" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
          </label>
        )}
      </div>
      {view !== 'shelf' && entries.length > 0 && (
        <div className="no-bar -mx-4 mb-6 flex items-center gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {book && <button type="button" className="chip" onClick={() => set('book', null)}>{book.name}<X size={14} /></button>}
          <button type="button" className="chip" aria-pressed={fav} onClick={() => set('fav', fav ? null : '1')}><Star size={15} />Favourites</button>
          {MOODS.map((m) => <button key={m.id} type="button" className="chip pl-1.5" aria-pressed={mood === m.id} onClick={() => set('mood', mood === m.id ? null : m.id)}><MoodIcon mood={m.id} size={26} />{m.name}</button>)}
          {[...new Set([...(tag ? [tag] : []), ...tags])].map((t) => <button key={t} type="button" className="chip" aria-pressed={tag === t} onClick={() => set('tag', tag === t ? null : t)}>#{t}</button>)}
        </div>
      )}

      {view === 'shelf' ? (
        <>
          <Shelf books={books} entries={entries} />
          {recent.length > 0 && (
            <section className="mt-12">
              <h2 className="rubric mb-4">Recently written</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{recent.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
            </section>
          )}
        </>
      ) : entries.length === 0 ? (
          <Empty picture={art(`stems/${monthFlower(today())[0]}`)} title="Your first page is waiting" action={<Link to="/diary/new" className="btn btn-solid">Write the first page</Link>}>
            It can be one line. What is something small you want to remember about today?
          </Empty>
        ) : view === 'calendar' ? <ByDate entries={shown} />
        : shown.length === 0 ? <Empty title="No pages match" action={filtering && <Button variant="line" onClick={() => { setQ(''); setParams(bookId ? { view: 'timeline', book: bookId } : { view: 'timeline' }); }}>Clear filters</Button>}>{filtering ? 'Try fewer filters or another word.' : 'This book is empty. Write in it, or move a page here from its details.'}</Empty>
        : <Timeline entries={shown} />}
    </>
  );
}

function Timeline({ entries }: { entries: Entry[] }) {
  const [limit, setLimit] = useState(40);
  const days = useMemo(() => {
    const m = new Map<string, Entry[]>();
    entries.slice(0, limit).forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return [...m];
  }, [entries, limit]);
  let month = '';
  return (
    <div className="max-w-[820px]">
      {days.map(([date, list]) => {
        const label = fmtMonth(date);
        const head = label !== month;
        month = label;
        return (
          <section key={date}>
            {head && <h2 className="mt-2 mb-4 text-2xl">{label}</h2>}
            <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-4 pb-6 sm:grid-cols-[72px_minmax(0,1fr)]">
              <div className="pt-2 text-center">
                <p className="tnum font-heading text-3xl leading-none text-primary-ink">{Number(date.slice(8))}</p>
                <p className="mt-1 text-sm text-muted">{date >= today() || list.length === 0 ? relativeDay(date) : fmtWeekdayShort(date)}</p>
              </div>
              <div className="grid gap-3">{list.map((e) => <EntryCard key={e.id} entry={e} showDate={false} />)}</div>
            </div>
          </section>
        );
      })}
      {entries.length > limit && <Button variant="line" className="mx-auto flex" onClick={() => setLimit(limit + 40)}>Show older pages</Button>}
    </div>
  );
}

function ByDate({ entries }: { entries: Entry[] }) {
  const { weekStart } = useSettings();
  const [month, setMonth] = useState(startOfMonth(today()));
  const [day, setDay] = useState(today());
  const on = entries.filter((e) => e.date === day);
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="rubric min-w-0 flex-1">{fmtMonth(month)}</h2>
          <div><IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></IconButton><IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></IconButton></div>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {monthGrid(month, weekStart).slice(0, 7).map((d) => <span key={d} className="pb-1 text-center text-sm text-muted">{fmtWeekdayShort(d)}</span>)}
          {monthGrid(month, weekStart).map((d) => {
            const list = entries.filter((e) => e.date === d);
            const m = list.find((e) => e.mood)?.mood;
            return (
              <button key={d} type="button" aria-label={`${fmtLong(d)}, ${list.length} pages`} aria-pressed={day === d} onClick={() => setDay(d)} className={cx('tnum relative grid aspect-square place-items-center rounded-[3px] text-sm font-semibold', !d.startsWith(month.slice(0, 7)) && 'opacity-35', day === d ? 'outline-2 outline-primary-ink' : 'hover:bg-wash', list.length > 0 && 'bg-wash-primary')}>
                {m ? <MoodIcon mood={m} size={34} /> : Number(d.slice(8))}
                {list.length > 1 && <span className="absolute right-1 bottom-0.5 text-xs">{list.length}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <h2 className="rubric mb-3 min-w-0 flex-1">{fmtLong(day)}</h2>
        <div className="grid gap-3">{on.map((e) => <EntryCard key={e.id} entry={e} showDate={false} />)}</div>
        {on.length === 0 && <p className="text-muted">No pages on this day.</p>}
        <Link to={`/diary/new?date=${day}`} className="btn btn-line mt-4"><PenLine size={17} />Write for this day</Link>
      </div>
    </div>
  );
}
