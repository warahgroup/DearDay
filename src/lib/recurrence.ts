import type { CalEvent, RepeatRule, Task } from '@/db/types';
import { addDays, addMonths, daysBetween, fromISODate, startOfWeek, toISODate } from './dates';

const MAX_STEPS = 5000;

/**
 * Dates on which a repeating thing happens, between `from` and `to` inclusive.
 * Monthly and yearly repeats count from the original day each time, so something
 * on the 31st goes 31 Jan, 28 Feb, 31 Mar and a 29 February birthday still has
 * a day to celebrate in other years.
 */
export function occurrenceDates(start: string, rule: RepeatRule | null, from: string, to: string, exdates: string[] = []): string[] {
  const out: string[] = [];
  const last = rule?.until && rule.until < to ? rule.until : to;
  const push = (d: string) => { if (d >= from && d <= last && d >= start && !exdates.includes(d)) out.push(d); };
  if (!rule) {
    if (start >= from && start <= to && !exdates.includes(start)) out.push(start);
    return out;
  }
  const step = Math.max(1, rule.interval || 1);

  if (rule.freq === 'daily') {
    let i = Math.max(0, Math.floor(daysBetween(start, from) / step) * step);
    for (let n = 0; n < MAX_STEPS; n++, i += step) {
      const d = addDays(start, i);
      if (d > last) break;
      push(d);
    }
  } else if (rule.freq === 'weekly') {
    const days = rule.weekdays?.length ? [...rule.weekdays].sort() : [fromISODate(start).getDay()];
    const week0 = startOfWeek(start, 0);
    let i = Math.max(0, Math.floor(daysBetween(week0, from) / 7 / step) * step);
    for (let n = 0; n < MAX_STEPS; n++, i += step) {
      const week = addDays(week0, i * 7);
      if (week > last) break;
      days.forEach((wd) => push(addDays(week, wd)));
    }
  } else {
    const months = rule.freq === 'yearly' ? step * 12 : step;
    const gap = (fromISODate(from).getFullYear() - fromISODate(start).getFullYear()) * 12 + fromISODate(from).getMonth() - fromISODate(start).getMonth();
    let i = Math.max(0, Math.floor(gap / months) * months);
    for (let n = 0; n < MAX_STEPS; n++, i += months) {
      const d = addMonths(start, i);
      if (d > last) break;
      push(d);
    }
  }
  return out;
}

export function nextOccurrence(start: string, rule: RepeatRule | null, onOrAfter: string, exdates: string[] = []): string | null {
  const horizon = addDays(onOrAfter, rule?.freq === 'yearly' ? 366 * Math.max(1, rule.interval) + 31 : 31 * Math.max(1, rule?.interval ?? 1) * 2 + 31);
  return occurrenceDates(start, rule, onOrAfter > start ? onOrAfter : start, horizon > start ? horizon : addDays(start, 1), exdates)[0] ?? null;
}

export interface Occurrence {
  key: string;
  event: CalEvent;
  /** The date this occurrence starts on. For repeating events this identifies it. */
  date: string;
  endDate: string;
  startAt: string | null;
  endAt: string | null;
}

/** Every event occurrence touching the range, earliest first, all-day events leading each day. */
export function expandEvents(events: CalEvent[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const event of events) {
    if (event.deletedAt) continue;
    const span = Math.max(0, daysBetween(event.startDate, event.endDate));
    for (const date of occurrenceDates(event.startDate, event.repeat, addDays(from, -span), to, event.exdates)) {
      const shift = daysBetween(event.startDate, date);
      out.push({
        key: `${event.id}@${date}`, event, date, endDate: addDays(date, span),
        startAt: shiftInstant(event.startAt, shift), endAt: shiftInstant(event.endAt, shift),
      });
    }
  }
  return out.sort(compareOccurrences);
}

export const compareOccurrences = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || (a.startAt ?? '').localeCompare(b.startAt ?? '') || a.event.title.localeCompare(b.event.title);

export const occursOn = (o: Occurrence, date: string) => o.date <= date && o.endDate >= date;

/** Shifts by calendar days in local time, so 9am stays 9am across a clock change. */
function shiftInstant(iso: string | null, days: number): string | null {
  if (!iso || days === 0) return iso;
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function describeRepeat(rule: RepeatRule | null): string {
  if (!rule) return 'Does not repeat';
  const n = rule.interval;
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[rule.freq];
  let s = n > 1 ? `Every ${n} ${unit}s` : `Every ${unit}`;
  if (rule.freq === 'weekly' && rule.weekdays?.length) {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    s += rule.weekdays.length === 7 ? ', all days' : ` on ${[...rule.weekdays].sort().map((d) => names[d]).join(', ')}`;
  }
  if (rule.until) s += ` until ${toISODate(fromISODate(rule.until))}`;
  return s;
}

/* ---------- tasks ---------- */

export const isRoutine = (t: Task) => !!t.repeat;

/** For a one-off task this is its due date. For a routine, whether it falls on that day. */
export function taskIsOn(t: Task, date: string): boolean {
  if (!t.repeat) return t.dueDate === date;
  return occurrenceDates(t.dueDate ?? t.createdAt.slice(0, 10), t.repeat, date, date).length > 0;
}
export const taskDoneOn = (t: Task, date: string) => (t.repeat ? t.doneDates.includes(date) : !!t.doneAt);
export const isOverdue = (t: Task, date: string) => !t.repeat && !t.doneAt && !!t.dueDate && t.dueDate < date;
