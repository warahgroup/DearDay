import { ChevronLeft, ChevronRight, PenLine, Plus, Sticker as StickerIcon, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Button, cx, Empty, IconButton, PageHead, Segmented, Skeletons } from '@/components/ui';
import { eventColor } from '@/db/defaults';
import { useAll, useSettings } from '@/db/hooks';
import { create, save } from '@/db/repo';
import { db } from '@/db/db';
import type { CalEvent, Entry, Mood, Task } from '@/db/types';
import { EntryCard } from '@/features/diary/EntryCard';
import { MoodIcon } from '@/features/diary/Mood';
import { TaskRow } from '@/features/plan/TaskRow';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { addDays, addMonths, daysBetween, fmtDay, fmtLong, fmtMonth, fmtMonthName, fmtTime, fmtWeekdayShort, monthGrid, relativeDay, startOfWeek, today } from '@/lib/dates';
import { art, monthFlower } from '@/lib/artwork';
import { expandEvents, occursOn, taskIsOn, type Occurrence } from '@/lib/recurrence';
import { EventSheet } from './EventSheet';

const count = (n: number, word: string) => `${n || 'No'} ${word}${n === 1 ? '' : 's'}`;

type View = 'month' | 'week' | 'day' | 'list';

export function Calendar() {
  const settings = useSettings();
  const events = useAll('events');
  const entries = useAll('entries') ?? [];
  const tasks = useAll('tasks') ?? [];
  const moods = useAll('moods') ?? [];
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState<{ date: string; time?: string } | null>(null);
  const view = (params.get('view') as View) || 'month';
  const date = params.get('date') ?? today();
  const show = (d: string, v: View = view) => setParams({ ...(v !== 'month' && { view: v }), date: d }, { replace: true });

  const [from, to] = useMemo<[string, string]>(() => {
    if (view === 'month') { const g = monthGrid(date, settings.weekStart); return [g[0], g[g.length - 1]]; }
    if (view === 'week') { const s = startOfWeek(date, settings.weekStart); return [s, addDays(s, 6)]; }
    if (view === 'list') return [date, addDays(date, 90)];
    return [date, date];
  }, [view, date, settings.weekStart]);
  const occ = useMemo(() => expandEvents(events ?? [], from, to), [events, from, to]);

  if (!events) return <Skeletons n={1} h={520} />;
  const step = (n: number) => show(view === 'month' ? addMonths(date, n) : addDays(date, n * (view === 'week' ? 7 : view === 'list' ? 30 : 1)));
  const heading = view === 'month' ? fmtMonth(date) : view === 'day' ? fmtLong(date) : view === 'list' ? `From ${fmtDay(date)}` : `${fmtDay(from)} to ${fmtDay(to)}`;
  const [flower, flowerName] = monthFlower(date);
  const data = { occ, entries, tasks, moods, stickers: settings.showCalendarStickers };

  return (
    <>
      <PageHead
        title={heading} picture={art(`stems/${flower}`)}
        sub={view === 'month' ? `${flowerName}, the flower of ${fmtMonthName(date)}` : undefined}
      >
        <div className="flex items-center">
          <IconButton label="Earlier" onClick={() => step(-1)}><ChevronLeft /></IconButton>
          <Button small variant="line" onClick={() => show(today())}>Today</Button>
          <IconButton label="Later" onClick={() => step(1)}><ChevronRight /></IconButton>
        </div>
        <div className="order-last w-full sm:order-none sm:w-auto"><Segmented label="Calendar view" value={view} onChange={(v) => show(date, v)} options={[{ id: 'month', label: 'Month' }, { id: 'week', label: 'Week' }, { id: 'day', label: 'Day' }, { id: 'list', label: 'List' }]} /></div>
        <Button className="ml-auto sm:ml-0" onClick={() => setAdding({ date })}><Plus size={18} />Event</Button>
      </PageHead>

      {view === 'month' && (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Month date={date} weekStart={settings.weekStart} look={settings.calendarStyle} {...data} onPick={show} onOpen={(d) => show(d, 'day')} />
          <DayPanel date={date} {...data} onAdd={() => setAdding({ date })} />
        </div>
      )}
      {view === 'week' && <TimeGrid days={Array.from({ length: 7 }, (_, i) => addDays(from, i))} occ={occ} onDay={(d) => show(d, 'day')} onSlot={(d, t) => setAdding({ date: d, time: t })} />}
      {view === 'day' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <TimeGrid days={[date]} occ={occ} onSlot={(d, t) => setAdding({ date: d, time: t })} />
          <DayPanel date={date} {...data} onAdd={() => setAdding({ date })} />
        </div>
      )}
      {view === 'list' && <EventList occ={occ} from={from} onAdd={() => setAdding({ date })} />}
      {adding && <EventSheet date={adding.date} time={adding.time} onClose={() => setAdding(null)} onSaved={(_id, on) => view !== 'list' && show(on)} />}
    </>
  );
}

