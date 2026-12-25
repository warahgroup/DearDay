import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowLeftRight, ArrowUp, Bell, CalendarPlus, Eye, EyeOff, Heart, Lightbulb, ListPlus, Mic, PenLine, Scissors, SlidersHorizontal } from 'lucide-react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMotif } from '@/app/ThemeRoot';
import { Button, cx, Field, IconButton, Input, Sheet, Skeletons } from '@/components/ui';
import { db } from '@/db/db';
import { eventColor, HOME_SECTIONS } from '@/db/defaults';
import { setSettings, useAll, useProfile, useSettings } from '@/db/hooks';
import { create, save } from '@/db/repo';
import type { HomeSection } from '@/db/types';
import { EventSheet } from '@/features/calendar/EventSheet';
import { Thumb } from '@/features/diary/Attachments';
import { CoverFace } from '@/features/diary/book/covers';
import { EntryCard } from '@/features/diary/EntryCard';
import { MoodPicker } from '@/features/diary/Mood';
import { newEntry } from '@/features/diary/NewEntry';
import { inOrder, useOpenBook } from '@/features/diary/Shelf';
import { VoiceRecorder } from '@/features/diary/VoiceRecorder';
import { MemorySheet } from '@/features/memories/MemorySheet';
import { nextAt } from '@/features/plan/Plan';
import { TaskRow } from '@/features/plan/TaskRow';
import { ReminderSheet, TaskSheet } from '@/features/plan/TaskSheet';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { assistantNotes, isCelebration } from '@/lib/assistant';
import { promptFor } from '@/lib/prompts';
import { isDemo } from '@/backend';
import { download, exportAll } from '@/lib/backup';
import { markExported, needsBackup, snoozeNudge } from '@/lib/keep';
import { toast, toastError } from '@/app/ui';
import { writingStreak } from '@/lib/streak';
import { addDays, fmtLong, fmtTime, localDateOf, relativeDay, today } from '@/lib/dates';
import { expandEvents, isOverdue, occursOn, taskDoneOn, taskIsOn } from '@/lib/recurrence';

type Adding = 'event' | 'task' | 'reminder' | 'memory' | 'voice' | null;

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function Home() {
  const s = useSettings();
  const { name } = useProfile();
  const [adding, setAdding] = useState<Adding>(null);
  const [arrange, setArrange] = useState(false);
  const go = useNavigate();
  const close = () => setAdding(null);
  const render = (side: 'left' | 'right') => s.homeSections.filter((x) => x.side === side && !x.hidden).map((x) => <div key={x.id}>{section(x.id, setAdding)}</div>);

  const { corner } = useMotif();
  return (
    <div className="spread">
      <div className="relative grid content-start gap-10">
        <img src={corner} alt="" className="corner-top min-[1180px]:hidden" />
        <header className="flex items-start gap-3 max-[1179px]:pr-20">
          <div className="min-w-0 flex-1">
            <p className="font-heading text-lg text-accent-ink italic">{fmtLong(today())}</p>
            <h1 className="mt-1 text-[2.5rem] break-words text-primary-ink md:text-[3.2rem]">{greeting()}, {name}</h1>
            <p className="mt-3 max-w-[44ch] font-diary text-[length:var(--diary-size)] leading-snug">{s.welcomeMessage || 'A new page, all yours.'}</p>
          </div>
          {s.showHomeSticker && <Sticker id={s.homeSticker} alt="" size="" className="size-24 shrink-0 max-[1179px]:hidden" style={{ rotate: '5deg' }} />}
        </header>
        <DeskDiary />
        {isDemo && <BackupNudge />}
        {render('left')}
      </div>
      <div className="flex flex-col gap-10">
        {render('right')}
        <Button variant="ghost" className="self-start text-muted" onClick={() => setArrange(true)}><SlidersHorizontal size={17} />Arrange this page</Button>
        <img src={corner} alt="" className="corner-foot max-[1179px]:!hidden" />
      </div>

      {adding === 'event' && <EventSheet onClose={close} />}
      {adding === 'task' && <TaskSheet onClose={close} />}
      {adding === 'reminder' && <ReminderSheet onClose={close} />}
      {adding === 'memory' && <MemorySheet onClose={close} />}
      {adding === 'voice' && <VoiceRecorder onClose={close} owner={async () => ({ type: 'entry', id: (await newEntry({ title: 'Voice note', isDraft: false })).id, date: today() })} onSaved={(m) => void go(`/diary/${m.ownerId}`)} />}
      {arrange && <Arrange sections={s.homeSections} onClose={() => setArrange(false)} />}
    </div>
  );
}

