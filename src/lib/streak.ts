import { addDays } from './dates';

interface Written { date: string; isDraft: boolean; deletedAt: string | null; text: string; title: string }

const counts = (e: Written) => !e.deletedAt && !e.isDraft && (e.text.trim() !== '' || e.title.trim() !== '');

/**
 * Days in a row with at least one written page. A streak is still alive until today ends,
 * so a run that ended yesterday counts and `today` says whether today's page is written yet.
 */
export function writingStreak(entries: Written[], on: string): { days: number; today: boolean } {
  const dates = new Set(entries.filter(counts).map((e) => e.date));
  const wroteToday = dates.has(on);
  let day = wroteToday ? on : addDays(on, -1);
  let days = 0;
  while (dates.has(day)) { days++; day = addDays(day, -1); }
  return { days, today: wroteToday };
}

/** Counts words in any script, including Tamil and other Indian languages, by splitting on spaces. */
export const wordCount = (text: string) => text.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** The habit between two dates: days with a page, the longest run of days in a row, and the favourite weekday (0 is Sunday). */
export function writingHabit(entries: Written[], from: string, to: string): { days: number; span: number; longest: number; weekday: number | null } {
  const dates = [...new Set(entries.filter(counts).map((e) => e.date).filter((d) => d >= from && d <= to))].sort();
  let longest = 0, run = 0, prev = '';
  for (const d of dates) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const byDay = new Array(7).fill(0);
  for (const d of dates) byDay[new Date(`${d}T12:00:00`).getDay()]++;
  const top = Math.max(...byDay);
  // A favourite needs a few pages and a clear winner, or it says nothing.
  const weekday = dates.length >= 4 && byDay.filter((n) => n === top).length === 1 ? byDay.indexOf(top) : null;
  const span = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  return { days: dates.length, span, longest, weekday };
}
