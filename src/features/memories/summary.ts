import type { CalEvent, CollectionItem, Entry, Media, Memory, Mood } from '@/db/types';
import { addDays, fromISODate } from '@/lib/dates';
import { expandEvents } from '@/lib/recurrence';

export interface Moment { key: string; type: CollectionItem['type']; id: string; date: string; title: string; text: string; stickerId: string | null; mood?: string | null; favorite: boolean; kind?: Memory['kind']; to: string }
interface Source { entries: Entry[]; events: CalEvent[]; memories: Memory[] }

const fromEntry = (e: Entry): Moment => ({ key: `entry:${e.id}`, type: 'entry', id: e.id, date: e.date, title: e.title || 'Untitled page', text: e.text, stickerId: e.stickers[0]?.stickerId ?? null, mood: e.mood, favorite: e.isFavorite, to: `/diary/${e.id}` });
const fromMemory = (m: Memory): Moment => ({ key: `memory:${m.id}`, type: 'memory', id: m.id, date: m.date, title: m.title, text: m.note, stickerId: m.stickerId, favorite: m.isFavorite, kind: m.kind, to: '' });

/** Everything that happened between two dates, newest first. */
export function moments({ entries, events, memories }: Source, from: string, to: string): Moment[] {
  return [
    ...entries.filter((e) => !e.isDraft && e.date >= from && e.date <= to).map(fromEntry),
    ...memories.filter((m) => m.date >= from && m.date <= to).map(fromMemory),
    ...expandEvents(events, from, to).map((o): Moment => ({ key: `event:${o.event.id}:${o.date}`, type: 'event', id: o.event.id, date: o.date, title: o.event.title, text: o.event.description, stickerId: o.event.stickerId, favorite: false, to: `/event/${o.event.id}?on=${o.date}` })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
}

/** The same day in earlier years, plus one month and one week ago. */
export function onThisDay(src: Source, today: string): { label: string; items: Moment[] }[] {
  const year = Number(today.slice(0, 4));
  const first = Math.min(year, ...[...src.entries, ...src.memories].map((x) => Number(x.date.slice(0, 4))), ...src.events.map((e) => Number(e.startDate.slice(0, 4))));
  const days: { label: string; date: string }[] = [{ label: 'A week ago', date: addDays(today, -7) }, { label: 'A month ago', date: monthAgo(today) }];
  for (let y = year - 1; y >= first; y--) days.push({ label: y === year - 1 ? 'A year ago' : `${year - y} years ago`, date: `${y}${today.slice(4)}` });
  return days.filter((d) => isDay(d.date)).map((d) => ({ label: d.label, items: moments(src, d.date, d.date) })).filter((d) => d.items.length);
}
/** 29 February only exists some years. */
const isDay = (s: string) => { const d = fromISODate(s); return d.getDate() === Number(s.slice(8)); };
const monthAgo = (s: string) => { const y = Number(s.slice(0, 4)); const m = Number(s.slice(5, 7)); return `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}${s.slice(7)}`; };

export interface Summary { pages: number; words: number; photos: number; voice: number; events: number; moods: { mood: string; count: number }[]; tags: string[]; longest: Entry | null }
export function summarise(src: Source & { media: Media[]; moods: Mood[] }, from: string, to: string): Summary {
  const within = (d: string) => d >= from && d <= to;
  const pages = src.entries.filter((e) => !e.isDraft && within(e.date));
  const count = <T extends string>(list: T[]) => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>())].sort((a, b) => b[1] - a[1]);
  const media = src.media.filter((m) => within(m.date));
  return {
    pages: pages.length,
    words: pages.reduce((n, e) => n + (e.text.match(/\S+/g)?.length ?? 0), 0),
    photos: media.filter((m) => m.kind === 'image').length,
    voice: media.filter((m) => m.kind === 'audio').length,
    events: expandEvents(src.events, from, to).length,
    moods: count(dailyMoods(src).filter((m) => within(m.date)).map((m) => m.mood)).map(([mood, n]) => ({ mood, count: n })),
    tags: count(pages.flatMap((e) => e.tags)).slice(0, 5).map(([t]) => t),
    longest: pages.reduce<Entry | null>((a, e) => (!a || e.text.length > a.text.length ? e : a), null),
  };
}

/** One mood a day. A mood set on Home wins over one set on a page. */
export function dailyMoods({ entries, moods }: { entries: Entry[]; moods: Mood[] }): { date: string; mood: string }[] {
  const by = new Map<string, string>();
  for (const e of entries) if (e.mood && !e.isDraft) by.set(e.date, e.mood);
  for (const m of moods) if (m.mood) by.set(m.id, m.mood);
  return [...by].map(([date, mood]) => ({ date, mood })).sort((a, b) => a.date.localeCompare(b.date));
}
