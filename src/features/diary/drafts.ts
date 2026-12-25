import { PAGE_TEMPLATES, templateText } from '@/lib/pageTemplates';
import { PROMPTS } from '@/lib/prompts';

const STARTERS = new Set([...PROMPTS, ...PAGE_TEMPLATES.map(templateText)]);
const TITLES = new Set(PAGE_TEMPLATES.map((t) => t.title).filter(Boolean));
import { db } from '@/db/db';
import { one, patch, remove } from '@/db/repo';
import type { Entry } from '@/db/types';

/** Words are put here the instant a tab closes, when there is no time left for the database. */
const PREFIX = 'dearday.rescue.';
export const keepForLater = (id: string, content: Partial<Entry>) => localStorage.setItem(PREFIX + id, JSON.stringify({ at: new Date().toISOString(), content }));
export const forget = (id: string) => localStorage.removeItem(PREFIX + id);

/** Runs before anything is shown, so a page closed mid-sentence looks finished everywhere in the app. */
export async function recoverWords() {
  for (const key of Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))) {
    const id = key.slice(PREFIX.length);
    const entry = await db().entries.get(id);
    if (!entry) continue; // It belongs to another account on this device.
    try {
      const kept = JSON.parse(localStorage.getItem(key)!) as { at: string; content: Partial<Entry> };
      if (kept.at > entry.updatedAt && !entry.deletedAt) await patch('entries', id, kept.content);
    } catch { /* A half-written copy cannot be read. The saved page is still there. */ }
    forget(id);
  }
}

/** A page opened and left completely empty is not worth keeping. */
export async function discardIfBlank(id: string) {
  const e = await one('entries', id).catch(() => null);
  if (!e || !e.isDraft || (e.title.trim() && !TITLES.has(e.title.trim())) || (e.text.trim() && !STARTERS.has(e.text.trim().replace(/\n+/g, '\n'))) || e.stickers.length || e.music.length || e.mood || e.tags.length) return;
  if (await db().media.where('ownerId').equals(id).filter((m) => !m.deletedAt).count()) return;
  await remove('entries', id);
}

/** Clears away pages that were opened and abandoned. Only old ones, so a page just opened here or in another tab is never touched. */
export async function sweepBlankPages() {
  const anHourAgo = new Date(Date.now() - 3_600_000).toISOString();
  for (const e of await db().entries.filter((x) => x.isDraft && !x.deletedAt && x.updatedAt < anHourAgo).toArray()) await discardIfBlank(e.id);
}
