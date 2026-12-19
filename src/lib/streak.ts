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
