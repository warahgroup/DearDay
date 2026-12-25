import { beforeEach, describe, expect, it } from 'vitest';
import { checkPin, clearLock, readLock, setLockAfter, setPin, validPin, waitAfter } from '@/lib/lock';
import { PROMPTS, promptFor } from '@/lib/prompts';
import { wordCount, writingHabit, writingStreak } from '@/lib/streak';

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) },
});

const page = (date: string, extra: Partial<{ isDraft: boolean; deletedAt: string | null; text: string; title: string }> = {}) => ({ date, isDraft: false, deletedAt: null, text: 'Hello', title: '', ...extra });

describe('writing streak', () => {
  it('counts days in a row up to today', () => {
    expect(writingStreak([page('2026-12-17'), page('2026-12-18'), page('2026-12-19')], '2026-12-19')).toEqual({ days: 3, today: true });
  });
  it('keeps a run alive until today ends', () => {
    expect(writingStreak([page('2026-12-17'), page('2026-12-18')], '2026-12-19')).toEqual({ days: 2, today: false });
  });
  it('breaks on a missed day and crosses the new year', () => {
    expect(writingStreak([page('2026-12-30'), page('2026-12-31'), page('2027-01-01')], '2027-01-01').days).toBe(3);
    expect(writingStreak([page('2026-12-15'), page('2026-12-17')], '2026-12-17').days).toBe(1);
  });
  it('ignores drafts, deleted and blank pages, and counts two pages on a day once', () => {
    const list = [page('2026-12-18', { isDraft: true }), page('2026-12-18', { deletedAt: 'x' }), page('2026-12-18', { text: '  ' }), page('2026-12-19'), page('2026-12-19')];
    expect(writingStreak(list, '2026-12-19')).toEqual({ days: 1, today: true });
    expect(writingStreak([], '2026-12-19')).toEqual({ days: 0, today: false });
  });
});

describe('word count', () => {
  it('counts English and Tamil words and skips stray marks', () => {
    expect(wordCount('Walked by the lake.\nThe tea stall was open.')).toBe(9);
    expect(wordCount('இன்று மிகவும் நல்ல நாள்')).toBe(4);
    expect(wordCount('  -  … ')).toBe(0);
    expect(wordCount('')).toBe(0);
  });
});

describe('prompts', () => {
  it('gives the same question all day and another tomorrow', () => {
    expect(promptFor('2026-12-19')).toBe(promptFor('2026-12-19'));
    expect(promptFor('2026-12-19')).not.toBe(promptFor('2026-12-20'));
    expect(promptFor('2026-12-19', 1)).not.toBe(promptFor('2026-12-19'));
  });
  it('always lands on a real question, even far ahead or behind', () => {
    for (const d of ['1970-01-01', '2026-02-28', '2099-12-31']) for (const k of [0, 5, 999]) expect(PROMPTS).toContain(promptFor(d, k));
    expect(new Set(PROMPTS).size).toBe(PROMPTS.length);
  });
});

describe('PIN lock', () => {
  beforeEach(() => store.clear());
  it('only accepts 4 to 8 numbers', () => {
    expect(validPin('1234')).toBe(true);
    expect(validPin('12345678')).toBe(true);
    expect(validPin('123')).toBe(false);
    expect(validPin('12a4')).toBe(false);
    expect(validPin('123456789')).toBe(false);
  });
  it('stores a salted hash, never the PIN, and checks it', async () => {
    const rec = await setPin('u1', '2468', 5);
    expect(JSON.stringify(readLock('u1'))).not.toContain('2468');
    expect(await checkPin(rec, '2468')).toBe(true);
    expect(await checkPin(rec, '2469')).toBe(false);
    const again = await setPin('u2', '2468', 5);
    expect(again.hash).not.toBe(rec.hash);
  });
  it('keeps each account separate and can be turned off', async () => {
    await setPin('u1', '1111', 0);
    expect(readLock('u2')).toBeNull();
    setLockAfter('u1', 15);
    expect(readLock('u1')?.after).toBe(15);
    clearLock('u1');
    expect(readLock('u1')).toBeNull();
  });
  it('rejects a PIN that is too short', async () => {
    await expect(setPin('u1', '12', 0)).rejects.toThrow();
  });
  it('makes people wait longer after many wrong tries', () => {
    expect(waitAfter(4)).toBe(0);
    expect(waitAfter(5)).toBe(30);
    expect(waitAfter(8)).toBe(60);
    expect(waitAfter(100)).toBe(300);
  });
});

