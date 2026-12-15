import { X } from 'lucide-react';
import { useState } from 'react';
import { toastError } from '@/app/ui';
import { Button, ColorPicker, Field, IconButton, Input, Select, Sheet, SwitchRow, Textarea } from '@/components/ui';
import { EVENT_CATEGORIES } from '@/db/defaults';
import type { CalEvent } from '@/db/types';
import { Sticker } from '@/features/stickers/library';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import { addDays, daysBetween, localDateOf, localTime, toInstant, today } from '@/lib/dates';
import { saveEvent } from './eventActions';
import { RepeatField } from './RepeatField';

const REMIND = [
  { v: 0, t: 'At the start' }, { v: 10, t: '10 minutes before' }, { v: 30, t: '30 minutes before' }, { v: 60, t: '1 hour before' },
  { v: 1440, t: '1 day before' }, { v: 2880, t: '2 days before' }, { v: 10080, t: '1 week before' },
];
export const remindLabel = (m: number) => REMIND.find((r) => r.v === m)?.t ?? `${m} minutes before`;
const nextHour = () => `${String(Math.min(22, new Date().getHours() + 1)).padStart(2, '0')}:00`;

/** `on` is which occurrence was opened, when the event repeats. */
export function EventSheet({ event, on, date, time, title: startTitle, notes: startNotes, category: startCategory, onClose, onSaved }: {
  event?: CalEvent; on?: string | null; date?: string; time?: string; title?: string; notes?: string; category?: string; onClose: () => void; onSaved?: (id: string, on: string) => void;
}) {
  const firstDay = event ? (on ?? event.startDate) : (date ?? today());
  const [title, setTitle] = useState(event?.title ?? startTitle ?? '');
  const [category, setCategory] = useState(event?.category ?? startCategory ?? 'personal');
  const [own, setOwn] = useState(event ? !EVENT_CATEGORIES.some((c) => c.id === event.category) : false);
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [start, setStart] = useState(firstDay);
  const [end, setEnd] = useState(event ? addDays(firstDay, daysBetween(event.startDate, event.endDate)) : firstDay);
  const [from, setFrom] = useState(event?.startAt ? localTime(event.startAt) : (time ?? nextHour()));
  const [to, setTo] = useState(() => {
    if (event?.endAt) return localTime(event.endAt);
    const [h, m] = (time ?? nextHour()).split(':').map(Number);
    return `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  });
  const [location, setLocation] = useState(event?.location ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [notes, setNotes] = useState(event?.notes ?? startNotes ?? '');
  const [color, setColor] = useState(event?.color ?? null);
  const [repeat, setRepeat] = useState(event?.repeat ?? null);
  const [reminders, setReminders] = useState(event?.reminders ?? [30]);
  const [stickerId, setSticker] = useState(event?.stickerId ?? null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pickCategory = (c: string) => {
    if (c === 'own') { setOwn(true); setCategory(''); return; }
    setOwn(false);
    setCategory(c);
    // Birthdays come back every year and last all day, so start there.
    if ((c === 'birthday' || c === 'anniversary') && !event) { setAllDay(true); setRepeat({ freq: 'yearly', interval: 1, until: null }); setReminders([1440]); }
  };
  const submit = async () => {
    if (!title.trim()) return setError('Give the event a name.');
    if (!category.trim()) return setError('Name the category, or choose one from the list.');
    if (end < start) return setError('The event ends before it starts.');
    const startAt = allDay ? null : toInstant(start, from);
    const endAt = allDay ? null : toInstant(end, to);
    if (startAt && endAt && endAt < startAt) return setError('The event ends before it starts.');
    setBusy(true);
    try {
      const saved = await saveEvent(event ?? null, on ?? null, { title: title.trim(), description, notes, location, category: category.trim(), color, allDay, startDate: start, endDate: endAt ? localDateOf(endAt) : end, startAt, endAt, repeat, reminders, stickerId });
      if (saved) { onSaved?.(saved.id, saved.on); onClose(); }
    } catch (e) {
      toastError(e);
    }
    setBusy(false);
  };

  return (
    <Sheet title={event ? 'Edit event' : 'New event'} onClose={onClose} width={580} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={() => void submit()}>{event ? 'Save changes' : 'Add event'}</Button></>}>
      <form className="grid gap-5" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="flex items-end gap-3">
          <button type="button" aria-label={stickerId ? 'Change sticker' : 'Add a sticker'} title="Sticker" onClick={() => setPicking(true)} className="grid size-[68px] shrink-0 place-items-center rounded-[3px] border-2 border-dashed border-border aside text-base leading-none transition-transform active:scale-95">{stickerId ? <Sticker id={stickerId} size={56} alt="" /> : 'Sticker'}</button>
          <Field label="Event name" className="flex-1" error={error}>{(id) => <Input id={id} autoFocus={!event} maxLength={120} value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} aria-invalid={!!error} />}</Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Category">
            {(id) => <Select id={id} value={own ? 'own' : category} onChange={(e) => pickCategory(e.target.value)}>{EVENT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="own">My own…</option></Select>}
          </Field>
          {own ? <Field label="Category name">{(id) => <Input id={id} maxLength={30} value={category} onChange={(e) => setCategory(e.target.value)} />}</Field> : <Field label="Location">{(id) => <Input id={id} maxLength={160} value={location} onChange={(e) => setLocation(e.target.value)} />}</Field>}
        </div>
        {own && <Field label="Location">{(id) => <Input id={id} maxLength={160} value={location} onChange={(e) => setLocation(e.target.value)} />}</Field>}
        <div>
          <SwitchRow title="All day" checked={allDay} onChange={setAllDay} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts">{(id) => <Input id={id} type="date" value={start} onChange={(e) => { if (!e.target.value) return; setEnd(addDays(e.target.value, Math.max(0, daysBetween(start, end)))); setStart(e.target.value); }} />}</Field>
            {allDay ? <Field label="Ends">{(id) => <Input id={id} type="date" min={start} value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />}</Field> : <Field label="At">{(id) => <Input id={id} type="time" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} />}</Field>}
            {!allDay && <><Field label="Ends">{(id) => <Input id={id} type="date" min={start} value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} />}</Field><Field label="At">{(id) => <Input id={id} type="time" value={to} onChange={(e) => e.target.value && setTo(e.target.value)} />}</Field></>}
          </div>
        </div>
        <RepeatField value={repeat} start={start} onChange={setRepeat} />
        <Field label="Remind me" hint={allDay ? 'For all-day events, reminders arrive at 9 in the morning.' : undefined}>
          {(id) => (
            <>
              {reminders.length > 0 && <div className="flex flex-wrap gap-1.5">{[...reminders].sort((a, b) => a - b).map((m) => <span key={m} className="chip pr-1">{remindLabel(m)}<IconButton small label={`Remove ${remindLabel(m)}`} className="-my-1 size-7" onClick={() => setReminders(reminders.filter((x) => x !== m))}><X size={14} /></IconButton></span>)}</div>}
              <Select id={id} value="" onChange={(e) => setReminders([...new Set([...reminders, Number(e.target.value)])])}><option value="" disabled>Add a reminder</option>{REMIND.filter((r) => !reminders.includes(r.v)).map((r) => <option key={r.v} value={r.v}>{r.t}</option>)}</Select>
            </>
          )}
        </Field>
        <Field label="Description">{(id) => <Textarea id={id} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        <Field label="Private notes">{(id) => <Textarea id={id} rows={2} value={notes} placeholder="What to bring, who is coming…" onChange={(e) => setNotes(e.target.value)} />}</Field>
        <div><p className="mb-2 text-sm font-semibold">Colour</p><ColorPicker allowNone value={color} onChange={setColor} /></div>
        {stickerId && <Button variant="ghost" className="-ml-3 justify-self-start" onClick={() => setSticker(null)}>Remove sticker</Button>}
      </form>
      {picking && <StickerPicker onPick={setSticker} onClose={() => setPicking(false)} />}
    </Sheet>
  );
}
