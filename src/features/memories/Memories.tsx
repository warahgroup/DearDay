import { ArrowLeft, ChevronLeft, ChevronRight, Heart, Plus } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, cx, Empty, IconButton, Input, Segmented, Skeletons } from '@/components/ui';
import { moodName, MOODS } from '@/db/defaults';
import { useAll, useSettings } from '@/db/hooks';
import type { Media } from '@/db/types';
import { Lightbox, Thumb, VoiceCard } from '@/features/diary/Attachments';
import { MoodIcon } from '@/features/diary/Mood';
import { Sticker } from '@/features/stickers/library';
import { art } from '@/lib/artwork';
import { addDays, addMonths, daysBetween, fmtDate, fmtLong, fmtMonth, fmtMonthShort, fmtWeekdayShort, monthGrid, startOfMonth, today } from '@/lib/dates';
import { writingHabit } from '@/lib/streak';
import { CollectionSheet } from './AddToCollection';
import { MemorySheet } from './MemorySheet';
import { MomentCard } from './MomentCard';
import { dailyMoods, moments, onThisDay, summarise } from './summary';

type Tab = 'timeline' | 'recap' | 'photos' | 'voice' | 'moods' | 'collections';
const TABS: { id: Tab; label: string }[] = [{ id: 'timeline', label: 'Timeline' }, { id: 'recap', label: 'Look back' }, { id: 'photos', label: 'Photos' }, { id: 'voice', label: 'Voice' }, { id: 'moods', label: 'Moods' }, { id: 'collections', label: 'Collections' }];

function useSource() {
  const entries = useAll('entries');
  const events = useAll('events');
  const memories = useAll('memories');
  const media = useAll('media');
  const moods = useAll('moods');
  return useMemo(() => (entries && events && memories && media && moods ? { entries, events, memories, media, moods } : null), [entries, events, memories, media, moods]);
}
type Source = NonNullable<ReturnType<typeof useSource>>;

export function Memories() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'timeline';
  const src = useSource();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Link to="/diary" className="icon-btn -ml-2" aria-label="Back to Diary"><ArrowLeft size={20} /></Link><div><h1 className="text-[2.35rem] text-primary-ink md:text-[3.1rem]">Memories</h1><p className="aside text-lg">Days worth opening again</p></div></div>
        <Button onClick={() => setAdding(true)}><Heart size={18} />Keep a memory</Button>
      </header>
      <Segmented label="Memories" className="mb-7" value={tab} onChange={(t) => setParams(t === 'timeline' ? {} : { tab: t }, { replace: true })} options={TABS} />
      {!src ? <Skeletons n={4} /> : { timeline: <Timeline src={src} onAdd={() => setAdding(true)} />, recap: <Recap src={src} />, photos: <Photos src={src} />, voice: <Voice src={src} />, moods: <Moods src={src} />, collections: <Collections /> }[tab]}
      {adding && <MemorySheet onClose={() => setAdding(false)} />}
    </>
  );
}

function Timeline({ src, onAdd }: { src: Source; onAdd: () => void }) {
  const [filter, setFilter] = useState<'all' | 'favourites' | 'milestones'>('all');
  const [date, setDate] = useState('');
  const [count, setCount] = useState(30);
  const past = useMemo(() => onThisDay(src, today()), [src]);
  const first = [...src.entries.map((e) => e.date), ...src.memories.map((m) => m.date), ...src.events.map((e) => e.startDate)].sort()[0] ?? today();
  const all = useMemo(() => moments(src, first, today()), [src, first]);
  const list = date ? moments(src, date, date) : all.filter((m) => (filter === 'favourites' ? m.favorite : filter === 'milestones' ? m.kind && m.kind !== 'moment' : true));
  const shown = list.slice(0, count);
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-9 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {(['all', 'favourites', 'milestones'] as const).map((f) => <button key={f} type="button" className="chip" aria-pressed={!date && filter === f} onClick={() => { setFilter(f); setDate(''); }}>{{ all: 'Everything', favourites: 'Favourites', milestones: 'Milestones and life events' }[f]}</button>)}
          <label className="flex items-center gap-2 font-medium sm:ml-auto">Go to a day<Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className="!w-auto" /></label>
        </div>
        {date && <h2 className="rubric mb-4 min-w-0 flex-1">{fmtLong(date)}</h2>}
        {!shown.length ? <Empty picture={art('stems/sweetpea')} title={date ? 'Nothing was kept on this day' : 'Nothing here yet'} action={!date && <Button onClick={onAdd}>Keep a memory</Button>}>{date ? 'Try another day.' : 'Finished diary pages, past events and memories gather here.'}</Empty> : (
          <ol className="stitched grid grid-cols-1 gap-6">
            {shown.map((m, i) => (
              <li key={m.key} className="relative">
                {(i === 0 || shown[i - 1].date !== m.date) && <><span aria-hidden className="knot" /><h2 className="mb-2.5 text-[1.3rem] text-accent-ink italic">{fmtDate(m.date)}</h2></>}
                <MomentCard moment={m} />
              </li>
            ))}
          </ol>
        )}
        {list.length > count && <Button variant="line" className="mt-6 ml-6" onClick={() => setCount(count + 30)}>Show older</Button>}
      </section>
      <section className="max-xl:order-first">
        <h2 className="rubric mb-3 min-w-0 flex-1">On this day</h2>
        {!past.length ? <p className="text-muted">Pages from a week, a month and a year ago will come back to visit you here.</p> : <div className="grid grid-cols-1 gap-6">{past.map((p) => <div key={p.label}><h3 className="mb-2.5 text-[1.3rem] text-accent-ink italic">{p.label}</h3><div className="grid gap-3">{p.items.map((m) => <MomentCard key={m.key} moment={m} />)}</div></div>)}</div>}
      </section>
    </div>
  );
}

const WEEKDAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

function Recap({ src }: { src: Source }) {
  const [by, setBy] = useState<'month' | 'year'>('month');
  const [at, setAt] = useState(startOfMonth(today()));
  const from = by === 'month' ? at : `${at.slice(0, 4)}-01-01`;
  const to = by === 'month' ? addDays(addMonths(at, 1), -1) : `${at.slice(0, 4)}-12-31`;
  const s = useMemo(() => summarise(src, from, to), [src, from, to]);
  const habit = useMemo(() => writingHabit(src.entries, from, to), [src, from, to]);
  // A month still going is measured only up to today.
  const daysSoFar = to > today() ? daysBetween(from, today()) + 1 : Infinity;
  const go = (n: number) => setAt(addMonths(at, by === 'month' ? n : n * 12));
  const photos = src.media.filter((m) => m.kind === 'image' && m.date >= from && m.date <= to).slice(0, 8);
  const [open, setOpen] = useState<number | null>(null);
  const best = moments(src, from, to).filter((m) => m.favorite || (m.kind && m.kind !== 'moment'));
  const nothing = !s.pages && !s.photos && !s.voice && !s.events && !best.length && !s.moods.length;
  const line = (n: number, one: string, many: string) => n > 0 && <li key={one} className="flex items-baseline gap-4 border-b border-line py-2"><strong className="w-24 shrink-0 text-right font-heading text-[2.7rem] leading-none font-normal text-accent-ink">{n.toLocaleString()}</strong><span className="font-heading text-[1.35rem] text-primary-ink italic">{n === 1 ? one : many}</span></li>;
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <IconButton label="Earlier" onClick={() => go(-1)}><ChevronLeft size={20} /></IconButton>
        <h2 className="min-w-48 text-center text-[2.1rem] text-primary-ink">{by === 'month' ? fmtMonth(at) : at.slice(0, 4)}</h2>
        <IconButton label="Later" disabled={to >= today()} onClick={() => go(1)}><ChevronRight size={20} /></IconButton>
        <Segmented label="Length" className="ml-auto" value={by} onChange={setBy} options={[{ id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }]} />
      </div>
      {nothing ? <Empty picture={art('stems/moonflower')} title="A quiet stretch">Nothing was kept here. Try another {by}.</Empty> : (
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <ul>{[line(s.pages, 'page written', 'pages written'), line(s.words, 'word', 'words'), line(s.photos, 'photo kept', 'photos kept'), line(s.voice, 'voice note', 'voice notes'), line(s.events, 'event', 'events')]}</ul>
            {habit.days > 0 && (
              <div className="mt-9" data-testid="habit">
                <h3 className="mb-3 text-[1.4rem] text-primary-ink">Your writing habit</h3>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-3">
                  <p className="card p-4"><strong className="block font-heading text-[2.2rem] leading-none font-normal text-accent-ink">{habit.days}<span className="text-[1.2rem] text-muted"> / {Math.min(habit.span, daysSoFar)}</span></strong>days you wrote</p>
                  <p className="card p-4"><strong className="block font-heading text-[2.2rem] leading-none font-normal text-accent-ink">{habit.longest}</strong>{habit.longest === 1 ? 'day' : 'days'} in a row at most</p>
                  {habit.weekday !== null && <p className="card p-4"><strong className="block font-heading text-[1.7rem] leading-tight font-normal text-accent-ink">{WEEKDAYS[habit.weekday]}</strong>is when you write most</p>}
                </div>
              </div>
            )}
            {s.moods.length > 0 && <><h3 className="mt-9 mb-3 text-[1.4rem] text-primary-ink">How it felt</h3><MoodBars moods={s.moods} /></>}
            {s.tags.length > 0 && <><h3 className="mt-9 mb-2 text-[1.4rem] text-primary-ink">What you wrote about</h3><div className="flex flex-wrap gap-2">{s.tags.map((t) => <Link key={t} to={`/diary?tag=${encodeURIComponent(t)}`} className="chip">#{t}</Link>)}</div></>}
            {s.longest && s.longest.text && <><h3 className="mt-9 mb-2 text-[1.4rem] text-primary-ink">The longest page</h3><Link to={`/diary/${s.longest.id}`} className="block font-diary text-xl text-primary-ink underline underline-offset-4">{s.longest.title || fmtDate(s.longest.date)}</Link></>}
          </div>
          <div className="grid content-start gap-8">
            {photos.length > 0 && <div className="grid grid-cols-3 gap-4 pt-1 sm:grid-cols-4">{photos.map((m, i) => <button key={m.id} type="button" className="mounted" aria-label={`Open ${m.caption || m.name}`} onClick={() => setOpen(i)}><Thumb media={m} className="aspect-square" /></button>)}</div>}
            {best.length > 0 && <div><h3 className="mb-3 text-[1.4rem] text-primary-ink">Worth remembering</h3><div className="grid grid-cols-1 gap-3">{best.slice(0, 6).map((m) => <MomentCard key={m.key} moment={m} showDate />)}</div></div>}
          </div>
        </div>
      )}
      {open !== null && <Lightbox media={photos} index={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

const MOOD_COLOR: Record<string, string> = { great: '#f9d566', good: '#a3c46c', calm: '#93cbe2', tired: '#c3a6dd', low: '#8fa9cf', angry: '#f08a6b' };
function MoodBars({ moods }: { moods: { mood: string; count: number }[] }) {
  const max = Math.max(...moods.map((m) => m.count));
  return <ul className="grid gap-2">{moods.map((m) => <li key={m.mood} className="grid grid-cols-[34px_64px_minmax(0,1fr)] items-center gap-2"><MoodIcon mood={m.mood} size={32} /><span className="font-semibold">{moodName(m.mood)}</span><span className="flex items-center gap-2"><span className="h-4" style={{ borderRadius: '2px 9px 6px 2px', width: `${(m.count / max) * 80}%`, background: MOOD_COLOR[m.mood] }} /><span className="text-sm tabular-nums">{m.count} {m.count === 1 ? 'day' : 'days'}</span></span></li>)}</ul>;
}

function Moods({ src }: { src: Source }) {
  const { weekStart } = useSettings();
  const [month, setMonth] = useState(startOfMonth(today()));
  const all = useMemo(() => dailyMoods(src), [src]);
  const by = new Map(all.map((m) => [m.date, m.mood]));
  const grid = monthGrid(month, weekStart);
  const here = all.filter((m) => m.date.slice(0, 7) === month.slice(0, 7));
  const counts = MOODS.map((m) => ({ mood: m.id, count: here.filter((x) => x.mood === m.id).length })).filter((m) => m.count).sort((a, b) => b.count - a.count);
  const year = Array.from({ length: 12 }, (_, i) => addMonths(startOfMonth(today()), i - 11));
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
      <section>
        <div className="mb-3 flex items-center justify-between">
          <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={20} /></IconButton>
          <h2 className="text-[1.6rem] text-primary-ink">{fmtMonth(month)}</h2>
          <IconButton label="Next month" disabled={month >= startOfMonth(today())} onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={20} /></IconButton>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {grid.slice(0, 7).map((d) => <span key={d} className="aside">{fmtWeekdayShort(d)}</span>)}
          {grid.map((d) => {
            const inMonth = d.slice(0, 7) === month.slice(0, 7);
            const mood = by.get(d);
            return <Link key={d} to={`/calendar?view=day&date=${d}`} aria-label={`${fmtLong(d)}${mood ? `, ${moodName(mood)}` : ''}`} className={cx('grid aspect-square place-items-center border-b border-line', !inMonth && 'invisible')}>{mood ? <MoodIcon mood={mood} size={38} /> : <span className="font-heading text-lg text-muted">{Number(d.slice(8))}</span>}</Link>;
          })}
        </div>
      </section>
      <section className="grid content-start gap-8">
        <div><h2 className="rubric mb-3 min-w-0 flex-1">This month</h2>{counts.length ? <MoodBars moods={counts} /> : <p className="text-muted">No moods noted in {fmtMonth(month)}. You can set one on Home each day.</p>}</div>
        <div>
          <h2 className="rubric mb-3 min-w-0 flex-1">The past year</h2>
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Moods noted each month over the past year">
            {year.map((m) => {
              const days = all.filter((x) => x.date.slice(0, 7) === m.slice(0, 7));
              return <div key={m} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center"><div className="flex flex-col gap-px overflow-hidden rounded-[3px]" title={`${fmtMonth(m)}: ${days.length}`}>{MOODS.map((k) => { const n = days.filter((x) => x.mood === k.id).length; return n > 0 && <span key={k.id} style={{ height: n * 4.2, background: MOOD_COLOR[k.id] }} />; })}</div><span className="mt-1 truncate text-xs text-muted">{fmtMonthShort(m)}</span></div>;
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">{MOODS.map((m) => <span key={m.id} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: MOOD_COLOR[m.id] }} />{m.name}</span>)}</div>
        </div>
      </section>
    </div>
  );
}

const source = (m: Media) => ({ entry: `/diary/${m.ownerId}`, event: `/event/${m.ownerId}`, note: `/create/notebook?note=${m.ownerId}`, board: `/create/board/${m.ownerId}`, memory: '' })[m.ownerType];

function Photos({ src }: { src: Source }) {
  const photos = src.media.filter((m) => m.kind !== 'audio').sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const [open, setOpen] = useState<number | null>(null);
  const [count, setCount] = useState(60);
  if (!photos.length) return <Empty picture={art('stems/anemone')} title="No photos yet">Photos and videos from your pages, events and memories gather here.</Empty>;
  const months = [...new Set(photos.slice(0, count).map((m) => m.date.slice(0, 7)))];
  return (
    <>
      {months.map((mo) => (
        <section key={mo} className="mb-8">
          <h2 className="rubric mb-3 min-w-0 flex-1">{fmtMonth(`${mo}-01`)}</h2>
          <div className="grid grid-cols-2 gap-5 pt-1 sm:grid-cols-4 sm:gap-6 lg:grid-cols-5">{photos.slice(0, count).map((m, i) => m.date.startsWith(mo) && <button key={m.id} type="button" aria-label={`Open ${m.caption || m.name}`} onClick={() => setOpen(i)} className="mounted"><Thumb media={m} className="aspect-square" /></button>)}</div>
        </section>
      ))}
      {photos.length > count && <Button variant="line" onClick={() => setCount(count + 60)}>Show older</Button>}
      {open !== null && <Lightbox media={photos} index={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Voice({ src }: { src: Source }) {
  const voices = src.media.filter((m) => m.kind === 'audio').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!voices.length) return <Empty picture={art('stems/lily')} title="No voice notes yet" action={<Link to="/diary/new" className="btn btn-solid">Start a page</Link>}>Record one from Home or while writing a page.</Empty>;
  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{voices.map((m) => <div key={m.id}><VoiceCard media={m} edit /><p className="mt-1.5 flex justify-between px-1 text-sm text-muted"><span>{fmtDate(m.date)}</span>{source(m) && <Link to={source(m)} className="font-semibold text-primary-ink underline underline-offset-3">Open its page</Link>}</p></div>)}</div>;
}

function Collections() {
  const collections = useAll('collections');
  const [making, setMaking] = useState(false);
  return (
    <>
      <div className="grid grid-cols-2 gap-x-7 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
        {collections?.map((c) => (
          <Link key={c.id} to={`/memories/${c.id}`} className="keepsake" style={{ '--ink': c.color } as CSSProperties}>
            <span className="plate">
              {c.stickerId ? <Sticker id={c.stickerId} size="" className="size-full min-h-0 max-w-[110px] p-1" alt="" /> : <span />}
              <span className="max-w-full"><span className="name">{c.name}</span><span className="n">{c.items.length} kept</span></span>
            </span>
          </Link>
        ))}
        <button type="button" onClick={() => setMaking(true)} className="blank-keepsake"><span className="grid justify-items-center gap-2"><Plus size={24} strokeWidth={1.4} />New collection</span></button>
      </div>
      {making && <CollectionSheet onClose={() => setMaking(false)} />}
    </>
  );
}