describe('round two', async () => {
  const { alertsBetween } = await import('@/lib/reminders');
  const { defaultSettings } = await import('@/db/defaults');
  const { toInstant } = await import('@/lib/dates');
  const { diaryAsText } = await import('@/lib/backup');
  const { PAGE_TEMPLATES, templateText } = await import('@/lib/pageTemplates');
  const prefs = { ...defaultSettings('u').notifications, enabled: true, writing: true, writingTime: '21:00' };
  const at = (d: string, t: string) => Date.parse(toInstant(d, t));

  it('reminds to write only on a day with no page yet', () => {
    const win = [at('2026-12-25', '20:00'), at('2026-12-25', '22:00')] as const;
    const a = alertsBetween({ events: [], tasks: [], reminders: [], prefs, written: new Set(['2026-12-24']) }, ...win);
    expect(a.map((x) => x.key)).toEqual(['writing:2026-12-25']);
    expect(PROMPTS).toContain(a[0].body);
    expect(alertsBetween({ events: [], tasks: [], reminders: [], prefs, written: new Set(['2026-12-25']) }, ...win)).toHaveLength(0);
    expect(alertsBetween({ events: [], tasks: [], reminders: [], prefs: { ...prefs, writing: false }, written: new Set() }, ...win)).toHaveLength(0);
  });
  it('does not bring up last night’s writing reminder the next morning', () => {
    expect(alertsBetween({ events: [], tasks: [], reminders: [], prefs, written: new Set() }, at('2026-12-24', '20:00'), at('2026-12-25', '08:00'))).toHaveLength(0);
  });
  it('turns templates into plain text that matches a blank page', () => {
    for (const t of PAGE_TEMPLATES) {
      expect(templateText(t)).not.toMatch(/[<>]/);
      expect(templateText(t).split('\n').length).toBeGreaterThan(1);
    }
  });
  it('writes the diary as readable text, oldest first, without drafts or deleted pages', async () => {
    const base = { createdAt: 'a', updatedAt: 'a', deletedAt: null, version: 0 };
    const books = [{ ...base, id: 'b1', name: 'My diary', color: '#000', stickerId: null, order: 0 }];
    const e = (id: string, date: string, extra = {}) => ({ ...base, id, bookId: 'b1', title: `Page ${id}`, html: '', text: `Text ${id}`, date, mood: 'good', tags: ['walks'], isFavorite: false, isDraft: false, font: null, paper: null, border: null, stickers: [], music: [], ...extra });
    const txt = await diaryAsText(books, [e('2', '2026-12-20'), e('1', '2026-12-19'), e('3', '2026-12-21', { isDraft: true }), e('4', '2026-12-22', { deletedAt: 'x' }), e('5', '2026-12-23', { bookId: null })], 'Mira').text();
    expect(txt.indexOf('Page 1')).toBeLessThan(txt.indexOf('Page 2'));
    expect(txt).toContain('Mood: Good · Tags: #walks');
    expect(txt).not.toContain('Page 3');
    expect(txt).not.toContain('Page 4');
    expect(txt).toContain('# Loose pages');
    expect(txt).toContain('3 pages');
  });
});

describe('writing habit', () => {
  const p = (date: string) => ({ date, isDraft: false, deletedAt: null, text: 'x', title: '' });
  it('counts days, the longest run and a clear favourite weekday', () => {
    // 2026-12-06 and 13 and 20 are Sundays.
    const list = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-20'].map(p);
    expect(writingHabit(list, '2026-12-01', '2026-12-31')).toEqual({ days: 6, span: 31, longest: 3, weekday: 0 });
  });
  it('stays quiet about a favourite day when there is no clear one', () => {
    expect(writingHabit(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map(p), '2026-12-01', '2026-12-31').weekday).toBeNull();
    expect(writingHabit([p('2026-12-06')], '2026-12-01', '2026-12-31').weekday).toBeNull();
  });
  it('only looks inside the period', () => {
    expect(writingHabit(['2026-11-30', '2026-12-01'].map(p), '2026-12-01', '2026-12-31')).toMatchObject({ days: 1, longest: 1 });
  });
});
