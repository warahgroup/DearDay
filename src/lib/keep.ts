import { userId } from '@/db/db';
import { daysBetween, localDateOf, today } from './dates';

const exportedKey = () => `dearday.exported.${userId()}`;
const snoozeKey = () => `dearday.backup-nudge.${userId()}`;

export const markExported = () => localStorage.setItem(exportedKey(), new Date().toISOString());
export const lastExported = () => localStorage.getItem(exportedKey());
export const snoozeNudge = (days = 7) => localStorage.setItem(snoozeKey(), new Date(Date.now() + days * 86_400_000).toISOString());

/** True when pages exist only in this browser and no copy has been saved for two weeks. */
export function needsBackup(pages: number, now = new Date()) {
  if (pages < 3) return false;
  const snoozed = localStorage.getItem(snoozeKey());
  if (snoozed && snoozed > now.toISOString()) return false;
  const last = lastExported();
  return !last || daysBetween(localDateOf(last), today()) >= 14;
}

/**
 * Asks the browser not to clear DearDay when space runs low. Chrome and Edge decide quietly; Firefox asks once.
 * Called after the person finishes a page, never on load, and only once per browser.
 */
export async function askToKeep() {
  try {
    if (localStorage.getItem('dearday.persist-asked') || !navigator.storage?.persist) return;
    if (await navigator.storage.persisted()) return;
    localStorage.setItem('dearday.persist-asked', '1');
    await navigator.storage.persist();
  } catch { /* Not offered here. */ }
}
