import type { CalEvent, NotificationPrefs, Reminder, Task } from '@/db/types';
import { isCelebration } from './assistant';
import { promptFor } from './prompts';
import { addDays, fmtDay, fmtTime, localDateOf, localTime, toInstant } from './dates';
import { expandEvents, occurrenceDates, taskDoneOn, taskIsOn } from './recurrence';

export interface Alert { key: string; at: number; title: string; body: string; url: string; source: { type: 'event' | 'task' | 'reminder' | 'routine' | 'writing'; id: string } }

interface Input { events: CalEvent[]; tasks: Task[]; reminders: Reminder[]; prefs: NotificationPrefs; /** Dates that already have a written page. */ written?: Set<string> }
/** When something has a date but no time, its reminder comes at nine in the morning. */
const MORNING = '09:00';

/** Every reminder that falls between two moments, including ones from repeating items. */
export function alertsBetween({ events, tasks, reminders, prefs, written }: Input, from: number, to: number): Alert[] {
  const out: Alert[] = [];
  const first = localDateOf(new Date(from).toISOString());
  const last = localDateOf(new Date(to).toISOString());
  const add = (a: Alert, createdAt: string) => { if (a.at > from && a.at <= to && a.at >= Date.parse(createdAt)) out.push(a); };

  const reach = Math.ceil(Math.max(0, ...events.flatMap((e) => e.reminders)) / 1440) + 1;
  for (const o of expandEvents(events, first, addDays(last, reach))) {
    if (!(isCelebration(o.event) ? prefs.birthdays : prefs.events)) continue;
    const start = Date.parse(o.startAt ?? toInstant(o.date, MORNING));
    for (const m of o.event.reminders)
      add({ key: `event:${o.event.id}:${o.date}:${m}`, at: start - m * 60_000, title: o.event.title, body: `${fmtDay(o.date)}${o.startAt ? `, ${fmtTime(o.startAt)}` : ''}${o.event.location ? `, ${o.event.location}` : ''}`, url: `/event/${o.event.id}?on=${o.date}`, source: { type: 'event', id: o.event.id } }, o.event.createdAt);
  }
  for (let d = first; d <= last; d = addDays(d, 1)) {
    if (prefs.tasks)
      for (const t of tasks)
        if (t.remind && !t.deletedAt && taskIsOn(t, d) && !taskDoneOn(t, d))
          add({ key: `task:${t.id}:${d}`, at: Date.parse(toInstant(d, t.dueTime ?? MORNING)), title: t.title, body: t.dueTime ? `Due at ${fmtTime(toInstant(d, t.dueTime))}` : 'Due today', url: '/plan', source: { type: 'task', id: t.id } }, t.createdAt);
    if (prefs.routines) {
      const left = tasks.filter((t) => t.repeat && !t.deletedAt && taskIsOn(t, d) && !taskDoneOn(t, d));
      if (left.length) add({ key: `routine:${d}`, at: Date.parse(toInstant(d, prefs.routineTime)), title: 'Daily checklist', body: `${left.length} still to do: ${left.slice(0, 3).map((t) => t.title).join(', ')}`, url: '/plan', source: { type: 'routine', id: d } }, left[0].createdAt);
    }
  }
  // Only today's nudge: a missed one from last night would be no use in the morning.
  if (prefs.writing && written && !written.has(last)) {
    const at = Date.parse(toInstant(last, prefs.writingTime ?? '21:00'));
    add({ key: `writing:${last}`, at, title: 'Time for today’s page', body: promptFor(last), url: '/diary/new?prompt=0', source: { type: 'writing', id: last } }, new Date(0).toISOString());
  }
  if (prefs.reminders)
    for (const r of reminders) {
      if (r.deletedAt || r.doneAt) continue;
      const day = localDateOf(r.at);
      for (const d of occurrenceDates(day, r.repeat, first, last))
        add({ key: `reminder:${r.id}:${d}:${localTime(r.at)}`, at: Date.parse(toInstant(d, localTime(r.at))), title: r.title, body: r.notes || 'Reminder', url: '/plan?tab=reminders', source: { type: 'reminder', id: r.id } }, r.createdAt);
    }
  return out.sort((a, b) => a.at - b.at);
}