interface DayData { occ: Occurrence[]; entries: Entry[]; tasks: Task[]; moods: Mood[]; stickers: boolean }
const eventLink = (o: Occurrence) => `/event/${o.event.id}${o.event.repeat ? `?on=${o.date}` : ''}`;
const tint = (e: CalEvent) => ({ '--ink': eventColor(e) }) as CSSProperties;

function Month({ date, weekStart, look, occ, entries, moods, stickers, onPick, onOpen }: DayData & { date: string; weekStart: 0 | 1; look: string; onPick: (d: string) => void; onOpen: (d: string) => void }) {
  const days = monthGrid(date, weekStart);
  const grid = useRef<HTMLDivElement>(null);
  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = addDays(date, by);
    onPick(next);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
  };
  return (
    <div>
      <div className="grid grid-cols-7">{days.slice(0, 7).map((d) => <span key={d} className="pb-1.5 text-center font-heading text-[1.06rem] text-muted italic sm:pl-2 sm:text-left">{fmtWeekdayShort(d)}</span>)}</div>
      <div ref={grid} role="grid" aria-label={fmtMonth(date)} onKeyDown={keys} className={cx('grid grid-cols-7', look === 'planner' && 'overflow-hidden rounded-card border border-border', look === 'blocks' && 'gap-1.5', look === 'minimal' && 'border-t border-border')}>
        {/* Each week is a row for screen readers; display: contents leaves the seven-column layout alone. */}
        {Array.from({ length: days.length / 7 }, (_, w) => <div key={w} role="row" className="contents">{days.slice(w * 7, w * 7 + 7).map((d, j) => {
          const i = w * 7 + j;
          const list = occ.filter((o) => occursOn(o, d));
          const pages = entries.filter((e) => e.date === d);
          const mood = moods.find((m) => m.id === d);
          const inside = d.startsWith(date.slice(0, 7));
          const isToday = d === today();
          const stuck = stickers ? (mood?.stickers[0] ?? null) : null;
          return (
            <div
              key={d} role="gridcell" data-day={d} tabIndex={d === date ? 0 : -1} aria-selected={d === date} aria-label={`${fmtLong(d)}. ${count(list.length, 'event')}, ${count(pages.length, 'diary page')}.`}
              onClick={() => onPick(d)} onDoubleClick={() => onOpen(d)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(d); }}
              className={cx(
                'day-cell', look === 'planner' && cx('border-border', i % 7 !== 6 && 'border-r', i < days.length - 7 && 'border-b'),
                look === 'minimal' && 'border-b border-border', look === 'blocks' && 'rounded-[3px] bg-wash',
              )}
            >
              <div className={cx('flex items-center justify-between', !inside && 'opacity-40')}>
                <span className={cx('day-num', isToday && 'today')}>{Number(d.slice(8))}</span>
                {mood?.mood ? <MoodIcon mood={mood.mood} size={25} /> : pages.length > 0 && <PenLine size={13} className="mr-1 text-primary-ink" aria-hidden />}
              </div>
              <div className={cx('mt-1 hidden gap-1 sm:grid', !inside && 'opacity-50')}>
                {list.slice(0, stuck ? 1 : 2).map((o) => (
                  <Link key={o.key} to={eventLink(o)} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="ink-event" style={tint(o.event)}>{o.event.title}</Link>
                ))}
                {list.length > (stuck ? 1 : 2) && <span className="px-1 text-xs font-semibold text-muted">{list.length - (stuck ? 1 : 2)} more</span>}
              </div>
              <div className="mt-0.5 flex justify-center gap-0.5 sm:hidden">{list.slice(0, 3).map((o) => <span key={o.key} className="size-1.5 rounded-full" style={{ background: eventColor(o.event) }} />)}</div>
              {stuck && <Sticker id={stuck} alt="" className="pointer-events-none absolute right-0.5 bottom-0.5 size-6 sm:size-11" size="" />}
            </div>
          );
        })}</div>)}
      </div>
    </div>
  );
}

