import { choose, confirm, toast } from '@/app/ui';
import { db } from '@/db/db';
import { create, patch, remove, restore } from '@/db/repo';
import type { CalEvent } from '@/db/types';
import { linkEntry } from '@/features/diary/linkEntry';
import { addDays, daysBetween, toInstant } from '@/lib/dates';

export type EventDraft = Omit<CalEvent, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'version' | 'exdates' | 'seriesId'>;
export type Scope = 'this' | 'following' | 'all';

export const askScope = (verb: 'Change' | 'Delete') =>
  choose({
    title: `${verb} a repeating event`, confirm: verb,
    choices: [
      { id: 'this', label: 'Only this one' },
      { id: 'following', label: 'This and the ones after it' },
      { id: 'all', label: 'Every one in the series' },
    ],
  }) as Promise<Scope | null>;

/** Diary pages linked to one date follow that date when it becomes its own event. */
async function moveLinks(from: string, to: string, on: (d: string | null) => boolean) {
  for (const l of await db().links.where('eventId').equals(from).toArray()) {
    if (l.deletedAt || !on(l.occurrenceDate)) continue;
    await remove('links', l.id);
    await linkEntry(l.entryId, to, l.occurrenceDate);
  }
}

/** `on` is the date of the occurrence being edited. Returns the event to show next. */
export async function saveEvent(existing: CalEvent | null, on: string | null, draft: EventDraft): Promise<{ id: string; on: string } | null> {
  if (!existing) {
    const e = await create('events', { ...draft, exdates: [], seriesId: null });
    return { id: e.id, on: e.startDate };
  }
  if (!existing.repeat || !on) {
    await patch('events', existing.id, draft);
    return { id: existing.id, on: draft.startDate };
  }
  const scope = await askScope('Change');
  if (!scope) return null;
  if (scope === 'this') {
    const e = await create('events', { ...draft, repeat: null, exdates: [], seriesId: existing.id });
    await patch('events', existing.id, { exdates: [...existing.exdates, on] });
    await moveLinks(existing.id, e.id, (d) => d === on);
    return { id: e.id, on: e.startDate };
  }
  if (scope === 'following' && on > existing.startDate) {
    const e = await create('events', { ...draft, exdates: existing.exdates.filter((d) => d >= on), seriesId: existing.id });
    await patch('events', existing.id, { repeat: { ...existing.repeat, until: addDays(on, -1) } });
    await moveLinks(existing.id, e.id, (d) => !!d && d >= on);
    return { id: e.id, on: e.startDate };
  }
  // The whole series: moving one occurrence by two days moves them all by two days.
  const shift = daysBetween(on, draft.startDate);
  const startDate = addDays(existing.startDate, shift);
  const span = daysBetween(draft.startDate, draft.endDate);
  const endDate = addDays(startDate, span);
  await patch('events', existing.id, {
    ...draft, startDate, endDate, exdates: existing.exdates.map((d) => addDays(d, shift)),
    startAt: draft.startAt && toInstant(startDate, hhmm(draft.startAt)), endAt: draft.endAt && toInstant(endDate, hhmm(draft.endAt)),
  });
  return { id: existing.id, on: draft.startDate };
}
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}:${d.getMinutes()}`;
};

export async function deleteEvent(e: CalEvent, on: string | null): Promise<boolean> {
  if (e.repeat && on) {
    const scope = await askScope('Delete');
    if (!scope) return false;
    if (scope === 'this') await patch('events', e.id, { exdates: [...e.exdates, on] });
    else if (scope === 'following' && on > e.startDate) await patch('events', e.id, { repeat: { ...e.repeat, until: addDays(on, -1) } });
    else await remove('events', e.id);
    toast('Deleted.', { action: { label: 'Undo', run: () => void patch('events', e.id, { exdates: e.exdates, repeat: e.repeat, deletedAt: null }) } });
    return true;
  }
  if (!(await confirm({ title: `Delete “${e.title}”?`, body: 'Diary pages linked to it stay in your diary.', confirm: 'Delete event', danger: true }))) return false;
  await remove('events', e.id);
  toast('Event deleted.', { action: { label: 'Undo', run: () => void restore('events', e.id) } });
  return true;
}
