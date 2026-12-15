import type { CalEvent, Entry, EntryEventLink, Reminder, Task } from '@/db/types';
import { addDays, daysBetween, fmtWeekday, today as todayFn } from './dates';
import { expandEvents, isOverdue, taskDoneOn, taskIsOn } from './recurrence';

export interface AssistantNote {
  id: string;
  text: string;
  /** Where the button goes. The assistant only ever suggests; it never changes anything itself. */
  action?: { label: string; to: string };
  weight: number;
}

interface Input {
  events: CalEvent[];
  tasks: Task[];
  reminders: Reminder[];
  entries: Pick<Entry, 'id' | 'date' | 'isDraft' | 'title'>[];
  links: EntryEventLink[];
  today?: string;
}

const plural = (n: number, word: string) => `${['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? n} ${word}${n === 1 ? '' : 's'}`;

/** Fixed rules over the user's own records. No AI and no network. */
export function assistantNotes({ events, tasks, reminders, entries, links, today = todayFn() }: Input): AssistantNote[] {
  const notes: AssistantNote[] = [];
  const add = (n: AssistantNote) => notes.push(n);

  const overdue = tasks.filter((t) => isOverdue(t, today));
  if (overdue.length === 1) add({ id: `overdue-${overdue[0].id}`, weight: 90, text: `You have not finished “${overdue[0].title}” yet.`, action: { label: 'Open tasks', to: '/plan' } });
  else if (overdue.length > 1) add({ id: 'overdue', weight: 90, text: `You have ${plural(overdue.length, 'overdue task')}.`, action: { label: 'Open tasks', to: '/plan' } });

  const soon = expandEvents(events, today, addDays(today, 14));
  const tomorrow = soon.filter((o) => o.date === addDays(today, 1) && !isCelebration(o.event));
  if (tomorrow.length === 1) add({ id: `tomorrow-${tomorrow[0].key}`, weight: 80, text: `You have “${tomorrow[0].event.title}” tomorrow.`, action: { label: 'See event', to: `/event/${tomorrow[0].event.id}?on=${tomorrow[0].date}` } });
  else if (tomorrow.length > 1) add({ id: 'tomorrow', weight: 80, text: `You have ${plural(tomorrow.length, 'event')} tomorrow.`, action: { label: 'See the day', to: `/calendar?view=day&date=${addDays(today, 1)}` } });

  for (const o of soon.filter((x) => isCelebration(x.event) && x.date > today).slice(0, 2)) {
    const days = daysBetween(today, o.date);
    const when = days === 1 ? 'tomorrow' : days < 7 ? `on ${fmtWeekday(o.date)}` : `in ${days} days`;
    add({ id: `celebrate-${o.key}`, weight: 75, text: `${o.event.title} is ${when}.`, action: { label: 'See event', to: `/event/${o.event.id}?on=${o.date}` } });
  }

  const left = tasks.filter((t) => taskIsOn(t, today) && !taskDoneOn(t, today));
  const one = left.filter((t) => !t.repeat);
  const routines = left.filter((t) => t.repeat);
  if (one.length) add({ id: `left-${one.length}`, weight: 70, text: `You have ${plural(one.length, 'task')} left today.`, action: { label: 'Open tasks', to: '/plan' } });
  if (routines.length) add({ id: `routines-${routines.length}`, weight: 50, text: `${cap(plural(routines.length, 'routine'))} still to tick off today.`, action: { label: 'Open routines', to: '/plan' } });

  const pastReminders = reminders.filter((r) => !r.doneAt && !r.repeat && r.at < new Date().toISOString());
  if (pastReminders.length) add({ id: 'reminders', weight: 65, text: `${cap(plural(pastReminders.length, 'reminder'))} waiting for you.`, action: { label: 'Open reminders', to: '/plan?tab=reminders' } });

  const yesterday = addDays(today, -1);
  const unwritten = expandEvents(events, yesterday, yesterday).find(
    (o) => o.date === yesterday && !links.some((l) => !l.deletedAt && l.eventId === o.event.id && (l.occurrenceDate === null || l.occurrenceDate === o.date)),
  );
  if (unwritten) add({ id: `write-${unwritten.key}`, weight: 60, text: `Would you like to write about “${unwritten.event.title}” from yesterday?`, action: { label: 'Write about it', to: `/diary/new?event=${unwritten.event.id}&date=${yesterday}` } });

  const draft = entries.find((e) => e.isDraft);
  if (draft) add({ id: `draft-${draft.id}`, weight: 40, text: draft.title ? `“${draft.title}” is still a draft.` : 'You have an unfinished draft.', action: { label: 'Keep writing', to: `/diary/${draft.id}/edit` } });

  if (!entries.some((e) => e.date === today) && entries.length > 0) add({ id: 'nothing-today', weight: 10, text: 'Nothing written for today yet.', action: { label: 'Write', to: '/diary/new' } });

  return notes.sort((a, b) => b.weight - a.weight);
}

export const isCelebration = (e: Pick<CalEvent, 'category'>) => e.category === 'birthday' || e.category === 'anniversary';
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