/** The diary being kept at the moment: the one last written in, or the first on the shelf. */
function DeskDiary() {
  const books = useAll('books');
  const entries = useAll('entries');
  const open = useOpenBook();
  if (!books || !entries) return <Skeletons n={1} h={190} />;
  const last = entries.filter((e) => books.some((b) => b.id === e.bookId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const book = books.find((b) => b.id === last?.bookId) ?? inOrder(books)[0];
  if (!book) return <Link to="/diary" className="btn btn-solid justify-self-start">Make your first diary</Link>;
  const mine = entries.filter((e) => e.bookId === book.id);
  const todays = mine.find((e) => e.date === today());
  const streak = writingStreak(entries, today());
  return (
    <section className="desk-diary" aria-label="Your diary">
      <button type="button" aria-label={`Open ${book.name}`} onClick={open(book.id)}><CoverFace book={book} /></button>
      <div className="min-w-0">
        <h2 className="truncate text-[1.75rem] text-primary-ink">{book.name}</h2>
        <p className="aside mt-0.5">{mine.length ? `${mine.length} ${mine.length === 1 ? 'page' : 'pages'} kept` : 'Every page is still blank'}{streak.days > 1 && <span data-testid="streak">{`, ${streak.days} days in a row`}</span>}</p>
        <p className="mt-2 leading-snug">{todays ? <>You wrote <span className="font-semibold">{todays.title || 'a page'}</span> today.</> : streak.days > 0 ? `Write today to keep your ${streak.days}-day run going.` : 'Today’s page is waiting for you.'}</p>
        {!todays && <p className="mt-2 font-diary text-[1.2rem] leading-snug text-primary-ink" data-testid="home-prompt">“{promptFor(today())}”</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {todays ? <Link to={`/diary/${todays.id}/edit`} className="btn btn-solid btn-sm"><PenLine size={16} />Keep writing</Link> : <>
            <Link to={`/diary/new?book=${book.id}`} className="btn btn-solid btn-sm"><PenLine size={16} />Write today’s page</Link>
            <Link to={`/diary/new?book=${book.id}&prompt=0`} className="btn btn-line btn-sm">Answer this question</Link>
          </>}
          <Link to="/diary" className="btn btn-ghost btn-sm">All diaries</Link>
        </div>
      </div>
    </section>
  );
}

/** This demo keeps pages only in the browser, so it reminds the person to save a copy now and then. */
function BackupNudge() {
  const entries = useAll('entries');
  const [, redraw] = useState(0);
  const [busy, setBusy] = useState(false);
  const pages = (entries ?? []).filter((e) => !e.isDraft).length;
  if (!entries || !needsBackup(pages)) return null;
  const save = async () => {
    setBusy(true);
    try {
      const { blob } = await exportAll(true, () => {});
      download(blob, `dearday-${today()}.json`);
      markExported();
      toast('Saved a copy. Keep the file somewhere private.');
      redraw((n) => n + 1);
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <section className="slip" data-testid="backup-nudge">
      <span className="tape -top-2.5 left-1/2 -translate-x-1/2 -rotate-2" />
      <h2 className="font-heading text-[1.2rem] text-primary-ink">Keep a copy of your diary</h2>
      <p className="mt-1 leading-snug">Your {pages} pages live only in this browser. Clearing it would erase them, so save a copy to your device.</p>
      <div className="mt-2 -ml-3 flex flex-wrap gap-1">
        <Button small variant="ghost" busy={busy} onClick={() => void save()}>Save a copy now</Button>
        <button type="button" className="btn btn-sm text-muted" onClick={() => { snoozeNudge(); redraw((n) => n + 1); }}>Remind me next week</button>
      </div>
    </section>
  );
}

function section(id: string, add: (a: Adding) => void): ReactNode {
  switch (id) {
    case 'mood': return <MoodToday />;
    case 'quick': return <Quick add={add} />;
    case 'notes': return <MarginNotes />;
    case 'recent': return <Recent />;
    case 'today': return <TodayPlan add={add} />;
    case 'checklist': return <Checklist />;
    case 'upcoming': return <Upcoming />;
    case 'photos': return <Photos />;
    case 'ideas': return <Ideas />;
  }
}

const Head = ({ title, to, link }: { title: string; to?: string; link?: string }) => (
  <div className="mb-3 flex items-baseline gap-3"><h2 className="rubric min-w-0 flex-1">{title}</h2>{to && <Link to={to} className="font-heading text-[1.06rem] text-muted italic underline-offset-4 hover:text-accent-ink hover:underline">{link}</Link>}</div>
);

function MoodToday() {
  const row = useLiveQuery(() => db().moods.get(today()), []);
  const set = async (mood: string | null) => {
    if (row) await save('moods', { ...row, mood, deletedAt: null });
    else await create('moods', { id: today(), mood, stickers: [] });
  };
  return <section><Head title="How are you today?" to="/memories?tab=moods" link="Mood history" /><MoodPicker value={row?.mood ?? null} onChange={(m) => void set(m)} size={50} /></section>;
}

function Quick({ add }: { add: (a: Adding) => void }) {
  const items: [string, ReactNode, (() => void) | string][] = [
    ['Write', <PenLine key="i" />, '/diary/new'], ['Event', <CalendarPlus key="i" />, () => add('event')], ['Task', <ListPlus key="i" />, () => add('task')],
    ['Reminder', <Bell key="i" />, () => add('reminder')], ['Voice note', <Mic key="i" />, () => add('voice')], ['Memory', <Heart key="i" />, () => add('memory')], ['Brainstorm', <Lightbulb key="i" />, '/create'], ['Sticker', <Scissors key="i" />, '/create/stickers/new'],
  ];
  return (
    <section aria-label="Quick actions" className="tool-grid">
      {items.map(([label, icon, act]) => typeof act === 'string' ? <Link key={label} to={act} className="tool-tile">{icon}{label}</Link> : <button key={label} type="button" className="tool-tile" onClick={act}>{icon}{label}</button>)}
    </section>
  );
}

/** The rule-based assistant. It points things out; only the person acts on them. */
function MarginNotes() {
  const events = useAll('events');
  const tasks = useAll('tasks');
  const reminders = useAll('reminders');
  const entries = useAll('entries');
  const links = useAll('links');
  const [hidden, setHidden] = useState<string[]>(() => JSON.parse(sessionStorage.getItem('dearday.notes') ?? '[]'));
  if (!events || !tasks || !reminders || !entries || !links) return null;
  const notes = assistantNotes({ events, tasks, reminders, entries, links }).filter((n) => !hidden.includes(n.id)).slice(0, 3);
  if (!notes.length) return null;
  const hide = (id: string) => { const next = [...hidden, id]; setHidden(next); sessionStorage.setItem('dearday.notes', JSON.stringify(next)); };
  return (
    <section className="slip">
      <span className="tape -top-2.5 left-1/2 -translate-x-1/2 rotate-2" />
      <h2 className="sr-only">Margin notes</h2>
      <ul className="divide-y divide-border">
        {notes.map((n) => (
          <li key={n.id} className="py-2.5">
            <p className="font-diary text-[1.15rem] leading-snug">{n.text}</p>
            <div className="mt-0.5 -ml-3 flex gap-1">{n.action && <Link to={n.action.to} className="btn btn-ghost btn-sm">{n.action.label}</Link>}<button type="button" className="btn btn-sm text-muted" onClick={() => hide(n.id)}>Not now</button></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Recent() {
  const entries = useAll('entries');
  if (!entries) return <Skeletons n={2} />;
  const recent = [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 2);
  const fav = entries.filter((e) => e.isFavorite && !recent.includes(e)).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (
    <section>
      <Head title="Recent pages" to="/diary" link="Open diary" />
      {recent.length === 0 ? (
        <p className="text-muted">The pages you write will gather here.</p>
      ) : <div className="grid gap-3">{recent.map((e) => <EntryCard key={e.id} entry={e} />)}{fav && <Link to={`/diary/${fav.id}`} className="aside mt-1 truncate text-lg hover:text-accent-ink">A favourite: {fav.title || 'Untitled page'}</Link>}</div>}
    </section>
  );
}

function TodayPlan({ add }: { add: (a: Adding) => void }) {
  const events = useAll('events');
  const tasks = useAll('tasks');
  const reminders = useAll('reminders');
  if (!events || !tasks || !reminders) return <Skeletons n={2} h={60} />;
  const d = today();
  const occ = expandEvents(events, d, d).filter((o) => occursOn(o, d));
  const due = tasks.filter((t) => !t.repeat && !t.doneAt && (taskIsOn(t, d) || isOverdue(t, d)));
  const doneToday = tasks.filter((t) => !t.repeat && t.doneAt && localDateOf(t.doneAt) === d && t.dueDate === d);
  const alerts = reminders.filter((r) => !r.doneAt).map((r) => ({ r, at: nextAt(r) })).filter((x) => localDateOf(x.at) === d).sort((a, b) => a.at.localeCompare(b.at));
  return (
    <section>
      <Head title="Today" to="/plan" link="All tasks" />
      {occ.length + due.length + alerts.length + doneToday.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 "><p className="flex-1 basis-48 text-muted">Nothing planned. Leave it open, or add something.</p><Button small variant="line" onClick={() => add('event')}>Add an event</Button></div>
      ) : (
        <div className="grid">
          {occ.map((o) => (
            <Link key={o.key} to={`/event/${o.event.id}${o.event.repeat ? `?on=${o.date}` : ''}`} className="agenda" style={{ '--ink': eventColor(o.event) } as CSSProperties}>
              <span className="when">{o.startAt ? fmtTime(o.startAt) : 'all day'}</span>
              <span className="what min-w-0">
                <span className="block truncate text-[1.06rem] font-semibold">{o.event.title}</span>
                {isCelebration(o.event) ? <span className="block text-sm text-muted">{o.event.category === 'birthday' ? 'Birthday' : 'Anniversary'} today</span>
                  : (o.startAt || o.event.location) && <span className="block truncate text-sm text-muted">{[o.startAt && `until ${fmtTime(o.endAt!)}`, o.event.location].filter(Boolean).join(', ')}</span>}
              </span>
              {(o.event.stickerId || isCelebration(o.event)) && <Sticker id={o.event.stickerId ?? 'free:cake'} size={40} alt="" />}
            </Link>
          ))}
          {alerts.map(({ r, at }) => <Link key={r.id} to="/plan?tab=reminders" className="agenda"><span className="when">{fmtTime(at)}</span><span className="what min-w-0 truncate text-[1.06rem]">{r.title}</span><Bell size={17} className="mr-2 text-accent-ink" aria-label="Reminder" /></Link>)}
          {(due.length > 0 || doneToday.length > 0) && <div className="pt-1">{[...due, ...doneToday].map((t) => <TaskRow key={t.id} task={t} />)}</div>}
        </div>
      )}
    </section>
  );
}

function Checklist() {
  const tasks = useAll('tasks') ?? [];
  const list = tasks.filter((t) => t.repeat && taskIsOn(t, today()));
  const done = list.filter((t) => taskDoneOn(t, today())).length;
  return (
    <section>
      <Head title="Daily checklist" to="/plan?tab=routines" link={list.length ? `${done} of ${list.length} done` : 'Add a routine'} />
      {list.length ? <div className="divide-y divide-line">{list.map((t) => <TaskRow key={t.id} task={t} />)}</div> : <p className="text-muted">Add the things you like to do every day, and tick them off here.</p>}
    </section>
  );
}

function Upcoming() {
  const events = useAll('events');
  if (!events) return null;
  const next = expandEvents(events, addDays(today(), 1), addDays(today(), 60)).filter((o) => o.date > today()).slice(0, 4);
  return (
    <section>
      <Head title="Coming up" to="/calendar" link="Open calendar" />
      {next.length === 0 ? <p className="text-muted">Nothing in the next two months.</p> : (
        <ul>
          {next.map((o) => (
            <li key={o.key}><Link to={`/event/${o.event.id}${o.event.repeat ? `?on=${o.date}` : ''}`} className="agenda" style={{ '--ink': eventColor(o.event) } as CSSProperties}><span className="when">{relativeDay(o.date)}</span><span className="what min-w-0 truncate text-[1.06rem] font-medium">{o.event.title}</span>{o.event.stickerId ? <Sticker id={o.event.stickerId} size={36} alt="" /> : <span className="text-sm text-muted">{o.startAt && fmtTime(o.startAt)}</span>}</Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Photos() {
  const media = useAll('media');
  const photos = (media ?? []).filter((m) => m.kind === 'image' && (m.ownerType === 'entry' || m.ownerType === 'memory' || m.ownerType === 'event')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  if (!photos.length) return null;
  return (
    <section>
      <Head title="Recent photos" to="/memories?tab=photos" link="All photos" />
      <div className="flex gap-3 pt-2">
        {photos.map((m, i) => <Link key={m.id} aria-label={m.caption || m.name} to={m.ownerType === 'entry' ? `/diary/${m.ownerId}` : m.ownerType === 'event' ? `/event/${m.ownerId}` : '/memories'} className="polaroid min-w-0 flex-1 transition-transform hover:-translate-y-1" style={{ rotate: `${[-3, 2, -1.5, 3][i]}deg`, maxWidth: 150 }}><Thumb media={m} className="aspect-square" /></Link>)}
      </div>
    </section>
  );
}

function Ideas() {
  const notes = useAll('notes') ?? [];
  const boards = useAll('boards') ?? [];
  const list = [...notes.map((n) => ({ id: n.id, title: n.title, at: n.updatedAt, to: `/create/notebook?note=${n.id}`, kind: 'Note' })), ...boards.map((b) => ({ id: b.id, title: b.title, at: b.updatedAt, to: `/create/board/${b.id}`, kind: { canvas: 'Canvas', moodboard: 'Moodboard', mindmap: 'Mind map' }[b.kind] }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
  if (!list.length) return null;
  return <section><Head title="Recent ideas" to="/create" link="Open Create" /><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{list.map((x, i) => <Link key={x.id} to={x.to} className="scrap" style={{ rotate: `${[-1, 0.8, -0.6][i]}deg` }}><span className="block truncate font-heading text-lg text-primary-ink">{x.title || 'Untitled'}</span><span className="aside">{x.kind}</span></Link>)}</div></section>;
}

function Arrange({ sections, onClose }: { sections: HomeSection[]; onClose: () => void }) {
  const s = useSettings();
  const [message, setMessage] = useState(s.welcomeMessage);
  const [picking, setPicking] = useState(false);
  const set = (homeSections: HomeSection[]) => void setSettings({ homeSections });
  const move = (x: HomeSection, by: number) => {
    const same = sections.filter((y) => y.side === x.side);
    const other = same[same.indexOf(x) + by];
    if (!other) return;
    set(sections.map((y) => (y === x ? other : y === other ? x : y)));
  };
  const change = (x: HomeSection, c: Partial<HomeSection>) => set(sections.map((y) => (y === x ? { ...y, ...c } : y)));
  return (
    <Sheet title="Arrange Home" onClose={() => { if (message !== s.welcomeMessage) void setSettings({ welcomeMessage: message.trim() }); onClose(); }} width={560}>
      <div className="grid gap-5">
        <div className="flex items-end gap-3">
          <button type="button" aria-label="Change the Home sticker" className="grid size-[68px] shrink-0 place-items-center rounded-card bg-wash active:scale-95" onClick={() => setPicking(true)}><Sticker id={s.homeSticker} size={56} alt="" /></button>
          <Field label="Welcome message" className="flex-1">{(id) => <Input id={id} value={message} maxLength={120} placeholder="A new page, all yours." onChange={(e) => setMessage(e.target.value)} onBlur={() => void setSettings({ welcomeMessage: message.trim() })} />}</Field>
        </div>
        {(['left', 'right'] as const).map((side) => (
          <div key={side}>
            <h3 className="mb-1.5 font-ui text-sm font-semibold text-muted">{side === 'left' ? 'Left page (first on phones)' : 'Right page'}</h3>
            <ul className="grid gap-1.5">
              {sections.filter((x) => x.side === side).map((x, i, list) => (
                <li key={x.id} className={cx('flex items-center rounded-control border border-border pl-3', x.hidden && 'opacity-60')}>
                  <span className="min-w-0 flex-1 truncate font-medium">{HOME_SECTIONS.find((h) => h.id === x.id)?.name}</span>
                  <IconButton label="Move up" disabled={i === 0} onClick={() => move(x, -1)}><ArrowUp size={17} /></IconButton>
                  <IconButton label="Move down" disabled={i === list.length - 1} onClick={() => move(x, 1)}><ArrowDown size={17} /></IconButton>
                  <IconButton label="Move to the other page" onClick={() => change(x, { side: side === 'left' ? 'right' : 'left' })}><ArrowLeftRight size={17} /></IconButton>
                  <IconButton label={x.hidden ? 'Show' : 'Hide'} onClick={() => change(x, { hidden: !x.hidden })}>{x.hidden ? <EyeOff size={17} /> : <Eye size={17} />}</IconButton>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {picking && <StickerPicker onPick={(homeSticker) => void setSettings({ homeSticker, showHomeSticker: true })} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}