async function setDayStickers(date: string, stickers: string[]) {
  const row = await db().moods.get(date);
  if (row) await save('moods', { ...row, deletedAt: null, stickers });
  else await create('moods', { id: date, mood: null, stickers });
}

function DayPanel({ date, occ, entries, tasks, moods, stickers, onAdd }: DayData & { date: string; onAdd: () => void }) {
  const [picking, setPicking] = useState(false);
  const list = occ.filter((o) => occursOn(o, date));
  const due = tasks.filter((t) => taskIsOn(t, date));
  const pages = entries.filter((e) => e.date === date);
  const stuck = moods.find((m) => m.id === date)?.stickers ?? [];
  return (
    <aside aria-label={fmtLong(date)} className="day-leaf">
      <div className="flex items-center gap-4">
        <span className="big tnum" aria-hidden>{Number(date.slice(8))}</span>
        <div className="min-w-0"><h2 className="truncate text-[1.5rem] text-primary-ink">{relativeDay(date)}</h2><p className="aside leading-tight">{fmtLong(date)}</p></div>
      </div>
      <div className="mt-4 grid grid-cols-1 border-t border-line">
        {list.map((o) => (
          <Link key={o.key} to={eventLink(o)} className="agenda !grid-cols-[62px_minmax(0,1fr)_auto]" style={tint(o.event)}>
            <span className="when">{o.startAt ? fmtTime(o.startAt) : 'all day'}</span>
            <span className="what min-w-0"><span className="block truncate font-semibold">{o.event.title}</span>{o.startAt && <span className="block text-sm text-muted">until {fmtTime(o.endAt!)}</span>}</span>
            {o.event.stickerId && <Sticker id={o.event.stickerId} size={36} alt="" />}
          </Link>
        ))}
        {due.map((t) => <TaskRow key={t.id} task={t} date={date} />)}
        {pages.length > 0 && <div className="grid gap-3 pt-4">{pages.map((e) => <EntryCard key={e.id} entry={e} showDate={false} />)}</div>}
        {list.length + due.length + pages.length === 0 && <p className="aside pt-3 text-lg">An open day.</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button small variant="line" onClick={onAdd}><Plus size={16} />Event</Button>
        <Link to={`/diary/new?date=${date}`} className="btn btn-line btn-sm"><PenLine size={15} />Write</Link>
      </div>
      {stickers && (
        <div className="mt-4 flex flex-wrap items-center gap-1 border-t border-border pt-3">
          {stuck.map((s, i) => (
            <button key={`${s}${i}`} type="button" aria-label="Remove sticker from this day" className="group relative" onClick={() => void setDayStickers(date, stuck.filter((_, j) => j !== i))}>
              <Sticker id={s} size={46} /><span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-button text-on-button opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"><X size={12} /></span>
            </button>
          ))}
          <Button small variant="ghost" onClick={() => setPicking(true)}><StickerIcon size={17} />Decorate this day</Button>
        </div>
      )}
      {picking && <StickerPicker onClose={() => setPicking(false)} onPick={(s) => void setDayStickers(date, [...stuck, s].slice(-5))} />}
    </aside>
  );
}

const HOUR = 52;

/** Side-by-side columns for events that overlap. */
function layout(list: Occurrence[], day: string) {
  const dayStart = new Date(`${day}T00:00`).getTime();
  const items = list.filter((o) => o.startAt && occursOn(o, day)).map((o) => {
    const top = Math.max(0, (Date.parse(o.startAt!) - dayStart) / 3_600_000);
    const bottom = Math.min(24, (Date.parse(o.endAt!) - dayStart) / 3_600_000);
    return { o, top, bottom: Math.max(top + 0.5, bottom), col: 0, cols: 1 };
  }).sort((a, b) => a.top - b.top || b.bottom - a.bottom);
  let group: typeof items = [];
  let end = -1;
  const close = () => { const n = Math.max(0, ...group.map((g) => g.col)) + 1; group.forEach((g) => { g.cols = n; }); group = []; };
  for (const it of items) {
    if (it.top >= end) { close(); end = -1; }
    const used = new Set(group.filter((g) => g.bottom > it.top).map((g) => g.col));
    while (used.has(it.col)) it.col++;
    group.push(it);
    end = Math.max(end, it.bottom);
  }
  close();
  return items;
}

function TimeGrid({ days, occ, onDay, onSlot }: { days: string[]; occ: Occurrence[]; onDay?: (d: string) => void; onSlot: (d: string, time: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const hour = days.includes(today()) ? new Date().getHours() - 2 : 7;
    box.current?.scrollTo({ top: Math.max(0, hour * HOUR) });
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0], days.length]);
  const cols = { gridTemplateColumns: `52px repeat(${days.length}, minmax(${days.length > 1 ? 92 : 0}px, 1fr))` };
  const allDay = days.map((d) => occ.filter((o) => !o.startAt && occursOn(o, d)));
  const label = (h: number) => new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).format(new Date(2000, 0, 1, h));
  return (
    <div ref={box} className="max-h-[72dvh] overflow-auto rounded-card border border-border">
      <div className="min-w-fit">
        <div className="sticky top-0 z-20 grid border-b border-border bg-page" style={cols}>
          <span className="sticky left-0 z-10 bg-page" />
          {days.map((d, i) => (
            <div key={d} className="min-w-0 border-l border-line p-1.5">
              {onDay && <button type="button" onClick={() => onDay(d)} className={cx('mx-auto mb-1 flex items-center gap-1.5 rounded-[3px] px-2 py-1 font-heading text-[1.06rem]', d === today() ? 'bg-wash-accent text-accent-ink' : 'hover:bg-wash')}>{fmtWeekdayShort(d)} <span className="tnum">{Number(d.slice(8))}</span></button>}
              <div className="grid gap-1">{allDay[i].map((o) => <Link key={o.key} to={eventLink(o)} className="ink-event" style={tint(o.event)}>{o.event.title}</Link>)}</div>
            </div>
          ))}
        </div>
        <div className="relative grid" style={{ ...cols, height: HOUR * 24 }}>
          <div className="sticky left-0 z-10 bg-page">{Array.from({ length: 23 }, (_, i) => <span key={i} className="tnum absolute right-2 -translate-y-1/2 text-xs whitespace-nowrap text-muted" style={{ top: (i + 1) * HOUR }}>{label(i + 1)}</span>)}</div>
          {days.map((d) => (
            <div
              key={d} className="relative border-l border-line" style={{ backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px)', backgroundSize: `100% ${HOUR}px` }}
              onClick={(e) => { if (e.target !== e.currentTarget) return; const h = (e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR; onSlot(d, `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 >= 0.5 ? '30' : '00'}`); }}
            >
              {d === today() && <span aria-hidden className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-accent" style={{ top: (now.getHours() + now.getMinutes() / 60) * HOUR }}><span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-accent" /></span>}
              {layout(occ, d).map(({ o, top, bottom, col, cols: n }) => (
                <Link key={o.key} to={eventLink(o)} className="time-event" style={{ ...tint(o.event), top: top * HOUR + 1, height: (bottom - top) * HOUR - 2, left: `calc(${(col / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` }}>
                  <span className="block truncate font-semibold">{o.event.title}</span>
                  {bottom - top >= 0.9 && <span className="tnum block truncate text-xs">{fmtTime(o.startAt!)}{o.event.location && `, ${o.event.location}`}</span>}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EventList({ occ, from, onAdd }: { occ: Occurrence[]; from: string; onAdd: () => void }) {
  const go = useNavigate();
  const upcoming = occ.filter((o) => o.date >= from || occursOn(o, from));
  const days = [...new Set(upcoming.map((o) => o.date))];
  if (!days.length) return <Empty picture={art(`stems/${monthFlower(from)[0]}`)} title="Three clear months" action={<Button onClick={onAdd}>Add an event</Button>}>Plan something to look forward to.</Empty>;
  return (
    <div className="max-w-[760px]">
      {days.map((d) => (
        <section key={d} className="grid grid-cols-[92px_minmax(0,1fr)] gap-4 border-t border-line py-4 first:border-0">
          <div><p className="font-heading text-xl text-primary-ink">{relativeDay(d)}</p><p className="aside">{daysBetween(today(), d) > 1 ? `in ${daysBetween(today(), d)} days` : fmtDay(d)}</p></div>
          <div className="grid gap-1.5">
            {upcoming.filter((o) => o.date === d).map((o) => (
              <button key={o.key} type="button" onClick={() => go(eventLink(o))} className="agenda w-full text-left" style={tint(o.event)}>
                <span className="when">{o.startAt ? fmtTime(o.startAt) : 'all day'}</span>
                <span className="what min-w-0"><span className="block truncate text-[1.06rem] font-semibold">{o.event.title}</span>{o.event.location && <span className="block truncate text-sm text-muted">{o.event.location}</span>}</span>
                {o.event.stickerId && <Sticker id={o.event.stickerId} size={40} alt="" />}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
