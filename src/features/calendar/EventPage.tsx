import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, ChevronLeft, Clock, FolderHeart, ImagePlus, MapPin, MoreHorizontal, Pencil, PenLine, Repeat, Trash2 } from 'lucide-react';
import { useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from '@/app/ui';
import { Button, IconButton, Menu, MenuItem, Skeletons } from '@/components/ui';
import { db } from '@/db/db';
import { categoryName, eventColor } from '@/db/defaults';
import { useMediaFor, useOne } from '@/db/hooks';
import { alive, one } from '@/db/repo';
import type { Entry } from '@/db/types';
import { PhotoGrid, VoiceCard } from '@/features/diary/Attachments';
import { EntryCard } from '@/features/diary/EntryCard';
import { AddToCollection } from '@/features/memories/AddToCollection';
import { Sticker } from '@/features/stickers/library';
import { addDays, daysBetween, fmtLong, fmtTime } from '@/lib/dates';
import { ACCEPT_IMAGES, addFiles } from '@/lib/media';
import { describeRepeat, expandEvents } from '@/lib/recurrence';
import { deleteEvent } from './eventActions';
import { EventSheet, remindLabel } from './EventSheet';

/** One event and everything that grew from it: pages, photos and voice notes. */
export function EventPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const go = useNavigate();
  const event = useOne('events', id);
  const [edit, setEdit] = useState(false);
  const [collect, setCollect] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const own = useMediaFor(id) ?? [];
  const on = params.get('on');

  const linked = useLiveQuery(async () => {
    const links = alive(await db().links.where('eventId').equals(id!).toArray());
    const entries = (await Promise.all(links.map((l) => one('entries', l.entryId)))).filter((e): e is Entry => !!e).sort((a, b) => b.date.localeCompare(a.date));
    const media = alive((await db().media.where('ownerId').anyOf(entries.map((e) => e.id)).toArray()));
    return { entries, media };
  }, [id]) ?? { entries: [], media: [] };

  if (event === undefined) return <Skeletons n={2} h={180} />;
  if (event === null) return <Navigate to="/calendar" replace />;
  const date = event.repeat && on ? on : event.startDate;
  const occ = expandEvents([event], date, date).find((o) => o.date === date);
  const startAt = occ?.startAt ?? event.startAt;
  const endAt = occ?.endAt ?? event.endAt;
  const lastDay = addDays(date, daysBetween(event.startDate, event.endDate));
  const photos = linked.media.filter((m) => m.kind !== 'audio');
  const voices = linked.media.filter((m) => m.kind === 'audio');
  const row = 'flex items-start gap-3';

  return (
    <div className="mx-auto max-w-[860px]">
      <div className="mb-4 flex items-center gap-1">
        <IconButton label="Back to calendar" className="-ml-2" onClick={() => go(`/calendar?date=${date}`)}><ChevronLeft /></IconButton>
        <span className="flex-1" />
        <Menu trigger={(p) => <IconButton label="More" {...p}><MoreHorizontal size={21} /></IconButton>}>
          {(close) => (
            <>
              <MenuItem icon={<FolderHeart size={18} />} onClick={() => { close(); setCollect(true); }}>Add to a collection</MenuItem>
              <MenuItem danger icon={<Trash2 size={18} />} onClick={async () => { close(); if (await deleteEvent(event, event.repeat ? date : null)) void go('/calendar'); }}>Delete event</MenuItem>
            </>
          )}
        </Menu>
        <Button variant="line" onClick={() => setEdit(true)}><Pencil size={17} />Edit</Button>
      </div>

      <header className="invite" style={{ '--ink': eventColor(event) } as CSSProperties}>
        <div className="min-w-0 flex-1">
          <p className="aside text-lg">{categoryName(event.category)}</p>
          <h1 className="text-[2.3rem] break-words text-primary-ink sm:text-[3rem]">{event.title}</h1>
          <div className="mt-4 grid gap-2">
            <p className={row}><Clock size={18} className="mt-0.5 shrink-0" /><span>{fmtLong(date)}{lastDay !== date && event.allDay && ` to ${fmtLong(lastDay)}`}<br />{startAt ? `${fmtTime(startAt)} to ${lastDay !== date ? `${fmtLong(lastDay)}, ` : ''}${fmtTime(endAt!)}` : 'All day'}</span></p>
            {event.location && <p className={row}><MapPin size={18} className="mt-0.5 shrink-0" />{event.location}</p>}
            {event.repeat && <p className={row}><Repeat size={18} className="mt-0.5 shrink-0" />{describeRepeat(event.repeat)}</p>}
            {event.reminders.length > 0 && <p className={row}><Bell size={18} className="mt-0.5 shrink-0" />{event.reminders.map(remindLabel).join(', ')}</p>}
          </div>
        </div>
        {event.stickerId && <Sticker id={event.stickerId} size={110} alt="" className="max-sm:!size-20" style={{ rotate: '6deg' }} />}
      </header>
      {event.description && <p className="mt-6 max-w-[65ch] whitespace-pre-wrap">{event.description}</p>}
      {event.notes && <div className="slip mt-8 !px-6 !pb-5"><span className="tape -top-2.5 left-10 -rotate-3" /><p className="aside mb-1 text-lg">Private notes</p><p className="whitespace-pre-wrap">{event.notes}</p></div>}

      <section className="mt-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="rubric min-w-0 flex-1">In your diary</h2>
          <Link to={`/diary/new?event=${event.id}&date=${date}`} className="btn btn-solid btn-sm"><PenLine size={16} />Write about it</Link>
        </div>
        {linked.entries.length ? <div className="grid gap-3">{linked.entries.map((e) => <EntryCard key={e.id} entry={e} />)}</div> : <p className="text-muted">Pages you link to this event are kept here.</p>}
      </section>

      <section className="mt-9">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="rubric min-w-0 flex-1">Photos</h2>
          <Button small variant="line" onClick={() => file.current?.click()}><ImagePlus size={16} />Add photos</Button>
          <input ref={file} type="file" hidden multiple accept={ACCEPT_IMAGES} onChange={async (e) => { const { problems } = await addFiles(e.target.files ?? [], { type: 'event', id: event.id, date }, ['image']); if (problems.length) toast(problems.join(' '), { tone: 'error' }); if (file.current) file.current.value = ''; }} />
        </div>
        <PhotoGrid media={own} edit />
        {photos.length > 0 && <div className={own.length ? 'mt-6' : ''}><PhotoGrid media={photos} /></div>}
        {own.length + photos.length === 0 && <p className="text-muted">Photos from this event and its diary pages appear here.</p>}
      </section>
      {voices.length > 0 && <section className="mt-9"><h2 className="rubric mb-3 min-w-0 flex-1">Voice notes</h2><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{voices.map((m) => <VoiceCard key={m.id} media={m} />)}</div></section>}

      {edit && <EventSheet event={event} on={event.repeat ? date : null} onClose={() => setEdit(false)} onSaved={(eid, d) => void go(`/event/${eid}?on=${d}`, { replace: true })} />}
      {collect && <AddToCollection item={{ type: 'event', id: event.id }} onClose={() => setCollect(false)} />}
    </div>
  );
}
